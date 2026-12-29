import assert from 'node:assert/strict';
import test from 'node:test';
import { settle, move } from '../experiments/exile/hf/playback.js';
import { forSeat, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { interval } from '../experiments/exile/hf/ensemble-cast.js';
import { received } from '../experiments/exile/frontier/road-kitchens.js';
import { notchPractice } from '../experiments/exile/frontier/story/notch.js';
import { act, ask, founder, finish, reject } from './exile-coat-fixture.mjs';

test('Seven kitchen gifts count equally through the family book and the stall. Stocking a market is separate.', () => {
  function run(kind) {
    const s = settle({ seed: 258, difficulty: 'hearth', lived: true }), { w } = s, p = w.players.p1;
    founder(w, p);
    finish(w, p, 'home', 'tenant plan sign');
    if (kind === 'single') {
      for (let i = 0; i < 7; i++) act(w, p, { kind: 'provision', key: 'grain', site: 'camp', day: w.day, received: received(w) });
    } else {
      const q = ask(w, p, 'home', kind, 'notch');
      assert.equal(notchPractice(act(w, p, q)), null);
      reject(w, p, q);
    }
    assert.deepEqual(p.training.skills, {});
    move(s, interval, {});
    const first = p.training.skills.care?.minutes;
    const waiting = forSeat(w, p.id).players[p.id].practiceWaiting;
    // The remaining 43 ticks of care must survive closing the household.
    s.w = reopen(snapshot(w));
    const q = s.w.players[p.id];
    move(s, interval, {});
    const care = structuredClone(q.training.skills.care);
    assert.equal(forSeat(s.w, q.id).players[q.id].pendingPractice, undefined);
    move(s, interval, {});
    assert.deepEqual(q.training.skills.care, care, 'idle time cannot repeat a gift');
    return { stock: received(s.w), grain: q.bag.grain, xp: q.xp, first, waiting, care };
  }
  const single = run('single');
  assert.equal(single.stock, 7);
  // Seven portions take 168 ticks, longer than one half-hour (125 ticks).
  assert.equal(single.first, 30);
  assert.equal(single.waiting, true);
  assert.equal(single.care.minutes, 40);
  assert.deepEqual(run('kitchens'), single);
  const stall = run('stall');
  assert.equal(stall.first, undefined);
  assert.equal(stall.care, undefined);
});
