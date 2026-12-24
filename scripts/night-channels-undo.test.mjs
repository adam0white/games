// Night Channels: Undo (experiments/small/night-channels/undo.js). A garden after an undone stroke is the garden in
// which that stroke was never drawn, to the last digit, so a best or a daily made with Undo is an honest one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, dig, tick } from '../experiments/small/night-channels/sim.js';
import { par } from '../experiments/small/night-channels/plan.js';
import { mark, back } from '../experiments/small/night-channels/undo.js';

const rules = { create, dig, tick };
const run = (s, n) => { for (let k = 0; k < n && !s.won; k++) tick(s); };
const wrong = s => s.cells.findIndex((c, i) => (c.kind === 'soil' || c.kind === 'sand') && !c.dug && i > 40);

test('a stroke taken back leaves no trace: every garden and a daily play on as if it was never drawn', () => {
  for (const [n, day] of [...Array.from({ length: 30 }, (_, i) => [i + 1, null]), [10, '2026-12-24']]) {
    const drags = par(rules, n, day).drags, plain = create(n, day), undone = create(n, day);
    const cells = undone.cells;
    run(plain, 40); run(undone, 40);
    for (const d of drags) {
      const m = mark(undone);
      assert.equal(dig(undone, wrong(undone)), true); run(undone, 90);
      assert.notDeepEqual(undone, plain, 'the stroke did change garden ' + n);
      back(undone, m);
      assert.deepEqual(undone, plain, 'garden ' + n);
      for (const s of [plain, undone]) { for (const i of d) dig(s, i); run(s, 25); }
    }
    run(plain, 6000); run(undone, 6000);
    assert.equal(undone.won, true, 'garden ' + n + ' flowers');
    assert.deepEqual(undone, plain);
    assert.equal(undone.cells, cells, 'the same objects are kept: the painted hillside and the key ring hold on to them');
  }
});
