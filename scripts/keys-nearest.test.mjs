import test from 'node:test';
import assert from 'node:assert/strict';
import { nearest } from '../experiments/kit/keys.js';

test('nearest: the cone first, then anything on that side, so every point can be reached', () => {
  const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 2, y: -30 }, { x: -5, y: 40 }];
  assert.equal(nearest(pts, 0, [1, 0]), 1, 'a point in the cone wins');
  assert.equal(nearest(pts, 0, [0, -1]), 2);
  // Only a steep diagonal lies to the right of point 1's column: outside the 60 degree cone, still reached.
  const steep = [{ x: 0, y: 0 }, { x: 3, y: -40 }];
  assert.equal(nearest(steep, 0, [1, 0]), 1, 'a steep diagonal is reached when the cone is empty');
  assert.equal(nearest(steep, 0, [-1, 0]), -1, 'nothing on the other side');
  assert.equal(nearest(pts, 0, [-1, 0]), 3, 'left reaches the only point on the left, though it is nearly straight down');
});
