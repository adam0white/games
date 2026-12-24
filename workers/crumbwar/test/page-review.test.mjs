// Exercise the page's actual listeners, predictor and wire messages with a stopped frame clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import * as C from '../public/crumbwar/shared/config.js';
import * as P from '../public/crumbwar/shared/proto.js';
import * as net from '../src/net.mjs';
import { createWorld, addAnt, removeAnt, step } from '../src/sim.mjs';
import { MODES } from '../public/crumbwar/shared/modes.js';
import { tables } from '../public/crumbwar/words.js';
import { ROOM_FULL_CODE, UPDATE_CODE } from '../public/crumbwar/shared/version.js';

async function page(t, mode = 'classic', recorder, { search = '', coarse = true, join = true, saved = {}, session = new Map(), storageBlocked = false, settingsPending = false, sharing = {}, width = 320, height = 568, dpr = 1, reducedMotion = false, homeModule } = {}) {
  const win = new EventTarget(), doc = new EventTarget(), elements = [];
  const path = mode === 'classic' ? '' : mode + '/';
  const url = new URL('http://local/crumbwar/' + path + search);
  const painted = [], maps = [];
  let transform = [1, 0, 0, 1, 0, 0];
  const drawing = new Proxy({
    setTransform(...m) { transform = m; },
    fillRect(x, y, width, height) {
      if (this.fillStyle === '#34291f') maps.push({ x: x / dpr, y: y / dpr, width: width / dpr, height: height / dpr });
    },
    measureText(value) { return { width: value.length * parseFloat(this.font.match(/[\d.]+(?=px)/)?.[0] || 12) * 0.6 }; },
    fillText(value, x, y) {
      painted.push({ value, x: x * transform[0] + transform[4], y: y * transform[3] + transform[5], width: this.measureText(value).width * transform[0] });
    },
  }, { get(ctx, key) { return ctx[key] ?? (() => {}); } });
  class Element extends EventTarget {
    attributes = new Map();
    dataset = {};
    style = {};
    classList = { add() {}, remove() {}, toggle() {} };
    parentElement = { setAttribute() {} };
    textContent = '';
    children = [];
    set innerHTML(markup) { readElements(markup); }
    after(element) { this.nextElementSibling = element; }
    replaceChildren(...children) { this.children = children; this.textContent = children.map(e => e.textContent ?? e).join(''); }
    getBoundingClientRect() { return { top: 0, bottom: 10, height: 10 }; }
    getContext() { return drawing; }
    querySelector(selector) { return recorder && selector === '.lab-notice' ? this : null; }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    removeAttribute(name) { this.attributes.delete(name); if (name === 'id') this.id = ''; }
  }
  // Bind the client to the controls its HTML actually declares, including generated mode cards.
  const datasetKey = name => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());
  function readElements(markup) {
    for (const tag of markup.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)) {
      const el = new Element();
      for (const attr of tag[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
        const [, name, value = ''] = attr;
        el.setAttribute(name, value);
        if (name === 'id') el.id = value;
        if (name === 'class') el.className = value;
        if (name === 'href') el.href = new URL(value, url).href;
        if (name === 'hidden') el.hidden = true;
        if (name.startsWith('data-')) el.dataset[datasetKey(name.slice(5))] = value;
      }
      elements.push(el);
    }
  }
  readElements(readFileSync(new URL('../public/crumbwar/' + path + 'index.html', import.meta.url), 'utf8'));
  doc.getElementById = id => elements.find(el => el.id === id) ?? null;
  doc.createElement = () => new Element();
  doc.documentElement = {}; doc.body = new Element();
  doc.querySelector = selector => doc.querySelectorAll(selector)[0] ?? null;
  doc.querySelectorAll = selector => {
    if (selector.startsWith('.')) return elements.filter(el => el.className?.split(' ').includes(selector.slice(1)));
    const attribute = /^\[data-([\w-]+)(?:="([^"]*)")?\]$/.exec(selector);
    if (!attribute) return [];
    const key = datasetKey(attribute[1]);
    return elements.filter(el => Object.hasOwn(el.dataset, key) && (attribute[2] === undefined || el.dataset[key] === attribute[2]));
  };
  const sockets = [], timers = new Map(), intervals = new Map();
  let frame;
  class Socket {
    readyState = 1;
    sent = [];
    constructor(url) { this.url = new URL(url); sockets.push(this); }
    close() { this.readyState = 3; }
    send(bytes) { this.sent.push(bytes); }
    receive(bytes) { this.onmessage({ data: bytes.buffer }); }
  }
  const store = new Map(Object.entries(saved));
  let releaseSettings;
  const globals = {
    window: win, document: doc, navigator: { language: 'en', ...sharing }, crumbwarTestRecorder: recorder, location: url,
    history: { replaceState(_state, _title, newUrl) { url.href = newUrl.href; } },
    localStorage: storageBlocked ? null : { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) },
    sessionStorage: storageBlocked ? null : { getItem: key => session.get(key) ?? null, setItem: (key, value) => session.set(key, String(value)), removeItem: key => session.delete(key) },
    matchMedia: query => ({ matches: query.includes('reduced-motion') ? reducedMotion : query.includes('coarse') ? coarse : !coarse }),
    crumbwarHintProbe: (_canvas, options) => { win.hint = options; },
    innerWidth: width, innerHeight: height, devicePixelRatio: dpr,
    addEventListener: win.addEventListener.bind(win), WebSocket: Socket,
    requestAnimationFrame: cb => { frame = cb; },
    setTimeout: (cb, delay) => timers.set(delay, cb),
    setInterval: (cb, delay) => intervals.set(delay, cb),
  };
  if (settingsPending) globals.crumbwarSettingsGate = new Promise(resolve => { releaseSettings = resolve; });
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => { if (old) Object.defineProperty(globalThis, key, old); else delete globalThis[key]; });
  }
  const hooks = registerHooks({ resolve(spec, ctx, next) {
    if (homeModule && ['/kit/home.js', '../kit/home.js'].includes(spec)) return homeModule();
    if (settingsPending && spec === '/kit/settings.js') return { shortCircuit: true,
      url: 'data:text/javascript,await globalThis.crumbwarSettingsGate; throw new Error("settings unavailable")' };
    if (['/kit/i18n.js', '/kit/settings.js', '/kit/room.js', '/kit/home.js'].includes(spec)) return next(new URL('../../../experiments' + spec, import.meta.url).href, ctx);
    if (spec === '/kit/hint.js') return { shortCircuit: true, url: 'data:text/javascript,export const hint = (...args) => globalThis.crumbwarHintProbe(...args)' };
    if (recorder && spec === '/kit/lab.js') return { shortCircuit: true, url: 'data:text/javascript,export const lab = () => globalThis.crumbwarTestRecorder' };
    if (spec.startsWith('/crumbwar/')) return next(new URL('../public' + spec, import.meta.url).href, ctx);
    return next(spec, ctx);
  } });
  t.after(() => hooks.deregister());
  await import('../public/crumbwar/client.js?test=' + encodeURIComponent(t.fullName));
  await new Promise(resolve => setImmediate(resolve));
  const w = createWorld(3, mode), ant = addAnt(w, 0, false, 2, 3);
  const welcome = (roomMode = mode, inBreak = false) => sockets.at(-1).receive(net.welcome(ant, w.tick, 0, 1, 'enam-0', roomMode, inBreak));
  if (join) { doc.getElementById('play').dispatchEvent(new Event('click')); welcome(); }
  return { win, doc, links: doc.querySelectorAll('[data-mode-link]'), painted, maps, sockets, frame: now => frame(now), w, ant, timers, intervals, welcome, store, url, releaseSettings };
}

