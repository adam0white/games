import test from 'node:test';
import assert from 'node:assert/strict';
import { mockRoom } from './helpers/room.mjs';
import { HAUL_VERSION, unpackFrame } from '../public/haul/play/wire.js';
import { SUGAR_BATCH, SPENDS } from '../public/haul/play/rules.js';
import { HZ, ROUND_TICKS, createHaul, stepHaul, botOrders } from '../public/haul/play/sim.js';
import { practiceOrders } from '../public/haul/play/practice.js';
import { connectPractice } from '../public/haul/play/practice-transport.js';

function table(t) {
  const host = mockRoom(t);
  host.world = null;
  host.mode = null;
  return host;
}
const request = (host, extra = '', version = HAUL_VERSION) => host.fetch(new Request(
  'https://room/?name=enam-0&mode=haul&v=' + version + extra));
const frame = c => unpackFrame(JSON.parse(c.ws.sent.filter(s => s.startsWith('[')).at(-1)));
async function enter(host, extra) {
  assert.equal((await request(host, extra)).status, 101);
  return [...host.haul.clients.values()].at(-1);
}

test('local practice matches the room frames and cloth replay for the same seed and orders', async t => {
  const host = table(t);
  t.mock.method(crypto, 'getRandomValues', values => { values[0] = 7; return values; });
  assert.equal((await host.fetch(new Request(
    'https://room/?name=enam-0&mode=haul-practice&v=' + HAUL_VERSION))).status, 101);
  const room = host.haul, [client] = room.clients.values();
  const doc = { hidden: false };
  globalThis.document = doc;
  t.after(() => { delete globalThis.document; });
  let tick;
  t.mock.method(globalThis, 'setInterval', (fn, delay) => {
    assert.equal(delay, 1000 / HZ);
    tick = fn;
    return 1;
  });
  t.mock.method(globalThis, 'clearInterval', () => { tick = null; });
  const frames = [], statuses = [];
  let events = [];
  const local = connectPractice({
    onStatus: status => statuses.push(status),
    onEvent: event => events.push(event),
    onState(state, seat, humans, reassigned) {
      assert.equal(seat, client.seat);
      assert.equal(reassigned, false);
      frames.push({ state, humans, events });
      events = [];
    },
  });
  t.after(() => local.close());
  await Promise.resolve();
  assert.deepEqual(statuses, ['connected']);
  doc.hidden = true;
  for (let i = 0; i < HZ * 15; i++) tick();
  assert.equal(frames.length, 1, 'a hidden page retains the opening frame');
  doc.hidden = false;
  const order = (op, value) => host.webSocketMessage(client.ws, JSON.stringify([room.round, op, value]));
  function finish() {
    for (let i = 0; !room.state.result && i < 2000; i++) {
      room.tick();
      tick();
    }
    assert.ok(room.state.result);
    assert.equal(tick, null, 'the local clock stops at the horn');
    assert.deepEqual(frames, client.ws.sent.filter(message => message.startsWith('['))
      .map(message => unpackFrame(JSON.parse(message))));
  }
  finish();
  assert.equal(local.again(true), true);
  assert.equal(local.again(true), false);
  order('again', 1);
  await Promise.resolve();
  assert.equal(local.allocate(20), true);
  order('pull', 20);
  assert.equal(local.spend('rush'), false);
  order('spend', 'rush');
  finish();
  assert.ok(frames.at(-1).state.series);
  assert.ok(frames.at(-1).state.cracker.owner !== null);
});

