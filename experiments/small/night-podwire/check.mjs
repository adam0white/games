// Exercise the game through the board and its buttons. The view exposes observations only.
import { assertHomeLinks } from '../../kit/check/home-link.mjs';
import { answerLab, assertNotice, assertRun, assertOffSendsNothing, waitForRuns } from '../../kit/check/lab-record.mjs';
import { keyPlay, tabTo, keyShown } from '../../kit/check/keys.mjs';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const experiments = resolve(here, '../..');
const route = '/small/night-podwire/';
const progressKey = 'night-podwire:progress', bookKey = 'night-podwire:book', dayKey = 'night-podwire:daily';
const shots = process.env.SHOTS || '/private/tmp/night-r4-review/podwire';
const modules = process.env.PLAYWRIGHT || join(homedir(), 'code/human-framework/node_modules');
const require = createRequire(join(resolve(modules), 'check.cjs'));
const { webkit, chromium, devices } = require('playwright');
const browserRequire = createRequire(require.resolve('playwright/package.json'));
const { PNG } = browserRequire('playwright-core/lib/utilsBundle');
const profiles = { webkit: [webkit, devices['iPhone 13']], chromium: [chromium, devices['Pixel 7']] };

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  let file;
  if (pathname === '/notes/button.js') file = resolve(experiments, '../workers/feedback/public/notes/button.js');
  else if (pathname.startsWith(route) || pathname.startsWith('/kit/')) {
    file = join(experiments, pathname, pathname.endsWith('/') ? 'index.html' : '');
  }
  try {
    if (!file) throw new Error('Unknown path');
    const body = await readFile(file);
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end();
  }
});

const view = page => page.evaluate(() => window.podwireView());
async function step(name, action) {
  try { return await action(); }
  catch (error) { throw new Error(name + ': ' + error.message, { cause: error }); }
}

// Review 2026-12-07 F5: on Peony a press on the moving wire inside the peg's padding takes the wire; the peg itself still clamps.
{
  const { create, grab, pull, release, tick, at, BASE } = await import('./sim.js');
  const { pegAt } = await import('./art.js');
  const s = create(18, 18 * 417);
  grab(s, 186, BASE + at(s, 186)); pull(s, BASE + 50); release(s);
  for (let i = 0; i < 24; i++) tick(s);
  const y = BASE + at(s, 186);
  assert.ok(Math.abs(y - 304) < 24, 'the wire is inside the peg padding at this moment (' + y.toFixed(2) + ')');
  assert.equal(pegAt(s, 186, y), -1, 'a press on the drawn wire takes the wire');
  assert.equal(pegAt(s, 180, 304), 0, 'a press on the drawn peg clamps it');
}
// 2026-12-22. The beat ring reads the ringing wire, not the held shape: with a full pull held on a ringing plate X the
// ring still closes when the wire under the winding swings up (it used to stay full while the finger was down).
{
  const { create, grab, pull, release, tick, at, BASE, plates } = await import('./sim.js');
  const { beatOf, cuePose } = await import('./art.js');
  const level = plates.findIndex(p => p.idea === 'pump') + 1, s = create(level, level * 417);
  grab(s, 180, BASE + at(s, 180)); pull(s, BASE + 36); release(s);
  let low = 1, high = 0;
  for (let n = 0; n < 720; n++) {
    tick(s);
    if (n === 60) { assert.ok(grab(s, 180, BASE + at(s, 180))); pull(s, BASE + at(s, 180) + 36); }
    if (n > 60) { const b = beatOf(s); low = Math.min(low, b); high = Math.max(high, b); }
  }
  assert.ok(s.grip && s.grip.depth > 30, 'the pull is still held');
  assert.ok(low === 0 && high > .5, 'the beat ring opens and closes under a held pull (' + low.toFixed(2) + ' to ' + high.toFixed(2) + ')');
  // Quaking grass: the drawn finger's let-go is drawn just after the release (the loop used to wrap before it).
  const q = plates.findIndex(p => p.idea === 'moving') + 1, g = create(q, q * 417);
  let lifted = 0, pulled = 0;
  for (let n = 0; n < 240 * 6; n++) { tick(g); const pose = cuePose(g).pose; if (pose?.lifted > 0) lifted++; if (pose?.tug > 0) pulled++; }
  assert.ok(pulled > 100 && lifted > 100, 'the drawn finger on Quaking grass pulls and then lifts (' + pulled + ', ' + lifted + ' ticks)');
}
const boardRect = page => page.evaluate(() => document.querySelector('#board').getBoundingClientRect().toJSON());

async function wakeDisplay(page) {
  const viewport = page.viewportSize();
  await page.setViewportSize({ ...viewport, width: viewport.width + 1 });
  await delay(150);
  await page.setViewportSize(viewport);
}

async function shot(page, name) {
  // WebKit can return a blank compositor frame even after the board has drawn.
  // Validate the screenshot itself before keeping it as visual evidence.
  for (let attempt = 0; attempt < 3; attempt++) {
    const board = await boardRect(page);
    const bytes = await page.screenshot({ timeout: 90_000 });
    const image = PNG.sync.read(bytes);
    const scale = image.width / page.viewportSize().width;
    const sample = (x, y) => {
      const px = Math.floor((board.x + board.width * x) * scale);
      const py = Math.floor((board.y + board.height * y) * scale);
      return (py * image.width + px) * 4;
    };
    const paper = sample(.01, .01);
    let contrasting = 0;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const i = sample((x + .5) / 64, (y + .5) / 64);
        const distance = [0, 1, 2].reduce((sum, k) => sum + Math.abs(image.data[i + k] - image.data[paper + k]), 0);
        if (distance > 50) contrasting++;
      }
    }
    if (contrasting >= 50) {
      await writeFile(join(shots, name + '.png'), bytes);
      return;
    }
    // Reattach the display link after a blank frame, then restore the exact profile.
    await wakeDisplay(page);
    await delay(200);
  }
  throw new Error(name + ': captured board is blank');
}
const ready = page => page.waitForFunction(() => window.podwireView?.().screen === 'play', null, { polling: 100 });
// Every save this page writes: the shipped progress key and the two new ones.
const clearSaves = page => page.evaluate(keys => keys.forEach(k => localStorage.removeItem(k)), [progressKey, bookKey, dayKey]);

// A player who only copies the drawn finger: find the cue's target dot (the lowest blush-red pixels under the
// wire) on the canvas itself, grab the wire above it and pull down to it.
async function copyDrawnFinger(page) {
  const handle = await page.waitForFunction(() => {
    const board = document.querySelector('#board'), c = board.getContext('2d');
    const { width, height } = board, data = c.getImageData(0, 0, width, height).data;
    const sx = width / 360, sy = height / 380;
    let best = null;
    for (let wy = 262; wy < 372; wy += .5) for (let wx = 30; wx < 330; wx += .5) {
      const i = (Math.round(wy * sy) * width + Math.round(wx * sx)) * 4;
      if (Math.abs(data[i] - 0xb6) < 26 && Math.abs(data[i + 1] - 0x51) < 26 && Math.abs(data[i + 2] - 0x32) < 26) best = { x: wx, y: wy };
    }
    return best;
  }, null, { polling: 100, timeout: 30_000 });
  return handle.jsonValue();
}

function timingSummary(samples) {
  samples.sort((a, b) => a - b);
  return { frames: samples.length, p95: +samples[Math.floor((samples.length - 1) * .95)].toFixed(2),
    max: +samples.at(-1).toFixed(2), over16_7ms: samples.filter(ms => ms > 16.7).length };
}

