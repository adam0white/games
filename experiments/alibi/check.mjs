import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { setTimeout as delay } from 'node:timers/promises';
import { SPECIES, caseVariant, createCase, dailyCase, dayKey, observe, offsetDay, shiftCase } from './sim.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const shots = process.env.SHOTS || join(tmpdir(), 'alibi-shots');
const wordsShots = process.env.WORDS_SHOTS;
const require = createRequire(join(
  process.env.PLAYWRIGHT || join(homedir(), 'code/human-framework/node_modules'),
  'alibi-check.js',
));
const { chromium, webkit, devices } = require('playwright');
const profiles = [
  ['iphone', webkit, { ...devices['iPhone 13'], viewport: { width: 390, height: 664 } }],
  ['pixel', chromium, devices['Pixel 7']],
  ['360', chromium, {
    viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  }],
];

const profilesToRun = process.argv.find(arg => arg.startsWith('--profile='))?.split('=')[1];
const shotsOnly = process.argv.includes('--shots-only');
const wordsOnly = process.argv.includes('--words-only');
// Only the self-filling notebook steps (runAutoNotebook), in a context of their own.
const notebookOnly = process.argv.includes('--notebook-only');
// Only the 2026-12-22 polish steps (runPolish), each in a context of its own.
const polishStep = process.argv.find(arg => arg.startsWith('--polish='))?.split('=')[1]; // the steps whose name holds this text
const polishOnly = process.argv.includes('--polish-only') || Boolean(polishStep);
const seed = 391;
const campaign = createCase({ seed, level: 1 });
const labEndpoint = 'https://human.adamwhite.work/lab/api/linked';
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

function reply(response, status, contentType, body = '') {
  response.writeHead(status, { 'content-type': contentType, 'cache-control': 'no-store' });
  response.end(body);
}

const server = createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, 'http://localhost');
    if (pathname === '/notes/button.js') {
      reply(response, 200, mime['.js'], await readFile(new URL('../../workers/feedback/public/notes/button.js', import.meta.url)));
      return;
    }
    if (pathname === '/favicon.ico') {
      reply(response, 204, 'image/x-icon');
      return;
    }
    const path = resolve(root, '.' + decodeURIComponent(pathname),
      pathname.endsWith('/') ? 'index.html' : '');
    if (![resolve(root, 'alibi'), resolve(root, 'kit')].some(dir => path.startsWith(dir + sep))) {
      reply(response, 404, 'text/plain');
      return;
    }
    reply(response, 200, mime[extname(path)] ?? 'application/octet-stream', await readFile(path));
  } catch {
    reply(response, 404, 'text/plain');
  }
});

async function stubLab(context, origin, records, errors) {
  await context.addInitScript(() => {
    localStorage.setItem('hf-lab-send-localhost', '1');
    localStorage.setItem('hf-lab-privacy-override:alibi', '1');
  });
  await context.route(labEndpoint, async route => {
    const request = route.request();
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'Content-Type',
    };
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers });
      return;
    }
    try {
      assert.equal(request.method(), 'POST');
      records.push(JSON.parse(gunzipSync(request.postDataBuffer())));
    } catch (error) {
      errors.push(`Lab envelope: ${error.message}`);
    }
    await route.fulfill({ status: 200, headers, json: { ok: true } });
  });
}

const state = page => page.evaluate(() => window.alibiState());
// The case on screen: a Daily, or a campaign case at its retry variant.
async function shownCase(page) {
  const st = await state(page);
  if (st.shift) return shiftCase(st.shift.n, st.shift.seed, { pace: st.shift.pace ?? 1, times: st.shift.times, masks: st.shift.masks });
  return st.daily ? dailyCase(st.day, st.hard) : caseVariant(st.level, st.variant, seed);
}
const press = (page, selector) => page.locator(selector).tap({ timeout: 30000 });
const see = (page, screen) => page.waitForFunction(
  wanted => window.alibiState?.().screen === wanted, screen, { timeout: 5000 },
);
const pauseForRender = page => page.evaluate(() => new Promise(resolveFrame => {
  requestAnimationFrame(() => requestAnimationFrame(resolveFrame));
}));

async function shot(page, profile, name) {
  await pauseForRender(page);
  await page.screenshot({ path: join(shots, `${profile}-${name}.png`), scale: 'css' });
}

async function touch(page, path) {
  await page.locator('#c').evaluate((canvas, steps) => {
    for (const [type, point] of steps) {
      canvas.dispatchEvent(new PointerEvent(type, {
        pointerType: 'touch', pointerId: 7, isPrimary: true,
        clientX: point.x, clientY: point.y,
        pressure: type === 'pointerup' || type === 'pointercancel' ? 0 : 0.5,
        buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
        bubbles: true, cancelable: true,
      }));
    }
  }, path);
}

function gesture(from, to, release = 'pointerup') {
  assert.ok(from && to, 'gesture targets exist');
  const path = [['pointerdown', from]];
  for (let n = 1; n <= 8; n++) {
    path.push(['pointermove', {
      x: from.x + (to.x - from.x) * n / 8,
      y: from.y + (to.y - from.y) * n / 8,
    }]);
  }
  path.push([release, to]);
  return path;
}

async function scrub(page, frame) {
  const before = await state(page);
  const ticks = before.points.clock.ticks;
  await touch(page, gesture(ticks[before.frame], ticks[frame]));
  await pauseForRender(page);
  return state(page);
}

const tap = (page, point) => touch(page, [['pointerdown', point], ['pointerup', point]]);
async function hold(page, point) {
  await touch(page, [['pointerdown', point]]);
  await delay(1600); // a held portrait pins by game time, which lags when frames are slow
  await touch(page, [['pointerup', point]]);
}

async function accuse(page, suspect, release) {
  const st = await state(page);
  await touch(page, gesture(st.points.stamp, st.points.suspects[suspect], release));
  return state(page);
}

async function accuseInScene(page, suspect) {
  const st = await state(page);
  const actor = st.points.actors.find(point => point.id === suspect);
  await touch(page, gesture(st.points.stamp, actor));
}

function inView({ x, y }, { width, height }, label) {
  assert.ok(x >= 0 && y >= 0 && x < width && y < height, `${label} offscreen at ${x},${y}`);
}

async function checkFit(page) {
  const viewport = page.viewportSize();
  const doc = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  assert.ok(doc.width <= viewport.width + 1, 'page fits horizontally');
  assert.ok(doc.height <= viewport.height + 1, 'page fits vertically');
  const st = await state(page);
  if (st.screen === 'play') {
    inView(st.points.stamp, viewport, 'stamp');
    for (const tick of st.points.clock.ticks) inView(tick, viewport, 'clock tick');
    for (const suspect of st.points.suspects) inView(suspect, viewport, 'suspect');
  }
}

async function checkSent(records) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline && !['solved', 'wrong', 'left'].every(outcome =>
    records.some(record => record.kind === 'run' && record.data.outcome === outcome &&
      records.some(other => other.kind === 'events' && other.runId === record.runId)))) {
    await delay(30);
  }
  for (const outcome of ['solved', 'wrong', 'left']) {
    const record = records.find(record => record.kind === 'run' && record.data.outcome === outcome);
    assert.ok(record, `captured lab outcome ${outcome}`);
    assert.equal(record.game, 'alibi');
    assert.equal(record.runSource, 'agent');
    assert.equal(record.v, 2);
    assert.equal(record.data.format, 'kit-lab/1');
    assert.ok(record.data.events.length < 300);
    assert.ok(records.some(other => other.kind === 'events' && other.runId === record.runId),
      `captured lab event wrapper for ${outcome}`);
  }
}

async function checkMenus(page, url) {
  const findings = [];
  const expect = (ok, label) => { if (!ok) findings.push(label); };
  const visibleText = selector => page.locator(selector).innerText();
  await page.goto(url);
  await see(page, 'menu');
  expect(/hard daily.*case 14/is.test(await visibleText('#hardDaily')), 'locked mode names its unlock case');
  expect(/calendar/i.test(await visibleText('#openCalendar')), 'calendar button has a visible name');
  expect(/sound on/i.test(await visibleText('#menuSound')), 'sound state is readable');
  const targetFits = async selector => {
    const box = await page.locator(selector).first().boundingBox();
    return box && box.width >= 44 && box.height >= 44;
  };
  expect(await targetFits('#menu .lab-notice a'), 'Privacy link has a 44px touch target');
  await press(page, '#pickCase');
  expect(await targetFits('#caseGrid button'), 'case buttons have 44px touch targets');
  await press(page, '#caseMenu');
  await press(page, '#openCalendar');
  expect(/daily.*hard daily/i.test(await visibleText('#calendarHeading')), 'calendar decodes both streak symbols');
  await press(page, '#calendarMenu');
  await press(page, '#play');
  await press(page, '#pause');
  const consent = page.locator('#paused .lab-toggle input');
  await consent.uncheck();
  await press(page, '#toMenu');
  expect(/recording is off/i.test(await visibleText('#menu .lab-notice')), 'home acknowledges recording opt-out');
  await page.reload();
  await see(page, 'menu');
  expect(/recording is off/i.test(await visibleText('#menu .lab-notice')), 'recording disclosure survives reload');
  await press(page, '#play');
  await press(page, '#pause');
  await consent.check();
  await press(page, '#resume');
  const wrong = campaign.cast.filter(person => person.id !== campaign.culprit);
  const layout = (await state(page)).points.actors;
  for (const person of wrong.slice(0, 3)) await accuse(page, person.id);
  await see(page, 'done');
  expect(/3 wrong accusations/i.test(await page.locator('#resultArt').getAttribute('aria-label')), 'loss describes the rejected portraits');
  // A lost campaign case shows its liar, and Retry deals a fresh variant whose
  // liar and layout differ, so the reveal cannot win the retry.
  expect((await state(page)).lossReveal === campaign.culprit, 'the loss card reveals the liar');
  expect(/the liar was this one/i.test(await page.locator('#resultArt').getAttribute('aria-label')), 'the loss card names the reveal');
  await press(page, '#again');
  const retry = await state(page);
  const variant = caseVariant(1, retry.variant, seed);
  expect(retry.level === 1 && retry.variant === 1, 'Retry after a loss deals variant 1 of the same case');
  expect(JSON.stringify(retry.points.actors) !== JSON.stringify(layout), 'the retry has a different layout');
  expect(variant.cast[variant.culprit].species !== campaign.cast[campaign.culprit].species, 'the retry has a different liar');
  const revealedWins = (await accuse(page, campaign.culprit)).outcome === 'solved';
  expect(!revealedWins, 'accusing the revealed portrait does not win the retry');
  await accuse(page, variant.culprit);
  await press(page, '#skipReveal');
  // 2026-11-29: the first solve after a loss scores one star (the loss has a cost that lasts).
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('alibi-save'))).stars[1] === 1,
    'the first win after a loss scores one star');
  expect(await page.locator('#next').evaluate(button => button.classList.contains('primary')), 'Next is the primary campaign action');
  await press(page, '#endMenu');
  await press(page, '#daily');
  const day = (await state(page)).day;
  // A lost Daily can be retried for full credit, so its loss card keeps the
  // liar hidden and Retry replays the same case.
  const today = dailyCase(day);
  for (const person of today.cast.filter(person => person.id !== today.culprit).slice(0, 3)) await accuse(page, person.id);
  await see(page, 'done');
  expect((await state(page)).lossReveal === null, 'a lost Daily does not reveal its liar');
  expect(!/the liar was this one/i.test(await page.locator('#resultArt').getAttribute('aria-label')), 'a lost Daily card does not name a reveal');
  await press(page, '#again');
  expect((await state(page)).day === day && (await state(page)).variant === 0, 'Daily retry replays the same case');
  await accuse(page, today.culprit);
  await press(page, '#skipReveal');
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('alibi-save'))).daily.days[day]?.stars === 3,
    'a won Daily retry counts for full credit');
  const cardWords = await page.evaluate(() => {
    const drawn = [];
    const ctx = document.querySelector('#shareArt').getContext('2d');
    const drawText = ctx.fillText.bind(ctx);
    ctx.fillText = (value, ...args) => { drawn.push(value); drawText(value, ...args); };
    document.querySelector('#share').click();
    ctx.fillText = drawText;
    return drawn.join(' ');
  });
  expect(/alibi.*daily/i.test(cardWords), 'exported PNG names the game and daily mode');
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false }));
  const downloading = page.waitForEvent('download');
  await press(page, '#sendShare');
  expect((await downloading).suggestedFilename().endsWith('.png'), 'fallback initiates PNG download');
  expect(await page.locator('#shareStatus svg').isVisible() &&
    /download started/i.test(await page.locator('#shareStatus').textContent()), 'download shows an icon and announces feedback');
  assert.deepEqual(findings, [], 'cold-play menu regressions');
}

async function checkFirstPlay(page, url) {
  const failures = [];
  const expect = (ok, message) => { if (!ok) failures.push(message); };
  const cue = async () => {
    await pauseForRender(page);
    return page.locator('#playGuide').getAttribute('data-cue');
  };
  const touchAt = ({ x, y }) => page.touchscreen.tap(x, y);
  const fresh = new URL(url);
  fresh.searchParams.delete('level');
  fresh.searchParams.set('notice', 'b');
  await page.goto(fresh.href);
  await press(page, '.lab-notice-more');
  assert.equal(await page.locator('.lab-notice a').count(), 1, 'expanded notice exposes privacy');
  await press(page, '#menuSound');
  await press(page, '#play');
  assert.equal((await state(page)).step, 0, 'muting on first visit still opens practice');
  await page.evaluate(() => { localStorage.removeItem('alibi-save'); localStorage.removeItem('alibi-practice'); });
  await page.goto(url);
  await see(page, 'menu');
  await page.locator('#play').evaluate(button => button.click());
  await pauseForRender(page);
  expect(await cue() === 'inspect', 'opening prompts portrait inspection');
  const { points } = await state(page);
  await touchAt(points.notebook);
  expect(await cue() === 'pin', 'empty notebook demonstrates how to pin evidence');
  await touchAt(points.notebook);
  await hold(page, points.suspects[0]);
  await hold(page, points.suspects[0]);
  expect(await cue() === 'duplicate', 'a duplicate pin gets a distinct cue');
  await hold(page, points.suspects[1]);
  await hold(page, points.suspects[2]);
  await hold(page, points.suspects[3]);
  expect(await cue() === 'full', 'a full notebook signals erasure');
  const erase = (await state(page)).points.notes[0].remove;
  await touchAt({ x: erase.x, y: erase.y + 21 });
  expect((await state(page)).notes.map(note => note.id).join() === '1,2', 'row-edge tap removes the intended note');
  await touchAt(points.notebook);
  const innocent = points.suspects.findIndex((_, id) => id !== campaign.culprit);
  const portrait = points.suspects[innocent];
  await touchAt({ x: portrait.x, y: portrait.y + 21.9 });
  expect((await state(page)).selected === innocent, 'portrait extends through its 44px target');
  await touchAt(portrait);
  if ((await state(page)).selected === null) await touchAt(portrait);
  expect(await cue() === 'jump', 'the claim points to its replay time');
  await scrub(page, campaign.cast[innocent].claim.beat);
  expect(await cue() === 'compare', 'at the claim time the room comparison is cued');
  // The bright ink is the raised accusation stamp. It must stay off the
  // suspect strip when the player is only comparing an honest alibi.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await delay(800);
  expect(await page.locator('#c').evaluate((canvas, strip) => {
    const ratio = canvas.width / canvas.clientWidth;
    const pixels = canvas.getContext('2d').getImageData(0, (strip.y - 34) * ratio,
      canvas.width, 119 * ratio).data;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] === 255 && pixels[i + 1] === 211 && pixels[i + 2] === 145) return false;
    }
    return true;
  }, points.suspects[0]), 'the tutorial never points an accusation stamp at a truthful portrait');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await touchAt(points.stamp);
  expect(await cue() === 'armed', 'tapping the stamp targets the portraits');
  expect((await state(page)).stars === 3, 'arming alone has no penalty');
  await touchAt(points.stamp);
  await touchAt(portrait);
  expect((await state(page)).stars === 3, 'second stamp tap cancels without charging a star');
  await touchAt(points.stamp);
  await touchAt(portrait);
  expect((await state(page)).stars === 2 && await cue() === 'wrong',
    'a chosen wrong accusation explains the lost star');
  await page.goto(url.replace('level=1', 'level=3'));
  await see(page, 'menu');
  await page.locator('#play').evaluate(button => button.click());
  await scrub(page, 1);
  expect(await cue() === 'shutter', 'the missing frame cues the claim instead');
  await page.goto(url.replace('level=1', 'level=22'));
  await see(page, 'menu');
  await page.locator('#play').evaluate(button => button.click());
  await scrub(page, createCase({ level: 22, seed }).blackoutBeat);
  expect(await cue() === 'blackout', 'blackout cues its visual sound evidence');
  // The music bed makes its own notes, so one can land inside the touch and read as an extra tone (nightly 2026-12-05):
  // the bed is switched off for this count (the kit's device-wide Music setting) and back on after it.
  const music = await page.evaluate(() => { const was = localStorage.getItem('kit:music'); localStorage.setItem('kit:music', '0'); return was; });
  await page.waitForTimeout(1500); // a beat at 62 bpm is about 1 s: notes already scheduled have sounded
  await page.evaluate(() => {
    window.testTones = 0;
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function (...args) {
      window.testTones++;
      return create.apply(this, args);
    };
  });
  const current = await state(page);
  await touchAt(current.points.clock.ticks[current.frame]);
  expect(await page.evaluate(() => !window.testTones), 'an unchanged clock mark has no extra tone');
  await page.evaluate(was => { if (was === null) localStorage.removeItem('kit:music'); else localStorage.setItem('kit:music', was); }, music);
  const regular = new URL(url);
  regular.searchParams.delete('seed');
  await page.goto(regular.href);
  await see(page, 'menu');
  await page.locator('#play').evaluate(button => button.click());
  const buttons = (await state(page)).points;
  for (const id of [0, 1, 3]) {
    await touchAt(buttons.stamp);
    // The result buttons can move with localized content. Observe a stray
    // compatibility click even when the final portrait no longer covers one.
    if (id === 3) {
      await delay(1200);
      await page.evaluate(() => {
        window.lossTapClicked = false;
        document.addEventListener('click', () => { window.lossTapClicked = true; }, { capture: true, once: true });
      });
    }
    await touchAt(buttons.suspects[id]);
  }
  await delay(1100); // the last wrong stamp's fall plays for 750 ms before the card (2026-11-29)
  expect((await state(page)).screen === 'done' && await page.locator('#resultArt').isVisible(),
    'releasing the third accusation leaves the loss visible');
  expect(!await page.evaluate(() => window.lossTapClicked), 'the final tap dispatches no compatibility click');
  assert.deepEqual(failures, [], 'cold-play regressions');
  // That loss moved case 1 to a retry variant. The campaign run that follows
  // starts from an empty save, as it did before losses were recorded.
  await page.evaluate(() => localStorage.removeItem('alibi-save'));
}

