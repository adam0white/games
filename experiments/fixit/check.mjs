// Phone smoke test for Fix-It Stall: node experiments/fixit/check.mjs [webkit|chromium] [--words|--cold-results|--polish]
// Serves experiments/ on a free port, plays with real touch pointer events on WebKit (iPhone 13) and Chromium (Pixel 7),
// and fails on any page or console error. Screenshots go to $SHOTS (default: a folder in the OS temp directory).
// Levels are played to their end; the open and daily stalls are shortened with ?day= where a whole shift is played.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { answerLab } from '../kit/check/lab-record.mjs';
import assert from 'node:assert/strict';
import { plan, SKILLS } from './moves.js';
import { KINDS, THREAD_EYE, DAILY_STEADY_FROM } from './sim.js';
import { COUNT, levelDef, levelReward, raceFrom, raceTicksText } from './levels.js';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..');
const SHOTS = process.env.SHOTS || join(tmpdir(), 'fixit-shots'); // the build brief sets SHOTS to a scratch folder
const WORD_SHOTS = process.env.WORD_SHOTS || join(SHOTS, 'words');
await mkdir(SHOTS, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/notes/button.js') {
    const body = await readFile(join(root, '../workers/feedback/public/notes/button.js'));
    res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(body);
  }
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
async function until(page, fn, what, ms = 10000, arg) { try { await page.waitForFunction(fn, arg, { timeout: ms }); } catch { throw new Error(`timed out waiting for: ${what}`); } }
let cur = null; // the page under test
const state = (page = cur) => page.evaluate(() => window.fixitState());
const SKILL = { ...SKILLS.competent, react: 0 };

// Do the job on the bench with real touch pointer events, one step per animation frame, the way a thumb would.
// The path comes from moves.js, built from the job's own guide; if the job is not done when the path ends, plan again.
async function doJob(page, label, pointerType = 'touch', singleStage = false) {
  const st0 = await state(page);
  const job = st0.job;
  for (let tries = 0; tries < 15; tries++) {
    const st = await state(page);
    if (st.job !== job || st.over || st.phase !== 'work' || !st.guide) break;
    if (singleStage && st.step !== st0.step) break;
    const steps = plan(st.guide, SKILL, [50, 110]).map(p => p && { type: p.type, x: st.box.x + p.x * st.box.unit, y: st.box.y + p.y * st.box.unit });
    await page.evaluate(async ([steps, job, stepN, pointerType]) => {
      const el = document.getElementById('c'); let last = null;
      const send = (type, x, y) => el.dispatchEvent(new PointerEvent('pointer' + type, { pointerId: 7, pointerType, isPrimary: true, clientX: x, clientY: y, pressure: type === 'up' ? 0 : 0.5, bubbles: true, cancelable: true }));
      for (const p of steps) {
        if (p) { send(p.type, p.x, p.y); last = p; }
        await new Promise(r => requestAnimationFrame(r));
        const s = window.fixitState();
        if (s.job !== job || s.step !== stepN || s.phase !== 'work') { if (last && last.type !== 'up') send('up', last.x, last.y); return; }
      }
      if (last && last.type !== 'up') send('up', last.x, last.y);
    }, [steps, job, st.step, pointerType]);
  }
  const done = await state(page);
  return done;
}
// Do the job with the keyboard: hold Space until the job is done, then let go.
async function keyJob(page, label) {
  const before = await state();
  await page.keyboard.down('Space');
  try { await until(page, ([job, step]) => { const s = window.fixitState(); return s.job !== job || s.step !== step || s.phase !== 'work' || s.over; }, `${label} by keyboard`, 15000, [before.job, before.step]); }
  finally { await page.keyboard.up('Space'); }
}
async function playJob(page, label, pointerType) {
  const before = await state();
  if (pointerType === 'keyboard') { for (let i = 0; i < 3; i++) { const s = await state(); if (s.job !== before.job || s.phase !== 'work' || s.over) break; await keyJob(page, label); } }
  else await doJob(page, label, pointerType);
  await until(page, ([job]) => { const s = window.fixitState(); return s.job !== job || s.over || s.screen === 'end'; }, `job ${label} to finish`, 15000, [before.job]);
  const after = await state();
  assert.ok(after.served + after.lost > before.served + before.lost || after.over, `${label}: job finished`);
  assert.equal(after.lost - after.walked, before.lost - before.walked, `${label}: done before the customer walked off`); // a hurried customer walking off from the queue is not this job's loss
  return after;
}

// Quit to the menu and let the lab record leave before the next navigation (WebKit logs an error for a
// record still being compressed when the page goes away).
async function leave(page) { await page.click('#pause'); await page.click('#quit'); await sleep(300); }
// A level opens on its goal card with the sim waiting; a tap on the canvas starts it.
async function startLevel(page, icon = false) {
  await until(page, () => window.fixitState().card > 0, 'the goal card');
  if (icon) await page.locator('#startLevel').tap();
  else {
    const st = await state(page);
    await page.evaluate(([x, y]) => { const el = document.getElementById('c'); for (const t of ['down', 'up']) el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 2, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true })); }, [st.box.x + 50 * st.box.unit, st.box.y + 50 * st.box.unit]);
  }
  await until(page, () => window.fixitState().card === 0, 'the goal card to go');
}
async function startAt(page, level) {
  await page.goto(`${base}/fixit/?level=${level}`);
  await page.click('#play');
  await startLevel(page);
  return state(page);
}
async function touch(page, points) {
  const { box } = await state(page);
  await page.evaluate(({ box, points }) => {
    const canvas = document.getElementById('c');
    for (const [type, x, y] of points) {
      canvas.dispatchEvent(new PointerEvent(`pointer${type}`, {
        pointerId: 17, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true,
        clientX: box.x + x * box.unit, clientY: box.y + y * box.unit,
      }));
    }
  }, { box, points });
}
// Play every customer until the level or shift ends.
async function playOut(page, label, shot) {
  for (let i = 0; i < 60; i++) {
    const st = await state(page);
    if (st.over || st.screen === 'end') break;
    if (st.phase !== 'work') { await sleep(80); continue; }
    if (shot && st.served === 1) { await sleep(200); await page.screenshot({ path: shot }); shot = null; }
    await playJob(page, `${label} ${st.kind}`);
  }
  await until(page, () => window.fixitState().screen === 'end', `${label}: the end card`, 15000);
  await sleep(450); // the card's buttons take no press in its first 400 ms
  return state(page);
}
const runs = (ctx, outcome) => ctx.labSent.filter(r => r.game === 'fixit' && r.kind === 'run' && (!outcome || r.data.outcome === outcome));
const levelsUpTo = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 1]));
const threeStarsUpTo = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 3]));

// Middle and late game audit: between new repairs the results card was empty. It now shows the next stall item to earn.
async function nextGoal(page) {
  await setSave(page, { bank: 20, sound: false, levels: threeStarsUpTo(15) });
  await startAt(page, 16);
  const st = await playOut(page, 'level 16');
  assert.ok(st.cleared, 'level 16 cleared');
  await until(page, () => window.fixitState().screen === 'end', 'the results card');
  const total = 45 + st.stars;
  assert.match(await page.locator('#newjob [role=img]').first().getAttribute('aria-label'),
    new RegExp(`${66 - total} more stars for the Stall cat`), 'a busy-street result names the next stall item and the stars it needs');
}
async function chapter(page, phone) {
  await setSave(page, { bank: 20, sound: false, levels: threeStarsUpTo(32) });
  await page.goto(`${base}/fixit/`);
  assert.deepEqual((await state(page)).growth, ['shelf', 'sign', 'lights', 'cat'], 'stars finish growing the stall');
  assert.ok(!(await page.locator('.lv[data-level="33"]').isDisabled()), 'clearing chapter two opens chapter three');
  assert.ok(await page.locator('.lv[data-level="34"]').isDisabled(), 'chapter three still unlocks in order');

  let st = await startAt(page, 33);
  assert.ok(st.rule === 'order' && st.choosing && st.order.length > 1, 'picky order is shown before the first repair');
  // Middle and late game audit: the next ticket waited 1.5 s before it glowed, and players tapped the empty bench.
  assert.ok(await page.locator(`#tickets.prompt .ticket[data-ticket="${st.step}"][data-next]`).isVisible(), 'the next picky ticket glows as soon as the choice opens');
  await page.screenshot({ path: join(SHOTS, `${phone}-chapter-order.png`) });
  const wrong = (st.step + 1) % st.order.length;
  await page.locator(`.ticket[data-ticket="${wrong}"]`).click();
  const rejected = await state(page);
  assert.ok(rejected.choosing && rejected.step === st.step, 'a wrong ticket leaves the correct repair pending');
  assert.ok(rejected.customer.left <= st.customer.left - 0.5, 'a wrong ticket costs patience');
  const first = st.step;
  await page.locator(`.ticket[data-ticket="${first}"]`).click();
  st = await state(page);
  assert.ok(!st.choosing && st.kind === st.order[first], 'the first shown ticket opens its repair');
  st = await doJob(page, 'ordered repair', 'touch', true);
  assert.ok(st.choosing && st.step === first + 1, 'completing one repair reveals the next ticket choice');
  await leave(page);

  st = await startAt(page, 34);
  assert.ok(st.rule === 'rush' && st.lanes.length === 2 && st.lanes.every(l => !l.done), 'rush opens two customers at once');
  await page.screenshot({ path: join(SHOTS, `${phone}-chapter-rush.png`) });
  const from = st.station, to = 1 - from;
  const waited = st.lanes.map(l => l.left);
  // Middle and late game audit: players never switched to the impatient customer; the switch was not shown.
  assert.ok(st.lanes[to].left < st.lanes[from].left && await page.locator(`#tickets.prompt .lane[data-lane="${to}"][data-next]`).isVisible(),
    'the rush ticket of the customer who will leave first glows');
  await sleep(250);
  st = await state(page);
  assert.ok(st.lanes.every((l, i) => l.left < waited[i]), 'both rush customers lose patience during play');
  await page.locator(`.lane[data-lane="${to}"]`).click();
  st = await state(page);
  assert.equal(st.station, to, 'the other ticket takes over the repair bench');
  assert.equal(st.kind, st.lanes[to].kind, 'switching shows the other job');
  assert.equal(st.kind, 'dent', 'the other customer brings a kettle');
  const [x, y] = st.guide.at;
  await touch(page, [['down', x, y], ['up', x, y]]);
  const partial = (await state(page)).p;
  assert.ok(partial > 0 && partial < 1, 'one touch fixes only one dent');
  await page.reload();
  st = await state(page);
  assert.ok(st.paused && st.station === to && st.lanes[to].p === partial,
    'an active reload preserves the selected rush customer and unfinished repair');
  await page.click('#resume');
  await page.locator(`.lane[data-lane="${from}"]`).click();
  assert.equal((await state(page)).station, from, 'the first customer remains selectable');
  await page.locator(`.lane[data-lane="${to}"]`).click();
  assert.equal((await state(page)).p, partial, 'switching back preserves an unfinished repair');
  await playJob(page, 'second rush customer');
  await leave(page);

  st = await startAt(page, 35);
  assert.equal(st.rule, 'blackout');
  assert.ok(Number.isFinite(st.lamp), 'blackout has a moving light');
  await until(page, x => Math.abs(window.fixitState().lamp - x) > 4, 'the lamp to swing', 4000, st.lamp);
  await page.screenshot({ path: join(SHOTS, `${phone}-chapter-blackout.png`) });
  await page.click('#pause');
  const stopped = (await state(page)).lamp;
  await sleep(250);
  assert.equal((await state(page)).lamp, stopped, 'the lamp freezes on pause');
  await page.click('#resume');
  await playJob(page, 'a blackout repair');
  await leave(page);

  st = await startAt(page, 36);
  for (let i = 0; i < 2; i++) st = await playJob(page, `boss lead-in customer ${i + 1}`);
  assert.ok(st.rule === 'boss' && st.steps === 3, 'the boss brings three repair stages');
  await page.screenshot({ path: join(SHOTS, `${phone}-chapter-boss.png`) });
  const stage = await doJob(page, 'first boss stage', 'touch', true);
  assert.ok(stage.job === st.job && stage.step === 1 && stage.served === st.served, 'the boss keeps the same customer after stage one');
  const done = await playJob(page, 'remaining boss stages');
  assert.equal(done.served, st.served + 1, 'the boss pays after all three stages');
  if (done.playing) await leave(page);
  else await until(page, () => window.fixitState().screen === 'end', 'boss end card');
}