test('two clients see the same grips, banks, result and consensual rematch', async t => {
  const host = table(t);
  const a = await enter(host);
  host.webSocketMessage(a.ws, '[1,"pull",12]');
  for (let i = 0; i < 20; i++) host.haul.tick();
  const b = await enter(host);
  assert.deepEqual([a.seat, b.seat], [0, 1]);
  assert.equal((await request(host)).status, 409);
  assert.equal(frame(b).state.tick, 20);
  assert.equal(frame(b).state.pull[b.seat], host.haul.state.pull[b.seat], 'seat inherits the bot allocation');
  host.webSocketMessage(b.ws, '[1,"pull",4]');
  host.webSocketMessage(a.ws, '[1,"pull",20]');
  let contested = false;
  while (!host.haul.state.result) {
    host.haul.tick();
    contested ||= host.haul.state.grips.every(n => n > 0);
  }
  assert.ok(contested);
  const end = frame(a).state;
  assert.deepEqual(end, frame(b).state);
  assert.equal(end.tick, ROUND_TICKS);
  assert.deepEqual(end.result, host.haul.state.result);
  assert.equal(end.deliveries[0].cracker, 1);
  assert.ok(end.decisive);
  host.webSocketMessage(a.ws, '[1,"again"]');
  assert.equal(host.haul.round, 1);
  assert.equal(JSON.parse(a.ws.sent.at(-1)).kind, 'waiting');
  host.webSocketMessage(b.ws, '[1,"again"]');
  assert.equal(frame(a).state.round, 2);
  assert.ok(host.haul.state.difficulty.value > 1);
  assert.equal(frame(a).state.difficulty.value, host.haul.state.difficulty.value);
  assert.deepEqual(frame(b).state.banks, [0, 0]);
  assert.notEqual(frame(a).state.layout, end.layout);
  host.webSocketMessage(a.ws, '[1,"pull",20]');
  assert.equal(host.haul.state.pull[0], 0, 'stale round cannot order');
});

test('a paused Haul round retains the same seat and accepted job until resume expiry', async t => {
  const host = table(t);
  const c = await enter(host);
  host.webSocketMessage(c.ws, '[1,"pull",7]');
  host.webSocketClose(c.ws, 1000, '');
  assert.equal(host.haul.timer, null);
  assert.equal((await request(host)).status, 409);
  t.mock.timers.tick(5000);
  const resumed = await enter(host, '&resume=' + c.token);
  assert.deepEqual([resumed.token, resumed.seat], [c.token, c.seat]);
  assert.equal(frame(resumed).state.pull[c.seat], 7);
  assert.equal(frame(resumed).state.tick, 0);
  host.webSocketError(resumed.ws);
  t.mock.timers.tick(12_001);
  assert.equal(host.haul.state, null);
  assert.equal((await request(host, '&resume=' + c.token)).status, 410);
  const fresh = await enter(host);
  assert.notEqual(fresh.token, c.token);
  assert.deepEqual(frame(fresh).state.banks, [0, 0]);
});

test('a Practice room keeps its bot across admission, reconnect and rematch', async t => {
  const host = table(t);
  const joinPractice = (extra = '') => host.fetch(new Request(
    'https://room/?name=enam-0&mode=haul-practice&v=' + HAUL_VERSION + extra));
  assert.equal((await joinPractice()).status, 101);
  const room = host.haul, [client] = room.clients.values();
  assert.equal(room.stats().cap, 1);
  assert.equal((await joinPractice()).status, 409);
  assert.equal((await request(host)).status, 421);
  host.webSocketClose(client.ws, 1006);
  assert.equal((await joinPractice()).status, 409);
  assert.equal((await joinPractice('&resume=' + client.token)).status, 101);
  const [resumed] = room.clients.values();
  assert.equal(resumed.seat, client.seat);
  const expected = createHaul(room.state.seed, { layout: room.state.layout });
  const decisions = [];
  while (!expected.result) {
    practiceOrders(expected, 1, e => decisions.push(e));
    stepHaul(expected);
  }
  while (!room.state.result) room.tick();
  const observed = resumed.ws.sent.filter(s => s.startsWith('['))
    .flatMap(s => unpackFrame(JSON.parse(s)).events)
    .filter(e => e.seat === 1 && (e.type === 'slider' || e.type === 'spend'));
  assert.ok(decisions.some(e => e.type === 'slider') && decisions.some(e => e.type === 'spend'));
  assert.deepEqual(observed, decisions);
  assert.deepEqual(frame(resumed).state.banks, expected.banks);
  assert.equal(frame(resumed).state.mode, 'practice');
  vote(host, resumed, true);
  assert.equal(frame(resumed).state.round, 2);
  assert.equal(frame(resumed).state.mode, 'practice');
  assert.deepEqual(frame(resumed).humans, [true, false]);
  assert.equal((await joinPractice()).status, 409);
});

