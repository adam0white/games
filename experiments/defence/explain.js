// Body Defence: what the cards say, worked out from the rules. Pure (no window), so check.mjs can hold every claim
// against the sim. The page turns the keys into words (words.js) and pictures (art.js).
import { VERSUS, FOES, COST, GROW, RANGE, SITES, poolFacts, signalCost, SIGNAL, LEAN, WHOLE, nextWave, at, laneLength, rangeOf } from './sim.js';

// A kind's card: which of this site's pathogens it is for (2 in VERSUS) and which it cannot touch (0).
export function versus(kind, siteId) {
  const foes = SITES[siteId].foes;
  return { good: foes.filter(k => VERSUS[kind][k] === 2), weak: foes.filter(k => VERSUS[kind][k] === 0) };
}
// Which kinds answer a pathogen.
export const answers = (foe, siteId) => SITES[siteId].kinds.filter(k => VERSUS[k][foe] === 2);

// What a growth gives, as the numbers that change: [{ key, from, to }].
export function growth(kind, lv, br = 'a') {
  const a = poolFacts(kind, lv, 'a'), b = poolFacts(kind, lv + 1, br), out = [];
  for (const key of Object.keys(b)) if (a[key] !== b[key] && (a[key] || b[key])) out.push({ key, from: a[key] ?? 0, to: b[key] });
  return { cost: GROW[lv], changes: out };
}
// Growing against opening another: what the same protein buys. A second small pool costs COST[kind]; the first growth
// costs GROW[0] and widens the ring as well.
export const spreadOrGrow = kind => ({ open: COST[kind], grow: GROW[0], reach: [RANGE[0], RANGE[1]] });
// What a signal at a pool will do: tissue burned over its life, seconds, pools inside the ring.
export function signalFacts(s, n) {
  const src = s.pools[n]; if (!src) return null;
  return { burn: signalCost(s), secs: SIGNAL.secs, pools: s.pools.filter(p => p && Math.hypot(p.x - src.x, p.y - src.y) <= SIGNAL.r).length, hosts: s.hosts.filter(h => h.inf !== 3 && Math.hypot(h.x - src.x, h.y - src.y) <= SIGNAL.r).length };
}

// After a run: where the tissue went, largest first: [{ what, n }] with what = a pathogen kind, 'scar' or 'burn'.
export function losses(r) {
  const by = { ...r.leakBy }; by.clu = (by.clu ?? 0) + (by.coc ?? 0); delete by.coc;
  const out = Object.entries(by).filter(([, n]) => n > 0).map(([what, n]) => ({ what, n }));
  if (r.scars) out.push({ what: 'scar', n: r.scars * 2 });
  if (r.burned >= 1) out.push({ what: 'burn', n: Math.round(r.burned) });
  return out.sort((a, b) => b.n - a.n);
}
// What would have stopped it: at most two lines, the largest loss first. Each is { key, n } for words.js (adv_<key>).
// Every line is a claim about the rules that check.mjs measures (see "advice" there).
// `told`: the keys this player was already given on this place. A line is not given twice while another is left to
// give, and from the second loss on the first line is the concrete one (`where`): which path, and what stands there.
export function advise(r, told = []) {
  const pools = r.pools.filter(Boolean), has = k => pools.some(p => p.kind === k), all = [];
  const add = (key, n = 0, more = {}) => { if (!all.some(o => o.key === key)) all.push({ key, n, ...more }); };
  if (!pools.length) return [{ key: 'nopool', n: 0 }];
  const lost = losses(r), total = lost.reduce((a, b) => a + b.n, 0);
  const w = told.length ? where(r) : null;
  if (w) add(w.key, w.n, w);
  // many pools and none grown all the way: the first thing to say, whatever came through
  if (pools.length > LEAN && !pools.some(p => p.lv === 2) && (r.lost || r.kept < WHOLE)) add('bac_spread', pools.length);
  for (const { what, n } of lost) {
    if (n < 2 && n < total * 0.25) continue;
    if (what === 'vir') add(has('mark') ? 'vir_more' : 'vir_nomark', n);
    else if (what === 'scar') add(has('eat') ? 'scar_reach' : 'scar_noeat', n);
    else if (what === 'cap') add(has('mark') ? 'cap_late' : 'cap_nomark', n);
    else if (what === 'fun') add(has('eat') ? 'fun_signal' : 'fun_noeat', n);
    else if (what === 'clu') add(has('eat') ? 'clu_more' : 'clu_noeat', n);
    else if (what === 'bac') add(has('rush') ? 'bac_grow' : 'bac_norush', n);
    else if (what === 'burn') add('burn', n);
  }
  if (r.faded >= 10) add('faded', r.faded);
  if (r.lost && r.called >= 3) add('called', r.called);
  const fresh = all.filter(a => !told.includes(a.key));
  return (fresh.length ? fresh : all).slice(0, 2);
}
// The concrete line: the path and pathogen that cost most, and whether a pool of the answering kind reaches that path
// (none: `where_none`; only small ones: `where_small`). Null when the answer stood there fully grown.
export function where(r) {
  const site = SITES[r.site], top = Object.entries(r.leakAt ?? {}).sort((a, b) => b[1] - a[1])[0];
  if (!top || top[1] < 2) return null;
  const [foe, l] = top[0].split('|'), lane = +l, kind = answers(foe, r.site)[0]; if (!kind) return null;
  const reach = r.pools.map((p, n) => p && p.kind === kind && nearLane(r.site, lane, ...site.niches[n]) <= RANGE[p.lv] - 14 ? p : null).filter(Boolean);
  const x = site.lanes[lane][0][0], side = x < 140 ? 'left' : x > 220 ? 'right' : 'mid';
  if (!reach.length) return { key: 'where_none', n: top[1], foe, kind, side, lane };
  if (reach.every(p => p.lv < 2)) return { key: 'where_small', n: top[1], foe, kind, side, lane };
  return null;
}