async function openingAndReload(page) {
  await page.goto(`${base}/fixit/?level=1`);
  const firstTile = page.locator('.lv[data-level="1"] .ss');
  assert.equal(await firstTile.textContent(), '', 'an unplayed tile shows no earned stars');
  await page.evaluate(() => {
    const paint = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (value, ...args) {
      if (value === 'Combo') window.comboFont = this.font;
      return paint.call(this, value, ...args);
    };
  });
  await page.click('#play');
  await sleep(3200);
  const comboFont = await page.evaluate(() => window.comboFont);
  assert.ok(Number(comboFont?.match(/(\d+)px/)?.[1]) >= 13, 'the combo label uses at least 13 CSS pixels');
  const briefing = await state(page);
  assert.ok(briefing.card > 0 && briefing.t === 0, 'the briefing waits for the player to start');
  assert.ok(briefing.introCue, 'the fresh briefing has the new-repair picture');
  await startLevel(page);
  await until(page, () => window.fixitState().cue === 'circle' && window.fixitState().hint > 0, 'the fresh repair draws the circular screw cue');
  const before = await playJob(page, 'first repair before reload');
  await page.click('#pause');
  await page.reload();
  const restored = await state(page);
  assert.ok(restored.paused && restored.screen === 'paused', 'reloading an active level restores it paused');
  assert.deepEqual([restored.level, restored.served, restored.coins, restored.job, restored.bank],
    [before.level, before.served, before.coins, before.job, before.bank], 'the same unpaid repair run survives reload');
  await page.click('#resume');
  await playOut(page, 'finish restored level');
  const end = await state(page);
  assert.equal(end.served, 3, 'the restored last two repairs finish the lesson');
  assert.equal(end.bank, before.bank + levelReward(end.coins, end.stars, 0), 'the restored clear pays exactly once');
  await page.reload();
  assert.equal((await state(page)).screen, 'menu', 'a settled run cannot be restored twice');
  assert.equal(await firstTile.textContent(), '★'.repeat(end.stars), 'a cleared tile shows exactly its earned stars');
}

