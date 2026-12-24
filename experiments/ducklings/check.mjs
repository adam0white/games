// Phone check for Follow Me: node experiments/ducklings/check.mjs
// Serves experiments/ (so ../kit/ resolves), serves the tester notes button, and plays stage 1
// to the end card with touch pointer events on WebKit (iPhone 13), Chromium (Pixel 7), and Chromium 360x640. Screenshots go to $SHOTS (default: a folder in the system temp dir).
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { ROUTES } from './bots.mjs';
import { shownSeconds } from './feedback.js';
import { PARS, swift } from './pars.js';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..');
const SHOTS = process.env.SHOTS || join(tmpdir(), 'ducklings-shots');
const WORDS_SHOTS = process.env.WORDS_SHOTS || SHOTS;
await Promise.all([mkdir(SHOTS, { recursive: true }), mkdir(WORDS_SHOTS, { recursive: true })]);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/notes/button.js') {
    const source = await readFile(resolve(root, '../workers/feedback/public/notes/button.js'));
    res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(source);
  }
  if (url.pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
  let file = normalize(join(root, decodeURIComponent(url.pathname)));
  if (url.pathname.endsWith('/')) file = join(file, 'index.html');
  try { if (!file.startsWith(root)) throw 0; const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body); }
  catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;

const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const { webkit, chromium, devices } = require('playwright');

