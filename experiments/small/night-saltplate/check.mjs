// PLAYWRIGHT=<directory containing playwright> fnm exec --using=26.12.0 node experiments/small/night-saltplate/check.mjs [webkit|chromium] [run|recording|extras|tester|polish|records|round2]
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { LEVELS, answerHandle, dailySpec } from './sim.js';
import { assertHomeLinks } from '../../kit/check/home-link.mjs';
import { keyPlay } from '../../kit/check/keys.mjs';
import { answerLab, withAgent, assertNotice, assertRun, assertOffSendsNothing, assertNoLeak, waitForRuns, runRecords } from '../../kit/check/lab-record.mjs';

const mount = '/small/night-saltplate/';
const experiments = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const notesButton = resolve(experiments, '../workers/feedback/public/notes/button.js');
const shots = process.env.SHOTS || '/private/tmp/night-r6-wild';
const playwrightDir = process.env.PLAYWRIGHT || join(homedir(), 'code/human-framework/node_modules');
const require = createRequire(join(resolve(playwrightDir), 'check.cjs'));
const { chromium, devices, webkit } = require('playwright');
const profiles = [
  { name: 'webkit', engine: webkit, device: 'iPhone 13' },
  { name: 'chromium', engine: chromium, device: 'Pixel 7' },
];
const allowed = path => path === '/notes/button.js' || path === '/favicon.ico'
  || path.startsWith(mount) || path.startsWith('/kit/');
const types = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

assert.ok(!process.argv[2] || profiles.some(({ name }) => name === process.argv[2]), 'unknown browser');
assert.ok(!process.argv[3] || ['run', 'recording', 'extras', 'tester', 'polish', 'records', 'round2'].includes(process.argv[3]), 'unknown part: ' + process.argv[3]);
await mkdir(shots, { recursive: true });

const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (path === '/favicon.ico') {
      response.writeHead(204).end();
      return;
    }
    const file = path === '/notes/button.js'
      ? notesButton
      : resolve(experiments, `.${path}${path.endsWith('/') ? 'index.html' : ''}`);
    if (!allowed(path) || (!file.startsWith(experiments + sep) && file !== notesButton)) {
      response.writeHead(404).end();
      return;
    }
    const bytes = await readFile(file);
    response.writeHead(200, {
      'content-type': types[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    }).end(bytes);
  } catch {
    if (!response.headersSent) response.writeHead(404);
    response.end('not found');
  }
});
await new Promise((done, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', done);
});
const origin = `http://127.0.0.1:${server.address().port}`;
const url = origin + mount;

const state = page => page.evaluate(() => window.saltplateState?.());
// A print run draws its seed from Math.random; here the draw is held at run 5 while `action` starts one.
async function asRunFive(page, action) {
  await page.evaluate(() => { window.checkRandom = Math.random; Math.random = () => 4.5 / 0x7ffffffe; });
  await action();
  await page.evaluate(() => { Math.random = window.checkRandom; });
  assert.equal(await page.evaluate(() => window.saltplateRun().seed), 5, 'the run is run 5');
}
async function step(name, action) {
  try { return await action(); }
  catch (error) { throw new Error(`${name}: ${error.message}`, { cause: error }); }
}
async function waitFor(page, predicate, description, timeout = 6000) {
  const deadline = performance.now() + timeout;
  let current;
  do {
    current = await state(page);
    if (current) assert.ok(Number.isFinite(current.match), `match is finite: ${JSON.stringify(current)}`);
    if (predicate(current)) return current;
    await sleep(40);
  } while (performance.now() < deadline);
  assert.fail(`${description}: ${JSON.stringify(current)}`);
}

// Every visible box in the page is inside the screen and no button's words overflow it; returns the plate width.
async function fits(page, what) {
  const fit = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('#work *')) {
      if (!el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const name = el.id || el.className || el.tagName;
      if (box.bottom > innerHeight + 0.5 || box.right > innerWidth + 0.5 || box.top < -0.5 || box.left < -0.5) out.push([name, Math.round(box.top), Math.round(box.bottom)]);
      if (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 1) out.push([name, 'words overflow', el.scrollWidth, el.clientWidth]);
    }
    return { out, wide: document.documentElement.scrollWidth - innerWidth, plate: document.getElementById('plate').getBoundingClientRect().width };
  });
  assert.deepEqual(fit.out, [], `${what}: everything is on the screen`);
  assert.ok(fit.wide <= 0, `${what}: no sideways scroll`);
  return fit.plate;
}

async function checkBounds(page, ids) {
  const viewport = page.viewportSize();
  for (const id of ids) {
    const control = page.locator(`#${id}`);
    assert.ok(await control.isVisible(), `${id} is visible`);
    const { x, y, width, height } = await control.boundingBox();
    // 43.99997 is 44: a flex row at 320 px gives the height back with a float's rounding (failed on main, 2026-12-22).
    assert.ok(width >= 43.99 && height >= 43.99, `${id} has a 44 × 44 CSS-pixel target, not ${width} × ${height}`);
    assert.ok(x >= 0 && y >= 0 && x + width <= viewport.width + 0.5 && y + height <= viewport.height + 0.5,
      `${id} fits in viewport: ${JSON.stringify({ x, y, width, height, viewport })}`);
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal scroll');
}

async function wakeDisplay(page) {
  const viewport = page.viewportSize();
  await page.bringToFront();
  await page.setViewportSize({ ...viewport, width: viewport.width + 1 });
  await sleep(150);
  await page.setViewportSize(viewport);
}

async function readyToPaint(page, name) {
  const frames = () => page.evaluate(() => new Promise(resolve => {
    const limit = setTimeout(() => resolve(false), 2000);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      clearTimeout(limit);
      resolve(true);
    }));
  }));
  if (await frames()) return;
  if (name === 'webkit') {
    for (let attempt = 0; attempt < 3; attempt++) {
      await wakeDisplay(page);
      if (await frames()) return;
    }
  }
  assert.fail('two animation frames arrive');
}

async function screenshot(page, name, stage) {
  await readyToPaint(page, name);
  await page.screenshot({
    path: join(shots, `night-saltplate-${name}-${stage}.png`),
    scale: 'css',
    fullPage: true,
    timeout: 15000,
  });
}

async function attachAudit(context, page) {
  const errors = [];
  const unexpected = [];
  const assets = new Set();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.on('websocket', socket => unexpected.push(`WebSocket ${socket.url()}`));
  await context.route('**/*', route => {
    const request = route.request();
    const address = new URL(request.url());
    if (address.origin !== origin || request.method() !== 'GET' || !allowed(address.pathname)) {
      unexpected.push(`${request.method()} ${request.url()}`);
      return route.abort();
    }
    assets.add(address.pathname);
    return route.continue();
  });
  // The lab endpoint is answered here (registered after the catch-all, so it wins): no check reaches the real one.
  const lab = await answerLab(context, origin);
  await context.addInitScript(() => {
    if (location.protocol !== 'http:') return;
    localStorage.setItem('hf-lab-send-localhost', '1');
    const setItem = Storage.prototype.setItem;
    window.saltplateCheck = { writes: [], touches: [] };
    Storage.prototype.setItem = function (key, value) {
      if (/^(hf-lab-|night-saltplate:lab)/.test(key) && !/^hf-lab-(send-localhost|player|session:night-saltplate|kit-queue)$/.test(key)) window.saltplateCheck.writes.push(key);
      return setItem.call(this, key, value);
    };
    document.addEventListener('pointerdown', event => {
      if (event.target.id === 'tuner') {
        window.saltplateCheck.touches.push([event.pointerType, event.isTrusted]);
      }
    }, { capture: true });
  });
  return { errors, unexpected, assets, lab };
}

// The page records play (kit/lab.js), so the lab client's own player id and session keys are expected.
// Changed deliberately on 2026-11-24 from "no hf-lab- keys at all"; any other lab key still fails.
// 2026-11-26: kit/lab.js now queues every record under hf-lab-kit-queue before sending it; writes to it are allowed,
// but the key must be gone (drained) by the end, which the keys list below still asserts.
const recordingKey = key => key === 'hf-lab-send-localhost' || key === 'hf-lab-player' || key === 'hf-lab-session:night-saltplate';
async function checkLabStorage(page) {
  const lab = await page.evaluate(() => ({
    writes: window.saltplateCheck.writes,
    keys: [...Object.keys(localStorage), ...Object.keys(sessionStorage)]
      .filter(key => /^(hf-lab-|night-saltplate:lab)/.test(key)),
  }));
  lab.keys = lab.keys.filter(key => !recordingKey(key));
  assert.deepEqual(lab, { writes: [], keys: [] }, 'no lab storage writes or keys besides the recording ids');
}

// A played plate sends one run record under the page's name; with the switch off nothing is sent.
async function recording({ name, engine, device }) {
  const browser = await engine.launch({ headless: true, timeout: 30000 });
  try {
    const context = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const { errors, unexpected, lab } = await attachAudit(context, page);
    await page.goto(withAgent(url));
    await waitFor(page, s => s?.screen === 'play', 'opening plate');
    await assertNotice(page);
    assert.equal(lab.sent.length, 0, 'nothing is sent before the plate is touched');
    await clear(page, 1);
    await waitForRuns(lab, 'night-saltplate', 1);
    const won = assertRun(lab, 'night-saltplate', { outcomes: ['won'], summaryKeys: ['level', 'match', 'cleared'] });
    assert.equal(won.data.summary.level, 1);
    assert.ok(won.data.events.some(e => e.type === 'plate-printed'), 'the printed plate is an event');
    assertNoLeak(lab, ['hf-lab']);
    await page.tap('#replay');
    await waitFor(page, s => s?.screen === 'play' && s.level === 1, 'replay opens the first plate');
    await page.tap('#pause');
    await waitFor(page, s => s?.screen === 'paused', 'paused');
    await assertOffSendsNothing(page, lab, 'night-saltplate', { play: async () => {
      await page.tap('#resume');
      await waitFor(page, s => s?.screen === 'play', 'resumed');
      await clear(page, 1);
    } });
    assert.deepEqual(unexpected, [], 'no external requests');
    assert.deepEqual(errors, [], 'no browser errors');
  } finally {
    await browser.close();
  }
}

async function tunerPoint(page, fraction) {
  const box = await page.locator('#tuner').boundingBox();
  const thumb = 32;
  return { x: box.x + thumb / 2 + fraction * (box.width - thumb), y: box.y + box.height / 2 };
}

async function tapTuner(page, { marker, fraction }) {
  const point = await tunerPoint(page, fraction);
  if (marker) {
    const notch = page.locator('#notch');
    assert.ok(await notch.isVisible(), 'the opening resonance mark is visible');
    const visible = await notch.boundingBox();
    assert.ok(visible?.width && visible?.height, 'first visible notch has a position');
    point.x = visible.x + visible.width / 2;
  }
  const touchesBefore = await page.evaluate(() => window.saltplateCheck.touches.length);
  await page.touchscreen.tap(point.x, point.y);
  const touches = await page.evaluate(previous => window.saltplateCheck.touches.slice(previous), touchesBefore);
  assert.deepEqual(touches, [['touch', true]], 'one trusted touch reaches the range');
}

// Where a point of the plate (0..1 across the engraved square) is on the screen.
async function platePoint(page, [x, y]) {
  const box = await page.locator('#plate').boundingBox();
  return { x: box.x + (29 + 342 * x) / 400 * box.width, y: box.y + (29 + 342 * y) / 400 * box.height };
}

async function clear(page, level, marker = false) {
  const start = performance.now();
  const spec = LEVELS[level - 1];
  // Plates 10, 11, 13 and 18: put the bow or the finger where the plate needs it, with one touch.
  if (spec.handle) {
    const point = await platePoint(page, answerHandle(spec));
    await page.touchscreen.tap(point.x, point.y);
    const placed = await state(page);
    assert.ok(placed.handle && Math.hypot(placed.handle[0] - answerHandle(spec)[0], placed.handle[1] - answerHandle(spec)[1]) < 0.01,
      `plate ${level}: one touch puts the ${spec.handle === 'bow' ? 'bow' : 'finger'} there: ${JSON.stringify(placed.handle)}`);
  }
  // The stiff plate: touch a little below the pitch, then slide up with the arrow keys.
  await tapTuner(page, { marker, fraction: spec.stiff ? spec.target - 0.1 : spec.target });
  if (spec.stiff) {
    await waitFor(page, s => s?.active, `plate ${level} responds to one touch`);
    for (let step = 0; step < 10; step++) { await page.keyboard.press('ArrowRight'); await sleep(40); }
  }
  const tuned = await waitFor(page, s => s?.active && (!spec.stiff || Math.abs(s.drive - spec.target) < 0.015), `plate ${level} responds to one touch`);
  assert.ok(Math.abs(tuned.drive - LEVELS[level - 1].target) < 0.015,
    `plate ${level} tunes to its expected resonance: ${tuned.drive}`);
  const released = await waitFor(page, s => s?.t > tuned.t, `plate ${level} vibrates after release`);
  assert.equal(released.drive, tuned.drive, 'drive stays tuned after release');
  const result = await waitFor(page, s => s?.screen === 'result', `plate ${level} clears from one touch`, marker ? 59000 : 15000);
  const wallSeconds = (performance.now() - start) / 1000;
  assert.ok(result.won, `plate ${level} reports a win`);
  // 2026-12-22: the card counts the plates printed ("Plate 02 / 18" beside the seal read as a score to a tester).
  { // in the page's language: "Printed 17 of 18", "18 levhadan 17 basıldı"
    const said = (await page.textContent('#result-label')).match(/\d+/g).map(Number).sort((x, y) => x - y);
    assert.deepEqual(said, [(await state(page)).cleared, LEVELS.length], 'the print says how many plates are printed');
  }
  assert.ok(result.cleared >= level, `plate ${level} is saved as cleared`);
  if (marker) assert.ok(wallSeconds < 60, 'first visible notch leads to a clear in under 60 wall seconds');
  assert.ok(await page.locator('#result.on').isVisible(), 'kit result is visible');
  assert.ok(await page.locator('#plate').isVisible(), 'plate remains visible on the result');
  const plate = await page.locator('#plate').boundingBox();
  const panel = await page.locator('#result').boundingBox();
  assert.ok(panel.y >= plate.y + plate.height - 1, 'result panel sits below the plate');
  return { level, drive: tuned.drive, matched: result.match, simulationSeconds: result.t, wallSeconds };
}