async function run(page, phone) {
  cur = page;
  const ctx = page.context();
  await page.goto(`${base}/fixit/`);
  await page.evaluate(() => localStorage.setItem('hf-lab-send-localhost', '1'));
  await page.reload();
  await until(page, () => window.fixitState && window.fixitState().screen === 'menu', 'menu');
  assert.match(await page.textContent('#menu'), /The game lab records play/, 'lab notice on the menu');
  const stale = await ctx.newPage();
  await stale.goto(`${base}/fixit/?notice=b`);
  await until(stale, () => window.fixitState?.().screen === 'menu', 'menu with collapsed notice');
  await page.bringToFront();
  // The map: three chapters, level 1 marked next, the rest locked; no open or daily stall yet.
  assert.ok(COUNT >= 44, 'the campaign has at least 44 levels');
  assert.equal(await page.locator('.lv').count(), COUNT, 'the map shows every level');
  const chapters = page.locator('#chapterTabs button');
  assert.equal(await chapters.count(), 3, 'the map has three chapters');
  await chapters.nth(2).click();
  const night = page.locator('.lv[data-level="33"]');
  assert.ok(await night.isVisible() && await night.isDisabled(), 'the third tab shows the locked third chapter');
  await chapters.nth(0).click();
  assert.ok(await page.locator('.lv.next[data-level="1"]').count() === 1 && await page.locator('.lv[data-level="2"]').isDisabled(), 'level 1 next, level 2 locked');
  assert.ok(!(await page.isVisible('#open')) && !(await page.isVisible('#daily')), 'no open or daily stall on a new save');
  assert.equal(await page.textContent('#openLine'), 'Open stall unlocks after level 8.');
  assert.equal(await page.textContent('#dailyLine'), 'Daily stall unlocks after level 3.');
  assert.ok(await page.isHidden('#keyHelp'), 'the desktop key hint stays off the phone menu');
  assert.match(await page.textContent('#play'), /level 1/, 'Play names the next level');
  await sleep(200);
  await page.screenshot({ path: join(SHOTS, `${phone}-1-map.png`) });

  // Level 1: the goal card, the sim waiting behind it, then a tap starts it.
  await page.click('#play');
  let st = await state();
  assert.ok(st.playing && st.screen === 'play' && st.mode === 'level' && st.level === 1, 'Play starts level 1');
  assert.equal(st.kind, 'screw', 'level 1 teaches the screw');
  assert.ok(st.minTouchPx >= 44, `smallest touch target ${st.minTouchPx.toFixed(0)} px`);
  await sleep(500);
  st = await state();
  assert.ok(st.card > 0 && st.t === 0, 'the sim waits behind the goal card');
  await page.screenshot({ path: join(SHOTS, `${phone}-2-goal-card.png`) });
  await startLevel(page);
  assert.equal(await page.getAttribute('#c', 'aria-label'), 'bell. Circle the screw.', 'a single repair needs no step count');
  await sleep(500);
  assert.equal((await state()).hint, 1, 'the ghost finger shows on the first job');
  // A tap beside the job is answered (sound and a ripple) and does no harm.
  st = await state();
  await page.evaluate(([x, y]) => { const el = document.getElementById('c'); for (const t of ['down', 'up']) el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 3, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true })); }, [st.box.x + 2 * st.box.unit, st.box.y + 98 * st.box.unit]);
  // Pause by the button freezes the sim; Keep going resumes it. Losing focus pauses; P resumes.
  await page.click('#pause');
  st = await state(); assert.ok(st.paused && st.screen === 'paused', 'pause button pauses');
  await sleep(300); assert.equal((await state()).t, st.t, 'time stands still while paused');
  await page.click('#resume');
  await until(page, t => window.fixitState().t > t, 'time moves after resume', 3000, st.t);
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  assert.ok((await state()).paused, 'losing focus pauses');
  await page.keyboard.press('p');
  assert.ok(!(await state()).paused, 'P resumes');
  // Play it out, watching every frame that no two people overlap and the goal counts up.
  await page.evaluate(() => {
    window.__gap = Infinity; window.__alpha = []; window.__have = [];
    window.__settlementPaused = null;
    const f = () => {
      const st = window.fixitState(), p = st.people;
      for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) window.__gap = Math.min(window.__gap, Math.abs(p[i].x - p[j].x) - 1.5 * (p[i].R + p[j].R));
      if (st.playing && window.__alpha.length < 400) window.__alpha.push(st.alpha);
      const h = st.goal?.parts[0]?.have; if (h !== undefined && h !== window.__have.at(-1)) window.__have.push(h);
      if (st.cleared && st.playing && window.__settlementPaused === null) {
        document.getElementById('pause').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        window.__settlementPaused = window.fixitState().paused;
      }
      if (st.screen !== 'end') requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  st = await playOut(page, 'level 1', join(SHOTS, `${phone}-3-level-hud.png`));
  assert.ok(st.cleared && st.stars >= 1 && st.over === 'clear', `level 1 cleared with ${st.stars} stars`);
  const resultStats = await page.locator('#endStats b').allTextContents();
  assert.deepEqual(resultStats.slice(0, 2), [`${st.times[1]} s`, `${st.times[1]} s`], 'the first clear shows its saved time as both current and best');
  const gap = await page.evaluate(() => window.__gap), alphas = await page.evaluate(() => window.__alpha), have = await page.evaluate(() => window.__have);
  assert.ok(gap >= 0, `people never overlap (closest bodies ${gap.toFixed(1)} px apart)`);
  assert.ok(alphas.length > 50 && alphas.every(a => a >= 0 && a <= 1), 'drawing blends between ticks by a fraction in 0..1');
  assert.deepEqual(have, [0, 1, 2, 3], 'the goal counter counts each fix');
  assert.equal(await page.evaluate(() => window.__settlementPaused), false, 'pause during the win animation cannot interrupt settlement');
  assert.match(await page.textContent('#endTitle'), /Level 1 cleared/, 'the cleared card');
  assert.ok(await page.isVisible('#next'), 'Next level on the cleared card');
  assert.equal(st.levels[1], st.stars, 'stars saved');
  assert.equal(st.bank, st.coins + st.stars * 5, 'coins and the star bonus banked');
  const clearedSave = await page.evaluate(() => JSON.parse(localStorage.getItem('fixit-save')));
  await stale.locator('#sound1').evaluate(button => button.click());
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('fixit-save'))), { ...clearedSave, sound: !clearedSave.sound });
  await stale.locator('#sound1').evaluate(button => button.click());
  await stale.close();
  await page.screenshot({ path: join(SHOTS, `${phone}-4-cleared.png`) });
  await sleep(300);
  const r1 = runs(ctx, 'won');
  assert.equal(r1.length, 1, 'the cleared level sent once, as won (kit/home.js counts it as a win)');
  assert.ok(r1[0].data.summary.level === 1 && r1[0].data.summary.cleared === true && r1[0].data.summary.stars === st.stars, 'the run summary names the level, the clear and the stars');
  assert.ok(r1[0].data.events.filter(e => e.type === 'repair').length === 3, 'repairs recorded');

  // Next: level 2 with its goal card; then pause and Menu sends 'left' without banking its coins.
  await page.click('#next');
  st = await state();
  assert.ok(st.level === 2 && st.card > 0 && st.kind === 'pin', 'Next starts level 2, which teaches the pin');
  await startLevel(page);
  await playJob(page, 'level 2 pin');
  const before = await state(); assert.ok(before.coins > 0, 'coins earned before leaving');
  await page.click('#pause'); await page.click('#quit');
  st = await state();
  assert.equal(st.screen, 'menu', 'Menu from the pause card');
  assert.equal(st.bank, before.bank, 'leaving a campaign level does not bank its repair coins');
  assert.ok(!st.levels[2], 'a level left early is not cleared');
  assert.equal(await page.textContent('#bank'), String(st.bank), 'the menu shows the bank balance');
  await sleep(300);
  assert.equal(runs(ctx).at(-1).data.outcome, 'left', 'quitting is sent as left');
  assert.equal(await page.locator('.lv.next[data-level="2"]').count(), 1, 'level 2 is next on the map');
  // The save survives a reload.
  const blob = await page.evaluate(() => localStorage.getItem('fixit-save'));
  await page.reload();
  await until(page, () => window.fixitState && window.fixitState().screen === 'menu', 'menu after reload');
  assert.equal(await page.evaluate(() => localStorage.getItem('fixit-save')), blob, 'save blob unchanged by a reload');
  assert.ok((await state()).levels[1] >= 1, 'stars kept across a reload');

  // Replaying level 1 can earn an improved star bonus once. Neither clear banks any repair pay.
  await setSave(page, { levels: { 1: 1 }, bank: 70, sound: false });
  await page.reload();
  await page.click('.lv[data-level="1"]');
  await startLevel(page);
  st = await playOut(page, 'level 1 star improvement');
  assert.ok(st.cleared && st.coins > 0 && st.stars > 1, 'level 1 replay improves on one star');
  const improved = st.stars;
  assert.equal(st.bank, 70 + (improved - 1) * 5, 'a replay banks only improved stars');
  await page.click('#again');
  await startLevel(page);
  st = await playOut(page, 'level 1 repeated clear');
  assert.ok(st.cleared && st.coins > 0, 'the repeated clear earns repair pay in the level');
  assert.equal(st.bank, 70 + (Math.max(improved, st.stars) - 1) * 5, 'repeated clears cannot farm level 1');

  // One paid repair then hands off: level 19 fails as soon as someone walks off.
  await setSave(page, { levels: levelsUpTo(18), bank: 30, sound: false });
  await page.reload();
  await page.click('.lv[data-level="19"]');
  st = await state(); assert.equal(st.level, 19, 'a map tile starts its level');
  await startLevel(page);
  await playJob(page, 'first repair before a failed level');
  await until(page, () => window.fixitState().screen === 'end', 'level 19 to fail', 20000);
  await sleep(300);
  st = await state();
  assert.ok(!st.cleared && st.over === 'lost' && !st.levels[19], 'level 19 failed');
  assert.ok(st.coins > 0 && st.bank === 30 && st.attempts[19] === 1, 'a failed run records one attempt and banks no repair coins');
  assert.ok(!(await page.isVisible('#assist')), 'the helper does not appear after one failure');
  assert.equal(await page.textContent('#endTitle'), 'Someone walked off', 'the failed card says why');
  assert.ok(!(await page.isVisible('#next')) && (await page.getAttribute('#again', 'class')) === 'main', 'Try again is the main button, no Next');
  await page.screenshot({ path: join(SHOTS, `${phone}-5-failed.png`) });
  await page.evaluate(() => document.activeElement?.blur()); await sleep(600);
  await page.keyboard.press(' '); await sleep(200);
  assert.equal((await state()).screen, 'end', 'Space, the repair key, does not leave a lost card');
  await page.click('#again');
  st = await state();
  assert.ok(st.playing && st.level === 19 && st.card > 0, 'one tap restarts the level');
  await sleep(200);
  const fail = runs(ctx, 'closed').at(-1);
  assert.ok(fail.data.summary.level === 19 && fail.data.summary.cleared === false && fail.data.summary.why === 'lost', 'the failed level is sent as closed, not cleared');
  assert.ok(!st.assisted, 'regular Retry starts without help');
  await leave(page);
  st = await state();
  assert.equal(st.attempts[19], 1, 'leaving a retry does not count as another failed attempt');
  assert.ok(!(await page.isVisible('#menuAssist')), 'the menu has no helper after one failure');
  await page.click('#play');
  await startLevel(page);
  await until(page, () => window.fixitState().screen === 'end', 'second level 19 failure', 20000);
  st = await state();
  assert.equal(st.attempts[19], 2, 'two failed runs unlock help for this level');
  assert.ok(await page.isVisible('#assist'), 'help is offered on the second failed card');
  assert.ok(await page.getAttribute('#assist', 'aria-label'), 'the helper has an accessible name');
  await page.screenshot({ path: join(SHOTS, `${phone}-assist-offer.png`) });
  await page.reload();
  assert.equal((await state()).attempts[19], 2, 'the offer survives reload');
  assert.ok(await page.isVisible('#menuAssist'), 'eligible players can choose help from the reloaded menu');
  await page.click('#play');
  assert.ok(!(await state()).assisted, 'eligible map play still starts without help');
  await leave(page);
  await page.click('#menuAssist');
  st = await state();
  assert.ok(st.assisted && st.card > 0 && st.assists[19] === 1, 'the icon opts in and records one use');
  await startLevel(page);
  await sleep(300);
  st = await state();
  assert.ok(st.clock > 0 && st.customer.patience - st.customer.left < st.t * 0.9, 'assistance slows the patience clock');
  st = await playOut(page, 'assisted level 19');
  assert.ok(st.cleared && st.stars >= 1 && st.stars <= 2, 'the assisted clear awards at most two stars');
  const helped = runs(ctx, 'won').at(-1);
  assert.equal(helped.data.summary.assisted, true, 'the closed lab summary identifies the helper');
  assert.ok(helped.data.events.some(e => e.type === 'assist'), 'the lab run records choosing the helper');
  await page.reload();
  assert.equal((await state()).assists[19], 1, 'helper use survives reload');

  // Every job, forced with ?only= (the open stall with one job), done once with real pointer events.
  for (const kind of KINDS) {
    await page.goto(`${base}/fixit/?seed=3&only=${kind}`);
    await page.click('#play');
    st = await state();
    assert.ok(st.kind === kind && st.mode === 'open' && st.card === 0, `only=${kind}`);
    if (kind === 'thread') {
      // The thumb holds a knob with the thread tip drawn straight above it, so the thumb stays well below the eye.
      // (This replaced a check that the thumb stayed 55 px to the side: the side offset was what made the tip hard to aim.)
      const { to, eye, tipUp } = st.guide;
      assert.ok((to[1] - eye[1] - THREAD_EYE) * st.box.unit >= 50 && to[0] === eye[0] && tipUp > 0, `steering keeps the thumb at least 50 px below the needle eye's catch ring (${((to[1] - eye[1] - THREAD_EYE) * st.box.unit).toFixed(0)} px)`);
    }
    if (kind === 'thread' || kind === 'trace') {
      // While the tip is steered, a magnified view shows the tip and its target, clear of both the target and the thumb.
      const { box, guide } = st, at = ([x, y]) => [box.x + x * box.unit, box.y + y * box.unit];
      const press = at(guide.from ?? guide.pts[0]), target = kind === 'thread' ? at(guide.eye) : at([guide.pts[0][0], guide.pts[0][1] - guide.tipUp]);
      await page.evaluate(([x, y]) => { const el = document.getElementById('c'); const send = (t, dy) => el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 8, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y + dy, bubbles: true, cancelable: true })); send('down', 0); send('move', 4); }, press);
      await until(page, () => window.fixitState().loupe, `the magnified view while steering the ${kind}`, 3000);
      const { loupe } = await state();
      const far = ([x, y], gap) => Math.hypot(x - loupe.x, y - loupe.y) >= loupe.r + gap;
      assert.ok(loupe.kind === kind && loupe.r * 2 >= 80 && far(target, 8) && far([press[0], press[1] + 4], 30), `the ${kind} magnifier is big and clear of the target and the thumb (${JSON.stringify(loupe)})`);
      await page.evaluate(([x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent('pointerup', { pointerId: 8, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y + 4, bubbles: true, cancelable: true })), press);
      await until(page, () => window.fixitState().loupe === null, 'the magnifier to go when the thumb lifts', 2000);
    }
    if (['oil', 'zip', 'spring', 'thread', 'wind', 'balance', 'trace'].includes(kind)) { await sleep(400); await page.screenshot({ path: join(SHOTS, `${phone}-job-${kind}.png`) }); }
    await playJob(page, kind);
    await leave(page);
  }

  // The open stall: shown after level 8 (or an old shift). Leaving after four repairs keeps a new job; fewer does not (note #150).
  for (const [jobs, want] of [[1, 3], [4, 4]]) {
    await page.goto(`${base}/fixit/?seed=7&day=200&two=0`); await setSave(page, { shifts: 1 }); await page.reload();
    await page.click('#open');
    assert.equal((await state()).mode, 'open', 'the open stall');
    for (let i = 0; i < 12; i++) { st = await state(); if (st.served >= jobs) break; if (st.phase !== 'work') { await sleep(100); continue; } await playJob(page, `open stall ${st.kind}`); }
    st = await state(); assert.ok(st.served >= jobs && st.playing, `${jobs} fixed and still in the shift`);
    await leave(page); assert.equal((await state()).unlocked.length, want, `left after ${jobs}: ${want} jobs`);
  }
  // A two-repair job.
  await page.goto(`${base}/fixit/?seed=4&two=1&ramp=3`); await setSave(page, { shifts: 1 }); await page.reload();
  await page.click('#open');
  st = await state();
  assert.equal(st.steps, 2, 'a job with two repairs');
  assert.match(await page.getAttribute('#c', 'aria-label'), /Repair 1 of 2/);
  // A two-step job shows both steps as pictures from the start, on the bench and on the customer's slip, big enough to
  // see on a phone; when the first is done it is ticked and the second is lit, and a beat marks the change.
  await until(page, () => { const s = window.fixitState(); return s.chips?.length === 2 && s.chips[0].now && !s.chips[1].now && s.slip?.steps === 2; }, 'a two-step job showing its two steps as pictures on the bench and on the slip', 3000);
  st = await state();
  assert.ok(st.chips.every(c => c.r * 2 >= 28), `step pictures at least 28 px across (${st.chips.map(c => Math.round(c.r * 2))})`);
  await doJob(page, 'two: first step', 'touch', true);
  await until(page, () => { const s = window.fixitState(); return s.step === 1 && s.chips?.[0].done && s.chips[1].now && s.stepBeat !== null; }, 'the first step ticked, the second lit, and the step beat playing');
  assert.match(await page.getAttribute('#c', 'aria-label'), /Repair 2 of 2/);
  await page.screenshot({ path: join(SHOTS, `${phone}-two-step.png`) });
  st = await state();
  await playJob(page, `two: ${st.customer.kinds.join('+')}`);
  await leave(page);
  // A golden customer (?golden=1 makes every customer golden): two repairs, four times the pay.
  await page.goto(`${base}/fixit/?seed=8&golden=1&ramp=1`);
  await page.click('#open');
  st = await state();
  assert.ok(st.golden && st.customer.golden && st.steps === 2, 'a golden customer brings two repairs');
  const coins0 = st.coins;
  await playJob(page, `golden ${st.customer.kinds.join('+')}`);
  st = await state();
  assert.ok(st.coins - coins0 >= 16, `a golden job pays four times over (${st.coins - coins0} coins)`);
  await leave(page);
  // A coin-goal level splits each pay where it is seen: the repair's price goes to the goal, the whole pay to the wallet.
  await setSave(page, { levels: { 1: 1, 2: 1, 3: 1 }, sound: false });
  st = await startAt(page, 4);
  assert.match(await page.textContent('#briefText'), /40 green tokens.*2 or 3.*gold coins/);
  assert.match(await page.textContent('#briefText'), /Tap \+2.*tip 2 coins.*lose a heart/);
  assert.ok(st.goal.parts.some(p => p.kind === 'coins'), 'level 4 has a coin goal');
  await playJob(page, 'coin goal: first job');
  st = await state();
  const goalPart = st.goal.parts.find(p => p.kind === 'coins');
  assert.ok(st.pay?.toGoal && st.pay.wage === goalPart.have && st.pay.coins >= st.pay.wage, `the pay names the goal share apart from the wallet's (${JSON.stringify(st.pay)}, goal ${goalPart.have})`);
  await leave(page);

  // An old save from before the map: coins and shop kept, the levels that teach its jobs done, once.
  await setSave(page, { v: 1, bank: 321, best: 88, shifts: 4, served: 40, unlocked: ['screw', 'pin', 'dent', 'wheel', 'rub', 'clock'], owned: ['teal', 'copper'], awning: 'copper', sound: true, days: {} });
  await page.goto(`${base}/fixit/`);
  st = await state();
  assert.deepEqual([st.bank, st.awning, st.migrated, st.next], [321, 'copper', 4, 5], 'old save: coins and awning kept, levels 1 to 4 done, level 5 next');
  assert.deepEqual(st.levels, { 1: 1, 2: 1, 3: 1, 4: 1 }, 'old save: one star each');
  assert.ok(st.openStall && st.dailyOpen && await page.isVisible('#open'), 'old save: the open and daily stalls stay open');
  assert.match(await page.textContent('#migrated'), /levels 1 to 4/i, 'the menu says what was carried over');
  await page.screenshot({ path: join(SHOTS, `${phone}-6-old-save.png`) });
  await page.reload();
  st = await state();
  assert.ok(st.migrated === 0 && st.levels[4] === 1 && st.bank === 321, 'the carry-over happens once and is saved');
  await setSave(page, { v: 1, bank: 0, shifts: 0, sound: true });
  await page.reload();
  assert.deepEqual((await state()).levels, {}, 'an unplayed old save starts at level 1');

  // The shop: buy the cheapest thing; it is kept.
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('fixit-save')); s.bank = 500; localStorage.setItem('fixit-save', JSON.stringify(s)); });
  await page.goto(`${base}/fixit/`);
  await page.click('#toShop');
  await page.click('[data-item="copper"]');
  st = await state();
  assert.ok(st.owned.includes('copper') && st.awning === 'copper' && st.bank === 450, 'awning bought and in use');
  await page.click('[data-item="cat"]');
  await sleep(300);
  await page.screenshot({ path: join(SHOTS, `${phone}-7-shop.png`) });
  await page.reload();
  st = await state();
  assert.ok(st.owned.includes('copper') && st.owned.includes('cat') && st.bank === 170, 'purchases saved');
  const buys = ctx.labSent.filter(r => r.game === 'fixit' && r.data?.outcome === 'between-runs').map(r => r.data.events[0]);
  assert.deepEqual(buys.map(e => e.data.item), ['copper', 'cat'], 'purchases recorded');
  await page.click('#sound1');
  assert.equal((await state()).sound, false);
  await page.reload();
  assert.equal(await page.textContent('#sound1'), 'Sound: off', 'sound setting kept');
  // Stars earn the lights (40) and the cat (66): the shop shows them owned and never charges for them (2026-12-02).
  const keep = await page.evaluate(() => localStorage.getItem('fixit-save'));
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('fixit-save')); s.bank = 500; s.owned = ['teal']; s.levels = Object.fromEntries(Array.from({ length: 22 }, (_, i) => [i + 1, 3])); localStorage.setItem('fixit-save', JSON.stringify(s)); });
  await page.reload();
  await page.click('#toShop');
  await page.locator('[data-item="cat"]').evaluate(b => b.click());
  await page.locator('[data-item="lights"]').evaluate(b => b.click());
  assert.equal((await state()).bank, 500, 'earned stall items cost nothing');
  assert.equal(await page.locator('[data-item="cat"]').textContent(), 'Owned', 'the earned cat shows as owned');
  // The tea urn open in two tabs: a level bought in one makes the other's 80 stale; a click there charges nothing and
  // shows the new price, and a second click buys at that price (2026-12-02; it charged 176 under an 80 button).
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('fixit-save')); s.bank = 500; s.tools = { ...s.tools, tea: 0 }; localStorage.setItem('fixit-save', JSON.stringify(s)); });
  await page.reload(); await page.click('#toShop');
  const other = await ctx.newPage();
  await other.goto(`${base}/fixit/`); await other.click('#toShop'); await other.click('[data-item="tea"]');
  const wallet = p => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('fixit-save')); return [s.bank, s.tools.tea]; });
  assert.deepEqual(await wallet(other), [420, 1], 'the other tab buys the first tea level for 80');
  await other.close();
  assert.equal(await page.locator('[data-item="tea"]').textContent(), 'Buy 80', 'this tab still shows the old price');
  await page.click('[data-item="tea"]');
  assert.deepEqual(await wallet(page), [420, 1], 'a click on the stale price charges nothing');
  const fresh = await page.locator('[data-item="tea"]').textContent();
  await page.click('[data-item="tea"]');
  assert.deepEqual(await wallet(page), [420 - Number(fresh.replace(/\D/g, '')), 2], `the redrawn price (${fresh}) buys the next level`);
  await page.evaluate(v => localStorage.setItem('fixit-save', v), keep);
  await page.reload();

  await nextGoal(page);
  await chapter(page, phone);
}

