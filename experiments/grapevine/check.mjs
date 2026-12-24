// Phone smoke test for Grapevine: node experiments/grapevine/check.mjs [webkit|chromium]
// Serves experiments/ and the notes button on a free port, answers the lab endpoint locally,
// and plays real levels with touch pointer events on WebKit (iPhone 13) and Chromium (Pixel 7).
// Screenshots go to $SHOTS (default: a folder in the system temp directory, not the repo).
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { sharedDate } from '../kit/daily.js';
import { solve, walk, step, startState, refuse, lane, ONEWAY, DAILY_TIERS } from './sim.js';
import { LEVELS } from './levels.js';
import { tabTo, keyShown, cardSays } from '../kit/check/keys.mjs';
import { assertTomorrow } from '../kit/check/tomorrow.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS || join(tmpdir(), 'grapevine-shots');
const WORD_SHOTS = process.env.WORD_SHOTS || join(SHOTS, 'words-grapevine');
await Promise.all([mkdir(SHOTS, { recursive: true }), mkdir(WORD_SHOTS, { recursive: true })]);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/notes/button.js') {
    const script = await readFile(join(root, '../workers/feedback/public/notes/button.js'));
    res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(script);
  }
  let file = join(root, normalize(decodeURIComponent(url.pathname)));
  if (url.pathname.endsWith('/')) file = join(file, 'index.html');
  try {
    if (!file.startsWith(root)) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;

const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const { webkit, chromium, devices } = require(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'playwright') : 'playwright');
const PHONES = { webkit: [webkit, devices['iPhone 13']], chromium: [chromium, devices['Pixel 7']] };
const sleep = ms => new Promise(done => setTimeout(done, ms));
async function until(page, fn, what, ms = 8000, arg = null) { try { await page.waitForFunction(fn, arg, { timeout: ms }); } catch { throw new Error(`timed out waiting for: ${what}`); } }
const finger = (page, sel, steps) => page.evaluate(([sel, steps]) => {
  const el = document.querySelector(sel);
  for (const [type, x, y] of steps) el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, pressure: type === 'pointerup' ? 0 : 0.5, bubbles: true, cancelable: true }));
}, [sel, steps]);
const state = page => page.evaluate(() => window.grapevineState());
// The game's own day (kit/daily.js: the phone's date before SHARED_DAY_FROM, the UTC date from it on).
const day = k => { const d = sharedDate(); d.setDate(d.getDate() - k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// A drag through villagers in order: down on the first, moves in small steps, up on the last (unless hold).
function dragSteps(nodes, route, hold = false) {
  const steps = [['pointerdown', nodes[route[0]].x, nodes[route[0]].y]];
  for (let i = 1; i < route.length; i++) {
    const a = nodes[route[i - 1]], b = nodes[route[i]];
    for (let k = 1; k <= 8; k++) steps.push(['pointermove', a.x + (b.x - a.x) * k / 8, a.y + (b.y - a.y) * k / 8]);
  }
  const end = nodes[route[route.length - 1]];
  if (!hold) steps.push(['pointerup', end.x, end.y]);
  return steps;
}
const tap = (page, p) => finger(page, '#c', [['pointerdown', p.x, p.y], ['pointerup', p.x, p.y]]);
const levelNow = async page => page.evaluate(() => JSON.parse(JSON.stringify(window.grapevineLevel())));
let colourReport = null;
const shot = (page, phone, name) => page.screenshot({ path: join(SHOTS, `${phone}-${name}.png`) });

// The shared first-time hint (kit/hint.js), forced on with ?hint=hand: a finger dragging through dots shows after 3 s of
// idle play; a real touch removes it and reaches the game.
async function firstHint(page) {
  const on = () => page.evaluate(() => !!document.querySelector('.kit-hint.on'));
  await page.goto(`${base}/grapevine/?level=4&hint=hand`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play'); await sleep(1000);
  assert.equal(await on(), false, 'hint: not before 3 s of idle play');
  await until(page, () => !!document.querySelector('.kit-hint.on'), 'hint: shown after idle play', 8000);
  assert.equal(await page.evaluate(() => document.querySelector('.kit-hint').dataset.kind), 'path', 'hint: a path');
  assert.equal((await state(page)).touched, false);
  const vp = page.viewportSize(); await tap(page, { x: vp.width / 2, y: vp.height / 2 });
  assert.equal(await page.evaluate(() => document.querySelector('.kit-hint')), null, 'hint: a real touch removes it');
  assert.ok((await state(page)).touched, 'hint: the touch reached the game');
  await page.evaluate(() => { const el = document.querySelector('#pause'); el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', bubbles: true, cancelable: true })); el.click(); });
  await page.click('#toMenu'); await until(page, () => window.grapevineState().screen === 'menu', 'back on the menu');
}

// The kit's first-time hint must not cover a villager (head, hat or badge) on a crowded board. Reads the real rects of
// the copy's dots and hand from the page.
async function hintClear(page, url, name, phone) {
  await page.goto(`${base}/grapevine/${url}`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play');
  await until(page, () => !!document.querySelector('.kit-hint.on'), `hint shown on ${name}`, 9000);
  await sleep(1700); // the finger is mid-drag
  const hit = await page.evaluate(() => {
    const st = window.grapevineState(), R = st.R, parts = [...document.querySelectorAll('.kit-hint svg circle, .kit-hint .hand, .kit-hint.still .label')];
    const rects = parts.map(el => el.getBoundingClientRect()).filter(r => r.width && r.height);
    const out = [];
    for (const n of st.nodes) {
      const box = { left: n.x - R * 1.15, right: n.x + R * 1.15, top: n.y - R * 1.25, bottom: n.y + R * 1.85 };
      for (const r of rects) if (r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top) out.push(`${n.kind} at ${n.x},${n.y}`);
    }
    return { out, parts: rects.length, clear: st.hintClear };
  });
  await shot(page, phone, `hint-${name}`);
  assert.ok(hit.parts >= 5, `${name}: the hint's dots and hand are on the page`);
  assert.deepEqual(hit.out, [], `${name}: the hint covers no villager (clearance ${hit.clear})`);
  await tap(page, { x: 5, y: page.viewportSize().height / 2 });
}

// Chapters 2 and 3: an old finished save opens chapter 2; each new kind of path or villager is learnt on its level, by
// touch, with the wrong way refused; loops can be tapped; the end of a chapter has its card; the daily village keeps
// hops and a streak and can be shared.
async function chapters(page, phone) {
  const old = { v: 1, sound: true, best: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 1, 3])), opened: 31, daily: { '2026-11-20': 2 } };
  await page.goto(`${base}/grapevine/?labRunSource=agent`);
  await page.evaluate(o => { localStorage.clear(); localStorage.setItem('grapevine-save', JSON.stringify(o)); }, old);
  await page.reload(); await until(page, () => window.grapevineState, 'state hook');
  let st = await state(page);
  assert.equal(st.opened, 31, 'old save: progress kept'); assert.equal(st.tab, 1, 'old finished save opens on chapter 2');
  assert.match(await page.textContent('#play'), /Play 31/);
  assert.match(await page.textContent('#tabs'), /90\/90/, 'chapter 1 stars on its tab');
  await page.locator('#tabs button').nth(0).tap();
  assert.equal(await page.textContent('#play'), 'Play 1', 'Play follows the selected finished chapter');
  await page.locator('#tabs button').nth(1).tap();
  assert.equal(await page.textContent('#play'), 'Play 31');
  await sleep(300); await shot(page, phone, 'c1-menu-chapter2');

  // 31, one way: the lane from the listener refuses a route that runs against it.
  await page.click('#play'); st = await state(page); assert.equal(st.level, 31); assert.equal(st.chapter, 2);
  let lv = await levelNow(page), best = solve(lv).best;
  await sleep(500); await shot(page, phone, 'c2-level31-oneway');
  const against = lv.edges.find(e => e[2] === 1); // [a, b, 1]: a to b only
  const into = [lv.from, against[1]];
  assert.equal(typeof step(lv, startState(lv), against[1]), 'object', 'level 31: the teller reaches the end of the lane');
  await finger(page, '#c', dragSteps(st.nodes, [...into, against[0]]));
  st = await state(page); assert.deepEqual(st.route, into, 'a drag against a one-way lane stops at it');
  await sleep(150); await shot(page, phone, 'c3-level31-refused');
  await tap(page, st.nodes[lv.from]);
  await finger(page, '#c', dragSteps(st.nodes, best));
  await until(page, () => window.grapevineState().screen === 'done', 'level 31 solved');

  // 36, the bell: a shut gate refuses; after the bell rings it opens.
  await page.click('#next'); st = await state(page); assert.equal(st.level, 32, 'Next goes on to 32');
  await page.goto(`${base}/grapevine/?level=36`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play'); st = await state(page); lv = await levelNow(page); best = solve(lv).best;
  await sleep(500); await shot(page, phone, 'c4-level36-bell');
  const gate = lv.edges.findIndex(e => e[2] === 3), [ga, gb] = lv.edges[gate], gateNear = [ga, gb].find(v => v !== lv.to), bell = lv.nodes.findIndex(n => n.kind === 'bell');
  await finger(page, '#c', dragSteps(st.nodes, [lv.from, gateNear, lv.to]));
  st = await state(page); assert.deepEqual(st.route, [lv.from, gateNear], 'a shut gate stops the drag');
  assert.equal(st.gates[gate], 0, 'the gate is shut');
  await tap(page, st.nodes[lv.from]);
  await finger(page, '#c', dragSteps(st.nodes, best, true));
  st = await state(page); assert.ok(best.includes(bell), 'the best route rings the bell'); assert.equal(st.phase, 1, 'the bell rang');
  await sleep(500); st = await state(page); assert.equal(st.gates[gate], 1, 'the gate swung open');
  await shot(page, phone, 'c5-level36-open');
  await finger(page, '#c', [['pointerup', st.nodes[lv.to].x, st.nodes[lv.to].y]]);
  await until(page, () => window.grapevineState().screen === 'done', 'level 36 solved');

  // 46, the keeper: hands on the news they hold and keeps the new.
  await page.goto(`${base}/grapevine/?level=46`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play'); st = await state(page); lv = await levelNow(page); best = solve(lv).best;
  assert.equal(st.chapter, 3);
  await sleep(500); await shot(page, phone, 'c6-level46-keeper');
  await finger(page, '#c', dragSteps(st.nodes, best.slice(0, -1), true));
  st = await state(page); assert.deepEqual(st.memo[0], lv.start, 'the keeper now holds the teller\'s news');
  await sleep(200); await shot(page, phone, 'c7-level46-midroute');
  await finger(page, '#c', [['pointerup', st.nodes[best[best.length - 2]].x, st.nodes[best[best.length - 2]].y]]);

  // Routes that loop back through a villager can be made by taps alone.
  for (const n of [34, 40, 50]) {
    await page.goto(`${base}/grapevine/?level=${n}`); await until(page, () => window.grapevineState, 'state hook');
    await page.click('#play'); st = await state(page); lv = await levelNow(page); best = solve(lv).best;
    assert.ok(new Set(best).size < best.length, `level ${n}: the best route loops`);
    for (const v of best.slice(1)) await tap(page, st.nodes[v]);
    assert.deepEqual((await state(page)).route, best, `level ${n}: taps drew the looping route`);
    await until(page, () => window.grapevineState().screen === 'done', `level ${n} solved by taps`);
    assert.equal((await state(page)).stars, 3);
  }

  // The end of a chapter: its own card, with the next button on screen.
  await page.goto(`${base}/grapevine/?level=45`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play'); st = await state(page); lv = await levelNow(page); best = solve(lv).best;
  await sleep(400); await shot(page, phone, 'c8-level45-winter');
  await finger(page, '#c', dragSteps(st.nodes, best));
  await until(page, () => window.grapevineState().screen === 'done', 'level 45 solved');
  await sleep(1500);
  assert.equal((await state(page)).payoff, 2); assert.match(await page.textContent('#doneTitle'), /Chapter done/);
  await assertTomorrow(page, false);
  const nb = await page.locator('#next').boundingBox(), vp = page.viewportSize();
  assert.ok(nb.y + nb.height <= vp.height, 'Next chapter is on screen'); assert.match(await page.textContent('#next'), /Next chapter/);
  await shot(page, phone, 'c9-chapter2-done');
  await page.click('#next'); assert.equal((await state(page)).level, 46);
  await page.goto(`${base}/grapevine/?level=60`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play'); await sleep(400); await shot(page, phone, 'c10-level60-autumn');

  // The daily village at the newest tier: hops, streak and share.
  await page.evaluate(key => {
    const save = JSON.parse(localStorage.getItem('grapevine-save'));
    save.dailyTier = { ...save.dailyTier, [key]: 3 };
    localStorage.setItem('grapevine-save', JSON.stringify(save));
  }, day(0));
  await page.goto(`${base}/grapevine/`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#daily'); st = await state(page); lv = await levelNow(page); best = solve(lv).best;
  assert.equal(st.tier, 3); assert.equal(st.chapter, lv.tier !== undefined ? [1, 2, 2, 3][lv.tier] : 3);
  await sleep(300); await shot(page, phone, 'c11-daily-tier3');
  await finger(page, '#c', dragSteps(st.nodes, best));
  await until(page, () => window.grapevineState().screen === 'done', 'daily solved', 15000);
  await sleep(1800);
  st = await state(page);
  assert.equal(st.dailyHops, best.length - 1, 'fewest hops today saved'); assert.equal(st.streak, 1); assert.equal(st.bestStreak, 1);
  assert.match(st.shareText, /^Grapevine, Daily village/); assert.match(st.shareText, /Psst!.*Heard it!/);
  await shot(page, phone, 'c12-daily-done');
  await tickClear(page, 'the daily village');
  const nb2 = await page.locator('#again').boundingBox();
  assert.ok(nb2.y + nb2.height <= vp.height, 'the daily card fits');
  // Share today (kit/daycard.js): the share sheet gets the text alone, with the stars, the day and /grapevine/, and no route or hops.
  assert.ok(await page.isVisible('#shareDay'), 'Share today on the daily result');
  const sb = await page.locator('#shareDay').boundingBox(), vb = await page.locator('#share').boundingBox();
  assert.ok(Math.abs(sb.y - vb.y) < 2, 'Share today sits beside the postcard button');
  await assertTomorrow(page, true);
  await page.evaluate(() => { window.__day = []; Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.__day.push(d); } }); });
  await page.click('#shareDay'); await until(page, () => window.__day.length, 'Share today hands the card to the share sheet');
  const dayCardSent = await page.evaluate(() => window.__day[0]);
  assert.deepEqual(Object.keys(dayCardSent), ['text'], 'text alone, no file and no url');
  assert.match(dayCardSent.text, /^🍇 Grapevine · Daily village · [A-Z][a-z]{2} \d{1,2}\n[⭐☆]{3} [1-3]\/3\nhttps:\/\/play\.adamwhite\.work\/grapevine\/\?src=friend$/u, 'the card opens Grapevine itself: /today/ hides it from a device that never opened it');
  // Preview works even when a native sheet is cancelled or clipboard access is denied.
  await page.click('#share');
  const preview = page.locator('#postcardDialog');
  assert.ok(await preview.isVisible(), 'share: a tap opens the visible postcard');
  const picture = preview.locator('canvas');
  const bounds = await picture.boundingBox();
  assert.ok(bounds?.width >= 250 && bounds.height >= 140, 'share: preview large enough to read');
  const titleSize = await picture.evaluate(c => {
    const ctx = c.getContext('2d');
    return 16 * c.getBoundingClientRect().width * ctx.getTransform().a / c.width;
  });
  assert.ok(titleSize >= 14, `postcard date and village render at least 14 CSS pixels (${titleSize})`);
  await page.evaluate(() => {
    window.__shared = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: d => !!d.files });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async d => {
      window.__shared.push({ text: d.text, files: (d.files || []).map(f => ({ type: f.type, size: f.size })) });
    } });
  });
  await page.click('#sendCard');
  const handed = await page.evaluate(() => window.__shared);
  assert.equal(handed.length, 1); assert.equal(handed[0].files[0]?.type, 'image/png');
  assert.ok(handed[0].files[0].size > 10000); assert.match(handed[0].text, /Heard it!/);
  assert.equal(await page.textContent('#shareStatus'), 'Card shared.');
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {
    throw new DOMException('Cancelled', 'AbortError');
  } }));
  await page.click('#sendCard');
  assert.equal(await page.textContent('#shareStatus'), 'Sharing cancelled.');
  await page.click('#backToResult');
  assert.equal(await preview.isVisible(), false);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__copied = t; } } });
  });
  await page.click('#share');
  assert.equal(await page.textContent('#sendCard'), 'Copy result');
  await page.click('#sendCard');
  assert.equal(await page.textContent('#shareStatus'), 'Result copied.');
  assert.match(await page.evaluate(() => window.__copied), /Psst!.*Heard it!/);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
  await page.click('#sendCard');
  assert.ok(await page.locator('#manualShare').isVisible(), 'clipboard denied: player can select the result');
  assert.equal(await page.inputValue('#manualShare'), (await state(page)).shareText);
  await page.click('#backToResult');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'share', 'back returns focus to result');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('grapevine-save')));
  assert.equal(saved.dailyTier[day(0)], 3, 'the official village keeps its pinned tier');
  assert.ok(saved.opened >= 31, 'progress kept'); assert.equal(saved.daily['2026-11-20'], 2, 'an old daily entry kept');
  assert.equal(saved.best[1], 3, 'old stars kept');

  // A six-villager route on a narrow phone: the strip has room for every villager.
  await page.goto(`${base}/grapevine/?level=33`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play'); st = await state(page); lv = await levelNow(page); best = solve(lv).best;
  await finger(page, '#c', dragSteps(st.nodes, best));
  await until(page, () => window.grapevineState().screen === 'done', 'level 33 solved');
  await sleep(1800); await shot(page, phone, 'c14-level33-strip');
  const fit = await page.evaluate(n => { const c = document.querySelector('#strip'), w = c.getBoundingClientRect().width, h = c.getBoundingClientRect().height; const rows = Math.min(76, w / n) < 54 ? 2 : 1; return { rows, h }; }, best.length);
  assert.ok(fit.h >= fit.rows * 100, `strip tall enough for ${fit.rows} row(s) (${fit.h} px)`);

  // The share card itself, drawn for a long route (two rows) so its layout can be looked at.
  await page.goto(`${base}/grapevine/?level=40`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play'); st = await state(page); lv = await levelNow(page); best = solve(lv).best;
  await finger(page, '#c', dragSteps(st.nodes, best));
  await until(page, () => window.grapevineState().screen === 'done', 'level 40 solved');
  await sleep(2200); await shot(page, phone, 'c13-level40-strip');
  await tickClear(page, 'village 40');

  // The first-time hint on crowded boards (villages 32 and 54: lab-0oa). A miss is kept and reported at the end.
  const hintMisses = [];
  await page.evaluate(() => localStorage.clear());
  for (const [url, name] of [['?level=1&hint=hand', 'level1'], ['?level=2&hint=hand', 'level2'], ['?level=3&hint=hand', 'level3'], ['?level=30&hint=hand', 'level30'], ['?level=52&hint=hand', 'level52'], ['?level=32&hint=hand', 'level32'], ['?level=54&hint=hand', 'level54'], ['?level=20&hint=hand', 'level20'], ['?tier=3&hint=hand', 'daily']]) {
    if (name === 'level1') {
      // Level 1 has its own pointing finger on the painter; the kit's generic drag hint would point at nothing there.
      await page.goto(`${base}/grapevine/${url}`); await until(page, () => window.grapevineState, 'state hook');
      await page.click('#play'); await sleep(5000);
      assert.equal(await page.evaluate(() => !!document.querySelector('.kit-hint.on')), false, 'level 1: no kit hint beside its own finger');
      await shot(page, phone, 'hint-level1');
    } else if (name === 'daily') {
      // The daily button opens once village 25 is cleared (secondColdPlay): a save that has cleared it, no daily yet.
      await page.goto(`${base}/grapevine/${url}`); await until(page, () => window.grapevineState, 'state hook');
      await page.evaluate(() => localStorage.setItem('grapevine-save', JSON.stringify({ v: 1, sound: true, best: Object.fromEntries(Array.from({ length: 25 }, (_, i) => [i + 1, 3])), opened: 26, daily: {} })));
      await page.reload(); await until(page, () => window.grapevineState, 'state hook');
      await page.click('#daily');
      await until(page, () => !!document.querySelector('.kit-hint.on'), 'hint on the daily village', 9000); await sleep(1700);
      const hit = await page.evaluate(() => {
        const st = window.grapevineState(), R = st.R, rects = [...document.querySelectorAll('.kit-hint svg circle, .kit-hint .hand')].map(el => el.getBoundingClientRect());
        return st.nodes.filter(n => rects.some(r => r.left < n.x + R * 1.15 && r.right > n.x - R * 1.15 && r.top < n.y + R * 1.85 && r.bottom > n.y - R * 1.25)).map(n => n.kind);
      });
      await shot(page, phone, 'hint-daily');
      assert.deepEqual(hit, [], 'daily: the hint covers no villager');
    } else await hintClear(page, url, name, phone).catch(e => hintMisses.push(e.message));
  }

  // Last in this context so the fixed clock cannot change the live daily checks.
  // On Dec 20 the old fixture's gap landed on Dec 17, shortened by the UTC switch.
  await page.clock.setFixedTime(new Date('2026-12-20T16:00:00Z'));
  async function menuStreak(daily) {
    await page.evaluate(save => localStorage.setItem('grapevine-save', JSON.stringify(save)), { ...old, daily });
    await page.goto(`${base}/grapevine/`); await until(page, () => window.grapevineState, 'state hook');
    return (await state(page)).streak;
  }
  const pair = { '2026-12-19': 3, '2026-12-18': 1 };
  assert.equal(await menuStreak(pair), 2, 'yesterday and the day before: a streak of 2');
  assert.match(await page.locator('#daily').getAttribute('aria-label'), /2 days/);
  assert.match(await page.textContent('#daily'), /🔥 2/);
  assert.equal(await menuStreak({ '2026-12-19': 3, '2026-12-17': 2 }), 1, 'missing Dec 18 breaks the streak');
  assert.equal(await menuStreak({ ...pair, '2026-12-16': 2 }), 3, 'missing only Dec 17 preserves the streak');
  assert.deepEqual(hintMisses, [], 'the first-time hint covers no villager');
}

// Read the painted indicators themselves. A corrected route can coexist with stale canvas feedback.
async function boardInk(page, region, rgb) {
  return page.evaluate(([region, rgb]) => {
    const canvas = document.querySelector('#c'), ctx = canvas.getContext('2d');
    const scale = canvas.width / canvas.clientWidth, middle = canvas.clientWidth / 2;
    const box = Array.isArray(region) ? region :
      region === 'check' ? [middle - 12, 20, 24, 25] : [0, 80, canvas.clientWidth, 90];
    const data = ctx.getImageData(...box.map(n => Math.round(n * scale))).data;
    for (let i = 0; i < data.length; i += 4) {
      if (rgb.every((c, k) => data[i + k] === c)) return true;
    }
    return false;
  }, [region, rgb]);
}

// Second cold play, item 3: the win tick on the result card sat on the row of hop dots under the top bar (on the
// daily and on long villages). Neither the tick nor the card's story may reach the dots.
async function tickClear(page, what) {
  const m = await page.evaluate(() => {
    const box = el => { const r = document.querySelector(el).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; };
    return { dots: window.grapevineState().hopDots, tick: box('.result-check'), body: box('#done .result-body').top };
  });
  const d = m.dots, top = d.y - d.r, bottom = d.y + d.r, left = d.x0 - d.r, right = d.x1 + d.r, t = m.tick;
  assert.ok(t.bottom <= top || t.top >= bottom || t.right <= left || t.left >= right, `${what}: the win tick clears the hop dots (${JSON.stringify(m)})`);
  assert.ok(m.body >= bottom, `${what}: the result card's story starts below the hop dots (${JSON.stringify(m)})`);
}
// Items left open by the second cold play (NOTES.md, "Open items of the second cold play").
// 1. The daily button stays locked until the village that teaches the last piece a tier-0 daily can hold is cleared.
// 2. A tap that cuts the route back to a villager shows the cut on the board.
async function secondColdPlay(page) {
  const misses = [];
  const expect = (condition, message) => { if (!condition) misses.push(message); };
  const painted = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  let visit = 0; // a new history entry each time, so no route kept in the old one is restored
  const fresh = async save => {
    await page.goto(`${base}/grapevine/?visit=${++visit}`);
    await page.evaluate(s => { localStorage.clear(); if (s) localStorage.setItem('grapevine-save', JSON.stringify(s)); }, save);
    await page.reload(); await until(page, () => window.grapevineState, 'state hook');
  };
  // The first village with each piece of tier 0 (sleepy counts when the spec allows one); the latest of them.
  const spec = DAILY_TIERS[0], pieces = [...spec.kinds.map(([k]) => k), ...(spec.sleepy?.[1] ? ['once'] : [])];
  const unlockAt = Math.max(...pieces.map(k => LEVELS.findIndex(lv => lv.nodes.some(n => (k === 'once' ? n.once : n.kind === k))) + 1));
  expect(unlockAt === 25, `the last piece of a tier-0 daily is taught on village 25 (${unlockAt})`);
  await fresh(null);
  let st = await state(page);
  expect(st.dailyOpen === false && st.dailyAt === unlockAt, `a new save has the daily locked until village ${unlockAt} (${st.dailyOpen}, ${st.dailyAt})`);
  const look = () => page.evaluate(() => { const b = document.querySelector('#daily'); return { locked: b.classList.contains('locked'), opacity: +getComputedStyle(b).opacity, small: b.querySelector('small').textContent, label: b.getAttribute('aria-label') }; });
  let button = await look();
  expect(button.locked && button.opacity < 0.8 && button.small.includes('🔒') && button.small.includes(String(unlockAt)), `the locked daily button is dimmed with a padlock and ${unlockAt} (${JSON.stringify(button)})`);
  expect(/Finish village 25/.test(button.label || ''), `the locked daily button says what opens it (${button.label})`);
  await page.click('#daily', { force: true }); await sleep(60); // aria-disabled: Playwright would wait for it to enable
  st = await state(page);
  const nudged = await page.evaluate(() => document.querySelector('#play').getAnimations().length);
  expect(st.screen === 'menu', `a tap on the locked daily stays on the menu (${st.screen}, ${st.mode})`);
  expect(st.dailyNudges === 1 && nudged > 0, `a tap on the locked daily nudges Play (${st.dailyNudges}, ${nudged} animations)`);
  expect(typeof st.lastTone === 'number' && st.lastTone <= 200, `a tap on the locked daily plays a low tone (${st.lastTone})`);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('grapevine-save') || '{}'));
  expect(!saved.dailyTier || Object.keys(saved.dailyTier).length === 0, `a locked tap pins no daily village (${JSON.stringify(saved.dailyTier)})`);
  const cleared = n => ({ v: 1, sound: true, best: Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 3])), opened: n + 1, daily: {} });
  await fresh(cleared(unlockAt - 1));
  expect((await look()).locked, `village ${unlockAt} still to clear: the daily stays locked`);
  await fresh(cleared(unlockAt));
  expect(!(await look()).locked, `village ${unlockAt} cleared: the daily opens`);
  await page.click('#daily');
  expect((await state(page)).mode === 'daily', 'with village 25 cleared the daily button opens the daily village');
  await fresh({ v: 1, sound: true, best: { 1: 3 }, opened: 2, daily: {}, dailyLate: { '2026-11-20': 2 } });
  expect(!(await look()).locked, 'a save with a daily result keeps the daily open');
  await fresh({ v: 1, sound: true, best: {}, opened: 1, daily: { '2026-11-20': 1 } });
  expect(!(await look()).locked, 'a save with a daily result of its own day keeps the daily open');

  // 2. Village 23: the route goes through the sleepy villager and on; a tap on them cuts it back. The cut-off hops
  // are drawn in pale blue and shrink back into them, with a ring, and the cue is gone a moment later.
  await page.goto(`${base}/grapevine/?level=23`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play'); st = await state(page);
  const lv = await levelNow(page), best = solve(lv).best, k = best.findIndex(v => lv.nodes[v].once);
  const partial = best.slice(0, k + 4).filter(v => v !== lv.to);
  for (const v of partial.slice(1)) await tap(page, st.nodes[v]);
  expect(JSON.stringify((await state(page)).route) === JSON.stringify(partial) && partial.length - 1 > k + 1, `village 23: the route passes the sleepy villager and goes on (${partial})`);
  await tap(page, st.nodes[best[k]]); await painted();
  st = await state(page);
  expect(JSON.stringify(st.route) === JSON.stringify(partial.slice(0, k + 1)), `a tap on the sleepy villager cuts the route back to them (${st.route})`);
  expect(st.cut && st.cut.v === best[k] && st.cut.t > 0.5, `the cut has a cue on that villager (${JSON.stringify(st.cut)})`);
  const blue = [155, 231, 255], at = st.nodes[best[k]], on = st.nodes[partial[k + 1]];
  const mid = { x: at.x + (on.x - at.x) * 0.6, y: at.y + (on.y - at.y) * 0.6 };
  expect(await boardInk(page, [mid.x - 12, mid.y - 12, 24, 24], blue), 'the cut-off hop is drawn in pale blue');
  // the ring, sampled on the side away from the cut-off hop so the hop's own ink does not count
  const len = Math.hypot(on.x - at.x, on.y - at.y), away = { x: at.x - (on.x - at.x) / len * st.R * 1.6, y: at.y - (on.y - at.y) / len * st.R * 1.6 };
  expect(await boardInk(page, [away.x - st.R * 0.45, away.y - st.R * 0.45, st.R * 0.9, st.R * 0.9], blue), 'a ring shows on the villager the route was cut back to');
  await sleep(1200); await painted();
  expect((await state(page)).cut === null && !await boardInk(page, [mid.x - 12, mid.y - 12, 24, 24], blue), 'the cut cue is brief');
  await page.evaluate(() => localStorage.clear()); // the checks after this one start from an empty save
  assert.deepEqual(misses, [], 'second cold play items');
}

