import test from 'node:test';
import assert from 'node:assert/strict';
import { measureWatch, machineScale, scaleOf, REFERENCE_MS } from '../experiments/fox/check/watch-time.mjs';

test('Night watch charges user and system CPU, excluding time descheduled', () => {
  let wall = 0n, user = 0, system = 0;
  const clock = {
    hrtime: { bigint: () => wall },
    threadCpuUsage: (start = { user: 0, system: 0 }) => ({ user: user - start.user, system: system - start.system }),
  };
  const cost = (...times) => measureWatch(() => () => {
    wall += 400_000_000n;
    user += times.shift() * 1000;
    system += 10_000;
  }, clock);
  assert.deepEqual(cost(300, 160, 150), { cpu: [310, 170, 160], wall: [400, 400, 400], median: 170 });
  assert.equal(cost(120, 190, 200).median, 200, 'a real 200 ms overrun still fails the strict limit');
});

test('the limit grows only with a slower machine, and doubled work still fails', () => {
  assert.equal(scaleOf(REFERENCE_MS / 2), 1, 'a faster machine keeps 200 ms');
  assert.equal(scaleOf(REFERENCE_MS), 1);
  assert.equal(scaleOf(REFERENCE_MS * 2), 2);
  assert.equal(scaleOf(REFERENCE_MS * 50), 3, 'never more than three times');
  // The watch costs about 116 ms where the limit was set: twice that fails at every speed up to the cap.
  for (const speed of [1, 2, 3]) assert.ok(116 * speed < 200 * scaleOf(REFERENCE_MS * speed) && 232 * speed > 200 * scaleOf(REFERENCE_MS * speed));
  const scale = machineScale();
  assert.ok(scale >= 1 && scale <= 3, String(scale));
});