async function wirePoint(page, x, y) {
  const board = await boardRect(page);
  assert.ok(board.width > 0 && board.height > 0, 'board is visible');
  return { x: board.x + board.width * x / 360, y: board.y + board.height * y / 380 };
}

// Chromium provides native multi-step touch input through its debugging protocol.
// In WebKit a native mouse drag exercises browser hit testing and pointer capture.
async function finger(page, engine) {
  const session = engine === 'chromium' ? await page.context().newCDPSession(page) : null;
  let position;
  async function touch(type, points) {
    await session.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  }
  return {
    async pull(x = 180, depth = 83) {
      const wire = (await view(page)).wire;
      const node = (x - 24) / 6;
      const left = Math.floor(node);
      const height = wire[left] + (wire[left + 1] - wire[left]) * (node - left);
      position = await wirePoint(page, x, 250 + height);
      const bottom = await wirePoint(page, x, 250 + depth);
      if (session) {
        await touch('touchStart', [position]);
        for (let i = 1; i <= 8; i++) {
          await touch('touchMove', [{ x: position.x, y: position.y + (bottom.y - position.y) * i / 8 }]);
        }
      } else {
        await page.mouse.move(position.x, position.y);
        await page.mouse.down();
        await page.mouse.move(bottom.x, bottom.y, { steps: 8 });
      }
      position = bottom;
      assert.ok(Number.isInteger((await view(page)).grip), 'the string is held before release');
    },
    async release() {
      if (session) await touch('touchEnd', []);
      else await page.mouse.up();
    },
    async cancel() {
      if (session) await touch('touchCancel', []);
      else {
        // WebKit exposes no native cancel command. Cancel the captured mouse pointer.
        await page.locator('#board').dispatchEvent('pointercancel', {
          pointerId: await page.evaluate(() => window.checkPointerId), pointerType: 'mouse',
          isPrimary: true, clientX: position.x, clientY: position.y
        });
        await page.mouse.up();
      }
    }
  };
}

