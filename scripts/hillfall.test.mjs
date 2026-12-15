// Hillfall rules: the sim is repeatable, every map is whole, and doing nothing loses. The page is not covered here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, HZ, C, TRAINABLE, OPENERS } from '../experiments/hillfall/sim.js';
import { AI, PERSONA_IDS } from '../experiments/hillfall/ai.js';
import { makeMap, MAP_IDS, CELL } from '../experiments/hillfall/maps.js';

const run = (seed, map, a, b, until = 16 * 60 * HZ) => {
  const sim = new Sim({ seed, map }), ais = [a && new AI(sim, 0, a), b && new AI(sim, 1, b)];
  while (!sim.over && sim.tick < until) { for (const ai of ais) ai?.step(); sim.step(); sim.events.length = 0; }
  return sim;
};

test('the same seed and orders give the same game', () => {
  const a = run(7, 'creek', 'rusher', 'warden', 3000), b = run(7, 'creek', 'rusher', 'warden', 3000);
  assert.equal(a.digest(), b.digest()); assert.notEqual(a.digest(), run(8, 'creek', 'rusher', 'warden', 3000).digest(), 'another seed differs');
});

test('every map joins both hills, every stump and every pile, on open ground, for many seeds', () => {
  for (const id of MAP_IDS) for (let seed = 1; seed <= 12; seed++) {
    const m = makeMap(id, seed), cell = p => Math.floor(p.y / CELL) * m.gw + Math.floor(p.x / CELL), sim = new Sim({ seed, map: id }), f = sim.field(cell(m.hills[0]));
    for (const p of [m.hills[1], ...m.stumps, ...m.piles, ...m.windfall]) { assert.equal(m.block[cell(p)], 0, `${id} ${seed}: a place is on blocked ground`); assert.ok(f[cell(p)] < 65535, `${id} ${seed}: a place cannot be reached`); }
  }
});

test('a side that gives no orders loses, and a side that plays beats it', () => {
  const idle = run(3, 'garden', null, 'warden');
  assert.equal(idle.over?.winner, 1, 'the idle side loses'); assert.ok(idle.tick < C.hardEnd * HZ + 2);
  const played = run(3, 'garden', 'warden', null);
  assert.equal(played.over?.winner, 0);
});

test('orders the rules refuse cost nothing', () => {
  const sim = new Sim({ seed: 1 }); sim.cmd({ t: 'opener', team: 0, kind: 'harvest' }); sim.step();
  const food = sim.teams[0].food; sim.cmd({ t: 'train', team: 0, kind: 'beetle' }); sim.cmd({ t: 'train', team: 0, kind: 'nonsense' }); sim.cmd({ t: 'power', team: 0, kind: 'frenzy', x: 5, y: 5 }); sim.cmd({ t: 'opener', team: 0, kind: 'raid' }); sim.step();
  assert.ok(sim.teams[0].food >= food, 'a tier-two ant before evolving, an unknown ant, a power on cooldown and a second opener are all refused');
  assert.equal(sim.teams[0].queue.length + (sim.teams[0].building ? 1 : 0), 0);
  assert.equal(sim.units.filter(u => u.team === 0).length, C.startWorkers + OPENERS.harvest.units.length);
  assert.deepEqual(TRAINABLE, ['worker', 'soldier', 'spitter', 'beetle', 'wasp']); assert.equal(PERSONA_IDS.length, 4);
});

test('Last Stand sends bigger raids until the hill falls', () => {
  const sim = new Sim({ seed: 2, mode: 'laststand' }); sim.cmd({ t: 'opener', team: 0, kind: 'raid' });
  while (!sim.over && sim.tick < 20 * 60 * HZ) { sim.step(); sim.events.length = 0; }
  assert.equal(sim.over?.winner, 1); assert.ok(sim.wave >= 2, 'more than one raid came');
});