test('Crumbwar reports play only after accepting a room, and storage failure leaves it joined', async t => {
  for (const [label, options] of [
    ['player', {}], ['agent link', { search: '?labRunSource=agent' }],
    ['automated browser', { sharing: { webdriver: true } }], ['blocked storage', { storageBlocked: true }],
  ]) await t.test(label, async t => {
    const { doc, store, welcome } = await page(t, 'classic', null, { join: false, ...options });
    assert.equal(store.has('hub:results'), false);
    doc.getElementById('play').dispatchEvent(new Event('click'));
    assert.equal(store.has('hub:results'), false, 'still looking for a room');
    welcome('feast');
    assert.equal(store.has('hub:results'), false, 'the wrong mode was refused');
    welcome();
    assert.equal(doc.getElementById('hud').hidden, false);
    await Promise.resolve();
    if (label === 'player') {
      const result = JSON.parse(store.get('hub:results')).crumbwar;
      assert.deepEqual(result, { runs: 0, wins: 0, wonAt: 0, last: 'started', at: result.at });
      assert.ok(result.at > 0);
    } else assert.equal(store.has('hub:results'), false);
  });
});

test('Crumbwar joins and steers with home.js missing or older', async t => {
  for (const label of ['missing file', 'missing export']) await t.test(label, async t => {
    let imports = 0;
    const homeModule = () => {
      imports++;
      if (label === 'missing file') throw new Error('home.js unavailable');
      return { shortCircuit: true, url: 'data:text/javascript,export const home = () => {}' };
    };
    const { doc, win, sockets: [ws], w, ant, frame, store } = await page(t, 'classic', null, { homeModule });
    ws.receive(net.snapshot(w, ant, net.newView(), 0));
    win.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowRight' }));
    frame(50);
    assert.equal(doc.getElementById('hud').hidden, false);
    assert.equal(ws.sent.at(-1)[4] & 1, 1, 'input reaches the socket');
    assert.equal(store.has('hub:results'), false);
    assert.equal(imports, 1);
  });
});

test('Crumbwar enters play before home.js loads and saves the original start time', async t => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  Object.defineProperty(globalThis, 'crumbwarHomeGate', { value: gate, configurable: true });
  t.after(() => { release(); delete globalThis.crumbwarHomeGate; });
  const path = new URL('../../../experiments/kit/home.js', import.meta.url).href;
  const url = 'data:text/javascript,' + encodeURIComponent(`await globalThis.crumbwarHomeGate; export { homePlay } from ${JSON.stringify(path)};`);
  const { doc, store } = await page(t, 'classic', null, { homeModule: () => ({ shortCircuit: true, url }) });
  assert.equal(doc.getElementById('hud').hidden, false);
  assert.equal(store.has('hub:results'), false);
  now = 2000;
  release();
  await import(url);
  await Promise.resolve();
  assert.equal(JSON.parse(store.get('hub:results')).crumbwar.at, 1000);
});

test('Crumbwar records each active round once, including after joining during a break', async t => {
  for (const [label, options] of [
    ['player', {}], ['agent link', { search: '?labRunSource=agent' }], ['automated browser', { sharing: { webdriver: true } }],
  ]) await t.test(label, async t => {
    const { doc, store, sockets, welcome, timers, w, ant } = await page(t, 'classic', null, { join: false, ...options });
    let now = 1000;
    t.mock.method(Date, 'now', () => now);
    const at = () => JSON.parse(store.get('hub:results') ?? '{}').crumbwar?.at;
    doc.getElementById('play').dispatchEvent(new Event('click'));
    welcome('classic', true);
    w.breakUntil = 20;
    sockets[0].receive(net.scores(w, [ant], ant, 1, 0));
    doc.getElementById('again').dispatchEvent(new Event('click'));
    await Promise.resolve();
    assert.equal(at(), undefined, 'a break and the Next round button do not count as play');

    now = 2000;
    sockets[0].receive(net.event(3, 0, 0, 0));
    await Promise.resolve();
    assert.equal(at(), label === 'player' ? 2000 : undefined);

    now = 3000;
    sockets[0].receive(net.event(3, 0, 0, 0));
    sockets[0].onclose({ code: 1006 });
    timers.get(400)();
    welcome();
    await Promise.resolve();
    assert.equal(at(), label === 'player' ? 2000 : undefined, 'duplicate start and same-round resume do not write');

    now = 4000;
    sockets[1].receive(net.event(2, 0, 0, 0));
    sockets[1].receive(net.event(3, 0, 0, 0));
    await Promise.resolve();
    assert.equal(at(), label === 'player' ? 4000 : undefined, 'still seated for another round');

    now = 5000;
    sockets[1].receive(net.event(2, 0, 0, 0));
    sockets[1].onclose({ code: 1006 });
    timers.get(400)();
    welcome();
    await Promise.resolve();
    assert.equal(at(), label === 'player' ? 5000 : undefined, 'an active welcome can confirm a round that started during reconnect');
  });
});

