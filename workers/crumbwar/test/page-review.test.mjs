// Exercise the page's actual listeners, predictor and wire messages with a stopped frame clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as C from '../public/crumbwar/shared/config.js';
import * as P from '../public/crumbwar/shared/proto.js';
import * as net from '../src/net.mjs';
import { createWorld, addAnt, removeAnt, step } from '../src/sim.mjs';

async function page(t, mode = 'classic', recorder, { search = '', coarse = true } = {}) {
  const win = new EventTarget(), doc = new EventTarget(), elements = new Map();
  const painted = [];
  let transform = [1, 0, 0, 1, 0, 0];
  const drawing = new Proxy({
    setTransform(...m) { transform = m; },
    measureText(value) { return { width: value.length * parseFloat(this.font.match(/[\d.]+(?=px)/)?.[0] || 12) * 0.6 }; },
    fillText(value, x, y) {
      painted.push({ value, x: x * transform[0] + transform[4], y: y * transform[3] + transform[5], width: this.measureText(value).width * transform[0] });
    },
  }, { get(ctx, key) { return ctx[key] ?? (() => {}); } });
  class Element extends EventTarget {
    dataset = {};
    style = {};
    classList = { add() {}, remove() {}, toggle() {} };
    parentElement = { setAttribute() {} };
    textContent = '';
    children = [];
    replaceChildren(...children) { this.children = children; this.textContent = children.map(e => e.textContent ?? e).join(''); }
    getBoundingClientRect() { return { top: 0, bottom: 10, height: 10 }; }
    getContext() { return drawing; }
    querySelector(selector) { return recorder && selector === '.lab-notice' ? this : null; }
    setAttribute() {}
  }
  doc.getElementById = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  doc.createElement = () => new Element();
  const links = ['classic', 'feast', 'rush', 'haul'].map(mode => {
    const a = new Element();
    a.href = mode === 'haul' ? 'http://local/haul/' : 'http://local/crumbwar/' + (mode === 'classic' ? '' : mode + '/');
    a.dataset.modeLink = mode;
    return a;
  });
  const url = new URL('http://local/crumbwar/' + (mode === 'classic' ? '' : mode + '/') + search);
  doc.documentElement = {}; doc.body = new Element();
  doc.querySelector = () => null;
  doc.querySelectorAll = selector => selector === '[data-mode-link]' ? links : [];
  const sockets = [], timers = new Map(), intervals = new Map();
  let frame;
  class Socket {
    readyState = 1;
    sent = [];
    constructor() { sockets.push(this); }
    close() { this.readyState = 3; }
    send(bytes) { this.sent.push(bytes); }
    receive(bytes) { this.onmessage({ data: bytes.buffer }); }
  }
  const globals = {
    window: win, document: doc, crumbwarTestRecorder: recorder, location: url,
    history: { replaceState(_state, _title, newUrl) { url.href = newUrl.href; } },
    localStorage: { getItem: () => null, setItem() {} },
    matchMedia: query => ({ matches: query.includes('coarse') ? coarse : !coarse }),
    crumbwarHintProbe: (_canvas, options) => { win.hint = options; },
    innerWidth: 320, innerHeight: 568, devicePixelRatio: 1,
    addEventListener: win.addEventListener.bind(win), WebSocket: Socket,
    requestAnimationFrame: cb => { frame = cb; },
    setTimeout: (cb, delay) => timers.set(delay, cb),
    setInterval: (cb, delay) => intervals.set(delay, cb),
  };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => { if (old) Object.defineProperty(globalThis, key, old); else delete globalThis[key]; });
  }
  const hooks = registerHooks({ resolve(spec, ctx, next) {
    if (spec === '/kit/i18n.js') return next(new URL('../../../experiments/kit/i18n.js', import.meta.url).href, ctx);
    if (spec === '/kit/hint.js') return { shortCircuit: true, url: 'data:text/javascript,export const hint = (...args) => globalThis.crumbwarHintProbe(...args)' };
    if (recorder && spec === '/kit/lab.js') return { shortCircuit: true, url: 'data:text/javascript,export const lab = () => globalThis.crumbwarTestRecorder' };
    if (spec.startsWith('/crumbwar/')) return next(new URL('../public' + spec, import.meta.url).href, ctx);
    return next(spec, ctx);
  } });
  t.after(() => hooks.deregister());
  await import('../public/crumbwar/client.js?test=' + encodeURIComponent(t.name));
  await new Promise(resolve => setImmediate(resolve));
  doc.getElementById('play').dispatchEvent(new Event('click'));
  const w = createWorld(3, mode), ant = addAnt(w, 0, false, 2, 3);
  const welcome = () => sockets.at(-1).receive(net.welcome(ant, w.tick, 0, 1, 'enam-0', mode));
  welcome();
  return { win, doc, links, painted, sockets, frame: now => frame(now), w, ant, timers, intervals, welcome };
}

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
  const { doc, links } = await page(t, 'feast', null, { search: '?labRunSource=agent&lang=tr&seed=70' });
  for (const a of links) assert.equal(new URL(a.href).search, '?labRunSource=agent&lang=tr&seed=70');
  doc.getElementById('language').dispatchEvent(new Event('click'));
  for (const a of links) assert.equal(new URL(a.href).search, '?labRunSource=agent&lang=en&seed=70');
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
