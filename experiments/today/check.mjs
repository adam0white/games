// The links players receive start nothing that is recorded before the player has seen the recording notice (lab-7rr).
//   PLAYWRIGHT=<dir with playwright> node experiments/today/check.mjs [chromium|webkit]   (both without an argument)
// Each daily on Today (DAILIES in dailies.js, the links /today/ and the share cards send) and each friend's link (a Thumb
// Duel invite with the host waiting in the real relay room, Pair, Paper Pitch, a Lantern race room and a Lantern dare) is
// opened as a first visit: a fresh profile with no save. With no input, the page is resized and put away and back, which
// sends any open run's trace so far, and nothing may have reached the lab or its queue. Then, for Night Bells and the
// Duel, the Start control beside the notice is tapped and the run is recorded, and a returning player's daily link still
// starts and records the daily: the guard must not switch recording off. Runs nightly in Game checks (scripts/nightly-checks.mjs).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { experimentPath } from '../../src/worker.mjs';
import { experimentRoots } from '../../scripts/experiments.mjs';
import { DAILIES } from './dailies.js';
import { answerLab, allowLocalSend, sleep } from '../kit/check/lab-record.mjs';
import { line } from '../duel/relay-check.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), moved = experimentPath(url.pathname);
  if (moved) { res.writeHead(301, { location: `${moved}${url.search}` }); return res.end(); }
  if (url.pathname === '/notes/button.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(''); }
  const path = normalize(decodeURIComponent(url.pathname));
  const dir = experimentRoots.find(d => existsSync(join(root, d, path.split('/')[1] || '.', 'index.html')));
  let file = dir ? join(root, dir, path) : null;
  if (file && path.endsWith('/')) file = join(file, 'index.html');
  try { if (!file || !file.startsWith(root)) throw 0; const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body); }
  catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;

const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const { webkit, chromium, devices } = require('playwright');
const PHONES = { chromium: [chromium, devices['Pixel 7']], webkit: [webkit, devices['iPhone 13']] };
const pick = process.argv.slice(2).filter(a => a in PHONES);

async function phone(browser, device, { seed = null } = {}) {
  const context = await browser.newContext({ ...device });
  const lab = await answerLab(context, base);
  await allowLocalSend(context);
  if (seed) await context.addInitScript(seed);
  await context.routeWebSocket(/\/lab-api\/room\//, line({ latency: 20, jitter: 10, cut: false, sockets: new Set() }));
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  return { context, page, lab, errors };
}
// What the lab has from this page: records it was sent and records waiting in the kit's queue.
const queued = page => page.evaluate(() => JSON.parse(localStorage.getItem('hf-lab-kit-queue') ?? '[]').map(x => x.r));
// No input: a resize (a trace item, if recording is on) and the page put away and shown again, which sends an open run's
// part (kit/lab.js, visibilitychange). A run started behind the notice shows up here.
async function idle(page, ms = 2500) {
  await sleep(ms);
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.width + 1, height: size.height }); await sleep(300);
  await page.setViewportSize(size); await sleep(300);
  for (const state of ['hidden', 'visible']) {
    await page.evaluate(state => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state }); document.dispatchEvent(new Event('visibilitychange')); }, state);
    await sleep(200);
  }
  await sleep(1500);
}
const noticeShown = page => page.evaluate(() => [...document.querySelectorAll('.lab-notice')].some(p => p.checkVisibility?.({ visibilityProperty: true }) ?? p.getClientRects().length > 0));
const kinds = list => list.map(r => `${r.game}:${r.kind}:${r.data?.outcome ?? ''}`);

