// Night Bells: what the result card says about a night's mistimed taps (experiments/small/night-bells/timing.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lean, mark, GLOW, REACH } from '../experiments/small/night-bells/timing.js';
const taps = (early, late, hits = 4) => [...Array(early).fill({ x: -1.4, miss: true }), ...Array(late).fill({ x: 1.3, miss: true }), ...Array(hits).fill({ x: -.5, miss: false })];

test('a lean is named only when there are enough misses and most go one way', () => {
  assert.equal(lean(taps(0, 0)), null); assert.equal(lean(taps(2, 0)), null, 'two say nothing');
  assert.deepEqual(lean(taps(3, 0)), { early: 3, late: 0, of: 3, key: 'leanEarly' });
  assert.equal(lean(taps(3, 1)).key, 'leanEarly'); assert.equal(lean(taps(1, 3)).key, 'leanLate');
  assert.equal(lean(taps(2, 1)).key, 'leanBoth'); assert.equal(lean(taps(5, 5)).key, 'leanBoth');
  assert.deepEqual(lean(taps(1, 6, 0)), { early: 1, late: 6, of: 7, key: 'leanLate' });
});
test('the strip keeps every tap on it, and a mistimed tap outside the glow', () => {
  assert.equal(mark(0), 50); assert.equal(mark(-REACH), 0); assert.equal(mark(99), 100); assert.equal(mark(-99), 0);
  assert.ok(mark(-1.1) < GLOW[0] && mark(1.1) > GLOW[1] && mark(.9) < GLOW[1]);
});
