import test from 'node:test';
import assert from 'node:assert/strict';
import { measureWatch } from '../experiments/fox/check/watch-time.mjs';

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
