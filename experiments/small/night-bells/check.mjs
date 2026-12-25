// Phone acceptance checks. PLAYWRIGHT=<directory containing playwright> node check.mjs [webkit|chromium]
// Level 1 uses a page.tap smoke and synthetic touch PointerEvents in real animation time.
// Later levels explicitly use ?test=1 time advancement. No test here substitutes for a person on a phone.
// CHECK_PART=round2 runs only the "Round two" steps, reports every step that fails and is no substitute for the full run.
// CHECK_FUNCTIONAL_ONLY=1 skips image capture for diagnosis; the default run requires every screenshot.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { answerLab, allowLocalSend, assertNotice, assertRun, assertOffSendsNothing } from '../../kit/check/lab-record.mjs';
import { assertTomorrow } from '../../kit/check/tomorrow.mjs';
import { liveOf } from '../art.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const repo = resolve(root, '..');
const SHOTS = process.env.SHOTS || '/private/tmp/night-r3-review/bells/check';
const onlyRound2 = process.env.CHECK_PART === 'round2';
const functionalOnly = process.env.CHECK_FUNCTIONAL_ONLY === '1';
await mkdir(SHOTS, { recursive: true });
const notesFile = join(repo, 'workers/feedback/public/notes/button.js');
const notesSource = await readFile(notesFile, 'utf8');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let file = path === '/notes/button.js' ? notesFile : resolve(root, '.' + path);
    if (file !== notesFile && file !== root && !file.startsWith(root + sep)) throw new Error('outside root');
    if (path.endsWith('/')) file = join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('not found');
  }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const { webkit, chromium, devices } = require('playwright');
const phones = { webkit: [webkit, devices['iPhone 13']], chromium: [chromium, devices['Pixel 7']] };
const delay = ms => new Promise(done => setTimeout(done, ms));
const snapshot = page => page.evaluate(() => window.bellsState());
const rules = st => st.s || st;
async function waitFor(page, fn, label, timeout = 15000) {
  try { await page.waitForFunction(fn, null, { timeout }); }
  catch { throw new Error(`timed out: ${label}`); }
}
async function menu(page) {
  await page.bringToFront();
  await waitFor(page, () => window.bellsState?.().screen === 'menu', 'menu');
  // Headless WebKit can open a visible page without scheduling a canvas frame.
  if (page.context().browser()?.browserType().name() === 'webkit') {
    const viewport = page.viewportSize();
    await page.setViewportSize({ ...viewport, width: viewport.width + 1 });
    await page.setViewportSize(viewport);
  }
  // The hook is installed before the first canvas paint. Let that paint reach the compositor.
  await page.evaluate(() => Promise.race([
    new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))),
    new Promise((_, reject) => setTimeout(() => reject(new Error('first canvas paint did not arrive')), 5000)),
  ]));
}
async function shot(page, name) {
  if (functionalOnly) return;
  await page.bringToFront();
  await page.screenshot({ path: join(SHOTS, name + '.png'), scale: 'css', animations: 'disabled', caret: 'hide', timeout: 45000 });
}

async function rotate(page, viewport) {
  await page.setViewportSize(viewport);
  await page.waitForFunction(({ width, height }) => {
    const s = window.bellsState();
    return s.W === width && s.H === height;
  }, viewport);
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}

// Canvas pages can miss Playwright's consecutive-frame stability wait on a busy WebKit host.
// Check actual visibility, bounds, enabled state and hit-testing before dispatching the browser tap.
async function touch(page, selector) {
  const target = await page.locator(selector).evaluate(el => {
    const r = el.getBoundingClientRect(), style = getComputedStyle(el);
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { visible: style.display !== 'none' && style.visibility !== 'hidden', enabled: !el.disabled,
      x:r.x,y:r.y,w:r.width,h:r.height,W:innerWidth,H:innerHeight,hit:!!hit && el.contains(hit) };
  });
  assert.ok(target.visible && target.enabled, `${selector}: visible enabled control`);
  assert.ok(target.w >= 47.9 && target.h >= 47.9, `${selector}: at least 48px`);
  assert.ok(target.x >= -1 && target.y >= -1 && target.x + target.w <= target.W + 1 && target.y + target.h <= target.H + 1, `${selector}: fits viewport`);
  assert.ok(target.hit, `${selector}: receives touch at its centre`);
  await page.tap(selector, { force:true });
  // Mobile browsers retain :active briefly after touch-up; measure the resting target and capture it after release.
  await page.waitForFunction(selector => !document.querySelector(selector)?.matches(':active'), selector, { timeout:2000 });
}

async function geometry(page, label) {
  const g = await page.evaluate(() => {
    const visible = [...document.querySelectorAll('button:not(.lab-notice button)')].filter(el => { // the notice's two words in a line of text are links
      const r = el.getBoundingClientRect(), c = getComputedStyle(el);
      return r.width && r.height && c.visibility !== 'hidden' && c.display !== 'none';
    });
    return {
      width: innerWidth, height: innerHeight,
      scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight,
      targets: visible.map(el => { const r = el.getBoundingClientRect(); return { id: el.id || el.getAttribute('aria-label') || el.textContent, x: r.x, y: r.y, w: r.width, h: r.height }; }),
    };
  });
  assert.ok(g.scrollWidth <= g.width + 1 && g.scrollHeight <= g.height + 1, `${label}: no page overflow (${g.scrollWidth}×${g.scrollHeight}, viewport ${g.width}×${g.height})`);
  for (const b of g.targets) {
    assert.ok(b.w >= 47.9 && b.h >= 47.9, `${label}: ${b.id} target is ${b.w}×${b.h}, minimum 48px`);
    assert.ok(b.x >= -1 && b.y >= -1 && b.x + b.w <= g.width + 1 && b.y + b.h <= g.height + 1, `${label}: ${b.id} fits viewport`);
  }
  assert.ok(g.targets.length > 0, `${label}: visible controls exist`);
  return Math.min(...g.targets.map(b => Math.min(b.w, b.h)));
}

// Normal browser touchscreen taps verify the pad and moving bell paths. Browser RPC latency is unsuitable for
// a rhythm controller, so the remainder uses synthetic touch PointerEvents inside real rAF callbacks.
// A single thumb observes the public drawing state. It never changes rules, state, or time.
async function realThumb(page, name) {
  const started = performance.now();
  let smokeTaps = 0, smokeHit = false, lastSmoke = -Infinity;
  for (let attempt = 0; attempt < 3 && !smokeHit; attempt++) {
    if (performance.now() - lastSmoke < 150) await delay(150 - (performance.now() - lastSmoke));
    const before = rules(await snapshot(page));
    await waitFor(page, () => {
      const v = window.bellsState().views[0], el = document.getElementById('pad0'), r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), phase = v.phase % Math.PI;
      return v.ready && phase > Math.PI / 2 && phase < Math.PI - .5 * v.window * 2 * Math.PI / v.period && el.contains(hit);
    }, 'normal touchscreen strike window');
    // Bounds were checked above; the in-page wait also checks hit-testing. No extra RPC before this timed tap.
    await page.tap('#pad0', { force:true }); lastSmoke = performance.now(); smokeTaps++;
    await page.waitForFunction(before => { const st = window.bellsState(), s = st.s || st; return s.hits + s.misses > before; }, before.hits + before.misses, { timeout: 2000 });
    smokeHit = rules(await snapshot(page)).hits > before.hits;
  }
  assert.ok(smokeHit, 'normal page.tap produces a scored hit');
  let bellHit = false, bellTaps = 0;
  for (; bellTaps < 3 && !bellHit; bellTaps++) {
    const before = rules(await snapshot(page));
    const position = await page.waitForFunction(count => {
      const s = window.bellsState(), v = s.views[0], p = s.positions[0];
      const phase = v.phase % Math.PI;
      if (s.hits === count && v.ready && phase > Math.PI / 2 && phase < Math.PI - .5 * v.window * 2 * Math.PI / v.period && document.elementFromPoint(p.x, p.y).id === 'c') return p;
    }, before.hits);
    const { x, y } = await position.jsonValue();
    await page.touchscreen.tap(x, y);
    await page.waitForFunction(before => {
      const { hits, misses } = window.bellsState();
      return hits + misses > before;
    }, before.hits + before.misses, { timeout: 2000 });
    bellHit = rules(await snapshot(page)).hits > before.hits;
  }
  assert.ok(bellHit, 'normal touchscreen tap on the moving bell produces a scored hit');
  const result = await page.evaluate(async () => {
    const started = performance.now(); let lastTap = performance.now(), taps = 0, gap = Infinity, awaiting = null;
    while (performance.now() - started < 59000) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      const st = window.bellsState(), s = st.s || st, now = performance.now();
      if (st.screen === 'end') return { won: s.won, screen: st.screen, taps, minGapMs: gap, hits: s.hits, misses: s.misses, score: s.score, gameSeconds: s.t };
      if (st.screen !== 'play') throw new Error('real-time controller left play');
      if (awaiting !== null && s.hits + s.misses <= awaiting) continue;
      awaiting = null;
      const i = st.views.findIndex(v => v.ready);
      if (i < 0 || now - lastTap < 150) continue;
      const el = document.getElementById('pad' + i), r = el.getBoundingClientRect();
      const options = { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, cancelable: true };
      awaiting = s.hits + s.misses;
      el.dispatchEvent(new PointerEvent('pointerdown', { ...options, pressure: .5, buttons: 1 }));
      el.dispatchEvent(new PointerEvent('pointerup', { ...options, pressure: 0, buttons: 0 }));
      gap = Math.min(gap, now - lastTap); lastTap = now; taps++;
    }
    const st = window.bellsState(), s = st.s || st;
    return { won: false, screen: st.screen, taps, hits: s.hits, misses: s.misses, score: s.score, gameSeconds: s.t };
  });
  assert.ok(result.won, `${name}: real-time pointer controller wins within a minute: ${JSON.stringify(result)}`);
  assert.ok(result.minGapMs >= 150, 'synthetic thumb leaves at least 150ms between strikes');
  return { ...result, seconds: (performance.now() - started) / 1000, smokeTaps, bellTaps, input: 'synthetic browser touch PointerEvents after native strikes on pad and bell' };
}

// Only the explicit test build exposes advancement. Synthetic pad events exercise the actual input
// queue and finish/save UI. This is accelerated validation, not evidence of real-time playability.
async function acceleratedWin(page, level) {
  const before = performance.now();
  const result = await page.evaluate(() => {
    let taps = 0, last = -Infinity, previousSwingHarmony = false, harmoniesOffApex = 0;
    for (let n = 0; n < 72000; n++) {
      const st = window.bellsState(), s = st.s || st;
      if (s.events.some(e => e.type === 'harmony')) {
        const atApex = s.bells.every(b => {
          if (b.free) return true; // a bell with no rope is not rung and not part of a harmony
          const distance = Math.abs(b.phase - Math.round(b.phase / Math.PI) * Math.PI);
          return distance / b.omega <= s.window + 1e-10;
        });
        if (!atApex) harmoniesOffApex++;
        if (s.bells.some(b => s.t - b.lastGood >= .65)) previousSwingHarmony = true;
      }
      if (st.screen === 'end') return { won: s.won, taps, simulationSeconds: s.t, hits: s.hits, misses: s.misses, harmony: s.harmony, previousSwingHarmony, harmoniesOffApex };
      const ready = st.views.map((v, i) => ({ ...v, i })).filter(v => v.ready).sort((a, b) => a.energy - b.energy);
      if (ready.length && s.t - last >= .15) {
        const el = document.getElementById('pad' + ready[0].i), r = el.getBoundingClientRect();
        const options = { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, cancelable: true };
        el.dispatchEvent(new PointerEvent('pointerdown', { ...options, pressure: .5, buttons: 1 }));
        el.dispatchEvent(new PointerEvent('pointerup', { ...options, pressure: 0, buttons: 0 }));
        last = s.t; taps++;
      }
      window.bellsAdvance(1 / 120);
    }
    return { won: false, taps, stalled: true };
  });
  assert.ok(result.won, `accelerated level ${level} wins: ${JSON.stringify(result)}`);
  assert.equal(result.harmoniesOffApex, 0, `level ${level} harmony requires a real apex overlap`);
  if (level === 7) assert.ok(result.previousSwingHarmony, 'level 7 accepts a prior-swing strike at a three-bell overlap');
  return { level, ...result, wallSeconds: (performance.now() - before) / 1000 };
}

async function harmonyGate(page) {
  const cue = page.locator('#objective');
  assert.match(await cue.textContent(), /each bell.*swings line up/, 'level 2 explains how to achieve harmony');
  assert.ok(await cue.isVisible(), 'level 2 shows the unmet harmony goal');
  const result = await page.evaluate(async () => {
    for (let n = 0; n < 4800; n++) {
      const st = window.bellsState();
      if (st.screen !== 'play' || st.lights > st.target) break;
      if (st.views[0].ready) window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
      window.bellsAdvance(1 / 120);
    }
    // Observe the text sent to the canvas after accumulating excess lights.
    const paint = CanvasRenderingContext2D.prototype.fillText;
    const counts = [];
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (/^\d+ \/ \d+$/.test(text)) counts.push(text);
      return paint.call(this, text, ...args);
    };
    try {
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      return { st: window.bellsState(), counts };
    } finally { CanvasRenderingContext2D.prototype.fillText = paint; }
  });
  assert.equal(result.st.screen, 'play', 'lights alone cannot finish a multi-bell level');
  assert.equal(result.st.harmony, 0, 'ringing one bell cannot produce harmony');
  assert.ok(result.st.lights > result.st.target, 'one bell can earn more lights than the display target');
  assert.ok(result.counts.length && result.counts.every(text => text === `${result.st.target} / ${result.st.target}`), 'painted progress caps at its target');
  assert.ok(await cue.isVisible(), 'the unmet harmony cue stays visible with a full progress bar');
}

function validSave(saved) {
  assert.equal(saved.v, 1, 'save format version');
  assert.equal(saved.stars.length, 8, 'eight campaign star slots');
  assert.ok(saved.stars.every(n => Number.isInteger(n) && n >= 0 && n <= 3), 'valid campaign stars');
  assert.ok(Number.isFinite(saved.best) && saved.best >= 0, 'finite nonnegative endless best');
  assert.equal(typeof saved.sound, 'boolean', 'boolean sound preference');
  assert.ok(Number.isFinite(saved.tries) && saved.tries >= 0, 'valid tries');
  assert.ok(['amber', 'moon', 'rose'].includes(saved.look), 'known palette');
}

