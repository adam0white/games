// Phone runs for live experiments. The default checks changed pages on WebKit iPhone 13 and Chromium Pixel 7.
//   node experiments/kit/check/phone.mjs --list       preview the local checks
//   node experiments/kit/check/phone.mjs lantern      include Lantern's help and scenarios
//   node experiments/kit/check/phone.mjs all          every registered check on both browsers
// It serves this checkout the way production does (/<slug>/, the 301 from /proto/<slug>/, /notes/button.js), seeds saves in the
// formats players already have, and fails on any page error. Use Lab's Playwright unless PLAYWRIGHT selects another.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { experimentPath, ROOT_ICONS } from '../../../src/worker.mjs';
import { rootRedirects } from '../../../worker-settings.mjs';
import { experimentRoots } from '../../../scripts/experiments.mjs';
import { scopedHeaders } from '../../../scripts/lib.mjs';
import { changedPhones } from '../../../scripts/phone-local.mjs';
import { pages, pageRuns, smallPath, pickLang } from './pages.mjs';
import { SMALL } from '../../small/catalog.js';
import { labPages } from './lab-pages.mjs';
import { NOTICE } from '../lab.js';
import { pinClock } from './clock.mjs';
import { assertTomorrow } from './tomorrow.mjs';
import { cancelledFetch, phoneFailure, sparkSnapshot } from './phone-errors.mjs';
import { fillPracticeBar } from './ant-practice.mjs';
import { withViewAbort } from './view-abort.mjs';
import { faults } from './faults.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
// The notes page builds its games menu and picker from kit/games.json. Exclude the site's own pages and shared assets.
{
  const listed = new Set(JSON.parse(readFileSync(join(root, 'experiments/kit/games.json'), 'utf8')).games.map(game => game.slug));
  const missing = readdirSync(join(root, 'experiments'), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !['kit', 'lab', 'about', 'party', 'today', 'experiments', 'you'].includes(entry.name) && existsSync(join(root, 'experiments', entry.name, 'index.html')) && !listed.has(entry.name))
    .map(entry => entry.name);
  assert.deepEqual(missing, [], `add these experiments to experiments/kit/games.json so testers can find them: ${missing.join(', ')}`);
}
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg' };
// Each experiment's own _headers, as scripts/build.mjs lifts it under /<slug>/: the page runs under its real
// Content-Security-Policy, so an inline script or another host's file that the policy blocks is a page error here.
const ownHeaders = new Map();
function headersFor(dir, path) {
  const slug = path.split('/')[1] || '';
  if (!ownHeaders.has(slug)) {
    const rules = [];
    const file = dir && slug ? join(root, dir, slug, '_headers') : null;
    if (file && existsSync(file)) for (const line of scopedHeaders(slug, readFileSync(file, 'utf8')).split('\n')) {
      if (!line.trim() || line.trimStart().startsWith('#') || /^\s+!/.test(line)) continue;
      if (!/^\s/.test(line)) rules.push({ at: line.trim(), set: {} });
      else { const at = line.indexOf(':'); rules.at(-1).set[line.slice(0, at).trim().toLowerCase()] = line.slice(at + 1).trim(); }
    }
    ownHeaders.set(slug, rules);
  }
  const out = {};
  for (const { at, set } of ownHeaders.get(slug)) if (at.endsWith('*') ? path.startsWith(at.slice(0, -1)) : path === at) Object.assign(out, set);
  return out;
}
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), moved = experimentPath(url.pathname);
  if (moved) { res.writeHead(301, { location: `${base}${moved}${url.search}` }); return res.end(); } // as src/worker.mjs does
  if (rootRedirects.includes(url.pathname)) { res.writeHead(302, { location: `${base}/${url.search}` }); return res.end(); }
  let path = url.pathname === '/' ? '/all/' : Object.hasOwn(ROOT_ICONS, url.pathname) ? `/all/${ROOT_ICONS[url.pathname]}` : normalize(decodeURIComponent(url.pathname));
  const dir = experimentRoots.find(dir => existsSync(join(root, dir, path.split('/')[1] || '.', 'index.html')));
  let file = path === '/notes/button.js' ? join(root, 'workers/feedback/public/notes/button.js') : dir ? join(root, dir, path) : null;
  if (file && path.endsWith('/')) file = join(file, 'index.html');
  try { if (!file || !file.startsWith(root)) throw 0; const body = await readFile(file); res.writeHead(200, { ...headersFor(dir, path), 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body); }
  catch { res.writeHead(404); res.end('not found'); }
});
const LIST = process.argv.includes('--list');
const MUTATE = process.argv.includes('--mutate');
const [requested = MUTATE ? 'lantern ripples' : undefined, onlyPhone, ...extra] = process.argv.slice(2).filter(a => a !== '--mutate' && a !== '--list');
if (requested === '' || onlyPhone === '' || extra.length) {
  console.error('Usage: phone.mjs [game[,game...]|all] [webkit|chromium] [--list]');
  process.exit(1);
}
const local = requested === undefined;
const onlyGame = local ? changedPhones(root) : requested;
if (!onlyGame) {
  console.log('No changed phone pages. Name a game before editing, e.g. phone.mjs exile, or use all for every check.');
  process.exit(0);
}
if (local && !LIST) console.log(`Changed pages (quick, both browsers): ${onlyGame}`);
if (!LIST) await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = LIST ? '' : `http://127.0.0.1:${server.address().port}`;

const require = createRequire(resolve(process.env.PLAYWRIGHT || join(root, 'lab'), 'package.json'));
// --list resolves selectors without a test server or Playwright (the CI changes job runs it).
const { webkit, chromium, devices } = LIST ? { devices: {} } : require('playwright');
const PHONES = { webkit: [webkit, devices['iPhone 13']], chromium: [chromium, devices['Pixel 7']] };

const sleep = ms => new Promise(done => setTimeout(done, ms));
async function until(page, fn, what, ms = 8000, arg = null) { try { await page.waitForFunction(fn, arg, { timeout: ms }); } catch { throw new Error(`timed out waiting for: ${what}`); } }
// A finger on the canvas, as the pointer events the games listen for.
const finger = (page, sel, steps) => page.evaluate(([sel, steps]) => {
  const el = document.querySelector(sel);
  for (const [type, x, y] of steps) el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, pressure: type === 'pointerup' ? 0 : 0.5, bubbles: true, cancelable: true }));
}, [sel, steps]);
// Lab records the page sent. Every context answers the lab endpoint itself (see the runner), so no check reaches it.
const labSent = page => page.context().labSent;
const labRuns = (page, game) => labSent(page).filter(r => r.game === game && r.kind === 'run');
// Lantern round fifteen retired Tower climb and New climb from the UI but kept their code (NOTES.md, "Round fifteen"): the checks that
// climb show the hidden row first, so the climb stays tested until it is restored or removed.
const RETIRED_ROW = () => { const row = document.getElementById('retired'); if (row) row.hidden = false; };
const LAB_LOCAL = () => localStorage.setItem('hf-lab-send-localhost', '1'); // pages on 127.0.0.1 send only with this
const shots = process.env.SHOTS;
if (shots) await mkdir(shots, { recursive: true });
async function shot(page, stage) {
  if (shots) await page.screenshot({ path: join(shots, `${page.context().checkName}-${stage}.png`) });
}

const hasTimedHint = g => g.timing || g.hint?.timing || g.hints?.some(hint => hint.timing);
async function observeFrames(page, ms) {
  const observed = await page.evaluate(ms => new Promise(resolve => {
    const end = performance.now() + ms;
    const timeout = setTimeout(() => resolve(false), ms + 2000);
    function sample(now) {
      if (now < end) requestAnimationFrame(sample);
      else { clearTimeout(timeout); resolve(true); }
    }
    requestAnimationFrame(() => requestAnimationFrame(sample));
  }), ms);
  assert.ok(observed, 'animation frames across the observation interval');
}

async function readyRenderer(page, g) {
  if (!hasTimedHint(g)) return;
  if (process.platform !== 'darwin' || page.context().browser().browserType().name() !== 'webkit') return;
  await page.bringToFront();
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

// Registrations name the page's own save format, state hook and controls. Keep these contracts in the page's section.
async function savedPhone(page, g) {
  if (g.clock) await pinClock(page); // the page's day is the day its seeds were made for (clock.mjs)
  if (g.prepare) await g.prepare(page);
  const state = () => page.evaluate(g.state);
  const wait = async (predicate, what) => {
    let last;
    for (let i = 0; i < 80; i++) { last = await state(); if (predicate(last)) return last; await sleep(100); }
    throw new Error(`timed out waiting for: ${what} (screen=${last?.screen}, t=${last?.t})`);
  };
  const pause = async () => {
    if (g.pauseDown) await finger(page, g.pause ?? '#pause', [['pointerdown', 0, 0]]);
    else await page.click(g.pause ?? '#pause', { position: g.pausePosition });
    await wait(s => s.paused || s.screen === 'paused', 'pause');
  };
  const play = async () => {
    if (!g.startsOnBoard) {
      if (g.start) await g.start(page); else await page.click(g.play ?? '#play');
    }
    await wait(s => s.screen === 'play', 'play');
  };
  const url = new URL(g.path, base);
  url.searchParams.set('labRunSource', 'agent');
  await page.goto(url.href);
  await until(page, g.state, 'game script');
  // Sling starts its daily worker as soon as the menu opens. Let its module imports
  // finish before the seeded reload, as in the music check below.
  if (url.pathname === '/sling/') await page.waitForLoadState('networkidle');
  await page.evaluate(seeds => { for (const [k, v] of Object.entries(seeds)) localStorage.setItem(k, v); localStorage.setItem('notes.k', 'check'); }, g.seeds);
  await page.reload(); await until(page, g.state, 'game script after seeded reload');
  await readyRenderer(page, g);
  assert.deepEqual(await page.evaluate(g.verify), g.expect, 'old save: loaded by the page');
  assert.equal(await page.evaluate(() => window.audioLog.made), 0, 'no audio before the first tap');
  await zoomable(page, g.zoom); await shot(page, g.startsOnBoard ? 'opening' : 'menu');
  await play();
  if (!g.startsOnBoard) assert.equal(await page.evaluate(() => window.audioLog.made), 1, 'Play starts one audio context');
  await g.touch(page, { finger, until, sleep });
  if (g.startsOnBoard) assert.equal(await page.evaluate(() => window.audioLog.made), 1, 'first input starts one audio context');
  // Music (kit/music.js): on at first, playing the run's score while the run is in play.
  const tune = () => page.evaluate(g.music.hook);
  if (g.music) {
    assert.equal(await page.textContent(g.music.button), g.music.on, 'music: on at first');
    // Polled from Node: an in-page eval of the hook is refused under a script-src without 'unsafe-eval' (WebKit).
    for (let end = Date.now() + 8000; ; await page.waitForTimeout(100)) { const m = await tune(); if (m && m.on && m.kinds.includes('pad')) break; if (Date.now() > end) throw new Error('timed out waiting for: music: the score plays during a run'); }
  }
  await shot(page, 'play');
  await pause();
  const t = (await state()).t;
  // Turned off on the pause card: its own key is '0', and after resuming the score is silent and schedules nothing.
  if (g.music) {
    await page.click(g.music.button);
    assert.equal(await page.textContent(g.music.button), g.music.off, 'music: the switch says off');
    assert.equal(await page.evaluate(k => localStorage.getItem(k), g.music.key), '0', 'music: off saved under its own key');
  }
  await g.verifyPaused?.(page, { finger });
  if (hasTimedHint(g)) await observeFrames(page, 300); else await sleep(300);
  assert.equal((await state()).t, t, 'play state stands still while paused'); await shot(page, 'paused');
  const toggleSound = async () => {
    await page.click(g.sound);
    if (g.saveKey) assert.equal(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).sound, g.saveKey), false, 'sound off saved');
    else assert.equal(await page.evaluate(k => localStorage.getItem(k), g.soundKey), g.soundOff, 'sound off saved');
  };
  if (g.sound && !g.soundOnMenu) await toggleSound();
  if (g.resumeWith) await g.resumeWith(page); else await page.click(g.resume ?? '#resume');
  await wait(s => s.screen === 'play' && !s.paused, 'resume');
  if (g.resumeTouch) await g.touch(page, { finger, until, sleep });
  await wait(s => s.screen === 'play' && !s.paused && s.t > t, 'play state advances after resume');
  if (g.music) {
    await sleep(500); const a = await tune(); await sleep(800); const b = await tune();
    assert.ok(!a.on && !b.on && a.notes === b.notes, `music: off schedules nothing (${a.notes} then ${b.notes} notes)`);
  }
  await page.evaluate(() => dispatchEvent(new Event('blur'))); await wait(s => s.paused || s.screen === 'paused', 'losing focus pauses');
  await page.keyboard.press('P'); await wait(s => s.screen === 'play' && !s.paused, 'capital P resumes');
  await page.evaluate(() => dispatchEvent(new Event('pagehide'))); await wait(s => s.paused || s.screen === 'paused', 'putting the page away pauses');
  if (g.menu) { await page.click(g.menu); await wait(s => s.screen === 'menu', 'back on the menu'); }
  if (g.sound && g.soundOnMenu) await toggleSound();
  // A setting write must keep every seeded field. Only the named run counters may advance.
  const kept = await page.evaluate(keys => Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)])), Object.keys(g.seeds));
  for (const [k, v] of Object.entries(g.seeds)) {
    if (k === g.soundKey && g.sound) { assert.equal(kept[k], g.soundOff); continue; }
    if (k === g.saveKey || g.changed?.[k]) {
      const expected = JSON.parse(v), actual = JSON.parse(kept[k]);
      if (k === g.saveKey && g.sound) expected.sound = false;
      for (const [field, delta] of Object.entries(g.changed?.[k] ?? {})) expected[field] += delta;
      assert.deepEqual(actual, expected, `old save: ${k} kept after play and setting write`);
    } else assert.equal(kept[k], v, `old save: ${k} kept`);
  }
  await page.reload(); await until(page, g.state, 'game script after reload');
  await readyRenderer(page, g);
  assert.deepEqual(await page.evaluate(keys => Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)])), Object.keys(kept)), kept, 'reload keeps every seeded key');
  assert.equal(await page.evaluate(() => localStorage.getItem('notes.k')), 'check', 'tester link kept');
  await play();
  if (g.startsOnBoard) await g.touch(page, { finger, until, sleep });
  assert.equal(await page.evaluate(() => window.audioLog.made), g.sound ? 0 : 1, 'sound choice survives reload');
  if (g.music) assert.equal(await page.textContent(g.music.button), g.music.off, 'music: off survives reload');
  await pause();
  if (g.menu) await page.click(g.menu);
  // A page's own extra steps after the shared part (Harvest: Share today after a daily morning).
  if (g.after) await g.after(page, { until, sleep, base });
}

// The joystick's numbers: 55 px of travel is full speed, a dead zone of 0.15 of that, and a 70 px leash that drags the origin.
async function stickNumbers(page) {
  const input = () => page.evaluate(() => window.__ant.input), near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} is not ${b}`);
  await finger(page, '#c', [['pointerdown', 150, 400], ['pointermove', 155, 400]]);
  assert.deepEqual(await input(), { x: 0, y: 0 }, 'stick: inside the dead zone does nothing');
  await finger(page, '#c', [['pointermove', 150, 409]]); near((await input()).y, 9 / 55, 'stick: just outside the dead zone');
  await finger(page, '#c', [['pointermove', 177.5, 400]]); near((await input()).x, 0.5, 'stick: half of 55 px is half speed');
  await finger(page, '#c', [['pointermove', 250, 400]]); near((await input()).x, 70 / 55, 'stick: the leash holds the origin 70 px behind');
  await finger(page, '#c', [['pointermove', 200, 400]]); near((await input()).x, 20 / 55, 'stick: the origin moved with the leash');
  await finger(page, '#c', [['pointerup', 200, 400]]); assert.deepEqual(await input(), { x: 0, y: 0 }, 'stick: lifting the finger stops');
}
// Lantern's relative drag: boat travel is finger travel times the gain (1.3), in river units; after a pause, a 12 px dead zone, then a re-anchor.
async function dragNumbers(page) {
  const state = () => page.evaluate(() => window.lanternState()), near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} is not ${b}`);
  await page.evaluate(() => { const s = window.lanternSim(); s.safe = 60; s.light = 1; }); // no blow or dark ends the run, or moves the anchor, mid-check
  // The boat moves every frame, so read where it was at touch-down in the same task as the touch.
  const moved = await page.evaluate(() => { const x = window.lanternState().x, c = document.querySelector('#c'), ev = (type, cx) => c.dispatchEvent(new PointerEvent(type, { pointerId: 8, pointerType: 'touch', isPrimary: true, clientX: cx, clientY: 400, pressure: 0.5, bubbles: true }));
    ev('pointerdown', 200); ev('pointermove', 180); const t = window.lanternState().target; ev('pointerup', 180); return t - x; });
  let st = await state(); const u = st.unit; near(moved, -20 / u * 1.3, 'drag: gain 1.3'); // to the left: earlier checks steered right, so the bank is far on this side
  await finger(page, '#pause', [['pointerdown', 0, 0]]); st = await state(); assert.ok(st.paused);
  await finger(page, '#c', [['pointerdown', 200, 400], ['pointermove', 189, 400]]); assert.equal((await state()).target, st.x, 'drag: 11 px after a pause does not steer');
  // Round seven: the resume shows the still river for a moment first. Round eight: a slide of 12 px during it ends it and re-anchors
  // where the finger is, so the boat does not jump.
  await finger(page, '#c', [['pointermove', 187, 400]]); assert.equal((await state()).target, st.x, 'drag: the slide that ends the look does not move the boat');
  await until(page, () => !window.lanternState().paused, 'the look at the river ends', 3000);
  await finger(page, '#c', [['pointermove', 186, 400]]); const after = await state(), t13 = after.target;
  assert.ok(Math.abs(t13 - after.x) < 0.01, 'drag: leaving the dead zone re-anchors, it does not jump'); // a jump of 14 px would be about 0.04
  await finger(page, '#c', [['pointermove', 176, 400]]); near((await state()).target - t13, -10 / u * 1.3, 'drag: steers from the re-anchor');
  await finger(page, '#c', [['pointercancel', 176, 400], ['pointermove', 140, 400]]); near((await state()).target - t13, -10 / u * 1.3, 'drag: a cancelled finger no longer steers');
}


// Zoom for menus and text, none on the play surface (WCAG 1.4.4, kit/zoom.js playZoom, 2026-11-30). The viewport does not cap the
// scale; every visible control and line of text can be pinched (its touch-action and every ancestor's allow pinch-zoom); the play
// surface (a canvas) is at none; no visible element is left at auto (double-tap zoom); a pinch on the surface is cancelled, one on a
// control is not; a double tap's default is cancelled. surface null (2026-12-02): a page with no play surface, all of it zooms.
// Since 2026-12-02 every game page in this check is held to this (noZoom() is no longer called).
async function zoomable(page, surface = 'canvas') {
  const r = await page.evaluate(surface => {
    const pinch = el => { for (let e = el; e; e = e.parentElement) { const t = getComputedStyle(e).touchAction; if (!(t === 'auto' || t === 'manipulation' || t.includes('pinch-zoom'))) return false; } return true; };
    const seen = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
    const target = el => getComputedStyle(el).pointerEvents !== 'none'; // a touch passes through it to what is under it
    const play = surface ? [...document.querySelectorAll(surface)] : [];
    const text = [...document.querySelectorAll('body button, body a, body p, body h1, body h2, body h3, body label')].filter(el => seen(el) && target(el) && !(surface && el.closest(surface)));
    const loose = [...document.querySelectorAll('body *')].filter(el => seen(el) && getComputedStyle(el).touchAction === 'auto').map(el => el.id || el.tagName);
    const gesture = el => { const ev = new Event('gesturestart', { bubbles: true, cancelable: true }); el.dispatchEvent(ev); return ev.defaultPrevented; };
    const ev = new MouseEvent('dblclick', { bubbles: true, cancelable: true }); document.body.dispatchEvent(ev);
    return { meta: document.querySelector('meta[name=viewport]').content, surfaces: play.map(el => getComputedStyle(el).touchAction), stuck: text.filter(el => !pinch(el)).map(el => el.id || el.tagName + ':' + el.textContent.trim().slice(0, 20)),
      texts: text.length, loose, surfaceStops: play.length ? gesture(play[0]) : null, textStops: text.length ? gesture(text[0]) : null, cancelled: ev.defaultPrevented };
  }, surface);
  assert.doesNotMatch(r.meta, /maximum-scale|user-scalable/, 'zoom: the viewport does not cap the scale');
  if (surface) assert.ok(r.surfaces.length && r.surfaces.every(t => t === 'none'), `zoom: the play surface is at touch-action none (${r.surfaces})`);
  assert.ok(r.texts > 0, 'zoom: some menu text or control is on screen'); assert.deepEqual(r.stuck, [], 'zoom: menus and text can be pinched');
  assert.deepEqual(r.loose, [], 'zoom: no visible element at touch-action auto (double-tap zoom)');
  if (surface) assert.equal(r.surfaceStops, true, 'zoom: a pinch on the play surface is cancelled');
  assert.equal(r.textStops, false, 'zoom: a pinch on a menu is not cancelled');
  assert.ok(r.cancelled, 'zoom: a double tap does not zoom');
}
function observeHintTiming({ board, start, result, selector = '.kit-hint' }) {
  let eligible, shown;
  const observer = new MutationObserver(() => {
    const hint = document.querySelector(selector);
    if ((board && hint) || (result && document.querySelector(result))) eligible ??= performance.now();
    if (hint?.classList.contains('on')) {
      shown = performance.now();
      observer.disconnect();
    }
  });
  if (start) document.querySelector(start).addEventListener('click', () => { eligible = performance.now(); }, { capture: true, once: true });
  observer.observe(board ? document : document.body, { childList: !!board, attributes: true, attributeFilter: ['class'], subtree: true });
  window.checkHintDelay = () => shown - eligible;
}

// The first-time help (kit/hint.js). On a fresh save: not on the menu, not before the delay, shown after it, hidden while the
// pause card covers the game, and a real press on it reaches the game (it never takes input). The press ends it for good and
// writes its key. A returning player (the game's own save, or the hint's key alone) never sees it. With reduced motion it stands
// still with words. g: path, play (the button that starts a run), resume (the pause card's button), key, delay, moved (did the
// press reach the game), alive (keep the run going while the check waits), legacy (a save in the game's existing format).
async function hinted(page, g) {
  if (g.prepare) await g.prepare(page);
  const selector = g.selector ?? '.kit-hint';
  const visible = `${selector}.on`;
  const timing = g.timing && { ...g.timing, selector };
  const checkIdle = !timing || timing.checkIdle; // Kitchen times the first appearance and still checks for a late hint on idle screens.
  // These boards start counting at launch. Observe the mounted hint before navigation can finish.
  if (timing?.board) await page.addInitScript(observeHintTiming, timing);
  const on = () => page.locator(visible).count().then(Boolean);
  const waitOn = (what, ms) => until(page, sel => !!document.querySelector(sel), what, ms, visible);
  // Leave the game first: a game may save as its page goes away (Ant Promotion does), which would make this player a returning one.
  const fresh = async (seed = {}) => {
    await page.goto(`${base}/notes/button.js`);
    await page.evaluate(seed => { localStorage.clear(); for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v); }, { ...g.seed, ...seed });
    await page.goto(`${base}${g.path}`);
    await readyRenderer(page, g);
    await page.waitForSelector(g.play);
  };
  const play = async () => {
    if (g.start) await g.start(page, { finger, until });
    else if (!g.timing?.board) await page.click(g.play);
    if (g.alive) await page.evaluate(g.alive);
  };
  const idle = async ms => { for (let t = 0; t < ms; t += 500) { if (g.alive) await page.evaluate(g.alive); await sleep(500); } };
  await fresh();
  if (checkIdle) await sleep(g.delay + 500);
  if (!g.timing?.board) {
    assert.equal(await on(), false, 'hint: hidden before the tutorial starts');
    if (timing) await page.evaluate(observeHintTiming, timing);
  }
  await play();
  if (!g.timing) { await sleep(g.delay / 2); assert.equal(await on(), false, 'hint: not before the delay'); }
  await waitOn('hint: shown after the delay', g.delay + 8000); // CI's software WebGL draws lantern-3d at a few frames a second
  // The kit can count up to 250 ms from the frame just before the start action.
  if (g.timing) assert.ok(await page.evaluate(() => window.checkHintDelay()) >= g.delay - 250, 'hint: not before the delay');
  if (shots && g.timing) await until(page, sel => {
    const hint = document.querySelector(sel);
    return hint && getComputedStyle(hint).opacity === '1';
  }, 'hint: entrance animation finished', 8000, visible);
  await shot(page, 'hint');
  const label = page.locator(`${selector} .label`).first();
  const knob = page.locator(`${selector} ${g.point ?? '.knob'}`).first();
  assert.equal(await label.evaluate(el => getComputedStyle(el).display), 'none', 'hint: no words while it moves');
  if (!g.timing?.result && !g.noAutoPause) {
    await page.evaluate(() => dispatchEvent(new Event('blur')));
    if (g.waitHintState) await until(page, sel => !document.querySelector(sel), 'hint: hidden under the pause card', 8000, visible);
    else { await sleep(200); assert.equal(await on(), false, 'hint: hidden under the pause card'); }
    if (g.resumeWith) await g.resumeWith(page); else await page.click(g.resume);
    await waitOn('hint: back after resume (a tap on a card is not play input)', 2000);
  }
  if (g.alive) await page.evaluate(g.alive);
  if (g.input) {
    assert.equal(await knob.evaluate(el => getComputedStyle(el).pointerEvents), 'none', 'hint: the overlay lets input through');
    await g.input(page, { finger, until, knob });
  } else {
    // A real press where the knob is: the page's own hit test says the game is under it, and the game moves.
    const { x, y, top } = await knob.evaluate(el => { const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, top: document.elementFromPoint(x, y)?.id }; });
    assert.equal(top, (g.canvas ?? '#c').slice(1), 'hint: the game canvas is what a finger on the hint touches');
    const before = await page.evaluate(g.before ?? (() => null));
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 40, y, { steps: 4 });
    if (g.releaseInput) await page.mouse.up();
    if (g.waitInput) await until(page, g.moved, 'hint: a press on the hint reaches the game', 8000, before);
    else assert.ok(await page.evaluate(g.moved, before), 'hint: a press on the hint reaches the game');
    if (!g.releaseInput) await page.mouse.up();
  }
  assert.equal(await page.locator(selector).count(), 0, 'hint: gone on the first input');
  assert.equal(await page.evaluate(k => localStorage.getItem(k), g.key), '1', 'hint: the player is remembered');
  if (checkIdle) { await idle(g.delay + 500); assert.equal(await on(), false, 'hint: does not come back'); }
  // Returning players.
  for (const [seed, what] of [[g.legacy, 'a save in the game\'s existing format'], [{ [g.key]: '1' }, 'the hint\'s own key']]) {
    if (!seed) continue;
    await fresh(seed); await play();
    if (g.timing) assert.equal(await page.locator(selector).count(), 0, `hint: not installed for a returning player (${what})`);
    if (checkIdle) { await idle(g.delay + 1000); assert.equal(await on(), false, `hint: never shown to a returning player (${what})`); }
  }
  // Reduced motion: a still copy with words.
  await page.emulateMedia({ reducedMotion: 'reduce' }); await fresh(); await play();
  await waitOn('hint: shown with reduced motion', g.delay + 8000);
  const pose = () => knob.evaluate(el => getComputedStyle(el).transform);
  const p0 = await pose();
  if (timing) await observeFrames(page, 400); else await sleep(400);
  assert.equal(await pose(), p0, 'hint: still with reduced motion'); assert.equal(await label.evaluate(el => getComputedStyle(el).display), 'block', 'hint: words with reduced motion');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}
// Lantern's first minute (2026-11-27): a player with no save is asked nothing; the first tap on Play is night 1 in play, with no
// tutorial question on the screen (#tutorNo stays hidden) and no tutorial running.
async function startedAtOnce(page) {
  const st = await page.evaluate(() => ({ ...window.lanternState(), question: !!document.getElementById('tutorNo')?.getClientRects().length }));
  assert.deepEqual([st.playing, st.screen, st.tutor, st.question], [true, 'play', -1, false], 'the first tap on Play starts the night, with no tutorial question');
}
// A prototype with ?auto=1: its scripted play presses the real buttons and leaves the outcome on <body data-auto>.
async function autoRun(page, slug, want) {
  await page.goto(`${base}/${slug}/?labRunSource=agent`); await page.evaluate(LAB_LOCAL);
  await page.goto(`${base}/${slug}/?auto=1&labRunSource=agent`);
  try { await page.waitForFunction(() => document.body.dataset.auto, null, { timeout: 120000 }); } catch { throw new Error('scripted play did not finish in two minutes'); }
  assert.equal(await page.evaluate(() => document.body.dataset.auto), want, 'scripted play ends as expected');
}
// A game that follows the house layout: #play on the menu, #pause in play, a state hook with `screen`, and a save blob.
async function started(page, slug, hook, toMenu, zoom, store = {}) {
  const wait = async (fn, what) => { try { await page.waitForFunction(fn, hook, { timeout: 8000 }); } catch { throw new Error(`timed out waiting for: ${what}`); } };
  // A pause button may listen for the finger going down, so send that before the click.
  const tap = sel => page.evaluate(sel => { const el = document.querySelector(sel); el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', bubbles: true, cancelable: true })); el.click(); }, sel);
  await page.goto(`${base}/${slug}/?labRunSource=agent`); await page.evaluate(LAB_LOCAL);
  await page.evaluate(store => { for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v); }, store); await page.reload();
  await wait(hook => window[hook]?.().screen === 'menu', 'menu');
  if (zoom !== undefined) await zoomable(page, zoom);
  assert.equal(await page.evaluate(() => window.audioLog?.made ?? 0), 0, 'no audio before a touch');
  await page.click('#play'); await wait(hook => window[hook]().screen !== 'menu', 'a run starts');
  await tap('#pause'); await wait(hook => window[hook]().paused === true, 'pause');
  await page.click(toMenu); await wait(hook => window[hook]().screen === 'menu', 'back on the menu');
  // The record is compressed before it is sent, so wait for it; then confirm no second run follows.
  for (let i = 0; i < 80 && !(labRuns(page, slug).length && labSent(page).some(r => r.game === slug && r.kind === 'events')); i++) await sleep(100);
  await sleep(300);
  const runs = labRuns(page, slug);
  assert.equal(labSent(page).filter(r => r.game === slug && r.kind === 'events').length, 1, 'one events record for the dashboard');
  assert.equal(runs.length, 1, 'one run sent'); assert.equal(runs[0].data.outcome, 'left'); assert.equal(runs[0].runSource, 'agent', 'labRunSource=agent marks the record');
}

// On night 50, Wind can push the idle boat into the bank before Playwright can click Pause.
// Play creates the sim synchronously. Protect it before the first frame, even on a slow renderer.
async function playToPause(page) {
  await page.$eval('#play', b => b.addEventListener('click', () => { window.lanternSim().safe = 99; }, { once: true }));
  await page.click('#play');
  await until(page, () => window.lanternState().playing, 'a stretched night');
}

const GAMES = {
  // Thumb Duel, playing a friend by link. The match between two phones is experiments/duel/link-check.mjs; here, one
  // phone: the menu choice, a four-letter code, and with the room unreachable while the site answers, "could not open the
  // room", why, and the bot, in English and Turkish. The saves are untouched.
  async 'duel friend'(page) {
    const save = { v: 1, sound: true, matches: 4, friend: { side: 1, run: 2, best: 3 }, solo: { easy: { won: 2, run: 1, best: 2 }, medium: { won: 1, run: 0, best: 1 }, hard: { won: 0, run: 0, best: 0 } } };
    let tries = 0;
    await page.routeWebSocket(/\/lab-api\/room\/duel\/[A-Z]{4}\?k=[a-z0-9]{16,40}$/, ws => { tries++; ws.close({ code: 1011 }); });
    // The site itself answers (this server has no built kit/build.json), so the reason is the live connection: kit/room-trouble.js.
    await page.route('**/kit/build.json', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    const says = (text, what) => page.waitForFunction(t => document.getElementById('fStatus').textContent === t, text, { timeout: 8000 })
      .catch(async () => assert.equal(await page.locator('#fStatus').textContent(), text, what));
    await page.goto(`${base}/duel/?lang=en`);
    await page.evaluate(v => localStorage.setItem('duel-save', v), JSON.stringify(save)); await page.reload();
    await until(page, () => window.duelState?.().screen === 'menu', 'duel menu');
    assert.equal(await page.locator('#toFriend').textContent(), 'Play a friend');
    await page.click('#toFriend');
    await until(page, () => window.duelState().link?.role === 'host', 'a room is opened');
    const code = await page.locator('#fCode').textContent();
    assert.match(code, /^[A-Z]{4}$/, 'a four-letter code'); assert.equal((await page.evaluate(() => window.duelState().link.code)), code);
    await until(page, () => window.duelState().link.state === 'failed', 'the unreachable room gives up', 15000);
    assert.equal(tries, 4, 'the first try and three more before giving up');
    await says('Could not open the room. The page loads, but the live connection does not. This network or browser may be blocking it.', 'the host reads why');
    await page.click('#fBot'); await until(page, () => window.duelState().screen === 'solo' && window.duelState().link === null, 'the bot is offered');
    await page.goto(`${base}/duel/?room=${code}&lang=tr`);
    await until(page, () => window.duelState?.().link?.role === 'guest', 'the link joins as the guest');
    assert.equal(await page.locator('#fJoin').inputValue(), code);
    await until(page, () => window.duelState().link.state === 'failed', 'the guest gives up too', 15000);
    await says('Oda açılamadı. Sayfa açılıyor ama canlı bağlantı kurulamıyor. Bu ağ veya tarayıcı engelliyor olabilir.', 'the guest reads why, in Turkish');
    assert.equal(await page.locator('#fBot').textContent(), 'Bota karşı oyna');
    await page.click('#fBack'); await until(page, () => window.duelState().screen === 'menu', 'back on the menu');
    await page.click('#toFriend'); await page.locator('#fJoin').pressSequentially('wx-yz'); assert.equal(await page.locator('#fJoin').inputValue(), 'WXYZ', 'a typed code is cleaned');
    await page.click('#fJoinGo'); await until(page, () => window.duelState().link?.role === 'guest' && window.duelState().link.code === 'WXYZ', 'a typed code joins as the guest');
    await page.click('#fBack'); await until(page, () => window.duelState().screen === 'menu' && window.duelState().link === null, 'back on the menu again');
    assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('duel-save'))), save, 'the saves are untouched');
  },
  async kit(page) {
    await page.goto(`${base}/kit/`);
    await until(page, () => window.kitResults, 'self-test');
    const bad = (await page.evaluate(() => window.kitResults)).filter(r => !r.ok).map(r => r.name);
    assert.deepEqual(bad, [], 'kit self-test');
    await page.setViewportSize({ width: 390, height: 1000 });
    await page.goto(`${base}/small/wild-pour/?mark=2&lang=tr&from=small`);
    const mark = page.locator('#menu .kit-home-small + .kit-mark');
    await mark.waitFor({ state: 'visible' });
    assert.equal(await mark.textContent(), 'bir pocket picnic oyunu');
    assert.equal(await mark.getAttribute('aria-hidden'), null);
    assert.equal(await mark.locator(':scope > span').getAttribute('aria-hidden'), 'true');
    assert.equal(await page.locator('#menu .kit-mark, #end .kit-mark').count(), 2);
    assert.equal(await page.locator('a.kit-mark').count(), 0);
    await page.setViewportSize({ width: 844, height: 390 });
    await mark.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 390, height: 1000 });
    await mark.waitFor({ state: 'visible' });
  },
  async lantern(page) {
    const ABILITY = ['boost', 'slow', 'size', 'magnet', 'flare', 'heart', 'shield'];
    const state = () => page.evaluate(() => window.lanternState());
    // Since the owner's note of 2026-11-29 the first tap on an owned thing uses it or switches it and marks it chosen; a second tap
    // shows it on the whole screen. On a thing already chosen, the button under its pack switches it.
    const pick = async (page, id) => { // switches an ability, crash or victory: round nine, a first tap on one that is on only chooses it, and the button under its pack switches it off
      const [again, on] = await page.$eval(`[data-item="${id}"]`, b => [b.classList.contains('chosen'), b.classList.contains('worn')]);
      if (!again) await page.click(`[data-item="${id}"]`);
      if (again || on) await page.click(`[data-switch="${id}"]`);
      assert.equal((await state()).looking, '', `a switch on ${id} shows nothing`);
    };
    const audioLog = () => page.evaluate(() => window.audioLog);
    const saved = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('lantern-')).map(k => [k, localStorage.getItem(k)])));
    // A save in the format players already have.
    await page.goto(`${base}/lantern/`);
    await page.evaluate(LAB_LOCAL);
    await page.evaluate(() => { localStorage.setItem('lantern:set:river', 'classic'); localStorage.setItem('lantern-night', '3'); localStorage.setItem('lantern-bank', '120'); localStorage.setItem('lantern-owned', '["red"]'); localStorage.setItem('lantern-worn', '{"boat":"red"}'); localStorage.setItem('lantern-best-3', '40'); localStorage.setItem('lantern-best-endless', '55'); localStorage.setItem('lantern-best-tower', '4'); localStorage.setItem('lantern-stats', '{"red":1}'); localStorage.setItem('lantern-off', '[]'); localStorage.setItem('lantern-best-level', '0'); localStorage.setItem('lantern-tower-at', '1'); localStorage.setItem('lantern-rebirths', '0'); localStorage.setItem('lantern-crash', '[]'); localStorage.setItem('lantern-hint', '1'); localStorage.setItem('notes.k', 'check'); localStorage.removeItem('lantern-start'); }); // the first visit above wrote a new player's lantern-start; this save is from before that key
    await page.evaluate(() => { localStorage.setItem('lantern:set:outline', '1'); localStorage.setItem('lantern:set:haptics', '1'); });
    await page.reload();
    // One drawing error must not freeze the game: the next frame is asked for before this one draws.
    page.context().faults.throws('lab check: one bad frame'); // the error below is meant, so it is not a page error
    const framesAfter = await page.evaluate(async () => {
      const C = CanvasRenderingContext2D.prototype, fill = C.fillRect; let thrown = false, n = 0;
      C.fillRect = function (...a) { if (!thrown) { thrown = true; throw new Error('lab check: one bad frame'); } return fill.apply(this, a); };
      for (let i = 0; i < 100 && !thrown; i++) await new Promise(done => setTimeout(done, 50)); C.fillRect = fill; // headless WebKit draws about two frames a second
      const raf = window.requestAnimationFrame; window.requestAnimationFrame = f => { n++; return raf(f); };
      for (let i = 0; i < 100 && !n; i++) await new Promise(done => setTimeout(done, 50)); window.requestAnimationFrame = raf; return thrown ? n : -1;
    });
    assert.ok(framesAfter > 0, `frames go on after a drawing error (${framesAfter})`);
    let st = await state();
    assert.equal(st.opened, 3, 'old save: opened night'); assert.equal(st.bank, 120, 'old save: bank'); assert.ok(st.owned.includes('red'), 'old save: owned'); assert.equal(st.worn.boat, 'red', 'old save: worn');
    assert.equal(await page.textContent('#play'), 'Play night 3'); assert.match(await page.textContent('#about'), /Best 40%/);
    assert.deepEqual(st.board.map(r => r.s), [55], 'old save: the endless best starts the leaderboard'); assert.deepEqual(st.winOn, []);
    assert.equal(st.start, 'boost', 'old save: a player from before lantern-start keeps Boost'); assert.ok(st.owned.includes('boost')); assert.equal((await saved())['lantern-start'], 'boost');
    // Settings (kit/settings.js, 2026-11-27): the river option's default was decided on the first visit above, when there was no save (gentle), and stays.
    // The save seeded above picks Classic, because the checks below end runs on the bank.
    { const set = await page.evaluate(() => window.lanternSet()); assert.equal(set.defaults.river, 'gentle', 'settings: a default decided once'); assert.equal(set.river, 'classic'); assert.deepEqual(set.changed, ['river'], 'settings: only the river differs from its default'); assert.equal(set.gain, 1.3); }
    await until(page, () => document.getElementById('notes-button'), 'notes button');
    await zoomable(page);
    // Play, steer by a relative drag, and a tap alone does not steer.
    assert.equal((await audioLog()).made, 0, 'no audio before the first tap');
    await page.click('#play'); st = await state();
    assert.equal((await audioLog()).made, 1, 'Play starts audio');
    assert.ok(st.playing && st.screen === 'play', 'play starts');
    const x0 = st.target;
    await finger(page, '#c', [['pointerdown', 40, 400], ['pointerup', 40, 400]]);
    assert.equal((await state()).target, x0, 'a tap does not steer');
    await finger(page, '#c', [['pointerdown', 200, 400], ['pointermove', 230, 400]]);
    assert.ok((await state()).target > x0, 'a drag to the right steers right');
    await finger(page, '#c', [['pointerup', 230, 400]]);
    // Pause by the button, resume by the card; pause when the page loses the screen.
    await finger(page, '#pause', [['pointerdown', 0, 0]]);
    st = await state(); assert.ok(st.paused && st.screen === 'card', 'pause button pauses');
    assert.equal((await audioLog()).suspend, 1, 'pause silences audio');
    await sleep(300); assert.equal((await state()).t, st.t, 'time stands still while paused');
    await page.click('#go'); await until(page, () => !window.lanternState().paused, 'resume');
    const t1 = (await state()).t; await page.waitForFunction(t => window.lanternState().t > t, t1);
    await page.evaluate(() => dispatchEvent(new Event('blur')));
    assert.ok((await state()).paused, 'losing focus pauses');
    await page.keyboard.press('p'); await until(page, () => !window.lanternState().paused, 'P resumes, after the look at the river (round seven)', 3000);
    await page.evaluate(() => dispatchEvent(new Event('pagehide'))); assert.ok((await state()).paused, 'putting the page away pauses'); await page.keyboard.press('Escape'); await until(page, () => !window.lanternState().paused, 'Escape resumes', 3000);
    await dragNumbers(page); await finger(page, '#c', [['pointerup', 140, 400]]);
    assert.equal((await audioLog()).made, 1, 'one audio context for the whole run');
    // The run ends; its embers go to the bank and to storage.
    await page.evaluate(() => { const s = window.lanternSim(); s.taken = 7; s.hearts = 1; s.light = 0.0001; });
    await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'end card');
    st = await state(); assert.equal(st.bank, 127, 'embers banked'); assert.equal((await saved())['lantern-bank'], '127');
    // Shop: a pack costs 50 and gives one new thing, which is put on.
    await page.click('#toMenu'); await page.click('#toShop');
    await page.click('[data-pack="water"]'); st = await state();
    assert.equal(st.bank, 77, 'pack paid for'); assert.equal(st.owned.length, 6, 'pack gave one thing'); assert.notEqual(st.worn.water, 'blue', 'new thing is on');
    // Reload keeps all of it.
    await sleep(300); // let the purchase record leave before the reload
    const before = st; await page.reload(); st = await state();
    assert.equal(st.bank, before.bank); assert.deepEqual(st.owned.sort(), before.owned.sort()); assert.deepEqual(st.worn, before.worn); assert.equal(st.opened, 3);
    // Lab recording: the notice is on the menu, the ended run was sent with its outcome, the purchase rides with the next run.
    assert.ok((await page.textContent('#menu')).includes(NOTICE + ' Privacy'), 'the kit\'s recording notice is on the menu');
    let runs = labRuns(page, 'lantern'); assert.equal(runs.length, 2, 'the run and the purchase sent');
    assert.equal(runs[0].data.outcome, 'dark'); assert.equal(runs[0].data.summary.embers, 7); assert.equal(runs[0].data.start.night, 3);
    assert.ok(labSent(page).some(r => r.game === 'lantern' && r.kind === 'events' && r.runId === runs[0].runId), 'events record for the dashboard');
    // Without ?labRunSource=agent only a browser driven by automation (navigator.webdriver, as here) marks the run (lab-vy3).
    assert.equal(runs[0].runSource, (await page.evaluate(() => navigator.webdriver === true)) ? 'agent' : undefined, 'only the query or a driven browser marks a run as an agent run');
    await page.click('#play'); await page.evaluate(() => { const s = window.lanternSim(); s.light = 0.0001; });
    await until(page, () => !window.lanternState().playing, 'second run ends'); await sleep(300);
    runs = labRuns(page, 'lantern'); assert.equal(runs.length, 3); assert.equal(runs[1].data.outcome, 'between-runs');
    assert.equal(runs[1].data.events[0].type, 'buy', 'purchase recorded'); assert.equal(runs[1].data.events[0].data.pack, 'water'); assert.equal(runs[2].data.outcome, 'dark');
    // The switch on the pause card turns recording off for this origin and drops the player id; nothing more is sent.
    await until(page, () => window.lanternState().screen === 'card', 'end card'); await page.click('#go');
    await finger(page, '#pause', [['pointerdown', 0, 0]]); await until(page, () => window.lanternState().paused, 'paused');
    await page.uncheck('.lab-toggle input');
    assert.equal(await page.evaluate(() => localStorage.getItem('hf-lab-recording-off')), '1'); assert.equal(await page.evaluate(() => localStorage.getItem('hf-lab-player')), null);
    await page.click('#go'); await page.evaluate(() => { window.lanternSim().light = 0.0001; }); await until(page, () => !window.lanternState().playing, 'third run ends'); await sleep(300);
    assert.equal(labRuns(page, 'lantern').length, 3, 'nothing is sent while recording is off');
    await page.reload(); await page.click('#play'); await finger(page, '#pause', [['pointerdown', 0, 0]]);
    assert.equal(await page.isChecked('.lab-toggle input'), false, 'the switch stays off after a reload');
    // Round eighteen-A: stats are easy steps on the Modifiers sheet, so the shop sells none and points there. lantern-stats keeps its format.
    await page.click('#toMenu'); await page.click('#toShop');
    // Round twenty-two (changed on purpose; owner: "Remove the stats notice in shop and from How it works"): no word of stats there.
    assert.doesNotMatch(await page.textContent('#packs'), /Stats are on the Modifiers sheet now/, 'the shop no longer says where the stats went');
    assert.equal(await page.locator('#packs [data-stat]').count(), 0, 'the shop sells no stat');
    // Tester tools show only where the notes button is (a tester's browser).
    const bank0 = (await state()).bank; await page.click('[data-test="embers"]'); assert.equal((await state()).bank, bank0 + 500, 'tester tool adds embers');
    // An ability switched off stays owned and is kept out of the river; the choice is saved under lantern-off.
    await pick(page, 'boost'); assert.equal((await saved())['lantern-off'], '["boost"]'); assert.ok((await state()).owned.includes('boost'), 'switched off, still owned');
    await page.click('.back'); assert.equal(await page.textContent('#ready'), '', 'no bought stats wait on the menu');
    await page.click('#play'); st = await state(); assert.ok(!st.on.includes('boost'), 'a switched-off ability is not in the river');
    await page.evaluate(() => { window.lanternSim().light = 0.0001; }); await until(page, () => !window.lanternState().playing, 'run ends');
    await until(page, () => window.lanternState().screen === 'card', 'end card'); await page.click('#toMenu');
    // Tower of 50 levels (2026-11-23): after a level, climb on or stop; the best level is kept under lantern-best-level.
    // The next climb goes on where the last left off, saved under lantern-tower-at (note #73); a new climb from level 1 is one tap.
    await page.click('#toModes'); await page.evaluate(RETIRED_ROW); assert.equal(await page.isVisible('#tower'), true); assert.equal(await page.isVisible('#anew'), false); await page.click('#tower'); assert.equal((await state()).climb, 1, 'a first climb starts at level 1');
    await page.evaluate(() => { const s = window.lanternSim(); s.y = 77.9; s.safe = 99; }); await until(page, () => window.lanternState().screen === 'card', 'level card', 12000);
    assert.match(await page.textContent('#title'), /Level 1 cleared/); assert.equal(await page.textContent('#toMenu'), 'Stop'); assert.equal((await saved())['lantern-best-level'], '1'); assert.equal((await saved())['lantern-tower-at'], '2');
    await page.click('#go'); st = await state(); assert.equal(st.climb, 2, 'climb on goes to level 2'); assert.ok(st.playing);
    await page.evaluate(() => { window.lanternSim().light = 0.0001; }); await until(page, () => window.lanternState().screen === 'card', 'lost card');
    assert.match(await page.textContent('#line'), /Levels cleared: 1 of 50\. Your climb goes on from level 2/); assert.equal(await page.textContent('#go'), 'Try level 2 again');
    await page.click('#go'); assert.equal((await state()).climb, 2, 'after a loss the level is tried again');
    await finger(page, '#pause', [['pointerdown', 0, 0]]); await page.click('#toMenu'); assert.match(await page.textContent('#tower'), /go on at level 2/);
    await page.click('#toModes'); await page.evaluate(RETIRED_ROW); await page.click('#tower'); assert.equal((await state()).climb, 2, 'the menu climb goes on at level 2');
    // A lost level is tried again three floors below the floor reached, saved under lantern-tower-floor (note #142).
    const fromFloor = () => page.evaluate(() => { const s = window.lanternSim(); return { floor: Math.floor(window.lanternState().progress * 10), clear: s.rocks.every(k => k.y0 > s.y + 1.5), climb: s.climb }; });
    await page.evaluate(() => { const s = window.lanternSim(); s.y = 7 * 7.8 + 0.5; s.rocks = []; s.next = s.y + 2; }); await sleep(300);
    await page.evaluate(() => { window.lanternSim().light = 0.0001; }); await until(page, () => window.lanternState().screen === 'card', 'lost card on floor 7');
    assert.match(await page.textContent('#line'), /goes on from level 2, floor 4: three floors below floor 7/); assert.equal(await page.textContent('#go'), 'Try again from floor 4'); assert.equal((await saved())['lantern-tower-floor'], '4');
    await page.click('#go'); assert.deepEqual(await fromFloor(), { floor: 4, clear: true, climb: 2 }, 'the try starts on floor 4 with open water ahead');
    await finger(page, '#pause', [['pointerdown', 0, 0]]); await page.click('#toMenu'); assert.match(await page.textContent('#tower'), /go on at level 2, floor 4/);
    await page.click('#toModes'); await page.evaluate(RETIRED_ROW); await page.click('#tower'); assert.deepEqual(await fromFloor(), { floor: 4, clear: true, climb: 2 }, 'the menu climb starts on floor 4 too');
    await finger(page, '#pause', [['pointerdown', 0, 0]]); await page.click('#toMenu');
    await page.click('#toModes'); await page.evaluate(RETIRED_ROW); await page.click('#anew'); assert.equal((await state()).screen, 'modes', 'one tap on new climb only asks'); assert.equal((await saved())['lantern-tower-at'], '2');
    await page.click('#anew'); assert.equal((await state()).climb, 1, 'a new climb starts at level 1'); assert.equal((await saved())['lantern-tower-at'], '1'); assert.equal((await saved())['lantern-tower-floor'], '0'); assert.equal((await fromFloor()).floor, 0, 'a new climb starts at the bottom');
    await finger(page, '#pause', [['pointerdown', 0, 0]]); await page.click('#toMenu'); await page.click('#toModes'); assert.equal(await page.isVisible('#anew'), false); await page.click('#modes .back');
    // Sector 2 (note #73): level 50 cleared opens 50 more levels, numbered 51 to 100 inside and shown as "sector 2, level N".
    await page.evaluate(() => { localStorage.setItem('lantern-tower-at', '50'); localStorage.setItem('lantern-tower-floor', '5'); }); await page.reload();
    await page.click('#toModes'); await page.evaluate(RETIRED_ROW); await page.click('#tower'); assert.equal((await state()).climb, 50);
    await page.evaluate(() => { const s = window.lanternSim(); s.y = 77.9; s.safe = 99; }); await until(page, () => window.lanternState().screen === 'card', 'sector card', 12000);
    assert.equal(await page.textContent('#title'), 'Sector 1 cleared'); assert.equal(await page.textContent('#go'), 'Climb on to sector 2'); assert.equal((await saved())['lantern-tower-floor'], '0', 'a cleared level clears the start floor');
    await page.click('#go'); assert.equal((await state()).climb, 51, 'sector 2 is climb 51');
    await page.evaluate(() => { window.lanternSim().light = 0.0001; }); await until(page, () => window.lanternState().screen === 'card', 'sector 2 lost card');
    assert.match(await page.textContent('#line'), /Levels cleared: 50 of 50\. Your climb goes on from sector 2, level 1/);
    await page.click('#toMenu'); assert.match(await page.textContent('#tower'), /go on at sector 2, level 1/);
    await page.click('#toModes'); await page.evaluate(RETIRED_ROW); await page.click('#anew'); await page.click('#anew'); await finger(page, '#pause', [['pointerdown', 0, 0]]); await page.click('#toMenu');
    // 50 nights (note #73): the tester tool opens them all; night 50 is the last.
    await page.click('#toShop'); await page.click('[data-test="nights"]'); await page.click('.back');
    assert.equal(await page.textContent('#play'), 'Play night 50'); assert.match(await page.textContent('#about'), /This is the last night/);
    await page.click('#less'); assert.doesNotMatch(await page.textContent('#about'), /last night/);
    // Rebirth (note #73): a goal until everything is found and all 50 nights are open; then two taps start over with 25% more embers for good.
    await page.click('#toShop'); assert.equal(await page.isVisible('#rebirth'), false, 'no rebirth before everything is found'); assert.match(await page.textContent('#packs'), /Find everything \(\d+ of 35\)/);
    await page.click('[data-test="all"]'); await page.click('[data-test="nights"]');
    await page.click('#rebirth'); assert.equal((await state()).reborn, 0, 'one tap is not a rebirth'); await page.click('#rebirth');
    st = await state(); assert.equal(st.reborn, 1); assert.equal(st.bank, 0); assert.equal(st.opened, 1);
    // A rebirth starts with one ability at random (note #122), saved under lantern-start and not in lantern-owned.
    assert.ok(ABILITY.includes(st.start), 'a random first ability'); assert.deepEqual(st.owned.sort(), ['amber', 'blue', 'oak', st.start].sort()); assert.equal((await saved())['lantern-start'], st.start);
    assert.equal((await saved())['lantern-rebirths'], '1'); assert.equal((await saved())['lantern-owned'], '[]'); assert.equal((await saved())['lantern-night'], '1');
    await page.click('.back'); assert.match(await page.textContent('#stars'), /★/);
    // Reborn nights run faster and pay more at dawn (answer to question #79).
    assert.match(await page.textContent('#about'), /Reborn night: 6% faster, \+10 embers at dawn/);
    await page.click('#play'); assert.equal(await page.evaluate(() => window.lanternSim().hard), 1.06, 'a reborn night runs 6% faster');
    // The force field (answer to question #72): a blue pickup pushes a rock out of the way for a few seconds; no heart is lost.
    await page.evaluate(() => { const s = window.lanternSim(); s.embers.push({ x: s.x, y: s.y, got: false, kind: 'shield' }); });
    await until(page, () => window.lanternState().field > 3, 'the force field is on');
    const pushed = await page.evaluate(() => { const s = window.lanternSim(), k = { x: s.x, x0: s.x, y: s.y + 0.02, y0: s.y + 0.02, rad: 0.03, kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false }; s.rocks.push(k); window.__rock = k; return [s.hearts, k.x0]; });
    await sleep(500); const after = await page.evaluate(() => [window.lanternSim().hearts, window.__rock.x0, window.lanternState().playing]);
    assert.equal(after[0], pushed[0], 'no heart lost inside the field'); assert.ok(Math.abs(after[1] - pushed[1]) > 0.03, 'the rock was pushed aside'); assert.ok(after[2], 'still playing');
    await page.evaluate(() => { const s = window.lanternSim(); s.taken = 4; s.light = 0.0001; s.warm = 0; });
    await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'reborn run ends'); assert.equal((await state()).bank, 5, '4 embers bank as 5 after one rebirth');
    await page.click('#toMenu'); await page.evaluate(() => localStorage.setItem('lantern-owned', '["red"]')); await page.reload(); // the look check below wears the red canoe
    // Two abilities at a time and the crash pack (note #75). lantern-off and lantern-crash are JSON lists of ids.
    await page.click('#toShop'); await page.click('[data-test="all"]');
    const abilitiesOn = async () => { const s = await saved(), off = JSON.parse(s['lantern-off'] || '[]'); return ABILITY.filter(k => !off.includes(k)); };
    assert.equal((await abilitiesOn()).length, 2, 'finding every ability leaves two on');
    const offOne = (await page.evaluate(() => JSON.parse(localStorage.getItem("lantern-off"))))[0];
    await pick(page, offOne); assert.match(await page.textContent('#got'), /Only 2 abilities at a time/); assert.equal((await abilitiesOn()).length, 2);
    for (const id of ['burst', 'freeze', 'ghost']) await pick(page, id);
    await pick(page, 'bolt'); assert.match(await page.textContent('#got'), /Only 3 crashes at a time/); assert.deepEqual(JSON.parse((await saved())['lantern-crash']), ['burst', 'freeze', 'ghost']);
    await pick(page, 'ghost'); await pick(page, 'freeze'); assert.deepEqual(JSON.parse((await saved())['lantern-crash']), ['burst']);
    // Round fifteen: a saved Classic river is no longer read, so this night is gentle and its reeds push the boat back; the bank breaks it
    // only on a classic river.
    await page.click('.back'); await page.click('#play'); await page.evaluate(() => { const s = window.lanternSim(); s.gentle = false; s.hearts = 1; s.shield = 0; s.safe = 0; s.x = 5; });
    await until(page, () => window.lanternState().crash === 'burst', 'a crash plays the crash switched on');
    await until(page, () => window.lanternState().screen === 'card', 'crash card'); await page.click('#toMenu');
    // The victory pack (note #96): up to three on, and dawn plays one of them. lantern-win is a JSON list of ids.
    await page.click('#toShop');
    for (const id of ['vfire', 'vlamp', 'vbird']) await pick(page, id);
    await pick(page, 'vbow'); assert.match(await page.textContent('#got'), /Only 3 victories at a time/); assert.deepEqual(JSON.parse((await saved())['lantern-win']), ['vfire', 'vlamp', 'vbird']);
    await pick(page, 'vlamp'); await pick(page, 'vbird'); assert.deepEqual(JSON.parse((await saved())['lantern-win']), ['vfire']);
    await page.click('.back'); await page.click('#play'); await page.evaluate(() => { const s = window.lanternSim(); s.safe = 99; s.bonus = 1000; });
    await until(page, () => window.lanternState().win === 'vfire', 'dawn plays the victory switched on');
    await until(page, () => window.lanternState().screen === 'card', 'dawn card'); await page.click('#toMenu');
    // The leaderboard on this phone (note #96): a name, and an endless run that beats the best goes to the top. Nothing of it is sent.
    await sleep(400); await page.evaluate(() => localStorage.removeItem('hf-lab-recording-off')); await page.reload(); // recording back on, so the check below can see what is sent
    const sentBefore = labSent(page).length;
    // The shared board (workers/lab-ai) is played by a stand-in here. mode: ok answers, 401 and html are bad answers, hang never answers.
    const posts = [], starts = [], kept = new Map([['zed', { n: 'Zed', s: 99999 }]]); let mode = 'ok';
    // The week's co-op river (kit/river.js): the menu shows its line to everyone; a run's distance is sent only by a player who shares.
    await until(page, () => /This week's river: 41 of 100 km · 7 players/.test(document.querySelector('#riverLine').textContent) && !document.querySelector('#riverLine').hidden, 'the menu shows the week\'s river');
    assert.equal(await page.locator('#riverLine .lamp.on').count(), 4, 'four of ten lanterns lit at 41.5%');
    const rivers = []; await page.route('**/lab-api/river', route => { const r = route.request(); if (r.method() === 'POST') rivers.push(r.postDataJSON()); return route.fallback(); });
    const listed = () => [...kept.values()].sort((x, y) => y.s - x.s);
    await page.route('**/lab-api/board/lantern', async route => {
      const r = route.request();
      if (mode === 'hang') return;
      if (mode === '401') { // meant, so this request's own network errors are not page errors
        page.context().faults.request(r, 401);
        return route.fulfill({ status: 401, contentType: 'application/json', body: '{"rows":[{"n":"Bad","s":5}]}' });
      }
      if (mode === 'html') return route.fulfill({ status: 200, contentType: 'text/html', body: '<html>not found</html>' });
      if (r.method() !== 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rows: listed() }) });
      const b = r.postDataJSON(); if (b.start) { starts.push(b); return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
      posts.push(b); if (b.remove) kept.delete(b.id); else kept.set(b.id, { n: b.n, s: Math.max(b.s, kept.get(b.id)?.s ?? 0) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ place: b.remove ? 0 : listed().indexOf(kept.get(b.id)) + 1, rows: listed() }) });
    });
    await page.click('#toBoard'); await until(page, () => window.lanternState().shared >= 0, 'the shared board answers'); await page.click('#tabPhone'); assert.equal(await page.isVisible('#name'), true); assert.match(await page.textContent('#rows'), /^1No name55/);
    await page.fill('#name', ' Rio <b>river</b>'); assert.equal((await saved())['lantern-name'], 'Rio <b>river</b', 'the name is trimmed and kept to 16 characters');
    await page.keyboard.press('p'); assert.equal((await state()).screen, 'board', 'typing P in the name does not pause or play');
    await page.click('#boardPlay'); assert.equal((await state()).endless, true);
    await page.evaluate(() => { const s = window.lanternSim(); s.extra = 900; s.light = 0.0001; s.warm = 0; });
    await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'endless run ends');
    assert.match(await page.textContent('#line'), /Number 1 on this device's leaderboard/);
    st = await state(); assert.equal(st.board.length, 2); assert.equal(st.board[0].n, 'Rio <b>river</b'); assert.ok(st.board[0].s >= 900);
    assert.equal(await page.isVisible('#ask'), true, 'the card asks once about showing scores to everyone'); assert.equal(await page.inputValue('#askName'), 'Rio <b>river</b'); assert.equal((await saved())['lantern-share'], undefined, 'a name alone is not a yes');
    await page.click('#toMenu'); await page.click('#toBoard'); await until(page, () => window.lanternState().shared >= 0, 'the shared board answers'); await page.click('#tabPhone');
    assert.equal(await page.locator('#rows li.me .n').textContent(), 'Rio <b>river</b', 'the name is shown as text'); assert.equal(await page.locator('#rows b').count(), 0, 'no markup from the name');
    await sleep(300); const sent = labSent(page).slice(sentBefore); assert.ok(sent.some(r => r.kind === 'run' && r.data.summary?.score >= 900), 'the endless run was recorded');
    assert.ok(!JSON.stringify(sent).includes('Rio'), 'the name is not sent to the lab');
    // The shared board. That run sent nothing: sharing is off until the player says yes (note #155); the card asks once. Every bad answer leaves the phone's own board.
    assert.equal(posts.length, 0, 'no score is sent before the player says yes'); await page.click('#board .back');
    const openBoard = async () => { const n = (await state()).asked; await page.click('#toBoard'); await until(page, n => window.lanternState().asked > n, 'the shared board answered or was given up', 9000, n); };
    for (const m of ['401', 'html', 'hang']) {
      mode = m; await openBoard(); st = await state(); assert.equal(st.shared, -1, `${m}: no shared rows`); assert.equal(await page.isVisible('#tabs'), false, `${m}: no tabs`); assert.equal(await page.isVisible('#share') && !(await page.isChecked('#share')), true, `${m}: the tick shows, unticked (round fourteen: the choice is always on the Leaderboard)`);
      assert.match(await page.textContent('#rows'), /Rio/, `${m}: the phone's board shows`); assert.match(await page.textContent('#boardHint'), /only when you choose to share/); await page.click('#board .back');
    }
    mode = 'ok'; await openBoard(); assert.equal(await page.isVisible('#tabs'), true, 'tabs when the shared board answers'); assert.match(await page.textContent('#rows'), /Zed/, 'all players come first');
    // The daily board's stand-in (Today's river, below). Stopping sharing posts a removal to it too.
    const dposts = [], dstarts = [], dkept = new Map([['day', { n: 'Day', s: 77777 }], ['bot:careful', { n: 'Careful bot', s: 99999, b: 1 }]]), dlisted = () => [...dkept.values()].sort((x, y) => y.s - x.s); // a bot row (b: 1) as the server writes them
    await page.route('**/lab-api/board/lantern-daily', async route => {
      const r = route.request(); if (r.method() !== 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rows: dlisted() }) });
      const b = r.postDataJSON(); if (b.start) { dstarts.push(b); return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
      dposts.push(b); if (b.remove) dkept.delete(b.id); else dkept.set(b.id, { n: b.n, s: Math.max(b.s, dkept.get(b.id)?.s ?? 0) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ place: b.remove ? 0 : dlisted().filter(r => !r.b).indexOf(dkept.get(b.id)) + 1, rows: dlisted() }) }); // a place counts people only
    });
    await page.click('#tabAll'); assert.match(await page.textContent('#rows'), /Zed99999/); assert.doesNotMatch(await page.textContent('#rows'), /Rio/); assert.match(await page.textContent('#shareNote'), /A tick sends .*your name and score after each endless or today's run, a signal when any run starts, and how far your boat went/);
    // The yes sends nothing by itself. A score goes up with a run ticket: the page tells the server when a sharing player's endless run starts.
    assert.equal(starts.length, 0, 'no ticket is asked for before the yes');
    await page.check('#share'); await until(page, () => /From now on each endless run goes up on the endless board/.test(document.querySelector('#shareNote').textContent), 'the tick is kept'); await sleep(300);
    assert.equal(posts.length, 0, 'the yes sends no old score'); assert.equal(starts.length, 0); assert.equal((await saved())['lantern-share'], '1'); assert.equal(await page.isChecked('#share'), true);
    await page.click('#boardPlay'); await until(page, () => window.lanternState().playing, 'the run starts'); for (let i = 0; i < 40 && starts.length < 1; i++) await sleep(50);
    assert.equal(starts.length, 1, 'the run asks for a ticket'); assert.deepEqual(Object.keys(starts[0]).sort(), ['r', 'start']); assert.match(starts[0].r, /^[A-Za-z0-9-]{20,64}$/);
    await page.evaluate(() => { const s = window.lanternSim(); s.extra = 40; s.light = 0.0001; s.warm = 0; s.y += 2; }); // 20 m more, so the run has a distance for the river
    await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'second endless run ends');
    await until(page, () => /of all players/.test(document.querySelector('#sub').textContent), 'the card says the place among all players'); await page.click('#toMenu');
    assert.equal(posts.length, 1, 'after one yes, a run is sent by itself'); assert.deepEqual(Object.keys(posts[0]).sort(), ['id', 'n', 'r', 's'], 'only the id, the name, the score and the run ticket are sent');
    for (let i = 0; i < 40 && rivers.length < 2; i++) await sleep(50);
    assert.equal(rivers.length, 2, 'a sharing player\'s run takes a river ticket and adds its distance, and only after the yes'); assert.deepEqual(Object.keys(rivers[0]).sort(), ['r', 'start']); assert.deepEqual(Object.keys(rivers[1]).sort(), ['id', 'm', 'r'], 'only the board id, the ticket and the metres');
    assert.equal(rivers[1].r, rivers[0].r); assert.notEqual(rivers[0].r, starts[0].r, 'the river ticket is its own'); assert.equal(rivers[1].id, posts[0].id); assert.ok(Number.isInteger(rivers[1].m) && rivers[1].m > 0, 'whole metres');
    assert.equal(posts[0].n, 'Rio <b>river</b'); assert.ok(posts[0].s < 900, 'the run, not the old best'); assert.match(posts[0].id, /^[A-Za-z0-9-]{20,64}$/); assert.equal(posts[0].r, starts[0].r); assert.notEqual(posts[0].r, posts[0].id);
    await openBoard(); await page.click('#tabAll'); assert.match(await page.textContent('#rows li.me'), /^2Rio/); assert.equal(await page.locator('#rows b').count(), 0, 'no markup from a shared name');
    await page.uncheck('#share'); for (let i = 0; i < 40 && posts.length < 2; i++) await sleep(50);
    assert.deepEqual(posts[1], { id: posts[0].id, remove: true }, 'stop sharing takes the row away'); assert.equal((await saved())['lantern-share'], ''); assert.equal((await saved())['lantern-board-id'], '');
    await until(page, () => !/Rio/.test(document.querySelector('#rows').textContent), 'the row is gone'); assert.ok(!JSON.stringify(labSent(page)).includes(posts[0].id), 'the board id is not sent to the lab');
    // A no is kept: the next run asks nothing and sends nothing. Yes on the card (a player who has not chosen) sends nothing yet: that run had no ticket.
    const endlessRun = async () => { await page.evaluate(() => { const s = window.lanternSim(); s.extra = 30; s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'an endless run ends'); };
    await page.click('#boardPlay'); await endlessRun(); await sleep(300); assert.equal(await page.isVisible('#ask'), false, 'no second question after a no'); assert.equal((await saved())['lantern-asked'], '1', 'one question shown so far'); assert.equal(posts.length, 2, 'nothing is sent after a no'); assert.equal(starts.length, 1, 'and no ticket is asked for'); await page.click('#toMenu');
    await page.evaluate(() => { localStorage.removeItem('lantern-share'); localStorage.removeItem('lantern-board-id'); localStorage.removeItem('lantern-name'); }); await page.reload();
    await page.click('#endless'); await endlessRun(); assert.equal(await page.isVisible('#askYes'), true); await page.click('#askYes'); assert.match(await page.textContent('#askNote'), /Type a name first/); assert.equal(posts.length, 2, 'no name, nothing sent');
    await page.fill('#askName', 'Rio'); await page.click('#askYes'); await until(page, () => /Your next run goes up/.test(document.querySelector('#sub').textContent), 'the card says the next run goes up'); assert.equal(posts.length, 2); assert.equal(starts.length, 1); assert.equal(await page.isVisible('#ask'), false); assert.equal((await saved())['lantern-share'], '1');
    await page.click('#toMenu'); await openBoard(); await page.uncheck('#share'); for (let i = 0; i < 40 && posts.length < 3; i++) await sleep(50); assert.equal(posts.length, 3); await page.click('#board .back');
    await page.evaluate(() => localStorage.setItem('lantern-name', 'Rio <b>river</b')); // as the lines below expect
    // Today's river: the same seed for the whole UTC day, its own shared board, and nothing on the endless boards.
    const d0 = dposts.length; assert.ok(dposts.every(b => b.remove === true), 'only removals reached the daily board so far');
    const rows0 = (await state()).board.length, best0 = (await saved())['lantern-best-endless'], seedNow = () => page.evaluate(() => window.lanternSim().seed);
    await page.click('#daily'); assert.equal((await state()).screen, 'dayStart', 'today\'s river opens on its start card'); await page.click('#dayStartGo'); assert.equal((await state()).daily, true, 'daily on from the menu'); const seed1 = await seedNow(); await endlessRun();
    assert.match(await page.textContent('#line'), /Today's river: your best today is \d+/); assert.equal(dposts.length - d0 + dstarts.length, 0, 'not sharing: nothing is sent');
    const kept1 = JSON.parse((await saved())['lantern-daily']); assert.match(kept1.d, /^\d{4}-\d\d-\d\d$/); assert.ok(kept1.s >= 30);
    assert.equal((await state()).board.length, rows0, 'a daily run stays off the phone\'s endless board'); assert.equal((await saved())['lantern-best-endless'], best0);
    await page.click('#go'); assert.equal(await seedNow(), seed1, 'the same river again'); assert.equal((await state()).daily, true, 'daily kept on play again'); await endlessRun(); await page.click('#toMenu');
    await page.click('#endless'); assert.notEqual(await seedNow(), seed1, 'the endless river is a new river'); assert.equal((await state()).daily, false);
    await page.evaluate(() => { const s = window.lanternSim(); s.t = -1; s.extra = 0; s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'a run of 0 ends'); await page.click('#toMenu'); // 0 stays off the board
    await openBoard(); await page.check('#share'); await page.click('#tabDay'); await until(page, () => /Day77777/.test(document.querySelector('#rows').textContent), 'today\'s board'); assert.match(await page.textContent('#boardHint'), /same river for every player/);
    assert.equal(await page.textContent('#rows li.bot .bot-tag'), 'bot', 'a bot row carries a tag'); assert.equal(await page.textContent('#rows li.bot .k'), '', 'and no number'); assert.equal(await page.textContent('#rows li:not(.bot) .k'), '1', 'people are numbered among people'); assert.equal(await page.locator('#rows li.note').count(), 0);
    // Friends' clubs (kit/club.js): a phone in a club sends the daily score there after the public board took it, and stop sharing takes it off.
    const cposts = [], CLUBK = 'abcdefghijklmnopqrstuvwx';
    await page.route('**/lab-api/club/**', route => { cposts.push({ path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() }); return route.fulfill({ status: 200, contentType: 'application/json', body: '{"kept":["RAVEN234"],"gone":[],"ok":true}' }); });
    await page.evaluate(k => localStorage.setItem('kit:clubs', JSON.stringify({ v: 1, list: [{ c: 'RAVEN234', k, n: 'Crew' }] })), CLUBK);
    const mainSent = posts.length; await page.click('#boardPlay'); assert.equal((await state()).daily, true, 'daily on from the Today tab'); assert.equal(await seedNow(), seed1); for (let i = 0; i < 40 && dstarts.length < 1; i++) await sleep(50);
    await endlessRun(); await until(page, () => /Number 2 today among all players/.test(document.querySelector('#sub').textContent), 'the place on today\'s board');
    assert.equal(dposts.length, d0 + 1); assert.equal(dposts[d0].r, dstarts[0].r); assert.equal(posts.length, mainSent, 'nothing goes to the endless board');
    for (let i = 0; i < 40 && cposts.length < 1; i++) await sleep(50);
    assert.deepEqual(cposts, [{ path: '/lab-api/club/score', body: { g: 'lantern-daily', id: dposts[d0].id, n: dposts[d0].n, s: dposts[d0].s, r: dposts[d0].r, c: [['RAVEN234', CLUBK]] } }], 'the daily score goes to the club, once, with the public ticket');
    await page.click('#toMenu'); await openBoard(); await page.uncheck('#share'); for (let i = 0; i < 40 && dposts.length < d0 + 2; i++) await sleep(50);
    assert.deepEqual(dposts[d0 + 1], { id: dposts[d0].id, remove: true }, 'stop sharing takes the row off today\'s board too'); await page.click('#board .back');
    for (let i = 0; i < 40 && cposts.length < 2; i++) await sleep(50);
    assert.deepEqual(cposts[1], { path: '/lab-api/club/remove', body: { id: dposts[d0].id, c: ['RAVEN234'] } }, 'and off the club');
    await page.unroute('**/lab-api/club/**'); await page.evaluate(() => localStorage.removeItem('kit:clubs'));
    // Review 2026-12-07 (lab-ai F20, F18): a run over the boards' 100,000 ceiling goes up as 100,000, not refused; and a river ticket
    // whose answer was lost (the stand-in keeps it, then drops the answer), then a first finish that fails, still adds the metres once.
    {
      const lost = [], tries = [];
      const riverLoss = route => { const r = route.request(); if (r.method() !== 'POST') return route.fallback(); const b = r.postDataJSON(); if (b.start) { lost.push(b.r); return route.abort('aborted'); } tries.push(b); return tries.length === 1 ? route.abort('aborted') : route.fallback(); };
      await page.route('**/lab-api/river', riverLoss);
      const sent0 = posts.length, rivers0 = rivers.length;
      await openBoard(); await page.check('#share'); await page.click('#tabAll'); await page.click('#boardPlay'); await until(page, () => window.lanternState().playing && !window.lanternState().daily, 'an endless run starts');
      for (let i = 0; i < 40 && lost.length < 1; i++) await sleep(50);
      await page.evaluate(() => { const s = window.lanternSim(); s.extra = 150000; s.light = 0.0001; s.warm = 0; s.y += 2; });
      await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the long endless run ends');
      for (let i = 0; i < 300 && (posts.length === sent0 || rivers.length === rivers0); i++) await sleep(50);
      assert.equal(posts.length, sent0 + 1); assert.equal(posts[sent0].s, 100000, 'over 100,000 goes up as 100,000');
      assert.equal(lost.length, 1); assert.equal(tries.length, 2, 'the finish is sent though the ticket\'s answer was lost, and once more after a failed try');
      assert.deepEqual(rivers.slice(rivers0).map(b => b.r), [lost[0]], 'the metres reach the river once, with the ticket');
      await page.unroute('**/lab-api/river', riverLoss); await page.click('#toMenu');
      await openBoard(); await page.uncheck('#share'); for (let i = 0; i < 40 && posts.length < sent0 + 2; i++) await sleep(50); assert.equal(posts[sent0 + 1].remove, true); await page.click('#board .back');
    }
    dkept.delete('day'); await openBoard(); await page.click('#tabDay'); await until(page, () => /No one yet today\. Beat the bots\./.test(document.querySelector('#rows').textContent), 'only bots on today\'s board: the note'); assert.match(await page.textContent('#rows'), /Careful bot/); await page.click('#board .back');
    await page.unroute('**/lab-api/board/lantern-daily');
    await page.unroute('**/lab-api/board/lantern');
    assert.equal(rivers.filter(b => b.start).length, 2, 'river tickets only for the two runs played while sharing (endless, then today\'s river)'); assert.ok(rivers.every(b => !('n' in b)), 'no name goes to the river'); await page.unroute('**/lab-api/river');
    // The Music switch (the score from the lab's Lantern Song): on at first, kept when turned off, and the same setting in Settings and on the
    // card. Round fifteen moved it off the menu (owner: "Move the music button out of the main menu").
    const musicRow = v => `#setRows [data-setting="music"] [data-value="${v}"]`;
    assert.equal((await state()).music, true); assert.equal(await page.locator('#menu button.music').count(), 0, 'no music button on the menu');
    await page.click('#toSettings'); await page.click(musicRow('0')); assert.equal((await state()).music, false); assert.equal((await saved())['lantern-music'], '0'); assert.equal(await page.textContent('#card button.music'), 'Music: off'); await page.click('#settings .back');
    await page.reload(); assert.equal((await state()).music, false, 'off is kept'); await page.click('#toSettings'); await page.click(musicRow('1')); assert.equal((await saved())['lantern-music'], '1'); assert.equal((await state()).music, true); await page.click('#settings .back');
    // The ember melody (kit/music.js, 2026-11-24): with the music on, each ember plays the next note of the night's melody, on the score's
    // sixteenth grid when the audio clock runs; the end card says how much of the melody was played.
    await page.click('#play'); await page.evaluate(() => { const s = window.lanternSim(); s.safe = 60; s.light = 1; });
    // An ember taken before the audio clock runs plays no note (kit/music.js), so wait for the clock where it runs (Chromium);
    // without this the first ember raced the clock's start and the check failed about one run in three, on main as well.
    if (page.context().browser().browserType().name() === 'chromium') await until(page, () => window.lanternMusic?.()?.ctx === 'running', 'the audio clock runs after Play');
    for (let i = 0; i < 4; i++) { await page.evaluate(() => { const s = window.lanternSim(); s.embers.push({ x: s.x, y: s.y + 0.02, got: false, kind: 'ember' }); }); await until(page, n => window.lanternMusic().played > n, 'an ember is taken', 10000, i); }
    const tune = await page.evaluate(() => window.lanternMusic()), embers = tune.log.filter(l => l.kind === 'ember'), ticks = tune.log.filter(l => l.kind === 'walk' || l.kind === 'pad' || l.kind === 'bass');
    if (page.context().browser().browserType().name() === 'chromium') { assert.equal(tune.ctx, 'running', 'the audio clock runs after Play'); assert.equal(embers.length, 4, 'four embers, four melody notes'); }
    if (tune.ctx === 'running' && ticks.length) { const a = ticks[0].at - ticks[0].step * tune.STEP; assert.ok(embers.length >= 1 && embers.every(l => { const g = (l.at - a) / tune.HALF; return Math.abs(g - Math.round(g)) < 1e-3; }), `ember notes on the sixteenth grid (${embers.length})`); }
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 0; s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'end card after the melody');
    // The melody share repeated the embers row and players could not read it (2026-12-01): the card no longer shows it; the lab record keeps melodyPct.
    assert.equal(await page.locator('#resultMelody').count(), 0, 'no melody row on the card'); assert.doesNotMatch(await page.textContent('#resultDetails'), /Melody/); await page.click('#toMenu');
    await sleep(400); await page.reload(); st = await state(); assert.equal(st.name, 'Rio <b>river</b'); assert.equal(st.board.length, 6, 'the board is kept') // 6 with the long run of the F20 check above;
    await page.evaluate(() => localStorage.setItem('hf-lab-recording-off', '1')); await page.reload(); // recording off again, as the steps below expect
    // Views (notes #158, #159): 2D, 3D and first person, saved under lantern-view.
    assert.equal((await state()).view, '2d', 'a save without lantern-view is 2D'); assert.equal((await saved())['lantern-view'], undefined);
    // ?view=3d (the lab's old ripples address, with its own query joined by the Worker) opens this visit in 3D and saves nothing.
    await page.goto(`${base}/lantern/?view=3d&x=1`); await until(page, () => window.lanternState().view === '3d' && window.lanternState().viewReady, '?view=3d opens 3D', 20000);
    assert.equal((await saved())['lantern-view'], undefined, '?view=3d does not change the saved view');
    await page.goto(`${base}/lantern/`); assert.equal((await state()).view, '2d', 'without ?view the saved view (2D) comes back');
    await page.click('#toSettings'); await page.click('#toView');
    await withViewAbort(page, async () => {
      await page.click('[data-view="3d"]');
      await until(page, () => !document.querySelector('#controls .viewNote').hidden, 'a failed 3D load says so');
      assert.equal((await state()).view, '2d', 'no 3D: the river stays 2D');
    });
    await page.reload(); await page.click('#toSettings'); await page.click('#toView'); await page.click('[data-view="3d"]'); await until(page, () => window.lanternState().view === '3d' && window.lanternState().viewReady, '3D starts', 20000); assert.equal((await saved())['lantern-view'], '3d');
    assert.ok(await page.isEnabled('[data-steer="tilt"]'), 'tilt is offered in 3D');
    await page.click('#controls .back'); await page.click('#settings .back');
    await page.click('#play'); await page.evaluate(() => { const s = window.lanternSim(); s.safe = 60; s.light = 1; }); const v0 = (await state()).target;
    await finger(page, '#c', [['pointerdown', 200, 400], ['pointermove', 215, 400]]); assert.ok((await state()).target > v0, '3D steers by a drag'); await finger(page, '#c', [['pointerup', 215, 400]]);
    await finger(page, '#pause', [['pointerdown', 0, 0]]); await page.click('#pauseControls');
    await page.click('[data-view="first"]'); assert.equal((await state()).view, 'first'); assert.equal((await saved())['lantern-view'], 'first');
    assert.equal((await state()).steering, 'slide', 'the new view preserves the steering choice');
    await page.click('[data-steer="press"]'); await page.click('#controls .back'); assert.equal((await state()).screen, 'card');
    await page.click('#go'); await page.evaluate(() => { const s = window.lanternSim(); s.safe = 60; s.light = 1; });
    await until(page, () => !window.lanternState().paused, 'the look at the river ends (round seven): a press during it does not steer', 3000);
    for (const [x, sign] of [[40, -1], [340, 1]]) {
      await page.evaluate(() => { const s = window.lanternSim(); s.x = 0.5; s.rocks = []; s.safe = 60; }); await finger(page, '#c', [['pointerdown', x, 600]]);
      await until(page, g => Math.sign(window.lanternState().x - 0.5) === g && Math.abs(window.lanternState().x - 0.5) > 0.02, `a press steers (${sign})`, 8000, sign); await finger(page, '#c', [['pointerup', x, 600]]); await sleep(400);
    }
    await finger(page, '#c', [['pointerdown', 100, 600]]); await finger(page, '#c', [['pointermove', 300, 600]]); await until(page, () => window.lanternState().target < window.lanternState().x + 1e-6, 'a press that slides stays a press on the side it began'); await finger(page, '#c', [['pointerup', 300, 600]]);
    // Note #203: a short press is a small step, the boat stops when the finger lifts, a held press does not cross into the bank, and leaning the phone steers.
    const calm = () => page.evaluate(() => { const s = window.lanternSim(); s.rocks = []; s.safe = 0; s.light = 1; s.x = window.lanternCentre(); });
    const presses = await page.evaluate(() => window.lanternTicks([[8, 1], [30, 0]])); assert.ok(presses.step > 0.002 && presses.step < 0.05, `a short press is a small step (${presses.step})`); assert.ok(presses.last < 0.002, `the boat stops after the finger lifts (${presses.last})`);
    const held = await page.evaluate(() => window.lanternTicks([[240, 1]])); assert.equal(held.hearts, 0, 'a held press does not push the boat into the bank');
    assert.equal((await saved())['lantern-steer'], 'press');
    await page.reload(); await until(page, () => window.lanternState().view === 'first', 'the view is kept');
    assert.equal((await state()).steering, 'press', 'the steering is kept');
    await page.click('#toSettings'); await page.click('#toView');
    await page.click('[data-view="2d"]'); assert.equal((await state()).view, '2d');
    await page.click('[data-steer="slide"]'); assert.equal((await saved())['lantern-steer'], 'slide');
    await page.click('#controls .back'); await page.click('#settings .back');
    // A look on the whole screen (notes #73 and #112; owner, 2026-11-29): the first tap on an owned boat wears it; a second tap shows it
    // and hides every button; a tap brings the shop back. Showing changes no save.
    await page.click('#toShop'); await page.click('[data-item="red"]'); st = await state();
    assert.equal(st.looking, '', 'the first tap shows nothing'); assert.equal(st.worn.boat, 'red', 'the first tap wears the boat'); assert.equal(await page.isDisabled('[data-switch="red"]'), true, 'Use it is greyed on the boat in use');
    const wornSave = await saved(); await page.click('[data-item="red"]'); st = await state();
    assert.equal(st.looking, 'boat'); assert.equal(st.peek, 'red'); assert.equal(await page.isVisible('#shop'), false, 'the shop hides'); assert.equal(await page.isVisible('#notes-button'), false, 'the notes button hides');
    const y0 = (await state()).y; await page.waitForFunction(y => window.lanternSim().y > y + 0.05, y0);
    await page.click('#look'); st = await state(); assert.equal(st.looking, ''); assert.equal(st.screen, 'shop'); assert.equal(await page.isVisible('#shop'), true, 'the shop comes back');
    assert.deepEqual(await saved(), wornSave, 'showing the boat changes no save');
    // Crashes, victories and abilities play on the whole screen (note #112), over and over, change nothing and send nothing.
    for (const [id, field] of [['bolt', 'crash'], ['vbow', 'win']]) {
      await page.locator(`[data-item="${id}"]`).scrollIntoViewIfNeeded(); await page.click(`[data-item="${id}"]`); assert.equal(await page.isVisible('#shop'), true, `the first tap on ${id} switches it and shows nothing`);
      await sleep(300); const before = await saved(), sent = labSent(page).length; await page.locator(`[data-item="${id}"]`).scrollIntoViewIfNeeded(); const top = await page.evaluate(() => document.getElementById('shopList').scrollTop);
      await page.click(`[data-item="${id}"]`); assert.equal(await page.isVisible('#shop'), false, `the second tap shows ${id}`);
      await until(page, x => window.lanternState()[x[1]] === x[0], `${id} plays in the shop`, 4000, [id, field]);
      await until(page, x => window.lanternState()[x[1]] !== x[0], `${id} ends`, 5000, [id, field]); await until(page, x => window.lanternState()[x[1]] === x[0], `${id} plays again`, 5000, [id, field]);
      await page.click('#look'); st = await state(); assert.equal(st.crash, null, 'no wreck is left after a look'); assert.equal(st.win, null);
      assert.deepEqual(await saved(), before, 'showing changes no save'); assert.equal(labSent(page).length, sent, 'showing sends nothing'); assert.ok(Math.abs(await page.evaluate(() => document.getElementById('shopList').scrollTop) - top) < 2, 'the shop comes back where it was');
    }
    // Each ability is shown doing its work (note #123): staged on a short real river, by the clock. Nothing is saved or sent. The first
    // tap switches it (or says only two can be on); the second shows it.
    for (const [id, done, what] of [
      ['boost', () => window.lanternSim().boost > 0 && window.lanternSim().y > 2.1, 'boost: taken, and the boat passes the rock in its path'],
      ['slow', () => window.lanternSim().slow > 0, 'slow water taken'],
      ['size', () => window.lanternSim().size > 0 && !window.lanternSim().big, 'a smaller boat'],
      ['magnet', () => window.lanternSim().taken >= 3, 'the magnet pulls embers that were out of reach'],
      ['flare', () => window.lanternSim().flare > 0 && window.lanternSim().light === 1, 'the flare fills a low flame'],
      ['shield', () => window.lanternSim().rocks.some(k => k.pushed), 'the force field pushes a rock aside'],
      ['heart', () => window.__hearts2 && window.lanternSim().hearts === 1 && !window.lanternSim().over, 'the heart is taken, then takes the hit'],
    ]) {
      await page.evaluate(() => { window.__hearts2 = false; });
      await page.locator(`[data-item="${id}"]`).scrollIntoViewIfNeeded(); await page.click(`[data-item="${id}"]`); assert.equal((await state()).looking, '', `the first tap on ${id} shows nothing`);
      await sleep(300); const saves0 = await saved(), sent0 = labSent(page).length;
      await page.locator(`[data-item="${id}"]`).scrollIntoViewIfNeeded(); await page.click(`[data-item="${id}"]`);
      assert.equal((await state()).scene, id); if (id === 'flare') assert.ok((await state()).light < 0.3, 'the flare starts on a low flame');
      if (id === 'heart') await until(page, () => (window.__hearts2 = window.__hearts2 || window.lanternSim().hearts === 2), 'the heart is taken', 6000);
      await until(page, done, what, 8000); await page.click('#look');
      assert.deepEqual(await saved(), saves0, `showing ${id} changes no save`); assert.equal(labSent(page).length, sent0, `showing ${id} sends nothing`);
    }
    // Lantern Spark, a mode inside Lantern (modes/spark.js). The deep link opens it; the lab page's save carries over once; it is drawn
    // flat; a second finger, Space and the button strike sparks; embers go to the bank; nothing else of Lantern's save changes; no board call.
    {
      await page.evaluate(() => { localStorage.setItem('lantern-spark:save', JSON.stringify({ v: 1, best: 3, stars: { 1: 2, 2: 1 }, played: 4 })); localStorage.setItem('lantern-view', '3d'); });
      const before = await saved(), board = []; const spy = r => { if (r.url().includes('/lab-api/board')) board.push(r.url()); }; page.on('request', spy);
      await page.goto(`${base}/lantern/?mode=spark&old=1`);
      await until(page, () => window.lanternState().screen === 'mode' && window.lanternMode(), 'the deep link opens Spark');
      let m = await page.evaluate(() => window.lanternMode());
      assert.equal(m.best, 3, 'the lab save carries over: best'); assert.deepEqual(m.stars, { 1: 2, 2: 1 }, 'the lab save carries over: stars');
      assert.equal((await state()).view, '2d', 'Spark is drawn flat');
      assert.deepEqual(await page.$$eval('#modePanel .nights button', bs => bs.map(b => b.disabled)), [false, false, false, true, true, true], 'nights 1 to 3 open');
      await page.click('#modePlay');
      await until(page, () => window.lanternState().screen === 'play' && window.lanternMode().tin === 8, 'a Spark run');
      assert.ok(await page.isVisible('#sparkBtn'), 'the spark button shows in a run');
      await page.evaluate(() => { window.lanternSim().safe = 1e9; }); // no blow while the check works, so the stars below are certain
      const touch = (type, id, x) => page.evaluate(([type, id, x]) => document.getElementById('c').dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: innerHeight * 0.7, bubbles: true, cancelable: true })), [type, id, x]);
      const aim = (await state()).target;
      await touch('pointerdown', 1, 195); await touch('pointerdown', 2, 300); await touch('pointermove', 2, 380);
      await until(page, () => window.lanternMode().used === 1, 'a second finger strikes a spark (counted on the next tick)'); assert.equal((await state()).target, aim, 'the second finger does not steer');
      await touch('pointerup', 2, 380); await touch('pointerup', 1, 195);
      await page.keyboard.press(' '); await until(page, () => window.lanternMode().used === 2, 'Space strikes a spark');
      await page.click('#sparkBtn'); await until(page, () => window.lanternMode().used === 3, 'the button strikes a spark');
      await page.keyboard.press('p'); assert.ok((await state()).paused, 'P pauses Spark');
      assert.match(await page.textContent('#line'), /^Spark, night 3, Dawn \d+%\.$/); assert.ok(await page.evaluate(() => document.getElementById('pauseControls').hidden), 'Spark keeps its own controls');
      await page.keyboard.press('p'); await until(page, () => !window.lanternState().paused, 'P resumes Spark, after the look at the river (round seven)', 3000);
      await page.evaluate(() => { const e = window.lanternSpark(), s = e.s; s.rocks = []; s.embers = [{ x: s.x, y: s.y + 0.02, got: false }]; s.bonus = e.cf.length * 78 - s.y - 0.05; }); // an ember just ahead, then dawn
      await until(page, () => window.lanternState().screen === 'card', 'the end card', 12000);
      const sim = await page.evaluate(() => ({ taken: window.lanternSim().taken, banked: window.lanternSim().banked, over: window.lanternSim().over }));
      assert.equal(sim.over, 'dawn'); assert.ok(sim.taken >= 1, 'an ember taken in Spark');
      assert.match(await page.textContent('#title'), /^Dawn ★★★$/, 'three stars: dawn, no blow, 6 sparks left'); assert.equal(await page.textContent('#go'), 'Play night 4');
      const after = await saved(), mine = JSON.parse(after['lantern-mode-spark:save']);
      assert.deepEqual(mine, { v: 1, best: 4, stars: { 1: 2, 2: 1, 3: 3 }, played: 1 }, 'Spark keeps its own save');
      assert.equal(after['lantern-spark:save'], before['lantern-spark:save'], 'the lab save is never written');
      assert.equal(Number(after['lantern-bank']), Number(before['lantern-bank'] ?? 0) + sim.banked, 'embers taken in Spark go to the bank');
      for (const k of Object.keys(before)) if (!['lantern-bank', 'lantern-intro'].includes(k)) assert.equal(after[k], before[k], `Spark leaves ${k} as it was`);
      assert.ok(JSON.parse(after['lantern-intro'] ?? '[]').includes('spark'), 'Spark adds itself to lantern-intro (its one-line intro is said once)');
      assert.deepEqual(Object.keys(after).filter(k => !(k in before)).sort(), ['lantern-mode-spark:save', 'lantern-mode-spark:spark'], 'Spark writes only its own new keys');
      await page.click('#toMenu'); assert.equal((await state()).screen, 'mode', 'Menu goes back to the Spark card');
      await page.click('#mode .back'); assert.equal((await state()).screen, 'menu'); assert.equal(await page.evaluate(() => window.lanternMode()), null, 'leaving Spark turns it off');
      page.off('request', spy); assert.deepEqual(board, [], 'Spark never calls the shared board');
      await page.evaluate(v => { if (v === undefined) localStorage.removeItem('lantern-view'); else localStorage.setItem('lantern-view', v); }, before['lantern-view'] === '3d' ? undefined : before['lantern-view']);
      await page.goto(`${base}/lantern/`); await until(page, () => document.getElementById('notes-button'), 'notes button'); await page.click('#toShop'); // back where the erase below starts
    }
    // Lantern Tide, a mode inside Lantern (modes/tide.js). The deep link opens it; the lab page's save opens stage 2 once; it is drawn
    // flat on the page's own river; fast water holds the flame; the end card says why a run ended and the best so far; embers go to
    // the bank; nothing else of Lantern's save changes; no board call.
    {
      await page.evaluate(() => { localStorage.setItem('lantern-tide:night', '2'); localStorage.setItem('lantern-view', '3d'); });
      const before = await saved(), board = []; const spy = r => { if (r.url().includes('/lab-api/board')) board.push(r.url()); }; page.on('request', spy);
      await page.goto(`${base}/lantern/?mode=tide&old=1`);
      await until(page, () => window.lanternState().screen === 'mode' && window.lanternMode()?.id === 'tide', 'the deep link opens Tide');
      assert.equal((await page.evaluate(() => window.lanternMode())).best, 2, 'the lab save opens stage 2');
      assert.equal((await state()).view, '2d', 'Tide is drawn flat');
      assert.deepEqual(await page.$$eval('#modePanel .nights button', bs => bs.map(b => b.disabled)), [false, false, true, true, true], 'stages 1 and 2 open');
      await page.click('#modePlay');
      await until(page, () => window.lanternState().screen === 'play' && window.lanternMode().stage === 2, 'a Tide run on stage 2');
      await page.evaluate(() => { window.lanternSim().safe = 1e9; }); // no blow while the check works
      // Hold the boat in the channel: the water there is fast, and the flame burns at a twentieth of the slack-water rate.
      await page.evaluate(async () => { const sim = await import('/lantern/modes/tide-sim.js?v=9'); window.__hold = setInterval(() => { const e = window.lanternSpark(); if (!e || e.s.over) return; const s = e.s; s.x = sim.centre(s, s.y) + sim.half(s, s.y) * sim.jet(e, s.y, s.t); }, 16); });
      await until(page, () => window.lanternMode().rush > 0.8, 'the channel is fast water');
      const l0 = (await state()).light; await sleep(1500); const l1 = (await state()).light;
      assert.ok(l0 - l1 < 0.12 * 1.5 * 0.5, `in the channel the flame holds (${l0.toFixed(3)} to ${l1.toFixed(3)} in 1.5 s)`);
      await page.keyboard.press('p'); assert.ok((await state()).paused, 'P pauses Tide');
      assert.match(await page.textContent('#line'), /^Tide 2, Dawn \d+%\.$/); assert.ok(await page.evaluate(() => document.getElementById('pauseControls').hidden), 'Tide keeps its own controls');
      await page.keyboard.press('p');
      await page.evaluate(() => { const s = window.lanternSim(); s.rocks = []; s.embers = [{ x: s.x, y: s.y + 0.02, got: false, kind: 'ember' }]; s.bonus = 78 - s.y - 0.05; }); // an ember just ahead, then dawn
      await until(page, () => window.lanternState().screen === 'card', 'the end card', 12000);
      const sim = await page.evaluate(() => ({ taken: window.lanternSim().taken, banked: window.lanternSim().banked, over: window.lanternSim().over }));
      assert.equal(sim.over, 'dawn'); assert.ok(sim.taken >= 1, 'an ember taken in Tide');
      assert.match(await page.textContent('#title'), /^Dawn ★★[★☆]$/, 'dawn and no blow'); assert.equal(await page.textContent('#go'), 'Play tide 3');
      assert.match(await page.textContent('#line'), /^\d+ s in bright water\. Tide 3: the lee\./, 'the card names the next stage\'s one new idea');
      let mine = JSON.parse((await saved())['lantern-mode-tide:save']);
      assert.equal(mine.best, 3); assert.equal(mine.played, 1); assert.ok(mine.stars[2] >= 2); assert.equal(mine.far[2], 100);
      // A run lost to the dark: the card says why, how far, and the best so far on that stage.
      await page.click('#go'); await until(page, () => window.lanternState().screen === 'play' && window.lanternMode().stage === 3, 'a Tide run on stage 3');
      await page.evaluate(() => { clearInterval(window.__hold); const s = window.lanternSim(); s.safe = 1e9; s.light = 0.002; });
      await until(page, () => window.lanternState().screen === 'card', 'the flame goes out', 12000);
      assert.match(await page.textContent('#title'), /^Dawn \d+%$/, 'the card leads with the result'); assert.match(await page.textContent('#line'), /^The flame went out\. Best: \d+%\.$/, 'the card says why the run ended and the best');
      const after = await saved(); mine = JSON.parse(after['lantern-mode-tide:save']);
      assert.equal(mine.played, 2); assert.equal(mine.best, 3, 'a loss opens nothing');
      assert.equal(after['lantern-tide:night'], '2', 'the lab save is never written');
      assert.ok(Number(after['lantern-bank']) >= Number(before['lantern-bank'] ?? 0) + sim.banked, 'embers taken in Tide go to the bank');
      for (const k of Object.keys(before)) if (!['lantern-bank', 'lantern-intro'].includes(k)) assert.equal(after[k], before[k], `Tide leaves ${k} as it was`);
      assert.ok(JSON.parse(after['lantern-intro'] ?? '[]').includes('tide'), 'Tide adds itself to lantern-intro (its one-line intro is said once)');
      assert.deepEqual(Object.keys(after).filter(k => !(k in before)).sort(), ['lantern-mode-tide:save'], 'Tide writes only its own new key');
      await page.click('#toMenu'); assert.equal((await state()).screen, 'mode', 'Menu goes back to the Tide card');
      await page.click('#mode .back'); assert.equal((await state()).screen, 'menu'); assert.equal(await page.evaluate(() => window.lanternMode()), null, 'leaving Tide turns it off');
      page.off('request', spy); assert.deepEqual(board, [], 'Tide never calls the shared board');
      await page.evaluate(v => { localStorage.removeItem('lantern-tide:night'); if (v === undefined) localStorage.removeItem('lantern-view'); else localStorage.setItem('lantern-view', v); }, before['lantern-view'] === '3d' ? undefined : before['lantern-view']);
      await page.goto(`${base}/lantern/`); await until(page, () => document.getElementById('notes-button'), 'notes button'); await page.click('#toShop'); // back where the erase below starts
    }
    // Lantern Duet, a mode inside Lantern (modes/duet.js). The deep link opens it; the lab page's save opens its nights once; each half
    // of the screen steers its own boat, two fingers at once; the end card says why a run ended; half the embers go to the bank;
    // nothing else of Lantern's save changes; no board call.
    {
      await page.evaluate(() => { localStorage.setItem('lantern-duet:v1', JSON.stringify({ best: { night: 2, pct: 40 }, unlocked: 2, sound: false })); });
      const before = await saved(), board = []; const spy = r => { if (r.url().includes('/lab-api/board')) board.push(r.url()); }; page.on('request', spy);
      await page.goto(`${base}/lantern/?mode=duet&old=1&view=3d`);
      await until(page, () => window.lanternState().screen === 'mode' && window.lanternMode()?.id === 'duet', 'the deep link opens Duet'); assert.equal((await state()).view, '2d', 'Duet is drawn flat, ?view=3d or not: no ripples'); assert.ok(await page.evaluate(() => document.getElementById('c3').hidden), 'no 3D canvas in Duet');
      const m0 = await page.evaluate(() => window.lanternMode());
      assert.equal(m0.unlocked, 2, 'the lab save opens night 2'); assert.deepEqual(m0.best, { night: 2, pct: 40 }, 'and carries its best');
      assert.deepEqual(await page.$$eval('#modePanel .nights button', bs => bs.map(b => b.disabled)), [false, false, true], 'nights 1 and 2 open');
      await page.click('#modePlay');
      await until(page, () => window.lanternState().screen === 'play' && window.lanternMode().night === 2 && window.lanternMode().pads, 'a Duet run on night 2');
      await page.evaluate(() => { const s = window.lanternSim(); s.safe = 1e9; s.rocks = []; s.narrows = []; }); // no blow while the check works
      // Two thumbs at once, one on each half: the pads under them are the left and the right boat's, and each moves its own boat.
      const [vw, vh] = await page.evaluate(() => [innerWidth, innerHeight]);
      const touch = (type, x, y, id) => page.evaluate(([type, x, y, id]) => { const el = document.elementFromPoint(x, y); el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: id, pointerType: 'touch', isPrimary: id === 11 })); return el.id; }, [type, x, y, id]);
      const boats = () => page.evaluate(() => { const m = window.lanternMode(); return [m.left, m.right]; });
      assert.deepEqual([await touch('pointerdown', vw * 0.25, vh * 0.6, 11), await touch('pointerdown', vw * 0.75, vh * 0.6, 12)], ['duetL', 'duetR'], 'each half of the screen is its own boat\'s');
      const b0 = await boats();
      for (let i = 1; i <= 6; i++) { await touch('pointermove', vw * 0.25 - 6 * i, vh * 0.6, 11); await touch('pointermove', vw * 0.75 + 6 * i, vh * 0.6, 12); await sleep(25); }
      await sleep(400); const b1 = await boats();
      assert.ok(b1[0] < b0[0] - 0.02 && b1[1] > b0[1] + 0.02, `two thumbs spread the boats (${b0.map(v => v.toFixed(3))} to ${b1.map(v => v.toFixed(3))})`);
      for (let i = 1; i <= 4; i++) { await touch('pointermove', vw * 0.25 - 36 + 6 * i, vh * 0.6, 11); await sleep(25); }
      await sleep(400); const b2 = await boats();
      assert.ok(b2[0] > b1[0] + 0.01 && Math.abs(b2[1] - b1[1]) < 0.01, `the left thumb moves only the left boat (${b1.map(v => v.toFixed(3))} to ${b2.map(v => v.toFixed(3))})`);
      await touch('pointerup', vw * 0.25, vh * 0.6, 11); await touch('pointerup', vw * 0.75, vh * 0.6, 12);
      await page.keyboard.press('p'); assert.ok((await state()).paused, 'P pauses Duet');
      assert.match(await page.textContent('#line'), /^Duet night 2, Dawn \d+%\. Two boats, one flame\.$/); assert.equal((await page.evaluate(() => window.lanternMode())).pads, true, 'the pads stay under the pause card, which lets touches through');
      // A thumb on the left half, below the card's buttons, resumes the run, and moving it steers the left boat (kit/drag.js waits 12 px before it steers).
      const p0 = await boats(); assert.equal(await touch('pointerdown', vw * 0.25, vh * 0.85, 11), 'duetL', 'under the pause card the left half is still the left boat\'s');
      await until(page, () => !window.lanternState().paused, 'a touch on a pad resumes Duet, after the look at the river (round seven)', 3000);
      for (let i = 1; i <= 6; i++) { await touch('pointermove', vw * 0.25 + 6 * i, vh * 0.85, 11); await sleep(25); }
      await sleep(400); const p1 = await boats(); await touch('pointerup', vw * 0.25 + 36, vh * 0.85, 11);
      assert.ok(p1[0] > p0[0] + 0.02 && Math.abs(p1[1] - p0[1]) < 0.01, `the resuming thumb steers the left boat (${p0.map(v => v.toFixed(3))} to ${p1.map(v => v.toFixed(3))})`);
      // Keys: A and D steer the left boat, the arrows the right one. 'Only' is: the other boat moves under a quarter as far.
      // The key stays down for at least two drawn frames: on a slow machine 30 ms can fall between two, and the game then never sees it (CI WebKit, 2026-12-16).
      const hold = async (key, ms) => { await page.keyboard.down(key); await Promise.all([sleep(ms), page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))]); await page.keyboard.up(key); await sleep(300); };
      const spread = () => page.evaluate(async () => { const { centre } = await import('/lantern/modes/duet-sim.js?v=9'), s = window.lanternSim(), m = centre(s, s.y); s.left = m - 0.09; s.right = m + 0.09; window.lanternDuetAim(m - 0.09, m + 0.09); }).then(() => sleep(300)); // clear of both banks
      // A held key aims a boat 0.08 past where it is and the boat runs 0.95 a second, so a 30 ms hold moves it about 0.1: toward the other boat, the rope stays slack.
      await spread(); const k0 = await boats(); await hold('d', 30); const k1 = await boats();
      assert.ok(k1[0] > k0[0] + 0.02 && Math.abs(k1[1] - k0[1]) < 0.25 * (k1[0] - k0[0]), `D moves only the left boat (${k0.map(v => v.toFixed(3))} to ${k1.map(v => v.toFixed(3))})`);
      await spread(); const k2 = await boats(); await hold('ArrowLeft', 30); const k3 = await boats();
      assert.ok(k3[1] < k2[1] - 0.02 && Math.abs(k3[0] - k2[0]) < 0.25 * (k2[1] - k3[1]), `the left arrow moves only the right boat (${k2.map(v => v.toFixed(3))} to ${k3.map(v => v.toFixed(3))})`);
      // Four embers in a line between the boats, then dawn.
      await page.evaluate(async () => { const { centre } = await import('/lantern/modes/duet-sim.js?v=9'), s = window.lanternSim(); s.y = 78 - 0.12; const m = centre(s, s.y); s.left = m - 0.06; s.right = m + 0.06; window.lanternDuetAim(m - 0.06, m + 0.06); s.embers = [-0.03, -0.01, 0.01, 0.03].map(d => ({ x: m + d, y: s.y + 0.03, got: false, kind: 'ember' })); });
      await until(page, () => window.lanternState().screen === 'card', 'the end card', 12000);
      const sim = await page.evaluate(() => ({ taken: window.lanternSim().taken, banked: window.lanternSim().banked, over: window.lanternSim().over }));
      assert.equal(sim.over, 'dawn'); assert.equal(sim.taken, 4, 'the rope takes the line of embers');
      const boon = 1 + 0.25 * (Math.floor(Number(before['lantern-rebirths'])) || 0); assert.equal(sim.banked, Math.round(4 * 0.5 * boon), `half the embers go to the bank (rebirth bonus ${boon})`);
      assert.equal(await page.textContent('#title'), 'Dawn'); assert.equal(await page.textContent('#go'), 'Play night 3');
      assert.match(await page.textContent('#line'), /^Embers: 4\. Snags: 0\. Night 3: the river runs faster\.$/);
      let mine = JSON.parse((await saved())['lantern-mode-duet:save']);
      assert.equal(mine.unlocked, 3); assert.equal(mine.played, 1); assert.deepEqual(mine.best, { night: 2, pct: 100 });
      // A rock between the boats snags the rope; with one heart left the snag ends the run, and the card says so.
      await page.click('#go'); await until(page, () => window.lanternState().screen === 'play' && window.lanternMode().night === 3, 'a Duet run on night 3');
      await page.evaluate(() => { const s = window.lanternSim(), m = (s.left + s.right) / 2; s.safe = 0; s.hearts = 1; s.light = 1; s.rocks = [{ x: m, y: s.y + 0.03, rad: 0.012, snagged: false, spent: false, warned: false }]; s.narrows = []; s.left = m - 0.06; s.right = m + 0.06; window.lanternDuetAim(m - 0.06, m + 0.06); });
      await until(page, () => window.lanternState().screen === 'card', 'the snag ends the run', 12000);
      assert.equal(await page.evaluate(() => window.lanternSim().over), 'rope');
      assert.match(await page.textContent('#title'), /^Dawn \d+%$/, 'the card leads with the result'); assert.match(await page.textContent('#line'), /^The snagged rope cost the last heart\. Snags: 1\. Best: night \d, Dawn \d+%\.$/, 'the card says why the run ended and the best');
      const after = await saved(); mine = JSON.parse(after['lantern-mode-duet:save']);
      assert.equal(mine.played, 2); assert.equal(mine.unlocked, 3, 'a loss opens nothing');
      assert.equal(after['lantern-duet:v1'], before['lantern-duet:v1'], 'the lab save is never written');
      assert.ok(Number(after['lantern-bank']) >= Number(before['lantern-bank'] ?? 0) + sim.banked, 'Duet\'s embers reach the bank');
      for (const k of Object.keys(before)) if (!['lantern-bank', 'lantern-intro'].includes(k)) assert.equal(after[k], before[k], `Duet leaves ${k} as it was`);
      assert.ok(JSON.parse(after['lantern-intro'] ?? '[]').includes('duet'), 'Duet adds itself to lantern-intro (its one-line intro is said once)');
      assert.deepEqual(Object.keys(after).filter(k => !(k in before)).sort(), ['lantern-mode-duet:save'], 'Duet writes only its own new key');
      await page.click('#toMenu'); assert.equal((await state()).screen, 'mode', 'Menu goes back to the Duet card');
      await page.click('#mode .back'); assert.equal((await state()).screen, 'menu'); assert.equal(await page.evaluate(() => window.lanternMode()), null, 'leaving Duet turns it off');
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('.duetPad')].some(el => getComputedStyle(el).display !== 'none')), false, 'the pads are gone from the menu');
      await sleep(1500); // the menu draws its river for a while after Duet: a page error here fails the whole check
      assert.equal((await state()).over, null, 'the menu has a fresh river of its own, not Duet\'s ended run');
      page.off('request', spy); assert.deepEqual(board, [], 'Duet never calls the shared board');
      await page.evaluate(() => localStorage.removeItem('lantern-duet:v1'));
      await page.goto(`${base}/lantern/`); await until(page, () => document.getElementById('notes-button'), 'notes button'); await page.click('#toShop'); // back where the erase below starts
    }
    // Lantern Race, a mode inside Lantern (modes/race.js). The room is faked: a WebSocket stand-in on pages with mode=race records what
    // the page sends, and the check plays the server (workers/lab-ai/src/room.mjs frames). The room link opens Race with Join room; the
    // lab page's save carries over once; a live round runs from Ready to the countdown, a ghost, dawn, the results and Rematch; a key
    // retires a live boat; with no server Race falls back to three bots and pauses like a night; only the new key; no board call.
    {
      await page.addInitScript(() => {
        if (!location.search.includes('mode=race')) return;
        const all = window.raceSockets = [];
        window.WebSocket = class { static OPEN = 1;
          constructor(url) { this.url = url; this.readyState = 0; this.sent = []; all.push(this); queueMicrotask(() => { if (localStorage.getItem('check-race-offline')) this.onerror?.({}); else { this.readyState = 1; this.onopen?.(); } }); }
          send(text) { this.sent.push(JSON.parse(text)); } close() { this.readyState = 3; } };
      });
      await page.evaluate(() => { localStorage.setItem('lantern-race-best', '42000'); localStorage.setItem('lantern-race-name', 'Old boat'); localStorage.setItem('lantern-race-played', '1'); });
      const before = await saved(), board = []; const spy = r => { if (r.url().includes('/lab-api/board')) board.push(r.url()); }; page.on('request', spy);
      const serve = m => page.evaluate(m => window.raceSockets.at(-1).onmessage({ data: JSON.stringify(m) }), m);
      const sent = () => page.evaluate(() => window.raceSockets.at(-1).sent);
      const race = () => page.evaluate(() => window.lanternMode());
      await page.goto(`${base}/lantern/?mode=race&room=ABCD&view=3d`);
      await until(page, () => window.lanternState().screen === 'mode' && window.lanternMode()?.id === 'race', 'the room link opens Race'); assert.equal((await state()).view, '2d', 'Race is drawn flat, ?view=3d or not: no ripples'); assert.ok(await page.evaluate(() => document.getElementById('c3').hidden), 'no 3D canvas in Race');
      let r = await race();
      assert.deepEqual([r.best, r.name, r.played, r.linked], [42000, 'Old boat', 1, 'ABCD'], 'the lab save carries over and the link names the room');
      assert.equal(await page.textContent('#raceQuick'), 'Join this room'); assert.equal(await page.textContent('#raceLinkedRoom'), 'Room ABCD'); assert.equal(await page.inputValue('#raceName'), 'Old boat');
      await page.click('#raceQuick');
      await until(page, () => window.raceSockets?.length === 1 && window.raceSockets[0].sent.length === 1, 'the page says hi to the room');
      assert.match(await page.evaluate(() => window.raceSockets[0].url), /^wss?:\/\/[^/]+\/lab-api\/room\/lantern-race\/ABCD$/, 'the socket is the lab room\'s');
      assert.deepEqual((await sent())[0], { t: 'hi', n: 'Old boat' }); assert.equal((await race()).sound, true, 'the tap that joins the room starts the sound: a live round starts from the socket, not a tap');
      await serve({ t: 'you', id: 2, peers: [{ id: 1, n: 'Ghost' }], round: null });
      r = await race(); assert.equal(r.me, 2, 'the room numbers the boat'); assert.equal(r.online, true); assert.equal(r.phase, 'lobby');
      assert.equal(await page.textContent('#raceConn'), 'Live: ABCD'); assert.match(await page.textContent('#racePeers'), /Ghost/);
      assert.equal(await page.evaluate(() => document.querySelector('#mode .back').hidden), true, 'in the lobby only Leave room leaves');
      await page.click('#raceReady'); assert.deepEqual((await sent()).at(-1), { t: 'ready' }, 'Ready tells the room');
      await serve({ t: 'roster', ids: [1, 2] }); await serve({ t: 'round', seed: 12345, start: await page.evaluate(() => Date.now() + 1500) });
      await until(page, () => window.lanternState().screen === 'play' && window.lanternMode().phase === 'countdown', 'the round counts down');
      assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('raceCount')).display), 'grid', 'the countdown shows');
      const hearts = await page.evaluate(async () => { const { create } = await import('/lantern/sim.js?v=25'), m = window.lanternMode(), s = window.lanternSim(); return [s.hearts, create(m.seed, m.night, false, []).hearts, s.powers.length]; });
      assert.deepEqual(hearts.slice(0, 2), [hearts[1], hearts[1]], 'a race starts bare: no stats');
      await until(page, () => window.lanternMode().phase === 'race', 'the race starts', 6000);
      await page.evaluate(() => { const s = window.lanternSim(); s.safe = 1e9; s.rocks = []; s.next = Infinity; });
      await serve({ t: 'p', id: 1, x: 0, d: 2000, a: 1 });
      await until(page, () => window.lanternMode().ghosts.some(g => g.n === 'Ghost'), 'the other boat shows as a ghost');
      await until(page, () => window.raceSockets[0].sent.some(m => m.t === 'p'), 'the page sends its position');
      // The pause button in a live race asks first: one tap arms it, and it goes quiet again.
      await page.click('#pause'); r = await race();
      assert.equal((await state()).paused, false, 'a live race does not pause'); assert.equal(await page.evaluate(() => document.getElementById('raceStrip').classList.contains('retire')), true, 'one tap asks to retire');
      await sleep(2700); assert.equal(await page.evaluate(() => document.getElementById('raceStrip').classList.contains('retire')), false, 'the ask goes quiet');
      await serve({ t: 'p', id: 1, x: 0, d: 100000, a: 1 }); await serve({ t: 'done', id: 1, s: 61000 });
      await page.evaluate(() => { const s = window.lanternSim(); s.y = 78 - 0.12; });
      await until(page, () => window.lanternState().screen === 'card', 'dawn ends the race', 12000);
      assert.equal(await page.evaluate(() => window.lanternSim().over), 'dawn');
      assert.equal(await page.textContent('#title'), 'First light!'); assert.equal(await page.textContent('#go'), 'Rematch'); assert.equal(await page.textContent('#line'), 'Night ' + (await race()).night + ' · 2 boats');
      assert.equal(await page.$$eval('#raceRanks .rank', rows => rows.length), 2, 'the results list both boats');
      assert.ok((await sent()).some(m => m.t === 'done' && Number.isInteger(m.s)), 'the page tells the room it finished');
      let mine = JSON.parse((await saved())['lantern-mode-race:save']); assert.deepEqual(mine, { v: 1, best: 100000, name: 'Old boat', played: 2 });
      await page.click('#go'); await until(page, () => window.lanternState().screen === 'mode' && window.lanternMode().phase === 'lobby', 'Rematch goes to the lobby');
      assert.deepEqual((await sent()).at(-1), { t: 'ready' }, 'Rematch is Ready again');
      // A key retires a live boat at once (the lab page's rule): the end card says so.
      await serve({ t: 'roster', ids: [1, 2] }); await serve({ t: 'round', seed: 777, start: await page.evaluate(() => Date.now() + 1000) });
      await until(page, () => window.lanternMode().phase === 'race', 'a second round', 8000);
      await page.keyboard.press('p'); await until(page, () => window.lanternState().screen === 'card', 'P retires a live boat');
      assert.equal(await page.evaluate(() => window.lanternSim().over), 'left'); assert.match(await page.textContent('#title'), /^Dawn \d+%$/, 'the card leads with the result'); assert.match(await page.textContent('#line'), /^Boat retired · /, 'and says the boat was retired'); assert.equal((await state()).paused, false);
      const paidBank = (await saved())['lantern-bank'];
      await serve({ t: 'done', id: 1, s: 62000 });
      await page.click('#go');
      await serve({ t: 'roster', ids: [1, 2] }); await serve({ t: 'round', seed: 778, start: await page.evaluate(() => Date.now() + 4000) });
      await until(page, () => window.lanternMode().phase === 'countdown', 'a third live countdown');
      await page.keyboard.press('p'); await until(page, () => window.lanternState().screen === 'card', 'P retires during countdown');
      assert.equal(await page.evaluate(() => window.lanternSim().banked), 0, 'countdown retirement pays zero');
      assert.equal((await saved())['lantern-bank'], paidBank, 'countdown does not change the bank');
      // No server: three bots, and the race pauses like a night.
      await page.click('#toMenu'); await until(page, () => window.lanternMode().phase === 'menu', 'Menu leaves the room');
      assert.equal(await page.evaluate(() => window.raceSockets[0].readyState), 3, 'and closes the socket');
      await page.evaluate(() => localStorage.setItem('check-race-offline', '1'));
      await page.click('#raceQuick'); await until(page, () => window.lanternMode().offline, 'no server: offline');
      assert.equal(await page.textContent('#raceLobbyLine'), 'Offline: race today\'s river with bots.');
      await page.click('#raceReady'); await until(page, () => window.lanternMode().phase === 'race', 'an offline race', 8000);
      assert.deepEqual((await race()).results.map(p => p.n).sort(), ['Drift · bot', 'Glimmer · bot', 'Old boat', 'Reed · bot'], 'three bots race');
      await page.keyboard.press('p'); assert.equal((await state()).paused, true, 'offline, P pauses'); assert.equal((await race()).phase, 'paused');
      await page.click('#toMenu'); assert.equal((await state()).screen, 'mode'); assert.equal((await race()).phase, 'menu', 'Menu from the pause card leaves the race');
      await page.evaluate(() => localStorage.removeItem('check-race-offline'));
      const after = await saved(); mine = JSON.parse(after['lantern-mode-race:save']); assert.equal(mine.played, 4, 'every race that ends counts, a retired one too');
      for (const k of ['lantern-race-best', 'lantern-race-name', 'lantern-race-played']) assert.equal(after[k], before[k], `the lab key ${k} is never written`);
      for (const k of Object.keys(before)) if (!['lantern-bank', 'lantern-intro'].includes(k)) assert.equal(after[k], before[k], `Race leaves ${k} as it was`);
      assert.ok(JSON.parse(after['lantern-intro'] ?? '[]').includes('race'), 'Race adds itself to lantern-intro (its one-line intro is said once)');
      assert.deepEqual(Object.keys(after).filter(k => !(k in before)).sort(), ['lantern-mode-race:save'], 'Race writes only its own new key');
      await page.click('#mode .back'); assert.equal((await state()).screen, 'menu'); assert.equal(await page.evaluate(() => window.lanternMode()), null, 'leaving Race turns it off');
      assert.equal(await page.evaluate(() => ['raceStrip', 'raceBar', 'raceCount'].some(id => getComputedStyle(document.getElementById(id)).display !== 'none')), false, 'the race overlays are gone from the menu');
      await sleep(1500); assert.equal((await state()).over, null, 'the menu has a fresh river of its own, not the race\'s');
      page.off('request', spy); assert.deepEqual(board, [], 'Race never calls the shared board');
      await page.evaluate(() => { for (const k of ['lantern-race-best', 'lantern-race-name', 'lantern-race-played']) localStorage.removeItem(k); });
      await page.goto(`${base}/lantern/`); await until(page, () => document.getElementById('notes-button'), 'notes button'); await page.click('#toShop'); // back where the erase below starts
    }
    // Erase everything (note #73, tester tools): two taps; every lantern- key goes and nothing else.
    await page.click('[data-test="reset"]'); assert.ok(Object.keys(await saved()).length > 3, 'one tap erases nothing');
    await Promise.all([page.waitForEvent('load'), page.click('[data-test="reset"]')]);
    // Round fifteen: the reload after the erase is a new player's first screen, How to play, which marks itself seen.
    const fresh = await saved(); assert.deepEqual(Object.keys(fresh).sort(), ['lantern-howto-seen', 'lantern-start'], 'every lantern- key is gone; a new player gets a first ability');
    assert.ok(ABILITY.includes(fresh['lantern-start'])); assert.ok((await state()).owned.includes(fresh['lantern-start']), 'a new player owns the first ability'); assert.equal(await page.evaluate(() => localStorage.getItem('notes.k')), 'check', 'the tester link stays');
    st = await state(); assert.equal(st.bank, 0); assert.equal(st.opened, 1);
    // Turkish: ?lang=tr draws the menu in Turkish; the globe button brings English back without a reload.
    await page.goto(`${base}/lantern/?lang=tr`);
    await until(page, () => document.querySelector('#menu h1').textContent === 'Fener', 'the Turkish menu');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'tr');
    assert.equal(await page.textContent('#toShop b'), 'Mağaza'); assert.equal(await page.textContent('#toBoard'), 'Sıralama');
    // Round fifteen: after the erase the whole menu shows at once, with no More.
    assert.ok(await page.evaluate(() => !document.getElementById('menu').classList.contains('compact')), 'after the erase: the whole menu'); assert.ok(await page.isHidden('#moreOptions'), 'no More');
    await page.click('#toModes'); assert.deepEqual(await page.$$eval('#modes a.mode', as => as.map(a => a.getAttribute('href'))), [], 'no mode is a link away now'); assert.deepEqual(await page.$$eval('#modList [data-mod] b', bs => bs.map(b => [b.closest('[data-mod]').dataset.mod, b.textContent]).filter(([id]) => ['tide', 'spark', 'duet'].includes(id))), [['tide', 'Gelgit'], ['spark', 'Kıvılcım'], ['duet', 'Düet']], 'Tide, Spark and Duet are modifiers inside Lantern (round sixteen; before, Experiments rows)'); await page.click('#modes .back');
    // Round fifteen: Race and Pass the Flame are the menu's Multiplayer row.
    assert.deepEqual(await page.$$eval('#menu button.mode', bs => bs.filter(b => b.getClientRects().length).map(b => b.dataset.mode)), ['race', 'flame'], 'Race and Pass the Flame are on the menu');
    await page.click('#menuLanguage');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
    assert.equal(await page.textContent('#menu h1'), 'Lantern'); assert.equal(await page.textContent('#toShop b'), 'Shop');
    // The tutorial (note #236): offered once on a fresh save, always under "How to play"; it pays, scores and unlocks nothing.
    { const kept = await saved(); await page.click('#toTutor'); assert.equal((await state()).tutor, 0, 'How to play starts the tutorial'); await until(page, () => /steer/.test(document.querySelector('#tip').textContent), 'the first step says how to steer');
      await page.evaluate(() => { const s = window.lanternSim(); s.hearts = 1; s.light = 0.0001; }); await sleep(600); assert.equal((await state()).playing, true, 'nobody loses in the tutorial');
      await finger(page, '#pause', [['pointerdown', 0, 0]]); await page.click('#toMenu'); assert.equal((await state()).tutor, -1); const now = await saved(); for (const k of ['lantern-bank', 'lantern-night', 'lantern-best-1', 'lantern-stats']) assert.equal(now[k], kept[k], k + ' is untouched by the tutorial');
      await page.click('#toTutor');
      await until(page, () => !!document.querySelector('.kit-hint[data-kind="hand-drag"].on'), 'practice shows its drag cue', 15000);
      const practiceCue = await page.locator('.kit-hint[data-kind="hand-drag"].on').elementHandle();
      await page.evaluate(() => window.lanternTicks([[905, 0]]));
      assert.ok(await page.isVisible('#tutSkip'), 'Skip appears after a stalled step');
      await finger(page, '#pause', [['pointerdown', 0, 0]]);
      await page.click('#tutSkip');
      assert.equal((await state()).paused, false, 'skip clears pause');
      assert.equal(await practiceCue.evaluate(el => el.isConnected), false, 'skip releases the practice hint');
      await page.click('#go'); await startedAtOnce(page);
      await page.evaluate(() => { for (const k of ['lantern-bank', 'lantern-night', 'lantern-tutorial']) localStorage.removeItem(k); }); await page.reload(); await page.click('#play'); await startedAtOnce(page); assert.equal((await saved())['lantern-tutorial'], undefined, 'night 1 is not the tutorial');
      await page.reload(); await page.click('#play'); assert.equal((await state()).playing, true, 'and again after a reload'); await page.evaluate(k => { localStorage.clear(); for (const [a, b] of Object.entries(k)) localStorage.setItem(a, b); }, kept); await page.reload(); }
    // Round twenty-two (NOTES.md, "Round twenty-two"). Owner: the knob-knobs page "does not visibly wobble" at level 3. On add341cf only
    // the row's text tilted (1.8 deg at most, over 5 to 7 s) inside a frame that stood still, and with reduced motion one 1.8 deg tilt
    // was all. Now each row's frame (.modRow::before) tilts and drifts, while the buttons and the scroll stay put.
    {
      const seed = { 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '400', 'notes.k': 'check', 'lantern-howto-seen': '1', 'lantern-music': '0', 'lantern:set:howto': '0', 'lantern-dare-asked': '1', 'hf-lab-send-localhost': '1', 'lantern-night': '50', 'lantern-best-50': '100', 'lantern-best-49': '100', 'lantern:set:look_stretch': 'x3', 'lantern:set:look_fine': 'on', 'lantern:set:look_floor': '-1', 'lantern:set:look_cap': '1000' };
      const kept = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
      const size0 = page.viewportSize() ?? { width: 390, height: 844 };
      await page.setViewportSize({ width: 414, height: 774 });
      const open22 = async entries => {
        await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
        await page.goto(`${base}/lantern/?lang=en&labRunSource=agent`); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu');
      };
      const sheet22 = async () => { await page.click('#toModes'); await until(page, () => window.lanternState().screen === 'modes', 'Modifiers'); await sleep(250); };
      // Each row frame's angle (deg) and sideways shift (px), and every stepper button's box.
      const frames = () => page.evaluate(() => [...document.querySelectorAll('#modList .modRow')].slice(0, 8).map(r => {
        const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(r, '::before').transform), [a, b, , , e] = m ? m[1].split(',').map(Number) : [1, 0, 0, 0, 0];
        return { deg: Math.atan2(b, a) * 180 / Math.PI, dx: e, buttons: [...r.querySelectorAll('.stepper button')].map(x => { const q = x.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top)]; }) };
      }));
      await open22(seed); await sheet22();
      assert.equal(await page.getAttribute('#modes', 'data-unstable'), '3', 'the seeded save is unstable level 3');
      const w0 = await frames(); await sleep(1200); const w1 = await frames();
      const moved = Math.max(...w0.map((f, i) => Math.abs(f.deg - w1[i].deg))), reach = Math.max(...[...w0, ...w1].map(f => Math.abs(f.deg)));
      // Stated minimums: some frame turns by 1 deg or more in 1.2 s, and some frame stands 2.5 deg or more off level (add341cf: 0 and 0).
      assert.ok(moved >= 1, `level 3 row frames visibly move (largest turn in 1.2 s: ${moved.toFixed(2)} deg, want at least 1)`);
      assert.ok(reach >= 2.5, `level 3 row frames tilt well past 1.8 deg (largest: ${reach.toFixed(2)} deg, want at least 2.5)`);
      assert.deepEqual(w1.map(f => f.buttons), w0.map(f => f.buttons), 'the steppers do not move while the rows wobble');
      assert.deepEqual(await page.evaluate(() => { const d = document.querySelector('#modes > div'); return d.scrollWidth <= d.clientWidth; }), true, 'the wobble adds no sideways scroll');
      await page.click('#modes .back'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      // The run start record carries the seed, the unstable level and the reduced-motion flag.
      const n0 = labSent(page).length;
      await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run');
      await page.click('#pause'); await until(page, () => window.lanternState().paused, 'paused');
      await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      let start = null;
      for (let i = 0; i < 60 && !start; i++) { start = labSent(page).slice(n0).map(r => r.data?.start).find(x => x && 'unstable' in x) ?? null; if (!start) await sleep(100); }
      assert.ok(start, 'the run reaches the lab with its start facts');
      assert.deepEqual([typeof start.seed, start.unstable, start.reducedMotion], ['number', 3, 0], 'the run start has seed, unstable 3 and reducedMotion 0');
      // Surprise me is one record: the whole pick and every change, not one record per key.
      await sheet22();
      const b0 = labSent(page).length, sets0 = await page.evaluate(() => window.lanternSet());
      await page.click('#modsSurprise'); await sleep(600);
      const sets1 = await page.evaluate(() => window.lanternSet()), diff = Object.keys(sets1.defaults).filter(k => sets0[k] !== sets1[k]).sort();
      const between = labSent(page).slice(b0).filter(r => r.game === 'lantern' && r.data?.outcome === 'between-runs').flatMap(r => r.data.events);
      assert.deepEqual(between.map(e => e.type), ['modsSurprise'], 'Surprise me sends one record');
      assert.ok(between[0].data.pick && diff.length > 0, 'the record holds the pick');
      assert.deepEqual(Object.keys(between[0].data.changed ?? {}).sort(), diff, 'the record names every setting Surprise me changed, and only those');
      assert.deepEqual(diff.map(k => between[0].data.changed[k][1]), diff.map(k => String(sets1[k])), 'with the values it set');
      await page.click('#modsClear'); await page.click('#modes .back'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      // Reduced motion: a clear static version, rows turned by differing angles.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await open22(seed); await sheet22();
      const r0 = await frames(); await sleep(600); const r1 = await frames();
      assert.ok(Math.max(...r0.map(f => Math.abs(f.deg))) >= 2.5, 'reduced motion still shows rows turned 2.5 deg or more');
      assert.ok(new Set(r0.map(f => f.deg.toFixed(1))).size >= 2, 'reduced motion rows lean different ways');
      assert.deepEqual(r1.map(f => f.deg.toFixed(2)), r0.map(f => f.deg.toFixed(2)), 'reduced motion rows stand still');
      // A run under reduced motion: its start carries the reduced-motion flag and the pick (mods).
      await page.click('#modes .back'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      const n1 = labSent(page).length;
      await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run');
      await page.click('#pause'); await until(page, () => window.lanternState().paused, 'paused');
      await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      let start2 = null;
      for (let i = 0; i < 60 && !start2; i++) { start2 = labSent(page).slice(n1).map(r => r.data?.start).find(x => x && 'unstable' in x) ?? null; if (!start2) await sleep(100); }
      assert.ok(start2, 'the reduced-motion run reaches the lab');
      assert.deepEqual([start2.reducedMotion, start2.unstable, typeof start2.mods], [1, 3, 'string'], 'its start has reducedMotion 1, unstable 3 and the pick');
      await page.emulateMedia({ reducedMotion: null });
      // Menu tiles x0.7: every menu target stays 44 px and 6 px apart.
      await open22({ ...seed, 'lantern:set:look_tiles': 'x0.7' });
      const small = await page.evaluate(() => {
        const bs = [...document.querySelectorAll('#menu button')].filter(b => b.offsetParent && b.getBoundingClientRect().width > 0).map(b => b.getBoundingClientRect());
        let gap = Infinity; for (const a of bs) for (const b of bs) if (a !== b) gap = Math.min(gap, Math.max(Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)), Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom))));
        return { min: Math.min(...bs.map(r => Math.min(r.width, r.height))), gap };
      });
      assert.ok(small.min >= 43.5, `Menu tiles x0.7 keeps every target 44 px (smallest ${small.min.toFixed(1)} px)`);
      assert.ok(small.gap >= 5.5, `Menu tiles x0.7 keeps targets 6 px apart (closest ${small.gap.toFixed(1)} px)`);
      // Round twenty-two, on pull requests too: a stored added step (x4.5, Knob stretch ×3) reads as itself at ×3 and plays ×3 at ×1;
      // Grip's added step names itself without a multiplier; the night's kept roll (lantern-roll) plays again after a reload.
      await open22({ ...seed, 'lantern:set:look_stretch': 'x3', 'lantern:set:knob_pace': 'x4.5', 'lantern:set:knob_ice': 'sure4' }); await sheet22();
      assert.deepEqual([await page.textContent('#modList [data-mod="pace"] .val'), await page.textContent('#modList [data-mod="ice"] .val')], ['×4.5', 'Sure+++']);
      assert.deepEqual(await page.$$eval('#ncChips .kchip', cs => cs.map(c => c.classList.contains('total'))), [false, false, true], 'the night card names the stack as chips (River speed, Grip), then its total');
      assert.equal(await page.locator('#modList [data-mod="pace"] .ticks i.new').count(), 12, 'River speed at ×3 with Finer steps on: six added steps and the six halves beside them are marked new');
      await open22({ ...seed, 'lantern:set:look_stretch': 'x1', 'lantern:set:knob_pace': 'x4.5' }); await sheet22();
      assert.equal(await page.textContent('#modList [data-mod="pace"] .val'), '×3', 'at ×1 the stored x4.5 plays the last listed step');
      const kept22 = { ...seed, 'lantern:set:look_random': 'on', 'lantern-roll': JSON.stringify({ night: 50, knobs: '01', at: 1 }) };
      for (let i = 0; i < 2; i++) {
        await open22(kept22);
        assert.deepEqual(await page.$$eval('#ready .kchip', cs => cs.map(c => c.classList.contains('total'))), [false, true], 'the menu shows the kept roll: its one knob, then its total');
        assert.equal(await page.locator('#ready button').count(), 0, 'and puts no small button on the menu');
        await page.click('#play'); await until(page, () => window.lanternState().playing, 'the kept roll');
        const kr = await page.evaluate(() => window.lanternState().modRun);
        assert.ok(kr.rolled && kr.tries === 0 && Object.keys(kr.pick).length === 1, `the kept roll plays (${JSON.stringify(kr.pick)})`);
        assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('lantern-roll'))).knobs, '01', 'and stays kept');
        await page.click('#pause'); await until(page, () => window.lanternState().paused, 'paused');
        await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      }
      await page.setViewportSize(size0);
      await page.evaluate(k => { localStorage.clear(); for (const [a, b] of Object.entries(k)) localStorage.setItem(a, b); }, kept);
      await page.goto(`${base}/lantern/?lang=en&labRunSource=agent`); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu');
    }
    await page.evaluate(() => localStorage.removeItem('kit:lang'));
  },
  async 'ant-promotion'(page) {
    const KEY = 'ant-promotion:v1';
    const mode = () => page.evaluate(() => window.__ant.mode);
    // Settings, skins and the field guide are folded under "Settings and more" on the menu (the Garden menu); a player opens it first.
    const folded = async id => { if (!await page.evaluate(() => document.getElementById('more').open)) await page.click('#more summary'); await page.click(id); };
    const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
    await page.goto(`${base}/ant-promotion/?labRunSource=agent`);
    await until(page, () => window.__ant, 'game script');
    await page.evaluate(LAB_LOCAL);
    // A new player starts in the Garden look, and nothing is written at load. Without WebGL it is Cartoon (garden3d.js).
    await until(page, () => window.__ant.gardenState !== null, 'the garden is ready or refused', 30000);
    assert.equal(await page.evaluate(k => localStorage.getItem(k), KEY), null, 'a first look at the menu saves nothing');
    assert.equal(await page.textContent('#look'), await page.evaluate(() => window.__ant.gardenState ? 'Look: Garden' : 'Look: Cartoon')); assert.equal(await page.isVisible('#tryLook'), false, 'a new player is not offered the look it has');
    // A save in the format players already have: a level-2 animal, a skin, the soft look.
    const stack = await page.evaluate(() => { const F = window.__ant.FORMS; return [F.findIndex(f => f && f.level === 1), F.findIndex(f => f && f.level === 2)]; });
    await page.evaluate(([k, stack]) => { localStorage.setItem(k, JSON.stringify({ skin: { c: '#c0271f', p: 'stripes' }, stack, xp: 3, sound: true, look: 2 })); localStorage.setItem('ant-promotion:hint', '1'); localStorage.setItem('notes.k', 'check'); }, [KEY, stack]);
    await page.reload(); await until(page, () => window.__ant, 'game script');
    assert.match(await page.textContent('#continue'), /^Continue as /, 'old save: continues'); assert.equal(await page.textContent('#rules'), 'Rules: Wild', 'Wild is the default (note #88)'); assert.equal(await page.textContent('#look'), 'Look: Soft', 'old save: look 2 is still Soft');
    await until(page, () => window.__ant.gardenState !== null, 'the garden is ready or refused', 30000);
    if (await page.evaluate(() => !!window.__ant.gardenState)) { assert.equal(await page.isVisible('#tryLook'), true, 'an older player is offered the Garden look'); await page.click('#tryNo'); } assert.equal(await page.isVisible('#tryLook'), false); assert.equal((await saved()).look, 2, 'and keeps the look it had');
    // The language button shows the language a press switches to, named by that code and in full (kit/lang.js), and the
    // "+" beside it opens the request form; the button itself still switches with one tap.
    const langShown = () => page.evaluate(() => [...document.querySelectorAll('.language')].map(b => [b.textContent.trim(), b.getAttribute('aria-label')]));
    assert.deepEqual(await langShown(), [['TR', 'TR · Türkçe'], ['TR', 'TR · Türkçe']], 'in English the button offers Turkish');
    await page.click('#langMenu'); await until(page, () => document.documentElement.lang === 'tr', 'one tap switches to Turkish');
    assert.deepEqual(await langShown(), [['EN', 'EN · English'], ['EN', 'EN · English']], 'in Turkish the button offers English');
    assert.equal(await page.getAttribute('#langMenu + .kit-lang-ask', 'aria-label'), '+ Başka bir dil iste');
    await page.click('.kit-lang-ask'); assert.equal(await page.isVisible('#kit-lang-name'), true, 'the request form opens'); await page.click('.kit-lang-dialog .close');
    await page.click('#langMenu'); await until(page, () => document.documentElement.lang === 'en', 'and back to English');
    await until(page, () => document.getElementById('notes-button'), 'notes button');
    await zoomable(page, '#c, #gl');
    assert.equal(await page.evaluate(() => window.audioLog.made), 0, 'no audio before the first tap');
    assert.notEqual(await page.evaluate(() => navigator.audioSession.type), 'playback', 'no audio session is asked for before the first tap');
    await page.click('#continue'); assert.equal(await mode(), 'play');
    assert.equal(await page.evaluate(() => window.audioLog.made), 1, 'Play starts audio');
    assert.equal(await page.evaluate(() => navigator.audioSession.type), 'playback', 'sound plays through the iPhone silent switch (note #80)');
    assert.equal(await page.evaluate(() => window.__ant.level(window.__ant.s)), 2, 'old save: level'); assert.equal(await page.evaluate(() => window.__ant.s.player.xp), 3, 'old save: xp');
    await stickNumbers(page);
    // Walk by dragging.
    const x0 = await page.evaluate(() => window.__ant.s.player.x);
    await finger(page, '#c', [['pointerdown', 150, 400], ['pointermove', 215, 400]]);
    await page.waitForFunction(x => window.__ant.s.player.x > x + 5, x0);
    await finger(page, '#c', [['pointerup', 215, 400]]);
    // Food arrow (note #89): with no food on the screen a green arrow points to the nearest; with food in view there is none.
    await page.evaluate(() => { const { s, powerOf, me } = window.__ant, p = s.player; s.mobs.filter(m => powerOf(m) < me(s).power).forEach((m, i) => { m.x = p.x + 700 + i * 40; m.y = p.y; }); });
    await until(page, () => window.__ant.arrowTo !== null, 'green food arrow');
    assert.ok(await page.evaluate(() => { const { s, powerOf, me, arrowTo } = window.__ant, m = s.mobs.find(m => m.id === arrowTo); return m && powerOf(m) < me(s).power; }), 'the arrow points to food');
    await page.evaluate(() => { const { s, arrowTo } = window.__ant, m = s.mobs.find(m => m.id === arrowTo); m.x = s.player.x + 40; m.y = s.player.y; }); // the food the arrow points at now
    await until(page, () => window.__ant.arrowTo === null, 'no arrow with food in view');
    // Pause by the button, by P, and when the page is hidden.
    await page.click('#pause'); assert.equal(await mode(), 'paused');
    const t0 = await page.evaluate(() => window.__ant.s.t); await sleep(300); assert.equal(await page.evaluate(() => window.__ant.s.t), t0, 'time stands still while paused');
    await page.click('#resume'); assert.equal(await mode(), 'play');
    await page.keyboard.press('p'); assert.equal(await mode(), 'paused'); await page.keyboard.press('p'); assert.equal(await mode(), 'play');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
    assert.equal(await mode(), 'paused', 'hiding the page pauses'); await page.click('#resume');
    await page.evaluate(() => dispatchEvent(new Event('blur'))); assert.equal(await mode(), 'paused', 'losing focus pauses'); await page.keyboard.press('P'); assert.equal(await mode(), 'play', 'capital P resumes');
    // Death costs one level and is saved at once.
    await page.evaluate(() => { const { s, FORMS, me } = window.__ant, p = s.player, m = s.mobs.find(m => FORMS[m.f].power > me(s).power); p.safe = 0; p.hideAt = 1e9; p.x = m.x; p.y = m.y; }); // no Wild hide
    await until(page, () => window.__ant.mode === 'dead', 'death card');
    assert.equal((await saved()).stack.length, 1, 'death saved');
    await page.click('#goOn'); assert.equal(await mode(), 'play');
    await page.click('#pause'); await page.click('#paused .toMenu'); assert.equal(await mode(), 'menu');
    // The animal book says how each animal you have been sees (note #148), and no message from play shows through it.
    await page.click('#toBook'); assert.match(await page.textContent('#pages'), /Sees: /, 'the book says how an animal sees'); assert.ok(!await page.evaluate(() => document.getElementById('say').classList.contains('on')), 'no play message over the book'); await page.click('#book .back');
    // Skin and sound choices are kept.
    await folded('#toSkins'); await page.click('#colours button:nth-child(4)'); await page.click('#skins .back');
    const sound = await page.textContent('#sound'); await folded('#sound'); assert.notEqual(await page.textContent('#sound'), sound);
    const before = await saved(); assert.equal(before.skin.c, '#d6b21c'); assert.equal(before.sound, false); assert.equal(before.look, 2);
    await page.reload(); await until(page, () => window.__ant, 'game script');
    assert.deepEqual(await saved(), before); assert.equal(await page.textContent('#sound'), 'Sound: off');
    await page.click('#continue'); await page.click('#pause'); assert.equal(await page.evaluate(() => window.audioLog.made), 0, 'sound off: no audio is started');
    // Lab recording: a death ends a life with its outcome; leaving for the menu ends the next one; an agent run is marked.
    const runs = labRuns(page, 'ant-promotion');
    assert.deepEqual(runs.map(r => r.data.outcome), ['died', 'menu', 'between-runs'], 'two lives and a skin choice sent');
    assert.equal(runs[0].data.summary.level, 2); assert.equal(runs[0].data.start.how, 'continue');
    assert.ok(runs.every(r => r.runSource === 'agent'), 'labRunSource=agent marks the records');
    assert.deepEqual(runs[2].data.events[0].data, { c: '#d6b21c', p: 'stripes' }, 'the skin choice');
    // A promotion sends a beam of light up into the sky (note #101).
    await page.click('#resume'); assert.equal(await page.evaluate(() => window.__ant.beam), 0, 'no beam before a promotion');
    await page.evaluate(() => { window.__ant.s.player.xp = 999; });
    await until(page, () => window.__ant.mode === 'evolve', 'promotion card');
    assert.deepEqual(await page.$$eval('#opts .opt', cards => cards.map(c => { const e = c.querySelector('.does'); return !!e && e.textContent.length > 8 && e.scrollWidth <= c.clientWidth && c.getBoundingClientRect().right <= innerWidth; })), [true, true, true], 'each card says what its skill does (note #238)');
    await page.click('#opts .opt'); assert.equal(await mode(), 'play');
    assert.ok(await page.evaluate(() => window.__ant.beam) > 0.5, 'a promotion starts the light beam');
    await page.evaluate(() => { window.__ant.s.player.safe = 99; }); // nothing may eat the player while the beam plays out
    await until(page, () => window.__ant.beam < 0.9, 'the beam fades', 8000); assert.equal(await mode(), 'play'); // headless WebKit draws few frames, so only the start of the fade is waited for
    // Old top animals come back as hunters (note #201): a climb to the top, then an Ant again. A save without `old`, or with a bad one, plays on.
    assert.deepEqual(await page.evaluate(() => window.__ant.save.old), [], 'a save from before has no old animals');
    if (await mode() !== 'menu') { if (await mode() === 'play') await page.click('#pause'); await page.click('.screen.on .toMenu'); } // the menu: leaving the page now saves nothing over what is set here
    const kept = await page.evaluate(k => localStorage.getItem(k), KEY);
    const ladder = await page.evaluate(() => { const st = [3]; while (st.length < 18) st.push(window.__ant.FORMS.find(f => f.level === st.length + 1).id); return st; });
    await page.evaluate(([k, st]) => localStorage.setItem(k, JSON.stringify({ skin: { c: '#3a2a22', p: 'plain' }, stack: st, xp: 0, sound: true, look: 1, wild: false, old: 'junk' })), [KEY, ladder]);
    await page.reload(); await page.click('#continue');
    await page.evaluate(() => { window.__ant.s.player.safe = 9; window.__ant.s.player.xp = 999; }); await until(page, () => window.__ant.mode === 'win', 'the winning card'); await page.click('#winNew');
    assert.deepEqual(await page.evaluate(() => [window.__ant.level(window.__ant.s), window.__ant.save.old, window.__ant.s.mobs.filter(m => m.old).map(m => m.f)]), [1, ladder.slice(-3), ladder.slice(-3)], 'the top three come back');
    await page.evaluate(() => { window.__ant.s.player.safe = 0; window.__ant.s.oldAt = window.__ant.s.t + 0.05; }); await until(page, () => (window.__ant.s.oldHunts || 0) > 0, 'one of them hunts');
    await page.evaluate(() => { const s = window.__ant.s, m = s.mobs.find(o => o.old); Object.assign(m, { x: s.player.x + 130, y: s.player.y, a: Math.PI, hunt: 6, alert: true, skillCd: 0, tire: 0 }); s.mobs = [m]; s.player.safe = 0; }); await until(page, () => (window.__ant.s.oldSkills || 0) > 0, 'it uses its skill');
    await page.click('#pause'); await page.click('#paused .toMenu'); await page.reload(); assert.equal(await page.evaluate(() => window.__ant.save.old.length), 3, 'they are kept in the save');
    // A climb already won and kept going ("Keep roaming"): the save holds the top animal at full xp. Continuing it is not a
    // second win (lab-uvb: such resumes logged 'win' 0.1 s in and showed the winning card again).
    await page.evaluate(([k, st]) => localStorage.setItem(k, JSON.stringify({ skin: { c: '#3a2a22', p: 'plain' }, stack: st, xp: 8 + 18, sound: true, look: 1, wild: false })), [KEY, ladder]);
    await page.reload(); const sentBefore = labRuns(page, 'ant-promotion').length; await page.click('#continue');
    await page.evaluate(() => { window.__ant.s.player.safe = 99; });
    await until(page, () => window.__ant.mode === 'win' || window.__ant.s?.t > 0.4, 'a few steps of the resumed top save, or the winning card'); // the false win came on the first step
    assert.equal(await mode(), 'play', 'a resumed won climb shows no winning card');
    await page.click('#pause'); await page.click('#paused .toMenu');
    for (let i = 0; i < 80 && !labRuns(page, 'ant-promotion').slice(sentBefore).some(r => r.data.start?.level === 18); i++) await sleep(100); // sending is asynchronous
    const resumed = labRuns(page, 'ant-promotion').slice(sentBefore).filter(r => r.data.start?.how === 'continue' && r.data.start?.level === 18 && r.data.start?.xp === 26);
    assert.equal(resumed.length, 1, 'the resumed run was sent');
    assert.deepEqual((resumed[0].data.events ?? []).filter(e => e.type === 'win'), [], 'a resumed won climb logs no win');
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, kept]); await page.reload(); await page.click('#continue');
    // The Living look (look 4, from the lab page ant-creatures): chosen with the Look button, every animal on a rig; a death
    // and going on in it; then the button goes round to the look the player had, and the save keeps it.
    const lookWas = (await saved()).look, toMenu = async () => { if (await mode() === 'play') await page.click('#pause'); await page.click('.screen.on .toMenu'); assert.equal(await mode(), 'menu'); };
    const lookTo = async want => { for (let i = 0; i < 6 && await page.textContent('#look') !== `Look: ${want}`; i++) await folded('#look'); assert.equal(await page.textContent('#look'), `Look: ${want}`); };
    await toMenu(); await lookTo('Living'); assert.equal((await saved()).look, 4, 'Living is saved as look 4');
    await page.click('#continue'); assert.equal(await mode(), 'play');
    await until(page, () => window.__ant.living && window.__ant.living.stat.drawn > 3 && window.__ant.living.rig(null), 'living bodies drawn');
    await page.evaluate(() => { const { s, FORMS, me } = window.__ant, p = s.player, m = s.mobs.find(m => FORMS[m.f].power > me(s).power); p.safe = 0; p.hideAt = 1e9; p.x = m.x; p.y = m.y; });
    await until(page, () => window.__ant.mode === 'dead', 'death card in Living');
    await page.click('#goOn'); assert.equal(await mode(), 'play');
    await until(page, () => window.__ant.living && window.__ant.living.stat.drawn > 3 && window.__ant.living.rig(null), 'living bodies after a death');
    await toMenu(); await lookTo(['Flat', 'Cartoon', 'Soft', '3D', 'Living', 'Garden'][lookWas]); assert.equal((await saved()).look, lookWas, 'the look goes back round');
    await page.click('#continue'); assert.equal(await page.evaluate(() => window.__ant.living), null, 'no rigs in the other looks');
    // Cover (ant-promotion/cover.js, from the lab page ant-hide): none below level 4. At level 4 or above, a device that has not seen it
    // is taught once: a rock ahead and a hunter behind it that does not see the player. Every look draws rocks and grass; the save keeps its format.
    await toMenu(); await page.evaluate(([k, st]) => { localStorage.setItem(k, JSON.stringify({ skin: { c: '#3a2a22', p: 'plain' }, stack: st, xp: 0, sound: true, look: 1, wild: true })); localStorage.removeItem('ant-promotion:cover'); }, [KEY, ladder.slice(0, 3)]);
    await page.reload(); await page.click('#continue'); await sleep(200);
    assert.equal(await page.evaluate(() => window.__ant.s.cover.rocks.some(r => r.teach) || localStorage.getItem('ant-promotion:cover')), null, 'no cover and no teaching below level 4');
    await page.click('#pause'); await page.click('#paused .toMenu');
    await page.evaluate(([k, st]) => localStorage.setItem(k, JSON.stringify({ skin: { c: '#3a2a22', p: 'plain' }, stack: st, xp: 0, sound: true, look: 1, wild: true })), [KEY, ladder.slice(0, 6)]);
    await page.reload(); await page.click('#continue');
    await until(page, () => JSON.parse(localStorage.getItem('ant-promotion:cover') || '{}').taught && window.__ant.s.cover.rocks.some(r => r.teach), 'the first rock is taught');
    await sleep(500); assert.equal(await page.evaluate(() => window.__ant.s.mobs.find(m => m.teach)?.alert), false, 'the hunter behind the teaching rock has not seen the player');
    for (const look of [0, 1, 2, 3, 4, 5]) { await page.evaluate(n => window.__ant.look(n), look); await sleep(250); assert.equal(await mode(), 'play', `look ${look} draws cover`); }
    await page.evaluate(() => { const { s, FORMS, me } = window.__ant, p = s.player, m = s.mobs.find(m => FORMS[m.f].power > me(s).power); p.safe = 0; p.hideAt = 1e9; p.x = m.x; p.y = m.y; });
    await until(page, () => window.__ant.mode === 'dead', 'death card with cover');
    const after = await saved(); assert.ok(!('cover' in after) && !('taught' in after), 'cover is not in the save');
    await page.click('#goOn'); await page.click('#pause'); await page.click('#paused .toMenu'); await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, kept]);
    // The evolving meadow (ant-promotion/meadow.js, from the lab page ant-evolve): its own key, never the save. Nothing changes before
    // 6 counted runs; a meadow that has learned is on the world, in the field guide and on the death card, and its numbers go into
    // the life's lab record; the reset asks twice. Seeded through meadow.js, the way a player's device would hold it.
    const MK = 'ant-promotion:meadow', meadowOf = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), MK);
    const seed = runs => page.evaluate(async ([k, runs]) => { const MW = await import('./meadow.js'), M = MW.newMeadow(); M.runs = runs; for (const f of window.__ant.FORMS.filter(f => f.level >= 1)) { M.sp[f.name] = [0.8, 0.6, 0.5, 0.5, 0.7, 0.3]; M.shown[f.name] = [3, 2, 2, 2, 2, 1]; } localStorage.setItem(k, JSON.stringify(M)); }, [MK, runs]);
    await page.evaluate(k => localStorage.removeItem(k), MK); await page.reload(); await page.click('#continue');
    assert.equal(await page.evaluate(() => 'meadow' in window.__ant.s), false, 'a new player plays the plain meadow');
    await toMenu(); assert.equal(await meadowOf(), null, 'a run shorter than 30 s does not count');
    await seed(5); await page.reload(); await page.click('#continue'); assert.equal(await page.evaluate(() => 'meadow' in window.__ant.s), false, 'five runs: still the plain meadow');
    await toMenu(); await folded('#toMeadow'); assert.equal(await mode(), 'meadow'); assert.match(await page.textContent('#meadowSay'), /after 6 runs \(1 to go\)/, 'the field guide says when it starts');
    await page.click('#meadow .back'); await seed(9); await page.reload();
    assert.equal(await page.textContent('#toMeadow'), 'Field guide · gen 9');
    await folded('#toMeadow'); assert.ok(await page.$$eval('#meadowList .mspecies', l => l.length) > 20, 'the field guide lists each changed species'); await page.click('#meadow .back');
    await page.click('#continue'); assert.ok(await page.evaluate(() => { const { s } = window.__ant; return !!s.meadow && s.mobs.some(m => s.meadow.form(window.__ant.FORMS[m.f], true, false).ev); }), 'nine runs: the world has the evolved animals');
    for (const look of [0, 1, 2, 3, 4, 5]) { await page.evaluate(n => window.__ant.look(n), look); await sleep(250); assert.equal(await mode(), 'play', `look ${look} draws evolved animals`); }
    await page.evaluate(() => { const T = window.__ant.meadow.tally; T.time = 40; window.__ant.meadow.meadow.shown = {}; });
    await page.evaluate(() => { const { s, FORMS, me } = window.__ant, p = s.player, m = s.mobs.find(m => FORMS[m.f].power > me(s).power && !m.nem && !m.old); p.safe = 0; p.hideAt = 1e9; p.x = m.x; p.y = m.y; });
    await until(page, () => window.__ant.mode === 'dead', 'death card with the meadow');
    assert.match(await page.textContent('#learned'), /^What the meadow learned/, 'the death card says what the meadow learned'); assert.equal(await page.$$eval('#learned .mrow', l => l.length), 2, 'two lines'); assert.match(await page.textContent('#learned'), /More in the field guide\.$/, 'and no long count when many changed'); assert.equal((await meadowOf()).runs, 10, 'the run counted');
    const told = labRuns(page, 'ant-promotion').filter(r => r.data.outcome === 'died').at(-1)?.data.events.find(e => e.type === 'meadow')?.data;
    assert.ok(told && told.gen === 10 && told.why === 'died' && told.mean.length === 6, 'the life\'s lab record has the generation and the trait summary');
    await page.click('#goOn'); assert.ok(await page.evaluate(() => !!window.__ant.s.meadow), 'the next life plays the meadow');
    assert.ok(!('meadow' in await saved()) && !('sp' in await saved()), 'the meadow is not in the save');
    await toMenu(); await folded('#toMeadow'); await page.click('#meadowReset'); assert.match(await page.textContent('#meadowReset'), /Tap again/); assert.equal((await meadowOf()).runs, 10, 'one tap forgets nothing');
    await page.click('#meadowReset'); assert.equal((await meadowOf()).runs, 0, 'the second tap starts the meadow over'); assert.deepEqual((await meadowOf()).sp, {});
    // The practice meadow (note #261): any of the 51 animals, its skill, nothing saved. From a mid-climb save with a rival, practice as
    // a Wolf: press the skill, eat, fill the bar, die, change to a Dragon, fire pagehide, leave for the menu. Every key stays byte-identical.
    await page.click('#meadow .back');
    const pk = () => page.evaluate(() => Object.fromEntries(['ant-promotion:v1', 'ant-promotion:meadow', 'ant-promotion:cover'].map(k => [k, localStorage.getItem(k)])));
    await page.evaluate(k => { const F = window.__ant.FORMS, v = JSON.parse(localStorage.getItem(k)); v.stack = [1, 2, 3, 4, 5, 6].map(L => F.findIndex(f => f && f.level === L && f.role !== 'runner' || f.level === 1 && L === 1)); v.xp = 4;
      v.nem = { gen: 1, persona: { name: 'Old Scar the Dog', title: 'The Patient', colour: '#ff4fd8', lines: { rise: 'a', notice: 'b', escape: 'c', kill: 'd', beaten: 'e' }, knobs: {} }, history: [], sim: { f: F.findIndex(f => f.name === 'Dog'), bonus: 0, kills: 1, escapes: 0, kin: 0, knobs: {} } }; localStorage.setItem(k, JSON.stringify(v)); }, KEY);
    await page.reload(); await until(page, () => window.__ant, 'game script');
    const pBefore = await pk(), pMenu = await page.textContent('#continue'); assert.equal(JSON.parse(pBefore[KEY]).stack.length, 6, 'a level-6 save');
    await page.click('#toPractice'); assert.equal(await mode(), 'practice'); assert.equal(await page.$$eval('#practiceList .practiceOpt', l => l.length), 51, 'every animal with a skill');
    await page.click('#practiceList [data-name="Wolf"]'); assert.equal(await mode(), 'play');
    assert.deepEqual(await page.evaluate(() => { const { s, level, me } = window.__ant; return [level(s), me(s).name, !!s.nemesis, s.mobs.some(m => m.old), window.__ant.practice.name]; }), [10, 'Wolf', false, false, 'Wolf'], 'a Wolf at its own level, no rival, no old hunters');
    assert.match(await page.textContent('#who'), /^Practice · Wolf/);
    await page.click('#power'); await until(page, () => window.__ant.s.powers > 0, 'the skill is used'); assert.ok(await page.evaluate(() => window.__ant.s.player.cd <= 3), 'skills wait 3 s at most in practice');
    await page.evaluate(() => { const { s, powerOf, me } = window.__ant, m = s.mobs.find(m => powerOf(m) < me(s).power); m.x = s.player.x; m.y = s.player.y; }); await until(page, () => window.__ant.s.eaten > 0, 'eats in practice');
    await page.evaluate(fillPracticeBar);
    await until(page, () => window.__ant.s.player.xp === 0 && !window.__ant.s.choosing && window.__ant.mode === 'play', 'a full bar promotes nobody in practice');
    await page.evaluate(() => { const { s, FORMS, me } = window.__ant, p = s.player, m = s.mobs.find(m => FORMS[m.f].power > me(s).power); p.safe = 0; p.hideAt = 1e9; p.x = m.x; p.y = m.y; });
    await until(page, () => window.__ant.mode === 'dying', 'caught in practice'); await until(page, () => window.__ant.mode === 'play' && !window.__ant.s.dead, 'back as the same animal, no death card', 4000);
    assert.deepEqual(await page.evaluate(() => [window.__ant.me(window.__ant.s).name, !!window.__ant.s.nemesis]), ['Wolf', false], 'still a Wolf, and no new rival');
    await page.click('#pause'); assert.ok(await page.isVisible('#practiceOther')); await page.click('#practiceOther'); await page.click('#practiceList [data-name="Dragon"]');
    assert.equal(await page.evaluate(() => window.__ant.level(window.__ant.s)), 18, 'a Dragon at the top');
    // Note #274: a skill that acts on a hunter gets one. As a Wasp, the staged hunter rests, walks in, and the sting finds it.
    await page.click('#pause'); await page.click('#practiceOther'); await page.click('#practiceList [data-name="Wasp"]');
    await until(page, () => { const { s } = window.__ant, h = s.mobs.find(m => m.id === s.practiceHunter); return h && h.walk && Math.hypot(h.x - s.player.x, h.y - s.player.y) < 150; }, 'the staged hunter walks in at the Wasp', 60000);
    assert.ok(await page.evaluate(() => document.getElementById('power').classList.contains('now')), 'the skill button pulses as it walks in');
    await page.click('#power', { force: true }); await until(page, () => window.__ant.s.powers > 0, 'the Wasp sting finds the hunter', 10000); // force: a pulsing button is never "stable"
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))); assert.deepEqual(await pk(), pBefore, 'pagehide in practice writes nothing');
    await toMenu();
    assert.deepEqual(await pk(), pBefore, 'practice changed no saved key'); assert.equal(await page.textContent('#continue'), pMenu, 'the menu offers the real climb');
    assert.ok(!await page.isVisible('#practiceOther'), 'no practice button on a real pause');
    await page.click('#continue'); assert.deepEqual(await page.evaluate(() => [window.__ant.level(window.__ant.s), !!window.__ant.s.nemesis, window.__ant.practice]), [6, true, null], 'the real climb, with its rival'); await toMenu();
    await page.goto(`${base}/ant-promotion/?labRunSource=agent&lang=tr`); await until(page, () => window.__ant, 'game script'); await folded('#toMeadow'); assert.equal(await page.textContent('#meadow h2'), 'Saha rehberi', 'the field guide in Turkish');
    await page.evaluate(k => { localStorage.removeItem(k); localStorage.removeItem('kit:lang'); }, MK);
  },
  // The three games of 2026-11-23. Each has its own full check (experiments/<slug>/check.mjs); this is the shared part:
  // the page loads through the kit with no error, a run starts from Play, pause holds it, and leaving for the menu
  // sends one lab record marked as an agent run. Run a game's own check after changing that game.
  // Grapevine, then its More villages (2026-11-29): with village 25 cleared, the button opens village 1 of the endless
  // run; leaving it sends one run named more-1; grapevine-save is untouched and the run's own key holds no progress yet.
  async grapevine(page) {
    await started(page, 'grapevine', 'grapevineState', '#toMenu');
    const save = JSON.stringify({ v: 1, sound: true, best: Object.fromEntries(Array.from({ length: 25 }, (_, k) => [k + 1, 3])), opened: 26, daily: {} });
    await page.goto(`${base}/grapevine/?labRunSource=agent`); await page.evaluate(LAB_LOCAL);
    await page.evaluate(s => { localStorage.setItem('grapevine-save', s); localStorage.removeItem('grapevine-more'); }, save);
    await page.reload(); await until(page, () => window.grapevineState?.().screen === 'menu', 'menu');
    await zoomable(page, '#c'); // menus zoom, the play surface does not (kit/zoom.js playZoom)
    await page.click('#more'); await until(page, () => window.grapevineState().mode === 'more', 'a More village starts');
    assert.equal((await page.evaluate(() => window.grapevineState().moreN)), 1, 'village 1');
    await page.evaluate(() => { const el = document.querySelector('#pause'); el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', bubbles: true, cancelable: true })); el.click(); });
    await page.click('#toMenu'); await until(page, () => window.grapevineState().screen === 'menu', 'back on the menu');
    const moreRuns = () => labRuns(page, 'grapevine').filter(r => String(r.data.start?.level).startsWith('more-'));
    for (let i = 0; i < 80 && !moreRuns().length; i++) await sleep(100);
    const runs = moreRuns();
    assert.equal(runs.length, 1, 'one run sent'); assert.deepEqual([runs[0].data.start.level, runs[0].data.outcome], ['more-1', 'left']);
    assert.equal(await page.evaluate(() => localStorage.getItem('grapevine-save')), save, 'grapevine-save untouched');
    const more = await page.evaluate(() => JSON.parse(localStorage.getItem('grapevine-more') || '{}'));
    assert.deepEqual([more.at ?? 1, more.run ?? 0, more.solved ?? 0], [1, 0, 0], 'no More progress from leaving');
    await page.evaluate(() => { localStorage.removeItem('grapevine-save'); localStorage.removeItem('grapevine-more'); });
  },
  ducklings: page => started(page, 'ducklings', 'ducklingsState', '#pauseMenu', '#c, #quack'),
  borrowed: page => started(page, 'borrowed', 'borrowedState', '#toMenu', '#c'),
  advisors: page => started(page, 'advisors', 'advisorsState', '#toMenu'),
  // Human Framework round prototypes (unlisted): the game's own scripted play runs from the first screen to the end.
  bucketline: page => autoRun(page, 'bucketline', 'won'),
  nighttrain: page => autoRun(page, 'nighttrain', 'won'),
  threecrowns: page => autoRun(page, 'threecrowns', 'won'),
  shadow: page => autoRun(page, 'shadow', 'won'),
  substitute: page => autoRun(page, 'substitute', 'won'),
  // Note #293: the store and each choice in exact numbers (setting "Numbers", key advisors:set:numbers, default on).
  // Read from the state, not the eased picture: right after a pick the numbers already equal the village.
  async 'advisors numbers'(page) {
    await page.goto(`${base}/advisors/?labRunSource=agent`); await page.evaluate(LAB_LOCAL); await page.reload();
    await until(page, () => window.advisorsState?.().screen === 'menu', 'menu');
    await page.click('#play'); await until(page, () => window.advisorsState().screen === 'play' && window.advisorsState().card, 'a card');
    const same = async what => {
      const st = await page.evaluate(() => window.advisorsState());
      const v = st.vil, want = { g: Math.round(v.grain), c: Math.round(v.coins), f: Math.round(v.folk), ch: Math.round(v.cheer) };
      assert.deepEqual(st.numbers, want, `the numbers show the village exactly (${what})`);
      assert.equal(st.rects.hud.h, 70, 'the HUD has room for the numbers row');
      for (const side of ['left', 'right']) for (const n of Object.values(st.amounts?.[side] ?? {})) assert.match(n, /^[+\u2212]\d+$/, 'an amount reads +n or \u2212n');
    };
    await same('first card');
    // real taps on a panel (advisorsPlay would reset the eased picture and hide a lag); a card with no effect is skipped
    let moved = 0;
    for (let i = 0; i < 8 && moved < 2; i++) {
      await until(page, () => { const s = window.advisorsState(); if (s.card && !s.busy && !['day', 'ask', 'return'].includes(s.card.kind)) window.advisorsPlay(['n']); return s.card && !s.busy && ['day', 'ask', 'return'].includes(s.card.kind) && s.panels; }, 'a choice card', 12000);
      await sleep(900);
      // a side the village cannot pay chooses nothing (round 3), so the tap goes to a side it can
      const before = await page.evaluate(() => window.advisorsState()), want = i % 2 ? 'right' : 'left', side = before.options?.[want]?.ok === false ? (want === 'left' ? 'right' : 'left') : want, at = before.panels[side];
      await page.mouse.click(at.x, at.y);
      await until(page, n => window.advisorsState().acts > n, 'the pick', 8000, before.acts);
      const after = await page.evaluate(() => window.advisorsState());
      if (JSON.stringify(after.vil) !== JSON.stringify(before.vil)) moved++;
      await same(`after pick ${i + 1}`);
    }
    assert.ok(moved >= 1, 'a pick changed the village');
    await page.evaluate(() => localStorage.setItem('advisors:set:numbers', 'off')); await page.reload();
    await until(page, () => window.advisorsState?.().screen === 'menu', 'menu again');
    const off = await page.evaluate(() => window.advisorsState());
    assert.deepEqual([off.numbers, off.amounts, off.rects.hud.h], [null, null, 50], 'Numbers off: no numbers row, the old HUD height');
  },
  // The opening story cards come before the field: this check is about the field, so it starts with them off.
  defence: page => started(page, 'defence', 'defenceState', '#toMenu', '#c', { 'defence:set:story': 'off' }),
  async fox(page) {
    const old = JSON.stringify({ state: { stage: 3 }, at: 123, revision: 2 });
    await page.goto(`${base}/notes/button.js`);
    await page.evaluate(value => localStorage.setItem('intern:run:v3', value), old);
    await page.goto(`${base}/fox/?labRunSource=agent`);
    await page.waitForSelector('#begin');
    assert.equal(await page.innerText('#place'), 'The old workshop is closed. This is the theatre it became.');
    assert.ok(await page.isVisible('#place'));
    assert.equal(await page.evaluate(() => localStorage.getItem('fox:run:v1')), null);
    await page.evaluate(LAB_LOCAL);
    await page.reload();
    await page.waitForSelector('#begin');
    assert.ok(await page.isHidden('#place'), 'the welcome is shown once, even before play');
    assert.equal(await page.evaluate(() => localStorage.getItem('intern:run:v3')), old);
    // Scene shortcuts are an in-game convenience for existing testers.
    // A local fixture stands in for the marker set after Access opens.
    for (const tester of [false, true, false]) {
      await page.evaluate(active => active ? localStorage.setItem('notes.k', 'access') : localStorage.removeItem('notes.k'), tester);
      await page.click('#settings');
      await page.waitForSelector('#preferences');
      assert.equal(await page.locator('#sceneTests').count(), Number(tester));
      if (tester) {
        await page.locator('#sceneTests summary').click();
        const links = await page.locator('#sceneTests a').evaluateAll(a => a.map(link => link.pathname));
        assert.equal(new Set(links).size, 8);
        for (const path of links) {
          assert.match(path, /^\/fox\/jobs\/[a-z]+\/demo\.html$/);
          const response = await page.request.get(base + path);
          assert.ok(response.ok(), path);
          assert.match(response.headers()['content-type'], /html/);
        }
      }
      await page.click('#back');
    }
    const before = await page.innerText('body');
    await page.click('#begin');
    await page.waitForSelector('#stage[data-scene="play"] canvas');
    const seen = await page.evaluate(() => ({
      text: document.body.innerText, scroll: document.documentElement.scrollHeight - innerHeight,
      field: document.querySelector('#stage canvas').getBoundingClientRect().height / innerHeight,
    }));
    assert.notEqual(seen.text, before, 'the start button changes the screen');
    assert.ok(seen.scroll <= 1, 'the page does not scroll in play');
    assert.ok(seen.field >= 0.45, 'the playfield is at least 45% of the screen height');
  },
  pair: page => started(page, 'pair', 'pairState', '#toMenu', null),
  async alibi(page) {
    await started(page, 'alibi', 'alibiState', '#toMenu');
    // A new player's first Play opened the practice case (note #260); alibi-practice remembers it, so the next Play is case 1.
    { const st = () => page.evaluate(() => window.alibiState()); const play = async () => { await page.click('#play'); await until(page, () => window.alibiState().screen === 'play', 'a case starts'); };
      const back = async () => { await page.click('#pause'); await page.click('#toMenu'); await until(page, () => window.alibiState().screen === 'menu', 'back on the menu'); };
      assert.equal(await page.evaluate(() => localStorage.getItem('alibi-practice')), '1', 'the first Play opened practice');
      assert.equal(await page.evaluate(() => localStorage.getItem('alibi-save')), null, 'opening practice writes no game save');
      await page.evaluate(() => localStorage.removeItem('alibi-practice')); await page.reload(); await until(page, () => window.alibiState?.().screen === 'menu', 'menu');
      await zoomable(page, '#c'); // menus zoom, the play surface does not (kit/zoom.js playZoom)
      await play(); assert.equal((await st()).step, 0, 'a fresh save: Play opens practice'); await back();
      await page.reload(); await until(page, () => window.alibiState?.().screen === 'menu', 'menu'); await play(); assert.equal((await st()).step, null, 'after practice, Play opens case 1'); await back();
      await page.evaluate(() => { localStorage.removeItem('alibi-practice'); localStorage.setItem('alibi-save', JSON.stringify({ level: 3, campaignVersion: 2, stars: { 1: 3, 2: 2 } })); }); await page.reload(); await until(page, () => window.alibiState?.().screen === 'menu', 'menu');
      await play(); assert.equal((await st()).step, null, 'a player with a save is never sent to practice'); await back();
      assert.equal(await page.evaluate(() => localStorage.getItem('alibi-practice')), null, 'and is not marked');
      await page.evaluate(() => { localStorage.removeItem('alibi-save'); localStorage.setItem('alibi-practice', '1'); }); await page.reload(); await until(page, () => window.alibiState?.().screen === 'menu', 'menu'); }
    // The practice case (note #245): from the menu, one step at a time, and nothing of it is saved.
    const kept = await page.evaluate(() => localStorage.getItem('alibi-save'));
    await page.click('#learn'); await until(page, () => window.alibiState().step === 0 && !document.querySelector('#coach').hidden, 'practice starts');
    await page.click('#coachOk'); assert.equal(await page.evaluate(() => window.alibiState().step), 1);
    await page.click('#pause'); await page.click('#toMenu'); assert.equal(await page.evaluate(() => window.alibiState().step), null, 'leaving ends practice');
    assert.equal(await page.evaluate(() => localStorage.getItem('alibi-save')), kept, 'practice saves nothing');
    // Cases 1 to 7 show the guide line in words; case 8 keeps it for screen readers only (note #268).
    for (const [level, shown] of [[1, true], [7, true], [8, false]]) {
      await page.goto(`${base}/alibi/?level=${level}&labRunSource=agent&lang=en`); await until(page, () => window.alibiState, 'game script');
      await page.locator('#play').evaluate(b => b.click()); await until(page, () => window.alibiState().screen === 'play', 'a case starts');
      await until(page, () => document.getElementById('playGuide').textContent, 'the guide line');
      assert.equal(await page.isVisible('#playGuide') && await page.evaluate(() => document.getElementById('playGuide').getBoundingClientRect().width > 100), shown, `case ${level}: guide line in words ${shown ? 'shown' : 'hidden'}`);
    }
    // 2026-11-29: the hints setting moves the words line; the stakeout opens after case 7 and keeps its own save;
    // the small-games link shows only for a visit from /small/.
    const words = async (level, hints) => {
      await page.evaluate(h => localStorage.setItem('alibi:set:hints', h), hints);
      await page.goto(`${base}/alibi/?level=${level}&labRunSource=agent&lang=en`); await until(page, () => window.alibiState, 'game script');
      await page.locator('#play').evaluate(b => b.click()); await until(page, () => window.alibiState().screen === 'play', 'a case starts');
      await until(page, () => document.getElementById('playGuide').textContent, 'the guide line');
      return page.evaluate(() => [window.alibiState().words, window.alibiState().options.hints]);
    };
    assert.deepEqual(await words(8, 'always'), [true, 'always'], 'hints always: case 8 shows the words');
    assert.deepEqual(await words(1, 'off'), [false, 'off'], 'hints off: case 1 hides them');
    await page.evaluate(() => { localStorage.removeItem('alibi:set:hints'); localStorage.setItem('alibi-save', JSON.stringify({ level: 3, campaignVersion: 2, stars: { 1: 3, 2: 2 } })); });
    await page.goto(`${base}/alibi/?labRunSource=agent&lang=en`); await until(page, () => window.alibiState?.().screen === 'menu', 'menu');
    assert.ok(await page.isDisabled('#shift'), 'the stakeout is shut before case 8');
    assert.equal(await page.locator('.kit-home-small').count(), 0, 'no small-games link without ?from=small');
    assert.equal(await page.textContent('#menu .kit-home-hub'), 'More games', 'opened directly: the menu links on to the other games');
    const saved = JSON.stringify({ level: 8, campaignVersion: 2, stars: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 3, 7: 3 }, retries: {}, sound: true, daily: { last: '', streak: 0, best: 0, days: {} }, hardDaily: { last: '', streak: 0, best: 0, days: {} } });
    await page.evaluate(v => localStorage.setItem('alibi-save', v), saved);
    await page.goto(`${base}/alibi/?labRunSource=agent&lang=en&from=small`); await until(page, () => window.alibiState?.().screen === 'menu', 'menu');
    assert.equal(await page.locator('#menu .kit-home').count(), 1, 'the small-games link shows with ?from=small');
    await page.click('#shift'); await until(page, () => window.alibiState().screen === 'play' && window.alibiState().shift, 'a stakeout starts');
    const shift = await page.evaluate(() => window.alibiState().shift);
    assert.deepEqual([shift.n, shift.lives], [0, 3], 'a stakeout starts at case 1 with three lamps');
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('alibi-shift'))).runs, 1, 'alibi-shift counts the stakeout');
    await page.click('#pause'); await page.click('#toMenu'); await until(page, () => window.alibiState().screen === 'menu', 'back on the menu');
    assert.equal(await page.evaluate(() => localStorage.getItem('alibi-save')), saved, 'a stakeout leaves the campaign save as it was');
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('hub:results'))).alibi.last, 'left', 'the small-games home hears how the run ended');
    // The look and pace settings change what the player gets; a solved case counts as a win for the home.
    await page.evaluate(() => { localStorage.setItem('alibi:set:look', 'bright'); localStorage.setItem('alibi:set:pace', 'brisk'); });
    await page.goto(`${base}/alibi/?labRunSource=agent&lang=en&from=small`); await until(page, () => window.alibiState?.().screen === 'menu', 'menu');
    assert.ok(await page.evaluate(() => document.querySelector('canvas').style.filter), 'look bright brightens the board');
    await page.click('#shift'); await until(page, () => window.alibiState().screen === 'play' && window.alibiState().shift, 'a brisk stakeout starts');
    assert.equal(await page.evaluate(() => window.alibiState().shift.pace), 1.5, 'pace brisk deals the stakeout on the faster gradient');
    await page.click('#pause'); await page.click('#toMenu'); await until(page, () => window.alibiState().screen === 'menu', 'back on the menu');
    await page.locator('#play').evaluate(b => b.click()); await until(page, () => window.alibiState().screen === 'play' && window.alibiState().level === 8, 'case 8 starts');
    const liar = await page.evaluate(async () => (await import('/alibi/sim.js')).caseVariant(8, window.alibiState().variant).culprit);
    await page.evaluate(id => dispatchEvent(new KeyboardEvent('keydown', { key: String(id + 1), shiftKey: true })), liar);
    await until(page, () => window.alibiState().screen === 'reveal', 'the stamp lands');
    await page.click('#skipReveal'); await until(page, () => window.alibiState().screen === 'done', 'the result card');
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('hub:results'))).alibi.wins, 1, 'a solved case is a win for the small-games home');
  },
  // Small games (/small/<name>/, until 2026-11-25 /lab/<name>/): an old save survives, a finger steers, pause stops time, one audio context after the first tap.
  async 'small/thankful'(page) {
    const KEY = 'thankful:v1';
    await page.goto(`${base}/small/thankful/?day=2026-11-23`); await until(page, () => window.__thankful, 'game script');
    await page.evaluate(k => localStorage.setItem(k, JSON.stringify({ v: 1, days: { '2026-11-21': [{ k: 'bread' }, { k: 'water' }], '2026-11-22': [{ k: 'home' }, { k: 'family' }, { k: 'friend' }] }, look: 'sky', sound: true })), KEY);
    await page.reload(); await until(page, () => window.__thankful?.lights.length === 5, 'five old lights');
    assert.equal(await page.evaluate(() => window.__thankful.lights.length), 5, 'old save: five lights survive reload');
    await zoomable(page, '#c'); // menus zoom, the play surface does not (kit/zoom.js playZoom)
    assert.equal(await page.evaluate(() => window.audioLog.made), 0, 'no audio before the first tap');
    await page.click('[data-kind="bread"]');
    assert.equal(await page.evaluate(() => window.audioLog.made), 1, 'first tap starts audio');
    await page.click('[data-kind="water"]'); await page.click('[data-kind="home"]');
    assert.equal(await page.textContent('#line'), 'Today is in your sky.', 'three taps finish today');
    assert.equal(await page.evaluate(() => window.__thankful.state.days['2026-11-23'].length), 3, 'today has three lights');
    assert.equal(await page.evaluate(() => window.__thankful.give('friend')), false, 'a fourth thanks is refused');
    assert.equal(await page.evaluate(() => window.__thankful.state.days['2026-11-23'].length), 3, 'the fourth thanks did not change today');
    const picture = await page.evaluate(() => window.__thankful.picture());
    assert.equal(picture.width, 1080); assert.equal(picture.height, 1350); assert.ok(picture.bytes > 20000, 'picture has PNG image data');
    // Daily flowers (2026-11-25): the buttons show the flower each kind grows that day, the same for everyone, in Turkish too.
    await page.goto(`${base}/small/thankful/?day=2026-11-25&lang=tr`); await until(page, () => window.__thankful, 'game script');
    assert.equal(await page.getAttribute('[data-kind="bread"]', 'aria-label'), 'ekmek: arpa', 'bread grows barley on 25 Nov, named in Turkish');
    assert.equal(await page.textContent('#line'), 'Bugün · 0/3 teşekkür · 3 kaldı', 'Turkish line on the next day');
    await page.goto(`${base}/small/thankful/?day=2026-11-24&lang=en`); await until(page, () => window.__thankful, 'game script');
    assert.equal(await page.getAttribute('[data-kind="bread"]', 'aria-label'), 'bread: wheat', 'before the change bread grows wheat');
  },
  async 'small/pitch'(page) {
    // Paper Pitch: an old save survives, a tap on a pulsing point draws a line, leaving the page pauses.
    await page.goto(`${base}/notes/button.js`); await page.evaluate(() => { localStorage.clear(); localStorage.setItem('pitch:v1', '{"played":1,"level":1,"lossStreak":0,"wins":1,"sound":true,"daily":{}}'); localStorage.setItem('pitch:hint', '1'); });
    await page.goto(`${base}/small/pitch/`); await until(page, () => window.__pitch?.ready, 'game script');
    await zoomable(page, '#c'); // menus zoom, the play surface does not (kit/zoom.js playZoom)
    const kept = await page.evaluate(() => window.__pitch.save());
    assert.equal(kept.played, 1, 'old save: games played survive'); assert.equal(kept.wins, 1, 'old save: wins survive'); assert.equal(kept.level, 1, 'old save: level survives');
    assert.equal(await page.evaluate(() => window.__pitch.rung), 6, 'old save: Medium becomes the Medium rung (level 7 of 8)');
    await page.click('#play'); await until(page, () => window.__pitch.canTap, 'the player may move');
    const at = await page.evaluate(() => window.__pitch.legal[0]);
    await page.mouse.click(at.sx, at.sy); await until(page, () => window.__pitch.segments > 0, 'a tap on a legal point draws a line');
    await page.evaluate(() => dispatchEvent(new Event('blur'))); await until(page, () => window.__pitch.paused, 'leaving the page pauses');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll');
    // The puzzle book (2026-11-24): its own key, and a tap in a puzzle counts a try.
    await page.goto(`${base}/small/pitch/`); await until(page, () => window.__pitch?.ready, 'game script again');
    await page.click('#puzzles'); await until(page, () => window.__pitch.screen === 'book', 'the puzzle book opens');
    await page.click('#bookGrid button:first-child'); await until(page, () => window.__pitch.mode === 'puzzle' && window.__pitch.canTap, 'puzzle 1 is in play');
    const start = await page.evaluate(() => window.__pitch.segments), p1 = await page.evaluate(() => window.__pitch.legal[0]);
    await page.mouse.click(p1.sx, p1.sy); await until(page, n => window.__pitch.segments > n, 'a tap in a puzzle draws a line', 8000, start);
    const more = await page.evaluate(() => JSON.parse(localStorage.getItem('pitch:more')));
    assert.equal(more.book.net.tries, 1, 'the puzzle try is saved under pitch:more');
    assert.deepEqual(Object.keys(JSON.parse(await page.evaluate(() => localStorage.getItem('pitch:v1')))).sort(), ['daily', 'level', 'lossStreak', 'played', 'sound', 'wins'], 'pitch:v1 keeps its old shape');
  },
  async 'small/ring'(page) {
    // Firefly Ring: an old save survives, a dragged finger lays thread, leaving the page pauses.
    await page.goto(`${base}/notes/button.js`); await page.evaluate(() => { localStorage.clear(); localStorage.setItem('ring:v1', '{"v":1,"sound":true,"nights":2,"dawns":1,"best":412,"bestRing":16,"endless":false,"endlessBest":0,"daily":{}}'); localStorage.setItem('ring:hint', '1'); });
    await page.goto(`${base}/small/ring/`); await until(page, () => window.__ring, 'game script');
    await zoomable(page, '#c'); // menus zoom, the play surface does not (kit/zoom.js playZoom)
    const kept = await page.evaluate(() => window.__ring.save());
    assert.equal(kept.best, 412, 'old save: best score survives'); assert.equal(kept.nights, 2, 'old save: nights survive'); assert.equal(kept.bestRing, 16, 'old save: best ring survives');
    assert.equal(await page.evaluate(() => window.__ring.nights()), null, 'nights 2 and 3 have their own key, not written at load'); assert.equal(await page.isVisible('#nights'), true, 'old save with a dawn: night 2 is open');
    await page.click('#play'); await until(page, () => window.__ring.phase === 'play', 'the night is in play', 8000);
    const box = await page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.6 }; });
    await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 60, box.y + 20, { steps: 8 });
    await until(page, () => window.__ring.threadPoints > 0, 'a dragged finger lays thread'); await page.mouse.up();
    await page.evaluate(() => dispatchEvent(new Event('blur'))); await until(page, () => window.__ring.mode !== 'play', 'leaving the page pauses');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll');
    // The red orb (2026-12-18): its card opens from the menu, its level has two orbs, and it writes no new key.
    await page.goto(`${base}/small/ring/`); await until(page, () => window.__ring?.mode === 'menu', 'menu again');
    await page.click('#orb'); await until(page, () => window.__ring.mode === 'orbCard', 'the orb card');
    await page.click('#orbGo'); await until(page, () => window.__ring.kind === 'orb' && window.__ring.phase === 'play', 'the orb level');
    assert.equal(await page.evaluate(() => window.__ring.creatures().filter(c => c.kind === 'orb').length), 2, 'two orbs');
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('ring:')).sort()), ['ring:hint', 'ring:v1'], 'the orb adds no storage key');
  },
  // The first-time help (kit/hint.js) on each page that uses it.
  'hint ant-promotion': page => hinted(page, { path: '/ant-promotion/', play: '#continue', resume: '#resume', key: 'ant-promotion:hint', delay: 3000, moved: () => window.__ant.input.x > 0, legacy: { 'ant-promotion:v1': '{"skin":{"c":"#c0271f","p":"stripes"},"xp":0,"sound":true,"look":2}' } }),
  'hint lantern': page => hinted(page, { point: '.hand', path: '/lantern/', play: '#play', resume: '#go', key: 'lantern-hint', seed: { 'lantern-tutorial': '1' }, delay: 1000, timing: { start: '#play' }, before: () => window.lanternState().target, moved: t => window.lanternState().target !== t, alive: () => { const s = window.lanternSim(); s.safe = 60; s.light = 1; }, legacy: { 'lantern-bank': '120', 'lantern-night': '3' } }),
  'hint advisors': page => hinted(page, { path: '/advisors/', play: '#play', resume: '#resume', key: 'advisors:hint', delay: 3000, moved: () => window.advisorsState().touched, legacy: { 'advisors:season:v1': '{"v":1,"seed":5,"acts":["w"]}' },
    // round 3 (Astra F20): the hint is put away by an accepted choice, never by a press that chooses nothing
    input: async page => { const s = await page.evaluate(() => window.advisorsState()); const side = s.options?.left?.ok === false ? 'right' : 'left'; await page.mouse.click(s.panels[side].x, s.panels[side].y); await until(page, () => window.advisorsState().acts > 0, 'hint: a tap on a panel chooses', 8000); } }),
  // Story cards and guided training come before the idle hint and do its job: the hint is checked with both off.
  'hint defence': page => hinted(page, { path: '/defence/', play: '#play', resume: '#resume', key: 'defence:hint', seed: { 'defence:set:story': 'off', 'defence:set:training': 'off' }, delay: 3000, moved: () => window.defenceState().sel !== null, legacy: { 'defence:run:v1': JSON.stringify({ v: 1 }) } }),
  // Know Each Other: the hint points at Ready on the first hand-over; a tap on it starts the first answer.
  'hint pair': page => hinted(page, { path: '/pair/', play: '#play', resume: '#resume', key: 'pair:hint', delay: 3000, canvas: '#ready', noAutoPause: true /* a hand-off no longer pauses when the page loses focus (PR 1074) */, releaseInput: true, waitInput: true, moved: () => window.pairState().phase === 'answer', legacy: { 'pair:prefs': '{"v":1,"sound":true,"games":1}' } }),
  'hint borrowed': page => hinted(page, { path: '/borrowed/', play: '#play', resume: '#resume', key: 'borrowed:hint', delay: 3000, moved: () => window.borrowedState().touched, legacy: { 'borrowed-save': '{"v":1,"sound":true,"best":530,"runs":4,"gallery":{"busker":1},"daily":{},"taught":1}' } }),
  'hint ducklings': page => hinted(page, { path: '/ducklings/', play: '#play', resume: '#resume', key: 'ducklings:hint', delay: 3000, before: () => window.ducklingsState().rollCalls, moved: n => window.ducklingsState().rollCalls > n, legacy: { 'ducklings-save': '{"v":1,"sound":true,"opened":2,"stars":{"1":2},"best":{"1":140},"endless":0,"home":2,"album":{},"taught":true}' } }),
  'hint grapevine': page => hinted(page, { path: '/grapevine/?level=2', play: '#play', resume: '#resume', key: 'grapevine:hint', delay: 3000, moved: () => window.grapevineState().touched, legacy: { 'grapevine-save': '{"v":1,"sound":true,"best":{"1":3},"opened":2,"daily":{}}' } }),
  // Paper Pitch acts when the finger lifts (a press may become a drag from the ball), so it has its own first-time help check: `hinted` asserts before the lift.
  async 'hint small/pitch'(page) {
    const on = () => page.evaluate(() => !!document.querySelector('.kit-hint.on'));
    await page.goto(`${base}/notes/button.js`); await page.evaluate(() => localStorage.clear());
    await page.goto(`${base}/small/pitch/`); await page.waitForSelector('#play'); await sleep(3500); assert.equal(await on(), false, 'hint: not on the menu');
    await page.click('#play'); await until(page, () => !!document.querySelector('.kit-hint.on'), 'hint: shown after the delay', 11000);
    const { x, y, top } = await page.evaluate(() => { const r = document.querySelector('.kit-hint .knob').getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, top: document.elementFromPoint(x, y)?.id }; });
    assert.equal(top, 'c', 'hint: the game canvas is what a finger on the hint touches');
    await page.mouse.click(x, y); await until(page, () => window.__pitch.segments > 0, 'hint: a tap where the hint points draws a line', 3000);
    assert.equal(await page.evaluate(() => document.querySelector('.kit-hint')), null, 'hint: gone on the first input');
    assert.equal(await page.evaluate(() => localStorage.getItem('pitch:hint')), '1', 'hint: the player is remembered');
    await page.goto(`${base}/notes/button.js`); await page.evaluate(() => { localStorage.clear(); localStorage.setItem('pitch:v1', '{"played":1,"level":1,"lossStreak":0,"wins":1,"sound":true,"daily":{}}'); });
    await page.goto(`${base}/small/pitch/`); await page.click('#play'); await sleep(4500); assert.equal(await on(), false, 'hint: never shown to a returning player');
  },
  'hint small/ring': page => hinted(page, { path: '/small/ring/', play: '#play', resume: '#resume', key: 'ring:hint', delay: 3000, before: () => window.__ring.threadPoints, moved: n => window.__ring.threadPoints > n || window.__ring.fingerDown, legacy: { 'ring:v1': '{"v":1,"sound":true,"nights":2,"dawns":1,"best":412,"bestRing":16,"endless":false,"endlessBest":0,"daily":{}}' } }),
  // Old /proto/ links move to the top level with their query; the new URL plays to its first frame.
  // Pass the Flame, a mode inside Lantern (modes/flame.js). It took the place of the lab pages flame-a and flame-b: a link of
  // either old format opens straight on the handoff (never Lantern's menu), is carried one leg and goes on as a link of the one
  // new format; the lab pages' saves (name, settings) carry over and are never written; a refused link is a fresh flame and no
  // part of it reaches the page as markup; an idle boat drops; the leg is recorded from start to end; English and Turkish.
  async 'lantern flame'(page) {
    const A = '#f=2~d66770cc~1~47~1840~23~1840:Sam', B = '1.23.64.41200.93ci.Ana*1700*Bo*1720*Cem*1740*Dee*1760*Eli*1780*Fay*1800*Gus*1820*Sam*1840~pw2m1ui0';
    const mode = () => page.evaluate(() => window.lanternMode());
    const old = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('flame:')).sort().map(k => [k, localStorage.getItem(k)])));
    // open(): a fresh document each time (a change of fragment alone does not load the page again), watching for the menu
    const open = async url => {
      await page.goto('about:blank'); await page.goto(`${base}${url}`);
      await until(page, () => window.lanternMode?.()?.id === 'flame', 'the link opens Pass the Flame');
      assert.equal(await page.evaluate(() => window.menuShown), undefined, `${url.slice(0, 40)}: the menu was never on screen`);
      assert.equal(await page.evaluate(() => document.body.classList.contains('flame-arriving')), false, 'the arriving mark is taken off');
    };
    const take = async () => {
      const box = await page.locator('#c').boundingBox(), at = [box.width / 2, box.height * 0.62];
      await finger(page, '#c', [['pointerdown', ...at]]);
      await until(page, () => window.lanternMode().phase === 'leg', 'a touch on the river takes the flame');
      const before = (await mode()).target;
      await finger(page, '#c', [['pointermove', at[0] + 60, at[1]]]);
      await until(page, t => window.lanternMode().target > t && window.lanternMode().playing, 'the finger that took the flame steers the boat', 4000, before);
      await finger(page, '#c', [['pointerup', at[0] + 60, at[1]]]);
    };
    const carry = async how => { await page.evaluate(how => window.lanternFlame.warp(90, how), how); await until(page, () => window.lanternMode().sheet, 'the leg ends on its card', 12000); };
    await page.addInitScript(() => { // the menu on screen at any moment of a flame link's arrival is a failure
      if (!/mode=flame/.test(location.search)) return;
      const look = () => { const m = document.getElementById('menu'); if (m?.classList.contains('on') && getComputedStyle(m).visibility !== 'hidden' && window.lanternMode && !window.lanternMode()) { if (!window.flameLeft) window.menuShown = true; } };
      new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true }); setInterval(look, 4);
    });
    await page.goto(`${base}/lantern/`); await page.evaluate(LAB_LOCAL);
    const seeds = { 'flame:name': 'Old Sam', 'flame:set:look': 'thermal', 'flame:set:drop': 'ends', 'flame:set:retryRule': 'once', 'flame:set:difficulty': 'gentle', 'flame:set:sound': 'on', 'flame:played': '1', 'flame:hint': '1' };
    await page.evaluate(s => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seeds);
    const kept = await old();

    // An old flame-a link: the handoff at once, the lab page's settings and name carried over.
    await open(`/lantern/?mode=flame${A}`);
    let m = await mode();
    assert.deepEqual([m.phase, m.from, m.count, m.carrier, m.received, m.byLink, m.refused], ['arrive', 'a', 1, 2, 47, true, false], 'the flame-a link is read');
    assert.deepEqual([m.view, m.pace, m.look, m.difficulty], ['horizon', 'calm', 'thermal', 'gentle'], 'defaults, and the look and difficulty the lab page had saved');
    assert.match(await page.textContent('#flameStory'), /Sam/); assert.equal(await page.isVisible('#menu'), false);
    await take(); await carry('steer');
    m = await mode(); assert.deepEqual([m.phase, m.mayPass], ['handoff', true], 'a steered leg is handed on');
    assert.equal(await page.inputValue('#flameName'), 'Old Sam', 'the name the lab page saved');
    await page.fill('#flameName', 'Deniz <i>'); await page.click('#flamePass');
    await until(page, () => window.lanternMode().how, 'the link is made');
    m = await mode(); assert.match(m.link, /\/lantern\/\?mode=flame&src=friend#f=3~[0-9a-f]{8}~2~\d+~\d+~\d+~1840:Sam~\d+-gentle:Deniz%20i$/, 'one new format, the chain one longer, the name as plain text');
    for (let i = 0; i < 80 && !labRuns(page, 'lantern').some(r => r.data.outcome === 'dawn'); i++) await sleep(100);
    const run = labRuns(page, 'lantern').find(r => r.data.outcome === 'dawn'); assert.ok(run, 'the leg is recorded');
    assert.deepEqual([run.data.start.mode, run.data.start.flamePace, run.data.start.flameView, run.data.start.flameBrighter, run.data.start.linkFormat, run.data.start.carrier, run.data.start.arrived], ['flame', 'calm', 'horizon', 'on', 'a', 2, 47], 'the start holds the settings and the link');
    assert.deepEqual([run.data.summary.mode, run.data.summary.relay, run.data.summary.passable, typeof run.data.summary.gain], ['flame', 'handoff', true, 'number'], 'the end holds the outcome');
    assert.ok(run.data.events.some(e => e.type === 'flame_ember') && run.data.events.some(e => e.type === 'flame_end'), 'the events between are there');
    assert.deepEqual(await old(), kept, 'the lab pages\' keys are as they were');
    const save = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('lantern-mode-flame:')).sort().map(k => [k, localStorage.getItem(k)])));
    assert.deepEqual([save['lantern-mode-flame:name'], save['lantern-mode-flame:set:flameLook'], save['lantern-mode-flame:set:flameDrop'], save['lantern-mode-flame:set:flameRetry'], save['lantern-mode-flame:carried']], ['Deniz i', 'thermal', 'ends', 'once', '1'], 'the mode keeps its own save');

    // The new link, opened as the next person would: carrier 3.
    await open(m.link.slice(base.length)); const next = await mode();
    assert.deepEqual([next.from, next.count, next.carrier, next.byLink], ['3', 2, 3, true], 'the new link continues the chain');
    assert.match(await page.textContent('#flameStory'), /Deniz i /); assert.equal(await page.$('#modePanel i'), null, 'a name never becomes markup');
    // Turkish, on the arrival.
    await page.click('#flameLang'); assert.equal(await page.textContent('#flameTitle'), '2. alev'); assert.equal(await page.textContent('#flameCue'), 'Alevi almak için dokun');
    await page.click('#flameGear'); assert.match(await page.textContent('#flameSet h2'), /Alevi Devret · Ayarlar/); await page.click('#flameSetClose');
    await page.click('#flameLang'); assert.equal(await page.textContent('#flameTitle'), 'Flame 2');
    // An idle boat drops, and with the saved rules (the chain ends, one try) nothing can be passed.
    await take(); await carry('idle'); m = await mode();
    assert.deepEqual([m.phase, m.mayPass, m.mayRetry], ['drop', false, false], 'an idle boat drops the flame');
    assert.equal(await page.isVisible('#flamePass'), false); assert.equal(await page.isVisible('#flameNew'), true);
    await page.click('#flameNew'); await until(page, () => window.lanternMode().phase === 'arrive' && !window.lanternMode().byLink, 'a new flame');
    assert.equal(new URL(page.url()).hash, '', 'the old flame has left the address'); assert.equal(new URL(page.url()).searchParams.get('mode'), 'flame');

    // An old flame-b link, in the shape the worker's redirect gives it (?mode=flame&flame=...).
    await open(`/lantern/?mode=flame&flame=${B}`); m = await mode();
    assert.deepEqual([m.from, m.count, m.carrier, m.received], ['b', 23, 24, 64], 'the flame-b link is read');
    // Pause, and back to the handoff from the pause card.
    await take(); await page.click('#pause'); const held = (await mode()).flame; await sleep(300);
    assert.equal((await mode()).flame, held, 'a pause holds the flame'); assert.match(await page.textContent('#line'), /%/);
    await page.evaluate(() => { window.flameLeft = true; }); await page.click('#toMenu'); await until(page, () => window.lanternMode().phase === 'arrive', 'Menu on the pause card goes back to the handoff');
    assert.equal((await mode()).count, 23, 'with the flame still there');

    // Refused links: a fresh flame, and nothing of the link on the page.
    for (const bad of ['#f=2~deadbeef~1~47~1840~23~1840:Sam', '#f=3~00000000~1~47~1840~23~1840:%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E', `&flame=${B.replace('Sam', '<b>')}`]) {
      await open(`/lantern/?mode=flame${bad}`); m = await mode();
      assert.deepEqual([m.byLink, m.refused, m.count], [false, true, 0], `${bad.slice(0, 24)} is refused whole`);
      assert.equal(await page.$('#modePanel img, #modePanel b'), null); assert.doesNotMatch(await page.textContent('#modePanel'), /Sam|onerror/);
    }
    await page.evaluate(() => { window.flameLeft = true; }); await page.click('#mode .back'); assert.equal(await page.isVisible('#menu'), true, 'Back reaches Lantern\'s menu'); assert.equal(await mode(), null);
    assert.deepEqual(await old(), kept, 'the lab pages\' keys are still as they were');
  },
  async 'old links'(page) {
    const response = await page.goto(`${base}/proto/lantern/?x=1`);
    assert.equal(page.url(), `${base}/lantern/?x=1`, 'redirected with the query');
    assert.equal((await response.request().redirectedFrom().response()).status(), 301, 'a permanent redirect');
    await until(page, () => window.lanternState?.().screen === 'tutor', 'a first visit opens on How to play (round fifteen)'); await page.keyboard.press('Escape');
    await page.click('#play'); await startedAtOnce(page); const t = (await page.evaluate(() => window.lanternState())).t;
    await page.waitForFunction(t => window.lanternState().playing && window.lanternState().t > t, t);
    // The lab index is retired: production sends /lab/ on to /all/ (src/worker.mjs), which this server does not copy, so read the first hop only.
    const hop = await page.request.get(`${base}/proto/lab/`, { maxRedirects: 0 }); assert.deepEqual([hop.status(), hop.headers().location], [301, `${base}/lab/`], 'the old lab index address');
    const hub = await page.goto(`${base}/proto/`);
    assert.equal(page.url(), `${base}/`, '/proto/ goes to the hub of every game (the root; /all/ goes on to it)');
    assert.equal(hub.status(), 200, 'the hub responds successfully');
  },
  // The lab is down: every send fails, and the game plays on with no page error.
  async 'lab down'(page) {
    page.context().labDown = true;
    await page.goto(`${base}/lantern/`); await page.evaluate(LAB_LOCAL); await page.reload();
    await page.click('#play'); await startedAtOnce(page); await page.evaluate(() => { window.lanternSim().light = 0.0001; });
    await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'end card');
    await page.click('#go'); assert.ok((await page.evaluate(() => window.lanternState())).playing, 'plays on');
    assert.ok(page.context().labTried > 0, 'a send was tried');
  },
  // The page is put away and left while a record is still being compressed: no page error (WebKit raised one).
  async 'leaving mid-run'(page) {
    await page.goto(`${base}/lantern/`); await page.evaluate(LAB_LOCAL); await page.reload();
    await page.click('#play'); await startedAtOnce(page);
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
      await page.goto(`${base}/kit/`); await sleep(300);
      await page.goto(`${base}/lantern/`); await page.click('#play');
    }
  },
  // Lantern's 3D water (experiments/lantern/ripples.js, ripples-gl.js): the rippled view runs, the GPU field matches the CPU one
  // that bots.mjs checks, a ring shows on the screen, long frames step it down and never back up, and less motion turns it off.
  // With --mutate the field is computed but not drawn, and the ring check must fail.
  // Lantern's dare by link (experiments/kit/dare.js): the menu shows a friend's dare, the run is the friend's river with the same
  // abilities in it, a player who shares scores sends nothing to the board from it, and the card makes a link back.
  async 'lantern dare'(page) {
    let posts = 0; await page.route('**/lab-api/board/**', r => { if (r.request().method() === 'POST') posts++; return r.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[],"place":0}' }); });
    await page.goto(`${base}/lantern/?lang=en&dare=bad.link`);
    assert.ok(await page.isHidden('#dareCard'), 'a broken dare link shows no dare');
    await page.evaluate(() => { for (const [k, v] of Object.entries({ 'lantern:set:river': 'classic', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-name': 'Ada', 'lantern-share': '1', 'lantern-board-id': '11111111-2222-4333-8444-555555555555' })) localStorage.setItem(k, v); });
    await page.goto(`${base}/lantern/?lang=en&dare=k2j9x.7.1.Sam`);
    await until(page, () => !document.getElementById('dareCard').hidden, 'the dare is on the menu');
    assert.equal(await page.textContent('#dareGo'), 'Play Sam’s river'); assert.equal(await page.textContent('#dareText'), 'Sam scored 7 points on the endless river.'); assert.equal(await page.getAttribute('#dareGo', 'aria-label'), 'Play the dare and beat 7 points', 'the traced label carries no name');
    assert.ok(await page.isVisible('#ordinaryPlay'), 'and the way to play Lantern without the dare');
    await page.click('#dareGo'); await until(page, () => window.lanternState().playing, 'the dare starts');
    assert.ok(await page.isVisible('#rival'), 'the target shows in the run'); assert.equal(await page.textContent('#rival'), 'Sam scored 7 points on the endless river.');
    await page.keyboard.press('p'); await page.click('#pauseLanguage');
    assert.match(await page.textContent('#rival'), /sonsuz nehirde 7 puan/);
    await page.click('#pauseLanguage'); await page.click('#go');
    assert.equal(await page.textContent('#rival'), 'Sam scored 7 points on the endless river.', 'the HUD uses the current language');
    assert.equal(await page.evaluate(() => document.getElementById('rival').classList.contains('passed')), false, 'not yet passed');
    const run = await page.evaluate(() => { const s = window.lanternSim(); return { seed: s.seed, their: s.dare && s.dare.score, things: [...s.on, ...s.gifts], endless: s.endless, gentle: !!s.gentle }; });
    assert.deepEqual(run, { seed: parseInt('k2j9x', 36), their: 7, things: ['boost'], endless: true, gentle: false }, 'the same river with the same abilities; the banks follow the River setting, Classic here');
    await page.evaluate(() => { const s = window.lanternSim(); s.rocks = []; s.next = Infinity; s.safe = 60; }); await until(page, () => window.lanternState().score > 7, 'a score past the dare', 30000);
    await until(page, () => document.getElementById('rival').classList.contains('passed'), 'the target is marked once passed');
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 0; s.hearts = 1; s.shield = 0; s.field = 0; s.x = 5; }); await until(page, () => window.lanternState().screen === 'card', 'the dare ends', 15000);
    assert.match(await page.textContent('#line'), /You beat Sam by \d+ points\./); assert.match(await page.textContent('#title'), /^Scored \d+ points$/); assert.equal(await page.textContent('#dareSend'), 'Send your score back');
    assert.ok(await page.isHidden('#rival'), 'the target leaves with the run'); assert.equal(await page.textContent('#dareSame'), 'Same river, same hearts.');
    assert.equal(posts, 0, 'a dare takes no board ticket and sends no score'); assert.equal(await page.evaluate(() => localStorage.getItem('lantern-best-endless')), null, 'a dare is not a best endless score');
    await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('none'); } }, configurable: true }); });
    await page.click('#dareSend'); await until(page, () => !document.getElementById('dareUrl').hidden, 'with no share sheet and no clipboard the link is shown');
    assert.match(await page.inputValue('#dareUrl'), /\/lantern\/\?dare=k2j9x\.\d+\.1\.Ada&src=friend$/, 'the link back: the same river, this score, this name');
    assert.ok(await page.isHidden('#dareAsk'), 'a player with a name is not asked for one');
    assert.match(await page.textContent('#dareNote'), /your score and your name in it\.$/, 'the note says what the link carries');
    // Name asked at the first dare tap (share loop, 2026-11-27): optional; an empty field sends a link with no name and no trailing dot.
    const share0 = await page.evaluate(() => localStorage.getItem('lantern-share'));
    await page.evaluate(() => localStorage.removeItem('lantern-name'));
    await page.click('#dareSend'); assert.ok(await page.isVisible('#dareName'), 'with no name, the first dare tap asks for one'); assert.equal(await page.textContent('#dareSend'), 'Send the dare');
    await page.click('#dareSend'); await until(page, () => /dare=k2j9x\.\d+\.1&src=friend$/.test(document.getElementById('dareUrl').value), 'an empty name sends a link that ends at the number');
    assert.match(await page.textContent('#dareNote'), /and no name\.$/, 'the note says the link has no name in it'); assert.equal((await page.evaluate(() => localStorage.getItem('lantern-dare-asked'))), '1');
    await page.click('#dareSend'); assert.ok(await page.isHidden('#dareAsk'), 'asked once: the next dare is sent without asking');
    await page.evaluate(() => localStorage.removeItem('lantern-dare-asked'));
    await page.click('#dareSend'); await page.fill('#dareName', 'Bo'); await page.keyboard.press('p'); assert.equal((await page.evaluate(() => window.lanternState().screen)), 'card', 'typing P in the name does nothing else');
    await page.fill('#dareName', 'Bo'); await page.click('#dareSend'); await until(page, () => /dare=k2j9x\.\d+\.1\.Bo&src=friend$/.test(document.getElementById('dareUrl').value), 'a typed name rides in the link');
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern-name')), 'Bo', 'the name is kept under the board\'s own key'); assert.equal(await page.evaluate(() => localStorage.getItem('lantern-share')), share0, 'and shares nothing by itself');
    // Back on the menu, a finished dare shows its result and Send it back, not the dare again.
    await page.click('#toMenu'); assert.match(await page.textContent('#dareText'), /You beat Sam by \d+ points\.$/); assert.ok(await page.isVisible('#dareText'));
    assert.equal(await page.textContent('#dareGo'), 'Send it back'); assert.ok(await page.isVisible('#dareAgain'), 'the dare can still be played again');
    const done = JSON.parse(await page.evaluate(() => localStorage.getItem('lantern-dare-done'))); assert.equal(done.k, `${parseInt('k2j9x', 36)}.7.1.Sam`);
    await page.reload(); await until(page, () => window.lanternState, 'reload'); assert.equal(await page.textContent('#dareGo'), 'Send it back', 'and after a reload');
    await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('none'); } }, configurable: true }); });
    await page.evaluate(() => { localStorage.removeItem('lantern-dare-asked'); localStorage.removeItem('lantern-name'); });
    await page.click('#dareGo'); assert.ok(await page.isVisible('#menuDareAsk #dareName'), 'Send it back asks for a name too');
    await page.fill('#dareName', 'Bo'); await page.keyboard.press('Enter');
    await until(page, () => !document.getElementById('dareUrl').hidden, 'Send it back shows the fallback link');
    assert.match(await page.inputValue('#menuDareShare #dareUrl'), /dare=k2j9x\.\d+\.1\.Bo&src=friend$/, 'the menu uses the same link input');
    assert.equal(await page.locator('#menuDareShare #dareUrl').evaluate(el => el.readOnly && el.selectionEnd === el.value.length && getComputedStyle(el).userSelect === 'text'), true, 'the link can be selected');
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('lantern-dare-done')); d.n = 0; localStorage.setItem('lantern-dare-done', JSON.stringify(d)); });
    await page.reload(); await until(page, () => window.lanternState, 'reload a zero result');
    assert.ok(await page.isHidden('#dareGo') && await page.isVisible('#dareAgain'), 'a zero result can only be replayed');
    // Links: no trailing dot is valid; a score of 0 or past what the mode can make is refused.
    await page.goto(`${base}/lantern/?lang=en&dare=k2j9x.7.1`); await until(page, () => !document.getElementById('dareCard').hidden, 'a link with no name and no trailing dot works');
    assert.equal(await page.textContent('#dareGo'), 'Play a friend’s river');
    for (const bad of ['k2j9x.0.1', 'k2j9x.100001.1', 'k2j9x.101.129']) { await page.goto(`${base}/lantern/?lang=en&dare=${bad}`); await until(page, () => window.lanternState, 'load'); assert.ok(await page.isHidden('#dareCard'), `${bad}: a score the mode cannot make shows no dare`); }
    // A tower dare: the same level from the same floor, scored in percent; the player's own climb is untouched.
    await page.evaluate(() => { localStorage.setItem('lantern-tower-at', '4'); localStorage.setItem('lantern-tower-floor', '0'); });
    const tower = await page.evaluate(async () => { const { riverBits } = await import('/lantern/dare-river.js?v=10'); const { create } = await import('/lantern/sim.js?v=25'); return riverBits(create(99, 2, 'tower', [], {}, 12, 0), 2); });
    await page.goto(`${base}/lantern/?lang=en&dare=2r.19.${tower}.Sam`);
    await until(page, () => window.lanternState, 'load'); assert.ok(await page.isHidden('#dareCard'), 'a score below the starting floor is invalid');
    await page.goto(`${base}/lantern/?lang=en&dare=2r.40.${tower}.Sam`); await until(page, () => !document.getElementById('dareCard').hidden, 'a tower dare');
    assert.equal(await page.textContent('#dareText'), 'Sam reached 40% on the tower at level 12.'); await page.click('#dareGo'); await until(page, () => window.lanternState().playing, 'the tower dare starts');
    const tw = await page.evaluate(() => { const s = window.lanternSim(); return { tower: s.tower, climb: s.climb, seed: s.seed, from: s.fromFloor }; }); assert.deepEqual(tw, { tower: true, climb: 12, seed: 99, from: 2 }, 'level 12 from floor 2 on the same seed');
    assert.equal(await page.textContent('#rival'), 'Sam reached 40% on the tower at level 12.');
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 0; s.hearts = 1; s.shield = 0; s.field = 0; s.x = 5; }); await until(page, () => window.lanternState().screen === 'card', 'the tower dare ends', 15000);
    assert.match(await page.textContent('#line'), /(?:\+\d+ percentage points to beat Sam|You beat Sam by \d+ percentage points)\./); assert.ok(await page.isVisible('#dareSend'), 'a tower level can be dared');
    assert.deepEqual(await page.evaluate(() => [localStorage.getItem('lantern-tower-at'), localStorage.getItem('lantern-tower-floor')]), ['4', '0'], 'a tower dare leaves the climb as it was');
    await page.goto(`${base}/lantern/?lang=en&dare=k2j9x.100.385.Sam`);
    await until(page, () => window.lanternState, 'story dawn dare');
    assert.match(await page.textContent('#dareText'), /Sam reached Dawn 100% on night 3\. Match Sam: reach dawn/);
    await page.click('#dareGo');
    await page.evaluate(() => { const s = window.lanternSim(); s.y = 77.999; s.light = 0.000001; s.safe = 99; });
    await until(page, () => window.lanternState().screen === 'card', 'a lost attempt at a dawn dare', 15000);
    assert.match(await page.textContent('#line'), /Match Sam: reach dawn/);
    assert.doesNotMatch(await page.textContent('#line'), /points to beat/);
    await page.click('#go');
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 99; s.bonus = 1000; });
    await until(page, () => window.lanternState().screen === 'card', 'dawn matches the dare', 15000);
    assert.match(await page.textContent('#line'), /You matched Sam and won the dare/);
    assert.equal(await page.textContent('#dareSend'), 'Send your score back');

  },
  // Lantern's first screen and story card (share loop, 2026-11-27).
  async 'lantern tutorial retry'(page) {
    await page.goto(`${base}/lantern/?lang=en&labRunSource=agent`);
    await page.evaluate(LAB_LOCAL);
    await page.reload();
    // The first load above showed How to play once (round fifteen).
    await until(page, () => window.lanternState?.().screen === 'menu', 'practice menu');
    await page.evaluate(() => {
      const random = Math.random;
      Math.random = () => 2026 / 2 ** 31;
      try { document.getElementById('toTutor').click(); }
      finally { Math.random = random; }
    });
    const practice = await page.evaluate(async () => {
      const { centre, half } = await import('/lantern/sim.js?v=25');
      const river = window.lanternSim(), firstX = river.x, limit = performance.now() + 65000;
      const keyEvent = (type, key) => window.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
      let held = '', failure, passed, rockAt;
      const steer = x => {
        const dx = x - river.x;
        const key = dx > 0.016 ? 'ArrowRight' : dx < -0.016 ? 'ArrowLeft' : '';
        if (key === held) return;
        if (held) keyEvent('keyup', held);
        if (key) keyEvent('keydown', key);
        held = key;
      };
      try {
        while (performance.now() < limit) {
          const state = window.lanternState();
          if (state.screen !== 'play') return { failure, passed, end: state.screen };
          const rock = river.rocks.find(r => r.on && r.y >= river.y - 0.1);
          const pickup = river.embers.find(e => !e.got && e.y >= river.y - 0.1);
          let goal = pickup?.x ?? river.x;
          if (state.tutor === 0) goal = firstX + 0.19;
          if (state.tutor === 4 && state.tutorRepeats[4] > 0 && !failure) {
            const line = document.getElementById('tip').textContent;
            failure = { tutor: state.tutor, screen: state.screen, hearts: state.hearts, line, said: document.getElementById('say').textContent, sameRiver: river === window.lanternSim(), advanced: river.t > rockAt && river.y > 0, crashed: Boolean(state.crash) };
          }
          if (state.tutor === 4 && rock) {
            rockAt ??= river.t;
            const c = centre(river, rock.y);
            goal = failure ? c + (rock.x > c ? -1 : 1) * half(river, rock.y) * 0.51 : rock.x;
          }
          if (state.tutor === 5) {
            passed ??= state.tutorRepeats;
            if (rock && river.field) goal = rock.x;
          }
          steer(goal);
          await new Promise(done => requestAnimationFrame(done));
        }
        throw new Error(`practice stalled at lesson ${window.lanternState().tutor}`);
      } finally { if (held) keyEvent('keyup', held); }
    });
    assert.deepEqual(practice.failure, { tutor: 4, screen: 'play', hearts: 2, line: 'The river slows down. Steer round the rock on the side with more water.', said: 'That cost a heart!', sameRiver: true, advanced: true, crashed: false }, 'a rock costs a heart and the same lesson continues on the river');
    assert.deepEqual(practice.passed, [0, 0, 0, 0, 1, 0], 'three dodges complete the repeated step');
    assert.equal(practice.end, 'card');
    for (let i = 0; i < 80 && !labRuns(page, 'lantern').length; i++) await sleep(100);
    const runs = labRuns(page, 'lantern');
    assert.equal(runs.length, 1, 'a retry keeps the same recorded practice run');
    assert.equal(runs[0].data.outcome, 'done');
    assert.deepEqual(runs[0].data.summary.repeats, [0, 0, 0, 0, 1, 0]);
  },
  async 'lantern first screen'(page) {
    await page.goto(`${base}/lantern/?lang=en`); await page.evaluate(() => localStorage.clear()); await page.reload(); await until(page, () => window.lanternState, 'load');
    // No save: How to play first (round fifteen), with the recording notice on it; Escape goes on to the menu.
    assert.equal(await page.evaluate(() => window.lanternState().screen), 'tutor', 'a player with no save starts on How to play');
    assert.ok(await page.evaluate(() => { const r = document.querySelector('#recordTutor input')?.getBoundingClientRect(); return Boolean(r && r.width > 0 && r.top >= 0 && r.bottom <= innerHeight); }), 'the recording switch is on How to play');
    await page.keyboard.press('Escape'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
    // Then the full menu: the short first screen is a dare link's only since round fifteen.
    assert.equal(await page.evaluate(() => document.getElementById('menu').classList.contains('compact')), false, 'a newcomer past How to play gets the full menu');
    assert.equal(await page.textContent('#menu [data-i18n="tagline"]'), 'Carry the light down the river to dawn.');
    assert.ok(await page.isHidden('#less') && await page.isHidden('#more'), 'arrows wait for a second night');
    const box = await page.evaluate(() => ['#play', '#recordMenu input', '#recordMenu a'].map(q => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && r.width > 0 && r.top >= 0 && r.bottom <= innerHeight; }));
    assert.deepEqual(box, [true, true, true], 'Play, the recording switch and the privacy link are all on the first screen');
    assert.ok((await page.textContent('#menu')).includes(NOTICE), 'the kit\'s own notice');
    await page.uncheck('#recordMenu input'); assert.equal(await page.evaluate(() => localStorage.getItem('hf-lab-recording-off')), '1', 'unticking stops recording before any run'); await page.check('#recordMenu input');
    assert.ok(await page.isVisible('#toTutor') && await page.isHidden('#moreOptions'), 'no More: every entry is on the menu');
    // A returning player: the full menu.
    await page.evaluate(() => { localStorage.setItem('lantern-night', '2'); localStorage.setItem('lantern-tutorial', '1'); localStorage.setItem('lantern-hint', '1'); }); await page.reload(); await until(page, () => window.lanternState, 'reload');
    assert.equal(await page.evaluate(() => document.getElementById('menu').classList.contains('compact')), false, 'a returning player gets the full menu');
    assert.ok(await page.isVisible('#toModes') && await page.isVisible('#toShop'), 'Experiments and Shop are visible'); assert.ok(await page.isHidden('#toView'), 'Controls is in Settings');
    // Every tool is in view at once, with no More and no Less (owner, 2026-11-29: "Don't move buttons between views"). Round fifteen: the mute
    // button replaces Music on the menu, and Credits moved to Settings.
    for (const tool of ['#toBoard', '#toTutor', '#toSettings', '#mute']) assert.ok(await page.isVisible(tool), `${tool} is on the full menu`);
    assert.ok(await page.isHidden('#moreOptions'), 'the full menu has no More or Less');
    // Settings: outline and haptics, each with a default, saved under their own keys and in the run snapshot.
    await page.click('#toSettings'); assert.ok(await page.isVisible('#toView'), 'steering and view from Settings');
    assert.deepEqual(await page.evaluate(() => { const v = window.lanternSet(); return [v.outline, v.haptics]; }), ['1', '1'], 'outline and haptics are on by default');
    // One Settings page since round fifteen.
    await page.click('#setRows [data-setting="outline"] [data-value="0"]'); await page.click('#setRows [data-setting="haptics"] [data-value="0"]');
    assert.deepEqual(await page.evaluate(() => [localStorage.getItem('lantern:set:outline'), localStorage.getItem('lantern:set:haptics'), window.lanternSet().outline, window.lanternSet().haptics]), ['0', '0', '0', '0'], 'both are kept and read back');
    await page.click('#settings .back');
    // The flame gauge falls with the flame and rises with an ember.
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'night 2');
    assert.ok(await page.isVisible('#fuelIcon'), 'the gauge has a visible flame label');
    assert.ok(Number(await page.getAttribute('#fuel', 'aria-valuenow')) >= 98, 'a new story run starts full');
    const beforeKey = await page.evaluate(() => window.lanternState().target);
    await page.keyboard.down('ArrowLeft');
    await until(page, x => window.lanternState().target < x, 'the left arrow steers the boat', 8000, beforeKey);
    await page.keyboard.up('ArrowLeft');
    const gauge = () => page.evaluate(() => Number(document.getElementById('fuel').getAttribute('aria-valuenow')));
    await page.evaluate(() => { const s = window.lanternSim(); s.light = 0.5; s.safe = 60; }); await until(page, () => Number(document.getElementById('fuel').getAttribute('aria-valuenow')) <= 50, 'the gauge shows the flame');
    const low = await gauge(); await until(page, low => Number(document.getElementById('fuel').getAttribute('aria-valuenow')) < low, 'the gauge falls as the flame burns', 8000, low);
    const before = await gauge(); await page.evaluate(() => { const s = window.lanternSim(); s.embers.push({ x: s.x, y: s.y + 0.04, got: false, kind: 'ember' }); });
    await until(page, before => Number(document.getElementById('fuel').getAttribute('aria-valuenow')) > before, 'an ember lifts the gauge', 8000, before);
    // A story end card: Same river keeps the river; after a dawn, New river and Same river both.
    const seed = await page.evaluate(() => window.lanternSim().seed);
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 5; s.warm = 0; s.hearts = 1; s.light = 0.0001; s.rocks = []; }); await until(page, () => window.lanternState().screen === 'card', 'the night ends', 15000); /* safe keeps a rock from ending the night first; the dark ending is what is checked */
    assert.match(await page.textContent('#title'), /^The flame went out at \d+%$/, 'a flame-out card headlines the flame, not the hearts');
    assert.equal(await page.textContent('#line'), 'Embers feed the flame. Steer into them to keep it lit.');
    assert.match(await page.textContent('#sub'), /^\+\d+ embers? · \d+ total$/);
    assert.equal(await page.textContent('#sameRiver'), 'Try this river again');
    assert.equal(await page.textContent('#go'), 'New river'); await page.click('#sameRiver'); await until(page, () => window.lanternState().playing, 'again');
    assert.equal(await page.evaluate(() => window.lanternSim().seed), seed, 'Same river is the same river');
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 99; s.bonus = 1000; }); await until(page, () => window.lanternState().screen === 'card', 'dawn', 15000);
    assert.ok(await page.isVisible('#wonSameRiver') && await page.isVisible('#wonNewRiver'), 'after a dawn: New river and Same river');
    await page.click('#wonNewRiver'); await until(page, () => window.lanternState().playing, 'a new river'); const fresh = await page.evaluate(() => ({ seed: window.lanternSim().seed, stage: window.lanternSim().stage }));
    assert.notEqual(fresh.seed, seed, 'New river is a new river'); assert.equal(fresh.stage, 2, 'on the same night');
  },
  async 'lantern stranger question'(page) {
    // Stranger playtests (2026-12-07, kit/ask.js): a browser that opened with no save gets "What almost made you stop?" once, after its
    // first session ends (a dawn card, the third run's card, or the menu after a run), never in a run, never after practice, never twice.
    const ask = '.kit-ask', fresh = async (lang, w, h) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${base}/lantern/?lang=${lang}`); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('hf-lab-send-localhost', '1'); localStorage.setItem('kit:ask:agent', '1'); localStorage.setItem('lantern-howto-seen', '1'); });
      await page.reload(); await until(page, () => window.lanternState, 'load');
    };
    const asks = () => labSent(page).filter(r => r.game === 'lantern' && r.kind === 'run').flatMap(r => r.data.events ?? []).filter(e => e.type === 'ask');
    const fits = () => page.evaluate(() => { const f = document.querySelector('.kit-ask form').getBoundingClientRect(); return f.left >= 0 && f.right <= innerWidth && f.top >= 0 && f.bottom <= innerHeight && [...document.querySelectorAll('.kit-ask button')].every(b => b.getBoundingClientRect().height >= 44); });
    // English, 390 wide: a run left at the pause card ends on the menu, where the question waits; nothing shows during the run.
    await fresh('en', 390, 844);
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run'); await sleep(600);
    assert.equal(await page.locator(ask).count(), 0, 'no question during a run');
    await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused');
    assert.equal(await page.locator(ask).count(), 0, 'no question on the pause card');
    await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
    await until(page, () => document.querySelector('.kit-ask'), 'the question on the menu after the run');
    assert.equal(await page.textContent('#kitAskQ'), 'What almost made you stop?');
    assert.ok(await fits(), 'the question fits at 390 with finger-sized buttons');
    await shot(page, 'stranger-question-en-390');
    await page.fill('.kit-ask-text', '  The rocks in the dark  ');
    await page.click('.kit-ask-send'); await until(page, () => !document.querySelector('.kit-ask'), 'it closes after Send', 3000);
    for (let i = 0; i < 40 && !asks().length; i++) await sleep(100);
    assert.deepEqual(asks().map(e => e.data), [{ q: 'almostStop', a: 'The rocks in the dark', skipped: false, after: 'menu', lang: 'en' }], 'one ask event, trimmed text');
    // Never twice: another run and the menu again, then a reload of the same tab.
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a second run');
    await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused'); await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'menu');
    await sleep(300); assert.equal(await page.locator(ask).count(), 0, 'not asked a second time');
    await page.reload(); await until(page, () => window.lanternState, 'reload');
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run after reload');
    await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused'); await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'menu');
    await sleep(300); assert.equal(await page.locator(ask).count(), 0, 'not asked after a reload either');
    // Turkish, 320 wide: a dawn on the first run asks on the dawn card; Skip ends it and is recorded as skipped.
    labSent(page).length = 0;
    await fresh('tr', 320, 640);
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run');
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 99; s.bonus = 1000; }); await until(page, () => window.lanternState().screen === 'card', 'dawn', 15000);
    await until(page, () => document.querySelector('.kit-ask'), 'the question on the dawn card');
    assert.equal(await page.textContent('#kitAskQ'), 'Neredeyse bırakmana ne sebep oldu?');
    assert.ok(await fits(), 'the Turkish question fits at 320');
    await shot(page, 'stranger-question-tr-320');
    await page.click('.kit-ask-skip'); await until(page, () => !document.querySelector('.kit-ask'), 'Skip closes it', 2000);
    for (let i = 0; i < 40 && !asks().length; i++) await sleep(100);
    assert.deepEqual(asks().map(e => e.data), [{ q: 'almostStop', a: null, skipped: true, after: 'dawn', lang: 'tr' }], 'a skip is recorded with no text');
    // A browser with a save is not new: no question. Recording off: no question.
    for (const [what, key, value] of [['a returning player', 'lantern-night', '2'], ['recording off', 'hf-lab-recording-off', '1']]) {
      await page.goto(`${base}/lantern/?lang=en`); await page.evaluate(([key, value]) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('hf-lab-send-localhost', '1'); localStorage.setItem('kit:ask:agent', '1'); localStorage.setItem('lantern-howto-seen', '1'); localStorage.setItem(key, value); }, [key, value]);
      await page.reload(); await until(page, () => window.lanternState, 'load');
      await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run');
      await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused'); await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'menu');
      await sleep(300); assert.equal(await page.locator(ask).count(), 0, `no question for ${what}`);
    }
  },
  async 'lantern first run'(page) {
    // A first run teaches that embers are fuel and the flame bar is the timer (player notes, 2026-12-01: NOTES.md); a returning player sees none of it.
    await page.setViewportSize({ width: 390, height: 844 });
    // A newcomer past How to play (round fifteen).
    await page.goto(`${base}/lantern/?lang=en`); await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lantern-howto-seen', '1'); }); await page.reload(); await until(page, () => window.lanternState, 'load');
    // The language button names the language it switches to, and its accessible name starts with the words on it (WCAG 2.5.3).
    const language = () => page.evaluate(() => { const b = document.getElementById('menuLanguage'); return [b.textContent.trim(), b.getAttribute('aria-label')]; });
    assert.deepEqual(await language(), ['TR', 'TR · Türkçe'], 'an English page offers Turkish');
    await page.click('#menuLanguage'); assert.deepEqual(await language(), ['EN', 'EN · English'], 'a Turkish page offers English');
    await page.click('#menuLanguage'); assert.deepEqual(await language(), ['TR', 'TR · Türkçe'], 'and back');
    await page.click('#play'); await until(page, () => window.lanternState().playing && window.lanternState().lessonY !== null, 'the first run places its lesson ember');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'c', 'a run starts with focus on the river, which Enter and Space do not press (round fourteen)');
    assert.equal(await page.textContent('#say'), 'Steer into embers to feed your flame');
    const placed = await page.evaluate(() => { const s = window.lanternSim(), e = s.embers.find(e => e.y === s.lessonY); return e && Math.abs(e.x - s.x); });
    assert.ok(placed < 0.02, `the lesson ember sits in the boat's path (${placed})`);
    // The first catch: the bar flashes, the gain shows beside it and a note under it ties the two together.
    await until(page, () => window.lanternState().fedOnce, 'the boat takes the lesson ember without steering', 12000);
    const fed = await page.evaluate(() => ({ note: document.getElementById('fedNote').className, text: document.getElementById('fedNote').textContent, gain: document.getElementById('fuelGain').textContent, row: document.getElementById('fuelRow').classList.contains('fed'), say: document.getElementById('say').style.opacity }));
    assert.deepEqual(fed, { note: 'on', text: 'Embers feed the flame. The flame bar is your time.', gain: fed.gain, row: true, say: '0' }, 'the first catch is tied to the bar');
    assert.match(fed.gain, /^\+\d+% flame$/, 'the gain shows beside the bar');
    // The flame bar cues once through half (armed again only above 60%) and once when low.
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 600; s.rocks = []; });
    const cues = () => page.evaluate(() => window.lanternState().flameCues.join());
    const light = async (v, what) => { await page.evaluate(v => { window.lanternSim().light = v; }, v); await until(page, v => Math.abs(Number(document.getElementById('fuel').getAttribute('aria-valuenow')) - v * 100) < 3, what, 8000, v); };
    await light(0.45, 'below half'); await until(page, () => window.lanternState().flameCues.join() === 'half', 'the half cue');
    await light(0.55, 'just over half'); await light(0.45, 'below half again'); await sleep(200);
    assert.equal(await cues(), 'half', 'an ember that lifts the bar just over half does not cue twice');
    await light(0.2, 'low'); await until(page, () => window.lanternState().flameCues.join() === 'half,low', 'the low cue');
    await page.evaluate(() => { window.lanternSim().light = 1; });
    // Reeds: the line shows on the first brush, clears as the boat leaves them, and does not come back in the same run.
    const brush = 'Glow at the edge: reeds. They hold you back and dim the flame. Steer for open water.';
    const into = async (key, want, what) => { await page.keyboard.down(key); await until(page, want => window.lanternSim().brushed === want, what, 10000, want); await page.keyboard.up(key); };
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 0; s.rocks = []; s.next = Infinity; }); // the bank only holds a boat in while it is safe
    await into('ArrowLeft', true, 'the boat reaches the reeds');
    await until(page, brush => document.getElementById('say').textContent === brush && document.getElementById('say').style.opacity !== '0', 'the reed line', 4000, brush);
    await into('ArrowRight', false, 'the boat leaves the reeds');
    await until(page, () => document.getElementById('say').style.opacity === '0', 'the reed line clears when the boat leaves the reeds', 2000);
    await into('ArrowLeft', true, 'the reeds again'); await sleep(300);
    assert.equal(await page.evaluate(() => document.getElementById('say').style.opacity), '0', 'the reed line shows once a run');
    await into('ArrowRight', false, 'open water');
    // The first rock: hearts shake and a short -1 heart shows.
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 0; s.rocks.push({ x: s.x, x0: s.x, y: s.y + 0.02, y0: s.y + 0.02, rad: 0.03, kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false }); });
    await until(page, () => document.getElementById('heartLoss').classList.contains('on') && document.getElementById('hearts').classList.contains('shake'), 'a heart lost shows', 6000);
    assert.equal(await page.textContent('#heartLoss'), '−1 ♥');
    // Pause moves focus into the card, and resume brings it back.
    await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'go', 'pause focuses the card\'s first button');
    await page.keyboard.press('Escape'); await until(page, () => !window.lanternState().paused, 'resumed');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'c', 'resume puts focus back on the river (round fourteen)');
    // A flame-out card says what happened and what feeds the flame, with no hearts; every ember added to the total is listed.
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 600; s.rocks = []; s.taken = 1; s.warm = 0; s.light = 0.0001; });
    await until(page, () => window.lanternState().screen === 'card', 'the flame goes out', 15000);
    assert.match(await page.textContent('#title'), /^The flame went out at \d+%$/);
    assert.equal(await page.textContent('#line'), 'Embers feed the flame. Steer into them to keep it lit.');
    assert.ok(!(await page.locator('#resultDetails li:not([hidden])').allTextContents()).some(l => l.startsWith('Hearts')), 'no hearts on a flame-out card');
    assert.equal(await page.textContent('#bankParts'), '1 caught · +2 because every run pays at least 3', 'the floor of three is explained');
    assert.match(await page.textContent('#sub'), /^\+3 embers · 3 total$/);
    // Leaving a paused run for the menu banks its embers; the next card says so.
    await page.click('#sameRiver'); await until(page, () => window.lanternState().playing, 'again');
    assert.equal(await page.evaluate(() => window.lanternState().lesson), true, 'Same river keeps its lesson ember');
    assert.ok(await page.evaluate(() => document.getElementById('say').textContent !== 'Steer into embers to feed your flame' || document.getElementById('say').style.opacity === '0'), 'but the lesson line is said only until the first catch');
    await page.evaluate(() => { window.lanternSim().taken = 4; }); await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused again');
    await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a third run');
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 600; s.rocks = []; s.taken = 5; s.warm = 0; s.light = 0.0001; });
    await until(page, () => window.lanternState().screen === 'card', 'the third run ends', 15000);
    assert.equal(await page.textContent('#bankParts'), '5 caught · +4 from the run you left at the pause card', 'a run left from the pause card is counted on the next card, and named (round six)');
    assert.match(await page.textContent('#sub'), /^\+9 embers · 12 total$/, 'and in the headline, so the parts add up (round fourteen)');
    // The dawn bar marks the best distance.
    await page.click('#go'); await until(page, () => window.lanternState().playing, 'a fourth run');
    const best = await page.evaluate(() => [localStorage.getItem('lantern-best-1'), document.querySelector('#dawnBar .best').hidden, document.querySelector('#dawnBar .best').style.left]);
    assert.ok(Number(best[0]) > 0 && best[1] === false && best[2] === `${best[0]}%`, `the best distance is marked on the dawn bar (${best})`);
    // A returning player: no lesson line, and the first ember stays where the river put it.
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lantern-night', '2'); localStorage.setItem('lantern-tutorial', '1'); localStorage.setItem('lantern-hint', '1'); }); await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'reload');
    await page.click('#less'); await page.click('#play'); await until(page, () => window.lanternState().playing && window.lanternState().t > 0.5, 'a returning night 1');
    assert.deepEqual(await page.evaluate(() => [window.lanternState().lesson, window.lanternState().lessonY]), [false, null], 'a returning player gets no lesson ember');
    assert.notEqual(await page.textContent('#say'), 'Steer into embers to feed your flame');
    // 400% zoom: 320 CSS px wide. Nothing covers Play, for a new or a returning player.
    for (const fresh of [true, false]) {
      await page.setViewportSize({ width: 320, height: 200 });
      // Round fifteen: a new player past How to play.
      await page.evaluate(fresh => { localStorage.clear(); localStorage.setItem('lantern-howto-seen', '1'); if (!fresh) { localStorage.setItem('lantern-night', '2'); localStorage.setItem('lantern-tutorial', '1'); } }, fresh);
      await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'reload at 320 px');
      const hit = await page.evaluate(() => { const b = document.getElementById('play'), r = b.getBoundingClientRect(); return [0.1, 0.5, 0.9].every(f => b.contains(document.elementFromPoint(r.x + r.width * f, r.y + r.height / 2))) && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
      assert.ok(hit, `Play is whole and uncovered at 320x200 (${fresh ? 'new' : 'returning'} player)`);
    }
  },
  async 'lantern tilt asks in the Play tap'(page) {
    // An iPhone shows the motion prompt only inside a tap: a saved Tilt must not ask at boot, and must ask in the Play click.
    await page.addInitScript(() => {
      window.motionCalls = [];
      window.wakeAttempts = [];
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: {
        async request() {
          window.wakeAttempts.push(performance.now());
          if (window.wakeAttempts.length === 1) throw new Error('first request denied');
          return Object.assign(new EventTarget(), { release: () => Promise.resolve() });
        },
      } });
      Object.defineProperty(window, 'DeviceOrientationEvent', {
        configurable: true,
        value: { requestPermission() { window.motionCalls.push(window.event ? window.event.type : 'none'); return Promise.resolve('granted'); } },
      });
    });
    await page.goto(`${base}/lantern/?lang=en`);
    await page.evaluate(() => { localStorage.setItem('lantern-tutorial', '1'); localStorage.setItem('lantern-steer', 'tilt'); localStorage.setItem('lantern-steer-independent', '1'); });
    await page.reload();
    await until(page, () => window.lanternState?.().screen === 'menu', 'menu with a saved Tilt');
    await sleep(500);
    assert.equal((await page.evaluate(() => window.lanternState())).steering, 'tilt', 'the saved steering is Tilt');
    assert.deepEqual(await page.evaluate(() => window.motionCalls), [], 'a saved Tilt does not ask at boot, outside a tap');
    await page.click('#play');
    assert.deepEqual(await page.evaluate(() => window.motionCalls), ['click'], 'the Play click asks once, inside the click');
    await until(page, () => window.lanternState().playing, 'the run starts');
    await until(page, () => { dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 0, gamma: 0 })); return window.lanternState().tilting; }, 'a granted permission steers by tilt');
    await until(page, () => {
      dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 0, gamma: 0 }));
      return window.wakeAttempts.length === 2;
    }, 'tilt retries a refused wake lock');
    const attempts = await page.evaluate(() => window.wakeAttempts);
    assert.ok(attempts[1] - attempts[0] >= 1000, 'a refusal does not retry every frame');
    await finger(page, '#c', [['pointerdown', 100, 400], ['pointerup', 100, 400]]);
    assert.equal((await page.evaluate(() => window.motionCalls)).length, 1, 'later taps do not ask again');
  },
  async 'lantern controls'(page) {
    // Six of the nine pairs play in 3D, which headless Chromium draws at about ten frames a second; ?ripples=0 holds the water still,
    // which this check does not look at ('lantern ripples' does), so each step costs less.
    await page.goto(`${base}/lantern/?lang=en&ripples=0`);
    // Round fifteen: a new player past How to play.
    await page.evaluate(() => localStorage.setItem('lantern-howto-seen', '1')); await page.reload();
    const state = () => page.evaluate(() => window.lanternState());
    const open = async () => {
      // Round fifteen: Settings is on the menu for everyone.
      await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
      await page.click('#toSettings');
      await page.click('#toView');
    };
    const menu = async () => {
      await page.click('#controls .back');
      await page.click('#settings .back');
    };
    const seedLegacy = async (view, steer) => {
      await page.evaluate(([view, steer]) => {
        localStorage.setItem('lantern-view', view);
        localStorage.setItem('lantern-tutorial', '1');
        localStorage.removeItem('lantern-steer-independent');
        if (steer) localStorage.setItem('lantern-steer', steer);
        else localStorage.removeItem('lantern-steer');
      }, [view, steer]);
      await page.reload();
      await until(page, v => window.lanternState?.().view === v, `restored ${view}`, 20000, view);
    };
    assert.equal((await state()).steering, 'slide', 'a fresh game slides');
    for (const [view, old, expected] of [['2d', 'tilt', 'slide'], ['3d', 'press', 'slide'], ['first', null, 'tilt'], ['first', 'press', 'press']]) {
      await seedLegacy(view, old);
      assert.equal((await state()).steering, expected, `old ${view}/${old}`);
      assert.equal(await page.evaluate(() => localStorage.getItem('lantern-steer-independent')), '1', 'the migration is marked');
    }

    const set = (group, value) => page.click(`#controls [data-${group}="${value}"]`);
    const pause = () => finger(page, '#pause', [['pointerdown', 0, 0]]);
    // tilt.js drops readings after 1.5 s. Keep the sensor sending between slow WebGL frames
    // instead of sending only when waitForFunction polls on a frame. Stop it to test the fallback.
    const lean = gamma => page.evaluate(gamma => {
      clearInterval(window.motionTimer);
      if (gamma === null) return;
      const read = () => dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 0, gamma }));
      read();
      window.motionTimer = setInterval(read, 50);
    }, gamma);
    const requests = () => page.evaluate(() => window.motionRequests);
    await page.evaluate(() => {
      window.motionRequests = 0;
      window.motionAnswer = 'denied';
      Object.defineProperty(window, 'DeviceOrientationEvent', {
        configurable: true,
        value: { requestPermission() { window.motionRequests++; return Promise.resolve(window.motionAnswer); } },
      });
    });
    await open();
    await set('view', '2d');
    assert.equal(await requests(), 0, 'choosing a view asks for no permission');
    await set('steer', 'tilt');
    assert.equal(await requests(), 1, 'choosing Tilt asks for permission');
    await until(page, () => /Tilt is unavailable/.test(document.getElementById('motionNote').textContent), 'denial says slide is active');
    assert.equal((await state()).activeSteering, 'slide');
    assert.equal((await state()).view, '2d', 'denial preserves the view');
    await menu();
    await page.click('#play');
    await lean(25);
    assert.equal((await state()).tilting, false, 'a denied permission never starts tilt');
    await lean(null);
    assert.equal(await requests(), 1, 'Play does not ask again');
    await page.evaluate(() => { window.lanternSim().safe = 60; });
    const deniedX = (await state()).x;
    await finger(page, '#c', [['pointerdown', 100, 400], ['pointermove', 155, 400], ['pointerup', 155, 400]]);
    await until(page, x => window.lanternState().x > x + 0.03, 'slide steers after permission is denied', 8000, deniedX);
    await pause();
    await page.locator('#pauseControls').focus();
    await page.keyboard.press('Enter');
    assert.equal((await state()).screen, 'controls', 'Controls opens by keyboard from a paused run');
    await set('steer', 'press');
    await page.click('#controls .back');
    assert.equal((await state()).paused, true, 'Back returns to the same pause');
    assert.match(await page.textContent('#sub'), /Press left or right/);
    await page.click('#toMenu');

    await open();
    await page.evaluate(() => { window.motionAnswer = 'granted'; });
    await set('steer', 'tilt');
    await until(page, () => /Tilt is unavailable/.test(document.getElementById('motionNote').textContent), 'a grant without a sensor still says to slide');
    assert.equal((await state()).activeSteering, 'slide');
    await menu();

    await page.evaluate(LAB_LOCAL);
    for (const view of ['2d', '3d', 'first']) for (const steer of ['slide', 'press', 'tilt']) {
      await open();
      const oldView = (await state()).view;
      await set('steer', steer);
      assert.equal((await state()).view, oldView, 'steering leaves the view selected');
      await set('view', view);
      await until(page, v => window.lanternState().view === v, `${view} selected`, 20000, view);
      assert.equal((await state()).steering, steer, 'view leaves steering selected');
      assert.equal(await page.getAttribute(`[data-steer="${steer}"]`, 'aria-pressed'), 'true');
      assert.equal(await page.evaluate(() => window.lanternSet().steering), steer, 'steering is an option recorded at run start');
      if (steer === 'tilt') await lean(0);
      await menu();
      await page.click('#play');
      await page.evaluate(() => {
        const s = window.lanternSim();
        s.next = Infinity; s.rocks = []; s.embers = []; s.safe = 60;
      });
      const { activeSteering, x: x0 } = await state();
      assert.equal(activeSteering, steer);
      const right = steer === 'press' ? await page.evaluate(() => innerWidth * 0.78) : null;
      if (steer === 'slide') await finger(page, '#c', [['pointerdown', 100, 400], ['pointermove', 155, 400], ['pointerup', 155, 400]]);
      if (steer === 'press') await finger(page, '#c', [['pointerdown', right, 400]]);
      if (steer === 'tilt') await lean(25);
      await until(page, x => window.lanternState().x > x + 0.03, `${view}/${steer} moves the boat right`, 12000, x0);
      if (steer === 'press') await finger(page, '#c', [['pointerup', right, 400]]);
      if (steer === 'tilt') {
        await lean(0);
        await until(page, () => window.lanternState().slide === 0, 'a level phone stops turning');
        const x1 = (await state()).x;
        await lean(-25);
        await until(page, x => window.lanternState().x < x - 0.03, 'tilt steers left too', 12000, x1);
        await lean(null);
      }
      await pause();
      await page.click('#toMenu');
    }
    const quit = () => labRuns(page, 'lantern').filter(r => r.data.outcome === 'quit');
    for (let i = 0; i < 80 && quit().length < 9; i++) await sleep(100);
    assert.deepEqual(quit().map(r => `${r.data.start.view}/${r.data.start.steering}`).sort(),
      ['2d', '3d', 'first'].flatMap(view => ['press', 'slide', 'tilt'].map(steer => `${view}/${steer}`)).sort(),
      'the run records contain each chosen pair');
    await until(page, () => window.lanternState().activeSteering === 'slide', 'missing motion readings fall back to slide');
    await page.reload();
    await until(page, () => window.lanternState?.().view === 'first', 'view is saved', 20000);
    assert.equal((await state()).steering, 'tilt', 'the migration does not re-run and the explicit choice is saved');
    // A new player has nothing to migrate: no marker at boot, and First person chosen afterwards keeps slide after a reload.
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('lantern-')) localStorage.removeItem(k); });
    await page.reload(); await until(page, () => window.lanternState, 'a new player boots');
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern-steer-independent')), null, 'a new player gets no migration marker at boot');
    // Round fifteen: a new player starts in How to play; Escape leaves it for the menu.
    await until(page, () => window.lanternState().screen === 'tutor', 'How to play for a new player'); await page.keyboard.press('Escape');
    await open(); await set('view', 'first'); await until(page, () => window.lanternState().view === 'first', 'a new player picks first person', 20000);
    await page.reload(); await until(page, () => window.lanternState?.().view === 'first', 'first person is kept', 20000);
    assert.equal((await state()).steering, 'slide', 'First person chosen by a new player keeps slide');
  },
  async 'lantern cards fit sideways'(page) {
    // Settings, Controls and the end cards fit a phone held either way, in both languages: nothing scrolls the page, nothing is clipped,
    // and every button is on the screen and at least 44 px tall. A card too tall for the screen must scroll, with Menu reachable.
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-bank': '120', 'lantern-best-3': '40', 'lantern-music': '0', 'notes.k': 'check', 'lantern-intro': '["endless"]' }; // endless played before: it stays open at night 3 (owner calls, 2026-12-01)
    const open = async (lang, entries = returning) => {
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    };
    const fit = (sel, scrollOk = false) => page.evaluate(([sel, scrollOk]) => {
      const box = document.querySelector(sel), problems = [], doc = document.scrollingElement;
      if (doc.scrollHeight > doc.clientHeight) problems.push(`the page scrolls (${doc.scrollHeight} > ${doc.clientHeight})`);
      const tall = box.scrollHeight > box.clientHeight + 1, scrolls = tall && ['auto', 'scroll'].includes(getComputedStyle(box).overflowY);
      if (tall && !(scrollOk && scrolls)) problems.push(`${sel} ${scrolls ? 'scrolls' : 'clips'} (${box.scrollHeight} > ${box.clientHeight})`);
      if (scrolls) box.scrollTop = box.scrollHeight;
      // A card that scrolls: buttons wholly or partly scrolled out of it are reached by scrolling (round fifteen: Settings at 844x390).
      const view = box.getBoundingClientRect();
      for (const el of [...box.querySelectorAll('button')].filter(el => el.getClientRects().length).filter(el => !scrolls || (el.getBoundingClientRect().top >= view.top - 0.5 && el.getBoundingClientRect().bottom <= view.bottom + 0.5))) {
        const r = el.getBoundingClientRect(), name = el.id || el.textContent.trim().slice(0, 16);
        if (r.height < 44) problems.push(`${name} is ${Math.round(r.height)} px tall`);
        if (r.top < 0 || r.bottom > innerHeight + 0.5 || r.left < 0 || r.right > innerWidth + 0.5) problems.push(`${name} is off the screen`);
        else if (!el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) problems.push(`${name} is covered`);
      }
      box.scrollTop = 0;
      return problems;
    }, [sel, scrollOk]);
    for (const size of [{ width: 844, height: 390 }, { width: 360, height: 640 }]) {
      await page.setViewportSize(size);
      for (const lang of ['en', 'tr']) {
        const label = `${size.width}x${size.height} ${lang}`;
        await open(lang);
        await page.click('#toSettings');
        assert.match(await page.textContent('#controlsNow'), lang === 'tr' ? /^2B · / : /^2D · /, `${label}: Controls names the view and steering in use (2B in Turkish since round five)`);
        assert.deepEqual(await fit('#settings > div', true), [], `${label} Settings`);
        await page.click('#toView');
        assert.deepEqual(await fit('#controls > div'), [], `${label} Controls`);
        await page.click('[data-steer="tilt"]');
        await until(page, () => !document.getElementById('motionNote').hidden, 'the motion note');
        assert.deepEqual(await fit('#controls > div'), [], `${label} Controls with the motion note`);
        await page.click('[data-steer="slide"]');
        // A lost story night, then the endless river with the leaderboard question.
        await open(lang);
        await page.click('#play'); await until(page, () => window.lanternState().playing, 'a story run');
        await page.evaluate(() => { Object.assign(window.lanternSim(), { y: 20, t: 12, taken: 7, embersMissed: 2, grazes: 3, hearts: 2, safe: 5, light: 0.00001, warm: 0, next: Infinity, rocks: [] }); });
        await until(page, () => window.lanternState().screen === 'card', 'the lost card');
        assert.deepEqual(await fit('#card > div'), [], `${label} lost card`);
        await page.click('#toMenu');
        await page.click('#endless'); await until(page, () => window.lanternState().playing, 'an endless run');
        await page.evaluate(() => { Object.assign(window.lanternSim(), { t: 40, taken: 9, embersMissed: 2, grazes: 2, extra: 80, safe: 5, light: 0.00001, warm: 0 }); });
        await until(page, () => window.lanternState().screen === 'card', 'the endless card');
        assert.ok(await page.isVisible('#ask'), `${label}: the leaderboard question`);
        assert.deepEqual(await fit('#card > div', true), [], `${label} endless card with the question`);
        // Today's river: its start card, then its result card with the question in the daily's words.
        await page.click('#toMenu'); await page.click('#daily'); await until(page, () => window.lanternState().screen === 'dayStart', 'the daily start card');
        assert.deepEqual(await fit('#dayStart > div'), [], `${label} daily start card`);
        await page.click('#dayStartGo'); await until(page, () => window.lanternState().playing, 'a daily run');
        await page.evaluate(() => { Object.assign(window.lanternSim(), { t: 40, taken: 9, embersMissed: 2, grazes: 2, extra: 80, safe: 5, light: 0.00001, warm: 0 }); });
        await until(page, () => window.lanternState().screen === 'card', 'the daily card');
        assert.ok(await page.isVisible('#ask'), `${label}: the daily's leaderboard question`);
        assert.deepEqual(await fit('#card > div', size.width > size.height), [], `${label} daily card with the question`);
      }
    }
    // The pause card (blind player, 2026-12-01, 844x390 Turkish: Controls was cut off and the language button sat on the title):
    // every button and the record switch on the screen, and the language button clear of the title, on its side and upright.
    for (const size of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      for (const lang of ['en', 'tr']) {
        const label = `${size.width}x${size.height} ${lang} pause card`;
        await open(lang);
        await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run to pause');
        await page.evaluate(() => { window.lanternSim().safe = 600; }); await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused');
        assert.deepEqual(await fit('#card > div'), [], label);
        const clear = await page.evaluate(() => {
          const a = document.getElementById('pauseLanguage').getBoundingClientRect(), words = document.createRange(), sw = document.querySelector('#recordCard .lab-toggle input');
          words.selectNodeContents(document.getElementById('title')); const r = sw?.getBoundingClientRect();
          const t = words.getBoundingClientRect(), upright = innerHeight > innerWidth; // upright, the button has a row of its own above the title (third blind pair, 2026-12-01)
          return { overlap: [...words.getClientRects()].some(b => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom), above: !upright || (a.bottom <= t.top - 12 && a.top >= 0), controls: !document.getElementById('pauseControls').hidden, switchOn: Boolean(r && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth) };
        });
        assert.deepEqual(clear, { overlap: false, above: true, controls: true, switchOn: true }, label);
      }
    }
  },
  async 'lantern round five'(page) {
    // The fourth pair of blind first players (2026-12-01): EN at 390x844 upright, TR at 844x390 on its side. Each fix has a line here.
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '120', 'lantern-steer-independent': '1', 'lantern:set:river': 'classic', 'lantern-music': '0', 'notes.k': 'check' };
    const open = async (lang, entries = returning) => {
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    };
    const play = async () => { await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run'); };
    const ROCK = { kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false };
    const upright = { width: 390, height: 844 }, sideways = { width: 844, height: 390 };
    const meet = (a, b, gap = 0) => a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap;
    // 1. A won night has its own headline, a line and a sunrise on the card; a lost one keeps its result headline. The card still fits.
    for (const [size, lang, title, line] of [[upright, 'en', 'Dawn! Night 3 cleared', 'You carried the light all the way to morning.'], [sideways, 'tr', 'Şafağa ulaştın! 3. gece tamam', 'Işığı sabaha kadar taşıdın.'], [{ width: 667, height: 375 }, 'tr', 'Şafağa ulaştın! 3. gece tamam', 'Işığı sabaha kadar taşıdın.'], [{ width: 360, height: 640 }, 'en', 'Dawn! Night 3 cleared', 'You carried the light all the way to morning.']]) {
      await page.setViewportSize(size); await open(lang); await play();
      // pt1.3: the card's height hung on whether an ember had passed before the jump (2026-12-10: 662 or 614 px at 360x640), so the check
      // failed some nights only. A dawn always shows its time on the river; one ember passed and none caught is the tallest common card.
      await page.evaluate(() => { const s = window.lanternSim(); s.y = 77.9; s.safe = 99; s.t = Math.max(s.t, 95); s.embersMissed = Math.max(s.embersMissed, 1); }); await until(page, () => window.lanternState().screen === 'card', 'the dawn card', 12000);
      const won = await page.evaluate(() => {
        const card = document.getElementById('card'), box = card.firstElementChild, doc = document.scrollingElement, sun = getComputedStyle(document.getElementById('title'), '::before');
        const buttons = [...box.querySelectorAll('button')].filter(el => el.getClientRects().length).map(el => { const r = el.getBoundingClientRect(); return r.height >= 44 && r.top >= 0 && r.bottom <= innerHeight + 0.5 && r.left >= 0 && r.right <= innerWidth + 0.5; });
        return { title: document.getElementById('title').textContent, line: document.getElementById('line').textContent, won: card.classList.contains('won'), sun: sun.content !== 'none' && parseFloat(sun.height) > 0, scrolls: doc.scrollHeight > doc.clientHeight || box.scrollHeight > box.clientHeight + 1, buttons: buttons.every(Boolean) };
      });
      assert.deepEqual(won, { title, line, won: true, sun: true, scrolls: false, buttons: true }, `${size.width}x${size.height} ${lang}: the dawn card`);
    }
    await page.setViewportSize(upright); await open('en'); await play();
    await page.evaluate(ROCK => { const s = window.lanternSim(); Object.assign(s, { y: 30, hearts: 1, safe: 0, embers: [], next: Infinity }); s.rocks = [{ ...ROCK, x: s.x, x0: s.x, y: s.y + 0.02, y0: s.y + 0.02, rad: 0.03 }]; }, ROCK);
    await until(page, () => window.lanternState().screen === 'card', 'the lost card', 12000);
    const lost = await page.evaluate(() => [document.getElementById('title').textContent, document.getElementById('card').classList.contains('won')]);
    assert.ok(/^Dawn \d+%$/.test(lost[0]) && !lost[1], `a lost night keeps its headline and no sunrise (${lost})`);
    // 2. The "−1 ♥" pill covers no HUD words: hearts, Dawn %, its bar, the flame bar, the ember count. Narrow and wide, three hearts and two.
    for (const [size, lang, hearts] of [[upright, 'en', 4], [upright, 'en', 3], [{ width: 360, height: 740 }, 'tr', 4], [{ width: 320, height: 640 }, 'tr', 4], [sideways, 'tr', 4], [sideways, 'en', 3]]) {
      await page.setViewportSize(size); await open(lang); await play();
      await page.evaluate(hearts => { Object.assign(window.lanternSim(), { y: 77, hearts, safe: 600, embers: [], rocks: [], next: Infinity }); }, hearts); await sleep(200); // the HUD shows the hearts first, as in play
      await page.evaluate(ROCK => { const s = window.lanternSim(); s.safe = 0; s.rocks = [{ ...ROCK, x: s.x, x0: s.x, y: s.y + 0.02, y0: s.y + 0.02, rad: 0.03 }]; }, ROCK);
      await until(page, () => document.getElementById('heartLoss').classList.contains('on'), 'the heart-loss pill');
      const hit = await page.evaluate(() => {
        const pill = document.getElementById('heartLoss').getBoundingClientRect(), words = [];
        for (const id of ['hearts', 'big', 'count']) { const r = document.createRange(); r.selectNodeContents(document.getElementById(id)); words.push(...[...r.getClientRects()].map(b => [id, b])); }
        for (const id of ['fuel', 'fuelIcon', 'dawnBar', 'pause']) words.push([id, document.getElementById(id).getBoundingClientRect()]);
        return { inside: pill.left >= 0 && pill.top >= 0 && pill.right <= innerWidth && pill.bottom <= innerHeight, over: words.filter(([, b]) => b.width && pill.left < b.right && pill.right > b.left && pill.top < b.bottom && pill.bottom > b.top).map(([id]) => id), big: document.getElementById('big').textContent };
      });
      assert.deepEqual({ inside: hit.inside, over: hit.over }, { inside: true, over: [] }, `${size.width}x${size.height} ${lang}, ${hearts - 1} hearts left, "${hit.big}": the pill covers no HUD words`);
    }
    // 3. The steering demo is beside or under the boat, never on it, and says steering is relative.
    for (const [size, lang, words] of [[upright, 'en', 'Slide anywhere: the boat moves the way your finger slides'], [sideways, 'tr', 'Herhangi bir yerde kaydır: tekne parmağının yönünde kayar']]) {
      await page.setViewportSize(size); await open(lang, { 'lantern-tutorial': '1', 'lantern-music': '0', 'notes.k': 'check' });
      await page.tap('#play'); await until(page, () => window.lanternState().playing, 'a run'); // a finger's tap: since round six a mouse gets its own words
      await page.evaluate(() => { const s = window.lanternSim(); s.safe = 600; s.rocks = []; s.next = Infinity; });
      await until(page, () => document.querySelector('.kit-hint.on'), 'the steering demo', 9000); await sleep(300);
      const demo = await page.evaluate(() => {
        const s = window.lanternSim(), [x, y] = window.lanternAt(s.x, s.y), u = window.lanternState().unit, boat = { left: x - 0.06 * u, right: x + 0.06 * u, top: y - 0.11 * u, bottom: y + 0.08 * u };
        const parts = [...document.querySelectorAll('.kit-hint.on .track, .kit-hint.on .hand, .kit-hint.on .knob')].map(el => el.getBoundingClientRect()), w = document.getElementById('steerWords'), wb = w.getBoundingClientRect();
        return { onBoat: parts.some(b => b.left < boat.right && b.right > boat.left && b.top < boat.bottom && b.bottom > boat.top), words: w.hidden ? '' : w.textContent, wordsOnBoat: wb.left < boat.right && wb.right > boat.left && wb.top < boat.bottom && wb.bottom > boat.top, wordsInside: wb.left >= 0 && wb.right <= innerWidth && wb.top >= 0 && wb.bottom <= innerHeight };
      });
      assert.deepEqual(demo, { onBoat: false, words, wordsOnBoat: false, wordsInside: true }, `${size.width}x${size.height} ${lang}: the steering demo and its words`);
    }
    // 5. The size power names its way, and its first pickup of a visit says so.
    await page.setViewportSize(upright); await open('en'); await play();
    await page.evaluate(() => { Object.assign(window.lanternSim(), { safe: 600, rocks: [], next: Infinity, size: 6, big: false }); });
    await until(page, () => document.querySelector('#powers [data-power="size"]'), 'the size timer');
    assert.deepEqual(await page.evaluate(() => [document.getElementById('powers').textContent, document.getElementById('fedNote').textContent, document.getElementById('fedNote').classList.contains('on')]), ['Smaller boat', 'Your boat is smaller until its bar runs out.', true], 'the size power says smaller');
    // 7. A second rock soon after the first says it was another rock; the sim never takes two hearts for one (tutorial.test.mjs).
    await open('en'); await play();
    const strike = () => page.evaluate(ROCK => { const s = window.lanternSim(); Object.assign(s, { safe: 0, embers: [], next: Infinity }); s.rocks = [{ ...ROCK, x: s.x, x0: s.x, y: s.y + 0.02, y0: s.y + 0.02, rad: 0.03 }]; }, ROCK);
    await page.evaluate(() => { window.lanternSim().hearts = 4; }); await strike();
    await until(page, () => window.lanternState().hearts === 3, 'the first blow');
    await until(page, () => window.lanternSim().safe <= 0, 'the grace time ends', 4000); await strike();
    await until(page, () => window.lanternState().hearts === 2, 'the second blow');
    assert.equal(await page.textContent('#say'), 'Another rock. Each rock costs a heart. 2 hearts left.', 'the second rock is named as another rock (round eleven: and the hearts left, read out only)');
    // 4. Practice step one: a bar under the line fills with each slide, short ones too, and short slides finish the step.
    await open('en', { 'lantern-music': '0', 'notes.k': 'check', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '5' });
    // A mouse steers by where it is, so park it at the slide's start before practice begins.
    const box = await page.locator('#c').boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height * 0.6;
    await page.mouse.move(cx, cy);
    await page.evaluate(() => document.getElementById('toTutor').click()); await until(page, () => window.lanternState().tutor === 0 && window.lanternState().playing, 'practice');
    await page.evaluate(() => { window.lanternSim().safe = 600; });
    const meter = () => page.evaluate(() => { const m = document.getElementById('tutMeter'), tip = document.getElementById('tip').getBoundingClientRect(), b = m.getBoundingClientRect(); return { shown: !m.hidden && b.width > 0, under: b.top >= tip.bottom, done: window.lanternState().steerProgress, at: window.lanternState().tutor }; });
    await until(page, () => !document.getElementById('tutMeter').hidden, 'the step one bar');
    const before = await meter();
    assert.deepEqual({ ...before, done: before.done === 0 }, { shown: true, under: true, done: true, at: 0 }, 'step one shows an empty bar under its line');
    let seen = 0;
    for (let i = 0; i < 12 && (await meter()).at === 0; i++) {
      await page.mouse.move(cx, cy); await page.mouse.down();
      for (let k = 1; k <= 4; k++) { await page.mouse.move(cx + (i % 2 ? -1 : 1) * k * 5, cy); const mid = await meter(); if (mid.at === 0 && mid.done > seen) seen = mid.done; }
      await sleep(250); await page.mouse.up(); await sleep(150);
      const now = await meter(); if (now.at === 0 && now.done > seen) seen = now.done;
    }
    const after = await meter();
    assert.ok(seen > 0 && after.at >= 1 && !after.shown, `short slides of 20 px fill the bar (${seen.toFixed(2)}) and finish step one (at ${after.at})`);
    // 10. A skipped practice does not say "You know the river".
    await page.evaluate(() => { const s = window.lanternSim(); s.t += 21; }); await until(page, () => !document.getElementById('tutSkip').hidden, 'Skip', 6000);
    await page.click('#tutSkip'); await until(page, () => window.lanternState().screen === 'card', 'the practice card');
    assert.deepEqual(await page.evaluate(() => [document.getElementById('title').textContent, document.getElementById('line').textContent]), ['Practice skipped', 'Carry the light to dawn. How to play has the practice any time.'], 'the skipped practice card');
    // 11. On its side, the first visit's notice is one low strip with the whole notice and the switch side by side, clear of Play and the links.
    for (const [size, lang] of [[sideways, 'tr'], [sideways, 'en'], [{ width: 667, height: 375 }, 'tr']]) {
      // A newcomer past How to play (round fifteen).
      await page.setViewportSize(size); await open(lang, { 'lantern-howto-seen': '1' });
      const strip = await page.evaluate(() => {
        const rec = document.getElementById('recordMenu').getBoundingClientRect(), notice = document.querySelector('#recordMenu .lab-notice [data-i18n="notice"]'), sw = document.querySelector('#recordMenu .lab-toggle').getBoundingClientRect();
        const clear = ['play', 'moreOptions'].map(id => document.getElementById(id)).filter(el => el && el.getClientRects().length).every(el => { const b = el.getBoundingClientRect(); return b.bottom <= rec.top || b.top >= rec.bottom; });
        // Round six: the strip covered the boat at 667x375, so the notice and the switch now sit in the margins beside the river. "low" was
        // the strip's height (at most 24% of the screen); it is now each panel's top (in the bottom 30%), and riverClear is new.
        const panels = [...document.querySelectorAll('#recordMenu > *')].map(el => el.getBoundingClientRect()), s = window.lanternSim(), c = window.lanternCentre();
        const riverL = window.lanternAt(c - 0.27, s.y)[0], riverR = window.lanternAt(c + 0.27, s.y)[0];
        // Round fifteen: everyone sees the whole menu, its modes on the right, so the notice and its switch are one panel under Play, on the left;
        // "low" is now that panel (the notice above its switch) resting on the bottom edge below Play (the Turkish notice is taller than 30% of
        // a 375 px screen).
        return { low: rec.bottom >= innerHeight - 16 && rec.top >= document.getElementById('play').getBoundingClientRect().bottom, riverClear: panels.every(b => b.right <= riverL || b.left >= riverR), full: Boolean(notice && notice.getClientRects().length && /180/.test(notice.textContent)), left: rec.right <= innerWidth / 2 && sw.top >= rec.top && sw.bottom <= rec.bottom + 0.5, switch44: sw.height >= 44, clear, on: document.querySelector('#recordMenu .lab-toggle input').checked };
      });
      assert.deepEqual(strip, { low: true, riverClear: true, full: true, left: true, switch44: true, clear: true, on: true }, `${size.width}x${size.height} ${lang}: the first visit's notice strip`);
    }
    await page.setViewportSize(upright);
  },
  async 'lantern full hearts'(page) {
    // A heart picked up with three in the boat: on a night it feeds the flame like an ember and banks none; on the endless river it only says so.
    await page.goto(`${base}/lantern/?lang=en`); await page.waitForLoadState('networkidle');
    await page.evaluate(() => { localStorage.clear(); for (const [k, v] of Object.entries({ 'lantern-night': '20', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '120', 'lantern-music': '0', 'notes.k': 'check', 'hf-lab-send-localhost': '1' })) localStorage.setItem(k, v); });
    const heart = async (start, hearts) => {
      await page.goto(`${base}/lantern/?lang=en`); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu'); await page.waitForLoadState('networkidle');
      await page.evaluate(sel => document.querySelector(sel).click(), start); await until(page, () => window.lanternState().playing && window.lanternSim().y > 0.3, 'a run', 12000).catch(async e => { throw new Error(`${start}: ${e.message} ${await page.evaluate(() => JSON.stringify([window.lanternState().screen, window.lanternState().playing, window.lanternSim().y]))}`); });
      await page.evaluate(h => { const s = window.lanternSim(); s.hearts = h; s.light = 0.4; s.warm = 0; s.rocks.length = 0; s.embers = [{ x: s.x, y: s.y, kind: 'heart', got: false }]; }, hearts);
      await until(page, () => /hearts are full|one more life/.test(document.querySelector('#say').textContent), 'the line about the heart');
      return page.evaluate(() => { const s = window.lanternSim(); return { hearts: s.hearts, fed: s.light > 0.6, taken: s.taken, say: document.querySelector('#say').textContent }; });
    };
    assert.deepEqual(await heart('#play', 3), { hearts: 3, fed: true, taken: 0, say: 'Your hearts are full: it feeds the flame' });
    assert.deepEqual(await heart('#play', 1), { hearts: 2, fed: false, taken: 0, say: 'A heart: one more life' });
    assert.deepEqual(await heart('#endless', 3), { hearts: 3, fed: false, taken: 0, say: 'Your hearts are full' });
    // Unanswered, the board question comes on three endless result cards, then stays away. The page still asks for nothing on a first run.
    const asked = [];
    for (let i = 0; i < 4; i++) {
      await page.evaluate(() => { const s = window.lanternSim(); s.extra = 30; s.light = 0.0001; s.warm = 0; });
      await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'an endless run ends', 15000);
      asked.push(await page.isVisible('#ask'));
      if (i < 3) { await page.click('#toMenu'); await page.click('#endless'); await until(page, () => window.lanternState().playing && window.lanternSim().y > 0.3, 'another run', 12000); }
    }
    assert.deepEqual(asked, [true, true, true, false], 'three questions at most');
  },
  // The flame-light experiment (2026-12-01, lantern NOTES "Experiment: the flame is your light"), only by link: ?light=flame makes the
  // lit route end where the flame's light ends, &pulse=1 adds a button that spends flame to light far ahead. Without the link nothing changes.
  async 'lantern revisit'(page) {
    // Before the stranger playtest (2026-12-08): one calm line on the result card says when today's river changes, in the player's
    // own clock (midnight UTC); the page has a web app manifest whose start_url is tagged src=home; where the browser offers an install
    // (beforeinstallprompt), a quiet offer shows once per device on a result card after a dawn or a second run (kit/homescreen.js).
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '120', 'lantern-music': '0', 'notes.k': 'check', 'hf-lab-send-localhost': '1' };
    const seed = async (p, q = '', entries = returning) => {
      const url = `${base}/lantern/${q}`;
      await p.goto(url); await p.waitForLoadState('networkidle'); await p.evaluate(e => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(e)) localStorage.setItem(k, v); }, entries);
      await p.goto(url); await until(p, () => window.lanternState?.().screen === 'menu', 'the menu'); await p.waitForLoadState('networkidle');
    };
    const runAndLose = async p => {
      await p.click('#play'); await until(p, () => window.lanternState().playing, 'a run'); await until(p, () => window.lanternState().progress > 0.012, 'some way down the river', 12000); // a run that went nowhere offers no dare
      await p.evaluate(() => { const s = window.lanternSim(); s.taken = 3; s.light = 0.0001; s.warm = 0; });
      await until(p, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the result card', 15000);
    };
    const inView = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return s === '#dareSend' ? 'not offered' : false; const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }, sel);
    // 1. The manifest: scoped to /lantern/, standalone, start_url tagged src=home, icons that load; the page links it and its own icon.
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, '?lang=en');
    const head = await page.evaluate(() => ({ manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href'), touch: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'), capable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content, title: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content }));
    assert.deepEqual(head, { manifest: '/lantern/manifest.webmanifest', touch: '/lantern/apple-touch-icon.png', capable: 'yes', title: 'Lantern' });
    const man = await page.evaluate(async () => (await fetch('/lantern/manifest.webmanifest')).json());
    assert.equal(man.start_url, '/lantern/?src=home'); assert.equal(man.scope, '/lantern/'); assert.equal(man.display, 'standalone'); assert.equal(man.name, 'Lantern');
    assert.ok(man.icons.some(i => i.sizes === '192x192') && man.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'), 'a 192 and a maskable 512 icon');
    for (const src of [...new Set([...man.icons.map(i => i.src), head.touch])]) assert.equal(await page.evaluate(async u => (await fetch(u)).status, src), 200, `${src} loads`);
    // 2. The line on the result card, under the run's words; Play again, Dare and "More games" stay where they were. Nothing on the menu.
    assert.equal(await page.isVisible('#nextRiver'), false, 'no line on the menu');
    await runAndLose(page);
    assert.match(await page.textContent('#nextRiver'), /^Today's river changes (tomorrow|later today,) at .+\.$/);
    for (const sel of ['#go', '#dareSend', '#resultActions > .kit-home']) assert.ok(await inView(page, sel), `${sel} on screen at 390x844`);
    assert.equal(await inView(page, '#dareSend'), true, 'this card offers a dare');
    assert.equal(await page.locator('.kit-homescreen').count(), 0, 'no install offer without the browser\'s event');
    await page.click('#go'); await until(page, () => window.lanternState().playing, 'the next run'); assert.equal(await page.isVisible('#nextRiver'), false, 'no line in play');
    await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused'); assert.equal(await page.isVisible('#nextRiver'), false, 'no line on the pause card');
    // The moment it names, in two time zones and both languages. At a fixed noon UTC it is 6 AM in Chicago, so the change (6 PM there)
    // is later today; in Istanbul it is 3 PM, so the change (3 AM there) is tomorrow.
    for (const [tz, lang, want] of [['America/Chicago', 'en', "Today's river changes later today, at 6:00 PM."], ['Europe/Istanbul', 'en', "Today's river changes tomorrow at 3:00 AM."], ['Europe/Istanbul', 'tr', 'Günün nehri yarın, saat 03:00 itibarıyla değişir.'], ['America/Chicago', 'tr', 'Günün nehri bugün, saat 18:00 itibarıyla değişir.']]) {
      const ctx = await page.context().browser().newContext({ viewport: { width: 320, height: 568 }, timezoneId: tz, locale: 'en-US' });
      try {
        await ctx.route('https://human.adamwhite.work/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
        await ctx.route('**/lab-api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[]}' }));
        const p = await ctx.newPage(); await p.clock.setFixedTime(Date.parse('2026-12-10T12:00:00Z'));
        await seed(p, `?lang=${lang}`); await runAndLose(p);
        assert.equal(await p.textContent('#nextRiver'), want, `${tz} ${lang}`);
        for (const sel of ['#go', '#dareSend']) assert.ok(await inView(p, sel), `${sel} on screen at 320x568 (${lang})`);
        if (tz === 'Europe/Istanbul' && lang === 'tr') await shot(p, 'revisit-line-tr-320');
      } finally { await ctx.close(); }
    }
    // 3. The install offer (kit/homescreen.js), with the browser's event made here: not on the first card, then once on the second
    // run's card; Add asks the browser; recorded as 'home' events; never again, also after a reload.
    labSent(page).length = 0;
    await seed(page, '?lang=en', { ...returning, 'kit:home:agent': '1' });
    const offerEvent = () => page.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.__prompted = (window.__prompted ?? 0) + 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); return e.defaultPrevented; });
    assert.equal(await offerEvent(), true, 'the browser\'s own banner is held back');
    assert.equal(await page.locator('.kit-homescreen').count(), 0, 'never on the first screen');
    await runAndLose(page); assert.equal(await page.locator('.kit-homescreen').count(), 0, 'not after one lost run');
    await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'menu');
    await runAndLose(page); await until(page, () => document.querySelector('.kit-homescreen'), 'the offer on the second run\'s card');
    assert.equal(await page.textContent('.kit-homescreen span'), 'Keep Lantern on your home screen.');
    for (const sel of ['#go', '#dareSend']) assert.ok(await inView(page, sel), `${sel} still on screen with the offer`);
    assert.ok(await page.$$eval('.kit-homescreen button', bs => bs.every(b => b.getBoundingClientRect().height >= 44)), 'finger-sized buttons');
    await shot(page, 'revisit-offer-en-390');
    await page.click('.kit-homescreen-add'); await until(page, () => window.__prompted === 1 && !document.querySelector('.kit-homescreen'), 'Add asks the browser and the line goes');
    const homes = () => labSent(page).filter(r => r.game === 'lantern' && r.kind === 'run').flatMap(r => r.data.events ?? []).filter(e => e.type === 'home').map(e => e.data.a);
    for (let i = 0; i < 40 && homes().length < 2; i++) await sleep(100);
    assert.deepEqual(homes(), ['shown', 'accepted']);
    assert.ok(await page.evaluate(() => localStorage.getItem('kit:home:done:lantern') !== null));
    await offerEvent(); await page.click('#toMenu'); await runAndLose(page); await sleep(300);
    assert.equal(await page.locator('.kit-homescreen').count(), 0, 'once per device');
    await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'reload'); await offerEvent();
    await runAndLose(page); await page.click('#toMenu'); await runAndLose(page); await sleep(300);
    assert.equal(await page.locator('.kit-homescreen').count(), 0, 'not after a reload either');
    // 4. Recording: a start from the home screen (?src=home) is recorded as src=home and never kept as the browser's channel; an ordinary
    // start carries no tag.
    labSent(page).length = 0;
    await seed(page, '?src=home&lang=en'); await runAndLose(page);
    for (let i = 0; i < 40 && !labRuns(page, 'lantern').length; i++) await sleep(100);
    assert.equal(labRuns(page, 'lantern')[0]?.data.env.src, 'home', 'a home-screen start says so in its record');
    assert.equal(await page.evaluate(() => localStorage.getItem('kit:src')), null, 'home is not a channel');
    labSent(page).length = 0;
    await seed(page, '?lang=en'); await runAndLose(page);
    for (let i = 0; i < 40 && !labRuns(page, 'lantern').length; i++) await sleep(100);
    const plain = labRuns(page, 'lantern')[0]; assert.ok(plain, 'an ordinary start is recorded'); assert.equal(plain.data.env.src, undefined);
  },
  async 'lantern site mark'(page) {
    // The site's mark under "More games" on the result card (owner's pick, 2026-12-08): the name in both languages, not on the pause card,
    // and the card's buttons, the river-change line, the dare's name box and the end question stay on screen with it, upright and on its side.
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '120', 'lantern-music': '0', 'notes.k': 'check', 'hf-lab-send-localhost': '1' };
    const fresh = { 'hf-lab-send-localhost': '1', 'kit:ask:agent': '1', 'lantern-howto-seen': '1' };
    const open = async (lang, entries) => {
      await page.goto(`${base}/lantern/?lang=${lang}`); await page.evaluate(e => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(e)) localStorage.setItem(k, v); }, entries);
      await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu');
    };
    const play = async () => { await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run'); await until(page, () => window.lanternState().progress > 0.012, 'some way down the river', 12000); };
    const lose = async () => { await page.evaluate(() => { const s = window.lanternSim(); s.taken = 3; s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the result card', 15000); await sleep(700); };
    const seen = sels => page.evaluate(sels => Object.fromEntries(sels.map(s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return [s, 'absent']; const b = e.getBoundingClientRect(); return [s, b.top >= -0.5 && b.bottom <= innerHeight + 0.5 && b.left >= -0.5 && b.right <= innerWidth + 0.5]; })), sels);
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('#card *')].some(e => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 0.5));
    const all = ['#go', '#nextRiver', '#dareSend', '#resultActions > .kit-home', '#siteMark'];
    for (const [w, h] of [[390, 844], [844, 390], [320, 568], [568, 320]]) for (const lang of ['en', 'tr']) {
      const at = `${w}x${h} ${lang}`, roomy = (w === 390 && h === 844) || (w === 844 && h === 390);
      await page.setViewportSize({ width: w, height: h });
      // A lost run: the same mark in every language sits last, under "More games", lowercase gold italic.
      await open(lang, returning); await play(); await lose();
      const mark = await page.evaluate(() => { const m = document.getElementById('siteMark'), k = document.querySelector('#resultActions > .kit-home'); return { text: m.textContent, last: m === m.parentElement.lastElementChild, below: m.getBoundingClientRect().top >= k.getBoundingClientRect().bottom - 0.5, look: getComputedStyle(m).textTransform + ' ' + getComputedStyle(m).fontStyle }; });
      assert.deepEqual(mark, { text: 'Pocket Picnic Party', last: true, below: true, look: 'lowercase italic' }, `the mark on the card (${at})`);
      assert.equal(await wide(), false, `nothing on the card is wider than the screen (${at})`);
      const lost = await seen(all);
      // Every card keeps Play again, the river line and the dare on screen; where "More games" fits (the roomy sizes), the mark fits too.
      for (const s of ['#go', '#nextRiver', '#dareSend']) assert.notEqual(lost[s], false, `${s} on screen (${at}, ${JSON.stringify(lost)})`);
      if (roomy) assert.deepEqual([lost['#resultActions > .kit-home'], lost['#siteMark']], [true, true], `"More games" and the mark on screen (${at})`);
      if (w === 390 && lang === 'en') await shot(page, 'site-mark-390');
      // The dare's name box open: the box and Send stay on screen.
      if (lost['#dareSend'] === true) {
        await page.click('#dareSend'); await until(page, () => !document.getElementById('dareAsk').hidden, 'the name box');
        const named = await seen(['#dareName', '#dareSend', '#go', '#resultActions > .kit-home']);
        for (const s of ['#dareName', '#dareSend']) assert.equal(named[s], true, `${s} on screen with the name box open (${at}, ${JSON.stringify(named)})`);
        if (roomy) assert.equal(named['#resultActions > .kit-home'], true, `"More games" on screen with the name box open (${at})`);
      }
      // The pause card shares the buttons' box; the mark is not on it.
      await page.click('#go'); await until(page, () => window.lanternState().playing, 'the next run');
      await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused');
      assert.equal(await page.isVisible('#siteMark'), false, `no mark on the pause card (${at})`);
      // A new browser's dawn card asks the end question: it fits on screen with the mark on the card.
      await open(lang, fresh); await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run');
      await page.evaluate(() => { const s = window.lanternSim(); s.safe = 99; s.bonus = 1000; }); await until(page, () => window.lanternState().screen === 'card', 'dawn', 15000);
      await until(page, () => document.querySelector('.kit-ask'), 'the question on the dawn card');
      const asked = await page.evaluate(() => { const f = document.querySelector('.kit-ask form').getBoundingClientRect(); return { fits: f.left >= 0 && f.right <= innerWidth && f.top >= 0 && f.bottom <= innerHeight, mark: !!document.getElementById('siteMark')?.getClientRects().length }; });
      assert.equal(asked.fits, true, `the end question fits with the mark on the card (${at})`);
      if (w === 320 && lang === 'tr') await shot(page, 'site-mark-ask-tr-320');
    }
  },
  async 'lantern tomorrow'(page) {
    // The line after Today's river (kit/tomorrow.js, pt1.2): on the daily result card only, in view on a phone without covering "More games",
    // the buttons or the site mark, which stays last; never on the pause card; gone after a normal run; Turkish keeps ?lang=tr.
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'lantern-music': '0', 'notes.k': 'check', 'lantern-howto-seen': '1', 'lantern-name': 'Ada' };
    const routeBoards = p => p.route('**/lab-api/board/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: route.request().method() === 'POST' ? '{"ok":true,"place":1,"rows":[]}' : '{"rows":[]}' }));
    await routeBoards(page);
    const open = async (p, query, entries = returning) => {
      await p.goto(`${base}/lantern/${query}`); await p.waitForLoadState('networkidle');
      await p.evaluate(entries => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await p.goto(`${base}/lantern/${query}`); await until(p, () => window.lanternState?.().screen, 'the page'); await p.waitForLoadState('networkidle');
    };
    const end = (p, what) => p.evaluate(() => { const s = window.lanternSim(); Object.assign(s, { light: 0.0001, warm: 0, hearts: 0, extra: 30, safe: 0 }); s.y += 1; })
      .then(() => until(p, () => window.lanternState().screen === 'card' && !window.lanternState().playing, what, 20000)).then(() => sleep(700));
    const daily = async (p, lang = 'en', entries = returning) => {
      await open(p, `?daily=1&lang=${lang}`, entries); await until(p, () => window.lanternState().screen === 'dayStart', 'Today\'s river');
      await p.click('#dayStartGo'); await until(p, () => window.lanternState().playing, 'a daily run'); await sleep(300); await end(p, 'the daily run ends');
    };
    // Where the line sits: no overlap with the card's other controls or the mark, the mark last, and no scrollbar the card did not have without it.
    const place = () => page.evaluate(() => {
      const a = document.querySelector('a.kit-tomorrow'), box = e => e.getBoundingClientRect(), scroller = document.querySelector('#card > div'), r = box(a);
      const crosses = b => b.width > 0 && b.height > 0 && b.left < r.right - 0.5 && b.right > r.left + 0.5 && b.top < r.bottom - 0.5 && b.bottom > r.top + 0.5;
      const others = [...document.querySelectorAll('#card button, #card a, #card input, #siteMark')].filter(e => e !== a && e.getClientRects().length && crosses(box(e))).map(e => e.id || e.className || e.tagName);
      const heights = () => ({ content: scroller.scrollHeight, visible: scroller.clientHeight });
      const withLine = heights(); a.style.display = 'none'; const without = heights(); a.style.display = 'flex';
      const scrolls = ({ content, visible }) => content > visible + 1;
      const mark = document.getElementById('siteMark');
      return { withLine, without, others, gained: scrolls(withLine) && !scrolls(without), last: mark?.parentElement?.lastElementChild === mark, afterLine: !!mark && Boolean(a.compareDocumentPosition(mark) & Node.DOCUMENT_POSITION_FOLLOWING), wide: document.documentElement.scrollWidth > innerWidth || scroller.scrollWidth > scroller.clientWidth + 1 };
    });
    const size0 = page.viewportSize();
    for (const size of [size0, { width: 360, height: 640 }, { width: 375, height: 667 }, { width: 390, height: 664 }, { width: 844, height: 390 }]) {
      const at = `${size.width}x${size.height}`;
      await page.setViewportSize(size);
      // 1. Today's river: the line on the result card, with the name question open (a returning player who has not decided) and without it.
      const cases = [['en', returning], ['en', { ...returning, 'lantern-share': '' }]];
      if (size.width === 360) cases.unshift(['tr', returning]);
      for (const [lang, entries] of cases) {
        await daily(page, lang, entries);
        const asked = await page.isVisible('#ask');
        assert.equal(asked, !('lantern-share' in entries), `the name question is ${asked ? 'open' : 'closed'} as the save says (${at})`);
        await assertTomorrow(page, true, lang);
        const { withLine, without, ...layout } = await place();
        const where = `${at} ${lang}, question ${asked ? 'open' : 'closed'}`;
        // A card that already scrolled without the link used to pass. Check the whole portrait card.
        if (size.width <= size.height) assert.ok(withLine.content <= withLine.visible + 1, `daily card overflows (${where}) ${JSON.stringify(withLine)}`);
        assert.deepEqual(layout, { others: [], gained: false, last: true, afterLine: true, wide: false }, `the line's place on the daily card (${where}) ${JSON.stringify({ withLine, without, ...layout })}`);
      }
      // 2. The pause card of the next daily run never shows it (the card keeps #resultActions between runs).
      await page.click('#go'); await until(page, () => ['dayStart', 'play'].includes(window.lanternState().screen), 'Play again');
      if ((await page.evaluate(() => window.lanternState().screen)) === 'dayStart') await page.click('#dayStartGo');
      await until(page, () => window.lanternState().playing, 'the next daily run'); await sleep(300);
      await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused && window.lanternState().screen === 'card', 'paused');
      assert.equal(await page.isVisible('a.kit-tomorrow'), false, `no line on the pause card (${at})`);
      // 3. On the same page load: Menu, a normal night, and its result card has no line; nor its pause card.
      await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      await page.click('#play'); await until(page, () => window.lanternState().playing && !window.lanternState().daily, 'a normal run'); await sleep(300);
      await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused');
      assert.equal(await page.isVisible('a.kit-tomorrow'), false, `no line on a normal run's pause card (${at})`);
      await page.keyboard.press('Escape'); await until(page, () => !window.lanternState().paused, 'resumed', 3000);
      await end(page, 'the normal run ends'); await assertTomorrow(page, false);
    }
    // 4. How to play after Today's river ends on the result card without finish(): no line there either.
    await daily(page, 'en'); await assertTomorrow(page, true);
    await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
    await page.click('#toTutor'); await until(page, () => window.lanternState().tutor >= 0 && window.lanternState().playing, 'the practice');
    await page.evaluate(() => window.lanternTicks([[905, 0]])); await until(page, () => !document.getElementById('tutSkip').hidden, 'Skip');
    await page.evaluate(() => document.getElementById('tutSkip').click()); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the practice card'); await sleep(300);
    await assertTomorrow(page, false);
    await page.setViewportSize(size0);
    // 5. Turkish: the words and ?lang=tr.
    await daily(page, 'tr'); await assertTomorrow(page, true, 'tr');
    // 6. The line opens /today/.
    await daily(page, 'en'); await page.click('a.kit-tomorrow'); await page.waitForURL(u => new URL(u).pathname === '/today/', { timeout: 10000 });
    // With SHOTS set: the daily card at 375x667 and 390x844, at a device scale of 2.
    if (shots) for (const viewport of [{ width: 375, height: 667 }, { width: 390, height: 844 }]) {
      const ctx = await page.context().browser().newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      try { await routeBoards(ctx); const p = await ctx.newPage(); await daily(p); const name = `${page.context().checkName}-daily-${viewport.width}x${viewport.height}`;
        await p.screenshot({ path: join(shots, `${name}.png`) }); await p.evaluate(() => { const c = document.querySelector('#card > div'); c.scrollTop = c.scrollHeight; }); await sleep(200); await p.screenshot({ path: join(shots, `${name}-end.png`) }); }
      finally { await ctx.close(); }
    }
  },
  async 'lantern owner calls'(page) {
    // Owner calls (2026-12-01), NOTES.md "Owner calls (2026-12-01)": item 1 the grace after a lost heart, item 2 stat prices, the quick-death
    // refund and the same stats again, item 4 modes opening one per dawn, item 5 the flame light and its pulse for everyone. Replaces
    // 'lantern flame light', whose opt-in rules (no board, no dare, no pulse without the link) the owner's call turned around.
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '200', 'lantern:set:river': 'classic', 'lantern-music': '0', 'notes.k': 'check', 'hf-lab-send-localhost': '1' };
    const posts = []; await page.route('**/lab-api/board/**', r => { if (r.request().method() === 'POST') posts.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[],"place":0}' }); });
    await page.route('**/lab-api/river', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    const open = async (entries, q = '', lang = 'en') => {
      // Each load finishes its module imports first: WebKit reports an import a navigation cuts off as a page error.
      const url = `${base}/lantern/?lang=${lang}${q}`;
      await page.goto(url); await page.waitForLoadState('networkidle'); await page.evaluate(e => { localStorage.clear(); for (const [k, v] of Object.entries(e)) localStorage.setItem(k, v); }, entries);
      await page.goto(url); await until(page, () => window.lanternState?.().screen, 'the page'); await page.waitForLoadState('networkidle');
    };
    const state = () => page.evaluate(() => window.lanternState());
    const calm = () => page.evaluate(() => { const s = window.lanternSim(); Object.assign(s, { embers: [], powers: [], next: Infinity, rocks: [] }); s.warm = 1; });
    const play = async () => { await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run'); await calm(); };
    const lose = async () => { await page.evaluate(() => { const s = window.lanternSim(); s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the result card', 15000); };
    await page.setViewportSize({ width: 390, height: 844 });
    // 1. Two rocks in a row: a second rock touched 1 s after a lost heart and held against the hull until 3 s takes no heart with the
    // default (2.6 s, and a rock touched in the grace is spent), and takes one with "Short" (the old 1.6 s).
    const twoRocks = () => page.evaluate(async () => {
      const s = window.lanternSim(), frames = done => new Promise(go => { const f = () => (done() ? go() : requestAnimationFrame(f)); f(); });
      const rock = () => ({ kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false, x: s.x, x0: s.x, y: s.y, y0: s.y, rad: 0.05 });
      Object.assign(s, { hearts: 3, shield: 0, safe: 0, rocks: [rock()] }); await frames(() => s.hearts < 3 || s.over);
      const hit = s.t; s.rocks = []; await frames(() => s.t > hit + 1 || s.over);
      const b = rock(); s.rocks = [b]; await frames(() => { b.x = b.x0 = s.x; b.y = b.y0 = s.y; return s.t > hit + 3 || s.over; });
      s.rocks = []; s.safe = 9999; return [s.hearts, s.pass === true];
    });
    await open(returning); await play(); assert.deepEqual(await twoRocks(), [2, true], 'with the default a rock in the grace costs no heart, then or later');
    // Round fifteen (owner: "Remove the settings: River gentle/classic, after a lost heart"): a saved "Short" is kept but no longer read.
    await open({ ...returning, 'lantern:set:hit': 'short' }); await play(); assert.deepEqual(await twoRocks(), [2, true], 'a saved "Short" is ignored: the default grace holds');
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern:set:hit')), 'short', 'and its key is kept');
    // The light's row is in Settings, which has no grace row since round fifteen; the button writes its key.
    await open(returning); await page.click('#toSettings');
    assert.ok(await page.isVisible('#setRows [data-setting="lamp"]') && !(await page.$('[data-setting="hit"]')), 'the light is a setting and the grace is not');
    await page.click('#setRows [data-setting="lamp"] [data-value="band"]');
    assert.deepEqual(await page.evaluate(() => [localStorage.getItem('lantern:set:lamp'), window.lanternSet().lamp]), ['band', 'band'], 'Settings saves the light');
    await page.setViewportSize({ width: 390, height: 844 });
    // Dares, boards and today's river use one rule: the default grace and the flame light, whatever the settings say.
    const off = { ...returning, 'lantern:set:hit': 'short', 'lantern:set:lamp': 'band', 'lantern-intro': '["endless"]', 'lantern-name': 'Ada', 'lantern-share': '1', 'lantern-board-id': '11111111-2222-4333-8444-555555555555' };
    await open(off); await page.click('#endless'); await until(page, () => window.lanternState().playing, 'an endless run');
    assert.deepEqual(await page.evaluate(() => [window.lanternSim().pass, window.lanternState().lit]), [true, true], 'an endless run plays the fixed rule');
    for (let i = 0; i < 40 && !posts.length; i++) await sleep(50);
    assert.ok(posts.some(u => u.includes('/lab-api/board/lantern')), 'and takes a board ticket with the flame light');
    await open(off); await page.click('#daily'); await page.click('#dayStartGo'); await until(page, () => window.lanternState().playing && window.lanternState().daily, "today's run");
    assert.deepEqual(await page.evaluate(() => [window.lanternSim().pass, window.lanternState().lit]), [true, true], "today's river plays the fixed rule");
    // 2. Round eighteen-A replaced item 2: stats are easy knob steps with no price up front, so a quick death refunds nothing and the
    // card offers no "same stats again".
    await open({ ...returning, 'lantern-bank': '200' }); await play(); await lose();
    const quick = await page.evaluate(() => ({ bank: window.lanternState().bank, banked: window.lanternSim().banked, parts: document.getElementById('bankParts').textContent }));
    assert.ok(quick.bank === 200 + quick.banked && !/back for your stats/.test(quick.parts), `a quick death banks the run and nothing more (${JSON.stringify(quick)})`);
    assert.equal(await page.locator('#againRow, #againStats').count(), 0, 'no same-stats row on the card');
    // 4. A new player sees Today's river open and the rest locked with the dawn that opens each; a save with dawns keeps its modes.
    // Round fifteen: Endless, Today's river, Race and Pass the Flame are tiles on the menu, and a locked tile says its dawn inside itself.
    // Tower climb is retired from the UI. Round sixteen: Tide, Spark and Duet are modifiers (the Modifiers tile, all open from the first
    // dawn), so they left this list; a ?mode= link to one of them opens the menu with that modifier on.
    const modes = () => page.evaluate(() => [...document.querySelectorAll('#menuTools .opt')].map(o => { const b = o.querySelector('button'); return [b.id || b.dataset.mode, o.classList.contains('locked') ? (o.querySelector('small.lock') ?? b.querySelector('small')).textContent : 'open']; }));
    await open({ 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-music': '0' });
    assert.deepEqual(Object.fromEntries(await modes()), { daily: 'open', endless: 'Locked. Opens when you reach dawn on night 3.', flame: 'Opens next, when you reach dawn on night 1.', race: 'Locked. Opens when you reach dawn on night 2.' }, 'one mode open, the rest say their dawn (round seventeen: multiplayer first)');
    assert.equal(await page.textContent('#modesNow'), 'Preview: easy steps now, the rest from dawn on night 4', 'the Modifiers tile says Preview and when the rest opens (round eighteen-A)');
    await open({ ...returning, 'lantern-best-endless': '40', 'lantern-mode-duet:save': '{}' });
    assert.deepEqual((await modes()).filter(([, v]) => v === 'open').map(([id]) => id).sort(), ['daily', 'endless', 'flame', 'race'], 'night 3 opens Endless (round seventeen: and Pass the Flame and Race, from dawns 1 and 2)');
    // Links into a mode work for a new player.
    await open({ 'lantern-music': '0' }, '&mode=race'); await until(page, () => window.lanternState().screen === 'mode' && window.lanternMode(), 'the race card');
    assert.equal((await page.evaluate(() => window.lanternMode().id)), 'race', '?mode=race opens for a new player');
    for (const id of ['spark', 'tide']) {
      await open({ 'lantern-music': '0' }, `&mode=${id}`); await until(page, id => localStorage.getItem(`lantern:set:mod_${id}`) === '1' && window.lanternState().screen !== 'mode', `?mode=${id}: the modifier, not the old page`, 8000, id);
      assert.equal(await page.evaluate(id => localStorage.getItem(`lantern:set:mod_${id}`), id), '1', `?mode=${id} turns the ${id} modifier on`);
    }
    await open({ 'lantern-music': '0', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern:set:hit': 'short', 'lantern:set:lamp': 'band' }, '&dare=k2j9x.7.1.Sam'); await until(page, () => !document.getElementById('dareCard').hidden, 'the dare');
    await page.click('#dareGo'); await until(page, () => window.lanternState().playing, 'the dare starts');
    assert.deepEqual(await page.evaluate(() => [window.lanternState().endless, window.lanternSim().pass, window.lanternState().lit]), [true, true, true], "a new player's dare runs on the endless river with the fixed rule");
    // 5. The flame light: on by default, never less warning than main's band at that flame (drawing method of round four: alpha 0.5 is
    // half the ramp in, at 0.65 widths/s), more at full flame; "Steady" is main's light with no pulse button; ?light=flame still works.
    const at = f => page.evaluate(async f => {
      const s = window.lanternSim(), end = performance.now() + 250; await new Promise(done => { const hold = () => { s.light = f; s.warm = 1; if (performance.now() < end) requestAnimationFrame(hold); else done(); }; hold(); });
      const st = window.lanternState(); return { lit: st.lit, ahead: st.litAhead, band: (st.row - st.reach) * innerHeight / st.unit };
    }, f);
    const MAIN = { '390x844': { 1: 1.5, 0.5: 1.5, 0.2: 1.35 }, '844x390': { 1: 1.8, 0.5: 1.8, 0.2: 1.66 } }; // NOTES.md, "Experiment: the flame is your light", main by drawing
    for (const [w, h] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width: w, height: h }); await open(returning); await play(); await page.evaluate(() => { window.lanternSim().safe = 9999; });
      for (const f of [1, 0.5, 0.2]) {
        const r = await at(f), secs = (r.ahead - 0.06) / 0.65;
        assert.ok(r.lit && secs >= MAIN[`${w}x${h}`][f] - 0.02 && (f < 1 || secs > MAIN[`${w}x${h}`][f] + 0.1), `${w}x${h} at ${f * 100}% flame: ${secs.toFixed(2)} s of warning against main's ${MAIN[`${w}x${h}`][f]} s`);
      }
      assert.equal(await page.locator('#pulseBtn').count(), 0, `${w}x${h}: no light button (removed in round fifteen)`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    // Past the light's edge a stone keeps its glinting rim: at 20% flame a rock 1.25 widths ahead shows a bright edge in the dark.
    await open(returning); await play(); await page.evaluate(() => { window.lanternSim().safe = 9999; });
    const rim = await page.evaluate(async () => {
      const s = window.lanternSim(), rock = { kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false, x: 0.5, x0: 0.5, y: 0, y0: 0, rad: 0.05 }; s.rocks = [rock];
      // The rim's glint pulses (period about 2 s), so the brightest of the frames over 2.2 s is read.
      const c = document.getElementById('c'), k = c.width / innerWidth, end = performance.now() + 2200; let edge = 0;
      await new Promise(done => { const hold = () => {
        s.light = 0.2; s.warm = 1; rock.x = rock.x0 = s.x; rock.y = rock.y0 = s.y + 1.25;
        const [x, y, r] = window.lanternAt(rock.x, rock.y, rock.rad), px = c.getContext('2d').getImageData(Math.round((x - r) * k), Math.round((y - r) * k), Math.round(2 * r * k), Math.round(2 * r * k)).data, L = [];
        for (let i = 0; i < px.length; i += 4) L.push(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]); L.sort((a, b) => a - b); edge = Math.max(edge, L[Math.floor(L.length * 0.98)]);
        if (performance.now() < end) requestAnimationFrame(hold); else done();
      }; hold(); });
      s.rocks = []; return { past: window.lanternState().litAhead < 1.25, edge: Math.round(edge) };
    });
    assert.ok(rim.past && rim.edge >= 120, `a rock past the light's edge keeps its rim (${JSON.stringify(rim)})`);
    // The lab record keeps the light setting; pulse stays in the start record as 0 since round fifteen, and the summary has no pulses.
    const sentFrom = labSent(page).length; await lose();
    for (let i = 0; i < 60 && !labSent(page).slice(sentFrom).some(r => r.game === 'lantern' && r.kind === 'run'); i++) await sleep(100);
    const lit = labSent(page).slice(sentFrom).find(r => r.game === 'lantern' && r.kind === 'run');
    assert.ok(lit && lit.data.start.light === 'flame' && lit.data.start.pulse === 0 && lit.data.start.lamp === 'flame' && lit.data.start.grace === 'pass' && lit.data.summary.pulses === undefined, `the record: ${JSON.stringify(lit?.data.start)} ${JSON.stringify(lit?.data.summary)}`);
    await open({ ...returning, 'lantern:set:lamp': 'band', 'lantern:set:hit': 'short' }); await play();
    const steady = [await at(1), await at(0.2)];
    assert.ok(steady.every(r => !r.lit && Math.abs(r.ahead - r.band) < 1e-6), '"Steady" is the band at any flame');
    const plainFrom = labSent(page).length; await lose();
    for (let i = 0; i < 60 && !labSent(page).slice(plainFrom).some(r => r.game === 'lantern' && r.kind === 'run'); i++) await sleep(100);
    const plain = labSent(page).slice(plainFrom).find(r => r.game === 'lantern' && r.kind === 'run');
    assert.ok(plain && plain.data.start.light === 'band' && plain.data.start.pulse === 0 && plain.data.start.lamp === 'band' && plain.data.start.grace === 'pass', `the record of a Steady run: ${JSON.stringify(plain?.data.start)}`);
    await open({ ...returning, 'lantern:set:lamp': 'band' }, '&light=flame'); await play();
    assert.ok((await at(1)).lit, '?light=flame still lights by the flame');
  },
  async 'lantern round twenty-two'(page) {
    // Round twenty-two (NOTES.md, "Round twenty-two"). Owner: "extending the knobs actually extended them"; "Grip's Sure shows "Sure x ..."";
    // "the list of modifiers ... is just a text blurb"; "Push the back button further down"; the Flame row "reads wrong"; "Explain the
    // "roll" on end screen, allow for same roll, slightly easier or harder. And also to save the current roll". Fails on origin/main
    // 819fc2ac (no added steps, no chips, no Slightly easier, no lantern-roll, the 60 px strip under Back).
    const base0 = { 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '400', 'notes.k': 'check', 'lantern-howto-seen': '1', 'lantern-music': '0', 'lantern-name': 'Ada', 'lantern:set:howto': '0', 'lantern-dare-asked': '1', 'hf-lab-send-localhost': '1' };
    const owner = { ...base0, 'lantern-night': '50', 'lantern-best-50': '100', 'lantern-best-49': '100', 'lantern:set:look_stretch': 'x3', 'lantern:set:knob_pace': 'x2', 'lantern:set:knob_flame': 'x0.25', 'lantern:set:knob_ice': 'sure3' };
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.route('**/lab-api/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: route.request().method() === 'POST' ? '{"ok":true,"place":1,"rows":[]}' : '{"rows":[]}' }));
    const open = async (entries, query = '?lang=en&labRunSource=agent') => {
      await page.goto(`${base}/lantern/?lang=en&labRunSource=agent`); await page.waitForLoadState('networkidle');
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/${query}`); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu');
    };
    const key = k => page.evaluate(k => localStorage.getItem(k), k);
    const sheet = async () => { await page.click('#toModes'); await until(page, () => window.lanternState().screen === 'modes', 'Modifiers'); };
    const size0 = page.viewportSize() ?? { width: 390, height: 844 };
    try {
      // 5. A longer sheet: Back on the bottom edge, More below inside its row, one more whole knob row than origin/main at the top of
      // the sheet (main: 2 at 360x640, 3 at 414x774, measured 2026-12-05 on chromium).
      for (const [w, h, main] of [[360, 640, 2], [414, 774, 3]]) {
        await page.setViewportSize({ width: w, height: h });
        await open({ ...base0, 'lantern-night': '50', 'lantern-best-50': '100' }); await sheet(); await sleep(300);
        const m = await page.evaluate(() => {
          const row = document.querySelector('#modes .back').closest('p'), r = row.getBoundingClientRect(), more = getComputedStyle(row, '::before');
          const rows = [...document.querySelectorAll('#modList .modRow[data-mod]')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect());
          return { bottom: r.bottom, top: r.top, h: innerHeight, full: rows.filter(q => q.top >= 0 && q.bottom <= r.top + 0.5).length, more: more.content, moreTop: more.top, moreBottom: more.bottom, pad: getComputedStyle(document.querySelector('#modes')).paddingBottom };
        });
        assert.ok(Math.abs(m.bottom - m.h) <= 1, `${w}x${h}: Back's row ends at the bottom edge (${m.bottom} of ${m.h})`);
        assert.ok(m.full >= main + 1, `${w}x${h}: ${m.full} whole knob rows over Back (main ${main})`);
        assert.ok(m.more !== 'none' && m.moreBottom !== 'auto' && m.moreTop === '0px', `More below sits in Back's row (${JSON.stringify(m)})`);
      }
      // A weird look on: the reset sits in Back's row, clear of Back and of More below.
      await page.setViewportSize({ width: 360, height: 640 });
      await open({ ...base0, 'lantern-night': '50', 'lantern-best-50': '100', 'lantern:set:look_font': 'mono' }); await sheet(); await sleep(300);
      const wr = await page.evaluate(() => { const w = document.querySelector('#weird').getBoundingClientRect(), b = document.querySelector('#modes .back').getBoundingClientRect(), row = document.querySelector('#modes .back').closest('p').getBoundingClientRect(); return { w: [w.left, w.right, w.top, w.bottom], b: [b.left, b.right], row: [row.top, row.bottom], pad: getComputedStyle(document.querySelector('#modes')).paddingBottom }; });
      assert.ok(wr.w[1] > 0 && wr.w[1] <= wr.b[0] && wr.w[2] >= wr.row[0] - 1, `the reset left of Back, in its row (${JSON.stringify(wr)})`);
      assert.equal(wr.pad, '0px', 'no 60 px strip under the sheet');

      // 1 and 2. Knob stretch ×3: six new ticks on River speed, marked; Grip reads Sure++; a tap past the old end saves the new step.
      await page.setViewportSize({ width: 414, height: 774 });
      await open(owner); await sheet();
      const pace = await page.$eval('#modList [data-mod="pace"]', r => ({ val: r.querySelector('.val').textContent, fresh: r.querySelectorAll('.ticks i.new').length, struck: r.querySelectorAll('s').length }));
      assert.deepEqual(pace, { val: '×2', fresh: 6, struck: 0 }, `River speed at stretch ×3 (${JSON.stringify(pace)})`);
      assert.equal(await page.textContent('#modList [data-mod="ice"] .val'), 'Sure++', 'Grip names its step, no multiplier');
      for (let i = 0; i < 12 && (await key('lantern:set:knob_pace')) !== 'x4.5'; i++) await page.click('#modList [data-mod="pace"] button[data-dir="1"]', { force: true });
      assert.equal(await key('lantern:set:knob_pace'), 'x4.5', 'the far new step saves');
      assert.equal(await page.textContent('#modList [data-mod="pace"] .val'), '×4.5');
      // 3. The Flame row beside a fast river: one number, a link icon, and the sentence why in its info.
      const flame = await page.$eval('#modList [data-mod="flame"]', r => ({ val: r.querySelector('.val').textContent, x: r.querySelector('.x').textContent, linked: r.querySelector('.x').classList.contains('linked'), icons: r.querySelectorAll('.x svg').length }));
      assert.ok(flame.val === '×0.25' && flame.linked && flame.icons === 2 && /^×[0-9.]+$/.test(flame.x.trim()), `Flame row ${JSON.stringify(flame)}`);
      await page.click('#modList [data-mod="flame"] .knobHead', { force: true });
      await until(page, () => !document.querySelector('#modInfo').hidden, 'the Flame info');
      assert.match(await page.textContent('#modInfo'), /A fast river carries the boat further on one flame/);
      await page.click('#modInfoClose');
      // Stretch back to ×1: the row plays the furthest step still offered, the save keeps x4.5.
      for (let i = 0; i < 3; i++) await page.click('#modList [data-look="stretch"] button[data-dir="-1"]', { force: true });
      assert.equal(await key('lantern:set:look_stretch'), 'x1');
      assert.equal(await page.textContent('#modList [data-mod="pace"] .val'), '×3', 'x4.5 plays ×3 at stretch ×1');
      assert.equal(await key('lantern:set:knob_pace'), 'x4.5', 'and the save keeps x4.5');
      assert.equal(await page.locator('#modList .ticks i.new').count(), 0, 'no new ticks at ×1');

      // 4 and 8. A random roll: chips on the reveal and the card, an honest mark, the four roll actions, the roll kept across the menu
      // and a reload until New roll.
      await open({ ...owner, 'lantern:set:look_random': 'on', 'lantern:set:knob_pace': 'x1', 'lantern:set:knob_flame': 'x1', 'lantern:set:knob_ice': 'x1' });
      await page.click('#play'); await until(page, () => window.lanternState().playing, 'a rolled night');
      await until(page, () => !document.querySelector('#rollShow').hidden, 'the reveal');
      assert.ok(await page.locator('#rollShow .kchip').count() >= 2, 'the reveal shows the roll as chips');
      const roll0 = JSON.parse(await key('lantern-roll'));
      const st0 = await page.evaluate(() => window.lanternState().modRun);
      assert.equal(roll0.night, 50); assert.ok(st0.rolled && st0.tries >= 1, 'a rolled run, its tries counted');
      // As in round nineteen, end directly: Spark and Moonless replace the light before the tick.
      const die = async () => {
        await until(page, () => document.querySelector('#rollShow').hidden && !window.lanternState().paused, 'the river goes on');
        await page.evaluate(() => Object.assign(window.lanternSim(), { light: 0, over: 'dark' }));
        await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the card', 20000);
      };
      await die();
      // The run's record reaches the lab with its start facts, the roll's tries among them (finding E).
      let start = null;
      for (let i = 0; i < 60 && !start; i++) { start = labSent(page).map(r => r.data?.start).find(x => x && 'rollTries' in x) ?? null; if (!start) await sleep(100); }
      assert.ok(start && start.rollTries === st0.tries && Number.isFinite(start.seed) && 'unstable' in start && 'reducedMotion' in start, `the run start carries the roll tries (${JSON.stringify(start)})`);
      const card = await page.evaluate(() => ({ chips: document.querySelectorAll('#runChips .kchip').length, last: document.querySelector('#runChips .kchips')?.lastElementChild?.className ?? '', what: document.querySelector('#runChips .rollWhat')?.textContent ?? '', acts: ['wonNewRiver', 'wonSameRiver', 'rollEasier', 'rollHarder', 'keepRoll', 'go'].map(id => { const b = document.getElementById(id); return b && b.offsetParent ? b.textContent.trim() : ''; }) }));
      assert.ok(card.chips >= 2 && /total/.test(card.last), `chips, the total last (${JSON.stringify(card)})`);
      assert.match(card.what, /rolled/);
      for (const want of ['Same roll', 'Slightly easier', 'Slightly harder', 'Keep this roll', 'New roll']) assert.ok(card.acts.includes(want), `${want} on the card (${card.acts})`);
      // The roll is kept: the menu and a reload play it again.
      await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu after a reload');
      await page.click('#play'); await until(page, () => window.lanternState().playing, 'the kept roll');
      const st1 = await page.evaluate(() => window.lanternState().modRun);
      assert.deepEqual(st1.pick, st0.pick, 'the menu and a reload keep the roll'); assert.equal(st1.tries, 0, 'no new roll was made');
      await die();
      // Slightly harder: the same river, two or three chips lit, the total higher, and that roll kept. The roll is pinned here (a kept
      // roll of four mild knobs, each with a harder step), so a random roll's shape cannot leave the button off or the run hard to end.
      const pinned = await page.evaluate(async () => (await import('./mods/index.js?v=8')).knobs({ pace: 'x1.25', drought: 'x0.75', gale: 'g45', boulders: 'x1.5' }));
      await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      await page.evaluate(k => localStorage.setItem('lantern-roll', JSON.stringify({ night: 50, knobs: k, at: Date.now() })), pinned);
      await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu after a reload');
      await page.click('#play'); await until(page, () => window.lanternState().playing, 'the pinned roll');
      const stP = await page.evaluate(() => window.lanternState().modRun);
      assert.equal(await page.evaluate(async p => (await import('./mods/index.js?v=8')).knobs(p), stP.pick), pinned, 'the pinned roll plays');
      await die();
      assert.equal(await page.isDisabled('#rollHarder'), false, 'Slightly harder is on for the pinned roll');
      const x0 = stP.reward;
      await page.click('#rollHarder'); await until(page, () => window.lanternState().playing, 'the harder roll');
      const st2 = await page.evaluate(() => window.lanternState().modRun);
      const lit = await page.locator('#rollShow .kchip.moved').count();
      assert.ok(lit >= 1 && lit <= 3, `${lit} chips lit`); assert.ok(st2.reward > x0, `harder: ×${st2.reward} after ×${x0}`);
      assert.equal(JSON.parse(await key('lantern-roll')).knobs, await page.evaluate(async p => (await import('./mods/index.js?v=8')).knobs(p), st2.pick), 'the harder roll is the kept one');
      await die();
      await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu after a reload');
      await page.click('#play'); await until(page, () => window.lanternState().playing, 'the harder roll again');
      assert.deepEqual((await page.evaluate(() => window.lanternState().modRun)).pick, st2.pick, 'a reload plays the harder roll');
      await die();
      // New roll forgets it.
      const newBtn = (await page.isVisible('#wonNewRiver')) ? '#wonNewRiver' : '#go';
      await page.click(newBtn); await until(page, () => window.lanternState().playing, 'a new roll');
      const st3 = await page.evaluate(() => window.lanternState().modRun);
      assert.ok(st3.tries >= 1, 'New roll rolls again');
      assert.equal(JSON.parse(await key('lantern-roll')).knobs, await page.evaluate(async p => (await import('./mods/index.js?v=8')).knobs(p), st3.pick), 'and keeps the new one');
      await page.click('#pause'); await until(page, () => window.lanternState().paused, 'paused');
      assert.ok(await page.locator('#runChips .kchip').count() >= 1, 'the pause card shows chips');
      await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');

      // 11. Rebirth from a night-50 save with knob-knobs, a kept roll, saved setups, a theme and bought stats: the kept roll goes, the
      // knob-knobs and setups stay, and night 1 plays.
      await open({ ...owner, 'lantern:set:look_random': 'on', 'lantern:set:look_more': '2', 'lantern-beyond': '52', 'lantern:set:look_theme': 'moss', 'lantern-stats': '{"hearts":1,"calm":2}', 'lantern-roll': JSON.stringify({ night: 50, knobs: 'zz', at: 1 }), 'lantern-presets': JSON.stringify([{ k: '22', x: 1.5 }, null, null]) });
      await page.click('#play'); await until(page, () => window.lanternState().playing, 'night 50 with a bad kept roll');
      assert.ok((await page.evaluate(() => window.lanternState().modRun)).tries >= 1, 'a kept roll that does not decode is rolled again');
      await page.click('#pause'); await until(page, () => window.lanternState().paused, 'paused'); await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      await page.click('#toShop'); await page.click('[data-test="all"]'); await page.click('[data-test="nights"]');
      await page.click('#rebirth'); await page.click('#rebirth');
      assert.equal((await page.evaluate(() => window.lanternState())).reborn, 1, 'reborn');
      assert.equal(await key('lantern-roll'), 'null', 'the kept roll goes at a rebirth');
      assert.equal(await key('lantern:set:look_stretch'), 'x3', 'knob-knobs stay'); assert.match(await key('lantern-presets'), /"22"/, 'saved setups stay');
      await page.click('#shop .back'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      await sheet(); assert.ok(await page.locator('#modList [data-look="stretch"]').count() === 1, 'the knob-knobs are still on the sheet');
      await page.click('#modes .back'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
      await page.click('#play'); await until(page, () => window.lanternState().playing, 'night 1 after a rebirth');
      const reb = await page.evaluate(() => ({ stage: window.lanternState().stage, run: window.lanternState().modRun }));
      assert.equal(reb.stage, 1); assert.equal(JSON.parse(await key('lantern-roll')).night, 1, 'night 1 keeps its own roll');
      assert.deepEqual(errors, []);
    } finally { await page.setViewportSize(size0); }
  },
  async 'lantern round twenty-one'(page) {
    // Round twenty-one (NOTES.md, "Round twenty-one"). Owner: "i think the knob-knobs dont work"; "make knob-knobs make that page slightly
    // unstable. and excuse them and a few other select ones from random". Fails on origin/main 314aea27 (no real values on the rows, no
    // gauge marks, no data-unstable, no roll reveal, no Roll wildness, Surprise me without Undo).
    const base0 = { 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '400', 'notes.k': 'check', 'lantern-howto-seen': '1', 'lantern-music': '0', 'lantern-name': 'Ada', 'lantern:set:howto': '0', 'lantern-dare-asked': '1', 'hf-lab-send-localhost': '1' };
    const owner = { ...base0, 'lantern-night': '50', 'lantern-best-50': '100', 'lantern-best-49': '100', 'lantern:set:knob_gale': 'g60', 'lantern:set:knob_pace': 'x2', 'lantern:set:knob_ice': 's0.8', 'lantern:set:mod_gale': '1', 'lantern:set:mod_ice': '1' };
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.route('**/lab-api/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: route.request().method() === 'POST' ? '{"ok":true,"place":1,"rows":[]}' : '{"rows":[]}' }));
    const open = async (entries, query = '?lang=en&labRunSource=agent') => {
      await page.goto(`${base}/lantern/?lang=en`); await page.waitForLoadState('networkidle');
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/${query}`); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu');
    };
    const key = k => page.evaluate(k => localStorage.getItem(k), k);
    // Every setting's value as the page reads it (kit/settings.js: a key never written reads as its default).
    const sets = () => page.evaluate(() => { const v = window.lanternSet(); return Object.fromEntries(Object.keys(v.defaults).sort().map(k => [k, v[k]])); });
    const sheet = async () => { await page.click('#toModes'); await until(page, () => window.lanternState().screen === 'modes', 'Modifiers'); };
    const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    const touch = sel => (coarse ? page.tap(sel) : page.click(sel));
    const row = id => `#modList [data-look="${id}"]`;
    // Every setting a press changed reaches the lab as a setting event, through the page's own recorder (kit/lab.js, kit/settings.js).
    const settingNames = () => labSent(page).filter(r => r.game === 'lantern' && r.kind === 'run' && r.data?.outcome === 'between-runs').flatMap(r => r.data.events).flatMap(e => e.type === 'setting' ? [e.data.name] : Object.keys(e.data?.changed ?? {}));
    const recorded = async (what, act) => {
      const before = await sets(), n0 = settingNames().length; await act(); const after = await sets();
      const changed = Object.keys(after).filter(k => before[k] !== after[k]);
      assert.ok(changed.length > 0, `${what} changes a setting`);
      for (let i = 0; i < 60 && changed.some(k => !settingNames().slice(n0).includes(k)); i++) await sleep(100);
      assert.deepEqual(changed.filter(k => !settingNames().slice(n0).includes(k)), [], `${what}: every changed key is recorded`);
      return { before, after, changed };
    };
    const size0 = page.viewportSize() ?? { width: 390, height: 844 };
    await page.setViewportSize({ width: 414, height: 774 });
    await open(owner); await sheet();
    // F. Calm at every default: level 0 and no motion.
    assert.equal(await page.evaluate(() => window.lanternState().unstable), 0, 'knob-knobs at their defaults: a calm sheet');
    assert.equal(await page.locator('#modes[data-unstable]').count(), 0, 'no level on a calm sheet');
    const val0 = await page.textContent('#modList [data-mod="pace"] .val'), x0 = await page.textContent('#modList [data-mod="pace"] .x');
    // A. Every knob for knobs moves by touch and by keyboard, and each step saves; the rows show real values.
    const steps = {};
    for (const id of ['more', 'stretch', 'cap', 'floor', 'wild']) {
      const k = `lantern:set:look_${id}`, v0 = await key(k);
      // Roll wildness starts at Wild, one step under its top: a tap on − first.
      await touch(`${row(id)} button[data-dir="${id === 'wild' ? -1 : 1}"]`); const v1 = await key(k);
      assert.ok(v1 && v1 !== v0, `${id}: a tap saves the next step (${v0} to ${v1})`);
      await page.focus(`${row(id)} input[type=range]`); await page.keyboard.press('ArrowRight'); const v2 = await key(k);
      assert.ok(v2 && v2 !== v1, `${id}: ArrowRight saves the next step (${v1} to ${v2})`);
      steps[id] = v2;
    }
    for (const id of ['fine', 'random']) {
      const k = `lantern:set:look_${id}`, v0 = await key(k);
      await touch(`${row(id)} button.tog`); const v1 = await key(k); assert.ok(v1 && v1 !== v0, `${id}: a tap switches it (${v0} to ${v1})`);
      await page.focus(`${row(id)} button.tog`); await page.keyboard.press('Enter'); const v2 = await key(k); assert.ok(v2 !== v1, `${id}: Enter switches it back`);
    }
    assert.equal(steps.stretch, 'x2', 'Knob reach ×1 to ×1.5 to ×2');
    // Round twenty-two (changed on purpose; owner: "extending the knobs actually extended them instead of multiplying their existing
    // values"): at Knob reach ×2 the pace row still reads ×2 at its ×1 price, with no struck number, and its ladder has two new steps a side.
    const pace = await page.$eval('#modList [data-mod="pace"]', r => ({ val: r.querySelector('.val').textContent, struck: r.querySelectorAll('.val s').length, x: r.querySelector('.x').textContent, fresh: r.querySelectorAll('.ticks i.new').length }));
    assert.ok(pace.val === val0 && pace.struck === 0 && pace.x === x0, `pace reads as before (${JSON.stringify(pace)}, was ${val0} ${x0})`);
    assert.equal(pace.fresh, 4, 'two new steps a side, marked');
    // F. Pushed knob-knobs: the sheet is unstable, the more so the further; rows keep their boxes.
    const lv = await page.evaluate(() => window.lanternState().unstable);
    assert.ok(lv >= 1 && lv <= 3 && (await page.getAttribute('#modes', 'data-unstable')) === String(lv), `unstable level ${lv}`);
    // The motion is on the row heads only: no tap target moves, and with reduced motion nothing moves at all.
    const motion = () => page.evaluate(() => ({ head: getComputedStyle(document.querySelector('#modList .modRow > .head')).animationName, buttons: [...document.querySelectorAll('#modList .stepper button, #modList button.tog')].filter(b => getComputedStyle(b).transform !== 'none' || getComputedStyle(b).animationName !== 'none').length }));
    const moving = await motion();
    assert.ok(moving.head !== 'none' && moving.buttons === 0, `the heads move, the buttons stay (${JSON.stringify(moving)})`);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal((await motion()).head, 'none', 'reduced motion: no motion');
    await page.emulateMedia({ reducedMotion: null });
    // The gauge marks show the floor and the ceiling, and move with them.
    const marks = await page.evaluate(() => ['#modFloorMark', '#modCapMark'].map(s => ({ p: getComputedStyle(document.querySelector(s)).getPropertyValue('--p').trim(), t: document.querySelector(s).textContent })));
    assert.ok(marks.every(m => m.p !== '' && /×/.test(m.t)), `marks ${JSON.stringify(marks)}`);
    assert.ok(marks[1].t.includes(steps.cap.replace(/^x/, '')) || /1000|100\b/.test(marks[1].t), `the ceiling mark reads the ceiling (${marks[1].t}, ${steps.cap})`);
    // A run on these settings plays the real values (lanternState().modRun), random off.
    if ((await key('lantern:set:look_random')) === 'on') await touch(`${row('random')} button.tog`);
    await page.click('#modes .back'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
    await playToPause(page);
    const run = await page.evaluate(async () => { const M = await import('./mods/index.js?v=8'), r = window.lanternState().modRun; return { r, want: Object.fromEntries(Object.keys(r.pick).map(id => [id, M.runValue(id, r.pick[id])])), listed: Object.fromEntries(Object.keys(r.pick).map(id => [id, M.valueOf(id, r.pick[id])])) }; });
    assert.equal(run.r.meta.reach, 2, 'the run is stretched ×2');
    assert.deepEqual(Object.keys(run.r.pick).sort(), ['gale', 'ice', 'pace']);
    // Round twenty-two: a listed step plays its own value at any stretch (run.v, what the run plays).
    assert.ok(Math.abs(Number(run.r.v.pace) - Number(run.listed.pace)) <= 1e-12, `the run plays pace ${run.r.v.pace} (listed ${run.listed.pace})`);
    assert.deepEqual([run.r.meta.cap, run.r.meta.floor, run.r.meta.fine], [Number(steps.cap), Number(steps.floor), false], 'the run plays the ceiling and floor set');
    await page.click('#pause'); await until(page, () => window.lanternState().paused, 'paused');
    await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
    // D and A4. Surprise me keeps every look and knob for knobs, offers Undo for 8 s; each press is recorded key by key.
    await sheet();
    const s1 = await recorded('Surprise me', () => page.click('#modsSurprise'));
    assert.deepEqual(s1.changed.filter(k => !k.startsWith('knob_') && !k.startsWith('mod_')), [], 'Surprise me writes knob steps only');
    assert.match(await page.getAttribute('#modsClear', 'aria-label'), /^Undo/, 'Surprise me can be undone');
    const s2 = await recorded('Undo', () => page.click('#modsClear'));
    assert.deepEqual(s2.after, s1.before, 'Undo brings every setting back');
    await recorded('All to default', () => page.click('#modsClear'));
    await page.click('#modsClear');
    // A saved setup: save the current pick in slot 1, clear, then recall it.
    await page.click('#modsPresets'); await page.click('#modInfoBody [data-save="0"]'); await page.click('#modInfoClose');
    await page.click('#modsClear');
    await page.click('#modsPresets'); await recorded('a saved setup', () => page.click('#modInfoBody button.slotGo[data-slot="0"]'));
    if (await page.isVisible('#modInfo')) await page.click('#modInfoClose');
    // A theme and the weird reset.
    await recorded('a theme', () => touch(`${row('theme')} button[data-value="neon"]`));
    await page.evaluate(() => localStorage.setItem('lantern:set:look_flip', 'mirror'));
    await page.click('#modes .back'); await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu');
    await recorded('the weird reset', () => page.click('#weird'));
    // Round twenty-two (changed on purpose): the reveal's knobs are chips (.kchip), not list items.
    // C and G. Random every night: the roll shows before the river, keeps every stored setting, and the card offers a new roll, the same
    // roll and keeping it in a free slot.
    const slot0 = { k: '5866', x: 2 };
    await open({ ...owner, 'lantern:set:look_random': 'on', 'lantern-presets': JSON.stringify([slot0]) });
    const before = await sets();
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a rolled night');
    await until(page, () => !document.querySelector('#rollShow').hidden, 'the roll shows');
    const shown = await page.evaluate(() => ({ items: document.querySelectorAll('#rollShow .kchip:not(.total):not(.mark) svg').length, name: document.querySelector('#rollShow .name').textContent, x: document.querySelector('#rollShow b').textContent, run: window.lanternState().modRun }));
    assert.ok(shown.items >= 1 && shown.name && /×/.test(shown.x) && shown.run.rolled, `the roll before the river (${JSON.stringify(shown)})`);
    assert.ok(!('hull' in shown.run.pick) && !('duet' in shown.run.pick) && !('bare' in shown.run.pick), 'no excused knob rolled at Wild');
    assert.deepEqual(await sets(), before, 'a roll changes no stored setting');
    await until(page, () => document.querySelector('#rollShow').hidden && !window.lanternState().paused, 'the river goes on');
    // A rolled pick may hold Spark (a flame that never runs out), so the run ends at dawn.
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 99; s.bonus = 1000; });
    await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the card', 15000);
    assert.ok(await page.isVisible('#keepRoll') && await page.isVisible('#riverRetries'), 'the card offers the rolls');
    const rolls = JSON.parse(await key('lantern-rolls') ?? '[]');
    assert.ok(Array.isArray(rolls) && rolls.length === 1 && typeof rolls[0].x === 'number', `lantern-rolls ${JSON.stringify(rolls)}`);
    await page.click('#keepRoll');
    const presets = JSON.parse(await key('lantern-presets') ?? 'null');
    assert.ok(Array.isArray(presets) && presets[1]?.k, `keep this roll saves into the first free slot (${JSON.stringify(presets)})`);
    assert.deepEqual(presets[0], slot0, 'and leaves a filled slot as it was');
    assert.equal(await key('lantern:set:look_wild'), null, 'Roll wildness stays at its default (Wild) until set');
    assert.deepEqual(errors, []);
    await page.setViewportSize(size0);
  },
  async 'lantern round twenty'(page) {
    // Round twenty (NOTES.md, "Round twenty"). Owner: "reduce prose on modifiers menu, add icons ... Make some of them sliders ... Don't make
    // the page jump as I make changes ... just show a color coded multiplication result that gets dangerous and unstable at high. Reset
    // the weird stuff ... Maybe make it a single icon. Add themes". Fails on origin/main 5ec17534 (no slider, the pick summary in the
    // bar, a text reset button, no theme).
    const base0 = { 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'notes.k': 'check', 'lantern-howto-seen': '1', 'lantern-music': '0', 'lantern-name': 'Ada', 'lantern:set:howto': '0', 'lantern-dare-asked': '1' };
    const owner = { ...base0, 'lantern-night': '50', 'lantern-best-50': '100', 'lantern-best-49': '100' };
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.route('**/lab-api/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: route.request().method() === 'POST' ? '{"ok":true,"place":1,"rows":[]}' : '{"rows":[]}' }));
    const open = async (entries, query = '?lang=en') => {
      await page.goto(`${base}/lantern/?lang=en`); await page.waitForLoadState('networkidle');
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/${query}`); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu');
    };
    const key = k => page.evaluate(k => localStorage.getItem(k), k);
    const sheet = async () => { await page.click('#toModes'); await until(page, () => window.lanternState().screen === 'modes', 'Modifiers'); };
    const size0 = page.viewportSize() ?? { width: 390, height: 844 };
    await page.setViewportSize({ width: 360, height: 640 });
    // 1. Less prose: the bar holds the total alone (no pick summary, no night line), one short line with a "?" sits above it, and each row
    // is an icon, a short name and its control; the rule, numbers and reasons show only on demand.
    await open({ ...owner, 'lantern:set:knob_gale': 'g30', 'lantern:set:knob_ice': 's0.4' }); await sheet();
    assert.equal(await page.locator('#modBarCard').count(), 0, 'no night line in the bar');
    assert.match(await page.textContent('#modTotal'), /^×\d+(\.\d+)?$/, 'the total alone, without the pick summary');
    assert.equal(await page.locator('#modsHelp[aria-label]').count(), 1, 'the "?" has a label');
    const rows = await page.locator('#modList .modRow').evaluateAll(els => els.map(r => ({ id: r.dataset.mod ?? r.dataset.look, icon: r.querySelectorAll('.knobHead svg').length, name: r.querySelector('.knobHead b')?.textContent ?? '', prose: [...r.querySelectorAll('small')].some(s => s.getClientRects().length > 0) })));
    assert.ok(rows.length > 40, `every knob has a row (${rows.length})`);
    assert.deepEqual(rows.filter(r => r.icon !== 1 || !r.name || r.prose), [], 'each row is an icon and a name; its words are hidden');
    // The words on demand: the icon opens them over the list (no row moves), Escape closes them and the focus goes back.
    await page.click('#modList [data-mod="gale"] .knobHead');
    assert.ok(await page.isVisible('#modInfo'), 'the info box opens');
    assert.match(await page.textContent('#modInfoBody'), /\S{12}/, 'with the rule');
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('#modInfo'), false, 'Escape closes it');
    assert.equal(await page.evaluate(() => window.lanternState().screen), 'modes', 'and leaves the sheet open');
    assert.equal(await page.evaluate(() => document.activeElement?.closest('[data-mod]')?.dataset.mod), 'gale', 'focus back on the knob');
    await page.click('#modsHelp'); assert.match(await page.textContent('#modInfoBody'), /×-0\.1 to ×25/, 'the "?" holds the long description');
    await page.click('#modInfoClose'); assert.equal(await page.isVisible('#modInfo'), false, 'its close button closes it');
    // 2. The slider: snaps to the steps, marks the default, says each step; keyboard arrows move a step and save it; a drag previews each
    // step it crosses (no save until it lets go), then saves once.
    const gale = '#modList [data-mod="gale"]';
    const slide = await page.$eval(`${gale} input[type=range]`, i => ({ max: Number(i.max), value: Number(i.value), label: i.getAttribute('aria-label'), text: i.getAttribute('aria-valuetext'), defs: i.closest('.stepper').querySelectorAll('.ticks i.def').length, ticks: i.closest('.stepper').querySelectorAll('.ticks i').length }));
    assert.ok(slide.max >= 5 && slide.label === 'Wind' && /×1\.07/.test(slide.text) && slide.defs === 1 && slide.ticks === slide.max + 1, `Wind's slider (${JSON.stringify(slide)})`);
    await page.focus(`${gale} input[type=range]`); await page.keyboard.press('ArrowRight');
    assert.equal(await key('lantern:set:knob_gale'), 'g45', 'ArrowRight saves the next step');
    assert.match(await page.textContent(`${gale} .x`), /^×1\.11/, 'its price shows');
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
    assert.equal(await key('lantern:set:knob_gale'), 'g15', 'ArrowLeft goes back a step at a time');
    const track = await page.$eval(`${gale} input[type=range]`, i => { const r = i.getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width, max: Number(i.max), at: Number(i.value) }; });
    const xAt = k => track.x + 13 + (track.w - 26) * k / track.max;
    const total0 = await page.textContent('#modTotal');
    await page.mouse.move(xAt(track.at), track.y); await page.mouse.down();
    await page.mouse.move(xAt(track.max - 1), track.y, { steps: 8 });
    assert.equal(await key('lantern:set:knob_gale'), 'g15', 'a drag saves nothing while the finger is down');
    assert.equal(await page.textContent(`${gale} .val`), '80%', 'the step under the thumb shows');
    assert.notEqual(await page.textContent('#modTotal'), total0, 'and the total follows it');
    await page.mouse.move(xAt(track.max), track.y, { steps: 4 }); await page.mouse.up();
    await until(page, () => localStorage.getItem('lantern:set:knob_gale') === 'g100', 'the drag saves where it let go');
    // Round twenty-one: Wind 100% was refit from ×2.95 to ×2.3 (NOTES.md, "Round twenty-one").
    assert.match(await page.textContent(`${gale} .x`), /^×2\.3/, 'Wind 100% is ×2.3');
    // − and +: 44 px each way.
    const pm = await page.locator(`${gale} .stepper button`).evaluateAll(bs => bs.map(b => { const r = b.getBoundingClientRect(); return [r.width, r.height]; }));
    assert.ok(pm.length === 2 && pm.every(([w, h]) => w >= 43.5 && h >= 43.5), `− and + are 44 px (${JSON.stringify(pm)})`);
    // 3. No page jump: with the sheet scrolled mid-list and to its end, a change leaves scrollTop and every row's box (unrounded) as they
    // were: a slider by key, + and −, a switch (Spark, with its moot note on Embers), a step that turns a clashing knob off, a look's
    // switch, a weird look, Finer steps (every ladder changes), a theme, Surprise, All to default and its undo.
    const scroller = '#modes > div';
    const boxes = () => page.evaluate(sel => { const d = document.querySelector(sel); return { top: d.scrollTop, rows: [...document.querySelectorAll('#modList .modRow, #modList h3, #nightCard')].map(r => { const b = r.getBoundingClientRect(); return [r.dataset.mod ?? r.dataset.look ?? r.id, b.left, b.top, b.width, b.height].join(' '); }) }; }, scroller);
    const still = async (what, act) => {
      const before = await boxes(); await act(); await page.waitForTimeout(60);
      const after = await boxes();
      assert.equal(after.top, before.top, `${what}: scrollTop stays`);
      assert.deepEqual(after.rows.filter((r, i) => r !== before.rows[i]), [], `${what}: no row moves or changes size`);
    };
    for (const where of ['mid', 'end']) {
      await open({ ...owner, 'lantern:set:knob_drought': 'x0.25', 'lantern:set:look_tiles': 'x0.7' }); await sheet();
      await page.$eval(scroller, (d, w) => { d.scrollTop = w === 'mid' ? Math.round(d.scrollHeight / 2 - d.clientHeight / 2) : d.scrollHeight; }, where);
      await page.waitForTimeout(50);
      await page.$eval('#modList [data-mod="ice"] input[type=range]', i => i.focus({ preventScroll: true }));
      await still(`${where}: a key on a slider`, () => page.keyboard.press('ArrowRight'));
      await still(`${where}: + on a slider`, () => page.$eval('#modList [data-mod="boulders"] button[data-dir="1"]', b => b.click()));
      await still(`${where}: − on a slider`, () => page.$eval('#modList [data-mod="boulders"] button[data-dir="-1"]', b => b.click()));
      await still(`${where}: Spark on (Embers turns moot)`, () => page.$eval('#modList [data-mod="spark"] .tog', b => b.click()));
      assert.match(await page.textContent('#modList [data-mod="drought"] .why'), /Spark never runs out/, `${where}: Embers says why it is ×1`);
      await still(`${where}: Spark off`, () => page.$eval('#modList [data-mod="spark"] .tog', b => b.click()));
      await still(`${where}: Duet on`, () => page.$eval('#modList [data-mod="duet"] .tog', b => b.click()));
      await still(`${where}: Duet off`, () => page.$eval('#modList [data-mod="duet"] .tog', b => b.click()));
      await still(`${where}: a look's switch`, () => page.$eval('#modList [data-look="duck"] .tog', b => b.click()));
      await still(`${where}: a weird look`, () => page.$eval('#modList [data-look="palette"] button[data-dir="1"]', b => b.click()));
      await still(`${where}: Finer steps`, () => page.$eval('#modList [data-look="fine"] .tog', b => b.click()));
      await still(`${where}: Finer steps off`, () => page.$eval('#modList [data-look="fine"] .tog', b => b.click()));
      await still(`${where}: a theme`, () => page.$eval('#modList [data-look="theme"] .chip[data-value="grove"]', b => b.click()));
      await still(`${where}: Surprise me`, () => page.$eval('#modsSurprise', b => b.click()));
      await still(`${where}: All to default`, () => page.$eval('#modsClear', b => b.click()));
      await still(`${where}: Undo`, () => page.$eval('#modsClear', b => b.click()));
      await still(`${where}: Moonless a step on`, () => page.$eval('#modList [data-mod="moonless"] button[data-dir="1"]', b => b.click()));
      await still(`${where}: Spark on turns Moonless off`, () => page.$eval('#modList [data-mod="spark"] .tog', b => b.click()));
      assert.equal(await key('lantern:set:knob_moonless'), 'x1', `${where}: the clash put Moonless back`);
      await still(`${where}: Spark off again`, () => page.$eval('#modList [data-mod="spark"] .tog', b => b.click()));
    }
    // With every weird look at its default the reset icon is hidden; the first weird step shows it and the step back hides it, and the
    // sheet keeps its size both ways (the strip is kept while a weird knob is on the sheet, not while the icon shows).
    await open(owner); await sheet();
    await page.$eval(scroller, d => { d.scrollTop = d.scrollHeight; }); await page.waitForTimeout(50);
    assert.equal(await page.locator('#weird:visible').count(), 0, 'no reset icon with every weird look at its default');
    await still('end: the first weird step shows the reset', () => page.$eval('#modList [data-look="palette"] button[data-dir="1"]', b => b.click()));
    await until(page, () => document.body.classList.contains('weirdOn'), 'the reset shows');
    await still('end: the step back hides it', () => page.$eval('#modList [data-look="palette"] button[data-dir="-1"]', b => b.click()));
    await until(page, () => !document.body.classList.contains('weirdOn'), 'the reset hides');
    await page.$eval('#modsClear', b => b.click());
    // 4. The total: a colour class for its range; dangerous and moving at a high total, still under reduced motion; the burn class under
    // ×0.2 (and "burns embers" under ×0); the gauge marks the burn range.
    const heat = () => page.evaluate(() => { const t = document.getElementById('modTotal'), cs = getComputedStyle(t); return { cls: t.className, bar: document.getElementById('modBar').className, anim: cs.animationName, text: t.textContent, burnW: document.getElementById('modBurn').getBoundingClientRect().width }; });
    await open(owner); await sheet();
    let h = await heat(); assert.ok(/heat-even/.test(h.cls) && h.anim === 'none' && h.burnW > 4, `×1 is even and still, the burn range is marked (${JSON.stringify(h)})`);
    // Round twenty-one: Wind 100% and Ice 1.6 are cheaper (×3.64 for the three), so Embers ×0.25 joins to stay in ×5 to ×10.
    await open({ ...owner, 'lantern:set:knob_gale': 'g100', 'lantern:set:knob_moonless': 'x0.1', 'lantern:set:knob_ice': 's1.6', 'lantern:set:knob_drought': 'x0.25' }); await sheet();
    h = await heat(); assert.ok(/\bheat-danger\b/.test(h.cls) && /\bdanger\b/.test(h.bar) && h.anim !== 'none' && h.text === '×8.39', `×8.39 is dangerous and flickers (${JSON.stringify(h)})`);
    const wild = { ...owner, 'lantern:set:knob_gale': 'g100', 'lantern:set:knob_moonless': 'x0.1', 'lantern:set:knob_drought': 'x0.1', 'lantern:set:knob_ice': 's1.6', 'lantern:set:knob_skittish': 'd1.2', 'lantern:set:knob_pace': 'x0.35', 'lantern:set:knob_flame': 'x0.25' };
    await open(wild); await sheet();
    h = await heat(); assert.ok(/\bheat-wild\b/.test(h.cls) && h.anim.includes('heat-jitter') && h.text === '×25', `×25 is wild and shakes (${JSON.stringify(h)})`);
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(50);
    h = await heat(); assert.ok(/\bheat-wild\b/.test(h.cls) && h.anim === 'none', `reduced motion keeps the colour and stops the motion (${JSON.stringify(h)})`);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open({ ...owner, 'lantern:set:knob_tide': 'x3', 'lantern:set:knob_drought': 'x4', 'lantern:set:knob_pace': 'x3', 'lantern:set:knob_flame': 'x3' }); await sheet();
    h = await heat(); assert.ok(/\bheat-burn\b/.test(h.cls) && /\bburn\b/.test(h.cls) && /^×-0\.\d+ burns embers$/.test(h.text), `under ×0.2 the burn class, under ×0 the words (${JSON.stringify(h)})`);
    // 5. The reset icon: one 44 px round button with its words as its label; with only a theme on (a theme is not weird) it does not show;
    // it covers no control on the menu or the sheet at 360x640, at Menu tiles ×0.7, ×1 and ×1.3, scrolled to the top and to the end.
    await open({ ...owner, 'lantern:set:look_theme': 'neon' });
    assert.equal(await page.locator('#weird:not([hidden])').count(), 0, 'a theme alone shows no reset icon');
    const under = () => page.evaluate(() => {
      const w = document.getElementById('weird'), r = w.getBoundingClientRect(), out = [];
      const boxes = [...document.querySelectorAll('.screen.on > div')].filter(el => el.scrollHeight > el.clientHeight + 1);
      for (const go of [b => { b.scrollTop = 0; }, b => { b.scrollTop = b.scrollHeight; }]) {
        boxes.forEach(go);
        for (const el of document.querySelectorAll('.screen.on :is(button, a[href], input, [role=button])')) {
          if (!el.getClientRects().length || el.closest('[hidden]') || getComputedStyle(el).visibility === 'hidden') continue;
          let b = el.getBoundingClientRect(); const clip = el.closest('.screen.on > div')?.getBoundingClientRect();
          if (clip) b = { left: b.left, right: b.right, top: Math.max(b.top, clip.top), bottom: Math.min(b.bottom, clip.bottom) };
          // Round twenty-two (changed on purpose): Modifiers' Back row sits on the bottom edge under the reset; what scrolls under that
          // opaque sticky strip is hidden by it, so a target outside the strip counts only above the strip's top.
          for (const strip of document.querySelectorAll('.screen.on > div:not(.fits) > p:has(> .back)')) { const q = strip.getBoundingClientRect(); if (!strip.contains(el) && q.top < r.bottom && q.bottom > r.top) b = { ...b, bottom: Math.min(b.bottom, q.top) }; }
          const x = Math.min(r.right, b.right) - Math.max(r.left, b.left), y = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
          if (x > 0.5 && y > 0.5) out.push(el.id || el.getAttribute('aria-label') || el.textContent.trim().slice(0, 20));
        }
      }
      boxes.forEach(b => { b.scrollTop = 0; });
      return { w: r.width, h: r.height, label: w.getAttribute('aria-label'), text: w.textContent, svg: w.querySelectorAll('svg').length, under: [...new Set(out)] };
    });
    for (const tiles of ['x0.7', 'x1', 'x1.3']) for (const lang of ['en', 'tr']) {
      await open({ ...owner, 'lantern:set:look_palette': 'ink', 'lantern:set:look_tiles': tiles }, `?lang=${lang}`);
      const at = `tiles ${tiles} ${lang}`;
      let u = await under();
      assert.deepEqual({ ...u, w: Math.round(u.w), h: Math.round(u.h) }, { w: 44, h: 44, label: lang === 'tr' ? 'Tuhaflıkları sıfırla' : 'Reset the weird stuff', text: '', svg: 1, under: [] }, `the reset icon on the menu (${at})`);
      await sheet(); u = await under();
      assert.deepEqual(u.under, [], `the reset icon covers nothing on the sheet (${at})`);
      const small = await page.locator('#modes :is(button, input, [role=button])').evaluateAll(els => els.filter(b => b.getClientRects().length && !b.closest('.shut .rows')).map(b => [b.id || b.className || b.tagName, b.getBoundingClientRect()]).filter(([, r]) => r.width < 40 || r.height < 40).map(([n, r]) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`));
      assert.deepEqual(small, [], `every control on the sheet is at least 40 px (${at})`);
      // No text spills out of its row, and the page never scrolls sideways (Turkish is longer).
      const spill = await page.evaluate(() => [...document.querySelectorAll('#modList .modRow')].filter(r => r.scrollWidth > r.clientWidth + 1).map(r => r.dataset.mod ?? r.dataset.look).concat(document.documentElement.scrollWidth > innerWidth ? ['page'] : []));
      assert.deepEqual(spill, [], `nothing spills (${at})`);
    }
    await page.click('#weird');
    assert.equal(await key('lantern:set:look_palette'), 'x1', 'the reset icon puts the weird looks back');
    // 6. All knobs to default, with an undo that brings them back.
    await open({ ...owner, 'lantern:set:knob_gale': 'g45', 'lantern:set:mod_spark': '1' }); await sheet();
    assert.equal(await page.getAttribute('#modsClear', 'aria-label'), 'All knobs to default');
    await page.click('#modsClear');
    assert.deepEqual([await key('lantern:set:knob_gale'), await key('lantern:set:mod_spark')], ['x1', '0'], 'every knob back to its default');
    assert.equal(await page.getAttribute('#modsClear', 'aria-label'), 'Undo: bring the knobs back', 'the icon turns to Undo');
    await page.click('#modsClear');
    assert.deepEqual([await key('lantern:set:knob_gale'), await key('lantern:set:mod_spark')], ['g45', '1'], 'Undo brings them back');
    // 7. Themes: a chip sets the Theme knob (a setting), restyles the river and the menus, and survives a reload; a look set by hand wins.
    await open({ ...owner }); await sheet();
    await page.click('#modList [data-look="theme"] .chip[data-value="neon"]');
    assert.equal(await key('lantern:set:look_theme'), 'neon', 'the theme is a setting');
    assert.equal(await page.textContent('#modList [data-look="theme"] .x'), '×1', 'and pays ×1');
    const look = () => page.evaluate(() => ({ theme: document.body.dataset.theme, filter: document.getElementById('c').style.filter, h2: getComputedStyle(document.querySelector('#modes h2')).color }));
    const neon = await look();
    assert.ok(neon.theme === 'neon' && neon.filter !== '' && neon.h2 === 'rgb(255, 138, 240)', `neon restyles the river and the headings (${JSON.stringify(neon)})`);
    await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu after a reload');
    assert.equal((await look()).theme, 'neon', 'the theme survives a reload');
    await open({ ...owner, 'lantern:set:look_palette': 'moss' }); const moss = (await look()).filter;
    await open({ ...owner, 'lantern:set:look_palette': 'moss', 'lantern:set:look_theme': 'neon' });
    assert.equal((await look()).filter, moss, 'a palette set by hand wins over the theme');
    assert.equal(await key('lantern:set:look_palette'), 'moss', 'and the theme writes no look');
    // A save before the theme's dawn sees no theme row; at dawn 13 it sees Plain and Hearth.
    const at13 = { ...base0, 'lantern-night': '14' }; for (let n = 1; n <= 13; n++) at13[`lantern-best-${n}`] = '100';
    await open(at13); await sheet();
    assert.deepEqual(await page.locator('#modList [data-look="theme"] .chip').evaluateAll(cs => cs.map(c => c.dataset.value)), ['plain', 'hearth'], 'dawn 13 opens Hearth');
    // 8. New keys: saved setups (lantern-presets), shut groups (lantern-mods-shut) and the layout (lantern:set:modLayout).
    await open({ ...owner, 'lantern:set:knob_gale': 'g45', 'lantern:set:knob_ice': 's0.4' }); await sheet();
    await page.click('#modsPresets'); await page.click('#modInfo [data-save="1"]');
    const saved = JSON.parse(await key('lantern-presets'));
    assert.ok(Array.isArray(saved) && saved.length === 4 && saved[0] === null && /^[0-9a-z]+$/.test(saved[1].k) && saved[1].x > 1, `slot 2 holds the setup (${JSON.stringify(saved)})`);
    await page.keyboard.press('Escape'); await page.click('#modsClear');
    await page.click('#modsPresets'); await page.click('#modInfo [data-slot="1"]');
    assert.deepEqual([await key('lantern:set:knob_gale'), await key('lantern:set:knob_ice')], ['g45', 's0.4'], 'loading slot 2 brings the setup back');
    await page.evaluate(() => localStorage.setItem('lantern-presets', '[{"k":"!!"},7,"x",null,null,null]'));
    await page.click('#modsPresets');
    assert.equal(await page.locator('#modInfo .slotGo:disabled').count(), 4, 'a damaged key reads as four empty slots');
    await page.keyboard.press('Escape');
    await page.click('#modGroup-light button');
    assert.deepEqual(JSON.parse(await key('lantern-mods-shut')), ['light'], 'a shut group is kept');
    assert.equal(await page.getAttribute('#modGroup-light button', 'aria-expanded'), 'false');
    await page.click('#modsLayout');
    assert.equal(await key('lantern:set:modLayout'), 'tiles', 'the layout is a setting');
    await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu'); await sheet();
    assert.ok(await page.$eval('#modList', l => l.classList.contains('tileView') && l.querySelector('.modGroup[data-group="light"]').classList.contains('shut')), 'both survive a reload');
    assert.equal(await page.isVisible('#modList [data-mod="gale"] .track'), false, 'tiles show − and + without the track');
    await page.setViewportSize(size0);
    assert.deepEqual(errors, [], 'no page errors');
  },
  async 'lantern round nineteen'(page) {
    // Round nineteen (NOTES.md, "Round nineteen"): fixes from a code review of rounds eighteen-A and eighteen-B, each by its number there.
    // Each part fails on origin/main e67b664e.
    const base0 = { 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'notes.k': 'check', 'lantern-howto-seen': '1', 'lantern-music': '0', 'lantern-name': 'Ada', 'lantern:set:howto': '0', 'lantern-dare-asked': '1' };
    const owner = { ...base0, 'lantern-night': '50', 'lantern-best-50': '100', 'lantern-best-49': '100' };
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.route('**/lab-api/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: route.request().method() === 'POST' ? '{"ok":true,"place":1,"rows":[]}' : '{"rows":[]}' }));
    const open = async (entries, query = '?lang=en') => {
      await page.goto(`${base}/lantern/?lang=en`); await page.waitForLoadState('networkidle');
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/${query}`); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu');
    };
    const key = k => page.evaluate(k => localStorage.getItem(k), k);
    const screenIs = name => until(page, n => window.lanternState().screen === n, name, 8000, name);
    const dawn = what => page.evaluate(() => { const s = window.lanternSim(); s.safe = 99; s.bonus = 1000; }).then(() => until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, what, 15000));
    // A run lost at 0% offers no dare (readRiver needs a score above 0), so the run first moves about a third of the way.
    const lose = what => page.evaluate(() => { const s = window.lanternSim(); Object.assign(s, { safe: 600, rocks: [] }); s.bonus = 25; s.light = 0.0001; s.warm = 0; }).then(() => until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, what, 15000));
    const size0 = page.viewportSize() ?? { width: 390, height: 844 };
    // 6. The reset control covers no button, link or field on the menu, the pause, result and dawn cards, Settings and the Modifiers sheet,
    // scrolled to the top and to the end, at 360x640 and 414x774, in English and Turkish, with the menu upside down, tiles ×1.3 and the hand
    // font. With every weird knob at its default it does not show.
    const covered = () => page.evaluate(() => {
      const w = document.getElementById('weird'); if (w.hidden) return { shown: false, under: [] };
      const r = w.getBoundingClientRect(), out = [];
      const boxes = [...document.querySelectorAll('.veil > div, #settings > div, #modes > div, #menu > div, #card > div, #modList')].filter(el => el.scrollHeight > el.clientHeight + 1);
      const at = [() => boxes.forEach(b => { b.scrollTop = 0; }), () => boxes.forEach(b => { b.scrollTop = b.scrollHeight; })];
      for (const go of at) {
        go();
        for (const el of document.querySelectorAll('button, a[href], input, select, textarea, [role=button], [tabindex="0"]')) {
          if (el === w || !el.getClientRects().length) continue;
          const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || Number(cs.opacity) === 0 || el.closest('[hidden]')) continue;
          // What shows of the target: its box clipped by each ancestor that scrolls or clips.
          const clip = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
          for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p); if (o.overflowY !== 'visible' || o.overflowX !== 'visible') { const q = p.getBoundingClientRect(); clip.left = Math.max(clip.left, q.left); clip.top = Math.max(clip.top, q.top); clip.right = Math.min(clip.right, q.right); clip.bottom = Math.min(clip.bottom, q.bottom); } }
          // Round twenty-two (changed on purpose): Modifiers' Back row now sits on the bottom edge, so the reset lies over that opaque sticky
          // strip; what scrolls under the strip is hidden by it, so a target outside the strip counts only above the strip's top.
          for (const strip of document.querySelectorAll('.screen.on > div:not(.fits) > p:has(> .back)')) { const q = strip.getBoundingClientRect(); if (!strip.contains(el) && q.top < r.bottom && q.bottom > r.top) clip.bottom = Math.min(clip.bottom, q.top); }
          for (const b0 of el.getClientRects()) {
            const b = { left: Math.max(b0.left, clip.left), top: Math.max(b0.top, clip.top), right: Math.min(b0.right, clip.right), bottom: Math.min(b0.bottom, clip.bottom), width: b0.width, height: b0.height };
            const x = Math.min(r.right, b.right) - Math.max(r.left, b.left), y = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
            if (x > 0.5 && y > 0.5 && b.bottom > 0 && b.top < innerHeight) { out.push(`${el.id || el.textContent.trim().slice(0, 24) || el.tagName} ${Math.round(b.left)},${Math.round(b.top)} ${Math.round(b.width)}x${Math.round(b.height)}`); break; }
          }
        }
      }
      at[0]();
      return { shown: true, under: [...new Set(out)].map(u => `${u} under ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`) };
    });
    const weird = { 'lantern:set:look_menuflip': 'on', 'lantern:set:look_tiles': 'x1.3', 'lantern:set:look_font': 'hand' };
    for (const [width, height] of [[360, 640], [414, 774]]) for (const lang of ['en', 'tr']) {
      await page.setViewportSize({ width, height }); const at = `${width}x${height} ${lang}`;
      await open({ ...owner }, `?lang=${lang}`);
      assert.equal(await page.locator('#weird:not([hidden])').count(), 0, `no reset control with every weird knob at its default (${at})`);
      await open({ ...owner, ...weird }, `?lang=${lang}`);
      const where = {};
      where.menu = await covered();
      await page.click('#toSettings'); await screenIs('settings'); where.settings = await covered();
      await page.keyboard.press('Escape'); await screenIs('menu');
      await page.click('#toModes'); await screenIs('modes'); where.modes = await covered();
      await page.click('#modes .back'); await screenIs('menu');
      await page.click('#play'); await until(page, () => window.lanternState().playing, `a run (${at})`);
      await page.click('#pause'); await until(page, () => window.lanternState().paused, `the pause card (${at})`); where.pause = await covered();
      await page.click('#go'); await until(page, () => window.lanternState().playing && !window.lanternState().paused, `the run goes on (${at})`);
      await lose(`the result card (${at})`); where.result = await covered();
      await page.click('#go'); await until(page, () => window.lanternState().playing, `again (${at})`);
      await dawn(`the dawn card (${at})`); where.dawn = await covered();
      for (const [name, c] of Object.entries(where)) assert.deepEqual(c, { shown: true, under: [] }, `the reset control on ${name} covers nothing (${at})`);
    }
    await page.setViewportSize(size0);
    // 9. Menu tiles ×0.7: every button of the menu's groups and of the Modifiers steppers stays at least 40 px each way.
    await open({ ...owner, 'lantern:set:look_tiles': 'x0.7' });
    const small = async sel => page.locator(sel).evaluateAll(els => els.filter(b => b.getClientRects().length).map(b => b.getBoundingClientRect()).filter(r => r.width < 40 || r.height < 40).map(r => `${Math.round(r.width)}x${Math.round(r.height)}`));
    assert.deepEqual(await small('#menu .groups button'), [], 'menu tiles at ×0.7');
    await page.click('#toModes'); await screenIs('modes');
    assert.ok(await page.locator('#modList .stepper button').count() > 20, 'the sheet has its steppers');
    assert.deepEqual(await small('#modList .stepper button'), [], 'stepper buttons at ×0.7');
    // 2. More nights after a rebirth: the arrows stop at lantern-night, the menu starts there, and lantern-beyond is kept. With night 50
    // opened in this life, the arrows go past 50 again.
    const reborn = { ...base0, 'lantern-rebirths': '1', 'lantern-night': '3', 'lantern-beyond': '53', 'lantern-best-50': '100', 'lantern:set:look_more': '2' };
    await open(reborn);
    assert.equal(await page.textContent('#play'), 'Play night 3', 'a reborn save starts on its own night');
    assert.equal(await page.getAttribute('#more', 'aria-disabled'), 'true', 'Later night is at its end');
    await page.evaluate(() => { document.getElementById('more').click(); document.getElementById('more').click(); });
    assert.equal(await page.textContent('#play'), 'Play night 3', 'the arrow stops at lantern-night');
    assert.equal(await key('lantern-beyond'), '53', 'lantern-beyond is kept');
    await open({ ...reborn, 'lantern-night': '50' });
    assert.equal(await page.textContent('#play'), 'Play night 53', 'night 50 opened in this life: the menu starts at lantern-beyond');
    // 8. A dawn past 50 writes its best to lantern-best-beyond, not to a key of its own.
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'night 53'); await dawn('dawn on night 53');
    assert.deepEqual([await key('lantern-best-53'), JSON.parse(await key('lantern-best-beyond'))], [null, [[53, 100]]], 'one key for nights past 50');
    // 4. A story night with Hull on, or with Random every night, offers no dare.
    await open({ ...owner, 'lantern:set:knob_hull': 'h2' }); await page.click('#play'); await until(page, () => window.lanternState().playing, 'a night with Hull'); await lose('lost with Hull');
    assert.equal(await page.locator('#dareRow:not([hidden])').count(), 0, 'no dare with Hull');
    await open({ ...owner, 'lantern:set:look_random': 'on' }); await page.click('#play'); await until(page, () => window.lanternState().playing, 'a rolled night');
    // A rolled stack may hold Spark or Moonless, which set the light themselves each tick, so this run ends as a dark run directly.
    await page.evaluate(() => { const s = window.lanternSim(); s.bonus = 25; s.light = 0; s.over = 'dark'; });
    await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'lost on a rolled night', 15000);
    assert.equal(await page.locator('#dareRow:not([hidden])').count(), 0, 'no dare on a rolled stack');
    await open({ ...owner }); await page.click('#play'); await until(page, () => window.lanternState().playing, 'a plain night'); await lose('lost on a plain night');
    assert.equal(await page.locator('#dareRow:not([hidden])').count(), 1, 'a plain night still offers its dare');
    // 3. A damaged lantern-stats-free ([]) is rebuilt from lantern-stats; Spark on keeps a Long wick step.
    await open({ ...owner, 'lantern-stats-free': '[]', 'lantern-stats': '{"wick":2}' });
    assert.deepEqual(JSON.parse(await key('lantern-stats-free')), { wick: 2 }, 'the grant is rebuilt');
    assert.equal(await key('lantern:set:knob_flame'), 'w2', 'its step is set');
    await page.click('#toModes'); await screenIs('modes');
    await page.click('#modList [data-mod="spark"] button');
    assert.deepEqual([await key('lantern:set:mod_spark'), await key('lantern:set:knob_flame')], ['1', 'w2'], 'Spark on keeps Long wick 2');
    // 1. A run that ends before dawn at Reward ceiling ×100 banks at ×1 at most (round twenty-one: was ×5), and the pause card says so.
    // Round twenty-two (changed on purpose): Knob stretch no longer pushes g100 and x0.5 further; the stack takes the added ends instead.
    await open({ ...owner, 'lantern:set:look_cap': '100', 'lantern:set:look_stretch': 'x3', 'lantern:set:knob_gale': 'g140', 'lantern:set:knob_drought': 'x0.045' });
    await playToPause(page);
    const x = await page.evaluate(() => window.lanternSim().reward); assert.ok(x > 5, `the stack is priced over ×5 (×${x})`);
    await page.click('#pause'); await until(page, () => window.lanternState().paused, 'paused');
    assert.match(await page.textContent('#line'), /Left before dawn, this run banks ×1\./, 'the pause card names what a lost run banks');
    await page.click('#go'); await until(page, () => window.lanternState().playing && !window.lanternState().paused, 'on again');
    await page.evaluate(() => { const s = window.lanternSim(); s.taken = 10; });
    await lose('lost on a stretched night');
    assert.equal(await page.evaluate(() => window.lanternSim().banked), Math.round(10 * 1), 'a lost run banks at ×1');
    // Pricing (owner: "Allow ... slightly negative like x-0.1 as if it's so fun it burns embers"; "Yours (whatever that is)"). A very easy
    // stack's total is under ×0 and the sheet says it burns embers; a harder Embers step beside Spark shows ×1 with its own factor struck
    // through and says why; the Hearts default is named "Boat's own".
    await open({ ...owner, 'lantern:set:knob_tide': 'x3', 'lantern:set:knob_drought': 'x4', 'lantern:set:knob_pace': 'x3', 'lantern:set:knob_flame': 'x3' });
    await page.click('#toModes'); await screenIs('modes');
    assert.match(await page.textContent('#modTotal'), /×-0\.\d+ burns embers/, 'a total under ×0 burns embers');
    await open({ ...owner, 'lantern:set:mod_spark': '1', 'lantern:set:knob_drought': 'x0.25' });
    await page.click('#toModes'); await screenIs('modes');
    const row = '#modList [data-mod="drought"]';
    assert.equal(await page.getAttribute(row, 'data-step'), 'x0.25', 'Embers ×0.25 beside Spark');
    // Round twenty-two (changed on purpose): one number and a link mark; its own ×4 is in the mark's label, not struck through.
    assert.equal(await page.locator(`${row} .x s`).count(), 0, 'no struck second number');
    assert.equal(await page.textContent(`${row} .x`), '×1', 'the row shows the ×1 it plays at');
    assert.match(await page.getAttribute(`${row} .x`, 'aria-label'), /×4/, 'and its own ×4 is in the link mark\'s label');
    assert.match(await page.textContent(`${row} .why`), /Spark never runs out/, 'and why');
    assert.match(await page.textContent('#modList [data-mod="oneheart"]'), /Boat's own/, 'the Hearts default names itself');
    assert.deepEqual(errors, [], 'no page errors');
  },
  async 'lantern round eighteen-B'(page) {
    // Round eighteen-B (NOTES.md, "Round eighteen-B"). Owner: "Beating the last night should unlock truly game breaking stuff; knob for more
    // nights ..., knobs for knobs and menus and graphics and even useless ones", and dawns 10 to 49 that open things. Each part fails on
    // origin/main c5e90b7d (no beyond group, no look rows, no #weird, no lantern-beyond, a dawn card that names only modes and knobs).
    const base0 = { 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'notes.k': 'check', 'lantern-howto-seen': '1', 'lantern-music': '0', 'lantern-name': 'Ada', 'lantern:set:howto': '0' };
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.route('**/lab-api/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: route.request().method() === 'POST' ? '{"ok":true,"place":1,"rows":[]}' : '{"rows":[]}' }));
    const open = async (entries, query = '?lang=en') => {
      await page.goto(`${base}/lantern/?lang=en`); await page.waitForLoadState('networkidle');
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/${query}`); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu');
    };
    const key = k => page.evaluate(k => localStorage.getItem(k), k);
    const sheet = async () => { await page.click('#toModes'); await until(page, () => window.lanternState().screen === 'modes', 'Modifiers'); };
    const size0 = page.viewportSize() ?? { width: 390, height: 844 };
    // 1. A fresh save sees no beyond group and no look; a night-50 save that beat night 50 sees Hull and the eighteen page knobs at once,
    // and every look of the dawns before it.
    await open({ ...base0, 'lantern-night': '1' }); await sheet();
    assert.equal(await page.locator('#modGroup-beyond').count(), 0, 'a fresh save has no beyond group');
    assert.equal(await page.locator('#modList [data-look]').count() + await page.locator('#modList [data-mod="hull"]').count(), 0, 'and no look and no Hull');
    const owner = { ...base0, 'lantern-night': '50', 'lantern-best-50': '100', 'lantern-best-49': '100' };
    await open(owner); await sheet();
    assert.equal(await page.locator('#modGroup-beyond').count(), 1, 'night 50 beaten: the beyond group');
    assert.equal(await page.locator('#modList [data-mod="hull"] .stepper').count(), 1, 'Hull has a stepper');
    assert.equal(await page.locator('#modList [role=group]:has(#modGroup-beyond) [data-look]').count(), 19, 'nineteen page knobs past the last night (round twenty-one: Roll wildness)');
    assert.equal(await page.locator('#modList [role=group]:has(#modGroup-looks) [data-look]').count(), 12, 'every look of dawns 10 to 49');
    // A useless knob says ×1 and does what it says: Stars on the banks.
    await page.click('#modList [data-look="stars"] button[data-dir="1"]');
    assert.equal(await key('lantern:set:look_stars'), '7', 'a page knob is a setting');
    assert.equal(await page.textContent('#modList [data-look="stars"] .x'), '×1', 'and pays ×1');
    // 2. More nights: the Later night arrow goes past 50, a dawn there opens the night `more` ahead, and lantern-night stays at 50.
    await page.click('#modList [data-look="more"] button[data-dir="1"]'); await page.click('#modList [data-look="more"] button[data-dir="1"]');
    assert.equal(await key('lantern:set:look_more'), '2', 'More nights at +2');
    await page.click('#modes .back'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
    await page.click('#more'); assert.equal(await page.textContent('#play'), 'Play night 51', 'the arrow goes past 50');
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'night 51');
    assert.equal(await page.evaluate(() => window.lanternSim().stage), 51, 'night 51 is played');
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 99; s.bonus = 1000; }); await until(page, () => window.lanternState().screen === 'card', 'dawn on night 51', 15000);
    assert.equal(await page.textContent('#go'), 'Play night 53', 'the next night is two ahead');
    assert.deepEqual([await key('lantern-beyond'), await key('lantern-night')], ['53', '50'], 'lantern-beyond holds it; lantern-night stays at 50');
    assert.equal(await page.locator('#dareRow:not([hidden])').count(), 0, 'no dare from a night past 50');
    // 3. A dawn that opens a look names it in one line and Try it puts it on.
    const nine = { ...base0, 'lantern-night': '10' }; for (let n = 1; n <= 9; n++) nine[`lantern-best-${n}`] = '100';
    await open(nine); await page.click('#play'); await until(page, () => window.lanternState().playing, 'night 10');
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 99; s.bonus = 1000; }); await until(page, () => window.lanternState().screen === 'card', 'dawn on night 10', 15000);
    assert.equal(await page.textContent('#modeNewText'), 'New at this dawn: Boat trail: Sparks, Ribbon.', 'the dawn card names the trail');
    await page.click('#modeNewGo'); await until(page, () => window.lanternState().screen === 'modes', 'Try it opens Modifiers');
    assert.equal(await key('lantern:set:look_trail'), 'ribbon', 'Try it puts the trail on');
    // 4. Every graphics and menu knob at its extreme, at 360x640 and 414x774, in English and Turkish: the game loads, a run starts and
    // ends, the pause button is reachable, and the reset button is upright, in view, on top, and puts them back.
    const extreme = { 'lantern:set:look_colour': 'invert', 'lantern:set:look_wire': 'on', 'lantern:set:look_pixel': 'x16', 'lantern:set:look_flip': 'turned', 'lantern:set:look_giant': 'x4', 'lantern:set:look_tiles': 'x1.3', 'lantern:set:look_menuflip': 'on', 'lantern:set:look_font': 'hand', 'lantern:set:look_title': 'backwards', 'lantern:set:look_palette': 'ink' };
    for (const [width, height] of [[360, 640], [414, 774]]) for (const lang of ['en', 'tr']) {
      await page.setViewportSize({ width, height });
      await open({ ...owner, ...extreme }, `?lang=${lang}`);
      const at = `${width}x${height} ${lang}`;
      // Round twenty: the reset is an icon (its svg is what a tap hits) and its words are its label.
      const reset = async () => page.evaluate(() => { const b = document.getElementById('weird'), r = b.getBoundingClientRect(), cs = getComputedStyle(b), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { shown: !b.hidden && r.width > 0, inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, upright: cs.transform === 'none' && cs.filter === 'none', onTop: b.contains(hit), tall: r.height >= 44, text: b.getAttribute('aria-label') }; });
      const r0 = await reset();
      assert.deepEqual({ ...r0, text: undefined }, { shown: true, inView: true, upright: true, onTop: true, tall: true, text: undefined }, `the reset button on the menu (${at}, ${JSON.stringify(r0)})`);
      assert.equal(r0.text, lang === 'tr' ? 'Tuhaflıkları sıfırla' : 'Reset the weird stuff', `its words (${at})`);
      await page.click('#play'); await until(page, () => window.lanternState().playing, `a run with every weird knob (${at})`);
      assert.equal(await page.locator('#weird:not([hidden])').count(), 0, `no reset button while the run plays (${at})`);
      await page.click('#pause'); await until(page, () => window.lanternState().paused, `pause is reachable (${at})`);
      const r1 = await reset(); assert.ok(r1.shown && r1.inView && r1.onTop, `the reset button on the pause card (${at}, ${JSON.stringify(r1)})`);
      await page.click('#go'); await until(page, () => window.lanternState().playing && !window.lanternState().paused, `the run goes on (${at})`);
      await page.evaluate(() => { const s = window.lanternSim(); Object.assign(s, { safe: 600, rocks: [] }); s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, `the run ends (${at})`, 15000);
      await page.click('#weird');
      const back = await page.evaluate(() => ({ set: ['colour', 'wire', 'pixel', 'flip', 'giant', 'tiles', 'menuflip', 'font', 'title', 'palette'].map(id => localStorage.getItem(`lantern:set:look_${id}`)), flip: document.body.dataset.menuflip, filter: document.getElementById('c').style.filter, transform: document.getElementById('c').style.transform, hidden: document.getElementById('weird').hidden }));
      assert.deepEqual(back, { set: ['x1', 'off', 'x1', 'x1', 'x1', 'x1', 'off', 'x1', 'x1', 'x1'], flip: 'off', filter: '', transform: '', hidden: true }, `the reset button puts them back (${at})`);
    }
    await page.setViewportSize(size0);
    // 5. Today's river takes none of it: with every weird knob at its extreme the river is drawn plain, and the menu has them back after.
    await open({ ...owner, ...extreme, 'lantern-intro': '["daily"]' });
    await page.click('#daily'); await page.click('#dayStartGo'); await until(page, () => window.lanternState().playing && window.lanternState().daily, "today's run");
    const plain = () => page.evaluate(() => [document.getElementById('c').style.filter, document.getElementById('c').style.transform]);
    assert.deepEqual(await plain(), ['', ''], "today's river is drawn plain");
    await page.evaluate(() => { const s = window.lanternSim(); Object.assign(s, { safe: 600, rocks: [] }); s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, "today's run ends", 15000);
    await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
    assert.deepEqual(await plain(), ['invert(1) hue-rotate(180deg)', 'rotate(180deg)'].map((v, i) => i ? v : 'grayscale(1) contrast(1.5) invert(1) hue-rotate(180deg)'), 'the menu has the looks back');
    // 6. A blind player: "A reload mid-tutorial does not resume". A lesson reached is kept; a reload offers the practice again and Yes starts
    // at that lesson. Finishing or skipping clears it.
    await page.goto(`${base}/lantern/?lang=en`); await page.waitForLoadState('networkidle');
    await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, { ...base0, 'lantern-tutor-at': '2' });
    await page.goto(`${base}/lantern/?lang=en`); await until(page, () => window.lanternState?.().screen === 'tutor', 'the practice is offered again');
    assert.equal(await page.textContent('#tutor h2'), 'Pick up the practice where you left it?', 'it says where');
    await page.click('#tutorYes'); await until(page, () => window.lanternState().playing && window.lanternState().tutor === 2, 'the practice starts at lesson 3');
    await page.click('#pause'); await until(page, () => window.lanternState().paused, 'the practice paused');
    await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'menu', 'Menu leaves the practice');
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern-tutor-at')), '0', 'leaving it for the menu lets the lesson go');
    await page.evaluate(() => localStorage.setItem('lantern-tutor-at', '3'));
    await page.goto(`${base}/lantern/?lang=en`); await until(page, () => window.lanternState?.().screen === 'tutor', 'offered again');
    await page.keyboard.press('Escape'); await until(page, () => window.lanternState().screen === 'menu', 'Escape goes on');
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern-tutor-at')), '0', 'and lets it go');
    await page.goto(`${base}/lantern/?lang=en`); await until(page, () => window.lanternState?.().screen === 'menu', 'with nothing kept, the menu');
    assert.deepEqual(errors, [], 'no page errors');
  },
  async 'lantern round eighteen'(page) {
    // Round eighteen-A (NOTES.md, "Round eighteen-A"). Owner: "The stats are just more modifiers, no? ... should we turn those into ones
    // that discount the earned embers?". The shop sells no stat; a save that bought stats keeps them for good under lantern-stats-free,
    // its knobs start on those steps, and they cost no embers. Each part fails on origin/main 100014a6 (no lantern-stats-free, a stat
    // shop, a stat goal on results, no Preview, no dimmed buttons).
    const base0 = { 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'notes.k': 'check', 'lantern-howto-seen': '1', 'lantern-music': '0', 'lantern-name': 'Ada', 'lantern:set:howto': '0' };
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.route('**/lab-api/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: route.request().method() === 'POST' ? '{"ok":true,"place":1,"rows":[]}' : '{"rows":[]}' }));
    const open = async (entries, query = '?lang=en') => {
      await page.goto(`${base}/lantern/?lang=en`); await page.waitForLoadState('networkidle');
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/${query}`); await until(page, () => window.lanternState?.().screen, 'the page'); await page.waitForLoadState('networkidle');
    };
    const menuUp = () => until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    const key = k => page.evaluate(k => localStorage.getItem(k), k);
    const lose = async () => { await page.evaluate(() => { const s = window.lanternSim(); Object.assign(s, { safe: 600, rocks: [] }); s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the result card', 15000); };
    // 1. A night-50 save with Hearts 2 and Calm 2 waiting: the grant is written once, the knobs start on those steps, and they pay ×1.
    const owner = { ...base0, 'lantern-night': '50', 'lantern-stats': '{"hearts":2,"calm":2}', 'lantern-stats-paid': '20' };
    await open(owner); await menuUp();
    assert.deepEqual(JSON.parse(await key('lantern-stats-free') ?? 'null'), { hearts: 2, calm: 2 }, 'the bought stats are kept for good');
    assert.equal(await key('lantern-stats'), owner['lantern-stats'], 'lantern-stats is left as it was');
    assert.deepEqual([await key('lantern:set:knob_oneheart'), await key('lantern:set:knob_pace')], ['4', 'c2'], 'Hearts and River speed start on the bought steps');
    assert.equal(await page.textContent('#modesNow'), '2 on · embers ×1', 'the bought steps cost no embers');
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a night with the grant');
    const run = await page.evaluate(() => { const s = window.lanternSim(); return { hearts: s.st.hearts, calm: s.st.calm, reward: s.reward }; });
    assert.deepEqual(run, { hearts: 2, calm: 2, reward: 1 }, 'the night rides the bought stats at ×1');
    // A step the player moves off stays off: the grant sets the knobs once.
    await page.evaluate(() => localStorage.setItem('lantern:set:knob_pace', 'x1')); await page.goto(`${base}/lantern/?lang=en`); await menuUp();
    assert.equal(await key('lantern:set:knob_pace'), 'x1', 'a later visit leaves the knob where the player put it');
    // 2. The shop sells no stat and points to Modifiers.
    await page.click('#toShop'); await until(page, () => window.lanternState().screen === 'shop', 'the shop');
    assert.equal(await page.locator('#packs [data-stat]').count(), 0, 'no stat for sale');
    // Round twenty-two (owner: "Remove the stats notice in shop and from How it works"): the shop no longer carries it.
    assert.equal(await page.locator('#statsToModes').count(), 0, 'no stats notice in the shop');
    assert.doesNotMatch(await page.textContent('#packs'), /Stats are|The stats you bought/, 'the shop does not talk about stats');
    // 3. A new player: the Modifiers tile says Preview, and the easy steps are open before night 4.
    await open({ ...base0, 'lantern-night': '1' }); await menuUp();
    assert.equal(await key('lantern-stats-free'), null, 'no grant without bought stats');
    assert.equal(await page.textContent('#modesNow'), 'Preview: easy steps now, the rest from dawn on night 4', 'the tile says Preview');
    await page.click('#toModes'); await until(page, () => window.lanternState().screen === 'modes', 'Modifiers');
    const rows = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#modList .modRow')].map(r => [r.dataset.mod, !r.classList.contains('shut') && Boolean(r.querySelector('.stepper'))])));
    assert.ok(['oneheart', 'pace', 'flame', 'field', 'reach'].every(id => rows[id]) && rows.gale === false, `the five stat knobs are open on night 1 and Gale is not (${JSON.stringify(rows)})`);
    // 4. Today's river: its result names no stat to buy, and its run takes no grant.
    await open({ ...owner, 'lantern-intro': '["daily"]' }); await menuUp();
    await page.click('#daily'); await page.click('#dayStartGo'); await until(page, () => window.lanternState().playing && window.lanternState().daily, "today's run");
    assert.equal(await page.evaluate(() => window.lanternSim().reward), 1, "today's river pays ×1");
    await lose();
    assert.doesNotMatch(await page.textContent('#card'), /for your next run|Hearts \+1/, "today's result advertises no stat");
    // 5. The result card dims its buttons while a tap would be dropped, then lights them.
    assert.equal(await page.locator('#card.settling').count(), 1, 'the buttons are dimmed at first');
    await sleep(700); assert.equal(await page.locator('#card.settling').count(), 0, 'and lit once a tap counts');
    assert.deepEqual(errors, [], 'no page errors');
  },
  async 'lantern round seventeen'(page) {
    // Round seventeen (NOTES.md, "Round seventeen"). Owner: "Make most of the knobs, with default being x1.0 and it going both extremes",
    // "Multiplayer should be an early unlock, but difficulty modifiers and experiments can come later", a meta knob unlocked late; and a
    // blind phone player's notes. Each part fails on origin/main bef12156 (no knob_* keys, no steppers, no Bare night, no #modBar, all
    // modifiers open at the first dawn, a still boat under Gale, a 1 px gap over the boat).
    const base0 = { 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'notes.k': 'check', 'lantern-howto-seen': '1', 'lantern-music': '0', 'lantern-name': 'Ada', 'lantern:set:howto': '0' };
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.route('**/lab-api/board/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: route.request().method() === 'POST' ? '{"ok":true,"place":1,"rows":[]}' : '{"rows":[]}' }));
    const open = async (entries, query = '?lang=en') => {
      await page.goto(`${base}/lantern/?lang=en`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/${query}`); await until(page, () => window.lanternState?.().screen, 'the page');
    };
    const menuUp = () => until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    const key = k => page.evaluate(k => localStorage.getItem(k), k);
    const size0 = page.viewportSize() ?? { width: 390, height: 844 };
    // 1. A round-sixteen save with Tide on shows Tide at its old step (×1 strength); turned off, it stays off after a reload.
    await open({ ...base0, 'lantern-night': '12', 'lantern:set:mod_tide': '1' }); await menuUp();
    await page.click('#toModes'); await until(page, () => window.lanternState().screen === 'modes', 'Modifiers');
    assert.equal(await page.getAttribute('#modList [data-mod="tide"]', 'data-step'), 'x1', 'an old save keeps its step');
    assert.equal(await key('lantern:set:knob_tide~def'), 'x1', 'the old step is kept as the default, once');
    assert.equal(await key('lantern:set:knob_gale~def'), 'x1', 'a knob that was off starts at ×1');
    for (let i = 0; i < 2; i++) await page.click('#modList [data-mod="tide"] button[data-dir="-1"]');
    assert.deepEqual([await key('lantern:set:knob_tide'), await key('lantern:set:mod_tide')], ['off', '0'], 'turned off');
    await page.reload(); await menuUp(); await page.click('#toModes');
    assert.equal(await page.getAttribute('#modList [data-mod="tide"]', 'data-step'), 'off', 'off stays off after a reload');
    assert.equal(await page.locator('#modList [data-mod] .stepper').count(), 14, 'fourteen knobs have a stepper (round eighteen-A added Force field and Ember reach, eighteen-B Boulders); Spark and Duet keep On/Off');
    // 2. Surprise me: two or three open knobs away from ×1, never Bare night, that go together and pay ×0.7 to ×2.5.
    for (let i = 0; i < 5; i++) {
      await page.click('#modsSurprise');
      const p = await page.evaluate(async () => { const M = await import('./mods/index.js?v=8'), on = [...document.querySelectorAll('#modList .modRow.on')].map(r => r.dataset.mod); return { on, x: M.reward(Object.fromEntries(on.map(id => [id, document.querySelector(`[data-mod="${id}"]`).dataset.step]))), total: document.getElementById('modTotal').textContent }; });
      assert.ok(p.on.length >= 2 && p.on.length <= 3 && !p.on.includes('bare') && p.x >= 0.7 && p.x <= 2.5 && p.total.endsWith(`×${p.x}`), `a fair surprise (${JSON.stringify(p)})`);
    }
    // 3. The bar stays in view at the top of the sheet as it scrolls. Round twenty (owner: "The selected options up top is also too much,
    // delete; just show a color coded multiplication result"): it holds the total alone; the night's numbers stay in the night card.
    await page.setViewportSize({ width: 360, height: 640 });
    const bar = await page.evaluate(() => new Promise(done => { const d = document.querySelector('#modes > div'); d.scrollTop = d.scrollHeight; setTimeout(() => { const b = document.getElementById('modBar').getBoundingClientRect(); done({ top: Math.round(b.top), bottom: b.bottom, total: document.getElementById('modTotal').textContent }); }, 200); }));
    assert.ok(bar.top >= 0 && bar.bottom < 200 && /^×\d/.test(bar.total), `the bar stays at the top (${JSON.stringify(bar)})`);
    await page.setViewportSize(size0);
    // 4. Unlocks by dawn: with two dawns, Race and Pass the Flame are open, Endless says dawn 3, the Modifiers tile says dawn 4, a knob
    // row says its own dawn, and a tap on a locked row says what opens it. A save that had something open keeps it (part 1).
    await open({ ...base0, 'lantern-night': '3', 'lantern-best-1': '100', 'lantern-best-2': '100', 'lantern-open-before': '[]' }); await menuUp();
    const locks = await page.evaluate(() => ({ race: document.querySelector('[data-mode="race"]').disabled, flame: document.querySelector('[data-mode="flame"]').disabled, endless: document.getElementById('endless').closest('.opt').textContent, tile: document.getElementById('modesNow').textContent }));
    assert.deepEqual([locks.race, locks.flame, /night 3/.test(locks.endless), locks.tile], [false, false, true, 'Preview: easy steps now, the rest from dawn on night 4'], `unlocks by dawn (round eighteen-A: Preview) (${JSON.stringify(locks)})`);
    const box = await page.evaluate(() => { const r = document.getElementById('endless').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await page.mouse.click(...box); await until(page, () => /night 3/.test(document.getElementById('say').textContent), 'a locked row says what opens it');
    await page.click('#toModes'); assert.match(await page.textContent('#modList [data-mod="ice"] .why'), /Opens at dawn on night 8/);
    // 5. Bare night 3: the HUD is not seen but is still read; the outline setting is not touched; the result card shows.
    await open({ ...base0, 'lantern-night': '12', 'lantern:set:knob_bare': '3' }); await menuUp();
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a bare night');
    await sleep(300);
    const bare = await page.evaluate(() => ({ data: document.body.dataset.bare, op: getComputedStyle(document.getElementById('hearts')).opacity, label: document.getElementById('hearts').getAttribute('aria-label').length > 3, outline: localStorage.getItem('lantern:set:outline') }));
    assert.deepEqual(bare, { data: '3', op: '0', label: true, outline: null }, 'Bare night hides, never removes');
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 0; s.hearts = 1; s.shield = 0; s.field = 0; s.x = 5; });
    await until(page, () => window.lanternState().screen === 'card', 'the result card shows', 15000);
    assert.equal(await page.evaluate(() => document.body.dataset.bare), '0', 'everything is back at the card');
    // 6. Wind at 30%: with no input the boat drifts (a blind phone player: it held still for 8 s).
    await open({ ...base0, 'lantern-night': '12', 'lantern:set:knob_gale': 'g30' }); await menuUp();
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a windy night');
    const xs = []; for (let i = 0; i < 12; i++) { xs.push(await page.evaluate(() => { const s = window.lanternSim(); s.hearts = 9; s.safe = 9; return s.x; })); await sleep(200); }
    assert.ok(Math.max(...xs) - Math.min(...xs) > 0.03, `an idle boat drifts in the wind (${xs.map(v => v.toFixed(3))})`);
    // 7. The dare menu at 360x640 in Turkish (More pressed): Settings clears the boat by at least 12 px.
    await page.setViewportSize({ width: 360, height: 640 });
    const seed = parseInt('k2j9x', 36);
    await open({ ...base0, 'lantern-night': '50', 'lantern-best-50': '96', 'lantern-rebirths': '2', 'lantern-stats': '{"hearts":1,"barrier":1,"calm":1,"wick":1,"pull":1}', 'lantern-dare-done': JSON.stringify({ k: `${seed}.99999.1.AlexandertheWide`, n: 100000, seed, extra: 1 }) }, '?lang=tr&dare=k2j9x.99999.1.AlexandertheWide');
    await until(page, () => window.lanternState?.().screen === 'menu', 'menu'); await page.click('#moreOptions');
    const gap = await page.evaluate(() => { const { unit, row } = window.lanternState(); return innerHeight * row - unit * 0.09 - document.getElementById('toSettings').getBoundingClientRect().bottom; });
    assert.ok(gap >= 12, `Settings clears the boat by ${gap.toFixed(1)} px`);
    await page.setViewportSize(size0);
    // 7b. A round-sixteen save past its first dawn (night 3, no lantern-open-before) keeps every modifier round sixteen had open, though
    // the new schedule opens Thin ice at dawn 8 and Spark at 9; the list is kept once under lantern-open-before.
    await open({ ...base0, 'lantern-night': '3' }); await menuUp();
    const kept = JSON.parse(await key('lantern-open-before') ?? 'null');
    assert.ok(Array.isArray(kept) && ['mods', 'tide', 'spark', 'duet', 'gale', 'moonless', 'drought', 'oneheart', 'restless', 'ice', 'skittish'].every(id => kept.includes(id)), `the old save's list is kept (${JSON.stringify(kept)})`);
    await page.click('#toModes'); await until(page, () => window.lanternState().screen === 'modes', 'Modifiers');
    assert.deepEqual(await page.$$eval('#modList .modRow.shut', rows => rows.map(r => r.dataset.mod).sort()), ['bare', 'boulders'], 'only the new knobs wait for their dawn (round eighteen-A: River speed and Flame life open their easy steps; round eighteen-B: Boulders at 14)');
    // 8. The owner's night-50 runs: Tide takes rocks out of its channel, and the night card and Tide's row say how many.
    await open({ ...base0, 'lantern-night': '50', 'lantern:set:knob_tide': 'x1' }); await menuUp();
    await page.click('#toModes'); await until(page, () => window.lanternState().screen === 'modes', 'Modifiers');
    assert.match(await page.textContent('#modList [data-mod="tide"] .nums'), /Rocks on the river −\d+%/, "Tide's row gives the rock figure");
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('#ncRows dt')].find(dt => /Rock rows/.test(dt.textContent))?.nextElementSibling.classList.contains('up')), 'the night card marks the rock rows as changed');
    // 9. A finger that drifts a few pixels on a list button still presses it (the browser took it for a scroll: pointercancel, no click);
    // a long drag stays a scroll. Events are made by hand, as the browser sends them during a scroll.
    const drift = (sel, dy) => page.evaluate(([sel, dy]) => {
      const b = document.querySelector(sel), r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const touchAt = (type, yy) => { const e = new Event(type, { bubbles: true }), t = [{ clientX: x, clientY: yy }]; Object.defineProperty(e, type === 'touchend' ? 'changedTouches' : 'touches', { value: t }); if (type === 'touchend') Object.defineProperty(e, 'touches', { value: [] }); return e; };
      b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 7, clientX: x, clientY: y }));
      b.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerType: 'touch', pointerId: 7, clientX: x, clientY: y }));
      b.dispatchEvent(touchAt('touchmove', y + dy)); b.dispatchEvent(touchAt('touchend', y + dy));
    }, [sel, dy]);
    await drift('#modList [data-mod="ice"] button[data-dir="1"]', 6);
    assert.equal(await page.getAttribute('#modList [data-mod="ice"]', 'data-step'), 's0.2', 'a 6 px drift still presses harder');
    await drift('#modList [data-mod="ice"] button[data-dir="1"]', 40);
    assert.equal(await page.getAttribute('#modList [data-mod="ice"]', 'data-step'), 's0.2', 'a 40 px drag is a scroll, not a press');
    assert.deepEqual(errors, [], 'no page errors');
  },
  async 'lantern round sixteen'(page) {
    // Round sixteen (NOTES.md, "Round sixteen"). Owner: "Keep these game modes, but make them on par with the main game as if they're just
    // light addons on top ... Tide, Spark, Duet", then "Separate shop and that from multiplayer" and an honest bottom on every sheet. Each
    // part fails on origin/main 706aebdc, which has no #ownGroup, no Modifiers sheet (#modList, #ncRows) and no lantern:set:mod_* keys.
    const returning = { 'lantern-night': '12', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'notes.k': 'check', 'lantern-howto-seen': '1', 'lantern-music': '0', 'lantern-name': 'Ada' };
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.route('**/lab-api/board/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: route.request().method() === 'POST' ? '{"ok":true,"place":1,"rows":[]}' : '{"rows":[]}' }));
    const open = async (entries = returning, query = '?lang=en') => {
      await page.goto(`${base}/lantern/?lang=en`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/${query}`); await until(page, () => window.lanternState?.().screen, 'the page');
    };
    const menuUp = () => until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    const key = k => page.evaluate(k => localStorage.getItem(k), k);
    const size0 = page.viewportSize() ?? { width: 390, height: 844 };
    // 1. The menu: Multiplayer (Race, Pass the Flame) and Your nights (Shop, Modifiers) are two bounded groups that do not overlap. Menu B
    // is gone: ?menu=b shows the same menu.
    for (const q of ['?lang=en', '?lang=en&menu=b']) {
      await open(returning, q); await menuUp();
      const g = await page.evaluate(() => {
        const box = id => document.getElementById(id)?.getBoundingClientRect(), inside = (sel, id) => Boolean(document.getElementById(id)?.querySelector(sel)), a = box('multiGroup'), b = box('ownGroup');
        return { multi: inside('[data-mode="race"]', 'multiGroup') && inside('[data-mode="flame"]', 'multiGroup'), own: inside('#toShop', 'ownGroup') && inside('#toModes', 'ownGroup'), apart: Boolean(a && b) && (a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left), head: document.getElementById('ownHead')?.textContent, tile: document.querySelector('#toModes b')?.textContent, menuB: document.querySelectorAll('.menuB').length };
      });
      assert.deepEqual(g, { multi: true, own: true, apart: true, head: 'Your nights', tile: 'Modifiers', menuB: 0 }, `${q}: the menu's two groups`);
    }
    // 2. The sheet: three groups; every row has its name, its multiplier, a one-line rule, its numbers and an On/Off button.
    await page.click('#toModes'); await until(page, () => window.lanternState().screen === 'modes', 'Modifiers');
    // Round seventeen: four groups (What you see, Bare night, is the fourth); a knob has a stepper, a switch (Spark, Duet) an On/Off button.
    // Round eighteen-B: this save is past dawn 10, so Looks is the fifth (the beyond group waits for night 50).
    assert.equal(await page.locator('#modList .modGroup').count(), 5, 'five groups');
    const rows = await page.$$eval('#modList .modRow', rs => rs.map(r => ({ id: r.dataset.mod, rule: (r.querySelector('small:not(.nums):not(.why)')?.textContent ?? '').length > 10, x: /^×\d/.test(r.querySelector('.x')?.textContent ?? ''), btn: r.querySelector('.stepper') ? r.querySelectorAll('.stepper button').length === 2 : r.querySelector('button')?.textContent === 'Off' })));
    assert.ok(rows.length >= 8 && rows.every(r => r.rule && r.x && r.btn), `every row has its rule and its control (${JSON.stringify(rows)})`);
    // 3. A press saves lantern:set:mod_<id>; a clashing modifier turns the other off; the total multiplies.
    const harder = id => page.click(`#modList [data-mod="${id}"] button[data-dir="1"]`), easier = id => page.click(`#modList [data-mod="${id}"] button[data-dir="-1"]`);
    await harder('tide'); await harder('tide'); await harder('gale'); await harder('gale'); // round seventeen: knobs; these are round sixteen's steps
    assert.deepEqual([await key('lantern:set:mod_tide'), await key('lantern:set:mod_gale')], ['1', '1'], 'the stack is saved');
    const x = await page.evaluate(async () => (await import('./mods/index.js?v=8')).reward(['tide', 'gale']));
    // Round twenty: the bar shows the multiplier alone (the owner: "The selected options up top is also too much, delete").
    assert.equal(await page.textContent('#modTotal'), `×${x}`, 'the total shows the multiplier');
    await page.click('#modList [data-mod="spark"] button'); await easier('moonless'); await harder('moonless'); await harder('moonless');
    assert.deepEqual([await key('lantern:set:mod_spark'), await key('lantern:set:mod_moonless')], ['0', '1'], 'Moonless turns Spark off');
    await easier('moonless');
    // 4. The night card: its numbers are Mods.nightCard's, which the node test holds to the sim.
    const nc = await page.evaluate(async () => { const M = await import('./mods/index.js?v=8'), c = M.nightCard(12, ['tide', 'gale'], window.lanternState().stats); return { speed: c.speed[0].toFixed(2), reward: `×${c.reward}`, dds: [...document.querySelectorAll('#ncRows dd')].map(d => d.textContent), head: document.getElementById('ncHead').textContent }; });
    assert.ok(nc.dds.length >= 10 && /of night 1/.test(nc.dds[0]) && nc.dds[1].includes(nc.speed) && nc.dds.at(-1) === nc.reward && /12/.test(nc.head), `the night card reads the sim (${JSON.stringify(nc)})`);
    // 5. Honest bottoms at five sizes: a sheet that fits shows no cue and no box behind Back; one that scrolls says so until its end.
    for (const [width, height] of [[360, 640], [390, 844], [414, 774], [844, 390], [1280, 800]]) {
      await page.setViewportSize({ width, height }); await open(); await menuUp();
      for (const go of ['#toModes', '#toShop', '#toSettings', '#toBoard']) {
        await page.click(go); await sleep(350);
        const h = await page.evaluate(() => {
          const d = document.querySelector('.screen.on > div'), row = d.querySelector(':scope > p:has(> .back)'), cue = () => (row ? getComputedStyle(row, '::before').content : 'none'), scrolls = d.scrollHeight > d.clientHeight + 1;
          const top = { fits: d.classList.contains('fits'), below: d.classList.contains('below'), cue: cue() }; d.scrollTop = d.scrollHeight;
          // A scroll event clears the cue. A fixed 200 ms read failed once on WebKit in CI (2026-12-22), so wait for it, up to 3 s.
          const read = () => ({ id: d.parentElement.id, scrolls, top, end: { below: d.classList.contains('below'), cue: cue(), left: d.scrollHeight - d.scrollTop - d.clientHeight } }), t0 = performance.now();
          return new Promise(done => { const look = () => { const r = read(), waited = performance.now() - t0; if (waited >= 200 && (!r.end.below || waited > 3000)) done(r); else setTimeout(look, 50); }; look(); });
        });
        const label = `${h.id} ${width}x${height}`;
        if (h.scrolls) assert.ok(!h.top.fits && h.top.below && /More below/.test(h.top.cue) && !h.end.below && !/More below/.test(h.end.cue), `${label}: it scrolls and says so until its end (${JSON.stringify(h)})`);
        else assert.ok(h.top.fits && !h.top.below && !/More below/.test(h.top.cue), `${label}: it fits, with no cue (${JSON.stringify(h)})`);
        await page.keyboard.press('Escape'); await menuUp();
      }
    }
    await page.setViewportSize(size0);
    // 6. ?mode=tide opens the menu with Tide on; ?mode=tide&old=1 still opens the old page.
    await open(returning, '?lang=en&mode=tide'); await menuUp();
    assert.equal(await key('lantern:set:mod_tide'), '1', '?mode=tide turns Tide on'); assert.match(await page.textContent('#modesNow'), /^1 on · embers ×/);
    await open(returning, '?lang=en&mode=tide&old=1'); await until(page, () => window.lanternState().screen === 'mode' && window.lanternMode()?.id === 'tide', 'the old Tide card');
    // 7. A stacked night: the HUD shows the stack, the result line and the parts name the multiplier, the record names the stack, and the
    // dare link carries it to a friend whose own modifiers are off.
    await open({ ...returning, 'lantern:set:mod_tide': '1', 'lantern:set:mod_gale': '1', 'hf-lab-send-localhost': '1' }); await menuUp();
    const from = labSent(page).length;
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a stacked night');
    assert.deepEqual(await page.evaluate(() => window.lanternSim().mods), ['tide', 'gale'], 'the run carries the stack');
    assert.equal(await page.textContent('#modHud'), `Embers ×${x}`, 'the HUD shows the multiplier');
    await until(page, () => window.lanternState().progress > 0.002, 'the boat moves', 5000);
    await page.evaluate(() => { const s = window.lanternSim(), goal = (s.y + (s.bonus || 0)) / window.lanternState().progress; s.bonus = 0.3 * goal - s.y; s.taken = 40; s.safe = 0; s.hearts = 1; s.shield = 0; s.field = 0; s.x = 5; });
    await until(page, () => window.lanternState().screen === 'card', 'the night ends', 15000);
    // Round twenty-two (changed on purpose): the stack shows as chips (#runChips), not as words in the result line.
    assert.deepEqual(await page.$$eval('#runChips:not([hidden]) .kchip', cs => cs.map(c => c.classList.contains('total') ? c.textContent : 'knob')), ['knob', 'knob', `×${x}`], 'the result card names the stack as chips, its total last');
    assert.match(await page.textContent('#bankParts'), new RegExp(`for modifiers ×${x}`), 'the parts show the multiplier'); // round seventeen: Tide x1 with Wind 30% pays under ×1, so 40 embers (10 can round to the same) show the part
    for (let i = 0; i < 60 && !labSent(page).slice(from).some(r => r.game === 'lantern' && r.kind === 'run'); i++) await sleep(100);
    const rec = labSent(page).slice(from).find(r => r.game === 'lantern' && r.kind === 'run');
    assert.ok(rec && rec.data.start.mods === 'tide+gale' && rec.data.start.reward === x && rec.data.start.mod_tide === '1', `the record: ${JSON.stringify(rec?.data.start)}`);
    await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('none'); } }, configurable: true }); });
    await page.click('#dareSend'); await until(page, () => !document.getElementById('dareUrl').hidden, 'the dare link');
    const url = await page.inputValue('#dareUrl'); assert.match(url, /[?&]knobs=0233(&|$)/, `the dare link carries Tide and Gale (${url})`); // round seventeen: knobs=, old mods= links still open
    await open(returning, url.slice(url.indexOf('?'))); await until(page, () => !document.getElementById('dareCard').hidden, 'the dare');
    await page.click('#dareGo'); await until(page, () => window.lanternState().playing, 'the dare starts');
    assert.deepEqual(await page.evaluate(() => window.lanternSim().mods), ['tide', 'gale'], 'the dare plays the same stack');
    assert.deepEqual(errors, [], 'no page errors');
  },
  async 'lantern round fifteen'(page) {
    // The owner's round-fifteen words (NOTES.md, "Round fifteen"): a new menu, one Settings page, a mute button, no Light button, How to play
    // for a newcomer, stats back on a won night, a reason on every refused press, one boat for Today's river. Each part failed on the build
    // before the round.
    const returning = { 'lantern-night': '8', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'lantern-best-endless': '5', 'notes.k': 'check', 'lantern-howto-seen': '1', 'lantern-music': '0' };
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.route('**/lab-api/board/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: route.request().method() === 'POST' ? '{"ok":true,"place":1,"rows":[]}' : '{"rows":[]}' }));
    const open = async (entries = returning, query = '?lang=en') => {
      await page.goto(`${base}/lantern/?lang=en`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/${query}`); await until(page, () => window.lanternState?.().screen, 'the page');
    };
    const screen = () => page.evaluate(() => window.lanternState().screen);
    const menuUp = () => until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    const key = k => page.evaluate(k => localStorage.getItem(k), k);
    const size0 = page.viewportSize() ?? { width: 390, height: 844 };
    // 1. The menu: every entry on it, none behind a scroll, each 44 px or more and uncovered, in both layouts at five sizes. Tower climb and
    // Game mode are gone; Endless, Today's river, Race and Pass the Flame are on it; the music button left for a mute button.
    const SIZES = [[360, 640], [390, 844], [844, 390], [1280, 800], [414, 774]];
    for (const q of ['?lang=en']) for (const [width, height] of SIZES) { // round sixteen: menu B (?menu=b) is gone
      await page.setViewportSize({ width, height }); await open(returning, q); await menuUp(); await sleep(300);
      const got = await page.evaluate(() => {
        const box = document.getElementById('menuContent'), doc = document.scrollingElement, out = [];
        if (doc.scrollHeight > doc.clientHeight + 1) out.push(`the page scrolls (${doc.scrollHeight} > ${doc.clientHeight})`);
        if (box.scrollHeight > box.clientHeight + 1) out.push(`the menu scrolls (${box.scrollHeight} > ${box.clientHeight})`);
        for (const el of [...box.querySelectorAll('button')].filter(el => el.getClientRects().length)) {
          const r = el.getBoundingClientRect(), name = el.id || el.dataset.mode || el.textContent.trim().slice(0, 16);
          if (r.height < 44 - 0.5) out.push(`${name} is ${Math.round(r.height)} px tall`);
          if (r.top < 0 || r.bottom > innerHeight + 0.5 || r.left < 0 || r.right > innerWidth + 0.5) out.push(`${name} is off the screen`);
          else if (!el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) out.push(`${name} is covered`);
        }
        const seen = sel => Boolean(document.querySelector(sel)?.getClientRects().length);
        const entries = ['#play', '#endless', '#daily', '[data-mode="race"]', '[data-mode="flame"]', '#toShop', '#toModes', '#toBoard', '#toSettings', '#toTutor', '#mute', '#menuLanguage'].filter(sel => !seen(sel));
        const gone = ['#tower', '#anew', '#menu button.music', '#pulseBtn'].filter(seen);
        const rg = document.createRange(); rg.selectNodeContents(document.querySelector('#menu h1')); const ti = rg.getBoundingClientRect(), co = document.getElementById('menuCorner').getBoundingClientRect();
        if (ti.left < co.right && co.left < ti.right && ti.top < co.bottom && co.top < ti.bottom) out.push('the title runs under the sound and language buttons');
        return { out, entries, gone, gameMode: /Game mode/i.test(document.getElementById('menu').innerText), experiments: document.querySelector('#toModes b')?.textContent };
      });
      const label = `${q} ${width}x${height}`;
      assert.deepEqual(got.out, [], `${label}: the menu fits`); assert.deepEqual(got.entries, [], `${label}: every entry is on the menu`);
      assert.deepEqual(got.gone, [], `${label}: Tower climb, New climb, the music button and the Light button are gone`);
      assert.equal(got.gameMode, false, `${label}: no Game mode entry`); assert.equal(got.experiments, 'Modifiers', `${label}: Modifiers (Experiments until round sixteen)`);
    }
    await page.setViewportSize(size0);
    // 2. Experiments holds Tide, Spark and Duet; a locked one says what opens it. Round sixteen: the Modifiers sheet holds them, shut
    // before the first dawn, and its tile says when they open.
    await open({ ...returning, 'lantern-night': '1' }); await menuUp(); await page.click('#toModes'); await until(page, () => window.lanternState().screen === 'modes', 'Modifiers');
    const exp = await page.evaluate(() => [...document.querySelectorAll('#modList [data-mod]')].filter(b => b.getClientRects().length).map(b => b.dataset.mod));
    assert.ok(['tide', 'spark', 'duet'].every(id => exp.includes(id)), `Modifiers holds Tide, Spark and Duet (${exp})`);
    assert.equal(await page.textContent('#modesNow'), 'Preview: easy steps now, the rest from dawn on night 4', 'the Modifiers tile says Preview and when the rest opens (round eighteen-A)');
    // 3. Mute: one press silences every sound (the master gain to 0), is kept under lantern:set:sound, holds after a reload; a second press
    // brings it back.
    await open(); await menuUp(); await page.click('h1'); await sleep(300);
    await page.click('#mute'); await sleep(200);
    let snd = await page.evaluate(() => window.lanternSound());
    assert.equal(snd.on, false, 'mute: sound off'); assert.ok(snd.master === 0 || snd.master === null, `mute: the master gain is 0 (${snd.master})`);
    assert.ok(snd.ctx === null || snd.ctx === 'suspended' || snd.ctx === 'closed', `mute: the audio context is not running (${snd.ctx})`);
    assert.equal(await key('lantern:set:sound'), '0', 'mute is kept'); assert.equal(await page.getAttribute('#mute', 'aria-pressed'), 'true', 'the mute button is pressed');
    await page.reload(); await menuUp(); await page.click('h1'); await sleep(300);
    snd = await page.evaluate(() => window.lanternSound());
    assert.equal(snd.on, false, 'mute holds after a reload'); assert.ok(snd.master === 0 || snd.master === null, `after a reload the master gain is 0 (${snd.master})`);
    await page.click('#mute'); await sleep(300); snd = await page.evaluate(() => window.lanternSound());
    assert.equal(snd.on, true, 'unmute: sound on'); assert.equal(await key('lantern:set:sound'), '1', 'unmute is kept'); assert.ok(snd.master === 1 || snd.master === null, `unmute: the master gain is 1 (${snd.master})`);
    // 4. Music off in Settings stops the menu's loop.
    await page.evaluate(() => localStorage.setItem('lantern-music', '1')); await page.reload(); await menuUp(); await page.click('h1'); await sleep(400);
    await page.click('#toSettings'); await until(page, () => window.lanternState().screen === 'settings', 'Settings');
    await page.click('#setRows [data-setting="music"] [data-value="0"]'); await sleep(200);
    assert.equal((await page.evaluate(() => window.lanternSound())).menu, false, 'Music off stops the menu loop');
    // 5. Settings is one page: no River, After a lost heart, Ice look or More settings; Credits is in it; Steering feel is on Controls.
    const rows = await page.evaluate(() => [...document.querySelectorAll('#settings [data-setting]')].map(p => p.dataset.setting));
    assert.deepEqual(rows, ['lamp', 'outline', 'music', 'sound', 'haptics', 'howto'], 'the Settings rows');
    assert.equal(await page.locator('#setMore').count(), 0, 'no More settings'); assert.ok(await page.isVisible('#toCredits'), 'Credits is in Settings');
    await page.click('#toView'); await until(page, () => window.lanternState().screen === 'controls', 'Controls');
    assert.ok(await page.isVisible('#ctlRows [data-setting="gain"]'), 'Steering feel is on Controls');
    // The bottom is honest at each size: no fade over content that fits, and content that does not fit scrolls to Back.
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height }); await open(returning); await menuUp(); await page.click('#toSettings');
      await until(page, () => window.lanternState().screen === 'settings', 'Settings'); await sleep(300);
      const bottom = await page.evaluate(() => {
        const box = document.querySelector('#settings > div'), tall = box.scrollHeight > box.clientHeight + 1, scrolls = ['auto', 'scroll'].includes(getComputedStyle(box).overflowY);
        box.scrollTop = box.scrollHeight; const back = box.querySelector('.setBack .back').getBoundingClientRect();
        return { tall, fits: box.classList.contains('fits'), scrolls, backIn: back.bottom <= innerHeight + 0.5 && back.top >= 0 };
      });
      assert.equal(bottom.fits, !bottom.tall, `${width}x${height}: Settings marks fit only when it fits (${JSON.stringify(bottom)})`);
      assert.ok(!bottom.tall || bottom.scrolls, `${width}x${height}: Settings scrolls when it is tall`); assert.ok(bottom.backIn, `${width}x${height}: Back is reachable`);
    }
    await page.setViewportSize(size0);
    // 6. A newcomer starts in How to play; Escape leaves it for good; the Settings row brings it back.
    await open({}); await until(page, () => window.lanternState().screen === 'tutor', 'a newcomer starts in How to play');
    assert.equal(await key('lantern-howto-seen'), '1', 'How to play is marked seen'); assert.equal(await key('lantern:set:howto~def'), null, 'the setting keeps no default');
    await page.keyboard.press('Escape'); await menuUp(); await page.reload(); await sleep(500); assert.equal(await screen(), 'menu', 'How to play shows once');
    await page.click('#toSettings'); await page.click('#setRows [data-setting="howto"] [data-value="1"]'); await page.reload(); await until(page, () => window.lanternState().screen === 'tutor', 'the setting brings How to play back');
    // 7. No Light button in a run.
    await open(); await menuUp(); await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run');
    assert.equal(await page.locator('#pulseBtn').count(), 0, 'no Light button in a run');
    // 8. Later night at the last night, and at the last open one, says why.
    await open({ ...returning, 'lantern-night': String(50) }); await menuUp(); await page.evaluate(() => { while (document.getElementById('more').getAttribute('aria-disabled') !== 'true' && !document.getElementById('more').disabled) document.getElementById('more').click(); });
    await page.click('#more', { force: true }); assert.equal(await page.textContent('#nightWhy'), 'Night 50 is the last night.', 'Later night at night 50 says why');
    await open({ ...returning, 'lantern-night': '3' }); await menuUp(); await page.evaluate(() => { while (document.getElementById('more').getAttribute('aria-disabled') !== 'true' && !document.getElementById('more').disabled) document.getElementById('more').click(); });
    await page.click('#more', { force: true }); assert.equal(await page.textContent('#nightWhy'), 'Reach dawn on night 3 to open night 4.', 'a locked Later night says what opens it');
    // 9. The shop: a buy without the embers says how many more.
    await open({ ...returning, 'lantern-bank': '0' }); await menuUp(); await page.click('#toShop'); await until(page, () => window.lanternState().screen === 'shop', 'the shop');
    await page.evaluate(() => document.querySelector('#packs [data-pack]').click()); await sleep(200);
    assert.match(await page.textContent('#got'), /Not enough embers/, 'a short buy says why (round eighteen-A: a pack, as the shop sells no stat)');
    // 10 and 11 (stats that come back after a dawn, buying the same stats again) went with the stat shop in round eighteen-A; 'lantern round eighteen' checks the grant.
    // 12. Spark: the near-rock label for every player, with no setting to find. Before, it showed only when no sound ran; here the sound
    // context reports running and the label must still name the rock.
    assert.equal(await page.locator('#settings [data-setting="sparkLabel"]').count(), 0, 'no Spark label setting');
    const loud = await page.context().browser().newContext({ viewport: size0 });
    try {
      await loud.addInitScript(() => { const A = window.AudioContext || window.webkitAudioContext; if (A) Object.defineProperty(A.prototype, 'state', { get: () => 'running', configurable: true }); });
      await loud.route('**/lab-api/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[]}' }));
      const q = await loud.newPage();
      await q.goto(`${base}/lantern/?lang=en`); await q.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, returning);
      await q.goto(`${base}/lantern/?mode=spark&old=1&lang=en`); await until(q, () => window.lanternState?.().screen === 'mode' && window.lanternMode(), 'Spark');
      await q.click('#modePlay'); await until(q, () => window.lanternState().screen === 'play' && window.lanternState().playing, 'a Spark run with its sound running');
      await q.evaluate(() => { window.__near = setInterval(() => { const e = window.lanternSpark(); if (!e || e.s.over) return; const s = e.s; s.safe = 1e9; s.rocks = [{ x: s.x - 0.1, x0: s.x - 0.1, y: s.y + 0.1, y0: s.y + 0.1, rad: 0.03, kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false }]; }, 30); });
      await until(q, () => /Rock left/.test(document.getElementById('sparkNear')?.textContent ?? ''), 'a near rock is named while the sound runs', 4000);
    } finally { await loud.close(); }
    // 13. ?daily=1 opens Today's river; from 2026-12-10 everyone races the same boat, and personal stats stay in the save.
    await open({ ...returning, 'lantern-stats': '{"calm":2}' }, '?daily=1&lang=en'); await until(page, () => window.lanternState().screen === 'dayStart', '?daily=1 opens Today\'s river');
    await page.clock.setFixedTime(Date.parse('2026-12-11T12:00:00Z'));
    await open({ ...returning, 'lantern-stats': '{"calm":2}' }, '?daily=1&lang=en'); await until(page, () => window.lanternState().screen === 'dayStart', 'Today\'s river');
    assert.match(await page.textContent('#dayStartBoat'), /same boat/, 'the card says everyone races the same boat'); assert.ok(await page.isVisible('#dayStartBoat'), 'the boat line shows');
    await page.click('#dayStartGo'); await until(page, () => window.lanternState().playing, 'a daily run'); await sleep(300);
    const st = await page.evaluate(() => window.lanternSim().st);
    assert.deepEqual([st.hearts, st.calm, st.pull], [1, 1, 1], `the daily run rides the shared boat, not the shop's calm 2 (${JSON.stringify(st)})`);
    await page.evaluate(() => { const s = window.lanternSim(); Object.assign(s, { light: 0.0001, warm: 0, hearts: 0, extra: 30, safe: 0 }); s.y += 1; });
    await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the daily run ends', 20000);
    assert.equal(await key('lantern-stats'), '{"calm":2}', 'personal stats are left in the save');
    assert.deepEqual(errors, [], 'no page errors');
  },
  async 'lantern round fourteen'(page) {
    // The thirteenth blind pair (2026-12-03, a phone at 390x844 and a keyboard-only desktop; NOTES.md, "Round fourteen"): each part failed
    // on the build before the round. Difficulty is untouched.
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'lantern:set:river': 'classic', 'lantern-music': '0', 'notes.k': 'check', 'lantern-pulsed': '1', 'lantern-best-endless': '5', 'lantern:set:outline': '1' };
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    let boardDown = false;
    await page.route('**/lab-api/board/**', route => {
      if (boardDown) { page.context().faults.request(route.request(), 401); return route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"down"}' }); }
      return route.fulfill({ status: 200, contentType: 'application/json', body: route.request().method() === 'POST' ? '{"ok":true,"place":1,"rows":[]}' : '{"rows":[]}' });
    });
    const open = async (entries = returning, query = '') => {
      await page.goto(`${base}/lantern/`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/${query}`); await until(page, () => window.lanternState?.().screen, 'the page');
    };
    const menuUp = () => until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    const focused = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
    const end = () => page.evaluate(async () => {
      const g = window.lanternSpark?.(), s = g?.s ?? window.lanternSim();
      // Spark relights the flame every tick. Cross this night's finish on
      // the next step instead of waiting for a random collision (seed 91109040).
      if (g?.s && window.lanternMode()?.id === 'spark') {
        const { GOAL } = await import('/lantern/sim.js?v=27');
        s.bonus = g.cf.length * GOAL - s.y;
        return;
      }
      Object.assign(s, { light: 0.0001, warm: 0, hearts: 0, extra: 30, safe: 0 }); s.y += 1;
    });
    const ended = what => until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, what, 20000);
    // 1. Menu on a mode's end screen goes to Lantern's menu: it went back two history entries, to the page before Lantern (about:blank).
    for (const id of ['tide', 'spark', 'duet', 'endless', 'tower']) {
      await open(id === 'tower' ? { ...returning, 'lantern-night': '8' } : returning, id === 'endless' || id === 'tower' ? '' : `?mode=${id}&old=1&lang=en`);
      // Round fifteen: Endless is on the menu; Tower is retired, so its row is unhidden for the check.
      if (id === 'endless' || id === 'tower') { await menuUp(); if (id === 'tower') { await page.click('#toModes'); await page.evaluate(RETIRED_ROW); } await page.click(`#${id}`); } else { await until(page, () => window.lanternMode()?.id, id); await page.click('#modePlay'); }
      await until(page, () => window.lanternState().playing, `a ${id} run`); await sleep(300); await end();
      try { await ended(`the ${id} run ends`); }
      catch (error) {
        if (id === 'spark') {
          const info = await within(page.evaluate(sparkSnapshot), 1000, 'Spark diagnostics').catch(e => e.message);
          error.message += ` — Spark ${JSON.stringify(info)}`;
        }
        throw error;
      }
      await sleep(400);
      await page.evaluate(() => { window.__r14 = 1; });
      await page.click(await page.isVisible('#toHome') ? '#toHome' : '#toMenu'); await sleep(900);
      assert.equal(await page.evaluate(() => window.__r14 ?? 'the page left'), 1, `${id}: Menu stays on Lantern (${page.url()})`);
      assert.equal(await page.evaluate(() => window.lanternState().screen), 'menu', `${id}: Menu opens the menu`);
      // 4. Focus after Menu: the primary Play button.
      assert.equal(await focused(), 'play', `${id}: focus on Play after Menu`);
    }
    // Race (a fake room, as in round thirteen) and Pass the Flame (its own Menu button after a leg).
    await page.addInitScript(() => {
      if (!location.search.includes('mode=race')) return;
      const all = window.raceSockets = [];
      window.WebSocket = class { static OPEN = 1;
        constructor(url) { this.url = url; this.readyState = 0; this.sent = []; all.push(this); queueMicrotask(() => { this.readyState = 1; this.onopen?.(); }); }
        send(text) { this.sent.push(JSON.parse(text)); } close() { this.readyState = 3; } };
    });
    const serve = m => page.evaluate(m => window.raceSockets.at(-1).onmessage({ data: JSON.stringify(m) }), m);
    await open(returning, '?mode=race&room=SOLO&lang=en'); await until(page, () => window.lanternMode()?.id === 'race', 'Race');
    await page.click('#raceQuick'); await until(page, () => window.raceSockets?.at(-1)?.sent.length, 'hi');
    await serve({ t: 'you', id: 2, peers: [], round: null }); await page.click('#raceReady');
    await serve({ t: 'roster', ids: [2] }); await serve({ t: 'round', seed: 4242, start: await page.evaluate(() => Date.now() + 1200) });
    await until(page, () => window.lanternMode().phase === 'race', 'a race', 8000);
    await page.keyboard.press('p'); await until(page, () => window.lanternState().screen === 'card', 'retired'); await sleep(400);
    await page.evaluate(() => { window.__r14 = 1; }); await page.click(await page.isVisible('#toHome') ? '#toHome' : '#toMenu'); await sleep(900);
    assert.equal(await page.evaluate(() => window.__r14 ?? 'the page left'), 1, `race: Menu stays on Lantern (${page.url()})`);
    await open(returning, '?mode=flame&lang=en'); await until(page, () => window.lanternMode()?.id === 'flame' && document.getElementById('flameGear')?.getClientRects().length, 'the relay');
    await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('ArrowRight'); await until(page, () => window.lanternMode().playing, 'a leg', 8000); await sleep(300);
    await page.evaluate(() => window.lanternFlame.warp(90, 'idle')); await until(page, () => document.getElementById('flameMenu')?.getClientRects().length, 'the relay\'s Menu', 20000); await sleep(400);
    await page.evaluate(() => { window.__r14 = 1; }); await page.click('#flameMenu'); await sleep(900);
    assert.equal(await page.evaluate(() => window.__r14 ?? 'the page left'), 1, `flame: Menu stays on Lantern (${page.url()})`);
    assert.equal(await page.evaluate(() => window.lanternState().screen), 'menu', 'flame: Menu opens the menu');
    // 4. Escape from the Lantern Tide card lands on Play.
    await open(returning, '?mode=tide&old=1&lang=en'); await until(page, () => window.lanternState().screen === 'mode' && window.lanternMode()?.id === 'tide', 'the Tide card'); await sleep(300);
    await page.keyboard.press('Escape'); await menuUp(); await sleep(200); assert.equal(await focused(), 'play', 'Escape from the Tide card: focus on Play');
    // 4. The first screen starts on Play, never on a name field.
    await open(); await menuUp(); await sleep(300);
    assert.equal(await focused(), 'play', 'the menu starts on Play');
    // 3. A run starts on the river, so Enter and Space do not pause it; P still does.
    await page.keyboard.press('Enter'); await until(page, () => window.lanternState().playing, 'Enter on Play starts a run');
    await page.evaluate(() => { window.lanternSim().safe = 1e9; });
    assert.equal(await focused(), 'c', 'the run starts on the river');
    await page.keyboard.press('Enter'); await page.keyboard.press(' '); await sleep(300);
    assert.equal(await page.evaluate(() => window.lanternState().paused), false, 'Enter and Space do not pause');
    // 2. The world's rims are drawn on the river only: a far rock reads with its rim in the run and not behind the pause card; a rock under
    // the pause button fades the button rather than draw a second ring beside it.
    const ROCK = { kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false };
    const far = () => page.evaluate(async ROCK => {
      const s = window.lanternSim(), c = document.getElementById('c'), unit = Math.min(c.width, c.height * 0.62), left = (c.width - unit) / 2;
      Object.assign(s, { safe: 9999, embers: [], next: Infinity }); const rock = { ...ROCK, x: 0.5, x0: 0.5, y: s.y + 1.25, y0: s.y + 1.25, rad: 0.05 }; s.rocks = [rock];
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      const x = Math.round(left + rock.x * unit), y = Math.round(c.height * window.lanternState().row - (rock.y - s.y) * unit), r = Math.round(0.05 * unit * 1.25);
      const px = c.getContext('2d').getImageData(x - r, y - r, 2 * r, 2 * r).data; let top = 0;
      for (let i = 0; i < px.length; i += 4) top = Math.max(top, 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
      return Math.round(top);
    }, ROCK);
    const inRun = await far(); await page.keyboard.press('p'); await until(page, () => window.lanternState().paused, 'P pauses'); await sleep(300);
    const behindCard = await far();
    assert.ok(inRun >= 90 && inRun - behindCard >= 50, `a far rock's rim shows in the run and not behind the pause card (${inRun} against ${behindCard})`);
    await page.click('#go'); await until(page, () => window.lanternState().playing && !window.lanternState().paused && !window.lanternState().resuming, 'Go on', 4000);
    const pauseFade = await page.evaluate(async ROCK => {
      const s = window.lanternSim(), c = document.getElementById('c'), dpr = c.width / innerWidth, unit = Math.min(c.width, c.height * 0.62), left = (c.width - unit) / 2;
      const b = document.getElementById('pause').getBoundingClientRect(), cx = (b.left + b.right) / 2 * dpr, cy = (b.top + b.bottom) / 2 * dpr, rock = { ...ROCK, x: (cx - left) / unit, x0: (cx - left) / unit, rad: 0.03 };
      s.rocks = [rock]; const stop = performance.now() + 900;
      await new Promise(done => { const hold = () => { rock.y = rock.y0 = s.y + (c.height * window.lanternState().row - cy) / unit; if (performance.now() < stop) requestAnimationFrame(hold); else done(); }; hold(); });
      const on = document.getElementById('pause').classList.contains('see'); s.rocks = []; await new Promise(done => setTimeout(done, 700));
      return [on, document.getElementById('pause').classList.contains('see')];
    }, ROCK);
    assert.deepEqual(pauseFade, [true, false], 'a rock under the pause button fades it, and it comes back');
    // 15. A change of window size pauses the run and the card says why.
    const size0 = page.viewportSize() ?? { width: 390, height: 844 };
    await page.setViewportSize({ width: size0.width + 40, height: size0.height }); await until(page, () => window.lanternState().paused, 'a resize pauses');
    assert.equal(await page.textContent('#title'), 'Paused: the window changed size', 'the pause card says why');
    await page.setViewportSize(size0); await sleep(200);
    // 6. The ember headline agrees with its parts: embers kept from a run left at the pause card are in both.
    await page.evaluate(() => { window.lanternSim().taken = 3; }); await page.click('#toMenu'); await menuUp();
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'the next run');
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 1e9; s.taken = 1; }); await sleep(200); await end(); await ended('the run ends'); await sleep(300);
    const sumOf = () => {
      const head = document.getElementById('sub').textContent.match(/([+−])(\d+) embers?/), parts = document.getElementById('bankParts').textContent.split(' · ').filter(Boolean);
      const n = p => { const m = p.match(/^([+−]?)(\d+)/); return m ? (m[1] === '−' ? -1 : 1) * Number(m[2]) : NaN; };
      return { head: head ? (head[1] === '−' ? -1 : 1) * Number(head[2]) : null, parts, sum: parts.reduce((a, p) => a + n(p), 0) };
    };
    const sums = await page.evaluate(sumOf);
    assert.ok(sums.parts.some(p => /run you left/.test(p)), `the parts name the run left at the pause card (${sums.parts.join(' · ')})`);
    assert.equal(sums.head, sums.sum, `the headline is the sum of its parts (${JSON.stringify(sums)})`);
    // The same in Duet, which banks half of what the rope catches.
    await open(returning, '?mode=duet&old=1&lang=en'); await until(page, () => window.lanternMode()?.id === 'duet', 'Duet'); await page.click('#modePlay');
    await until(page, () => window.lanternState().playing, 'a Duet run'); await page.evaluate(() => { window.lanternSim().taken = 6; }); await page.keyboard.press('p');
    await until(page, () => window.lanternState().paused, 'Duet paused'); await page.click('#toMenu'); await until(page, () => window.lanternState().screen === 'mode', 'the Duet card');
    await page.click('#modePlay'); await until(page, () => window.lanternState().playing, 'the next Duet run');
    await page.evaluate(() => { window.lanternSim().taken = 4; }); await sleep(200); await end(); await ended('the Duet run ends'); await sleep(300);
    const duet = await page.evaluate(sumOf);
    assert.ok(duet.parts.length > 1, `Duet lists its parts (${JSON.stringify(duet)})`); assert.equal(duet.head, duet.sum, `Duet: the headline is the sum of its parts (${JSON.stringify(duet)})`);
    // 14. A finger that slid far past the bank steers back at once: the overshoot is not kept (the boat sat in the reeds). Chromium only:
    // it alone takes raw touch moves here.
    if (page.context().browser().browserType().name() === 'chromium') {
      await open({ ...returning, 'lantern:set:river': 'gentle' }); await menuUp(); await page.click('#play'); await until(page, () => window.lanternState().playing, 'a gentle run'); await sleep(800);
      await page.evaluate(() => { const s = window.lanternSim(); s.safe = 1e9; s.rocks = []; s.next = Infinity; });
      const cdp = await page.context().newCDPSession(page), y = Math.round((page.viewportSize()?.height ?? 844) * 0.7), touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
      const at = () => page.evaluate(() => window.lanternState().x - window.lanternCentre());
      await touch('touchStart', 200); for (let x = 200; x >= 0; x -= 10) { await touch('touchMove', x); await sleep(16); }
      await sleep(600); const pressed = await at();
      for (let x = 0; x <= 60; x += 10) { await touch('touchMove', x); await sleep(16); }
      await sleep(500); const back = await at(); await touch('touchEnd'); await cdp.detach();
      assert.ok(pressed < -0.1 && back - pressed > 0.05, `a slide back from past the bank moves the boat off it (${pressed.toFixed(3)} -> ${back.toFixed(3)} from the centre)`);
      await page.keyboard.press('p'); await until(page, () => window.lanternState().paused, 'paused');
    }
    // 4. "No" on the name prompt and Details on the recording notice keep focus on the page.
    await open({ ...returning, 'hf-lab-send-localhost': '1' }); await menuUp();
    const details = page.locator('#recordMenu button.brief');
    if (await details.count() && await details.isVisible()) { await details.click(); assert.equal(await page.evaluate(() => document.activeElement?.type), 'checkbox', 'Details moves focus to the recording switch'); }
    else assert.fail('the brief notice with Details shows for a returning player');
    await page.click('#endless'); await until(page, () => window.lanternState().playing, 'an endless run');
    await sleep(300); await end(); await ended('the endless run ends'); await sleep(400);
    // 11. An endless score says what the number is.
    assert.match(await page.textContent('#title'), /^(Scored \d+ points|\d+ points, new personal best!)$/, 'the endless title names its number');
    if (await page.isVisible('#askNo')) { await page.click('#askNo'); assert.equal(await focused(), 'go', '"No" on the name prompt moves focus to Play again'); }
    else assert.fail('the name prompt shows after an endless run');
    // 5. The share tick shows on the Leaderboard while the board is down and the player does not share, and it works both ways.
    await open({ ...returning, 'lantern-name': 'Rio' }); await menuUp(); boardDown = true;
    await page.click('#toBoard'); await sleep(1200);
    assert.equal(await page.isVisible('#shareRow'), true, 'the share tick shows with the board down and sharing off');
    await page.check('#share'); await until(page, () => localStorage.getItem('lantern-share') === '1', 'ticking shares');
    await page.uncheck('#share'); await until(page, () => !localStorage.getItem('lantern-share'), 'unticking stops sharing');
    assert.equal(await page.isVisible('#shareRow'), true, 'and the tick stays to choose again');
    boardDown = false;
    // 11. A card that fits has no dark box behind Back.
    await open(returning, '?daily=1'); await until(page, () => window.lanternState().screen === 'dayStart', 'today\'s river card'); await sleep(300);
    assert.equal(await page.evaluate(() => { const back = document.querySelector('#dayStart p:has(> .back)'); const box = getComputedStyle(back); return box.backgroundColor === 'rgba(0, 0, 0, 0)' && box.boxShadow === 'none'; }), true, 'no panel behind Back on a card that fits');
    // 8 and 12. Settings' second page names the way back, and the new ice look is a setting with its own key.
    // Round fifteen: one Settings page, and ice is always jagged (owner: "Jagged ice"); a saved 'round' is kept but not offered.
    await open({ ...returning, 'lantern:set:ice': 'round' }); await menuUp(); await page.click('#toSettings');
    assert.ok(!(await page.$('#setMore')) && !(await page.$('[data-setting="ice"]')), 'one Settings page, with no ice row');
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern:set:ice')), 'round', 'lantern:set:ice is kept');
    // 15. Spark on its side: the opening line stops short of the spark button.
    await page.setViewportSize({ width: 844, height: 390 });
    await open(returning, '?mode=spark&old=1&lang=en'); await until(page, () => window.lanternMode()?.id === 'spark', 'Spark'); await page.click('#modePlay');
    await until(page, () => window.lanternState().playing && Number(getComputedStyle(document.getElementById('say')).opacity) > 0.5, 'Spark\'s opening line');
    const [say, btn] = await page.evaluate(() => ['say', 'sparkBtn'].map(id => document.getElementById(id).getBoundingClientRect().toJSON()));
    assert.ok(say.right <= btn.left || say.bottom <= btn.top, `the line clears the spark button (${Math.round(say.right)} > ${Math.round(btn.left)})`);
    await page.setViewportSize(size0);
    assert.deepEqual(errors, [], 'no page error');
  },
  async 'lantern round thirteen'(page) {
    // The code review of 2026-12-02 (NOTES.md, "Round thirteen"): each part failed on the build before the round. Difficulty is untouched.
    const returning = { 'lantern-night': '5', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'lantern:set:river': 'classic', 'lantern-music': '0', 'notes.k': 'check', 'lantern-pulsed': '1', 'hf-lab-send-localhost': '1' };
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; window.__ctxs = []; const W = class extends A { constructor(...a) { super(...a); window.__ctxs.push(this); } }; window.AudioContext = W; window.webkitAudioContext = W; });
    const posts = []; let boardDown = false;
    await page.route('**/lab-api/board/**', route => {
      const r = route.request(); if (r.method() === 'POST') posts.push(r.postDataJSON());
      if (boardDown) { page.context().faults.request(r, 401); return route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"down"}' }); }
      return route.fulfill({ status: 200, contentType: 'application/json', body: r.method() === 'POST' ? '{"ok":true,"place":1,"rows":[]}' : '{"rows":[]}' });
    });
    const open = async (p, entries = returning, query = '') => {
      await p.goto(`${base}/lantern/`);
      await p.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await p.goto(`${base}/lantern/${query}`);
    };
    const menuUp = p => until(p, () => window.lanternState?.().screen === 'menu', 'menu');
    const id = 'r13-board-id-abcdefghijklmnop';
    // 1. F1: a second tab that stops sharing stops this tab's sends too, even for a run that started while it shared.
    await open(page, { ...returning, 'lantern-share': '1', 'lantern-board-id': id, 'lantern-name': 'Rio' }); await menuUp(page);
    await page.click('#toBoard'); await until(page, () => !document.getElementById('boardPlay').hidden, 'the endless river is open');
    await page.click('#boardPlay'); await until(page, () => window.lanternState().playing, 'an endless run'); await sleep(400);
    const other = await page.context().newPage();
    await other.goto(`${base}/lantern/`); await other.evaluate(() => { localStorage.setItem('lantern-share', ''); localStorage.setItem('lantern-board-id', ''); }); await other.close();
    const sentBefore = posts.filter(b => b.s !== undefined || b.m !== undefined).length;
    await page.evaluate(() => { const s = window.lanternSim(); s.extra = 30; s.light = 0.0001; s.warm = 0; s.y += 2; });
    await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the endless run ends'); await sleep(800);
    assert.equal(posts.filter(b => b.s !== undefined || b.m !== undefined).length, sentBefore, 'no score and no distance after another tab stopped sharing');
    // 2. F5: with the shared board down, a sharing player still sees the tick, so sharing can be stopped.
    await open(page, { ...returning, 'lantern-share': '1', 'lantern-board-id': id, 'lantern-name': 'Rio' }); await menuUp(page);
    boardDown = true;
    const n = (await page.evaluate(() => window.lanternState().asked)); await page.click('#toBoard'); await until(page, n => window.lanternState().asked > n, 'the board was asked', 9000, n);
    assert.equal(await page.isVisible('#shareRow'), true, 'the share tick shows while the board is down'); assert.equal(await page.isChecked('#share'), true);
    boardDown = false;
    // 3. F2 and F3: a deep link to today's river or to a race room shows the recording notice and its switch on its own first card, and
    // a room's code is never in a button's words (the recording keeps a pressed button's aria-label or text).
    await open(page, { 'hf-lab-send-localhost': '1' }, '?daily=1');
    await until(page, () => window.lanternState?.().screen === 'dayStart', 'today\'s river card');
    assert.equal(await page.isVisible('#recordDay .lab-notice'), true, 'the recording notice is on today\'s river card'); assert.equal(await page.locator('#recordDay input[type=checkbox]').count(), 1, 'with its switch');
    const size0 = page.viewportSize(), reach = sel => page.evaluate(sel => { const b = document.querySelector(sel); b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }, sel);
    for (const size of [{ width: 360, height: 640 }, { width: 844, height: 390 }]) { await page.setViewportSize(size); await sleep(200); assert.ok(await reach('#dayStartGo'), `${size.width}x${size.height}: Start can be reached with the notice on the card`); }
    if (size0) await page.setViewportSize(size0);
    await open(page, { 'hf-lab-send-localhost': '1' }, '?mode=race&room=KITE');
    await until(page, () => window.lanternState?.().screen === 'mode' && window.lanternMode()?.id === 'race', 'the race room link');
    assert.equal(await page.isVisible('#recordMode .lab-notice'), true, 'the recording notice is on the race card'); assert.equal(await page.locator('#recordMode input[type=checkbox]').count(), 1, 'with its switch');
    const words = await page.evaluate(() => [...document.querySelectorAll('button')].map(b => b.getAttribute('aria-label') || b.textContent).join(' | '));
    assert.doesNotMatch(words, /KITE/, 'no button names the room'); assert.equal(await page.textContent('#raceLinkedRoom'), 'Room KITE', 'the code is on its own line');
    for (const size of [{ width: 360, height: 640 }, { width: 844, height: 390 }]) { await page.setViewportSize(size); await sleep(200); assert.ok(await reach('#raceQuick'), `${size.width}x${size.height}: Join can be reached with the notice on the card`); }
    if (size0) await page.setViewportSize(size0);
    // 4. F10: the chip and quiet notice styles start a run.
    for (const style of ['b', 'quiet']) {
      const was = errors.length; await open(page, returning, `?notice=${style}`); await menuUp(page);
      await page.evaluate(() => document.getElementById('play').click()); await until(page, () => window.lanternState().playing, `a run with ?notice=${style}`);
      assert.deepEqual(errors.slice(was), [], `?notice=${style}: no page error`);
    }
    // 5. F9: the shop takes another tab's bank before it writes, so no tab spends embers it no longer has.
    await open(page, { ...returning, 'lantern-bank': '40' }); await menuUp(page); await page.click('#toShop'); await until(page, () => window.lanternState().screen === 'shop', 'shop');
    const tab = await page.context().newPage(); await tab.goto(`${base}/lantern/`); await tab.evaluate(() => localStorage.setItem('lantern-bank', '5')); await tab.close();
    await until(page, () => document.getElementById('bank2').textContent === '5', 'the shop shows the other tab\'s bank');
    // Round fifteen: short buttons are aria-disabled, so a press can say why.
    assert.equal(await page.locator('#packs [data-pack]:not([disabled]):not([aria-disabled="true"])').count(), 0, 'nothing is affordable at 5');
    await page.evaluate(() => { localStorage.setItem('lantern-bank', '57'); const b = document.querySelector('#packs [data-pack]:not([disabled])'); b.removeAttribute('aria-disabled'); b.click(); });
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern-bank')), '7', 'a pack takes 50 from the saved 57, not from the 5 the shop last drew (round eighteen-A: a pack, as the shop sells no stat)');
    // 6. F22 and F24: the relay's settings close on Escape and give focus back; its language button names a language.
    await open(page, returning, '?mode=flame&lang=en'); await until(page, () => window.lanternState?.().screen === 'mode' && window.lanternMode()?.id === 'flame', 'the relay');
    await until(page, () => document.getElementById('flameGear')?.getClientRects().length, 'the relay\'s settings button');
    assert.doesNotMatch(await page.evaluate(() => document.getElementById('flameLang').textContent + ' ' + document.getElementById('flameLang').getAttribute('aria-label')), /langCode|switchLanguage/, 'no word key on the language button');
    await page.focus('#flameGear'); await page.keyboard.press('Enter'); await until(page, () => document.getElementById('flameSet').classList.contains('on'), 'settings open');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'flameSetClose', 'focus starts in the sheet'); assert.equal(await page.getAttribute('#flameSet', 'aria-modal'), 'true');
    await page.keyboard.press('Escape'); await sleep(200);
    assert.equal(await page.evaluate(() => document.getElementById('flameSet').classList.contains('on')), false, 'Escape closes the sheet');
    assert.equal((await page.evaluate(() => window.lanternState().screen)), 'mode', 'and only the sheet'); assert.equal(await page.evaluate(() => document.activeElement?.id), 'flameGear', 'focus goes back to the settings button');
    // 7. a11y F8, the relay: with a button focused, the arrows still steer a leg.
    await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('ArrowRight'); await until(page, () => window.lanternMode().playing, 'the leg starts from a key', 8000);
    await page.evaluate(() => document.getElementById('pause').focus()); const t0 = await page.evaluate(() => window.lanternMode().target);
    await page.keyboard.down('ArrowRight'); await sleep(700); await page.keyboard.up('ArrowRight');
    assert.ok(await page.evaluate(() => window.lanternMode().target) > t0 + 0.03, 'Right steers with the pause button focused');
    // 8. a11y F8, Spark: a run starts on the spark button; Space on Pause pauses and spends nothing; Enter on the spark button spends one.
    await open(page, returning, '?mode=spark&old=1&lang=en'); await until(page, () => window.lanternState?.().screen === 'mode' && window.lanternMode(), 'Spark');
    await page.click('#modePlay'); await until(page, () => window.lanternState().screen === 'play' && window.lanternState().playing, 'a Spark run');
    await page.evaluate(() => { window.lanternSim().safe = 1e9; });
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'sparkBtn', 'the run starts on the spark button');
    await page.evaluate(() => document.getElementById('pause').focus()); await page.keyboard.press(' '); await until(page, () => window.lanternState().paused, 'Space on Pause pauses');
    assert.equal(await page.evaluate(() => window.lanternMode().used), 0, 'and spends no spark');
    await page.keyboard.press('p'); await until(page, () => window.lanternState().playing && !window.lanternState().paused, 'P resumes', 4000);
    await page.evaluate(() => document.getElementById('sparkBtn').focus()); await page.keyboard.press('Enter'); await until(page, () => window.lanternMode().used === 1, 'Enter on the spark button strikes once');
    // 9. F23: a hidden tab holds the sound on the menu too.
    await page.keyboard.press('p'); await until(page, () => window.lanternState().paused, 'paused'); await page.click('#toMenu'); await page.click('#mode .back'); await menuUp(page);
    const ctxState = () => page.evaluate(() => (window.__ctxs ?? []).map(c => c.state));
    const hide = h => page.evaluate(h => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); }, h);
    if ((await ctxState()).length) {
      await hide(true); await sleep(300); assert.ok((await ctxState()).every(s => s !== 'running'), 'a hidden menu holds the sound');
      await hide(false); await sleep(300);
    }
    // 10. a11y F19: with no sound at all, a near rock is named by side on screen.
    const quiet = await page.context().browser().newContext({ viewport: page.viewportSize() ?? { width: 390, height: 844 } });
    try {
      await quiet.addInitScript(() => { delete window.AudioContext; delete window.webkitAudioContext; });
      await quiet.route('**/lab-api/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[]}' }));
      const q = await quiet.newPage(); await open(q, returning, '?mode=spark&old=1&lang=en'); await until(q, () => window.lanternState?.().screen === 'mode' && window.lanternMode(), 'Spark');
      await q.click('#modePlay'); await until(q, () => window.lanternState().screen === 'play' && window.lanternState().playing, 'a quiet Spark run');
      await q.evaluate(() => { window.__near = setInterval(() => { const e = window.lanternSpark(); if (!e || e.s.over) return; const s = e.s; s.safe = 1e9; s.rocks = [{ x: s.x - 0.1, x0: s.x - 0.1, y: s.y + 0.1, y0: s.y + 0.1, rad: 0.03, kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false }]; }, 30); });
      await until(q, () => /Rock left/.test(document.getElementById('sparkNear')?.textContent ?? ''), 'a near rock on the left is named', 4000);
      assert.equal(await q.getAttribute('#sparkNear', 'role'), 'status');
    } finally { await quiet.close(); }
    // 11. Race (F7, F11, F12): a room with nobody else races three bots; a boat that leaves keeps its distance; equal boats share a place.
    await page.addInitScript(() => {
      if (!location.search.includes('mode=race')) return;
      const all = window.raceSockets = [];
      window.WebSocket = class { static OPEN = 1;
        constructor(url) { this.url = url; this.readyState = 0; this.sent = []; all.push(this); queueMicrotask(() => { this.readyState = 1; this.onopen?.(); }); }
        send(text) { this.sent.push(JSON.parse(text)); } close() { this.readyState = 3; } };
    });
    const serve = m => page.evaluate(m => window.raceSockets.at(-1).onmessage({ data: JSON.stringify(m) }), m);
    await open(page, returning, '?mode=race&room=SOLO'); await until(page, () => window.lanternMode()?.id === 'race', 'Race');
    await page.click('#raceQuick'); await until(page, () => window.raceSockets?.at(-1)?.sent.length, 'hi');
    await serve({ t: 'you', id: 2, peers: [], round: null });
    // F25: with no share sheet and no clipboard, the link is in a selected field.
    await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true }); });
    await page.click('#raceShare'); await until(page, () => document.getElementById('raceLinkField'), 'the link field');
    assert.match(await page.inputValue('#raceLinkField'), /mode=race&room=SOLO/); assert.equal(await page.evaluate(() => document.activeElement?.id), 'raceLinkField', 'and it has focus');
    await page.click('#raceReady');
    await serve({ t: 'roster', ids: [2] }); await serve({ t: 'round', seed: 4242, start: await page.evaluate(() => Date.now() + 1200) });
    await until(page, () => window.lanternMode().phase === 'race', 'a room of one races', 8000);
    assert.equal((await page.evaluate(() => window.lanternMode().results)).filter(p => / · bot$/.test(p.n)).length, 3, 'three bots race a player alone in a room');
    await page.keyboard.press('p'); await until(page, () => window.lanternState().screen === 'card', 'retired');
    await page.click('#go'); await until(page, () => window.lanternMode().phase === 'lobby', 'lobby');
    await serve({ t: 'join', id: 1, n: 'Ghost' }); await serve({ t: 'roster', ids: [1, 2] }); await serve({ t: 'round', seed: 4243, start: await page.evaluate(() => Date.now() + 1200) });
    await until(page, () => window.lanternMode().phase === 'race', 'a race of two', 8000);
    assert.equal((await page.evaluate(() => window.lanternMode().results)).filter(p => / · bot$/.test(p.n)).length, 0, 'no bot races beside another player');
    await serve({ t: 'p', id: 1, x: 0, d: 60000, a: 1 }); await sleep(400); await serve({ t: 'leave', id: 1 }); await sleep(600);
    const ghost = (await page.evaluate(() => window.lanternMode().results)).find(p => p.id === 1);
    assert.ok(ghost && ghost.d >= 60000 && !ghost.a, `a boat that leaves retires where it was (${JSON.stringify(ghost)})`);
    await page.keyboard.press('p'); await until(page, () => window.lanternState().screen === 'card', 'retired again');
    for (let i = 0; i < 40 && !labSent(page).some(r => r.game === 'lantern'); i++) await sleep(100);
    assert.ok(labSent(page).some(r => r.game === 'lantern'), 'the lab recorded the races'); assert.doesNotMatch(JSON.stringify(labSent(page)), /KITE|SOLO/, 'no room code in anything the lab recorded');
    // 12. F4: a club that does not answer keeps the board id queued, and a later visit takes it off.
    let clubOk = false; const clubAsks = [];
    await page.route('**/lab-api/club/**', route => { clubAsks.push(route.request().postDataJSON()); if (!clubOk) page.context().faults.request(route.request(), 409); return clubOk ? route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }) : route.fulfill({ status: 409, contentType: 'application/json', body: '{"error":"full"}' }); });
    const clubbed = { ...returning, 'kit:clubs': JSON.stringify({ v: 1, list: [{ c: 'ABCDEFGH', k: 'abcdefghijklmnop', n: 'Crew' }] }), 'lantern-board-gone': JSON.stringify([id]) };
    await open(page, clubbed); await menuUp(page); for (let i = 0; i < 40 && !clubAsks.length; i++) await sleep(100);
    assert.deepEqual(clubAsks[0], { id, c: ['ABCDEFGH'] }, 'the queued id is taken off the clubs too'); await sleep(300);
    assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('lantern-board-gone'))), [id], 'a club that did not answer keeps the id queued');
    clubOk = true; await page.reload(); await menuUp(page);
    await until(page, () => JSON.parse(localStorage.getItem('lantern-board-gone') ?? '[]').length === 0, 'the next visit finishes the removal');
    // 13. F16: an old Spark save keeps Spark open. Round sixteen: Spark is a modifier, so its row on the Modifiers sheet is the one open.
    await open(page, { 'lantern-tutorial': '1', 'lantern-night': '1', 'lantern-hint': '1', 'lantern-spark:save': JSON.stringify({ v: 1, best: 2, stars: { 1: 1 }, played: 3 }) }); await menuUp(page);
    await page.click('#toModes'); await until(page, () => window.lanternState().screen === 'modes', 'Modifiers');
    assert.equal(await page.evaluate(() => document.querySelector('#modList [data-mod="spark"] button').disabled), false, 'Spark is open for a player with a Spark save');
    assert.equal(await page.evaluate(() => document.querySelector('#modList [data-mod="duet"] button').disabled), true, 'and Duet, never played, is still shut');
    assert.deepEqual(errors, [], 'no page error');
  },
  async 'lantern round twelve'(page) {
    // The eleventh blind pair (2026-12-01): a skeptic at 1440x900 and 412x915, and a player on an iPhone at 390x844 and 844x390. Numbers
    // as in NOTES.md, "Round twelve". Difficulty is untouched.
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'lantern:set:river': 'classic', 'lantern-music': '0', 'notes.k': 'check', 'lantern-pulsed': '1' };
    const engine = page.context().browser().browserType().name(), bad = [];
    page.on('response', r => { if (r.status() >= 400) bad.push(`${r.status()} ${new URL(r.url()).pathname}`); });
    await page.route('**/lab-api/board/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[]}' }));
    const open = async (p, lang, entries = returning) => {
      await p.goto(`${base}/lantern/?lang=${lang}`);
      await p.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await p.goto(`${base}/lantern/?lang=${lang}`);
      await until(p, () => window.lanternState?.().screen === 'menu', 'menu');
    };
    const play = async p => { await p.evaluate(() => document.getElementById('play').click()); await until(p, () => window.lanternState().playing, 'a run'); };
    const safe = p => p.evaluate(() => { Object.assign(window.lanternSim(), { safe: 600, light: 1 }); });
    // 1. Nothing that can hit the boat is hidden by the HUD (2D). Each frame, each rock or floe ahead that a HUD box covers (a box at
    // opacity 0.5 or more that is not faded) must have its rim drawn on #hudOver. Two rocks are pinned: under the words of "Dawn %" and
    // under the HUD's backdrop beside the flame bar; the rest are the river's own.
    const hidden = (p, frames) => p.evaluate(async frames => {
      const over = document.getElementById('hudOver'), og = over.getContext('2d', { willReadFrequently: true }), s = window.lanternSim();
      const boxOf = id => { const el = document.getElementById(id); if (!el) return null; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || el.classList.contains('see') || Number(cs.opacity) < 0.5) return null; let b = el.getBoundingClientRect(); if (id === 'big' && el.firstChild) { const r = document.createRange(); r.selectNodeContents(el); b = r.getBoundingClientRect(); } return b.width > 0 && b.height > 0 ? { id, b } : null; };
      const ids = ['hearts', 'fuelRow', 'hud', 'big', 'embers', 'powers', 'dawnBar', 'fuelGain', 'pause'];
      const p0 = window.lanternAt(0.5, s.y), p1 = window.lanternAt(0.6, s.y + 0.5), ux = (p1[0] - p0[0]) / 0.1, uy = (p0[1] - p1[1]) / 0.5;
      const big = document.getElementById('big'), range = document.createRange(); range.selectNodeContents(big); const bb = range.getBoundingClientRect(), hb = document.getElementById('hud').getBoundingClientRect(), fb = document.getElementById('fuelRow').getBoundingClientRect();
      const spots = [[bb.left + bb.width / 2, bb.top + bb.height / 2], [Math.min(hb.right - 6, fb.right + 8), hb.bottom - 6]];
      const pinned = s.rocks.filter(k => k.kind !== 'hidden').sort((a, b) => b.y - a.y).slice(0, spots.length);
      // Round eighteen-A: early in a run the river may hold one rock or none ahead (a seed's rows, fewer frames under load), and a lone rock
      // went to the see-through "Dawn %" spot only, so no rock was counted under the HUD. Plain rocks are added until every spot has one.
      while (pinned.length < spots.length) pinned.push({ x: 0.5, x0: 0.5, y: s.y + 1, y0: s.y + 1, rad: 0.035, kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false });
      let n = 0, under = 0; const out = [];
      for (let f = 0; f < frames && !s.over; f++) {
        pinned.forEach((k, i) => { const [x, y] = spots[i], q = window.lanternAt(0.5, s.y); k.x = k.x0 = 0.5 + (x - q[0]) / ux; k.y = k.y0 = s.y + (q[1] - y) / uy; k.a = 0; if (!s.rocks.includes(k)) s.rocks.push(k); });
        await new Promise(d => requestAnimationFrame(d));
        const boxes = ids.map(boxOf).filter(Boolean), k = over.width / innerWidth;
        for (const r of s.rocks) {
          if (r.kind === 'hidden' || r.y < s.y) continue;
          const [x, y, R] = window.lanternAt(r.x, r.y, r.rad), on = boxes.filter(({ b }) => x + R > b.left + 4 && x - R < b.right - 4 && y + R > b.top + 4 && y - R < b.bottom - 4);
          if (!on.length) continue;
          under++;
          const lo = Math.max(0, R * 0.6), hi = R * 1.6 + 8, x0 = Math.max(0, Math.floor((x - hi) * k)), y0 = Math.max(0, Math.floor((y - hi) * k)), w = Math.min(over.width - x0, Math.ceil(2 * hi * k)), h = Math.min(over.height - y0, Math.ceil(2 * hi * k));
          // The rim must show inside every box that covers the rock (round nine cleared it over Dawn %'s words).
          const lit = new Set();
          if (w > 0 && h > 0) { const d = og.getImageData(x0, y0, w, h).data; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const cx = (x0 + i) / k, cy = (y0 + j) / k, dd = Math.hypot(cx - x, cy - y); if (dd < lo || dd > hi || d[(j * w + i) * 4 + 3] <= 128) continue; for (const o of on) if (cx >= o.b.left - 1 && cx <= o.b.right + 1 && cy >= o.b.top - 1 && cy <= o.b.bottom + 1) lit.add(o.id); } }
          const rim = on.every(o => lit.has(o.id));
          if (!rim) { n++; if (out.length < 4) out.push({ f, at: [Math.round(x), Math.round(y), Math.round(R)], boxes: on.map(o => o.id), lit: [...lit] }); }
        }
      }
      return { frames, under, hidden: n, out, over: s.over, same: s === window.lanternSim(), playing: window.lanternState().playing, screen: window.lanternState().screen }; // round seventeen: a run that ended or was replaced says so
    }, frames);
    for (const size of [{ width: 360, height: 640 }, { width: 412, height: 915 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size); await open(page, 'en'); await play(page); await safe(page); await sleep(1200);
      const seen = await hidden(page, 240);
      console.log(`  ${engine} ${size.width}x${size.height}: ${seen.under} rock-frames under the HUD in ${seen.frames} frames, ${seen.hidden} hidden`);
      assert.ok(seen.under > 0 && seen.hidden === 0, `${size.width}x${size.height}: no rock under the HUD without its rim (${JSON.stringify(seen)})`);
    }
    // 1b. "+n% flame" appears over a rock. The HUD's boxes are read again only twice a second, so the label's own box was the empty one
    // until then, and a rock under its right end had no rim for up to half a second. One rock is held under that end, clear of every other box.
    for (let turn = 0; turn < 3; turn++) {
      await page.setViewportSize({ width: 412, height: 915 }); await open(page, 'en'); await play(page); await safe(page); await sleep(1200 + turn * 170);
      const label = await page.evaluate(async () => {
        const el = document.getElementById('fuelGain'), over = document.getElementById('hudOver'), og = over.getContext('2d', { willReadFrequently: true }), s = window.lanternSim();
        const was = el.textContent; el.textContent = '+20% flame'; const box = el.getBoundingClientRect(); el.textContent = was;
        const others = ['hud', 'hearts', 'fuelRow', 'embers', 'powers', 'dawnBar'].map(id => document.getElementById(id).getBoundingClientRect()).filter(b => b.width > 0);
        const p0 = window.lanternAt(0.5, s.y), p1 = window.lanternAt(0.6, s.y + 0.5), ux = (p1[0] - p0[0]) / 0.1, uy = (p0[1] - p1[1]) / 0.5;
        const R = window.lanternAt(0.5, s.y, 0.035)[2], X = box.right - 10, Y = document.getElementById('hud').getBoundingClientRect().bottom + 8 + R;
        const q = window.lanternAt(0.5, s.y), rx = 0.5 + (X - q[0]) / ux, ahead = (q[1] - Y) / uy;
        const rock = { x: rx, x0: rx, get y() { return s.y + ahead; }, set y(v) {}, get y0() { return s.y + ahead; }, set y0(v) {}, rad: 0.035, kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false };
        const rim = (X, Y) => { const k = over.width / innerWidth, x0 = Math.floor((X - R - 4) * k), y0 = Math.floor((Y - R - 4) * k), n = Math.ceil((2 * R + 8) * k), d = og.getImageData(x0, y0, n, n).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) return true; return false; };
        let on = 0, bare = 0; const text = new Set();
        for (let f = 0; f < 400 && !s.over; f++) {
          s.rocks = [rock]; rock.x = rx; // it moves with the river, so a slow frame does not carry it off
          if (f === 5) { s.light = 0.4; s.embers = [{ x: s.x, y: s.y + 0.02, got: false, kind: 'ember' }]; }
          await new Promise(d => requestAnimationFrame(d));
          if (!el.classList.contains('on')) { if (on) break; continue; }
          const [x, y] = window.lanternAt(rock.x, rock.y);
          on++; text.add(el.textContent); if (!rim(x, y)) bare++;
        }
        return { on, bare, text: [...text], alone: !others.some(b => X + R + 4 > b.left && X - R - 4 < b.right && Y + R + 4 > b.top && Y - R - 4 < b.bottom) };
      });
      console.log(`  ${engine} the flame label over a rock: ${label.bare} of ${label.on} frames without its rim${label.alone ? '' : ' (another box covers it too)'}`);
      assert.ok(label.on >= 3 && label.alone && label.bare === 0, `a rock under "+n% flame" has its rim from the label's first frame (${JSON.stringify(label)})`);
    }
    // 2. The pause card's percent is the HUD's.
    await page.setViewportSize({ width: 412, height: 915 }); await open(page, 'en'); await play(page); await safe(page); await sleep(2500);
    await page.evaluate(() => document.getElementById('pause').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await until(page, () => window.lanternState().paused, 'the pause card');
    const pct = await page.evaluate(() => [document.getElementById('big').textContent, document.getElementById('line').textContent].map(t => Number(/(\d+)\s*%|%\s*(\d+)/.exec(t)?.slice(1).find(Boolean))));
    assert.ok(Number.isFinite(pct[0]) && pct[0] === pct[1], `the pause card says the HUD's percent (${pct})`);
    // 3. "Touch anywhere but a button to go on" on a phone: a finger on the card's empty space goes on; a button does not.
    await sleep(400); const card = await page.evaluate(() => { const c = document.getElementById('card').getBoundingClientRect(); return [c.left + 8, c.top + 8]; });
    await page.touchscreen.tap(...card); await sleep(150);
    assert.ok(await page.evaluate(() => window.lanternState().resuming || !window.lanternState().paused), 'a finger on the pause card goes on');
    // 13. Night 1's line on the menu follows the steering setting (press, tilt, slide).
    for (const [steer, want] of [['press', /Press the left or right side/], ['tilt', /Tilt the phone/], ['slide', /Slide your finger/]]) {
      await open(page, 'en', { 'lantern-tutorial': '1', 'lantern-music': '0', 'lantern:set:river': 'classic', 'lantern-steer': steer, 'lantern-steer-independent': '1' });
      assert.match(await page.textContent('#about'), want, `night 1's line names ${steer} steering`);
    }
    // 14. (The light button's corner and name: the button left in round fifteen.)
    for (const view of ['2d', '3d', 'first']) {
      await open(page, 'en', { ...returning, 'lantern-view': view, 'lantern-steer': 'press', 'lantern-steer-independent': '1', 'lantern-pulsed': '' }); await play(page); await safe(page); await sleep(800);
      assert.equal(await page.locator('#pulseBtn').count(), 0, `${view}: no light button (round fifteen)`);
      if (view === 'first') { // 19. A stone that can still touch the hull but is off the first-person screen shows as a wedge at the edge.
        const marks = await page.evaluate(async () => { const s = window.lanternSim(), k = s.rocks.find(k => !k.ice && !k.kind) ?? s.rocks[0]; let m = []; for (let i = 0; i < 20; i++) { k.x = k.x0 = s.x - 0.09; k.y = k.y0 = s.y + 0.02; k.a = 0; if (!s.rocks.includes(k)) s.rocks.push(k); await new Promise(d => requestAnimationFrame(d)); m = window.lanternBeside ?? null; } return m; });
        assert.ok(Array.isArray(marks) && marks.length >= 1 && marks[0][0] < 40, `first person: a stone beside the hull shows as a wedge at the left edge (${JSON.stringify(marks)})`);
      }
    }
    // 14. First person with press steering at 360x640: the press pads' arrows are drawn (above the light button and its name until round fifteen).
    await page.setViewportSize({ width: 360, height: 640 });
    await open(page, 'en', { ...returning, 'lantern-view': 'first', 'lantern-steer': 'press', 'lantern-steer-independent': '1', 'lantern-pulsed': '' }); await play(page); await safe(page); await sleep(800);
    const arrows = await page.evaluate(() => {
      const c = document.getElementById('c'), k = c.width / innerWidth, d = c.getContext('2d').getImageData(Math.round(innerWidth * 0.82 * k), 0, Math.round(innerWidth * 0.1 * k), c.height).data, w = Math.round(innerWidth * 0.1 * k);
      let lo = Infinity, hi = -1; for (let y = Math.round(c.height / 2); y < c.height; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i + 3] > 60 && d[i] > 200 && d[i + 1] > 150 && d[i + 2] > 100 && d[i + 2] < 200) { lo = Math.min(lo, y / k); hi = Math.max(hi, y / k); } }
      return { drawn: hi >= 0, bottom: Math.round(hi), top: Math.round(lo) };
    });
    assert.ok(arrows.drawn, `first person: the press arrows are drawn (${JSON.stringify(arrows)})`);
    // 16. Sideways in 2D the menu offers 3D once; the answer is kept (lantern-side3d).
    await page.setViewportSize({ width: 844, height: 390 }); await open(page, 'en');
    assert.equal(await page.isVisible('#sideOffer'), true, 'sideways in 2D the menu offers 3D');
    await page.click('#side3dNo');
    assert.deepEqual(await page.evaluate(() => [document.getElementById('sideOffer').hidden, localStorage.getItem('lantern-side3d'), localStorage.getItem('lantern-view')]), [true, '1', null], 'Keep 2D keeps 2D and the answer');
    await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    assert.equal(await page.isVisible('#sideOffer'), false, 'the offer does not come back');
    await page.evaluate(() => localStorage.removeItem('lantern-side3d')); await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    await page.click('#side3dYes'); await until(page, () => window.lanternState().view === '3d', '3D');
    assert.deepEqual(await page.evaluate(() => [localStorage.getItem('lantern-side3d'), localStorage.getItem('lantern-view')]), ['1', '3d'], 'Try 3D sets the view setting');
    // 4. No answer of 400 or more on load or through a run's end.
    await page.setViewportSize({ width: 412, height: 915 }); await open(page, 'en'); await play(page);
    await page.evaluate(() => { const s = window.lanternSim(); s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the result card', 15000); await sleep(1500);
    assert.deepEqual(bad, [], 'no 404 on load or through a run end');
    // Desktop: a mouse, at 1440x900 (5, 6, 7).
    const desk = await page.context().browser().newContext({ viewport: { width: 1440, height: 900 } });
    await desk.route('https://human.adamwhite.work/**', route => route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: { 'access-control-allow-origin': base, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'Content-Type' } }) : route.fulfill({ status: 200, headers: { 'access-control-allow-origin': base, 'content-type': 'application/json' }, body: '{"ok":true}' }));
    await desk.route('**/lab-api/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[]}' }));
    try {
      const d = await desk.newPage(); await open(d, 'en');
      // 7. Mouse words: the controls line names the mouse, not a finger.
      const now = await d.evaluate(() => document.getElementById('controlsNow').textContent);
      assert.match(now, /^2D · Mouse or keys$/, 'the controls line names the mouse on a desktop');
      await play(d); await safe(d); await d.evaluate(() => { Object.assign(window.lanternSim(), { rocks: [], next: Infinity }); });
      // 5. After the keys steer, the boat stays where the keys left it until the mouse moves again.
      await d.mouse.move(560, 500); await sleep(400); await d.mouse.move(562, 500); await sleep(600);
      const atMouse = await d.evaluate(() => window.lanternState().target);
      await d.keyboard.down('ArrowRight'); await sleep(700); await d.keyboard.up('ArrowRight'); await sleep(100);
      const t1 = await d.evaluate(() => window.lanternState().target); await sleep(700);
      const t2 = await d.evaluate(() => window.lanternState().target);
      assert.ok(t1 > atMouse + 0.05 && Math.abs(t2 - t1) < 0.02, `keys: the boat stays where the keys left it (mouse ${atMouse.toFixed(3)}, after the key ${t1.toFixed(3)}, 0.7 s later ${t2.toFixed(3)})`);
      await d.mouse.move(520, 500); await sleep(300);
      assert.ok(await d.evaluate(() => window.lanternState().target) < t1 - 0.05, 'a mouse move steers again');
      // 6. The mouse ends the Ready look, as a finger does.
      await d.keyboard.press('Escape'); await until(d, () => window.lanternState().paused, 'paused');
      await d.keyboard.press('Escape'); await until(d, () => window.lanternState().resuming, 'the Ready look');
      await d.mouse.move(700, 500, { steps: 4 }); await sleep(120);
      assert.equal(await d.evaluate(() => window.lanternState().resuming), false, 'a mouse move ends the Ready look');
    } finally { await desk.close(); }
  },
  async 'lantern round eleven'(page) {
    // The tenth blind pair (2026-12-01): an impatient player at 360x640 and a low-vision, zoom and screen-reader reviewer. Numbers as in
    // NOTES.md, "Round eleven". Difficulty is untouched.
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'lantern:set:river': 'classic', 'lantern-music': '0', 'notes.k': 'check', 'lantern-pulsed': '1' };
    const first = page.viewportSize(), engine = page.context().browser().browserType().name();
    await page.route('**/lab-api/board/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[]}' }));
    const open = async (lang, entries = returning) => {
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    };
    const calm = () => page.evaluate(() => { Object.assign(window.lanternSim(), { safe: 600, rocks: [], next: Infinity }); });
    const lose = async () => { await page.evaluate(() => { const s = window.lanternSim(); s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the result card', 15000); };
    const middle = async sel => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    // Lines of an element that leave the screen (or ran under the light button, until round fifteen removed it).
    const astray = sel => page.evaluate(sel => {
      const el = document.querySelector(sel), r = document.createRange(), out = [];
      r.selectNodeContents(el);
      for (const q of r.getClientRects()) if (q.width && (q.bottom > innerHeight || q.left < 0 || q.right > innerWidth)) out.push([Math.round(q.left), Math.round(q.right), Math.round(q.top), Math.round(q.bottom)]);
      return { text: el.textContent, out };
    }, sel);
    // 8. At 206x458 (200% zoom) a finger on Pause opens the pause card under it; the tap's click lands on nothing there (it switched the
    // language to Turkish). A quick tap, and on Chromium a slower press.
    await page.setViewportSize({ width: 206, height: 458 }); await open('en');
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run'); await calm(); await sleep(500);
    await page.touchscreen.tap(...await middle('#pause')); await sleep(400);
    assert.deepEqual(await page.evaluate(() => [window.lanternState().screen, document.documentElement.lang]), ['card', 'en'], 'a tap on Pause pauses and changes nothing on the pause card');
    if (engine === 'chromium') {
      await page.keyboard.press('Escape'); await until(page, () => window.lanternState().playing && !window.lanternState().paused, 'the run again', 6000); await calm();
      const [x, y] = await middle('#pause'), cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sleep(420);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(400);
      assert.deepEqual(await page.evaluate(() => [window.lanternState().screen, document.documentElement.lang]), ['card', 'en'], 'a slow press on Pause changes nothing either');
    }
    // A click with no press of its own (as some screen readers send, detail 1) still acts on the card, once the last press has lifted.
    await sleep(600); await page.evaluate(() => document.getElementById('pauseLanguage').dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true, cancelable: true })));
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'tr', 'a click without a press switches the language');
    // 7 and 9. At 206x458 the HUD fits: Dawn % clears the hearts and the pause button; the −1 ♥ pill is not on the pause button.
    for (const hearts of [3, 5]) {
      await open('en');
      await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run'); await calm(); await page.evaluate(n => { window.lanternSim().hearts = n; }, hearts); await sleep(500);
      const hud = await page.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(), hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; const h = document.getElementById('hearts'); const hr = document.createRange(); hr.selectNodeContents(h); const hearts = hr.getBoundingClientRect(); return { n: window.lanternSim().hearts, big: hit(r('big'), hearts) || hit(r('big'), r('pause')), bar: hit(r('dawnBar'), r('pause')) || hit(r('fuel'), r('pause')), role: document.getElementById('big').getAttribute('role'), now: document.getElementById('big').getAttribute('aria-valuenow') }; });
      assert.deepEqual(hud, { n: hearts, big: false, bar: false, role: 'progressbar', now: '0' }, `the HUD fits with ${hearts} hearts (16: Dawn % is a progress bar)`);
    }
    // 1. At 360x640 the first-run hint and today's river's rule stay on the screen, clear of the light button.
    await page.setViewportSize({ width: 360, height: 640 });
    for (const lang of ['en', 'tr']) {
      await open(lang, { 'lantern-tutorial': '1', 'lantern:set:river': 'classic', 'lantern-music': '0' });
      await page.tap('#play'); await sleep(300); if (await page.isVisible('#tutorNo')) await page.tap('#tutorNo');
      await until(page, () => window.lanternState().playing, 'the first run'); await calm(); await sleep(2500);
      const words = await astray('#steerWords'); assert.ok(words.text && !words.out.length, `${lang}: the steering hint fits (${JSON.stringify(words)})`);
      await open(lang); await page.click('#daily'); await page.click('#dayStartGo');
      await until(page, () => window.lanternState().playing, "today's river"); await calm(); await sleep(600);
      const rule = await astray('#say'); assert.ok(rule.text && !rule.out.length, `${lang}: today's rule line fits (${JSON.stringify(rule)})`);
    }
    // 3. Game mode (Experiments since round fifteen; Modifiers since round sixteen, whose last line is the night card's) at 360x640: the
    // Back row is solid, and scrolled to the end the last line is above it.
    await open('en', { ...returning, 'lantern-night': '2' }); await page.click('#toModes'); await sleep(200);
    const back = await page.evaluate(() => { const box = document.querySelector('#modes > div'); box.scrollTop = box.scrollHeight; const row = document.querySelector('#modes .back').parentElement, lock = document.querySelector('#ncRows dd:last-of-type').getBoundingClientRect(); return { solid: !/rgba\(.*, 0\)|transparent/.test(getComputedStyle(row).backgroundColor), clear: lock.bottom <= row.getBoundingClientRect().top }; });
    assert.deepEqual(back, { solid: true, clear: true }, 'Game mode: the Back row hides nothing under it');
    // 2. Reaching dawn on night 1 says Lantern Tide opened, with a button that plays it. 13: focus on Pause moves to Show result at dawn.
    await page.setViewportSize({ width: 390, height: 844 });
    await open('en', { 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-music': '0', 'lantern:set:river': 'classic', 'lantern-pulsed': '1' });
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'night 1'); await calm(); await page.focus('#pause');
    await page.evaluate(() => { const s = window.lanternSim(); s.safe = 99; s.bonus = 1000; });
    await until(page, () => !window.lanternState().playing, 'dawn', 15000); await sleep(500);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'skipCrash', 'focus at dawn is on Show result, not the page');
    await until(page, () => window.lanternState().screen === 'card', 'the dawn card', 8000);
    // Round sixteen: Tide is a modifier, so the first dawn opens the modifiers and its button opens their sheet; the old Tide page
    // (?mode=tide&old=1) carries on the check.
    // Round seventeen: multiplayer opens first, so the first dawn opens Pass the Flame; the modifiers open at dawn 4 (round seventeen check).
    assert.match(await page.textContent('#modeNewText'), /^Pass the Flame is open\./);
    await page.goto(`${base}/lantern/?mode=tide&old=1&lang=en`); await until(page, () => window.lanternMode()?.id === 'tide', 'Lantern Tide');
    // 6. A side mode's result has Menu beside Back to the mode. 4: no result card focuses a text field.
    await until(page, () => window.lanternState().playing || window.lanternState().screen === 'mode', 'Lantern Tide opens');
    if (await page.evaluate(() => window.lanternState().screen === 'mode')) await page.evaluate(() => document.querySelector('#modePanel button.main, #modePanel p button').click());
    await until(page, () => window.lanternState().playing, 'a Tide run');
    await page.evaluate(() => { const s = window.lanternSpark().s; s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card', 'the Tide result', 15000); await sleep(700);
    assert.ok(await page.isVisible('#toHome'), 'the Tide result has Menu'); assert.equal(await page.textContent('#toHome'), 'Menu');
    assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), 'INPUT', 'no text field takes focus on the Tide result');
    await page.click('#toHome'); await until(page, () => window.lanternState?.().screen === 'menu' && !window.lanternMode?.(), 'Menu goes to the menu');
    await open('en', { ...returning, 'lantern-best-endless': '1' }); await page.click('#endless');
    await until(page, () => window.lanternState().playing, 'an endless run'); await calm(); await sleep(300); await lose(); await sleep(700);
    assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), 'INPUT', 'no text field takes focus on the endless result');
    // 5. (Too few embers for the same stats: the toggle left with the stat shop in round eighteen-A.)
    // 10. (The light button's tip: the button and its tip left in round fifteen.)
    assert.equal(await page.locator('#pulseTip').count(), 0, 'no light button tip');
    await page.setViewportSize(first);
  },
  async 'lantern round ten'(page) {
    // The ninth blind pair (2026-12-01): a Turkish player at 360x640 and an accessibility reviewer. Numbers as in NOTES.md, "Round ten".
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'lantern:set:river': 'classic', 'lantern-music': '0', 'notes.k': 'check', 'lantern-pulsed': '1' };
    const first = page.viewportSize();
    await page.route('**/lab-api/board/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[]}' }));
    const open = async (lang, entries = returning) => {
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    };
    const calm = () => page.evaluate(() => { Object.assign(window.lanternSim(), { safe: 600, rocks: [], next: Infinity }); });
    const run = async () => { await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run'); await calm(); };
    const lose = async () => { await page.evaluate(() => { const s = window.lanternSim(); s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the result card', 15000); };
    const focused = () => page.evaluate(() => { const a = document.activeElement; return a?.id || (a?.closest('.screen') ? `${a.closest('.screen').id} ${a.tagName.toLowerCase()}` : a?.tagName.toLowerCase()); });
    // 1. At 360x640 in Turkish, the run's lines stay on the screen (and wrapped clear of the light button until round fifteen removed it).
    await page.setViewportSize({ width: 360, height: 640 }); await open('tr'); await run(); await sleep(300);
    const clash = await page.evaluate(async () => {
      const say = document.getElementById('say'), warn = document.getElementById('warn'), out = [];
      say.textContent = 'Gece 1. Güçlendirmelerin bu turda etkin. Mıknatıs: korlar sana geliyor, alevini beslemek için korları topla.'; say.style.opacity = '1';
      warn.textContent = 'Alevini beslemek için korları topla: fener sönmeye başlıyor.'; warn.classList.add('on');
      await new Promise(done => requestAnimationFrame(done)); // round eleven: the page fits a changed line before it is painted
      for (const el of [say, warn]) { const r = document.createRange(); r.selectNodeContents(el); for (const q of r.getClientRects()) if (q.width && (q.bottom > innerHeight || q.left < 0 || q.right > innerWidth)) out.push([el.id, Math.round(q.left), Math.round(q.right), Math.round(q.top)]); }
      return { out };
    });
    assert.deepEqual(clash, { out: [] }, 'no line leaves the screen');
    // 7. The flame meter reads "Alev %N"; the hearts read as a count, never as glyphs.
    assert.match(await page.getAttribute('#fuel', 'aria-valuetext'), /^Alev %\d+$/);
    assert.match(await page.getAttribute('#hearts', 'aria-label'), /^Can: \d\/\d$/);
    await page.setViewportSize({ width: 390, height: 844 }); await open('en'); await run(); await sleep(200);
    assert.match(await page.getAttribute('#fuel', 'aria-valuetext'), /^Flame \d+%$/);
    assert.match(await page.getAttribute('#hearts', 'aria-label'), /^\d of \d hearts$/);
    // 8. After a run, focus is on the result heading, not a restart button.
    await lose(); assert.equal(await focused(), 'title', 'the result card focuses its heading');
    assert.equal(await page.getAttribute('#say', 'role'), 'status'); assert.equal(await page.textContent('#say'), await page.textContent('#line'), 'the result line is read out');
    // 8. Settings opens on its heading; Escape gives focus back to the button that opened it. (13, the More settings toggle: one page since round fifteen.)
    await open('en'); await page.evaluate(() => document.getElementById('toSettings').click()); await until(page, () => window.lanternState().screen === 'settings', 'Settings');
    assert.equal(await focused(), 'settings h2', 'Settings opens with focus on its heading');
    await page.keyboard.press('Escape'); await until(page, () => window.lanternState().screen === 'menu', 'the menu');
    assert.equal(await focused(), 'toSettings', 'Escape gives focus back to Settings');
    // 12. At 360x640 in Turkish, scrolled to the end, no helper line of Settings sits under the Back bar's shade (one page since round fifteen).
    await page.setViewportSize({ width: 360, height: 640 }); await open('tr'); await page.evaluate(() => document.getElementById('toSettings').click()); await until(page, () => window.lanternState().screen === 'settings', 'Settings');
    for (const pageNo of [1]) {
      const under = await page.evaluate(() => { const box = document.querySelector('#settings > div'); box.scrollTop = box.scrollHeight; const bar = document.querySelector('#settings .setBack').getBoundingClientRect(), shade = bar.top + bar.height * 0.35; return [...document.querySelectorAll('#settings small, #settings p.hint')].filter(el => el.offsetParent && el.textContent.trim()).map(el => el.getBoundingClientRect()).filter(r => r.bottom > shade && r.top < bar.bottom).map(r => Math.round(r.bottom - shade)); });
      assert.deepEqual(under, [], `Settings page ${pageNo}: no helper under the Back bar`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    // 5. Game mode (Experiments since round fifteen; Modifiers since round sixteen) lists its rows by group; before the first dawn a shut
    // row says what opens it.
    await open('en', { 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-music': '0' }); await page.click('#toModes');
    assert.equal(await focused(), 'modes h2');
    const order = await page.evaluate(() => [...document.querySelectorAll('#modList [data-mod]')].filter(b => b.getClientRects().length).map(b => b.dataset.mod));
    assert.deepEqual(order, ['tide', 'gale', 'restless', 'pace', 'boulders', 'spark', 'moonless', 'drought', 'skittish', 'flame', 'reach', 'duet', 'oneheart', 'ice', 'field', 'bare'], `group order (${order}; round seventeen added Pace, Flame life and Bare night, round eighteen-A Ember reach and Force field, round eighteen-B Boulders)`);
    assert.equal(await page.textContent('#modList [data-mod="tide"] small.why'), 'Opens at dawn on night 7'); // round seventeen: each knob its own dawn // round fourteen: a shut row says what opens it
    // 3. Today's river: the result card shows today's best and the best ever (new key lantern-daily-best), and so do Game mode, the start
    // card and the Leaderboard's This phone tab. A save from before has no lantern-daily-best and starts it from today's best.
    const day = new Date().toISOString().slice(0, 10);
    await open('en', { ...returning, 'lantern-daily': JSON.stringify({ d: day, s: 57 }) });
    assert.equal(await page.textContent('#dailyMine'), "Today's river: your best today 57, your best ever 57.", 'an old save shows its day best');
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern-daily-best')), null, 'reading writes nothing');
    await page.click('#daily'); await until(page, () => window.lanternState().screen === 'dayStart', 'the start card');
    assert.equal(await page.textContent('#dayStartMine'), "Today's river: your best today 57, your best ever 57.");
    await page.click('#dayStartGo'); await until(page, () => window.lanternState().playing, 'today\'s river'); await calm(); await sleep(400); await lose();
    assert.equal(await page.textContent('#resultBest'), 'Best today 57 · best ever 57', 'the result card shows the day best and the best ever');
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern-daily-best')), '57', 'lantern-daily-best is a number');
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('lantern-daily'))), { d: day, s: 57 }, 'lantern-daily keeps its format');
    await open('en', { ...returning, 'lantern-daily': JSON.stringify({ d: '2001-01-01', s: 90 }), 'lantern-daily-best': '120' }); await page.click('#toBoard'); await sleep(300); if (await page.isVisible('#tabPhone')) await page.click('#tabPhone');
    assert.equal(await page.textContent('#rows'), "No endless runs yet. Today's river: not played yet today. Your best ever 120.", 'This phone names the daily best');
    // 2. The practice's ember step: a slide toward the next ember that ends before the ember is laid, then a still finger, counts.
    await open('en', { ...returning, 'lantern:set:steer': 'slide' }); await page.evaluate(() => document.getElementById('toTutor').click());
    await until(page, () => window.lanternState().playing && window.lanternState().tutor === 0, 'the practice');
    for (let i = 0; i < 6 && (await page.evaluate(() => window.lanternState().tutor)) === 0; i++) { const key = i % 2 ? 'ArrowRight' : 'ArrowLeft'; await page.keyboard.down(key); await sleep(700); await page.keyboard.up(key); }
    await until(page, () => window.lanternState().tutor === 1, 'the ember step', 10000);
    const still = await page.evaluate(async () => {
      const S = await import('./sim.js?v=25'), c = document.getElementById('c'), s = window.lanternSim(), unit = window.lanternState().unit, gain = 1.3, end = performance.now() + 30000;
      const frame = () => new Promise(d => requestAnimationFrame(d));
      const ev = (type, x, id) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x, clientY: innerHeight * 0.7, bubbles: true, cancelable: true }));
      let fx = innerWidth / 2; ev('pointerdown', fx, 7);
      while (performance.now() < end && s.taken < 1) { const e = s.embers.find(e => !e.got && e.y > s.y - 0.05); if (e && Math.abs(e.x - s.x) > 0.004) ev('pointermove', fx += Math.max(-6, Math.min(6, (e.x - s.x) * unit / gain)), 7); await frame(); }
      ev('pointerup', fx, 7);
      // Round nineteen (this check failed 4 times in 39 under load on origin/main): the slide began 0.2 s after the catch, 0.1 s before the
      // tutorial lays the next ember across from the boat. Where the river bent toward the boat, the boat crossed the centre in that 0.1 s,
      // so the ember was laid on the side it had left. The slide now begins at most 0.03 s before the lay (0.30 s after the catch), and
      // if a slow frame lets the lay come first, the slide goes to the ember that was laid.
      const caught = s.t, next = () => s.embers.find(e => !e.got && e.y > s.y);
      while (performance.now() < end && s.t < caught + 0.27 && !next()) await frame();
      const y = s.y + S.speed(s) * 0.03 + 0.9, cy = S.centre(s, y), aim = next()?.x ?? cy + (s.x <= cy ? 1 : -1) * (S.half(s, y) - 0.08);
      // One slide, done before the ember is laid; then the finger rests.
      ev('pointerdown', 200, 8); ev('pointermove', 200 + (aim - s.x) * unit / gain, 8);
      while (performance.now() < end && s.taken < 2) await frame();
      const t = s.t; while (performance.now() < end && s.t < t + 0.3) await frame();
      ev('pointerup', 200, 8);
      return { taken: s.taken, at: window.lanternState().tutor, repeats: window.lanternState().tutorRepeats[1] };
    });
    assert.deepEqual(still, { taken: 2, at: 2, repeats: 0 }, '"get in front and wait" finishes the ember step');
    await page.setViewportSize(first);
  },
  async 'lantern round nine'(page) {
    // The eighth blind pair (2026-12-01). Each fix has a line here, by its number in NOTES.md, "Round nine". Difficulty is untouched.
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'lantern:set:river': 'classic', 'lantern-music': '0', 'notes.k': 'check', 'lantern-pulsed': '1' };
    const first = page.viewportSize(), chromium = page.context().browser().browserType().name() === 'chromium';
    await page.route('**/lab-api/board/lantern', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[]}' }));
    const open = async (lang, entries = returning) => {
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    };
    const state = () => page.evaluate(() => window.lanternState());
    const pauseNow = () => page.evaluate(() => document.getElementById('pause').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true, cancelable: true })));
    const run = async () => { await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run'); await page.evaluate(() => { Object.assign(window.lanternSim(), { safe: 600, rocks: [], next: Infinity }); }); };
    const lose = async () => { await page.evaluate(() => { const s = window.lanternSim(); s.light = 0.0001; s.warm = 0; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the result card', 15000); };
    const shown = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(b => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden').map(b => b.id), sel);
    const box = sel => page.evaluate(sel => { const b = document.querySelector(sel).getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; }, sel);
    await page.setViewportSize({ width: 390, height: 844 });
    // 2. A finger's tap on a restart button in the first 600 ms of a result card does nothing; a mouse click and a later tap still work.
    await open('en');
    await run(); await lose(); const had = (await state()).bank;
    assert.equal(await page.locator('#card.settling').count(), 1, 'the buttons are dimmed while a tap would be dropped (round eighteen-A)');
    await page.tap('#sameRiver');
    assert.deepEqual(await page.evaluate(() => [window.lanternState().screen, window.lanternState().playing, window.lanternState().bank]), ['card', false, had], 'a finger tap just after the card shows starts nothing and spends nothing');
    // 3. Round eighteen-A: the same-stats toggle left with the stat shop; once the guard ends the buttons are lit and a tap restarts.
    await sleep(650); assert.equal(await page.locator('#card.settling').count(), 0, 'the buttons are lit once a tap counts');
    await page.tap('#sameRiver'); await until(page, () => window.lanternState().playing, 'the retried river');
    assert.equal((await state()).bank, had, 'a retry costs nothing');
    // 1. The pause card during the retried run leads with Go on and never offers the stats again.
    await sleep(300); await pauseNow(); await until(page, () => window.lanternState().paused, 'paused');
    const pauseButtons = await shown('#resultActions button');
    assert.equal(pauseButtons[0], 'go', `the pause card leads with Go on (${pauseButtons})`); assert.equal(await page.textContent('#go'), 'Go on');
    for (const id of ['againStats', 'sameRiver', 'wonSameRiver', 'wonNewRiver']) assert.ok(!pauseButtons.includes(id), `no ${id} on the pause card (${pauseButtons})`);
    await page.evaluate(() => document.getElementById('go').click()); await until(page, () => !window.lanternState().paused, 'go on', 3000);
    await page.evaluate(() => { Object.assign(window.lanternSim(), { safe: 600, rocks: [], next: Infinity }); }); await lose();
    const parts = await page.textContent('#bankParts'), head = (await page.textContent('#sub')).match(/([+−])(\d+) embers?/), net = (head[1] === '−' ? -1 : 1) * Number(head[2]); // round fourteen: the headline is the bank's change since the last card, the spend and any refund included
    const total = Number((await page.textContent('#sub')).match(/(\d+) total/)[1]);
    assert.deepEqual([total, (await state()).bank], [had + net, had + net], `the lines add up: ${had} ${net < 0 ? '−' : '+'} ${Math.abs(net)} = the total (${parts})`);
    // 6. An ability that is on is only chosen by a tap; the Switch off button under its pack turns it off.
    await open('en', { ...returning, 'lantern-start': 'boost', 'lantern-owned': '["flare"]' }); await page.click('#toShop');
    await page.click('[data-item="flare"]');
    assert.ok(!JSON.parse(await page.evaluate(() => localStorage.getItem('lantern-off') || '[]')).includes('flare'), 'tapping Flare while it is on does not switch it off');
    assert.equal(await page.textContent('#got'), 'Flare is on. Switch off is the button under its pack. Choose it again to see it.');
    await page.click('#shop .back');
    // 7 and 8. (The light button's lesson and its taps: the button left in round fifteen.) No key is named to a finger.
    await open('en', { ...returning, 'lantern-pulsed': '' }); await page.evaluate(() => localStorage.removeItem('lantern-pulsed'));
    await run(); await sleep(1500);
    assert.deepEqual(await page.evaluate(() => [document.getElementById('pulseBtn'), document.getElementById('pulseTip')]), [null, null], 'no light button and no lesson for it');
    assert.ok(!/↑|press/.test(await page.evaluate(() => document.getElementById('say').textContent)), 'no key is named to a finger');
    // 9. Ready, after Go on, is off the boat: upright and on its side.
    for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(size); await sleep(300); await pauseNow(); await until(page, () => window.lanternState().paused, 'paused');
      await page.evaluate(() => document.getElementById('go').click()); await until(page, () => !document.getElementById('resumeBeat').hidden, 'Ready');
      const clear = await page.evaluate(() => { const s = window.lanternSim(), [x, y, r] = window.lanternAt(s.x, s.y, 0.05), b = document.getElementById('resumeBeat').getBoundingClientRect(); return !(b.left < x + r && b.right > x - r && b.top < y + r && b.bottom > y - r); });
      assert.ok(clear, `Ready is off the boat at ${size.width}x${size.height}`);
      await until(page, () => !window.lanternState().paused, 'the run goes on', 3000);
    }
    // 10. On its side, in Turkish: the shop's How it works box shows whole; the empty Leaderboard's line is clear of Back; the dare's name box keeps More games on screen.
    await open('tr'); await page.click('#toShop'); await page.click('#shopHow'); await sleep(200);
    const intro = await box('#shopIntro'); assert.ok(intro.bottom <= 390 && intro.top < intro.bottom - 40, `How it works is whole on screen (${JSON.stringify(intro)})`);
    await page.click('#shop .back'); await page.click('#toBoard'); await sleep(300);
    const rows = await box('#rows'), back = await box('#board .back');
    assert.match(await page.textContent('#rows'), /^Henüz/); assert.ok(rows.bottom <= back.top || rows.right <= back.left || rows.left >= back.right, `"Henüz tur yok" is clear of Back (${JSON.stringify({ rows, back })})`);
    await page.click('#board .back');
    await run(); await sleep(2500); await lose(); await sleep(650);
    await page.click('#dareSend'); await until(page, () => !document.getElementById('dareAsk').hidden, 'the name box');
    const more = await page.evaluate(() => { const a = [...document.querySelectorAll('#resultActions a.kit-home')].find(a => a.getClientRects().length)?.getBoundingClientRect(); return a && { top: a.top, bottom: a.bottom }; });
    assert.ok(more && more.bottom <= 390.5, `Diğer oyunlar stays on screen with the name box open (${JSON.stringify(more)})`);
    // 11. Round nine kept Dawn % unfaded with no rim over its words; round twelve (a rock under the words took a last heart) fades the
    // words and draws the rim whole.
    await page.setViewportSize({ width: 390, height: 844 }); await open('en'); await run(); await sleep(300);
    const rim = await page.evaluate(async () => {
      const s = window.lanternSim(), c = document.getElementById('c'), over = document.getElementById('hudOver'), dpr = c.width / innerWidth, unit = Math.min(c.width, c.height * 0.62), left = (c.width - unit) / 2;
      const r = document.createRange(); r.selectNodeContents(document.getElementById('big')); const b = r.getBoundingClientRect(), cx = (b.left + b.right) / 2 * dpr, cy = (b.top + b.bottom) / 2 * dpr;
      const rock = { x: (cx - left) / unit, x0: (cx - left) / unit, y: 0, y0: 0, rad: 0.06, kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: true, grazed: false }; s.rocks = [rock];
      const end = performance.now() + 800; let drawn = 0, onWords = 0;
      await new Promise(done => { const hold = () => { rock.y = rock.y0 = s.y + (c.height * window.lanternState().row - cy) / unit; const px = over.getContext('2d').getImageData(0, 0, over.width, over.height).data;
        for (let y = 0; y < over.height; y += 2) for (let x = 0; x < over.width; x += 2) { const a = px[(y * over.width + x) * 4 + 3]; if (!a) continue; drawn++; if (x >= b.left * dpr && x <= b.right * dpr && y >= b.top * dpr && y <= b.bottom * dpr) onWords++; }
        if (performance.now() < end) requestAnimationFrame(hold); else done(); }; hold(); });
      const see = document.getElementById('big').classList.contains('see'); s.rocks = []; return { drawn: drawn > 0, onWords: onWords > 0, see };
    });
    assert.deepEqual(rim, { drawn: true, onWords: true, see: true }, 'a floe under Dawn % has its rim drawn whole, and the words fade (round twelve)');
    // 13. The practice's ember step counts a slow, steady slide as steering: two embers caught that way finish it.
    // Keep the slide at 1.5 px per frame. A real frame on CI can span six sim ticks, and
    // larger moves would miss the regression where a target within 0.014 didn't count.
    await page.clock.install();
    await open('en', { ...returning, 'lantern-steer': 'slide' });
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await page.evaluate(() => document.getElementById('toTutor').click());
    await until(page, () => window.lanternState().playing && window.lanternState().tutor === 0, 'the practice');
    for (let i = 0; i < 6 && (await state()).tutor === 0; i++) { const key = i % 2 ? 'ArrowRight' : 'ArrowLeft'; await page.keyboard.down(key); await page.clock.runFor(250); await page.keyboard.up(key); }
    assert.equal((await state()).tutor, 1, 'the ember step');
    await page.evaluate(() => {
      const c = document.getElementById('c'), s = window.lanternSim();
      const ev = (type, x) => c.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: innerHeight * 0.7, bubbles: true, cancelable: true }));
      let fx = innerWidth / 2; ev('pointerdown', fx);
      function slide() {
        if (window.lanternState().tutor !== 1) return ev('pointerup', fx);
        const e = s.embers.find(e => !e.got && e.y > s.y - 0.05);
        if (e && Math.abs(e.x - s.x) > 0.004) ev('pointermove', fx += Math.sign(e.x - s.x) * 1.5);
        requestAnimationFrame(slide);
      }
      slide();
    });
    for (let i = 0; i < 30 && (await state()).tutor === 1; i++) await page.clock.runFor(1000);
    const { tutor: at, tutorRepeats } = await state(), slow = { at, repeats: tutorRepeats[1] };
    assert.deepEqual(slow, { at: 2, repeats: 0 }, 'a slow slide to each ember finishes the ember step at the first try');
    await page.setViewportSize(first);
  },
  async 'lantern round eight'(page) {
    // The seventh pair of blind first players (2026-12-01). Each fix has a line here, by its number in NOTES.md, "Round eight", where the
    // measurements are. The difficulty is not touched; these are view, words, menus and input only.
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '160', 'lantern:set:river': 'classic', 'lantern-music': '0', 'notes.k': 'check', 'lantern-intro': '["endless","daily","tower","race"]' };
    const first = page.viewportSize();
    await page.route('**/lab-api/board/lantern', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[]}' }));
    const open = async (lang, entries = returning, q = '') => {
      await page.goto(`${base}/lantern/?lang=${lang}${q}`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/?lang=${lang}${q}`);
      await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    };
    const pauseNow = () => page.evaluate(() => document.getElementById('pause').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true, cancelable: true })));
    const calm = () => page.evaluate(() => { Object.assign(window.lanternSim(), { safe: 600, rocks: [], next: Infinity }); });
    const run = async () => { await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run'); await calm(); };
    const lose = async () => { await page.evaluate(() => { window.lanternSim().light = 0.0001; }); await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the result card', 8000); };
    await page.setViewportSize({ width: 390, height: 844 });
    // 1. The look after Continue is half a second; a slide during it ends it and steers from where the finger is, with no jump; a pause during it still pauses.
    await open('en'); await run(); await sleep(400);
    await pauseNow(); await sleep(200);
    const look = await page.evaluate(() => new Promise(done => { const t0 = performance.now(); document.getElementById('go').click(); const tick = () => { if (!window.lanternState().paused) done(performance.now() - t0); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }));
    assert.ok(look >= 400 && look <= 800, `the look after Continue lasts about 0.5 s (${Math.round(look)} ms)`);
    await pauseNow(); await sleep(200);
    const slide = await page.evaluate(() => {
      const c = document.getElementById('c'), ev = (type, x) => c.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: x, clientY: 500, pressure: .5, bubbles: true, cancelable: true }));
      document.getElementById('go').click(); ev('pointerdown', 200); ev('pointermove', 195); const a = window.lanternState(); ev('pointermove', 186); const b = window.lanternState(); ev('pointermove', 176); const d = window.lanternState(); ev('pointerup', 176);
      return { small: a.resuming && a.paused, ends: !b.resuming && !b.paused, jump: Math.abs(b.target - b.x) < 1e-9, steers: d.target < b.target };
    });
    assert.deepEqual(slide, { small: true, ends: true, jump: true, steers: true }, 'a 5 px move keeps the look; a slide ends it with no jump and steers');
    await pauseNow(); await sleep(200); await page.evaluate(() => document.getElementById('go').click());
    assert.equal((await page.evaluate(() => window.lanternState().resuming)), true); await pauseNow();
    assert.deepEqual(await page.evaluate(() => { const s = window.lanternState(); return [s.screen, s.paused, s.resuming]; }), ['card', true, false], 'a pause during the look shows the pause card');
    // 7. A toast leaves with its screen: no power or heart line is left in the page after the run is left.
    await page.evaluate(() => document.getElementById('go').click()); await until(page, () => !window.lanternState().paused, 'play again', 3000);
    await page.evaluate(() => { Object.assign(window.lanternSim(), { size: 6, big: false }); }); await until(page, () => document.getElementById('fedNote').textContent, 'a power line');
    await pauseNow(); await page.evaluate(() => document.getElementById('toMenu').click()); await until(page, () => window.lanternState().screen === 'menu', 'menu');
    assert.equal(await page.evaluate(() => ['fedNote', 'heartLoss', 'fuelGain', 'say'].map(id => document.getElementById(id).textContent).join('')), '', 'no toast text is left behind');
    // 2. Upright, the run's lines (#say, #warn) never cover the river ahead of the boat, in 2D and 3D.
    for (const view of ['2d', '3d']) {
      await open('en', { ...returning, 'lantern-view': view }); await page.click('#play');
      await until(page, () => window.lanternState().playing && (window.lanternState().view === '2d' || window.lanternState().viewReady), `a ${view} run`, 15000); await calm(); await sleep(300);
      const hits = await page.evaluate(() => {
        const say = document.getElementById('say'), warn = document.getElementById('warn');
        say.textContent = 'The reeds hold you back, and each touch dims the flame a little.'; say.style.opacity = 1; warn.textContent = 'Ice drifts across the river. Steer around it.'; warn.classList.add('on');
        const s = window.lanternSim(), c = window.lanternCentre(), out = {};
        for (const el of [say, warn]) { const bx = el.getBoundingClientRect(); out[el.id] = []; for (let dy = 0.05; dy <= 2.5; dy += 0.02) { const [l, y] = window.lanternAt(c - 0.27, s.y + dy), [r] = window.lanternAt(c + 0.27, s.y + dy); if (y >= 0 && y <= innerHeight && y >= bx.top && y <= bx.bottom && l < bx.right && r > bx.left) out[el.id].push(+dy.toFixed(2)); } }
        return out;
      });
      assert.deepEqual(hits, { say: [], warn: [] }, `390x844 ${view}: the lines are off the river ahead`);
    }
    // 3. Side rules on each start screen: Today's says its hearts and banks; Race says its heart count; a run agrees. Round fifteen: Endless
    // and Today's river are tiles on the menu, which carry no rule line (Today's start card does), and Tower is retired.
    await open('en');
    await page.click('#daily'); await until(page, () => window.lanternState().screen === 'dayStart', "today's start");
    assert.equal(await page.textContent('#dayStart .rule'), 'One heart. The banks cost a heart.');
    await open('en'); await page.click('#endless'); await until(page, () => window.lanternState().playing, 'an endless run');
    assert.equal(await page.evaluate(() => window.lanternState().hearts), 1, 'an endless run has the one heart it said');
    await open('en'); await page.click('[data-mode="race"]'); await until(page, () => window.lanternState().screen === 'mode', 'the Race card');
    assert.equal(await page.textContent('#modeRule'), 'One heart. The banks cost a heart.', 'Race says its heart count');
    // 4. The tower speaks of levels and floors everywhere: HUD, pause card and the card after a loss.
    await open('en'); await page.click('#toModes'); await page.evaluate(RETIRED_ROW); await page.click('#tower'); await until(page, () => window.lanternState().playing, 'a climb'); await calm();
    await page.evaluate(() => { const s = window.lanternSim(); s.y = 3 * 7.8 + 0.5; }); await sleep(300);
    const hudFloor = await page.textContent('#big'); assert.match(hudFloor, /^Floor \d+ of 10$/, 'the HUD counts floors');
    await pauseNow(); assert.match(await page.textContent('#line'), new RegExp(`^Tower level 1, ${hudFloor.toLowerCase()}\\.$`), 'the pause card gives the same floor');
    await page.evaluate(() => document.getElementById('go').click()); await until(page, () => !window.lanternState().paused, 'climb again', 3000); await lose();
    assert.match(await page.textContent('#title'), /^Floor \d+ of 10$/); assert.match(await page.textContent('#line'), /Levels cleared: 0 of 50\./, 'the loss card counts cleared levels');
    assert.doesNotMatch(await page.evaluate(() => document.getElementById('card').textContent), /Dawn|Best \d+ of/, 'no dawn or "best" words in the tower');
    // 5 and 10. Result buttons are named by where they go; the result names one next thing in the shop from the embers banked.
    await open('en', { ...returning, 'lantern-bank': '5' }); await run(); await lose();
    assert.equal(await page.textContent('#toMenu'), 'Menu');
    const need = 50 - await page.evaluate(() => window.lanternState().bank);
    assert.equal(await page.textContent('#nextGoal'), `Next in the shop: a pack with a surprise, ${need} more embers.`, 'the next goal counts what is missing (round eighteen-A: the shop sells no stat, so a pack)');
    await page.click('#toMenu'); assert.equal(await page.evaluate(() => window.lanternState().screen), 'menu');
    await open('en', { ...returning, 'lantern-bank': '60' }); await run(); await lose();
    assert.equal(await page.textContent('#nextGoal'), 'In the shop now: a pack with a surprise, 50 embers.', 'with the embers in hand, it says so');
    await page.goto(`${base}/lantern/?mode=spark&old=1&lang=en`); await until(page, () => window.lanternState().screen === 'mode' && window.lanternMode(), 'Spark');
    assert.match(await page.textContent('#modeRule'), /^Three hearts on nights 1 to 5, then two\./);
    await page.click('#modePlay'); await until(page, () => window.lanternState().screen === 'play' && window.lanternState().playing, 'a Spark run');
    await page.evaluate(() => { const e = window.lanternSpark(), s = e.s; s.rocks = []; s.bonus = e.cf.length * 78 - s.y - 0.05; }); await until(page, () => window.lanternState().screen === 'card', 'the Spark card', 12000);
    assert.equal(await page.textContent('#toMenu'), 'Back to Lantern Spark', 'the Spark result names where its button goes');
    await page.click('#toMenu'); assert.equal(await page.evaluate(() => window.lanternState().screen), 'mode', 'and it goes there');
    // 7, 8 and 9. The shop opens at the top with an empty purchase line; a tap where Boats was opens Boats; a find turns over in a card that takes no tap.
    await open('en', { ...returning, 'lantern-bank': '400' }); await page.click('#toShop'); await until(page, () => window.lanternState().screen === 'shop', 'shop');
    const at = await page.evaluate(() => { const r = document.querySelector('[data-pack="boat"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await page.click('[data-pack="water"]'); await until(page, () => /^You found: .+!/.test(document.getElementById('got').textContent), 'a find writes the purchase line', 9000);
    await page.evaluate(() => { const l = document.getElementById('shopList'); l.scrollTop = l.scrollHeight; }); await sleep(100);
    await page.click('#shop .back'); await page.click('#toShop'); await until(page, () => window.lanternState().screen === 'shop', 'shop again');
    assert.deepEqual(await page.evaluate(() => [document.getElementById('shopList').scrollTop, document.getElementById('got').textContent]), [0, ''], 'the shop opens at the top, with no old line');
    const before = await page.evaluate(() => window.lanternState().owned), boats = await page.evaluate(() => [...document.querySelector('[data-pack="boat"]').closest('.pack').querySelectorAll('[data-item]')].map(e => e.dataset.item));
    await page.mouse.click(at[0], at[1]); await until(page, () => !window.lanternState().busy && window.lanternState().owned.length, 'the pack', 15000);
    const found = (await page.evaluate(() => window.lanternState().owned)).filter(x => !before.includes(x));
    assert.ok(found.length === 1 && boats.includes(found[0]), `a tap where Boats was opens Boats (${found})`);
    assert.deepEqual(await page.evaluate(() => { const v = document.getElementById('reveal'); return [v.classList.contains('on'), getComputedStyle(v).pointerEvents, v.textContent.length > 0]; }), [true, 'none', true], 'the find shows in a card that takes no tap');
    // 6. How to play has its title from the start.
    await open('en'); await page.click('#toTutor'); await until(page, () => window.lanternState().playing, 'the practice');
    assert.equal(await page.textContent('#big'), 'How to play');
    // 11. Before the first dawn Play is the lit action; the mode list stays open but steps back.
    await open('en', { 'lantern-tutorial': '1', 'lantern-bank': '5', 'lantern-hint': '1', 'notes.k': 'check' });
    assert.deepEqual(await page.evaluate(() => [document.getElementById('menu').classList.contains('preDawn'), document.getElementById('play').textContent, document.getElementById('toModes').getClientRects().length > 0]), [true, 'Play night 1', true], 'before a dawn, Play night 1 leads');
    await open('en'); assert.equal(await page.evaluate(() => document.getElementById('menu').classList.contains('preDawn')), false, 'after a dawn, the menu is as before');
    await open('en', { 'lantern-tutorial': '1', 'lantern-bank': '5', 'lantern-night': '1', 'lantern-rebirths': '1', 'lantern-hint': '1', 'notes.k': 'check' });
    assert.equal(await page.evaluate(() => document.getElementById('menu').classList.contains('preDawn')), false, 'a rebirth back to night 1 is not a first session');
    await page.setViewportSize(first);
  },
  async 'lantern round seven'(page) {
    // The sixth pair of blind first players (2026-12-01): EN on Chromium at 412x915 by touch, TR on WebKit at 844x390 by touch. Each fix
    // has a line here, by its number in NOTES.md, "Round seven", where the measurements are.
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '160', 'lantern:set:river': 'classic', 'lantern-music': '0', 'notes.k': 'check', 'lantern-intro': '["endless","daily","tower"]' };
    const first = page.viewportSize();
    await page.route('**/lab-api/board/lantern', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[]}' }));
    // A page opened after a blank one, so Back from the menu has a page to go to.
    const open = async (lang, entries = returning) => {
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto('about:blank'); await page.goto(`${base}/lantern/?lang=${lang}`);
      await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    };
    const state = () => page.evaluate(() => { const st = window.lanternState(); return { screen: st.screen, playing: st.playing, paused: st.paused, resuming: st.resuming }; });
    const pauseNow = () => page.evaluate(() => document.getElementById('pause').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true, cancelable: true })));
    const resumeBeat = async what => {
      await page.evaluate(() => document.getElementById('go').click());
      assert.deepEqual(await state(), { screen: 'play', playing: true, paused: true, resuming: true }, `${what}: Continue first shows the river, still`);
      const t0 = await page.evaluate(() => window.lanternSim().t); await sleep(200); // round eight: the look is 0.5 s
      assert.equal(await page.evaluate(() => window.lanternSim().t), t0, `${what}: nothing moves during the look`);
      assert.equal(await page.isVisible('#resumeBeat'), true, `${what}: the look shows its bar`);
      await until(page, () => !window.lanternState().paused, `${what}: play goes on after the look`, 3000);
      assert.equal(await page.isVisible('#resumeBeat'), false);
    };
    await page.setViewportSize({ width: 412, height: 915 }); await open('en');
    // 15. The gain line names the mouse only after a mouse was used. Round fifteen moved the gain row into Controls (owner: "Move steering
    // feel to controls").
    const gainWhat = () => page.evaluate(() => document.getElementById('ctlRows').textContent);
    const toMenu = async () => { for (let i = 0; i < 3 && await page.evaluate(() => window.lanternState().screen) !== 'menu'; i++) { await page.keyboard.press('Escape'); await sleep(150); } await until(page, () => window.lanternState().screen === 'menu', 'menu again'); };
    await page.tap('#toSettings'); await page.tap('#toView'); await until(page, () => window.lanternState().screen === 'controls', 'controls');
    assert.doesNotMatch(await gainWhat(), /mouse/i, 'by touch, Controls does not talk of a mouse');
    await toMenu();
    await page.mouse.move(20, 20); await page.mouse.move(30, 30); await page.click('#toSettings'); await page.click('#toView');
    assert.match(await gainWhat(), /A mouse steers to the pointer/, 'after a mouse, it does');
    await toMenu();
    await sleep(400); await page.tap('#play'); await until(page, () => window.lanternState().playing, 'a run');
    await page.evaluate(() => { Object.assign(window.lanternSim(), { safe: 600, rocks: [], next: Infinity }); });
    await sleep(800);
    // 8. The HUD and the pause card give the same Dawn %: the progress is moved on just before the pause, with no frame between.
    const dawn = await page.evaluate(async () => {
      const { progress } = await import('/lantern/sim.js?v=25'), s = window.lanternSim(), goal = (s.y + s.bonus) / progress(s);
      s.bonus += 0.013 * goal; document.getElementById('pause').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true, cancelable: true }));
      return [document.getElementById('big').textContent, document.getElementById('line').textContent];
    });
    assert.equal(dawn[0].match(/(\d+)%/)?.[1], dawn[1].match(/(\d+)%/)?.[1], `the HUD and the card agree (${JSON.stringify(dawn)})`);
    // 1. Continue shows the still river for a beat with a bar, then play goes on.
    await resumeBeat('412x915');
    // 3. Turning the phone or a new width mid-run pauses.
    await page.setViewportSize({ width: 915, height: 412 });
    await until(page, () => window.lanternState().paused && window.lanternState().screen === 'card', 'a pause when the phone turns', 3000);
    await page.setViewportSize({ width: 412, height: 915 }); await sleep(300);
    await resumeBeat('after the turn');
    // 4. A language switch leaves no English power lines.
    await page.evaluate(() => { Object.assign(window.lanternSim(), { size: 6, big: false }); });
    await until(page, () => document.getElementById('fedNote').classList.contains('on') && document.querySelector('#powers [data-power="size"]'), 'the size power and its note');
    await pauseNow(); await page.evaluate(() => document.getElementById('pauseLanguage').click());
    await until(page, () => document.documentElement.lang === 'tr', 'Turkish');
    const left = await page.evaluate(() => ['say', 'warn', 'fedNote', 'fuelGain', 'heartLoss', 'powers'].map(id => document.getElementById(id).textContent).join(' | '));
    assert.doesNotMatch(left, /Smaller boat|Your boat is smaller|bar runs out/, `no English left after the switch (${left})`);
    await page.evaluate(() => document.getElementById('pauseLanguage').click()); await until(page, () => document.documentElement.lang === 'en', 'English again');
    await resumeBeat('after the switch');
    // 12. The gain label sits beside the boat, not on it; a catch at a full flame says so.
    await page.evaluate(() => { const s = window.lanternSim(); s.light = 0.5; s.embers.push({ x: s.x, y: s.y + 0.03, got: false, kind: 'ember' }); });
    await until(page, () => window.lanternGain?.()?.text?.startsWith('+'), 'the gain label', 4000);
    const gain = await page.evaluate(() => window.lanternGain());
    const [bx, , br] = gain.boat;
    assert.ok(gain.right <= bx - br || gain.left >= bx + br, `the label clears the boat (${JSON.stringify(gain)})`);
    assert.match(gain.text, /^\+\d+% flame$/);
    await page.evaluate(() => { const s = window.lanternSim(); s.light = 1; s.embers.push({ x: s.x, y: s.y + 0.03, got: false, kind: 'ember' }); });
    await until(page, () => window.lanternGain?.()?.text === 'Flame full', 'Flame full', 4000);
    // 2. Back in a run pauses and stays on the page; Back on the pause card goes to the menu; Back on the menu leaves.
    await page.evaluate(() => history.back());
    await until(page, () => window.lanternState().paused && window.lanternState().screen === 'card', 'Back pauses the run', 3000);
    assert.match(page.url(), /\/lantern\//, 'and the page stays');
    await page.evaluate(() => history.back());
    await until(page, () => window.lanternState().screen === 'menu' && !window.lanternState().playing, 'Back on the pause card goes to the menu', 3000);
    await page.evaluate(() => { setTimeout(() => history.back(), 0); }); await page.waitForURL('about:blank', { timeout: 4000 });
    const leaves = async what => { await page.evaluate(() => { setTimeout(() => history.back(), 0); }); await page.waitForURL('about:blank', { timeout: 4000 }).catch(() => { throw new Error(`${what}: Back on the menu did not leave`); }); };
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    const run = async () => { await page.tap('#play'); await until(page, () => window.lanternState().playing, 'a run'); await page.evaluate(() => { Object.assign(window.lanternSim(), { safe: 600, rocks: [], next: Infinity }); }); };
    // The Menu button on the pause card, then Back, leaves.
    await open('en'); await run(); await pauseNow(); await page.evaluate(() => document.getElementById('toMenu').click());
    await until(page, () => window.lanternState().screen === 'menu', 'Menu from the pause card'); await leaves('Menu button');
    // Back on Controls opened from the pause card goes back to the card; then Back goes to the menu and Back leaves.
    await open('en'); await run(); await pauseNow(); await page.evaluate(() => document.getElementById('pauseControls').click());
    await until(page, () => window.lanternState().screen === 'controls', 'Controls from the pause card');
    await page.evaluate(() => history.back()); await until(page, () => window.lanternState().screen === 'card' && window.lanternState().paused, 'Back from Controls to the pause card', 3000);
    await page.evaluate(() => history.back()); await until(page, () => window.lanternState().screen === 'menu', 'then the menu', 3000); await leaves('Controls');
    // Back on a result card goes to the menu; Back there leaves.
    await open('en'); await run(); await page.evaluate(() => { window.lanternSim().light = 0.0001; });
    await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the result card', 8000);
    await page.evaluate(() => history.back()); await until(page, () => window.lanternState().screen === 'menu', 'Back on the result card', 3000); await leaves('result card');
    // A reload mid-run opens the menu with no error, and Back there leaves.
    await open('en'); await run(); await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu after a reload');
    await leaves('reload');
    assert.deepEqual(errors, [], 'no page error on these paths');
    // 16. The first endless run says the banks rule as its own bold line.
    await open('en', { ...returning, 'lantern-intro': '[]', 'lantern-best-endless': '1' }); // an endless best keeps the mode open at night 3 (owner calls, 2026-12-01)
    await page.click('#endless'); await until(page, () => window.lanternState().playing, 'an endless run');
    assert.deepEqual(await page.evaluate(() => { const b = document.querySelector('#say b.rule'); return b && [b.textContent, getComputedStyle(b).display, Number(getComputedStyle(b).fontWeight) >= 600]; }), ['The banks cost a heart.', 'block', true], 'the banks rule stands out');
    // 18. The Controls card is called View and controls.
    await page.goto(`${base}/lantern/?lang=tr`); await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    assert.equal(await page.textContent('#controls h2'), 'Görünüm ve kontroller');
    // 5. At 206x458 (a phone at 200% zoom): the title clears the language button, the tools do not touch, and Settings' Back row is
    // solid and nothing is left under it at the end of the card.
    await page.setViewportSize({ width: 206, height: 458 }); await open('en');
    const menu = await page.evaluate(() => {
      const r = document.createRange(); r.selectNodeContents(document.querySelector('#menu h1')); const a = r.getBoundingClientRect(), b = document.getElementById('menuLanguage').getBoundingClientRect();
      const tools = [...document.querySelectorAll('#menuTools > *')].filter(el => el.getClientRects().length).map(el => el.getBoundingClientRect());
      const touch = tools.some((p, i) => tools.some((q, j) => i < j && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1));
      const words = [...document.querySelectorAll('#menuTools button')].filter(el => el.getClientRects().length).every(el => el.scrollWidth <= el.clientWidth + 1);
      return { title: a.right <= b.left || a.top >= b.bottom || a.bottom <= b.top, touch, words };
    });
    assert.deepEqual(menu, { title: true, touch: false, words: true }, '206x458: the menu');
    await page.click('#toSettings'); await until(page, () => window.lanternState().screen === 'settings', 'settings');
    const set = await page.evaluate(() => {
      const card = document.querySelector('#settings > div'); card.scrollTop = card.scrollHeight;
      const row = document.querySelector('#settings .back').parentElement, cs = getComputedStyle(row), top = row.getBoundingClientRect().top;
      const under = [...card.querySelectorAll('h2, b, small, span, p, button')].filter(el => !row.contains(el) && el.getClientRects().length && el.textContent.trim()).filter(el => el.getBoundingClientRect().bottom > top + 1).map(el => el.textContent.trim().slice(0, 30));
      return { solid: cs.opacity === '1' && /^rgb\(/.test(cs.backgroundColor), under };
    });
    assert.deepEqual(set, { solid: true, under: [] }, '206x458: Settings ends above a solid Back row');
    // 13. On its side in first person, the run's line sits off the river.
    await page.setViewportSize({ width: 844, height: 390 }); await open('tr', { ...returning, 'lantern-view': 'first' });
    await page.click('#play'); await until(page, () => window.lanternState().playing && window.lanternState().viewReady, 'a first-person run', 15000);
    await page.evaluate(() => { Object.assign(window.lanternSim(), { safe: 600, rocks: [], next: Infinity }); });
    const onRiver = await page.evaluate(() => {
      const s = window.lanternSim(), c = window.lanternCentre(), b = document.getElementById('say').getBoundingClientRect(), hits = [];
      for (let dy = -0.05; dy <= 3; dy += 0.02) { const [l, y] = window.lanternAt(c - 0.27, s.y + dy), [r] = window.lanternAt(c + 0.27, s.y + dy); if (y >= b.top && y <= b.bottom && l < b.right && r > b.left) hits.push(+dy.toFixed(2)); }
      return { text: document.getElementById('say').textContent, hits };
    });
    assert.deepEqual(onRiver, { text: 'Gece 3', hits: [] }, '844x390 first person: the line is off the river');
    await page.setViewportSize(first);
  },
  async 'lantern round six'(page) {
    // The fifth pair of blind first players (2026-12-01): EN on WebKit at 667x375 on its side with a return visit, TR on Chromium at
    // 360x640 upright. Each fix has a line here; the numbers are in NOTES.md, "Round six".
    const returning = { 'lantern-night': '2', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '160', 'lantern:set:river': 'classic', 'lantern-music': '0', 'notes.k': 'check' };
    const bad = [];
    page.on('response', r => { if (r.status() >= 400) bad.push(`${r.status()} ${new URL(r.url()).pathname}`); });
    await page.route('**/lab-api/board/lantern', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[]}' })); // the endless board, empty
    const open = async (lang, entries = returning, keep = false) => {
      await page.goto(`${base}/lantern/?lang=${lang}`);
      if (!keep) { await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries); await page.goto(`${base}/lantern/?lang=${lang}`); }
      await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    };
    const small = { width: 667, height: 375 }, short = { width: 360, height: 640 };
    // 17. A load at 667x375 asks for nothing that is missing (the blind pair's two 404s were /notes/button.js and /lab-api/river, which
    // the bare file server they used does not serve; production and this harness do).
    await page.setViewportSize(small); await open('en'); await sleep(600);
    assert.deepEqual(bad, [], 'no response of 400 or more while the menu loads at 667x375');
    // 2. On its side, the title clears the language button.
    const title = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#menu h1')); const a = r.getBoundingClientRect(), b = document.getElementById('menuLanguage').getBoundingClientRect(); return { right: Math.round(a.right), lang: Math.round(b.left), apart: a.right <= b.left || a.top >= b.bottom || a.bottom <= b.top }; });
    assert.ok(title.apart, `667x375: the title (right edge ${title.right}) clears the language button (left edge ${title.lang})`);
    // 1. Every menu screen keeps Back on screen at 667x375, and Escape goes back; in the shop it first folds How it works.
    for (const [button, screen] of [['#toSettings', 'settings'], ['#toBoard', 'board'], ['#toCredits', 'credits'], ['#toModes', 'modes'], ['#toShop', 'shop']]) {
      if (screen === 'credits') { await page.click('#toSettings'); await until(page, () => window.lanternState().screen === 'settings', 'settings'); } // round fifteen: Credits is in Settings
      await page.click(button); await until(page, screen => window.lanternState().screen === screen, screen, 4000, screen); await sleep(150);
      const back = await page.evaluate(screen => { const b = document.querySelector(`#${screen} .back`).getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { inside: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth, onTop: Boolean(hit?.closest('.back')) }; }, screen);
      assert.deepEqual(back, { inside: true, onTop: true }, `667x375 ${screen}: Back is on screen and nothing covers it`);
      if (screen === 'shop') { await page.click('#shopHow'); await page.keyboard.press('Escape'); assert.equal(await page.isVisible('#shopIntro'), false, 'Escape folds How it works first'); assert.equal(await page.evaluate(() => window.lanternState().screen), 'shop'); }
      if (screen === 'credits') { await page.keyboard.press('Escape'); await until(page, () => window.lanternState().screen === 'settings', 'Escape from Credits goes back to Settings', 3000); }
      await page.keyboard.press('Escape'); await until(page, () => window.lanternState().screen === 'menu', `Escape leaves ${screen}`, 3000);
    }
    // 4. At 360x640 in Turkish the menu's tools are one line each ("Emeği geçenler" wrapped). Round fifteen: the tools and each tile's name.
    await page.setViewportSize(short); await open('tr');
    const lines = await page.evaluate(() => [...document.querySelectorAll('#menuTools .foot button, #menuTools .tile > b')].filter(b => b.getClientRects().length).map(b => { const r = document.createRange(); r.selectNodeContents(b); return [b.textContent.trim(), new Set([...r.getClientRects()].map(x => Math.round(x.top))).size]; }));
    assert.ok(lines.length >= 5 && lines.every(([, n]) => n === 1), `360x640 tr: every tool on one line (${JSON.stringify(lines)})`);
    // 6. The shop at 360x640: a smaller reserve for the purchase line, How it works in three lines above the list, never over it, and a
    // wheel on the header scrolls the packs.
    await page.click('#toShop'); await sleep(150);
    const shopNow = () => page.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); return { got: Math.round(r('got').height), intro: document.getElementById('shopIntro').hidden ? null : Math.round(r('shopIntro').bottom), list: Math.round(r('shopList').top), scroll: document.getElementById('shopList').scrollTop, text: document.getElementById('shopIntro').textContent }; });
    const closed = await shopNow();
    assert.ok(closed.got <= 60, `the empty purchase line keeps two lines of room, no more (${closed.got} px; it was 72)`);
    await page.click('#shopHow'); const opened = await shopNow();
    assert.ok(opened.intro !== null && opened.intro <= opened.list + 1, `How it works ends above the list (${opened.intro} <= ${opened.list})`);
    assert.equal(opened.text.split('\n').length, 2, 'How it works is two lines (round twenty-two, changed on purpose: the stats line is gone)'); assert.doesNotMatch(opened.text, /Değiştiriciler sayfasında/, 'and no longer says where the stats are (round twenty-two)');
    const head = await page.evaluate(() => { const b = document.querySelector('#shopHead h2').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    if (page.context().browser().browserType().name() === 'webkit') await page.evaluate(() => document.querySelector('#shopHead h2').dispatchEvent(new WheelEvent('wheel', { deltaY: 240, bubbles: true }))); // mobile WebKit has no wheel to send
    else { await page.mouse.move(...head); await page.mouse.wheel(0, 240); }
    await sleep(250);
    assert.ok((await shopNow()).scroll > 30, 'a wheel on the header scrolls the packs');
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await until(page, () => window.lanternState().screen === 'menu', 'out of the shop', 3000);
    // 3. A number keeps its short neighbours on one line on a result card, and the text reads as before.
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run');
    await page.evaluate(() => { const s = window.lanternSim(); s.t = 41.5; s.taken = 2; s.embersMissed = 11; s.light = 0.0001; });
    await until(page, () => window.lanternState().screen === 'card', 'the result card', 8000);
    const card = await page.evaluate(() => ({ time: document.getElementById('resultTime').textContent, embers: document.getElementById('resultEmbers').textContent, parts: document.getElementById('bankParts').textContent,
      groups: [...document.querySelectorAll('#resultDetails .nw, #bankParts .nw, #sub .nw')].map(g => [g.textContent, g.getClientRects().length]) }));
    // Round seven: the embers line says "of the N you passed".
    assert.equal(card.time, 'Nehirde geçen süre: 41 sn'); assert.equal(card.embers, "Toplanan kor: 13 kordan 2'si"); assert.match(card.parts, /en az 3 kor/);
    for (const want of ['41 sn', 'az 3 kor)']) assert.ok(card.groups.some(([text]) => text.includes(want)), `"${want}" is one unbroken group (${JSON.stringify(card.groups)})`);
    assert.ok(card.groups.every(([, n]) => n === 1), 'no group breaks across lines');
    // 14. Each side mode's first start says what it is, once; the Tower says the banks cost a heart. lantern-intro: a JSON list of ids.
    await page.setViewportSize(small);
    await open('en', { ...returning, 'lantern-intro': 'not json', 'lantern-best-endless': '1', 'lantern-best-tower': '1' }); // bests keep both modes open at night 2 (owner calls, 2026-12-01)
    await page.click('#endless'); await until(page, () => window.lanternState().playing, 'an endless run');
    assert.match(await page.textContent('#say'), /^Endless river\. No dawn: it gets harder until the run ends\. The banks cost a heart/, 'the endless river says what it is the first time');
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern-intro')), '["endless"]', 'and remembers it (a damaged value reads as none)');
    await open('en', null, true); await page.click('#endless'); await until(page, () => window.lanternState().playing, 'a second endless run');
    assert.equal(await page.textContent('#say'), 'Endless river', 'the second start does not say it again');
    await open('en', null, true); await page.click('#toModes'); await page.evaluate(RETIRED_ROW); await page.click('#tower'); await until(page, () => window.lanternState().playing, 'a climb');
    assert.match(await page.textContent('#say'), /Here the banks cost a heart/, 'the Tower says the banks cost a heart before the first bank');
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern-intro')), '["endless","tower"]');
    // 12. The practice's field rock: a boat carried off its lane without the player's steering is told it drifted (tutorial.js, as the page loads it).
    const why = await page.evaluate(async () => {
      const T = await import('./tutorial.js?v=12'), S = await import('./sim.js?v=25'), s = S.create(2026, 1, false, []), tutor = T.createTutor(); T.startTutor(s, tutor); const start = s.x;
      const aim = () => { if (tutor.at === 0) return start + 0.19; if (!tutor.item) return s.x; const { x, y } = tutor.item, c = S.centre(s, y); return tutor.at === 4 ? c + (x > c ? -1 : 1) * S.half(s, y) * 0.51 : x; }; // as tutorial.test.mjs steers
      for (let i = 0; i < 4000 && !(tutor.at === 5 && tutor.field); i++) { const w = aim(); if (Math.abs(w - s.x) > 0.014) tutor.steering = true; T.stepTutor(s, tutor, w); }
      if (!(tutor.at === 5 && tutor.field)) return 'never reached the field rock';
      s.x = tutor.item.x + (tutor.item.x > S.centre(s, s.y) ? -0.08 : 0.08);
      for (let i = 0; i < 1000; i++) if (T.stepTutor(s, tutor, s.x) === 'retry') return tutor.why;
      return 'no retry';
    });
    assert.equal(why, 'drift', 'carried off the lane by the river, not steered');
    assert.ok(/tutorial\.js\?v=15/.test(await page.content()), 'the page loads that tutorial.js');
  },
  async 'lantern round four'(page) {
    // The third pair of blind first players (2026-12-01): EN at 390x844 upright, TR at 844x390 on its side. Each fix has a line here.
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '120', 'lantern-steer-independent': '1', 'lantern:set:river': 'classic', 'lantern-music': '0', 'notes.k': 'check' };
    const open = async (lang, entries = returning) => {
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    };
    const play = async () => { await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run'); };
    const upright = { width: 390, height: 844 }, sideways = { width: 844, height: 390 };
    // 1. Look-ahead. Every TR death was a rock seen under a second before impact. On its side the boat rests lower and the lit route runs
    // to the top, so the lit river ahead is at least as long as upright; the run's lines, Dawn % and its bar sit beside the river.
    // Measured from rendered pixels (NOTES, round four): warning time on its side went from 0.92 s to 1.63 s, upright 1.47 s.
    const lit = () => page.evaluate(() => { const { row, reach, unit } = window.lanternState(); return (row - reach) * innerHeight / unit; });
    const rockAt = ahead => page.evaluate(async ahead => {
      const s = window.lanternSim(); Object.assign(s, { safe: 9999, embers: [], next: Infinity }); s.light = 1;
      const rock = { kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false, x: 0.5, x0: 0.5, y: s.y + ahead, y0: s.y + ahead, rad: 0.05 }; s.rocks = [rock];
      const say = document.getElementById('say'), warn = document.getElementById('warn'); say.textContent = 'Her kaya bir can götürür. Kayaların etrafından dolaş.'; say.style.opacity = '1'; warn.textContent = 'Alev azalıyor'; warn.classList.add('on');
      const end = performance.now() + 400; await new Promise(done => { const hold = () => { rock.y = rock.y0 = s.y + ahead; if (performance.now() < end) requestAnimationFrame(hold); else done(); }; hold(); });
      const [x, y, r] = window.lanternAt(rock.x, rock.y, rock.rad), c = document.getElementById('c'), k = c.width / innerWidth;
      const px = c.getContext('2d').getImageData(Math.round((x - r) * k), Math.round((y - r) * k), Math.max(1, Math.round(2 * r * k)), Math.max(1, Math.round(2 * r * k))).data; let top = 0;
      for (let i = 0; i < px.length; i += 4) top = Math.max(top, 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
      const boxes = ['say', 'warn', 'big', 'dawnBar', 'hud', 'pause', 'rival', 'fedNote'].flatMap(id => { const el = document.getElementById(id); if (!el || el.hidden || getComputedStyle(el).display === 'none' || Number(getComputedStyle(el).opacity) < 0.5) return [];
        if (['say', 'warn', 'big'].includes(id)) { const range = document.createRange(); range.selectNodeContents(el); return [...range.getClientRects()].map(b => [id, b]); } return [[id, el.getBoundingClientRect()]]; });
      const river = [innerWidth / 2 - window.lanternState().unit / 2, innerWidth / 2 + window.lanternState().unit / 2];
      say.style.opacity = '0'; warn.classList.remove('on');
      return { onScreen: y - r >= 0, top: Math.round(top), over: boxes.filter(([, b]) => b.width && b.right > river[0] && b.left < river[1] && b.top < y + r).map(([id]) => id) };
    }, ahead);
    await page.setViewportSize(upright); await open('en'); await play(); const tall = await lit();
    await page.setViewportSize(sideways); await open('tr'); await play(); const wide = await lit(), sideRock = await rockAt(1.1);
    assert.ok(tall > 1.1 && wide >= tall, `the lit river ahead on its side is at least as long as upright (${wide.toFixed(2)} against ${tall.toFixed(2)} river widths)`);
    assert.deepEqual({ ...sideRock, top: sideRock.top >= 100 }, { onScreen: true, top: true, over: [] }, `a rock 1.1 river widths ahead on its side, past where the old layout's light ended (0.89): on screen, lit (brightest ${sideRock.top}), under no line or HUD`);
    await page.setViewportSize(upright);
    // 3. (Stats on retry: a bought stat was used up when the next night started. Round eighteen-A made stats knob steps that stay set.)
    await open('en'); await play(); await page.evaluate(() => { const s = window.lanternSim(); s.safe = 600; s.rocks = []; s.warm = 0; s.light = 0.0001; });
    await until(page, () => window.lanternState().screen === 'card', 'the flame goes out', 15000);
    await page.click('#sameRiver'); await until(page, () => window.lanternState().playing, 'Same river');
    // 6. A spoken line never shows behind a card.
    await page.evaluate(() => { const say = document.getElementById('say'); say.textContent = 'Missed that one.'; say.style.opacity = '1'; }); await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused');
    assert.equal(await page.evaluate(() => document.getElementById('say').style.opacity), '0', 'the pause card hides the spoken line');
    // 4 and 5. On its side, Game mode and the shop show Back and every line, with nothing cut off.
    await page.setViewportSize(sideways);
    for (const lang of ['en', 'tr']) {
      await open(lang); await page.click('#toModes');
      // Round sixteen: the Modifiers sheet is longer than a phone on its side, so it scrolls, and says so (honest bottom); no line runs off
      // its sides.
      const modes = await page.evaluate(() => { const box = document.querySelector('#modes > div'), back = box.querySelector('.back').getBoundingClientRect(), scrolls = box.scrollHeight > box.clientHeight + 1;
        return { back: back.top >= 0 && back.bottom <= innerHeight && back.right <= innerWidth, lines: [...box.querySelectorAll('small, button')].filter(el => el.getClientRects().length).every(el => { const b = el.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; }), honest: scrolls === box.classList.contains('below') }; });
      assert.deepEqual(modes, { back: true, lines: true, honest: true }, `${lang} Game mode on its side`);
      await page.click('#modes .back'); await page.click('#toShop');
      const shop = await page.evaluate(() => { const back = document.querySelector('#shop .back').getBoundingClientRect(), list = document.getElementById('shopList'); list.scrollTop = 1e6; const after = document.querySelector('#shop .back').getBoundingClientRect();
        return { back: back.top >= 0 && back.bottom <= innerHeight && after.top === back.top, got: document.getElementById('got').getBoundingClientRect().bottom <= list.getBoundingClientRect().top + 1 || document.getElementById('got').getBoundingClientRect().right <= list.getBoundingClientRect().left + 1 }; });
      assert.deepEqual(shop, { back: true, got: true }, `${lang} the shop on its side: Back stays put while the packs scroll; the purchase line is beside or above them`);
    }
    // 2. The rock line on a first run comes when the first rock is in reach and before any hit, even with the reeds line held up (TR on its
    // side drifted into the reeds and the rock line came three seconds late; the old rule waited for the line to go).
    // A newcomer past How to play (round fifteen).
    await open('tr', { 'lantern-music': '0', 'notes.k': 'check', 'lantern-howto-seen': '1' }); await play();
    const rockLine = await page.evaluate(async () => {
      const s = window.lanternSim(), say = document.getElementById('say'), end = performance.now() + 15000, hearts = s.hearts; let reach = null, said = null, hurt = null;
      await new Promise(done => { const tick = () => { const t = s.t;
        if (said === null && t > 4 && say.textContent !== 'Her kaya bir can götürür. Kayaların etrafından dolaş.') { say.textContent = 'Sazlar seni tutar ve alevini azaltır. Açık suya yönel.'; say.style.opacity = '1'; } // another line held up when the rock comes
        if (reach === null && s.rocks.some(k => !k.ice && (!k.kind || k.kind === 'hidden' || k.kind === 'chaser') && k.y - s.y > 0.15 && k.y - s.y < 1.3)) reach = t;
        if (said === null && say.style.opacity === '1' && say.textContent === 'Her kaya bir can götürür. Kayaların etrafından dolaş.') said = t;
        if (hurt === null && s.hearts < hearts) hurt = t;
        if (said !== null || performance.now() > end || window.lanternState().screen !== 'play') done(); else requestAnimationFrame(tick); }; tick(); });
      return { reach, said, hurt };
    });
    assert.ok(rockLine.reach !== null && rockLine.said !== null && rockLine.said - rockLine.reach <= 0.25 && (rockLine.hurt === null || rockLine.said <= rockLine.hurt), `the rock line comes with the first rock and before the first hit (${JSON.stringify(rockLine)})`);
    // 6. A reason in the practice is said once: missing embers again and again said "Missed that one." each time.
    await page.setViewportSize(upright); await open('en'); await page.evaluate(() => document.getElementById('toTutor').click()); await until(page, () => window.lanternState().playing, 'the practice');
    const missed = await page.evaluate(async () => {
      const { centre, half } = await import('/lantern/sim.js?v=25');
      const river = window.lanternSim(), firstX = river.x, limit = performance.now() + 40000, said = [], say = document.getElementById('say');
      const keyEvent = (type, key) => window.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
      let held = '', last = '';
      const steer = x => { const dx = x - river.x, key = dx > 0.016 ? 'ArrowRight' : dx < -0.016 ? 'ArrowLeft' : ''; if (key === held) return; if (held) keyEvent('keyup', held); if (key) keyEvent('keydown', key); held = key; };
      try {
        while (performance.now() < limit && window.lanternState().screen === 'play' && (window.lanternState().tutorRepeats[1] || 0) < 3) {
          const state = window.lanternState(), v = say.style.opacity === '1' ? say.textContent : '';
          if (v !== last) { if (v) said.push(v); last = v; }
          const pickup = river.embers.find(e => !e.got && e.y >= river.y - 0.1); let goal = river.x;
          if (state.tutor === 0) goal = firstX + 0.19;
          if (state.tutor === 1 && pickup) { const c = centre(river, pickup.y); goal = c + (pickup.x > c ? -1 : 1) * half(river, pickup.y) * 0.6; } // steer away from every ember
          steer(goal); await new Promise(done => requestAnimationFrame(done));
        }
      } finally { if (held) keyEvent('keyup', held); }
      return { missed: said.filter(v => v === 'Missed that one.').length, repeats: window.lanternState().tutorRepeats[1] };
    });
    assert.deepEqual(missed, { missed: 1, repeats: 3 }, 'three failed ember lessons say "Missed that one." once');
    await page.setViewportSize(sideways);
    // 6. The practice on its side: its line on at most two lines, clear of the HUD and the pause button; Skip beside the river.
    for (const lang of ['en', 'tr']) {
      await open(lang); await page.evaluate(() => document.getElementById('toTutor').click()); await until(page, () => window.lanternState().playing && window.lanternState().tutor === 0 && document.getElementById('tip').textContent.length > 10, 'the practice and its first line');
      const tip = await page.evaluate(() => { const el = document.getElementById('tip'), range = document.createRange(); range.selectNodeContents(el); const lines = new Set([...range.getClientRects()].map(b => Math.round(b.top))).size, box = range.getBoundingClientRect();
        const skip = document.getElementById('tutSkip'); skip.hidden = false; const k = skip.getBoundingClientRect(), half = window.lanternState().unit / 2; skip.hidden = true;
        const clear = ['hud', 'pause'].every(id => { const b = document.getElementById(id).getBoundingClientRect(); return !(box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top); });
        return { words: el.textContent.length > 10, lines: lines <= 2, clear, skip: k.left >= innerWidth / 2 + half && k.right <= innerWidth && k.bottom <= innerHeight }; });
      assert.deepEqual(tip, { words: true, lines: true, clear: true, skip: true }, `${lang} the practice line and Skip on its side ${JSON.stringify(tip)}`);
    }
  },
  async 'lantern shop taps'(page) {
    // The owner's shop notes (2026-11-29). The first tap on an owned thing uses it or switches it and marks it chosen, with a cue that
    // a second tap shows it; the second tap shows it. The tap that closes a showing reaches nothing under it. A rainbow opens from
    // nothing: it never flashes as a whole ring first.
    const state = () => page.evaluate(() => window.lanternState());
    const saved = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('lantern-')).map(k => [k, localStorage.getItem(k)])));
    const chosen = id => page.$eval(`[data-item="${id}"]`, b => b.classList.contains('chosen'));
    await page.goto(`${base}/lantern/?lang=en`);
    await page.evaluate(() => { localStorage.clear(); for (const [k, v] of Object.entries({ 'lantern-night': '2', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-owned': '["red","vbow","burst"]' })) localStorage.setItem(k, v); });
    await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    await page.click('#toShop');
    assert.match(await page.textContent('#packs'), /Choose one to use it or switch it on\. Choose it again to see it\./, 'the hint under a pack says what each tap does');
    // The first tap wears the boat and marks it chosen; nothing is shown yet. The chosen tile carries a badge, and the line under the pack says to tap again.
    await page.click('[data-item="red"]'); let st = await state();
    assert.equal(st.looking, '', 'the first tap shows nothing'); assert.equal(st.worn.boat, 'red', 'the first tap wears the boat'); assert.equal(JSON.parse((await saved())['lantern-worn']).boat, 'red'); assert.ok(await chosen('red'), 'the boat is chosen');
    const cue = await page.evaluate(() => { const b = document.querySelector('[data-item="red"]'), a = getComputedStyle(b, '::after'), line = b.closest('.pack').querySelector('.again'), r = line?.getBoundingClientRect(); return { badge: a.content, size: parseFloat(a.width), line: line?.textContent, font: line && parseFloat(getComputedStyle(line).fontSize), shown: Boolean(r && r.height && r.bottom <= innerHeight + 400) }; });
    assert.match(cue.badge, /▶/, 'the chosen tile carries a ▶ badge'); assert.ok(cue.size >= 18, `the badge is ${cue.size} px`);
    assert.ok(cue.shown && cue.line === 'Choose it again to see it', `the line under the pack says to tap again: ${cue.line}`); assert.ok(cue.font >= 14, `the cue is ${cue.font} px`);
    // A crash: the first tap switches it on; the button under the pack switches it off without showing it.
    await page.click('[data-item="burst"]'); assert.equal((await state()).looking, ''); assert.deepEqual(JSON.parse((await saved())['lantern-crash']), ['burst'], 'the first tap switches a crash on');
    await page.click('[data-switch="burst"]'); assert.deepEqual(JSON.parse((await saved())['lantern-crash']), [], 'the button under the pack switches it off'); assert.equal((await state()).looking, '', 'the switch shows nothing');
    // The second tap on the chosen boat shows it.
    await page.locator('[data-item="oak"]').scrollIntoViewIfNeeded(); const box = await page.locator('[data-item="oak"]').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    const before = await saved();
    await page.click('[data-item="red"]'); st = await state(); assert.equal(st.looking, 'boat', 'the second tap shows it'); assert.equal(st.peek, 'red');
    // The tap that closes it, right over the oak boat's tile, reaches nothing: by finger, by mouse, and as a click that follows the
    // pointerdown at once (as iOS sends a tap's click to whatever is under the finger by then).
    for (const how of ['finger', 'mouse', 'click after pointerdown']) {
      if (!(await state()).looking) await page.click('[data-item="red"]');
      assert.equal((await state()).looking, 'boat', `${how}: showing`);
      if (how === 'finger') await page.touchscreen.tap(x, y); else if (how === 'mouse') await page.mouse.click(x, y);
      else await page.evaluate(([x, y]) => { document.getElementById('look').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: 'touch', isPrimary: true })); document.elementFromPoint(x, y).click(); }, [x, y]);
      await until(page, () => !window.lanternState().looking, `${how}: the showing closes`, 4000); await sleep(500); st = await state(); // then time for a stray click to land
      assert.equal(st.looking, '', `${how}: no other showing opens`); assert.equal(st.screen, 'shop', `${how}: the shop is back`); assert.equal(st.worn.boat, 'red', `${how}: the boat under the tap is not worn`);
      assert.ok(await chosen('red') && !(await chosen('oak')), `${how}: nothing new is chosen`); assert.deepEqual(await saved(), before, `${how}: no save changes`);
    }
    // The rainbow: every arc of the bow runs forwards from the left bank, over two showings, so no frame draws a whole ring.
    await page.evaluate(() => { window.__backwards = []; window.__bows = 0; const arc = CanvasRenderingContext2D.prototype.arc; CanvasRenderingContext2D.prototype.arc = function (x, y, r, a, b, ccw) { if (this.canvas.id === 'c' && a === Math.PI && !ccw) { window.__bows++; if (b < a) window.__backwards.push(b - a); } return arc.apply(this, arguments); }; });
    await page.locator('[data-item="vbow"]').scrollIntoViewIfNeeded(); await page.click('[data-item="vbow"]'); assert.equal((await state()).looking, '', 'the first tap switches the rainbow');
    await page.click('[data-item="vbow"]'); assert.equal((await state()).looking, 'win', 'the second tap shows it');
    await until(page, () => window.lanternState().win === 'vbow', 'the rainbow plays', 4000);
    await until(page, () => window.lanternState().win !== 'vbow', 'the rainbow ends', 5000); await until(page, () => window.lanternState().win === 'vbow', 'the rainbow plays again', 5000);
    await sleep(300); assert.deepEqual(await page.evaluate(() => window.__backwards), [], 'no frame draws the rainbow backwards as a whole ring'); assert.ok(await page.evaluate(() => window.__bows > 30), 'the bow was drawn');
    await page.click('#look'); assert.equal((await state()).looking, '');
  },
  async 'lantern blocked storage'(page) {
    // Review round of 2026-11-30: a browser that throws on every localStorage access (blocked site data) still shows the menu, and Play starts a run.
    await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } }); });
    // Round fifteen: with nothing saved the page counts as a first visit, so it opens on How to play; Escape goes on to the menu.
    await page.goto(`${base}/lantern/?lang=en`); await until(page, () => window.lanternState?.().screen === 'tutor', 'How to play with storage blocked');
    await page.keyboard.press('Escape'); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu with storage blocked');
    assert.equal(await page.evaluate(() => { try { localStorage; return 'open'; } catch { return 'blocked'; } }), 'blocked', 'the init script blocks storage');
    assert.ok(await page.isVisible('#play'), 'Play is on the menu');
    await page.click('#play'); await until(page, () => window.lanternState().playing && window.lanternState().screen === 'play', 'Play starts a run with storage blocked');
  },
  async 'lantern review fixes'(page) {
    // Review round of 2026-11-30 (NOTES.md): a late mode module, damaged saves, the music switches, double taps across a screen change, a pack left mid-spin.
    const state = () => page.evaluate(() => window.lanternState());
    const seed = extra => page.evaluate(extra => { localStorage.clear(); for (const [k, v] of Object.entries({ 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', ...extra })) localStorage.setItem(k, v); }, extra);
    await page.goto(`${base}/lantern/?lang=en`);
    // Damaged saves load, and every number read from them is clamped (lantern-stats, -bank, -rebirths, -board, the bests). The stored text is not rewritten.
    const damaged = { 'lantern-stats': '{"hearts":"9e999","barrier":1e9,"calm":-4,"wick":"x","pull":2.7}', 'lantern-bank': '-50.5', 'lantern-rebirths': '1e12', 'lantern-best-3': '250', 'lantern-best-level': '9999',
      'lantern-board': '[{"n":{"x":1},"s":5,"d":"2026-11-30"},{"n":"Ok","s":3,"d":""}]' };
    await seed(damaged); await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'menu over a damaged save');
    let st = await state();
    assert.deepEqual(st.stats, { hearts: 0, barrier: 2, calm: 0, wick: 0, pull: 2 }, 'each stat is clamped to 0..its top, and a non-finite one is 0');
    assert.equal(st.bank, 0, 'a negative bank reads as 0'); assert.equal(st.reborn, 999, 'rebirths are capped');
    assert.deepEqual(st.board.map(r => r.n), ['Ok'], 'a board row whose name is not text is skipped');
    assert.match(await page.textContent('#about'), /Best 100%\./, 'a night best reads at most 100%'); assert.match(await page.textContent('#tower'), /levels cleared: all of sector 1 and 50 of 50 in sector 2$/, 'the best level stays in range');
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern-stats')), damaged['lantern-stats'], 'reading does not rewrite the save');
    assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('lantern-stats-free'))), { hearts: 0, barrier: 2, calm: 0, wick: 0, pull: 2 }, 'the grant keeps the clamped levels (round eighteen-A)');
    // A mode chosen while its module is still loading does not open over a run started meanwhile, and two quick taps build it once.
    // Round sixteen: Spark is a modifier, so the mode is Race, on the menu (night 8 opens it).
    await seed({ 'lantern-bank': '500', 'lantern-night': '8' }); await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    let release; const held = new Promise(done => { release = done; });
    await page.route(/\/lantern\/modes\/race\.js/, async route => { await held; return route.continue(); });
    await page.click('#menu [data-mode="race"]'); await page.click('#menu [data-mode="race"]');
    await sleep(400); await page.click('#play'); await until(page, () => window.lanternState().playing, 'a night starts while the mode loads');
    release(); await until(page, () => window.lanternState().modeBuilds >= 1, 'the mode module arrives'); await sleep(500);
    st = await state(); assert.equal(st.screen, 'play', 'the late mode card does not cover the run'); assert.equal(await page.evaluate(() => window.lanternMode()), null, 'no mode is chosen');
    assert.ok(st.playing, 'the night goes on'); assert.equal(st.modeBuilds, 1, 'two quick taps build the mode once');
    await page.unroute(/\/lantern\/modes\/race\.js/);
    // Pause, then a double tap on Menu: the second tap does not reach the button under it on the menu.
    await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused');
    { const b = await page.locator('#toMenu').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y); }
    await sleep(500); st = await state(); assert.equal(st.screen, 'menu', `a double tap on the pause card's Menu stays on the menu (${st.screen})`); assert.ok(!st.playing);
    // The music switches on the pause card and in Settings always agree, and music follows the last one used. Round fifteen took the
    // menu's switch away (the mute button is a different control: it silences every sound).
    const music = () => page.evaluate(() => [window.lanternState().music, window.lanternSet().music, document.querySelector('#card button.music').textContent]);
    await page.click('#toSettings'); await page.click('#setRows [data-setting="music"] [data-value="0"]'); await page.click('#settings .back'); await sleep(400);
    assert.deepEqual(await music(), [false, '0', 'Music: off'], 'Settings turns music off');
    await page.click('#toSettings'); await page.click('#setRows [data-setting="music"] [data-value="1"]'); assert.deepEqual(await music(), [true, '1', 'Music: on'], 'Settings turns it on, and the card agrees');
    await page.click('#setRows [data-setting="music"] [data-value="0"]'); assert.deepEqual(await music(), [false, '0', 'Music: off'], 'Settings turns it off again');
    await page.click('#settings .back'); await sleep(400);
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'a night'); await page.keyboard.press('Escape'); await until(page, () => window.lanternState().paused, 'paused');
    await page.click('#card button.music'); assert.deepEqual((await music()).slice(0, 2), [true, '1'], 'the pause switch turns it on, and Settings agrees');
    await page.click('#toMenu'); await sleep(400);
    // A double tap on the shop's Back reaches nothing on the menu: no night starts and no stat is spent.
    await page.evaluate(() => localStorage.setItem('lantern-stats', '{"hearts":1}')); await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    await page.click('#toShop'); await sleep(400);
    { const b = await page.locator('#shop .back').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y); }
    await sleep(500); st = await state(); assert.equal(st.screen, 'menu', `a double tap on the shop's Back stays on the menu (${st.screen})`); assert.ok(!st.playing, 'no night starts');
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern-stats')), '{"hearts":1}', 'no stat is spent');
    // Leaving the shop while a pack opens keeps the find: back in the shop, the line says what was found.
    await page.click('#toShop'); await sleep(400); await page.click('[data-pack="boat"]'); await page.click('#shop .back');
    await sleep(3500); await page.click('#toShop'); assert.match(await page.textContent('#got'), /^You found: .+!/, 'the find is shown on coming back');
  },
  async 'lantern compact menu and results'(page) {
    await page.goto(`${base}/lantern/`);
    const defaultSize = page.viewportSize();
    const sizes = [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 844, height: 390 }, defaultSize];
    const returning = {
      'lantern-night': '50', 'lantern-tutorial': '1', 'lantern-bank': '120', 'lantern-best-50': '96', 'lantern-rebirths': '2',
      'lantern-stats': '{"hearts":1,"barrier":1,"calm":1,"wick":1,"pull":1}',
      'notes.k': 'check',
    };
    const dareSeed = 'k2j9x', dareName = 'AlexandertheWide';
    const dare = `${dareSeed}.99999.1.${dareName}`;
    const dareDone = JSON.stringify({ k: `${parseInt(dareSeed, 36)}.99999.1.${dareName}`, n: 100000, seed: parseInt(dareSeed, 36), extra: 1 });
    const seed = entries => page.evaluate(entries => {
      localStorage.clear();
      for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    }, entries);
    for (const size of new Map(sizes.map(size => [`${size.width}x${size.height}`, size])).values()) {
      await page.setViewportSize(size);
      for (const lang of ['en', 'tr']) {
        for (const kind of ['first', 'returning', 'dare']) {
          const label = `${size.width}x${size.height} ${lang} ${kind}`;
          // Round fifteen: 'first' is a newcomer past How to play.
          await seed(kind === 'first' ? { 'lantern-howto-seen': '1' } : kind === 'returning' ? returning : { ...returning, 'lantern-dare-done': dareDone });
          await page.goto(`${base}/lantern/?lang=${lang}${kind === 'dare' ? `&dare=${dare}` : ''}`);
          await until(page, () => window.lanternState, 'Lantern menu loads');
          if (kind !== 'first') await until(page, () => document.getElementById('notes-button'), 'feedback button');
          // A dare link reaches the full menu through More, one way; everyone else sees it at once (round fifteen: a newcomer too).
          if (kind !== 'dare') assert.ok(await page.isHidden('#moreOptions'), `${label}: no More on the full menu`);
          else { await page.click('#moreOptions'); assert.ok(await page.isHidden('#moreOptions'), `${label}: More leads one way, with no Less`); }
          for (const control of ['#toTutor', '#toSettings', '#mute', '#toModes', '#toShop', '#endless', '#daily', '#recordMenu input', '#recordMenu a']) {
            assert.ok(await page.isVisible(control), `${label}: ${control}`);
          }
          if (kind === 'returning') assert.ok(await page.isVisible('#less') && await page.isVisible('#more'), `${label}: night arrows`);
          if (kind === 'dare') assert.ok(await page.isVisible('#dareGo') && await page.isVisible('#dareAgain'), `${label}: dare actions`);
          await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))); // round seventeen: menuRoom drops a line one frame after a layout (More, the river's fetch); measure after it
          const problems = await page.evaluate(() => {
            const problems = [];
            const checkScroll = (name, node) => {
              if (node.scrollHeight > node.clientHeight) problems.push(`${name} scrolls (${node.scrollHeight} > ${node.clientHeight})`);
            };
            checkScroll('document', document.scrollingElement);
            checkScroll('menu', document.getElementById('menu'));
            checkScroll('menu content', document.getElementById('menuContent'));
            const controls = [...document.querySelectorAll('#menu button, #ordinaryPlay, #recordMenu .lab-toggle, #recordMenu .lab-notice a, #notes-button')].filter(el => el.getClientRects().length);
            const content = [...document.querySelectorAll('#menuMain h1, #menuMain > p:not(:has(button)), #dareText, #recordMenu .lab-notice')].filter(el => el.getClientRects().length);
            const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            const { x, unit, row } = window.lanternState();
            const boatX = innerWidth / 2 + (x - 0.5) * unit, boatY = innerHeight * row;
            const boat = { left: boatX - unit * 0.05, right: boatX + unit * 0.05, top: boatY - unit * 0.09, bottom: boatY + unit * 0.045 };
            const targets = controls.map(el => ({ name: el.id || el.className, box: el.getBoundingClientRect() }));
            for (const [i, { name, box }] of targets.entries()) {
              if (box.width < 44 || box.height < 44) problems.push(`${name} is smaller than 44px`);
              for (const other of targets.slice(i + 1)) if (overlaps(box, other.box)) problems.push(`${name} overlaps ${other.name}`);
            }
            for (const { name, box } of [...targets, ...content.map(el => ({ name: el.id || el.className, box: el.getBoundingClientRect() }))]) {
              if (box.top < 0 || box.bottom > innerHeight || box.left < 0 || box.right > innerWidth) problems.push(`${name} leaves the screen`);
              if (overlaps(box, boat)) problems.push(`${name} overlaps the boat`);
            }
            return problems;
          });
          assert.deepEqual(problems, [], label);
          if (kind !== 'returning') continue;
          // One layout every time (owner, 2026-11-29): no button moves when the night changes, the music switches, Settings opens and
          // closes, or the page loads again.
          const rects = () => page.evaluate(() => [...document.querySelectorAll('#menu button, #recordMenu .lab-toggle')].filter(el => el.getClientRects().length).map(el => { const r = el.getBoundingClientRect(); return `${el.id || el.className} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`; }));
          const first = await rects();
          await page.click('#less'); assert.deepEqual(await rects(), first, `${label}: an earlier night moves no button`); await page.click('#more');
          await page.click('#mute'); assert.deepEqual(await rects(), first, `${label}: the mute button moves no button`); await page.click('#mute');
          await page.click('#toSettings'); await page.click('#settings .back'); assert.deepEqual(await rects(), first, `${label}: Settings and back moves no button`);
          await page.reload(); await until(page, () => window.lanternState?.().screen === 'menu', 'the menu again'); await until(page, () => document.getElementById('notes-button'), 'feedback button');
          assert.deepEqual(await rects(), first, `${label}: the same layout after a reload`);
        }
      }
    }

    await page.setViewportSize({ width: 360, height: 640 });
    await seed({ 'lantern-night': '3', 'lantern-best-3': '40', 'lantern-music': '0', 'hf-lab-send-localhost': '1' });
    await page.goto(`${base}/lantern/?lang=en`);
    await page.click('#play');
    await until(page, () => window.lanternState().playing, 'a story run starts');
    await page.evaluate(() => {
      const s = window.lanternSim();
      Object.assign(s, { y: 20, t: 12, taken: 7, embersMissed: 0, grazes: 3, hearts: 2, safe: 5, light: 0.00001, warm: 0, next: Infinity, rocks: [] });
      s.embers = [0.45, 0.5].map(delta => ({ x: s.x, y: s.y - delta, got: false, kind: 'ember' }));
    });
    await until(page, () => window.lanternState().screen === 'card', 'the story run ends');
    assert.ok(await page.isVisible('#resultDetails') && await page.isVisible('#dareRow'), 'stats and the dare appear without a tap');
    assert.deepEqual(await page.locator('#resultDetails li:not([hidden])').allTextContents(), [
      'Time on river: 12s', 'Embers: caught 7 of the 9 you passed', 'Near misses: 3', 'Night best: 40%',
    ]);
    assert.ok(await page.locator('#card > div').evaluate(card => {
      const r = card.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && card.scrollHeight <= card.clientHeight && document.scrollingElement.scrollHeight <= document.scrollingElement.clientHeight;
    }), 'the result fits 360x640 with the dare');
    for (let i = 0; i < 40 && !labRuns(page, 'lantern').length; i++) await sleep(50);
    const [{ data: { summary } }] = labRuns(page, 'lantern');
    const { riverSeconds, embersCaught, embersPassed, grazes, hearts, bestNightPct } = summary;
    assert.deepEqual({ riverSeconds, embersCaught, embersPassed, grazes, hearts, bestNightPct }, {
      riverSeconds: 12, embersCaught: 7, embersPassed: 9, grazes: 3, hearts: 2, bestNightPct: 40,
    }, 'the record carries the numbers shown on the card, and the hearts a flame-out card leaves off');
  },
  async 'lantern hazard round'(page) {
    // Two blind first players (2026-12-01, experiments/lantern/NOTES.md "Hazard readability round"): far rocks were too dark to read,
    // the HUD covered the top of the river, nobody said rocks cost a heart, powers showed no time left, a first result said "Personal best",
    // a gentle river swallowed a bought heart, the shop moved its buttons after a purchase and the record notice filled the menu.
    await page.setViewportSize({ width: 390, height: 844 });
    const open = async (entries, lang = 'en') => {
      await page.goto(`${base}/lantern/?lang=${lang}`);
      await page.evaluate(entries => { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);
      await page.goto(`${base}/lantern/?lang=${lang}`); await until(page, () => window.lanternState?.().screen === 'menu', 'menu');
    };
    const returning = { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'lantern-steer-independent': '1', 'lantern:set:river': 'classic', 'notes.k': 'check' };
    const play = async () => { await page.click('#play'); await until(page, () => window.lanternState().playing, 'a run'); };
    const ROCK = { kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false };
    // A rock far up the river, above the lamp's light and the blue route band: its brightest pixel, with hazard outlines on and off.
    const far = () => page.evaluate(async ROCK => {
      const s = window.lanternSim(), c = document.getElementById('c'), unit = Math.min(c.width, c.height * 0.62), left = (c.width - unit) / 2;
      Object.assign(s, { safe: 9999, embers: [], next: Infinity }); const rock = { ...ROCK, x: 0.5, x0: 0.5, y: s.y + 1.25, y0: s.y + 1.25, rad: 0.05 }; s.rocks = [rock];
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      const x = Math.round(left + rock.x * unit), y = Math.round(c.height * window.lanternState().row - (rock.y - s.y) * unit), r = Math.round(0.05 * unit * 1.25);
      const px = c.getContext('2d').getImageData(x - r, y - r, 2 * r, 2 * r).data; let top = 0;
      for (let i = 0; i < px.length; i += 4) top = Math.max(top, 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
      return Math.round(top);
    }, ROCK);
    const lit = {};
    for (const outline of ['1', '0']) { await open({ ...returning, 'lantern:set:outline': outline }); await play(); lit[outline] = await far(); }
    assert.ok(lit['1'] >= 90 && lit['1'] - lit['0'] >= 50, `a far rock reads with its rim and not without (${lit['1']} against ${lit['0']})`);
    // A rock or ember under a HUD part fades that part; it comes back when the river is clear.
    const under = id => page.evaluate(async ([id, ROCK]) => {
      const s = window.lanternSim(), c = document.getElementById('c'), dpr = c.width / innerWidth, unit = Math.min(c.width, c.height * 0.62), left = (c.width - unit) / 2;
      const b = document.getElementById(id).getBoundingClientRect(), cx = (b.left + b.right) / 2 * dpr, cy = (b.top + b.bottom) / 2 * dpr, rock = { ...ROCK, x: (cx - left) / unit, x0: (cx - left) / unit, rad: 0.03 };
      // The game advances the river before drawing. Track it on every sim tick, even
      // when several ticks run between frames and the bar is only six pixels high.
      const ahead = (c.height * window.lanternState().row - cy) / unit;
      s.rocks = [{ ...rock, y: s.y + ahead, get y0() { return s.y + ahead; } }];
      const el = document.getElementById(id), see = () => el.classList.contains('see'), opacity = () => Number(getComputedStyle(el).opacity);
      const sample = async ready => {
        const end = performance.now() + 3000;
        do { await new Promise(done => requestAnimationFrame(done)); } while (!ready() && performance.now() < end);
      };
      const start = performance.now();
      await sample(() => id === 'hearts' ? see() || opacity() !== 1 || performance.now() - start >= 900 : see() && opacity() < 0.5);
      const faded = [see(), opacity()];
      s.rocks = [];
      await sample(() => !see() && opacity() === 1);
      return [...faded, see() || opacity() !== 1];
    }, [id, ROCK]);
    { const [on, alpha, after] = await under('dawnBar'); assert.ok(on && alpha < 0.5 && !after, `#dawnBar fades over a rock and comes back (${on}, ${alpha}, ${after})`); }
    { const [on, alpha, after] = await under('big'); assert.ok(on && alpha < 0.5 && !after, `#big fades over a rock and comes back (round twelve; round nine kept it; ${on}, ${alpha}, ${after})`); }
    { const [on, alpha] = await under('hearts'); assert.ok(!on && alpha === 1, `the hearts never fade: a faded heart read as a lost one (round five; ${on}, ${alpha})`); }
    // The flame bar has no notch; a timed power shows its name and a draining bar, and the first one of a visit says what the bar means.
    assert.equal(await page.locator('#fuel .mid').count(), 0, 'no notch on the flame bar');
    await page.evaluate(() => { window.lanternSim().flare = 6; });
    await until(page, () => document.querySelector('#powers [data-power="flare"]'), 'the flare timer');
    assert.equal(await page.textContent('#powers'), 'Flare');
    assert.equal(await page.textContent('#fedNote'), 'Flare lasts until its bar runs out.'); assert.ok(await page.evaluate(() => document.getElementById('fedNote').classList.contains('on')));
    const left = () => page.evaluate(() => parseFloat(document.querySelector('#powers [data-power="flare"]').style.getPropertyValue('--left')));
    const a = await left(); await sleep(1200); const b = await left(); assert.ok(b < a && a <= 100, `the bar drains (${a} then ${b})`);
    await until(page, () => !document.querySelector('#powers').children.length, 'the timer goes when the flare ends', 9000);
    await sleep(3800); await page.evaluate(() => { window.lanternSim().slow = 5; }); await until(page, () => document.querySelector('#powers [data-power="slow"]'), 'the slow-water timer'); // slow water: since round six the magnet has a note of its own
    assert.ok(!(await page.evaluate(() => document.getElementById('fedNote').classList.contains('on'))), 'the bar is explained once a visit');
    await page.evaluate(() => { window.lanternSim().magnet = 7; }); await until(page, () => document.querySelector('#powers [data-power="magnet"]'), 'the magnet timer');
    assert.equal(await page.textContent('#fedNote'), 'Magnet: nearby embers fly to your boat until its bar runs out.', 'the first magnet of a visit says what it does (round six)');
    // A first run: rocks cost a heart, ice drifts, and the first hit says what it cost.
    // A newcomer past How to play (round fifteen).
    await open({ 'lantern-howto-seen': '1' });
    await play(); await until(page, () => window.lanternState().fedOnce, 'the lesson ember', 12000);
    await page.evaluate(() => { Object.assign(window.lanternSim(), { safe: 600, next: Infinity, rocks: [] }); }); await until(page, () => !document.getElementById('fedNote').classList.contains('on'), 'the ember note goes', 6000);
    await page.evaluate(ROCK => { const s = window.lanternSim(); Object.assign(s, { safe: 600, next: Infinity, embers: [] }); s.rocks = [{ ...ROCK, x: s.x + 0.25, x0: s.x + 0.25, y: s.y + 1, y0: s.y + 1, rad: 0.04 }]; }, ROCK);
    await until(page, () => document.getElementById('say').textContent === 'Rocks cost a heart. Steer around them.' && document.getElementById('say').style.opacity === '1', 'the rock line', 9000);
    await until(page, () => document.getElementById('say').style.opacity === '0', 'the rock line goes', 6000);
    await page.evaluate(ROCK => { const s = window.lanternSim(); s.rocks = [{ ...ROCK, ice: true, x: s.x + 0.25, x0: s.x + 0.25, y: s.y + 1, y0: s.y + 1, rad: 0.06 }]; }, ROCK);
    await until(page, () => document.getElementById('say').textContent === 'Ice drifts down the river. Steer around it.' && document.getElementById('say').style.opacity === '1', 'the ice line', 9000);
    await sleep(3000);
    await page.evaluate(ROCK => { const s = window.lanternSim(); s.safe = 0; s.rocks = [{ ...ROCK, x: s.x, x0: s.x, y: s.y + 0.02, y0: s.y + 0.02, rad: 0.03 }]; }, ROCK);
    await until(page, () => /^You struck a rock\. Rocks cost a heart\. \d hearts? left\.$/.test(document.getElementById('say').textContent), 'the first hit says it cost a heart (and, read out only, the hearts left)', 6000);
    // A first result shows no "personal best"; beating a best that was there does.
    const end = y => page.evaluate(y => { Object.assign(window.lanternSim(), { y, safe: 600, rocks: [], next: Infinity, light: 0.00001, warm: 0 }); }, y);
    await open(returning); await play(); await end(8); await until(page, () => window.lanternState().screen === 'card', 'a first night 3 card');
    assert.doesNotMatch(await page.textContent('#resultDetails'), /personal best/i, 'no personal best on a first result');
    await page.click('#go'); await until(page, () => window.lanternState().playing, 'again'); await end(16); await until(page, () => window.lanternState().screen === 'card', 'a better card');
    assert.equal(await page.textContent('#resultBest'), 'New personal best!');
    // A gentle river and a bought Hearts +1: three hearts, not two.
    // Round fifteen: the river is the player's default; a saved choice is no longer read.
    await open({ ...returning, 'lantern:set:river~def': 'gentle', 'lantern-stats': '{"hearts":1}' }); await play();
    assert.equal(await page.evaluate(() => window.lanternState().hearts), 3, 'gentle river plus Hearts +1');
    assert.equal(await page.textContent('#hearts'), '♥♥♥');
    // The shop: a purchase writes its line without moving a button.
    await open({ ...returning, 'lantern-bank': '500' }); await page.click('#toShop');
    const tops = () => page.evaluate(() => { const box = document.getElementById('shopList'), at = box.getBoundingClientRect().top - box.scrollTop; return [...document.querySelectorAll('#shop [data-pack]')].map(b => Math.round(b.getBoundingClientRect().top - at)).concat(Math.round(document.querySelector('#shop .back').getBoundingClientRect().top), Math.round(box.getBoundingClientRect().top)); }); // the packs within their scrolling list; Back and the list's top on the screen
    const before = await tops();
    await page.click('[data-pack="boat"]'); await until(page, () => /^You found: .+!/.test(document.getElementById('got').textContent), 'the find', 9000);
    const after = await tops(); assert.deepEqual(after, before, 'a pack purchase moves no button');
    // Third blind pair, 2026-12-01: the things to find come first, the purchase line sits above the scrolling packs and never over a row,
    // the tap hint is said once, and How it works folds the rules away and opens them over the packs without moving a button.
    const shopLayout = () => page.evaluate(() => { const got = document.getElementById('got').getBoundingClientRect(), list = document.getElementById('shopList').getBoundingClientRect(), first = document.querySelector('#packs > .pack');
      return { first: Boolean(first?.querySelector('.items')), statsAfter: document.querySelector('#packs > .pack .stat')?.closest('.pack') !== first, clear: got.bottom <= list.top + 1, hints: [...document.querySelectorAll('#packs .pick.hint')].filter(p => p.textContent).length }; });
    assert.deepEqual(await shopLayout(), { first: true, statsAfter: true, clear: true, hints: 1 }, 'packs first, the purchase line clear of the rows, one tap hint');
    await page.evaluate(() => { document.getElementById('shopList').scrollTop = 1e6; }); assert.equal((await shopLayout()).clear, true, 'scrolled to the end, the purchase line still covers no row');
    await page.evaluate(() => { document.getElementById('shopList').scrollTop = 0; });
    assert.equal(await page.isVisible('#shopIntro'), false, 'the rules start folded');
    assert.equal(await page.getAttribute('#shopHow', 'aria-expanded'), 'false');
    await page.click('#shopHow'); assert.equal(await page.isVisible('#shopIntro'), true, 'How it works opens the rules'); assert.equal(await page.getAttribute('#shopHow', 'aria-expanded'), 'true');
    assert.match(await page.textContent('#shopIntro'), /^A pack: 50 embers for one random thing\. Crashes \(how a wreck looks\) and victories \(the show at dawn\) are only for show\.\nTap a thing you own/, 'the rules in two short lines (round twenty-two changed on purpose: the stats line is gone; round six made them short lines)');
    assert.deepEqual((await tops()).slice(0, -1), before.slice(0, -1), 'opening the rules moves no pack within the list and not Back (round six: the rules open above the list, which starts lower)');
    await page.click('#shopHow'); assert.equal(await page.isVisible('#shopIntro'), false, 'a second tap folds them');
    // The record notice: in full on a first visit; one line, Details, Privacy and the switch for a returning player, with the full text kept.
    // A newcomer past How to play (round fifteen).
    await open({ 'lantern-howto-seen': '1' });
    assert.equal(await page.evaluate(() => document.getElementById('recordMenu').classList.contains('brief')), false, 'a first visit shows the whole notice');
    const full = await page.evaluate(() => document.getElementById('recordMenu').getBoundingClientRect().height);
    await open(returning);
    const brief = await page.evaluate(() => { const n = document.querySelector('#recordMenu .lab-notice'); return [document.getElementById('recordMenu').classList.contains('brief'), document.getElementById('recordMenu').getBoundingClientRect().height, n.innerText, n.textContent]; });
    assert.ok(brief[0] && brief[1] < full * 0.85, `a returning player sees a short notice (${brief[1]} against ${full} px)`);
    assert.match(brief[2], /^The game lab records this play\. Details Privacy$/); assert.ok(brief[3].includes(NOTICE + ' Privacy'), 'the full notice stays on the page');
    assert.ok(await page.isVisible('#recordMenu .lab-toggle input'), 'the switch stays');
    const tap = await page.evaluate(() => { const b = document.querySelector('#recordMenu button.brief'), r = b.getBoundingClientRect(); return [0.2, 0.5, 0.8].every(f => b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height * f))); });
    assert.ok(tap, 'all of the 44 px Details target takes a tap');
    await page.click('#recordMenu button.brief'); assert.ok((await page.innerText('#recordMenu .lab-notice')).includes(NOTICE), 'Details shows the whole notice');
  },
  async 'lantern ripples'(page) {
    if (MUTATE) await page.route(/\/lantern\/view3d\.js/, async route => { const r = await route.fetch(), body = (await r.text()).replace('* uRip.w, c) * k;', '* uRip.w, c) * 0.;'); return route.fulfill({ response: r, body }); });
    await page.goto(`${base}/lantern/`);
    await page.evaluate(() => { for (const [k, v] of Object.entries({ 'lantern-view': '3d', 'lantern-tutorial': '1', 'lantern-hint': '1' })) localStorage.setItem(k, v); });
    await page.goto(`${base}/lantern/?ripples=2`);
    await until(page, () => window.lanternState?.().view === '3d' && window.lanternState().viewReady, '3D starts', 20000);
    await page.click('#play'); await until(page, () => window.lanternState().playing, 'playing');
    const rip = () => page.evaluate(() => window.lanternRipples());
    await until(page, () => window.lanternRipples().steps > 60, 'the water steps with the game');
    let r = await rip(); assert.equal(r.level, 2, 'pinned at level 2'); assert.ok(['gpu', 'cpu'].includes(r.path)); assert.ok(r.drops > 0, 'the wake disturbs the water');
    const agree = await page.evaluate(() => window.lanternRipples.agree());
    assert.ok(agree.top > 0.05 && agree.diff < 0.15 * agree.top, `the GPU field (half floats) follows the CPU one within 15%: largest difference ${agree.diff.toFixed(4)} of ${agree.top.toFixed(3)}`);
    // Hold the boat on open water, stop the clock the water and the light use, let the wake die away, and compare the screen before and after one ring.
    await page.evaluate(() => { const s = window.lanternSim(); for (const k of ['y', 'x']) { const v = s[k]; Object.defineProperty(s, k, { get: () => v, set() {}, configurable: true }); } (function hold() { Object.assign(s, { safe: 0, shield: 0, light: 1, rocks: [], embers: [] }); requestAnimationFrame(hold); })(); window.lanternRipples.still(true); document.getElementById('say').style.visibility = 'hidden'; });
    const vs = page.viewportSize(), clip = { x: Math.round(vs.width * 0.25), y: Math.round(vs.height * 0.42), width: Math.round(vs.width * 0.5), height: Math.round(vs.height * 0.26) } /* open water ahead of the boat, clear of the boat, its light, the night's title and the swaying grass */, look = async () => (await page.screenshot({ clip })).toString('base64');
    // Per pixel: what changed between two plain shots (grass sways) is left out; on the rest, how far the ringed shot is from the plain one.
    const differ = (a, b, c) => page.evaluate(async ([a, b, c]) => {
      const px = async src => { const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const x = cv.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, cv.width, cv.height).data; };
      const [p, q, r] = [await px(a), await px(b), await px(c)], d = (u, i) => Math.abs(p[i] - u[i]) + Math.abs(p[i + 1] - u[i + 1]) + Math.abs(p[i + 2] - u[i + 2]);
      let kept = 0, noise = 0, ring = 0; for (let i = 0; i < p.length; i += 4) { const n = d(q, i); if (n > 6) continue; kept++; noise += n; ring += d(r, i); }
      return { kept: kept / (p.length / 4), noise: noise / kept, ring: ring / kept };
    }, [a, b, c]);
    // run(n) steps the water n ticks on the next frame; wait for that step and two frames more, not for a time.
    const ran = async n => { const at = await page.evaluate(n => { window.lanternRipples.run(n); return window.lanternRipples().steps; }, n); await until(page, at => window.lanternRipples().steps >= at, 'the water steps', 8000, at + n); await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))); };
    await ran(240); // the wake dies away
    await sleep(300);
    const plain = await look(); await sleep(500); const plain2 = await look(); // the water's slow drift over as long as the ringed shot below takes
    await page.evaluate(() => { const s = window.lanternSim(); window.lanternRipples.drop(s.x, s.y + 0.3, 0.04, 0.6); }); await ran(14);
    const ringed = await look(), { kept, noise, ring } = await differ(plain2, plain, ringed);
    assert.ok(kept > 0.6, `most of the water holds still between two shots (${(100 * kept).toFixed(0)}%)`);
    assert.ok(ring > 0.6, `a ring shows on the water: ${ring.toFixed(2)} per pixel changed (wanted over 0.6; drawn rings gave 1.5 to 1.8 in 10 runs, a field that is not drawn 0 to 0.3); the water drifted ${noise.toFixed(2)} in as long with nothing dropped`);
    console.log(`     ripples on ${page.context().checkName}: ${r.path}, GPU against CPU ${agree.diff.toFixed(4)} of ${agree.top.toFixed(3)}, ring ${ring.toFixed(2)} against ${noise.toFixed(2)} per pixel`);
    const e = await page.evaluate(() => window.lanternRipples.sample()); assert.ok(e.h.some(v => Math.abs(v) > 0.01), 'the ring is in the field');
    // Less motion: off while the setting is on, back when it is not.
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.evaluate(() => window.lanternRipples.pin(null));
    await until(page, () => window.lanternRipples().level === 0 && window.lanternRipples().reduced, 'reduced motion turns the ripples off');
    await page.emulateMedia({ reducedMotion: 'no-preference' }); await until(page, () => window.lanternRipples().level === 2, 'and back on without it');
    // Long frames: 90 frames at 40 ms step it down a level; again to off; short frames then never bring it back.
    await page.evaluate(() => window.lanternRipples.feed(40, 90)); await until(page, () => window.lanternRipples().level === 1, 'long frames step down to level 1');
    await page.evaluate(() => window.lanternRipples.feed(40, 90)); await until(page, () => window.lanternRipples().level === 0, 'and then off');
    await page.evaluate(() => window.lanternRipples.feed(10, 400)); await sleep(300);
    r = await rip(); assert.equal(r.level, 0, 'short frames do not bring the ripples back'); assert.deepEqual(r.fell, [40, 40]);
    // The pause card still comes up over the 3D view.
    await page.evaluate(() => window.lanternRipples.still(false)); await finger(page, '#pause', [['pointerdown', 0, 0]]); assert.equal(await page.isVisible('#pauseControls'), true, 'the pause card comes up over the rippled view');
  },
};

// Night 1 keeps the hand on a miss. The ordinary ringBell check accepts either outcome.
// Hit-test and press in the same frame as readiness so a round trip cannot miss the beat.
async function ringHintBell(page, { until }) {
  await until(page, () => {
    const { views, pads } = window.bellsState();
    if (!views[0].ready) return false;
    const { x, y } = pads[0], pad = document.elementFromPoint(x, y);
    if (pad?.id !== 'pad0' || pad.disabled) return false;
    const touch = { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true };
    pad.dispatchEvent(new PointerEvent('pointerdown', { ...touch, buttons: 1, pressure: .5 }));
    pad.dispatchEvent(new PointerEvent('pointerup', touch));
    return true;
  }, 'hint: press the first bell when ready', 4000);
  await until(page, () => {
    const { hits, misses } = window.bellsState();
    return hits === 1 && misses === 0 && !document.querySelector('.kit-hint');
  }, 'hint: first strike dismisses the hand', 2000);
}

// Every new page has its own save seed, controls and first-time help contract beside its registration.
for (const [slug, g] of Object.entries({ ...pages, ...labPages })) {
  const path = `/${g.at ?? slug}/${g.page ?? ''}${g.query ? `?${g.query}` : ''}`;
  GAMES[slug] = page => savedPhone(page, { ...g, path });
  for (const hint of g.hints ?? (g.hint ? [g.hint] : [])) {
    const name = hint.name ? `hint ${slug} ${hint.name}` : `hint ${slug}`;
    const input = slug === 'small/night-bells' ? ringHintBell : hint.input;
    GAMES[name] = async page => { if (g.clock) await pinClock(page); return hinted(page, { path, play: g.play ?? '#play', resume: g.resume ?? '#resume', prepare: g.prepare, start: g.start, waitInput: true, waitHintState: true, ...hint, input }); };
  }
}

for (const [slug, run] of Object.entries(pageRuns)) GAMES[slug] = page => run(page, { base, until }); // pages that are not games: the small games' home
GAMES.all = GAMES.experiments; // the all-games page (experiments/all/) is checked by the same run as the experiments page
// The small games' home, beyond its run in pages.mjs (both run for 'small'): the moving previews paint and move, and
// stay still under reduced motion.
GAMES['small live'] = async page => {
  await page.goto(`${base}/notes/button.js`); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('hf-lab-send-localhost', '1'); });
  await page.goto(`${base}/small/?lang=en&day=2026-11-24`); await until(page, () => window.smallState, 'home script');
  await until(page, () => window.smallState().live.includes(window.smallState().pick), 'the deck’s middle card moves');
  await page.click('#views [data-view="tonight"]');
  await until(page, () => window.smallState().live.length >= 1 && document.querySelector('li.now canvas.live.on'), 'tonight’s next stop moves');
  const frame = () => page.evaluate(() => { const c = document.querySelector('li.now canvas.live.on'); return c ? c.toDataURL() : ''; });
  const a = await frame(); await sleep(400); const b = await frame();
  assert.ok(a.length > 2000 && a !== b, 'the preview paints, and moves');
  assert.ok(await page.evaluate(() => document.querySelector('li.now .hook').textContent.length > 5), 'the stop shows its hook');
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await until(page, () => window.smallState, 'home script again'); await sleep(500);
  assert.deepEqual((await page.evaluate(() => window.smallState())).live, [], 'nothing moves under reduced motion');
};
// An opening is a quiet mark. Earned progress lights its tile, and the deck keeps its order through both visits.
GAMES['small tried'] = async page => {
  await page.goto(`${base}/notes/button.js`);
  // A game that left Pocket but is still the day's pick (catalog.js LEFT) keeps its checkmark on that day's deck.
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('hub:small:intro', '1');
    localStorage.setItem('fixit-save', JSON.stringify({ v: 1, levels: { 1: 3 } }));
    localStorage.setItem('hub:results', JSON.stringify({ fixit: { runs: 2, wins: 1, last: 'won', at: Date.now() } })); });
  await page.goto(`${base}/small/?lang=en&day=2026-12-25`); await until(page, () => window.smallState, 'home script');
  assert.equal(await page.evaluate(() => window.smallState().pick), 'fixit', 'the last pick of a game that left');
  assert.equal(await page.textContent('#triedText'), `You have tried 1 of ${SMALL.length + 1}`);
  await page.goto(`${base}/notes/button.js`);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('hf-lab-send-localhost', '1'); localStorage.setItem('hub:small:intro', '1');
    localStorage.setItem('hub:opened', JSON.stringify({ 'night-saltplate': '2026-11-20', 'wild-pour': '2026-11-24' }));
    localStorage.setItem('night-bells:save', JSON.stringify({ v: 1, stars: [2, 0, 0, 0, 0, 0, 0, 0], best: 0, sound: true, tries: 1, look: 'amber' })); });
  await page.goto(`${base}/small/?lang=en&day=2026-11-24`); await until(page, () => window.smallState, 'home script');
  const st = await page.evaluate(() => window.smallState());
  assert.equal(st.order[0], st.pick, 'the deck starts on the pick');
  assert.deepEqual(st.tried, ['night-bells'], 'saved progress earns a sticker and old openings do not');
  assert.deepEqual(st.order.slice(-3).sort(), ['night-bells', 'night-saltplate', 'wild-pour'], 'games with existing marks start at the end');
  assert.equal(await page.textContent('#triedText'), `You have tried 1 of ${SMALL.length}`);
  assert.deepEqual(await page.$$eval('.tile.lit', tiles => tiles.map(t => t.dataset.slug)), ['night-bells']);
  for (const slug of ['night-saltplate', 'wild-pour']) assert.equal(await page.textContent(`.card.${slug} .mark.opened`), 'Opened');

  await page.click('.tile[data-i="1"]'); await until(page, () => window.smallState().at === 1, 'a tile brings its card');
  await page.waitForTimeout(600);
  const slug = st.order[1];
  const tile = `.tile[data-slug="${slug}"]`, play = `.card.${slug} a.play`;
  const open = async () => {
    await page.click(play); await page.waitForURL(url => url.pathname === smallPath(slug));
    await page.waitForLoadState('networkidle'); // WebKit reports unfinished module requests on an early Back.
  };
  const back = async () => {
    await page.goBack(); await until(page, () => window.smallState, 'back in Pocket');
    const { at, order } = await page.evaluate(() => window.smallState());
    assert.equal(at, 1, 'Back keeps the same card');
    assert.deepEqual(order, st.order, 'the deck keeps its order through the visit');
    assert.deepEqual(await page.$$eval('#tiles .tile', tiles => tiles.map(t => t.dataset.slug)), st.order, 'the visible tiles keep that order');
  };
  await open(); await back();
  assert.equal(await page.textContent(`.card.${slug} .mark.opened`), 'Opened', 'opening leaves a quiet mark');
  assert.equal(await page.locator(`${tile}.lit, ${tile}.pop`).count(), 0, 'opening does not light or animate its tile');
  assert.equal(await page.textContent('#toast'), '', 'opening does not say New sticker!');
  assert.equal(await page.textContent('#triedText'), `You have tried 1 of ${SMALL.length}`);

  await open();
  assert.equal(await page.evaluate(async s => (await import('/kit/home.js')).homeResult(s, 'won'), slug), true, 'the game records a finished run');
  await back();
  assert.equal(await page.locator(`${tile}.lit.pop`).count(), 1, 'the finished run lights its tile');
  assert.equal(await page.textContent('#toast'), `New sticker! 2 of ${SMALL.length} tried`);
  assert.equal(await page.locator('.tile.lit').count(), 2);
  await page.$eval('#sound', b => b.click()); assert.equal(await page.evaluate(() => localStorage.getItem('hub:small:sound')), '0');
  await page.reload(); await until(page, () => window.smallState, 'home script again');
  assert.equal((await page.evaluate(() => window.smallState())).sound, false, 'sound off is remembered');
  await pickLang(page); await until(page, () => document.documentElement.lang === 'tr', 'Turkish');
  assert.equal(await page.textContent('#triedText'), `${SMALL.length} oyunun 2 tanesini denedin`);
};
// Music (2026-11-29, owner: the home's ♪ "made me think there's something there I can't hear"): the switch says it is
// music, the first touch anywhere starts a bed under the home, the switch silences it, and a context iOS reports as
// 'interrupted' is resumed on the next touch. A graduated game (Seed Sling) has its bed from Play.
const oscGrowth = async (page, ms) => { const a = await page.evaluate(() => window.audioLog.osc); await sleep(ms); return (await page.evaluate(() => window.audioLog.osc)) - a; };
GAMES['small music'] = async page => {
  await page.goto(`${base}/notes/button.js`); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('hf-lab-send-localhost', '1'); localStorage.setItem('hub:small:intro', '1'); });
  await page.goto(`${base}/small/?lang=en&day=2026-11-24`); await until(page, () => window.smallState, 'home script');
  assert.equal(await page.textContent('#music'), '♪ Music: on', 'the ♪ switch says what it switches');
  assert.equal(await page.textContent('#sound'), 'Sound: on', 'beside it, the Sound switch (the master)');
  assert.equal(await page.evaluate(() => window.audioLog.made), 0, 'no audio before a touch');
  await page.click('.card[data-i="0"] .line');
  assert.equal(await page.evaluate(() => window.audioLog.made), 1, 'a touch anywhere starts the audio');
  assert.ok(await oscGrowth(page, 5000) >= 2, 'the home plays music after a touch');
  await page.evaluate(() => { window.audioLog.fake = 'interrupted'; window.audioLog.resume = 0; });
  await page.click('.card[data-i="0"] .line');
  assert.ok(await page.evaluate(() => window.audioLog.resume) >= 1, 'an interrupted context is resumed on the next touch');
  await page.evaluate(() => { window.audioLog.fake = null; });
  await page.$eval('#music', b => b.click()); assert.equal(await page.textContent('#music'), '♪ Music: off');
  await sleep(800); assert.equal(await oscGrowth(page, 2500), 0, 'Music: off is silent');
  await page.$eval('#music', b => b.click()); await page.$eval('#sound', b => b.click()); assert.equal(await page.textContent('#sound'), 'Sound: off');
  await sleep(800); assert.equal(await oscGrowth(page, 2500), 0, 'Sound: off (the master) is silent with Music on');
  await page.goto(`${base}/sling/?lang=en`); await until(page, () => window.slingState, 'Seed Sling');
  // Let the page's own module loads finish first: WebKit reports a load the reload cuts off as a page error.
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => { localStorage.setItem('sling:hint', '1'); }); await page.reload(); await until(page, () => window.slingState, 'Seed Sling again');
  await page.click('#play'); assert.ok(await oscGrowth(page, 5000) >= 2, 'Seed Sling plays music after Play');
};
// The device-wide Music switch (kit/audio.js musicSwitch, 'kit:music', beads lab-13r, 2026-12-07) on every page with a bed.
// It asserts on the audio graph (window.audioLog.osc counts oscillators: the bed keeps making them, one per note) and on the
// switch's own text and key: the bed starts after the first tap, Music off makes no new notes while a cue (kitAudio[0].tone)
// still sounds, Music on brings the bed back, off survives a reload, and a choice made in one game shows in the next.
// The switch is pressed through its click handler (some sit on a pause card); 320-wide layout is checked by hand (PR).
const MUSIC_BEDS = { small: ['/small/', 'music'], ducklings: ['/ducklings/', 'music'], duel: ['/duel/', 'music1'],
  alibi: ['/alibi/', 'menuMusic'], grapevine: ['/grapevine/', 'music'], borrowed: ['/borrowed/', 'music'], sling: ['/sling/', 'music'],
  'night-channels': [smallPath('night-channels'), 'music'], 'night-podwire': [smallPath('night-podwire'), 'music'], 'night-splitlight': [smallPath('night-splitlight'), 'music'],
  pitch: [smallPath('pitch'), 'musicMenu'], 'wild2-face-shift': [smallPath('wild2-face-shift'), 'music'] };
const musicPrep = async page => {
  await page.goto(`${base}/notes/button.js`); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('hf-lab-send-localhost', '1'); localStorage.setItem('hub:small:intro', '1'); });
  // A tap on plain text: a real gesture (the only moment a phone lets audio start) that presses no button.
  const tap = async () => { const at = await page.evaluate(() => { for (const el of document.querySelectorAll('h1, h2, h3, p, .eyebrow, .brand, header, main')) { const r = el.getBoundingClientRect(); if (r.width > 4 && r.height > 4 && r.top >= 0 && r.bottom <= innerHeight && !el.closest('a, button, canvas, input, label') && getComputedStyle(el).visibility === 'visible' && document.elementFromPoint(r.left + 2, r.top + 2)?.closest('a, button, canvas, input, label') == null) return [r.left + 2, r.top + 2]; } return [1, 1]; }); await page.mouse.click(...at); };
  const press = id => page.$eval(`#${id}`, b => b.click());
  const text = id => page.$eval(`#${id}`, b => b.textContent.trim());
  const open = async path => { await page.goto(`${base}${path}${path.includes('?') ? '&' : '?'}lang=en`); await page.waitForLoadState('networkidle'); await until(page, () => window.kitAudio?.length, 'the kit sound'); };
  return { tap, press, text, open };
};
for (const [slug, [path, id]] of Object.entries(MUSIC_BEDS)) GAMES[`music ${slug}`] = async page => {
    const { tap, press, text, open } = await musicPrep(page), where = `${slug}: `;
    await open(path);
    assert.equal(await page.evaluate(() => window.audioLog.made), 0, where + 'no audio before a tap');
    assert.match(await text(id), /Music:? on/, where + 'the switch says on at first');
    await tap();
    assert.ok(await page.evaluate(() => window.audioLog.made) >= 1, where + 'the first tap starts the audio');
    assert.ok(await oscGrowth(page, 4000) >= 2, where + 'the bed plays after the first tap');
    await press(id); assert.match(await text(id), /Music:? off/, where + 'the switch says off');
    assert.equal(await page.evaluate(() => localStorage.getItem('kit:music')), '0', where + "off is kept under 'kit:music'");
    await sleep(1200); assert.equal(await oscGrowth(page, 2500), 0, where + 'Music off: the bed makes no notes');
    const before = await page.evaluate(() => window.audioLog.osc); await page.evaluate(() => window.kitAudio[0].tone(660, 0.1, 0.05));
    assert.equal(await page.evaluate(() => window.audioLog.osc) - before, 1, where + 'Music off: a cue still sounds');
    await press(id); assert.match(await text(id), /Music:? on/, where + 'on again');
    assert.ok(await oscGrowth(page, 4000) >= 2, where + 'Music on: the bed comes back');
    await press(id); await page.reload(); await page.waitForLoadState('networkidle'); await until(page, () => window.kitAudio?.length, 'the kit sound again');
    assert.match(await text(id), /Music:? off/, where + 'off survives a reload');
    await tap(); await sleep(800); assert.equal(await oscGrowth(page, 2500), 0, where + 'after a reload with Music off, a tap starts no bed');
};
GAMES['music carries'] = async page => {
  const { press, text, open } = await musicPrep(page);
  // One setting for the device: off in the last game is off on the home, and on there is on in a game.
  await open('/duel/'); await press('music1');
  await open('/small/'); assert.equal(await text('music'), '♪ Music: off', 'the home shows the choice made in a game');
  await press('music'); await open('/sling/'); assert.equal(await text('music'), 'Music on', 'a game shows the choice made on the home');
};
// Exile runs its own fixed step and can draw slowly on CI software WebGL.
// Read what a player sees, and prove a household survived an actual reload.
GAMES.exile = async page => {
  const open = async () => {
    await page.goto(base + '/exile/?labRunSource=agent');
    await until(page, () => document.querySelector('#loading')?.hidden, 'valley renderer', 45000);
  };
  const touch = async selector => page.locator(selector).filter({ visible: true }).first().tap({ timeout: 20000 });
  await open();
  assert.equal(await page.evaluate(() => localStorage.getItem('hub:results')), null, 'a title visit earns nothing');
  await touch('button[data-do=new]');
  const preview=page.locator('#turns [data-value=focus]');
  const framing=await preview.innerText();
  await touch('#turns [data-value=right]');
  await preview.tap();
  assert.notEqual(await preview.innerText(),framing,'the traveller can be viewed up close or in their outfit');
  await touch('button[data-do=title][data-value=world]');
  await touch('button[data-do=difficulty][data-value=hearth]');
  await page.locator('#seed').fill('87201');
  await touch('button[data-do=begin]');
  await until(page, () => document.querySelector('#hud [data-do=use]')?.innerText.includes('Mara'), 'first conversation', 25000);
  // Switching to a solo household must leave every party price book alone.
  const partyBooks=await page.evaluate(()=>{
    const key='exile:alder:prices:party';
    const entries=Array.from({length:6},(_,i)=>[key+(i?':'+i:''),JSON.stringify({
      seed:87201,difficulty:'road',copy:i+1,rows:[['wood','camp',1,0,3,0,[3,6]]],
    })]);
    entries.push([key+':recent','[1,5,2,0,3,4]']);
    for(const [k,v] of entries)localStorage.setItem(k,v);
    return entries;
  });
  const chapter=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('exile:alder:story')));
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('hub:results')).exile.last), 'started');
  assert.equal(await chapter(), null, 'opening a valley is not a story decision');
  assert.equal(await page.locator('#stick').isVisible(), true);
  assert.equal(await page.locator('[data-hold=strike]').count(), 0, 'combat stays out of Hearth');
  await touch('#actions [data-do=use]');
  assert.match(await page.locator('#panel .speech').innerText(), /your brother Varric says you killed your father, the king.*king’s seal/i);
  // Safari could keep the landscape row heights after returning to portrait.
  // The first tap then grew the button instead of accepting the offer.
  if (page.context().browser().browserType().name() === 'webkit') {
    const portrait = page.viewportSize();
    const offers = page.locator('#panel .choices button');
    const checkOffers = async () => {
      assert.equal(await offers.count(), 3);
      assert.ok(await offers.evaluateAll(rows => rows.every(button => {
        const detail = button.lastElementChild.getBoundingClientRect();
        const box = button.getBoundingClientRect();
        return detail.height > 0 && detail.bottom <= box.bottom - parseFloat(getComputedStyle(button).paddingBottom) + 1;
      })), 'each offer keeps its terms inside the button');
    };
    await checkOffers();
    await page.setViewportSize({ width: portrait.height, height: portrait.width });
    await checkOffers();
    await page.setViewportSize(portrait);
    await checkOffers();
  }
  await touch('#panel .choices button:first-child');
  await until(page, () => document.querySelector('#panel [data-do=reply]'), 'accepted claim', 10000);
  assert.equal(await chapter(), 'choice', 'the accepted claim earns Story credit');
  await touch('#panel [data-do=close]');
  assert.match(await page.locator('#objective').innerText(), /The last sowing/);
  await touch('#quick [data-value=journal]');
  await page.locator('#panel .leadQuest [data-do=pin]').waitFor();
  assert.equal(await page.locator('#panel [data-do=questCart]').count(), 0, 'the journal cannot unlock an unvisited cart stop');
  await touch('#panel [data-do=close]');
  await touch('#quick [data-value=map]');
  assert.equal(await page.locator('#destination').inputValue(), 'mill');
  await touch('#panel [data-do=pin][data-value=mill]');
  await touch('#quick [data-value=pause]');
  await touch('#panel [data-do=exit]');
  await open();
  await page.evaluate(()=>localStorage.removeItem('exile:alder:story'));
  await touch('button[data-do=continue]');
  await until(page, () => document.querySelector('#objective')?.innerText.includes('The last sowing'), 'restored campaign', 25000);
  assert.equal(await chapter(), 'choice', 'restoring a household can recover Story credit');
  assert(await page.evaluate(entries=>entries.every(([k,v])=>localStorage.getItem(k)===v),partyBooks),'private price notes survived a solo save and reload');
  await touch('#quick [data-value=pack]');
  const grain=page.locator('#panel .supplies [data-value="grain"]');
  assert.match(await grain.innerText(), /[Bb]arley/);
  assert.equal(await grain.locator('b').innerText(), '× 7');
  const filter=page.locator('#panel #packFilter');
  await filter.selectOption('work');
  assert.equal(await grain.count(),0,'barley is not a material in the supplies filter');
  await filter.selectOption('food');
  await grain.tap();
  assert.match(await page.locator('#panel .packItem h3').innerText(), /Barley × 7/);
  await touch('#panel [data-value="packView|paid"]');
  assert.equal(await page.locator('#panel [data-value="packView|paid"]').getAttribute('aria-pressed'), 'true');
  await touch('#panel [data-value="packView|icons"]');
  assert.equal(await grain.locator('b').innerText(), '× 7', 'comparing prices leaves the same barley in the pack');
  assert.equal(await filter.inputValue(),'food');
  await filter.selectOption('all');
  await touch('#panel [data-do=close]');
  await touch('#quick [data-value=map]');
  await touch('#panel .subTabs [data-value=trials]');
  await touch('#panel [data-do=act]');
  await touch('#objective [data-value=trials]');
  await touch('#panel .leadQuest [data-do=trialWay]');
  await until(page, () => document.querySelector('#hud')?.dataset.forward==='true', 'following the first ferry route', 10000);
  await touch('#quick [data-value=pause]');
  await touch('#panel [data-do=panel][data-value=options]');
  const live='#panel [data-value="display|map"]';
  if(await page.locator(live).count()){
    await touch(live);
    assert.equal(await page.locator(live).getAttribute('aria-pressed'),'true');
    assert.match(await page.locator('#scene').getAttribute('aria-label'),/live map/);
    await touch('#panel [data-value="display|auto"]');
  }
  await touch('#panel [data-do=close]');
  assert.equal(await page.locator('#stick').isVisible(),true);
};
// Explicit names include help and extra scenarios unless the caller requests a quick check.
const WITH = { lantern: ['lantern round twenty-two', 'lantern round twenty-one', 'lantern round twenty', 'lantern round nineteen', 'lantern round eighteen-B', 'lantern round eighteen', 'lantern owner calls', 'lantern full hearts', 'lantern revisit', 'lantern site mark', 'lantern tomorrow', 'lantern round seventeen', 'lantern round sixteen', 'lantern round fifteen', 'lantern round fourteen', 'lantern round thirteen', 'lantern round twelve', 'lantern round eleven', 'lantern round ten', 'lantern round nine', 'lantern round eight', 'lantern round seven', 'lantern round six', 'lantern round five', 'lantern round four', 'old links', 'lab down', 'leaving mid-run', 'lantern ripples', 'lantern dare', 'lantern first screen', 'lantern first run', 'lantern stranger question', 'lantern controls', 'lantern tilt asks in the Play tap', 'lantern cards fit sideways', 'lantern tutorial retry', 'lantern shop taps', 'lantern blocked storage', 'lantern review fixes', 'lantern compact menu and results', 'lantern hazard round', 'lantern flame'], duel: ['duel friend'], cinderhill: ['cinderhill painter', 'hint cinderhill painter', 'cinderhill check', 'cinderhill orders', 'cinderhill hud', 'cinderhill colony', 'cinderhill days', 'cinderhill looks', 'cinderhill crews', 'cinderhill crew levels', 'cinderhill speed', 'cinderhill keys'] };
// Local changes and pull requests run each selected page's own check. Nightly runs always take all scenarios.
const QUICK = onlyGame !== 'all' && (local || process.env.PHONE_QUICK === '1');
const pickedByName = game => onlyGame === 'all' || onlyGame.split(',').some(only => game === only || (!QUICK && (game === `hint ${only}` || game.startsWith(`hint ${only} `) || WITH[only]?.includes(game))));
// PHONE_SHARD=1/2 (the full nightly run) takes every second check, counted over the checks the names picked, so the
// run is split across runners and each half keeps headroom under the job's time limit. Unset: every picked check.
const [shard, shards] = (process.env.PHONE_SHARD || '1/1').split('/').map(Number);
assert.ok(Number.isInteger(shard) && Number.isInteger(shards) && shard >= 1 && shard <= shards, `PHONE_SHARD ${process.env.PHONE_SHARD}: want i/n with 1 <= i <= n`);
let inShard = null;
const picked = game => pickedByName(game) && (shards === 1 || (inShard ??= new Set(Object.keys(GAMES).filter(pickedByName).filter((_, at) => at % shards === shard - 1))).has(game));
// A check that never answers becomes a FAIL line naming it, not a job that runs until its time limit.
const within = (p, ms, what) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`no answer in ${ms / 1000}s: ${what}`)), ms); })]).finally(() => clearTimeout(t)); };
let failed = 0;
WITH.small = ['small live', 'small tried', 'small music', 'music carries', ...Object.keys(MUSIC_BEDS).map(slug => `music ${slug}`)]; // the small games' home: its extra checks run with 'small'
// Every named experiment must have its own check, and the phone must be one we have. An unknown name used to skip every
// case and exit green (small/night-sand, 2026-12-01).
{
  // Pages with no check here, each named with why. A name on neither list fails.
  const NONE = { about: 'a static text page', saves: 'check/save-export.mjs checks all five pages at phone widths', 'small/night-sand': 'only its own check.mjs, not run in CI yet', 'small/night-saltplate': 'only its own check.mjs, not run in CI yet' };
  const named = onlyGame !== 'all' ? onlyGame.split(',') : [];
  for (const only of named.filter(only => Object.hasOwn(NONE, only))) console.log(`skip ${only}: no phone check (${NONE[only]})`);
  const unknown = named.filter(only => !Object.hasOwn(GAMES, only) && !Object.hasOwn(NONE, only));
  if (onlyPhone && !Object.hasOwn(PHONES, onlyPhone)) unknown.push(`phone ${onlyPhone}`);
  for (const name of unknown) console.log(`FAIL ${name}: no check by that name`);
  if (LIST) console.log(unknown.length ? '' : `${Object.keys(GAMES).filter(picked).length} checks: ${Object.keys(GAMES).filter(picked).join(', ')}`);
  if (unknown.length || LIST) { if (server.listening) server.close(); process.exit(unknown.length ? 1 : 0); }
}
for (const [phone, [engine, device]] of Object.entries(PHONES)) {
  if (onlyPhone && onlyPhone !== phone) continue;
  // Headless macOS WebKit still needs a display link to schedule animation frames.
  const awake = phone === 'webkit' && process.platform === 'darwin'
    && Object.entries(labPages).some(([slug, g]) => hasTimedHint(g) && (picked(slug)
      || (g.hints ? g.hints.some(hint => picked(`hint ${slug} ${hint.name}`)) : picked(`hint ${slug}`))))
    ? spawn('/usr/bin/caffeinate', ['-diu', '-w', String(process.pid)], { stdio: 'ignore' })
    : null;
  awake?.unref();
  let browser = await engine.launch();
  for (const [game, run] of Object.entries(GAMES)) {
    if (!picked(game)) continue;
    // Keep the phone's CSS viewport and touch coordinates. Render fewer pixels for the six
    // 3D controls runs on Linux Chromium's software WebGL, including behind the menus.
    const options = { ...device };
    if (game === 'lantern controls' && phone === 'chromium' && process.platform === 'linux') options.deviceScaleFactor = 1;
    const context = await browser.newContext(options), page = await context.newPage(), errors = [];
    context.checkName = `${phone}-${game.replaceAll(/[^a-z0-9-]/gi, '-')}`;
    // Answer the lab endpoint here, so no check ever reaches it. Records are kept for the assertions.
    context.labSent = []; context.labTried = 0; context.faults = faults();
    await context.route('https://human.adamwhite.work/**', async route => {
      const req = route.request(), cors = { 'access-control-allow-origin': base, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'Content-Type' };
      context.labTried++;
      if (context.labDown) { context.faults.request(req); return route.abort('connectionrefused'); }
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      const record = JSON.parse(gunzipSync(req.postDataBuffer()).toString()); context.labSent.push(record);
      return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ ok: true, id: record.id }) });
    });
    // The live pulse of the shared boards (/today/ and /party/) comes from a fixture, in times relative
    // to now; a check that wants it down or bad routes the page itself, which wins over this.
    await context.route('**/lab-api/pulse', route => {
      const pulse = JSON.parse(readFileSync(join(root, 'experiments/kit/check/pulse.json'), 'utf8'));
      for (const item of pulse.feed) item.t += Date.now();
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pulse) });
    });
    // Lantern's start of Today's river reads today's board for the par (a GET only): an empty board, unless a check routes it itself.
    await context.route('**/lab-api/board/lantern-daily', route => route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'application/json', body: '{"rows":[]}' }) : route.fallback());
    // Lantern's weekly co-op river (kit/river.js, /lab-api/river): a fixed answer. The Lantern check routes the page itself to count what is sent.
    await context.route('**/lab-api/river', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(route.request().method() === 'GET' ? { week: '2026-W49', total: 41_500, goal: 100_000, people: 7, done: false } : { ok: true }) }));
    // Count audio contexts and their suspend and resume calls, so the checks can see what the sound code did.
    await page.addInitScript(() => {
      const Real = window.AudioContext || window.webkitAudioContext; if (!Real) return;
      // osc: oscillators made (a music bed keeps making them). fake: a state to report instead of the real one, such as
      // iOS Safari's 'interrupted', which headless engines never reach.
      window.audioLog = { made: 0, suspend: 0, resume: 0, osc: 0, fake: null };
      if (!navigator.audioSession) Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true }); // a stand-in where the browser has none
      window.AudioContext = window.webkitAudioContext = class extends Real {
        constructor(...a) { super(...a); window.audioLog.made++; }
        get state() { return window.audioLog.fake ?? super.state; }
        createOscillator() { window.audioLog.osc++; return super.createOscillator(); }
        suspend() { window.audioLog.suspend++; return super.suspend(); }
        resume() { window.audioLog.resume++; return super.resume(); }
      };
    });
    const recordError = error => {
      // The root preview loader (all/hub.js) aborts a loop on a new pick or pagehide. WebKit can report
      // that cancellation as an access control failure. A different origin, including another port, still fails.
      if (phone === 'webkit' && cancelledFetch(error, base)) return;
      errors.push(String(error));
    };
    page.on('pageerror', e => { if (!context.faults.raised(e)) recordError(e); });
    page.on('console', m => { if (m.type() === 'error' && !context.viewAbort?.expected(m) && !context.faults.logged(m)) recordError(m.text()); });
    // A load the page or the check cut short (a reload, a preview frame taken down) is not a page error; WebKit reports
    // it as 'Load request cancelled', Chromium as net::ERR_ABORTED (Lantern nightly and the small home on a PR,
    // 2026-11-26). A missing file still fails through the 4xx response below.
    page.on('requestfailed', r => { if (r === context.viewAbort?.request || context.faults.failed(r)) return; const why = r.failure()?.errorText ?? ''; if (/cancel|ERR_ABORTED|Blocked by Web Inspector/i.test(why)) return; errors.push(`request failed: ${r.url()} (${why})`); }); page.on('response', r => { if (r.status() >= 400 && !context.faults.answered(r)) errors.push(`${r.status()} ${r.url()}`); });
    // Lantern's check is the longest: its seven ability showings (note #123) took it past 150 s on WebKit.
    // Cinderhill's ground shader on CI's software WebGL is another slow one, and 'lantern controls' plays six runs in 3D.
    // Ant Promotion's Garden look (PR 939) took its check from 30 s to 97 s alone on CI chromium, and past 150 s beside ten
    // other games (PR 941, 2026-12-15).
    // 'rooms' (four pages at many sizes) took 140 s on CI WebKit on 2026-12-16 and passed 150 s in the next run.
    // 'lantern' took 231 s on CI chromium in the nightly run of 2026-12-16, and passed 240 s on the PR after it.
    // 'lantern controls' took about 65 s locally and passed 240 s on CI chromium's software WebGL in full runs (PR 516,
    // twice on 2026-11-29), so it gets 400 s; the others keep theirs.
    let failure = null;
    try {
      await within(run(page), ['lantern', 'lantern controls'].includes(game) ? 400000 : ['cinderhill', 'cinderhill keys', 'ant-promotion', 'rooms'].includes(game) ? 240000 : 150000, 'the whole check');
    } catch (e) { failure = e instanceof Error ? e : new Error(String(e)); }
    const message = phoneFailure(errors, failure?.message);
    if (failure || message !== null) {
      failed++;
      console.log(`FAIL ${game} on ${phone}: ${message}`);
      if (process.env.CHECK_STACK) console.log((failure ?? new Error(message)).stack);
      await shot(page, 'failure').catch(() => {});
    } else console.log(`ok   ${game} on ${phone}`);
    try { await within(context.close(), 15000, 'closing the page'); }
    catch (e) { console.log(`     ${e.message}; starting the browser again`); browser.close().catch(() => {}); browser = await engine.launch(); }
  }
  await within(browser.close(), 15000, 'closing the browser').catch(() => {});
  awake?.kill();
}
server.close();
process.exit(failed ? 1 : 0);
