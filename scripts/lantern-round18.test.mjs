// Lantern round eighteen-A (2026-12-04). Owner: "Turn the nights' increasing difficulty are just required modifiers, too, no?" and "The
// stats are just more modifiers, no?". The story nights are a data table (experiments/lantern/nights.js); this file checks the table
// against the formulas it replaced, and (later in the round) the stat steps on the knobs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grade, toward } from '../experiments/kit/curve.js?v=1';
import * as S from '../experiments/lantern/sim.js?v=25';
import { NIGHT_TABLE } from '../experiments/lantern/nights.js?v=1';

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
const AFTER = { ember: n => (n < 5 ? 0.62 : n < 16 ? 0.645 : 0.675), fallLen: () => 6, fallPeak: () => 0.45 };
const HAZ = [[2, 'ice'], [4, 'bob'], [5, 'fall'], [6, 'log'], [7, 'fog'], [8, 'pool'], [9, 'wind'], [10, 'wisp'], [11, 'gate'], [12, 'chaser'], [13, 'rain'], [14, 'slide'], [15, 'hidden'], [17, 'spinner'], [18, 'geyser'], [19, 'flash'], [20, 'isle']];

test('the night table holds nights 1 to 50; its stack values are the old formulas exactly (Object.is, every night) but for the retuned ones', () => {
  assert.equal(NIGHT_TABLE.length, S.NIGHTS + 1);
  for (let n = 1; n <= S.NIGHTS; n++) {
    const r = NIGHT_TABLE[n];
    assert.equal(r.n, n);
    assert.ok(Object.is(r.grade, D(n)), `night ${n} grade`);
    for (const [k, f] of Object.entries({ ...OLD, ...AFTER })) assert.ok(Object.is(r[k], f(n)), `night ${n} ${k}: ${r[k]} against ${f(n)}`);
    assert.deepEqual(r.hazards.split(' ').filter(Boolean), HAZ.filter(h => n >= h[0]).map(h => h[1]), `night ${n} hazards`);
    assert.deepEqual([...r.falls], n >= 16 ? [0.5, 0.8] : n >= 5 ? [0.5] : [], `night ${n} waterfalls`);
  }
});

test('the sim reads the table for story nights only: tower, endless and stages outside 1 to 50 have no row', () => {
  assert.equal(S.nightRow(S.create(1, 7)), NIGHT_TABLE[7]);
  assert.equal(S.nightRow(S.create(1, 1, true)), null);
  assert.equal(S.nightRow(S.dailyRiver(1)), null);
  assert.equal(S.nightRow(S.create(1, S.towerStage(9), 'tower', undefined, {}, 9)), null);
  assert.equal(S.nightRow({ stage: 51 }), null);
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
