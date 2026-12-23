// PLAYWRIGHT=<directory containing playwright> node experiments/flock/check.mjs [webkit|chromium]
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { leftEdge, rightEdge } from './sim.js';
import { beats, dayOf, mergeBest, shown, nextStreak, streakOn, rankOf } from './records.js';

// Records (records.js), in Node before any browser opens: what beats a best, how the daily streak counts, the ranks.
assert.equal(beats(null, 30, { allHome: true, pace: 'standard' }), true, 'a first all-home win is a best');
assert.equal(beats(30, 29.9, { allHome: true, pace: 'brisk' }), true, 'a faster all-home win beats it');
assert.equal(beats(30, 30, { allHome: true, pace: 'standard' }), false, 'an equal time does not');
assert.equal(beats(30, 12, { allHome: false, pace: 'standard' }), false, 'a fold shut early sets no best');
assert.equal(beats(30, 12, { allHome: true, pace: 'calm' }), false, 'the calm pace sets no best');
// The best is merged into what storage holds at the write: a faster time saved meanwhile (another tab) stays.
assert.deepEqual(mergeBest({ 2: 30, 5: 41.2 }, 2, 25, { allHome: true, pace: 'standard' }), { 2: 25, 5: 41.2 }, 'a faster win replaces that evening only');
assert.equal(mergeBest({ 2: 20 }, 2, 25, { allHome: true, pace: 'standard' }), null, 'a slower win never replaces a faster best already stored');
assert.deepEqual(mergeBest(null, 3, 18.4, { allHome: true, pace: 'standard' }), { 3: 18.4 }, 'a first best with nothing stored');
assert.deepEqual(mergeBest('broken', 3, 18.4, { allHome: true, pace: 'standard' }), { 3: 18.4 }, 'a broken store is replaced');
// One rounding for the card and the stored best: 8.45 s shows as 8.4 on the card, so 8.4 is stored.
for (const seconds of [8.45, 8.449999, 8.55, 21.25, 24.95, 0.05, 59.999]) assert.equal(shown(seconds).toFixed(1), seconds.toFixed(1), `stored and shown agree at ${seconds}`);
assert.deepEqual(nextStreak(null, '2026-12-22', '2026-12-22'), { last: '2026-12-22', n: 1, best: 1 });
assert.deepEqual(nextStreak({ last: '2026-12-31', n: 4, best: 6 }, '2027-01-01', '2027-01-01'), { last: '2027-01-01', n: 5, best: 6 }, 'the next day adds one, over a year end');
assert.deepEqual(nextStreak({ last: '2026-12-20', n: 4, best: 4 }, '2026-12-22', '2026-12-22'), { last: '2026-12-22', n: 1, best: 4 }, 'a missed day starts again and keeps the best');
assert.equal(nextStreak({ last: '2026-12-22', n: 4, best: 4 }, '2026-12-22', '2026-12-22'), null, 'a second win on one day adds nothing');
assert.equal(nextStreak({ last: '2026-12-22', n: 4, best: 4 }, '2026-12-21', '2026-12-22'), null, 'an older daily never moves the streak back');
assert.equal(nextStreak({ last: '2026-12-23', n: 4, best: 4 }, '2026-12-22', '2026-12-22'), null, 'a stored day one ahead of the clock still counts');
for (const last of ['2026-12-24', '2099-01-01', '2026-02-30', 'zzz', 20261221, null]) assert.deepEqual(nextStreak({ last, n: 4, best: 6 }, '2026-12-22', '2026-12-22'), { last: '2026-12-22', n: 1, best: 6 }, 'a stored day that cannot be right counts as absent and keeps the best: ' + last);
assert.deepEqual(['2026-12-23', '2026-12-24', '2026-13-01', undefined].map(day => dayOf(day, '2026-12-22')), ['2026-12-23', null, null, null]);
assert.equal(streakOn({ last: '2026-12-21', n: 3, best: 3 }, '2026-12-22'), 3, 'yesterday\'s win keeps the streak alive today');
assert.equal(streakOn({ last: '2026-12-20', n: 3, best: 3 }, '2026-12-22'), 0, 'two days on it is gone');
assert.equal(streakOn({ last: '2026-12-22', n: 3, best: 3 }, '2026-12-22'), 3, 'today\'s win shows');
assert.equal(streakOn({ last: '2026-12-23', n: 5, best: 5 }, '2026-12-22'), 5, 'a stored day one ahead of the clock still shows its streak');
for (const last of ['2026-12-24', '2099-01-01', '2026-02-30', 'zzz', 20261221, null]) assert.equal(streakOn({ last, n: 4, best: 6 }, '2026-12-22'), 0, 'a stored day that cannot be right shows no streak: ' + last);
for (const broken of [null, 3, { last: '2026-12-22' }, { last: '2026-12-22', n: 0 }]) assert.equal(streakOn(broken, '2026-12-22'), 0, 'a broken streak shows none');
assert.deepEqual([0, 14, 15, 44, 45, 59, 60].map(rankOf), [0, 0, 1, 2, 3, 3, 4]);
import { keyPlay, tabTo, keyShown } from '../kit/check/keys.mjs';
import { assertTomorrow } from '../kit/check/tomorrow.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const notesButton = resolve(root, '../workers/feedback/public/notes/button.js');
const only = process.env.ONLY; // part of the name of a round-two step (at the end of the file): run just that
const shots = process.env.SHOTS || '/private/tmp/night-r7-flock/check';
const saveKey = 'night-flock-2:save';
const types = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
const allowed = pathname => pathname === '/notes/button.js' || pathname === '/favicon.ico'
  || pathname.startsWith('/flock/') || pathname.startsWith('/kit/');

const requirePlaywright = createRequire(join(resolve(process.env.PLAYWRIGHT || join(homedir(), 'code/human-framework/node_modules')), 'check.cjs'));
const { chromium, devices, webkit } = requirePlaywright('playwright');
const fromPlaywright = createRequire(requirePlaywright.resolve('playwright'));
const { PNG } = fromPlaywright('playwright-core/lib/utilsBundle');
const profiles = [
  { name: 'webkit', engine: webkit, device: 'iPhone 13' },
  { name: 'chromium', engine: chromium, device: 'Pixel 7' },
];
assert.ok(!process.argv[2] || profiles.some(({ name }) => name === process.argv[2]), 'unknown browser');
await mkdir(shots, { recursive: true });

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  if (pathname === '/flock/check-away.html') {
    response.writeHead(200, { 'content-type': types['.html'] });
    response.end('<!doctype html><title>Away from the field</title>');
    return;
  }
  if (pathname === '/favicon.ico') {
    response.writeHead(204);
    response.end();
    return;
  }
  try {
    const path = decodeURIComponent(pathname);
    const file = path === '/notes/button.js'
      ? notesButton
      : resolve(root, `.${path}${path.endsWith('/') ? 'index.html' : ''}`);
    if (!allowed(path) || (file !== notesButton && !file.startsWith(root + sep))) throw new Error('unknown asset');
    const data = await readFile(file);
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    response.end(data);
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
const origin = `http://127.0.0.1:${server.address().port}`;
const url = `${origin}/flock/`;
const labOrigin = 'https://human.adamwhite.work';

const state = page => page.evaluate(() => window.flockState());
const waitForScreen = (page, screen) => page.waitForFunction(
  expected => window.flockState?.().screen === expected, screen, { polling: 50 },
);
const stored = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
// Every load opens on the first card. Play is the only way past it.
async function enter(page, name) {
  await waitForScreen(page, 'start');
  await page.tap('#play');
  await waitForScreen(page, 'play');
  await readyToPaint(page, name);
}
// The lab endpoint is answered here. No check reaches the real one.
async function answerLab(context, pageOrigin) {
  const lab = { sent: [], tried: 0 };
  await context.route(labOrigin + '/**', async route => {
    const request = route.request();
    const cors = { 'access-control-allow-origin': pageOrigin, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'Content-Type' };
    lab.tried++;
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    assert.equal(new URL(request.url()).pathname, '/lab/api/linked', 'only the lab record address is used');
    const record = JSON.parse(gunzipSync(request.postDataBuffer()).toString());
    lab.sent.push(record);
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ ok: true, id: record.id }) });
  });
  return lab;
}
const runs = (lab, outcome) => lab.sent.filter(r => r.game === 'flock' && r.kind === 'run' && (!outcome || r.data.outcome === outcome));
async function sentRun(lab, outcome, count = 1) {
  for (let i = 0; i < 80 && runs(lab, outcome).length < count; i++) await sleep(50);
  assert.ok(runs(lab, outcome).length >= count, `a ${outcome} run reached the lab stand-in`);
  return runs(lab, outcome).at(-1);
}
async function inViewport(page, selector, what) {
  const box = await page.locator(selector).boundingBox();
  const viewport = page.viewportSize();
  assert.ok(box && box.width > 0 && box.height > 0 && box.x >= 0 && box.y >= 0 &&
    box.x + box.width <= viewport.width + .5 && box.y + box.height <= viewport.height + .5, what);
}

// Only the daily calendar is fixed. The animation and performance clocks
// must continue to be the native browser clocks throughout the phone check.
async function setDailyDate(page, iso) {
  await page.evaluate(iso => {
    const NativeDate = window.originalFlockDate ?? Date;
    window.originalFlockDate = NativeDate;
    if (!iso) {
      window.Date = NativeDate;
      delete window.originalFlockDate;
      return;
    }
    const timestamp = NativeDate.parse(iso);
    window.Date = class extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [timestamp])); }
      static now() { return timestamp; }
    };
  }, iso);
}

async function visibleLesson(page, command) {
  const selector = '#hint-' + command + ' + .kit-hint.on .hand';
  await page.waitForFunction(selector => {
    const hand = document.querySelector(selector);
    return hand && Number(getComputedStyle(hand).opacity) > .8 &&
      Number(getComputedStyle(hand.parentElement).opacity) > .8;
  }, selector);
}

async function wakeDisplay(page) {
  const viewport = page.viewportSize();
  await page.bringToFront();
  await page.setViewportSize({ ...viewport, width: viewport.width + 1 });
  await sleep(150);
  await page.setViewportSize(viewport);
}

async function readyToPaint(page, name) {
  const check = async () => {
    const previous = await page.evaluate(() => window.flockCheckFrames);
    await page.waitForFunction(n => window.flockCheckFrames >= n + 2, previous, { polling: 50, timeout: 5000 });
  };
  if (name !== 'webkit') return check();
  // On this host WebKit can stall its display link on the first viewport.
  // A one-pixel resize wakes the link. Restore the exact profile before input.
  try {
    await check();
  } catch (error) {
    if (error.name !== 'TimeoutError') throw error;
    await wakeDisplay(page);
    await check();
  }
}

async function screenshot(page, name, step) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const bytes = await page.screenshot({ scale: name === 'webkit' ? 'css' : 'device', timeout: 90000 });
    const { data, width, height } = PNG.sync.read(bytes);
    let dark = 765, light = 0;
    for (let pixel = 0; pixel < data.length; pixel += 68) {
      if (data[pixel + 3] === 0) continue;
      const rgb = data[pixel] + data[pixel + 1] + data[pixel + 2];
      dark = Math.min(dark, rgb);
      light = Math.max(light, rgb);
    }
    // The HUD and moving animals can render while the cached hillside is missing.
    // Across the distant ridge, the sky, roof and treeline have distinct tones.
    let ridgeContrast = Infinity;
    if (await page.locator('.folio:not([inert])').count()) {
      const box = await page.locator('#field').boundingBox();
      const viewport = page.viewportSize();
      const tones = [];
      for (let i = 5; i < 95; i++) {
        const x = Math.floor((box.x + box.width * i / 100) * width / viewport.width);
        const y = Math.floor((box.y + box.height * .12) * height / viewport.height);
        const offset = (y * width + x) * 4;
        tones.push(data[offset] + data[offset + 1] + data[offset + 2]);
      }
      tones.sort((a,b) => a-b);
      ridgeContrast = tones[81] - tones[9];
    }
    if (light - dark > 100 && ridgeContrast > 24) {
      await writeFile(join(shots, `flock-${name}-${step}.png`), bytes);
      return;
    }
    await wakeDisplay(page);
    await readyToPaint(page, name);
  }
  assert.fail(`${name} ${step}: screenshot lacked the hillside or foreground contrast`);
}

async function controls(page, ids) {
  for (const id of ids) {
    const button = page.locator(`#${id}`);
    assert.ok(await button.isVisible(), `${id} is visible`);
    const { x, y, width, height } = await button.boundingBox();
    assert.ok(width >= 44 && height >= 44, `${id} has a 44 × 44 CSS-pixel target`);
    const viewport = page.viewportSize();
    assert.ok(x >= 0 && y >= 0 && x + width <= viewport.width + 0.5 && y + height <= viewport.height + 0.5,
      `${id} stays within the viewport`);
  }
}

// Chromium sends trusted touch gestures to the browser. Playwright WebKit exposes touch taps,
// so its sustained primary gesture uses the trusted mouse and its secondary finger uses PointerEvents.
async function steering(page, name) {
  const cdp = name === 'chromium' ? await page.context().newCDPSession(page) : null;
  const field = await page.locator('#field').boundingBox();
  assert.ok(field.width > 0 && field.height > 0, 'the field has a displayed area');
  assert.ok(Math.abs(field.width / field.height - 360 / 520) <= 0.01, 'the field keeps world proportions');
  const point = (id, x, y) => ({ id, x: field.x + field.width * x / 360, y: field.y + field.height * y / 520 });
  const active = new Map();
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const secondary = (type, { id, x, y }) => page.evaluate(({ type, id, x, y }) => {
    const element = document.elementFromPoint(x, y);
    if (element?.id !== 'field') throw new Error('secondary pointer is outside the field');
    element.dispatchEvent(new PointerEvent(type, {
      pointerId: id, pointerType: 'touch', isPrimary: false, clientX: x, clientY: y,
      buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true,
    }));
  }, { type, id, x, y });
  return {
    async down(id, x, y) {
      const next = point(id, x, y);
      active.set(id, next);
      if (cdp) return touch('touchStart', [...active.values()]);
      if (id !== 1) return secondary('pointerdown', next);
      await page.mouse.move(next.x, next.y);
      await page.mouse.down();
    },
    async move(id, x, y) {
      assert.ok(active.has(id), `pointer ${id} is down`);
      const next = point(id, x, y);
      active.set(id, next);
      if (cdp) return touch('touchMove', [...active.values()]);
      if (id !== 1) return secondary('pointermove', next);
      await page.mouse.move(next.x, next.y);
    },
    async up(id) {
      const last = active.get(id);
      assert.ok(last, `pointer ${id} is down`);
      active.delete(id);
      if (cdp) return touch('touchEnd', active.size ? [last] : []);
      if (id !== 1) return secondary('pointerup', last);
      await page.mouse.up();
    },
  };
}

async function beginner(page, input, speed = 25) {
  const started = Date.now();
  await input.down(1, 180, 414);
  try {
    let moves = 0;
    while (Date.now() - started < 60000) {
      const view = await state(page);
      const { game } = view;
      if (view.screen === 'end') {
        assert.equal(game.status, 'won', 'a straight upward drag wins evening 1');
        assert.equal(game.home, 12, 'all beginner sheep are home');
        assert.equal(game.lost, 0, 'no beginner sheep lost');
        assert.ok(game.time < 60, 'evening 1 finishes in under a simulated minute');
        assert.equal(await page.locator('#home').textContent(), '12', 'the fold tally shows the arrivals');
        return { seconds: game.time, wallSeconds: (Date.now() - started) / 1000, home: game.home, lost: game.lost, score: game.score, moves };
      }
      if (game.status === 'play') {
        assert.equal(view.pressed, true, 'the drag remains active');
        await input.move(1, 180, Math.max(148, 414 - speed * game.time));
        moves++;
      }
      await sleep(60);
    }
    assert.fail('evening 1 did not finish within a wall-clock minute');
  } finally {
    await input.up(1);
  }
}

async function pauseAndRelease(page, input, name) {
  const initial = await state(page);
  const { x, y } = initial.game.dog;
  await input.down(1, x, y);
  await input.down(2, 320, 380);
  await input.move(2, 320, 430);
  await sleep(150);
  const afterSecondary = await state(page);
  assert.ok(Math.hypot(afterSecondary.game.dog.x - x, afterSecondary.game.dog.y - y) < 2,
    'a secondary pointer cannot redirect the dog');
  await input.up(2);
  assert.equal((await state(page)).pressed, true, 'a secondary pointer cannot release the primary');
  await input.move(1, x + 75, y);
  await page.waitForFunction(from => window.flockState().game.dog.x > from + 4, x, { polling: 30 });
  await page.keyboard.press('Escape');
  await waitForScreen(page, 'paused');
  const paused = await state(page);
  assert.equal(paused.pressed, false, 'pausing clears active steering');
  await input.move(1, x - 75, y);
  await sleep(300);
  assert.deepEqual((await state(page)).game, paused.game, 'pause freezes the simulation');
  await input.up(1);
  await controls(page, ['resume', 'evenings', 'sound']);
  await screenshot(page, name, '03-paused');
  await page.tap('#resume');
  await page.waitForFunction(time => window.flockState().game.time > time, paused.game.time, { polling: 30 });
  const resumed = await state(page);
  assert.equal(resumed.screen, 'play', 'resume returns to the field');
  assert.equal(resumed.pressed, false, 'resume waits for a fresh pointer');
  // With Tap set to "Stops on release" a still press is as it was before 2026-12-22: lifting stops the dog. (Under the
  // default a short still press is a tap; the tester-feature steps at the end of this file check that.)
  await page.evaluate(() => localStorage.setItem('flock:set:tap', 'stop'));
  await input.down(1, resumed.game.dog.x + 100, resumed.game.dog.y);
  await page.waitForFunction(from => window.flockState().game.dog.x > from + 4, resumed.game.dog.x, { polling: 30 });
  await input.up(1);
  const released = await state(page);
  assert.equal(released.pressed, false, 'lifting clears steering');
  await page.waitForFunction(time => window.flockState().game.time > time + 0.15, released.game.time, { polling: 30 });
  assert.equal((await state(page)).game.dog.x, released.game.dog.x, 'the dog stops at release');
  assert.equal((await state(page)).target, null, 'stops on release: no mark is left');
  await page.evaluate(() => localStorage.removeItem('flock:set:tap'));
  return afterSecondary.game.time;
}