const sleep = ms => new Promise(done => setTimeout(done, ms));
async function step(name, action) {
  try { return await action(); }
  catch (error) { throw new Error(`${name}: ${error.message}`, { cause: error }); }
}
async function until(page, fn, what, ms = 15000, arg) { try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 50 }); } catch { throw new Error(`timed out waiting for: ${what}`); } }
const state = page => page.evaluate(() => window.ducklingsState());
// A finger on the canvas, as touch pointer events (the kit's phone check does the same).
const finger = (page, steps) => page.evaluate(steps => {
  const el = document.querySelector('#c');
  for (const [type, x, y, id = 7] of steps) el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 7, clientX: x, clientY: y, pressure: type === 'pointerup' ? 0 : 0.5, bubbles: true, cancelable: true }));
}, steps);
const tap = (page, sel) => page.evaluate(sel => { const el = document.querySelector(sel); el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', bubbles: true, cancelable: true })); el.click(); }, sel);

// Hold a finger on each authored waypoint in turn (the bots' route), then on the nest. One pond width is one viewport width.
async function follow(page, route, ms = 40000) {
  const vp = page.viewportSize(), t0 = Date.now(); let i = 0, down = false;
  while (Date.now() - t0 < ms) {
    const st = await state(page);
    if (st.screen !== 'play' || !st.playing) break;
    while (typeof route[i] === 'number') i++;
    const point = route[i];
    if (point && Math.hypot(st.mom.x - point[0], st.mom.y - point[1]) < .045) { i++; continue; }
    let dx = point ? (point[0] - st.mom.x) * vp.width : st.nest.sx - st.mom.sx;
    let dy = point ? -(point[1] - st.mom.y) * vp.width : st.nest.sy - st.mom.sy;
    const room = st.mom.sy - 90;
    if (-dy > room) { const k = room / -dy; dx *= k; dy *= k; }
    await finger(page, [[down ? 'pointermove' : 'pointerdown', st.mom.sx + dx, st.mom.sy + dy]]); down = true;
    await sleep(40);
  }
  if (down) await finger(page, [['pointerup', 0, 0]]);
}

// Drag toward visible points in the pond. Waiting ducklings first, then the nest.
async function drive(page, ms) {
  const vp = page.viewportSize(), t0 = Date.now(); let down = false;
  while (Date.now() - t0 < ms) {
    const st = await state(page);
    if (st.screen !== 'play' || !st.playing) break;
    const goal = st.waitingDucks.filter(d => d.y > st.mom.y - 0.3).sort((a, b) => Math.hypot(a.sx - st.mom.sx, a.sy - st.mom.sy) - Math.hypot(b.sx - st.mom.sx, b.sy - st.mom.sy))[0] ?? st.nest ?? { sx: st.mom.sx, sy: st.mom.sy - 200 };
    // Aim at most 120 px ahead so the path can follow the scrolling pond.
    const dx = goal.sx - st.mom.sx, dy = goal.sy - st.mom.sy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, 120 / d);
    const x = Math.max(10, Math.min(vp.width - 10, st.mom.sx + dx * k)), y = Math.max(80, Math.min(vp.height - 10, st.mom.sy + dy * k));
    await finger(page, [[down ? 'pointermove' : 'pointerdown', x, y]]); down = true;
    await sleep(60);
  }
  if (down) await finger(page, [['pointerup', 0, 0]]);
}

async function assertTargets(page) {
  const targets = await page.locator('button:visible, .lab-notice a:visible, #labSwitch label:visible').evaluateAll(elements =>
    elements.map(el => ({ label: el.textContent, box: el.getBoundingClientRect().toJSON() })));
  assert.ok(targets.length, 'the screen has interactive controls');
  for (const { label, box } of targets) {
    assert.ok(box.width >= 44 && box.height >= 44, `${label}: ${box.width} × ${box.height}, expected at least 44 px`);
    assert.ok(box.left >= 0 && box.right <= page.viewportSize().width, 'control fits the phone width');
  }
}

async function localizedScreens(page, goto, shot) {
  await page.evaluate(() => {
    localStorage.removeItem('ducklings-save');
    localStorage.removeItem('ducklings:hint');
    localStorage.removeItem('hf-lab-send-localhost');
  });
  await goto('?fast=2', 'tr');
  const tables = await page.evaluate(async () => (await import('/ducklings/words.js')).tables);
  assert.deepEqual(Object.keys(tables.en).sort(), Object.keys(tables.tr).sort(), 'identical translation keys');
  const slots = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
  for (const key of Object.keys(tables.en)) {
    assert.ok(tables.tr[key].trim(), `empty Turkish translation for ${key}`);
    assert.deepEqual(slots(tables.tr[key]), slots(tables.en[key]), `template parameters match for ${key}`);
  }

  async function capture(lang, name) {
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    if (name === 'win' || name === 'loss') {
      await page.locator('#endStars span').last().evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    }
    await shot(`${lang}-${name}`, lang === 'tr' && ['menu', 'first-lesson', 'pause', 'win', 'loss'].includes(name) ? WORDS_SHOTS : SHOTS);
    const findings = await page.evaluate(({ en, tr, lang }) => {
      const escapes = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const english = Object.values(en).filter(value => !Object.values(tr).includes(value)).map(value =>
        new RegExp('^' + value.split(/(\{\w+\})/).map(part => part.startsWith('{') ? '.+?' : escapes(part)).join('') + '$', 'iu'));
      const overflow = [], untranslated = [];
      const visible = el => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return false;
        for (let n = el; n; n = n.parentElement) {
          const style = getComputedStyle(n);
          if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
        }
        return true;
      };
      const text = value => {
        value = value?.trim();
        if (value && lang === 'tr' && english.some(re => re.test(value))) untranslated.push(value);
      };
      for (const el of document.body.querySelectorAll('*')) {
        if (!visible(el) || (el instanceof SVGElement && el.ownerSVGElement)) continue;
        const box = el.getBoundingClientRect();
        const containsCopy = !el.closest('.kit-hint .knob, .kit-hint .hand, .screen-reader');
        if (box.left < -.5 || box.top < -.5 || box.right > innerWidth + .5 || box.bottom > innerHeight + .5 ||
          (containsCopy && el.clientWidth && el.scrollWidth > el.clientWidth + 1) ||
          (containsCopy && el.clientHeight && el.scrollHeight > el.clientHeight + 1)) {
          overflow.push(`${el.id || el.className || el.tagName} ${[box.x, box.y, box.width, box.height].map(Math.round).join(',')}`);
        }
        if (!el.closest('[aria-hidden=true]')) {
          text(el.getAttribute('aria-label'));
          text(el.getAttribute('title'));
          for (const child of el.childNodes) if (child.nodeType === Node.TEXT_NODE) text(child.textContent);
        }
      }
      text(document.title);
      for (const line of window.ducklingsCanvasText) text(line);
      return { untranslated, overflow };
    }, { ...tables, lang });
    assert.deepEqual(findings.untranslated, [], `English leaked into ${lang} ${name}`);
    assert.deepEqual(findings.overflow, [], `${lang} ${name} fits the viewport`);
    await assertTargets(page);
  }

  await capture('tr', 'menu');
  for (const [index, chapter] of ['road', 'garden', 'river', 'marsh', 'lake'].entries()) {
    await page.locator('#chapters button').nth(index + 1).tap();
    await capture('tr', `map-${chapter}`);
  }
  await page.locator('#chapters button').first().tap();
  await page.locator('#menuLanguage').tap();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en', 'menu switches immediately');
  assert.equal(new URL(page.url()).searchParams.get('fast'), '2');
  assert.equal(new URL(page.url()).searchParams.has('lang'), false);
  await page.reload();
  await capture('en', 'menu');
  for (const [index, chapter] of ['road', 'garden', 'river', 'marsh', 'lake'].entries()) {
    await page.locator('#chapters button').nth(index + 1).tap();
    await capture('en', `map-${chapter}`);
  }
  await page.locator('#chapters button').first().tap();
  for (const lang of ['en', 'tr']) {
    // The settings card, in both languages.
    await goto('', lang);
    await page.locator('#settingsOpen').tap();
    await capture(lang, 'settings');
    await page.locator('#settingsBack').tap();
    await goto('?fast=2', lang);
    await page.locator('#chapters button').first().tap();
    await page.locator('#nodes button[data-level="1"]').tap();
    await capture(lang, 'first-lesson');
    await tap(page, '#pause');
    await capture(lang, 'pause');
    if (lang === 'en') {
      await page.locator('#pauseLanguage').tap();
      assert.equal(await page.locator('html').getAttribute('lang'), 'tr');
      assert.equal(await page.textContent('#resume'), tables.tr.resume);
      assert.ok((await state(page)).paused);
      await page.reload();
      assert.equal(await page.locator('html').getAttribute('lang'), 'tr', 'Turkish persists on reload');
      await goto('?fast=2', 'en');
      await page.locator('#nodes button[data-level="1"]').tap();
    } else {
      await page.locator('#resume').tap();
    }
    const { nest } = await state(page);
    await page.touchscreen.tap(Math.round(nest.sx), Math.round(nest.sy));
    await until(page, () => window.ducklingsState().screen === 'end', 'one nest tap clears the first level');
    assert.equal((await state(page)).over, 'nest');
    await until(page, () => document.querySelectorAll('#endStars .got').length === 3, 'star reveal');
    await capture(lang, 'win');
    await goto('?level=20&fast=4', lang);
    await page.locator('#play').tap();
    await capture(lang, 'timed');
    const { mom } = await state(page);
    await page.touchscreen.tap(Math.round(mom.sx), Math.round(mom.sy + 55));
    await until(page, () => window.ducklingsState().screen === 'end', 'time loss');
    await until(page, () => document.querySelectorAll('#endStars .in').length === 3, 'loss star reveal');
    assert.equal((await state(page)).over, 'lost-all');
    await capture(lang, 'loss');

    await goto('?level=2', lang);
    await page.locator('#play').tap();
    await until(page, () => document.querySelector('#peep:not([hidden]) svg'), 'rescue call');
    await capture(lang, 'rescue');

    await goto('?level=5', lang);
    await page.locator('#play').tap();
    await capture(lang, 'road-curb');

    await page.evaluate(() => {
      const save = JSON.parse(localStorage.getItem('ducklings-save'));
      localStorage.setItem('ducklings-save', JSON.stringify({ ...save, opened: 8, endless: 8210 }));
    });
    await goto('?seed=4242&fast=5', lang);
    assert.match(await page.textContent('#endless'), lang === 'tr' ? /8\.210/ : /8,210/);
    await page.locator('#endless').tap();
    await capture(lang, 'endless-open');
    const start = (await state(page)).mom;
    await page.touchscreen.tap(Math.round(start.sx), Math.round(start.sy - 90));
    await until(page, () => document.querySelector('#flockHud.low'), 'low sunlight');
    await capture(lang, 'endless-low');
    await until(page, () => window.ducklingsState().screen === 'end', 'Endless result');
    await capture(lang, 'endless-result');
  }

  await page.evaluate(() => localStorage.setItem('notes.k', 'check'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await goto('?hint=hand', 'tr');
  assert.equal(await page.locator('#notes-button').getAttribute('aria-label'), tables.tr.notes);
  await page.locator('#chapters button').first().tap();
  await page.locator('#nodes button[data-level="1"]').tap();
  await until(page, () => document.querySelector('.kit-hint.on'), 'still shared hint');
  assert.equal(await page.locator('.kit-hint .label').innerText(), tables.tr.hint);
  await capture('tr', 'reduced-motion');
}

// The polish round of 2026-12-22 (NOTES.md): ways out of dead ends, and what came with them. Every step here failed before its change.
const fullSave = (stars = {}, more = {}) => ({ v: 1, sound: false, opened: 40, stars: { ...Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i + 1, 3])), ...stars }, best: {}, endless: 0, home: 40, album: {}, looks: {}, taught: true, ...more });
const putSave = (page, value) => page.evaluate(v => { localStorage.setItem('ducklings-save', JSON.stringify(v)); localStorage.setItem('ducklings:hint', '1'); }, value);
// A card fits: nothing on the shown screen runs past the viewport.
async function fits(page, what) {
  const over = await page.evaluate(() => {
    const el = document.querySelector('.screen.on > div'); if (!el) return 'no card';
    const r = el.getBoundingClientRect();
    return r.top < -1 || r.bottom > innerHeight + 1 || r.left < -1 || r.right > innerWidth + 1 || document.querySelector('.screen.on').scrollHeight > innerHeight + 1 ? JSON.stringify([r.top, r.bottom, r.left, r.right, innerWidth, innerHeight]) : '';
  });
  assert.equal(over, '', `${what} fits the viewport`);
}
// The card fits here and at 320x568, with a picture of each.
async function fitsBoth(page, shot, what, label) {
  const size = page.viewportSize();
  await fits(page, what); await shot(label);
  await page.setViewportSize({ width: 320, height: 568 });
  await fits(page, `${what} at 320x568`); await shot(`${label}-320`);
  await page.setViewportSize(size);
}
// No button's words are cut or spill out of it.
async function fitsButtons(page, selector, what) {
  const bad = await page.locator(selector).evaluateAll(list => list.filter(b => b.offsetParent && (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1)).map(b => b.textContent));
  assert.deepEqual(bad, [], `${what}: words fit their buttons`);
}
async function polish({ page, goto, shot, leave, end, save, name, sent }) {
  const kept = await save();
  // 1. The empty nest: she sits in the nest with too few home and birds still waiting. Stage 12, straight for the nest.
  for (const lang of ['en', 'tr']) {
    await putSave(page, fullSave());
    await goto('?level=12&fast=3', lang);
    await step(`Empty nest (${lang}): start stage 12`, () => tap(page, '#play'));
    let st = await state(page);
    assert.equal(st.backCue, null, 'no go-back cue at the start');
    await finger(page, [['pointerdown', st.nest.sx, Math.max(100, st.nest.sy)]]);
    for (let i = 0; i < 200 && !(st = await state(page)).home; i++) { await finger(page, [['pointermove', st.nest.sx, Math.max(100, st.nest.sy)]]); await sleep(50); }
    assert.ok(st.home && st.arrived < st.need, `she reaches the nest with too few home (${st.arrived} of ${st.need}, waiting ${st.lost})`);
    const t0 = st.t;
    await until(page, () => window.ducklingsState().backCue !== null, 'the go-back cue', 4000);
    st = await state(page);
    assert.ok(st.t - t0 < 2 + .3, `the cue shows within 2 s of coming home (${(st.t - t0).toFixed(2)} s)`);
    assert.equal(st.guide, lang === 'tr' ? 'Yavrular bekliyor. Geri dön, onları al.' : 'They are waiting. Go back for them.');
    assert.ok(await page.locator('#backCue').isVisible(), 'the badge over the nest shows');
    assert.equal(st.over, null, 'the level is still on');
    if (lang === 'en') await shot('go-back-cue');
    // Swim out of the nest: the cue goes.
    await finger(page, [['pointermove', st.mom.sx, st.mom.sy + 220]]);
    await until(page, () => !window.ducklingsState().home, 'she leaves the nest', 6000);
    const left = (await state(page)).t;
    await until(page, () => window.ducklingsState().backCue === null, 'the cue goes when she leaves', 3000);
    assert.ok((await state(page)).t - left < .5 + .3, 'the cue is gone within half a second of leaving');
    assert.equal(await page.locator('#backCue').isVisible(), false);
    await finger(page, [['pointerup', 0, 0]]);
    await leave();
  }
  // The bird to go back for gets its edge mark however far it is. Holding straight for the nest never leaves it beyond
  // the ordinary reach (2.5 pond widths; 2.1 at most, stage 27), so this step serves the page a shorter one.
  await step('Empty nest: the bird to go back for is marked beyond the reach of the other marks', async () => {
    const short = async route => { const res = await route.fetch(), body = await res.text(); assert.match(body, /BEHIND = 2\.5/); await route.fulfill({ response: res, body: body.replace('BEHIND = 2.5', 'BEHIND = .5') }); };
    await page.route('**/ducklings/edge.js*', short);
    await putSave(page, fullSave());
    let st;
    for (let tries = 0; tries < 3; tries++) { // a slow machine can lose the hearts to the pike; the pond is the same each time
      await goto('?level=28&fast=2');
      await tap(page, '#play');
      st = await state(page);
      const hold = type => finger(page, [[type, st.nest.sx, Math.max(100, st.nest.sy)]]);
      await hold('pointerdown');
      for (let i = 0; i < 500 && st.backCue === null && !st.over; i++) { await hold('pointermove'); await sleep(40); st = await state(page); }
      if (!st.over) break;
    }
    assert.ok(st.backCue !== null, `the go-back cue shows on stage 28 (${st.over}, ${st.why})`);
    const target = st.waitingDucks.find(d => d.id === st.backCue);
    assert.ok(target.sy > page.viewportSize().height && st.mom.y - target.y > .5, `the bird is out of view and beyond the short reach (${target.sy}, ${st.mom.y - target.y})`);
    await until(page, () => { const st = window.ducklingsState(); return st.edge.some(m => m.who === 'duck' && m.id === st.backCue); }, 'an edge mark for the bird to go back for', 2000);
    await finger(page, [['pointerup', 0, 0]]);
    await leave();
    await page.unroute('**/ducklings/edge.js*', short);
  });
  // The settle ring and the cue never show together: the ring needs the minimum home, the cue needs it missing.
  await step('No go-back cue while the settle ring fills on stage 4', async () => {
    await goto('?level=4');
    await tap(page, '#play');
    const watch = page.evaluate(() => new Promise(done => { let seen = false; const id = setInterval(() => { const st = window.ducklingsState(); if (st.backCue !== null) seen = true; if (st.over) { clearInterval(id); done(seen); } }, 30); }));
    await follow(page, ROUTES[4].slice(0, 3));
    assert.equal(await watch, false, 'the cue never showed on the partial rescue');
    await until(page, () => window.ducklingsState().screen === 'end', 'end card');
  });
  // 1b. The Lake shut by two stars: two stars on every stage up to 32.
  await step('A shut Lake offers stage 1 for stars', async () => {
    await putSave(page, fullSave(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i + 1, i < 32 ? 2 : 0])), { opened: 33 }));
    await goto('');
    assert.equal(await page.textContent('#play'), 'Earn stars · stage 1');
    await page.locator('#chapters button').nth(5).click();
    assert.equal(await page.textContent('#play'), 'Earn stars · stage 1', 'the Lake tab has the button');
    assert.match(await page.locator('#gate').getAttribute('aria-label'), /Lake opens with 66 stars; you have 64/);
    await shot('lake-gate-map');
    await tap(page, '#play');
    let st = await state(page);
    assert.equal(st.stage, 1, 'it starts stage 1');
    // A stage that holds one or two stars says what the third takes until she has swum three seconds.
    await until(page, () => window.ducklingsState().starGoal, 'the three-star conditions show before the first touch', 3000);
    assert.match(await page.locator('#starGoal').getAttribute('aria-label'), /Three stars: bring all 1 home, no hits, no scares/);
    await shot('star-goal');
    await leave();
  });
  // The earned stars open the chapter: the card says so, and its button and the map lead there. Until then the card counts.
  await step('Earning the last stars says that the Lake is open and leads there', async () => {
    const win1 = async () => { await tap(page, '#play'); const st = await state(page); assert.equal(st.stage, 1); await page.touchscreen.tap(Math.round(st.nest.sx), Math.round(st.nest.sy)); await end(); assert.equal((await state(page)).stars, 3); };
    const twos = more => fullSave({ ...Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i + 1, i < 32 ? 2 : 0])), ...more }, { opened: 33 });
    await putSave(page, twos());
    await goto('?fast=2');
    await win1();
    assert.match(await page.locator('#starTip .gate').getAttribute('aria-label'), /Lake opens with 66 stars; you have 65/, 'still shut: the card counts');
    await fitsBoth(page, shot, `${name} card of a shut chapter`, 'gate-counting');
    await putSave(page, twos({ 32: 3 }));
    for (const lang of ['tr', 'en']) {
      await putSave(page, twos({ 32: 3 }));
      await goto('?fast=2', lang);
      await win1();
      assert.match(await page.locator('#starTip .gate').innerText(), lang === 'tr' ? /Göl açıldı!/ : /Lake is open!/, 'the card says that the chapter is open');
      assert.equal(await page.textContent('#next'), lang === 'tr' ? 'Sıradaki: Göl' : 'Next: Lake');
      await page.locator('#endStars span').last().evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
      await fitsBoth(page, shot, `${name} ${lang} card of an opened chapter`, `${lang}-gate-opened`);
    }
    await tap(page, '#next');
    assert.equal((await state(page)).stage, 33, 'the button starts the first stage of the Lake');
    await leave();
    await putSave(page, twos({ 32: 3 }));
    await goto('?fast=2');
    await win1();
    await tap(page, '#endMenu');
    assert.equal(await page.textContent('#play'), 'Play 33 · Snapper', 'so does the menu after Map');
  });
  // The three-star conditions keep to one line at 320 px: a second one pushed the counts over the nest arrow and the birds.
  await step('The three-star conditions stay clear of the nest arrow at 320x568', async () => {
    const size = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 568 });
    for (const [lang, n] of [['en', 3], ['tr', 6], ['en', 8], ['en', 11], ['en', 12], ['en', 20], ['en', 21], ['tr', 40]]) {
      await putSave(page, fullSave({ [n]: 2 }));
      await goto(`?level=${n}`, lang);
      await tap(page, '#play');
      await until(page, () => window.ducklingsState().starGoal, 'the conditions', 3000);
      if (n === 12 || n === 20) await shot(`star-goal-320-${n}`);
      const seen = await page.evaluate(() => {
        const box = id => { const r = document.getElementById(id).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height }; };
        const hud = box('flockHud'), arrow = box('nestDirection'), parts = [...document.getElementById('starGoal').children].map(e => e.getBoundingClientRect());
        return { hud, arrow: arrow.h ? arrow : null, out: parts.some(p => p.right > hud.r || p.left < hud.l), rows: new Set(parts.map(p => Math.round((p.top + p.bottom) / 2 / 6))).size,
          under: window.ducklingsState().waitingDucks.filter(d => d.sx > hud.l && d.sx < hud.r && d.sy > 0 && d.sy < hud.b).map(d => [Math.round(d.sx), Math.round(d.sy)]) };
      });
      assert.ok(seen.rows === 1 && !seen.out, `stage ${n} ${lang}: one line inside the box (${JSON.stringify(seen)})`);
      if (seen.arrow) assert.ok(seen.hud.b <= seen.arrow.t, `stage ${n} ${lang}: the counts end above the nest arrow (${JSON.stringify(seen)})`);
      assert.deepEqual(seen.under, [], `stage ${n} ${lang}: no waiting duckling under the counts (they end at ${seen.hud.b})`);
      await leave();
    }
    await page.setViewportSize(size);
  });
  // 1c. After the last nest the menu names the earliest stage under three stars, then the endless pond.
  await step('After stage 40 the main button names the stage short of stars', async () => {
    await putSave(page, fullSave({ 7: 2, 31: 1 }));
    await goto('?fast=4');
    assert.equal(await page.textContent('#play'), 'Earn stars · stage 31', 'the fewest stars first');
    await putSave(page, fullSave({ 7: 2 }));
    await goto('?fast=4');
    assert.equal(await page.textContent('#play'), 'Earn stars · stage 7');
    await tap(page, '#play');
    let st = await state(page);
    assert.equal(st.stage, 7);
    await until(page, () => window.ducklingsState().starGoal, 'the three-star conditions on stage 7', 3000);
    await finger(page, [['pointerdown', st.mom.sx, st.mom.sy + 60]]);
    await until(page, () => window.ducklingsState().t > 3.2, 'three seconds of swimming');
    assert.equal((await state(page)).starGoal, false, 'the conditions leave after three seconds');
    await finger(page, [['pointerup', 0, 0]]);
    await leave();
    await putSave(page, fullSave());
    await goto('?fast=4');
    assert.equal(await page.textContent('#play'), 'Endless pond', 'with every star the main button is the endless pond');
    await tap(page, '#play');
    assert.equal((await state(page)).mode, 'endless');
    await leave();
    await page.locator('#chapters button').nth(1).click();
    assert.match(await page.textContent('#play'), /Play 8/, 'a picked chapter still plays its stage');
  });
  // 9. The endless card: sun pads crossed beside the most ever, and why the sun set.
  // Keep a finger a little ahead of her (it has to move with the picture) until `done` says so or the run ends.
  const swimUp = async (done = () => false, ms = 60000, p = page) => {
    const t0 = Date.now(); let st = await state(p), down = false;
    while (Date.now() - t0 < ms && st.screen === 'play' && st.playing && !done(st)) {
      await finger(p, [[down ? 'pointermove' : 'pointerdown', st.mom.sx, st.mom.sy - 90]]); down = true;
      await sleep(80); st = await state(p);
    }
    if (down) await finger(p, [['pointerup', 0, 0]]);
    return st;
  };
  for (const lang of ['en', 'tr']) await step(`Endless card (${lang}): pads beside the most, and why the sun set`, async () => {
    await putSave(page, fullSave({}, lang === 'tr' ? { pads: 9 } : {}));
    await goto('?seed=10&fast=5', lang);
    await tap(page, '#endless');
    await swimUp();
    await end();
    const st = await state(page), pads = await page.locator('#endLine .pads').innerText(), stored = (await save()).pads;
    const crossed = Number(pads.match(/\d+/)[0]);
    if (lang === 'en') {
      assert.ok(crossed >= 1, `this pond gives a pad to a mother who holds straight (${pads})`);
      assert.equal(stored, crossed, 'the most pads is saved');
      assert.match(pads, new RegExp(`^${crossed}\\s*most ${crossed}$`));
      assert.match(await page.locator('#endLine .pads').getAttribute('aria-label'), new RegExp(`Sun pads crossed: ${crossed}. The most so far: ${crossed}`));
    } else {
      assert.equal(stored, 9, 'a shorter run keeps the larger stored number');
      assert.match(pads, /en çok 9$/);
    }
    assert.equal(await page.locator('#starTip .why').count(), st.why === 'dusk' ? 1 : 0, 'the sunset line shows on a sunset and only then');
    assert.equal(await page.textContent('#endMode'), lang === 'tr' ? 'Sonsuz gölet' : 'Endless pond', 'the card names its pond');
    assert.deepEqual([await page.locator('#end .kit-tomorrow').count(), await page.locator('#endWeek').isVisible(), await page.locator('#endShare').isVisible()], [0, false, false], 'the endless card has no daily line, week or share');
    if (st.why === 'dusk') assert.equal(await page.locator('#starTip .why').getAttribute('aria-label'), lang === 'tr' ? 'Güneş her dakika daha hızlı batar' : 'The sun sets faster each minute');
    await page.locator('#endStars span').last().evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    await fits(page, `${name} ${lang} endless card`);
    await shot(`${lang}-endless-card`);
  });
  // A save with an endless best from before the pads were counted: "most" names the day the count began.
  for (const lang of ['en', 'tr']) await step(`Endless card (${lang}): an older best, so the most pads names its first day`, async () => {
    await putSave(page, fullSave({}, { endless: 8020 }));
    await goto('?seed=10&fast=5', lang);
    await tap(page, '#endless');
    await swimUp();
    await end();
    const kept = await save();
    assert.equal(kept.padsFrom, new Date().toISOString().slice(0, 10));
    assert.match(await page.locator('#endLine .pads').innerText(), lang === 'tr' ? /tarihinden beri en çok \d+$/ : /most since \S+ \S+: \d+$/);
    assert.match(await page.locator('#endLine .pads').getAttribute('aria-label'), lang === 'tr' ? /tarihinden beri en çok: \d+$/ : /The most since \S+ \S+: \d+$/);
    await fitsBoth(page, shot, `${name} ${lang} endless card with a dated count`, `${lang}-endless-since`);
  });
  // 10. Reeds get a first look: once ever in the endless pond, on every try of the Reed maze.
  await step('Reeds: a first look in the endless pond, once', async () => {
    await putSave(page, fullSave({}, { met: { weed: 1, log: 1, pike: 1, turtle: 1, bike: 1, heron: 1, gust: 1 } })); // every other first look is behind her
    await goto('?seed=10&fast=3');
    await tap(page, '#endless');
    let st = await swimUp(st => st.intro === 'reeds');
    assert.equal(st.intro, 'reeds', `the reeds are introduced (t ${st.t}, ${st.why})`);
    assert.ok(st.met.includes('reeds') && (await save()).met.reeds === 1, 'and saved as met');
    await until(page, () => window.ducklingsState().guide === 'Reeds: she swims slowly through them', 'the reeds\' words for a screen reader', 3000);
    await shot('reeds-first-look');
    const seenAt = st.t;
    await tap(page, '#pause'); await tap(page, '#pauseRetry');
    st = await swimUp(st => st.t > seenAt + 2);
    assert.ok(st.t > seenAt && !st.introRun.includes('reeds'), 'not shown a second time');
    await leave();
    await goto('?level=30&fast=3');
    await tap(page, '#play');
    st = await swimUp(st => st.intro === 'reeds');
    assert.equal(st.intro, 'reeds', 'the Reed maze shows them on every try, met or not');
    await leave();
  });
  // 2. Time feathers: three stars within the par earns the stage's feather; the setting turns all of it off.
  for (const lang of ['en', 'tr']) await step(`Time feathers (${lang})`, async () => {
    await putSave(page, fullSave());
    await page.evaluate(() => localStorage.removeItem('ducklings:set:feathers'));
    await goto('?fast=2', lang);
    assert.equal(await page.locator('#nodes .feather').count(), 0, 'a save without the swift field shows no feathers');
    await page.locator('#chapters button').first().click();
    assert.equal(await page.textContent('#play'), lang === 'tr' ? 'Oyna · 4. etap: Sazlıklar' : 'Play 4 · Reed pockets');
    await page.locator('#nodes button[data-level="1"]').tap();
    await until(page, () => window.ducklingsState().starGoal, 'the par shows before the first touch', 3000);
    assert.equal(await page.locator('#starGoal').getAttribute('aria-label'), lang === 'tr' ? 'Tüy: üç yıldız, 5 sn içinde' : 'Feather: three stars within 5 s');
    if (lang === 'en') await shot('feather-start');
    let st = await state(page);
    // Too slow first: the time is kept, the feather is not given.
    await page.touchscreen.tap(Math.round(st.mom.sx), Math.round(st.mom.sy));
    await until(page, () => window.ducklingsState().t > 5.2, 'the par to pass', 20000);
    assert.match(await page.locator('#runStats [role=img]').getAttribute('aria-label'), lang === 'tr' ? /sn geçti; tüy için üç yıldızı 5 sn içinde al/ : /s swum; the feather takes three stars within 5 s/);
    st = await state(page);
    await page.touchscreen.tap(Math.round(st.nest.sx), Math.round(st.nest.sy));
    await end();
    st = await state(page);
    assert.equal(st.stars, 3);
    let kept = (await save()).swift?.[1];
    assert.ok(kept > 5 && Math.abs(kept - st.t) < .02, `a slow three-star time is kept (${kept})`);
    assert.equal(st.feathers, 0, 'but it earns no feather');
    assert.ok(await page.locator('#starTip .swift:not(.met)').isVisible(), 'the card shows the time beside the par');
    assert.match(await page.locator('#starTip .swift').getAttribute('aria-label'), lang === 'tr' ? /^Süren: [\d,]+ sn\. Bu etabın tüyü için üç yıldızı 5 sn içinde al$/ : /^Your time: [\d.]+ s\. Three stars within 5 s earns this stage's feather$/);
    await fits(page, `${name} ${lang} card with a time`);
    // Then within the par.
    await tap(page, '#again');
    st = await state(page);
    await page.touchscreen.tap(Math.round(st.nest.sx), Math.round(st.nest.sy));
    await end();
    st = await state(page);
    kept = (await save()).swift[1];
    assert.ok(st.stars === 3 && kept <= 5 && Math.abs(kept - st.t) < .02, `the quicker time replaces it (${kept})`);
    assert.equal(st.feathers, 1, 'one feather');
    assert.ok(await page.locator('#starTip .swift.met.fresh').isVisible(), 'the card says the feather is new');
    await page.locator('#endStars span').last().evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    await fits(page, `${name} ${lang} card with a new feather`);
    await shot(`${lang}-feather-card`);
    await tap(page, '#endMenu');
    await page.locator('#chapters button').first().click();
    assert.equal(await page.locator('#nodes button[data-level="1"] .feather').count(), 1, 'the map marks the stage');
    assert.match(await page.locator('#nodes button[data-level="1"]').getAttribute('aria-label'), lang === 'tr' ? /3 yıldız, tüy$/ : /3 stars, feather$/);
    assert.equal(await page.locator('#nodes .feather').count(), 1);
    if (lang === 'en') await shot('feather-map');
    // A slower run afterwards never takes the feather or the time away.
    await page.locator('#nodes button[data-level="1"]').tap();
    assert.equal((await state(page)).starGoal, false, 'a stage with its feather shows no goal row');
    st = await state(page);
    await page.touchscreen.tap(Math.round(st.mom.sx), Math.round(st.mom.sy));
    await until(page, () => window.ducklingsState().t > 5.2, 'the par to pass', 20000);
    st = await state(page);
    await page.touchscreen.tap(Math.round(st.nest.sx), Math.round(st.nest.sy));
    await end();
    assert.equal((await save()).swift[1], kept, 'the kept time is the quickest');
    assert.ok(await page.locator('#starTip .swift.met:not(.fresh)').isVisible(), 'the card shows the feather as held');
    // Off: no time, no feather, nothing written.
    if (lang === 'tr') return;
    await putSave(page, fullSave({}, { swift: { 2: 6.1 } }));
    await page.evaluate(() => localStorage.setItem('ducklings:set:feathers', 'off'));
    await goto('?fast=2');
    await page.locator('#chapters button').first().click();
    assert.equal(await page.locator('#nodes .feather').count(), 0, 'off: the map shows no feathers');
    await page.locator('#nodes button[data-level="1"]').tap();
    await until(page, () => document.querySelector('#runStats').textContent === 'Stage 1', 'off: no clock in the counts', 3000);
    st = await state(page);
    assert.ok(!st.starGoal && !st.featherRun, 'off: no par at the start');
    await page.touchscreen.tap(Math.round(st.nest.sx), Math.round(st.nest.sy));
    await end();
    assert.equal(await page.locator('#starTip .swift').count(), 0, 'off: the card shows no time');
    assert.deepEqual((await save()).swift, { 2: 6.1 }, 'off: the swift field is not written');
    await tap(page, '#endMenu'); await tap(page, '#settingsOpen');
    assert.equal(await page.locator('#settingsPanel button[aria-pressed="true"]').filter({ hasText: 'Off' }).count() >= 1, true);
    await fits(page, `${name} settings card`);
    await shot('settings-with-feathers');
    await tap(page, '#settingsBack');
    await page.evaluate(() => localStorage.removeItem('ducklings:set:feathers'));
  });
  await step('Time feathers: the setting on the pause card applies at once, both ways', async () => {
    for (let n = 1; n < PARS.length; n++) for (const extra of [1, 2]) assert.ok(swift(n, PARS[n]) && shownSeconds(PARS[n]) === PARS[n] && shownSeconds(PARS[n] + extra / 60) > PARS[n], `stage ${n}: ${extra} ticks over the par reads as more than the par`);
    await putSave(page, fullSave());
    await goto('?level=4&fast=1');
    await tap(page, '#play');
    await until(page, () => window.ducklingsState().starGoal && document.querySelector('#runStats .icon'), 'the par and the clock', 3000);
    for (const [value, shows] of [['off', false], ['on', true]]) {
      await tap(page, '#pause'); await tap(page, '#settings2');
      await page.locator(`[data-setting="feathers"] [data-value="${value}"]`).evaluate(b => b.click());
      await tap(page, '#settingsBack'); await tap(page, '#resume');
      await until(page, shows => window.ducklingsState().starGoal === shows && !!document.querySelector('#runStats .icon') === shows, `${value}: the par and the clock ${shows ? 'come back' : 'go'}`, 3000, shows);
    }
    await leave();
    await page.evaluate(() => localStorage.removeItem('ducklings:set:feathers'));
  });
  // 4. The album: names, every look a name has been seen with, a page per duckling.
  await step('Album: an old save opens with one look per met name', async () => {
    await putSave(page, { v: 1, sound: false, opened: 8, stars: { 1: 2, 7: 3 }, best: { 1: 140 }, endless: 0, home: 5, album: { Pip: 1, 'Dot 2': 4 }, taught: true });
    await goto('');
    await tap(page, '#albumOpen');
    let st = await state(page);
    assert.deepEqual([st.seen.Pip.length, st.seen.Dot.length, st.seen.Bean.length, st.looksSeen], [1, 1, 0, 2]);
    assert.equal(await page.locator('#albumArt button:not(:disabled)').count(), 2, 'two names met');
    assert.deepEqual(await page.locator('#albumArt button:not(:disabled) span').allTextContents(), ['Pip', 'Dot'], 'each met cell shows its name');
    assert.equal(await page.locator('#albumArt button:disabled').first().getAttribute('aria-label'), 'Not met yet');
    assert.match(await page.locator('#albumArt [data-name="Dot"]').getAttribute('aria-label'), /^Dot: home 4 times, 1 of 6 looks seen$/);
    assert.match(await page.locator('#albumArt').getAttribute('aria-label'), /2 of 16 met/);
    assert.equal((await save()).seen, undefined, 'opening the album writes nothing');
    // A duckling's page, by keyboard as well as by touch: Enter on a cell, then Back to the album.
    await page.locator('#albumArt [data-name="Dot"]').focus();
    await page.keyboard.press('Enter');
    assert.equal((await state(page)).albumPick, 'Dot');
    assert.equal(await page.textContent('#albumName'), 'Dot');
    assert.equal(await page.locator('#albumHome [role=img]').getAttribute('aria-label'), 'Home 4 times');
    assert.equal(await page.locator('#albumLooks button:not(:disabled)').count(), 1, 'one look seen, five to find');
    assert.equal(await page.locator('#albumLooks button[aria-pressed="true"]').count(), 1);
    await assertTargets(page);
    await tap(page, '#albumBack');
    st = await state(page);
    assert.ok(st.screen === 'albumCard' && st.albumPick === null, 'Back returns to the album first');
    await tap(page, '#albumBack');
    assert.equal((await state(page)).screen, 'menu');
  });
  await step('Album: a stage keeps every arrived bird\'s look under its name', async () => {
    await putSave(page, fullSave({}, { album: { Pip: 1 }, looks: { Pip: 'loud' }, seen: { Pip: ['loud'] } }));
    await goto('?level=4');
    await tap(page, '#play');
    await follow(page, ROUTES[4]);
    await end();
    const st = await state(page), kept = (await save()).seen;
    assert.equal(st.arrived, 4);
    for (const [i, trait] of st.arrivedLooks) assert.ok(st.seen[Object.keys(st.seen)[i]].includes(trait) && kept[Object.keys(st.seen)[i]].includes(trait), `name ${i} keeps the look ${trait}`);
    assert.ok(kept.Pip.includes('loud'), 'a look kept before stays');
    for (const bird of Object.keys(kept)) if (bird !== 'Pip') assert.deepEqual([...kept[bird]].sort(), [...new Set(st.arrivedLooks.filter(([i]) => Object.keys(st.seen)[i] === bird).map(([, look]) => look))].sort(), `${bird} has only the looks that came home`);
  });
  await step('Album: a save from before the looks were listed keeps its look when that duckling comes home with another', async () => {
    const names = ['Pip', 'Dot', 'Bean', 'Sunny', 'Nib', 'Puff', 'Wren', 'Fig', 'Moss', 'Tuft', 'Bun', 'Pebble', 'Clover', 'Button', 'Pudding', 'Sprout'];
    await putSave(page, fullSave({}, { album: Object.fromEntries(names.map(n => [n, 1])), looks: Object.fromEntries(names.map(n => [n, 'brave'])) }));
    await goto('?level=1&fast=2');
    const before = (await state(page)).looksSeen;
    await tap(page, '#play');
    let st = await state(page);
    await page.touchscreen.tap(Math.round(st.nest.sx), Math.round(st.nest.sy));
    await end();
    st = await state(page);
    const [[i, look]] = st.arrivedLooks, bird = Object.keys(st.seen)[i];
    assert.notEqual(look, 'brave', 'stage 1 brings home another look');
    assert.deepEqual([...(await save()).seen[bird]].sort(), ['brave', look].sort(), `${bird} keeps the old look beside the new one`);
    assert.equal(st.looksSeen, before + 1);
    // A duckling that comes home for the first time has the one look it came with.
    await putSave(page, fullSave());
    await goto('?level=1&fast=2');
    assert.equal((await state(page)).looksSeen, 0);
    await tap(page, '#play');
    st = await state(page);
    await page.touchscreen.tap(Math.round(st.nest.sx), Math.round(st.nest.sy));
    await end();
    assert.deepEqual([(await save()).seen, (await state(page)).looksSeen], [{ [bird]: [look] }, 1], 'a first homecoming adds one look');
  });
  await step('Album: the birds in line at a sun pad are seen, the home count does not move', async () => {
    await putSave(page, fullSave({}, { met: { weed: 1, log: 1, pike: 1, turtle: 1, bike: 1, heron: 1, gust: 1, reeds: 1 } }));
    await goto('?seed=10&fast=5');
    await tap(page, '#endless');
    await swimUp();
    await end();
    const kept = await save();
    assert.equal(kept.home, 40, 'home is as it was');
    assert.deepEqual(kept.album, {}, 'and so are the times home');
    assert.ok(Object.keys(kept.seen || {}).length >= 1, `a pad adds looks (${JSON.stringify(kept.seen)})`);
    await tap(page, '#endMenu'); await tap(page, '#albumOpen');
    const seenOnly = page.locator('#albumArt button:not(:disabled)').first();
    assert.match(await seenOnly.getAttribute('aria-label'), /home 0 times, 1 of 6 looks seen/);
    await tap(page, '#albumBack');
  });
  await step('Album: fits 320x568 in Turkish with names on, and at this size', async () => {
    const size = page.viewportSize();
    await putSave(page, fullSave({}, { album: Object.fromEntries(['Pip', 'Dot', 'Bean', 'Sunny', 'Nib', 'Puff', 'Wren', 'Fig', 'Moss', 'Tuft', 'Bun', 'Pebble', 'Clover', 'Button', 'Pudding', 'Sprout'].map((n, i) => [n, i + 9])), seen: { Pudding: ['eager', 'sleepy', 'brave', 'curious', 'tiny', 'loud'] } }));
    for (const [w, h] of [[size.width, size.height], [320, 568]]) {
      await page.setViewportSize({ width: w, height: h });
      await goto('', 'tr');
      await tap(page, '#albumOpen');
      await fits(page, `${name} tr album at ${w}x${h}`);
      const wide = await page.locator('#albumArt button').evaluateAll(list => list.filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.dataset.name));
      assert.deepEqual(wide, [], 'every name fits its cell');
      await shot(`tr-album-${w}`);
      await page.locator('#albumArt [data-name="Pudding"]').tap();
      await fits(page, `${name} tr album page at ${w}x${h}`);
      assert.equal(await page.locator('#albumLooks button:not(:disabled)').count(), 6);
      await page.locator('#albumLooks [data-look="tiny"]').tap();
      assert.equal(await page.locator('#albumLooks [data-look="tiny"]').getAttribute('aria-pressed'), 'true', 'a seen look can be picked');
      await shot(`tr-album-page-${w}`);
    }
    // A short landscape screen: the page of a duckling low in the album opens at its top, and Back returns to its cell.
    await page.setViewportSize({ width: 568, height: 320 });
    await goto('', 'tr');
    await tap(page, '#albumOpen');
    await page.locator('#albumArt [data-name="Pudding"]').tap();
    const top = () => page.evaluate(() => document.querySelector('#albumCard > div').getBoundingClientRect().top);
    assert.ok(await top() >= 0, `the page opens at its top (${await top()})`);
    await shot('tr-album-page-568');
    await tap(page, '#albumBack');
    const cell = await page.locator('#albumArt [data-name="Pudding"]').boundingBox();
    assert.ok(cell.y >= 0 && cell.y + cell.height <= 321, `Back shows the cell it came from (${JSON.stringify(cell)})`);
    await page.setViewportSize(size);
  });
  // 5. Today's pond: the card names the pond and its date, says when the next one comes, shows the last seven days and
  // shares a picture. The page's clock is 2026-12-30 12:00 UTC on a phone in Auckland (already the 31st there): the
  // daily's day, the strip and the date are the UTC ones.
  await step('Today\'s pond: date, week, time left, share (Turkish, a phone 13 hours ahead of UTC)', async () => {
    const size = page.viewportSize();
    const ctx = await page.context().browser().newContext({ viewport: size, hasTouch: true, isMobile: true, deviceScaleFactor: 2, timezoneId: 'Pacific/Auckland', locale: 'tr-TR' });
    const p = await ctx.newPage(), posts = [], problems = [];
    try {
      await ctx.route('**', r => { const u = r.request().url(); if (u.startsWith(base) || u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); const b = r.request().postDataBuffer(); if (b) { try { posts.push(gunzipSync(b).toString()); } catch { posts.push(b.toString()); } } return r.abort(); });
      p.on('pageerror', e => problems.push(String(e)));
      await p.clock.setFixedTime(new Date('2026-12-30T12:00:00Z'));
      const seeded = fullSave({}, { endless: 777, days: { '2026-12-28': { pads: 3, best: 900 }, '2026-12-29': { pads: 5, best: 2000 }, '2026-11-01': { pads: 1, best: 10 } }, met: { weed: 1, log: 1, pike: 1, turtle: 1, bike: 1, heron: 1, gust: 1, reeds: 1 } });
      const open = async query => { await p.goto(`${base}/ducklings/?lang=tr&${query}`); await p.waitForFunction(() => window.ducklingsState); };
      await p.addInitScript(() => { window.ducklingsCanvasText = new Set(); for (const key of ['fillText', 'strokeText']) { const draw = CanvasRenderingContext2D.prototype[key]; CanvasRenderingContext2D.prototype[key] = function (value, ...args) { window.ducklingsCanvasText.add(String(value)); return draw.call(this, value, ...args); }; } });
      await open('fast=5');
      await p.evaluate(() => localStorage.setItem('hf-lab-send-localhost', '1')); // recording on, as on the live site
      await putSave(p, seeded);
      await open('fast=5');
      await tap(p, '#daily');
      let st = await state(p);
      assert.equal(st.dailyDay, '2026-12-30', 'the day is the UTC day');
      await until(p, () => window.ducklingsCanvasText.has('Günün göleti · 30 Ara'), 'the pond names itself and its date before the first touch', 4000);
      await p.screenshot({ path: join(SHOTS, `${name}-tr-today-start.png`), scale: 'css' });
      await tap(p, '#pause');
      assert.match(await p.textContent('#pausedLine'), /^Günün göleti · 30 Ara · /, 'the pause card names it too');
      await tap(p, '#resume');
      await swimUp(() => false, 60000, p);
      await until(p, () => window.ducklingsState().screen === 'end', 'end card');
      st = await state(p);
      const kept = await p.evaluate(() => JSON.parse(localStorage.getItem('ducklings-save')));
      const crossed = Number((await p.locator('#endLine .pads').innerText()).match(/\d+/)[0]);
      assert.equal(await p.textContent('#endMode'), 'Günün göleti · 30 Ara', 'the card names today\'s pond and its date');
      assert.deepEqual(await p.locator('#endWeek span').evaluateAll(list => list.map(el => el.dataset.day.slice(5))), ['12-24', '12-25', '12-26', '12-27', '12-28', '12-29', '12-30'], 'seven UTC days, today last');
      assert.deepEqual(await p.locator('#endWeek span').evaluateAll(list => list.map(el => el.className.trim())), ['', '', '', '', 'played', 'played', 'played today'], 'three filled days and four empty');
      assert.deepEqual(await p.locator('#endWeek span b').allTextContents(), ['·', '·', '·', '·', '3', '5', String(crossed)]);
      assert.equal(await p.locator('#endWeek').getAttribute('aria-label'), `Son yedi günde günün göleti, geçilen nilüferler: 28 Ara: 3, 29 Ara: 5, 30 Ara: ${crossed}`);
      assert.deepEqual(kept.days['2026-12-30'], { pads: crossed, best: st.score }, 'the day is kept');
      assert.deepEqual([kept.days['2026-12-28'], kept.days['2026-11-01'], kept.endless], [{ pads: 3, best: 900 }, { pads: 1, best: 10 }, 777], 'earlier days and the endless best are as they were');
      assert.deepEqual(kept.daily, { day: '2026-12-30', best: st.score }, 'the daily field keeps its shape');
      assert.match(await p.textContent('#end .kit-tomorrow'), /^Yeni günlük yaklaşık 12 sa sonra/, 'the time left to the next pond');
      // Share: one call, one PNG, no request to anywhere.
      await p.evaluate(() => { window.shares = []; navigator.canShare = () => true; navigator.share = async d => { window.shares.push({ files: (d.files || []).map(f => [f.name, f.type, f.size]), text: d.text }); }; });
      assert.equal(await p.textContent('#endShare'), 'Paylaş');
      await p.locator('#endShare').tap();
      await until(p, () => window.ducklingsState().shared === 'shared', 'the share', 5000);
      const shares = await p.evaluate(() => window.shares);
      assert.equal(shares.length, 1, 'one share');
      assert.deepEqual(shares[0].files.map(f => f.slice(0, 2)), [['follow-me-2026-12-30.png', 'image/png']]);
      assert.ok(shares[0].files[0][2] > 20000, `a real picture (${shares[0].files[0][2]} bytes)`);
      assert.match(shares[0].text, /^Peşimden Gel, 30 Ara günün göleti: \d+ nilüfer, [\d.]+ puan$/);
      await sleep(1500);
      assert.ok(posts.length > 0 && !posts.some(b => b.includes('"share"')), `sharing tells the lab nothing (${posts.length} posts seen)`);
      await p.waitForFunction(() => document.querySelectorAll('#endStars span').length === 3);
      const over = await p.evaluate(() => { const r = document.querySelector('.screen.on > div').getBoundingClientRect(); return r.bottom > innerHeight + 1 || document.querySelector('.screen.on').scrollHeight > innerHeight + 1 ? `${r.bottom} of ${innerHeight}` : ''; });
      assert.equal(over, '', `${name} tr today card fits the viewport`);
      await p.screenshot({ path: join(SHOTS, `${name}-tr-today-card.png`), scale: 'css' });
      // Fifteen hours on it is the 31st in UTC: a new pond, yesterday in the strip, and the card of a finished old day says a new one is out.
      await p.clock.setFixedTime(new Date('2026-12-31T03:00:00Z'));
      await tap(p, '#endMenu');
      assert.equal(await p.textContent('#daily'), 'Günün göleti', 'a new day starts with no best');
      // A pond begun before midnight ends after another tab stored the new day's best: that best stays, and the old day gets its own.
      await p.clock.setFixedTime(new Date('2026-12-30T23:59:00Z'));
      await open('fast=5');
      await tap(p, '#daily');
      assert.equal((await state(p)).dailyDay, '2026-12-30');
      await p.clock.setFixedTime(new Date('2026-12-31T00:01:00Z'));
      await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('ducklings-save')); localStorage.setItem('ducklings-save', JSON.stringify({ ...v, daily: { day: '2026-12-31', best: 5000 } })); });
      await swimUp(() => false, 60000, p);
      await until(p, () => window.ducklingsState().screen === 'end', 'end card');
      const late = await p.evaluate(() => JSON.parse(localStorage.getItem('ducklings-save')));
      assert.deepEqual(late.daily, { day: '2026-12-31', best: 5000 }, 'the new day\'s best is as the other tab left it');
      assert.ok(late.days['2026-12-30'].best >= st.score, 'the old day keeps its best');
      await p.evaluate(v => localStorage.setItem('ducklings-save', JSON.stringify(v)), kept);
      await p.clock.setFixedTime(new Date('2026-12-31T03:00:00Z'));
      // A slowed agent run writes no day and no best, as before.
      await open('fast=5&labRunSource=agent&labPace=0.9');
      await tap(p, '#daily');
      assert.equal((await state(p)).dailyDay, '2026-12-31');
      await swimUp(() => false, 90000, p);
      await until(p, () => window.ducklingsState().screen === 'end', 'end card', 30000);
      const after = await p.evaluate(() => JSON.parse(localStorage.getItem('ducklings-save')));
      assert.deepEqual([after.days['2026-12-31'], after.daily.day], [undefined, '2026-12-30'], 'a slowed run keeps no day');
      assert.deepEqual(await p.locator('#endWeek span b').allTextContents(), ['·', '·', '·', '3', '5', String(crossed), '·'], 'the strip moved on a day');
      assert.deepEqual(problems, [], 'page errors');
    } finally { await ctx.close(); }
  });
  // 6. Long day: the third pond. Its own best, a count of the hidden, and no write to the endless best or today's.
  for (const lang of ['en', 'tr']) await step(`Long day: its own best, the hidden count, nothing else written (${lang})`, async () => {
    await putSave(page, { v: 1, sound: false, opened: 3, stars: { 1: 1, 2: 1 }, best: {}, endless: 0, home: 2, album: {}, taught: true });
    await goto('', lang);
    assert.ok(await page.locator('#long').isHidden(), 'Long day waits for the endless pond to open');
    await putSave(page, fullSave({}, { endless: 5, daily: { day: '2020-01-01', best: 55 }, met: { weed: 1, log: 1, pike: 1, turtle: 1, bike: 1, heron: 1, gust: 1, reeds: 1 } }));
    await goto('?seed=10&fast=5', lang);
    assert.equal(await page.textContent('#long'), lang === 'tr' ? 'Uzun gün' : 'Long day');
    await fitsButtons(page, '#modes button', `${name} ${lang} mode buttons`);
    await shot(`${lang}-long-menu`);
    await tap(page, '#long');
    let st = await state(page);
    assert.deepEqual([st.mode, st.long], ['long', true]);
    await until(page, () => document.querySelector('#flockHud .hiding')?.getAttribute('aria-label')?.length > 0, 'the hidden count in the counts');
    assert.equal(await page.locator('#flockHud .hiding').getAttribute('aria-label'), lang === 'tr' ? 'Temelli saklanan: 9 yavrudan 0. 9 olunca gün biter' : 'Hiding for good: 0 of 9. At 9 the day is over');
    await shot(`${lang}-long-start`);
    // The counts of a long, good day stay in their box and off the pause button, here and at 320 px.
    const size = page.viewportSize();
    for (const width of [size.width, 320]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : size.height });
      const spill = await page.evaluate(() => {
        const put = (el, text) => { el.lastChild.textContent = text; }, [score, sun] = document.querySelectorAll('#runStats .stat'), [line, hiding] = document.querySelectorAll('#flockCount .stat');
        put(score, '28,840'); put(sun, '100'); put(line, '10'); put(hiding, '7/9');
        const hud = document.getElementById('flockHud').getBoundingClientRect(), pause = document.getElementById('pause').getBoundingClientRect(), hearts = document.getElementById('heartState').getBoundingClientRect();
        const bad = [score, sun, line, hiding].map(e => e.getBoundingClientRect()).filter(r => r.right > hud.right || r.left < hud.left || r.bottom > hud.bottom).length;
        return { bad, right: hud.right, pause: pause.left, left: hud.left, hearts: hearts.right };
      });
      assert.ok(spill.bad === 0 && spill.right <= spill.pause && spill.left >= spill.hearts, `${lang} Long day counts at ${width}: ${JSON.stringify(spill)}`);
    }
    await shot(`${lang}-long-320`);
    await page.setViewportSize(size);
    await swimUp();
    await end();
    st = await state(page);
    const kept = await save();
    assert.equal(await page.textContent('#endMode'), lang === 'tr' ? 'Uzun gün' : 'Long day');
    assert.equal(kept.longDay, st.score, 'Long day keeps its own best');
    assert.deepEqual([kept.endless, kept.daily, kept.days, kept.pads], [5, { day: '2020-01-01', best: 55 }, undefined, undefined], 'the endless best, today\'s best, the days and the pads are as they were');
    assert.equal(await page.locator('#starTip .why').count(), 0, 'no "the sun runs faster" line: in a Long day it does not');
    assert.equal(await page.locator('#endLine .hidden, #endLine [aria-label*="9"]').count() > 0, true, 'the card counts the hidden of nine');
    assert.deepEqual([await page.locator('#end .kit-tomorrow').count(), await page.locator('#endShare').isVisible(), await page.locator('#endWeek').isVisible()], [0, false, false]);
    await page.waitForFunction(() => document.querySelectorAll('#endStars span').length === 3);
    await fits(page, `${name} ${lang} long day card`);
    await shot(`${lang}-long-card`);
    await tap(page, '#endMenu');
    // (a run that scored nothing leaves the plain name: a slow machine can lose all three hearts before the first points)
    assert.equal(await page.textContent('#long'), `${lang === 'tr' ? 'Uzun gün' : 'Long day'}${st.score > 0 ? ' · ' + st.score.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US') : ''}`, 'the menu shows the Long day best');
    await fitsButtons(page, '#modes button', `${name} ${lang} mode buttons with bests`);
    // Again on the card starts a Long day again, not the endless pond.
    await tap(page, '#long'); await tap(page, '#pause');
    assert.match(await page.textContent('#pausedLine'), lang === 'tr' ? /^Uzun gün · / : /^Long day · /);
    await tap(page, '#pauseMenu');
  });
  // 7. Two settings that ease play, both off by default: the amber ring on the last duckling, and the brush pickup.
  await step('Settings: the tail ring shows only with "always", while she is over a lane and the last duckling is not', async () => {
    await putSave(page, fullSave({}));
    const seen = async () => {
      await goto('?level=27&fast=2');
      await tap(page, '#play');
      const got = { ring: 0, wrong: 0, after: 0 };
      await swimUp(st => {
        const top = 1.11;
        if (st.tailRing) { got.ring++; if (st.mom.y <= top) got.wrong++; }
        return st.mom.y > 1.3 || st.t > 9;
      }, 20000);
      return got;
    };
    assert.equal((await seen()).ring, 0, 'with the default the ring is never reported outside the lesson');
    await page.evaluate(() => localStorage.setItem('ducklings:set:tail', 'always'));
    const on = await seen();
    assert.ok(on.ring > 0, `with "always" the ring is reported past the first log lane (${JSON.stringify(on)})`);
    assert.equal(on.wrong, 0, 'and never while she is still below the lane');
    await page.evaluate(() => localStorage.removeItem('ducklings:set:tail'));
  });
  for (const lang of ['en', 'tr']) await step(`Settings: with the brush pickup a pond keeps no best and its card says so (${lang})`, async () => {
    await putSave(page, fullSave({}, { endless: 4321, met: { weed: 1, log: 1, pike: 1, turtle: 1, bike: 1, heron: 1, gust: 1, reeds: 1 } }));
    await page.evaluate(() => localStorage.setItem('ducklings:set:reach', 'brush'));
    await goto('?seed=10&fast=5', lang);
    await tap(page, '#endless');
    assert.equal((await state(page)).reach, 0.11);
    await swimUp();
    await end();
    const kept = await save();
    assert.deepEqual([kept.endless, kept.pads], [4321, undefined], 'no best and no most pads are written');
    assert.equal(await page.locator('#starTip .nobest').getAttribute('aria-label'), lang === 'tr' ? 'Bu gölet “Yanından geçince” ayarıyla yüzüldü, bu yüzden rekor tutulmaz' : 'This pond was swum with “Brush past”, so it keeps no best');
    assert.equal(await page.locator('#starTip .nobest').innerText(), lang === 'tr' ? '“Yanından geçince”: rekor tutulmaz' : 'Brush past: no best kept', 'the visible words name the setting');
    assert.match(await page.locator('#endLine .pads').innerText(), /^\s*\d+\s*$/, 'the pads stand alone: no "most" that this run cannot set');
    assert.doesNotMatch(await page.locator('#endLine .pads').getAttribute('aria-label'), /most|en çok/);
    await page.waitForFunction(() => document.querySelectorAll('#endStars span').length === 3);
    await fitsBoth(page, shot, `${name} ${lang} brush card`, `${lang}-brush-card`);
    // The settings card holds seven rows now: it fits here and at 320x568.
    const size = page.viewportSize();
    for (const [w, h] of [[size.width, size.height], [320, 568]]) {
      await page.setViewportSize({ width: w, height: h });
      await goto('', lang);
      await tap(page, '#settingsOpen');
      const over = await page.evaluate(() => { const card = document.querySelector('#settingsCard > div'), r = card.getBoundingClientRect(), back = document.querySelector('#settingsBack').getBoundingClientRect(); return { cut: [...card.querySelectorAll('button')].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent), inside: r.top >= -1 && r.bottom <= innerHeight + 1, back: back.top >= 0 && back.bottom <= innerHeight + 1, rows: card.querySelectorAll('.setting').length }; });
      assert.deepEqual(over.cut, [], `${lang} settings at ${w}: no option's words are cut`);
      assert.ok(over.inside && over.back, `${lang} settings at ${w}: the card is inside the screen and Back is in reach (${JSON.stringify(over)})`);
      assert.equal(over.rows, 7);
      assert.equal(await page.locator('#settingsPanel [data-setting="reach"] small').innerText(), lang === 'tr' ? 'Göletlerde rekor, etaplarda süre tutulmaz.' : 'Ponds keep no best and stages no time.', 'the row says what the brush costs');
      // the last row can be scrolled to and tapped
      await page.evaluate(() => { const card = document.querySelector('#settingsCard > div'); card.scrollTop = card.scrollHeight; });
      const hit = await page.locator('#settingsCard .setting').last().locator('button').last().evaluate(b => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b; });
      assert.ok(hit, `${lang} settings at ${w}: the last row's option is not under Back`);
      await shot(`${lang}-settings-${w}`);
    }
    await page.setViewportSize(size);
    await page.evaluate(() => localStorage.removeItem('ducklings:set:reach'));
    await goto('?seed=10&fast=5', lang);
    await tap(page, '#endless');
    assert.equal((await state(page)).reach, null, 'the default run carries no reach');
    await tap(page, '#pause'); await tap(page, '#pauseMenu');
  });
  // A run keeps the pickup rule it started with: Settings opens from the pause card, and a switch there must not turn an
  // eased pond into a best, nor take the best from a pond that was swum by the usual rule.
  for (const [from, to] of [['brush', 'touch'], ['touch', 'brush']]) await step(`Settings: pickup switched from ${from} to ${to} on the pause card`, async () => {
    await putSave(page, fullSave({}, { endless: 5, met: { weed: 1, log: 1, pike: 1, turtle: 1, bike: 1, heron: 1, gust: 1, reeds: 1 } }));
    await page.evaluate(v => localStorage.setItem('ducklings:set:reach', v), from);
    await goto('?seed=10&fast=5');
    await tap(page, '#endless');
    await tap(page, '#pause'); await tap(page, '#settings2');
    const row = page.locator('#settingsPanel .setting', { hasText: 'Picking up a duckling' });
    await row.locator('button', { hasText: to === 'brush' ? 'Brush past' : 'Touch it' }).evaluate(b => b.click());
    assert.match(await row.locator('small').innerText(), /Starts with the next swim\.$/, 'the row says that this swim keeps its rule');
    await tap(page, '#settingsBack'); await tap(page, '#resume');
    await swimUp();
    await end();
    const st = await state(page), kept = await save();
    assert.ok(st.score > 5, `the run scores (${st.score})`);
    assert.equal(kept.endless, from === 'brush' ? 5 : st.score, `a pond started with ${from} ${from === 'brush' ? 'keeps no best' : 'keeps its best'}`);
    assert.equal(await page.locator('#starTip .nobest').count(), from === 'brush' ? 1 : 0, 'and the card says the same');
  });
  await step('Settings: with the brush pickup today\'s pond keeps no day, a stage keeps its stars and no time', async () => {
    await putSave(page, fullSave({ 1: 0 }, { met: { weed: 1, log: 1, pike: 1, turtle: 1, bike: 1, heron: 1, gust: 1, reeds: 1 } }));
    await page.evaluate(() => localStorage.setItem('ducklings:set:reach', 'brush'));
    await goto('?fast=5');
    await tap(page, '#daily');
    await swimUp();
    await end();
    let kept = await save();
    assert.deepEqual([kept.daily, kept.days], [undefined, undefined], 'no best and no day are written');
    assert.match(await page.textContent('#endScore'), /^[\d,]+ pts$/, 'the card gives the points alone, not "best 0"');
    assert.equal(await page.locator('#endShare').isVisible(), false, 'and no picture to share');
    assert.match(await page.locator('#endWeek').getAttribute('aria-label'), /none kept yet$/, 'the strip does not say that no pond was played');
    await goto('?level=1&fast=2');
    await tap(page, '#play');
    const st = await state(page);
    await page.touchscreen.tap(Math.round(st.nest.sx), Math.round(st.nest.sy));
    await end();
    kept = await save();
    assert.deepEqual([kept.stars[1], kept.swift], [3, undefined], 'three stars are kept, no time is');
    assert.equal(await page.locator('#starTip .swift').count(), 0, 'and the card shows no time to beat');
    assert.equal(await page.locator('#starTip .nobest').innerText(), 'Brush past: no time kept', 'and says why');
    await fitsBoth(page, shot, `${name} brush stage card`, 'brush-stage-card');
    await page.evaluate(() => localStorage.removeItem('ducklings:set:reach'));
  });
  if (!process.env.VISUAL_ONLY && !process.env.POLISH_ONLY) await step('Each run records the three new settings', async () => {
    const all = sent.map(body => JSON.stringify(body)).join('\n');
    for (const pair of ['"feathers":"on"', '"feathers":"off"', '"tail":"lessons"', '"tail":"always"', '"reach":"touch"', '"reach":"brush"']) assert.ok(all.includes(pair), `a run start records ${pair}`);
  });
  // The Turkish title stays on one line with wider letters (a stand-in for another machine's font).
  await step('Turkish title on one line with wider letters', async () => {
    await goto('', 'tr');
    const lines = () => page.evaluate(() => { const h = document.querySelector('#menu h1'), s = getComputedStyle(h); return { lines: Math.round(h.getBoundingClientRect().height / parseFloat(s.lineHeight)), over: h.scrollWidth - h.clientWidth, size: parseFloat(s.fontSize) }; });
    const before = await lines();
    assert.equal(before.lines, 1);
    await page.evaluate(() => { document.querySelector('#menu h1').style.letterSpacing = '.6em'; dispatchEvent(new Event('resize')); });
    const wide = await lines();
    assert.ok(wide.lines === 1 && wide.over <= 1, `one line, inside the card (${JSON.stringify(wide)})`);
    assert.ok(wide.size < before.size, 'it shrank to fit');
    await page.evaluate(() => { document.querySelector('#menu h1').style.letterSpacing = ''; dispatchEvent(new Event('resize')); });
    assert.equal((await lines()).size, before.size, 'and comes back');
  });
  await putSave(page, kept);
}