// A browser context that captures lab records and collects every page error, console error and failed request.
async function open(browser, options) {
  const context = await browser.newContext({ locale: 'en-US', ...options }), page = await context.newPage(), errors = [];
  const lab = await answerLab(context, base);
  context.labSent = lab.sent;
  page.on('pageerror', e => errors.push(e.stack ?? String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  lab.watchFailures(page, r => {
    const why = r.failure()?.errorText ?? '';
    // The notes button fetches the current page to hash its build. Reload can cancel that background GET.
    const buildLookup = r.resourceType() === 'fetch' && r.method() === 'GET' && r.url() === `${base}/fixit/`;
    if (!(buildLookup && /abort|cancel/i.test(why))) errors.push(`request failed: ${r.url()} (${why})`);
  });
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  cur = page;
  return { context, page, errors };
}
const setSave = (page, blob) => page.evaluate(b => { localStorage.setItem('fixit-save', JSON.stringify(b)); localStorage.setItem('hf-lab-send-localhost', '1'); }, blob);

// Exercise the menu with the same controls a new player gets, including the kit's recording choice.
async function checkPhoneMenus(browser, device) {
  const { context, page, errors } = await open(browser, device);
  try {
    await page.goto(`${base}/fixit/`);
    const menu = page.locator('#menu');
    const notice = menu.locator('.lab-notice');
    const privacy = await notice.getByRole('link').boundingBox();
    const availableJobs = /jobs unlocked/i.test(await menu.locator('.stats').innerText());
    await page.getByRole('button', { name: 'Busy street' }).tap();
    const chapterExplained = /level 15/i.test(await page.locator('#playLine').innerText());
    await page.getByRole('button', { name: 'Stall shop' }).tap();
    const back = page.locator('#shop .back');
    const bottom = await back.evaluate(el => el.getBoundingClientRect().bottom);
    const backVisible = bottom <= await page.evaluate(() => innerHeight);
    await back.tap();
    await page.locator('#play').tap();
    await page.locator('#pause').tap();
    await page.getByRole('checkbox').uncheck();
    await page.locator('#quit').tap();
    await page.reload();
    const optOutExplained = /recording is off/i.test(await notice.innerText());
    await page.locator('#play').tap();
    await page.locator('#pause').tap();
    assert.equal(await page.getByRole('checkbox').isChecked(), false, 'recording choice survives reload');
    await page.getByRole('checkbox').check();
    await page.locator('#quit').tap();
    assert.match(await notice.innerText(), /The game lab records play/, 'turning recording back on restores the disclosure');
    assert.deepEqual(
      { privacyTarget: privacy.width >= 44 && privacy.height >= 44, availableJobs, chapterExplained, backVisible, optOutExplained },
      { privacyTarget: true, availableJobs: true, chapterExplained: true, backVisible: true, optOutExplained: true },
      'menu offers a thumb-sized Privacy link, names the job unlocks and locked chapter, shows Back, and reflects recording consent'
    );
    assert.deepEqual(errors, [], 'phone menus have no page errors');
  } finally {
    await context.close();
  }
}

async function checkNightPace(browser, device) {
  const { context, page, errors } = await open(browser, device);
  try {
    await page.goto(`${base}/fixit/?level=42&lang=tr&labRunSource=agent`);
    await setSave(page, { levels: levelsUpTo(41), sound: false });
    await page.reload();
    await page.click('#optsMenu');
    const row = page.getByRole('group', { name: 'Gece pazarı zorluğu' });
    assert.equal(await row.getByRole('button', { name: 'Standart' }).getAttribute('aria-pressed'), 'true');

    const patience = () => page.evaluate(() => window.fixitSim().lv.patience);
    await page.click('#play');
    assert.equal(await patience(), levelDef(42).patience);
    await leave(page);
    if (!(await row.isVisible())) await page.click('#optsMenu');
    const choice = () => runs(context, 'between-runs').flatMap(r => r.data.events).find(e => e.type === 'setting' && e.data?.name === 'nightPace')?.data;
    const recorded = page.waitForResponse(r => r.url().endsWith('/lab/api/linked') && !!choice());
    await row.getByRole('button', { name: 'Artan' }).click();
    await recorded;
    assert.deepEqual([choice().from, choice().to], ['standard', 'rising']);
    await page.reload();
    await page.click('#optsMenu');
    assert.equal(await row.getByRole('button', { name: 'Artan' }).getAttribute('aria-pressed'), 'true');
    await page.click('#play');
    const risingPatience = levelDef(42, 'rising').patience;
    assert.equal(await patience(), risingPatience);

    await page.click('#pause');
    await page.evaluate(() => localStorage.setItem('fixit:set:nightPace', 'standard'));
    await page.reload();
    assert.equal((await state(page)).screen, 'paused');
    assert.equal(await patience(), risingPatience, 'a resumed level keeps its original pace after the stored choice changes');
    const settled = page.waitForResponse(r => r.url().endsWith('/lab/api/linked') && runs(context, 'left').some(run => run.data.start?.resumed));
    await page.click('#quit');
    await settled;
    assert.deepEqual(runs(context, 'left').map(r => r.data.start.nightPace), ['standard', 'rising']);
    assert.deepEqual(errors, [], 'Night market difficulty has no page errors');
  } finally {
    await context.close();
  }
}

// A small screen, 360 x 640: the map, a goal card, each new job, a cleared card and a failed card.
async function small(browser) {
  const { context, page, errors } = await open(browser, { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(`${base}/fixit/`);
  await setSave(page, { owned: ['teal', 'cat', 'lights', 'radio', 'charm'], awning: 'teal', sound: false, levels: { ...levelsUpTo(13), 1: 3, 2: 3, 3: 2, 5: 3 } });
  await page.reload();
  await page.screenshot({ path: join(SHOTS, 'small-1-map.png') });
  await page.click('#play');
  let st = await state(page);
  assert.ok(st.level === 14 && st.minTouchPx >= 44, `360 px wide: level 14, smallest touch target ${st.minTouchPx.toFixed(0)} px`);
  assert.equal(st.hearts, 4, 'the horseshoe gives a fourth heart');
  await sleep(400);
  await page.screenshot({ path: join(SHOTS, 'small-2-goal-card.png') });
  await startLevel(page);
  await sleep(300);
  await page.screenshot({ path: join(SHOTS, 'small-3-thread.png') });
  // The purchased radio on the shelf at 360 × 640 shows the tune even with sound off.
  const radioFrames = new Set();
  for (let i = 0; i < 6; i++) {
    radioFrames.add(await page.locator('#c').evaluate(canvas => {
      const scale = canvas.width / innerWidth;
      const pixels = canvas.getContext('2d').getImageData(300 * scale, 147 * scale, 32 * scale, 19 * scale);
      return pixels.data.join(',');
    }));
    await sleep(110);
  }
  assert.ok(radioFrames.size >= 2, 'the radio face visibly changes as its notes play');

  await leave(page);
  for (const kind of ['oil', 'zip', 'spring']) {
    await page.goto(`${base}/fixit/?seed=3&only=${kind}`);
    await page.click('#play'); await sleep(500);
    await page.screenshot({ path: join(SHOTS, `small-job-${kind}.png`) });
    await leave(page);
  }
  // At 360 px the magnifier opens over the bench corner where the stall cat sits: the cat must not cover it.
  for (const kind of ['thread', 'trace']) {
    await page.goto(`${base}/fixit/?seed=3&only=${kind}`);
    await setSave(page, { owned: ['cat'], shifts: 1, sound: false }); await page.reload();
    await page.click('#play'); await sleep(500);
    st = await state(page);
    const at = ([x, y]) => [st.box.x + x * st.box.unit, st.box.y + y * st.box.unit], press = at(st.guide.from ?? st.guide.pts[0]);
    await page.evaluate(([x, y]) => { const el = document.getElementById('c'); for (const [t, dy] of [['down', 0], ['move', 4]]) el.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y + dy, bubbles: true, cancelable: true })); }, press);
    await until(page, () => window.fixitState().loupe && window.fixitState().cat, `the ${kind} magnifier with the cat in the stall`, 3000);
    st = await state(page);
    const { loupe: L, cat: c } = st, gap = Math.hypot(Math.max(c.x - L.x, 0, L.x - c.x - c.w), Math.max(c.y - c.h - L.y, 0, L.y - c.y));
    assert.ok(c.hidden || gap >= L.r, `360 px: the cat does not cover the ${kind} magnifier (${JSON.stringify({ L, c })})`);
    await page.screenshot({ path: join(SHOTS, `small-loupe-${kind}.png`) });
    await page.evaluate(([x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y + 4, bubbles: true, cancelable: true })), press);
    await leave(page);
  }
  await page.goto(`${base}/fixit/?level=1`);
  await page.click('#play'); await startLevel(page);
  // At 360 px every person in the queue stands fully on the screen and the stall cat sits clear of them.
  await until(page, () => window.fixitState().people.filter(p => p.who === 'queue').length >= 2, 'two people in the queue', 8000);
  await sleep(1200);
  st = await state(page);
  const queue = st.people.filter(p => p.who === 'queue' && p.x - 1.5 * p.R > -20);
  assert.ok(queue.length >= 2 && queue.every(p => p.x - 1.5 * p.R >= 0 && p.x + 1.5 * p.R <= 360), `360 px: the queue is fully on screen (${JSON.stringify(queue)})`);
  assert.ok(st.cat && queue.every(p => st.cat.y - st.cat.h > p.base || st.cat.x > p.x + 1.5 * p.R || st.cat.x + st.cat.w < p.x - 1.5 * p.R), `360 px: the cat sits clear of the queue (${JSON.stringify(st.cat)})`);
  await page.screenshot({ path: join(SHOTS, 'small-queue.png') });
  await playOut(page, 'small level 1');
  await page.screenshot({ path: join(SHOTS, 'small-4-cleared.png') });
  await page.goto(`${base}/fixit/?level=19`);
  await setSave(page, { levels: levelsUpTo(18), sound: false });
  await page.reload();
  await page.click('#play'); await startLevel(page);
  await until(page, () => window.fixitState().screen === 'end', 'level 19 to fail', 20000);
  await sleep(300);
  await page.screenshot({ path: join(SHOTS, 'small-5-failed.png') });
  // A level lost to a walk-off ends with the sim still in the walk-off and its time a hair below zero. The object must
  // stay on the bench, faded, not slide off the screen (an out-of-range alpha is ignored by Chromium's canvas).
  st = await state(page);
  const bo = st.benchObject;
  assert.ok(bo && bo.alpha >= 0 && bo.alpha <= 1 && bo.dy <= 0.1 * 100 * st.box.unit, `the walked-off object stays on the bench (${JSON.stringify(bo)})`);
  assert.deepEqual(errors, [], 'page errors on the small screen');
  await context.close();
}

