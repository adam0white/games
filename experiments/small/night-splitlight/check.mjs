// PLAYWRIGHT=<directory containing playwright> node experiments/small/night-splitlight/check.mjs [webkit|chromium]
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { answerLab, withAgent, assertNotice, assertRun, assertOffSendsNothing, assertNoLeak, waitForRuns, runRecords } from '../../kit/check/lab-record.mjs';
import { keyPlay } from '../../kit/check/keys.mjs';
import { trace } from './bench.js';
import { rayMarks } from './cues.js';
import { LEVELS } from './levels.js';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const notesButton = resolve(root, '../workers/feedback/public/notes/button.js');
const mount = '/small/night-splitlight/';
// The daily checks use the real date, so today's save rules apply; PAST is the day before.
const DAY = new Date().toISOString().slice(0, 10);
const PAST = new Date(Date.parse(DAY) - 864e5).toISOString().slice(0, 10);
const shots = process.env.SHOTS || '/private/tmp/night-r5-review';
const saveKey = 'night-splitlight:plate';
const types = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
const allowedAsset = path => path === '/notes/button.js' || path === '/favicon.ico'
  || path.startsWith(mount) || path.startsWith('/kit/');

const playwrightDir = process.env.PLAYWRIGHT || join(homedir(), 'code/human-framework/node_modules');
const requirePlaywright = createRequire(join(resolve(playwrightDir), 'check.cjs'));
const { chromium, devices, webkit } = requirePlaywright('playwright');
const fromPlaywright = createRequire(requirePlaywright.resolve('playwright'));
const { PNG } = fromPlaywright('playwright-core/lib/utilsBundle');
const profiles = [
  { name: 'webkit', engine: webkit, device: 'iPhone 13' },
  { name: 'chromium', engine: chromium, device: 'Pixel 7' },
];
assert.ok(!process.argv[2] || profiles.some(({ name }) => name === process.argv[2]), 'unknown browser');
await mkdir(shots, { recursive: true });

const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (path === '/favicon.ico') {
      response.writeHead(204).end();
      return;
    }
    const file = path === '/notes/button.js'
      ? notesButton
      : resolve(root, `.${path}${path.endsWith('/') ? 'index.html' : ''}`);
    if (!allowedAsset(path) || (!file.startsWith(root + sep) && file !== notesButton)) throw new Error('unknown asset');
    const bytes = await readFile(file);
    response.writeHead(200, {
      'content-type': types[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    }).end(bytes);
  } catch {
    response.writeHead(404).end('not found');
  }
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
const origin = `http://127.0.0.1:${server.address().port}`;
const url = origin + mount;

const state = page => page.evaluate(() => window.splitlightState?.());
const stored = page => page.evaluate(key => localStorage.getItem(key), saveKey);
async function tapStep(page, name, selector) {
  try { await page.tap(selector); }
  catch (cause) { throw new Error(`${name} (${selector})`, { cause }); }
}
async function checkDial(page) {
  const tick = String(Math.round((await state(page)).position * 1000));
  assert.equal(await page.inputValue('#angle'), tick, 'the thumb follows the selected part');
  assert.equal(await page.innerText('#dial-value'), tick, 'the dial shows the exact tick');
  assert.match(await page.getAttribute('#angle', 'aria-valuetext'), new RegExp('^' + tick + ' '));
}
async function waitUntil(sample, done, message, timeout = 20000) {
  const deadline = performance.now() + timeout;
  let value;
  do {
    value = await sample();
    if (done(value)) return;
    await sleep(50);
  } while (performance.now() < deadline);
  assert.fail(`${message}: ${JSON.stringify(value)}`);
}
const waitForScreen = (page, screen, timeout) => waitUntil(
  () => state(page), value => value?.screen === screen, `waiting for ${screen}`, timeout,
);

async function wakeDisplay(page) {
  const viewport = page.viewportSize();
  await page.bringToFront();
  await page.setViewportSize({ ...viewport, width: viewport.width + 1 });
  await sleep(150);
  await page.setViewportSize(viewport);
}

async function readyToPaint(page, name) {
  const sample = () => page.evaluate(() => window.splitlightCheckFrames);
  const check = async () => {
    const frames = await sample();
    await waitUntil(sample, count => count >= frames + 2, 'waiting for two animation frames', 4000);
  };
  try {
    await check();
  } catch (error) {
    if (name !== 'webkit' || error.name !== 'AssertionError') throw error;
    await wakeDisplay(page);
    await check();
  }
}

function contrast({ width, data }, area) {
  let low = Infinity;
  let high = -Infinity;
  for (let y = Math.ceil(area.y); y < area.y + area.height - 1; y += 3) {
    for (let x = Math.ceil(area.x); x < area.x + area.width - 1; x += 3) {
      const pixel = (y * width + x) * 4;
      if (data[pixel + 3] === 0) continue;
      const luminance = data[pixel] + data[pixel + 1] + data[pixel + 2];
      low = Math.min(low, luminance);
      high = Math.max(high, luminance);
    }
  }
  return high - low;
}

async function screenshot(page, name, step) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await readyToPaint(page, name);
    const bytes = await page.screenshot({ scale: 'css', timeout: 30000 });
    const frame = PNG.sync.read(bytes);
    const viewport = { x: 0, y: 0, width: frame.width, height: frame.height };
    const area = await page.locator('#field').boundingBox();
    if (contrast(frame, viewport) > 100 && area && contrast(frame, area) > 100) {
      await writeFile(join(shots, `night-splitlight-${name}-${step}.png`), bytes);
      return;
    }
    if (name === 'webkit') await wakeDisplay(page);
  }
  assert.fail(`${name} ${step}: screenshot remained blank`);
}

async function controls(page, ids) {
  const viewport = page.viewportSize();
  for (const id of ids) {
    const control = page.locator(`#${id}`);
    assert.ok(await control.isVisible(), `${id} is visible`);
    const { x, y, width, height } = await control.boundingBox();
    assert.ok(width >= 44 && height >= 44, `${id} has a 44 × 44 CSS-pixel target`);
    assert.ok(x >= 0 && y >= 0 && x + width <= viewport.width + 0.5 && y + height <= viewport.height + 0.5,
      `${id} stays within the phone viewport`);
  }
}

async function turnByTouch(page, fraction) {
  const box = await page.locator('#angle').boundingBox();
  await page.touchscreen.tap(box.x + fraction * box.width, box.y + box.height / 2);
}

async function checkHandAfterRotation(page, name) {
  const hand = page.locator('.kit-hint.on');
  await waitUntil(() => hand.count(), count => count === 1, 'waiting for the first-use hand');
  const portrait = page.viewportSize();
  await page.setViewportSize({ width: portrait.height, height: portrait.width });
  await readyToPaint(page, name);
  await controls(page, ['pause', 'angle']);
  const plateLines = await page.locator('#plate').evaluate(plate => {
    const text = document.createRange();
    text.selectNodeContents(plate);
    return text.getClientRects().length;
  });
  assert.equal(plateLines, 1, 'the plate and total stay on one line in landscape');
  const dial = await page.locator('#angle').boundingBox();
  const track = await hand.locator('.track').boundingBox();
  assert.ok(track.x >= dial.x && track.x + track.width <= dial.x + dial.width,
    'the rotated hand stays in the dial column');
  assert.ok(track.y >= dial.y && track.y + track.height <= portrait.width,
    'the landscape hand is visible beside the dial');
  await page.tap('#field');
  await page.mouse.move(dial.x + dial.width / 2, dial.y + dial.height / 2);
  assert.equal((await state(page)).started, false, 'a stationary bench tap does not turn the prism');
  assert.equal(await hand.count(), 1, 'the first-use hand survives a stationary bench tap and dial hover');
  await screenshot(page, name, '06-landscape-hint');
  await page.setViewportSize(portrait);
}

async function checkBenchEndStops(context, page, name) {
  const box = await page.locator('#field').boundingBox();
  const point = fraction => ({ x: Math.round(box.x + fraction * box.width), y: Math.round(box.y + box.height * .56) });
  const session = name === 'chromium' ? await context.newCDPSession(page) : null;
  async function move(type, fraction) {
    const { x, y } = point(fraction);
    if (session) {
      await session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    } else if (type === 'touchStart') {
      await page.mouse.move(x, y);
      await page.mouse.down();
    } else if (type === 'touchMove') {
      await page.mouse.move(x, y);
    } else {
      await page.mouse.up();
    }
  }
  for (const [from, far, back, limit] of [[.12, .88, .83, 1], [.88, .12, .17, 0]]) {
    await move('touchStart', from);
    try {
      await move('touchMove', far);
      await waitUntil(() => state(page), value => value.position === limit, 'drag reaches the dial end stop', 2000);
      await move('touchMove', back);
      await waitUntil(() => state(page), value => value.position > 0 && value.position < 1,
        `a single reversal moves off end stop ${limit}`, 2000);
    } finally {
      await move('touchEnd', back);
    }
  }
  await session?.detach();
}

async function clearOpening(page) {
  const start = performance.now();
  const previousTouches = await page.evaluate(() => window.splitlightCheckTouches.length);
  await turnByTouch(page, .79);
  assert.equal((await state(page)).started, true, 'a single ordinary slider tap starts play');
  assert.equal(await page.locator('.kit-hint.on').count(), 0, 'turning the dial dismisses the first-use hand');
  try {
    await waitForScreen(page, 'result', 59000);
  } catch (error) {
    throw new Error(`first plate did not clear after one tap: ${JSON.stringify(await state(page))}`, { cause: error });
  }
  const wallSeconds = (performance.now() - start) / 1000;
  const first = await state(page);
  const touches = await page.evaluate(previous => window.splitlightCheckTouches.slice(previous), previousTouches);
  assert.deepEqual(touches, [['touch', true]], 'one trusted touch on the range is sufficient');
  assert.ok(first.started && first.won && first.targets.every(target => target.lit), 'the first plate is exposed');
  assert.ok(wallSeconds < 60 && first.elapsed < 60, 'first plate is exposed in under one minute');
  assert.equal(await page.locator('#captured').textContent(), '1 / 1', 'readout shows the captured receiver');
  return { position: first.position, simulatedSeconds: first.elapsed, wallSeconds };
}

// Plate 2 follows the chord rule (changed deliberately on 2026-11-24): both receivers must be fed at one setting, so
// one tap at the hidden answer clears it, and a tap that feeds only one colour does not.
async function clearSecond(page) {
  const start = performance.now();
  const slider = await page.locator('#angle').boundingBox();
  const thumb = 27;
  const at = fraction => (thumb / 2 + fraction * (slider.width - thumb)) / slider.width;
  await turnByTouch(page, at(.70)); // red passes into its receiver, violet reflects away from its own
  await sleep(900);
  const partial = await state(page);
  assert.ok(!partial.won && partial.charge === 0, 'one colour alone does not expose a chord plate');
  assert.deepEqual(partial.targets.map(target => target.fed), [true, false], 'one receiver has its colour');
  assert.equal(await page.locator('#captured').textContent(), '1 / 2', 'the count shows the one receiver that has light');
  const [answer] = await page.evaluate(() => window.splitlightAnswer());
  await turnByTouch(page, at(answer));
  await waitForScreen(page, 'result');
  const second = await state(page);
  assert.ok(second.won && second.targets.every(target => target.lit));
  assert.equal(await page.locator('#captured').textContent(), '2 / 2');
  assert.equal(Number(await stored(page)), 3, 'exposing both colors earns plate 3');
  return { position: second.position, turns: second.turns, par: second.par, simulatedSeconds: second.elapsed, wallSeconds: (performance.now() - start) / 1000 };
}

