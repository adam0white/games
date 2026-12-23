// Phone smoke test for Borrowed Time: node experiments/borrowed/check.mjs [webkit|chromium] [--words|--notebook]
// Serves experiments/ on a free port, answers /notes/button.js with an empty script and the lab endpoint itself,
// and plays real three-chapter runs with touch pointer events on WebKit (iPhone 13) and Chromium (Pixel 7).
// The answers of a fixed seed, and which picture of each puzzle lies, are worked out here in Node from sim.js; the page
// never exposes either.
// Screenshots go to $SHOTS, with language screenshots in $WORDS_SHOTS or its words subdirectory.
// The default is in the system temp directory. Use --words to run only the language and layout tour.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { sharedDate } from '../kit/daily.js';
import { newRun, nextChapter, roleId, solvePuzzle, dailySeed, LIFE, WRONG, PICK, SHOW, guess, kindsOf, seedWithRole, rolesOf } from './sim.js';
import { planOf, caseSeed, starTargets, referenceYears } from './cases.js';
import { keyPlay, tabTo, keyShown, resultKeys } from '../kit/check/keys.mjs';
import { proveNotebook } from './notes-proof.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS || join(tmpdir(), 'borrowed-shots');
await mkdir(SHOTS, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/notes/button.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(''); }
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

// $PLAYWRIGHT (a node_modules directory or the package itself) wins; then anything Node resolves from here; then the
// Human Framework checkout's node_modules, which this check used before.
const from = process.env.PLAYWRIGHT ? [resolve(process.env.PLAYWRIGHT, 'x.js')] : [import.meta.url, join(homedir(), 'code/human-framework/node_modules/x.js')];
const pw = (() => { for (const f of from) { try { return createRequire(f)('playwright'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; } } throw new Error('playwright not found: set PLAYWRIGHT to a node_modules directory that has it'); })();
const { webkit, chromium, devices } = pw;
const PHONES = { webkit: [webkit, devices['iPhone 13']], chromium: [chromium, devices['Pixel 7']] };
const sleep = ms => new Promise(done => setTimeout(done, ms));
async function until(page, fn, what, ms = 8000, arg = null) { try { await page.waitForFunction(fn, arg, { timeout: ms }); } catch { throw new Error(`timed out waiting for: ${what}`); } }
const finger = (page, sel, steps) => page.evaluate(([sel, steps]) => {
  const el = document.querySelector(sel);
  for (const [type, x, y] of steps) el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, pressure: type === 'pointerup' ? 0 : 0.5, bubbles: true, cancelable: true }));
}, [sel, steps]);
// A tap on the opening's cast only ends the opening, so a scripted tap waits for the opening to pass (at most 3.4 s).
const tap = async (page, p) => {
  if (await page.evaluate(() => !!window.borrowedState?.().intro)) await page.waitForFunction(() => !window.borrowedState().intro, null, { timeout: 6000 });
  return finger(page, '#c', [['pointerdown', p.x, p.y], ['pointerup', p.x, p.y]]);
};
const state = page => page.evaluate(() => window.borrowedState());
const shot = (page, phone, name) => page.screenshot({ scale: 'css', path: join(SHOTS, `${phone}-${name}.png`) });

// Walk to a tile by taps. A tile off screen is tapped at the edge of the view, then again once the camera follows.
// A memory passed on the way opens its puzzle: it is left for later, and the walk goes on.
async function goTo(page, tx, ty, done = st => st.player.tx === tx && st.player.ty === ty) {
  for (let i = 0; i < 14; i++) {
    let st = await state(page);
    if (done(st)) return st;
    if (st.screen === 'puzzle') {
      const puzzle = await finishPractice(page);
      await tap(page, puzzle.later);
      await until(page, () => window.borrowedState().screen === 'play', 'left for later', 3000);
      continue;
    }
    const x = st.mapX + (tx + 0.5) * st.tile;
    const y = Math.max(st.viewTop + 8, Math.min(st.viewBottom - 8, st.viewTop + (ty + 0.5) * st.tile - st.cam));
    await tap(page, { x, y });
    await until(page, () => { const s = window.borrowedState(); return !s.player.moving || s.memoryShowing || s.screen === 'puzzle'; }, 'the walk ends', 12000);
    await sleep(250); // the camera catches up
  }
  const st = await state(page);
  if (!done(st)) throw new Error(`could not walk to ${tx},${ty} (at ${st.player.tx},${st.player.ty})`);
  return st;
}
async function skipMemory(page, phone, name) {
  await until(page, () => window.borrowedState().memoryShowing, 'the memory scene');
  await sleep(700);
  if (name) await shot(page, phone, name);
  const st = await state(page);
  await tap(page, { x: 20, y: st.viewTop + 40 });
  await until(page, () => !window.borrowedState().memoryShowing, 'the memory flies to the journal', 4000);
}
async function pick(page, face) {
  const st = await state(page);
  await tap(page, st.buttons.who);
  await until(page, () => window.borrowedState().screen === 'lineup', 'the picture choice opens');
  const lu = await state(page);
  assert.equal(lu.cards.length, 6, 'six faces');
  await tap(page, lu.cards[face]);
  assert.equal((await state(page)).selected, face, 'tap selects a face');
  return lu;
}

async function checkKnownFaces(page) {
  const st = await state(page);
  await tap(page, st.buttons.who);
  const lu = await state(page);
  const excluded = lu.cards.findIndex((_, i) => !st.candidates.includes(i));
  assert.ok(excluded >= 0, 'the clue excludes a face');
  await tap(page, lu.cards[excluded]);
  const problems = [];
  if ((await state(page)).selected !== -1) problems.push('a contradicted face could be selected');
  const words = (await canvasWords(page)).map(w => w.text);
  if (!words.includes('Ends this chapter') || !words.includes('−30')) {
    problems.push('the choice hid its cost or finality');
  }
  assert.deepEqual(problems, [], 'naming uses the evidence and discloses the stakes');
  await tap(page, lu.back);
}

const SEED = 7;
// The run of a seed as it stands at the start of chapter k (0, 1, 2).
const chapterOf = (seed, k) => { const s = newRun(seed); for (let j = 0; j < k; j++) { s.status = 'named'; nextChapter(s); } return s; };
const truths = [0, 1, 2].map(k => chapterOf(SEED, k)), answers = truths.map(s => s.answer);
const puzzleOf = (seed, k, lock) => chapterOf(seed, k).spots.find(p => p.lock === lock).puzzle;
const correctTap = z => z.form === 'torn' ? 1 - z.liar : z.liar;
const atMemory = lock => s => s.screen === 'puzzle' || s.memoryShowing || s.spots.find(p => p.lock === lock).taken;
async function waitPuzzle(page) {
  await until(page, () => {
    const { screen, puzzle } = window.borrowedState();
    return screen === 'puzzle' && puzzle?.cards.length === 2 && !puzzle.solving && puzzle.settled;
  }, 'a puzzle opens');
  return (await state(page)).puzzle;
}
// Read the words actually painted during a frame, including their position on each photo.
async function canvasWords(page) {
  return page.evaluate(() => new Promise(resolve => {
    const canvas = document.querySelector('#c').getContext('2d'), words = [];
    const fill = canvas.fillText;
    canvas.fillText = function(text, x, y, ...args) {
      words.push({ text, x, y });
      return fill.call(this, text, x, y, ...args);
    };
    requestAnimationFrame(() => requestAnimationFrame(() => {
      canvas.fillText = fill;
      resolve(words);
    }));
  }));
}
// Observe before input so a slow browser round trip cannot miss transient feedback.
async function tapShowing(page, point, label, range) {
  const paint = await page.evaluateHandle(({ label, range }) => {
    const canvas = document.querySelector('#c').getContext('2d');
    const fill = canvas.fillText;
    const mark = { seen: false, restore() { canvas.fillText = fill; } };
    canvas.fillText = function(text, x, y, ...args) {
      if (text === label && y >= range[0] && y <= range[1]) mark.seen = true;
      return fill.call(this, text, x, y, ...args);
    };
    return mark;
  }, { label, range });
  try {
    await tap(page, point);
    await until(page, mark => mark.seen, `painted feedback "${label}"`, 8000, paint);
  } finally {
    await paint.evaluate(mark => mark.restore());
    await paint.dispose();
  }
}
// Observe the drawn marks on the actual practice cards, independent of the result flag.
async function practiceInk(page, action, test, side = null) {
  const paint = await page.evaluateHandle(side => {
    const ctx = document.querySelector('#c').getContext('2d'), seen = [];
    const arc = ctx.arc, fill = ctx.fill, stroke = ctx.stroke;
    let circle;
    ctx.arc = function(x, y, radius, ...rest) { circle = { x, y, radius }; return arc.call(this, x, y, radius, ...rest); };
    ctx.fill = function(...args) {
      if (circle?.radius === 12 && this.fillStyle === '#ffd34d') seen.push({ type: 'check', ...circle });
      circle = null;
      return fill.apply(this, args);
    };
    ctx.stroke = function(...args) {
      const dash = this.getLineDash();
      if (dash[0] === 4 && dash[1] === 5) seen.push({ type: 'connector', color: this.strokeStyle });
      return stroke.apply(this, args);
    };
    return { seen, side, restore() { Object.assign(ctx, { arc, fill, stroke }); } };
  }, side);
  try {
    await action();
    await until(page, test, 'the practice cue or check is drawn', 4000, paint);
  } finally {
    await paint.evaluate(mark => mark.restore());
    await paint.dispose();
  }
}
// The filled circles painted over two frames, with their colour: a badge on a photo is one of these.
async function badges(page) {
  return page.evaluate(() => new Promise(resolve => {
    const ctx = document.querySelector('#c').getContext('2d'), seen = [];
    const arc = ctx.arc, fill = ctx.fill;
    let circle;
    ctx.arc = function(x, y, radius, ...rest) { circle = { x, y, radius }; return arc.call(this, x, y, radius, ...rest); };
    ctx.fill = function(...args) { if (circle) seen.push({ ...circle, color: this.fillStyle }); circle = null; return fill.apply(this, args); };
    requestAnimationFrame(() => requestAnimationFrame(() => { Object.assign(ctx, { arc, fill }); resolve(seen); }));
  }));
}
// Second cold play: a tapped photo that is not the lie wore the gold check, and a first-time player read it as "right".
// It must wear the red badge, and no check, in the photo's top corner.
async function assertWrongBadge(page, card, label) {
  const marks = (await badges(page)).filter(m => (m.x < card.x) && m.x > card.x - 90 && m.y < card.y && m.y > card.y - 120 && m.radius >= 10 && m.radius <= 13);
  assert.ok(!marks.some(m => m.color === '#ffd34d'), `${label}: a tapped true photo shows no gold check`);
  assert.ok(marks.some(m => m.color === '#e34b61'), `${label}: a tapped true photo shows the red badge`);
}
const PRACTICE_TITLE = { lie: ['Find the lie', 'Yalanı bul'], signed: ['Find the lie', 'Yalanı bul'], torn: ['Match the edge', 'Parçayı eşleştir'] };
const practicePick = { lie: 0, torn: 1, signed: 0 };
async function finishPractice(page, o = {}) {
  const pz = await waitPuzzle(page);
  if (o.expected !== undefined) assert.equal(pz.practice, o.expected, `practice state for ${pz.form}`);
  if (!pz.practice) return pz;
  const before = await state(page);
  assert.equal(pz.show, null, 'practice has no paid hint');
  assert.equal(pz.later, null, 'practice has no live puzzle controls');
  const pick = practicePick[pz.form];
  if (!pz.practiceResult) {
    await practiceInk(page, async () => {}, paint => paint.seen.some(mark => mark.type === 'connector'));
    const words = (await canvasWords(page)).map(w => w.text);
    assert.ok(words.includes('0'), 'practice shows a zero candle cost');
    // Second cold play: the practice had no words, and a player who matched pictures tapped the true one.
    assert.ok(PRACTICE_TITLE[pz.form].some(w => words.includes(w)), `the ${pz.form} practice says what to do (${PRACTICE_TITLE[pz.form][0]})`);
    await until(page, () => window.borrowedState().puzzle?.hand === true, 'the practice hand shows within 1.5 s', 1500);
  }
  if (o.shot) { await sleep(750); await o.shot(); }
  if (!pz.practiceResult) {
    await tap(page, pz.cards[1 - pick]);
    assert.equal((await state(page)).puzzle.practiceResult, false, 'a wrong practice tap is free and leaves practice open');
    if (pz.form !== 'torn') await assertWrongBadge(page, pz.cards[1 - pick], 'practice');
    const trueSide = pz.form === 'torn' ? pick : 1 - pick;
    await practiceInk(page, () => tap(page, pz.cards[pick]),
      paint => paint.seen.some(mark => mark.type === 'check' && mark.y > 135 && (paint.side === null || (mark.x < innerWidth / 2) === (paint.side === 0))),
      pz.form === 'torn' ? null : trueSide);
  }
  await until(page, () => window.borrowedState().puzzle?.practice === false, 'practice closes and the real puzzle opens');
  await until(page, () => window.borrowedState().puzzle?.settled, 'the real photos settle');
  const after = await state(page);
  assert.equal(after.life, before.life, 'practice costs zero years');
  assert.equal(after.found, before.found, 'practice wins no memory');
  assert.deepEqual(after.known, before.known, 'practice teaches no facts about this life');
  assert.deepEqual(after.liesWon, before.liesWon, 'practice records no live attempts');
  return after.puzzle;
}
async function solve(page, phone, seed, k, lock, o = {}) {
  const pz = await finishPractice(page, {
    expected: o.practice,
    shot: o.shots?.practice ? () => shot(page, phone, o.shots.practice) : null,
  });
  assert.equal(pz.lock, lock, `the ${lock} puzzle is open`);
  const vp = page.viewportSize();
  assert.ok([...pz.cards, pz.later, pz.show].every(c => c.x > 20 && c.x < vp.width - 20 && c.y > 60 && c.y < vp.height - 20), 'pictures and buttons fit');
  if (o.shots?.open) await shot(page, phone, o.shots.open);
  const right = correctTap(puzzleOf(seed, k, lock));
  if (o.wrong) {
    const other = 1 - right, y0 = (await state(page)).life;
    await tap(page, pz.cards[other]);
    const st = await state(page);
    assert.ok(Math.abs(y0 - st.life - PICK) < 1e-6, `a wrong tap costs ${PICK} years`);
    assert.ok(st.puzzle.tried[other] && st.screen === 'puzzle', 'the wrong pick is marked and the puzzle stays open');
    if (pz.form !== 'torn') await assertWrongBadge(page, pz.cards[other], 'live puzzle');
    if (o.shots?.wrong) { await sleep(200); await shot(page, phone, o.shots.wrong); }
    await tapShowing(page, pz.cards[other], '0', [130, vp.height - 65]);
    assert.equal((await state(page)).life, st.life, 'repeated wrong tap is free');
  }
  if (o.show) {
    const y0 = (await state(page)).life;
    await tapShowing(page, pz.show, '−5', [85, 128]);
    assert.equal((await state(page)).puzzle?.how, 'shown', 'the candle-and-mirror cue belongs to paid reveal');
    assert.ok(Math.abs(y0 - (await state(page)).life - SHOW) < 1e-6, `Show me costs ${SHOW} years`);
    if (o.shots?.shown) await shot(page, phone, o.shots.shown);
  } else {
    await tap(page, pz.cards[right]);
    assert.equal((await state(page)).puzzle?.how, 'found', 'the correct photo solves the puzzle');
    if (o.shots?.found) await shot(page, phone, o.shots.found);
  }
  await until(page, () => window.borrowedState().memoryShowing, 'the memory shows after the puzzle');
}
// Walk to a memory and open what guards it; ends when its puzzle opens (or, without lies, its memory shows).
async function openMemory(page, seed, k, lock) {
  const t = chapterOf(seed, k), sp = t.spots.find(p => p.lock === lock);
  const fill = () => page.evaluate(() => { const s = window.borrowedSim(); s.life = Math.max(s.life, 80); });
  if (lock === 'push') {
    const b = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: sp.x + dx, y: sp.y + dy })).find(q => t.grid[q.y * t.w + q.x] === 'B');
    await goTo(page, b.x, b.y, s => s.ready.push); await fill(); await tap(page, (await state(page)).buttons.push);
  } else if (lock === 'leap') {
    const st = await state(page);
    if (!(await page.evaluate(() => window.borrowedSim().bridge))) {
      await goTo(page, st.pad.tx, st.pad.ty, s => s.ready.leap); await fill(); await tap(page, (await state(page)).buttons.leap);
      await until(page, () => !window.borrowedState().player.moving, 'the leap lands', 4000);
    }
  } else if (lock === 'dark') {
    await goTo(page, sp.x, sp.y, s => s.ready.glow); await fill(); await tap(page, (await state(page)).buttons.glow);
  } else if (lock === 'rewind') {
    await goTo(page, sp.x, sp.y, s => s.ready.rewind); await fill(); await tap(page, (await state(page)).buttons.rewind);
    return;
  }
  await goTo(page, sp.x, sp.y, atMemory(lock));
}
const truth = truths[0];
// Name a face: tap it, then "That's me!" (or tap it again).
async function nameFace(page, face, again = false) {
  await pick(page, face);
  if (again) await tap(page, (await state(page)).cards[face]);
  else await tap(page, (await state(page)).sure);
}
// After a name in chapter 1 or 2: the chapter card, then "Go on".
async function goOn(page, phone, name) {
  await until(page, () => window.borrowedState().screen === 'chapter', 'the chapter card', 6000);
  await until(page, () => window.borrowedState().nextReady, 'the chapter button is ready');
  if (name) await shot(page, phone, name);
  const st = await state(page);
  assert.ok(st.chapterMenu, 'the chapter card has a Menu button');
  assert.ok(st.chapterControls.every(b => b.w >= 40 && b.h >= 40 && b.x >= 0 && b.y >= 0 && b.x + b.w <= page.viewportSize().width && b.y + b.h <= page.viewportSize().height), 'chapter controls fit and have 40 px tap targets');
  assert.ok(st.next, 'the chapter card has a Go on button');
  await tap(page, st.next);
  await until(page, () => window.borrowedState().screen === 'play', 'the next chapter starts', 3000);
}
const clockMoves = async (page, what) => {
  const c = (await state(page)).clock; await sleep(250);
  assert.ok((await state(page)).clock > c, `the game still runs after ${what}`);
};