async function runCampaign(page, profile, url) {
  if (!shotsOnly) await page.addInitScript(() => {
    const Audio = window.AudioContext || window.webkitAudioContext;
    window.audioStarts = 0;
    window.AudioContext = new Proxy(Audio, {
      construct(target, args) {
        window.audioStarts++;
        return Reflect.construct(target, args);
      },
    });
  });
  await page.goto(url);
  await see(page, 'menu');
  await checkFit(page);
  assert.ok(await page.locator('#menu .lab-notice').isVisible(), 'recording notice visible on menu');
  assert.ok(await page.locator('#hardDaily').isDisabled(), 'Hard Daily starts locked');
  await shot(page, profile, 'menu');

  await press(page, '#play');
  await see(page, 'play');
  const opening = await state(page);
  assert.equal(opening.level, 1);
  assert.equal(opening.stars, 3);
  assert.equal(opening.paused, false);
  await checkFit(page);
  await shot(page, profile, 'opening');
  const last = opening.points.clock.ticks.length - 1;
  const wrong = opening.points.suspects.map((_, id) => id).filter(id => id !== campaign.culprit);
  const final = await scrub(page, last);
  assert.equal(final.frame, last, 'clock advances');
  assert.notEqual(final.time, opening.time, 'the replay changes time when scrubbed');
  assert.notDeepEqual(final.points.actors, opening.points.actors, 'scene changes with replay');
  const st = await scrub(page, campaign.incident);
  const suspect = st.points.suspects[wrong[0]];
  await touch(page, [['pointerdown', suspect], ['pointerup', suspect]]);
  assert.equal((await state(page)).selected, wrong[0], 'portrait tap opens its alibi');
  await shot(page, profile, 'replay');

  if (!shotsOnly) {
    await press(page, '#pause');
    await see(page, 'paused');
    assert.equal((await state(page)).paused, true);
    assert.ok(await page.locator('#paused .lab-toggle').isVisible(), 'recording toggle visible on pause');
    await scrub(page, 0);
    assert.equal((await state(page)).time, st.time, 'clock stays put while paused');
    await press(page, '#resume');
    await see(page, 'play');
    assert.equal((await state(page)).paused, false);
    assert.equal((await scrub(page, 0)).frame, 0, 'clock rewinds on resume');

    assert.equal((await accuse(page, wrong[0], 'pointercancel')).stars, 3,
      'interrupted stamp costs no star');
    assert.equal((await accuse(page, wrong[0])).stars, 2, 'wrong accusation takes a star');
    assert.equal((await state(page)).screen, 'play', 'wrong accusation with stars left continues');
    await hold(page, suspect);
    await scrub(page, last);
    const interrupted = await state(page);
    await page.reload();
    assert.equal((await state(page)).screen, 'paused', 'reload offers to resume the interrupted investigation');
    await press(page, '#options [data-setting="look"] [aria-pressed="true"]');
    assert.equal(await page.evaluate(() => window.audioStarts), 0, 'a settings click cannot start the audio on restored Pause');
    await press(page, '#resume');
    assert.equal(await page.evaluate(() => window.audioStarts), 1, 'Resume unlocks audio');
    const restored = await state(page);
    for (const field of ['frame', 'selected', 'notes', 'notebook', 'stars']) {
      assert.deepEqual(restored[field], interrupted[field], `reload restores ${field}`);
    }
    assert.equal((await accuse(page, wrong[0])).stars, 2, 'reload preserves rejected suspects');
    await scrub(page, 0);
  }

  await accuseInScene(page, campaign.culprit);
  await see(page, 'reveal');
  await page.waitForFunction(() => window.alibiState().revealStage === 2);
  await delay(300);
  await shot(page, profile, 'reveal');
  await see(page, 'done');
  assert.equal((await state(page)).outcome, 'solved');
  await shot(page, profile, 'solved');
  if (shotsOnly) return;

  const saved = await page.evaluate(() => localStorage.getItem('alibi-save'));
  assert.ok(saved && JSON.parse(saved), 'game wrote its save blob');
  // 2026-12-22: a solve also stamps the gallery, in a key of its own. The save stays one blob in its old format.
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)
    .filter(key => key.startsWith('alibi') && /^[{\[]/.test(localStorage.getItem(key))).sort()),
  ['alibi-gallery', 'alibi-save'], 'one game save blob, and the gallery beside it');
  await page.reload();
  await see(page, 'menu');
  assert.equal(await page.evaluate(() => localStorage.getItem('alibi-save')), saved, 'save survived reload');

  const campaignUrl = new URL(url);
  campaignUrl.searchParams.delete('level');
  await page.goto(campaignUrl.href);
  await see(page, 'menu');
  await press(page, '#play');
  await see(page, 'play');
  const losing = await state(page);
  assert.equal(losing.level, 2, 'Play opened the unlocked case from the save');
  const losingCase = createCase({ seed, level: losing.level });
  const mismatches = losing.points.suspects.map((_, id) => id).filter(id => id !== losingCase.culprit);
  for (const [index, suspectId] of mismatches.slice(0, 3).entries()) {
    assert.equal((await accuse(page, suspectId)).stars, 2 - index, 'each wrong costs one star');
  }
  await see(page, 'done');
  assert.equal((await state(page)).outcome, 'wrong', 'zero stars ends case');
  assert.ok(await page.locator('#share').isHidden(), 'lost run has no share score');
  await press(page, '#again');
  await see(page, 'play');
  assert.equal((await state(page)).stars, 3, 'retry starts with three stars');
  assert.equal((await state(page)).variant, 1, 'retry after a loss deals a fresh variant');
  await page.reload();
  await see(page, 'paused');
  assert.equal((await state(page)).variant, 1, 'a reload during a retry keeps its variant');
  await press(page, '#toMenu');
  await see(page, 'menu');
  await press(page, '#play');
  await see(page, 'play');
  const again = await state(page);
  assert.ok(again.level === 2 && again.variant === 1, 'Menu then Play does not bring back the revealed case');
  await press(page, '#pause');
  await press(page, '#toMenu');
  await see(page, 'menu');
}

async function runNotebook(page, profile, url) {
  await page.goto(url.replace('level=1', 'level=8'));
  await press(page, '#play');
  await see(page, 'play');
  const opening = await state(page);
  const from = opening.points.clock.ticks[2];
  const to = opening.points.clock.ticks[3];
  await touch(page, [['pointerdown', from], ['pointermove', { x: (from.x + to.x) / 2, y: from.y }]]);
  const middle = await state(page);
  assert.ok(Math.abs(middle.time - 2.5) < 1e-9, 'scrub retains fractional time while held');
  await touch(page, [['pointerup', to]]);
  const final = await state(page);
  const start = await scrub(page, 2);
  const intermediate = middle.points.actors.find(sample => {
    const a = start.points.actors.find(actor => actor.id === sample.id);
    const b = final.points.actors.find(actor => actor.id === sample.id);
    return Math.hypot(a.x - sample.x, a.y - sample.y) > 1 && Math.hypot(b.x - sample.x, b.y - sample.y) > 1;
  });
  assert.ok(intermediate, 'a suspect walks through an intermediate position');

  await touch(page, [['pointerdown', start.points.suspects[0]], ['pointercancel', start.points.suspects[0]]]);
  assert.deepEqual((await state(page)).notes, [], 'cancelled hold has no effect');
  await hold(page, start.points.suspects[0]);
  let st = await state(page);
  const replay = createCase({ level: 8, seed });
  const room = observe(replay, 2).actors.find(actor => actor.portrait === 0).room;
  assert.deepEqual(st.notes[0], { id: 0, room, beat: 2, claim: false }, 'hold records a visible room and mark');
  assert.equal(st.selected, null, 'hold does not toggle the alibi');
  await hold(page, st.points.suspects[0]);
  assert.equal((await state(page)).notes.length, 1, 'duplicate pins use one slot');
  await hold(page, st.points.suspects[1]);
  await hold(page, st.points.suspects[2]);
  await hold(page, st.points.suspects[3]);
  st = await state(page);
  assert.equal(st.notes.length, 3, 'notebook holds three notes');
  await shot(page, profile, 'notebook');
  await tap(page, st.points.notes[1].remove);
  assert.deepEqual((await state(page)).notes.map(note => note.id), [0, 2], 'a pin can be removed');
  await scrub(page, 4);
  await tap(page, (await state(page)).points.notes[0]);
  st = await state(page);
  assert.equal(st.frame, 2, 'pin returns to its captured clock mark');
  assert.equal(st.notebook, false);

  await press(page, '#pause');
  await press(page, '#toMenu');
  await press(page, '#play');
  await see(page, 'play');
  assert.deepEqual((await state(page)).notes, [], 'a new run clears the notebook');
  await accuse(page, replay.culprit);
  await see(page, 'reveal');
  await press(page, '#skipReveal');
  await see(page, 'done');
  await press(page, '#endMenu');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('alibi-save')).level), 2,
    'out-of-order test case does not advance the campaign');
}

