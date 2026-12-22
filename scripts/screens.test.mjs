import assert from 'node:assert/strict';
import test from 'node:test';
import { screens } from '../experiments/kit/screens.js';

test('opening a card focuses its visible main action and keeps a held key off it', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const listeners = {};
  globalThis.addEventListener = (type, fn) => { listeners[type] = fn; };
  const button = {
    isConnected: true, checkVisibility: () => true, getBoundingClientRect: () => ({ left: 0, top: 0, width: 90, height: 44 }),
    focus(opts) { assert.equal(opts.preventScroll, true); document.activeElement = this; },
    closest: selector => selector.includes('button,') ? button : null,
  };
  const heading = { matches: () => true }, input = { tagName: 'INPUT', matches: () => false, closest: selector => selector.includes('input') ? input : null };
  const card = {
    classList: { toggle() {} }, contains: el => [button, heading, input].includes(el),
    querySelectorAll: selector => selector.includes('button.main') ? [{ ...button, disabled: true }, { ...button, checkVisibility: () => false }, button] : [],
  };
  globalThis.document = { body: {}, getElementById: () => card, querySelector: () => null, elementFromPoint: () => button };
  const press = (type, key, repeat = false) => {
    let prevented = false;
    listeners[type]({ target: document.activeElement, key, repeat, preventDefault() { prevented = true; }, stopImmediatePropagation() {} });
    return prevented;
  };
  try {
    const show = screens(['result']);
    show('play'); show('result'); await Promise.resolve();
    assert.equal(document.activeElement, button);
    t.mock.timers.tick(699);
    assert.ok(press('keydown', 'Enter'));
    assert.ok(press('keydown', ' ', true));
    t.mock.timers.tick(1);
    assert.ok(press('keydown', ' ', true));
    assert.ok(press('keyup', ' '));
    show('result'); // redrawing the same card must not restart quiet time
    assert.equal(press('keydown', 'Enter'), false);
    assert.ok(press('keydown', 'Enter', true), 'even a first repeat after the quiet time is blocked');
    assert.ok(press('keyup', 'Enter'));
    show('play'); show('result'); document.activeElement = heading; await Promise.resolve();
    assert.equal(document.activeElement, heading);
    t.mock.timers.tick(700);
    assert.equal(document.activeElement, button);
    show('play'); show('result'); document.activeElement = heading; await Promise.resolve();
    document.activeElement = input;
    assert.equal(press('keydown', ' '), false);
    t.mock.timers.tick(700);
    assert.equal(document.activeElement, input);
    show('play'); show('result');
    const dialog = document.activeElement = {};
    document.querySelector = () => ({ contains: () => false, getClientRects: () => [{}] });
    await Promise.resolve();
    assert.equal(document.activeElement, dialog, 'a dialog above the card keeps focus');
    document.querySelector = () => null;
    show('play'); show('result'); show('play'); document.activeElement = document.body;
    await Promise.resolve(); t.mock.timers.tick(700);
    assert.equal(document.activeElement, document.body);
  } finally { delete globalThis.addEventListener; delete globalThis.document; }
});
