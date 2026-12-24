// Browser acceptance: PLAYWRIGHT=<directory containing playwright> SHOTS=<folder> node experiments/sling/check.mjs [webkit|chromium]
// Plays the page with real pointer gestures: the first three gardens from the stored par routes (timed from the
// tap on Play), a lost garden, the acorn and the thistle, today's garden with a stubbed board, the settings, Turkish,
// a save from before the rebuild, the way back to the small games, pause, leaving the page and turning the phone.
// Serves experiments/ on its own free port and stubs the notes, recording and daily-board endpoints.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { LEVELS, level, daily, solve, create, launch, select, choose, busy, RADIUS, step as tick } from './sim.js';
import { watch, why, replayThrow, widen, openTo } from './page-notes.js';
import { judge } from './proof.mjs';
import { ROUTES } from './routes.js';
import { assertTomorrow } from '../kit/check/tomorrow.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS || '/private/tmp/sling-check/screenshots';
await mkdir(SHOTS, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/notes/button.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(''); }
  let file = resolve(root, `.${decodeURIComponent(pathname)}`);
  if (pathname.endsWith('/')) file = join(file, 'index.html');
  try {
    assert.ok(file.startsWith(root + sep));
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(import.meta.url);
const playwright = process.env.PLAYWRIGHT
  ? join(resolve(process.env.PLAYWRIGHT), 'playwright')
  : require.resolve('playwright', { paths: [join(root, 'sling'), join(homedir(), 'code/human-framework/node_modules')] });
const { webkit, chromium, devices } = require(playwright);
const PHONES = { webkit: [webkit, devices['iPhone 13']], chromium: [chromium, devices['Pixel 7']] };
// A date whose garden has no wind and no bird: its route then plays the same whenever the finger lets go.
const DATE = (() => { for (let d = new Date('2026-11-23T00:00:00Z'), n = 0; n < 60; n++, d = new Date(d.getTime() + 86400000)) { const key = d.toISOString().slice(0, 10), l = daily(key); if (!l.wind && !l.birds.length) return key; } throw new Error('no still daily in sixty days'); })();
const sleep = ms => new Promise(done => setTimeout(done, ms));
const state = page => page.evaluate(() => window.slingState());
const shot = (page, phone, name) => page.screenshot({ path: join(SHOTS, `${phone}-${name}.png`) });
async function step(name, run) {
  try { return await run(); }
  catch (error) { throw new Error(`${name}: ${error.message}`, { cause: error }); }
}
async function until(page, fn, label, timeout = 12000, arg = null) {
  try { await page.waitForFunction(fn, arg, { timeout }); }
  catch { throw new Error(`timed out: ${label}; state=${JSON.stringify(await state(page).catch(() => null))}`); }
}
async function open(browser, device) {
  const context = await browser.newContext(device), page = await context.newPage();
  const errors = [], requests = [], labSent = [];
  let fault = '', held = null;
  await context.addInitScript(() => { localStorage.setItem('hf-lab-send-localhost', '1'); });
  await context.route('**/lab-api/board/sling**', async route => {
    const req = route.request();
    requests.push({ method: req.method(), url: req.url(), body: req.postDataJSON(), fault });
    if (fault === 'offline') return route.abort('internetdisconnected');
    if (fault === 'lost' && req.method() === 'POST' && req.postDataJSON().start === true) return route.abort('connectionreset'); // the ticket is taken, its answer is lost
    if (fault === '404') return route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not found"}' });
    if (req.method() === 'POST' && req.postDataJSON().start === true) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    if (fault === 'hold' && req.method() === 'POST') await new Promise(go => { held = go; });
    if (fault === '422' && req.method() === 'POST') return route.fulfill({ status: 422, contentType: 'application/json', body: '{"error":"run"}' });
    const rows = req.method() === 'POST' ? [{ n: req.postDataJSON().n, s: req.postDataJSON().s }, { n: 'Moss', s: 1200 }] : [{ n: 'Moss', s: 1200 }];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(req.method() === 'POST' ? { place: 1, rows } : { rows }) });
  });
  await context.route('https://human.adamwhite.work/**', async route => {
    const req = route.request(), headers = { 'access-control-allow-origin': base, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'Content-Type' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const body = req.postDataBuffer();
    try { labSent.push(JSON.parse(gunzipSync(body).toString())); }
    catch { labSent.push(JSON.parse(body.toString())); }
    return route.fulfill({ status: 200, headers: { ...headers, 'content-type': 'application/json' }, body: '{"ok":true}' });
  });
  page.on('pageerror', e => errors.push(String(e)));
  let cutLoad = false;
  page.on('console', m => {
    const expectedNetworkError = fault && (/Failed to load resource|net::ERR_INTERNET_DISCONNECTED/i.test(m.text()) || m.location().url.includes('/lab-api/board/sling'));
    // WebKit words a worker module load cancelled by a reload as an access control error, then a failed import.
    const cut = /^Cannot load \S+\/(sling\/(sim|levels|daily-worker)|kit\/curve)\.js due to access control checks\.$/.test(m.text());
    const after = cutLoad && m.text() === 'Importing a module script failed.';
    cutLoad = cut;
    if (m.type() === 'error' && !expectedNetworkError && !cut && !after) errors.push(m.text());
  });
  // A reload or a new address while the daily worker is still loading its modules cancels those loads. That is not a fault.
  const workerLoad = r => /\/(sling\/(sim|levels|daily-worker)|kit\/curve)\.js$/.test(r.url()) && /cancel|abort/i.test(r.failure()?.errorText || '');
  // A lab record still being posted when the page reloads or leaves is cut off (Chromium: net::ERR_ABORTED, WebKit: cancelled).
  // kit/lab.js queues every record before it posts it and drops it only on the lab's answer, so the next page posts it again.
  const labCut = r => new URL(r.url()).pathname === '/lab/api/linked' && /abort|cancel/i.test(r.failure()?.errorText || '');
  page.on('requestfailed', r => { if (!(fault && r.url().includes('/lab-api/board/sling')) && !workerLoad(r) && !labCut(r)) errors.push(`request failed: ${r.url()} ${r.failure()?.errorText || ''}`); });
  page.on('response', r => { if (r.status() >= 400 && !(fault && r.url().includes('/lab-api/board/sling'))) errors.push(`${r.status()} ${r.url()}`); });
  return { context, page, errors, requests, labSent, setFault(value) { fault = value; }, release() { held?.(); held = null; } };
}

// One throw: press on the flower (that selects it), pull by the route's vector, let go. The moves are browser mouse
// events, which arrive as trusted PointerEvents in the phone contexts too.
async function sling(page, shot, { hold = null, kind = true } = {}) {
  await until(page, () => { const s = window.slingState(); return s.screen !== 'play' || (s.state.phase === 'aim' && !s.state.seed); }, 'the garden is ready for a throw', 16000);
  const st = await state(page);
  if (st.screen !== 'play') return st;
  if (kind && (shot.kind || 'd') !== st.state.kind) await page.click(`#pouch button[data-kind="${shot.kind}"]`);
  const f = st.state.flowers[shot.from];
  assert.ok(f, `flower ${shot.from} exists`);
  const x = st.map.x + f.x * st.map.scale, y = st.map.y + (f.y - 19) * st.map.scale;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + shot.dx * st.map.scale, y + shot.dy * st.map.scale, { steps: 5 });
  if (hold) await hold();
  await page.mouse.up();
  return st;
}
async function settle(page) { await until(page, () => { const s = window.slingState(); return s.screen === 'done' || (s.state.phase === 'aim' && !s.state.seed); }, 'the throw settles', 16000); }
// hold: a press is held through every flight (it hurries the flight, main.js HURRY), as a second pointer on the canvas.
const press = (page, type) => page.evaluate(type => { const cv = document.querySelector('canvas'); cv.dispatchEvent(new PointerEvent(type, { pointerId: 77, clientX: innerWidth / 2, clientY: innerHeight / 2, bubbles: true })); }, type);
async function playRoute(page, shots, { hold = false } = {}) {
  for (const shot of shots) {
    const before = await sling(page, shot);
    if (before.screen !== 'play') break;
    if (hold) await press(page, 'pointerdown');
    await settle(page);
    if (hold) await press(page, 'pointerup');
    const after = await state(page);
    assert.equal(after.state.seeds, before.state.seeds + 1, 'one pull spends one seed');
  }
  await until(page, () => window.slingState().screen === 'done', 'the garden reaches its end card', 5000);
  return state(page);
}
const fits = (page, selector) => page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return r.width > 0 && r.top >= -0.5 && r.left >= -0.5 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5; }, selector);
async function menu(page, extra = '') {
  await page.goto(`${base}/sling/?date=${DATE}&labRunSource=agent&hint=0${extra}`);
  await until(page, () => window.slingState?.().screen === 'menu', 'menu');
}
const still = i => { const l = level(i); return !l.wind && !l.birds.length; };

