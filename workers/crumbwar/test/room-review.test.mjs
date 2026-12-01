import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mockRoom, join, Directory, Room, worker } from './helpers/room.mjs';
import { writePing, SNAP, readWelcome, Reader } from '../public/crumbwar/shared/proto.js';
import { TICK_HZ } from '../public/crumbwar/shared/config.js';
import { addFood } from '../src/sim.mjs';

const resume = (room, c) => join(room, 'explicit=1&resume=' + c.token);
function welcomeToken(c) {
  const r = new Reader(c.ws.sent[0].buffer);
  r.u8();
  return readWelcome(r).token;
}

test('the room counts active and resumable seats across an IPv6 prefix', async t => {
  const room = mockRoom(t);
  const first = await join(room, 'ip=2001:db8::1');
  await join(room, 'ip=2001:db8::2');
  await join(room, 'ip=2001:db8::3');
  await join(room, 'ip=2001:db8::4');
  room.webSocketClose(first.ws);
  const refused = await room.fetch(new Request('https://room/?ip=2001:0DB8:0:0::5'));
  assert.equal(refused.status, 429);
  await join(room, 'ip=2001:db8:0:1::5');
  await join(room, 'explicit=1&resume=' + first.token + '&ip=2001:db8::6');
});

for (const { code, reason, replies } of [
  { code: 1005, reason: '', replies: [[]] }, // a Close frame with no status
  { code: 1001, reason: 'leaving', replies: [[1001, 'leaving']] },
  { code: 1006, reason: '', replies: [] }, // transport loss without a Close frame
]) {
  test(`peer close ${code} sends the expected close frames and preserves resume`, async t => {
    const room = mockRoom(t), first = await join(room);
    const close = t.mock.method(first.ws, 'close');
    room.webSocketClose(first.ws, code, reason, code !== 1006);
    assert.deepEqual(close.mock.calls.map(call => call.arguments), replies);
    assert.equal(room.people(), 0);
    assert.equal(welcomeToken(await resume(room, first)), first.token);
  });
}

for (const alive of [true, false]) {
  test(`same-round resume preserves ${alive ? 'wounds and cooldowns' : 'death and respawn deadline'}`, async t => {
    const room = mockRoom(t, 'rush'), c = await join(room);
    const state = { x: 1420, y: 1500, heading: 2, alive, hp: alive ? 2 : 0, stamina: 17,
      protectUntil: 0, respawnAt: alive ? 0 : 55, hurtAt: -3, biteAt: 8, boostUntil: 10, shieldUntil: 15, participation: 6 };
    Object.assign(c.ant, state, { carry: alive ? 1 : 0, move: true, sprint: true });
    room.webSocketClose(c.ws);
    const resumed = await resume(room, c);
    for (const [key, value] of Object.entries(state)) assert.equal(resumed.ant[key], value, key);
    assert.equal(resumed.ant.carry, 0, 'dropped food stays on the field');
    assert.equal(room.world.foodCount, alive ? 1 : 0);
    assert.equal(resumed.ant.move, false, 'the old steering command is released');
  });
}

test('empty room pauses until its last 30-second resume window expires', async t => {
  const room = mockRoom(t), first = await join(room);
  first.ant.score = 17;
  room.webSocketClose(first.ws);
  const tick = room.world.tick;
  t.mock.timers.tick(29_999);
  assert.equal(room.world?.tick, tick);
  const second = await resume(room, first);
  assert.equal(second.ant.score, 17);
  t.mock.timers.tick(50);
  assert.equal(room.world.tick, tick + 1, 'room restarts at its normal pace');
  room.webSocketClose(second.ws);
  t.mock.timers.tick(30_000);
  assert.equal(room.world, null);
  assert.equal(room.ghosts.size, 0);
});

test('occupied room rejects an expired ghost even before its next timer runs', async t => {
  const room = mockRoom(t), first = await join(room);
  await join(room);
  room.webSocketClose(first.ws);
  t.mock.timers.setTime(Date.now() + 30_000);
  const gone = await room.fetch(new Request('https://room/?explicit=1&resume=' + first.token));
  assert.equal(gone.status, 410);
});

test('lag eviction preserves same-round progress', async t => {
  const room = mockRoom(t), c = await join(room);
  c.ant.score = 18;
  room.world.tick = 9 * TICK_HZ - 1;
  room.tick();
  assert.equal(c.ws.closed, 4004);
  assert.equal((await resume(room, c)).ant.score, 18);
});

test('a player who acknowledges snapshots but never steers loses the seat after 90 seconds', async t => {
  const room = mockRoom(t), client = await join(room);
  for (let second = 1; second <= 90; second++) {
    for (let tick = 0; tick < TICK_HZ; tick++) t.mock.timers.tick(1000 / TICK_HZ);
    const snapshot = client.ws.sent.findLast(bytes => bytes[0] === SNAP);
    const lastTick = new DataView(snapshot.buffer, snapshot.byteOffset).getUint32(1, true);
    room.webSocketMessage(client.ws, writePing(second, lastTick));
  }
  assert.equal(room.people(), 1);
  for (let tick = 0; tick < TICK_HZ; tick++) t.mock.timers.tick(1000 / TICK_HZ);
  assert.equal(client.ws.closed, 4003);
  assert.equal(room.stat.kickIdle, 1);
  assert.equal(room.people(), 0);
  assert.equal(room.ghosts.size, 0);
});