test('late arrival opens another table; a human can replace a stale connection during a contest', async t => {
  const host = table(t);
  const c = await enter(host);
  for (let i = 0; i < 200; i++) host.haul.tick();
  assert.equal((await request(host)).status, 409);
  const resumed = await enter(host, '&resume=' + c.token);
  host.webSocketClose(c.ws, 4001, 'replaced');
  assert.equal(host.people(), 1);
  assert.equal(frame(resumed).state.tick, 200);
  const reports = [];
  host.directory = { report: async (...args) => { reports.push(args); } };
  assert.equal((await request(host, '', HAUL_VERSION + 1)).status, 421);
  assert.deepEqual(reports.at(-1).slice(0, 3), ['enam-0', 1, HAUL_VERSION]);
  const other = await host.fetch(new Request('https://room/?mode=classic&name=enam-0'));
  assert.equal(other.status, 421);
  host.webSocketMessage(resumed.ws, '[1,1,1,"haul"]');
  assert.equal(resumed.ws.closed, 1008);
  assert.equal(host.people(), 0);
});

test('a player waiting for a rematch starts after the other seat expires', async t => {
  const host = table(t), a = await enter(host), b = await enter(host);
  for (let i = 0; i < ROUND_TICKS; i++) host.haul.tick();
  host.webSocketMessage(a.ws, '[1,"again"]');
  host.webSocketClose(b.ws, 1006);
  assert.equal(frame(a).state.round, 1);
  for (let i = 0; i < 13; i++) {
    host.webSocketMessage(a.ws, 'p');
    t.mock.timers.tick(1000);
  }
  assert.equal(frame(a).state.round, 2);
  assert.deepEqual(frame(a).humans, [true, false]);
  assert.equal((await request(host, '&resume=' + b.token)).status, 410);
});

test('a reserved seat keeps its rematch vote and joins round two with its rival', async t => {
  const host = table(t), a = await enter(host), b = await enter(host);
  for (let i = 0; i < ROUND_TICKS; i++) host.haul.tick();
  host.webSocketMessage(a.ws, '[1,"again"]');
  host.webSocketClose(a.ws, 1006);
  host.webSocketMessage(b.ws, '[1,"again"]');
  assert.equal(frame(b).state.round, 1);
  const back = await enter(host, '&resume=' + a.token);
  assert.equal(frame(back).state.round, 2);
  assert.deepEqual(frame(back), frame(b));
  assert.equal(host.stat.closedByClient, 1);
});

test('an idle rival can leave or time out without evicting the waiting voter', async t => {
  const host = table(t), a = await enter(host), b = await enter(host);
  for (let i = 0; i < ROUND_TICKS; i++) host.haul.tick();
  host.webSocketMessage(a.ws, '[1,"again"]');
  host.haul.finishedAt = Date.now() - 91_000;
  host.haul.checkPeers(Date.now());
  assert.equal(b.ws.closed, 4003);
  assert.equal(frame(a).state.round, 2);
  assert.equal(host.people(), 1);
});

test('an occupied table keeps its crews and reserves the disconnected seat until resume', async t => {
  const host = table(t), reports = [];
  host.directory = { report: async (...args) => { reports.push(args); } };
  const a = await enter(host), b = await enter(host);
  host.webSocketMessage(b.ws, '[1,"pull",12]');
  for (let i = 0; i < 41; i++) host.haul.tick();
  const team = host.haul.state.crews[b.seat], positions = team.map(c => c.x);
  assert.equal(host.haul.state.pull[b.seat], 12, 'an allocation persists beyond the steering timeout');
  host.webSocketClose(b.ws, 1006);
  assert.deepEqual(reports.at(-1).slice(5, 7), [1, false]);
  assert.equal(reports.at(-1)[1], 1);
  assert.equal((await request(host)).status, 409);
  for (let i = 0; i < 20; i++) host.haul.tick();
  const back = await enter(host, '&resume=' + b.token);
  assert.equal(back.seat, b.seat);
  assert.equal(host.haul.state.crews[back.seat], team);
  assert.notDeepEqual(team.map(c => c.x), positions);
  assert.equal(frame(back).state.difficulty.value, 1);
  assert.deepEqual(frame(back), frame(a));
  assert.deepEqual(reports.at(-1).slice(5, 7), [0, false]);
});