// The house rules from kit/check/phone.mjs: no zoom, and Play, pause, Menu sends one run ('left') and one events record.
async function houseRules(page) {
  const sent = page.context().labSent;
  await page.goto(`${base}/borrowed/?labRunSource=agent`);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('hf-lab-send-localhost', '1'); });
  await page.reload();
  await until(page, () => window.borrowedState?.().screen === 'menu', 'menu');
  const r = await page.evaluate(() => {
    const loose = [...document.querySelectorAll('body *')].filter(el => el.getClientRects().length && getComputedStyle(el).touchAction === 'auto').map(el => el.id || el.tagName);
    const ev = new MouseEvent('dblclick', { bubbles: true, cancelable: true }); document.body.dispatchEvent(ev);
    return { meta: document.querySelector('meta[name=viewport]').content, loose, cancelled: ev.defaultPrevented };
  });
  assert.doesNotMatch(r.meta, /maximum-scale|user-scalable/, 'menus zoom (kit/zoom.js playZoom)'); assert.deepEqual(r.loose, [], 'no visible element at touch-action auto'); assert.ok(r.cancelled, 'a double tap does not zoom');
  assert.equal(await page.evaluate(() => window.audioLog.made), 0, 'no audio before a touch');
  await page.click('#play'); await until(page, () => window.borrowedState().screen !== 'menu', 'a run starts');
  assert.equal(await page.evaluate(() => window.audioLog.made), 1, 'Play starts audio');
  await page.evaluate(() => { const el = document.querySelector('#pause'); el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', bubbles: true, cancelable: true })); el.click(); });
  await until(page, () => window.borrowedState().paused === true, 'pause');
  await page.click('#toMenu'); await until(page, () => window.borrowedState().screen === 'menu', 'back on the menu');
  for (let i = 0; i < 80 && !(sent.some(r => r.game === 'borrowed' && r.kind === 'run') && sent.some(r => r.game === 'borrowed' && r.kind === 'events')); i++) await sleep(100);
  await sleep(300);
  assert.equal(sent.filter(r => r.game === 'borrowed' && r.kind === 'events').length, 1, 'one events record');
  const runs = sent.filter(r => r.game === 'borrowed' && r.kind === 'run');
  assert.equal(runs.length, 1, 'one run sent'); assert.equal(runs[0].data.outcome, 'left'); assert.equal(runs[0].runSource, 'agent');
  sent.length = 0;
}

// The shared first-time hint (kit/hint.js), forced on with ?hint=hand: a finger tapping shows after 3 s of idle play, above
// the ability bar; a real tap on the island removes it and reaches the game.
async function firstHint(page) {
  const on = () => page.evaluate(() => !!document.querySelector('.kit-hint.on'));
  await page.goto(`${base}/borrowed/?seed=${SEED}&hint=hand`); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu');
  await page.click('#play'); await sleep(1000);
  assert.equal(await on(), false, 'hint: not before 3 s of idle play');
  await until(page, () => !!document.querySelector('.kit-hint.on'), 'hint: shown after idle play', 8000);
  assert.equal(await page.evaluate(() => document.querySelector('.kit-hint').dataset.kind), 'tap', 'hint: a tap');
  const p = await page.evaluate(() => { const r = document.querySelector('.kit-hint .knob').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  assert.ok(p.y < (await state(page)).buttons.who.y - 42 - 90, 'hint: the finger stays above the ability bar');
  const memory = (await state(page)).spots.find(s => s.lock === 'free');
  assert.ok(Math.hypot(p.x - memory.x, p.y - memory.y) < (await state(page)).tile / 2, 'the kit finger points to the free memory');
  await tap(page, p);
  assert.equal(await page.evaluate(() => document.querySelector('.kit-hint')), null, 'hint: a real tap removes it');
  assert.ok((await state(page)).touched, 'hint: the tap reached the game');
  await page.evaluate(() => { const el = document.querySelector('#pause'); el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', bubbles: true, cancelable: true })); el.click(); });
  await page.click('#toMenu'); await until(page, () => window.borrowedState().screen === 'menu', 'back on the menu');
}

// Push, Leap and Rewind in the browser, with their effects drawn. The candle is topped up between them.
async function abilityTour(page, phone) {
  const fill = () => page.evaluate(L => { window.borrowedSim().life = L; }, LIFE);
  const truth = truths[1]; // the grown-up's island has every lock
  const pushSpot = truth.spots.find(p => p.lock === 'push');
  const boulder = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: pushSpot.x + dx, y: pushSpot.y + dy })).find(b => truth.grid[b.y * truth.w + b.x] === 'B');
  assert.ok(boulder, 'a boulder guards the push memory');
  let st = await state(page);
  // Push
  await goTo(page, boulder.x, boulder.y, s => s.ready.push);
  await fill(); st = await state(page);
  await tap(page, st.buttons.push);
  assert.ok((await state(page)).years <= LIFE - 13, 'Push costs 13 years');
  await sleep(120); await shot(page, phone, '13-push');
  await clockMoves(page, 'Push');
  await goTo(page, pushSpot.x, pushSpot.y, atMemory('push'));
  await solve(page, phone, SEED, 1, 'push', { show: true, shots: { shown: '13b-puzzle-shown' } });
  await skipMemory(page, phone, null);
  // Leap
  st = await state(page);
  await goTo(page, st.pad.tx, st.pad.ty, s => s.ready.leap);
  await fill(); st = await state(page);
  await tap(page, st.buttons.leap);
  assert.ok((await state(page)).years <= LIFE - 16, 'Leap costs 16 years');
  await sleep(200); await shot(page, phone, '14-leap');
  await until(page, () => !window.borrowedState().player.moving, 'the leap lands', 4000);
  await clockMoves(page, 'Leap');
  const leapSpot = st.spots.find(p => p.lock === 'leap');
  await goTo(page, leapSpot.tx, leapSpot.ty, atMemory('leap'));
  // Later: the memory waits, marked on the island; a tap on your own tile opens it again
  let pzl = await waitPuzzle(page);
  await tap(page, pzl.later);
  st = await state(page);
  assert.equal(st.screen, 'play', 'Later closes the puzzle');
  assert.deepEqual(st.waiting, ['leap'], 'the leap memory waits');
  await sleep(400); await shot(page, phone, '14b-later');
  await clockMoves(page, 'Later');
  await tap(page, st.player);
  await solve(page, phone, SEED, 1, 'leap', {});
  await skipMemory(page, phone, null);
  await sleep(700); await shot(page, phone, '15-bridge');
  // With the stones up, Leap points at the far end of the stones, never at the tile the player stands on.
  const ends = await page.evaluate(() => { const s = window.borrowedSim(); return { pad: s.pad, landing: s.landing }; });
  await goTo(page, ends.landing.x, ends.landing.y);
  await tap(page, (await state(page)).buttons.leap);
  const tip = (await state(page)).tip;
  assert.ok(tip && tip.key === 'useBridge' && tip.tx === ends.pad.x && tip.ty === ends.pad.y, `Leap after the stones points across them (${JSON.stringify(tip)})`);
  await sleep(300); await shot(page, phone, '15a-bridge-tip');
  // Rewind
  const mirror = st.spots.find(p => p.lock === 'rewind');
  await goTo(page, mirror.tx, mirror.ty, s => s.ready.rewind);
  await fill(); st = await state(page);
  await tap(page, st.buttons.rewind);
  assert.ok((await state(page)).years <= LIFE - 20, 'Rewind costs 20 years');
  await solve(page, phone, SEED, 1, 'rewind', { shots: { open: '16a-puzzle-mirror' } });
  await skipMemory(page, phone, '16-rewind-memory');
  await sleep(600); await shot(page, phone, '17-mirror-mended');
  await clockMoves(page, 'Rewind');
  st = await state(page);
  assert.equal(st.found, 3, 'three memories from the three locks');
  assert.equal(st.liesWon.shown, 1, 'one memory bought');
  assert.equal(st.chapter, 1);
  await finger(page, '#pause', [['pointerdown', 0, 0]]);
  await page.click('#toMenu');
  await until(page, () => window.borrowedState().screen === 'menu', 'back on the menu');
}

async function run(page, phone) {
  const sent = page.context().labSent;
  await houseRules(page);
  await page.goto(`${base}/borrowed/?seed=${SEED}&labRunSource=agent`);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('hf-lab-send-localhost', '1'); });
  await page.reload();
  await until(page, () => window.borrowedState && window.borrowedState().screen === 'menu', 'state hook on the menu');
  const stale = await page.context().newPage();
  await stale.goto(`${base}/borrowed/?notice=quiet`);
  await until(stale, () => window.borrowedState?.().screen === 'menu', 'menu with quiet notice');
  await page.bringToFront();
  assert.match(await page.textContent('#menu'), /The game lab records play/, 'lab notice on the menu');
  assert.equal(await page.evaluate(() => window.audioLog.made), 0, 'no sound before a touch');
  await sleep(500); await shot(page, phone, '1-menu');

  // Run 1, chapter 1: the free memory, a pause mid-walk, the dark memory by Light, then the right face.
  await page.click('#play');
  let st = await state(page);
  assert.equal(st.screen, 'play'); assert.equal(st.seed, SEED); assert.equal(st.years, LIFE); assert.equal(st.chapter, 0);
  await sleep(600); await shot(page, phone, '2-start-hint');
  const free = st.spots.find(p => p.lock === 'free'), dark = st.spots.find(p => p.lock === 'dark');
  assert.ok(!st.spots.some(p => p.lock === 'rewind'), 'the child has no mirror');
  await goTo(page, free.tx, free.ty, atMemory('free'));
  // the first puzzle of a first run: the ghost finger teaches it
  await solve(page, phone, SEED, 0, 'free', { practice: true, shots: { practice: '3a-puzzle-teach', found: '3b-puzzle-found' } });
  await skipMemory(page, phone, '3-memory');
  st = await state(page);
  assert.equal(st.found, 1, 'the free memory is found');
  assert.equal(st.taught & 1, 1, 'the island hand is taught');
  assert.equal(st.practice, 1, 'the first practice pair is done');
  assert.ok(st.candidates.length >= 1 && st.candidates.length < 6, 'the first memory narrows the portraits');
  assert.ok(st.known.filter(v => v !== null).length >= 1, 'a kind is known');
  await checkKnownFaces(page);

  // pause while walking: time and place stand still, then go on
  const far = { x: st.mapX + (dark.tx + 0.5) * st.tile, y: Math.max(st.viewTop + 8, Math.min(st.viewBottom - 8, st.viewTop + (dark.ty + 0.5) * st.tile - st.cam)) };
  await tap(page, far);
  await until(page, () => window.borrowedState().player.moving, 'walking');
  await finger(page, '#pause', [['pointerdown', 0, 0]]);
  st = await state(page); assert.ok(st.paused, 'pause button pauses');
  assert.ok(await page.isVisible('#toMenu'), 'pause card has a Menu button');
  assert.match(await page.textContent('#paused'), /Each right name: 100.*10 ÷ 3/, 'pause explains scoring');
  await sleep(400);
  const frozen = await state(page);
  assert.equal(frozen.t, st.t, 'time stands still while paused');
  assert.deepEqual(frozen.player, st.player, 'the player stands still while paused');
  await shot(page, phone, '4-paused');
  await page.click('#resume');
  await until(page, t => window.borrowedState().t > t, 'time runs again', 4000, st.t);
  const before = (await state(page)).years;
  await goTo(page, dark.tx, dark.ty, s => Math.abs(s.player.tx - dark.tx) + Math.abs(s.player.ty - dark.ty) <= 1 && s.ready.glow);
  st = await state(page);
  assert.ok(st.ready.glow, 'Light is ready by the dark patch');
  await sleep(300); await shot(page, phone, '5-light-ready');
  await tap(page, st.buttons.glow);
  st = await state(page);
  assert.ok(st.years <= before - 10, `Light costs ten years (${before} -> ${st.years})`);
  assert.ok(st.spots.find(p => p.lock === 'dark').open, 'the dark memory is lit');
  await goTo(page, dark.tx, dark.ty, atMemory('dark'));
  // a clue puzzle: a wrong tap first
  await solve(page, phone, SEED, 0, 'dark', { wrong: true, shots: { open: '5a-puzzle-clue', wrong: '5b-puzzle-wrong' } });
  await skipMemory(page, phone, null);
  assert.equal((await state(page)).found, 2, 'the dark memory is found');
  // a tap on an ability with nothing to use it on costs nothing. Exact: the years spent on abilities and the use counts
  // must not move. The shown years cannot be compared, since the candle burns between two reads (a busy machine once
  // read one year less with no ability used).
  await until(page, () => !window.borrowedState().player.moving, 'the player stands still');
  const spentBy = () => page.evaluate(() => { const s = window.borrowedSim(); return { spent: s.spent, used: { ...s.used } }; });
  const cheap = await spentBy();
  st = await state(page);
  const idle = ['leap', 'rewind', 'push'].find(id => !st.ready[id]);
  await tap(page, st.buttons[idle]);
  assert.deepEqual(await spentBy(), cheap, `a useless ability tap costs nothing (${idle})`);
  assert.ok(await page.textContent('#powerTip'), 'the useless tap was heard: a tip says what the ability needs');
  await pick(page, answers[0]);
  await sleep(300); await shot(page, phone, '6-lineup');
  await tap(page, (await state(page)).sure);
  await until(page, () => window.borrowedState().outcome === 'right', 'named right');
  await sleep(1200); await shot(page, phone, '6b-reveal');
  const carried = (await state(page)).life;
  await goOn(page, phone, '7-chapter-card');
  st = await state(page);
  // Exact: the new chapter starts with the life the last one ended with. The candle burns again once the island shows,
  // so the years read a moment later can be one lower (a busy machine once read 127 against 128).
  assert.equal(st.chapter, 1, 'chapter 2'); assert.equal(await page.evaluate(() => window.borrowedSim().chapterStart.life), carried, 'the years carry over');
  assert.ok(st.life <= carried && st.life > carried - 5, 'the candle burns on from the carried years');
  assert.deepEqual(st.chapters.map(c => c.right), [true]);
  assert.ok(st.spots.some(p => p.lock === 'rewind'), 'the grown-up has the mirror');
  await sleep(300); await shot(page, phone, '7b-chapter-2');
  // Chapter 2: a wrong name at once (double tap) costs WRONG years and the chapter, not the run.
  const y2 = st.years;
  await nameFace(page, (answers[1] + 1) % 6, true);
  await until(page, () => window.borrowedState().outcome === 'wrong', 'named wrong');
  st = await state(page);
  assert.ok(st.years <= y2 - WRONG && st.years >= y2 - WRONG - 1, `a wrong name costs ${WRONG} years (${y2} -> ${st.years})`);
  assert.equal(st.status, 'named', 'the run goes on');
  await sleep(900); await shot(page, phone, '8-wrong');
  await goOn(page, phone, null);
  st = await state(page);
  assert.equal(st.chapter, 2, 'chapter 3');
  assert.ok(!st.spots.some(p => p.lock === 'free'), 'the old one has no free memory');
  assert.equal(new Set(st.spots.filter(p => p.lock !== 'rewind').flatMap(p => p.dims)).size, 4, 'all four kinds are available without Rewind');
  await sleep(300); await shot(page, phone, '8b-chapter-3');
  await nameFace(page, answers[2]);
  await until(page, () => window.borrowedState().screen === 'done', 'end card');
  st = await state(page);
  assert.equal(st.status, 'mistaken'); assert.deepEqual(st.chapters.map(c => c.right), [true, false, true]);
  const partialScore = 200 + Math.floor(st.years * 10 * 2 / 3);
  assert.equal(st.score, partialScore, 'two selves keep two thirds of the years bonus');
  assert.equal(st.best, partialScore);
  assert.match(await page.textContent('#doneChose'), /years left.*year points/, 'the year bonus is explained after a wrong name');
  assert.match(await page.textContent('#doneTitle'), /mostly/);
  assert.match(await page.textContent('#doneChose'), /1 wrong name/);
  await sleep(500); await shot(page, phone, '9-end-mistaken');
  assert.equal(await page.evaluate(() => window.audioLog.made), 1, 'one audio context for the whole run');

  // Run 2: all three named right at once.
  await page.click('#again');
  st = await state(page); assert.equal(st.screen, 'play'); assert.equal(st.years, LIFE); assert.equal(st.chapter, 0);
  for (let k = 0; k < 3; k++) {
    await nameFace(page, answers[k], k === 1);
    if (k < 2) await goOn(page, phone, null);
  }
  await until(page, () => window.borrowedState().screen === 'done', 'end card after three names');
  st = await state(page);
  assert.equal(st.status, 'remembered');
  assert.ok(st.score > 300 && st.best === st.score, `three selves and the years left (${st.score})`);
  assert.match(await page.textContent('#doneTitle'), /remember your life/);
  await sleep(600); await shot(page, phone, '10-end-remembered');

  // Run 3: the candle burns out in chapter 1.
  await page.click('#again');
  await page.evaluate(() => { window.borrowedSim().life = 0.3; });
  await until(page, () => window.borrowedState().outcome === 'faded', 'faded');
  await sleep(1500); await shot(page, phone, '11-faded');
  await until(page, () => window.borrowedState().screen === 'done', 'end card after fading');
  assert.equal((await state(page)).status, 'faded');

  // Run 4: leave through the pause card; then losing the screen pauses and P resumes.
  await page.click('#again');
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  assert.ok((await state(page)).paused, 'losing focus pauses');
  await page.keyboard.press('p'); assert.ok(!(await state(page)).paused, 'P resumes');
  // Enter on a focused Pause pauses; it never opens the lineup underneath (the window key handler leaves controls alone).
  await page.focus('#pause'); await page.keyboard.press('Enter');
  assert.ok((await state(page)).paused, 'Enter on Pause pauses'); assert.notEqual((await state(page)).screen, 'lineup', 'Enter on Pause opens no lineup');
  await page.keyboard.press('p');
  await finger(page, '#pause', [['pointerdown', 0, 0]]);
  await page.click('#toMenu');
  await until(page, () => window.borrowedState().screen === 'menu', 'back on the menu');
  for (let i = 0; i < 40 && !sent.some(r => r.kind === 'run' && r.data.outcome === 'left'); i++) await sleep(100);

  // The save survives a reload.
  await page.reload();
  await until(page, () => window.borrowedState && window.borrowedState().screen === 'menu', 'state hook after reload');
  st = await state(page);
  const roles = new Set(truths.map(s => roleId(s.faces[s.answer]))).size;
  assert.ok(st.best > 300, 'best saved'); assert.equal(st.gallery, roles, 'gallery saved'); assert.equal(st.runs, 3, 'runs saved');
  const blob = await page.evaluate(() => JSON.parse(localStorage.getItem('borrowed-save')));
  assert.equal(Object.keys(blob.gallery).length, roles); assert.equal(blob.v, 1);
  await stale.locator('#sound').evaluate(button => button.click());
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('borrowed-save'))), { ...blob, sound: !blob.sound });
  await stale.locator('#sound').evaluate(button => button.click());
  await stale.close();
  assert.match(await page.textContent('#bestLine'), new RegExp(`Found ${roles} of 16`));
  await sleep(300); await shot(page, phone, '12-menu-after');

  // Run 5: chapter 1 named, then Push, Leap and Rewind on the grown-up's island; then leave.
  await page.click('#play');
  await nameFace(page, answers[0]);
  await goOn(page, phone, null);
  await abilityTour(page, phone);

  // Lab recording: one run per outcome.
  await sleep(400);
  const runs = sent.filter(r => r.game === 'borrowed' && r.kind === 'run');
  const outcomes = runs.map(r => r.data.outcome);
  for (const o of ['remembered', 'mistaken', 'faded', 'left']) assert.ok(outcomes.includes(o), `${o} run sent (${outcomes})`);
  assert.equal(runs.length, 5, `five runs (${outcomes})`);
  const first = runs.find(r => r.data.outcome === 'mistaken');
  assert.equal(first.data.start.seed, SEED);
  assert.equal(first.data.summary.score, partialScore);
  assert.deepEqual(first.data.summary.chapters.map(c => c.right), [true, false, true], 'per-chapter results in the summary');
  assert.equal(first.data.events.filter(e => e.type === 'chapter').length, 3, 'a chapter event for each chapter');
  assert.ok(first.data.events.some(e => e.type === 'memory'), 'memory events recorded');
  assert.ok(first.data.events.some(e => e.type === 'puzzle') && first.data.events.some(e => e.type === 'pick' && e.data.right === false) && first.data.events.some(e => e.type === 'pick' && e.data.right === true), 'puzzle and pick events recorded');
  assert.equal(first.data.summary.lies.wrong, 1, 'the run summary counts the wrong tap');
  assert.ok(first.data.events.some(e => e.type === 'ability'), 'ability event recorded');
  const all = runs.find(r => r.data.outcome === 'remembered');
  assert.ok(all.data.summary.score > 300 && all.data.summary.right === 3);
  assert.ok(runs.every(r => r.runSource === 'agent'));
  assert.ok(runs.every(r => r.data.events.length < 300), 'events stay sparse');

  // A chapter card can leave the run and reports exactly one left outcome.
  const leftBefore = sent.filter(r => r.kind === 'run' && r.data.outcome === 'left').length;
  await page.click('#play'); await nameFace(page, answers[0]);
  await until(page, () => window.borrowedState().screen === 'chapter' && window.borrowedState().chapterMenu && window.borrowedState().nextReady, 'chapter Menu');
  await shot(page, phone, '18-chapter-exit');
  await tap(page, (await state(page)).chapterMenu);
  assert.equal((await state(page)).screen, 'menu', 'Menu leaves the chapter card');
  await until(page, () => window.borrowedState().screen === 'menu', 'menu after chapter exit');
  for (let i = 0; i < 40 && sent.filter(r => r.kind === 'run' && r.data.outcome === 'left').length === leftBefore; i++) await sleep(100);
  assert.equal(sent.filter(r => r.kind === 'run' && r.data.outcome === 'left').length, leftBefore + 1, 'chapter exit sends one left run');

  // Lethal Rewind emits a memory and fading together; only the fading scene may remain.
  await page.click('#play'); await nameFace(page, answers[0]); await goOn(page, phone, null);
  await page.evaluate(() => { const s = window.borrowedSim(), p = s.spots.find(p => p.lock === 'rewind'); s.px = p.x + 0.5; s.py = p.y + 0.5; s.path = []; s.life = 19; });
  await tap(page, (await state(page)).buttons.rewind);
  await until(page, () => window.borrowedState().outcome === 'faded', 'lethal Rewind fades');
  assert.equal((await state(page)).memoryShowing, false, 'a lethal Rewind does not leave a memory overlay');
  assert.equal((await state(page)).puzzle, null, 'a lethal Rewind opens no puzzle');
  await until(page, () => window.borrowedState().screen === 'done', 'end card after lethal Rewind');
  // A wrong tap that empties the candle, and a Show me that does: both fade, with no puzzle left over.
  for (const how of ['wrong', 'show']) {
    await page.click('#again');
    await page.evaluate(() => { window.borrowedSim().life = 4; });
    const f = (await state(page)).spots.find(p => p.lock === 'free');
    await goTo(page, f.tx, f.ty, atMemory('free'));
    const pz = await finishPractice(page), liar = puzzleOf(SEED, 0, 'free').liar;
    await tap(page, how === 'wrong' ? pz.cards[1 - liar] : pz.show);
    await until(page, () => window.borrowedState().outcome === 'faded', `a lethal ${how} fades`);
    assert.equal((await state(page)).puzzle, null, 'no puzzle over the fading scene');
    await until(page, () => window.borrowedState().screen === 'done', `end card after a lethal ${how}`);
  }
}

