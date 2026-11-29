// Against a fresh local wrangler dev on port 8799. Geometry, input, timing, recorder and sockets are real.
// Wrangler serves Haul assets; the production site's kit files come from this checkout.
// The lab endpoint is intercepted before transmission. Files are numbered for blind review.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { HAUL_VERSION, unpackFrame } from '../public/haul/play/wire.js';
import { tables } from '../public/haul/lobby-words.js';
import { practiceOrders } from '../public/haul/play/practice.js';
import { SPENDS, createHaul, botOrders, setPull, spend, stepHaul } from '../public/haul/play/sim.js';

if (process.argv.length !== 3) throw new Error('Usage: node loadtest/haul-walk.mjs OUTPUT_DIRECTORY');
const output = resolve(process.argv[2]);
const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const { chromium } = require('playwright');
const origin = 'http://127.0.0.1:8799';

function replay(states, events, seat) {
  const first = states[0], end = states.at(-1);
  assert.equal(first.tick, 0, 'use a fresh local table');
  const s = createHaul(first.seed, { layout: first.layout, round: first.round });
  const rival = first.mode === 'practice' ? practiceOrders : botOrders;
  const accepted = events.filter(e => e.seat === seat && (e.type === 'slider' || e.type === 'spend'));
  const observations = [];
  while (!s.result) {
    for (const e of accepted.filter(e => e.tick === s.tick)) {
      const applied = e.type === 'slider' ? setPull(s, seat, e.pull) : spend(s, seat, e.effect);
      assert.ok(applied, 'a recorded decision must also be legal at its recorded tick');
    }
    rival(s, 1 - seat);
    stepHaul(s, e => { if (e.type === 'bank') observations.push(e); });
  }
  assert.deepEqual(observations, events.filter(e => e.type === 'bank'), 'deposits at exact authoritative ticks');
  assert.deepEqual(s.banks, end.banks);
  assert.deepEqual(s.result, end.result);
}

async function geometry(page, ids) {
  const failures = await page.evaluate(ids => ids.filter(id => {
    const el = document.getElementById(id), r = el?.getBoundingClientRect();
    if (!r || r.width <= 0 || r.height <= 0 || r.top < -1 || r.left < -1 ||
        r.right > innerWidth + 1 || r.bottom > innerHeight + 1) return true;
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !el.contains(hit);
  }), ids);
  assert.deepEqual(failures, [], 'visible controls must be within the viewport and receive input');
}