// The 2026-11-24 additions: the daily bench and its share line, part chips, the chord, Turkish, the way back to the
// small games, and no scrolling at 320 × 568 in any of those states.
async function noScroll(page, where) {
  const extra = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
  if (extra.some(n => n > 0)) await page.screenshot({ path: join(shots, `night-splitlight-scroll-${where.replaceAll(/\W+/g, '-')}.png`), fullPage: true });
  assert.deepEqual(extra.map(n => Math.max(0, n)), [0, 0], `nothing scrolls: ${where}`);
}
async function solveByAnswer(page) {
  const answer = await page.evaluate(() => window.splitlightAnswer());
  for (let i = 0; i < answer.length; i++) {
    if (answer.length > 1) await page.tap(`#parts .chip[data-control="${i}"]`);
    const box = await page.locator('#angle').boundingBox();
    const thumb = 27;
    await page.touchscreen.tap(box.x + thumb / 2 + answer[i] * (box.width - thumb), box.y + box.height / 2);
    await sleep(120);
  }
  await waitForScreen(page, 'result');
  return state(page);
}
async function solveByClick(page) {
  const answer = await page.evaluate(() => window.splitlightAnswer());
  for (let i = 0; i < answer.length; i++) { if (answer.length > 1) await page.click(`#parts .chip[data-control="${i}"]`);
    const box = await page.locator('#angle').boundingBox(); await page.mouse.click(box.x + 13.5 + answer[i] * (box.width - 27), box.y + box.height / 2); await sleep(120); }
  await waitForScreen(page, 'result');
}
async function extras({ name, engine, device }) {
  const browser = await engine.launch({ headless: true, timeout: 45000 });
  try {
    const context = await browser.newContext({ ...devices[device], viewport: { width: 320, height: 568 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const { errors, outside, lab } = await watchRequests(context, page);
    await context.addInitScript(() => {
      window.splitlightCheckTones = [];
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      const make = Context.prototype.createOscillator;
      Context.prototype.createOscillator = function () {
        const o = make.call(this), set = o.frequency.setValueAtTime.bind(o.frequency);
        o.frequency.setValueAtTime = (f, t) => { window.splitlightCheckTones.push(f); return set(f, t); };
        return o;
      };
      if (location.protocol === 'http:') localStorage.setItem('night-splitlight:hint', '1');
    });
    if (name === 'webkit') { await page.goto('about:blank'); await wakeDisplay(page); }
    await page.goto(withAgent(`${url}?from=small&daily&day=${DAY}`));
    await waitForScreen(page, 'play');
    const daily = await state(page);
    assert.equal(daily.mode, 'daily'); assert.equal(daily.day, DAY); assert.equal(daily.par, 2, 'the daily bench has par 2');
    await checkDial(page);
    await page.dispatchEvent('#angle', 'input');
    assert.deepEqual(await state(page), daily, 'repeating the displayed tick preserves the fractional start and costs no turn');
    assert.equal(await page.locator('#parts .chip').count(), 2, 'two parts, two chips');
    await controls(page, ['pause', 'angle', 'daily']);
    for (const chip of await page.locator('#parts .chip').all()) {
      const box = await chip.boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44, 'each part chip has a 44 × 44 target');
    }
    const canvasBefore = await page.locator('#field').boundingBox();
    await noScroll(page, 'daily bench');
    await screenshot(page, name, '07-daily');
    // Same day, same bench: a second load gives the same receivers.
    const again = await context.newPage();
    await again.goto(withAgent(`${url}?daily&day=${DAY}`));
    await waitForScreen(again, 'play');
    assert.deepEqual((await state(again)).targets.map(t => t.angle), daily.targets.map(t => t.angle), 'the daily bench is the same for everyone on a day');
    await again.close();
    // Unlock audio with a tap, then solve; the chord sounds every receiver's pitch.
    await page.evaluate(() => { window.splitlightCheckTones.length = 0; });
    const won = await solveByAnswer(page);
    assert.ok(won.won && won.turns === 2, 'the daily bench is solved in two turns: ' + won.turns);
    // One note per receiver's colour, three for a white one: two receivers of one colour sound one note (the bench is
    // today's, so some days it has a single note; the nightly failed on 2026-12-06 and 12-07 when it asked for two).
    await waitUntil(() => page.evaluate(() => window.splitlightChord), chord => chord?.length >= 1, 'waiting for the chord');
    const chord = await page.evaluate(() => window.splitlightChord);
    const PITCH = [261.63, 293.66, 329.63, 392, 440, 523.25], WHITE = [261.63, 392, 523.25];
    const wanted = [...new Set(won.targets.flatMap(t => (t.band < 0 ? WHITE : [PITCH[t.band]])))].sort((a, b) => a - b);
    assert.deepEqual(chord, wanted, 'the chord is every receiver\'s note, once each');
    const tones = await page.evaluate(() => window.splitlightCheckTones);
    for (const f of chord) assert.ok(tones.some(t => Math.abs(t - f) < .01), `the chord plays ${f} Hz`);
    assert.ok(await page.locator('#share').isVisible(), 'the daily result offers sharing');
    assert.ok(await page.locator('#result .kit-home').isVisible(), 'a visit from the small games gets the way back');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('night-splitlight:daily')));
    assert.equal(saved.day, DAY); assert.equal(saved.turns, 2);
    const home = await page.evaluate(() => JSON.parse(localStorage.getItem('hub:results') || '{}')['night-splitlight']);
    assert.ok(home?.wins >= 1, 'the small games home hears about the win');
    const line = await page.evaluate(() => window.splitlightShareLine());
    assert.match(line, new RegExp(`^Splitlight ${DAY}: 2 turns, par 2, [\\d.]+ s \\S+$`, 'u'), 'the share line: ' + line);
    const link = await page.evaluate(() => window.splitlightShareUrl());
    assert.ok(link.endsWith(`/small/night-splitlight/?daily&day=${DAY}&src=friend`), 'the shared link opens the same bench and says it came from a friend: ' + link);
    await noScroll(page, 'daily result with the way back');
    await screenshot(page, name, '08-daily-result');
    // A shared link to another day plays that day's bench but leaves today's saved result alone.
    const past = await context.newPage();
    await past.goto(withAgent(`${url}?daily&day=${PAST}`));
    await waitForScreen(past, 'play');
    assert.equal((await state(past)).day, PAST);
    assert.match(await past.locator('#plate').textContent(), /^Shared/, 'a past day is not called today');
    assert.ok((await solveByAnswer(past)).won, 'the shared past bench can be solved');
    const kept = await past.evaluate(() => JSON.parse(localStorage.getItem('night-splitlight:daily')));
    assert.equal(kept.day, DAY, 'a past bench does not replace today\'s result'); assert.equal(kept.turns, 2);
    await past.close();
    // Back to the plates; plate 8 has two parts. Turkish throughout, then back to English.
    await page.tap('#next');
    await waitForScreen(page, 'play');
    await page.evaluate(() => { localStorage.setItem('night-splitlight:plate', '8'); });
    await page.goto(withAgent(url)); // the tab remembers it came from the small games
    await waitForScreen(page, 'play');
    assert.equal((await state(page)).level, 8);
    assert.equal(await page.locator('#parts .chip').count(), 2);
    await page.tap('#pause');
    await page.tap('#lang');
    assert.match(await page.locator('#plate').textContent(), /^Levha 08 \/ 18$/, 'Turkish plate line');
    assert.equal(await page.locator('#paused .kit-home').count(), 1, 'the pause card keeps the way back');
    await noScroll(page, 'Turkish pause card');
    await page.tap('#resume');
    await waitForScreen(page, 'play');
    await noScroll(page, 'Turkish plate with two parts');
    const canvasAfter = await page.locator('#field').boundingBox();
    assert.ok(canvasAfter.height >= canvasBefore.height - 1, 'chips and labels do not shrink the bench');
    await screenshot(page, name, '09-turkish-parts');
    const tr = await solveByAnswer(page);
    assert.ok(tr.won);
    await noScroll(page, 'Turkish result');
    await tapStep(page, 'Open the Turkish plate picker', '#choose');
    assert.equal(await page.innerText('#picker-title'), 'Levha seç');
    assert.equal(await page.locator('#plates button:enabled').count(), 9, 'only unlocked plates are playable');
    await tapStep(page, 'Replay plate 7 from the strip', '#plates button:nth-child(7)');
    assert.equal((await state(page)).level, 7);
    assert.equal(Number(await stored(page)), 9, 'the picker preserves the highest unlock');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'angle');
    await checkDial(page);
    await page.evaluate(() => localStorage.setItem('kit:lang', 'en'));
    assert.deepEqual([errors, outside, lab], [[], [], []], 'no errors, external requests or stray lab requests');
    console.log(JSON.stringify({ browser: name, extras: 'ok', daily: { par: daily.par, turns: won.turns }, chord, line }));
  } finally {
    await browser.close();
  }
}

// The 2026-12-14 playtest fixes (beads lab-b38c, lab-ufm4, lab-f5ta, lab-oh4z): the count follows a move in the same
// task, the dial and the bench name the part that moves, a hint then a skip come with time on one plate and are always
// on the pause card, neither is in the daily, and the earlier plates are a setting.
async function playtest({ name, engine, device }) {
  const browser = await engine.launch({ headless: true, timeout: 45000 });
  try {
    const context = await browser.newContext({ ...devices[device] });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const { errors, outside } = await watchRequests(context, page);
    await context.addInitScript(() => {
      window.splitlightCheckFrames = 0;
      const count = () => { window.splitlightCheckFrames++; requestAnimationFrame(count); };
      requestAnimationFrame(count);
    });
    await context.addInitScript(() => { if (location.protocol === 'http:' && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('night-splitlight:plate', '7'); localStorage.setItem('night-splitlight:hint', '1'); } });
    if (name === 'webkit') { await page.goto('about:blank'); await wakeDisplay(page); }
    await page.goto(url);
    await readyToPaint(page, name);
    assert.equal((await state(page)).level, 7);
    // Names: plate 7 turns the mirror, and the dial, the bench and the read-aloud line all say so.
    assert.equal(await page.locator('#angle').getAttribute('aria-label'), 'Turn mirror', 'the dial is named for the part it moves');
    assert.match(await page.locator('#field').getAttribute('aria-label'), /Turn mirror/, 'the bench description names the mirror');
    assert.doesNotMatch(await page.locator('#field').getAttribute('aria-label'), /Turn the glass/);
    assert.equal(await page.locator('#say').textContent(), 'Folded beam. Turn mirror.');
    // The count is right in the task that moved the dial: no frame has run between the input and the read.
    const moveAndRead = value => page.evaluate(value => { const dial = document.getElementById('angle'); dial.value = value; dial.dispatchEvent(new Event('input', { bubbles: true })); return document.getElementById('captured').textContent; }, value);
    const [answer] = await page.evaluate(() => window.splitlightAnswer());
    assert.equal(await moveAndRead(1000), '0 / 2', 'no receiver has light at the end of the dial');
    assert.equal(await moveAndRead(Math.round(answer * 1000)), '2 / 2', 'the count follows the move at once');
    await waitForScreen(page, 'result');
    assert.equal(await page.locator('#captured').textContent(), '2 / 2');
    await page.tap('#again');
    await waitForScreen(page, 'play');
    // Help comes with time on the plate: nothing at first, the hint at 60 s, the skip at 120 s.
    const offered = () => page.evaluate(() => [...document.querySelectorAll('#aid .kit-aid')].map(b => !b.hidden && b.offsetParent !== null));
    assert.deepEqual(await offered(), [false, false], 'no help is offered at the start of a plate');
    await page.evaluate(() => window.splitlightAid.tick(60.5));
    assert.deepEqual(await offered(), [true, false], 'the hint is offered after a minute');
    await page.evaluate(() => window.splitlightAid.tick(60));
    assert.deepEqual(await offered(), [true, true], 'the skip is offered after two minutes');
    await noScroll(page, 'help offered');
    await page.tap('#aid [data-aid="hint"]');
    assert.ok((await state(page)).hinted, 'the hint is on');
    assert.ok(await page.locator('#aid [data-aid="hint"]').isDisabled(), 'the hint button says it is shown');
    await screenshot(page, name, '10-hint');
    // A restart keeps the help; the pause card always has both.
    await page.tap('#pause');
    await controls(page, ['resume', 'restart']);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#aid-menu .kit-aid')].map(b => !b.hidden)), [true, true], 'the pause card offers the hint and the skip');
    await screenshot(page, name, '11-pause-help');
    await page.tap('#restart');
    await waitForScreen(page, 'play');
    assert.ok((await state(page)).hinted, 'a restart keeps the hint');
    // Skip: the next plate opens and the save moves on. Plate 7 was cleared above, so it keeps its best and is not
    // marked; plate 8, never cleared, is marked skipped and has no best.
    const saves = () => page.evaluate(() => [localStorage.getItem('night-splitlight:skipped'), Object.keys(JSON.parse(localStorage.getItem('night-splitlight:best') || '{}')).join()]);
    await page.tap('#aid [data-aid="skip"]');
    await waitUntil(() => state(page), value => value.level === 8, 'waiting for plate 8 after the skip');
    assert.equal(Number(await stored(page)), 8, 'a skip unlocks the next plate');
    assert.deepEqual(await saves(), [null, '7'], 'skipping a cleared plate marks nothing');
    assert.deepEqual(await offered(), [false, false], 'a new plate starts with no help offered');
    assert.ok(!(await state(page)).hinted);
    await page.tap('#pause');
    await page.tap('#aid-menu [data-aid="skip"]');
    await waitUntil(() => state(page), value => value.level === 9 && value.screen === 'play', 'waiting for plate 9 after the skip from the pause card');
    assert.equal(Number(await stored(page)), 9);
    assert.deepEqual(await saves(), ['[8]', '7'], 'a skipped plate is marked and has no best');
    // Not in the daily, and no skip on the last plate.
    await page.tap('#daily');
    await waitUntil(() => state(page), value => value.mode === 'daily', 'waiting for the daily');
    await page.evaluate(() => window.splitlightAid.tick(500));
    assert.deepEqual(await offered(), [false, false], 'the daily offers no hint and no skip');
    await page.tap('#pause');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#aid-menu .kit-aid')].map(b => !b.hidden)), [false, false], 'nor does its pause card');
    await page.tap('#resume');
    await page.evaluate(() => { localStorage.setItem('night-splitlight:plate', '18'); });
    await page.reload();
    await readyToPaint(page, name);
    assert.equal((await state(page)).level, 18);
    await page.evaluate(() => window.splitlightAid.tick(500));
    assert.deepEqual(await offered(), [true, false], 'the last plate has a hint and no skip');
    // The earlier plates are a setting: plate 2 of each set puts its receivers in different places.
    await page.evaluate(() => { localStorage.setItem('night-splitlight:plate', '2'); });
    await page.reload();
    await readyToPaint(page, name);
    const wide = await state(page);
    assert.equal(wide.plates, 'wide', 'the wide plates are the default');
    await page.tap('#pause');
    await page.tap('#options [data-setting="plates"] [data-value="classic"]');
    await waitForScreen(page, 'play');
    const classic = await state(page);
    assert.equal(classic.plates, 'classic');
    assert.equal(classic.level, 2);
    assert.notDeepEqual(classic.targets.map(target => target.angle), wide.targets.map(target => target.angle), 'the earlier plate 2 is another bench');
    await page.reload();
    await readyToPaint(page, name);
    assert.equal((await state(page)).plates, 'classic', 'the choice is kept');
    await tapStep(page, 'Open dial options', '#pause');
    await tapStep(page, 'Select the large thumb', '#options [data-value="large"]');
    assert.equal(await page.getAttribute('html', 'data-dial'), 'large');
    await tapStep(page, 'Enable lamp tints', '#options [data-value="tinted"]');
    await tapStep(page, 'Select one-tick controls', '#options [data-value="fine"]');
    await tapStep(page, 'Return to the fine dial', '#resume');
    await controls(page, ['minus', 'plus', 'angle']);
    await tapStep(page, 'Nudge up one tick', '#plus');
    assert.equal(await page.inputValue('#angle'), '81');
    await tapStep(page, 'Nudge down one tick', '#minus');
    assert.equal(await page.inputValue('#angle'), '80');
    await checkDial(page);
    assert.deepEqual(errors, [], 'browser errors');
    assert.deepEqual(outside, [], 'external requests');
    console.log(JSON.stringify({ browser: name, playtest: 'count, names, hint, skip, daily, last plate, plates setting' }));
  } finally {
    await browser.close();
  }
}

