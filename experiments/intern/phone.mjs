// The phone harness supplies a local origin and intercepts all game lab traffic.
import assert from 'node:assert/strict';
import { view } from './sim.js';
import { THEME_IDS, THEMES } from './themes.js';

const SAVE = 'intern:run:v1';
const text = (page, selector) => page.locator(selector).innerText();
const tap = (page, selector) => page.locator(selector).tap();
const snapshot = page => page.evaluate(() => window.internState());
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE);
const nap = ms => new Promise(resolve => setTimeout(resolve, ms));

async function layout(page, where, compactControls = []) {
  const size = page.viewportSize();
  const fit = await page.evaluate(selectors => {
    const paper = document.querySelector('#picture svg');
    const image = paper?.getBoundingClientRect();
    const controls = selectors.map(selector => {
      const r = document.querySelector(selector)?.getBoundingClientRect();
      return { selector, fits: r && r.width > 0 && r.height > 0 && r.left >= -1 && r.top >= -1 &&
        r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 };
    });
    return { picture: Boolean(image?.width && image.height && paper.querySelector('path')), controls,
      width: document.documentElement.clientWidth, scrollWidth: document.scrollingElement.scrollWidth };
  }, compactControls);
  assert.equal(fit.picture, true, `${where}: missing illustration`);
  assert.equal(fit.width, size.width, `${where}: the layout widened the viewport`);
  assert.ok(fit.scrollWidth <= size.width + 1, `${where}: sideways scroll at ${fit.scrollWidth}px`);
  assert.deepEqual(fit.controls.filter(control => !control.fits).map(control => control.selector), [],
    `${where}: controls do not fit at the top of the screen`);
}

