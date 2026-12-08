import assert from 'node:assert/strict';
import { checkDay } from './clock.mjs';

const json = JSON.stringify;
// The UTC day these pages see: their Date is pinned to the run's clock (clock.mjs, `clock: true` below).
const utcDay = checkDay;

// These saves exercise the formats already read by each page. Sharing remains off.
const saves = {
  face: { v: 1, best: 300, runs: 3, stars: [2, 1, 0, 0], sound: true },
  faceBooth: { v: 1, best: 2400, runs: 2, bestStreak: 6, photos: 40 },
  pour: { v: 1, stars: [0, 0, 0, 0, 0, 0, 0, 0], sound: true, tries: 3 },
  bells: { v: 1, stars: [2, 0, 0, 0, 0, 0, 0, 0], best: 120, sound: true, tries: 3, look: 'moon' },
  channels: { unlocked: 3, completed: false, sound: true },
  podwire: { v: 1, next: 2, complete: false, sound: true },
  rubbing: { level: 2, unlocked: 2, sound: true, ink: 'red' },
};

function pageEntry(key, value, hintKey, rest, secondary = {}) {
  const legacy = { [key]: json(value), ...secondary };
  const { hint, ...entry } = rest;
  return { seeds: { ...legacy, [hintKey]: '1' }, saveKey: key, ...entry,
    hint: { key: hintKey, delay: 3000, legacy, ...hint } };
}
function dragTouch(before, moved, points = [[150, 430], [195, 430]]) {
  return async (page, { finger, until }) => {
    const value = await page.evaluate(before);
    await finger(page, '#c', [['pointerdown', ...points[0]], ['pointermove', ...points[1]]]);
    await until(page, moved, 'touch changes game input', 4000, value);
    await finger(page, '#c', [['pointerup', ...points[1]]]);
  };
}
async function ringBell(page, { until }) {
  const count = await page.evaluate(() => {
    const { hits, misses } = window.bellsState();
    return hits + misses;
  });
  await page.tap('#pad0');
  await until(page, n => {
    const { hits, misses } = window.bellsState();
    return hits + misses === n + 1;
  }, 'one touch strikes the bell', 4000, count);
}


async function digChannel(page, { finger, until }) {
  const { remaining, cell, start, bank } = await page.evaluate(() => {
    const { state, geometry } = window.channelView();
    const bounds = document.querySelector('#garden').getBoundingClientRect();
    const point = id => [
      bounds.left + geometry.x + (id % state.cols + .5) * geometry.size,
      bounds.top + geometry.y + (Math.floor(id / state.cols) + .5) * geometry.size,
    ];
    // Both the seeded campaign garden and every daily keep this downhill bank diggable.
    const furrow = state.source + state.cols;
    const cell = furrow + state.cols;
    return { remaining: state.remaining, cell, start: point(furrow), bank: point(cell) };
  });
  await finger(page, '#garden', [['pointerdown', ...start], ['pointermove', ...bank], ['pointerup', ...bank]]);
  await until(page, ({ remaining, cell }) => {
    const { state } = window.channelView();
    return state.remaining === remaining - 1 && state.cells[cell].dug;
  }, 'one touch digs the adjacent bank', 4000, { remaining, cell });
}

async function guideDog(page, { finger, until }) {
  const { left, top, width, height } = await page.locator('#field').evaluate(el => el.getBoundingClientRect().toJSON());
  const x = left + width * .5, y = top + height * .7;
  const before = await page.evaluate(() => window.flockState().game.dog);
  await finger(page, '#field', [['pointerdown', x, y], ['pointermove', x, y - height * .1]]);
  await until(page, ({ x, y }) => {
    const { game, pressed } = window.flockState();
    return game.started && pressed && Math.hypot(game.dog.x - x, game.dog.y - y) >= 1;
  }, 'held touch moves the sheepdog', 4000, before);
  await finger(page, '#field', [['pointerup', x, y - height * .1]]);
}

export async function pointerDrag(page, start, end, { beforeMove, afterMove, flick = false } = {}) {
  const chromium = page.context().browser().browserType().name() === 'chromium';
  const session = chromium ? await page.context().newCDPSession(page) : null;
  // Timestamp the fast gesture so protocol round trips cannot turn it into a slow drag.
  const startTime = flick ? Date.now() / 1000 : null;
  const touch = (type, touchPoints, seconds) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints, timestamp: startTime === null ? undefined : startTime + seconds,
  });
  try {
    // These controls use native pointer capture. WebKit exposes only single-touch taps.
    if (session) await touch('touchStart', [start], 0);
    else { await page.mouse.move(start.x, start.y); await page.mouse.down(); }
    if (beforeMove) await beforeMove();
    if (session) await touch('touchMove', [end], .04);
    else await page.mouse.move(end.x, end.y, { steps: flick ? 1 : 4 });
    if (afterMove) await afterMove();
  } finally {
    if (session) {
      try { await touch('touchEnd', [], .08); } finally { await session.detach(); }
    } else await page.mouse.up();
  }
}