async function watchRequests(context, page) {
  const errors = [];
  const outside = [];
  const lab = [];
  const assets = new Set();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  page.on('websocket', socket => lab.push(`WebSocket ${socket.url()}`));
  await context.route('**/*', async route => {
    const request = route.request();
    const address = new URL(request.url());
    if (address.origin !== origin) {
      outside.push(request.url());
      return route.abort();
    }
    const path = address.pathname;
    if (request.method() !== 'GET' || !allowedAsset(path)) {
      lab.push(`${request.method()} ${path}`);
      return route.abort();
    }
    assets.add(path);
    return route.continue();
  });
  // The lab endpoint is answered here (registered after the catch-all, so it wins): no check reaches the real one.
  const standIn = await answerLab(context, origin);
  standIn.watchFailures(page, request => errors.push(`${request.url()}: ${request.failure()?.errorText}`));
  await context.addInitScript(() => {
    if (location.protocol !== 'http:') return;
    localStorage.setItem('hf-lab-send-localhost', '1');
    // hf-lab-kit-queue is kit/lab.js's own retry queue for records (added to the kit after this check was written).
    const forbiddenWrite = /^(?!hf-lab-(?:send-localhost|player|kit-queue|session:night-splitlight)$)(hf-lab-|night-splitlight:lab)/;
    const setItem = Storage.prototype.setItem;
    window.splitlightCheckLabWrites = [];
    Storage.prototype.setItem = function (key, value) {
      if (forbiddenWrite.test(key)) window.splitlightCheckLabWrites.push(key);
      return setItem.call(this, key, value);
    };
    window.splitlightCheckFrames = 0;
    requestAnimationFrame(function countFrame() {
      window.splitlightCheckFrames++;
      requestAnimationFrame(countFrame);
    });
    window.splitlightCheckTouches = [];
    document.addEventListener('pointerdown', event => {
      if (event.target.id === 'angle') window.splitlightCheckTouches.push([event.pointerType, event.isTrusted]);
    }, { capture: true });
  });
  return { errors, outside, lab, assets, standIn };
}

// The page records play (kit/lab.js), so the lab client's player id and this page's session id are expected.
// Changed deliberately on 2026-11-24 from "no hf-lab- keys at all"; any other lab key or write still fails.
async function checkLabStorage(page) {
  assert.deepEqual(await page.evaluate(() => window.splitlightCheckLabWrites), [], 'no other lab storage writes attempted');
  assert.deepEqual(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]
    .filter(key => !/^hf-lab-(?:send-localhost|player|kit-queue|session:night-splitlight)$/.test(key) && /^(hf-lab-|night-splitlight:lab)/.test(key))),
  [], 'no other lab state stored');
}

// A played plate sends one run record under the page's name; with the switch off nothing is sent.
async function recording({ name, engine, device }) {
  const browser = await engine.launch({ headless: true, timeout: 45000 });
  try {
    const context = await browser.newContext(devices[device]);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.setDefaultNavigationTimeout(30000);
    const { errors, outside, lab, standIn } = await watchRequests(context, page);
    if (name === 'webkit') { await page.goto('about:blank'); await wakeDisplay(page); }
    await page.goto(withAgent(url));
    await waitForScreen(page, 'play');
    await readyToPaint(page, name);
    await assertNotice(page);
    assert.equal(await page.innerText('.lab-notice-turn'), 'Turn off', 'the footer offers its own recording switch');
    assert.equal(standIn.sent.length, 0, 'nothing is sent before the dial is turned');
    await clearOpening(page);
    await waitForRuns(standIn, 'night-splitlight', 1);
    const won = assertRun(standIn, 'night-splitlight', { outcomes: ['won'], summaryKeys: ['level', 'captured', 'targets', 'seconds'] });
    assert.equal(won.data.summary.level, 1);
    assert.ok(won.data.events.some(e => e.type === 'plate-exposed'), 'the exposed plate is an event');
    assertNoLeak(standIn, ['hf-lab']);
    await page.tap('#again');
    await waitForScreen(page, 'play');
    await page.tap('#pause');
    await waitForScreen(page, 'paused');
    await assertOffSendsNothing(page, standIn, 'night-splitlight', { play: async () => {
      await page.tap('#resume');
      await waitForScreen(page, 'play');
      await clearOpening(page);
    } });
    assert.deepEqual([errors, outside, lab], [[], [], []], 'no errors, external requests or stray lab requests');
  } finally {
    await browser.close();
  }
}

async function run({ name, engine, device }) {
  const browser = await engine.launch({ headless: true, timeout: 45000 });
  try {
    const context = await browser.newContext(devices[device]);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.setDefaultNavigationTimeout(30000);
    const { errors, outside, lab, assets } = await watchRequests(context, page);
    if (name === 'webkit') {
      await page.goto('about:blank');
      await wakeDisplay(page);
    }
    await page.goto(withAgent(url));
    await waitForScreen(page, 'play');
    await readyToPaint(page, name);
    await controls(page, ['pause', 'angle']);
    const fresh = await state(page);
    assert.equal(fresh.level, 1, 'a new device opens the first plate');
    await sleep(850);
    const idle = await state(page);
    assert.equal(idle.elapsed, 0, 'the untouched plate has no elapsed play time');
    assert.equal(idle.started, false, 'the untouched plate is not started');
    assert.equal(idle.won, false, 'the untouched plate is not solved');
    assert.ok(idle.targets.every(target => target.charge === 0 && !target.lit), 'the untouched receivers stay empty');
    await screenshot(page, name, '01-first-plate');
    await checkHandAfterRotation(page, name);

    const first = await clearOpening(page);
    assert.equal(Number(await stored(page)), 2, 'exposing plate 1 earns plate 2 in storage');
    const result = page.locator('#result');
    assert.ok(await result.isVisible(), 'the first result is visible');
    await controls(page, ['next', 'again']);
    await screenshot(page, name, '02-first-result');
    await page.tap('#next');
    await waitForScreen(page, 'play');
    const second = await state(page);
    assert.equal(second.level, 2, 'the earned next plate opens');
    assert.equal(second.targets.length, 2, 'plate 2 has two receivers');
    assert.ok(!second.started && !second.won && second.elapsed === 0, 'plate 2 starts untouched');

    await turnByTouch(page, .12);
    await waitUntil(() => state(page), value => value.elapsed >= .1, 'waiting for play to advance');
    await page.tap('#pause');
    await waitForScreen(page, 'paused');
    const paused = await state(page);
    assert.equal(await page.innerText('#first'), 'Start over from plate 1');
    await page.locator('#angle').evaluate(dial => { dial.value = '700'; dial.dispatchEvent(new Event('input')); });
    await checkDial(page);
    await sleep(600);
    assert.deepEqual(await state(page), paused, 'pause freezes the clock, dial and receivers');
    await controls(page, ['resume', 'restart', 'sound', 'first']);
    await page.tap('#sound');
    const sound = (await state(page)).sound;
    assert.equal(sound, !paused.sound, 'the sound toggle changes the preference');
    await page.tap('#resume');
    await waitForScreen(page, 'play');
    await waitUntil(() => state(page), value => value.elapsed > paused.elapsed, 'waiting for play to resume');
    const resumed = await state(page);
    assert.equal(resumed.sound, sound, 'resume keeps the sound preference');
    assert.equal(resumed.position, paused.position, 'resume keeps the prism position');
    await checkDial(page);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'angle', 'resume restores dial focus');
    await page.tap('#pause');
    await page.tap('#restart');
    await waitForScreen(page, 'play');
    const restarted = await state(page);
    assert.equal(restarted.sound, sound, 'restart keeps the sound preference');
    assert.deepEqual(restarted, { ...second, sound }, 'restart resets the same plate');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'angle', 'restart restores dial focus');
    await screenshot(page, name, '03-second-plate');
    await page.keyboard.press('ArrowRight');
    assert.ok((await state(page)).position > restarted.position, 'the dial responds to the next keyboard action');
    await checkBenchEndStops(context, page, name);
    await checkLabStorage(page);

    await page.reload();
    await waitForScreen(page, 'play');
    const reloaded = await state(page);
    assert.equal(reloaded.level, 2, 'reload opens the highest unlocked plate');
    assert.equal(reloaded.sound, sound, 'reload keeps the sound preference');
    await page.tap('#pause');
    await page.tap('#first');
    await waitForScreen(page, 'play');
    const replay = await state(page);
    assert.equal(replay.level, 1, 'pause offers a replay of the first plate');
    assert.ok(!replay.started && !replay.won, 'replay resets the first plate');
    assert.equal(replay.sound, sound, 'replay keeps the sound preference');
    assert.equal(Number(await stored(page)), 2, 'replay preserves the unlocked plate');
    const turns = await page.evaluate(() => {
      const now = performance.now;
      performance.now = () => 1000;
      try {
        const slider = document.getElementById('angle');
        const dial = value => { slider.value = value; slider.dispatchEvent(new Event('input')); };
        dial(Number(slider.value) + 1);
        document.getElementById('restart').click();
        const restarted = Number(slider.value);
        dial(slider.max);
        const first = splitlightState().turns;
        if (restarted !== Number(slider.max)) dial(Number(slider.max) - 1);
        return [first, splitlightState().turns];
      } finally { performance.now = now; }
    });
    assert.deepEqual(turns, [1, 1], 'a restart separates two close key gestures and groups moves in the new gesture');
    await checkLabStorage(page);

    await page.goto(`${url}?look=oxide&labRunSource=agent`);
    await waitForScreen(page, 'play');
    assert.equal((await state(page)).level, 2, 'the alternate look loads the same saved progress');
    assert.equal(await page.locator('html').getAttribute('data-look'), 'oxide', 'the alternate look is selected');
    await screenshot(page, name, '04-oxide-second-plate');
    const colors = await clearSecond(page);
    await page.tap('#next');
    await waitForScreen(page, 'play');
    assert.equal((await state(page)).level, 3, 'the earned third plate opens');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'angle', 'advancing restores dial focus');
    await page.tap('#pause');
    await page.tap('#first');
    await waitForScreen(page, 'play');
    await screenshot(page, name, '05-oxide-first-plate');
    const oxideFirst = await clearOpening(page);
    assert.equal(Number(await stored(page)), 3, 'clearing a replay preserves the highest unlocked plate');
    await checkLabStorage(page);
    assert.ok(assets.has('/notes/button.js'), 'the real feedback button script loaded');
    assert.deepEqual(errors, [], 'browser errors');
    assert.deepEqual(outside, [], 'external requests');
    assert.deepEqual(lab, [], 'lab requests and writes');
    console.log(JSON.stringify({
      browser: name, device, first, colors, oxideFirst,
      pauseElapsed: paused.elapsed, resumedElapsed: resumed.elapsed, savedPlate: Number(await stored(page)),
      sound, browserErrors: errors.length, externalRequests: outside.length, labRequests: lab.length, labWrites: 0,
    }));
  } finally {
    await browser.close();
  }
}

