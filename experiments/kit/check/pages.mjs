import { MAIN, STORY, slugOf } from '../../experiments/catalog.js';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { SMALL, LEFT } from '../../small/catalog.js';
// Every game Pocket lists or has listed: a past day can still draw one that left.
const POCKET = [...SMALL, ...LEFT];
import { SITE_NAME } from '../../all/site.js';
import { FACTS } from '../../all/facts.js';
import { iconUrl } from '../../all/icons.js';
import { NEWS } from '../../today/news.js';
import { fieldPoint, pointerDrag } from './lab-pages.mjs';
import { checkDay } from './clock.mjs';
import { keyPlay } from './keys.mjs';
import { playByKeys, watch } from '../../cinderhill/keys-check.mjs';
import { DAILIES, localDay } from '../../today/dailies.js';
import { lineZone } from '../daily.js';

// The site pages' language menu (all/top.js, 2026-12-10): the globe opens it; this picks the language not in use.
export async function pickLang(page) {
  // On a phone the rooms keep the language in Settings, behind the cog (all/rooms.css); the globe is there from 700 px.
  if (!await page.isVisible('#lang')) {
    await page.click('#gear'); await page.waitForSelector('#settings[open]');
    const to = await page.getAttribute('#settings [data-lang][aria-pressed=false]', 'data-lang');
    await page.click(`#settings [data-lang=${to}]`); await page.waitForSelector(`#settings[open] [data-lang=${to}][aria-pressed=true]`); // the sheet is drawn again
    if (await page.isVisible('#settings .sheet-x')) await page.click('#settings .sheet-x'); await page.waitForSelector('#settings[open]', { state: 'detached' }).catch(() => {}); return;
  }
  await page.click('#lang');
  await page.waitForSelector('#topLangMenu:not([hidden])');
  await page.click('#topLangMenu [role=menuitemradio][aria-checked=false]');
}

const stars = (n, first = 2) => [first, ...Array(n - 1).fill(0)];
const saved = (key, value, hint, extra = {}) => ({ [key]: JSON.stringify(value), [hint]: '1', ...extra });

// Night Vine: a tap on the field (or on the first-time hand) moves the lamp and starts growth.
async function moveVineLamp(page, { until, knob }) {
  const box = await page.locator('#field').boundingBox();
  const point = knob ? await knob.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect(), p = { x: x + width / 2, y: y + height / 2 };
    if (document.elementFromPoint(p.x, p.y)?.id !== 'field') throw new Error('hint is not over the field');
    return p;
  }) : { x: box.x + 270 * box.width / 360, y: box.y + 300 * box.height / 480 };
  const { lamp: before, time } = await page.evaluate(() => window.vineState());
  await page.touchscreen.tap(point.x, point.y);
  await until(page, ({ before, time }) => {
    const s = window.vineState();
    return s.started && s.time > time && Math.hypot(s.lamp.x - before.x, s.lamp.y - before.y) > 10;
  }, 'touch moves the lamp and starts growth', 8000, { before, time });
}

// Night Flock (was /lab/night-flock-2/, and keeps that page's storage keys). The dog runs to a held finger,
// lies down under a still one, and goes on an outrun after a sideways flick.
const flockSave = { v: 1, unlocked: 2, best: 31, sound: true, played: true };
const flockStars = { 1: 5 };
// Every daily played on that day, as each game saves it (today/dailies.js reads them). The glasshouse keeps the phone's own
// day until kit/daily.js SHARED_DAY_FROM.
const everyDaily = day => ({ 'lantern-daily': { d: day, s: 812 }, 'harvest-save': { v: 1, stars: [3], daily: { [day]: 75 } }, 'night-flock-2:daily': { date: day, stars: 7 }, 'night-vine:garden': { daily: { date: lineZone() === 'local' ? localDay() : day, stars: 3 } },
  'sling-save': { days: { [day]: { seeds: 3, seconds: 17, score: 994983 } } }, 'night-bells:daily': { v: 1, day, plays: 1, best: 40 }, 'wild2-face-shift:daily': { v: 1, day, best: 88 }, 'wild-pour:daily': { v: 1, day, off: 1, spilled: 0 } });
const flockDaily = { date: checkDay, stars: 3 }; // the page's Date is pinned to the same moment (clock.mjs)
async function driveFlock(page, { until }) {
  const at = await fieldPoint(page, 360, 520);
  const { x, y } = await page.evaluate(() => window.flockState().game.dog);
  await pointerDrag(page, at(x, y), at(x, y - 65), {
    afterMove: () => until(page, y => {
      const { game, pressed } = window.flockState();
      return game.started && pressed && game.dog.y <= y - 4;
    }, 'held drag moves the dog uphill', 4000, y),
  });
  await until(page, () => !window.flockState().pressed, 'dog releases after the drag');
}
async function commandFlock(page, { until }, command) {
  const at = await fieldPoint(page, 360, 520);
  const { dog, terrain } = await page.evaluate(() => window.flockState().game);
  const start = at(dog.x, dog.y);
  const acted = () => until(page, mode => window.flockState().game.dog.mode === mode, `dog obeys the ${command} command`, 4000, command);
  if (command === 'hold') {
    // The lesson ends when the lie-down has opened the gate, which it does within 125 units of it.
    const { gate } = terrain, spot = Math.hypot(dog.x - gate.x, dog.y - gate.y) < 105 ? start : at(gate.x, gate.y + 57);
    await pointerDrag(page, spot, spot, { beforeMove: acted });
    await acted();
    await until(page, () => window.flockState().game.terrain.gate.open, 'the lie-down opens the cross-gate', 18000);
    return;
  }
  const direction = Math.sign(terrain.outrun.x - dog.x);
  await pointerDrag(page, start, at(dog.x + direction * 70, dog.y - 5), { flick: true });
  await acted();
  await until(page, () => window.flockState().game.terrain.outrun.gathered, 'the dog gathers the bellwether');
}
// The lie-down lesson appears once sheep wait at the closed cross-gate, so the check first drives them there:
// short drags from the dog to a point below the lowest sheep, on the far side from the gate.
async function flockToGate(page) {
  await page.click('#play');
  const at = await fieldPoint(page, 360, 520);
  for (const end = Date.now() + 45000; Date.now() < end;) {
    const { game, picture } = await page.evaluate(() => window.flockState());
    assert.equal(game.status, 'play', 'the flock reaches the cross-gate before dark');
    if (picture === 'hold' && game.dog.mode !== 'hold') {
      // The sheep must still be waiting a moment after the finger lifts.
      await page.waitForTimeout(300);
      if (await page.evaluate(() => window.flockState().picture === 'hold')) return;
      continue;
    }
    const sheep = game.sheep.filter(s => s.status === 'field'), gate = game.terrain.gate;
    const rear = sheep.reduce((a, b) => a.y > b.y ? a : b);
    const dx = rear.x - gate.x, dy = rear.y - gate.y, far = Math.hypot(dx, dy) || 1;
    const aim = { x: Math.min(330, Math.max(30, rear.x + 18 * dx / far)), y: Math.min(505, rear.y + 18 * dy / far) };
    // Each contact is shorter than the 0.43 s a still finger needs to lay the dog down.
    await pointerDrag(page, at(game.dog.x, game.dog.y), at(aim.x, aim.y), { afterMove: () => page.waitForTimeout(220) });
  }
  assert.fail('sheep wait at the cross-gate');
}
const flockHints = ['drag', 'hold', 'outrun'].map((name, index) => ({
  name, selector: `#hint-${name} + .kit-hint`, key: `night-flock-2:hint-${name}`, canvas: '#field',
  delay: { drag: 6500, hold: 1200, outrun: 2200 }[name],
  ...(name === 'hold' ? { start: flockToGate, timing: { result: '.plate.cue-hold' } } : { timing: { start: '#play' } }),
  seed: { 'night-flock-2:save': JSON.stringify({ ...flockSave, unlocked: index + 1, played: false }) },
  input: name === 'drag' ? driveFlock : (page, checks) => commandFlock(page, checks, name),
}));

// Cinderhill's command-log check (pageRuns 'cinderhill orders'). Pointers are synthetic PointerEvents with their own ids;
// on Chromium a second part sends real touches through the DevTools protocol, so the browser makes the pointer events.
async function cinderhillOrders(page, { base, until }) {
  await page.goto(`${base}/notes/button.js`);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('cinderhill:hint', '1'); });
  await page.goto(`${base}/cinderhill/painter.html?ants=500`);
  await until(page, () => window.painter, 'painter script');
  await page.click('#play');
  await until(page, () => window.painter.state().screen === 'play', 'play');
  const ptr = steps => page.evaluate(steps => {
    const el = document.querySelector('#c');
    for (const [type, id, x, y, primary = id === 1] of steps) el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: primary, clientX: x, clientY: y, pressure: type === 'pointerup' || type === 'pointercancel' ? 0 : 0.5, bubbles: true, cancelable: true }));
  }, steps);
  const types = () => page.evaluate(() => window.painter.log().map(o => o.type));
  const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  const cx = w / 2, cy = h / 2;
  const stroke = (id, x0, y0, dx, dy, n = 4) => Array.from({ length: n }, (_, k) => ['pointermove', id, x0 + dx * (k + 1) / n, y0 + dy * (k + 1) / n]);
  const expected = [];
  const same = async what => {
    assert.deepEqual(await types(), expected, `${what}: the command log holds only the intended orders`);
    assert.equal(await page.evaluate(() => window.painter.state().preview), 0, `${what}: no preview left`);
  };
  // A clean stroke: one trail order on lift.
  await ptr([['pointerdown', 1, cx, cy], ...stroke(1, cx, cy, 20, -120)]);
  assert.deepEqual(await types(), [], 'no order while the finger is down');
  await ptr([['pointerup', 1, cx + 20, cy - 120]]);
  expected.push('trail'); await same('a clean stroke');
  // A pinch mid-stroke, the second finger up first, then the first finger up first.
  for (const firstUp of [2, 1]) {
    await ptr([['pointerdown', 1, cx - 30, cy], ...stroke(1, cx - 30, cy, 0, -40), ['pointerdown', 2, cx + 40, cy - 40],
      ...stroke(1, cx - 30, cy - 40, -30, 20), ...stroke(2, cx + 40, cy - 40, 30, -20)]);
    const other = firstUp === 1 ? 2 : 1;
    await ptr([['pointerup', firstUp, cx, cy], ...stroke(other, cx, cy, 25, 25), ['pointerup', other, cx + 25, cy + 25]]);
    await same(`a pinch mid-stroke, finger ${firstUp} up first`);
  }
  // A two-finger pan mid-stroke.
  await ptr([['pointerdown', 1, cx, cy], ...stroke(1, cx, cy, 0, -40), ['pointerdown', 2, cx + 60, cy - 40], ...stroke(1, cx, cy - 40, 50, 50), ...stroke(2, cx + 60, cy - 40, 50, 50),
    ['pointerup', 1, cx + 50, cy + 10], ['pointerup', 2, cx + 110, cy + 10]]);
  await same('a two-finger pan mid-stroke');
  // pointercancel mid-stroke (the browser took the touch, as for a scroll or a system gesture).
  await ptr([['pointerdown', 1, cx, cy], ...stroke(1, cx, cy, -60, -60), ['pointercancel', 1, cx - 60, cy - 60]]);
  await same('pointercancel mid-stroke');
  // A layer switch mid-stroke; the lift lands on the nest.
  await ptr([['pointerdown', 1, cx, cy], ...stroke(1, cx, cy, 40, -60)]);
  await page.click('#layer'); await until(page, () => window.painter.state().layer === 1, 'the nest layer');
  await ptr([...stroke(1, cx + 40, cy - 60, 20, 20), ['pointerup', 1, cx + 60, cy - 40]]);
  await same('a layer switch mid-stroke');
  await page.click('#layer'); await until(page, () => window.painter.state().layer === 0, 'back on the surface');
  // The page loses focus mid-stroke (a call comes in); the lift arrives after Resume.
  await ptr([['pointerdown', 1, cx, cy], ...stroke(1, cx, cy, -40, -80)]);
  await page.evaluate(() => dispatchEvent(new Event('blur'))); await until(page, () => window.painter.state().paused, 'blur pauses');
  await page.click('#resume'); await until(page, () => !window.painter.state().paused, 'resume');
  await ptr([['pointerup', 1, cx - 40, cy - 80]]);
  await same('a pause mid-stroke');
  // Alarm: a quick pinch gives nothing; a still hold gives a start, and the lift its end.
  await page.click('[data-tool="alarm"]');
  await ptr([['pointerdown', 1, cx, cy], ['pointerdown', 2, cx + 50, cy + 50], ...stroke(1, cx, cy, -30, -30), ...stroke(2, cx + 50, cy + 50, 30, 30)]);
  await page.waitForTimeout(600);
  await ptr([['pointerup', 2, cx + 80, cy + 80]]); await page.waitForTimeout(600); await ptr([['pointerup', 1, cx - 30, cy - 30]]);
  await same('a pinch with the alarm tool');
  await ptr([['pointerdown', 1, cx, cy]]);
  await until(page, () => window.painter.log().length > 1, 'a still hold sounds the alarm', 4000);
  await ptr([['pointerup', 1, cx, cy]]);
  expected.push('alarm', 'alarm'); await same('an alarm hold and lift');
  // Dig on the nest: a pinch gives nothing; a stroke gives dig orders.
  await page.click('#layer'); await until(page, () => window.painter.state().layer === 1, 'the nest layer');
  await page.click('[data-tool="dig"]');
  await ptr([['pointerdown', 1, cx, cy], ...stroke(1, cx, cy, 40, 0), ['pointerdown', 2, cx + 40, cy + 60], ...stroke(1, cx + 40, cy, 20, -20), ['pointerup', 2, cx + 40, cy + 60], ['pointerup', 1, cx + 60, cy - 20]]);
  await same('a pinch with the dig tool');
  await ptr([['pointerdown', 1, cx - 60, cy], ...stroke(1, cx - 60, cy, 120, 0), ['pointerup', 1, cx + 60, cy]]);
  expected.push('dig'); await same('a dig stroke');
  await page.click('#layer'); await until(page, () => window.painter.state().layer === 0, 'back on the surface');
  await page.click('[data-tool="trail"]');
  // Hold: time stops, a stroke still gives an order, queued for the tick that has not run; Go applies it (not late).
  await page.click('#hold'); await until(page, () => window.painter.state().held, 'hold');
  const t0 = await page.evaluate(() => window.painter.state().t);
  await ptr([['pointerdown', 1, cx, cy], ...stroke(1, cx, cy, -30, -100), ['pointerup', 1, cx - 30, cy - 100]]);
  expected.push('trail'); await same('a stroke while time is held');
  await page.waitForTimeout(500);
  const heldOrder = await page.evaluate(() => ({ t: window.painter.state().t, o: window.painter.log().at(-1) }));
  assert.equal(heldOrder.t, t0, 'no tick runs while held');
  assert.equal(heldOrder.o.state, 'queued');
  assert.equal(heldOrder.o.tick, t0);
  await page.evaluate(t0 => { window.__t0 = t0; }, t0);
  await page.click('#hold'); await until(page, () => !window.painter.state().held && window.painter.state().t > window.__t0 + 1, 'Go: time runs again');
  assert.equal(await page.evaluate(() => window.painter.log().at(-1).state), 'applied', 'the held order applied, not late');
  // Real touches (Chromium only): a pinch mid-stroke, then a clean stroke.
  if (page.context().browser().browserType().name() === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
    await touch('touchStart', [[1, cx, cy]]);
    for (let k = 1; k <= 4; k++) await touch('touchMove', [[1, cx, cy - 12 * k]]);
    await touch('touchStart', [[1, cx, cy - 48], [2, cx + 50, cy]]);
    for (let k = 1; k <= 4; k++) await touch('touchMove', [[1, cx - 8 * k, cy - 48 - 8 * k], [2, cx + 50 + 8 * k, cy + 8 * k]]);
    await touch('touchEnd', [[1, cx - 32, cy - 80]]);
    for (let k = 1; k <= 3; k++) await touch('touchMove', [[1, cx - 32 + 10 * k, cy - 80]]);
    await touch('touchEnd', []);
    await same('a real two-finger pinch mid-stroke');
    await touch('touchStart', [[1, cx, cy]]);
    for (let k = 1; k <= 6; k++) await touch('touchMove', [[1, cx + 5 * k, cy - 20 * k]]);
    await touch('touchEnd', []);
    expected.push('trail'); await same('a real clean stroke');
    await cdp.detach();
  }
  await until(page, () => window.painter.log().every(o => o.state !== 'queued'), 'every order reaches the sim');
  const states = await page.evaluate(() => window.painter.log().map(o => `${o.type}:${o.state}`));
  assert.deepEqual(states, expected.map(t => `${t}:applied`), 'every order applies');
  // Losing the picture pauses the colony. Continue closes the graphics dialog; Resume restarts play.
  if (await page.evaluate(() => window.painter.state().gl)) {
    assert.ok(await page.evaluate(() => window.painter.loseContext()), 'the lose-context extension is there');
    await until(page, () => window.painter.state().glLosses === 1, 'the context is lost');
    const { t, paused, gl } = await page.evaluate(() => window.painter.state());
    assert.ok(paused && !gl && await page.isVisible('#nogl[open]'), 'context loss pauses play and shows the graphics dialog');
    assert.equal(await page.isVisible('#nogl [data-resume]'), false, 'no Continue until the picture returns');
    await page.evaluate(() => window.painter.restoreContext());
    await until(page, () => window.painter.state().glRestored === 1 && window.painter.state().gl, 'the context comes back');
    const d = await page.evaluate(() => window.painter.state().drawn);
    await until(page, d => window.painter.state().drawn > d + 3, 'frames are drawn again after the restore', 8000, d);
    await page.click('#nogl [data-resume]');
    assert.equal(await page.isVisible('#nogl'), false, 'Continue closes the graphics dialog');
    assert.deepEqual(await page.evaluate(() => [window.painter.state().paused, window.painter.state().t]), [true, t], 'no ticks until Resume');
    await page.click('#resume');
    await until(page, t => !window.painter.state().paused && window.painter.state().t > t + 5, 'the sim advances after Resume', 8000, t);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'no sideways scroll');
}

