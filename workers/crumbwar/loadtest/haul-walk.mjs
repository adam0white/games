// Against a fresh local wrangler dev on port 8799. Geometry, input, timing, recorder and sockets are real.
// Wrangler serves Crumbwar assets; the production site's kit files come from this checkout.
// The lab endpoint is intercepted before transmission. Files are numbered for blind review.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { unpackFrame } from '../public/crumbwar/haul/wire.js';
import { createHaul, botOrders, orderCrew, stepHaul } from '../public/crumbwar/haul/sim.js';

if (process.argv.length !== 3) throw new Error('Usage: node loadtest/haul-walk.mjs OUTPUT_DIRECTORY');
const output = resolve(process.argv[2]);
const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const { chromium } = require('playwright');
const origin = 'http://127.0.0.1:8799';

function replay(states, events, seat) {
  const first = states[0], end = states.at(-1);
  assert.equal(first.tick, 0, 'use a fresh local table');
  const s = createHaul(first.seed, { layout: first.layout, round: first.round });
  const accepted = events.filter(e => e.type === 'order' && e.seat === seat);
  const observations = [];
  while (!s.result) {
    for (const e of accepted.filter(e => e.tick === s.tick)) {
      assert.ok(orderCrew(s, seat, e.crew, e.job), 'a recorded player order must also be legal in replay');
    }
    botOrders(s, 1 - seat);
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
    page.on('requestfailed', request => errors.push(request.url() + ' ' + request.failure()?.errorText));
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
    const shot = async n => {
      const bounds = await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        // Range measures the painted text lines, including Turkish labels.
        const wraps = [...document.querySelectorAll('.score span, .actions b, .lab-notice')]
          .filter(el => el.textContent && el.getBoundingClientRect().height)
          .filter(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const lines = [...range.getClientRects()].filter(r => r.height);
            return lines.some(r => r.top > lines[0].bottom - 1);
          }).map(el => el.textContent);
        return { width: document.documentElement.scrollWidth, top: rect('header').top,
          bottom: rect('.command-region').bottom, board: rect('.arena').height, wraps };
      });
      assert.ok(bounds.width <= width + 1, 'no horizontal scroll at frame ' + n);
      assert.ok(Math.abs(bounds.top) < 2 && Math.abs(bounds.bottom - height) <= 12,
        'header and controls reach the viewport edges at frame ' + n);
      assert.ok(bounds.board > height * .4, 'the board gets the available height at frame ' + n);
      assert.deepEqual(bounds.wraps, [], 'score, action and recording labels fit on one line');
      await page.screenshot({ path: join(dir, '0' + n + '.png') });
    };
    await page.goto(origin + '/crumbwar/haul/?labRunSource=agent&lang=' + lang);
    await page.locator('.lab-notice').waitFor();
    await page.waitForFunction(() => !document.getElementById('play').disabled);
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    assert.ok(await page.locator('.lab-notice').evaluate(notice => {
      const r = notice.getBoundingClientRect(), card = notice.closest('.card').getBoundingClientRect();
      return r.height > 0 && r.top >= Math.max(0, card.top) && r.bottom <= Math.min(innerHeight, card.bottom);
    }), 'the complete notice is visible before Play');
    await geometry(page, ['play', 'gear', 'language']);
    assert.equal(await page.locator('#preferences').isVisible(), false);
    await tap('gear');
    for (const control of ['[data-setting="grooves"]', '[data-setting="cloth"]', '.lab-toggle input']) {
      assert.ok(await page.locator(control).isVisible(), control + ' is available in settings');
    }
    await tap('gear');
    await shot(1);
    await tap('play');
    await page.waitForFunction(() => document.body.dataset.seat !== undefined);
    assert.equal(seat, 0, 'start against a fresh room on port 8799');
    const waitForTick = async tick => {
      const deadline = Date.now() + 15_000;
      while ((states.at(-1)?.tick ?? -1) < tick && Date.now() < deadline)
        await new Promise(done => setTimeout(done, 25));
      assert.ok(states.at(-1)?.tick >= tick, 'room reached tick ' + tick);
    };
    await tap('crew-1-sugar');
    await page.waitForFunction(() => Number(document.body.dataset.accepted) === 1);
    await shot(2);
    await waitForTick(100);
    await tap('crew-0-pull');
    await page.waitForFunction(() => Number(document.getElementById('your-score').textContent) > 0);
    await shot(3);
    await waitForTick(220);
    await tap('crew-1-pull');
    await page.waitForFunction(() => document.body.dataset.grips === '2,1');
    await shot(4);
    const controls = ['crew-0-pull', 'crew-0-sugar', 'crew-1-pull', 'crew-1-sugar'];
    await geometry(page, controls);
    const painted = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.setViewportSize({ width: height, height: width });
    await painted();
    await page.setViewportSize({ width, height });
    await painted();
    await geometry(page, controls);
    const orderRects = await page.locator('[data-order]').evaluateAll(els => els.map(el => {
      const { left, right, top, bottom } = el.getBoundingClientRect();
      return { left, right, top, bottom };
    }));
    await page.locator('#end').waitFor({ timeout: 60_000 });
    await geometry(page, ['rematch', 'cloth-vote']);
    const overlapsOrders = await page.locator('#rematch').evaluate((button, rects) => {
      const r = button.getBoundingClientRect();
      return rects.some(c => r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top);
    }, orderRects);
    assert.equal(overlapsOrders, false, 'a tap aimed at a live order can never hit Rematch');
    const clippedTiles = await page.locator('.heaps').evaluate(row => {
      const bounds = row.getBoundingClientRect();
      return [...row.children].filter(tile => {
        const r = tile.getBoundingClientRect();
        return r.left < bounds.left - 1 || r.right > bounds.right + 1 || tile.scrollWidth > tile.clientWidth + 1;
      }).map(tile => tile.textContent);
    });
    assert.deepEqual(clippedTiles, [], 'both labelled delivery tiles must fit in the sheet');
    await shot(5);
    assert.ok(states.some(s => s.cracker.x > 0.02), 'rival moved the unlocked cracker');
    assert.ok(events.some(e => e.type === 'majority' && e.dir === -1 && e.grips[1] > 0 && e.tick > 200), 'late reinforcement reversed an opposed pull');
    replay(states, events, seat);
    // Envelopes can contain a split trace. Match parts by runId, never by arrival order.
    const deadline = Date.now() + 5000;
    let final;
    while (!(final = records.find(r => r.kind === 'run' && r.data.final && r.data.start?.mode === 'haul')) && Date.now() < deadline)
      await new Promise(done => setTimeout(done, 50));
    assert.ok(final, 'actual kit sent the completed run to the intercepted receiver');
    assert.equal(final.runSource, 'agent');
    const logged = records.filter(r => r.runId === final.runId && r.kind === 'run')
      .sort((a, b) => a.data.part - b.data.part).flatMap(r => r.data.events);
    const end = states.at(-1);
    assert.equal(final.data.outcome, end.result.winner === null ? 'tie' : end.result.winner === seat ? 'won' : 'lost');
    assert.equal(final.data.summary.score, end.banks[seat]);
    for (const type of ['order', 'grip', 'bank', 'horn'])
      assert.ok(logged.some(e => e.type === type), 'missing recorded ' + type);
    const mine = logged.filter(e => e.type === 'order' && e.data.seat === seat);
    assert.deepEqual(mine.map(e => e.data.tick), events.filter(e => e.type === 'order' && e.seat === seat).map(e => e.tick));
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
