import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  centre, climbPace, create, DT, GOAL, gradeOf, half, level, narrowing, nightPace, pace,
  spacingDivisor, step, swingChance, towerStage,
} from '../experiments/lantern/sim.js?v=27';
import { create as createDuet, speed as duetSpeed } from '../experiments/lantern/modes/duet-sim.js?v=12';
import { start as startSpark, tick as tickSpark } from '../experiments/lantern/modes/spark-sim.js?v=12';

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

test('the elapsed-point gradient rises every tick and clock-based level steps stay at 300 points', () => {
  near(gradeOf(story(21)), Math.LN2);
  near(gradeOf(tower(41)), Math.LN2);
  near(gradeOf(endless(3000)), Math.LN2);
  const s = create(1, 1, true, []);
  s.safe = 1e9;
  for (let i = 1; i <= 1804; i++) {
    s.light = 1;
    const previous = pace(s);
    step(s, centre(s, s.y));
    const points = i * 10 / 60;
    const delta = pace(s) - previous;
    assert.ok(delta > 0 && delta < 0.0001, `pace jump of ${delta} at tick ${i}`);
    if (i === 1799 || i === 1801) assert.equal(level(s), points < 300 ? 1 : 2);
  }
  assert.equal(gradeOf({ ...s, extra: 1000 }), gradeOf(s));
  assert.equal(narrowing(endless(30_000)), 0);
  near(half(endless(30_000), 10 * GOAL), 0.16);
  near(half(story(1), GOAL) - half(story(50), GOAL), 0.012);
});

test('one tick moves fresh story and tower boats and a stepped endless boat at the anchored pace', () => {
  const secPerTick = 1 / 60;
  const night10Pace = 1 + (2.3 - 1) * (9 / 29) / (49 / 69);
  const tower50Pace = 1.2 + (3 - 1.2) * (49 / 89) / (99 / 139);
  for (const [s, expectedPace] of [
    [create(1, 10), night10Pace],
    [create(1, 50), 2.3],
    [create(1, 20, 'tower', undefined, {}, 50), tower50Pace],
  ]) {
    step(s, s.x);
    near(s.y, 0.62 * expectedPace * secPerTick);
  }

  const s = create(1, 1, true, []);
  s.safe = 1e9;
  // Advance through 7,200 elapsed points. Find a tick outside a waterfall to isolate pace.
  let ticks = 0;
  do {
    s.light = 1;
    step(s, centre(s, s.y));
    ticks++;
    assert.equal(s.over, null);
  } while (ticks < 43_200 || (s.y + 20) % 60 < 3);
  const y = s.y, points = (ticks + 1) * 10 / 60;
  const expectedPace = 1 + (2.2 - 1) * (points / (points + 3000)) / (7200 / 10_200);
  step(s, centre(s, s.y));
  near(s.y - y, 1.24 * expectedPace * secPerTick);
});

test('Spark Night 6 keeps the old forward speed, steering limit and ice drift', () => {
  const e = startSpark(1, 6), s = e.s, x = s.x;
  const ice = { x: 0.5, x0: 0.5, y: 2, y0: 2, rad: 0.06, len: 0, on: true, ice: true, vy: 0.22 };
  s.rocks.push(ice);
  tickSpark(e, 1);
  const oldPace = 1 + 0.035 * (6 - 1);
  const oldFlow = (1 - 0.04 * 3) * (0.75 + 0.25);
  near(s.y, 0.62 * oldPace * oldFlow / 60);
  near(s.x - x, 0.95 * oldPace / 60);
  near(ice.y - 2, 0.22 * oldFlow / 60);
});

test('the same endless seed lays identical rocks along plain, boosted and slowed rides', () => {
  const finish = 320;
  function ride(seed, modifier) {
    const s = create(seed, 1, true, []);
    const rocks = [];
    let observed;
    s.safe = 1e9;
    for (let tick = 0; tick < 40_000 && s.y < finish; tick++) {
      s.light = 1;
      if (modifier && tick >= 600 && tick < 3600) s[modifier] = DT;
      if (s.rocks !== observed) {
        observed = s.rocks;
        // Sample each live rock when it is laid, before the tick animates ice or other hazards.
        Object.defineProperty(observed, 'push', { value(...row) {
          for (const { x0, y, rad, a, ice } of row) if (y <= finish) rocks.push({ x0, y, rad, a, ice });
          return Array.prototype.push.apply(this, row);
        } });
      }
      step(s, centre(s, s.y));
      assert.equal(s.over, null);
    }
    assert.ok(s.y >= finish);
    assert.ok(rocks.length > 200 && rocks.some(k => k.ice) && rocks.some(k => k.a > 0));
    return { rocks, time: s.t };
  }

  for (const seed of [1, 7, 31, 99]) {
    const plain = ride(seed), boosted = ride(seed, 'boost'), slowed = ride(seed, 'slow');
    assert.ok(boosted.time < plain.time && plain.time < slowed.time, `seed ${seed} ran at three speeds`);
    for (const [modifier, { rocks }] of [['boost', boosted], ['slow', slowed]]) {
      assert.equal(rocks.length, plain.rocks.length, `seed ${seed}, ${modifier} rock count`);
      rocks.forEach((rock, i) => assert.deepEqual(rock, plain.rocks[i], `seed ${seed}, ${modifier} rock ${i + 1}`));
    }
  }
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

test('endless rows use nominal points for spacing, swing chance and content unlocks', () => {
  function rowAt(points, draws) {
    const nominal = create(1, 1, true, []);
    nominal.safe = 1e9;
    for (let i = 0; i < points * 6; i++) {
      nominal.light = 1;
      step(nominal, centre(nominal, nominal.y));
    }
    const s = create(1, 1, true, []);
    s.next = nominal.y;
    s.y = s.next - 2.39;
    s.r = () => draws.shift() ?? 0.5;
    step(s, centre(s, s.y));
    return { y: nominal.y, next: s.next, rock: s.rocks[0] };
  }

  // At 200 points the added swing chance is about 0.114, with no within-run swing term yet.
  for (const [roll, swings] of [[0.1, true], [0.13, false]]) {
    const { rock } = rowAt(200, [0.5, 0.5, 0.5, roll]);
    assert.equal(rock.a > 0, swings);
  }
  // Decline the special roll and take the ice roll at 1,800 points, while the live clock is still on level 1.
  const { y, next, rock } = rowAt(1800, [0.5, 0.5, 0.5, 0.5, 0.1]);
  const divisor = 1 + (1.288 - 1) * (1800 / 4800) / (7200 / 10_200);
  near(next - y, (0.95 - 0.3 + 0.5 * 0.35) / divisor);
  assert.equal(rock.ice, true);
});

// g. node experiments/lantern/bots.mjs 200 audit
// h. node experiments/lantern/bots.mjs 30 && node experiments/lantern/first-minute.mjs
// Run these simulation commands separately from fnm exec --using=26.12.0 node --test scripts/*.test.mjs.