test('a silent resume gets a fresh ping window and releases its seat on the room timer', async t => {
  const room = mockRoom(t, 'rush');
  const first = await join(room);
  function advance(seconds) {
    for (let i = 0; i < seconds * TICK_HZ; i++) t.mock.timers.tick(1000 / TICK_HZ);
  }
  advance(7);
  room.webSocketClose(first.ws);
  t.mock.timers.tick(9000);
  const second = await resume(room, first);
  advance(8);
  assert.equal(room.people(), 1);
  advance(1);
  assert.equal(second.ws.closed, 4004);
  assert.equal(room.stat.kickNoPing, 1);
  assert.equal(room.people(), 0);
  assert.equal(welcomeToken(await resume(room, first)), first.token);
});

test('failed send preserves the same resume opportunity as socketError', async t => {
  const room = mockRoom(t), c = await join(room);
  c.ant.score = 23;
  c.ws.send = () => { throw Error('socket closed'); };
  room.send(c, new Uint8Array());
  assert.equal((await resume(room, c)).ant.score, 23);
});

test('successful resume keeps the welcome identity used by the visit recorder', async t => {
  const room = mockRoom(t), c = await join(room);
  room.webSocketClose(c.ws);
  const again = await resume(room, c);
  assert.equal(welcomeToken(again), welcomeToken(c));
});

test('resume can replace its previous socket before the close event arrives', async t => {
  const room = mockRoom(t), first = await join(room);
  first.ant.score = 22;
  room.cap = 1;
  const resumed = await resume(room, first);
  room.webSocketClose(first.ws);
  assert.equal(room.people(), 1);
  assert.equal(resumed.ant.score, 22);
  assert.equal(room.clients.has(resumed.ws), true);
});

test('snapshot acknowledgments advance only to snapshots sent on this socket', async t => {
  const room = mockRoom(t), c = await join(room);
  const joinTick = room.world.tick;
  const ack = tick => room.webSocketMessage(c.ws, writePing(1, tick));
  ack(19);
  assert.equal(c.seen, joinTick, 'a previous room tick cannot advance this connection');
  for (let i = 0; i < 7; i++) room.tick();
  const ticks = c.ws.sent.filter(b => b[0] === SNAP).map(b => new DataView(b.buffer, b.byteOffset).getUint32(1, true));
  assert.ok(ticks.length >= 2);
  ack(ticks[0] + 1);
  assert.equal(c.seen, joinTick, 'unsent tick between snapshots');
  ack(ticks.at(-1));
  assert.equal(c.seen, ticks.at(-1));
  ack(ticks[0]);
  assert.equal(c.seen, ticks.at(-1), 'an older ping cannot move the cursor back');
});

test('ping timeout is independent of the snapshot cursor', async t => {
  const room = mockRoom(t), c = await join(room);
  room.world.tick = 9 * TICK_HZ - 1;
  c.seen = room.world.tick;
  room.tick();
  assert.equal(room.stat.kickNoPing, 1);
});

test('a failed resume welcome cannot leave an old cleanup timer in the next session', async t => {
  const room = mockRoom(t), first = await join(room);
  room.webSocketClose(first.ws);
  t.mock.timers.tick(5_000);
  room.ctx.acceptWebSocket = ws => { ws.send = () => { throw Error('socket closed during upgrade'); }; };
  await room.fetch(new Request('https://room/?explicit=1&resume=' + first.token));
  room.ctx.acceptWebSocket = () => {};
  t.mock.timers.tick(20_000);
  const resumed = await resume(room, first);
  t.mock.timers.tick(5_000);
  assert.ok(room.world);
  assert.equal(room.clients.get(resumed.ws), resumed);
});

test('a Feast resume retains progress chewing the same cake', async t => {
  const room = mockRoom(t, 'feast'), c = await join(room);
  const cake = addFood(room.world, c.ant.x, c.ant.y, 3);
  room.tick();
  assert.equal(c.ant.chewId, cake);
  const progress = c.ant.chew;
  assert.ok(progress > 0);
  room.webSocketClose(c.ws);
  const again = await resume(room, c);
  room.tick();
  assert.equal(again.ant.chew, progress + 1);
});

test('two lag evictions within the resume window end the session', async t => {
  const room = mockRoom(t), first = await join(room);
  function missPings() {
    for (let i = 0; i < 9 * TICK_HZ; i++) t.mock.timers.tick(1000 / TICK_HZ);
  }
  missPings();
  assert.equal(first.ws.closed, 4004);
  const retry = await resume(room, first);
  room.webSocketClose(retry.ws, 1006, '');
  const again = await resume(room, retry);
  missPings();
  assert.equal(again.ws.closed, 4006);
  const gone = await room.fetch(new Request('https://room/?explicit=1&resume=' + first.token));
  assert.equal(gone.status, 410);
});

