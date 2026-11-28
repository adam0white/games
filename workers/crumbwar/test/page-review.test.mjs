// Exercise the page's actual listeners, predictor and wire messages with a stopped frame clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as C from '../public/crumbwar/shared/config.js';
import * as P from '../public/crumbwar/shared/proto.js';
import * as net from '../src/net.mjs';
import { createWorld, addAnt, removeAnt, step } from '../src/sim.mjs';

async function page(t, mode = 'classic', recorder) {
  const win = new EventTarget(), doc = new EventTarget(), elements = new Map();
  class Element extends EventTarget {
    dataset = {};
    style = {};
    classList = { add() {}, remove() {}, toggle() {} };
    replaceChildren() {}
    getBoundingClientRect() { return { top: 0, bottom: 10, height: 10 }; }
    getContext() { return { setTransform() {}, fillRect() {} }; }
    querySelector(selector) { return recorder && selector === '.lab-notice' ? this : null; }
    setAttribute() {}
  }
  doc.getElementById = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  doc.createElement = () => new Element();
  doc.body = new Element(); doc.querySelectorAll = () => [];
  const sockets = [], timers = new Map(), intervals = new Map();
  let frame;
  class Socket {
    readyState = 1;
    sent = [];
    constructor() { sockets.push(this); }
    send(bytes) { this.sent.push(bytes); }
    receive(bytes) { this.onmessage({ data: bytes.buffer }); }
  }
  const globals = {
    window: win, document: doc, crumbwarTestRecorder: recorder, location: new URL('http://local/crumbwar/' + (mode === 'classic' ? '' : mode + '/')),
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
    if (recorder && spec === '/kit/lab.js') return { shortCircuit: true, url: 'data:text/javascript,export const lab = () => globalThis.crumbwarTestRecorder' };
    if (spec.startsWith('/crumbwar/')) return next(new URL('../public' + spec, import.meta.url).href, ctx);
    return next(spec, ctx);
  } });
  t.after(() => hooks.deregister());
  await import('../public/crumbwar/client.js?test=' + encodeURIComponent(t.name));
  if (recorder) await new Promise(resolve => setImmediate(resolve));
  doc.getElementById('play').dispatchEvent(new Event('click'));
  const w = createWorld(3, mode), ant = addAnt(w, 0, false, 2, 3);
  const welcome = () => sockets.at(-1).receive(net.welcome(ant, w.tick, 0, 1, 'enam-0', mode));
  welcome();
  return { win, doc, sockets, frame: now => frame(now), w, ant, timers, intervals, welcome };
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
