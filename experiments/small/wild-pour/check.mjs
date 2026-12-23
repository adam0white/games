// Phone check for Pour: PLAYWRIGHT=<dir with playwright> node experiments/small/wild-pour/check.mjs [webkit|chromium]
// Serves experiments/ on a free port, plays level 1 by real touch pointer events on WebKit (iPhone 13) and
// Chromium (Pixel 7), and fails on any page or console error. Set HEADED=1 to open a window.
// Screenshots go to $SHOTS or a new folder in the system temp directory.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdir, mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { assertHomeLinks } from '../../kit/check/home-link.mjs';
import { assertTomorrow } from '../../kit/check/tomorrow.mjs';
import { answerLab, allowLocalSend, withAgent, assertNotice, assertRun, assertOffSendsNothing, assertNoLeak, waitForRuns, runRecords } from '../../kit/check/lab-record.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../..');
const SHOTS = process.env.SHOTS || await mkdtemp(join(tmpdir(), 'wild-pour-check-'));
await mkdir(SHOTS, { recursive: true });
console.log(`Screenshots: ${SHOTS}`);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript' };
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
const state = page => page.evaluate(() => window.pourState());
async function until(page, fn, what, ms = 15000) { try { await page.waitForFunction(fn, null, { timeout: ms }); } catch { throw new Error(`timed out waiting for: ${what}`); } }

async function readyRenderer(page, name, headed) {
  await page.bringToFront();
  if (name !== 'webkit' || headed || process.platform !== 'darwin') return;
  const viewport = page.viewportSize();
  const framesReady = () => page.evaluate(() => new Promise(resolve => {
    const timeout = setTimeout(() => resolve(false), 2000);
    requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(timeout); resolve(true); }));
  }));
  if (await framesReady()) return;
  // Reattach the display link, then check it at the original phone size.
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.setViewportSize({ ...viewport, width: viewport.width + 1 });
    await page.setViewportSize(viewport);
    if (await framesReady()) return;
  }
  throw new Error('timed out waiting for: headless WebKit animation frames');
}

// One pour by a thumb: press under the jug, slide right to a steady pour, lift as the glass nears the line.
async function pour(page, short = 3) {
  return page.evaluate(async short => {
    const el = document.getElementById('c'), st = () => window.pourState(false);
    const send = (type, x, y) => el.dispatchEvent(new PointerEvent('pointer' + type, { pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, pressure: type === 'up' ? 0 : 0.5, bubbles: true, cancelable: true }));
    const frame = () => new Promise(r => requestAnimationFrame(r));
    const s0 = st(), x0 = s0.W * 0.3, y = s0.H * 0.55, span = Math.max(120, Math.min(s0.W, 520) * 0.55);
    send('down', x0, y);
    let dx = 0, shotTaken = false, frames = 0;
    while (frames++ < 60 * 25) {
      const s = st(); if (s.over) break;
      if (s.inGlass + s.flying >= s.target - short) break;
      dx = Math.min(dx + 3, 1.75 / 2.4 * span); // a steady half-rate pour (the flow follows the thumb, sim.js)
      send('move', x0 + dx, y);
      if (!shotTaken && s.inGlass > 2) { shotTaken = true; window.__shot = true; }
      await frame();
    }
    send('up', x0 + dx, y);
  }, short);
}

// A thumb that also watches a moving glass (second shelf, level 16: honey, a glass that sways about x = 47 at 1.2 rad/s).
// It pours while the glass will be under the stream when the honey arrives (the sway carried 1.4 s ahead: the jug's
// turn, the honey's lag and the fall), waits just short of a pour while it will not, and lifts early enough for what
// is in the air and still to come. In Node the same rule wins level 16 on 60 of 60 seeds, at 60 and at 30 frames a second.
async function pourAimed(page, centre = 47, omega = 1.2) {
  return page.evaluate(async ([centre, omega]) => {
    const el = document.getElementById('c'), st = () => window.pourState(false);
    const send = (type, x, y) => el.dispatchEvent(new PointerEvent('pointer' + type, { pointerId: 6, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, pressure: type === 'up' ? 0 : 0.5, bubbles: true, cancelable: true }));
    const frame = () => new Promise(r => requestAnimationFrame(r));
    const s0 = st(), x0 = s0.W * 0.3, y = s0.H * 0.55, span = Math.max(120, Math.min(s0.W, 520) * 0.55);
    send('down', x0, y);
    let dx = 0, frames = 0, last = s0.glass.x, at = s0.t, speed = 0;
    while (frames++ < 60 * 70) {
      const s = st(); if (s.over) break;
      if (s.inGlass + s.flying + s.flow * 0.5 >= s.target - 1) break;
      if (s.t > at) { speed = speed * 0.5 + (s.glass.x - last) / (s.t - at) * 0.5; last = s.glass.x; at = s.t; }
      const ahead = centre + (s.glass.x - centre) * Math.cos(omega * 1.4) + speed / omega * Math.sin(omega * 1.4);
      const want = (Math.abs(ahead - 48) < s.glass.w * 0.75 ? 2.05 : 0.85) / 2.4 * span;
      dx += Math.max(-12, Math.min(12, want - dx));
      send('move', x0 + dx, y);
      await frame();
    }
    send('up', x0 + dx, y);
  }, [centre, omega]);
}

// A scripted pour that the page and Node both run: the daily seed on three levels, with a thumb that pours, pauses and
// pours again. The same end state in both browsers and in Node means the daily pour is the same for everyone.
async function scriptedRun() {
  const sim = await import('/small/wild-pour/sim.js'), { dailyPour } = await import('/small/wild-pour/daily.js');
  const out = [];
  for (const n of [1, 5, 7]) {
    const s = sim.create(n, dailyPour(new Date('2026-11-24T12:00:00Z')).seed);
    // run to the verdict (the level-five fixture ends on step 2401) and compare it too (review 2026-12-07 F15)
    for (let i = 0; i < 60 * (s.L.time + 10) && !s.over; i++) sim.step(s, i % 200 < 110 ? 1.4 + (i % 37) / 60 : 0);
    out.push(s.over ? `${sim.digest(s)}:${s.why}` : 'unfinished');
  }
  return out.join(' ');
}
const nodeDigest = await (async () => {
  const sim = await import('./sim.js'), { dailyPour } = await import('./daily.js');
  const out = [];
  for (const n of [1, 5, 7]) {
    const s = sim.create(n, dailyPour(new Date('2026-11-24T12:00:00Z')).seed);
    // run to the verdict (the level-five fixture ends on step 2401) and compare it too (review 2026-12-07 F15)
    for (let i = 0; i < 60 * (s.L.time + 10) && !s.over; i++) sim.step(s, i % 200 < 110 ? 1.4 + (i % 37) / 60 : 0);
    out.push(s.over ? `${sim.digest(s)}:${s.why}` : 'unfinished');
  }
  return out.join(' ');
})();

