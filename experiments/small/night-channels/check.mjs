// Exercise the served page through its controls. The state hook is read-only.
import { answerLab, assertNotice, assertRun, assertOffSendsNothing, waitForRuns } from '../../kit/check/lab-record.mjs';
import { keyPlay, tabTo, keyShown } from '../../kit/check/keys.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import * as sim from './sim.js';
import { par, PARS } from './plan.js';
import { tables } from './words.js';
import { polish } from './check-polish.mjs';

const shots = process.env.SHOTS || '/private/tmp/night-r4-review/channels';
const experiments = resolve(import.meta.dirname, '../..');
const modules = process.env.PLAYWRIGHT || join(homedir(), 'code/human-framework/node_modules');
const require = createRequire(join(resolve(modules), 'check.cjs'));
const { webkit, chromium, devices } = require('playwright');
const profiles = [
  ['webkit', webkit, devices['iPhone 13']],
  ['chromium', chromium, devices['Pixel 7']],
];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const pagePath = '/small/night-channels/';
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/away') {
    res.writeHead(200, { 'content-type': 'text/html' }).end('<title>Another page</title>');
    return;
  }
  let file;
  if (pathname === '/notes/button.js') file = resolve(experiments, '../workers/feedback/public/notes/button.js');
  else if (pathname === pagePath) file = join(import.meta.dirname, 'index.html');
  else if (/^\/(small\/night-channels|kit)\/[\w-]+\.(js|css)$/.test(pathname)) file = join(experiments, pathname);
  try {
    if (!file) throw new Error('unserved path');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': mime[extname(file)], 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});

const view = page => page.evaluate(() => window.channelView());
async function step(name, action) {
  try { return await action(); }
  catch (error) { throw new Error(name + ': ' + error.message, { cause: error }); }
}
const levelGeometry = s => s.cells.map(c => [c.kind, c.dug, c.height]);
const waitForPlay = page => page.waitForFunction(() => window.channelView?.().screen === 'play', null, { polling: 100 });
async function wakeDisplay(page) {
  const viewport = page.viewportSize();
  await page.setViewportSize({ ...viewport, width: viewport.width + 1 });
  await delay(150);
  await page.setViewportSize(viewport);
}

async function soilCapture(page) {
  const { state } = await view(page);
  const soil = state.cells.flatMap((c, i) => c.kind === 'soil' && !c.dug ? [i] : []);
  const samples = await points(page, soil);
  const png = await page.screenshot({ timeout: 90000, scale: 'css' });
  // Check the captured composite. WebKit once preserved water and plants while
  // dropping the terrain layer, even though the simulation was correct.
  const { painted, uniform } = await page.evaluate(async ({ data, samples }) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const { data: pixels } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let uniform = true;
    for (let i = 0; uniform && i < pixels.length; i += 68) {
      uniform = pixels[i] === pixels[0] && pixels[i + 1] === pixels[1] && pixels[i + 2] === pixels[2];
    }
    const painted = samples.filter(({ x, y }) => {
      const i = (Math.floor(y) * canvas.width + Math.floor(x)) * 4;
      return pixels[i] > 80 && pixels[i] > pixels[i + 1] + 10 && pixels[i] > pixels[i + 2] + 20;
    }).length;
    return { painted, uniform };
  }, { data: png.toString('base64'), samples });
  return { png, soil: soil.length, painted, uniform };
}

async function stamp(page, name) {
  let capture = await soilCapture(page);
  // A completely blank WebKit capture needs a display wake. A blank terrain
  // under visible controls still fails the unchanged soil-pixel check.
  for (let attempt = 0; name.startsWith('webkit') && capture.uniform && attempt < 2; attempt++) {
    await wakeDisplay(page);
    capture = await soilCapture(page);
  }
  assert.ok(capture.soil >= 5 && capture.painted >= capture.soil * 0.8,
    name + ': visible soil in ' + capture.painted + '/' + capture.soil + ' dry cells');
  await writeFile(join(shots, name + '.png'), capture.png);
}

