// node rival-measure.mjs [days]: how often scripted cooks win a rival day, by policy. Bands in NOTES.md.
import * as sim from './sim.js'; import * as rv from './rival.js';
const N = +(process.argv[2] ?? 2000), time = process.argv.find(a => a.startsWith('--time=')); const T = time ? +time.slice(7) : null;
const HANDS = { new: { m: 42, sd: 12 }, mid: { m: 35, sd: 9 }, good: { m: 29, sd: 7 } };   // service seconds per guest: bots.mjs uses 42 for a new cook and 28 to 30 for a good one
const rows = [];
for (const tier of [2, 3, 4, 6, 8, 10]) for (const [who, h] of Object.entries(HANDS)) for (const policy of ['flag', 'auto']) {
  let won = 0, walk = 0, mine = 0;
  for (let d = 0; d < N; d++) {
    const seed = (tier * 7919 + d * 104729) >>> 0, r = sim.rng(seed), n = sim.TIERS[tier].guests;
    const plan = Array.from({ length: n }, () => ({})); const torn = rv.markTorn(plan, seed);
    const gauss = () => { let u = 0; for (let k = 0; k < 6; k++) u += r(); return (u - 3) / Math.sqrt(0.5); };
    const svc = Array.from({ length: n }, () => Math.max(14, h.m + gauss() * h.sd));
    const save = { built: { tables: Math.min(4, tier) }, tier };
    const out = rv.simulateRivalDay({ tier, seats: sim.lineSeats(save), n, service: i => svc[i], torn, policy, patience: sim.patienceFor(tier), arriveEvery: sim.arriveEvery(tier), ...(T ? { time: T } : {}) });
    won += out.won; walk += out.walkouts; mine += out.mine;
  }
  rows.push({ tier, who, policy, win: +(won / N).toFixed(2), points: +(mine / N).toFixed(2), walkouts: +(walk / N).toFixed(2) });
}
console.table(rows);
// --check: the bands the rule was tuned to. A new hand who calls flagged guests first wins 40 to 70% at every rank; one who
// never chooses wins under 10%; choosing costs something (more ordinary walkouts than not choosing).
if (process.argv.includes('--check')) {
  const assert = (await import('node:assert')).default;
  for (const tier of [2, 3, 4, 6, 8, 10]) {
    const f = rows.find(r => r.tier === tier && r.who === 'new' && r.policy === 'flag'), a = rows.find(r => r.tier === tier && r.who === 'new' && r.policy === 'auto');
    assert.ok(f.win >= 0.4 && f.win <= 0.7, `rival: new hand, flag first, rank ${tier}: ${f.win}`); assert.ok(a.win < 0.1, `rival: new hand, never choosing, rank ${tier}: ${a.win}`); assert.ok(f.walkouts > a.walkouts, `rival: choosing costs walkouts at rank ${tier}`);
  }
  console.log('rival days: ok');
}
