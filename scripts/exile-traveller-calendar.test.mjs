import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, connect, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { LEARNING_HF } from '../experiments/exile/frontier/rules.js';
import { bind, host } from '../experiments/exile/hf/roles.js';
import { travellers } from '../experiments/exile/hf/travellers.js';
import { inspect, restoreRunCopy } from '../experiments/exile/hf/engine-5.2.js';

// Exercise only the seat clocks. Keep the actual controls, vote and HF receipts.
function attach(w, saved = {}) {
  const seats = travellers(w, saved);
  bind(w, { travellers: seats, after: seats.advance });
  return w;
}
function start(dayLength, at = 0, seed = 258) {
  const w = createWorld({ seed, full: true, lived: true, difficulty: 'hearth' });
  Object.assign(w, { hf: LEARNING_HF, dayLength, tick: at, dayTime: at });
  attach(w);
  addPlayer(w, 'p1');
  return w;
}
const save = w => host(w).travellers.checkpoint();
const resume = w => attach(structuredClone(w), save(w));
function current(w) {
  const row = save(w).p1;
  const run = restoreRunCopy(row.copy).value;
  const { current } = inspect(run, { perspective: { kind:'host' }, people:['p1'], select:['current'] }).value;
  assert.equal(current.at, row.h.at);
  return current.people.p1;
}
const hour = 3_600_000;

test('The same half hour settles at tick 125 or 250. One paid bake still occupies 36 ticks.', () => {
  const old = start(6000), party = start(12000);
  for (const w of [old, party]) {
    assert.ok(command(w, 'p1', { kind: 'craft', id: 'bread' }).ok);
    assert.equal(w.players.p1.until, 36);
  }
  for (let i = 0; i < 125; i++) {
    tick(old);
    tick(party);
  }
  assert.equal(old.players.p1.training.skills.bench.minutes, 9);
  assert.deepEqual(party.players.p1.training.skills, {});
  const copy = resume(party);
  for (const w of [party, copy]) {
    for (let i = 125; i < 250; i++) tick(w);
    assert.equal(w.players.p1.training.skills.bench.minutes, 4);
    assert.deepEqual(host(w).travellers.pending('p1').lastPractice, { bench: 4 });
    assert.equal(current(w).now, 8.5 * hour);
    assert.equal(current(w).skills.bench.practicedMs, 36 * 7200 - 1);
  }
  assert.deepEqual(save(copy), save(party));
  assert.equal(current(old).now, 8.5 * hour);
  assert.equal(current(old).skills.bench.practicedMs, 36 * 14400 - 1);
});

test('A late arrival and successor begin at the current instant. An absent seat stays paused.', () => {
  const w = start(12000, 1001), p = w.players.p1;
  const joined = 10 * hour + 7200;
  assert.equal(current(w).now, joined);
  connect(w, p.id, false);
  for (let i = 0; i < 17; i++) tick(w);
  connect(w, p.id, true);
  assert.equal(current(resume(w)).now, joined);
  p.story.generation++;
  host(w).travellers.join(p);
  const next = current(resume(w));
  assert.equal(next.now, joined + 17 * 7200);
  assert.equal(next.skills.trail.lastPracticed, next.now);
  assert.equal(next.life.bornAt, next.now - p.story.age * 365.25 * 24 * hour);
});

test('A private checkpoint rejects a different calendar and overdrawn work or practice', () => {
  const w = start(12000);
  const receipt = {};
  host(w).travellers.practice(w.players.p1, 'bench', 501, receipt);
  assert.equal(receipt.practiceFull, true);
  assert.equal(save(resume(w)).p1.h.study.bench, 500);
  for (const edit of [
    (world) => { world.dayLength = 6000; },
    (_, h) => { h.study.bench = 501; },
    (_, h) => { h.work.bench = 251; },
    (_, h) => { h.pending = 1; },
  ]) {
    const world = structuredClone(w), rows = save(w);
    edit(world, rows.p1.h);
    assert.throws(() => travellers(world, rows), /traveller practice/);
  }
  assert.throws(() => travellers(w, save(start(6000))), /traveller practice/);
  for (let i = 0; i < 250; i++) tick(w);
  assert.equal(resume(w).players.p1.training.skills.bench.minutes, 30);
  const forged = save(w);
  forged.p1.h.lesson.bench = hour / 2 + 1;
  assert.throws(() => travellers(w, forged), /traveller practice/);
});

test('A full night and a short night give the same HF body at either pace', () => {
  for (const fraction of [0, 15 / 16]) {
    const old = start(6000, fraction * 6000), party = start(12000, fraction * 12000);
    for (const w of [old, party]) {
      assert.ok(command(w, 'p1', { kind: 'rest' }).ok);
      assert.equal(w.tick, w.dayLength);
      assert.equal(current(w).now, 32 * hour);
      assert.equal(save(w).p1.h.limit, w.dayLength / 48);
      assert.deepEqual(current(resume(w)), current(w));
    }
    assert.deepEqual(current(party), current(old));
  }
});

test('All six seats stagger again after a one-tick night', () => {
  const w = start(12000, 11999);
  for (let i = 2; i <= 6; i++) addPlayer(w, 'p' + i);
  for (const id of Object.keys(w.players)) assert.ok(command(w, id, { kind: 'rest' }).ok);
  const rows = Object.values(save(resume(w)));
  assert.deepEqual(rows.map(({ h }) => h.limit), [250, 228, 206, 184, 162, 140]);
  assert.ok(rows.every(({ h }) => h.at === 32 * hour && !h.pending));
});

test('The fourth-night return on Hearth seed 26786 preserves skills and the private instant', () => {
  const w = start(12000, 0, 26786);
  for (let i = 0; i < 250; i++) tick(w, { p1: { x: i % 20 < 10 ? 1 : -1, z: 0, yaw: 0 } });
  const rest = () => assert.ok(command(w, 'p1', { kind: 'rest' }).ok);
  for (let day = 1; day <= 3; day++) rest();
  const before = current(w);
  assert.ok(before.skills.trail.practicedMs > 0);
  rest();
  const after = current(resume(w));
  assert.notEqual(after.randomIdentity.id, before.randomIdentity.id);
  assert.deepEqual(after.skills, before.skills);
  assert.deepEqual(after.life, before.life);
  assert.equal(after.now, (4 * 24 + 8) * hour);
});
