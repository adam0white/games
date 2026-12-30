// Hold back individual messages between the real Valley and RoomClient.
// Node supplies the clock, in-memory storage and both ends of a local socket.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { openValley, snapshot, reopen } from '../../../experiments/exile/hf/host.js';
import { at, source, watchers } from '../../../experiments/exile/hf/ensemble-cast.js';
import { step, restoreRunCopy, exportRunCopy } from '../../../experiments/exile/hf/engine.js';
import { endings } from '../../../experiments/exile/hf/people-care.js';
import { recordPauses } from '../../../experiments/exile/hf/availability.js';
import { gone, unavailable } from '../../../experiments/exile/frontier/absence.js';
import { receiver } from '../../../experiments/exile/frontier/stream.js';
import { prime } from '../../../experiments/exile/hf/kernel.js';
import { addPlayer } from '../../../experiments/exile/frontier/simulation.js';
import { wireVersion } from '../../../experiments/exile/frontier/protocol.js';
import { RoomClient, PartyUpdate, enterRoom } from '../../../experiments/exile/frontier/room.js';
import { cartTicket } from '../../../experiments/exile/frontier/cart.js';
import { context } from '../../../experiments/exile/frontier/life.js';
import { conversation } from '../../../experiments/exile/frontier/story/treaty.js';
import { distance, siteAt } from '../../../experiments/exile/frontier/valley.js';
import { carrierSpot, holdRoad } from '../../../experiments/exile/frontier/wayfarers.js';
import { stops } from '../../../experiments/exile/frontier/road-stops.js';
import { arrivalTick } from '../../../experiments/exile/frontier/workdays.js';
import { CROSSING_TICKS, dockAt } from '../../../experiments/exile/frontier/navigation.js';
import { pathToQuay } from '../path-to-quay.mjs';

const hook = registerHooks({ resolve(specifier, context, next) {
  return specifier === 'cloudflare:workers'
    ? { url: 'data:text/javascript,export class DurableObject {}', shortCircuit: true }
    : next(specifier, context);
} });
const { Valley } = await import('../src/index.mjs').finally(() => hook.deregister());

test('save and night faults report the failing frame before abort without private details', async t => {
  const events = [];
  t.mock.method(console, 'error', (...args) => events.push(args));
  const valley = new Valley({
    storage: { kv: { get() {} } },
    abort(why) { events.push(why); throw Error(why); },
  }, {});
  function brokenWrite() {
    const fault = Error('SQLITE_FULL on private-fixture', { cause: Error('private-fixture') });
    fault.ticket = 'private-fixture';
    throw fault;
  }
  function brokenNight() {
    throw RangeError(JSON.stringify({ code: 'limit-exceeded', path: 'private-fixture' }));
  }
  valley.w = { tick: 41, get players() { return brokenNight(); } };
  valley.store.save = brokenWrite;
  assert.throws(() => valley.save(true), /Could not save the valley/);
  assert.equal(valley.lastSave, 0);
  assert.equal(valley.until, 0);
  await assert.rejects(valley.sleep({}, { id: 'private-fixture' }), /could not finish the night/);
  assert.equal(events.length, 4);
  for (const [i, frame, cause, message] of [
    [0, 'brokenWrite', 'SQLITE_FULL', 'Could not save the valley.'],
    [2, 'brokenNight', 'limit-exceeded', 'The valley could not finish the night.'],
  ]) {
    assert.equal(events[i + 1], message);
    assert.equal(events[i].length, 1);
    const [fault] = events[i];
    assert.ok(fault instanceof Error);
    assert.ok(fault.stack.includes(frame));
    assert.ok(fault.message.includes(cause));
    assert.doesNotMatch(fault.stack + JSON.stringify(fault), /private-fixture/);
    assert.equal(fault.cause, undefined);
  }
});

