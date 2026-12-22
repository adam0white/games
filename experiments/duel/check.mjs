// Phone check for Thumb Duel: PLAYWRIGHT=<dir with playwright> node experiments/duel/check.mjs [webkit|chromium]
// Serves experiments/ on a free port and plays with real touch input on WebKit (iPhone 13) and Chromium (Pixel 7):
// on Chromium through CDP touch events (several touch points at once), on WebKit through dispatched pointer events with
// separate pointer ids. Fails on any page error, console error or failed request. Screenshots go to $SHOTS
// (default /private/tmp/night-duel). ?fast=1 shortens the 3 s countdown to 1 s; everything else is the real game.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { answerLab } from '../kit/check/lab-record.mjs';
import assert from 'node:assert/strict';
import { KINDS, LAUNCH } from './sim.js';
import { unlockedAt } from './ladder.js';
import { playFocus } from '../kit/check/keys.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..');
const SHOTS = process.env.SHOTS || '/private/tmp/night-duel';
await mkdir(SHOTS, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/notes/button.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(''); }
  let file = normalize(join(root, decodeURIComponent(url.pathname)));
  if (url.pathname.endsWith('/')) file = join(file, 'index.html');
  try { if (!file.startsWith(root)) throw 0; const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body); }
  catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;

const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const { webkit, chromium, devices } = require('playwright');
const PHONES = { webkit: [webkit, devices['iPhone 13']], chromium: [chromium, devices['Pixel 7']] };
const sleep = ms => new Promise(done => setTimeout(done, ms));
const capture = (page, path) => page.screenshot({ path, scale: 'css', timeout: 90000 });
let cur = null;
const state = (page = cur) => page.evaluate(() => window.duelState());
function failed0(e) { process.exitCode = 1; console.log(`FAIL duel polish: ${e.message}`); }
async function until(page, fn, what, ms = 15000, arg) { try { await page.waitForFunction(fn, arg, { timeout: ms }); } catch { throw new Error(`timed out waiting for: ${what}`); } }
async function step(name, act) {
  try { await act(); } catch (cause) { throw new Error(`${name}: ${cause.message}`, { cause }); }
}

// Fingers on the glass. Each has an id; several can be down at once.
// Chromium: CDP Input.dispatchTouchEvent: touchStart and touchMove carry every active point, touchEnd the point that lifts
// (the browser makes one pointer, with its own id, per point).
// WebKit: PointerEvents dispatched on the element under the point, each with its own pointerId.
async function fingers(page, engine) {
  const active = new Map();
  let cdp = null;
  if (engine === 'chromium') cdp = await page.context().newCDPSession(page);
  const list = () => [...active.entries()].map(([id, [x, y]]) => ({ x, y, id, radiusX: 8, radiusY: 8, force: 1 }));
  const pe = (type, points) => page.evaluate(([type, points]) => {
    for (const { id, x, y } of points) {
      const el = document.elementFromPoint(x, y) ?? document.getElementById('c');
      el.dispatchEvent(new PointerEvent('pointer' + type, { pointerId: id, pointerType: 'touch', isPrimary: false, clientX: x, clientY: y, pressure: type === 'up' ? 0 : 0.5, bubbles: true, cancelable: true, composed: true }));
    }
  }, [type, points]);
  async function place(type, contacts) {
    const points = contacts.map(([id, x, y]) => {
      active.set(id, [x, y]);
      return { id, x, y };
    });
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: type === 'down' ? 'touchStart' : 'touchMove', touchPoints: list() });
    else await pe(type, points);
  }
  return {
    down: (id, x, y) => place('down', [[id, x, y]]),
    move: (id, x, y) => place('move', [[id, x, y]]),
    downTogether: (...contacts) => place('down', contacts),
    moveTogether: (...contacts) => place('move', contacts),
    // touchEnd lists the points that lift (checked: listing the ones that stay lifts those instead)
    async up(...ids) {
      const touchPoints = list().filter(point => ids.includes(point.id));
      for (const id of ids) active.delete(id);
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints });
      else await pe('up', touchPoints);
    },
    async tap(id, x, y) { await this.down(id, x, y); await this.up(id); },
    async clear() { for (const id of [...active.keys()]) await this.up(id); },
  };
}
// Board point (x across 0..1, y from -1 top to 1 bottom) to screen pixels.
const at = (st, x, y) => [st.board.bx + x * st.board.k, st.board.cy + y * st.board.k];
async function swipeByThumb(f, st, side, id) {
  const dir = side === 0 ? 1 : -1;
  await f.down(id, ...at(st, 0.5, dir * 0.77));
  await sleep(75);
  await f.move(id, ...at(st, 0.5, dir * 0.34));
  await f.up(id);
}

// WebKit has no CDP multi-touch. Time its two dispatched fingers inside the
// document so a busy test runner cannot delay one of the releases.
function webkitLaunchAtMarks(page, st) {
  return page.evaluate(async points => {
    const canvas = document.getElementById('c');
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const emit = (type, pointerId, [clientX, clientY]) => canvas.dispatchEvent(new PointerEvent(type, {
      pointerId, pointerType: 'touch', clientX, clientY, bubbles: true, cancelable: true,
    }));
    const holdMs = (window.duelState().d.targets[0] - 0.05) * 1000;
    return Promise.all(points.map(async (point, side) => {
      if (side === 1) await wait(220);
      emit('pointerdown', 66 + side, point);
      await wait(holdMs);
      const { d, held } = window.duelState();
      emit('pointerup', 66 + side, point);
      return { shots: d.shots, charge: d.charge[side], held };
    }));
  }, [at(st, 0.22, 0.73), at(st, 0.78, -0.73)]);
}

// Read the visible canvas drawing from one frame, without changing its input or clock.
function presentation(page) {
  return page.evaluate(() => new Promise(resolve => {
    const ctx = document.getElementById('c').getContext('2d');
    const { fillText, arc } = ctx, labels = [], bodies = [];
    const { k, H } = window.duelState().board;
    ctx.fillText = function(text, x, y) {
      const { b, d, f } = this.getTransform();
      labels.push({ text, direction: Math.sign(d), y: (b * x + d * y + f) * H / this.canvas.height });
      return fillText.call(this, text, x, y);
    };
    ctx.arc = function(x, y, r, ...angles) {
      if (x === 0 && y === 0 && Math.abs(r - 0.1 * k) < 1e-6) {
        const { b, d, f } = this.getTransform();
        const radius = r * Math.hypot(b, d);
        bodies.push({ top: f - radius, bottom: f + radius });
      }
      return arc.call(this, x, y, r, ...angles);
    };
    requestAnimationFrame(() => {
      ctx.fillText = fillText;
      ctx.arc = arc;
      resolve({ labels, bodies, height: ctx.canvas.height, phase: window.duelState().d?.st });
    });
  }));
}

