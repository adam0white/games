import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANTS, CRACKER_VALUE, HZ, ROUND_TICKS, SPENDS, WALK_PER_TICK,
  botOrders, canSpend, createHaul, setPull, spend, stepHaul,
} from '../public/crumbwar/haul/sim.js';

function advance(s, until, emit) {
  while (!s.result && !until(s)) stepHaul(s, emit);
  assert.ok(until(s));
}

test('forty foragers start walking without an order; the anchored cracker stays centred', () => {
  const s = createHaul(1);
  assert.deepEqual(s.pull, [0,0]);
  stepHaul(s);
  assert.ok(s.crews.every(team => team.length === 20 && team.every(a => a.job === 'sugar' && a.y > 0)));
  setPull(s, 1, 20);
  advance(s, () => s.tick === s.difficulty.unlockTick);
  assert.ok(s.banks[0] > 0);
  assert.equal(s.cracker.x, 0);
  assert.ok(s.grips[1] > 0);
  stepHaul(s);
  assert.ok(s.cracker.x > 0);
});

test('the slider accepts all 21 whole-ant targets; movement and deposit loss require actual retasking', () => {
  const s = createHaul(1);
  for (const bad of [-1,21,0.5,NaN,'2',null]) assert.equal(setPull(s, 0, bad), false);
  assert.equal(setPull(s, 2, 10), false);
  assert.equal(setPull(s, 0, 0), false);
  const slider = [];
  for (let n=1; n <= ANTS; n++) assert.equal(setPull(s, 0, n, e => slider.push(e)), true);
  assert.deepEqual(slider.map(e => e.pull), Array.from({ length: ANTS }, (_,i) => i+1));
  assert.ok(s.crews[0].every(a => a.job === 'sugar'));
  setPull(s, 0, 0);
  advance(s, () => s.crews[0][0].phase === 'back' && s.tick % 2 === 1);
  const ant = s.crews[0][0], { x, y } = ant;
  setPull(s, 0, ANTS);
  stepHaul(s);
  assert.equal(ant.phase, 'approach');
  assert.ok(Math.abs(Math.hypot(ant.x-x, ant.y-y) - WALK_PER_TICK) < 1e-12);
  assert.equal(s.grips[0], 0);
  assert.equal(s.crews[0].filter(a => a.job === 'haul').length, 1);
  setPull(s, 0, 1);
  advance(s, () => s.ledger[1] > 0);
  assert.deepEqual(s.ledger, [10,20]);
  assert.deepEqual(s.banks, [19,20]);
  assert.deepEqual(s.deliveries.map(d => d.sugar), [19,20]);
  assert.equal(s.dust[0], 9);
});

test('recalling a tied grip releases ants one by one and reverses the pull', () => {
  const s = createHaul(1);
  setPull(s, 0, 12);
  setPull(s, 1, 12);
  advance(s, () => s.tick === s.difficulty.unlockTick);
  assert.deepEqual(s.grips, [12,12]);
  assert.equal(s.cracker.dir, 0);
  setPull(s, 0, 9);
  const events = [];
  advance(s, () => s.grips[0] === 9, e => events.push(e));
  assert.deepEqual(events.filter(e => e.type === 'grip').map(e => e.count), [11,10,9]);
  assert.equal(s.assigned[0], 9);
  assert.equal(s.cracker.dir, 1);
  assert.ok(s.cracker.x > 0);
});

test('spends are atomic, reject unknown effects and spend only whole banked currency', () => {
  const s = createHaul(1, { layout: 'short-sugar' });
  assert.equal(canSpend(s, 0, 'rush'), false);
  s.dust[0] = 9;
  setPull(s, 0, 17);
  for (const [seat,effect] of [[2,'rush'],[0,'toString'],[0,'grip'],[0,'rush']])
    assert.equal(spend(s, seat, effect), false);
  assert.deepEqual(s.banks, [0,0]);
  assert.deepEqual(s.effects[0], { rush: 0, grip: 0 });
  s.banks[0] = 20;
  const events = [];
  assert.equal(spend(s, 0, 'rush', e => events.push(e)), true);
  assert.equal(spend(s, 0, 'rush', e => events.push(e)), false);
  assert.equal(s.banks[0], 10);
  assert.deepEqual(events, [{ type: 'spend', tick: 0, seat: 0, effect: 'rush', cost: 10 }]);
  assert.equal(s.effects[0].rush, SPENDS.rush.ticks);
  setPull(s, 0, 0);
  assert.equal(canSpend(s, 0, 'grip'), false);
});