async function session(t, { difficulty = 'hearth', lived = false, prepare } = {}) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 100_000 });
  t.mock.method(performance, 'now', () => Date.now());
  const data = new Map(), sockets = [], actions = [], closed = [], arrivals = [];
  const ctx = {
    storage: {
      kv: {
        get: k => structuredClone(data.get(k)),
        put: (k,v) => data.set(k,structuredClone(v)),
        delete: k => data.delete(k),
      },
      setAlarm() {}, transactionSync: work => work(),
    },
    abort(why) { throw Error(why); },
    getWebSockets: () => sockets.filter(s => s.readyState === 1).map(s => s.peer),
  };
  let valley = new Valley(ctx, {}), nextSocket;
  valley.w = openValley({ seed: 4, difficulty, lived });
  const { id } = addPlayer(valley.w, 'p1');
  if (prepare) valley.w = prepare(valley.w);
  else prime(valley.w);
  valley.save(true);
  const orig = globalThis.WebSocket, location = globalThis.location;
  globalThis.location = new URL('https://example.invalid/exile/');
  globalThis.WebSocket = class {
    static CONNECTING = 0;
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
  function holdNight() {
    // Stop at an async yield. The real Worker test exercises all night
    // steps and the wall clock. Here the pause/pulse pair is deterministic.
    const gate = Promise.withResolvers();
    valley.progress = { type: 'night', percent: 30 };
    valley.night = gate.promise;
    return {
      report() { valley.send(sockets.at(-1).peer, valley.progress); receive(); },
      async finish() { valley.night = null; gate.resolve(); await gate.promise; receive(); },
    };
  }
  const peer = socket => valley.open(socket, 'p2', 0, true);
  function pump(ticks) {
    valley.clock -= (ticks - 1) * 50;
    advance(50);
  }
  return { peer, pump, get client() { return client; }, get world() { return valley.w; }, holdNight, self: () => client.space.players[id], claim, visit,
    attach, receive, wake, advance, update, actions, closed, arrivals, sockets, refresh, reconnect, reenter };
}

test('party prediction times a pulse at send, even when the drawing callback is late', async t => {
  const {client,advance,receive}=await session(t);
  const stamp=performance.now();
  advance(65);
  client.step({x:1},stamp);
  advance(10);
  receive();
  assert.equal(client.roundTrip,10,'time queued for drawing was counted as a round trip');
});

test('a previous pulse cannot time a newer one, including a wake request', async t => {
  const {client,advance,receive}=await session(t);
  const move=()=>client.step({x:1},performance.now());
  move();
  advance(4200);move();
  advance(10);receive(1);
  assert.equal(client.roundTrip,null,'the response to the old pulse arrived 10 ms after the next send');
  receive();
  assert.equal(client.roundTrip,null);
  advance(4200);move();
  advance(23);receive();
  assert.equal(client.roundTrip,23);
  client.pause(true);client.pause(false);
  receive(1);
  assert(client.online);
  move();
  advance(7);receive();
  assert.equal(client.roundTrip,null,'the returning world still had a pending reply');
  advance(4200);move();
  advance(19);receive();
  assert.equal(client.roundTrip,19);
});

test('a party walk reaches every visible frame without writing the projected or shared position', async t => {
  const s = await session(t);
  const { client } = s, initial = { ...s.self() };
  const x = initial.x, z = initial.z;
  const stride = () => {
    s.advance(8);
    client.step({ x: 1 }, performance.now());
    return client.local(.008, performance.now());
  };
  const right = Array.from({length:5},stride);
  for (const [index,p] of right.entries()) {
    const step = p.x - (right[index-1]?.x ?? x);
    assert(step > .01 && step < .049, 'No held positions or 50 ms jumps at 125 Hz');
    assert.equal(p.z,z);
    assert.equal(p.stamina,initial.stamina);
  }
  assert.equal(s.self().x, x);
  assert.equal(s.world.players.p1.x, x);
  s.advance(60);
  s.receive();
  assert(s.self().x > x);
  const before = structuredClone(s.self());
  client.step({ x: -1 }, performance.now());
  const reverse = client.local(.008);
  assert(reverse.x < right.at(-1).x);
  assert.deepEqual(s.self(), before);
  client.pause(true);
  assert.equal(client.local(.008), s.self());
});

test('a late room stops movement, refuses stale purchases locally and recovers on a real position', async t => {
  const s = await session(t);
  const { client } = s, states = [];
  client.handlers.waiting = waiting => states.push(waiting);
  // Keep movement and pulse replies on the socket while the client waits.
  const move = () => {
    s.advance(10);
    client.step({ x: 1, sprint: true }, performance.now());
    return client.local(.01);
  };
  let stop;
  for (let i = 0; i < 80; i++) {
    const p = move();
    if(i === 34) stop = p.x;
    if(i > 34) assert.equal(p.x, stop, 'no blind travel across the valley');
  }
  assert.deepEqual(states,[true]);
  assert.equal(client.input.x,0);
  assert.equal((await client.act({kind:'deal',side:'buy',key:'wood'})).ok,false);
  assert.deepEqual(s.actions,[]);
  s.receive();
  assert.deepEqual(states,[true,false]);
  const actual=s.self();
  assert(move().x > actual.x);
  assert.deepEqual(s.actions,[]);
});

