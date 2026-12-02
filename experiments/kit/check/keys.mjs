// Keyboard play in a game's check (kit/keys.js): Tab, never a click, to reach a button or the board, and what a keyboard
// player sees while the board has focus. One desktop Chromium page; the game's own check asserts what one action did.
//   await keyPlay(chromium, `${base}/flock/`, async page => { await tabTo(page, '#play'); ... await keyShown(page, '#field'); });
import assert from 'node:assert/strict';

// { back: true } walks Shift+Tab: after Play the board sits before the hidden menu, and a Tab past the page's last control
// leaves the page, which pauses most games.
export async function tabTo(page, selector, { back = false, max = 60 } = {}) {
  for (let i = 0; i < max; i++) {
    if (await page.evaluate(s => !!document.activeElement?.matches(s), selector)) return;
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  }
  throw new Error(`Tab does not reach ${selector}`);
}

// The board has keyboard focus, its outline is drawn and the keys' line is on screen.
export async function keyShown(page, selector) {
  await page.waitForFunction(() => !!document.querySelector('.kit-keys.on'), null, { timeout: 2000 }).catch(() => {}); // the line comes on the next frame
  const v = await page.evaluate(s => { const el = document.querySelector(s); return { focus: el.matches(':focus-visible'), outline: getComputedStyle(el).outlineStyle, tip: document.querySelector('.kit-keys.on')?.textContent ?? '' }; }, selector);
  assert.ok(v.focus && v.outline !== 'none' && v.tip.length > 10, `${selector} shows keyboard focus and the keys: ${JSON.stringify(v)}`);
}

export async function keyPlay(engine, url, play, { init } = {}) {
  const browser = await engine.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.route(/^https:\/\//, route => route.abort()); // nothing leaves the machine: no lab records, no notes
    if (init) await context.addInitScript(init);
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(url, { waitUntil: 'load' });
    await play(page);
    assert.deepEqual(errors, [], 'no page errors in keyboard play');
  } finally { await browser.close(); }
}
