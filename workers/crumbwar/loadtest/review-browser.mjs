// Start a local Wrangler server on port 8799. Run with PLAYWRIGHT=<directory with playwright>
// node workers/crumbwar/loadtest/review-browser.mjs. Use a fresh dev ladder with ARENA_SECRET set.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { INPUT, SNAP } from '../public/crumbwar/shared/proto.js';
import { tables } from '../public/haul/lobby-words.js';

const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const { chromium, devices } = require('playwright');
const base = 'http://127.0.0.1:8799';
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 320, height: 640 } });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  for (const file of ['i18n.js', 'save.js']) {
    const path = fileURLToPath(new URL('../../../experiments/kit/' + file, import.meta.url));
    await page.route(base + '/kit/' + file, route => route.fulfill({ path, contentType: 'text/javascript' }));
  }
  await page.route('https://human.adamwhite.work/**', route => route.abort());
  for (const mode of ['classic', 'feast', 'rush']) {
    const path = mode === 'classic' ? '' : mode + '/';
    await page.goto(base + '/crumbwar/' + path + '?lang=en&labRunSource=agent');
    const language = page.locator('#language');
    await language.waitFor();
    for (const lang of ['en', 'tr']) {
      if (lang === 'tr') await language.click();
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      const clipped = await page.evaluate(() => {
        const card = document.querySelector('#card');
        // The rebuilt home shows mode cards (or one spotlight with mode tabs); hidden controls are not checked.
        const shown = [...card.querySelectorAll('nav a, #language, button')].filter(el => el.getClientRects().length);
        if (!shown.some(el => el.id === 'language')) return ['#language hidden'];
        return shown.filter(el => {
          const r = el.getBoundingClientRect();
          return r.right > innerWidth + 1 || r.left < -1 || card.scrollLeft !== 0;
        }).map(el => el.textContent.trim());
      });
      assert.deepEqual(clipped, [], mode + '/' + lang + ' controls must fit at 320 CSS pixels');
    }
  }
  console.log('PASS all three mode menus fit at 320 CSS pixels in English and Turkish');

  await page.locator('#play').click();
  await page.waitForFunction(() => window.crumbwar?.state.alive);
  // Observe the real send after it succeeds. Capture snapshots on that socket to verify the server ack.
  await page.evaluate(({ input, snap }) => {
    window.inputs = []; window.lastAck = 0;
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (bytes) {
      send.call(this, bytes);
      if (bytes[0] !== input) return;
      if (!window.inputs.length) this.addEventListener('message', e => {
        const r = new DataView(e.data);
        if (r.getUint8(0) === snap) window.lastAck = r.getUint16(5, true);
      });
      window.inputs.push({ seq: bytes[1] | bytes[2] << 8, flags: bytes[4] });
    };
  }, { input: INPUT, snap: SNAP });
  const cdp = await context.newCDPSession(page);
  for (const event of ['blur', 'pagehide']) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 65, y: 450 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 120, y: 450 }] });
    await page.waitForFunction(() => window.inputs.at(-1)?.flags & 1);
    const sent = await page.evaluate(event => {
      const n = window.inputs.length;
      window.dispatchEvent(new Event(event));
      return window.inputs.slice(n);
    }, event);
    assert.deepEqual(sent.map(i => i.flags), [0], event + ' must send neutral before the handler returns');
    await page.waitForFunction(seq => window.lastAck === seq, sent[0].seq);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  console.log('PASS blur and pagehide sent neutral synchronously and the local room acknowledged each input');

  await page.route('https://human.adamwhite.work/lab/api/linked', route => route.fulfill({
    status: 200, headers: { 'access-control-allow-origin': base, 'access-control-allow-headers': 'content-type' },
  }));
  await page.evaluate(() => localStorage.setItem('hf-lab-send-localhost', '1'));
  for (const [width, height, path, home] of [
    [640, 480, 'feast/', 'spotlight'], [640, 480, '', 'cards'],
    [360, 640, 'feast/', 'spotlight'], [390, 844, 'feast/', 'spotlight'],
    [360, 640, '', 'cards'], [390, 844, '', 'cards'],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(base + '/crumbwar/' + path + '?lang=en&labRunSource=agent&home=' + home);
    await page.locator('#lab .lab-notice').waitFor();
    await page.locator('#lab .lab-toggle').waitFor();
    for (const lang of ['en', 'tr']) {
      if (lang === 'tr') await page.locator('#language').click();
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      if (width > height) {
        assert.equal(await page.locator('#card').evaluate(card => getComputedStyle(card).display), 'block');
        assert.equal(await page.locator('#mode-grid').evaluate(grid => getComputedStyle(grid).maxHeight), 'none');
        continue;
      }
      assert.ok(await page.locator('#card').evaluate(card => {
        const grid = card.querySelector('#mode-grid'), g = grid.getBoundingClientRect();
        const c = card.getBoundingClientRect(), n = card.querySelector('#lab').getBoundingClientRect();
        const p = card.querySelector('#play').getBoundingClientRect();
        return !card.scrollTop && !grid.scrollTop && n.height > 0 && n.top >= Math.max(0, c.top, g.bottom)
          && n.bottom <= Math.min(innerHeight, c.bottom) && p.top >= g.top && p.bottom <= g.bottom;
      }), `${width} ${home} ${lang}: primary Play and recording controls fit in separate rows before scrolling`);
      for (const button of await page.locator('.mode-play:visible').all()) {
        await button.scrollIntoViewIfNeeded();
        assert.ok(await button.evaluate(el => {
          const r = el.getBoundingClientRect();
          return r.bottom <= document.querySelector('#lab').getBoundingClientRect().top
            && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
        }), `${width} ${home} ${lang}: each Play button can be tapped above the notice`);
      }
      await page.locator('#card').evaluate(card => { card.scrollTop = card.querySelector('#mode-grid').scrollTop = 0; });
    }
  }
  await page.locator('#play').click();
  await page.waitForFunction(() => window.crumbwar?.state.alive);
  const recorded = page.waitForRequest(request => {
    if (request.method() !== 'POST' || !request.url().endsWith('/lab/api/linked')) return false;
    const record = JSON.parse(gunzipSync(request.postDataBuffer()));
    return record.game === 'crumbwar' && record.kind === 'run' && record.data.start?.home === 'cards';
  });
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await recorded;
  console.log('PASS Crumbwar Play and recording controls fit at 360×640 and 390×844 and Play starts a recorded run');

  await context.close();
  for (const width of [390, 1280]) {
    const homeContext = await browser.newContext({ viewport: { width, height: 844 } });
    try {
      await homeContext.route('https://human.adamwhite.work/**', route => route.abort());
      const homePage = await homeContext.newPage();
      for (const lang of ['en', 'tr']) {
        for (const home of ['climb', 'doors', 'arena']) {
          await homePage.goto(base + '/haul/?' + new URLSearchParams({ home, lang }));
          const primary = homePage.locator(home === 'climb' ? '#next-bot' : '#ranked');
          await primary.waitFor();
          assert.equal(await homePage.locator('#duels').getAttribute('data-home'), home);
          assert.equal(await homePage.locator('html').getAttribute('lang'), lang);
          assert.equal(await homePage.locator('#preview').isVisible(), home === 'arena');
          assert.equal(await homePage.locator('#pick-bot').isVisible(), home === 'doors');
          assert.equal(await homePage.locator('#rating').innerText(), '1500');
          for (const el of [primary, homePage.locator('#rating'), homePage.locator('#rank-label')]) {
            const rect = await el.boundingBox();
            assert.ok(rect && rect.y >= 0 && rect.y + rect.height <= 844,
              home + '/' + lang + ' entry controls visible before scrolling');
          }
          if (home === 'doors') await homePage.locator('#pick-bot').click();
          if (home === 'arena') assert.equal(await homePage.locator('#tab-bots').getAttribute('aria-expanded'), 'true');
          const bots = homePage.locator('#bot-list [data-bot]');
          await bots.first().waitFor();
          assert.equal(await bots.count(), 6);
          const habits = await bots.locator('p').allTextContents();
          assert.equal(habits.filter(line => line === tables[lang].hiddenHabit).length, 5);
          assert.equal(await homePage.locator('#bot-list .ladder-player').isVisible(), true);
          assert.ok(await homePage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            home + '/' + lang + ' fits at ' + width);
        }
      }
    } finally { await homeContext.close(); }
  }
  console.log('PASS all three Haul homes at 390 and 1280 CSS pixels in English and Turkish');
  for (const lang of ['en', 'tr']) {
    const mobile = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } };
    const host = await browser.newContext(mobile);
    const rival = await browser.newContext(mobile);
    try {
      const a = await host.newPage(), b = await rival.newPage();
      for (const p of [a, b]) {
        p.setDefaultTimeout(12_000);
        await p.route('https://human.adamwhite.work/**', route => route.abort());
      }
      // Exercise the real browser cookie jar with only the path that pre-move guests had.
      const enrolled = await host.request.post(base + '/crumbwar/api/arena/haul/guest', {
        headers: { Origin: base }, data: {},
      });
      assert.equal(enrolled.status(), 200);
      const alias = (await enrolled.json()).profile.alias;
      await host.clearCookies({ path: '/haul/api/arena/' });
      const old = '/crumbwar/duels/haul/?lang=' + lang;
      const redirect = await host.request.get(base + old, { maxRedirects: 0 });
      assert.equal(redirect.status(), 301);
      const lobby = await a.goto(base + old + '#kept');
      assert.equal(new URL(a.url()).pathname, '/haul/');
      assert.equal(new URL(a.url()).hash, '#kept');
      assert.doesNotMatch(lobby.headers()['x-robots-tag'] || '', /noindex/i);
      const crumbwar = await host.request.get(base + '/crumbwar/');
      assert.doesNotMatch(crumbwar.headers()['x-robots-tag'] || '', /noindex/i);
      assert.equal(await a.title(), 'Haul');
      await a.locator('#ranked').waitFor();
      const bots = a.locator('#bot-list [data-bot]');
      await bots.first().waitFor();
      assert.equal(await bots.count(), 6);
      assert.equal(await bots.locator('button').count(), (await (await host.request.get(base + '/haul/api/arena/status')).json()).bots.filter(bot => bot.unlocked).length);
      assert.ok((await bots.first().innerText()).includes(tables[lang]['name-practice']));
      assert.equal(await bots.first().locator('small').first().innerText(), tables[lang].practice);
      assert.equal(await bots.nth(2).locator('small').first().innerText(), tables[lang].eligible);
      for (const row of await bots.all()) {
        assert.match(await row.innerText(), /\d+ Elo/);
        assert.ok(await row.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      }
      await a.locator('#tab-you').click();
      assert.equal(await a.locator('#alias').inputValue(), alias, 'returning guest retains their original profile');
      await a.locator('#public-alias').check();
      await a.locator('#profile button').click();
      await a.locator('#tab-board').click();
      await a.locator('#board tr:not(.bot-marker)').first().waitFor();
      const standings = await a.locator('#board tr').evaluateAll(rows => rows.map(row => ({
        bot: row.classList.contains('bot-marker'), label: row.cells[0].textContent,
        elo: Number.parseInt(row.cells[1].textContent), detail: row.cells[2].textContent,
      })));
      assert.equal(standings.filter(row => row.bot).length, 6);
      let place = 0;
      for (const [index, row] of standings.entries()) {
        if (index) assert.ok(row.elo <= standings[index - 1].elo);
        if (row.bot) {
          assert.equal(row.detail, tables[lang].fixedBot);
          assert.doesNotMatch(row.label, /^#/);
        } else assert.ok(row.label.startsWith('#' + ++place + ' '));
      }
      await a.locator('#tab-you').click();
      await a.locator('#public-alias').uncheck();
      await a.locator('#profile button').click();
      await a.locator('#tab-board').click();
      await a.locator('#board tr:not(.bot-marker)').first().waitFor({ state: 'hidden' });
      await a.locator('#ranked').click();
      await a.locator('#queue-practice').click();
      await a.frameLocator('#queue-game iframe').locator('canvas').waitFor();
      await a.locator('#queue-practice').click();
      assert.match(await a.locator('#feedback').innerText(), /\d+:\d{2}/);
      assert.equal(await a.locator('#queue-practice').innerText(), tables[lang].whileWaiting);
      assert.equal(await a.locator('#cancel-queue').innerText(), tables[lang].leaveQueue);
      if (lang === 'tr') {
        await a.locator('#cancel-queue').click();
        await a.locator('#choices:visible').waitFor();
        console.log('PASS Turkish admission, standings and queue controls at 390 px');
        continue;
      }
      await a.locator('#fallback').waitFor({ timeout: 25_000 });
      const offer = (await (await host.request.get(base + '/haul/api/arena/status')).json()).offer;
      assert.ok(offer);
      const feedback = await a.locator('#offer-terms').innerText();
      assert.ok(feedback.includes(tables[lang]['name-' + offer.id]));
      assert.ok(feedback.includes(offer.elo + ' Elo'));
      assert.ok(feedback.includes(tables[lang][offer.reason]));
      await a.locator('#lobby-language').click();
      assert.ok((await a.locator('#offer-terms').innerText()).includes(tables.tr[offer.reason]));
      await a.locator('#queue-practice').click();
      const practice = a.frameLocator('#queue-game iframe');
      await practice.locator('#end').waitFor({ timeout: 65_000 });
      const queueButtons = a.locator('#play-card button:visible');
      assert.deepEqual((await queueButtons.evaluateAll(els => els.map(el => el.id))).sort(), ['cancel-queue', 'queue-practice']);
      assert.equal(await a.locator('#feedback').isVisible(), true);
      assert.equal(await practice.locator('html').getAttribute('lang'), 'tr');
      await a.locator('#lobby-language').click();
      await practice.locator('html[lang="en"]').waitFor();
      const endActions = practice.locator('#end').locator('button:visible, a:visible');
      assert.equal(await endActions.count(), 1);
      assert.equal(await endActions.first().getAttribute('id'), 'rematch');
      await endActions.first().click();
      await practice.locator('#end').waitFor({ state: 'hidden' });
      const wideAlias = 'W'.repeat(24);
      for (const [action, body] of [['guest', {}], ['profile', { alias: wideAlias, publicAlias: true, wasPublic: false }]]) {
        const response = await rival.request.post(base + '/haul/api/arena/' + action, { headers: { Origin: base }, data: body });
        assert.equal(response.status(), 200);
      }
      await b.goto(base + '/haul/?lang=tr');
      await b.locator('#ranked').click();
      await Promise.all([a, b].map(async p => {
        await p.waitForFunction(() => document.body.dataset.seat !== undefined &&
          document.querySelector('main.duel-game') && !document.querySelector('#queue-game iframe'));
        const back = p.locator('.duel-game header a:visible');
        assert.equal(await back.count(), 1);
        await p.locator('.duel-game[data-terminal]').waitFor({ timeout: 65_000 });
        assert.equal(await back.count(), 1);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      }));
      assert.equal(await a.locator('#tile-rival').innerText(), wideAlias);
      await a.locator('.duel-game #back').click();
      await a.locator('#bot-list [data-bot="practice"] button').click();
      await a.locator('.duel-game[data-terminal]').waitFor({ timeout: 65_000 });
      assert.ok((await a.locator('#match-kind').innerText()).includes(tables[lang].practice));
      assert.equal(await a.locator('#match-cue').isVisible(), false);
      await a.locator('#bot-rematch:visible').waitFor();
      assert.equal(await a.locator('#settled-rating').innerText(), tables[lang].practice);
      assert.equal(await a.locator('#bot-rematch:visible').innerText(), tables[lang].rematch);
      // Use this settled round to exercise both languages within a single browser walk.
      await a.locator('.duel-game #language').click();
      assert.equal(await a.locator('#match-cue').isVisible(), false);
      assert.equal(await a.locator('#settled-rating').innerText(), tables.tr.practice);
      assert.equal(await a.locator('#bot-rematch:visible').innerText(), tables.tr.rematch);
      await a.locator('.duel-game #language').click();
      await a.locator('.duel-game #back').click();
      await a.locator('#tab-results').click();
      assert.ok(!(await a.locator('#results li').first().innerText()).includes(tables[lang]['cue-practice']));
      assert.equal((await rival.request.post(base + '/haul/api/arena/profile', {
        headers: { Origin: base }, data: { alias: wideAlias, publicAlias: false },
      })).status(), 200);
      console.log('PASS 390 px ' + lang + ' lobby, named offer, queued Practice, ranked handoff and hidden first-loss cue');
    } finally {
      await host.close();
      await rival.close();
    }
  }
} finally {
  await browser.close();
}
