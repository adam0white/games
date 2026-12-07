// Body Defence: what the cards say, worked out from the rules. Pure (no window), so check.mjs can hold every claim
// against the sim. The page turns the keys into words (words.js) and pictures (art.js).
import { VERSUS, FOES, COST, GROW, RANGE, SITES, siteFor, poolFacts, signalCost, SIGNAL, LEAN, WHOLE, nextWave, at, laneLength, rangeOf, wavesOf, waveCount, worth, swapCost, sellFor, canSell, canSignal, signalOpen, signalFree, done, TPS, mendable, mendCost, mendGain, filmsOf, filmDue, peelers, filmReach, FILM, eaterCanReach } from './sim.js';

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
// 0.3.3: the numbers add up to the tissue that was lost. The last blow of a lost run can be larger than the tissue
// left (a fungus costs 3 when 1 is left); the part that had nothing left to take is not counted, and the parts are
// rounded so that their sum is the whole.
export function losses(r, as040 = false) {
  const by = { ...r.leakBy }; by.clu = (by.clu ?? 0) + (by.coc ?? 0); delete by.coc;
  let out = Object.entries(by).filter(([, n]) => n > 0).map(([what, n]) => ({ what, n }));
  if (r.scars) out.push({ what: 'scar', n: r.scars * 2 });
  if (r.tissue === undefined || r.raw) { if (r.burned >= 1) out.push({ what: 'burn', n: Math.round(r.burned) }); return out.sort((a, b) => b.n - a.n); }
  if (r.burned > 0) out.push({ what: 'burn', n: r.burned });
  // 0.4.0: tissue mended back is not a loss undone in these parts: they sum to all that was lost, and the card's Mended row says what came back
  const gone = r.tissue - r.left + (r.mended ?? 0); let over = out.reduce((a, b) => a + b.n, 0) - gone;
  if (over > 1e-9) { const last = out.find(o => o.what === r.lastLeak) ?? [...out].sort((a, b) => b.n - a.n)[0]; if (last) { const cut = Math.min(last.n, over); last.n -= cut; over -= cut; } }
  // largest remainder: whole numbers that sum to the whole
  // Fix round: the whole is the one the card shows. Tissue kept is shown rounded up (6.4 reads 7), so the parts sum to
  // tissue − kept as shown + mended; 0.4.0 rounded the true loss instead and a card read 24 − 20 + 2 = 7 (`as040`).
  const whole = as040 ? Math.round(gone) : Math.max(0, Math.round(r.tissue - keptOf(r).a + (r.mended ?? 0))), floor = out.map(o => Math.floor(o.n + 1e-9)); let left = whole - floor.reduce((a, b) => a + b, 0);
  while (left < 0) { const i = floor.indexOf(Math.max(...floor)); if (!(floor[i] > 0)) break; floor[i]--; left++; }
  const order = out.map((o, i) => [o.n - floor[i], i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) { if (left <= 0) break; floor[i]++; left--; }
  out = out.map((o, i) => ({ what: o.what, n: floor[i] })).filter(o => o.n > 0);
  return out.sort((a, b) => b.n - a.n);
}
// What would have stopped it: at most two lines, the largest loss first. Each is { key, n } for words.js (adv_<key>).
// Every line is a claim about the rules that check.mjs measures (see "advice" there).
// `told`: the keys this player was already given on this place. A line is not given twice while another is left to
// give, and from the second loss on the first line is the concrete one (`where`): which path, and what stands there.
// 0.3.3: every line can be acted on with the board the run ended on (r.pools, r.sells). It never says "grow" where
// every pool of that kind is full, nor "open" where no spot is free: then it says which pool to change, or to signal.
// The fungus is named first when it came through and no Eater stood.
const ANSWER = { bac: 'rush', vir: 'mark', cap: 'mark', fun: 'eat', clu: 'eat', scar: 'eat' };
const NONE = { bac: 'bac_norush', vir: 'vir_nomark', cap: 'cap_nomark', fun: 'fun_noeat', clu: 'clu_noeat', scar: 'scar_noeat' };
const MORE = { bac: 'bac_grow', vir: 'vir_more', cap: 'cap_late', fun: 'fun_signal', clu: 'clu_more', scar: 'scar_reach' };
export function advise(r, told = []) {
  const pools = r.pools.filter(Boolean), has = k => pools.some(p => p.kind === k), all = [];
  const add = (key, n = 0, more = {}) => { if (!all.some(o => o.key === key && o.foe === more.foe)) all.push({ key, n, ...more }); };
  if (!pools.length) return [{ key: 'nopool', n: 0 }];
  const aware = r.tissue !== undefined && !r.raw, free = r.pools.some(p => !p), small = k => pools.some(p => p.kind === k && p.lv < 2);
  const lost = losses(r), total = lost.reduce((a, b) => a + b.n, 0);
  if (aware) { const f = lost.findIndex(o => o.what === 'fun'); if (f > 0 && !has('eat')) lost.unshift(...lost.splice(f, 1)); }
  const w = told.length ? where(r) : null;
  if (w) add(w.key, w.n, w);
  // 0.4.0, the gum: a lost run in which film stood for long is told so first (an eater in reach, or a pool changed into one)
  if (aware && r.lost && (r.filmSecs ?? 0) > 2 * FILM.bare) add('film_stood', r.filmSecs);
  // many pools and none grown all the way: the first thing to say, whatever came through
  if (pools.length > LEAN && !pools.some(p => p.lv === 2) && (r.lost || r.kept < WHOLE)) add('bac_spread', pools.length);
  for (const { what, n } of lost) {
    if (n < 2 && n < total * 0.25) continue;
    if (what === 'burn') { add('burn', n); continue; }
    const kind = ANSWER[what]; if (!kind) continue;
    if (!aware) { add(has(kind) ? MORE[what] : NONE[what], n); continue; }
    if (what !== 'scar' && has(kind) && !small(kind) && r.soldBy?.[kind] > 0) add('sold_back', n, { foe: what, kind }); // never "your pools were fully grown" of a kind one of which was sold
    else if (!has(kind)) add(free ? NONE[what] : !r.sells ? NONE[what] : what === 'scar' ? 'scar_swap' : 'swap_none', n, free || what === 'scar' ? {} : { foe: what, kind });
    else if (what === 'scar') add('scar_reach', n);
    else if (what === 'fun') add(small('eat') ? 'fun_signal' : 'fun_hot', n);
    else if (what === 'bac' && (small('rush') || r.signals < 2)) add(small('rush') ? 'bac_grow' : 'bac_signal', n);
    else if (small(kind) || (free && what !== 'bac')) add(free || what === 'clu' || what === 'scar' ? MORE[what] : 'grow_more', n, free || what === 'clu' || what === 'scar' ? {} : { foe: what, kind });
    else add(free ? 'open_more' : r.sells ? 'swap_more' : 'signal_more', n, { foe: what, kind });
  }
  if (r.faded >= 10) add('faded', r.faded);
  if (r.lost && r.called >= 3) add('called', r.called);
  if (aware && r.lost && r.sells && r.prot >= 12) add('unspent', r.prot);
  const fresh = all.filter(a => !told.includes(a.key));
  return (fresh.length ? fresh : all).slice(0, 2);
}
// Can this line be done on the board the run ended on? (check.mjs holds advise() to it.)
export function doable(a, r) {
  const pools = r.pools.filter(Boolean), free = r.pools.some(p => !p), small = k => pools.some(p => p.kind === k && p.lv < 2), has = k => pools.some(p => p.kind === k);
  switch (a.key) {
    case 'film_stood': return free || !!r.sells;
    case 'bac_grow': return small('rush');
    case 'grow_more': return small(a.kind);
    case 'vir_more': case 'cap_late': return free || small('mark');
    case 'clu_more': case 'scar_reach': return free || small('eat') || !!r.sells;
    case 'fun_signal': return small('eat');
    case 'fun_hot': case 'bac_signal': case 'signal_more': return pools.length > 0;
    case 'bac_norush': case 'vir_nomark': case 'cap_nomark': case 'fun_noeat': case 'clu_noeat': case 'scar_noeat': case 'open_more': case 'where_none': return free;
    case 'swap_none': return !!r.sells && !has(a.kind) && pools.length > 0;
    case 'scar_swap': return !!r.sells && !has('eat') && pools.length > 0;
    case 'swap_more': case 'where_swap': case 'unspent': return !!r.sells && pools.length > 0;
    case 'sold_back': return free || !!r.sells;
    case 'where_small': return small(a.kind);
    case 'bac_spread': return pools.some(p => p.lv < 2);
    default: return true;
  }
}
// The concrete line: the path and pathogen that cost most, and whether a pool of the answering kind reaches that path
// (none: `where_none`; only small ones: `where_small`). Null when the answer stood there fully grown.
export function where(r) {
  const site = SITES[r.site], top = Object.entries(r.leakAt ?? {}).sort((a, b) => b[1] - a[1])[0];
  if (!top || top[1] < 2) return null;
  const [foe, l] = top[0].split('|'), lane = +l, kind = answers(foe, r.site)[0]; if (!kind) return null;
  const reach = r.pools.map((p, n) => p && p.kind === kind && nearLane(r.site, lane, ...site.niches[n]) <= RANGE[p.lv] - 14 ? p : null).filter(Boolean);
  const x = site.lanes[lane][0][0], side = x < 140 ? 'left' : x > 220 ? 'right' : 'mid';
  if (!reach.length) return { key: r.tissue !== undefined && !r.raw && !r.pools.some(p => !p) && r.sells ? 'where_swap' : 'where_none', n: top[1], foe, kind, side, lane };
  if (reach.every(p => p.lv < 2)) return { key: 'where_small', n: top[1], foe, kind, side, lane };
  return null;
}

// How near a point is to a lane's path (sampled every 6 units; cached per site, lane and point).
const NEAR = new Map();
// A tissue cell and the eaters: `eater` when an eater pool reaches it now (which ones), `spot` when a spot could hold
// one that would (the nearest), `never` when no spot is close enough even fully grown.
export function hostReach(s, i) {
  const h = s.hosts[i], site = SITES[s.site];
  const pools = s.pools.map((p, n) => eaterCanReach(p, h) ? n : -1).filter(n => n >= 0);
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
export function filmNeed(s, empty = SITES[s.site].niches.map((_, n) => n).filter(n => !s.pools[n])) {
  const site = siteFor(s), fs = filmsOf(s);
  for (let i = 0; i < fs.length; i++) {
    if (!(s.films?.[i]?.up || filmDue(s, i)) || peelers(s, i).length) continue;
    const spots = empty.filter(n => filmReach(site, n, i));
    if (spots.length) return { why: 'film', kind: 'eat', n: spots.sort((a, b) => Math.hypot(site.niches[a][0] - fs[i].x, site.niches[a][1] - fs[i].y) - Math.hypot(site.niches[b][0] - fs[i].x, site.niches[b][1] - fs[i].y))[0], lane: 0, film: i, ...(s.opts.noNames ? { mute: true } : {}) };
    if (s.opts.noNames || s.opts.noFilmSwap) continue;
    const pools = site.niches.map((_, n) => n).filter(n => s.pools[n] && s.pools[n].kind !== 'eat' && s.pools[n].kind !== 'help' && filmReach(site, n, i, s.pools[n].lv) && canSell(s, n));
    if (pools.length) { const n = pools.sort((a, b) => swapCost(s.pools[a], 'eat') - swapCost(s.pools[b], 'eat') || a - b)[0]; return { why: 'film', kind: 'eat', n, swap: true, cost: swapCost(s.pools[n], 'eat'), lane: 0, film: i }; }
  }
  return null;
}
export const tearNeed = s => SITES[s.site].tear && !s.opts.noTears && s.wave === 0 && !s.pools.some(Boolean)
  ? { n: 0, kind: 'mark', why: 'tears', first: true }
  : null;
// Fix round (cold play 4): a tip never sends a pool to a path that closes within two waves. A path stays when it is
// still open two waves after the one that comes (or that runs). Known bad: opts.closingTips (the tip as it was).
export function stays(s, lane) {
  const site = SITES[s.site]; if (!site.open || s.opts.classic || s.opts.closingTips) return true;
  const at = Math.min(s.wave - (s.phase === 'wave' ? 1 : 0) + 2, site.open.length - 1); return site.open[Math.max(0, at)].includes(lane);
}
export function need(s) {
  const site = SITES[s.site], empty = site.niches.map((_, n) => n).filter(n => !s.pools[n]);
  if (s.phase === 'won' || s.phase === 'lost') return null;
  // the film (0.4.0): a patch that stands, or is due, with no eater pool in reach asks for an Eater at the nearest
  // empty spot that reaches it; with no such spot left, for the cheapest pool in reach to be changed into one. First
  // of all: nothing else on the board works on what walks under a patch.
  { const f = filmNeed(s, empty); if (f) return f; }
  if (!empty.length) return change(s);
  const want = new Map();   // 'kind|lane' -> count
  for (const f of s.foes) if (!f.dead && !f.gone) want.set(`${f.k}|${f.lane}`, (want.get(`${f.k}|${f.lane}`) ?? 0) + 1);
  for (const e of nextWave(s) ?? []) for (const lane of e.lanes) want.set(`${e.k}|${lane}`, (want.get(`${e.k}|${lane}`) ?? 0) + e.n / e.lanes.length);
  // A pool covers a path when its ring crosses it by 14 or more. 0.3.3 fix: a pool whose ring only touches the path
  // (by less than 14) still asks for a second pool, but the line no longer says "no pool reaches their path", which
  // read as wrong with the ring drawn across it: `edge` makes the page say the pool only touches the edge.
  const reach = (kind, lane) => s.pools.some(p => p && p.kind === kind && nearLane(s.site, lane, p.x, p.y) <= rangeOf(p) - 14);
  const touch = (kind, lane) => s.pools.some(p => p && p.kind === kind && nearLane(s.site, lane, p.x, p.y) <= rangeOf(p));
  for (const [key] of [...want].sort((a, b) => b[1] - a[1])) {
    const [foe, l] = key.split('|'), lane = +l, kind = site.kinds.find(k => VERSUS[k][foe] === 2);
    if (!kind || reach(kind, lane) || !stays(s, lane)) continue;
    const spots = empty.filter(n => nearLane(s.site, lane, ...site.niches[n]) <= RANGE[0] - 14);
    if (!spots.length) continue;
    // the reaching spot the path passes latest (nearest the vessel), so a pool there also covers what was missed above
    const n = spots.sort((a, b) => site.niches[b][1] - site.niches[a][1])[0];
    return { why: foe, kind, n, lane, ...(touch(kind, lane) ? { edge: true } : {}) };
  }
  // Give the knee time to open an Eater on a path that will stay open before clusters arrive in wave 2.
  const built = site.niches.length - empty.length;
  for (const foe of site.foes) {
    const minPools = s.site === 'skin' && foe === 'clu' && !s.opts.lateClusterTip ? 2 : 3;
    if (built < minPools) continue;
    const kind = site.kinds.find(k => VERSUS[k][foe] === 2);
    if (!kind || s.pools.some(p => p && p.kind === kind)) continue;
    const lanes = site.lanes.map((_, i) => i).filter(l => stays(s, l)), spots = empty.filter(n => lanes.some(l => nearLane(s.site, l, ...site.niches[n]) <= RANGE[0] - 14));
    if (spots.length) return { why: foe, kind, n: spots.sort((a, b) => site.niches[b][1] - site.niches[a][1])[0], lane: 0, later: true, ...(s.opts.noNames ? { mute: true } : {}) };
  }
  for (const h of s.hosts) if ((h.inf === 1 || h.inf === 2) && !s.pools.some(p => p && p.kind === 'eat' && Math.hypot(p.x - h.x, p.y - h.y) <= RANGE[p.lv] + 10)) {
    const spots = empty.filter(n => Math.hypot(site.niches[n][0] - h.x, site.niches[n][1] - h.y) <= RANGE[0] + 10);
    if (spots.length) return { why: 'host', kind: 'eat', n: spots.sort((a, b) => Math.hypot(site.niches[a][0] - h.x, site.niches[a][1] - h.y) - Math.hypot(site.niches[b][0] - h.x, site.niches[b][1] - h.y))[0], lane: h.lane };
  }
  return null;
}

// 0.6.1: a player who leaves a spot empty. Cold plays of 0.5.0 sat 70 s and 220 s on the gut with a spot empty and
// protein to fill it, and nothing on the page asked. After NUDGE.after seconds of play without an action, with protein
// for the cheapest pool, the page softly lights one empty spot: the one nearest a path that stays open (lowest on the
// board among equals). No countdown is shown. Off with the Nudge setting. Returns a spot or null.
export const NUDGE = { after: 15 };
export function nudgeSpot(s, quietSecs) {
  if (!s || done(s) || s.wave < 1 || quietSecs < NUDGE.after) return null;
  const site = SITES[s.site], empty = site.niches.map((_, n) => n).filter(n => !s.pools[n]);
  if (!empty.length || s.prot < Math.min(...site.kinds.map(k => COST[k]))) return null;
  const lanes = site.lanes.map((_, i) => i).filter(l => stays(s, l)), d = n => Math.min(...lanes.map(l => nearLane(s.site, l, ...site.niches[n])));
  return empty.sort((a, b) => d(a) - d(b) || site.niches[b][1] - site.niches[a][1] || a - b)[0];
}

// 0.3.3. The board is full and a kind of pathogen in sight (on the board, or in the next two waves) has no pool of its
// answering kind anywhere: which pool to change. The one that costs least to change, among the kind that stands most
// often; { why, kind, n, swap: true, cost } or null. Null for a run that cannot sell (rounds 1 and 2).
export function change(s) {
  const site = SITES[s.site];
  if (!canSell(s, s.pools.findIndex(Boolean)) || s.opts.noNames) return null;
  const seen = new Set(s.foes.filter(f => !f.dead && !f.gone).map(f => f.k === 'coc' ? 'clu' : f.k));
  for (const e of ahead(s, 2)) seen.add(e.k);
  for (const foe of site.foes) {
    if (!seen.has(foe)) continue;
    const kind = site.kinds.find(k => VERSUS[k][foe] === 2);
    if (!kind || s.pools.some(p => p && p.kind === kind)) continue;
    const n = pickSwap(s, kind);
    if (n !== null) return { why: foe, kind, n, swap: true, cost: swapCost(s.pools[n], kind), lane: 0 };
  }
  return null;
}
// Which pool to change into `kind`: not a helper, among the kind that stands most often, the one that costs least to
// change, then the lowest spot number. Null when there is none.
export function pickSwap(s, kind) {
  const count = k => s.pools.filter(p => p && p.kind === k).length;
  return s.pools.map((p, i) => [p, i]).filter(([p]) => p && p.kind !== 'help' && p.kind !== kind).sort((a, b) => count(b[0].kind) - count(a[0].kind) || swapCost(a[0], kind) - swapCost(b[0], kind) || a[1] - b[1])[0]?.[1] ?? null;
}
// What comes in the next `k` waves, in order: [{ k: kind, n, in: waves from now (1 = the next) }]. The wave chip shows
// the next wave in full and, for the wave after it, every kind the next one does not bring.
export function ahead(s, k = 2) {
  const out = [], ws = wavesOf(s), from = s.wave;
  for (let i = 0; i < k; i++) { const w = ws[from + i]; if (!w) break; const by = new Map(); for (const [kind, n] of w) by.set(kind, (by.get(kind) ?? 0) + n); for (const [kind, n] of by) out.push({ k: kind, n, in: i + 1 }); }
  return out;
}
// A place's opening card: every kind of pathogen it sends, the first wave that brings it, and the pool that answers it.
export function brief(siteId) {
  const site = SITES[siteId];
  return site.foes.map(foe => ({ foe, wave: site.waves.findIndex(w => w.some(g => g[0] === foe)) + 1, kind: answers(foe, siteId)[0] ?? null })).filter(b => b.wave > 0).sort((a, b) => a.wave - b.wave);
}
// The guided signal (0.3.3; before: main.js). While the player has never signalled (opts.teach) one pool is ringed and
// the card says what a signal does and costs; the page holds the game still until it is done on the first place.
// There: from the wave the signal opens, as soon as two pathogens stand in a pool's ring. Elsewhere: a crowd of four.
export const GUIDE = { gut: 2, crowd: 4 };
export function guide(s) {
  if (!s || done(s) || !signalFree(s) || !signalOpen(s) || s.phase !== 'wave') return null;
  let best = null, most = (s.site === 'gut' && !s.opts.noGuide ? GUIDE.gut : s.site === 'gut' && s.wave >= 4 ? 3 : GUIDE.crowd) - 1;
  for (const [n, p] of s.pools.entries()) { if (!p || !canSignal(s, n)) continue; const c = s.foes.filter(f => !f.dead && !f.gone && Math.hypot(f.x - p.x, f.y - p.y) <= rangeOf(p)).length; if (c > most) { most = c; best = n; } }
  return best;
}

// 0.3.3. Which second growth suits what this place still sends, for the pool at spot n: 'a' | 'b' | null (no call).
// The page marks that button and says why; check.mjs holds each call against the sim.
//  - markers: the Cloud ('b') when a wave still to come brings eight or more capsules or viruses (a crowd of coats);
//  - eaters: the Glutton ('b') when a fungus is still to come (it stops the fungus where a plain eater is dragged).
export const CROWD_OF = 8;
export function branchFor(s, n) {
  const p = s.pools[n], site = SITES[s.site];
  if (!p || !site.branches || s.opts.classic || s.opts.noBranch || s.opts.noNames || p.lv !== 1) return null;
  const left = wavesOf(s).slice(Math.max(0, s.wave - (s.phase === 'wave' ? 1 : 0)));
  if (s.opts.flipBranch) return p.kind === 'mark' || p.kind === 'eat' ? { br: 'a', why: 'bac' } : null; // known bad, for check.mjs
  if (p.kind === 'mark') { const w = left.find(w => w.filter(g => g[0] === 'cap' || g[0] === 'vir').reduce((a, g) => a + g[1], 0) >= CROWD_OF); return w ? { br: 'b', why: w.some(g => g[0] === 'cap') ? 'cap' : 'vir' } : null; }
  if (p.kind === 'eat') return left.some(w => w.some(g => g[0] === 'fun')) ? { br: 'b', why: 'fun' } : null;
  return null;
}

// 0.3.3 fixes. A second chance's own tally: the run's figures counted from where this try began (sim: stats.from).
// `tissue` becomes what the try began with, so losses() adds up to what this try lost.
export function sinceTry(r) {
  const f = r.from; if (!f) return r;
  const leakBy = {}; for (const k of Object.keys(r.leakBy)) leakBy[k] = Math.max(0, r.leakBy[k] - (f.leakBy?.[k] ?? 0));
  const leakAt = {}; for (const k of Object.keys(r.leakAt ?? {})) { const n = r.leakAt[k] - (f.leakAt?.[k] ?? 0); if (n > 0) leakAt[k] = n; }
  return { ...r, leakBy, leakAt, called: Math.max(0, r.called - (f.called ?? 0)), faded: Math.max(0, r.faded - (f.faded ?? 0)), scars: Math.max(0, r.scars - f.scars), mends: Math.max(0, (r.mends ?? 0) - (f.mends ?? 0)), mended: Math.max(0, (r.mended ?? 0) - (f.mended ?? 0)), ...(r.filmSecs !== undefined ? { filmSecs: Math.max(0, r.filmSecs - (f.filmSecs ?? 0)) } : {}), burned: Math.max(0, r.burned - f.burned), signals: r.signals - f.signals, gathered: r.gathered - f.gathered, seconds: r.seconds - f.tick / TPS, tissue: f.vit, whole: r.tissue };
}
// 0.4.0 Mend. When the board is full and fully grown, protein has one more use: the page rings a tissue cell and says
// what mending it costs. Between waves a scarred cell comes first (it gives 2 back and feeds again). While a wave walks
// a whole cell comes first: a scar made whole can be taken again by the viruses still on the path. Among equals, the
// cell whose next gift is furthest off. { h, cost, gain, can } or null.
export function mendHint(s) {
  if (!s || done(s) || s.opts.classic || s.opts.noMend || s.wave < 1 || s.pools.some(p => !p || p.lv < 2)) return null;
  const cells = s.hosts.map((_, h) => h).filter(h => mendable(s, h)); if (!cells.length) return null;
  const scar = h => (s.hosts[h].inf === 3) === (s.phase === 'calm') ? 1 : 0;
  const h = cells.sort((a, b) => scar(b) - scar(a) || s.hosts[b].timer - s.hosts[a].timer || a - b)[0];
  return { h, cost: mendCost(s), gain: mendGain(s, h), can: s.prot >= mendCost(s) };
}
// The tissue kept, as the end card shows it: whole numbers, and the share of those same numbers (30 of 32 is 94%).
export const keptOf = r => { const a = Math.max(0, Math.ceil(r.left - 1e-9)) || 0, b = r.tissue; return { a, b, p: a / b }; };
// What a change costs, as a sum: what the old pool returns, what the new one costs at the same size, what is paid.
export const swapSum = (p, kind) => ({ back: sellFor(p), full: worth({ kind, lv: p.lv }), pay: swapCost(p, kind) });
// The gaps of a place that close, in order: { lane, side, after: the last wave that gap sends anything }.
const sideOf = (site, lane) => { const x = site.lanes[lane][0][0]; return x < 140 ? 'left' : x > 220 ? 'right' : 'mid'; };
export function closures(siteId) {
  const site = SITES[siteId]; if (!site.open) return [];
  return site.lanes.map((_, lane) => ({ lane, side: sideOf(site, lane), after: site.open.map(o => o.includes(lane)).lastIndexOf(true) + 1 })).filter(c => c.after < site.waves.length).sort((a, b) => a.after - b.after);
}
// In the calm before a gap's last wave, and when it has closed: which gaps (`after` = the wave about to come, or the
// one just over), and which pools will be left with nothing to stop: pools (helpers aside) whose ring holds no path
// that stays open. { soon: [closure], shut: [closure], idle: [spot numbers] } or null.
export function closing(s) {
  if (s.opts.classic || done(s) || s.phase !== 'calm') return null;
  const all = closures(s.site), soon = all.filter(c => c.after === s.wave + 1), shut = all.filter(c => c.after === s.wave);
  if (!soon.length && !shut.length) return null;
  const gone = new Set(all.filter(c => c.after <= s.wave + (soon.length ? 1 : 0)).map(c => c.lane)), stay = SITES[s.site].lanes.map((_, i) => i).filter(i => !gone.has(i));
  const idle = s.pools.map((p, n) => p && p.kind !== 'help' && !stay.some(l => nearLane(s.site, l, p.x, p.y) <= rangeOf(p)) ? n : -1).filter(n => n >= 0);
  return { soon, shut, idle };
}
