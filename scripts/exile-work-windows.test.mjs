import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPlayer, command, connect, tick } from '../experiments/exile/frontier/simulation.js';
import { buildQuote } from '../experiments/exile/frontier/progress.js';
import { geography } from '../experiments/exile/frontier/valley.js';
import { practiceLock } from '../experiments/exile/frontier/training.js';
import { openValley, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { inspect, restoreRunCopy } from '../experiments/exile/hf/engine.js';
import { at, interval, unit } from '../experiments/exile/hf/ensemble-cast.js';

function play(w, p, a) {
  const result = command(w, p.id, a);
  assert.ok(result.ok, result.message);
}
function wait(w, ticks) {
  for (let i = 0; i < ticks; i++) tick(w);
}
function start(id) {
  const w = openValley({ seed: 1, difficulty: 'hearth', lived: true });
  const p = addPlayer(w, id);
  play(w, p, { kind: 'choice', npc: 'mara', choice: '0.mara.rope.grain' });
  return { w, p };
}
function logged(w, id) {
  const saved = snapshot(w).travellers[id];
  const run = restoreRunCopy(saved.copy).value;
  const { people, at: end } = inspect(run, { perspective: { kind: 'host' }, people: [id], select: ['skills'] }).value;
  const skills = people[0].parts[0].value;
  assert.ok(skills.reduce((total, skill) => total + skill.practicedMs, 0) <= end - at(0));
  return Object.fromEntries(skills.map(s => [s.id, Math.round(s.practicedMs / unit)]));
}

test('Moving a field job one tick across the clock cannot erase either paid bake', () => {
  for (const [id, delay] of [['p1', 69], ['p1', 70], ['p6', 15]]) {
    const { w, p } = start(id);
    wait(w, delay);
    let time = 0;
    for (const { material, amount } of buildQuote(w, p, 'field').jobs) {
      play(w, p, { kind: 'build', id: 'field', rank: 0, material, amount });
      time += p.until - w.tick;
      wait(w, p.until - w.tick);
    }
    for (let i = 0; i < 2; i++) play(w, p, { kind: 'craft', id: 'bread' });
    wait(w, 2 * interval);
    const log = logged(w, id);
    assert.equal(log.works, time);
    assert.equal(log.bench, 72);
    assert.equal(practiceLock(p, 'artisan'), '');
  }
});

test('A harvest spanning the clock and three later bakes each count once', () => {
  const { w, p } = start('p1');
  const tree = geography(w.seed).nodes.find(n => n.kind === 'wood');
  p.x = tree.x;
  p.z = tree.z;
  wait(w, interval - 10);
  play(w, p, { kind: 'gather', key: tree.key });
  const duration = p.until - w.tick;
  wait(w, duration);
  for (let i = 0; i < 3; i++) play(w, p, { kind: 'craft', id: 'bread' });
  wait(w, 2 * interval);
  const log = logged(w, p.id);
  assert.equal(log.field, duration);
  assert.equal(log.bench, 108);
});

test('A cancellation or disconnect just before completion grants no work, even after a save', () => {
  for (const leave of [true, false]) {
    const { w, p } = start('p6');
    wait(w, 60);
    play(w, p, { kind: 'build', id: 'field', material: 'wood', amount: 3, rank: 0 });
    wait(w, p.until - w.tick - 1);
    const live = reopen(snapshot(w)), q = live.players.p6;
    if (leave) {
      connect(live, q.id, false);
      wait(live, interval);
      connect(live, q.id, true);
    } else play(live, q, { kind: 'cancel' });
    wait(live, interval);
    assert.deepEqual(q.training.skills, {});
    assert.equal(q.bag.wood, 4);
    assert.equal(logged(live, q.id).works, 0);
  }
});

test('A queued bake cannot take even the final tick of a construction job', () => {
  const { w, p } = start('p1');
  wait(w, 69);
  play(w, p, { kind: 'craft', id: 'bread' });
  play(w, p, { kind: 'build', id: 'field', material: 'wood', amount: 3, rank: 0 });
  wait(w, p.until - w.tick);
  assert.equal(w.tick, interval);
  assert.equal(logged(w, p.id).bench, 0);
  wait(w, interval);
  assert.equal(logged(w, p.id).bench, 36);
});

test('A late but successful reel pays the same on the first and last seat, even at the initial stagger', () => {
  for (const id of ['p1', 'p6']) {
    const { w, p } = start(id);
    const bank = geography(w.seed).nodes.find(n => n.kind === 'fish');
    p.x = bank.x;
    p.z = bank.z;
    play(w, p, { kind: 'gather', key: bank.key });
    wait(w, 75);
    assert.equal(logged(w, id).field, 0);
    play(w, p, { kind: 'reel' });
    for (let i = 0; i < 3; i++) play(w, p, { kind: 'craft', id: 'bread' });
    wait(w, 2 * interval);
    const log = logged(w, id);
    assert.equal(log.field, 75);
    assert.equal(log.bench, 108);
  }
});

test('Rejoining after a cancelled cast releases the deadline and credits only the new catch', () => {
  const { w, p } = start('p1');
  addPlayer(w, 'p2');
  const bank = geography(w.seed).nodes.find(n => n.kind === 'fish');
  p.x = bank.x - 3;
  p.z = bank.z;
  const cast = { kind: 'gather', key: bank.key };
  play(w, p, cast);
  wait(w, 1);
  connect(w, p.id, false);
  wait(w, 1);
  const live = reopen(snapshot(w)), q = live.players[p.id];
  connect(live, q.id, true);
  assert.equal(q.work, null);
  assert.equal(command(live, q.id, { kind: 'reel' }).ok, false);
  play(live, q, cast);
  const duration = q.work.nibble - live.tick;
  wait(live, duration);
  play(live, q, { kind: 'reel' });
  wait(live, interval);
  assert.equal(q.stats.fish, 1);
  assert.equal(logged(live, q.id).field, duration);
});