// The self-filling notebook (beads lab-7cmf): the setting and its default, what a page may hold, the comparison
// marks, the sound legend, a reload, and that a run with it scores as a run with Hints on Always does.
async function runAutoNotebook(page, profile, url, records) {
  const openLevel = async level => {
    await page.goto(url.replace('level=1', `level=${level}`));
    await press(page, '#play');
    await see(page, 'play');
    await pauseForRender(page);
    return shownCase(page);
  };
  // A page is written once the replay has rested on a mark for some drawn frames.
  const written = beat => page.waitForFunction(mark => window.alibiState().book.pages.includes(mark), beat, { timeout: 10000 });
  const frames = count => page.evaluate(n => new Promise(done => { const step = () => (n-- > 0 ? requestAnimationFrame(step) : done()); step(); }), count);
  const visitAll = async c => { for (let beat = 1; beat < c.beatCount; beat++) { await scrub(page, beat); await written(beat); } };
  const reloadPaused = async () => {
    await page.reload();
    // A reload on a busy machine can take longer than `see` waits.
    await page.waitForFunction(() => window.alibiState?.().screen === 'paused', null, { timeout: 20000 });
  };
  // Rewrites the notebook's reload record as the page goes away, after the game has written it.
  const tamper = change => page.evaluate(body => addEventListener('pagehide', () => {
    const book = JSON.parse(sessionStorage.getItem('alibi-book'));
    new Function('book', body)(book);
    sessionStorage.setItem('alibi-book', JSON.stringify(book));
  }), change);

  const pick = async id => { if ((await state(page)).selected !== id) await tap(page, (await state(page)).points.suspects[id]); await pauseForRender(page); };
  const toggleBook = async () => { await tap(page, (await state(page)).points.notebook); await pauseForRender(page); return state(page); };
  await page.goto(url);
  await page.evaluate(() => localStorage.removeItem('alibi:set:notebook'));
  const en = await page.evaluate(async () => (await import('/alibi/words.js')).tables.en);

  // The sound legend does not wait for the setting: it shows on a dark mark while no alibi card is open.
  let c = await openLevel(22);
  let st = await scrub(page, c.blackoutBeat);
  assert.equal(st.options.notebook, 'manual', 'the notebook setting starts on manual');
  assert.equal(st.book.auto, false);
  assert.equal(st.book.legend, true, 'a dark mark shows whose sound is whose');
  await pick(0);
  assert.equal((await state(page)).book.legend, false, 'the alibi card takes the legend place');
  await pick(1);
  await tap(page, (await state(page)).points.suspects[1]);
  st = await scrub(page, c.blackoutBeat - 1);
  assert.equal(st.selected, null);
  assert.equal(st.book.legend, false, 'a lit mark has no sound legend');
  await press(page, '#pause');
  await press(page, '#toMenu');

  // Manual stays as it was: a hold pins, and the reload checkpoint keeps its fields.
  c = await openLevel(16);
  await hold(page, (await state(page)).points.suspects[0]);
  st = await state(page);
  assert.equal(st.notes.length, 1, 'manual: a held portrait still pins a note');
  assert.equal(st.book.open, false);
  // One rule for both notebooks: a notebook input puts the stamp down. Here a pin opens the manual notebook,
  // Enter takes up the stamp beside it, and deleting the note puts it down, so the next portrait tap only picks.
  await page.keyboard.press('2');
  await page.keyboard.press('Shift+N');
  await page.keyboard.press('Enter');
  if (!(await state(page)).book.armed) await page.keyboard.press('Enter'); // the first Enter may go to the alibi's time
  st = await state(page);
  assert.equal(st.book.armed, true, 'manual: Enter takes up the stamp');
  assert.equal(st.notebook, true, 'manual: beside the open notebook');
  const pinned = st.notes.length;
  await tap(page, st.points.notes[0].remove);
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.notes.length, pinned - 1, 'manual: the note is deleted');
  assert.equal(st.book.armed, false, 'manual: deleting a note puts the stamp down');
  await tap(page, st.points.suspects[2]);
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.outcome, null, 'manual: the tap after it accuses no one');
  assert.equal(st.stars, 3);
  if (st.notebook) await page.keyboard.press('n');
  const saved = await page.evaluate(() => { dispatchEvent(new Event('pagehide')); return sessionStorage.getItem('alibi-save'); });
  assert.deepEqual(Object.keys(JSON.parse(saved)), ['version', 'seed', 'level', 'variant', 'daily', 'hard', 'day', 'frame', 'selected',
    'rejected', 'notes', 'notebook', 'seen', 'scrolled', 'elapsed'], 'the reload checkpoint keeps its fields');
  if ((await state(page)).screen !== 'paused') await press(page, '#pause');
  await press(page, '#options [data-setting="notebook"] [data-value="auto"]');
  assert.equal(await page.evaluate(() => localStorage.getItem('alibi:set:notebook')), 'auto', 'the setting is kept under its own key');
  await press(page, '#resume');
  await see(page, 'play');
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.book.auto, true);
  assert.equal(st.notebook, false, 'changing the setting shuts the open notebook');

  // A page exists only for a mark the replay rested on, and holds only what the camera showed there.
  await written(0);
  st = await state(page);
  assert.deepEqual(st.book.pages, [0], 'only the opening mark is written at first');
  // One slow drag from mark 0 to mark 4 that sits exactly on each mark between for several drawn frames, and
  // holds still on mark 2 for longer than a rest takes: the clock is held, so none of them is written.
  const ticks = st.points.clock.ticks;
  await touch(page, [['pointerdown', ticks[0]]]);
  for (const beat of [1, 2, 3]) {
    await touch(page, [['pointermove', ticks[beat]]]);
    await frames(beat === 2 ? 40 : 6);
    assert.equal((await state(page)).frame, beat, 'the drag shows each mark on its way');
  }
  await touch(page, [['pointermove', ticks[4]], ['pointerup', ticks[4]]]);
  await written(4);
  st = await state(page);
  assert.deepEqual(st.book.pages, [0, 4], 'marks a drag passes over, drawn but not rested on, are not written');
  // Opening the book while the clock is held lets the clock go at the last mark the replay rested on, so the
  // house line never speaks a mark the book calls unseen.
  const houseAt4 = await page.locator('#house').textContent();
  await touch(page, [['pointerdown', ticks[4]], ['pointermove', ticks[5]]]);
  await frames(6);
  assert.equal((await state(page)).frame, 5, 'the held clock shows mark 5');
  assert.equal(await page.locator('#house').textContent(), houseAt4, 'a mark under a held clock is not spoken');
  await page.keyboard.press('n');
  await touch(page, [['pointerup', ticks[5]]]);
  await frames(30);
  st = await state(page);
  assert.equal(st.book.open, true);
  assert.equal(st.frame, 4, 'opening the book lets the clock go at the last rested mark');
  assert.equal(st.book.page, 4);
  assert.deepEqual(st.book.pages, [0, 4], 'nothing is written under the book');
  assert.equal(await page.locator('#house').textContent(), houseAt4, 'and the house line stays on the rested mark');
  await page.keyboard.press('n');
  await pauseForRender(page);
  // A mark reached and covered in the same tick was never drawn: it is not written.
  await page.evaluate(() => {
    for (const key of ['ArrowRight', 'n']) dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
  await frames(30);
  st = await state(page);
  assert.equal(st.frame, 5);
  assert.equal(st.book.open, true);
  assert.deepEqual(st.book.pages, [0, 4], 'a mark covered in the tick it was reached is not written');
  await page.keyboard.press('n');
  await pauseForRender(page);
  await visitAll(c);
  st = await state(page);
  assert.deepEqual(st.book.pages, Array.from({ length: c.beatCount }, (_, beat) => beat));
  const maskOn = c.frames.findIndex(frame => frame.some(actor => actor.mask !== null));
  for (const [key, tokens] of Object.entries(st.book.entries)) {
    const camera = observe(c, Number(key));
    assert.equal(tokens.length, camera.actors.length + camera.sounds.length + camera.heard.length, `mark ${key}: one entry for each thing in view`);
    assert.deepEqual(tokens.filter(token => token.kind === 'face').map(token => token.id).sort(),
      camera.actors.filter(actor => actor.portrait !== null).map(actor => actor.portrait).sort(), `mark ${key}: faces are the unmasked suspects`);
    for (const token of tokens) {
      if (token.kind === 'mask') assert.equal(token.id !== null, Number(key) === maskOn, `mark ${key}: a mask has a name only where the scene tagged it`);
    }
  }
  assert.deepEqual(st.book.entries[c.shutterBeat], [], 'the shutter mark is an empty page');
  assert.ok(Object.values(st.book.entries).flat().some(token => token.kind === 'mask' && token.id === null), 'this case has untagged masks');
  assert.ok(st.book.entries[maskOn].some(token => token.kind === 'mask' && token.id !== null), 'the mask-on page kept the drawn tags');

  // A hold pins nothing in auto; the book opens on the mark in view and the arrows turn pages, not the replay.
  await hold(page, st.points.suspects[0]);
  st = await state(page);
  assert.equal(st.notes.length, 1, 'auto: a hold adds no pinned note');
  st = await toggleBook();
  assert.equal(st.book.open, true);
  assert.equal(st.book.page, st.frame);
  assert.match(st.book.said, /Notebook, page \d+ of \d+\. House at /, 'the open page is spoken');
  await page.keyboard.press('ArrowLeft');
  st = await state(page);
  assert.equal(st.book.page, st.frame - 1, 'Left turns back a page');
  assert.equal(st.frame, c.beatCount - 1, 'and the replay stays where it was');
  // With the timeline focused the arrows still cannot move the replay under the open book, so the house line
  // never speaks a mark the player cannot see.
  const spoken = await page.locator('#house').textContent();
  await page.locator('#timeline').focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.frame, c.beatCount - 1, 'the focused timeline does not move the replay under the book');
  assert.equal(await page.locator('#house').textContent(), spoken, 'and nothing unseen is spoken');
  assert.equal(st.book.open, true);
  // The same moves as real buttons: 44 px, named, for a screen reader's activation.
  const named = name => page.locator('#board').getByRole('button', { name, exact: true });
  for (const name of ['Notebook', 'Previous page', 'Next page']) {
    assert.equal(await named(name).count(), 1, `a button named ${name}`);
    const box = await named(name).boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, `${name} is at least 44 px`);
  }
  assert.equal(await named('Notebook').getAttribute('aria-expanded'), 'true');
  const turned = st.book.page;
  await named('Next page').evaluate(button => button.click());
  assert.equal((await state(page)).book.page, turned + 1, 'the Next page button turns the page');
  await named('Previous page').evaluate(button => button.click());
  await named('Previous page').evaluate(button => button.click());
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.book.page, turned - 1, 'the Previous page button turns back');
  const go = page.locator('#bookTime');
  assert.match(await go.getAttribute('aria-label'), /^Go to \d+:\d\d in the replay and close the notebook$/);
  await go.evaluate(button => button.click());
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.book.open, false, 'the time button shuts the book');
  assert.equal(st.frame, turned - 1, 'and takes the replay to the page');
  assert.equal(await named('Previous page').count(), 0, 'a shut book has no page buttons');
  await named('Notebook').evaluate(button => button.click());
  st = await state(page);
  assert.equal(st.book.open, true, 'the Notebook button opens the book');
  await named('Notebook').evaluate(button => button.click());
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.book.said, '', 'a shut notebook says nothing');

  // The tags on a page are the ones drawn when it was written: a reload reads them back and never works them out
  // again. Here the kept record loses its tags on the way out, and the page comes back without names.
  await tamper(`for (const entry of book.seen) for (const token of entry[1]) if (token.kind === 'mask') token.id = null;`);
  await reloadPaused();
  st = await state(page);
  assert.equal(st.book.pages.length, c.beatCount, 'the pages came back');
  assert.ok(st.book.entries[maskOn].every(token => token.kind !== 'mask' || token.id === null), 'with the tags that were kept, not today\'s rule');
  // The spoken page is the kept page too: with no kept name it names no masked suspect.
  await press(page, '#resume');
  await see(page, 'play');
  await scrub(page, maskOn);
  await toggleBook();
  st = await state(page);
  assert.equal(st.book.page, maskOn);
  for (const person of c.cast) if (c.frames[maskOn][person.id].mask !== null) {
    assert.ok(!st.book.said.includes(en[person.species]), 'spoken: a mask without a kept name has no name');
  }
  await toggleBook();

  // A covered house is never written down: an alibi tapped over the open book turns the page only.
  c = await openLevel(9);
  await written(0);
  const liar = c.culprit;
  const honest = c.cast.find(person => person.id !== liar && person.claim.beat !== 0 && person.claim.beat !== c.shutterBeat).id;
  await pick(honest);
  await toggleBook();
  st = await state(page);
  assert.equal(st.selected, honest, 'the alibi stays beside the open book');
  assert.notEqual(await page.locator('#statement').textContent(), '', 'and its spoken line stays');
  await tap(page, st.points.claim[0]);
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.book.page, c.cast[honest].claim.beat, 'the alibi turns the book to its time');
  assert.equal(st.frame, 0, 'the replay does not move under the book');
  await frames(30);
  st = await state(page);
  assert.deepEqual(st.book.pages, [0], 'so nothing new is written');
  assert.equal(st.book.compare, null, 'and a page that is not written marks nothing');
  assert.equal(await page.locator('#playGuide').getAttribute('data-cue'), 'bookUnseen');
  await tap(page, st.book.points.title);
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.book.open, false, 'the time on the page shuts the book');
  assert.equal(st.frame, c.cast[honest].claim.beat, 'and takes the replay there');
  await written(c.cast[honest].claim.beat);
  assert.deepEqual((await state(page)).book.pages, [0, c.cast[honest].claim.beat]);

  // The comparison marks the same two things for the liar and for a truthful suspect, in the same words.
  await visitAll(c);
  await scrub(page, 0);
  await toggleBook();
  // Each suspect is checked the same way: the spoken page with the suspect picked is exactly the page's own
  // words plus two plain facts built here from the case, and the drawn marks are one row and one suspect in one
  // colour. Any extra word or mark for the liar fails the equality.
  const drawn = {};
  for (const id of [honest, liar]) {
    await pick(id);
    await tap(page, (await state(page)).points.claim[0]);
    await pauseForRender(page);
    st = await state(page);
    assert.equal(st.book.open, true, 'picking a suspect keeps the book open');
    assert.deepEqual(Object.keys(st.book.compare), ['room', 'own']);
    assert.equal(st.book.compare.room, c.cast[id].claim.room, 'the marked row is the room the alibi names');
    assert.equal(st.book.compare.own.length, 1, 'and the suspect is marked once, where the camera had them');
    const actual = c.frames[st.book.page][id].room;
    assert.equal(st.book.entries[st.book.page][st.book.compare.own[0]].room, actual);
    // `corners` is recorded inside the corner-drawing call itself, with the colour it stroked in: taking the
    // call away, or giving it another colour for one suspect, fails here.
    assert.deepEqual(st.book.drawn.rows, [{ group: c.cast[id].claim.room, colour: '#8e5562' }], 'drawn: one marked row, the alibi room');
    assert.deepEqual(st.book.drawn.corners, [{ token: st.book.compare.own[0], colour: '#8e5562', strokes: 4 }], 'drawn: one marked suspect');
    assert.equal(st.book.drawn.page, st.book.page);
    drawn[id] = [...st.book.drawn.rows, ...st.book.drawn.corners].map(item => item.colour);
    const withSuspect = st.book.said;
    await tap(page, st.points.suspects[id]);
    await pauseForRender(page);
    st = await state(page);
    assert.equal(st.selected, null);
    assert.equal(st.book.open, true);
    assert.deepEqual(st.book.drawn, { page: st.book.page, rows: [], corners: [] }, 'no suspect picked: nothing marked');
    const species = en[c.cast[id].species];
    assert.equal(withSuspect, `${st.book.said} Alibi: ${en['room' + c.cast[id].claim.room]}. Notebook: ${species}, ${en['room' + actual]}.`,
      'spoken: the page, then the two facts, and nothing else');
  }
  assert.equal(drawn[liar].length, 2);
  assert.equal(new Set([...drawn[liar], ...drawn[honest]]).size, 1, 'one colour for every mark');
  assert.deepEqual(drawn[liar], drawn[honest], 'the liar and a truthful suspect are drawn with the same marks');

  // Accuse is never armed beside the open book: Enter takes up the stamp and shuts the book; opening it again or
  // turning a page puts the stamp down, and a portrait tapped beside the open book only picks that suspect.
  await pick(honest);
  await page.keyboard.press('Enter');
  st = await state(page);
  assert.equal(st.book.armed, true);
  assert.equal(st.book.open, false, 'taking up the stamp shuts the book');
  await toggleBook();
  await tap(page, (await state(page)).book.points.prev);
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.book.open, true);
  assert.equal(st.book.armed, false, 'the open book has no armed stamp');
  const other = c.cast.find(person => person.id !== honest && person.id !== liar).id;
  await tap(page, st.points.suspects[other]);
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.selected, other, 'a portrait beside the open book is picked');
  assert.equal(st.stars, 3, 'and never accused');
  assert.equal(st.outcome, null);
  // A notebook input also ends a press already in progress: stamp up, a portrait pressed, N twice, then the
  // release. The book is shut again and the release accuses no one.
  await toggleBook();
  await pick(honest);
  await page.keyboard.press('Enter');
  if (!(await state(page)).book.armed) await page.keyboard.press('Enter'); // the first Enter may go to the alibi's time
  assert.equal((await state(page)).book.armed, true);
  await touch(page, [['pointerdown', st.points.suspects[honest]]]);
  await page.keyboard.press('n');
  await page.keyboard.press('n');
  await touch(page, [['pointerup', st.points.suspects[honest]]]);
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.book.open, false);
  assert.equal(st.book.armed, false, 'N puts the stamp down');
  assert.equal(st.outcome, null, 'and the release after it accuses no one');
  assert.equal(st.stars, 3);
  await toggleBook();
  await shot(page, profile, 'notebook-auto');
  await toggleBook();

  // Floors: a dark mark that gives only floors is written by floor, with no room.
  c = await openLevel(23);
  await visitAll(c);
  st = await state(page);
  assert.ok(st.book.entries[c.blackoutBeat].length === c.cast.length && st.book.entries[c.blackoutBeat].every(token =>
    token.kind === 'sound' && [0, 1].includes(token.floor) && !('room' in token)), 'a floors page has sounds by floor only');
  await pick(0);
  await toggleBook();
  await tap(page, (await state(page)).points.claim[0]);
  await pauseForRender(page);
  st = await state(page);
  assert.deepEqual(Object.keys(st.book.compare), ['floor', 'own'], 'a floors page marks the floor of the alibi room');
  await toggleBook();

  // A reload keeps the written pages (its own sessionStorage key beside the checkpoint).
  const before = (await state(page)).book.pages;
  await reloadPaused();
  assert.deepEqual((await state(page)).book.pages, before, 'a reload keeps the written pages');
  // Pages that say they belong to another case are thrown away, whatever the checkpoint holds.
  for (const change of [`book.case.level = 22;`, `book.case.variant = 1;`, `book.case.daily = true;`, `book.case.seed = 7;`, `delete book.case;`]) {
    await press(page, '#resume');
    await see(page, 'play');
    await written((await state(page)).frame);
    await tamper(change);
    await reloadPaused();
    assert.deepEqual((await state(page)).book.pages, [], `pages for another case are not read: ${change}`);
  }
  // No final lab record arrived for a run resumed after a reload (cause not confirmed; kit/lab.js keeps a run dark when
  // its notice was not shown), so the scored run starts from the menu.
  await press(page, '#toMenu');
  await press(page, '#play');
  await see(page, 'play');
  await toggleBook();
  await toggleBook();

  // Scoring follows the game's other help (Hints: Always): the run counts, and the lab record says which notebook.
  await accuse(page, c.culprit);
  // The reveal ends by itself after 2.7 s; on a busy machine a tap on Skip can arrive after it.
  await page.waitForFunction(() => ['reveal', 'done'].includes(window.alibiState().screen), null, { timeout: 5000 });
  await page.evaluate(() => document.querySelector('#skipReveal').click());
  await see(page, 'done');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('alibi-save')).stars[23]), 3, 'a solve with the self-filling notebook keeps its stars');
  await press(page, '#endMenu');
  const deadline = Date.now() + 20000;
  const sent = () => records.find(record => record.kind === 'run' && record.data.start?.notebook === 'auto' && record.data.outcome === 'solved');
  while (!sent() && Date.now() < deadline) await delay(30);
  assert.ok(sent(), 'the run start records notebook: auto');
  assert.ok(sent().data.summary.book >= 1, 'and the summary counts how often the book was opened');
  assert.ok(records.some(record => record.kind === 'run' && record.data.start?.notebook === 'manual' && !('book' in record.data.summary)),
    'a run on the default records notebook: manual and no book count');
  await page.evaluate(() => localStorage.removeItem('alibi:set:notebook'));
}

async function runDaily(page, profile) {
  await page.clock.setFixedTime(new Date('2026-11-24T12:00:00Z'));
  await page.reload();
  await see(page, 'menu');
  await press(page, '#daily');
  await see(page, 'play');
  const first = await state(page);
  assert.equal(first.daily, true);
  assert.equal(first.day, '2026-11-24');
  const expected = dailyCase(first.day);
  assert.equal(first.points.suspects.length, expected.cast.length, 'daily cast matches the day seed');
  await checkFit(page);
  await delay(1150);
  // Enter on a focused Pause pauses; it never accuses the suspect in view (keyboard: the window handler leaves controls alone).
  await page.keyboard.press('1'); await page.focus('#pause'); await page.keyboard.press('Enter');
  await see(page, 'paused');
  assert.equal((await state(page)).stars, first.stars, 'Enter on Pause costs no star');
  await press(page, '#resume'); await see(page, 'play');
  // 2026-12-14 playtest (lab-h8jp): a number pressed twice keeps its suspect; Enter goes to the alibi's time before it accuses.
  { await page.keyboard.press('1'); await delay(120);
    assert.equal((await state(page)).selected, 0, 'pressing the selected suspect\'s number again keeps the selection');
    const before = await state(page);
    assert.equal(await page.getAttribute('#playGuide', 'data-cue'), 'jump', 'the guide says to go to the alibi\'s time (this fixed day opens away from it)');
    await page.keyboard.press('Enter'); await delay(500);
    const after = await state(page);
    assert.notEqual(after.frame, before.frame, 'Enter goes to the alibi\'s time');
    assert.equal(after.stars, before.stars, 'Enter before the alibi time is in view costs no star');
    await page.keyboard.press('Enter'); await delay(200);
    assert.equal((await state(page)).stars, before.stars, 'one Enter at the alibi time takes up the stamp and accuses nobody');
    await page.keyboard.press('1'); await delay(120); // puts the stamp down
    assert.equal(after.screen, 'play', 'and accuses no one');
    assert.equal(after.selected, 0); }
  await accuse(page, expected.culprit);
  await see(page, 'reveal');
  await press(page, '#skipReveal');
  await see(page, 'done');
  const end = await state(page);
  assert.equal(end.outcome, 'solved');
  assert.equal(end.streak, 1, 'daily solve starts the streak');
  assert.ok(end.solvedSeconds >= 1, 'share time includes active play');

  await press(page, '#share');
  assert.ok(await page.locator('#closeShare').isVisible(), 'share card opens');
  assert.match(await page.locator('#shareArt').getAttribute('aria-label'), /^Alibi · Daily\. November 24, 2026\. 3 stars\. Time 0:\d\d\.$/);
  const png = await page.locator('#shareArt').evaluate(canvas => canvas.toDataURL());
  assert.ok(png.startsWith('data:image/png;base64,') && png.length > 1000, 'share preview exports PNG pixels');
  await shot(page, profile, 'daily-share');
  await press(page, '#closeShare');
  await page.reload();
  await see(page, 'menu');
  assert.equal((await state(page)).streak, 1, 'daily streak survived reload');
  await press(page, '#daily');
  await see(page, 'play');
  assert.equal((await state(page)).day, first.day);
  await accuse(page, expected.culprit);
  await see(page, 'reveal');
  await press(page, '#skipReveal');
  await see(page, 'done');
  assert.equal((await state(page)).streak, 1, 'replaying today does not increment the streak');

  for (const [day, streak] of [['2026-11-25', 2], ['2026-11-27', 1]]) {
    await page.clock.setFixedTime(new Date(day + 'T12:00:00Z'));
    await page.reload();
    await see(page, 'menu');
    await press(page, '#daily');
    await see(page, 'play');
    assert.equal((await state(page)).day, day);
    await accuse(page, dailyCase(day).culprit);
    await see(page, 'reveal');
    await press(page, '#skipReveal');
    await see(page, 'done');
    assert.equal((await state(page)).streak, streak, `daily streak after ${day}`);
  }
}

async function runHardDaily(page, profile, url) {
  await page.clock.setFixedTime(new Date('2026-11-28T12:00:00Z'));
  const campaign = new URL(url);
  campaign.searchParams.delete('level');
  await page.evaluate(() => localStorage.setItem('alibi-save', JSON.stringify({
    level: 14, stars: { 1: 3 }, sound: false, daily: { last: '2026-11-27', streak: 2, best: 2 },
  })));
  await page.goto(campaign.href);
  await see(page, 'menu');
  assert.ok(await page.locator('#hardDaily').isDisabled(), 'legacy save at case 14 has not finished chapter 2');
  await press(page, '#openCalendar');
  const marker = (date, label) => page.locator(`#calendarGrid [data-day="${date}"]`, { hasText: label });
  assert.equal(await marker('2026-11-26', '✦').count(), 1, 'legacy streak implies the preceding date');
  await press(page, '#calendarMenu');
  await press(page, '#play');
  await see(page, 'play');
  assert.equal((await state(page)).level, 14);
  await accuse(page, createCase({ seed, level: 14 }).culprit);
  await see(page, 'reveal');
  await press(page, '#skipReveal');
  // 2026-11-29: the thin legacy chapter II keeps chapter III shut, but solving
  // case 14 still opens the Hard Daily.
  assert.match(await page.locator('#goal').innerText(), /^The next chapter opens at ★18\./, 'thin legacy chapter shows the gate');
  assert.equal(await page.locator('#next').innerText(), 'Cases');
  await press(page, '#endMenu');
  assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('alibi-save')))).level, 14, 'the gate keeps the level');
  assert.equal(await page.locator('#hardDaily').isDisabled(), false, 'solving case 14 opens the Hard Daily');
  await press(page, '#hardDaily');
  await see(page, 'play');
  let st = await state(page);
  assert.equal(st.hard, true);
  assert.equal(st.points.clock.ticks.length, 12);
  const c = dailyCase(st.day, true);
  await scrub(page, c.blackoutBeat);
  assert.deepEqual((await state(page)).points.actors, [], 'blackout shows only sound evidence');
  await shot(page, profile, 'hard-blackout');
  await delay(1050);
  await accuse(page, c.culprit);
  await see(page, 'reveal');
  await press(page, '#skipReveal');
  await press(page, '#share');
  assert.match(await page.locator('#shareArt').getAttribute('aria-label'), /Hard Daily/);
  await shot(page, profile, 'hard-share');
  await press(page, '#closeShare');
  await press(page, '#endMenu');
  await press(page, '#openCalendar');
  assert.equal(await marker('2026-11-28', '◆').count(), 1, 'Hard Daily gets its own calendar mark');
  await shot(page, profile, 'calendar');
  const profileState = await page.evaluate(() => JSON.parse(localStorage.getItem('alibi-save')));
  assert.equal(profileState.sound, false, 'legacy sound setting survives save');
  assert.equal(profileState.hardDaily.streak, 1);
  assert.equal(profileState.daily.streak, 2, 'hard and standard streaks are independent');

  await page.evaluate(() => localStorage.setItem('alibi-save', JSON.stringify({ level: 21, stars: { 21: 3 } })));
  await page.reload();
  await see(page, 'menu');
  await press(page, '#play');
  st = await state(page);
  assert.equal(st.level, 22, 'completed legacy campaign opens its first new case');
}

async function runAdvanced(page, profile, url) {
  for (const [level, name, frame] of [[3, 'shutter', 1], [8, 'bakery', 4], [15, 'ship', 5], [22, 'greenhouse', 4]]) {
    await page.goto(url.replace('level=1', `level=${level}`));
    await press(page, '#play');
    await see(page, 'play');
    await checkFit(page);
    await scrub(page, frame);
    await shot(page, profile, name);
  }
}