test('rush shortens the approach, with no movement or score advantage for sugar workers', () => {
  const slow = createHaul(101);
  slow.banks[0] = 10;
  setPull(slow, 0, 10);
  const fast = structuredClone(slow);
  spend(fast, 0, 'rush');
  advance(fast, () => fast.grips[0] === 10);
  advance(slow, () => slow.tick === fast.tick);
  assert.equal(slow.grips[0], 0);
  assert.deepEqual(slow.crews[0][19], fast.crews[0][19]);
  assert.equal(slow.banks[0]-fast.banks[0], 10);
});

test('a paid grip moves a tied cracker only for the advertised number of ticks', () => {
  const s = createHaul(1);
  for (const seat of [0,1]) setPull(s, seat, 8);
  advance(s, () => s.tick === s.difficulty.unlockTick);
  const start = s.tick;
  s.banks[0] = 20;
  spend(s, 0, 'grip');
  advance(s, () => s.tick === start + SPENDS.grip.ticks);
  assert.deepEqual(s.grips, [8,8]);
  assert.ok(Math.abs(s.cracker.x + 8*(SPENDS.grip.multiplier-1)*s.difficulty.pullPerTick*SPENDS.grip.ticks) < 1e-12);
  const x = s.cracker.x;
  stepHaul(s);
  assert.equal(s.cracker.dir, 0);
  assert.equal(s.cracker.x, x);
});

test('a cracker bank releases all pullers and resumes their sugar runs', () => {
  const s = createHaul(7);
  setPull(s, 1, 20);
  advance(s, () => s.cracker.owner === 1);
  assert.deepEqual(s.pull, [0,0]);
  assert.deepEqual(s.grips, [0,0]);
  assert.equal(s.crews[1].every(a => a.phase === 'out'), true);
  assert.equal(s.banks[1], CRACKER_VALUE);
  assert.equal(spend(s, 1, 'grip'), false);
  assert.equal(setPull(s, 0, 1), false);
  advance(s, () => s.banks[1] > CRACKER_VALUE);
});

test('the horn stops scoring and releases outstanding grips; equal banks draw', () => {
  const s = createHaul(7);
  for (const seat of [0,1]) setPull(s, seat, ANTS);
  advance(s, () => s.tick === ROUND_TICKS-1);
  assert.deepEqual(s.grips, [20,20]);
  stepHaul(s);
  assert.deepEqual(s.banks, [0,0]);
  assert.deepEqual(s.result, { winner: null });
  assert.deepEqual(s.grips, [0,0]);
  assert.equal(s.cracker.owner, null);
  assert.equal(setPull(s, 0, 1), false);
  stepHaul(s);
  assert.equal(s.tick, ROUND_TICKS);
});

test('log pressure shortens the clock and reaction cycle while preserving human reaction time', () => {
  const values = [1,2,4,8,64,2048].map(round => createHaul(1, { round }).difficulty);
  for (const d of values) {
    assert.equal(d.sugarStart, Math.ceil(d.roundTicks * 0.4));
    assert.equal(d.sugarEnd, Math.ceil(d.roundTicks * 2/3));
    assert.equal(d.botEvery % 5, 0);
    assert.ok(d.botEvery >= HZ && d.botLag >= HZ/2);
    assert.ok(d.unlockTick/HZ >= 6);
  }
  for (let i=1; i<4; i++) {
    assert.ok(Math.abs(values[i].value - values[i-1].value - 0.35) < 1e-12);
    assert.ok(values[i].roundTicks < values[i-1].roundTicks);
  }
});

test('bot reacts to the previous public sample; changing the opposing thumb between frames stays private', () => {
  const a = createHaul(1);
  const { botStart, botLag, botEvery } = a.difficulty;
  advance(a, () => a.tick === botStart-botLag);
  const b = structuredClone(a);
  setPull(b, 1, 18);
  for (const s of [a,b]) {
    while (s.tick < botStart) {
      botOrders(s, 0);
      assert.equal(s.pull[0], 0);
      stepHaul(s);
    }
    botOrders(s, 0);
  }
  assert.equal(a.pull[0], b.pull[0]);
  for (const s of [a,b]) {
    advance(s, () => s.tick === botStart+botEvery);
    botOrders(s, 0);
  }
  assert.notEqual(a.pull[0], b.pull[0]);
});