// A draft route (valid, not reaching the listener, at most 8 villagers) on one of the levels ns that passes test(lv,
// route, run). Breadth-first, so the shortest such draft. The tests below find their case in the shipped villages
// instead of naming a hop, so they hold whichever villages make-levels.mjs picks.
const withKind = kind => LEVELS.map((lv, i) => i + 1).filter(n => n > 3 && LEVELS[n - 1].nodes.some(v => v.kind === kind)).slice(0, 12);
function draftWhere(ns, test) {
  for (const n of ns) {
    const lv = LEVELS[n - 1], next = v => lv.edges.flatMap(([a, b]) => (a === v ? [b] : b === v ? [a] : [])).filter(u => u !== lv.to);
    const queue = [[lv.from]];
    while (queue.length) {
      const route = queue.shift(), run = walk(lv, route);
      if (!run.valid) continue;
      const found = test(lv, route, run);
      if (found) return { n, route, ...found };
      if (route.length < 8) for (const u of next(route[route.length - 1])) queue.push([...route, u]);
    }
  }
  return null;
}
// On a swap level: villager route[i] is a swap that changes the shape, and the last villager is a swap that does not.
function swapDraft() {
  const moved = (run, k) => run.msgs[k].s !== run.msgs[k - 1].s;
  const found = draftWhere([10, 11, 12], (lv, route, run) => {
    const j = route.length - 1, i = route.findIndex((v, k) => k > 0 && lv.nodes[v].kind === 'swap' && moved(run, k));
    return j > i && i > 0 && lv.nodes[route[j]].kind === 'swap' && !moved(run, j) ? { i, j, argI: lv.nodes[route[i]].arg, argJ: lv.nodes[route[j]].arg } : null;
  });
  if (!found) throw new Error('no swap level has a changing swap followed by an unchanged one');
  return found;
}

