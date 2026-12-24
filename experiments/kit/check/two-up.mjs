// The side-by-side page /kit/two-up/ (docs/agent-play.md): PLAYWRIGHT=<dir with playwright> node experiments/kit/check/two-up.mjs [game ...]
// One Chromium tab, the real game pages and the server's own rooms (scripts/room-bundle.mjs). For each game: both players
// get into one room. For Thumb Duel also a cut line, a frame reload and a duplicated tab. After every step the browser's
// own storage must be exactly what the first player left there, and no request may carry a cookie or go to the lab.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { roomBundle } from '../../../scripts/room-bundle.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), bundle = await roomBundle(resolve(root, '..'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const cookies = [], outside = [], api = [];
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname === '/kit/two-up/rooms.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(bundle); }
  if (/^\/(lab-api|account-api|r$)/.test(pathname)) { api.push(pathname); if (req.headers.cookie) cookies.push(pathname); res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{}'); }
  let file = normalize(join(root, decodeURIComponent(pathname))); if (pathname.endsWith('/')) file = join(file, 'index.html');
  try { if (!file.startsWith(root)) throw 0; const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body); } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'playwright') : 'playwright');
const browser = await chromium.launch({ args: process.env.CHROME_ARGS?.split(' ') ?? [] });
const only = process.argv.slice(2), games = ['duel', 'pitch', 'pair', 'lantern-race'].filter(g => !only.length || only.includes(g));
const slow = 30_000;
// What each player presses to get in, and what shows that both are there.
const WAYS = {
  duel: { press: ['#fJoinGo'], together: f => f.evaluate(() => { const s = window.duelState?.(); return !!s?.link && ['vs', 'count', 'play', 'duel', 'intro', 'point', 'pick'].includes(s.phase) || s?.screen === null || s?.screen === ''; }) },
  pitch: { press: ['#joinForm button'], together: f => f.evaluate(() => /your (move|turn)|friend's (move|turn)|to move|turn/i.test(document.body.innerText) && !/waiting for your friend|reconnecting/i.test(document.body.innerText)) },
  pair: { press: ['#joinGo', '#startGo'], together: f => f.evaluate(() => !!document.querySelector('.screen.on:not(#link)')) },
  'lantern-race': { press: ['#raceQuick'], together: f => f.evaluate(() => document.querySelectorAll('#raceTags > *, .race-tag, #racePeers > *').length >= 2 || (document.body.innerText.match(/Lantern/g) ?? []).length >= 2) },
};
let failed = 0;
for (const game of games) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } }), page = await context.newPage(), errors = [];
  await context.addCookies([{ name: 'first', value: 'player', url: base }]);
  await context.route(url => url.origin !== base, route => { outside.push(route.request().url()); return route.abort(); });
  page.on('pageerror', e => errors.push(String(e)));
  const seat = async n => { const h = await page.locator(`.seat:nth-child(${n}) iframe`).elementHandle(); return h.contentFrame(); };
  const own = () => page.evaluate(async () => JSON.stringify([Object.entries(localStorage).sort(), Object.entries(sessionStorage).sort(), await caches.keys()]));
  const until = async (fn, what) => { const end = Date.now() + slow; for (;;) { try { if (await fn()) return; } catch {} if (Date.now() > end) throw new Error(`timed out: ${what}`); await page.waitForTimeout(150); } };
  const enter = async n => {
    for (const s of WAYS[game].press) { const b = page.frameLocator(`.seat:nth-child(${n}) iframe`).locator(s); try { await b.waitFor({ state: 'visible', timeout: 15000 }); await b.click({ timeout: 15000 }); } catch (e) { if (process.env.LOUD) console.log(game, n, s, String(e).split('\n')[0]); } }
  };
  try {
    // The browser's first player: a name, a club and a save that must come out untouched.
    await page.goto(`${base}/kit/two-up/seat.html`); assert.match(await page.locator('body').innerText(), /only works inside/);
    await page.evaluate(() => { localStorage.setItem('duel-save', '{"matches":7}'); localStorage.setItem('pitch:v1', 'mine'); localStorage.setItem('hf-lab-player', 'a'.repeat(32)); sessionStorage.setItem('mine', '1'); });
    await page.evaluate(() => caches.open('pp-offline-check')); // the first player's offline copies
    const before = await own();
    await page.goto(`${base}/kit/two-up/?game=${game}&room=QRST`);
    await Promise.all([1, 2].map(enter));
    await until(async () => (await Promise.all([1, 2].map(async n => WAYS[game].together(await seat(n))))).every(Boolean), 'both players in one room');
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `two-up-${game}.png`) });
    if (game === 'pitch') {
      await page.locator('#fresh').click(); await Promise.all([1, 2].map(enter));
      await until(async () => (await Promise.all([1, 2].map(async n => WAYS.pitch.together(await seat(n))))).every(Boolean), 'two new players in a new room');
    }
    if (game === 'duel') {
      const link = async n => (await seat(n)).evaluate(() => window.duelState().link);
      await until(async () => (await link(1)) && (await link(2)), 'a duel on both sides');
      await page.locator('.seat:nth-child(1) .cut').click(); await page.waitForTimeout(700); await page.locator('.seat:nth-child(1) .cut').click();
      await page.locator('#copy').click(); await enter(2);
      await until(async () => /open in another tab/i.test(await (await seat(2)).evaluate(() => document.body.innerText)), 'the duplicated tab says the seat is open elsewhere');
      await page.locator('.seat:nth-child(2) .again').click(); await page.waitForTimeout(800);
      // The game's own ways out stay inside the frame and inside the player.
      await (await seat(2)).evaluate(() => { location.href = '/haul/'; }); await until(async () => /Not opened here/.test(await page.locator('.seat:nth-child(2) .said').innerText()), 'a page outside the list is refused');
      await (await seat(2)).evaluate(() => { location.href = '/party/'; }); await until(async () => (await seat(2)).evaluate(() => location.pathname === '/party/' && localStorage.getItem('hf-lab-recording-off') === '1'), 'a link keeps the player');
      await (await seat(2)).evaluate(() => { location.reload(); }); await page.waitForTimeout(800);
      await until(async () => (await seat(2)).evaluate(() => location.pathname === '/party/' && localStorage.getItem('hf-lab-recording-off') === '1'), 'a reload keeps the player');
    }
    // Away and back: whatever the browser restores, no frame may hold a game on the first player's saves.
    await page.goto(`${base}/kit/two-up/seat.html`); await page.goBack(); await page.waitForTimeout(1500);
    for (const f of page.frames().slice(1)) assert.ok(await f.evaluate(() => localStorage.getItem('hf-lab-recording-off') === '1' && !navigator.serviceWorker), 'a restored frame has its own player');
    assert.equal(await own(), before, 'the first player\'s storage changed');
    assert.deepEqual(errors, []); console.log('ok', game);
  } catch (e) { failed++; console.log('FAIL', game, String(e.stack).split('\n').slice(0, 3).join(' | '), errors.slice(0, 5)); if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `two-up-${game}-fail.png`) }).catch(() => {}); }
  await context.close();
}
try { assert.deepEqual(cookies, [], 'a cookie was sent'); assert.deepEqual(outside.filter(u => /human\.adamwhite\.work/.test(u)), [], 'the lab was called'); assert.ok(!api.includes('/r'), 'a visit was counted'); } catch (e) { failed++; console.log('FAIL', e.message); }
await browser.close(); server.close(); process.exit(failed ? 1 : 0);
