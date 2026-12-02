// Body Defence: what the cards say, worked out from the rules. Pure (no window), so check.mjs can hold every claim
// against the sim. The page turns the keys into words (words.js) and pictures (art.js).
import { VERSUS, FOES, COST, GROW, RANGE, SITES, poolFacts, signalCost, SIGNAL, LEAN } from './sim.js';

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
export function advise(r) {
  const pools = r.pools.filter(Boolean), has = k => pools.some(p => p.kind === k), out = [];
  const small = pools.filter(p => p.lv === 0).length;
  const add = (key, n = 0) => { if (out.length < 2 && !out.some(o => o.key === key)) out.push({ key, n }); };
  if (!pools.length) return [{ key: 'nopool', n: 0 }];
  const lost = losses(r), total = lost.reduce((a, b) => a + b.n, 0);
  for (const { what, n } of lost) {
    if (n < 2 && n < total * 0.25) continue;
    if (what === 'vir') add(has('mark') ? 'vir_more' : 'vir_nomark', n);
    else if (what === 'scar') add(has('eat') ? 'scar_reach' : 'scar_noeat', n);
    else if (what === 'cap') add(has('mark') ? 'cap_late' : 'cap_nomark', n);
    else if (what === 'fun') add(has('eat') ? 'fun_signal' : 'fun_noeat', n);
    else if (what === 'clu') add(has('eat') ? 'clu_more' : 'clu_noeat', n);
    else if (what === 'bac') add(pools.length > LEAN && small >= pools.length / 2 ? 'bac_spread' : has('rush') ? 'bac_grow' : 'bac_norush', pools.length);
    else if (what === 'burn') add('burn', n);
  }
  if (r.faded >= 10) add('faded', r.faded);
  if (r.lost && r.called >= 3) add('called', r.called);
  if (!out.length && r.won && r.kept < 0.6 && pools.length > LEAN && small >= pools.length / 2) add('bac_spread', pools.length);
  return out;
}
