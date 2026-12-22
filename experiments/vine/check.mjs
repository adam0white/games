// PLAYWRIGHT=~/code/human-framework/node_modules fnm exec --using=26.12.0 -- node experiments/vine/check.mjs [webkit|chromium] [--shots=dir] [--beds=1,3,6] [--only=polish|1,2,...]
// The page in a real browser. Players read window.vineState() and act through the mouse or keyboard.
//   - a player who never touches earns nothing (the night waits), and one who touches once loses to dawn;
//   - the skilled gardener of gardener.js, clicking and flicking, wins the beds asked for (default: all fifteen);
//   - a quick drag across the player's own stem cuts it (the known bad input), a slow drag carries the lamp;
//   - the first drag of a bed survives the recording notice leaving;
//   - four sizes fit with no page scroll; pause, leaving the page, turning the phone; an older save loads and the
//     old key stays readable by the older page; settings, stars and the daily bed persist; the link back to the
//     small games shows only with ?from=small; Turkish has no English left on it; no console errors.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { gardener } from './gardener.js';
import { answerLab, allowLocalSend, withAgent, waitForRuns } from '../kit/check/lab-record.mjs';
import { tables } from './words.js';
import { assertTomorrow } from '../kit/check/tomorrow.mjs';
import { keyPlay } from '../kit/check/keys.mjs';

const experiments = fileURLToPath(new URL('../', import.meta.url));
const arg = n => process.argv.find(a => a.startsWith('--' + n + '='))?.split('=')[1];
const shots = arg('shots');
const beds = (arg('beds') ?? Array.from({ length: 15 }, (_, i) => i + 1).join()).split(',').map(Number);
const endpoint = 'https://human.adamwhite.work/lab/api/linked';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const { webkit, chromium } = createRequire(join(resolve(process.env.PLAYWRIGHT || join(homedir(), 'code/human-framework/node_modules')), 'check.cjs'))('playwright');
const engineName = process.argv.slice(2).find(a => a === 'webkit' || a === 'chromium') ?? 'chromium';
const engine = { webkit, chromium }[engineName];