// A player heads to the dependent memory too early, returns with the clue, then closes both signed memories.
async function puzzleTour(page, tag, seed) {
  await page.goto(`${base}/borrowed/?seed=${seed}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload(); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu');
  await page.click('#play');
  const decks = [0, 1, 2].map(k => chapterOf(seed, k));
  async function visit(k, lock, options) {
    await openMemory(page, seed, k, lock);
    await solve(page, tag, seed, k, lock, options);
    await skipMemory(page, tag, null);
  }

  await visit(0, 'free', { practice: true, shots: { practice: 'p1-practice' } });
  // Standing on the dark memory, Light opens its photos at once. A second tap meant for the tile, landing in the same
  // instant, must not pick a photo the player has not seen (it used to cost 12 years, or win the memory blind).
  const darkTile = decks[0].spots.find(p => p.lock === 'dark');
  await goTo(page, darkTile.x, darkTile.y);
  await page.evaluate(() => { const s = window.borrowedSim(); s.life = Math.max(s.life, 80); });
  const lifeBefore = (await state(page)).life;
  const stray = await page.evaluateHandle(() => ({ tapped: new Promise(done => {
    const look = () => {
      const st = window.borrowedState();
      if (st.screen !== 'puzzle' || !st.puzzle) { requestAnimationFrame(look); return; }
      const c = document.querySelector('#c'), p = st.puzzle.cards[0];
      for (const type of ['pointerdown', 'pointerup']) c.dispatchEvent(new PointerEvent(type, { pointerId: 8, pointerType: 'touch', isPrimary: true, clientX: p.x, clientY: p.y, bubbles: true, cancelable: true }));
      done(true);
    };
    look();
  }) }));
  await tap(page, (await state(page)).buttons.glow);
  await stray.evaluate(o => o.tapped); await stray.dispose();
  const afterStray = await state(page);
  assert.deepEqual([afterStray.screen, afterStray.puzzle.tried, afterStray.liesWon.wrong, afterStray.liesWon.found], ['puzzle', [false, false], 0, 1], 'a tap in the instant the photos appear picks nothing');
  assert.ok(Math.abs(lifeBefore - 10 - afterStray.life) < 0.5, 'a tap in the instant the photos appear costs nothing');
  await solve(page, tag, seed, 0, 'dark', { wrong: true, shots: { wrong: 'p2-wrong-tap' } });
  await skipMemory(page, tag, null);
  await nameFace(page, decks[0].answer); await goOn(page, tag, null);
  await visit(1, 'free');
  const grown = decks[1], dark = puzzleOf(seed, 1, 'dark');
  assert.equal(solvePuzzle(grown.faces, (await state(page)).known, dark), -1, 'entry alone leaves two explanations');
  await openMemory(page, seed, 1, 'dark');
  const unsettled = await waitPuzzle(page);
  assert.equal(unsettled.stuck, true, 'a memory that cannot be settled yet says so and points at Later');
  await sleep(300); await shot(page, tag, 'p3a-missing-clue');
  await tap(page, unsettled.later);
  await until(page, () => window.borrowedState().screen === 'play', 'Later closes the dark memory');
  assert.ok((await state(page)).waiting.includes('dark'), 'the dark memory waits');
  await shot(page, tag, 'p3-later');
  await visit(1, 'push', { practice: true, wrong: true, shots: { open: 'p4-torn-paper' } });
  assert.equal(solvePuzzle(grown.faces, (await state(page)).known, dark), dark.liar, 'the new fact settles the dependent memory');
  const darkSpot = grown.spots.find(p => p.lock === 'dark');
  await goTo(page, darkSpot.x, darkSpot.y, atMemory('dark'));
  await finger(page, '#pause', [['pointerdown', 0, 0]]);
  await until(page, () => window.borrowedState().paused, 'pause on a puzzle');
  const life = (await state(page)).life;
  await sleep(250);
  assert.equal((await state(page)).life, life);
  await page.keyboard.press('p');
  assert.equal((await state(page)).puzzle.lock, 'dark', 'the same puzzle resumes');
  assert.equal((await state(page)).puzzle.stuck, false, 'a memory that can be settled shows no missing-clue cue');
  await solve(page, tag, seed, 1, 'dark', { shots: { open: 'p5-chained-photos' } });
  await skipMemory(page, tag, null);
  await nameFace(page, grown.answer); await goOn(page, tag, null);

  await visit(2, 'push');
  const before = await state(page);
  const old = decks[2], signed = puzzleOf(seed, 2, 'dark');
  assert.equal(solvePuzzle(old.faces, before.known, signed), -1, 'old entry does not settle the dependent memory');
  await visit(2, 'leap', { practice: true, shots: { practice: 'p6-seal-practice' } });
  const seals = await page.evaluate(() => window.borrowedSim().exposed);
  assert.equal(seals.length, 1, 'the first liar leaves an exposed seal');
  assert.equal(solvePuzzle(old.faces, before.known, signed, seals), signed.liar, 'the recurring seal alone supplies the missing evidence');
  await visit(2, 'dark', { practice: false, shots: { open: 'p7-recurring-seal' } });
  assert.deepEqual(await page.evaluate(() => window.borrowedSim().exposed), seals, 'the repeated seal is kept once');
  await nameFace(page, old.answer);
  await until(page, () => window.borrowedState().screen === 'done', 'remembered end');
  assert.equal((await state(page)).status, 'remembered');
  await shot(page, tag, 'p8-end-album');
  await page.click('#doneAlbum');
  await shot(page, tag, 'p9-album');
  assert.equal(await page.textContent('#albumCount'), '1 / 1');

  // The first row contains a portrait and two photos. At phone size its third print
  // should reach past the midpoint, even though a later row can hold five prints.
  const colours = await page.locator('#albumArt').evaluate(el => {
    const ctx = el.getContext('2d');
    const pixels = ctx.getImageData(Math.floor(el.width * .55), Math.floor(el.height * .12),
      Math.ceil(el.width * .14), Math.ceil(el.height * .11)).data;
    const rgb = new Set();
    for (let i = 0; i < pixels.length; i += 4) rgb.add(pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2]);
    return rgb.size;
  });
  assert.ok(colours > 24, 'short album rows use the available width for photos');
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('borrowed-save')));
  const { album, practice, taught } = await saved();
  assert.equal(practice, 7);
  assert.equal(taught, 1);
  assert.deepEqual(album[0].chapters.map(c => c.photos.length), [2, 3, 3], 'album has a true print for each recovered memory');
  album[0].chapters.forEach((chapter, k) => {
    const answer = decks[k].faces[decks[k].answer];
    assert.deepEqual(chapter.portrait, answer);
    assert.ok(chapter.photos.every(p => p.dims.every((d, i) => p.vals[i] === answer[d])));
  });
  await page.reload(); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu after reload');
  assert.deepEqual((await saved()).album, album);
  await page.click('#menuAlbum');
  assert.equal(await page.textContent('#albumCount'), '1 / 1');
  await page.click('#albumBack');
  await page.click('#play');
  await openMemory(page, seed, 0, 'free');
  assert.equal((await waitPuzzle(page)).practice, false, 'practice stays complete after reload');
  await finger(page, '#pause', [['pointerdown', 0, 0]]);
  await page.click('#toMenu');
  assert.equal((await state(page)).puzzle, null, 'Menu leaves no puzzle open');
  // Leaving with no face named adds no page (owner, 2026-12-02, lab-irr).
  assert.deepEqual((await saved()).album, album, 'an empty exit adds no album page and keeps the first');
  await page.click('#menuAlbum');
  assert.equal(await page.textContent('#albumCount'), '1 / 1');
  await page.click('#albumBack');
  // The arrows (checked on the empty exit's page until those stopped being saved): a save holding the page twice.
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('borrowed-save')); s.album = [s.album[0], s.album[0]]; localStorage.setItem('borrowed-save', JSON.stringify(s)); });
  await page.reload(); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu after reload');
  await page.click('#menuAlbum');
  assert.equal(await page.textContent('#albumCount'), '2 / 2');
  await page.click('#albumPrev');
  assert.equal(await page.textContent('#albumCount'), '1 / 2');
  await page.click('#albumNext');
  assert.equal(await page.textContent('#albumCount'), '2 / 2');
  await page.click('#albumBack');
}

// Exercise the menu, field guidance and results without substituting internal state for visible feedback.
async function auditFeedback(page) {
  await page.goto(base + '/borrowed/?seed=7');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const failures = [];
  const privacy = await page.locator('.lab-notice a').boundingBox();
  if (privacy.width < 44 || privacy.height < 44) failures.push('Privacy has a 44 px target');
  const expect = (value, message) => { if (!value) failures.push(message); };
  expect(/gallery.*0 of 16/i.test(await page.textContent('#bestLine')), 'empty gallery has a visible label');
  await page.click('#play');
  await tap(page, (await state(page)).buttons.rewind);
  expect(/no mirror/i.test(await page.locator('#powerTip').allTextContents().then(t => t.join(''))), 'Child explains why Rewind is unavailable');
  await tap(page, (await state(page)).buttons.push);
  expect(/cracked rock/i.test(await page.locator('#powerTip').allTextContents().then(t => t.join(''))), 'Push identifies its map target');
  for (let k = 0; k < 3; k++) {
    await nameFace(page, (answers[k] + 1) % 6);
    if (k < 2) await goOn(page, 'audit', null);
  }
  await until(page, () => window.borrowedState().screen === 'done', 'zero names result');
  expect(/no names/i.test(await page.textContent('#doneTitle')), 'zero names has an accurate result');
  await page.click('#doneAlbum');
  expect(/no names/i.test(await page.textContent('#albumCaption')), 'saved album agrees with the result');
  await page.click('#albumBack');
  const share = page.locator('#shareCard');
  expect(await share.isVisible(), 'finished lives offer a share card');
  if (await share.isVisible()) {
    await share.click();
    const img = page.locator('#shareImage');
    await img.waitFor();
    expect(await img.evaluate(i => i.complete && i.naturalWidth >= 600 && i.src.startsWith('data:image/png;')), 'share card contains an exportable PNG');
    expect((await page.locator('#saveCard').getAttribute('href')) === await img.getAttribute('src'), 'download contains the pictured card');
    await page.click('#shareBack');
    expect(await page.locator('#doneTitle').isVisible(), 'Back returns to the same result');
  }
  assert.deepEqual(failures, [], 'cold play regressions');
}

// Language and layout use real painting and DOM text, including the offscreen PNG canvas.
const WORDS_SHOTS = process.env.WORDS_SHOTS || join(SHOTS, 'words');
async function languageTour(browser, device, phone) {
  const viewport = phone === 'webkit' ? device.viewport : { width: 360, height: 640 };
  for (const language of ['en', 'tr']) {
    const context = await browser.newContext({ ...device, viewport, locale: 'en-US' });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const folder = language === 'tr' ? WORDS_SHOTS : join(WORDS_SHOTS, 'english');
    await mkdir(folder, { recursive: true });
    const date = sharedDate(), seed = dailySeed(date.getFullYear(), date.getMonth() + 1, date.getDate());
    const decks = [0, 1, 2].map(k => chapterOf(seed, k));
    await page.route('**/notes/button.js', route => route.fulfill({
      path: resolve(root, '../workers/feedback/public/notes/button.js'), contentType: 'text/javascript',
    }));
    await page.addInitScript(() => {
      localStorage.setItem('notes.k', 'check');
      window.paintText = [];
      for (const method of ['fillText', 'strokeText']) {
        const original = CanvasRenderingContext2D.prototype[method];
        CanvasRenderingContext2D.prototype[method] = function(value, x, y, maxWidth) {
          if (window.paintText.length < 4000) {
            const m = this.measureText(value), p = new DOMPoint(x, y).matrixTransform(this.getTransform());
            const matrix = this.getTransform();
            const shrink = maxWidth ? Math.min(1, maxWidth / m.width) : 1;
            window.paintText.push({
              value: String(value), id: this.canvas.id, width: this.canvas.width,
              spill: p.x - m.actualBoundingBoxLeft * Math.abs(matrix.a) * shrink < -2 ||
                p.x + m.actualBoundingBoxRight * Math.abs(matrix.a) * shrink > this.canvas.width + 2 ||
                p.y - m.actualBoundingBoxAscent * Math.abs(matrix.d) < -2 ||
                p.y + m.actualBoundingBoxDescent * Math.abs(matrix.d) > this.canvas.height + 2,
            });
          }
          return original.apply(this, arguments);
        };
      }
    });
    try {
      await page.goto(`${base}/borrowed/?seed=28&lies=0&hint=hand&lang=${language}`);
      await until(page, () => window.borrowedState?.().screen === 'menu', 'localized menu');
      const tables = await page.evaluate(async () => (await import('/borrowed/words.js')).tables);
      assert.deepEqual(Object.keys(tables.en).sort(), Object.keys(tables.tr).sort(), 'both dictionaries have every key');
      const placeholders = value => [...value.matchAll(/\{\w+\}/g)].map(match => match[0]).sort();
      for (const key of Object.keys(tables.en)) {
        assert.ok(tables.en[key] && tables.tr[key], key + ' has both translations');
        assert.deepEqual(placeholders(tables.tr[key]), placeholders(tables.en[key]), key + ' uses the same variables');
      }
      async function inspect(name, expected, before) {
        if (expected) await until(page, s => window.borrowedState().screen === s, name, 8000, expected);
        await page.evaluate(() => { window.paintText.length = 0; });
        if (before) await before();
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        // kit/mark.js hides the site's mark 60 ms after a card has grown past its room. Wait for that; an overflow that
        // stays is still reported by the assertion below.
        await until(page, () => ![...document.querySelectorAll('.screen > div > .kit-mark')].some(mark =>
          mark.getClientRects().length && mark.parentElement.scrollHeight > mark.parentElement.clientHeight), 'the mark settles', 2000).catch(() => {});
        const seen = await page.evaluate(() => {
          const visible = [...document.body.querySelectorAll('*')].filter(el => {
            const r = el.getBoundingClientRect(), css = getComputedStyle(el);
            return r.width && r.height && css.visibility === 'visible';
          });
          const strings = [document.title, ...visible.flatMap(el => [
            ...Array.from(el.childNodes).filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent.trim()),
            ...['aria-label', 'title', 'alt', 'download'].map(attr => el.getAttribute(attr)),
          ])].filter(Boolean);
          const spill = visible.flatMap(el => {
            const r = el.getBoundingClientRect();
            return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1
              || (el.matches('.screen > div') && el.scrollHeight > el.clientHeight + 1)
              ? [(el.id || el.className || el.tagName) + ' ' + [r.x, r.y, r.width, r.height].map(Math.round).join(',')] : [];
          });
          return { strings, spill, lang: document.documentElement.lang, paint: window.paintText };
        });
        assert.equal(seen.lang, language);
        assert.deepEqual(seen.spill, [], language + ' ' + name + ' has no DOM overflow');
        if (expected === 'done') {
          // No role name on the end card is split across two lines ("Bitki / büyücüsü" used to wrap).
          const split = await page.evaluate(() => {
            const who = document.getElementById('doneWho'), nodes = [], walk = document.createTreeWalker(who, NodeFilter.SHOW_TEXT);
            let text = '';
            while (walk.nextNode()) { nodes.push({ node: walk.currentNode, at: text.length }); text += walk.currentNode.textContent; }
            const point = i => { const n = nodes.findLast(n => n.at <= i); return [n.node, i - n.at]; };
            let from = 0;
            return text.split(' · ').filter(Boolean).filter(name => {
              const start = text.indexOf(name, from), range = document.createRange();
              from = start + name.length;
              range.setStart(...point(start)); range.setEnd(...point(from - 1)); range.setEnd(range.endContainer, range.endOffset + 1);
              return new Set([...range.getClientRects()].filter(r => r.width > 1).map(r => Math.round(r.bottom))).size > 1;
            });
          });
          assert.deepEqual(split, [], language + ' ' + name + ' keeps each role name on one line');
        }
        assert.deepEqual([...new Set(seen.paint.filter(mark => mark.spill).map(mark => mark.id + ' ' + mark.value))], [], language + ' ' + name + ' has no canvas text overflow');
        if (language === 'tr') {
          const actual = [...new Set([...seen.strings, ...seen.paint.map(mark => mark.value)])];
          const escaped = RegExp.escape;
          const transl = Object.entries(tables.en).filter(([key, word]) => word !== tables.tr[key] &&
            /[a-z]/i.test(word.replace(/\{\w+\}/g, '')));
          const leaks = actual.filter(value => transl.some(([, word]) => {
            const pattern = word.split(/\{\w+\}/).map(escaped).join('.*?');
            return new RegExp(String.raw`(?<![\p{L}])${pattern}(?![\p{L}])`, 'u').test(value);
          }));
          assert.deepEqual(leaks, [], name + ' has no English UI text');
        }
        await page.screenshot({ scale: 'css', path: join(folder, `${phone}-${name}.png`) });
        return seen;
      }
      const menu = page.locator('#menu .language');
      const pauseLanguage = page.locator('#paused .language');
      const bounds = await menu.boundingBox();
      assert.ok(bounds.width >= 44 && bounds.height >= 44, 'menu language tap target');
      await inspect('menu', 'menu');
      const other = language === 'tr' ? 'en' : 'tr';
      await menu.tap();
      assert.equal(await page.locator('html').getAttribute('lang'), other);
      await page.reload();
      await until(page, () => window.borrowedState?.().screen === 'menu', 'remembered language after reload');
      assert.equal(await page.locator('html').getAttribute('lang'), other);
      await menu.tap();
      await page.locator('#daily').tap();
      await inspect('first-island', 'play');
      // A Daily life carries a small calendar with today's day in the top strip, clear of the pause and notes buttons.
      const daily = await state(page), mark = daily.dailyMark;
      assert.ok(daily.daily && mark?.day === date.getDate(), 'a Daily life shows today on a calendar while playing');
      assert.deepEqual([daily.seed, daily.lies], [seed, true], 'comparison parameters do not change the Daily');
      const apart = (a, b) => !b || a.x + a.w <= b.x || b.x + b.width <= a.x || a.y + a.h <= b.y || b.y + b.height <= a.y;
      for (const id of ['#pause', '#notes-button']) {
        const box = await page.locator(id).boundingBox({ timeout: 2000 }).catch(() => null);
        assert.ok(apart(mark, box), `the calendar does not cover ${id} (${JSON.stringify([mark, box])})`);
      }
      assert.ok(mark.y >= 0 && mark.y + mark.h <= daily.viewTop + 2, `the calendar sits inside the top strip (${JSON.stringify(mark)})`);
      if (language === 'tr') {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.locator('.kit-hint.still .label').waitFor();
        assert.equal(await page.locator('.kit-hint .label').textContent(), tables.tr.tapMemory);
        await inspect('still-hint', 'play');
        await page.emulateMedia({ reducedMotion: 'no-preference' });
      }

      async function visit(k, lock, practice, screen) {
        // Set a starting tile near each lock to isolate localization and layout from camera travel.
        await page.evaluate(lock => {
          const s = window.borrowedSim(), spot = s.spots.find(p => p.lock === lock);
          let at = spot;
          if (lock === 'leap') at = s.pad;
          if (lock === 'push') {
            const rock = s.grid.indexOf('B');
            const x = rock % s.w, y = Math.floor(rock / s.w);
            at = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
              .find(p => s.grid[p.y * s.w + p.x] === '.');
          }
          s.px = at.x + .5; s.py = at.y + .5; s.path = [];
        }, lock);
        if (lock !== 'free') await tap(page, (await state(page)).buttons[lock === 'dark' ? 'glow' : lock]);
        if (lock === 'leap') {
          await until(page, () => !window.borrowedState().player.moving, 'the jump lands');
        }
        if (lock !== 'free') {
          const p = (await state(page)).spots.find(p => p.lock === lock);
          await goTo(page, p.tx, p.ty, atMemory(lock));
        }
        const pz = await waitPuzzle(page);
        assert.equal(pz.practice, practice);
        assert.equal(pz.lock, lock);
        if (practice) {
          await inspect(screen, 'puzzle');
          await tap(page, pz.cards[practicePick[pz.form]]);
          await until(page, () => window.borrowedState().puzzle?.practice === false, 'live puzzle');
          await until(page, () => window.borrowedState().puzzle?.settled, 'live photos settle');
        }
        await inspect(screen + '-live', 'puzzle');
        assert.ok((await state(page)).dailyMark, 'the Daily calendar stays on the photo puzzle');
        await tap(page, (await state(page)).puzzle.cards[correctTap(puzzleOf(seed, k, lock))]);
        await until(page, () => window.borrowedState().memoryShowing, 'earned photo');
        if (k === 0) await inspect('memory', 'play');
        await skipMemory(page, phone, null);
      }

      await tap(page, (await state(page)).buttons.rewind);
      await inspect('power-no-mirror', 'play');
      await tap(page, (await state(page)).buttons.push);
      await inspect('power-cracked-rock', 'play');
      await visit(0, 'free', true, 'teaching');
      await page.locator('#pause').tap();
      const pauseBounds = await pauseLanguage.boundingBox();
      assert.ok(pauseBounds.width >= 44 && pauseBounds.height >= 44, 'pause language tap target');
      const frozen = await state(page);
      await pauseLanguage.tap();
      assert.equal(await page.locator('html').getAttribute('lang'), other);
      await pauseLanguage.tap();
      const still = await state(page);
      assert.deepEqual([still.screen, still.paused], [frozen.screen, true]);
      assert.equal((await state(page)).life, frozen.life);
      await inspect('pause', 'play');
      await page.reload();
      await until(page, () => window.borrowedState?.().screen === 'menu', 'localized continue');
      assert.equal(await page.locator('html').getAttribute('lang'), language, 'the pause choice survives reload');
      await inspect('continue', 'menu');
      await page.locator('#continueRun').tap();
      for (let k = 0; k < 3; k++) {
        if (k === 1) await visit(k, 'push', true, 'torn');
        if (k === 2) {
          await visit(k, 'leap', true, 'signed');
          await visit(k, 'dark', false, 'recurring-seal');
        }
        const lineup = await pick(page, decks[k].answer);
        if (k === 0) await inspect('lineup', 'lineup');
        await tap(page, lineup.sure);
        if (k === 0) await inspect('right-reveal', 'reveal');
        if (k < 2) {
          await until(page, () => window.borrowedState().nextReady, 'chapter buttons');
          await inspect(k === 0 ? 'chapter-grown' : 'chapter-old', 'chapter');
          await tap(page, (await state(page)).next);
        }
      }
      await inspect('win', 'done');
      assert.equal((await state(page)).status, 'remembered');
      await page.locator('#doneAlbum').tap();
      await inspect('album', 'album');
      await page.locator('#albumBack').tap();
      const share = await inspect('share', null, () => page.locator('#shareCard').tap());
      const sharePaint = share.paint.filter(mark => mark.width === 720 && !mark.id).map(mark => mark.value);
      assert.ok(sharePaint.includes(tables[language].title), 'the exported PNG paints the title in the selected language');
      const day = await page.evaluate(async () => new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium' }).format((await import(new URL('../kit/daily.js', location.href).href)).sharedDate()));
      assert.ok(sharePaint.includes(tables[language].dailyDate.replace('{date}', day)), 'the exported PNG formats the date in the selected language');
      await page.locator('#shareBack').tap();
      await page.locator('#doneMenu').tap();
      // A found role in the gallery can be tapped: its name replaces the count line, and a button opens its keepsake page.
      await until(page, () => window.borrowedState().galleryCells?.length === 16, 'the gallery is drawn');
      for (const height of [568, viewport.height]) {
        await page.setViewportSize({ width: viewport.width, height });
        await until(page, () => { const c = document.getElementById('gallery'); return c.height === Math.round(c.getBoundingClientRect().height * Math.min(2, devicePixelRatio)); }, 'gallery bitmap follows a height-only resize');
      }
      const menuState = await state(page), found = menuState.galleryCells.filter(cell => cell.found);
      assert.equal(found.length, 3, 'three roles found in the gallery');
      await page.touchscreen.tap(found[1].x, found[1].y);
      await until(page, () => window.borrowedState().galleryPick, 'a picked role');
      assert.equal(await page.locator('#galleryRole').textContent(), tables[language]['role' + found[1].id], 'the picked circle shows its role name');
      assert.ok(await page.locator('#bestLine').isHidden(), 'the role name takes the count line');
      await inspect('gallery-pick', 'menu');
      const keep = (await state(page)).galleryPick.page;
      await page.locator('#galleryKeepsake').tap();
      await until(page, () => window.borrowedState().screen === 'album', 'keepsake page');
      const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('borrowed-save')).album);
      assert.equal((await state(page)).albumPage, keep, 'the keepsake button opens that page');
      assert.ok(kept[keep].chapters.some(c => c.portrait && roleId(c.portrait) === found[1].id), 'the keepsake page holds the picked role');
      await page.locator('#albumBack').tap();
      await until(page, () => window.borrowedState().screen === 'menu', 'menu after the keepsake');
      await page.locator('#play').tap();
      await until(page, () => window.borrowedState().screen === 'play', 'a free life');
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert.equal((await state(page)).dailyMark, null, 'a free life shows no Daily calendar');
      await page.evaluate(() => { window.borrowedSim().life = 0.08; });
      await until(page, () => window.borrowedState().outcome === 'faded', 'loss reveal');
      await sleep(1200);
      await inspect('loss-reveal', 'reveal');
      await inspect('loss', 'done');
      assert.equal((await state(page)).status, 'faded');
      assert.deepEqual(errors, [], 'localized page errors');
      console.log(`ok   borrowed ${language} on ${phone} ${viewport.width}x${viewport.height}`);
    } finally {
      await context.close();
    }
  }
}

// Torn edges are told apart by outline, not hue, so they must differ in shape by more than a few pixels: the smallest
// mean vertical gap between any two edges, across the photo width, is at least 8 px (the old edges had 4.2).
{
  const html = await readFile(join(root, 'borrowed/index.html'), 'utf8');
  const tears = JSON.parse(html.match(/const TEARS = (\[[\s\S]*?\]);/)[1].replace(/,\s*\]/g, ']'));
  const at = (p, t) => { const f = t * (p.length - 1), i = Math.min(p.length - 2, Math.floor(f)); return p[i] + (p[i + 1] - p[i]) * (f - i); };
  let gap = Infinity;
  for (let a = 0; a < tears.length; a++) for (let b = a + 1; b < tears.length; b++) {
    let sum = 0; for (let k = 0; k <= 100; k++) sum += Math.abs(at(tears[a], k / 100) - at(tears[b], k / 100));
    gap = Math.min(gap, sum / 101);
  }
  assert.ok(tears.length === 4 && gap >= 8, `torn edges differ in outline by at least 8 px on average (${gap.toFixed(1)})`);
}
// The notebook (setting "notebook", default off; beads lab-ndmm) and the small fixes from the same playtest notes
// (lab-efst): Light's reach before spending, the price rising from the pressed button, key caps, the case row's fade.
async function notebookTour(browser, phone) {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'en-US' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const step = async (name, fn) => { try { await fn(); console.log(`ok   borrowed notebook on ${phone}: ${name}`); } catch (e) { e.message = `${name}: ${e.message}`; throw e; } };
  const stored = () => page.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)]))));
  const marks = lock => page.evaluate(lock => {
    const row = document.querySelector(`#notesMemories [data-lock="${lock}"]`);
    return { state: row?.dataset.state ?? null, marks: [...(row?.querySelectorAll('figure') ?? [])].map(f => f.dataset.mark), order: [...document.querySelectorAll('#notesMemories [data-lock]')].map(r => r.dataset.lock) };
  }, lock);
  const openNotes = async (point, from) => {
    await tap(page, point);
    await until(page, () => window.borrowedState().notes.open, `the notebook opens from ${from}`, 3000);
    const st = await state(page);
    assert.ok(st.paused, `the game is paused under the notebook (${from})`);
    const back = await page.locator('#notesBack').boundingBox(), vp = page.viewportSize();
    assert.ok(back.y >= 0 && back.y + back.height <= vp.height && back.height >= 44, `Back is on screen in the notebook (${from})`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the notebook does not scroll sideways');
    return st;
  };
  const closeNotes = async screen => {
    await page.locator('#notesBack').tap();
    await until(page, screen => { const s = window.borrowedState(); return !s.notes.open && !s.paused && s.screen === screen; }, `Back returns to ${screen}`, 3000, screen);
  };
  try {
    await step('the record, in Node: a memory left for later gives nothing (Daily seed 4255996399)', async () => { proveNotebook(); });
    await page.goto(`${base}/borrowed/?seed=11`); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu');
    await step('the case row fades where more cases wait', async () => {
      await page.goto(`${base}/borrowed/`); await until(page, () => window.borrowedState?.().bookMore === 'right', 'the case row marks more cases to the right');
      await page.evaluate(() => { const b = document.querySelector('#book'); b.scrollLeft = b.scrollWidth; });
      await until(page, () => window.borrowedState().bookMore === 'left', 'at its end the row marks cases to the left');
      assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector('#book')).maskImage || getComputedStyle(document.querySelector('#book')).webkitMaskImage), 'none', 'the marked edge is faded');
      await page.goto(`${base}/borrowed/?seed=11`); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu again');
    });
    await step('off by default: the game as it was', async () => {
      await page.locator('#play').tap();
      let st = await state(page);
      assert.equal(st.settings.notebook, 'off', 'the notebook is off by default');
      assert.deepEqual(Object.keys(st.buttons), ['glow', 'push', 'leap', 'rewind', 'who'], 'the bar keeps its five buttons');
      await until(page, () => !window.borrowedState().intro, 'the opening passes', 6000);
      if (!st.keyboard) assert.ok(!(await canvasWords(page)).some(w => w.text === '↵' || w.text === 'N'), 'a touch player sees no key caps');
      await page.keyboard.press('n');
      st = await state(page);
      assert.ok(!st.notes.open && !st.paused, 'N does nothing with the notebook off');
      await finger(page, '#pause', [['pointerdown', 0, 0]]);
      assert.ok(await page.locator('#notesOpen').isHidden(), 'the pause card has no Notebook button with the setting off');
      await page.locator('#toMenu').tap();
    });
    await step('the setting, on the menu', async () => {
      await page.locator('#optsButton').tap();
      await page.locator('#menuOpts [data-setting="notebook"] [data-value="on"]').tap();
      assert.equal((await state(page)).settings.notebook, 'on');
      assert.equal(await page.evaluate(() => localStorage.getItem('borrowed:set:notebook')), 'on', 'kept under its own new key');
      // a fresh load, so the setting comes from storage (a choice made on a page holds for that page, whatever another tab does)
      await page.goto(`${base}/borrowed/?seed=11`); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu after a reload');
      assert.equal((await state(page)).settings.notebook, 'on', 'the setting is kept across a reload');
    });
    const z = puzzleOf(11, 0, 'free'), right = correctTap(z), other = 1 - right;
    assert.notEqual(z.form, 'torn', 'seed 11 opens with a plain pair'); // card index = photograph index
    const rows = () => page.evaluate(() => [...document.querySelectorAll('#notesMemories [data-lock]')].map(r => ({
      lock: r.dataset.lock, state: r.dataset.state, kinds: r.querySelector('.kinds')?.dataset.kinds ?? '', pictures: r.querySelectorAll('.note-photos, figure, .note-photos canvas').length, words: r.querySelector('small').textContent,
    })));
    await step('from the island: only what the screen has shown, and nothing spent', async () => {
      await page.locator('#play').tap();
      let st = await state(page);
      assert.deepEqual(Object.keys(st.buttons), ['glow', 'push', 'leap', 'rewind', 'notes', 'who'], 'the notebook joins the bar before Who?');
      const xs = Object.values(st.buttons).map(b => b.x);
      assert.ok(xs[0] >= 26 && xs.at(-1) <= 334 && xs.every((x, i) => !i || x - xs[i - 1] >= 50), `six buttons fit a 360 px bar with 44 px targets (${xs})`);
      await until(page, () => !window.borrowedState().intro, 'the opening passes', 6000);
      st = await state(page);
      const onScreen = p => p.y >= st.viewTop && p.y <= st.viewBottom, hidden = st.spots.filter(p => !onScreen(p));
      assert.ok(hidden.length > 0, 'seed 11 starts with memories above the screen');
      // the save and the candle are read before the notebook opens, on the island, where the candle burns
      const before = await stored(), life = st.life;
      const opened = await openNotes(st.buttons.notes, 'the bar before a step is taken');
      assert.ok(life - opened.life >= 0 && life - opened.life < 0.1, `opening costs no years: only the moments before the tap landed burned (${life} to ${opened.life})`);
      await sleep(900);
      assert.equal((await state(page)).life, opened.life, 'the candle stands still while the notebook is open on the island');
      assert.equal(await stored(), before, 'opening the notebook writes nothing');
      const seen = await rows();
      assert.deepEqual(seen.map(r => r.lock).sort(), st.spots.filter(onScreen).map(p => p.lock).sort(), 'only memories whose orb has been on screen are listed');
      assert.ok(hidden.every(p => !seen.some(r => r.lock === p.lock)), 'a memory above the screen is not in the notebook');
      for (const r of seen) {
        assert.equal(r.state, 'unseen');
        assert.equal(r.kinds, '', `${r.lock} is met and not opened: its name alone, no clue kinds`);
        assert.match(r.words, /Not opened yet/);
        assert.equal(r.pictures, 0, 'no photographs of an unopened memory');
      }
      // words for what the pictures say
      const said = await page.evaluate(() => ({ clues: [...document.querySelectorAll('#notesClues canvas')].map(c => [c.getAttribute('role'), c.getAttribute('aria-label')]), faces: [...document.querySelectorAll('#notesFaces canvas')].map(c => [c.getAttribute('role'), c.getAttribute('aria-label')]) }));
      assert.ok(said.clues.length === 4 && said.clues.every(([role, label]) => role === 'img' && /not remembered yet/.test(label)), `each clue has its words (${said.clues})`);
      assert.ok(said.faces.length === 6 && said.faces.every(([role, label], i) => role === 'img' && label.startsWith(`Face ${i + 1}: `) && /Still fits\.$/.test(label)), `each face has its words (${said.faces[0]})`);
      await closeNotes('play');
      assert.equal(await stored(), before, 'closing it writes nothing');
      assert.ok((await state(page)).life < life + 1e-9, 'the candle goes on from where it stood');
      // the setting turned off in another tab: this run keeps the one it started with, bar and N alike
      await page.evaluate(() => { localStorage.setItem('borrowed:set:notebook', 'off'); dispatchEvent(new StorageEvent('storage', { key: 'borrowed:set:notebook' })); });
      st = await state(page);
      assert.ok(st.notes.on && 'notes' in st.buttons, 'a change made in another tab leaves this run its button');
      await page.keyboard.press('n');
      await until(page, () => window.borrowedState().notes.open, 'and N still agrees with the button', 3000);
      await page.keyboard.press('Escape');
      await until(page, () => !window.borrowedState().paused, 'Escape closes it', 3000);
      // and a change on this run's own pause card does not take the other tab's notebook setting with it
      await finger(page, '#pause', [['pointerdown', 0, 0]]);
      await page.locator('#pauseOpts [data-setting="hints"] [data-value="off"]').tap();
      await page.locator('#pauseOpts [data-setting="hints"] [data-value="on"]').tap();
      assert.ok(await page.locator('#notesOpen').isVisible(), 'the pause card keeps its Notebook button');
      await page.locator('#notesOpen').tap();
      await until(page, () => window.borrowedState().notes.from === 'pause', 'which still opens the notebook', 3000);
      await page.locator('#notesBack').tap();
      await page.locator('#resume').tap();
      await until(page, () => !window.borrowedState().paused, 'resumed', 3000);
      assert.ok('notes' in (await state(page)).buttons, 'and the bar keeps its button');
      await page.evaluate(() => { localStorage.setItem('borrowed:set:notebook', 'on'); dispatchEvent(new StorageEvent('storage', { key: 'borrowed:set:notebook' })); });
    });
    await step('a live puzzle and a memory left for later: no photographs', async () => {
      let st = await state(page);
      const free = st.spots.find(p => p.lock === 'free');
      await goTo(page, free.tx, free.ty, atMemory('free'));
      const pz = await finishPractice(page);
      assert.ok((await state(page)).notes.corner, 'a live puzzle has the notebook in its corner');
      await openNotes((await state(page)).notes.corner, 'a puzzle');
      let row = (await rows()).find(r => r.lock === 'free');
      assert.deepEqual([row.state, row.pictures], ['now', 0], 'the open memory is named, its photographs stay on the table');
      await closeNotes('puzzle');
      // a wrong tap shows that photograph true; the notebook still holds no photograph
      await tap(page, pz.cards[other]);
      await until(page, other => window.borrowedState().puzzle.tried[other], 'the wrong tap is marked', 3000, other);
      await tap(page, (await state(page)).puzzle.later);
      await until(page, () => window.borrowedState().screen === 'play', 'left for later', 3000);
      st = await state(page);
      const before = await stored(), life = st.life;
      const opened = await openNotes(st.buttons.notes, 'the bar');
      assert.ok(life - opened.life >= 0 && life - opened.life < 0.1, 'opening costs no years');
      await sleep(700);
      assert.equal((await state(page)).life, opened.life, 'the candle stands still');
      row = (await rows()).find(r => r.lock === 'free');
      assert.deepEqual([row.state, row.pictures], ['later', 0], 'a memory left for later shows no photographs');
      assert.equal(row.kinds, [...st.spots.find(p => p.lock === 'free').dims].sort().join(''), 'once opened, it shows the kinds its orb shows');
      assert.match(row.words, /Walk back to look/, 'it says to walk back');
      await shot(page, phone, 'notes-1-later');
      await closeNotes('play');
      assert.equal(await stored(), before, 'opening and closing the notebook writes nothing');
    });
    await step('by a real touch, by N, and from Pause', async () => {
      // a real touch: the click that follows it lands where Back is, and must not close the notebook
      const real = (await state(page)).buttons.notes;
      await page.touchscreen.tap(Math.round(real.x), Math.round(real.y));
      await sleep(500);
      assert.ok((await state(page)).notes.open, 'the notebook stays open after a real touch on its bar button');
      await sleep(400); // past the dropped-click window
      await closeNotes('play');
      await page.keyboard.press('n');
      await until(page, () => window.borrowedState().notes.open, 'N opens the notebook', 3000);
      await page.keyboard.press('Escape');
      await until(page, () => { const s = window.borrowedState(); return !s.notes.open && !s.paused && s.screen === 'play'; }, 'Escape closes the notebook without pausing', 3000);
      await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', repeat: true, bubbles: true })));
      assert.ok(!(await state(page)).paused, 'Escape held down does not go on to pause the game');
      await finger(page, '#pause', [['pointerdown', 0, 0]]);
      await page.locator('#notesOpen').tap();
      await until(page, () => window.borrowedState().notes.from === 'pause', 'Pause opens the notebook', 3000);
      await page.locator('#notesBack').tap();
      await until(page, () => { const s = window.borrowedState(); return !s.notes.open && s.paused; }, 'Back returns to the pause card', 3000);
      assert.ok(await page.locator('#paused').evaluate(el => el.classList.contains('on')), 'the pause card shows again');
      await page.locator('#resume').tap();
    });
    await step('a solved memory, and the notebook beside Who?', async () => {
      await tap(page, (await state(page)).player); // the tile under the player opens the waiting memory again
      const pz = await waitPuzzle(page);
      await tap(page, pz.cards[right]);
      await skipMemory(page);
      let st = await state(page);
      await tap(page, st.buttons.who);
      await until(page, () => window.borrowedState().screen === 'lineup' && window.borrowedState().notes.corner, 'the portraits have the notebook in their corner', 3000);
      // seals on the solved pair, with the seal of the TRUE photograph listed as exposed: only the lie's seal may be crossed
      await page.evaluate(liar => { const s = window.borrowedSim(), z = s.spots.find(p => p.lock === 'free').puzzle; z.frags.forEach((f, i) => { f.seal = i; }); s.exposed.length = 0; s.exposed.push(1 - liar); }, z.liar);
      const corner = (await state(page)).notes.corner;
      await page.touchscreen.tap(Math.round(corner.x), Math.round(corner.y));
      await until(page, () => window.borrowedState().notes.open, 'a real touch on the corner opens the notebook', 3000);
      await sleep(500);
      st = await state(page);
      assert.ok(st.notes.open && st.paused, 'and it stays open');
      const m = await marks('free');
      assert.equal(m.state, 'solved');
      assert.equal(m.marks[z.liar], 'lie', 'once the lie has torn it is marked as the lie');
      assert.ok(m.marks.every((v, i) => i === z.liar || v === 'true'), 'the other photographs are marked true');
      // read from the record the drawing itself leaves
      // read from the pixels: the red of a crossed seal (#ff8c80) inside the seal's disc, at (76, 72) of 96, radius 9
      const drawn = await page.evaluate(() => [...document.querySelectorAll('#notesMemories [data-lock="free"] figure canvas')].map(c => {
        const k = c.width / 96, cx = 76 * k, cy = 72 * k, r = 9 * k, d = c.getContext('2d').getImageData(cx - r, cy - r, 2 * r, 2 * r).data;
        let red = 0;
        for (let y = 0; y < 2 * r; y++) for (let x = 0; x < 2 * r; x++) {
          if (Math.hypot(x - r, y - r) > r) continue;
          const i = (y * 2 * r + x) * 4;
          if (Math.abs(d[i] - 255) < 14 && Math.abs(d[i + 1] - 140) < 24 && Math.abs(d[i + 2] - 128) < 24) red++;
        }
        return [red, c.getAttribute('aria-label')];
      }));
      assert.ok(drawn[z.liar][0] > 40 && drawn[1 - z.liar][0] === 0, `only the seal of the photograph that lied is drawn crossed (red pixels: ${drawn.map(d => d[0])})`);
      assert.ok(drawn.every(([, label], i) => label.startsWith(`Photo ${i + 1}: `)), `each photograph has its words (${drawn.map(d => d[1])})`);
      assert.match(drawn[z.liar][1], /Signed with the \w+ seal, crossed out\.$/, 'the words say the seal of the lie is crossed out');
      assert.match(drawn[1 - z.liar][1], /Signed with the \w+ seal\.$/, 'and that the other seal is not');
      await page.evaluate(() => { const s = window.borrowedSim(), z = s.spots.find(p => p.lock === 'free').puzzle; z.frags.forEach(f => { delete f.seal; }); s.exposed.length = 0; });
      assert.match(await page.locator('#notesFit').textContent(), new RegExp(`^${st.candidates.length}\\b`), 'the notebook counts the faces that still fit');
      const out = await page.evaluate(() => [...document.querySelectorAll('#notesFaces canvas')].map(c => c.getAttribute('aria-label')));
      assert.equal(out.filter(l => /Ruled out by: \w/.test(l)).length, 6 - st.candidates.length, `each crossed-out face says what rules it out (${out.at(-1)})`);
      await shot(page, phone, 'notes-2-who');
      // Backspace closes the notebook; held down, it must not go on to leave the portraits
      await page.keyboard.press('Backspace');
      await until(page, () => { const s = window.borrowedState(); return !s.notes.open && !s.paused; }, 'Backspace closes the notebook', 3000);
      await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', repeat: true, bubbles: true })));
      assert.equal((await state(page)).screen, 'lineup', 'Backspace held down stays on the portraits');
      await tap(page, (await state(page)).back);
    });
    await step('key caps for keyboard players', async () => {
      // this phone context has no keyboard until a key is pressed
      const st = await state(page);
      assert.equal(st.screen, 'play');
      assert.ok(st.keyboard, 'the N key earlier marked this player as a keyboard player');
      const words = (await canvasWords(page)).map(w => w.text);
      assert.ok(['1', '2', '3', '4', 'N', '↵'].every(c => words.includes(c)), `the bar names the key of each button (${words})`);
    });
    await step('Light shows its reach before it is spent, and the price rises from its button', async () => {
      const t = chapterOf(11, 0), dark = t.spots.find(p => p.lock === 'dark');
      const was = await state(page);
      let st = await goTo(page, dark.x, dark.y, s => s.ready.glow);
      assert.ok(st.lightRing > 0, 'the dashed reach shows while the player is near the dark memory');
      assert.deepEqual(st.chapters.map(c => [c.uses, c.years]), was.chapters.map(c => [c.uses, c.years]), 'no years were spent to see it');
      assert.ok(st.t > was.t && Math.abs((was.life - st.life) - st.burn * (st.t - was.t) / 60) < 1e-6, `the candle lost the walk and nothing else (${was.life - st.life} over ${st.t - was.t} ticks at ${st.burn})`);
      await tap(page, st.buttons.glow);
      await until(page, () => window.borrowedState().floats.length > 0, 'the price floats', 2000);
      st = await state(page);
      const f = st.floats.at(-1);
      assert.ok(f && f.spent === 10, 'Light floats its price');
      assert.ok(Math.abs(f.x - st.buttons.glow.x) <= 1 && f.y < st.buttons.glow.y - 40 && f.y > st.viewBottom - 40, `the price rises from the Light button (${JSON.stringify(f)})`);
      assert.equal(st.lightRing, 0, 'the reach leaves once the patch is lit');
    });
    assert.deepEqual(errors, [], 'page errors');
  } finally { await context.close(); }
}