// Hub refresh (2026-11-29). The small-games link shows only for a page opened with ?from=small (else "More games" to /) and a win is reported to
// the home as 'won'; the pause card's options change the game: news speed, when the hint button comes, colour marks.
async function hubRefresh(page) {
  const other = await page.context().newPage(); // its own tab, so the home's per-tab memory starts empty
  await other.goto(`${base}/grapevine/`); await until(other, () => window.grapevineState, 'state hook');
  assert.equal(await other.locator('a.kit-home-small').count(), 0, 'no small-games link without ?from=small');
  assert.equal(await other.locator('#menu a.kit-home-hub').getAttribute('href'), '/', 'opened directly: the menu links on to the other games');
  await other.close();
  await page.goto(`${base}/grapevine/?from=small&level=1`); await until(page, () => window.grapevineState, 'state hook');
  await page.evaluate(() => localStorage.clear());
  await page.reload(); await until(page, () => window.grapevineState, 'state hook');
  const menuLink = page.locator('#menu a.kit-home');
  assert.equal(await menuLink.count(), 1, 'the menu has the small-games link');
  assert.ok((await menuLink.boundingBox()).height >= 44, 'the small-games link is a 44 px target');
  await page.click('#play');
  let st = await state(page), lv = await levelNow(page);
  await finger(page, '#c', dragSteps(st.nodes, solve(lv).best));
  await until(page, () => window.grapevineState().screen === 'done', 'level 1 solved from the small games');
  assert.equal(await page.locator('#done .result-actions a.kit-home').count(), 1, 'the end card has the small-games link');
  const results = await page.evaluate(() => JSON.parse(localStorage.getItem('hub:results') || '{}'));
  assert.equal(results.grapevine?.wins, 1, `the home counts the win (${JSON.stringify(results)})`);

  // Options. Defaults are the old game: normal pace, the hint after three misses, soft marks; and tall tales on (2026-12-22).
  const pause = () => page.evaluate(() => { const el = document.querySelector('#pause'); el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', bubbles: true, cancelable: true })); el.click(); });
  await page.goto(`${base}/grapevine/?level=3`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play');
  await pause();
  const rows = await page.$$eval('#options .setting', els => els.map(el => [el.dataset.setting, [...el.querySelectorAll('button')].map(b => b.dataset.value + (b.classList.contains('on') ? '*' : ''))]));
  assert.deepEqual(rows, [['pace', ['calm', 'normal*', 'quick']], ['hints', ['1', '3*', 'off']], ['marks', ['soft*', 'bold', 'off']], ['tales', ['on*', 'off']]], 'the options and their defaults');
  for (const b of await page.$$('#options button')) assert.ok((await b.boundingBox()).height >= 44, 'option buttons are 44 px targets');
  await page.click('#options [data-setting=hints] button[data-value="1"]');
  await page.click('#options [data-setting=pace] button[data-value=quick]');
  assert.equal(await page.evaluate(() => localStorage.getItem('grapevine:set:hints')), '1', 'the hints option is kept');
  await page.keyboard.press('p'); st = await state(page); assert.ok(!st.paused, 'P resumes');
  lv = await levelNow(page);
  const short = [lv.from, ...lv.edges.filter(e => e.includes(lv.from)).map(e => e[0] === lv.from ? e[1] : e[0]).filter(v => lv.edges.some(e => e.includes(v) && e.includes(lv.to))).slice(0, 1), lv.to];
  const t0 = Date.now();
  await finger(page, '#c', dragSteps(st.nodes, short));
  await until(page, () => window.grapevineState().fails === 1, 'a wrong send', 6000);
  const quick = Date.now() - t0;
  assert.ok((await state(page)).hintShown, 'with hints after 1 miss, one wrong send brings the hint button');
  await pause(); await page.keyboard.press('p');
  assert.ok((await state(page)).hintShown, 'with hints after 1 miss, the hint button is still there after a pause');
  // The same wrong send at calm pace takes longer: the pace option reaches the flying news.
  await pause();
  await page.click('#options [data-setting=pace] button[data-value=calm]');
  await page.keyboard.press('p');
  const t1 = Date.now();
  await finger(page, '#c', dragSteps(st.nodes, short));
  await until(page, () => window.grapevineState().fails === 2, 'a second wrong send', 6000);
  const calm = Date.now() - t1;
  assert.ok(calm > quick + 150, `calm news is slower than quick news (${calm} ms against ${quick} ms)`);
  // Colour marks: a token drawn by the page's own art.js after each press of the option differs in its pixels.
  const tokenInk = () => page.evaluate(async () => {
    const { token } = await import('/grapevine/art.js');
    const c = new OffscreenCanvas(80, 80), g = c.getContext('2d');
    token(g, { s: 0, c: 0, n: 1 }, 40, 40, 30);
    const d = g.getImageData(0, 0, 80, 80).data;
    let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + 3 * d[i + 1] + 7 * d[i + 2];
    return sum;
  });
  const ink = {};
  for (const v of ['soft', 'bold', 'off']) {
    await pause(); await page.click(`#options [data-setting=marks] button[data-value=${v}]`); await page.keyboard.press('p');
    ink[v] = await tokenInk();
  }
  assert.equal(new Set(Object.values(ink)).size, 3, `colour marks: soft, bold and off draw three different tokens (${JSON.stringify(ink)})`);
  // Hints off: no number of wrong sends brings the button.
  await pause(); await page.click('#options [data-setting=hints] button[data-value=off]');
  await page.goto(`${base}/grapevine/?level=3&off=1`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play'); st = await state(page);
  for (let i = 0; i < 4; i++) {
    await finger(page, '#c', dragSteps(st.nodes, short));
    await until(page, n => window.grapevineState().fails === n, 'a wrong send', 6000, i + 1);
  }
  assert.ok(!(await state(page)).hintShown, 'with hints off, four wrong sends bring no hint button');
  await pause(); await page.keyboard.press('p');
  assert.ok(!(await state(page)).hintShown, 'with hints off, a pause does not bring the hint button either');
  // A full hint leaves the route at the listener; a tap on the listener then sends it.
  await pause(); await page.click('#options [data-setting=hints] button[data-value="3"]'); await page.keyboard.press('p');
  const full = solve(lv).best;
  for (let i = 1; i < full.length; i++) await page.click('#hint', { force: true });
  assert.deepEqual((await state(page)).route, full, 'the hint presses draw the whole route');
  await tap(page, st.nodes[lv.to]);
  await until(page, () => window.grapevineState().screen === 'done', 'a tap on the listener sends the hinted route');
  await page.evaluate(() => localStorage.clear());
}

// More villages (2026-11-28): the endless run after the levels. Locked until village 25 like the daily; its own save
// key (grapevine-save never changes); the run counts villages solved in a row, each the first time, without a hint;
// a hint ends the run even after a restart; Again on a solved village changes nothing; a reload keeps the route;
// the last level's card goes on to it once every village has three stars; each win is recorded as more-<n>, won.
async function moreVillages(page) {
  const sent = page.context().labSent, sentAt = sent.length;
  const moreKey = () => page.evaluate(() => JSON.parse(localStorage.getItem('grapevine-more') || 'null'));
  const solveNow = async what => {
    const st = await state(page), lv = await levelNow(page);
    await finger(page, '#c', dragSteps(st.nodes, solve(lv).best));
    await until(page, () => window.grapevineState().screen === 'done', what, 15000);
  };
  await page.goto(`${base}/grapevine/?more=1&labRunSource=agent`); await until(page, () => window.grapevineState, 'state hook');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('hf-lab-send-localhost', '1'); });
  await page.reload(); await until(page, () => window.grapevineState, 'state hook');
  assert.ok(await page.locator('#more.locked').count(), 'More villages starts locked');
  assert.match(await page.textContent('#more small'), /25/, 'the locked button names village 25');
  await page.click('#more', { force: true }); // aria-disabled: Playwright waits for it otherwise
  let st = await state(page);
  assert.equal(st.screen, 'menu', 'a tap on locked More villages stays on the menu');
  assert.equal(st.dailyNudges, 1, 'and nudges Play');
  const saveBefore = JSON.stringify({ v: 1, sound: true, best: Object.fromEntries(Array.from({ length: 25 }, (_, k) => [k + 1, 3])), opened: 26, daily: {} });
  await page.evaluate(s => localStorage.setItem('grapevine-save', s), saveBefore);
  await page.reload(); await until(page, () => window.grapevineState, 'state hook');
  assert.equal(await page.locator('#more.locked').count(), 0, 'More villages opens after village 25');
  assert.match(await page.textContent('#more small'), /#1/, 'the button names village 1');
  await page.click('#more');
  st = await state(page);
  assert.equal(st.mode, 'more'); assert.equal(st.moreN, 1); assert.equal(st.tier, 0, 'tier 0 for a player at village 26');
  assert.ok(st.min >= 7, `village 1 starts at level-60 length (${st.min} hops)`);
  await solveNow('More village 1 solved');
  let m = await moreKey();
  assert.deepEqual([m.at, m.run, m.best, m.solved], [2, 1, 1, 1], `village 1 without a hint: run 1 (${JSON.stringify(m)})`);
  assert.equal(await page.evaluate(() => localStorage.getItem('grapevine-save')), saveBefore, 'grapevine-save is untouched');
  await sleep(1200);
  const doneLabels = () => page.$$eval('#doneLine [role=img]', els => els.map(el => `${el.textContent} ${el.getAttribute('aria-label')}`).join(' | '));
  assert.match(await doneLabels(), /🔥 1 1 village without a hint/, 'the card shows the run');
  assert.match(await page.textContent('#next'), /Village 2/, 'Next names village 2');
  await page.click('#next');
  st = await state(page); assert.equal(st.moreN, 2);
  const lv2 = await levelNow(page);
  await page.evaluate(() => document.querySelector('#hint').click()); // as after three misses, without waiting for them
  assert.deepEqual([(await moreKey()).hinted, (await moreKey()).run], [2, 0], 'the hint is kept against village 2 and ends the run at once');
  // Restart: the hint still counts against the run.
  await finger(page, '#pause', [['pointerdown', 0, 0]]);
  assert.ok(await page.isVisible('#pauseHint'), 'Pause offers the hint whenever hints are on');
  await page.click('#restart');
  st = await state(page); assert.equal(st.hints, 0); assert.equal(st.moreN, 2);
  assert.deepEqual(await levelNow(page), lv2, 'the same seed gives the same village');
  await solveNow('More village 2 solved');
  m = await moreKey();
  assert.deepEqual([m.at, m.run, m.best, m.solved], [3, 0, 1, 2], `a hint on village 2 ends the run (${JSON.stringify(m)})`);
  await sleep(1200);
  assert.match(await doneLabels(), /🔥 0 .*🏅 1 Best run: 1/, 'the card shows the run and the best run');
  await page.click('#again');
  await solveNow('More village 2 again');
  m = await moreKey();
  assert.deepEqual([m.at, m.run, m.solved], [3, 0, 2], 'Again on a solved village changes nothing');
  await sleep(1200);
  await page.click('#next');
  st = await state(page); assert.equal(st.moreN, 3);
  const lv3 = await levelNow(page), part = solve(lv3).best.slice(0, 3);
  await finger(page, '#c', dragSteps(st.nodes, part, true));
  await finger(page, '#c', [['pointerup', st.nodes[part[2]].x, st.nodes[part[2]].y]]);
  // Meanwhile the player learns one-way lanes (another tab): the village keeps the tier it opened with.
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('grapevine-save')); s.opened = 32; localStorage.setItem('grapevine-save', s && JSON.stringify(s)); });
  await page.reload(); await until(page, () => window.grapevineState, 'state hook');
  st = await state(page);
  assert.equal(st.mode, 'more', 'a reload goes back to the More village'); assert.equal(st.moreN, 3);
  assert.deepEqual(st.route, part, 'with the route drawn so far'); assert.equal(st.tier, 0, 'on the tier it opened with');
  assert.deepEqual(await levelNow(page), lv3, 'the same village');
  assert.ok(st.paused, 'paused');
  await page.click('#resume');
  await finger(page, '#pause', [['pointerdown', 0, 0]]);
  await page.click('#toMenu');
  assert.match(await page.textContent('#more small'), /#3/, 'the menu button names the next village');
  // Recorded: each More win is a run with its own level name and outcome won.
  for (let i = 0; i < 100 && !sent.some(r => r.game === 'grapevine' && r.data?.start?.level === 'more-3' && r.data.outcome === 'left'); i++) await sleep(50);
  const runs = sent.filter(r => r.game === 'grapevine' && r.kind === 'run' && String(r.data.start?.level).startsWith('more-'));
  assert.deepEqual(runs.filter(r => r.data.outcome === 'won').map(r => r.data.start.level), ['more-1', 'more-2', 'more-2'], 'More wins are recorded per village');
  assert.ok(runs.some(r => r.data.start.level === 'more-3' && r.data.outcome === 'left'), 'leaving a More village is recorded');
  // The last level: with every village at three stars, its card goes on to More villages.
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('grapevine-save')); for (let k = 1; k <= 60; k++) s.best[k] = 3; s.opened = 61; localStorage.setItem('grapevine-save', JSON.stringify(s)); });
  await page.goto(`${base}/grapevine/?level=60`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play');
  await solveNow('level 60 solved');
  for (let i = 0; i < 100 && !sent.some(r => r.kind === 'run' && r.data.start?.level === 60 && r.data.outcome === 'won'); i++) await sleep(50);
  sent.splice(sentAt); // run() later counts the records of the levels; these were this section's
  await sleep(1200);
  assert.match(await page.textContent('#next'), /More villages/, 'the last card offers More villages');
  await page.click('#next');
  st = await state(page); assert.equal(st.mode, 'more'); assert.equal(st.moreN, 3); assert.equal(st.tier, 0, 'village 3 keeps the tier it opened with, though the player now has the keeper');
  await page.evaluate(() => localStorage.clear());
}

