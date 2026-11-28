import test from 'node:test';
import assert from 'node:assert/strict';
import { mockRoom } from './helpers/room.mjs';
import { HAUL_VERSION, unpackFrame } from '../public/crumbwar/haul/wire.js';
import { ROUND_TICKS } from '../public/crumbwar/haul/sim.js';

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

test('two clients see the same grips, banks, result and consensual rematch', async t => {
  const host = table(t);
  const a = await enter(host);
  host.webSocketMessage(a.ws, '[1,0,"haul"]');
  for (let i = 0; i < 20; i++) host.haul.tick();
  const b = await enter(host);
  assert.deepEqual([a.seat, b.seat], [0, 1]);
  assert.equal((await request(host)).status, 409);
  assert.equal(frame(b).state.tick, 20);
  assert.equal(frame(b).state.crews[1][0].job, 'haul', 'seat inherits the order the bot already gave');
  host.webSocketMessage(a.ws, '[1,1,"haul"]');
  let contested = false;
  while (!host.haul.state.result) {
    host.haul.tick();
    contested ||= host.haul.state.grips.every(n => n > 0);
  }
  assert.ok(contested);
  const end = frame(a).state;
  assert.deepEqual(end, frame(b).state);
  assert.equal(end.tick, ROUND_TICKS);
  assert.equal(end.result.winner, 0);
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
  host.webSocketMessage(a.ws, '[1,1,"haul"]');
  assert.equal(host.haul.state.crews[0][1].job, 'idle', 'stale round cannot order');
});

test('a paused Haul round retains the same seat and accepted job until resume expiry', async t => {
  const host = table(t);
  const c = await enter(host);
  host.webSocketMessage(c.ws, '[1,1,"sugar"]');
  host.webSocketClose(c.ws, 1000, '');
  assert.equal(host.haul.timer, null);
  assert.equal((await request(host)).status, 409);
  t.mock.timers.tick(5000);
  const resumed = await enter(host, '&resume=' + c.token);
  assert.deepEqual([resumed.token, resumed.seat], [c.token, c.seat]);
  assert.equal(frame(resumed).state.crews[c.seat][1].job, 'sugar');
  assert.equal(frame(resumed).state.tick, 0);
  host.webSocketError(resumed.ws);
  t.mock.timers.tick(12_001);
  assert.equal(host.haul.state, null);
  assert.equal((await request(host, '&resume=' + c.token)).status, 410);
  const fresh = await enter(host);
  assert.notEqual(fresh.token, c.token);
  assert.deepEqual(frame(fresh).state.banks, [0, 0]);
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
  host.webSocketMessage(b.ws, '[1,0,"haul"]');
  for (let i = 0; i < 41; i++) host.haul.tick();
  const crew = host.haul.state.crews[b.seat][0], before = crew.x;
  assert.equal(crew.job, 'haul', 'a crew order persists beyond the steering timeout');
  host.webSocketClose(b.ws, 1006);
  assert.deepEqual(reports.at(-1).slice(5), [1, false]);
  assert.equal(reports.at(-1)[1], 1);
  assert.equal((await request(host)).status, 409);
  for (let i = 0; i < 20; i++) host.haul.tick();
  const back = await enter(host, '&resume=' + b.token);
  assert.equal(back.seat, b.seat);
  assert.equal(host.haul.state.crews[back.seat][0], crew);
  assert.notEqual(crew.x, before);
  assert.equal(frame(back).state.difficulty.value, 1);
  assert.deepEqual(frame(back), frame(a));
  assert.deepEqual(reports.at(-1).slice(5), [0, false]);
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