async function run(name, engine, device, localizationOnly = false) {
  const browser = await engine.launch();
  const context = await browser.newContext({ ...device, locale: 'en-US' });
  const page = await context.newPage();
  const errors = [], sent = [];
  page.setDefaultTimeout(12000);
  await context.route('https://human.adamwhite.work/**', async route => {
    const req = route.request();
    const cors = { 'access-control-allow-origin': base, 'access-control-allow-headers': 'Content-Type' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    sent.push(JSON.parse(gunzipSync(req.postDataBuffer()).toString()));
    return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '{"ok":true}' });
  });
  await page.addInitScript(() => {
    window.ducklingsCanvasText = new Set();
    for (const key of ['fillText', 'strokeText']) {
      const draw = CanvasRenderingContext2D.prototype[key];
      CanvasRenderingContext2D.prototype[key] = function (value, ...args) {
        window.ducklingsCanvasText.add(String(value));
        return draw.call(this, value, ...args);
      };
    }
    const Real = window.AudioContext || window.webkitAudioContext;
    window.audioMade = 0;
    if (Real) window.AudioContext = window.webkitAudioContext = class extends Real {
      constructor(...args) { super(...args); window.audioMade++; }
    };
  });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  const shot = async (label, folder = SHOTS) => {
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.screenshot({ path: join(folder, `${name}-${label}.png`), scale: 'css' });
  };
  const goto = (suffix = '', lang = 'en') => {
    const url = new URL(`/ducklings/${suffix}`, base);
    if (lang) url.searchParams.set('lang', lang);
    return page.goto(url.href);
  };
  const leave = async () => {
    await tap(page, '#pause');
    await tap(page, '#pauseMenu');
    assert.equal((await state(page)).screen, 'menu');
  };
  const end = () => until(page, () => window.ducklingsState().screen === 'end', 'end card');
  const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('ducklings-save')));
  try {
    await goto('?fast=2');
    await until(page, () => window.ducklingsState?.().screen === 'menu', 'menu ready');
    if (localizationOnly) {
      await localizedScreens(page, goto, shot);
      assert.deepEqual(errors, [], 'page errors');
      console.log(`ok   ${name} (both languages and layouts)`);
      return true;
    }
    if (process.env.POLISH_ONLY) { // a builder's short run: only the 2026-12-22 steps
      await polish({ page, goto, shot, leave, end, save, name, sent });
      assert.deepEqual(errors, [], 'page errors');
      console.log(`ok   ${name} (polish steps only)`);
      return true;
    }
    if (!process.env.VISUAL_ONLY) await page.evaluate(() => localStorage.setItem('hf-lab-send-localhost', '1'));
    assert.match(await page.textContent('#menu'), /The game lab records play/);
    assert.equal(await page.evaluate(() => window.audioMade), 0);
    await assertTargets(page);
    const firstNode = await page.locator('[data-level="1"]').boundingBox();
    const fourthNode = await page.locator('[data-level="4"]').boundingBox();
    assert.equal(fourthNode.y, firstNode.y, 'the four pond stages form one continuous row');
    await shot('map');
    await page.locator('#chapters button').nth(3).click();
    assert.equal(await page.locator('#nodes button:disabled').count(), 9);
    assert.match(await page.textContent('#play'), /Pond.*1/, 'locked chapter names the actual destination');
    await assertTargets(page);
    await shot('river-map');
    await page.locator('#chapters button').first().click();
    assert.match(await page.textContent('#play'), /Play 1/);
    await page.click('#play');
    let st = await state(page);
    assert.equal(st.stage, 1);
    assert.ok(st.waiting && st.line === 1);
    assert.equal(await page.evaluate(() => window.audioMade), 1);
    await shot('first-swim');
    assert.ok(await page.locator('#c').evaluate(canvas => {
      // This patch is open water away from the hearts, the nest and the flock.
      const g = canvas.getContext('2d');
      const pixel = g.getImageData(Math.floor(canvas.width * .22), Math.floor(canvas.height * .01), 1, 1).data;
      return pixel[1] - pixel[0] > 35;
    }), 'water at the top keeps its colour outside HUD badges');
    assert.ok(await page.locator('#c').evaluate(canvas => {
      const pixel = canvas.getContext('2d').getImageData(Math.floor(canvas.width * .58), Math.floor(canvas.height * .35), 1, 1).data;
      return pixel[1] >= pixel[0]; // water is green-blue; the ghost finger passing here is white; a hit flash is red
    }), 'the opening pond is rendered without a hit flash');
    assert.match(await page.textContent('#guideLabel'), /Tap the nest.*drag to steer/s);
    assert.ok(await page.locator('#c').evaluate(canvas => {
      const { nest } = window.ducklingsState(), scale = canvas.width / innerWidth;
      const g = canvas.getContext('2d');
      return [-13, 13].some(dx => {
        const [r, green, b] = g.getImageData(Math.round((nest.sx + dx) * scale), Math.round(nest.sy * scale), 1, 1).data;
        return r > 245 && green > 230 && b > 170;
      });
    }), 'the first tap ring is drawn on the real nest');
    const y0 = st.mom.y;
    await finger(page, [['pointerdown', st.mom.sx, st.mom.sy - 45]]);
    await until(page, y => window.ducklingsState().mom.y > y + .048, 'thumb steers', 5000, y0);
    st = await state(page);
    assert.ok(st.rollCalls >= 1);
    assert.match(await page.locator('#quack').getAttribute('aria-label'), /ducklings in the ring come to you/);
    assert.equal(await page.locator('#quackDemo .icon').count(), 3);
    await finger(page, [['pointerdown', 40, 300, 8], ['pointerup', 40, 300, 8], ['pointerup', 0, 0]]);
    await until(page, () => window.ducklingsState().quackCool > 0, 'second finger quacks');
    await tap(page, '#pause');
    st = await state(page);
    assert.ok(st.paused && st.screen === 'paused');
    await assertTargets(page);
    assert.match(await page.textContent('#pauseMenu'), /leave/i, 'leaving the swim is explicit');
    await shot('paused');
    await sleep(260);
    assert.equal((await state(page)).t, st.t, 'pause freezes simulation');
    await page.click('#resume');
    await until(page, t => window.ducklingsState().t > t + .15, 'resume continues', 4000, st.t);
    await page.evaluate(() => dispatchEvent(new Event('blur')));
    assert.ok((await state(page)).paused, 'blur pauses');
    await page.keyboard.press('p');
    await drive(page, 13000);
    await end();
    // A resize clears the canvas: the field is drawn again under the result card (2026-12-15 playtest: flat green).
    const size = page.viewportSize(); await page.setViewportSize({ width: size.width, height: size.height - 40 }); await page.waitForTimeout(250);
    const colours = await page.evaluate(() => { const c = document.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set();
      for (let i = 0; i < d.length; i += 400) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); return seen.size; });
    assert.ok(colours > 20, `the field is redrawn after a resize on the result card (${colours} colours)`);
    await page.setViewportSize(size);
    st = await state(page);
    assert.equal(st.over, 'nest');
    assert.equal(st.stars, 3);
    await sleep(550);
    await shot('home');
    await assertTargets(page);
    assert.equal((await save()).opened, 2);
    const nextBox = await page.locator('#next').boundingBox();
    assert.ok(Math.abs(nextBox.x + nextBox.width / 2 - page.viewportSize().width / 2) <= 1, 'Next is centered in the postcard');
    const mapPage = await context.newPage();
    await mapPage.goto(base + '/ducklings/?lang=en');
    assert.equal(await mapPage.locator('#album').getAttribute('aria-label'), '1 duckling home');
    await mapPage.close();

    await page.click('#next');
    assert.equal((await state(page)).stage, 2);
    await until(page, () => document.querySelector('#peep:not([hidden]) svg'), 'the waiting duck shows a sound wave');
    await shot('rescue');
    assert.match(await page.textContent('#guideLabel'), /Tap or drag.*calling duckling.*nest/);
    st = await state(page);
    const duck = st.waitingDucks[0];
    await step('Tap the stage 2 caller', () => page.touchscreen.tap(Math.round(duck.sx), Math.round(duck.sy)));
    await until(page, () => window.ducklingsState().line === 2, 'tap directly on the waiting duckling to rescue it', 6000);
    await until(page, () => window.ducklingsState().t > 3, 'camera has scrolled after rescue');
    st = await state(page);
    assert.ok(Math.abs(st.mom.y - duck.y) < .025, 'camera scroll keeps a single tap aimed at the same pond location');
    if (st.nest.sy < 0) {
      assert.equal(await page.locator('#nestDirection:visible').getAttribute('aria-label'), 'Nest ahead', 'show the route once the nest is above the screen');
    }
    await shot('mid-swim');
    await drive(page, 14000);
    await end();
    st = await state(page);
    assert.equal(st.stars, 3);
    assert.equal(st.arrived, 2);
    const blob = await save();
    assert.equal(blob.opened, 3);
    assert.equal(blob.home, 3);
    assert.deepEqual(blob.stars, { 1: 3, 2: 3 });
    await page.reload();
    assert.deepEqual(await save(), blob);
    assert.match(await page.textContent('#play'), /Play 3/);
    await page.locator('#nodes button[data-level="1"]').click();
    assert.equal((await state(page)).stage, 1, 'map replays an unlocked level');
    await leave();
    if (!process.env.VISUAL_ONLY) {
      await sleep(350);
      const runs = sent.filter(e => e.game === 'ducklings' && e.kind === 'run');
      assert.ok(runs.some(e => e.data.outcome === 'nest' && e.data.summary.stage === 2 &&
        e.data.summary.arrived === 2 && e.data.events.some(item => item.type === 'join')));
      assert.ok(runs.some(e => e.data.outcome === 'left'));
    }

    // A campaign minimum can differ from both the whole flock and the number following.
    for (const [level, flock, goal] of [
      [4, ['1 following', '3 waiting'], 'Bring 3 of 4 home'],
      [6, ['3 following'], 'Bring 2 of 3 home'],
    ]) {
      await goto(`?level=${level}`);
      await tap(page, '#play');
      await shot(`goal-${level}`);
      assert.deepEqual(await page.locator('#flockCount .stat:not(.goal)').evaluateAll(els => els.map(el => el.getAttribute('aria-label'))), flock);
      assert.equal(await page.locator('#flockCount .goal').getAttribute('aria-label'), goal);
      assert.match(await page.locator('#flockCount .goal').innerText(), /^≥[23]$/);
      assert.equal(await page.locator('#flockCount .goal.met').count(), 0, 'following birds are not counted as home');
      await leave();
    }

    await goto('?level=4');
    await step('Start stage 4 for a partial rescue', () => tap(page, '#play'));
    await shot('reed-pockets');
    // Sample the middle of the expected dotted guide, away from the duck and the hand.
    const pathLeadsToDuck = await page.evaluate(() => {
      const st = window.ducklingsState(), duck = st.waitingDucks[0];
      const canvas = document.querySelector('#c'), ctx = canvas.getContext('2d');
      const scale = canvas.width / innerWidth;
      for (let t = .22; t < .45; t += .005) {
        const x = Math.round((st.mom.sx + (duck.sx - st.mom.sx) * t) * scale);
        const y = Math.round((st.mom.sy + (duck.sy - st.mom.sy) * t) * scale);
        const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
        if (r > 245 && g > 235 && b < 230) return true;
      }
      return false;
    });
    assert.ok(pathLeadsToDuck, 'the opening guide leads to the first calling duckling in Reed pockets');
    // As in bots.mjs nestDropOff, go straight to the nest after the second rescue.
    await follow(page, ROUTES[4].slice(0, 3));
    await until(page, () => document.querySelectorAll('#endStars .in').length === 3, 'stage 4 partial rescue star reveal');
    assert.equal((await state(page)).arrived, 3);
    assert.equal(await page.getAttribute('#endStars', 'aria-label'), '1 star');
    assert.equal(await page.textContent('#endStars'), '★☆☆');
    assert.match(await page.innerText('#endLine'), /Missing · Pudding/);
    await page.locator('#endStars span').last().evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    await shot('one-star');
    // The missed duckling is drawn on the card beside its name (lab-hq6e).
    assert.equal(await page.locator('#endLine .missed canvas.faces').getAttribute('data-count'), '1', 'one missed duckling is pictured');
    assert.ok(await page.locator('#endLine .missed canvas.faces').evaluate(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] > 220 && d[i + 1] > 180 && d[i + 2] < 140) n++; return n > 60; }), 'the missed duckling picture has a yellow bird in it');
    {
      // Edge marks (lab-hq6e): none for a bird in view; one for the mother when the picture leaves her; off by the setting and by ?hint=0.
      const marks = async () => (await state(page)).edge;
      const forMom = async () => (await marks()).filter(m => m.who === 'mom');
      await goto('?level=4');
      await step('Edge marks: start stage 4', () => tap(page, '#play'));
      const vp = page.viewportSize();
      assert.deepEqual(await forMom(), [], 'no edge mark for a mother in view');
      await step('Edge mark below for the mother out of view', async () => {
        await page.evaluate(() => window.ducklingsLook(2.5));
        await until(page, () => window.ducklingsState().edge.some(m => m.who === 'mom' && m.dir === 'down'), 'a mark for the mother on the bottom edge', 4000);
        const [m] = await forMom();
        assert.ok(m.x - m.r >= 96 && m.x + m.r <= vp.width && m.y + m.r <= vp.height && m.y > vp.height - 90, `the mark sits on the bottom edge, clear of Quack (${JSON.stringify(m)})`);
        // The duckling the peep cue points at has no mark while that cue shows; wait for one.
        await until(page, () => window.ducklingsState().edge.some(d => d.who === 'duck' && d.dir === 'down'), 'a smaller mark for a waiting duckling below', 8000);
        const ducks = (await marks()).filter(d => d.who === 'duck');
        assert.ok(ducks.length >= 1 && ducks.every(d => d.r < m.r), 'waiting ducklings out of view get smaller marks');
        // Her brown feathers are drawn inside the mark.
        assert.ok(await page.locator('#c').evaluate((canvas, m) => {
          const k = canvas.width / innerWidth, p = canvas.getContext('2d').getImageData(Math.round((m.x - 8) * k), Math.round((m.y - 10) * k), Math.round(16 * k), Math.round(20 * k)).data;
          for (let i = 0; i < p.length; i += 4) if (p[i] > p[i + 1] + 20 && p[i + 1] > p[i + 2] + 15 && p[i] < 190) return true;
          return false;
        }, m), 'the mother is drawn in her mark');
        await shot('edge-mother-below');
      });
      await step('Edge mark above for the mother out of view', async () => {
        await page.evaluate(() => window.ducklingsLook(-2.5));
        await until(page, () => window.ducklingsState().edge.some(m => m.who === 'mom' && m.dir === 'up'), 'a mark for the mother on the top edge', 4000);
        const [m] = await forMom();
        assert.ok(m.y - m.r >= 86 && m.y < 160, `the mark sits under the counts (${JSON.stringify(m)})`);
        await shot('edge-mother-above');
        await page.evaluate(() => window.ducklingsLook(0));
        await until(page, () => !window.ducklingsState().edge.some(m => m.who === 'mom'), 'the mark goes when she is back in view', 4000);
      });
      await step('Edge mark for a duckling she swam past', async () => {
        // Swim up past the first waiting duckling without fetching it, then move the picture so both are below the screen.
        const first = (await state(page)).waitingDucks.reduce((a, b) => a.y < b.y ? a : b);
        await page.keyboard.down('ArrowUp');
        await until(page, ([id, y]) => { const st = window.ducklingsState(); return st.mom.y > y + .3 || !st.waitingDucks.some(d => d.id === id); }, 'she swims past the first duckling', 10000, [first.id, first.y]);
        await page.keyboard.up('ArrowUp');
        let st = await state(page);
        assert.ok(st.waitingDucks.some(d => d.id === first.id) && st.mom.y > first.y + .3, `the first duckling is still waiting behind her (${JSON.stringify(st.mom)})`);
        await page.evaluate(() => window.ducklingsLook(2.5));
        await until(page, id => window.ducklingsState().edge.some(m => m.who === 'duck' && m.id === id && m.dir === 'down'), 'a mark on the bottom edge for the duckling behind her', 8000, first.id);
        st = await state(page);
        for (const m of st.edge.filter(m => m.who === 'duck')) { const d = st.waitingDucks.find(d => d.id === m.id); assert.ok(d && (d.sy < 0 || d.sy > vp.height), `every duckling mark is for a waiting duckling out of view (${JSON.stringify(m)})`); }
        await until(page, () => { const el = document.querySelector('#guideLabel'); return !el.hidden && /mother is out of view/.test(el.textContent); }, 'the mother out of view is said for a screen reader', 4000);
        await shot('edge-duckling');
        await page.evaluate(() => window.ducklingsLook(0));
      });
      await step('Edge marks that would overlap move apart', async () => {
        // Line her up under a duckling ahead, then move the picture: both marks want the same place on the bottom edge.
        let st = await state(page);
        const ahead = st.waitingDucks.filter(d => d.y > st.mom.y + .25 && d.y < st.mom.y + .9).reduce((a, b) => !a || b.y < a.y ? b : a, null);
        assert.ok(ahead, `a duckling waits ahead of her within reach (${JSON.stringify(st.waitingDucks)})`);
        const key = ahead.sx > st.mom.sx ? 'ArrowRight' : 'ArrowLeft';
        await page.keyboard.down(key);
        await until(page, sx => Math.abs(window.ducklingsState().mom.sx - sx) < 8, 'she lines up under the duckling', 10000, ahead.sx);
        await page.keyboard.up(key);
        await page.evaluate(() => window.ducklingsLook(2.5));
        await until(page, id => { const e = window.ducklingsState().edge; return e.some(m => m.who === 'mom' && m.dir === 'down') && e.some(m => m.who === 'duck' && m.id === id && m.dir === 'down'); }, 'her mark and the duckling mark on the bottom edge together', 8000, ahead.id);
        st = await state(page);
        const mom = st.edge.find(m => m.who === 'mom'), duck = st.edge.find(m => m.id === ahead.id), d = st.waitingDucks.find(d => d.id === ahead.id);
        assert.ok(Math.abs(st.mom.sx - d.sx) < mom.r + duck.r, `the two birds are closer side to side than two marks are wide (${st.mom.sx}, ${d.sx})`);
        const row = st.edge.filter(m => m.dir === 'down');
        for (const a of row) for (const b of row) if (a !== b) assert.ok(Math.abs(a.x - b.x) >= a.r + b.r, `marks do not overlap (${JSON.stringify(row)})`);
        assert.ok(row.every(m => m.x - m.r >= 96 && m.x + m.r <= vp.width), `moved marks stay clear of Quack and on the screen (${JSON.stringify(row)})`);
        await page.evaluate(() => window.ducklingsLook(0));
        // A retry puts the picture back even if a check forgot to.
        await page.evaluate(() => window.ducklingsLook(2.5));
        await until(page, () => window.ducklingsState().edge.some(m => m.who === 'mom'), 'the picture has left her before the retry', 4000);
        await tap(page, '#pause');
        await tap(page, '#pauseRetry');
        await until(page, () => { const st = window.ducklingsState(); return st.screen === 'play' && !st.paused && st.t < .5 && !st.edge.some(m => m.who === 'mom'); }, 'a retry starts with the mother in view', 6000);
      });
      for (const [what, query, key] of [['the Arrows setting', '?level=4', 'off'], ['?hint=0', '?level=4&hint=0', null]]) {
        if (key) await page.evaluate(v => localStorage.setItem('ducklings:set:arrows', v), key);
        await goto(query);
        await step(`No edge marks with ${what}`, async () => {
          await tap(page, '#play');
          await page.evaluate(() => window.ducklingsLook(2.5));
          await sleep(300);
          assert.deepEqual(await marks(), [], `no marks with ${what}`);
        });
        await page.evaluate(() => localStorage.removeItem('ducklings:set:arrows'));
      }
      await goto('?level=1');
      await step('A throw while drawing a mark leaves the pond drawing and the result saved', async () => {
        const homeBefore = (await save()).home;
        await tap(page, '#play');
        await page.evaluate(() => { window.ducklingsEdgeThrow(1); window.ducklingsLook(2.5); });
        await until(page, () => window.ducklingsState().edgeBroken === true, 'the injected throw is caught and the marks turn off', 4000);
        await page.evaluate(() => window.ducklingsLook(0));
        assert.deepEqual(await marks(), [], 'no marks after a failed draw');
        // No clip is left on the pond: she is drawn at her place (far from the mark's place), and she is drawn again after she moves.
        const feathers = () => page.locator('#c').evaluate(canvas => {
          const { mom } = window.ducklingsState(), k = canvas.width / innerWidth;
          const p = canvas.getContext('2d').getImageData(Math.round(mom.sx * k) - 10, Math.round(mom.sy * k) - 10, 20, 20).data;
          for (let i = 0; i < p.length; i += 4) if (p[i] > p[i + 1] + 20 && p[i + 1] > p[i + 2] + 15 && p[i] < 190) return true;
          return false;
        });
        await until(page, () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))), 'two more frames');
        assert.ok(await feathers(), 'the mother is drawn after the failed mark');
        let st = await state(page);
        const y0 = st.mom.y;
        await page.touchscreen.tap(Math.round(st.nest.sx), Math.round(st.nest.sy));
        await until(page, y => window.ducklingsState().mom.y > y + .1, 'she swims on after the failed mark', 6000, y0);
        if (!(await state(page)).over) assert.ok(await feathers(), 'the mother is drawn at her new place');
        await end();
        assert.equal((await state(page)).over, 'nest');
        assert.ok((await save()).home > homeBefore, 'the result after a failed mark is saved');
      });
      // The setting is on the card, and each run records it.
      await goto('');
      await page.locator('#settingsOpen').tap();
      assert.equal(await page.locator('#settingsPanel .setting', { hasText: 'Arrows to birds' }).locator('button', { hasText: /^On$/ }).getAttribute('aria-pressed'), 'true', 'Arrows is On by default');
      await assertTargets(page);
      if (!process.env.VISUAL_ONLY) { // recording is off in a visual-only run
        assert.ok(sent.some(body => JSON.stringify(body).includes('"arrows":"on"')), 'a run start records arrows: on');
        assert.ok(sent.some(body => JSON.stringify(body).includes('"arrows":"off"')), 'a run start records arrows: off');
      }
    }
    await goto('?level=5');
    await tap(page, '#play');
    assert.equal((await state(page)).lesson, 'car');
    await shot('road');
    assert.match(await page.textContent('#guideLabel'), /ring.*curb/);
    st = await state(page);
    const curbY = st.mom.sy - .48 * page.viewportSize().width;
    await page.touchscreen.tap(Math.round(st.mom.sx), Math.round(curbY));
    await until(page, () => document.querySelector('#guideLabel').textContent.includes('Wait for the car'), 'car wait cue');
    {
      // The wait ring asks for a place no car reaches, with room to overshoot (2026-12-23 playtest: it stood at the lane, two hearts lost).
      const { waitRing } = await state(page), lane = 1.04 - .063 - .034; // sim.js: the car's reach and her radius
      assert.ok(waitRing < lane - .08, `the wait ring at ${waitRing} is clear of the lane, which starts at ${lane}`);
    }
    await shot('road-wait');
    await until(page, () => document.querySelector('#guideLabel').textContent.includes('far bank'), 'car passed and the whole flock has time to cross');
    await shot('road-crossing');
    st = await state(page);
    const bankY = st.mom.sy - (1.26 - st.mom.y) * page.viewportSize().width;
    await page.touchscreen.tap(Math.round(st.mom.sx), Math.round(bankY));
    await until(page, () => document.querySelector('#guideLabel').textContent.includes('last duckling'), 'tail cue during the crossing');
    await until(page, () => window.ducklingsState().mom.y > 1.25 &&
      document.querySelector('#guideLabel').hidden, 'tail clears the road');
    const crossed = await state(page);
    assert.equal(crossed.line, 2);
    assert.equal(crossed.hearts, 3);
    await leave();
    // At normal speed a frame advances at most 0.1 s. Sample on each frame so a busy host cannot skip the gap.
    await goto('?level=5&fast=1');
    await tap(page, '#play');
    st = await state(page);
    await page.touchscreen.tap(Math.round(st.mom.sx), Math.round(st.mom.sy - .48 * page.viewportSize().width));
    const lateGap = await page.waitForFunction(() => {
      const { t } = window.ducklingsState(), label = document.querySelector('#guideLabel');
      return t > 5.8 && { t, cue: label.hidden ? '' : label.textContent };
    }, null, { polling: 'raf', timeout: 15000 });
    const { t, cue } = await lateGap.jsonValue();
    assert.ok(t < 6.05, `missed the late gap at ${t}s`);
    assert.match(cue, /Wait for the car/, 'late gap does not advertise a crossing');
    await leave();
    await goto('?level=9');
    await tap(page, '#play');
    await shot('catnap');
    await leave();
    await goto('?level=16');
    await tap(page, '#play');
    await shot('folding-leaves');
    await leave();
    await goto('?level=20&fast=2&seed=20');
    await tap(page, '#play');
    await shot('dash');
    st = await state(page);
    const pondWidth = Math.min(page.viewportSize().width, page.viewportSize().height * .62);
    await finger(page, [['pointerdown', st.mom.sx, st.mom.sy - (.65 - st.mom.y) * pondWidth]]);
    await end();
    assert.equal((await state(page)).stars, 3, 'one stationary hold clears the moving current');
    assert.equal((await save()).opened, 3, 'preview did not unlock the map');

    // Middle and late game audit. A clock loss names the input that beats the clock.
    await goto('?level=20&fast=5');
    await tap(page, '#play');
    st = await state(page);
    await page.touchscreen.tap(Math.round(st.mom.sx), Math.round(st.mom.sy - 60));
    await end();
    assert.equal((await state(page)).why, 'dusk');
    assert.match(await page.locator('#starTip .hold').getAttribute('aria-label'), /finger down ahead/, 'a clock loss shows the held-finger tip');
    assert.equal(await page.locator('#endLine .missed canvas.faces').getAttribute('data-count'), String((await state(page)).total - (await state(page)).arrived), 'a lost stage pictures each duckling that did not get home');
    await shot('clock-tip');
    // Retry from the pause menu restarts the same swim.
    // The purple weed shows what it does on its own stage (testers never learned it, 2026-12-15).
    await goto('?level=12');
    await tap(page, '#play');
    await until(page, () => window.ducklingsState().intro === 'weed', 'stage 12 shows what the purple weed does', 8000);
    await until(page, () => !document.querySelector('#guideLabel').hidden && /^Purple weed/.test(document.querySelector('#guideLabel').textContent), 'and says it for a screen reader');
    await shot('weed-intro');
    await leave();
    await goto('?level=10');
    await tap(page, '#play');
    st = await state(page);
    await finger(page, [['pointerdown', st.mom.sx, st.mom.sy - 60]]);
    await until(page, () => window.ducklingsState().t > 1, 'swim before retry');
    await finger(page, [['pointerup', 0, 0]]);
    await tap(page, '#pause');
    await assertTargets(page);
    await shot('pause-retry');
    await tap(page, '#pauseRetry');
    st = await state(page);
    assert.ok(st.screen === 'play' && !st.paused && st.stage === 10 && st.t < .5 && st.waiting, 'pause retry restarts the same swim');
    await leave();
    // The last stage of a chapter names the next chapter. The Marsh opens with stars (36 of the 72 on stages 1-24).
    const kept = await save();
    const allStars = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i + 1, 3]));
    await page.evaluate(old => localStorage.setItem('ducklings-save', JSON.stringify({ ...old, opened: 24 })), { ...kept, stars: allStars });
    await goto('?level=4');
    await tap(page, '#play');
    await follow(page, ROUTES[4]);
    await end();
    assert.equal((await state(page)).over, 'nest');
    assert.equal(await page.textContent('#next'), 'Next: Road', 'the chapter card names the next chapter');
    // The album and the final card draw each name with the look of the bird of that name that came home.
    st = await state(page);
    assert.ok(st.arrivedLooks.length > 0);
    for (const [i, trait] of st.arrivedLooks) assert.equal(st.albumLooks[i], trait, `the album draws ${i} as the bird that came home`);
    // A chapter's last nest has its own picture and opens the album.
    assert.equal((await state(page)).postcard, 'chapter', 'the chapter card has its own picture');
    assert.ok(await page.locator('#endAlbum').isVisible(), 'the chapter card opens the album');
    await tap(page, '#endAlbum');
    assert.equal((await state(page)).screen, 'albumCard', 'the album opens after a chapter');
    assert.match(await page.locator('#albumArt').getAttribute('aria-label'), /Ducklings you brought home: \d+ of 16 met/);
    await shot('album-after-chapter');
    await tap(page, '#albumBack');
    assert.equal((await state(page)).screen, 'end', 'the album returns to the chapter card');
    await goto('?level=24');
    await tap(page, '#play');
    await follow(page, ROUTES[24], 90000);
    await end();
    assert.equal((await state(page)).over, 'nest', 'stage 24 is won by its route');
    assert.equal((await state(page)).postcard, 'chapter', 'the River ends on a chapter card');
    assert.equal(await page.textContent('#next'), 'Next: Marsh', 'with the stars, the River card opens the Marsh');
    assert.equal((await state(page)).opened, 25);
    await assertTargets(page);
    await shot('river-complete');
    await tap(page, '#next');
    st = await state(page);
    assert.ok(st.stage === 25 && st.lesson === 'log', 'the Marsh starts with the drifting logs');
    await finger(page, [['pointerdown', st.mom.sx, st.mom.sy - 120]]);
    await until(page, () => window.ducklingsState().intro === 'log', 'the lesson stage shows its new thing as it comes into view', 8000);
    await shot('marsh-intro');
    await finger(page, [['pointerup', 0, 0]]);
    await leave();
    // Short of stars, the Marsh stays shut, says how many it needs, and the River card offers the endless pond instead.
    await page.evaluate(old => localStorage.setItem('ducklings-save', JSON.stringify({ ...old, opened: 24, stars: { 1: 3 } })), kept);
    await goto('?level=24');
    await tap(page, '#play');
    await follow(page, ROUTES[24], 90000);
    await end();
    assert.equal(await page.locator('#next').isVisible(), false, 'no way on without the stars');
    assert.match(await page.locator('#starTip .gate').getAttribute('aria-label'), /Marsh opens with 36 stars; you have \d+/);
    // The way out (2026-12-22): the card and the shut chapter's map offer the earliest stage that holds the fewest stars.
    await until(page, () => getComputedStyle(document.querySelector('#earn')).display !== 'none', 'the shut chapter offers a stage to earn stars on');
    assert.equal(await page.textContent('#earn'), 'Earn stars · stage 2', 'stage 1 holds three stars, stage 2 none');
    assert.equal(await page.locator('#endlessNext').isVisible(), false, 'one way on, not two');
    await assertTargets(page);
    await shot('marsh-gate-card');
    await step('The gate card\'s button starts that stage', async () => { await tap(page, '#earn'); assert.equal((await state(page)).stage, 2); await leave(); });
    assert.equal(await page.textContent('#play'), 'Earn stars · stage 2', 'the menu\'s main button is the way on, not a replay of stage 24');
    await page.locator('#chapters button').nth(4).click();
    assert.equal(await page.locator('#gate').isVisible(), true, 'the shut chapter shows the stars it needs');
    assert.equal(await page.locator('#nodes button:disabled').count(), 8);
    assert.equal(await page.textContent('#play'), 'Earn stars · stage 2', 'the shut chapter\'s main button earns stars');
    await page.locator('#chapters button').nth(3).click();
    assert.match(await page.textContent('#play'), /Play 24/, 'a chapter the player picks is played as before');
    await page.locator('#chapters button').nth(4).click();
    await shot('marsh-gate-map');
    await step('The shut chapter\'s button starts that stage', async () => { await tap(page, '#play'); assert.equal((await state(page)).stage, 2); await leave(); });
    await page.evaluate(old => localStorage.setItem('ducklings-save', JSON.stringify(old)), kept);

    // Today's pond: an endless pond laid from the date, with its own best.
    await page.evaluate(old => localStorage.setItem('ducklings-save', JSON.stringify({ ...old, opened: 8 })), kept);
    await goto('?fast=8');
    await tap(page, '#daily');
    st = await state(page);
    assert.equal(st.mode, 'daily');
    await finger(page, [['pointerdown', st.mom.sx, st.mom.sy - 90]]);
    await end();
    assert.equal((await save()).daily?.day, new Date().toISOString().slice(0, 10), 'today\'s best is kept under today\'s date');
    assert.equal((await save()).endless, kept.endless ?? 0, 'today\'s pond leaves the endless best alone');
    await tap(page, '#again');
    assert.equal((await state(page)).mode, 'daily', 'again plays today\'s pond again');
    await leave();
    // Today's pond is the date's pond even with ?seed= in the address, so every daily best is on the same pond.
    await goto('?fast=8&seed=1');
    await tap(page, '#daily');
    assert.equal((await state(page)).seed, await page.evaluate(() => { let h = 2166136261; for (const c of new Date().toISOString().slice(0, 10)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }), 'daily ignores ?seed=');
    await leave();
    await page.evaluate(old => localStorage.setItem('ducklings-save', JSON.stringify(old)), kept);
    // Another tab's newer progress survives this tab's Sound switch and its next finish (stale tab, 2026-12-02).
    await goto('?keys=1&hint=0');
    await until(page, () => window.ducklingsState?.().screen === 'menu', 'menu ready');
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('ducklings-save')); localStorage.setItem('ducklings-save', JSON.stringify({ ...d, opened: 3, home: 99, stars: { ...d.stars, 2: 3 } })); });
    await page.click('#sound');
    let after = await save();
    assert.ok(after.opened >= 3 && after.home === 99 && after.stars[2] === 3, `the Sound switch keeps another tab's progress (${JSON.stringify(after)})`);
    await page.click('#sound');
    // A held pause key toggles once; its repeats do nothing.
    await step('Start stage 2 with keyboard help', () => page.locator('#nodes button[data-level="2"]').tap());
    await until(page, () => /arrow keys.*calling duckling.*nest/.test(document.querySelector('#guideLabel').textContent), 'stage 2 keyboard instructions before steering');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('p');
    assert.ok((await state(page)).paused, 'p pauses');
    await page.evaluate(() => { for (let i = 0; i < 5; i++) dispatchEvent(new KeyboardEvent('keydown', { key: 'p', repeat: true, bubbles: true })); });
    assert.ok((await state(page)).paused, 'a held p does not resume');
    await page.keyboard.press('p');
    // Arrow keys take her out of the nest again (stage 2: in by Up, out by Down).
    await page.keyboard.down('ArrowUp');
    await until(page, () => window.ducklingsState().t >= 2, 'two seconds of swimming up');
    assert.ok(await page.locator('#c').evaluate(canvas => {
      const { mom } = window.ducklingsState(), scale = canvas.width / innerWidth;
      if (mom.sy < 30 || mom.sy > innerHeight - 30) return false;
      // Look for her brown feathers beside the dotted route, not just an in-bounds coordinate.
      const patch = canvas.getContext('2d').getImageData(Math.round(mom.sx * scale) - 10, Math.round(mom.sy * scale) - 10, 20, 20);
      return patch.data.some((r, i, p) => i % 4 === 0 && r > p[i + 1] + 20 && p[i + 1] > p[i + 2] + 15 && r < 190);
    }), 'the mother is visible after holding Up for two seconds');
    await until(page, () => window.ducklingsState().home || window.ducklingsState().over, 'up reaches the stage 2 nest', 20000);
    await page.keyboard.up('ArrowUp');
    if (!(await state(page)).over) {
      await sleep(600);
      const inNest = (await state(page)).mom.y;
      await page.keyboard.down('ArrowDown');
      await until(page, y => window.ducklingsState().mom.y < y - .1 || window.ducklingsState().over, 'down leaves the nest', 8000, inNest);
      await page.keyboard.up('ArrowDown');
    }
    // 'She stops': a quick drag is a hold, so lifting it stops her; a quick tap still keeps its spot.
    await page.evaluate(() => localStorage.setItem('ducklings:set:steer', 'hold'));
    await goto('?fast=1&level=3');
    await until(page, () => window.ducklingsState?.().screen === 'menu', 'menu ready');
    await page.locator('#play').tap();
    st = await state(page);
    await finger(page, [['pointerdown', st.mom.sx, st.mom.sy - 40], ['pointermove', st.mom.sx + 150, st.mom.sy - 60], ['pointerup', st.mom.sx + 150, st.mom.sy - 60]]);
    assert.equal((await state(page)).aiming, false, 'a quick drag lifted in She stops mode stops her');
    await finger(page, [['pointerdown', st.mom.sx, st.mom.sy - 60], ['pointerup', st.mom.sx, st.mom.sy - 60]]);
    assert.equal((await state(page)).aiming, true, 'a quick tap keeps its spot');
    await page.evaluate(() => localStorage.removeItem('ducklings:set:steer'));
    await leave();
    await page.evaluate(old => localStorage.setItem('ducklings-save', JSON.stringify(old)), kept);
    // A styled recording notice (?notice=b, quiet) has no link of the default kind; the menu still starts.
    for (const v of ['b', 'quiet']) { await goto(`?notice=${v}`); await until(page, () => window.ducklingsState?.().screen === 'menu', `menu with notice ${v}`); }
    assert.deepEqual(errors, [], 'page errors with styled notices');
    // The small games' home: no way back without ?from=small (a link on to the other games instead); with it, on the menu and end cards, and a win is told to it.
    await goto('');
    assert.equal(await page.locator('.kit-home-small').count(), 0, 'no link to the small games without ?from=small');
    assert.equal(await page.locator('#menu .kit-home-hub').count(), 1, 'opened directly: the menu links on to the other games');
    await goto('?from=small');
    assert.equal(await page.locator('#menu .kit-home').textContent(), '‹ Pocket');
    assert.equal(await page.locator('#end .kit-home').count(), 1);
    await page.locator('#nodes button[data-level="1"]').tap();
    st = await state(page);
    await page.touchscreen.tap(Math.round(st.nest.sx), Math.round(st.nest.sy));
    await end();
    const hub = await page.evaluate(() => JSON.parse(localStorage.getItem('hub:results') || '{}').ducklings);
    assert.ok(hub && hub.wins >= 1 && hub.last === 'won', `a won stage is told to the home as 'won' (${JSON.stringify(hub)})`);
    await shot('home-link-end');
    await page.evaluate(() => sessionStorage.clear());
    // A save from before the Marsh that finished stage 24 opens stage 25; nothing else in it changes.
    await page.evaluate(() => localStorage.setItem('ducklings-save', JSON.stringify({ v: 1, sound: true, opened: 24, stars: { 24: 2 }, best: {}, endless: 0, home: 3, album: {}, taught: true })));
    await goto('');
    assert.equal((await state(page)).opened, 25, 'a finished old trail opens the Marsh');
    assert.equal((await save()).stars[24], 2);
    await page.evaluate(old => localStorage.setItem('ducklings-save', JSON.stringify(old)), kept);

    if (!process.env.VISUAL_ONLY) {
      const legacy = { v: 1, sound: false, opened: 8, stars: {1: 2, 7: 3}, best: {1: 140}, endless: 8210, home: 56, album: {Pip: 1}, taught: true };
      await page.evaluate(old => localStorage.setItem('ducklings-save', JSON.stringify(old)), legacy);
      await goto('?hint=hand');
      assert.deepEqual(await save(), legacy);
      assert.equal((await state(page)).opened, 8);
      assert.match(await page.textContent('#endless'), /8,210/);
      assert.match(await page.textContent('#sound'), /off/);
      await tap(page, '#albumOpen');
      assert.equal((await state(page)).screen, 'albumCard', 'the album opens from the menu');
      assert.match(await page.locator('#albumArt').getAttribute('aria-label'), /1 of 16 met/);
      await tap(page, '#albumBack');
      assert.equal((await state(page)).screen, 'menu');
      await page.click('#sound');
      await tap(page, '#play');
      await until(page, () => document.querySelector('.kit-hint.on')?.dataset.kind === 'hold-and-move', 'shared hint');
      st = await state(page);
      await finger(page, [['pointerdown', st.mom.sx, st.mom.sy - 20]]);
      assert.equal(await page.locator('.kit-hint').count(), 0);
      await finger(page, [['pointerup', 0, 0]]);
      await leave();
      await goto('?fast=4');
      await tap(page, '#endless');
      st = await state(page);
      assert.equal(st.mode, 'endless');
      await finger(page, [['pointerdown', st.mom.sx, st.mom.sy - 90]]);
      await until(page, () => window.ducklingsState().t > 1, 'endless advances from touch');
      assert.match(await page.locator('#sunRule:visible').getAttribute('aria-label'), /Cross sun pads for light/);
      // Nothing playable sits under the counts, hearts or pause: the pond is framed below them.
      const covers = await page.evaluate(() => ['flockHud', 'heartState', 'pause'].map(id => document.getElementById(id).getBoundingClientRect().bottom));
      st = await state(page);
      assert.ok(st.playTop > 0 && covers.every(b => b <= st.playTop), `endless HUD sits in the bank band (${covers} <= ${st.playTop})`);
      assert.ok(st.mom.sy > st.playTop + 60, 'the mother swims below the band');
      // The band is drawn bank, not water: sample the canvas just above its edge, clear of the HUD, hearts and pause.
      assert.ok(await page.locator('#c').evaluate((canvas, top) => {
        const g = canvas.getContext('2d'), k = canvas.height / innerHeight, y = Math.floor((top - 9) * k);
        return [.25, .5, .75].every(x => { const p = g.getImageData(Math.floor(canvas.width * x), y, 1, 1).data; return p[1] - p[2] > 35; });
      }, st.playTop || 64), 'the strip under the endless HUD is bank, not pond');
      // The first endless row is always a log: its first look is shown once, while play goes on, and remembered.
      await until(page, () => window.ducklingsState().intro === 'log', 'the log is introduced as it comes into view', 8000);
      const introAt = (await state(page)).t;
      await until(page, t => window.ducklingsState().t > t + .5, 'play goes on during the introduction', 4000, introAt);
      assert.equal((await save()).met?.log, 1, 'the introduced kind is saved');
      await shot('endless-intro');
      await finger(page, [['pointerup', 0, 0]]);
      const lowLightHeight = await page.waitForFunction(() => {
        if (!document.querySelector('#flockHud').classList.contains('low')) return false;
        const meter = document.querySelector('#lightMeter').getBoundingClientRect();
        const cue = document.querySelector('#sunRule').getBoundingClientRect();
        return cue.top >= meter.bottom && meter.width > 0;
      }, null, { timeout: 30000 });
      assert.ok(await lowLightHeight.jsonValue(), 'low-light HUD clears the sunlight meter');
      await shot('low-light');
      await end();
      assert.match(await page.locator('#endLine [role=img]').first().getAttribute('aria-label'), /Sun pads crossed: 0/);
      await goto('?fast=4');
      await tap(page, '#endless');
      st = await state(page);
      await finger(page, [['pointerdown', st.mom.sx, st.mom.sy - 90]]);
      await until(page, () => window.ducklingsState().t > 4, 'second endless run advances');
      assert.ok(!(await state(page)).introRun.includes('log'), 'a kind already seen is not introduced again');
      // Crossing a sun pad shows the gain as a picture on the pond; the HUD chip stays as screen-reader text.
      for (let i = 0; i < 80 && !(st = await state(page)).padGain && !st.over; i++) {
        await finger(page, [['pointermove', st.mom.sx, st.mom.sy - 90]]);
        await page.waitForTimeout(250);
      }
      assert.ok(st.padGain, `a sun pad shows its gain on the pond (t ${st.t}, ${st.why})`);
      const chip = await page.locator('#padReward').boundingBox();
      assert.ok(!chip || chip.width <= 1, `the pad gain is not a HUD chip (${JSON.stringify(chip)})`);
      await finger(page, [['pointerup', 0, 0]]);
      await leave();
      await goto('?level=20&fast=5');
      await tap(page, '#play');
      st = await state(page);
      await finger(page, [['pointerdown', st.mom.sx, st.mom.sy + 70], ['pointerup', 0, 0]]);
      await end();
      assert.equal((await state(page)).over, 'lost-all');
      await shot('loss');
    }

    await polish({ page, goto, shot, leave, end, save, name, sent });
    if (name === 'webkit-iphone13' || name === 'chromium-360x640') {
      await localizedScreens(page, goto, shot);
    }
    assert.deepEqual(errors, [], 'page errors');
    console.log(`ok   ${name}`);
    return true;
  } catch (e) {
    console.log(`FAIL ${name}: ${e.stack}`);
    if (errors.length) console.log(errors.join('\n'));
    await page.screenshot({ path: join(SHOTS, name + '-fail.png'), scale: 'css', timeout: 5000 }).catch(() => {});
    return false;
  } finally { await browser.close(); }
}

const only = process.argv[2];
const runs = [
  ['webkit-iphone13', webkit, devices['iPhone 13']],
  ['chromium-pixel7', chromium, devices['Pixel 7']],
  ...[
    ['chromium-390x664', 390, 664],
    ['chromium-360x640', 360, 640],
  ].map(([name, width, height]) => [name, chromium, {
    ...devices['Pixel 7'], viewport: { width, height }, screen: { width, height },
  }]),
  ['webkit-390x844', webkit, { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, true],
];
let ok = true;
for (const [name, engine, device, localizationOnly] of runs) {
  if (!only || name.includes(only)) ok = (await run(name, engine, device, localizationOnly)) && ok;
}
server.close();
console.log(ok ? `all passed; screenshots in ${SHOTS}` : 'FAILED');
process.exitCode = ok ? 0 : 1;
