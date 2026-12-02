// kit/lockstep.js: a frame from the friend's phone files inputs only for ticks a real friend could have sent.
// The relay checks that a frame is short integers, nothing more, so a changed page could otherwise file inputs for
// ticks far in the future or at fractional ticks. Those are never stepped and never deleted, so the map grows for
// as long as the match lasts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lockstep } from '../experiments/kit/lockstep.js';

// A frame of `count` empty inputs starting at tick `first`: [id, ack, checkTick, checkHash, first, count, ...].
const frame = (id, first, count) => [id, -1, -1, 0, first, count, ...Array(count).fill(0)];

test('a frame for ticks far ahead of the match is refused and files nothing', () => {
  const ls = lockstep({ id: 1, delay: 6 });
  for (let k = 0; k < 100; k++) ls.receive(frame(1, 1e9 + k * 50, 50));
  assert.equal(ls.stats.theirs, 0);
  assert.equal(ls.receive(frame(1, 5000, 10)), false);
  assert.equal(ls.receive(frame(1, 2 ** 40, 1)), false);
});

test('a frame with a tick that is not a whole number is refused', () => {
  const ls = lockstep({ id: 1, delay: 6 });
  assert.equal(ls.receive(frame(1, 6.5, 3)), false);
  assert.equal(ls.receive(frame(1, '6', 3)), false);
  assert.equal(ls.receive([1, -1, -1, 0, 6, 1.5, 0, 0]), false);
  assert.equal(ls.stats.theirs, 0);
});

test('a real friend’s frames, up to the largest delay a duel uses, are still filed and stepped', () => {
  // Thumb Duel's delay goes up to 15 ticks (experiments/duel/net.js DELAY.max); both phones may be at their largest.
  const a = lockstep({ id: 1, delay: 15 }), b = lockstep({ id: 1, delay: 15 });
  let steps = 0;
  for (let i = 0; i < 400; i++) {
    for (const ls of [a, b]) if (ls.canSample()) ls.push([i % 3]);
    const fa = a.frame(i * 50), fb = b.frame(i * 50);
    if (fa) assert.equal(b.receive(fa, i * 50), true);
    if (fb) assert.equal(a.receive(fb, i * 50), true);
    const pa = a.ready(), pb = b.ready();
    if (pa && pb) { a.advance(); b.advance(); steps++; }
  }
  assert.ok(steps > 350, `stepped ${steps}`);
  assert.equal(a.mismatch, null);
  // A friend one full delay ahead of this phone (it stamped its input at its own tick + 15, its tick 15 ahead of ours).
  const c = lockstep({ id: 2, delay: 15 });
  assert.equal(c.receive(frame(2, 30, 1)), true);
  assert.equal(c.stats.theirs, 1);
});

test('a friend that never confirms does not make each frame slower and slower', () => {
  // A changed page can send its inputs and keep its ack at -1. Every resend then starts from the first unconfirmed
  // tick, and the frame must still be built in time proportional to what fits in it, not to every tick held.
  const ls = lockstep({ id: 1, delay: 6 });
  for (let t = 0; t < 30000; t++) {
    if (ls.canSample()) ls.push([t % 2]);
    ls.receive(frame(1, ls.tick, 1));
    if (ls.ready()) ls.advance();
  }
  assert.ok(ls.tick > 29000);
  ls.frame(0); ls.frame(1000); // the second is a resend from the gap
  const started = performance.now();
  for (let i = 1; i <= 5; i++) assert.ok(ls.frame(i * 1000));
  const ms = performance.now() - started;
  assert.ok(ms < 200, `five frames took ${ms.toFixed(0)} ms`);
});

test('the frame edge: the last tick at tick + ahead is filed, one past it is refused', () => {
  const ls = lockstep({ id: 1, delay: 6, ahead: 100 });
  assert.equal(ls.receive(frame(1, 98, 3)), true);
  assert.equal(ls.receive(frame(1, 99, 3)), false);
});

test('a truncated frame leaves no input, acknowledgment, or checksum behind', () => {
  const frame = [1, 6, 0, 25, 6, 3, 2, 31, 32, -1, 1, 33];
  const fresh = lockstep({ id: 1 });
  fresh.check(0, 24);
  const before = fresh.stats;
  assert.equal(fresh.receive(frame), true);
  for (let end = 0; end < frame.length; end++) {
    const ls = lockstep({ id: 1 });
    ls.check(0, 24);
    assert.equal(ls.receive(frame.slice(0, end)), false, `truncated at ${end}`);
    assert.deepEqual(ls.stats, before, `state after truncation at ${end}`);
    assert.equal(ls.mismatch, null);
    assert.equal(ls.receive(frame), true);
    assert.deepEqual(ls.stats, fresh.stats);
    assert.equal(ls.mismatch, fresh.mismatch);
  }
});