// Tester features (2026-12-22, lab-epab): the Turns setting, the daily run, the free bench and exact-colour receivers.
// `node check.mjs chromium tester` runs this section alone, `node check.mjs chromium review [part of a step's name]` only its last part (review 3). It has its own page, so an earlier section's failure does not
// hide it. An aborted request to the lab's /lab/api/linked (seen on the Mac; the kit asks, the check's catch-all refuses)
// is left out of its error lists.
const SECTION = process.argv[3] || '';
assert.ok(SECTION === '' || (['tester', 'review'].includes(SECTION) && process.argv[2] === 'chromium'), 'the sections run on chromium only: node check.mjs chromium tester|review');
await import('./logic.test.mjs'); // the turn counter, the daily run and the free layout loader, in Node
const known = list => list.filter(line => !line.includes('/lab/api/linked'));
const OLD_KEYS = ['plate', 'sound', 'hint', 'best', 'daily', 'parts', 'done', 'skipped', 'streak'].map(k => 'night-splitlight:' + k);
const oldSaves = page => page.evaluate(keys => JSON.stringify(keys.map(k => localStorage.getItem(k))), OLD_KEYS);
async function dragBench(page, steps, { release = true } = {}) {
  const box = await page.locator('#field').boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height * .9;
  await page.mouse.move(x, y); await page.mouse.down();
  const seen = [];
  for (const dx of steps) { await page.mouse.move(x + dx, y, { steps: 4 }); await sleep(40); seen.push(await state(page)); }
  if (release) { await page.mouse.up(); await sleep(40); }
  return seen;
}
async function tester({ engine }) {
  const browser = await engine.launch({ headless: true, timeout: 45000 });
  try {
    const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const { errors, outside, lab, standIn } = await watchRequests(context, page);
    await context.addInitScript(() => { if (location.protocol === 'http:' && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('night-splitlight:plate', '9'); localStorage.setItem('night-splitlight:hint', '1'); } });
    const openPlate = async n => { await page.goto(withAgent(`${url}?labPlate=${n}`)); await waitForScreen(page, 'play'); };
    const setting = async (id, value) => { await page.click('#pause'); await page.click(`#options [data-setting="${id}"] [data-value="${value}"]`); await page.click('#resume'); await waitForScreen(page, 'play'); };

    if (SECTION === 'review') {
      await review3(page, { openPlate, standIn });
      assert.deepEqual([known(errors), known(outside), lab], [[], [], []], 'no errors, external requests or stray lab requests');
      return;
    }
    // Review 2: hold the dial, turn it away, press a key that moves nothing (Shift), turn it back, let go. One drag.
    const shiftDrag = async () => {
      await openPlate(2);
      const from = Math.round((await state(page)).position * 1000);
      const dial = await page.locator('#angle').boundingBox();
      await page.mouse.move(dial.x + dial.width * .5, dial.y + dial.height / 2); await page.mouse.down();
      const to = tick => page.evaluate(tick => { const d = document.getElementById('angle'); d.value = tick; d.dispatchEvent(new Event('input', { bubbles: true })); }, tick);
      await to(400);
      await page.keyboard.down('Shift'); await page.keyboard.up('Shift');
      await to(from);
      await page.mouse.up(); await sleep(40);
      const turns = (await state(page)).turns;
      await openPlate(2);
      return turns;
    };
    // ---- Turns: On moving (the default) ----
    assert.equal(await shiftDrag(), 1, 'On moving: Shift during a drag of the dial does not split it into two turns');
    await openPlate(2);
    const start = (await state(page)).position;
    let seen = await dragBench(page, [60, 0]);
    assert.notEqual(seen[0].position, start, 'the beam follows the drag before the release');
    assert.equal(seen[0].turns, 1, 'by default a drag costs its turn as soon as it moves the part');
    assert.equal((await state(page)).turns, 1, 'and a drag back to where it began still costs it');
    // ---- Turns: On release ----
    await setting('turns', 'release');
    assert.equal(await shiftDrag(), 0, 'On release: a drag of the dial that ends where it began costs nothing, Shift or no Shift');
    seen = await dragBench(page, [60, 0]);
    assert.notEqual(seen[0].position, start, 'On release: the beam still follows the drag');
    assert.equal(seen[0].turns, 0, 'On release: no turn while the drag is held');
    let now = await state(page);
    assert.deepEqual([now.turns, now.position, now.started], [0, start, true], 'a drag that ends where it began costs nothing and puts the part back exactly');
    seen = await dragBench(page, [40]);
    assert.equal((await state(page)).turns, 1, 'a drag that ends elsewhere costs one turn on release');
    // A plate exposed while the drag is still held counts that drag (a best of 0 turns would read as no best).
    const [answer] = await page.evaluate(() => window.splitlightAnswer());
    const box = await page.locator('#field').boundingBox();
    const need = (answer - (await state(page)).position) * box.width * .7;
    await dragBench(page, [need], { release: false });
    await waitForScreen(page, 'result');
    assert.equal((await state(page)).turns, 2, 'the winning drag is counted though the button is still down');
    await page.mouse.up();
    assert.equal((await state(page)).turns, 2, 'and not again on release');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('night-splitlight:best'))[2]), 2, 'the best holds the counted turns');
    await waitForRuns(standIn, 'night-splitlight', 1);
    const runs = runRecords(standIn, 'night-splitlight');
    assert.ok(runs.some(r => JSON.stringify(r.data).includes('"turns":"release"')), 'the run says which Turns setting it was played with');
    // The keyboard is as before: each run of arrow presses is a turn at once.
    await openPlate(2);
    await page.focus('#angle'); await page.keyboard.press('ArrowRight');
    assert.equal((await state(page)).turns, 1, 'On release: a key press counts at once');
    // The daily is one bench with one score for everyone: it counts on moving whatever the setting, and does not offer it.
    await page.goto(withAgent(`${url}?daily`)); await waitForScreen(page, 'play');
    seen = await dragBench(page, [60]);
    assert.equal(seen[0].turns, 1, 'the daily counts a drag as soon as it moves');
    await page.click('#pause');
    assert.equal(await page.locator('#options [data-setting="turns"]').count(), 0, 'the daily does not offer Turn counts');
    await page.click('#resume'); await waitForScreen(page, 'play');
    await openPlate(2);
    // The daily's run says which rule it was played with (move), whatever the setting holds.
    await waitUntil(async () => standIn.sent.filter(r => r.game === 'night-splitlight' && r.kind === 'run').map(r => JSON.stringify(r.data)).filter(d => d.includes('"mode":"daily"')),
      list => list.length > 0, 'waiting for the daily run record');
    for (const d of standIn.sent.filter(r => r.game === 'night-splitlight' && r.kind === 'run').map(r => JSON.stringify(r.data)).filter(d => d.includes('"mode":"daily"'))) {
      assert.ok(d.includes('"turns":"move"') && !d.includes('"turns":"release"'), 'the daily run reports the rule it used');
    }
    // A key while a drag is held: the drag is counted where it stands, and the key is its own turn.
    await dragBench(page, [60], { release: false });
    await page.focus('#angle');
    await page.keyboard.press('ArrowRight');
    assert.equal((await state(page)).turns, 2, 'a key during a held drag is not absorbed into it');
    await page.mouse.up();
    assert.equal((await state(page)).turns, 2);
    // The pause card while a drag is held counts the drag; a key after Resume is another turn.
    await openPlate(2);
    await dragBench(page, [60], { release: false });
    await page.keyboard.press('p'); await waitForScreen(page, 'paused');
    assert.equal((await state(page)).turns, 1, 'pausing counts the waiting drag');
    await page.keyboard.press('p'); await waitForScreen(page, 'play');
    await page.focus('#angle'); await page.keyboard.press('ArrowRight');
    assert.equal((await state(page)).turns, 2);
    await page.mouse.up();
    assert.equal((await state(page)).turns, 2);
    // The rule is read when a drag starts: a choice saved by another tab holds here without a reload.
    await setting('turns', 'move');
    await openPlate(2);
    await page.evaluate(() => localStorage.setItem('night-splitlight:set:turns', 'release'));
    await dragBench(page, [60, 0]);
    assert.equal((await state(page)).turns, 0, 'a setting saved elsewhere is the rule of the next drag');
    await page.evaluate(() => localStorage.setItem('night-splitlight:set:turns', 'move'));
    await dragBench(page, [60, 0]);
    assert.equal((await state(page)).turns, 1);
    console.log('ok   splitlight tester: turns on release');

    // ---- the daily run (new key night-splitlight:streak; the daily's own record keeps its format) ----
    const DAY3 = new Date(Date.parse(DAY) - 3 * 864e5).toISOString().slice(0, 10);
    const runKey = 'night-splitlight:streak';
    const seedDaily = async (saves, day = DAY) => {
      await page.evaluate(([saves, keys]) => { for (const k of keys) localStorage.removeItem(k); for (const [k, v] of Object.entries(saves)) localStorage.setItem(k, v); },
        [saves, [runKey, 'night-splitlight:daily']]);
      await page.goto(withAgent(`${url}?daily&day=${day}`)); await waitForScreen(page, 'play');
    };
    const run = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), runKey);
    const dailyKeys = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('night-splitlight:daily'))).join());
    await seedDaily({ [runKey]: JSON.stringify({ last: PAST, run: 3, best: 3 }) });
    assert.equal(await page.innerText('#optics'), 'Daily run: 3 days', 'the daily bench shows the run as it stands');
    await solveByClick(page);
    assert.deepEqual(await run(), { last: DAY, run: 4, best: 4 }, 'a run that reached yesterday grows by one');
    assert.equal(await page.textContent('#teaser'), 'Daily run: 4 days', 'the daily result shows the run');
    assert.equal(await dailyKeys(), 'day,turns,par,seconds,first', 'the daily record keeps its format');
    await page.click('#daily'); await waitForScreen(page, 'play'); await page.click('#daily'); await waitForScreen(page, 'play');
    await solveByClick(page);
    assert.deepEqual(await run(), { last: DAY, run: 4, best: 4 }, 'a second exposure on the same day adds nothing');
    await seedDaily({ [runKey]: JSON.stringify({ last: DAY3, run: 5, best: 5 }) });
    assert.equal(await page.innerText('#optics'), '', 'a run that ended days ago is not shown, and no loss is announced');
    await solveByClick(page);
    assert.deepEqual(await run(), { last: DAY, run: 1, best: 5 }, 'the next bench starts a new run and keeps the longest');
    assert.equal(await page.textContent('#teaser'), 'Daily run: 1 day · the next bench makes it 2');
    assert.doesNotMatch(await page.innerText('#result'), /lost|broke|ended|reset/i, 'no loss wording on the result');
    // The daily's own record is never read as a credit (it cannot say when its bench was finished): a first run is one day.
    await seedDaily({ 'night-splitlight:daily': JSON.stringify({ day: PAST, turns: 3, par: 2, seconds: 9.5 }) });
    assert.equal(await run(), null, 'reading the run writes nothing');
    assert.equal(await page.innerText('#optics'), 'One bench a day, the same for everyone.', 'the daily record alone shows no run: with no run record the bench says what the daily is');
    await solveByClick(page);
    assert.deepEqual(await run(), { last: DAY, run: 1, best: 1 }, 'the first credit starts a run of one');
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [runKey, JSON.stringify({ last: DAY, run: 2, best: 2 })]);
    const before = [await run(), await page.evaluate(() => localStorage.getItem('night-splitlight:daily'))];
    await page.goto(withAgent(`${url}?daily&day=${PAST}`)); await waitForScreen(page, 'play');
    assert.equal(await page.innerText('#optics'), '', 'a shared past bench shows no run');
    await solveByClick(page);
    assert.deepEqual([await run(), await page.evaluate(() => localStorage.getItem('night-splitlight:daily'))], before, 'a shared past bench changes neither the run nor today\'s result');
    assert.equal(await page.textContent('#teaser'), '');
    await page.goto(withAgent(`${url}?lang=tr&daily`)); await waitForScreen(page, 'play');
    assert.equal(await page.innerText('#optics'), 'Günlük seri: 2 gün');
    await page.evaluate(() => localStorage.setItem('kit:lang', 'en'));
    // A run that cannot be written: the card shows the run as it was and says the progress is this session's.
    // The daily's record is written first, as it always was, so it holds today's result even then.
    await seedDaily({ [runKey]: JSON.stringify({ last: PAST, run: 3, best: 3 }), 'night-splitlight:daily': JSON.stringify({ day: PAST, turns: 3, par: 2, seconds: 9.5 }) });
    await page.evaluate(k => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (key === k) throw new Error('quota'); return set.call(this, key, value); }; }, runKey);
    await solveByClick(page);
    assert.deepEqual(await run(), { last: PAST, run: 3, best: 3 });
    assert.equal(await page.textContent('#teaser'), 'Daily run: 3 days', 'a lost write shows the run as it was');
    assert.match(await page.innerText('#result-line'), /Progress lasts for this session\./, 'and the card says so');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('night-splitlight:daily')).day), DAY, 'the daily result itself was saved');
    await page.goto(withAgent(`${url}?daily`)); await waitForScreen(page, 'play'); // a fresh page: storage takes writes again
    await solveByClick(page);
    assert.deepEqual(await run(), { last: DAY, run: 4, best: 4 }, 'the credit is given once, when the write holds');
    // A date that is no date in either record: the page opens, shows no run and starts one.
    await seedDaily({ [runKey]: JSON.stringify({ last: '2026-10-30', run: 2, best: 2 }), 'night-splitlight:daily': JSON.stringify({ day: '2026-11-40', turns: 3, par: 2, seconds: 9.5 }) });
    assert.equal(await page.innerText('#optics'), '');
    await solveByClick(page);
    assert.deepEqual(await run(), { last: DAY, run: 1, best: 2 });
    // A bench of yesterday's opened as today's (a tab kept past midnight) is covered in Node: streak.js credit().
    await page.evaluate(() => localStorage.setItem('kit:lang', 'en'));
    console.log('ok   splitlight tester: daily run');

    // ---- the free bench: its own parts and key, no clock, no run, nothing of the campaign or the daily touched ----
    await page.goto(withAgent(`${url}?labPlate=3`)); await waitForScreen(page, 'play');
    const savesBefore = await oldSaves(page);
    // A layout saved by another tab after this page opened is the one the free bench opens with.
    await page.evaluate(() => localStorage.setItem('night-splitlight:free', JSON.stringify({ v: 1, items: [{ k: 'lamp', x: 44, y: 196, a: 0, band: -1 }, { k: 'prism', x: 180, y: 196, a: 20 }, { k: 'receiver', a: 35, band: 0 }, { k: 'receiver', a: 46, band: 5 }, { k: 'mirror', x: 250, y: 150, a: 45 }] })));
    await page.click('#pause'); await page.click('#free'); await waitForScreen(page, 'play');
    assert.equal((await state(page)).free.items.length, 5, 'the free bench reads its saved layout when it is entered');
    await page.click('#free-tools [data-tool="next"]'); await page.click('#free-tools [data-tool="next"]'); await page.click('#free-tools [data-tool="next"]');
    assert.equal((await state(page)).free.items[(await state(page)).free.selected].k, 'mirror');
    await page.click('#free-tools [data-tool="remove"]');
    await page.click('#daily'); await waitForScreen(page, 'play');
    await page.click('#pause');
    assert.equal(await page.innerText('#free'), 'Free bench', 'the pause card has the free bench');
    assert.equal(await page.locator('#options [data-setting="receivers"]').count(), 0, 'the Receivers option is not offered on a plate');
    await page.click('#free'); await waitForScreen(page, 'play');
    let bench = await state(page);
    assert.equal(bench.mode, 'free');
    assert.deepEqual(bench.free.items.map(it => it.k), ['lamp', 'prism', 'receiver', 'receiver'], 'the free bench starts with a lamp, a prism and two receivers');
    assert.equal(await page.innerText('#plate-name'), 'Try anything');
    assert.equal(await page.innerText('#captured'), '0 / 2');
    assert.equal(await page.innerText('#turns .long'), 'No par', 'no par and no turns on the free bench');
    for (const b of await page.locator('#free-tools button').all()) { const box = await b.boundingBox(); assert.ok(box.width >= 44 && box.height >= 44, 'each tool is a 44 × 44 target'); }
    const turnTo = tick => page.evaluate(tick => { const dial = document.getElementById('angle'); dial.value = tick; dial.dispatchEvent(new Event('input', { bubbles: true })); return document.getElementById('captured').textContent; }, tick);
    assert.equal(await turnTo(126), '2 / 2', 'turning the prism splits the light onto both receivers');
    await sleep(1300);
    bench = await state(page);
    assert.deepEqual([bench.screen, bench.won, bench.started, bench.charge, bench.turns], ['play', false, false, 0, 0], 'lit receivers expose nothing: no clock, no charge, no result');
    // Exact colour: a receiver with other colours in its window goes dark; Any light brings it back.
    await page.click('#pause');
    assert.equal(await page.locator('#options [data-setting="plates"], #options [data-setting="turns"]').count(), 0, 'campaign options are not offered on the free bench');
    await page.click('#options [data-setting="receivers"] [data-value="exact"]'); await page.click('#resume'); await waitForScreen(page, 'play');
    assert.equal(await page.innerText('#captured'), '0 / 2', 'Exact colour: red and violet each share their window with a neighbour');
    assert.match(await page.innerText('#optics'), /^Exact colour/);
    // A red lamp sends red alone: the red receiver lights under the exact rule too.
    await page.click('#free-tools [data-tool="next"]'); await page.click('#free-tools [data-tool="next"]'); await page.click('#free-tools [data-tool="next"]');
    assert.equal((await state(page)).free.selected, 0, 'Next part goes round to the lamp');
    await page.click('#free-tools [data-tool="colour"]');
    assert.equal(await page.getAttribute('#free-tools [data-tool="colour"]', 'aria-label'), 'Change colour: Red');
    assert.equal(await page.innerText('#captured'), '1 / 2', 'Exact colour: red alone lights the red receiver');
    await page.click('#pause'); await page.click('#options [data-setting="receivers"] [data-value="any"]'); await page.click('#resume'); await waitForScreen(page, 'play');
    for (let i = 0; i < 6; i++) await page.click('#free-tools [data-tool="colour"]');
    assert.equal(await page.innerText('#captured'), '2 / 2', 'Any light, white lamp: both lit again');
    // A lamp turned to face away from everything: its beam ends on the rail, nothing breaks.
    assert.equal(await turnTo(500), '0 / 2');
    assert.equal(await page.innerText('#dial-label'), 'TURN LAMP');
    await turnTo(0);
    // Add up to the limit of a kind, carry a part by mouse and by the arrow keys, remove one.
    await page.click('#free-tools [data-tool="lamp"]'); await page.click('#free-tools [data-tool="lamp"]');
    assert.ok(await page.isDisabled('#free-tools [data-tool="lamp"]'), 'three lamps is the limit');
    await page.click('#free-tools [data-tool="mirror"]');
    bench = await state(page);
    const mirror = bench.free.items[bench.free.selected];
    assert.equal(mirror.k, 'mirror', 'a new part is the chosen one');
    const field = await page.locator('#field').boundingBox(), unit = field.width / 360;
    await page.mouse.move(field.x + mirror.x * unit, field.y + mirror.y * unit); await page.mouse.down();
    await page.mouse.move(field.x + (mirror.x - 40) * unit, field.y + (mirror.y + 30) * unit, { steps: 5 }); await page.mouse.up();
    bench = await state(page);
    let moved = bench.free.items[bench.free.selected];
    assert.ok(Math.abs(moved.x - (mirror.x - 40)) < 2 && Math.abs(moved.y - (mirror.y + 30)) < 2, 'a drag carries the part under the pointer');
    await page.mouse.move(field.x + moved.x * unit, field.y + moved.y * unit); await page.mouse.down();
    await page.mouse.move(field.x + 355 * unit, field.y + 20 * unit, { steps: 5 }); await page.mouse.up();
    bench = await state(page); moved = bench.free.items[bench.free.selected];
    assert.ok(Math.hypot(moved.x - 180, moved.y - 196) <= 120.01, 'a part cannot leave the rail');
    // A carry that is interrupted is saved where it stands and ends: the pointer's later moves carry nothing.
    bench = await state(page); moved = bench.free.items[bench.free.selected];
    await page.mouse.move(field.x + moved.x * unit, field.y + moved.y * unit); await page.mouse.down();
    await page.mouse.move(field.x + (moved.x - 30) * unit, field.y + (moved.y + 20) * unit, { steps: 4 });
    await page.evaluate(() => document.getElementById('field').dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, isPrimary: true, bubbles: true })));
    bench = await state(page);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('night-splitlight:free')).items), bench.free.items, 'an interrupted carry is saved as it is on screen');
    await page.mouse.move(field.x + 180 * unit, field.y + 196 * unit, { steps: 3 }); await page.mouse.up();
    assert.deepEqual((await state(page)).free.items, bench.free.items, 'and the pointer carries nothing afterwards');
    moved = bench.free.items[bench.free.selected];
    await page.focus('#field'); await page.keyboard.press('ArrowLeft');
    assert.ok(Math.abs((await state(page)).free.items[bench.free.selected].x - (moved.x - 4)) < 1e-6 || Math.hypot(moved.x - 4 - 180, moved.y - 196) > 120, 'the arrow keys carry the chosen part');
    const count = bench.free.items.length;
    await page.click('#free-tools [data-tool="remove"]');
    assert.equal((await state(page)).free.items.length, count - 1, 'Remove takes the chosen part away');
    await noScroll(page, 'free bench');
    await screenshot(page, 'chromium', '12-free-bench');
    // The layout is kept in its own key and comes back; Reset puts the first layout back.
    const layout = (await state(page)).free.items;
    await page.goto(withAgent(`${url}?free`)); await waitForScreen(page, 'play');
    assert.deepEqual((await state(page)).free.items, layout, 'the free bench is kept between visits');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('night-splitlight:free')).items.length), layout.length);
    await page.click('#pause'); await page.click('#restart'); await waitForScreen(page, 'play');
    assert.deepEqual((await state(page)).free.items.map(it => it.k), ['lamp', 'prism', 'receiver', 'receiver'], 'Reset bench puts the first layout back');
    // Review 2: a carry ends before another part is chosen by keyboard. Carry the prism from 180 to 210, press Next part
    // with the keyboard, move on to 215: the prism is saved at 210 and the receiver now chosen has not moved.
    {
      const at = x => [field.x + x * unit, field.y + 196 * unit];
      await page.mouse.move(...at(180)); await page.mouse.down();
      await page.mouse.move(...at(210), { steps: 4 });
      await page.focus('#free-tools [data-tool="next"]'); await page.keyboard.press('Enter');
      await page.mouse.move(...at(215), { steps: 3 }); await page.mouse.move(...at(260), { steps: 3 });
      const held = await state(page);
      await page.mouse.up();
      const after = await state(page);
      assert.equal(after.free.selected, 2, 'Next part chose the receiver');
      assert.deepEqual([held.free.items[2].a, after.free.items[2].a], [35, 35], 'the press that carried the prism does not move the part chosen next');
      assert.ok(Math.abs(after.free.items[1].x - 210) < 1.5, 'the prism stays where the carry ended: ' + after.free.items[1].x);
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('night-splitlight:free')).items), after.free.items, 'and that is what is saved');
    }
    // With every part removed there is nothing to turn: the dial is off, also after the pause card.
    for (let i = 0; i < 4; i++) await page.click('#free-tools [data-tool="remove"]');
    assert.equal((await state(page)).free.items.length, 0);
    assert.ok(await page.isDisabled('#angle'), 'no enabled dial with no part');
    await page.click('#pause'); await page.click('#resume'); await waitForScreen(page, 'play');
    assert.ok(await page.isDisabled('#angle'), 'Resume does not switch the empty dial on');
    // A broken or hostile saved layout is read safely.
    await page.evaluate(() => localStorage.setItem('night-splitlight:free', JSON.stringify({ v: 1, items: [{ k: 'lamp', x: 9999, y: -50, a: 1e9, band: 77 }, { k: 'bomb' }, null, { k: 'prism', x: 1e308, y: 196, a: 0 }, ...Array.from({ length: 9 }, () => ({ k: 'prism', x: 180, y: 196, a: 10 }))] })));
    await page.goto(withAgent(`${url}?free&lang=tr`)); await waitForScreen(page, 'play');
    bench = await state(page);
    assert.deepEqual(bench.free.items.map(it => it.k), ['lamp', 'prism', 'prism', 'prism'], 'unknown parts are dropped and each kind keeps its limit');
    assert.ok(Math.hypot(bench.free.items[0].x - 180, bench.free.items[0].y - 196) <= 138.01 && bench.free.items[0].band === -1, 'a part saved outside the rail is brought inside');
    assert.equal(await page.innerText('#plate-name'), 'Dilediğini dene');
    await page.setViewportSize({ width: 320, height: 568 });
    await noScroll(page, 'Turkish free bench');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.evaluate(() => localStorage.setItem('kit:lang', 'en'));
    // Back to the plates: the campaign, the daily and every other old key are byte for byte as they were, and no run was sent.
    await page.click('#daily'); await waitForScreen(page, 'play');
    assert.equal((await state(page)).mode, 'plates', 'the header button leads back to the plates');
    assert.equal(await oldSaves(page), savesBefore, 'the free bench leaves every earlier key byte-identical');
    await sleep(600);
    // Runs of the sections above can still arrive now (a run that ended on a page change is sent late), so the test is
    // that no run names the free bench, not that the count stood still.
    assert.ok(!standIn.sent.some(r => r.game === 'night-splitlight' && r.kind === 'run' && /"(mode|level)":"free"/.test(JSON.stringify(r.data))), 'the free bench sends no run');
    console.log('ok   splitlight tester: free bench and exact-colour receivers');

    await polish(page, { openPlate });
    await review3(page, { openPlate, standIn });
    assert.deepEqual([known(errors), known(outside), lab], [[], [], []], 'no errors, external requests or stray lab requests');
  } finally {
    await browser.close();
  }
}