async function run(test, phone) {
  const { page, requests, errors, labSent } = test;
  // Exercise player Share, retries and proof against the stub board on this loopback server.
  // Only stub the exported board predicate. The recorder still marks these runs as automated.
  await page.route(base + '/kit/lab.js', route => route.fulfill({
    contentType: 'text/javascript', body: "export { lab } from './lab.js?recorder'; export const agentRun = () => false;",
  }), { times: 1 });
  await menu(page);
  assert.ok(await page.locator('#menu').getByText('Play is recorded for the game lab').first().isVisible(), 'the recording notice comes before play');
  assert.equal(await page.locator('.kit-home-small').count(), 0, 'no link to the small games when the page was opened directly');
  assert.equal(await page.locator('#menu .kit-home-hub').count(), 1, 'opened directly: the menu links on to the other games');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'menu has no sideways scroll');
  await shot(page, phone, '01-menu');

  // The first garden, timed from the tap on Play to the end card. Pass line: 15 seconds.
  const t0 = Date.now();
  await page.click('#play');
  let st = await state(page);
  assert.equal(st.screen, 'play'); assert.equal(st.levelIndex, 0); assert.equal(st.state.seeds, 0);
  assert.equal(await page.textContent('#footer'), 'Pull back from the flower. Let go.', 'the first garden says the one thing to do');
  await sling(page, ROUTES[0][0], { hold: async () => { assert.equal(await page.textContent('#footer'), 'Release to sling'); await shot(page, phone, '02-first-aim'); } });
  await settle(page);
  st = await state(page);
  assert.equal(st.state.flowers.length, 2, 'the first throw grows a flower');
  assert.ok(st.fx.includes('sling') && st.fx.includes('bloom'), 'the throw and the bloom are answered with feedback');
  await shot(page, phone, '03-first-bloom');
  await step('Garden 1: release the second pull from the flower under the arrow', async () => {
    await sling(page, ROUTES[0][1], { hold: async () => {
      await page.keyboard.press('f');
      assert.equal((await state(page)).state.selected, 1, 'F cannot move a held pull');
    } });
    await settle(page);
  });
  st = await state(page);
  assert.equal(st.state.seeds, 2, 'one pull spends one seed');
  assert.equal(st.screen, 'done');
  const firstMs = Date.now() - t0, firstGame = st.seconds;
  // The page's own clock is the pass line (15 s); the wall time is printed, because a loaded machine stretches it.
  assert.ok(firstGame <= 15, `the first garden is won in ${firstGame.toFixed(1)} s of play (15 s at most)`);
  assert.equal(st.state.status, 'won'); assert.equal(st.gardens.g[0], 3, 'par earns three stars'); assert.equal(st.gardens.at, 1);
  await until(page, () => document.querySelectorAll('#stars i.in:not(.off)').length === 3, 'three stars pop on the end card');
  for (const sel of ['#doneTitle', '#stars', '#next', '#again', '#doneMenu']) assert.ok(await fits(page, sel), `${sel} is on screen on the end card`);
  await shot(page, phone, '04-first-won');
  assert.equal(requests.length, 0, 'a garden never touches the daily board');
  assert.ok(await page.isHidden('#shareDay'), 'Share today is for today\'s garden only'); await assertTomorrow(page, false);

  // Something new by garden 3: the pod. One seed on it blooms several patches.
  await step('Garden 2: open the patch lesson', () => page.click('#next'));
  assert.match(await page.textContent('#footer'), /only as they fall/);
  st = await playRoute(page, ROUTES[1]);
  assert.equal(st.levelIndex, 1); assert.equal(st.state.status, 'won');
  await step('Garden 3: open the pod lesson', () => page.click('#next'));
  assert.match(await page.textContent('#footer'), /pod’s patch from above/);
  st = await state(page);
  assert.equal(st.levelIndex, 2);
  assert.ok(st.state.level.platforms.some(p => p.pod), 'the third garden has a pod');
  await shot(page, phone, '05-pod');
  st = await playRoute(page, ROUTES[2]);
  assert.ok(st.state.best >= 3 && st.fx.includes('burst'), `one seed on the pod bloomed ${st.state.best} patches and was answered`);
  const minute = Date.now() - t0;
  console.log(`result ${phone}: garden 1 in ${firstGame.toFixed(1)} s of play (${(firstMs / 1000).toFixed(1)} s on the wall), gardens 1 to 3 in ${(minute / 1000).toFixed(1)} s on the wall, with no time spent aiming`);

  // A held pull is cancelled by pausing; letting go afterwards slings nothing. Leaving the page pauses too.
  await page.click('#next');
  st = await state(page);
  const f = st.state.flowers[0], sx = st.map.x + f.x * st.map.scale, sy = st.map.y + (f.y - 19) * st.map.scale;
  await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(sx - 40, sy + 70, { steps: 4 });
  await page.keyboard.press('p'); await page.mouse.up();
  st = await state(page);
  assert.equal(st.screen, 'paused', 'P pauses a held pull');
  const frozen = JSON.stringify(st.state);
  await sleep(300);
  st = await state(page);
  assert.equal(JSON.stringify(st.state), frozen, 'pause freezes the garden'); assert.equal(st.state.seeds, 0, 'the paused pull slung nothing');
  for (const sel of ['#resume', '#retry', '#quit', '#sound', '#options2']) assert.ok(await fits(page, sel), `${sel} is on screen on the pause card`);
  await shot(page, phone, '06-paused');
  await page.click('#resume');
  assert.equal((await state(page)).state.seeds, 0);
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  assert.equal((await state(page)).screen, 'paused', 'leaving the page pauses');
  await page.click('#resume');

  // A garden can be lost: seeds thrown away empty the pouch. The end card says so and offers the same garden again.
  st = await state(page);
  const pouch = Object.values(st.state.left).reduce((a, b) => a + b, 0);
  for (let n = 0; n < pouch; n++) { await sling(page, { from: 0, dx: 95, dy: -20 }, { kind: false }); await settle(page); }
  await until(page, () => window.slingState().screen === 'done', 'the lost garden reaches its end card', 5000);
  st = await state(page);
  assert.equal(st.state.status, 'lost'); assert.equal(st.state.reason, 'empty'); assert.equal(st.gardens.g[3], 0); assert.equal(st.gardens.at, 3, 'a lost garden opens nothing');
  assert.equal(await page.textContent('#next'), 'Try again'); assert.ok(await page.isHidden('#stars'));
  await shot(page, phone, '07-lost');
  await page.click('#next');
  st = await state(page);
  assert.equal(st.levelIndex, 3); assert.equal(st.state.seeds, 0, 'Try again starts the same garden with a full pouch');
  await page.click('#pause'); await page.click('#quit');
  assert.equal((await state(page)).screen, 'menu');
  assert.equal(await page.textContent('#play'), 'Play garden 4', 'the menu offers the furthest garden');

  // Today's garden and its board.
  await page.evaluate(() => localStorage.setItem('kit:name', 'Ivy'));
  const d0 = Date.now(), frozen0 = await page.evaluate(() => { window.__beat = 0; window.__gap = 0; let last = performance.now(); const tick = () => { const now = performance.now(); window.__gap = Math.max(window.__gap, now - last); last = now; window.__beat++; requestAnimationFrame(tick); }; requestAnimationFrame(tick); return 0; });
  await page.click('#daily');
  await until(page, () => { const s = window.slingState(); return s.screen === 'play' && s.daily; }, 'today\'s garden starts', 12000);
  const gap = await page.evaluate(() => window.__gap);
  console.log(`result ${phone}: today's garden opened ${Date.now() - d0} ms after the tap; longest frame gap ${Math.round(gap)} ms`);
  assert.ok(gap < 400, `the page stays alive while today's garden is built (longest frame gap ${Math.round(gap)} ms, 400 at most)`);
  st = await state(page); assert.equal(st.daily, true); assert.equal(st.date, DATE);
  assert.equal(requests.length, 0, 'starting today\'s garden sends no board request');
  await shot(page, phone, '08-daily');
  st = await playRoute(page, solve(daily(DATE)).shots);
  assert.equal(st.state.status, 'won'); assert.ok(st.score > 0 && st.save.days[DATE]?.score === st.score, 'the daily result is stored');
  await until(page, () => document.querySelector('#rows').textContent.includes('Moss'), 'daily board rows');
  assert.equal(requests.filter(r => r.method === 'GET').length, 1, 'one board read after the daily win');
  assert.equal(requests.filter(r => r.method === 'POST').length, 0, 'nothing is shared without the Share button');
  assert.equal(await page.evaluate(() => localStorage.getItem('sling-board-id')), null, 'no board identity before Share');
  assert.equal(await page.inputValue('#name'), 'Ivy');
  assert.equal(await page.evaluate(() => localStorage.getItem('sling-name')), null, 'prefill alone saves nothing');
  // Share today (kit/daycard.js): with no share sheet the card is copied; it holds the stars, never the seeds or throws.
  assert.equal(await page.textContent('#doneKicker'), `TODAY · ${DATE}`);
  assert.equal(await page.textContent('#shareDay'), 'Share today'); assert.ok(await fits(page, '#shareDay'), 'Share today is on screen');
  // The one way on to /today/ (kit/tomorrow.js), with the time to the next garden; it replaced "Back to Today" on 2026-12-09.
  await assertTomorrow(page, true);
  await page.evaluate(() => { window.copied = ''; Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } }, configurable: true }); });
  const beforeCard = requests.length;
  await page.click('#shareDay'); await until(page, () => window.copied, 'the day card is copied');
  assert.match(await page.evaluate(() => window.copied), /^🌱 Seed Sling · Today’s garden · [A-Z][a-z]{2} \d{1,2}\n[⭐☆]{3} [1-3]\/3\nhttps:\/\/play\.adamwhite\.work\/today\/\?src=friend$/u, 'the won card: stars and the link');
  assert.equal(await page.textContent('#shareDay'), 'Copied'); assert.equal(requests.length, beforeCard, 'Share today asks no server');
  await page.fill('#name', '🌱🌱'); await page.click('#share');
  await until(page, () => /name|letter|number/i.test(document.querySelector('#boardStatus').textContent), 'a name of only emoji gets a message');
  assert.equal(requests.filter(r => r.method === 'POST').length, 0);
  // The first Share on a device has no run ticket (none is asked for before the player shares), so it posts nothing:
  // it saves the name and says the next run of today's garden is the one that goes up.
  await page.fill('#name', '  Ｆｅｒｎ 🌱  '); await page.click('#share');
  await until(page, () => /again/i.test(document.querySelector('#boardStatus').textContent), 'the first Share asks for another run');
  assert.equal(requests.filter(r => r.method === 'POST').length, 0, 'the first Share posts nothing');
  assert.equal(await page.evaluate(() => localStorage.getItem('sling-name')), 'Fern');
  assert.equal(await page.evaluate(() => localStorage.getItem('kit:name')), 'Ivy', 'a local choice keeps its own name');
  // The next run takes one ticket when it starts, and Share sends the score with that ticket.
  await page.click('#again');
  await until(page, () => window.slingState().screen === 'play', 'today\'s garden again');
  const tickets = () => requests.filter(r => r.method === 'POST' && r.body?.start === true);
  for (let i = 0; i < 40 && !tickets().length; i++) await page.waitForTimeout(50);
  assert.equal(tickets().length, 1, 'one ticket when the run starts');
  assert.deepEqual(Object.keys(tickets()[0].body).sort(), ['r', 'start'], 'a ticket carries a random run id only'); assert.match(tickets()[0].body.r, /^[0-9a-f-]{36}$/i);
  // A press is held through every flight of this run. Today's garden does not hurry (the board's ticket must be as old
  // as the replay takes), so the run takes at least its garden time, and the server takes the throws and the score.
  const heldFrom = Date.now();
  st = await playRoute(page, solve(daily(DATE)).shots, { hold: true });
  assert.ok(Date.now() - heldFrom >= st.state.tick / 60 / 1.35 * 1000 - 50, 'a held press does not hurry today\'s garden');
  console.log(`result ${phone}: today's garden with every flight held: ${st.state.tick} ticks (${(st.state.tick / 60).toFixed(1)} s of garden time) in ${((Date.now() - heldFrom) / 1000).toFixed(1)} s on the wall`);
  await until(page, () => document.querySelector('#rows').textContent.includes('Moss'), 'daily board rows, second run');
  await page.click('#share');
  await until(page, () => document.querySelector('#rows').textContent.includes('Fern'), 'the shared row');
  const posts = requests.filter(r => r.method === 'POST' && r.body?.start !== true);
  assert.equal(posts.length, 1); assert.deepEqual(Object.keys(posts[0].body).sort(), ['id', 'n', 'p', 'r', 's'], 'the board gets only identity, name, score, the run ticket and the throws');
  // The Worker's check, run here in Node on what this browser sent: the throws replay to a win with the posted score.
  assert.equal(posts[0].body.p.d, DATE); assert.equal(posts[0].body.p.t.length, st.state.seeds, 'one entry per throw');
  assert.deepEqual(judge(daily(DATE), posts[0].body.p, posts[0].body.s), { why: '', ticks: st.state.tick }, 'the server would take this score');
  assert.equal(judge(daily(DATE), posts[0].body.p, posts[0].body.s + 1000).why, 'seeds', 'and not one seed better');
  assert.equal(posts[0].body.n, 'Fern'); assert.equal(posts[0].body.s, st.score); assert.match(posts[0].body.id, /^[0-9a-f-]{36}$/i);
  assert.equal(posts[0].body.r, tickets()[0].body.r, 'the score carries the ticket of its own run'); assert.notEqual(posts[0].body.r, posts[0].body.id);
  // A Share still waiting for its answer when Play again is tapped: the next run takes a new ticket, since the board may
  // already have spent the first one (sweep 2026-12-02).
  test.setFault('hold');
  await page.click('#again'); await until(page, () => window.slingState().screen === 'play', 'today\'s garden, a third run');
  for (let i = 0; i < 40 && tickets().length < 2; i++) await page.waitForTimeout(50);
  await playRoute(page, solve(daily(DATE)).shots); await page.click('#share');
  for (let i = 0; i < 40 && requests.filter(r => r.method === 'POST' && r.body?.start !== true).length < 2; i++) await page.waitForTimeout(50);
  const sentTickets = tickets().length;
  await page.click('#again'); await until(page, () => window.slingState().screen === 'play', 'again while Share waits');
  for (let i = 0; i < 40 && tickets().length === sentTickets; i++) await page.waitForTimeout(50);
  assert.equal(tickets().length, sentTickets + 1, 'a ticket sent with a score is not reused by the next run');
  test.setFault(''); test.release();
  await page.click('#pause'); await page.click('#quit'); await page.click('#daily'); await until(page, () => window.slingState().screen === 'play', 'today\'s garden from the menu');
  await playRoute(page, solve(daily(DATE)).shots);
  await shot(page, phone, '09-daily-shared');
  for (const fault of ['404', 'offline']) {
    test.setFault(fault);
    await page.click('#again'); await playRoute(page, solve(daily(DATE)).shots);
    await until(page, () => /offline|unavailable|try again/i.test(document.querySelector('#boardStatus').textContent), `${fault}: the board says it is unavailable`);
  }
  // A refused run (422: no ticket, a ticket too young or used) says so and asks for another run; a retry then takes a new ticket.
  test.setFault('422');
  await page.click('#again'); await playRoute(page, solve(daily(DATE)).shots);
  await page.click('#share');
  await until(page, () => /did not take/i.test(document.querySelector('#boardStatus').textContent), '422: the board did not take this run');
  test.setFault('');
  const before = tickets().length; await page.click('#again'); await until(page, () => window.slingState().screen === 'play', 'again after 422');
  await page.waitForTimeout(200); assert.equal(tickets().length, before + 1, 'a refused ticket is replaced at the next start');
  // The ticket is taken but both answers are lost: the second ask carries the same run id, and Share still sends the run.
  await page.click('#pause'); await page.click('#quit'); await page.click('#daily'); await until(page, () => window.slingState().screen === 'play', 'today\'s garden before the lost answer');
  await playRoute(page, solve(daily(DATE)).shots); await page.click('#share'); await until(page, () => /Shared/.test(document.querySelector('#boardStatus').textContent), 'the kept ticket is spent');
  const scores = () => requests.filter(r => r.method === 'POST' && r.body?.start !== true), had = [tickets().length, scores().length];
  test.setFault('lost'); await page.click('#again'); await playRoute(page, solve(daily(DATE)).shots); await page.click('#share');
  await until(page, () => /Shared/.test(document.querySelector('#boardStatus').textContent), 'a lost ticket answer does not stop Share');
  const lost = tickets().slice(had[0]); assert.equal(lost.length, 2, 'asked once more'); assert.equal(lost[0].body.r, lost[1].body.r, 'with the same run id');
  assert.equal(scores().length, had[1] + 1); assert.equal(scores().at(-1).body.r, lost[0].body.r, 'the score carries that run id');
  // With no answer and no Share, the next start does not trust the old ticket.
  await page.click('#again'); await playRoute(page, solve(daily(DATE)).shots); test.setFault('');
  const unsure = tickets().length; await page.click('#again'); await until(page, () => window.slingState().screen === 'play', 'again after an unanswered ticket');
  await page.waitForTimeout(200); assert.equal(tickets().length, unsure + 1, 'an unanswered ticket is replaced at the next start');
  await page.click('#pause'); await page.click('#quit');
  await page.click('#daily'); await until(page, () => window.slingState().screen === 'play', 'today\'s garden from the menu');
  await page.waitForTimeout(200); assert.equal(tickets().length, unsure + 1, 'an unused ticket is kept across retries');
  // A lost day: the eyebrow says "So close" only when two thirds of the patches bloomed, else how many did; the card
  // is the patches in bloom and bare, in that order, and X/3.
  st = await state(page);
  for (let n = 0, left = Object.values(st.state.left).reduce((a, b) => a + b, 0); n < left && (await state(page)).screen === 'play'; n++) { await sling(page, { from: 0, dx: 95, dy: -20 }, { kind: false }); await settle(page); }
  await until(page, () => window.slingState().screen === 'done', 'the lost daily reaches its end card', 5000);
  st = await state(page); assert.equal(st.state.status, 'lost');
  const patches = st.state.level.platforms.filter(p => p.target).length;
  const kicker = await page.textContent('#doneKicker'), bloomed = Number(/^(\d+) of \d+ patches in bloom$/.exec(kicker)?.[1] ?? NaN);
  assert.equal(patches, 9);
  if (kicker !== 'So close') assert.ok(bloomed * 3 < patches * 2, `a far loss names its patches (${kicker})`);
  await page.evaluate(() => { window.copied = ''; });
  await page.click('#shareDay'); await until(page, () => window.copied, 'the lost day card is copied');
  const lostCard = await page.evaluate(() => window.copied);
  assert.match(lostCard, /^🌱 Seed Sling · Today’s garden · [A-Z][a-z]{2} \d{1,2}\n🟦*⬜* X\/3\nhttps:\/\/play\.adamwhite\.work\/today\/\?src=friend$/u, 'the lost card: patches and X/3');
  const row = [...lostCard.split('\n')[1].split(' ')[0]];
  assert.equal(row.length, patches); assert.equal(kicker === 'So close' ? row.filter(c => c === '🟦').length * 3 >= patches * 2 : row.filter(c => c === '🟦').length === bloomed, true, 'the eyebrow and the card agree');
  await shot(page, phone, '09b-daily-lost');
  await page.click('#doneMenu');
  assert.deepEqual(errors, [], 'no page, console or network errors so far');

  // The server replays in V8; the page may run in another engine. Gardens with wind and a bird (Math.sin, Math.hypot every
  // tick), built and played in this browser with the page's own modules and recorded as main.js records, replay in Node
  // to the same garden, the same last tick and the same score. This runs in a page of its own: a module imported by the
  // check changes how WebKit reports the daily worker's cancelled loads on the page under test.
  const windy = []; for (let d = new Date('2026-11-23T00:00:00Z'); windy.length < 2; d = new Date(d.getTime() + 86400000)) { const key = d.toISOString().slice(0, 10), l = daily(key); if (l.wind && l.birds.length) windy.push(key); }
  const side = await page.context().browser().newContext(), sidePage = await side.newPage();
  await sidePage.goto(`${base}/sling/sim.js`);
  for (const key of windy) {
    const out = await sidePage.evaluate(async key => {
      const sim = await import('/sling/sim.js'), l = sim.daily(key), s = sim.create(l), t = [];
      for (const sh of sim.solve(l).shots) {
        for (let i = 0; i < (sh.wait || 0); i++) sim.step(s);
        sim.select(s, sh.from); sim.choose(s, sh.kind || 'd');
        const dx = Math.round(sh.dx * 100) / 100, dy = Math.round(sh.dy * 100) / 100;
        t.push([s.tick, s.selected, s.kind, dx, dy]); sim.launch(s, dx, dy); sim.resolve(s);
      }
      return { garden: JSON.stringify(l), status: s.status, tick: s.tick, p: { d: key, t }, sc: sim.score(s.seeds, s.tick * sim.DT) };
    }, key);
    assert.equal(out.garden, JSON.stringify(daily(key)), `${key}: the same garden in ${phone} and in Node`);
    assert.equal(out.status, 'won');
    assert.deepEqual(judge(daily(key), out.p, out.sc), { why: '', ticks: out.tick }, `${key}: ${phone}'s run replays in Node`);
  }
  await side.close();
  console.log(`result ${phone}: windy gardens ${windy.join(', ')} replay in Node to the browser's tick and score`);

  // Settings. Each one changes what happens and is stored and recorded.
  await page.click('#options');
  for (const sel of ['#settings', '#looks', '#langs']) assert.ok(await page.isVisible(sel));
  await shot(page, phone, '10-options');
  await page.click('#settings button:has-text("Roomy")'); await page.click('#settings button:has-text("Quick")'); await page.click('#settings button:has-text("Short")');
  await page.click('[data-look=dusk]');
  await page.click('#optsBack'); await page.click('#gardens');
  await shot(page, phone, '11-gardens');
  assert.equal(await page.locator('#levelPicker button').count(), LEVELS);
  assert.equal(await page.locator('#levelPicker button:not([disabled])').count(), 4, 'gardens open one at a time');
  await page.click('#levelPicker button:nth-child(1)');
  st = await state(page);
  assert.deepEqual(st.settings, { guide: 'short', pace: 'quick', pouch: 'roomy', help: 'off' });
  assert.equal(st.state.left.d, level(0).pouch.d + 2, 'a roomy pouch holds two more dandelions');
  assert.equal(st.save.look, 'dusk');
  await shot(page, phone, '12-dusk-roomy');
  const q0 = Date.now(); st = await playRoute(page, ROUTES[0]); const quickMs = Date.now() - q0;
  assert.equal(st.state.status, 'won'); assert.equal(st.gardens.g[0], 3);
  console.log(`result ${phone}: garden 1 at quick pace in ${(quickMs / 1000).toFixed(1)} s`);
  await page.click('#doneMenu');
  await sleep(300);
  const starts = labSent.filter(r => r.game === 'sling' && r.kind === 'run').map(r => r.data?.start || {});
  assert.ok(starts.some(s => s.pouch === 'roomy' && s.pace === 'quick' && s.guide === 'short' && s.look === 'dusk'), `the run record carries the settings in force: ${JSON.stringify(starts.at(-1))}`);

  // Turkish: every screen's text changes, and it stays after a reload.
  await page.click('#options'); await page.click('[data-lang=tr]'); await page.click('#optsBack');
  assert.equal(await page.textContent('#daily'), 'Bugünün bahçesi');
  await shot(page, phone, '13-menu-tr');
  await page.reload(); await until(page, () => window.slingState?.().screen === 'menu', 'menu after reload');
  st = await state(page);
  assert.equal(st.lang, 'tr'); assert.deepEqual(st.settings, { guide: 'short', pace: 'quick', pouch: 'roomy', help: 'off' }, 'settings stay after a reload');
  assert.equal(st.gardens.g[0], 3); assert.equal(st.gardens.at, 3); assert.ok(st.save.days[DATE], 'progress and the daily stay after a reload');
  await page.click('#gardens'); await page.click('#levelPicker button:nth-child(3)');
  await shot(page, phone, '14-play-tr');
  assert.match(await page.textContent('#footer'), /tomurcu/i, 'the idea line is Turkish');
  st = await playRoute(page, ROUTES[2]);
  await until(page, () => document.querySelectorAll('#stars i.in').length === 3, 'stars'); await shot(page, phone, '15-won-tr');
  for (const sel of ['#doneTitle', '#next', '#again', '#doneMenu']) assert.ok(await fits(page, sel), `${sel} is on screen on the Turkish end card`);
  await page.click('#doneMenu'); await page.click('#options'); await page.click('[data-lang=en]');
  await page.click('#settings button:has-text("Tight")'); await page.click('#settings button:has-text("Steady")'); await page.click('#settings button:has-text("Fades")'); await page.click('[data-look=dawn]');
  await page.click('#optsBack');
  assert.deepEqual(errors, [], 'no page, console or network errors');
}