async function boardFeedback(page) {
  const accessibleCue = () => page.textContent('#boardCue');
  const painted = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const misses = [];
  const expect = (condition, message) => { if (!condition) misses.push(message); };
  const gold = [255, 224, 122], plate = [69, 51, 80], cream = [255, 244, 220];
  const near = ({ x, y }) => [x - 43, y - 43, 86, 86];
  const center = page.viewportSize().width / 2;
  await page.goto(`${base}/grapevine/?level=1`);
  await page.click('#play');
  let st = await state(page);
  const painter = st.nodes.find(n => n.kind === 'paint');
  await painted();
  expect(await boardInk(page, near(painter), gold), 'first tap rings the red hat on the board');
  expect(/Tap.*red hat/i.test(await accessibleCue()), 'screen reader instruction identifies the red hat');
  await tap(page, st.nodes[st.from]); // a plausible first touch should not dismiss the instruction
  await painted();
  expect(await boardInk(page, near(painter), gold), 'painter highlight survives tapping the teller');
  await tap(page, painter);
  await painted();
  expect(await boardInk(page, near(st.nodes[st.to]), gold), 'next tap rings the listener');
  expect(await boardInk(page, [center - 44, 88, 88, 31], plate), 'the colour change has a before-and-after plate');
  expect(/tap.*listener/i.test(await accessibleCue()), 'screen reader instruction identifies the listener');
  await tap(page, st.nodes[st.to]);
  await until(page, () => window.grapevineState().hop > 0.05, 'sending has painted a frame');
  expect(await boardInk(page, 'check', [127, 224, 122]), 'the HUD keeps the match during delivery');

  await page.goto(`${base}/grapevine/?level=2`);
  await page.click('#play');
  st = await state(page);
  const lv = await levelNow(page);
  await painted();
  expect(await boardInk(page, [center + 13, 11, 42, 43], gold), 'the second village highlights the wanted HUD token');
  const wrong = lv.nodes.findIndex(n => n.kind === 'paint' && n.arg !== lv.want.c);
  await tap(page, st.nodes[wrong]); await tap(page, st.nodes[lv.to]);
  await until(page, () => window.grapevineState().result === 'wrong', 'wrong delivery');
  await painted();
  expect(await boardInk(page, near(st.nodes[st.from]), gold), 'wrong delivery rings the teller for a legal retry');
  expect(await boardInk(page, [st.nodes[st.from].x - 60, st.nodes[st.from].y - 4, 36, 38], plate), 'wrong delivery puts a reset icon by the teller');
  expect(/tap.*teller.*again/i.test(await accessibleCue()), 'screen reader instruction explains the retry');
  const red = [232, 40, 59];
  expect(await boardInk(page, 'bubble', red), 'wrong delivery marks the rejected message');
  await tap(page, st.nodes[st.from]); await sleep(100);
  expect(!await boardInk(page, 'bubble', red), 'editing clears the rejected message');
  // Second cold play: the reset symbol looked like a button and did nothing. A tap on it, away from the teller, restarts.
  await tap(page, st.nodes[wrong]); await tap(page, st.nodes[lv.to]);
  await until(page, () => window.grapevineState().result === 'wrong', 'second wrong delivery');
  const teller = st.nodes[st.from], side = teller.x > page.viewportSize().width * 0.66 ? -1 : 1;
  const resetAt = { x: teller.x - side * (st.R + 23), y: teller.y + st.R * 0.45 };
  expect(Math.hypot(resetAt.x - teller.x, resetAt.y - teller.y) > st.R * 1.6, 'the reset symbol is outside the teller\'s own touch circle');
  expect(resetAt.x - 22 >= 0 && resetAt.x + 22 <= page.viewportSize().width, 'the reset symbol\'s 44 px target is on screen');
  await tap(page, resetAt); await sleep(100);
  const afterReset = await state(page);
  expect(afterReset.result === null && afterReset.route.length === 1, `a tap on the reset symbol starts again (${afterReset.result}, ${afterReset.route})`);
  // A draft through the swap villages (levels 10 to 12, picked again in the hub refresh): a swap that changes the
  // shape, then a swap that does not. Found from the level data, so it holds whichever villages ship.
  const draft = swapDraft();
  await page.goto(`${base}/grapevine/?level=${draft.n}`);
  await page.click('#play');
  st = await state(page);
  const pair = arg => (arg ? /triangles and stars/i : /circles and squares/i);
  for (let k = 1; k <= draft.i; k++) await tap(page, st.nodes[draft.route[k]]);
  await painted();
  expect(await boardInk(page, [center - 88, 88, 176, 31], plate), 'the swap shows an enlarged pair and a before-and-after');
  expect(await boardInk(page, [center + 35, 102, 6, 2], cream), 'a changed token has an arrow between the two tokens');
  expect(/Swaps/i.test(await accessibleCue()) && pair(draft.argI).test(await accessibleCue()), 'the accessible cue names the two shapes');
  for (let k = draft.i + 1; k <= draft.j; k++) await tap(page, st.nodes[draft.route[k]]);
  await painted();
  expect(!await boardInk(page, [center + 35, 102, 6, 2], cream)
    && await boardInk(page, [center + 35, 99, 6, 2], cream), 'an unchanged token has an equals sign in place of the arrow');
  expect(/only/i.test(await accessibleCue()) && pair(draft.argJ).test(await accessibleCue()), 'accessible cue explains the swap restriction');
  await page.goto(`${base}/grapevine/?level=${draft.n}&again=1`); // a new address: the draft is not resumed
  await page.click('#play');
  st = await state(page);
  const swapRoute = solve(await levelNow(page)).best;
  for (let k = 1; k < swapRoute.length; k++) await tap(page, st.nodes[swapRoute[k]]);
  await until(page, () => window.grapevineState().screen === 'done', 'swap route solved');
  const receipt = (await state(page)).shareText;
  expect(receipt.includes('Swapsies!') && receipt.includes('Heard it!'), `the receipt names the swap and the listener (${receipt})`);
  assert.deepEqual(misses, [], 'board feedback');
}

// The polish round of 2026-12-22 (NOTES.md): keyboard fixes seen in a browser (lab-ebqe), the full vine, the
// listener's bubble under the plate, the chapter chip, and tall tales.
async function polish(page) {
  const misses = [];
  const expect = (condition, message) => { if (!condition) misses.push(message); };
  const cue = () => page.textContent('#boardCue'), sentAt = page.context().labSent.length;
  const open = async (n, extra = '') => { await page.evaluate(() => history.replaceState(null, '')).catch(() => {}); /* no route kept from the last visit: the menu opens */ await page.goto(`${base}/grapevine/?level=${n}&keys=1&hint=0${extra}`); await until(page, () => window.grapevineState, 'state hook'); await page.click('#play'); await until(page, () => window.grapevineState().screen === 'play', `level ${n}`); };
  // 1. Keys on village 1 (teller, painter, listener in one line): Enter with the ring on the last villager changes
  //    nothing and refuses nothing; a held Enter on the listener adds them and does not send; a second press sends.
  await open(1);
  let st = await state(page), lv = await levelNow(page);
  const painter = st.nodes.findIndex(n => n.kind === 'paint');
  await tap(page, st.nodes[painter]); await page.focus('#c');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowDown');
  st = await state(page);
  expect(st.keyAt === painter, `keys: Up then Down puts the ring on the last villager (ring on ${st.keyAt}, painter ${painter})`);
  await page.keyboard.press('Enter'); await page.keyboard.press(' ');
  st = await state(page);
  expect(st.route.join() === [lv.from, painter].join() && !st.refusal && !st.cut, `keys: Enter on the last villager leaves the route alone and refuses nothing (${st.route}, ${JSON.stringify(st.refusal)})`);
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))); // the frame with the ring
  // the ring sits behind the villagers: it shows above the head, and not across the rule badge below
  const at = st.nodes[painter], white = [255, 255, 255];
  expect(await boardInk(page, [at.x - st.R * 1.4 - 4, at.y - 5, 8, 10], white), 'keys: the ring shows beside the ringed villager');
  expect(!(await boardInk(page, [at.x - 4, at.y + st.R * 1.4 - 3, 8, 6], white)), "keys: the ring does not cross the ringed villager's rule badge");
  await page.keyboard.press('ArrowUp');
  await page.keyboard.down('Enter'); await page.keyboard.down('Enter'); await page.keyboard.down('Enter'); await page.keyboard.up('Enter');
  st = await state(page);
  expect(st.route.at(-1) === lv.to && st.sends === 0 && !st.sending, `keys: a held Enter adds the listener and does not send (sends ${st.sends})`);
  const phoneSize = page.viewportSize();
  await page.setViewportSize({ width: 700, height: 800 }); await sleep(300); // the width where the stars sat on the listener
  await page.keyboard.press('Enter');
  expect((await state(page)).sends === 1, 'keys: a second Enter sends');
  await until(page, () => window.grapevineState().screen === 'done', 'village 1 result');
  await sleep(1300);
  // the result card: the village is not drawn under the stars (the listener's lilac is gone from the board)
  st = await state(page);
  expect(!(await boardInk(page, [st.nodes[lv.to].x - 14, st.nodes[lv.to].y - 4, 28, 14], [197, 143, 216])), 'result: no listener is drawn under the stars');
  expect(/90/.test(await page.evaluate(() => document.querySelector('#chapterChip')?.getAttribute('aria-label') ?? '')), `result: a campaign card shows the chapter's stars (${await page.textContent('#doneLine')})`);
  await page.setViewportSize(phoneSize);

  // 2. The full vine on village 40. At 14 hops a touch that asks for a 15th is refused with a plate and a cue, and the
  //    route stays. A tap on a villager already on the route still cuts the route back to them, as it always has
  //    (bots.mjs holds the reviewer's daily route for that). The flash ends when the route is reset.
  await open(40);
  lv = await levelNow(page); st = await state(page);
  let long = null;
  const grow = (route, s) => {
    if (long) return;
    if (route.length === 15) { const v = lv.nodes.findIndex((_, u) => u !== lv.to && !route.includes(u) && lane(lv, s.node, u) !== undefined && step(lv, s, u) === 'long'); if (v >= 0) long = { route, v }; return; }
    lv.nodes.forEach((_, v) => { if (long || v === lv.to) return; const n = step(lv, s, v); if (typeof n !== 'string') grow([...route, v], n); });
  };
  grow([lv.from], startState(lv));
  if (!long) { // no villager off the route beside the end: the listener is always off the route
    const any = (route, s) => { if (long) return; if (route.length === 15) { if (step(lv, s, lv.to) === 'long') long = { route, v: lv.to }; return; } lv.nodes.forEach((_, v) => { if (long || v === lv.to) return; const n = step(lv, s, v); if (typeof n !== 'string') any([...route, v], n); }); };
    any([lv.from], startState(lv));
  }
  expect(!!long, 'village 40 has a 14-hop walk with a 15th hop to ask for');
  if (long) {
    for (let k = 1; k < long.route.length; k++) await tap(page, st.nodes[long.route[k]]);
    st = await state(page);
    expect(st.hops === 14, `the walk drew 14 hops (${st.hops})`);
    await tap(page, st.nodes[long.v]);
    st = await state(page);
    expect(st.hops === 14 && st.lesson === 'long' && st.refusal?.why === 'long' && !st.cut, `full vine: the 15th hop is refused, the route stays (${st.hops} hops, lesson ${st.lesson}, ${JSON.stringify(st.refusal)})`);
    expect(/as long as it can grow/.test(await cue()), `full vine: the cue says so (${await cue()})`);
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect(await boardInk(page, 'cue', [69, 51, 80]), 'full vine: the plate is drawn under the top bar');
    const back = long.route[3];
    await tap(page, st.nodes[back]);
    st = await state(page);
    expect(st.route.join() === long.route.slice(0, long.route.lastIndexOf(back) + 1).join() && !st.refusal, `full vine: a tap on a villager on the route cuts back to them (${st.route}); the flash is gone (${JSON.stringify(st.refusal)})`);
  }

  // 3. Tall tales on village 20. A wrong delivery of news the village has not heard keeps a tale in its own key and
  //    leaves grapevine-save alone; the same wrong news again adds nothing; the result card counts them and opens the
  //    album; with the option off, nothing is kept or shown.
  // Damaged kept data never stops the page: each of these loads, plays and counts no tales.
  for (const bad of ['{"l":{"20":null}}', '7', '"x"', '[1,2]', '{"v":1,"l":[],"d":"no","m":{"1:0":{"a":1}}}', '{"l":{"20":["a",null,{}]}}', '{oops']) {
    await page.evaluate(v => localStorage.setItem('grapevine-tales', v), bad);
    await open(20);
    const t = (await state(page)).tales;
    expect(t && t.found === 0, `tall tales: damaged data ${bad} loads as empty (${JSON.stringify(t)})`);
  }
  // the lab recorder posts from localhost only with this flag; the More check before this one cleared it
  await page.evaluate(() => { localStorage.removeItem('grapevine-tales'); localStorage.setItem('hf-lab-send-localhost', '1'); });
  await open(20);
  lv = await levelNow(page); st = await state(page);
  const wrongs = [];
  routes(lv, 5, (r, run) => {
    if (r.length < 2 || refuse(lv, run.state, lv.to)) return null;
    const full = [...r, lv.to], end = walk(lv, full);
    if (end.valid && end.arrived && !end.correct && !wrongs.some(w => sameMsg(w.m, end.msgs.at(-1)))) wrongs.push({ r: full, m: end.msgs.at(-1) });
    return wrongs.length >= 2 ? true : null;
  });
  expect(wrongs.length === 2, `village 20 has two different wrong deliveries (${wrongs.length})`);
  expect(st.tales && st.tales.found === 0 && st.tales.total === solve(lv, { any: true }).size - 1 && !st.tales.seen, `tall tales: none yet, of every other message the listener can hear (${JSON.stringify(st.tales)})`);
  const saved = await page.evaluate(() => localStorage.getItem('grapevine-save'));
  const deliver = async r => { await tap(page, st.nodes[lv.from]); const f0 = (await state(page)).fails; for (let k = 1; k < r.length; k++) await tap(page, st.nodes[r[k]]); await until(page, f => { const s = window.grapevineState(); return !s.sending && (s.fails > f || s.result === 'won'); }, 'a delivery ends', 15000, f0); };
  if (wrongs.length === 2) {
    await deliver(wrongs[0].r);
    st = await state(page);
    expect(st.tales.found === 1 && st.tales.seen && st.tales.pop, `tall tales: a wrong delivery keeps one (${JSON.stringify(st.tales)})`);
    expect(/tall tale/i.test(await cue()), `tall tales: the cue names it (${await cue()})`);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('grapevine-tales')).l['20'].length) === 1, 'tall tales: kept under grapevine-tales');
    expect(await page.evaluate(() => localStorage.getItem('grapevine-save')) === saved, 'tall tales: grapevine-save is untouched');
    await deliver(wrongs[0].r);
    expect((await state(page)).tales.found === 1, 'tall tales: the same wrong news twice is one tale');
    await deliver(wrongs[1].r);
    expect((await state(page)).tales.found === 2, 'tall tales: different wrong news is a second tale');
    await deliver(solve(lv).best);
    await until(page, () => window.grapevineState().screen === 'done', 'village 20 result');
    expect(new RegExp(`2/${st.tales.total}`).test(await page.evaluate(() => document.querySelector('#talesChip')?.textContent ?? '')), `tall tales: the result card counts them (${await page.textContent('#doneLine')})`);
    expect((await state(page)).stars === 3, 'tall tales: wrong deliveries cost no stars');
    await page.click('#talesChip');
    const album = await page.evaluate(() => ({ open: document.querySelector('#talesDialog').open, where: document.querySelector('#talesWhere').textContent, label: document.querySelector('#talesGrid').getAttribute('aria-label') ?? '', ink: (() => { const c = document.querySelector('#talesGrid'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let k = 3; k < d.length; k += 4) if (d[k]) return true; return false; })() }));
    expect(album.open && album.where.endsWith(` 2/${st.tales.total}`) && /^Tall tales: (2 of |all 2 )/.test(album.label) && (album.label.match(/\?/g) ?? []).length === st.tales.total - 2 && album.ink, `tall tales: the count opens the album with two found (${JSON.stringify(album)})`);
    await page.click('#talesBack').catch(() => {});
    expect(await page.evaluate(() => !document.querySelector('#talesDialog').open), 'tall tales: Back closes the album');
    // two tabs: a write keeps what another tab kept meanwhile, and of many More villages the furthest 24 stay
    await page.evaluate(() => { const t = JSON.parse(localStorage.getItem('grapevine-tales')); t.l['7'] = [5]; for (let n = 1; n <= 30; n++) t.m[`${n}:0`] = [5]; localStorage.setItem('grapevine-tales', JSON.stringify(t)); });
    await open(21);
    const lv21 = await levelNow(page); st = await state(page); let w21 = null;
    routes(lv21, 5, (r, run) => { if (r.length < 2 || refuse(lv21, run.state, lv21.to)) return null; const end = walk(lv21, [...r, lv21.to]); if (end.valid && end.arrived && !end.correct) { w21 = [...r, lv21.to]; return true; } return null; });
    expect(!!w21, 'village 21 has a wrong delivery');
    if (w21) {
      const f0 = st.fails; for (let k = 1; k < w21.length; k++) await tap(page, st.nodes[w21[k]]);
      await until(page, f => { const s = window.grapevineState(); return !s.sending && s.fails > f; }, 'a wrong delivery on village 21', 15000, f0);
      const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('grapevine-tales')));
      const boards = Object.keys(kept.m);
      expect(kept.l['7']?.length === 1 && kept.l['20']?.length === 2 && kept.l['21']?.length === 1, `tall tales: a write keeps what another tab kept (${JSON.stringify(kept.l)})`);
      expect(boards.length === 24 && boards.includes('30:0') && boards.includes('7:0') && !boards.includes('6:0'), `tall tales: the 24 furthest More villages stay (${boards})`);
    }
    for (let k = 0; k < 25 && !JSON.stringify(page.context().labSent.slice(sentAt)).includes('"tale"'); k++) await sleep(200);
    expect(JSON.stringify(page.context().labSent.slice(sentAt)).includes('"tale"'), 'tall tales: the lab record marks a run that found one');
    // off: nothing kept, nothing shown
    await page.evaluate(() => { localStorage.setItem('grapevine:set:tales', 'off'); localStorage.removeItem('grapevine-tales'); });
    await open(20); st = await state(page);
    expect(st.tales === null, 'tall tales off: no count');
    await deliver(wrongs[0].r);
    expect(await page.evaluate(() => localStorage.getItem('grapevine-tales')) === null, 'tall tales off: nothing is kept');
    await deliver(solve(lv).best);
    await until(page, () => window.grapevineState().screen === 'done', 'village 20 result, tales off');
    expect(await page.evaluate(() => !document.querySelector('#talesChip')), 'tall tales off: no chip on the result card');
    await page.evaluate(() => { localStorage.removeItem('grapevine:set:tales'); localStorage.removeItem('grapevine-tales'); });
  }
  // the steps after this one read the lab posts from their own start: drop this step's
  await page.evaluate(() => localStorage.removeItem('hf-lab-send-localhost')); await sleep(800);
  page.context().labSent.splice(sentAt);
  assert.deepEqual(misses, [], 'polish round');
}