// Count canvas fills and strokes per style in the last complete frame, so a
// check can see which training marks a case draws.
function countDraws() {
  let now = {};
  let hands = [];
  let last = -1;
  window.alibiDraws = {};
  window.alibiHands = [];
  const frame = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => frame(time => {
    if (time !== last) {
      window.alibiDraws = now;
      window.alibiHands = hands;
      now = {};
      hands = [];
      last = time;
    }
    callback(time);
  });
  const proto = CanvasRenderingContext2D.prototype;
  for (const kind of ['fill', 'stroke']) {
    const original = proto[kind];
    proto[kind] = function (...args) {
      const key = kind === 'fill' ? `fill|${this.fillStyle}` : `stroke|${this.strokeStyle}|${this.lineWidth}`;
      now[key] = (now[key] || 0) + 1;
      // The ghost hand's fingertip, in CSS pixels (art.js draws it at -1,-3).
      if (kind === 'fill' && this.fillStyle === '#fff0cc') {
        const m = this.getTransform();
        const box = this.canvas.getBoundingClientRect();
        const scale = box.width / this.canvas.width;
        hands.push({ x: box.left + (m.a * -1 + m.c * -3 + m.e) * scale, y: box.top + (m.b * -1 + m.d * -3 + m.f) * scale });
      }
      return original.apply(this, args);
    };
  }
}

async function draws(page, key) {
  await pauseForRender(page);
  await pauseForRender(page);
  return page.evaluate(([kind, color, width]) => {
    const probe = document.createElement('canvas').getContext('2d');
    probe.fillStyle = color;
    const style = probe.fillStyle;
    // Canvas stores line widths as 32-bit floats.
    return Object.entries(window.alibiDraws).filter(([drawn]) => {
      const [k, s, w] = drawn.split('|');
      return k === kind && s === style && (kind === 'fill' || Math.abs(w - width) < .001);
    }).reduce((sum, [, n]) => sum + n, 0);
  }, key);
}

// Training marks retire after their lesson: the circle on the chosen suspect
// after chapter I, the sound bracket after the blackout lesson. Picture tags
// name the animal under each mask in the mask lesson only.
// The practice case (note #245): reached from the menu, one move a step, nothing
// saved or lost, and the time of every mark painted under the line.
async function checkPractice(page, url) {
  await page.goto(url);
  await see(page, 'menu');
  const saved = () => page.evaluate(() => localStorage.getItem('alibi-save'));
  const before = await saved();
  const at = async step => {
    await page.waitForFunction(wanted => window.alibiState().step === wanted, step, { timeout: 5000 });
    return state(page);
  };
  await press(page, '#learn');
  let st = await at(0);
  await accuse(page, 1);
  assert.equal((await state(page)).screen, 'play', 'nobody can be accused before the last step');
  const painted = await page.evaluate(() => new Promise(done => {
    const proto = CanvasRenderingContext2D.prototype;
    const original = proto.fillText;
    const drawn = [];
    proto.fillText = function (value, ...args) { drawn.push(value); return original.call(this, value, ...args); };
    requestAnimationFrame(() => requestAnimationFrame(() => { proto.fillText = original; done(drawn); }));
  }));
  for (const time of ['7:00', '7:05', '7:10', '7:15', '7:20']) assert.ok(painted.includes(time), `${time} stands under the line`);
  await press(page, '#coachOk');
  st = await at(1);
  await scrub(page, 4);
  st = await at(2);
  await tap(page, st.points.suspects[0]);
  st = await at(3);
  await tap(page, st.points.claim[0]);
  assert.equal((await at(4)).frame, 2, 'the alibi jumps to its time');
  await press(page, '#coachOk');
  st = await at(5);
  await tap(page, st.points.suspects[1]);
  await at(6);
  await press(page, '#coachOk');
  st = await at(7);
  for (const id of [0, 2, 0, 2]) await accuse(page, id);
  st = await state(page);
  assert.deepEqual([st.screen, st.stars], ['play', 3], 'wrong accusations cost nothing in practice');
  await page.reload();
  assert.equal((await state(page)).screen, 'menu', 'a reload does not resume practice as a case');
  await press(page, '#learn');
  await press(page, '#coachOk');
  await scrub(page, 4);
  st = await at(2);
  await tap(page, st.points.suspects[0]);
  st = await at(3);
  await tap(page, st.points.claim[0]);
  await at(4);
  await press(page, '#coachOk');
  st = await at(5);
  await tap(page, st.points.suspects[1]);
  await at(6);
  await press(page, '#coachOk');
  await at(7);
  await accuse(page, 1);
  await see(page, 'reveal');
  await press(page, '#skipReveal');
  await see(page, 'done');
  assert.equal(await saved(), before, 'practice saves nothing');
  // Practice by keys: Enter is OK while a step waits for OK, and the stamp stays down (2026-12-23 playtest).
  await page.reload();
  await press(page, '#learn');
  await at(0);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Enter');
  await at(1);
  // The coach keeps the step's text one frame behind the step itself.
  await page.waitForFunction(() => /right arrow/.test(document.querySelector('#coachText').textContent), null, { timeout: 8000 }); // the coach names keys to a keyboard player
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await at(2);
  await page.keyboard.press('1');
  await at(3);
  await page.keyboard.press('Enter');
  await at(4);
  await page.keyboard.press('Enter');
  assert.equal((await at(5)).book.armed, false, 'Enter on OK does not take up the stamp');
  await page.keyboard.press('2');
  await at(6);
  // Held down: the second press is a key repeat.
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  assert.equal((await at(7)).book.armed, false, 'one Enter goes on or takes up the stamp, never both');
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).book.armed, true);
  await page.keyboard.press('Enter');
  await see(page, 'reveal');
  await press(page, '#next');
  st = await state(page);
  assert.deepEqual([st.screen, st.step, st.level], ['play', null, 1], 'Play after practice starts the campaign');
}

async function checkGuides(page, url) {
  await page.addInitScript(countDraws);
  const open = async level => {
    await page.goto(url.replace('level=1', `level=${level}`));
    await see(page, 'menu');
    await page.locator('#play').evaluate(button => button.click());
    await see(page, 'play');
  };
  const choose = async id => tap(page, (await state(page)).points.suspects[id]);
  const halo = ['fill', '#fff0bb50'];
  const tag = ['fill', '#fff4e0'];
  const cream = ['stroke', '#fff1ce', 2.1];
  await open(1);
  await choose(1);
  assert.ok(await draws(page, halo) > 0, 'chapter I circles the chosen suspect in the scene');
  const { points } = await state(page);
  const mark = points.claim[0].beat;
  const from = points.clock.ticks[mark - 1];
  const tick = points.clock.ticks[mark];
  const midway = { x: from.x + (tick.x - from.x) * .51, y: tick.y };
  for (const stop of ['pointercancel', 'lostpointercapture', 'pause']) {
    await touch(page, [['pointerdown', from], ['pointermove', midway]]);
    await pauseForRender(page);
    assert.equal(await page.locator('#playGuide').getAttribute('data-cue'), 'settle', 'comparison waits until the clock settles');
    if (stop === 'pause') {
      await page.keyboard.press('p');
      await see(page, 'paused');
      await press(page, '#resume');
    } else await touch(page, [[stop, midway]]);
    assert.equal((await state(page)).time, mark, `${stop} settles at the displayed mark`);
  }
  await open(16);
  await choose(1);
  assert.equal(await draws(page, halo), 0, 'chapter III leaves the chosen suspect unmarked in the scene');
  // Second cold play: after the lesson the mask-on mark (4) keeps its tags,
  // because a cold player lost a star guessing who put on which mask. The
  // exchange mark (6) is tagged in the lesson only. This replaced "case 16
  // shows no tags at mark 4".
  for (const [level, onMark, exchange] of [[15, true, true], [16, true, false]]) {
    await open(level);
    for (const [beat, shown] of [[3, onMark], [5, exchange]]) {
      await scrub(page, beat);
      const tags = await draws(page, tag);
      assert.equal(tags > 0, shown, `case ${level} mask tags at mark ${beat + 1}`);
      const house = await page.textContent('#house');
      const c = createCase({ seed, level });
      for (const person of c.cast) {
        if (c.frames[beat][person.id].mask === null) continue;
        assert.equal(house.toLowerCase().includes(person.species), shown, `case ${level} speaks only the visible mask tags`);
      }
    }
    await scrub(page, 4);
    assert.equal(await draws(page, tag), 0, `case ${level} has no mask tags between mask changes`);
  }
  await open(36);
  await scrub(page, createCase({ seed, level: 36 }).blackoutBeat + 1);
  assert.equal(await draws(page, tag), 0, 'case 36 does not identify masks after the blackout');
  // A player who has not reached the mask lesson meets masks first in the
  // Daily, so the Daily also tags the exchange until the campaign teaches it.
  // A returning player's Daily tags the mask-on mark only (this replaced "no
  // tags at mark 4 for a player at case 20").
  // bots.mjs asserts that every Daily puts its masks on at mark 4.
  for (const [level, exchange] of [[5, true], [20, false]]) {
    await page.evaluate(level => localStorage.setItem('alibi-save', JSON.stringify({ level, campaignVersion: 2, stars: {} })), level);
    await page.goto(url.replace('level=1', 'level=0'));
    await see(page, 'menu');
    await press(page, '#daily');
    await see(page, 'play');
    await scrub(page, 3);
    assert.ok(await draws(page, tag) > 0, `Daily mask tags at mark 4 for a player at case ${level}`);
    await scrub(page, 5);
    assert.equal(await draws(page, tag) > 0, exchange, `Daily exchange tags for a player at case ${level}`);
  }
  // After a miss, the hand points only at a suspect not yet inspected. With
  // every face seen, a hand on a portrait read as "accuse this one" and walked
  // a cold player into a loss, so no portrait hand is drawn.
  const ring = ['fill', '#fff1ce18'];
  for (const [inspectAll, want] of [[false, true], [true, false]]) {
    await open(16);
    const c16 = createCase({ seed, level: 16 });
    const innocent = c16.cast.filter(person => person.id !== c16.culprit);
    if (inspectAll) for (const person of c16.cast) await choose(person.id);
    else await choose(innocent[1].id);
    await accuse(page, innocent[0].id);
    await delay(900);
    assert.equal((await state(page)).stars, 2, 'the miss cost a star');
    assert.equal(await draws(page, ring) > 0, want,
      `after a miss with ${inspectAll ? 'every' : 'one'} suspect inspected, a portrait hand is ${want ? '' : 'not '}drawn`);
  }
  // Case 23 became the floor-sound lesson, which brackets the floor sound, so
  // the case without the bracket is now case 24.
  const bracket = {};
  for (const level of [22, 24]) {
    await open(level);
    await scrub(page, createCase({ level }).blackoutBeat);
    const before = await draws(page, cream);
    await choose(0);
    bracket[level] = await draws(page, cream) - before;
  }
  assert.equal(bracket[22] - bracket[24], 4, `the sound bracket shows in the blackout lesson only: ${JSON.stringify(bracket)}`);
  // Second cold play: in the blackout and floor lessons the ghost finger sat on
  // the portrait's sound symbol, the symbol being taught. Its tip must now stay
  // off every portrait's sound strip.
  for (const level of [22, 23]) {
    await open(level);
    await scrub(page, createCase({ level }).blackoutBeat);
    await draws(page, tag);
    const { suspects } = (await state(page)).points;
    const tips = await page.evaluate(() => window.alibiHands);
    assert.ok(tips.length > 0, `case ${level} blackout shows the ghost finger`);
    for (const tip of tips) {
      const covered = suspects.some(s => Math.abs(tip.x - s.x) <= 12 && tip.y >= s.y + 7 && tip.y <= s.y + 23);
      assert.ok(!covered, `case ${level}: the ghost finger covers a sound symbol at ${tip.x.toFixed(0)},${tip.y.toFixed(0)}`);
    }
  }
}

async function checkBoardControls(page, url) {
  await page.goto(url.replace('level=1', 'level=12'));
  await see(page, 'menu');
  const key = async (name, control, key) => {
    try {
      await control.press(key, { timeout: 5000 });
      await pauseForRender(page);
    } catch (error) { throw new Error(name, { cause: error }); }
  };
  await key('open case 12', page.locator('#play'), 'Enter');
  const board = page.getByRole('group', { name: /Evening replay/ });
  const button = name => board.getByRole('button', { name, exact: true });
  const c = await shownCase(page);
  for (const { species } of c.cast) {
    const name = species[0].toUpperCase() + species.slice(1);
    assert.equal(await button(name).count(), 1, `portrait named ${name}`);
  }
  // Seed 391. The cat gives two times in the plant room.
  await key('inspect cat', button('Cat'), 'Enter');
  assert.match(await page.textContent('#statement'), /Cat.*7:15.*Plant room.*7:20.*Plant room/);
  await key('visit second mark', button('Go to 7:20, Plant room'), 'Space');
  const clock = board.getByRole('slider', { name: 'Timeline' });
  assert.equal(await clock.getAttribute('aria-valuetext'), '7:20');
  await key('rewind one mark', clock, 'ArrowLeft');
  assert.equal(await clock.getAttribute('aria-valuetext'), '7:15');
  assert.match(await page.textContent('#house'), /7:15.*Plant room[^.]*Cat/);
  await key('pause the case', page.locator('#pause'), 'Enter');
  assert.equal(await board.count(), 0, 'no board controls behind Pause');
  await key('resume the case', page.locator('#resume'), 'Enter');
  await key('arm Accuse', button('Accuse'), 'Enter');
  await key('tab to first portrait', button('Cancel'), 'Tab');
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Accuse, Cat');
  assert.equal((await state(page)).stars, 3, 'arming and tabbing cost nothing');
  await key('accuse frog', button('Accuse, Frog'), 'Enter');
  assert.equal((await state(page)).screen, 'reveal');
  assert.equal(await board.count(), 0, 'no board controls during the reveal');
  await key('show the solved case', page.locator('#skipReveal'), 'Enter');
  assert.equal(await page.getAttribute('#resultArt', 'aria-label'),
    'At 7:20, Frog was in the Art room but claimed to be in the Library. 3 stars.',
    'the solved picture describes the false second mark and the stars');
}

// The items left open by the middle and late game audit: the claimed-room
// outline retires after case 7, two-mark alibis, floor sounds, the carrier
// trail, a loupe for close timeline marks and larger, distinct room signs.
// Runs after checkGuides on the same page, so canvas draws are counted.
async function checkOpenItems(page, url) {
  const outline = ['stroke', '#fff5cb', 3.1];
  const goldRoom = ['fill', '#382b43'];
  const gold = ['stroke', '#f7be69', 2.1];
  const band = ['fill', '#3d2f4dd8'];
  const open = async (level, save) => {
    if (save) await page.evaluate(level => localStorage.setItem('alibi-save', JSON.stringify({ level, campaignVersion: 2, stars: {} })), save);
    await page.goto(level ? url.replace('level=1', `level=${level}`) : url.replace('level=1', 'level=0'));
    await see(page, 'menu');
    return page;
  };
  const play = async selector => {
    await page.locator(selector).evaluate(button => button.click());
    await see(page, 'play');
  };
  const choose = async id => tap(page, (await state(page)).points.suspects[id]);
  // Choose a suspect and go to the time of their alibi.
  const compareAt = async (c, id) => {
    await choose(id);
    await scrub(page, c.cast[id].claim.beat);
    return draws(page, outline);
  };

  // 1. The outline is a teaching aid in chapter I only. Case 7 shows it for
  // the first comparison and shrinks it onto the room sign; then it is gone.
  for (const [level, shown] of [[4, true], [8, false], [20, false]]) {
    await open(level);
    await play('#play');
    const count = await compareAt(createCase({ seed, level }), 0);
    assert.equal(count > 0, shown, `case ${level} draws the claimed-room outline: ${count}`);
  }
  await open(7);
  await play('#play');
  const lesson = createCase({ seed, level: 7 });
  assert.ok(await compareAt(lesson, 0) > 0, 'case 7 shows the outline on the first comparison');
  await choose(0);
  const other = lesson.cast.findIndex(person => person.id !== 0 && person.claim.beat === lesson.cast[0].claim.beat);
  assert.equal(await compareAt(lesson, other < 0 ? 1 : other), 0, 'case 7 shows no outline on later comparisons');
  await open(0, 20);
  await play('#hardDaily');
  let st = await state(page);
  const hardDay = dailyCase(st.day, true);
  assert.equal(await compareAt(hardDay, 0), 0, 'Hard Daily draws no claimed-room outline');
  await scrub(page, hardDay.blackoutBeat + 1);
  assert.equal(await draws(page, ['fill', '#fff4e0']), 0, 'Hard Daily does not identify masks after the blackout');
  await open(22);
  await play('#play');
  const blackout = createCase({ seed, level: 22 });
  await scrub(page, blackout.blackoutBeat);
  await choose(blackout.cast.findIndex(person => person.claim.beat === blackout.blackoutBeat));
  assert.equal(await draws(page, goldRoom), 0, 'the blackout no longer lights the claimed room');

  // 4. Two-mark alibis: both marks are on the card and each one jumps.
  await open(12);
  await play('#play');
  await choose(0);
  st = await state(page);
  assert.equal(st.points.claim.length, 2, 'case 12 alibi names two times');
  for (const mark of [...st.points.claim].reverse()) {
    await tap(page, mark);
    await pauseForRender(page);
    assert.equal((await state(page)).frame, mark.beat, `tapping the alibi mark at ${mark.beat} jumps there`);
  }
  assert.equal(await page.locator('#playGuide').getAttribute('data-cue'), 'compareSign', 'both marks visited');
  await open(12);
  await play('#play');
  await choose(0);
  await tap(page, (await state(page)).points.claim[0]);
  await pauseForRender(page);
  assert.equal(await page.locator('#playGuide').getAttribute('data-cue'), 'secondMark', 'one mark visited asks for the other');
  await pauseForRender(page);
  assert.deepEqual(await page.evaluate(() => window.alibiHands), [], 'no hand covers the second time');

  // 4. Floor sounds: the floors lesson shows sound bands per floor.
  for (const [level, shown] of [[22, false], [23, true], [26, true]]) {
    await open(level);
    await play('#play');
    await scrub(page, createCase({ seed, level }).blackoutBeat);
    assert.equal(await draws(page, band) > 0, shown, `case ${level} sorts blackout sounds by floor`);
    assert.ok((await state(page)).words, 'the blackout explains the sound symbols');
    const heard = await page.textContent('#house');
    if (shown) {
      assert.match(heard, /Upper floor|Lower floor/);
      assert.doesNotMatch(heard, /Kitchen|room|Library/i, 'a floor sound never names a room');
    }
  }

  // 3. The carrier trail: in the lesson and in a Hard Daily before it, the
  // mark before the hand-off frames the carrier's room.
  const trail = async () => {
    const c = createCase({ seed, level: 29 });
    await scrub(page, c.carryBeat);
    await scrub(page, c.trail.beat);
    return draws(page, gold);
  };
  await open(29);
  await play('#play');
  const lessonTrail = await trail();
  await open(30);
  await play('#play');
  const laterTrail = await trail();
  assert.ok(lessonTrail > laterTrail, `case 29 marks the carrier trail: ${lessonTrail} vs ${laterTrail}`);
  assert.ok((await state(page)).trailBack, 'going back from the hand-off is recorded');

  // 5. Close timeline marks: a tap opens a strip of large marks; one tap on
  // the neighbour fixes a near miss.
  await open(0, 20);
  await play('#hardDaily');
  st = await state(page);
  const ticks = st.points.clock.ticks;
  assert.ok(ticks[1].x - ticks[0].x < 30, 'Hard Daily marks are closer than a thumb');
  await tap(page, ticks[5]);
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.frame, 5);
  assert.ok(st.points.loupe?.length === 5, 'a tap on close marks opens the loupe');
  for (const mark of st.points.loupe) assert.ok(mark.w >= 44 && mark.h >= 44, `loupe mark ${mark.beat} is ${mark.w}×${mark.h}`);
  const gaps = st.points.loupe.slice(1).map((mark, i) => mark.x - st.points.loupe[i].x);
  assert.ok(Math.min(...gaps) >= 48, `loupe marks are ${Math.min(...gaps)} px apart`);
  await tap(page, st.points.loupe.find(mark => mark.beat === 6));
  await pauseForRender(page);
  st = await state(page);
  assert.equal(st.frame, 6, 'the loupe corrects a tap to the neighbouring mark');
  assert.ok(st.loupeOpen, 'the loupe stays open for another correction');

  // 5. Room signs are large enough and the studio and lounge signs differ.
  for (const sign of st.points.signs) assert.ok(sign.size >= 28, `room sign is ${sign.size} px`);
  const glyphs = await page.evaluate(async () => {
    const { place } = await import('./art.js');
    const grid = (room, site) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 12;
      const g = cv.getContext('2d');
      place(g, 6, 6, 12, room, site);
      const d = g.getImageData(0, 0, 12, 12).data;
      const v = [];
      for (let i = 0; i < d.length; i += 4) v.push(.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]);
      return v;
    };
    // Mean grey difference of 12 px silhouettes, which is what a glance keeps.
    return [0, 1, 2, 3].map(site => {
      const s = [0, 1, 2, 3, 4, 5].map(room => grid(room, site));
      const dist = (a, b) => s[a].reduce((sum, v, i) => sum + Math.abs(v - s[b][i]), 0) / s[a].length;
      let closest = Infinity;
      for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) closest = Math.min(closest, dist(a, b));
      return { studioLounge: dist(1, 3), closest };
    });
  });
  for (const [site, { studioLounge, closest }] of glyphs.entries()) {
    assert.ok(studioLounge >= 25, `site ${site}: studio and lounge signs differ by ${studioLounge.toFixed(1)}`);
    assert.ok(closest >= 15, `site ${site}: the closest two room signs differ by ${closest.toFixed(1)}`);
  }
}