test('an ant disconnected during combat can be bitten and resumes with that death', async t => {
  const room = mockRoom(t), target = await join(room), attacker = await join(room);
  Object.assign(target.ant, { hp: 1, protectUntil: 0, x: 1220, y: 1200, heading: Math.PI, move: true, sprint: true });
  Object.assign(attacker.ant, { protectUntil: 0, x: 1200, y: 1200, heading: 0 });
  room.webSocketClose(target.ws, 1006, '');
  room.tick();
  assert.equal(attacker.ant.kills, 1);
  assert.equal(attacker.ant.hp, 5, 'the disconnected ant cannot bite back');
  const again = await resume(room, target);
  assert.equal(again.ant.alive, false);
  assert.equal(again.ant.deaths, 1);
  assert.equal(again.ant.x, 1220);
});

test('a full room reserves a disconnected seat for the original player until expiry', async t => {
  const room = mockRoom(t);
  room.cap = 2;
  const first = await join(room);
  await join(room);
  room.webSocketClose(first.ws, 1006, '');
  const newcomer = await room.fetch(new Request('https://room/?ip=new'));
  assert.equal(newcomer.status, 409);
  const again = await resume(room, first);
  assert.equal(room.people(), room.cap);
  assert.equal(again.token, first.token);
  room.webSocketClose(again.ws, 1006, '');
  t.mock.timers.setTime(Date.now() + 30_000);
  assert.notEqual((await join(room)).token, first.token);
});

for (const thirdFull of [false, true]) {
  test(`three room attempts end with ${thirdFull ? 'busy when all are full' : 'admission to the last room'}`, async t => {
    const full = mockRoom(t);
    full.cap = 1;
    await join(full);
    const empty = new Room(full.ctx, full.env);
    const directory = new Directory(full.ctx, {});
    const tried = [];
    const env = {
      DIRECTORY: { getByName: () => ({
        assign: async (...args) => directory.assign(...args),
        cancel: async (...args) => directory.cancel(...args),
      }) },
      ROOM: { idFromName: name => name, get(name) {
        tried.push(name);
        return !thirdFull && name === 'enam-2' ? empty : full;
      } },
    };
    const request = new Request('https://game.test/crumbwar/play', { headers: { Upgrade: 'websocket', Origin: 'https://game.test' } });
    const response = await worker.fetch(request, env);
    assert.deepEqual(tried, ['enam-0', 'enam-1', 'enam-2']);
    assert.equal(full.stat.refusedFull, thirdFull ? 3 : 2);
    assert.equal(response.status, thirdFull ? 503 : 101);
    for (const room of directory.list()) {
      if (thirdFull || room.name !== 'enam-2') assert.equal(room.pending, 0);
    }
  });
}

test('a disconnected Rush carrier leaves the crumb and cannot hold or score the hill', async t => {
  const room = mockRoom(t, 'rush'), carrier = await join(room), rival = await join(room);
  Object.assign(carrier.ant, { x: 1600, y: 1600, carry: 1, goal: 1 });
  Object.assign(rival.ant, { x: 1690, y: 1600 });
  room.webSocketClose(carrier.ws, 1006, '');
  room.world.tick = room.world.rules.hillEvery * TICK_HZ - 1;
  room.tick();
  assert.equal(room.world.colonyScore[rival.ant.colony], 2, 'only the rival holds the hill');
  assert.equal(carrier.ant.goalProgress, 0);
  rival.ant.colony = carrier.ant.colony;
  room.world.tick += room.world.rules.hillEvery * TICK_HZ - 1;
  room.tick();
  const again = await resume(room, carrier);
  assert.equal(again.ant.score, 0, 'only the connected hill holder earns personal points');
  assert.equal(again.ant.carry, 0);
  assert.equal(room.world.fkind[0], 1, 'the dropped crumb remains available');
});

test('a disconnected Feast ant can be eaten and cannot eat food or smaller ants', async t => {
  const room = mockRoom(t, 'feast'), large = await join(room), small = await join(room);
  Object.assign(large.ant, { x: 600, y: 600, mass: 40, protectUntil: 0 });
  Object.assign(small.ant, { x: 620, y: 600, mass: 10, protectUntil: 0 });
  const crumb = addFood(room.world, 590, 600, 1);
  room.webSocketClose(large.ws, 1006, '');
  room.tick();
  assert.equal(small.ant.alive, true);
  assert.equal(room.world.fkind[crumb], 1);
  small.ant.mass = 100;
  room.tick();
  assert.equal((await resume(room, large)).ant.alive, false);
});

test('new admissions count held seats against the per-address limit', async t => {
  const room = mockRoom(t), seats = [];
  for (let i = 0; i < 4; i++) {
    const c = await join(room, 'ip=home');
    seats.push(c);
    room.webSocketClose(c.ws, 1006, '');
  }
  const extra = await room.fetch(new Request('https://room/?ip=home'));
  assert.equal(extra.status, 429);
  assert.equal((await join(room, 'ip=home&explicit=1&resume=' + seats[0].token)).token, seats[0].token);
  assert.ok(await join(room, 'ip=visitor'));
});