// The acorn and the thistle, with the pointer: the chip changes the seed, an acorn breaks the fence, and the
// thistle takes the patch it announced when the player throws a seed away.
async function kinds(test, phone) {
  const { page, errors } = test;
  await menu(page, '&level=9');
  await page.click('#play');
  let st = await state(page);
  assert.equal(st.state.level.key, 'acorn'); assert.equal(st.state.kind, 'd');
  assert.ok(await fits(page, '#pouch button[data-kind=a]'), 'the acorn chip is on screen');
  await page.click('#pouch button[data-kind=a]');
  assert.equal((await state(page)).state.kind, 'a', 'a tap on the chip loads the acorn');
  await page.click('#pouch button[data-kind=d]');
  st = await playRoute(page, ROUTES[8]);
  assert.equal(st.state.status, 'won'); assert.ok(st.state.broken.length === 1 && st.fx.includes('break'), 'the acorn broke the fence and it was answered');
  await shot(page, phone, '16-acorn-won');

  await menu(page, '&level=14');
  await page.click('#play');
  st = await state(page);
  assert.equal(st.state.level.key, 'thistle'); assert.ok(st.state.weedAim, 'the thistle announces a patch');
  const aimed = st.state.weedAim.to;
  await shot(page, phone, '17-thistle');
  await sling(page, { from: 0, dx: 95, dy: -20 }, { kind: false }); await settle(page);
  st = await state(page);
  assert.ok(st.state.weeds.includes(aimed) && st.fx.includes('taken'), 'a wasted throw lets the thistle take the patch it announced');
  await shot(page, phone, '18-thistle-took');
  await page.click('#restart');
  st = await playRoute(page, ROUTES[13]);
  assert.equal(st.state.status, 'won', 'the par route beats the thistle');
  await page.click('#doneMenu');
  assert.deepEqual(errors, [], 'no errors in the acorn and thistle gardens');
  console.log(`ok   sling acorn and thistle on ${phone}`);
}