test('each grain pays 1 point or 3 during the premium on arrival; the rival ledger settles in tens', () => {
  for (const [tick,value] of [[359,1],[360,3],[599,3],[600,1]]) {
    const s = createHaul(1);
    s.tick = tick-1;
    s.dust[0] = 9;
    Object.assign(s.crews[0][0], { x: -1, phase: 'back' });
    const events = [];
    stepHaul(s, e => events.push(e));
    assert.equal(s.banks[0], value);
    assert.equal(s.deliveries[0].sugar, 1);
    assert.equal(events.find(e => e.type === 'bank').value, value);
    // The tenth grain completes a load in the rival's coarse ledger.
    assert.equal(s.dust[0], 0);
    assert.equal(s.ledger[0], value * 10);
  }
});

test('matched round-eight play reflects the entire cracker trajectory, holdings and timed effects', () => {
  const a = createHaul(7, { round: 8 }), b = structuredClone(a);
  while (!a.result) {
    for (const [s, seat] of [[a,0],[b,1]]) {
      if (s.tick === 130) setPull(s, seat, 16);
      if (s.tick === 180) spend(s, seat, 'rush');
      botOrders(s, 1-seat);
      stepHaul(s);
    }
    assert.ok(Math.abs(a.cracker.x+b.cracker.x)<1e-12);
    assert.deepEqual(a.effects, [...b.effects].reverse());
    assert.deepEqual(a.banks, [...b.banks].reverse());
    assert.deepEqual(a.dust, [...b.dust].reverse());
  }
});

test('a bot recognizes a bank threat but separates a thumb move and a paid defense by two frames', () => {
  const s = createHaul(1, { layout: 'short-sugar' });
  const events = [];
  while (!s.result) {
    if (s.tick === 4 * HZ) setPull(s, 0, 16);
    if (s.tick === s.difficulty.roundTicks - 7 * HZ) setPull(s, 0, 20);
    botOrders(s, 1, e => events.push(e));
    stepHaul(s);
  }
  const defense = events.find(e => e.type === 'spend' && e.effect === 'grip' && e.tick > 38*HZ);
  assert.ok(defense);
  const previousMove = events.filter(e => e.type === 'slider' && e.tick <= defense.tick).at(-1);
  assert.equal(defense.tick - previousMove.tick, HZ / 2);
  assert.notEqual(s.cracker.owner, 0);
});

test('a late four-ant reinforcement still beats the competitive rival on seed 42', () => {
  const opening = createHaul(42, { layout: 'short-sugar' });
  while (opening.tick < 38 * HZ) {
    if (opening.tick === 4 * HZ) setPull(opening, 0, 16);
    botOrders(opening, 1);
    stepHaul(opening);
  }
  // The two continuations were measured with per-grain scoring; the cracker still lands at tick 886 as in PR 475.
  const finish = target => {
    const s = structuredClone(opening);
    setPull(s, 0, target);
    let bankTick = null;
    while (!s.result) {
      botOrders(s, 1);
      stepHaul(s, e => { if (e.type === 'bank' && e.kind === 'cracker') bankTick = e.tick; });
    }
    return { banks: s.banks, winner: s.result.winner, bankTick };
  };
  assert.deepEqual(finish(16), { banks: [104,127], winner: 1, bankTick: null });
  assert.deepEqual(finish(20), { banks: [336,111], winner: 0, bankTick: 886 });
});

test('a new sugar payment after the sampled frame cannot fund the bot’s next decision', () => {
  const s = createHaul(1, { layout: 'short-sugar' });
  const { botStart, botLag } = s.difficulty;
  s.tick = botStart-botLag-1;
  for (const seat of [0,1]) {
    s.pull[seat] = s.assigned[seat] = s.grips[seat] = 7;
    for (const ant of s.crews[seat].slice(0,7)) Object.assign(ant, { x: 0, job: 'haul', phase: 'grip' });
  }
  stepHaul(s);
  const alreadyPaid = structuredClone(s);
  s.banks[0] = alreadyPaid.banks[0] = 30;
  alreadyPaid.botView.banks[0] = 30;
  for (const state of [s,alreadyPaid]) {
    advance(state, () => state.tick === botStart);
    botOrders(state, 0);
    advance(state, () => state.tick === botStart + botLag);
    botOrders(state, 0);
  }
  assert.equal(s.effects[0].grip, 0);
  assert.ok(alreadyPaid.effects[0].grip > alreadyPaid.tick);
});