test('a rest vote delayed across dawn cannot count toward the following night', async t => {
  const s = await session(t);
  addPlayer(s.world, 'p2');
  const night = s.holdNight();
  const vote = s.client.act({ kind: 'rest' });
  // Model the last batch of sleep while the first day's vote waits.
  s.world.day++;
  await night.finish();
  await new Promise(setImmediate);
  s.pump(0);
  s.receive();
  assert.equal((await vote).ok, false);
  assert.equal(s.self().sleepUntil, 0);
  assert.equal(s.client.space.day, 2);
  const fresh = s.client.act({ kind: 'rest' });
  await new Promise(setImmediate);
  s.pump(0);
  s.receive();
  assert.ok((await fresh).ok);
  assert.ok(s.self().sleepUntil > s.world.tick);
  assert.deepEqual(s.actions, [1, 2]);
});

test('a late rest withdrawal cannot cancel a new day’s request', async t => {
  const s = await session(t);
  // The client has yet to receive dawn. The authority already has a new vote.
  s.world.day++;
  s.world.players.p1.sleepUntil = 600;
  const stale = s.client.act({ kind: 'rest', cancel: true });
  s.pump(0);
  s.receive();
  assert.equal((await stale).ok, false);
  assert.equal(s.self().sleepUntil, 600);
  const fresh = s.client.act({ kind: 'rest', cancel: true });
  s.pump(0);
  s.receive();
  assert.ok((await fresh).ok);
  assert.equal(s.self().sleepUntil, 0);
});

test('pause then resume during one pending night gives a full world on the same socket', async t => {
  const s = await session(t);
  const night = s.holdNight();
  s.client.pause(true);
  s.client.pause(false);
  s.receive();
  assert.equal(s.client.online,false);
  await night.finish();
  assert.equal(s.client.online,true);
  assert.deepEqual(s.arrivals,[3,3]);
  assert.deepEqual(s.closed,[]);
});

test('night progress extends the wait for a resume snapshot', async t => {
  const s = await session(t);
  s.client.pause(true);
  const night = s.holdNight();
  s.client.pause(false);
  s.advance(5400);
  night.report();
  s.advance(5100);
  assert.deepEqual(s.closed,[]);
  await night.finish();
  assert.equal(s.client.online,true);
  assert.deepEqual(s.arrivals,[3,3]);
});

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

for (const previous of [undefined, wireVersion - 1]) {
  test('a retained socket cannot deliver a choice from ' + (previous ?? 'an unversioned page'), async t => {
    const s = await session(t);
    const ws = s.sockets[0], start = s.world.tick;
    const closed = [];
    // Hold back the page's choice until after restart. The page
    // has not yet received the new host's close notification.
    const send = ws.send.bind(ws);
    let delayed;
    ws.send = packet => { delayed = packet; };
    ws.peer.close = code => closed.push(code);
    if (previous === undefined) delete ws.saved.revision;
    else ws.saved.revision = previous;
    const late = s.claim();
    s.wake();
    send(delayed);
    s.advance(200);
    assert.equal(s.world.players.p1.bag.grain, 3);
    assert.equal(s.world.players.p1.online, false);
    assert.equal(s.world.tick, start);
    assert.equal(closed.length, 1);
    assert.deepEqual(ws.mail, []);
    s.client.close();
    assert.equal((await late).ok, false);
    await s.reenter();
    const choice = s.claim(); s.update();
    assert((await choice).ok);
    assert.equal(s.self().bag.grain, 7);
  });
}