test('a second Haul lag kick ends the resume across a socket replacement and ordinary disconnect', async t => {
  const host = table(t), a = await enter(host);
  const missPings = () => {
    for (let i = 0; i < 260; i++) t.mock.timers.tick(50);
  };
  missPings();
  assert.equal(a.ws.closed, 4004);
  const retry = await enter(host, '&resume=' + a.token);
  const replacement = await enter(host, '&resume=' + a.token);
  assert.equal(retry.ws.closed, 4001);
  host.webSocketClose(replacement.ws, 1006);
  const again = await enter(host, '&resume=' + a.token);
  missPings();
  assert.equal(again.ws.closed, 4006);
  assert.equal(host.stat.kickNoPing, 2);
  assert.equal((await request(host, '&resume=' + a.token)).status, 410);
});

test('a Haul timeout detected by the page spends the same lag retry as a room kick', async t => {
  const host = table(t), a = await enter(host);
  host.webSocketClose(a.ws, 4004, 'timeout');
  const retry = await enter(host, '&resume=' + a.token);
  for (let i = 0; i < 260; i++) t.mock.timers.tick(50);
  assert.equal(retry.ws.closed, 4006);
  assert.equal((await request(host, '&resume=' + a.token)).status, 410);
  const fresh = await enter(host);
  host.webSocketClose(fresh.ws, 4006, 'timeout');
  assert.equal((await request(host, '&resume=' + fresh.token)).status, 410);
});

test('an absent nonvoter cannot extend the result deadline by resuming and dropping again', async t => {
  const host = table(t), a = await enter(host), b = await enter(host);
  while (!host.haul.state.result) host.haul.tick();
  host.webSocketMessage(a.ws, '[1,"again"]');
  host.webSocketClose(b.ws, 1006);
  for (let second = 1; second <= 91; second++) {
    host.webSocketMessage(a.ws, 'p');
    t.mock.timers.tick(1000);
    if (second % 10 === 0 && second < 90) {
      const back = await enter(host, '&resume=' + b.token);
      host.webSocketClose(back.ws, 1006);
    }
  }
  assert.equal(frame(a).state.round, 2);
  assert.equal((await request(host, '&resume=' + b.token)).status, 410);
});

test('accepted order traffic from two seats stays below 2000 bytes/client/s including server frame headers', async t => {
  const host = table(t), a = await enter(host), b = await enter(host);
  const seconds = 10;
  for (let i = 0; i < 10 * seconds; i++) {
    for (const c of [a, b]) host.webSocketMessage(c.ws, JSON.stringify([1, 'pull', i % 2 ? 20 : 1]));
    t.mock.timers.tick(50);
    t.mock.timers.tick(50);
  }
  assert.equal(host.stat.kickRate, 0);
  for (const c of [a, b]) {
    const bytes = c.ws.sent.reduce((total, s) => total + Buffer.byteLength(s) + (s.length < 126 ? 2 : 4), 0);
    assert.ok(bytes / seconds < 2000, `${bytes / seconds} bytes/client/s`);
  }
});

test('the same seat retains its input rate bucket on both replacement and reserved resume', async t => {
  const host = table(t), a = await enter(host);
  for (let i = 0; i < 18; i++) host.webSocketMessage(a.ws, 'p');
  const replaced = await enter(host, '&resume=' + a.token);
  host.webSocketMessage(replaced.ws, 'p');
  host.webSocketClose(replaced.ws, 1006);
  const back = await enter(host, '&resume=' + a.token);
  host.webSocketMessage(back.ws, 'p');
  assert.equal(host.stat.kickRate, 0);
  host.webSocketMessage(back.ws, 'p');
  assert.equal(host.stat.kickRate, 1);
});