async function points(page, ids) {
  const { state: s, geometry: g } = await view(page);
  const box = await page.locator('#garden').boundingBox();
  return ids.map(i => ({
    x: box.x + g.x + ((i % s.cols) + 0.5) * g.size,
    y: box.y + g.y + (Math.floor(i / s.cols) + 0.5) * g.size,
  }));
}

// Chromium can receive trusted touch gestures through its input protocol.
// WebKit receives a paced native mouse drag through the same pointer handler.
async function press(page, session, point) {
  if (session) await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  else { await page.mouse.move(point.x, point.y); await page.mouse.down(); }
}
async function move(page, session, point) {
  if (session) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
  else await page.mouse.move(point.x, point.y);
}
async function release(page, session) {
  if (session) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  else await page.mouse.up();
}
async function draw(page, session, ids) {
  const [start, ...coords] = await points(page, ids);
  await press(page, session, start);
  let from = start;
  for (const to of coords) {
    for (let part = 1; part <= 4; part++) {
      const x = from.x + (to.x - from.x) * part / 4;
      const y = from.y + (to.y - from.y) * part / 4;
      await move(page, session, { x, y });
      await delay(10);
    }
    from = to;
  }
  await release(page, session);
}

function adjacent(s, i) {
  const x = i % s.cols, y = Math.floor(i / s.cols), list = [];
  if (y + 1 < s.rows) list.push(i + s.cols);
  if (x > 0) list.push(i - 1);
  if (x + 1 < s.cols) list.push(i + 1);
  if (y > 0) list.push(i - s.cols);
  return list;
}

// A player can see the beds, rocks, sand and trenches. Join the nearest missing
// bed with the fewest new cuts, preferring soil and short routes in a tie.
function routesToBeds(s, uphillPenalty = 0) {
  const connected = new Set([s.source]);
  const plans = [];
  while (s.beds.some(i => !connected.has(i))) {
    const costs = new Map([...connected].map(i => [i, 0]));
    const queue = [...connected];
    const parent = new Map();
    let target;
    while (queue.length) {
      queue.sort((a, b) => costs.get(b) - costs.get(a));
      const i = queue.pop();
      if (!connected.has(i) && s.beds.includes(i)) { target = i; break; }
      for (const n of adjacent(s, i)) {
        const cell = s.cells[n];
        if (cell.kind === 'rock') continue;
        const cut = !cell.dug && (cell.kind === 'sand' || cell.kind === 'soil');
        const uphill = n === i - s.cols;
        const cost = costs.get(i) + 1 + (cut ? 1000 : 0) + (cell.kind === 'sand' ? 30 : 0) +
          (uphill ? uphillPenalty : 0);
        if (cost < (costs.get(n) ?? Infinity)) {
          costs.set(n, cost);
          parent.set(n, i);
          if (!queue.includes(n)) queue.push(n);
        }
      }
    }
    assert.notEqual(target, undefined, 'every bed is reachable');
    const path = [target];
    while (parent.has(path.at(-1))) path.push(parent.get(path.at(-1)));
    path.forEach(i => connected.add(i));
    plans.push(path.reverse());
  }
  return plans;
}

async function checkRelease(page, initial) {
  const soil = initial.cells.flatMap((c, i) => c.kind === 'soil' && !c.dug ? [i] : []);
  assert.ok(soil.length >= 3);
  const positions = await points(page, soil.slice(0, 3));
  const remaining = await page.evaluate(coords => {
    const canvas = document.querySelector('#garden');
    const send = (type, id, i) => canvas.dispatchEvent(new PointerEvent(type, {
      pointerId: id, pointerType: 'touch', isPrimary: id === 11, bubbles: true,
      clientX: coords[i].x, clientY: coords[i].y, buttons: type === 'pointercancel' ? 0 : 1,
    }));
    send('pointerdown', 11, 0);
    const first = window.channelView().state.remaining;
    send('pointerdown', 22, 1);
    send('pointermove', 22, 2);
    const secondary = window.channelView().state.remaining;
    send('pointercancel', 11, 0);
    send('pointermove', 11, 1);
    send('pointerup', 22, 2);
    return [first, secondary, window.channelView().state.remaining];
  }, positions);
  assert.deepEqual(remaining, Array(3).fill(initial.budget - 1), 'secondary and cancelled pointers leave soil alone');
}

