import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastNextAnt, forecastSentAnt } from '../public/crumbwar/haul/forecast.js';
import { ANTS, botOrders, createHaul, setPull, spend, stepHaul } from '../public/crumbwar/haul/sim.js';
import { packFrame, unpackFrame } from '../public/crumbwar/haul/wire.js';

const frame = (s, round = 1) => unpackFrame(JSON.parse(packFrame(s, round, [true, true], []))).state;

// Compare the published decision with two full-precision games.
// Observe the ant whose job actually differs, then follow it down both paths.
function checkFork(s, seat) {
  const add = structuredClone(s), keep = structuredClone(s);
  const forecast = frame(s).nextAnt[seat];
  assert.ok(setPull(add, seat, add.pull[seat] + 1));
  let index, load, ropeTicks, deliveryTicks;
  while (!add.result && (ropeTicks === undefined || (load === 'grain' && deliveryTicks === undefined))) {
    const previous = keep.crews[seat].map(ant => ant.phase);
    stepHaul(add);
    stepHaul(keep);
    if (index === undefined) {
      const changed = add.crews[seat].findIndex((ant, i) => ant.job !== keep.crews[seat][i].job);
      if (changed < 0) continue;
      index = changed;
      load = previous[index] === 'back' ? 'grain' : 'empty';
    }
    if (add.crews[seat][index].phase === 'grip') ropeTicks ??= add.tick - s.tick;
    if (load === 'grain' && previous[index] === 'back' && keep.crews[seat][index].phase === 'out')
      deliveryTicks ??= keep.tick - s.tick;
  }
  assert.equal(forecast.index, index);
  assert.equal(forecast.load, load);
  assert.ok(Number.isInteger(forecast.ropeTicks) && Number.isInteger(ropeTicks));
  assert.ok(Math.abs(forecast.ropeTicks - ropeTicks) <= 1, `rope: ${forecast.ropeTicks} vs ${ropeTicks}`);
  if (load === 'grain') {
    assert.ok(Number.isInteger(forecast.deliveryTicks) && Number.isInteger(deliveryTicks));
    assert.ok(Math.abs(forecast.deliveryTicks - deliveryTicks) <= 1, `sugar: ${forecast.deliveryTicks} vs ${deliveryTicks}`);
  } else {
    assert.equal(forecast.deliveryTicks, null);
  }
  return forecast;
}

test('one more ant intercepts a moving rope as Sprint expires, from either seat', () => {
  for (const seat of [0, 1]) {
    const s = createHaul(3);
    setPull(s, 1 - seat, 6);
    setPull(s, seat, 2);
    while (s.tick < s.difficulty.unlockTick) stepHaul(s);
    setPull(s, seat, 5);
    s.banks[seat] = 10;
    assert.ok(spend(s, seat, 'rush'));
    // A partly spent Sprint tests the normal-speed tail of the intercept.
    s.effects[seat].rush = s.tick + 15;
    checkFork(s, seat);
  }
});

test('the dispatch queue can collect or deposit the candidate’s grain before it turns', () => {
  for (const phase of ['out', 'back']) {
    const s = createHaul(1);
    setPull(s, 0, 6);
    Object.assign(s.crews[0][6], phase === 'out' ? s.sugar[0] : { x: -.995, y: 0 }, { phase });
    const forecast = checkFork(s, 0);
    assert.equal(forecast.load, phase === 'out' ? 'grain' : 'empty');
    assert.deepEqual(forecast.keptGrain, phase === 'out' ? null : { deliveryTicks: 1, points: 1 });
  }
});

test('a late recruit can deposit its current grain and drop its next grain', () => {
  const s = createHaul(4, { layout: 'short-sugar' });
  setPull(s, 0, 19);
  Object.assign(s.crews[0][19], { x: -.995, phase: 'back' });
  const forecast = checkFork(s, 0);
  assert.equal(forecast.load, 'grain');
  assert.deepEqual(forecast.keptGrain, { deliveryTicks: 1, points: 1 });
  assert.ok(forecast.deliveryTicks > 40);
});

test('the abandoned deposit takes the price on arrival at either sugar-bonus boundary', () => {
  for (const [boundary, points] of [['sugarStart', 3], ['sugarEnd', 1]]) {
    const s = createHaul(1);
    s.tick = s.difficulty[boundary] - 3;
    Object.assign(s.crews[0][0], { x: -.975, y: 0, phase: 'back' });
    const forecast = checkFork(s, 0);
    assert.equal(forecast.deliveryTicks, 3);
    assert.equal(forecast.points, points);
  }
});

test('the marked roster slot stays fixed as the nearest runner changes across public frames', () => {
  const s = createHaul(1);
  // Recall a puller. Its sugar trip is now out of phase with the other runners.
  setPull(s, 0, 1);
  while (!s.grips[0]) stepHaul(s);
  setPull(s, 0, 0);
  while (s.assigned[0] || s.tick % 5) stepHaul(s);
  const nearest = new Set();
  for (let n = 0; n < 35; n++) {
    const visible = frame(s);
    const distances = visible.crews[0].map(ant => Math.hypot(ant.x - visible.cracker.x, ant.y));
    nearest.add(distances.indexOf(Math.min(...distances)));
    assert.equal(visible.nextAnt[0].index, 0);
    for (let i = 0; i < 5; i++) stepHaul(s);
  }
  assert.ok(nearest.size > 1, 'the nearest runner really changed');
  setPull(s, 0, 1);
  assert.equal(frame(s).nextAnt[0].index, 1);
});