async function run(page, phone) {
  const sent = page.context().labSent;
  await page.goto(`${base}/grapevine/?labRunSource=agent`);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('hf-lab-send-localhost', '1'); });
  await page.reload();
  await until(page, () => window.grapevineState, 'state hook');
  let st = await state(page);
  assert.equal(st.screen, 'menu', 'starts on the menu');
  assert.match(await page.textContent('#menu'), /The game lab records play/, 'lab notice on the menu');
  await sleep(400); await shot(page, phone, '1-menu');

  // Level 1 by a real drag, with pause and resume in the middle of the send.
  await page.click('#play');
  st = await state(page);
  assert.equal(st.screen, 'play'); assert.equal(st.level, 1);
  let lv = await levelNow(page), best = solve(lv).best;
  await sleep(700); await shot(page, phone, '2-level1-tutorial');
  await finger(page, '#c', dragSteps(st.nodes, best));
  st = await state(page);
  assert.ok(st.sending, 'releasing on the listener sends the message');
  assert.deepEqual(st.route, best, 'the drag drew the route');
  await until(page, () => window.grapevineState().hop >= 0.4, 'the message is moving');
  await shot(page, phone, '2b-sending');
  await finger(page, '#pause', [['pointerdown', 0, 0]]);
  st = await state(page); assert.ok(st.paused, 'pause button pauses');
  const hop = st.hop; await sleep(350);
  assert.equal((await state(page)).hop, hop, 'the message stands still while paused');
  await page.click('#resume');
  await until(page, h => window.grapevineState().hop > h || window.grapevineState().screen === 'done' || window.grapevineState().result, 'the message moves again', 4000, hop);
  await until(page, () => window.grapevineState().screen === 'done', 'end card');
  st = await state(page);
  assert.equal(st.result, 'won'); assert.equal(st.stars, 3, 'shortest route: three stars');
  await sleep(1200); await shot(page, phone, '4-end-card');
  const legibility = await page.evaluate(async () => {
    const { change } = await import('./art.js');
    const cv = document.createElement('canvas');
    cv.width = 48; cv.height = 20;
    const g = cv.getContext('2d');
    const inkRows = [5, 6].map(id => {
      g.clearRect(0, 0, 48, 20);
      change(g, id, 24, 10, 44, 18);
      const pixels = g.getImageData(0, 0, 48, 20).data;
      let rows = 0;
      for (let y = 0; y < 20; y++) {
        if (pixels.slice(y * 48 * 4, (y + 1) * 48 * 4).some((a, i) => i % 4 === 3 && a >= 128)) rows++;
      }
      return rows;
    });
    const strip = document.querySelector('#strip');
    const { data } = strip.getContext('2d').getImageData(0, Math.floor(strip.height / 2), strip.width, 1);
    const solidWidth = [...data].filter((a, i) => i % 4 === 3 && a === 255).length / (strip.width / strip.clientWidth);
    return { inkRows, solidWidth };
  });
  assert.ok(legibility.inkRows.every(h => h >= 10) && legibility.solidWidth >= 160,
    `count marks need ten legible rows; three comic cells need opaque backs: ${JSON.stringify(legibility)}`);

  // Level 2 by taps: first a wrong route (the listener is puzzled), then the right one.
  await page.click('#next');
  st = await state(page); assert.equal(st.level, 2);
  await sleep(500); await shot(page, phone, '2c-level2-tutorial');
  lv = await levelNow(page); best = solve(lv).best;
  const wrongMid = lv.edges.flat().find(v => v !== lv.from && v !== lv.to && !best.includes(v) && lv.edges.some(e => e.includes(v) && e.includes(lv.to)));
  for (const v of [wrongMid, lv.to]) await tap(page, st.nodes[v]);
  await until(page, () => window.grapevineState().result === 'wrong', 'wrong message arrives', 6000);
  await sleep(300); await shot(page, phone, '3-wrong');
  st = await state(page); assert.equal(st.fails, 1);
  await tap(page, st.nodes[lv.from]); // tapping the teller starts over
  assert.equal((await state(page)).route.length, 1, 'tap on the teller clears the route');
  for (const v of best.slice(1)) await tap(page, st.nodes[v]);
  await until(page, () => window.grapevineState().screen === 'done', 'level 2 solved by taps');

  // Losing the screen pauses; P resumes.
  await page.click('#next'); st = await state(page); assert.equal(st.level, 3);
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  assert.ok((await state(page)).paused, 'losing focus pauses');
  await page.keyboard.press('p'); assert.ok(!(await state(page)).paused, 'P resumes');
  await sleep(500); await shot(page, phone, '2d-level3-tutorial');

  // Three wrong sends on level 3 bring the hint; each press shows one more hop of a best route.
  lv = await levelNow(page); best = solve(lv).best;
  const short = [lv.from, ...lv.edges.filter(e => e.includes(lv.from)).map(e => e[0] === lv.from ? e[1] : e[0]).filter(v => lv.edges.some(e => e.includes(v) && e.includes(lv.to))).slice(0, 1), lv.to];
  assert.ok(!walk(lv, short).correct, 'level 3: the short way is wrong');
  for (let i = 0; i < 3; i++) {
    await finger(page, '#c', dragSteps(st.nodes, short));
    await until(page, n => window.grapevineState().fails === n, 'a wrong send', 6000, i + 1);
  }
  st = await state(page); assert.ok(st.hintShown, 'hint offered after three wrong sends');
  await page.click('#hint', { force: true }); st = await state(page);
  assert.deepEqual(st.route, best.slice(0, 2), 'the hint shows the first hop');
  await page.click('#hint', { force: true }); st = await state(page);
  assert.deepEqual(st.route, best.slice(0, 3), 'the next press shows the next hop');
  await finger(page, '#c', dragSteps(st.nodes, [best[2], best[3]]));
  await until(page, () => window.grapevineState().screen === 'done', 'level 3 solved after hints');

  // The save survives a reload: three levels open plus the fourth, stars on the grid.
  await page.reload(); await until(page, () => window.grapevineState, 'state hook');
  st = await state(page);
  assert.equal(st.opened, 4, 'progress saved');
  const blob = await page.evaluate(() => JSON.parse(localStorage.getItem('grapevine-save')));
  assert.deepEqual(blob.best, { 1: 3, 2: 3, 3: 3 });
  assert.match(await page.textContent('#play'), /Play 4/);
  await shot(page, phone, '5-menu-progress');

  // A later level mid-route, for a picture of a busy village.
  await page.goto(`${base}/grapevine/?level=14&labRunSource=agent`);
  await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play'); st = await state(page); assert.equal(st.level, 14);
  lv = await levelNow(page); best = solve(lv).best;
  await finger(page, '#c', dragSteps(st.nodes, best.slice(0, 4), true));
  assert.deepEqual((await state(page)).route, best.slice(0, 4), 'drag on a later level');
  await sleep(300); await shot(page, phone, '6-level14-midroute');
  await finger(page, '#c', [['pointerup', st.nodes[best[3]].x, st.nodes[best[3]].y]]);

  // The daily village: generated and solved in the browser. The daily button opens once village 25 is cleared
  // (secondColdPlay), so the save clears 4 to 25 before the reload that reads it.
  await finger(page, '#pause', [['pointerdown', 0, 0]]);
  await page.click('#toMenu');
  // The "left" run is posted on its own; let it arrive before the reload so the lab assertions below still see it.
  for (let i = 0; i < 100 && !sent.some(r => r.game === 'grapevine' && r.kind === 'run' && r.data.outcome === 'left'); i++) await sleep(50);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('grapevine-save')); for (let k = 1; k <= 25; k++) s.best[k] ??= 3; s.opened = Math.max(s.opened, 26); localStorage.setItem('grapevine-save', JSON.stringify(s)); });
  await page.reload(); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#daily');
  st = await state(page); assert.equal(st.mode, 'daily'); assert.ok(st.min >= 4, 'daily village has a real route');
  await sleep(300); await shot(page, phone, '7-daily');
  lv = await levelNow(page); best = solve(lv).best;
  await finger(page, '#c', dragSteps(st.nodes, best));
  await until(page, () => window.grapevineState().screen === 'done', 'daily solved', 15000);
  const daily = await page.evaluate(() => JSON.parse(localStorage.getItem('grapevine-save')).daily);
  assert.equal(Object.values(daily)[0], 3, 'daily stars saved');

  // Lab recording: solved runs with their summary; a left run when the player went to the menu.
  await sleep(400);
  const runs = sent.filter(r => r.game === 'grapevine' && r.kind === 'run' && !String(r.data.start?.level).startsWith('more-')); // More villages have their own section
  const outcomes = runs.map(r => r.data.outcome);
  assert.ok(outcomes.filter(o => o === 'won').length >= 4, `solved runs sent (${outcomes})`);
  assert.ok(outcomes.includes('left'), 'leaving a level is sent');
  const first = runs.find(r => r.data.outcome === 'won');
  assert.equal(first.data.start.level, 1); assert.equal(first.data.summary.stars, 3);
  assert.ok(first.data.events.some(e => e.type === 'send' && e.data.ok === true), 'send event recorded');
  assert.ok(runs.some(r => r.data.events.some(e => e.type === 'hint')), 'hint event recorded');
  assert.ok(runs.every(r => r.runSource === 'agent'));
}