async function rotateIdleHint(page, name) {
  const portrait = page.viewportSize();
  const cue = '#hint-drag + .kit-hint.on';
  await page.locator(`${cue} .hand`).waitFor({ state: 'visible' });
  const drag = await page.evaluate(selector => {
    const cue = document.querySelector(selector);
    const hand = cue.querySelector('.hand');
    const animation = hand.getAnimations().find(entry => entry.animationName === 'command-drive');
    return {
      sidewaysTrack: getComputedStyle(cue.querySelector('.line')).display !== 'none',
      transforms: animation?.effect.getKeyframes().map(frame => frame.transform),
    };
  }, cue);
  assert.equal(drag.sidewaysTrack, false, 'the opening hint has no sideways route');
  assert.ok(drag.transforms?.includes('translateY(-48px)'), 'the opening hand demonstrates an uphill drag');
  const beforeRotate = await page.evaluate(() => window.flockGuideDraws);
  await page.setViewportSize({ width: portrait.height, height: portrait.width });
  await readyToPaint(page, name);
  assert.equal((await state(page)).game.time, 0, 'rotating the idle lesson does not start the clock');
  const offset = await page.evaluate(selector => {
    const cue = document.querySelector(selector).getBoundingClientRect();
    const field = document.querySelector('#field').getBoundingClientRect();
    return { x: cue.x - field.x - field.width * .5, y: cue.y - field.y - field.height * .8 };
  }, cue);
  assert.ok(Math.abs(offset.x) <= 1 && Math.abs(offset.y) <= 1,
    'the visible hint stays anchored to the landscape field');
  assert.ok(await page.evaluate(before => window.flockGuideDraws > before, beforeRotate),
    'the canvas path remains visible with the delayed hand cue');
  await screenshot(page, name, '01a-idle-landscape-hint');
  await page.setViewportSize(portrait);
  await readyToPaint(page, name);
  return offset;
}

async function rotateDuringSteering(page, input, name) {
  const portrait = page.viewportSize();
  const { x, y } = (await state(page)).game.dog;
  await input.down(1, x - 80, y - 55);
  assert.equal((await state(page)).pressed, true, 'the pre-rotation gesture is active');
  await page.setViewportSize({ width: portrait.height, height: portrait.width });
  await waitForScreen(page, 'paused');
  const paused = await state(page);
  assert.equal(paused.pressed, false, 'rotating cancels the old contact');
  await input.up(1);
  await readyToPaint(page, name);
  assert.deepEqual((await state(page)).game, paused.game, 'orientation pause holds the field still');
  await controls(page, ['resume', 'evenings', 'sound']);
  await screenshot(page, name, '03a-rotated-pause');
  await page.tap('#resume');
  await waitForScreen(page, 'play');
  assert.equal((await state(page)).pressed, false, 'the old drag does not resume in landscape');

  const layout = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
    const lines = selector => {
      const element = document.querySelector(selector);
      return Math.round(element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight));
    };
    return { field: box('#field'), tally: box('.measure'), daylight: box('.daylight'),
      timerLines: lines('.daylight .smallcaps'), titleLines: lines('h1'), chapterLines: lines('#chapter') };
  });
  assert.equal(layout.timerLines, 1, 'the landscape countdown label stays on one line');
  assert.equal(layout.titleLines, 1, 'the landscape title stays on one line');
  assert.equal(layout.chapterLines, 1, 'the landscape evening number stays on one line');
  assert.ok(layout.tally.bottom <= layout.daylight.top, 'the landscape tally has a row above the countdown');
  assert.ok(layout.field.top >= 0 && layout.field.bottom <= portrait.width, 'the full landscape field fits vertically');
  const landscape = await steering(page, name);
  await landscape.down(1, x - 90, y);
  await page.waitForFunction(from => window.flockState().game.dog.x < from - 4, paused.game.dog.x, { polling: 30 });
  await landscape.up(1);
  await screenshot(page, name, '03b-landscape-field');
  await page.setViewportSize(portrait);
  await waitForScreen(page, 'paused');
  await page.tap('#evenings');
  await page.getByRole('button', { name: 'Evening 1', exact: true }).tap();
  const retried = await state(page);
  assert.equal(retried.game.level, 1, 'the current evening can be selected again mid-run');
  assert.equal(retried.game.time, 0, 'selecting the current evening starts it over');
  return { width: layout.field.width, height: layout.field.height };
}

async function feedbackLayout(page, name) {
  const portrait = page.viewportSize();
  for (const [viewport, label] of [[portrait, 'portrait'], [{ width: 320, height: 568 }, 'short']]) {
    await page.setViewportSize(viewport);
    await readyToPaint(page, name);
    const overlap = await page.locator('#notes-button').evaluate(button => {
      const notes = button.getBoundingClientRect();
      return ['#pause', '#field', '#field-map'].filter(selector => {
        const box = document.querySelector(selector).getBoundingClientRect();
        return notes.left < box.right && notes.right > box.left && notes.top < box.bottom && notes.bottom > box.top;
      });
    });
    assert.deepEqual(overlap, [], `${label} feedback stays clear of field controls`);
    await screenshot(page, name, `03c-notes-${label}`);
  }
  await page.setViewportSize(portrait);
  await readyToPaint(page, name);
}

// Guide the rear flock uphill. Recover sheep near the banks and meet a wolf
// that is about to reach the flock before it drives sheep across the field.
function destination(game) {
  const sheep = game.sheep.filter(animal => animal.status === 'field');
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const { wolf } = game;
  if (wolf && (wolf.active || wolf.phase === 'eyes' && wolf.age > 1.7)
      && sheep.some(animal => distance(animal, wolf) < 92)) return wolf;
  const priority = animal => {
    const bank = Math.min(animal.x - leftEdge(animal.y), rightEdge(animal.y) - animal.x);
    return animal.y + 6 * Math.max(0, 21 - bank);
  };
  const rear = sheep.reduce((a, b) => priority(a) > priority(b) ? a : b);
  const group = sheep.filter(animal => distance(animal, rear) < 53 && animal.y > rear.y - 40);
  const x = group.reduce((sum, animal) => sum + animal.x, 0) / group.length;
  const y = group.reduce((sum, animal) => sum + animal.y, 0) / group.length;
  const gate = [game.terrain.bridge, game.terrain.gate, game.terrain.lane]
    .find(b => b && rear.y >= b.y + b.height - .1) ?? game.gate;
  const gateDx = gate.x - x;
  const dx = Math.abs(gateDx) < 24 ? 0 : gateDx - 8 * Math.sign(gateDx);
  const dy = gate.y - 21 - y;
  const gap = (group.length > 3 ? 37 : 31) / Math.hypot(dx, dy);
  const targetY = Math.min(502, Math.max(game.gate.y + 8, y - dy * gap));
  return { x: Math.min(359, Math.max(1, x - dx * gap)), y: targetY };
}

async function playWave(page, input, carried, finishWave) {
  const entry = await state(page);
  const { dog, seed, sheep } = entry.game;
  const count = sheep.length;
  let firstArrival = null;
  await input.down(1, dog.x, dog.y);
  try {
    const end = Date.now() + (finishWave ? 150000 : 50000);
    while (Date.now() < end) {
      const { game, saved, screen, wave } = await state(page);
      assert.equal(saved.best, carried + game.home, 'endless best counts all sheep home across both waves');
      if (!firstArrival && game.home > 0) {
        assert.equal(game.status, 'play', 'best updates while the wave is still running');
        assert.ok((await stored(page)).best >= saved.best, 'the new best is in persistent storage');
        firstArrival = { seconds: game.time, home: game.home, best: saved.best };
        if (!finishWave) return { wave, seed, sheep: count, firstArrival };
      }
      assert.notEqual(game.status, 'lost', `wave ${wave}, seed ${seed}: ${game.home} home, ${game.lost} lost at ${game.time.toFixed(2)}s`);
      if (screen === 'end') {
        assert.equal(game.status, 'won');
        assert.equal(game.home, count);
        return { wave, seed, sheep: count, firstArrival, seconds: game.time, best: saved.best };
      }
      if (game.status === 'play') {
        const { x, y } = destination(game);
        await input.move(1, x, y);
      }
      await sleep(75);
    }
    assert.fail(`endless wave ${entry.wave}, seed ${seed}: no required result before the wall-clock deadline`);
  } finally {
    await input.up(1);
  }
}

async function selectEvening(page, level) {
  // An evening's end card comes 0.65 s after it ends, and a Pause inside that gap goes to the end card, not the pause
  // card: wait the gap out, then take the map button of whichever card is up. If neither comes, say what the page shows
  // (lab-qvhx: on hosted Linux neither map button showed after Pause; the cause was never seen).
  await page.waitForFunction(() => { const s = window.flockState(); return s.screen !== 'play' || s.game.status === 'play'; }, null, { polling: 50 });
  if ((await state(page)).screen === 'play') await page.tap('#pause');
  const card = await page.waitForFunction(() => { const s = window.flockState().screen; return s === 'paused' || s === 'end' ? s : false; }, null, { polling: 50, timeout: 10000 })
    .then(handle => handle.jsonValue(), async () => {
      const { screen, game, pressed } = await state(page);
      assert.fail(`no pause or end card before the map: screen ${screen}, status ${game.status}, evening ${game.level}, pressed ${pressed}, time ${game.time.toFixed(2)}`);
    });
  await page.tap(card === 'end' ? '#end-evenings' : '#evenings');
  await page.getByRole('button', { name: 'Evening ' + level, exact: true }).tap();
  await waitForScreen(page, 'play');
  const { game } = await state(page);
  assert.equal(game.level, level);
  assert.equal(game.time, 0);
  return game;
}

async function flankFlick(page, name, game, direction) {
  const durations = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) game = await selectEvening(page, game.level);
    const input = await steering(page, name);
    await page.evaluate(() => { window.flockFlickDuration = null; });
    const { x, y } = game.dog;
    await input.down(1, x, y);
    await input.move(1, x + direction * 70, y - 5);
    await input.up(1);
    const elapsed = await page.evaluate(() => window.flockFlickDuration);
    assert.ok(Number.isFinite(elapsed), 'the browser delivered a full primary gesture');
    if (elapsed <= 300) return { game, input };
    // Three separate browser commands can take more than 300 ms on a busy host.
    // Retry only a slow input. A valid flick still has to work on the first try.
    durations.push(elapsed);
  }
  assert.fail('the browser delivered no flick within 300 ms: ' + durations.join(', '));
}

// Bring both teaching flocks home through the pointer layer. Letting go is
// important here: a finger still sending targets would cancel the command.
async function finishLesson(page, input, atGate) {
  let down = false, heldAtGate = false;
  const start = Date.now();
  try {
    while (Date.now() - start < 90000) {
      const { game, screen } = await state(page);
      if (screen === 'end') {
        assert.equal(game.status, 'won', `evening ${game.level}: ${game.home}/${game.required} home, ${game.lost} lost at ${game.time.toFixed(2)}s; dog ${game.dog.mode}, gate ${game.terrain.gate?.open}, gathered ${game.terrain.outrun?.gathered}`);
        assert.equal(game.home, game.sheep.length);
        assert.equal(game.lost, 0);
        return { level: game.level, seconds: game.time, home: game.home, heldAtGate };
      }
      if (game.status !== 'play' || game.terrain.outrun && !game.terrain.outrun.gathered) {
        await sleep(60);
        continue;
      }
      const gate = game.terrain.gate;
      const queue = gate && !gate.open && game.sheep.some(s => s.status === 'field' &&
        s.y > gate.y && s.y < gate.y + 19 && Math.abs(s.x - gate.x) < gate.width / 2);
      let aim = destination(game);
      if (queue && Math.hypot(game.dog.x - gate.x, game.dog.y - gate.y) < 105) {
        if (down) await input.up(1);
        down = false;
        if (atGate && !heldAtGate) {
          // A drive that stood still near the gate may already have laid the dog down; the lesson asks a standing dog.
          const lying = (await state(page)).game.dog;
          if (lying.mode === 'hold') { await input.down(1, lying.x, lying.y); await input.move(1, lying.x, lying.y + 24); await sleep(180); await input.up(1); }
          await atGate(game);
        }
        const dog = (await state(page)).game.dog;
        await input.down(1, dog.x, dog.y);
        await page.waitForFunction(() => window.flockState().game.dog.mode === 'hold');
        await input.up(1);
        await page.waitForFunction(() => window.flockState().game.terrain.gate.open, null, {timeout: 18000});
        heldAtGate = true;
        continue;
      }
      if (queue) aim = { x: gate.x, y: gate.y + 55 };
      // The last sheep may need pressure from nearly the same spot for a
      // while. If that stationary contact laid the dog down, start a new drive.
      if (down && game.dog.mode === 'hold') {
        await input.up(1);
        down = false;
      }
      if (!down) {
        await input.down(1, game.dog.x, game.dog.y);
        down = true;
      }
      await input.move(1, aim.x, aim.y);
      await sleep(65);
    }
    assert.fail('gesture lesson exceeded the phone deadline');
  } finally {
    if (down) await input.up(1);
  }
}

async function valleyChecks(page, name) {
  await page.evaluate(key => {
    const save = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...save, unlocked: 20 }));
  }, saveKey);
  // Another tab's later evening: the open map merges it before drawing (until 2026-12-02 it kept this tab's unlock).
  await page.tap('#pause');
  await page.tap('#evenings');
  assert.ok(await page.getByRole('button', { name: 'Evening 15', exact: true }).isEnabled(), 'the map opens an evening unlocked in another tab');
  await page.goto(url);
  await enter(page, name);
  let game = await selectEvening(page, 2);
  let input = await steering(page, name);
  assert.equal((await state(page)).picture, 'bring', 'a closed cross-gate first asks for the flock');
  await screenshot(page, name, '08-bring-to-gate');
  await input.down(1, game.dog.x, game.dog.y);
  await page.waitForFunction(() => window.flockState().game.dog.mode === 'hold');
  await input.up(1);
  const held = (await state(page)).game.dog;
  await sleep(200);
  game = (await state(page)).game;
  assert.equal(game.dog.mode, 'hold', 'lifting after a hold leaves the dog down');
  assert.equal(game.dog.x, held.x);
  assert.equal(game.dog.y, held.y);
  await screenshot(page, name, '09-holding');
  await input.down(1, held.x, held.y);
  await input.move(1, held.x + 32, held.y - 55);
  await page.waitForFunction(y => window.flockState().game.dog.y < y - 4, held.y);
  await input.up(1);

  assert.equal(await page.evaluate(() => localStorage.getItem('night-flock-2:hint-hold')), null,
    'lying down away from the gate leaves the lesson open');
  let handOffset = null;
  const holdLesson = await finishLesson(page, input, async () => {
    // The lesson appears where the field asks for the press, once sheep wait at the gate.
    await page.waitForFunction(() => window.flockState().picture === 'hold', null, { polling: 30 });
    await visibleLesson(page, 'hold');
    // The hand hides under the pause card and comes back with the field.
    await page.keyboard.press('Escape');
    await waitForScreen(page, 'paused');
    await page.waitForFunction(() => !document.querySelector('#hint-hold + .kit-hint.on'), null, { timeout: 3000 });
    await page.tap('#resume');
    await waitForScreen(page, 'play');
    await page.waitForFunction(() => window.flockState().picture === 'hold', null, { polling: 30 });
    await visibleLesson(page, 'hold');
    handOffset = await page.evaluate(() => {
      const hand = document.querySelector('#hint-hold + .kit-hint').getBoundingClientRect();
      const field = document.querySelector('#field').getBoundingClientRect();
      const { gate } = window.flockState().game.terrain;
      return { x: hand.x - field.x - field.width * gate.x / 360, y: hand.y - field.y - field.height * (gate.y + 57) / 520 };
    });
    await screenshot(page, name, '08a-hold-lesson');
  });
  assert.equal(holdLesson.heldAtGate, true);
  assert.ok(handOffset && Math.abs(handOffset.x) <= 1 && Math.abs(handOffset.y) <= 1, 'the lie-down hand sits below the cross-gate');
  assert.equal(await page.evaluate(() => localStorage.getItem('night-flock-2:hint-hold')), '1',
    'lying down at the gate completes the lesson');

  game = await selectEvening(page, 3);
  await visibleLesson(page, 'outrun');
  await screenshot(page, name, '10-outrun-lesson');
  const direction = Math.sign(game.terrain.outrun.x - 180);
  await flankFlick(page, name, game, -direction);
  await page.waitForFunction(() => window.flockState().game.dog.mode === 'outrun' &&
    window.flockState().picture === 'circle', null, { polling: 20 });
  await page.waitForFunction(() => window.flockState().game.dog.mode !== 'outrun', null, { polling: 20 });
  assert.equal((await state(page)).game.terrain.outrun.gathered, false, 'the opposite flank leaves the bellwether behind');
  assert.equal(await page.evaluate(() => localStorage.getItem('night-flock-2:hint-outrun')), null,
    'an unsuccessful flick does not mark the lesson completed');
  await visibleLesson(page, 'outrun');
  await screenshot(page, name, '10a-lesson-after-wrong-flick');
  game = await selectEvening(page, 3);
  ({ game, input } = await flankFlick(page, name, game, direction));
  await page.waitForFunction(() => window.flockState().game.dog.mode === 'outrun', null, { polling: 20 });
  await screenshot(page, name, '11-outrun');
  // A finger on the field cannot call the dog off its circle.
  await input.down(1, 180, 470);
  await sleep(250);
  const circling = (await state(page)).game;
  assert.ok(circling.dog.mode === 'outrun' || circling.terrain.outrun.gathered, 'a touch during the outrun leaves it running');
  await input.up(1);
  await page.waitForFunction(x => Math.abs(window.flockState().game.dog.x - x) > 15, game.dog.x);

  const outrunLesson = await finishLesson(page, input);
  await assertTomorrow(page, false);
  assert.equal(await page.evaluate(() => localStorage.getItem('night-flock-2:hint-outrun')), '1',
    'gathering the bellwether marks the lesson completed');

  game = await selectEvening(page, 20);
  assert.equal(game.sheep.length, 80);
  await screenshot(page, name, '12-last-evening');
  // Time the actual page callback, including catch-up ticks, painting and the HUD.
  // The first seconds contain all eighty active animals. Starting a fresh field
  // between bursts keeps arrivals and losses from reducing the workload.
  const samples = [], intervals = [];
  for (let run = 0; run < 4; run++) {
    if (run) game = await selectEvening(page, 20);
    if (run % 2) {
      const side = Math.sign(game.terrain.outrun.x - game.dog.x);
      await flankFlick(page, name, game, side);
    } else {
      input = await steering(page, name);
      await input.down(1, game.dog.x, game.dog.y);
      await input.up(1);
    }
    const beforeBurst = await state(page);
    if (run % 2) assert.equal(beforeBurst.game.dog.mode, 'outrun', 'time a working flank command');
    await page.evaluate(() => { window.frameProbe = []; });
    await page.waitForFunction(() => window.frameProbe.length >= 20, null, {polling: 30});
    const burst = await page.evaluate(() => {
      const rows = window.frameProbe;
      window.frameProbe = null;
      return rows;
    });
    const { game: finish, screen } = await state(page);
    assert.equal(screen, 'play');
    assert.equal(finish.status, 'play');
    assert.ok(finish.time > beforeBurst.game.time + .1 && finish.sheep.every(sheep => sheep.status === 'field'),
      'every timed frame advances a full flock');
    samples.push(...burst.map(([, cost]) => cost));
    intervals.push(...burst.slice(1).map(([now], index) => now - burst[index][0]));
  }
  const quantiles = values => {
    values.sort((a, b) => a - b);
    return { p95: values[Math.ceil(values.length * .95) - 1], max: values.at(-1) };
  };
  const timing = { sheep: 80, frames: samples.length, callbackMs: quantiles(samples), intervalMs: quantiles(intervals) };
  console.log(name + ' frame timings ' + JSON.stringify(timing));
  assert.ok(timing.callbackMs.max < 16.7, 'full-flock game callback fits in 16.7 ms');
  return { timing, holdLesson, outrunLesson };
}