const server = createServer(async (request, response) => {
  const p = new URL(request.url, 'http://localhost').pathname;
  if (p === '/notes/button.js') return response.writeHead(200, { 'content-type': 'text/javascript' }).end('');
  if (!/^\/(vine|kit)\/([\w-]+\.(js|css|html))?$/.test(p)) return response.writeHead(p === '/favicon.ico' ? 204 : 404).end();
  const file = join(experiments, p, p.endsWith('/') ? 'index.html' : '');
  try { response.writeHead(200, { 'content-type': types[extname(file)], 'cache-control': 'no-store' }).end(await readFile(file)); }
  catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
if (shots) await mkdir(shots, { recursive: true });
const browser = await engine.launch();
const errors = [], records = [];
const said = [];

async function open({ width = 390, height = 844, query = '', storage = {}, touch = true, date } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, deviceScaleFactor: 2 });
  await context.route(endpoint, async route => {
    try { records.push(gunzipSync(route.request().postDataBuffer()).toString()); } catch { records.push(route.request().postData() ?? ''); }
    await route.fulfill({ status: 204, body: '' });
  });
  await context.addInitScript(items => {
    if (sessionStorage.getItem('check:seeded')) return;
    sessionStorage.setItem('check:seeded', '1');
    for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
  }, storage);
  const page = await context.newPage();
  if (date) await page.clock.setFixedTime(new Date(date + 'T12:00:00'));
  page.on('pageerror', e => errors.push(`${width}x${height}${query}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${width}x${height}${query}: ${m.text()}`); });
  await page.goto(origin + '/vine/' + query);
  await page.waitForFunction(() => window.vineState?.().screen === 'play');
  return page;
}
const state = page => page.evaluate(() => window.vineState());
const shot = (page, name) => shots ? page.screenshot({ path: join(shots, name + '.png') }) : null;
async function step(name, action) {
  try { return await action(); }
  catch (error) { throw new Error(`${name}: ${error.message}`, { cause: error }); }
}
// The canvas is measured before every input: the book re-centres when the notice or the result card comes and goes.
async function px(page, p) {
  const r = await page.locator('#field').boundingBox();
  return [r.x + p.x / 360 * r.width, r.y + p.y / 480 * r.height];
}
const tap = async (page, p) => page.mouse.click(...await px(page, p));
async function flick(page, from, to) {
  const a = await px(page, from), b = await px(page, to);
  await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b); await page.mouse.up();
}
// One bed played by a gardener through the mouse. Returns the bed as the page reports it at the end.
async function playBed(page, kind, seed = 1, limit = 70000) {
  const step = gardener(kind, seed), until = Date.now() + limit;
  let acts = 0, flicks = 0;
  for (;;) {
    const s = await state(page);
    if (s.status !== 'growing' || Date.now() > until) return { ...s, acts, flicks };
    const a = step(s);
    if (a?.aim) { await tap(page, a.aim); acts++; } else if (a?.cut) { await flick(page, a.cut.from, a.cut.to); acts++; flicks++; }
    else await page.waitForTimeout(60);
  }
}
async function fitsNoScroll(page, label) {
  const m = await page.evaluate(() => {
    const box = id => { const r = document.querySelector(id).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    return { w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, book: box('#book'), field: box('#field') };
  });
  assert.ok(m.sw <= m.w + 1 && m.sh <= m.h + 1, `${label}: the page does not scroll (${m.sw}x${m.sh} in ${m.w}x${m.h})`);
  for (const k of ['book', 'field']) assert.ok(m[k][0] >= -1 && m[k][1] >= -1 && m[k][2] <= m.w + 1 && m[k][3] <= m.h + 1, `${label}: ${k} is inside the screen (${m[k].map(Math.round)})`);
  assert.ok(m.field[2] - m.field[0] >= 200, `${label}: the bed is at least 200 px wide (${Math.round(m.field[2] - m.field[0])})`);
}

// ---- 9. 2026-12-22 polish round (--only=polish runs this alone). Real time by default, like the other parts; on a loaded
// machine pass --pace=0.4 (an agent run at 0.4 speed) so late clicks still count as play. A forced loss costs one bindweed
// run to the window (9 to 16 s of the bed's time), not a whole night: every bed it is used on has bindweed.
const began = Date.now();
// --only=polish runs all of it; --only=polish1, polish2 or polish3 one page each (a short browser session).
const polishPart = n => !/^polish\d/.test(arg('only') ?? '') || arg('only') === 'polish' + n;
async function polish() {
  const slow = '?labRunSource=agent&labPace=' + (arg('pace') ?? '1');
  const lap = name => console.log(`  polish ${name}: ${((Date.now() - began) / 1000).toFixed(0)} s in all`);
  const until = (page, what) => page.waitForFunction(what, null, { timeout: 90000 });
  const copied = async page => {
    await page.evaluate(() => { window.__copied = ''; Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__copied = t; } } }); });
    await page.click('#shareDay'); await page.waitForFunction(() => window.__copied);
    return page.evaluate(() => window.__copied);
  };
  // (a) A quick flick across the trunk and its first side branch leaves the leading shoot, and the vine grows again.
  if (polishPart(1)) {
  await step('low flick across the fork', async () => {
    const page = await open({ query: slow });
    await tap(page, { x: 160, y: 300 });
    for (let k = 0; k < 4 && !(await state(page)).cuts; k++) await flick(page, { x: 120, y: 380 }, { x: 180, y: 380 });
    let s = await state(page);
    assert.equal(s.cuts, 1, 'the low flick cut');
    assert.ok(s.tips.some(t => !t.weed && t.depth === 0), 'the bud at the fork is the leading shoot');
    const alive = s.nodes.filter(n => n.alive).length;
    await until(page, () => window.vineState().time > 4);
    s = await state(page);
    assert.ok(s.tips.some(t => !t.weed) && s.nodes.filter(n => n.alive).length > alive + 3, `the vine grows again after the low cut (${alive} to ${s.nodes.filter(n => n.alive).length} pieces)`);
    await shot(page, 'p7-low-cut');
    await page.context().close();
  });
  // (b) Gentle bindweed: slower on the same bed, opens the next bed, keeps no star; the result card leads to the pause card.
  await step('gentle bindweed', async () => {
    const storage = { 'vine:set:weed': 'gentle', 'night-vine:garden': JSON.stringify({ v: 1, unlocked: 3, level: 3, stars: { 1: 2, 2: 2 }, daily: null }), 'night-vine:hint': '1' };
    const page = await open({ query: slow, storage });
    let s = await state(page);
    assert.deepEqual([s.level, s.settings.weed], [3, 'gentle']);
    let r = await playBed(page, 'skilled', 4, 150000);
    assert.equal(r.status, 'won', 'skilled wins bed 3 with gentle bindweed');
    await until(page, () => window.vineState().screen === 'result');
    s = await state(page);
    assert.ok(!s.garden.stars[3] && s.garden.unlocked === 4, `a gentle win keeps no star and opens the next bed (${JSON.stringify(s.garden)})`);
    assert.ok((await page.textContent('#outcome')).endsWith(tables.en.gentleNote), 'the card says no stars are kept');
    assert.equal(await page.locator('#starRow.eased').count(), 1, 'and draws the stars as not kept');
    await fitsNoScroll(page, 'gentle result'); await shot(page, 'p7-gentle-card');
    // The pause card opens from a result card (Escape too) and comes back to it.
    await page.click('#pauseButton'); await until(page, () => window.vineState().screen === 'pause');
    assert.equal(await page.textContent('#weed'), tables.en.weedGentle);
    await shot(page, 'p7-pause-from-card');
    await page.click('#resume'); await until(page, () => window.vineState().screen === 'result');
    await page.keyboard.press('Escape'); await until(page, () => window.vineState().screen === 'pause');
    // Tonight's bed under gentle bindweed: nothing kept, nothing to share.
    await page.click('#daily'); await until(page, () => window.vineState().mode === 'daily' && window.vineState().screen === 'play');
    r = await playBed(page, 'skilled', 5, 150000);
    await until(page, () => window.vineState().screen === 'result');
    s = await state(page);
    assert.equal(s.garden.daily, null, 'a gentle daily keeps no result');
    assert.ok(!(await page.isVisible('#shareDay')), 'and has nothing to share');
    lap('1 done'); said.push('polish 1: low flick leaves a leading shoot; gentle bed 3 won with no star kept and bed 4 open; pause card from the result card; gentle daily keeps and shares nothing');
    await page.context().close();
  });
  }
  // A bed lost on purpose: the lamp is set on the window, far from the vine, and the bindweed or the dawn takes the night.
  const lose = async page => {
    await tap(page, (await state(page)).window);
    await until(page, () => window.vineState().screen === 'result');
    const s = await state(page);
    assert.notEqual(s.status, 'won', 'a lamp left on the window loses the bed');
    return s;
  };
  const eight = { 'night-vine:garden': JSON.stringify({ v: 1, unlocked: 8, level: 8, stars: { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2, 7: 2 }, daily: null }), 'night-vine:hint': '1' };
  // (c) Tonight's bed, standard bindweed: a lost night shares X, a won one its stars, a lost replay of a won night the kept stars.
  if (polishPart(2)) await step('daily share', async () => {
    const page = await open({ query: slow + '&daily=1', storage: eight });
    assert.equal((await state(page)).mode, 'daily');
    await lose(page);
    assert.match(await copied(page), /X\/3/, 'a lost night shares X');
    let won = null;
    for (let k = 0; k < 4 && !won; k++) {
      await page.click('#next'); await until(page, () => window.vineState().screen === 'play' && window.vineState().time === 0);
      const r = await playBed(page, 'skilled', 7 + k, 150000); await until(page, () => window.vineState().screen === 'result');
      if (r.status === 'won') won = r;
    }
    assert.ok(won, 'skilled wins tonight\'s bed with the mouse within four tries');
    assert.equal((await state(page)).garden.daily.stars, won.stars, 'the won night is kept');
    await page.click('#next'); await until(page, () => window.vineState().screen === 'play' && window.vineState().time === 0);
    await lose(page);
    assert.match(await copied(page), new RegExp(`${won.stars}/3`), 'a lost replay of a won night shares the kept stars, not X');
    await shot(page, 'p7-daily-lost-replay');
    lap('2 done'); said.push(`polish 2: a lost night shares X/3; a lost replay of a ${won.stars}-star night shares ${won.stars}/3`);
    await page.context().close();
  });
  // (d) The arbour: no "new arbour" button beside Next bed on a won span; one gentle span marks the whole run as setting no best.
  if (polishPart(3)) await step('arbour', async () => {
    const page = await open({ query: slow, storage: { ...eight, 'vine:set:weed': 'gentle' } });
    let r = null;
    for (let k = 0; k < 4 && !(r?.status === 'won' && r.stars >= 2); k++) {
      if (k) await page.click('#next'); else { await page.click('#pauseButton'); await page.click('#endless'); }
      await until(page, () => window.vineState().mode === 'endless' && window.vineState().level === 1 && window.vineState().screen === 'play' && window.vineState().time === 0);
      r = await playBed(page, 'skilled', 11 + k, 150000); await until(page, () => window.vineState().screen === 'result');
    }
    assert.ok(r.status === 'won' && r.stars >= 2, 'skilled takes two stars on a first span within four arbours');
    assert.ok(!(await page.isVisible('#replay')), 'no restart button on a won span');
    assert.ok((await page.textContent('#outcome')).endsWith(tables.en.gentleNote), 'a gentle span says it keeps no stars');
    // Standard bindweed for the next span: the count goes on, Best does not, and the card still says why.
    await page.click('#pauseButton'); await page.click('#weed'); await page.click('#resume'); await until(page, () => window.vineState().screen === 'result');
    await page.click('#next'); await until(page, () => window.vineState().level === 2 && window.vineState().screen === 'play');
    assert.equal((await state(page)).settings.weed, 'classic');
    await lose(page);
    const s = await state(page);
    assert.ok(s.score >= 1 && s.best === 0, `the count is ${s.score} and Best stays 0`);
    assert.ok((await page.textContent('#outcome')).endsWith(tables.en.gentleNote), 'a standard span of an eased arbour still carries the note');
    await shot(page, 'p7-arbour-eased');
    lap('3 done'); said.push(`polish 3: arbour span won with no restart button; after a gentle span a standard span shows count ${s.score}, Best 0 and the note`);
    await page.context().close();
  });
}
if (/^polish\d?$/.test(arg('only') ?? '')) {
  try { await polish(); assert.deepEqual(errors.filter(e => !/AudioContext encountered an error/.test(e)), [], 'no console errors'); console.log(said.join('\n')); console.log('check ok (polish only)'); }
  finally { await browser.close(); server.close(); }
  process.exit(process.exitCode ?? 0);
}

