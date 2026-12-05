// Lantern round eighteen-A (2026-12-04). Owner: "Turn the nights' increasing difficulty are just required modifiers, too, no?" and "The
// stats are just more modifiers, no?". The story nights are a data table (experiments/lantern/nights.js); this file checks the table
// against the formulas it replaced, and (later in the round) the stat steps on the knobs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grade, toward } from '../experiments/kit/curve.js?v=1';
import * as S from '../experiments/lantern/sim.js?v=27';
import { NIGHT_TABLE } from '../experiments/lantern/nights.js?v=2';

// The formulas sim.js used for story nights before the table (origin/main 100014a6), copied here so the table can be checked without git.
const D = n => grade(n === 2 ? 0.5 : n - 1, 20);
const OLD = {
  pace: n => toward(1, 1 + 1.3 * 69 / 49, D(n)),
  spacing: n => toward(1, 1 + (1.288 * 1.15 - 1) * 69 / 49, D(n)),
  narrow: n => toward(0, 0.012 * 69 / 49, D(n)),
  swing: n => toward(0, 0.5, D(n), 8),
  ice: n => (n === 2 ? 0.18 : 0.3),
  burn: () => 1,
};
// Retuned in round eighteen-A's second commit (NOTES "Round eighteen-A" has the table per night): the waterfall, and embers to make up
// for the rows its longer rock-free stretch takes.
const AFTER = { ember: n => (n < 5 ? 0.62 : n < 16 ? 0.645 : Math.round(1e4 * (0.68 + (n - 16) / 34 * 0.08)) / 1e4), fallLen: () => 6, fallPeak: () => 0.45 };
const HAZ = [[2, 'ice'], [4, 'bob'], [5, 'fall'], [6, 'log'], [7, 'fog'], [8, 'pool'], [9, 'wind'], [10, 'wisp'], [11, 'gate'], [12, 'chaser'], [13, 'rain'], [14, 'slide'], [15, 'hidden'], [17, 'spinner'], [18, 'geyser'], [19, 'flash'], [20, 'isle']];

// The table holds literals, so the sim is the same on every machine. The formulas go through Math.log, whose last bit differs between
// platforms (macOS arm64 against Linux x64 in CI), so the comparison allows 1e-12 and not Object.is.
const near = (a, b) => Object.is(a, b) || Math.abs(a - b) <= 1e-12;

test('the night table holds nights 1 to 50; its stack values are the old formulas (to 1e-12, every night) but for the retuned ones', () => {
  assert.equal(NIGHT_TABLE.length, S.NIGHTS + 1);
  for (let n = 1; n <= S.NIGHTS; n++) {
    const r = NIGHT_TABLE[n];
    assert.equal(r.n, n);
    assert.ok(near(r.grade, D(n)), `night ${n} grade: ${r.grade} against ${D(n)}`);
    for (const [k, f] of Object.entries({ ...OLD, ...AFTER })) assert.ok(near(r[k], f(n)), `night ${n} ${k}: ${r[k]} against ${f(n)}`);
    assert.deepEqual(r.hazards.split(' ').filter(Boolean), HAZ.filter(h => n >= h[0]).map(h => h[1]), `night ${n} hazards`);
    assert.deepEqual([...r.falls], n >= 16 ? [0.5, 0.8] : n >= 5 ? [0.5] : [], `night ${n} waterfalls`);
  }
});

test('the sim reads the table for story nights only: tower and endless have no row; round eighteen-B made nights past 50 a row each', () => {
  assert.equal(S.nightRow(S.create(1, 7)), NIGHT_TABLE[7]);
  assert.equal(S.nightRow(S.create(1, 1, true)), null);
  assert.equal(S.nightRow(S.dailyRiver(1)), null);
  assert.equal(S.nightRow(S.create(1, S.towerStage(9), 'tower', undefined, {}, 9)), null);
  assert.equal(S.nightRow({ stage: 0 }), null);
  assert.equal(S.nightRow({ stage: 51 }).n, 51, 'round eighteen-B: a night past 50 has a made row (nights.js nightAt)');
  const s = S.create(1, 30, false, [], {}, 1, 2);
  assert.equal(S.pace(s), NIGHT_TABLE[30].pace * (1 + 2 * S.REBORN_PACE), 'a rebirth still multiplies the night pace');
});

