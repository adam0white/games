import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, connect, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { warmMeal } from '../experiments/exile/frontier/life.js';
import { openValley, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { restoreRunCopy, inspect } from '../experiments/exile/hf/engine.js';
import { at, interval, unit } from '../experiments/exile/hf/ensemble-cast.js';
import { bind, host } from '../experiments/exile/hf/roles.js';
import { travellers } from '../experiments/exile/hf/travellers.js';
import { founder, finish } from './exile-coat-fixture.mjs';

function body(w) {
  const run = restoreRunCopy(host(w).travellers.checkpoint().p1.copy).value;
  return inspect(run, { perspective: { kind: 'host' }, people: ['p1'], select: ['body'] })
    .value.people[0].parts[0].value.state;
}
function advance(w, n = interval) {
  for (let i = 0; i < n; i++) tick(w);
}

test('A hungry successor can reopen on signing and benefit from bread after rejoining', () => {
  const w = openValley({ seed: 258, difficulty: 'road', lived: true });
  const p = addPlayer(w, 'p1');
  addPlayer(w, 'p2');
  founder(w, p);
  p.hunger = 12;
  finish(w, p, 'home', 'tenant plan sign');
  const fed = reopen(snapshot(w));
  assert.deepEqual(fed.players.p1.training, { generation: 2, skills: {}, feeling: 'hungry' });
  assert.deepEqual(fed.players.p1.training, p.training);
  const bread = { kind: 'use', key: 'bread' };
  assert.ok(command(fed, 'p1', bread).ok);
  assert.ok(!command(fed, 'p1', bread).ok);
  assert.equal(fed.players.p1.hunger, 52);
  assert.equal(fed.players.p1.bag.bread, p.bag.bread - 1);
  const before = body(fed);
  connect(fed, 'p1', false);
  advance(fed, 40);
  assert.deepEqual(body(fed), before);
  connect(fed, 'p1', true);
  advance(fed, 20);
  const pending = reopen(snapshot(fed));
  for (const copy of [pending, fed]) advance(copy, interval - 20);
  assert.deepEqual(body(pending), body(fed));
  advance(w);
  assert.equal(p.training.feeling, 'hungry');
  assert.equal(fed.players.p1.training.feeling, 'steady');
  assert.ok(body(fed).satiety > body(w).satiety + .35);
  assert.deepEqual(fed.players.p1.training.skills, {});
});

test('The cold shortcut feeds only the available portion of a serving', () => {
  const w = openValley({ seed: 31, difficulty: 'winter', lived: true });
  const p = addPlayer(w, 'p1');
  p.warmth = 15;
  const cook = warmMeal(w, p).action;
  assert.equal(cook.kind, 'craft');
  assert.ok(command(w, p.id, cook).ok);
  assert.equal(p.hunger, 90);
  assert.equal(p.bag.meal, 2);
  const cooked = reopen(snapshot(w));
  const eat = warmMeal(w, p).action;
  assert.equal(eat.kind, 'use');
  assert.ok(command(w, p.id, eat).ok);
  assert.ok(!command(w, p.id, eat).ok);
  assert.equal(p.hunger, 100);
  assert.equal(p.bag.meal, 1);
  advance(w);
  advance(cooked);
  const gain = body(w).satiety - body(cooked).satiety;
  assert.ok(gain > .07 && gain <= .1, 'Only ten points of Food fit');
});

test('Winter stores lower the bill without reducing private nourishment', () => {
  const plain = openValley({ seed: 14, lived: true });
  addPlayer(plain, 'p1');
  const stores = reopen(snapshot(plain));
  stores.players.p1.skills.push('healer', 'host', 'hearth');
  for (const w of [plain, stores]) advance(w, 2 * interval);
  assert.ok(plain.players.p1.hunger < stores.players.p1.hunger);
  assert.ok(body(plain).satiety <= body(stores).satiety);
});

// Isolate the private seat, as in the party test. Use real dawns, the
// public commands and the actual private checkpoint, with no NPC runs.
test('A traveller on shelter meals can still learn on leaving camp three weeks later', () => {
  function attach(w, saved = {}) {
    const seats = travellers(w, saved);
    bind(w, { travellers: seats, after: seats.advance });
    return w;
  }
  const w = attach(createWorld({ difficulty: 'road', seed: 49, full: true, lived: true }));
  const p = addPlayer(w, 'p1');
  const pack = { ...p.bag };
  for (let i = 0; i < 21; i++) {
    const result = command(w, p.id, { kind: 'rest' });
    assert.ok(result.ok, result.message);
    const b = body(w);
    assert.ok(b.alive && !b.downed && b.health > .9, 'Starving at shelter on day ' + w.day);
  }
  assert.equal(w.day, 22);
  assert.equal(p.hunger, 1);
  assert.equal(p.health, 100);
  assert.deepEqual(p.bag, pack);
  assert.deepEqual(p.training.skills, {});
  const back = attach(structuredClone(w), structuredClone(host(w).travellers.checkpoint()));
  assert.deepEqual(body(w), body(back));
  for (const world of [w, back]) {
    assert.ok(command(world, p.id, { kind: 'use', key: 'bread' }).ok);
    for (let i = 0; i < 250; i++) tick(world, { p1: { x: i % 20 < 10 ? 1 : -1, z: 0, yaw: 0 } });
    assert.equal(world.players.p1.bag.bread, pack.bread - 1);
    assert.ok(world.players.p1.training.skills.trail?.minutes > 0);
  }
  assert.deepEqual(body(w), body(back));
  assert.deepEqual(p.training, back.players.p1.training);
});

// Isolate the seat clocks. Use the actual vote, time skip and Food charge.
test('A serving just before disconnect counts once if the first action back is a vote', () => {
  const w = createWorld({ seed: 31, difficulty: 'road', lived: true, full: true });
  const seats = travellers(w, {});
  bind(w, { travellers: seats, after: seats.advance });
  const p = addPlayer(w, 'p1');
  addPlayer(w, 'p2');
  p.hunger = 12;
  seats.join(p);
  assert.ok(command(w, p.id, { kind: 'use', key: 'bread' }).ok);
  connect(w, p.id, false);
  advance(w, 20);
  connect(w, p.id, true);
  const vote = { kind: 'rest' };
  assert.ok(command(w, p.id, vote).ok);
  assert.ok(command(w, p.id, { ...vote, cancel: true }).ok);
  assert.equal(w.tick, 20);
  assert.equal(p.hunger, 52);
  assert.ok(command(w, 'p2', vote).ok);
  assert.ok(command(w, p.id, vote).ok);
  assert.equal(p.hunger, 34);
  const saved = seats.checkpoint().p1;
  assert.equal(saved.h.at, at(w.dayLength - 20));
  assert.equal(saved.h.spend, 0);
  assert.equal(body(w).health, 1);
  assert.equal(p.training.feeling, 'steady');
});

test('One tick of shared sleep staggers all six seats again. Staying awake preserves the schedule.', () => {
  for (const vote of [false, true]) {
    const w = createWorld({ seed: 31, difficulty: 'hearth', lived: true, full: true });
    w.tick = w.dayTime = w.dayLength - interval - 2;
    const seats = travellers(w, {});
    bind(w, { travellers: seats, after: seats.advance });
    const party = Array.from({ length: 6 }, (_, i) => addPlayer(w, 'p' + (i + 1)));
    const due = () => Object.values(seats.checkpoint(() => null)).map(({ h }) => {
      assert.equal(h.at + h.pending * unit, at(w.tick));
      return h.limit - h.pending;
    });
    const opening = due();
    assert.equal(new Set(opening).size, 6);
    advance(w, interval + 1);
    if (vote) {
      for (const p of party) assert.ok(command(w, p.id, { kind: 'rest' }).ok);
    } else tick(w);
    assert.equal(w.dayTime, 0);
    const expected = vote ? opening : opening.map(n => n - 2);
    assert.deepEqual(due(), expected);
    advance(w);
    assert.deepEqual(due(), expected);
  }
});