// Round two (2026-12-22): the cue as a live region, the home preview's strike, rope lengths on phones, the Vibration
// setting, and early or late on a mistimed tap.
async function roundTwo(name, context) {
  const failed = [];
  const step = async (label, fn) => {
    try { await fn(); if (onlyRound2) console.log(`ok ${label}`); }
    catch (error) { if (!onlyRound2) throw error; failed.push(label); console.log(`FAIL ${label}: ${error.message.split('\n')[0]}`); }
  };
  const save = (extra = {}) => `try { if (!localStorage.getItem('night-bells:save')) for (const [k, v] of Object.entries(${JSON.stringify({
    'night-bells:save': JSON.stringify({ v: 1, stars: Array(8).fill(3), best: 0, sound: true, tries: 3, look: 'amber' }),
    'night-bells:more': JSON.stringify({ v: 1, stars: Array(16).fill(1) }), ...extra })})) localStorage.setItem(k, v); } catch {}
    window.buzzed = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: p => { window.buzzed.push(p); return true; } });`;
  const frames = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const night = async (page, n) => {
    await page.evaluate(n => {
      if (window.bellsState().screen === 'play') document.getElementById('pause').click();
      if (window.bellsState().screen === 'paused') document.getElementById('quit').click();
      if (window.bellsState().screen === 'end') document.getElementById('toMenu').click();
      document.querySelector(`#chapters button[data-chapter='${Math.ceil(n / 8)}']`).click(); document.querySelector(`#levels button[data-level='${n}']`).click();
    }, n);
    await frames(page);
  };
  // STEP preview strike: in the small-games home preview the finger presses at the top of the bell's swing.
  await step('preview strike', async () => {
    const draw = liveOf('night-bells');
    const at = t => {
      const out = {}; let moved = null;
      const g = new Proxy({}, { set: () => true, get: (_, k) => k === 'translate' ? (x, y) => { moved = [x, y]; } : k === 'rotate' ? a => { if (moved?.[0] === 56) out.angle = a; }
        : k === 'arc' ? (x, y, r) => { if (r === 5.4) out.press = [x, y]; } : () => {} });
      draw(g, t); return out;
    };
    for (const loop of [0, 1, 2]) {
      const strike = loop * 2.8 + 1.4, first = Array.from({ length: 280 }, (_, i) => loop * 2.8 + i / 100).find(t => at(t).press);
      assert.ok(first && first <= strike && strike - first < .15, `the finger goes down just before the strike (${first} against ${strike})`);
      for (const t of [first, strike]) {
        const a = Math.abs(at(t).angle), widest = Math.max(...Array.from({ length: 71 }, (_, i) => Math.abs(at(strike - .7 + i / 100).angle)));
        assert.ok(a > .2 && a > widest * .9, `the bell is at the top of its swing when pressed (angle ${a.toFixed(3)}, widest ${widest.toFixed(3)})`);
      }
      const { angle, press } = at(strike), bell = [56 - Math.sin(angle) * 45, 20 + Math.cos(angle) * 45];
      assert.ok(Math.hypot(press[0] - bell[0], press[1] - bell[1]) < 14, 'the finger is on the bell');
      assert.ok(Math.max(...Array.from({ length: 140 }, (_, i) => Math.abs(at(strike + i / 100).angle))) > Math.abs(angle) * 1.4, 'the strike lifts the swing');
      assert.ok(Math.abs(at(strike + 1.399).angle - at(strike + 1.401).angle) < .01, 'the loop closes without a jump');
    }
  });
  // STEP cue announced: the cue is a polite live region that is in the page before it has words; a pause says nothing twice.
  await step('cue announced', async () => {
    const page = await context(save(), '?test=1');
    const cue = page.locator('#objective');
    assert.equal(await cue.getAttribute('role'), 'status'); assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('objective')).display), 'block', 'in the page while empty');
    assert.equal(await cue.isVisible(), false, 'an empty cue takes no room');
    await page.evaluate(() => { window.said = []; new MutationObserver(() => window.said.push(document.getElementById('objective').textContent)).observe(document.getElementById('objective'), { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }); });
    await night(page, 2);
    assert.deepEqual(await page.evaluate(() => window.said.filter(Boolean)), [await cue.textContent()], 'the idea is said once');
    await page.evaluate(() => { window.said.length = 0; });
    await touch(page, '#pause'); await frames(page);
    assert.equal((await snapshot(page)).cue, ''); assert.equal(await cue.evaluate(el => getComputedStyle(el).opacity), '0', 'not drawn behind the pause card');
    await touch(page, '#resume'); await frames(page);
    assert.deepEqual(await page.evaluate(() => window.said), [], 'pause and Continue do not write the line again'); assert.match((await snapshot(page)).cue, /^Two lengths/); assert.equal(await cue.evaluate(el => getComputedStyle(el).opacity), '1');
    await touch(page, '#pause'); await touch(page, '#quit'); assert.equal(await cue.textContent(), '', 'the menu clears it');
    await page.context().close();
  });
  // STEP rope lengths: on phones a longer rope is drawn longer, inside its own column; night 18 shortens one rope only.
  await step('rope lengths', async () => {
    const page = await context(save(), '?test=1&seed=7'), seen = [];
    // The drawn length, from what the page already reports: the lowest point of a swing, less the bell's own size and the pivot.
    const drawn = async () => { const st = await snapshot(page), n = st.bells.length, column = Math.min(st.W - 34, 480) / n / 2;
      return st.positions.map((p, i) => { const b = st.bells[i], size = (n === 2 ? 44 : 36) * (b.heavy < 1 ? 1.25 : 1), len = p.lowest - size * .65 - (st.gallery.y - st.H * .29 + 15); return { rope: b.length, len, edge: Math.sin(Math.min(Math.PI / 2, st.amp)) * len + size * .5 - column }; }); };
    const wrong = [];
    for (const [width, height] of [[320, 568], [360, 740], [390, 844], [844, 390], [1024, 900]]) {
      await rotate(page, { width, height });
      for (const n of [2, 5, 11, 19, 22]) {
        await night(page, n);
        const ropes = (await drawn()).sort((a, b) => b.rope - a.rope), gap = ropes[0].len - ropes.at(-1).len;
        seen.push(`${width}x${height} n${n} ${ropes.map(r => r.len.toFixed(1)).join('/')}`);
        if (!ropes.every((r, i) => !i || r.len < ropes[i - 1].len - 2) || gap < 17) wrong.push(seen.at(-1));
        if (!ropes.every(r => r.edge <= .01 && r.len >= 20)) wrong.push(`${seen.at(-1)} leaves its column`);
        if (width === 1024 && n !== 22) assert.ok(Math.abs(ropes[0].len - (n === 2 || n === 11 ? 130 : 96)) < .01, `a wide screen draws the ropes as before (night 22's heavy bell meets its column even there) (${seen.at(-1)})`);
      }
      await night(page, 18);
      const before = await drawn();
      await page.evaluate(() => { let last = -9; while (window.bellsState().t < 12.2 && window.bellsState().screen === 'play') { const st = window.bellsState(), i = st.views.findIndex(v => v.ready && v.energy < .7); if (i >= 0 && st.t - last > .15) { dispatchEvent(new KeyboardEvent('keydown', { key: String(i + 1) })); last = st.t; } window.bellsAdvance(1 / 120); } });
      await frames(page);
      const st = await snapshot(page), after = await drawn(); assert.ok(st.screen === 'play' && st.shorten.done, 'night 18 is on and its rope was taken in');
      seen.push(`${width}x${height} n18 ${before.map(r => r.len.toFixed(1)).join('/')} then ${after.map(r => r.len.toFixed(1)).join('/')}`);
      if (Math.abs(after[0].len - before[0].len) > .01 || Math.abs(after[1].len - before[1].len) > .01 || before[2].len - after[2].len < 15) wrong.push(seen.at(-1));
      await shot(page, `${name}-26-rope-${width}`);
    }
    if (onlyRound2) console.log(seen.join('\n'));
    assert.deepEqual(wrong, [], 'every rope is drawn in the order of its length');
    await page.context().close();
  });
  // STEP vibration: follows Sound by default, exactly as before; On and Off are the player's own word.
  await step('vibration', async () => {
    const page = await context(save(), '?test=1'), label = () => page.locator('#buzz').textContent();
    // Rings bell 1 once and mistimes it once; what the phone was asked to do.
    const felt = () => page.evaluate(() => { window.buzzed.length = 0; let hit = false; const press = () => { dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); window.bellsAdvance(1 / 120); };
      for (let k = 0; k < 2400 && !hit; k++) { if (window.bellsState().views[0].ready) { press(); hit = true; } else window.bellsAdvance(1 / 120); }
      window.bellsAdvance(.2); press(); return window.buzzed.length; });
    await night(page, 2);
    let st = await snapshot(page); assert.equal(st.setting.buzz, 'follow'); assert.equal(st.started.buzz, 'follow', 'the run record carries it');
    assert.equal(await page.evaluate(() => localStorage.getItem('night-bells:set:buzz')), null, 'nothing is stored until the player chooses');
    assert.equal(await felt(), 2, 'default, sound on: a ring and a mistimed tap are felt');
    await touch(page, '#pause'); assert.equal(await label(), 'Vibration: with sound'); await geometry(page, 'pause card with vibration'); await shot(page, `${name}-27-pause-vibration`);
    await touch(page, '#sound2'); await touch(page, '#resume'); assert.equal(await felt(), 0, 'default, sound off: nothing, as before');
    await touch(page, '#pause'); await page.evaluate(() => { window.buzzed.length = 0; }); await touch(page, '#buzz');
    assert.equal(await label(), 'Vibration: on'); assert.deepEqual(await page.evaluate(() => window.buzzed), [20], 'On answers in the hand');
    assert.equal(await page.evaluate(() => localStorage.getItem('night-bells:set:buzz')), 'on');
    await touch(page, '#resume'); assert.equal(await felt(), 2, 'On, sound off: felt');
    await touch(page, '#pause'); await touch(page, '#buzz'); await touch(page, '#sound2'); assert.equal(await label(), 'Vibration: off');
    await touch(page, '#resume'); assert.equal(await felt(), 0, 'Off, sound on: nothing');
    const other = v => page.evaluate(v => { localStorage.setItem('night-bells:set:buzz', v); dispatchEvent(new StorageEvent('storage', { key: 'night-bells:set:buzz', newValue: v })); return document.getElementById('buzz').textContent; }, v);
    assert.equal(await other('on'), 'Vibration: on', 'the button follows another tab'); assert.equal(await other('normal'), 'Vibration: with sound', 'an unknown value is the default');
    // Storage that can be read but not written (a full disk): the choice holds for this page, through a new run and a
    // return to the page, and another tab's real change still comes through. The other two settings keep the same rule.
    await other('on');
    await page.evaluate(() => { window.realSet = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.startsWith('night-bells:set:')) throw new DOMException('full', 'QuotaExceededError'); return window.realSet.call(this, k, v); }; });
    await touch(page, '#pause'); await touch(page, '#buzz'); await touch(page, '#tick'); await touch(page, '#quit'); await touch(page, '#bells');
    const kept = async label => { const now = await snapshot(page); assert.deepEqual(now.setting, { bells: 'slow', tick: 'on', buzz: 'off' }, label); return now; };
    assert.equal(await page.evaluate(() => localStorage.getItem('night-bells:set:buzz')), 'on', 'the write failed');
    await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); dispatchEvent(new Event('pageshow')); }); await kept('unsaved choices hold when the page comes back');
    await night(page, 2); st = await kept('and through a new run');
    assert.deepEqual([st.started.bells, st.started.tick, st.started.buzz], ['slow', 'on', 'off'], 'the run record says what the run used');
    assert.equal(await felt(), 0, 'Off holds though it could not be saved');
    await page.evaluate(() => { Storage.prototype.setItem = window.realSet; });
    assert.equal(await other('follow'), 'Vibration: with sound', 'another tab still changes it');
    await page.evaluate(() => localStorage.removeItem('night-bells:set:buzz'));
    // Reduced motion: the default stays silent, as before; On is still the player's word.
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await menu(page); await night(page, 2); assert.equal(await felt(), 0, 'default under reduced motion: nothing, as before');
    await other('on'); assert.equal(await felt(), 2, 'On under reduced motion: felt');
    await page.context().close();
    for (const [lang, on] of [['en', 'Vibration: with sound'], ['tr', 'Titreşim: sese bağlı']]) {
      const small = await context(save(), `?test=1&lang=${lang}`); await small.setViewportSize({ width: 320, height: 568 }); await delay(200);
      await night(small, 2); await touch(small, '#pause'); assert.equal(await small.locator('#buzz').textContent(), on);
      await geometry(small, `320x568 ${lang} pause card`);
      assert.ok(await small.evaluate(() => [...document.querySelectorAll('#paused button')].every(b => b.scrollWidth <= b.clientWidth) && document.getElementById('paused').scrollHeight <= innerHeight), `320x568 ${lang}: the pause card fits and no label is cut`);
      await shot(small, `${name}-28-pause-320-${lang}`); await small.context().close();
    }
  });
  // STEP timing strip: the result card shows which way a night's mistimed taps leaned, and only when there is a lean to show.
  await step('timing strip', async () => {
    // Plays a night out: taps `misses` times on the `where` side of the glow and rings nothing, so the night is lost.
    const lose = (page, where, misses) => page.evaluate(([where, misses]) => {
      let st = window.bellsState(), n = 0;
      for (let k = 0; k < 24000 && st.screen === 'play'; k++) {
        const b = st.bells[0], d = b.phase / Math.PI - Math.round(b.phase / Math.PI), top = Math.round(b.phase / Math.PI);
        const w = typeof where === 'number' ? where : n % 2 ? 1 : -1;
        if (n < misses && st.t >= st.nextTap && b.lastApex !== top && d * w >= .3 && d * w <= .38) { dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); n++; }
        st = window.bellsAdvance(1 / 120);
      }
      return { screen: st.screen, won: st.won, taps: st.taps, misses: st.misses };
    }, [where, misses]);
    const card = page => page.evaluate(() => { const c = document.querySelector('#end .card').getBoundingClientRect(), e = document.getElementById('end'); return { shown: !!document.getElementById('endTiming').offsetHeight, text: document.getElementById('timingText').textContent, dots: document.querySelectorAll('#timingStrip circle[r="4"]').length,
      left: [...document.querySelectorAll('#timingStrip circle[r="4"]')].filter(d => +d.getAttribute('cx') < 100).length, top: c.top, bottom: c.bottom, h: innerHeight, wide: document.querySelector('#end .card').scrollWidth - document.querySelector('#end .card').clientWidth, scroll: e.scrollHeight - e.clientHeight }; });
    const page = await context(save(), '?test=1&seed=7');
    await night(page, 2); let got = await lose(page, -1, 5); assert.equal(got.screen, 'end'); assert.ok(!got.won);
    assert.equal(got.taps.filter(p => p.miss && p.x < -1).length, 5, 'five early taps, all outside the glow');
    let c = await card(page); assert.deepEqual([c.shown, c.dots, c.left, c.text], [true, 5, 5, 'Off the beat: 5 early, 0 late. Wait for the glow.']); await delay(300); await shot(page, `${name}-31-timing-early`);
    await night(page, 2); await lose(page, 1, 4); c = await card(page); assert.deepEqual([c.shown, c.dots, c.left, c.text], [true, 4, 0, 'Off the beat: 0 early, 4 late. Tap a little sooner.']);
    await night(page, 2); await lose(page, 'both', 4); assert.equal((await card(page)).text, 'Off the beat: 2 early, 2 late.');
    await night(page, 2); await lose(page, -1, 2); assert.equal((await card(page)).shown, false, 'two mistimed taps say nothing, and the last night\'s strip is gone');
    await page.context().close();
    const tr = await context(save(), '?test=1&seed=7&lang=tr&day=2026-12-26');
    for (const [width, height] of [[320, 568], [360, 740], [844, 390]]) {
      await rotate(tr, { width, height }); await night(tr, 5); await lose(tr, 1, 5); c = await card(tr); await delay(300); await shot(tr, `${name}-32-timing-tr-${width}`);
      assert.ok(c.shown && c.wide <= 0 && (width === 844 || (c.scroll <= 0 && c.top >= 0 && c.bottom <= c.h)), `${width}x${height}: the card holds the strip (${JSON.stringify(c)})`);
    }
    // Wins with misses: a daily (its card says it with the stars, so no strip) and slow practice (the tallest card with a strip). The offsets are worked
    // out again here from the bells, so a wrong scale fails; hits lie in the glow and misses outside it.
    const missed = page => page.evaluate(() => {
      const out = []; let st = window.bellsState();
      for (let k = 0; k < 9600 && out.length < 3; k++) {
        const i = st.views.findIndex((v, i) => { const b = st.bells[i], top = Math.round(b.phase / Math.PI), d = b.phase / Math.PI - top; return !v.free && !(st.order) && b.side === undefined && b.lastApex !== top && d >= -.36 && d <= -.3; });
        if (i >= 0 && st.t >= st.nextTap) { const b = st.bells[i], v = st.views[i]; out.push((b.phase / Math.PI - Math.round(b.phase / Math.PI)) * v.period / 2 / v.window); dispatchEvent(new KeyboardEvent('keydown', { key: String(i + 1) })); }
        else { const r = st.views.findIndex(v => v.ready && v.energy < .8); if (r >= 0 && st.t >= st.nextTap) dispatchEvent(new KeyboardEvent('keydown', { key: String(r + 1) })); }
        st = window.bellsAdvance(1 / 120);
      }
      return out;
    });
    for (const [kind, slow] of [['daily', false], ['slow', true]]) for (const [width, height] of [[320, 568], [844, 390]]) {
      await rotate(tr, { width: 390, height: 844 });
      await tr.evaluate(() => { if (window.bellsState().screen === 'end') document.getElementById('toMenu').click(); });
      // The kit adds its name line 60 ms after the menu opens, if it fits, and the buttons move 29 px. A tap before that lands on Sound.
      await tr.evaluate(() => new Promise(done => { let was, since; const look = now => { const y = document.getElementById('daily').getBoundingClientRect().y; if (y !== was) { was = y; since = now; } if (now - since >= 200) done(); else requestAnimationFrame(look); }; requestAnimationFrame(look); }));
      if ((await snapshot(tr)).setting.bells !== (slow ? 'slow' : 'normal')) await touch(tr, '#bells');
      if (slow) await night(tr, 5); else await touch(tr, '#daily');
      await waitFor(tr, () => window.bellsState().screen === 'play', `${kind} ${width}x${height}: the peal starts`);
      const own = await missed(tr); assert.equal(own.length, 3, `${kind}: three early taps`);
      await acceleratedWin(tr, `timing ${kind}`); const won = await snapshot(tr), miss = won.taps.filter(p => p.miss), hit = won.taps.filter(p => !p.miss);
      assert.ok(miss.length >= 3 && own.every((x, i) => Math.abs(x - miss[i].x) < 1e-6), `${kind}: the offsets are the ones measured here (${own} / ${miss.map(p => p.x)})`);
      assert.equal(hit.length, won.hits, `${kind}: every ring is on the strip`); assert.ok(hit.every(p => Math.abs(p.x) <= 1 + 1e-9) && miss.every(p => Math.abs(p.x) > 1), `${kind}: rings lie in the glow, misses outside`);
      await rotate(tr, { width, height }); await delay(300); await shot(tr, `${name}-33-timing-${kind}-${width}`);
      const seen = await tr.evaluate(() => { const r = document.getElementById('next').getBoundingClientRect(), c = document.querySelector('#end .card').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight, card: c.top, text: !!document.getElementById('timingText').offsetHeight, strip: !!document.getElementById('timingStrip').getBoundingClientRect().height }; });
      assert.ok(seen.card >= 0 && seen.top >= 0 && seen.bottom <= seen.h && seen.text === slow && seen.strip === (slow && width !== 844), `${kind} ${width}x${height}: the main button is in view under the strip (${JSON.stringify(seen)})`);
    }
    await tr.context().close();
  });
  // STEP early or late: a mistimed tap says which side of the top it fell on, only when the timing was the fault.
  await step('early or late', async () => {
    // Taps bell i at the first moment its distance from the nearest top, in half swings, is within [from, to] and `also` holds.
    const tapAt = (page, i, from, to, also = 'true') => page.evaluate(([i, from, to, also]) => {
      const ok = new Function('b', 'top', 'st', `return ${also}`);
      for (let k = 0; k < 4800; k++) {
        const st = window.bellsState(), b = st.bells[i], top = Math.round(b.phase / Math.PI), d = b.phase / Math.PI - top;
        if (d >= from && d <= to && st.t >= st.nextTap && ok(b, top, st)) { dispatchEvent(new KeyboardEvent('keydown', { key: String(i + 1) })); const after = window.bellsAdvance(1 / 120); return { word: after.words.find(w => w.bell === i)?.text, missed: after.misses - st.misses, lost: st.lights - after.lights }; }
        window.bellsAdvance(1 / 120);
      }
      return null;
    }, [i, from, to, also]);
    const page = await context(save(), '?test=1&seed=7');
    await night(page, 1);
    assert.deepEqual(await tapAt(page, 0, -.39, -.3), { word: 'Early', missed: 1, lost: 0 }, 'before the top: early');
    assert.deepEqual(await tapAt(page, 0, .3, .39), { word: 'Late', missed: 1, lost: 0 }, 'after the top: late');
    assert.equal((await tapAt(page, 0, .42, .49)).word, 'Mistimed', 'near the middle of the swing: neither');
    for (let n = 0; n < 4; n++) assert.equal((await tapAt(page, 0, -.05, .05, 'b.lastApex !== top')).missed, 0);
    assert.deepEqual(await tapAt(page, 0, .3, .39, 'b.lastApex === top'), { word: 'Mistimed, light lost', missed: 1, lost: 1 }, 'a second strike on a rung top: neither');
    assert.deepEqual(await tapAt(page, 0, -.39, -.3), { word: 'Early, light lost', missed: 1, lost: 1 });
    assert.deepEqual(await tapAt(page, 0, .3, .39, 'b.lastApex !== top'), { word: 'Late, light lost', missed: 1, lost: 1 });
    await shot(page, `${name}-29-late`);
    await night(page, 13); assert.equal((await tapAt(page, 1, -.39, -.3)).word, 'Mistimed', 'another bell\'s turn: neither');
    await night(page, 10); assert.equal((await tapAt(page, 1, .33, .39, '((top % 2) + 2) % 2 !== b.side')).word, 'Mistimed', 'the side it may not ring on: neither');
    assert.equal((await tapAt(page, 1, .33, .39, '((top % 2) + 2) % 2 === b.side')).word, 'Late');
    // A bell with a wide window (a short rope, or late in Endless) still says which side a near miss fell on.
    await night(page, 11); assert.match((await tapAt(page, 1, .402, .414)).word, /^Late/, 'night 11, the short bell');
    await touch(page, '#pause'); await touch(page, '#quit'); await touch(page, '#endless');
    const late = await page.evaluate(() => { let st = window.bellsState(); while (st.t < 128 && st.screen === 'play') { const i = st.views.map((v, i) => i).filter(i => st.views[i].ready).sort((a, b) => st.views[a].energy - st.views[b].energy)[0]; if (i !== undefined) dispatchEvent(new KeyboardEvent('keydown', { key: String(i + 1) })); st = window.bellsAdvance(1 / 120); } return { t: st.t, screen: st.screen, edge: 2 * st.views[0].window / st.views[0].period }; });
    assert.ok(late.screen === 'play' && late.t >= 128 && late.edge > .385, `Endless is on at 128 s with its widest window (${JSON.stringify(late)})`);
    const justOut = 'b.lastApex !== top && Math.abs(Math.abs(b.phase / Math.PI - top) - 2 * st.views[0].window / st.views[0].period - .03) < .012';
    assert.match((await tapAt(page, 0, .4, .5, justOut)).word, /^Late/, 'late in Endless, just after the glow');
    assert.match((await tapAt(page, 0, -.5, -.4, justOut)).word, /^Early/, 'late in Endless, just before the glow');
    assert.match((await tapAt(page, 0, .47, .5)).word, /^Mistimed/, 'late in Endless, near the middle of the swing: neither');
    await page.context().close();
    // Turkish, three bells, 320 wide: the longest new words are drawn whole and apart.
    const tr = await context(save(), '?test=1&seed=7&lang=tr'); await tr.setViewportSize({ width: 320, height: 568 }); await delay(200); await night(tr, 5);
    for (const i of [0, 1, 2]) await tapAt(tr, i, -.05, .05, 'b.lastApex !== top');
    const words = [(await tapAt(tr, 0, -.39, -.3)).word, (await tapAt(tr, 2, -.39, -.3)).word];
    assert.deepEqual(words, ['Erken, ışık söndü', 'Erken, ışık söndü']);
    const boxes = await tr.evaluate(async () => { const paint = CanvasRenderingContext2D.prototype.fillText, seen = []; CanvasRenderingContext2D.prototype.fillText = function (text, x, y) { if (/^(Erken|Geç)/.test(text)) seen.push([x - this.measureText(text).width / 2, x + this.measureText(text).width / 2]); return paint.call(this, text, x, y); };
      try { await new Promise(done => requestAnimationFrame(done)); return seen; } finally { CanvasRenderingContext2D.prototype.fillText = paint; } });
    assert.ok(boxes.length && boxes.every(([a, b]) => a >= 0 && b <= 320), `the words stay on the screen (${JSON.stringify(boxes)})`);
    await shot(tr, `${name}-30-tr-320-early`);
    // The words stay clear of the cue line for their whole life, on the narrowest phones and sideways.
    for (const [width, height] of [[320, 568], [360, 740], [390, 844], [844, 390]]) for (const n of [2, 5]) {
      await rotate(tr, { width, height }); await night(tr, n);
      const clear = await tr.evaluate(async count => {
        const line = document.getElementById('objective').getBoundingClientRect().bottom, paint = CanvasRenderingContext2D.prototype.fillText, ys = []; let over = -99;
        CanvasRenderingContext2D.prototype.fillText = function (text, x, y) { if (/^(Erken|Geç|Zamansız)/.test(text)) { ys.push(y);
          // How far the word's box reaches into a bell's body, up and down, where the two share a column.
          const half = this.measureText(text).width / 2, st = window.bellsState(), size = st.bells.length === 2 ? 44 : 36;
          for (const p of st.positions) if (Math.abs(p.x - x) < half + size * .48) over = Math.max(over, Math.min(y + 3 - (p.y - size * .56), p.y + size * .56 - (y - 11))); }
          return paint.call(this, text, x, y); };
        try { for (let i = 0; i < count; i++) { window.bellsAdvance(.2); dispatchEvent(new KeyboardEvent('keydown', { key: String(i + 1) })); window.bellsAdvance(1 / 120); }
          while (window.bellsState().words.length) await new Promise(done => requestAnimationFrame(done)); } finally { CanvasRenderingContext2D.prototype.fillText = paint; }
        return { line, over, first: Math.min(...ys) - 11, last: Math.max(...ys), n: ys.length, cue: window.bellsState().cue, floor: window.bellsState().gallery.y };
      }, n === 2 ? 2 : 3);
      assert.ok(clear.cue && clear.n && clear.first >= clear.line && clear.last <= clear.floor, `${width}x${height} night ${n}: words clear of the cue and the gallery (${JSON.stringify(clear)})`);
      if (width < 480) assert.ok(clear.over <= 0, `${width}x${height} night ${n}: words are not drawn over a bell (${JSON.stringify(clear)})`);
    }
    // Turning the phone while a cue is up: the game keeps to where the line ends now.
    await rotate(tr, { width: 844, height: 390 }); await night(tr, 5);
    const ends = () => tr.evaluate(() => ({ line: document.getElementById('objective').getBoundingClientRect().bottom, kept: window.bellsState().cueBottom, cue: window.bellsState().cue }));
    const sideways = await ends(); await rotate(tr, { width: 320, height: 568 }); const upright = await ends();
    assert.ok(sideways.cue && sideways.cue === upright.cue && upright.line > sideways.line + 10, `the line wraps further upright (${JSON.stringify([sideways, upright])})`);
    assert.equal(sideways.kept, sideways.line); assert.equal(upright.kept, upright.line, 'the cue is measured again when the phone turns');
    // Nor does the cue line hang over the rings that mark the tops, where the shorter ropes now lift them. Short phones are
    // the hard case: the roof stands at its lowest there. A limit above 0 is what the game had before the ropes changed.
    const overRings = page => page.evaluate(() => { const q = document.getElementById('objective').getBoundingClientRect(), st = window.bellsState(); return st.cue ? Math.max(...st.markers.filter(m => m.x - m.r < q.right).map(m => q.bottom - (m.y - m.r))) : NaN; });
    for (const [width, height, high] of [[320, 568, 7], [341, 568, 4.9], [360, 640, 3], [375, 667, 1], [390, 664, 0]]) {
      await rotate(tr, { width, height });
      for (const n of [5, 11, 16, 20]) { await night(tr, n); const over = await overRings(tr); assert.ok(over <= (n === 16 ? high : 0), `${width}x${height} night ${n}: the cue is off the top rings (${over})`); }
    }
    for (const [day, idea, sizes] of [['2026-12-28', 'triad', [[320, 568, 3.7], [360, 640, 0], [375, 667, 0]]], ['2026-12-24', 'gust', [[320, 568, 3.7], [360, 640, 0]]]]) {
      const peal = await context(save(), `?test=1&day=${day}`);
      for (const [width, height, most] of sizes) {
        await rotate(peal, { width, height }); await touch(peal, '#daily'); await frames(peal); assert.equal((await snapshot(peal)).idea, idea);
        const over = await overRings(peal); assert.ok(over <= most, `${width}x${height} ${idea} daily: the cue is off the top rings (${over})`);
        await touch(peal, '#pause'); await touch(peal, '#quit');
      }
      await peal.context().close();
    }
    await tr.context().close();
  });
  assert.deepEqual(failed, [], 'round two steps');
  console.log(`${name}: ROUND TWO preview strike, cue announced, rope lengths, vibration, early or late`);
}