test('a matching socket keeps its version through pause, wake and settlement', async t => {
  const s = await session(t, { lived: true });
  const ws = s.sockets[0];
  const saved = (seq, active) => assert.deepEqual(ws.saved, { revision: wireVersion, id: 'p1', seq, active });
  saved(0,true);
  s.client.pause(true); saved(0,false);
  s.wake(); s.client.pause(false); s.receive(); saved(0,true);
  const claim = s.claim(); s.update();
  assert((await claim).ok); saved(1,true);
  s.wake(); s.receive();
  assert.equal(s.self().bag.grain, 7);
  assert.deepEqual(s.actions, [1]);
  assert.deepEqual(s.closed, []);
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

test('hiding during the upgrade cancels the unfinished connection without another admission', async t => {
  const s = await session(t);
  s.client.pause(true);
  s.sockets[0].close(1006);
  await s.client.pause(false);
  const pending = s.sockets.at(-1);
  pending.readyState = WebSocket.CONNECTING;
  s.client.pause(true);
  assert.equal(pending.readyState, 3, 'a handshake left running can wake the empty valley');
  s.advance(30_000);
  assert.equal(s.sockets.length, 2, 'no retry in the background');
  assert.deepEqual(s.arrivals, [3]);
  await s.client.pause(false);
  assert.equal(s.sockets.length, 3);
  s.attach();
  s.update();
  assert.equal(s.client.online, true);
  assert.deepEqual(s.arrivals, [3, 3]);
  assert.deepEqual(s.actions, []);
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
  const departed = s.world.tick;
  const packet = s.client.act({ kind: 'passage', ticks: CROSSING_TICKS });
  s.update();
  assert.ok((await packet).ok);
  assert.equal(s.self().motion, 'ferry');
  assert.equal(s.self().until, departed + 125);
  for (let n = 1; n < CROSSING_TICKS - 1; n++) s.update();
  assert.equal(s.world.tick, departed + 124);
  assert.equal(s.self().motion, 'ferry');
  assert.equal(s.self().stats.landings, 0);
  s.update();
  assert.equal(s.world.tick, departed + 125);
  assert.equal(dockAt(s.self())?.id, 'roads');
  assert.equal(s.self().stats.landings, 1);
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

test('the last failed send stops catch-up on the tick saved for return', async t => {
  const s = await session(t, { lived: true });
  const order = s.client.act({ kind: 'craft', id: 'bread' });
  for (let i = 0; i < 35; i++) s.update();
  assert.ok((await order).ok);
  // The last pending tick of Craft triggers a state delta inside this batch.
  let failedAt;
  s.sockets[0].peer.send = () => {
    failedAt = s.world.tick;
    throw Error('Write failed');
  };
  s.pump(5);
  assert.equal(failedAt, 36);
  assert.equal(s.world.players.p1.online, false);
  assert.equal(s.world.tick, failedAt);
  s.client.close();
  s.wake();
  assert.equal(s.world.tick, failedAt);
});

test('a changed workshop route reaches a live room before the next movement frame', async t => {
  const s = await session(t), w = s.world;
  function pump() {
    s.client.step({}, performance.now());
    s.advance(50);
    const packets = s.sockets.at(-1).mail.map(raw => JSON.parse(raw));
    s.receive();
    return packets;
  }
  // Three real bookings can share a single state delta.
  let packets;
  const smith = world => world.carriers.find(c => c.trade === 'smith');
  for (let i = 0; !smith(w).trip && i < 300; i++) packets = pump();
  assert.ok(smith(w).trip);
  assert.deepEqual(packets.map(p => p.type), ['state']);
  assert.deepEqual(smith(s.client.space).trip, smith(w).trip);
  const booking = smith(w).trip;
  for (let i = 0; w.tick < booking.depart + 30 && i < booking.depart; i++) pump();
  assert(w.tick >= booking.depart + 30);
  // Stop just after a state broadcast, when only movement would go out.
  for (let i = 0; i < 60; i++) {
    packets = pump();
    if (packets.some(p => p.type === 'state')) break;
  }
  assert(packets.some(p => p.type === 'state'));
  const original = stops(booking)[0];
  const keys = Object.keys(w), seq = w.seq;
  const at = w.tick, position = carrierSpot(w, smith(w));
  holdRoad(w, smith(w), at, true);
  assert.deepEqual(Object.keys(w), keys);
  assert.deepEqual(pump().map(p => p.type), ['state']);
  const held = smith(s.client.space);
  assert.equal(arrivalTick(held.trip), Infinity);
  assert.equal(carrierSpot(s.client.space, held).meters, position.meters);
  const quiet = [];
  for (let i = 0; i < 8; i++) quiet.push(...pump().map(p => p.type));
  assert.deepEqual(quiet, ['frame', 'frame', 'frame', 'frame']);
  assert.equal(carrierSpot(s.client.space, smith(s.client.space)).meters, position.meters);
  holdRoad(w, smith(w), w.tick, false);
  assert.deepEqual(pump().map(p => p.type), ['state']);
  const c = smith(s.client.space), next = stops(c.trip)[0];
  assert.equal(w.seq, seq, 'no story event or delivery prompted these updates');
  assert.deepEqual(next, stops(smith(w).trip)[0]);
  assert.equal(next.from - original.from, 20);
  assert.equal(carrierSpot(s.client.space, c, next.from).resting, next.until);
  assert.equal(arrivalTick(c.trip), arrivalTick(smith(w).trip));
  assert.equal(Object.hasOwn(c.trip, 'stoppedAt'), false);
  assert.equal(Object.hasOwn(c, 'holds'), false);
});

test('both seats see short absences, recovery and losses at their public boundaries', async t => {
  const must = r => { assert(r.ok, JSON.stringify(r.error)); return r.value; };
  let patrol;
  function prepare(w) {
    addPlayer(w, 'p2');
    const image = snapshot(w);
    patrol = watchers(w).map(c => c.id);
    // All changes fit inside the usual 2.5 seconds between state packets.
    // The actor clocks have already crossed both edges at the first frame.
    function events(group, person, start, loss, until) {
      const run = must(restoreRunCopy(group.copy));
      const result = must(step(run, { until: at(until), inputs: [{
        id: 'absent', source, at: at(start), kind: 'body.received', payload: { person, evidenceId: 'absent',
          receipt: { type: 'fallen', cause: 'footing', observedUntil: at(start + 3) } },
      }, {
        id: 'last', source, at: at(until), kind: 'lifecycle.received',
        payload: { type: 'death', person: { kind: 'actor', id: loss },
          basis: { worldRevision: 0, evidence: { kind: 'evidence', id: 'terminal-test' } } },
      }] }));
      assert.equal(result.boundary.type, 'until');
      if (group === image.post) {
        endings(group.h, result.events);
        group.h.heard = w.day;
      } else recordPauses(group.h, result.events);
      group.h.at = group.h.until = result.at;
      group.copy = exportRunCopy(run, { recent: true });
    }
    events(image.post, 'ivo', 3, 'tam', 17);
    events(image.extra.civilians, 'dena', 7, 'lev', 19);
    events(image.extra.road, patrol[0], 11, patrol[1], 22);
    return reopen(image);
  }
  const s = await session(t, { difficulty: 'road', prepare });
  const read = receiver(), updates = [], packets = [];
  const people = ['ivo', 'dena', patrol[0], 'tam', 'lev', patrol[1]];
  const state = w => people.map(id => gone(w,id) ? 'gone' : unavailable(w,id) ? 'away' : 'here');
  s.peer({ readyState: 1, serializeAttachment() {}, send(raw) {
    assert.doesNotMatch(raw, /footing|observedUntil|terminal-test|body\.received/);
    const packet = JSON.parse(raw), view = read(packet);
    if (packet.type === 'state') packets.push({ tick: view.tick, status: state(view) });
  } });
  for (let i = 0; i < 25;) {
    // One delayed pump crosses both edges of the guard's three-tick fall.
    const ticks = i === 10 ? 5 : 1;
    s.pump(ticks);
    i += ticks;
    const mail = s.sockets.at(-1).mail;
    while (mail.length) {
      const type = JSON.parse(mail[0]).type;
      s.receive(1);
      if (type === 'state') updates.push({ tick: s.client.space.tick, status: state(s.client.space) });
    }
    assert.deepEqual(state(s.client.space), state(s.world), 'tick ' + i);
    assert.deepEqual(updates, packets);
  }
  assert.deepEqual(updates.map(p => p.tick), [1, 3, 6, 7, 10, 11, 14, 17, 20, 23]);
  assert.equal(updates[5].status[2], 'away');
  assert.equal(updates[6].status[2], 'here');
  assert.deepEqual(updates.at(-1).status, ['here','here','here','gone','gone','gone']);
});

test('a rest vote cleared on pause stays cleared after a fast return and Worker restart', async t => {
  const s = await session(t);
  addPlayer(s.world, 'p2');
  // Another connection keeps the room awake so the last-exit save cannot help.
  s.peer({ readyState: 1, serializeAttachment() {}, send() {} });
  const vote = s.client.act({ kind: 'rest' });
  await new Promise(setImmediate);
  s.pump(0);
  s.receive();
  assert.ok((await vote).ok);
  assert.ok(s.self().sleepUntil > s.world.tick);
  s.client.pause(true);
  await s.client.pause(false);
  s.receive();
  assert.equal(s.self().sleepUntil, 0);
  s.wake();
  s.receive();
  assert.equal(s.world.players.p1.sleepUntil, 0);
  assert.equal(s.self().sleepUntil, 0);
});

test('two clients on earlier rules pay their own fare, keep riding through restart and arrive on separate ticks', async t => {
  const s=await session(t),w=s.world,p=w.players.p1;
  const peer=addPlayer(w,'p2');
  p.visited.push('mill');peer.visited.push('mill');
  const task=s.claim();s.update();
  assert((await task).ok);
  const guest=new RoomClient({id:'p2',selector:'second'},{
    ready(){},update(){},lost(){},broken:why=>assert.fail(why),
  });
  t.after(()=>guest.close());
  await guest.connect();
  const sock=s.sockets.at(-1);
  sock.onopen();s.peer(sock.peer);
  function flush(){
    s.advance(50);
    for(const socket of s.sockets)
      while(socket.mail.length)socket.onmessage({data:socket.mail.shift()});
  }
  flush();
  assert.equal(s.sockets.length,2);
  const quote=c=>cartTicket(c.space,c.space.players[c.id],'mill');
  const offer=quote(s.client),second=quote(guest);
  assert.ok(!w.lived,'existing room on earlier rules');
  assert.ok(offer&&second,'both seats receive a timed quote');
  assert.equal(offer.fare,3);
  assert.equal(second.fare,3);
  assert.ok(offer.ticks>second.ticks&&second.ticks>0,'different starting seats');
  const initial=peer.bag.coin,coins=p.bag.coin,till=w.market.camp.coin;
  // Historical receipts only belong in the household file reader.
  for(const action of [{kind:'travel',id:'mill'},{kind:'travel',id:'mill',fare:2},{...second,ticks:undefined}]){
    const immediate=guest.act(action);
    flush();
    assert.equal((await immediate).ok,false);
    assert.equal(peer.cart,undefined);
    assert.equal(siteAt(peer),'camp');
    assert.equal(peer.bag.coin,initial);
  }
  p.skills.push('wind','rider','guide');
  const firstDeparture=w.tick,stale=s.client.act(offer),paid=guest.act(second);
  flush();
  assert.equal((await stale).ok,false);
  assert.equal((await paid).ok,true);
  assert.equal(siteAt(s.self()),'camp');
  assert.equal(s.self().cart,undefined);
  assert.equal(guest.space.players.p2.cart.id,'mill');
  assert.equal(guest.space.players.p2.until,firstDeparture+second.ticks);
  assert.equal(s.self().bag.coin,coins);
  assert.equal(guest.space.players.p2.bag.coin,initial-second.fare);
  assert.equal(w.market.camp.coin,till,'fare is held until arrival');
  const revised=quote(s.client);
  assert.equal(revised.fare,0);
  assert.equal(revised.ticks,offer.ticks);
  const nextDeparture=w.tick,free=s.client.act(revised),repeat=guest.act(second);
  flush();
  assert.equal((await free).ok,true);
  assert.equal((await repeat).ok,false);
  assert.equal(s.self().cart.id,'mill');
  assert.equal(s.self().until,nextDeparture+revised.ticks);
  assert.equal(s.self().bag.coin,coins);
  assert.equal(guest.space.players.p2.bag.coin,initial-second.fare);
  for(let i=0;i<8;i++)flush();
  const saved=w.tick;
  // Both riders see each other moving, but get no copy of the other's ticket.
  for(const other of [s.client.space.players.p2,guest.space.players.p1]){
    assert.equal(other.motion,'cart');
    assert.equal(other.until,w.players[other.id].until);
    assert.equal(other.cart,undefined);
  }
  assert.equal(w.events.filter(e=>e.kind==='travel').length,0);
  s.refresh();s.wake();
  assert.equal(s.world.tick,saved);
  assert.equal(s.world.players.p1.until,nextDeparture+revised.ticks);
  assert.equal(s.world.players.p2.until,firstDeparture+second.ticks);
  for(let i=saved;i<firstDeparture+second.ticks-1;i++)flush();
  assert.equal(s.world.tick,firstDeparture+second.ticks-1);
  assert.ok(s.world.players.p1.cart&&s.world.players.p2.cart);
  const before=s.world.market.camp.coin;
  flush();
  assert.equal(s.world.players.p2.cart,undefined);
  assert.equal(siteAt(guest.space.players.p2),'mill');
  assert.ok(s.world.players.p1.cart,'the later departure is still moving');
  assert.equal(s.world.market.camp.coin,before+second.fare);
  for(let i=s.world.tick;i<nextDeparture+revised.ticks;i++)flush();
  assert.equal(s.self().cart,undefined);
  assert.equal(siteAt(s.self()),'mill');
  assert.equal(s.world.events.filter(e=>e.kind==='travel').length,2);
  const settled=s.world.market.camp.coin;
  assert.equal(settled,before+second.fare,'free passage must not credit the stall');
  s.refresh();s.wake();
  assert.equal(siteAt(s.world.players.p1),'mill');
  assert.equal(siteAt(s.world.players.p2),'mill');
  assert.equal(s.world.players.p1.bag.coin,coins);
  assert.equal(s.world.players.p2.bag.coin,initial-second.fare);
  assert.equal(s.world.market.camp.coin,settled);
});

// In this transport-only fixture an unsuccessful upgrade produces the same
// close event a browser reports when the service refuses it.
async function roomTransport(t) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100_000 });
  t.mock.method(performance, 'now', () => Date.now());
  t.mock.method(crypto.subtle, 'digest', async () => new ArrayBuffer(32));
  t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected HTTP request during rejoin'));
  const sockets = [], sent = [], lost = [], broken = [], arrivals = [];
  const orig = globalThis.WebSocket, location = globalThis.location;
  globalThis.location = new URL('https://example.invalid/exile/');
  globalThis.WebSocket = class {
    static CONNECTING = 0;
    static OPEN = 1;
    readyState = 0;
    constructor() { sockets.push(this); }
    send(raw) { sent.push(JSON.parse(raw)); }
    close(code, reason) {
      this.readyState = 3;
      this.onclose?.({ code, reason });
    }
    attach(revision = wireVersion, id = 'p1') {
      this.readyState = 1;
      this.onopen();
      this.onmessage({ data: JSON.stringify({
        type: 'world', revision, id, seq: 0, stamp: 1,
        world: { players: { p1: {} } },
      }) });
    }
  };
  const room = new RoomClient({ id: 'p1', selector: 'fixture' }, {
    ready: world => arrivals.push(world),
    update() {}, lost: until => lost.push(until), broken: (message, reason) => broken.push({message, reason}),
  });
  t.after(() => {
    room.close();
    globalThis.WebSocket = orig;
    if (location) globalThis.location = location;
    else delete globalThis.location;
  });
  async function advance(ms) {
    t.mock.timers.tick(ms);
    await new Promise(setImmediate);
  }
  await room.connect();
  sockets[0].attach();
  async function exhaustQuick() {
    const first = performance.now(), previous = sockets.length;
    sockets.at(-1).close(1006);
    for (let i = 0; i < 6; i++) {
      await advance(i === 0 ? 1000 : 8500);
      assert.equal(sockets.length, previous + i + 1, 'quick retry missing');
      sockets.at(-1).close(1006);
    }
    return first;
  }
  return { room, sockets, sent, lost, broken, arrivals, advance, exhaustQuick };
}

test('a transient loss allows one final rejoin after the admission window and never replays an action', async t => {
  const s = await roomTransport(t);
  s.sockets[0].close(1006);
  await s.advance(1000);
  assert.equal(s.sockets.length, 2, 'ordinary reconnect stays quick');
  s.sockets.at(-1).attach();
  assert.equal(s.room.online, true);
  const pending = s.room.act({ kind: 'choice' });
  const first = await s.exhaustQuick();
  assert.equal((await pending).ok, false);
  assert.equal(s.broken.length, 0, 'the client abandoned the party before the admission window expired');
  assert.ok(s.lost.at(-1) >= first + 60_000, 'the waiting callback should report the retry deadline');
  const retries = s.sockets.length;
  s.room.pause(true);
  s.room.step({ x: 1 }, performance.now());
  assert.equal((await s.room.act({ kind: 'choice' })).ok, false);
  await s.advance(3000);
  assert.equal(s.sockets.length, retries, 'hidden page attempted another upgrade');
  await s.room.pause(false);
  await s.advance(0);
  assert.equal(s.sockets.length, retries, 'resume bypassed the admission wait');
  await s.advance(first + 59_999 - performance.now());
  assert.equal(s.sockets.length, retries, 'the final attempt came before the admission window expired');
  await s.advance(5001);
  assert.equal(s.sockets.length, retries + 1, 'no final automatic rejoin');
  assert.equal(s.room.online, false);
  s.sockets.at(-1).attach();
  assert.equal(s.room.online, true);
  assert.equal(s.arrivals.length, 3);
  assert.deepEqual(s.sent.map(packet => packet.type), ['act']);
  assert.equal(s.broken.length, 0);
});

test('a wire change before the Return socket opens also offers a reload', async t => {
  const version = 'Reload Exile for the latest version.';
  let response;
  t.mock.method(globalThis, 'fetch', async () => response);
  for (const [op, status, body, reload] of [
    ['resume', 409, {error:version}, true],
    ['resume', 200, {code:'ABCDEF2345', revision:wireVersion + 1}, true],
    ['resume', 409, {error:'That party belongs to the previous edition. Start a new valley.'}, false],
    ['resume', 401, {error:'This browser no longer has your seat.'}, false],
    ['resume', 410, {error:'This party has expired.'}, false],
    ['new', 409, {error:version}, false],
    ['enter', 409, {error:version}, false],
  ]) {
    response = Response.json(body, {status});
    await assert.rejects(enterRoom(op), e => (e instanceof PartyUpdate) === reload);
  }
});

test('only incompatible parties require a page reload before another admission', async t => {
  for (const [name, finish, reload] of [
    ['new world', ws => ws.attach(wireVersion + 1), true],
    ['retained outdated socket', ws => ws.close(4003, 'Reload the game and rejoin the party.'), true],
    ['expired', ws => ws.close(4003, 'This valley has expired.'), false],
    ['unknown reason', ws => ws.close(4003), false],
    ['another tab', ws => ws.close(4001), false],
    ['another seat', ws => ws.attach(wireVersion, 'p2'), false],
    ['policy', ws => ws.close(1008), false],
  ]) await t.test(name, async t => {
    const s = await roomTransport(t);
    const pending = s.room.act({kind:'choice'});
    finish(s.sockets[0]);
    assert.equal((await pending).ok, false);
    assert.equal(s.broken.length, 1);
    assert.equal(s.broken[0].reason === 'version', reload);
    assert.equal(s.arrivals.length, 1, 'replacement world entered play');
    await s.advance(120_000);
    assert.equal(s.sockets.length, 1, 'opened an extra socket');
    assert.deepEqual(s.sent.map(packet => packet.type), ['act']);
  });
});

test('the last rejoin has a finite budget and permanent failures stop immediately', async t => {
  for (const outcome of ['hidden', 'close', 4001, 4003, 'mismatch']) {
    await t.test(String(outcome), async t => {
      const s = await roomTransport(t);
      if (outcome === 'hidden' || outcome === 'close') {
        const first = await s.exhaustQuick();
        const retries = s.sockets.length;
        assert.equal(s.broken.length, 0);
        if (outcome === 'close') {
          s.room.close();
        } else {
          s.room.pause(true);
        }
        await s.advance(first + 65_000 - performance.now());
        assert.equal(s.sockets.length, retries);
        if (outcome === 'hidden') {
          await s.room.pause(false);
          await s.advance(1000);
          assert.equal(s.sockets.length, retries + 1, 'foreground did not resume the final attempt');
          s.sockets.at(-1).close(1006);
          assert.equal(s.broken.length, 1, 'last failure should end the connection');
        }
      } else {
        if (outcome === 'mismatch') s.sockets[0].attach(wireVersion - 1);
        else s.sockets[0].close(outcome);
        assert.equal(s.broken.length, 1);
      }
      const tries = s.sockets.length;
      await s.advance(120_000);
      assert.equal(s.sockets.length, tries, 'a terminal or cancelled connection tried again');
      assert.deepEqual(s.sent, []);
    });
  }
});