async function pluckWire(page, { until }, depth = 12) {
  const { zones, plucks } = await page.evaluate(() => window.podwireView());
  const [low, high] = zones[0];
  const { left, top, width, height } = await page.locator('#board').evaluate(el => el.getBoundingClientRect().toJSON());
  const x = left + width * (low + high) / 720, y = top + height * 250 / 380;
  await pointerDrag(page, { x, y }, { x, y: y + height * depth / 380 }, {
    beforeMove: () => until(page, () => window.podwireView().grip !== null, 'pointer grips the wire'),
  });
  await until(page, n => window.podwireView().plucks === n + 1, 'releasing the wire plucks it', 4000, plucks);
}

async function openFirstPod(page, checks) {
  await checks.until(page, () => window.podwireView?.().screen === 'play', 'first plate is ready');
  if (await page.evaluate(() => window.podwireView().level) !== 1) return;
  await pluckWire(page, checks, 83);
  await checks.until(page, () => window.podwireView().screen === 'won', 'first pod opens');
}



async function turnPrism(page, { until }) {
  const { x, y, width, height } = await page.locator('#angle').boundingBox();
  const previous = await page.evaluate(() => window.splitlightState().position);
  await page.touchscreen.tap(x + width * .12, y + height / 2);
  await until(page, position => {
    const s = window.splitlightState();
    return s.started && s.position !== position && s.elapsed > 0;
  }, 'touch turns the prism and starts exposure', 8000, previous);
}

export async function fieldPoint(page, width, height) {
  const box = await page.locator('#field').boundingBox();
  return (x, y) => ({ x: box.x + x * box.width / width, y: box.y + y * box.height / height });
}

async function hintPoint(knob) {
  return knob.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    const point = { x: x + width / 2, y: y + height / 2 };
    if (document.elementFromPoint(point.x, point.y)?.id !== 'field') throw new Error('hint is not over the field');
    return point;
  });
}

async function rubPlate(page, { until, knob }) {
  const at = await fieldPoint(page, 240, 280);
  const start = knob ? await hintPoint(knob) : at(20, 140);
  const end = at(220, 140);
  const { coverage, distance } = await page.evaluate(() => window.rubbingState());
  await pointerDrag(page, start, end);
  await until(page, before => {
    const s = window.rubbingState();
    return s.distance > before.distance && s.coverage > before.coverage;
  }, 'stroke transfers pigment', 8000, { coverage, distance });
}

// On Linux Chromium the first touch tap after a scripted touch drag can arrive without its click (reproduced in the
// Playwright image: the same tap lands when repeated). Tap again once if the control did not respond; two silent
// taps still fail the check.
async function tapUntil(page, selector, done, what, until) {
  await page.tap(selector);
  try { await until(page, done, what, 1500); } catch { await page.tap(selector); await until(page, done, what); }
}

async function drawBattleTrail(page, { until }) {
  const [start, end] = await page.evaluate(() => {
    const { point } = window.battleState();
    return [point(7, 18), point(2, 11)];
  });
  await pointerDrag(page, start, end);
  await until(page, () => {
    const s = window.battleState();
    return s.trail.length >= 2 && s.marching > 0;
  }, 'a stroke dispatches ants along its trail');
}

const splitlightLegacy = { 'night-splitlight:plate': '2', 'night-splitlight:sound': 'on' };

