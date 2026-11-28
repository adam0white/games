import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grade, toward } from '../experiments/kit/curve.js';

test('grade starts at 0, is steep early, never stops rising', () => {
  assert.equal(grade(0, 6), 0); assert.equal(grade(-3, 6), 0); assert.equal(grade(NaN, 6), 0);
  assert.ok(Math.abs(grade(6, 6) - Math.LN2) < 1e-12);
  const early = grade(2, 6) - grade(0, 6), late = grade(20, 6) - grade(18, 6);
  assert.ok(early > 3 * late, 'the first steps move it most');
  assert.ok(grade(1e6, 6) > grade(1e5, 6), 'no ceiling');
});
test('toward starts at start, is halfway at half, and never passes its limit', () => {
  assert.equal(toward(500, 200, 0), 500);
  assert.ok(Math.abs(toward(500, 200, grade(6, 6)) - 350) < 1e-9);
  let last = 500; for (const p of [1, 3, 10, 100, 1e6]) { const v = toward(500, 200, grade(p, 6)); assert.ok(v < last && v > 200); last = v; }
  assert.ok(toward(1, 3, grade(1e9, 6)) < 3 && toward(1, 3, 2) > 1, 'works upward too');
});