// A save from before the rebuild, the plain legacy save, and the way back to the small games.
async function returning(test, phone) {
  const { page, errors } = test;
  const before = { v: 1, stars: [3, 3, 2, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], best: 997981, days: { '2026-11-20': { seeds: 2, seconds: 19, score: 997981 } }, sound: false, look: 'dusk', level: 5, runs: 12 };
  await menu(page);
  await page.evaluate(v => { localStorage.clear(); localStorage.setItem('hf-lab-send-localhost', '1'); localStorage.setItem('sling-save', JSON.stringify(v)); }, before);
  await page.reload(); await until(page, () => window.slingState?.().screen === 'menu', 'menu with an old save');
  let st = await state(page);
  for (const k of Object.keys(before)) assert.deepEqual(st.save[k], before[k], `the old save's ${k} is kept as it was`);
  assert.deepEqual(st.gardens.g, Array(LEVELS).fill(0)); assert.equal(st.gardens.at, 0);
  assert.equal(await page.evaluate(() => document.body.dataset.look), 'dusk');
  await page.click('#gardens');
  assert.equal(await page.locator('#levelPicker button:not([disabled])').count(), 6, 'a player who had reached lesson 6 finds six gardens open');
  await shot(page, phone, '19-old-save-gardens');
  await page.click('#levelPicker button:nth-child(1)');
  st = await playRoute(page, ROUTES[0]);
  for (const k of ['stars', 'level', 'best', 'days', 'look', 'sound']) assert.deepEqual(st.save[k], before[k], `a win leaves the old ${k} alone`);
  assert.equal(st.gardens.g[0], 3); assert.equal(st.gardens.at, 1); assert.equal(st.save.runs, 13);
  assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('sling-save'))), { ...before, runs: 13 }, 'the old save is stored with the fields it always had and nothing more');
  assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('sling-gardens'))), st.gardens, 'the gardens are stored under their own key');
  // Another tab wins gardens 2 and 3 and a day while this one is open: this tab's next win keeps them (sweep 2026-12-02).
  await page.evaluate(() => {
    localStorage.setItem('sling-gardens', JSON.stringify({ v: 1, g: [3, 3, 2, ...Array(21).fill(0)], at: 3 }));
    const v = JSON.parse(localStorage.getItem('sling-save')); v.days['2026-11-21'] = { seeds: 3, seconds: 20, score: 996980 }; localStorage.setItem('sling-save', JSON.stringify(v));
  });
  await page.click('#again'); st = await playRoute(page, ROUTES[0]);
  const other = JSON.parse(await page.evaluate(() => localStorage.getItem('sling-gardens')));
  assert.deepEqual([other.g.slice(0, 3), other.at], [[3, 3, 2], 3], 'a win in this tab keeps the stars and unlocks another tab stored');
  assert.ok(JSON.parse(await page.evaluate(() => localStorage.getItem('sling-save'))).days['2026-11-21'], 'and the day another tab stored');
  // Restart on the frame the last patch blooms: the win is already kept (sweep 2026-12-02: it was lost).
  await page.evaluate(() => localStorage.setItem('sling-gardens', JSON.stringify({ v: 1, g: Array(24).fill(0), at: 0 })));
  await page.reload(); await until(page, () => window.slingState?.().screen === 'menu', 'menu, fresh gardens');
  await page.click('#play');
  for (const shot of ROUTES[0]) { await sling(page, shot); await until(page, () => { const s = window.slingState(); return s.state.status !== 'play' || (s.state.phase === 'aim' && !s.state.seed); }, 'the throw settles or the garden ends', 16000); }
  assert.equal((await state(page)).state.status, 'won'); await page.click('#restart');
  st = await state(page);
  assert.deepEqual([st.screen, st.state.seeds, st.gardens.g[0], st.gardens.at], ['play', 0, 3, 1], 'a Restart during the bloom keeps the win and opens the next garden');
  assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('sling-gardens'))).g[0], 3, 'and it is stored');
  await page.click('#pause'); await page.click('#quit');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('sling-save', '{"v":1,"runs":4}'); });
  await page.reload(); await until(page, () => window.slingState?.().screen === 'menu', 'menu with the plain legacy save');
  st = await state(page); assert.equal(st.save.runs, 4); assert.equal(st.gardens.at, 0);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('sling-save', 'not json'); });
  await page.reload(); await until(page, () => window.slingState?.().screen === 'menu', 'menu with a broken save');

  await menu(page, '&from=small');
  assert.equal(await page.locator('#menu .card > .kit-home').count(), 1, 'opened from the small games, the menu has the way back');
  assert.match(await page.textContent('#menu .kit-home'), /Pocket/); assert.ok(await fits(page, '#menu .kit-home'), 'the way back is on screen');
  await shot(page, phone, '20-from-small');
  await page.click('#play'); await playRoute(page, ROUTES[0]);
  assert.equal(await page.locator('#done .card > .kit-home').count(), 1, 'the end card has the way back too');
  await until(page, () => document.querySelectorAll('#stars i.in').length === 3, 'stars'); assert.ok(await fits(page, '#done .kit-home') || await page.evaluate(() => { const c = document.querySelector('#done .card'); return c.scrollHeight > c.clientHeight; }), 'the way back can be reached on the end card');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('hub:results')).sling.wins), 1, 'the win is reported to the small games');
  await shot(page, phone, '21-from-small-won');
  await page.evaluate(() => sessionStorage.clear());
  assert.deepEqual(errors, [], 'no errors with old saves or the way back');
  console.log(`ok   sling old saves and the way back on ${phone}`);
}