// The polish round (2026-12-22). Runs at the end of the tester section, on its page.
// The page does not scroll, and neither the pause card nor anything on the result, the free tools or the header is cut.
async function fitsOn(page, where) {
  await noScroll(page, where);
  const out = await page.evaluate(() => {
    const card = document.querySelector('#paused.on .card');
    if (card && card.scrollHeight > card.clientHeight + 1) return `the pause card scrolls (${card.scrollHeight} in ${card.clientHeight})`;
    for (const e of document.querySelectorAll('#paused.on .card > *, #result.on button, #result.on p, #result.on a, #free-tools:not([hidden]) button, .readout button')) {
      const b = e.getBoundingClientRect();
      if (innerWidth < 330 && e.matches('#free-tools button')) continue; // that row scrolls sideways on the narrowest phones
      if (b.width && (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1)) return `${e.id || e.dataset.tool || e.className} is off the screen`;
      if (b.width && e.matches('button, a') && e.scrollWidth > e.clientWidth + 1) return `${e.id || e.className}: its words are wider than it`;
    }
    for (const e of document.querySelectorAll('#paused.on .pair > button')) if (e.offsetWidth && e.scrollWidth > e.clientWidth + 1) return `${e.id || e.dataset.aid}: its words are wider than it`;
    return '';
  });
  assert.equal(out, '', where);
}
async function polish(page, { openPlate: toPlate }) {
  // These steps change page often. A page left while the kit is still fetching a late module (kit/mark.js) aborts that
  // request, and the section's error list would name it, so each change of page first waits for the network to rest.
  const rest = () => page.waitForLoadState('networkidle').catch(() => {});
  const fresh = async query => { await rest(); await page.goto(withAgent(`${url}${query}`)); await waitForScreen(page, 'play'); };
  const openPlate = async n => { await rest(); await toPlate(n); };
  const size = (width, height) => page.setViewportSize({ width, height });
  const english = () => page.evaluate(() => localStorage.setItem('kit:lang', 'en'));
  // ---- a tool pressed while a part is carried ends the carry first: Remove takes the carried prism, and the press
  // that carried it does not go on to carry the part that took its place in the list ----
  {
    await fresh('?free');
    await page.click('#pause'); await page.click('#restart'); await waitForScreen(page, 'play');
    const field = await page.locator('#field').boundingBox(), unit = field.width / 360;
    const at = x => [field.x + x * unit, field.y + 196 * unit];
    await page.mouse.move(...at(180)); await page.mouse.down();
    await page.mouse.move(...at(210), { steps: 4 });
    await page.focus('#free-tools [data-tool="remove"]'); await page.keyboard.press('Enter');
    await page.mouse.move(...at(230), { steps: 3 }); await page.mouse.move(...at(120), { steps: 3 });
    const held = (await state(page)).free.items;
    await page.mouse.up();
    const after = (await state(page)).free.items;
    assert.deepEqual(after.map(it => it.k), ['lamp', 'receiver', 'receiver'], 'Remove took the carried prism');
    assert.deepEqual([held.map(it => it.a), after.map(it => it.a)], [[0, 35, 46], [0, 35, 46]], 'the press that carried the prism carries nothing after Remove');
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('night-splitlight:free')).items), after, 'and that is what is saved');
    await page.click('#pause'); await page.click('#restart'); await waitForScreen(page, 'play');
    console.log('ok   splitlight polish: a tool ends a carry');
  }
  // ---- every screen on one screen: the pause card at 360 × 640 and 320 × 568, the result and the free bench with the
  // phone on its side, all seven free tools at 360 × 640 ----
  const fits = where => fitsOn(page, where);
  for (const lang of ['en', 'tr']) {
    for (const [w, h] of [[360, 640], [320, 568], [844, 390]]) {
      await size(w, h);
      await fresh(`?lang=${lang}&labPlate=8`);
      await page.click('#pause'); await waitForScreen(page, 'paused');
      await fits(`pause card, ${lang} ${w} × ${h}`);
      await page.click('#resume'); await waitForScreen(page, 'play');
      await solveByClick(page);
      await fits(`result, ${lang} ${w} × ${h}`);
      if (h === 568) continue; // there the free tools are one row that scrolls sideways
      await fresh(`?lang=${lang}&free`);
      await fits(`free bench, ${lang} ${w} × ${h}`);
    }
  }
  // Smaller phones on their side: the page does not scroll, and each free tool is at least 38 px wide.
  for (const [w, h] of [[667, 375], [568, 320]]) {
    await size(w, h);
    await fresh('?free');
    await noScroll(page, `free bench ${w} × ${h}`);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('#free-tools button')].every(b => b.getBoundingClientRect().width >= 37.5)), `free tools keep their width at ${w} × ${h}`);
    await fresh('?labPlate=8');
    await noScroll(page, `plate with two parts ${w} × ${h}`);
    if (h >= 350) assert.ok((await page.locator('#angle').boundingBox()).width >= 180, `the dial keeps the column's width beside two part chips at ${w} × ${h}`);
    // The dial is short here, so the plate is solved by setting the dial's value, not by a click along it.
    const answer = await page.evaluate(() => window.splitlightAnswer());
    for (let i = 0; i < answer.length; i++) {
      await page.click(`#parts .chip[data-control="${i}"]`);
      await page.evaluate(tick => { const d = document.getElementById('angle'); d.value = tick; d.dispatchEvent(new Event('input', { bubbles: true })); }, Math.round(answer[i] * 1000));
    }
    await waitForScreen(page, 'result');
    await fits(`result ${w} × ${h}`); // 568 × 320 since round two; its longest results are in the round two steps
  }
  await size(360, 740); await english();
  console.log('ok   splitlight polish: pause card, result and free bench fit short and sideways phones');
  // ---- one short line at the moment it matters, each once (new key night-splitlight:told) ----
  {
    const forget = () => page.evaluate(() => { for (const k of ['told', 'streak', 'daily', 'best', 'skipped']) localStorage.removeItem('night-splitlight:' + k); localStorage.setItem('night-splitlight:set:turns', 'move'); });
    const line = () => page.innerText('#optics');
    await forget();
    await openPlate(1);
    assert.equal(await line(), '', 'the first plate opens with nothing to read over the bench');
    await page.evaluate(() => { const d = document.getElementById('angle'); for (const tick of [100, 90]) { d.value = tick; d.dispatchEvent(new Event('input', { bubbles: true })); } });
    await dragBench(page, [9]); await dragBench(page, [9]);
    assert.ok((await state(page)).turns > 1 && !(await state(page)).won, 'the first plate is over par and not exposed');
    assert.equal(await line(), '', 'over par on the first plate still shows nothing: no line has said what a turn is yet');
    await openPlate(2);
    assert.equal(await line(), 'Each drag is one turn. Par is the fewest.', 'the second plate says what a turn is');
    assert.equal(await page.textContent('#say'), 'Chromatic pair. Turn prism.', 'the plate is read aloud as before');
    await dragBench(page, [40]);
    assert.ok(await page.evaluate(() => document.getElementById('turns').classList.contains('tick')), 'a counted turn lights the count');
    assert.equal(await line(), 'Each drag is one turn. Par is the fewest.', 'at par the line stays as it was');
    await dragBench(page, [20]);
    assert.equal(await line(), 'Over par. To look before a turn counts: Pause, Turn counts.', 'the first turn over par says where the other rule is');
    await openPlate(2);
    assert.equal(await line(), '', 'each line is shown once');
    await dragBench(page, [40]); await dragBench(page, [20]);
    assert.equal(await line(), '');
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('night-splitlight:told'))), { turn: 1, over: 1 });
    // The free bench is pointed to once, on the result of the third plate or a later one; never to a player who has been there.
    await openPlate(2); await solveByClick(page);
    assert.equal(await page.textContent('#teaser'), 'Next: Return path', 'not before the third plate');
    await openPlate(3); await solveByClick(page);
    assert.equal(await page.textContent('#teaser'), 'New under Pause: the free bench');
    assert.equal(await page.locator('#result a.kit-tomorrow').count(), 0, 'a plate\'s result has no next-daily line');
    await openPlate(3); await solveByClick(page);
    assert.equal(await page.textContent('#teaser'), 'Next: Violet edge', 'once');
    await forget(); await fresh('?free'); await openPlate(3); await solveByClick(page);
    assert.equal(await page.textContent('#teaser'), 'Next: Violet edge', 'a player who has opened the free bench is not told where it is');
    // The daily: what it is before any run, what the next bench does to a run of one, and when the next bench comes.
    await forget(); await fresh('?daily');
    assert.equal(await line(), 'One bench a day, the same for everyone.');
    await solveByClick(page);
    assert.equal(await page.textContent('#teaser'), 'Daily run: 1 day · the next bench makes it 2');
    assert.match(await page.textContent('#say'), /^Today’s bench\./, 'the plate is still read aloud');
    assert.match(await page.innerText('#result a.kit-tomorrow'), /^New daily (in about \d+ h|within the hour) · /, 'the daily result says when the next bench comes');
    await fits('daily result with the next-daily line');
    await size(844, 390); await fits('daily result on its side'); await size(360, 640); await fits('daily result at 360 × 640'); await size(360, 740);
    await fresh('?daily');
    assert.equal(await line(), 'Daily run: 1 day', 'with a run the bench shows the run');
    await fresh('?lang=tr&daily'); await solveByClick(page);
    assert.equal(await page.textContent('#teaser'), 'Günlük seri: 1 gün · sıradaki tezgâh 2 yapar');
    await size(360, 640); await fits('Turkish daily result at 360 × 640'); await size(844, 390); await fits('Turkish daily result on its side'); await size(360, 740);
    await english();
    console.log('ok   splitlight polish: one line each for turns, over par, the free bench and the daily run');
  }
  // ---- a record to beat, and a closing moment ----
  {
    await page.evaluate(() => { localStorage.removeItem('night-splitlight:best'); localStorage.removeItem('night-splitlight:skipped'); });
    await openPlate(2);
    await dragBench(page, [30]); await dragBench(page, [20]);
    const answer = (await page.evaluate(() => window.splitlightAnswer()))[0], box = await page.locator('#field').boundingBox();
    await dragBench(page, [(answer - (await state(page)).position) * box.width * .7], { release: false });
    await waitUntil(() => state(page), now => now.won, 'waiting for the plate');
    assert.ok((await state(page)).sweeps >= 2, 'the spectrum runs round the rail from each receiver when the plate is exposed');
    await page.mouse.up(); await waitForScreen(page, 'result');
    assert.equal(await page.innerText('#result-line'), `3 turns · par 1 · ${(await state(page)).elapsed.toFixed(1)} s.`, 'a first exposure names no best');
    await openPlate(2); await solveByClick(page);
    assert.match(await page.innerText('#result-line'), /^1 turn · par 1 · [\d.]+ s · at par · new best\.$/, 'a better count says so');
    await openPlate(2); await dragBench(page, [30]); await solveByClick(page);
    assert.match(await page.innerText('#result-line'), /^2 turns · par 1 · [\d.]+ s\. Best: 1 turn\.$/, 'a worse one names the count to beat');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('night-splitlight:best'))[2]), 1, 'and the best stays');
    // The last plate with every plate exposed: the row's next goal is named. With reduced motion nothing runs round the rail.
    await page.evaluate(() => { localStorage.setItem('night-splitlight:plate', '18'); localStorage.setItem('night-splitlight:best', JSON.stringify(Object.fromEntries(Array.from({ length: 17 }, (_, i) => [i + 1, i < 5 ? 1 : 9])))); });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openPlate(18); await solveByClick(page);
    assert.equal(await page.textContent('#result-title'), 'Spectrum complete');
    assert.match(await page.textContent('#teaser'), /^At par: [4-6] of 18$/, 'the finished spectrum says how many plates are at par');
    assert.equal((await state(page)).sweeps, 0, 'reduced motion: no sweep');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => { localStorage.setItem('night-splitlight:plate', '9'); localStorage.removeItem('night-splitlight:best'); localStorage.removeItem('night-splitlight:done'); });
    console.log('ok   splitlight polish: bests on the result, the sweep, the finished spectrum');
  }
  // ---- the wildcard: Long exposure, a setting of the free bench only. The film takes a trace each time the light moves,
  // Reset bench clears it, Off stops it; no earlier key changes ----
  {
    await openPlate(2);
    const before = await oldSaves(page);
    await page.click('#pause');
    assert.equal(await page.locator('#options [data-setting="trails"]').count(), 0, 'Long exposure is not offered on a plate');
    await page.click('#free'); await waitForScreen(page, 'play');
    const turnTo = tick => page.evaluate(tick => { const dial = document.getElementById('angle'); dial.value = tick; dial.dispatchEvent(new Event('input', { bubbles: true })); }, tick);
    await turnTo(300); await sleep(60);
    assert.equal((await state(page)).free.film, 0, 'off by default: the film takes nothing');
    await size(360, 640);
    await page.click('#pause'); await waitForScreen(page, 'paused');
    await fits('free bench pause card at 360 × 640');
    await page.click('#options [data-setting="trails"] [data-value="on"]'); await page.click('#resume'); await waitForScreen(page, 'play');
    await size(360, 740);
    assert.equal(await page.innerText('#optics'), 'Long exposure: the light leaves its trace.');
    for (let tick = 304; tick <= 460; tick += 4) { await turnTo(tick); await sleep(25); }
    assert.ok((await state(page)).free.film >= 10, 'the film takes a trace each time the light moves');
    await sleep(80);
    const lit = await page.evaluate(() => { const c = document.getElementById('field'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 150) n++; return n; });
    await screenshot(page, 'chromium', '13-long-exposure');
    await page.click('#pause'); await page.click('#restart'); await waitForScreen(page, 'play');
    await sleep(120);
    assert.ok((await state(page)).free.film <= 1, 'Reset bench clears the film');
    await page.click('#pause'); await page.click('#options [data-setting="trails"] [data-value="off"]'); await page.click('#resume'); await waitForScreen(page, 'play');
    for (let tick = 304; tick <= 460; tick += 4) { await turnTo(tick); await sleep(25); }
    await sleep(80);
    const plain = await page.evaluate(() => { const c = document.getElementById('field'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 150) n++; return n; });
    assert.equal((await state(page)).free.film, 0, 'Off: the film takes nothing');
    console.log(`     long exposure: ${lit} lit pixels after the sweep, ${plain} without`);
    assert.ok(lit > plain * 1.15, `with Long exposure on, the same sweep of the dial leaves more light on the bench (${lit} lit pixels, ${plain} without)`);
    await page.click('#pause'); await page.click('#restart'); await waitForScreen(page, 'play');
    await page.click('#daily'); await waitForScreen(page, 'play');
    assert.equal(await oldSaves(page), before, 'Long exposure leaves every earlier key byte-identical');
    console.log('ok   splitlight polish: long exposure on the free bench');
  }
  // ---- keys from anywhere: arrows with nothing focused, Shift for ten ticks, 1 and 2 choose the part ----
  {
    await openPlate(8);
    await page.evaluate(() => document.activeElement?.blur());
    const tick = async () => Math.round((await state(page)).position * 1000);
    const from = await tick();
    await page.keyboard.press('ArrowRight');
    assert.deepEqual([await tick(), await page.evaluate(() => document.activeElement.id), (await state(page)).turns], [from + 1, 'angle', 1], 'an arrow with nothing focused turns the part and focuses the dial');
    await page.keyboard.press('Shift+ArrowRight');
    assert.deepEqual([await tick(), (await state(page)).turns], [from + 11, 1], 'Shift makes it ten ticks, in the same run of keys');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await tick(), from + 10, 'the dial\'s own arrow still moves one tick, once');
    await page.keyboard.press('2');
    assert.equal((await state(page)).selected, 1, '2 chooses the second part');
    await page.keyboard.press('Shift+ArrowLeft');
    assert.deepEqual([(await state(page)).selected, (await state(page)).turns], [1, 2], 'and its keys are another turn');
    await page.keyboard.press('1');
    assert.equal((await state(page)).selected, 0);
    await page.focus('#pause'); await page.keyboard.press('ArrowRight');
    assert.equal(await tick(), from + 10, 'an arrow on a button turns nothing');
    console.log('ok   splitlight polish: keys from anywhere');
  }
  // ---- the focus the page moves itself shows no ring after a click, and a ring after a key ----
  {
    // A page nobody has touched: the plate is solved without a pointer, so the result's Next is focused as a key would
    // focus it, ring and all. The click on Next is the first pointer the page sees.
    await openPlate(2);
    const [answer] = await page.evaluate(() => window.splitlightAnswer());
    await page.evaluate(tick => { const d = document.getElementById('angle'); d.value = tick; d.dispatchEvent(new Event('input', { bubbles: true })); }, Math.round(answer * 1000));
    await waitForScreen(page, 'result');
    const ring = () => page.evaluate(() => [document.activeElement.id, getComputedStyle(document.activeElement).outlineStyle]);
    assert.deepEqual(await ring(), ['next', 'solid'], 'with no pointer used the focused button shows its ring');
    await page.click('#next'); await waitForScreen(page, 'play');
    assert.deepEqual(await ring(), ['angle', 'none'], 'after a click the dial has the focus and no ring');
    await page.keyboard.press('ArrowRight');
    assert.deepEqual(await ring(), ['angle', 'solid'], 'a key brings the ring back');
    console.log('ok   splitlight polish: focus ring for keys only');
  }
}

