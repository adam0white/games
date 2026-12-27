// Hold back individual messages between the real Valley and RoomClient.
// Node supplies the clock, in-memory storage and both ends of a local socket.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createWorld, addPlayer } from '../../../experiments/exile/frontier/simulation.js';
import { RoomClient } from '../../../experiments/exile/frontier/room.js';
import { context } from '../../../experiments/exile/frontier/life.js';
import { conversation } from '../../../experiments/exile/frontier/story/treaty.js';
import { distance, siteAt } from '../../../experiments/exile/frontier/valley.js';
import { pathToQuay } from '../path-to-quay.mjs';

const hook = registerHooks({ resolve(specifier, context, next) {
  return specifier === 'cloudflare:workers'
    ? { url: 'data:text/javascript,export class DurableObject {}', shortCircuit: true }
    : next(specifier, context);
} });
const { Valley } = await import('../src/index.mjs').finally(() => hook.deregister());

async function session(t) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 100_000 });
  t.mock.method(performance, 'now', () => Date.now());
  const data = new Map(), sockets = [], actions = [], closed = [], arrivals = [];
  const ctx = {
    storage: { kv: { get: k => data.get(k), put: (k,v) => data.set(k,v) }, setAlarm() {} },
    getWebSockets: () => sockets.filter(s => s.readyState === 1).map(s => s.peer),
  };
  let valley = new Valley(ctx, {}), nextSocket;
  valley.w = createWorld({ seed: 4, difficulty: 'hearth' });
  const { id } = addPlayer(valley.w, 'p1');
  valley.save(true);
  const orig = globalThis.WebSocket, location = globalThis.location;
  globalThis.location = new URL('https://example.invalid/exile/');
  globalThis.WebSocket = class {
    static OPEN = 1;
    readyState = 1;
    mail = [];
    constructor() {
      sockets.push(this);
      nextSocket?.();
      const browser = this;
      this.peer = {
        get readyState() { return browser.readyState; },
        send: raw => this.mail.push(raw),
        serializeAttachment: value => { this.saved = structuredClone(value); },
        deserializeAttachment: () => structuredClone(this.saved),
        close: code => this.close(code),
      };
    }
    send(raw) {
      const packet = JSON.parse(raw);
      if (packet.type === 'act') actions.push(packet.seq);
      valley.webSocketMessage(this.peer, raw);
    }
    close(code) {
      if (this.readyState === 3) return;
      this.readyState = 3;
      closed.push(code);
      valley.webSocketClose(this.peer);
      this.onclose({ code });
    }
  };
  const page = () => new RoomClient({ id, selector: 'fixture' }, {
    ready: world => arrivals.push(world.players[id].bag.grain),
    update() {}, lost() {}, broken: why => assert.fail(why),
  });
  let client = page();
  t.after(() => {
    client.close();
    globalThis.WebSocket = orig;
    if (location) globalThis.location = location;
    else delete globalThis.location;
  });
  function receive(limit = Infinity) {
    const socket = sockets.at(-1);
    while (socket.mail.length && limit-- > 0) socket.onmessage({ data: socket.mail.shift() });
  }
  function attach() {
    const socket = sockets.at(-1);
    socket.onopen();
    valley.open(socket.peer, id, 0, true);
    receive();
  }
  function wake() {
    clearInterval(valley.timer);
    valley = new Valley(ctx, {});
  }
  async function reconnect() {
    const ready = new Promise(resolve => { nextSocket = resolve; });
    advance(1000);
    await ready;
    attach();
  }
  async function reenter() {
    client = page();
    await client.connect();
    attach();
  }
  function choice(topic, key) {
    const w = client.space, p = w.players[id];
    const offer = conversation(w, p, 'mara', context(w,p), topic).choices.find(q => q.key === key);
    return { kind: 'choice', npc: 'mara', choice: offer.id };
  }
  await client.connect();
  attach();
  const opening = choice('opening','grain');
  const claim = () => client.act(opening);
  const visit = () => client.act(choice('personal','0'));
  const refresh = () => valley.save(true);
  const advance = ms => t.mock.timers.tick(ms);
  const update = () => { advance(50); receive(); };
  return { get client() { return client; }, self: () => client.space.players[id], claim, visit,
    attach, receive, wake, advance, update, actions, closed, arrivals, sockets, refresh, reconnect, reenter };
}

test('a long pause waits for the returning world before moving or spending', async t => {
  const s = await session(t);
  s.client.pause(true);
  s.advance(30_000);
  s.client.pause(false);
  s.client.step({ x: 1 }, performance.now());
  assert.deepEqual(s.closed, [], 'the hidden interval was counted as network silence');
  const early = s.claim();
  assert.deepEqual(s.actions, []);
  assert.equal((await early).ok, false);
  s.receive();
  const accepted = s.claim();
  s.update();
  assert.ok((await accepted).ok);
  assert.deepEqual(s.actions, [1]);
});

test('a saved choice acknowledged just before pause settles against the restored world', async t => {
  const s = await session(t);
  let answer;
  s.claim().then(r => { answer = r; });
  s.receive(); // Acknowledgement arrived. The next world update has not.
  await Promise.resolve();
  assert.equal(answer, undefined);
  s.client.pause(true);
  s.advance(6000);
  s.wake();
  s.client.pause(false);
  s.receive();
  await Promise.resolve();
  assert.deepEqual(s.arrivals, [3, 7]);
  assert.equal(answer?.ok, true);
  s.client.step({}, performance.now());
  assert.deepEqual(s.closed, []);
  assert.deepEqual(s.actions, [1]);
});