// WCAG relative-luminance contrast of two computed CSS colors.
function contrast(a, b) {
  const lum = color => {
    const [r, g, b] = color.match(/[\d.]+/g).slice(0, 3).map(v => {
      const c = v / 255;
      return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    });
    return .2126 * r + .7152 * g + .0722 * b;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + .05) / (lo + .05);
}

// The long goal is visible: star totals in the picker and on each campaign
// result, a line at each chapter end, and a finale after the last case.
async function checkProgress(page, profile, url) {
  const campaign = new URL(url);
  campaign.searchParams.delete('level');
  const begin = async (level, stars) => {
    await page.goto(campaign.href);
    await page.evaluate(([level, stars]) => localStorage.setItem('alibi-save', JSON.stringify({
      level, campaignVersion: 2, stars, sound: false,
    })), [level, stars]);
    await page.reload();
    await see(page, 'menu');
  };
  const solve = async level => {
    await press(page, '#play');
    await see(page, 'play');
    assert.equal((await state(page)).level, level);
    await accuse(page, createCase({ seed, level }).culprit);
    await see(page, 'reveal');
    await press(page, '#skipReveal');
    await see(page, 'done');
    return page.locator('#goal').innerText();
  };

  await begin(36, { 1: 3, 2: 2, 36: 3 });
  // 2026-12-22: after the last case Play names the first case with a star to gain (it said "Case 36 of 36" for ever).
  assert.equal(await page.locator('#progress').innerText(), 'Case 2 · ★2', 'after the last case Play names a case with a star to gain');
  await press(page, '#pickCase');
  await see(page, 'cases');
  assert.equal(await page.locator('#caseStars').innerText(), 'Stars 8 of 108 · Rookie');
  const current = page.locator('#caseGrid button.primary');
  assert.equal(await current.locator('span').innerText(), '★★★');
  const [ink, paper] = await current.evaluate(button => [
    getComputedStyle(button.querySelector('span')).color, getComputedStyle(button).backgroundColor,
  ]);
  const ratio = contrast(ink, paper);
  assert.ok(ratio >= 4.5, `stars on the current case read at ${ratio.toFixed(2)}:1`);
  await shot(page, profile, 'picker-stars');
  await page.locator('#chapterTabs button').first().tap();
  for (const [index, label] of [[0, /3 stars/], [1, /2 stars/], [2, /unsolved/]]) {
    assert.match(await page.locator('#caseGrid button').nth(index).getAttribute('aria-label'), label);
  }
  await page.locator('#chapterTabs button').last().tap();
  await page.locator('#caseGrid button').last().tap();
  await see(page, 'play');
  await accuse(page, createCase({ seed, level: 36 }).culprit);
  await see(page, 'reveal');
  await press(page, '#skipReveal');
  await see(page, 'done');
  assert.match(await page.locator('#goal').innerText(), /All 36 cases solved\.[\s\S]*Stars 8 of 108/);
  await shot(page, profile, 'finale');

  // A tab checkpoint is rebuilt from seed and level. One that already rejected
  // the current liar (written before the liar changed) must not resume.
  const liar = createCase({ seed, level: 16 }).culprit;
  for (const [rejected, resumes] of [[[liar], false], [[(liar + 1) % 6], true]]) {
    await page.goto(url.replace('level=1', 'level=16'));
    await see(page, 'menu');
    // The game clears the checkpoint on leaving the menu; this listener runs after it.
    await page.evaluate(rejected => addEventListener('pagehide', () => sessionStorage.setItem('alibi-save', JSON.stringify({
      version: 1, seed: 391, level: 16, daily: false, hard: false, day: '2026-11-24', frame: 0, selected: null,
      rejected, notes: [], notebook: false, seen: [], scrolled: [], elapsed: 0,
    }))), rejected);
    await page.reload();
    await pauseForRender(page);
    assert.equal((await state(page)).screen !== 'menu', resumes, `checkpoint with rejected ${rejected} resumes: ${resumes}`);
  }

  // 2026-11-29: a chapter opens the next at two and a half stars a case (18 of 21).
  const full = (from, to, stars = 3) => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [from + i, stars]));
  await begin(7, full(1, 6));
  assert.match(await solve(7), /^Chapter 1 solved\.\s+Stars 21 of 108 · Constable$/);
  await begin(7, full(1, 6, 2));
  assert.match(await solve(7), /^The next chapter opens at ★18\. This one has ★15: replay a case for more\./, 'a thin chapter keeps the next shut');
  assert.equal(await page.locator('#next').innerText(), 'Cases', 'and Next opens the case picker');
  await press(page, '#next');
  await see(page, 'cases');
  assert.match(await page.locator('#caseStars').innerText(), /★18.*★15/, 'the picker says what the chapter needs');
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('alibi-save'))).level, 7, 'the campaign stays on case 7');
  await begin(14, full(8, 13));
  assert.match(await solve(14), /^Chapter 2 solved\. Hard Daily is open\.\s+Stars 21 of 108 · Constable$/);
  await begin(9, {});
  assert.equal(await solve(9), 'Stars 3 of 108 · Rookie', 'a mid-chapter case shows only the star total');
  // A lost case says what the loss cost, and its first solve scores one star.
  await begin(9, {});
  await press(page, '#play');
  await see(page, 'play');
  const lost = createCase({ seed, level: 9 });
  for (const id of lost.cast.map(p => p.id).filter(id => id !== lost.culprit).slice(0, 3)) await accuse(page, id);
  await see(page, 'done');
  assert.equal(await page.locator('#goal').innerText(), 'Next try: a new version of this case. Solving it scores ★1.');
  await press(page, '#again');
  await see(page, 'play');
  const again = await shownCase(page);
  await accuse(page, again.culprit);
  await see(page, 'reveal');
  await press(page, '#skipReveal');
  await see(page, 'done');
  assert.equal((await state(page)).stars, 1, 'the first solve after a loss scores one star');
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('alibi-save'))).stars[9], 1);
  // Leaving after a wrong stamp counts as a loss: the case comes back as a new draw worth one star.
  await begin(10, {});
  await press(page, '#play');
  await see(page, 'play');
  const left = createCase({ seed, level: 10 });
  await accuse(page, left.cast.find(p => p.id !== left.culprit).id);
  await press(page, '#pause');
  await press(page, '#toMenu');
  await see(page, 'menu');
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('alibi-save'))).retries[10], 1, 'leaving after a miss records the loss');
  await press(page, '#play');
  await see(page, 'play');
  assert.equal((await state(page)).variant, 1, 'and deals a fresh draw');
  await accuse(page, (await shownCase(page)).culprit);
  await see(page, 'reveal');
  await press(page, '#skipReveal');
  await see(page, 'done');
  assert.equal((await state(page)).stars, 1, 'which scores one star');

  await begin(14, {});
  await press(page, '#play');
  const largeCase = createCase({ seed, level: 14 });
  const wrong = largeCase.cast.map(person => person.id).filter(id => id !== largeCase.culprit);
  for (const id of [...wrong.slice(0, 2), wrong.at(-1)]) await accuse(page, id);
  await see(page, 'done');
  await page.locator('#endMenu').evaluate(button => button.click());
  await see(page, 'menu');
  await pauseForRender(page);
}

// The owl must read as an owl at the small portrait size (24 px at 3x): big
// front-facing eyes with a yellow iris around a large dark pupil, a beak, and
// no whiskers past the face. The same samples on every other portrait find
// none of these, so no other animal shares the owl's eyes.
async function checkPortraits(page, url) {
  await page.goto(url);
  await see(page, 'menu');
  const found = await page.evaluate(async () => {
    const { animal } = await import('/alibi/art.js');
    const unit = 24 / 40 * 3;
    const center = 36;
    const at = (data, x, y) => {
      const i = (Math.round(center + x * unit) + Math.round(center + (y + 2) * unit) * 72) * 4;
      const [r, g, b, a] = data.slice(i, i + 4);
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      return { a, lum: .3 * r + .59 * g + .11 * b, sat: max ? (max - min) / max : 0, yellow: r > 140 && g > 110 && b < g / 2 };
    };
    return Object.fromEntries(['rabbit', 'fox', 'bear', 'owl', 'frog', 'cat', 'mouse', 'hedgehog'].map(species => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 72;
      const g = canvas.getContext('2d');
      animal(g, center, center, 24 * 3, species, { head: true });
      const data = g.getImageData(0, 0, 72, 72).data;
      const eyes = [-1, 1].map(side => ({
        pupil: [[-1.6, 0], [1.6, 0], [0, 0], [0, 1.5]].every(([dx, dy]) => at(data, side * 5.8 + dx, -.5 + dy).lum < 90),
        iris: [[-3.6, 0], [3.6, 0], [0, -3.6], [0, 3.4]].filter(([dx, dy]) => at(data, side * 5.8 + dx, -.5 + dy).yellow).length >= 3,
      }));
      const beak = at(data, 0, 4.5);
      const whiskers = [-1, 1].some(side => [[15, 3.2], [14.5, 7.6]].some(([x, y]) => at(data, side * x, y).a > 128 && at(data, side * x, y).lum < 90));
      return [species, {
        bigEyes: eyes.every(eye => eye.pupil && eye.iris),
        beak: beak.sat > .5 && beak.lum > 90 && beak.lum < 200,
        whiskers,
      }];
    }));
  });
  for (const [species, look] of Object.entries(found)) {
    if (species === 'owl') {
      assert.ok(look.bigEyes && look.beak && !look.whiskers, `the owl reads as an owl at 24 px: ${JSON.stringify(look)}`);
    } else {
      assert.ok(!look.bigEyes, `${species} does not share the owl's big eyes`);
    }
  }
}

// The sound button keeps one line in both languages, sound on or off, with a
// Daily streak showing, so toggling it never moves the menu under the thumb.
async function checkSoundLabel(page, url) {
  const oneLine = async selector => page.locator(selector).evaluate(row => [...row.querySelectorAll('button')].map(button => {
    // Count text lines from the text's own boxes; icons are not lines.
    const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
    const tops = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const box of range.getClientRects()) {
        if (box.width && !tops.some(top => Math.abs(top - box.top) < box.height / 2)) tops.push(box.top);
      }
    }
    return { id: button.id, text: button.innerText.replace(/\n/g, ' / '), lines: tops.length,
      overflow: button.scrollWidth > button.clientWidth + 1 || row.scrollWidth > row.clientWidth + 1 };
  }));
  await page.goto(url);
  await see(page, 'menu');
  for (const language of ['tr', 'en']) {
    for (const streak of [12, 365]) {
      await page.evaluate(([streak]) => localStorage.setItem('alibi-save', JSON.stringify({
        level: 20, stars: { 1: 3 }, sound: true, daily: { last: new Date().toISOString().slice(0, 10), streak, best: 3 },
      })), [streak]);
      await page.goto(url.replace('lang=en', `lang=${language}`).replace('&level=1', ''));
      await see(page, 'menu');
      const tops = [];
      for (const sound of ['on', 'off', 'on']) {
        const row = await oneLine('#menu .row:has(#menuSound)');
        for (const button of row) {
          assert.ok(button.lines === 1 && !button.overflow,
            `${language}, sound ${sound}, streak ${streak}: menu button ${button.id} "${button.text}" keeps one line`);
        }
        tops.push(await page.locator('#menu .panel').evaluate(panel => Math.round(panel.getBoundingClientRect().top)));
        await press(page, '#menuSound');
      }
      assert.equal(new Set(tops).size, 1, `${language}, streak ${streak}: the menu panel stays put when sound toggles (${tops})`);
    }
    await press(page, '#play');
    await see(page, 'play');
    await press(page, '#pause');
    for (const sound of ['on', 'off']) {
      for (const button of await oneLine('#paused .row:has(#pauseSound)')) {
        assert.ok(button.lines === 1 && !button.overflow, `${language}, sound ${sound}: pause button ${button.id} "${button.text}" keeps one line`);
      }
      await press(page, '#pauseSound');
    }
  }
  await page.evaluate(() => localStorage.clear());
}