const tidy = text => text.normalize('NFC').trim().replace(/\s+/gu, ' ');
const escapePattern = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const copyPattern = copy => new RegExp(`^${tidy(copy).split(/\{\w+\}/).map(escapePattern).join('.+?')}$`, 'iu');
// Which shown strings are English table entries and not Turkish ones.
function englishCopy(tables) {
  assert.deepEqual(Object.keys(tables.en).sort(), Object.keys(tables.tr).sort(), 'English and Turkish have identical keys');
  for (const [key, en] of Object.entries(tables.en)) {
    const tr = tables.tr[key];
    assert.ok(en.trim() && tr.trim(), `${key} has copy in both languages`);
    const fields = copy => [...new Set(copy.match(/\{\w+\}/g))].sort();
    assert.deepEqual(fields(en), fields(tr), `${key} interpolates the same fields`);
  }
  const en = Object.values(tables.en).filter(copy => /[a-z]{2,}/i.test(copy.replace(/\{\w+\}/g, ''))).map(copyPattern);
  const tr = Object.values(tables.tr).map(copyPattern);
  const untranslated = value => en.some(pattern => pattern.test(value)) && !tr.some(pattern => pattern.test(value));
  const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
  const pieces = text => [text, ...text.split(/\s+(?:·|\/)\s+/u), ...Array.from(sentences.segment(text), part => part.segment)];
  return values => [...new Set(values.flatMap(pieces).map(tidy))].filter(untranslated);
}
// Every string a player can see or hear read out: text nodes, labels, and words painted on a canvas.
async function screenCopy(page) {
  return page.evaluate(() => {
    const all = [document.title, ...window.paintedText];
    for (const el of document.querySelectorAll('body *')) {
      if (!el.getClientRects().length || getComputedStyle(el).visibility !== 'visible') continue;
      for (const node of el.childNodes) if (node.nodeType === Node.TEXT_NODE) all.push(node.textContent);
      for (const attr of ['aria-label', 'aria-description', 'alt', 'title', 'placeholder']) {
        if (el.hasAttribute(attr)) all.push(el.getAttribute(attr));
      }
    }
    window.paintedText.clear();
    return all;
  });
}
// The card on top, or the field page, fits the viewport, and no button cuts its label.
async function overflow(page) {
  return page.evaluate(() => {
    const failures = [], epsilon = 2;
    const name = el => el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`;
    const outside = (a, b, min, max) => a < min - epsilon || b > max + epsilon;
    if (document.documentElement.scrollWidth > innerWidth + epsilon) failures.push('document scrolls horizontally');
    const top = document.querySelector('.sheet.on') ?? document.querySelector('.folio');
    for (const el of top.querySelectorAll('*')) {
      if (el instanceof SVGElement && el.ownerSVGElement || !el.getClientRects().length || el.closest('.kit-hint')) continue;
      const rect = el.getBoundingClientRect(), style = getComputedStyle(el);
      if (style.visibility !== 'visible') continue;
      if (outside(rect.left, rect.right, 0, innerWidth)) failures.push(`${name(el)} exceeds viewport width`);
      if (outside(rect.top, rect.bottom, 0, innerHeight)) failures.push(`${name(el)} exceeds viewport height`);
      if (el.clientWidth && el.scrollWidth > el.clientWidth + epsilon && /hidden|clip|auto|scroll/.test(style.overflowX)) {
        failures.push(`${name(el)} clips content horizontally`);
      }
      // Words stay inside the card or the page column, not only inside the viewport.
      if ([...el.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())) {
        const frame = (top.querySelector('.card') ?? top).getBoundingClientRect(), range = document.createRange();
        range.selectNodeContents(el);
        for (const line of range.getClientRects()) {
          if (outside(line.left, line.right, frame.left, frame.right)) failures.push(`${name(el)} words leave their column`);
        }
      }
      if (el instanceof HTMLButtonElement) {
        const range = document.createRange();
        range.selectNodeContents(el);
        for (const childRect of range.getClientRects()) {
          if (outside(childRect.left, childRect.right, rect.left, rect.right)) failures.push(`${name(el)} clips its label`);
        }
      }
    }
    return [...new Set(failures)];
  });
}

// A new player with a Turkish link: every screen of the first evening, the recording switch, and a small phone.
// A first-time player inside the page: it reads only what teach.js pictures and answers with the pictured gesture
// one second later (the naive bot of bots.mjs, through real pointer events). It stops when the evening ends.
function followPictures(page) {
  return page.evaluate(async () => {
    const { cue } = await import('/flock/teach.js');
    const field = document.querySelector('#field');
    let down = false, stroke = null, seen = null, since = 0, flicked = -9, pressing = false;
    const send = (type, x, y) => {
      const r = field.getBoundingClientRect();
      field.dispatchEvent(new PointerEvent(type, {
        pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1,
        clientX: r.left + r.width * x / 360, clientY: r.top + r.height * y / 520, bubbles: true, cancelable: true,
      }));
    };
    const at = { x: 180, y: 400 };
    const go = (x, y) => { send(down ? 'pointermove' : 'pointerdown', x, y); down = true; at.x = x; at.y = y; };
    const lift = () => { if (down) send('pointerup', at.x, at.y); down = false; };
    const timer = setInterval(() => {
      const { game, screen } = window.flockState();
      if (screen !== 'play' || game.status !== 'play') { lift(); if (screen === 'end') clearInterval(timer); return; }
      const now = performance.now() / 1000;
      const picture = cue(game), kind = picture?.kind ?? null;
      if (kind !== seen) { seen = kind; since = now; }
      const shown = now - since >= 1;
      const sheep = game.sheep.filter(s => s.status === 'field');
      if (!sheep.length) return;
      if (kind !== 'hold') pressing = false;
      if (shown && kind === 'circle') { stroke = null; return lift(); }
      if (shown && kind === 'outrun') {
        stroke = null;
        lift();
        if (now - flicked < 2.5) return;
        flicked = now;
        send('pointerdown', game.dog.x, game.dog.y);
        send('pointermove', game.dog.x + picture.dir * 70, game.dog.y - 5);
        send('pointerup', game.dog.x + picture.dir * 70, game.dog.y - 5);
        return;
      }
      if (shown && kind === 'hold') {
        stroke = null;
        if (pressing) return;
        lift();
        go(game.dog.x, game.dog.y);
        go(picture.x, picture.y);
        pressing = true;
        return;
      }
      if (shown && (kind === 'wolf' || kind === 'edge')) { stroke = null; return go(picture.x, picture.y); }
      const low = picture?.from ?? sheep.reduce((a, b) => b.y > a.y ? b : a); // where the dotted line starts
      if (shown && kind === 'bring') {
        const dx = picture.x - low.x, dy = picture.y - low.y, far = Math.hypot(dx, dy) || 1;
        if (!stroke?.along || stroke.done >= 80) {
          lift();
          stroke = { along: true, done: 0, x: Math.min(340, Math.max(20, low.x - 40 * dx / far)), y: Math.min(505, low.y - 40 * dy / far) };
        }
        stroke.x += 2.6 * dx / far;
        stroke.y += 2.6 * dy / far;
        stroke.done += 2.6;
        return go(stroke.x, stroke.y);
      }
      if (!stroke || stroke.along || stroke.y <= 140) { lift(); stroke = { x: low.x, y: Math.min(505, low.y + 40) }; }
      stroke.y -= 2.6;
      go(stroke.x, stroke.y);
    }, 100);
  });
}

async function turkish(browser, profile, name) {
  const report = {};
  for (const size of [profile.viewport, { width: 320, height: 568 }]) {
    const context = await browser.newContext({ ...profile, viewport: size });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    const lab = await answerLab(context, origin);
    await context.addInitScript(() => {
      if (location.protocol !== 'http:') return;
      localStorage.setItem('hf-lab-send-localhost', '1');
      localStorage.setItem('notes.k', 'phone-check');
      window.flockCheckFrames = 0;
      requestAnimationFrame(function countFrame() {
        window.flockCheckFrames++;
        requestAnimationFrame(countFrame);
      });
      window.paintedText = new Set();
      for (const method of ['fillText', 'strokeText']) {
        const paint = CanvasRenderingContext2D.prototype[method];
        CanvasRenderingContext2D.prototype[method] = function (value, ...args) {
          if (this.globalAlpha > 0) window.paintedText.add(String(value));
          return paint.call(this, value, ...args);
        };
      }
    });
    try {
      if (name === 'webkit') {
        await page.goto('about:blank');
        await wakeDisplay(page);
      }
      await page.goto(`${url}?lang=tr&look=pine`);
      await page.bringToFront();
      await waitForScreen(page, 'start');
      const tables = await page.evaluate(async () => (await import('/flock/words.js')).tables);
      const leaked = englishCopy(tables);
      assert.deepEqual(leaked(['Paused', 'Try again', 'Gece Sürüsü', 'Mola']), ['Paused', 'Try again'], 'the English detector finds English and passes Turkish');
      const label = `${size.width}x${size.height}`;
      const capture = async stage => {
        await page.screenshot({ path: join(shots, `flock-${name}-tr-${label}-${stage}.png`) });
        assert.equal(await page.locator('html').getAttribute('lang'), 'tr', `${stage}: document language`);
        assert.deepEqual(await overflow(page), [], `Turkish ${label} ${stage}: content fits the viewport`);
        assert.deepEqual(leaked(await screenCopy(page)), [], `Turkish ${label} ${stage}: no English left`);
      };
      await inViewport(page, '#start .lab-notice', `Turkish ${label}: the recording notice is inside the viewport`);
      await controls(page, ['play', 'lang-start']);
      const clearOfNotes = async id => {
        const [a, b] = await Promise.all([page.locator('#notes-button').boundingBox(), page.locator(`#${id}`).boundingBox()]);
        assert.ok(a && b, 'the tester notes button and the language button are on the page');
        assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
          `Turkish ${label}: #${id} is clear of the tester notes button`);
      };
      await clearOfNotes('lang-start');
      assert.equal(await page.locator('#notes-button').getAttribute('aria-label'), tables.tr.notes);
      assert.equal(await page.locator('#play').textContent(), tables.tr.playEvening.replace('{n}', '1'));
      await capture('1-start');
      assert.equal(lab.tried, 0, 'nothing is sent from the first card');
      await enter(page, name);
      await visibleLesson(page, 'drag');
      await capture('2-field');
      assert.equal(lab.tried, 0, 'nothing is sent before the first touch');
      let input = await steering(page, name);
      await beginner(page, input);
      await sleep(900);
      await capture('3-result');
      const trEnd = (await state(page)).game;
      assert.equal(await page.locator('#stars .why').nth(2).textContent(), `${trEnd.time.toFixed(1)} sn sürdü · en çok ${trEnd.par} sn gerek`, 'the Turkish par star names its threshold');
      assert.match(await page.locator('#end-score').textContent(), / sn sürdü · gün batımına \d+∶\d\d$/, 'the Turkish result names the time taken and the light left');
      const run = await sentRun(lab, 'won');
      assert.equal(run.data.start.lang, 'tr');
      assert.equal(run.data.start.level, 1);
      if (size.height < 600) {
        // Let the light run out once: the other ending of an evening.
        await page.tap('#retry');
        await waitForScreen(page, 'play');
        const field = await page.locator('#field').boundingBox();
        await page.locator('#field').tap({ position: { x: field.width * .9, y: field.height * .95 } });
        await page.waitForFunction(() => window.flockState().screen === 'end', null, { timeout: 75000, polling: 200 });
        const night = await state(page);
        assert.equal(night.game.status, 'lost');
        assert.equal(night.game.lost, 0, 'no sheep was lost: the light ran out');
        await sleep(700);
        await capture('3a-dark');
        assert.equal(await page.locator('#end-title').textContent(), tables.tr.night);
        assert.ok(await page.locator('#next').isHidden(), 'no next evening after a loss');
        assert.ok(await page.locator('#retry').evaluate(button => button.classList.contains('primary') && document.activeElement === button),
          'Try again is the main, focused button after a loss');
        const dark = await sentRun(lab, 'dark');
        assert.equal(dark.data.summary.home, night.game.home);
        await page.tap('#end-evenings');
        await waitForScreen(page, 'evenings');
        await page.getByRole('button', { name: tables.tr.eveningShort.replace('{n}', '2'), exact: true }).tap();
      } else await page.tap('#next');
      await waitForScreen(page, 'play');
      await readyToPaint(page, name);
      assert.equal((await state(page)).game.level, 2);
      assert.equal((await state(page)).picture, 'bring', 'evening 2 pictures where the flock goes');
      await capture('4-evening-2');
      await page.tap('#pause');
      await waitForScreen(page, 'paused');
      await controls(page, ['resume', 'evenings', 'sound', 'lang-pause']);
      await clearOfNotes('lang-pause');
      await capture('5-pause');
      if (size.height < 600) {
        // The last evening, played to its end by following only what the field pictures.
        await page.evaluate(() => {
          const save = JSON.parse(localStorage.getItem('night-flock-2:save'));
          localStorage.setItem('night-flock-2:save', JSON.stringify({ ...save, unlocked: 20 }));
        });
        await page.goto(`${url}?lang=tr`);
        await waitForScreen(page, 'start');
        await enter(page, name);
        await page.tap('#pause');
        await page.tap('#evenings');
        await page.getByRole('button', { name: tables.tr.eveningShort.replace('{n}', '20'), exact: true }).tap();
        await waitForScreen(page, 'play');
        await followPictures(page);
        await sleep(2500);
        await page.screenshot({ path: join(shots, `flock-${name}-tr-${label}-6a-evening-20-line.png`) });
        await page.waitForFunction(() => window.flockState().screen === 'end', null, { timeout: 140000, polling: 200 });
        const last = await state(page);
        assert.equal(last.game.status, 'won', `following the pictures wins evening 20: ${last.game.home}/${last.game.sheep.length} home, ${last.game.lost} lost at ${last.game.time.toFixed(1)} s`);
        await sleep(900);
        await capture('7-finale');
        assert.ok(await page.locator('#end').evaluate(card => card.classList.contains('finale')));
        // The all-home finale is for 80 of 80; a fold shut with sheep still out keeps the finale card and tells the count.
        const out = last.game.sheep.length - last.game.home;
        assert.equal(await page.locator('#end-title').textContent(), out ? tables.tr.shut : tables.tr.finale);
        assert.equal(await page.locator('#end-line').textContent(), out
          ? tables.tr.shutLine.replace('{home}', last.game.home).replace('{total}', last.game.sheep.length).replace('{out}', out) : tables.tr.finaleLine);
        assert.match(await page.locator('#end-score').textContent(), /★ \d+ \/ 60/);
        assert.equal(await page.locator('#next').textContent(), tables.tr.endless);
        const final = await sentRun(lab, 'won', 2);
        assert.equal(final.data.start.level, 20);
        report.finale = { seconds: last.game.time, home: last.game.home };
        await page.tap('#end-evenings');
        await waitForScreen(page, 'evenings');
        await page.getByRole('button', { name: tables.tr.eveningShort.replace('{n}', '2'), exact: true }).tap();
        await waitForScreen(page, 'play');
        await page.tap('#pause');
        await waitForScreen(page, 'paused');
      }
      // Recording off: the notice says so, and the next evening sends nothing.
      const sentBefore = lab.sent.length;
      await page.locator('#paused .lab-toggle input').uncheck();
      assert.equal(await page.evaluate(() => localStorage.getItem('hf-lab-recording-off')), '1');
      assert.equal(await page.evaluate(() => localStorage.getItem('hf-lab-player')), null, 'switching off forgets the player number');
      assert.equal(tidy(await page.locator('#start .lab-notice').evaluate(p => p.firstChild.data)), tables.tr.recordingOff);
      await page.tap('#evenings');
      await waitForScreen(page, 'evenings');
      await capture('6-map');
      await page.getByRole('button', { name: tables.tr.eveningShort.replace('{n}', '1'), exact: true }).tap();
      await waitForScreen(page, 'play');
      input = await steering(page, name);
      await beginner(page, input);
      await sleep(600);
      assert.equal(lab.sent.length, sentBefore, 'no record leaves with recording off');
      assert.equal((await state(page)).recording, false);
      // The switch on the pause card changes the words in place and keeps the link consistent.
      await page.tap('#retry');
      await waitForScreen(page, 'play');
      await page.tap('#pause');
      await waitForScreen(page, 'paused');
      await page.tap('#lang-pause');
      assert.equal(await page.locator('html').getAttribute('lang'), 'en');
      assert.equal(await page.locator('#pause-title').textContent(), tables.en.paused);
      assert.equal(new URL(page.url()).searchParams.get('lang'), 'en');
      assert.deepEqual(await overflow(page), [], `English ${label} pause card fits`);
      await page.goto(url);
      await waitForScreen(page, 'start');
      assert.equal(await page.locator('html').getAttribute('lang'), 'en', 'the chosen language is remembered without the link');
      assert.deepEqual(await overflow(page), [], `English ${label} first card fits`);
      await page.screenshot({ path: join(shots, `flock-${name}-en-${label}-1-start.png`) });
      assert.deepEqual(errors, [], 'browser errors in the Turkish pass');
      report[label] = { runs: runs(lab).length };
    } finally {
      await context.close();
    }
  }
  return report;
}

