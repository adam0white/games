import test from 'node:test';
import assert from 'node:assert/strict';
import {
  botOrders, createHaul, stepHaul, orderCrew, HZ, ROUND_TICKS, CRACKER_VALUE, WALK_PER_TICK,
} from '../public/crumbwar/haul/sim.js';

function advance(s, until, capture) {
  while (!s.result && !until(s)) stepHaul(s, capture);
  assert.ok(until(s));
}

test('orders are immediate and repeat-safe; one standing sugar order repeats until the horn', () => {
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
  const paid = events.filter(e => e.type === 'bank');
  assert.equal(events.filter(e => e.type === 'order').length, 1);
  assert.ok(paid.length > 1);
  assert.equal(s.deliveries[0].sugar, paid.length);
  assert.deepEqual(s.banks, [paid.reduce((total, bank) => total + bank.value, 0), 0]);
  assert.equal(s.tick, 45 * HZ);
  assert.equal(c.job, 'sugar');
  assert.equal(events.at(-1).type, 'horn');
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
  assert.equal(c.job, 'sugar');
  assert.equal(c.phase, 'out');
  advance(s, s => s.deliveries[0].sugar > 0);
});

test('one on one stalls; reinforcement reverses the cracker and recall releases its force immediately', () => {
  const s = createHaul(1, { layout: 'short-haul' });
  orderCrew(s, 1, 0, 'haul');
  advance(s, s => s.tick === 60);
  orderCrew(s, 0, 0, 'haul');
  advance(s, s => s.tick === s.difficulty.unlockTick);
  assert.equal(s.cracker.x, 0, 'the rim remains centred until the band releases');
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
  assert.ok(s.banks[0] >= 1);
  assert.equal(s.banks[1], 0);
});

