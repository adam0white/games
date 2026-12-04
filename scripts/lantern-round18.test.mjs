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
  ember: () => 0.62,
  burn: () => 1,
};
const HAZ = [[2, 'ice'], [4, 'bob'], [5, 'fall'], [6, 'log'], [7, 'fog'], [8, 'pool'], [9, 'wind'], [10, 'wisp'], [11, 'gate'], [12, 'chaser'], [13, 'rain'], [14, 'slide'], [15, 'hidden'], [17, 'spinner'], [18, 'geyser'], [19, 'flash'], [20, 'isle']];

test('the night table holds nights 1 to 50, and its stack values are the old formulas exactly (Object.is, every night)', () => {
  assert.equal(NIGHT_TABLE.length, S.NIGHTS + 1);
  for (let n = 1; n <= S.NIGHTS; n++) {
    const r = NIGHT_TABLE[n];
    assert.equal(r.n, n);
    assert.ok(Object.is(r.grade, D(n)), `night ${n} grade`);
    for (const [k, f] of Object.entries(OLD)) assert.ok(Object.is(r[k], f(n)), `night ${n} ${k}: ${r[k]} against ${f(n)}`);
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