async function checkRotation(page, session, profile, name, initial) {
  const { width, height } = profile.viewport;
  const [spring] = await points(page, [initial.source]);
  const terrainPaints = await page.evaluate(() => window.terrainPaints);
  await press(page, session, spring);
  await page.setViewportSize({ width: height, height: width });
  await page.waitForFunction(previous => window.terrainPaints > previous, terrainPaints);
  const [bank] = await points(page, [29]);
  await move(page, session, bank);
  await release(page, session);
  assert.equal((await view(page)).state.remaining, initial.budget, 'rotation ends the old stroke without a cut');
  const [cuts, bloom] = await page.locator('.reading > div').all();
  const [cutBox, bloomBox, retryBox] = await Promise.all([
    cuts.boundingBox(), bloom.boundingBox(), page.locator('#retry').boundingBox(),
  ]);
  const landscapeGap = Math.min(bloomBox.x - cutBox.x - cutBox.width, retryBox.x - bloomBox.x - bloomBox.width);
  assert.ok(landscapeGap >= 0, 'landscape stats fit without overlap or covering the retry button');
  await stamp(page, name + '-06-landscape');
  await page.touchscreen.tap(bank.x, bank.y);
  assert.equal((await view(page)).state.remaining, initial.budget - 1, 'a new landscape touch cuts the chosen bank');
  await page.setViewportSize(profile.viewport);
  await page.reload();
  await waitForPlay(page);
  const reloaded = await view(page);
  assert.equal(reloaded.level, 2, 'reload opens the highest unlocked garden');
  assert.deepEqual(levelGeometry(reloaded.state), levelGeometry(initial), 'reload starts that garden fresh');
  return +landscapeGap.toFixed(2);
}

// At 320 x 568 nothing scrolls: the footer ends inside the screen and no card needs scrolling, in both
// languages, on a won garden and with the thirty-garden list open.
async function checkFit(page) {
  await page.setViewportSize({ width: 320, height: 568 });
  await delay(200);
  const measure = () => page.evaluate(() => {
    const card = document.querySelector('.screen.on .card');
    return { footer: Math.round(document.querySelector('footer').getBoundingClientRect().bottom), height: innerHeight,
      doc: document.documentElement.scrollHeight, card: card ? card.scrollHeight - card.clientHeight : 0 };
  });
  const out = {};
  for (const lang of ['en', 'tr']) {
    const won = await measure();
    assert.ok(won.footer <= won.height && won.doc <= won.height, lang + ': the won garden fits 320 x 568 ' + JSON.stringify(won));
    await page.tap('#next');
    const list = await measure();
    assert.ok(list.card <= 0, lang + ': the garden list fits without scrolling ' + JSON.stringify(list));
    await page.tap('#return');
    out[lang] = { footer: won.footer, list: list.card };
    if (lang === 'en') {
      await page.evaluate(() => document.querySelector('#lang').click());
      assert.equal(await page.locator('#folio').innerText().then(t => t.toLowerCase()), 'bahçe 30 / 30');
      assert.equal(await page.locator('#gardenName').innerText(), tables.tr.t30);
    }
  }
  await page.evaluate(() => document.querySelector('#lang').click());
  assert.equal(await page.locator('#gardenName').innerText(), tables.en.t30);
  return out;
}

// Opened from the small-games home (?from=small), the pause and list cards carry the kit's way back and still fit 320 x 568.
// Opened any other way they carry nothing.
async function checkHome(context, url) {
  const out = {};
  for (const from of ['', 'small']) {
    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(url + '?hint=0' + (from ? '&from=small' : ''));
    await page.waitForFunction(() => window.channelView?.().screen === 'play');
    const look = () => page.evaluate(() => {
      const card = document.querySelector('.screen.on .card'), r = card.getBoundingClientRect();
      return { link: card.querySelector('.kit-home')?.getAttribute('href') ?? null, over: card.scrollHeight - card.clientHeight, bottom: Math.round(r.bottom), height: innerHeight };
    });
    await page.tap('#pause');
    const paused = await look();
    await page.tap('#gardens');
    await page.waitForFunction(() => window.channelView().screen === 'selection');
    const list = await look();
    for (const card of [paused, list]) {
      // Opened directly, the card links on to the all-games page (kit/home.js, 2026-11-30).
      assert.equal(card.link, from ? '/small/' : '/', (from || 'direct') + ': the way back to the small games, or on to the others ' + JSON.stringify(card));
      assert.ok(card.over <= 0 && card.bottom <= card.height, (from || 'direct') + ': the card fits 320 x 568 ' + JSON.stringify(card));
    }
    out[from || 'direct'] = { paused: paused.bottom, list: list.bottom };
    await page.close();
  }
  return out;
}

