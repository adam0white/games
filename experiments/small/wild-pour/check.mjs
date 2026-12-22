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
  const sameDay = async (day, what, steps) => { try { await steps(); return true; } catch (e) { if (await utcDay() === day) throw e; console.log(`${name}: skipped '${what}': the UTC date changed during it`); return false; } };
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
  assert.match(await page.locator('#endClose').innerText(), /All 8 levels poured: \d+ of 24 stars\. There is a new Daily pour every day\./);
  assert.match(await page.evaluate(() => document.activeElement.getAttribute('aria-describedby')), /endClose/, 'the closing line is read with the focused button');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'toDaily', 'the daily is the closing card\'s main button');
  assert.equal(await page.locator('#next').isVisible(), false);
  await page.screenshot({ path: join(SHOTS, `${name}-6-closing.png`) });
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
  assert.deepEqual(errors, [], 'no page or console errors');
  console.log(`${name}: ok`);
  } finally { try { await browser?.close(); } finally { awake?.kill(); } }
}

const which = process.argv[2] ? [process.argv[2]] : ['webkit', 'chromium'];
let failed = 0;
for (const name of which) { try { await run(name); } catch (e) { failed++; console.log(`${name}: FAIL ${e.message}`); } }
server.close();
process.exit(failed ? 1 : 0);