async function run({ name, engine, device }) {
  const profile = devices[device];
  const browser = await engine.launch({ timeout: 45000 });
  try {
    const context = await browser.newContext(profile);
    const page = await context.newPage();
    const errors = [];
    const outside = [];
    const telemetry = [];
    const assets = new Set();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
    page.on('requestfailed', request => errors.push(`failed ${request.url()}: ${request.failure()?.errorText}`));
    page.on('websocket', socket => telemetry.push(`WebSocket ${socket.url()}`));
    await context.route('**/*', async route => {
      const request = route.request();
      const { pathname, origin: requestOrigin } = new URL(request.url());
      if (requestOrigin === labOrigin) return route.fallback();
      if (requestOrigin !== origin) {
        outside.push(request.url());
        return route.abort();
      }
      if (request.method() !== 'GET' || !allowed(pathname)) {
        telemetry.push(`${request.method()} ${pathname}`);
        return route.abort();
      }
      assets.add(pathname);
      return route.continue();
    });
    const lab = await answerLab(context, origin);
    await context.addInitScript(() => {
      if (location.protocol !== 'http:') return;
      localStorage.setItem('hf-lab-send-localhost', '1');
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = callback => {
        if (callback.name !== 'frame') return raf(callback);
        return raf(now => {
          const start = performance.now();
          callback(now);
          if (window.frameProbe) window.frameProbe.push([now, performance.now() - start]);
        });
      };
      window.flockCheckFrames = 0;
      window.flockGuideDraws = 0;
      window.flockGuideMinAlpha = 1;
      const setLineDash = CanvasRenderingContext2D.prototype.setLineDash;
      CanvasRenderingContext2D.prototype.setLineDash = function (segments) {
        if (this.canvas.id === 'field' && segments[0] === 1 && segments[1] === 6) {
          window.flockGuideDraws++;
          window.flockGuideMinAlpha = Math.min(window.flockGuideMinAlpha, this.globalAlpha);
        }
        return setLineDash.call(this, segments);
      };
      requestAnimationFrame(function countFrame() {
        window.flockCheckFrames++;
        requestAnimationFrame(countFrame);
      });
      window.flockCheckPointers = [];
      let pressedAt;
      document.addEventListener('pointerdown', event => {
        if (event.target.id !== 'field') return;
        window.flockCheckPointers.push([event.pointerType, event.isTrusted, event.isPrimary]);
        if (event.isPrimary && event.isTrusted) pressedAt = event.timeStamp;
      }, { capture: true });
      document.addEventListener('pointerup', event => {
        if (event.target.id === 'field' && event.isPrimary && event.isTrusted) {
          window.flockFlickDuration = event.timeStamp - pressedAt;
        }
      }, { capture: true });
    });
    // The first WebKit viewport can stall before its first animation frame on this host.
    if (name === 'webkit') {
      await page.goto('about:blank');
      await wakeDisplay(page);
    }
    // The kit's styled notices have no link to relabel; until 2026-12-02 they stopped the game before its first card.
    for (const variant of ['b', 'quiet']) {
      const before = errors.length;
      await page.goto(`${url}?notice=${variant}`);
      await waitForScreen(page, 'start');
      assert.deepEqual(errors.slice(before), [], `notice=${variant} reaches the first card with no page errors`);
    }
    // The daily link (from /today/) opens on the first card with the day's field: until 2026-12-02 it skipped the card
    // and its recording notice. Play starts the daily.
    await page.goto(`${url}?daily=1`);
    await waitForScreen(page, 'start');
    await inViewport(page, '#start .lab-notice', 'the daily link shows the recording notice before play');
    assert.equal((await state(page)).mode, 'daily', 'the daily link prepares the daily');
    const linkedSeed = (await state(page)).game.seed;
    await enter(page, name);
    assert.equal((await state(page)).mode, 'daily', 'Play on the daily link starts the daily');
    assert.equal((await state(page)).game.seed, linkedSeed, 'Play keeps the daily seed');
    // A daily left for a campaign evening from the map is recorded as the daily it was (until 2026-12-02 its summary
    // took the new mode).
    const linked = (await state(page)).game, dailyInput = await steering(page, name);
    await dailyInput.down(1, linked.dog.x, linked.dog.y);
    await dailyInput.up(1);
    await selectEvening(page, 1);
    const leftDaily = await sentRun(lab, 'left');
    assert.equal(leftDaily.data.summary?.mode, 'daily', 'the abandoned daily keeps its mode in the summary');
    lab.sent.length = 0; lab.tried = 0; // the first-visit checks below start from nothing sent
    await page.evaluate(() => localStorage.clear());
    await page.goto(url);
    await page.bringToFront();
    await waitForScreen(page, 'start');
    await controls(page, ['play', 'lang-start']);
    await inViewport(page, '#start .lab-notice', 'the recording notice is on the first card, inside the viewport');
    assert.equal((await state(page)).recording, true, 'recording is allowed once the notice is on the page');
    await page.screenshot({ path: join(shots, `flock-${name}-00-start.png`) });
    await enter(page, name);
    await controls(page, ['pause']);
    await sleep(3300);
    const initial = await state(page);
    assert.equal(initial.mode, 'campaign');
    assert.equal(initial.game.level, 1, 'a fresh save opens evening 1');
    assert.equal(initial.game.sheep.length, 12, 'evening 1 starts with twelve sheep');
    assert.equal(initial.game.time, 0, 'the evening starts on first input');
    assert.equal(initial.saved.unlocked, 1);
    assert.ok(await page.evaluate(() => {
      const status = document.querySelector('.field-status').getBoundingClientRect();
      return status.bottom <= innerHeight && document.querySelector('header').getBoundingClientRect().top >= 0;
    }), 'the opening field and status fit the portrait viewport');
    assert.ok(await page.evaluate(() => window.flockGuideDraws > 0 && window.flockGuideMinAlpha >= 0.62),
      'the uphill route remains visible through the animated hand cycle');
    await screenshot(page, name, '01-first-evening');
    const idleHintOffset = await rotateIdleHint(page, name);
    assert.equal(lab.tried, 0, 'nothing is sent before the first touch on the field');
    assert.equal(await page.evaluate(() => localStorage.getItem('hf-lab-player')), null, 'no player number before the first run');
    let input = await steering(page, name);
    // A still press on the fold is not a drive: until the first uphill drag the dog waits (2026-12-02: it won 3 stars).
    await input.down(1, 180, 118);
    await sleep(900);
    const still = await state(page);
    await input.up(1);
    assert.ok(still.game.dog.y > 400 && still.game.home === 0, `a still press on the fold leaves the dog at the start (y ${still.game.dog.y.toFixed(0)})`);
    const first = await beginner(page, input);
    const firstRun = await sentRun(lab, 'won');
    assert.equal(firstRun.data.start.level, 1, 'the run names its evening');
    assert.equal(firstRun.data.start.mode, 'campaign');
    assert.equal(firstRun.data.summary.home, 12, 'the run summary counts the fold');
    assert.equal(firstRun.data.summary.stars, 3);
    await controls(page, ['next', 'retry', 'end-evenings']);
    await screenshot(page, name, '02-first-result');
    const won = await state(page);
    assert.equal(won.saved.unlocked, 2, 'winning evening 1 unlocks evening 2');
    assert.equal((await stored(page)).unlocked, 2);
    assert.ok(await page.locator('#stars').isVisible(), 'result explains the star awards');
    const openingStars = await page.evaluate(() => JSON.parse(localStorage.getItem('night-flock-2:stars'))[1]);
    assert.equal(openingStars, 7, 'the calm, quick opening drive earns all three stars');
    await page.tap('#retry');
    const slow = await beginner(page, input, 10);
    const lateDrive = (await state(page)).game;
    assert.ok(slow.seconds > lateDrive.par && lateDrive.minCalm >= .78);
    assert.equal(await page.locator('#stars .earned').count(), 2, 'a safe, calm drive after par earns two stars');
    assert.ok(!await page.locator('#stars .earned').filter({ hasText: 'Under par' }).count());
    assert.equal((await state(page)).stars[1], 7, 'replaying after par preserves the earlier time star');
    await page.tap('#retry');
    const retried = await state(page);
    assert.equal(retried.game.level, 1, 'retry keeps the current evening');
    assert.equal(retried.game.home, 0, 'retry resets arrivals');
    assert.equal(retried.game.time, 0, 'retry waits for input');
    const field = await page.locator('#field').boundingBox();
    await page.locator('#field').tap({ position: { x: field.width / 2, y: field.height * 414 / 520 } });
    const afterTap = await state(page);
    assert.ok(afterTap.game.started && !afterTap.pressed, 'a brief touch starts the field without a held gesture');
    const guideDraws = await page.evaluate(() => window.flockGuideDraws);
    await page.waitForFunction(n => window.flockGuideDraws > n + 1, guideDraws, { polling: 50, timeout: 5000 });
    await screenshot(page, name, '02a-guide-after-tap');
    const secondaryAt = await pauseAndRelease(page, input, name);
    const afterWrongDrag = await page.evaluate(() => window.flockGuideDraws);
    await page.waitForFunction(n => window.flockGuideDraws > n + 1, afterWrongDrag, { polling: 50, timeout: 5000 });
    await screenshot(page, name, '02b-guide-after-sideways-drag');
    const dog = (await state(page)).game.dog;
    await input.down(1, dog.x, dog.y);
    await input.move(1, dog.x, dog.y - 33);
    await input.up(1);
    const afterUphill = await page.evaluate(() => window.flockGuideDraws);
    await readyToPaint(page, name);
    assert.equal(await page.evaluate(() => window.flockGuideDraws), afterUphill, 'the guide stops after an uphill drag');
    const pointers = await page.evaluate(() => window.flockCheckPointers);
    assert.ok(pointers.some(([type, trusted, primary]) => type === (name === 'webkit' ? 'mouse' : 'touch') && trusted && primary),
      'primary steering uses trusted browser input');
    assert.ok(pointers.some(([type, trusted, primary]) => type === 'touch' && trusted === (name === 'chromium') && !primary),
      'a distinct non-primary touch reached the field');
    const landscape = await rotateDuringSteering(page, input, name);

    await page.locator('#field').tap();
    const leaving = await state(page);
    assert.ok(leaving.game.time > 0, 'leaving interrupts a running evening');
    await page.goto(new URL('check-away.html', url).href);
    await page.goBack();
    await readyToPaint(page, name);
    const returned = await state(page);
    assert.ok(returned.screen === 'paused' || returned.screen === 'start' && returned.game.level === 2 && returned.game.time === 0,
      'browser Back restores a paused field or reloads the highest unlocked evening');
    if (returned.screen === 'paused') await page.tap('#resume');
    else await enter(page, name);
    if (!(await state(page)).game.started) await page.locator('#field').tap();
    assert.ok((await state(page)).game.time > 0, 'reload interrupts a running evening');

    await page.evaluate(() => localStorage.setItem('notes.k', 'phone-check'));
    await page.reload();
    await waitForScreen(page, 'start');
    assert.equal(await page.locator('#play').textContent(), 'Play · Evening 2', 'the first card names the evening it opens');
    await enter(page, name);
    assert.equal((await state(page)).game.level, 2, 'reload opens the highest unlocked evening');
    assert.equal((await state(page)).game.time, 0, 'reload clears the in-progress clock');
    await feedbackLayout(page, name);
    await page.tap('#pause');
    await waitForScreen(page, 'paused');
    const soundOn = (await state(page)).saved.sound;
    await page.tap('#sound');
    assert.equal((await stored(page)).sound, !soundOn, 'sound preference saves');
    await page.tap('#evenings');
    await waitForScreen(page, 'evenings');
    await controls(page, ['endless', 'daily', 'back']);
    assert.match(await page.getByRole('button', {name: 'Evening 1', exact: true}).getAttribute('aria-description'), /3 of 3/);
    assert.equal(await page.locator('#levels button').count(), 20, 'all valley evenings appear on the map');
    assert.equal(await page.locator('#levels button:enabled').count(), 2, 'the menu offers the two unlocked evenings');
    await screenshot(page, name, '04-evenings');
    await setDailyDate(page, '2026-12-01T23:59:00Z');
    await page.tap('#daily');
    await waitForScreen(page, 'play');
    const daily = await state(page);
    assert.equal(daily.mode, 'daily');
    assert.equal(daily.saved.unlocked, 2);
    await screenshot(page, name, '04a-daily');
    await page.tap('#pause');
    await page.tap('#evenings');
    await page.tap('#daily');
    const sameDaily = await state(page);
    assert.equal(sameDaily.game.seed, daily.game.seed, 'retrying the daily keeps the same seed');
    assert.deepEqual(sameDaily.game.sheep, daily.game.sheep, 'daily starts with the same flock');
    assert.equal(daily.game.level, 4);
    const dailyResult = await finishLesson(page, await steering(page, name));
    assert.equal(dailyResult.home, daily.game.sheep.length);
    assert.ok(await page.locator('#shareDay').isVisible(), 'Share today on the daily end card');
    await assertTomorrow(page, true);
    // Each time says what it measures, and each star says what earns it (2026-11-30: "59.5 s / 19 s par" beside a 1∶11 clock).
    const end = (await state(page)).game, took = end.time.toFixed(1), left = Math.max(0, Math.ceil(end.limit - end.time));
    assert.match(await page.locator('#end-score').textContent(), new RegExp(` · Took ${took.replace('.', '\\.')} s · ${Math.floor(left / 60)}∶${String(left % 60).padStart(2, '0')} until dark$`), 'the time taken and the time until dark (the round clock) are named');
    assert.deepEqual(await page.locator('#stars .why').allTextContents(), [
      `${end.home} of ${end.sheep.length} home · needs all`,
      `Lowest calm ${Math.floor(end.minCalm * 100 + 1e-9)}% · needs 78%+`,
      `Took ${took} s · needs ${end.par} s or less`,
    ], 'each star names its threshold and the evening against it');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('#stars .star')].every(s => { const r = s.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })), 'the three stars fit across the card');
    const afterDaily = await state(page);
    assert.equal(afterDaily.saved.unlocked, 2, 'a high daily clear cannot unlock a campaign evening');
    assert.equal(afterDaily.stars[daily.game.level], undefined, 'daily stars are separate from the campaign');
    const dailyRecord = await page.evaluate(() => JSON.parse(localStorage.getItem('night-flock-2:daily')));
    assert.equal(dailyRecord.date, '2026-12-01');
    assert.ok(dailyRecord.stars & 1, 'daily record includes the no-loss star');
    await page.tap('#end-evenings');
    assert.match(await page.locator('#record').textContent(), /Daily [1-3]\/3/);
    await setDailyDate(page, '2026-12-02T00:01:00Z');
    await page.tap('#daily');
    assert.notEqual((await state(page)).game.seed, daily.game.seed, 'UTC midnight brings a different daily');
    await page.tap('#pause');
    await page.tap('#evenings');
    await setDailyDate(page, null);
    // Fix the single random draw that chooses the run seed for the playback.
    // The game simulates both waves normally from that seed and pointer input.
    await page.evaluate(() => {
      Object.defineProperty(crypto, 'getRandomValues', { configurable: true, value: array => {
        delete crypto.getRandomValues;
        array[0] = (1 - 2654435761) >>> 0;
        return array;
      } });
    });
    await page.tap('#endless');
    await waitForScreen(page, 'play');
    const endless = await state(page);
    assert.equal(endless.mode, 'endless');
    assert.equal(endless.wave, 1);
    assert.equal(endless.game.seed, 1, 'the endless playback uses the known seed');
    assert.equal(endless.game.sheep.length, 32, 'the first endless field has 32 sheep');
    await screenshot(page, name, '05-endless-field');
    input = await steering(page, name);
    const firstWave = await playWave(page, input, 0, true);
    await controls(page, ['next', 'retry', 'end-evenings']);
    await screenshot(page, name, '06-endless-first-result');
    await page.tap('#next');
    const second = await state(page);
    assert.equal(second.mode, 'endless');
    assert.equal(second.wave, 2);
    assert.equal(second.game.sheep.length, 36, 'the second wave adds four sheep');
    assert.equal(second.game.home, 0, 'the second wave starts with an empty fold');
    assert.equal(second.saved.best, 32, 'the endless count survives the change of wave');
    const secondWave = await playWave(page, input, 32, false);
    await page.tap('#pause');
    await waitForScreen(page, 'paused');
    const bestBeforeReload = (await state(page)).saved.best;
    await page.reload();
    await enter(page, name);
    assert.equal((await state(page)).saved.best, bestBeforeReload, 'endless best survives reload');
    assert.deepEqual(await stored(page), {
      v: 1, unlocked: 2, best: bestBeforeReload, sound: !soundOn, played: true,
    }, 'compatible save shape and persisted values');
    await page.tap('#pause');
    await page.tap('#evenings');
    assert.match(await page.locator('#record').textContent(), new RegExp(`\\b${bestBeforeReload}\\b`),
      'the menu displays the persisted endless best');

    // A progressed save opens evening ten for the second look and wolf warning.
    await page.evaluate(key => {
      const save = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ ...save, unlocked: 10 }));
    }, saveKey);
    await page.goto(`${url}?look=heather`);
    await enter(page, name);
    const late = (await state(page)).game;
    assert.equal(late.level, 10);
    assert.equal(late.seed, 10);
    assert.equal(late.sheep.length, 60);
    input = await steering(page, name);
    await input.down(1, late.dog.x, late.dog.y);
    await input.up(1);
    await page.waitForFunction(() => window.flockState().game.wolf?.phase === 'eyes', null, { polling: 30 });
    const warningAt = (await state(page)).game.time;
    await screenshot(page, name, '07-heather-wolf');
    const newFields = await valleyChecks(page, name);
    assert.ok(assets.has('/notes/button.js'), 'the real notes button was served');
    // The old ?look=heather link becomes the look setting, and the runs after it say so (options in every run's start).
    assert.ok(runs(lab).some(r => r.data.start?.look === 'heather') && runs(lab).filter(r => r.data.start).at(-1).data.start.look === 'heather', 'the old look link is kept as the look setting');
    assert.ok(runs(lab).filter(r => r.data.start || r.data.outcome !== 'between-runs' && r.data.events?.some(e => e.type !== 'setting')).every(r => Number.isInteger(r.data.start?.level) && typeof r.data.start.mode === 'string'
      && ['look', 'pace', 'press', 'aim'].every(k => typeof r.data.start[k] === 'string')),
      'every recorded run names its evening, mode and options: ' + JSON.stringify(runs(lab).filter(r => !r.data.start).map(r => [r.data.outcome, r.data.part, r.data.final, (r.data.events ?? []).map(e => e.type)])));
    assert.ok(runs(lab, 'left').length > 0, 'an evening abandoned from the map is recorded as left');
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('night-flock:'))), [],
      'the original flock keeps its own storage namespace');
    assert.deepEqual(errors, [], 'browser errors');
    assert.deepEqual(outside, [], 'external requests');
    assert.deepEqual(telemetry, [], 'telemetry requests');
    console.log(JSON.stringify({ browser: name, device, first, slow, secondaryAt, landscape, idleHintOffset, firstWave, secondWave, bestBeforeReload, warningAt, dailySeed: daily.game.seed, dailyResult, dailyStars: dailyRecord.stars, newFields,
      errors: errors.length, externalRequests: outside.length, telemetry: telemetry.length, runsSent: runs(lab).length }));
    await context.close();
    const words = await turkish(browser, profile, name);
    console.log(JSON.stringify({ browser: name, words }));
  } finally {
    await browser.close();
  }
}