export const pages = {
  sling: {
    seeds: saved('sling-save', { v: 1, stars: stars(15), best: 840, days: { '2026-11-20': { seeds: 3, seconds: 19, score: 840 } }, sound: true, look: 'dusk', level: 1, runs: 4 }, 'sling:hint', { 'kit:name': 'shared-check', 'sling-name': 'seed-check', 'sling-board-id': '11111111-1111-4111-8111-111111111111', 'sling-gardens': JSON.stringify({ v: 1, g: [3, 2, ...Array(22).fill(0)], at: 2 }) }),
    saveKey: 'sling-save', changed: { 'sling-save': { runs: 1 } }, sound: '#sound', menu: '#quit', zoom: '#c', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    state: () => { const s = window.slingState?.(); return s && { ...s, t: s.seconds, paused: s.screen === 'paused' }; },
    verify: () => window.slingState().save,
    expect: { v: 1, stars: stars(15), best: 840, days: { '2026-11-20': { seeds: 3, seconds: 19, score: 840 } }, sound: true, look: 'dusk', level: 1, runs: 4 },
    async touch(page, { finger }) {
      const n = await page.evaluate(() => window.slingState().state.seeds);
      await finger(page, '#c', [['pointerdown', 200, 400], ['pointermove', 160, 480], ['pointerup', 160, 480]]);
      assert.equal(await page.evaluate(() => window.slingState().state.seeds), n + 1, 'a pull releases a seed');
    },
    hint: { key: 'sling:hint', delay: 3000, moved: () => document.querySelector('#footer').textContent === 'Release to sling', legacy: { 'sling-save': '{"v":1,"runs":4}' } },
    // Today's garden in Turkish, slung with Space until it ends (2026-11-30): the eyebrow follows the result ("Az kaldı"
    // only with two thirds of the patches in bloom), Share today copies a spoiler-free card, the line under it (kit/tomorrow.js) goes to /today/?lang=tr.
    async after(page, { until, sleep, base }) {
      const methods = [];
      await page.route('**/lab-api/board/sling-daily', route => {
        methods.push(route.request().method());
        return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"rows":[]}' });
      });
      await page.goto(`${base}/sling/?lang=tr&hint=0&labRunSource=agent&daily=1`); await until(page, () => window.slingState?.().screen === 'play' && window.slingState().daily, 'today\'s garden', 15000);
      await page.evaluate(() => { window.copied = ''; Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } }, configurable: true }); });
      for (let i = 0; i < 80 && await page.evaluate(() => window.slingState().screen) === 'play'; i++) { await page.keyboard.press(' '); await sleep(400); }
      await until(page, () => window.slingState().screen === 'done', 'today\'s garden ends', 15000);
      const { won, patches } = await page.evaluate(() => { const s = window.slingState().state; return { won: s.status === 'won', patches: s.level.platforms.filter(p => p.target).length }; });
      assert.ok(methods.every(method => method === 'GET'), 'agent daily never requests a ticket or posts a score');
      assert.equal(await page.inputValue('#name'), 'seed-check', 'Sling keeps its own name');
      if (won) assert.ok(await page.isDisabled('#share'), 'automated runs can only read the board');
      const kicker = await page.textContent('#doneKicker');
      if (!won) assert.ok(kicker === 'Az kaldı' || new RegExp(`^${patches} yatağın (\\d+) tanesi çiçekte$`).test(kicker), `the lost eyebrow: ${kicker}`);
      assert.equal(await page.textContent('#shareDay'), 'Bugünü paylaş'); assert.match(await page.textContent('a.kit-tomorrow'), / · Bugünün oyunları →$/);
      assert.equal(await page.getAttribute('a.kit-tomorrow', 'href'), '/today/?lang=tr'); assert.equal(await page.isVisible('a.kit-tomorrow'), true);
      await page.click('#shareDay'); await until(page, () => window.copied, 'the card is copied');
      const card = await page.evaluate(() => window.copied);
      assert.match(card, won ? /^🌱 Tohum Sapanı · Bugünün bahçesi · \d{1,2} [A-ZÇŞÖÜİĞ][a-zçşöüığ]{2}\n[⭐☆]{3} [1-3]\/3\nhttps:\/\/play\.adamwhite\.work\/today\/\?src=friend$/u
        : /^🌱 Tohum Sapanı · Bugünün bahçesi · \d{1,2} [A-ZÇŞÖÜİĞ][a-zçşöüığ]{2}\n🟦*⬜+ X\/3\nhttps:\/\/play\.adamwhite\.work\/today\/\?src=friend$/u, 'the card, in Turkish');
      if (!won) {
        const blooming = [...card.split('\n')[1].split(' ')[0]].filter(c => c === '🟦').length;
        assert.equal(kicker === 'Az kaldı' ? blooming * 3 >= patches * 2 : kicker.startsWith(`${patches} yatağın ${blooming} `), true, 'the eyebrow and the card agree');
      }
      assert.equal(await page.textContent('#shareDay'), 'Kopyalandı');
    },
  },
  duel: {
    seeds: saved('duel-save', { v: 1, sound: true, matches: 4, friend: { side: 1, run: 2, best: 3 }, solo: { easy: { won: 2, run: 1, best: 2 }, medium: { won: 1, run: 0, best: 1 }, hard: { won: 0, run: 0, best: 0 } } }, 'duel:hint',
      { 'duel-ladder': JSON.stringify({ top: 3, ranks: { 2: { won: 1, run: 1, best: 1 } }, crowns: 0 }) }),
    saveKey: 'duel-save', sound: '#sound2', menu: '#quit', zoom: '#c', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    state: () => window.duelState?.(),
    verify: () => { const s = window.duelState(); return [s.save.matches, s.save.friend, s.save.solo.easy, s.save.solo.medium, s.sound, s.top, s.save.ladder.ranks[2]]; },
    expect: [4, { side: 1, run: 2, best: 3 }, { won: 2, run: 1, best: 2 }, { won: 1, run: 0, best: 1 }, true, 3, { won: 1, run: 1, best: 1 }],
    async touch(page, { finger }) {
      await finger(page, '#c', [['pointerdown', 150, 600]]);
      assert.equal(await page.evaluate(() => window.duelState().held[0]), true, 'bottom finger held');
      await finger(page, '#c', [['pointerup', 150, 600]]);
      assert.equal(await page.evaluate(() => window.duelState().held[0]), false, 'bottom finger lifted');
    },
    hint: { key: 'duel:hint', delay: 3000, moved: () => window.duelState().held[0], legacy: { 'duel-save': '{"v":1,"matches":4}' } },
  },
  harvest: {
    seeds: saved('harvest-save', { v: 1, sound: true, stars: stars(12), best: [25, ...Array(11).fill(0)], runs: 4, daily: { '2026-11-20': 75 }, board: [{ d: '2026-11-20', k: 75 }] }, 'harvest:hint'),
    saveKey: 'harvest-save', sound: '#sound2', menu: '#quit', zoom: '#c', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    state: () => window.harvestState?.(),
    verify: () => { const s = window.harvestState(); return [s.stars, s.best, s.runs, s.board, s.sound]; },
    expect: [stars(12), [25, ...Array(11).fill(0)], 4, [{ d: '2026-11-20', k: 75 }], true],
    async touch(page, { finger, until }) {
      const p = await page.evaluate(() => { const s = window.harvestState(); return { x: s.view.ox + s.me.x * s.view.c, y: s.view.oy + s.me.y * s.view.c + s.view.lift, before: s.me.x }; });
      await finger(page, '#c', [['pointerdown', p.x, p.y], ['pointermove', p.x + 45, p.y]]);
      await until(page, x => window.harvestState().me.x > x, 'the finger walks right', 8000, p.before);
      await finger(page, '#c', [['pointerup', p.x + 45, p.y]]);
    },
    hint: { key: 'harvest:hint', delay: 3000, moved: () => window.harvestState().finger, legacy: { 'harvest-save': '{"v":1,"runs":4}' } },
    music: { button: '#music2', key: 'harvest-music', on: 'Music: on', off: 'Music: off', hook: () => window.harvestMusic?.() },
    // Share today (kit/daycard.js, 2026-11-30): today's field, cut to two seconds by ?time=, ends on a result card with the
    // button; a tap with no share sheet copies the card (the day, the stars, the wheat, the /today/ link) and asks no server.
    async after(page, { until, base }) {
      await page.goto(`${base}/harvest/?time=2&lang=en&labRunSource=agent`); await until(page, () => window.harvestState?.(), 'game script');
      await page.evaluate(() => { window.copied = ''; Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } }, configurable: true }); });
      await page.click('#daily'); await until(page, () => window.harvestState().screen === 'end', 'today\'s field ends', 15000);
      assert.equal(await page.isVisible('#shareDay'), true, 'Share today on the daily result'); assert.equal(await page.textContent('#shareDay'), 'Share today');
      const asked = [], spy = r => asked.push(r.url()); page.on('request', spy);
      await page.click('#shareDay'); await until(page, () => window.copied, 'the card is copied');
      await page.waitForTimeout(300); page.off('request', spy);
      assert.deepEqual(asked, [], 'Share today asks no server');
      assert.match(await page.evaluate(() => window.copied), /^🌾 Harvest Morning · Today’s field · [A-Z][a-z]{2} \d{1,2}\n[⭐☆]{3} (X|[0-3])\/3 · \d+ wheat\nhttps:\/\/play\.adamwhite\.work\/today\/\?src=friend$/u);
      assert.equal(await page.textContent('#shareDay'), 'Copied');
    },
  },
  flock: {
    clock: true, sound: '#sound', saveKey: 'night-flock-2:save', pausePosition: { x: 8, y: 23 }, zoom: '#field', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    seeds: {
      'night-flock-2:save': JSON.stringify(flockSave),
      'night-flock-2:stars': JSON.stringify(flockStars),
      'night-flock-2:daily': JSON.stringify(flockDaily),
      ...Object.fromEntries(flockHints.map(({ key }) => [key, '1'])),
      // Options (kit/settings.js, 2026-11-29): a returning player's look and pace come back as they left them.
      'flock:set:look': 'heather', 'flock:set:pace': 'calm',
    },
    state: () => { const s = window.flockState?.(); return s && { screen: s.screen, t: s.game.time }; },
    verify: () => {
      const { saved, stars, mode, game, options } = window.flockState();
      return { saved, stars, mode, level: game.level, play: document.querySelector('#play').textContent, options, pace: game.pace };
    },
    expect: { saved: flockSave, stars: flockStars, mode: 'campaign', level: 2, play: 'Play · Evening 2',
      options: { look: 'heather', pace: 'calm', press: 'standard', aim: 'finger', tap: 'send', lie: 'button', lantern: 'off' }, pace: 'calm' },
    verifyPaused: async page => {
      await page.click('#evenings');
      assert.equal(await page.textContent('#record'), 'Daily 2/3 stars · Endless · device best 31');
      await page.click('#back');
    },
    touch: driveFlock,
    hints: flockHints,
    music: { button: '#music', key: 'night-flock-2:music', on: 'Music on', off: 'Music off', hook: () => window.flockMusic?.() },
  },
  // Night Vine (was /lab/night-vine/): the bed waits for the first touch, which places the lamp and starts growth.
  // night-vine:save is the first format (ten beds); night-vine:garden (2026-11-28) adds stars, beds 11 to 15 and tonight's bed.
  vine: {
    seeds: saved('night-vine:save', { v: 1, unlocked: 3, level: 2, best: 7, sound: true, look: 'cobalt' }, 'night-vine:hint',
      { 'night-vine:garden': JSON.stringify({ v: 1, unlocked: 3, level: 2, stars: { 1: 3, 2: 2 }, daily: null }), 'vine:set:pace': 'calm' }),
    saveKey: 'night-vine:save', startsOnBoard: true, pause: '#pauseButton', sound: '#sound', zoom: '#field', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    state: () => { const s = window.vineState?.(); return s && { screen: s.screen === 'pause' ? 'paused' : s.screen, t: s.time }; },
    verify: () => { const { level, unlocked, best, garden, settings } = window.vineState(); return { level, unlocked, best, look: document.body.dataset.look, stars: garden.stars, pace: settings.pace }; },
    expect: { level: 2, unlocked: 3, best: 7, look: 'cobalt', stars: { 1: 3, 2: 2 }, pace: 'calm' },
    touch: moveVineLamp,
    music: { button: '#music', key: 'night-vine:music', on: 'Music on', off: 'Music off', hook: () => window.vineMusic?.() },
    hint: { key: 'night-vine:hint', delay: 3100, play: '#field', timing: { board: true }, input: moveVineLamp, legacy: { 'night-vine:save': '{"v":1,"unlocked":3,"level":2,"best":7,"sound":true,"look":"cobalt"}' } },
  },
  // Sky Kitchen: the tray follows one finger during the catch.
  kitchen: {
    seeds: saved('kitchen-save', { v: 1, coins: 140, tier: 1, day: 4, served: 9, best: 60, tutorial: true, sound: true, dayAtTier: 1, built: { tray: 2, knife: 1, stove: 1, micro: 0, blender: 0, tables: 1, decor: 1 } }, 'kitchen:hint', { 'kitchen-strict': 'off' }),   // kitchen-strict: the strict-guests setting (2026-12-01)
    saveKey: 'kitchen-save', sound: '#sound2', menu: '#quit', zoom: 'canvas', // menus zoom, the kitchen does not (kit/zoom.js playZoom)
    state: () => window.kitchenState?.(),
    verify: () => { const s = window.kitchenState(); return [s.tier, s.day, s.built, s.sound, s.tutorial, s.strict]; },
    expect: [1, 4, { tray: 2, knife: 1, stove: 1, micro: 0, blender: 0, tables: 1, decor: 1 }, true, true, 'off'],
    async touch(page, { finger, until }) {
      // The tray shows from the guest's walk-in; CI's software WebGL runs the game slowly, so only the tray is awaited.
      const before = await page.evaluate(() => window.kitchenState().tray);
      const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
      const x = before > 0 ? w * 0.2 : w * 0.8;
      await finger(page, '#c', [['pointerdown', w / 2, h * 0.6], ['pointermove', x, h * 0.6]]);
      await until(page, t => Math.abs(window.kitchenState().tray - t) > 0.1, 'the tray follows the finger', 20000, before);
      await finger(page, '#c', [['pointerup', x, h * 0.6]]);
    },
    hint: { key: 'kitchen:hint', delay: 1500, timing: { start: '#play', checkIdle: true }, moved: () => window.kitchenState().touched, alive: () => window.kitchenAlive(), legacy: { 'kitchen-save': '{"v":1,"tutorial":true}' } },
    music: { button: '#music2', key: 'kitchen-music', on: 'Music: on', off: 'Music: off', hook: () => window.kitchenMusic?.() },
  },
  // Cinderhill, the game (experiments/cinderhill/war/, served at /cinderhill/). Settings are kit/settings.js keys, the
  // campaign has its own key; the Nest button is a touch that reaches the game, and a drag on the ground must not throw.
  cinderhill: {
    seeds: { 'cinderhill:war:view': 'top', 'cinderhill:war:size': '1', 'cinderhill:war:guided': '1', 'cinderhill:war:taught': '1', 'cinderhill:war:campaign': JSON.stringify({ v: 1, done: { crossing: 1 }, forks: {} }) },
    zoom: 'canvas', // menus zoom, the hill does not (kit/zoom.js playZoom)
    soundKey: 'cinderhill:war:sound', soundOff: 'off', sound: '#settings [data-setting="sound"] button[data-value="off"]', menu: '#toMenu',
    state: () => { const s = window.game?.state(); return s && { screen: s.screen, t: s.t, paused: s.screen === 'paused' }; },
    verify: () => { const s = window.game.state(); return [s.set.view, s.set.size, s.set.sound]; },
    expect: ['top', '1', 'all'],
    async touch(page, { finger, until }) {
      const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
      await finger(page, '#c', [['pointerdown', w / 2, h / 2], ['pointermove', w / 2 + 20, h / 2 - 40], ['pointermove', w / 2 + 40, h / 2 - 90], ['pointerup', w / 2 + 40, h / 2 - 90]]);
      await page.click('#nestBtn'); await until(page, () => window.game.state().nest === true, 'the Nest opens on a tap');
      await page.click('#nestBtn'); await until(page, () => window.game.state().nest === false, 'the Nest closes on a tap');
    },
    // A new player (2026-12-15): Play starts the Skirmish, where both hills fight inside a minute and nothing in the campaign
    // is written; the tutorial is the second button. It has no Skip and the rival waits (2026-12-05).
    async after(page, { until }) {
      await page.evaluate(() => { for (const k of ['taught', 'campaign', 'guided', 'skirmished']) localStorage.removeItem(`cinderhill:war:${k}`); }); await page.reload(); await until(page, () => window.game?.tutorial, 'game script');
      assert.deepEqual([await page.textContent('#mKicker'), await page.textContent('#play'), await page.isVisible('#learn'), await page.isVisible('#path')], ['Skirmish', 'Play', true, false], 'new player: Play is a fight, the tutorial is offered, the missions are folded');
      assert.equal(await page.isVisible('#menuLab input'), true, 'new player: the recording switch is on the menu');
      await page.click('#play'); await until(page, () => window.game.state().screen === 'play', 'skirmish: play');
      await until(page, () => window.game.trails() === 1, 'skirmish: the opening march', 15000);
      const fell = await page.evaluate(() => { while (window.game.state().t < 1200) { window.game.run(20); const s = window.game.state(); if (s.died + s.kills > 0) return s.t; } return -1; });
      assert.ok(fell > 0, 'skirmish: ants fall in the first minute (1200 ticks)');
      await page.evaluate(() => { for (let i = 0; i < 24 && !window.game.state().result; i++) window.game.run(500); }); await until(page, () => window.game.state().screen === 'over', 'skirmish: dusk', 8000);
      assert.equal(await page.evaluate(() => localStorage.getItem('cinderhill:war:campaign')), null, 'skirmish: writes no campaign result');
      const noted = () => page.evaluate(() => JSON.parse(localStorage.getItem('hub:results') || '{}').cinderhill?.runs ?? 0), runs = await noted();
      assert.ok(runs >= 1, 'skirmish: a finished match is noted for the sticker book');
      await page.reload(); await until(page, () => window.game?.tutorial, 'game script');
      await page.click('#learn'); await until(page, () => window.game.state().screen === 'play', 'tutorial: play');
      assert.deepEqual(await page.evaluate(() => { const t = window.game.tutorial(); return [t.teaching, t.step, t.rival, t.skip]; }), [true, 0, false, false], 'tutorial: step 1, no Skip, the rival held');
      assert.equal(await page.evaluate(() => localStorage.getItem('cinderhill:war:taught')), null, 'tutorial: not kept before the sixth step');
      // Dusk before the sixth step (tester t1, note #315): the game does not count, and the card offers the tutorial again.
      const camp = await page.evaluate(() => localStorage.getItem('cinderhill:war:campaign'));
      await page.evaluate(() => { for (let i = 0; i < 24 && !window.game.state().result; i++) window.game.run(500); }); await until(page, () => window.game.state().screen === 'over', 'tutorial: dusk', 8000);
      assert.deepEqual([await page.textContent('#overKicker'), await page.textContent('#again'), await page.isVisible('#next'), await page.isVisible('#harder'), await page.isVisible('#carry')], ['Tutorial', 'Try the tutorial again', false, false, false], 'tutorial: dusk first says the tutorial is not done');
      assert.equal(await page.evaluate(() => localStorage.getItem('cinderhill:war:campaign')), camp, 'tutorial: an unfinished tutorial writes no campaign result');
      assert.equal(await noted(), runs, 'tutorial: an unfinished tutorial is not noted as a finished match');
      await page.click('#again'); await until(page, () => window.game.state().screen === 'play', 'tutorial: again');
      assert.deepEqual(await page.evaluate(() => { const t = window.game.tutorial(); return [t.teaching, t.step, t.rival]; }), [true, 0, false], 'tutorial: again starts at step 1 with the rival held');
      // The original false pass: two yellow trails, a plain tunnel, a diet order and a raid on friendly ground.
      await page.evaluate(async () => {
        const { CMD, KIND } = await import('/cinderhill/war/sim.js'), g = window.game;
        for (let i = 0; i < 2; i++) g.order({ type: CMD.TRAIL, kind: KIND.FORAGE, points: [27, 49] });
        g.setNest(true);
        g.order({ type: CMD.DIG, cells: [10, 20] });
        g.order({ type: CMD.DIET, share: 1 });
        g.order({ type: CMD.TRAIL, kind: KIND.RAID, points: [39, 60] });
        g.run(1);
      });
      await until(page, () => window.game.tutorial().step === 1, 'tutorial: still needs meat');
      // The first load of seeds: the ant that carries it is followed home, then it crosses to its counter, once.
      await page.evaluate(() => { window.game.setNest(false); window.game.run(110); }); await until(page, () => window.game.first().id[0] >= 0, 'first seeds: an ant is followed');
      assert.deepEqual(await page.evaluate(() => window.game.first().done), [false, false], 'first seeds: not home yet');
      await page.evaluate(() => window.game.run(200)); await until(page, () => window.game.first().done[0] && window.game.first().flying === 0 && !document.querySelector('.fly'), 'first seeds: home, and at the counter');
      assert.equal(await page.evaluate(() => window.game.first().done[1]), false, 'first meat: still to come');
      assert.equal(await page.evaluate(() => localStorage.getItem('cinderhill:war:taught')), null);
      await page.evaluate(async () => {
        const { CMD, KIND, ROOM } = await import('/cinderhill/war/sim.js'), g = window.game;
        g.order({ type: CMD.ROOM, kind: ROOM.REST, cells: [36, 16] });
        g.setNest(false);
        g.order({ type: CMD.TRAIL, kind: KIND.FORAGE, points: [45, 66] });
        g.run(2300);
      });
      await until(page, () => window.game.tutorial().step === 5, 'tutorial: soldier hatched, still needs the ford');
      assert.equal(await page.evaluate(() => window.game.tutorial().rival), false);
      await page.evaluate(async () => {
        const { CMD, KIND } = await import('/cinderhill/war/sim.js');
        window.game.order({ type: CMD.TRAIL, kind: KIND.RAID, points: [79, 28] });
      });
      await until(page, () => window.game.tutorial().rival && localStorage.getItem('cinderhill:war:taught') === '1', 'tutorial: the raid on the north ford wakes the rival');
    },
  },
  // Cinderhill's trail painter: one finger on the canvas draws a trail; it becomes an order when the finger lifts.
  'cinderhill painter': {
    at: 'cinderhill', page: 'painter.html', // the game took /cinderhill/ on 2026-11-28; the painter runs nightly with the cinderhill extras
    zoom: '#c, #crewCtl', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    seeds: saved('cinderhill:save', { v: 1, sound: true, ants: 500, tapTrail: false }, 'cinderhill:hint'),
    saveKey: 'cinderhill:save', sound: '#sound', menu: '#toMenu',
    state: () => { const s = window.painter?.state(); return s && { screen: s.screen, t: s.t, paused: s.paused }; },
    verify: () => { const s = window.painter.state(); return [s.ants, s.sound, s.tapTrail]; },
    expect: [500, true, false],
    async touch(page, { finger }) {
      const before = await page.evaluate(() => window.painter.log().length);
      const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
      const x = w / 2, y = h / 2;
      await finger(page, '#c', [['pointerdown', x, y], ['pointermove', x + 10, y - 30], ['pointermove', x + 20, y - 70], ['pointermove', x + 30, y - 120]]);
      assert.equal(await page.evaluate(() => window.painter.log().length), before, 'no order while the finger is down');
      assert.ok(await page.evaluate(() => window.painter.state().preview > 0), 'the stroke shows as a preview');
      await finger(page, '#c', [['pointerup', x + 30, y - 120]]);
      const log = await page.evaluate(() => window.painter.log());
      assert.deepEqual(log.slice(before).map(o => o.type), ['trail'], 'lifting the finger gives one trail order');
    },
    hint: { key: 'cinderhill:hint', delay: 3000, moved: () => window.painter.state().preview > 0, legacy: { 'cinderhill:save': '{"v":1,"sound":true,"ants":2000,"tapTrail":false}' } },
  },
};

// The home for the small games (/small/). It is not a game, so it has its own run instead of the save, pause and touch
// contract: both languages, every game link is a page in this checkout and says it came from the home, marks and a
// streak made on the three draft homes carry over, the home never writes a game's own keys, a game opened from it
// comes back with the browser's back, tonight's result card (no streak shown), the first-visit card, and kit/home.js.
const checkoutRoot = new URL('../../../', import.meta.url);
export function linkTarget(href) {
  const path = new URL(href, 'http://x').pathname;
  const story = STORY.some(([address]) => address === path) && !existsSync(new URL(`experiments${path}index.html`, checkoutRoot));
  const file = path.startsWith('/crumbwar/') ? `workers/crumbwar/public${path}index.html` : story ? `games${path}index.html` : `experiments${path}index.html`;
  return existsSync(new URL(file, checkoutRoot)) ? file : null;
}
const json = JSON.stringify;
// The checked day: today's pick is Podwire; tonight is Pour, Night Sand, Thankful Garden. Night Bells has one level
// cleared (1 / 24). The rest is what the drafts left: Saltplate opened, a two-night streak up to yesterday, and
// tonight's first stop opened on a draft (no time, so a win reported later can never be counted for it).
// It is 2026-11-24, the night the drafts first drew it. Since 2026-12-03 a past day's draw never changes when games are
// added (experiments/small/marks.js, scripts/stable-picks.test.mjs), so this day stays put.
const DAY = '2026-11-24', YESTERDAY = '2026-11-23';
const smallSeed = {
  'night-bells:save': json({ v: 1, stars: [2, 0, 0, 0, 0, 0, 0, 0], best: 0, sound: true, tries: 1, look: 'amber' }), 'night-bells:hint': '1',
  'hub:opened': json({ 'night-saltplate': '2026-11-20', 'wild-pour': DAY }),
  'hub:c:streak': json({ last: YESTERDAY, run: 2, best: 2 }),
  'hub:c:night': json({ day: DAY, stops: { 'wild-pour': { before: 0 } } }),
  'hf-lab-send-localhost': '1',
};
const smallState = page => page.evaluate(() => window.smallState());
async function smallGo(page, until, base, query = `?lang=en&day=${DAY}`) { await page.goto(`${base}/small/${query}`); await until(page, () => window.smallState, 'home script'); }
// The root page's title (experiments/all/hub.js W.title), chosen by the process in experiments/all/NOTES.md.
const TITLE = { en: 'Pick a game', tr: 'Bir oyun seç' };

async function cardCopy(page, selector, lines) {
  const sizes = await page.$eval(selector, async (line, lines) => {
    await document.fonts.ready;
    const sample = line.textContent, css = getComputedStyle(line);
    const context = document.createElement('canvas').getContext('2d');
    context.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    return lines.map(([slug, text]) => {
      line.textContent = text;
      const range = document.createRange();
      range.selectNodeContents(line);
      const rows = new Set([...range.getClientRects()].map(rect => rect.top)).size;
      const fits = line.scrollHeight <= line.clientHeight;
      line.textContent = sample;
      return { slug, rows, fits, width: context.measureText(text).width };
    });
  }, lines);
  const widths = sizes.map(sample => sample.width).sort((a, b) => a - b);
  const median = (widths[Math.floor((widths.length - 1) / 2)] + widths[Math.floor(widths.length / 2)]) / 2;
  for (const { slug, rows, fits, width } of sizes) {
    assert.equal(rows, 2, `${slug}: description uses two lines at 390 px`);
    assert.equal(fits, true, `${slug}: neither line is clipped`);
    assert.ok(Math.abs(width / median - 1) <= .12, `${slug}: ${width.toFixed(1)} px in a list with median ${median.toFixed(1)} px`);
  }
}

async function swipeCards(page, pocket) {
  const track = pocket ? '#deck' : '.slidebox';
  const { x, y, width } = await page.locator(track).boundingBox();
  const start = { x: x + width * .88, y: y + 48 }, end = x + width * .12;
  await page.evaluate(({ pocket, track }) => {
    const strip = pocket ? '#tiles' : '.trailer .dots';
    const picks = pocket ? '#tiles .pic' : '.trailer .thumb';
    const fixed = [...document.querySelectorAll(`.rtop, #rooms, #foot, .pickers, .head, ${track}, ${strip}, ${picks}`)].filter(el => el.getClientRects().length);
    const scroller = document.querySelector(track), picker = document.querySelector(strip);
    const samples = [];
    window.swipeSamples = samples;
    const sample = () => {
      const active = document.querySelector(pocket ? '#deck .card:not(.away)' : '.slidebox .card');
      const card = active.getBoundingClientRect();
      const around = fixed.flatMap(el => {
        const rect = el.getBoundingClientRect();
        return [rect.x, rect.y, rect.width, rect.height];
      });
      samples.push({ active: pocket ? active.dataset.i : active.dataset.slug, left: scroller.scrollLeft,
        fixed: [scrollX, scrollY, picker.scrollLeft, card.width, card.height, ...around] });
      if (samples.length < 400) requestAnimationFrame(sample);
    };
    sample();
  }, { pocket, track });
  if (page.context().browser().browserType().name() === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    try {
      await touch('touchStart', [start]);
      for (let i = 1; i <= 8; i++) {
        await touch('touchMove', [{ ...start, x: start.x + (end - start.x) * i / 8 }]);
      }
      await touch('touchEnd', []);
    } finally { await cdp.detach(); }
  } else if (pocket) {
    // Playwright WebKit has no swipe API. Exercise the native snap and scroll listeners with a horizontal glide.
    await page.$eval(track, deck => deck.scrollTo({ left: deck.children[1].offsetLeft - deck.children[0].offsetLeft, behavior: 'smooth' }));
  } else {
    await page.$eval(track, (stage, { start, end }) => {
      for (const [type, x] of [['pointerdown', start.x], ['pointermove', end], ['pointerup', end]]) {
        stage.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: x, clientY: start.y }));
      }
    }, { start, end });
  }
  await page.waitForTimeout(550);
  // A slow machine glides for longer: until another card shows and the track has rested for ten frames, at most 4 s. The assertions below decide.
  await page.waitForFunction(() => { const s = window.swipeSamples, end = s.slice(-10); return s.at(-1).active !== s[0].active && end.length === 10 && end.every(f => f.left === end[0].left); }, null, { timeout: 4000 }).catch(() => {});
  const samples = await page.evaluate(() => window.swipeSamples);
  const first = samples[0], last = samples.at(-1);
  assert.notEqual(last.active, first.active, `${track}: the gesture changes the card`);
  if (pocket) assert.ok(last.left > first.left, 'the Pocket track moves horizontally');
  for (const [i, frame] of samples.entries()) {
    assert.ok(frame.fixed.every((value, j) => Math.abs(value - first.fixed[j]) < .5),
      `${track}: card size, picks, surrounding positions and document scroll stay fixed in frame ${i}`);
  }
}
export function fakeClubTable(tables, sent, reply) {
  if (tables.length >= 6) return reply(409, { error: 'many' });
  tables.push({ g: sent.g, code: sent.code, w: [1, 2], t: Date.now(), mine: true });
  return reply(200, { ok: true });
}