// Middle and late game audit. A hop that changes nothing (a grump at one, an exaggerator at three, a parrot
// with nothing to repeat) shows the same before-and-after plate as the swap, with a short reason; a finished
// game points the menu and the last card at a village that still lacks stars.
async function lateGame(page) {
  const misses = [];
  const expect = (condition, message) => { if (!condition) misses.push(message); };
  const plate = [69, 51, 80], center = page.viewportSize().width / 2;
  const painted = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  for (const [n, kind, cue] of [[withKind('less'), 'less', /one is the least/i], [withKind('more'), 'more', /three is the most/i], [withKind('parrot'), 'parrot', /nothing to repeat/i]]) {
    // a draft that ends on a villager of this kind who changes nothing
    const d = draftWhere(n, (lv, route, run) => {
      const k = route.length - 1;
      return k > 0 && lv.nodes[route[k]].kind === kind && JSON.stringify(run.msgs[k]) === JSON.stringify(run.msgs[k - 1]) ? {} : null;
    });
    expect(d, `levels ${n.join(', ')}: some route meets a ${kind} who changes nothing`);
    if (!d) continue;
    await page.goto(`${base}/grapevine/?level=${d.n}`); await page.click('#play');
    const st = await state(page);
    for (let i = 1; i < d.route.length; i++) await tap(page, st.nodes[d.route[i]]);
    await painted();
    expect(cue.test(await page.textContent('#boardCue')), `level ${d.n}: the cue says why the ${kind} changed nothing`);
    expect(await boardInk(page, [center - 88, 88, 176, 31], plate), `level ${d.n}: a before-and-after plate shows the unchanged news`);
  }
  // The hard-hat shaper and the colour swapper get the same picture plate as the swap, with a sentence.
  for (const [n, kind, cue] of [[13, 'carve', /any shape/i], [16, 'flip', /red and green/i]]) {
    await page.goto(`${base}/grapevine/?level=${n}`); await page.click('#play');
    const st = await state(page), lv = await levelNow(page), best = solve(lv).best;
    const k = best.findIndex(v => lv.nodes[v].kind === kind);
    expect(k > 0, `level ${n}: the shortest route meets a ${kind}`);
    if (k <= 0) continue;
    for (let i = 1; i <= k; i++) await tap(page, st.nodes[best[i]]);
    await painted();
    expect(cue.test(await page.textContent('#boardCue')), `level ${n}: the cue says what the ${kind} does`);
    expect(await boardInk(page, [center - 88, 88, 176, 31], plate), `level ${n}: the ${kind} has a before-and-after plate`);
  }
  // The bow who will not take red news says so when refused (search a short route that arrives next to her with red).
  {
    await page.goto(`${base}/grapevine/?level=19`); await page.click('#play');
    const st = await state(page), lv = await levelNow(page), bow = lv.nodes.findIndex(v => v.kind === 'timid');
    let found = null, queue = [[lv.from]];
    while (queue.length && !found) {
      const r = queue.shift(), run = walk(lv, r);
      if (!run.valid || r.length > 5) continue;
      if (refuse(lv, run.state, bow) === 'red') { found = r; break; }
      lv.nodes.forEach((_, v) => { if (!refuse(lv, run.state, v) && v !== lv.to) queue.push([...r, v]); });
    }
    expect(!!found, 'level 19: a short route brings red news next to the bow');
    if (found) {
      for (const v of found.slice(1)) await tap(page, st.nodes[v]);
      await tap(page, st.nodes[bow]);
      expect(/red news/i.test(await page.textContent('#boardCue')), 'level 19: the cue says the bow will not take red news');
    }
  }
  // Everything open, two villages short of three stars: the menu and the last card both point at the first one.
  const best = {}; for (let n = 1; n <= 60; n++) best[n] = 3; best[45] = 2; best[59] = 2;
  await page.goto(`${base}/grapevine/`);
  const before = await page.evaluate(() => localStorage.getItem('grapevine-save'));
  await page.evaluate(best => localStorage.setItem('grapevine-save', JSON.stringify({ v: 1, sound: true, best, opened: 61, daily: {} })), best);
  await page.reload(); await until(page, () => window.grapevineState, 'state hook');
  expect(/45/.test(await page.textContent('#play')), `menu after the last village points at village 45 (${await page.textContent('#play')})`);
  // The chase label shares a row with the daily button, so it must stay on one line in every language.
  const langBefore = await page.evaluate(() => localStorage.getItem('kit:lang'));
  for (const lang of ['tr', 'en']) {
    await page.goto(`${base}/grapevine/?lang=${lang}`); await until(page, () => window.grapevineState, 'state hook');
    const lines = await page.evaluate(() => {
      const el = document.getElementById('play'), r = document.createRange(); r.selectNodeContents(el);
      const half = parseFloat(getComputedStyle(el).fontSize) / 2, mids = [];
      for (const b of r.getClientRects()) if (b.width > 1 && !mids.some(m => Math.abs(m - (b.top + b.bottom) / 2) < half)) mids.push((b.top + b.bottom) / 2);
      return mids.length;
    });
    expect(lines === 1, `${lang}: the chase label fits on one line (${lines} lines: ${await page.textContent('#play')})`);
  }
  await page.evaluate(v => { if (v === null) localStorage.removeItem('kit:lang'); else localStorage.setItem('kit:lang', v); }, langBefore);
  await page.goto(`${base}/grapevine/`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play');
  expect((await state(page)).level === 45, 'the play button starts village 45');
  await page.goto(`${base}/grapevine/?level=60`); await until(page, () => window.grapevineState, 'state hook');
  await page.click('#play');
  const st = await state(page), lv = await levelNow(page);
  await finger(page, '#c', dragSteps(st.nodes, solve(lv).best));
  await until(page, () => window.grapevineState().screen === 'done', 'level 60 solved');
  await sleep(1200);
  expect(!(await page.locator('#next').isDisabled()), 'the last card has a live button');
  expect(/45/.test(await page.textContent('#next')), `the last card points at village 45 (${await page.textContent('#next')})`);
  if (!(await page.locator('#next').isDisabled())) { await page.click('#next'); expect((await state(page)).level === 45, 'the last card starts village 45'); }
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('grapevine-save')));
  expect(saved.best[45] === 2 && saved.best[60] === 3 && saved.opened === 61, 'the save keeps its stars and progress');
  // Put the earlier save back, so the checks after this one start where they expect.
  await page.goto(`${base}/grapevine/`);
  await page.evaluate(before => { if (before === null) localStorage.removeItem('grapevine-save'); else localStorage.setItem('grapevine-save', before); }, before);
  assert.deepEqual(misses, [], 'middle and late game');
}

// Open items after the audits (2026-11-24). A refused tap shows why for long enough to see after the thumb lifts;
// a one-way lane reads in a still frame; the top bar tells "the news is right" from "right and deliverable"; the
// bow and the sleepy villager have picture plates; a solved daily offers the days before it; Next stays put.
// Short routes on a level, breadth first, that the game accepts (never through the listener).
function routes(lv, maxLen, keep) {
  const queue = [[lv.from]];
  while (queue.length) {
    const r = queue.shift(), run = walk(lv, r);
    if (!run.valid) continue;
    const hit = keep(r, run);
    if (hit) return hit;
    if (r.length > maxLen) continue;
    lv.nodes.forEach((_, v) => { if (v !== lv.to && !refuse(lv, run.state, v)) queue.push([...r, v]); });
  }
  return null;
}
const sameMsg = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function openItems(page) {
  const misses = [];
  const expect = (condition, message) => { if (!condition) misses.push(message); };
  const plate = [69, 51, 80], center = page.viewportSize().width / 2, gold = [255, 224, 122], noEntry = [232, 40, 59], lane = [255, 216, 74];
  const painted = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  let visit = 0; // a fresh address each time, so a reload does not bring back the last route
  const open = async (query, button = '#play') => { await page.goto(`${base}/grapevine/?${query}&visit=${++visit}`); await until(page, () => window.grapevineState, 'state hook'); await page.click(button); };

  // 1. A tap against a one-way lane: 0.7 s later the lane still has its red no-entry sign.
  await open('level=31');
  let st = await state(page), lv = await levelNow(page);
  const against = routes(lv, 5, (r, run) => {
    const v = lv.nodes.findIndex((_, u) => refuse(lv, run.state, u) === 'oneway');
    return v >= 0 ? [...r, v] : null;
  });
  expect(!!against, 'level 31: a short route ends next to a lane that runs the other way');
  if (against) {
    for (const v of against.slice(1)) await tap(page, st.nodes[v]);
    await sleep(700);
    const [a, b] = against.slice(-2).map(v => st.nodes[v]), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    expect((await state(page)).refusal?.why === 'oneway', 'level 31: the refusal is still on 0.7 s after the tap');
    expect(await boardInk(page, [mid.x - 12, mid.y - 12, 24, 24], noEntry), 'level 31: a no-entry sign on the lane 0.7 s after the tap');
  }
  // A tap on a villager away from the end of the route: 0.7 s later the villagers it can go on to are ringed.
  await open('level=31');
  st = await state(page); lv = await levelNow(page);
  const exits = lv.nodes.map((_, u) => u).filter(u => !refuse(lv, walk(lv, [lv.from]).state, u));
  const far = lv.nodes.findIndex((_, u) => u !== lv.from && refuse(lv, walk(lv, [lv.from]).state, u) === 'far');
  await tap(page, st.nodes[far]); await sleep(700);
  expect((await state(page)).refusal?.why === 'far', 'level 31: a far tap is still shown 0.7 s later');
  const R = st.R, ringed = [];
  for (const u of exits) { const p = st.nodes[u]; ringed.push(await boardInk(page, [p.x + R * 1.2, p.y - R * 0.5, R * 0.3, R], gold) || await boardInk(page, [p.x - R * 1.5, p.y - R * 0.5, R * 0.3, R], gold)); }
  expect(exits.length && ringed.every(Boolean), `level 31: every villager the route can go on to is ringed (${ringed})`);

  // A one-way lane in a still frame (reduced motion): the yellow arrowhead is at the end it leads to and nothing
  // yellow at the end it comes from.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open('level=31');
  st = await state(page); lv = await levelNow(page); await sleep(300);
  for (const [a, b] of lv.edges.filter(e => e[2] === ONEWAY)) {
    const A = st.nodes[a], B = st.nodes[b], len = Math.hypot(B.x - A.x, B.y - A.y), ux = (B.x - A.x) / len, uy = (B.y - A.y) / len;
    const at = (P, d) => [P.x + ux * d - 4, P.y + uy * d - 4, 8, 8];
    expect(await boardInk(page, at(B, -st.R * 1.4), lane), `level 31: lane ${a}→${b} has its arrowhead next to ${b}`);
    expect(!await boardInk(page, at(A, st.R * 1.4), lane), `level 31: lane ${a}→${b} has no arrow next to ${a}`);
  }
  // Second cold play: on 35 the arrowheads sat under raised arms and hats. Every lane in every village shows its head.
  const hidden = [], shortLanes = [];
  for (let n = 31; n <= 60; n++) {
    await open(`level=${n}`);
    st = await state(page); lv = await levelNow(page);
    if (!lv.edges.some(e => e[2] === ONEWAY)) continue;
    await painted();
    for (const [a, b] of lv.edges.filter(e => e[2] === ONEWAY)) {
      const A = st.nodes[a], B = st.nodes[b], len = Math.hypot(B.x - A.x, B.y - A.y), ux = (B.x - A.x) / len, uy = (B.y - A.y) / len;
      // the tip sits just outside B, or further back when a lane from below would put it on B's badge (laneBack);
      // the teller and the listener have no badge
      const R = st.R, near = R * 1.12, plain = ['teller', 'listener'].includes(lv.nodes[b].kind);
      const onBadge = d => !plain && Math.abs(ux * d) <= R * 1.05 + 6 && Math.abs(-uy * d - R * 1.42) <= R * 0.43 + 6;
      let back = near;
      while (back < len - near - 17 && onBadge(back)) back += 2;
      if (onBadge(back)) { shortLanes.push(`${n}:${a}→${b}`); back = near; } // too short to clear the badge
      const d = -back - 8; // the middle of the arrowhead
      if (!await boardInk(page, [B.x + ux * d - 3, B.y + uy * d - 3, 6, 6], lane)) hidden.push(`${n}:${a}→${b}`);
    }
  }
  expect(!hidden.length, `every lane's arrowhead shows (${hidden.join(' ')})`);
  expect(!shortLanes.length, `no lane is too short for its head to clear the badge (${shortLanes.join(' ')})`);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // 2. The top bar: right news the listener cannot get from here shows no green tick; right and deliverable does.
  let found = null;
  for (const n of [49, 51, 58, 59, 60]) {
    await open(`level=${n}`);
    lv = await levelNow(page);
    const r = routes(lv, lv.min + 2, (r, run) => r.length > 1 && sameMsg(run.msgs.at(-1), lv.want) && refuse(lv, run.state, lv.to) ? r : null);
    if (r) { found = { n, r, lv }; break; }
  }
  expect(!!found, 'a late village has a route whose news is right but cannot reach the listener');
  if (found) {
    st = await state(page);
    for (const v of found.r.slice(1)) await tap(page, st.nodes[v]);
    await painted();
    st = await state(page);
    expect(st.right && !st.deliver, `level ${found.n}: right but not deliverable (${JSON.stringify([st.right, st.deliver])})`);
    expect(!await boardInk(page, 'check', [127, 224, 122]), `level ${found.n}: no green tick while the listener is out of reach`);
    await tap(page, st.nodes[found.lv.from]);
    const best = solve(found.lv).best;
    for (const v of best.slice(1, -1)) await tap(page, st.nodes[v]);
    await painted();
    expect((await state(page)).deliver, `level ${found.n}: one hop from the end of the best route is deliverable`);
    expect(await boardInk(page, 'check', [127, 224, 122]), `level ${found.n}: the green tick when one more hop delivers`);
  }

  // 3. The bow refusing red news and the sleepy villager both get a picture plate with a sentence.
  await open('level=19');
  st = await state(page); lv = await levelNow(page);
  const bow = lv.nodes.findIndex(v => v.kind === 'timid');
  const red = routes(lv, 5, (r, run) => refuse(lv, run.state, bow) === 'red' ? r : null);
  if (red) {
    for (const v of red.slice(1)) await tap(page, st.nodes[v]);
    await tap(page, st.nodes[bow]); await painted();
    expect(/red news/i.test(await page.textContent('#boardCue')), 'level 19: the bow cue');
    expect(await boardInk(page, [center - 88, 88, 176, 31], plate), 'level 19: the bow refusal has a picture plate');
    expect(await boardInk(page, [center + 46, 92, 32, 22], noEntry), 'level 19: the plate ends in a no-entry sign');
  } else expect(false, 'level 19: a short route brings red news next to the bow');
  await open('level=22');
  st = await state(page); lv = await levelNow(page);
  const sleepy = lv.nodes.findIndex(v => v.once);
  const toSleepy = routes(lv, 6, r => r.at(-1) === sleepy && !['swap', 'carve', 'flip'].includes(lv.nodes[sleepy].kind) ? r : null);
  if (toSleepy) {
    for (const v of toSleepy.slice(1)) await tap(page, st.nodes[v]);
    await painted();
    expect(/speaks once/i.test(await page.textContent('#boardCue')), 'level 22: the sleepy villager\'s cue');
    expect(await boardInk(page, [center - 88, 88, 176, 31], plate), 'level 22: the sleepy villager has a picture plate');
  } else expect(false, 'level 22: a route ends at the sleepy villager');
  const again = routes(lv, 8, (r, run) => refuse(lv, run.state, sleepy) === 'asleep' ? r : null);
  if (again) {
    // by drag: a tap on a villager already on the route cuts the route back to them instead
    await tap(page, st.nodes[lv.from]);
    await finger(page, '#c', dragSteps(st.nodes, [...again, sleepy])); await painted();
    expect((await state(page)).lesson === 'asleep', 'level 22: going back to the sleepy villager is refused as asleep');
    expect(/went home/i.test(await page.textContent('#boardCue')), 'level 22: the asleep cue');
    expect(await boardInk(page, [center - 88, 88, 176, 31], plate), 'level 22: the asleep refusal has a picture plate');
  } else expect(false, 'level 22: a route comes back to the sleepy villager');

  // 5. After today's daily village: the week under the result, Next opens yesterday's; a late solve has its own
  // stars and leaves the streak alone. 6. Next stays at one height on every result card.
  await page.goto(`${base}/grapevine/`);
  const before = await page.evaluate(() => localStorage.getItem('grapevine-save'));
  await page.evaluate(([d0, d1, d3]) => localStorage.setItem('grapevine-save', JSON.stringify({ v: 1, sound: true, best: { 1: 3 }, opened: 61, daily: { [d3]: 2 }, dailyHops: {}, dailyTier: { [d0]: 1, [d1]: 1 }, bestStreak: 4 })), [day(0), day(1), day(3)]);
  const nextY = {};
  const solveHere = async what => {
    const s = await state(page), l = await levelNow(page);
    await finger(page, '#c', dragSteps(s.nodes, solve(l).best));
    await until(page, () => window.grapevineState().screen === 'done', what, 15000);
    await sleep(900);
    nextY[what] = Math.round((await page.locator('#next').boundingBox()).y);
  };
  await open('', '#daily');
  await solveHere('daily today');
  expect(await page.locator('#week').isVisible(), 'the daily result shows the week');
  expect(await page.locator('#week button').count() === 7, 'seven days in the week');
  expect(/yesterday/i.test(await page.textContent('#next')) && !(await page.locator('#next').isDisabled()), `Next offers yesterday (${await page.textContent('#next')})`);
  if (!(await page.locator('#next').isDisabled())) {
    await page.click('#next');
    st = await state(page);
    expect(st.day === day(1) && st.late, `Next starts yesterday's village (${st.day})`);
    await solveHere('daily yesterday');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('grapevine-save')));
    expect(saved.dailyLate?.[day(1)] >= 1 && saved.daily[day(1)] === undefined, 'a late solve keeps its stars apart');
    expect(saved.daily[day(0)] >= 1 && saved.daily[day(3)] === 2 && saved.bestStreak === 4 && saved.best[1] === 3, 'the old fields stay');
    expect((await state(page)).streak === 1, 'a late solve does not join the streak');
    expect(await page.locator(`#week button[data-day="${day(1)}"] small.late`).count() === 1, 'the week shows the late stars apart');
  }
  // Second cold play: the menu had no way into the week once today was solved. Its daily button now goes on to the
  // newest unsolved day (today and yesterday are solved here, day 3 had stars already), and names it.
  await page.goto(`${base}/grapevine/?visit=${++visit}`);
  await until(page, () => window.grapevineState, 'menu after the week');
  const dayName = await page.evaluate(k => new Intl.DateTimeFormat(document.documentElement.lang, { weekday: 'short' }).format(new Date(`${k}T12:00:00`)), day(2));
  expect(new RegExp(`→\\s${dayName}`).test(await page.textContent('#daily small')), `the daily button names the day it opens (${await page.textContent('#daily small')})`);
  await page.click('#daily');
  expect((await state(page)).day === day(2), `with today solved, the menu's daily button opens the newest unsolved day (${(await state(page)).day})`);
  await solveHere('daily from the menu');
  const cell = page.locator(`#week button[data-day="${day(3)}"]`);
  if (await cell.count()) await cell.click();
  expect((await state(page)).day === day(3), 'a day in the week opens its village');
  for (const n of [1, 40, 45]) { await open(`level=${n}`); await solveHere(`level ${n}`); }
  const ys = Object.values(nextY);
  expect(Math.max(...ys) - Math.min(...ys) <= 1, `Next at one height on every card (${JSON.stringify(nextY)})`);
  // Put the earlier save back, so the checks after this one start where they expect.
  await page.goto(`${base}/grapevine/`);
  await page.evaluate(before => { if (before === null) localStorage.removeItem('grapevine-save'); else localStorage.setItem('grapevine-save', before); }, before);
  assert.deepEqual(misses, [], 'open items');
}

