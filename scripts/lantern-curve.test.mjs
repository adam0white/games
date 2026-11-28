import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  climbPace, create, GOAL, gradeOf, half, level, narrowing, nightPace, pace,
  spacingDivisor, step, swingChance, towerStage,
} from '../experiments/lantern/sim.js?v=18';
import { create as createDuet, speed as duetSpeed } from '../experiments/lantern/modes/duet-sim.js?v=3';

const story = n => create(1, n);
const tower = climb => ({ ...create(1, towerStage(climb), 'tower', undefined, {}, climb), climb });
const endless = points => ({ ...create(1, 1, true), t: points / 10 });
const scalars = { pace, spacingDivisor, narrowing, swingChance };
const values = s => Object.values(scalars).map(read => read(s));
const near = (actual, expected, tolerance = 1e-12) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${expected}, got ${actual}`);

const modes = [
  { name: 'story', state: story, start: 1, early: 6, late: 45, end: 50, tail: 51 },
  { name: 'tower', state: tower, start: 1, early: 6, late: 95, end: 100, tail: 101 },
  { name: 'endless', state: endless, start: 0, early: 1500, late: 6000, end: 7500, tail: 30_000 },
];

test('a. Night 1 rivers match the pre-change hashes and all modes keep their starting scalars', () => {
  // From dist/review/curve/baseline-table.txt. Hash the same 25-second seeded rides as table.mjs.
  const hashes = [
    [1, '07901addc253', 'ae92e21ae1f2'],
    [2, 'b121c02ca569', 'd6c70e8e805f'],
    [3, 'aef364082ab4', 'bd15d1639c7c'],
    [7, '3cd5c86d383c', '32b2189f3faa'],
    [99, 'efaefb27cb8e', 'cebd97528805'],
  ];
  for (const [seed, gentleHash, classicHash] of hashes) {
    for (const [gentle, expected] of [[true, gentleHash], [false, classicHash]]) {
      const s = create(seed, 1);
      s.gentle = gentle;
      for (let i = 0; i < 60 * 25 && !s.over; i++) step(s, 0.5);
      const data = [
        s.rocks.map(r => [r.x0 ?? r.x, r.y, r.rad]),
        s.embers.map(e => [e.x, e.y]),
        s.y,
        s.light,
      ];
      const hash = createHash('sha1').update(JSON.stringify(data)).digest('hex').slice(0, 12);
      assert.equal(hash, expected, `seed ${seed}, ${gentle ? 'Gentle' : 'Classic'}`);
    }
  }
  assert.deepEqual(values(story(1)), [1, 1, 0, 0]);
  assert.deepEqual(values(tower(1)), [1.2, 1.06, 0, 0.3]);
  assert.deepEqual(values(endless(0)), [1, 1, 0, 0]);
});

test('b. Every scalar is non-decreasing through night 50, tower level 100 and 30,000 endless points', () => {
  for (const { name, state, start, end, tail } of modes) {
    const last = name === 'endless' ? tail : end;
    let previous = values(state(start));
    for (let p = start + 1; p <= last; p++) {
      const current = values(state(p));
      Object.keys(scalars).forEach((scalar, i) => {
        assert.ok(current[i] >= previous[i], `${name} ${scalar} decreased at ${p}`);
      });
      previous = current;
    }
  }
});

test('c. The first five steps harden more than five late steps, with endless narrowing unchanged', () => {
  for (const { name, state, start, early, late, end } of modes) {
    for (const [scalar, read] of Object.entries(scalars)) {
      const earlyDelta = read(state(early)) - read(state(start));
      const lateDelta = read(state(end)) - read(state(late));
      if (name === 'endless' && scalar === 'narrowing') {
        assert.equal(earlyDelta, 0);
        assert.equal(lateDelta, 0);
      } else {
        assert.ok(earlyDelta > lateDelta, `${name} ${scalar}: ${earlyDelta} vs ${lateDelta}`);
      }
    }
  }
});

test('d. Pace, spacing and swing still rise at the high anchors, as does story narrowing', () => {
  for (const { name, state, end, tail } of modes) {
    for (const [scalar, read] of Object.entries(scalars)) {
      if (scalar === 'narrowing' && name !== 'story') continue;
      if (name === 'endless') {
        let previous = read(state(7200));
        for (let points = 7201; points <= tail; points++) {
          const value = read(state(points));
          assert.ok(value > previous, `endless ${scalar} stopped rising at ${points}`);
          previous = value;
        }
      } else {
        assert.ok(read(state(end)) > read(state(end - 1)), `${name} ${scalar} before ${end}`);
        assert.ok(read(state(tail)) > read(state(end)), `${name} ${scalar} after ${end}`);
      }
    }
  }
});

test('e. Pace stays below the promised limits and tower narrowing stays at most 0.012', () => {
  for (const p of [1, 50, 100, 7200, 30_000, 1e6, 1e9]) {
    assert.ok(pace(story(p)) < 2.84);
    assert.ok(pace(tower(p)) < 3.73);
    assert.ok(pace(endless(p)) < 2.7);
    assert.ok(narrowing(tower(p)) <= 0.012);
  }
  near(pace(create(1, 50, false, [], {}, 1, 5)), nightPace(50) * 1.3);
});

test('f. The old top-range pace and spacing anchors and Night 50 narrowing match', () => {
  for (const [s, oldPace, oldSpacing] of [
    [story(50), 2.3, 1.288 * 1.15],
    [tower(100), 3, 1.228 * (1 + 0.15 * 99 / 49)],
    [endless(7200), 2.2, 1.288],
  ]) {
    near(pace(s), oldPace, 0.001);
    near(spacingDivisor(s), oldSpacing);
  }
  near(narrowing(story(50)), 0.012);
  near(nightPace(50), pace(story(50)));
  near(climbPace(100), pace(tower(100)));
});

test('the elapsed-point gradient is continuous and content unlocks are stepped', () => {
  near(gradeOf(story(21)), Math.LN2);
  near(gradeOf(tower(41)), Math.LN2);
  near(gradeOf(endless(3000)), Math.LN2);
  const before = endless(299.5), after = endless(300.5);
  assert.equal(level(before), 1);
  assert.equal(level(after), 2);
  assert.ok(gradeOf(after) > gradeOf(before));
  const atUnlock = pace(endless(300));
  assert.ok(pace(before) < atUnlock && atUnlock < pace(after));
  assert.equal(gradeOf({ ...before, extra: 1000 }), gradeOf(before));
  assert.equal(narrowing(endless(30_000)), 0);
  near(half(endless(30_000), 10 * GOAL), 0.16);
  near(half(story(1), GOAL) - half(story(50), GOAL), 0.012);
});

test('row generation uses the new spacing and swing chance, and Duet uses its own night on the gradient', () => {
  for (const [roll, swings] of [[0.26, true], [0.28, false]]) {
    const s = story(3);
    const draws = [0.5, 0.5, 0.5, 0.9, roll];
    s.r = () => draws.shift() ?? 0.5;
    const firstRow = s.next;
    step(s, s.x);
    near(s.next, firstRow + (0.95 - 0.3 * (firstRow / GOAL) + 0.5 * 0.35) / spacingDivisor(s));
    assert.equal(s.rocks[0].a > 0, swings);
  }
  for (const night of [1, 2, 3]) near(duetSpeed(createDuet(1, night)), 0.62 * nightPace(night));
});

// g. node experiments/lantern/bots.mjs 200 audit
// h. node experiments/lantern/bots.mjs 30 && node experiments/lantern/first-minute.mjs
// Run these simulation commands separately from fnm exec --using=26.12.0 node --test scripts/*.test.mjs.
