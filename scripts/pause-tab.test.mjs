// kit/pause.js: a window blur that follows a Tab press with the page still in view is focus moving to the browser's own
// bar, not the player leaving, so it does not pause (2026-12-14 playtests: Tab opened Pause in Grapevine and Alibi).
import assert from 'node:assert/strict';
import test from 'node:test';

test('a blur right after Tab does not pause; any other blur does', async () => {
  const handlers = {};
  globalThis.addEventListener = (type, f) => { (handlers[type] ||= []).push(f); };
  globalThis.document = { hidden: false, addEventListener() {} };
  const { blurFromTab, onLeave } = await import('../experiments/kit/pause.js');
  let pauses = 0;
  onLeave(() => { pauses++; });
  const fire = (type, event = {}) => { for (const f of handlers[type] || []) f(event); };
  fire('blur');
  assert.equal(pauses, 1, 'a blur with no Tab before it pauses');
  fire('keydown', { key: 'a' }); fire('blur');
  assert.equal(pauses, 2, 'another key does not excuse a blur');
  fire('keydown', { key: 'Tab', metaKey: true }); fire('blur');
  assert.equal(pauses, 3, 'Cmd+Tab, Alt+Tab and Ctrl+Tab switch window or tab: that blur pauses');
  fire('keydown', { key: 'Tab', altKey: true }); fire('blur');
  fire('keydown', { key: 'Tab', ctrlKey: true }); fire('blur');
  assert.equal(pauses, 5);
  fire('keydown', { key: 'Tab', shiftKey: true });
  assert.equal(blurFromTab(), true, 'Shift+Tab is still Tab');
  fire('keydown', { key: 'Tab' });
  assert.equal(blurFromTab(), true);
  fire('blur');
  assert.equal(pauses, 5, 'the blur that Tab causes does not pause');
  assert.equal(blurFromTab(performance.now() + 400), false, 'a blur well after the Tab is a real leave');
  globalThis.document.hidden = true;
  assert.equal(blurFromTab(), false, 'a hidden page is a real leave');
  fire('blur');
  assert.equal(pauses, 6);
  fire('pagehide');
  assert.equal(pauses, 7, 'pagehide still pauses');
});

test('a held pause key toggles only on the initial press', async () => {
  const { isPauseKey } = await import('../experiments/kit/pause.js');
  for (const key of ['p', 'P', 'Escape']) {
    assert.equal(isPauseKey({ key }), true);
    assert.equal(isPauseKey({ key, repeat: true }), false);
  }
});