let failed = 0;
const check = async (name, fn) => {
  try { await fn(); console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${String(e.message ?? e).split('\n').join('\n     ')}`); }
};
// A first visit: nothing reaches the lab, or waits in its queue, before the player's first input.
// waiting: a page that opens its run at load with the notice in sight and its clock stopped until the first touch (only
// Night Vine, on every visit, not only by link): its records before input are allowed while that holds.
async function firstVisit(browser, device, name, href, { after, waiting: open } = {}) {
  await check(`${name}: ${href} sends nothing before the first input`, async () => {
    const p = await phone(browser, device);
    try {
      await p.page.goto(base + href);
      if (open) assert.ok(await noticeShown(p.page), 'the recording notice is in sight at load');
      await idle(p.page);
      let sent = p.lab.sent, waiting = await queued(p.page);
      if (open) { assert.ok(await p.page.evaluate(open), 'the clock has not started'); sent = []; waiting = []; }
      assert.deepEqual({ sent: kinds(sent), queued: kinds(waiting) }, { sent: [], queued: [] }, 'records before any input');
      assert.ok(await noticeShown(p.page), 'the recording notice is in sight');
      if (after) await after(p);
      assert.deepEqual(p.errors, [], 'no page errors');
    } finally { await p.context.close(); }
  });
}
const recorded = (lab, game) => lab.sent.filter(r => r.game === game && r.kind === 'run' && r.data.outcome !== 'between-runs');

for (const engine of pick.length ? pick : Object.keys(PHONES)) {
  const [type, device] = PHONES[engine];
  const browser = await type.launch();
  console.log(`-- ${engine}`);
  try {
    // Every daily players get from Today and its share cards.
    for (const d of DAILIES) {
      // Night Vine opens a bed (and its run) at every load, with the notice on the bed; its clock waits for the first touch.
      if (d.slug === 'vine') { await firstVisit(browser, device, d.slug, d.href, { waiting: () => window.vineState().started === false && window.vineState().time === 0 && window.vineState().mode === 'daily' }); continue; }
      await firstVisit(browser, device, d.slug, d.href, d.slug !== 'night-bells' ? {} : { after: async ({ page, lab }) => {
        // The daily is chosen and its Start is beside the notice and the switch; the clock and the recorder start on the tap.
        assert.ok(await page.locator('#menu .lab-toggle input').isVisible(), 'the switch is beside the notice');
        await page.click('#daily');
        await page.waitForFunction(() => window.bellsState?.().screen === 'play' && !!window.bellsState().daily);
        await page.tap('#pad0'); await idle(page, 500);
        assert.ok(recorded(lab, 'night-bells').length >= 1, 'the daily started from Start is recorded');
      } });
    }
    // The same daily link for a player who has played: it starts the daily at once and records it, as before.
    await check('night-bells: a returning player\'s daily link starts and records the daily', async () => {
      const p = await phone(browser, device, { seed: () => localStorage.setItem('night-bells:save', JSON.stringify({ v: 1, stars: [1, 0, 0, 0, 0, 0, 0, 0], best: 40, sound: false, tries: 2, look: 'amber' })) });
      try {
        await p.page.goto(`${base}/small/night-bells/?daily=1`);
        await p.page.waitForFunction(() => window.bellsState?.().screen === 'play' && !!window.bellsState().daily);
        await idle(p.page, 500);
        assert.ok(recorded(p.lab, 'night-bells').length >= 1, 'recorded');
      } finally { await p.context.close(); }
    });

    // A Thumb Duel invite from a host who is waiting in the room.
    await check('duel: an invite from a waiting host sends nothing before the guest taps Join, then records the match', async () => {
      const host = await phone(browser, device, { seed: () => localStorage.setItem('hf-lab-recording-off', '1') });
      try {
        await host.page.goto(`${base}/duel/?fast=1&lang=en`);
        await host.page.waitForFunction(() => window.duelState?.().screen === 'menu');
        await host.page.click('#toFriend');
        await host.page.waitForFunction(() => window.duelState().link?.state === 'alone', null, { timeout: 10000 });
        const code = await host.page.evaluate(() => window.duelState().link.code);
        await firstVisit(browser, device, 'duel guest', `/duel/?room=${code}&lang=en`, { after: async ({ page, lab }) => {
          assert.equal(await page.inputValue('#fJoin'), code, 'the room is chosen: its code is in the Join field');
          assert.ok(await page.locator('#friend .lab-toggle input').isVisible(), 'the switch is beside the notice');
          await page.click('#fJoinGo');
          await page.waitForFunction(() => window.duelState().screen === 'play', null, { timeout: 15000 });
          await page.evaluate(() => { const c = document.getElementById('c'), at = { pointerId: 9, pointerType: 'touch', clientX: innerWidth / 2, clientY: innerHeight * 0.8, bubbles: true, cancelable: true }; c.dispatchEvent(new PointerEvent('pointerdown', at)); c.dispatchEvent(new PointerEvent('pointerup', at)); }); await idle(page, 2000);
          assert.ok(recorded(lab, 'duel').length >= 1, 'the match after Join is recorded');
        } });
      } finally { await host.context.close(); }
    });
    // Other friends' links: the guest page opens without a host in the room; nothing may start or be recorded either.
    await firstVisit(browser, device, 'pair', '/pair/?room=WXYZ');
    await firstVisit(browser, device, 'pitch', '/small/pitch/?room=WXYZ');
    await firstVisit(browser, device, 'lantern race', '/lantern/?mode=race&room=WXYZ');
    await firstVisit(browser, device, 'lantern dare', '/lantern/?dare=1z.120.0');
  } finally { await browser.close(); }
}
server.close();
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