async function sweepAndHold(page, context, name) {
  const target = LEVELS[0].target;
  const start = await tunerPoint(page, 0);
  const halfway = await tunerPoint(page, target / 2);
  const finish = await tunerPoint(page, target);
  const cdp = name === 'chromium' ? await context.newCDPSession(page) : null;
  const touch = (type, point) => cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: point ? [{ ...point, id: 1 }] : [],
  });
  const move = point => cdp ? touch('touchMove', point) : page.mouse.move(point.x, point.y, { steps: 8 });
  const touchesBefore = await page.evaluate(() => window.saltplateCheck.touches.length);
  if (cdp) {
    await touch('touchStart', start);
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
  }
  let held;
  try {
    await move(halfway);
    const middle = await waitFor(page, s => s?.active && Math.abs(s.drive - target / 2) < 0.02, 'held slider sweeps through an intermediate pitch');
    assert.ok(!middle.won, 'the intermediate pitch does not finish the plate');
    await move(finish);
    held = await waitFor(page, s => s?.screen === 'result', 'plate clears with the slider still held', 15000);
    assert.ok(held.won && Math.abs(held.drive - target) < 0.015, 'the held slider clears at the resonance');
  } finally {
    if (cdp) {
      await touch('touchEnd');
      await cdp.detach();
    } else {
      await page.mouse.up();
    }
  }
  const touches = await page.evaluate(previous => window.saltplateCheck.touches.slice(previous), touchesBefore);
  const pointerType = cdp ? 'touch' : 'mouse';
  assert.deepEqual(touches, [[pointerType, true]], 'sweep uses one trusted pointer press');
  assert.deepEqual(await state(page), held, 'releasing after the result preserves it');
  assert.ok(await page.locator('#result.on').isVisible(), 'result remains visible after releasing');
  return { pointerType, drive: held.drive, simulationSeconds: held.t };
}

async function checkActiveControls(page, name) {
  const idle = await state(page);
  const target = LEVELS[idle.level - 1].target;
  await tapTuner(page, { fraction: target >= 0.5 ? 0.1 : 0.9 });
  const active = await waitFor(page, s => s?.active && s.t >= 0.5, 'off-target touch vibrates for half a game second');
  assert.ok(!active.won && active.progress === 0, 'off-target vibration does not clear');
  await page.tap('#pause');
  const paused = await waitFor(page, s => s?.screen === 'paused', 'pause during vibration');
  assert.ok(await page.locator('#paused.on').isVisible(), 'kit pause is visible');
  await sleep(500);
  assert.deepEqual(await state(page), paused, 'pause freezes game state');
  await checkBounds(page, ['resume', 'sound', 'look', 'restart']);
  await screenshot(page, name, '04-paused');
  await page.tap('#sound');
  await page.tap('#look');
  const settings = await state(page);
  assert.equal(settings.sound, !paused.sound, 'sound toggles');
  assert.equal(settings.look, paused.look === 'blue' ? 'oxide' : 'blue', 'look toggles');
  await page.tap('#resume');
  const resumed = await waitFor(page, s => s?.screen === 'play' && s.active && s.t > paused.t, 'resumed plate vibrates');
  assert.equal(resumed.drive, paused.drive, 'resume preserves the tuning');
  await page.tap('#pause');
  await page.tap('#restart');
  const restarted = await waitFor(page, s => s?.screen === 'play' && !s.active, 'restart returns to an untouched plate');
  assert.deepEqual(restarted, { ...idle, look: settings.look, sound: settings.sound }, 'restart preserves preferences and resets play');
  await screenshot(page, name, '05-alternate-look');
  return { pausedTime: paused.t, resumedTime: resumed.t, look: settings.look, sound: settings.sound };
}

async function run({ name, engine, device }) {
  const browser = await engine.launch({ headless: true, timeout: 30000 });
  try {
    const context = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    page.setDefaultNavigationTimeout(15000);
    const { errors, unexpected, assets, lab } = await attachAudit(context, page);
    if (name === 'webkit') await wakeDisplay(page);
    await page.goto(withAgent(url));
    await readyToPaint(page, name);
    const opening = await waitFor(page, s => s?.screen === 'play', 'opening plate');
    assert.equal(opening.level, 1);
    assert.equal(opening.cleared, 0);
    assert.equal(opening.active, false);
    assert.equal(opening.t, 0);
    assert.equal(opening.progress, 0);
    assert.equal(opening.won, false);
    assert.ok(await page.locator('#work').isVisible());
    assert.ok((await page.locator('#level-name').textContent()).trim());
    assert.deepEqual(await page.locator('#tuner').evaluate(control => [control.type, control.min, control.max, control.step]),
      ['range', '0', '1000', '1']);
    const plate = await page.locator('#plate').boundingBox();
    assert.ok(Math.abs(plate.width - plate.height) < 1, 'plate has a square display area');
    await sleep(650);
    assert.deepEqual(await state(page), opening, 'untouched plate stays idle');
    await checkBounds(page, ['tuner', 'pause']);
    await screenshot(page, name, '01-idle');

    const portrait = page.viewportSize();
    await page.setViewportSize({ width: portrait.height, height: portrait.width });
    await checkBounds(page, ['tuner', 'pause']);
    await screenshot(page, name, '02-landscape');
    await page.setViewportSize(portrait);
    await readyToPaint(page, name);
    const levels = [await clear(page, 1, true)];
    await screenshot(page, name, '03-first-result');
    await page.tap('#replay');
    const replay = await waitFor(page, s => s?.screen === 'play' && s.level === 1, 'replay opens the first plate');
    assert.ok(!replay.active && !replay.won && replay.cleared === 1, 'replay resets play and preserves the clear');
    const sweep = await sweepAndHold(page, context, name);
    await page.tap('#next');
    await waitFor(page, s => s?.screen === 'play' && s.level === 2, 'next opens plate 2 after the first clear');
    await checkLabStorage(page);
    await page.reload();
    await waitFor(page, s => s?.screen === 'play' && s.level === 2 && s.cleared === 1, 'reload opens the next uncleared plate');
    await readyToPaint(page, name);
    const controls = await checkActiveControls(page, name);

    for (let level = 2; level <= LEVELS.length; level++) {
      const current = await waitFor(page, s => s?.screen === 'play' && s.level === level, `plate ${level} opens`);
      assert.ok(!current.active && !current.won && current.t === 0, `plate ${level} opens untouched`);
      levels.push(await clear(page, level));
      if (level === LEVELS.length) await screenshot(page, name, '06-last-result');
      await page.tap('#next');
    }
    const wrapped = await waitFor(page, s => s?.screen === 'play' && s.level === 1, 'next wraps after the last plate');
    assert.equal(wrapped.cleared, LEVELS.length, 'wrapping preserves all completed plates');
    await checkLabStorage(page);
    await page.reload();
    const stored = await waitFor(page, s => s?.screen === 'play' && s.level === 1, 'completed save reopens plate 1');
    assert.equal(stored.cleared, LEVELS.length, 'all clears survive reload');
    assert.equal(stored.look, controls.look, 'look survives reload');
    assert.equal(stored.sound, controls.sound, 'sound survives reload');
    assert.ok(assets.has('/notes/button.js'), 'the real notes button script loaded');
    assert.deepEqual(unexpected, [], 'no external or telemetry requests');
    assert.deepEqual(errors, [], 'no browser errors');
    assert.ok(lab.sent.length > 0 && lab.sent.every(r => r.game === 'night-saltplate' && r.runSource === 'agent'), 'tried ' + lab.tried + ' every record is named: ' + JSON.stringify(lab.sent.map(r => [r.game, r.kind, r.runSource])));
    console.log(JSON.stringify({
      browser: name, device, levels, sweep, controls, savedClears: stored.cleared,
      browserErrors: errors.length, externalOrTelemetryRequests: unexpected.length, labWrites: 0,
    }));
  } finally {
    await browser.close();
  }
}