// Round 2: the pod leaves one high patch. Select a different flower and finish entirely by keyboard.
async function keyboardPod(page, name) {
  const en = name === '1280x720';
  await menu(page, `&level=3&lang=${en ? 'en' : 'tr'}`);
  await step('Garden 3: start by keyboard', () => page.locator('#play').press('Enter'));
  assert.match(await page.textContent('#footer'), en ? /pod’s patch from above/ : /Tomurcuğun yatağına yukarıdan/);
  const press = async (key, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(key); };
  await step('Garden 3: aim at the pod and sling', async () => {
    await press('ArrowLeft', 6); await press('ArrowUp', 4); // pull (-26, 92)
    await press('Space'); await settle(page);
    assert.equal(await page.locator('#flowers').getByRole('button').count(), 5);
    assert.equal((await state(page)).state.selected, 1);
    await shot(page, name, '7-pod-no-idle-arc');
  });
  await step('Garden 3: Tab to the left flower and select it', async () => {
    await press('Tab', 4);
    const flower = page.getByRole('button', { name: en ? 'Flower 4' : '4. çiçek', exact: true });
    assert.ok(await flower.evaluate(b => b === document.activeElement), 'Tab reaches the flower');
    await press('Enter');
    assert.equal(await flower.getAttribute('aria-pressed'), 'true');
    assert.equal((await state(page)).state.selected, 3);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'c');
  });
  await step('Garden 3: aim from the selected flower and clear the last patch', async () => {
    await press('ArrowLeft'); await press('ArrowDown', 3); // pull (-23, 83)
    assert.match(await page.textContent('#aimStatus'), en ? /Flower 4.*Power 86%/ : /4\. çiçek.*Güç %86/);
    await shot(page, name, '8-pod-key-aim');
    await press('Space'); await settle(page);
    assert.equal((await state(page)).state.status, 'won');
    assert.ok(await page.isHidden('#flowers'));
  });
}

