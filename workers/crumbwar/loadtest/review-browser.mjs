// Start a local Wrangler server on port 8799. Run with PLAYWRIGHT=<directory with playwright>
// node workers/crumbwar/loadtest/review-browser.mjs. Uses a disposable mobile Chromium context.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INPUT, SNAP } from '../public/crumbwar/shared/proto.js';

const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const { chromium, devices } = require('playwright');
const base = 'http://127.0.0.1:8799';
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 320, height: 640 } });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  for (const file of ['i18n.js', 'save.js']) {
    const path = fileURLToPath(new URL('../../../experiments/kit/' + file, import.meta.url));
    await page.route(base + '/kit/' + file, route => route.fulfill({ path, contentType: 'text/javascript' }));
  }
  await page.route('https://human.adamwhite.work/**', route => route.abort());
  for (const mode of ['classic', 'feast', 'rush']) {
    const path = mode === 'classic' ? '' : mode + '/';
    await page.goto(base + '/crumbwar/' + path + '?lang=en&labRunSource=agent');
    const language = page.locator('#language');
    await language.waitFor();
    for (const lang of ['en', 'tr']) {
      if (lang === 'tr') await language.click();
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      const clipped = await page.evaluate(() => {
        const card = document.querySelector('#card');
        const row = card.querySelector('.modes').getBoundingClientRect();
        return [...card.querySelectorAll('nav a, #language')].filter(el => {
          const r = el.getBoundingClientRect();
          return !r.width || !r.height || r.left < row.left - 1 || r.right > row.right + 1 ||
            r.right > innerWidth || r.left < 0 || card.scrollLeft !== 0;
        }).map(el => el.textContent.trim());
      });
      assert.deepEqual(clipped, [], mode + '/' + lang + ' controls must fit at 320 CSS pixels');
    }
  }
  console.log('PASS all three mode menus fit at 320 CSS pixels in English and Turkish');

  await page.locator('#play').click();
  await page.waitForFunction(() => window.crumbwar?.state.alive);
  // Observe the real send after it succeeds. Capture snapshots on that socket to verify the server ack.
  await page.evaluate(({ input, snap }) => {
    window.inputs = []; window.lastAck = 0;
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (bytes) {
      send.call(this, bytes);
      if (bytes[0] !== input) return;
      if (!window.inputs.length) this.addEventListener('message', e => {
        const r = new DataView(e.data);
        if (r.getUint8(0) === snap) window.lastAck = r.getUint16(5, true);
      });
      window.inputs.push({ seq: bytes[1] | bytes[2] << 8, flags: bytes[4] });
    };
  }, { input: INPUT, snap: SNAP });
  const cdp = await context.newCDPSession(page);
  for (const event of ['blur', 'pagehide']) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 65, y: 450 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 120, y: 450 }] });
    await page.waitForFunction(() => window.inputs.at(-1)?.flags & 1);
    const sent = await page.evaluate(event => {
      const n = window.inputs.length;
      window.dispatchEvent(new Event(event));
      return window.inputs.slice(n);
    }, event);
    assert.deepEqual(sent.map(i => i.flags), [0], event + ' must send neutral before the handler returns');
    await page.waitForFunction(seq => window.lastAck === seq, sent[0].seq);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  console.log('PASS blur and pagehide sent neutral synchronously and the local room acknowledged each input');
} finally {
  await browser.close();
}