// The additions of 2026-11-24: an old save opens the new plates, the daily figure, the instrument,
// pictures, the plate list, Turkish, the layout on short phones, and the page's work per frame.
async function extras({ name, engine, device }) {
  const browser = await engine.launch({ headless: true, timeout: 30000 });
  try {
    const context = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
    await context.addInitScript(() => {
      window.saltplateShared = [];
      navigator.canShare = () => true;
      navigator.share = async data => { window.saltplateShared.push({ files: data.files?.map(file => [file.type, file.size]), text: data.text }); };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const { errors, unexpected, lab } = await attachAudit(context, page);
    if (name === 'webkit') await wakeDisplay(page);
    const day = '2026-11-24';
    const at = query => withAgent(url) + '&hint=0&date=' + day + query;

    // A save from before the twelve new plates (six cleared) opens plate 7, and keeps its format.
    await page.goto(at(''));
    await page.evaluate(() => localStorage.setItem('night-saltplate:save', JSON.stringify({ v: 1, cleared: 6, look: 'oxide', sound: false })));
    await page.reload();
    const seventh = await waitFor(page, s => s?.screen === 'play', 'old save opens');
    assert.deepEqual([seventh.level, seventh.cleared, seventh.look, seventh.sound], [7, 6, 'oxide', false], 'a six-plate save opens plate 7 with its settings');
    await readyToPaint(page, name);
    await checkBounds(page, ['tuner', 'pause', 'daily', 'free', 'lower', 'higher']);
    await screenshot(page, name, '07-old-save-plate-7');
    await clear(page, 7);
    assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('night-saltplate:save'))), { v: 1, cleared: 7, look: 'oxide', sound: false },
      'the save keeps its first format');

    // The daily figure: the same for everyone on the day, timed, best kept under its own key, shared as a picture.
    await page.tap('#daily');
    const daily = dailySpec(day);
    const opened = await waitFor(page, s => s?.screen === 'play' && s.mode === 'daily', 'the daily figure opens');
    assert.ok(!opened.active && opened.t === 0, 'the daily figure opens untouched');
    assert.match(await page.locator('#number').textContent(), new RegExp(day), 'the daily caption names the day');
    await tapTuner(page, { fraction: daily.target });
    const printed = await waitFor(page, s => s?.screen === 'result' && s.won, 'the daily figure prints', 15000);
    const record = JSON.parse(await page.evaluate(() => localStorage.getItem('night-saltplate:daily')));
    assert.deepEqual([record.v, record.day, record.tries], [1, day, 1], 'the daily record is kept under its own key');
    assert.ok(Math.abs(record.best - printed.t) < 0.11, `the best time is the print time: ${record.best} ${printed.t}`);
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('night-saltplate:save'))).cleared, 7, 'the daily figure leaves the plate save alone');
    await screenshot(page, name, '08-daily-result');
    await page.tap('#share');
    await page.waitForFunction(() => window.saltplateShared.length === 1);
    const [shared] = await page.evaluate(() => window.saltplateShared);
    assert.ok(shared.files.length === 1 && shared.files[0][0] === 'image/png' && shared.files[0][1] > 20000, 'one PNG picture is shared');
    assert.match(shared.text, new RegExp(`${day}.* in ${printed.t.toFixed(1)} s`), 'the shared words carry the day and the time');
    await waitForRuns(lab, 'night-saltplate', 2);
    const dailyRun = assertRun(lab, 'night-saltplate', { outcomes: ['won'], count: 2, summaryKeys: ['mode', 'day'] });
    assert.equal(dailyRun.data.summary.mode, 'daily', 'the daily run is recorded as daily');
    assert.ok(dailyRun.data.events.some(event => event.type === 'daily-printed'), 'the daily print is an event');

    // The instrument: any shape, any pitch, the bow where the finger is; it never ends.
    await page.tap('#free');
    await waitFor(page, s => s?.screen === 'play' && s.mode === 'free', 'the instrument opens');
    const bow = await platePoint(page, [0.3, 0.3]);
    await page.touchscreen.tap(bow.x, bow.y);
    const bowed = await waitFor(page, s => s?.active && s.handle, 'a touch on the plate bows it');
    assert.ok(Math.abs(bowed.handle[0] - 0.3) < 0.01 && Math.abs(bowed.handle[1] - 0.3) < 0.01, 'the bow is where the touch was');
    await tapTuner(page, { fraction: 0.62 });
    await sleep(1200);
    const ringing = await state(page);
    assert.ok(ringing.active && !ringing.won && ringing.screen === 'play', 'the instrument rings on');
    await page.tap('#shape');
    await waitFor(page, s => s?.mode === 'free', 'shape changes');
    assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('night-saltplate:free'))), { v: 1, shape: 'disk' }, 'the shape is kept under its own key');
    await tapTuner(page, { fraction: 0.45 });
    await sleep(1500);
    await checkBounds(page, ['shape', 'picture', 'resalt', 'home']);
    await screenshot(page, name, '09-instrument');
    await page.tap('#picture');
    await page.waitForFunction(() => window.saltplateShared.length === 2);
    assert.match((await page.evaluate(() => window.saltplateShared[1].text)), /\d+ Hz/, 'the instrument picture names its pitch');

    // The plate list: cleared plates and the next one open, the rest closed.
    await page.tap('#pause');
    await waitFor(page, s => s?.screen === 'paused', 'paused');
    await page.tap('#to-plates');
    await waitFor(page, s => s?.screen === 'chooser', 'the plate list opens');
    assert.deepEqual(await page.locator('#plate-list button').evaluateAll(buttons => [buttons.length, buttons.filter(b => !b.disabled).length]), [LEVELS.length, 8],
      'eighteen plates listed; seven cleared and the eighth open');
    await screenshot(page, name, '10-plate-list');
    await page.locator('#plate-list button').nth(1).tap();
    await waitFor(page, s => s?.screen === 'play' && s.mode === 'plates' && s.level === 2, 'a listed plate opens');
    // Leaving the instrument for a plate ends its run as an instrument run, on the shape it was played on.
    await waitForRuns(lab, 'night-saltplate', 4);
    const freeRuns = runRecords(lab, 'night-saltplate').filter(r => r.data.outcome !== 'between-runs').slice(2);
    assert.deepEqual(freeRuns.map(r => [r.data.outcome, r.data.summary.mode, r.data.summary.shape, r.data.summary.pictures]),
      [['quit', 'free', 'square', 0], ['quit', 'free', 'disk', 1]], 'each instrument visit is recorded as the instrument, with its shape');
    assert.ok(freeRuns[1].data.events.some(event => event.type === 'picture'), 'the instrument picture is an event');

    // Turkish: every string through words.js.
    await page.tap('#pause');
    await page.tap('#lang');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'tr');
    assert.equal(await page.locator('#resume').textContent(), 'Devam');
    await page.tap('#resume');
    assert.equal(await page.locator('#level-name').textContent(), 'Köşegen', 'the plate name is Turkish');
    await screenshot(page, name, '11-turkish');
    await page.tap('#pause');
    await page.tap('#lang');
    await page.tap('#resume');

    // Every box on the page is inside the screen (#work hides its overflow, so a scroll height
    // alone would not see a clipped control), from a 320 x 568 phone up, and the plate takes what is left.
    const portrait = page.viewportSize();
    const sizes = [];
    for (const [width, height] of [[320, 568], [375, 667], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await sleep(120);
      const plate = await fits(page, `${width} x ${height}`);
      sizes.push(`${width}x${height} plate ${Math.round(plate)}`);
    }
    assert.ok(Number(sizes[0].split(' ').at(-1)) >= 250, `the plate fills a 320 x 568 phone: ${sizes[0]}`);

    // The longest words: Turkish at 320 x 568 on the plates with the longest idea lines, the plate
    // with two gauges, and a Turkish result card with its three buttons. The plate keeps its size
    // when the print appears.
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => localStorage.setItem('night-saltplate:save', JSON.stringify({ v: 1, cleared: 17, look: 'blue', sound: true })));
    await page.goto(at('&lang=tr'));
    await waitFor(page, s => s?.screen === 'play' && s.level === 18 && s.lang === 'tr', 'Turkish, plate 18');
    const turkish = [];
    for (const level of [10, 13, 14, 15, 17, 18]) {
      await step(`pause before plate ${level}`, () => page.tap('#pause'));
      await step(`open plate list for ${level}`, () => page.tap('#to-plates'));
      await waitFor(page, s => s?.screen === 'chooser', 'the plate list opens');
      await step(`choose plate ${level}`, () => page.locator('#plate-list button').nth(level - 1).tap());
      await waitFor(page, s => s?.screen === 'play' && s.level === level, `plate ${level} opens`);
      turkish.push(`${level}:${Math.round(await fits(page, `Turkish plate ${level}`))}`);
      if (level === 10 || level === 18) {
        const tool = level === 10 ? 'Yay' : 'Parmak';
        assert.match(await page.textContent('#handle-tools'), /Shift/);
        const right = page.getByRole('button', { name: tool + ' sağa', exact: true });
        await step(`plate ${level} move ${tool} right`, () => right.tap());
        const placed = await state(page);
        assert.ok(placed.handle[0] > (LEVELS[level - 1].start?.[0] ?? 0.5), 'the named control moves right');
        await page.keyboard.press('Shift+ArrowDown');
        const moved = await state(page);
        assert.ok(!moved.active && moved.handle[1] > placed.handle[1], 'Shift+Down moves the handle without tuning');
        await step(`plate ${level} raise pitch 1 Hz`, () => page.tap('#higher'));
        await step(`plate ${level} raise pitch another 1 Hz`, () => page.tap('#higher'));
        await step(`plate ${level} lower pitch 1 Hz`, () => page.tap('#lower'));
        assert.equal(await page.textContent('#frequency'), '111');
        if (level === 10) {
          await step('plate 10 tune with misplaced bow', () => tapTuner(page, { fraction: 0.53 }));
          await page.waitForSelector('#warm:visible');
          assert.match(await page.textContent('#best'), /Altın.*Hz/);
          await fits(page, 'Turkish bow and gold mark');
        } else {
          await waitFor(page, s => s?.failed, 'plate 18 loses salt', 45000);
          await step('plate 18 salt again', () => page.tap('#next'));
          const retry = await state(page);
          assert.deepEqual(retry.handle, moved.handle, 'salting again keeps the finger in place');
          assert.ok(!retry.active && retry.salt === 1 && retry.t === 0, 'fresh salt waits for tuning');
        }
      }
      if (level === 14) assert.match(await page.textContent('.instruction'), /183 Hz/);
      if (level === 17) {
        await step('plate 17 start losing salt', () => tapTuner(page, { fraction: 0.1 }));
        await sleep(300);
        assert.ok(await page.locator('#salt-gauge').isVisible(), 'the salt gauge shows on plate 17');
        await fits(page, 'Turkish plate 17 with two gauges');
        await screenshot(page, name, '12-turkish-320-two-gauges');
      }
    }
    await page.tap('#pause');
    await page.tap('#to-plates');
    await page.locator('#plate-list button').nth(1).tap();
    await waitFor(page, s => s?.screen === 'play' && s.level === 2, 'plate 2 opens');
    const before = await fits(page, 'Turkish plate 2');
    await clear(page, 2);
    await sleep(400);
    const after = await fits(page, 'Turkish result card');
    assert.ok(Math.abs(after - before) < 1, `the plate keeps its size when the print appears: ${before} ${after}`);
    for (const id of ['next', 'replay', 'share']) assert.ok(await page.locator('#' + id).isVisible(), `${id} shows on the result card`);
    await checkBounds(page, ['next', 'replay', 'share']);
    await screenshot(page, name, '13-turkish-320-result');
    await page.evaluate(() => localStorage.setItem('kit:lang', 'en'));

    // Page work per frame at 390 x 844 with the most grains (the Powder plate: 700).
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => localStorage.setItem('night-saltplate:save', JSON.stringify({ v: 1, cleared: 15, look: 'blue', sound: true })));
    await page.goto(at(''));
    await waitFor(page, s => s?.screen === 'play' && s.level === 16, 'the Powder plate opens');
    await readyToPaint(page, name);
    await tapTuner(page, { fraction: 0.3 });
    await page.evaluate(() => window.saltplatePerfReset());
    await sleep(2500);
    const perf = await page.evaluate(() => window.saltplatePerf());
    assert.ok(perf.grains === 700 && perf.frames > 60, `frames measured with every grain: ${JSON.stringify(perf)}`);
    assert.ok(perf.p95 < 8, `page work per frame under 8 ms: ${JSON.stringify(perf)}`);
    await page.setViewportSize(portrait);
    await assertHomeLinks(context, `${url}?from=small&lang=tr`, ['paused', 'result'], '‹ Cep');

    assert.deepEqual(unexpected, [], 'no external requests');
    assert.deepEqual(errors, [], 'no browser errors');
    console.log(JSON.stringify({ browser: name, extras: { daily: daily.shape + ':' + daily.mode, dailySeconds: printed.t, sizes, turkish, perf } }));
  } finally {
    await browser.close();
  }
}