// ---------- round two of 2026-12-22 (named steps; ROUND2=1 runs only these). Each step has its own context, and all of
// them run even when one fails, so one run names every failure.
async function roundTwo(browser, name, errors) {
  const failed = [];
  const step = async (what, body) => { try { await body(); console.log(`${name}: ok '${what}'`); } catch (e) { failed.push(what); console.log(`${name}: FAIL '${what}': ${e.message}`); } };
  const phone = async (body, { width = 360, height = 740, init, arg, reducedMotion } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, ...(reducedMotion ? { reducedMotion } : {}) });
    try {
      await answerLab(ctx, base); await allowLocalSend(ctx);
      if (init) await ctx.addInitScript(init, arg);
      const p = await ctx.newPage();
      p.on('pageerror', e => errors.push(`pageerror (round two): ${e.message}`));
      await body(p, async (more = '') => { await p.goto(withAgent(`${base}/small/wild-pour/?seed=3${more}`)); await until(p, () => window.pourState?.().screen === 'menu', 'round-two menu'); });
    } finally { await ctx.close(); }
  };
  const get = (p, key) => p.evaluate(k => localStorage.getItem(k), key);
  const toMenu = async p => { await p.tap('#pause'); await p.tap('#quit'); };

  // 'forecast': a drop below the rim is in the glass already, so the line never counts it again.
  await step('forecast', async () => {
    const { create, step: tick, forecast, LEVELS } = await import('./sim.js');
    const one = create(1, 1); for (let i = 0; i < 388; i++) tick(one, i < 338 ? 2.4 : 0);
    assert.deepEqual([one.glass.n, one.flying, one.flow], [43, 0, 0], 'the reported pour: 43 in the glass and nothing falling');
    assert.equal(forecast(one), 43, 'and the line says 43');
    const honey = create(6, 1); for (let i = 0; i < 180; i++) tick(honey, 1.9); // still pouring: the lag term counts in full
    assert.deepEqual([honey.glass.n, honey.flying], [3, 2], 'honey: three drops in the glass and two falling');
    assert.ok(Math.abs(forecast(honey) - 6.3958) < 1e-3, `and 1.396 still to come from the jug (the line says ${forecast(honey).toFixed(3)}, not 6.396)`);
    let most = 0;
    for (let n = 1; n <= LEVELS; n++) for (let seed = 1; seed <= 6; seed++) {
      const s = create(n, seed);
      for (let i = 0; i < 2400 && !s.over; i++) { tick(s, i % 260 < 200 ? 1.9 : 0); most = Math.max(most, forecast(s) - s.glass.n - s.flying - s.flow * s.liq.lag); }
    }
    assert.ok(most < 1e-9, `the line never holds more than the glass, the falling drops and the lag (${most.toFixed(2)} over)`);
  });

  // 'tilt kept': on at the first reading as always; switched off it says so and stays off; the button is the way back.
  for (const lang of ['en', 'tr']) await step(`tilt kept (${lang})`, () => phone(async (p, open) => {
    const lean = () => p.evaluate(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 0, gamma: 40 })));
    const on = () => p.evaluate(() => ({ tilting: window.pourState(false).tilting, lit: document.getElementById('tilt').classList.contains('on'), pressed: document.getElementById('tilt').getAttribute('aria-pressed') }));
    const play = async () => { await open(`&hint=0&lang=${lang}`); await p.tap('#play'); await sleep(100); assert.equal(await p.locator('#tilt').isVisible(), false, 'no tilt button before the sensor speaks'); await lean(); assert.ok(await p.locator('#tilt').isVisible(), 'the tilt button shows at the first reading'); };
    await play();
    assert.deepEqual(await on(), { tilting: true, lit: true, pressed: 'true' }, 'the first reading turns tilt on, as always');
    assert.equal(await get(p, 'wild-pour:set:tilt'), null, 'and stores no choice');
    await until(p, () => window.pourState(false).angle > 0.8, 'the lean tips the jug');
    await p.tap('#tilt');
    assert.deepEqual(await on(), { tilting: false, lit: false, pressed: 'false' }, 'the button turns it off');
    assert.match(await p.locator('#banner').innerText(), lang === 'en' ? /off and stays off/ : /kapandı, böyle kalır/, 'and says that it stays off');
    await sleep(400); await p.screenshot({ path: join(SHOTS, `${name}-9-tilt-off-${lang}.png`) });
    await play();
    await sleep(400);
    assert.deepEqual(await on(), { tilting: false, lit: false, pressed: 'false' }, 'it is still off after a reload');
    assert.equal((await state(p)).angle, 0, 'and a lean tips nothing');
    await p.tap('#tilt');
    assert.deepEqual(await on(), { tilting: true, lit: true, pressed: 'true' }, 'the button turns it on again');
    assert.match(await p.locator('#banner').innerText(), lang === 'en' ? /Tilting is on/ : /Eğerek dökme açık/);
    await play();
    assert.equal((await on()).tilting, true, 'and that is kept too');
    await toMenu(p); await p.tap('#menu summary'); await p.tap('#options [data-setting="tilt"] [data-value="off"]');
    assert.equal((await on()).tilting, false, 'the menu option works at once');
  }, { init: () => { DeviceOrientationEvent.requestPermission = async () => 'granted'; } }));

  // 'tilt, two tabs': a choice stored by another tab never leaves this tab's button stuck.
  await step('tilt, two tabs', () => phone(async (p, open) => {
    const ready = async q => { await q.bringToFront(); await q.evaluate(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 0, gamma: 40 }))); };
    const press = async q => { await q.bringToFront(); if (await q.locator('#resume').isVisible()) await q.tap('#resume'); await q.tap('#tilt'); return q.evaluate(() => [window.pourState(false).tilting, document.getElementById('tilt').getAttribute('aria-pressed'), localStorage.getItem('wild-pour:set:tilt'), document.getElementById('banner').textContent]); };
    const OFF = [false, 'false', 'off', 'Tilting is off and stays off. The phone button turns it back on.'], ON = [true, 'true', 'auto', 'Tilting is on: tip the phone to pour.'];
    const pair = async () => {
      await open('&hint=0'); await p.tap('#play'); await ready(p);
      const q = await p.context().newPage(); q.on('pageerror', e => errors.push(`pageerror (second tab): ${e.message}`));
      await q.goto(withAgent(`${base}/small/wild-pour/?seed=3&hint=0`)); await until(q, () => window.pourState?.().screen === 'menu', 'the second tab'); await q.tap('#play'); await ready(q);
      return q;
    };
    let q = await pair();
    assert.deepEqual(await press(q), OFF, 'the second tab turns tilt off');
    assert.deepEqual(await press(p), OFF, 'and so does the first tab, on the first tap');
    assert.deepEqual(await press(p), ON, 'the next tap turns it on');
    await press(p); await q.close(); q = await pair(); // both start with off stored
    assert.deepEqual(await press(q), ON, 'the second tab turns tilt on');
    assert.deepEqual(await press(p), ON, 'and so does the first tab, on the first tap');
    await q.close(); q = await pair(); // both start with on stored; the first tab makes no choice of its own
    assert.deepEqual(await press(q), OFF, 'the second tab turns tilt off again');
    await p.bringToFront(); if (await p.locator('#resume').isVisible()) await p.tap('#resume');
    await toMenu(p); await p.tap('#play');
    assert.equal(await p.evaluate(() => window.pourState(false).tilting), false, "the first tab's next pour goes by what is stored");
  }, { init: () => { DeviceOrientationEvent.requestPermission = async () => 'granted'; } }));

  // 'tilt not stored': the banner promises "stays off" only when the choice was written.
  for (const lang of ['en', 'tr']) await step(`tilt not stored (${lang})`, () => phone(async (p, open) => {
    await open(`&hint=0&lang=${lang}`); await p.tap('#play');
    await p.evaluate(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 0, gamma: 40 })));
    await p.tap('#tilt');
    assert.equal(await p.evaluate(() => window.pourState(false).tilting), false, 'the button turns it off');
    assert.equal(await get(p, 'wild-pour:set:tilt'), null, 'nothing was stored');
    assert.equal(await p.locator('#banner').innerText(), lang === 'en' ? 'Tilting is off for now. The phone button turns it back on.' : 'Eğerek dökme şimdilik kapalı. Telefon düğmesi yeniden açar.');
    await sleep(400); await p.screenshot({ path: join(SHOTS, `${name}-9-tilt-not-stored-${lang}.png`) });
  }, { init: () => {
    DeviceOrientationEvent.requestPermission = async () => 'granted';
    const put = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) { if (key.startsWith('wild-pour:set:')) throw new DOMException('full', 'QuotaExceededError'); return put.call(this, key, value); };
  } }));

  // 'still hand': with reduced motion the hand stands still and says the move in the page's language.
  for (const lang of ['en', 'tr']) await step(`still hand (${lang})`, () => phone(async (p, open) => {
    await open(`&lang=${lang}`); await p.tap('#play');
    await until(p, () => !!document.querySelector('.kit-hint.on.still'), 'the still hand', 9000);
    assert.equal(await p.locator('.kit-hint .label').innerText(), lang === 'en' ? 'Press, slide sideways and hold; let go to stop' : 'Bas, yana kaydır ve tut; durmak için bırak');
    await p.screenshot({ path: join(SHOTS, `${name}-9-still-hand-${lang}.png`) });
  }, { reducedMotion: 'reduce', init: () => localStorage.setItem('wild-pour:save', JSON.stringify({ v: 1, stars: [0, 0, 0, 0, 0, 0, 0, 0], sound: true, tries: 2 })) }));

  // 'hand after no pour': a start that poured nothing does not use up the moving hand; a pour or a star does.
  await step('hand after no pour', () => phone(async (p, open) => {
    const shown = () => window.pourState(false).playing && !!document.querySelector('.kit-hint.on');
    await open(); await p.tap('#play'); await toMenu(p);
    assert.equal(JSON.parse(await get(p, 'wild-pour:save')).tries, 1, 'the start is counted, as always');
    await open(); await p.tap('#play');
    await until(p, shown, 'the hand after a start with no pour', 9000);
    await p.keyboard.down('ArrowRight'); await until(p, () => window.pourState(false).inJug < 80, 'a drop leaves the jug'); await p.keyboard.up('ArrowRight');
    assert.equal(await get(p, 'wild-pour:hint'), '1', 'the first drop ends the lesson');
    const quiet = async what => { await open(); await p.tap('#play'); await until(p, () => window.pourState(false).t > 4, 'four seconds of play'); assert.equal(await p.locator('.kit-hint').count(), 0, what); };
    await quiet('no hand once the player has poured');
    await p.evaluate(() => { localStorage.removeItem('wild-pour:hint'); localStorage.setItem('wild-pour:save', JSON.stringify({ v: 1, stars: [1, 0, 0, 0, 0, 0, 0, 0], sound: true, tries: 3 })); });
    await quiet('no hand for a player with a star');
  }));

  // 'vibration': with the sound by default; on and off hold whatever the sound is; reduced motion never buzzes.
  const buzzes = async (p, open, value, sound) => {
    await p.evaluate(([value, sound]) => {
      localStorage.setItem('wild-pour:save', JSON.stringify({ v: 1, stars: [1, 0, 0, 0, 0, 0, 0, 0], sound, tries: 3 }));
      if (value) localStorage.setItem('wild-pour:set:vibration', value); else localStorage.removeItem('wild-pour:set:vibration');
    }, [value, sound]);
    await open('&level=1'); await p.tap('#play');
    await p.evaluate(() => { const c = document.getElementById('c'); for (const [type, x] of [['pointerdown', innerWidth * .9], ['pointermove', 1]]) c.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', clientX: x, clientY: 400, bubbles: true })); });
    await until(p, () => { const s = window.pourState(false); return s.inGlass > s.target; }, 'a glass past the line', 20000);
    return p.evaluate(() => window.__buzz.length);
  };
  const init = () => { window.__buzz = []; Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: p => { window.__buzz.push(p); return true; } }); };
  await step('vibration', () => phone(async (p, open) => {
    await open();
    const seen = {};
    for (const [value, sound] of [[null, true], [null, false], ['on', false], ['off', true]]) seen[`${value ?? 'default'}, sound ${sound ? 'on' : 'off'}`] = await buzzes(p, open, value, sound) > 0;
    assert.deepEqual(seen, { 'default, sound on': true, 'default, sound off': false, 'on, sound off': true, 'off, sound on': false });
  }, { init }));
  await step('vibration, reduced motion', () => phone(async (p, open) => { await open(); assert.equal(await buzzes(p, open, 'on', true), 0); }, { init, reducedMotion: 'reduce' }));

  // 'wall sign': the stars and the numbers of a row never meet, on an upright phone, a short one and one on its side.
  await step('wall sign', async () => {
    const bad = [];
    for (const [width, height] of [[740, 360], [568, 320], [320, 480], [360, 740]]) await phone(async (p, open) => {
      for (const lang of ['en', 'tr']) for (const n of [1, 7]) {
        await open(`&hint=0&lang=${lang}&level=${n}`); await p.tap('#play'); await sleep(450);
        const { sign } = await state(p);
        if (n === 1) await p.screenshot({ path: join(SHOTS, `${name}-9-sign-${width}x${height}-${lang}.png`) });
        const clear = sign.x > sign.glassRight || sign.y + sign.h < sign.rim;
        if (!(sign.gap >= 3 && sign.x + sign.w * 1.02 <= width && sign.y + sign.h < sign.floor && clear)) bad.push(`${width}x${height} ${lang} level ${n}: ${JSON.stringify(sign)}`);
      }
    }, { width, height, init: () => localStorage.setItem('wild-pour:save', JSON.stringify({ v: 1, stars: [1, 1, 1, 1, 1, 1, 0, 0], sound: true, tries: 9 })) });
    assert.deepEqual(bad, []);
  });

  // 'options open': with Level options open, every button is a full touch target inside the card and can be scrolled to.
  await step('options open', () => phone(async (p, open) => {
    for (const lang of ['en', 'tr']) {
      await open(`&lang=${lang}`); await p.tap('#menu summary');
      const rows = await p.evaluate(() => [...document.querySelectorAll('#options button')].map(b => { b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(), c = document.querySelector('#menu .card').getBoundingClientRect(); return { id: b.parentElement.dataset.setting + ':' + b.dataset.value, box: [r.left, r.top, r.right, r.bottom, b.scrollWidth, b.clientWidth, c.left, c.right].map(Math.round).join(' '), ok: r.width >= 48 && r.height >= 48 && r.left >= c.left && r.right <= c.right && r.top > -1 && r.bottom < innerHeight + 1 && b.scrollWidth <= b.clientWidth + 1 }; }));
      await p.screenshot({ path: join(SHOTS, `${name}-9-options-${lang}.png`) });
      assert.equal(rows.length, 13, 'six options');
      assert.deepEqual(rows.filter(r => !r.ok), [], `${lang}: every option button fits`);
    }
  }, { height: 640 }));
  assert.deepEqual(failed, [], 'round two: every step passes');
}