test('a failed first send cannot deliver an eventless horn ahead of the bank to the surviving seat', async t => {
  const host = table(t), a = await enter(host), b = await enter(host), room = host.haul;
  room.state.tick = room.state.difficulty.roundTicks - 1;
  room.state.dust[b.seat] = SUGAR_BATCH - 1;
  Object.assign(room.state.crews[b.seat][0], { job: 'sugar', phase: 'back', x: 1, y: 0 });
  const before = b.ws.sent.length;
  t.mock.method(console, 'error', () => {});
  a.ws.send = () => { throw new Error('broken socket'); };
  room.tick();
  assert.equal(host.stat.sendFailed, 1);
  const first = unpackFrame(JSON.parse(b.ws.sent[before]));
  assert.equal(first.state.result.winner, b.seat);
  assert.deepEqual(first.events.filter(e => e.type === 'bank' || e.type === 'horn').map(e => e.type), ['bank', 'horn']);
});

test('the directory learns an occupied early table is open when the other reservation expires', async t => {
  const host = table(t), reports = [];
  host.directory = { report: async (...args) => { reports.push(args); } };
  const a = await enter(host), b = await enter(host);
  host.webSocketClose(a.ws, 1006);
  host.webSocketClose(b.ws, 1006);
  t.mock.timers.tick(11_100);
  await enter(host, '&resume=' + a.token);
  assert.deepEqual(reports.at(-1).slice(5, 7), [1, false]);
  for (let i = 0; i < 20; i++) t.mock.timers.tick(50);
  assert.equal(host.haul.joinable(), true);
  assert.deepEqual(reports.at(-1).slice(5, 7), [0, true]);
});

test('reservation expiry reaches the directory before the final admission tick', async t => {
  const host = table(t), reports = [];
  host.directory = { report: async (...args) => { reports.push(args); } };
  const a = await enter(host), b = await enter(host), room = host.haul;
  while (room.state.tick < 194) room.tick();
  host.webSocketClose(a.ws, 1006);
  host.webSocketClose(b.ws, 1006);
  t.mock.timers.tick(11_800);
  await enter(host, '&resume=' + a.token);
  for (let i = 0; i < 3; i++) t.mock.timers.tick(50);
  await enter(host, '&resume=' + a.token);
  t.mock.timers.tick(49);
  await enter(host, '&resume=' + a.token);
  assert.deepEqual(reports.at(-1).slice(5, 7), [1, false]);
  t.mock.timers.tick(1);
  assert.deepEqual(reports.at(-1).slice(5, 7), [0, true]);
  t.mock.timers.tick(50);
  assert.equal(room.state.tick, 199);
  const newcomer = await enter(host);
  assert.equal(newcomer.seat, b.seat);
  assert.notEqual(newcomer.token, b.token);
});

test('a reservation timer that wakes before its wall-clock deadline rearms for the remainder', async t => {
  const host = table(t), a = await enter(host);
  host.webSocketClose(a.ws, 1006);
  const readNow = Date.now;
  const clock = t.mock.method(Date, 'now', () => readNow() - 1);
  t.mock.timers.tick(12_000);
  assert.equal(host.haul.ghosts.size, 1);
  clock.mock.restore();
  t.mock.timers.tick(1);
  assert.equal(host.haul.state, null);
});

test('an unvoted live seat cannot beat the expiry timer with a late vote', async t => {
  const host = table(t), a = await enter(host), b = await enter(host);
  while (!host.haul.state.result) host.haul.tick();
  host.webSocketMessage(a.ws, '[1,"again"]');
  host.haul.finishedAt = Date.now() - 90_001;
  host.webSocketMessage(b.ws, '[1,"again"]');
  assert.equal(b.ws.closed, 4003);
  assert.deepEqual(frame(a).humans, [true, false]);
});

// Resolve the last tick with an actual trip to the indicated nest. A null
// winner leaves both banks empty and exercises the normal horn tie.
function finishRound(room, winner) {
  const s = room.state;
  s.tick = s.difficulty.roundTicks - 1;
  if (winner !== null) {
    s.dust[winner] = SUGAR_BATCH - 1;
    Object.assign(s.crews[winner][0], { x: 2 * winner - 1, y: 0, job: 'sugar', phase: 'back' });
  }
  room.tick();
  assert.equal(s.result.winner, winner);
}
function vote(host, client, cloth = false) {
  host.webSocketMessage(client.ws, JSON.stringify(cloth
    ? [host.haul.round, 'again', 1] : [host.haul.round, 'again']));
}