async function checkLanguages(page, profile, url) {
  const day = '2026-11-24';
  const date = new Date(`${day}T12:00:00Z`);
  await page.addInitScript(() => {
    localStorage.setItem('notes.k', 'check');
    window.drawnWords = {};
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (value, ...args) {
      const words = window.drawnWords[this.canvas.id] ??= new Set();
      words.add(String(value));
      return fillText.call(this, value, ...args);
    };
  });
  await page.goto(url.replace('lang=en', 'lang=tr') + '&hint=0');
  await see(page, 'menu');
  const { en, tr } = await page.evaluate(async () => (await import('/alibi/words.js')).tables);
  assert.deepEqual(Object.keys(tr).sort(), Object.keys(en).sort(), 'both languages have every key');
  for (const [key, value] of Object.entries(en)) {
    const fields = text => (text.match(/\{\w+\}/g) ?? []).sort();
    assert.ok(value.trim() && tr[key].trim(), `${key}: nonempty translations`);
    assert.deepEqual(fields(tr[key]), fields(value), `${key}: the same interpolation fields`);
  }
  const regexEscape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const foreign = Object.entries(en).flatMap(([key, value]) => {
    if (value === tr[key] || !/[a-z]{2,}/i.test(value.replace(/\{\w+\}/g, ''))) return [];
    const pattern = value.split(/\{\w+\}/).map(regexEscape).join('.+?');
    return [new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, 'iu')];
  });
  const capture = async (language, name) => {
    await pauseForRender(page);
    const { overflow, phrases, canvas, current } = await page.evaluate(() => {
      const overflow = [];
      const screen = window.alibiState().screen;
      const phrases = [document.title];
      const elements = [document.querySelector('#stage'), ...document.querySelectorAll('#stage *, #notes-button')];
      for (const el of elements) {
        const bounds = el.getBoundingClientRect();
        if (!el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
        if (el.getAttribute('aria-label')) phrases.push(el.getAttribute('aria-label'));
        if (el.title) phrases.push(el.title);
        const content = [...el.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join(' ').trim();
        if (content) phrases.push(content);
        if (el.matches('.sr-only') || !bounds.width || !bounds.height) continue;
        if (bounds.left < -.5 || bounds.top < -.5 || bounds.right > innerWidth + .5 || bounds.bottom > innerHeight + .5 ||
          (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)) overflow.push(el.id || el.className || el.tagName);
      }
      const canvas = [...(window.drawnWords.c ?? [])];
      if (screen === 'done') canvas.push(...(window.drawnWords.resultArt ?? []));
      if (screen === 'sharing') canvas.push(...(window.drawnWords.shareArt ?? []));
      window.drawnWords = {};
      return { overflow, phrases, canvas, current: document.documentElement.lang };
    });
    assert.equal(current, language, name);
    assert.deepEqual(overflow, [], `${language} ${name}: nothing clips or leaves the viewport`);
    if (language === 'tr') {
      const normalized = [...phrases, ...canvas].map(phrase => phrase.trim().replace(/\s+/g, ' '));
      assert.deepEqual(normalized.filter(phrase => foreign.some(pattern => pattern.test(phrase))), [], `${name}: no English DOM, canvas or accessible copy`);
    }
    if (wordsShots && profile !== 'pixel') {
      await page.screenshot({ path: join(wordsShots, `${profile}-${language}-${name}.png`), scale: 'css' });
    }
    return canvas;
  };
  const tapClaim = async () => {
    const { x, y } = await page.locator('#c').evaluate(canvas => {
      const box = canvas.getBoundingClientRect();
      const scale = Math.min(box.width / 360, box.height / 640);
      return { x: box.left + box.width / 2, y: box.top + (box.height - 640 * scale) / 2 + 85 * scale };
    });
    await page.touchscreen.tap(x, y);
  };

  assert.equal(await page.locator('#menuLanguage span').textContent(), 'EN', 'URL selects Turkish; the button offers English');
  assert.equal(await page.getAttribute('#menuLanguage', 'aria-label'), 'EN · English', 'named by the code it shows (kit/lang.js)');
  assert.equal(await page.locator('#notes-button').getAttribute('aria-label'), tr.notes);
  await press(page, '#menuLanguage');
  await page.reload();
  await see(page, 'menu');
  assert.equal(await page.locator('#menuLanguage span').textContent(), 'TR', 'menu choice survives reload after a URL override');
  await press(page, '#play');
  await press(page, '#pause');
  const before = await state(page);
  await press(page, '#pauseLanguage');
  assert.deepEqual(await state(page), before, 'switching language leaves the investigation paused and intact');
  await page.reload();
  await see(page, 'paused');
  assert.equal(await page.locator('#pauseLanguage span').textContent(), 'EN', 'pause choice survives reload');
  await press(page, '#toMenu');
  await press(page, '#menuLanguage');
  await page.clock.setFixedTime(date);

  for (const [language, table] of [['en', en], ['tr', tr]]) {
    for (const id of ['menuLanguage', 'pauseLanguage']) {
      if (id === 'pauseLanguage') { await press(page, '#play'); await press(page, '#pause'); }
      const box = await page.locator(`#${id}`).boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44, `${id} has a 44px target`);
      if (id === 'pauseLanguage') { await capture(language, 'pause'); await press(page, '#toMenu'); }
    }
    await capture(language, 'menu');
    await press(page, '#pickCase');
    await capture(language, 'cases');
    await press(page, '#caseMenu');
    await press(page, '#openCalendar');
    await capture(language, 'calendar');
    await press(page, '#calendarMenu');
    await press(page, '#play');
    const { points } = await state(page);
    // The first language's loss below moves case 1 to a retry variant.
    const opened = await shownCase(page);
    const innocent = opened.cast.find(person => person.id !== opened.culprit);
    // The question shows once: in the words line while it shows (cases 1 to 7), else on the canvas (2026-11-29).
    const painted = (await capture(language, 'first-level')).includes(table.objective);
    const worded = await page.evaluate(() => document.getElementById('playGuide').classList.contains('shown')
      && document.getElementById('playGuide').textContent);
    assert.ok(worded ? worded.startsWith(table.objective) && !painted : painted, 'the opening question shows once, in words or on the canvas');
    await tap(page, points.suspects[innocent.id]);
    await capture(language, 'alibi-time');
    await tapClaim();
    assert.equal((await state(page)).frame, innocent.claim.beat, 'tapping the highlighted claim visits its time');
    assert.ok((await capture(language, 'teaching')).includes('≠'), 'the comparison shows the general accusation rule');
    await tap(page, points.notebook);
    await capture(language, 'notebook-empty');
    await hold(page, points.suspects[innocent.id]);
    await capture(language, 'notebook-note');
    await tap(page, points.notebook);
    await tap(page, points.stamp);
    assert.ok((await capture(language, 'armed')).includes(table.cancel), 'armed stamp paints the localized cancel action');
    await tap(page, points.suspects[innocent.id]);
    assert.ok((await capture(language, 'wrong')).includes('='), 'wrong accusation shows a matching alibi');
    await accuse(page, opened.culprit);
    await see(page, 'reveal');
    await capture(language, 'reveal');
    await press(page, '#skipReveal');
    await capture(language, 'win');
    await press(page, '#again');
    const retried = await shownCase(page);
    for (const person of retried.cast.filter(person => person.id !== retried.culprit).slice(0, 3)) await accuse(page, person.id);
    assert.equal((await state(page)).outcome, 'wrong');
    await see(page, 'done'); // the last wrong stamp's fall plays before the card (2026-11-29)
    // The loss card now replays the liar's contradiction (≠) in place of the
    // last wrong accusation's matching alibi (=).
    assert.ok((await capture(language, 'loss')).includes('≠'), 'loss shows the liar’s same-time contradiction');
    await press(page, '#endMenu');

    await press(page, '#daily');
    await accuse(page, dailyCase(day).culprit);
    await see(page, 'reveal');
    await press(page, '#skipReveal');
    await press(page, '#share');
    const pngText = await capture(language, 'daily-share');
    assert.ok(pngText.includes(`${table.title} · ${table.daily}`), 'export draws the localized title');
    const localizedDate = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format(date);
    assert.ok(pngText.some(text => text.startsWith(localizedDate)), 'export draws the localized date');
    await press(page, '#closeShare');
    await press(page, '#endMenu');

    const advancedUrl = new URL(page.url());
    advancedUrl.searchParams.set('level', '3');
    await page.goto(advancedUrl.href);
    await press(page, '#play');
    await scrub(page, 1);
    await capture(language, 'shutter');
    await press(page, '#pause');
    await press(page, '#toMenu');
    await page.evaluate(() => {
      const profile = JSON.parse(localStorage.getItem('alibi-save'));
      localStorage.setItem('alibi-save', JSON.stringify({ ...profile, level: 15 }));
    });
    await page.reload();
    await press(page, '#hardDaily');
    const hardCase = dailyCase(day, true);
    await scrub(page, hardCase.blackoutBeat);
    const staggered = hardCase.cast.find(person => person.claim.beat !== hardCase.blackoutBeat);
    await tap(page, (await state(page)).points.suspects[staggered.id]);
    assert.ok(!(await capture(language, 'blackout')).includes('≠'), 'a different-time blackout does not teach accusation');
    await tapClaim();
    assert.equal((await state(page)).frame, staggered.claim.beat);
    await accuse(page, hardCase.culprit);
    await see(page, 'reveal');
    await press(page, '#skipReveal');
    await press(page, '#share');
    assert.ok((await capture(language, 'hard-share')).includes(`${table.title} · ${table.hardDaily}`));
    await press(page, '#closeShare');
    await press(page, '#endMenu');

    if (language === 'en') {
      await page.goto(url.replace('&lang=en', '') + '&hint=0');
      await see(page, 'menu');
      await press(page, '#menuLanguage');
      await page.evaluate(() => localStorage.removeItem('alibi-save'));
      await page.reload();
      await see(page, 'menu');
    }
  }
}

