import assert from 'node:assert/strict';
import test from 'node:test';
import { practiceOrders } from '../public/crumbwar/haul/practice.js';
import { HZ, createHaul, setPull, stepHaul } from '../public/crumbwar/haul/sim.js';

test('Practice gathers sugar and demonstrates the same four orders as the round clock shortens', () => {
  for (const layout of ['short-haul', 'short-sugar']) for (const round of [1, 8]) {
    const s = createHaul(1, { layout, round });
    const orders = [];
    while (!s.result) {
      if (s.tick === 4 * HZ) setPull(s, 0, 8);
      practiceOrders(s, 1, e => orders.push([e.tick / HZ, e.pull ?? e.effect]));
      stepHaul(s);
    }
    assert.deepEqual(orders, [[5, 4], [8, 'rush'], [14, 6], [22, 'grip']]);
    assert.ok(s.deliveries[1].sugar > 0);
  }
});

test('Practice can miss a purchase and never borrows points or retries the tap', () => {
  const s = createHaul(1);
  s.tick = 8 * HZ;
  s.pull[1] = 5;
  const orders = [];
  practiceOrders(s, 1, e => orders.push(e));
  s.tick++;
  s.banks[1] = 100;
  practiceOrders(s, 1, e => orders.push(e));
  assert.deepEqual(orders, []);
  assert.equal(s.effects[1].rush, 0);
  assert.equal(s.banks[1], 100);
});