// Tester features, 2026-12-22 (lab-pk1w, lab-hqr9): tune by dragging on the plate, 1 Hz keys, the printed mark,
// Pause on a result, the tuner's distance from the screen's edge, and the pitch a screen reader hears.
async function testerFeatures({ name, engine, device }) {
  const browser = await engine.launch({ headless: true, timeout: 30000 });
  try {
    const context = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    page.setDefaultNavigationTimeout(15000);
    const { errors, unexpected, lab } = await attachAudit(context, page);
    if (name === 'webkit') await wakeDisplay(page);
    const old = ['night-saltplate:save', 'night-saltplate:daily', 'night-saltplate:free'];
    const kept = () => page.evaluate(keys => keys.map(key => localStorage.getItem(key)), old);
    const seeded = JSON.stringify({ v: 1, cleared: 9, look: 'blue', sound: false });
    await page.goto(withAgent(url));
    await page.evaluate(save => localStorage.setItem('night-saltplate:save', save), seeded);
    await page.goto(withAgent(url));
    await waitFor(page, s => s?.screen === 'play' && s.level === 10, 'plate 10 opens');
    const before = await kept();
    const drag = async (from, dx, steps = 12) => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      for (let i = 1; i <= steps; i++) await page.mouse.move(from.x + dx * i / steps, from.y + (i % 2));
      await page.mouse.up();
    };
    const span = async () => (await page.locator('#tuner').boundingBox()).width - 32;
    const toPlate = async level => {
      await page.tap('#pause');
      await page.tap('#to-plates');
      await waitFor(page, s => s?.screen === 'chooser', 'the plate list opens');
      await page.locator('#plate-list button').nth(level - 1).tap();
      await waitFor(page, s => s?.screen === 'play' && s.level === level, `plate ${level} opens`);
    };

    await step('the tuner keeps clear of the screen edge', async () => {
      const gap = await page.evaluate(() => innerHeight - document.getElementById('tuner').getBoundingClientRect().bottom);
      assert.ok(gap >= 30, `the tuner's box ends at least 30 px above the bottom edge: ${gap}`);
      await checkBounds(page, ['lower', 'higher', 'pause']);
    });
    await step('a drag on a bow plate moves the bow, not the pitch', async () => {
      await sleep(2800); // past the cue's 2.2 s delay: a cue wrongly allowed here would be up by now
      assert.equal(await page.evaluate(() => window.saltplateCue()), false, 'no drag cue on a bow plate');
      await drag(await platePoint(page, [0.3, 0.5]), 60);
      // Pointer moves reach the page with its frames, so each drag's end is waited for, not read at once.
      const s = await waitFor(page, s => s?.handle && Math.abs(s.handle[0] - 0.3) > 0.1, 'the bow followed the drag');
      assert.deepEqual([s.drive, s.plateDrags], [0, 0], 'the pitch did not move');
      assert.equal(await page.evaluate(() => window.saltplateCue()), false, 'no drag cue on a bow plate');
    });
    await step('the plate list marks printed plates', async () => {
      await page.tap('#pause');
      await page.tap('#to-plates');
      await waitFor(page, s => s?.screen === 'chooser', 'the plate list opens');
      const marks = await page.locator('#plate-list button').evaluateAll(buttons => buttons.map(b => b.querySelector('.printed')?.textContent ?? ''));
      assert.deepEqual(marks.map(Boolean), LEVELS.map((_, i) => i < 9), 'nine printed plates carry the mark, the others none');
      assert.match(marks[0], /✓.*printed/, 'the mark is a tick with the word for a screen reader');
      assert.ok(await page.locator('#plate-list .printed').first().isVisible(), 'the tick is on screen');
      await page.locator('#plate-list button').nth(1).tap();
      await waitFor(page, s => s?.screen === 'play' && s.level === 2, 'plate 2 opens');
    });
    await step('the drag cue shows on the plate', async () => {
      await page.waitForFunction(() => window.saltplateCue(), null, { timeout: 6000 });
      const cue = await page.locator('.kit-hint[data-kind="drag"].on').evaluate(el => { const b = el.getBoundingClientRect(); return [b.left, b.top]; });
      const box = await page.locator('#plate').boundingBox();
      assert.ok(cue[0] > box.x && cue[0] < box.x + box.width && cue[1] > box.y && cue[1] < box.y + box.height, `the cue is on the plate: ${cue}`);
    });
    await step('a tap on the plate changes nothing', async () => {
      const point = await platePoint(page, [0.5, 0.5]);
      await page.touchscreen.tap(point.x, point.y);
      await drag(point, 5, 3); // shorter than the dead zone
      await sleep(200);
      const s = await state(page);
      assert.deepEqual([s.drive, s.active, s.t, s.plateDrags], [0, false, 0, 0], 'no pitch change, no ringing, no clock');
    });
    await step('a drag across the plate tunes at the rail\'s rate', async () => {
      const width = await span();
      await drag(await platePoint(page, [0.2, 0.6]), 8 + 100);
      const s = await waitFor(page, s => s?.active && Math.abs(s.drive - 100 / width) < 0.004, `100 px past the dead zone is 100 px of rail (${100 / width})`);
      await sleep(150);
      assert.equal((await state(page)).drive, s.drive, 'and no further');
      assert.equal(s.plateDrags, 1);
      assert.equal(Number(await page.inputValue('#tuner')), Math.round(s.drive * 1000), 'the slider follows the drag');
      await drag(await platePoint(page, [0.9, 0.6]), -(8 + 2 * width), 20);
      await waitFor(page, s => s?.drive === 0, 'a drag past the low end stops at 110 Hz');
      assert.deepEqual(await page.evaluate(() => [window.saltplateCue(), localStorage.getItem('night-saltplate:hint-drag')]), [false, '1'], 'the cue goes for good once the plate is dragged');
    });
    await step('a key pressed during a plate drag is kept, and a lost drag tunes nothing', async () => {
      const width = await span(), from = await platePoint(page, [0.1, 0.6]);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      for (let i = 1; i <= 10; i++) await page.mouse.move(from.x + (8 + 150) * i / 10, from.y);
      const dragged = await waitFor(page, s => Math.abs(s.drive - 150 / width) < 0.004, 'the drag tunes');
      await page.keyboard.press('PageUp');
      await waitFor(page, s => Math.abs(s.drive - dragged.drive - 0.1) < 0.001, 'PageUp during the drag');
      await page.mouse.move(from.x + 8 + 159, from.y);
      const kept = await waitFor(page, s => Math.abs(s.drive - dragged.drive - 0.1 - 9 / width) < 0.004, 'the drag goes on from the pitch PageUp set');
      // The capture is lost and the button comes up off the plate: later moves over the plate with no button down tune nothing.
      await page.evaluate(() => { const plate = document.getElementById('plate'); for (const id of [1, 2, 3, 4]) try { plate.releasePointerCapture(id); } catch {} });
      const header = await page.locator('h1').boundingBox();
      await page.mouse.move(header.x + 5, header.y + 5);
      await page.mouse.up();
      await page.mouse.move(from.x, from.y);
      for (let i = 1; i <= 6; i++) await page.mouse.move(from.x + 15 * i, from.y);
      await sleep(250);
      assert.equal((await state(page)).drive, kept.drive, 'a move with no button down does not tune');
      await drag(await platePoint(page, [0.9, 0.6]), -(8 + 2 * width), 20);
      await waitFor(page, s => s?.drive === 0, 'back to 110 Hz');
    });
    await step('minus and plus step 1 Hz, and the slider speaks the pitch', async () => {
      // Each key on its own, so one broken key cannot hide behind another.
      for (const [key, hz] of [['=', 111], ['+', 112], ['-', 111], ['_', 110], ['+', 111], ['=', 112]]) {
        await page.keyboard.press(key);
        assert.equal((await state(page)).hz, hz, `"${key}" gives ${hz} Hz`);
      }
      const s = await state(page);
      assert.equal(s.hz, 112);
      assert.equal(await page.getAttribute('#tuner', 'aria-valuetext'), '112 Hz', 'the slider\'s spoken value is the pitch');
      assert.equal(await page.textContent('#frequency'), '112');
      assert.deepEqual(await page.locator('#tuner').evaluate(el => ['aria-valuemin', 'aria-valuemax', 'aria-valuenow'].map(n => el.getAttribute(n))), ['110', '440', '112']);
      if (name === 'chromium') { // the accessibility tree itself: the value and its range are Hz, not the rail's 0 to 1000
        const cdp = await context.newCDPSession(page);
        const { root } = await cdp.send('DOM.getDocument');
        const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#tuner' });
        const node = (await cdp.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false })).nodes[0];
        const prop = id => node.properties.find(p => p.name === id)?.value.value;
        assert.deepEqual([node.value.value, prop('valuemin'), prop('valuemax')], [112, 110, 440], 'the slider is 110 to 440 to a screen reader');
        await cdp.detach();
      }
    });
    assert.deepEqual(await kept(), before, 'the old storage keys are byte for byte as they were');
    await step('the drag cue does not come back', async () => {
      await page.goto(withAgent(url));
      await waitFor(page, s => s?.screen === 'play', 'the page opens again');
      await toPlate(2);
      await sleep(3200);
      assert.equal(await page.evaluate(() => window.saltplateCue()), false, 'no cue on a later visit');
    });
    await step('a plate prints from a drag on the plate, and Pause stays on the result', async () => {
      await drag(await platePoint(page, [0.2, 0.4]), 8 + LEVELS[1].target * await span());
      await waitFor(page, s => Math.abs(s.drive - LEVELS[1].target) < 0.006, 'the drag reaches the Diagonal\'s pitch');
      await waitFor(page, s => s?.screen === 'result' && s.won, 'plate 2 prints', 15000);
      await sleep(700);
      await checkBounds(page, ['pause', 'next']);
      await page.tap('#pause');
      await waitFor(page, s => s?.screen === 'paused', 'Pause opens over a result');
      assert.ok(await page.locator('#result.on').count(), 'the result card stays under the pause card');
      await page.tap('#lang');
      await page.tap('#resume');
      await waitFor(page, s => s?.screen === 'result', 'Resume returns to the result');
      assert.equal(await page.textContent('#result-title'), 'Baskı alındı.', 'the result card follows a language change');
      await page.keyboard.press('p');
      await waitFor(page, s => s?.screen === 'paused', 'the pause key opens over a result');
      await page.tap('#lang');
      await page.tap('#resume');
      assert.equal(await page.textContent('#result-title'), 'Print taken.');
      // The plate list opened from Pause closes back to Pause, on a result too.
      await page.tap('#pause');
      await page.tap('#to-plates');
      await waitFor(page, s => s?.screen === 'chooser', 'the plate list opens from Pause');
      await page.keyboard.press('Escape');
      await waitFor(page, s => s?.screen === 'paused', 'Escape in the plate list returns to Pause');
      await page.tap('#resume');
      await waitFor(page, s => s?.screen === 'result', 'and Resume to the result');
      await page.evaluate(() => localStorage.removeItem('kit:lang'));
    });
    assert.deepEqual(await kept(), before, 'a print of a cleared plate leaves the old storage keys as they were');
    await waitForRuns(lab, 'night-saltplate', 1);
    const won = runRecords(lab, 'night-saltplate').filter(r => r.data.outcome === 'won').at(-1);
    assert.equal(won?.data.summary.plateDrags, 1, 'the run says the plate was dragged');
    assert.deepEqual(unexpected, [], 'no external requests');
    assert.deepEqual(errors, [], 'no browser errors');
    console.log(`ok   saltplate ${name}: tester features (plate drag, 1 Hz keys, printed marks, Pause on results, tuner clearance)`);
  } finally {
    await browser.close();
  }
}