test('a +1 during a pending recall keeps a grip already on the rope', () => {
  const s = createHaul(1);
  setPull(s, 0, 4);
  while (s.grips[0] < 4) stepHaul(s);
  setPull(s, 0, 2);
  assert.deepEqual(frame(s).nextAnt[0],
    { index: 2, ropeTicks: 0, blockedBy: null, load: 'hauling', deliveryTicks: null, points: 0, keptGrain: null });
  setPull(s, 0, 3);
  while (s.assigned[0] > 3) stepHaul(s);
  assert.equal(s.crews[0][2].phase, 'grip');
  assert.equal(s.crews[0][3].phase, 'out');
});

test('a grain misses the horn, and an order can miss dispatch entirely', () => {
  const s = createHaul(1);
  s.tick = s.difficulty.roundTicks - 1;
  Object.assign(s.crews[0][0], { x: -.8, phase: 'back' });
  assert.deepEqual(frame(s).nextAnt[0],
    { index: 0, ropeTicks: null, blockedBy: 'horn', load: 'grain', deliveryTicks: null, points: 0, keptGrain: null });
  setPull(s, 0, 10);
  Object.assign(s.crews[0][10], { x: -.8, phase: 'back' });
  const tooLate = forecastNextAnt(s, 0);
  assert.equal(tooLate.load, 'none');
  assert.deepEqual(tooLate.keptGrain, { deliveryTicks: null, points: 0 });
  setPull(s, 0, ANTS);
  assert.equal(frame(s).nextAnt[0], null);
  stepHaul(s);
  assert.equal(frame(s).nextAnt[0], null);
});

test('a grip arriving on the horn or cracker-bank tick counts before same-tick release', () => {
  for (const bank of [true, false]) {
    const s = createHaul(1);
    s.tick = s.difficulty.roundTicks - 1;
    if (bank) s.cracker.x = -.9999;
    s.crews[0][0].x = s.cracker.x;
    assert.equal(forecastNextAnt(s, 0).ropeTicks, 1);
    setPull(s, 0, 1);
    assert.equal(forecastSentAnt(s, 0).ropeTicks, 1);
    const events = [];
    stepHaul(s, e => events.push(e));
    assert.ok(events.some(e => e.type === 'grip' && e.count === 1));
    assert.equal(s.crews[0][0].phase, 'out');
    assert.equal(s.cracker.owner, bank ? 0 : null);
  }
});

test('a cracker bank prevents a queued recruit from turning or dropping its grain', () => {
  const s = createHaul(1);
  s.tick = s.difficulty.unlockTick + 10;
  s.cracker.x = .999;
  s.grips[1] = s.assigned[1] = s.pull[1] = 2;
  for (const ant of s.crews[1].slice(0, 2)) Object.assign(ant, { x: .999, job: 'haul', phase: 'grip' });
  setPull(s, 0, 5);
  Object.assign(s.crews[0][5], { x: -.8, phase: 'back' });
  assert.deepEqual(frame(s).nextAnt[0],
    { index: 5, ropeTicks: null, blockedBy: 'bank', load: 'none', deliveryTicks: null, points: 0,
      keptGrain: { deliveryTicks: 19, points: 1 } });
  setPull(s, 0, 6);
  stepHaul(s);
  assert.equal(s.cracker.owner, 1);
  assert.equal(s.crews[0][5].job, 'sugar');
  assert.equal(s.crews[0][5].phase, 'back');
  assert.equal(forecastNextAnt(s, 0), null);
});

test('published forecasts preserve dispatch, price and grip decisions at coordinate-rounding boundaries', () => {
  const cases = [
    { seed: 46, round: 1, until: 65, seat: 1, orders: [], expected: { deliveryTicks: 77 } },
    { seed: 205, round: 8, until: 70, seat: 0, orders: [[25, 16], [50, 9]], expected: { load: 'empty' } },
    { seed: 110, round: 1, until: 360, seat: 1, orders: [[0, 12], [75, 4], [250, 18], [350, 1]], expected: { ropeTicks: 24 } },
  ];
  for (const { seed, round, until, seat, orders, expected } of cases) {
    const s = createHaul(seed, { round, layout: round % 2 ? 'short-haul' : 'short-sugar' });
    const byTick = new Map(orders);
    while (s.tick < until) {
      if (byTick.has(s.tick)) setPull(s, 0, byTick.get(s.tick));
      botOrders(s, 1);
      stepHaul(s);
    }
    const snapshot = structuredClone(s);
    const forecast = frame(s, round).nextAnt[seat];
    assert.deepEqual(s, snapshot, 'publishing the decision must leave both teams and their ledgers alone');
    for (const [key, value] of Object.entries(expected)) assert.equal(forecast[key], value, `seed ${seed}, ${key}`);
  }
});
