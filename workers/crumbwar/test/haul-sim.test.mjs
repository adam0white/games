import test from 'node:test';
import assert from 'node:assert/strict';
import {
  botOrders, createHaul, stepHaul, orderCrew, HZ, ROUND_TICKS, CRACKER_VALUE, WALK_PER_TICK,
} from '../public/crumbwar/haul/sim.js';

function advance(s, until, capture) {
  while (!s.result && !until(s)) stepHaul(s, capture);
  assert.ok(until(s));
}

test('orders are immediate and repeat-safe; one sugar trip scores once and stops', () => {
  const s = createHaul(42, { layout: 'short-sugar' });
  const c = s.crews[0][0], events = [];
  const capture = e => events.push(e);
  for (const [seat, crew, job] of [[2, 0, 'haul'], [0, -1, 'sugar'], [0, 0, 'score']])
    assert.equal(orderCrew(s, seat, crew, job), false);
  assert.equal(orderCrew(s, 0, 0, 'sugar', capture), true);
  assert.equal(c.phase, 'out');
  assert.equal(orderCrew(s, 0, 0, 'sugar', capture), false);
  assert.equal(s.tick, 0);
  stepHaul(s, capture);
  assert.ok(c.x > -1 && c.y > 0);
  advance(s, s => !!s.result, capture);
  assert.deepEqual(s.banks, [1, 0]);
  assert.equal(s.tick, 45 * HZ);
  assert.equal(c.phase, 'ready');
  assert.deepEqual(events.map(e => e.type), ['order', 'pickup', 'bank', 'horn']);
  assert.equal(s.decisive.kind, 'sugar');
  assert.equal(orderCrew(s, 0, 0, 'sugar', capture), false);
  stepHaul(s, capture);
  assert.equal(s.tick, ROUND_TICKS);
});

test('redirecting an unbanked grain changes the route at the current position', () => {
  const s = createHaul(7), c = s.crews[0][0];
  orderCrew(s, 0, 0, 'sugar');
  advance(s, () => c.phase === 'back');
  const x = c.x, y = c.y;
  orderCrew(s, 0, 0, 'haul');
  assert.deepEqual([c.x, c.y], [x, y]);
  assert.deepEqual(s.banks, [0, 0]);
  stepHaul(s);
  assert.ok(c.y < y);
  assert.ok(Math.abs(Math.hypot(c.x - x, c.y - y) - WALK_PER_TICK) < 1e-12);
  advance(s, () => s.cracker.owner === 0);
  assert.deepEqual(s.banks, [CRACKER_VALUE, 0]);
  assert.equal(orderCrew(s, 0, 1, 'haul'), false);
});

test('one on one stalls; reinforcement reverses the cracker and recall releases its force immediately', () => {
  const s = createHaul(1, { layout: 'short-haul', nearSeat: 1 });
  orderCrew(s, 1, 0, 'haul');
  orderCrew(s, 0, 0, 'haul');
  advance(s, () => s.grips[1] === 1);
  assert.equal(s.cracker.dir, 1);
  advance(s, () => s.grips[0] === 1);
  const before = s.cracker.x;
  assert.equal(s.cracker.dir, 0);
  stepHaul(s);
  assert.equal(s.cracker.x, before);
  orderCrew(s, 0, 1, 'haul');
  advance(s, () => s.grips[0] === 2);
  assert.equal(s.cracker.dir, -1);
  assert.ok(s.cracker.x < before);
  const events = [];
  orderCrew(s, 0, 1, 'sugar', e => events.push(e));
  assert.deepEqual(s.grips, [1, 1]);
  assert.equal(s.cracker.dir, 0);
  assert.deepEqual(events.map(e => e.type), ['order', 'grip', 'majority']);
  assert.equal(events[1].attached, false);
  advance(s, () => !!s.result);
  assert.equal(s.cracker.owner, null);
  assert.deepEqual(s.banks, [1, 0]);
});

test('removing second crew force preserves its order, position and grip but changes the result', () => {
  function run(disableCrewForce) {
    const s = createHaul(1, { layout: 'short-haul', nearSeat: 1, disableCrewForce });
    for (const [seat, crew] of [[0, 0], [0, 1], [1, 0]]) orderCrew(s, seat, crew, 'haul');
    advance(s, () => s.grips[0] === 2);
    const contact = { tick: s.tick, x: s.crews[0][1].x, job: s.crews[0][1].job, phase: s.crews[0][1].phase };
    advance(s, () => !!s.result);
    return { contact, winner: s.result.winner };
  }
  const on = run(null), off = run([0, 1]);
  assert.equal(on.contact.tick, off.contact.tick);
  assert.ok(Math.abs(on.contact.x - off.contact.x) < WALK_PER_TICK);
  assert.deepEqual([off.contact.job, off.contact.phase], ['haul', 'grip']);
  assert.equal(on.winner, 0);
  assert.equal(off.winner, null);
});

test('reflecting the two seats reflects the complete path and preserves banks', () => {
  const a = createHaul(101, { nearSeat: 1 }), b = createHaul(101, { nearSeat: 0 });
  for (const sim of [a, b]) for (const crew of [0, 1]) {
    orderCrew(sim, sim === a ? 0 : 1, crew, 'haul');
    orderCrew(sim, sim === a ? 1 : 0, crew, crew === 0 ? 'haul' : 'sugar');
  }
  while (!a.result) {
    stepHaul(a);
    stepHaul(b);
    assert.equal(a.cracker.x, -b.cracker.x);
    assert.deepEqual(a.banks, [...b.banks].reverse());
  }
  assert.equal(a.result.winner, 1 - b.result.winner);
});

test('equal scores at the horn draw; a grain in transit is unpaid', () => {
  const s = createHaul(7);
  advance(s, () => s.tick === ROUND_TICKS - 2);
  orderCrew(s, 0, 0, 'sugar');
  advance(s, () => !!s.result);
  assert.deepEqual(s.banks, [0, 0]);
  assert.deepEqual(s.result, { winner: null });
  assert.equal(s.decisive, null);
});

test('doubling rounds adds equal pressure and the late bot reinforces before the bank', () => {
  const openings = [1, 2, 4, 8].map(round => {
    const s = createHaul(7, { round, nearSeat: 1, layout: 'short-haul' });
    for (const crew of [0, 1]) orderCrew(s, 0, crew, 'haul');
    const orders = [];
    while (!s.result) {
      botOrders(s, 1, e => { if (e.type === 'order') orders.push(e); });
      stepHaul(s);
    }
    return { difficulty: s.difficulty.value, first: orders[0].tick,
      reinforcement: orders.find(e => e.crew === 1 && e.job === 'haul')?.tick };
  });
  for (let i = 1; i < openings.length; i++) {
    assert.ok(Math.abs(openings[i].difficulty - openings[i-1].difficulty - 0.35) < 1e-12);
    assert.ok(openings[i].first < openings[i-1].first);
  }
  assert.equal(openings[0].reinforcement, undefined);
  assert.equal(openings[3].reinforcement, 285);
});
