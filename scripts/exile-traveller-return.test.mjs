import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPlayer, command, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import * as earlier from '../experiments/exile/hf/engine.js';
import * as today from '../experiments/exile/hf/engine-5.2.js';
import { at, interval } from '../experiments/exile/hf/ensemble-cast.js';
import { bind, host } from '../experiments/exile/hf/roles.js';
import { travellers } from '../experiments/exile/hf/travellers.js';

// Use the actual private seat and rest vote without running the NPC clocks.
function attach(w, saved = {}) {
  const seats = travellers(w, saved);
  bind(w, { travellers: seats, after: seats.advance });
  return w;
}
const checkpoint = w => host(w).travellers.checkpoint();
const resume = w => attach(structuredClone(w), structuredClone(checkpoint(w)));
function actor(w) {
  const { inspect, restoreRunCopy } = w.hf ? today : earlier;
  const row = checkpoint(w).p1;
  const run = restoreRunCopy(row.copy).value;
  const { current } = inspect(run, { perspective: { kind: 'host' }, people: ['p1'], select: ['current'] }).value;
  assert.equal(current.at, row.h.at);
  assert.equal(current.world.revision, row.h.revision);
  return current.people.p1;
}
function walk(w) {
  for (let i = 0; i < interval; i++) tick(w, { p1: { x: i % 20 < 10 ? 1 : -1, z: 0, yaw: 0 } });
}
const rest = w => assert.ok(command(w, 'p1', { kind: 'rest' }).ok);

test('The traveller keeps raw practice through an HF death, then earns more after reopening', () => {
  // In HF 5.1.3 this seat reaches a mortality event during the fourth night
  // on Hearth, even with food to spare. The neighbouring seed stays alive.
  for (const [seed, hf] of [[26785], [26786], [26786, '5.2.0']]) {
    const w = createWorld({ seed, difficulty: 'hearth', lived: true, full: true });
    if (hf) w.hf = hf;
    attach(w);
    addPlayer(w, 'p1');
    walk(w);
    for (let day = 1; day <= 3; day++) rest(w);
    const before = actor(w);
    assert.equal(before.body.health, 1);
    assert.ok(before.skills.trail.practicedMs > 0);
    const restored = resume(w);
    rest(w);
    rest(restored);
    assert.deepEqual(checkpoint(restored), checkpoint(w));
    const after = actor(w);
    assert.equal(w.players.p1.health, 100);
    assert.ok(w.players.p1.hunger > 80);
    assert.ok(after.body.alive);
    assert.equal(after.now, at(4 * w.dayLength));
    assert.equal(after.randomIdentity.id !== before.randomIdentity.id, seed === 26786);
    for (const key of ['life', 'skills']) assert.deepEqual(after[key], before[key]);
    if (seed === 26786) {
      // Unmodified HF 5.1.3 readings at dawn 5. Traits drift during the night.
      assert.equal(after.traits.honesty, 0.6101634100182567);
      assert.equal(after.values.security, 0.2866927891317755);
    }
    const again = resume(w);
    walk(w);
    walk(again);
    assert.deepEqual(checkpoint(again), checkpoint(w));
    assert.ok(actor(w).skills.trail.practicedMs > before.skills.trail.practicedMs);
  }
});