// ---- 2026-12-22 polish (lab/small-polish-b/PLAN-alibi.md). Each step names the finding it guards. Steps that
// reload or close the page use the real clock: page.clock removes the navigation entry a reload resume reads.
async function runPolish(browser, device, origin, profile) {
  const base = `${origin}/alibi/?seed=${seed}&labRunSource=agent&lang=en`;
  const full = (from, to, stars = 3) => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [from + i, stars]));
  const local = (page, key) => page.evaluate(key => localStorage.getItem(key), key);
  // The days are read once per attempt of a step (setDays). A step that fails while 00:00 UTC passes is run once
  // more on the new day, so the checks do not depend on when they run.
  let today, past, yesterday;
  const setDays = () => {
    today = dayKey();
    past = offsetDay(today, -9); // outside the streak the Daily step seeds
    yesterday = offsetDay(today, -1);
  };
  setDays();
  // A context with a save in the format the game writes, and whatever other keys a step wants.
  const within = async (name, fixture, body, again = true) => {
    if (polishStep && !name.includes(polishStep)) return;
    setDays();
    const startedOn = today;
    const { level = 36, stars = full(1, 36), retries = {}, daily, extra = {}, query = '', init = null } = typeof fixture === 'function' ? fixture() : fixture;
    const context = await browser.newContext(device);
    let retry = false;
    const errors = [];
    const records = [];
    try {
      await stubLab(context, origin, records, errors);
      await context.addInitScript(([save, extra]) => {
        if (localStorage.getItem('polish-seeded')) return;
        localStorage.setItem('polish-seeded', '1');
        localStorage.setItem('alibi-save', JSON.stringify(save));
        localStorage.setItem('alibi-practice', '1');
        for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value);
      }, [{ level, campaignVersion: 2, stars, retries, sound: false, ...(daily ? { daily } : {}) }, extra]);
      if (init) await context.addInitScript(init);
      const fresh = async () => {
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => { if (message.type() === 'error' && !/cancel a touchend/.test(message.text())) errors.push(message.text()); });
        await page.goto(base + query);
        await page.waitForFunction(() => window.alibiState);
        return page;
      };
      await body(await fresh(), { fresh, records, context });
      assert.deepEqual(errors, [], `${name}: browser errors`);
    } catch (error) {
      retry = again && dayKey() !== startedOn;
      if (!retry) {
        error.message = `${name}: ${error.message}`;
        throw error;
      }
    } finally {
      await context.close();
    }
    if (retry) await within(name, fixture, body, false);
  };
  // Waits are on the game's state, never on wall time: a slow runner draws few frames a second.
  const until = (page, test, arg, timeout = 30000) => page.waitForFunction(test, arg, { timeout });
  const play = async (page, selector = '#play') => { await press(page, selector); await see(page, 'play'); };
  // The reveal ends by itself; Skip only shortens it. A click that finds no Skip button any more is no failure.
  const solveNow = async page => {
    await accuse(page, (await shownCase(page)).culprit);
    await until(page, () => ['reveal', 'done'].includes(window.alibiState().screen));
    await page.evaluate(() => { if (window.alibiState().screen === 'reveal') document.getElementById('skipReveal')?.click(); });
    await until(page, () => window.alibiState().screen === 'done');
  };
  const miss = async page => {
    const c = await shownCase(page);
    const st = await state(page);
    const id = c.cast.find(person => person.id !== c.culprit && !st.rejected.includes(person.id)).id;
    await accuse(page, id);
    return id;
  };
  const pick = async (page, level) => {
    await press(page, '#pickCase');
    await see(page, 'cases');
    await page.locator('#chapterTabs button').nth(createCase({ level }).spec.chapter - 1).tap();
    await page.locator('#caseGrid button', { hasText: new RegExp(`^${level}(\\D|$)`) }).tap();
    await see(page, 'play');
  };

  // Finding 1: the time strip lay over the lower portraits and took their taps.
  await within('time strip', { level: 29, stars: full(1, 28) }, async page => {
    await play(page);
    let st = await state(page);
    await tap(page, st.points.clock.ticks[5]);
    await pauseForRender(page);
    st = await state(page);
    assert.ok(st.points.loupe?.length === 5 && st.frame === 5, 'a tap on close marks opens the strip');
    const scale = st.points.loupe[0].w / 52;
    for (const mark of st.points.loupe) for (const [id, suspect] of st.points.suspects.entries()) {
      const apart = Math.abs(mark.x - suspect.x) >= (mark.w + 56 * scale) / 2 || Math.abs(mark.y - suspect.y) >= (mark.h + 44 * scale) / 2;
      assert.ok(apart, `the strip's mark ${mark.beat} stays off portrait ${id}`);
    }
    await tap(page, st.points.suspects[5]);
    await pauseForRender(page);
    st = await state(page);
    assert.equal(st.selected, 5, 'with the strip open a tap on a lower portrait opens that alibi');
    assert.equal(st.frame, 5, 'and the clock stays where it was');
    await tap(page, st.points.clock.ticks[5]);
    await until(page, () => window.alibiState().loupeShown);
    const opened = Date.now();
    await until(page, () => !window.alibiState().loupeOpen);
    assert.ok(Date.now() - opened >= 2000, 'the strip stays about three seconds, and goes by itself');
    // A second tap before the strip has been painted is a tap on the timeline, not on a mark of the strip.
    await touch(page, [['pointerdown', st.points.clock.ticks[1]], ['pointerup', st.points.clock.ticks[1]], ['pointerdown', st.points.clock.ticks[1]], ['pointerup', st.points.clock.ticks[1]]]);
    assert.equal((await state(page)).frame, 1, 'a double tap on a mark stays on that mark');
    await scrub(page, 5);
    await until(page, () => !window.alibiState().loupeOpen);
    // Finding 9: the arrows at the ends of the timeline jumped to the first and last mark.
    st = await state(page);
    assert.equal(st.points.clock.ticks.length, 10);
    await tap(page, st.arrows[1]);
    await pauseForRender(page);
    assert.equal((await state(page)).frame, 6, '› steps one mark forward');
    assert.equal((await state(page)).loupeOpen, false, 'and opens no strip');
    await tap(page, st.arrows[0]);
    await pauseForRender(page);
    assert.equal((await state(page)).frame, 5, '‹ steps one mark back');
    await touch(page, gesture(st.arrows[0], st.points.clock.ticks[8]));
    await pauseForRender(page);
    assert.equal((await state(page)).frame, 8, 'a drag that starts on an arrow still scrubs');
    // A tap on an end mark, on its dot or on its time, is a tap on that mark, not on the arrow beside it.
    const [first, last] = [0, 9].map(beat => st.points.clock.ticks[beat]);
    for (const [end, beat, dx, dy] of [[first, 0, -6, 0], [first, 0, -1, 0], [first, 0, -12, 20], [last, 9, 1, 0], [last, 9, 6, 0], [last, 9, 12, 20]]) {
      await scrub(page, 5);
      await tap(page, { x: end.x + dx * scale, y: end.y + dy * scale });
      await pauseForRender(page);
      assert.equal((await state(page)).frame, beat, `a tap ${dx},${dy} from the centre of mark ${beat} goes to that mark`);
    }
    // Finding 12: "Hints: Early cases" pointed at the first portrait at once in every case.
    await shot(page, profile, 'polish-strip');
  });
  // How often the pointing hand is filled on the game canvas in one drawn frame, counted at the canvas itself.
  const handsDrawn = page => page.evaluate(async () => {
    const proto = CanvasRenderingContext2D.prototype;
    const fill = proto.fill;
    const frame = () => new Promise(requestAnimationFrame);
    let count = 0;
    await frame();
    proto.fill = function (...args) { if (this.canvas.id === 'c' && this.fillStyle === '#fff0cc') count++; return fill.apply(this, args); };
    await frame();
    await frame();
    proto.fill = fill;
    return count;
  });
  await within('pointing hand', { level: 21, stars: full(1, 20) }, async page => {
    await pick(page, 20);
    await delay(1000);
    assert.equal((await state(page)).handWaits, true, 'case 20, one second in: the hand waits');
    assert.equal(await handsDrawn(page), 0, 'and none is drawn');
    await shot(page, profile, 'polish-case20-1s');
    await press(page, '#pause');
    await press(page, '#options [data-setting="hints"] [data-value="always"]');
    await press(page, '#resume');
    assert.equal((await state(page)).handWaits, false, 'Hints: Always points at once');
    assert.ok(await handsDrawn(page) > 0, 'and the hand is drawn');
    await press(page, '#pause');
    await press(page, '#options [data-setting="hints"] [data-value="auto"]');
    await press(page, '#toMenu');
    await pick(page, 15);
    assert.equal((await state(page)).handWaits, false, 'a lesson case (15) keeps its hand at once');
  });

  // Finding 2: after the last case Play was a dead end.
  await within('ending', { stars: { ...full(1, 36), 12: 1 } }, async (page, { fresh }) => {
    assert.equal(await page.locator('#progress').innerText(), 'Case 12 · ★1', 'Play names the case with a star to gain');
    await play(page);
    assert.equal((await state(page)).level, 12, 'and opens it');
    await press(page, '#pause');
    await press(page, '#toMenu');
    await pick(page, 36);
    await solveNow(page);
    assert.ok(await page.locator('#endDaily').isVisible() && await page.locator('#endShift').isVisible(), 'the card after case 36 leads to the Daily and the Stakeout');
    assert.match(await page.locator('#runLine').innerText(), /One case still has stars to win\.[\s\S]*Next rank, Chief: Stakeout best \d+/, 'and says what is left and what the next rank needs');
    assert.equal(await page.locator('#next').innerText(), 'Case 12', 'Next goes to the case with a star to gain');
    await shot(page, profile, 'polish-ending');
    await page.evaluate(stars => localStorage.setItem('alibi-save', JSON.stringify({ level: 36, campaignVersion: 2, stars, sound: false })), full(1, 36));
    const all = await fresh();
    assert.equal(await all.locator('#progress').innerText(), 'Daily', 'with all 108 stars Play names the Daily');
    await play(all);
    assert.equal((await state(all)).daily, true, 'and opens it');
  });

  // Finding 6: working off a chapter gate gave no feedback.
  await within('gate feedback', { level: 14, stars: { ...full(1, 7), ...full(8, 13, 2), 12: 1, 14: 3 } }, async page => {
    assert.equal(await page.locator('#progress').innerText(), 'Case 12 · ★1', 'behind a shut gate Play names the case that helps most');
    await pick(page, 8);
    await solveNow(page);
    assert.match(await page.locator('#goal').innerText(), /★18\. This one has ★15/, 'a replay behind the gate shows what the chapter has and needs');
    assert.equal(await page.locator('#next').innerText(), 'Case 12');
    await press(page, '#next');
    await see(page, 'play');
    assert.equal((await state(page)).level, 12, 'and Next opens the chapter\'s weakest case, not case 9');
    // Idea E: the best time of a clean solve, in a key of its own.
    assert.ok(Number.isInteger(JSON.parse(await local(page, 'alibi-times'))[8]), 'a clean solve keeps its time');
    await press(page, '#pause');
    await press(page, '#toMenu');
    await press(page, '#pickCase');
    await see(page, 'cases');
    assert.match(await page.locator('#caseGrid button').first().getAttribute('aria-label'), /Best time \d+:\d\d/, 'the picker names it');
  });

  // Finding 7: closing the tab after a wrong stamp refunded it.
  await within('wrong stamp kept', { level: 29, stars: full(1, 28), extra: { 'alibi-casebook': '[1]', 'alibi-gallery': 'zz', 'alibi-times': '{"3":"a"}' } }, async (page, { fresh }) => {
    await play(page);
    const id = await miss(page);
    assert.equal((await state(page)).stars, 2);
    const saved = await local(page, 'alibi-save');
    await page.close();
    const second = await fresh();
    assert.equal(await local(second, 'alibi-save'), saved, 'loading a new tab charges nothing');
    await play(second);
    let st = await state(second);
    assert.equal(st.stars, 2, 'the new tab deals the case with the star still gone');
    assert.deepEqual(st.rejected, [id], 'and the stamped suspect still cleared');
    await second.reload();
    await see(second, 'paused');
    assert.equal((await state(second)).stars, 2, 'a reload resumes with two stars, as before');
    await press(second, '#resume');
    await solveNow(second);
    assert.equal(await local(second, 'alibi-pending'), null, 'the solve ends the record');
    assert.equal(JSON.parse(await local(second, 'alibi-save')).stars[29], 2);
    // A record that is not one is ignored.
    await second.evaluate(() => localStorage.setItem('alibi-pending', '{"30":{"seed":391,"variant":0,"rejected":[99,"x"]},"31":7,'));
    await press(second, '#next');
    await see(second, 'play');
    assert.equal((await state(second)).stars, 3, 'a broken record deals a fresh case');
  });

  // Finding 8: a Stakeout run died with the tab; findings 10 and 15: its card said little. Idea C: the gallery.
  await within('stakeout kept', { level: 20, stars: full(1, 19), extra: { 'alibi-shift-run': '{"n":-4,"lives":9}' } }, async (page, { fresh }) => {
    assert.doesNotMatch(await page.locator('#shift').innerText(), /lamp/, 'a record that is not a run is ignored');
    await play(page, '#shift');
    assert.equal((await state(page)).shift.n, 0, 'and a fresh run starts');
    // A run with nothing in it yet is not kept (kit/check/phone.mjs starts a second Stakeout after leaving one).
    assert.equal(await local(page, 'alibi-shift-run'), null, 'an untouched run is not kept');
    await press(page, '#pause');
    await press(page, '#toMenu');
    assert.doesNotMatch(await page.locator('#shift').innerText(), /lamp/, 'so the menu names no run');
    await play(page, '#shift');
    assert.equal(JSON.parse(await local(page, 'alibi-shift')).runs, 2, 'and Stakeout starts a new one');
    const first = await shownCase(page);
    await solveNow(page);
    assert.deepEqual(JSON.parse(await local(page, 'alibi-gallery')), { [`${SPECIES.indexOf(first.cast[first.culprit].species)}/${first.crime}`]: 1 }, 'a caught liar fills exactly their square of the gallery');
    for (let n = 1; n < 3; n++) { await press(page, '#next'); await see(page, 'play'); await solveNow(page); }
    await press(page, '#next');
    await see(page, 'play');
    const id = await miss(page);
    const before = await state(page);
    assert.equal(before.shift.lives, 2);
    const runs = await local(page, 'alibi-shift');
    await page.close();
    const second = await fresh();
    assert.match(await second.locator('#shift').innerText(), /Case 4, 2 lamps/, 'the menu names the run in progress');
    await play(second, '#shift');
    let st = await state(second);
    assert.deepEqual(st.shift, before.shift, 'and goes on with it: same case, lamps and seed');
    assert.deepEqual(st.rejected, [id], 'with the stamped suspect still cleared');
    assert.equal(await local(second, 'alibi-shift'), runs, 'going on is not a new run');
    await tap(second, st.points.suspects[(await shownCase(second)).culprit]);
    await scrub(second, 3);
    await second.reload();
    await see(second, 'paused');
    st = await state(second);
    assert.equal(st.frame, 3, 'a reload keeps the clock mark');
    assert.notEqual(st.selected, null, 'and the open alibi');
    await press(second, '#resume');
    await solveNow(second);
    assert.match(await second.locator('#runLine').innerText(), /Lamps 2 of 3 · clean solves 0\/4 to the next lamp/, 'the card says how the next lamp is earned');
    await shot(second, profile, 'polish-stakeout-card');
    // Build item 10: the three Stakeout settings. A change applies from the next run, and a run under other rules
    // leaves alibi-shift as it is.
    await press(second, '#next');
    await see(second, 'play');
    const liar = (await shownCase(second)).culprit;
    const shiftWas = await state(second);
    await press(second, '#pause');
    await press(second, '#pauseRules');
    await press(second, '#rulesOptions [data-setting="times"] [data-value="spread"]');
    await press(second, '#rulesOptions [data-setting="clues"] [data-value="prints"]');
    await shot(second, profile, 'polish-rules');
    assert.ok((await second.locator('#rulesOptions small').evaluateAll(list => list.map(line => parseFloat(getComputedStyle(line).fontSize)))).every(size => size >= 12), 'what each rule does is set at 12 px or more');
    await press(second, '#rulesBack');
    await second.reload();
    await see(second, 'paused');
    assert.deepEqual((await state(second)).shift, shiftWas.shift, 'a setting changed in Pause leaves the run in progress alone');
    assert.equal((await shownCase(second)).culprit, liar, 'and a reload deals the same liar');
    const kept = await local(second, 'alibi-shift');
    await press(second, '#pauseRules');
    await press(second, '#rulesNew');
    await see(second, 'play');
    st = await state(second);
    assert.deepEqual([st.shift.n, st.shift.times, st.shift.clues, st.shift.masks], [0, 'spread', 'prints', undefined], 'a new run takes the rules shown');
    const c = await shownCase(second);
    assert.ok(new Set(c.cast.map(person => person.claim.beat)).size > 1, 'spread: the alibis name more than one time');
    await solveNow(second);
    assert.equal(await local(second, 'alibi-shift'), kept, 'a run under other rules leaves alibi-shift byte-identical');
    assert.deepEqual(JSON.parse(await local(second, 'alibi-shift-alt')), { best: { 'spread,dealt,prints': 1 } }, 'and keeps its own best');
    assert.match(await second.locator('#goal').innerText(), /Other rules: best 1\. Not ranked\./);
  });

  // The tracks clue in a full room: the marks are in view above the suspects, and the words name the room.
  await within('muddy tracks', { level: 20, stars: full(1, 19), extra: { 'alibi-shift-run': JSON.stringify({ n: 1, lives: 3, clean: 0, seed: 4258, pace: 1, clues: 'prints', rejected: [], tick: 1 }) } }, async page => {
    await play(page, '#shift');
    const { tracks } = await state(page);
    assert.deepEqual(tracks, { beat: 2, room: 0 }, 'this case has tracks');
    const c = await shownCase(page);
    assert.equal(c.frames[tracks.beat].filter(actor => actor.room === tracks.room).length, 3, 'and three suspects stand on them');
    // Boot-brown pixels in the upper half of a room, where no suspect stands.
    const mud = room => page.evaluate(room => {
      const canvas = document.getElementById('c');
      const box = canvas.getBoundingClientRect();
      const dpr = canvas.width / box.width;
      const sign = window.alibiState().points.signs[room];
      const at = [(sign.x - box.left) * dpr, (sign.y - box.top - sign.size / 2) * dpr, sign.size * 2 * dpr, sign.size * dpr].map(Math.round);
      const { data } = canvas.getContext('2d').getImageData(...at);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] === 154 && data[i + 1] === 99 && data[i + 2] === 54) count++;
      return count;
    }, room);
    await scrub(page, tracks.beat);
    assert.ok(await mud(0) >= 20, 'the tracks show above the suspects');
    assert.equal(await mud(1), 0, 'in that room only');
    assert.match(await page.locator('#playGuide').innerText(), /Muddy tracks, Kitchen/, 'the words name the room');
    assert.ok(await page.locator('#playGuide').evaluate(line => line.classList.contains('shown')));
    await shot(page, profile, 'polish-tracks');
    await scrub(page, tracks.beat + 1);
    assert.equal(await mud(0), 0, 'and at that time only');
  });

  // Finding 10: the Daily's cards. Build item 9: links. Idea A: the casebook. Idea D: a friend's time by link.
  await within('daily cards', () => ({ level: 20, stars: full(1, 19), daily: { last: yesterday, streak: 4, best: 3, days: { [yesterday]: { stars: 3, seconds: 50 } } }, query: '&daily=1' }), async (page, { fresh }) => {
    let st = await state(page);
    assert.deepEqual([st.screen, st.daily, st.day, st.late], ['play', true, today, false], '?daily=1 opens today\'s Daily from a cold load');
    const c = await shownCase(page);
    for (const person of c.cast.filter(person => person.id !== c.culprit).slice(0, 3)) await accuse(page, person.id);
    await see(page, 'done');
    assert.match(await page.locator('#runLine').innerText(), /the same case, full credit/, 'a lost Daily says what Again does');
    await press(page, '#again');
    await see(page, 'play');
    await tap(page, (await state(page)).points.suspects[1]);
    // The playtest's open question: lost Daily, Again, one alibi, reload. On a real clock it resumes.
    await page.reload();
    await see(page, 'paused');
    assert.deepEqual([(await state(page)).daily, (await state(page)).selected], [true, 1], 'a reload in the middle of a Daily resumes it');
    await press(page, '#resume');
    await solveNow(page);
    assert.match(await page.locator('#runLine').innerText(), /Streak ✦5\s+Solved in \d+:\d\d · \d of \d alibis opened/, 'a solved Daily shows the streak and the time');
    assert.equal(await page.locator('#done a.kit-tomorrow').count(), 1, 'and when the next one comes');
    await shot(page, profile, 'polish-daily-card');
    // The casebook: a past day from the calendar, with a reload in the middle.
    await press(page, '#endMenu');
    const saved = await local(page, 'alibi-save');
    await press(page, '#openCalendar');
    await see(page, 'calendar');
    const cells = await page.locator('#calendarGrid button').evaluateAll(list => list.map(cell => { const box = cell.getBoundingClientRect(); return [cell.dataset.day, box.width, box.height]; }));
    assert.equal(cells.length, 28);
    for (const [date, width, height] of cells) assert.ok(width >= 43.5 && height >= 43.5, `calendar day ${date} is ${width}×${height}`);
    await press(page, `#calendarGrid [data-day="${past}"]`);
    await shot(page, profile, 'polish-calendar');
    await press(page, '#dayDaily');
    await see(page, 'play');
    st = await state(page);
    assert.deepEqual([st.daily, st.day, st.late], [true, past, true], 'a past day opens that day\'s case as a casebook case');
    await page.reload();
    await see(page, 'paused');
    assert.equal((await state(page)).late, true, 'a reload keeps it a casebook case');
    await press(page, '#resume');
    await solveNow(page);
    // Again, a loss and Menu keep it a casebook case too.
    await press(page, '#again');
    await see(page, 'play');
    assert.equal((await state(page)).late, true, 'Again deals the casebook case again');
    const late = await shownCase(page);
    for (const person of late.cast.filter(person => person.id !== late.culprit).slice(0, 3)) await accuse(page, person.id);
    await see(page, 'done');
    await press(page, '#again');
    await see(page, 'play');
    assert.equal((await state(page)).late, true, 'and so does Again after a loss');
    await miss(page);
    await press(page, '#pause');
    await press(page, '#toMenu');
    await press(page, '#openCalendar');
    await press(page, `#calendarGrid [data-day="${past}"]`);
    await press(page, '#dayDaily');
    await see(page, 'play');
    await solveNow(page);
    assert.equal(await local(page, 'alibi-save'), saved, 'late solves, a late loss and leaving one leave alibi-save byte-identical');
    assert.ok(JSON.parse(await local(page, 'alibi-casebook')).daily[past].stars === 3, 'and is kept in alibi-casebook');
    await press(page, '#endMenu');
    await press(page, '#openCalendar');
    assert.equal(await page.locator(`#calendarGrid [data-day="${past}"]`, { hasText: '✧' }).count(), 1, 'the day shows a hollow mark');
    await page.close();
    // Links.
    const open = async query => { const next = await fresh(); await next.goto(base + query); await next.waitForFunction(() => window.alibiState); const now = await state(next); await next.close(); return now; };
    st = await open(`&daily=hard&day=${past}`);
    assert.deepEqual([st.screen, st.hard, st.day, st.late], ['play', true, past, true], '?daily=hard&day= opens a past Hard Daily as a casebook case');
    assert.equal((await open('&daily=1&day=2099-01-01')).screen, 'menu', 'a day that has not come opens the menu');
    const number = Math.floor(Date.parse(`${past}T00:00:00Z`) / 86400000).toString(36);
    st = await open(`&dare=${number}.80.3`);
    assert.deepEqual([st.screen, st.day, st.late, st.dare?.seconds], ['play', past, true, 80], 'a beat-my-time link opens its day with the friend\'s time');
    assert.equal((await open('&dare=zz.x.9')).screen, 'menu', 'a malformed link opens the menu');
    assert.equal((await open(`&dare=${number}.80.7`)).screen, 'menu', 'and so does one with stars no case gives');
    const dared = await fresh();
    await dared.goto(`${base}&dare=${number}.80.3`);
    await see(dared, 'play');
    const said = dared.locator('#playGuide');
    await until(dared, () => /solved this case in 1:20/.test(document.getElementById('playGuide').textContent));
    assert.ok(await said.evaluate(line => line.classList.contains('shown')), 'the board says it is a challenge and names the time to beat');
    await shot(dared, profile, 'polish-dare');
    await tap(dared, (await state(dared)).points.suspects[0]);
    await pauseForRender(dared);
    assert.doesNotMatch(await said.innerText(), /1:20/, 'until the first alibi is opened');
    await solveNow(dared);
    assert.match(await dared.locator('#runLine').innerText(), /You were faster: \d+:\d\d against 1:20\./, 'the card compares the two times');
    assert.equal(await local(dared, 'alibi-save'), saved, 'and a past day by link is a casebook case: alibi-save is untouched');
  });
  await within('locked link', { level: 10, stars: full(1, 9), query: '&daily=hard' }, async page => {
    assert.equal((await state(page)).screen, 'menu', '?daily=hard stays on the menu while the Hard Daily is locked');
    assert.equal(await page.locator('#dareLocked').isVisible(), false);
  });
  const hardDare = () => `&dare=${Math.floor(Date.parse(`${past}T00:00:00Z`) / 86400000).toString(36)}.80.13`;
  await within('locked challenge', () => ({ level: 10, stars: full(1, 9), query: hardDare() }), async (page, { fresh }) => {
    assert.equal((await state(page)).screen, 'menu', 'a Hard Daily challenge does not open while the Hard Daily is locked');
    assert.ok(await page.locator('#dareLocked').isVisible());
    assert.match(await page.locator('#dareLocked').innerText(), /challenge.*Hard Daily, 1:20 to beat.*case 14/s, 'and the menu says what was sent and what opens it');
    await checkFit(page);
    await shot(page, profile, 'polish-dare-locked');
    await page.evaluate(stars => localStorage.setItem('alibi-save', JSON.stringify({ level: 15, campaignVersion: 2, stars, sound: false })), full(1, 14));
    const open = await fresh();
    assert.deepEqual([(await state(open)).screen, (await state(open)).hard, (await state(open)).dare?.seconds], ['play', true, 80], 'once unlocked the same link opens the case');
    assert.equal(await open.locator('#dareLocked').isVisible(), false);
  });
  // A link's reader is often a first-time player: no save at all.
  for (const [query, hardDay] of [['&daily=1', false], [`&dare=${Math.floor(Date.parse(`${past}T00:00:00Z`) / 86400000).toString(36)}.80.3`, false], [`&dare=${Math.floor(Date.parse(`${past}T00:00:00Z`) / 86400000).toString(36)}.80.13`, true]]) {
    const context = await browser.newContext(device);
    try {
      const errors = [];
      await stubLab(context, origin, [], errors);
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(base + query);
      await page.waitForFunction(() => window.alibiState);
      const st = await state(page);
      if (hardDay) assert.equal(st.screen, 'menu', 'a Hard Daily link stays on the menu for a player who has not opened the Hard Daily');
      else {
        assert.deepEqual([st.screen, st.daily], ['play', true], `${query}: a player with no save gets the Daily, as from the menu`);
        await solveNow(page);
        if (st.late) assert.equal(await local(page, 'alibi-save'), null, 'a late solve by link writes no save');
      }
      assert.deepEqual(errors, [], `${query} with no save: browser errors`);
    } finally {
      await context.close();
    }
  }

  // ---- Review round, 2026-12-23. Two tabs, bad links, the loss card behind Rules, midnight, the last case by link.
  // A stale tab never overwrites or deletes a newer Stakeout checkpoint.
  await within('stakeout in two tabs', { level: 20, stars: full(1, 19), extra: { 'alibi-shift-run': JSON.stringify({ n: 1, lives: 1, clean: 0, seed: 4242, pace: 1, rejected: [], tick: 3 }) } }, async (page, { fresh }) => {
    const other = await fresh();
    await play(page, '#shift');
    await play(other, '#shift');
    await solveNow(page); // this tab goes on to case 3
    const ahead = await local(page, 'alibi-shift-run');
    assert.deepEqual([JSON.parse(ahead).n, JSON.parse(ahead).tick], [2, 4], 'the checkpoint carries the case and a write count');
    await miss(other); // the stale tab would lose its last lamp here and delete the checkpoint
    await see(other, 'menu');
    assert.equal(await local(other, 'alibi-shift-run'), ahead, 'the stale tab leaves the newer checkpoint as it is');
    assert.match(await other.locator('#shift').innerText(), /another tab/, 'and says where the run went');
    await play(other, '#shift');
    assert.deepEqual([(await state(other)).shift.n, (await state(other)).shift.lives], [2, 1], 'its Stakeout button goes on with the newer run');
    // Now the first tab is the stale one: its Next must not deal from its own memory.
    await solveNow(other);
    const newest = await local(other, 'alibi-shift-run');
    await press(page, '#next');
    await see(page, 'menu');
    assert.equal(await local(page, 'alibi-shift-run'), newest, 'a stale Next leaves the checkpoint as it is');
    await play(page, '#shift');
    await miss(page); // last lamp: this run ends here and the checkpoint goes
    await until(page, () => window.alibiState().screen === 'done');
    assert.equal(await local(page, 'alibi-shift-run'), null, 'the tab that holds the run ends it');
    await press(other, '#next');
    await see(other, 'menu');
    assert.equal(await local(other, 'alibi-shift-run'), null, 'and the other tab cannot bring it back');
    assert.doesNotMatch(await other.locator('#shift').innerText(), /another tab/, 'nor does its menu name a run that is over');
  });
  // A reload of a tab whose run went on, or ended, in another tab opens the menu, not its old case.
  await within('stakeout: stale reload', { level: 20, stars: full(1, 19), extra: { 'alibi-shift-run': JSON.stringify({ n: 1, lives: 1, clean: 0, seed: 4242, pace: 1, rejected: [], tick: 3 }) } }, async (page, { fresh }) => {
    const other = await fresh();
    await play(page, '#shift');
    await play(other, '#shift');
    await solveNow(page);
    const ahead = await local(page, 'alibi-shift-run');
    await other.reload();
    await other.waitForFunction(() => window.alibiState);
    assert.equal((await state(other)).screen, 'menu', 'a reload of the stale tab opens the menu');
    assert.equal(await local(other, 'alibi-shift-run'), ahead, 'and leaves the newer checkpoint');
    await play(other, '#shift');
    assert.equal((await state(other)).shift.n, 2, 'its Stakeout button goes on with the newer run');
    await press(page, '#next');
    await see(page, 'play');
    await miss(page); // the last lamp: the run ends
    await see(page, 'done');
    await other.reload();
    await other.waitForFunction(() => window.alibiState);
    assert.equal((await state(other)).screen, 'menu', 'and so does a reload after the run ended elsewhere');
    assert.equal(await local(other, 'alibi-shift-run'), null);
  });
  // New stakeout in a stale tab, from Rules and from the card of a lost run, leaves another tab's run alone.
  const keptRun = (n, lives, tick) => ({ 'alibi-shift-run': JSON.stringify({ n, lives, clean: 0, seed: 4242, pace: 1, rejected: [], tick }) });
  await within('stakeout: stale New stakeout', { level: 20, stars: full(1, 19), extra: keptRun(1, 1, 3) }, async (page, { fresh }) => {
    const other = await fresh();
    await play(page, '#shift');
    await play(other, '#shift');
    await solveNow(page);
    let ahead = await local(page, 'alibi-shift-run');
    await press(other, '#pause');
    await press(other, '#pauseRules');
    await press(other, '#rulesNew');
    await see(other, 'menu');
    assert.equal(await local(other, 'alibi-shift-run'), ahead, 'New stakeout on a stale Rules card leaves the newer checkpoint');
    await play(other, '#shift');
    await miss(other); // the run ends here
    await see(other, 'done');
    await press(page, '#next');
    await see(page, 'menu');
    await play(page, '#shift'); // a new run in the first tab
    await solveNow(page);
    ahead = await local(page, 'alibi-shift-run');
    assert.equal(JSON.parse(ahead).n, 1);
    await press(other, '#again');
    await see(other, 'menu');
    assert.equal(await local(other, 'alibi-shift-run'), ahead, 'and so does New stakeout on the card of a lost run');
    // In the tab that holds the run it does begin a new one, and the old checkpoint goes.
    await press(page, '#next');
    await see(page, 'play');
    await press(page, '#pause');
    await press(page, '#pauseRules');
    await press(page, '#rulesNew');
    await see(page, 'play');
    assert.equal((await state(page)).shift.n, 0);
    assert.equal(await local(page, 'alibi-shift-run'), null);
  });
  // The only tab of a run never loses it to the write count: storage that takes no writes, with and without an
  // older checkpoint in it, and storage that throws on every call.
  for (const [name, extra, from] of [['full, nothing kept', {}, 0], ['full, an older checkpoint', keptRun(1, 3, 3), 1]]) {
    await within(`stakeout: storage ${name}`, { level: 20, stars: full(1, 19), extra, init: () => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'alibi-shift-run' && localStorage.getItem('polish-full')) throw new DOMException('full', 'QuotaExceededError');
        return set.call(this, key, value);
      };
    } }, async page => {
      await page.evaluate(() => localStorage.setItem('polish-full', '1'));
      const before = await local(page, 'alibi-shift-run');
      await play(page, '#shift');
      for (let k = 1; k <= 2; k++) {
        await solveNow(page);
        await press(page, '#next');
        await see(page, 'play');
        assert.equal((await state(page)).shift.n, from + k, 'the run goes on');
      }
      const id = await miss(page);
      const was = await state(page);
      assert.equal(was.shift.lives, 2);
      await page.reload();
      await see(page, 'paused');
      let st = await state(page);
      assert.deepEqual([st.shift, st.rejected], [was.shift, [id]], 'and a reload keeps it');
      assert.equal(await local(page, 'alibi-shift-run'), before, 'storage took no write');
      await page.evaluate(() => localStorage.removeItem('polish-full'));
      await press(page, '#resume');
      await solveNow(page);
      assert.equal(JSON.parse(await local(page, 'alibi-shift-run')).n, from + 3, 'with room again the run is kept');
    });
  }
  for (const [when, extra, from] of [['from the start', {}, 0], ['during a run', keptRun(1, 3, 3), 1]]) await within(`stakeout: storage blocked ${when}`, { level: 20, stars: full(1, 19), extra }, async page => {
    const block = () => page.evaluate(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); }, configurable: true }));
    if (!from) await block();
    await play(page, '#shift');
    if (from) await block();
    await solveNow(page);
    await press(page, '#next');
    await see(page, 'play');
    await miss(page);
    assert.deepEqual([(await state(page)).screen, (await state(page)).shift.n, (await state(page)).shift.lives], ['play', from + 1, 2], 'the run goes on in memory');
    await press(page, '#pause');
    await press(page, '#pauseRules');
    await press(page, '#rulesNew');
    await see(page, 'play');
    assert.equal((await state(page)).shift.n, 0, 'and New stakeout begins another');
  });
  // A reload in every state of a single tab.
  await within('stakeout: reload in every state', { level: 20, stars: full(1, 19) }, async page => {
    const again = async (n, lives, where) => {
      await page.reload();
      await see(page, 'paused');
      const st = await state(page);
      assert.deepEqual([st.shift.n, st.shift.lives], [n, lives], `a reload ${where} keeps the run`);
    };
    await play(page, '#shift');
    await again(0, 3, 'in an untouched first case');
    await press(page, '#resume');
    await miss(page);
    await again(0, 2, 'after a wrong stamp');
    await again(0, 2, 'on the Pause card');
    await press(page, '#pauseRules');
    await again(0, 2, 'on the Rules card');
    await press(page, '#resume');
    await accuse(page, (await shownCase(page)).culprit);
    await again(1, 2, 'while the liar is shown');
    await press(page, '#resume');
    await solveNow(page);
    await again(2, 2, 'on the card of a solved case');
    // The build before the kept run held a Stakeout only in the tab, with no tick.
    await page.evaluate(() => addEventListener('pagehide', () => {
      const { shiftTick, ...old } = JSON.parse(sessionStorage.getItem('alibi-save'));
      sessionStorage.setItem('alibi-save', JSON.stringify(old));
      localStorage.removeItem('alibi-shift-run');
    }));
    await again(2, 2, 'from the older build');
    assert.equal(JSON.parse(await local(page, 'alibi-shift-run')).n, 2, 'and the run is kept from then on');
    // A kept run with no tick goes on, and its next write counts on from it.
    await page.evaluate(() => { const { tick, ...old } = JSON.parse(localStorage.getItem('alibi-shift-run')); localStorage.setItem('alibi-shift-run', JSON.stringify(old)); });
    await press(page, '#toMenu');
    await play(page, '#shift');
    await solveNow(page);
    assert.deepEqual([JSON.parse(await local(page, 'alibi-shift-run')).n, JSON.parse(await local(page, 'alibi-shift-run')).tick], [3, 2]);
    await press(page, '#next');
    await see(page, 'play');
    await miss(page);
    await miss(page);
    await see(page, 'done');
    await page.reload();
    await see(page, 'menu');
    assert.equal(await local(page, 'alibi-shift-run'), null, 'a lost run is over after a reload too');
  });
  // A tab still on a lost draw leaves the stamps of the draw another tab went on to.
  await within('wrong stamps on two draws', { level: 29, stars: full(1, 28) }, async (page, { fresh }) => {
    const other = await fresh();
    await play(page);
    await play(other);
    for (let k = 0; k < 3; k++) await miss(page);
    await see(page, 'done');
    await press(page, '#again');
    await see(page, 'play');
    await miss(page);
    const kept = await local(page, 'alibi-pending');
    assert.equal(JSON.parse(kept)[29].variant, 1);
    await miss(other);
    assert.equal(await local(other, 'alibi-pending'), kept, 'a stamp on the old draw does not replace them');
    await solveNow(other);
    assert.equal(await local(other, 'alibi-pending'), kept, 'and a solve of the old draw does not delete them');
  });
  // The same campaign draw in two tabs: the wrong stamps add up.
  await within('wrong stamps in two tabs', { level: 29, stars: full(1, 28) }, async (page, { fresh }) => {
    const other = await fresh();
    await play(page);
    await play(other);
    const first = await miss(page);
    await accuse(other, first); // already cleared in the first tab: nothing more to pay
    let st = await state(other);
    assert.deepEqual([st.stars, st.rejected], [2, [first]], 'a suspect cleared in the other tab is cleared here at no further cost');
    const second = await miss(other);
    assert.deepEqual(JSON.parse(await local(other, 'alibi-pending'))[29].rejected.sort(), [first, second].sort(), 'the record holds both tabs\' stamps');
    const c = await shownCase(page);
    const third = c.cast.find(person => person.id !== c.culprit && ![first, second].includes(person.id)).id;
    await accuse(page, third); // the third wrong stamp between the tabs
    await until(page, () => window.alibiState().outcome === 'wrong');
    assert.equal(await local(page, 'alibi-pending'), null);
    assert.equal(JSON.parse(await local(page, 'alibi-save')).retries[29], 1, 'three wrong stamps between two tabs lose the case');
  });
  // Rules opened inside the pause that follows the last lamp: the result still comes.
  await within('rules after the last lamp', { level: 20, stars: full(1, 19), extra: { 'alibi-shift-run': JSON.stringify({ n: 4, lives: 1, clean: 0, seed: 4243, pace: 1, rejected: [], tick: 2 }) } }, async page => {
    // The finished picture of this very loss, from a page that asks for no motion: it is drawn at its end at once.
    const drawn = () => page.evaluate(() => { const { data } = document.getElementById('resultArt').getContext('2d').getImageData(0, 0, 480, 214); let sum = 0; for (let i = 0; i < data.length; i++) sum = (sum * 31 + data[i]) | 0; return sum; });
    const run = await local(page, 'alibi-shift-run');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await play(page, '#shift');
    await miss(page);
    await see(page, 'done');
    const finished = await drawn();
    await press(page, '#endMenu');
    await page.evaluate(run => localStorage.setItem('alibi-shift-run', run), run);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await play(page, '#shift');
    await miss(page);
    await page.evaluate(() => { document.getElementById('pause').click(); document.getElementById('pauseRules').click(); });
    assert.equal((await state(page)).screen, 'rules');
    await delay(1100); // longer than the loss pause; nothing may show the result behind the Rules card
    assert.equal((await state(page)).screen, 'rules');
    // Closing Rules shows the result. Rules is opened again at once, so the picture stops at its start.
    await page.evaluate(() => { document.getElementById('rulesBack').click(); document.getElementById('endRules').click(); });
    assert.equal((await state(page)).screen, 'rules');
    assert.notEqual(await drawn(), finished, 'the picture has only begun');
    await delay(300);
    await pauseForRender(page);
    await press(page, '#rulesBack');
    await see(page, 'done');
    assert.match(await page.locator('#goal').innerText(), /Stakeout over/, 'closing Rules shows the result of the lost run');
    // Back on the card the picture is drawn to its end, not left where it stopped (it moves by wall time, 1.4 s).
    await delay(1600);
    await pauseForRender(page);
    assert.equal(await drawn(), finished, 'the picture reaches its end');
  });
  // A link is read with care: nothing in the address stops the game from starting.
  for (const query of ['&dare=1njcht.80.3', '&dare=zzzzzzz.1.1', '&dare=0.0.0', '&dare=2s8.999999999.3', '&dare=..', '&dare=5yc.80.3.%3Cb%3E', '&daily=1&day=9999-99-99',
    '&daily=1&day=', '&daily=hard&day=2026-13-45', '&daily=2', '&day=2026-12-01', '&daily=1&day=1970-01-01', '&daily=1&day=%00', '&daily=1&day=275760-09-13', '&daily=&dare=']) {
    await within(`link ${query}`, { level: 20, stars: full(1, 19), query }, async page => {
      const st = await state(page);
      assert.ok(st.screen === 'menu' || (st.screen === 'play' && st.daily && st.day === today && !st.late), `${query}: the menu, or today's Daily, opens (${st.screen} ${st.day})`);
    });
  }
  // The last case by link on a save that has not reached it: there is no case 37.
  await within('last case by link', { level: 3, stars: { 1: 3, 2: 3 }, query: '&level=36' }, async page => {
    await play(page);
    assert.equal((await state(page)).level, 36);
    await solveNow(page);
    assert.equal(await page.locator('#next').isVisible(), false, 'the card after case 36 offers no Next');
  });
  // The calendar at midnight (UTC): the button opens the day the card shows. No reload here, so the clock can be set.
  {
    const context = await browser.newContext(device);
    try {
      const errors = [];
      await stubLab(context, origin, [], errors);
      await context.addInitScript(save => { localStorage.setItem('alibi-save', save); localStorage.setItem('alibi-practice', '1'); }, JSON.stringify({ level: 20, campaignVersion: 2, stars: full(1, 19), sound: false }));
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.clock.setFixedTime(new Date('2027-03-04T23:59:50Z'));
      await page.goto(base);
      await see(page, 'menu');
      await press(page, '#openCalendar');
      await see(page, 'calendar');
      assert.match(await page.locator('#dayTitle').innerText(), /March 4, 2027/);
      await page.clock.setFixedTime(new Date('2027-03-05T00:00:10Z'));
      await press(page, '#dayDaily');
      await see(page, 'play');
      let st = await state(page);
      assert.deepEqual([st.day, st.late], ['2027-03-04', true], 'after midnight the card\'s day opens as a casebook case, not the new day\'s Daily');
      await solveNow(page);
      assert.deepEqual(JSON.parse(await local(page, 'alibi-save')).daily?.days ?? {}, {}, 'and no day is credited to the streak');
      assert.ok(JSON.parse(await local(page, 'alibi-casebook')).daily['2027-03-04'], 'the day shown is the day kept');
      assert.deepEqual(errors, [], 'calendar at midnight: browser errors');
    } finally {
      await context.close();
    }
  }
  // Challenge a friend with no share sheet and no clipboard, then with storage blocked: the link is shown.
  await within('challenge without sharing', { level: 20, stars: full(1, 19), query: '&daily=1', init: () => {
    try { Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true }); } catch {}
    try { Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => ({ writeText: () => Promise.reject(new Error('denied')) }), configurable: true }); } catch {}
    document.execCommand = () => false;
  } }, async page => {
    await solveNow(page);
    await press(page, '#share');
    await see(page, 'sharing');
    await press(page, '#challenge');
    await until(page, () => !document.getElementById('dareField').hidden);
    const link = await page.locator('#dareField').inputValue();
    assert.match(link, /[?&]dare=[0-9a-z]+\.\d+\.3(&|$)/, 'the link is shown in a field');
    assert.ok(await page.locator('#dareNote').isVisible(), 'with a line that says what to do');
    await page.evaluate(() => {
      document.getElementById('dareField').value = '';
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); }, configurable: true });
    });
    await press(page, '#challenge');
    await until(page, () => document.getElementById('dareField').value.includes('dare='));
    await press(page, '#closeShare');
    await press(page, '#share');
    assert.equal(await page.locator('#dareField').isVisible(), false, 'the card opens without the link it showed before');
  });
  console.log(`PASS ${profile} polish: time strip, arrows, hand, ending, gate, kept wrong stamp, kept stakeout, cards, stakeout rules, casebook, gallery, links`);
}