// The polish round of 2026-12-22 (--polish runs it alone): star goals on the candle, prices that end the life, the
// Reveal price setting, hands off, the clean proof seal, the Daily's week and sure route, the search for a lost self,
// album captions. Lives are started from the tab's own reload record where a late chapter is needed.
async function polishTour(browser, phone) {
  const errors = [], failures = [];
  // Every step runs, so one run names every step a change breaks.
  const step = async (name, fn) => { try { await fn(); console.log(`ok   borrowed polish on ${phone}: ${name}`); } catch (e) { failures.push(name); console.log(`FAIL borrowed polish on ${phone}: ${name}: ${e.message.split('\n')[0]}`); } };
  // No fixed clock here: Playwright's clock replaces performance, and the page then drops its reload record.
  const now = sharedDate(), dayOf = back => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, DAY = dayOf(0);
  const bookOf = (solved, extra = {}) => ({ stars: Object.fromEntries(Array.from({ length: solved }, (_, i) => [i + 1, 3])), tries: Object.fromEntries(Array.from({ length: solved }, (_, i) => [i + 1, 1])), ...extra });
  const saveOf = (o = {}) => ({ v: 1, sound: false, best: 0, runs: 3, gallery: {}, daily: {}, taught: 255, practice: 15, album: [], book: bookOf(0), ...o });
  const open = async ({ save = saveOf(), set = {}, w = 360, h = 640, query = '' } = {}) => {
    const context = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'en-US' });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await context.route(u => !String(u).startsWith(base), r => r.fulfill({ status: 204, body: '' }));
    await page.addInitScript(([save, set]) => {
      // window.dayShift moves the page's date by that many ms (Date only: performance and the reload record are untouched)
      const Real = Date; window.dayShift = 0;
      window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + window.dayShift); } static now() { return Real.now() + window.dayShift; } };
      if (localStorage.getItem('__seeded')) return;
      localStorage.setItem('__seeded', '1'); localStorage.setItem('borrowed-save', JSON.stringify(save));
      for (const [k, v] of Object.entries(set)) localStorage.setItem('borrowed:set:' + k, v);
    }, [save, set]);
    page.addr = `${base}/borrowed/?labRunSource=agent${query}`;
    await page.goto(page.addr); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu');
    return page;
  };
  const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('borrowed-save')));
  const playing = page => until(page, () => window.borrowedState().screen === 'play', 'the island');
  // Continue a life from a reload record made in Node (the format checkpoint() writes).
  const resume = async (page, s, mode = 'case', extra = {}) => {
    s.events.length = 0;
    const record = { version: 1, screen: 'play', mode, dayKey: DAY, touched: true, selected: -1, vignette: null, newRoles: 0, counting: false, ...extra, s: { ...s, dark: [...s.dark], lit: [...s.lit], open: null }, pz: null };
    await page.evaluate(r => { r.url = location.href; sessionStorage.setItem('borrowed-save', JSON.stringify(r)); }, record);
    await page.reload(); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu with a life to continue');
    if (await page.locator('#continueRun').isHidden()) throw new Error('no life to continue: ' + await page.evaluate(() => { const r = JSON.parse(sessionStorage.getItem('borrowed-save') ?? 'null'); return JSON.stringify({ nav: performance.getEntriesByType('navigation')[0]?.type, has: !!r, screen: r?.screen, mode: r?.mode, url: r?.url, here: location.href }); }));
    await page.locator('#continueRun').tap(); await playing(page);
  };
  const lastChapter = (seed, opts, life) => { const s = newRun(seed, opts); while (s.chapter < (s.last ?? 2)) { guess(s, s.answer); nextChapter(s); } if (life) { s.life = life; s.chapterStart.life = life; } return s; };
  // Every word painted in one frame, with its colour.
  const painted = page => page.evaluate(() => new Promise(resolve => {
    const g = document.querySelector('#c').getContext('2d'), fill = g.fillText, words = [];
    g.fillText = function(text, ...a) { words.push({ text: String(text), fill: String(this.fillStyle) }); return fill.call(this, text, ...a); };
    requestAnimationFrame(() => requestAnimationFrame(() => { g.fillText = fill; resolve(words); }));
  }));
  const pixel = (page, x, y) => page.evaluate(([x, y]) => { const c = document.querySelector('#c'), k = c.width / c.clientWidth; return [...c.getContext('2d').getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data].slice(0, 3); }, [x, y]);
  const knowAll = page => page.evaluate(() => { const s = window.borrowedSim(); s.known = [...s.faces[s.answer]]; });
  const nameAnswer = async page => {
    const answer = await page.evaluate(() => window.borrowedSim().answer);
    await tap(page, (await state(page)).buttons.who); await until(page, () => window.borrowedState().screen === 'lineup', 'the portraits');
    await sleep(350); await tap(page, (await state(page)).cards[answer]);
    await until(page, a => window.borrowedState().selected === a, 'the face is picked', 3000, answer);
    await tap(page, (await state(page)).sure);
    await until(page, () => ['chapter', 'done'].includes(window.borrowedState().screen), 'the name is judged', 12000);
  };
  const life = async (page, know = false) => { // name every self right (lucky names, or proven with know): the end card
    for (;;) {
      if (know) await knowAll(page);
      await nameAnswer(page);
      if ((await state(page)).screen === 'done') return;
      await until(page, () => window.borrowedState().nextReady, 'chapter card', 6000); await tap(page, (await state(page)).next); await playing(page);
    }
  };
  const visible = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); return !!e && !e.hidden && e.getClientRects().length > 0; }, sel);

  await step('star goals: the candle ticks and the pause card match the end card at 320 and 360 px; a Daily has none', async () => {
    for (const [w, h] of [[320, 568], [360, 640]]) for (const [n, tries] of [[3, 0], [7, 15], [12, 0]]) {
      const page = await open({ w, h, save: saveOf({ book: { ...bookOf(n - 1), tries: { ...bookOf(n - 1).tries, [n]: tries } } }) });
      await page.locator('#play').tap(); await playing(page); await sleep(300);
      const st = await state(page), goals = starTargets(newRun(caseSeed(n, tries), { plan: planOf(n) }));
      assert.equal(st.case, n); assert.deepEqual(st.par, goals, `case ${n}: the goals are the end card's`);
      if (n === 7) assert.deepEqual(goals, [38, 49], 'case 7 deal 15: two stars 38, three stars 49 (not half the candle, 63)');
      const { x, base: foot, full, years: life } = st.candle;
      for (const [k, tick] of st.parTicks.entries()) {
        assert.equal(tick.goal, goals[k]);
        assert.ok(tick.y >= foot - full - 0.5 && tick.y <= foot + 0.5, `the tick is inside the candle's ${full} px (${tick.y})`);
        assert.ok(Math.abs(tick.y - (foot - full * goals[k] / life)) < 0.8, `the tick sits at ${goals[k]} years (${tick.y})`);
        const [r, g, b] = await pixel(page, x - 13, tick.y);
        assert.ok(r > 200 && g > 150 && b < 150, `a gold tick is painted beside the candle at ${goals[k]} years (${[r, g, b]})`);
      }
      assert.ok(st.parTicks[0].y - st.parTicks[1].y >= 2 || goals[1] - goals[0] < 6, 'two ticks can be told apart');
      await page.locator('#pause').tap();
      const line = await page.locator('#pausePar').innerText();
      assert.ok(line.includes(`${goals[0]}+`) && line.includes(`${goals[1]}+`), `the pause card names the goals (${line})`);
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('#pausePar .nb')].every(e => e.getClientRects().length === 1)), true, 'no goal breaks across lines');
      const veil = await page.evaluate(() => getComputedStyle(document.querySelector('#paused')).backgroundColor);
      assert.ok(Number(/, ([\d.]+)\)$/.exec(veil)?.[1] ?? 1) >= 0.95, `the pause card hides the island (${veil})`);
      // once the years are gone the tick turns grey
      await page.locator('#resume').tap(); await page.evaluate(g => { window.borrowedSim().life = g - 2; }, goals[1]); await sleep(120);
      assert.equal((await state(page)).parTicks[1].met, false, 'a missed goal is no longer gold');
      await page.context().close();
    }
    const page = await open(); await page.locator('#daily').tap(); await playing(page);
    const st = await state(page); assert.equal(st.par, null); assert.equal(st.parTicks, null);
    await page.locator('#pause').tap(); assert.equal(await page.evaluate(() => document.querySelector('#pausePar').hidden), true, 'a Daily has no star goals');
    await page.context().close();
  });

  await step('a price that ends the life says so: the name at 24 and 31 years, Reveal at 4 and 6, and a missing clue says where it is', async () => {
    const plan = planOf(7), seed = caseSeed(7, 15), page = await open({ save: saveOf({ book: bookOf(6) }) });
    for (const [years, words, deadly] of [[24, 'Ends this life', true], [31, 'Ends this chapter', false]]) {
      await resume(page, lastChapter(seed, { plan }, years));
      await until(page, () => window.borrowedState().parTicks, 'the candle is drawn', 4000);
      const at = await state(page); assert.ok(at.burnChip && at.burn / 0.15 > 1.2, `the Old chapter shows its faster burn (${at.burnChip})`);
      await tap(page, at.buttons.who); await until(page, () => window.borrowedState().screen === 'lineup', 'the portraits'); await sleep(300);
      const seen = await painted(page), line = seen.find(q => q.text.startsWith('Ends this'));
      assert.equal(line?.text, words, `with ${years} years a wrong name: "${words}"`);
      assert.equal(line.fill === '#ff5a4a', deadly, `in red only when it ends the life (${line.fill})`);
      assert.equal((await state(page)).deadly.name, deadly);
      await page.locator('#pause').tap(); await page.locator('#toMenu').tap();
    }
    // the chip's own threshold: a fifth above the classic pace (case 3, Child: 1.23), not above it (case 1)
    for (const [n, chip] of [[3, '×1.2'], [1, null]]) {
      const run = newRun(caseSeed(n), { plan: planOf(n) });
      await resume(page, run); await until(page, () => window.borrowedState().parTicks, 'the candle is drawn', 4000);
      const now = await state(page); assert.equal(now.burnChip, chip, `case ${n} burns ${(now.burn / 0.15).toFixed(3)} times the classic pace: chip ${chip}`);
      await page.locator('#pause').tap(); await page.locator('#toMenu').tap();
    }
    // the dark memory of this chapter cannot be settled first: its puzzle says another memory holds the clue
    const s = lastChapter(seed, { plan }, 100), sp = s.spots.find(q => q.lock === 'dark');
    assert.ok(solvePuzzle(s.faces, s.known, sp.puzzle) < 0, 'the pair is undecided at the start of the chapter');
    await resume(page, s);
    await goTo(page, sp.x, sp.y, st => st.ready.glow || atMemory('dark')(st));
    if ((await state(page)).ready.glow) await tap(page, (await state(page)).buttons.glow);
    await goTo(page, sp.x, sp.y, atMemory('dark')); await waitPuzzle(page);
    assert.ok((await painted(page)).some(q => q.text === 'Another memory holds the clue'), 'with no clue held, the puzzle says where the clue is');
    const price = async years => { await page.evaluate(y => { window.borrowedSim().life = y; }, years); await sleep(120); const seen = await painted(page); return { reveal: seen.filter(q => q.text === '−5').map(q => q.fill), tap: seen.find(q => q.text === 'Wrong tap')?.fill, word: seen.find(q => q.text === 'Reveal')?.fill, st: await state(page) }; };
    const six = await price(6.4);
    assert.ok(six.reveal.length && six.reveal.every(c => c !== '#ff5a4a') && six.word !== '#ff5a4a', `with 6 years Reveal is not in red (${six.reveal})`);
    assert.equal(six.tap, '#ff5a4a', 'with 6 years a wrong tap (12) is');
    const four = await price(4.4);
    assert.ok(four.reveal.length && four.reveal.every(c => c === '#ff5a4a') && four.word === '#ff5a4a', `with 4 years Reveal and its price are in red (${four.reveal}, ${four.word})`);
    assert.deepEqual(four.st.deadly, { name: true, reveal: true, pick: true });
    await page.context().close();
  });

  await step('Reveal price: 10 is charged and shown, a continued life keeps its price, the Daily charges 5', async () => {
    const page = await open({ set: { reveal: '10' }, query: '&seed=11' });
    await page.locator('#optsButton').tap();
    assert.ok((await page.locator('#menuOpts').innerText()).replace(/\s+/g, ' ').includes('Reveal price 5 years 8 years 10 years'.replace(/ (?=\d)/g, ' ')) || /Reveal price\s*5 years\s*8 years\s*10 years/.test(await page.locator('#menuOpts').innerText()), 'the menu options offer 5, 8 and 10');
    await page.locator('#optsButton').tap();
    await page.locator('#play').tap(); await playing(page);
    assert.equal((await state(page)).reveal, 10, 'the life carries the price');
    await openMemory(page, 11, 0, 'free'); const pz = await waitPuzzle(page);
    assert.ok((await painted(page)).some(q => q.text === '−10'), 'the Reveal button reads −10');
    const before = await page.evaluate(() => window.borrowedSim().life);
    await tap(page, pz.show); await until(page, () => window.borrowedState().puzzle?.how === 'shown' || window.borrowedState().memoryShowing, 'Reveal is paid');
    const paid = before - await page.evaluate(() => window.borrowedSim().life);
    assert.ok(paid >= 10 && paid < 11.5, `Reveal took 10 years (${paid})`);
    // the option goes back to 5; the life in the reload record still charges 10
    await page.evaluate(() => localStorage.setItem('borrowed:set:reveal', '5'));
    await until(page, () => window.borrowedState().screen === 'play' && !window.borrowedState().memoryShowing || window.borrowedState().memoryShowing, 'the memory', 8000);
    await page.reload(); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu'); await page.locator('#continueRun').tap();
    await until(page, () => window.borrowedState().reveal !== null, 'the life continues');
    assert.equal((await state(page)).reveal, 10, 'a continued life keeps the price it started with');
    await page.context().close();
    const daily = await open({ set: { reveal: '10' } }); await daily.locator('#daily').tap(); await playing(daily);
    assert.equal((await state(daily)).reveal, 5, 'the Daily always charges 5');
    assert.equal(await daily.evaluate(() => 'show' in window.borrowedSim()), false, 'and its run is the run every player gets');
    await daily.context().close();
  });

  await step('pointing hands off: no hand in the practice pair or on a pair that needs a clue', async () => {
    for (const hints of ['off', 'on']) {
      const page = await open({ set: { hints }, save: saveOf({ practice: 0, taught: 255 }), query: '&seed=11' });
      await page.locator('#play').tap(); await playing(page);
      await openMemory(page, 11, 0, 'free');
      await until(page, () => window.borrowedState().screen === 'puzzle' && !!window.borrowedState().puzzle?.practice, 'the practice pair');
      await sleep(2300);
      const st = await state(page);
      assert.equal(st.hands > 0, hints === 'on', `hands ${hints}: ${st.hands} hand(s) drawn on the practice pair`);
      assert.equal(!!st.puzzle.hand, hints === 'on');
      await page.context().close();
    }
    const plan = planOf(7), seed = caseSeed(7, 15), s = lastChapter(seed, { plan }, 100), sp = s.spots.find(q => q.lock === 'dark');
    for (const hints of ['off', 'on']) {
      const page = await open({ set: { hints }, save: saveOf({ book: bookOf(6) }) });
      await resume(page, structuredClone(s));
      await goTo(page, sp.x, sp.y, st => st.ready.glow || atMemory('dark')(st));
      if ((await state(page)).ready.glow) await tap(page, (await state(page)).buttons.glow);
      await goTo(page, sp.x, sp.y, atMemory('dark')); await waitPuzzle(page); await sleep(400);
      const st = await state(page);
      assert.ok(st.puzzle.stuck, 'the pair needs a clue');
      assert.equal(st.hands > 0, hints === 'on', `hands ${hints}: ${st.hands} hand(s) on Later`);
      await page.context().close();
    }
  });

  await step('a memory that holds one kind twice shows it once (classic seed 9, the dark memory), in the notebook too', async () => {
    const t = newRun(9), sp = t.spots.find(q => q.lock === 'dark');
    assert.ok(kindsOf(sp.dims).length < sp.dims.length, 'the deal holds a kind twice');
    const page = await open({ set: { notebook: 'on' }, query: '&seed=9' });
    await page.locator('#play').tap(); await playing(page);
    // What the page draws, not what the rules say: each orb, photograph and memory card names the kinds it drew.
    const drew = async what => (await state(page)).kindsDrawn.filter(q => q.what === what).map(q => q.dims.join(''));
    await goTo(page, sp.x, sp.y, st => st.ready.glow);
    const orbs = await drew('orb');
    assert.ok(orbs.includes('0') && !orbs.includes('00'), `the orb shows one icon (${orbs})`);
    await openMemory(page, 9, 0, 'dark'); const pz = await waitPuzzle(page);
    const photos = await drew('photo');
    assert.ok(photos.length >= 2 && photos.every(d => d === '0'), `each photograph shows one thing (${photos})`);
    assert.deepEqual((await state(page)).spots.find(q => q.lock === 'dark').dims, sp.dims, 'the deal itself is untouched');
    await tap(page, pz.later); await playing(page);
    await tap(page, (await state(page)).buttons.notes); await until(page, () => window.borrowedState().notes.open, 'the notebook opens', 3000);
    const kinds = await page.evaluate(() => document.querySelector('#notesMemories [data-lock="dark"] .kinds')?.dataset.kinds);
    assert.equal(kinds, kindsOf(sp.dims).join(''), `the notebook lists each kind once (${kinds})`);
    await page.locator('#notesBack').tap(); await playing(page);
    const at = t.start ?? { x: Math.floor(t.px), y: Math.floor(t.py) }; await goTo(page, at.x, at.y); await goTo(page, sp.x, sp.y, atMemory('dark')); // step away, then back
    await tap(page, (await waitPuzzle(page)).show); await until(page, () => window.borrowedState().memoryShowing, 'the memory card', 6000);
    await until(page, () => window.borrowedState().kindsDrawn.some(q => q.what === 'memory'), 'the card is drawn', 3000);
    assert.deepEqual(await drew('memory'), ['0'], 'the memory card shows one thing');
    await page.context().close();
  });

  await step('clean proof: the seal on the end card, the book and the album; Play names the next seal, then the finished book', async () => {
    let page = await open({ w: 320, h: 568 });
    await page.locator('#play').tap(); await playing(page); await life(page, true);
    assert.equal(await page.locator('#doneStars .wax').count(), 1, 'the end card carries the seal');
    assert.equal((await page.locator('#doneChose').innerText()).trim(), 'Clean proof');
    assert.deepEqual((await stored(page)).book.clean, { 1: 1 }, 'the book keeps it');
    assert.equal((await stored(page)).album.at(-1).clean, 1);
    await page.locator('#doneAlbum').tap();
    const caption = await page.locator('#albumCaption').innerText();
    assert.ok(/^Case 1 · ★★★ · \d+ years · Clean proof\n/.test(caption), `the album page says which life it was (${JSON.stringify(caption)})`);
    await page.locator('#albumBack').tap(); await page.locator('#doneMenu').tap();
    assert.equal(await page.locator('#book button.sealed').count(), 1, 'case 1 is sealed in the book row');
    // a Reveal on the way: solved, three stars possible, no seal
    await page.locator('#play').tap(); await playing(page); assert.equal((await state(page)).case, 2);
    await page.evaluate(() => { window.borrowedSim().puzzles.shown = 1; }); await life(page, true);
    assert.equal(await page.locator('#doneStars .wax').count(), 0, 'a Reveal leaves no seal');
    assert.equal((await page.locator('#doneChose').innerText()).trim(), 'Seal: no Reveal, no wrong tap');
    assert.deepEqual((await stored(page)).book.clean, { 1: 1 });
    await page.context().close();
    const oneLine = async (page, words) => {
      const b = await page.evaluate(() => { const e = document.querySelector('#play'), r = document.createRange(); r.selectNodeContents(e); return { text: e.textContent, lines: new Set([...r.getClientRects()].map(q => Math.round(q.top))).size, fits: e.getBoundingClientRect().right <= innerWidth }; });
      assert.equal(b.text, words); assert.ok(b.lines === 1 && b.fits, `"${words}" is one line at 320 px`);
    };
    // an old save with the whole book at three stars and no seals: the first seal is the next aim
    page = await open({ w: 320, h: 568, save: saveOf({ book: bookOf(12) }) }); await oneLine(page, 'Case 1 · for the seal');
    assert.equal(await page.locator('#book button.sealed').count(), 0, 'a save without seals shows none'); await page.context().close();
    page = await open({ w: 320, h: 568, save: saveOf({ book: bookOf(12, { clean: { 1: 1, 2: 1, 3: 1, 4: 1 } }) }) }); await oneLine(page, 'Case 5 · for the seal');
    assert.equal(await page.locator('#book button.sealed').count(), 4);
    assert.equal(await page.evaluate(() => { const b = document.querySelector('#book'); return b.scrollHeight <= b.clientHeight + 1; }), true, 'the book stays one row');
    await page.locator('#play').tap(); await playing(page); assert.equal((await state(page)).case, 5); await page.context().close();
    page = await open({ w: 320, h: 568, save: saveOf({ book: bookOf(12, { clean: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, 1])) }) }) }); await oneLine(page, 'Book finished · Case 12');
    await page.context().close();
  });

  await step('the Daily: no stars, today\'s sure route, a card without faces, a replay that says it does not count, a week on the button', async () => {
    assert.equal(referenceYears(newRun(dailySeed(2026, 12, 22), { lies: true })), 90, 'the sure route keeps 90 years on 2026-12-22');
    const seed = dailySeed(now.getFullYear(), now.getMonth() + 1, now.getDate()), sure = referenceYears(newRun(seed, { lies: true }));
    const page = await open({ save: saveOf({ daily: { [dayOf(5)]: 900, [dayOf(2)]: 1000, [dayOf(40)]: 800 } }) });
    const plain = await page.evaluate(() => { const d = document.querySelector('#daily'), a = document.querySelector('#optsButton'); return [d.getBoundingClientRect().height, a.getBoundingClientRect().height, [...d.querySelectorAll('.week i')].map(e => e.className.trim()).join('|')]; });
    assert.ok(plain[0] <= plain[1] + 0.5, `the Daily button is no taller than its neighbours (${plain[0]} against ${plain[1]})`);
    assert.equal(plain[2], '|hit|||hit||today', 'seven days, the two played ones marked, today ringed');
    await resume(page, lastChapter(seed, { lies: true }), 'daily');
    await nameAnswer(page); await until(page, () => window.borrowedState().screen === 'done', 'the end card');
    assert.equal(await visible(page, '#doneStars'), false, 'a Daily shows no stars');
    const st = await state(page), route = await page.locator('#doneRoute').innerText();
    assert.ok(route.includes(`${sure} years`) && route.includes(`you: ${st.years}`), `the sure route beside the player's years (${route})`);
    assert.equal((await page.locator('#again').innerText()).trim(), 'Replay · no score');
    assert.deepEqual((await stored(page)).album.at(-1).day, DAY);
    await page.locator('#shareCard').tap();
    assert.deepEqual((await state(page)).share, { faces: false, portraits: 0 }, 'the Daily card draws no portrait');
    assert.equal((await page.locator('#shareFaces').innerText()).trim(), 'Include the faces');
    const hidden = await page.locator('#shareImage').getAttribute('src');
    await page.locator('#shareFaces').tap();
    assert.equal((await state(page)).share.portraits, 3, 'the player can put the faces back');
    assert.notEqual(await page.locator('#shareImage').getAttribute('src'), hidden);
    await page.locator('#shareBack').tap(); await page.locator('#doneMenu').tap();
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#daily .week i')].map(e => e.className.trim()).join('|')), '|hit|||hit||hit today', 'today is marked once played');
    await page.locator('#menuAlbum').tap();
    assert.ok(/^Daily · .*\d{4} · [\d,]+ points\n/.test(await page.locator('#albumCaption').innerText()), 'the album page names the Daily');
    await page.context().close();
    const fresh = await open(); assert.equal(await fresh.locator('#daily .week').count(), 0, 'a player with no Daily sees the plain button'); await fresh.context().close();
  });

  await step('a Daily end card left open past midnight replays its own day without a score; the menu deals the new day', async () => {
    const seed = dailySeed(now.getFullYear(), now.getMonth() + 1, now.getDate()), page = await open();
    await resume(page, lastChapter(seed, { lies: true }), 'daily');
    await nameAnswer(page); await until(page, () => window.borrowedState().screen === 'done', 'the end card');
    const kept = (await stored(page)).daily; assert.deepEqual(Object.keys(kept), [DAY]);
    await page.evaluate(() => { window.dayShift = 864e5; });
    assert.equal((await page.locator('#again').innerText()).trim(), 'Replay · no score');
    await page.locator('#again').tap(); await playing(page);
    assert.equal((await state(page)).seed, seed, 'the replay is the same day');
    await life(page);
    assert.deepEqual((await stored(page)).daily, kept, 'and no day gains or changes a score');
    await page.locator('#doneMenu').tap(); await page.locator('#daily').tap(); await playing(page);
    assert.notEqual((await state(page)).seed, seed, 'the menu deals the new day');
    await page.context().close();
  });

  await step('a new end card opens at its top at 320x568, after the last one was scrolled down', async () => {
    const page = await open({ w: 320, h: 568, query: '&seed=11' });
    await page.locator('#play').tap(); await playing(page); await life(page);
    const down = await page.evaluate(() => { const d = document.querySelector('#done'), c = d.firstElementChild; d.scrollTop = c.scrollTop = 9999; return d.scrollTop + c.scrollTop; });
    assert.ok(down > 20, `the card is taller than the screen here (${down})`);
    await page.locator('#again').tap(); await playing(page); await life(page);
    assert.ok(await page.evaluate(() => document.querySelector('#doneTitle').getBoundingClientRect().top) >= 0, 'the title is on screen');
    await page.context().close();
  });

  await step('look for a lost self: an empty circle offers a life that holds it; it fills the gallery and sets no Best', async () => {
    const old = { outcome: 'remembered', chapters: [] };
    const page = await open({ save: saveOf({ gallery: { 1: 1, 4: 1 }, best: 400, runs: 5, album: [old] }) });
    await until(page, () => window.borrowedState().galleryCells?.length === 16, 'the gallery');
    const cell = (await state(page)).galleryCells.find(c => c.id === 7);
    await page.touchscreen.tap(cell.x, cell.y);
    await until(page, () => !document.querySelector('#seekRole').hidden, 'the offer');
    assert.equal((await page.locator('#galleryRole').innerText()).trim(), 'A lost self. Sets no Best.', 'the offer says it sets no Best and does not name the role');
    assert.equal(await visible(page, '#galleryKeepsake'), false);
    // left at once and begun again: another life, not the one already seen
    await page.locator('#seekRole').tap(); await playing(page);
    const left = (await state(page)).seed;
    await page.locator('#pause').tap(); await page.locator('#toMenu').tap();
    await until(page, () => window.borrowedState().galleryCells?.length === 16, 'the gallery again');
    const again = (await state(page)).galleryCells.find(c => c.id === 7);
    await page.touchscreen.tap(again.x, again.y); await until(page, () => !document.querySelector('#seekRole').hidden, 'the offer again');
    await page.locator('#seekRole').tap(); await playing(page);
    assert.notEqual((await state(page)).seed, left, 'a search left and begun again deals another life');
    const st = await state(page), missing = Array.from({ length: 16 }, (_, i) => i).filter(i => i !== 1 && i !== 4);
    assert.equal(st.mode, 'seek'); assert.equal(st.seed, seedWithRole(7, (0x5eed0000 + (5 + 1) * 97 + 7) >>> 0, 200, missing), 'the life is the one the rules pick');
    assert.ok(rolesOf(st.seed).includes(7), 'and it holds the lost self');
    assert.equal(st.par, null);
    await life(page);
    const kept = await stored(page);
    assert.equal(kept.best, 400, 'a search sets no Best'); assert.equal(kept.gallery[7], 1, 'the lost self is in the gallery');
    assert.equal(kept.album.at(-1).seek, 1); assert.deepEqual(kept.book, bookOf(0), 'and it touches no case');
    assert.ok((await page.locator('#dailyReplay').innerText()).includes('a search sets no Best'));
    assert.equal(await visible(page, '#doneStars'), false);
    assert.equal((await page.locator('#again').innerText()).trim(), 'Look for another');
    await page.locator('#doneAlbum').tap(); await page.locator('#albumPrev').tap();
    assert.equal(await page.locator('#albumCaption').innerText(), 'You remember your life! · 0 of 3 right', 'a page saved before this round reads as it did');
    await page.context().close();
    // small screens: a circle is small, so the width between circles belongs to it; the key line names the search
    for (const [w, h] of [[320, 568], [568, 320]]) {
      const page = await open({ w, h, save: saveOf({ gallery: { 1: 1, 4: 1 }, album: [old] }) });
      await until(page, () => window.borrowedState().galleryCells?.length === 16, 'the gallery');
      const cell = (await state(page)).galleryCells.find(c => c.id === 5);
      assert.ok(cell.w >= 30, `a circle takes taps ${Math.round(cell.w)} px wide at ${w}x${h}`);
      await page.locator('#gallery').scrollIntoViewIfNeeded(); await sleep(100);
      const seen = (await state(page)).galleryCells.find(c => c.id === 5);
      await page.touchscreen.tap(seen.x - cell.w / 2 + 2, seen.y); await sleep(100);
      assert.equal((await state(page)).galleryPick?.id, 5, 'a tap near the edge of its share picks that circle, not its neighbour');
      assert.ok(/look for a lost self/.test(await page.locator('#gallery').getAttribute('aria-description')), 'the key line names the search');
      await page.context().close();
    }
    const link = await open({ query: '&seed=11' });
    assert.ok(!/look for/.test(await link.locator('#gallery').getAttribute('aria-description')), 'a ?seed= link offers no search, and its key line none');
    await link.context().close();
  });
  assert.deepEqual(errors, [], 'page errors');
  assert.equal(failures.length, 0, `${failures.length} step(s) failed`);
}
// --notebook runs only the notebook tour (with the playtest fixes), on chromium unless webkit is named.
const args = process.argv.slice(2), only = args.find(arg => !arg.startsWith('--'));
const wordsOnly = args.includes('--words'), polishOnly = args.includes('--polish'), notesOnly = args.includes('--notebook') || polishOnly;
let failed = 0;
for (const [phone, [engine, device]] of Object.entries(PHONES)) {
  if (notesOnly || (only && only !== phone)) continue;
  const browser = await engine.launch();
  if (wordsOnly) {
    try { await languageTour(browser, device, phone); }
    catch (e) { failed++; console.error(`FAIL borrowed languages on ${phone}:`, e); }
    finally { await browser.close(); }
    continue;
  }
  const context = await browser.newContext({ ...device, locale: 'en-US' }), page = await context.newPage(), errors = [];
  context.labSent = [];
  await context.route('https://human.adamwhite.work/**', async route => {
    const req = route.request(), cors = { 'access-control-allow-origin': base, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'Content-Type' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    context.labSent.push(JSON.parse(gunzipSync(req.postDataBuffer()).toString()));
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: '{"ok":true}' });
  });
  await page.addInitScript(() => {
    const Real = window.AudioContext || window.webkitAudioContext; if (!Real) return;
    window.audioLog = { made: 0, suspend: 0, resume: 0 };
    window.AudioContext = window.webkitAudioContext = class extends Real {
      constructor(...a) { super(...a); window.audioLog.made++; }
      suspend() { window.audioLog.suspend++; return super.suspend(); }
      resume() { window.audioLog.resume++; return super.resume(); }
    };
  });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  try {
    await auditFeedback(page);
    await run(page, phone);
    await firstHint(page);
    if (phone === 'webkit') await puzzleTour(page, phone, 28);
    await reloadTour(page);
    await dailyTour(page, phone);
    assert.deepEqual(errors, [], 'page errors');
    console.log(`ok   borrowed on ${phone}`);
  } catch (e) {
    failed++;
    console.log(`FAIL borrowed on ${phone}: ${e.message}`);
    if (errors.length) console.log('     ' + errors.join('\n     '));
    await shot(page, phone, 'fail').catch(() => {});
  }
  await context.close();
  if (phone === 'chromium') {
    // The small phone, 360 x 640, then 390 x 844. The menu fits; the island, the bar and the six faces fit on screen.
    for (const [vw, vh] of [[360, 640], [390, 844]]) {
    const tag = vw === 360 ? 'small' : `${vw}x${vh}`;
    const small = await browser.newContext({ viewport: { width: vw, height: vh }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'en-US' });
    const p2 = await small.newPage(), errs = [];
    p2.on('pageerror', e => errs.push(String(e))); p2.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    try {
      await p2.goto(`${base}/borrowed/?seed=11`); await until(p2, () => window.borrowedState, 'state hook');
      assert.ok(await p2.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
      const play = await p2.locator('#play').boundingBox(); assert.ok(play.y + play.height <= vh, 'Play is on screen');
      await sleep(300); await shot(p2, tag, '1-menu');
      await p2.click('#play'); let st = await state(p2);
      assert.ok(Object.values(st.buttons).every(b => b.x > 0 && b.x < vw && b.y < vh), 'the bar is on screen');
      assert.ok(st.mapX >= 0 && st.mapX + 7 * st.tile <= vw, 'the island fits across');
      await sleep(500); await shot(p2, tag, '2-play');
      await finger(p2, '#pause', [['pointerdown', 0, 0]]);
      assert.ok((await state(p2)).paused, 'pause on the small phone');
      await sleep(300); await shot(p2, tag, '2a-paused');
      await p2.click('#resume');
      // the free memory and its portrait strip
      const freeSpot = st.spots.find(p => p.lock === 'free');
      await goTo(p2, freeSpot.tx, freeSpot.ty, atMemory('free'));
      await solve(p2, tag, 11, 0, 'free', { practice: true });
      await skipMemory(p2, tag, '2b-memory');
      const small = [0, 1, 2].map(k => chapterOf(11, k).answer);
      await pick(p2, small[0]);
      st = await state(p2);
      assert.ok(st.cards.every(c => c.y > 100 && c.y < vh - 50), 'every face on screen');
      assert.ok(st.sure.y < vh && st.back.y < vh, 'the lineup buttons on screen');
      await sleep(300); await shot(p2, tag, '3-lineup-child');
      await tap(p2, st.sure);
      await goOn(p2, tag, '4-chapter-card');
      await pick(p2, small[1]);
      await sleep(300); await shot(p2, tag, '5-lineup-grown');
      await tap(p2, (await state(p2)).sure);
      await goOn(p2, tag, '5b-chapter-3-card');
      await pick(p2, small[2]);
      await sleep(300); await shot(p2, tag, '6-lineup-old');
      await tap(p2, (await state(p2)).sure);
      await until(p2, () => window.borrowedState().screen === 'done', 'small end card');
      const box = await p2.locator('#done > div').boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= vh, `end card fits (${Math.round(box.y)} + ${Math.round(box.height)})`);
      await sleep(500); await shot(p2, tag, '7-end');
      // Faces that differ only by the held thing (key against flower): seed 2, the old chapter, faces 3 and 4.
      const two = [0, 1, 2].map(k => chapterOf(2, k));
      assert.equal(two[2].faces[3].filter((v, d) => v !== two[2].faces[4][d]).length, 1, 'seed 2 has a tool-only pair');
      await p2.goto(`${base}/borrowed/?seed=2`); await until(p2, () => window.borrowedState?.().screen === 'menu', 'menu');
      await p2.click('#play');
      for (let k = 0; k < 2; k++) { await nameFace(p2, two[k].answer); await goOn(p2, tag, null); }
      await pick(p2, 3);
      await sleep(300); await shot(p2, tag, '8-key-flower');
      // a wrong name: the end card with its year-points line still fits
      if (two[2].answer === 3) { await tap(p2, (await state(p2)).cards[4]); }
      await tap(p2, (await state(p2)).sure);
      await until(p2, () => window.borrowedState().screen === 'done', 'mistaken end card');
      assert.equal((await state(p2)).status, 'mistaken');
      const mbox = await p2.locator('#done > div').boundingBox();
      assert.ok(mbox.y >= 0 && mbox.y + mbox.height <= vh, `mistaken end card fits (${Math.round(mbox.y)} + ${Math.round(mbox.height)})`);
      await sleep(500); await shot(p2, tag, '9-end-mistaken');
      // A save from round 1 (one island a run) still loads.
      await p2.evaluate(() => localStorage.setItem('borrowed-save', JSON.stringify({ v: 1, sound: false, best: 530, runs: 4, gallery: { 5: 2, 9: 1 }, daily: {}, taught: 1 })));
      await p2.goto(`${base}/borrowed/`); await until(p2, () => window.borrowedState?.().screen === 'menu', 'menu after an old save');
      st = await state(p2);
      assert.equal(st.album, 0, 'an old save starts with an empty album');
      assert.equal(st.practice, 0, 'an old save starts with unplayed practice');
      assert.equal(st.taught, 1, 'the old island teaching bit survives');
      assert.ok(st.best === 530 && st.gallery === 2 && st.runs === 4 && st.sound === false, 'a round-1 save is read');
      assert.match(await p2.textContent('#bestLine'), /Found 2 of 16 · Best 530/);
      await p2.click('#play'); assert.equal((await state(p2)).screen, 'play', 'Play starts after an old save');
      await p2.goto(`${base}/borrowed/`); await until(p2, () => window.borrowedState, 'state hook');
      await p2.click('#daily');
      st = await state(p2); assert.ok(st.daily && st.screen === 'play', 'Daily starts a run');
      const d = sharedDate(), daily = (await import('./sim.js')).dailySeed(d.getFullYear(), d.getMonth() + 1, d.getDate());
      assert.equal(st.seed, daily, 'the daily seed comes from the date');
      await puzzleTour(p2, tag, 28);
      assert.deepEqual(errs, []);
      console.log(`ok   borrowed on chromium ${vw}x${vh}`);
    } catch (e) { failed++; console.log(`FAIL borrowed on chromium ${vw}x${vh}: ${e.message}`); await shot(p2, tag, 'fail').catch(() => {}); }
    await small.close();
    }
    // Desktop: 1280 x 800 with a mouse and keys. Arrow keys walk, 1 to 4 use abilities, Enter opens the lineup.
    const desk = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
    const p3 = await desk.newPage(), errs3 = [];
    p3.on('pageerror', e => errs3.push(String(e))); p3.on('console', m => { if (m.type() === 'error') errs3.push(m.text()); });
    try {
      await p3.goto(`${base}/borrowed/?seed=${SEED}`); await until(p3, () => window.borrowedState, 'state hook');
      await sleep(300); await shot(p3, 'desktop', '1-menu');
      await p3.click('#play');
      let st = await state(p3);
      const start = { ...st.player };
      for (const k of ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown']) {
        await p3.keyboard.press(k);
        await until(p3, () => !window.borrowedState().player.moving, 'a key step ends', 3000);
        if ((await state(p3)).player.tx !== start.tx || (await state(p3)).player.ty !== start.ty) break;
      }
      st = await state(p3);
      assert.ok(st.player.tx !== start.tx || st.player.ty !== start.ty || st.memoryShowing, 'arrow keys walk');
      // a mouse click walks too
      const free = st.spots.find(p => p.lock === 'free');
      await p3.mouse.click(free.x, free.y);
      await until(p3, () => window.borrowedState().screen === 'puzzle', 'mouse walk to the free memory opens its puzzle', 8000);
      const practice = await waitPuzzle(p3);
      const guide = p3.locator('#gameKeys');
      assert.ok(await guide.isVisible(), 'the keyboard guide appears without ?keys=1');
      assert.match(await guide.innerText(), /Enter.*1\/2/);
      assert.doesNotMatch(await guide.innerText(), /Later|Reveal/, 'practice offers no paid or deferred action');
      const painted = await canvasWords(p3);
      assert.ok(painted.some(w => w.text.includes('You had a cat')), 'the example explains which photo to reject');
      for (const [i, card] of practice.cards.entries()) {
        assert.ok(painted.some(w => w.text === String(i + 1) && Math.abs(w.x - card.x) < 95 && w.y > card.y),
          `photo ${i + 1} shows its key`);
      }
      const lifeBefore = (await state(p3)).life;
      await p3.keyboard.press('ArrowRight');
      await p3.keyboard.press('Enter');
      await assertWrongBadge(p3, practice.cards[1], 'Right then Enter picks the cat');
      assert.equal((await state(p3)).life, lifeBefore, 'a wrong practice key costs nothing');
      for (const [width, height] of [[844, 390], [568, 320]]) {
        await p3.setViewportSize({ width, height });
        await clockMoves(p3, 'rotating the open first practice');
      }
      await p3.keyboard.press('ArrowLeft');
      await p3.keyboard.press('Enter');
      await until(p3, () => window.borrowedState().puzzle?.practice === false, 'Left then Enter finishes practice');
      await until(p3, () => window.borrowedState().puzzle?.settled, 'the live photos settle');
      assert.match(await guide.innerText(), /Backspace Later.*S Reveal.*−5/);
      assert.ok((await canvasWords(p3)).some(w => w.text.includes('no remaining face')), 'live photos explain the deduction');
      await p3.keyboard.press('?');
      assert.equal((await state(p3)).life, lifeBefore, 'asking for keyboard help never pays for Reveal');
      await p3.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: 's', repeat: true })));
      assert.equal((await state(p3)).liesWon.shown, 0, 'holding the walk key cannot buy a Reveal');
      await p3.setViewportSize({ width: 1280, height: 800 });
      await p3.keyboard.press(String(correctTap(puzzleOf(SEED, 0, 'free')) + 1));
      await until(p3, () => window.borrowedState().memoryShowing, 'the key finds the lie', 4000);
      await p3.keyboard.press(' '); // skips the memory scene
      await until(p3, () => !window.borrowedState().memoryShowing, 'memory skipped by key', 3000);
      await sleep(300); await shot(p3, 'desktop', '2-play');
      await p3.keyboard.press('Enter');
      assert.equal((await state(p3)).screen, 'lineup', 'Enter opens the lineup');
      const possible = (await state(p3)).candidates;
      assert.ok(possible.length < 6 && possible.includes(answers[0]), 'the first clue excludes faces and keeps the answer');
      for (const face of possible) {
        await p3.keyboard.press('ArrowRight');
        assert.equal((await state(p3)).selected, face, 'the keyboard visits only compatible faces');
        if (face === answers[0]) break;
      }
      assert.equal((await state(p3)).selected, answers[0], 'arrows choose the matching face');
      await p3.keyboard.press('Enter');
      for (let k = 1; k < 3; k++) {
        await until(p3, () => window.borrowedState().screen === 'chapter', 'desktop chapter card', 6000);
        await sleep(700); await p3.keyboard.press('Enter');
        await until(p3, () => window.borrowedState().screen === 'play', 'Enter goes on', 3000);
        await p3.keyboard.press('Enter');
        for (let i = 0; i <= answers[k]; i++) await p3.keyboard.press('ArrowRight');
        await p3.keyboard.press('Enter');
      }
      await until(p3, () => window.borrowedState().screen === 'done', 'desktop end card');
      assert.equal((await state(p3)).status, 'remembered');
      const box = await p3.locator('#done > div').boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= 800, 'end card fits');
      await sleep(500); await shot(p3, 'desktop', '3-end');
      // Seed 7 starts one tile west and one tile south of the free memory.
      await p3.goto(`${base}/borrowed/?seed=${SEED}&keys=1&lang=tr`);
      await until(p3, () => window.borrowedState?.().screen === 'menu', 'Turkish keyboard menu');
      await p3.keyboard.press('Enter');
      await until(p3, () => window.borrowedState().screen === 'play', 'Enter starts the assisted run');
      // One key, one finished step: a key pressed while the walker is still moving can be dropped on a slow machine.
      for (let step = 0; step < 12; step++) {
        const now = await state(p3), goal = now.spots.find(p => p.lock === 'free');
        if (now.screen !== 'play' || !goal || (now.player.tx === goal.tx && now.player.ty === goal.ty)) break;
        const key = now.player.tx !== goal.tx ? (now.player.tx < goal.tx ? 'ArrowRight' : 'ArrowLeft') : (now.player.ty > goal.ty ? 'ArrowUp' : 'ArrowDown');
        await p3.keyboard.press(key);
        await sleep(150);
        await until(p3, () => window.borrowedState().screen !== 'play' || !window.borrowedState().player.moving, 'a key step ends', 3000);
      }
      const walked = await state(p3), freeSpot = walked.spots.find(p => p.lock === 'free');
      await until(p3, () => window.borrowedState().puzzle?.settled,
        `arrows reach the free memory again (screen ${walked.screen}, case ${walked.case}, player ${walked.player?.tx},${walked.player?.ty}, free ${freeSpot?.tx},${freeSpot?.ty}, taken ${freeSpot?.taken})`, 8000);
      await p3.keyboard.press('?');
      assert.match(await guide.innerText(), /Backspace Sonra bak.*S Göster/);
      const beforeReveal = await state(p3);
      assert.equal(beforeReveal.liesWon.shown, 0, 'the kit help key is free with ?keys=1');
      await p3.keyboard.press('s');
      const bought = await state(p3);
      assert.equal(bought.liesWon.shown, 1, 'S buys one Reveal');
      assert.equal(bought.life, beforeReveal.life - SHOW, 'the keyboard pays the same price as a tap');
      // ?lies=0: the old game, a memory is yours as you reach it
      await p3.goto(`${base}/borrowed/?seed=${SEED}&lies=0`); await until(p3, () => window.borrowedState?.().screen === 'menu', 'menu with lies=0');
      await p3.click('#play');
      st = await state(p3);
      assert.equal(st.lies, false, 'lies=0 turns the puzzles off');
      const f0 = st.spots.find(p => p.lock === 'free');
      assert.equal(f0.dims.length, 1, 'without lies the free memory holds one kind');
      await p3.mouse.click(f0.x, f0.y);
      await until(p3, () => window.borrowedState().memoryShowing, 'without lies the memory shows on arrival', 8000);
      assert.equal((await state(p3)).puzzle, null, 'no puzzle without lies');
      await sleep(300); await shot(p3, 'desktop', '4-lies-off');
      assert.deepEqual(errs3, []);
      console.log('ok   borrowed on chromium desktop 1280x800');
    } catch (e) { failed++; console.log(`FAIL borrowed on chromium desktop: ${e.message}`); if (errs3.length) console.log('     ' + errs3.join('\n     ')); await shot(p3, 'desktop', 'fail').catch(() => {}); }
    await desk.close();
  }
  try { await languageTour(browser, device, phone); }
  catch (e) { failed++; console.error(`FAIL borrowed languages on ${phone}:`, e); }
  await browser.close();
}
// Only the first finished Daily of a date sets the Daily score and can raise Best. A replay with remembered answers
// says it does not count, and leaves both alone.
async function dailyTour(page, phone) {
  await page.goto(base + '/borrowed/');
  await until(page, () => window.borrowedState?.().screen === 'menu', 'menu before the Daily');
  await page.evaluate(() => { const v = JSON.parse(localStorage.getItem('borrowed-save')); v.daily = {}; v.best = 0; localStorage.setItem('borrowed-save', JSON.stringify(v)); });
  await page.reload(); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu with no Daily');
  const d = sharedDate(), answers = [0, 1, 2].map(k => chapterOf(dailySeed(d.getFullYear(), d.getMonth() + 1, d.getDate()), k).answer);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('borrowed-save')));
  const life = async wrongFirst => {
    for (let k = 0; k < 3; k++) {
      if (k === 0 && wrongFirst) await nameFace(page, (answers[0] + 1) % 6, false);
      else await nameFace(page, answers[k]);
      if (k < 2) await goOn(page, phone, null);
    }
    await until(page, () => window.borrowedState().screen === 'done', 'Daily end card');
    return (await state(page)).score;
  };
  await page.locator('#daily').tap();
  const first = await life(true);
  let v = await saved();
  assert.equal(Object.values(v.daily)[0], first, 'the first Daily sets the Daily score');
  assert.equal(v.best, first, 'the first Daily can set Best');
  assert.ok(await page.locator('#dailyReplay').isHidden(), 'the first Daily is not called a replay');
  await page.click('#again');
  const second = await life(false);
  assert.ok(second > first, `the replay scores higher (${second} > ${first})`);
  v = await saved();
  assert.equal(Object.values(v.daily)[0], first, 'a Daily replay leaves the Daily score alone');
  assert.equal(v.best, first, 'a Daily replay leaves Best alone');
  assert.ok(await page.locator('#dailyReplay').isVisible(), 'the replay end card says it does not count');
  const box = await page.locator('#done > div').boundingBox(), vh = page.viewportSize().height;
  assert.ok(box.y >= 0 && box.y + box.height <= vh, `the replay end card fits (${Math.round(box.y)} + ${Math.round(box.height)})`);
  await shot(page, phone, '19-daily-replay');
  // A reload on the chapter card of the counting Daily keeps it counting.
  await page.evaluate(() => { const v = JSON.parse(localStorage.getItem('borrowed-save')); v.daily = {}; v.best = 0; localStorage.setItem('borrowed-save', JSON.stringify(v)); });
  await page.reload(); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu before the reloaded Daily');
  await page.locator('#daily').tap();
  await nameFace(page, (answers[0] + 1) % 6, false);
  await until(page, () => window.borrowedState().screen === 'chapter' && window.borrowedState().nextReady, 'chapter card before the reload');
  await page.reload();
  await until(page, () => window.borrowedState?.().screen === 'menu', 'menu after reloading the Daily');
  await page.locator('#continueRun').tap();
  await until(page, () => window.borrowedState().screen === 'chapter' && window.borrowedState().chapterMenu, 'the Daily resumes at its chapter card');
  await goOn(page, phone, null);
  await nameFace(page, answers[1]); await goOn(page, phone, null);
  await nameFace(page, answers[2]);
  await until(page, () => window.borrowedState().screen === 'done', 'reloaded Daily end card');
  const resumed = (await state(page)).score;
  v = await saved();
  assert.equal(Object.values(v.daily)[0], resumed, 'a reloaded first Daily still sets the Daily score');
  assert.equal(v.best, resumed, 'a reloaded first Daily still sets Best');
  assert.ok(await page.locator('#dailyReplay').isHidden(), 'a reloaded first Daily is not called a replay');
  // Leaving after the first answer is shown also uses up the Daily: a fresh start already knows that answer.
  await page.evaluate(() => { const v = JSON.parse(localStorage.getItem('borrowed-save')); v.daily = {}; v.best = 0; localStorage.setItem('borrowed-save', JSON.stringify(v)); });
  await page.reload(); await until(page, () => window.borrowedState?.().screen === 'menu', 'menu with no Daily again');
  await page.locator('#daily').tap();
  await nameFace(page, (answers[0] + 1) % 6, false);
  await until(page, () => window.borrowedState().screen === 'chapter' && window.borrowedState().nextReady, 'chapter card after a wrong name');
  // A real touch: the click that follows it must not reach the menu button that appears under the finger.
  const langBefore = await page.evaluate(() => document.documentElement.lang);
  await page.evaluate(() => { window.lateClicks = 0; window.addEventListener('click', () => { window.lateClicks++; }); });
  const leave = (await state(page)).chapterMenu;
  await page.touchscreen.tap(Math.round(leave.x), Math.round(leave.y));
  await until(page, () => window.borrowedState().screen === 'menu', 'menu after leaving the Daily');
  await sleep(400);
  assert.equal(await page.evaluate(() => window.lateClicks), 0, 'the click after the chapter card Menu touch reaches nothing on the menu');
  assert.equal(await page.evaluate(() => document.documentElement.lang), langBefore, 'leaving from the chapter card keeps the language');
  v = await saved();
  assert.equal(Object.values(v.daily)[0], 0, 'a Daily left after its first answer keeps its score so far');
  await page.locator('#daily').tap();
  await life(false);
  v = await saved();
  assert.equal(Object.values(v.daily)[0], 0, 'a fresh Daily after leaving does not count');
  assert.equal(v.best, 0, 'a fresh Daily after leaving leaves Best alone');
  assert.ok(await page.locator('#dailyReplay').isVisible(), 'a fresh Daily after leaving says it does not count');
}
async function reloadTour(page) {
  for (const button of ['#play', '#daily']) {
    await page.goto(base + '/borrowed/');
    // Case 1 is the child alone; with it solved, Play deals case 2 (child and grown-up), which has a chapter card.
    if (button === '#play') await page.evaluate(() => { const v = JSON.parse(localStorage.getItem('borrowed-save') || '{}'); v.book = { stars: { 1: 3 }, tries: {} }; localStorage.setItem('borrowed-save', JSON.stringify(v)); });
    await page.reload();
    await page.locator(button).tap();
    const first = await state(page);
    const spot = first.spots.find(p => p.lock === 'free');
    await tap(page, spot);
    await waitPuzzle(page);
    const before = await state(page);
    await page.reload();
    await until(page, () => window.borrowedState, 'reloaded game');
    assert.equal((await state(page)).screen, 'menu', 'the candle waits on reload');
    assert.ok(await page.locator('#continueRun').isVisible(), 'reload offers the interrupted life');
    await page.locator('#continueRun').tap();
    const after = await state(page);
    assert.equal(after.screen, 'puzzle', 'Continue keeps the open memory');
    assert.equal(after.daily, button === '#daily');
    assert.equal(after.seed, before.seed);
    assert.equal(after.life, before.life);
    assert.deepEqual(after.puzzle, before.puzzle);
    const puzzle = await finishPractice(page);
    await tap(page, puzzle.show);
    await skipMemory(page);
    const solved = await state(page);
    assert.equal(solved.found, 1, 'the restored puzzle updates its island');
    await page.locator('#pause').tap();
    await page.reload();
    await until(page, () => window.borrowedState, 'second reload');
    await page.locator('#continueRun').tap();
    assert.deepEqual((await state(page)).known, solved.known);
    assert.ok((await state(page)).spots.find(p => p.lock === 'free').taken);
    if (button === '#play') {
      const lineup = await pick(page, chapterOf(first.seed, 0).answer);
      await tap(page, lineup.sure);
      await until(page, () => window.borrowedState().screen === 'chapter', 'named the child');
      const named = await state(page);
      await page.reload();
      await page.locator('#continueRun').tap();
      const card = await state(page);
      assert.equal(card.screen, 'chapter', 'a named chapter resumes at its chapter card');
      assert.equal(card.gallery, named.gallery);
      assert.equal(card.right, named.right);
      await until(page, () => window.borrowedState().next, 'restored chapter controls');
      await tap(page, (await state(page)).next);
      assert.equal((await state(page)).chapter, 1, 'the resumed life advances to grown-up');
    }
    await page.locator('#pause').tap();
    await page.locator('#toMenu').tap();
    await page.reload();
    await until(page, () => window.borrowedState, 'reload after leaving');
    assert.ok(await page.locator('#continueRun').isHidden(), 'leaving discards the checkpoint');
  }
}
// The notebook and the playtest fixes, on a 360 x 740 phone.
if (!wordsOnly && !polishOnly) for (const phone of Object.keys(PHONES)) {
  if (only ? only !== phone : phone !== 'chromium') continue;
  const browser = await PHONES[phone][0].launch();
  try { await notebookTour(browser, phone); console.log(`ok   borrowed notebook on ${phone}`); }
  catch (e) { failed++; console.log(`FAIL borrowed notebook on ${phone}: ${e.message}`); }
  finally { await browser.close(); }
}
// The polish round of 2026-12-22, on small phones.
if (!wordsOnly && !(args.includes('--notebook'))) for (const phone of Object.keys(PHONES)) {
  if (only ? only !== phone : phone !== 'chromium') continue;
  const browser = await PHONES[phone][0].launch();
  try { await polishTour(browser, phone); console.log(`ok   borrowed polish on ${phone}`); }
  catch (e) { failed++; console.log(`FAIL borrowed polish on ${phone}: ${e.message}`); }
  finally { await browser.close(); }
}
// Keys only (kit/keys.js): Tab to the role gallery on the menu; an arrow and Enter show a found role, as a tap does.
if (!process.argv.includes('webkit') && !notesOnly) try {
  await keyPlay(chromium, `${base}/borrowed/`, async page => {
    await tabTo(page, '#gallery'); await keyShown(page, '#gallery'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('#galleryPick').hidden);
  }, { init: () => { if (!localStorage.getItem('borrowed-save')) localStorage.setItem('borrowed-save', JSON.stringify({ v: 1, gallery: { 0: 1, 5: 1 } })); } });
  console.log('ok   borrowed gallery by keys');
} catch (e) { failed++; console.log(`FAIL borrowed gallery by keys: ${e.message}`); }
// A life that runs out by itself: its card takes Enter, but not one held over from play.
if (!process.argv.includes('webkit') && !notesOnly) try {
  await keyPlay(chromium, `${base}/borrowed/`, async page => {
    await tabTo(page, '#play'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.borrowedState().screen === 'play'); await page.evaluate(() => { window.borrowedSim().life = 0.3; });
    await resultKeys(page, '#done', '#again');
  });
  console.log('ok   borrowed end card by keys');
} catch (e) { failed++; console.log(`FAIL borrowed end card by keys: ${e.message}`); }
server.close();
console.log(`screenshots in ${SHOTS}`);
process.exit(failed ? 1 : 0);