// A later shift on a phone with reduced motion and the radio on: the hint rules for a familiar job, the regular
// and the silly things on their object, then no more touches until the customers walk off and the hearts run out.
async function lateShift(browser, device) {
  const { context, page, errors } = await open(browser, { ...device, reducedMotion: 'reduce' });
  await page.goto(`${base}/fixit/`);
  const seen = Object.fromEntries(KINDS.map(k => [k, 5]));
  await setSave(page, { shifts: 3, sound: true, regular: 4, seen, unlocked: KINDS, owned: ['teal', 'radio', 'charm', 'cat'], awning: 'teal' });
  await page.goto(`${base}/fixit/?seed=5&ramp=5&day=200&two=0`);
  await page.click('#open');
  let st = await state();
  assert.equal(st.hearts, 4, 'four hearts with the horseshoe');
  await sleep(300);
  assert.equal((await state()).hint, 0, 'no hint at first on a job seen many times');
  await until(page, () => window.fixitState().hint === 0.5, 'a faint hint after 1.5 s without progress', 4000);
  for (let i = 0; i < 12; i++) {
    st = await state();
    if (st.customer.regular) break;
    if (st.phase !== 'work') { await sleep(100); continue; }
    await playJob(page, `late ${st.kind}`);
  }
  st = await state();
  assert.ok(st.customer.regular, 'the regular comes as the sixth customer');
  await until(page, () => window.fixitState().phase === 'work', 'the regular\'s job');
  await sleep(400);
  await page.screenshot({ path: join(SHOTS, 'regular.png') });
  await playJob(page, 'the regular');
  st = await state();
  assert.equal(st.lost - st.walked, 0, 'no customer at the counter was lost while played'); // hurried customers may walk off from the queue
  // Hands off: every customer from here walks off.
  await until(page, () => window.fixitState().screen === 'end', 'the hearts to run out', 90000);
  st = await state();
  assert.equal(st.lost, 4, 'four customers walked off');
  assert.equal(await page.textContent('#endTitle'), 'Out of hearts', 'end card title for hearts');
  await page.screenshot({ path: join(SHOTS, 'hearts-end.png') });
  await sleep(300);
  const run = context.labSent.filter(r => r.game === 'fixit' && r.kind === 'run' && r.data.outcome === 'closed').at(-1);
  assert.equal(run?.data.summary.why, 'hearts', 'the lab run says the hearts ran out');
  assert.ok(run.data.events.some(e => e.type === 'repair' && e.data.ok === false), 'lost repairs are recorded');
  assert.equal(run.data.events.filter(e => e.type === 'repair' && e.data.ok === false).length, st.lost, 'the loss that ends the shift is in its run');
  await page.reload();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fixit-save')).regular), 5, 'the regular\'s visit is saved');
  assert.deepEqual(errors, [], 'page errors in the late shift');
  await context.close();
}

// Desktop: a wide window, a mouse, no touch. Every job by mouse, and every job by keyboard (hold Space).
async function desktop(browser) {
  const { context, page, errors } = await open(browser, { viewport: { width: 1280, height: 800 } });
  await page.goto(`${base}/fixit/`);
  await setSave(page, { shifts: 2, seen: Object.fromEntries(KINDS.map(k => [k, 1])) });
  for (const how of ['mouse', 'keyboard']) for (const kind of KINDS) {
    await page.goto(`${base}/fixit/?seed=3&only=${kind}`);
    if (how === 'mouse' && kind === 'screw') assert.match(await page.innerText('#keyHelp'), /Hold Space/, 'the menu names the default repair key');
    await page.click('#play');
    const st = await state();
    assert.ok(st.minTouchPx >= 44);
    if (kind === 'clock' && how === 'mouse') { await sleep(500); await page.screenshot({ path: join(SHOTS, 'desktop.png') }); }
    await playJob(page, `${kind} by ${how}`, how);
    if (kind === 'sew' && how === 'keyboard') await page.screenshot({ path: join(SHOTS, 'desktop-keyboard-sew.png') });
    await leave(page);
  }
  // Space held through the end of a shift (the key repeating) must not start the next one from the end card.
  await page.goto(`${base}/fixit/?seed=3&only=chain&day=5`);
  await page.click('#play');
  await page.keyboard.down('Space');
  await until(page, () => window.fixitState().screen === 'end', 'the short shift to end with Space held', 15000);
  for (let i = 0; i < 4; i++) { await page.keyboard.down('Space'); await sleep(250); } // Playwright sends these as repeats
  await page.keyboard.up('Space');
  await sleep(300);
  assert.equal((await state()).screen, 'end', 'a held Space does not skip the end card');
  // Pausing with Space held lifts the keyboard's finger.
  await page.goto(`${base}/fixit/?seed=3&only=glue`);
  await page.click('#play');
  await page.keyboard.down('Space');
  await until(page, () => window.fixitState().keyboard && window.fixitState().p > 0, 'the glue job under way by keyboard');
  await page.keyboard.press('p');
  await page.keyboard.up('Space');
  assert.ok(!(await state()).keyboard, 'pause lets go of the keyboard finger');
  await page.click('#resume');
  const p0 = (await state()).p; await sleep(1500);
  assert.ok((await state()).p <= p0 + 0.01, 'nothing carries on after resume without a key held');
  await leave(page);
  // The pin needs two separate Up presses. Neither held Space nor arrow autorepeat can finish it.
  await page.goto(`${base}/fixit/?keys=1&only=pin&two=1`);
  await page.click('#optsMenu');
  await page.click('#prefsMenu [data-setting="repairKeys"] [data-value="arrows"]');
  assert.match(await page.textContent('.kit-keys.assist'), /arrows in order/);
  await page.click('#play');
  const prompt = page.locator('#repairKeys [aria-hidden=true]');
  assert.equal(await prompt.textContent(), '↑ ↑');
  await page.keyboard.down('Space');
  assert.ok(!(await state()).keyboard);
  await page.keyboard.up('Space');
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('ArrowUp');
  await page.keyboard.up('ArrowUp');
  assert.equal(await prompt.textContent(), '↑');
  await page.keyboard.press('ArrowUp');
  await until(page, () => window.fixitState().step === 1, 'the pin is out');
  assert.equal(await prompt.textContent(), '↑ → ↓ ←');
  assert.ok(!(await state()).keyboard, 'the screw needs its own sequence');
  await leave(page);
  await startAt(page, 7);
  await page.keyboard.press('p');
  assert.ok((await state()).paused);
  await page.click('#resume');
  await until(page, () => !window.fixitState().paused && window.fixitState().clock > 0.5, 'level 7 clock after resume');
  await leave(page);
  assert.deepEqual(errors, [], 'page errors on desktop');
  await context.close();
}

// The daily stall: the same queue for everyone on a date, all jobs, and the day's best kept.
async function dailyStall(browser, device, phone) {
  const { context, page, errors } = await open(browser, { ...device });
  await page.goto(`${base}/fixit/?date=2026-11-20&day=12`);
  await setSave(page, { shifts: 0 });
  await page.reload();
  assert.ok(!(await page.isVisible('#daily')), 'no daily stall on a new save');
  await setSave(page, { levels: levelsUpTo(3) });
  await page.reload();
  assert.ok(await page.isVisible('#daily'), 'the daily stall shows after level 3');
  await setSave(page, { shifts: 1, bank: 10, days: { '2026-11-19': 40, 'junk': 'x' } });
  await page.reload();
  assert.ok(await page.isVisible('#daily'), 'the daily stall shows after the first shift');
  for (const mode of ['daily', 'open']) {
    const info = page.locator(`#${mode}Line`);
    const labels = await info.locator('[aria-label]').evaluateAll(els => els.map(el => el.getAttribute('aria-label')));
    const announcement = `${await info.textContent()} ${labels.join(' ')}`;
    assert.match(announcement, /12 s/i, `${mode} menu gives the shift duration`);
    assert.match(announcement, /coins/i, `${mode} menu gives the score goal`);
  }
  await page.click('#daily');
  const a = await state();
  assert.ok(a.daily && a.today === '2026-11-20' && a.hearts === 3, 'daily stall starts');
  assert.deepEqual(a.days, { '2026-11-19': 40 }, 'old day kept, a bad entry dropped');
  await leave(page);
  await page.click('#daily');
  const b = await state();
  assert.deepEqual([b.customer.kinds, b.queue], [a.customer.kinds, a.queue], 'the same date gives the same queue');
  await sleep(400);
  await page.screenshot({ path: join(SHOTS, `${phone}-daily.png`) });
  for (let i = 0; i < 20; i++) {
    const st = await state();
    if (st.over || st.screen === 'end') break;
    if (st.phase !== 'work') { await sleep(100); continue; }
    await playJob(page, `daily ${st.kind}`);
  }
  await until(page, () => window.fixitState().screen === 'end', 'daily end card');
  const end = await state();
  assert.equal(end.days['2026-11-20'], end.coins, 'the day\'s best is saved');
  assert.equal(end.bank, 10 + end.coins, 'daily coins are banked');
  assert.match(await page.textContent('#end'), /Daily stall/, 'the end card names the daily stall');
  const card = page.locator('canvas#dailyShare, #dailyShare canvas');
  assert.ok(await card.isVisible(), 'the result has a share card');
  const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(end.today));
  const resultName = await card.getAttribute('aria-label');
  for (const detail of ['Daily stall result', date, `${end.coins} coins`, `${end.served} fixed`]) {
    assert.ok(resultName.includes(detail), `the share card names ${detail}`);
  }
  const png = await card.evaluate(canvas => canvas.toDataURL('image/png'));
  assert.ok(png.startsWith('data:image/png;base64,') && png.length > 5000, 'the share card generates PNG art');
  await page.evaluate(() => {
    Object.defineProperties(navigator, {
      canShare: { configurable: true, value: ({ files }) => files?.[0]?.type === 'image/png' },
      share: { configurable: true, value: async ({ files }) => {
        const [file] = files;
        window.__shared = { type: file.type, size: file.size, name: file.name };
      } },
    });
  });
  await page.click('#shareDaily');
  await until(page, () => !!window.__shared, 'the daily PNG to reach the share call');
  assert.match(await page.textContent('#shareStatus'), /share sheet/i, 'the card acknowledges the share handoff');
  const shared = await page.evaluate(() => window.__shared);
  assert.ok(shared.type === 'image/png' && shared.size > 1000 && shared.name.endsWith('.png'), 'the share call receives the generated PNG');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#downloadDaily')]);
  assert.equal(download.suggestedFilename(), `fixit-stall-${end.today}.png`, 'the direct download receives the dated PNG');
  assert.match(await page.textContent('#shareStatus'), /download started/i, 'the card acknowledges the download request');
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: async () => { throw new DOMException('Canceled', 'AbortError'); } }));
  await page.click('#shareDaily');
  assert.match(await page.textContent('#shareStatus'), /canceled/i, 'dismissing the share sheet changes the feedback');
  await page.screenshot({ path: join(SHOTS, `${phone}-daily-end.png`) });
  await sleep(300);
  const run = context.labSent.filter(r => r.game === 'fixit' && r.kind === 'run' && r.data.outcome === 'won').at(-1);
  assert.equal(run?.data.summary.daily, '2026-11-20', 'the lab run names the day');
  await page.click('#toMenu');
  assert.match(await page.textContent('#dailyLine'), new RegExp(`best[\\s:]+${end.coins}`, 'i'), 'the menu shows today\'s best');
  // An old ?date= replay older than the 30 kept days still shows its best, not NaN.
  await setSave(page, { shifts: 1, days: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`2026-12-${String(i + 1).padStart(2, '0')}`, 5])) });
  await page.goto(`${base}/fixit/?date=2026-11-20&day=6`);
  await page.click('#daily');
  await until(page, () => window.fixitState().screen === 'end', 'the old daily to end', 30000);
  assert.ok(!/NaN/.test(await page.textContent('#end')), 'an old daily replay shows a number for its best');
  await page.goto(`${base}/fixit/?date=2026-11-21`);
  await page.click('#daily');
  const c = await state();
  assert.notDeepEqual([c.customer.kinds, c.queue], [a.customer.kinds, a.queue], 'another date gives another queue');
  await leave(page);
  assert.deepEqual(errors, [], 'page errors in the daily stall');
  await context.close();
}