test('a changed table value reaches the sim (a mutation of the table changes the night)', () => {
  const row = NIGHT_TABLE[10], s = S.create(1, 10);
  assert.equal(S.spacingDivisor(s), row.spacing);
  assert.equal(S.swingChance(s), row.swing);
  assert.equal(S.narrowing(s), row.narrow);
});

test('the story waterfall eases in: no jump in speed on entry, peak +45% about a second in; endless and daily keep the old fall', () => {
  const s = S.create(1, 50), y0 = S.GOAL * 0.5, mult = y => 1 + 0.45 * S.fall(s, y);
  assert.equal(S.fall(s, y0), 0);
  assert.ok(mult(y0 + 0.05) < 1.001, `just inside the fall the river is barely faster (${mult(y0 + 0.05)})`);
  assert.ok(Math.abs(mult(y0 + 3) - 1.45) < 1e-9, 'the peak is +45% at the middle');
  let worst = 0; for (let y = y0 - 1; y < y0 + 7; y += 0.01) worst = Math.max(worst, Math.abs(mult(y + 0.01) - mult(y)));
  assert.ok(worst < 0.0025, `the multiplier changes by under 0.25% a hundredth of a unit (${worst}); the old half sine stepped 0.7% at once`);
  const e = S.create(1, 1, true); e.y = 40; const d = (40 + 20) % 60;
  assert.equal(S.fall(e, 40), Math.sin(d / 3 * Math.PI) > 0 && d < 3 ? Math.sin(d / 3 * Math.PI) : 0, 'the endless river keeps its own fall');
  for (const y of [100, 101, 101.5, 102]) assert.equal(S.fall(e, y), ((y + 20) % 60) < 3 ? Math.sin(((y + 20) % 60) / 3 * Math.PI) : 0);
});

// Stats as easy steps (round eighteen-A). Owner: "The stats are just more modifiers, no? Are they prepaid modifiers, or should we turn
// those into ones that discount the earned embers?"
const M = await import('../experiments/lantern/mods/index.js?v=7');
const { policies } = await import('../experiments/lantern/policies.mjs?v=7');
// The owner's stats in the round-seventeen fit (mods-fit.mjs LOADOUTS.owner).
const OWNER = { hearts: 2, calm: 3, wick: 3, pull: 3 };
const ALL = { hearts: 2, barrier: 2, calm: 3, wick: 3, pull: 3 };
// Round seventeen's way: the stats go into create() and the run steps the sim alone (a gentle river: two hearts, and one more a level).
function viaStats(seed, night, stats, x = {}) {
  const s = S.create(seed, night, false, undefined, stats); s.gentle = true; s.hearts = Math.max(s.hearts, 2 + s.st.hearts);
  return M.startRun(s, x);
}
// Round eighteen-A's way: no stats in create(); the save's grant is a pick of knob steps.
function viaPick(seed, night, stats, x = {}) {
  const s = S.create(seed, night, false, undefined, {}); s.gentle = true; s.hearts = Math.max(s.hearts, 2 + s.st.hearts);
  return M.startRun(s, { ...M.grantPick(stats), ...x });
}
function ride(r, policy, ticks = 60 * 120) {
  const out = [];
  for (let i = 0; i < ticks && !r.s.over; i++) { M.stepRun(r, policies[policy](r.s)); if (i % 30 === 0) out.push([r.s.x, r.s.y, r.s.light, r.s.taken, r.s.hearts, r.s.field ?? 0].join(' ')); }
  out.push([r.s.over, r.s.y, r.s.taken, r.s.hearts].join(' '));
  return out;
}