// Other sizes: the small phone, the tablet, the desktop (with the keyboard), and a phone turned on its side mid-garden.
// ---- 2026-12-22 round: why a seed did not take, the result card, the replay, practice, focus after a chip.
// A pull whose seed does `want` in a garden, by the rules and the page's own notes; every pull 2 units off does the same.
function pullThat(index, want) {
  const fly = (dx, dy) => { const s = create(level(index)), note = {}; let reason = ''; if (!launch(s, dx, dy)) return 'none';
    for (let i = 0; i < 900 && s.seed; i++) { const b = s.seed, px = b.x, py = b.y; tick(s); watch(note, s.level, k => !s.flowers.some(f => f.platform === k), px, py, b); for (const e of s.events) if (e.e === 'lost') reason = e.reason; s.events.length = 0; }
    return s.flowers.length > 1 ? (note.under ? 'under-then-grew' : 'grew') : why(note, reason); };
  for (let dx = -95; dx <= 95; dx += 5) for (let dy = 20; dy <= 95; dy += 5) if (Math.hypot(dx, dy) <= 97 && [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([x, y]) => fly(dx + x, dy + y) === want)) return { from: 0, kind: 'd', dx, dy };
  throw new Error(`no pull in garden ${index + 1} gives ${want}`);
}
async function round1222(test, phone) {
  const { page, errors } = test, at0 = errors.length;
  const keys = () => page.evaluate(() => JSON.stringify(['sling-save', 'sling-gardens', 'sling-bests'].map(k => localStorage.getItem(k))));
  await menu(page);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('hf-lab-send-localhost', '1'); localStorage.setItem('sling-gardens', JSON.stringify({ v: 1, g: Array(24).fill(0), at: 23 })); });
  await menu(page, '&level=1'); await page.click('#play');
  let st;
  await step('A seed that rises through a patch and flies out is told apart from one that only flew out', async () => {
    // By the notes alone: in the first gardens a seed that rises through a patch comes down on it, so no early pull shows this.
    const l = { platforms: [{ x: 100, y: 300, w: 80, target: true }] }, note = {};
    watch(note, l, () => true, 140, 306, { x: 141, y: 298 });
    assert.equal(why(note, 'away'), 'under'); assert.equal(why({}, 'away'), 'away'); assert.equal(why(note, 'water'), 'water');
    watch(note, l, () => true, 190, 290, { x: 192, y: 300 }); assert.equal(why(note, 'away'), 'near', 'a fall just past the edge is the nearer story');
  });
  await step('A seed spent on a patch already in bloom says so', async () => {
    await sling(page, { from: 0, kind: 'd', dx: -25, dy: 20 }); await settle(page); st = await state(page);
    assert.equal(st.state.flowers.length, 1); assert.equal(st.notes.tally.again, 1, 'the wasted seed is counted');
    await shot(page, phone, '50-again');
  });
  await step('A seed that falls just past a patch says so, and a seed that flies out says that', async () => {
    await sling(page, pullThat(0, 'near')); await settle(page); st = await state(page);
    assert.equal(st.notes.tally.near, 1, 'just missed'); assert.doesNotMatch(await page.textContent('#footer'), /only as they fall/, 'the rule line goes with the next throw');
    await page.click('#restart');
    await sling(page, ROUTES[0][0]); await settle(page); st = await state(page);
    assert.ok(st.notes.under && st.state.flowers.length === 2, 'the par throw rises through the first patch before it lands on it');
    assert.ok(Math.abs(st.state.flowers[1].x - st.notes.under.x) > 40, 'the flower grows far from where the seed passed');
    assert.ok(st.notes.trail > 10, 'the flight leaves a trail that shows the way round');
    await sleep(1500); assert.equal((await state(page)).notes.trail, 0, 'the trail is gone in a second and a half: it is not an aim guide');
  });
  await step('The end card says what three stars take, keeps a best, and offers the replay', async () => {
    // Another tab won this garden meanwhile (9 seeds): this tab's first win is still a new best.
    await page.evaluate(() => localStorage.setItem('sling-bests', JSON.stringify({ v: 1, g: { first: [9, 99] } })));
    await sling(page, pullThat(0, 'away')); await settle(page);
    st = await playRoute(page, [{ ...ROUTES[0][1], from: 1 }]);
    assert.match(await page.textContent('#doneHow'), /New best/, 'a best written by another tab counts as the one beaten');
    assert.equal(st.state.status, 'won'); assert.equal(st.state.seeds, 3);
    assert.match(await page.textContent('#doneHow'), /3 stars: every patch in 2 seeds/);
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('sling-bests'))).g.first[0], 3, 'the best is kept under the garden\'s name');
    for (const sel of ['#next', '#again', '#doneMenu', '#film']) assert.ok(await fits(page, sel), `${sel} is on screen on the end card`);
    await shot(page, phone, '51-card');
    await page.click('#again'); st = await playRoute(page, ROUTES[0]);
    assert.match(await page.textContent('#doneHow'), /New best/); assert.doesNotMatch(await page.textContent('#doneHow'), /3 stars:/);
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('sling-bests'))).g.first[0], 2);
  });
  await step('Watch it bloom replays the run and changes nothing', async () => {
    const before = await keys(), done = JSON.stringify((await state(page)).state.flowers);
    await page.click('#film');
    await until(page, () => window.slingState().screen === 'film' && window.slingState().notes.film, 'the replay runs');
    assert.ok(await page.isVisible('#filmBar')); await shot(page, phone, '52-film');
    await until(page, () => window.slingState().screen === 'done', 'the replay ends on the card', 20000);
    st = await state(page);
    assert.equal(JSON.stringify(st.state.flowers), done, 'the card has the run it had'); assert.equal(await keys(), before, 'the replay wrote nothing');
    assert.equal(await page.isVisible('#filmBar'), false);
    await page.click('#film'); await until(page, () => window.slingState().screen === 'film', 'the replay again');
    // A touch on the spot where the card's main button will be: the replay closes and the button does not take the tap.
    const at = (await state(page)).levelIndex, nb = await page.evaluate(() => { const d = document.querySelector('#done'); d.classList.add('on'); const r = document.querySelector('#next').getBoundingClientRect(); d.classList.remove('on'); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    if (phone === 'chromium') await page.touchscreen.tap(nb.x, nb.y); else await page.mouse.click(nb.x, nb.y);
    await sleep(400); st = await state(page);
    assert.equal(st.screen, 'done', 'a press closes the replay'); assert.equal(st.levelIndex, at, 'and starts nothing');
    assert.equal(await keys(), before);
  });
  await step('A lost garden names what took the seeds', async () => {
    await page.click('#again');
    const out = pullThat(0, 'away');
    for (let i = 0; i < 5; i++) { await sling(page, out); await settle(page); }
    await until(page, () => window.slingState().screen === 'done', 'lost');
    assert.match(await page.textContent('#doneBest'), /2 patches were still bare\. 5 seeds flew out of the garden\./);
    assert.equal(await page.isVisible('#film'), false, 'no replay of a lost garden');
    await shot(page, phone, '53-lost-why');
  });
  await step('Practice widens the patches and saves nothing; Play it for stars is a real run', async () => {
    await page.click('#doneMenu'); const before = await keys();
    await page.click('#options'); await page.click('#settings button:has-text("Wide patches")'); await page.click('#optsBack');
    await menu(page, '&level=2'); await page.click('#play'); st = await state(page);
    assert.equal(st.notes.practice, true); assert.match(await page.textContent('#gardenLabel'), /PRACTICE/);
    const real = level(1).platforms;
    assert.ok(st.state.level.platforms.every((p, i) => !p.target || p.w === Math.round(real[i].w * 1.5)), 'every patch is half as wide again');
    await shot(page, phone, '54-practice');
    st = await playRoute(page, ROUTES[1]);
    assert.equal(st.state.status, 'won'); assert.equal(await page.isVisible('#stars'), false, 'practice shows no stars');
    assert.match(await page.textContent('#doneBest'), /Practice saves nothing/);
    const now = JSON.parse(await keys()), was = JSON.parse(before);
    assert.equal(now[1], was[1], 'practice leaves the gardens\' stars and unlocks alone'); assert.equal(now[2], was[2], 'practice sets no best');
    assert.equal(await page.textContent('#next'), 'Play it for stars'); await page.click('#next'); st = await state(page);
    assert.equal(st.notes.practice, false); assert.deepEqual(st.state.level.platforms.map(p => p.w), real.map(p => p.w), 'the real run has the real patches');
    await page.click('#restart'); st = await state(page);
    assert.equal(st.notes.practice, false, 'a restart of the real run is still real');
    await page.click('#pause'); await page.click('#options2'); await page.click('#settings button:has-text("Off")'); await page.click('#optsBack'); await page.click('#quit');
  });
  await step('A later garden says what it asks, and so does today\'s', async () => {
    await menu(page, '&level=17'); await page.click('#play');
    assert.match(await page.textContent('#footer'), /One acorn: open the fence/);
    await page.click('#pause'); await page.click('#quit'); await page.click('#daily'); await until(page, () => window.slingState().screen === 'play', 'today\'s garden');
    assert.match(await page.textContent('#footer'), /Nine patches/);
    st = await playRoute(page, solve(daily(DATE)).shots);
    assert.equal(st.state.status, 'won'); const sent = st.notes.thrown, score = st.score, saved = await keys();
    await page.click('#film'); await until(page, () => window.slingState().screen === 'film', 'today\'s replay');
    await until(page, () => window.slingState().screen === 'done', 'today\'s replay ends on the card', 30000);
    st = await state(page);
    assert.equal(st.notes.thrown, sent, 'the throws Share would send are the run\'s, untouched by the replay'); assert.equal(st.score, score); assert.equal(await keys(), saved);
    assert.equal(st.state.status, 'won'); assert.equal(st.daily, true);
    await page.click('#doneMenu');
  });
  await step('A seed chip picked from the keyboard hands focus to the garden', async () => {
    await menu(page, '&level=9'); await page.click('#play');
    await page.focus('#pouch button[data-kind="a"]'); await page.keyboard.press('Enter');
    st = await state(page); assert.equal(st.state.kind, 'a');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'c', 'focus is on the garden');
    await page.keyboard.press(' '); st = await state(page); assert.equal(st.state.seeds, 1, 'Space slings'); assert.equal(st.state.left.a, 0, 'and it was the acorn');
  });
  assert.deepEqual(errors.slice(at0), [], 'no page, console or network errors in the round\'s steps');
  console.log(`ok   sling miss cues, end card, replay, practice and focus on ${phone}`);
}