// Review 3 of the polish round (2026-12-22): one step per finding. Every step runs even when one before it failed.
async function review3(page, { openPlate: toPlate, standIn }) {
  const rest = () => page.waitForLoadState('networkidle').catch(() => {});
  const fresh = async query => { await rest(); await page.goto(withAgent(`${url}${query}`)); await waitForScreen(page, 'play'); };
  const openPlate = async n => { await rest(); await toPlate(n); };
  const save = saves => page.evaluate(saves => { for (const [k, v] of Object.entries(saves)) { if (v === null) localStorage.removeItem('night-splitlight:' + k); else localStorage.setItem('night-splitlight:' + k, typeof v === 'string' ? v : JSON.stringify(v)); } }, saves);
  const load = k => page.evaluate(k => JSON.parse(localStorage.getItem('night-splitlight:' + k)), k);
  const clean = { plate: '9', hint: '1', best: null, done: null, skipped: null, parts: null, told: null, daily: null, streak: null, 'set:turns': 'move', 'set:trails': 'off' };
  const setDial = tick => page.evaluate(tick => { const d = document.getElementById('angle'); d.value = tick; d.dispatchEvent(new Event('input', { bubbles: true })); }, tick);
  const hold = async () => { const dial = await page.locator('#angle').boundingBox(); await page.mouse.move(dial.x + dial.width * .5, dial.y + dial.height / 2); await page.mouse.down(); };
  // The reveal lasts 1.4 s, so what is pressed in it is pressed from inside the page, as soon as the plate is exposed.
  const inReveal = (clicks, key = '') => page.evaluate(async ([clicks, key]) => {
    const end = performance.now() + 15000;
    while (!window.splitlightState().won) { if (performance.now() > end) throw new Error('the plate was not exposed'); await new Promise(ok => setTimeout(ok, 5)); }
    if (window.splitlightState().screen !== 'play') throw new Error('the reveal was over');
    if (key) { document.activeElement?.blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); }
    for (const id of clicks) document.getElementById(id).click();
    return window.splitlightState();
  }, [clicks, key]);
  const failed = [];
  const only = SECTION === 'review' ? process.argv[4] || '' : ''; // part of a step's name: run that step alone
  const step = async (name, run) => {
    if (!name.includes(only)) return;
    try { await save(clean); await run(); console.log('ok   splitlight review: ' + name); }
    catch (error) { failed.push(name); console.error('FAIL splitlight review: ' + name + '\n' + (error.stack || error)); await page.mouse.up().catch(() => {}); }
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => localStorage.setItem('kit:lang', 'en'));
  };

  if (!page.url().startsWith('http')) await fresh(''); // run alone, the page is still blank and has no storage
  for (const daily of [false, true]) await step(`one press that moves two parts is two turns (${daily ? 'the daily' : 'plate 8'})`, async () => {
    if (daily) await fresh('?daily'); else await openPlate(8);
    const [first, second] = (await page.evaluate(() => window.splitlightAnswer())).map(v => Math.round(v * 1000));
    await hold(); await setDial(first);
    await page.keyboard.press('2');
    assert.equal((await state(page)).selected, 1, '2 chooses the second part while the dial is held');
    await setDial(second); await page.mouse.up();
    await waitForScreen(page, 'result');
    // The day's par is not asserted: on some days (2027-01-03 is the next) one part alone can expose the bench.
    assert.equal((await state(page)).turns, 2, 'two parts moved, two turns');
    if (daily) { const kept = await load('daily'); assert.deepEqual([kept.turns, kept.first.turns], [2, 2], 'and that is the day\'s result'); }
    else assert.equal((await load('best'))[8], 2, 'and that is the best');
  });
  await step('a key settles the waiting drag, then acts', async () => {
    await save({ 'set:turns': 'release' });
    const play = async (ticks, key) => {
      await openPlate(2);
      await hold(); for (const tick of ticks) await setDial(tick);
      await page.keyboard.press(key);
      const { position, turns } = await state(page);
      await page.mouse.up(); await sleep(40);
      assert.equal((await state(page)).turns, turns, 'letting go afterwards costs nothing more');
      return [Math.round(position * 1000), turns];
    };
    assert.deepEqual(await play([400, 80], 'Shift+ArrowRight'), [90, 1], 'away and back is free, and the key is the one turn');
    assert.deepEqual(await play([90], 'Shift+ArrowLeft'), [80, 2], 'a drag and a key back are two turns');
    assert.deepEqual(await play([400, 80], 'ArrowRight'), [81, 1], 'the same with the dial\'s own arrow');
    assert.deepEqual(await play([400, 80], 'End'), [1000, 1], 'and with End');
    assert.deepEqual(await play([400], 'Home'), [0, 2], 'and with Home');
  });
  await step('at par is the plate\'s real par', async () => {
    const parts2 = [8, 11, 12, 17], bests = Object.fromEntries(Array.from({ length: 17 }, (_, i) => [i + 1, parts2.includes(i + 1) ? 2 : 1]));
    for (const [seventeen, line, gold] of [[2, 'At par: 17 of 18', 17], [1, 'Every plate at par', 18]]) {
      await save({ plate: '18', best: { ...bests, 17: seventeen } });
      await openPlate(18); await solveByClick(page);
      assert.equal((await load('best'))[18], 2);
      assert.equal(await page.textContent('#teaser'), line, `plate 17 in ${seventeen} (its par is 1)`);
      assert.equal(await page.locator('#pips .gold').count(), gold, 'the row agrees with the line');
      assert.match(await page.getAttribute('#pips', 'aria-label'), new RegExp(`, ${gold} at par$`));
    }
  });
  await step('no key acts on an exposed plate', async () => {
    await openPlate(17); await setDial(283);
    const now = await inReveal([], '2');
    assert.deepEqual([now.won, now.selected, await page.evaluate(() => localStorage.getItem('night-splitlight:parts'))], [true, 0, null], '2 during the reveal chooses nothing and writes nothing');
    await waitForScreen(page, 'result');
    await openPlate(17); await setDial(283);
    await inReveal(['pause', 'resume']);
    assert.ok(await page.isDisabled('#angle'), 'a pause and Resume during the reveal leave the dial off');
    await waitForScreen(page, 'result');
  });
  await step('the result follows a language switch during the reveal', async () => {
    await save({ plate: '18', best: Object.fromEntries(Array.from({ length: 17 }, (_, i) => [i + 1, 1])) });
    await openPlate(18);
    const answer = await page.evaluate(() => window.splitlightAnswer());
    for (let i = 0; i < answer.length; i++) { await page.click(`#parts .chip[data-control="${i}"]`); await setDial(Math.round(answer[i] * 1000)); }
    await inReveal(['pause', 'lang', 'resume']); await waitForScreen(page, 'result');
    assert.deepEqual(await page.evaluate(() => ['result-title', 'teaser', 'next', 'again'].map(id => document.getElementById(id).textContent)), ['Tayf tamamlandı', 'Her levha hedefte', 'Baştan oyna', 'Levhayı yeniden oyna']);
    assert.match(await page.textContent('#result-line'), /^2 hamle · hedef 2 · [\d.]+ sn · hedefte\.$/);
    assert.match(await page.getAttribute('#pips', 'aria-label'), /levhadan 18 tanesi pozlandı/);
    await page.evaluate(() => localStorage.setItem('kit:lang', 'en'));
    await openPlate(2); await setDial(Math.round((await page.evaluate(() => window.splitlightAnswer()))[0] * 1000));
    await inReveal(['pause', 'lang', 'resume']); await waitForScreen(page, 'result');
    assert.deepEqual(await page.evaluate(() => ['result-title', 'teaser', 'next'].map(id => document.getElementById(id).textContent)), ['Levha pozlandı', 'Sıradaki: Dönüş yolu', 'Sonraki levha']);
    await page.evaluate(() => localStorage.setItem('kit:lang', 'en'));
    await fresh('?daily');
    const day = await page.evaluate(() => window.splitlightAnswer());
    for (let i = 0; i < day.length; i++) { await page.click(`#parts .chip[data-control="${i}"]`); await setDial(Math.round(day[i] * 1000)); }
    await inReveal(['pause', 'lang', 'resume']); await waitForScreen(page, 'result');
    assert.deepEqual(await page.evaluate(() => ['result-title', 'teaser', 'next'].map(id => document.getElementById(id).textContent)), ['Bugünün tezgâhı pozlandı', 'Günlük seri: 1 gün · sıradaki tezgâh 2 yapar', 'Levhalar']);
    assert.match(await page.innerText('#result a.kit-tomorrow'), /^Yeni günlük /);
  });
  await step('a line nobody saw is not spent', async () => {
    const solve = async n => { await openPlate(n); await setDial(Math.round((await page.evaluate(() => window.splitlightAnswer()))[0] * 1000)); };
    await solve(3);
    assert.equal((await inReveal(['daily'])).mode, 'daily', 'Today opens during the reveal');
    await sleep(200);
    assert.equal((await load('told'))?.free, undefined, 'the free bench was not pointed to, so it is still owed');
    await solve(4); await waitForScreen(page, 'result');
    assert.equal(await page.textContent('#teaser'), 'New under Pause: the free bench');
    await waitUntil(() => load('told'), told => told?.free === 1, 'waiting for the line to be spent once it is on screen', 3000);
    await solve(4); await waitForScreen(page, 'result');
    assert.equal(await page.textContent('#teaser'), 'Next: Twin facets', 'once');
  });
  await step('Long exposure goes on fading after a minute away', async () => {
    const light = () => page.evaluate(() => { const c = document.getElementById('field'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2]; return n; });
    for (const reducedMotion of ['no-preference', 'reduce']) {
      await page.emulateMedia({ reducedMotion });
      await save({ 'set:trails': 'on', free: null });
      await fresh('?free');
      for (let tick = 420; tick <= 600; tick += 4) { await setDial(tick); await sleep(20); } // 600: both receivers dark
      assert.equal(await page.innerText('#captured'), '0 / 2', 'no receiver has light, so nothing else moves on the bench');
      // The clock of the page jumps a minute, as when the tab was away and drew nothing.
      await page.evaluate(() => {
        const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window);
        performance.now = () => now() + 60000;
        window.requestAnimationFrame = run => raf(time => run(time + 60000));
      });
      await sleep(400);
      const back = await light(); await sleep(3000);
      const later = await light();
      assert.ok(later < back * .99, `the light on the bench goes on fading (${reducedMotion}): ${back}, 3 s later ${later}`);
    }
    await save({ free: null });
  });
  await step('a language switch on the first plate reaches the hint and the line read aloud', async () => {
    await save({ plate: null, hint: null }); // the hint exists only for a player who has not used it
    await openPlate(1);
    const label = () => page.evaluate(() => document.querySelector('.kit-hint .label')?.textContent ?? 'no hint on the page');
    assert.equal(await label(), 'Slide right to turn the prism', 'the first plate has its hint');
    await page.click('#pause'); await page.click('#lang'); await page.click('#resume'); await waitForScreen(page, 'play');
    assert.equal(await page.textContent('#say'), 'İlk ışık. Prizmayı çevir.', 'the plate is read aloud in the new language');
    assert.equal(await label(), 'Prizmayı çevirmek için sağa kaydır', 'the hint\'s words follow the language');
  });
  await step('a best that storage refused is not announced', async () => {
    await save({ best: { 2: 3 } });
    await openPlate(2);
    await page.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (key === 'night-splitlight:best') throw new Error('quota'); return set.call(this, key, value); }; });
    await solveByClick(page);
    assert.match(await page.textContent('#result-line'), /^1 turn · par 1 · [\d.]+ s · at par\. Best: 3 turns\. Progress lasts for this session\.$/);
  });
  // ---- round two (2026-12-22): Choose plate on the pause card, colour numbers, the receivers in words, 568 × 320 ----
  const events = () => standIn.sent.filter(r => r.game === 'night-splitlight' && r.kind === 'run');
  await step('round two: choose another plate from the pause card', async () => {
    await fresh('?labPlate=9'); // a new page: the step before this one leaves storage that refuses writes
    await save({ skipped: [4], best: { 1: 1, 2: 3 } });
    await openPlate(9);
    await dragBench(page, [40]);
    assert.equal((await state(page)).turns, 1);
    const saves = await oldSaves(page), sent = events().length;
    await page.click('#pause'); await waitForScreen(page, 'paused');
    await page.click('#pick');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#plates button')].map(b => (b.disabled ? 'x' : '') + b.className)),
      ['gold', 'lit', 'lit', '', 'lit', 'lit', 'lit', 'lit', ' now', ...Array(9).fill('x')], 'exposed, at par, skipped, on screen, not reached');
    // Another tab reaches plate 12 and improves plate 2: the list is made again each time it opens.
    await page.click('#picker form button');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'pick', 'Close gives the focus back');
    await save({ plate: '12', best: { 1: 1, 2: 1 } });
    await page.click('#pick');
    assert.deepEqual([await page.locator('#plates button:enabled').count(), await page.getAttribute('#plates button:nth-child(2)', 'class')], [12, 'gold']);
    await save({ plate: '9', best: { 1: 1, 2: 3 } });
    await page.click('#plates button:nth-child(3)'); await waitForScreen(page, 'play');
    const now = await state(page);
    assert.deepEqual([now.level, now.turns, now.started, await page.locator('#picker').evaluate(d => d.open)], [3, 0, false, false], 'plate 3 opens fresh');
    assert.equal(await oldSaves(page), saves, 'nothing is marked, skipped or scored');
    await waitUntil(async () => events().length, n => n > sent, 'waiting for the run of the plate left behind');
    const left = events().at(-1).data;
    assert.deepEqual([left.outcome, left.summary.level], ['quit', 9], 'the plate left behind ends as quit');
    assert.ok(!JSON.stringify(left.events).includes('"skip"'), 'and is not a skip');
    await fresh('?daily'); await page.click('#pause');
    assert.equal(await page.isVisible('#pick'), false, 'the daily has no picker');
    await page.click('#resume');
    await fresh('?free'); await page.click('#pause');
    assert.equal(await page.isVisible('#pick'), false, 'nor has the free bench');
    await page.click('#resume');
  });
  await step('round two: Escape closes the picker and leaves the pause card', async () => {
    await openPlate(9); await page.click('#pause'); await waitForScreen(page, 'paused'); await page.click('#pick');
    await page.keyboard.press('p');
    assert.deepEqual([(await state(page)).screen, await page.locator('#picker').evaluate(d => d.open)], ['paused', true], 'P does nothing under the picker');
    await page.keyboard.press('Escape');
    await waitUntil(() => page.locator('#picker').evaluate(d => d.open), open => !open, 'waiting for the picker to close', 3000);
    assert.equal((await state(page)).screen, 'paused', 'the plate is still paused');
    await page.keyboard.press('Escape');
    assert.equal((await state(page)).screen, 'play', 'the next Escape resumes');
  });
  await step('round two: colour numbers are off until asked for', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); // a still bench: the picture changes only when it is redrawn
    await save({ 'set:marks': null });
    const picture = async () => { await sleep(150); return page.evaluate(() => document.getElementById('field').toDataURL()); };
    const flip = async () => { await page.click('#pause'); await page.click('#marks'); await page.click('#resume'); await waitForScreen(page, 'play'); };
    for (const query of ['?labPlate=4', '?daily', '?free']) {
      await fresh(query);
      const before = await picture(), saves = await oldSaves(page);
      await flip();
      assert.notEqual(await picture(), before, query + ': the numbers are on the bench');
      assert.equal(await page.evaluate(() => localStorage.getItem('night-splitlight:set:marks')), 'on');
      if (query === '?free') {
        await page.click('#free-tools [data-tool="next"]');
        assert.equal(await page.textContent('#free-tools [data-tool="colour"] text'), '1', 'the colour button carries the number of its colour');
        await page.click('#free-tools [data-tool="next"]'); await page.click('#free-tools [data-tool="next"]'); await page.click('#free-tools [data-tool="next"]');
      }
      await flip();
      assert.equal(await picture(), before, query + ': off again, the bench is as it was');
      assert.equal(await oldSaves(page), saves, 'no record changes');
      await save({ 'set:marks': null });
    }
    await openPlate(9); await page.click('#pause');
    assert.deepEqual([await page.innerText('#marks'), await page.getAttribute('#marks', 'aria-pressed')], ['Colour numbers off', 'false']);
    await page.click('#marks'); assert.deepEqual([await page.innerText('#marks'), await page.getAttribute('#marks', 'aria-pressed')], ['Colour numbers on', 'true']);
    await page.click('#lang'); assert.equal(await page.innerText('#marks'), 'Renk numarası açık');
    await save({ 'set:marks': null });
  });
  // Each number by itself: what is written on the bench, where, against where the game's own trace puts the colours.
  await step('round two: a number on every receiver, ray end, filter and lamp', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await save({ 'set:marks': 'on', plate: '18' });
    const polar = (r, angle) => [180 + r * Math.cos(angle), 196 + r * Math.sin(angle)];
    const written = async () => {
      await page.evaluate(() => {
        window.wrote = []; const fill = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (text, x, y) { if (this.canvas.id === 'field') window.wrote.push([text, Math.round(x), Math.round(y)].join(' ')); return fill.apply(this, arguments); };
      });
      await page.setViewportSize({ width: 361, height: 740 }); await sleep(200); // the bench is drawn again
      const now = await page.evaluate(() => [...new Set(window.wrote)].map(line => line.split(' ')));
      await page.setViewportSize({ width: 360, height: 740 });
      return now.map(([text, x, y]) => ({ text, x: Number(x), y: Number(y) }));
    };
    const has = (list, text, [x, y], what) => assert.ok(list.some(w => w.text === text && Math.hypot(w.x - x, w.y - y) < 6), `${what}: ${text} near ${Math.round(x)}, ${Math.round(y)} in ${JSON.stringify(list)}`);
    for (const n of [1, 4, 10]) {
      await openPlate(n);
      const now = await state(page), list = await written(), field = trace(LEVELS[n - 1], now.values);
      const coloured = now.targets.filter(target => target.band >= 0), marks = rayMarks(field.rays, 175), filters = field.parts.filter(part => part.kind === 'filter');
      for (const target of coloured) has(list, String(target.band + 1), polar(129, target.angle), `plate ${n}, a receiver`);
      for (const mark of marks) { const [x, y] = polar(175, mark.angle), half = mark.text.length * 3; has(list, mark.text, [Math.max(half, Math.min(360 - half, x)), y], `plate ${n}, where light lands`); }
      for (const part of filters) has(list, String(part.band + 1), [part.b.x + (part.b.x - part.a.x) / part.len * 11, part.b.y + (part.b.y - part.a.y) / part.len * 11], `plate ${n}, the filter`);
      assert.deepEqual([filters.length, coloured.length], { 1: [0, 0], 4: [0, 3], 10: [1, 3] }[n]);
      assert.equal(list.length, coloured.length + marks.length + filters.length, `plate ${n}: and nothing else is written, a white receiver included`);
    }
    await save({ free: { v: 1, items: [{ k: 'lamp', x: 74, y: 196, a: 0, band: 3 }, { k: 'receiver', a: 90, band: 5 }] } });
    await fresh('?free');
    const list = await written();
    has(list, '4', [56, 196], 'a coloured lamp'); has(list, '6', polar(129, Math.PI / 2), 'a receiver of the free bench'); has(list, '4', polar(175, 0), 'where its light lands');
    await save({ 'set:marks': null, free: null });
  });
  await step('round two: each receiver in words', async () => {
    const list = () => page.evaluate(() => [...document.querySelectorAll('#lights li')].map(li => li.textContent));
    const spoken = () => page.textContent('#light-say');
    await openPlate(2);
    assert.deepEqual(await list(), ['Red receiver: no light', 'Violet receiver: no light']);
    assert.deepEqual([await spoken(), await page.getAttribute('#captured', 'aria-live')], ['', 'off'], 'an opening plate says only its name and dial, and the count is not read out');
    assert.equal(await page.textContent('#say'), 'Chromatic pair. Turn prism.');
    // Watch every change of what is spoken: a sweep across the answer to a place with no light says nothing.
    await page.evaluate(() => { window.heard = []; new MutationObserver(() => window.heard.push(document.getElementById('light-say').textContent)).observe(document.getElementById('light-say'), { childList: true, characterData: true, subtree: true }); });
    await page.evaluate(() => { const d = document.getElementById('angle'); for (const tick of [700, 720, 740, 700, 100]) { d.value = tick; d.dispatchEvent(new Event('input', { bubbles: true })); } });
    await sleep(900);
    assert.deepEqual([await list(), await page.evaluate(() => window.heard)], [['Red receiver: no light', 'Violet receiver: no light'], []], 'a sweep is not read out');
    const one = await page.evaluate(() => { const d = document.getElementById('angle'); for (let tick = 600; tick < 780; tick += 2) { d.value = tick; d.dispatchEvent(new Event('input', { bubbles: true })); if (document.getElementById('captured').textContent === '1 / 2') return tick; } return 0; });
    assert.ok(one, 'a place where one receiver has its light');
    const now = await list();
    assert.equal(now.filter(line => line.endsWith(': lit')).length, 1);
    await sleep(900);
    assert.deepEqual(await page.evaluate(() => window.heard), [now.find(line => line.endsWith(': lit')) + '.'], 'what changed is read out once, after the move');
    await page.click('#pause'); await page.click('#lang');
    assert.deepEqual((await list()).map(line => line.split(' ')[0]), ['Kırmızı', 'Mor'], 'the list follows the language');
    assert.equal((await list()).filter(line => line.endsWith(' alıcı: yanıyor')).length, 1);
    await page.click('#lang'); await page.click('#resume');
    await openPlate(1); assert.deepEqual(await list(), ['White receiver: no light']);
    await fresh('?daily'); assert.equal((await list()).length, (await state(page)).targets.length, 'the daily too');
    await save({ free: null });
    await fresh('?free'); assert.equal((await list()).length, 2); await page.click('#free-tools [data-tool="receiver"]'); assert.equal((await list()).length, 3, 'and the free bench');
    await save({ free: null });
    // At 60 seconds nothing here has told where to turn: no line holds a number.
    assert.ok(!(await list()).some(line => /\d/.test(line)), 'no line gives the answer');
  });
  const listen = () => page.evaluate(() => { window.heard = []; new MutationObserver(() => { const now = document.getElementById('light-say').textContent; if (now) window.heard.push(now); }).observe(document.getElementById('light-say'), { childList: true, characterData: true, subtree: true }); });
  const heard = () => page.evaluate(() => window.heard);
  const lights = () => page.evaluate(() => [...document.querySelectorAll('#lights li')].map(li => li.textContent));
  await step('round two: receivers of one colour are told apart', async () => {
    for (const [lang, name, dark, lit] of [['en', 'Orange receiver', 'no light', 'lit'], ['tr', 'Turuncu alıcı', 'ışık yok', 'yanıyor']]) {
      await fresh(`?lang=${lang}&daily&day=2026-12-23`); // two orange receivers
      assert.deepEqual(await lights(), [`${name} 1: ${dark}`, `${name} 2: ${dark}`]);
      // The first part at its answer, the last one from 0.
      await setDial(Math.round((await page.evaluate(() => window.splitlightAnswer()))[0] * 1000));
      await page.click('#parts .chip:last-child'); await setDial(0); await sleep(900);
      assert.equal(await page.innerText('#captured'), '0 / 2');
      await listen();
      // The dial goes up from 0 until so many receivers have their light, and rests there.
      const until = count => page.evaluate(count => { const d = document.getElementById('angle'); for (let tick = 0; tick <= 1000; tick += 2) { d.value = tick; d.dispatchEvent(new Event('input', { bubbles: true })); if (document.getElementById('captured').textContent === count) return true; } return false; }, count);
      assert.ok(await until('1 / 2')); await sleep(900);
      const [first] = await heard(), one = await lights();
      assert.deepEqual([one.filter(line => line.endsWith(': ' + lit)).map(line => line + '.'), (await heard()).length], [[first], 1], 'the line read out names the receiver that has its light');
      assert.ok(await until('2 / 2')); await sleep(900);
      const other = first.includes(' 1:') ? 2 : 1;
      assert.deepEqual(await heard(), [first, `${name} ${other}: ${lit}.`], 'and the second is another line');
      assert.deepEqual(await lights(), [`${name} 1: ${lit}`, `${name} 2: ${lit}`]);
    }
    await openPlate(2); // no plate repeats a colour, and there a colour has no number
    assert.deepEqual((await lights()).filter(line => /\d/.test(line)), []);
  });
  await step('round two: what was read out does not stay in the other language', async () => {
    await openPlate(2);
    await page.evaluate(() => { const d = document.getElementById('angle'); for (let tick = 600; tick < 780; tick += 2) { d.value = tick; d.dispatchEvent(new Event('input', { bubbles: true })); if (document.getElementById('captured').textContent === '1 / 2') return; } });
    await sleep(900);
    assert.match(await page.textContent('#light-say'), /^\S+ receiver: lit\.$/);
    await page.click('#pause'); await page.click('#lang'); await page.click('#resume'); await sleep(900);
    assert.equal(await page.textContent('#light-say'), '');
    assert.equal((await lights()).filter(line => line.endsWith(' alıcı: yanıyor')).length, 1, 'the list has it in the new language');
  });
  await step('round two: a receiver added or recoloured on the free bench is read out as it stands', async () => {
    // An orange lamp shining straight at a red receiver.
    await save({ free: { v: 1, items: [{ k: 'lamp', x: 44, y: 196, a: 0, band: 1 }, { k: 'receiver', a: 0, band: 0 }] } });
    await fresh('?free'); await listen();
    const tool = async id => { await page.click(`#free-tools [data-tool="${id}"]`); await sleep(900); };
    await tool('next'); assert.deepEqual(await heard(), [], 'choosing a part says nothing about the light');
    await tool('colour'); assert.deepEqual(await heard(), ['Orange receiver: lit.'], 'dark to lit by its colour');
    await page.click('#free-tools [data-tool="next"]'); await tool('colour'); // the lamp turns yellow
    assert.deepEqual((await heard()).slice(1), ['Orange receiver: no light.']);
    await tool('receiver');
    assert.equal((await heard()).length, 3); assert.match((await heard())[2], /^\S+ receiver: no light\.$/, 'the added one');
    await tool('remove'); assert.equal((await heard()).length, 3, 'taking it away says nothing');
    assert.equal(await page.textContent('#light-say'), '', 'and its line is gone');
    await tool('receiver'); assert.deepEqual((await heard())[3], (await heard())[2], 'added again it is read out again');
    await save({ free: null });
  });
  await step('round two: the pause card and every result fit, 568 × 320 included', async () => {
    const solve = async () => { const answer = await page.evaluate(() => window.splitlightAnswer()); for (let i = 0; i < answer.length; i++) { if (answer.length > 1) await page.click(`#parts .chip[data-control="${i}"]`); await setDial(Math.round(answer[i] * 1000)); } await waitForScreen(page, 'result'); };
    try {
      // Phones on their side, the short and the narrow ones. The layout is the stylesheet's alone, so one result serves all.
      const sideways = async what => { for (const [w, h] of [[568, 320], [480, 320], [720, 350], [640, 360], [740, 360], [667, 375], [844, 390]]) { await page.setViewportSize({ width: w, height: h }); await sleep(80); await fitsOn(page, `${what} ${w} × ${h}`); } // 540 × 300: the longest Turkish result with the recording notice is 12 px taller than this screen, so only the bench is measured.
        await page.setViewportSize({ width: 540, height: 300 }); await sleep(80);
        const bench = await page.evaluate(() => document.querySelector('.window').getBoundingClientRect().height); assert.ok(bench <= 273, `${what} 540 × 300: the bench is ${bench} px tall`);
        await page.setViewportSize({ width: 568, height: 320 }); };
      for (const lang of ['en', 'tr']) {
        await page.setViewportSize({ width: 568, height: 320 });
        await page.evaluate(lang => localStorage.setItem('kit:lang', lang), lang); // a plate's address names no language
        // The longest results: a kept best and the pointer to the free bench; a last plate that leads back to a dark one; the daily.
        await save({ best: { 9: 1 }, told: null });
        await openPlate(9); await dragBench(page, [30]); await solve();
        await sideways(`plate 9, ${lang}`);
        await save({ plate: '18', best: { 18: 1 }, skipped: [5] });
        await openPlate(18); await solve();
        await sideways(`plate 18 with a dark plate, ${lang}`);
        await save({ daily: null, streak: null });
        await fresh(`?lang=${lang}&daily`); await solve();
        assert.ok(await page.isVisible('#share') && await page.isVisible('#result a.kit-tomorrow') && await page.isVisible('#result .kit-home'));
        await sideways(`daily, ${lang}`);
        await save(clean);
        for (const [w, h] of [[360, 640], [320, 568], [568, 320], [640, 360]]) for (const query of ['labPlate=9', 'daily', 'free']) {
          await page.setViewportSize({ width: w, height: h });
          await fresh(`?lang=${lang}&${query}`); await page.click('#pause');
          await fitsOn(page, `pause card ${query}, ${lang} ${w} × ${h}`);
          await page.click('#marks'); await fitsOn(page, `pause card ${query} with numbers on, ${lang} ${w} × ${h}`); await page.click('#marks');
          await page.click('#resume');
        }
      }
    } finally { await page.setViewportSize({ width: 360, height: 740 }); }
  });
  await save(clean);
  assert.deepEqual(failed, [], 'review steps that failed');
}