test('the invite sits above the drawn minimap and bottom controls', async t => {
  const css = readFileSync(new URL('../public/crumbwar/style.css', import.meta.url), 'utf8');
  const inviteRules = [...css.matchAll(/#hud > #room-invite\s*\{([^}]+)\}/g)];
  const sprint = /#hud > #sprint \{[^}]*bottom: calc\((\d+)px[^;]+; width: \d+px; height: (\d+)px;[^}]*border: (\d+)px/.exec(css);
  for (const [width, height] of [[360, 640], [390, 844], [1440, 900]]) {
    for (const coarse of [false, true]) await t.test(`${width}x${height} ${coarse ? 'touch' : 'mouse'}`, async t => {
      const { maps, frame, sockets: [ws], w, ant } = await page(t, 'classic', null, { width, height, coarse, dpr: coarse ? 2 : 1 });
      ws.receive(net.snapshot(w, ant, net.newView(), 0));
      frame(performance.now());
      assert.equal(maps.length, 1);
      const rule = inviteRules[coarse ? 0 : 1][1];
      const [, vmin = 0, pixels] = /bottom: calc\((?:(\d+)vmin \+ )?(\d+)px \+ env\(safe-area-inset-bottom\)\)/.exec(rule);
      const bottom = Number(pixels) + Number(vmin) * Math.min(width, height) / 100;
      assert.ok(height - bottom + 8 <= maps[0].y, 'at least 8 CSS px above the minimap');
      if (coarse) assert.ok(bottom > Number(sprint[1]) + Number(sprint[2]) + 2 * Number(sprint[3]), 'above Sprint');
      assert.ok(bottom > 70, 'above the bottom health box');
    });
  }
});

test('the short landscape invite fits left of the five scores and above the controls', async t => {
  const css = readFileSync(new URL('../public/crumbwar/style.css', import.meta.url), 'utf8');
  const short = /@media \(max-width: (\d+)px\) and \(max-height: (\d+)px\) and \(orientation: landscape\)\s*\{\s*#hud > #room-invite\s*\{([^}]+)\}/.exec(css);
  assert.ok(short, 'short landscape needs its own placement outside the right-hand HUD');
  const [, maxWidth, maxHeight, rule] = short;
  assert.match(rule, /right:\s*auto;\s*bottom:\s*auto;/);
  assert.match(rule, /box-sizing:\s*border-box/);
  const [, left] = /left: calc\((\d+)px \+ env\(safe-area-inset-left\)\)/.exec(rule);
  const [, top] = /top: calc\((\d+)px \+ env\(safe-area-inset-top\)\)/.exec(rule);
  const [, widthShare, clearance] = /max-width: calc\((\d+)vw - (\d+)px - env\(safe-area-inset-left\) - env\(safe-area-inset-right\)\)/.exec(rule);
  const [, minHeight] = /#hud > #room-invite\s*\{[^}]*min-height: (\d+)px/.exec(css);
  const [, scoreRight] = /#top\s*\{[^}]*right: calc\((\d+)px/.exec(css);
  const [, scoreWidth] = /#top\s*\{[^}]*max-width: (\d+)vw/.exec(css);
  const [, scorePadding] = /#top\s*\{[^}]*padding: \d+px (\d+)px/.exec(css);
  const [, sprintBottom, sprintHeight, sprintBorder] = /#hud > #sprint\s*\{[^}]*bottom: calc\((\d+)px[^;]+; width: \d+px; height: (\d+)px;[^}]*border: (\d+)px/.exec(css);
  for (const [width, height] of [[640, 360], [568, 320]]) await t.test(`${width}x${height}`, async t => {
    assert.ok(width <= Number(maxWidth) && height <= Number(maxHeight));
    const { maps, frame, sockets: [ws], w, ant } = await page(t, 'classic', null, { width, height });
    ws.receive(net.snapshot(w, ant, net.newView(), 0));
    frame(performance.now());
    for (const sideInset of [0, 44]) {
      const inviteRight = Number(left) + sideInset + width * Number(widthShare) / 100 - Number(clearance) - 2 * sideInset;
      const scoreLeft = width - Number(scoreRight) - sideInset - width * Number(scoreWidth) / 100 - 2 * Number(scorePadding);
      assert.ok(inviteRight + 8 <= scoreLeft, 'the widest invite clears the widest scoreboard');
    }
    const inviteBottom = Number(top) + Math.max(Number(minHeight), 2 * 14 * 1.35);
    assert.ok(inviteBottom + 8 <= maps[0].y, 'clears the drawn map');
    assert.ok(inviteBottom + 8 <= height - Number(sprintBottom) - Number(sprintHeight) - 2 * Number(sprintBorder), 'clears Sprint');
    assert.ok(inviteBottom + 8 <= height - 70, 'clears the health box');
  });
});

for (const mode of ['classic', 'feast', 'rush']) {
  test(mode + ' copies a link to the admitted room and joins it with a new seat', async t => {
    let copied;
    await t.test('host copies the link', async t => {
      const host = await page(t, mode, null, { search: '?lang=tr&home=cards#unused', sharing: {
        clipboard: { async writeText(url) { copied = url; } },
        share() { assert.fail('clipboard is available'); },
      } });
      const invite = host.doc.getElementById('room-invite');
      assert.equal(invite.textContent, tables.tr.inviteFriend);
      invite.dispatchEvent(new Event('click'));
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(invite.textContent, tables.tr.inviteCopied);
      const link = new URL(copied);
      assert.equal(link.pathname, host.url.pathname);
      assert.equal(link.search, '?room=enam-0&src=friend');
      assert.equal(link.hash, '');
    });
    const friend = await page(t, mode, null, { search: new URL(copied).search, join: false });
    assert.equal(friend.sockets.length, 0, 'the visitor can read the notice before playing');
    friend.doc.getElementById('play').dispatchEvent(new Event('click'));
    const request = friend.sockets[0].url;
    assert.equal(request.searchParams.get('mode'), mode);
    assert.equal(request.searchParams.get('room'), 'enam-0');
    assert.equal(request.searchParams.has('resume'), false);
    friend.sockets[0].onclose({ code: ROOM_FULL_CODE });
    assert.equal(friend.doc.getElementById('status').textContent, tables.en.roomFull);
    assert.equal(friend.doc.getElementById('play').disabled, false);
  });
}

test('a blocked clipboard opens Web Share with the room link and localized text', async t => {
  let shared;
  const { doc } = await page(t, 'feast', null, { search: '?lang=tr', sharing: {
    clipboard: { async writeText() { throw new Error('denied'); } },
    async share(payload) { shared = payload; },
  } });
  const invite = doc.getElementById('room-invite');
  invite.dispatchEvent(new Event('click'));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(shared, { url: invite.href, text: tables.tr.inviteFriend });
});

test('choosing another mode drops the invitation before matchmaking', async t => {
  const { doc, sockets } = await page(t, 'rush', null, { search: '?room=weur-2&lang=tr', join: false });
  doc.querySelector('[data-play="feast"]').dispatchEvent(new Event('click'));
  assert.equal(sockets[0].url.searchParams.get('mode'), 'feast');
  assert.equal(sockets[0].url.searchParams.has('room'), false);
});

for (const event of ['blur', 'pagehide', 'visibilitychange']) {
  test(event + ' sends neutral steering before another frame', async t => {
    const { win, doc, sockets: [ws], frame } = await page(t);
    win.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowRight' }));
    win.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Space' }));
    frame(50);
    assert.equal(ws.sent.at(-1)[4], 3, 'actually steering and sprinting');
    if (event === 'visibilitychange') doc.visibilityState = 'hidden';
    (event === 'visibilitychange' ? doc : win).dispatchEvent(new Event(event));
    assert.equal(ws.sent.at(-1)[4], 0, 'synchronous neutral input');
    assert.equal(ws.sent.at(-1)[0], P.INPUT);
  });
}

test('F11: releasing the last key restores the resting mouse and stops the ant', async t => {
  const { win, doc, sockets: [ws], frame } = await page(t);
  doc.getElementById('view').dispatchEvent(Object.assign(new Event('pointermove'), {
    pointerType: 'mouse', clientX: win.innerWidth / 2, clientY: win.innerHeight / 2,
  }));
  win.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowRight' }));
  frame(50);
  assert.equal(ws.sent.at(-1)[4] & 1, 1, 'the key steers');
  win.dispatchEvent(Object.assign(new Event('keyup'), { code: 'ArrowRight' }));
  frame(100); frame(150); frame(400);
  assert.equal(ws.sent.filter(m => m[0] === P.INPUT).at(-1)[4] & 1, 0, 'the mouse rests in the dead zone');
});

test('reconnect pings acknowledge only the new socket', async t => {
  const { sockets, timers, intervals, w, ant, welcome } = await page(t);
  w.tick = 340;
  sockets[0].receive(net.snapshot(w, ant, net.newView(), 0));
  sockets[0].onclose({ code: 1006 });
  timers.get(400)();
  intervals.get(2000)();
  assert.equal(sockets[1].sent.length, 0, 'wait for welcome');
  welcome();
  intervals.get(2000)();
  const r = new P.Reader(sockets[1].sent.at(-1));
  assert.equal(r.u8(), P.PING);
  r.u16();
  assert.equal(r.u32(), 0, 'no new snapshot yet');
});

test('the page retries the first lag kick and returns to Play on repeated lag', async t => {
  const { sockets, timers, doc, welcome } = await page(t);
  sockets[0].onclose({ code: 4004 });
  timers.get(400)();
  timers.clear();
  welcome();
  sockets[1].onclose({ code: 4006 });
  assert.equal(timers.has(400), false);
  assert.equal(doc.getElementById('play').disabled, false);
  assert.equal(doc.getElementById('card').hidden, false);
});

for (const [reason, en, tr] of [
  ['budget-day', 'Tables are full for today. Come back tomorrow.', 'Bugün için tüm masalar dolu. Yarın tekrar gel.'],
  ['budget-month', 'Tables are full for now. Check back another day.', 'Şimdilik tüm masalar dolu. Başka bir gün tekrar gel.'],
]) test(reason + ' ends a live session with a translated notice and no reconnect', async t => {
  const { sockets, timers, doc } = await page(t);
  sockets[0].onclose({ code: 4030, reason });
  assert.equal(timers.has(400), false);
  assert.equal(doc.getElementById('card').hidden, false);
  assert.equal(doc.getElementById('status').textContent, en);
  doc.getElementById('language').dispatchEvent(new Event('click'));
  assert.equal(doc.getElementById('status').textContent, tr);
});

test('a version reload shows one translated update notice and waits for Play', async t => {
  const session = new Map();
  await t.test('the server requests an update', async t => {
    const { doc, sockets, url } = await page(t, 'rush', null, { session, join: false });
    const reload = url.reload = t.mock.fn();
    doc.getElementById('play').dispatchEvent(new Event('click'));
    sockets[0].onclose({ code: UPDATE_CODE });
    assert.equal(reload.mock.callCount(), 1);
  });
  await t.test('the reloaded page displays the note', async t => {
    const { doc, sockets } = await page(t, 'rush', null, { session, join: false, search: '?lang=tr' });
    assert.equal(doc.getElementById('status').textContent, 'Güncellendi');
    doc.getElementById('language').dispatchEvent(new Event('click'));
    assert.equal(doc.getElementById('status').textContent, 'Updated');
    assert.equal(sockets.length, 0);
  });
  await t.test('a later visit has no notice', async t => {
    const { doc, sockets } = await page(t, 'rush', null, { session, join: false });
    assert.equal(doc.getElementById('status').textContent, '');
    assert.equal(sockets.length, 0);
  });
});

test('the HUD counts connected people and bots separately from disconnected ants', async t => {
  const { doc, sockets: [ws], w, ant } = await page(t);
  const absent = addAnt(w, 1, false, 1, 1), bot = addAnt(w, 2, true, 2, 2);
  ws.receive(net.scores(w, [ant, absent, bot], ant, 1, 1));
  assert.match(doc.getElementById('net').textContent, /^1 human · 1 bots ·/);
});

test('Feast banner names the departed winner even when the current top row says you', async t => {
  const { doc, sockets: [ws], w, ant } = await page(t, 'feast');
  const champion = addAnt(w, 0, false, 0, 0);
  Object.assign(ant, { mass: 30.1, score: 30 });
  Object.assign(champion, { mass: 30.8, score: 30 });
  w.tick = w.roundEnd - 1;
  step(w);
  removeAnt(w, champion);
  ws.receive(net.scores(w, [ant], ant, 1));
  assert.match(doc.getElementById('summary').textContent, /^Biggest · Amber Mandible · 30\n/);
});

test('Rush banner credits you only for your own award when both names match', async t => {
  const { doc, sockets: [ws], w, ant } = await page(t, 'rush');
  const courier = addAnt(w, 0, false, ant.nameA, ant.nameB);
  courier.deliveries = 5;
  ant.kills = 2;
  w.tick = w.roundEnd - 1;
  step(w);
  removeAnt(w, courier);
  ws.receive(net.scores(w, [ant], ant, 1));
  assert.match(doc.getElementById('summary').textContent, /Most deliveries · Clay Digger · 5\nBest biter · you · 2/);
});

test('fresh welcome clears old results and permits promotion from the new ant’s rank', async t => {
  const { doc, sockets, timers, win, w, ant } = await page(t, 'feast');
  const view = net.newView();
  ant.rank = 4; ant.mass = 75;
  sockets[0].receive(net.snapshot(w, ant, view, 0));
  w.tick = w.roundEnd - 1;
  step(w);
  sockets[0].receive(net.scores(w, [ant], ant, 1));
  assert.equal(doc.getElementById('summary').hidden, false);
  sockets[0].onclose({ code: 1006 });
  timers.get(400)();
  const ws = sockets[1], fresh = createWorld(9, 'feast'), recruit = addAnt(fresh, 0, false, 3, 3);
  ws.receive(net.welcome(recruit, 0, 0, 2, 'enam-0', 'feast'));
  assert.equal(doc.getElementById('summary').hidden, true);
  assert.equal(win.crumbwar.state.scores, null);
  const newView = net.newView();
  ws.receive(net.snapshot(fresh, recruit, newView, 0));
  recruit.mass = 16; recruit.rank = 1; fresh.tick++;
  ws.receive(net.snapshot(fresh, recruit, newView, 0));
  assert.match(doc.getElementById('feed').textContent, /Worker/);
});

test('rejoining a break records only played rounds and preserves the old room headcount', async t => {
  const starts = [], ends = [];
  const recorder = { notice() {}, toggle() {}, event() {}, start: info => starts.push(info), end: (why, info) => ends.push([why, info]) };
  const { doc, sockets, timers, w, ant } = await page(t, 'classic', recorder);
  sockets[0].receive(net.scores(w, [ant], ant, 3));
  assert.equal(starts.length, 1);
  sockets[0].onclose({ code: 1006 });
  timers.get(400)();
  const ws = sockets[1];
  ws.receive(net.welcome(ant, w.tick, 0, 2, 'enam-1', 'classic', true));
  assert.deepEqual(ends.map(([why, s]) => [why, s.people]), [['lost-connection', 3]]);
  doc.visibilityState = 'visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(starts.length, 1, 'no play to record during the break');
  ws.receive(net.event(3, 0, 0, 0));
  assert.equal(starts.length, 2);
  assert.equal(starts[1].roundStart, 1);
});

test('an idle kick after a live snapshot allows the menu to draw on every frame', async t => {
  const { doc, win, sockets: [ws], w, ant, frame, painted } = await page(t);
  ws.receive(net.snapshot(w, ant, net.newView(), 0));
  ws.onclose({ code: 4003 });
  for (let i = 0; i < 30; i++) frame(50 * i);
  assert.equal(doc.getElementById('card').hidden, false);
  assert.equal(win.crumbwar.state.alive, undefined);
  assert.equal(painted.length, 0);
});

test('all mode links preserve the run and the chosen language, including after switching', async t => {
  const { doc, links } = await page(t, 'feast', null, { join: false, search: '?labRunSource=agent&lang=tr&seed=70' });
  assert.deepEqual(links.map(a => new URL(a.href).pathname).sort(), ['/crumbwar/', '/crumbwar/feast/', '/crumbwar/rush/']);
  for (const a of links) assert.equal(new URL(a.href).search, '?labRunSource=agent&lang=tr&seed=70');
  doc.getElementById('language').dispatchEvent(new Event('click'));
  for (const a of links) assert.equal(new URL(a.href).search, '?labRunSource=agent&lang=en&seed=70');
});

for (const mode of Object.keys(MODES)) {
  test(mode + ' URL features its own mode before joining', async t => {
    const { doc, sockets, links } = await page(t, mode, null, { join: false, search: '?home=spotlight&lang=tr' });
    assert.equal(sockets.length, 0);
    assert.equal(doc.getElementById('card').dataset.home, 'spotlight');
    assert.equal(doc.getElementById('play').dataset.play, mode);
    const name = doc.getElementById('name-' + mode).textContent;
    assert.equal(doc.getElementById('home-help').textContent, tables.tr.howTo.replace('{mode}', name));
    for (const rules of Object.values(MODES)) {
      assert.equal(doc.getElementById('facts-' + rules.name).textContent,
        tables.tr.homeFacts.replace('{minutes}', rules.roundSeconds / 60).replace('{ants}', rules.minAnts));
    }
    for (const selector of ['.hook', '.goal']) {
      const copy = doc.querySelectorAll(selector);
      assert.equal(copy.length, 3);
      for (const el of copy) assert.equal(el.textContent, tables.tr[el.dataset.i18n]);
    }
    assert.equal(doc.querySelectorAll('.scene').filter(el => el.getAttribute('aria-hidden') === 'true').length, 3);
    assert.equal(links.find(link => link.getAttribute('aria-current') === 'page')?.dataset.modeLink, mode);
    const cards = doc.querySelectorAll('.mode-card');
    assert.deepEqual(cards.map(card => card.dataset.mode).sort(), ['classic', 'feast', 'rush']);
    assert.deepEqual(cards.filter(card => card.dataset.selected === 'true').map(card => card.dataset.mode), [mode]);
    assert.ok(doc.getElementById('lab') && doc.getElementById('status') && doc.getElementById('mode-controls'));
  });
}

test('one tap on a different card finds that room and preserves its HUD and language', async t => {
  const { doc, sockets, url, welcome } = await page(t, 'rush', null, { join: false, search: '?lang=tr' });
  assert.equal(doc.getElementById('card').dataset.home, 'cards');
  const buttons = doc.querySelectorAll('[data-play]');
  assert.deepEqual(buttons.map(b => b.dataset.play).sort(), ['classic', 'feast', 'rush']);
  const playFeast = buttons.find(b => b.dataset.play === 'feast');
  playFeast.dispatchEvent(new Event('click'));
  assert.equal(doc.getElementById('status').textContent, tables.tr.finding);
  assert.equal(playFeast.nextElementSibling, doc.getElementById('status'));
  assert.equal(url.pathname, '/crumbwar/feast/');
  assert.equal(url.searchParams.get('lang'), 'tr');
  assert.equal(sockets[0].url.searchParams.get('mode'), 'feast');
  buttons.find(b => b.dataset.play === 'classic').dispatchEvent(new Event('click'));
  assert.equal(sockets.length, 1, 'another tap cannot open a second socket while joining');
  welcome('feast');
  assert.equal(doc.getElementById('card').hidden, true);
  assert.equal(doc.getElementById('hud').hidden, false);
  assert.equal(doc.getElementById('mode-meter').textContent, tables.tr.promotionBar);
  assert.equal(doc.getElementById('stamina-meter').hidden, true);
});

test('choosing the home layout persists it, records a change and includes it on the next join', async t => {
  const events = [], starts = [];
  const recorder = { notice() {}, toggle() {}, event: (...args) => events.push(args), start: info => starts.push(info), end() {} };
  const { doc, store, welcome } = await page(t, 'classic', recorder, { join: false, search: '?home=invalid' });
  assert.equal(doc.getElementById('card').dataset.home, 'cards');
  const choice = doc.querySelectorAll('[data-home-choice]').find(b => b.dataset.homeChoice === 'spotlight');
  choice.dispatchEvent(new Event('click'));
  assert.equal(doc.getElementById('card').dataset.home, 'spotlight');
  assert.equal(store.get('crumbwar:set:home'), 'spotlight');
  assert.equal(choice.getAttribute('aria-pressed'), 'true');
  choice.dispatchEvent(new Event('click'));
  assert.deepEqual(events.filter(([type]) => type === 'setting'), [
    ['setting', { name: 'home', from: 'cards', to: 'spotlight', def: 'cards' }],
  ]);
  doc.getElementById('play').dispatchEvent(new Event('click'));
  welcome();
  assert.equal(starts[0].home, 'spotlight');
});

test('the saved layout applies when a screenshot URL supplies an unknown value', async t => {
  const { doc } = await page(t, 'classic', null, {
    join: false, search: '?home=unknown', saved: { 'crumbwar:set:home': 'spotlight' },
  });
  assert.equal(doc.getElementById('card').dataset.home, 'spotlight');
});

test('the kit receives a connected notice only for disclosed games and layout changes', async t => {
  const starts = [], changes = [];
  let capture;
  const recorder = {
    notice(parent) { capture = parent.id === 'lab'; }, toggle() {},
    start() { starts.push(capture); }, end() {},
    event(type) { changes.push([type, capture]); },
  };
  const { doc, sockets, welcome } = await page(t, 'classic', recorder, { join: false });
  const visible = { top: 0, bottom: 10, height: 10 };
  const clipped = { top: 5, bottom: 15, height: 10 };
  const lab = doc.getElementById('lab');
  const click = element => element.dispatchEvent(new Event('click'));

  assert.equal(capture, false, 'home previews cannot buffer input');
  lab.getBoundingClientRect = () => clipped;
  click(doc.querySelector('[data-home-choice="spotlight"]'));
  assert.deepEqual(changes, []);
  for (const [bounds, armed] of [[clipped, false], [visible, true], [clipped, false]]) {
    lab.getBoundingClientRect = () => bounds;
    click(doc.getElementById('play'));
    welcome();
    assert.equal(capture, armed);
    sockets.at(-1).onclose({ code: 4003 });
    assert.equal(capture, false, 'returning to the home disables buffering');
  }
  assert.deepEqual(starts, [true]);
  lab.getBoundingClientRect = () => visible;
  click(doc.querySelector('[data-home-choice="cards"]'));
  assert.deepEqual(changes, [['setting', true]]);
  assert.equal(capture, false, 'a layout change does not arm the home');
});

test('a screenshot URL changes the visible layout and its run snapshot without changing the saved choice', async t => {
  const starts = [], events = [];
  const recorder = { notice() {}, toggle() {}, event: (...args) => events.push(args), start: info => starts.push(info), end() {} };
  const { doc, store } = await page(t, 'rush', recorder, {
    search: '?home=cards', saved: { 'crumbwar:set:home': 'spotlight' },
  });
  assert.equal(doc.getElementById('card').dataset.home, 'cards');
  assert.equal(store.get('crumbwar:set:home'), 'spotlight');
  assert.equal(starts[0].home, 'cards');
  assert.deepEqual(events.filter(([type]) => type === 'setting'), []);
});

for (const choice of ['cards', 'spotlight']) {
  test('choosing ' + choice + ' from a spotlight URL compares with the displayed layout', async t => {
    const events = [];
    const recorder = { notice() {}, toggle() {}, event: (...args) => events.push(args) };
    const { doc } = await page(t, 'classic', recorder, { search: '?home=spotlight', join: false });
    doc.querySelector(`[data-home-choice="${choice}"]`).dispatchEvent(new Event('click'));
    const changes = events.filter(([type]) => type === 'setting');
    assert.deepEqual(changes, choice === 'spotlight' ? [] : [
      ['setting', { name: 'home', from: 'spotlight', to: 'cards', def: 'cards' }],
    ]);
  });
}

test('blocked storage keeps a layout choice in the URL and the spotlight links', async t => {
  const { doc, links, url } = await page(t, 'classic', null, { search: '?lang=tr', storageBlocked: true, join: false });
  doc.querySelector('[data-home-choice="spotlight"]').dispatchEvent(new Event('click'));
  assert.equal(url.searchParams.get('home'), 'spotlight');
  for (const link of links) {
    const params = new URL(link.href).searchParams;
    assert.equal(params.get('home'), 'spotlight');
    assert.equal(params.get('lang'), 'tr');
  }
});

test('a player can join while the settings kit is still loading', { timeout: 5000 }, async t => {
  const { doc, sockets, releaseSettings } = await page(t, 'rush', null, { settingsPending: true, search: '?home=spotlight' });
  assert.equal(doc.getElementById('card').dataset.home, 'spotlight');
  assert.equal(sockets.length, 1);
  assert.equal(sockets[0].url.searchParams.get('mode'), 'rush');
  releaseSettings();
  await new Promise(resolve => setImmediate(resolve));
});

test('the desktop mouse receives no touch prompt and a phone does', async t => {
  const { win } = await page(t, 'feast', null, { coarse: false });
  assert.equal(win.hint?.when() ?? false, false);
});

test('the touch prompt is available in active phone play', async t => {
  const { win } = await page(t, 'feast');
  assert.equal(win.hint.when(), true);
});

test('Feast announces the size actually returned by the room after a catch-up respawn', async t => {
  const { doc, sockets: [ws], w, ant, frame } = await page(t, 'feast');
  const view = net.newView();
  for (let i = 0; i < 8; i++) addAnt(w, 0, true, i, 1).mass = 25;
  ant.mass = 22; ant.rank = 1;
  ws.receive(net.snapshot(w, ant, view, 0));
  ws.receive(net.event(4, 0, 0, 0));
  Object.assign(ant, { mass: 13.2, rank: 0, alive: false, respawnAt: 40 });
  ws.receive(net.snapshot(w, ant, view, 0)); frame(50);
  assert.match(doc.getElementById('feed').textContent, /Back in 2$/);
  w.tick = 39; step(w);
  assert.equal(Math.floor(ant.mass), 27);
  ws.receive(net.snapshot(w, ant, view, 0));
  assert.match(doc.getElementById('feed').textContent, /Back · Worker · size 27/);
});

test('a Rush result shows total points, points from deliveries, own colony and placement', async t => {
  const { doc, sockets: [ws], w, ant } = await page(t, 'rush');
  Object.assign(ant, { roundDelivered: 8, score: 14, deliveries: 4 });
  w.colonyScore = [140, 123, 141, 143];
  w.tick = w.roundEnd - 1; step(w);
  ws.receive(net.snapshot(w, ant, net.newView(), 0));
  ws.receive(net.scores(w, [ant], ant, 1));
  const summary = doc.getElementById('summary').textContent;
  assert.match(summary, /Yellow wins · 143 to 141/);
  assert.match(summary, /Red · #3 of 4/);
  assert.match(summary, /14 pts · 8 from deliveries/);
  assert.match(summary, /#1 of 1/);
});

test('score gains stay beside the player score and clear on a new seat', async t => {
  const { doc, w, ant, sockets: [ws], welcome, frame, painted } = await page(t, 'rush');
  const view = net.newView();
  ws.receive(net.snapshot(w, ant, view, 0)); ant.score++; w.tick++;
  ws.receive(net.snapshot(w, ant, view, 0));
  frame(performance.now());
  assert.equal(doc.getElementById('gain').textContent, '+1');
  assert.ok(!painted.some(mark => mark.value === '+1'));
  welcome();
  assert.equal(doc.getElementById('gain').textContent, '');
});

test('a scoreless recruit gets a first objective and sees a placement after scoring', async t => {
  const { doc, w, ant, sockets: [ws] } = await page(t, 'classic', null, { search: '?lang=tr' });
  const others = Array.from({ length: 31 }, (_, i) => addAnt(w, 1, true, i, 1));
  const rank = doc.getElementById('rank'), view = net.newView();
  ws.receive(net.snapshot(w, ant, view, 0));
  ws.receive(net.scores(w, [...others, ant], ant, 1));
  assert.equal(rank.textContent, 'İlk puanın için yuvana bir kırıntı taşı.');
  doc.getElementById('language').dispatchEvent(new Event('click'));
  assert.equal(rank.textContent, 'Bring a crumb home for your first point.');
  ant.score = 1;
  ws.receive(net.snapshot(w, ant, view, 0));
  ws.receive(net.scores(w, [ant, ...others], ant, 1));
  assert.match(rank.textContent, /#1 of 32.*1 pts/);
  ant.score = 0;
  ws.receive(net.snapshot(w, ant, view, 0));
  assert.equal(rank.textContent, 'Bring a crumb home for your first point.');
});

test('Feast shows starting size before including the standings', async t => {
  const { doc, w, ant, sockets: [ws] } = await page(t, 'feast');
  const rank = doc.getElementById('rank'), view = net.newView();
  ws.receive(net.snapshot(w, ant, view, 0));
  ws.receive(net.scores(w, [ant], ant, 1));
  assert.equal(rank.textContent, 'Egg · size 10');
  ant.mass = ant.score = 11;
  ws.receive(net.snapshot(w, ant, view, 0));
  assert.equal(rank.textContent, '#1 of 1 · Egg · 11');
});

test('the phone shows a steady mark toward a nearby biter behind you only while it can threaten', async t => {
  const { w, ant, sockets: [ws], frame, painted } = await page(t, 'classic', null, { reducedMotion: true });
  const rival = addAnt(w, 1, true, 5, 2), view = net.newView();
  Object.assign(ant, { x: 1600, y: 1150, heading: 0, protectUntil: 0 });
  Object.assign(rival, { x: 1500, y: 1150, heading: 0, protectUntil: 0, carry: 1 });
  function draw() {
    painted.length = 0;
    frame(performance.now());
    return painted.find(mark => mark.value === '!');
  }
  function snapshot() {
    step(w);
    ws.receive(net.snapshot(w, ant, view, 0));
  }
  snapshot();
  assert.equal(draw(), undefined);
  rival.carry = 0;
  snapshot();
  const cue = draw();
  assert.ok(cue && cue.x < 160 && cue.x > 0);
  assert.deepEqual(draw(), cue);
  rival.protectUntil = w.tick + 10;
  snapshot();
  assert.equal(draw(), undefined);
  rival.protectUntil = 0; rival.x = 500;
  snapshot();
  assert.equal(draw(), undefined, 'a removed ant cannot leave a marker');
});

test('a biter in front gets a warning only once it is outside the phone view', async t => {
  const { w, ant, sockets: [ws], frame, painted } = await page(t, 'classic', null, { height: 1100 });
  const rival = addAnt(w, 1, true, 5, 2);
  Object.assign(ant, { x: 1600, y: 1150, heading: 0, protectUntil: 0 });
  Object.assign(rival, { x: 1750, y: 1150, heading: Math.PI, protectUntil: 0 });
  step(w);
  ws.receive(net.snapshot(w, ant, net.newView(), 0));
  frame(performance.now());
  assert.ok(!painted.some(mark => mark.value === '!'));
  rival.x = 1770;
  step(w);
  // Use a fresh seat to draw the new snapshot without interpolation delay.
  ws.receive(net.welcome(ant, w.tick, 0, 2, 'enam-0'));
  ws.receive(net.snapshot(w, ant, net.newView(), 0));
  frame(performance.now());
  assert.ok(painted.some(mark => mark.value === '!' && mark.x > 160 && mark.x < 320));
});

test('edge ants keep their bodies without printing clipped name labels', async t => {
  const { w, ant, sockets: [ws], frame, painted } = await page(t);
  const near = addAnt(w, 0, true, 5, 2), edge = addAnt(w, 0, true, 0, 0);
  Object.assign(near, { x: ant.x + 80, y: ant.y });
  Object.assign(edge, { x: ant.x + 300, y: ant.y + 100 });
  step(w);
  ws.receive(net.snapshot(w, ant, net.newView(), 0)); frame(performance.now());
  assert.ok(painted.some(mark => mark.value.includes('Fern Scout')));
  for (const mark of painted.filter(m => m.value.includes('bot'))) {
    assert.ok(mark.x - mark.width / 2 >= 0 && mark.x + mark.width / 2 <= 320, JSON.stringify(mark));
  }
});

test('Rush reconciles the result when its last scoring snapshot follows the standings', async t => {
  const { doc, sockets: [ws], w, ant } = await page(t, 'rush');
  const view = net.newView();
  ant.score = 12; ws.receive(net.snapshot(w, ant, view, 0));
  ant.score = 14; ant.roundDelivered = 8;
  w.tick = w.roundEnd - 1; step(w);
  ws.receive(net.scores(w, [ant], ant, 1));
  ws.receive(net.snapshot(w, ant, view, 0));
  assert.match(doc.getElementById('summary').textContent, /14 pts · 8 from deliveries/);
});

test('touches during the results screen cannot steer the next round', async t => {
  const { doc, sockets: [ws], w, ant, frame } = await page(t, 'rush');
  const view = net.newView();
  ws.receive(net.snapshot(w, ant, view, 0));
  w.tick = w.roundEnd - 1; step(w);
  ws.receive(net.event(2, 0, 0, 0));
  doc.getElementById('view').dispatchEvent(Object.assign(new Event('pointermove'), {
    pointerType: 'mouse', clientX: 15, clientY: 15,
  }));
  frame(100);
  assert.equal(ws.sent.filter(m => m[0] === P.INPUT).at(-1)?.[4] ?? 0, 0);
  ws.receive(net.event(3, 0, 0, 0));
  frame(150);
  assert.equal(ws.sent.filter(m => m[0] === P.INPUT).at(-1)?.[4] ?? 0, 0);
});

test('Play again returns to the field and records a deliberate next round', async t => {
  const starts = [];
  const recorder = { notice() {}, toggle() {}, event() {}, start: info => starts.push(info), end() {} };
  const { doc, sockets: [ws], w, ant, frame } = await page(t, 'classic', recorder);
  const view = net.newView();
  w.tick = w.roundEnd - 1; step(w);
  ws.receive(net.event(2, 0, 0, 0));
  ws.receive(net.snapshot(w, ant, view, 0)); ws.receive(net.scores(w, [ant], ant, 1));
  assert.equal(doc.getElementById('summary').hidden, false);
  doc.getElementById('again').dispatchEvent(new Event('click'));
  assert.equal(doc.getElementById('summary').hidden, true);
  ws.receive(net.scores(w, [ant], ant, 1));
  assert.equal(doc.getElementById('summary').hidden, true, 'a standings update cannot reopen the dismissed result');
  assert.match(doc.getElementById('clock').textContent, /next round/);
  frame(performance.now());
  ws.receive(net.event(3, 0, 0, 0));
  assert.equal(starts.at(-1).again, 1);
});

test('Modes on a result leaves the socket and lets a player rejoin from the menu', async t => {
  const { doc, sockets, w, ant, frame } = await page(t);
  w.tick = w.roundEnd - 1; step(w);
  sockets[0].receive(net.event(2, 0, 0, 0));
  sockets[0].receive(net.scores(w, [ant], ant, 1));
  doc.getElementById('choose').dispatchEvent(new Event('click'));
  assert.equal(sockets[0].readyState, 3);
  assert.equal(doc.getElementById('card').hidden, false);
  frame(50);
  doc.getElementById('play').dispatchEvent(new Event('click'));
  assert.equal(sockets.length, 2);
});

test('Crumbwar says so when the live connection never opens, and offers a game that needs none', async t => {
  const { doc, sockets } = await page(t, 'rush', null, { join: false });
  const play = () => doc.getElementById('play').dispatchEvent(new Event('click'));
  const status = () => doc.getElementById('status').textContent, other = doc.getElementById('without-live');
  assert.equal(other.hidden, true);
  play();
  sockets.at(-1).onclose({ code: 1006 });
  assert.match(status(), /live connection did not open/);
  assert.equal(other.hidden, false);
  assert.equal(new URL(other.href).pathname + new URL(other.href).search, '/haul/play/?mode=practice');
  play();
  assert.equal(other.hidden, true, 'a new try clears the offer');
  // The connection opened and then ended: that is not a block.
  sockets.at(-1).onopen();
  sockets.at(-1).onclose({ code: 1006 });
  assert.match(status(), /Could not reach the game/);
  assert.equal(other.hidden, true);
  // A room that closes for the day keeps its own words.
  play();
  sockets.at(-1).onclose({ code: 4030, reason: JSON.stringify({ reason: 'budget-day', until: Date.now() + 1000 }) });
  assert.match(status(), /full for today/);
  assert.equal(other.hidden, true);
});
