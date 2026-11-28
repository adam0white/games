import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/crumbwar/shared/config.js';
import * as P from '../public/crumbwar/shared/proto.js';
import { Predictor } from '../public/crumbwar/shared/predict.js';
import { createWorld, addAnt } from '../src/sim.mjs';
import { newView, snapshot } from '../src/net.mjs';
import { mockRoom, join } from './helpers/room.mjs';

test('a held direction refreshes before the room expires it', () => {
  const p = new Predictor();
  assert.ok(p.step(64, true, false));
  const rest = Array.from({ length: C.TICK_HZ - 1 }, () => p.step(64, true, false));
  assert.ok(rest.some(Boolean));
  assert.ok(rest.some(out => !out), 'coalesce unchanged inputs between refreshes');
});

test('the room stops movement after one second without fresh steering', async t => {
  const room = mockRoom(t), c = await join(room);
  room.webSocketMessage(c.ws, P.writeInput(1, 0, true, true));
  for (let i = 0; i < C.TICK_HZ; i++) room.tick();
  const { x, y } = c.ant;
  room.tick();
  assert.deepEqual([c.ant.move, c.ant.sprint, c.ant.x, c.ant.y], [false, false, x, y]);
  room.webSocketMessage(c.ws, P.writeInput(2, 0, true, false));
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