try {
  for (const profile of profiles) {
    if (only || process.argv[2] && process.argv[2] !== profile.name) continue;
    try {
      await run(profile);
    } catch (error) {
      process.exitCode = 1;
      console.error(profile.name, error);
    }
  }
  // Keys only (kit/keys.js): Tab to Play and to the field; Up moves the dog's mark and starts the evening, H holds.
  if (process.argv[2] !== 'webkit' && !only) try { await keyPlay(chromium, url, async page => {
    await tabTo(page, '#play'); await page.keyboard.press('Enter'); await tabTo(page, '#field', { back: true }); await keyShown(page, '#field');
    const dog = () => page.evaluate(() => ({ ...flockState().game.dog, started: flockState().game.started })), d0 = await dog();
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
    await page.waitForFunction(d => { const g = flockState().game; return g.started && Math.hypot(g.dog.x - d.x, g.dog.y - d.y) > 5; }, d0);
    // After an arrow the dog has a marker; Q and E still send it round (2026-12-15 playtest: the marker cancelled the circle).
    for (const key of ['q', 'e']) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(60); await page.keyboard.press(key); await page.waitForTimeout(120);
      assert.equal(await page.evaluate(() => flockState().game.dog.mode), 'outrun', `${key} after an arrow circles the flock`); await page.waitForTimeout(900); }
  }); console.log('ok   flock by keys'); } catch (error) { process.exitCode = 1; console.error('keys', error); }
  // Tester features, 2026-12-22 (lab-mj3n): send by tap or click, the outrun arcs for Q and E, the cross-gate lines.
  const seeded = unlocked => `localStorage.setItem('${saveKey}', JSON.stringify({ v: 1, unlocked: ${unlocked}, best: 0, sound: false, played: true }))`;
  const phone = async (init, play, viewport = { width: 360, height: 740 }) => {
    const browser = await chromium.launch({ headless: true });
    try {
      const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      await context.route(/^https:\/\//, route => route.abort());
      if (init) await context.addInitScript(init);
      const page = await context.newPage(), errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.goto(url, { waitUntil: 'load' });
      await play(page);
      assert.deepEqual(errors, [], 'no page errors');
    } finally { await browser.close(); }
  };
  const at = async (page, x, y) => { const b = await page.locator('#field').boundingBox(); return [b.x + b.width * x / 360, b.y + b.height * y / 520]; };
  const near = (a, b, d) => Math.hypot(a.x - b.x, a.y - b.y) <= d;
  // A real key press, and the dog's mode read by a listener that runs right after the game's own: an outrun that was
  // never whistled cannot pass, and one that ended before the next read cannot fail.
  const realKey = async (page, key) => {
    await page.evaluate(() => { window.flockCheckMode = null; addEventListener('keydown', () => { window.flockCheckMode = flockState().game.dog.mode; }, { once: true }); });
    await page.keyboard.press(key);
    return page.evaluate(() => window.flockCheckMode);
  };
  // A key and the state it leaves, read in the same turn of the page: a slow machine cannot let the outrun end in between.
  const keyNow = (page, key) => page.evaluate(key => { document.getElementById('field').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); return flockState(); }, key);
  if (process.argv[2] !== 'webkit' && !only) try {
    // Evening 1 keeps its rule: before the first uphill drag a tap on the fold sends nothing; a tap beside the dog does.
    await phone(null, async page => {
      await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
      assert.equal(await page.locator('#start-gate').isHidden(), true, 'evening 1 has no cross-gate line');
      const d0 = (await state(page)).game.dog;
      await page.touchscreen.tap(...await at(page, 180, 130));
      await page.waitForTimeout(500);
      let now = await state(page);
      assert.equal(now.target, null, 'evening 1: a tap on the fold leaves no mark before the first drag');
      assert.ok(near(now.game.dog, d0, 3), 'evening 1: a tap on the fold does not send the dog');
      await page.touchscreen.tap(...await at(page, d0.x + 70, d0.y - 4));
      await page.waitForFunction(x => Math.abs(flockState().game.dog.x - x) < 6, d0.x + 70, { polling: 50 });
    });
    console.log('ok   flock tap on evening 1 keeps the drag lesson');
    await phone(seeded(2), async page => {
      await waitForScreen(page, 'start');
      assert.match(await page.locator('#start-gate').innerText(), /cross-gate/, 'evening 2 names its cross-gate on the first card');
      await page.tap('#play'); await waitForScreen(page, 'play');
      const keep = () => page.evaluate(() => ['night-flock-2:save', 'night-flock-2:stars', 'night-flock-2:daily'].map(k => localStorage.getItem(k)));
      const before = await keep();
      // A tap: the mark stays, nothing is pressed, and the dog runs on to it.
      const spot = { x: 70, y: 470 };
      await page.touchscreen.tap(...await at(page, spot.x, spot.y));
      await page.waitForTimeout(80);
      let now = await state(page);
      assert.ok(now.game.started && !now.pressed && now.target && near(now.target, spot, 4), 'a tap leaves its mark after the finger lifts: ' + JSON.stringify(now.target));
      assert.ok(now.fx.includes('send'), 'a tap answers with its own feedback name');
      await page.waitForFunction(p => Math.hypot(flockState().game.dog.x - p.x, flockState().game.dog.y - p.y) < 6, spot, { polling: 50 });
      // A mouse click does the same.
      const click = { x: 290, y: 480 };
      await page.mouse.click(...await at(page, click.x, click.y));
      await page.waitForFunction(p => Math.hypot(flockState().game.dog.x - p.x, flockState().game.dog.y - p.y) < 6, click, { polling: 50 });
      // The click gave the field the keys (2026-12-22: Q and E did nothing for a player who had only clicked).
      assert.equal((await state(page)).byKeys, false);
      assert.equal(await realKey(page, 'q'), 'outrun', 'Q sends the dog on its outrun after a mouse click on the field');
      assert.equal((await state(page)).byKeys, true);
      assert.equal(await page.evaluate(() => document.querySelector('.kit-keys')?.classList.contains('on') ?? false), false, 'a click does not bring up the key line');
      await page.waitForFunction(() => flockState().game.dog.mode !== 'outrun', null, { polling: 50 });
      // A drag still ends where it lifts: no mark is left and the dog stops short.
      await page.mouse.move(...await at(page, 280, 480)); await page.mouse.down();
      await page.mouse.move(...await at(page, 60, 480), { steps: 4 }); await page.waitForTimeout(350); await page.mouse.up();
      await page.waitForTimeout(120);
      now = await state(page);
      assert.equal(now.target, null, 'a drag leaves no mark when it lifts');
      assert.ok(now.game.dog.x > 75, 'the dog stops where the drag lifted: ' + now.game.dog.x);
      // Out and back inside a quarter of a second is a drag, however near it ends; so is a short deliberate drag.
      for (const [name, legs] of [['a drag out and back', [[220, 480], [290, 480]]], ['a six-unit drag', [[292, 480], [294, 480], [296, 480]]]]) {
        const from = (await state(page)).game.dog;
        await page.mouse.move(...await at(page, 290, 480)); await page.mouse.down();
        for (const [x, y] of legs) await page.mouse.move(...await at(page, x, y), { steps: 3 });
        await page.mouse.up();
        await page.waitForTimeout(120);
        now = await state(page);
        assert.equal(now.target, null, name + ' is not a tap: no mark is left');
        assert.ok(now.fx.filter(f => f === 'send').length === 2, name + ' sends nothing: ' + now.fx.filter(f => f === 'send').length);
      }
      assert.deepEqual(await keep(), before, 'taps write nothing to the save, the stars or the daily');
      // Taps alone bring sheep to the closed cross-gate; with the dog standing there, the line under the field says what opens it.
      for (let i = 0; i < 160 && (await state(page)).picture !== 'hold'; i++) {
        const { game } = await state(page), field = game.sheep.filter(s => s.status === 'field');
        const low = field.reduce((a, s) => s.y > a.y ? s : a);
        await page.touchscreen.tap(...await at(page, Math.min(300, Math.max(60, low.x)), Math.min(500, low.y + 26)));
        await page.waitForTimeout(250);
      }
      assert.equal((await state(page)).picture, 'hold', 'taps alone bring sheep to the cross-gate');
      await page.waitForFunction(() => /beside the gate/.test(document.getElementById('remark').textContent), null, { timeout: 8000 });
      assert.match(await page.locator('#remark').innerText(), /keep still/, 'the gate line names the press');
      await inViewport(page, '#remark', 'the gate line');
      await inViewport(page, '#field-map', 'the valley map link beside the gate line');
      // The lie-down press opens it, and the open gate names the wolf that was waiting.
      const gate = (await state(page)).game.terrain.gate;
      await page.mouse.move(...await at(page, gate.x, gate.y + 57)); await page.mouse.down();
      await page.waitForFunction(() => flockState().game.terrain.gate.open, null, { timeout: 20000, polling: 50 });
      await page.mouse.up();
      assert.match(await page.locator('#remark').innerText(), /wolf/, 'the open gate says the wolf is next');
    });
    console.log('ok   flock tap and click send the dog; cross-gate lines');
  } catch (error) { process.exitCode = 1; console.error('tap', error); }
  if (process.argv[2] !== 'webkit' && !only) try {
    // Tap set to "Stops on release": a tap leaves no mark and the dog stops when the finger lifts, as before the feature.
    await phone(seeded(2) + `; localStorage.setItem('flock:set:tap', 'stop')`, async page => {
      await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
      const d0 = (await state(page)).game.dog;
      await page.touchscreen.tap(...await at(page, 70, 470));
      await page.waitForTimeout(400);
      const now = await state(page);
      assert.equal(now.options.tap, 'stop');
      assert.equal(now.target, null, 'stops on release: a tap leaves no mark');
      assert.ok(Math.hypot(now.game.dog.x - d0.x, now.game.dog.y - d0.y) < 40 && !near(now.game.dog, { x: 70, y: 470 }, 30), 'stops on release: the dog does not run on: ' + JSON.stringify(now.game.dog));
      assert.ok(!now.fx.includes('send'));
      // The setting is offered in Options with both choices.
      await page.tap('#pause'); await page.tap('#options-open');
      assert.deepEqual(await page.locator('[data-setting="tap"] button').allInnerTexts(), ['Sends the dog', 'Stops on release']);
      assert.equal(await page.locator('[data-setting="tap"] button.on').innerText(), 'Stops on release');
    });
    console.log('ok   flock tap setting: stops on release');
    // One rule for the keys: with Pause focused (Tab, not pressed) and the field clicked, Q still whistles; Enter on
    // Pause still pauses. Reached from the map, a later evening takes the keys the same way and shows its arc.
    await keyPlay(chromium, url, async page => {
      await page.click('#play'); await waitForScreen(page, 'play');
      await page.locator('#pause').focus();
      await page.mouse.click(...await at(page, 290, 480));
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'pause', 'the click leaves Pause focused');
      await page.waitForFunction(() => flockState().game.dog.mode === 'run' && flockState().game.started);
      assert.equal(await realKey(page, 'q'), 'outrun', 'Q whistles while a button holds the focus');
      await page.waitForFunction(() => flockState().game.dog.mode !== 'outrun', null, { polling: 50 });
      assert.equal(await realKey(page, 'ArrowLeft'), 'run');
      assert.ok((await state(page)).target, 'an arrow sets the mark while a button holds the focus');
      await page.keyboard.press('Enter');
      await waitForScreen(page, 'paused');
      // By keys so far; the mouse picks evening 3 on the map. The arc shows, and its key acts, focus wherever it is.
      await page.click('#evenings');
      await page.getByRole('button', { name: 'Evening 3', exact: true }).click();
      await waitForScreen(page, 'play');
      const there = await state(page);
      assert.equal(there.arcs.length, 1, 'the arc shows on the evening picked by mouse');
      assert.equal(await realKey(page, there.arcs[0].key.toLowerCase()), 'outrun', 'the key the arc names acts there');
      // Nothing is taken from a text field.
      await page.waitForFunction(() => flockState().game.dog.mode !== 'outrun', null, { polling: 50 });
      await page.evaluate(() => { const i = document.createElement('input'); i.id = 'probe'; document.body.append(i); i.focus(); });
      assert.equal(await realKey(page, 'q'), 'run', 'Q typed into a text field is not a whistle');
      assert.equal(await page.inputValue('#probe'), 'q');
    }, { init: seeded(3) + `; localStorage.setItem('${saveKey}', JSON.stringify({ v: 1, unlocked: 3, best: 0, sound: false, played: true }))` });
    // With ?keys=1 a held arrow repeats by the kit; held with Ctrl it must not act, on the first press or any repeat.
    await keyPlay(chromium, url + '?keys=1', async page => {
      await page.click('#play'); await waitForScreen(page, 'play');
      await page.locator('#field').focus();
      await page.keyboard.down('Control'); await page.keyboard.down('ArrowLeft');
      await page.waitForTimeout(900);
      await page.keyboard.up('ArrowLeft'); await page.keyboard.up('Control');
      const quiet = await state(page);
      assert.ok(quiet.target === null && !quiet.game.started, 'Ctrl+arrow held does nothing: ' + JSON.stringify(quiet.target));
      await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(900); await page.keyboard.up('ArrowLeft');
      const moved = await state(page);
      assert.ok(moved.target && moved.target.x < moved.game.dog.x + 1 && moved.game.started, 'a held arrow alone still repeats');
    }, { init: seeded(2) });
    console.log('ok   flock keys act wherever the focus is; arcs follow');
    // Evening 2 reached without its first card (from the map; Next takes the same path): the field's "new tonight" names the gate.
    await phone(seeded(2), async page => {
      await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
      await selectEvening(page, 1);
      assert.equal(await page.locator('#news-gate').isHidden(), true, 'evening 1 has no gate line on the field');
      await selectEvening(page, 2);
      assert.equal(await page.locator('#news').isVisible(), true);
      assert.match(await page.locator('#news-gate').innerText(), /cross-gate/, 'evening 2 names its gate on the field');
      await inViewport(page, '#news-gate', 'the gate line on the field');
      // Second review. A press that jitters under 2.5 units and lifts 6 units away, with no move in between: the last
      // stretch counts, so it is a drag, not a tap. Then a real tap's ring: H drops it with the mark, so the arrow's
      // mark that follows does not inherit it.
      const result = await page.evaluate(() => {
        const field = document.getElementById('field'), box = field.getBoundingClientRect();
        const fire = (type, x, y) => field.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1,
          clientX: box.left + box.width * x / 360, clientY: box.top + box.height * y / 520, bubbles: true, cancelable: true }));
        const key = k => field.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
        const out = {};
        fire('pointerdown', 70, 470); fire('pointermove', 72, 470); fire('pointermove', 70, 470); fire('pointerup', 76, 470);
        out.lastStretch = { target: flockState().target, sends: flockState().fx.filter(f => f === 'send').length };
        fire('pointerdown', 70, 470); fire('pointerup', 70, 470);
        out.tap = { target: flockState().target, ring: flockState().ring, sends: flockState().fx.filter(f => f === 'send').length };
        key('h');
        out.held = { mode: flockState().game.dog.mode, target: flockState().target, ring: flockState().ring };
        key('ArrowLeft');
        out.arrow = { target: !!flockState().target, ring: flockState().ring };
        // H with a finger down ends that gesture: the lift, still inside a tap's time and place, sends nothing.
        // Q and the arrows stay with the finger.
        fire('pointerdown', 120, 470); key('q');
        out.fingerQ = flockState().game.dog.mode;
        key('h'); fire('pointerup', 120, 470);
        out.fingerH = { mode: flockState().game.dog.mode, target: flockState().target, sends: flockState().fx.filter(f => f === 'send').length };
        return out;
      });
      assert.deepEqual(result.lastStretch, { target: null, sends: 0 }, 'the stretch to the lift point counts: not a tap');
      assert.ok(result.tap.target && result.tap.ring && result.tap.sends === 1, 'a still press is a tap with its ring: ' + JSON.stringify(result.tap));
      assert.deepEqual(result.held, { mode: 'hold', target: null, ring: false }, 'H drops the mark and its ring');
      assert.deepEqual(result.arrow, { target: true, ring: false }, 'the arrow\'s mark does not inherit the tap\'s ring');
      assert.notEqual(result.fingerQ, 'outrun', 'Q does nothing while a finger steers');
      assert.deepEqual(result.fingerH, { mode: 'hold', target: null, sends: 1 }, 'H ends a gesture in progress: the lift gives no order');
    });
    console.log('ok   flock evening 2 names its gate without the first card');
  } catch (error) { process.exitCode = 1; console.error('ruling', error); }
  if (process.argv[2] !== 'webkit' && !only) try {
    // Evening 3 asks for an outrun: on keys the asked side's arc shows with its key, and it is the dog's own route.
    await keyPlay(chromium, url, async page => {
      await tabTo(page, '#play'); await page.keyboard.press('Enter'); await tabTo(page, '#field', { back: true });
      let now = await state(page);
      assert.equal(now.byKeys, true, 'a field reached by Tab is played by keys');
      assert.equal(now.arcs.length, 1, 'the asked outrun shows one arc');
      const [arc] = now.arcs, key = arc.key;
      assert.equal(key, now.game.terrain.outrun.x < 180 ? 'Q' : 'E', 'the arc names the key for its side');
      assert.equal(arc.route.length, 10);
      // Q or E as the first key of the evening starts it and sends the dog along that arc.
      now = await keyNow(page, key.toLowerCase());
      assert.ok(now.game.started && now.game.dog.mode === 'outrun', 'the first key can be the outrun');
      const end = now.game.dog.route.at(-1);
      assert.ok(near(end, arc.route.at(-1), 3), 'the dog runs the arc that was shown: ' + JSON.stringify([end, arc.route.at(-1)]));
      assert.deepEqual(now.arcs, [], 'no preview while the dog is on its outrun');
    }, { init: seeded(3) });
    // Evening 2 asks for none: both arcs show, Q and E, until three outruns have been whistled by key.
    await keyPlay(chromium, url, async page => {
      await tabTo(page, '#play'); await page.keyboard.press('Enter'); await tabTo(page, '#field', { back: true });
      assert.deepEqual((await state(page)).arcs.map(a => [a.dir, a.key, a.strong]), [[-1, 'Q', false], [1, 'E', false]], 'both arcs show with their keys');
      for (const key of ['q', 'e', 'q']) {
        assert.equal((await keyNow(page, key)).game.dog.mode, 'outrun', key + ' sends the dog round');
        await page.waitForFunction(() => flockState().game.dog.mode !== 'outrun', null, { polling: 50 });
      }
      assert.equal(await page.evaluate(() => localStorage.getItem('night-flock-2:keys-outrun')), '3');
      // A new evening, not yet started, still by keys: no arcs now.
      await page.reload({ waitUntil: 'load' });
      await tabTo(page, '#play'); await page.keyboard.press('Enter'); await tabTo(page, '#field', { back: true });
      const later = await state(page);
      assert.ok(later.byKeys && !later.game.started, 'the reloaded field is on keys and not started');
      assert.deepEqual(later.arcs, [], 'the arcs stop after three outruns by key');
    }, { init: seeded(2) });
    console.log('ok   flock outrun arcs for Q and E');
  } catch (error) { process.exitCode = 1; console.error('arcs', error); }
  // Polish round, 2026-12-22: short screens, the dog's leap and swim, the lie-down button and the gate's lines, records,
  // the key leash, lantern night.
  if (process.argv[2] !== 'webkit' && !only) try {
    const browser = await chromium.launch({ headless: true });
    try {
      // [width, height, least field width]: before this round 360x640 gave 279, 360x700 321, 500x700 321, 1280x700 332.
      for (const [w, h, least] of [[360, 640, 300], [360, 700, 330], [500, 700, 340], [1280, 700, 335], [320, 568, 280]]) for (const lang of ['en', 'tr']) {
        const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 600, isMobile: w < 600, deviceScaleFactor: 2 });
        await context.route(/^https:\/\//, route => route.abort());
        await context.addInitScript(seeded(2));
        const page = await context.newPage();
        await page.goto(url + '?lang=' + lang, { waitUntil: 'load' });
        await waitForScreen(page, 'start'); await page.click('#play'); await waitForScreen(page, 'play');
        await page.waitForSelector('#news:not([hidden])', { timeout: 3000 }); // the banner comes with the first frame of play
        const m = await page.evaluate(() => {
          const r = q => document.querySelector(q).getBoundingClientRect(), f = r('#field'), n = r('#news'), g = flockState().game.terrain.gate;
          return { field: f.width, ledger: r('.ledger').bottom, header: r('header').top, inner: innerHeight, wide: document.documentElement.scrollWidth,
            news: n.bottom - f.top, gate: g.y / 520 * f.height, newsIn: n.left >= f.left && n.right <= f.right && n.width > 60 };
        });
        const where = `${w}x${h} ${lang}: ${JSON.stringify(m)}`;
        assert.ok(m.field >= least, 'the field keeps its width, ' + where);
        assert.ok(m.header >= 0 && m.ledger <= m.inner + .5 && m.wide <= w, 'the whole page is on screen, ' + where);
        assert.ok(m.newsIn && m.news < m.gate - 6, '"new tonight" sits above the cross-gate, ' + where);
        await context.close();
      }
    } finally { await browser.close(); }
    console.log('ok   flock short screens keep the field wide; news clear of the gate');
  } catch (error) { process.exitCode = 1; console.error('sizes', error); }
  if (process.argv[2] !== 'webkit' && !only) try {
    // The rule is unchanged (the dog crosses a closed gate and goes 25 units past a bank); the picture says how.
    await phone(seeded(2), async page => {
      await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
      const input = await steering(page, 'chromium');
      const gate = (await state(page)).game.terrain.gate;
      assert.deepEqual((await state(page)).stance, { lift: 0, wade: false }, 'on open grass the dog runs');
      await input.down(1, 180, 420); await input.move(1, 180, 150);
      await page.waitForFunction(() => flockState().stance.lift > 5, null, { polling: 'raf', timeout: 5000 });
      const up = await state(page);
      assert.ok(Math.abs(up.game.dog.y - gate.y) < 11 && !up.game.terrain.gate.open, 'it leaps at the closed gate: ' + up.game.dog.y);
      await page.waitForFunction(y => flockState().game.dog.y < y - 30, gate.y, { polling: 50 });
      let now = await state(page);
      assert.equal(now.stance.lift, 0, 'and lands beyond it');
      assert.ok(now.fx.includes('leap'), 'the leap has its sound');
      await input.move(1, 340, 300);
      await page.waitForFunction(() => flockState().stance.wade, null, { polling: 50, timeout: 5000 });
      now = await state(page);
      assert.ok(now.game.dog.x > rightEdge(now.game.dog.y) && now.fx.includes('splash'), 'past the bank it swims, with a splash');
      await input.up(1);
    });
    console.log('ok   flock dog leaps the closed gate and swims in the lake');
  } catch (error) { process.exitCode = 1; console.error('stance', error); }
  if (process.argv[2] !== 'webkit' && !only) try {
    // A daily on evening 2's field (2027-01-06), with a two-day streak behind it: the gate's lines, the button, the streak.
    await phone(seeded(2) + `; localStorage.setItem('night-flock-2:streak', JSON.stringify({ last: '2027-01-05', n: 2, best: 2 }))`, async page => {
      await waitForScreen(page, 'start');
      await setDailyDate(page, '2027-01-06T12:00:00Z');
      await page.tap('#play'); await page.tap('#pause'); await page.tap('#evenings'); await page.tap('#daily'); await waitForScreen(page, 'play');
      let now = await state(page);
      assert.ok(now.mode === 'daily' && now.game.level === 2 && now.options.lie === 'button', 'the daily of 2027-01-06 is evening 2');
      const input = await steering(page, 'chromium');
      // Lying down with no sheep at the gate says why nothing opens.
      // The button is watched every frame from before the first press: started, dog on its feet, no sheep at the gate.
      await page.evaluate(() => { window.lieSeen = 0; const look = () => { if (!document.getElementById('lie').hidden) window.lieSeen++; if (window.lieSeen >= 0) requestAnimationFrame(look); }; look(); });
      await input.down(1, now.game.dog.x, now.game.dog.y);
      await page.waitForFunction(() => flockState().game.dog.mode === 'hold', null, { polling: 50 });
      await input.up(1);
      await page.waitForFunction(() => /wait at it/.test(document.getElementById('remark').textContent), null, { timeout: 3000 });
      await page.touchscreen.tap(...await at(page, now.game.dog.x + 30, now.game.dog.y + 10));
      await page.waitForFunction(() => { const s = flockState(); return s.game.started && s.game.dog.mode !== 'hold'; }, null, { polling: 30, timeout: 3000 });
      await page.waitForTimeout(400);
      now = await state(page);
      assert.ok(now.game.started && now.game.dog.mode !== 'hold' && !now.game.terrain.gate.open, 'the evening runs and the dog is on its feet');
      assert.deepEqual([now.lie, await page.evaluate(() => window.lieSeen)], [false, 0], 'no button before sheep wait at the gate, in any frame since the first press');
      const setLie = async name => { await page.tap('#pause'); await page.tap('#options-open'); await page.locator('#settings button', { hasText: name }).tap(); await page.tap('#options-done'); await page.tap('#resume'); await waitForScreen(page, 'play'); };
      await finishLesson(page, input, async () => {
        await page.waitForFunction(() => flockState().lie, null, { timeout: 8000 });
        const [b, f] = [await page.locator('#lie').boundingBox(), await page.locator('#field').boundingBox()];
        assert.ok(b.height >= 44 && b.x >= f.x && b.x + b.width <= f.x + f.width && b.y + b.height <= f.y + f.height, 'the button is a full target inside the field');
        assert.equal(await page.locator('#lie').innerText(), 'Lie down');
        // Options, Lie-down button: Hidden takes it away; Shown brings it back.
        await setLie('Hide'); await page.waitForTimeout(300);
        assert.equal((await state(page)).lie, false, 'hidden by its option');
        await setLie('Show');
        await page.waitForFunction(() => flockState().lie, null, { timeout: 8000 });
        // The lie-down opens the gate only within 125 units of it: a dog left farther off is sent nearer first, by a tap.
        const far = (await state(page)).game;
        if (Math.hypot(far.dog.x - far.terrain.gate.x, far.dog.y - far.terrain.gate.y) > 100) {
          await page.touchscreen.tap(...await at(page, far.terrain.gate.x, far.terrain.gate.y + 62));
          await page.waitForFunction(() => { const g = flockState().game; return Math.hypot(g.dog.x - g.terrain.gate.x, g.dog.y - g.terrain.gate.y - 62) < 8; }, null, { polling: 50, timeout: 4000 });
          await page.waitForFunction(() => flockState().lie, null, { timeout: 8000 });
        }
        await page.tap('#lie');
        now = await state(page);
        assert.ok(now.game.dog.mode === 'hold' && !now.lie, 'the button lies the dog down and goes');
        // Lie down ends a gesture in progress: a finger put down just before it and lifted just after sends nothing.
        // (Stand the dog up, wait for the button, then: finger down, the button by its keyboard activation, finger up.)
        // All in one turn of the page, so a slow machine cannot turn the short press into a hold (which would pass anyway).
        await page.touchscreen.tap(...await at(page, now.game.dog.x, now.game.dog.y + 6));
        await page.waitForFunction(() => flockState().lie, null, { timeout: 8000 });
        const lifted = await page.evaluate(() => {
          const field = document.getElementById('field'), box = field.getBoundingClientRect(), { dog } = flockState().game;
          const fire = type => field.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1,
            clientX: box.left + box.width * (dog.x + 24) / 360, clientY: box.top + box.height * (dog.y + 30) / 520, bubbles: true, cancelable: true }));
          const sends = () => flockState().fx.filter(f => f === 'send').length, before = sends();
          fire('pointerdown'); const pressed = !!flockState().target;
          document.getElementById('lie').click(); fire('pointerup');
          return { pressed, mode: flockState().game.dog.mode, target: flockState().target, sent: sends() - before };
        });
        assert.deepEqual(lifted, { pressed: true, mode: 'hold', target: null, sent: 0 }, 'the finger lifted after Lie down gives no order');
        await page.waitForFunction(() => flockState().game.terrain.gate.open, null, { polling: 30, timeout: 18000 }).catch(async () => {
          const { game, lie } = await state(page);
          assert.fail(`the gate did not open after the button: dog ${JSON.stringify([game.dog.mode, Math.round(game.dog.x), Math.round(game.dog.y)])}, gate ${JSON.stringify(game.terrain.gate)}, button ${lie}, line "${await page.textContent('#remark')}", sheep at it ${game.sheep.filter(s => s.status === 'field' && s.y < game.terrain.gate.y + 30).length}`);
        });
        await page.waitForFunction(() => /Gate open/.test(document.getElementById('remark').textContent), null, { timeout: 2000 });
        now = await state(page);
        assert.ok(now.fx.includes('lie') && now.fx.includes('gate-open'), 'the button and the opening gate each answer');
      });
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('night-flock-2:streak'))), { last: '2027-01-06', n: 3, best: 3 }, 'a daily won the day after adds to the streak');
      assert.match(await page.locator('#end-best').innerText(), /streak: 3 days/);
      await inViewport(page, '#end-best', 'the streak line');
      if (process.env.SHOTS) await page.screenshot({ path: `${shots}/polish-daily-end.png` });
      await page.tap('#end-evenings');
      assert.match(await page.locator('#record').textContent(), /^Streak 3 · Daily [1-3]\/3/);
      if (process.env.SHOTS) await page.screenshot({ path: `${shots}/polish-map-streak.png` });
    });
    console.log('ok   flock lie-down button opens the cross-gate; gate lines; daily streak');
  } catch (error) { process.exitCode = 1; console.error('gate', error); }
  if (process.argv[2] !== 'webkit' && !only) try {
    // Campaign evening 2 with an old best of 99.9 s: an all-home win beats it. The save keeps its format.
    await phone(seeded(2) + `; localStorage.setItem('night-flock-2:bests', JSON.stringify({ 2: 99.9 }))`, async page => {
      await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
      const input = await steering(page, 'chromium');
      const result = await finishLesson(page, input);
      const best = await page.evaluate(() => JSON.parse(localStorage.getItem('night-flock-2:bests')));
      assert.ok(Math.abs(best[2] - result.seconds) < .06 && best[2] < 99.9, 'the best is this win: ' + JSON.stringify([best, result.seconds]));
      assert.match(await page.locator('#end-best').innerText(), /^New best: every sheep home in [\d.]+ s$/);
      await inViewport(page, '#end-best', 'the best line');
      await page.waitForFunction(() => flockState().fx.includes('best'), null, { timeout: 4000 });
      assert.deepEqual(Object.keys(await stored(page)), ['v', 'unlocked', 'best', 'sound', 'played'], 'the save keeps its format');
      assert.equal(await page.evaluate(() => localStorage.getItem('night-flock-2:streak')), null, 'a campaign win starts no streak');
      await page.tap('#end-evenings');
      assert.match(await page.locator('#total-stars').innerText(), /★ [1-3] \/ 60\s+Farm hand/);
      await page.getByRole('button', { name: 'Evening 2', exact: true }).tap(); await waitForScreen(page, 'play');
      await page.tap('#pause');
      assert.match(await page.locator('#pause-best').innerText(), /^Your best with every sheep home: [\d.]+ s$/);
    });
    console.log('ok   flock best time, rank and save format');
  } catch (error) { process.exitCode = 1; console.error('records', error); }
  if (process.argv[2] !== 'webkit' && !only) try {
    // A record that could not be written is not announced: the card shows the stored value and the storage notice.
    const refuse = key => `; { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === '${key}') throw new Error('refused'); return set.call(this, k, v); }; }`;
    await phone(seeded(2) + `; localStorage.setItem('night-flock-2:bests', JSON.stringify({ 2: 99.9 }))` + refuse('night-flock-2:bests'), async page => {
      await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
      const result = await finishLesson(page, await steering(page, 'chromium'));
      assert.ok(result.seconds < 99.9, 'the win was faster than the stored best');
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('night-flock-2:bests'))), { 2: 99.9 }, 'the stored best is as it was');
      assert.equal(await page.locator('#end-best').innerText(), 'Your best with every sheep home: 99.9 s', 'the card shows the stored best, not a new one');
      assert.match(await page.locator('#end-score').textContent(), / · this session only( · |$)/, 'the card says the save did not land');
      await page.waitForTimeout(1600);
      assert.ok(!(await state(page)).fx.includes('best'), 'no new-best chime for a best that was not saved');
    });
    await phone(seeded(2) + `; localStorage.setItem('night-flock-2:streak', JSON.stringify({ last: '2027-01-05', n: 5, best: 5 }))` + refuse('night-flock-2:streak'), async page => {
      await waitForScreen(page, 'start');
      await setDailyDate(page, '2027-01-06T12:00:00Z');
      await page.tap('#play'); await page.tap('#pause'); await page.tap('#evenings'); await page.tap('#daily'); await waitForScreen(page, 'play');
      await finishLesson(page, await steering(page, 'chromium'));
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('night-flock-2:streak'))), { last: '2027-01-05', n: 5, best: 5 }, 'the stored streak is as it was');
      assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('night-flock-2:daily')))).date, '2027-01-06', 'the daily result itself was saved');
      assert.match(await page.locator('#end-best').innerText(), /streak: 5 days$/, 'the card shows the stored streak');
      assert.match(await page.locator('#end-score').textContent(), / · this session only( · |$)/, 'the card says the streak did not save');
    });
    // Another tab saves a faster best while this evening runs: the slower win leaves it, and the card shows it.
    await phone(seeded(2) + `; localStorage.setItem('night-flock-2:bests', JSON.stringify({ 2: 99.9 }))`, async page => {
      await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
      await page.evaluate(() => localStorage.setItem('night-flock-2:bests', JSON.stringify({ 2: 1.5, 7: 33.3 })));
      await finishLesson(page, await steering(page, 'chromium'));
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('night-flock-2:bests'))), { 2: 1.5, 7: 33.3 }, 'the faster best from another tab stays');
      assert.equal(await page.locator('#end-best').innerText(), 'Your best with every sheep home: 1.5 s');
    });
    // Days written under a wrong clock block neither the daily result nor the streak.
    await phone(seeded(2) + `; localStorage.setItem('night-flock-2:streak', JSON.stringify({ last: '2099-01-01', n: 9, best: 9 })); localStorage.setItem('night-flock-2:daily', JSON.stringify({ date: '2099-01-01', stars: 7 }))`, async page => {
      await waitForScreen(page, 'start');
      await setDailyDate(page, '2027-01-06T12:00:00Z');
      await page.tap('#play'); await page.tap('#pause'); await page.tap('#evenings'); await page.tap('#daily'); await waitForScreen(page, 'play');
      await finishLesson(page, await steering(page, 'chromium'));
      const kept = await page.evaluate(() => ['streak', 'daily'].map(k => JSON.parse(localStorage.getItem('night-flock-2:' + k))));
      assert.deepEqual(kept[0], { last: '2027-01-06', n: 1, best: 9 }, 'a far future day restarts the streak and keeps its best');
      assert.equal(kept[1].date, '2027-01-06', 'and does not block the daily result');
      assert.match(await page.locator('#end-best').innerText(), /streak: 1 day$/);
    });
    // A streak dated one day ahead (won while the clock ran fast) is left as it is and still shows, on the map and the card.
    await phone(seeded(2) + `; localStorage.setItem('night-flock-2:streak', JSON.stringify({ last: '2027-01-07', n: 5, best: 5 }))`, async page => {
      await waitForScreen(page, 'start');
      await setDailyDate(page, '2027-01-06T12:00:00Z');
      await page.tap('#play'); await page.tap('#pause'); await page.tap('#evenings');
      assert.match(await page.locator('#record').textContent(), /^Streak 5 · /, 'the map shows a streak dated one day ahead');
      await page.tap('#daily'); await waitForScreen(page, 'play');
      await finishLesson(page, await steering(page, 'chromium'));
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('night-flock-2:streak'))), { last: '2027-01-07', n: 5, best: 5 }, 'the stored streak is as it was');
      assert.match(await page.locator('#end-best').innerText(), /streak: 5 days$/, 'the card shows it');
      assert.doesNotMatch(await page.locator('#end-score').textContent(), /this session only/, 'and nothing was lost');
    });
    console.log('ok   flock a record that failed to save is not announced; a faster best and a wrong day in storage');
  } catch (error) { process.exitCode = 1; console.error('refused', error); }
  if (process.argv[2] !== 'webkit' && !only) try {
    // With ?keys=1 a held arrow repeats 16 times a second: the mark now stays within 56 units of the dog, so the dog stops
    // within a third of a second of the release (2026-12-15: a one-second hold overshot 350 px).
    await keyPlay(chromium, url + '?keys=1', async page => {
      await page.click('#play'); await waitForScreen(page, 'play');
      await page.locator('#field').focus();
      await page.evaluate(() => { window.leash = 0; const tick = () => { const s = flockState(); if (s.target) window.leash = Math.max(window.leash, Math.hypot(s.target.x - s.game.dog.x, s.target.y - s.game.dog.y)); requestAnimationFrame(tick); }; tick(); });
      // Up the field: 1.4 s of repeats is 350 units of mark against 260 of dog, so an unleashed mark is 90 ahead.
      await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1400); await page.keyboard.up('ArrowUp');
      const lifted = await state(page);
      await page.waitForTimeout(700);
      const rest = await state(page), leash = await page.evaluate(() => window.leash);
      assert.ok(leash > 30 && leash <= 57, 'the mark stays within its leash of the dog: ' + leash);
      assert.ok(lifted.game.dog.y < 330, 'the held arrow still moves the dog up the field: ' + lifted.game.dog.y);
      assert.ok(lifted.game.dog.y - rest.game.dog.y <= 58 && rest.target, 'after the key lifts the dog runs on at most the leash: ' + (lifted.game.dog.y - rest.game.dog.y));
    }, { init: seeded(2) });
    console.log('ok   flock a held arrow stays near the dog');
  } catch (error) { process.exitCode = 1; console.error('leash', error); }
  if (process.argv[2] !== 'webkit' && !only) try {
    // Lantern night (Options, an experiment): dark away from the dog, lit round it; off by default; in the run's options.
    await phone(seeded(2) + `; localStorage.setItem('flock:set:lantern', 'on')`, async page => {
      await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
      await page.touchscreen.tap(...await at(page, 180, 400));
      await page.waitForFunction(() => Math.abs(flockState().game.dog.y - 400) < 6, null, { polling: 50 });
      const light = () => page.evaluate(() => {
        const c = document.getElementById('field'), g = c.getContext('2d'), k = c.width / 360;
        const lum = (x, y) => { const d = g.getImageData(Math.round(x * k) - 4, Math.round(y * k) - 4, 8, 8).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]; return sum / 64; };
        return { near: lum(200, 420), far: lum(90, 500), lantern: flockState().options.lantern };
      });
      const lit = await light();
      assert.ok(lit.lantern === 'on' && lit.far < 22 && lit.near > lit.far + 20, 'dark away from the dog, lit round it: ' + JSON.stringify(lit));
      await page.tap('#pause'); await page.tap('#options-open');
      await page.locator('#settings .setting', { hasText: 'lantern night' }).locator('button', { hasText: 'Off' }).tap();
      await page.tap('#options-done'); await page.tap('#resume'); await waitForScreen(page, 'play'); await page.waitForTimeout(200);
      const dusk = await light();
      assert.ok(dusk.lantern === 'off' && dusk.far > lit.far + 15, 'the option turns the field back to dusk: ' + JSON.stringify(dusk));
    });
    console.log('ok   flock lantern night');
  } catch (error) { process.exitCode = 1; console.error('lantern', error); }
  if (process.argv[2] !== 'webkit' && !only) try {
    // Seven options on one card: at 360x640 it does not scroll, every button is 44 px tall and on the screen, in both
    // languages. The lost card of an evening whose cross-gate never opened says so, under its own title even with the
    // lantern on (the option's word once took the title's key). The key line is one line at 500 px, clear of Pause.
    for (const lang of ['en', 'tr']) await phone(seeded(2) + `; localStorage.setItem('flock:set:lantern', 'on')`, async page => {
      await page.setViewportSize({ width: 360, height: 640 });
      await page.goto(url + (url.includes('?') ? '&' : '?') + 'lang=' + lang, { waitUntil: 'load' });
      await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
      await page.tap('#pause'); await page.tap('#options-open');
      const card = await page.evaluate(() => {
        const box = document.querySelector('#options .card'), r = box.getBoundingClientRect();
        const buttons = [...box.querySelectorAll('button')].map(b => { const q = b.getBoundingClientRect(); return { name: b.textContent.trim(), h: q.height, in: q.top >= r.top && q.bottom <= r.bottom + .5 && q.left >= 0 && q.right <= innerWidth }; });
        return { scrolls: box.scrollHeight > box.clientHeight + 1, top: r.top, bottom: r.bottom, inner: innerHeight, rows: box.querySelectorAll('.setting').length, low: buttons.filter(b => b.h < 43.5 || !b.in) };
      });
      assert.ok(card.rows === 7 && !card.scrolls && card.top >= 0 && card.bottom <= card.inner && !card.low.length, `the options card fits 360x640 with 44 px buttons, ${lang}: ${JSON.stringify(card)}`);
      if (lang === 'tr') return;
      await page.tap('#options-done'); await page.tap('#resume'); await waitForScreen(page, 'play');
      await page.touchscreen.tap(...await at(page, 320, 500));
      await page.waitForFunction(() => window.flockState().screen === 'end', null, { timeout: 80000, polling: 200 });
      assert.equal((await state(page)).game.status, 'lost');
      assert.equal((await page.textContent('#end-title')).trim(), 'Night has fallen', 'the lost card keeps its title with the lantern on');
      assert.match(await page.textContent('#end-line'), /The cross-gate never opened: bring sheep to it, then lie the dog down beside it\.$/, 'the lost card names the gate that never opened');
    });
    for (const lang of ['en', 'tr']) await keyPlay(chromium, url + (url.includes('?') ? '&' : '?') + 'keys=1&lang=' + lang, async page => {
      await page.setViewportSize({ width: 500, height: 700 });
      await page.keyboard.press('Enter'); await waitForScreen(page, 'play');
      await page.waitForFunction(() => !!document.querySelector('.kit-keys.on'), null, { timeout: 3000 });
      const line = await page.evaluate(() => {
        const tip = document.querySelector('.kit-keys.on'), r = tip.getBoundingClientRect();
        const over = id => { const q = document.querySelector(id).getBoundingClientRect(); return r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top; };
        return { text: tip.textContent, described: document.getElementById('field').getAttribute('aria-description'), pause: over('#pause'), title: over('h1'), field: over('#field'), top: r.top, bottom: r.bottom, inner: innerHeight };
      });
      assert.ok(!line.pause && !line.title && !line.field && line.top >= 0 && line.bottom <= line.inner, `the key line is clear of Pause, the title and the field at 500x700, ${lang}: ${JSON.stringify(line)}`);
      // It is also the field's description: H's conditions (near the gate, flock settled) and which of Q and E is left.
      assert.equal(line.described, line.text);
      assert.match(line.text, lang === 'en' ? /H holds \(near the cross-gate, with the flock settled, that opens it\), Q and E whistle the outrun left and right\.$/ : /H durdurur \(ara kapının yanında, sürü durulmuşken kapıyı açar\), Q ve E sola ve sağa açılma ıslığı çalar\.$/, 'the key line keeps the conditions and the sides');
    });
    console.log('ok   flock options card fits with 44 px buttons; lost card names the gate; key line clear of Pause and the title');
  } catch (error) { process.exitCode = 1; console.error('cards', error); }
  // Round two, 2026-12-22 (lab-3qq4, lab-cuk, lab-l5i5). `ONLY=<part of a name>` runs these alone.
  let matched = 0;
  const named = async (name, body) => {
    if (process.argv[2] === 'webkit' || only && !name.includes(only)) return;
    matched++;
    try { await body(); console.log('ok   ' + name); } catch (error) { process.exitCode = 1; console.error('FAIL ' + name + '\n', error); }
  };
  await named('flock the dotted route starts at the rearmost sheep', () => phone(seeded(2), async page => {
    // The real picture and the real drawing, on a field with one sheep left behind, at clock times chosen here.
    const seen = await page.evaluate(async () => {
      const [{ draw }, { cue }] = [await import('/flock/art.js'), await import('/flock/teach.js')];
      const paths = [], Real = window.Path2D;
      window.Path2D = class extends Real { constructor(d) { super(d); if (typeof d === 'string') paths.push(d); } };
      const canvas = Object.assign(document.createElement('canvas'), { width: 360, height: 520 }), ctx = canvas.getContext('2d');
      const start = (game, clock, picture, guide) => {
        paths.length = 0;
        draw(ctx, game, { clock, picture, guide });
        // The gold route: from its start straight up the field, then over to the opening (or, on evening 1, the fold).
        const end = guide ? [game.gate.x, game.gate.y + 21] : [picture.x, picture.y + 26];
        const found = paths.map(d => d.match(/^M([\d.]+) ([\d.]+)Q([\d.]+) [\d.]+ ([\d.]+) ([\d.]+)$/)?.slice(1).map(Number)).find(n => n && Math.abs(n[3] - end[0]) < .1 && Math.abs(n[4] - end[1]) < .1);
        return found ? { x: found[0], y: found[1] } : null;
      };
      const game = structuredClone(window.flockState().game), out = {};
      game.started = true;
      game.sheep.forEach((s, i) => { s.x = 200 + i % 5 * 9; s.y = 370 + i % 4 * 9; });
      Object.assign(game.sheep[3], { x: 95, y: 440 });
      let picture = cue(game);
      out.kind = picture.kind; out.from = picture.from; out.line = start(game, 5, picture);
      // Another sheep falls to the back: the start glides, and is there within a second.
      Object.assign(game.sheep[7], { x: 260, y: 470 });
      picture = cue(game);
      out.next = start(game, 5 + 1 / 60, picture);
      for (let i = 2; i <= 60; i++) out.settled = start(game, 5 + i / 60, picture);
      // Reduced motion draws at one standing clock: the start must still follow.
      Object.assign(game.sheep[9], { x: 150, y: 480 });
      out.stands = start(game, 6, cue(game));
      const { createGame } = await import('/flock/sim.js'), first = createGame(1, 1), low = first.sheep.reduce((a, b) => b.y > a.y ? b : a);
      const opening = cue(first);
      out.first = { kind: opening.kind, from: opening.from, low: { x: low.x, y: low.y }, line: start(first, 2, opening, true) };
      window.Path2D = Real;
      return out;
    });
    assert.equal(seen.kind, 'bring');
    assert.deepEqual(seen.line, { x: 95, y: 440 }, 'the line starts at the sheep left behind, not at the middle of the flock: ' + JSON.stringify(seen));
    assert.deepEqual(seen.from, seen.line, 'and that is the start the scripted players read');
    assert.ok(seen.next.x < 125 && seen.next.x > 95, 'the start glides to a new rear sheep: ' + JSON.stringify(seen.next));
    assert.ok(near(seen.settled, { x: 260, y: 470 }, 1), 'and arrives within a second: ' + JSON.stringify(seen.settled));
    assert.deepEqual(seen.stands, { x: 150, y: 480 }, 'with the clock standing (reduced motion) it is there at once');
    assert.equal(seen.first.kind, 'drag');
    assert.deepEqual([seen.first.from, seen.first.line], [seen.first.low, seen.first.low], 'evening 1: the same start');
  }));
  await named('flock the pictured flick, copied, whistles the outrun', async () => {
    // Each picture's stroke is measured on its own clock (contact down to the far end), then given to the field by real
    // pointer events that take the same time over the same distance.
    const copy = (page, stroke) => page.evaluate(({ units, ms }) => {
      const field = document.getElementById('field'), box = field.getBoundingClientRect(), { dog } = flockState().game;
      const fire = (type, x) => field.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1,
        clientX: box.left + box.width * x / 360, clientY: box.top + box.height * dog.y / 520, bubbles: true, cancelable: true }));
      const began = performance.now();
      fire('pointerdown', dog.x);
      while (performance.now() - began < ms * .8);
      fire('pointermove', dog.x + units * .8);
      while (performance.now() - began < ms);
      fire('pointerup', dog.x + units);
      return flockState().game.dog.mode;
    }, stroke);
    const open = async (init, play, viewport) => phone(seeded(3) + init, async page => {
      await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
      assert.equal((await state(page)).picture, 'outrun');
      await play(page, (await state(page)).game.terrain.outrun.x < 180 ? -1 : 1);
    }, viewport);
    await open(`; localStorage.setItem('night-flock-2:hint-outrun', '1')`, async (page, dir) => {
      const stroke = await page.evaluate(async () => {
        const [{ draw }, { cue }] = [await import('/flock/art.js'), await import('/flock/teach.js')];
        const game = structuredClone(flockState().game), picture = cue(game), canvas = Object.assign(document.createElement('canvas'), { width: 360, height: 520 }), ctx = canvas.getContext('2d');
        const move = ctx.translate.bind(ctx), at = [];
        let clock = 0;
        ctx.translate = (x, y) => { if (Math.abs(y - (game.dog.y + 29.5)) < .01) at.push([clock, x]); return move(x, y); };
        for (; clock < 1.6; clock += 1 / 500) draw(ctx, game, { clock, picture, hand: true });
        const [first, last] = [at[0][1], at.at(-1)[1]], span = Math.max(...at.map(a => Math.abs(a[1] - first)));
        const from = at.findLast((a, i) => a[1] === first && at[i + 1]?.[1] !== first), to = at.find(a => a[0] > from[0] && Math.abs(a[1] - first) >= span - .01);
        return { units: to[1] - first, ms: 1000 * (to[0] - from[0]), last };
      });
      assert.ok(Math.sign(stroke.units) === dir && Math.abs(stroke.units) > 40, 'the finger on the field strokes towards the bell: ' + JSON.stringify(stroke));
      assert.equal(await copy(page, stroke), 'outrun', 'copying the finger on the field whistles the outrun: ' + JSON.stringify(stroke));
    });
    // The hand is a page element, not part of the drawing: its stroke is also measured where the field is at its widest.
    for (const viewport of [undefined, { width: 320, height: 568 }, { width: 768, height: 1024 }]) await open('', async (page, dir) => {
      const wide = await page.evaluate(() => document.getElementById('field').getBoundingClientRect().width);
      assert.ok(viewport?.width !== 768 || wide > 440, 'the field is at its widest: ' + wide);
      await visibleLesson(page, 'outrun');
      const stroke = await page.evaluate(() => {
        const hand = document.querySelector('#hint-outrun + .kit-hint .hand'), run = hand.getAnimations().find(a => a.animationName === 'command-flick'), { duration } = run.effect.getTiming();
        run.pause();
        const at = [];
        for (let ms = 0; ms < duration; ms += 2) { run.currentTime = ms; const s = getComputedStyle(hand); at.push({ ms, x: hand.getBoundingClientRect().x, solid: Number(s.opacity) > .97 }); }
        const down = at.filter(a => a.solid), [first, last] = [down[0], down.at(-1)];
        return { units: (last.x - first.x) * 360 / document.getElementById('field').getBoundingClientRect().width, ms: last.ms - first.ms };
      });
      const seen = `${JSON.stringify(stroke)} on a field ${wide} px wide`;
      assert.ok(Math.sign(stroke.units) === dir && Math.abs(stroke.units) > 40, 'the moving hand strokes towards the bell: ' + seen);
      assert.ok(Math.abs(stroke.units) / stroke.ms > .2, 'and well above the slowest flick, .18 units a ms: ' + seen);
      assert.equal(await copy(page, stroke), 'outrun', 'copying the moving hand whistles the outrun: ' + seen);
    }, viewport);
  });
  await named('flock the lie-down lesson ends when the gate opens, the outrun lesson when the bellwether is gathered', async () => { await phone(seeded(2), async page => {
    await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
    const input = await steering(page, 'chromium'), learned = () => page.evaluate(() => localStorage.getItem('night-flock-2:hint-hold'));
    let early = null;
    await finishLesson(page, input, async game => {
      const gate = game.terrain.gate;
      // Sent far down the field while sheep wait: an arrow and then H there, in the turn of the page that finds them waiting.
      await page.touchscreen.tap(...await at(page, 60, 500));
      const tried = await page.waitForFunction(() => {
        const { game, picture } = flockState(), gate = game.terrain.gate;
        if (picture !== 'hold' || game.dog.mode === 'hold' || Math.hypot(game.dog.x - gate.x, game.dog.y - gate.y) < 130) return false;
        const key = k => document.getElementById('field').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
        const kept = () => [localStorage.getItem('night-flock-2:hint-hold'), !!document.querySelector('#hint-hold + .kit-hint')];
        key('ArrowDown'); const arrow = kept();
        key('h'); return { arrow, far: kept(), mode: flockState().game.dog.mode, open: gate.open };
      }, null, { polling: 'raf', timeout: 8000 });
      early = await tried.jsonValue();
      await page.touchscreen.tap(...await at(page, gate.x, gate.y + 62));
      await visibleLesson(page, 'hold'); // the lesson is still there for a player whose far lie-down did nothing
      await page.waitForFunction(() => { const g = flockState().game; return Math.hypot(g.dog.x - g.terrain.gate.x, g.dog.y - g.terrain.gate.y) < 90 && flockState().picture === 'hold'; }, null, { polling: 50, timeout: 8000 });
      assert.equal(await learned(), null);
    });
    assert.deepEqual(early, { arrow: [null, true], far: [null, true], mode: 'hold', open: false }, 'neither an arrow nor a lie-down too far away ends the lesson');
    assert.equal(await learned(), '1', 'the opened gate does');
  });
  await phone(seeded(3), async page => {
    await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
    await visibleLesson(page, 'outrun');
    const kept = () => page.evaluate(() => [localStorage.getItem('night-flock-2:hint-outrun'), !!document.querySelector('#hint-outrun + .kit-hint')]);
    for (const key of ['x', 'ArrowDown']) {
      await page.keyboard.press(key);
      assert.deepEqual(await kept(), [null, true], key + ' does not end the outrun lesson');
    }
    const { game } = await state(page);
    assert.equal(game.terrain.outrun.gathered, false);
    await page.keyboard.press(game.terrain.outrun.x < 180 ? 'q' : 'e');
    await page.waitForFunction(() => flockState().game.terrain.outrun.gathered, null, { polling: 50, timeout: 30000 });
    assert.equal((await kept())[0], '1', 'the gathered bellwether does');
  }); });
  await named('flock a sheep the tune refuses still chimes', async () => {
    const { sing } = await import('./song.js'), song = answers => ({ ember: () => answers.shift() ? {} : null });
    assert.deepEqual([[1, 1, 1], [1, 0, 0], [0, 0], []].map(a => sing(song([...a]), a.length)), [0, 2, 2, 0], 'every refused arrival is counted');
    // In the page: slow frames, so sheep arrive together, and a tune that takes the first arrival of a frame only.
    await phone(`localStorage.setItem('${saveKey}', JSON.stringify({ v: 1, unlocked: 1, best: 0, sound: true, played: true }))`, async page => {
      await page.addInitScript(() => {
        const raf = window.requestAnimationFrame.bind(window);
        window.frameNo = 0; window.mixed = [];
        window.requestAnimationFrame = f => f.name === 'frame' ? setTimeout(() => raf(now => { window.frameNo++; f(now); }), 95) : raf(f);
      });
      await page.route('**/kit/music.js', async route => {
        const code = await readFile(join(root, 'kit/music.js'), 'utf8'), old = '    ember() {\n';
        assert.ok(code.includes(old));
        await route.fulfill({ contentType: 'text/javascript', body: code.replace(old, old + '      if (window.emberFrame === window.frameNo) { if (window.mixed.at(-1) !== window.frameNo) window.mixed.push(window.frameNo); return null; }\n      window.emberFrame = window.frameNo; return {};\n') });
      });
      await page.reload({ waitUntil: 'load' });
      await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
      await beginner(page, await steering(page, 'chromium'));
      const { mixed, chimes } = await page.evaluate(() => ({ mixed: window.mixed.length, chimes: flockState().fx.filter(n => n === 'fold-chime').length }));
      assert.ok(mixed > 0, 'some sheep arrived together');
      assert.equal(chimes, mixed, 'one chime for each frame in which the tune refused a sheep, though it took another');
    });
  });
  await named('flock a count at Calm pace does not raise the endless best', () => phone(`if (!localStorage.getItem('${saveKey}')) { localStorage.setItem('${saveKey}', JSON.stringify({ v: 1, unlocked: 3, best: 2, sound: false, played: true })); localStorage.setItem('flock:set:pace', 'calm'); }`, async page => {
    const count = async () => { await page.tap('#pause'); await page.tap('#evenings'); await page.tap('#endless'); await waitForScreen(page, 'play'); };
    const best = async () => (await stored(page)).best;
    await waitForScreen(page, 'start'); await page.tap('#play'); await waitForScreen(page, 'play');
    await count();
    let now = await state(page);
    assert.ok(now.mode === 'endless' && now.game.pace === 'calm');
    await followPictures(page);
    await page.waitForFunction(() => flockState().screen === 'end', null, { timeout: 120000, polling: 200 });
    now = await state(page);
    assert.ok(now.game.status === 'won' && now.game.home > 2, 'the count passed the best: ' + now.game.home);
    assert.deepEqual([await best(), now.saved.best], [2, 2], 'and left it alone');
    assert.equal(await page.locator('#end-best').innerText(), 'A count at Calm pace does not change your best.');
    await inViewport(page, '#end-best', 'the reason on the card');
    // Going on at Standard does not make the Calm part of the count its own best.
    await page.evaluate(() => localStorage.setItem('flock:set:pace', 'standard'));
    await page.tap('#next'); await waitForScreen(page, 'play');
    assert.equal((await state(page)).game.pace, 'standard');
    await followPictures(page);
    await page.waitForFunction(() => flockState().game.home > 0, null, { timeout: 90000, polling: 50 });
    assert.equal(await best(), 2, 'a count that began at Calm stays out of the best');
    // A new count at Standard raises it.
    await count();
    await page.waitForFunction(() => flockState().wave === 1 && flockState().game.home > 2, null, { timeout: 90000, polling: 50 });
    assert.ok(await best() > 2, 'a Standard count does');
  }));
  await named('flock a held arrow runs from the first press', () => keyPlay(chromium, url, async page => {
    // Playwright sends one keydown for a held key and no repeats, so only the game can keep the dog moving.
    await page.click('#play'); await waitForScreen(page, 'play');
    const dog = async () => (await state(page)).game.dog, rest = () => page.waitForTimeout(500);
    const d0 = await dog();
    await page.keyboard.press('ArrowLeft'); await rest();
    let now = await dog();
    assert.ok(Math.abs(d0.x - now.x - 16) < .5 && Math.abs(now.y - d0.y) < .5, 'one press is one step of 16: ' + (d0.x - now.x));
    await page.keyboard.press('Shift+ArrowRight'); await rest();
    assert.ok(Math.abs((await dog()).x - now.x - 40) < .5, 'with Shift, one of 40: ' + ((await dog()).x - now.x));
    now = await dog();
    // The dog moves a frame at a time, so its run is bounded by the press and three of the longest frames seen in it.
    await page.evaluate(() => { window.taps = []; window.gap = 0; let last = performance.now(); const tick = () => { const now = performance.now(); if (window.taps.length < 2) { window.gap = Math.max(window.gap, now - last); last = now; requestAnimationFrame(tick); } }; tick(); for (const type of ['keydown', 'keyup']) addEventListener(type, () => window.taps.push(performance.now()), true); });
    await page.keyboard.press('ArrowLeft', { delay: 100 }); await rest();
    const [held, gap] = await page.evaluate(() => [window.taps[1] - window.taps[0], window.gap]), went = now.x - (await dog()).x;
    assert.ok(went > 15.5 && went <= (held < 180 ? Math.max(16.5, 188 * (held + 3 * gap) / 1000) : 60 + 188 * held / 1000), `a press of ${held.toFixed(0)} ms (frames up to ${gap.toFixed(0)} ms) goes one step, or as far as the dog has run: ${went}`);
    // Held: the dog never stands between the press and the release (measured in the evening's own time).
    await page.evaluate(() => { window.track = []; const tick = () => { const { game, target } = flockState(); window.track.push([game.time, game.dog.y, target ? Math.hypot(target.x - game.dog.x, target.y - game.dog.y) : 0]); window.tracking = requestAnimationFrame(tick); }; tick(); });
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(900);
    const lifted = await page.evaluate(() => { cancelAnimationFrame(window.tracking); return flockState().game.dog.y; });
    await page.keyboard.up('ArrowUp'); const after = await dog(); await rest();
    const track = await page.evaluate(() => window.track), from = track.findIndex((t, i) => i && t[1] < track[i - 1][1]);
    const still = track.slice(from).reduce((sum, t, i, all) => sum + (i && Math.abs(t[1] - all[i - 1][1]) < .01 ? t[0] - all[i - 1][0] : 0), 0);
    assert.ok(from > 0 && track[0][1] - lifted > 110, 'the dog ran up the field: ' + (track[0][1] - lifted));
    assert.ok(still < .03, `and never waited for a key repeat: it stood ${still.toFixed(3)} s`);
    assert.ok(Math.max(...track.map(t => t[2])) <= 57 && after.y - (await dog()).y <= 58, 'the mark keeps its leash, and the dog stops soon after the release');
    // A newer order ends the run, and so does a modifier; the arrow must be pressed again.
    await page.keyboard.down('ArrowDown'); await page.waitForTimeout(250);
    await page.keyboard.press('h'); await page.waitForTimeout(400);
    assert.equal((await dog()).mode, 'hold', 'H lies the dog down with an arrow still held, and it stays down');
    await page.keyboard.up('ArrowDown');
    await page.keyboard.down('ArrowDown'); await page.waitForTimeout(250); await page.keyboard.down('Control'); await rest();
    now = await dog(); await page.waitForTimeout(300);
    assert.ok(now.mode === 'run' && Math.abs((await dog()).y - now.y) < .01, 'Ctrl stops a run');
    await page.keyboard.up('Control'); await page.keyboard.up('ArrowDown');
    // Pause with the arrow down: nothing moves by itself afterwards.
    await page.keyboard.down('ArrowDown'); await page.waitForTimeout(150); await page.keyboard.press('Escape'); await waitForScreen(page, 'paused');
    await page.keyboard.up('ArrowDown'); await page.click('#resume'); await waitForScreen(page, 'play');
    now = await dog(); await page.waitForTimeout(300);
    assert.ok(near(await dog(), now, .01), 'after a pause the dog stands');
    // Two arrows tapped together, the second let go first: both steps are taken, however far the dog has run one way.
    // The rule is about taps (under 0.18 s), so a slower try proves nothing and is made again.
    let quick = 0;
    await page.evaluate(() => { addEventListener('keydown', () => { window.pairFrom ??= performance.now(); }, true); addEventListener('keyup', () => { window.pairMs = performance.now() - window.pairFrom; }, true); });
    for (let tries = 0; tries < 12 && quick < 4; tries++) {
      const [across, back] = tries % 2 ? ['ArrowRight', -1] : ['ArrowLeft', 1];
      await page.evaluate(() => { window.pairFrom = undefined; });
      now = await dog();
      await page.keyboard.down(across); await page.waitForTimeout(20); await page.keyboard.down('ArrowUp'); await page.waitForTimeout(50);
      await page.keyboard.up('ArrowUp'); await page.waitForTimeout(40); await page.keyboard.up(across); await rest();
      const end = await dog(), pair = { ms: await page.evaluate(() => window.pairMs), x: back * (now.x - end.x), y: now.y - end.y };
      if (process.env.PAIRS) console.log(pair);
      assert.ok(pair.x > 15.5 && pair.y > 15.5, `two arrows tapped together keep both steps: ${JSON.stringify(pair)}`);
      if (pair.ms < 170) quick++;
    }
    assert.ok(quick > 0, 'at least one try was as quick as a tap');
    // A press that lands while an arrow is down is the newer order: letting the arrow go leaves its mark alone. Only an
    // arrow let go inside its tap (0.18 s) moves a mark, so a slower try proves nothing and is made again.
    let tap = null;
    for (let tries = 0; tries < 5 && !(tap?.ms < 150); tries++) {
      await page.evaluate(() => {
        const field = document.getElementById('field'), box = field.getBoundingClientRect(), tap = window.tap = {};
        const fire = type => field.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1,
          clientX: box.left + box.width * 300 / 360, clientY: box.top + box.height * 470 / 520, bubbles: true, cancelable: true }));
        addEventListener('keydown', () => { tap.from = performance.now(); fire('pointerdown'); }, { once: true });
        addEventListener('keyup', () => { tap.ms = performance.now() - tap.from; tap.target = flockState().target; fire('pointercancel'); }, { once: true });
      });
      await page.keyboard.press('ArrowLeft');
      tap = await page.evaluate(() => window.tap);
    }
    assert.ok(tap.ms < 150, 'the browser delivered a short tap: ' + tap.ms);
    assert.ok(tap.target && near(tap.target, { x: 300, y: 470 }, 1), 'the finger keeps the mark when the arrow is let go: ' + JSON.stringify(tap));
  }, { init: seeded(2) }));
  if (only && !matched) { process.exitCode = 1; console.error(`FAIL no step ran: ONLY=${only} matches no round-two step${process.argv[2] === 'webkit' ? ' (they run in Chromium only)' : ''}`); }
} finally {
  await new Promise(resolve => server.close(resolve));
}
