// Phone check for Harvest Morning: node experiments/harvest/check.mjs [webkit|chromium]
// ONLY=polish runs just the 2026-12-22 section (about a minute).
// Serves experiments/ on a free port and plays with real touch pointer events on WebKit (iPhone 13) and Chromium (Pixel 7).
// The finger is steered by the careful bot from brain.js, which reads the live rules state each animation frame;
// every move reaches the game as a PointerEvent on the canvas, so the page's own input code does the work.
// Fails on any page or console error. Screenshots go to $SHOTS (default /private/tmp/hub-harvest-scratch/check/).
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { answerLab } from '../kit/check/lab-record.mjs';
import assert from 'node:assert/strict';
import { assertTomorrow } from '../kit/check/tomorrow.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..');
const SHOTS = process.env.SHOTS || '/private/tmp/hub-harvest-scratch/check';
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
async function step(name, action) {
  try { return await action(); }
  catch (error) { throw new Error(name + ': ' + error.message, { cause: error }); }
}
async function until(page, fn, what, ms = 10000, arg) { try { await page.waitForFunction(fn, arg, { timeout: ms }); } catch { throw new Error(`timed out waiting for: ${what}`); } }
let cur = null;
const state = (page = cur) => page.evaluate(() => window.harvestState());

// A real tap on a point of the canvas.
const tap = (page, x, y, pointerType = 'touch') => page.evaluate(([x, y, pointerType]) => {
  const el = document.getElementById('c');
  for (const t of ['down', 'up']) el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 5, pointerType, isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true }));
}, [x, y, pointerType]);
const tapSlot = async (page, id) => { const st = await state(page), r = st.slots.find(q => q.id === id); assert.ok(r, `slot ${id} shown`); await tap(page, r.x + r.w / 2, r.y + r.h / 2); };