async function setGauge(page, target) {
  const gauge = page.locator('#gauge');
  let value = Number(await gauge.inputValue());
  while (value !== target) {
    const step = value < target ? 1 : -1;
    await gauge.press(step > 0 ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForFunction(next => window.internState().state.bench.gauge === next,
      value + step, { timeout: 4000 });
    const next = Number(await gauge.inputValue());
    assert.equal(next, value + step, 'the gauge responds to one keyboard step');
    value = next;
  }
}

function checkLab(records) {
  const events = [];
  for (const record of records) {
    assert.equal(record.runSource, 'agent');
    if (record.kind !== 'run') continue;
    const { data } = record;
    for (const part of [data, data.sofar].filter(Boolean)) {
      if (part.start) {
        assert.deepEqual(Object.keys(part.start).sort(), ['lang', 'look', 'sound', 'stage', 'theme']);
        assert.ok(THEME_IDS.includes(part.start.theme));
        assert.ok(['en', 'tr'].includes(part.start.lang));
        assert.ok(['print', 'blueprint'].includes(part.start.look));
        assert.ok(['on', 'off'].includes(part.start.sound));
        assert.ok(Number.isInteger(part.start.stage) && part.start.stage >= 0 && part.start.stage <= 6);
      }
      for (const event of part.events) {
        events.push(event);
        assert.deepEqual(Object.keys(event).sort(), ['data', 't', 'type']);
        assert.ok(Number.isFinite(event.t));
        if (event.type === 'prestige') {
          assert.deepEqual(Object.keys(event.data), ['stage']);
          assert.ok(Number.isInteger(event.data.stage) && event.data.stage >= 1 && event.data.stage <= 6);
        } else {
          assert.equal(event.type, 'setting', 'an unspecified event was uploaded');
          assert.deepEqual(Object.keys(event.data).sort(), ['def', 'from', 'name', 'to']);
          const allowed = { look: ['print', 'blueprint'], sound: ['on', 'off'], theme: THEME_IDS }[event.data.name];
          assert.ok(allowed, 'an unspecified setting was uploaded');
          for (const key of ['def', 'from', 'to']) assert.ok(allowed.includes(event.data[key]));
        }
      }
    }
    if (data.summary !== null) assert.deepEqual(data.summary, { worlds: 3 });
  }
  assert.ok(events.some(e => e.type === 'setting' && e.data.name === 'look' && e.data.to === 'blueprint'));
  assert.ok(events.some(e => e.type === 'setting' && e.data.name === 'sound' && e.data.to === 'off'));
  assert.ok(events.some(e => e.type === 'setting' && e.data.name === 'theme' && e.data.to === 'garden'));
  assert.deepEqual([...new Set(events.filter(e => e.type === 'prestige')
    .map(e => e.data.stage))].sort(), [1, 2, 3, 4, 5, 6]);
  const wins = records.filter(r => r.kind === 'run' && r.data.final && r.data.outcome === 'won');
  assert.equal(wins.length, 1, 'the browser sent one finish');
  assert.deepEqual(wins[0].data.summary, { worlds: 3 });
  assert.equal(records.filter(r => r.kind === 'events' && r.runId === wins[0].runId).length, 1,
    'the finished run has one dashboard record');
}

export async function checkInternPhone(page, { base, shot, labSent, until }) {
  const phoneSize = page.viewportSize();
  const runRecords = () => labSent(page).filter(record => record.game === 'intern');
  const waitScreen = (screen, label = screen) => until(page, screen => window.internState?.().screen === screen,
    label, 8000, screen);
  const waitStage = stage => until(page, stage => window.internState().state.stage === stage,
    `chapter ${stage + 1}`, 8000, stage);
  const waitBench = phase => until(page, phase => window.internState().state.bench.phase === phase,
    `lamp ${phase}`, 8000, phase);
  const waitOrder = choice => until(page, choice => window.internState().state.order?.choice === choice,
    `committed order ${choice}`, 8000, choice);
  const waitOptions = open => until(page, open => window.internState().paused === open,
    open ? 'options open' : 'options closed', 8000, open);
  const skip = seconds => page.clock.fastForward(Math.ceil(seconds * 1000));
  const title = () => text(page, '#heading');

  async function compactDecision(label, choices) {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const controls = ['#language', '#pause', ...choices, '#bench', '#chain'];
    for (const language of ['tr', 'en']) {
      assert.equal(await page.locator('html').getAttribute('lang'), language);
      assert.equal(await page.locator('#actions button').count(), choices.length);
      await layout(page, `320px ${label}, ${language}`, controls);
      await tap(page, '#language');
    }
    await page.setViewportSize(phoneSize);
  }

  await page.addInitScript(() => {
    if (location.pathname === '/intern/') localStorage.setItem('hf-lab-send-localhost', '1');
  });
  await page.clock.install();
  await page.goto(`${base}/intern/?lang=en&labRunSource=agent`);
  await waitScreen('menu');
  assert.equal(await title(), 'Intern to CEO');
  assert.equal(await page.evaluate(() => window.audioLog?.made ?? 0), 0);
  assert.ok(await page.locator('#recording').isVisible());
  await layout(page, 'phone cover', ['#play', '#pause', '#language']);

  await page.setViewportSize({ width: 320, height: 568 });
  await layout(page, '320px cover', ['#play']);
  await tap(page, '#pause');
  await waitOptions(true);
  assert.equal(await text(page, '#optionsTitle'), 'Options');
  assert.equal(await page.locator('[data-setting="look"] [data-value="print"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('[data-setting="sound"] [data-value="on"]').getAttribute('aria-pressed'), 'true');
  await layout(page, '320px options', ['#resume']);
  await tap(page, '#resume');
  await waitOptions(false);
  await tap(page, '#language');
  assert.equal(await title(), 'Stajyerden CEO’ya');
  await layout(page, '320px Turkish cover', ['#play']);
  await tap(page, '#language');

  // First visit: the theme picker sits under Play. A garden pick redraws the cover; the run below plays the lamp.
  assert.equal(await page.locator('.themes button').count(), THEME_IDS.length);
  assert.equal(await page.locator('#theme-lamp').getAttribute('aria-pressed'), 'true');
  await tap(page, '#theme-garden');
  await until(page, () => document.body.dataset.theme === 'garden', 'the garden theme is drawn');
  assert.equal(await text(page, '#story'), THEMES.garden.en.titleStory);
  assert.equal(await page.locator('#theme-garden').getAttribute('aria-pressed'), 'true');
  await layout(page, '320px garden cover', ['#play', '#theme-garden']);
  await tap(page, '#theme-lamp');
  await until(page, () => document.body.dataset.theme === 'lamp', 'the lamp theme is drawn again');

  await tap(page, '#play');
  await waitScreen('play');
  assert.equal(await page.locator('.themes').count(), 0, 'the theme picker stays on the cover');
  assert.equal(await page.locator('#actions button').count(), 1);
  await layout(page, '320px first repair', ['#open']);
  await shot(page, 'intern-bench-320');
  await tap(page, '#open');
  await waitBench('open');
  const first = (await snapshot(page)).state.bench;
  assert.equal(first.phase, 'open');
  await tap(page, '#test');
  await until(page, () => window.internState().state.bench.failed, 'the failed fit stays at the bench');
  let run = (await snapshot(page)).state;
  assert.equal(run.bench.failed, true);
  assert.deepEqual([run.bench.kind, run.bench.target, run.manual], [first.kind, first.target, 0]);
  assert.match(await text(page, '#story'), /out of position/);
  await layout(page, '320px failed fit', ['#gauge', '#test']);
  await setGauge(page, first.target);
  await tap(page, '#test');
  await waitBench('lit');
  run = (await snapshot(page)).state;
  assert.deepEqual([run.bench.phase, run.bench.quality, run.manual], ['lit', 2, 1]);
  assert.equal(await title(), 'The lamp is lit');
  assert.equal(await page.locator('#handoff').count(), 0);

  async function repairNext() {
    if (await page.locator('#next').count()) await tap(page, '#next');
    await tap(page, '#open');
    await waitBench('open');
    const target = (await snapshot(page)).state.bench.target;
    await setGauge(page, target);
    await tap(page, '#test');
    await waitBench('lit');
    assert.equal((await snapshot(page)).state.bench.quality, 2);
  }

  await repairNext();
  assert.notEqual((await snapshot(page)).state.bench.kind, first.kind);
  await tap(page, '#handoff');
  await until(page, () => Boolean(window.internState().state.solo), 'Mina starts the solo repair');
  run = (await snapshot(page)).state;
  assert.equal(run.stage, 0);
  assert.ok(run.solo);
  assert.equal(await page.locator('#a, #b').count(), 0);
  await skip(view(run).phaseEta + 0.5);
  await until(page, () => window.internState().state.solo?.phase >= 1, 'Mina advances the repair');
  run = (await snapshot(page)).state;
  assert.equal(run.stage, 0);
  assert.ok(run.solo.phase >= 1 && run.jobs === 0);
  await skip(view(run).soloEta + 1);
  await until(page, () => window.internState().state.stage === 1, 'Mina’s completed solo opens the workshop');
  assert.equal((await snapshot(page)).state.jobs, 1);
  await layout(page, '320px workshop');

  await page.setViewportSize(phoneSize);
  assert.match(await text(page, '#a'), /−1 recovered contact/);
  assert.match(await text(page, '#b'), /−4 cash/);
  await tap(page, '#language');
  assert.equal(await page.locator('html').getAttribute('lang'), 'tr');
  assert.match(await text(page, '#a'), /Çıkma kontak kullan/);
  assert.match(await text(page, '#b'), /Yeni parça al/);
  await layout(page, 'Turkish workshop', ['#a', '#b']);
  await tap(page, '#a');
  await waitOrder('a');
  const order = (await snapshot(page)).state.order;
  assert.equal(order.choice, 'a');
  await skip(15);
  await until(page, () => window.internState().state.jobs > 1, 'the apprentice completes another lamp');
  run = (await snapshot(page)).state;
  assert.ok(run.jobs > 1, 'Mina keeps repairing while a shop order runs');
  assert.equal(run.completed[1], 0);

  await tap(page, '#pause');
  await waitOptions(true);
  await tap(page, '#toMenu');
  await waitScreen('menu');
  assert.equal(runRecords().filter(r => r.data?.final).length, 0, 'returning to the cover ended the run');
  const beforeReload = await saved(page);
  assert.equal(beforeReload.state.order.choice, 'a');
  await page.reload();
  await waitScreen('menu', 'cover after a real reload');
  assert.equal(await title(), 'Stajyerden CEO’ya');
  assert.deepEqual((await snapshot(page)).state.order, beforeReload.state.order);

  const stale = await page.context().newPage();
  // A background tab can miss notifications until it runs again. Reproduce an older loaded cover while the primary
  // settles the shared save. The second page never writes the fixture or starts a fresh run.
  await stale.addInitScript(key => window.addEventListener('storage', event => {
    if (event.key === key) event.stopImmediatePropagation();
  }, true), SAVE);
  await stale.goto(page.url());
  await until(stale, () => window.internState?.().screen === 'menu', 'second loaded cover');
  assert.deepEqual((await snapshot(stale)).state.order, beforeReload.state.order);
  await page.bringToFront();
  await tap(page, '#play');
  await waitScreen('play');
  await tap(page, '#pause');
  await waitOptions(true);
  await tap(page, '[data-setting="look"] [data-value="blueprint"]');
  await tap(page, '[data-setting="sound"] [data-value="off"]');
  assert.equal(await page.locator('body').getAttribute('data-look'), 'blueprint');
  // A theme change in Options re-skins the running order and is written into the run save.
  await tap(page, '[data-setting="theme"] [data-value="kitchen"]');
  await until(page, () => document.body.dataset.theme === 'kitchen', 'the kitchen theme in Options');
  assert.equal(await text(page, '#heading'), THEMES.kitchen.tr.a1);
  await until(page, key => JSON.parse(localStorage.getItem(key)).theme === 'kitchen', 'the save names the theme', 8000, SAVE);
  await tap(page, '[data-setting="theme"] [data-value="lamp"]');
  await until(page, () => document.body.dataset.theme === 'lamp', 'the lamp theme in Options');
  assert.equal(await text(page, '#heading'), THEMES.lamp.tr.a1);
  await tap(page, '#resume');
  await waitOptions(false);
  await tap(page, '#bench');
  await until(page, () => window.internState().bench, 'the bench reopens during an order');
  await repairNext();
  assert.equal((await snapshot(page)).state.order.end, order.end - 8000);
  await tap(page, '#role');
  await until(page, () => !window.internState().bench, 'the active order reopens');

  async function completeOrder() {
    const current = (await snapshot(page)).state;
    assert.ok(current.order, 'the chosen order is running');
    await skip(view(current).eta + 1);
    await until(page, () => window.internState().state.order === null, 'elapsed time completed the order');
    return (await snapshot(page)).state;
  }

  run = await completeOrder();
  assert.equal(run.completed[1], 1);
  assert.equal((await snapshot(stale)).state.completed[1], 0, 'the second cover still holds the earlier state');
  assert.equal((await snapshot(stale)).state.manual, 2, 'the second cover missed the latest hand repair');
  await stale.evaluate(() => dispatchEvent(new Event('pagehide')));
  await nap(250);
  const afterStale = (await saved(page)).state;
  assert.equal(afterStale.completed[1], 1, 'a stale cover overwrote completed work');
  assert.equal(afterStale.manual, 3, 'a stale cover overwrote the latest hand repair');
  await stale.close();
  for (let stage = 1; stage <= 5; stage++) {
    assert.equal(run.stage, stage);
    const startingCount = run.completed[stage];
    for (let i = startingCount; i < 3; i++) {
      const choice = i === 1 ? 'b' : 'a';
      await tap(page, `#${choice}`);
      await waitOrder(choice);
      run = await completeOrder();
      assert.equal(run.completed[stage], i + 1);
    }
    await skip(2);
    assert.equal((await snapshot(page)).state.stage, stage, 'the game did not decide to promote');
    if (stage === 1) await compactDecision('workshop handoff', ['#handoff', '#a', '#b']);
    await tap(page, '#handoff');
    await waitStage(stage + 1);
    run = (await snapshot(page)).state;
    assert.equal(run.stage, stage + 1);
    await layout(page, `chapter ${stage + 2}`);
  }

  await compactDecision('planetary choices', ['#a', '#b']);
  assert.match(await text(page, '#a'), /Aktarma noktası hazırla/);
  assert.match(await text(page, '#b'), /Doğrudan uç/);
  await tap(page, '#a');
  await waitOrder('a');
  run = (await snapshot(page)).state;
  assert.equal(view(run).leg, 'relay');
  await skip((run.order.launch - run.elapsed * 1000) / 1000 + 1);
  await until(page, () => document.querySelector('#statusLabel').textContent.includes('Uçuşta'), 'the relay flight launches');
  run = (await snapshot(page)).state;
  assert.equal(view(run).leg, 'flight');
  assert.match(await text(page, '#statusLabel'), /Uçuşta/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.locator('.route-packet').evaluate(el => getComputedStyle(el).animationName), 'none');
  await shot(page, 'intern-crossing-tr');
  run = await completeOrder();
  assert.deepEqual([run.worlds, run.relays], [1, 1]);
  await tap(page, '#b');
  await waitOrder('b');
  run = await completeOrder();
  assert.equal(run.worlds, 2);
  assert.equal(run.done, false);
  await tap(page, '#b');
  await waitOrder('b');
  const lastFlight = (await snapshot(page)).state;
  await tap(page, '#pause');
  await waitOptions(true);
  await tap(page, '#toMenu');
  await waitScreen('menu', 'cover during the third flight');
  await skip(view(lastFlight).eta + 1);
  await tap(page, '#play');
  await waitScreen('finish', 'the final arrival is shown after returning from the cover');
  run = (await snapshot(page)).state;
  assert.equal(run.worlds, 3);
  assert.equal(await title(), 'Her yerleşimde ışık var');
  assert.equal(await page.locator('#ledger > ol > li').count(), 7);
  assert.deepEqual(run.first, { kind: first.kind, quality: 2 });
  const origin = await text(page, '#facts');
  assert.match(origin, /İlk lamba/);
  assert.match(origin, first.kind === 0 ? /Yaprak kontak/i : /Yay kontak/i);
  assert.match(origin, /tam ayar/i);
  await layout(page, 'Turkish ending');
  await shot(page, 'intern-finish-tr');

  const route = page.locator('#route');
  if (await route.getAttribute('open') === null) await tap(page, '#route summary');
  const flights = page.locator('#route li');
  await flights.first().waitFor({ state: 'visible' });
  assert.equal(await flights.count(), 3);
  for (const [index, name] of ['Haven', 'Kestrel', 'Far Lantern'].entries()) {
    const flight = await flights.nth(index).innerText();
    const delivery = run.deliveries[index];
    const seconds = Math.round(delivery.arrived - delivery.departed);
    assert.ok(flight.includes(name), `ending flight ${index + 1} names ${name}`);
    assert.match(flight, new RegExp(`\\b${seconds} sn uçuş`), `${name} shows the actual ${seconds} seconds in flight`);
  }

  const hasWin = () => runRecords().some(r => r.kind === 'run' && r.data.final && r.data.outcome === 'won');
  for (let attempt = 0; attempt < 60 && !hasWin(); attempt++) await nap(100);
  assert.ok(hasWin(), 'the finish reached the intercepted lab endpoint');
  const terminal = await saved(page);
  assert.equal(terminal.state.done, true);
  await page.reload();
  await waitScreen('menu', 'cover after finishing');
  await tap(page, '#play');
  await waitScreen('finish', 'the saved ending opens again');
  await skip(30);
  assert.deepEqual(await saved(page), terminal);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('hub:results')).intern.wins), 1,
    'reopening the ledger did not count a second home win');
  await nap(400);
  checkLab(runRecords());
}