async function walk(browser, width, height, lang) {
  const touch = width < 1024;
  const practice = width === 390;
  const mode = practice ? 'practice' : 'rival';
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1,
    isMobile: touch, hasTouch: touch, locale: lang === 'tr' ? 'tr-TR' : 'en-US' });
  const errors = [], records = [], states = [], events = [];
  const dir = join(output, width + 'x' + height, lang);
  await mkdir(dir, { recursive: true });
  try {
    await context.addInitScript(() => localStorage.setItem('hf-lab-send-localhost', '1'));
    await context.route('https://human.adamwhite.work/**', async route => {
      const r = route.request();
      const headers = { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST,OPTIONS',
        'access-control-allow-headers': r.headers()['access-control-request-headers'] || '*' };
      if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      assert.equal(new URL(r.url()).pathname, '/lab/api/linked');
      const record = JSON.parse(gunzipSync(r.postDataBuffer()));
      records.push(record);
      return route.fulfill({ status: 200, headers, json: { ok: true, id: record.id } });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12_000);
    page.on('pageerror', e => errors.push(String(e)));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
    });
    page.on('requestfailed', request => {
      const path = new URL(request.url()).pathname;
      const failure = request.failure()?.errorText;
      // One-tap play may navigate away before the lobby finishes its read.
      if (failure === 'net::ERR_ABORTED' && request.method() === 'GET' &&
          /\/api\/arena\/(?:haul\/)?(?:board|status)$/.test(path)) return;
      errors.push(path + ' ' + failure);
    });
    let seat, latest;
    page.on('websocket', ws => ws.on('framereceived', ({ payload }) => {
      const m = JSON.parse(String(payload));
      if (m.kind === 'welcome') seat = m.seat;
      if (!Array.isArray(m)) return;
      const f = unpackFrame(m);
      latest = f.state;
      if (f.state.round !== 1) return;
      states.push(f.state);
      events.push(...f.events);
    }));
    const tap = id => touch ? page.locator('#' + id).tap() : page.locator('#' + id).click();
    const openRival = async () => {
      await page.goto(origin + '/haul/play/?labRunSource=agent&lang=' + lang);
      await page.locator('#lab .lab-notice').waitFor();
      await geometry(page, ['play']);
      await tap('play');
    };
    const shot = async n => {
      const bounds = await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        // Range measures the painted text lines, including Turkish labels.
        const wraps = [...document.querySelectorAll('.score span, #rush b, #grip b, .lab-notice')]
          .filter(el => el.textContent && el.getBoundingClientRect().height)
          .filter(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const lines = [...range.getClientRects()].filter(r => r.height);
            return lines.some(r => r.top > lines[0].bottom - 1);
          }).map(el => el.textContent);
        const panel = rect('.allocation-panel');
        const clippedForecast = [...document.querySelectorAll('#allocation-preview, #allocation-load')]
          .filter(el => el.checkVisibility({ visibilityProperty: true }) && el.textContent)
          .filter(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return [...range.getClientRects()].some(r =>
              r.left < panel.left - 1 || r.right > panel.right + 1 ||
              r.top < panel.top - 1 || r.bottom > panel.bottom + 1);
          }).map(el => el.textContent);
        return { width: document.documentElement.scrollWidth, top: rect('main.game header').top,
          bottom: rect('.command-region').bottom, board: rect('.arena').height, wraps, clippedForecast };
      });
      assert.ok(bounds.width <= width + 1, 'no horizontal scroll at frame ' + n);
      assert.ok(Math.abs(bounds.top) < 2 && Math.abs(bounds.bottom - height) <= 12,
        'header and controls reach the viewport edges at frame ' + n);
      assert.ok(bounds.board > height * .4, `board ${bounds.board}px of ${width}×${height}, ${lang}, frame ${n}`);
      assert.deepEqual(bounds.wraps, [], 'score, action and recording labels fit on one line');
      assert.deepEqual(bounds.clippedForecast, [], 'both forecasts fit inside the allocation panel');
      await page.screenshot({ path: join(dir, '0' + n + '.png') });
    };
    await page.goto(origin + '/haul/?labRunSource=agent&lang=' + lang);
    const notice = page.locator('#duel-notice .lab-notice');
    await notice.waitFor();
    await page.locator('#next-bot').waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    await notice.scrollIntoViewIfNeeded();
    assert.ok(await notice.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight;
    }), 'the complete notice is visible before Play');
    await page.evaluate(() => window.scrollTo(0, 0));
    await geometry(page, ['next-bot', 'lobby-language']);
    const settings = page.locator('#tab-options');
    await settings.click();
    for (const control of ['[data-setting="home"]', '[data-setting="grooves"]', '[data-setting="cloth"]', '[data-setting="botTips"]', '.lab-toggle input']) {
      assert.ok(await page.locator(control).isVisible(), control + ' is available in settings');
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: join(dir, '01.png') });
    if (practice) {
      await tap('solo');
      await page.locator('.duel-game #match-kind').waitFor();
    } else await openRival();
    await page.waitForFunction(() => document.body.dataset.seat !== undefined);
    assert.equal(seat, 0, 'start against a fresh room on port 8799');
    const waitForState = async (predicate, message) => {
      const deadline = Date.now() + 15_000;
      while (!predicate(latest) && Date.now() < deadline) await new Promise(done => setTimeout(done, 25));
      assert.ok(predicate(latest), message);
    };
    const first = states[0];
    assert.equal(first.mode, mode);
    assert.deepEqual(first.pull, [0, 0]);
    assert.ok(first.crews.flat().every(ant => ant.job === 'sugar'));
    assert.ok(await page.locator('#rules-strip').isVisible());
    assert.match(await page.locator('#rules-strip').innerText(), /240/);
    const habit = await page.locator('#bot-note').innerText();
    assert.ok(habit.includes(tables[lang][practice ? 'line-practice' : 'hiddenHabit']));
    assert.equal(await page.locator('#rival-label').innerText(), tables[lang][practice ? 'name-practice' : 'name-rival']);
    const load = page.locator('#allocation-load');
    const preview = page.locator('#allocation-preview');
    const eta = lang === 'en' ? /\d+\s*s\b/ : /\d+\s*sn\b/;
    await load.filter({ hasText: lang === 'en' ? /empty|no grain/i : /boş/i }).waitFor();
    const openingPreview = await preview.innerText();
    assert.match(openingPreview, eta, 'one more ant has a rope ETA before any input');
    assert.match(openingPreview, lang === 'en' ? /rope/i : /ipe/i, 'the forecast identifies the rope');
    assert.ok(await page.locator('#allocation').evaluate(slider => {
      const description = slider.getAttribute('aria-describedby')?.split(/\s+/)
        .map(id => document.getElementById(id)) || [];
      return ['allocation-preview', 'allocation-load'].every(id =>
        description.some(el => el?.contains(document.getElementById(id))));
    }), 'focusing the slider gives access to both forecasts');
    await shot(2);
    await load.filter({ hasText: eta }).waitFor();
    assert.match(await load.innerText(), lang === 'en' ? /grain|sugar/i : /şeker|tane/i,
      'keeping the loaded ant on sugar shows its cargo and time to deliver');
    await shot('2b');
    // The rival can bank the cracker within seconds, so record every helper text the page shows and check after the round.
    await page.evaluate(() => {
      window.__helpSeen = [];
      const help = document.getElementById('allocation-help');
      const note = () => { const t = help.textContent; if (t && window.__helpSeen.at(-1) !== t) window.__helpSeen.push(t); };
      note();
      new MutationObserver(note).observe(help, { childList: true, characterData: true, subtree: true });
    });

    // Let the untouched colony fund its first purchase. Move the native thumb
    // through intermediate positions, using touch input on phone viewports.
    await waitForState(s => s?.banks[seat] >= SPENDS.rush.cost, 'the opening banks food before any input');
    const slider = page.locator('#allocation');
    const box = await slider.boundingBox();
    const y = box.y + box.height / 2;
    const x = step => box.x + box.width * (0.03 + 0.77 * step / 8);
    const input = touch ? await context.newCDPSession(page) : null;
    if (touch) await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x(0), y }] });
    else {
      await page.mouse.move(x(0), y);
      await page.mouse.down();
    }
    for (let step = 1; step <= 8; step++) {
      if (touch) await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x(step), y }] });
      else await page.mouse.move(x(step), y);
      await new Promise(done => setTimeout(done, 35));
    }
    if (touch) {
      await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await input.detach();
    } else await page.mouse.up();
    const target = Number(await slider.inputValue());
    assert.ok(target > 10 && target < 20, 'the thumb chose a split between the two end stops');
    await waitForState(s => s?.pull[seat] === target, 'the server accepted the final thumb position');
    await shot(3);
    await tap('rush');
    await waitForState(() => events.some(e => e.type === 'spend' && e.seat === seat && e.effect === 'rush'),
      'the room charged sugar for the speed burst');
    await waitForState(s => s?.grips.every(n => n > 0), 'both colonies reached the rope');
    await shot(4);
    const controls = ['allocation', 'rush', 'grip'];
    await geometry(page, controls);
    const painted = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.setViewportSize({ width: height, height: width });
    await painted();
    await page.setViewportSize({ width, height });
    await painted();
    await geometry(page, controls);
    const orderRects = await page.locator('#allocation, #rush, #grip').evaluateAll(els => els.map(el => {
      const { left, right, top, bottom } = el.getBoundingClientRect();
      return { left, right, top, bottom };
    }));
    await page.locator('#end').waitFor({ timeout: 60_000 });
    const helpSeen = await page.evaluate(() => window.__helpSeen);
    assert.ok(helpSeen.some(t => /~\d+| on the rope|İpte \d+/.test(t)), `the slider helper showed an arrival time or rope count; saw ${JSON.stringify(helpSeen)}`);
    const rematch = practice ? 'bot-rematch' : 'rematch';
    if (practice) await page.locator('#bot-rematch').waitFor();
    await geometry(page, practice ? [rematch, 'back'] : [rematch, 'cloth-vote']);
    const overlapsOrders = await page.locator('#' + rematch).evaluate((button, rects) => {
      const r = button.getBoundingClientRect();
      return rects.some(c => r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top);
    }, orderRects);
    // Bot admission uses a release guard. Casual rematch uses separate tap targets.
    if (!practice) assert.equal(overlapsOrders, false, 'a tap aimed at a live order can never hit Rematch');
    const clippedTiles = await page.locator('.heaps').evaluate(row => {
      const bounds = row.getBoundingClientRect();
      return [...row.children].filter(tile => {
        const r = tile.getBoundingClientRect();
        return r.left < bounds.left - 1 || r.right > bounds.right + 1 || tile.scrollWidth > tile.clientWidth + 1;
      }).map(tile => tile.textContent);
    });
    assert.deepEqual(clippedTiles, [], 'both labelled delivery tiles must fit in the sheet');
    await shot(5);
    assert.ok(states.some(s => Math.abs(s.cracker.x) > 0.02), 'the unlocked cracker moved');
    assert.ok(states.some(s => s.pull[seat] > 0 && s.grips[seat] < s.pull[seat]), 'assigned ants had to walk');
    replay(states, events, seat);
    // Envelopes can contain a split trace. Match parts by runId, never by arrival order.
    const deadline = Date.now() + 5000;
    let final;
    while (!(final = records.find(r => r.kind === 'run' && r.data.final && r.data.start?.mode === (practice ? 'haul-bot' : 'haul'))) && Date.now() < deadline)
      await new Promise(done => setTimeout(done, 50));
    assert.ok(final, 'actual kit sent the completed run to the intercepted receiver');
    assert.equal(final.runSource, 'agent');
    for (const snapshot of [final.data.start, final.data.summary]) {
      assert.equal(snapshot.rivalMode, mode);
      assert.equal(snapshot.haulVersion, HAUL_VERSION);
      if (practice) assert.equal(snapshot.ratingEligible, false);
    }
    assert.equal(final.data.start.botTips, 'on');
    assert.equal(final.data.start.home, 'climb');
    const logged = records.filter(r => r.runId === final.runId && r.kind === 'run')
      .sort((a, b) => a.data.part - b.data.part).flatMap(r => r.data.events);
    const end = states.at(-1);
    assert.equal(final.data.outcome, end.result.winner === null ? 'tie' : end.result.winner === seat ? 'won' : 'lost');
    assert.equal(final.data.summary.score, end.banks[seat]);
    for (const type of ['slider', 'spend', 'grip', 'bank', 'horn'])
      assert.ok(logged.some(e => e.type === type), 'missing recorded ' + type);
    const decisions = list => list.filter(e => e.type === 'slider' || e.type === 'spend')
      .map(e => [e.type, e.tick, e.seat, e.pull ?? e.effect, e.cost]);
    assert.deepEqual(decisions(logged.map(e => ({ ...e.data, type: e.type }))), decisions(events),
      'the recorder kept each accepted decision from both seats');
    if (practice) {
      await tap('back');
      await page.waitForURL(url => url.pathname === '/haul/');
      await page.locator('#next-bot').waitFor();
      latest = null;
      await openRival();
      await waitForState(s => s?.mode === 'rival', 'the play page opens competitive matchmaking');
      assert.deepEqual(errors, []);
      return;
    }
    const series = lang === 'tr';
    if (series) await tap('cloth-vote');
    await tap('rematch');
    await page.waitForFunction(() => document.body.dataset.round === '2' && document.getElementById('end').hidden);
    assert.equal(Boolean(latest.series), series, 'the server applied the chosen rematch rules');
    if (series) assert.equal(latest.series.game, 2);
    assert.deepEqual(errors, []);
    console.log(width + 'x' + height, lang, 'banks', states.at(-1).banks, 'first deposit tick', events.find(e => e.type === 'bank' && e.seat === seat)?.tick);
  } finally {
    await context.close();
    assert.deepEqual(errors, [], 'page errors during walk or shutdown');
  }
}

const browser = await chromium.launch();
try {
  for (const [w, h, lang] of [[320,568,'en'], [390,844,'en'], [768,1024,'en'], [1280,720,'en'], [320,568,'tr']])
    await walk(browser, w, h, lang);
} finally { await browser.close(); }