async function run(name, base) {
  const [engine, profile] = profiles[name];
  const browser = await engine.launch();
  try {
    console.log(name, 'starting');
    const context = await browser.newContext(profile);
    const errors = [], unapproved = [], assets = new Set();
    // Block unexpected requests before transmission, then fail the check.
    await context.route('**/*', async handler => {
      const request = handler.request(), url = new URL(request.url());
      const path = url.pathname;
      const allowed = path === route || path === '/notes/button.js' ||
        ((path.startsWith(route) || path.startsWith('/kit/')) && /\.(?:css|js)$/.test(path));
      if (url.origin !== base || request.method() !== 'GET' || !allowed) {
        unapproved.push(request.method() + ' ' + url.href);
        return handler.abort();
      }
      assets.add(path);
      return handler.continue();
    });
    // The lab endpoint is answered here (registered after the catch-all, so it takes lab requests first).
    const lab = await answerLab(context, base);
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('response', response => { if (response.status() >= 400) errors.push(response.url() + ' ' + response.status()); });
    await page.addInitScript(() => {
      document.addEventListener('pointerdown', e => { window.checkPointerId = e.pointerId; }, true);
      const requestFrame = window.requestAnimationFrame.bind(window);
      let last;
      window.checkFrames = { work: [], intervals: [] };
      window.requestAnimationFrame = callback => {
        if (callback.name !== 'frame') return requestFrame(callback);
        return requestFrame(now => {
          const began = performance.now();
          callback(now);
          window.checkFrames.work.push(performance.now() - began);
          if (last !== undefined) window.checkFrames.intervals.push(now - last);
          last = now;
        });
      };
    });
    if (name === 'webkit') {
      // Wake the display link on this test host and restore the exact device viewport.
      await wakeDisplay(page);
    }
    const started = performance.now();
    await page.goto(base + route);
    if (name === 'webkit') await wakeDisplay(page);
    await ready(page);
    const hand = await finger(page, name);
    await page.waitForFunction(() => window.podwireView().cue);
    const start = await view(page);
    assert.deepEqual([start.level, start.opened, start.plucks], [1, 0, 0]);
    assert.doesNotMatch(await page.locator('meta[name=viewport]').getAttribute('content'), /maximum-scale|user-scalable/, 'menus zoom (kit/zoom.js playZoom)');
    await shot(page, name + '-01-opening');
    await hand.pull(180, 44);
    assert.equal((await view(page)).opened, 0, 'holding alone must not open a pod');
    await shot(page, name + '-02-held');
    await hand.release();
    await page.waitForFunction(() => window.podwireView().screen === 'won', null, { timeout: 60_000 });
    const seconds = (performance.now() - started) / 1000;
    const won = await view(page);
    assert.ok(seconds < 60, 'first win within sixty seconds of navigation');
    assert.equal(won.opened, won.total);
    assert.equal(won.plucks, 1);
    await shot(page, name + '-03-opened');
    console.log(name, 'first plate opened');
    const openingFrames = await page.evaluate(() => window.checkFrames);

    await page.tap('#next');
    await ready(page);
    assert.equal((await view(page)).level, 2, 'next starts the second level');
    await page.reload();
    await ready(page);
    assert.equal((await view(page)).level, 2, 'reload restores level two');
    await page.goto(base + route + '?look=blueprint');
    await ready(page);
    await shot(page, name + '-04-blueprint');

    // A shallow pluck in the left sleeve cannot reach the high pod on the right.
    await hand.pull(99, 12);
    await hand.release();
    assert.equal((await view(page)).plucks, 1);
    await step('Plate II reports the short wave', () => page.getByText('Wave fell short. Pull farther.').waitFor());
    await page.tap('#pause');
    const paused = await view(page);
    assert.equal(paused.screen, 'paused');
    await shot(page, name + '-06-paused');
    await delay(300);
    assert.equal((await view(page)).time, paused.time, 'pause freezes the wire');
    await page.tap('#sound');
    assert.equal((await view(page)).sound, !paused.sound, 'sound switch works');
    await page.tap('#resume');
    await page.waitForFunction(t => window.podwireView().time > t, paused.time);
    await page.evaluate(() => dispatchEvent(new Event('blur')));
    assert.equal((await view(page)).screen, 'paused', 'leaving the page pauses play');
    await page.tap('#retry');
    await ready(page);
    assert.deepEqual([(await view(page)).level, (await view(page)).plucks], [2, 0]);
    assert.equal(await page.locator('#feedback').textContent(), '', 'restart clears the short-wave message');
    await page.goto('about:blank');
    await page.goBack();
    await page.waitForFunction(() => window.podwireView?.().level === 2, null, { polling: 100 });
    if ((await view(page)).screen === 'paused') await page.tap('#resume');
    await ready(page);
    assert.equal((await view(page)).plucks, 0, 'returning to the game preserves the unlocked plate');
    await page.reload();
    await ready(page);
    assert.equal((await view(page)).sound, !paused.sound, 'sound preference survives reload');

    // A rotation changes the coordinate system of a held finger.
    const portrait = page.viewportSize();
    const portraitBoard = await boardRect(page);
    const landscape = devices[name === 'webkit' ? 'iPhone 13 landscape' : 'Pixel 7 landscape'].viewport;
    await hand.pull(99, 64);
    await page.setViewportSize(landscape);
    await page.waitForFunction(() => window.podwireView().grip === null, null, { polling: 100 });
    await hand.release();
    const landscapeBoard = await boardRect(page);
    assert.ok(landscapeBoard.height >= landscape.height - 24, 'landscape uses the screen height for the playable wire');
    assert.ok(landscapeBoard.y + landscapeBoard.height <= landscape.height, 'landscape board fits on screen');
    assert.deepEqual([(await view(page)).plucks, (await view(page)).opened], [0, 0],
      'rotating and lifting cannot release an accidental pluck');
    await shot(page, name + '-07-rotated');
    await hand.pull(99);
    await hand.release();
    await page.waitForFunction(() => window.podwireView().screen === 'won');
    assert.equal((await view(page)).plucks, 1, 'one deep pluck opens the remote pod');
    await shot(page, name + '-08-rotated-win');
    await page.setViewportSize(portrait);

    const campaign = [won.plucks, (await view(page)).plucks];
    for (let level = 3; level <= 6; level++) {
      await page.tap('#next');
      await ready(page);
      const plate = await view(page);
      assert.equal(plate.level, level);
      await shot(page, name + '-plate-' + level + '-start');
      if (level === 4) {
        await hand.pull(267, 86);
        await hand.release();
        await page.waitForFunction(() => window.podwireView().opened === 1);
        await shot(page, name + '-plate-4-partial');
        await page.reload();
        await ready(page);
        const replay = await view(page);
        assert.deepEqual([replay.level, replay.opened, replay.plucks], [4, 0, 0],
          'reload mid-plate restarts that attempt and keeps the unlocked plate');
      }
      // Pull each marked sleeve to y=368. Even if the wire has drifted across
      // the touch tolerance while the finger lands, this reaches full tension.
      for (const [low, high] of plate.zones) {
        await hand.pull((low + high) / 2, 118);
        await hand.release();
        const released = (await view(page)).time;
        await page.waitForFunction(t => {
          const state = window.podwireView();
          return state.screen === 'won' || state.time >= t + 1.5;
        }, released);
        if ((await view(page)).opened === plate.total) break;
        if (high !== plate.zones.at(-1)[1]) {
          // A host scheduling delay can otherwise move the struck wire away
          // between sampling its position and the browser delivering pointerdown.
          // Let the free wave decay before the next native grab.
          await page.waitForFunction(t => {
            const state = window.podwireView();
            return state.time >= t + 7.5 && state.wire.every(y => Math.abs(y) < 12);
          }, released, { timeout: 90_000 });
        }
      }
      assert.equal((await view(page)).opened, plate.total, 'plate ' + level + ' must open after its sleeves are plucked');
      await page.waitForFunction(() => window.podwireView().screen === 'won');
      const finished = await view(page);
      assert.equal(finished.opened, plate.total);
      campaign.push(finished.plucks);
      await shot(page, name + '-plate-' + level + '-end');
      console.log(name, 'plate', level, 'opened');
    }
    await shot(page, name + '-05-collection');
    const laterFrames = await page.evaluate(() => window.checkFrames);
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), progressKey);
    assert.equal(saved.complete, true, 'collecting every plate persists completion');
    assert.equal(saved.next, 6);
    // Changed on purpose: plates VII-XVIII follow plate VI, so Next goes on instead of back to plate I.
    await page.tap('#next');
    await ready(page);
    assert.equal((await view(page)).level, 7, 'next after plate VI opens plate VII');
    await page.reload();
    await ready(page);
    assert.equal((await view(page)).level, 7, 'the book of plates keeps plate VII after reload');

    // A save from before the eighteen plates (only the shipped key) loads and continues at plate VII.
    await page.evaluate(([key, book]) => { localStorage.setItem(key, JSON.stringify({ v: 1, next: 6, complete: true, sound: true })); localStorage.removeItem(book); }, [progressKey, bookKey]);
    await page.reload();
    await ready(page);
    assert.equal((await view(page)).level, 7, 'an old finished save continues at plate VII');
    assert.equal(await page.locator('#marks .done').count(), 6, 'an old finished save shows six plates done');
    // VII: a pull at the drawn grip sounds the second harmonic and opens the tuned pod.
    const seventh = await view(page);
    assert.equal(seventh.pods[0].type, 'tuned');
    await hand.pull(100, 118);
    await hand.release();
    await page.waitForFunction(() => window.podwireView().screen === 'won', null, { timeout: 20_000 });
    assert.match(await page.locator('#count').innerText(), /1 pluck · par 1/);
    await shot(page, name + '-plate-7-end');
    // XVII: a tap on the brass peg clamps the wire; a pull left of it leaves the right side still.
    await page.evaluate(book => localStorage.setItem(book, JSON.stringify({ v: 1, reached: 17, done: false, best: {} })), bookKey);
    await page.reload();
    await ready(page);
    assert.equal((await view(page)).level, 17);
    const peg = (await view(page)).frets[0];
    await page.tap('#board', { position: await page.evaluate(([x]) => { const r = document.querySelector('#board').getBoundingClientRect(); return { x: r.width * x / 360, y: r.height * 304 / 380 }; }, [peg.x]) });
    assert.equal((await view(page)).frets[0].on, true, 'a tap on the peg clamps the wire');
    await hand.pull(84, 118);
    await hand.release();
    assert.equal((await view(page)).plucks, 1, 'the pull beside the clamped fret plucks');
    let farSide = 0, nearSide = 0;
    for (let k = 0; k < 10; k++) {
      await delay(120);
      const wire = (await view(page)).wire;
      farSide = Math.max(farSide, ...wire.slice(28, 52).map(Math.abs));
      nearSide = Math.max(nearSide, ...wire.slice(1, 26).map(Math.abs));
    }
    assert.ok(nearSide > 10, 'the near side rings (' + nearSide + ')');
    assert.ok(farSide < 1, 'the wire beyond the clamped fret stays still (' + farSide + ')');
    await shot(page, name + '-plate-17-fret');
    // The language switch on the pause card turns the plate heading Turkish and back.
    await page.tap('#pause');
    await page.tap('#lang');
    assert.match(await page.locator('#number').innerText(), /Levha XVII \/ XVIII/i);
    assert.equal((await view(page)).lang, 'tr');
    await shot(page, name + '-09-paused-tr');
    await page.tap('#lang');
    assert.match(await page.locator('#number').innerText(), /Plate XVII of XVIII/i);
    await page.tap('#resume');

    // A long plant name stays on one line, so the board keeps its height (the coordinator's rule, 2026-11-24).
    const layout = () => page.evaluate(() => {
      const h = document.querySelector('#species'), lh = parseFloat(getComputedStyle(h).lineHeight) || parseFloat(getComputedStyle(h).fontSize) * 1.05;
      return { lines: Math.round(h.getBoundingClientRect().height / lh), fits: h.scrollWidth <= h.clientWidth + 1, font: parseFloat(getComputedStyle(h).fontSize),
        board: document.querySelector('#board').getBoundingClientRect().height, share: document.querySelector('#board').getBoundingClientRect().height / innerHeight };
    });
    const shortName = await layout();
    for (const [level, lang] of [[10, 'en'], [7, 'en'], [12, 'tr'], [10, 'tr']]) {
      await page.evaluate(([book, level]) => localStorage.setItem(book, JSON.stringify({ v: 1, reached: level, done: false, best: {} })), [bookKey, level]);
      await page.goto(page.url().replace(/[?].*$/, '') + (lang === 'tr' ? '?lang=tr' : '?lang=en'));
      await ready(page);
      assert.equal((await view(page)).level, level);
      const long = await layout();
      assert.equal(long.lines, 1, 'plate ' + level + ' (' + lang + ') name on one line');
      assert.ok(long.fits, 'plate ' + level + ' (' + lang + ') name fits without an ellipsis');
      assert.ok(long.board >= shortName.board - 1, 'plate ' + level + ' (' + lang + ') board does not shrink (' + long.board + ' vs ' + shortName.board + ')');
      if (level === 10 && lang === 'en') await shot(page, name + '-plate-10-title');
    }
    const boardShare = +shortName.share.toFixed(3);
    await page.goto(page.url().replace(/[?].*$/, '') + '?lang=en');
    await ready(page);

    // Today's plate: the same plate and par for everyone on a date; the result can be shared.
    await page.goto(base + route + '?daily&date=2026-12-04');
    await ready(page);
    const day = await view(page);
    assert.deepEqual([day.mode, day.level], ['daily', 8], 'the daily plate for 2026-12-04 is plate VIII for everyone');
    await page.waitForFunction(() => window.podwireView().par !== null, null, { timeout: 30_000 });
    assert.equal((await view(page)).par, 1, 'the daily par is worked out in the page');
    await hand.pull(74, 118);
    await hand.release();
    await page.waitForFunction(() => window.podwireView().screen === 'won', null, { timeout: 20_000 });
    assert.match(await page.locator('#count').innerText(), /1 pluck · par 1/);
    assert.equal(await page.locator('#share').isVisible(), true);
    await shot(page, name + '-10-daily-end');
    // The share sheet gets the result line and the link; without one, both go to the clipboard.
    await page.evaluate(() => {
      window.checkShared = [];
      Object.defineProperty(navigator, 'share', { configurable: true, value: async data => { window.checkShared.push(data.text + ' ' + data.url); } });
    });
    await page.tap('#share');
    await page.waitForFunction(() => window.checkShared.length === 1);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.checkShared.push(text); } } });
    });
    await page.tap('#share');
    await page.waitForFunction(() => window.checkShared.length === 2);
    for (const line of await page.evaluate(() => window.checkShared)) {
      assert.match(line, /^Podwire 2026-12-04 · Sweet pea: 1 pluck, par 1 ◆ http:\/\/[^ ]+\/small\/night-podwire\/\?daily&date=2026-12-04&src=friend$/, 'shared result line: ' + line);
    }
    assert.equal(await page.locator('#status').innerText(), 'Copied');
    const daySaved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), dayKey);
    assert.deepEqual(daySaved.days['2026-12-04'], { plucks: 1, par: 1 });
    assert.match(await page.locator('#today').innerText(), /✓/);
    // A second go at today's plate is practice: the first result stands.
    await page.tap('#next');
    await ready(page);
    assert.equal((await view(page)).mode, 'plates', 'Plates leaves today\'s plate');
    await page.tap('#today');
    await ready(page);
    assert.equal((await view(page)).mode, 'daily');
    await hand.pull(74, 118);
    await hand.release();
    await page.waitForFunction(() => window.podwireView().screen === 'won', null, { timeout: 20_000 });
    assert.match(await page.locator('#status').innerText(), /first result today stands/);
    assert.deepEqual((await page.evaluate(key => JSON.parse(localStorage.getItem(key)), dayKey)).days['2026-12-04'], { plucks: 1, par: 1 });

    // The first ten seconds, played only from the picture: copy the drawn finger's target on a fresh save.
    await clearSaves(page);
    const fresh = performance.now();
    await page.goto(base + route);
    if (name === 'webkit') await wakeDisplay(page);
    await ready(page);
    const target = await copyDrawnFinger(page);
    assert.ok(target, 'the drawn target can be found on the canvas');
    await hand.pull(target.x, target.y - 6);
    await hand.release();
    await page.waitForFunction(() => window.podwireView().opened > 0, null, { timeout: 30_000 });
    const copySeconds = (performance.now() - fresh) / 1000;
    console.log(name, 'copying the drawn finger opened the first pod after', copySeconds.toFixed(1), 's at', JSON.stringify(target));

    await page.evaluate(([key, book]) => { localStorage.setItem(key, '{invalid'); localStorage.setItem(book, '{invalid'); }, [progressKey, bookKey]);
    await page.reload();
    await ready(page);
    assert.equal((await view(page)).level, 1, 'invalid save recovers');
    const reverse = await page.evaluate(async () => {
      const { create, grab, pull, release, tick, at, BASE } = await import('./sim.js');
      const state = create(2, 834);
      const x = 99;
      grab(state, x, BASE);
      pull(state, BASE + 12);
      release(state);
      for (let i = 0; i < 6; i++) tick(state);
      const height = at(state, x);
      const previous = state.u.slice();
      grab(state, x, BASE + height);
      pull(state, BASE + height);
      return { height, released: release(state), plucks: state.plucks, restored: state.u.every((y, i) => y === previous[i]) };
    });
    assert.ok(reverse.height > 5, 'tap fixture starts on the downward deflection of the ringing wire');
    assert.deepEqual([reverse.released, reverse.plucks, reverse.restored], [false, 1, true],
      'a tap on the displaced wire neither plucks nor absorbs the previous wave');
    await hand.pull();
    await hand.cancel();
    const cancelled = await view(page);
    assert.deepEqual([cancelled.grip, cancelled.plucks], [null, 0]);
    await page.waitForFunction(t => window.podwireView().time > t + 0.8, cancelled.time);
    assert.equal((await view(page)).opened, 0, 'cancelled pull produces no seed burst');

    await page.tap('#pause');
    await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ v: 1, next: 6, complete: true, sound: false })), progressKey);
    await page.tap('#sound');
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), progressKey),
      { v: 1, next: 6, complete: true, sound: true }, 'a stale tab sound tap preserves newer progress and toggles current sound');
    await clearSaves(page);

    // Play recording: the notice is on the page before the first pull; a won plate sends one run record under
    // 'night-podwire'; with the switch off in the pause card the next plate sends nothing.
    assert.equal(lab.sent.length, 0, 'nothing was sent by the checks above (nothing sends from localhost unless allowed)');
    await page.evaluate(() => localStorage.setItem('hf-lab-send-localhost', '1'));
    await page.goto(base + route + '?labRunSource=agent');
    await ready(page);
    await assertNotice(page);
    assert.equal(lab.sent.length, 0, 'nothing is sent before the first pull');
    await hand.pull();
    await hand.release();
    await page.waitForFunction(() => window.podwireView().screen === 'won');
    await waitForRuns(lab, 'night-podwire', 1);
    const recorded = assertRun(lab, 'night-podwire', { outcomes: ['won'], summaryKeys: ['plate', 'plucks', 'opened'] });
    assert.deepEqual(recorded.data.events.map(e => e.type), ['plate-complete']);
    assert.equal(recorded.data.summary.mode, 'plates');
    // The daily plate is recorded the same way, marked with its mode and par.
    await page.goto(base + route + '?labRunSource=agent&daily&date=2026-12-04');
    await ready(page);
    await page.waitForFunction(() => window.podwireView().par !== null, null, { timeout: 30_000 });
    await hand.pull(74, 118);
    await hand.release();
    await page.waitForFunction(() => window.podwireView().screen === 'won', null, { timeout: 20_000 });
    await waitForRuns(lab, 'night-podwire', 2);
    const dailyRun = assertRun(lab, 'night-podwire', { outcomes: ['won'], count: 2, summaryKeys: ['plate', 'plucks', 'mode', 'par'] });
    assert.deepEqual([dailyRun.data.summary.mode, dailyRun.data.summary.plate, dailyRun.data.summary.par], ['daily', 8, 1]);
    await clearSaves(page);
    await page.goto(base + route + '?labRunSource=agent');
    await page.reload();
    await ready(page);
    await page.tap('#pause');
    await assertOffSendsNothing(page, lab, 'night-podwire', { play: async () => {
      await page.tap('#resume');
      await hand.pull();
      await hand.release();
      await page.waitForFunction(() => window.podwireView().screen === 'won');
    } });
    await clearSaves(page);
    await page.evaluate(() => localStorage.removeItem('hf-lab-recording-off'));

    // A blocked write still permits play and progression for this visit.
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => { throw new DOMException('Store blocked', 'SecurityError'); };
    });
    await page.reload();
    await ready(page);
    await hand.pull();
    await hand.release();
    await page.waitForFunction(() => window.podwireView().screen === 'won');
    await page.tap('#next');
    await ready(page);
    assert.equal((await view(page)).level, 2);
    assert.match(await page.locator('#status').innerText(), /this visit/i, 'failed persistence is visible');
    assert.ok(assets.has('/notes/button.js'), 'tester notes script loaded');
    assert.deepEqual(errors, [], 'browser errors');
    assert.deepEqual(unapproved, [], 'unexpected requests');
    // Frame budget at 390x844 on both engines: today's par being worked out inside the frame, then a ringing wire.
    const budgetContext = await browser.newContext({ ...profile, viewport: { width: 390, height: 844 } });
    const budget = await budgetContext.newPage();
    await budget.addInitScript(() => {
      const requestFrame = window.requestAnimationFrame.bind(window);
      window.checkFrames = { work: [] };
      window.requestAnimationFrame = callback => callback.name !== 'frame' ? requestFrame(callback)
        : requestFrame(now => { const began = performance.now(); callback(now); window.checkFrames.work.push(performance.now() - began); });
    });
    await budget.goto(base + route + '?daily&date=2026-11-27');
    if (name === 'webkit') await wakeDisplay(budget);
    await ready(budget);
    await budget.waitForFunction(() => window.podwireView().par !== null, null, { timeout: 30_000 });
    const budgetHand = await finger(budget, name);
    await budgetHand.pull(186, 118);
    await budgetHand.release();
    await delay(3000);
    const budgetFrames = timingSummary((await budget.evaluate(() => window.checkFrames.work)).slice(5));
    await budgetContext.close();
    assert.ok(budgetFrames.p95 < 8, 'page work per frame at 390x844 stays under 8 ms (p95 ' + budgetFrames.p95 + ')');

    await assertHomeLinks(context, `${base}${route}?from=small&lang=tr`, ['paused', 'won'], '‹ Cep');
    console.log(name, JSON.stringify({ budget390x844: budgetFrames, firstWinSeconds: +seconds.toFixed(3), plucks: won.plucks,
      opened: won.opened, total: won.total, campaignPlucks: campaign,
      portraitBoardWidth: +portraitBoard.width.toFixed(2), landscapeBoardWidth: +landscapeBoard.width.toFixed(2),
      openingTiming: { work: timingSummary(openingFrames.work), intervals: timingSummary(openingFrames.intervals) },
      laterTiming: { work: timingSummary(laterFrames.work), intervals: timingSummary(laterFrames.intervals) },
      copySeconds: +copySeconds.toFixed(1), boardShare, errors: errors.length, unexpectedRequests: unapproved.length }));
  } finally {
    await browser.close();
  }
}