async function sizes(browser) {
  for (const [name, device] of [
    ['320x568', { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
    ['768x1024', { viewport: { width: 768, height: 1024 }, hasTouch: true }],
    ['1280x720', { viewport: { width: 1280, height: 720 } }],
  ]) {
    const test = await open(browser, device), { page } = test, { width, height } = device.viewport;
    try {
      for (const lang of ['en', 'tr']) {
        await menu(page, `&lang=${lang}`);
        for (const sel of ['#play', '#daily', '#gardens', '#options']) assert.ok(await fits(page, sel), `${name} ${lang}: ${sel} is on screen`);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scroll`);
        await shot(page, name, `1-menu-${lang}`);
        await page.click('#options'); await shot(page, name, `2-options-${lang}`); assert.ok(await fits(page, '#optsBack') || await page.evaluate(() => { const c = document.querySelector('#opts .card'); return c.scrollHeight > c.clientHeight; }), `${name}: options can be closed`);
        await page.evaluate(() => document.querySelector('#optsBack').click());
        await page.click('#gardens'); await shot(page, name, `3-gardens-${lang}`); await page.evaluate(() => document.querySelector('#levelsBack').click());
      }
      await menu(page, '&level=24&lang=en');
      await page.click('#play');
      let st = await state(page);
      assert.ok(st.map.x >= 0 && st.map.x + 360 * st.map.scale <= width + 0.5 && st.map.y >= 0 && st.map.y + 560 * st.map.scale <= height + 0.5, `${name}: the whole garden is on screen`);
      for (const sel of ['#pause', '#restart', '#footer', '#pouch button[data-kind=d]', '#pouch button[data-kind=a]', '#pouch button[data-kind=p]']) assert.ok(await fits(page, sel), `${name}: ${sel} is on screen`);
      const clash = await page.evaluate(() => { const a = document.querySelector('#footer').getBoundingClientRect(), b = document.querySelector('#hud').getBoundingClientRect(); return a.top < b.bottom - 1; });
      assert.ok(!clash, `${name}: the idea line sits under the top bar`);
      await shot(page, name, '4-last-garden');
      await menu(page, '&level=1');
      await page.click('#play');
      if (name === '1280x720') {
        const move = ROUTES[0][0];
        const adjust = async (delta, more, less) => { for (let n = 0; n < Math.abs(Math.round(delta / 3)); n++) await page.keyboard.press(delta > 0 ? more : less); };
        await adjust(move.dx + 44, 'ArrowLeft', 'ArrowRight'); await adjust(move.dy - 80, 'ArrowUp', 'ArrowDown');
        await shot(page, name, '5-keyboard-aim');
        await page.keyboard.press('Space'); await settle(page);
        st = await state(page);
        assert.equal(st.state.flowers.length, 2, 'the keyboard slings and grows a flower');
        await page.keyboard.press('f');
        assert.equal((await state(page)).state.selected, (st.state.selected + 1) % 2, 'F changes the flower');
        // The first Tab may go to the browser's own bar (focus starts from the hidden Play button, the last control on
        // the page). That is not leaving: the garden stays open (kit/pause.js, 2026-12-14) and the next Tab is on a button.
        await page.keyboard.press('Tab'); await page.waitForTimeout(350);
        assert.equal((await state(page)).screen, 'play', 'Tab does not open Pause');
        if (await page.evaluate(() => document.activeElement.tagName) === 'BODY') await page.keyboard.press('Tab');
        assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'BODY', 'Tab leaves the board for the buttons (no keyboard trap)');
        await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
        assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'BODY', 'Shift+Tab too');
        await page.evaluate(() => document.activeElement.blur());
        await page.keyboard.press('Escape');
        assert.equal((await state(page)).screen, 'paused'); await page.click('#resume');
        await page.keyboard.press('r');
        assert.equal((await state(page)).state.seeds, 0, 'R restarts');
      }
      st = await playRoute(page, ROUTES[0]);
      assert.equal(st.state.status, 'won', `${name}: the first garden is won with the pointer`);
      await until(page, () => document.querySelectorAll('#stars i.in').length === 3, 'stars'); await shot(page, name, '6-won');
      for (const sel of ['#doneTitle', '#stars', '#next', '#again', '#doneMenu']) assert.ok(await fits(page, sel), `${name}: ${sel} is on screen on the end card`);
      if (name !== '320x568') await keyboardPod(page, name);
      assert.deepEqual(test.errors, [], `${name}: no page, console or network errors`);
      console.log(`ok   sling at ${name}`);
    } finally { await test.context.close(); }
  }
  // Turning the phone during a garden: the garden is laid out again, stays whole on screen, and still plays.
  const test = await open(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), { page } = test;
  try {
    await menu(page, '&level=2'); await page.click('#play');
    await sling(page, ROUTES[1][0]); await settle(page);
    await page.setViewportSize({ width: 844, height: 390 }); await sleep(200);
    let st = await state(page);
    assert.equal(st.state.flowers.length, 2, 'the grown flower is still there after the turn');
    assert.ok(st.map.x >= 0 && st.map.x + 360 * st.map.scale <= 844.5 && st.map.y >= 0 && st.map.y + 560 * st.map.scale <= 390.5, 'on its side the whole garden is still on screen');
    for (const sel of ['#pause', '#restart', '#pouch button[data-kind=d]']) assert.ok(await fits(page, sel), `on its side ${sel} is on screen`);
    await shot(page, 'turned', '1-landscape');
    st = await playRoute(page, ROUTES[1].slice(1));
    assert.equal(st.state.status, 'won', 'the garden is finished on its side');
    await until(page, () => document.querySelectorAll('#stars i.in').length === 3, 'stars'); await shot(page, 'turned', '2-landscape-won');
    assert.ok(await fits(page, '#next') || await page.evaluate(() => { const c = document.querySelector('#done .card'); return c.scrollHeight > c.clientHeight; }), 'on its side the end card can be used');
    await page.setViewportSize({ width: 390, height: 844 }); await sleep(200);
    assert.ok(await fits(page, '#next'), 'turned back, Next is on screen');
    assert.deepEqual(test.errors, [], 'no errors while turning');
    console.log('ok   sling turned on its side and back');
  } finally { await test.context.close(); }
}

// Review 2026-12-22, by the notes alone. A seed that rises past a patch just outside its edge and drifts over it within
// the tick did not pass through it.
{
  const l = { platforms: [{ x: 100, y: 300, w: 80, target: true }] }, edge = 100 - RADIUS, note = {};
  watch(note, l, () => true, edge - 6, 304, { x: edge + 1, y: 298 });
  assert.equal(note.under ?? null, null, 'a seed that crossed the patch height outside its edge is not "only from above"');
  watch(note, l, () => true, edge + 1, 304, { x: edge + 6, y: 298 }); assert.ok(note.under, 'inside the edge it is');
}
// An acorn that falls just past a patch the thistle holds just missed it: the acorn could have cleared that patch.
{
  const s = create(level(13)), run = (dx, dy, kind) => { choose(s, kind); assert.notEqual(launch(s, dx, dy), false); let note = {}, reason = '';
    for (let n = 0; n < 2400 && busy(s) && s.status === 'play'; n++) { const b = s.seed, px = b?.x, py = b?.y; tick(s); if (b) watch(note, s.level, openTo(s, b), px, py, b); for (const e of s.events) if (e.e === 'lost') reason = e.reason; }
    return why(note, reason); };
  run(0, -20, 'd'); assert.ok(s.weeds.length, 'garden 14: the thistle took a patch');
  assert.equal(run(-32, 90, 'a'), 'near', 'garden 14: an acorn falling beside the held patch just missed');
}
// Watch it bloom, by the rules alone: every garden's stored route, thrown with uneven pauses and recorded as the page records
// it, replays through replayThrow to the same garden (flowers, weeds, seeds, status), with and without the practice patches.
for (let i = 0; i < LEVELS; i++) for (const wide of [false, true]) {
  const make = () => create(wide ? widen(level(i)) : level(i)), a = make(), thrown = [];
  for (const [k, sh] of ROUTES[i].entries()) {
    for (let w = 0; w < (k * 37 + i * 11) % 90; w++) tick(a);
    if (a.status !== 'play') break;
    select(a, Math.min(sh.from, a.flowers.length - 1)); choose(a, sh.kind);
    const at = a.tick, from = a.selected, held = a.kind, dx = Math.round(sh.dx * 100) / 100, dy = Math.round(sh.dy * 100) / 100;
    if (launch(a, dx, dy) === false) break;
    thrown.push([at, from, held, dx, dy]);
    for (let n = 0; n < 2400 && busy(a) && a.status === 'play'; n++) tick(a);
  }
  const b = make();
  for (const q of thrown) { assert.ok(replayThrow(b, q), `garden ${i + 1}: the replay makes each throw`); for (let n = 0; n < 2400 && busy(b) && b.status === 'play'; n++) tick(b); }
  const face = s => JSON.stringify([s.flowers, s.weeds, s.broken, s.seeds, s.left, s.status, s.rootDead]);
  assert.equal(face(b), face(a), `garden ${i + 1}${wide ? ' (practice)' : ''}: the replay ends as the run did`);
}
for (const i of [0, 1, 2, 8, 13]) assert.ok(still(i) && ROUTES[i]?.length, `garden ${i + 1} has a stored route that does not depend on the release tick`);
let failed = 0;
try {
  for (const [phone, [engine, device]] of Object.entries(PHONES)) {
    const only = process.argv.slice(2).find(arg => !arg.startsWith('--'));
    if (only && only !== phone) continue;
    // SLING_CHROMIUM_ARGS: extra Chromium flags, for a machine whose sound device is busy (--disable-audio-output gives the
    // page a silent sink instead of a device error). Nothing is passed unless it is set.
    const browser = await engine.launch(phone === 'chromium' && process.env.SLING_CHROMIUM_ARGS ? { args: process.env.SLING_CHROMIUM_ARGS.split(' ') } : {});
    const test = await open(browser, device);
    try {
      // --round: only the 2026-12-22 steps (a few minutes), for work on those alone.
      if (process.argv.includes('--round')) { await round1222(test, phone); continue; }
      await run(test, phone); console.log(`ok   sling first minute, loss, daily, settings and Turkish on ${phone}`);
      await kinds(test, phone);
      await returning(test, phone);
      await round1222(test, phone);
      if (phone === 'chromium') await sizes(browser);
    }
    catch (e) { failed++; console.error(`FAIL sling on ${phone}: ${e.stack}`); if (test.errors.length) console.error(test.errors.join('\n')); await shot(test.page, phone, 'failure').catch(() => {}); }
    finally { await test.context.close(); await browser.close(); }
  }
} finally { await new Promise(done => server.close(done)); }
console.log(`screenshots in ${SHOTS}`);
process.exitCode = failed ? 1 : 0;
