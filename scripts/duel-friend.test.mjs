// Thumb Duel's friend link (experiments/duel/friend.js) on the guest's side, against a host page made to send what a real
// host never sends: a count-in that never ends, or a new match in the middle of one. The relay is a stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { friendLink } from '../experiments/duel/friend.js';
import { MSG, VERSION } from '../experiments/duel/net.js';
import { INTRO } from '../experiments/duel/sim.js';

function guest() {
  let hooks = null; const sent = [], gos = [];
  const relay = h => { hooks = h; return { open() {}, send: q => sent.push(q), leave() {}, code: 'ABCD' }; };
  const link = friendLink({ role: 'guest', relay, now: () => 0, onGo: g => gos.push(g) });
  hooks.onStatus('live'); hooks.onPeer(true);
  hooks.onFrame([MSG.hello, VERSION, 0, 12345]);
  return { link, gos, sent, frame: q => hooks.onFrame(q) };
}

test('a guest caps the count-in a host sends at the game\'s own', () => {
  const g = guest();
  g.frame([MSG.go, 1, 777, 6, -1, -1, 1e12]);
  assert.equal(g.gos.length, 1);
  assert.ok(g.gos[0].intro <= INTRO, `intro ${g.gos[0].intro} s`);
});

test('a guest takes a new match only after asking for another', () => {
  const g = guest();
  g.frame([MSG.go, 1, 777, 6, -1, -1, 0]);
  g.frame([MSG.go, 2, 999, 6, -1, -1, 0]);
  assert.equal(g.gos.length, 1, 'a second go mid-match is ignored');
  assert.equal(g.link.go.id, 1);
  g.link.again();
  g.frame([MSG.go, 2, 999, 6, -1, -1, 0]);
  assert.equal(g.gos.length, 2, 'the rematch both asked for starts');
  assert.equal(g.link.go.id, 2);
});