async function run(name) {
  const [type, device] = PHONES[name];
  const headed = process.env.HEADED === '1';
  // macOS WebKit can stop scheduling frames when the display sleeps, even headless.
  const awake = name === 'webkit' && process.platform === 'darwin'
    ? spawn('/usr/bin/caffeinate', ['-diu', '-t', '180'], { stdio: 'ignore' })
    : null;
  let browser;
  try {
  browser = await type.launch({ headless: !headed });
  if (process.env.ROUND2) { const errors = []; await roundTwo(browser, name, errors); assert.deepEqual(errors, [], 'no page errors'); console.log(`${name}: ok (round two only)`); return; }
  const ctx = await browser.newContext({ ...device });
  // The lab endpoint is answered here, so no check reaches the real one; records are marked as agent runs.
  const lab = await answerLab(ctx, base);
  await allowLocalSend(ctx);
  const page = await ctx.newPage();
  async function tap(step, selector) {
    try { await page.tap(selector); }
    catch (e) { throw new Error(`${step} (${selector}): ${e.message}`, { cause: e }); }
  }
  const errors = [];
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  const began = Date.now();
  page.on('console', m => { if (m.type() === 'error') { errors.push(`console: ${m.text()}`); console.log(`${name}: console error at ${((Date.now() - began) / 1000).toFixed(1)} s: ${m.text()}`); } });
  await page.goto(withAgent(`${base}/small/wild-pour/?seed=3&perf=1`));
  await until(page, () => window.pourState && window.pourState().screen === 'menu', 'menu');
  await readyRenderer(page, name, headed);
  const boot = await page.evaluate(() => new Promise(resolve => {
    let frames = 0, done = false;
    const tick = () => { frames++; if (!done) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    setTimeout(() => { done = true; resolve({frames, visibility:document.visibilityState, focused:document.hasFocus()}); }, 500);
  }));
  console.log(`${name}: renderer startup ${JSON.stringify(boot)}, errors ${JSON.stringify(errors)}`);
  await page.screenshot({ path: join(SHOTS, `${name}-1-menu.png`) });
  // The same seed and thumb give the same pour here as in Node (the daily pour is the same for everyone).
  const browserDigest = await page.evaluate(scriptedRun);
  assert.ok(!nodeDigest.includes('unfinished'), `every scripted pour reaches its verdict: ${nodeDigest}`);
  assert.equal(browserDigest, nodeDigest, `${name} runs the scripted pour to the same end state as Node`);
  console.log(`${name}: scripted pour digest ${browserDigest} matches Node`);
  await assertNotice(page, '#play');
  assert.ok(await page.locator('#menu .lab-toggle input').isVisible(), 'the recording switch is beside the notice');
  assert.equal(lab.sent.length, 0, 'nothing is sent before Play');
  let st = await state(page);
  assert.ok(st.minTouchPx >= 48, `menu touch targets ${st.minTouchPx.toFixed(0)} px`);

  await page.evaluate(() => document.getElementById('play').addEventListener('click', () => { window.__started = window.pourState(); }, {once:true}));
  await page.tap('#play');
  st = await state(page);
  assert.ok(st.playing && st.level === 1, 'Play starts level 1');
  assert.equal(await page.locator('#spills').textContent(), 'Spills left · 30');
  assert.equal(await page.getByRole('button', { name: 'Again' }).count(), 0, 'no retry in play');
  assert.equal(await page.evaluate(() => window.__started.remaining), 30, 'clock starts at exactly 30 seconds in the Play event');
  assert.ok(st.jugClearance >= 0, `whole jug rotation clears HUD by ${st.jugClearance.toFixed(2)}px`);
  // Doing nothing pours nothing, and after 3 s the kit's finger hint shows how to tip.
  await sleep(3600);
  st = await state(page);
  assert.equal(st.inJug, 80, 'the jug stays full with no touch');
  await page.screenshot({ path: join(SHOTS, `${name}-2-hint.png`) });

  let won = false;
  for (let attempt = 0; attempt < 3 && !won; attempt++) {
    const p = pour(page);
    await until(page, () => window.__shot || window.pourState().over, 'juice in the glass', 20000);
    await page.screenshot({ path: join(SHOTS, `${name}-2-pouring.png`) });
    await p;
    await until(page, () => window.pourState().screen === 'end', 'end card', 20000);
    st = await state(page);
    console.log(`${name}: attempt ${attempt + 1}: ${st.won ? 'won' : 'lost'} (${st.why}), ${st.inGlass} in the glass for ${st.target}, ${st.spilled} spilled, ${st.stars} stars`);
    // 'early end says why': a win under three stars with time left ended because the glass stood still in the band.
    if (st.won && st.stars < 3 && st.remaining > 0) assert.match(await page.locator('#endWhy').innerText(), /stood still in the band/, 'the card says why the pour ended early');
    if (st.won && st.stars === 3) assert.equal(await page.locator('#endWhy').isVisible(), false, 'a three-star win needs no reason');
    assert.equal(await page.locator('#toDaily').isVisible(), false, 'no closing button before the last level');
    await sleep(300);
    await page.screenshot({ path: join(SHOTS, `${name}-3-end-${attempt + 1}.png`) });
    won = st.won;
    if (!won) { await page.evaluate(() => { window.__shot = false; }); await page.tap('#retry'); }
  }
  assert.ok(won, 'a thumb wins level 1 within three tries');
  st = await state(page);
  assert.ok(st.saved[0] >= 1, 'stars saved');

  // Next, then pause and go on, then back to the menu where level 2 is open.
  assert.equal(await page.evaluate(() => document.activeElement.id), 'next');
  await page.keyboard.press('Enter');
  st = await state(page);
  assert.ok(st.playing && st.level === 2, 'Next starts level 2');
  await page.tap('#pause');
  st = await state(page); assert.ok(st.paused, 'pause button pauses');
  const t = st.t, remaining = st.remaining; await sleep(400); assert.equal((await state(page)).t, t, 'paused: time stands still');
  assert.equal((await state(page)).remaining, remaining, 'pause freezes visible countdown');
  await page.tap('#resume'); await sleep(300);
  assert.ok((await state(page)).t > t, 'go on: time runs');
  await page.tap('#pause'); await page.tap('#quit');
  st = await state(page); assert.equal(st.screen, 'menu', 'menu after quit');
  assert.equal(await page.locator('#levels button:not([disabled])').count(), 2, 'level 2 is open on the menu');
  await page.reload();
  await until(page, () => window.pourState && window.pourState().screen === 'menu', 'menu after reload');
  await readyRenderer(page, name, headed);
  st = await state(page); assert.ok(st.saved[0] >= 1, 'stars survive a reload');

  // Profile the actual animation loop separately from screenshot capture and automation.
  await page.tap('#play');
  await sleep(1000);
  const before = await page.evaluate(() => window.pourPerf().intervals.length);
  await sleep(5000);
  const perf = await page.evaluate(start => {
    const p = window.pourPerf(), summarize = a => {
      const sorted = a.slice().sort((a,b) => a-b);
      return { count: a.length, mean: a.reduce((x,y) => x+y,0)/a.length,
        p95: sorted[Math.floor(sorted.length*.95)], max: sorted.at(-1) };
    };
    return { interval: summarize(p.intervals.slice(start)), work: summarize(p.work.slice(start)) };
  }, before);
  console.log(`${name}: frame profile ${JSON.stringify(perf)}`);
  assert.ok(perf.interval.count >= 250, 'at least 250 frames in five seconds');
  assert.ok(perf.work.p95 < 8, `p95 simulation and render work under 8 ms (${perf.work.p95.toFixed(2)})`);
  assert.ok(perf.interval.mean < 18, 'mean frame interval sustains near 60fps');
  // Full tilt must remain below both the dots and clock, including the handle stroke.
  await page.evaluate(() => {
    const c = document.getElementById('c');
    for (const [type,x] of [['pointerdown',innerWidth * .9],['pointermove',1]])
      c.dispatchEvent(new PointerEvent(type,{pointerId:8,pointerType:'touch',clientX:x,clientY:400,bubbles:true}));
  });
  await until(page, () => window.pourState().angle >= 2.39, 'full tilt');
  await page.screenshot({ path: join(SHOTS, `${name}-4-full-tilt.png`) });
  assert.ok((await state(page)).jugClearance >= 0, 'full tilt clears HUD');
  // Hold it until far too much is out, so this pour fails; then one tap must start the pour again within a second.
  await until(page, () => { const s = window.pourState(false); return s.over || s.inGlass + s.flying > s.target + s.band + 6; }, 'too much poured', 30000);
  await page.evaluate(() => document.getElementById('c').dispatchEvent(new PointerEvent('pointerup', {pointerId:8,pointerType:'touch',bubbles:true})));
  await until(page, () => window.pourState().screen === 'end', 'full tilt result', 20000);
  const failed = await state(page);
  assert.ok(!failed.won, `pouring everything at once fails level ${failed.level} (${failed.why})`);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'retry');
  assert.doesNotMatch(await page.textContent('#endSub'), /Tap to pour again/);
  assert.ok(failed.endShownAt - failed.overAt < 600, `the card shows ${Math.round(failed.endShownAt - failed.overAt)} ms after the pour fails`);
  await page.screenshot({ path: join(SHOTS, `${name}-4-failed.png`) });
  await assertTomorrow(page, false);
  // One tap anywhere off the card (here: the dimmed scene under it) pours again.
  const box = await page.locator('#end .card').boundingBox(), vp = page.viewportSize();
  const tapY = Math.min(vp.height - 20, box.y + box.height + 40);
  const tapAt = Date.now();
  await page.touchscreen.tap(vp.width / 2, tapY);
  await until(page, () => window.pourState().playing && !window.pourState().over, 'playing again');
  const restartMs = Date.now() - tapAt;
  console.log(`${name}: a failed pour (${failed.why}) restarts ${restartMs} ms after one tap off the card; card after ${Math.round(failed.endShownAt - failed.overAt)} ms`);
  assert.ok(restartMs < 1000, `one tap off the card restarts a failed pour within a second (${restartMs} ms)`);
  await tap('Pause the restarted pour', '#pause');
  await tap('Return to the menu after restart', '#quit');

  // Campaign preferences leave the daily clock alone.
  await tap('Select level 1', '#levels button:first-child');
  st = await state(page);
  assert.ok(st.screen === 'menu' && st.level === 1, 'a level button selects by default');
  await tap('Open Level options', '#menu summary');
  assert.ok(await page.locator('#menu details[open] #options').isVisible(), 'Level options opens immediately after a level tap');
  await tap('Set level buttons to Play now', '#options [data-value="playLevel"]');
  await tap('Set timer to On first tilt', '#options [data-value="onTilt"]');
  await tap('Start level 2 with one tap', '#levels button:nth-child(2)');
  await sleep(300);
  st = await state(page);
  assert.ok(st.playing && st.level === 2 && st.t === 0, 'one tap starts level 2 and the clock waits');
  await page.keyboard.down('ArrowRight');
  await until(page, () => window.pourState().t > 0, 'the first tilt starts the timer');
  await page.keyboard.up('ArrowRight');
  await tap('Pause level 2 after tilting', '#pause');
  await tap('Return to the menu after level 2', '#quit');

  // Daily retries share seed, do not award campaign stars, and retain the device best.
  const campaign = (await state(page)).saved;
  await tap('Start the daily with campaign preferences set', '#daily');
  const dailyStart = await state(page);
  assert.ok(dailyStart.daily && dailyStart.level === 1, 'daily starts');
  await until(page, () => window.pourState().t > 0, 'the daily always starts its timer on open');
  const activeStart = await page.evaluate(() => window.pourPerf().intervals.length);
  await pour(page);
  await until(page, () => window.pourState().screen === 'end', 'daily result', 35000);
  const active = await page.evaluate(start => {
    const p = window.pourPerf(), stats = data => {
      const a = data.slice(start), sorted = a.slice().sort((x,y) => x-y);
      return {count:a.length,mean:a.reduce((x,y)=>x+y,0)/a.length,p95:sorted[Math.floor(a.length*.95)],max:sorted.at(-1)};
    };
    return {interval:stats(p.intervals),work:stats(p.work)};
  }, activeStart);
  console.log(`${name}: active pour profile ${JSON.stringify(active)}`);
  assert.ok(active.interval.count >= 120, 'at least two seconds of active pour measured');
  assert.ok(active.work.p95 < 8, `active pour p95 work under 8 ms (${active.work.p95.toFixed(2)})`);
  assert.ok(active.interval.mean < 18, 'active pour mean interval sustains near 60fps');
  const dailyEnd = await state(page);
  assert.ok(dailyEnd.won, 'daily touch pour wins');
  assert.equal(dailyEnd.daily.best.off, Math.abs(dailyEnd.inGlass - dailyEnd.target), 'daily precision saved');
  assert.equal(dailyEnd.daily.best.spilled, dailyEnd.spilled, 'daily spills saved');
  assert.deepEqual(dailyEnd.saved, campaign, 'daily leaves campaign stars unchanged');
  assert.equal(await page.locator('#next').isVisible(), false, 'daily has no campaign Next');
  await assertTomorrow(page, true);
  await page.screenshot({ path: join(SHOTS, `${name}-5-daily.png`) });
  // 'first try': the day's first daily pour is kept in its own key, beside the unchanged best.
  const stored = key => page.evaluate(k => localStorage.getItem(k), key);
  const firstNow = async () => { const { by, ...record } = JSON.parse(await stored('wild-pour:daily-first')); return record; }; // without the page's own mark
  const utcDay = () => page.evaluate(() => new Date().toISOString().slice(0, 10)); // the page's day, read when used: a run may cross 00:00 UTC
  let first1 = null;
  // A run that crosses 00:00 UTC inside these steps cannot hold their expectations: they are skipped then, not failed.
  const always = async steps => { try { await steps(); } catch (e) { e.always = true; throw e; } }; // steps that do not depend on the date: a midnight cannot excuse them
  const sameDay = async (day, what, steps) => { try { await steps(); return true; } catch (e) { if (e.always || await utcDay() === day) throw e; console.log(`${name}: skipped '${what}': the UTC date changed during it`); return false; } };
  const firstOk = await sameDay(dailyEnd.daily.day, 'first try', async () => {
  first1 = await firstNow();
  assert.deepEqual(first1, { v: 1, day: dailyEnd.daily.day, tries: 1, first: { won: true, stars: dailyEnd.stars, off: dailyEnd.daily.best.off, spilled: dailyEnd.spilled, why: 'ok' } }, 'the first try is recorded');
  assert.deepEqual(Object.keys(JSON.parse(await stored('wild-pour:daily'))).sort(), ['day', 'off', 'spilled', 'v'], 'the best keeps its format');
  const endRow = (await page.locator('#endFirst').innerText()).replace(/\s+/g, ' ');
  assert.match(endRow, /First try ★/, `the result shows the first try: ${endRow}`);
  assert.match(endRow, /Best ★/, `and the best: ${endRow}`);
  assert.match(endRow, /Tries: 1/, `and the tries: ${endRow}`);
  assert.equal(await page.locator('#endFirst .vh').first().textContent(), `${dailyEnd.stars} of 3 stars`, 'the first try stars are read out');
  assert.match(await page.evaluate(() => document.activeElement.getAttribute('aria-describedby')), /endFirst/, 'the first try is read with the focused button');
  assert.equal(await page.locator('#endFlourish').isVisible(), dailyEnd.stars === 3, 'only a three-star first try gets the flourish');
  });
  await page.keyboard.press('Enter');
  const retry = await state(page);
  assert.ok(retry.playing && !retry.over, 'Enter retries the daily');
  assert.equal(retry.seed, dailyStart.seed, 'daily retry keeps seed');
  assert.equal(retry.daily.day, dailyStart.daily.day, 'daily retry keeps day');
  await page.reload();
  await until(page, () => window.pourState?.().screen === 'menu', 'daily reload');
  await readyRenderer(page, name, headed);
  assert.ok((await page.locator('#dailyBest').textContent()).includes(`${dailyEnd.daily.best.off} from the line`), 'device best survives reload');
  if (firstOk) await sameDay(dailyEnd.daily.day, 'first try on the daily card', async () => assert.match((await page.locator('#dailyFirst').innerText()).replace(/\s+/g, ' '), /First try ★.*Best ★.*Tries: 1/, 'the daily card shows the first try and the best; a retry with no drop poured is no try'));
  await page.tap('#daily');
  assert.deepEqual((await state(page)).daily.best, dailyEnd.daily.best, 'reload preserves exact daily best');
  if (firstOk) await sameDay(dailyEnd.daily.day, 'first try after a reload', async () => assert.deepEqual(await firstNow(), first1, 'a daily opened and not poured counts nothing'));
  console.log(`${name}: daily ${dailyEnd.inGlass}/${dailyEnd.target}, ${dailyEnd.spilled} spilled; clearance ${retry.jugClearance.toFixed(2)}px`);

  // Recording: every pour was one run record under this page's name; with the switch off nothing more is sent.
  await waitForRuns(lab, 'wild-pour', 2);
  const runs = runRecords(lab, 'wild-pour').filter(r => r.data.outcome !== 'between-runs');
  assert.ok(runs.some(r => r.data.outcome === 'won' && r.data.summary.level === 1 && r.data.summary.stars >= 1), 'the won first level was recorded');
  assert.ok(runs.some(r => r.data.start?.daily === true && ['won', 'lost'].includes(r.data.outcome)), 'the finished daily pour was recorded');
  assert.ok(runs.some(r => r.data.outcome === 'quit'), 'leaving a pour by the menu is a quit');
  assert.ok(runs.some(r => r.data.events.some(e => e.type === 'daily-finished')) && runs.some(r => r.data.events.some(e => e.type === 'level-finished')), 'level and daily events');
  assertRun({ sent: lab.sent.filter(r => !(r.kind === 'run' && r.data.outcome === null)) }, 'wild-pour', { outcomes: ['won', 'lost', 'quit'], summaryKeys: ['level', 'stars', 'inGlass', 'target'] });
  assertNoLeak(lab, ['hf-lab', 'wild-pour:']);
  await page.tap('#pause');
  await assertOffSendsNothing(page, lab, 'wild-pour', { toggle: '#paused .lab-toggle input', play: async () => {
    await page.tap('#quit'); await page.tap('#play'); await sleep(300);
    await page.tap('#pause'); await page.tap('#quit');
  } });
  await assertHomeLinks(ctx, `${base}/small/wild-pour/?from=small&lang=tr`, ['menu', 'end'], '‹ Cep');

  console.log(`${name}: first-try steps begin at ${((Date.now() - began) / 1000).toFixed(1)} s`);
  const tailDay = await utcDay();
  await sameDay(tailDay, 'first-try steps', async () => {
  // 'first try unknown': a daily won before the first-try record existed shows the best only, and no first try is made up.
  let today = await utcDay();
  const home = `${base}/small/wild-pour/?seed=3&lang=en`; // the home-link step above left the page in Turkish
  const menu = async url => { await page.goto(url); await until(page, () => window.pourState?.().screen === 'menu' || window.pourState?.().playing, 'page open'); await readyRenderer(page, name, headed); };
  await menu(withAgent(home));
  await page.evaluate(() => localStorage.removeItem('wild-pour:daily-first'));
  await menu(withAgent(home));
  assert.equal(await page.locator('#dailyFirst').isVisible(), false, 'no first-try row for a day won before the record');
  today = await utcDay();
  await page.evaluate(day => localStorage.setItem('wild-pour:daily', JSON.stringify({ v: 1, day, off: 9, spilled: 30 })), today); // a best for the page's day, whatever day the first daily ran on
  await menu(withAgent(home));
  await tap('Start the daily on a day already won', '#daily');
  await pour(page);
  await until(page, () => window.pourState().screen === 'end', 'daily result on a day already won', 35000);
  assert.deepEqual(await firstNow(), { v: 1, day: today, tries: 1, unknown: true }, 'the first try stays unknown');
  assert.equal(await page.locator('#endFirst').isVisible(), false, 'the result shows the best only');
  assert.equal(await page.locator('#endFlourish').isVisible(), false, 'no flourish for an unknown first try');
  await tap('Back to the menu', '#toMenu');
  assert.equal(await page.locator('#dailyFirst').isVisible(), false, 'the menu shows the best only');
  assert.ok((await page.locator('#dailyBest').textContent()).includes('from the line'), 'the best line is still there');

  // 'first try: slowed run': a ?labPace daily sets no best and counts no try; both keys stay byte for byte.
  today = await utcDay();
  await page.evaluate(day => localStorage.setItem('wild-pour:daily-first', JSON.stringify({ v: 1, day, tries: 2, first: { won: false, stars: 0, off: 12, spilled: 1, why: 'over' } })), today);
  await page.evaluate(day => localStorage.setItem('wild-pour:daily', JSON.stringify({ v: 1, day, off: 9, spilled: 30 })), today); // the worst win: any real pour would beat it
  const keysBefore = [await stored('wild-pour:daily'), await stored('wild-pour:daily-first')];
  assert.ok(keysBefore[0].includes('"off":9') && keysBefore[1].includes('"tries":2'), 'both keys are seeded');
  await menu(withAgent(`${home}&labPace=0.5`));
  assert.match((await page.locator('#dailyFirst').innerText()).replace(/\s+/g, ' '), /First try: missed · Best ★★★ ?1 of 3 stars · Tries: 2/, 'a lost first try has its own word');
  await tap('Start a slowed daily', '#daily');
  await pour(page);
  await until(page, () => window.pourState().screen === 'end', 'slowed daily result', 60000);
  assert.ok((await state(page)).won, 'the slowed daily pour wins');
  assert.ok(Math.abs((await state(page)).inGlass - (await state(page)).target) < 9, 'the slowed pour would have beaten the seeded best');
  assert.deepEqual([await stored('wild-pour:daily'), await stored('wild-pour:daily-first')], keysBefore, 'a slowed daily leaves the best and the first try byte for byte');

  await always(async () => { // from here to the closing card nothing depends on the date
  // 'early end says why': a thumb that lifts at the band's low edge wins under three stars with time left, and the card
  // says the still glass ended it (the level 1 pour above lifts three short, which is three stars and shows nothing).
  await menu(withAgent(`${home}&level=1`));
  let early = null;
  for (let attempt = 0; attempt < 3 && !early; attempt++) {
    await tap('Play or retry level 1 for an early end', attempt ? '#retry' : '#play');
    await pour(page, 8);
    await until(page, () => window.pourState().screen === 'end', 'early end result', 45000);
    const e = await state(page);
    if (e.won && e.stars < 3 && e.remaining > 0) early = e;
  }
  assert.ok(early, 'a pour lifted at the low edge ends early under three stars within three tries');
  assert.match(await page.locator('#endWhy').innerText(), /stood still in the band/, 'the card says why the pour ended early');
  assert.match(await page.evaluate(() => document.activeElement.getAttribute('aria-describedby')), /endWhy/, 'the reason is read with the focused button');

  // 'closing card': after the eighth level the card closes the set and points at the daily.
  await page.evaluate(() => { const save = JSON.parse(localStorage.getItem('wild-pour:save')); save.stars = [1, 1, 1, 1, 1, 1, 1, 0]; localStorage.setItem('wild-pour:save', JSON.stringify(save)); localStorage.removeItem('wild-pour:daily-first'); localStorage.removeItem('wild-pour:daily'); });
  await menu(withAgent(`${home}&level=8`));
  let closed = false;
  for (let attempt = 0; attempt < 3 && !closed; attempt++) {
    await tap('Play or retry level 8', attempt ? '#retry' : '#play');
    await pour(page);
    await until(page, () => window.pourState().screen === 'end', 'level 8 result', 40000);
    closed = (await state(page)).won;
  }
  assert.ok(closed, 'a thumb wins level 8 within three tries');
  // 'second shelf opens' (2026-12-22): level 8's card counts the first shelf and its Next goes on to level 9.
  assert.match(await page.locator('#endClose').innerText(), /All 8 levels poured: \d+ of 24 stars\. Eight bonus pours are open\./);
  assert.match(await page.evaluate(() => document.activeElement.getAttribute('aria-describedby')), /endClose/, 'the closing line is read with the focused button');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'next', 'Next leads on to the second shelf');
  assert.equal(await page.locator('#toDaily').isVisible(), false, 'the daily closes the whole set, not the first shelf');
  await page.screenshot({ path: join(SHOTS, `${name}-6-shelf-opens.png`) });
  const firstShelf = await stored('wild-pour:save');
  await page.keyboard.press('Enter');
  st = await state(page);
  assert.ok(st.playing && st.level === 9 && st.idea2 === 'two-sway', `Next starts level 9 (${st.level}, ${st.idea2})`);
  await tap('Pause level 9', '#pause'); await tap('Menu from level 9', '#quit');
  assert.match(await page.locator('#levels').innerText(), /9[\s\S]*16/, 'the menu shows the shelf of the level just played');
  assert.equal(await page.locator('#shelf').isEnabled(), true);
  await tap('Turn to the first shelf', '#shelf');
  assert.equal(await page.locator('#levels button').first().getAttribute('aria-label'), 'Level 1, 1 of 3 stars');
  await tap('Turn to the second shelf', '#shelf');
  // 'closing card': after the sixteenth level the card closes the set and points at the daily. Its stars go to their own key.
  await page.evaluate(() => localStorage.setItem('wild-pour:more', JSON.stringify({ v: 1, stars: [1, 1, 1, 1, 1, 1, 1, 0] })));
  await menu(withAgent(`${home}&level=16`));
  closed = false;
  for (let attempt = 0; attempt < 4 && !closed; attempt++) {
    await tap('Play or retry level 16', attempt ? '#retry' : '#play');
    await pourAimed(page);
    await until(page, () => window.pourState().screen === 'end', 'level 16 result', 60000);
    closed = (await state(page)).won;
    console.log(`${name}: level 16 attempt ${attempt + 1}: ${closed ? 'won' : 'lost'} (${(await state(page)).why})`);
  }
  assert.ok(closed, 'an aiming thumb wins level 16 within four tries');
  assert.match(await page.locator('#endClose').innerText(), /Every level and every bonus pour done: \d+ of 48 stars\. There is a new Daily pour every day\./);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'toDaily', 'the daily is the closing card\'s main button');
  assert.equal(await page.locator('#next').isVisible(), false);
  assert.ok(JSON.parse(await stored('wild-pour:more')).stars[7] >= 1, 'level 16\'s stars are saved in wild-pour:more');
  assert.deepEqual(Object.keys(JSON.parse(await stored('wild-pour:more'))).sort(), ['stars', 'v']);
  { const was = JSON.parse(firstShelf), now = JSON.parse(await stored('wild-pour:save')); assert.deepEqual(now.stars, was.stars, 'the first shelf keeps its stars'); assert.deepEqual(Object.keys(now), Object.keys(was), 'and its shape'); }
  await page.screenshot({ path: join(SHOTS, `${name}-6-closing.png`) });
  });
  today = await utcDay();
  await page.keyboard.press('Enter');
  st = await state(page);
  assert.ok(st.playing && st.daily && st.level === 1, 'the closing card starts the daily');
  assert.equal(await stored('wild-pour:daily-first'), null, 'opening the daily is not yet a try');
  const drop = async () => { await page.keyboard.down('ArrowRight'); await until(page, () => window.pourState().inJug < 80, 'a drop leaves the jug', 10000); await page.keyboard.up('ArrowRight'); };
  await drop();
  assert.deepEqual(await firstNow(), { v: 1, day: today, tries: 1, first: null }, 'a first try counts from its first drop');
  await tap('Pause the daily', '#pause'); await tap('Leave the first try', '#quit');
  assert.match((await page.locator('#dailyFirst').innerText()).replace(/\s+/g, ' '), /First try: not finished · Tries: 1/, 'a first try that was left says so');
  await tap('Start the daily again', '#daily');
  await drop();
  assert.deepEqual(await firstNow(), { v: 1, day: today, tries: 2, first: null }, 'leaving the first try does not keep it open');
  await tap('Pause the second try', '#pause'); await tap('Back to the menu after the second try', '#quit');

  // 'first try: storage fails': the best is never lost to the newer record, and nothing false is shown.
  // (a) the first-try key cannot be written at all: the best is saved, no row, no flourish.
  const clearDaily = () => page.evaluate(() => { localStorage.removeItem('wild-pour:daily-first'); localStorage.removeItem('wild-pour:daily'); });
  const dailyWin = async what => {
    for (let attempt = 0; attempt < 3; attempt++) {
      await tap(`${what}: start or retry the daily`, attempt ? '#retry' : '#daily');
      await pour(page);
      await until(page, () => window.pourState().screen === 'end', `${what}: daily result`, 35000);
      if ((await state(page)).won) return;
    }
    assert.fail(`${what}: no daily win in three tries`);
  };
  await clearDaily(); await menu(withAgent(home));
  await page.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (key === 'wild-pour:daily-first') throw new DOMException('full', 'QuotaExceededError'); return set.call(this, key, value); }; });
  await dailyWin('first-try key blocked');
  assert.ok(await stored('wild-pour:daily'), 'the best is saved when the first-try key cannot be written');
  assert.equal(await stored('wild-pour:daily-first'), null);
  assert.equal(await page.locator('#endFirst').isVisible(), false, 'no first-try row when its write failed');
  assert.equal(await page.locator('#endFlourish').isVisible(), false, 'no flourish when its write failed');
  // (b) room for one record only: the first-try record is there from the first drop, the best does not fit beside it.
  await clearDaily(); await menu(withAgent(home));
  await page.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (key === 'wild-pour:daily' && this.getItem('wild-pour:daily-first') !== null) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, key, value); }; });
  await dailyWin('room for one record');
  assert.ok(await stored('wild-pour:daily'), 'the best is saved: the first-try record gave its room back');
  assert.deepEqual(await firstNow(), { v: 1, day: await utcDay(), tries: 1, unknown: true }, 'the day is marked unknown, not left with a false first try');
  assert.equal(await page.locator('#endFirst').isVisible(), false, 'no first-try row after it gave way');
  assert.equal(await page.locator('#endFlourish').isVisible(), false);
  });

  // ---------- the polish round of 2026-12-22
  {
    const stored = key => page.evaluate(k => localStorage.getItem(k), key);
    const home = `${base}/small/wild-pour/?seed=3&lang=en`;
    const menu = async url => { await page.goto(url); await until(page, () => window.pourState?.().screen === 'menu', 'menu open'); await readyRenderer(page, name, headed); };
    const option = async value => { if (!(await page.locator('#menu details[open]').count())) await tap('Open Level options', '#menu summary'); await tap(`Set ${value}`, `#options ${/^(on|off)$/.test(value) ? '[data-setting="byEar"] ' : ''}[data-value="${value}"]`); };
    await page.evaluate(() => { localStorage.setItem('wild-pour:save', JSON.stringify({ v: 1, stars: [1, 1, 1, 1, 1, 1, 1, 1], sound: true, tries: 40 })); localStorage.removeItem('wild-pour:set:levelTap'); localStorage.removeItem('wild-pour:set:clockStart'); });

    // 'spill row': the row never says "0" while the pour is still alive; at none left it says what the next spill does.
    await menu(withAgent(`${home}&level=6`));
    let spillLoss = null;
    for (let attempt = 0; attempt < 3 && !spillLoss; attempt++) {
      await tap('Play or retry level 6', attempt ? '#retry' : '#play');
      await page.evaluate(() => {
        window.__spills = [];
        const el = document.getElementById('spills'), note = () => window.__spills.push([el.textContent, window.pourState(false).spilled, window.pourState(false).over]);
        window.__spillWatch?.disconnect(); window.__spillWatch = new MutationObserver(note); window.__spillWatch.observe(el, { childList: true, characterData: true, subtree: true });
        const c = document.getElementById('c');
        for (const [type, x] of [['pointerdown', innerWidth * .9], ['pointermove', 1]]) c.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', clientX: x, clientY: 400, bubbles: true }));
      });
      await until(page, () => window.pourState().over, 'a flooded level 6 ends', 40000);
      await page.evaluate(() => document.getElementById('c').dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, pointerType: 'touch', bubbles: true })));
      await until(page, () => window.pourState().screen === 'end', 'flood result', 20000);
      const e = await state(page);
      if (e.why === 'spill') spillLoss = await page.evaluate(() => window.__spills);
    }
    assert.ok(spillLoss, 'flooding level 6 loses by spills within three tries');
    assert.ok(spillLoss.some(([text, spilled, over]) => text === 'Next spill ends it' && spilled === 15 && !over), `at none left the row says the next spill ends it, while the pour is alive: ${JSON.stringify(spillLoss.slice(-4))}`);
    assert.ok(spillLoss.every(([text]) => !/· 0$/.test(text)), `the spill row never reads "0 left": ${JSON.stringify(spillLoss.slice(-4))}`);
    assert.ok(spillLoss.every(([text, spilled]) => text !== 'Next spill ends it' || spilled >= 15), 'the last-spill wording shows only when the allowance is used up');
    console.log(`${name}: spill row ended ${JSON.stringify(spillLoss.slice(-3))}; "Next spill ends it" seen: ${spillLoss.some(([text]) => text === 'Next spill ends it')}`);
    assert.match(await page.locator('#endSub').innerText(), /16 spilled · this level allows 15|\d+ spilled · this level allows 15/);

    // (The Right arrow is used: after a tap on Play the button has focus, and Space on a focused button is that button's.)
    // 'keys': a held key tips further by default (as before); with "Steady pour" it holds one tilt and Up and Down change it.
    await tap('Menu after the flood', '#toMenu');
    await tap('Select level 1', '#levels button:first-child'); await tap('Play level 1 by key', '#play');
    // angles are read against the game's own clock (state.t), not the wall clock, so a slow machine changes nothing
    const t0 = (await state(page)).t;
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(t0 => window.pourState(false).t - t0 > 1.5, t0, { timeout: 15000 });
    const held = await state(page);
    await page.waitForFunction(t0 => window.pourState(false).t - t0 > 2.2, t0, { timeout: 15000 });
    const later = await state(page); await page.keyboard.up('ArrowRight');
    assert.ok(held.angle > 1.65 && held.angle < 0.9 + 0.6 * (held.t - t0) + 0.25 && later.angle > held.angle + 0.25, `the default key tips further while held (a steady key would stay at 1.55): ${held.angle.toFixed(2)} rad after ${(held.t - t0).toFixed(2)} s, ${later.angle.toFixed(2)} after ${(later.t - t0).toFixed(2)} s`);
    await tap('Pause', '#pause'); await tap('Menu', '#quit');
    await option('steady');
    await tap('Play level 1 with a steady key', '#play');
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => window.pourState(false).angle > 1.54, null, { timeout: 15000 });
    await sleep(700);
    const steady = (await state(page)).angle;
    assert.ok(Math.abs(steady - 1.55) < 0.02, `a steady key holds 1.55 rad (${steady.toFixed(2)})`);
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => window.pourState(false).angle > 1.85, null, { timeout: 15000 });
    await page.keyboard.up('ArrowUp'); await sleep(200);
    const moreTilt = (await state(page)).angle;
    await page.keyboard.down('ArrowDown');
    await page.waitForFunction(a => window.pourState(false).angle < a - 0.4, moreTilt, { timeout: 15000 });
    await page.keyboard.up('ArrowDown'); await sleep(200);
    const lessTilt = (await state(page)).angle; await sleep(300);
    assert.ok(Math.abs((await state(page)).angle - lessTilt) < 0.02 && lessTilt > 0.95, `Up pours more (${moreTilt.toFixed(2)}), Down less (${lessTilt.toFixed(2)}), and the tilt then holds`);
    await page.keyboard.up('ArrowRight');
    await page.waitForFunction(() => window.pourState(false).angle < 0.2, null, { timeout: 15000 });
    await tap('Pause', '#pause'); await tap('Menu', '#quit');
    await option('ramp');

    // 'by ear': the wildcard. A mug hides the liquid and the forecast; the stars are the usual ones; the daily ignores it;
    // with the sound off it does not apply and says so.
    await option('on');
    await tap('Play level 1 by ear', '#play');
    st = await state(page);
    assert.ok(st.byEar && st.forecast === null, 'by ear: no forecast is drawn on level 1');
    await until(page, () => window.pourState().mug, 'the mug hides the glass once sound is confirmed running', 5000);
    assert.match(await page.locator('#banner').innerText(), /By ear/);
    await page.screenshot({ path: join(SHOTS, `${name}-7-by-ear.png`) });
    // a pour by ear reaches its verdict still by ear, and its stars are the sim's usual rule for that distance
    const { starsOff, level: levelOf } = await import('./sim.js');
    let earWin = null;
    for (let attempt = 0; attempt < 4 && !earWin; attempt++) {
      if (attempt) await tap('Again by ear', '#retry');
      await pour(page);
      await until(page, () => window.pourState().screen === 'end', 'a result by ear', 40000);
      const e = await state(page);
      assert.equal(e.audio, 'running', 'the check browser plays sound');
      assert.equal(e.byEar, true, 'the pour stayed by ear to its verdict');
      if (e.won) earWin = e;
    }
    assert.ok(earWin, 'a thumb wins level 1 by ear within four tries');
    assert.equal(earWin.stars, starsOff(Math.abs(earWin.inGlass - earWin.target), levelOf(1).band), `by ear scores as always (${earWin.inGlass} for ${earWin.target}: ${earWin.stars} stars)`);
    assert.equal(await page.locator('#endStars span:not(.off)').count(), earWin.stars, 'and the card shows those stars');
    // an overfill is judged before the line's bell is due: the bell still rings, before the card
    const rung = (await state(page)).bells;
    await tap('Again by ear, to overfill', '#retry');
    await pour(page, -16);
    await until(page, () => window.pourState().screen === 'end', 'an overfill by ear', 40000);
    const over = await state(page);
    assert.equal(over.why, 'over', `the by-ear pour overfilled (${over.inGlass} for ${over.target})`);
    assert.equal(over.bells - rung, 2, 'by ear: one bell at the start and one after the overfill');
    await tap('Again by ear, to switch the sound off', '#retry');
    // the sound switched off on the pause card ends by ear for that pour: the mug clears and the banner says why
    await tap('Pause by ear', '#pause'); await tap('Sound off mid-pour', '#sound2'); await tap('Go on', '#resume');
    assert.equal((await state(page)).byEar, false, 'by ear ends when the sound goes off mid-pour');
    assert.match(await page.locator('#banner').innerText(), /needs the sound on/);
    await tap('Pause again', '#pause'); await tap('Sound back on', '#sound2'); await tap('Go on again', '#resume');
    await tap('Pause', '#pause'); await tap('Menu', '#quit');
    await tap('Start the daily with by ear on', '#daily');
    st = await state(page);
    assert.ok(st.daily && !st.byEar && st.forecast !== null, 'the daily is never poured by ear');
    await tap('Pause', '#pause'); await tap('Sound off', '#sound2'); await tap('Menu', '#quit');
    await tap('Play level 1 with the sound off', '#play');
    assert.equal((await state(page)).byEar, false, 'by ear needs the sound');
    assert.match(await page.locator('#banner').innerText(), /needs the sound on/);
    await tap('Pause', '#pause'); await tap('Sound on', '#sound2'); await tap('Menu', '#quit');
    await option('off');

    // 'days in a row': a daily win keeps the run going in its own key; the best keeps its format.
    const day = await utcDay(), before = new Date(Date.parse(day + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
    await page.evaluate(([before]) => { localStorage.setItem('wild-pour:streak', JSON.stringify({ v: 1, day: before, n: 3, best: 5 })); localStorage.removeItem('wild-pour:daily'); localStorage.removeItem('wild-pour:daily-first'); }, [before]);
    await menu(withAgent(home));
    assert.match(await page.locator('#streak').innerText(), /3 days in a row: pour today to keep it · longest 5/);
    let dayWon = false;
    for (let attempt = 0; attempt < 3 && !dayWon; attempt++) {
      await tap('Start or retry the daily', attempt ? '#retry' : '#daily');
      await pour(page);
      await until(page, () => window.pourState().screen === 'end', 'daily result for the run of days', 35000);
      dayWon = (await state(page)).won;
    }
    assert.ok(dayWon, 'a thumb wins the daily within three tries');
    if (await utcDay() === day) {
      assert.deepEqual(JSON.parse(await stored('wild-pour:streak')), { v: 1, day, n: 4, best: 5 }, 'the run of days grew by one');
      assert.match((await page.locator('#endFirst').innerText()).replace(/\s+/g, ' '), /4 days in a row/, 'the run of days joins the first-try row');
      assert.equal(await page.locator('#endClose').isVisible(), false, 'and takes no line of its own');
      assert.deepEqual(Object.keys(JSON.parse(await stored('wild-pour:daily'))).sort(), ['day', 'off', 'spilled', 'v'], 'the best keeps its format');
      let again = false;
      for (let attempt = 0; attempt < 4 && !again; attempt++) {
        await tap('Again', '#retry'); await pour(page);
        await until(page, () => window.pourState().screen === 'end', 'second daily result', 35000);
        again = (await state(page)).won;
      }
      assert.ok(again, 'a thumb wins the daily a second time within four tries');
      assert.deepEqual(JSON.parse(await stored('wild-pour:streak')), { v: 1, day, n: 4, best: 5 }, 'a second win the same day counts once');
      await tap('Menu', '#toMenu');
      const row = await page.locator('#streak').innerText();
      if (await utcDay() === day) assert.match(row, /Daily pour: 4 days in a row · longest 5/);
      else console.log(`${name}: the menu's run-of-days wording was not compared: the UTC date changed after the win`);
    } else console.log(`${name}: days-in-a-row assertions skipped: the UTC date changed during the step`);
  }
  // 'menu fits': on a 360 by 640 phone the menu shows whole, without scrolling, in both languages, with every row it can have.
  {
    const small = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await answerLab(small, base); await allowLocalSend(small);
    const day = new Date().toISOString().slice(0, 10);
    await small.addInitScript(day => {
      localStorage.setItem('wild-pour:save', JSON.stringify({ v: 1, stars: [3, 2, 2, 1, 1, 1, 1, 1], sound: true, tries: 30 }));
      localStorage.setItem('wild-pour:more', JSON.stringify({ v: 1, stars: [2, 1, 0, 0, 0, 0, 0, 0] }));
      localStorage.setItem('wild-pour:daily', JSON.stringify({ v: 1, day, off: 2, spilled: 3 }));
      localStorage.setItem('wild-pour:daily-first', JSON.stringify({ v: 1, day, tries: 3, first: { won: true, stars: 2, off: 4, spilled: 3, why: 'ok' } }));
      localStorage.setItem('wild-pour:streak', JSON.stringify({ v: 1, day, n: 4, best: 6 }));
    }, day);
    for (const lang of ['en', 'tr']) {
      const p2 = await small.newPage();
      p2.on('pageerror', e => errors.push(`pageerror (360x640 ${lang}): ${e.message}`));
      await p2.goto(withAgent(`${base}/small/wild-pour/?from=small&lang=${lang}`));
      await until(p2, () => window.pourState?.().screen === 'menu', '360 by 640 menu');
      await sleep(300);
      const m = await p2.evaluate(() => { const c = document.querySelector('#menu .card').getBoundingClientRect(), sc = document.getElementById('menu'); return { top: c.top, bottom: c.bottom, scroll: sc.scrollHeight, client: sc.clientHeight, min: window.pourState().minTouchPx, rows: ['dailyFirst', 'streak'].map(id => !document.getElementById(id).hidden) }; });
      await p2.screenshot({ path: join(SHOTS, `${name}-8-menu-360x640-${lang}.png`) });
      console.log(`${name}: 360x640 menu (${lang}) ${JSON.stringify(m)}`);
      assert.deepEqual(m.rows, [true, true], 'the first-try row and the run of days both show');
      assert.ok(m.top >= 0 && m.bottom <= 640 && m.scroll <= m.client, `the ${lang} menu fits 360 by 640 without scrolling (${m.top.toFixed(0)} to ${m.bottom.toFixed(0)}, scroll ${m.scroll}/${m.client})`);
      assert.ok(m.min >= 48, `touch targets ${m.min.toFixed(0)} px`);
      await p2.close();
    }
    await small.close();
  }
  // ---------- review of 2026-12-22: storage that refuses, two tabs, no audio, the key line
  {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await answerLab(ctx, base); await allowLocalSend(ctx);
    // setItem asks window.__refuse(key) first; sessionStorage 'no-audio' makes the audio context impossible to build
    await ctx.addInitScript(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) { if (this === localStorage && window.__refuse?.(key)) throw new DOMException('refused by the check', 'QuotaExceededError'); return set.call(this, key, value); };
      if (sessionStorage.getItem('no-audio')) window.AudioContext = window.webkitAudioContext = function () { throw new Error('no audio in this check'); };
    });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(`pageerror (review steps): ${e.message}`));
    const url = `${base}/small/wild-pour/?seed=3&lang=en&hint=0`;
    const open = async (page, more = '') => { await page.goto(withAgent(url + more)); await until(page, () => window.pourState?.().screen === 'menu', 'review-step menu'); };
    const get = key => p.evaluate(k => localStorage.getItem(k), key);
    const dayNow = () => p.evaluate(() => new Date().toISOString().slice(0, 10));
    const seed = async extra => p.evaluate(([extra]) => {
      window.__refuse = null;
      const day = new Date().toISOString().slice(0, 10), before = new Date(Date.parse(day + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
      for (const key of ['wild-pour:daily', 'wild-pour:daily-first', 'wild-pour:more']) localStorage.removeItem(key);
      localStorage.setItem('wild-pour:save', JSON.stringify({ v: 1, stars: [1, 1, 1, 1, 1, 1, 1, 1], sound: true, tries: 50 }));
      localStorage.setItem('wild-pour:forecast-seen', '1');
      localStorage.setItem('wild-pour:streak', JSON.stringify({ v: 1, day: before, n: 3, best: 5 }));
      for (const [key, value] of Object.entries(extra || {})) localStorage.setItem(key, JSON.stringify(value));
      return [day, before];
    }, [extra]);
    const winDaily = async what => {
      let won = false;
      for (let attempt = 0; attempt < 4 && !won; attempt++) {
        await p.tap(attempt ? '#retry' : '#daily'); await pour(p);
        await until(p, () => window.pourState().screen === 'end', what, 35000);
        won = (await state(p)).won;
      }
      assert.ok(won, `${what}: a thumb wins the daily within four tries`);
    };
    await open(p);

    // 'streak refused': a run of days that cannot be written is not announced, and the daily's records are as on main.
    let [day, before] = await seed();
    await open(p);
    await p.evaluate(() => { window.__refuse = key => key === 'wild-pour:streak'; });
    await winDaily('streak refused');
    if (await dayNow() === day) {
      assert.deepEqual(JSON.parse(await get('wild-pour:streak')), { v: 1, day: before, n: 3, best: 5 }, 'the stored run is as it was');
      assert.doesNotMatch(await p.locator('#end .card').innerText(), /days in a row/, 'the card names no run that the disk does not hold');
      const first = JSON.parse(await get('wild-pour:daily-first'));
      assert.ok(first && !first.unknown && first.first && first.tries >= 1, `the first try is recorded as always (${JSON.stringify(first)})`);
      assert.ok(JSON.parse(await get('wild-pour:daily')), 'and the best');
      await p.tap('#toMenu');
      assert.match(await p.locator('#streak').innerText(), /3 days in a row: pour today to keep it/, 'the menu shows the stored run');
    } else console.log(`${name}: 'streak refused' not compared: the UTC date changed`);

    // 'streak gives room': when the first-try record fits only without the run of days, the run goes and the first try stays.
    [day, before] = await seed();
    await open(p);
    await p.evaluate(() => { window.__refuse = key => (key === 'wild-pour:daily-first' && localStorage.getItem('wild-pour:streak') !== null) || (key === 'wild-pour:streak' && localStorage.getItem('wild-pour:daily-first') !== null); });
    await winDaily('streak gives room');
    if (await dayNow() === day) {
      const first = JSON.parse(await get('wild-pour:daily-first'));
      assert.ok(first && !first.unknown && first.first && first.tries >= 1, `the first try was kept, not made unknown (${JSON.stringify(first)})`);
      assert.equal(await get('wild-pour:streak'), null, 'the run of days gave its room');
      assert.doesNotMatch(await p.locator('#end .card').innerText(), /days in a row/);
    } else console.log(`${name}: 'streak gives room' not compared: the UTC date changed`);

    // 'bonus not saved': a bonus win that cannot be written says so, counts no star, opens nothing; it is saved once it can be.
    await seed({ 'wild-pour:more': { v: 1, stars: [1, 0, 0, 0, 0, 0, 0, 0] } });
    await open(p); // opens on level 10, the first without a star: a short glass that stands still
    await p.evaluate(() => { window.__refuse = key => key === 'wild-pour:more'; });
    let bonus = null;
    for (let attempt = 0; attempt < 6 && !bonus; attempt++) {
      await p.tap(attempt ? '#retry' : '#play'); await pour(p);
      await until(p, () => window.pourState().screen === 'end', 'a bonus pour', 45000);
      const e = await state(p); assert.equal(e.level, 10);
      if (e.won) bonus = e;
    }
    assert.ok(bonus, 'a thumb wins level 10 within six tries');
    assert.match(await p.locator('#endWhy').innerText(), /could not be saved/, 'the card says the result was not saved');
    assert.equal(await p.locator('#next').isVisible(), false, 'and offers no next level');
    assert.deepEqual(bonus.more, [1, 0, 0, 0, 0, 0, 0, 0], 'no star is counted that the disk does not hold');
    await p.evaluate(() => { window.__refuse = null; });
    await p.tap('#toMenu');
    assert.equal(JSON.parse(await get('wild-pour:more')).stars[1], bonus.stars, 'the menu tries the save again');
    assert.equal(await p.locator('#levels button').nth(2).isEnabled(), true, 'and level 11 opens');

    // 'two tabs': another tab's bonus stars show without a reload, and a tab that wrote over them is answered with the merge.
    await p.evaluate(() => { window.__refuse = null; });
    await seed({ 'wild-pour:more': { v: 1, stars: [1, 0, 0, 0, 0, 0, 0, 0] } });
    await open(p);
    const p2 = await ctx.newPage();
    await open(p2);
    await p.evaluate(() => document.getElementById('levels').children[1].focus());
    await p2.evaluate(() => localStorage.setItem('wild-pour:more', JSON.stringify({ v: 1, stars: [3, 2, 0, 0, 0, 0, 0, 0] })));
    await until(p, () => window.pourState().more[1] === 2, "the other tab's stars arrive");
    assert.equal(await p.evaluate(() => [...document.getElementById('levels').children].indexOf(document.activeElement)), 1, 'the focused level keeps its focus when the shelf is drawn again');
    assert.equal(await p.evaluate(() => { const b = document.activeElement; document.dispatchEvent(new Event('visibilitychange')); return b.isConnected && document.activeElement === b; }), true, 'coming back to the page with no new star leaves the focused button alone');
    assert.equal(await p.locator('#levels button').nth(2).isEnabled(), true, 'level 11 is open in the first tab without a reload');
    await p2.evaluate(() => localStorage.setItem('wild-pour:more', JSON.stringify({ v: 1, stars: [1, 0, 0, 0, 0, 0, 0, 0] }))); // a tab that read before and wrote after
    await until(p, () => JSON.parse(localStorage.getItem('wild-pour:more')).stars.join() === '3,2,0,0,0,0,0,0', 'the first tab writes the merged stars back');
    await p2.close();

    // 'no audio': by ear with no audio context shows the glass and says sound is needed.
    await p.evaluate(() => sessionStorage.setItem('no-audio', '1'));
    await open(p, '&level=1');
    await p.tap('#menu summary'); await p.tap('#options [data-setting="byEar"] [data-value="on"]');
    await p.tap('#levels button:first-child'); await p.tap('#play');
    assert.equal((await state(p)).mug, false, 'without confirmed sound the glass shows from the first frame');
    await p.evaluate(() => { window.__mug = false; const watch = () => { const st = window.pourState(false); if (st.mug) window.__mug = true; if (st.byEar) requestAnimationFrame(watch); }; watch(); });
    await until(p, () => !window.pourState().byEar, 'by ear ends without an audio context', 6000);
    assert.equal(await p.evaluate(() => window.__mug), false, 'the mug never hid the glass');
    const deaf = await state(p);
    assert.ok(deaf.playing && deaf.audio !== 'running', `the pour goes on with the glass shown (audio ${deaf.audio})`);
    assert.match(await p.locator('#banner').innerText(), /needs the sound on/);
    await p.evaluate(() => { sessionStorage.removeItem('no-audio'); localStorage.removeItem('wild-pour:set:byEar'); });

    // 'key line': with ?keys=1 the line follows the key setting.
    await open(p, '&keys=1');
    assert.match(await p.locator('.kit-keys').first().innerText(), /tips further/);
    await p.tap('#menu summary'); await p.tap('#options [data-value="steady"]');
    assert.match(await p.locator('.kit-keys').first().innerText(), /Up pours more, Down less/, 'the key line names Up and Down once Steady pour is chosen');
    await ctx.close();
  }
  await roundTwo(browser, name, errors);
  assert.deepEqual(errors, [], 'no page or console errors');
  console.log(`${name}: ok`);
  } finally { try { await browser?.close(); } finally { awake?.kill(); } }
}

const which = process.argv[2] ? [process.argv[2]] : ['webkit', 'chromium'];
let failed = 0;
for (const name of which) { try { await run(name); } catch (e) { failed++; console.log(`${name}: FAIL ${e.message}`); } }
server.close();
process.exit(failed ? 1 : 0);