// Fast screenshot loop at the two requested portrait sizes. Run the assertions separately.
async function visual(browser, device, width, height) {
  const { context, page, errors } = await open(browser, { ...device, viewport: { width, height }, deviceScaleFactor: 1 });
  const shot = label => page.screenshot({ path: join(SHOTS, `${width}-${label}.png`) });
  await page.goto(`${base}/fixit/`);
  await setSave(page, { sound: false });
  await page.reload();
  await sleep(200);
  await shot('new-map');
  await startAt(page, 33);
  await sleep(320);
  await shot('order');
  await leave(page);

  await setSave(page, { sound: false, levels: threeStarsUpTo(32) });
  await page.reload();
  await sleep(200);
  const next = page.locator('.lv[data-level="33"]');
  await next.scrollIntoViewIfNeeded();
  await shot('chapter-map');
  await startAt(page, 33);
  await sleep(320);
  await shot('order-grown');
  await leave(page);
  for (const [n, label] of [[34, 'rush'], [35, 'blackout'], [36, 'boss']]) {
    await startAt(page, n);
    if (label === 'boss') for (let i = 0; i < 2; i++) await playJob(page, `boss lead-in customer ${i + 1}`);
    await sleep(320);
    await shot(label);
    await leave(page);
  }
  for (const kind of ['thread', 'wind', 'balance', 'trace']) {
    await page.goto(`${base}/fixit/?seed=3&only=${kind}`);
    await page.click('#play');
    await sleep(600);
    await shot(kind);
    await leave(page);
  }
  await page.goto(`${base}/fixit/?date=2026-11-24&day=6`);
  await page.click('#daily');
  await playOut(page, 'short daily for screenshots');
  await shot('daily-card');
  assert.deepEqual(errors, [], `${width} × ${height} screenshot page errors`);
  await context.close();
}

// Replay the map transition that exposed the early unlock and inspect the actual
// canvas text painted during an assisted briefing.
async function coldResults(browser, device) {
  const { context, page } = await open(browser, device);
  try {
    await page.goto(`${base}/fixit/?day=1`);
    await setSave(page, { levels: levelsUpTo(3), attempts: { 2: 2 } });
    await page.reload();
    const observed = {};
    observed.menuHelp = /Slower clocks.*★★☆/is.test(await page.innerText('#menuAssist'));
    observed.retryHelp = /Slower clocks.*★★☆/is.test(await page.textContent('#assist'));
    await page.evaluate(() => {
      window.painted = new Set();
      const paint = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (value, ...args) {
        window.painted.add(String(value));
        return paint.call(this, value, ...args);
      };
    });
    await page.click('#menuAssist');
    await until(page, () => !!document.getElementById('startLevel')?.getClientRects().length, 'briefing start button');
    const deadline = Math.ceil((await state(page)).goal.time);
    await until(page, secs => [...window.painted].includes(`${secs} s`), 'the assisted deadline painted in seconds', 3000, deadline);
    observed.brief = (await page.textContent('#briefText')).includes(`Time limit: ${deadline} seconds.`);
    observed.replayBrief = !(await state(page)).introCue && !/new repair/i.test(await page.textContent('#briefText'));
    await startLevel(page);
    await sleep(100);
    observed.replayBanner = !(await state(page)).introCue;
    await leave(page);
    await page.evaluate(() => {
      window.lostBench = false;
      function inspect() {
        const s = window.fixitState();
        if (s.over && s.screen === 'play' && !s.people.length) window.lostBench = true;
        requestAnimationFrame(inspect);
      }
      requestAnimationFrame(inspect);
    });
    await page.click('#daily');
    await until(page, () => window.fixitState().screen === 'end', 'short daily closes');
    observed.keptBench = !await page.evaluate(() => window.lostBench);
    await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false }));
    await Promise.all([page.waitForEvent('download'), page.click('#shareDaily')]);
    observed.shareFallback = /download/i.test(await page.locator('#dailyResult').evaluate(el => el.querySelector('[role=status]')?.textContent ?? ''));
    await page.click('#toMenu');
    await page.reload();
    observed.openLocked = !await page.isVisible('#open') && await page.isVisible('#daily');
    const { resultSeconds } = await import('./levels.js');
    observed.threshold = typeof resultSeconds === 'function' && resultSeconds(36 + 1/60) === 36.1 && resultSeconds(36 + 1e-11) === 36;
    observed.bestMatchesTime = typeof resultSeconds === 'function' && resultSeconds(resultSeconds(48.49)) === resultSeconds(48.49);
    assert.deepEqual(observed, Object.fromEntries(Object.keys(observed).map(key => [key, true])), 'cold result regressions');
  } finally { await context.close(); }
}