test('the ordinary table stays centred unless both voters choose the cloth', async t => {
  const host = table(t), a = await enter(host), b = await enter(host);
  finishRound(host.haul, 0);
  vote(host, a, true);
  assert.equal(host.haul.round, 1);
  assert.equal(host.people(), 2);
  assert.equal(JSON.parse(a.ws.sent.at(-1)).kind, 'waiting');
  vote(host, b);
  assert.equal(host.haul.round, 2);
  assert.equal(frame(a).state.series, undefined);
  assert.equal(frame(a).state.cracker.x, 0);
  finishRound(host.haul, 1);
  vote(host, a);
  vote(host, b);
  assert.equal(host.haul.round, 3);
  assert.equal(frame(a).state.series, undefined);
  assert.equal(frame(a).state.cracker.x, 0);
});

test('consenting votes survive reservations and the same cloth follows both winners and a tie', async t => {
  const host = table(t), a = await enter(host), b = await enter(host), room = host.haul;
  const { seed, layout } = room.state;
  room.state.cracker.x = -0.54;
  room.tick();
  finishRound(room, 0);
  vote(host, a, true);
  host.webSocketClose(a.ws, 1006);
  vote(host, b, true);
  const back = await enter(host, '&resume=' + a.token);
  const second = frame(back).state;
  assert.deepEqual([second.seed, second.layout, second.cracker.x], [seed, layout, 0.1]);
  assert.deepEqual(second.series, { game: 2, wins: [1, 0], draws: 0, groove: [-0.54, 0.1], finished: false });
  room.state.cracker.x = 0.64;
  room.tick();
  finishRound(room, 1);
  assert.deepEqual(frame(b).state.series.wins, [1, 1]);
  room.tick(); // duplicate wake after the horn
  assert.deepEqual(room.state.series.wins, [1, 1]);
  vote(host, b, true);
  vote(host, back, true);
  assert.equal(frame(b).state.cracker.x, -0.1);
  assert.deepEqual(frame(b).state.series.groove, [-0.54, 0.64]);
  finishRound(room, null);
  vote(host, back, true);
  vote(host, b, true);
  const fourth = frame(b).state;
  assert.equal(fourth.cracker.x, 0);
  assert.deepEqual(fourth.series, { game: 4, wins: [1, 1], draws: 1, groove: [-0.54, 0.64], finished: false });
  finishRound(room, 1);
  vote(host, back, true);
  vote(host, b);
  assert.equal(frame(b).state.series, undefined);
  assert.equal(frame(b).state.cracker.x, 0);
  assert.equal(frame(b).state.layout, 'short-haul', 'ordinary alternation resumes in round five');
});

test('solo cloth closes fresh matchmaking and a clinch starts a fresh cloth only on a vote', async t => {
  const host = table(t), a = await enter(host), room = host.haul;
  const firstSeed = room.state.seed;
  finishRound(room, 1);
  vote(host, a, true);
  assert.equal(room.round, 2);
  assert.equal((await request(host)).status, 409);
  assert.equal(frame(a).state.series.game, 2);
  host.webSocketClose(a.ws, 1006);
  const back = await enter(host, '&resume=' + a.token);
  assert.equal(frame(back).state.series.game, 2);
  finishRound(room, 1);
  vote(host, back, true);
  assert.equal(frame(back).state.seed, firstSeed);
  finishRound(room, 1);
  assert.deepEqual(frame(back).state.series.wins, [0, 3]);
  assert.equal(frame(back).state.series.finished, true);
  assert.equal(room.round, 3);
  t.mock.method(crypto, 'getRandomValues', bytes => { bytes[0] = (firstSeed + 1) >>> 0; return bytes; });
  vote(host, back, true);
  const fresh = frame(back).state;
  assert.equal(fresh.seed, (firstSeed + 1) >>> 0);
  assert.equal(fresh.cracker.x, 0);
  assert.deepEqual(fresh.series, { game: 1, wins: [0, 0], draws: 0, groove: [0, 0], finished: false });
});