async function run(name, engine, profile, origin) {
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({ ...profile, timezoneId: 'America/Chicago' });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    await page.addInitScript(() => {
      // Page work per animation frame, for the frame budget below.
      const raf = window.requestAnimationFrame.bind(window);
      window.frameWork = [];
      window.requestAnimationFrame = cb => raf(t => { const a = performance.now(); cb(t); window.frameWork.push(performance.now() - a); });
      // The share sheet is not available headless; the page falls back to copying the line.
      try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch {}
      const fillRect = CanvasRenderingContext2D.prototype.fillRect;
      window.terrainPaints = 0;
      CanvasRenderingContext2D.prototype.fillRect = function (...args) {
        if (this.canvas.id === 'terrain') window.terrainPaints++;
        return fillRect.apply(this, args);
      };
    });
    const session = name === 'chromium' ? await context.newCDPSession(page) : null;
    const errors = [], outside = [], telemetry = [], failed = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('response', r => { if (r.status() >= 400) failed.push([r.url(), r.status()]); });
    await context.route('**/*', route => {
      const { origin: host, pathname } = new URL(route.request().url());
      if (host !== origin) { outside.push(host); return route.abort(); }
      if (route.request().method() !== 'GET') telemetry.push(pathname);
      return route.continue();
    });
    // The lab endpoint is answered here (registered after the catch-all, so it takes lab requests first).
    const lab = await answerLab(context, origin);
    // Fixed calendar date; browser timers, animation frames and physics run in real time.
    await page.clock.setFixedTime(new Date('2026-11-24T18:00:00Z'));
    if (name === 'webkit') {
      await wakeDisplay(page);
      await page.waitForFunction(() => true);
    }
    const url = origin + pagePath;
    const entered = performance.now();
    await page.goto(url);
    await page.bringToFront();
    try {
      await waitForPlay(page);
    } catch (error) {
      const startup = await page.evaluate(() => ({
        ready: document.readyState, visible: document.visibilityState, screen: window.channelView?.().screen
      }));
      throw new Error('Opening garden failed: ' + JSON.stringify({ startup, errors, failed }), { cause: error });
    }
    const first = await view(page);
    assert.equal(first.level, 1);
    assert.equal(first.unlocked, 1);
    assert.ok(first.geometry.size >= 32, 'board cells are at least 32 CSS px on this profile');
    assert.doesNotMatch(await page.locator('meta[name=viewport]').getAttribute('content'), /maximum-scale|user-scalable/, 'menus zoom (kit/zoom.js playZoom)');
    await page.waitForFunction(() => window.channelView().state.ticks >= 45);
    await stamp(page, name + '-01-spring');
    const terrainPaints = await page.evaluate(() => window.terrainPaints);
    assert.ok(terrainPaints > 0, 'the visible terrain has been painted');
    // The first garden presents a spring and a single seedbed on the same line.
    const bed = first.state.beds[0], spring = first.state.source;
    assert.equal(spring % first.state.cols, bed % first.state.cols);
    await draw(page, session, [spring, bed]);
    await page.waitForFunction(() => {
      const { cells, beds } = window.channelView().state;
      return cells[beds[0]].growth >= 0.5 && cells[beds[0]].growth < 1;
    });
    assert.equal(await page.evaluate(() => window.terrainPaints), terrainPaints,
      'ticking and digging do not repaint the terrain');
    await stamp(page, name + '-02-sprout');
    const growingPaints = await page.evaluate(() => window.terrainPaints);
    await page.waitForFunction(() => window.channelView().screen === 'won', null, { timeout: 55000 });
    const firstSeconds = (performance.now() - entered) / 1000;
    assert.ok(firstSeconds < 60, 'the opening stroke brings a flower in under a minute');
    const finished = await view(page);
    assert.equal(finished.state.budget - finished.state.remaining, 3, 'one swipe cut all three dry cells');
    assert.equal(finished.state.cells[bed].growth, 1);
    assert.equal(finished.unlocked, 2);
    assert.deepEqual(finished.geometry, first.geometry, 'the board stays still when Next garden appears');
    assert.equal(await page.evaluate(() => window.terrainPaints), growingPaints,
      'blooming does not repaint the terrain');
    await stamp(page, name + '-03-flower');
    const finishedPaints = await page.evaluate(() => window.terrainPaints);

    await page.tap('#next');
    const second = await view(page);
    assert.equal(second.level, 2);
    assert.ok(await page.evaluate(previous => window.terrainPaints > previous, finishedPaints),
      'advancing repaints the new terrain');
    await checkRelease(page, second.state);
    await page.tap('#retry');
    assert.deepEqual(levelGeometry((await view(page)).state), levelGeometry(second.state), 'retry restores the original cuts and heights');
    assert.equal((await view(page)).state.remaining, second.state.budget);
    const rock = second.state.cells.findIndex(c => c.kind === 'rock');
    assert.ok(rock >= 0);
    const [r] = await points(page, [rock]);
    await page.touchscreen.tap(r.x, r.y);
    assert.equal((await view(page)).state.remaining, second.state.budget, 'touching rock costs no cuts');
    await page.tap('#pause');
    const paused = await view(page);
    assert.equal(paused.screen, 'paused');
    await delay(350);
    assert.equal((await view(page)).state.ticks, paused.state.ticks);
    const toggle = page.locator('#sound');
    const soundBefore = await toggle.getAttribute('aria-pressed');
    await toggle.tap();
    assert.notEqual(await toggle.getAttribute('aria-pressed'), soundBefore);
    await page.tap('#resume');
    await page.waitForFunction(ticks => window.channelView().state.ticks > ticks, paused.state.ticks);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    assert.equal((await view(page)).screen, 'paused');
    await page.tap('#gardens');
    assert.equal((await view(page)).screen, 'selection');
    assert.equal(await page.locator('#levels button').count(), sim.GARDENS, 'all thirty gardens have entries');
    assert.equal(await page.locator('#levels button:enabled').count(), 2, 'only the first two gardens are unlocked');
    await page.tap('#return');
    const bank = second.state.cells.flatMap((c, i) => c.kind === 'soil' && !c.dug ? [i] : []);
    const taps = await points(page, bank.slice(-second.state.budget - 1));
    for (const point of taps) await page.touchscreen.tap(point.x, point.y);
    const exhausted = (await view(page)).state;
    assert.equal(exhausted.remaining, 0);
    assert.equal(exhausted.cells.filter(c => c.dug).length, second.state.cells.filter(c => c.dug).length + second.state.budget);
    assert.equal(exhausted.won, false, 'disconnected cuts exhaust the budget without flowers');
    assert.match(await page.locator('#result').innerText(), /Isolated bed/);
    await page.tap('#retry');
    assert.deepEqual(levelGeometry((await view(page)).state), levelGeometry(second.state));
    const landscapeGap = await checkRotation(page, session, profile, name, second.state);
    await page.goto(origin + '/away');
    await page.goBack();
    await page.waitForFunction(() => !!window.channelView, null, { polling: 100 });
    if ((await view(page)).screen === 'paused') await page.tap('#resume');
    await waitForPlay(page);
    assert.equal((await view(page)).level, 2, 'returning from a different page opens the garden');

    const campaign = [{ cuts: 3, ticks: finished.state.ticks, beds: 1 }];
    let lastWork = null;
    for (let level = 2; level <= sim.GARDENS; level++) {
      assert.equal((await view(page)).level, level);
      if (level === sim.GARDENS) {
        // The frame budget is measured on the wettest garden (two springs, five beds) at 390 x 844.
        await page.setViewportSize({ width: 390, height: 844 });
        await page.evaluate(() => { window.frameWork = []; });
      }
      // Gardens 2-10 use this check's own planner, as before; 11-30 draw the par route, which the rules confirm.
      const paths = level <= 10 ? routesToBeds((await view(page)).state, 2000) : par(sim, level).drags;
      for (const path of paths) await draw(page, session, path);
      await page.waitForFunction(() => window.channelView().screen === 'won', null, { timeout: 55000 });
      const { state, par: shown } = await view(page);
      campaign.push({ cuts: state.budget - state.remaining, ticks: state.ticks, beds: state.beds.length });
      if (level > 10) assert.equal(state.budget - state.remaining, shown, 'garden ' + level + ' flowers at par');
      if (level === 11) await stamp(page, name + '-08-garden-11');
      if (level < sim.GARDENS) await page.tap('#next');
    }
    lastWork = await page.evaluate(() => {
      const w = [...window.frameWork].sort((a, b) => a - b);
      return { n: w.length, p95: w[Math.floor(w.length * .95)], max: w.at(-1) };
    });
    assert.ok(lastWork.n > 30 && lastWork.p95 < 8, 'page work per frame p95 under 8 ms: ' + JSON.stringify(lastWork));
    assert.match(await page.locator('#result').innerText(), /par/, 'the win shows cuts against par');
    await stamp(page, name + '-07-last-garden');
    const fit = await checkFit(page);
    fit.home = await checkHome(context, url);
    await page.setViewportSize(profile.viewport);
    await page.tap('#next');
    assert.equal(await page.locator('#levels .completed').count(), sim.GARDENS, 'all thirty gardens show their blooms as complete');
    const atPar = campaign.filter((g, k) => g.cuts <= PARS[k]).length;
    assert.ok(atPar >= 21, 'garden 1 and gardens 11-30 were played at par');
    assert.equal(await page.locator('#levels .par').count(), atPar, 'gardens played at par carry the par mark');

    await page.goto(url + '?look=clay');
    await waitForPlay(page);
    assert.equal((await view(page)).unlocked, sim.GARDENS, 'reloading keeps campaign progress');
    assert.equal(await page.locator('html').getAttribute('data-look'), 'clay');
    await page.tap('#daily');
    let daily = await view(page);
    assert.equal(daily.day, '2026-11-24');
    await page.waitForFunction(() => window.channelView().par !== null);
    assert.equal((await view(page)).par, par(sim, 10, daily.day).cuts, 'the page finds the same daily par as the rules in Node');
    const dailyMap = levelGeometry(daily.state);
    const routes = routesToBeds(daily.state);
    await stamp(page, name + '-04-daily-clay');
    for (const ids of routes) await draw(page, session, ids);
    await page.waitForFunction(() => window.channelView().screen === 'won', null, { timeout: 60000 });
    daily = await view(page);
    const digs = daily.state.budget - daily.state.remaining;
    assert.equal(daily.best, digs, 'the saved daily best counts spent digs');
    await stamp(page, name + '-05-daily-flower');
    await page.locator('#share').waitFor({ state: 'visible', timeout: 5000 }); // a second after the win, Undo's place opens
    assert.equal(await page.locator('#share').isVisible(), true, 'a finished daily offers its result to share');
    await page.tap('#share');
    await page.waitForFunction(() => !!window.lastShare);
    const line = await page.evaluate(() => window.lastShare);
    assert.match(line, new RegExp('2026-11-24[\\s\\S]*' + digs + ' cuts · (par \\d+|\\d+ under par)'), 'the share line has the date, cuts and par');
    assert.ok(!line.includes('#') && line.split('\n').length === 3, 'the share line is three lines and shows no map');
    await page.reload();
    await page.waitForFunction(() => !!window.channelView);
    if (!(await view(page)).day) await page.tap('#daily');
    assert.deepEqual(levelGeometry((await view(page)).state), dailyMap, 'daily layout repeats after reload');
    assert.equal((await view(page)).best, digs, 'device keeps the daily best');
    // Replant a valid daily solution with one extra isolated cut. A worse result
    // must leave the existing best intact.
    const used = new Set(routes.flat());
    const extra = daily.state.cells.findIndex((c, i) => !used.has(i) && c.kind === 'soil' &&
      adjacent(daily.state, i).every(n => !used.has(n)));
    assert.ok(extra >= 0 && digs < daily.state.budget, 'fixture has a spare cut away from the water');
    await draw(page, session, [extra]);
    for (const ids of routes) await draw(page, session, ids);
    await page.waitForFunction(() => window.channelView().screen === 'won', null, { timeout: 60000 });
    const worse = await view(page);
    assert.equal(worse.state.budget - worse.state.remaining, digs + 1);
    assert.equal(worse.best, digs, 'best survives a worse replay');
    await page.reload();
    await waitForPlay(page);
    await page.tap('#daily');
    assert.equal((await view(page)).best, digs, 'reloading after the worse replay keeps the cheaper result');
    // Play recording: the notice is on the page before the first cut; the finished daily garden sends one run
    // record under 'night-channels'; with the switch off in the pause card a replay sends nothing.
    assert.equal(lab.sent.length, 0, 'no record was sent by the checks above (nothing sends from localhost unless allowed)');
    await page.evaluate(() => localStorage.setItem('hf-lab-send-localhost', '1'));
    await page.goto(url + '?labRunSource=agent');
    await waitForPlay(page);
    await assertNotice(page);
    await page.tap('#daily');
    for (const ids of routes) await draw(page, session, ids);
    await page.waitForFunction(() => window.channelView().screen === 'won', null, { timeout: 60000 });
    await waitForRuns(lab, 'night-channels', 1);
    const recorded = assertRun(lab, 'night-channels', { outcomes: ['won'], summaryKeys: ['garden', 'cuts', 'budget'] });
    assert.equal(recorded.data.summary.daily, true);
    assert.deepEqual(recorded.data.events.map(e => e.type), ['garden-complete', 'daily-finished']);
    // A garden past the first ten is recorded the same way.
    await page.tap('#next');
    await page.locator('#levels button').nth(11).tap();
    for (const ids of par(sim, 12).drags) await draw(page, session, ids);
    await page.waitForFunction(() => window.channelView().screen === 'won', null, { timeout: 60000 });
    await waitForRuns(lab, 'night-channels', 2);
    const twelve = assertRun(lab, 'night-channels', { outcomes: ['won'], count: 2, summaryKeys: ['garden', 'cuts', 'par'] });
    assert.equal(twelve.data.summary.garden, 12);
    await page.tap('#next'); await page.tap('#openList'); await page.tap('#pickDaily');
    await page.tap('#retry'); await page.tap('#pause');
    await assertOffSendsNothing(page, lab, 'night-channels', { play: async () => {
      await page.tap('#resume');
      for (const ids of routes) await draw(page, session, ids);
      await page.waitForFunction(() => window.channelView().screen === 'won', null, { timeout: 60000 });
    } });
    await page.clock.setFixedTime(new Date('2026-11-25T18:00:00Z'));
    await page.reload();
    await page.waitForFunction(() => !!window.channelView);
    if (!(await view(page)).day) await page.tap('#daily');
    const tomorrow = await view(page);
    assert.equal(tomorrow.day, '2026-11-25');
    assert.equal(tomorrow.best, null);
    assert.notDeepEqual(levelGeometry(tomorrow.state), dailyMap);
    // Saves from before gardens 11-30: a finished garden 10 opens garden 11; an unfinished one does not.
    for (const [save, expected] of [[{ unlocked: 10, completed: true, sound: true }, 11], [{ unlocked: 10, completed: false, sound: true }, 10]]) {
      await page.evaluate(v => { localStorage.setItem('night-channels:save', JSON.stringify(v)); localStorage.removeItem('night-channels:gardens'); }, save);
      await page.reload();
      await page.waitForFunction(() => !!window.channelView);
      const opened = await view(page);
      assert.equal(opened.level, expected, 'an old save with completed ' + save.completed + ' opens garden ' + expected);
      assert.equal(opened.unlocked, expected);
    }
    assert.equal(await page.locator('#notes-button').count(), 0);
    await page.evaluate(() => localStorage.setItem('notes.k', 'check'));
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#notes-button')?.href.includes('build='));
    assert.deepEqual(errors, [], 'browser errors');
    assert.deepEqual(failed, [], 'failed asset responses');
    assert.deepEqual(outside, [], 'outside requests');
    assert.deepEqual(telemetry, [], 'telemetry or outbound writes');
    console.log(JSON.stringify({ name, firstSeconds: +firstSeconds.toFixed(2), firstDigs: 3,
      dailyDigs: digs, replayDigs: digs + 1, dailyBeds: daily.state.beds.length, dailyBudget: daily.state.budget,
      cellPx: +first.geometry.size.toFixed(1), landscapeGap, campaign, frameWork: lastWork, fit,
      screenshots: 7, errors: errors.length, outside: outside.length }));
  } finally {
    await browser.close();
  }
}

