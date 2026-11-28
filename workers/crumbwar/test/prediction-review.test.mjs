import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/crumbwar/shared/config.js';
import * as P from '../public/crumbwar/shared/proto.js';
import { Predictor } from '../public/crumbwar/shared/predict.js';
import { createWorld, addAnt, setInput, step } from '../src/sim.mjs';
import { newView, snapshot } from '../src/net.mjs';
import { mockRoom, join } from './helpers/room.mjs';

test('held steering renews every ten local ticks', () => {
  const p = new Predictor();
  const sent = [];
  for (let tick = 1; tick <= 30; tick++) if (p.step(64, true, false)) sent.push(tick);
  assert.deepEqual(sent, [1, 11, 21]);
});

test('the room tolerates a delayed renewal and stops steering after two silent seconds', async t => {
  const room = mockRoom(t), c = await join(room);
  room.webSocketMessage(c.ws, P.writeInput(1, 0, true, true));
  for (let i = 0; i < 30; i++) room.tick();
  assert.deepEqual([c.ant.move, c.ant.sprint], [true, true], '1.5-second gap between deliveries');
  room.webSocketMessage(c.ws, P.writeInput(2, 0, true, true));
  for (let i = 0; i < 2 * C.TICK_HZ; i++) room.tick();
  assert.equal(c.ant.move, true, 'renewal restarts the deadline');
  const { x, y } = c.ant;
  room.tick();
  assert.deepEqual([c.ant.move, c.ant.sprint, c.ant.x, c.ant.y], [false, false, x, y]);
  room.webSocketMessage(c.ws, P.writeInput(3, 0, true, false));
  room.tick();
  assert.ok(c.ant.x > x);
});

for (const mode of ['feast', 'rush', 'classic']) {
  test(mode + ' prediction follows the snapshot movement phase', () => {
    const p = new Predictor(mode), w = createWorld(17, mode), a = addAnt(w, 0, false, 2, 3);
    function reconcile() {
      const r = new P.Reader(snapshot(w, a, newView(), 1));
      r.u8();
      const s = P.readSnap(r, new Map(), new Map(), C.POS_Q, C.OWN_Q);
      p.onSnap(s);
      return s.x;
    }
    p.step(0, true, true);
    w.breakUntil = w.tick + 160;
    const x = reconcile();
    assert.ok(p.step(0, true, false), 'accept input changes during break');
    if (mode === 'classic') {
      assert.notEqual(p.me.x, x, 'Classic lets players move');
      return;
    }
    assert.equal(p.me.x, x);
    reconcile();
    assert.deepEqual([p.replayed, p.ex, p.ey], [0, 0, 0]);
    w.breakUntil = 0;
    reconcile();
    assert.equal(p.replayed, 0, 'do not replay break inputs across the restart');
    p.step(0, true, false);
    assert.notEqual(p.me.x, x);
  });
}

for (const mode of ['feast', 'rush']) {
  test(mode + ' stops at the scheduled cutoff before the frozen snapshot arrives', () => {
    const p = new Predictor(mode), w = createWorld(17, mode), a = addAnt(w, 0, false, 2, 3);
    w.tick = 100; w.roundEnd = 104;
    p.step(0, true, false);
    setInput(w, a, 0, true, false);
    step(w);
    // Local tick 1 corresponds to server tick 101.
    const view = newView();
    const read = () => {
      const r = new P.Reader(snapshot(w, a, view, 1)); r.u8();
      return P.readSnap(r, new Map(), new Map(), C.POS_Q, C.OWN_Q);
    };
    p.onSnap(read());
    step(w);
    const delayed = read();
    p.step(0, true, false);
    p.step(0, true, false);
    const lastActive = [p.me.x, p.me.y];
    p.step(0, true, false);
    p.step(0, true, false);
    assert.deepEqual([p.me.x, p.me.y], lastActive, 'freeze before a break snapshot');
    p.onSnap(delayed);
    assert.equal(p.replayed, 1, 'only server tick 103 is an active tick after the delayed snapshot');
    assert.ok(Math.hypot(p.me.x - lastActive[0], p.me.y - lastActive[1]) < 0.25);
  });

  test(mode + ' replays outstanding inputs from the authoritative new-round spawn', () => {
    const p = new Predictor(mode), w = createWorld(17, mode), a = addAnt(w, 0, false, 2, 3);
    w.roundEnd = 1;
    step(w);
    w.tick = w.breakUntil - 2;
    const view = newView();
    const read = ack => {
      const r = new P.Reader(snapshot(w, a, view, ack)); r.u8();
      return P.readSnap(r, new Map(), new Map(), C.POS_Q, C.OWN_Q);
    };
    p.onSnap(read(0));
    p.step(0, true, false);
    setInput(w, a, 0, true, false);
    step(w);
    p.onSnap(read(1));
    p.step(0, true, false);
    step(w); // First active tick places the ant at its new spawn.
    const delayed = read(1);
    for (let i = 0; i < 3; i++) { p.step(0, true, false); step(w); }
    p.onSnap(delayed);
    assert.equal(p.replayed, 3, 'play every local movement tick after the snapshot');
    assert.ok(Math.hypot(p.me.x - a.x, p.me.y - a.y) < 0.5, 'replay starts from the new spawn');
    assert.deepEqual([p.ex, p.ey], [0, 0], 'discard visual offsets from the old spawn');
  });
}
