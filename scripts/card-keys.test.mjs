// cardKeys (experiments/kit/keys.js): a press meant for the board must not skip a result card, and Enter goes on from it.
import test from 'node:test';
import assert from 'node:assert/strict';

const heard = { keydown: [], keyup: [] };
globalThis.addEventListener = (type, f) => { heard[type]?.push(f); };
const { cardKeys } = await import('../experiments/kit/keys.js');
function press(type, key, { repeat = false, control = false } = {}) {
  const e = { key, repeat, prevented: false, stopped: false, isTrusted: true, target: { closest: () => (control ? {} : null), tagName: 'DIV' },
    preventDefault() { e.prevented = true; }, stopImmediatePropagation() { e.stopped = true; } };
  for (const f of heard[type]) { f(e); if (e.stopped) break; }
  return e;
}
test('cardKeys: quiet at first, then Enter presses the main button and Space is left alone', async () => {
  let clicks = 0, open = true;
  const card = cardKeys(() => open ? { click: () => clicks++ } : null, { quiet: 40 });
  card.shown();
  for (const key of ['Enter', ' ']) {
    assert.ok(press('keydown', key, { control: true }).prevented, 'a press on the focused button just after the card opens does nothing');
    assert.ok(press('keyup', key, { control: true }).prevented, 'nor does letting it go, which is when Space presses a button');
  }
  assert.equal(clicks, 0);
  await new Promise(r => setTimeout(r, 60));
  assert.ok(!press('keydown', ' ').prevented); assert.equal(clicks, 0, 'Space is the game\'s');
  assert.ok(!press('keydown', 'Enter', { control: true }).prevented); assert.equal(clicks, 0, 'a focused control presses itself');
  press('keydown', 'Enter'); assert.equal(clicks, 1);
  open = false; press('keydown', 'Enter'); assert.equal(clicks, 1, 'nothing while no card is up');
});
test('cardKeys: a key held since before the card stays quiet until it is let go', async () => {
  let clicks = 0;
  const card = cardKeys(() => ({ click: () => clicks++ }), { quiet: 20 });
  card.shown(); press('keydown', 'Enter', { repeat: true });
  await new Promise(r => setTimeout(r, 30));
  assert.ok(press('keydown', 'Enter', { repeat: true, control: true }).prevented);
  assert.equal(clicks, 0);
});