async function menuAndReload(page) {
  await page.goto(base + '/grapevine/?level=3');
  await until(page, () => window.grapevineState, 'village menu');
  const issues = [];
  const smallTargets = await page.locator('#menu button, #menu a').evaluateAll(nodes => nodes.filter(el => {
    const { width, height } = el.getBoundingClientRect();
    return width < 44 || height < 44;
  }).map(el => el.textContent));
  assert.deepEqual(smallTargets, [], 'menu touch targets span at least 44 CSS pixels');
  const footer = await page.locator('#menu .lab-notice').boundingBox();
  if (footer.y + footer.height > page.viewportSize().height) issues.push('recording notice is clipped');
  await page.locator('#tabs button').nth(1).tap();
  if (!/30 ✓ → 🔓/.test(await page.textContent('#unlockCue'))
    || !/Finish village 30/.test(await page.textContent('#unlockStatus'))) issues.push('Winter unlock condition missing');
  await page.click('#play');
  const st = await state(page), lv = await levelNow(page), nextHop = solve(lv).best[1];
  await page.touchscreen.tap(st.nodes[nextHop].x, st.nodes[nextHop].y);
  await page.reload();
  await until(page, () => window.grapevineState, 'reloaded village');
  const restored = await state(page);
  if (restored.screen !== 'paused' || restored.level !== 3 || restored.route.join() !== [lv.from, nextHop].join()) issues.push('reload lost the route');
  if (restored.paused) {
    const target = await page.locator('#paused label').boundingBox();
    if (target.height < 44) issues.push('recording toggle below 44px');
    await page.click('#toMenu');
    await page.reload();
    assert.equal((await state(page)).screen, 'menu', 'explicitly leaving discards the route');
  } else {
    await page.click('#play');
    await page.locator('#pause').tap();
    if ((await page.locator('#paused label').boundingBox()).height < 44) issues.push('recording toggle below 44px');
  }
  assert.deepEqual(issues, []);
}

// Read rendered text, accessible labels and text drawn on the visible canvases.
async function localeSurface(page) {
  return page.evaluate(() => {
    const parts = [document.title], overflow = [];
    const drawn = window.__grapevineDrawnText;
    const roots = [document.body, ...document.body.querySelectorAll('*')];
    const visible = el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible';
    for (const el of roots.filter(visible)) {
      for (const attr of ['aria-label', 'title', 'alt', 'placeholder']) {
        if (el.hasAttribute(attr)) parts.push(el.getAttribute(attr));
      }
      for (const node of el.childNodes) if (node.nodeType === Node.TEXT_NODE) parts.push(node.textContent);
      if (el instanceof HTMLTextAreaElement) parts.push(el.value);
      if (el instanceof HTMLCanvasElement) parts.push(...(drawn.get(el) ?? []));
      if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml' || el.closest('[hidden]')) continue;
      const style = getComputedStyle(el);
      if (style.clip !== 'auto' || style.clipPath === 'inset(50%)') continue;
      const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
      if (!width || !height) continue;
      const label = el.id ? `#${el.id}` : el.className || el.localName;
      // Behind an open modal dialog the page is covered and inert: only the dialog has to fit. (The daily's result
      // card scrolls on a 640 px screen when its route takes two rows; tapping Share scrolls it, then the postcard covers it.)
      const modal = document.querySelector('dialog:modal');
      if (modal && !modal.contains(el)) continue;
      if (left < -2 || top < -2 || right > innerWidth + 2 || bottom > innerHeight + 2) {
        overflow.push(`${label} [${[left, top, right, bottom].map(Math.round).join(', ')}]`);
      }
      if (el.matches('.screen > div, dialog') && (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)) {
        overflow.push(`${label} has clipped content`);
      }
    }
    if (document.documentElement.scrollWidth > innerWidth + 2) overflow.push('horizontal page scroll');
    return { parts: parts.map(part => part.replace(/\s+/gu, ' ').trim()).filter(Boolean), overflow };
  });
}

function englishText(tables) {
  const turkish = new Set(Object.values(tables.tr));
  return Object.entries(tables.en).flatMap(([key, value]) => {
    const template = value.replace(/\s+/gu, ' ').trim();
    const literal = template.replace(/\{\w+\}/gu, '');
    if (!/\p{L}/u.test(literal) || turkish.has(value)) return [];
    const pattern = template.split(/(\{\w+\})/u).map(part => /^\{\w+\}$/u.test(part) ? '.+?' : RegExp.escape(part)).join('');
    // Check full labels and sentences embedded in a longer aria-label or share result.
    return [[key, new RegExp(literal.trim().includes(' ') ? `(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])` : `^${pattern}$`, 'u')]];
  });
}

async function localizedScreens(browser, device, phone) {
  for (const lang of ['en', 'tr']) {
    const context = await browser.newContext({ ...device, locale: 'en-US' });
    const errors = [];
    try {
      await context.addInitScript(() => {
        localStorage.setItem('notes.k', 'local-check');
        const drawn = window.__grapevineDrawnText = new WeakMap();
        for (const method of ['fillText', 'strokeText']) {
          const original = CanvasRenderingContext2D.prototype[method];
          CanvasRenderingContext2D.prototype[method] = function (...args) {
            if (!drawn.has(this.canvas)) drawn.set(this.canvas, new Set());
            drawn.get(this.canvas).add(String(args[0]));
            return original.apply(this, args);
          };
        }
      });
      const page = await context.newPage();
      page.on('pageerror', e => errors.push(String(e)));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      const go = async (options = { hint: '0' }) => {
        const query = new URLSearchParams({ lang, ...options });
        await page.goto(`${base}/grapevine/?${query}`);
        await until(page, () => window.grapevineState, 'localized state hook');
      };
      await go();
      const tables = await page.evaluate(async () => (await import('./words.js')).tables);
      assert.deepEqual(Object.keys(tables.en).sort(), Object.keys(tables.tr).sort(), 'English and Turkish keys match');
      for (const key of Object.keys(tables.en)) {
        for (const table of [tables.en, tables.tr]) assert.ok(table[key].trim(), `nonempty translation: ${key}`);
        const fields = text => [...new Set(text.match(/\{\w+\}/gu) ?? [])].sort();
        assert.deepEqual(fields(tables.en[key]), fields(tables.tr[key]), `translation keeps substitution fields: ${key}`);
      }
      const english = englishText(tables);
      const take = async name => {
        // Wait for the canvas and the browser compositor after switching screens.
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        await sleep(120);
        assert.equal(await page.locator('html').getAttribute('lang'), lang, `${name}: document language`);
        const path = join(lang === 'tr' ? WORD_SHOTS : SHOTS, `${phone}-${lang}-${name}.png`);
        await page.screenshot({ path, animations: 'disabled' });
        const { parts, overflow } = await localeSurface(page);
        assert.deepEqual(overflow, [], `${phone} ${lang} ${name}: elements fit the viewport`);
        if (lang === 'tr') {
          const leftovers = parts.flatMap(part => english.filter(([, pattern]) => pattern.test(part)).map(([key]) => ({ key, part })));
          assert.deepEqual(leftovers, [], `${name}: English text from the table`);
        }
      };
      // code: the language the page is in; the button shows the other one, named by its code first (kit/lang.js).
      const globe = async (where, code) => {
        const button = page.locator(`#language-${where}`), box = await button.boundingBox();
        assert.ok(box?.width >= 44 && box?.height >= 44, `${where}: language control is at least 44 px`);
        const shown = code === 'TR' ? 'EN' : 'TR';
        assert.equal(await button.locator('.kit-lang-code').textContent(), shown);
        assert.equal(await button.getAttribute('aria-label'), shown === 'TR' ? 'TR · Türkçe' : 'EN · English');
        return button;
      };
      const finish = async (route, st) => {
        for (const v of route.slice(1)) await tap(page, st.nodes[v]);
        await until(page, () => window.grapevineState().screen === 'done', 'localized end card');
        await until(page, () => document.querySelectorAll('#stars .on').length === 3, 'stars finished appearing');
      };

      await take('menu');
      assert.equal(await page.locator('#notes-button').getAttribute('aria-label'), tables[lang].notes);
      const menuGlobe = await globe('menu', lang.toUpperCase());
      if (lang === 'tr') {
        await menuGlobe.tap();
        assert.equal(await page.locator('html').getAttribute('lang'), 'en');
        assert.equal(await page.locator('#notes-button').getAttribute('aria-label'), tables.en.notes);
        await page.reload();
        await until(page, () => window.grapevineState, 'reload with the changed language in the address');
        await globe('menu', 'EN');
        await page.evaluate(() => {
          const url = new URL(location.href);
          url.searchParams.delete('lang');
          history.replaceState(history.state, '', url);
        });
        await menuGlobe.tap();
        assert.equal(await page.locator('html').getAttribute('lang'), 'tr');
        await page.reload();
        await until(page, () => window.grapevineState, 'reload without a language query');
        assert.equal(new URL(page.url()).searchParams.get('lang'), null);
        assert.equal(await page.locator('html').getAttribute('lang'), 'tr', 'language choice remembered on reload');
        await globe('menu', 'TR');
      }
      await page.locator('#tabs button').nth(1).tap();
      await take('locked-chapter');

      await page.locator('#play').tap();
      let st = await state(page);
      assert.equal(st.level, 1);
      await sleep(450);
      await take('level1-teaching');
      await tap(page, st.nodes.find(node => node.kind === 'paint'));
      await sleep(450);
      await take('level1-after-painter');
      await page.locator('#pause').tap();
      await take('pause');
      const pauseGlobe = await globe('pause', lang.toUpperCase());
      if (lang === 'tr') {
        const before = await state(page);
        await pauseGlobe.tap();
        assert.equal(await page.locator('html').getAttribute('lang'), 'en');
        assert.deepEqual((await state(page)).route, before.route);
        assert.ok((await state(page)).paused, 'language switch keeps the pause screen');
        await pauseGlobe.tap();
        assert.equal(await page.locator('html').getAttribute('lang'), 'tr');
      }
      await page.locator('#resume').tap();
      await tap(page, st.nodes[st.to]);
      await until(page, () => document.querySelectorAll('#done.on #stars .on').length === 3, 'first win finished appearing');
      await take('win');
      const nextY = { win: Math.round((await page.locator('#next').boundingBox()).y) };
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } });
      });
      await page.locator('#share').tap();
      await take('postcard');
      await page.locator('#sendCard').tap();
      await until(page, () => !document.querySelector('#manualShare').hidden, 'manual share fallback');
      await take('postcard-copy');
      await page.locator('#backToResult').tap();

      await page.locator('#next').tap();
      st = await state(page);
      await take('level2-goal');
      const lv2 = await levelNow(page);
      const wrong = lv2.nodes.findIndex(n => n.kind === 'paint' && n.arg !== lv2.want.c);
      await tap(page, st.nodes[wrong]);
      await tap(page, st.nodes[st.to]);
      await until(page, () => window.grapevineState().result === 'wrong', 'localized loss');
      await sleep(350);
      await take('loss');
      await go({ level: '3', hint: '0' });
      await page.locator('#play').tap();
      await take('level3-goal');

      await go({ level: '10', hint: '0' });
      await page.locator('#play').tap();
      st = await state(page);
      const swapRoute = solve(await levelNow(page)).best;
      await tap(page, st.nodes[swapRoute[1]]);
      await take('swap');
      for (const v of swapRoute.slice(2, 4)) await tap(page, st.nodes[v]);
      await take('swap-unchanged');

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await go({ hint: 'hand' });
      await page.locator('#play').tap();
      await until(page, () => !!document.querySelector('.kit-hint.on.still'), 'localized reduced-motion hint');
      await take('still-hint');
      await page.emulateMedia({ reducedMotion: 'no-preference' });

      await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('grapevine-save'));
        save.opened = 60;
        localStorage.setItem('grapevine-save', JSON.stringify(save));
      });
      await go({ hint: '0' });
      await take('unlocked-autumn');
      await page.locator('#tabs button').nth(1).tap();
      await take('unlocked-winter');
      await page.locator('#daily').tap();
      await take('daily-board');
      await finish(solve(await levelNow(page)).best, await state(page));
      await take('daily-win');
      await tickClear(page, `${lang} daily`);
      nextY['daily-win'] = Math.round((await page.locator('#next').boundingBox()).y);
      await page.locator('#share').tap();
      const daily = await page.evaluate(() => {
        const key = Object.keys(JSON.parse(localStorage.getItem('grapevine-save')).daily)[0];
        const date = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium' }).format(new Date(`${key}T12:00:00`));
        const card = document.querySelector('#cardPreview canvas');
        return { date, drawn: [...window.__grapevineDrawnText.get(card)], shareText: window.grapevineState().shareText };
      });
      const where = tables[lang].dailyDate.replace('{date}', daily.date);
      assert.ok(daily.drawn.includes(where) && daily.shareText.includes(where), 'daily date follows the chosen language');
      await take('daily-postcard');

      for (const [level, name] of [['40', 'two-row-win'], ['45', 'chapter-win'], ['60', 'campaign-win']]) {
        await go({ level, hint: '0' });
        await page.locator('#play').tap();
        await finish(solve(await levelNow(page)).best, await state(page));
        await take(name);
        nextY[name] = Math.round((await page.locator('#next').boundingBox()).y);
      }
      // The result card keeps Next at one height whatever sits above it (one or two strip rows, a chapter line, the week).
      const ys = Object.values(nextY);
      assert.ok(Math.max(...ys) - Math.min(...ys) <= 1, `${phone} ${lang}: Next at one height on every card (${JSON.stringify(nextY)})`);
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } });
      });
      await page.locator('#share').tap();
      await page.locator('#sendCard').tap();
      await until(page, () => !document.querySelector('#manualShare').hidden, 'manual copy from a long card');
      await take('campaign-postcard-copy');
      // Second cold play: "26. köye git" broke onto two lines beside a solved daily button on an iPhone 13.
      await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('grapevine-save'));
        save.opened = 26; save.best = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [i + 1, 3]));
        localStorage.setItem('grapevine-save', JSON.stringify(save));
      });
      await go({ hint: '0' });
      const start = await page.evaluate(() => {
        const box = document.querySelector('#play'), range = document.createRange(); range.selectNodeContents(box);
        return { text: box.textContent, daily: document.querySelector('#daily').textContent, lines: new Set([...range.getClientRects()].map(r => Math.round(r.top))).size, fits: box.scrollWidth <= box.clientWidth + 1 };
      });
      assert.ok(/26/.test(start.text) && /★/.test(start.daily), `${lang}: the menu shows village 26 beside a solved daily (${JSON.stringify(start)})`);
      assert.ok(start.lines === 1 && start.fits, `${phone} ${lang}: the start button is one line (${JSON.stringify(start)})`);
      await take('menu-26-daily-solved');

      // A tier override can still share its own postcard without claiming a daily score.
      const beforePractice = await page.evaluate(() => localStorage.getItem('grapevine-save'));
      await page.clock.setFixedTime(new Date(2026, 11, 12, 12));
      await go({ daily: '1', tier: '1', hint: '0' });
      await finish(solve(await levelNow(page)).best, await state(page));
      assert.equal(await page.evaluate(() => localStorage.getItem('grapevine-save')), beforePractice);
      assert.ok((await page.textContent('#doneLine')).includes(tables[lang].practice));
      assert.equal(await page.locator('#shareDay').isVisible(), false, 'practice offers no daily card');
      await assertTomorrow(page, false);
      assert.ok((await state(page)).shareText.includes(tables[lang].practice), 'the postcard names practice');
      assert.deepEqual(errors, [], `${lang}: page errors`);
    } finally {
      await context.close();
    }
  }
}