test('every stat level is one knob step (grant), the steps open from the first night, and old links keep their steps (wire order)', () => {
  for (const [stat, top] of Object.entries(S.STATS)) for (let lv = 1; lv <= top; lv++) {
    const p = M.grantPick({ [stat]: lv }), ids = Object.keys(p);
    assert.equal(ids.length, 1, `${stat} ${lv} is one step`);
    assert.deepEqual(M.grantOf(ids[0], p[ids[0]]), [stat, lv]);
    assert.ok(M.easyCodes(ids[0]).includes(p[ids[0]]));
  }
  // A round-seventeen ?knobs= link: each knob's codes in their round-seventeen order (origin/main 100014a6) read the same step.
  const R17 = { oneheart: ['6', '5', '4', 'x1', '2', '1'], pace: ['x0.5', 'x0.75', 'x1', 'x1.25', 'x1.5', 'x2'], flame: ['x2', 'x1.5', 'x1', 'x0.75', 'x0.5', 'x0.33'] };
  for (const m of M.MODS) {
    // Round eighteen-B's new steps are appended to the wire, so they are not in a round-seventeen link.
    const R18B = { pace: ['x0.35', 'x2.5', 'x3'], drought: ['x4', 'x0.1'], moonless: ['x3', 'x0.1'], gale: ['g80', 'g100'], ice: ['s1.6'], skittish: ['d1.2'], flame: ['x3', 'x0.25'], tide: ['x3'], oneheart: ['9'] };
    const old = R17[m.id] ?? (['field', 'reach', 'hull', 'boulders'].includes(m.id) ? [] : M.codes(m.id).filter(c => !M.grantOf(m.id, c) && !R18B[m.id]?.includes(c)));
    old.forEach((code, i) => { if (code !== m.def) assert.deepEqual(M.unknobs(m.bit.toString(36) + i.toString(36)), { [m.id]: code }, `${m.id}:${code}`); });
    for (const code of M.codes(m.id)) if (code !== m.def) assert.deepEqual(M.unknobs(M.knobs({ [m.id]: code })), { [m.id]: code }, `${m.id}:${code} round trip`);
  }
  // Links written by round seventeen's page (its knobs() on these picks), and round sixteen's ?mods= masks.
  assert.deepEqual(M.unknobs('65a3b4'), { oneheart: '1', pace: 'x1.25', flame: 'x0.5' });
  assert.deepEqual(M.unknobs('62a0b0'), { oneheart: '4', pace: 'x0.5', flame: 'x2' });
  assert.deepEqual(M.modsOf('?mods=' + (2 ** 6 + 2 ** 3).toString(36)), { gale: M.byId.gale.legacy, oneheart: '1' });
  assert.deepEqual(M.modsOf('?knobs=a3'), { pace: 'x1.25' });
});

test('a night-50 save with bought stats: its steps play tick for tick as the stats did, at ×1 embers, and earn no fewer embers', () => {
  for (const stats of [OWNER, ALL, { hearts: 1, barrier: 1, calm: 1, wick: 1, pull: 1 }]) for (const night of [50, 10, 2]) for (const seed of [3, 17, 101]) {
    const a = viaStats(seed, night, stats), b = viaPick(seed, night, stats);
    assert.deepEqual(ride(b, 'greedy'), ride(a, 'greedy'), `night ${night} seed ${seed} ${JSON.stringify(stats)}`);
    assert.ok(near(M.reward(b.pick, stats), 1), 'the granted steps pay no discount');
    assert.ok(b.s.taken >= a.s.taken);
  }
  // A grant is per level: a step above it is priced; and only story nights take a pick at all (index.html begin()).
  assert.ok(M.reward({ pace: 'c3' }, { calm: 2 }) < 1);
  assert.ok(near(M.reward({ pace: 'c2' }, { calm: 2 }), 1), 'a granted step');
});