test('after a human reservation expires the survivor starts a fresh five-game solo cloth', async t => {
  const host = table(t), a = await enter(host), b = await enter(host), room = host.haul;
  finishRound(room, null);
  host.webSocketClose(b.ws, 1006);
  vote(host, a, true);
  assert.equal(room.round, 1);
  for (let second = 0; second < 13; second++) {
    host.webSocketMessage(a.ws, 'p');
    t.mock.timers.tick(1000);
  }
  assert.equal(room.round, 2);
  for (let game = 1; game <= 5; game++) {
    assert.equal(frame(a).state.series.game, game);
    assert.equal(frame(a).state.cracker.x, 0);
    finishRound(room, null);
    assert.equal(frame(a).state.series.finished, game === 5);
    assert.equal(frame(a).state.series.draws, game);
    if (game < 5) vote(host, a, true);
  }
  vote(host, a);
  assert.equal(frame(a).state.series, undefined);
  assert.equal((await request(host)).status, 101);
});

test('a departed ordinary voter cannot contribute the head-to-head result to a solo cloth', async t => {
  const host = table(t), a = await enter(host), b = await enter(host), room = host.haul;
  finishRound(room, a.seat);
  vote(host, a);
  host.webSocketClose(a.ws, 1006);
  for (let i = 0; i < 12; i++) {
    host.webSocketMessage(b.ws, 'p');
    t.mock.timers.tick(1000);
  }
  vote(host, b, true);
  const next = frame(b).state;
  assert.equal(next.cracker.x, 0);
  assert.deepEqual(next.series, { game: 1, wins: [0, 0], draws: 0, groove: [0, 0], finished: false });
});

test('a replacement human starts a fresh cloth and can retain subsequent results with the same opponent', async t => {
  const host = table(t), a = await enter(host), b = await enter(host), room = host.haul;
  host.webSocketMessage(a.ws, '[1,"pull",12]');
  room.tick();
  host.webSocketClose(a.ws, 4006, 'timeout');
  const replacement = await enter(host);
  assert.equal(replacement.seat, a.seat);
  finishRound(room, b.seat);
  vote(host, b, true);
  vote(host, replacement, true);
  assert.deepEqual(frame(b).state.series, { game: 1, wins: [0, 0], draws: 0, groove: [0, 0], finished: false });
  finishRound(room, replacement.seat);
  vote(host, replacement, true);
  vote(host, b, true);
  assert.equal(frame(b).state.series.game, 2);
  assert.deepEqual(frame(b).state.series.wins, [1, 0]);
});

test('a permanent departure during a live series ends its tally before the bot finishes the game', async t => {
  const host = table(t), a = await enter(host), b = await enter(host), room = host.haul;
  finishRound(room, b.seat);
  vote(host, a, true);
  vote(host, b, true);
  assert.deepEqual(frame(b).state.series.wins, [0, 1]);
  host.webSocketClose(a.ws, 1006);
  for (let i = 0; i < 12; i++) {
    host.webSocketMessage(b.ws, 'p');
    t.mock.timers.tick(1000);
  }
  assert.equal(frame(b).state.series, undefined);
  finishRound(room, b.seat);
  assert.equal(frame(b).state.series, undefined);
  vote(host, b, true);
  assert.deepEqual(frame(b).state.series, { game: 1, wins: [0, 0], draws: 0, groove: [0, 0], finished: false });
});

test('a voter can withdraw cloth consent before the other vote, including across socket replacement', async t => {
  const host = table(t), a = await enter(host), b = await enter(host);
  finishRound(host.haul, null);
  vote(host, a, true);
  const back = await enter(host, '&resume=' + a.token);
  vote(host, back);
  vote(host, back, true);
  vote(host, b, true);
  assert.equal(frame(b).state.round, 2);
  assert.equal(frame(b).state.series, undefined);
  assert.deepEqual(frame(b).humans, [true, true]);
});