const only = process.argv[2];
let failed = 0;
for (const [phone, [engine, device]] of Object.entries(PHONES)) {
  if (only && only !== phone) continue;
  const browser = await engine.launch();
  const context = await browser.newContext({ ...device, locale: 'en-US' }), page = await context.newPage(), errors = [];
  context.labSent = [];
  await context.route('https://human.adamwhite.work/**', async route => {
    const req = route.request(), cors = { 'access-control-allow-origin': base, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'Content-Type' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    context.labSent.push(JSON.parse(gunzipSync(req.postDataBuffer()).toString()));
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: '{"ok":true}' });
  });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  try {
    await secondColdPlay(page);
    await boardFeedback(page);
    await hubRefresh(page);
    await moreVillages(page);
    await lateGame(page);
    await openItems(page);
    await menuAndReload(page);
    await polish(page);
    await run(page, phone);
    await firstHint(page);
    await chapters(page, phone);
    assert.deepEqual(errors, [], 'page errors');
    console.log(`ok   grapevine on ${phone}`);
  } catch (e) {
    failed++;
    console.log(`FAIL grapevine on ${phone}: ${e.message}`);
    if (errors.length) console.log('     ' + errors.join('\n     '));
    await shot(page, phone, 'fail').catch(() => {});
  }
  await context.close();
  const compact = { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
  const localePhone = phone === 'webkit' ? 'webkit-iphone13' : 'chromium-360x640';
  try {
    await localizedScreens(browser, phone === 'webkit' ? device : compact, localePhone);
    console.log(`ok   English and Turkish screens on ${localePhone}`);
  } catch (e) { failed++; console.log(`FAIL localized screens on ${localePhone}: ${e.message}`); }
  // The small phone: 360 x 640. The menu fits without sideways scroll; a nine-villager level fits on screen.
  if (phone === 'chromium') {
    const small = await browser.newContext({ ...compact, locale: 'en-US' });
    const p2 = await small.newPage(), errs = [];
    p2.on('pageerror', e => errs.push(String(e))); p2.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    try {
      await menuAndReload(p2);
      await p2.goto(`${base}/grapevine/?level=30`); await until(p2, () => window.grapevineState, 'state hook');
      assert.ok(await p2.evaluate(() => document.documentElement.scrollWidth <= 360), 'no sideways scroll');
      const play = await p2.locator('#play').boundingBox(); assert.ok(play.y + play.height <= 640, 'Play is on screen');
      await shot(p2, 'small', '1-menu');
      await p2.click('#play'); const st = await state(p2);
      assert.ok(st.nodes.every(n => n.x > 20 && n.x < 340 && n.y > 130 && n.y < 600), 'every villager on screen');
      await sleep(300); await shot(p2, 'small', '2-level30');
      // The parrot level, with the route past the parrot: its badge shows the change it copies.
      await p2.goto(`${base}/grapevine/?level=25`); await until(p2, () => window.grapevineState, 'state hook');
      await p2.click('#play'); const s25 = await state(p2), lv25 = await levelNow(p2), b25 = solve(lv25).best;
      await finger(p2, '#c', dragSteps(s25.nodes, b25.slice(0, -1), true));
      await sleep(300); await shot(p2, 'small', '3-level25-parrot');
      await p2.evaluate(() => localStorage.clear());
      await chapters(p2, 'small');
      assert.deepEqual(errs, []);
      console.log('ok   grapevine on chromium 360x640');
    } catch (e) { failed++; console.log(`FAIL grapevine on chromium 360x640: ${e.message}`); }
    await small.close();
    // Colour cues: every colour carries a mark, so the four stay apart for red-green colour blindness and in grey.
    // Draws tokens and painter badges with art.js, then simulates deuteranopia (the Machado 2009 matrix, full
    // severity, applied in linear RGB) and greyscale on the pixels, and compares every pair of colours.
    const cb = await browser.newContext({ viewport: { width: 420, height: 560 }, deviceScaleFactor: 2, locale: 'en-US' });
    const p4 = await cb.newPage(), errs4 = [];
    p4.on('pageerror', e => errs4.push(String(e))); p4.on('console', m => { if (m.type() === 'error') errs4.push(m.text()); });
    try {
      await p4.goto(`${base}/grapevine/`); await until(p4, () => window.grapevineState, 'state hook');
      const result = await p4.evaluate(async () => {
        const art = await import('./art.js');
        const S = 2, cell = 100;
        const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const enc = v => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
        const M = [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]];
        const views = {
          normal: (r, g, b) => [r, g, b],
          deuteranopia: (r, g, b) => { const L = [lin(r), lin(g), lin(b)]; return M.map(row => enc(Math.min(1, Math.max(0, row[0] * L[0] + row[1] * L[1] + row[2] * L[2])))); },
          grey: (r, g, b) => { const y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); const v = enc(y); return [v, v, v]; },
        };
        // one canvas per colour: a single circle token, the same for all four but the colour
        const one = c => {
          const cv = document.createElement('canvas'); cv.width = cv.height = cell * S; const g = cv.getContext('2d'); g.scale(S, S);
          g.fillStyle = '#3b2a5c'; g.fillRect(0, 0, cell, cell);
          art.token(g, { s: 0, c, n: 1 }, cell / 2, cell / 2, 40);
          return g.getImageData(0, 0, cv.width, cv.height).data;
        };
        const raw = [0, 1, 2, 3].map(one), out = {};
        for (const [name, f] of Object.entries(views)) {
          const imgs = raw.map(d => { const o = new Float32Array(d.length / 4 * 3); for (let i = 0, j = 0; i < d.length; i += 4, j += 3) { const v = f(d[i], d[i + 1], d[i + 2]); o[j] = v[0]; o[j + 1] = v[1]; o[j + 2] = v[2]; } return o; });
          // for each pair: the share of the coloured shape (radius 22 around the middle) whose colour differs
          // by more than 40 (of 255) in some channel
          const pairs = {}, side = cell * S, mid = side / 2, rad = 22 * S;
          for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
            let n = 0, all = 0; const A = imgs[a], B = imgs[b];
            for (let i = 0, k = 0; i < A.length; i += 3, k++) {
              if (Math.hypot(k % side - mid, Math.floor(k / side) - mid) > rad) continue;
              all++;
              if (Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])) > 40) n++;
            }
            pairs[`${a}-${b}`] = n / all;
          }
          out[name] = pairs;
        }
        // a sheet for the eye: tokens of each colour in four shapes and counts, and the painter badges, in three views
        const sheet = document.createElement('canvas'); const SW = 400, SH = 520;
        sheet.width = SW * S; sheet.height = SH * S; sheet.style.cssText = `position:fixed;left:10px;top:20px;width:${SW}px;height:${SH}px;z-index:99`;
        const sg = sheet.getContext('2d'); sg.scale(S, S); sg.fillStyle = '#3b2a5c'; sg.fillRect(0, 0, SW, SH);
        const drawSet = (g, y0) => {
          g.fillStyle = '#3b2a5c'; g.fillRect(0, y0, SW, 180);
          for (let c = 0; c < 4; c++) {
            const x = 50 + c * 100;
            art.token(g, { s: 0, c, n: 1 }, x - 22, y0 + 32, 22);
            art.token(g, { s: 3, c, n: 1 }, x + 22, y0 + 32, 22);
            art.token(g, { s: 2, c, n: 2 }, x - 22, y0 + 80, 22);
            art.token(g, { s: 1, c, n: 3 }, x + 22, y0 + 80, 22);
            art.badge(g, { kind: 'paint', arg: c }, x, y0 + 130, 60, 26);
          }
        };
        drawSet(sg, 0);
        const base = sg.getImageData(0, 0, SW * S, 160 * S);
        [['deuteranopia', 180], ['grey', 360]].forEach(([name, y0]) => {
          const d = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height);
          for (let i = 0; i < d.data.length; i += 4) { const v = views[name](d.data[i], d.data[i + 1], d.data[i + 2]); d.data[i] = v[0]; d.data[i + 1] = v[1]; d.data[i + 2] = v[2]; }
          sg.putImageData(d, 0, y0 * S);
        });
        sg.fillStyle = '#fff4dc'; sg.font = '12px sans-serif';
        sg.fillText('normal', 4, 156); sg.fillText('deuteranopia (simulated)', 4, 336); sg.fillText('greyscale', 4, 516);
        document.body.append(sheet);
        return out;
      });
      await sleep(100); await p4.screenshot({ path: join(SHOTS, 'colour-cues.png'), clip: { x: 10, y: 20, width: 400, height: 520 } });
      for (const view of ['deuteranopia', 'grey']) for (const [pair, share] of Object.entries(result[view]))
        assert.ok(share > 0.03, `${view}: colours ${pair} differ on ${(100 * share).toFixed(1)}% of a token's shape`);
      assert.deepEqual(errs4, []);
      const worst = view => Math.min(...Object.values(result[view])) * 100;
      console.log(`ok   grapevine colour cues: least different pair covers ${worst('deuteranopia').toFixed(1)}% of a token's shape under deuteranopia, ${worst('grey').toFixed(1)}% in grey`);
      colourReport = result;
    } catch (e) { failed++; console.log(`FAIL grapevine colour cues: ${e.message}`); }
    await cb.close();
    // Desktop: 1280 x 800 with a mouse. The menu fits, and level 1 is solved by a mouse drag.
    const desk = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
    const p3 = await desk.newPage(), errs3 = [];
    p3.on('pageerror', e => errs3.push(String(e))); p3.on('console', m => { if (m.type() === 'error') errs3.push(m.text()); });
    try {
      await p3.goto(`${base}/grapevine/?level=1`); await until(p3, () => window.grapevineState, 'state hook');
      await shot(p3, 'desktop', '1-menu');
      await p3.click('#play'); const sd = await state(p3), lvd = await levelNow(p3), route = solve(lvd).best;
      const at = v => sd.nodes[v];
      await p3.mouse.move(at(route[0]).x, at(route[0]).y); await p3.mouse.down();
      for (const v of route.slice(1)) await p3.mouse.move(at(v).x, at(v).y, { steps: 12 });
      await sleep(100); await shot(p3, 'desktop', '2-level1');
      await p3.mouse.up();
      await until(p3, () => window.grapevineState().result === 'won', 'desktop win');
      await until(p3, () => document.querySelector('#done').checkVisibility(), 'desktop result card');
      assert.equal((await cardSays(p3, '#done'))[0], '3 of 3 stars', 'the card says its stars');
      await p3.goto(`${base}/grapevine/?level=29`); await until(p3, () => window.grapevineState, 'state hook');
      await p3.click('#play'); const s29 = await state(p3);
      assert.ok(s29.nodes.every(n => Math.abs(n.x - 640) <= 300), 'the board stays a phone-wide column on desktop');
      await sleep(300); await shot(p3, 'desktop', '3-level29');
      for (const n of [45, 60]) { // the wide street in winter and in autumn
        await p3.goto(`${base}/grapevine/?level=${n}`); await until(p3, () => window.grapevineState, 'state hook');
        await p3.click('#play'); const sn = await state(p3);
        assert.ok(sn.nodes.every(q => Math.abs(q.x - 640) <= 300), `level ${n}: a phone-wide column`);
        await sleep(400); await shot(p3, 'desktop', `4-level${n}`);
      }
      // Keys only (kit/keys.js): Tab to Play and to the board; an arrow and Enter add a villager to the route.
      await p3.goto(`${base}/grapevine/?level=1`); await until(p3, () => window.grapevineState, 'state hook');
      await tabTo(p3, '#play'); await p3.keyboard.press('Enter'); await tabTo(p3, '#c', { back: true }); await keyShown(p3, '#c');
      const r0 = (await state(p3)).route.length;
      for (const k of ['ArrowRight', 'ArrowDown', 'ArrowUp', 'ArrowLeft']) { await p3.keyboard.press(k); await p3.keyboard.press('Enter'); if ((await state(p3)).route.length > r0) break; }
      assert.ok((await state(p3)).route.length > r0, 'an arrow and Enter add a villager to the route');
      // 2026-12-15 playtest: Enter on a villager earlier in the route cut the route without a word.
      { const was = (await state(p3)).route; for (const k of ['ArrowRight', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowUp', 'ArrowLeft']) { await p3.keyboard.press(k); await p3.keyboard.press('Enter'); assert.ok((await state(p3)).route.length >= was.length || (await state(p3)).sending, 'Enter never shortens the route'); if ((await state(p3)).sending) break; } }
      assert.deepEqual(errs3, []);
      console.log('ok   grapevine on chromium desktop 1280x800 (and by keys)');
    } catch (e) { failed++; console.log(`FAIL grapevine on chromium desktop: ${e.message}`); }
    await desk.close();
  }
  await browser.close();
}
server.close();
if (colourReport && process.env.VERBOSE) console.log(JSON.stringify(colourReport));
console.log(`screenshots in ${SHOTS}`);
console.log(`Turkish screenshots in ${WORD_SHOTS}`);
process.exit(failed ? 1 : 0);