// Polish round, 2026-12-22: keys typed in a field, reduced motion, the daily on a page left open past 00:00 UTC, the
// warming Impression meter, the gallery, days in a row, the print run, the instrument's second tone, the salt's sound.
async function polish({ name, engine, device }) {
  const browser = await engine.launch({ headless: true, timeout: 30000 });
  try {
    const open = async (options = {}, { cleared = 18, sound = false, query = '', storage = {} } = {}) => {
      const context = await browser.newContext({ ...devices[device], serviceWorkers: 'block', ...options });
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      page.setDefaultNavigationTimeout(15000);
      const audit = await attachAudit(context, page);
      if (name === 'webkit') await wakeDisplay(page);
      await page.goto(withAgent(url));
      await page.evaluate(([save, more]) => { localStorage.setItem('night-saltplate:save', save); for (const [key, value] of Object.entries(more)) localStorage.setItem(key, value); },
        [JSON.stringify({ v: 1, cleared, look: 'blue', sound }), storage]);
      await page.goto(withAgent(url + query));
      await waitFor(page, s => s?.screen === 'play', 'the page opens on a plate');
      return { context, page, ...audit };
    };
    const old = ['night-saltplate:save', 'night-saltplate:daily', 'night-saltplate:free'];
    const kept = page => page.evaluate(keys => keys.map(key => localStorage.getItem(key)), old);
    const tap = async (page, fraction) => { const point = await tunerPoint(page, fraction); await page.touchscreen.tap(point.x, point.y); };
    const clean = ({ errors, unexpected }) => { assert.deepEqual(unexpected, [], 'no external requests'); assert.deepEqual(errors, [], 'no browser errors'); };

    // ---- one page: keys, meter, gallery, print run ----
    let a = await open({}, { cleared: 2 });
    let page = a.page;
    await step('a key typed in a field is text: it tunes nothing, pauses nothing and keeps its own action', async () => {
      const seen = await page.evaluate(() => {
        const field = document.createElement('textarea');
        field.id = 'check-field';
        document.body.append(field);
        field.focus();
        window.checkKeys = [];
        addEventListener('keydown', event => window.checkKeys.push([event.key, event.defaultPrevented]));
        return document.activeElement === field;
      });
      assert.ok(seen, 'the field has the keys');
      const before = await state(page);
      for (const key of ['ArrowRight', 'ArrowUp', 'PageUp', 'p', '-', '=']) await page.keyboard.press(key);
      const after = await state(page);
      assert.deepEqual([after.hz, after.screen, after.active], [before.hz, 'play', false], 'the plate is as it was');
      assert.deepEqual(await page.evaluate(() => window.checkKeys), ['ArrowRight', 'ArrowUp', 'PageUp', 'p', '-', '='].map(key => [key, false]), 'no key was taken from the field');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'check-field', 'the field keeps the focus');
      assert.equal(await page.inputValue('#check-field'), 'p-=', 'the typed letters are in the field');
      await page.keyboard.press('Escape');
      await waitFor(page, s => s?.screen === 'paused', 'Escape still pauses from a field');
      await page.evaluate(() => document.getElementById('check-field').remove());
      await page.tap('#resume');
      await page.keyboard.press('ArrowRight');
      assert.equal((await waitFor(page, s => s?.active, 'an arrow outside a field tunes')).hz, before.hz + 3);
    });
    await step('the Impression meter warms and marks where a print begins', async () => {
      const meter = () => page.evaluate(() => ({ colour: getComputedStyle(document.getElementById('match-bar')).backgroundColor,
        at: document.querySelector('.meter.warm').style.getPropertyValue('--at'), mark: document.querySelector('.meter .at').getBoundingClientRect().width }));
      const cold = await meter();
      assert.equal(cold.at, LEVELS[2].threshold * 100 + '%', 'the mark is at the plate\'s print threshold');
      assert.ok(cold.mark >= 1, 'the mark is drawn');
      await tap(page, LEVELS[2].target);
      await waitFor(page, s => s?.won, 'plate 3 prints', 9000);
      const warm = await meter();
      assert.notEqual(warm.colour, cold.colour, 'the bar changed colour on the way');
      assert.equal(warm.colour, 'rgb(217, 165, 49)', 'and is gold at a print');
      assert.equal(await page.textContent('#result-label'), 'Printed 3 of 18', 'the card counts the printed plates');
    });
    await step('the plate list is a gallery, and the print run waits for plate 6', async () => {
      await page.tap('#pause');
      await page.tap('#to-plates');
      await waitFor(page, s => s?.screen === 'chooser', 'the plate list opens');
      await page.waitForTimeout(400);
      const tiles = await page.locator('#plate-list button').evaluateAll(buttons => buttons.map(button => {
        const canvas = button.querySelector('canvas'), data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let salt = 0, any = 0;
        for (let i = 0; i < data.length; i += 4) { if (data[i + 3] > 0) any++; if (data[i + 3] > 200 && data[i] > 230 && data[i + 1] > 220) salt++; }
        return [any > 500, salt > 60];
      }));
      assert.deepEqual(tiles.map(([shape]) => shape), LEVELS.map(() => true), 'every plate shows its shape');
      assert.deepEqual(tiles.map(([, figure]) => figure), LEVELS.map((_, i) => i < 3), 'only the three printed plates show their figure in salt');
      assert.equal(await page.textContent('#chooser-count'), 'Printed 3 of 18');
      assert.ok(await page.locator('#to-run').isDisabled(), 'the print run is closed before plate 6');
      assert.match(await page.textContent('#to-run'), /after plate 06/);
      const card = await page.locator('#chooser .card').boundingBox(), view = page.viewportSize();
      assert.ok(card.y >= 0 && card.y + card.height <= view.height && card.x >= 0 && card.x + card.width <= view.width, 'the gallery card is on the screen: ' + JSON.stringify(card));
      await page.setViewportSize({ width: 360, height: 640 });
      await page.evaluate(() => document.getElementById('lang').click());
      await page.tap('#chooser-close'); await page.tap('#to-plates');
      const small = await page.locator('#chooser .card').boundingBox();
      assert.ok(small.y >= 0 && small.y + small.height <= 640, 'and in Turkish at 360 x 640: ' + JSON.stringify(small));
      const spill = await page.locator('#plate-list button, #chooser .actions button').evaluateAll(buttons => buttons.filter(b => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map(b => b.textContent));
      assert.deepEqual(spill, [], 'no tile\'s words spill in Turkish');
      await screenshot(page, name, 'polish-gallery-tr');
      await page.evaluate(() => { document.getElementById('lang').click(); localStorage.removeItem('kit:lang'); });
      await page.setViewportSize(view);
    });
    await step('a phone held sideways: the plate list and the pause card stay on the screen', async () => {
      await page.setViewportSize({ width: 740, height: 360 });
      await page.waitForTimeout(250);
      const inside = async selector => {
        const box = await page.locator(selector).boundingBox();
        assert.ok(box.y >= 0 && box.y + box.height <= 360.5 && box.x >= 0 && box.x + box.width <= 740.5, selector + ' is on the screen: ' + JSON.stringify(box));
      };
      await inside('#chooser .card');
      assert.ok(await page.locator('#plate-list').evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'all eighteen plates show without scrolling');
      await page.tap('#chooser-close');
      await waitFor(page, s => s?.screen === 'paused', 'back to Pause');
      await inside('#paused .card'); // 447 px tall on a 360 px screen before 2026-12-22: Resume was cut off
      await inside('#resume');
      await screenshot(page, name, 'polish-pause-sideways');
      await page.tap('#resume');
    });
    clean(a);
    await a.context.close();

    a = await open({}, { cleared: 18, storage: { 'night-saltplate:daily': JSON.stringify({ v: 1, day: '2026-11-30', best: 4.2, tries: 1 }) } });
    page = a.page;
    const before = await kept(page);
    await step('the print run: figure after figure at pitches of their own, a best count, no old key touched', async () => {
      await page.tap('#number');
      await waitFor(page, s => s?.screen === 'chooser', 'the plate list opens');
      assert.equal(await page.textContent('#to-run'), 'Print run');
      await asRunFive(page, () => page.tap('#to-run'));
      const first = await waitFor(page, s => s?.mode === 'run' && s.screen === 'play', 'the run opens on its first figure');
      assert.equal(first.active, false, 'the clock waits for the first touch');
      assert.equal(await page.textContent('#clock-value'), '90.0');
      const figures = [];
      for (let n = 1; n <= 3; n++) {
        const now = await page.evaluate(() => ({ ...window.saltplateRun(), name: document.getElementById('level-name').textContent }));
        figures.push(now.name);
        assert.equal(now.index, n - 1, 'figure ' + n);
        await tap(page, now.target);
        await page.waitForFunction(n => window.saltplateRun().prints === n, n, { timeout: 9000 });
        const at = (await state(page)).drive;
        assert.match(await page.textContent('#number'), new RegExp(`Print run · ${n} printed`), 'the caption counts the prints');
        await page.waitForFunction(n => window.saltplateRun().index === n && !window.saltplateState().won, n, { timeout: 3000 });
        const next = await state(page);
        assert.ok(next.drive === at && Math.abs(at - now.target) < 0.01 && next.active, 'the tuner keeps its place and the plate goes on ringing: ' + JSON.stringify([next.drive, at, now.target, next.active]));
      }
      assert.ok(figures[0] !== figures[1] && figures[1] !== figures[2], 'no figure twice in a row: ' + figures.join(', '));
      // A drag held on the plate while a figure prints goes on tuning the next figure (it used to go dead until a new press).
      {
        const box = await page.locator('#plate').boundingBox(), y = box.y + box.height / 2;
        await page.mouse.move(box.x + 60, y);
        await page.mouse.down();
        await page.mouse.move(box.x + 80, y + 1);
        await page.mouse.move(box.x + 90, y);
        const goal = (await page.evaluate(() => window.saltplateRun())).target;
        for (let i = 0; i < 200; i++) {
          const gap = goal - (await state(page)).drive;
          if (Math.abs(gap) < 0.004) break;
          await page.keyboard.press(Math.abs(gap) >= 0.1 ? (gap > 0 ? 'PageUp' : 'PageDown') : Math.abs(gap) >= 0.01 ? (gap > 0 ? 'ArrowRight' : 'ArrowLeft') : gap > 0 ? '+' : '-');
        }
        await page.waitForFunction(() => window.saltplateRun().index === 4 && !window.saltplateState().won, null, { timeout: 12000 });
        const held = await state(page);
        await page.mouse.move(box.x + 130, y + 1);
        await page.mouse.move(box.x + 150, y);
        const dragged = await state(page);
        await page.mouse.up();
        assert.ok(dragged.drive > held.drive + 0.05, 'the held drag still tunes after the figure changed: ' + JSON.stringify([held.drive, dragged.drive]));
        assert.equal(dragged.plateDrags, held.plateDrags, 'and it is the same drag');
      }
      await fits(page, 'the print run');
      await screenshot(page, name, 'polish-run');
      // Pause holds the clock.
      await page.tap('#pause');
      const held = await page.evaluate(() => window.saltplateRun().left);
      await page.waitForTimeout(700);
      assert.equal(await page.evaluate(() => window.saltplateRun().left), held, 'the clock waits while paused');
      await page.tap('#resume');
      // The clock counts ringing time, which a busy machine stretches: wait as long as it is still falling.
      let over = null;
      for (let last = 91, stuck = 0; !over && stuck < 3;) {
        over = await waitFor(page, s => s?.screen === 'result', 'the run ends when its clock runs out', 20000).catch(() => null);
        const left = await page.evaluate(() => window.saltplateRun().left);
        stuck = left < last ? 0 : stuck + 1;
        last = left;
      }
      assert.ok(over, 'the run ends when its clock runs out');
      // Not before its time: every tick of the 90 s was rung, and none after.
      const spent = await page.evaluate(() => window.saltplateRun());
      assert.deepEqual([spent.ticks, spent.left, spent.over], [90 * 60, 0, true], 'the run ended on the tick its clock reached zero');
      assert.equal(over.mode, 'run');
      assert.equal(await page.locator('#result').getAttribute('data-kind'), 'run');
      const prints = await page.evaluate(() => window.saltplateRun().prints);
      assert.ok(prints >= 4, 'four prints or more: ' + prints);
      assert.equal(await page.textContent('#result-title'), `${prints} prints in 90 s.`);
      assert.equal(await page.textContent('#result-label'), `New best · ${prints}`);
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('night-saltplate:run'))), { v: 1, best: prints, runs: 1 }, 'the best count is kept under its own key');
      assert.deepEqual(await kept(page), before, 'the old storage keys are as they were');
      await checkBounds(page, ['next', 'replay', 'share']);
      await fits(page, 'the run\'s card');
      await screenshot(page, name, 'polish-run-over');
      // Pause over the run's card, and Turkish there.
      await page.tap('#pause');
      await waitFor(page, s => s?.screen === 'paused', 'Pause opens over the run\'s card');
      await page.tap('#lang');
      await page.tap('#resume');
      await waitFor(page, s => s?.screen === 'result', 'Resume goes back to the card');
      assert.equal(await page.textContent('#result-title'), `90 saniyede ${prints} baskı.`);
      await fits(page, 'the run\'s card in Turkish');
      await screenshot(page, name, 'polish-run-over-tr');
      await page.evaluate(() => { document.getElementById('lang').click(); localStorage.removeItem('kit:lang'); });
      await waitForRuns(a.lab, 'night-saltplate', 1);
      const record = runRecords(a.lab, 'night-saltplate').filter(r => r.data.start?.mode === 'run').at(-1);
      assert.equal(record?.data.outcome, 'won');
      assert.equal(record.data.summary.prints, prints, 'the lab record carries the count');
      assert.equal(record.data.events.filter(event => event.type === 'run-print').length, prints, 'and each print');
      await page.tap('#next');
      const again = await waitFor(page, s => s?.mode === 'run' && s.screen === 'play' && !s.active, 'Run again opens a new run');
      assert.equal(await page.evaluate(() => window.saltplateRun().prints), 0);
      // Nothing overlaps on the narrowest phones, with a two-digit count, in both languages; the same for the instrument's row.
      const apart = async what => {
        const gap = await page.evaluate(() => {
          const boxes = [...document.querySelectorAll('figcaption .cap > *, figcaption .tools > button:not([hidden])')].map(el => el.getBoundingClientRect()).filter(box => box.width);
          const cap = boxes.filter((_, i) => i < 2), tools = boxes.slice(2);
          return Math.min(...tools.map(box => box.left)) - Math.max(...cap.map(box => box.right));
        });
        assert.ok(gap >= 2, what + ': the caption is clear of the buttons by ' + gap.toFixed(1) + ' px');
        await fits(page, what);
      };
      const view = page.viewportSize();
      for (const [width, height] of [[360, 740], [320, 568]]) for (const tr of [false, true]) {
        await page.setViewportSize({ width, height });
        if (tr) await page.evaluate(() => document.getElementById('lang').click());
        await page.evaluate(() => { const el = document.getElementById('number'); el.textContent = el.textContent.replace(/\d+/, '12'); });
        await apart(`the run's caption at ${width} x ${height}${tr ? ' in Turkish' : ''}`);
        if (tr) await page.evaluate(() => document.getElementById('lang').click());
      }
      await page.tap('#home');
      await waitFor(page, s => s?.mode === 'plates', 'Plates leaves the run');
      await page.tap('#free');
      await waitFor(page, s => s?.mode === 'free', 'the instrument');
      for (const [width, height] of [[360, 740], [320, 568]]) for (const tr of [false, true]) {
        await page.setViewportSize({ width, height });
        if (tr) await page.evaluate(() => document.getElementById('lang').click());
        await apart(`the instrument's row at ${width} x ${height}${tr ? ' in Turkish' : ''}`);
        if (tr) await page.evaluate(() => document.getElementById('lang').click());
      }
      await page.tap('#home');
      await waitFor(page, s => s?.mode === 'plates', 'back to the plates');
      for (const [width, height] of [[360, 740], [320, 568]]) for (const tr of [false, true]) {
        await page.setViewportSize({ width, height });
        if (tr) await page.evaluate(() => document.getElementById('lang').click());
        assert.ok(await page.locator('#daily').isVisible() && await page.locator('#free').isVisible(), 'Daily and Instrument are both in the row');
        await apart(`a plate's caption at ${width} x ${height}${tr ? ' in Turkish' : ''}`);
        if (tr) await page.evaluate(() => document.getElementById('lang').click());
      }
      await page.evaluate(() => localStorage.removeItem('kit:lang'));
      await page.setViewportSize(view);
      await page.tap('#number');
      assert.equal(await page.textContent('#to-run'), `Print run · best ${prints}`, 'the plate list shows the best run');
      await page.tap('#chooser-close');
      void again;
    });
    clean(a);
    await a.context.close();

    // ---- the daily: the day on an open page, days in a row ----
    a = await open({}, { cleared: 18, storage: { 'night-saltplate:streak': JSON.stringify({ v: 1, last: '2026-12-29', run: 2, best: 4, days: 7 }) } });
    page = a.page;
    await step('the daily figure follows the UTC day on a page left open, and counts days in a row', async () => {
      await page.clock.setFixedTime(new Date('2026-12-30T23:59:40Z'));
      assert.ok(await page.locator('#daily').evaluate(el => el.classList.contains('due')), 'Daily carries its dot before today\'s print');
      const called = name => page.getByRole('button', { name, exact: true }).count();
      assert.equal(await called('Daily · not printed yet'), 1, 'and a screen reader hears it');
      await page.evaluate(() => document.getElementById('lang').click());
      assert.equal(await called('Günlük · henüz basılmadı'), 1, 'in Turkish too');
      await page.evaluate(() => { document.getElementById('lang').click(); localStorage.removeItem('kit:lang'); });
      await page.tap('#daily');
      const first = await waitFor(page, s => s?.mode === 'daily', 'the daily opens');
      assert.equal(first.day, '2026-12-30');
      await tap(page, first.target);
      await waitFor(page, s => s?.screen === 'result' && s.won, 'the daily prints', 15000);
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('night-saltplate:streak'))), { v: 1, last: '2026-12-30', run: 3, best: 4, days: 8 }, 'a third day in a row');
      assert.match(await page.textContent('.instruction'), /3 days in a row\./, 'the card says so');
      await fits(page, 'the daily card with a streak');
      await screenshot(page, name, 'polish-daily-streak');
      await page.tap('#replay');
      const second = await waitFor(page, s => s?.mode === 'daily' && s.screen === 'play', 'Reprint');
      await tap(page, second.target);
      await waitFor(page, s => s?.screen === 'result' && s.won, 'the daily prints again', 15000);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('night-saltplate:streak')).run), 3, 'a second print on the same day adds nothing');
      await page.tap('#next');
      await waitFor(page, s => s?.mode === 'plates' && s.screen === 'play', 'back to the plates');
      assert.ok(!(await page.locator('#daily').evaluate(el => el.classList.contains('due'))), 'the dot is gone once today is printed');
      assert.equal(await called('Daily'), 1, 'and the button is only called Daily');
      // Midnight UTC passes with the page open.
      await page.clock.setFixedTime(new Date('2026-12-31T00:00:20Z'));
      await page.tap('#daily');
      const next = await waitFor(page, s => s?.mode === 'daily' && s.screen === 'play', 'the daily opens after midnight');
      assert.equal(next.day, '2026-12-31', 'it is the new day\'s figure');
      assert.match(await page.textContent('#number'), /2026-12-31/);
      assert.ok(Math.abs(next.target - dailySpec('2026-12-31').target) < 1e-9, 'at the new day\'s pitch');
      await tap(page, next.target);
      await waitFor(page, s => s?.screen === 'result' && s.won, 'the new day prints', 15000);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('night-saltplate:streak')).run), 4, 'a fourth day');
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('night-saltplate:daily')).day), '2026-12-31', 'recorded under the new day');
      // An older day printed later (a clock set back, an old figure finished late) leaves the streak as it is.
      const four = await page.evaluate(() => localStorage.getItem('night-saltplate:streak'));
      await page.clock.setFixedTime(new Date('2026-12-30T12:00:00Z'));
      await page.tap('#next');
      await page.tap('#daily');
      const older = await waitFor(page, s => s?.mode === 'daily' && s.screen === 'play' && s.day === '2026-12-30', 'the older day opens');
      await tap(page, older.target);
      await waitFor(page, s => s?.screen === 'result' && s.won, 'the older day prints', 15000);
      assert.equal(await page.evaluate(() => localStorage.getItem('night-saltplate:streak')), four, 'the streak record is untouched');
      assert.match(await page.textContent('.instruction'), /4 days in a row\./, 'the card shows the stored streak');
      // A streak that could not be written is not announced.
      await page.clock.setFixedTime(new Date('2027-01-01T12:00:00Z'));
      await page.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (key === 'night-saltplate:streak') throw new Error('full'); return set.call(this, key, value); }; });
      await page.tap('#next');
      await page.tap('#daily');
      const newer = await waitFor(page, s => s?.mode === 'daily' && s.screen === 'play' && s.day === '2027-01-01', 'the next day opens');
      await tap(page, newer.target);
      await waitFor(page, s => s?.screen === 'result' && s.won, 'the next day prints', 15000);
      assert.equal(await page.evaluate(() => localStorage.getItem('night-saltplate:streak')), four, 'the write was refused');
      assert.match(await page.textContent('.instruction'), /4 days in a row\./, 'and the card says four, not five');
      // The dot on Daily follows the clock and other tabs without a tap in this one.
      const due = () => page.evaluate(() => document.getElementById('daily').classList.contains('due'));
      assert.equal(await due(), false, 'printed today: no dot');
      await page.clock.setFixedTime(new Date('2027-01-02T00:00:05Z'));
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      assert.equal(await due(), true, 'past midnight the dot is back when the page is looked at again');
      await page.clock.setFixedTime(new Date('2027-01-01T23:00:00Z'));
      await page.evaluate(() => window.dispatchEvent(new Event('storage')));
      assert.equal(await due(), false, 'and a write from another tab is read');
      // A day that is no day falls back to the clock's day instead of throwing later.
      await page.goto(withAgent(url) + '&date=2026-13-01');
      await page.tap('#daily');
      await waitFor(page, s => s?.mode === 'daily' && s.day === '2027-01-01', 'an invalid date opens the clock\'s day');
    });
    clean(a);
    await a.context.close();

    // ---- the instrument's second tone, and the salt's sound ----
    a = await open({}, { cleared: 18, sound: true });
    page = a.page;
    await step('the instrument holds a second tone (experiment)', async () => {
      await page.tap('#free');
      await waitFor(page, s => s?.mode === 'free', 'the instrument opens');
      assert.equal(await page.textContent('#hold'), '+ Tone');
      assert.equal(await page.getByRole('button', { name: 'Resalt', exact: true }).count(), 1, 'Resalt is called what it says');
      await tap(page, 2 / 7);
      const one = await waitFor(page, s => s?.active, 'the plate rings');
      await page.tap('#hold');
      const two = await waitFor(page, s => s?.held !== null, 'the tone is held');
      assert.ok(Math.abs(two.held - one.drive) < 0.001 && two.active && Math.abs(two.drive - one.drive) < 0.001, 'at the pitch that was sounding, and the plate rings on');
      assert.deepEqual([await page.textContent('#hold'), await page.locator('#hold').getAttribute('aria-pressed')], ['− Tone', 'true']);
      assert.ok(await page.locator('#drone-mark').isVisible(), 'the held tone is marked on the rail');
      assert.match(await page.textContent('.instruction'), /^Experiment · holding \d+ Hz/, 'the second tone is named an experiment');
      await tap(page, 0.62);
      await page.waitForTimeout(2500);
      await fits(page, 'the instrument with a second tone');
      await checkBounds(page, ['hold', 'resalt', 'home']);
      await screenshot(page, name, 'polish-second-tone');
      await page.tap('#hold');
      const back = await waitFor(page, s => s?.held === null, 'the tone is let go');
      assert.ok(back.active && back.mode === 'free');
      assert.ok(!(await page.locator('#drone-mark').isVisible()));
    });
    await step('the salt is heard while it moves, the voice follows the meter, and Sound off silences both', async () => {
      await page.tap('#home');
      await page.tap('#number');
      await page.locator('#plate-list button').nth(1).tap();
      await waitFor(page, s => s?.level === 2 && s.screen === 'play', 'plate 2');
      await tap(page, LEVELS[1].target);
      let loud = 0, moved = 0;
      for (let i = 0; i < 12; i++) { const v = await page.evaluate(() => window.saltplateSound()); loud = Math.max(loud, v.hiss ?? 0); moved = Math.max(moved, v.motion); await page.waitForTimeout(50); }
      assert.ok(moved > 0.001, 'the grains are moving: ' + moved);
      assert.ok(loud > 0.003, 'and the hiss is up: ' + loud);
      await waitFor(page, s => s?.won, 'plate 2 prints', 9000);
      const end = await page.evaluate(() => window.saltplateSound());
      assert.ok(end.sing > 0.5, 'the voice opened as the figure formed: ' + end.sing);
      await page.waitForTimeout(600);
      assert.ok((await page.evaluate(() => window.saltplateSound())).hiss < 0.002, 'the hiss dies with the print');
      await page.tap('#replay');
      await page.tap('#pause'); await page.tap('#sound'); await page.tap('#resume');
      await tap(page, 0.6);
      await page.waitForTimeout(400);
      const off = await page.evaluate(() => window.saltplateSound());
      assert.ok(off.motion > 0.0005 && off.hiss < 0.0005, 'Sound off: salt moves, no hiss: ' + JSON.stringify(off));
    });
    clean(a);
    await a.context.close();

    // ---- new pitches (the setting) ----
    a = await open({}, { cleared: 18, query: '?labNoAutoPause=1' });
    page = a.page;
    await step('New pitches: a plate of the second set is turned, the old pitch prints nothing, the new one prints', async () => {
      await page.tap('#pause');
      assert.ok(!(await page.locator('#tuning').isVisible()), 'plate 1 (a square plate) has no such button');
      await page.tap('#to-plates');
      await page.locator('#plate-list button').nth(8).tap();
      await waitFor(page, s => s?.level === 9 && s.screen === 'play', 'plate 9');
      const known = await state(page);
      assert.equal(known.target, LEVELS[8].target, 'by default the plate is at the pitch it always had');
      await page.tap('#pause');
      assert.equal(await page.textContent('#tuning'), 'Pitches · as learned');
      await page.tap('#tuning');
      const turned = await waitFor(page, s => s?.screen === 'play' && s.level === 9 && s.target !== known.target, 'the plate is set up again at a new pitch');
      assert.equal(await page.evaluate(() => localStorage.getItem('night-saltplate:set:tuning')), 'new');
      await tap(page, LEVELS[8].target);
      await page.waitForTimeout(2600);
      const wrong = await state(page);
      assert.ok(!wrong.won && wrong.progress === 0, 'the pitch learned before prints nothing: ' + JSON.stringify(wrong));
      await tap(page, turned.target);
      await waitFor(page, s => s?.won && s.screen === 'result', 'the new pitch prints', 9000);
      await page.tap('#pause');
      assert.equal(await page.textContent('#tuning'), 'Pitches · new each time');
      const card = await page.locator('#paused .card').boundingBox();
      assert.ok(card.y >= 0 && card.y + card.height <= page.viewportSize().height, 'the pause card is on the screen');
      await screenshot(page, name, 'polish-pause-tuning');
      { // and in Turkish at 360 x 640, with no button's words spilling
        const view = page.viewportSize();
        await page.setViewportSize({ width: 360, height: 640 });
        await page.tap('#lang');
        const small = await page.locator('#paused .card').boundingBox();
        assert.ok(small.y >= 0 && small.y + small.height <= 640, 'the pause card with the Pitches button fits 360 x 640 in Turkish: ' + JSON.stringify(small));
        const spill = await page.locator('#paused button').evaluateAll(buttons => buttons.filter(b => b.offsetParent && b.scrollWidth > b.clientWidth + 1).map(b => b.textContent));
        assert.deepEqual(spill, [], 'no words spill on the pause card');
        await page.tap('#lang');
        await page.evaluate(() => localStorage.removeItem('kit:lang'));
        await page.setViewportSize(view);
      }
      await page.tap('#tuning');
      assert.equal(await page.evaluate(() => localStorage.getItem('night-saltplate:set:tuning')), 'known');
      await page.tap('#resume');
      await waitForRuns(a.lab, 'night-saltplate', 1);
      const starts = runRecords(a.lab, 'night-saltplate').filter(r => r.data.outcome === 'won').map(r => r.data.start?.tuning);
      assert.deepEqual(starts, ['new'], 'the printed run says it was played on new pitches');
    });
    clean(a);
    await a.context.close();

    // ---- reduced motion ----
    a = await open({ reducedMotion: 'reduce' }, { cleared: 1 });
    page = a.page;
    await step('reduced motion: no start of the plate, no stamp, the salt on the plate at once', async () => {
      await tap(page, LEVELS[1].target);
      await waitFor(page, s => s?.progress > 0 || s?.won, 'the figure locks', 9000);
      assert.ok(!(await page.locator('#plate').evaluate(el => el.classList.contains('snap'))), 'the plate does not start');
      assert.deepEqual(await page.evaluate(() => window.saltplateMotion()), { calm: true, fall: 1 }, 'the salt never fell: it was on the plate at once');
      await waitFor(page, s => s?.screen === 'result', 'plate 2 prints', 9000);
      assert.equal(await page.locator('#result .seal').evaluate(el => getComputedStyle(el).animationName), 'none', 'the seal is not stamped');
    });
    clean(a);
    await a.context.close();
    a = await open({}, { cleared: 1 });
    page = a.page;
    await step('with motion: the plate starts when the figure locks, and the seal is stamped', async () => {
      await tap(page, LEVELS[1].target);
      await waitFor(page, s => s?.progress > 0 || s?.won, 'the figure locks', 9000);
      assert.ok(await page.locator('#plate').evaluate(el => el.classList.contains('snap')), 'the plate starts');
      assert.ok((await page.evaluate(() => window.saltplateMotion())).fall < 1, 'the salt fell onto the plate');
      await waitFor(page, s => s?.screen === 'result', 'plate 2 prints', 9000);
      assert.equal(await page.locator('#result .seal').evaluate(el => getComputedStyle(el).animationName), 'seal-stamp');
    });
    clean(a);
    await a.context.close();
    console.log(`ok   saltplate ${name}: polish (keys in a field, meter, gallery, print run, daily day and streak, second tone, salt's sound, reduced motion)`);
  } finally {
    await browser.close();
  }
}