async function runProfile(profile, engine, device, origin) {
  const browser = await engine.launch();
  try {
    const url = `${origin}/alibi/?seed=${seed}&level=1&labRunSource=agent&lang=en`;
    if (polishOnly) { await runPolish(browser, device, origin, profile); return; }
    if (notebookOnly) {
      const context = await browser.newContext(device);
      try {
        const records = [];
        const errors = [];
        await stubLab(context, origin, records, errors);
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
        await runAutoNotebook(page, profile, url, records);
        assert.deepEqual(errors, [], 'self-filling notebook browser errors');
        console.log(`PASS ${profile} ${device.viewport.width}×${device.viewport.height} self-filling notebook and sound legend`);
      } finally {
        await context.close();
      }
      return;
    }
    if (!shotsOnly) {
      const languageContext = await browser.newContext(device);
      try {
        const errors = [];
        await stubLab(languageContext, origin, [], errors);
        const page = await languageContext.newPage();
        page.on('pageerror', error => errors.push(error.message));
        await checkSoundLabel(page, url);
        await checkPortraits(page, url);
        await checkLanguages(page, profile, url);
        assert.deepEqual(errors, [], 'localization browser errors');
        console.log(`PASS ${profile} English and Turkish ${device.viewport.width}×${device.viewport.height}`);
      } finally {
        await languageContext.close();
      }
    }
    if (wordsOnly) return;
    if (!shotsOnly) await runPolish(browser, device, origin, profile);
    if (!shotsOnly) {
      const guideContext = await browser.newContext(device);
      try {
        const errors = [];
        await stubLab(guideContext, origin, [], errors);
        const page = await guideContext.newPage();
        page.on('pageerror', error => errors.push(error.message));
        await checkPractice(page, url);
        await checkGuides(page, url);
        await checkBoardControls(page, url);
        await checkOpenItems(page, url);
        await checkProgress(page, profile, url);
        assert.deepEqual(errors, [], 'guide and campaign browser errors');
        console.log(`PASS ${profile} training marks retire after their lessons; star totals, chapter ends and finale show`);
      } finally {
        await guideContext.close();
      }
    }
    if (!shotsOnly) {
      const menuContext = await browser.newContext(device);
      try {
        await stubLab(menuContext, origin, [], []);
        await checkMenus(await menuContext.newPage(), url);
      } finally {
        await menuContext.close();
      }
    }
    const context = await browser.newContext(device);
    const records = [];
    const errors = [];
    await stubLab(context, origin, records, errors);
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('response', response => {
      if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    });
    try {
      if (!shotsOnly) await checkFirstPlay(page, url);
      await runCampaign(page, profile, url);
      if (!shotsOnly) {
        await runNotebook(page, profile, url);
        // Before the Daily steps: their fixed clock (page.clock) removes the navigation entry a reload resume reads.
        await runAutoNotebook(page, profile, url, records);
        await runDaily(page, profile);
        await runHardDaily(page, profile, url);
        await checkSent(records);
      }
      if (shotsOnly || process.argv.includes('--advanced-shots')) {
        await runAdvanced(page, profile, url);
      }
      assert.deepEqual(errors, [], 'browser errors');
      console.log(`PASS ${profile} ${device.viewport.width}×${device.viewport.height}`, shotsOnly
        ? 'menu, replay, solved and advanced screenshots'
        : 'controls, walking, accusations, reveal, notebook, self-filling notebook and sound legend, pause, legacy saves, daily and hard daily, calendar, PNG, mocked lab outcomes');
    } catch (error) {
      await shot(page, profile, 'failure').catch(() => {});
      if (errors.length) console.error(errors.join('\n'));
      throw error;
    }
  } finally {
    await browser.close();
  }
}

await mkdir(shots, { recursive: true });
if (wordsShots) await mkdir(wordsShots, { recursive: true });
await new Promise((listen, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', listen);
});
try {
  const origin = `http://127.0.0.1:${server.address().port}`;
  const selected = profiles.filter(([id]) => !profilesToRun || id === profilesToRun);
  assert.ok(selected.length, 'choose profile iphone, pixel or 360');
  for (const profile of selected) {
    try {
      await runProfile(...profile, origin);
    } catch (error) {
      console.error(`FAIL ${profile[0]}`, error);
      process.exitCode = 1;
    }
  }
  console.log(`Screenshots in ${shots}`);
} finally {
  server.close();
}