test('a wake snapshot sent before a choice does not rewind its sequence', async t => {
  const s = await session(t);
  s.wake(); // The full snapshot is already in flight when the player acts.
  const first = s.claim();
  s.update();
  assert.ok((await first).ok);
  const duplicate = s.claim();
  assert.deepEqual(s.actions, [1, 2]);
  s.update();
  assert.equal((await duplicate).ok, false);
  assert.deepEqual(s.closed, []);
});

test('a suspended page can receive the wake, receipt and resume on separate frames', async t => {
  const s = await session(t);
  s.wake();
  const answer = s.claim();
  s.client.pause(true);
  s.advance(30_000);
  s.client.pause(false);
  s.receive(1); // Wake predates the choice. The hidden interval used no network time.
  s.client.step({}, performance.now());
  assert.deepEqual(s.closed, []);
  s.receive();
  assert.ok((await answer).ok);
  assert.deepEqual(s.actions, [1]);
});

test('a stored sequence without a receipt reports uncertainty instead of inferring success', async t => {
  const s = await session(t);
  let answer;
  s.claim().then(r => { answer = r; });
  s.sockets[0].mail.length = 0; // The process saved the choice but no reply reached the page.
  s.wake();
  s.receive();
  await Promise.resolve();
  assert.equal(answer?.ok, false);
  assert.deepEqual(s.arrivals, [3, 7]);
  assert.deepEqual(s.actions, [1]);
});

test('a lost acknowledgement is never replayed, even if the paused socket closes', async t => {
  const s = await session(t);
  const uncertain = s.claim();
  s.client.pause(true);
  s.sockets[0].close(1006);
  assert.equal((await uncertain).ok, false);
  s.advance(30_000);
  await s.client.pause(false);
  assert.equal(s.sockets.length, 2);
  s.attach();
  s.update();
  assert.deepEqual(s.arrivals, [3, 7]);
  assert.deepEqual(s.actions, [1]);
});

test('a returning socket that never supplies a world is replaced', async t => {
  const s = await session(t);
  s.client.pause(true);
  s.client.pause(false);
  s.advance(9100);
  assert.deepEqual(s.closed, [4000]);
});

test('a receipt just before disconnect waits for the new world without a second claim', async t => {
  const s = await session(t);
  let answer;
  s.claim().then(r => { answer = r; });
  s.receive();
  s.sockets[0].close(1006);
  await Promise.resolve();
  assert.equal(answer, undefined);
  await s.reconnect();
  assert.deepEqual(s.arrivals, [3, 7]);
  assert.equal(answer?.ok, true);
  const next = s.visit();
  s.update();
  assert.equal((await next).ok, true);
  assert.deepEqual(s.actions, [1, 1], 'a replacement socket starts its own sequence');
});

test('refreshing the room lifetime cannot suppress the update owed for a private conversation', async t => {
  const s = await session(t);
  const opening = s.claim();
  s.update();
  assert.ok((await opening).ok);
  let answer;
  s.visit().then(r => { answer = r; });
  s.refresh(); // An existing visitor refreshes the expiry between the reply and next tick.
  s.update();
  await Promise.resolve();
  assert.equal(answer?.ok, true);
});

test('an interrupted departure and navigation away from a moving boat preserve a single stationary vessel', async t => {
  const s = await session(t);
  const path = pathToQuay(s.client.space, s.self());
  function move(input) {
    s.client.step(input, performance.now());
    s.advance(100);
    s.receive();
  }
  for (let n = 0; n < 600; n++) {
    const p = s.self();
    if (siteAt(p) === 'harbour' && !p.swimming) break;
    while (path.length > 1 && distance(p, path[0]) < 1.15) path.shift();
    const q = path[0], r = distance(p,q), scale = 1 / Math.max(1.6, r);
    move({ x: (q.x - p.x) * scale, z: (q.z - p.z) * scale, sprint: r > 1.3 });
  }
  move({});
  assert.equal(siteAt(s.self()), 'harbour');
  const packet = s.client.act({ kind: 'passage' });
  s.update();
  assert.ok((await packet).ok);
  const launch = s.client.act({ kind: 'sail', id: 'roads' });
  s.receive();
  s.client.pause(true);
  s.wake();
  s.advance(30_000);
  s.client.pause(false);
  s.receive();
  assert.ok((await launch).ok);
  const start = { ...s.self() };
  for (let n = 0; n < 20; n++) move({ z: -1 });
  const here = { ...s.self() };
  assert.ok(distance(start, here) > 2);
  s.client.pause(true);
  s.client.pause(false);
  s.client.close(); // Page left before the resume arrived.
  s.receive();
  s.advance(30_000);
  assert.equal(s.sockets.length, 1);
  assert.equal(s.arrivals.length, 2);
  await s.reenter();
  for (let n = 0; n < 10; n++) move({});
  assert.deepEqual(Object.keys(s.client.space.ships), [here.id]);
  assert.ok(s.client.space.ships[here.id].still);
  assert.ok(distance(here, s.self()) < .01);
  assert.equal(s.self().stats.landings, 1);
  assert.deepEqual(s.actions, [1, 2]);
});