// Play with a finger steered by the careful bot until `stop` (a page-side predicate source) is true or the morning ends.
// Each animation frame: ask the bot where to go, then send a pointer down, move or up there (touch: aimed 34 px low,
// the way a thumb holds below the spot it wants). A blunt scythe is answered by tapping the Sharpen slot.
// `when` is a page-side test of harvestState() (source text, `st` in scope) that also ends the drive.
async function drive(page, { stopAt = null, ms = 60000, when = null } = {}) {
  await page.evaluate(async ([stopAt, ms, when]) => {
    const done = when ? new Function('st', `return ${when}`) : () => false;
    const { careful } = await import('/harvest/brain.js');
    const brain = careful(), el = document.getElementById('c'), t0 = performance.now();
    let down = false;
    const send = (type, x, y) => el.dispatchEvent(new PointerEvent('pointer' + type, { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    const inSlot = (st, x, y) => st.slots.some(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    let last = { x: 0, y: 0 };
    for (;;) {
      await new Promise(r => requestAnimationFrame(r));
      const st = window.harvestState(), s = window.harvestSim();
      if (st.screen !== 'play' || st.over || (stopAt !== null && st.t >= stopAt) || done(st) || performance.now() - t0 > ms) break;
      if (st.paused) continue;
      const out = brain(s), v = st.view;
      if (out && out.whet) {
        if (down) { send('up', last.x, last.y); down = false; }
        const w = st.slots.find(r => r.id === 'whet');
        if (w) for (const t of ['down', 'up']) el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 4, pointerType: 'touch', isPrimary: true, clientX: w.x + w.w / 2, clientY: w.y + w.h / 2, bubbles: true }));
        continue;
      }
      if (!out) { if (down) { send('up', last.x, last.y); down = false; } continue; }
      const x = v.ox + out.x * v.c, y = v.oy + out.y * v.c + v.lift;
      if (!down) {
        // put the thumb down just below the farmer (never on a neighbour), then slide to the goal
        const fx = v.ox + s.me.x * v.c, fy = v.oy + s.me.y * v.c + v.lift;
        const sy = inSlot(st, fx, fy) ? v.oy + s.me.y * v.c : fy;
        send('down', fx, sy); down = true;
      }
      send('move', x, y); last = { x, y };
    }
    if (down) send('up', last.x, last.y);
  }, [stopAt, ms, when]);
}
// A plain finger, no brain: press on the farmer, slide to a cell and hold until the page-side test `when` is true (or `ms`
// pass), then lift. The brain's first sheaf lies beside the cart and is unloaded in the same second, so a check that needs
// a part load early walks away from the cart first.
async function walkTo(page, cx, cy, when, ms = 15000) {
  return page.evaluate(async ([cx, cy, when, ms]) => {
    const done = new Function('st', `return ${when}`), el = document.getElementById('c'), t0 = performance.now();
    const send = (type, x, y) => el.dispatchEvent(new PointerEvent('pointer' + type, { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    let st = window.harvestState(); const v = st.view, x = v.ox + cx * v.c, y = v.oy + cy * v.c + v.lift;
    send('down', v.ox + st.me.x * v.c, v.oy + st.me.y * v.c + v.lift); send('move', x, y);
    for (;;) { await new Promise(r => requestAnimationFrame(r)); st = window.harvestState(); if (done(st) || st.over || st.screen !== 'play' || performance.now() - t0 > ms) break; send('move', x, y); }
    send('up', x, y);
    return { carryN: st.me.carryN, cart: st.cart, t: st.t };
  }, [cx, cy, when, ms]);
}
async function leave(page) { await page.click('#pause'); await page.click('#quit'); await sleep(300); }

async function open(browser, options) {
  const context = await browser.newContext(options), page = await context.newPage(), errors = [];
  await page.bringToFront();
  const lab = await answerLab(context, base);
  context.labSent = lab.sent;
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  lab.watchFailures(page, r => errors.push(`request failed: ${r.url()} (${r.failure()?.errorText})`));
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  cur = page;
  return { context, page, errors };
}
// The old fields go to harvest-save, the newer ones (more, bank, paid, tools, stable) to harvest-barn, as the game stores them.
const setSave = (page, blob) => page.evaluate(b => { const { more, bank, paid, tools, stable, ...old } = b; localStorage.setItem('harvest-save', JSON.stringify(old)); if (bank !== undefined) localStorage.setItem('harvest-barn', JSON.stringify({ v: 1, more, bank, paid, tools, stable })); else localStorage.removeItem('harvest-barn'); localStorage.setItem('hf-lab-send-localhost', '1'); }, blob);
const readSave = page => page.evaluate(() => ({ ...JSON.parse(localStorage.getItem('harvest-save')), ...JSON.parse(localStorage.getItem('harvest-barn') || '{}') }));
const blank = (n = 12) => Array(n).fill(0);

// Every new morning starts in the foreground and must produce a running frame before input checks.
async function startGame(page, selector = '#play') {
  await page.bringToFront();
  await page.click(selector);
  await until(page, () => { const st = window.harvestState(); return st.screen === 'play' && st.playing && !st.paused && st.t > 0.05; }, `first drawn game frame after ${selector}`);
}

// Reference requirement: an untouched field must contain visible golden ears, not bare soil.
async function visibleWheat(page) {
  await until(page, () => window.harvestState().t > 0.05, 'first drawn game frame');
  const result = await page.evaluate(() => {
    const st = window.harvestState(), cv = document.getElementById('c'), q = cv.getContext('2d'), scale = cv.width / st.view.W;
    const x = Math.ceil(st.view.ox * scale), y = Math.ceil(st.view.oy * scale), w = Math.floor(st.cols * st.view.c * scale), h = Math.floor(st.rows * st.view.c * scale / 4);
    const data = q.getImageData(x, y, w, h).data;
    let gold = 0;
    // Golden ears survive the darkest storm tint; soil, stubble and white canvas must fail.
    const isGold = (r, g, b) => r > 150 && g > 110 && r > 1.1 * g && r > 2.3 * b;
    for (let i = 0; i < data.length; i += 4) if (isGold(data[i], data[i + 1], data[i + 2])) gold++;
    return { gold, controls: [[240,194,79], [178,143,68], [160,131,67], [176,136,80], [216,182,114], [255,255,255]].map(rgb => isGold(...rgb)) };
  });
  assert.deepEqual(result.controls, [true, true, true, false, false, false], 'gold classifier accepts dry and storm ears, rejects soil, stubble and white');
  assert.ok(result.gold > 50, `standing field visibly contains golden wheat (${result.gold} pixels)`);
}

async function firstMorning(page, phone, labSent) {
  await page.goto(`${base}/harvest/?seed=7`);
  await page.evaluate(() => localStorage.setItem('hf-lab-send-localhost', '1'));
  await page.reload();
  await until(page, () => window.harvestState && window.harvestState().screen === 'menu', 'menu');
  assert.match(await page.textContent('#menu'), /Play is recorded for the game lab/, 'lab notice on the menu');
  assert.ok(!(await page.isVisible('#daily')), 'a first visit shows only Play');
  assert.match(await page.innerText('#menu'), /Hold and drag to move/, 'the phone menu explains dragging');
  assert.doesNotMatch(await page.innerText('#menu'), /Mouse/i, 'no mouse instructions on a phone');
  await sleep(300);
  await page.screenshot({ path: join(SHOTS, `${phone}-1-menu.png`) });

  // Field 1: wait without touching; the ghost finger shows how to hold and move.
  await page.bringToFront();
  await startGame(page);
  let st = await state();
  assert.ok(st.playing && st.screen === 'play' && st.level === 1, 'Play starts field 1');
  assert.equal(st.settings.pace, 'steady', 'Steady remains the default');
  assert.equal(await page.innerText('#carry'), 'Load 0/3', 'a new player sees the carry limit before cutting');
  await until(page, () => window.harvestState().hint, 'the hold-and-move hint after 3 s idle', 6000);
  await visibleWheat(page);
  await page.screenshot({ path: join(SHOTS, `${phone}-2-hint.png`) });
  // A touch ends the hint for good.
  await drive(page, { stopAt: (await state()).t + 1.5 });
  st = await state();
  assert.ok(!st.hint && await page.evaluate(() => localStorage.getItem('harvest:hint')) === '1', 'touching ends the hint and remembers it');

  // Mid-play: cutting, a sheaf on the back.
  await drive(page, { stopAt: 9 });
  st = await state();
  assert.ok(st.cart > 0 || st.me.carryN > 0, `grain gathered by touch (cart ${st.cart}, carrying ${st.me.carryN})`);
  await page.screenshot({ path: join(SHOTS, `${phone}-3-mid.png`) });
  const t0 = st.t;

  // Pause freezes the morning; Keep going resumes; losing focus pauses; P resumes.
  await page.click('#pause');
  st = await state(); assert.ok(st.paused && (await page.isVisible('#paused')), 'pause button pauses');
  assert.match(await page.textContent('#stopGain'), /Stopping now adds (nothing to the barn: \d+ more grain|\d+ to the barn)/, 'the pause card says what Stop here pays the barn');
  await sleep(300); assert.equal((await state()).t, st.t, 'time stands still while paused');
  await page.click('#resume');
  await until(page, t => window.harvestState().t > t, 'time moves after resume', 3000, st.t);
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  assert.ok((await state()).paused, 'losing focus pauses');
  await page.keyboard.press('p');
  assert.ok(!(await state()).paused, 'P resumes');
  assert.ok((await state()).t >= t0);

  await drive(page, { ms: 90000 });
  await until(page, () => window.harvestState().screen === 'end', 'end card', 8000);
  st = await state();
  assert.ok(st.result.passed && st.result.stars >= 1, `field 1 passed by touch: kept ${st.result.kept}, ${st.result.stars} stars, in ${st.t.toFixed(0)} s`);
  console.log(`     ${phone}: field 1 by touch kept ${st.result.kept} (${st.result.stars} stars, ${st.result.why}) in ${st.t.toFixed(0)} s`);
  await assertTomorrow(page, false);
  await sleep(1400); // the stars come in one by one
  await page.screenshot({ path: join(SHOTS, `${phone}-4-end.png`) });
  assert.ok(await page.isVisible('#next'), 'Next field offered after a win');
  assert.equal(st.stars[0], st.result.stars, 'stars saved');

  // The save survives a reload, and the menu now offers the next field and today's field.
  const blob = await page.evaluate(() => localStorage.getItem('harvest-save'));
  await page.reload();
  await until(page, () => window.harvestState && window.harvestState().screen === 'menu', 'menu after reload');
  assert.equal(await page.evaluate(() => localStorage.getItem('harvest-save')), blob, 'save unchanged by a reload');
  assert.match(await page.textContent('#play'), /Day 2/, 'Play goes on to day 2');
  assert.ok(await page.isVisible('#daily'), "today's field offered after the first win");
  await sleep(300);
  const runs = labSent.filter(r => r.game === 'harvest' && r.kind === 'run' && r.data.outcome === 'won');
  assert.equal(runs.length, 1, 'the finished morning sent once to the lab');
  assert.ok(runs[0].data.summary.kept === st.result.kept && ['rain', 'cleared'].includes(runs[0].data.summary.why), 'lab summary has the kept grain and how the morning ended');
  assert.ok(['pace', 'aim', 'look', 'shake'].every(k => k in runs[0].data.start), 'the settings are recorded at the start of the run');
  assert.equal(st.bank, st.result.kept, "a passed morning's grain goes to the barn");
  assert.ok(st.fx.includes('cut') && st.fx.includes('pick') && st.fx.includes('drop') && st.fx.includes('storm'), `cutting, bundling, the cart and the storm each answer with sound and motion (${[...new Set(st.fx)].join(' ')})`);

  // The market: the barn's grain buys a first tool; the purchase is saved.
  await step('Open the market after day one', () => page.click('#barn1'));
  assert.ok(await page.isVisible('#market'), 'the market opens from the menu');
  assert.equal(await page.locator('#stalls .stall').count(), 5, 'five tools on the stalls');
  await sleep(250);
  await page.screenshot({ path: join(SHOTS, `${phone}-4b-market.png`) });
  const ox = page.locator('#stalls .stall[data-tool="ox"] button');
  const boots = page.locator('#stalls .stall[data-tool="boots"] button');
  const opacity = button => button.evaluate(b => Number(getComputedStyle(b).opacity));
  assert.ok(await opacity(ox) < await opacity(boots), 'the unaffordable ox is faded');
  assert.equal(await ox.locator('small').innerText(), `${80 - st.bank} more`);
  await step('Try to buy the ox with too little grain', () => ox.click());
  assert.equal((await state()).bank, st.bank, 'a tool that costs more than the barn holds is not sold');
  assert.ok(!(await state()).tools.ox, 'and is not owned');
  await step('Buy boots for 20 grain', () => boots.click());
  let shop = await state();
  assert.equal(await ox.locator('small').innerText(), `${80 - shop.bank} more`, 'the shortfall updates after a purchase');
  assert.ok(shop.tools.boots === 1 && shop.bank === st.bank - 20, `boots bought for 20 (barn ${st.bank} to ${shop.bank})`);
  assert.equal((await readSave(page)).tools.boots, 1, 'the tool is saved');
  await step('Leave the market after buying boots', () => page.click('#marketBack'));

  // Options: language and settings. Turkish on every card; the choice is remembered; back to English.
  await page.click('#options1');
  await page.click('#language');
  assert.equal((await state()).lang, 'tr', 'the language button switches to Turkish');
  assert.match(await page.textContent('#options'), /Ayarlar/, 'the options card is in Turkish');
  assert.ok(!(await page.isVisible('#paceNote')), 'from the menu the pace note is hidden');
  assert.equal(await page.innerText('#settings [data-value="gentle"]'), 'Yavaş', 'the slower pace is offered in Turkish');
  await page.click('#settings [data-setting="pace"] button[data-value="calm"]');
  await page.click('#settings [data-setting="look"] button[data-value="dusk"]');
  assert.deepEqual([(await state()).settings.pace, (await state()).settings.look], ['calm', 'dusk'], 'settings change');
  await sleep(250);
  await page.screenshot({ path: join(SHOTS, `${phone}-4c-options-tr.png`) });
  await page.click('#optionsBack');
  assert.match(await page.textContent('#play'), /2\. gün/, 'the menu is in Turkish');
  await startGame(page);
  shop = await state();
  assert.ok(shop.time > 14 * 1.2, `the calm pace gives a longer morning (${shop.time} s before the rain)`);
  await sleep(900);
  await page.screenshot({ path: join(SHOTS, `${phone}-4d-day2-dusk-tr.png`) });
  await page.click('#pause');
  assert.match(await page.textContent('#paused'), /Devam|Sürdür|Dur/, 'the pause card is in Turkish');
  await page.click('#options2');
  assert.ok(await page.isVisible('#paceNote'), 'from the pause card the options say a new pace starts next morning');
  assert.match(await page.textContent('#paceNote'), /sabah/, 'and say it in Turkish');
  await sleep(250);
  await page.screenshot({ path: join(SHOTS, `${phone}-4e-options-paused-tr.png`) });
  await page.click('#settings [data-setting="pace"] button[data-value="steady"]');
  await page.click('#settings [data-setting="look"] button[data-value="morning"]');
  await page.click('#language');
  assert.equal((await state()).lang, 'en', 'back to English');
  await page.click('#optionsBack');
  assert.ok((await state()).paused && await page.isVisible('#paused'), 'options opened from the pause card return to it');
  await page.click('#quit'); await sleep(300);

  // One tap restarts: the field picker, then field 1 again.
  await page.click('#fields');
  assert.equal(await page.locator('#grid button:not([disabled])').count(), 2, 'fields 1 and 2 open, the rest locked');
  await startGame(page, '#grid button[data-level="1"]');
  assert.equal((await state()).level, 1, 'field 1 from the picker');
  await leave(page);
}

// Field 3: hire the strong one by a real tap, work a little, then stop early and see the ledger.
async function hiring(browser, device, phone) {
  const { context, page, errors } = await open(browser, { ...device });
  await page.goto(`${base}/harvest/?level=3&seed=5`);
  await setSave(page, { v: 1, stars: [3, 3, ...blank(10)], best: blank() });
  await page.evaluate(() => localStorage.setItem('harvest:hint', '1'));
  await page.reload();
  await startGame(page);
  let st = await state();
  assert.equal(st.level, 3);
  assert.ok(st.minTouch >= 48, `smallest neighbour slot ${st.minTouch?.toFixed(0)} px`);
  await sleep(800);
  await tapSlot(page, 'strong');
  st = await state();
  assert.ok(st.helpers.strong.hired, 'a tap hires the strong one');
  await tapSlot(page, 'strong');
  assert.ok((await state()).helpers.strong.hired, 'a quick second tap does not send him home');
  await drive(page, { stopAt: 12 });
  // Standing still: after 5 s the neighbours stop and the game says so; moving again puts them back to work.
  await until(page, () => window.harvestSim().lazy, 'the neighbours stop when the farmer stands still', 9000);
  assert.ok((await state()).fx.includes('lazy'), 'standing still is answered with a cue');
  await sleep(300);
  await page.screenshot({ path: join(SHOTS, `${phone}-5a-lazy.png`) });
  await drive(page, { stopAt: 25 });
  assert.ok(!(await page.evaluate(() => window.harvestSim().lazy)), 'moving puts the neighbours back to work');
  await page.screenshot({ path: join(SHOTS, `${phone}-5-hired.png`) });
  await page.click('#pause');
  await page.click('#stopHere');
  await until(page, () => window.harvestState().screen === 'end', 'end card after Stop here', 6000);
  st = await state();
  assert.equal(st.result.why, 'stopped');
  assert.ok(st.result.each.strong > 0 && st.result.each.strong < 18, `the strong one paid for part of a morning: ${st.result.each.strong}`);
  assert.equal(st.result.kept, Math.max(0, st.result.cart - st.result.pay + st.result.bonus), 'kept = cart - pay + bonus');
  assert.match(await page.textContent('#ledger'), /Strong one/, 'the ledger names the strong one');
  await sleep(1200);
  await page.screenshot({ path: join(SHOTS, `${phone}-6-stopped.png`) });
  await startGame(page, '#again');
  assert.equal((await state()).level, 3, 'one tap plays again');
  await leave(page);
  await sleep(300);
  assert.ok(context.labSent.some(r => r.game === 'harvest' && r.kind === 'run' && (r.data.outcome === 'stopped' || r.data.summary?.why === 'stopped') && r.data.events.some(e => e.type === 'hire')), 'the stopped morning and the hire sent to the lab');
  assert.deepEqual(errors, [], 'page errors on field 3');
  await context.close();
}

// Today's field: the same field for everyone on a date, the device best, the device board.
async function today(browser, device, phone) {
  const { context, page, errors } = await open(browser, { ...device });
  await page.goto(`${base}/harvest/?date=2026-11-20&time=25`);
  await setSave(page, { v: 1, stars: [2, ...blank(11)], best: blank(), daily: { '2026-11-19': 40, junk: 'x' }, board: [{ d: '2026-11-19', k: 40, n: 1 }] });
  await page.evaluate(() => localStorage.setItem('harvest:hint', '1'));
  await page.reload();
  await startGame(page, '#daily');
  const a = await state(), dig = await page.evaluate(() => { const s = window.harvestSim(); return [s.cols, s.rows, Array.from(s.st, v => v ? 1 : 0).join('') + Array.from(s.gold).join('')]; });
  assert.ok(a.daily && a.today === '2026-11-20', "today's field starts");
  await leave(page);
  await startGame(page, '#daily');
  assert.deepEqual(await page.evaluate(() => { const s = window.harvestSim(); return [s.cols, s.rows, Array.from(s.st, v => v ? 1 : 0).join('') + Array.from(s.gold).join('')]; }), dig, 'the same date gives the same field');
  await sleep(2600);
  await page.screenshot({ path: join(SHOTS, `${phone}-7-today.png`) });
  await drive(page, { ms: 60000 });
  await until(page, () => window.harvestState().screen === 'end', "today's end card", 10000);
  const end = await state();
  assert.equal(end.dailyBest, Math.max(end.result.kept, 0), "today's best saved");
  assert.equal(end.board.length, 2, 'the board holds the old and the new morning');
  assert.match(await page.textContent('#end'), /Today's field/);
  await assertTomorrow(page, true);
  await sleep(500);
  await page.screenshot({ path: join(SHOTS, `${phone}-8-today-end.png`) });
  await page.click('#toMenu');
  assert.match(await page.textContent('#menuLine'), new RegExp(`today's best ${end.dailyBest}`), "the menu shows today's best");
  const saved = (await readSave(page));
  assert.deepEqual(Object.keys(saved.daily).sort(), ['2026-11-19', '2026-11-20'], 'a bad daily entry is dropped');
  await page.goto(`${base}/harvest/?date=2026-11-21`);
  await startGame(page, '#daily');
  assert.notDeepEqual(await page.evaluate(() => { const s = window.harvestSim(); return [s.cols, s.rows, Array.from(s.st, v => v ? 1 : 0).join('') + Array.from(s.gold).join('')]; }), dig, 'another date gives another field');
  await leave(page);
  assert.deepEqual(errors, [], "page errors on today's field");
  await context.close();
}

// Leave wheat standing through a short morning: rain must visibly reach it on both phones.
async function rain(browser, device, phone, reducedMotion = 'no-preference') {
  const { context, page, errors } = await open(browser, { ...device, reducedMotion });
  await page.goto(`${base}/harvest/?seed=7&time=3&hint=0`);
  await page.bringToFront();
  await startGame(page);
  await visibleWheat(page);
  await until(page, () => { const v = window.harvestState(); return v.t >= v.time + 2.5; }, 'rain crossing standing wheat');
  // Freeze the view before screenshot encoding can let the front cross another column.
  await page.click('#pause');
  await page.locator('#paused').evaluate(el => { el.style.visibility = 'hidden'; });
  const st = await state();
  assert.ok(st.rainWheat >= 5, `standing wheat keeps visible soaked stalks (${st.rainWheat} cells)`);
  const wet = await page.evaluate(() => { const s = window.harvestSim(); return { front: s.front, soaked: s.stats.soaked, standing: Array.from(s.st).filter(v => v === 1).length }; });
  assert.ok(wet.front >= 0 && wet.front < st.lines - 1 && wet.soaked >= st.rainWheat && wet.standing > 0, 'rain has wet wheat behind it and standing wheat ahead');
  await page.screenshot({ path: join(SHOTS, `${phone}-rain${reducedMotion === 'reduce' ? '-reduced' : ''}.png`) });
  console.log(`     ${phone}: rain reached ${st.rainWheat} standing cells, ${wet.standing} still standing${reducedMotion === 'reduce' ? ' (reduced motion)' : ''}`);
  await page.keyboard.press('Escape');
  await until(page, () => window.harvestState().screen === 'end', 'untouched day 1 ends after the rain');
  assert.deepEqual(await page.locator('#ledger tr').filter({ hasText: 'Lost to rain' }).locator('td').allTextContents(), ['Lost to rain', '30'], 'rain alone took all 30 grain');
  assert.doesNotMatch(await page.textContent('#ledger'), /crow/i, 'there are no crows on day 1');
  assert.equal(await page.innerText('#barn2'), 'Market · 0 grain', 'the balance names its unit');
  assert.match(await page.textContent('#endLine'), /12.*star.*grain.*tools/, 'the first star banks grain for tools');
  assert.deepEqual(errors, [], 'page errors during rain');
  await context.close();
}

// 320 x 568: day 12, every slot, nothing too small.
async function small(browser) {
  const { context, page, errors } = await open(browser, { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(`${base}/harvest/?level=12&seed=4`);
  await setSave(page, { v: 1, stars: [...Array(11).fill(1), 0], best: blank() });
  await page.evaluate(() => localStorage.setItem('harvest:hint', '1'));
  await page.reload();
  await page.screenshot({ path: join(SHOTS, 'small-320-menu.png') });
  await startGame(page);
  await drive(page, { stopAt: 12 });
  const st = await state();
  assert.equal(st.slots.length, 5, 'four neighbours and the whetstone');
  assert.ok(st.minTouch >= 48, `320 px wide: smallest slot ${st.minTouch.toFixed(0)} px`);
  const fieldBottom = st.view.oy + (st.rows + 1.7) * st.view.c;
  assert.ok(fieldBottom <= st.view.vergeTop + 1, `the lane ends above the verge (${fieldBottom.toFixed(0)} <= ${st.view.vergeTop.toFixed(0)})`);
  assert.ok(st.view.ox >= 0 && st.view.ox + st.cols * st.view.c <= 320, 'the field fits the width');
  await page.screenshot({ path: join(SHOTS, 'small-320-day12.png') });
  // Turning the phone mid-morning: the field is laid out again inside the new screen, and play goes on.
  await page.setViewportSize({ width: 568, height: 320 });
  await until(page, () => window.harvestState().view.W === 568, 'the view follows the turned phone', 4000);
  let turned = await state();
  assert.ok(turned.view.ox >= 0 && turned.view.ox + turned.cols * turned.view.c <= 568 && turned.view.oy + (turned.rows + 1.7) * turned.view.c <= turned.view.vergeTop + 1, 'turned sideways the whole field and the lane are on screen above the neighbours');
  await page.screenshot({ path: join(SHOTS, 'small-turned.png') });
  await page.setViewportSize({ width: 320, height: 568 });
  await until(page, () => window.harvestState().view.W === 320, 'and back', 4000);
  const t1 = (await state()).t;
  if ((await state()).paused) await page.click('#resume');
  await drive(page, { stopAt: t1 + 2 });
  assert.ok((await state()).t > t1 + 1, 'play goes on after turning back');
  await leave(page);
  assert.deepEqual(errors, [], 'page errors on the small screen');
  await context.close();
}

// Desktop: mouse to hold and move, keys to walk, 1 to hire, Space to sharpen, Escape to pause.
async function desktop(browser) {
  const { context, page, errors } = await open(browser, { viewport: { width: 1280, height: 720 } });
  await page.goto(`${base}/harvest/?level=3&seed=2`);
  await setSave(page, { v: 1, stars: [1, 1, ...blank(10)], best: blank() });
  await page.reload();
  assert.ok(await page.isVisible('.desk'), 'the keys line shows on desktop');
  await page.bringToFront();
  await startGame(page);
  await until(page, () => window.harvestState().t > 0.05, 'desktop first drawn game frame');
  let st = await state();
  const v = st.view, me0 = st.me;
  await page.mouse.move(v.ox + me0.x * v.c, v.oy + me0.y * v.c);
  await page.mouse.down();
  await page.mouse.move(v.ox + (me0.x - 2) * v.c, v.oy + (me0.y - 3) * v.c, { steps: 5 });
  // The rule advances in fixed simulation steps; host rendering load must not shorten the held input.
  await until(page, t => window.harvestState().t >= t + 0.9, '0.9 game seconds with the mouse held', 10000, st.t);
  await page.mouse.up();
  st = await state();
  assert.ok(st.me.y < me0.y - 1, `mouse drag moves the farmer (${me0.y.toFixed(1)} to ${st.me.y.toFixed(1)})`);
  const y1 = st.me.x;
  await page.keyboard.down('ArrowRight');
  await until(page, t => window.harvestState().t >= t + 0.7, '0.7 game seconds with the arrow held', 10000, st.t);
  await page.keyboard.up('ArrowRight');
  assert.ok((await state()).me.x > y1 + 0.8, 'the arrow key walks right');
  await page.keyboard.press('1');
  assert.ok((await state()).helpers.strong.hired, 'key 1 hires the first neighbour');
  await page.keyboard.press('Escape');
  assert.ok((await state()).paused, 'Escape pauses');
  await page.keyboard.press('Escape');
  assert.ok(!(await state()).paused, 'Escape resumes');
  await page.screenshot({ path: join(SHOTS, 'desktop.png') });
  await leave(page);
  assert.deepEqual(errors, [], 'page errors on desktop');
  await context.close();
}

// A returning player: an old save (before the barn) keeps its stars and bests and gets a barn worth its best mornings;
// days after twelve live in their own field of the save; the way back to the small games shows only when asked for.
async function returning(browser, device, phone) {
  const { context, page, errors } = await open(browser, { ...device });
  const old = { v: 1, sound: true, stars: [3, 2, 1, ...blank(9)], best: [26, 40, 37, ...blank(9)], runs: 7, daily: { '2026-11-19': 40 }, board: [{ d: '2026-11-19', k: 40, n: 1 }] };
  await page.goto(`${base}/harvest/`);
  await setSave(page, old);
  await page.evaluate(() => localStorage.setItem('harvest:hint', '1'));
  await page.reload();
  await until(page, () => window.harvestState && window.harvestState().screen === 'menu', 'menu for a returning player');
  let st = await state();
  assert.deepEqual([st.stars, st.best, st.runs, st.board], [old.stars, old.best, old.runs, old.board], 'the old save loads as it was');
  assert.equal(st.bank, 103, 'the barn starts with the best of each passed morning');
  assert.equal(st.unlocked, 4, 'the next day is day 4');
  assert.match(await page.textContent('#play'), /Day 4/);
  assert.equal(await page.locator('.kit-home-small').count(), 0, 'no way-back link unless the player came from the small games');
  assert.equal(await page.locator('#menu .kit-home-hub').count(), 1, 'opened directly: the menu links on to the other games');
  // Days after twelve.
  const far = { ...old, stars: Array(12).fill(1), best: Array(12).fill(30), more: { stars: { 13: 2 }, best: { 13: 80 } }, bank: 500, paid: {}, tools: { boots: 4, straps: 3, glass: 3, tarp: 1, ox: 1 } };
  await setSave(page, far);
  await page.goto(`${base}/harvest/?from=small&seed=3`);
  await until(page, () => window.harvestState && window.harvestState().screen === 'menu', 'menu on day 14');
  st = await state();
  assert.ok(st.unlocked === 14 && st.stars.length === 12 && st.best.length === 12, 'days after twelve do not grow the old lists');
  assert.match(await page.textContent('#play'), /Day 14/);
  assert.ok(await page.isVisible('#menu .kit-home'), 'opened from the small games: the way back shows on the menu');
  assert.match(await page.getAttribute('#menu .kit-home', 'href'), /^\/small\//);
  await page.click('#fields');
  assert.equal(await page.locator('#grid button').count(), 14, 'the day picker grows with the season');
  await page.screenshot({ path: join(SHOTS, `${phone}-9-days.png`) });
  await page.click('#levelsBack');
  await page.click('#barn1');
  assert.equal(await page.locator('#stalls button:disabled').count(), 4, 'every tool owned: nothing left to buy (the ox button stays, to rest it)');
  await page.click('#stalls .stall[data-tool="ox"] button');
  assert.match(await page.textContent('#stalls .stall[data-tool="ox"] button'), /In the stable/, 'an owned ox can be left in the stable');
  assert.equal((await readSave(page)).stable, true, 'and that is saved');
  await page.click('#stalls .stall[data-tool="ox"] button');
  assert.match(await page.textContent('#stalls .stall[data-tool="ox"] button'), /In harness/, 'and put back to work');
  await page.screenshot({ path: join(SHOTS, `${phone}-9b-market-full.png`) });
  await page.click('#marketBack');
  await startGame(page);
  st = await state();
  assert.ok(st.day === 14 && st.cols <= 10 && st.view.ox >= 0, 'day 14 starts and fits');
  await drive(page, { ms: 150000 });
  await until(page, () => window.harvestState().screen === 'end', 'day 14 end card', 10000);
  st = await state();
  console.log(`     ${phone}: day 14 with every tool kept ${st.result.kept} of ${st.result.value} (${st.result.stars} stars) in ${st.t.toFixed(0)} s`);
  await sleep(1200);
  await page.screenshot({ path: join(SHOTS, `${phone}-9c-day14-end.png`) });
  assert.ok(await page.isVisible('#end .kit-home'), 'the way back shows on the end card');
  const saved = (await readSave(page));
  assert.ok(saved.stars.length === 12 && saved.best.length === 12 && saved.more.stars[13] === 2, 'the save keeps its shape');
  assert.deepEqual(Object.keys(JSON.parse(await page.evaluate(() => localStorage.getItem('harvest-save')))).sort(), ['best', 'board', 'daily', 'runs', 'sound', 'stars', 'v'], 'harvest-save holds only the fields it always had; the rest is in harvest-barn');
  if (st.result.passed) assert.ok(saved.more.stars[14] === st.result.stars && saved.more.best[14] === st.result.kept && saved.bank === 500 + st.result.kept, 'day 14 is saved beside the old lists and paid into the barn');
  else assert.ok(!saved.more.stars[14] && saved.bank === 500, 'a failed morning pays nothing');
  const hub = JSON.parse(await page.evaluate(() => localStorage.getItem('hub:results')) || '{}');
  assert.ok(hub.harvest?.runs >= 1 && (hub.harvest.wins >= 1) === st.result.passed, 'the small games home hears how the run ended');
  assert.deepEqual(errors, [], 'page errors for a returning player');
  await context.close();
}

// Leaving through Pause and Menu in the moment after the morning has ended must not throw the morning away.
async function leaveAtTheEnd(browser, device) {
  const { context, page, errors } = await open(browser, { ...device });
  await page.goto(`${base}/harvest/?seed=7&hint=0`);
  await page.evaluate(() => { localStorage.setItem('harvest:hint', '1'); localStorage.setItem('hf-lab-send-localhost', '1'); });
  await page.reload();
  await startGame(page);
  await drive(page, { ms: 90000 });
  await page.click('#pause');
  assert.ok((await state()).over && (await state()).screen === 'paused', 'paused in the moment after the end');
  const kept = (await state()).result.kept;
  await page.click('#quit');
  const st = await state();
  assert.ok(st.screen === 'menu' && st.stars[0] >= 1 && st.best[0] === kept && st.bank === kept, `the finished morning is saved before leaving (kept ${kept}, barn ${st.bank})`);
  await sleep(300);
  assert.equal(context.labSent.filter(r => r.kind === 'run' && r.data.outcome === 'won').length, 1, 'and reported once as won');
  assert.deepEqual(errors, [], 'page errors when leaving at the end');
  await context.close();
}

// 2026-12-02: a legacy star count above three, Sound switched in a tab opened earlier, held hire and pause keys, and the
// page left during the win celebration.
// A menu left open over 00:00 UTC: the daily it starts is the new day's, and Again after it keeps that day.
async function overMidnight(browser, device) {
  const { context, page, errors } = await open(browser, { ...device });
  cur = page;
  await page.clock.setFixedTime('2026-12-20T23:59:00Z');
  await page.goto(`${base}/harvest/`);
  await setSave(page, { v: 1, stars: [3, ...blank(11)], best: blank(), daily: { '2026-12-20': 41 }, board: [] });
  await page.evaluate(() => localStorage.setItem('harvest:hint', '1'));
  await page.reload();
  await until(page, () => /41/.test(document.querySelector('#menuLine')?.textContent ?? ''), "the menu shows today's best");
  await page.clock.setFixedTime('2026-12-21T00:01:00Z');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.doesNotMatch(await page.textContent('#menuLine'), /41/, "yesterday's best is not today's");
  await page.clock.setFixedTime('2026-12-22T00:01:00Z'); // and with no event at all
  await startGame(page, '#daily');
  const st = await state();
  assert.ok(st.daily && st.today === '2026-12-22', `the daily after midnight is the new day's (${st.today})`);
  assert.deepEqual(errors, [], 'page errors over midnight');
  await context.close();
}

async function staleTabAndKeys(browser, device) {
  const { context, page, errors } = await open(browser, { ...device });
  cur = page;
  await page.goto(`${base}/harvest/`);
  await setSave(page, { v: 1, sound: true, stars: [4, ...blank(11)], best: [30, ...blank(11)], runs: 1, daily: {}, board: [] });
  await page.evaluate(() => localStorage.setItem('harvest:hint', '1'));
  await page.reload();
  await until(page, () => window.harvestState?.().screen === 'menu', 'menu with a legacy four-star count');
  assert.equal((await state()).stars[0], 3, 'a legacy star count above three loads as three');
  await page.click('#fields');
  await until(page, () => window.harvestState().screen === 'levels', 'the Days screen opens with a legacy four-star count');
  await page.click('#levelsBack');
  // Another tab finishes day 2 and banks its grain; this tab, opened earlier, then switches Sound off.
  await page.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('harvest-save')); o.stars[1] = 2; o.best[1] = 26; o.runs = 2;
    localStorage.setItem('harvest-save', JSON.stringify(o));
    localStorage.setItem('harvest-barn', JSON.stringify({ v: 1, more: { stars: {}, best: {} }, bank: 56, paid: { 1: 30, 2: 26 }, tools: {}, stable: false }));
  });
  await page.click('#sound1');
  const kept = await readSave(page);
  assert.ok(kept.sound === false && kept.stars[1] === 2 && kept.runs === 2 && kept.bank === 56, `Sound in an older tab keeps the other tab's morning: ${JSON.stringify(kept)}`);
  // A held number key hires once and does not send the helper home on its key repeat; a held P stays paused.
  await page.goto(`${base}/harvest/?level=3&seed=5`);
  await setSave(page, { v: 1, stars: [3, 3, ...blank(10)], best: blank() });
  await page.reload();
  await startGame(page);
  await sleep(800);
  const key = String((await state()).slots.filter(r => r.id !== 'whet').findIndex(r => r.id === 'strong') + 1);
  const press = (k, repeat) => page.evaluate(([k, repeat]) => dispatchEvent(new KeyboardEvent('keydown', { key: k, repeat, bubbles: true })), [k, repeat]);
  await press(key, false);
  assert.ok((await state()).helpers.strong.hired, 'the number key hires the strong one');
  await sleep(1100);
  await press(key, true);
  assert.ok((await state()).helpers.strong.hired, 'its key repeat a second later does not send them home');
  await press('p', false);
  await press('p', true);
  assert.ok((await state()).paused, 'a held P stays paused');
  await press('p', false);
  assert.ok(!(await state()).paused, 'a second press of P resumes');
  // The page is left during the celebration: the morning is saved, not lost with the tab.
  await page.goto(`${base}/harvest/?seed=7&hint=0`);
  await setSave(page, { v: 1, stars: blank(), best: blank() });
  await page.reload();
  await startGame(page);
  await drive(page, { ms: 90000 });
  const end = await state();
  assert.ok(end.over && end.result.passed && end.stars[0] === 0, 'the morning is won and still in its celebration');
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  const left = await readSave(page);
  assert.ok(left.stars[0] === end.result.stars && left.runs === 1, `leaving in the celebration saves the morning: ${JSON.stringify(left.stars)}`);
  assert.deepEqual(errors, [], 'page errors for a stale tab and held keys');
  await context.close();
}

// A tablet (768 x 1024): the field and the cards fit and are not stretched off screen.
async function tablet(browser) {
  const { context, page, errors } = await open(browser, { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(`${base}/harvest/?level=9&seed=4`);
  await setSave(page, { v: 1, stars: [...Array(8).fill(1), ...blank(4)], best: blank() });
  await page.evaluate(() => localStorage.setItem('harvest:hint', '1'));
  await page.reload();
  await startGame(page);
  await drive(page, { stopAt: 10 });
  const st = await state();
  assert.ok(st.view.ox >= 0 && st.view.ox + st.cols * st.view.c <= 768 && st.view.oy + st.rows * st.view.c <= st.view.vergeTop + 1, 'the field fits a tablet');
  assert.ok(st.cart > 0 || st.me.carryN > 0, 'play works by touch on a tablet');
  await page.screenshot({ path: join(SHOTS, 'tablet-day9.png') });
  await leave(page);
  assert.deepEqual(errors, [], 'page errors on a tablet');
  await context.close();
}

// 2026-12-22 polish pass: the menu's backdrop has no HUD, the first-day cart cue, the pause line in the player's language,
// the storm cloud's size in the rain, and the lost row standing apart on the result card.
async function polish(browser, device, phone) {
  const { context, page, errors } = await open(browser, { ...device });
  const frames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const hudPixel = () => page.evaluate(() => { const v = window.harvestState().view, cv = document.getElementById('c'), k = cv.width / v.W; return Array.from(cv.getContext('2d').getImageData(Math.round((v.hud.x + v.hud.w * 0.6) * k), Math.round((v.hud.y + v.hud.h / 2) * k), 1, 1).data.slice(0, 3)); });
  const green = ([r, g, b]) => g > r + 20 && g > b + 20;
  await page.goto(`${base}/harvest/?seed=7`);
  await until(page, () => window.harvestState && window.harvestState().screen === 'menu', 'menu'); await frames();
  let st = await state();
  assert.ok(st.demo && green(await hudPixel()), `the field behind the menu shows no rain bar (${await hudPixel()})`);
  await startGame(page);
  await frames(); assert.ok(!green(await hudPixel()), 'a morning shows the rain bar (the pixel test can fail)');
  // One or two sheaves on the back, nothing in the cart yet, the hand lifted: the arrow and the ring show the cart.
  await walkTo(page, 0.5, 2.5, 'st.me.carryN >= 1'); // up and to the far column: the first sheaf is picked up out of the cart's reach
  await frames(); st = await state();
  assert.ok(st.me.carryN >= 1 && st.me.carryN < 3 && st.cart < 3, `a part load before a full load is in the cart (${st.me.carryN}, cart ${st.cart})`);
  assert.equal(st.cue, 'cart', 'first day 1, a sheaf on the back, hand off: the cart is pointed out');
  assert.ok(st.t < st.time && st.hiss === 0 && st.starTop === 0, `before the rain and the first star: no rain sound, no star reached (${st.hiss}, ${st.starTop})`);
  const fx = st.view.ox + st.me.x * st.view.c, fy = st.view.oy + st.me.y * st.view.c + st.view.lift;
  await page.evaluate(([x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true })), [fx, fy]);
  await frames(); assert.equal((await state()).cue, 'ring', 'with the hand down only the ring stays: no arrow pulls a cutting player off the wheat');
  await page.evaluate(([x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true })), [fx, fy]);
  await page.screenshot({ path: join(SHOTS, `${phone}-cart-cue.png`) });
  await drive(page, { when: 'st.cart >= 3 && st.me.carryN >= 1 && st.me.carryN < 3', ms: 30000 });
  await frames(); st = await state();
  assert.ok(st.cart >= 3 && st.me.carryN >= 1 && st.cue !== 'cart' && st.cue !== 'ring', `with a full load in the cart the cue is gone, sheaves on the back or not (${st.cue}, carrying ${st.me.carryN})`);
  // The pause card's barn line follows a language change made from Pause.
  await page.click('#pause'); await page.click('#options2'); await page.click('#language'); await page.click('#optionsBack');
  assert.match(await page.textContent('#stopGain'), /Şimdi bırakırsan/, 'the pause line is in Turkish after switching');
  await page.click('#options2'); await page.click('#language'); await page.click('#optionsBack');
  assert.match(await page.textContent('#stopGain'), /Stopping now/, 'and in English again');
  await page.click('#quit'); await frames();
  st = await state(); assert.ok(st.screen === 'menu' && st.demo && green(await hudPixel()), 'Menu from a half-done morning shows the plain backdrop');
  // The rain's gain is scheduled when its target changes, not on every frame.
  assert.ok(st.audio !== null && st.hissCalls >= 1 && st.hiss === 0, `the rain loop exists and is silent on the menu (${st.audio}, ${st.hissCalls} schedules)`);
  for (let i = 0; i < 5; i++) await frames();
  assert.equal((await state()).hissCalls, st.hissCalls, 'ten menu frames schedule nothing on the rain gain');
  assert.deepEqual(errors, [], 'page errors'); await context.close();

  // A player who already has day 1's star gets no cart cue; the cloud stays its size in the rain; the lost row is last.
  const b = await open(browser, { ...device });
  await b.page.goto(`${base}/harvest/`);
  await setSave(b.page, { v: 1, sound: true, stars: [1, ...blank(11)], best: [14, ...blank(11)], runs: 1, daily: {}, board: [] });
  await b.page.evaluate(() => localStorage.setItem('harvest:hint', '1'));
  await b.page.goto(`${base}/harvest/?level=1&time=3&seed=7`);
  await until(b.page, () => window.harvestState && window.harvestState().screen === 'menu', 'menu');
  await startGame(b.page);
  const bframes = () => b.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await walkTo(b.page, 0.5, 2.5, 'st.me.carryN >= 1');
  await b.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); st = await state(b.page);
  assert.ok(st.screen === 'play' && !st.over && st.me.carryN >= 1 && st.cart < 3, `the returning player holds a part load in a running morning, as the first-day player did (${st.screen}, over ${st.over}, ${st.me.carryN}, cart ${st.cart})`);
  assert.ok(st.cue !== 'cart' && st.cue !== 'ring', `no first-day cue for a returning player (${st.cue})`);
  // The rain is heard while it falls, and not on Pause.
  await until(b.page, () => { const v = window.harvestState(); return v.t >= v.time + 1 || v.over; }, 'a second of rain');
  st = await state(b.page);
  assert.ok(!st.over && st.hiss > 0 && (st.audio !== 'running' || st.hissGain > 0), `rain falling: the rain loop is up (target ${st.hiss}, gain ${st.hissGain}, audio ${st.audio})`);
  await b.page.click('#pause'); await bframes();
  assert.equal((await state(b.page)).hiss, 0, 'no rain sound on Pause');
  await b.page.click('#resume'); await bframes();
  assert.ok((await state(b.page)).hiss > 0, 'the rain sound is back after Keep going');
  await until(b.page, () => { const v = window.harvestState(); return v.t >= v.time + 4 || v.over; }, 'four seconds of rain');
  st = await state(b.page);
  assert.ok(st.cloud > 0.9 && st.cloud <= 1.2 + 1e-6, `the storm cloud keeps its size in the rain (${st.cloud.toFixed(3)} cells)`);
  await until(b.page, () => window.harvestState().screen === 'end', 'the short morning ends', 20000);
  assert.match(await b.page.locator('#ledger tr').last().getAttribute('class'), /aside/, 'what was lost stands apart');
  assert.match(await b.page.locator('#ledger tr').last().textContent(), /Lost to rain/);
  assert.equal((await state(b.page)).hiss, 0, 'no rain sound on the result card');
  // The wheat's sway stops growing 4.8 s into the rain. The field is still drawn behind the card: move the finished
  // morning's clock half a minute on and read the sway the next frame uses.
  await b.page.evaluate(() => { window.harvestSim().t += 30; }); await bframes();
  st = await state(b.page);
  assert.ok(st.sway > 1.39 && st.sway <= 1.4 + 1e-9, `half a minute into the rain the wheat sways as at 4.8 s (${st.sway})`);

  // An unhooked day 1 that pays into the barn. The check holds the rain back so the field is cleared dry, and counts 3
  // grain as eaten by crows (day 1 has none): the title may not say "All in!", and the row order is Kept, To the barn,
  // then what was lost.
  await b.page.goto(`${base}/harvest/?level=1&seed=7`);
  await until(b.page, () => window.harvestState && window.harvestState().screen === 'menu', 'menu');
  await startGame(b.page);
  await b.page.evaluate(() => { const s = window.harvestSim(); s.stats.eaten = 3; s.L = { ...s.L, time: s.L.time + 100 }; });
  await drive(b.page, { when: 'st.starTop >= 1', ms: 60000 });
  st = await state(b.page);
  assert.ok(st.starTop === 1 && st.cart >= st.need && st.fx.includes('star') && st.hiss === 0, `the first star is marked when the cart reaches its line, before any rain (${st.starTop}, cart ${st.cart} of ${st.need})`);
  await drive(b.page, { ms: 90000 });
  await until(b.page, () => window.harvestState().screen === 'end', 'day 1 ends', 20000);
  st = await state(b.page);
  assert.ok(st.result.passed && st.result.why === 'cleared' && st.result.lost === 3 && st.gain > 0, `a cleared, paid morning with 3 lost (${st.result.why}, lost ${st.result.lost}, barn ${st.gain})`);
  assert.ok(st.starTop >= 1 && st.starTop <= st.result.stars && st.hiss === 0, `stars marked in play never pass the stars earned (${st.starTop} of ${st.result.stars})`);
  assert.equal(await b.page.textContent('#endTitle'), 'Safe from the rain!', 'a morning that lost grain is not titled "All in!"');
  const rows = await b.page.locator('#ledger tr').evaluateAll(trs => trs.map(tr => [tr.className, tr.textContent]));
  assert.deepEqual(rows.slice(-3).map(r => r[0]), ['total', '', 'aside'], `Kept, To the barn, then the lost row apart (${JSON.stringify(rows)})`);
  assert.ok(/^Kept/.test(rows.at(-3)[1]) && rows.at(-2)[1] === `To the barn+${st.gain}` && rows.at(-1)[1] === 'Eaten by crows3', `the rows read in that order (${JSON.stringify(rows)})`);
  assert.deepEqual(b.errors, [], 'page errors'); await b.context.close();

  // Day 12's first star says the season goes on; a replay of day 12 shows the usual tip. The check fills the cart itself:
  // a 3 s morning cannot be won by cutting.
  const d = await open(browser, { ...device });
  await d.page.goto(`${base}/harvest/`);
  await setSave(d.page, { v: 1, sound: true, stars: [...Array(11).fill(1), 0], best: [...Array(11).fill(14), 0], runs: 11, daily: {}, board: [] });
  await d.page.evaluate(() => localStorage.setItem('harvest:hint', '1'));
  await d.page.goto(`${base}/harvest/?level=12&time=3&seed=7`);
  await until(d.page, () => window.harvestState && window.harvestState().screen === 'menu', 'menu');
  for (const [selector, first] of [['#play', true], ['#again', false]]) {
    await startGame(d.page, selector);
    await d.page.evaluate(() => { window.harvestSim().cart.grain = 400; });
    await until(d.page, () => window.harvestState().screen === 'end', 'the short day 12 ends', 30000);
    st = await state(d.page);
    assert.ok(st.level === 12 && st.result.passed && st.stars[11] >= 1, `day 12 won (${st.level}, ${st.result.stars} stars)`);
    const tip = await d.page.textContent('#endTip');
    if (first) assert.match(tip, /season goes on/, 'the first day 12 star says the season goes on');
    else assert.doesNotMatch(tip, /season goes on/, `a replay of day 12 shows the usual tip (${tip})`);
  }
  assert.deepEqual(d.errors, [], 'page errors'); await d.context.close();
}

const only = process.argv[2];
let failed = 0;
for (const [phone, [engine, device]] of Object.entries(PHONES)) {
  if (only && only !== phone) continue;
  const browser = await engine.launch();
  const { context, page, errors } = await open(browser, { ...device });
  const t0 = Date.now();
  try {
    if (process.env.ONLY === 'polish') { await context.close(); await polish(browser, device, phone); console.log(`ok   harvest polish section on ${phone} (${((Date.now() - t0) / 1000).toFixed(0)} s)`); await browser.close(); continue; } // one short section, for a loaded machine
    if (process.env.ONLY === 'midnight') { await context.close(); await overMidnight(browser, device); console.log(`ok   harvest over midnight on ${phone}`); await browser.close(); continue; }
    await firstMorning(page, phone, context.labSent);
    assert.deepEqual(errors, [], 'page errors');
    await context.close();
    await hiring(browser, device, phone);
    await today(browser, device, phone);
    await returning(browser, device, phone);
    await polish(browser, device, phone);
    await rain(browser, device, phone);
    if (phone === 'chromium') await rain(browser, device, phone, 'reduce');
    if (phone === 'chromium') { await leaveAtTheEnd(browser, device); await overMidnight(browser, device); await staleTabAndKeys(browser, device); await small(browser); await tablet(browser); await desktop(browser); }
    console.log(`ok   harvest on ${phone} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  } catch (e) {
    failed++;
    console.log(`FAIL harvest on ${phone}: ${e.message}`);
    if (errors.length) console.log('     ' + errors.join('\n     '));
    try { console.log('     state: ' + JSON.stringify(await state()).slice(0, 1500)); } catch {}
    try { await cur.screenshot({ path: join(SHOTS, `${phone}-FAIL.png`) }); } catch {}
  }
  await browser.close();
}
server.close();
console.log(`screenshots in ${SHOTS}`);
process.exit(failed ? 1 : 0);