// Records, on a clock the check moves by hand (Playwright's, which also drives the page's frames): the last tick of a run,
// a run or a daily finished in another tab, a refused write, and days that are not today. No waiting on real time, so a
// 90 s run takes as long as its frames take to work.
async function records({ name, engine, device }) {
  const browser = await engine.launch({ headless: true, timeout: 30000 });
  const RUN = 'night-saltplate:run', STREAK = 'night-saltplate:streak';
  try {
    const open = async (time, storage = {}, query = '') => {
      const context = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
      const audit = [];
      const tab = async (more = query) => {
        const page = await context.newPage();
        page.setDefaultTimeout(6000);
        audit.push(await attachAudit(context, page));
        await page.goto(withAgent(url + '?labNoAutoPause=1&hint=0' + more));
        await waitFor(page, s => s?.screen === 'play', 'the page opens on a plate');
        return page;
      };
      await context.clock.install({ time: new Date(time) });
      await context.addInitScript(items => { // once: a second tab finds what the first one wrote
        if (localStorage.getItem('night-saltplate:save')) return;
        for (const [key, value] of Object.entries(items)) localStorage.setItem(key, JSON.stringify(value));
      }, { 'night-saltplate:save': { v: 1, cleared: 18, look: 'blue', sound: false }, ...storage });
      const page = await tab();
      await context.clock.pauseAt(new Date(Date.parse(time) + 10000));
      const close = async () => {
        for (const { errors, unexpected } of audit) { assert.deepEqual(unexpected, [], 'no external requests'); assert.deepEqual(errors, [], 'no browser errors'); }
        await context.close();
      };
      return { context, page, tab, close, clock: context.clock, lab: { sent: audit[0].lab.sent, get all() { return audit.flatMap(a => a.lab.sent); } } };
    };
    const press = (page, id) => page.evaluate(id => document.getElementById(id).click(), id);
    const drive = (page, value) => page.evaluate(value => { const el = document.getElementById('tuner'); el.value = String(Math.round(value * 1000)); el.dispatchEvent(new Event('input')); }, value);
    const stored = (page, key) => page.evaluate(key => localStorage.getItem(key), key);
    const theRun = page => page.evaluate(() => window.saltplateRun());
    // Frames until the page says so; every tab of the context gets them.
    const until = async (clock, page, test, what, ms = 20000, each = 160) => {
      for (let spent = 0; spent <= ms; spent += each) { if (await page.evaluate(test)) return; await clock.runFor(each); }
      assert.fail(what + ': ' + JSON.stringify(await state(page)));
    };
    const beginRun = async page => { await press(page, 'number'); await press(page, 'to-run'); assert.equal((await state(page)).mode, 'run'); };
    const toTick = async (clock, page, n) => {
      for (let at = (await theRun(page)).ticks, last = -1, stuck = 0; at < n; at = (await theRun(page)).ticks) {
        stuck = at === last ? stuck + 1 : 0;
        assert.ok(stuck < 10, `the run goes on to tick ${n}, it stopped at ${at}`);
        last = at;
        await clock.runFor(n - at > 80 ? (n - at - 60) * 16 : 16);
      }
    };
    const printDaily = async (clock, page) => {
      await drive(page, (await state(page)).target);
      await until(clock, page, () => window.saltplateState().won && window.saltplateState().screen === 'result', 'the daily prints');
    };

    let a = await open('2026-12-30T12:00:00Z', {}, '&runSeed=1');
    await step('nothing in the URL fixes a run\'s figures: ?runSeed=1 is not read', async () => {
      const { page } = a, seeds = [];
      for (let i = 0; i < 2; i++) { await beginRun(page); seeds.push((await theRun(page)).seed); await press(page, 'home'); }
      assert.ok(seeds[0] !== seeds[1] && !seeds.includes(1), 'each run has figures of its own: ' + seeds);
    });
    await step('a print on the tick the clock reaches zero ends the run there, saved', async () => {
      const { page, clock } = a;
      await asRunFive(page, () => beginRun(page));
      await drive(page, 0);
      await toTick(clock, page, 5322); // from here the first figure of run 5 takes 78 ticks to print (found with the sim)
      assert.equal((await theRun(page)).ticks, 5322);
      await drive(page, (await theRun(page)).target);
      await toTick(clock, page, 5399);
      const last = await theRun(page);
      assert.deepEqual([last.ticks, last.prints, last.over, await stored(page, RUN)], [5399, 0, false, null], 'one tick to go: nothing printed, nothing saved');
      await toTick(clock, page, 5400);
      const end = await theRun(page);
      assert.deepEqual([end.ticks, end.left, end.prints, end.over], [5400, 0, 1, true], 'the last tick prints and ends the run');
      assert.equal((await state(page)).screen, 'result', 'the card is up');
      assert.deepEqual(JSON.parse(await stored(page, RUN)), { v: 1, best: 1, runs: 1 }, 'the run is saved');
      assert.equal(await page.textContent('#result-label'), 'New best · 1');
      await clock.runFor(2000);
      assert.deepEqual([(await theRun(page)).index, (await state(page)).screen], [0, 'result'], 'no further figure comes on');
    });
    await step('a run finished in another tab meanwhile is merged, not overwritten', async () => {
      const { page, clock, tab } = a;
      await asRunFive(page, () => press(page, 'next'));
      await drive(page, (await theRun(page)).target);
      await until(clock, page, () => window.saltplateRun().index === 1, 'the first figure prints');
      await drive(page, (await theRun(page)).target);
      await until(clock, page, () => window.saltplateRun().index === 2, 'the second figure prints');
      const other = await tab();
      await other.evaluate(key => localStorage.setItem(key, JSON.stringify({ v: 1, best: 6, runs: 11 })), RUN);
      await other.close();
      await drive(page, 0);
      await toTick(clock, page, 5400);
      assert.equal((await theRun(page)).prints, 2);
      assert.deepEqual(JSON.parse(await stored(page, RUN)), { v: 1, best: 6, runs: 12 }, 'the better count stays and this run is counted');
      assert.equal(await page.textContent('#result-label'), 'Best run · 6', 'two is not announced as a best');
    });
    await step('a best that could not be written is not announced', async () => {
      const { page, clock } = a;
      const had = JSON.stringify({ v: 1, best: 1, runs: 3 });
      await page.evaluate(([key, had]) => {
        localStorage.setItem(key, had);
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, value) { if (k === key) throw new Error('full'); return set.call(this, k, value); };
      }, [RUN, had]);
      await asRunFive(page, () => press(page, 'next'));
      for (const index of [1, 2]) {
        await drive(page, (await theRun(page)).target);
        await page.evaluate(index => { window.checkIndex = index; }, index);
        await until(clock, page, () => window.saltplateRun().index === window.checkIndex, 'figure ' + index + ' prints');
      }
      await drive(page, 0);
      await toTick(clock, page, 5400);
      assert.equal((await theRun(page)).prints, 2);
      assert.equal(await stored(page, RUN), had, 'the write was refused');
      assert.equal(await page.textContent('#result-label'), 'Best run · 1', 'the card shows the stored best');
    });
    await a.close();

    const five = { v: 1, last: '2026-12-30', run: 5, best: 5, days: 9 };
    a = await open('2026-12-30T23:58:00Z', { [STREAK]: five });
    await step('an older daily finished after a newer one leaves the streak as it is (two tabs)', async () => {
      const { page, clock, tab } = a;
      await press(page, 'daily');
      await drive(page, 0);
      await clock.runFor(500);
      await press(page, 'pause');
      await clock.fastForward(180000); // past 00:00 UTC
      const other = await tab();
      await press(other, 'daily');
      assert.equal((await state(other)).day, '2026-12-31');
      await printDaily(clock, other);
      const six = JSON.stringify({ v: 1, last: '2026-12-31', run: 6, best: 6, days: 10 });
      assert.equal(await stored(other, STREAK), six, 'the newer day makes it six');
      await press(page, 'resume');
      assert.equal((await state(page)).day, '2026-12-30', 'the first tab still has the day it started');
      await printDaily(clock, page);
      assert.equal(await stored(page, STREAK), six, 'and leaves the streak at six');
      assert.match(await page.textContent('.instruction'), /6 days in a row\./, 'the card shows the stored streak');
      await other.close();
    });
    await step('a daily reset after midnight is recorded under the day it started on', async () => {
      const { page, clock, lab } = a;
      await press(page, 'next');
      await press(page, 'daily');
      await drive(page, 0);
      await clock.runFor(500);
      await clock.fastForward(24 * 3600e3);
      const quits = () => lab.all.filter(r => r.game === 'night-saltplate' && r.kind === 'run' && r.data.outcome === 'quit' && r.data.start?.mode === 'daily');
      await press(page, 'pause');
      await press(page, 'restart');
      assert.equal((await state(page)).day, '2027-01-01', 'Reset opens the new day');
      for (let i = 0; i < 40 && !quits().length; i++) { await clock.runFor(500); await sleep(50); }
      assert.deepEqual(quits().map(r => [r.data.start.day, r.data.summary.day]), [['2026-12-31', '2026-12-31']], 'start and end name the same day');
    });
    await step('the dot on Daily comes back at midnight on a page left in view', async () => {
      const { page, clock } = a;
      const due = () => page.evaluate(() => document.getElementById('daily').classList.contains('due'));
      await printDaily(clock, page);
      await press(page, 'next');
      assert.equal(await due(), false, 'printed today: no dot');
      await clock.pauseAt(new Date('2027-01-01T23:59:50Z'));
      assert.equal(await due(), false, 'nor just before midnight');
      await clock.runFor(26000);
      assert.equal(await due(), true, 'and nothing was touched when it came back');
      assert.equal(await page.getByRole('button', { name: 'Daily · not printed yet', exact: true }).count(), 1, 'and the button says so');
    });
    await a.close();

    const six = { v: 1, last: '2026-12-31', run: 6, best: 6, days: 10 };
    for (const [what, date, day] of [['an older day', '2026-12-20', '2026-12-20'], ['a day far ahead', '2027-06-01', '2027-06-01'], ['a day that is no day', '2026-13-01', '2026-12-31']]) {
      a = await open('2026-12-31T12:00:00Z', { [STREAK]: six }, '&date=' + date);
      await step(`?date= with ${what} prints, and costs no streak`, async () => {
        const { page, clock } = a;
        await press(page, 'daily');
        assert.equal((await state(page)).day, day);
        await printDaily(clock, page);
        assert.equal(await stored(page, STREAK), JSON.stringify(six), 'the streak record is untouched');
        assert.equal(await page.textContent('#result-title'), `Printed in ${JSON.parse(await stored(page, 'night-saltplate:daily')).best.toFixed(1)} s.`, 'the card is up');
        await press(page, 'pause');
        await press(page, 'to-plates');
        assert.equal((await state(page)).screen, 'chooser', 'the gallery opens');
      });
      await a.close();
    }
    console.log(`ok   saltplate ${name}: records (last tick, other tabs, refused writes, days that are not today, the dot at midnight)`);
  } finally {
    await browser.close();
  }
}