const selected = process.argv.slice(2);
// ONLY=review runs just the review block at the end (2026-12-22 review of this round).
const rest = process.env.ONLY !== 'review';
for (const name of selected) assert.ok(Object.hasOwn(profiles, name), 'unknown phone profile ' + name);
await mkdir(shots, { recursive: true });
await new Promise(done => server.listen(0, '127.0.0.1', done));
try {
  const base = 'http://127.0.0.1:' + server.address().port;
  if (rest) for (const name of selected.length ? selected : Object.keys(profiles)) await run(name, base);
  // Keys only (kit/keys.js): Tab to the plate; Enter takes the wire, Down pulls it, Enter lets it go.
  if (rest && !selected.includes('webkit')) { await keyPlay(chromium, `${base}/small/night-podwire/`, async page => {
    await tabTo(page, '#board'); await keyShown(page, '#board'); await page.keyboard.press('Enter');
    assert.notEqual(await page.evaluate(() => podwireView().grip), null, 'Enter takes the wire');
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => podwireView().plucks === 1 && podwireView().grip === null);
    await step('Plate I shows the result without the key guide', () => page.locator('#won.on').waitFor());
    assert.equal(await page.locator('.kit-keys').isVisible(), false);
  }); console.log('ok   night-podwire by keys'); }
  if (rest && !selected.includes('webkit')) await keyPlay(chromium, base + route + '?lang=en', async page => {
    const press = (name, key) => step('Plate III ' + name, () => page.keyboard.press(key));
    await tabTo(page, '#board'); await keyShown(page, '#board');
    assert.equal((await view(page)).level, 3);
    await press('take wire', 'Enter');
    await press('shallow pull', 'ArrowDown');
    await press('release short wave', 'Enter');
    await step('Plate III reports the short wave', () => page.getByText('Wave fell short. Pull farther.').waitFor());
    const tip = await page.locator('.kit-keys').boundingBox(), controls = await page.locator('#controls').boundingBox();
    assert.ok(tip.y >= controls.y + controls.height, 'the key guide is below the count and miss message');
    await press('take wire again', 'Enter');
    assert.equal(await page.locator('#feedback').innerText(), 'Wire held. Press Down to pull.');
    for (let n = 1; n <= 11; n++) {
      if (n === 6) {
        const before = await boardRect(page);
        await page.setViewportSize({ width: 390, height: 720 });
        await step('Plate III board resizes during the pull', () => page.waitForFunction(w => document.querySelector('#board').clientWidth !== w, Math.round(before.width)));
      }
      await press('Down ' + n, 'ArrowDown');
      const s = await view(page);
      assert.deepEqual([s.grip, s.plucks, Math.round(s.wire[26])], [26, 1, Math.min(86, n * 8)], 'still holding at Down ' + n);
    }
    assert.match(await page.locator('#feedback').innerText(), /86\/86/);
    await press('release full pull', 'Enter');
    await step('Plate III opens both pods', () => page.locator('#won.on').waitFor());
    assert.equal((await view(page)).opened, 2);
    assert.equal(await page.locator('#feedback').textContent(), '');
    assert.equal(await page.locator('.kit-keys').isVisible(), false);
    await page.goto(base + route + '?keys=1&lang=tr');
    await step('Turkish key guide appears without Tab', () => page.locator('.kit-keys.assist.on').waitFor());
    assert.match(await page.locator('.kit-keys').innerText(), /Tuşlar/);
    await press('take wire with assist', 'Enter');
    await press('leave board with Tab', 'Tab');
    assert.equal((await view(page)).grip, null);
    assert.match(await page.locator('#feedback').innerText(), /iptal edildi/);
  }, { init: () => localStorage.setItem('night-podwire:book', JSON.stringify({ v: 1, reached: 3, done: false, best: {} })) });
  // Review 2026-12-07 F1: keys reach Milkweed's second winding (IV) and Wallflower's peg (XVII).
  if (rest && !selected.includes('webkit')) {
    for (const [level, check] of [[4, async page => {
      for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      const grip = (await page.evaluate(() => podwireView().grip));
      assert.ok(24 + 6 * grip >= 246, 'keys take the second winding on IV (node ' + grip + ')');
    }], [17, async page => {
      for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowRight');
      await page.keyboard.press('c');
      assert.equal((await page.evaluate(() => podwireView().frets[0].on)), true, 'C clamps the peg on XVII');
    }]]) {
      await keyPlay(chromium, `${base}/small/night-podwire/`, async page => {
        await tabTo(page, '#board'); await keyShown(page, '#board');
        assert.equal((await page.evaluate(() => podwireView().level)), level);
        await check(page);
      }, { init: new Function(`localStorage.setItem('${bookKey}', JSON.stringify({ v: 1, reached: ${level}, done: false, best: {} }))`) });
    }
    console.log('ok   night-podwire keys reach every winding and peg');
  }
  // Review 2026-12-07 F2: a second tab finishing today's plate later is practice; the first score stands.
  if (rest && !selected.includes('webkit')) {
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext(profiles.chromium[1]);
      await answerLab(context, base);
      const [a, b] = [await context.newPage(), await context.newPage()];
      for (const page of [a, b]) { await page.goto(base + route + '?daily&date=2026-12-04'); await ready(page); }
      const [handA, handB] = [await finger(a, 'chromium'), await finger(b, 'chromium')];
      await handA.pull(74, 118); await handA.release();
      await a.waitForFunction(() => window.podwireView().screen === 'won', null, { timeout: 20_000 });
      await handB.pull(74, 8); await handB.release();
      await delay(2500);
      await b.waitForFunction(() => window.podwireView().grip === null && window.podwireView().screen === 'play');
      await handB.pull(74, 118); await handB.release();
      await b.waitForFunction(() => window.podwireView().screen === 'won', null, { timeout: 20_000 });
      assert.ok((await view(b)).plucks >= 2, 'the second tab took more than one pluck');
      const saved = await b.evaluate(key => JSON.parse(localStorage.getItem(key)).days['2026-12-04'], dayKey);
      assert.equal(saved.plucks, 1, 'the first tab\'s score stands');
    } finally { await browser.close(); }
    console.log('ok   night-podwire two tabs keep the first daily score');
  }
  // Review 2026-12-07 F14: on IV the far-side pluck opens the right pod first; the later burst marks the left pod, not the right.
  if (rest && !selected.includes('webkit')) {
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext(profiles.chromium[1]);
      await answerLab(context, base);
      await context.addInitScript(key => localStorage.setItem(key, JSON.stringify({ v: 1, reached: 4, done: false, best: {} })), bookKey);
      const page = await context.newPage();
      await page.goto(base + route); await ready(page);
      assert.equal((await view(page)).level, 4);
      const hand = await finger(page, 'chromium');
      await hand.pull(93, 86); await hand.release();
      await page.waitForFunction(() => window.podwireView().opened === 1, null, { timeout: 20_000 });
      const first = (await view(page)).pods.find(pod => pod.open).x;
      await delay(3000);
      const other = (await view(page)).pods.find(pod => !pod.open).x;
      await hand.pull(other < 180 ? 267 : 93, 86); await hand.release();
      await page.waitForFunction(() => window.podwireView().opened === 2, null, { timeout: 20_000 });
      assert.deepEqual((await view(page)).burstAt, [Math.round(other)], 'the burst marks the pod that just opened (first ' + first + ', then ' + other + ')');
    } finally { await browser.close(); }
    console.log('ok   night-podwire bursts mark the pod that opened');
  }
  // 2026-12-22 round: the end of a winding, the miss mark, the result against par, the book of plates, options.
  if (rest && !selected.includes('webkit')) {
    const browser = await chromium.launch();
    try {
      const open = async (bookSave, query = '') => {
        const context = await browser.newContext(profiles.chromium[1]);
        await answerLab(context, base);
        await context.addInitScript(([key, value]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); if (value) localStorage.setItem(key, JSON.stringify(value)); } }, [bookKey, bookSave]);
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(base + route + query); await ready(page);
        return { context, page, errors, hand: await finger(page, 'chromium') };
      };
      const press = async (page, x, y) => { const p = await wirePoint(page, x, y); await page.mouse.move(p.x, p.y); await page.mouse.down(); };
      {
        // Rattlebox (XII): the drawn finger points at the very end of the winding (x 72).
        const { context, page, errors } = await open({ v: 1, reached: 12, done: false, best: {} });
        await step('XII: a press 14 units past the winding takes nothing', async () => {
          await press(page, 58, 250); assert.equal((await view(page)).grip, null); await page.mouse.up();
        });
        await step('XII: a press 5 units past the winding takes its end', async () => {
          await press(page, 67, 250); assert.equal((await view(page)).grip, 8, 'node 8 is x 72'); await page.mouse.up();
        });
        assert.deepEqual(errors, []);
        await context.close();
      }
      {
        // Milkweed (IV): after the far pod opens, a full pull at the wrong place leaves a mark under the near pod and says why.
        const { context, page, hand } = await open({ v: 1, reached: 4, done: false, best: {} });
        const settle = () => page.waitForFunction(() => window.podwireView().wire.every(u => u === 0), null, { timeout: 30_000 });
        await hand.pull(93, 86); await hand.release();
        await page.waitForFunction(() => window.podwireView().opened === 1, null, { timeout: 20_000 });
        await settle();
        await hand.pull(100, 40);
        assert.equal((await view(page)).stop, false, 'a half pull is not at the stop');
        await hand.release(); await settle();
        const before = (await view(page)).plucks;
        await hand.pull(100, 110); // past the stop: the pull is held at 86
        assert.equal((await view(page)).stop, true, 'a full pull is at the stop');
        await hand.release();
        assert.equal((await view(page)).plucks, before + 1);
        await step('IV: a full pull that misses says to move, not to pull farther', () => page.getByText('The crest did not reach. Try another place on the winding.').waitFor({ timeout: 20_000 }));
        const v = await view(page), shut = v.pods.findIndex(pod => !pod.open);
        assert.ok(v.reach[shut] > 3 && v.reach[shut] < v.pods[shut].height, 'the miss mark stands below the pod (' + v.reach[shut] + ' of ' + v.pods[shut].height + ')');
        // Then the far-side pluck, over par: the card says so and offers the plate again.
        await settle();
        await hand.pull(267, 86); await hand.release();
        await step('IV: won over par', () => page.locator('#won.on').waitFor());
        assert.match(await page.locator('#count').innerText(), /4 plucks · par 2/);
        assert.match(await page.locator('#verdict').innerText(), /Par is 2/);
        assert.equal((await view(page)).seal, null, 'no seal over par');
        await step('IV: Again restarts the same plate', async () => {
          await page.tap('#again');
          const again = await view(page);
          assert.deepEqual([again.level, again.plucks, again.screen], [4, 0, 'play']);
        });
        await hand.pull(93, 86); await hand.release();
        await page.waitForFunction(() => window.podwireView().opened === 1, null, { timeout: 20_000 });
        await settle();
        await hand.pull(267, 86); await hand.release();
        await step('IV: won at par', () => page.locator('#won.on').waitFor());
        assert.match(await page.locator('#verdict').innerText(), /At par ◆/);
        assert.equal(await page.locator('#again').isHidden(), true, 'no Again at par');
        assert.equal((await view(page)).seal, 'par');
        assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).best[4], bookKey), 2, 'the better result is the best');
        // The book: every plate, the reached ones open, a tap plays that plate.
        await step('book opens from the result', async () => {
          await page.tap('#book');
          await page.locator('#shelf.on').waitFor();
          assert.equal(await page.locator('#grid button').count(), 18);
          assert.equal(await page.locator('#grid button:disabled').count(), 13, 'plates VI on are not reached yet');
          assert.equal(await page.locator('#grid button[data-level="4"] small').innerText(), '◆');
          assert.match(await page.locator('#shelf-sum').innerText(), /1 of 18/i);
        });
        await step('Escape closes the book back to the result', async () => {
          await page.keyboard.press('Escape');
          assert.equal((await view(page)).screen, 'won');
        });
        await step('a tap in the book plays that plate', async () => {
          await page.tap('#book'); await page.tap('#grid button[data-level="1"]');
          const picked = await view(page);
          assert.deepEqual([picked.level, picked.screen, picked.plucks], [1, 'play', 0]);
        });
        // Options: the print is a setting now and stays after a reload; a run's start record carries the options.
        await page.tap('#pause'); await page.tap('#more summary');
        await page.locator('#options [data-setting="look"] [data-value="blueprint"]').tap();
        await page.locator('#options [data-setting="exposure"] [data-value="on"]').tap();
        assert.equal((await view(page)).look, 'blueprint');
        await page.reload(); await ready(page);
        assert.equal((await view(page)).look, 'blueprint', 'the print stays after a reload');
        assert.equal(await page.evaluate(() => localStorage.getItem('night-podwire:set:exposure')), 'on');
        const sheet = await page.evaluate(() => { document.querySelector('#pause').click(); const r = document.querySelector('#paused .sheet').getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; });
        assert.ok(sheet[0] >= 0 && sheet[1] <= sheet[2], 'the pause card fits the screen');
        await context.close();
      }
      {
        // Turkish at 360 by 740: the result line, the verdict and the buttons stay inside the screen.
        const context = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
        await answerLab(context, base);
        await context.addInitScript(key => localStorage.setItem(key, JSON.stringify({ v: 1, reached: 2, done: false, best: {} })), bookKey);
        const page = await context.newPage();
        await page.goto(base + route + '?lang=tr'); await ready(page);
        const hand = await finger(page, 'chromium');
        await hand.pull(99, 30); await hand.release();
        await step('TR: the short wave is said in Turkish', () => page.getByText('Dalga yetişmedi. Daha fazla çek.').waitFor());
        await page.waitForFunction(() => window.podwireView().wire.every(u => u === 0), null, { timeout: 30_000 });
        await hand.pull(99, 86); await hand.release();
        await page.locator('#won.on').waitFor();
        assert.match(await page.locator('#verdict').innerText(), /Par 1\. Daha az çekişle\?/);
        assert.ok((await page.locator('#count').boundingBox()).height < 30, 'the result is one line');
        const out = await page.evaluate(() => [...document.querySelectorAll('#controls *, header *')].filter(el => el.checkVisibility() && (el.getBoundingClientRect().right > innerWidth + .5 || el.getBoundingClientRect().left < -.5)).map(el => el.id || el.tagName));
        assert.deepEqual(out, [], 'nothing runs off a 360 px screen in Turkish');
        await context.close();
      }
      {
        // A date the calendar does not have names a real day; and on a day when the drawn gesture opens nothing, no hand is drawn.
        const { context, page } = await open(null, '?daily&date=2026-02-30');
        assert.equal((await view(page)).today, '2026-03-02');
        await page.goto(base + route + '?daily&date=2027-09-11'); await ready(page);
        assert.equal((await view(page)).cueBad, true, 'the plate gesture opens nothing on 2027-09-11, so it is not drawn');
        await page.goto(base + route + '?daily&date=2026-12-04'); await ready(page);
        assert.equal((await view(page)).cueBad, false);
        await context.close();
      }
    } finally { await browser.close(); }
    console.log('ok   night-podwire 2026-12-22: winding ends, miss mark, par verdict, book, options');
  }
  // Review of the 2026-12-22 round: each sub-check runs, and every failure is listed before the block fails.
  if (!selected.includes('webkit')) {
    const browser = await chromium.launch();
    const failed = [];
    const only = process.env.SUB ? new RegExp(process.env.SUB) : null; // SUB=<pattern> runs the matching sub-checks
    const sub = async (name, action) => { if (only && !only.test(name)) return; try { await action(); console.log('  ok   ' + name); } catch (error) { failed.push(name); console.log('  FAIL ' + name + ': ' + error.message.split('\n')[0]); } };
    try {
      const open = async ({ width = 360, height = 640, query = '', saves = {} } = {}) => {
        const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
        await answerLab(context, base);
        await context.addInitScript(saves => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(saves)) localStorage.setItem(k, JSON.stringify(v)); } }, saves);
        const page = await context.newPage();
        await page.goto(base + route + query); await ready(page);
        return { context, page };
      };
      const at = (level, done = false) => ({ [bookKey]: { v: 1, reached: level, done, best: {} } });
      // Press the wire at x, pull `depth` units down, optionally wait in the page, then lift.
      const drag = async (page, x, depth, { until = null, arg = null, lift = true } = {}) => {
        const v = await view(page), u = v.wire[Math.round((x - 24) / 6)];
        const from = await wirePoint(page, x, 250 + u), to = await wirePoint(page, x, 250 + u + depth);
        await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y);
        if (until) await page.waitForFunction(until, arg, { polling: 'raf', timeout: 30_000 });
        if (lift) await page.mouse.up();
      };
      const still = page => page.waitForFunction(() => window.podwireView().wire.every(u => u === 0), null, { timeout: 30_000 });
      const missLine = page => page.waitForFunction(() => document.querySelector('#feedback').textContent, null, { timeout: 20_000 });
      for (const [width, height] of [[320, 568], [360, 640]]) await sub(`${width}x${height}: the drag after a long miss line keeps its grip`, async () => {
        const { context, page } = await open({ width, height, query: '?lang=tr', saves: at(7) });
        await drag(page, 180, 120); await missLine(page); await still(page);
        const before = await page.evaluate(() => document.querySelector('#board').clientHeight);
        await drag(page, 180, 120, { lift: false });
        await delay(400); // a resize observer would have cancelled the grip by now
        const v = await view(page);
        assert.ok(v.grip !== null, 'the wire is still held (board ' + before + ' px, now ' + await page.evaluate(() => document.querySelector('#board').clientHeight) + ' px)');
        await page.mouse.up();
        assert.equal((await view(page)).plucks, 2);
        await context.close();
      });
      for (const width of [320, 360]) await sub(`${width} px: the Turkish daily result row does not overlap or run off`, async () => {
        const { context, page } = await open({ width, height: 640, query: '?daily&date=2026-12-04&lang=tr' });
        await drag(page, 74, 120);
        await page.locator('#won.on').waitFor({ timeout: 20_000 });
        await page.evaluate(() => { document.querySelector('#count').textContent = '10 çekiş · par 2'; });
        const boxes = await page.evaluate(() => ['#count', '#share', '#next'].map(q => document.querySelector(q).getBoundingClientRect().toJSON()).concat(innerWidth));
        const [count, share, next, wide] = boxes;
        assert.ok(count.right <= wide + .5 && share.right <= wide + .5 && next.right <= wide + .5 && share.left >= 0, 'inside the screen');
        const spill = await page.evaluate(() => { const c = document.querySelector('#controls'); return [c.scrollWidth, c.clientWidth, ...[...c.querySelectorAll('button, a')].filter(el => el.checkVisibility()).map(el => Math.round(el.getBoundingClientRect().right))]; });
        assert.ok(spill[0] <= spill[1] + 1 && spill.slice(2).every(right => right <= wide + .5), 'the row does not spill: ' + spill.join(' '));
        assert.ok(count.right <= share.left + .5 || count.bottom <= share.top + .5, 'the count and Share do not overlap (' + count.right.toFixed(0) + ' vs ' + share.left.toFixed(0) + ')');
        await context.close();
      });
      await sub('?look=blueprint: the panel, the record and the choice agree', async () => {
        const { context, page } = await open({ query: '?look=blueprint' });
        assert.equal((await view(page)).options.look, 'blueprint', 'the run record carries the look in use');
        await page.tap('#pause'); await page.tap('#more summary');
        assert.equal(await page.locator('#options [data-setting="look"] button.on').getAttribute('data-value'), 'blueprint');
        await page.locator('#options [data-setting="look"] [data-value="herbarium"]').tap();
        assert.equal((await view(page)).look, 'herbarium', 'choosing Herbarium works');
        assert.equal(await page.locator('#options [data-setting="look"] button.on').getAttribute('data-value'), 'herbarium');
        await context.close();
      });
      await sub('a stale daily entry in this tab does not erase the par another tab saved', async () => {
        const { context, page } = await open({ saves: { [dayKey]: { v: 1, days: { '2026-12-01': { plucks: 1, par: null } } } } });
        await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ v: 1, days: { '2026-12-01': { plucks: 1, par: 2 } } })), dayKey);
        await page.tap('#pause'); await page.tap('#sound');
        assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).days['2026-12-01'].par, dayKey), 2);
        await context.close();
      });
      await sub('XVIII: a clamped pull that cannot reach the swinging pod does not blame timing', async () => {
        const { context, page } = await open({ width: 412, height: 915, saves: at(18) });
        const v = await view(page), peg = await wirePoint(page, v.frets[0].x, 304);
        await page.mouse.click(peg.x, peg.y);
        await drag(page, 168, 120); await page.waitForFunction(() => window.podwireView().opened === 1, null, { timeout: 20_000 });
        await delay(3500); await drag(page, 168, 120); await missLine(page);
        const line = await page.locator('#feedback').innerText();
        assert.ok(!/earlier or later/.test(line), 'said: ' + line);
        assert.match(line, /peg/);
        await context.close();
      });
      await sub('XVI: a full pull let go at the wrong moment still says timing', async () => {
        // Node: from x 78 the pod opens for releases at 0.3 to 0.5 s and 1.7 to 1.9 s of each 2.6 s swing; 1.1 s misses.
        const { context, page } = await open({ width: 412, height: 915, saves: at(16) });
        const now = (await view(page)).time, target = Math.ceil((now + .4 - 1.1) / 2.6) * 2.6 + 1.1;
        await drag(page, 78, 120, { until: t => window.podwireView().time >= t, arg: target });
        await missLine(page);
        assert.match(await page.locator('#feedback').innerText(), /earlier or later/);
        await context.close();
      });
      await sub('a key pull held to the end is at the stop', async () => {
        const { context, page } = await open({ width: 412, height: 915, saves: at(4) });
        await page.locator('#board').focus();
        await page.keyboard.press('Enter');
        for (let k = 0; k < 14; k++) await page.keyboard.press('ArrowDown');
        const v = await view(page);
        assert.equal(v.stop, true, 'depth ' + v.depth);
        await page.keyboard.press('Escape');
        await context.close();
      });
      await sub('a date that names an object property is not a saved result', async () => {
        const { context, page } = await open({ query: '?daily&date=constructor' });
        assert.equal(await page.locator('#today').innerText(), 'TODAY');
        await context.close();
      });
      await sub('IX: two plucks 0.85 s apart open the pod (timed plate by pointer)', async () => {
        const { context, page } = await open({ width: 412, height: 915, saves: at(9) });
        await drag(page, 102, 120);
        const first = (await view(page)).time;
        await drag(page, 102, 120, { until: t => window.podwireView().time >= t, arg: first + .85 });
        await page.locator('#won.on').waitFor({ timeout: 20_000 });
        assert.equal((await view(page)).plucks, 2);
        await context.close();
      });
      await sub('the stop is the full pull only', async () => {
        const { context, page } = await open({ width: 412, height: 915, saves: at(2) });
        let seen = null;
        for (const depth of [85.9, 85.8, 85.7, 85.6]) {
          await drag(page, 99, depth, { lift: false });
          const v = await view(page);
          if (v.depth >= 85.5 && v.depth < 86) { seen = v; break; }
          await page.keyboard.press('Escape'); await page.mouse.up();
        }
        assert.ok(seen, 'a pull between 85.5 and 86 was made');
        assert.equal(seen.stop, false, 'depth ' + seen.depth + ' is not the stop');
        await page.mouse.up();
        await context.close();
      });
      await sub('a result saved under 2026-02-30 still counts as that day\'s first result', async () => {
        const { context, page } = await open({ query: '?daily&date=2026-02-30', saves: { [dayKey]: { v: 1, days: { '2026-02-30': { plucks: 3, par: 1 } } } } });
        assert.equal(await page.locator('#today').innerText(), 'TODAY ✓');
        await context.close();
      });
      await sub('a tab left open over midnight starts the new day\'s plate; a retry keeps its own day', async () => {
        const { context, page } = await open({ saves: { [dayKey]: { v: 1, days: { '2026-12-20': { plucks: 3, par: 1 } } } } });
        await page.clock.setFixedTime('2026-12-20T23:59:00Z'); await page.reload(); await ready(page);
        assert.equal(await page.locator('#today').innerText(), 'TODAY ✓');
        await page.clock.setFixedTime('2026-12-21T00:01:00Z');
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        assert.equal(await page.locator('#today').innerText(), 'TODAY', 'the new day is not done');
        await page.tap('#today');
        assert.deepEqual(await page.evaluate(() => { const v = window.podwireView(); return [v.mode, v.today]; }), ['daily', '2026-12-21']);
        await page.clock.setFixedTime('2026-12-22T00:01:00Z');
        await page.tap('#pause'); await page.tap('#retry');
        assert.equal(await page.evaluate(() => window.podwireView().today), '2026-12-21', 'a retry keeps the day it began with');
        await context.close();
      });
      await sub('a par that arrives behind the book is on the result when the book closes', async () => {
        const { context, page } = await open({ query: '?daily&date=2026-12-04' });
        // The par search gets what is left of 4 ms in each frame. A clock that jumps 10 ms at every reading leaves it
        // nothing, so the par stays unknown until the check lets the clock run true again.
        await page.addInitScript(() => { const real = performance.now.bind(performance); let jump = 0; window.holdPar = true; performance.now = () => real() + (window.holdPar ? jump += 10 : jump); });
        await page.reload(); await ready(page);
        await drag(page, 74, 120);
        await page.locator('#won.on').waitFor({ timeout: 60_000 });
        assert.equal((await view(page)).par, null, 'the par is not known yet at the win');
        await page.tap('#book'); await page.locator('#shelf.on').waitFor();
        await page.evaluate(() => { window.holdPar = false; });
        await page.waitForFunction(() => window.podwireView().par !== null, null, { timeout: 60_000 });
        await page.tap('#shelf-close'); await page.locator('#won.on').waitFor();
        assert.match(await page.locator('#count').innerText(), /1 pluck · par 1/);
        assert.match(await page.locator('#verdict').innerText(), /par/i);
        assert.equal((await view(page)).seal, 'par', 'the seal is awarded for a late par');
        await context.close();
      });
      await sub('the seal is still landing when the result appears', async () => {
        const { context, page } = await open({ width: 412, height: 915 });
        await drag(page, 180, 60);
        const k = await (await page.waitForFunction(() => { const v = window.podwireView(); return v.screen === 'won' && v.sealK !== null && v.sealK > 0 ? v.sealK : false; }, null, { polling: 'raf', timeout: 20_000 })).jsonValue();
        assert.ok(k < 1, 'first seen at ' + k);
        await context.close();
      });
      {
        await sub('IX: the two-crest line does not name a direction', async () => {
          const text = await readFile(join(here, 'words.js'), 'utf8');
          for (const line of text.split('\n').filter(l => l.includes('missDouble:'))) assert.ok(!/sooner|çabuk/.test(line), line.trim());
        });
      }
    } finally { await browser.close(); }
    assert.deepEqual(failed, [], 'review sub-checks failed');
    console.log('ok   night-podwire review of the 2026-12-22 round');
  }
} finally {
  await new Promise(done => server.close(done));
}