// --only=1,2 runs those numbered parts alone (10 is the keyboard part), so the check fits short browser sessions.
// Each part prints its own line with its seconds as soon as it ends, so a run that times out names the part it was in.
let running = null, runningAt = began;
const clock = () => `${((Date.now() - runningAt) / 1000).toFixed(0)} s, ${((Date.now() - began) / 1000).toFixed(0)} s in all`;
const part = n => {
  const on = !arg('only') || arg('only').split(',').includes(String(n)) || (n === 9 && arg('only').split(',').includes('polish'));
  if (running !== null && running !== n) { console.log(`part ${running} done: ${clock()}`); running = null; }
  if (on && running !== n) { running = n; runningAt = Date.now(); console.log(`part ${n} starts`); }
  return on;
};
try {
  // ---- 1. Four sizes: opening, the first ten seconds, the result card, the pause card.
  if (part(1)) for (const [width, height] of [[320, 568], [390, 844], [393, 695], [768, 1024], [1280, 720]]) {
    const label = `${width}x${height}`, page = await open({ width, height });
    await fitsNoScroll(page, label + ' opening');
    // A player who never touches: the night waits, nothing is earned, and within a second the finger shows the drag.
    // (0.7 s of the page's own clock; a busy machine runs that clock slow, so the check waits on the page, not the wall.)
    await page.waitForTimeout(1300);
    await page.waitForFunction(() => window.vineState().cue?.kind === 'lead', null, { timeout: 6000 }).catch(() => {});
    let s = await state(page);
    assert.ok(!s.started && s.time === 0 && s.status === 'growing', `${label}: an untouched bed does not start`);
    assert.equal(s.cue?.kind, 'lead', `${label}: the finger shows where to carry the lamp`);
    await shot(page, `${label}-1-open`);
    // The first touch answers at once: the lamp moves, a sound is asked for, the vine grows within half a second.
    const tip = s.tips.find(t => !t.weed && t.depth === 0), grown = s.nodes.length;
    await tap(page, { x: tip.x + 20, y: tip.y - 50 });
    await page.waitForTimeout(900);
    s = await state(page);
    assert.ok(s.started && s.time > 0.3, `${label}: the first touch starts the night`);
    assert.ok(s.nodes.length > grown || s.tips.find(t => !t.weed && t.depth === 0).y < tip.y - 8, `${label}: the vine grew toward the lamp in the first second`);
    assert.ok((await page.evaluate(() => window.vineFx())).includes('lamp'), `${label}: the touch was answered`);
    const done = await playBed(page, 'skilled', 3);
    assert.equal(done.status, 'won', `${label}: skilled wins bed 1 with the mouse`);
    assert.ok(done.time <= 20, `${label}: first window within 20 s (${done.time.toFixed(1)} s)`);
    await page.waitForFunction(() => window.vineState().screen === 'result');
    await page.waitForTimeout(700);
    await fitsNoScroll(page, label + ' result');
    await assertTomorrow(page, false);
    assert.equal(await page.locator('#starRow svg.done').count(), done.stars, `${label}: the result shows ${done.stars} stars`);
    await shot(page, `${label}-2-result`);
    await page.click('#next');
    await page.waitForFunction(() => window.vineState().level === 2 && window.vineState().screen === 'play');
    await page.click('#pauseButton');
    await page.waitForFunction(() => window.vineState().screen === 'pause');
    const card = await page.locator('#pause .card').boundingBox();
    assert.ok(card.x >= 0 && card.x + card.width <= width + 1, `${label}: the pause card is inside the screen`);
    for (const id of ['resume', 'restart', 'campaign', 'daily', 'endless', 'pace', 'guide', 'rest', 'weed', 'ink', 'sound', 'music', 'langPause']) {
      const b = await page.locator('#' + id).boundingBox();
      assert.ok(b && b.height >= 43.5 && b.width >= 43.5, `${label}: #${id} is a 44 px target (${b && Math.round(b.width)}x${b && Math.round(b.height)})`);
    }
    await shot(page, `${label}-3-pause`);
    await page.click('#campaign');
    assert.equal(await page.locator('#beds button').count(), 15, 'fifteen beds to choose from');
    assert.equal(await page.locator('#beds button:not([disabled])').count(), 2, 'two beds open after the first win');
    await shot(page, `${label}-4-beds`);
    await page.context().close();
  }
  if (part(1)) said.push('sizes 320x568, 390x844, 393x695, 768x1024, 1280x720: opening, first touch, bed 1 won by mouse within 20 s, result and pause cards fit');

  // ---- 2. One input is not enough: a single tap on the window, then nothing. Dawn ends the bed.
  if (part(2)) {
    const page = await open();
    const s0 = await state(page);
    await tap(page, s0.window);
    assert.ok((await page.evaluate(() => window.vineFx())).includes('dark'), 'a lamp set down out of reach of the vine is answered');
    await page.waitForTimeout(400);
    assert.equal((await state(page)).cue?.kind, 'lead', 'and the finger shows the carry at once');
    await page.waitForFunction(() => window.vineState().status !== 'growing', null, { timeout: (s0.night + 6) * 1000 });
    const s = await state(page);
    assert.equal(s.status, 'dawn', 'one tap on the window ends in dawn');
    await page.waitForFunction(() => window.vineState().screen === 'result');
    assert.equal(await page.locator('#starRow svg').count(), 0, 'a lost bed shows no stars');
    assert.equal(await page.textContent('#resultTitle'), tables.en.dawn);
    assert.equal(s.unlocked, 1, 'a lost bed opens nothing');
    await shot(page, 'one-tap-dawn');
    said.push(`one tap on the window, then idle: dawn at ${s.time.toFixed(1)} s, nothing unlocked`);
    await page.context().close();
  }

  // ---- 3. Gestures. The first drag of a bed survives the notice leaving; a slow drag carries the lamp and cuts nothing;
  // a quick drag across the player's own stem cuts it.
  if (part(3)) {
    const page = await open();
    assert.ok(await page.locator('#notice').isVisible(), 'the recording notice shows before the first touch');
    const a = await px(page, { x: 150, y: 300 });
    await page.mouse.move(...a); await page.mouse.down();
    for (let i = 1; i <= 8; i++) { const p = await px(page, { x: 150 + i * 6, y: 300 - i * 8 }); await page.mouse.move(...p); await page.waitForTimeout(70); }
    let s = await state(page);
    assert.ok(Math.hypot(s.lamp.x - 198, s.lamp.y - 236) < 6, `the lamp follows the first drag (${Math.round(s.lamp.x)}, ${Math.round(s.lamp.y)})`);
    await page.mouse.up();
    assert.ok(!(await page.locator('#notice').isVisible()), 'the notice leaves when the first gesture ends');
    s = await state(page);
    assert.equal(s.cuts, 0, 'a slow drag cuts nothing');
    await page.waitForTimeout(2500);
    s = await state(page);
    const alive = s.nodes.filter(n => n.alive).length, stem = s.nodes[3], lamp = s.lamp;
    await flick(page, { x: stem.x - 30, y: stem.y - 4 }, { x: stem.x + 30, y: stem.y - 4 });
    const after = await state(page);
    assert.equal(after.cuts, 1, 'a quick drag across the stem is a cut');
    assert.ok(after.nodes.filter(n => n.alive).length < alive - 2, 'the cut dropped the wood above it');
    assert.ok(Math.hypot(after.lamp.x - lamp.x, after.lamp.y - lamp.y) < 2, 'a cut leaves the lamp where it was');
    assert.ok((await page.evaluate(() => window.vineFx())).includes('cut'), 'the cut was answered');
    said.push(`known bad input: a quick drag across the stem dropped ${alive - after.nodes.filter(n => n.alive).length} pieces`);
    // Pause, the pause key, and leaving the page.
    await page.click('#pauseButton');
    const t0 = (await state(page)).time;
    await page.waitForTimeout(500);
    assert.equal((await state(page)).time, t0, 'time stands still on the pause card');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.vineState().screen === 'play');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForFunction(() => window.vineState().screen === 'pause');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); });
    // Turning the phone on the pause card and in play.
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(300);
    await shot(page, 'landscape-pause');
    await page.click('#resume');
    await fitsNoScroll(page, 'landscape 844x390');
    await shot(page, 'landscape-play');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    await fitsNoScroll(page, 'back to portrait');
    await tap(page, { x: 180, y: 200 });
    assert.ok(Math.hypot((await state(page)).lamp.x - 180, (await state(page)).lamp.y - 200) < 3, 'a tap lands where it was aimed after turning the phone');
    await page.context().close();
  }

  if (part(3)) await step('first visit through the daily link', async () => {
    const page = await open({ query: '?daily=1&lang=en', date: '2026-12-03' });
    assert.equal(await page.textContent('#goal'), tables.en.goalWeedSoon);
    assert.match(await page.textContent('#goal'), /Lamplight speeds up bindweed/);
    const field = page.locator('#field'), before = await field.boundingBox();
    await step('drag the lamp while the warning changes', async () => {
      await page.mouse.move(...await px(page, { x: 150, y: 300 }));
      await page.mouse.down();
      await page.waitForFunction(() => vineState().time > .35);
      assert.equal((await field.boundingBox()).y, before.y, 'the glass stays under the finger');
      await page.mouse.move(...await px(page, { x: 180, y: 280 }));
      await page.mouse.up();
      assert.ok(Math.abs((await state(page)).lamp.x - 180) < 2);
    });
    await step('drag too slowly across the first daily shoot', async () => {
      await page.waitForFunction(() => vineState().cue?.why === 'weed', null, { timeout: 8000 });
      const { from, to } = (await state(page)).cue;
      await page.mouse.move(...await px(page, from));
      await page.mouse.down();
      await page.waitForTimeout(400);
      await page.mouse.move(...await px(page, to));
      await page.mouse.up();
      await page.waitForFunction(text => document.getElementById('goal').textContent === text, tables.en.flickFaster, { timeout: 2000 });
      assert.equal((await state(page)).weedCuts, 0);
    });
    await step('retry with a quick straight flick', async () => {
      const { from, to } = (await state(page)).cue;
      await flick(page, from, to);
      assert.equal((await state(page)).weedCuts, 1);
    });
    await page.context().close();
  });
  if (part(3)) await step('bed 3 keyboard reach and Turkish key line', async () => {
    const page = await open({ query: '?keys=1&lang=tr', storage: { 'night-vine:garden': JSON.stringify({ v: 1, unlocked: 3, level: 3 }) } });
    assert.equal(await page.textContent('#goal'), tables.tr.goalWeedRight);
    assert.match(await page.textContent('#goal'), /Lamba ışığı .*sarmaşığı hızlandırır/);
    const field = await page.locator('#field').boundingBox(), line = page.locator('.kit-keys.assist');
    assert.equal(await line.textContent(), tables.tr.keys);
    assert.ok((await line.boundingBox()).y >= field.y + field.height, 'keys below the glass');
    await shot(page, 'bed-3-keys');
    await step('move diagonally within X range', async () => {
      for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
      for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
      await page.waitForFunction(() => vineState().nodes.some(n => n.weed && n.parent >= 0));
    });
    await step('cut the bindweed with X', async () => {
      await page.keyboard.press('x');
      assert.equal((await state(page)).weedCuts, 1);
    });
    await page.context().close();
  });

  // ---- 4. The skilled gardener wins the beds through the mouse; the never-cutter loses bed 3 the same way.
  if (part(4)) {
    const page = await open({ storage: { 'night-vine:garden': JSON.stringify({ v: 1, unlocked: 15, level: 1 }), 'night-vine:hint': '1' } });
    const line = [];
    // Real time through the mouse: on a busy machine inputs arrive late, so a bed that misses its line is replanted, twice at most,
    // and the line says so.
    const enter = async level => {
      if ((await state(page)).screen === 'result') { await page.click('#next'); await page.waitForFunction(() => window.vineState().screen === 'play'); }
      await page.click('#pauseButton'); if (!(await page.locator('#beds').isVisible())) await page.click('#campaign'); await page.click(`#beds button[data-level="${level}"]`);
      await page.waitForFunction(l => window.vineState().level === l && window.vineState().screen === 'play' && !window.vineState().started, level);
    };
    for (const level of beds) {
      await enter(level);
      let s = await playBed(page, 'skilled', level), again = '';
      for (let extra = 1; extra <= 2 && (s.status !== 'won' || s.stars < 2); extra++) {
        await page.waitForFunction(() => window.vineState().screen === 'result');
        again += ` (try ${extra}: ${s.status} ★${s.stars})`;
        await enter(level); s = await playBed(page, 'skilled', level + 100 * extra);
      }
      assert.equal(s.status, 'won', `skilled wins bed ${level} with the mouse (${s.status} at ${s.time.toFixed(1)} of ${s.night.toFixed(1)} s)`);
      const fxs = await page.evaluate(() => window.vineFx());
      assert.ok(s.stars >= 2, `skilled takes at least two stars on bed ${level} with the mouse (${s.stars}; ${again}; ripe ${s.arms.filter(a => a.ripe).length} of ${s.arms.length}, flowers ${JSON.stringify(s.flowers)}, cuts ${s.cuts}, bindweed cuts ${s.weedCuts}, acts ${s.acts}, flicks sent ${s.flicks}, time ${s.time.toFixed(1)} of ${s.night.toFixed(1)}, dark ${fxs.filter(n => n === 'dark').length})`);
      line.push(`${level}:${s.time.toFixed(0)}s★${s.stars}${again}`);
      if ([3, 6, 9, 13].includes(level)) await shot(page, `bed-${level}-won`);
      await page.waitForFunction(() => window.vineState().screen === 'result');
      if (level === 15) { await page.waitForTimeout(600); await shot(page, 'bed-15-result'); }
    }
    said.push(`skilled, mouse only (${engineName}): ${line.join(' ')}`);
    if (beds.includes(3)) {
      const p2 = await open({ storage: { 'night-vine:garden': JSON.stringify({ v: 1, unlocked: 15, level: 3 }), 'night-vine:hint': '1' } });
      const s = await step('bed 3: follow the vine without cutting', () => playBed(p2, 'walker', 3));
      assert.equal(s.status, 'choked', 'never cutting loses bed 3 with the mouse');
      await p2.waitForFunction(text => document.getElementById('goal').textContent === text, tables.en.choked, { timeout: 2000 });
      await p2.waitForFunction(() => window.vineState().screen === 'result');
      assert.equal(await p2.textContent('#resultTitle'), tables.en.choked);
      await shot(p2, 'bed-3-choked');
      said.push(`never cuts, mouse only: bed 3 choked at ${s.time.toFixed(1)} s`);
      await p2.context().close();
      // The dash: straight to the window past the grapes. It reaches the window, takes one star and opens nothing.
      const p3 = await open({ storage: { 'night-vine:garden': JSON.stringify({ v: 1, unlocked: 2, level: 2, stars: { 1: 3 } }), 'night-vine:hint': '1' } });
      const d = await playBed(p3, 'dasher', 2);
      assert.equal(d.status, 'won', 'the dash reaches the window on bed 2');
      assert.ok(d.tips.some(t => !t.weed && Math.hypot(t.x - d.window.x, t.y - d.window.y) < 22), 'a vine tip crossed the window ring');
      assert.equal(d.stars, 1, 'the dash takes one star');
      await p3.waitForFunction(() => window.vineState().screen === 'result');
      assert.equal((await state(p3)).unlocked, 2, 'one star opens no bed');
      assert.equal(await p3.textContent('#next'), tables.en.replant, 'the card offers the same bed again');
      assert.ok((await p3.textContent('#outcome')).startsWith(tables.en.needTwo), 'and says what opens the next');
      await p3.waitForTimeout(500); await shot(p3, 'bed-2-one-star');
      await p3.click('#next'); await p3.waitForFunction(() => window.vineState().screen === 'play');
      assert.equal((await state(p3)).level, 2, 'the button replants bed 2');
      said.push('the dash, mouse only: bed 2 window reached, one star, bed 3 stays shut');
      await p3.context().close();
    }
    if (beds.includes(15)) {
      // One star on the last bed: not the finished card, no arbour, the same bed again. Then one star in the arbour.
      const p4 = await open({ storage: { 'night-vine:garden': JSON.stringify({ v: 1, unlocked: 15, level: 15 }), 'night-vine:hint': '1' } });
      const d = await playBed(p4, 'dasher', 15);
      assert.equal(d.status, 'won', 'the dash reaches the window on bed 15');
      assert.equal(d.stars, 1, 'with one star');
      await p4.waitForFunction(() => window.vineState().screen === 'result');
      assert.equal(await p4.textContent('#resultTitle'), tables.en.reached, 'one star on bed 15 is not the finished card');
      assert.equal(await p4.textContent('#next'), tables.en.replant);
      assert.equal(await p4.textContent('#outcome'), tables.en.starTreasure, 'the line says what the second star needs, not "next bed"');
      await p4.waitForTimeout(500); await shot(p4, 'bed-15-one-star');
      await p4.click('#next'); await p4.waitForFunction(() => window.vineState().screen === 'play');
      await p4.click('#pauseButton'); await p4.click('#endless');
      await p4.waitForFunction(() => window.vineState().mode === 'endless' && window.vineState().screen === 'play' && !window.vineState().started, null, { timeout: 15000 });
      let a = null;
      for (let i = 0; i < 4 && !(a?.status === 'won' && a.stars === 1); i++) {
        if (a) { await p4.waitForFunction(() => window.vineState().screen === 'result'); await p4.click('#next'); await p4.waitForFunction(() => window.vineState().screen === 'play' && !window.vineState().started, null, { timeout: 15000 }); }
        a = await playBed(p4, 'dasher', 20 + i);
        if (a.status === 'won' && a.stars >= 2) { a = null; break; }
      }
      if (a?.status === 'won' && a.stars === 1) {
        await p4.waitForFunction(() => window.vineState().screen === 'result');
        assert.equal((await state(p4)).score, 0, 'a one-star bed does not count in the arbour');
        assert.ok((await p4.textContent('#outcome')).startsWith(tables.en.needTwoSpan), 'the arbour card says a bed counts with two stars');
        assert.equal(await p4.textContent('#next'), tables.en.newArbour);
        await p4.waitForTimeout(500); await shot(p4, 'arbour-one-star');
        said.push('one star on bed 15: plain card, same bed again; one star in the arbour: not counted, card says why');
      } else said.push('one star on bed 15: plain card, same bed again; the arbour gave the dash no one-star bed in four tries (not checked)');
      await p4.context().close();
    }
    await page.context().close();
  }

  // ---- 5. Saves. An older save (2026-11-24 format) loads; the old key keeps numbers the older page can read; stars,
  // settings and tonight's glasshouse come back after a reload.
  if (part(5)) {
    const old = { v: 1, unlocked: 10, level: 10, best: 7, sound: false, look: 'cobalt' };
    const page = await open({ storage: { 'night-vine:save': JSON.stringify(old), 'night-vine:hint': '1' } });
    let s = await state(page);
    assert.deepEqual([s.level, s.unlocked, s.best], [10, 10, 7], 'an older save opens on its bed with its record');
    assert.equal(await page.evaluate(() => document.body.dataset.look), 'cobalt', 'the older save keeps its ink');
    const won = await playBed(page, 'skilled', 10);
    assert.equal(won.status, 'won');
    await page.waitForFunction(() => window.vineState().screen === 'result');
    const kept = await page.evaluate(() => [JSON.parse(localStorage.getItem('night-vine:save')), JSON.parse(localStorage.getItem('night-vine:garden'))]);
    assert.deepEqual(Object.keys(kept[0]).sort(), ['best', 'level', 'look', 'sound', 'unlocked', 'v'], 'the old key keeps its fields');
    assert.ok(kept[0].unlocked === 10 && kept[0].level === 10 && kept[0].sound === false && kept[0].best === 7, 'the old key stays within its ten beds');
    assert.ok(kept[1].unlocked === 11 && kept[1].level === 11 && kept[1].stars[10] === won.stars, 'bed 11 and the stars are in the new key');
    await page.click('#next');
    await page.click('#pauseButton'); await page.click('#pace'); await page.click('#guide'); await page.click('#rest');
    await page.clock.setFixedTime(new Date('2026-12-11T12:00:00'));
    await page.click('#daily');
    await page.waitForFunction(() => window.vineState().mode === 'daily');
    s = await state(page);
    assert.deepEqual(s.settings, { pace: 'calm', guide: 'always', rest: 'long', weed: 'classic' }, 'the settings changed');
    await page.click('#pauseButton');
    assert.equal(await page.isDisabled('#rest'), true, 'issued dailies keep standard regrowth');
    assert.equal(await page.textContent('#rest'), tables.en.restLocked);
    await page.click('#resume');
    assert.ok(s.night / s.par > 1.3, 'the long night applies to the next bed');
    const day = await playBed(page, 'skilled', 5);
    await page.waitForFunction(() => window.vineState().screen === 'result');
    await shot(page, 'daily-result');
    await fitsNoScroll(page, 'daily result'); await assertTomorrow(page, true);
    // Share today (kit/daycard.js): on tonight's result, won or lost; the copied card has the day and /today/, not the bed.
    assert.ok(await page.isVisible('#shareDay'), "Share today on tonight's result");
    await page.evaluate(() => { window.__copied = ''; Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__copied = t; } } }); });
    await page.click('#shareDay'); await page.waitForFunction(() => window.__copied);
    assert.match(await page.evaluate(() => window.__copied), /^🌿 Night Vine · Tonight’s glasshouse · [A-Z][a-z]{2} \d{1,2}\n[⭐☆]{3} (X|[0-3])\/3\nhttps:\/\/play\.adamwhite\.work\/today\/\?src=friend$/u);
    await page.reload();
    await page.waitForFunction(() => window.vineState?.().screen === 'play');
    s = await state(page);
    assert.deepEqual([s.level, s.unlocked, s.settings], [11, 11, { pace: 'calm', guide: 'always', rest: 'long', weed: 'classic' }], 'bed and settings come back after a reload');
    assert.equal(s.garden.stars[10], won.stars, 'stars come back after a reload');
    if (day.status === 'won') assert.equal(s.garden.daily.stars, day.stars, "tonight's stars come back after a reload");
    await page.click('#pauseButton'); await page.click('#campaign');
    assert.equal((await page.textContent('#beds button[data-level="10"] small')).length, won.stars, 'the bed picker shows the stars');
    said.push(`older save: opened on bed 10, won it, old key still says unlocked 10; new key holds bed 11 and ${won.stars} stars; daily ${day.status} ${day.stars}★; all back after a reload`);
    await page.context().close();
  }

  // ---- 6. The way back to the small games when the page was opened from there; otherwise a link on to the other games.
  if (part(6)) for (const from of [true, false]) {
    const page = await open({ query: from ? '?from=small' : '' });
    await page.click('#pauseButton');
    assert.equal(await page.locator('#pause .kit-home').count(), 1, 'one link on the pause card');
    assert.equal(await page.textContent('#pause .kit-home'), from ? '‹ Pocket' : 'More games', `the pause card links ${from ? 'back to the small games with' : 'on to the other games without'} ?from=small`);
    if (from) {
      const b = await page.locator('#pause .kit-home').boundingBox();
      assert.ok(b.height >= 43.5, 'the link is a 44 px target');
      await shot(page, 'from-small-pause');
    }
    await page.click('#resume');
    await playBed(page, 'skilled', 2);
    await page.waitForFunction(() => window.vineState().screen === 'result');
    assert.equal(await page.locator(from ? '#result .kit-home-small' : '#result .kit-home-hub').count(), 1, `the result card links ${from ? 'back to the small games with' : 'on to the other games without'} ?from=small`);
    const hub = await page.evaluate(() => JSON.parse(localStorage.getItem('hub:results') || 'null'));
    assert.ok(hub?.vine?.wins === 1, 'a won bed is reported to the small games home as a win');
    if (from) { await page.waitForTimeout(500); await fitsNoScroll(page, 'result with the link'); await shot(page, 'from-small-result'); }
    await page.context().close();
  }
  if (part(6)) said.push('?from=small: link back on the pause and result cards; without it, a link on to the other games; a win is written to hub:results');

  // ---- 7. Turkish: every word on the board, the pause card and the result card comes from the Turkish table.
  if (part(7)) {
    const page = await open({ query: '?lang=tr' });
    const english = new Set(Object.entries(tables.en).filter(([k, v]) => tables.tr[k] !== v && !/[{]/.test(v)).map(([, v]) => v));
    const leftovers = async where => (await page.evaluate(() => [...document.querySelectorAll('#book *, #pause *')].filter(e => !e.children.length && e.offsetParent).map(e => e.textContent.trim()).filter(Boolean)))
      .filter(text => english.has(text)).map(text => `${where}: ${text}`);
    const left = await leftovers('board');
    assert.equal(await page.textContent('#goal'), tables.tr.goalWindow);
    await page.click('#pauseButton');
    left.push(...await leftovers('pause'));
    assert.equal(await page.textContent('#pace'), tables.tr.paceBrisk);
    assert.equal(await page.textContent('#rest'), tables.tr.restClassic);
    await page.click('#rest');
    assert.equal(await page.textContent('#rest'), tables.tr.restLong);
    await shot(page, 'tr-pause');
    await page.click('#resume');
    await playBed(page, 'skilled', 2);
    await page.waitForFunction(() => window.vineState().screen === 'result');
    left.push(...await leftovers('result'));
    assert.equal(await page.textContent('#resultTitle'), tables.tr.reached);
    assert.deepEqual(left, [], 'no English on the Turkish page');
    await page.waitForTimeout(500);
    await shot(page, 'tr-result');
    await page.context().close();
    said.push('Turkish: board, pause and result cards checked against the table');
  }

  // ---- 8. A press beside the bed is answered and does not start the night; the glass, the buttons and the cards do
  // not count as beside. Then one won bed is recorded, marked as an agent run, with the settings on it.
  if (part(8)) {
    const context = await browser.newContext({ viewport: { width: 393, height: 695 }, hasTouch: true, deviceScaleFactor: 2 });
    const lab = await answerLab(context, origin);
    await allowLocalSend(context);
    const page = await context.newPage();
    page.on('pageerror', e => errors.push('record: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('record: ' + m.text()); });
    await page.goto(withAgent(origin + '/vine/'));
    await page.waitForFunction(() => window.vineState?.().screen === 'play');
    const besides = async () => (await page.evaluate(() => window.vineFx())).filter(n => n === 'beside').length;
    const book = await page.locator('#book').boundingBox(), foot = await page.locator('#goal').boundingBox();
    assert.ok(book.y > 6 || book.x > 6, 'there is page around the book at 393x695');
    await page.mouse.click(book.x > 6 ? 3 : 196, book.x > 6 ? 300 : 3);
    assert.equal(await besides(), 1, 'a press on the page around the book is answered');
    await page.mouse.click(foot.x + 4, foot.y + foot.height + 6);
    assert.equal(await besides(), 2, 'a press on the footer is answered');
    let s = await state(page);
    assert.ok(!s.started && s.time === 0, 'presses beside the bed do not start the night');
    await page.click('#pauseButton'); await page.mouse.click(196, 4); await page.click('#rest'); await page.click('#resume');
    assert.equal(await besides(), 2, 'the pause button and the pause card are not beside the bed');
    await tap(page, { x: 180, y: 380 });
    s = await state(page);
    assert.ok(s.started, 'the next press on the glass starts the bed');
    assert.equal(await besides(), 2, 'a press on the glass is not beside the bed');
    const won = await playBed(page, 'skilled', 1);
    assert.equal(won.status, 'won', 'bed 1 won for the record');
    assert.ok(!(await page.evaluate(() => window.vineFx())).includes('dark'), 'a lamp that leads the vine is never answered as out of reach');
    const runs = await waitForRuns(lab, 'vine', 1);
    const run = runs.find(r => r.data.outcome === 'won');
    assert.ok(run, `a won run was recorded (${runs.map(r => r.data.outcome)})`);
    assert.equal(run.runSource ?? run.data.runSource, 'agent', 'the check run is marked as an agent run');
    const text = JSON.stringify(run);
    assert.ok(/"pace":"brisk"/.test(text) && /"guide":"teach"/.test(text), 'the run carries the pace and guide settings');
    assert.equal(run.data.start.rest, 'classic', 'the run started with standard regrowth');
    assert.deepEqual(run.data.events.find(e => e.type === 'setting' && e.data.name === 'rest')?.data,
      { name: 'rest', from: 'classic', to: 'long', def: 'classic' }, 'changing the rest records the choice for the next bed');
    assert.ok(JSON.stringify(lab.sent).includes('"beside"'), 'the press beside the bed is in the record');
    said.push(`record: beside answered twice and recorded; one won run sent to the stand-in recorder with pace and guide on it (${lab.sent.length} records)`);
    await context.close();
  }
  if (part(9)) await polish();
  // X with the lamp two steps beside the stem still cuts it (2026-12-15 playtest: missed at 15 to 40 px).
  if (part(10)) await keyPlay(chromium, `http://127.0.0.1:${server.address().port}/vine/`, async page => {
    await page.locator('#play:visible').click({ timeout: 2000 }).catch(() => {});
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => vineState().nodes.filter(n => n.alive).length > 9, null, { timeout: 20000 });
    const beside = await page.evaluate(() => { const s = vineState(); return Math.round(s.lamp.x - s.nodes.filter(n => n.alive).at(-1).x); });
    for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight');
    const at = await page.evaluate(() => vineState()); const stem = at.nodes[6];
    for (let i = 0; i < Math.round((stem.y - at.lamp.y) / 14); i++) await page.keyboard.press('ArrowDown');
    const off = await page.evaluate(() => { const s = vineState(); return s.lamp.x - s.nodes[6].x; });
    assert.ok(off > 23 && off < 40, `the lamp is beside the stem (${off.toFixed(0)}, top ${beside})`);
    await page.keyboard.press('x');
    assert.equal(await page.evaluate(() => vineState().cuts), 1, 'X cuts a stem beside the lamp');
  });
  if (part(10)) said.push('keys: X cuts a stem beside the lamp');
  part(0);
  assert.deepEqual(errors, [], 'no console errors');
  console.log(said.join('\n'));
  console.log('check ok');
} finally {
  await browser.close();
  server.close();
}