test('removing second crew force preserves its order, position and grip but changes the result', () => {
  function run(disableCrewForce) {
    const s = createHaul(1, { layout: 'short-haul', disableCrewForce });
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
  const a = createHaul(101), b = createHaul(101);
  for (const sim of [a, b]) for (const crew of [0, 1]) {
    orderCrew(sim, sim === a ? 0 : 1, crew, 'haul');
    orderCrew(sim, sim === a ? 1 : 0, crew, crew === 0 ? 'haul' : 'sugar');
  }
  while (!a.result) {
    stepHaul(a);
    stepHaul(b);
    assert.equal(a.cracker.x + b.cracker.x, 0);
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

test('doubling rounds adds equal pressure, with the same scaled windows for both seats', () => {
  const rounds = [1, 2, 4, 8].map(round => createHaul(7, { round }).difficulty);
  for (const d of rounds) {
    assert.equal(d.unlockTick, Math.round(7 * d.roundTicks / 45));
    assert.equal(d.sugarStart, Math.ceil(0.4 * d.roundTicks));
    assert.equal(d.sugarEnd, Math.ceil(2 * d.roundTicks / 3));
  }
  for (let i = 1; i < rounds.length; i++) {
    assert.ok(Math.abs(rounds[i].value - rounds[i-1].value - 0.35) < 1e-12);
    assert.ok(rounds[i].botStart <= rounds[i-1].botStart);
    assert.equal(rounds[i].botStart % 5, 0);
    assert.equal(rounds[i].botEvery % 5, 0);
    assert.ok(rounds[i].botEvery < rounds[i-1].botEvery);
    assert.ok(rounds[i].roundTicks < rounds[i-1].roundTicks);
  }
});

test('the bot joins a single rival when it can finish the pull and forages when too far away', () => {
  const s = createHaul(1, { layout: 'short-haul' });
  // Same public orders, score, grips and clock; only interception distance changes.
  s.tick = 569;
  s.deliveries[0].sugar = 3;
  s.banks[0] = 3;
  for (const seat of [0, 1]) {
    Object.assign(s.crews[seat][0], { x: 0.3, y: 0, phase: 'grip', job: 'haul' });
    s.grips[seat] = 1;
  }
  s.cracker.x = 0.3;
  Object.assign(s.crews[1][1], { job: 'sugar', phase: 'back' });
  const near = structuredClone(s);
  near.crews[0][1].x = 0.28;
  stepHaul(s);
  stepHaul(near);
  // These orders land after the published frame. The rival's detach will
  // be visible at the next broadcast. The bot must still see the sampled tie.
  orderCrew(near, 1, 0, 'sugar');
  assert.deepEqual(near.grips, [1, 0]);
  assert.deepEqual(near.botView.grips, [1, 1]);
  assert.equal(near.botView.crews[0][1].x, Math.round(near.crews[0][1].x * 1000) / 1000);
  botOrders(s, 0);
  botOrders(near, 0);
  assert.equal(s.crews[0][1].job, 'sugar');
  assert.equal(near.crews[0][1].job, 'haul');
});

test('the sugar bonus applies at delivery with inclusive opening and exclusive closing ticks', () => {
  const s = createHaul(1);
  for (const [bankTick, expected] of [[359, 1], [360, 3], [599, 3], [600, 1]]) {
    s.tick = bankTick - 1;
    Object.assign(s.crews[1][1], { job: 'sugar', phase: 'back', x: 1, y: 0 });
    const before = s.banks[1];
    stepHaul(s);
    assert.equal(s.banks[1] - before, expected);
    assert.equal(s.lastBank.value, expected);
  }
});

test('simultaneous deliveries credit the bank that actually took the lead', () => {
  const s = createHaul(1);
  s.tick = s.difficulty.unlockTick;
  s.cracker.x = 0.999;
  Object.assign(s.crews[1][0], { job: 'haul', phase: 'grip' });
  Object.assign(s.crews[1][1], { job: 'sugar', phase: 'back' });
  s.grips[1] = 1;
  const events = [];
  stepHaul(s, e => events.push(e));
  assert.deepEqual(events.filter(e => e.type === 'bank').map(e => e.banks), [[0, 1], [0, 13]]);
  assert.equal(s.decisive.kind, 'sugar');
  assert.equal(s.lastBank.kind, 'cracker');
});

test('the horn releases active grips and spends an unbanked cracker without awarding it', () => {
  const s = createHaul(42);
  for (const seat of [0, 1]) orderCrew(s, seat, 0, 'haul');
  advance(s, s => s.tick === s.difficulty.roundTicks - 1);
  assert.deepEqual(s.grips, [1, 1]);
  stepHaul(s);
  assert.deepEqual(s.banks, [0, 0]);
  assert.equal(s.cracker.owner, null);
  assert.deepEqual(s.grips, [0, 0]);
  assert.equal(s.crews.flat().some(c => c.phase === 'grip'), false);
  assert.equal(s.cracker.dir, 0);
});

test('the bot starts and maintains a pull that banks one tick before the horn', () => {
  const s = createHaul(1, { round: 8, layout: 'short-haul' });
  s.cracker.x = -0.1;
  orderCrew(s, 0, 0, 'haul');
  orderCrew(s, 0, 1, 'sugar');
  let orderAt305, bankTick;
  while (!s.result) {
    botOrders(s, 1);
    if (s.tick === 305) orderAt305 = s.crews[1][1].job;
    stepHaul(s, e => { if (e.type === 'bank' && e.kind === 'cracker') bankTick = e.tick; });
  }
  assert.equal(orderAt305, 'haul');
  assert.equal(bankTick, s.difficulty.roundTicks - 1);
  assert.deepEqual(s.banks, [7, 14]);
});

test('the bot budgets the anchor and accepts a delivery on the horn itself', () => {
  for (const [horn, opening, winner] of [[125, 'sugar', null], [126, 'haul', 1]]) {
    const s = createHaul(1, { layout: 'short-haul' });
    Object.assign(s.difficulty, { unlockTick: 30, roundTicks: horn });
    s.tick = 9;
    s.cracker.x = 0.5;
    for (const seat of [0, 1]) {
      Object.assign(s.crews[seat][0], { x: 0.5, phase: 'grip', job: 'haul' });
      s.grips[seat] = 1;
    }
    s.crews[1][1].x = 0.5;
    s.deliveries[1].sugar = s.difficulty.reserve;
    stepHaul(s);
    botOrders(s, 1);
    assert.equal(s.crews[1][1].job, opening);
    while (!s.result) { stepHaul(s); botOrders(s, 1); }
    assert.equal(s.cracker.owner, winner);
    if (winner !== null) assert.equal(s.lastBank.tick, horn);
  }
});