const selected = process.argv[2];
if (selected && selected !== 'polish' && !profiles.some(([name]) => name === selected)) throw new Error('Expected webkit, chromium or polish');
await mkdir(shots, { recursive: true });
await new Promise(done => server.listen(0, '127.0.0.1', done));
try {
  for (const [name, engine, profile] of profiles) {
    if (selected && selected !== name) continue;
    try {
      await run(name, engine, profile, 'http://127.0.0.1:' + server.address().port);
    } catch (error) {
      process.exitCode = 1;
      console.error(name, error);
    }
  }
  // The 2026-12-22 polish round's own checks (check-polish.mjs), on Chromium. `node check.mjs polish` runs only these; `node check.mjs polish 3 4` only those parts.
  if (selected !== 'webkit') await polish(chromium, 'http://127.0.0.1:' + server.address().port, process.argv.slice(3).map(Number).filter(Boolean));
  // Keys only (kit/keys.js): Tab to the garden; Space puts the spade down at the spring, arrows dig, Space lifts it.
  if (selected !== 'webkit' && selected !== 'polish') try { await keyPlay(chromium, `http://127.0.0.1:${server.address().port}/small/night-channels/`, async page => {
    await tabTo(page, '#garden'); await keyShown(page, '#garden'); const r0 = await page.evaluate(() => channelView().state.remaining);
    const spade = () => page.evaluate(() => document.querySelector('#garden').getAttribute('aria-description').startsWith('Spade down.'));
    assert.equal(await spade(), false, 'the spade starts up');
    await page.keyboard.press(' '); await page.keyboard.press('ArrowDown'); assert.equal(await spade(), true, 'the description says the spade is down');
    // What the browser does when the window loses focus (blur on the garden, which stays the focused element), and a resize:
    // neither lifts the spade (2026-12-15 playtest: it lifted by itself with no cue).
    await page.evaluate(() => document.querySelector('#garden').dispatchEvent(new FocusEvent('blur')));
    await page.setViewportSize({ width: 1100, height: 760 }); await page.waitForTimeout(150);
    assert.equal(await spade(), true, 'a window blur and a resize leave the spade down'); const r1 = await page.evaluate(() => channelView().state.remaining);
    for (const k of ['ArrowDown', 'ArrowRight', 'ArrowDown']) await page.keyboard.press(k);
    await page.waitForFunction(r => channelView().state.remaining < r, r1);
    await page.keyboard.press(' '); assert.equal(await spade(), false, 'Space lifts it');
    assert.ok(await page.evaluate(() => channelView().state.remaining) < r0);
    await step('Replant with Enter', async () => {
      await tabTo(page, '#retry');
      await page.keyboard.press('Enter');
      await keyShown(page, '#garden');
      assert.equal((await view(page)).state.remaining, r0);
    });
    await page.goto(page.url() + '?keys=1&lang=en');
    await step('Click Replant with keyboard assist', async () => {
      await page.click('#retry');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'garden');
    });
    await step('Water reaches the first seedbed with the spade down', async () => {
      assert.match(await page.locator('#garden').getAttribute('aria-description'), /Water flows as you dig/);
      await page.keyboard.press(' ');
      for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown');
      await page.waitForFunction(() => {
        const { state } = channelView();
        return state.cells[state.beds[0]].moisture > 0;
      });
      assert.equal(await spade(), true, 'entering a seedbed keeps the spade down');
    });
  }); console.log('ok   night-channels by keys'); } catch (error) { process.exitCode = 1; console.error('keys', error); }
} finally {
  await new Promise(done => server.close(done));
}
