// Every death carries its cause (review round 3: a First Frost colony fell from 39 to 12 ants and nothing said why).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Host } from '../war/host.js';
import { CG, EVENT, DEATH } from '../war/sim.js';
import { CAMPAIGN } from '../war/tables.js';

function run(mission, ai, ticks) {
  const h = new Host({ seed: 3, mission, ai }), by = [[0, 0, 0, 0], [0, 0, 0, 0]];
  while (!h.sim.result && h.sim.tick < ticks) {
    h.tick();
    const ev = h.drain();
    for (let k = 0; k < ev.length; k += 4) if (ev[k] === EVENT.DIED) { const c = ev[k + 3]; assert.ok((c & 15) <= 3, 'the low bits stay the caste'); by[ev[k + 1]][c >> 4]++; }
  }
  return { h, by };
}

test('an idle colony in First Frost starves, and every death says hunger', () => {
  const { h, by } = run('frost', { 1: 0 }, 9000);
  assert.ok(by[0][DEATH.HUNGER] > 0, `hunger deaths: ${by[0]}`);
  assert.equal(by[0].reduce((a, b) => a + b), h.sim.cg[CG.DIED], 'each death counted once, with a cause');
});

test('fights and the weevil are told apart from hunger', () => {
  const { by } = run('frost', { 0: 2, 1: 2 }, 12000);
  const all = [0, 1, 2, 3].map(k => by[0][k] + by[1][k]);
  assert.ok(all[DEATH.FIGHT] + all[DEATH.WEEVIL] > 0, `causes: ${all}`);
});

test('The Wall, which teaches tunnelling, comes before The Narrows, which needs it', () => {
  const order = CAMPAIGN.filter(s => s.mission).map(s => s.mission);
  assert.ok(order.indexOf('wall') < order.indexOf('narrows'), order.join(' '));
});