async function run(name) {
  assert.ok(phones[name], `unknown browser ${name}`);
  const [type, device] = phones[name];
  const browser = await type.launch();
  const errors = [], requests = [], contexts = [];
  const context = async (init, route = '') => {
    const ctx = await browser.newContext({ ...device }); contexts.push(ctx);
    await ctx.route('**/*', async r => {
      const req = r.request(), url = new URL(req.url());
      requests.push({ url: req.url(), method: req.method() });
      if (url.origin !== base) { errors.push(`outbound request: ${req.method()} ${req.url()}`); await r.abort(); }
      else await r.continue();
    });
    ctx.lab = await answerLab(ctx, base); // registered after the catch-all, so it takes lab requests first; no check reaches the real endpoint
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
    page.on('requestfailed', req => errors.push(`requestfailed: ${req.url()} ${req.failure()?.errorText}`));
    page.on('response', res => { if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`); });
    await page.goto(`${base}/small/night-bells/${route}`);
    await menu(page);
    return page;
  };
  try {
    if (onlyRound2) { await roundTwo(name, context); assert.deepEqual(errors, [], 'no page, console, HTTP, or request errors'); console.log(`${name}: PART round2 only: PASS`); return; }
    const page = await context(null, '?look=amber&test=1');
    const notes = await page.request.get(`${base}/notes/button.js`);
    assert.equal(await notes.text(), notesSource, 'server uses the actual shared notes button');
    assert.equal(await page.locator('#levels button').count(), 8, 'eight campaign levels');
    assert.equal(await page.locator('#levels button:not([disabled])').count(), 1, 'fresh campaign unlocks level 1 only');
    let minTouch = await geometry(page, 'menu');
    assert.ok((await snapshot(page)).minTouchPx >= 48, 'reported minimum touch target is at least 48px');
    assert.equal((await snapshot(page)).saved.look, 'amber', 'query selects amber');
    for (const look of ['amber', 'moon', 'rose']) {
      await touch(page, `#looks button[data-look='${look}']`);
      assert.equal((await snapshot(page)).saved.look, look, `palette control selects ${look}`);
      await geometry(page, `${look} menu`);
      await shot(page, `${name}-1-menu-${look}`);
    }
    await touch(page, "#looks button[data-look='amber']");

    const portrait = device.viewport, landscape = { width: portrait.height, height: portrait.width };
    await rotate(page, landscape);
    minTouch = Math.min(minTouch, await geometry(page, 'landscape menu'));
    const card = await page.locator('#menu .card').boundingBox();
    assert.ok((await snapshot(page)).gallery.right < card.x, 'landscape menu art clears the controls');
    await shot(page, `${name}-0-landscape-menu`);
    await touch(page, '#endless');
    await delay(1800);
    assert.equal(await page.locator('.kit-hint.on').count(), 0, 'endless never shows the first campaign hint');
    await page.touchscreen.tap(landscape.width / 2, (await snapshot(page)).pads[1].y);
    await touch(page, '#pause'); await touch(page, '#quit');
    await touch(page, '#play');
    await waitFor(page, () => document.querySelector('.kit-hint.on'), 'first campaign hint after trying endless');
    let st = await snapshot(page);
    assert.ok(st.H - st.hintBottom >= 5, 'landscape teaching hand fits with its finger lifted');
    assert.ok(st.gallery.ringerX - 14 >= st.gallery.left, 'landscape ringer stays on the gallery');
    assert.ok(st.positions.every(p => p.lowest <= st.gallery.y), 'landscape bells clear the gallery at the bottom of their swing');
    minTouch = Math.min(minTouch, await geometry(page, 'landscape play'));
    const p = st.pads[0];
    await page.touchscreen.tap(p.x + 130, p.y - 165);
    await page.waitForFunction(t => window.bellsState().t > t + .15, st.t);
    st = await snapshot(page);
    assert.equal(st.hits + st.misses, 0, 'open space beside a moving bell does not count as an attempt');
    assert.equal(await page.locator('.kit-hint.on').count(), 1, 'open-space tap does not dismiss first-time help');
    await shot(page, `${name}-0-landscape-hint`);
    await rotate(page, portrait);
    await page.reload(); await menu(page);
    assert.equal(await page.locator('#levels button:not([disabled])').count(), 1, 'mid-level reload preserves the unlock boundary');

    const firstStarted = performance.now();
    await touch(page, '#play');
    st = await snapshot(page);
    assert.equal(st.screen, 'play', 'Play starts play'); assert.equal(rules(st).level, 1, 'Play starts level 1');
    assert.equal(rules(st).endless, false, 'Play starts campaign');
    assert.equal(st.views.length, 1, 'first level has one bell');
    minTouch = Math.min(minTouch, await geometry(page, 'play'));
    await delay(3300);
    st = await snapshot(page);
    assert.equal(rules(st).hits, 0, 'idle play generates no hits');
    assert.equal(rules(st).misses, 0, 'idle play generates no misses');
    assert.equal(await page.locator('.kit-hint.on').count(), 1, 'first-time hint returns after reloading before the first attempt');
    await shot(page, `${name}-2-idle-hint`);
    const realtime = await realThumb(page, name);
    realtime.totalSeconds = (performance.now() - firstStarted) / 1000;
    assert.ok(realtime.totalSeconds < 60, `first campaign level completes within a minute including idle help (${realtime.totalSeconds.toFixed(2)}s)`);
    await shot(page, `${name}-3-victory`);
    st = await snapshot(page); validSave(st.saved);
    assert.ok(st.saved.stars[0] >= 1, 'first victory saves campaign stars');
    assert.equal(await page.locator('.kit-hint.on').count(), 0, 'real input dismisses hint');
    await geometry(page, 'victory');
    console.log(`${name}: REAL-TIME POINTER level 1 ${JSON.stringify(realtime)}; minimum control ${minTouch.toFixed(1)}px`);

    await touch(page, '#next');
    st = await snapshot(page); assert.equal(rules(st).level, 2, 'Next opens level 2');
    await touch(page, '#pause'); st = await snapshot(page); assert.equal(st.screen, 'paused', 'Pause opens card');
    const pausedRules = rules(st);
    await delay(350);
    const frozen = rules(await snapshot(page));
    assert.equal(frozen.t, pausedRules.t, 'paused simulation time freezes');
    assert.deepEqual(frozen.bells, pausedRules.bells, 'paused bell state freezes');
    await geometry(page, 'pause');
    await touch(page, '#resume'); await delay(180);
    assert.ok(rules(await snapshot(page)).t > pausedRules.t, 'Resume advances time');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    assert.equal((await snapshot(page)).screen, 'paused', 'window blur pauses');
    await touch(page, '#quit'); await menu(page);
    assert.equal(await page.locator('#levels button:not([disabled])').count(), 2, 'victory unlocks level 2 only');
    const save1 = (await snapshot(page)).saved;
    await page.reload(); await menu(page);
    assert.deepEqual((await snapshot(page)).saved, save1, 'campaign save survives menu and reload');

    // Returned snapshots are copies. Consumers cannot alter the running rules or save.
    await page.evaluate(() => { const st = window.bellsState(); st.saved.stars[7] = 3; if (st.s) st.s.hits = 99999; else st.hits = 99999; });
    assert.equal((await snapshot(page)).saved.stars[7], 0, 'snapshot cannot unlock campaign levels');
    assert.notEqual(rules(await snapshot(page)).hits, 99999, 'snapshot cannot alter rules');
    await touch(page, '#sound1'); const sound = (await snapshot(page)).saved.sound;
    assert.notEqual(sound, save1.sound, 'menu sound button changes preference');
    await touch(page, "#chapters button[data-chapter='1']"); await touch(page, "#levels button[data-level='2']");
    await touch(page, '#pause'); await touch(page, '#sound2');
    assert.equal((await snapshot(page)).saved.sound, save1.sound, 'pause sound button shares preference');
    await touch(page, '#resume');

    const accelerated = [];
    for (let level = 2; level <= 8; level++) {
      assert.equal(rules(await snapshot(page)).level, level, 'campaign advances sequentially');
      if (level === 2) await harmonyGate(page);
      accelerated.push(await acceleratedWin(page, level));
      assert.equal(await page.locator('#objective').isVisible(), false, 'harmony cue hides on the result card');
      validSave((await snapshot(page)).saved);
      assert.ok((await snapshot(page)).saved.stars[level - 1] > 0, `level ${level} stars saved`);
      await touch(page, '#next');
    }
    // Nights 9-24 (new): each one is won by the same accelerated controller; their stars live in a new key.
    assert.equal(rules(await snapshot(page)).level, 9, 'night 8 leads on to night 9');
    for (let level = 9; level <= 24; level++) {
      assert.equal(rules(await snapshot(page)).level, level, 'campaign advances sequentially');
      assert.ok((await snapshot(page)).cue.length > 0, `night ${level} explains its idea`);
      accelerated.push(await acceleratedWin(page, level));
      const after = await snapshot(page);
      validSave(after.saved);
      assert.ok(after.more.stars[level - 9] > 0, `night ${level} stars saved in the new key`);
      if (level === 9) await shot(page, `${name}-3b-night-9-won`);
      if (level < 24) await touch(page, '#next');
    }
    console.log(`${name}: ACCELERATED test-only campaign ${JSON.stringify(accelerated)}`);
    assert.match(await page.locator('#next').textContent(), /Endless/, 'final primary action offers endless');
    await touch(page, '#next'); assert.ok(rules(await snapshot(page)).endless, 'final primary action starts endless');
    await touch(page, '#pause'); await touch(page, '#quit'); await menu(page);
    assert.equal(await page.locator('#levels button:not([disabled])').count(), 8, 'all eight nights of the last chapter unlocked');
    assert.equal(await page.locator('#chapters button:not([disabled])').count(), 3, 'all three chapters open');
    await touch(page, '#chapters button[data-chapter="1"]');
    assert.equal(await page.locator('#levels button:not([disabled])').count(), 8, 'all eight levels unlocked');

    // Screenshot actual play under each palette. The palette changes the drawing, not campaign rules.
    for (const look of ['amber', 'moon', 'rose']) {
      await touch(page, `#looks button[data-look='${look}']`);
      assert.equal((await snapshot(page)).saved.look, look, `palette choice saves ${look}`);
      await touch(page, '#play'); await delay(300); await shot(page, `${name}-4-playing-${look}`);
      await geometry(page, `${look} play`); await touch(page, '#pause'); await touch(page, '#quit');
    }

    const campaign = (await snapshot(page)).saved.stars;
    await touch(page, '#endless'); st = await snapshot(page);
    assert.ok(rules(st).endless, 'Endless starts endless rules');
    await page.evaluate(() => {
      let last = -Infinity;
      for (let n = 0; n < 12000; n++) {
        const st = window.bellsState(), s = st.s || st;
        if (s.hits >= 6 || st.screen !== 'play') return;
        const i = st.views.findIndex(v => v.ready);
        if (i >= 0 && s.t - last >= .15) {
          const el = document.getElementById('pad' + i), r = el.getBoundingClientRect();
          const options = { pointerId: 10, pointerType: 'touch', isPrimary: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, cancelable: true };
          el.dispatchEvent(new PointerEvent('pointerdown', { ...options, pressure: .5, buttons: 1 }));
          el.dispatchEvent(new PointerEvent('pointerup', { ...options, pressure: 0, buttons: 0 }));
          last = s.t;
        }
        window.bellsAdvance(1 / 120);
      }
    });
    assert.ok(rules(await snapshot(page)).hits >= 6, 'accelerated endless has six scored pad events before idle loss');
    await page.evaluate(() => { for (let n = 0; n < 24000 && window.bellsState().screen === 'play'; n++) window.bellsAdvance(1 / 120); });
    st = await snapshot(page); assert.equal(st.screen, 'end', 'idle endless run eventually ends');
    assert.equal(rules(st).won, false, 'idle endless ends without campaign victory');
    assert.equal(st.saved.best, rules(st).score, 'first completed endless run saves its exact score');
    assert.ok(st.saved.best > 0, 'endless best is positive');
    assert.deepEqual(st.saved.stars, campaign, 'endless preserves campaign stars');
    assert.match(await page.locator('#next').textContent(), /Try again/, 'endless primary action offers a retry');
    await shot(page, `${name}-5-endless-result`);
    const best = st.saved.best;
    assert.equal(await page.locator('#retry').isVisible(), false, 'a lost run has one retry button, the primary one');
    await touch(page, '#next'); assert.ok(rules(await snapshot(page)).endless, 'Retry retains endless mode');
    assert.equal(rules(await snapshot(page)).score, 0, 'Retry resets score');
    await page.evaluate(() => { for (let n = 0; n < 24000 && window.bellsState().screen === 'play'; n++) window.bellsAdvance(1 / 120); });
    st = await snapshot(page);
    assert.equal(st.screen, 'end', 'second idle endless run completes');
    assert.ok(rules(st).score < best, 'second endless result is below the saved best');
    assert.equal(st.saved.best, best, 'a completed lower score cannot overwrite the endless best');
    await page.reload(); await menu(page); assert.equal((await snapshot(page)).saved.best, best, 'endless best survives reload');

    const stored = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
    const saveKey = Object.keys(stored).find(key => { try { const s = JSON.parse(stored[key]); return s?.v === 1 && Array.isArray(s.stars) && s.stars.length === 8; } catch { return false; } });
    assert.ok(saveKey, 'campaign uses a discoverable device save');
    for (const [label, value] of [
      ['corrupt', '{bad json'],
      ['invalid', JSON.stringify({ v: 1, stars: [99, -1, '3', null], best: -100, sound: 'yes', tries: -1, look: 'missing' })],
      ['future-version', JSON.stringify({ v: 999, stars: Array(8).fill(3), best: 999, sound: true, tries: 0, look: 'amber' })],
    ]) {
      const p = await context(`localStorage.setItem(${JSON.stringify(saveKey)}, ${JSON.stringify(value)});`, '?test=1');
      validSave((await snapshot(p)).saved);
      await touch(p, '#play'); assert.equal((await snapshot(p)).screen, 'play', `${label} save still plays`);
      await p.close();
    }
    const blocked = await context(() => {
      Storage.prototype.getItem = () => { throw new DOMException('Blocked', 'SecurityError'); };
      Storage.prototype.setItem = () => { throw new DOMException('Blocked', 'SecurityError'); };
      Storage.prototype.removeItem = () => { throw new DOMException('Blocked', 'SecurityError'); };
    }, '?test=1');
    validSave((await snapshot(blocked)).saved);
    await touch(blocked, '#sound1'); await touch(blocked, '#play');
    assert.equal((await snapshot(blocked)).screen, 'play', 'blocked storage remains playable');
    await touch(blocked, '#pause'); await touch(blocked, '#quit'); await blocked.reload(); await menu(blocked);
    await blocked.close();

    const publicPage = await context(null, '');
    assert.equal(await publicPage.evaluate(() => typeof window.bellsAdvance), 'undefined', 'public page does not expose time advancement');
    await publicPage.emulateMedia({ reducedMotion: 'reduce' });
    await publicPage.reload(); await menu(publicPage);
    await touch(publicPage, '#play');
    await waitFor(publicPage, () => document.querySelector('.kit-hint.on.still'), 'reduced-motion hint');
    const checkStillHint = () => publicPage.evaluate(() => {
      const r = document.querySelector('.kit-hint.on.still').getBoundingClientRect(), p = window.bellsState().pads[0];
      return Math.hypot(r.x - p.x, r.y - p.y);
    });
    assert.ok(await checkStillHint() < 1, 'still hint is centred over the portrait pad');
    await rotate(publicPage, landscape);
    assert.ok(await checkStillHint() < 1, 'visible still hint moves to the landscape pad on rotation');
    await shot(publicPage, `${name}-6-landscape-reduced-motion`);
    await publicPage.close();
    // Separate query contexts keep palette validation independent of the campaign's saved choice.
    for (const look of ['moon', 'rose']) {
      const palettePage = await context(null, `?look=${look}&test=1`);
      assert.equal((await snapshot(palettePage)).saved.look, look, `query selects ${look}`);
      await geometry(palettePage, `${look} menu`);
      await palettePage.context().close();
    }
    console.log(`${name}: three palette menus ${functionalOnly ? 'checked (capture skipped: functional-only mode)' : 'captured'}`);
    // Daily peal, Turkish and the small-games home: one seed and one idea per day for everyone, a picture to share,
    // a back link and a result for the home, and nothing scrolls on a 320x568 phone.
    {
      const dp = await context(() => { try { localStorage.setItem('hf-lab-send-localhost', '1'); } catch {} }, '?test=1&day=2026-11-24&lang=tr&from=small&labRunSource=agent');
      assert.equal(await dp.evaluate(() => document.documentElement.lang), 'tr', 'lang=tr turns the page Turkish');
      assert.equal(await dp.locator('#daily').textContent(), 'Günün çanları', 'Turkish daily button');
      assert.equal(await dp.locator('#menu .kit-home').count(), 1, 'opened from the home: back link on the menu');
      const fits = async label => { const r = await dp.evaluate(() => [...document.querySelectorAll('.screen.on')].map(el => ({ id: el.id, over: el.scrollHeight - el.clientHeight })).concat([{ id: 'page', over: document.documentElement.scrollHeight - innerHeight }])); for (const x of r) assert.ok(x.over <= 0, `${label}: ${x.id} does not scroll (${x.over}px)`); };
      await dp.setViewportSize({ width: 320, height: 568 }); await delay(200);
      await fits('320x568 Turkish menu'); await geometry(dp, '320x568 Turkish menu'); await shot(dp, `${name}-7-tr-320-menu`);
      const before = (await snapshot(dp)).saved;
      await touch(dp, '#daily');
      let d = await snapshot(dp);
      assert.equal(rules(d).daily, '2026-11-24', 'daily peal of the asked day');
      assert.ok(d.cue.startsWith('Günün çanları'), 'daily idea is shown in Turkish');
      const seed = rules(d).seed, idea = rules(d).idea;
      await touch(dp, '#pause'); await fits('320x568 Turkish pause'); await touch(dp, '#resume');
      const daily = await acceleratedWin(dp, 'daily');
      d = await snapshot(dp);
      assert.equal(d.dailySave.plays, 1, 'daily play counted'); assert.ok(d.dailySave.best > 0, 'daily best saved');
      assert.equal(d.dailySave.peal.length, rules(d).hits, 'every strike of the peal is kept for the picture');
      // Sound and music on: every strike's pitch is a note of the kit/music.js bell chord, not the fixed fallback.
      assert.ok(d.saved.sound && d.music, 'daily played with sound and music on'); assert.deepEqual(d.voices, { music: d.strikes }, 'every strike takes its pitch from kit/music.js');
      assert.deepEqual(d.saved, { ...before, tries: before.tries + 1 }, 'the daily peal changes nothing in the old save but tries');
      assert.ok(await dp.locator('#share').isVisible(), 'daily result offers Share'); assert.equal((await dp.locator('#share').textContent()).trim(), 'Bugünü paylaş', 'Share today is in Turkish');
      await assertTomorrow(dp, true, 'tr');   // the asked day (2026-11-24) is past: "a new daily is out"
      assert.ok(await dp.locator('#replay').isVisible(), 'a won run can play its tune again');
      await waitFor(dp, () => window.bellsState().picture, 'daily share picture drawn');
      const png = await dp.evaluate(() => window.bellsPicture());
      const size = await dp.evaluate(src => new Promise(ok => { const i = new Image(); i.onload = () => ok([i.width, i.height]); i.src = src; }), png);
      assert.deepEqual(size, [1080, 1350], 'share picture is 1080x1350');
      assert.equal(await dp.locator('#end .kit-home').count(), 1, 'back link on the result card');
      await fits('320x568 Turkish daily result'); await shot(dp, `${name}-8-tr-320-daily-result`);
      const home = await dp.evaluate(() => JSON.parse(localStorage.getItem('hub:results') || '{}')['night-bells']);
      assert.ok(home && home.runs >= 1, 'the home learns the result');
      const run = assertRun(dp.context().lab, 'night-bells', { outcomes: ['won'], summaryKeys: ['level', 'endless', 'hits', 'score'] });
      assert.equal(run.data.summary.daily, '2026-11-24'); assert.ok(run.data.events.some(e => e.type === 'daily-finished'), 'daily run records daily-finished');
      console.log(`${name}: DAILY ${idea} seed ${seed} ${JSON.stringify(daily)}`);
      await touch(dp, '#toMenu'); await menu(dp); await fits('320x568 Turkish menu after daily');
      await dp.context().close();
      // Same day on a fresh device: the same seed and idea. Another day: another seed.
      for (const [day, same] of [['2026-11-24', true], ['2026-11-25', false]]) {
        const other = await context(null, `?test=1&day=${day}`);
        await touch(other, '#daily'); const o = rules(await snapshot(other));
        if (same) { assert.equal(o.seed, seed, 'same day, same seed'); assert.equal(o.idea, idea, 'same day, same idea'); }
        else assert.notEqual(o.seed, seed, 'another day, another seed');
        await other.context().close();
      }
    }
    // Tester features (lab-5aqo, lab-l5i5): the lessons before the fail card, the card counting what the HUD counted,
    // the legend on the pause card, and the slow bells, which save nothing.
    {
      const KEYS = ['night-bells:save', 'night-bells:more', 'night-bells:daily', 'night-bells:music', 'night-bells:hint', 'night-bells:streak', 'night-bells:records'];
      const seeded = () => { try {
        if (localStorage.getItem('night-bells:save')) return;
        localStorage.setItem('hf-lab-send-localhost', '1');
        localStorage.setItem('night-bells:save', JSON.stringify({ v: 1, stars: [3, 2, 1, 1, 1, 1, 1, 1], best: 120, sound: false, tries: 7, look: 'amber' }));
        localStorage.setItem('night-bells:more', JSON.stringify({ v: 1, stars: Array(16).fill(0) }));
        localStorage.setItem('night-bells:daily', JSON.stringify({ v: 1, day: '2026-11-24', plays: 2, best: 310, won: true, rings: 28, together: 4, misses: 1, peal: [[0, 9], [1, 12]] }));
      } catch {} };
      const dump = page => page.evaluate(keys => Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)])), KEYS);
      const frames = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      const cueOf = async page => { await frames(page); return (await snapshot(page)).cue; };
      // Mistimed taps on one bell only (key presses while its window is shut), until `stop` or the result card.
      const drain = (page, bell, stop) => page.evaluate(([bell, stop]) => {
        let last = -9;
        for (let n = 0; n < 24000; n++) {
          const st = window.bellsState();
          if (st.screen !== 'play' || (stop && st.views[bell].energy < stop)) return;
          if (!st.views[bell].ready && st.t - last >= .15) { dispatchEvent(new KeyboardEvent('keydown', { key: String(bell + 1) })); last = st.t; }
          window.bellsAdvance(1 / 120);
        }
      }, [bell, stop]);

      // STEP dot lesson: night 1 says what the dot is after the first ring, and stops after a few.
      const first = await context(null, '?test=1');
      await touch(first, '#play');
      assert.equal(await cueOf(first), '', 'dot lesson: night 1 opens with the hand alone');
      const ringTo = n => first.evaluate(n => { let last = -9; for (let k = 0; k < 24000; k++) { const st = window.bellsState(); if (st.hits >= n || st.screen !== 'play') return; if (st.views[0].ready && st.t - last >= .15) { dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); last = st.t; } window.bellsAdvance(1 / 120); } }, n);
      await ringTo(1); assert.match(await cueOf(first), /dot goes round with the bell.*mark/, 'dot lesson: shown after the first ring');
      await ringTo(6); assert.equal(await cueOf(first), '', 'dot lesson: gone after six rings');
      await first.context().close();

      // STEP arc lesson, low bell cue, fail card: night 2 at normal speed.
      const page = await context(seeded, '?test=1&day=2026-11-24&labRunSource=agent');
      let st = await snapshot(page);
      assert.equal(st.setting.bells, 'normal', 'slow bells: the default is normal speed'); assert.equal(st.slow, false);
      assert.equal(await page.locator('#bells').textContent(), 'Bells: normal'); assert.equal(await page.locator('#bells').getAttribute('aria-pressed'), 'false');
      await touch(page, "#chapters button[data-chapter='1']"); await touch(page, "#levels button[data-level='2']");
      assert.match(await cueOf(page), /^Two lengths/, 'arc lesson: the night opens with its idea');
      await page.evaluate(() => window.bellsAdvance(10));
      assert.match(await cueOf(page), /arc is the bell’s swing.*Mistimed taps shrink it.*runs out, the night ends/, 'arc lesson: night 2 teaches the decay rule in play');
      await page.evaluate(() => window.bellsAdvance(9.5));
      assert.equal(await cueOf(page), '', 'arc lesson: it ends');
      st = await snapshot(page); assert.equal(st.screen, 'play', 'arc lesson: the night is still on'); assert.equal(st.misses, 0);
      await drain(page, 1, .16 * 2.2);
      assert.match(await cueOf(page), /^Bell 2 is swinging low/, 'low bell: the cue names the bell before it falls quiet');
      assert.equal((await snapshot(page)).screen, 'play', 'low bell: the cue comes while the night is still on');
      await page.evaluate(() => { let last = -9; for (let k = 0; k < 6000 && window.bellsState().hits < 4; k++) { const st = window.bellsState(); if (st.views[0].ready && st.t - last >= .15) { dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); last = st.t; } window.bellsAdvance(1 / 120); } }); // four true rings on bell 1, so lights and rings both count
      await drain(page, 1, 0);
      await waitFor(page, () => window.bellsState().screen === 'end', 'night 2 lost');
      // The count the HUD paints and the count on the card.
      const painted = await page.evaluate(async () => {
        const paint = CanvasRenderingContext2D.prototype.fillText, seen = [];
        CanvasRenderingContext2D.prototype.fillText = function (text, ...args) { if (/^\d+ \/ \d+$/.test(text)) seen.push(text); return paint.call(this, text, ...args); };
        try { await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); return seen; } finally { CanvasRenderingContext2D.prototype.fillText = paint; }
      });
      st = await snapshot(page);
      assert.equal(st.hits, 4); assert.ok(st.misses > st.hits, 'fail card: the run had rings and more mistimed taps');
      assert.equal(st.why, 'faded'); assert.ok(painted.length, 'fail card: the HUD count is painted behind the card');
      const line = await page.locator('#endLine').textContent();
      assert.ok(line.startsWith(`${painted[0]} lights · ${st.hits} rings, ${st.misses} mistimed · `), `fail card: counts the HUD's lights (${painted[0]}), then rings and mistimed taps: ${line}`);
      assert.match(await page.locator('#endWhy').textContent(), /^Bell 2 swung too low\. Each mistimed tap drains a bell/, 'fail card: says what drained the bell');
      assert.ok(await page.locator('#endPractice').isHidden(), 'fail card: no practice line at normal speed');
      assert.equal(await page.locator('#pace').textContent(), 'Try slow bells', 'fail card: a loss at normal speed offers the slow bells');
      await geometry(page, 'fail card'); await shot(page, `${name}-9-fail-card`);

      // STEP legend: the pause card explains the dot, the arc and Together.
      await touch(page, '#next'); await touch(page, '#pause');
      assert.equal(await page.locator('#how p').first().isVisible(), false, 'legend: closed until asked for');
      await page.locator('#how summary').click();
      assert.deepEqual(await page.locator('#how p').evaluateAll(ps => ps.map(p => p.getBoundingClientRect().height > 0 && p.textContent.trim().length > 40 && !!p.querySelector('svg'))), [true, true, true], 'legend: three lines, each with a picture');
      assert.match(await page.locator('#how').textContent(), /dot goes round.*arc is how high.*Together: every bell/s, 'legend: dot, arc, together');
      assert.ok(await page.evaluate(() => { const el = document.getElementById('paused'), card = el.firstElementChild.getBoundingClientRect(); return el.scrollWidth <= el.clientWidth && card.top >= 0; }), 'legend: the open card can be reached from its top');
      await shot(page, `${name}-10-pause-legend`);
      await page.locator('#how summary').click(); await touch(page, '#quit'); await menu(page);
      // STEP low bell before the idea: night 9 starts low, and two mistimed taps in its first second bring the warning
      // while the night's idea would still be showing (review 2026-12-22: the bell faded at 4 s with no warning).
      await touch(page, "#chapters button[data-chapter='2']"); await touch(page, "#levels button[data-level='9']");
      await page.evaluate(() => { for (const at of [.1, .35, 1]) { while (window.bellsState().t < at) window.bellsAdvance(1 / 120); if (at < 1) dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); } });
      st = await snapshot(page); assert.equal(st.misses, 2); assert.equal(st.screen, 'play'); assert.ok(st.t < 3, 'night 9 is still inside its idea');
      assert.match(await cueOf(page), /^Bell 1 is swinging low/, 'low bell: the warning comes before the idea line');
      await touch(page, '#pause'); await touch(page, '#quit'); await menu(page);
      // Two low bells: the cue names the one nearest to falling quiet, not the first (review round 2: bell 2 faded unnamed).
      await touch(page, "#levels button[data-level='9']");
      await page.evaluate(() => { for (const [at, key] of [[.1, '1'], [.3, '2'], [.5, '2'], [1, '']]) { while (window.bellsState().t < at) window.bellsAdvance(1 / 120); if (key) dispatchEvent(new KeyboardEvent('keydown', { key })); } });
      st = await snapshot(page); assert.equal(st.misses, 3); assert.ok(st.views[1].energy < st.views[0].energy && st.views[0].energy < st.fade * 2.2, 'both bells are low, bell 2 lower');
      assert.match(await cueOf(page), /^Bell 2 is swinging low/, 'low bell: the cue names the bell nearest to fading');
      await touch(page, '#pause'); await touch(page, '#quit'); await menu(page);

      // STEP slow bells: a setting; a slow run is half speed and saves nothing.
      const before = await dump(page), homeBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('hub:results') || '{}')['night-bells']);
      await touch(page, '#bells');
      assert.equal(await page.locator('#bells').textContent(), 'Bells: slow'); assert.equal(await page.locator('#bells').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.evaluate(() => localStorage.getItem('night-bells:set:bells')), 'slow', 'slow bells: kept under its own new key');
      assert.match(await page.locator('#best').textContent(), /practice: no stars, best or daily result/, 'slow bells: the menu says what slow means');
      await geometry(page, 'menu with slow bells'); await shot(page, `${name}-11-menu-slow`);
      await touch(page, "#chapters button[data-chapter='1']"); await touch(page, "#levels button[data-level='2']");
      const pace = await page.evaluate(async () => { const a = window.bellsState().t, t0 = performance.now(); await new Promise(done => setTimeout(done, 1500)); return (window.bellsState().t - a) / ((performance.now() - t0) / 1000); });
      assert.ok(pace > .3 && pace < .56, `slow bells: the bells' clock runs at half speed (measured ${pace.toFixed(3)})`);
      assert.equal((await snapshot(page)).slow, true);
      await shot(page, `${name}-12-slow-play`);
      const slowWin = await acceleratedWin(page, 'slow 2');
      st = await snapshot(page);
      assert.deepEqual(await dump(page), before, 'slow bells: a won slow night leaves the save, more, daily, music and hint keys byte for byte');
      assert.deepEqual(st.saved.stars, [3, 2, 1, 1, 1, 1, 1, 1], 'slow bells: no star'); assert.equal(st.saved.tries, JSON.parse(before['night-bells:save']).tries, 'slow bells: tries not counted');
      assert.match(await page.locator('#endPractice').textContent(), /practice run at half speed: no stars, no best and no daily result/, 'slow bells: the result card says so plainly');
      assert.ok(await page.locator('#endPractice').isVisible()); assert.equal(await page.locator('#endLabel').textContent(), 'Slow bells · practice');
      assert.equal((await page.locator('#next').textContent()).trim(), 'Normal speed ▶', 'slow bells: after a slow win the way on is normal speed');
      assert.ok(await page.locator('#retry').isVisible(), 'slow bells: Again keeps practising');
      await geometry(page, 'slow result'); await shot(page, `${name}-13-slow-result`);
      await delay(600);
      const practice = assertRun(page.context().lab, 'night-bells', { outcomes: ['practice'], summaryKeys: ['level', 'hits', 'practice', 'won'] });
      assert.equal(practice.data.start.bells, 'slow', 'slow bells: the run record carries the setting'); assert.equal(practice.data.start.pace, .5);
      assert.ok(!practice.data.events.some(e => e.type === 'level-complete'), 'slow bells: no level-complete event');
      assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('hub:results') || '{}')['night-bells']))?.wins ?? 0, homeBefore?.wins ?? 0, 'slow bells: not a win on the home');
      // STEP the card's buttons start the speed they name, whatever another tab stored meanwhile.
      const speed = () => page.evaluate(async () => { const a = window.bellsState().t, t0 = performance.now(); await new Promise(done => setTimeout(done, 1200)); return (window.bellsState().t - a) / ((performance.now() - t0) / 1000); });
      await page.evaluate(() => localStorage.setItem('night-bells:set:bells', 'normal')); // another tab chose Normal
      await touch(page, '#retry');
      st = await snapshot(page); assert.equal(st.slow, true, 'Again after practice is practice'); assert.equal(st.level, 2);
      let measured = await speed(); assert.ok(measured > .3 && measured < .56, `Again after practice runs at half speed (${measured.toFixed(3)})`);
      await acceleratedWin(page, 'slow 2 again');
      assert.deepEqual({ ...(await dump(page)) }, before, 'Again after practice saves nothing');
      await delay(600);
      const retried = assertRun(page.context().lab, 'night-bells', { outcomes: ['practice'], summaryKeys: ['practice'] });
      assert.equal(retried.data.start.bells, 'slow', 'the record says the speed the run used, not what another tab stored'); assert.equal(retried.data.start.pace, .5);
      await page.evaluate(() => localStorage.setItem('night-bells:set:bells', 'slow')); // another tab chose Slow
      await touch(page, '#next');
      st = await snapshot(page); assert.equal(st.slow, false, 'Normal speed after practice is a normal run'); assert.equal(st.level, 2); assert.equal(st.setting.bells, 'normal');
      assert.equal(st.saved.tries, JSON.parse(before['night-bells:save']).tries + 1, 'Normal speed: the run is counted');
      measured = await speed(); assert.ok(measured > .8 && measured < 1.1, `Normal speed runs at full speed (${measured.toFixed(3)})`);
      await acceleratedWin(page, 'normal 2 after practice');
      assert.ok(await page.locator('#endPractice').isHidden(), 'Normal speed: its result is a scored card');
      await delay(600);
      assert.equal(assertRun(page.context().lab, 'night-bells', { outcomes: ['won'], summaryKeys: ['level', 'stars'] }).data.start.bells, 'normal', 'Normal speed: the run is recorded as a normal win');
      await touch(page, '#toMenu'); await menu(page); await touch(page, '#bells');
      const again = await dump(page); for (const k of KEYS) before[k] = again[k]; // the scored run in between moved tries; practice below must leave this
      // The daily and Endless at slow speed.
      await touch(page, '#daily');
      assert.equal(rules(await snapshot(page)).daily, '2026-11-24'); assert.equal((await snapshot(page)).slow, true);
      await acceleratedWin(page, 'slow daily');
      assert.deepEqual(await dump(page), before, 'slow bells: a won slow daily leaves the daily record byte for byte');
      assert.ok(await page.locator('#share').isHidden(), 'slow bells: a slow daily has nothing to share'); assert.ok(await page.locator('#endPractice').isVisible());
      await touch(page, '#toMenu'); await menu(page); await touch(page, '#endless');
      await page.evaluate(() => { let last = -9; for (let n = 0; n < 60000 && window.bellsState().screen === 'play'; n++) { const st = window.bellsState(), r = st.views.findIndex(v => v.ready); if (st.t < 20 && r >= 0 && st.t - last >= .15) { dispatchEvent(new KeyboardEvent('keydown', { key: String(r + 1) })); last = st.t; } window.bellsAdvance(1 / 120); } });
      await waitFor(page, () => window.bellsState().screen === 'end', 'slow endless ended');
      st = await snapshot(page);
      assert.ok(st.score > 120, `slow bells: the endless run beat the saved best (${Math.floor(st.score)})`); assert.equal(st.saved.best, 120, 'slow bells: no endless best');
      assert.deepEqual(await dump(page), before, 'slow bells: a slow endless run leaves the same five keys byte for byte');
      // Back to normal speed from the card: the next run is scored again.
      assert.equal((await page.locator('#pace').textContent()).trim(), 'Normal speed ▶');
      await touch(page, '#pace');
      st = await snapshot(page);
      assert.equal(st.screen, 'play'); assert.equal(st.slow, false, 'slow bells: Normal speed starts a scored run'); assert.equal(st.setting.bells, 'normal'); assert.equal(st.saved.tries, JSON.parse(before['night-bells:save']).tries + 1, 'a normal run counts again');
      const normal = await page.evaluate(async () => { const a = window.bellsState().t, t0 = performance.now(); await new Promise(done => setTimeout(done, 1500)); return (window.bellsState().t - a) / ((performance.now() - t0) / 1000); });
      assert.ok(normal > .8 && normal < 1.1, `normal bells run at full speed (measured ${normal.toFixed(3)})`);
      await page.context().close();

      // A fresh device that only practises: no old key is made, not even the hint's.
      const fresh = await context(null, '?test=1');
      await touch(fresh, '#bells'); await touch(fresh, '#play');
      await acceleratedWin(fresh, 'slow 1');
      assert.deepEqual(await fresh.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('night-bells')).sort()), ['night-bells:set:bells'], 'slow bells: practice on a fresh device makes no save, hint or daily key');
      // The hint is still there for the normal run: its first true ring puts it away for good (review 2026-12-22).
      await touch(fresh, '#next');
      await fresh.evaluate(() => { let last = -9; for (let k = 0; k < 6000 && window.bellsState().hits < 1; k++) { const st = window.bellsState(); if (st.views[0].ready && st.t - last >= .15) { dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); last = st.t; } window.bellsAdvance(1 / 120); } });
      assert.equal((await snapshot(fresh)).slow, false); assert.equal(await fresh.evaluate(() => localStorage.getItem('night-bells:hint')), '1', 'hint: a true ring at normal speed after practice is remembered');
      // Landscape (844 x 390): the menu still says what Slow means.
      await touch(fresh, '#pause'); await touch(fresh, '#quit'); await menu(fresh);
      await rotate(fresh, { width: 844, height: 390 });
      assert.ok(await fresh.locator('#best').isHidden(), 'landscape: no best line at normal speed');
      await touch(fresh, '#bells');
      assert.ok(await fresh.locator('#best').isVisible(), 'landscape: the practice warning shows when Slow is chosen'); assert.match(await fresh.locator('#best').textContent(), /practice: no stars/);
      await geometry(fresh, 'landscape slow menu');
      assert.ok(await fresh.evaluate(() => { const m = document.getElementById('menu'); return m.scrollHeight <= m.clientHeight; }), 'landscape: the slow menu does not scroll');
      await shot(fresh, `${name}-16-landscape-menu-slow`);
      // STEP two tabs: another tab changes the setting. This page shows the new value, and a start uses what it shows.
      const other = v => fresh.evaluate(v => { localStorage.setItem('night-bells:set:bells', v); dispatchEvent(new StorageEvent('storage', { key: 'night-bells:set:bells', newValue: v })); }, v);
      const rate = () => fresh.evaluate(async () => { const a = window.bellsState().t, t0 = performance.now(); await new Promise(done => setTimeout(done, 1200)); return (window.bellsState().t - a) / ((performance.now() - t0) / 1000); });
      await other('normal');
      assert.equal(await fresh.locator('#bells').textContent(), 'Bells: normal', 'two tabs: the menu follows the other tab to Normal'); assert.ok(await fresh.locator('#best').isHidden(), 'two tabs: the practice line goes');
      let tries = (await snapshot(fresh)).saved.tries;
      await touch(fresh, '#daily');
      st = await snapshot(fresh); assert.equal(st.slow, false, 'two tabs: Daily under a Normal menu is a scored run'); assert.equal(st.saved.tries, tries + 1);
      let r = await rate(); assert.ok(r > .8 && r < 1.1, `two tabs: that daily runs at full speed (${r.toFixed(3)})`);
      await touch(fresh, '#pause'); await touch(fresh, '#quit'); await menu(fresh);
      await other('slow');
      assert.equal(await fresh.locator('#bells').textContent(), 'Bells: slow', 'two tabs: the menu follows the other tab to Slow'); assert.ok(await fresh.locator('#best').isVisible(), 'two tabs: the practice line shows');
      tries = (await snapshot(fresh)).saved.tries;
      await touch(fresh, '#daily');
      st = await snapshot(fresh); assert.equal(st.slow, true, 'two tabs: Daily under a Slow menu is practice'); assert.equal(st.saved.tries, tries, 'two tabs: practice is not counted');
      r = await rate(); assert.ok(r > .3 && r < .56, `two tabs: that daily runs at half speed (${r.toFixed(3)})`);
      // The reverse of the reported defect: the stored value changes with no event reaching this page (a missed event).
      // The page still shows Slow, so the start is still practice.
      await touch(fresh, '#pause'); await touch(fresh, '#quit'); await menu(fresh);
      await fresh.evaluate(() => localStorage.setItem('night-bells:set:bells', 'normal'));
      assert.equal(await fresh.locator('#bells').textContent(), 'Bells: slow');
      await touch(fresh, '#daily'); assert.equal((await snapshot(fresh)).slow, true, 'two tabs: a start uses what the page shows');
      await fresh.context().close();
      // Turkish at 320 x 568: the slow menu and the practice card fit.
      const tr = await context(seeded, '?test=1&lang=tr');
      await tr.setViewportSize({ width: 320, height: 568 }); await delay(200);
      await touch(tr, '#bells'); assert.equal(await tr.locator('#bells').textContent(), 'Çanlar: yavaş');
      const over = async label => { const r = await tr.evaluate(() => [...document.querySelectorAll('.screen.on')].map(el => el.scrollHeight - el.clientHeight).concat(document.documentElement.scrollHeight - innerHeight)); assert.ok(r.every(x => x <= 0), `${label}: nothing scrolls (${r})`); };
      await over('320x568 Turkish slow menu'); await geometry(tr, '320x568 Turkish slow menu'); await shot(tr, `${name}-14-tr-320-menu-slow`);
      await touch(tr, "#chapters button[data-chapter='1']"); await touch(tr, "#levels button[data-level='2']"); await acceleratedWin(tr, 'slow 2 tr');
      assert.match(await tr.locator('#endPractice').textContent(), /Yarı hızda bir alıştırma/); await over('320x568 Turkish practice card'); await geometry(tr, '320x568 Turkish practice card'); await shot(tr, `${name}-15-tr-320-slow-result`);
      await tr.context().close();
      console.log(`${name}: TESTER FEATURES dot and arc lessons, low-bell cue, fail card ${line.split(' · ').slice(0, 2).join(' · ')}, legend, slow bells ${pace.toFixed(2)}x against ${normal.toFixed(2)}x, slow night ${JSON.stringify({ hits: slowWin.hits, seconds: slowWin.simulationSeconds })} saved nothing`);
    }
    // Polish round 2026-12-22: first-play fixes, feedback on a mistimed ring, keys, things to come back for, ticking bells.
    {
      // The page's sound and haptic calls, recorded: every cue goes through kit/audio.js tone() and navigator.vibrate.
      const spy = () => { try {
        window.heard = []; window.buzzed = [];
        Object.defineProperty(navigator, 'vibrate', { configurable: true, value: p => { window.buzzed.push(p); return true; } });
        const hook = () => { const a = window.kitAudio?.[0]; if (!a || a.spied) return; a.spied = true; const tone = a.tone; a.tone = (f, ...rest) => { window.heard.push(Math.round(f * 10) / 10); return tone.call(a, f, ...rest); }; };
        addEventListener('DOMContentLoaded', () => { hook(); setTimeout(hook, 0); }); addEventListener('load', hook);
      } catch {} };
      const frames = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      const ring = (page, bell, n) => page.evaluate(([bell, n]) => { let last = -9; const goal = window.bellsState().hits + n; for (let k = 0; k < 24000; k++) { const st = window.bellsState(); if (st.hits >= goal || st.screen !== 'play') return; if (st.views[bell].ready && st.t - last >= .15) { dispatchEvent(new KeyboardEvent('keydown', { key: String(bell + 1) })); last = st.t; } window.bellsAdvance(1 / 120); } }, [bell, n]);
      const mistime = (page, bell) => page.evaluate(bell => { for (let k = 0; k < 2400; k++) { const st = window.bellsState(); if (!st.views[bell].ready && st.t >= st.nextTap) { dispatchEvent(new KeyboardEvent('keydown', { key: String(bell + 1) })); window.bellsAdvance(1 / 120); return; } window.bellsAdvance(1 / 120); } }, bell);

      // STEP play label: the big button names the night it starts.
      const first = await context(spy, '?test=1&seed=7');
      assert.equal((await first.locator('#play').textContent()).replace(/\s+/g, ' '), '▶ Night 1', 'play label: the button says which night');
      await touch(first, '#play');
      // STEP mistimed ring: a knock, a buzz, one word, and the bell and pad drawn jarred; then one word at a time per bell.
      await ring(first, 0, 3);
      let st = await snapshot(first); const lightsBefore = st.lights;
      await first.evaluate(() => { window.heard.length = 0; window.buzzed.length = 0; });
      await mistime(first, 0);
      st = await snapshot(first);
      assert.equal(st.misses, 1, 'mistimed ring: one mistimed tap'); assert.ok(st.lights < lightsBefore, 'night 1 takes a light for it');
      let fb = await first.evaluate(() => ({ heard: window.heard.slice(), buzzed: window.buzzed.slice() }));
      assert.ok(fb.heard.includes(98), `mistimed ring: the knock is played (${fb.heard})`);
      assert.deepEqual(fb.buzzed.at(-1), [30, 40, 30], 'mistimed ring: a double pulse when a light was lost');
      assert.deepEqual(st.words.map(w => w.text), ['Mistimed, light lost'], 'mistimed ring: the word above the bell, and it replaced the earlier word');
      assert.ok(st.views[0].missFlash > 0);
      await shot(first, `${name}-17-mistimed`);
      // The jar is read from what is drawn: where the canvas puts the bell and the pad's bell against where they stand.
      await mistime(first, 0);
      const jar = await first.evaluate(async () => {
        const move = CanvasRenderingContext2D.prototype.translate, out = { bell: 0, pad: 0 }; let calls = [];
        CanvasRenderingContext2D.prototype.translate = function (x, y) { calls.push([x, y]); return move.call(this, x, y); };
        try { for (let n = 0; n < 4; n++) { calls = []; await new Promise(done => requestAnimationFrame(done)); const st = window.bellsState(), b = st.positions[0], p = st.pads[0];
          for (const [x, y] of calls) { if (Math.abs(y - b.y) < .01) out.bell = Math.max(out.bell, Math.abs(x - b.x)); if (Math.abs(y - p.y) < .01) out.pad = Math.max(out.pad, Math.abs(x - p.x)); } } }
        finally { CanvasRenderingContext2D.prototype.translate = move; }
        return out;
      });
      assert.ok(jar.bell > .3 && jar.pad > .3, `mistimed ring: the bell and its pad are drawn off their places (${JSON.stringify(jar)})`);
      await first.evaluate(() => window.bellsAdvance(.4)); st = await snapshot(first);
      await first.evaluate(() => { for (let k = 0; k < 2400; k++) { const v = window.bellsState().views[0]; if (v.ready && Math.abs(Math.sin(v.phase)) < .12) { dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); window.bellsAdvance(1 / 60); return; } window.bellsAdvance(1 / 120); } }); // a ring at the very top
      st = await snapshot(first); assert.equal(st.words.length, 1, 'timing words: one word per bell at a time'); assert.match(st.words[0].text, /^(Perfect|Good)/);
      // STEP star slots: a night rung with one mistimed tap shows two of three stars and says what the third needs.
      await ring(first, 0, 99); // by keys, to the end of the night
      await waitFor(first, () => window.bellsState().screen === 'end', 'polish night 1 ended');
      st = await snapshot(first); assert.ok(st.won); assert.equal(st.misses, 2);
      assert.equal(await first.locator('#endMark').textContent(), '✦ ✦ ✧', 'star slots: two stars of three');
      assert.match(await first.locator('#endMore').textContent(), /^2 mistimed\. A night with none earns all three ✦\./, 'star slots: the card says what the third star needs');
      assert.match(await first.locator('#endMore').textContent(), new RegExp(`Longest run of true rings: ${st.runCombo}$`), 'longest run: on the card, with no "best" on a first run');
      assert.deepEqual(await first.evaluate(() => JSON.parse(localStorage.getItem('night-bells:records'))), { v: 1, combo: st.runCombo }, 'longest run: kept under its own new key');
      assert.ok(st.runCombo >= 3 && st.runCombo < st.hits, 'longest run: the mistimed tap broke it');
      await geometry(first, 'win card with star line'); await shot(first, `${name}-18-win-stars`);
      // STEP key focus: this night was rung by keys, so the card's main button has focus once the last press has passed.
      await waitFor(first, () => document.activeElement?.id === 'next', 'key focus: Next has focus after a run played by keys', 3000);
      // STEP star pips: the menu shows each rung night's stars.
      await touch(first, '#toMenu'); await menu(first);
      assert.equal(await first.locator("#levels button[data-level='1'] small").textContent(), '✦✦✧', 'star pips: night 1 shows two of three');
      assert.equal(await first.locator("#levels button[data-level='1']").getAttribute('aria-label'), 'Night 1, 2 of 3 stars');
      assert.equal((await first.locator('#play').textContent()).replace(/\s+/g, ' '), '▶ Night 2');
      await geometry(first, 'menu with star pips'); await shot(first, `${name}-19-menu-pips`);
      // STEP pad keys: Space on a focused pad rings as the key goes down, and the button's own click on key-up adds nothing.
      await touch(first, "#levels button[data-level='2']");
      const keyed = await first.evaluate(() => {
        const pad = document.getElementById('pad1'); pad.focus();
        for (let k = 0; k < 2400 && !window.bellsState().views[1].ready; k++) window.bellsAdvance(1 / 120);
        pad.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
        window.bellsAdvance(1 / 60); const down = window.bellsState().hits;
        window.bellsAdvance(.2); // held past the one-thumb cooldown
        pad.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true })); pad.click(); // the browser's order: keyup, then the click it makes
        window.bellsAdvance(1 / 60); const s = window.bellsState();
        return { down, hits: s.hits, misses: s.misses };
      });
      assert.deepEqual(keyed, { down: 1, hits: 1, misses: 0 }, 'pad keys: one ring on key-down, nothing on key-up');
      // A key still down when the game pauses sends its key-up to a hidden pad: assistive clicks must ring again afterwards.
      const after = await first.evaluate(() => {
        const pad = document.getElementById('pad1');
        pad.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
        document.getElementById('pause').click(); document.getElementById('resume').click();
        for (let k = 0; k < 4800; k++) { const st = window.bellsState(); if (st.views[1].ready && st.t >= st.nextTap) break; window.bellsAdvance(1 / 120); }
        const was = window.bellsState().hits; pad.click(); window.bellsAdvance(1 / 60);
        return window.bellsState().hits - was;
      });
      assert.equal(after, 1, 'pad keys: a click with no pointer still rings after a pause with the key down');
      // STEP low bell: the pad is marked, and the warning sounds once, not on every frame.
      await first.evaluate(() => { window.heard.length = 0; });
      await first.evaluate(() => { let last = -9; for (let n = 0; n < 24000; n++) { const st = window.bellsState(); if (st.screen !== 'play' || st.views[0].energy < .16 * 2.1) return; if (!st.views[0].ready && st.t - last >= .15) { dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); last = st.t; } window.bellsAdvance(1 / 120); } });
      await first.evaluate(() => window.bellsAdvance(.5));
      assert.equal((await snapshot(first)).screen, 'play');
      assert.equal(await first.locator('#objective').textContent(), 'Bell 1 is swinging low. Ring it at the top of its swing.', 'low bell: the cue says what to do');
      assert.equal((await first.evaluate(() => window.heard.filter(f => f === 196).length)), 1, 'low bell: one warning tone as it goes low');
      const tags = await first.evaluate(async () => {
        const paint = CanvasRenderingContext2D.prototype.fillText, seen = [];
        CanvasRenderingContext2D.prototype.fillText = function (text, ...args) { if (/ · low$/.test(text)) seen.push(text); return paint.call(this, text, ...args); };
        try { await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); return seen; } finally { CanvasRenderingContext2D.prototype.fillText = paint; }
      });
      assert.ok(tags.includes('1 · low'), `low bell: the pad itself is marked (${tags})`);
      await shot(first, `${name}-20-low-pad`);
      // STEP ticking bells: off by default; on, a tick at each top of a swing; no rule reads it.
      await touch(first, '#pause');
      assert.equal(await first.locator('#tick').getAttribute('aria-pressed'), 'false', 'ticking bells: off by default'); assert.equal((await snapshot(first)).setting.tick, 'off');
      await geometry(first, 'pause card with ticking bells'); await touch(first, '#quit'); await menu(first);
      const quiet = await first.evaluate(() => { document.querySelector("#levels button[data-level='1']").click(); window.heard.length = 0; window.bellsAdvance(4); const s = window.bellsState(); return { ticks: window.heard.filter(f => f > 1000).length, state: JSON.stringify(s.bells) }; });
      assert.equal(quiet.ticks, 0, 'ticking bells: silent while off');
      await touch(first, '#pause'); await touch(first, '#tick');
      assert.equal(await first.locator('#tick').textContent(), 'Ticking bells: on'); assert.equal(await first.evaluate(() => localStorage.getItem('night-bells:set:tick')), 'on', 'ticking bells: kept under its own new key');
      await shot(first, `${name}-21-pause-ticking`);
      const otherTick = v => first.evaluate(v => { localStorage.setItem('night-bells:set:tick', v); dispatchEvent(new StorageEvent('storage', { key: 'night-bells:set:tick', newValue: v })); return document.getElementById('tick').textContent; }, v);
      assert.equal(await otherTick('off'), 'Ticking bells: off', 'ticking bells: the button follows another tab'); assert.equal(await otherTick('on'), 'Ticking bells: on');
      await touch(first, '#quit'); await menu(first);
      const loud = await first.evaluate(() => { document.querySelector("#levels button[data-level='1']").click(); window.heard.length = 0; const from = Math.floor(window.bellsState().bells[0].phase / Math.PI); window.bellsAdvance(4); const s = window.bellsState(); return { ticks: window.heard.filter(f => f > 1000), tops: Math.floor(s.bells[0].phase / Math.PI) - from, state: JSON.stringify(s.bells) }; });
      assert.ok(loud.tops >= 3 && loud.ticks.length === loud.tops && loud.ticks.every(f => f === 1046.5), `ticking bells: one tick per top of the swing (${loud.ticks.length} ticks, ${loud.tops} tops)`);
      assert.equal(loud.state, quiet.state, 'ticking bells: the bells move the same with it on (same seed, same four seconds)');
      assert.equal((await snapshot(first)).started.tick, 'on', 'ticking bells: the run record says on');
      // Another tab turns ticking off and no event reaches this page: the next run reads it once at its start, and its record says what it used.
      const off = await first.evaluate(() => { localStorage.setItem('night-bells:set:tick', 'off'); document.getElementById('pause').click(); document.getElementById('quit').click(); document.querySelector("#levels button[data-level='1']").click(); window.heard.length = 0; window.bellsAdvance(4); const s = window.bellsState(); return { ticks: window.heard.filter(f => f > 1000).length, started: s.started.tick, setting: s.setting.tick }; });
      assert.deepEqual(off, { ticks: 0, started: 'off', setting: 'off' }, 'ticking bells: the record carries the value the run uses');
      await first.context().close();

      // STEP run of days: a daily rung the day after the last one adds a day; a second win the same day adds none.
      // The page's clock is set to noon UTC on 2026-12-23 (and can be moved), so the day's peal is the same on every run of this check.
      const CLOCK = `{ const Real = Date, t0 = Real.UTC(2026, 11, 23, 12), born = Real.now(); window.clockSkew = 0;
        const now = () => t0 + window.clockSkew + (Real.now() - born);
        window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } }; }`;
      const seeds = keys => CLOCK + `try { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(${JSON.stringify(keys)})) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } } catch {}`;
      const streakOf = page => page.evaluate(() => localStorage.getItem('night-bells:streak'));
      const days = await context(seeds({ 'night-bells:save': { v: 1, stars: [3, 0, 0, 0, 0, 0, 0, 0], best: 0, sound: true, tries: 3, look: 'amber' }, 'night-bells:streak': { v: 1, day: '2026-12-22', n: 2, best: 4 } }), '?test=1');
      const utc = '2026-12-23';
      assert.equal((await snapshot(days)).today, utc);
      assert.match(await days.locator('#best').textContent(), /^Best 0 · Daily peal: 2 days running$/, 'run of days: the menu shows a run that is still alive');
      await geometry(days, 'menu with a run of days'); await shot(days, `${name}-22-menu-days`);
      // The same UTC day rebuilds nothing on the menu, so a focused night keeps keyboard focus when the page comes back.
      assert.ok(await days.evaluate(() => { const b = document.querySelector("#levels button[data-level='2']"); b.focus(); dispatchEvent(new Event('visibilitychange')); return document.activeElement === b && b.isConnected; }), 'menu focus: kept across a tab switch on the same day');
      // The peal is begun on the 23rd and finished after 00:00 UTC: it counts for the 23rd and follows the 22nd (review: it saved 1).
      await touch(days, '#daily'); await days.evaluate(() => { window.clockSkew = 864e5; });
      const peal = await acceleratedWin(days, 'polish daily');
      assert.deepEqual(await days.evaluate(() => JSON.parse(localStorage.getItem('night-bells:streak'))), { v: 1, day: utc, n: 3, best: 4 }, 'run of days: a peal finished after midnight is its own day, the third');
      await days.evaluate(() => { window.clockSkew = 0; });
      assert.match(await days.locator('#endMore').textContent(), /The daily peal, 3 days running\./, 'run of days: on the card');
      // STEP share line: stars by mistimed taps, then rings and together strikes.
      st = await snapshot(days);
      const marks = peal.misses === 0 ? '⭐⭐⭐' : peal.misses < 4 ? '⭐⭐☆' : '⭐☆☆';
      assert.equal(st.share.split('\n')[1], `${marks} · ${st.dailySave.rings} rings · ${st.dailySave.together} together`, `share line: ${st.share}`);
      assert.equal(await days.locator('#endMark').textContent(), peal.misses === 0 ? '✦ ✦ ✦' : peal.misses < 4 ? '✦ ✦ ✧' : '✦ ✧ ✧', 'the daily card shows the same stars');
      await geometry(days, 'daily card with a run of days'); await shot(days, `${name}-23-daily-days`);
      await touch(days, '#next'); await acceleratedWin(days, 'polish daily again');
      assert.equal((await days.evaluate(() => JSON.parse(localStorage.getItem('night-bells:streak')))).n, 3, 'run of days: a second win the same day adds none');
      // STEP day change: a menu left open past 00:00 UTC shows the new day when the page comes back (the run of days has
      // lapsed two days on, and the new day's peal has no result yet).
      await touch(days, '#toMenu'); await menu(days);
      assert.match(await days.locator('#best').textContent(), /Daily peal: 3 days running$/);
      // Another tab wins a day: this menu's line follows on a storage event and when the page comes back, and the lists are not rebuilt.
      const line = await days.evaluate(() => {
        const b = document.querySelector("#levels button[data-level='2']"), put = n => localStorage.setItem('night-bells:streak', JSON.stringify({ v: 1, day: '2026-12-23', n, best: 4 })), text = () => document.getElementById('best').textContent; b.focus();
        put(4); dispatchEvent(new StorageEvent('storage', { key: 'night-bells:streak' })); const a = text();
        put(5); dispatchEvent(new Event('visibilitychange')); const c = text();
        put(3); dispatchEvent(new Event('visibilitychange'));
        return { a, c, back: text(), focus: document.activeElement === b && b.isConnected };
      });
      assert.deepEqual(line, { a: 'Best 0 · Daily peal: 4 days running', c: 'Best 0 · Daily peal: 5 days running', back: 'Best 0 · Daily peal: 3 days running', focus: true }, 'menu line: follows another tab without rebuilding the lists');
      await days.evaluate(() => { window.clockSkew = 2 * 864e5; document.dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('visibilitychange')); });
      assert.equal((await snapshot(days)).today, '2026-12-25', 'day change: the menu moved to the new day');
      assert.equal(await days.locator('#best').textContent(), 'Best on this device · 0', 'day change: no stale peal or run of days on the menu');
      // STEP slow daily, no ?day=: practice on a new day writes neither the run of days nor the longest run.
      const kept = await days.evaluate(() => [localStorage.getItem('night-bells:streak'), localStorage.getItem('night-bells:records')]);
      await touch(days, '#bells'); await touch(days, '#daily');
      st = await snapshot(days); assert.equal(st.slow, true); assert.equal(rules(st).daily, '2026-12-25');
      await acceleratedWin(days, 'polish slow daily');
      assert.deepEqual(await days.evaluate(() => [localStorage.getItem('night-bells:streak'), localStorage.getItem('night-bells:records')]), kept, 'slow daily: the run of days and the longest run are left byte for byte');
      assert.doesNotMatch(await days.locator('#endMore').textContent(), /days running|Longest run/);
      await touch(days, '#toMenu'); await menu(days); await touch(days, '#bells');
      await days.evaluate(() => { window.clockSkew = 0; dispatchEvent(new Event('visibilitychange')); });
      await touch(days, '#daily'); await acceleratedWin(days, 'polish daily, third time');
      // Landscape: the result card's main button is on screen without scrolling.
      await rotate(days, { width: 844, height: 390 });
      assert.ok(await days.evaluate(() => { const r = document.getElementById('next').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && document.getElementById('end').scrollTop === 0; }), 'landscape: the card\'s main button is in view');
      await shot(days, `${name}-24-landscape-daily-card`);
      await days.context().close();
      // STEP graded share, refused writes, ticking in order: one page on the same set clock.
      const lose = page => page.evaluate(() => { let last = -9; for (let n = 0; n < 48000 && window.bellsState().screen === 'play'; n++) { const st = window.bellsState(); if (!st.views[0].ready && st.t - last >= .15) { dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); last = st.t; } window.bellsAdvance(1 / 120); } });
      const graded = await context(`(${spy})();` + seeds({ 'night-bells:save': { v: 1, stars: Array(8).fill(3), best: 0, sound: true, tries: 3, look: 'amber' }, 'night-bells:more': { v: 1, stars: Array(16).fill(1) },
        'night-bells:streak': { v: 1, day: '2026-12-22', n: 5, best: 5 }, 'night-bells:records': { v: 1, combo: 2 }, 'night-bells:set:tick': 'on' }), '?test=1');
      // Rounds (night 13) with nothing rung: only bell 1, the bell the order asks for, ticks (review: 2 and 3 ticked, and following them was a miss).
      await touch(graded, "#chapters button[data-chapter='2']"); await touch(graded, "#levels button[data-level='13']");
      const ordered = await graded.evaluate(() => { window.heard.length = 0; window.bellsAdvance(3); return window.heard.filter(f => f > 1000); });
      assert.ok(ordered.length >= 2 && ordered.every(f => f === 1568), `ticking bells: on an ordered night only the bell whose turn it is ticks (${ordered})`);
      await touch(graded, '#pause'); await touch(graded, '#quit'); await menu(graded);
      const second = page => page.evaluate(() => window.bellsState().share.split('\n')[1]);
      await touch(graded, '#daily'); await lose(graded); await waitFor(graded, () => window.bellsState().screen === 'end', 'graded daily lost');
      assert.match(await second(graded), /^☆☆☆ · /, 'share line: a lost peal has no star'); assert.equal(await graded.locator('#endMark').textContent(), '☾');
      assert.equal(await streakOf(graded), JSON.stringify({ v: 1, day: '2026-12-22', n: 5, best: 5 }), 'run of days: a lost peal adds no day');
      // Writes to the two new keys are refused: the card shows what is stored, not what it tried to save.
      await graded.evaluate(() => { const real = Storage.prototype.setItem; window.unblock = () => { Storage.prototype.setItem = real; }; Storage.prototype.setItem = function (k, v) { if (k === 'night-bells:streak' || k === 'night-bells:records') throw new Error('refused'); return real.call(this, k, v); }; });
      await touch(graded, '#next'); await mistime(graded, 0);
      const oneMiss = await acceleratedWin(graded, 'graded daily, one mistimed'); assert.equal(oneMiss.misses, 1);
      let more = await graded.locator('#endMore').textContent();
      assert.match(more, /The daily peal, 5 days running\./, `refused writes: the card shows the stored run of days (${more})`);
      assert.match(more, /Longest run of true rings: \d+ · your best 2$/, 'refused writes: no "new best" that was not saved'); assert.doesNotMatch(more, /a new best|6 days/);
      assert.match(await graded.locator('#best').evaluate(() => { document.getElementById('toMenu').click(); return document.getElementById('best').textContent; }), /5 days running$/, 'refused writes: the menu agrees with the card');
      await menu(graded); await graded.evaluate(() => window.unblock());
      // The share line is graded from the day's saved best: one mistimed tap is two stars, and a lost replay does not change it.
      await touch(graded, '#daily'); await lose(graded); await waitFor(graded, () => window.bellsState().screen === 'end', 'graded daily lost again');
      st = await snapshot(graded); assert.equal(st.won, false); assert.equal(st.dailySave.misses, 1);
      assert.equal(await second(graded), `⭐⭐☆ · ${st.dailySave.rings} rings · ${st.dailySave.together} together`, 'share line: the saved best, not the last attempt');
      await touch(graded, '#next'); await acceleratedWin(graded, 'graded daily, saved');
      assert.equal(await streakOf(graded), JSON.stringify({ v: 1, day: '2026-12-23', n: 6, best: 6 }), 'run of days: saved once writes work again');
      // Clock put back: a replay begun on the 23rd and won with the clock on the 22nd leaves the run untouched (review 2: it fell to 1),
      // and so does a win credited to the 22nd itself.
      const six = await streakOf(graded);
      await touch(graded, '#next'); await graded.evaluate(() => { window.clockSkew = -864e5; }); await acceleratedWin(graded, 'graded replay, clock put back');
      assert.equal(await streakOf(graded), six, 'run of days: a replay with the clock put back does not reduce it');
      await touch(graded, '#toMenu'); await menu(graded); await graded.evaluate(() => dispatchEvent(new Event('visibilitychange')));
      assert.equal((await snapshot(graded)).today, '2026-12-22'); assert.match(await graded.locator('#best').textContent(), /6 days running$/, 'run of days: still shown, one day ahead of the clock');
      await touch(graded, '#daily'); await acceleratedWin(graded, 'graded older day');
      assert.equal(await streakOf(graded), six, 'run of days: a win for an older day leaves it untouched');
      await graded.evaluate(() => { window.clockSkew = 0; });
      await graded.context().close();
      // A record dated ahead of the clock does not block a win; its best is kept. And the card does not take focus back.
      const ahead = await context(seeds({ 'night-bells:streak': { v: 1, day: '2026-12-30', n: 7, best: 7 } }), '?test=1&seed=7');
      assert.equal(await ahead.locator('#best').textContent(), 'Best on this device · 0', 'future record: not shown as a live run');
      await touch(ahead, '#play'); await ring(ahead, 0, 99); await waitFor(ahead, () => window.bellsState().screen === 'end', 'ahead night 1 ended');
      await ahead.evaluate(() => document.getElementById('toMenu').focus()); await delay(1100);
      assert.equal(await ahead.evaluate(() => document.activeElement.id), 'toMenu', 'key focus: a control the player moved to keeps focus');
      await touch(ahead, '#toMenu'); await menu(ahead); await touch(ahead, '#daily'); await acceleratedWin(ahead, 'ahead daily');
      assert.equal(await streakOf(ahead), JSON.stringify({ v: 1, day: '2026-12-23', n: 1, best: 7 }), 'future record: the win counts as day one and the best is kept');
      await ahead.context().close();
      // An old day asked for by address is not part of the run of days.
      const oldDay = await context(() => { try { if (!localStorage.getItem('night-bells:streak')) localStorage.setItem('night-bells:streak', JSON.stringify({ v: 1, day: '2026-11-23', n: 5, best: 5 })); } catch {} }, '?test=1&day=2026-11-24');
      await touch(oldDay, '#daily'); await acceleratedWin(oldDay, 'polish old day');
      assert.equal(await oldDay.evaluate(() => localStorage.getItem('night-bells:streak')), JSON.stringify({ v: 1, day: '2026-11-23', n: 5, best: 5 }), 'run of days: a day asked for by address leaves it byte for byte');
      await oldDay.context().close();
      console.log(`${name}: POLISH play label, mistimed knock and jar, one word per bell, star slots and pips, longest run, pad keys, key focus, low pad, ticking bells (${loud.ticks.length} ticks in 4 s), run of days, share line ${marks}`);
    }
    await roundTwo(name, context);
    // Play recording: the notice is on the menu before Play; a played run sends one record under 'night-bells';
    // with the switch off in the pause card the next run sends nothing.
    {
      const recPage = await context(() => { try { localStorage.setItem('hf-lab-send-localhost', '1'); } catch {} }, '?look=amber&test=1&labRunSource=agent');
      const lab = recPage.context().lab, advance = () => recPage.evaluate(() => { for (let n = 0; n < 24000 && window.bellsState().screen === 'play'; n++) window.bellsAdvance(1 / 120); });
      await assertNotice(recPage, '#play');
      assert.equal(lab.sent.length, 0, 'nothing is sent before Play');
      await touch(recPage, '#endless');
      await recPage.evaluate(() => { for (let k = 0, n = 0; k < 2400 && n < 3; k++) { const st = window.bellsState(), b = st.bells[0], d = b.phase / Math.PI - Math.round(b.phase / Math.PI); if (st.t >= st.nextTap && (n < 2 ? d >= -.36 && d <= -.3 : d >= .34 && d <= .39)) { dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); n++; } window.bellsAdvance(1 / 120); } });
      await advance();
      await waitFor(recPage, () => window.bellsState().screen === 'end', 'endless run ended');
      await assertTomorrow(recPage, false);
      await delay(600);
      const run = assertRun(lab, 'night-bells', { outcomes: ['lost', 'won'], summaryKeys: ['level', 'endless', 'hits', 'score'] });
      // The record carries which way the mistimed taps leaned.
      const leaned = (await snapshot(recPage)).taps.filter(p => p.miss);
      assert.deepEqual([leaned.filter(p => p.x < 0).length, leaned.filter(p => p.x > 0).length], [2, 1]);
      assert.deepEqual([run.data.summary.early, run.data.summary.late], [leaned.filter(p => p.x < 0).length, leaned.filter(p => p.x > 0).length]);
      assert.equal(run.data.summary.endless, true); assert.ok(run.data.events.some(e => e.type === 'endless-finished'));
      await touch(recPage, '#next'); await touch(recPage, '#pause');
      await assertOffSendsNothing(recPage, lab, 'night-bells', { play: async () => { await touch(recPage, '#resume'); await advance(); await waitFor(recPage, () => window.bellsState().screen === 'end', 'second run ended'); } });
      console.log(`${name}: play recording sent ${lab.sent.length} records and nothing more once switched off`);
    }
    assert.ok(requests.some(r => r.url.endsWith('/notes/button.js')), 'page loads actual notes button script');
    assert.ok(requests.every(r => r.method === 'GET' && new URL(r.url).origin === base), 'no telemetry, writes, or outbound requests');
    assert.deepEqual(errors, [], 'no page, console, HTTP, or request errors');
    console.log(`${name}: PASS${functionalOnly ? ' FUNCTIONAL ONLY' : ''} pause/resume/blur, save/reload, 24 levels, daily peal, Turkish 320x568, endless best ${best}, invalid/corrupt/blocked storage; ${requests.length} same-origin GETs only; ${functionalOnly ? 'screenshots skipped' : `screenshots ${SHOTS}`}`);
  } catch (error) {
    if (errors.length) console.error(`${name}: captured errors ${JSON.stringify(errors)}`);
    throw error;
  } finally {
    await Promise.allSettled(contexts.map(ctx => ctx.close()));
    await browser.close();
  }
}

let failed = 0;
try {
  const names = process.argv[2] ? [process.argv[2]] : ['webkit', 'chromium'];
  for (const name of names) {
    try { await run(name); }
    catch (error) { failed++; console.error(`${name}: FAIL ${error.stack || error}`); }
  }
} finally { await new Promise(done => server.close(done)); }
process.exitCode = failed ? 1 : 0;