// The tutorial ring is drawn only when the illustrated lantern has its glow.
async function checkDrawIntro(page) {
  const samples = await page.evaluate(() => new Promise(resolve => {
    const ctx = document.getElementById('c').getContext('2d');
    const { createRadialGradient, stroke } = ctx;
    const frames = [];
    let glow = false, tap = false;
    ctx.createRadialGradient = function(...args) { glow = true; return createRadialGradient.apply(this, args); };
    ctx.stroke = function(...args) {
      if (this.lineWidth === 3 && ['#c9502a', '#2a8f86'].includes(this.strokeStyle)) tap = true;
      return stroke.apply(this, args);
    };
    function sample() {
      if (window.duelState().phase !== 'intro') {
        ctx.createRadialGradient = createRadialGradient;
        ctx.stroke = stroke;
        resolve(frames);
        return;
      }
      frames.push({ glow, tap });
      glow = false; tap = false;
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }));
  assert.ok(samples.some(s => !s.glow) && samples.some(s => s.tap), 'the demo shows both a dark wait and a visible tap');
  assert.ok(samples.every(s => !s.tap || s.glow), 'the demo never pulses the tap ring before the lantern is lit');
}

async function open(browser, options) {
  const context = await browser.newContext(options), page = await context.newPage(), errors = [];
  const lab = await answerLab(context, base);
  context.labSent = lab.sent;
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  lab.watchFailures(page, r => errors.push(`request failed: ${r.url()} (${r.failure()?.errorText})`));
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  // Every pointer event the canvas sees, to show which ids came and went.
  await page.addInitScript(() => { window.__ptr = []; addEventListener('DOMContentLoaded', () => { const c = document.getElementById('c'); for (const t of ['pointerdown', 'pointerup', 'pointercancel']) c.addEventListener(t, e => window.__ptr.push([t, e.pointerId])); }); });
  cur = page;
  return { context, page, errors };
}
async function tapControl(page, selector) {
  const point = await page.locator(selector).evaluate(button => {
    const { x, y, width, height, right, bottom } = button.getBoundingClientRect();
    const cx = x + width / 2, cy = y + height / 2;
    return !button.disabled && width >= 48 && height >= 48 && x >= 0 && y >= 0 &&
      right <= innerWidth && bottom <= innerHeight && button.contains(document.elementFromPoint(cx, cy)) ? [cx, cy] : null;
  });
  assert.ok(point, `${selector} is enabled, in view, at least 48 px, and receives touch`);
  await page.touchscreen.tap(...point);
}
const localSend = page => page.evaluate(() => localStorage.setItem('hf-lab-send-localhost', '1'));

// A solo match against the first rank (Sprout), played by one thumb through real touch input, duel by duel the way a person would:
// tap fast at tug, tap when the lantern lights, tap when the firefly is on this side, repeat the lights, hold at sumo,
// hold and let go to keep the drop in the middle, chase the seed with the paddle. Returns the final state.
const PADXY = [[0.29, 0.36], [0.71, 0.36], [0.29, 0.72], [0.71, 0.72]];
async function soloByThumb(page, f, label, shot) {
  let st = await state(), taps = 0, mid = false, down = false, kind = null, tapped = -1, lastSwipe = 0;
  const t0 = Date.now();
  const hold = async (want, x, y) => { if (want && !down) { await f.down(1, x, y); down = true; } else if (!want && down) { await f.up(1); down = false; } };
  while (st.screen === 'play' && Date.now() - t0 < 150000) {
    if (st.kind !== kind || st.phase !== 'play') { if (down) await hold(false); kind = st.kind; }
    if (st.phase === 'play' && st.d) {
      const d = st.d, [cx, cy] = at(st, 0.5, 0.6);
      if (kind === 'tug') { await f.tap(2 + (taps++ % 4), cx + (taps % 3 - 1) * 30, cy); }
      else if (kind === 'draw') { if (d.st === 'lit' && tapped !== d.flashes) { tapped = d.flashes; await f.tap(2, cx, cy); } }
      else if (kind === 'catch') { if (d.mode !== 'hidden' && d.y > 0.06 && d.stun[0] <= 0) await f.tap(2, cx, cy); }
      else if (kind === 'memory') { if (d.st === 'answer' && !d.out[0] && d.idx[0] < d.seq.length) { const [x, y] = PADXY[d.seq[d.idx[0]]]; await f.tap(2, ...at(st, x, y)); } }
      else if (kind === 'sumo') await hold(true, cx, cy);
      else if (kind === 'pump') { if (d.st === 'pump' && !d.popped[0] && d.size[0] < 0.5) await f.tap(2, cx, cy); }
      else if (kind === 'snap') { if (d.st === 'turn' && d.same && tapped !== d.turns) { tapped = d.turns; await f.tap(2, cx, cy); } }
      else if (kind === 'potato') { if (d.st === 'hold' && d.at === 0 && d.fumble[0] <= 0) await f.tap(2, cx, cy); }
      else if (kind === 'balance') await hold(d.x[0] + d.v[0] * 0.35 < 0, cx, cy);
      else if (kind === 'swipe' && Date.now() - lastSwipe >= 230) {
        await swipeByThumb(f, st, 0, 1); lastSwipe = Date.now();
      } else if (kind === 'launch') {
        const target = d.targets[d.shots[0]];
        if (target !== undefined) await hold(d.charge[0] < target, cx, cy);
      }
      else if (kind === 'hockey') {
        const pk = d.puck, tx = pk.x + (pk.x < 0.5 ? 0.03 : -0.03), ty = pk.y > -0.05 ? pk.y + 0.12 : 0.75;
        const [x, y] = at(st, tx, Math.max(0.1, ty));
        if (!down) { await f.down(1, x, y); down = true; } else await f.move(1, x, y);
      }
      if (!mid && shot && kind === 'tug' && Math.abs(d.p) > 0.3) {
        const art = await presentation(page);
        assert.equal(art.bodies.length, 2, 'tug draws both players');
        assert.ok(art.bodies.every(b => b.top >= 0 && b.bottom <= art.height), 'both tug players fit as the ribbon moves');
        await capture(page, join(SHOTS, shot));
        mid = true;
      }
    }
    await sleep(kind === 'tug' ? 60 : 25);
    st = await state();
  }
  if (down) await hold(false);
  assert.equal(st.screen, 'end', `${label}: the match reaches the end card`);
  return st;
}

async function run(page, phone, engine) {
  const f = await fingers(page, engine);
  const press = selector => tapControl(page, selector);
  await page.goto(`${base}/duel/?seed=7`);
  await localSend(page);
  await page.reload();
  if (phone === 'webkit') {
    const viewport = page.viewportSize();
    await page.setViewportSize({ ...viewport, height: viewport.height + 1 });
    await page.setViewportSize(viewport);
  }
  await until(page, () => window.duelState && window.duelState().screen === 'menu', 'menu');
  assert.match(await page.textContent('#menu'), /Play is recorded for the game lab/, 'lab notice on the menu');
  const lines = await page.$$eval('#menu .card > p:not(:has(button)):not([class*="lab"])', ps => ps.filter(p => p.offsetParent && p.textContent.trim()).length);
  assert.equal(lines, 1, 'the first screen shows one short line');
  let st = await state();
  assert.ok(st.minTouchPx >= 48, `menu touch targets at least 48 px (${st.minTouchPx.toFixed(0)})`);
  await sleep(300);
  await capture(page, join(SHOTS, `${phone}-1-menu.png`));
  await press('#toSolo');
  assert.ok(await page.isDisabled('[data-rank="1"]'), 'rank 1 is locked before rank 0 is beaten');
  await capture(page, join(SHOTS, `${phone}-1b-levels.png`));

  // 1. A first-ever match against the first rank (Sprout), by thumb taps. It opens with tug of war; the countdown shows the picture.
  await press('[data-rank="0"]');
  st = await state();
  assert.ok(st.screen === 'play' && st.solo === 'r0' && st.phase === 'intro', 'solo match starts with a countdown');
  assert.equal(st.kind, 'tug', 'a first-ever match opens with tug of war');
  await sleep(1300);
  await capture(page, join(SHOTS, `${phone}-2-countdown.png`));
  await until(page, () => window.duelState().phase === 'play', 'the first duel starts');
  assert.equal(await page.evaluate(() => localStorage.getItem('duel:hint')), null, 'no hint key before any input');
  await until(page, () => document.querySelector('#hint-bottom .kit-hint.on'), 'the first duel shows the solo hint');
  assert.equal(await page.locator('#hint-top .kit-hint.on').count(), 0, 'the bot seat does not show a hint');
  await press('#pause'); await press('#quit');
  await press('#toSolo'); await press('[data-rank="0"]');
  await until(page, () => document.querySelector('#hint-bottom .kit-hint.on'), 'leaving and restarting before any gameplay input keeps the hint');
  st = await soloByThumb(page, f, 'solo vs rank 0', `${phone}-3-mid-tug.png`);
  assert.equal(await page.evaluate(() => localStorage.getItem('duel:hint')), '1', 'the first tap in play retires the hint');
  assert.equal(st.winner, 0, `the thumb beats the rank-0 bot (${st.score.join('-')}, duels ${st.duels.map(d => d.kind).join(' ')})`);
  assert.equal(st.save.ladder.ranks[0]?.won, 1, 'the win is saved on the ladder');
  assert.equal(st.save.ladder.top, 1, 'the win opens the next rank');
  assert.deepEqual(st.save.solo.easy, { won: 0, run: 0, best: 0 }, 'the first version\'s records stay as they were');
  await sleep(700);
  await capture(page, join(SHOTS, `${phone}-4-end-solo.png`));
  assert.ok(await page.isVisible('#re0'), 'rematch button on the bottom');
  await sleep(300);
  const runs = page.context().labSent.filter(r => r.game === 'duel' && r.kind === 'run' && r.data.outcome === 'won');
  assert.equal(runs.length, 1, 'the match was sent to the lab once, as won');
  const duelsSent = runs[0].data.events.filter(e => e.type === 'duel');
  assert.ok(duelsSent.length >= 3 && duelsSent.every(e => KINDS.includes(e.data.kind) && [0, 1, -1].includes(e.data.winner) && e.data.ms > 0 && e.data.solo === true), 'each duel recorded with kind, winner, duration and solo');

  // 2. Solo rematch: the bot's side is always ready, so one tap starts it.
  await press('#re0');
  await until(page, () => window.duelState().screen === 'play', 'solo rematch starts with one tap', 3000);
  await press('#pause'); assert.ok((await state()).paused, 'pause button pauses');
  const tp = (await state()).t; await sleep(400); assert.equal((await state()).t, tp, 'time stands still while paused');
  await press('#resume');
  await until(page, t => window.duelState().t > t, 'time moves after resume', 3000, tp);
  await page.keyboard.down('p');
  assert.ok((await state()).paused, 'the pause key toggles once');
  await page.keyboard.down('p');
  assert.ok((await state()).paused, 'holding the pause key cannot resume play');
  await page.keyboard.up('p');
  await page.keyboard.press('p');
  assert.equal((await state()).paused, false, 'a fresh key press resumes play');
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  assert.ok((await state()).paused, 'losing focus pauses');
  await press('#quit');
  st = await state();
  assert.equal(st.screen, 'menu', 'Menu from the pause card');
  await press('#toSolo');
  assert.ok(!(await page.isDisabled('[data-rank="1"]')), 'beating rank 0 opens rank 1');
  await press('#solo .back');

  // 3. Two players, two thumbs at once: tug of war, both tapping together; the bottom taps twice as often.
  await page.goto(`${base}/duel/?seed=11&only=tug&fast=1&hint=hand`);
  await press('#play');
  await until(page, () => window.duelState().phase === 'play', 'friend tug starts');
  await until(page, () => document.querySelectorAll('.hint-side .kit-hint.on').length === 2, 'both players see the tap hint');
  const mirror = await page.evaluate(() => {
    const bottom = document.querySelector('#hint-bottom .kit-hint').getBoundingClientRect();
    const top = document.querySelector('#hint-top .kit-hint').getBoundingClientRect();
    const rotate = new DOMMatrix(getComputedStyle(document.getElementById('hint-top')).transform);
    return { centered: Math.abs(top.x - bottom.x) < 1, mirrored: Math.abs(top.y + bottom.y - innerHeight) < 2, above: top.y < innerHeight / 2, flipped: rotate.a === -1 && rotate.d === -1 };
  });
  assert.deepEqual(mirror, { centered: true, mirrored: true, above: true, flipped: true }, 'the top hint mirrors position and orientation');
  await sleep(600);
  await capture(page, join(SHOTS, `${phone}-two-tap-hints.png`));
  st = await state();
  await f.tap(10, ...at(st, 0.5, 0.6));
  assert.equal(await page.locator('.hint-side .kit-hint').count(), 0, 'the first tap retires both copies of the shared hint');
  await f.tap(20, ...at(st, 0.5, -0.6));
  let n = 0, shot = false;
  for (let guard = 0; guard < 400; guard++) {
    st = await state();
    if (st.screen !== 'play') break;
    if (st.phase !== 'play') { await sleep(100); continue; }
    const [bx0, by0] = at(st, 0.4, 0.6), [tx0, ty0] = at(st, 0.6, -0.6);
    await f.down(10, bx0, by0); await f.down(20, tx0, ty0);        // both down together
    await f.up(10); await f.up(20);
    await f.tap(11, bx0 + 20, by0 + 10);                             // and the bottom once more
    n++;
    if (!shot && n === 12) { await capture(page, join(SHOTS, `${phone}-5-two-thumbs-tug.png`)); shot = true; }
    await sleep(60);
  }
  st = await state();
  assert.equal(st.screen, 'end', 'the two-player match ends');
  assert.equal(st.winner, 0, `the faster thumb wins every duel (${st.score.join('-')})`);
  for (const i of [0, 1]) {
    assert.equal(await page.textContent(`#score${i}`), `You ${st.score[i]}–${st.score[1 - i]} Friend`, 'each player sees their score first');
  }
  const ptr = await page.evaluate(() => window.__ptr);
  const downs = new Set(ptr.filter(p => p[0] === 'pointerdown').map(p => p[1]));
  assert.ok(downs.size >= 3, `separate pointer ids reached the page (${[...downs].join(', ')})`);
  await sleep(500);
  await capture(page, join(SHOTS, `${phone}-6-end-friends.png`));
  const portrait = page.viewportSize();
  await page.setViewportSize({ width: portrait.height, height: 342 });
  const endFits = await page.evaluate(() => {
    const top = document.querySelector('#half1').getBoundingClientRect();
    const bottom = document.querySelector('#half0').getBoundingClientRect();
    return top.top === 0 && top.bottom === innerHeight / 2 && bottom.top === top.bottom && bottom.bottom === innerHeight
      && [...document.querySelectorAll('#end button')].every(button => {
        const box = button.getBoundingClientRect();
        return box.height >= 48 && box.top >= 0 && box.bottom <= innerHeight
          && document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === button;
      });
  });
  assert.ok(endFits, 'both result halves and all three controls fit and receive taps at 342 px height');
  await capture(page, join(SHOTS, `${phone}-landscape-end.png`));
  await page.setViewportSize(portrait);
  // Both must tap Rematch.
  await press('#re0');
  await sleep(400);
  assert.equal((await state()).screen, 'end', 'one rematch tap is not enough with a friend');
  assert.deepEqual((await state()).ready, [true, false]);
  await capture(page, join(SHOTS, `${phone}-7-one-ready.png`));
  await press('#re1');
  await until(page, () => window.duelState().screen === 'play', 'both rematch taps start a new match', 3000);
  assert.equal((await state()).matchNo, 2, 'the rematch is the second match since the page loaded');
  assert.equal((await state()).save.friend.run, 1, 'the bottom side has one win in a row');

  // 4. Hold and tap at once: sumo. The top holds; the bottom taps and lets go; the top must still be holding.
  await page.goto(`${base}/duel/?seed=5&only=sumo&fast=1`);
  await press('#play');
  await until(page, () => window.duelState().phase === 'play', 'sumo starts');
  st = await state();
  const [sx0, sy0] = at(st, 0.5, -0.6), [sx1, sy1] = at(st, 0.5, 0.6);
  await f.down(30, sx0, sy0);
  await sleep(150);
  await f.tap(31, sx1, sy1);
  await sleep(100);
  st = await state();
  assert.deepEqual(st.held, [false, true], 'after the bottom lets go, the top finger still holds');
  assert.ok(st.d.held[1] && !st.d.held[0], 'the top beetle pushes, the bottom one does not');
  await f.down(32, sx1, sy1); await sleep(400);
  st = await state();
  assert.ok(st.d.held[0] && st.d.held[1], 'both beetles push with two fingers down');
  await capture(page, join(SHOTS, `${phone}-8-sumo-both-hold.png`));
  await f.up(30); await sleep(100);
  st = await state();
  assert.deepEqual(st.held, [true, false], 'lifting the top finger frees only the top');
  await f.clear();

  // 4b. Balloon: two fingers landing in one task (one tick) pump once; a contact the system cancels before the next
  // tick takes its tap back.
  await page.goto(`${base}/duel/?seed=5&only=pump&fast=1`);
  await press('#play');
  await until(page, () => window.duelState().phase === 'play' && window.duelState().d.st === 'pump', 'balloon starts');
  st = await state();
  const pumps = (type2, [x, y]) => page.evaluate(([type2, x, y]) => {
    const c = document.getElementById('c'), before = window.duelState().d.taps[0];
    const ev = (t, id) => c.dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
    ev('pointerdown', 41); ev(type2 === 'cancel' ? 'pointercancel' : 'pointerdown', type2 === 'cancel' ? 41 : 42);
    return new Promise(done => setTimeout(() => { ev('pointerup', 41); ev('pointerup', 42); done(window.duelState().d.taps[0] - before); }, 120));
  }, [type2, x, y]);
  assert.equal(await pumps('two', at(st, 0.5, 0.6)), 1, 'two fingers on one tick pump the balloon once');
  assert.equal(await pumps('cancel', at(st, 0.5, 0.6)), 0, 'a cancelled contact pumps nothing');
  await f.clear();

  // 5. Two paddles dragged at once to different places; a top finger that wanders into the bottom half stays the top's.
  await page.goto(`${base}/duel/?seed=5&only=hockey&fast=1`);
  await press('#play');
  await until(page, () => window.duelState().phase === 'play', 'hockey starts');
  st = await state();
  const B0 = at(st, 0.5, 0.78), T0 = at(st, 0.5, -0.78), B1 = at(st, 0.25, 0.55), T1 = at(st, 0.75, -0.45);
  await f.down(40, ...B0); await f.down(41, ...T0);
  for (let i = 1; i <= 10; i++) {
    await f.move(40, B0[0] + (B1[0] - B0[0]) * i / 10, B0[1] + (B1[1] - B0[1]) * i / 10);
    await f.move(41, T0[0] + (T1[0] - T0[0]) * i / 10, T0[1] + (T1[1] - T0[1]) * i / 10);
    await sleep(16);
  }
  await sleep(300);
  st = await state();
  const near = (p, x, y) => Math.hypot(p.x - x, p.y - y) < 0.05;
  assert.ok(near(st.d.pads[0], 0.25, 0.55) && near(st.d.pads[1], 0.75, -0.45), `each paddle follows its own finger (bottom ${st.d.pads[0].x.toFixed(2)},${st.d.pads[0].y.toFixed(2)} top ${st.d.pads[1].x.toFixed(2)},${st.d.pads[1].y.toFixed(2)})`);
  await capture(page, join(SHOTS, `${phone}-9-hockey-two-paddles.png`));
  // The top finger crosses into the bottom half: the top paddle stops at the middle, the bottom paddle stays put.
  const T2 = at(st, 0.75, 0.4);
  for (let i = 1; i <= 8; i++) { await f.move(41, T1[0] + (T2[0] - T1[0]) * i / 8, T1[1] + (T2[1] - T1[1]) * i / 8); await sleep(16); }
  await sleep(300);
  st = await state();
  assert.ok(st.d.pads[1].y < 0 && near(st.d.pads[0], 0.25, 0.55), `a top finger in the bottom half moves only the top paddle, to the middle (top y ${st.d.pads[1].y.toFixed(2)})`);
  assert.equal(st.pointers.find(p => p.id === 41 || p.side === 1)?.side, 1, 'that finger still belongs to the top');
  // The bottom finger lifts; the top keeps control.
  await f.up(40);
  const T3 = at(st, 0.3, -0.5);
  for (let i = 1; i <= 8; i++) { await f.move(41, T2[0] + (T3[0] - T2[0]) * i / 8, T2[1] + (T3[1] - T2[1]) * i / 8); await sleep(16); }
  await sleep(300);
  st = await state();
  assert.ok(near(st.d.pads[1], 0.3, -0.5) && near(st.d.pads[0], 0.25, 0.55), 'after the bottom lets go, the top still steers its own paddle');
  await f.clear();

  // 6. Every duel, forced with ?only=, a few seconds of play with both thumbs; screenshots of each.
  for (const kind of KINDS) {
    await page.goto(`${base}/duel/?seed=21&only=${kind}${kind === 'draw' ? '' : '&fast=1'}`);
    await press('#play');
    if (phone === 'webkit' || kind === 'swipe' || kind === 'launch') { await sleep(500); await capture(page, join(SHOTS, `${phone}-intro-${kind}.png`)); }
    if (kind === 'draw') await checkDrawIntro(page);
    await until(page, () => window.duelState().phase === 'play', `${kind} starts`);
    st = await state();
    assert.ok(st.minTouchPx >= 48, `${kind}: touch targets at least 48 px (${st.minTouchPx.toFixed(0)})`);
    if (kind === 'swipe') {
      await f.tap(64, ...at(st, 0.5, 0.77));
      await f.down(65, ...at(st, 0.5, -0.77));
      await sleep(550);
      await f.move(65, ...at(st, 0.5, -0.34));
      await f.up(65);
      await until(page, t => window.duelState().t > t + 0.05, 'swipe inputs reach the simulation', 3000, (await state()).t);
      assert.deepEqual((await state()).d.strokes, [0, 0], 'the race rejects a tap and a slow drag');
      await swipeByThumb(f, st, 0, 64);
      await swipeByThumb(f, st, 1, 65);
      await until(page, () => window.duelState().d.strokes.every(n => n === 1), 'a flick toward center scores for each seat');
      await sleep(200);
      await swipeByThumb(f, st, 0, 64);
      await until(page, () => window.duelState().d.strokes[0] === 2, 'a second bottom flick advances only its racer');
      assert.deepEqual((await state()).d.strokes, [2, 1]);
      await sleep(200);
      await f.downTogether([64, ...at(st, 0.5, 0.28)], [65, ...at(st, 0.5, -0.28)]);
      await f.moveTogether([64, ...at(st, 0.5, 0.03)], [65, ...at(st, 0.5, -0.03)]);
      await f.up(64, 65);
      await until(page, () => window.duelState().d.strokes.join(',') === '3,2', 'flicks from the displayed finish area advance both beetles');
      await capture(page, join(SHOTS, `${phone}-play-swipe.png`));
    } else if (kind === 'launch') {
      await page.touchscreen.tap(...at(st, 0.22, 0.73));
      if (phone === 'webkit') {
        const [bottom, top] = await webkitLaunchAtMarks(page, st);
        assert.deepEqual(bottom.held, [true, true], 'both thumbs hold before the bottom releases');
        assert.ok(bottom.charge >= 0.6, 'the meter fills under a held thumb');
        assert.deepEqual(bottom.shots, [0, 0], 'tapping and holding do not score before release');
        assert.deepEqual(top.shots, [1, 0], 'top keeps holding while bottom releases');
      } else {
        await f.down(66, ...at(st, 0.22, 0.73));
        await sleep(220);
        await f.down(67, ...at(st, 0.78, -0.73));
        await until(page, () => window.duelState().d.charge[0] >= 0.6, 'the meter fills under a held thumb');
        assert.deepEqual((await state()).d.shots, [0, 0], 'tapping and holding do not score before release');
        await until(page, () => { const d = window.duelState().d; return d.charge[0] >= d.targets[0] - 0.085; }, 'bottom approaches the target mark');
        await f.up(66);
        await until(page, () => window.duelState().d.shots[0] === 1, 'bottom releases one shot');
        assert.equal((await state()).d.shots[1], 0, 'top keeps holding while bottom releases');
        await until(page, () => { const d = window.duelState().d; return d.charge[1] >= d.targets[0] - 0.085; }, 'top approaches the target mark');
        await f.up(67);
      }
      await until(page, () => window.duelState().d.shots.join(',') === '1,1', 'each seat releases one shot');
      assert.ok((await state()).d.scores.every(points => points >= 60), 'each thumb scores by releasing near the mark');
      await capture(page, join(SHOTS, `${phone}-scored-launch.png`));
      await f.down(66, ...at(st, 0.5, 0.75));
      await until(page, () => window.duelState().d.charge[0] >= 0.2, 'bottom starts another hold');
      await capture(page, join(SHOTS, `${phone}-play-launch.png`));
      await press('#pause'); await press('#resume');
      await f.up(66);
      await until(page, () => window.duelState().d.charge[0] === 0, 'pause clears the unfinished hold');
      assert.deepEqual((await state()).d.shots, [1, 1], 'lifting after a pause cannot fire the interrupted shot');
      await f.down(66, ...at(st, 0.5, 0.75));
      await f.down(67, ...at(st, 0.5, -0.75));
      await until(page, () => window.duelState().d.charge.every(n => n >= 0.2), 'both thumbs are charging before rotation');
      await page.setViewportSize({ width: portrait.height, height: portrait.width });
      await until(page, () => window.duelState().board.W > window.duelState().board.H, 'the canvas follows rotation');
      assert.deepEqual((await state()).held, [false, false], 'rotation cancels both old touch coordinates');
      await until(page, () => window.duelState().d.charge.every(n => n === 0), 'rotation clears the unfinished charge');
      await f.clear();
      assert.deepEqual((await state()).d.shots, [1, 1], 'lifting after rotation cannot fire either interrupted shot');
      await capture(page, join(SHOTS, `${phone}-landscape-launch.png`));
      st = await state();
      for (let shot = 1; shot < LAUNCH.shots; shot++) {
        await f.downTogether([66, ...at(st, 0.22, 0.73)], [67, ...at(st, 0.78, -0.73)]);
        await until(page, i => {
          const { d } = window.duelState();
          return d.charge.every(n => n >= d.targets[i] - 0.05);
        }, 'both thumbs reach their mark again after rotation', 3000, shot);
        await f.up(66, 67);
        await until(page, n => window.duelState().d.shots.every(v => v === n), 'both releases score once', 3000, shot + 1);
      }
      const finished = await state(), art = await presentation(page);
      assert.equal(finished.phase, 'result', `${LAUNCH.shots} shots from each seat finish Seed Launch`);
      for (const [i, points] of finished.d.scores.entries()) {
        const direction = i === 0 ? 1 : -1;
        const score = art.labels.find(label => label.text === `${points} pts` && label.direction === direction);
        assert.ok(score && direction * (score.y - finished.board.cy) >= 0.8 * finished.board.k, 'the final total is clear of the result text');
      }
      await capture(page, join(SHOTS, `${phone}-landscape-launch-result.png`));
      await until(page, () => window.duelState().phase === 'play', 'the next duel starts');
      const saved = (await state()).save;
      await page.reload();
      await until(page, () => window.duelState?.().screen === 'menu', 'reloading mid-duel returns to the menu');
      assert.deepEqual((await state()).save, saved, 'reloading mid-duel keeps completed progression');
      await page.setViewportSize({ width: portrait.height, height: 280 });
      const canScroll = await page.evaluate(() => {
        const menu = document.querySelector('#menu');
        return getComputedStyle(menu).touchAction === 'manipulation' // pan and pinch (kit/zoom.js playZoom)
          && [document.documentElement, document.body].every(el => getComputedStyle(el).touchAction !== 'none')
          && menu.scrollHeight > menu.clientHeight && menu.firstElementChild.getBoundingClientRect().top >= 0;
      });
      assert.ok(canScroll, 'short landscape menus start at the top and allow touch scrolling');
      await page.locator('#menu').evaluate(menu => { menu.scrollTop = menu.scrollHeight; });
      const sound = (await state()).sound;
      await press('#sound1');
      assert.equal((await state()).sound, !sound, 'a control reached by scrolling in short landscape receives a tap');
      await press('#sound1');
      await page.setViewportSize(portrait);
      continue;
    } else {
      if (kind === 'draw') {
        for (const [stage, text] of [['wait', 'Wait for the light'], ['lit', 'Tap now!']]) {
          let art;
          do {
            await until(page, phase => window.duelState().d?.st === phase, `quick draw enters ${stage}`, 6000, stage);
            art = await presentation(page);
          } while (art.phase !== stage);
          assert.deepEqual(art.labels.filter(label => label.text === text).map(label => label.direction), [1, -1], `both players see ${text} in their own direction`);
        }
      }
      const t0 = Date.now();
      let i = 0;
      while (Date.now() - t0 < 3500) {
        st = await state(); if (st.phase !== 'play') break;
        if (kind === 'memory' && st.d.st === 'answer') {
          const P0 = [[0.29, 0.36], [0.71, 0.36], [0.29, 0.72], [0.71, 0.72]];
          const want = st.d.seq[st.d.idx[0]];
          if (want !== undefined && !st.d.out[0]) await f.tap(50, ...at(st, P0[want][0], P0[want][1]));
        } else if (kind === 'sumo' || kind === 'balance') { if (i % 6 === 0) await f.down(51, ...at(st, 0.5, 0.6)); if (i % 6 === 3) await f.up(51); }
        else if (kind === 'hockey') { const pk = st.d.puck; await f.down(52, ...at(st, pk.x, Math.max(0.15, pk.y + 0.1))); }
        else await f.tap(53, ...at(st, 0.5, 0.6));
        if (i === 8) await capture(page, join(SHOTS, `${phone}-play-${kind}.png`));
        i++; await sleep(90);
      }
    }
    await f.clear();
    await press('#pause'); await press('#quit');
    await sleep(200);
  }
  // A memory duel answered correctly by thumb wins the round.
  await page.goto(`${base}/duel/?seed=9&only=memory&fast=1`);
  await press('#toSolo'); await press('[data-rank="0"]');
  for (let guard = 0; guard < 300; guard++) {
    st = await state();
    if (st.phase === 'result' || st.screen !== 'play') break;
    if (st.phase === 'play' && st.d.st === 'answer' && !st.d.out[0] && st.d.idx[0] < st.d.seq.length) {
      const P0 = [[0.29, 0.36], [0.71, 0.36], [0.29, 0.72], [0.71, 0.72]], want = st.d.seq[st.d.idx[0]];
      await f.tap(60, ...at(st, P0[want][0], P0[want][1]));
    }
    await sleep(60);
  }
  st = await state();
  assert.equal(st.duels[0]?.winner, 0, 'repeating the lights by thumb wins the memory duel against the first rank (Sprout)');
}

// A small screen and a desktop window with a mouse and the keyboard.
async function small(browser) {
  const { context, page, errors } = await open(browser, { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(`${base}/duel/`);
  await sleep(300);
  await capture(page, join(SHOTS, 'small-360-menu.png'));
  await page.goto(`${base}/duel/?seed=4&only=memory&fast=1`);
  await page.click('#play');
  await until(page, () => window.duelState().phase === 'play', 'small memory');
  await sleep(1200);
  const st = await state(page);
  assert.ok(st.minTouchPx >= 48, `360 px: touch targets at least 48 px (${st.minTouchPx.toFixed(0)})`);
  await capture(page, join(SHOTS, 'small-360-memory.png'));
  await page.click('#pause'); await page.click('#quit');
  assert.deepEqual(errors, [], 'page errors on the small screen');
  await context.close();
}
async function desktop(browser) {
  const { context, page, errors } = await open(browser, { viewport: { width: 1280, height: 800 } });
  await page.goto(`${base}/duel/?seed=3&only=tug&fast=1`);
  assert.ok(await page.isVisible('text=Space is your thumb'), 'the menu tells a computer player about the keyboard');
  await page.click('#toSolo'); await page.click('[data-rank="0"]');
  await until(page, () => window.duelState().phase === 'play', 'desktop tug starts');
  for (let i = 0; i < 400; i++) { const st = await state(page); if (st.screen !== 'play') break; if (st.phase === 'play') await page.keyboard.press('Space'); await sleep(60); }
  const st = await state(page);
  assert.equal(st.screen, 'end', 'the keyboard plays a match to the end');
  assert.equal(st.winner, 0, 'Space taps beat the rank-0 bot at tug');
  assert.equal(await page.textContent('#score0'), `You ${st.score.join('–')} Bot`);
  await sleep(500);
  await capture(page, join(SHOTS, 'desktop-end.png'));
  // the mouse drags a paddle
  await page.goto(`${base}/duel/?seed=3&only=hockey&fast=1`);
  await page.click('#play');
  await until(page, () => window.duelState().phase === 'play', 'desktop hockey');
  const s0 = await state(page), [x0, y0] = at(s0, 0.5, 0.78), [x1, y1] = at(s0, 0.3, 0.5);
  await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 10 }); await sleep(300);
  const s1 = await state(page);
  assert.ok(Math.hypot(s1.d.pads[0].x - 0.3, s1.d.pads[0].y - 0.5) < 0.05, 'the mouse drags the bottom paddle');
  await capture(page, join(SHOTS, 'desktop-hockey.png'));
  await page.mouse.up();
  await page.goto(`${base}/duel/?seed=3&only=swipe&fast=1`);
  await step('Enter starts Beetle race and focuses the board', () => playFocus(page, '#play', '#c'));
  await until(page, () => window.duelState().phase === 'play', 'desktop swipe');
  assert.equal(await page.getByRole('application', { name: /Beetle race.*17 flicks.*17s.*You 0–0 Friend/ }).count(), 1);
  assert.match(await page.getAttribute('#c', 'aria-description'), /Space or ↑/);
  const race = await presentation(page);
  assert.deepEqual(race.labels.filter(l => /^0\/17 · \d+s left$/.test(l.text)).map(l => l.direction), [1, -1], 'both players see the race clock');
  await step('ArrowUp flicks the beetle', () => page.keyboard.press('ArrowUp'));
  await until(page, () => window.duelState().d.strokes[0] === 1, 'ArrowUp scores a swipe');
  await until(page, () => { const { d } = window.duelState(); return d.t - d.last[0] > 1; }, 'the race clock advances after ArrowUp');
  await step('Space flicks the beetle', () => page.keyboard.down('Space'));
  await until(page, () => window.duelState().d.strokes[0] === 2, 'Space scores a swipe');
  await until(page, () => { const { d } = window.duelState(); return d.t - d.last[0] > 0.3; }, 'Space stays down past the flick cooldown');
  await step('Space auto-repeat', () => page.keyboard.down('Space'));
  await step('Release Space after the flick', () => page.keyboard.up('Space'));
  await until(page, () => window.duelState().phase === 'result', 'Beetle race times out', 30000);
  assert.deepEqual((await state(page)).d.strokes, [2, 0], 'holding Space gives no extra flicks');
  assert.equal((await presentation(page)).labels.filter(l => l.text.includes('Time’s up!')).length, 2);
  assert.match(await page.textContent('#duelStatus'), /Time’s up!.*You 1–0 Friend/);
  await page.goto(`${base}/duel/?seed=3&only=launch&fast=1`);
  await page.click('#play');
  await until(page, () => window.duelState().phase === 'play', 'desktop launch');
  await page.keyboard.down('Space');
  await until(page, () => { const d = window.duelState().d; return d.charge[0] >= d.targets[0] - 0.05; }, 'Space charges the launch');
  await page.keyboard.up('Space');
  await until(page, () => window.duelState().d.scores[0] >= 60, 'releasing Space scores the launch');
  assert.deepEqual(errors, [], 'page errors on desktop');
  await context.close();
}

// Practice (lab-mvzr, 2026-12-22): one duel again and again with a slow partner or nobody. It saves nothing and opens no
// room. Also here: the ladder's last rows can be reached and say so, and quick draw tells the side that waited why it
// got the flash. Runs alone with `node check.mjs chromium practice`.
async function practice(browser) {
  const SEEDED = { 'duel-save': JSON.stringify({ v: 1, sound: false, matches: 9, friend: { side: 1, run: 2, best: 3 }, solo: { easy: { won: 1, run: 0, best: 1 }, medium: { won: 0, run: 0, best: 0 }, hard: { won: 0, run: 0, best: 0 } } }),
    'duel-ladder': JSON.stringify({ top: 3, ranks: { 0: { won: 2, run: 2, best: 2 }, 2: { won: 3, run: 3, best: 3 } }, crowns: 0 }) };
  // Everything the page keeps, but the recorder's own keys and practice's own new option.
  const stored = page => page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter(k => !k.startsWith('hf-lab-') && k !== 'duel:set:partner').sort().map(k => [k, localStorage.getItem(k)])));
  for (const [name, seeded] of [['a returning player', SEEDED], ['a new player', {}]]) {
    const { context, page, errors } = await open(browser, { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const sockets = []; page.on('websocket', ws => sockets.push(ws.url()));
    await page.addInitScript(seeded => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(seeded)) localStorage.setItem(k, v); } }, seeded);
    await page.goto(`${base}/duel/?seed=5&fast=1`);
    await page.touchscreen.tap(180, 30); // any first touch marks the game opened for the homes (kit/home.js), practice or not
    await sleep(200);
    const before = await stored(page), top = seeded === SEEDED ? 3 : 0;
    await step(`${name}: Practice is on the menu and lists the open duels with their rules`, async () => {
      await tapControl(page, '#toPractice');
      assert.equal((await state(page)).screen, 'practice');
      const rows = await page.$$eval('#kinds button', bs => bs.map(b => [b.dataset.kind, b.querySelector('small').textContent]));
      assert.deepEqual(rows.map(r => r[0]), KINDS.filter(k => unlockedAt(top).includes(k)), 'the duels open on the ladder');
      assert.equal(Object.fromEntries(rows).draw, 'Wait for the light, then tap first');
      assert.ok(rows.every(r => r[1].length > 8), 'each duel says what it wants');
      if (name === 'a returning player') await capture(page, join(SHOTS, 'practice-1-list.png'));
    });
    await step(`${name}: tug with nobody on the other side goes on past a whole match and keeps no score`, async () => {
      await page.tap('#practiceSet button:nth-of-type(2)');
      await page.tap('#kinds [data-kind="tug"]');
      const first = await state(page);
      assert.deepEqual(first.practice, { kind: 'tug', partner: 'none', duels: 0, won: 0 });
      for (let n = 0; n < 3000; n++) { const st = await state(page); if (st.practice.duels >= 5) break; assert.equal(st.screen, 'play'); assert.equal(st.hint, false, 'no first-time hint in practice'); if (st.phase === 'play') await page.touchscreen.tap(180, 600); await sleep(30); }
      const st = await state(page);
      assert.ok(st.practice.duels >= 5 && st.practice.won >= 5, `five duels won in a row, one more than a match holds (${JSON.stringify(st.practice)})`);
      assert.equal(st.screen, 'play'); assert.equal(st.matchNo, first.matchNo);
      assert.deepEqual(st.save, first.save, 'the save in memory is as it was');
      assert.equal(await stored(page), before, 'storage is byte for byte as it was');
      if (name === 'a returning player') await capture(page, join(SHOTS, 'practice-2-tug.png'));
    });
    await step(`${name}: the pause card says nothing counts and leads to another duel`, async () => {
      await page.tap('#pause');
      assert.ok(await page.isVisible('#practiceLine') && await page.isVisible('#otherDuel'));
      if (name === 'a returning player') await capture(page, join(SHOTS, 'practice-3-paused.png'));
      await tapControl(page, '#otherDuel');
      const st = await state(page);
      assert.equal(st.screen, 'practice'); assert.equal(st.practice, null);
    });
    await step(`${name}: a slow partner plays the other side; leaving by Menu or by closing the page saves nothing`, async () => {
      await page.tap('#practiceSet button:nth-of-type(1)');
      await page.tap('#kinds [data-kind="pump"]');
      await until(page, () => window.duelState().phase === 'play', 'practice balloon');
      for (let n = 0; n < 4; n++) { await page.touchscreen.tap(180, 600); await sleep(80); }
      await until(page, () => window.duelState().d.size[1] > 0, 'the slow partner pumps');
      await page.tap('#pause'); await page.tap('#quit');
      assert.equal((await state(page)).screen, 'menu');
      assert.equal(await stored(page), before, 'after Menu');
      await page.tap('#toPractice'); await page.tap('#kinds [data-kind="catch"]');
      await until(page, () => window.duelState().phase === 'play', 'practice firefly');
      await page.goto(`${base}/duel/?seed=5&fast=1`, { waitUntil: 'domcontentloaded' });
      await until(page, () => window.duelState?.().screen === 'menu', 'the page again');
      assert.equal(await stored(page), before, 'after closing the page in the middle of a duel');
      assert.deepEqual(sockets, [], 'practice opens no room');
    });
    if (name === 'a returning player') {
      await step('a short phone: the ladder scrolls to The Final and an arrow says there is more', async () => {
        await page.setViewportSize({ width: 360, height: 640 });
        await page.tap('#toSolo'); await sleep(200);
        assert.ok(await page.$eval('#ranks', el => el.classList.contains('more')), 'the arrow shows while rows are below');
        await capture(page, join(SHOTS, 'practice-4-ladder-640.png'));
        await page.$eval('#ranks', el => { el.scrollTop = el.scrollHeight; }); await sleep(200);
        assert.ok(await page.$eval('#ranks', el => { const a = el.lastElementChild.getBoundingClientRect(), b = el.getBoundingClientRect(); return !el.classList.contains('more') && a.bottom <= b.bottom + 1 && /The Final/.test(el.lastElementChild.textContent); }), 'The Final is whole at the end, and the arrow is gone');
        await page.setViewportSize({ width: 412, height: 839 }); await sleep(200);
        assert.ok(await page.$eval('#ranks', el => el.scrollHeight <= el.clientHeight + 1), 'a tall phone shows all eight ranks at once');
        await page.tap('#solo .back');
      });
    }
    assert.deepEqual(errors, [], `page errors in practice (${name})`);
    await context.close();
  }
  // A fresh device: the Sound switch on practice's pause card keeps the Sound choice and makes no ladder key.
  {
    const { context, page, errors } = await open(browser, { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(`${base}/duel/?seed=5&fast=1`);
    await step('a new player: Sound on the practice pause card writes the Sound choice and no ladder', async () => {
      await page.tap('#toPractice'); await page.tap('#kinds [data-kind="tug"]');
      await until(page, () => window.duelState().phase === 'play', 'practice tug');
      await page.tap('#pause'); await page.tap('#sound2');
      const kept = await page.evaluate(() => [localStorage.getItem('duel-save'), localStorage.getItem('duel-ladder')]);
      assert.equal(JSON.parse(kept[0]).sound, false, 'the Sound choice is kept'); assert.equal(JSON.parse(kept[0]).matches, 0);
      assert.equal(kept[1], null, 'no ladder key from practice');
      await page.tap('#quit');
    });
    assert.deepEqual(errors, [], 'page errors on a fresh device');
    await context.close();
  }
  // With ?seed= a practice session takes none of the seeded matches: the next ladder match opens as it would without one.
  await step('a seeded ladder match opens the same after a practice session', async () => {
    const opener = async practised => {
      const { context, page } = await open(browser, { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await page.addInitScript(seeded => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(seeded)) localStorage.setItem(k, v); } }, SEEDED);
      await page.goto(`${base}/duel/?seed=5&fast=1`);
      if (practised) {
        await page.tap('#toPractice'); await page.tap('#kinds [data-kind="tug"]');
        await until(page, () => window.duelState().phase === 'play', 'practice before the ladder');
        await page.tap('#pause'); await page.tap('#quit');
      }
      await page.tap('#toSolo'); await page.tap('[data-rank="3"]');
      await until(page, () => window.duelState().phase === 'play', 'the ladder match');
      const st = await state(page), first = [st.kind, st.deck];
      await context.close();
      return first;
    };
    assert.deepEqual(await opener(true), await opener(false));
  });
  // Keyboard and mouse, on a computer.
  const { context, page, errors } = await open(browser, { viewport: { width: 1280, height: 800 } });
  await page.goto(`${base}/duel/?seed=5&fast=1&keys=1`);
  await page.keyboard.press('Shift'); await sleep(200); // any first key marks the game opened for the homes, as a first touch does
  const before = await stored(page);
  await step('keyboard: Enter on Practice, Enter on the first duel, Space plays, P pauses, Enter on Another duel', async () => {
    await page.evaluate(() => { window.__said = []; const el = document.getElementById('duelStatus'); new MutationObserver(() => window.__said.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); });
    await page.focus('#toPractice'); await page.keyboard.press('Enter');
    await until(page, () => document.activeElement?.dataset.kind === 'tug', 'the first duel has focus');
    await page.keyboard.press('Enter');
    await until(page, () => window.duelState().phase === 'play', 'keyboard practice');
    for (let n = 0; n < 600 && (await state(page)).practice.duels < 1; n++) { await page.keyboard.press('Space'); await sleep(40); }
    assert.equal((await state(page)).practice.won, 1, 'Space wins a practice tug');
    await until(page, () => window.__said.includes('Tug of war · Got it! · Practice'), 'the status says the practice duel was won, and Practice where a match says the score');
    await page.keyboard.press('p');
    assert.equal((await state(page)).paused, true);
    await page.focus('#otherDuel'); await page.keyboard.press('Enter');
    assert.equal((await state(page)).screen, 'practice');
    assert.equal(await stored(page), before, 'storage after a keyboard practice');
  });
  await step('mouse: Practice, a duel, Pause, Menu', async () => {
    await page.click('#kinds [data-kind="memory"]');
    await until(page, () => window.duelState().phase === 'play', 'mouse practice');
    await page.click('#pause'); await page.click('#quit');
    assert.equal((await state(page)).screen, 'menu');
    assert.equal(await stored(page), before, 'storage after a mouse practice');
  });
  await step('quick draw: the side that waited is told why it got the flash', async () => {
    await page.goto(`${base}/duel/?seed=5&fast=1&only=draw`);
    await page.click('#play');
    await until(page, () => { const st = window.duelState(); return st.phase === 'play' && st.d.st === 'wait'; }, 'quick draw waits');
    const st = await state(page);
    await page.mouse.click(...at(st, 0.5, -0.6)); // the top player taps before the light
    await until(page, () => window.duelState().d.last?.why === 'early', 'an early tap');
    const seen = await presentation(page);
    assert.ok(seen.labels.some(l => l.text === 'Their mistake: point!' && l.direction === 1), 'the bottom player reads why');
    assert.ok(seen.labels.some(l => l.text === 'Too soon!' && l.direction === -1), 'the top player reads Too soon');
  });
  assert.deepEqual(errors, [], 'page errors in practice on a computer');
  await context.close();
}