// Round two, 2026-12-22: one named step per fix. Each step has a page of its own and all run, so one failure does not hide the next.
async function round2({ name, engine, device }) {
  const browser = await engine.launch({ headless: true, timeout: 30000 });
  const failures = [];
  const SAVE = 'night-saltplate:save', DAY = 'night-saltplate:daily';
  const press = (page, id) => page.evaluate(id => document.getElementById(id).click(), id);
  const drive = (page, value) => page.evaluate(value => { const el = document.getElementById('tuner'); el.value = String(Math.round(value * 1000)); el.dispatchEvent(new Event('input')); }, value);
  const stored = (page, key) => page.evaluate(key => localStorage.getItem(key), key);
  const pick = async (page, level) => { await press(page, 'number'); await page.evaluate(n => document.querySelectorAll('#plate-list button')[n - 1].click(), level); assert.equal((await state(page)).level, level); };
  // A page (or several tabs) of its own. With `time` the check moves the clock by hand.
  async function on(what, { time = null, cleared = 18, storage = {}, query = '', viewport }, action) {
    const context = await browser.newContext({ ...devices[device], serviceWorkers: 'block', ...(viewport ? { viewport } : {}) }), audit = [];
    try {
      const tab = async () => {
        const page = await context.newPage();
        page.setDefaultTimeout(6000);
        audit.push(await attachAudit(context, page));
        await page.goto(withAgent(url + '?labNoAutoPause=1&hint=0' + query));
        await waitFor(page, s => s?.screen === 'play', 'the page opens on a plate');
        return page;
      };
      if (time) await context.clock.install({ time: new Date(time) });
      await context.addInitScript(items => {
        window.checkBuzz = [];
        Object.defineProperty(navigator, 'vibrate', { configurable: true, value: ms => { window.checkBuzz.push(ms); return true; } });
        if (localStorage.getItem('night-saltplate:save')) return;
        for (const [key, value] of Object.entries(items)) localStorage.setItem(key, JSON.stringify(value));
      }, { [SAVE]: { v: 1, cleared, look: 'blue', sound: false }, ...storage });
      const page = await tab();
      if (time) await context.clock.pauseAt(new Date(Date.parse(time) + 10000));
      const until = async (page, test, what, ms = 20000) => {
        for (let spent = 0; spent <= ms; spent += 160) { if (await page.evaluate(test)) return; await context.clock.runFor(160); }
        assert.fail(what + ': ' + JSON.stringify(await state(page)));
      };
      const print = async page => { await drive(page, (await state(page)).target); await until(page, () => window.saltplateState().won && window.saltplateState().screen === 'result', 'the plate prints'); };
      await action({ page, tab, clock: context.clock, until, print, lab: audit[0].lab });
      for (const { errors, unexpected } of audit) { assert.deepEqual(unexpected, [], 'no external requests'); assert.deepEqual(errors, [], 'no browser errors'); }
      console.log(`ok   round two: ${what}`);
    } catch (error) { failures.push(`${what}: ${error.message}`); console.error(`FAIL round two: ${what}: ${error.message}`); } finally { await context.close(); }
  }
  const shot = (page, stage) => page.screenshot({ path: join(shots, `night-saltplate-${name}-round2-${stage}.png`), scale: 'css', timeout: 15000 });
  const noon = '2026-12-30T12:00:00Z';
  try {
    await on('the Salt gauge marks where the plate is lost, speaks its value, and has no mark when the salt stays', { time: noon, cleared: 16 }, async ({ page, until }) => {
      const gauge = () => page.evaluate(() => {
        const box = id => document.getElementById(id).getBoundingClientRect(), meter = box('salt-meter'), at = box('salt-at');
        return { mark: at.width ? (at.left + at.width / 2 - meter.left) / meter.width : null, bar: box('salt-bar').width / meter.width, said: document.getElementById('salt-meter').getAttribute('aria-valuenow'), salt: window.saltplateState().salt };
      });
      const first = await gauge();
      assert.ok(Math.abs(first.mark - LEVELS[16].threshold) < 0.01, 'the mark stands at 86%: ' + JSON.stringify(first));
      assert.equal(await page.getByRole('meter', { name: 'Salt', exact: true }).count(), 1, 'the gauge is a meter called Salt');
      assert.equal(first.said, '100');
      await press(page, 'pause'); await press(page, 'salt-stays');
      assert.equal((await gauge()).mark, null, 'Salt stays on: no mark, at once');
      await press(page, 'restart');
      assert.equal((await gauge()).mark, null, 'nor on a plate set up again');
      await press(page, 'pause'); await press(page, 'salt-stays'); await press(page, 'resume');
      assert.ok((await gauge()).mark > 0.8, 'and it is back with Salt shakes off');
      await drive(page, 0.1);
      await until(page, () => window.saltplateState().salt < 0.95, 'the salt starts to leave');
      const part = await gauge();
      assert.equal(part.said, String(Math.round(part.salt * 100)), 'the spoken value follows');
      await until(page, () => window.saltplateState().failed, 'the plate is lost');
      const lost = await gauge();
      assert.ok(lost.bar < lost.mark && lost.bar > lost.mark - 0.02, 'the plate is lost as the bar passes the mark: ' + JSON.stringify(lost));
      await press(page, 'next');
      assert.equal((await gauge()).said, '100', 'fresh salt reads 100');
    });
    for (const [language, note, spoken, keysLine] of [['en', 'not on plate yet\nShift+arrow: centre', 'No finger on the plate yet. The first press of a Finger arrow button, or of Shift and an arrow key, puts it in the centre.', 'Shift + arrows'], ['tr', 'henüz konmadı\nShift+ok: ortaya', 'Levhada henüz parmak yok. Parmak ok düğmelerinden birine ya da Shift ile bir ok tuşuna ilk basış parmağı ortaya koyar.', 'Shift + oklar']]) {
      await on(`a finger plate says no finger is on it yet, and where the first press puts it (${language})`, { cleared: 17, query: '&lang=' + language, viewport: { width: 360, height: 740 } }, async ({ page }) => {
        const row = () => page.evaluate(() => { const row = document.getElementById('handle-tools'), note = document.getElementById('handle-note'); return { note: note.textContent, spoken: document.getElementById('position').textContent, height: row.getBoundingClientRect().height, spill: row.lastElementChild.previousElementSibling.getBoundingClientRect().right - document.querySelector('.readouts').getBoundingClientRect().right, plate: document.getElementById('plate').getBoundingClientRect().width, seen: note.getBoundingClientRect().height > 20 }; });
        for (const [width, height] of [[360, 740], [320, 568]]) for (const level of [18, 13]) {
          await page.setViewportSize({ width, height });
          await pick(page, level);
          await sleep(900);
          const empty = await row();
          assert.equal(empty.note, note); assert.equal(empty.spoken, spoken);
          assert.ok(empty.seen && empty.spill <= 0.5, `it is in sight and fits at ${width}: ` + JSON.stringify(empty));
          await fits(page, `plate ${level} with no finger at ${width}`);
          await shot(page, `finger-${level}-${width}-${language}`);
          await page.keyboard.press('Shift+ArrowRight');
          const placed = await row(), { handle } = await state(page);
          assert.ok(Math.abs(handle[0] - 0.52) < 1e-9 && handle[1] === 0.5, 'the first press puts it one step from the centre: ' + handle);
          assert.equal(placed.note, keysLine);
          assert.ok(Math.abs(placed.height - empty.height) < 0.5 && Math.abs(placed.plate - empty.plate) < 0.5, 'and nothing moves: ' + JSON.stringify([empty, placed]));
        }
        // What the words say: a plain arrow only tunes; Shift + arrow (above) or an arrow button places the finger.
        await pick(page, 13);
        await page.keyboard.press('ArrowRight');
        const tuned = await state(page);
        assert.ok(tuned.drive > 0 && tuned.handle === null, 'a plain arrow tunes and places no finger: ' + JSON.stringify(tuned));
        assert.equal((await row()).spoken, spoken);
        await page.evaluate(() => document.querySelector('#handle-tools button[data-key=ArrowRight]').click());
        assert.ok(Math.abs((await state(page)).handle[0] - 0.52) < 1e-9, 'an arrow button places it');
        await pick(page, 18);
        const at = await platePoint(page, [0.3, 0.4]);
        await page.mouse.move(at.x, at.y); await page.mouse.down();
        assert.equal((await row()).note, keysLine, 'a touch on the plate takes the words away as it lands');
        await page.mouse.up();
      });
    }
    for (const [cleared, daily, tile] of [[7, false, 8], [7, true, 8], [18, false, 1], [18, true, 1], [0, false, 1]]) {
      await on(`the plate list opens on plate ${tile} with ${cleared} printed${daily ? ', from the daily' : ''}`, { cleared }, async ({ page }) => {
        const focused = () => page.evaluate(() => [...document.querySelectorAll('#plate-list button')].indexOf(document.activeElement) + 1);
        if (daily) { await press(page, 'daily'); await press(page, 'pause'); await press(page, 'to-plates'); } else await press(page, 'number');
        assert.equal(await focused(), tile);
        if (cleared === 7 && !daily) { await page.keyboard.press('Escape'); await pick(page, 3); await press(page, 'number'); assert.equal(await focused(), 3, 'an earlier plate that is open has the focus'); }
      });
    }
    await on('an older daily finished late leaves the newer day\'s best and tries alone (two tabs)', { time: '2026-12-30T23:58:00Z' }, async ({ page, tab, clock, print }) => {
      await press(page, 'daily'); await drive(page, 0); await clock.runFor(500); await press(page, 'pause');
      await clock.fastForward(180000);
      const other = await tab();
      await press(other, 'daily'); await print(other);
      const newer = await stored(other, DAY);
      assert.equal(JSON.parse(newer).day, '2026-12-31');
      await press(page, 'resume'); await print(page);
      assert.equal((await state(page)).day, '2026-12-30');
      assert.equal(await stored(page, DAY), newer, 'the newer record is untouched');
      assert.equal(await page.textContent('#result-label'), 'Daily · 2026-12-30', 'the card names the day, and no best that is not stored');
    });
    await on('a stored day far ahead of the clock does not stop today\'s daily, and a refused write is not announced', { time: noon, storage: { [DAY]: { v: 1, day: '2027-06-01', best: 0.5, tries: 4 } } }, async ({ page, print }) => {
      await press(page, 'daily'); await print(page);
      const kept = JSON.parse(await stored(page, DAY));
      assert.deepEqual([kept.day, kept.tries, Object.keys(kept).join()], ['2026-12-30', 1, 'v,day,best,tries']);
      assert.equal(await page.textContent('#result-label'), `Your best today: ${kept.best.toFixed(1)} s.`);
      await page.evaluate(key => { localStorage.removeItem(key); const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, value) { if (k === key) throw new Error('full'); return set.call(this, k, value); }; }, DAY);
      await press(page, 'replay'); await print(page);
      assert.equal(await page.textContent('#result-label'), 'Daily · 2026-12-30');
    });
    await on('a print keeps the finish and the sound chosen in another tab', { time: noon, cleared: 1 }, async ({ page, tab, print }) => {
      const other = await tab();
      await press(other, 'look'); await press(other, 'sound');
      assert.equal(await stored(other, SAVE), JSON.stringify({ v: 1, cleared: 1, look: 'oxide', sound: true }));
      await print(page);
      assert.equal(await stored(page, SAVE), JSON.stringify({ v: 1, cleared: 2, look: 'oxide', sound: true }), 'the print adds only the plate');
      await press(other, 'look'); // blue again, in the other tab
      await press(page, 'sound'); await press(page, 'sound');
      assert.equal(await stored(page, SAVE), JSON.stringify({ v: 1, cleared: 2, look: 'blue', sound: false }), 'Sound writes only the sound');
    });
    await on('plate 1\'s copper mark is in words for a screen reader, without its pitch, and only there', { cleared: 7 }, async ({ page }) => {
      const said = () => page.evaluate(() => { const id = document.getElementById('tuner').getAttribute('aria-describedby'); return id && document.getElementById(id).textContent; });
      assert.equal(await said(), null, 'plate 8 has no mark');
      await pick(page, 1);
      const { target } = await state(page), hz = 110 + 330 * target;
      assert.equal(await said(), 'A copper mark on the rail stands between 220 and 330 Hz, nearer 330.');
      assert.ok(hz > 275 && hz < 330 && !(await said()).includes(String(Math.round(hz))), 'which is true of it and does not give the pitch');
      await press(page, 'daily'); assert.equal(await said(), null, 'nor the daily');
      await press(page, 'free'); assert.equal(await said(), null, 'nor the instrument');
    });
    await on('Phone buzz off stops every vibration, and on is the default', { time: noon, cleared: 1 }, async ({ page, print, lab, clock }) => {
      const prints = () => runRecords(lab, 'night-saltplate').filter(r => r.data.outcome === 'won');
      const buzzes = () => page.evaluate(() => window.checkBuzz.splice(0).length);
      assert.equal(await page.textContent('#haptics'), 'Phone buzz on');
      await print(page);
      assert.ok(await buzzes() > 1, 'by default a print is felt, as before');
      await press(page, 'pause'); await press(page, 'haptics');
      assert.deepEqual([await page.textContent('#haptics'), await stored(page, 'night-saltplate:set:haptics')], ['Phone buzz off', 'off']);
      await press(page, 'resume'); await press(page, 'replay'); await buzzes(); await print(page);
      assert.equal(await buzzes(), 0, 'off: nothing');
      for (let i = 0; i < 40 && prints().length < 2; i++) { await clock.runFor(500); await sleep(50); }
      assert.deepEqual(prints().map(r => r.data.start.haptics), ['on', 'off'], 'the runs say which');
    });
    for (const language of ['en', 'tr']) await on(`the pause card with every button fits (${language})`, { cleared: 17, query: '&lang=' + language }, async ({ page }) => {
      await press(page, 'pause');
      for (const [width, height] of [[360, 740], [360, 640], [320, 568], [740, 360]]) {
        await page.setViewportSize({ width, height });
        await sleep(150);
        const card = await page.locator('#paused .card').boundingBox();
        assert.ok(card.y >= 0 && card.y + card.height <= height + 0.5 && card.x >= 0 && card.x + card.width <= width + 0.5, `it is on a ${width} x ${height} screen: ` + JSON.stringify(card));
        for (const id of ['look', 'sound', 'restart', 'haptics', 'salt-stays', 'tuning']) { const box = await page.locator('#' + id).boundingBox(); assert.ok(box && box.height >= 43.99 && box.height < 45, id + ' shows, two lines at most: ' + JSON.stringify(box)); }
        assert.deepEqual(await page.locator('#paused button').evaluateAll(buttons => buttons.filter(b => b.offsetParent && (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1)).map(b => b.textContent)), [], 'no words spill');
        await shot(page, `pause-${width}x${height}-${language}`);
      }
      await press(page, 'resume'); await page.setViewportSize({ width: 360, height: 740 }); await pick(page, 17); await drive(page, 0.1); await sleep(6500);
      await shot(page, `salt-${language}`);
      await page.setViewportSize({ width: 320, height: 568 }); await sleep(150);
      await fits(page, 'plate 17 at 320');
    });
    await on('the stiff plate catches a drag on a slow page (five frames in six dropped) at each of the six phases, and still not a press', { time: noon, cleared: 14 }, async ({ page, clock }) => {
      assert.equal((await state(page)).level, 15);
      await page.evaluate(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = call => { let n = 6; const wait = at => { window.checkLeft = --n; return n ? raf(wait) : call(at); }; return raf(wait); }; });
      const pointer = type => page.evaluate(type => document.getElementById('tuner').dispatchEvent(new PointerEvent(type, { pointerId: 9, bubbles: true })), type);
      const { target } = await state(page);
      await clock.runFor(400);
      // One phase alone can catch by luck without the rule for slow pages: each phase is tried.
      const caught = { press: [], slide: [] };
      for (let phase = 0; phase < 6; phase++) {
        const reach = async () => { for (let n = 0; n < 12; n++) { if (await page.evaluate(() => window.checkLeft) === phase) return; await clock.runFor(16); } assert.fail('phase ' + phase + ' does not come'); };
        await drive(page, target - 0.09); await clock.runFor(1000); await reach(); // the second's rest lets any earlier step be forgotten
        await pointer('pointerdown'); await drive(page, target); await clock.runFor(400);
        caught.press.push((await state(page)).caught);
        await pointer('pointerup');
        await drive(page, 0); await clock.runFor(1000);
        await pointer('pointerdown'); await clock.runFor(400); await reach();
        for (let ms = 16; ms <= 400; ms += 16) { await drive(page, target * ms / 400); await clock.runFor(16); } // about 0.12 a frame of 96 ms
        await drive(page, target); await clock.runFor(400);
        caught.slide.push((await state(page)).caught);
        await pointer('pointerup');
      }
      assert.deepEqual(caught, { press: Array(6).fill(false), slide: Array(6).fill(true) }, 'a press 0.09 up the rail is a jump, a 0.4 s slide catches');
    });
    if (failures.length) throw new Error(`${failures.length} of the round two steps failed`);
    console.log(`ok   saltplate ${name}: round two`);
  } finally {
    await browser.close();
  }
}