export const pageRuns = {
  // The all-games page: cards, filters, layout, motion, language and the redirect from the retired experiments page.
  async experiments(page, { base, until }) {
    const hubState = () => page.evaluate(() => window.hubState());
    const ready = async () => { await page.waitForSelector('#main a.card'); };
    // The page as it arrives, before any script: a plain link to every main game, real addresses on the other cards,
    // the language, list and motion buttons hidden (empty without the script), and a preload of the first main game's picture.
    const raw = await (await page.request.get(`${base}/all/index.html`)).text();
    assert.deepEqual([...raw.match(/<ul class="plain">.*?<\/ul>/s)[0].matchAll(/href="([^"]+)"/g)].map(m => m[1]), MAIN.map(([href]) => href), 'without the script the page still links every main game, in the catalog order');
    for (const href of ['/small/']) assert.ok(raw.includes(`href="${href}"`), `without the script the page still links ${href}`);
    assert.doesNotMatch(raw, /href="\/experiments\/"/, 'the fallback omits the retired experiments page');
    for (const id of ['lang', 'view', 'motion']) assert.match(raw, new RegExp(`<button [^>]*id="${id}"[^>]* hidden>`), `without the script #${id} is hidden, not an empty button`);
    assert.match(raw, /<script type="module" src="\/all\/site\.js" data-preload-game>/);
    const site = await (await page.request.get(`${base}/all/site.js`)).text();
    assert.ok(site.includes(`const p = '/all/previews${MAIN[0][0].replace(/\/$/, '')}'`), 'the preloaded picture is the first main game');
    // The Wall look is gone (owner, 2026-11-29: "Delete Wall"): not in the page, the script or the stylesheet, and no footer look switch.
    // A stored 'wall' is still read (as 'trailer'), so the words may name it only in that line.
    for (const file of ['index.html', 'hub.js', 'hub.css']) assert.doesNotMatch(await (await page.request.get(`${base}/all/${file}`)).text(), /look\.wall|Duvar|\bwall\(|data-look="wall"|def: 'wall'|\|\| 'wall'|'wall', 'trailer'/, `${file} has no Wall look`);
    assert.doesNotMatch(await (await page.request.get(`${base}/all/hub.css`)).text(), /wall/i, 'hub.css has no Wall rules');
    const cardHrefs = () => page.$$eval('#main a.card', cards => cards.map(a => a.getAttribute('href')));
    // Crumbwar's card shows Feast, so its Play opens Feast (owner, 2026-12-02, lab-1dlc); every other card opens the catalog address.
    const PLAY = { '/crumbwar/': '/crumbwar/feast/' }, played = href => PLAY[href] ?? href;
    for (const href of Object.values(PLAY)) assert.ok(linkTarget(href), `${href} is a page in this checkout`);
    const stripSlugs = () => page.$$eval('.trailer .dot', dots => dots.map(d => d.dataset.slug));
    // The preload asks for the same file the first card does, in each look (site.js and hub.js agree).
    const preloadMatches = () => page.evaluate(() => { const link = document.querySelector('link[rel=preload][as=image]'), img = document.querySelector('#main a.card img'); return !!link && link.imageSrcset === img.getAttribute('srcset') && link.imageSizes === img.sizes; });
    for (const look of ['list', 'trailer']) {
      await page.goto(`${base}/all/?lang=en`); await page.evaluate(look => {
        history.replaceState(null, ''); sessionStorage.removeItem('hub:picnic:look'); localStorage.setItem('all:set:look', look);
      }, look);
      await page.reload(); await ready();
      assert.equal(await preloadMatches(), true, `${look}: the preload asks for the same file the first card does`);
    }
    // An old stored "stage" (the look before Trailer) and "wall" (deleted) open as Trailer, and the stored value follows.
    for (const old of ['stage', 'wall']) {
      await page.evaluate(old => {
        history.replaceState(null, ''); sessionStorage.removeItem('hub:picnic:look'); localStorage.setItem('all:set:look', old);
      }, old); await page.reload(); await ready();
      assert.equal((await hubState()).look, 'trailer', `a stored "${old}" opens the Trailer look`);
      assert.equal(await page.evaluate(() => localStorage.getItem('all:set:look')), 'trailer', `and "${old}" is stored as "trailer"`);
      assert.equal(await preloadMatches(), true, `${old}: the preload follows it`);
    }
    await page.evaluate(() => localStorage.removeItem('all:set:look'));
    await page.goto(`${base}/all/?lang=en`); await ready();
    assert.equal(new URL(page.url()).pathname, '/', 'the old /all/ address lands on the root');
    let hub = await hubState();
    assert.equal(hub.look, 'trailer', 'Trailer is the default look'); assert.equal(hub.cards, 1, 'the Trailer shows one game');
    assert.equal(await page.$('#looks'), null, 'no look switch at the foot of the page');
    assert.doesNotMatch(await page.innerText('body'), /\bWall\b/, 'no Wall on the page');
    assert.equal(await preloadMatches(), true, 'default: the preload asks for the same file the first card does');
    const thumbPics = await page.$$eval('.trailer .dot', dots => dots.map(d => [d.dataset.slug, getComputedStyle(d.querySelector('.thumb')).backgroundImage]));
    assert.deepEqual(thumbPics.map(([slug, img]) => img.includes(iconUrl(slug))), MAIN.map(() => true), 'every pick uses its game icon');
    // The Motion switch is on the page from 700 px; a phone has it in Settings (checked below). So this part runs on a tablet's width.
    const phoneSize = page.viewportSize(), tablet = () => page.setViewportSize({ width: 820, height: 1180 }), phone = () => page.setViewportSize(phoneSize);
    assert.equal(await page.isVisible('#motion'), false, 'a phone has no Motion button on the page');
    await page.click('#gear'); await page.waitForSelector('#settings[open]');
    await page.click('#settings .set-row:not(.set-langs) input >> nth=0'); assert.equal((await hubState()).still, true, 'Settings stops the moving previews, here and now');
    await page.click('#settings .set-row:not(.set-langs) input >> nth=0'); assert.equal((await hubState()).still, false, 'and starts them again');
    await page.keyboard.press('Escape'); await page.evaluate(() => localStorage.removeItem('all:set:previews'));
    await tablet();
    // The List switch sits beside Motion: same row, same height, a pressed state, reached by the keyboard, kept on a reload.
    const pair = await page.evaluate(() => { const v = document.querySelector('#view'), m = document.querySelector('#motion'), a = v.getBoundingClientRect(), b = m.getBoundingClientRect();
      return { sibling: v.parentElement === m.parentElement, row: Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) <= 1, height: Math.abs(a.height - b.height) <= 1, cls: getComputedStyle(v).borderRadius === getComputedStyle(m).borderRadius, word: v.innerText.trim(), pressed: v.getAttribute('aria-pressed') }; });
    assert.deepEqual(pair, { sibling: true, row: true, height: true, cls: true, word: 'List', pressed: 'false' }, 'the List switch is beside Motion, in the same style, not pressed by default');
    await page.focus('#view'); await page.keyboard.press('Enter');
    hub = await hubState(); assert.equal(hub.look, 'list', 'the List switch shows the list'); assert.equal(hub.cards, MAIN.length, 'List: one card for each main and story game');
    assert.equal(await page.textContent('#view'), 'Cards', 'List shows the return to the card view');
    assert.equal(await page.$eval('#view .ico', e => getComputedStyle(e).borderTopStyle), 'solid', 'a single large card outline');
    assert.equal(await page.getAttribute('#view', 'aria-pressed'), 'true'); assert.equal(await page.evaluate(() => document.activeElement?.id), 'view', 'the switch keeps the keyboard focus');
    await page.reload(); await ready(); assert.equal((await hubState()).look, 'list', 'List is remembered');
    // In List every game shows: its picture, name, line and who plays.
    const lab = await page.$$eval('a.card:not([hidden])', cards => cards.map(a => a.getAttribute('href')));
    for (const href of MAIN.map(([href]) => played(href))) assert.ok(lab.includes(href), `the all-games page links to ${href}`);
    assert.equal(lab.includes('/experiments/'), false, 'the retired experiments page has no card');
    assert.deepEqual(await cardHrefs(), MAIN.map(([href]) => played(href)), 'All: every main game, the story games among them, in the order of the catalog (owner, 2026-12-15)');
    const pics = await page.$$eval('#main a.card img:not(.loop)', imgs => imgs.map(i => [i.getAttribute('width'), i.getAttribute('height'), i.alt, new URL(i.src).pathname]));
    assert.equal(pics.length, MAIN.length, 'each game has a picture');
    for (const [w, h, alt, src] of pics) { assert.ok(w && h, `${src} has its size set, so the page does not jump`); assert.equal(alt, '', `${src} is decoration; the name is beside it`); assert.equal(await page.evaluate(async src => (await fetch(src)).status, src), 200, `${src} answers`); }
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#main a.card')].every(a => a.querySelector('.name').textContent.trim() && a.querySelector('.line').textContent.trim() && a.querySelector('.meta .how').textContent.trim())), true, 'each card names the game, has a line and says how it is played');
    assert.equal(await page.isVisible('#main a.card[href="/exile/"] .fact.key'), true, 'List: Exile has a Story tag');
    await page.click('#view'); assert.equal((await hubState()).look, 'trailer', 'a second press brings the Trailer back');
    assert.equal(await page.getAttribute('#view', 'aria-pressed'), 'false');
    assert.match(await page.$eval('#view .ico', e => getComputedStyle(e).backgroundSize), /^5px 5px, 5px 5px, 8px /, 'compact list picture squares and lines');
    await phone();
    // The Trailer: its link is named by the game first (the "Start here" tag comes after the name in the text; the
    // stylesheet moves it above), and its Play is on the first screen.
    assert.ok((await page.textContent('#main a.card')).trim().startsWith(MAIN[0][1]), 'the first game\'s link is named by the game first');
    // The row under the picture is measured again a frame after the window changes size, so this waits for it to settle.
    await until(page, () => { const go = document.querySelector('#main .go').getBoundingClientRect(); return go.width > 0 && go.top >= 0 && go.bottom <= innerHeight; }, 'the Trailer shows Play on the first screen');
    // Solo, With a friend and Online match the catalog's players. Story draws from its own list.
    // Its effect shows at once even where the first game (Lantern) is in every filter: a count in words that is on the
    // screen, and the strip of games under the Trailer holds only the games that match.
    const WHO = { all: () => true, solo: p => p.includes('solo'), friend: p => p.some(way => way === 'same-phone' || way === 'friend-link'), online: p => p.includes('online') };
    const offered = await page.$$eval('#who button', bs => bs.map(b => b.dataset.who));
    assert.deepEqual(offered, [...Object.keys(WHO).filter(w => MAIN.some(([, , , more]) => WHO[w](more?.players ?? []))), 'story'], 'Story follows the original filter buttons');
    const ALL = MAIN.length;
    const counted = async () => page.evaluate(() => { const c = document.querySelector('#count'), r = c.getBoundingClientRect(); return { said: getComputedStyle(c).display !== 'none' && getComputedStyle(c).visibility === 'visible', text: c.textContent }; });
    assert.deepEqual(await counted(), { said: true, text: `All ${ALL} games` }, 'All: the count is there for a screen reader (the strip shows it to the eye)');
    assert.deepEqual(await stripSlugs(), MAIN.map(([href]) => slugOf(href)), 'All: the strip holds every game');
    for (const who of [...offered.slice(1), 'all']) {
      const want = (who === 'story' ? STORY : MAIN.filter(([, , , more]) => WHO[who](more?.players ?? []))).map(([href]) => href);
      await page.focus(`#who [data-who="${who}"]`); await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.who), who, `filter ${who}: the pressed button keeps the keyboard focus`);
      assert.deepEqual(await stripSlugs(), want.map(href => slugOf(href)), `filter ${who}: the strip holds only the matching games`);
      const c = await counted(); assert.equal(c.said, true, `filter ${who}: the count is said`);
      const count = { all: `All ${ALL} games` }[who] ?? `${want.length} of ${ALL} games`;
      assert.equal(c.text, count, `filter ${who}: the count`);
      assert.equal(await page.getAttribute(`#who [data-who="${who}"]`, 'aria-pressed'), 'true');
      assert.equal(new URL(page.url()).searchParams.get('who'), who === 'all' ? null : who, `filter ${who}: the address carries it`);
      assert.equal(await page.isVisible('#also'), who === 'friend' && SMALL.length > 0, `filter ${who}: the small games' two-player line only under With a friend`);
      await page.click('#view'); assert.deepEqual(await cardHrefs(), want.map(played), `filter ${who}, List`); await page.click('#view');
    }
    // The filter survives a reload and a trip away and Back.
    await page.click('#who [data-who="online"]'); await page.reload(); await ready();
    assert.equal((await hubState()).who, 'online', 'a reload keeps the filter');
    await page.goto(`${base}/small/`); await page.goBack(); await ready();
    assert.equal((await hubState()).who, 'online', 'Back keeps the filter');
    assert.equal(await page.getAttribute('#who [data-who="online"]', 'aria-pressed'), 'true');
    await page.click('#who [data-who="all"]');
    // A language chosen on another page is not undone by Back: Turkish here, English on the small games, Back shows
    // English, keeps it stored, and corrects the address (kit/i18n.js). Then a return from the back-forward cache
    // (a pageshow with persisted, as iOS Safari sends; the check's browsers do not keep pages in that cache) follows a
    // language chosen elsewhere too.
    await pickLang(page); assert.equal(new URL(page.url()).searchParams.get('lang'), 'tr');
    await page.click('#rooms [data-room="small"]'); await until(page, () => window.smallState?.().lang === 'tr', 'the small games in Turkish');
    await pickLang(page); await until(page, () => window.smallState().lang === 'en', 'English chosen on the small games');
    await page.goBack(); await ready();
    assert.deepEqual(await page.evaluate(() => [document.documentElement.lang, localStorage.getItem('kit:lang'), new URL(location.href).searchParams.get('lang')]), ['en', 'en', null], 'Back keeps the language chosen on the other page');
    // Harvest uses the shared language code to correct its address, so a reload keeps English.
    await page.goto(`${base}/harvest/?lang=tr`); await until(page, () => document.documentElement.lang === 'tr', 'Harvest in Turkish');
    await page.goto(`${base}/small/`); await until(page, () => window.smallState?.().lang === 'tr', 'Turkish from the address');
    await pickLang(page); await until(page, () => window.smallState().lang === 'en', 'English on the small games');
    await page.goBack(); await page.reload();
    assert.deepEqual(await page.evaluate(() => [document.documentElement.lang, new URL(location.href).searchParams.get('lang')]), ['en', 'en'], 'Back then reload keeps the language chosen on the other page');
    await page.goto(`${base}/`); await ready();
    await page.evaluate(() => { localStorage.setItem('kit:lang', 'tr'); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
    assert.deepEqual(await page.evaluate(() => [document.documentElement.lang, window.hubState().lang, document.querySelector('#main a.card').getAttribute('href').endsWith('?lang=tr'), new URL(location.href).searchParams.get('lang')]), ['tr', 'tr', true, 'tr'], 'back from the cache: the language chosen elsewhere');
    await pickLang(page); await until(page, () => window.hubState().lang === 'en', 'English again');
    // The two looks lay out without a sideways scroll and with every control at least 44 px.
    for (const look of ['list', 'trailer']) {
      if ((await hubState()).look !== look) await page.click('#view');
      hub = await hubState(); assert.equal(hub.look, look);
      assert.equal(hub.cards, look === 'trailer' ? 1 : MAIN.length, `${look}: cards`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, `${look}: no sideways scroll`);
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('a.card, #who button, #view, #motion, .turn, .dot, #lang, .kit-lang-ask')].filter(e => e.offsetParent).every(e => { const r = e.getBoundingClientRect(); return r.width >= (e.matches('.dot') ? 35 : 44) && r.height >= 44; })), true, `${look}: every control is at least 44 px (a pick in the strip shares the row: 35 px wide, 44 tall)`);
      if (look === 'trailer') {
        assert.equal(await page.locator('.trailer .dot').count(), MAIN.length, 'a pick in the strip for every game');
        assert.equal(await page.getAttribute('.trailer', 'aria-roledescription'), 'carousel');
        assert.equal(await page.locator('.trailer .turn').count(), 2, 'a back and a next button');
        const before = (await hubState()).featured;
        await page.focus('#main a.card'); await page.keyboard.press('ArrowRight');
        const at = MAIN.findIndex(([href]) => slugOf(href) === before);
        assert.equal((await hubState()).featured, MAIN[(at + 1) % MAIN.length][0].split('/').filter(Boolean).at(-1), 'the arrow keys turn to the next game');
        assert.equal(await page.evaluate(() => document.activeElement?.matches('#main a.card')), true, 'and the keyboard stays on the game');
        await page.click(`.trailer .dot[data-slug="exile"]`);
        assert.equal(await page.getAttribute('#main a.card', 'href'), '/exile/', 'a pick in the strip shows its game');
        assert.equal(await page.getAttribute('.trailer .dot[data-slug="exile"]', 'aria-pressed'), 'true');
        assert.equal(await page.isVisible('#main a.card[href="/exile/"] .fact.key'), true, 'Trailer: Exile has a Story tag');
      }
    }
    await page.reload(); await ready();
    assert.equal((await hubState()).look, 'trailer', 'the look is remembered');
    // Loops: one at most, fetched only when a card is on screen; none for a visitor who asks for less motion.
    await until(page, () => window.hubState().loops === 1, 'the game on screen plays its loop');
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(400);
    assert.ok((await hubState()).loops <= 1, 'never two loops at once');
    // A slow scroll down the List, a step every 250 ms: no card is still long enough to fetch its loop.
    await page.click('#view'); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(900);
    const loopsBefore = await page.evaluate(() => performance.getEntriesByType('resource').filter(r => /-loop\.webp/.test(r.name)).length);
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 60) { scrollTo(0, y); await new Promise(r => setTimeout(r, 250)); } });
    const loopsAfter = await page.evaluate(() => performance.getEntriesByType('resource').filter(r => /-loop\.webp/.test(r.name)).length);
    assert.ok(loopsAfter - loopsBefore <= 1, `a slow scroll fetches at most one loop (fetched ${loopsAfter - loopsBefore})`);
    await page.evaluate(() => scrollTo(0, 0)); await page.click('#view');
    await tablet();
    // The switch above the pictures stops them, and starts them again; a stop is kept on a reload.
    await page.focus('#motion'); await page.keyboard.press('Enter');
    hub = await hubState();
    assert.equal(hub.still, true, 'the motion switch stops the pictures'); assert.equal(hub.loops, 0, 'and no loop is left on the page');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'motion', 'the switch keeps the keyboard focus');
    assert.ok((await page.innerText('#motion')).trim().length > 0, 'the switch has a visible word');
    await page.reload(); await ready(); assert.equal((await hubState()).still, true, 'a stop is kept on a reload');
    await page.focus('#motion'); await page.keyboard.press('Enter'); assert.equal((await hubState()).still, false, 'and starts them again');
    await page.evaluate(() => localStorage.removeItem('all:set:previews'));
    await phone();
    // Old filter values open the nearest filter, and the address says so.
    for (const [old, now] of [['single', 'solo'], ['multi', 'friend']]) {
      await page.goto(`${base}/?who=${old}&lang=en`); await ready();
      assert.equal((await hubState()).who, now, `?who=${old} opens ${now}`);
      assert.equal(new URL(page.url()).searchParams.get('who'), now, `?who=${old}: the address becomes ?who=${now}`);
    }
    // The Trailer turns when its loop ends, not on a fixed timer, here on Sky Kitchen's loop (sizes.json `ms`):
    // still on Sky Kitchen shortly before its end, on the next game soon after. The page comes back to Sky Kitchen from
    // the history entry, and the next game's loop, fetched ahead, is fetched once.
    {
      const ms = JSON.parse(await (await page.request.get(`${base}/all/previews/sizes.json`)).text()).find(s => s.slug === 'kitchen').ms;
      await page.goto(`${base}/?lang=en&who=all`);
      await page.evaluate(() => history.replaceState({ featured: 'kitchen' }, '')); await page.reload(); await ready();
      assert.equal((await hubState()).featured, 'kitchen', 'a reload returns to the game in the history entry');
      await until(page, () => window.hubState().loopMs > 0 && document.querySelector('.trailer .shot.live'), 'the Trailer plays Sky Kitchen', 10000);
      const t0 = Date.now();
      assert.equal((await hubState()).loopMs, ms, 'the page reads the loop length from the file, as sizes.json records it');
      const next = MAIN[(MAIN.findIndex(([href]) => href === '/kitchen/') + 1) % MAIN.length][0].split('/').filter(Boolean).at(-1);
      await page.waitForTimeout(Math.max(0, ms - 700 - (Date.now() - t0)));
      assert.equal((await hubState()).featured, 'kitchen', `the Trailer does not turn before the loop ends (${ms} ms)`);
      await until(page, next => window.hubState().featured === next, 'the Trailer turns when the loop ends', 2500, next);
      assert.ok(await page.evaluate(next => { const e = performance.getEntriesByType('resource').find(r => r.name.endsWith(`/${next}-loop.webp`)); return !!e && e.startTime < performance.now() - 900; }, next), 'the next loop was asked for about 1.4 s before the turn');
      await until(page, () => document.querySelector('.trailer .shot.live'), 'the next loop plays', 5000);
      assert.equal(await page.evaluate(next => performance.getEntriesByType('resource').filter(r => r.name.endsWith(`/${next}-loop.webp`)).length, next), 1, 'the loop fetched ahead is fetched once');
      await page.reload(); await ready();
      assert.equal((await hubState()).featured, next, 'a reload keeps the game the Trailer turned to');
      // A filter without the game showing starts at its own first game, and All brings the game back. Ant Promotion is
      // Solo only, so the Online filter leaves it out.
      await page.evaluate(() => history.replaceState({ featured: 'ant-promotion' }, '')); await page.reload(); await ready();
      await page.click('#who [data-who="online"]');
      assert.equal(await page.evaluate(() => window.hubState().featured === document.querySelector('#main a.card').dataset.slug && window.hubState().featured !== 'ant-promotion'), true, 'under Online the featured game is the one shown');
      await page.click('#who [data-who="all"]');
      assert.equal((await hubState()).featured, 'ant-promotion', 'back to All, the Trailer shows the game it showed before the filter');
      await page.evaluate(() => history.replaceState({}, '')); await page.reload(); await ready();
    }
    // Two phone widths, in both languages: the filter is one row inside the screen with each button at least 44 px,
    // the title is one line, List is inside the screen, and the first game is
    // named and its Play shown on the first screen with only the name and Play over the picture.
    const size = page.viewportSize();
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 568 }); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); // the Trailer measures again a frame after a resize
      for (const lang of ['en', 'tr']) {
        const narrow = await page.evaluate(() => { const rows = [...document.querySelectorAll('#who button')].map(b => b.getBoundingClientRect()), name = document.querySelector('.trailer .slide .name').getBoundingClientRect(), go = document.querySelector('.trailer .slide .go').getBoundingClientRect(), h1 = document.querySelector('h1'), list = document.querySelector('#view').getBoundingClientRect();
          return { wide: document.documentElement.scrollWidth > document.documentElement.clientWidth, inside: rows.every(r => r.left >= 0 && r.right <= innerWidth), oneRow: new Set(rows.map(r => Math.round(r.top))).size === 1, big: rows.every(r => r.width >= 44 && r.height >= 44), title: h1.getBoundingClientRect().height < parseFloat(getComputedStyle(h1).lineHeight) * 1.5, list: list.left >= 0 && list.right <= innerWidth && list.height >= 44, name: name.bottom <= innerHeight, play: go.bottom <= innerHeight, lang: document.documentElement.lang }; });
        assert.deepEqual(narrow, { wide: false, inside: true, oneRow: true, big: true, title: true, list: true, name: true, play: true, lang }, `${width} px wide, ${lang}`);
        // Two rows of full touch targets. At 320 and 390 px the picker
        // scrolls within the page. Between its two ends every game must
        // be wholly visible, with a working hit target in each row.
        const strip = await page.evaluate(async () => {
          const rail = document.querySelector('.trailer .dots'), before = rail.scrollLeft;
          const buttons = [...rail.querySelectorAll('.dot')], hits = new Set();
          const edges = rail.getBoundingClientRect(), top = window.scrollY;
          const move = async left => {
            rail.scrollTo({ left, behavior: 'instant' });
            await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
          };
          let big = true;
          for (const left of [0, rail.scrollWidth]) {
            await move(left);
            for (const button of buttons) {
              const r = button.getBoundingClientRect();
              big &&= r.width >= 44 && r.height >= 44;
              if (r.left < edges.left - 0.5 || r.right > edges.right + 0.5) continue;
              const target = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
              if (button.contains(target)) hits.add(button.dataset.slug);
            }
          }
          await move(before);
          return { big, rows: new Set(buttons.map(b => b.offsetTop)).size, reachable: hits.size,
            scrolls: rail.scrollWidth > rail.clientWidth && getComputedStyle(rail).overflowX === 'auto',
            inside: edges.left >= -0.5 && edges.right <= innerWidth + 0.5,
            stable: window.scrollY === top && document.documentElement.scrollWidth <= document.documentElement.clientWidth };
        });
        assert.deepEqual(strip, { big: true, rows: 2, reachable: ALL, scrolls: true, inside: true, stable: true },
          `${width} px wide, ${lang}, Trailer: each pick is within reach at either end of the two rows`);
        const cover = await page.evaluate(() => { const s = document.querySelector('.trailer .slide .shot').getBoundingClientRect(), t = document.querySelector('.trailer .slide .text').getBoundingClientRect(), go = document.querySelector('.trailer .slide .go').getBoundingClientRect();
          const w = Math.max(0, Math.min(s.right, t.right) - Math.max(s.left, t.left)), h = Math.max(0, Math.min(s.bottom, t.bottom) - Math.max(s.top, t.top)); return { share: w * h / (s.width * s.height), play: go.bottom <= innerHeight }; });
        assert.ok(cover.share <= 0.3 && cover.play, `${width} px wide, ${lang}, Trailer: the words cover ${Math.round(cover.share * 100)}% of the picture (at most 30%) and Play is on the first screen`);
        await page.click('#view');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth && document.querySelector('#main a.card .name').getBoundingClientRect().bottom <= innerHeight), true, `${width} px wide, ${lang}, List: the first game is named on the first screen`);
        await page.click('#view');
        await pickLang(page);
      }
    }
    // In Turkish a game is called by the name it shows in Turkish (Lantern is Fener), on the card and the button that shows it.
    const names = () => page.evaluate(() => [[...document.querySelectorAll('#main .name')].map(n => n.textContent).join(', '), [...document.querySelectorAll('.trailer .dot')].map(d => d.getAttribute('aria-label')).join(', ')]);
    await page.evaluate(() => sessionStorage.removeItem('hub:picnic:game')); await page.goto(`${base}/?lang=en`); await ready(); // the first game: the room remembers the last one shown
    await pickLang(page); let [shown, dots] = await names();
    assert.ok(/Fener/.test(shown) && !/Lantern/.test(shown) && /Fener/.test(dots) && /Karınca Terfisi/.test(dots) && !/Lantern|Ant Promotion/.test(dots), `Turkish names: ${shown} · ${dots}`);
    await pickLang(page); [shown, dots] = await names();
    assert.ok(/Lantern/.test(shown) && !/Fener/.test(shown) && /Lantern/.test(dots) && /Ant Promotion/.test(dots), `English names again: ${shown} · ${dots}`);
    // A short wide screen. Trailer: the 4:5 picture is whole (contained, in a box no wider than 0.8 times its height,
    // so it is near its own size), no more than 56% of the slide, and no word lies over it.
    await page.setViewportSize({ width: 1280, height: 720 });
    for (const slug of ['lantern', 'kitchen', 'crumbwar']) {
      await page.click(`.trailer .dot[data-slug="${slug}"]`);
      const r = await page.evaluate(() => { const slide = document.querySelector('.trailer .slide').getBoundingClientRect(), img = document.querySelector('.trailer .slide .shot img').getBoundingClientRect(), t = [...document.querySelectorAll('.trailer .slide .text > *')].map(e => e.getBoundingClientRect());
        return { whole: getComputedStyle(document.querySelector('.trailer .slide .shot img')).objectFit === 'contain' && img.width <= img.height * 0.8 + 3, narrow: img.width <= slide.width * 0.56 + 1, clear: t.every(e => e.right <= img.left + 1), inside: t.every(e => e.top >= slide.top && e.bottom <= slide.bottom), size: `${Math.round(img.width)}x${Math.round(img.height)} in ${Math.round(slide.width)}x${Math.round(slide.height)}` }; });
      assert.deepEqual(r, { whole: true, narrow: true, clear: true, inside: true, size: r.size }, `1280x720, Trailer, ${slug}: the picture is whole beside the words`);
    }
    assert.equal(await page.evaluate(() => document.querySelector('.trailer .slide .go').getBoundingClientRect().bottom <= innerHeight), true, '1280x720, Trailer: Play on the first screen');
    await page.setViewportSize(size);
    await tablet();
    // Less motion (the owner's own phone): stills by default, no loop fetched, but the switch is a plain switch. A press
    // plays the loops, and that choice is kept on later visits; a second press goes back to stills, also kept.
    await page.evaluate(() => { localStorage.removeItem('all:set:previews'); history.replaceState({}, ''); });
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await ready(); await page.waitForTimeout(500);
    hub = await hubState();
    assert.equal(hub.still, true); assert.equal(hub.loops, 0, 'less motion: stills by default');
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').some(r => /-loop\.webp/.test(r.name))), false, 'less motion: no loop is fetched');
    assert.deepEqual(await page.evaluate(() => { const m = document.querySelector('#motion'); return { pressed: m.getAttribute('aria-checked'), disabled: m.hasAttribute('disabled') || m.getAttribute('aria-disabled') === 'true' }; }), { pressed: 'false', disabled: false }, 'less motion: the switch is off and can be pressed');
    // Trailer with stills: nothing turns by itself.
    const held = (await hubState()).featured;
    await page.waitForTimeout(7000); assert.equal((await hubState()).featured, held, 'stills: the Trailer does not turn by itself');
    await page.focus('#motion'); await page.keyboard.press('Enter');
    assert.equal((await hubState()).still, false, 'less motion: a press turns the loops on');
    assert.equal(await page.getAttribute('#motion', 'aria-checked'), 'true'); assert.equal(await page.getAttribute('#motion', 'role'), 'switch', 'Motion is an on/off switch, not a second pressed pill beside List'); assert.equal(await page.getAttribute('#motion', 'aria-pressed'), null);
    await until(page, () => window.hubState().loops === 1, 'less motion, switched on: the loop plays', 8000);
    await page.reload(); await ready(); assert.equal((await hubState()).still, false, 'less motion: the choice to play is kept on a reload');
    await page.click('#motion'); await page.reload(); await ready(); assert.equal((await hubState()).still, true, 'and the choice to stop is kept too');
    await page.evaluate(() => localStorage.removeItem('all:set:previews'));
    await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.reload(); await ready();
    assert.equal((await hubState()).still, false, 'without less motion and without a choice, the loops play');
    // Turkish: the address follows the choice, the cards carry it into the games, and the one game with no Turkish says so.
    // The globe (2026-12-10, owner: "Remove TR from the globe icon, and maybe make that a tiny pop up"): an icon only,
    // named for what it does, that opens a menu: English, Türkçe (the one in use checked) and the request row. No "+".
    const globe = () => page.evaluate(() => { const b = document.querySelector('#lang'), r = b.getBoundingClientRect(); return { text: b.textContent.trim(), name: b.getAttribute('aria-label'), globe: !!b.querySelector('svg'), menu: b.getAttribute('aria-haspopup'), open: b.getAttribute('aria-expanded'), big: r.width >= 44 && r.height >= 44 }; });
    assert.deepEqual(await globe(), { text: '', name: 'Language: English. Choose a language', globe: true, menu: 'menu', open: 'false', big: true }, 'the globe has no text and is named for what it does');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.kit-lang-ask')].some(b => b.checkVisibility())), false, 'no "+" in the header');
    const menu = () => page.evaluate(() => { const m = document.querySelector('#topLangMenu'); if (!m) return { shown: false }; return { shown: m.checkVisibility(), rows: [...m.querySelectorAll('button')].map(b => [b.getAttribute('role'), b.textContent, b.getAttribute('aria-checked')]), focus: document.activeElement?.textContent ?? '', inside: m.getBoundingClientRect().right <= innerWidth + .5 && m.getBoundingClientRect().left >= -.5 }; });
    assert.equal(await page.evaluate(() => document.querySelector('#topLangMenu, .kit-lang-ask')), null, 'the closed menu and the hidden "+" are not in the page: a reader that ignores hidden met a check mark after the globe');
    await page.click('#lang');
    assert.deepEqual(await menu(), { shown: true, rows: [['menuitemradio', 'English', 'true'], ['menuitemradio', 'Türkçe', 'false'], ['menuitem', 'Request another language…', null]], focus: 'English', inside: true }, 'a press opens the menu, with the focus on the language in use');
    assert.equal((await globe()).open, 'true', 'and says it is open');
    await page.keyboard.press('ArrowDown'); assert.equal((await menu()).focus, 'Türkçe', 'arrow keys move in the menu');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); assert.equal((await menu()).focus, 'English', 'and wrap round');
    await page.keyboard.press('Escape');
    assert.deepEqual([(await menu()).shown, (await globe()).open, await page.evaluate(() => document.activeElement?.id)], [false, 'false', 'lang'], 'Escape closes it and gives the focus back to the globe');
    await page.click('#lang'); await page.mouse.click(400, 1000);
    assert.equal((await menu()).shown, false, 'a press outside closes it');
    await page.focus('#lang'); await page.keyboard.press('Enter'); await page.keyboard.press('Tab');
    assert.equal((await menu()).shown, false, 'Tab leaves and closes it');
    await page.click('#lang'); await page.click('#topLangMenu [lang=en]');
    assert.equal(await page.textContent('h1'), TITLE.en, 'picking the language in use changes nothing');
    await pickLang(page); assert.equal(await page.textContent('h1'), TITLE.tr, 'Turkish');
    assert.deepEqual(await page.evaluate(() => [document.title, document.querySelector('#home').getAttribute('aria-label'), document.querySelector('#brand').textContent]), [`${TITLE.tr} · ${SITE_NAME.en}`, SITE_NAME.en, SITE_NAME.en], 'the site’s name is the same in Turkish');
    assert.equal(new URL(page.url()).searchParams.get('lang'), 'tr', 'the address follows the language');
    assert.deepEqual([(await globe()).text, (await globe()).name], ['', 'Dil: Türkçe. Bir dil seç'], 'in Turkish the globe is named in Turkish');
    // The menu's last row asks for another language (kit/lang.js's form): Send posts the name, the page and the language
    // in use, and nothing else, then thanks the visitor.
    let asked = null;
    await page.route('**/lab-api/lang-request', async route => { asked = route.request().postDataJSON(); await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, known: asked.lang !== 'Ispanyoca' }) }); });
    await page.click('#lang');
    assert.deepEqual((await menu()).rows.map(r => r[1]), ['English', 'Türkçe', 'Başka bir dil iste…'], 'the request row is named in the page\'s language');
    await page.click('#topLangMenu .ask');
    assert.deepEqual(await page.$eval('.kit-lang-dialog .discord a', a => [a.href, a.textContent, a.offsetHeight > 0]), ['https://discord.gg/nrGeCnhXFH', 'Discord\'da bu dil hakkında daha çok şey anlat', true], 'the form also points to the Discord channel for language requests');
    await page.fill('#kit-lang-name', 'Ispanyoca'); await page.click('.kit-lang-dialog [type=submit]');
    await until(page, () => /tanıyamadık/.test(document.querySelector('.kit-lang-dialog [role=status]')?.textContent || '') && !document.querySelector('.kit-lang-dialog [type=submit]').disabled, 'a name the site does not know is not thanked: the form stays open for another spelling');
    await page.fill('#kit-lang-name', 'İspanyolca'); await page.click('.kit-lang-dialog [type=submit]');
    await until(page, () => /Teşekkürler/.test(document.querySelector('.kit-lang-dialog [role=status]')?.textContent || ''), 'the request is thanked');
    assert.deepEqual(asked, { lang: 'İspanyolca', page: '', cur: 'tr' }, 'only the name, the page and the language in use are sent');
    await page.click('.kit-lang-dialog .close'); await page.unroute('**/lab-api/lang-request');
    await until(page, () => document.activeElement?.id === 'lang', 'closing the form returns the focus to the globe');
    await page.click('#view');
    assert.deepEqual(await cardHrefs(), MAIN.map(([href]) => `${played(href)}?lang=tr`), 'the cards carry the language into the games');
    // Cinderhill keeps its label until the campaign translation (lab-5w7.79).
    for (const [href] of MAIN) {
      const how = await page.textContent(`#main a.card[href^="${played(href)}"] .how`);
      if (['/exile/', '/cinderhill/', '/fox/', ...STORY.map(([address]) => address)].includes(href)) assert.match(how, /Yalnızca İngilizce/, href);
      else assert.doesNotMatch(how, /İngilizce/, href);
    }
    await page.click('#view');
    await pickLang(page); assert.equal(new URL(page.url()).searchParams.has('lang'), false, 'back to English: the address drops the language');
    await page.reload(); await ready(); assert.equal(await page.textContent('h1'), TITLE.en, 'and a reload stays in English');
    assert.equal(await page.evaluate(() => document.title), `${TITLE.en} · ${SITE_NAME.en}`, 'the tab says the title and the site\'s name');
    assert.equal(await page.getAttribute('#home', 'aria-label'), SITE_NAME.en, 'the site’s accessible name above the heading');
    assert.deepEqual(await page.$eval('#brand .brand-dot', dot => [dot.previousSibling.textContent, dot.nextSibling.textContent]), ['Pocket Picnic ', 'Party']);
    assert.equal(await page.textContent('#brand'), SITE_NAME.en);
    assert.ok(await page.$eval('#brand .brand-dot', dot => dot.offsetHeight <= parseFloat(getComputedStyle(dot).fontSize) * .4 && dot.getBoundingClientRect().bottom < dot.parentElement.getBoundingClientRect().bottom - 4), 'the ember is small and raised over the rule');
    // Since 2026-12-09 (lab-72tc) it also keeps hub:seen, the time of this visit and the last (experiments/all/played.js).
    // No card was pressed in this run, so there is no hub:opened.
    assert.equal(await page.evaluate(() => Object.keys(localStorage).filter(k => !k.startsWith('all:set:') && k !== 'kit:lang').sort().join()), 'hub:seen,hub:streak', 'the all-games page writes only its own keys and the language');

    for (const href of lab) {
      if (!href.startsWith('/') || href.startsWith('/crumbwar/') || href === '/haul/') continue;
      // A story game is built from games/<slug>/, which this server does not serve: its source must be in the checkout.
      if (STORY.some(([address]) => address === href) && !existsSync(new URL(`experiments${href}index.html`, checkoutRoot))) { assert.ok(existsSync(new URL(`games${href}index.html`, checkoutRoot)), `${href} is a game in this checkout`); continue; }
      assert.equal(await page.evaluate(async href => (await fetch(href)).status, href), 200, `${href} answers`);
    }
    const old = '/experiments/?lang=tr&src=friend';
    const response = await page.goto(base + old); await ready();
    assert.equal(response.request().redirectedFrom()?.url(), base + old, 'the old address redirects');
    assert.equal(page.url(), base + '/?lang=tr&src=friend', 'the redirect keeps the query');
    assert.equal(await page.textContent('h1'), TITLE.tr, 'the destination uses the requested language');
  },
  // The optional account page (2026-12-09, lab-72tc; experiments/you/). A guest sees two short paragraphs and two buttons,
  // and the page asks the account server nothing (a request would be a 404 here, a page error). Turkish, the phone
  // layout, a browser with no passkeys, and the Account entry top right on the root page, /today/ and /small/. Passkey runs: check/account.mjs.
  async you(page, { base, until }) {
    const requests = []; page.on('request', r => { if (new URL(r.url()).pathname.startsWith('/account-api/')) requests.push(r.url()); });
    const view = () => page.evaluate(() => window.youState?.().view);
    // Linux WebKit (CI) has no passkey support at all, so the page would show its no-passkeys view. The guest view is what
    // this check reads, so a browser without the API gets a stand-in that only makes the page's own test pass.
    await page.addInitScript(() => {
      if (typeof window.PublicKeyCredential !== 'function') window.PublicKeyCredential = function PublicKeyCredential() {};
      if (!navigator.credentials) Object.defineProperty(navigator, 'credentials', { value: {}, configurable: true });
      if (typeof navigator.credentials.create !== 'function') navigator.credentials.create = () => Promise.reject(new Error('no passkeys in this browser'));
    });
    await page.goto(`${base}/you/?lang=en`); await until(page, () => window.youState?.().view === 'guest', 'the guest view');
    assert.equal(await page.isVisible('#account'), false);
    for (const id of ['#create', '#signin']) {
      const box = await page.locator(id).boundingBox();
      assert.ok(box && box.height >= 44, `${id} is at least 44 px tall`);
    }
    assert.equal(await page.textContent('#create'), 'Create a passkey account');
    assert.match(await page.textContent('#guest'), /works without an account/);
    await page.waitForSelector('#no-local-saves:not([hidden])');
    assert.ok(await page.isEnabled('#restore-saves') && await page.isDisabled('#backup-all') && await page.isDisabled('#reset-all'), 'only Restore is available with no local saves');
    assert.ok(await page.isVisible('#lang'), 'the account has its own language button on phones');
    assert.match(await page.textContent('#guest'), /Haul's and Crumbwar's ladders are separate/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'nothing wider than the phone');
    await page.goto(`${base}/you/?lang=tr`); await until(page, () => window.youState?.().view === 'guest', 'the guest view in Turkish');
    assert.equal(await page.textContent('#signin'), 'Geçiş anahtarıyla gir');
    assert.equal(await page.getAttribute('#guest #privacy', 'href'), '/about/#gizlilik');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'Turkish fits too');
    // On /you/ the Account entry top right is this page: marked as the current page, not a link.
    assert.deepEqual(await page.$eval('#acct', e => [e.tagName, e.getAttribute('aria-current'), e.getAttribute('aria-label'), e.checkVisibility()]), ['SPAN', 'page', 'Hesap', true], 'on /you/ the entry is the current page');
    await page.evaluate(async () => {
      localStorage.setItem('lantern-night', '6');
      localStorage.setItem('kitchen-save', '{"day":3}');
      localStorage.setItem('kit:music', '0');
      await new Promise((resolve, reject) => {
        const request = indexedDB.open('games-rope-v1', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('pages');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result, tx = db.transaction('pages', 'readwrite');
          tx.objectStore('pages').put({ day: 3 }, 'slot');
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onabort = () => reject(tx.error);
        };
      });
    });
    await page.reload();
    const lantern = page.locator('#local-games [data-slug="lantern"]');
    await lantern.waitFor();
    assert.equal(await lantern.locator('a').getAttribute('href'), '/lantern/?lang=tr');
    assert.equal(await lantern.locator('a').innerText(), 'Fener');
    assert.equal(await page.textContent('#local-count'), '3');
    assert.equal(await lantern.locator('.local-backup').getAttribute('aria-label'), 'Yedekle · Fener');
    assert.equal(await lantern.locator('.local-reset').getAttribute('aria-label'), 'Sıfırla · Fener');
    assert.ok(await page.evaluate(() => {
      const restore = document.querySelector('#restore-saves'), note = document.getElementById(restore.getAttribute('aria-describedby'));
      return restore.parentElement.contains(document.querySelector('#backup-all')) && note.checkVisibility()
        && note.textContent.includes('ilerlemeni ve seçtiğin ayarları korur')
        && !!(restore.compareDocumentPosition(document.querySelector('#local-games')) & Node.DOCUMENT_POSITION_FOLLOWING);
    }), 'backup and restore sit above the list, with the restore rule visible');
    assert.equal(await page.textContent('#reset-all'), 'Bu tarayıcıdaki kayıtları sıfırla');
    await lantern.locator('.local-reset').click();
    assert.match(await page.locator('#reset-saves[open]').innerText(), /Fener/);
    assert.match(await page.locator('#reset-saves').evaluate(d => getComputedStyle(d).backgroundColor), /^rgb\(/, 'the reset dialog is not see-through');
    const backup = page.waitForEvent('download');
    await page.click('#backup-first');
    const download = await backup;
    assert.match(download.suggestedFilename(), /^lantern-save-/);
    await page.click('#reset-confirm');
    await lantern.waitFor({ state: 'detached' });
    const savedHere = () => page.evaluate(() => ['lantern-night', 'kitchen-save', 'kit:music'].map(k => localStorage.getItem(k)));
    assert.deepEqual(await savedHere(), [null, '{"day":3}', '0']);
    await page.locator('#save-file').setInputFiles(await download.path());
    await lantern.waitFor();
    assert.deepEqual(await savedHere(), ['6', '{"day":3}', '0']);
    const rope = page.locator('#local-games [data-slug="rope"]');
    await rope.locator('.local-reset').click();
    const ropeBackup = page.waitForEvent('download');
    await page.click('#backup-first');
    const ropeDownload = await ropeBackup;
    // Give a game tab's queued write the first transaction, after the reset's snapshot was read.
    await page.evaluate(() => {
      const transaction = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function (stores, mode, options) {
        if (this.name === 'games-rope-v1' && mode === 'readwrite') {
          IDBDatabase.prototype.transaction = transaction;
          transaction.call(this, 'pages', 'readwrite').objectStore('pages').put({ day: 4 }, 'slot');
        }
        return transaction.call(this, stores, mode, options);
      };
    });
    await page.click('#reset-confirm');
    await until(page, () => document.getElementById('local-status').textContent.includes('Bir kayıt değişti'), 'a queued write stops reset');
    const records = () => page.evaluate(async () => (await import('/kit/save-export.js').then(m => m.readDatabase('games-rope-v1'))).stores.pages.records);
    assert.deepEqual(await records(), [['slot', { day: 4 }]]);
    await rope.locator('.local-reset').click();
    await page.click('#reset-confirm');
    await rope.waitFor({ state: 'detached' });
    assert.deepEqual(await records(), [], 'confirmed database reset clears its records');
    await page.locator('#save-file').setInputFiles(await ropeDownload.path());
    await rope.waitFor();
    assert.deepEqual(await records(), [['slot', { day: 3 }]]);
    await page.click('#reset-all'); await page.click('#reset-confirm');
    await page.waitForSelector('#no-local-saves:not([hidden])');
    assert.deepEqual(await savedHere(), [null, null, '0']);
    // Draw an existing account record through the language redraw, without a sync or passkey request.
    await page.evaluate(() => localStorage.setItem('hub:acct', JSON.stringify({ groups: { lantern: { v: 1, h: 'fixture' }, ring: { v: 1, h: 'fixture' }, site: { v: 1, h: 'fixture' } } })));
    for (const lang of ['en', 'tr']) {
      await pickLang(page);
      await until(page, lang => document.documentElement.lang === lang && window.youState().view === 'account', 'account rows in the new language', 4000, lang);
      const suffix = lang === 'tr' ? '?lang=tr' : '';
      assert.deepEqual((await page.$$eval('#games a', as => as.map(a => a.getAttribute('href')))).sort(), ['/lantern/' + suffix, '/small/ring/' + suffix]);
      assert.equal(await page.locator('#games .other a').count(), 0);
    }
    await page.evaluate(() => localStorage.removeItem('hub:acct'));
    // A transient read failure must not present an empty list. Retry here without signing in or reloading.
    await page.evaluate(() => {
      const dbs = indexedDB.databases.bind(indexedDB);
      indexedDB.databases = () => { indexedDB.databases = dbs; return Promise.reject(new Error('read interrupted')); };
      localStorage.setItem('lantern-night', '9');
      dispatchEvent(new Event('focus'));
    });
    await page.waitForSelector('#retry-saves');
    assert.ok(!await page.isVisible('#no-local-saves') && await page.isDisabled('#restore-saves'));
    await page.click('#retry-saves'); await lantern.waitFor();
    assert.ok(!await page.isVisible('#retry-saves') && await page.isEnabled('#backup-all'));
    // The original Unity campaign cannot be included in a file backup or reset from this page.
    await page.evaluate(() => new Promise((resolve, reject) => {
      const request = indexedDB.open('/idbfs', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result, tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put('old campaign', 'slot');
        tx.oncomplete = () => { db.close(); dispatchEvent(new Event('focus')); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
    }));
    const unity = page.locator('#local-games [data-slug="unity"]');
    await unity.waitFor();
    assert.match(await unity.innerText(), /Exile .*Unity/);
    assert.equal(await unity.locator('button').count(), 0);
    // The root page (2026-12-10, owner: "Move account to its usual place, top right"): one Account link, top right, for
    // every visitor, and none in the footer. On a phone an icon with its name; from 700 px it also says Account. A stray
    // record on a host that is not the account host changes nothing (check/account.mjs shows the states there).
    const acctLinks = () => page.$$eval('a[href="/you/"]', a => a.map(e => { const r = e.getBoundingClientRect(), g = document.querySelector('#gear').getBoundingClientRect();
      return { foot: e.closest('.foot') !== null, top: e.closest('header.top') !== null, shown: e.checkVisibility(), name: e.getAttribute('aria-label'), word: e.querySelector('.top-word').checkVisibility() ? e.querySelector('.top-word').textContent : '',
        right: r.right <= g.left + .5 && Math.abs((r.top + r.bottom) / 2 - (g.top + g.bottom) / 2) < 2 && g.right >= innerWidth - 100, big: r.width >= 44 && r.height >= 44, dot: e.querySelector('.top-dot').checkVisibility() }; }));
    await page.goto(`${base}/?lang=en`); await page.waitForSelector('#main a.card');
    assert.deepEqual(await acctLinks(), [{ foot: false, top: true, shown: true, name: 'Account', word: (await page.viewportSize()).width < 1100 ? '' : 'Account', right: true, big: true, dot: false }], 'a guest sees one Account link, top right just before the cog, and no other');
    await page.evaluate(() => localStorage.setItem('hub:acct', '{"groups":{}}'));
    await page.goto(`${base}/?lang=tr`); await page.waitForSelector('#main a.card');
    assert.deepEqual((await acctLinks()).map(l => [l.name, l.shown]), [['Hesap', true]], 'the Account link in Turkish');
    await page.evaluate(() => localStorage.removeItem('hub:acct'));
    // Every room has the same corner: Account, then the cog; on a phone the language is inside Settings.
    for (const path of ['/today/?lang=en', '/party/?lang=en', `/small/?lang=en&day=${DAY}`]) {
      await page.goto(base + path); await page.waitForSelector('#gear:not([hidden])');
      assert.deepEqual(await page.evaluate(() => { const a = document.querySelector('#acct'), g = document.querySelector('#gear'); return [a.getAttribute('href'), a.checkVisibility(), a.compareDocumentPosition(g) === Node.DOCUMENT_POSITION_FOLLOWING, g.getAttribute('aria-label'), [...document.querySelectorAll('.kit-lang-ask')].some(b => b.checkVisibility())]; }),
        ['/you/', true, true, 'Settings', false], `${path}: Account then Settings, and no "+"`);
      await page.click('#gear'); await page.waitForSelector('#settings[open]'); assert.equal(await page.locator('#settings .set-langs button[aria-pressed]').count(), 2, `${path}: the cog opens Settings with the languages`); await page.keyboard.press('Escape');
    }
    // No passkeys in this browser: the page says so and shows nothing else.
    await page.addInitScript(() => { delete window.PublicKeyCredential; });
    await page.goto(`${base}/you/?lang=en`); await until(page, () => window.youState?.().view === 'nokeys', 'the no-passkeys view');
    assert.equal(await page.isVisible('#create'), false); assert.equal(await page.isVisible('#signin'), false);
    assert.equal(await view(), 'nokeys');
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('no storage', 'SecurityError'); } }));
    await page.goto(`${base}/you/?lang=en`); await until(page, () => window.youState?.().view === 'blocked', 'the storage explanation');
    assert.ok(await page.isVisible('#blocked') && !await page.isVisible('#local-saves'), 'storage blocked does not imply empty saves');
    assert.deepEqual(requests, [], 'no request to the account server');
    assert.deepEqual(await page.context().cookies(), [], 'no cookie');
  },
  async 'lantern daily link'(page, { base, until }) {
    await page.goto(`${base}/today/?lang=tr`);
    await page.evaluate(() => {
      for (const [key, value] of Object.entries({ 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-howto-seen': '1', 'lantern-share': '' })) localStorage.setItem(key, value);
    });
    await page.reload();
    await page.locator('a[href="/lantern/?daily=1&lang=tr"]').first().click();
    await until(page, () => window.lanternState?.().screen === 'dayStart', 'the daily opens from Daily');
    const privacy = page.locator('#recordDay .lab-notice a');
    assert.ok(await privacy.isVisible(), 'the daily start card shows the privacy link');
    assert.equal(await privacy.getAttribute('href'), '/about/?lang=tr#gizlilik');
    await page.click('#dayStartGo');
    await until(page, () => window.lanternState?.().playing, 'the daily starts');
    assert.equal(await page.evaluate(() => history.state?.lanternRun), 1, 'the run has its own history entry');
    await page.evaluate(() => Object.assign(window.lanternSim(), { light: 0.0001, warm: 0, hearts: 0, safe: 0 }));
    const link = page.locator('a.kit-tomorrow');
    await link.waitFor();
    assert.equal(await link.getAttribute('href'), '/today/?lang=tr');
    await link.click();
    await page.waitForURL(`${base}/today/?lang=tr`, { timeout: 5000 });
  },
  async 'picnic 3d'(page, { base, until }) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      const mode = new URLSearchParams(location.search).get('gl');
      const getContext = HTMLCanvasElement.prototype.getContext;
      const asked = window.graphicsProbe = { calls: [], released: 0 };
      let frames = 0;
      function frame() {
        if (document.querySelector('#main .card:is([data-slug="kitchen"], [data-slug="cinderhill"])')) frames++;
        if (frames < 2) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (!/^webgl/.test(type)) return getContext.call(this, type, ...args);
        asked.calls.push({ type, frames, attached: this.isConnected });
        if (mode === 'throws') throw new Error('WebGL is blocked');
        if (mode === 'missing') return null;
        return {
          isContextLost: () => mode === 'lost',
          getExtension: name => name === 'WEBGL_lose_context' ? { loseContext: () => asked.released++ } : null,
        };
      };
    });
    const probe = () => page.evaluate(() => window.graphicsProbe);
    const frames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const note = '.needs-3d', sizes = [[360, 660], [699, 660], [700, 660], [900, 660], [1440, 900]];
    for (const lang of ['en', 'tr']) {
      await page.setViewportSize({ width: 360, height: 660 });
      await page.goto(`${base}/?who=all&g=lantern&lang=${lang}&gl=missing`);
      await page.waitForSelector('.slide[data-slug="lantern"]'); await frames();
      assert.deepEqual(await probe(), { calls: [], released: 0 }, 'other games can draw without asking for WebGL');
      const copy = lang === 'en' ? 'Needs 3D graphics, which are off in this browser' : '3B grafik gerekiyor, bu tarayıcıda kapalı';
      await page.click('.dot[data-slug="exile"]'); await frames();
      assert.equal(await page.locator('.slide[data-slug="exile"] .needs-3d').count(), 0, 'Exile still plays on the survey map');
      assert.equal(await page.getAttribute('.slide', 'href'), `/exile/${lang === 'tr' ? '?lang=tr' : ''}`);
      assert.deepEqual(await probe(), { calls: [], released: 0 }, 'a game with a map renderer needs no graphics probe');
      for (const slug of ['kitchen', 'cinderhill']) {
        await page.click(`.dot[data-slug="${slug}"]`);
        assert.equal(await page.textContent(`.slide[data-slug="${slug}"] ${note}`), copy);
        assert.equal(await page.getAttribute('.slide', 'href'), `/${slug}/${lang === 'tr' ? '?lang=tr' : ''}`);
        assert.equal(await page.textContent('.slide .go'), lang === 'en' ? 'Play' : 'Oyna');
      }
      assert.deepEqual(await probe(), { calls: [{ type: 'webgl2', frames: 2, attached: false }], released: 0 }, 'one fresh canvas after a frame with an eligible card');
      for (const look of ['trailer', 'list']) {
        if (look === 'list') await page.click('#view');
        assert.deepEqual(await page.$$eval(`#main ${note}`, notes => notes.map(n => n.closest('.card').dataset.slug)),
          look === 'list' ? ['kitchen', 'cinderhill'] : ['cinderhill'], 'only games requiring WebGL carry the warning');
        for (const [width, height] of sizes) {
          await page.setViewportSize({ width, height }); await frames();
          const fit = await page.$$eval(`#main ${note}`, notes => notes.every(n => {
            const card = n.closest('.card'), bounds = card.getBoundingClientRect(), box = n.getBoundingClientRect();
            const range = document.createRange(); range.selectNodeContents(n);
            const text = range.getBoundingClientRect(), oneLine = range.getClientRects().length === 1;
            const sharesSpace = [...card.querySelectorAll('.shot, .name, .line, .meta, .go')].some(el => {
              const r = el.getBoundingClientRect();
              return r.width && r.height && box.left < r.right - .5 && r.left < box.right - .5 && box.top < r.bottom - .5 && r.top < box.bottom - .5;
            });
            n.remove(); const unmarkedHeight = card.getBoundingClientRect().height; card.prepend(n);
            return Math.abs(bounds.height - unmarkedHeight) < .5 && !sharesSpace && text.left >= bounds.left && text.right <= bounds.right
              && oneLine;
          }));
          assert.ok(fit, `${look} ${lang} ${width}×${height}: one line without overlap or a change in card height`);
          if (look === 'trailer') assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'Trailer fits the screen with a warning');
        }
      }
      assert.equal((await probe()).calls.length, 1, 'changing looks keeps the result');
    }
    for (const [mode, released, warned] of [['throws', 0, true], ['lost', 1, true], ['works', 1, false]]) {
      await page.goto(`${base}/?g=kitchen&who=all&lang=en&gl=${mode}`);
      await until(page, () => window.graphicsProbe.calls.length === 1, `the WebGL probe in ${mode}`);
      await frames();
      assert.deepEqual(await probe(), { calls: [{ type: 'webgl2', frames: 2, attached: false }], released });
      assert.equal(await page.locator(note).count(), Number(warned), `${mode}: only unusable WebGL shows the warning`);
    }
  },
  // The games list never slides under a finger (owner, 2026-12-04, 2026-12-15 twice: "a weird scroll", "a tiny scroll again").
  // Both faults came from a few pixels: nine 44 px picks on a 390 px phone, then the dot that marks a played game, whose rule
  // pushed the small picture 3 px out of the row in Chromium. So: every phone width, with no game played and with all of
  // them, each game picked in turn; the strip is pushed both ways and must not move, and a played pick sits where an unplayed one does.
  async 'games strip'(page, { base }) {
    const slugs = MAIN.map(([href]) => slugOf(href)), spots = {};
    for (const played of [false, true]) {
      await page.goto(`${base}/notes/button.js`);
      await page.evaluate(([slugs, played]) => { localStorage.clear(); localStorage.setItem('all:set:previews', 'still'); if (played) localStorage.setItem('hub:opened', JSON.stringify(Object.fromEntries(slugs.map(s => [s, Date.now() - 9e6])))); }, [slugs, played]);
      for (const width of [320, 360, 375, 390, 393, 402, 412, 430]) for (const who of ['', '&who=story']) {
        await page.setViewportSize({ width, height: 700 }); await page.evaluate(() => sessionStorage.clear()); await page.goto(`${base}/?lang=en${who}`); await page.waitForSelector('.trailer .dot');
        const at = `${width} px${who}, ${played ? 'every game played' : 'nothing played'}`;
        const got = await page.evaluate(async () => {
          const moved = [], spots = [], strip = document.querySelector('.trailer .dots');
          for (const dot of strip.querySelectorAll('.dot')) {
            dot.click(); await new Promise(r => setTimeout(r, 180)); // the pick's own 150 ms transition
            strip.scrollTop = 20; if (strip.scrollTop) moved.push(`${dot.dataset.slug}: down ${strip.scrollTop}`); strip.scrollTop = 0;
            const frame = strip.getBoundingClientRect(), selected = dot.getBoundingClientRect();
            if (selected.left < frame.left - 1 || selected.right > frame.right + 1) moved.push(dot.dataset.slug + ' off screen');
            if (!dot.contains(document.elementFromPoint(selected.x + selected.width / 2, selected.y + selected.height / 2))) moved.push(dot.dataset.slug + ' obscured');
            if (strip.scrollHeight > strip.clientHeight) moved.push(`${dot.dataset.slug}: ${strip.scrollHeight} px of content in ${strip.clientHeight}`);
            const d = dot.getBoundingClientRect(), t = dot.querySelector('.thumb').getBoundingClientRect(); spots.push(Math.round((t.top + t.bottom - d.top - d.bottom) / 2));
          }
          const buttons = [...strip.querySelectorAll('.dot')], rects = buttons.map(b => b.getBoundingClientRect());
          const target = 44;
          const rows = [...new Set(rects.map(r => Math.round(r.y)))].map(y => rects.filter(r => Math.round(r.y) === y).length);
          const hits = rects.every((r, i) => r.width >= target - .1 && r.height >= 44);
          return { moved, spots, rows, hits, marks: strip.querySelectorAll('.dot.was').length, dots: buttons.length, wide: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        });
        if (!who) assert.deepEqual(got.rows, [Math.ceil(slugs.length / 2), Math.floor(slugs.length / 2)], `${at}: two even rows`);
        assert.ok(got.hits, `${at}: the center of every pick selects that game`);
        assert.deepEqual(got.moved, [], `${at}: each game is reachable and the strip does not slide vertically`);
        assert.equal(got.wide, 0, `${at}: the page is no wider than the phone`);
        if (!who) assert.equal(got.marks, played ? got.dots : 0, `${at}: the played marks`);
        if (played) assert.deepEqual(got.spots, spots[width + who], `${at}: a played game's picture sits where an unplayed one does`); else spots[width + who] = got.spots;
      }
    }
    for (const lang of ['en', 'tr']) {
      await page.setViewportSize({ width: 390, height: 660 });
      await page.goto(`${base}/?lang=${lang}&who=all&g=lantern`);
      await page.waitForSelector('.trailer .slide');
      await page.click('#who [data-who=story]');
      const exile = await page.waitForSelector('.trailer .slide[data-slug=exile]');
      assert.equal(new URL(await exile.getAttribute('href'), base).pathname, '/exile/');
      assert.equal(await page.locator('.trailer .dot[data-slug=exile]').count(), 1);
      assert.equal(new URL(page.url()).searchParams.get('who'), 'story');
      await page.click('#who [data-who=all]');
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.waitForTimeout(100);
      assert.ok(await page.$$eval('.trailer .dot', picks => picks.every(pick => {
        pick.click();
        return document.documentElement.scrollHeight <= innerHeight + 1;
      })), 'selecting a game does not reflow the labels below the screen');
      await page.setViewportSize({ width: 390, height: 660 });
      await page.locator('.trailer .dot').first().click();
      await page.focus('.trailer .dot[aria-pressed=true]');
      for (const [key, expected] of [['ArrowDown', slugs[Math.ceil(slugs.length / 2)]], ['ArrowUp', slugs[0]]]) {
        await page.keyboard.press(key);
        assert.equal(await page.getAttribute('.trailer .dot:focus[aria-pressed=true]', 'data-slug'), expected);
      }
      await cardCopy(page, '.trailer .slide .line', MAIN.map(([href, , en]) => [href, lang === 'en' ? en : FACTS[slugOf(href)].tr]));
      await swipeCards(page, false);
      await page.setViewportSize({ width: 360, height: 660 });
      await page.goto(`${base}/?who=friend&lang=${lang}`);
      await page.waitForSelector('#also a');
      // The row as it is (two games fit without sliding), then with more games than fit, which must slide to the last one.
      for (const more of [0, 4]) {
      const row = await page.$eval('#also', (el, more) => {
        for (let i = 0; i < more; i++) el.append(el.lastElementChild.cloneNode(true));
        const wide = el.scrollWidth > el.clientWidth;
        const links = [...el.querySelectorAll('a')].map(a => a.getBoundingClientRect());
        const tab = document.querySelector('#rooms').getBoundingClientRect();
        el.scrollLeft = el.scrollWidth;
        return { height: el.offsetHeight, oneRow: links.every(r => r.top === links[0].top && r.height >= 44 && r.width >= 44),
          lastReachable: el.lastElementChild.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1,
          slides: el.scrollLeft > 0 === wide && (wide || !more), fits: el.getBoundingClientRect().bottom <= tab.top && document.documentElement.scrollHeight <= innerHeight };
      }, more);
      assert.deepEqual(row, { height: 44, oneRow: true, lastReachable: true, slides: true, fits: true }, `With a friend at 360 by 660, ${lang}, ${more} more games`);
      }
    }
  },
  // The four rooms (owner, 2026-12-16): one bar at the top, one along the bottom, and each room on one screen that does not
  // scroll (his words on 2026-12-15: "The games list has a tiny scroll again on the home page, and I don't like that"). Every
  // phone size of 360 by 660 and up, both languages, a fresh browser and one that has played everything, and every filter and view.
  async rooms(page, { base, until }) {
    const DAYS = new Date().toISOString().slice(0, 10), LOOK = { games: ['#who button', 5], small: ['#views button', 3], today: [], party: [] }, AT = { games: '/', small: '/small/', today: '/today/', party: '/party/' };
    const READY = { games: () => document.querySelector('.trailer .dot'), small: () => window.smallState, today: () => window.todayState?.().pulse !== 'waiting' && document.querySelector('#three .three-game'), party: () => window.partyState?.().pulse !== 'waiting' && window.todayRiver?.() };
    const slugs = [...MAIN.map(([href]) => slugOf(href)), ...SMALL.map(g => g.slug)];
    for (const played of [false, true]) for (const [room, path] of Object.entries(AT)) for (const lang of ['en', 'tr']) {
      await page.goto(`${base}/notes/button.js`);
      await page.evaluate(([slugs, played, day, saves]) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('all:set:previews', 'still'); if (!played) return;
        localStorage.setItem('hub:opened', JSON.stringify(Object.fromEntries(slugs.map(s => [s, Date.now() - 9e6])))); localStorage.setItem('lantern-daily', JSON.stringify({ d: day, s: 12812 }));
        for (const [k, v] of Object.entries(saves)) localStorage.setItem(k, JSON.stringify(v)); }, [slugs, played, DAYS, { ...everyDaily(DAYS), 'grapevine-save': { opened: 26, daily: { [localDay()]: 3, [DAYS]: 3 } } }]);
      await page.setViewportSize({ width: 390, height: 664 }); await page.goto(`${base}${path}?lang=${lang}`); await until(page, READY[room], `${room} is drawn`); await page.waitForTimeout(500);
      const [press, n] = LOOK[room];
      for (const [width, height] of [[360, 660], [375, 667], [390, 664], [412, 732], [430, 740], [390, 844], [1280, 720], [1440, 900]]) {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(120);
        for (let i = 0; i < (press ? n : 1); i++) {
          if (press) { await page.locator(press).nth(i).click(); await page.waitForTimeout(60); }
          const got = await page.evaluate(() => { const bar = document.querySelector('#rooms').getBoundingClientRect(), brand = document.querySelector('#home').getBoundingClientRect(), low = innerWidth < 900;
            const main = [...document.querySelectorAll('main a, main button')].filter(e => e.checkVisibility()).map(e => e.getBoundingClientRect()).filter(r => r.left < innerWidth && r.right > 0);
            return { down: document.documentElement.scrollHeight - innerHeight, across: document.documentElement.scrollWidth - document.documentElement.clientWidth, bar: low ? Math.abs(bar.bottom - innerHeight) < 1 : bar.top < 1, under: low ? main.filter(r => r.bottom > bar.top + 1).length : 0, brand: brand.top >= 0 && brand.height >= 44,
              tabs: [...document.querySelectorAll('#rooms a')].map(a => a.getBoundingClientRect()).every(r => r.height >= 44 && r.width >= 44) }; });
          assert.deepEqual({ ...got, down: Math.max(0, got.down) }, { down: 0, across: 0, bar: true, under: 0, brand: true, tabs: true }, `${room}, ${lang}, ${width} by ${height}, ${played ? 'everything played' : 'a fresh browser'}${press ? ', view ' + (i + 1) : ''}`);
          if (room === 'games') {
            const rows = await page.$$eval('.trailer .dot', dots => new Set(dots.map(e => e.offsetTop)).size);
            assert.ok(i === 0 ? rows === 2 : rows <= 2, `Picnic, ${lang} at ${width}px, filter ${i}: got ${rows} rows`);
          }
        }
      }
    }
    // The tabs: four links, the room's own marked, the language kept; Daily's tab counts the dailies left, and Party's dot is
    // there until Party has been opened. A press is an ordinary link, so Back returns to the room before.
    await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => localStorage.removeItem('hub:party'));
    // Two dailies played: every other save is cleared.
    await page.evaluate(([keys, day]) => { for (const k of keys) localStorage.removeItem(k); localStorage.setItem('lantern-daily', JSON.stringify({ d: day, s: 812 })); localStorage.setItem('harvest-save', JSON.stringify({ v: 1, stars: [3], daily: { [day]: 75 } })); }, [[...Object.keys(everyDaily(DAYS)), 'grapevine-save'], DAYS]); const left = 6;
    await page.evaluate(at => localStorage.setItem('hub:seen', JSON.stringify({ at: Date.now() - 1000, prev: at })), Date.parse(NEWS[2].at) - 1000);
    await page.goto(`${base}/?lang=tr`); await until(page, () => !document.querySelector('#rooms [data-room="today"] .rmark').hidden, 'the count on the Daily tab');
    assert.deepEqual(await page.$$eval('#rooms a', as => as.map(a => [a.getAttribute('href'), a.querySelector('.rname').textContent, a.getAttribute('aria-current')])), [['/small/?lang=tr', 'cep', null], ['/?lang=tr', 'piknik', 'page'], ['/today/?lang=tr', 'günlük', null], ['/party/?lang=tr', 'parti', null]]);
    assert.equal(await page.$eval('#rooms', bar => {
      const [pocket, picnic, daily, party] = [...bar.querySelectorAll('.rname')].map(e => getComputedStyle(e));
      const channel = n => { const s = n / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; };
      const lum = rgb => (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map(channel).reduce((v, c, i) => v + c * [.2126, .7152, .0722][i], 0);
      const contrast = (lum(daily.color) + .05) / (lum(getComputedStyle(bar).backgroundColor) + .05);
      return [pocket, picnic, daily, party].every(s => s.fontStyle === 'italic' && s.fontFamily.endsWith('serif'))
        && parseFloat(daily.fontSize) < parseFloat(picnic.fontSize) && daily.color !== picnic.color && contrast >= 4.5;
    }), true, 'italic serif tabs and a quieter Daily label with readable contrast');
    assert.equal(await page.textContent('#rooms [data-room="today"] .rmark'), String(left), 'the dailies left to play'); assert.match(await page.textContent('#rooms [data-room="today"] .rsr'), /oyun kaldı$/, 'in words for a screen reader'); assert.equal(await page.isVisible('#rooms [data-room="party"] .rmark'), true, 'something new since the last visit');
    await page.click('#rooms [data-room="party"]'); await until(page, () => window.partyState, 'the Party room'); await page.waitForTimeout(600);
    assert.equal(await page.isVisible('#rooms [data-room="party"] .rmark'), false, 'no dot on the room you are in');
    await page.goBack(); await page.waitForSelector('.trailer .dot'); await page.waitForTimeout(600);
    assert.equal(new URL(page.url()).pathname, '/'); assert.equal(await page.isVisible('#rooms [data-room="party"] .rmark'), false, 'and none once Party has been opened');
    // The brand: the site's name in the page's language, a link home from every room.
    for (const path of ['/today/', '/party/', '/small/']) { await page.goto(`${base}${path}?lang=en`); await until(page, () => document.querySelector('#brand .brand-dot').nextSibling.textContent === 'Party', 'the ember before party'); assert.equal(await page.getAttribute('#home', 'href'), '/'); }
    // /#settings (the other pages' footers) still opens the sheet. Without a script each room still has its bars and links.
    await page.goto(`${base}/?lang=en#settings`); await page.waitForSelector('#settings[open]'); await page.keyboard.press('Escape');
    for (const path of Object.values(AT)) { const raw = await (await page.request.get(`${base}${path === '/' ? '/all/' : path}index.html`)).text(); for (const to of Object.values(AT)) assert.ok(raw.includes(`<a href="${to}" data-room=`), `${path} links ${to} without a script`); }

    // Measure every navigation in Chromium (including entries just after input), and compare the shared control boxes
    // in both engines. Revisit Picnic after Party has cleared the unread dot.
    await page.addInitScript(() => {
      if (!globalThis.PerformanceObserver?.supportedEntryTypes?.includes('layout-shift')) return;
      window.roomShift = { total: 0, cls: 0 };
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          window.roomShift.total += entry.value;
          if (!entry.hadRecentInput) window.roomShift.cls += entry.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    const positions = () => page.evaluate(() => [...document.querySelectorAll('.rtop, #home, #acct, #gear, #lang, #rooms, #rooms a')].map(e => {
      const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(n => Math.round(n * 2) / 2);
    }));
    for (const [width, height] of [[360, 660], [1440, 900]]) for (const lang of ['en', 'tr']) {
      await page.setViewportSize({ width, height });
      await page.goto(`${base}/?lang=${lang}`); await until(page, READY.games, 'Picnic is drawn');
      await page.evaluate(at => { localStorage.removeItem('hub:party'); localStorage.setItem('hub:seen', JSON.stringify({ at: Date.now(), prev: at })); document.dispatchEvent(new Event('visibilitychange')); }, Date.parse(NEWS[2].at) - 1000);
      const before = await positions();
      const medals = await page.locator('#badgeChip').evaluate(e => {
        const r = e.getBoundingClientRect();
        return [!!e.closest('header'), r.width >= 44, r.height >= 44, !!e.getAttribute('aria-label')];
      });
      assert.deepEqual(medals, [width < 900, true, true, true], 'Badge placement, target and accessible count');
      const shifts = [];
      for (const room of ['small', 'today', 'party', 'games']) {
        await page.click(`#rooms [data-room="${room}"]`);
        await page.waitForURL(url => url.pathname === AT[room]); await until(page, READY[room], `${room} is drawn after a tab press`);
        await page.waitForTimeout(650);
        assert.deepEqual(await positions(), before, `${room}: bars and controls stay put at ${width}x${height} (${lang})`);
        assert.equal(await page.evaluate(() => scrollY), 0, 'the tab opens at the top');
        if (room === 'party') {
          assert.equal(await page.getAttribute('#notes', 'href'), '/party/notes/' + (lang === 'tr' ? '?lang=tr' : ''));
          assert.ok((await page.locator('#notes').boundingBox()).height >= 44);
        }
        const shift = await page.evaluate(() => window.roomShift ?? null);
        if (shift) { shifts.push(shift); assert.ok(shift.total < .08, `${room}: layout shift ${shift.total} at ${width}x${height} (${lang})`); }
      }
      if (shifts.length) console.log(`     Tabs ${width}x${height} ${lang}: shift ${shifts.reduce((sum, s) => sum + s.total, 0).toFixed(3)}, CLS ${shifts.reduce((sum, s) => sum + s.cls, 0).toFixed(3)}`);
      assert.ok(['none', 'normal'].includes(await page.$eval('#home', a => getComputedStyle(a, '::after').content)), 'the wordmark has no rule');
      const popper = await page.locator('#rooms [data-room="party"] svg').boundingBox();
      assert.ok(popper && popper.width >= 22 && popper.height >= 22);
    }

    for (const [lang, hash, wording] of [['en', '#privacy', 'Tell us more about the language on Discord'], ['tr', '#gizlilik', "Discord'da bu dil hakkında daha çok şey anlat"]]) {
      await page.goto(`${base}/today/?lang=${lang}#settings`);
      await page.waitForSelector('#settings[open]');
      assert.deepEqual(await page.$$eval('#settings a[href*="/about/#"]', as => as.map(a => a.hash)), [hash]);
      assert.equal(await page.getAttribute('#settings a[href^="/party/notes/"]', 'href'), '/party/notes/' + (lang === 'tr' ? '?lang=tr' : ''));
      await page.click('#settings .set-ask');
      assert.equal(await page.textContent('dialog.kit-lang-dialog .discord a'), wording);
      await page.click('dialog.kit-lang-dialog .close');
    }
    await page.evaluate(() => {
      localStorage.setItem('kit:lang', 'en');
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    assert.equal(await page.getAttribute('#rooms [data-room="party"]', 'href'), '/party/', 'a restored Daily page uses the language picked elsewhere');

    // Read the first rendered frame in each document, before a later update could correct the selection.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      window.firstTicks = 0;
      const first = () => {
        window.firstTicks++;
        const hub = window.hubState?.(), pocket = window.smallState?.();
        if (hub) window.firstRoom = [hub.who, hub.look, hub.featured];
        else if (pocket) window.firstRoom = [pocket.view, document.querySelector('#tiles .on')?.dataset.slug];
        else requestAnimationFrame(first);
      };
      requestAnimationFrame(first);
    });
    const tab = room => page.click(`#rooms [data-room="${room}"]`);
    // This wait timed out twice in CI on WebKit for a reason not found (lab-i73r), so a timeout says what the page was doing.
    const first = async () => {
      try { await until(page, () => window.firstRoom, 'the first room frame'); } catch (error) {
        const seen = () => page.evaluate(() => ({ path: location.pathname + location.search + location.hash, ready: document.readyState, visible: document.visibilityState,
          frames: window.firstTicks, hub: typeof window.hubState, pocket: typeof window.smallState, room: window.firstRoom ?? null }));
        const slow = new Promise(done => setTimeout(done, 5000, 'the page did not answer'));
        const a = await Promise.race([seen().catch(String), slow]); await new Promise(done => setTimeout(done, 1000));
        const b = await Promise.race([seen().catch(String), slow]);
        throw new Error(`${error.message}; then ${JSON.stringify(a)}; a second later ${JSON.stringify(b)}`);
      }
      return page.evaluate(() => window.firstRoom);
    };
    await page.goto(`${base}/?lang=en&who=all`); await first();
    await page.click('#who [data-who="online"]');
    const slug = await page.locator('.trailer .dot').last().getAttribute('data-slug');
    await page.click(`.trailer .dot[data-slug="${slug}"]`);
    await tab('small'); await first(); await tab('games');
    assert.deepEqual(await first(), ['online', 'trailer', slug]);
    await page.click('#view'); await tab('today'); await tab('games');
    assert.deepEqual((await first()).slice(0, 2), ['online', 'list']);
    await page.setViewportSize({ width: 390, height: 660 });
    await page.goto(`${base}/?lang=en&who=all`); await first();
    const y = await page.evaluate(() => { scrollTo(0, 470); return scrollY; });
    assert.ok(y > 300, 'Picnic List has room to scroll');
    await tab('games');
    assert.equal(await page.evaluate(() => scrollY), y, 'the current tab keeps its place');
    await tab('party'); await until(page, READY.party, 'Party is ready'); await tab('games'); await first();
    assert.equal(await page.evaluate(() => scrollY), y, 'the Picnic tab restores the List position');
    await page.goto(`${base}/?lang=en&who=all&g=kitchen`);
    assert.deepEqual(await first(), ['all', 'trailer', 'kitchen'], 'the explicit filter and game win');
    await page.goto(`${base}/small/?lang=en#together`);
    assert.equal((await first())[0], 'together', 'the explicit Pocket view wins');
    const pair = await page.locator('#tiles .tile').last().getAttribute('data-slug');
    await page.click(`#tiles [data-slug="${pair}"]`); await tab('today'); await tab('small');
    assert.deepEqual(await first(), ['together', pair], 'the same two-player card is centered on the first frame');
    await page.goto(`${base}/small/?lang=en&g=night-bells`);
    assert.deepEqual(await first(), ['all', 'night-bells'], 'a game link wins over the remembered two-player view');
  },
  // The root page remembers this browser, with no account (2026-12-09, lab-72tc; experiments/all/played.js). A first visit
  // is the page as before. A return shows the games played (most recent first, a pressed card first of all), the Today
  // link's count of dailies done, and one line for what is new since the last visit. Back from a game redraws it, in
  // Turkish too. Blocked storage and corrupt saves look like a first visit. Prints the first screen's measurements.
  async 'root return'(page, { base, until }) {
    const ready = () => page.waitForSelector('#main a.card');
    const hub = () => page.evaluate(() => window.hubState());
    const frames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const day = new Date().toISOString().slice(0, 10), H = 3600e3;
    // The first screen: where the row, the Trailer and its Play are, and whether the row is one row of 44 px links.
    const screen = () => page.evaluate(() => {
      const box = s => { const e = document.querySelector(s); const r = e?.getBoundingClientRect(); return r && r.height ? Math.round(r.bottom) : null; };
      const links = [...document.querySelectorAll('#cont a')].map(a => a.getBoundingClientRect());
      return { h: innerHeight, cont: box('#cont'), play: box('.trailer .slide .go'), pic: Math.round(document.querySelector('.trailer .shot').getBoundingClientRect().height), 
        oneRow: new Set(links.map(r => Math.round(r.top))).size <= 1, tall: links.every(r => r.height >= 44), wide: document.documentElement.scrollWidth > document.documentElement.clientWidth };
    });
    const report = [];
    await page.goto(`${base}/notes/button.js`); // Still previews: this run leaves the page often, and WebKit reports a moving preview cut off by that as a page error.
    // The moving previews have their own checks in the experiments run.
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('all:set:previews', 'still'); });

    // A first visit: #cont hidden and taking no room, and only hub:seen (no prev) and hub:streak (day one, not shown) written.
    for (const [width, height] of [[390, 844], [375, 667]]) {
      await page.setViewportSize({ width, height }); await page.goto(`${base}/?lang=en`); await ready(); await frames();
      const first = await page.evaluate(() => ({ none: getComputedStyle(document.querySelector('#cont')).display === 'none', keys: Object.keys(localStorage).filter(k => k !== 'kit:lang' && k !== 'all:set:previews').sort().join(), seen: Object.keys(JSON.parse(localStorage.getItem('hub:seen'))).join() }));
      assert.deepEqual(first, { none: true, keys: 'hub:seen,hub:streak', seen: 'at' }, `${width} by ${height}: a first visit is the page as before`);
      assert.deepEqual((await hub()).cont, [], 'no Continue row');
      report.push(`first ${width}x${height} ${JSON.stringify(await screen())}`);
    }

    // Saves as the games write them: a small game's run a second ago (kit/home.js; Lantern's daily gives it the start of today, so an older run could sort after it just past midnight UTC), Sky Kitchen with a guest served, and
    // today's river and Harvest's field done (the dailies). Then a press of Haul's Play on the Trailer, and Back.
    await page.evaluate(([day, H]) => {
      localStorage.setItem('hub:results', JSON.stringify({ ring: { runs: 1, wins: 0, last: 'lost', at: Date.now() - 1000, wonAt: 0 } }));
      localStorage.setItem('kitchen-save', JSON.stringify({ v: 1, coins: 4, tier: 0, day: 1, served: 1, best: 0, tutorial: false, sound: true }));
      localStorage.setItem('lantern-daily', JSON.stringify({ d: day, s: 812 }));
      localStorage.setItem('harvest-save', JSON.stringify({ v: 1, daily: { [day]: 75 } }));
    }, [day, H]);
    await page.setViewportSize({ width: 390, height: 844 }); await page.goto(`${base}/?lang=en`); await ready();
    assert.deepEqual((await hub()).cont, ['ring', 'lantern', 'kitchen'], 'the timed run first, then saves without a time in catalog order');
    // The visit streak: nothing on day one, then the days in a row inside the same row height.
    assert.equal(await page.isHidden('#contDay'), true, 'day one says nothing');
    { const rowBottom = (await screen()).cont;
      await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 1); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; localStorage.setItem('hub:streak', JSON.stringify({ last: day, run: 2 })); });
      await page.reload(); await ready();
      assert.equal(await page.textContent('#contDay'), '3 days in a row');
      assert.equal((await screen()).cont, rowBottom, 'the days in a row add no height');
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('hub:streak')).run), 3); }
    await page.route('**/haul/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Haul</title><p>Haul</p>' }));
    await page.evaluate(() => { window.backFromCache = false; addEventListener('pageshow', e => { if (e.persisted) window.backFromCache = true; }); });
    await page.click('.trailer .dot[data-slug="haul"]'); await page.click('#main a.card[data-slug="haul"]');
    await page.waitForURL(/\/haul\//);
    const opened = await page.evaluate(() => JSON.parse(localStorage.getItem('hub:opened')));
    assert.deepEqual(Object.keys(opened), ['haul'], 'the press is kept in hub:opened'); assert.ok(Math.abs(opened.haul - Date.now()) < 60e3, 'as a time in ms');
    await page.goBack(); await ready(); await frames();
    const cache = await page.evaluate(() => window.backFromCache === true);
    report.push(`back: ${cache ? 'from the back-forward cache (pageshow persisted)' : 'a fresh load (this browser kept no back-forward cache)'}`);
    assert.deepEqual((await hub()).cont, ['haul', 'ring', 'lantern', 'kitchen'], 'Back from the game: the pressed game first');
    assert.deepEqual(await page.$$eval('#cont a', as => as.map(a => [a.getAttribute('href'), a.textContent])), [['/haul/', 'Haul'], ['/small/ring/', 'Firefly Ring'], ['/lantern/', 'Lantern'], ['/kitchen/', 'Sky Kitchen']], 'each a link to its game, by its name');
    const contPics = await page.$$eval('#cont a', as => as.map(a => [a.dataset.slug, getComputedStyle(a.querySelector('.cont-pic')).backgroundImage]));
    assert.ok(contPics.every(([slug, img]) => img.includes(iconUrl(slug))), 'Continue uses the same game icons');
    await until(page, () => document.querySelector('#rooms [data-room="today"] .rmark').textContent === '6', 'the Daily tab counts the dailies left');
    for (const [width, height] of [[390, 844], [375, 667], [390, 664], [1440, 900]]) {
      await page.setViewportSize({ width, height }); await frames(); await page.waitForTimeout(100);
      const s = await screen(); report.push(`return ${width}x${height} ${JSON.stringify(s)}`);
      assert.deepEqual([s.oneRow, s.tall, s.wide, s.play <= s.h], [true, true, false, true], `${width} by ${height}: one row of 44 px links, no sideways scroll, Play on the first screen`);
    }
    await page.setViewportSize({ width: 390, height: 844 }); await frames();

    // Back through the back-forward cache, as iOS Safari does it (the check's browsers may not keep the page): a run that
    // ended meanwhile is read again on pageshow with persisted, and so is a tab brought back into view.
    await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('hub:results')); r.pair = { runs: 1, wins: 1, last: 'won', at: Date.now(), wonAt: Date.now() }; localStorage.setItem('hub:results', JSON.stringify(r)); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
    assert.deepEqual((await hub()).cont, ['pair', 'haul', 'ring', 'lantern'], 'pageshow (persisted) redraws the row');
    await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('hub:results')); r.ring.at = Date.now() + 1000; localStorage.setItem('hub:results', JSON.stringify(r)); document.dispatchEvent(new Event('visibilitychange')); });
    assert.deepEqual((await hub()).cont, ['ring', 'pair', 'haul', 'lantern'], 'and so does the tab coming back into view');

    // What is new: a last visit before the third newest entry (today/news.js, newest first) puts a dot on the Party tab, which says
    // so to a screen reader; Party leads with the newest. Read from the list, so a new entry does not break this.
    const before = Math.min(Date.parse(NEWS[2].at) - 1000, Date.now() - 7 * 36e5); // under six hours it is the same visit
    await page.evaluate(at => localStorage.setItem('hub:seen', JSON.stringify({ at })), before);
    await page.reload(); await ready();
    assert.deepEqual((await hub()).visit.prev, before, 'the old visit becomes prev');
    const dot = () => page.isVisible('#rooms [data-room="party"] .rmark');
    await until(page, () => !document.querySelector('#rooms [data-room="party"] .rmark').hidden, 'the dot on Party');
    assert.ok((await page.textContent('#rooms [data-room="party"] .rsr')).length > 3, 'in words for a screen reader');
    await page.reload(); await ready(); await page.waitForTimeout(700); assert.equal(await dot(), true, 'a reload within six hours keeps it');
    assert.equal(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('hub:seen'))).sort().join()), 'at,prev', 'hub:seen holds two times and nothing else');

    // Turkish: the games' own Turkish names, links that keep the language, the Today link and the line in Turkish.
    await pickLang(page); await until(page, () => window.hubState().lang === 'tr', 'Turkish');
    assert.deepEqual(await page.$$eval('#cont a', as => as.map(a => [a.getAttribute('href'), a.textContent])), [['/small/ring/?lang=tr', SMALL.find(g => g.slug === 'ring').name.tr], ['/pair/?lang=tr', POCKET.find(g => g.slug === 'pair').name.tr], ['/haul/?lang=tr', 'Haul'], ['/lantern/?lang=tr', 'Fener']], 'Turkish names and links');
    assert.equal(await page.textContent('#cont .cont-h'), 'Devam et');
    assert.equal(await page.textContent('#contDay'), '3 gün üst üste');
    await pickLang(page); await until(page, () => window.hubState().lang === 'en', 'English');

    // Corrupt saves read as a first visit, and nothing throws (a page error fails the check).
    await page.evaluate(() => { for (const k of ['hub:results', 'hub:opened', 'hub:seen', 'kitchen-save', 'lantern-daily', 'harvest-save']) localStorage.setItem(k, '{bad'); });
    await page.reload(); await ready();
    assert.deepEqual(await page.isVisible('#cont'), false, 'corrupt saves: the page of a first visit');
    assert.equal(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('hub:seen'))).join()), 'at', 'and hub:seen starts again');

    // Storage blocked (a private window that refuses it): the page of a first visit, cards drawn, no error, and a press works.
    const blocked = await page.context().newPage(), errors = [];
    blocked.on('pageerror', e => errors.push(String(e)));
    await blocked.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } }));
    await blocked.route('**/haul/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><p>Haul</p>' }));
    await blocked.goto(`${base}/?lang=en`); await blocked.waitForSelector('#main a.card');
    assert.deepEqual(await blocked.evaluate(() => [getComputedStyle(document.querySelector('#cont')).display, window.hubState().cont.length, document.querySelectorAll('#main a.card').length > 0]), ['none', 0, true], 'blocked storage: the page of a first visit');
    await blocked.click('.trailer .dot[data-slug="haul"]'); await blocked.click('#main a.card[data-slug="haul"]'); await blocked.waitForURL(/\/haul\//);
    assert.deepEqual(errors, [], 'blocked storage: no page error'); await blocked.close();
    console.log(`     ${report.join('\n     ')}`);
  },
  // A page that starts with files of two releases reloads itself once (kit/fresh.js, scripts/fresh.mjs), and only then.
  async fresh(page, { base }) {
    const { addFresh } = await import('../../../scripts/fresh.mjs');
    const OLD = 'aaaaaaaa', NEW = 'bbbbbbbb', long = '2026-01-01T00:00:00Z', now = () => new Date().toISOString();
    const run = async (name, { commit = OLD, live, committed = long, text, main = "import { gain } from './text.js'; document.body.dataset.gain = gain();", loads, ends, blocked = false }) => {
      const tab = await page.context().newPage(); let n = 0;
      if (blocked) await tab.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('no', 'SecurityError'); } }));
      await tab.route('**/kit/build.json', route => (live ? route.fulfill({ json: { commit: live, committed } }) : route.abort()));
      await tab.route('**/mixed/**', route => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith('main.js')) return route.fulfill({ contentType: 'text/javascript', body: main });
        if (path.endsWith('text.js')) { const body = text(n); return body === null ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ contentType: 'text/javascript', body }); }
        n++; return route.fulfill({ contentType: 'text/html', body: addFresh('<!doctype html><meta charset="utf-8"><body><script type="module" src="main.js"></script>', n > 1 ? (live ?? commit) : commit) });
      });
      await tab.goto(`${base}/mixed/?a=1#b`).catch(() => {}); await tab.waitForTimeout(1200);
      assert.deepEqual([n, await tab.evaluate(() => document.body.dataset.gain ?? ''), new URL(tab.url()).search + new URL(tab.url()).hash], [loads, ends, '?a=1#b'], `fresh: ${name}`);
      await tab.close();
    };
    const good = "export const gain = () => 'yes';", old = 'export const other = 1;';
    await run('a missing name in an old file, new release live', { live: NEW, text: n => (n > 1 ? good : old), loads: 2, ends: 'yes' });
    await run('a file that is not there', { live: NEW, text: n => (n > 1 ? good : null), loads: 2, ends: 'yes' });
    await run('a page error, the page is new and one file is old', { commit: NEW, live: NEW, committed: now(), text: n => (n > 1 ? good : 'export const gain = () => { throw new TypeError("no"); };'), loads: 2, ends: 'yes' });
    await run('a fault that stays: one reload, no more', { live: NEW, text: () => old, loads: 2, ends: '' });
    await run('a fault with no deploy near: no reload', { live: OLD, text: () => old, loads: 1, ends: '' });
    await run('offline: no reload', { text: () => old, loads: 1, ends: '' });
    await run('no session storage: no reload', { live: NEW, text: () => old, loads: 1, ends: '', blocked: true });
    await run('no fault: no reload', { live: NEW, text: () => good, loads: 1, ends: 'yes' });
  },
  // Cinderhill's determinism check: the browser runs a short fixed game and must reach the hash Node computes
  // (experiments/cinderhill/quick.js). Then the long run a phone player sends as one line (S2's 12,000 ticks).
  async 'cinderhill check'(page, { base, until }) {
    await page.goto(`${base}/cinderhill/check.html`);
    await page.click('#run');
    await until(page, () => window.cinderhill?.state().result, 'the determinism check finishes', 60000);
    const r = await page.evaluate(() => window.cinderhill.state().result);
    assert.ok(r.same, `this browser's total hash ${r.total} at tick ${r.tick} is not Node's`);
    await page.click('#long');
    await until(page, () => window.cinderhill.state().long, 'the long check finishes', 180000);
    const l = await page.evaluate(() => window.cinderhill.state().long);
    assert.ok(l.same, `the long run's total ${l.total} at tick ${l.tick} is not Node's`);
    assert.match(await page.textContent('#report'), /long SAME/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'no sideways scroll');
  },
  // The trail painter's touch rules (02-spec 6.4): a stroke is a local preview and becomes one order when the finger
  // lifts; a second finger, a pointercancel, a layer switch or a pause ends it with no order. Every gesture below that
  // should give no order is followed by a check that the command log did not grow. Then a WebGL context loss and restore.
  'cinderhill orders': cinderhillOrders,
  // The painter's HUD on a narrow phone in Turkish with 5,000 ants and the frame sampler on (?fps=1): no two of the
  // stats line, the crew line, the sampler, the top buttons and the tool strip overlap (owner feedback, 2026-11-26:
  // the sampler covered the other panes on an Android phone).
  // ?look= (looks.js): each look is its own shader build. Each compiles and draws, survives a lost context, and
  // an unknown name falls back to ink. The pause card's look buttons switch in place: the game goes on, the URL keeps the look.
  async 'cinderhill looks'(page, { base, until }) {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(`${base}/notes/button.js`);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('cinderhill:hint', '1'); });
    for (const [q, want] of [['ember', 'ember'], ['field', 'field'], ['nope', 'ink']]) {
      await page.goto(`${base}/cinderhill/painter.html?ants=500&look=${q}&labRunSource=agent`);
      await until(page, () => window.painter, 'painter script');
      await page.click('#play');
      await until(page, () => window.painter.state().screen === 'play' && window.painter.state().drawn > 5, `${q}: frames drawn`);
      const st = await page.evaluate(() => window.painter.state());
      assert.equal(st.look, want); assert.equal(st.glFailed, '', `${q}: shaders compile`); assert.ok(st.gl, `${q}: WebGL2 draws`);
      await page.evaluate(() => window.painter.loseContext());
      await until(page, () => window.painter.state().glLosses === 1, `${q}: context lost`);
      await page.evaluate(() => window.painter.restoreContext());
      await until(page, () => window.painter.state().gl && window.painter.state().glRestored === 1, `${q}: context restored`);
      assert.equal(await page.evaluate(() => window.painter.state().glFailed), '', `${q}: shaders compile again`);
    }
    await page.goto(`${base}/cinderhill/painter.html?colony=1&look=ember&labRunSource=agent`);
    await until(page, () => window.painter, 'painter script');
    assert.equal(await page.getAttribute('[data-look="ember"]', 'aria-pressed'), 'true');
    await page.click('#play'); // no days in a colony game (sim 8): no dawn card
    await until(page, () => window.painter.state().screen === 'play', 'play');
    await until(page, () => window.painter.state().t > 40, 'time runs');
    await page.click('#pause');
    await until(page, () => window.painter.state().paused, 'paused');
    const before = await page.evaluate(() => ({ t: window.painter.state().t, hash: window.painter.hashes().total, drawn: window.painter.state().drawn }));
    await page.click('[data-look="field"]');
    await until(page, () => window.painter.state().look === 'field', 'the field look in place');
    const after = await page.evaluate(() => ({ t: window.painter.state().t, hash: window.painter.hashes().total, failed: window.painter.state().glFailed, gl: window.painter.state().gl, pressed: document.querySelector('[data-look="field"]').getAttribute('aria-pressed') }));
    assert.equal(after.t, before.t, 'the game is not restarted'); assert.equal(after.hash, before.hash, 'the sim is untouched');
    assert.equal(after.failed, ''); assert.ok(after.gl); assert.equal(after.pressed, 'true');
    const u = new URL(page.url());
    assert.equal(u.searchParams.get('look'), 'field', 'the URL keeps the look'); assert.equal(u.searchParams.get('colony'), '1', 'and the colony game');
    await page.evaluate(d => { window.__drawn0 = d; }, before.drawn);
    await page.click('#resume');
    await until(page, () => window.painter.state().drawn > window.__drawn0 + 5, 'frames drawn in the new look');
  },
  // Crews (CMD.CREW): with a trail drawn, the crew panel shows; a press on + asks one more ant, a hold asks eight,
  // and the sim takes the size (the trail's number reads on/wanted). A tap on another trail's number picks it.
  async 'cinderhill crews'(page, { base, until }) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/notes/button.js`);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('cinderhill:hint', '1'); });
    await page.goto(`${base}/cinderhill/painter.html?ants=500&lang=en&labRunSource=agent`);
    await until(page, () => window.painter, 'painter script');
    await page.click('#play');
    await until(page, () => window.painter.state().screen === 'play', 'play');
    assert.equal(await page.isVisible('#crewCtl'), false, 'no panel before a trail');
    await page.evaluate(() => {
      const el = document.querySelector('#c'), x = innerWidth / 2, y = innerHeight / 2;
      for (const [type, dx, dy] of [['pointerdown', 0, 0], ['pointermove', 30, -30], ['pointermove', 60, -60], ['pointermove', 90, -90], ['pointerup', 90, -90]]) el.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x + dx, clientY: y + dy, pressure: type === 'pointerup' ? 0 : 0.5, bubbles: true, cancelable: true }));
    });
    await until(page, () => window.painter.stats().trails.length === 1 && window.painter.stats().trails[0].on > 0, 'ants on the trail', 20000);
    await until(page, () => getComputedStyle(document.querySelector('#crewCtl')).display !== 'none', 'the crew panel');
    const on = await page.evaluate(() => window.painter.stats().trails[0].on);
    await page.click('#crewPlus');
    await until(page, () => window.painter.log().some(o => o.type === 'crew' && o.delta === 1), 'a plus order');
    await until(page, () => window.painter.stats().trails[0].want !== null, 'the sim takes the crew size');
    const want1 = await page.evaluate(() => window.painter.stats().trails[0].want);
    assert.ok(want1 >= on + 1 - 2 && want1 <= on + 1 + 2, `wanted ${want1} from ${on} on it`);
    const box = await page.locator('#crewMinus').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    // Held until the first eight goes out: a busy runner can fire the 400 ms timer late.
    await until(page, () => window.painter.log().some(o => o.type === 'crew' && o.delta === -8), 'a held minus asks eight fewer');
    await page.mouse.up();
    await until(page, () => /of/.test(document.querySelector('#crewWho').textContent), 'the panel shows on and wanted');
  },
  async 'cinderhill crew levels'(page, { base, until }) {
    // A colony game (sim 9): a new trail starts Steady (a quarter of the outside workforce), and Surge asks for half.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/notes/button.js`);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('cinderhill:hint', '1'); });
    await page.goto(`${base}/cinderhill/painter.html?colony=1&lang=en&labRunSource=agent`);
    await until(page, () => window.painter, 'painter script');
    await page.click('#play');
    await until(page, () => window.painter.state().screen === 'play', 'play');
    await page.evaluate(() => {
      const el = document.querySelector('#c'), x = innerWidth / 2, y = innerHeight / 2;
      for (const [type, dx, dy] of [['pointerdown', 0, 0], ['pointermove', 30, -30], ['pointermove', 60, -60], ['pointerup', 60, -60]]) el.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x + dx, clientY: y + dy, pressure: type === 'pointerup' ? 0 : 0.5, bubbles: true, cancelable: true }));
    });
    await until(page, () => window.painter.stats().trails.length === 1 && window.painter.stats().trails[0].level === 2, 'a Steady crew on the new trail', 20000);
    await until(page, () => getComputedStyle(document.querySelector('#crewLevels')).display !== 'none', 'the level buttons');
    await until(page, () => document.querySelector('#crewLevels [data-level="2"]').getAttribute('aria-pressed') === 'true', 'Steady pressed');
    const steady = await page.evaluate(() => window.painter.stats().trails[0].want);
    await page.click('#crewLevels [data-level="3"]');
    await until(page, () => window.painter.log().some(o => o.type === 'crew' && o.level === 3), 'a Surge order');
    await until(page, () => window.painter.stats().trails[0].level === 3, 'the sim takes the level');
    const surge = await page.evaluate(() => window.painter.stats().trails[0].want);
    assert.ok(surge > steady, `Surge ${surge} over Steady ${steady}`);
    await until(page, () => document.querySelector('#crewLevels [data-level="3"]').getAttribute('aria-pressed') === 'true', 'Surge pressed');
  },
  // The game by keys only (cinderhill/keys-check.mjs), in its own desktop window. Chromium only: WebKit's Tab key skips
  // buttons unless a system setting is on.
  async 'cinderhill keys'(page, { base }) {
    const engine = page.context().browser().browserType();
    if (engine.name() !== 'chromium') return console.log('skip cinderhill keys: Tab play is checked in Chromium only');
    await keyPlay(engine, `${base}/cinderhill/?labRunSource=agent&seed=7`, page => playByKeys(page), { init: watch });
  },
  // An old tab must not write its own copy of a save over a newer one (lab-fcn). For each game: a tab loads, a second page
  // stores newer progress, then the old tab changes the sound and closes. Storage events are stopped in the old tab, as in a
  // tab the phone froze, so only the game's own re-read can save the progress.
  async 'stale tabs'(page, { base, until }) {
    const day = '2026-12-01', K = 'ant-promotion:v1';
    const cases = [
      ['kitchen/', 'kitchen-save', { v: 1, coins: 777, tier: 1, day: 5, served: 40, best: 9, tutorial: true, sound: true, dayAtTier: 1 }],
      ['small/thankful/', 'thankful:v1', { v: 1, days: { [day]: [{ k: 'spark', t: 'newer' }] }, look: 'garden', sound: true }],
      ['ducklings/', 'ducklings-save', { v: 1, sound: true, opened: 3, stars: { 1: 3, 2: 2 }, taught: true }],
      ['duel/', 'duel-save', { v: 1, sound: true, matches: 9, friend: { side: 1, run: 2, best: 4 }, solo: { easy: { won: 3, run: 1, best: 2 }, medium: { won: 1, run: 0, best: 1 }, hard: { won: 0, run: 0, best: 0 } } }],
      ['small/night-bells/', 'night-bells:save', { v: 1, stars: [3, 2, 0], best: 60, sound: true, tries: 4, look: 'amber' }],
      ['ant-promotion/', K, { stack: [0, 1], xp: 2, sound: true, look: 1, seen: [0, 1], wild: true, nem: null, trophies: [], gens: 0, old: [], revision: 7 }],
    ];
    await page.addInitScript(() => addEventListener('storage', e => e.stopImmediatePropagation(), true));
    const newer = await page.context().newPage(); await newer.goto(`${base}/notes/button.js`);
    for (const [path, key, saved] of cases) {
      await page.goto(`${base}/${path}?lang=en&labRunSource=agent`);
      const sound = () => document.getElementById('sound1') ?? document.getElementById('sound');
      await until(page, sound, `${path}: the sound button`); await until(page, () => (document.getElementById('sound1') ?? document.getElementById('sound')).textContent.trim(), `${path}: its label`);
      if (key === K) { // a climb under way: its close is what wrote the old ant back
        await page.evaluate(() => document.getElementById('continue').click());
        await until(page, () => window.__ant.mode === 'play', 'the old tab is climbing');
      }
      if (key === 'thankful:v1' || key === K) { // forms and kinds are the game's own: change what it wrote, not a guess at it
        await newer.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [key, saved]);
      } else await newer.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), ...v })), [key, saved]);
      // WebKit hands a write to the other tabs a moment later (Thankful Garden failed about one run in four, 2026-12-25). Click once the old tab can read it.
      const wrote = await newer.evaluate(k => localStorage.getItem(k), key);
      await page.waitForFunction(([k, v]) => localStorage.getItem(k) === v, [key, wrote], { timeout: 8000 }).catch(() => { throw new Error(`${path}: the old tab never sees the newer save`); });
      await page.evaluate(() => { (document.getElementById('sound1') ?? document.getElementById('sound')).click(); });
      await page.waitForLoadState('networkidle'); // WebKit reports a model load cut short as a page error
      await page.goto(`${base}/notes/button.js`); // the old tab closes: pagehide runs
      const after = await newer.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
      assert.equal(after.sound, false, `${path}: the sound choice is kept`);
      const { sound: _, ...progress } = saved;
      for (const field of Object.keys(progress)) {
        const got = field === 'stars' && Array.isArray(after.stars) ? after.stars.slice(0, progress.stars.length) : after[field];
        assert.deepEqual(got, progress[field], `${path}: ${field} as the newer tab stored it`);
      }
    }
    await newer.close();
  },
  async 'cinderhill speed'(page, { base, until }) {
    // 4x view speed runs about four times the ticks a second, and the game it makes is the one a 1x replay of the
    // same orders makes (Host in Node, here): the speed is the page's, not the sim's.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/notes/button.js`);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('cinderhill:hint', '1'); });
    await page.goto(`${base}/cinderhill/painter.html?colony=1&lang=en&labRunSource=agent`);
    await until(page, () => window.painter, 'painter script');
    await page.click('#play'); // no days in a colony game (sim 8): no dawn card
    await until(page, () => window.painter.state().screen === 'play', 'play');
    await page.evaluate(() => {
      const el = document.querySelector('#c'), x = innerWidth / 2, y = innerHeight / 2;
      for (const [type, dx, dy] of [['pointerdown', 0, 0], ['pointermove', 30, -30], ['pointermove', 60, -60], ['pointerup', 60, -60]]) el.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x + dx, clientY: y + dy, pressure: type === 'pointerup' ? 0 : 0.5, bubbles: true, cancelable: true }));
    });
    await until(page, () => window.painter.log().length === 1, 'a trail order');
    const t1 = await page.evaluate(() => window.painter.state().t);
    await page.waitForTimeout(1000);
    const r1 = (await page.evaluate(() => window.painter.state().t)) - t1;
    await page.click('#speed'); await page.click('#speed');
    assert.equal(await page.evaluate(() => window.painter.state().speed), 4);
    assert.equal(await page.textContent('#speed'), '4×');
    const t4 = await page.evaluate(() => window.painter.state().t);
    await page.waitForTimeout(1000);
    const r4 = (await page.evaluate(() => window.painter.state().t)) - t4;
    assert.ok(r4 >= 2.5 * Math.max(r1, 10), `4x ran ${r4} ticks in a second, 1x ${r1}`);
    await page.click('#pause');
    await until(page, () => window.painter.state().screen === 'paused', 'paused');
    const { t, total, log } = await page.evaluate(() => ({ t: window.painter.state().t, total: window.painter.hashes().total, log: window.painter.log() }));
    const { Host } = await import('../../cinderhill/host.js');
    const h = new Host(0, 2026, { colony: true });
    for (const o of log) { while (h.tick < o.tick) h.step(); const { id, tick, type, state, ...rest } = o; h.order({ ...rest, type: { trail: 1, dig: 2, alarm: 3, recall: 4, crew: 5 }[type] }); }
    while (h.tick < t) h.step();
    assert.equal(h.sim.hashes().total, total, `a 1x replay to tick ${t} makes the same game`);
  },
  async 'cinderhill hud'(page, { base, until }) {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(`${base}/notes/button.js`);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('cinderhill:hint', '1'); });
    await page.goto(`${base}/cinderhill/painter.html?fps=1&ants=5000&lang=tr`);
    await until(page, () => window.painter, 'painter script');
    await page.click('#play');
    await until(page, () => window.painter.state().screen === 'play', 'play');
    // A trail from the middle of the screen, so the crew line has something to say.
    await page.evaluate(() => {
      const el = document.querySelector('#c'), x = innerWidth / 2, y = innerHeight / 2;
      for (const [type, dx, dy] of [['pointerdown', 0, 0], ['pointermove', 20, -20], ['pointermove', 40, -40], ['pointermove', 60, -60], ['pointerup', 60, -60]]) el.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x + dx, clientY: y + dy, pressure: type === 'pointerup' ? 0 : 0.5, bubbles: true, cancelable: true }));
    });
    await until(page, () => document.querySelector('#fps').textContent.includes('fps') && document.querySelector('#crew').textContent.length > 0, 'the sampler and the crew line show', 20000);
    const boxes = await page.evaluate(() => ['#stats', '#crew', '#fps', '#top', '#tools'].map(sel => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return { sel, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, w: r.width };
    }));
    for (const b of boxes) assert.ok(b.w > 0, `${b.sel} shows`);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j], over = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5;
      assert.ok(!over, `${a.sel} overlaps ${b.sel}: ${JSON.stringify([a, b])}`);
    }
  },
  // ?colony=1: a colony game. The HUD shows sugar, protein and brood in Turkish; the count buttons are hidden and
  // the saved ant count is left alone; the nest view draws the queen and brood (the overlay is not blank there).
  async 'cinderhill colony'(page, { base, until }) {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(`${base}/notes/button.js`);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('cinderhill:hint', '1'); localStorage.setItem('cinderhill:save', JSON.stringify({ v: 1, sound: true, ants: 500, tapTrail: false })); });
    await page.goto(`${base}/cinderhill/painter.html?colony=1&lang=tr`);
    await until(page, () => window.painter, 'painter script');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.counts')].every(el => el.hidden)), 'no ant count buttons');
    await page.click('#play'); // no days in a colony game (sim 8): no dawn card
    await until(page, () => window.painter.state().screen === 'play', 'play');
    await until(page, () => /şeker/.test(document.querySelector('#stats').textContent), 'the colony line', 10000);
    const st = await page.evaluate(() => window.painter.stats());
    assert.ok(st.ants >= 30, `${st.ants} ants (30, and births from 8 s)`);
    assert.equal(st.colony.queen, 1);
    assert.ok(st.colony.larvae > 0, `${st.colony.larvae} larvae`);
    assert.match(await page.textContent('#stats'), /\d+ karınca · \d+ şeker · \d+ protein · yavrular: \d+ yumurta, \d+ larva, \d+ pupa/);
    await page.evaluate(() => window.painter.setLayer(1));
    await until(page, () => window.painter.state().layer === 1, 'nest view');
    // Each brood item is drawn inside its own cell: some overlay pixel in that cell's square is painted.
    const missing = await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => {
      const c = document.querySelector('#c'), g = c.getContext('2d'), k = c.width / innerWidth, out = [];
      for (const [x, y] of window.painter.brood()) {
        const a = window.painter.toScreen(x, y), b = window.painter.toScreen(x + 1, y + 1);
        const w = Math.max(1, Math.round((b.x - a.x) * k)), h = Math.max(1, Math.round((b.y - a.y) * k));
        const d = g.getImageData(Math.round(a.x * k), Math.round(a.y * k), w, h).data;
        let any = false; for (let i = 3; i < d.length; i += 4) if (d[i]) { any = true; break; }
        if (!any) out.push([x, y]);
      }
      done(out);
    }))));
    assert.ok((await page.evaluate(() => window.painter.brood().length)) >= 4, 'the brood is there');
    assert.deepEqual(missing, [], 'every brood item is drawn in its cell');
    assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('cinderhill:save'))).ants, 500, 'the saved count is untouched');
  },
  // Days (02-spec 6.9) with a 200-tick day: the dawn card shows the goal; at dusk time stops on the dusk card; a restart
  // goes back to the dawn save (tick 0, the same hash); going on starts day 2 with the eased goal after a missed day.
  async 'cinderhill days'(page, { base, until }) {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(`${base}/notes/button.js`);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('cinderhill:hint', '1'); });
    await page.goto(`${base}/cinderhill/painter.html?colony=1&day=200&labRunSource=agent`);
    await until(page, () => window.painter, 'painter script');
    const dawnHash = await page.evaluate(() => window.painter.hashes().total);
    await page.click('#play');
    await until(page, () => window.painter.state().dayCard === 'dawn', 'the dawn card');
    assert.match(await page.textContent('#dayGoal'), /60 loads of food along your trails/);
    assert.equal(await page.evaluate(() => window.painter.state().t), 0, 'no time passes on the dawn card');
    await page.click('#dayGo');
    await until(page, () => window.painter.state().screen === 'play', 'play');
    await until(page, () => /Day 1 · 0 of 60 loads on your trails · dusk in/.test(document.querySelector('#goal').textContent), 'the goal line');
    await until(page, () => window.painter.state().dayCard === 'dusk', 'the dusk card', 30000);
    assert.match(await page.textContent('#dayResult'), /Goal missed/);
    assert.match(await page.textContent('#dayNote'), /Tomorrow: Dig 30 cells of soil/);
    const t0 = await page.evaluate(() => window.painter.state().t);
    assert.equal(t0, 200);
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => window.painter.state().t), t0, 'time stops at dusk');
    assert.deepEqual(await page.evaluate(() => window.painter.dawns()), [1], 'the next dawn is saved when the player goes on');
    await page.click('#dayRestart');
    await until(page, () => window.painter.state().dayCard === 'dawn', 'the dawn card after a restart');
    assert.equal(await page.evaluate(() => window.painter.state().t), 0, 'back at dawn');
    assert.equal(await page.evaluate(() => window.painter.hashes().total), dawnHash, 'the dawn save, hash for hash');
    await page.click('#dayGo');
    await until(page, () => window.painter.state().dayCard === 'dusk', 'dusk again', 30000);
    await page.click('#dayGo');
    await until(page, () => window.painter.state().dayCard === 'dawn', 'the dawn of day 2');
    assert.match(await page.textContent('#dayHead'), /Dawn, day 2/);
    assert.match(await page.textContent('#dayNote'), /a quarter smaller/);
    await page.click('#dayGo');
    await until(page, () => window.painter.state().screen === 'play' && window.painter.day().day === 2, 'day 2 in play');
    assert.deepEqual(await page.evaluate(() => window.painter.dawns()), [2], 'yesterday\'s dawn is let go');
    // Day 2's spider (sim/spider.js): a warning at a quarter of the day, the hunt (the safe form: the top edge, no meals), then it leaves.
    await until(page, () => window.painter.state().spider === 1, 'the spider\'s warning', 30000);
    assert.match(await page.textContent('#toast'), /spider is prowling the edge/);
    await until(page, () => /Spider: coming/.test(document.querySelector('#crew').textContent), 'the coming line');
    await until(page, () => window.painter.state().spider === 2, 'the spider hunting', 30000);
    await until(page, () => /Spider: hunting/.test(document.querySelector('#crew').textContent), 'the hunting line');
    await until(page, () => window.painter.state().spider === 0 && window.painter.state().spiderVisits >= 1, 'the spider gone', 30000);
    assert.equal(await page.evaluate(() => window.painter.state().spiderVisits), 2, 'day 1 had its edge walk (sim 7), day 2 its hunt');
    const rooms = await page.evaluate(() => window.painter.rooms());
    assert.ok(rooms.length >= 1 && rooms[0].queen, 'the nest view finds the queen\'s chamber');
    const labState = await page.evaluate(() => window.painter.lab());
    assert.equal(labState.open, true, 'the lab replay record is open'); assert.equal(labState.part, 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'no sideways scroll');
  },
  // /today/ (experiments/today/) and the root page's Today row, with the pulse from kit/check/pulse.json (phone.mjs routes
  // it): each daily read from its game's save and linked to its own daily, Today's river featured, people listed and the
  // bots one marked par line, a hostile name shown as text, no streak and nothing written, no newsletter form but a Discord button (the
  // server invite), and with the pulse down the dailies stay and the tables say why. The root page's row names no
  // player. Then Lantern's ?daily=1 starts Today's river and keeps the parameter, so a copied address opens it too.
  // The Party room (2026-12-16; experiments/party/): everything current on one screen, each part in a sheet with its own address.
  async party(page, { base, until }) {
    const day = new Date().toISOString().slice(0, 10);
    let jarRequests = 0;
    const countJar = req => { if (new URL(req.url()).pathname === '/kit/fireflies.js') jarRequests++; };
    page.on('request', countJar);
    await page.goto(`${base}/notes/button.js`);
    await page.evaluate(day => { localStorage.clear(); localStorage.setItem('lantern-daily', JSON.stringify({ d: day, s: 812 })); localStorage.setItem('lantern-best-endless', '4321');
      localStorage.setItem('harvest-save', JSON.stringify({ v: 1, stars: [3], daily: { [day]: 75 } })); }, day);
    let sendRiver;
    const delayed = new Promise(resolve => { sendRiver = resolve; });
    await page.route('**/lab-api/river', async route => { await delayed; await route.fallback(); });
    await page.goto(`${base}/party/?lang=en`, { waitUntil: 'domcontentloaded' });
    await until(page, () => window.partyState && window.todayRiver, 'Party renders before the weekly answer');
    assert.equal(await page.locator('#partyLine').count(), 0, 'the room drops the live-events wording');
    assert.equal(await page.getAttribute('#privacy', 'href'), '/about/#privacy');
    const riverBoxes = () => page.evaluate(() => ['#river', '.tiles', '.just'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.y, r.height]; }));
    const pending = await riverBoxes();
    assert.equal(await page.isVisible('#river .river-go'), true);
    assert.equal(await page.locator('#river .river-line').count(), 0, 'no weekly numbers while the answer is pending');
    sendRiver();
    await until(page, () => window.partyState?.().pulse === 'on' && window.todayRiver?.(), 'the pulse and the river arrive');
    assert.deepEqual(await riverBoxes(), pending, 'the river and the tiles keep their positions when numbers arrive');
    await page.unroute('**/lab-api/river');
    const open = () => page.evaluate(() => window.partyState().open);
    const sheet = async (id, how = 'click') => { if (how === 'click') await page.click(`#t-${id}`); await until(page, id => window.partyState().open === id, `the ${id} sheet opens`, 4000, id); };
    const shut = async () => { await page.click('dialog.sheet[open] .sheet-x'); await until(page, () => !window.partyState().open && !location.hash, 'the sheet closes and its address goes'); };
    assert.deepEqual((await page.evaluate(() => window.partyState())).boards, ['lantern-daily', 'sling-daily', 'lantern'], 'the dailies first');
    // The newest news, each row whole, with a picture; the tables' tile says a score and no name.
    assert.equal(await page.textContent('#justIn li:first-child b'), NEWS[0].title.en); assert.equal(await page.getAttribute('#justIn li:first-child a', 'href'), NEWS[0].href);
    const lead = NEWS[0], newsIcon = iconUrl(lead.pic) ?? iconUrl(lead.href.split('/').filter(Boolean).at(-1)) ?? iconUrl('lantern');
    assert.ok((await page.$eval('#justIn .just-pic', p => getComputedStyle(p).backgroundImage)).includes(newsIcon), 'the news picture uses its game icon');
    const whole = () => page.evaluate(() => { const box = document.querySelector('#justIn').getBoundingClientRect(), rows = [...document.querySelectorAll('#justIn li')].map(l => l.getBoundingClientRect()).filter(r => r.height && r.left < box.right - 1 && r.left >= box.left - 1); return [rows.length >= 1, rows.every(r => r.bottom <= box.bottom + 1)]; });
    for (const [width, height] of [[360, 660], [390, 664], [390, 844], [1280, 720]]) { await page.setViewportSize({ width, height }); await page.waitForTimeout(120); assert.deepEqual(await whole(), [true, true], `news rows are whole at ${width} by ${height}`); }
    await page.setViewportSize({ width: 390, height: 844 });
    assert.deepEqual(await page.$$eval('#phoneGames a', l => l.map(a => a.dataset.slug)), ['lantern', 'pair', 'pitch', 'duel'], 'the games for one phone');
    assert.deepEqual(await page.$$eval('#linkGames a', l => l.map(a => a.dataset.slug)), ['lantern', 'haul', 'cinderhill', 'exile', 'crumbwar', 'pair', 'pitch', 'duel'], 'the games by a link');
    assert.doesNotMatch(await page.textContent('main'), /Mira|Careful|onerror/, 'no player is named on the room itself');
    assert.match(await page.textContent('#t-news'), new RegExp(`${NEWS.length}`));
    // Every sheet: the press opens it and puts its address in the bar; Close, Escape, a press on the page behind and Back each close
    // it, the focus returns to its tile, and Back never leaves the room.
    for (const id of ['news', 'clubs', 'tables', 'shelf', 'together']) {
      await sheet(id); assert.equal(new URL(page.url()).hash, '#' + id);
      const fit = await page.$eval('dialog.sheet[open]', d => { const r = d.getBoundingClientRect(); return [r.left >= 0 && r.right <= innerWidth + .5 && r.bottom <= innerHeight + .5, d.scrollWidth <= d.clientWidth + 1, d.querySelector('.sheet-x').getBoundingClientRect().height >= 44]; });
      assert.deepEqual(fit, [true, true, true], `${id}: the sheet is inside the screen, no sideways scroll, a 44 px Close`);
      await shut(); assert.equal(await page.evaluate(() => document.activeElement.id), `t-${id}`, `${id}: the focus returns`);
    }
    await sheet('news'); await page.keyboard.press('Escape'); await until(page, () => !window.partyState().open && !location.hash, 'Escape closes');
    await sheet('news'); await page.goBack(); await until(page, () => !window.partyState().open, 'Back closes the sheet'); assert.equal(new URL(page.url()).pathname, '/party/', 'and stays in the room');
    await sheet('news'); await page.mouse.click(20, 20); await until(page, () => !window.partyState().open && !location.hash, 'a press behind it closes');
    await page.goto(`${base}/party/?lang=en#tables`); await sheet('tables', 'address');
    await until(page, () => window.partyState().pulse === 'on', 'the pulse again');
    assert.equal(await page.textContent('#peopleToday'), '5 people shared a score today');
    // Each part of a table is on its own line (the daily tables once took the Today tiles' flex row: three squeezed columns, the name cut off).
    assert.deepEqual(await page.$$eval('.board', bs => bs.map(b => { const kids = [...b.children].map(k => k.getBoundingClientRect()).filter(r => r.height), w = b.getBoundingClientRect(); return kids.every((r, i) => (!i || r.top >= kids[i - 1].bottom - 1) && r.left >= w.left - 1 && r.right <= w.right + 1); })), [true, true, true], 'the tables read from top to bottom');
    const rows = await page.$$eval('.board .row', rows => rows.map(r => ({ chip: !!r.querySelector('.bot'), name: r.querySelector('.nm').textContent, place: r.querySelector('.place').textContent, fits: r.scrollWidth <= r.clientWidth + 1 })));
    assert.ok(rows.length >= 6 && rows.every(r => !r.chip && !/ bot$/.test(r.name)), 'the rows are people');
    const pars = await page.$$eval('.board .par', ps => ps.map(p => [p.querySelector('.nm').textContent, !!p.querySelector('.bot')]));
    assert.deepEqual(pars, [['Greedy', true], ['Drift', true]], 'each board\'s bots are one par line, marked');
    assert.deepEqual(await page.$$eval('.board .rows-head', h => h.map(x => x.textContent)), ['People’s best', 'People’s best'], 'the rows are said to be people');
    assert.ok(rows.some(r => r.name === '<img src=x onerror=alert(1)>'), 'a name with markup is shown as its text');
    assert.ok(rows.every(r => r.fits) && rows.every(r => r.place !== ''), 'rows fit their table; people are numbered');
    assert.equal(await page.$('.board img'), null, 'and makes no element');
    assert.equal(await page.textContent('.board.daily .mine'), 'Yours today: 812');
    assert.match(await page.textContent('#boards'), /Open today: share a score to put your name here\./, 'an empty daily table is open, not a count of nobody');
    assert.doesNotMatch(await page.textContent('#boards'), /Nobody/, 'no "nobody" on the tables');
    assert.match(await page.textContent('.feed .item'), /^Mira set 1,240 on Lantern · Today's river · /);
    assert.deepEqual(await page.$$eval('.feed .item.is-bot', items => items.map(i => [/^Bots set today’s par on /.test(i.textContent), !!i.querySelector('.bot')])), [[true, true]], 'the bots are one marked line');
    assert.equal(await page.getAttribute('#boards', 'aria-live'), null, 'the tables are not read out again on each redraw');
    assert.equal(await page.$eval('.board .head-art[data-art="lantern"]', f => new Promise(ok => { const i = new Image(); i.onload = () => ok(i.naturalWidth > 0); i.onerror = () => ok(false); i.src = getComputedStyle(f).backgroundImage.slice(5, -2); })), true, 'Lantern\'s still loads');
    await shut();
    await sheet('news'); assert.equal(await page.locator('#newsList > li').count(), NEWS.length, 'every news item'); await shut();
    // The sticker book: a sticker for every game, made colourful by play evidence.
    await sheet('shelf'); const all = new Set([...MAIN.map(([href]) => slugOf(href)), ...SMALL.map(g => g.slug)]).size;
    assert.equal(await page.locator('#stickers .sticker').count(), all, 'a sticker for every game'); assert.deepEqual(await page.$$eval('#stickers .got a', as => as.map(a => a.dataset.slug)), ['lantern', 'harvest'], 'the two played here');
    assert.match(await page.textContent('#stickers [data-slug="ring"]'), /no sticker yet$/, 'an outline says so to a screen reader');
    const stickerStyle = await page.$eval('#stickers [data-slug="ring"] .sticker-pic', e => { const s = getComputedStyle(e); return [s.backgroundImage, s.borderTopStyle, Number(s.opacity)]; });
    assert.ok(stickerStyle[0].includes(iconUrl('ring')) && stickerStyle[1] === 'dashed' && stickerStyle[2] >= .5 && stickerStyle[2] < 1, 'the unearned sticker is a readable dim outline of its icon');
    await page.click('#stickers [data-slug="ring"]'); await page.waitForURL(u => u.pathname === '/small/ring/'); await page.goto(`${base}/party/?lang=en`); await until(page, () => window.partyState?.().pulse === 'on', 'back in Party');
    assert.ok(!(await page.evaluate(() => window.partyState())).stickers.includes('ring'), 'a short visit does not earn a sticker');
    assert.equal(await page.textContent('#shelfTileLine'), `2 of ${all} stickers`);
    await page.evaluate(() => localStorage.setItem('hub:results', JSON.stringify({ ring: { runs: 1, wins: 1, last: 'won', at: Date.now(), wonAt: Date.now() } })));
    await page.reload(); await until(page, () => window.partyState?.().stickers.includes('ring'), 'a finished run earns its sticker');
    assert.equal(await page.textContent('#shelfTileLine'), `3 of ${all} stickers`); assert.equal(await page.locator('#tileStickers .sticker-pic').count(), 3);
    assert.ok((await page.$$eval('#tileStickers .sticker-pic', pics => pics.map(e => getComputedStyle(e).backgroundImage))).at(-1).includes(iconUrl('ring')), 'the tile carries the same latest sticker');
    await sheet('shelf');
    await until(page, () => document.querySelector('#stickers [data-slug="ring"].press-sticker'), 'the new sticker presses onto the first opening');
    assert.equal(await page.$eval('#stickers [data-slug="ring"] .sticker-pic', e => getComputedStyle(e).animationName), 'sticker-press');
    await shut(); await sheet('shelf');
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(await page.locator('#stickers .press-sticker').count(), 0, 'the press does not replay');
    await shut();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => {
      localStorage.setItem('night-bells:save', JSON.stringify({ stars: [1] }));
      document.dispatchEvent(new Event('hub:played'));
    });
    await until(page, () => window.partyState().stickers.includes('night-bells'), 'a new sticker with reduced motion');
    await sheet('shelf');
    await until(page, () => JSON.parse(sessionStorage.getItem('hub:party:stickers'))?.includes('night-bells'), 'the book records the new sticker as seen');
    assert.equal(await page.$eval('#stickers [data-slug="night-bells"] .sticker-pic', e => getComputedStyle(e).animationName), 'none');
    await shut(); await page.emulateMedia({ reducedMotion: 'no-preference' }); // null left CI's WebKit on reduce (2026-12-16)
    assert.equal(await page.locator('#followMore form').count(), 0, 'no newsletter form while it is off');
    assert.deepEqual(await page.$$eval('#followMore .discord', a => a.map(x => x.getAttribute('href'))), ['https://discord.gg/nrGeCnhXFH'], 'one Discord link to the invite');
    assert.equal(await page.getAttribute('.feedlink', 'href'), '/feed.xml');
    // Lantern's weekly co-op river (today/river.js, the answer from phone.mjs's stand-in): a line, ten lanterns, four lit; Turkish after the switch.
    await until(page, () => window.todayRiver?.(), 'the weekly total'); assert.equal(await page.textContent('#river h2'), 'Light the long river');
    assert.match(await page.textContent('#river .river-line'), /^ This week's river: 41 of 100\u00a0km · 7 players$/); assert.equal(await page.locator('#river .lamp.on').count(), 4);
    // The river is a card like the others, in the page's type, and Play Lantern is a button.
    assert.deepEqual(await page.$eval('#river', r => { const c = getComputedStyle(r.querySelector('.river-card')), go = r.querySelector('.river-go');
      return [c.borderTopStyle, getComputedStyle(r.querySelector('.river-line')).fontFamily === getComputedStyle(document.querySelector('.board')).fontFamily, go.getAttribute('href'), go.getBoundingClientRect().height >= 44, getComputedStyle(go).textDecorationLine]; }), ['solid', true, '/lantern/', true, 'none'], 'the river card: bordered, the boards\' type, Play Lantern a 44 px button');
    assert.deepEqual([await page.locator('#river svg.river-scene').count(), await page.locator('#river .rs-lamp').count(), await page.getAttribute('#river svg.river-scene', 'aria-hidden')], [1, 4, 'true'], 'the river drawn: four of ten lanterns lit');
    const moving = () => page.$eval('#river', r => ['.rs-water', '.rs-lamp', '.rs-stars'].map(s => getComputedStyle(r.querySelector(s)).animationName));
    assert.deepEqual(await moving(), ['rs-flow', 'rs-flicker', 'rs-twinkle'], 'the water, the flames and the stars move');
    await page.emulateMedia({ reducedMotion: 'reduce' }); assert.deepEqual(await moving(), ['none', 'none', 'none'], 'and stop under reduced motion'); await page.emulateMedia({ reducedMotion: null });
    await pickLang(page); assert.equal(await page.textContent('h1'), 'Parti'); await until(page, () => /41 \/ 100/.test(document.querySelector('#river .river-line').textContent), 'the river in Turkish');
    assert.equal(await page.getAttribute('#privacy', 'href'), '/about/#gizlilik');
    assert.equal(await page.getAttribute('#river .river-go', 'href'), '/lantern/?lang=tr'); assert.doesNotMatch(await page.textContent('#boards'), /Lantern/, 'Lantern is Fener on the Turkish tables');
    assert.ok(await page.$$eval('.board h3 a', a => a.every(x => x.getAttribute('href').endsWith('lang=tr'))), 'the tables open in Turkish');
    for (const lang of ['tr', 'en']) {
      if (lang === 'en') { await pickLang(page); await until(page, () => /This week's river/.test(document.querySelector('#river .river-line').textContent), 'the river in English'); }
      for (const width of [360, 375, 390, 412, 430]) for (const height of [660, 844]) {
        await page.setViewportSize({ width, height });
        const fits = await page.evaluate(() => {
          const rect = selector => document.querySelector(selector).getBoundingClientRect();
          const card = rect('.river-card'), play = rect('.river-go'), tabs = rect('#rooms'), foot = rect('.party-foot');
          const copy = ['#h-river', '.river-line', '.river-how'].map(rect);
          const links = [...document.querySelectorAll('.party-foot a, .party-foot button')].map(e => e.getBoundingClientRect());
          return {
            river: copy.every((r, i) => r.height > 0 && r.right <= play.left && r.top >= card.top && r.bottom <= card.bottom && (!i || r.top >= copy[i - 1].bottom)),
            footer: links.length === 5 && links.every(r => r.top === links[0].top && r.left >= foot.left && r.right <= foot.right && r.height >= 44 && r.width >= 44),
            oneScreen: foot.bottom <= tabs.top && document.documentElement.scrollHeight <= innerHeight,
          };
        });
        assert.deepEqual(fits, { river: true, footer: true, oneScreen: true }, `${lang} ${width}x${height}: river copy and the footer fit without overlap`);
      }
      const title = lang === 'tr' ? 'Ateş böceği kavanozu' : 'Firefly jar';
      assert.equal(jarRequests, lang === 'tr' ? 0 : 1, 'the jar is fetched only on its first press');
      await page.click('#fireflyJar');
      const dialog = page.getByRole('dialog', { name: title });
      await dialog.waitFor();
      await dialog.getByRole('button', { name: lang === 'tr' ? 'Bir ateş böceği sal' : 'Release a firefly' }).click();
      assert.match(await dialog.getByRole('status').textContent(), /: 1$/);
      await dialog.getByRole('button', { name: lang === 'tr' ? 'Kapat' : 'Close' }).click();
      await until(page, () => document.activeElement?.id === 'fireflyJar', 'closing the jar returns focus to its button');
    }
    page.off('request', countJar);
    // A part of Settings that never arrives leaves its row out; the sheet still opens.
    await page.route('**/kit/audio.js', () => {}); await page.reload(); await page.click('#gear'); await page.waitForSelector('#settings[open] .set-langs', { timeout: 8000 });
    await page.click('#settings .sheet-x'); await page.unroute('**/kit/audio.js'); await page.reload(); await until(page, () => window.partyState?.().pulse === 'on', 'Party again');
    // No pulse: the tables say they need a connection. A pulse with the bots alone: no Lately, and the tile does not claim a person.
    await page.route('**/lab-api/pulse', route => route.abort('aborted'));
    await page.goto(`${base}/party/?lang=en#tables`); await page.reload(); await until(page, () => window.partyState?.().pulse === 'off' && window.partyState().open === 'tables', 'the pulse fails quietly');
    assert.equal(await page.isVisible('#boardsOff'), true); assert.equal(await page.isVisible('#lately'), false); await page.unroute('**/lab-api/pulse');
    // The connection comes back: the tables fill without a reload. A later failed read keeps the ones shown.
    const own = { ...JSON.parse(readFileSync(new URL('./pulse.json', import.meta.url), 'utf8')), day: await page.evaluate(() => new Date().toISOString().slice(0, 10)) }; // the page's clock is not this script's
    await page.route('**/lab-api/pulse', route => route.fulfill({ json: own }));
    await page.evaluate(() => dispatchEvent(new Event('online'))); await until(page, () => window.partyState().pulse === 'on', 'the tables fill when the connection returns');
    let failed = 0; await page.unroute('**/lab-api/pulse'); await page.route('**/lab-api/pulse', route => { failed++; return route.abort('aborted'); });
    await page.evaluate(() => dispatchEvent(new Event('online'))); for (let i = 0; i < 40 && failed < 2; i++) await page.waitForTimeout(100);
    await page.waitForTimeout(300); assert.equal(failed, 2, 'the page asks again, with one retry'); assert.equal(await page.evaluate(() => window.partyState().pulse), 'on', 'a failed read keeps the tables shown'); await page.unroute('**/lab-api/pulse');
    await page.route('**/lab-api/pulse', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ day, boards: [{ game: 'lantern-daily', daily: true, today: 0, rows: [{ n: 'Careful bot', s: 738, b: 1 }] }, { game: 'sling-daily', daily: true, today: 0, rows: [{ n: 'Quick bot', s: 994_996, b: 1 }] }], feed: [{ game: 'lantern-daily', n: 'Careful bot', s: 738, t: Date.now() - 6e5, b: 1 }] }) }));
    await page.route('**/lab-api/river', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ week: '2026-W49', total: 0, goal: 100_000, people: 0, done: false }) }));
    await page.reload(); await until(page, () => window.partyState?.().pulse === 'on' && window.todayRiver?.()?.total === 0, 'the bot-only pulse and an empty week');
    assert.equal(await page.isVisible('#lately'), false, 'no Lately with only bots in it'); assert.doesNotMatch(await page.textContent('#tablesLine'), /Careful/);
    assert.equal(await page.locator('#river .river-line').count(), 0, 'no line while the week is at 0');
    assert.equal(await page.textContent('.board:has(a[href^="/sling/"]) .par .score'), '5 seeds, 4s');
    await page.unroute('**/lab-api/pulse'); await page.unroute('**/lab-api/river');
    // Left open past midnight UTC, Party asks for the new day's tables by itself. The page's clock jumps 31 seconds twice: to
    // 23:59:31, the same day, and past midnight.
    const late = await page.context().newPage(), asked = [], eve = Date.parse(`${day}T23:59:00Z`);
    await late.clock.install({ time: eve });
    await late.route('**/lab-api/pulse', route => { const of = asked.length ? new Date(eve + 62e3).toISOString().slice(0, 10) : day; asked.push(of); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ day: of, boards: [], feed: [] }) }); });
    await late.goto(`${base}/party/?lang=en`); await until(late, () => window.partyState?.().pulse === 'on', 'the tables before midnight');
    await late.clock.fastForward(31e3); await late.waitForTimeout(400); assert.equal(asked.length, 1, 'the same day is asked for once');
    await late.clock.fastForward(31e3); for (let i = 0; i < 40 && asked.length < 2; i++) await late.waitForTimeout(100);
    await late.waitForTimeout(400); assert.equal(asked.length, 2, 'past midnight the new day is asked for, once'); await late.close();
    // Friends' clubs: a stand-in server. Opening /today/?club=CODE shows the club's name and asks; only Join joins on this
    // device and drops the parameter (2026-12-01); Not now drops it and sends nothing; a club
    // shows who shared a score today with no places; a hostile name stays text; Make adds a club; Invite copies its link; Leave
    // forgets it here and tells the server; a full club says so.
    // Use today's date and put the bots on the two daily boards, as on the live site.
    const clubPulse = JSON.parse(readFileSync(new URL('./pulse.json', import.meta.url), 'utf8'));
    clubPulse.day = await page.evaluate(() => new Date().toISOString().slice(0, 10)); // the page's own UTC day: residents need today's pulse, and this page's clock is not this script's
    const endless = clubPulse.boards.find(b => b.game === 'lantern');
    endless.rows = endless.rows.filter(r => !r.b);
    clubPulse.boards.find(b => b.game === 'sling-daily').rows.push({ n: 'Quick bot', s: 994_996, b: 1 });
    await page.route('**/lab-api/pulse', route => route.fulfill({ json: clubPulse }));
    const clubSent = [], clubRows = [{ g: 'lantern-daily', n: '<img src=x onerror=alert(1)>', s: 1500 }, { g: 'lantern-daily', n: 'Mira', s: 1240 }];
    const clubs = { RAVEN234: { name: 'River crew', members: 2 }, FULLFULL: { name: 'Packed', members: 30 }, SKYP2345: { name: 'Not for me', members: 4 } };
    await page.route('**/lab-api/club/**', route => {
      // The page sends the code in the body (kit/club.js, 2026-12-22): /read { c }, /join { c, k }, /leave { c, k }, /make.
      // Each is noted here in the older shape the steps below read: a code, and { join } or { leave } or nothing.
      const r = route.request(), kind = new URL(r.url()).pathname.split('/').pop(), sent = r.method() === 'POST' ? r.postDataJSON() : null;
      assert.equal(r.method(), 'POST', 'every club request is a POST'); assert.ok(!/[A-Z0-9]{8}/.test(new URL(r.url()).pathname), 'no club code in an address');
      const code = kind === 'make' ? 'new' : sent.c, body = kind === 'join' ? { join: sent.k } : kind === 'leave' ? { leave: sent.k } : kind === 'read' ? null : sent;
      clubSent.push({ code, body });
      const reply = (status, out) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(out) });
      if (code === 'new') { clubs.CREW2345 = { name: body.name.replace(/[<>]/g, ''), members: 1 }; return reply(200, { code: 'CREW2345', name: clubs.CREW2345.name }); }
      const c = clubs[code]; if (!c) return reply(404, { error: 'none' });
      if (body?.join) { if (c.members >= 30) { page.context().faults.request(r, 409); return reply(409, { error: 'full' }); } c.members++; return reply(200, { name: c.name, members: c.members }); }
      if (body?.leave) { c.members--; return reply(200, { ok: true }); }
      const board = { name: c.name, members: c.members, day, rows: code === 'RAVEN234' ? clubRows : [] };
      c.tables ??= [];
      if (kind === 'table') return fakeClubTable(c.tables, sent, reply);
      if (kind === 'untable') { c.tables = c.tables.filter(t => t.code !== sent.code); return reply(200, { ok: true }); }
      if (kind === 'room') {
        const now = Date.now(), here = [{ w: [1, 2], me: true }, { w: [3, 4] }];
        return reply(200, { ...board, me: [1, 2], here: sent.q ? here.slice(1) : here,
          tables: c.tables.length === 6 ? c.tables : [{ g: 'pitch', code: 'QWER', w: [3, 4], t: now - 300000 }, ...c.tables], now });
      }
      return reply(200, board);
    });
    // The language is in Settings, outside the open sheet: close it, switch, open it again.
    const swap = async () => { await page.evaluate(() => document.querySelector('dialog.sheet[open]').close()); await pickLang(page); await page.evaluate(() => { location.hash = '#clubs'; }); await until(page, () => window.partyState().open === 'clubs', 'the clubs sheet again'); };
    await page.goto(`${base}/today/?club=SKYP2345&lang=en`); await page.waitForURL(/\/party\//);
    await until(page, () => window.partyState?.().clubs?.invite?.code === 'SKYP2345', 'a link asks first');
    await page.click('.club-ask .club-skip');
    await until(page, () => !window.partyState().clubs.invite, 'Not now puts the question away');
    assert.equal(new URL(page.url()).searchParams.has('club'), false, 'Not now drops ?club=');
    assert.deepEqual(clubSent.filter(x => x.body), [], 'Not now sends nothing');
    assert.equal(await page.evaluate(() => localStorage.getItem('kit:clubs')), null, 'and keeps nothing');
    await page.goto(`${base}/today/?club=RAVEN234&lang=en`);
    await until(page, () => window.partyState?.().clubs?.invite?.code === 'RAVEN234', 'the link shows the club');
    assert.equal(await page.textContent('.club-ask .club-name'), 'River crew');
    assert.equal(await page.textContent('.club-ask .club-join'), 'Join');
    assert.equal(new URL(page.url()).searchParams.get('club'), 'RAVEN234', 'the address keeps ?club= until a tap');
    assert.deepEqual(clubSent.filter(x => x.body), [], 'opening a link joins nothing');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'no sideways scroll with the question');
    await swap(); assert.equal(await page.textContent('.club-ask .club-join'), 'Katıl'); await swap();
    await page.click('.club-ask .club-join');
    await until(page, () => window.partyState?.().clubs?.clubs[0]?.members === 3, 'Join joins the club');
    assert.equal(new URL(page.url()).searchParams.has('club'), false, 'the address drops ?club=');
    assert.equal(await page.$('.club-ask'), null, 'the question is gone');
    const joined = clubSent.find(x => x.body?.join);
    assert.match(joined.body.join, /^[a-z0-9]{24}$/, 'a join sends only a new member key');
    assert.equal(await page.textContent('.club .club-name'), 'River crew');
    assert.equal(await page.textContent('.club .club-who'), "Lantern · Today's river · 2 of 3 shared a score today");
    assert.deepEqual(await page.$$eval('.club .club-row', rows => rows.map(r => r.textContent)), ['<img src=x onerror=alert(1)>1,500', 'Mira1,240']);
    assert.equal(await page.$('.club img, .club .place'), null, 'no element from a name, and no places');
    assert.equal(await page.textContent('#clubNote'), 'You joined River crew.');
    await until(page, () => window.partyState().clubs.clubs[0]?.room?.here === 2, 'both friends are here');
    const room = '.club[data-code="RAVEN234"] .club-room';
    const size = page.viewportSize();
    await page.setViewportSize({ width: 360, height: 660 });
    const residents = page.locator(room + ' .club-residents');
    await residents.waitFor();
    for (const tr of [false, true]) {
      assert.equal(await residents.locator('h4').textContent(), tr ? 'Oda sakinleri' : 'Residents');
      assert.deepEqual(await residents.locator('.bot:visible').allTextContents(), ['bot', 'bot']);
      assert.match(await residents.textContent(), tr ? /Hızlı.*5 tohum, 4 sn/ : /Quick.*5 seeds, 4s/);
      assert.equal(await residents.locator('a[href^="/sling/"]').getAttribute('href'), '/sling/?daily=1' + (tr ? '&lang=tr' : ''));
      assert.ok(await page.$eval('#clubsSheet', el => el.scrollWidth <= el.clientWidth), 'club sheet fits at 360px');
      await swap();
    }
    await page.uncheck('.club-show-bots input');
    assert.equal(await residents.count(), 0);
    await page.check('.club-show-bots input');
    assert.equal(await residents.locator('.bot').count(), 2);
    await page.setViewportSize(size);
    assert.deepEqual(await page.$$eval(room + ' .club-label', els => els.map(e => e.textContent)), ['Blue Panda (you)', 'Calm Finch']);
    assert.equal(await page.textContent(room + ' .club-table b'), 'Paper Pitch');
    assert.equal(await page.textContent(room + ' .club-sit'), 'Sit down');
    assert.match(await page.getAttribute(room + ' .club-sit', 'href'), /\/small\/pitch\/\?room=QWER(?:&src=[^&]+)?$/);
    await page.click(room + ' .club-set');
    assert.deepEqual(await page.$$eval(room + ' .club-choices button:visible', els => els.map(e => e.textContent)),
      ['Paper Pitch', 'Thumb Duel', 'Know Each Other', 'Lantern Race']);
    await page.click(room + ' .club-set');
    assert.ok(await page.$$eval('.board .row', r => r.length) >= 6, 'the public tables are still drawn'); assert.equal(await page.locator('.board .par').count(), 2, 'with their par lines');
    await page.fill('#clubName', 'Sunday <b>'); await page.click('#clubMakeGo');
    await until(page, () => window.partyState().clubs.clubs.length === 2, 'Make adds a club');
    assert.equal(await page.textContent('.club[data-code="CREW2345"] .club-line'), 'Invite a friend: a club needs two.');
    assert.match(await page.textContent('.club[data-code="CREW2345"] .club-note'), /^Club made\./);
    await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } }, configurable: true }); });
    await page.click('.club[data-code="CREW2345"] .club-invite');
    await until(page, () => window.copied, 'Invite copies the link');
    assert.equal(await page.evaluate(() => window.copied), `${base}/today/?club=CREW2345&src=friend`, 'the address clubs have always sent');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'no sideways scroll with clubs');
    await swap(); assert.equal(await page.textContent('#h-clubsSheet'), 'Kulüpler'); assert.match(await page.textContent('.club .club-who'), /Bugün 2\/3 kişi puan paylaştı/); await swap();
    // Leave asks for a second tap, in place: the first sends nothing.
    await page.click('.club[data-code="RAVEN234"] .club-leave');
    assert.equal(await page.textContent('.club[data-code="RAVEN234"] .club-leave'), 'Tap again to leave');
    assert.equal(await page.evaluate(() => window.partyState().clubs.armed), 'RAVEN234');
    assert.deepEqual(clubSent.filter(x => x.body?.leave), [], 'one tap leaves nothing');
    await page.click('.club[data-code="CREW2345"] .club-invite'); assert.equal(await page.textContent('.club[data-code="RAVEN234"] .club-leave'), 'Leave', 'another action puts the question away');
    await page.click('.club[data-code="RAVEN234"] .club-leave'); await page.click('.club[data-code="RAVEN234"] .club-leave');
    await until(page, () => window.partyState().clubs.clubs.length === 1, 'Leave forgets the club');
    assert.deepEqual(clubSent.filter(x => x.body?.leave).map(x => x.body), [{ leave: joined.body.join }], 'leaving sends the same member key, once');
    await page.goto(`${base}/today/?club=FULLFULL&lang=en`);
    await until(page, () => window.partyState?.().clubs?.invite?.code === 'FULLFULL', 'a full club is asked about too');
    await page.click('.club-ask .club-join');
    await until(page, () => /full/.test(document.querySelector('#clubNote').textContent), 'a full club says so');
    assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('kit:clubs'))).list.map(c => c.c), ['CREW2345']);
    await page.unroute('**/lab-api/club/**'); await page.unroute('**/lab-api/pulse');
    await page.evaluate(() => { localStorage.removeItem('kit:clubs'); localStorage.removeItem('kit:room:residents'); });
    await (await import('./game-notes.mjs')).checkNotes(page, base);
  },
  async today(page, { base, until }) {
    const day = new Date().toISOString().slice(0, 10);
    await page.goto(`${base}/notes/button.js`);
    await page.evaluate(day => { localStorage.clear(); localStorage.setItem('lantern-daily', JSON.stringify({ d: day, s: 812 })); localStorage.setItem('lantern-best-endless', '4321');
      localStorage.setItem('harvest-save', JSON.stringify({ v: 1, daily: { [day]: 75 } })); }, day);
    await page.goto(`${base}/today/?lang=en`);
    await until(page, () => window.todayState?.().pulse === 'on', 'the pulse arrives');
    const state = await page.evaluate(() => window.todayState());
    assert.deepEqual(state.dailies.filter(d => d.done).map(d => d.slug), ['lantern', 'harvest'], 'done today: read from each game\'s own save');
    // The blanket is featured. Every daily keeps its place, even before the device has a save for it.
    const order = () => page.$$eval('.dailies .daily a', as => as.map(a => a.dataset.slug));
    assert.deepEqual(await order(), DAILIES.map(d => d.slug));
    assert.deepEqual(state.dailies.filter(d => d.locked).map(d => d.slug), ['grapevine']);
    assert.equal(await page.textContent('.locked [data-slug="grapevine"] .status'), 'Clear village 25');
    assert.equal(await page.getAttribute('.locked [data-slug="grapevine"]', 'href'), '/grapevine/');
    const river = '#dailies [data-slug="lantern"]';
    assert.equal(await page.getAttribute(river, 'href'), '/lantern/?daily=1', 'the first tile opens today’s river');
    assert.match(await page.getAttribute(river, 'aria-label'), /Your best today: 812 points/);
    assert.equal(await page.locator(`${river} .river-stat`).count(), 0, 'a played river shows just the result on this device');
    assert.doesNotMatch(await page.getAttribute(river, 'aria-label'), /shared|bot/i);
    assert.equal(await page.$eval(`${river} .art-frame`, f => new Promise(ok => {
      const image = new Image(); image.onload = () => ok(image.naturalWidth > 0); image.onerror = () => ok(false); image.src = getComputedStyle(f).backgroundImage.slice(5, -2);
    })), true, 'the river tile shows its art');
    assert.deepEqual(await page.$$eval('.dailies .daily.done', ds => ds.map(d => [d.querySelector('.status').textContent, !!d.querySelector('.mark')])), [['812 points', true], ['75 wheat', true]], 'a daily done says what was done, with its ✓');
    assert.equal(await page.locator('.dailies .daily:not(.done) .mark').count(), 0, 'no empty check circles'); assert.deepEqual([await page.locator('.dailies .daily:not(.done) .brings').count(), await page.locator('.dailies .daily.done .brings').count()], [6, 0], 'one not played shows the food it brings');
    assert.match(await page.getAttribute('.dailies [data-slug="vine"]', 'aria-label'), /Not done yet today$/, 'and one not done says so to a screen reader');
    assert.ok((await page.$$eval('.dailies .daily:not(.locked) a', as => as.map(a => a.getAttribute('href')))).every(href => href.endsWith('?daily=1')), 'each unlocked tile opens its own daily');
    assert.equal(await page.textContent('#dayDone'), '2 of 8 done');
    // The page's day is the UTC day; the games on the phone's own midnight are named once.
    assert.equal(await page.getAttribute('#date', 'datetime'), day);
    assert.match(await page.textContent('.day-clock'), /^New games in (\d+ h )?\d+ min$/);
    await until(page, () => document.querySelector('#rooms [data-room="today"] .rmark').textContent === '6', 'six left on the tab');
    // The picnic: a food for each daily played, a visitor once there is food, who answers a press; nothing to share yet.
    assert.deepEqual(await page.$$eval('#featured .foods > *', fs => fs.map(f => f.dataset.slug)), state.dailies.filter(d => !d.locked).map(d => d.slug), 'the blanket skips the locked dish');
    assert.deepEqual(await page.$$eval('#featured .food', fs => fs.map(f => [f.dataset.slug, /data:image/.test(getComputedStyle(f).backgroundImage)])), [['lantern', true], ['harvest', true]], 'the pie and the bread');
    assert.deepEqual(await page.$$eval('#featured .dish', fs => fs.map(f => f.getAttribute('href'))), await page.$$eval('#dailies .daily:not(.done, .locked) a', as => as.map(a => a.getAttribute('href'))), 'each empty plate links to its own daily');
    assert.equal(await page.isVisible('.picnic-share'), false); const quiet = await page.textContent('.picnic-line'); await page.click('.picnic .food[data-slug="harvest"]'); assert.equal(await page.textContent('.picnic-line'), 'Bread, from Harvest Morning'); await page.click('.picnic .visitor'); assert.notEqual(await page.textContent('.picnic-line'), quiet, 'the visitor says something');
    assert.equal(await page.getAttribute('#dailies .dish-source', 'data-slug'), 'harvest');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.click('.picnic .food[data-slug="lantern"]');
    assert.equal(await page.getAttribute('#dailies .dish-source', 'data-slug'), 'lantern', 'the outline works with reduced motion too');
    assert.equal(await page.$eval('.picnic .food[data-slug="lantern"]', e => getComputedStyle(e).animationName), 'none');
    await page.emulateMedia({ reducedMotion: null });
    assert.equal(await page.getAttribute('link[rel="icon"][type="image/svg+xml"]', 'href'), '/all/mark.svg');
    assert.equal((await page.request.get(`${base}/favicon.ico`)).status(), 200, 'the browser\'s own /favicon.ico ask is answered');
    assert.equal(await page.getAttribute('link[rel="alternate"][type="application/atom+xml"]', 'href'), '/feed.xml');
    const og = await page.$$eval('meta[property^="og:"], meta[name="twitter:card"]', ms => Object.fromEntries(ms.map(m => [m.getAttribute('property') ?? m.getAttribute('name'), m.content])));
    assert.equal(og['twitter:card'], 'summary_large_image'); assert.ok(og['og:title'] && og['og:description'] && og['og:url'] === 'https://pocketpicnic.party/today/', 'a title, a line and the address for the preview');
    assert.equal((await page.request.get(`${base}${new URL(og['og:image']).pathname}`)).status(), 200, 'the preview image is a file the site serves');
    assert.equal(await page.$('#streak'), null, 'no streak'); assert.equal(await page.evaluate(() => localStorage.getItem('today:days')), null, 'and nothing written');
    await until(page, () => [...document.querySelectorAll('.dailies .art-frame')].every(f => f.dataset.filled && /data:image\/svg\+xml|\.webp/.test(getComputedStyle(f).backgroundImage)), 'every daily has its picture');
    assert.equal(await page.$$eval('.art-frame', f => f.every(x => x.getAttribute('aria-hidden') === 'true' && x.textContent === '')), true, 'the pictures are hidden from screen readers and add no words');
    // Tonight's three: the same three as the Pocket room, and a way to it.
    await page.waitForSelector('#three .three-game'); assert.equal(await page.locator('#three .three-game').count(), 3);
    const phone = page.viewportSize();
    await page.setViewportSize({ width: 1280, height: 720 });
    await until(page, () => !document.querySelector('#three .three-art.art-frame'), 'Three tonight switches to small icons on a wide screen');
    const threeIcons = await page.$$eval('.three-game', as => as.map(a => [a.dataset.slug, getComputedStyle(a.querySelector('.three-art')).backgroundImage]));
    assert.ok(threeIcons.every(([slug, img]) => img.includes(iconUrl(slug))), 'the wide previews use the matching game icons');
    await page.setViewportSize(phone);
    await until(page, () => document.querySelector('#three .three-art.art-frame[data-filled]'), 'the large phone previews return');
    const three = await page.$$eval('#three .three-game', as => as.map(a => a.dataset.slug ?? a.getAttribute('href')));
    await page.click('#three a[href*="#tonight"]'); await until(page, () => window.smallState?.(), 'the Pocket room');
    assert.equal(await page.isVisible('#tonight'), true, 'opens on Three tonight'); assert.equal((await page.evaluate(() => window.smallState())).three.length, three.length);
    await page.goBack(); await until(page, () => window.todayState?.().pulse === 'on', 'back on Today');
    // Turkish: Lantern is Fener, and every link keeps ?lang=tr.
    await pickLang(page); assert.equal(await page.textContent('h1'), 'Günlük');
    assert.equal(await page.textContent(`${river} .game`), 'Fener'); assert.doesNotMatch(await page.textContent('main'), /Lantern/, 'no "Lantern" on the Turkish page');
    assert.ok(await page.$$eval('#featured .dish, .dailies .daily a', a => a.every(x => x.getAttribute('href').endsWith('lang=tr'))), 'the dailies open in Turkish'); assert.equal(await page.getAttribute('#home', 'href'), '/?lang=tr');
    await pickLang(page); assert.equal(await page.getAttribute(river, 'href'), '/lantern/?daily=1', 'back in English, the links are bare');
    // Back from the last daily: its food drops in once, the picnic is ready and can be shared, the tab says the hours to the
    // new games, and nothing has moved. With no pulse everything stays.
    await page.evaluate(([saves, last]) => { for (const [k, v] of Object.entries(saves)) localStorage.setItem(k, JSON.stringify(v)); sessionStorage.setItem('daily:picnic', JSON.stringify(last)); }, [everyDaily(day), { day, slugs: ['lantern', 'harvest', 'flock', 'vine', 'sling', 'night-bells', 'wild2-face-shift'] }]);
    await page.route('**/lab-api/pulse', route => route.abort('aborted'));
    await page.reload(); await until(page, () => window.todayState?.().pulse === 'off', 'the pulse fails quietly');
    assert.deepEqual(await order(), state.dailies.map(d => d.slug), 'the same games in the same places');
    assert.equal(await page.textContent('#dayDone'), '8 of 8 done'); assert.deepEqual(await page.$$eval('.picnic .food.drop', fs => fs.map(f => f.dataset.slug)), ['wild-pour'], 'one food drops in'); assert.equal(await page.locator('.picnic .food').count(), 8);
    await until(page, () => /^\d+[hm]$/.test(document.querySelector('#rooms [data-room="today"] .rmark').textContent), 'nothing left: the tab says how long until the new games');
    // On the full blanket the visitor still answers where it can be read, and Share stays available.
    await page.click('.picnic .visitor'); assert.equal(await page.$eval('.picnic-line', l => { const r = l.getBoundingClientRect(); return r.width > 40 && r.height > 10 && l.textContent.length > 3; }), true, 'the answer is on the blanket');
    assert.equal(await page.isVisible('.picnic-share'), true, 'the answer leaves Share available');
    await page.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.shared = d.text; } }); }); await page.click('.picnic-share'); await until(page, () => window.shared, 'the picnic is shared');
    assert.match(await page.evaluate(() => window.shared), /^🧺 Pocket Picnic Party · .+\n🥧🍞🧀🍅🍓🍐🍪🧃 8\/8\nhttps?:\/\/\S+\/today\/\?src=friend\S*$/, 'foods and a link, no score');
    await page.reload(); await until(page, () => document.querySelectorAll('.picnic .food').length === 8, 'the picnic again'); assert.equal(await page.locator('.picnic .food.drop, .picnic .petal').count(), 0, 'nothing drops twice');
    // Nine dailies also fit the featured blanket, including the visitor's answer and Share.
    await page.evaluate(day => localStorage.setItem('grapevine-save', JSON.stringify({ v: 1, opened: 30, daily: { [day]: 3 } })), day);
    await page.evaluate(local => { const s = JSON.parse(localStorage.getItem('grapevine-save')); s.daily[local] = 3; localStorage.setItem('grapevine-save', JSON.stringify(s)); }, localDay());
    await page.reload(); await until(page, () => document.querySelectorAll('.picnic .food').length === 9, 'nine foods'); const held = page.viewportSize();
    const inside = () => page.evaluate(async () => {
      await Promise.allSettled(document.querySelector('.cloth').getAnimations({ subtree: true }).map(a => a.finished));
      const c = document.querySelector('.cloth').getBoundingClientRect();
      const fits = r => r.left >= c.left - 1 && r.top >= c.top - 1 && r.bottom <= c.bottom + 1 && r.right <= c.right + 1;
      return [document.documentElement.scrollHeight - innerHeight,
        [...document.querySelectorAll('.picnic a, .picnic button:not([hidden])')].every(e => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && fits(r); }),
        fits(document.querySelector('.picnic-line').getBoundingClientRect())];
    });
    const rows = selector => page.$$eval(selector, els => {
      const counts = new Map();
      for (const e of els) { const y = Math.round(e.getBoundingClientRect().top); counts.set(y, (counts.get(y) ?? 0) + 1); }
      return [...counts.values()];
    });
    for (const lang of ['en', 'tr']) {
      await page.goto(`${base}/today/?lang=${lang}`); await page.waitForSelector('#featured .food');
      for (const [width, height] of [[360, 660], [390, 664], [390, 844], [700, 660], [1280, 720], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        assert.deepEqual(await inside(), [0, true, true], `nine played at ${width} by ${height}, ${lang}`);
        assert.deepEqual(await rows('#dailies .go'), [3, 3, 3], `three full rows of dailies at ${width} by ${height}, ${lang}`);
        if (width === 1440) {
          assert.deepEqual(await rows('.foods .food'), [3, 3, 3], 'desktop food fills three rows of the cloth');
          assert.ok(await page.$$eval('.foods .food', fs => fs.every(f => { const r = f.getBoundingClientRect(); return r.width >= 84 && r.height >= 84 && r.width <= 110.1 && r.height <= 110.1; })), 'desktop dishes measure 84 to 110 px');
        }
        await page.click('.picnic .visitor');
        assert.deepEqual(await inside(), [0, true, true], `with the visitor's answer at ${width} by ${height}, ${lang}`);
      }
    }
    await page.evaluate(keys => keys.forEach(k => localStorage.removeItem(k)), [...Object.keys(everyDaily(day)), 'grapevine-save']);
    await page.unroute('**/lab-api/pulse');
    for (const count of [7, 8, 9]) {
      if (count === 8) await page.evaluate(() => localStorage.setItem('harvest-save', JSON.stringify({ stars: [1] })));
      if (count === 9) await page.evaluate(() => localStorage.setItem('grapevine-save', JSON.stringify({ opened: 26 })));
      for (const lang of ['en', 'tr']) {
        await page.goto(`${base}/today/?lang=${lang}`); await page.waitForSelector('#featured .dish');
        assert.deepEqual(await order(), DAILIES.map(d => d.slug));
        assert.equal(await page.locator('#dailies .locked').count(), 9 - count);
        assert.equal(await page.locator('#dailies .locked .brings').count(), 0);
        assert.deepEqual(await page.$$eval('#dailies .locked .lock', locks => locks.map(l => getComputedStyle(l).backgroundImage.includes('data:image/svg+xml'))), Array(9 - count).fill(true));
        assert.equal(await page.textContent('#rooms [data-room="today"] .rmark'), String(count));
        if (count === 7) {
          assert.equal(await page.textContent('.locked [data-slug="harvest"] .status'), lang === 'tr' ? 'Önce 1. günü geç' : 'Clear day 1 first');
          assert.equal(await page.getAttribute('.locked [data-slug="harvest"]', 'href'), '/harvest/' + (lang === 'tr' ? '?lang=tr' : ''));
          await until(page, () => window.todayState?.().pulse === 'on', 'the shared river score arrives');
          assert.match(await page.textContent(`${river} .river-stat`), lang === 'tr' ? /^Paylaşılan en iyi: / : /^Top shared: /);
        }
        assert.equal(await page.locator('#featured .dish').count(), count);
        assert.equal(await page.locator('#featured .food, #featured .visitor:not([hidden]), #featured .picnic-share:not([hidden])').count(), 0);
        assert.equal(await page.textContent('#dayDone'), lang === 'tr' ? `0/${count} tamamlandı` : `0 of ${count} done`);
        assert.equal(await page.textContent('.picnic-line'), lang === 'tr' ? 'Bir günlük oyunu kazan ya da puan al, tabağı dolsun.' : 'Win a daily or score in it to fill its plate.');
        for (const [width, height] of [[360, 660], [1440, 900]]) {
          await page.setViewportSize({ width, height });
          assert.deepEqual(await inside(), [0, true, true], `empty blanket with ${count} dishes, ${width} by ${height}, ${lang}`);
          assert.deepEqual(await rows('#dailies .go'), [3, 3, 3]);
        }
      }
    }
    await page.click('#featured .dish[data-slug="lantern"]');
    await page.waitForURL(url => url.pathname === '/lantern/' && url.searchParams.get('daily') === '1' && url.searchParams.get('lang') === 'tr');
    await page.setViewportSize(held);
    // Lantern's ?daily=1 opens Today's river on its start card (first-visitor review, 2026-11-30): nothing moves until Start.
    // Today's board answers one bot row and one person: the result card's par is the bot's score, named as a bot's.
    await page.route('**/lab-api/board/lantern-daily', route => route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rows: [{ n: 'Mira', s: 900 }, { n: 'Careful bot', s: 738, b: 1 }] }) }) : route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
    await page.goto(`${base}/lantern/?daily=1&lang=en`);
    await until(page, () => { const s = window.lanternState?.(); return s && s.screen === 'dayStart' && s.daily && s.endless; }, 'Today\'s river start card', 10000);
    assert.equal(new URL(page.url()).searchParams.get('daily'), '1', 'the address keeps ?daily=1');
    await page.waitForTimeout(600); assert.equal((await page.evaluate(() => window.lanternState())).playing, false, 'the river waits for Start');
    assert.match(await page.textContent('#dayStart'), /same river for everyone today/); assert.match(await page.textContent('#dayStartSteer'), /^Steer by /);
    await page.click('#dayStartGo');
    await until(page, () => { const s = window.lanternState(); return s.daily && s.endless && s.playing; }, 'Today\'s river is running');
    // A first run ever ends on the score, how it ended, Play again and the dare: no personal best, no embers line, no board question.
    await page.evaluate(() => { const s = window.lanternSim(); s.extra = 30; s.light = 0.0001; s.warm = 0; });
    await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the first daily run ends');
    assert.equal(await page.isVisible('#ask'), false, 'no board question on a first run'); assert.doesNotMatch(await page.textContent('#title'), /best/); assert.equal(await page.textContent('#sub'), '');
    assert.equal(await page.isVisible('#go'), true); assert.equal(await page.isVisible('#dareSend'), true);
    assert.match(await page.textContent('#line'), /Par 738 \(a bot's score\) · you reached \d+\.$/, 'the par is the best bot row, not the person above it');
    // The second run asks, in the words of today's table; Play again goes straight back on the river.
    await page.click('#go'); await until(page, () => window.lanternState().playing, 'play again skips the start card');
    await page.evaluate(() => { const s = window.lanternSim(); s.extra = 30; s.light = 0.0001; s.warm = 0; });
    await until(page, () => window.lanternState().screen === 'card' && !window.lanternState().playing, 'the second daily run ends');
    assert.equal(await page.isVisible('#ask'), true, 'the board question from the second run'); assert.match(await page.textContent('#askText'), /^Put today's river score on the board\? Later runs go up too/);
    await page.unroute("**/lab-api/board/lantern-daily");
  },
  async small(page, { base, until }) {
    const gameKeys = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => !/^(hub:|kit:|hf-lab-)/.test(k)).map(k => [k, localStorage.getItem(k)])));
    await page.goto(`${base}/notes/button.js`);
    await page.evaluate(seed => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v); localStorage.setItem('hf-lab-player', 'a'.repeat(32)); /* a game here has shown its notice: the room has none of its own */ }, smallSeed);
    await smallGo(page, until, base);
    const before = await gameKeys();
    let state = await smallState(page);
    assert.equal(state.lang, 'en');
    assert.deepEqual(await page.$eval('#home', a => [a.getAttribute('href'), a.textContent, a.getBoundingClientRect().height >= 44]), ['/', SITE_NAME.en, true], 'a way back to every game at the top (a visitor sent a link to this page has no other)');
    // The three views: one shows at a time, and a reload keeps it. With a friend holds the games two can play.
    const view = v => page.click(`#views [data-view="${v}"]`);
    assert.deepEqual([await page.isVisible('#all'), await page.isVisible('#tonight')], [true, false], 'opens on every game');
    await view('together'); const pairs = (await smallState(page)).links.filter(l => l.where === 'deck').map(l => l.slug);
    assert.ok(pairs.length >= 2 && pairs.length < SMALL.length && pairs.every(s => SMALL.find(g => g.slug === s).players.some(w => w === 'same-phone' || w === 'friend-link')), 'With a friend: only games for two');
    await view('tonight'); assert.deepEqual([await page.isVisible('#all'), await page.isVisible('#tonight')], [false, true]); await page.reload(); await until(page, () => window.smallState, 'again'); assert.equal(await page.isVisible('#tonight'), true, 'a reload keeps the view'); await view('all');
    assert.equal(await page.textContent('#music'), '♪ Music: on', 'the ♪ switch says it is music (owner, 2026-11-29) and is the device-wide Music switch (2026-12-07); phone.mjs \'small music\' checks that it plays');
    assert.equal(await page.textContent('#sound'), 'Sound: on', 'Sound, the master, beside it');
    assert.deepEqual(state.three, ['wild-pour', 'night-sand', 'thankful'], 'tonight is seeded by the day');
    assert.equal(state.pick, 'night-podwire', 'so is the pick');
    assert.deepEqual(state.three.map(slug => POCKET.find(game => game.slug === slug).kind), ['quick', 'think', 'calm'], 'one of each kind');
    assert.ok(!state.three.includes(state.pick), 'the pick is not one of tonight’s three');
    assert.deepEqual(state.links.filter(l => l.where === 'deck').map(l => l.slug).sort(), SMALL.map(game => game.slug).sort(), 'the deck has every small game');
    for (const { href } of state.links) {
      assert.match(href, /\?from=small$/, `${href} says it came from the home`);
      assert.ok(linkTarget(href), `${href} is a page in this checkout`);
    }
    // What the drafts left carries over.
    assert.doesNotMatch(await page.textContent('body'), /in a row|come back tomorrow|art arda/i, 'no streak and no come-back prompt on the home');
    assert.equal(await page.getAttribute('#stops li:nth-child(1)', 'class'), 'opened', 'a stop opened on a draft stays opened');
    assert.equal(await page.getAttribute('#stops li:nth-child(2)', 'class'), 'now', 'the next stop is the one to play');
    assert.equal(await page.textContent('.card.night-saltplate .mark'), 'Opened', 'a game opened from a draft is marked');
    assert.equal(await page.textContent('.card.night-bells .mark'), `1 / ${SMALL.find(game => game.slug === 'night-bells').of}`, 'a cleared level shows on the card, out of the game\'s 24 nights');
    assert.equal(SMALL.find(game => game.slug === 'night-bells').of, 24);
    // Both languages.
    const noSideways = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    assert.equal(await noSideways(), true, 'no sideways scroll in English');
    const title = await page.textContent('h1');
    await pickLang(page); await until(page, () => document.documentElement.lang === 'tr', 'Turkish');
    assert.notEqual(await page.textContent('h1'), title, 'the title is Turkish');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('[data-i18n]')].filter(el => !el.textContent.trim()).length), 0, 'every string filled in Turkish');
    assert.equal(await noSideways(), true, 'no sideways scroll in Turkish');
    await page.reload(); await until(page, () => window.smallState?.().lang === 'tr', 'Turkish is remembered');
    await pickLang(page); await until(page, () => document.documentElement.lang === 'en', 'English again');
    // A pinch still zooms this page of words (no maximum-scale); a double tap does not (touch-action on the deck's controls).
    assert.doesNotMatch(await page.getAttribute('meta[name="viewport"]', 'content'), /maximum-scale|user-scalable/, 'a pinch zooms the small games\' home');
    assert.equal(await page.$eval('.tile', b => getComputedStyle(b).touchAction), 'manipulation', 'a double tap on the picks does not zoom');
    // The script fills every word, so nothing is drawn before it: with the script late, nothing moves when it arrives.
    if (await page.evaluate(() => PerformanceObserver.supportedEntryTypes.includes('layout-shift'))) {
      await page.route('**/small/main.js', async route => { await new Promise(done => setTimeout(done, 600)); await route.continue(); });
      await page.reload(); await until(page, () => window.smallState, 'home script, late'); await page.waitForTimeout(500);
      const shift = await page.evaluate(() => new Promise(done => { let sum = 0; new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) sum += e.value; }).observe({ type: 'layout-shift', buffered: true }); setTimeout(() => done(sum), 300); }));
      assert.ok(shift < 0.02, `nothing moves when a late script draws the page (layout shift ${shift.toFixed(3)})`);
      await page.unroute('**/small/main.js');
    }
    // Taken before a game is opened: the games themselves write their own keys once they load.
    assert.deepEqual(await gameKeys(), before, 'the home wrote no game key');
    // The deck: opens on today's pick; the arrows move it; a side card's tap brings it to the middle and opens nothing.
    assert.equal(state.at, 0, 'the deck opens on today’s pick'); assert.ok(await page.isVisible('.card:first-child .pickTag'));
    await page.click('.tile[data-i="1"]'); await until(page, () => window.smallState().at === 1, 'a pick brings its card');
    await page.waitForTimeout(500);
    // The edge of the next card that shows at the right of the deck, tapped where it is (no scrolling into view first).
    await page.evaluate(() => document.getElementById('deck').scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
    const edge = await page.evaluate(() => { const d = document.getElementById('deck').getBoundingClientRect(), c = document.querySelector('.card[data-i="2"]').getBoundingClientRect(); return { x: Math.min(d.right, c.right) - 10, y: c.top + c.height * .8, seen: c.left < d.right }; });
    assert.ok(edge.seen, 'the next card shows at the edge of the deck');
    await page.touchscreen.tap(edge.x, edge.y); await until(page, () => window.smallState().at === 2, 'a side card comes to the middle');
    assert.equal(new URL(page.url()).pathname, '/small/', 'a side card’s tap opens nothing');
    await page.click('#surprise'); await until(page, () => window.smallState().at !== 2, 'surprise moves the deck', 4000);
    await page.waitForTimeout(700);
    const slug = await page.evaluate(() => document.querySelectorAll('.card')[window.smallState().at].classList[1]);
    await smallOpen(page, until, `.card.${slug} a.play`, slug);
    await until(page, s => document.querySelector(`.card.${s} .mark`).textContent !== 'New', 'the opened game is marked after back', 4000, slug);
    // Two quick taps on an arrow, the second while the deck still glides from the first: two cards on, and the deck
    // comes to rest on that card (a glide used to move `at` back to the card it was passing, and WebKit could drop the
    // second smooth scroll).
    await page.evaluate(() => document.getElementById('deck').scrollIntoView({ block: 'center' }));
    const twice = await page.evaluate(() => new Promise(done => {
      const from = window.smallState().at, way = from > 5 ? 'prev' : 'next';
      document.getElementById(way).click(); setTimeout(() => { document.getElementById(way).click(); done(from + (way === 'next' ? 2 : -2)); }, 60);
    }));
    await until(page, n => { const d = document.getElementById('deck'), c = document.querySelectorAll('.card')[n]; return window.smallState().at === n && Math.abs(d.scrollLeft - (c.offsetLeft - d.offsetLeft - (d.clientWidth - c.offsetWidth) / 2)) <= 2; }, 'two quick arrow taps land two cards on', 4000, twice);
    await page.waitForTimeout(400);
    assert.equal((await smallState(page)).at, twice, 'and stay there');
    // Tonight: play the other two stops.
    await view('tonight');
    for (const [i, stop] of [[2, 'night-sand'], [3, 'thankful']]) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await smallOpen(page, until, `li.now a.stop.${stop}`, stop);
      await until(page, n => document.querySelector(`#stops li:nth-child(${n})`).className === 'opened', 'the stop is marked after back', 4000, i);
    }
    await page.waitForSelector('.result');
    state = await smallState(page);
    assert.equal(state.signs, '○○○');
    assert.equal(await page.textContent('.result .big'), 'You played all three.');
    assert.doesNotMatch(await page.textContent('.result'), /in a row|Best|come back tomorrow/i, 'the result card shows no streak and no come-back prompt');
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('hub:c:streak'))).run, 3, 'the night record keeps its format');
    await until(page, () => window.smallState().picture, 'the share picture is made', 8000);
    const picture = await page.evaluate(() => window.smallPicture());
    assert.ok(picture.startsWith('data:image/png') && picture.length > 40000, `a share picture (${picture.length} bytes as text)`);
    const sent = () => page.context().labSent.filter(r => r.game === 'small');
    for (let i = 0; i < 60 && !sent().some(r => r.kind === 'run'); i++) await page.waitForTimeout(100);
    assert.ok(sent().some(r => r.kind === 'run' && JSON.stringify(r).includes('night-done')), 'the finished night is recorded under small');
    // Safari often restores the home from the back-forward cache; the page must read the saves again on pageshow.
    await page.evaluate(() => { const n = JSON.parse(localStorage.getItem('hub:c:night')); n.stops['night-sand'].before = -1; localStorage.setItem('hub:c:night', JSON.stringify(n)); });
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await until(page, () => document.querySelector('#stops li:nth-child(2) .lamp').textContent === '✦', 'a page restored from the cache redraws its marks');
    // Tonight's three are kept from the first stop opened; a catalogue update the same day (which reseeds the draw)
    // does not swap them (forgotten-features review F20). Stand in for a reseed by keeping three other games.
    assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('hub:small:three'))), { day: DAY, three: ['wild-pour', 'night-sand', 'thankful'] }, 'the first stop keeps tonight\'s three');
    const other = ['quick', 'think', 'calm'].map(kind => SMALL.find(game => game.kind === kind && !state.three.includes(game.slug) && game.slug !== 'night-podwire').slug);
    await page.evaluate(([day, three]) => localStorage.setItem('hub:small:three', JSON.stringify({ day, three })), [DAY, other]);
    await smallGo(page, until, base);
    assert.deepEqual((await smallState(page)).three, other, 'a kept three is shown, not the day\'s fresh draw');
    await page.evaluate(([day, three]) => localStorage.setItem('hub:small:three', JSON.stringify({ day, three })), [DAY, state.three]);
    // kit/home.js, as a wired game would use it. Opened without ?from=small: no link back, a link on to the all-games page.
    await page.goto(`${base}/kit/`);
    assert.deepEqual(await page.evaluate(async () => { const { home } = await import('/kit/home.js'); const d = document.createElement('div'); document.body.append(d); home(null, { back: [d] }); return [...d.children].map(a => `${a.className} ${a.getAttribute('href')}`); }), ['kit-home kit-home-hub /'], 'no back link when not opened from the home; More games to / instead');
    await page.goto(`${base}/kit/?from=small`);
    const back = await page.evaluate(async () => {
      const { home } = await import('/kit/home.js'); const d = document.createElement('div'); document.body.append(d);
      const ends = []; const rec = home({ end: (o) => ends.push(o), start() {}, event() {} }, { back: [d], slug: 'thankful' });
      rec.end('won', { n: 1 });
      home(null, { slug: 'wild-pour' }).end('won'); // tonight's first stop was opened on a draft, with no time
      return { href: d.querySelector('a.kit-home')?.getAttribute('href'), ends, results: JSON.parse(localStorage.getItem('hub:results')) };
    });
    assert.equal(back.href, '/small/', 'opened from the home: a link back');
    assert.deepEqual(back.ends, ['won'], 'the game’s own recorder still gets the end');
    assert.equal(back.results.thankful.wins, 1);
    await smallGo(page, until, base);
    assert.equal((await smallState(page)).signs, '○✦★', 'a win reported by a game shows on tonight’s three; a draft stop never counts a win');
    assert.equal(await page.textContent('.result .big'), 'You won 1 of 3.');
    // A new player's first night.
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('hub:')) localStorage.removeItem(k); });
    await smallGo(page, until, base); await view('tonight');
    // The way back from a real game page opened from the home: Pour adds it itself (kit/home.js, since 2026-11-25).
    await page.click('li.now a.stop.wild-pour'); await page.waitForURL(url => url.pathname === '/small/wild-pour/');
    await until(page, () => document.querySelector('#menu .card a.kit-home'), 'Pour shows its own way back');
    assert.equal(await page.evaluate(() => document.querySelectorAll('a.kit-home').length), 2, 'Pour has the way back on its menu and end cards, once each');
    assert.equal(await page.isVisible('#menu .card a.kit-home'), true, 'the back link shows on the game’s menu card');
    await page.locator('#menu .card').screenshot({ path: `/tmp/claude-small-games-home/${page.context().checkName}-back-link.png` }).catch(() => {});
    await page.tap('#menu .card a.kit-home');
    await page.waitForURL(url => url.pathname === '/small/'); await until(page, () => window.smallState, 'back on the home by the link');
    assert.equal(new URL(page.url()).searchParams.get('day'), DAY, 'the link went back in history (the home keeps its address and place)');
    assert.equal(await page.getAttribute('#stops li:nth-child(1)', 'class'), 'opened', 'the home shows the stop opened');
    await page.evaluate(() => sessionStorage.clear());
    for (const lang of ['en', 'tr']) {
      await page.setViewportSize({ width: 360, height: 660 });
      await smallGo(page, until, base, `?lang=${lang}&day=${DAY}&notice=b`);
      const pickRows = () => page.$$eval('#tiles button', buttons => {
        const rows = new Map();
        for (const button of buttons) { const y = Math.round(button.getBoundingClientRect().top); rows.set(y, (rows.get(y) ?? 0) + 1); }
        return [...rows.values()];
      });
      // Rows as even as the count allows, only the last one short: 24 games were 8, 8, 8 and 21 are 7, 7, 7.
      const even = wide => { const n = SMALL.length, cols = wide ?? Math.ceil(n / Math.ceil(n / 8)); return Array.from({ length: Math.ceil(n / cols) }, (_, i) => Math.min(cols, n - i * cols)); };
      assert.deepEqual(await pickRows(), even(), `${lang}: even rows at 360 px`); assert.ok(even().length <= 3, 'at most three rows on a phone');
      const pickIcons = await page.$$eval('#tiles button', buttons => buttons.map(b => [b.dataset.slug, b.querySelector('.pic img')?.getAttribute('src')]));
      assert.ok(pickIcons.every(([slug, src]) => src === iconUrl(slug)), 'the grid uses the shared game icons');
      assert.ok(await page.$$eval('#tiles button', buttons => buttons.every(button => {
        const { width, height } = button.getBoundingClientRect();
        return width >= 44 && height >= 44;
      })), `${lang}: all Pocket picks have 44 px targets`);
      assert.equal(await page.locator('.lab-notice, .lab-warning').count(), 0, `${lang}: the room shows no recording notice`);
      await page.setViewportSize({ width: 1440, height: 900 });
      assert.deepEqual(await pickRows(), even(6), `${lang}: rows of six beside the deck`);
      // The page places its card again on this resize, so the swipe waits for the event itself.
      await page.evaluate(() => { window.narrowed = new Promise(done => addEventListener('resize', () => { if (innerWidth === 390) done(); })); });
      await page.setViewportSize({ width: 390, height: 660 }); await page.evaluate(() => window.narrowed);
      await cardCopy(page, '#deck .card .line', SMALL.map(game => [game.slug, game.line[lang]]));
      // The room remembers its card, so the swipe to the second one starts from the first.
      await page.evaluate(() => { const deck = document.querySelector('#deck'); deck.scrollTo({ left: 0, behavior: 'auto' }); }); await until(page, () => window.smallState().at === 0 && document.querySelector('#deck').scrollLeft === 0, 'the first card');
      // A resize that moves no card (a phone's address bar) arrives during the swipe and must not pull it back.
      await page.evaluate(() => { setTimeout(() => dispatchEvent(new Event('resize')), 60); });
      await swipeCards(page, true);
      await page.evaluate(() => ['hub:small:at', 'hub:small:game:all'].forEach(k => sessionStorage.removeItem(k)));
    }
    const deal = n => page.evaluate(n => Array.from({ length: n }, () => {
      document.getElementById('surprise').click();
      const { order, at } = window.smallState();
      return order[at];
    }), n);
    const half = Math.floor(SMALL.length / 2), firstHalf = await deal(half);
    await page.reload(); await until(page, () => window.smallState, 'Pocket reloads halfway through the shuffle bag');
    assert.deepEqual(new Set([...firstHalf, ...await deal(SMALL.length - half)]), new Set(SMALL.map(game => game.slug)), 'Surprise me reaches every Pocket game once, including across a reload');

    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await smallGo(page, until, base, `?lang=en&day=${DAY}&g=ring`);
    // The first resize after loading, with no card moved, during a swipe.
    await page.evaluate(() => { const deck = document.querySelector('#deck'); deck.scrollTo({ left: deck.children[3].offsetLeft - deck.children[0].offsetLeft, behavior: 'auto' }); dispatchEvent(new Event('resize')); });
    await until(page, () => window.smallState().at === 3, 'a resize that moves no card leaves the swiped card'); await page.evaluate(() => document.querySelector('#tiles [data-slug="ring"]').click()); await page.waitForTimeout(700);
    const ring = '#tiles [data-slug="ring"]';
    await smallOpen(page, until, '.card.ring a.play', 'ring');
    assert.equal(await page.textContent('.card.ring .mark'), 'Opened');
    assert.equal(await page.locator(`${ring}.lit`).count(), 0, 'opening a game leaves the sticker unearned');
    assert.equal(await page.textContent('#toast'), '');
    await page.click('.card.ring a.play'); await page.waitForURL(url => url.pathname === '/small/ring/');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => localStorage.setItem('hub:results', JSON.stringify({ ring: { runs: 1, wins: 1, last: 'won', at: Date.now() } })));
    await page.goBack(); await until(page, () => window.smallState, 'Pocket after the finished run');
    assert.equal(await page.locator(`${ring}.lit`).count(), 1);
    assert.match(await page.textContent('#toast'), /^New sticker!/);
  },
};
// A game's address comes from the catalogue: most are /small/<slug>/, the ten of 2026-11-29 are /<slug>/.
export const smallPath = slug => POCKET.find(game => game.slug === slug).href;
async function smallOpen(page, until, selector, slug) {
  await page.click(selector);
  await page.waitForURL(url => url.pathname === smallPath(slug));
  await page.goBack(); await until(page, () => window.smallState, 'back on the home');
}