export const labPages = {
  'small/wild2-face-shift': pageEntry('wild2-face-shift:save', saves.face, 'wild2-face-shift:hint', {
    zoom: '#c', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    // Opens on the first sitter (2026-11-26); the run starts with the first touch on the face.
    clock: true, startsOnBoard: true, menu: '#toMenu', sound: '#sound',
    state: () => { const s = window.faceShiftState?.(); return s && { screen: s.mode, paused: s.mode === 'paused', t: s.state?.elapsed ?? 0 }; },
    verify: () => { const s = window.faceShiftState(); return { saved: s.saved, booth: s.booth, daily: s.daily, line: document.querySelector('#dailyLine').textContent }; },
    expect: { saved: saves.face, booth: saves.faceBooth, daily: { v: 1, day: utcDay, best: 412 }, line: 'Today: best 412' },
    touch: dragTouch(() => window.faceShiftState().state.x, n => window.faceShiftState().state.x > n),
    hint: { delay: 1600, play: '#c', timing: { board: true }, before: () => window.faceShiftState().state.x, moved: n => window.faceShiftState().state.x > n },
  }, { 'wild2-face-shift:booth': json(saves.faceBooth), 'wild2-face-shift:daily': json({ v: 1, day: utcDay, best: 412 }) }),
  'small/wild-pour': pageEntry('wild-pour:save', saves.pour, 'wild-pour:hint', {
    zoom: '#c', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    clock: true, menu: '#quit', sound: '#sound2', changed: { 'wild-pour:save': { tries: 1 } },
    state: () => { const s = window.pourState?.(); return s && { ...s, paused: !!s.paused }; },
    verify: () => ({ stars: window.pourState().saved, tries: JSON.parse(localStorage.getItem('wild-pour:save')).tries, sound: document.querySelector('#sound1').textContent, daily: document.querySelector('#dailyBest').textContent }),
    expect: { stars: saves.pour.stars, tries: 3, sound: 'Sound: on', daily: `${utcDay} UTC · Best on this device: 1 from the line · 2 spilled` },
    touch: dragTouch(() => window.pourState().angle, n => window.pourState().angle > n + .02, [[140, 430], [200, 430]]),
    // The hint ('tip') goes only when the player's own pour lets a drop go: press where it shows, slide and hold (2026-12-08).
    hint: { before: () => window.pourState().angle, moved: n => window.pourState().angle > n + .02,
      input: async (page, { until, knob }) => {
        const { x, y, W } = await knob.evaluate(el => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, W: innerWidth }; });
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 0.8 * Math.max(120, Math.min(W, 520) * 0.55), y, { steps: 8 });
        await until(page, () => window.pourState().inJug < 80, 'hint: a held slide pours', 8000);
        await page.mouse.up();
      } },
  }, { 'wild-pour:daily': json({ v: 1, day: utcDay, off: 1, spilled: 2 }) }),
  'small/night-bells': pageEntry('night-bells:save', saves.bells, 'night-bells:hint', {
    zoom: '#c, .pad', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    menu: '#quit', sound: '#sound2', changed: { 'night-bells:save': { tries: 1 } },
    state: () => { const s = window.bellsState?.(); return s && { screen: s.screen, t: s.t }; },
    verify: () => ({ save: window.bellsState().saved, play: document.querySelector('#play').ariaLabel }),
    expect: { save: saves.bells, play: 'Play level 2' },
    touch: ringBell,
    hint: { delay: 1600, timing: { start: '#play' }, input: ringBell },
    // The menu's belfry stays above the card (2026-12-01: on a Pixel 7, 412 x 915, a bell sat on the eyebrow and the frame
    // crossed the "9-16" tab): at 320, 390 and 412 wide, in English and Turkish, every bell hangs above the card's first line.
    async after(page, { until, base }) {
      const size = page.viewportSize();
      let drawn = 0;
      for (const [width, height] of [[320, 568], [320, 640], [390, 844], [412, 915], [430, 932]]) for (const lang of ['en', 'tr']) {
        await page.setViewportSize({ width, height });
        await page.goto(`${base}/small/night-bells/?lang=${lang}&hint=0`); await until(page, () => window.bellsState?.().screen === 'menu', 'the menu');
        await page.waitForTimeout(300);
        const { lowest, cardTop, belfry, bells } = await page.evaluate(() => {
          const first = [...document.querySelectorAll('#menu .card > *')].find(e => e.offsetHeight), st = window.bellsState();
          return { lowest: Math.max(0, ...st.positions.map(p => p.lowest)), bells: st.positions.length, cardTop: first.getBoundingClientRect().top, belfry: st.belfry };
        });
        const at = `${width} x ${height} ${lang}`;
        // A phone whose card leaves too little sky draws no belfry on the menu: then no bells either.
        if (!belfry) { assert.equal(bells, 0, `${at}: no belfry, no bells`); continue; }
        drawn++;
        assert.ok(bells > 0 && lowest < cardTop - 8, `${at}: the bells (lowest ${Math.round(lowest)}) hang above the menu's words (${Math.round(cardTop)})`);
        assert.ok(belfry.base + 8 < cardTop, `${at}: the belfry's frame (to ${Math.round(belfry.base + 8)}) ends above the menu's words (${Math.round(cardTop)})`);
      }
      assert.ok(drawn >= 4, `the belfry is drawn on most of these phones (${drawn})`);
      await page.setViewportSize(size);
    },
  }),
  'small/night-channels': pageEntry('night-channels:save', saves.channels, 'night-channels:hint', {
    zoom: '#garden', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    startsOnBoard: true, menu: '#gardens', sound: '#sound',
    state: () => { const s = window.channelView?.(); return s && { screen: s.screen === 'selection' ? 'menu' : s.screen, t: s.state.ticks }; },
    verify: () => {
      const s = window.channelView();
      return { level: s.level, unlocked: s.unlocked, sound: document.querySelector('#sound').getAttribute('aria-pressed') };
    },
    expect: { level: 3, unlocked: 3, sound: 'true' },
    touch: digChannel,
    hint: { delay: 4000, play: '#openList', timing: { start: '#pickDaily' }, input: digChannel,
      start: async page => { await page.click('#openList'); await page.click('#pickDaily'); } },
  }),
  'small/night-podwire': pageEntry('night-podwire:progress', saves.podwire, 'night-podwire:next-hint', {
    zoom: '#board', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    startsOnBoard: true, sound: '#sound',
    state: () => { const s = window.podwireView?.(); return s && { screen: s.screen, t: s.time }; },
    verify: () => {
      const s = window.podwireView();
      return { level: s.level, sound: s.sound, completed: document.querySelectorAll('#marks .done').length };
    },
    expect: { level: 2, sound: true, completed: 1 },
    touch: pluckWire,
    hint: { delay: 5500, play: '#board', timing: { result: '#won.on' }, start: openFirstPod,
      input: async (page, { until }) => {
        await page.tap('#next');
        await until(page, () => window.podwireView().level === 2 && window.podwireView().screen === 'play', 'Next opens the second plate');
      } },
  }),
  'small/night-rubbing': pageEntry('night-rubbing:save', saves.rubbing, 'night-rubbing:hint', {
    zoom: '#field', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    startsOnBoard: true, sound: '#sound', resumeTouch: true,
    state: () => {
      const s = window.rubbingState?.();
      return s && { screen: s.screen, t: s.distance };
    },
    verify: () => {
      const { level, unlocked, sound } = window.rubbingState();
      return { level, unlocked, sound, ink: document.querySelector('#ink').textContent };
    },
    expect: { level: 2, unlocked: 2, sound: true, ink: 'Red chalk' },
    verifyPaused: async (page, { finger }) => {
      const at = await fieldPoint(page, 240, 280);
      const start = at(20, 170), end = at(220, 170);
      const before = await page.evaluate(() => window.rubbingState());
      await finger(page, '#field', [['pointerdown', start.x, start.y], ['pointermove', end.x, end.y], ['pointerup', end.x, end.y]]);
      assert.deepEqual(await page.evaluate(() => window.rubbingState()), before, 'a paused stroke changes no pigment or distance');
    },
    touch: rubPlate,
    hint: { delay: 2200, play: '#field', timing: { board: true }, input: rubPlate },
  }),
  'small/night-splitlight': {
    zoom: '#field', // menus zoom, the play surface does not (kit/zoom.js playZoom)
    startsOnBoard: true, sound: '#sound', soundKey: 'night-splitlight:sound', soundOff: 'off',
    // :best, :daily, :done and :parts were added on 2026-11-24 with the 18-plate bench; they are seeded so a save that
    // has them must survive too.
    seeds: { ...splitlightLegacy, 'night-splitlight:hint': '1', 'night-splitlight:best': '{"1":1}', 'night-splitlight:parts': '1',
      'night-splitlight:daily': '{"day":"2026-11-23","turns":3,"par":2,"seconds":9.5}' },
    state: () => {
      const s = window.splitlightState?.();
      return s && { screen: s.screen, t: s.elapsed };
    },
    verify: () => {
      const { level, sound } = window.splitlightState();
      const today = document.querySelector('#daily').getBoundingClientRect();
      return { level, sound, plate: document.querySelector('#plate').textContent, best: localStorage.getItem('night-splitlight:best'),
        todayButton: today.width >= 44 && today.height >= 44 && today.right <= innerWidth };
    },
    // 'Plate 02 / 06' until 2026-11-24, when the page grew to 18 plates (deliberate; see the page's NOTES).
    expect: { level: 2, sound: true, plate: 'Plate 02 / 18', best: '{"1":1}', todayButton: true },
    touch: turnPrism,
    hint: { key: 'night-splitlight:hint', delay: 2200, play: '#angle', timing: { board: true },
      input: turnPrism, legacy: splitlightLegacy },
  },
};