// The polish round (2026-12-22). Runs alone with `node check.mjs chromium polish`.
// Where the canvas wrote each word in the next frame: text, x and y on the glass (CSS px), and which way up.
function words(page) {
  return page.evaluate(() => new Promise(resolve => {
    const ctx = document.getElementById('c').getContext('2d'), { fillText } = ctx, out = [], scale = ctx.canvas.width / window.duelState().board.W;
    ctx.fillText = function(text, x, y) { const m = this.getTransform(); out.push({ text, x: (m.a * x + m.c * y + m.e) / scale, y: (m.b * x + m.d * y + m.f) / scale, up: Math.sign(m.d) }); return fillText.call(this, text, x, y); };
    requestAnimationFrame(() => { ctx.fillText = fillText; resolve(out); }); // the page's own frame callback was queued first: exactly one frame
  }));
}
async function polish(browser) {
  const PHONE = { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const SEEDED = { 'duel-save': JSON.stringify({ v: 1, sound: false, matches: 9, friend: { side: 1, run: 2, best: 3 }, solo: { easy: { won: 1, run: 0, best: 1 }, medium: { won: 0, run: 0, best: 0 }, hard: { won: 0, run: 0, best: 0 } } }),
    'duel-ladder': JSON.stringify({ top: 6, ranks: { 0: { won: 2, run: 2, best: 2 } }, crowns: 0 }) };
  const seed = (page, seeded) => page.addInitScript(seeded => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(seeded)) localStorage.setItem(k, v); } }, seeded);
  const day = offset => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

  // The menu is one screen on a short phone, in both languages, on a first visit (the recording notice is in the card).
  for (const lang of ['en', 'tr']) {
    const { context, page, errors } = await open(browser, { ...PHONE, viewport: { width: 360, height: 640 } });
    await page.goto(`${base}/duel/?lang=${lang}`);
    await step(`menu fits 360x640 (${lang})`, async () => {
      const m = await page.evaluate(() => { const s = document.getElementById('menu'), card = s.querySelector('.card').getBoundingClientRect(), rows = [...s.querySelectorAll('.row3 button')].map(b => Math.round(b.getBoundingClientRect().top)); return { scroll: s.scrollHeight - s.clientHeight, card: [Math.round(card.top), Math.round(card.bottom)], rows, off: [...s.querySelectorAll('button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight); }).length }; });
      assert.ok(m.scroll <= 0 && m.off === 0 && m.card[0] >= 0 && m.card[1] <= 640, `the menu card is whole on the glass, does not scroll, and no button leaves it (${JSON.stringify(m)})`);
      assert.equal(new Set(m.rows).size, 1, 'Options, Sound and Music share one row');
      await capture(page, join(SHOTS, `polish-menu-640-${lang}.png`));
    });
    assert.deepEqual(errors, [], `page errors on the menu (${lang})`);
    await context.close();
  }

  // Practice: the pill clear of the lantern, no instructions on nobody's half, and a seed stream that does not repeat.
  {
    const { context, page, errors } = await open(browser, PHONE);
    await seed(page, { ...SEEDED, 'duel:set:partner': 'none' });
    await page.goto(`${base}/duel/?seed=2654435769&fast=1`);
    await step('practice quick draw: the Practice pill is left of the lantern, and nobody\'s half has no instruction', async () => {
      await page.tap('#toPractice'); await page.tap('#kinds [data-kind="draw"]');
      await until(page, () => window.duelState().phase === 'play' && window.duelState().d.st === 'wait', 'practice quick draw');
      const st = await state(page), seen = await words(page), pill = seen.find(w => w.text === 'Practice');
      assert.ok(pill && pill.x < st.board.W / 2 - 0.2 * st.board.k, `the pill is clear of the lantern (${JSON.stringify(pill)})`);
      assert.deepEqual(seen.filter(w => w.text === 'Wait for the light').map(w => w.up), [1], 'only the player\'s half says to wait');
      await capture(page, join(SHOTS, 'polish-practice-draw-nobody.png'));
      await page.tap('#pause'); await page.tap('#otherDuel');
      await page.tap('#practiceSet button:nth-of-type(1)'); await page.tap('#kinds [data-kind="draw"]');
      await until(page, () => window.duelState().phase === 'play' && window.duelState().d.st === 'wait', 'practice quick draw with a partner');
      assert.deepEqual((await words(page)).filter(w => w.text === 'Wait for the light').map(w => w.up).sort(), [-1, 1], 'with a partner both halves say it');
      await page.tap('#pause'); await page.tap('#otherDuel'); await page.tap('#practiceSet button:nth-of-type(2)');
    });
    await step('practice with ?seed=2654435769: the next set of duels has another seed', async () => {
      await page.tap('#kinds [data-kind="tug"]');
      await until(page, () => window.duelState().phase === 'play', 'practice tug');
      const first = (await state(page)).seed;
      for (let n = 0; n < 3000; n++) { const st = await state(page); if (st.seed !== first) break; if (st.phase === 'play') await page.touchscreen.tap(180, 560); await sleep(35); }
      const next = (await state(page)).seed;
      assert.ok(first > 0 && next > 0 && next !== first, `seeds ${first} then ${next}`);
      await page.tap('#pause'); await page.tap('#otherDuel');
    });
    await step('nobody\'s half has no instruction in the other duels that write one (race, launch, balloon)', async () => {
      for (const [kind, words0] of [['swipe', /^0\/17/], ['launch', /^Hold, release/], ['pump', /^Tap to pump$/]]) {
        await page.tap(`#kinds [data-kind="${kind}"]`);
        await until(page, () => window.duelState().phase === 'play', `practice ${kind}`);
        await sleep(150);
        const seen = (await words(page)).filter(w => words0.test(w.text));
        assert.deepEqual(seen.map(w => w.up), [1], `${kind}: ${JSON.stringify(seen)}`);
        await capture(page, join(SHOTS, `polish-practice-${kind}-nobody.png`));
        await page.tap('#pause'); await page.tap('#otherDuel');
      }
      await page.tap('#practiceBack');
    });
    assert.deepEqual(errors, [], 'page errors in practice (polish)');
    await context.close();
  }

  // The endless run: hearts, a best in its own key, the ladder untouched, days in a row.
  {
    const { context, page, errors } = await open(browser, PHONE);
    await seed(page, { ...SEEDED, 'duel-run': JSON.stringify({ v: 1, best: 2, runs: 3, day: day(-1), dayBest: 2, streak: 4, bestStreak: 4 }), 'duel:set:bot': 'gentle' });
    await page.goto(`${base}/duel/?seed=11&fast=1`);
    const kept = () => page.evaluate(() => [localStorage.getItem('duel-ladder'), localStorage.getItem('duel-save'), localStorage.getItem('duel-run')]);
    const before = await kept();
    await step('the run card shows the best, its medals and yesterday\'s days in a row', async () => {
      await tapControl(page, '#toRun');
      assert.equal((await state(page)).screen, 'run');
      assert.equal(await page.textContent('#runBest'), 'Best: 2');
      assert.match(await page.textContent('#runToday'), /No run yet today · 4 days in a row/);
      assert.deepEqual(await page.$$eval('.medal', els => els.map(e => [e.textContent, e.classList.contains('on')])), [['4', false], ['8', false], ['12', false]]);
      await capture(page, join(SHOTS, 'polish-run-card.png'));
    });
    let ended = null;
    await step('a run: a won duel adds a win and a stronger bot, a lost duel takes a heart, three end it', async () => {
      await tapControl(page, '#runGo');
      let st = await state(page), shot = false;
      assert.deepEqual([st.run.hearts, st.run.wins, st.run.rank, st.solo], [3, 0, 0, 'run']);
      assert.equal(st.run.kinds.length, 11, 'every duel the player has opened but the retired one, whatever the Duels option');
      const t0 = Date.now(); let wonTug = false, sawRank = 0, tapped = -1;
      while (st.screen === 'play' && Date.now() - t0 < 240000) {
        if (st.phase === 'play' && st.d) {
          // win the first tug by thumb; give every other duel away as fast as its rules allow
          if (st.kind === 'tug' && !wonTug) await page.touchscreen.tap(180, 560);
          else if (st.kind === 'draw' && st.d.st === 'wait') await page.touchscreen.tap(180, 560);
          else if (st.kind === 'pump' && st.d.st === 'pump' && !st.d.popped[0]) await page.touchscreen.tap(180, 560);
          else if (st.kind === 'snap' && st.d.st === 'turn' && !st.d.same && tapped !== st.d.turns) { tapped = st.d.turns; await page.touchscreen.tap(180, 560); }
        }
        if (st.phase === 'result' && st.kind === 'tug' && st.run.wins === 1) wonTug = true;
        if (st.phase === 'result' && st.run.hearts === 2 && !shot) { shot = true; await capture(page, join(SHOTS, 'polish-run-heart-lost.png')); }
        if (st.phase === 'intro' && st.run.wins === 1 && !sawRank) { sawRank = st.run.rank; await capture(page, join(SHOTS, 'polish-run-intro.png')); }
        await sleep(st.kind === 'tug' ? 40 : 25);
        st = await state(page);
      }
      assert.equal(st.screen, 'end', 'the run reaches its end card');
      assert.equal(st.run.hearts, 0); assert.ok(st.run.over);
      if (st.run.wins >= 1 && sawRank) assert.ok(Math.abs(sawRank - 1 / 3) < 1e-9, `after one win the bot plays a third of a rank up (${sawRank})`);
      assert.ok(st.feel.includes('heart'), 'a lost heart answers with its own sound');
      ended = st;
      await sleep(400);
      await capture(page, join(SHOTS, 'polish-run-end.png'));
    });
    await step('the run\'s record is its own: best, today, days in a row; the ladder and the first save\'s records stay', async () => {
      const after = await kept(), record = JSON.parse(after[2]), wins = ended.run.wins;
      assert.equal(after[0], before[0], 'duel-ladder is byte for byte the same');
      assert.deepEqual({ ...JSON.parse(after[1]), matches: 0 }, { ...JSON.parse(before[1]), matches: 0 }, 'duel-save changes only its match count');
      assert.equal(JSON.parse(after[1]).matches, 10);
      assert.deepEqual(record, { v: 1, best: Math.max(2, wins), runs: 4, day: day(0), dayBest: wins, streak: 5, bestStreak: 5 });
      assert.equal(await page.textContent('#endT0'), wins > 2 ? 'New best!' : 'Run over');
      assert.equal(await page.textContent('#score0'), `Wins: ${wins}`);
      assert.equal(await page.textContent('#re0'), 'Run again');
      assert.ok(await page.evaluate(() => document.getElementById('half1').classList.contains('ghost')), 'the far half of the end card is empty');
    });
    await step('Run again starts a fresh run; leaving before a duel is played records nothing', async () => {
      await tapControl(page, '#re0');
      await until(page, () => window.duelState().screen === 'play' && window.duelState().run?.hearts === 3, 'a fresh run');
      const mid = await kept();
      await page.tap('#pause'); await page.tap('#quit');
      assert.deepEqual(await kept(), mid, 'nothing written');
      assert.equal((await state(page)).run, null);
      await page.tap('#toRun');
      assert.match(await page.textContent('#runToday'), new RegExp(`^Today: ${ended.run.wins} · 5 days in a row$`));
    });
    await step('a run paused and resumed keeps its hearts and wins; a run closed with a duel played counts once', async () => {
      await page.tap('#runGo');
      let st = await state(page);
      for (let n = 0; n < 4000 && st.run.duels < 1; n++) { if (st.phase === 'play' && st.kind === 'tug') await page.touchscreen.tap(180, 560); else if (st.phase === 'play' && st.kind === 'draw' && st.d?.st === 'wait') await page.touchscreen.tap(180, 560); else if (st.phase === 'play' && st.kind === 'pump' && st.d?.st === 'pump' && !st.d.popped[0]) await page.touchscreen.tap(180, 560); await sleep(30); st = await state(page); }
      assert.equal(st.run.duels, 1);
      const held = [st.run.hearts, st.run.wins];
      await page.tap('#pause'); assert.equal((await state(page)).paused, true);
      await page.tap('#resume'); st = await state(page);
      assert.deepEqual([st.paused, st.run.hearts, st.run.wins], [false, ...held]);
      const runs = JSON.parse((await kept())[2]).runs;
      await page.evaluate(() => dispatchEvent(new Event('pagehide')));
      st = await state(page);
      assert.equal(st.screen, 'menu'); assert.equal(st.run, null);
      assert.equal(JSON.parse((await kept())[2]).runs, runs + 1, 'the closed run counts');
      const once = await kept();
      await page.evaluate(() => dispatchEvent(new Event('pagehide')));
      assert.deepEqual(await kept(), once, 'and only once');
    });
    assert.deepEqual(errors, [], 'page errors in the run');
    await context.close();
  }
  {
    const { context, page } = await open(browser, PHONE);
    await seed(page, { 'duel-run': JSON.stringify({ v: 1, best: 9, runs: 3, day: day(-2), dayBest: 9, streak: 4, bestStreak: 4 }) });
    await page.goto(`${base}/duel/?lang=tr`);
    await step('a missed day: the run card drops the days in a row and keeps the best and its medals (Turkish)', async () => {
      await page.tap('#toRun');
      assert.equal(await page.textContent('#runBest'), 'En iyi: 9');
      assert.equal(await page.textContent('#runToday'), 'Bugün henüz oynamadın');
      assert.deepEqual(await page.$$eval('.medal', els => els.map(e => e.classList.contains('on'))), [true, true, false]);
      await capture(page, join(SHOTS, 'polish-run-card-tr.png'));
    });
    await context.close();
  }

  // Options: Buzz and the Announcer (the wildcard), each in its own key; the announcer calls the duel and its result.
  {
    const { context, page, errors } = await open(browser, PHONE);
    await seed(page, SEEDED);
    await page.goto(`${base}/duel/?seed=5&only=tug&fast=1`);
    await step('the Announcer is off until chosen, then names each duel and result; Buzz is on and can be turned off', async () => {
      await page.tap('#toOptions');
      assert.deepEqual((await state(page)).feelSet, { buzz: 'on', voice: 'off' });
      assert.ok((await state(page)).feel.includes('ui'), 'a button press answers with a click');
      await capture(page, join(SHOTS, 'polish-options.png'));
      const before = await page.evaluate(() => [localStorage.getItem('duel:set:voice'), localStorage.getItem('duel:set:buzz')]);
      assert.deepEqual(before, [null, null]);
      await page.tap('#optionRows2 [data-setting="voice"] [data-value="on"]'); await page.tap('#optionRows2 [data-setting="buzz"] [data-value="off"]');
      assert.deepEqual(await page.evaluate(() => [localStorage.getItem('duel:set:voice'), localStorage.getItem('duel:set:buzz')]), ['on', 'off']);
      assert.deepEqual((await state(page)).spoken, ['Thumb Duel!']);
      await page.tap('#optionsBack'); await page.tap('#toSolo'); await page.tap('[data-rank="0"]');
      for (let n = 0; n < 600; n++) { const st = await state(page); if (st.duels.length) break; if (st.phase === 'play') await page.touchscreen.tap(180, 560); await sleep(40); }
      const st = await state(page);
      assert.deepEqual(st.spoken.slice(0, 3), ['Thumb Duel!', 'Tug of war', 'Point!']);
    });
    assert.deepEqual(errors, [], 'page errors with the announcer on');
    await context.close();
  }

  // Two players on one keyboard.
  {
    const { context, page, errors } = await open(browser, { viewport: { width: 1280, height: 800 } });
    await page.goto(`${base}/duel/?seed=5&only=memory&fast=1`);
    assert.ok(await page.isVisible('text=Player two: Q'), 'the menu names the second player\'s key');
    await page.click('#play');
    await step('memory: each circle shows its key; 7 8 9 0 press the top side\'s circles and turn its words to face the screen', async () => {
      await until(page, () => window.duelState().phase === 'intro', 'memory intro');
      const intro = await words(page);
      assert.ok(intro.some(w => w.text === '1–4 for the circles' && w.up === 1) && intro.some(w => w.text === '7 8 9 0 for the circles' && w.up === -1), 'each side reads its keys under the rule');
      await until(page, () => window.duelState().phase === 'play' && window.duelState().d.st === 'answer', 'memory answer');
      let seen = await words(page);
      assert.deepEqual(['1', '2', '3', '4'].map(n => seen.filter(w => w.text === n && w.up === 1).length), [1, 1, 1, 1], 'the bottom circles show 1 to 4');
      assert.equal(seen.filter(w => ['7', '8', '9', '0'].includes(w.text)).length, 0, 'the top circles show no keys before the second player presses one');
      const d = (await state(page)).d;
      await page.keyboard.press(['Digit0', 'Digit9', 'Digit8', 'Digit7'][d.seq[0]]);
      await until(page, () => window.duelState().d.idx[1] === 1 || window.duelState().d.st !== 'answer', 'the top side\'s first circle');
      seen = await words(page);
      const keys = ['7', '8', '9', '0'].map(n => seen.find(w => w.text === n));
      assert.ok(keys.every(w => w && w.up === 1), 'the top circles show 7 8 9 0 the right way up');
      assert.ok(keys[0].y < keys[2].y && keys[0].x < keys[1].x && keys[2].x < keys[3].x, 'in reading order on the screen');
      await capture(page, join(SHOTS, 'polish-keyboard-two-memory.png'));
    });
    await page.goto(`${base}/duel/?seed=5&only=hockey&fast=1`);
    await page.click('#play');
    await step('hockey: W A S D move the top paddle as the screen shows it, while the arrows move the bottom one', async () => {
      await until(page, () => window.duelState().phase === 'play', 'keyboard hockey');
      await page.keyboard.down('KeyA'); await page.keyboard.down('KeyS'); await page.keyboard.down('ArrowRight'); await sleep(400);
      const pads = (await state(page)).d.pads;
      await page.keyboard.up('KeyA'); await page.keyboard.up('KeyS'); await page.keyboard.up('ArrowRight');
      await capture(page, join(SHOTS, 'polish-keyboard-two-hockey.png'));
      assert.ok(pads[1].x < 0.4 && pads[1].y > -0.7 && pads[0].x > 0.6, `both paddles moved (${JSON.stringify(pads)})`);
    });
    await page.goto(`${base}/duel/?seed=5&only=launch&fast=1`);
    await page.click('#play');
    await step('seed launch: holding and letting go of Q shoots for the top side only', async () => {
      await until(page, () => window.duelState().phase === 'play', 'keyboard launch');
      await page.keyboard.down('KeyQ');
      await until(page, () => { const d = window.duelState().d; return d.charge[1] >= d.targets[0] - 0.05; }, 'Q charges the top side');
      await page.keyboard.up('KeyQ');
      await until(page, () => window.duelState().d.shots[1] === 1, 'Q shot');
      const d = (await state(page)).d;
      assert.deepEqual(d.shots, [0, 1]); assert.ok(d.scores[1] >= 60, `a shot near the mark (${d.scores[1]})`);
    });
    await page.goto(`${base}/duel/?seed=5&only=tug&fast=1`);
    await page.click('#play');
    await step('tug: Q wins the match for the top side; the end card faces the screen and Q is its rematch', async () => {
      for (let n = 0; n < 900; n++) { const st = await state(page); if (st.screen !== 'play') break; if (st.phase === 'play') await page.keyboard.press('KeyQ'); await sleep(45); }
      const st = await state(page);
      assert.equal(st.screen, 'end'); assert.equal(st.winner, 1, 'Q taps win tug for the top side');
      assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('half1')).transform), 'none', 'the top half of the end card is upright');
      await capture(page, join(SHOTS, 'polish-keyboard-two-end.png'));
      await page.keyboard.press('KeyQ');
      assert.deepEqual((await state(page)).ready, [false, true]);
    });
    await page.goto(`${base}/duel/?seed=5&only=tug&fast=1`);
    await page.click('#toSolo'); await page.click('[data-rank="0"]');
    await step('against the bot the second player\'s keys do nothing', async () => {
      await until(page, () => window.duelState().phase === 'play', 'solo tug');
      const p0 = (await state(page)).d.p;
      for (let n = 0; n < 6; n++) await page.keyboard.press('KeyQ');
      await sleep(100);
      const st = await state(page);
      assert.ok(st.d.p >= p0 - 1e-9 || st.feel.filter(f => f === 'pull').length <= 6, 'no pull from Q'); // the rank-0 bot may pull on its own
      assert.equal((await words(page)).filter(w => w.up === -1 && w.text === 'Tap tap tap!').length, 1, 'the bot\'s half still faces the far side');
    });
    assert.deepEqual(errors, [], 'page errors with two on a keyboard');
    await context.close();
  }
}

const only = process.argv[2], part = process.argv[3];
if (part === 'polish') {
  const browser = await PHONES[only][0].launch();
  try { await polish(browser); console.log('ok   duel polish'); } catch (e) { failed0(e); }
  await browser.close(); server.close();
  process.exit(process.exitCode ?? 0);
}
let failed = 0;
if (part === 'practice') {
  const browser = await PHONES[only][0].launch();
  try { await practice(browser); console.log('ok   duel practice'); } catch (e) { failed++; console.log(`FAIL duel practice: ${e.message}`); }
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
}
for (const [phone, [engine, device]] of Object.entries(PHONES)) {
  if (only && only !== phone) continue;
  const browser = await engine.launch();
  const { context, page, errors } = await open(browser, { ...device });
  const t0 = Date.now();
  try {
    await run(page, phone, phone);
    // Another tab's newer ladder survives this tab's Sound switch (stale tab, 2026-12-02).
    const ladder = await page.evaluate(() => {
      const L = JSON.parse(localStorage.getItem('duel-ladder') || '{"top":0,"ranks":{},"crowns":0}');
      localStorage.setItem('duel-ladder', JSON.stringify({ ...L, top: 5, crowns: 7 }));
      document.querySelector('#sound1').click(); document.querySelector('#sound1').click();
      return JSON.parse(localStorage.getItem('duel-ladder'));
    });
    assert.ok(ladder.top >= 5 && ladder.crowns === 7, `the Sound switch keeps another tab's ladder (${JSON.stringify(ladder)})`);
    assert.deepEqual(errors, [], 'page errors');
    await context.close();
    if (phone === 'chromium') { await small(browser); await desktop(browser); await practice(browser); await polish(browser); }
    console.log(`ok   duel on ${phone} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  } catch (e) {
    failed++;
    console.log(`FAIL duel on ${phone}: ${e.message}`);
    if (errors.length) console.log('     ' + errors.join('\n     '));
    try { const st = await state(); console.log('     state: ' + JSON.stringify({ ...st, d: undefined, save: undefined })); } catch {}
    try { await capture(cur, join(SHOTS, `${phone}-FAIL.png`)); } catch {}
  }
  await browser.close();
}
server.close();
console.log(`screenshots in ${SHOTS}`);
process.exit(failed ? 1 : 0);