test('easy stat steps are priced under ×1, and any stack of them with hard knobs stays within the 0.2 to 5 clamp', () => {
  for (const m of M.MODS) for (const c of M.easyCodes(m.id)) { const x = M.price(m.id, c); assert.ok(x > 0 && x <= 1, `${m.id}:${c} ×${x}`); }
  const easy = M.grantPick(ALL), hard = { drought: 'x0.25', pace: 'x0.5', flame: 'x0.33', oneheart: '1', ice: 's0.8' };
  // The raw product, before the clamp: every stat step at its top comes to about ×0.41, above the floor, so the easy side alone never
  // reaches the clamp; a hard stack with them still pays over ×1.
  const raw = x => Object.entries(M.pick(x)).reduce((a, [id, code]) => a * M.price(id, code), 1);
  // Round twenty-one: the Hearts steps were refit nearer ×1 (×0.83 to ×0.95), so the product is about ×0.51.
  assert.ok(raw(easy) > M.FLOOR && raw(easy) < 0.55, `all stat steps ×${raw(easy)}`);
  assert.ok(raw({ ...easy, ...hard }) > 1, 'easy stats with the hardest steps still pay over ×1');
  for (const x of [easy, { ...easy, drought: 'x0.25' }, { ...easy, ...hard }, hard, { ...easy, drought: 'x3', tide: 'x1' }]) {
    const r = M.reward(x); assert.ok(r >= M.FLOOR && r <= M.CAP, `${JSON.stringify(x)} ×${r}`);
  }
});

test('the night card reads a stat step as the stat: speed, flame and hearts move; the night\'s own stack is beside the pick', () => {
  const plainCard = M.nightCard(10, {}, {}, { gentle: true }), calm = M.nightCard(10, { pace: 'c3', flame: 'w3', oneheart: '4' }, {}, { gentle: true });
  assert.ok(Math.abs(calm.speed[0] / plainCard.speed[0] - 0.88) < 1e-9);
  assert.ok(calm.flame > plainCard.flame);
  assert.equal(calm.hearts, 4);
  assert.deepEqual(M.nightCard(10, M.grantPick(OWNER), {}, { gentle: true, free: OWNER }).reward, 1);
  const own = M.nightStack(50);
  assert.equal(own.pace, NIGHT_TABLE[50].pace); assert.equal(own.falls, 2); assert.equal(own.hazards.length, 17);
  assert.equal(M.nightStack(1).hazards.length, 0); assert.ok(M.nightStack(51).pace > M.nightStack(50).pace, 'round eighteen-B: night 51 has a stack');
});

// The hard rule of round eighteen-A: a night-50 save with bought stats, on the same setup, earns no fewer embers than on round seventeen
// (origin/main 100014a6, loaded from git by sim-at.mjs: the stats in create(), no modifiers). The rivers differ (the waterfall), so the
// test compares the mean over seeds of what two bots bank. Skipped where git does not have that commit (a shallow clone).
test('a night-50 save with bought stats banks no fewer embers than on round seventeen (origin/main 100014a6)', async t => {
  let O;
  try { O = await (await import('../experiments/lantern/sim-at.mjs')).simAt('100014a6'); } catch { t.skip('100014a6 is not in this clone'); return; }
  const N = 40, sum = { origin: 0, now: 0 };
  for (const policy of ['careful', 'greedy']) for (let seed = 1; seed <= N; seed++) {
    const so = O.create(seed, 50, false, undefined, OWNER); so.gentle = true; so.hearts = Math.max(so.hearts, 2 + so.st.hearts);
    for (let i = 0; i < 60 * 200 && !so.over; i++) O.step(so, policies[policy](so));
    const r = viaPick(seed, 50, OWNER);
    for (let i = 0; i < 60 * 200 && !r.s.over; i++) M.stepRun(r, policies[policy](r.s));
    sum.origin += so.taken; sum.now += r.s.taken * M.reward(r.pick, OWNER);
  }
  t.diagnostic(`${(sum.now / 2 / N).toFixed(2)} against ${(sum.origin / 2 / N).toFixed(2)}`);
  assert.ok(sum.now >= sum.origin, `${(sum.now / 2 / N).toFixed(2)} embers a run against ${(sum.origin / 2 / N).toFixed(2)}`);
});