try {
  for (const profile of profiles) {
    if (SECTION) break;
    if (process.argv[2] && profile.name !== process.argv[2]) continue;
    try {
      await run(profile);
      await recording(profile);
      await extras(profile);
      await playtest(profile);
    } catch (error) {
      process.exitCode = 1;
      console.error(profile.name, error);
    }
  }
  // The last plate with plates still dark leads back to the first of them, and Today works from the result card (2026-12-15
  // playtest: "Spectrum complete" showed over five dark plates and Today did nothing).
  const chrome = profiles.find(p => p.name === 'chromium');
  if (!process.argv[2] || process.argv[2] === 'chromium') try { await tester(chrome); } catch (error) { process.exitCode = 1; console.error('tester features', error); }
  if (!SECTION && (!process.argv[2] || process.argv[2] === 'chromium')) try {
    const init = () => { if (location.protocol !== 'http:' || localStorage.getItem('night-splitlight:plate')) return; localStorage.setItem('night-splitlight:plate', '18'); localStorage.setItem('night-splitlight:skipped', '[5,6]'); localStorage.setItem('night-splitlight:hint', '1'); };
    await keyPlay(chrome.engine, withAgent(`${url}?labPlate=18`), async page => {
      await waitForScreen(page, 'play'); assert.equal((await state(page)).level, 18, 'labPlate opens that plate');
      await solveByClick(page);
      assert.equal(await page.textContent('#result-title'), 'Plate exposed'); assert.equal(await page.textContent('#next'), 'Go to plate 5, still dark');
      await page.click('#next'); await waitForScreen(page, 'play'); assert.equal((await state(page)).level, 5, 'the button opens the first dark plate');
      await solveByClick(page);
      assert.equal(await page.textContent('#result-title'), 'Plate exposed', 'plate 6 is still dark');
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'choose');
      await page.keyboard.press('Enter');
      await page.locator('#plates button:nth-child(6)').focus();
      await page.keyboard.press('Enter');
      assert.equal((await state(page)).level, 6, 'the picker opens a skipped plate');
      await solveByClick(page);
      assert.equal(await page.textContent('#result-title'), 'Spectrum complete', 'the last gap completes the spectrum');
      assert.equal(await page.textContent('#next'), 'Play from the start');
      await page.keyboard.press('Enter');
      assert.equal((await state(page)).level, 1, 'the completion button follows its label');
    }, { init });
    await keyPlay(chrome.engine, withAgent(`${url}?labPlate=1`), async page => {
      await waitForScreen(page, 'play'); await solveByClick(page); await page.click('#daily'); await waitForScreen(page, 'play');
      assert.equal((await state(page)).mode, 'daily', 'Today opens from the result card');
    }, { init });
    console.log('ok   splitlight: last plate and Today');
  } catch (error) { process.exitCode = 1; console.error('last plate', error); }
} finally {
  await new Promise(resolve => server.close(resolve));
}