test('a seat pays once for an active effect, and reconnect sees its expiry and balance', async t => {
  const host = table(t), a = await enter(host), b = await enter(host), room = host.haul;
  room.state.banks[0] = SPENDS.grip.cost;
  host.webSocketMessage(a.ws, '[1,"pull",12]');
  for (let tick = 0; tick < 180 && !room.state.grips[0]; tick++) room.tick();
  host.webSocketMessage(a.ws, '[1,"spend","grip"]');
  host.webSocketMessage(a.ws, '[1,"spend","grip"]');
  room.broadcast();
  const accepted = frame(b).events.filter(e => e.type === 'spend');
  assert.equal(accepted.length, 1);
  assert.equal(accepted[0].cost, SPENDS.grip.cost);
  const back = await enter(host, '&resume=' + a.token);
  const resumed = frame(back).state;
  assert.deepEqual(resumed.effects, room.state.effects);
  assert.ok(resumed.effects[0].grip > resumed.tick);
  assert.equal(resumed.effects[1].grip, 0);
  assert.deepEqual(resumed.banks, room.state.banks);
});

for (const command of [[1, 'pull', -1], [1, 'pull', 21], [1, 'pull', 4.5], [1, 'spend', 'other'], [1, 1, 'sugar']]) {
  test('invalid allocation or spend is refused: ' + JSON.stringify(command), async t => {
    const host = table(t), a = await enter(host);
    host.webSocketMessage(a.ws, JSON.stringify(command));
    assert.equal(a.ws.closed, 1008);
  });
}

test('forced harvest resolves at eightfold speed with normal deposits, horn, frame cadence and room-minutes', async t => {
  const host = table(t);
  const minutes = [];
  t.mock.method(crypto, 'getRandomValues', bytes => { bytes[0] = 1; return bytes; });
  host.report = counts => { if (counts?.roomMinutes) minutes.push(counts.roomMinutes); };
  const a = await enter(host), room = host.haul;
  const reference = createHaul(room.state.seed, { round: 1, layout: room.state.layout });
  const normalEvents = [];
  const record = event => normalEvents.push(event);
  while (!reference.result) {
    botOrders(reference, 1, record);
    stepHaul(reference, record);
  }
  const capture = normalEvents.find(e => e.type === 'bank' && e.kind === 'cracker');
  assert.ok(capture && ROUND_TICKS - capture.tick >= 10 * HZ, 'there was a long forced harvest to shorten');
  let elapsed = 0, previousFrame = 0;
  const observed = [];
  while (!room.state.result) {
    if (elapsed % 3000 === 0) host.webSocketMessage(a.ws, 'p');
    const before = a.ws.sent.length;
    t.mock.timers.tick(1000 / HZ);
    elapsed += 1000 / HZ;
    for (const packet of a.ws.sent.slice(before)) {
      const decoded = unpackFrame(JSON.parse(packet));
      if (!decoded.state.result) assert.ok(elapsed - previousFrame >= 250);
      previousFrame = elapsed;
      observed.push(...decoded.events);
    }
  }
  assert.deepEqual(observed, normalEvents);
  assert.deepEqual(room.state.banks, reference.banks);
  assert.deepEqual(room.state.result, reference.result);
  assert.equal(room.state.tick, ROUND_TICKS);
  assert.equal(elapsed, 1000 / HZ * (capture.tick + Math.ceil((ROUND_TICKS - capture.tick) / 8)));
  assert.ok(elapsed - capture.tick * 1000 / HZ < 5500, 'a player waits under 5.5 seconds from cracker to horn');
  assert.ok(Math.abs(minutes.reduce((a, b) => a + b, 0) - elapsed / 60_000) < 1e-10);
});

test('twenty rematches are playable and another vote cannot extend the final table', async t => {
  const host = table(t), a = await enter(host), b = await enter(host), room = host.haul;
  for (let round = 1; round <= 21; round++) {
    assert.equal(room.round, round);
    finishRound(room, null);
    t.mock.timers.tick(100);
    vote(host, a, true);
    if (round < 21) vote(host, b);
  }
  assert.equal(room.round, 21);
  assert.ok(room.state.result);
  assert.equal(a.again, false);
  assert.equal(a.ws.closed, 4005, 'cached pages offer Reload game on this close code');
  assert.equal(room.clients.size, 1);
  assert.equal(room.ghosts.size, 0);
  assert.equal(b.ws.closed, undefined);
  room.checkPeers(Date.now() + 115_000);
  assert.equal(b.ws.closed, 4003);
});