try {
  for (const profile of profiles) {
    if (process.argv[2] && process.argv[2] !== profile.name) continue;
    try {
      // A third argument runs one part alone (run, recording, extras, tester, polish, records, round2), for work on that part.
      const only = process.argv[3];
      if (!only || only === 'run') await run(profile);
      if (!only || only === 'recording') await recording(profile);
      if (!only || only === 'extras') await extras(profile);
      if (!only || only === 'tester') await testerFeatures(profile);
      if (!only || only === 'polish') await polish(profile);
      if (!only || only === 'records') await records(profile);
      if (!only || only === 'round2') await round2(profile);
    } catch (error) {
      process.exitCode = 1;
      console.error(profile.name, error);
    }
  }
  // "Salt stays on" takes the time limit off a plate that loses its salt, and only there (2026-12-15 playtest).
  if (!process.argv[3] && (!process.argv[2] || process.argv[2] === 'chromium')) try {
    const shaky = LEVELS.findIndex(l => l.shake) + 1, salt = page => page.evaluate(() => ({ salt: saltplateState().salt, t: saltplateState().t }));
    for (const stays of [false, true]) await keyPlay(profiles.find(p => p.name === 'chromium').engine, withAgent(`${url}?labNoAutoPause=1`), async page => {
      await waitFor(page, s => s?.screen === 'play', 'plate ' + shaky); assert.equal((await state(page)).level, shaky);
      if (stays) { await page.click('#pause'); assert.equal(await page.textContent('#salt-stays'), 'Salt shakes off'); await page.click('#salt-stays'); assert.equal(await page.textContent('#salt-stays'), 'Salt stays on'); await page.click('#resume'); }
      await page.focus('#tuner'); await page.keyboard.press('ArrowRight');
      await page.waitForFunction(() => saltplateState().t > 9 || saltplateState().failed, null, { timeout: 40000 });
      const v = await salt(page); assert.ok(stays ? v.salt === 1 : v.salt < 1, `salt ${stays ? 'stays' : 'leaves'}: ${JSON.stringify(v)}`);
    }, { init: { content: `localStorage.getItem('night-saltplate:save') || localStorage.setItem('night-saltplate:save', '{"v":1,"cleared":${shaky - 1},"look":"blue","sound":false}')` } });
    console.log('ok   saltplate: the salt stays when asked');
  } catch (error) { process.exitCode = 1; console.error('salt stays', error); }
} finally {
  await new Promise(done => server.close(done));
}
