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
import { RoomClient } from '../../../experiments/exile/frontier/room.js';
import { context } from '../../../experiments/exile/frontier/life.js';
import { conversation } from '../../../experiments/exile/frontier/story/treaty.js';
import { distance, siteAt } from '../../../experiments/exile/frontier/valley.js';
import { carrierSpot, holdRoad } from '../../../experiments/exile/frontier/wayfarers.js';
import { stops } from '../../../experiments/exile/frontier/road-stops.js';
import { arrivalTick } from '../../../experiments/exile/frontier/workdays.js';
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

async function session(t, { difficulty = 'hearth', prepare } = {}) {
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
  valley.w = openValley({ seed: 4, difficulty });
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