// The 2026-12-22 polish round: what a lost card says and offers, the keys on the cards, the bench warning, race links in
// both formats, Race your best, the daily's day after midnight UTC and its dated switch.
async function polishRound(browser, device) {
  const { context, page, errors } = await open(browser, device);
  await context.addInitScript(() => { // a clock the check can move: ?date= is not used, so the real "today" path runs
    const R = Date, off = () => Number(localStorage.getItem('check-clock') ?? 0);
    window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off()); } static now() { return R.now() + off(); } };
  });
  const walkOff = () => page.evaluate(() => { const c = window.fixitSim().cust; c.left = 0.05; }); // the one at the counter gives up now
  const lose = async () => { for (let i = 0; i < 6 && (await state(page)).screen !== 'end'; i++) { await until(page, () => window.fixitState().phase === 'work' || window.fixitState().screen === 'end', 'a customer at the counter', 15000); await walkOff(); await sleep(500); } await until(page, () => window.fixitState().screen === 'end', 'the lost card', 15000); await sleep(450); };
  try {
    // 1. A lost card names who gave up; the lost heart is shown leaving them; slower clocks stay through Try again.
    await page.goto(`${base}/fixit/?level=19&labRunSource=agent&labNoAutoPause=1`);
    await setSave(page, { levels: levelsUpTo(18), attempts: { 19: 2 }, sound: false });
    await page.reload();
    await page.click('#play'); await startLevel(page);
    await until(page, () => window.fixitState().phase === 'work' && window.fixitState().people.length > 0, 'level 19 customer drawn at the counter');
    // the card's buttons take no press in its first moments: Try again pressed on the very frame the card shows does nothing
    const early = page.evaluate(async () => { while (window.fixitState().screen !== 'end') await new Promise(r => requestAnimationFrame(r)); document.getElementById('again').click(); return window.fixitState().screen; });
    await walkOff();
    await until(page, () => window.fixitState().heartFx.length === 1, 'the lost heart leaving the customer', 5000);
    assert.equal(await early, 'end', 'a press on Try again as the card appears is not taken');
    // the same on the card of a later loss, for Slower clocks and every other button that starts a run
    const guarded = async id => { const first = page.evaluate(async id => { while (window.fixitState().screen !== 'end') await new Promise(r => requestAnimationFrame(r)); document.getElementById(id).click(); return window.fixitState().screen; }, id); return first; };
    await until(page, () => window.fixitState().screen === 'end', 'level 19 to fail'); await sleep(450);
    await page.click('#again'); await startLevel(page);
    await until(page, () => window.fixitState().phase === 'work' && window.fixitState().people.length > 0, 'level 19 customer drawn again');
    const slowEarly = guarded('assist'); await walkOff();
    assert.equal(await slowEarly, 'end', 'a press on Slower clocks as the card appears is not taken');
    await until(page, () => window.fixitState().screen === 'end', 'level 19 to fail'); await sleep(450);
    assert.ok(await page.isVisible('#goneRow') && await page.locator('#goneRow canvas').count() === 1, 'the lost card shows the job of the one who gave up');
    assert.match(await page.getAttribute('#goneRow', 'aria-label'), /^Gave up waiting: .+ \(at the bench\)$/, 'and names it for a screen reader');
    assert.ok(await page.isVisible('#assist') && !(await page.isVisible('#unassist')), 'a normal lost run offers Slower clocks only');
    await page.click('#assist'); await startLevel(page);
    assert.ok((await state()).assisted, 'Slower clocks starts a helped run');
    const before = await state(); await sleep(1000); const after = await state();
    const drain = (before.customer.left - after.customer.left) / (after.t - before.t);
    assert.ok(drain > 0.35 && drain < 0.55, `slower clocks slow the customer's patience (${drain.toFixed(2)} a second)`);
    await page.click('#pause'); await page.keyboard.press('Enter'); await sleep(200);
    assert.ok(!(await state()).paused, 'Enter goes on from the Paused card');
    assert.ok(await page.evaluate(() => document.activeElement === document.body), 'and no button keeps the keyboard focus');
    await lose();
    assert.ok(await page.isVisible('#unassist') && !(await page.isVisible('#assist')) && await page.isVisible('#slowStays'), 'a lost helped run offers Normal clocks and says Try again keeps the slower ones');
    await page.click('#again'); 
    let st = await state();
    assert.ok(st.card > 0 && st.assisted, 'Try again after a lost helped run keeps the slower clocks');
    await startLevel(page); await lose();
    await page.click('#unassist');
    st = await state();
    assert.ok(st.card > 0 && !st.assisted, 'Normal clocks starts the level without help');
    await startLevel(page);
    await page.click('#pause'); await page.focus('#quit'); await page.keyboard.press('Enter'); await sleep(300);
    assert.equal((await state()).screen, 'menu', 'Enter on a focused button of the Paused card presses that button');
    await page.reload(); await page.click('#play');
    // 2. The bench warning: on by default under half patience; off with the option.
    await startLevel(page);
    await until(page, () => window.fixitState().phase === 'work', 'a customer');
    await page.evaluate(() => { const c = window.fixitSim().cust; c.left = c.patience * 0.4; });
    await until(page, () => window.fixitState().warn && !window.fixitState().warn.low, 'the bench patience warning', 3000);
    await page.screenshot({ path: join(SHOTS, 'polish-bench-warning.png') });
    await leave(page); // a reload in the middle of a level would resume it
    await page.evaluate(() => localStorage.setItem('fixit:set:benchWarn', 'off'));
    await page.reload(); await page.click('#play'); await startLevel(page);
    await until(page, () => window.fixitState().phase === 'work', 'a customer');
    await page.evaluate(() => { const c = window.fixitSim().cust; c.left = c.patience * 0.4; });
    await sleep(400);
    assert.equal((await state()).warn, null, 'the warning stays away when the option is off');
    await page.evaluate(() => localStorage.removeItem('fixit:set:benchWarn'));
    // 3. Space never starts another run from a lost or stall card; Enter does.
    await page.goto(`${base}/fixit/?seed=3&only=chain&day=4&labRunSource=agent&labNoAutoPause=1`);
    await page.click('#play');
    await until(page, () => window.fixitState().screen === 'end', 'the short open shift to end', 15000); await sleep(500);
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press(' '); await sleep(250);
    assert.equal((await state()).screen, 'end', 'a fresh Space does not start another shift from the stall card');
    await page.keyboard.press('Enter'); await sleep(250);
    assert.equal((await state()).screen, 'play', 'Enter does');
    // 4. Race links. The first format decodes and plays as before (the horseshoe heart included); the tick format carries
    // whole steps and plays without the horseshoe heart on both sides.
    const first = '8.n-o-n-o-n-o-n-o-n-o-n-o-n-o-n-o-n', old = raceFrom(first), ticks = old.times.map(v => Math.round(v * 60)), tick = raceTicksText(8, ticks, 'standard');
    assert.deepEqual(raceFrom(tick).ticks, ticks, 'a tick link round-trips its steps');
    await page.goto(`${base}/fixit/?race=${first}&labRunSource=agent&labNoAutoPause=1`);
    await setSave(page, { levels: levelsUpTo(9), owned: ['charm'], sound: false });
    await page.reload();
    await page.click('#raceFriend');
    let race = await page.evaluate(() => { const s = window.fixitSim(); return { ghost: s.rival.ghost, hearts: s.hearts, level: s.lv.n }; });
    assert.ok(Array.isArray(race.ghost) && race.level === 8 && race.hearts === 4, 'a first-format link races its seconds, as before');
    assert.deepEqual(race.ghost, old.times, 'with the same times');
    await page.goto(`${base}/fixit/?race=${tick}&labRunSource=agent&labNoAutoPause=1`);
    await page.click('#raceFriend');
    race = await page.evaluate(() => { const s = window.fixitSim(); return { ghost: s.rival.ghost, hearts: s.hearts }; });
    assert.deepEqual([race.ghost.ticks, race.hearts], [ticks, 3], 'a tick link races whole steps, three hearts for both');
    // Race your best: a kept run is offered on the level's card and raced as the rival.
    await page.evaluate(code => localStorage.setItem('fixit:best-runs', JSON.stringify({ 8: code })), tick);
    await page.goto(`${base}/fixit/?level=8&labRunSource=agent&labNoAutoPause=1`);
    await page.click('#play'); await startLevel(page); await lose();
    assert.ok(await page.isVisible('#raceSelf') && !(await page.isVisible('#challenge')), 'a race level with a kept run offers Race your best');
    await page.click('#raceSelf');
    st = await state();
    assert.ok(st.racingSelf && st.card > 0 && st.level === 8, 'Race your best starts the race');
    assert.deepEqual(await page.evaluate(() => window.fixitSim().rival.ghost.ticks), ticks, 'against the kept run');
    await page.screenshot({ path: join(SHOTS, 'polish-race-your-best.png') });
    const saved = await page.evaluate(() => localStorage.getItem('fixit-save'));
    assert.ok(!saved.includes('best-runs') && !saved.includes('ticks'), 'the kept runs stay out of the main save');
    // Stored runs of the wrong shape are ignored: the level still ends on its card, with no Race your best.
    for (const bad of ['{"8":{"toString":null}}', '{"8":8}', '"oops"', '[1]', '{"8":"t8.s.1"}', '{']) {
      await page.evaluate(v => localStorage.setItem('fixit:best-runs', v), bad);
      await page.goto(`${base}/fixit/?level=8&labRunSource=agent&labNoAutoPause=1`);
      await page.click('#play'); await startLevel(page);
      await until(page, () => window.fixitState().phase === 'work', 'a customer');
      await page.evaluate(() => { const s = window.fixitSim(); s.served = s.lv.goal.fix - 1; s.times = Array.from({ length: s.served }, (_, i) => (i + 1) * 2); s.clock = 34; Object.defineProperty(s.rep, 'p', { get: () => 1, set() {} }); });
      await until(page, () => window.fixitState().screen === 'end', `level 8 to end with ${bad} stored`, 15000);
      assert.ok((await state()).cleared && !(await page.isVisible('#raceSelf')), `a stored ${bad} is ignored`);
    }
    await page.evaluate(() => localStorage.removeItem('fixit:best-runs'));
    // Two tabs: a faster run kept by another tab while this level was being played is not replaced by this slower one;
    // with nothing faster stored, this run is kept. The run is given steps that match its times, so it is a tick run.
    const faster = 't8.s.2v-3l-3w-5n-3v-5n-3v-5n-3v-54-3u-2h-3v-2g-3w-3n-3v'; // 40.8 s
    for (const other of [faster, null]) {
      await page.goto(`${base}/fixit/?level=8&labRunSource=agent&labNoAutoPause=1`);
      await page.click('#play'); await startLevel(page);
      await until(page, () => window.fixitState().phase === 'work', 'a customer');
      await page.evaluate(other => {
        if (other) localStorage.setItem('fixit:best-runs', JSON.stringify({ 8: other })); // the other tab writes now
        else localStorage.removeItem('fixit:best-runs');
        const s = window.fixitSim(); s.served = s.lv.goal.fix - 1; s.times = Array.from({ length: s.served }, (_, i) => (i + 1) * 2.75); s.ticks = s.times.map(v => Math.round(v * 60));
        s.clock = 46; s.clockN = 46 * 60; Object.defineProperty(s.rep, 'p', { get: () => 1, set() {} });
      }, other);
      await until(page, () => window.fixitState().screen === 'end', 'level 8 to clear', 15000);
      const kept = JSON.parse(await page.evaluate(() => localStorage.getItem('fixit:best-runs')) ?? '{}')[8];
      if (other) assert.equal(kept, faster, 'a faster run kept by another tab meanwhile stays');
      else assert.ok(raceFrom(kept)?.ticks?.at(-1) >= 46 * 60, 'with nothing faster stored, this run is kept');
    }
    await page.evaluate(() => localStorage.removeItem('fixit:best-runs'));
    // A reload checkpoint whose times are not a list of numbers is not a game; one without steps gets them from its times.
    for (const [what, restored] of [['c.state.times = {}; delete c.state.ticks;', false], ['c.state.times = null;', false], ['c.state.times = ["a"];', false], ['delete c.state.ticks; delete c.state.clockN;', true], ['c.state.ticks = { length: 1 };', true]]) {
      await page.goto(`${base}/fixit/?level=8&labRunSource=agent&labNoAutoPause=1`);
      await page.click('#play'); await startLevel(page);
      await until(page, () => window.fixitState().phase === 'work', 'a customer');
      await page.evaluate(what => addEventListener('pagehide', () => { const c = JSON.parse(sessionStorage.getItem('fixit:reload')); new Function('c', what)(c); sessionStorage.setItem('fixit:reload', JSON.stringify(c)); }), what);
      await page.reload();
      await until(page, () => window.fixitState && ['menu', 'paused'].includes(window.fixitState().screen), 'the page after a reload');
      st = await state();
      assert.equal(st.screen, restored ? 'paused' : 'menu', `a checkpoint with "${what}" ${restored ? 'resumes' : 'is dropped'}`);
      if (restored) assert.ok(await page.evaluate(() => { const s = window.fixitSim(); return Array.isArray(s.ticks) && s.ticks.length === s.times.length && Number.isInteger(s.clockN); }), 'and its steps are rebuilt from its times');
    }
    // 5. The daily's day. A page left open past 00:00 UTC deals and credits the new day.
    await page.goto(`${base}/fixit/?day=4&labRunSource=agent&labNoAutoPause=1`);
    // Each day is read once from the page and only compared with the one read before it, so real midnight UTC passing
    // during the step changes nothing.
    const seen = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await setSave(page, { levels: levelsUpTo(9), sound: false }); await page.reload();
    const day0 = (await state()).today;
    // The page seen again on the same day: the map is not rebuilt, the focused level tile is the same element.
    await page.evaluate(() => { const tile = document.querySelector('.lv[data-level="3"]'); tile.focus(); window.tile3 = tile; });
    await seen(); await sleep(100);
    assert.ok(await page.evaluate(() => document.activeElement === window.tile3), 'seen again on the same day, the menu is left as it is');
    // Another tab cleared more levels meanwhile: Play names the level it opens, and the focused tile keeps the focus.
    await page.evaluate(levels => localStorage.setItem('fixit-save', JSON.stringify({ levels, sound: false })), levelsUpTo(10));
    await seen(); await sleep(150);
    assert.equal((await state()).next, 11, 'seen again after another tab advanced the save, the menu reads the save');
    assert.match(await page.innerText('#playActions') + await page.innerText('#playLine'), /11/, 'and Play names the level it opens');
    assert.equal(await page.evaluate(() => document.activeElement?.dataset?.level), '3', 'with the focus still on the same level tile');
    await page.click('#play'); assert.equal((await state()).level, 11, 'Play opens that level'); await leave(page);
    await page.evaluate(() => document.querySelector('.lv[data-level="3"]').focus());
    await page.evaluate(() => localStorage.setItem('check-clock', String(864e5)));
    await seen(); await sleep(200);
    const day1 = (await state()).today;
    assert.ok(day1 > day0, 'the menu moves to the new UTC day when the page is seen again');
    assert.equal(await page.evaluate(() => document.activeElement?.dataset?.level), '3', 'and the level tile that had the focus keeps it');
    await page.evaluate(() => localStorage.setItem('check-clock', String(2 * 864e5)));
    await page.click('#daily');
    const day2 = (await state()).today;
    assert.ok(day2 > day1, 'a daily started after midnight is today\'s');
    await until(page, () => window.fixitState().screen === 'end', 'the short daily to end', 15000); await sleep(300);
    assert.deepEqual(Object.keys(JSON.parse(await page.evaluate(() => localStorage.getItem('fixit-save'))).days), [day2], 'and is credited to that day');
    await page.evaluate(() => localStorage.removeItem('check-clock'));
    // The dated switch: second repairs follow the customer's place from DAILY_STEADY_FROM, the clock before it.
    const dayBefore = new Date(Date.parse(DAILY_STEADY_FROM + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
    for (const [date, steady] of [[dayBefore, false], [DAILY_STEADY_FROM, true]]) {
      await page.goto(`${base}/fixit/?date=${date}&day=4&labRunSource=agent&labNoAutoPause=1`);
      await page.click('#daily');
      assert.equal(await page.evaluate(() => window.fixitSim().steadyTwo === true), steady, `the daily of ${date} ${steady ? 'uses' : 'does not use'} the steady rule`);
    }
    // This step leaves pages while a run's record is still being sent; that send being cancelled is not a page error.
    assert.deepEqual(errors.filter(e => !/^request failed: \S+\/lab\/api\/linked \(net::ERR_ABORTED\)$/.test(e)), [], 'polish round page errors');
  } finally { await context.close(); }
}

const tidy = text => text.normalize('NFC').trim().replace(/\s+/gu, ' ');
const escapePattern = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const copyPattern = copy => new RegExp(`^${tidy(copy).split(/\{\w+\}/).map(escapePattern).join('.+?')}$`, 'iu');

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

async function viewportOverflow(page) {
  return page.evaluate(() => {
    const failures = [], epsilon = 2;
    const name = el => el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`;
    const outside = (a, b, min, max) => a < min - epsilon || b > max + epsilon;
    if (document.documentElement.scrollWidth > innerWidth + epsilon) failures.push('document scrolls horizontally');
    for (const el of document.querySelectorAll('body *')) {
      if (el instanceof SVGElement && el.ownerSVGElement || !el.getClientRects().length) continue;
      const rect = el.getBoundingClientRect(), style = getComputedStyle(el);
      if (style.visibility !== 'visible' || style.position === 'absolute' && (style.clip !== 'auto' || style.clipPath !== 'none')) continue;
      if (outside(rect.left, rect.right, 0, innerWidth)) failures.push(`${name(el)} exceeds viewport width`);
      // The shop inventory deliberately scrolls within the viewport.
      const scroll = el.parentElement?.closest('#shop .items');
      if (scroll) {
        const port = scroll.getBoundingClientRect(), top = port.top - scroll.scrollTop;
        if (outside(rect.top, rect.bottom, top, top + scroll.scrollHeight)) failures.push(`${name(el)} is outside scrollable content`);
      } else if (outside(rect.top, rect.bottom, 0, innerHeight)) failures.push(`${name(el)} exceeds viewport height`);
      if (el.clientWidth && el.scrollWidth > el.clientWidth + epsilon && /hidden|clip|auto|scroll/.test(style.overflowX)) {
        failures.push(`${name(el)} clips content horizontally`);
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

async function checkWords(browser, device, phone) {
  const viewport = phone === 'webkit' ? { width: 390, height: 664 } : { width: 360, height: 640 };
  await mkdir(WORD_SHOTS, { recursive: true });
  for (const lang of ['en', 'tr']) {
    const { context, page, errors } = await open(browser, { ...device, viewport, deviceScaleFactor: 1 });
    try {
      await page.addInitScript(() => {
        window.paintedText = new Set();
        for (const method of ['fillText', 'strokeText']) {
          const paint = CanvasRenderingContext2D.prototype[method];
          CanvasRenderingContext2D.prototype[method] = function (value, ...args) {
            if (this.globalAlpha > 0) window.paintedText.add(String(value));
            return paint.call(this, value, ...args);
          };
        }
        localStorage.setItem('notes.k', 'browser-check');
      });
      const address = (params = '') => `${base}/fixit/?lang=${lang}${params}`;
      const current = () => page.locator('html').getAttribute('lang');
      await page.goto(address());
      const leaked = englishCopy(await page.evaluate(async () => (await import('/fixit/words.js')).tables));
      const capture = async stage => {
        await until(page, () => document.getElementById('c').getContext('2d').getImageData(20, 200, 1, 1).data[3] > 0, 'the painted bench');
        await page.screenshot({ path: join(WORD_SHOTS, `${lang}-${viewport.width}x${viewport.height}-${stage}.png`) });
        assert.equal(await current(), lang, `${stage}: document language`);
        assert.deepEqual(await viewportOverflow(page), [], `${lang} ${viewport.width}×${viewport.height} ${stage}: content fits the viewport or scrollport`);
        const copy = await screenCopy(page);
        if (lang === 'tr') assert.deepEqual(leaked(copy), [], `${stage}: no English UI, accessible, or canvas copy`);
      };
      const checkLanguageButton = async selector => {
        const rect = await page.locator(selector).boundingBox();
        assert.ok(rect.width >= 44 && rect.height >= 44, `${selector} has a 44 px touch target`);
        const notes = await page.locator('#notes-button').boundingBox();
        assert.ok(notes && (notes.x + notes.width <= rect.x || rect.x + rect.width <= notes.x ||
          notes.y + notes.height <= rect.y || rect.y + rect.height <= notes.y), `${selector} and the tester feedback button are separate`);
      };
      await capture('menu');
      await checkLanguageButton('#langMenu');
      const tabs = page.locator('#chapterTabs button');
      await tabs.nth(1).tap(); await capture('busy-street');
      await tabs.nth(2).tap(); await capture('night-market');
      await tabs.nth(0).tap();
      await page.locator('#toShop').tap(); await capture('shop');
      await page.locator('#shop .items').evaluate(el => { el.scrollTop = el.scrollHeight; });
      await capture('shop-bottom');
      await page.locator('#shop .back').tap();
      await page.locator('#langMenu').tap();
      const alternate = lang === 'en' ? 'tr' : 'en';
      assert.equal(await current(), alternate, 'the menu changes language immediately');
      await page.reload();
      assert.equal(await current(), alternate, 'language survives reloading the same URL');
      await page.goto(`${base}/fixit/`);
      assert.equal(await current(), alternate, 'the stored language is used without a query override');
      await page.reload();
      assert.equal(await current(), alternate, 'the stored language survives reload without a query override');
      await page.goto(address());
      assert.equal(await current(), lang, '?lang overrides the previously stored language and the English browser locale');

      await page.locator('#play').tap();
      await capture('briefing');
      await startLevel(page, true);
      await until(page, () => window.fixitState().cue === 'circle' && window.fixitState().t > 0.5, 'the first bell demo');
      await capture('teaching');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('.kit-hint.on .label').waitFor({ state: 'visible' });
      await capture('reduced-motion-hint');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.locator('#pause').tap();
      const pauseState = await state(page);
      await capture('pause');
      await checkLanguageButton('#langPause');
      await page.locator('#langPause').tap();
      assert.equal(await current(), alternate, 'the pause menu changes language immediately');
      const switched = await state(page);
      assert.deepEqual([switched.screen, switched.paused, switched.t], [pauseState.screen, pauseState.paused, pauseState.t], 'language switching keeps the run paused and the clock still');
      await page.reload();
      assert.equal(await current(), alternate, 'the pause language choice survives reload');
      assert.ok((await state(page)).paused, 'reloading after the pause language change restores the run');
      await page.locator('#langPause').tap();
      await screenCopy(page); // clear the alternate language from the canvas capture
      await page.locator('#resume').tap();
      const win = await playOut(page, 'localized first level');
      assert.equal(win.over, 'clear');
      await capture('win');

      await page.goto(address('&level=19'));
      await page.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem('fixit-save'));
        saved.attempts[19] = 1;
        localStorage.setItem('fixit-save', JSON.stringify(saved));
      });
      await page.reload();
      await page.locator('#play').tap();
      await startLevel(page, true);
      await until(page, () => window.fixitState().screen === 'end', 'a walk-off loss', 20000);
      assert.equal((await state(page)).over, 'lost');
      await capture('loss');
      await page.waitForTimeout(450); // result-card buttons take no press in the card's first 400 ms
      await page.locator('#assist').tap();
      assert.ok((await state(page)).assisted, 'the helper starts an assisted retry');
      await capture('assisted-briefing');
      await leave(page);

      for (const [level, rule] of [[33, 'order'], [34, 'rush'], [35, 'blackout'], [36, 'boss']]) {
        await page.goto(address(`&level=${level}`));
        await page.locator('#play').tap();
        await capture(`${rule}-briefing`);
        await startLevel(page, true);
        await until(page, () => window.fixitState().t > 0.4, 'the briefing has faded');
        await capture(`${rule}-play`);
        await leave(page);
      }

      await page.goto(address('&day=3&date=2026-11-24'));
      await setSave(page, { bank: 12345, levels: levelsUpTo(8), attempts: { 9: 2 }, sound: false });
      await page.reload();
      await capture('unlocked-menu');
      assert.equal(await page.textContent('#bank'), new Intl.NumberFormat(lang).format(12345), 'the wallet uses the chosen language’s grouping');
      await page.locator('#open').tap(); await capture('open-play');
      await until(page, () => window.fixitState().screen === 'end', 'short open stall ends');
      await capture('open-result');
      await page.locator('#toMenu').tap();
      await page.locator('#daily').tap(); await capture('daily-play');
      await until(page, () => window.fixitState().screen === 'end', 'short daily stall ends');
      await capture('daily-share');
      const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date('2026-11-24'));
      assert.ok((await page.getAttribute('#dailyShare', 'aria-label')).includes(date), 'the daily card uses the chosen date format');
      assert.deepEqual(errors, [], `${lang} ${phone}: no page errors`);
    } catch (error) {
      if (errors.length) console.log(errors.join('\n'));
      throw error;
    } finally { await context.close(); }
  }
}

const args = process.argv.slice(2);
const only = args.find(a => Object.hasOwn(PHONES, a));
let failed = 0;
if (args.includes('--shots')) {
  for (const [engine, device, width, height] of [[webkit, devices['iPhone 13'], 390, 664], [chromium, devices['Pixel 7'], 360, 640]]) {
    const browser = await engine.launch();
    try { await visual(browser, device, width, height); }
    finally { await browser.close(); }
  }
  server.close();
  console.log(`screenshots in ${SHOTS}`);
  process.exit(0);
}
for (const [phone, [engine, device]] of Object.entries(PHONES)) {
  if (only && only !== phone) continue;
  const browser = await engine.launch();
  if (args.includes('--words')) {
    try { await checkWords(browser, device, phone); console.log(`ok   words on ${phone}`); }
    catch (error) { failed++; console.log(error); }
    finally { await browser.close(); }
    continue;
  }
  if (args.includes('--polish')) { // only the 2026-12-22 polish-round step: a short run for a busy machine
    try { await polishRound(browser, device); console.log(`ok   polish round on ${phone}`); }
    catch (e) { failed++; console.log(e); }
    finally { await browser.close(); }
    continue;
  }
  if (args.includes('--cold-results')) {
    try { await coldResults(browser, device); console.log(`ok   cold results on ${phone}`); }
    catch (e) { failed++; console.log(e); }
    finally { await browser.close(); }
    continue;
  }
  const { context, page, errors } = await open(browser, { ...device });
  const t0 = Date.now();
  try {
    await checkPhoneMenus(browser, phone === 'chromium' ? { ...device, viewport: { width: 360, height: 640 } } : device);
    await checkNightPace(browser, device);
    const audit = await open(browser, { ...device });
    await openingAndReload(audit.page);
    assert.deepEqual(audit.errors, [], 'reload recovery page errors');
    await audit.context.close();
    await run(page, phone);
    assert.deepEqual(errors, [], 'page errors');
    await context.close();
    await lateShift(browser, device);
    await dailyStall(browser, device, phone);
    await coldResults(browser, device);
    await polishRound(browser, device);
    if (phone === 'chromium') { await small(browser); await desktop(browser); }
    await checkWords(browser, device, phone);
    console.log(`ok   fixit on ${phone} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  } catch (e) {
    failed++;
    console.log(`FAIL fixit on ${phone}: ${e.message}`);
    if (errors.length) console.log('     ' + errors.join('\n     '));
    try { console.log('     state: ' + JSON.stringify(await state())); } catch {}
    try { await cur.screenshot({ path: join(SHOTS, `${phone}-FAIL.png`) }); } catch {}
  }
  await browser.close();
}
server.close();
console.log(`screenshots in ${SHOTS}`);
console.log(`English and Turkish screenshots in ${WORD_SHOTS}`);
process.exit(failed ? 1 : 0);