// How near a point is to a lane's path (sampled every 6 units; cached per site, lane and point).
const NEAR = new Map();
// A tissue cell and the eaters: `eater` when an eater pool reaches it now (which ones), `spot` when a spot could hold
// one that would (the nearest), `never` when no spot is close enough even fully grown.
export function hostReach(s, i) {
  const h = s.hosts[i], site = SITES[s.site];
  const pools = s.pools.map((p, n) => p && p.kind === 'eat' && Math.hypot(p.x - h.x, p.y - h.y) <= rangeOf(p) + 10 ? n : -1).filter(n => n >= 0);
  if (pools.length) return { state: 'eater', pools, spot: null };
  const spots = site.niches.map(([x, y], n) => [Math.hypot(x - h.x, y - h.y), n]).filter(([d]) => d <= RANGE[2] + 10).sort((a, b) => a[0] - b[0]);
  return { state: spots.length ? 'spot' : 'never', pools: [], spot: spots[0]?.[1] ?? null };
}
export function nearLane(siteId, lane, x, y) {
  const key = `${siteId}|${lane}|${x}|${y}`;
  if (!NEAR.has(key)) { let best = Infinity; for (let d = 0, len = laneLength(lane, siteId); d <= len; d += 6) { const [px, py] = at(lane, d, siteId); best = Math.min(best, Math.hypot(px - x, py - y)); } NEAR.set(key, best); }
  return NEAR.get(key);
}
// What the board has no answer for, and where an answer would reach: the page says it in the status line and pulses
// the spot; check.mjs holds the claim against the sim. { why: a pathogen kind | 'host', kind, n, lane } or null.
//  - a pathogen kind on the board or in the next wave, on a lane no pool of its answering kind reaches;
//  - a taken tissue cell with no eater pool in reach.
export function need(s) {
  const site = SITES[s.site], empty = site.niches.map((_, n) => n).filter(n => !s.pools[n]);
  if (!empty.length || s.phase === 'won' || s.phase === 'lost') return null;
  const want = new Map();   // 'kind|lane' -> count
  for (const f of s.foes) if (!f.dead && !f.gone) want.set(`${f.k}|${f.lane}`, (want.get(`${f.k}|${f.lane}`) ?? 0) + 1);
  for (const e of nextWave(s) ?? []) for (const lane of e.lanes) want.set(`${e.k}|${lane}`, (want.get(`${e.k}|${lane}`) ?? 0) + e.n / e.lanes.length);
  const reach = (kind, lane) => s.pools.some(p => p && p.kind === kind && nearLane(s.site, lane, p.x, p.y) <= rangeOf(p) - 14);
  for (const [key] of [...want].sort((a, b) => b[1] - a[1])) {
    const [foe, l] = key.split('|'), lane = +l, kind = site.kinds.find(k => VERSUS[k][foe] === 2);
    if (!kind || reach(kind, lane)) continue;
    const spots = empty.filter(n => nearLane(s.site, lane, ...site.niches[n]) <= RANGE[0] - 14);
    if (!spots.length) continue;
    // the reaching spot the path passes latest (nearest the vessel), so a pool there also covers what was missed above
    const n = spots.sort((a, b) => site.niches[b][1] - site.niches[a][1])[0];
    return { why: foe, kind, n, lane };
  }
  // three pools stand and a kind of pathogen this place sends later has no pool of its answering kind anywhere
  if (empty.length <= site.niches.length - 3) for (const foe of site.foes) {
    const kind = site.kinds.find(k => VERSUS[k][foe] === 2);
    if (!kind || s.pools.some(p => p && p.kind === kind)) continue;
    const lanes = site.lanes.map((_, i) => i), spots = empty.filter(n => lanes.some(l => nearLane(s.site, l, ...site.niches[n]) <= RANGE[0] - 14));
    if (spots.length) return { why: foe, kind, n: spots.sort((a, b) => site.niches[b][1] - site.niches[a][1])[0], lane: 0, later: true };
  }
  for (const h of s.hosts) if ((h.inf === 1 || h.inf === 2) && !s.pools.some(p => p && p.kind === 'eat' && Math.hypot(p.x - h.x, p.y - h.y) <= RANGE[p.lv] + 10)) {
    const spots = empty.filter(n => Math.hypot(site.niches[n][0] - h.x, site.niches[n][1] - h.y) <= RANGE[0] + 10);
    if (spots.length) return { why: 'host', kind: 'eat', n: spots.sort((a, b) => Math.hypot(site.niches[a][0] - h.x, site.niches[a][1] - h.y) - Math.hypot(site.niches[b][0] - h.x, site.niches[b][1] - h.y))[0], lane: h.lane };
  }
  return null;
}
