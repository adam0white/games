import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { HAUL_VERSION } from '../public/haul/play/wire.js';
import { PROTO } from '../public/crumbwar/shared/config.js';
import { admission } from '../src/budget.mjs';
import { ROOM_FULL_CODE } from '../public/crumbwar/shared/version.js';

// Exercise both RPC callers and the directory. Only Workers platform objects are replaced.
const base = 'export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }';
const hook = registerHooks({ resolve(spec, context, next) {
  return spec === 'cloudflare:workers' ? { url: 'data:text/javascript,' + encodeURIComponent(base), shortCircuit: true } : next(spec, context);
} });
const { default: worker, Directory, Room } = await import('../src/index.mjs');
hook.deregister();

function harness(t, mode = 'classic') {
  const tasks = [], rooms = new Map();
  const kv = new Map();
  kv.put = kv.set;
  const ctx = { id: mode + ':enam-0', waitUntil: p => tasks.push(p), getWebSockets: () => [], acceptWebSocket() {},
    storage: { kv, sql: { exec: () => ({ toArray: () => [] }) } } };
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let alarm;
  const storage = { getAlarm: async () => alarm, setAlarm: async at => { alarm = at; }, sql: { exec(sql, ...params) {
    const rows = db.prepare(sql).all(...params);
    return { toArray: () => rows };
  } } };
  const makeDirectory = () => new Directory({ ...ctx, storage, id: { name: mode === 'classic' ? 'dir:enam' : `dir:${mode}:enam` } }, { HAUL_SEATS_PER_ADDRESS: 2 }); // The live default is 6; 2 keeps these tests short.
  let directory = makeDirectory();
  const env = { HUMAN_CAP: 60, DIRECTORY: { getByName: () => ({
    assign: async (...args) => directory.assign(...args), report: async (...args) => directory.report(...args),
    reserveInvite: async (...args) => directory.reserveInvite(...args),
    cancel: async (...args) => directory.cancel(...args),
  }) }, ROOM: { idFromName: n => n, get(name) {
    if (!rooms.has(name)) {
      const room = new Room(ctx, env);
      room.start = () => {};
      rooms.set(name, room);
    }
    return rooms.get(name);
  } } };
  const response = globalThis.Response, pair = globalThis.WebSocketPair;
  globalThis.WebSocketPair = class {
    constructor() {
      const peer = this[0] = {};
      this[1] = { send() {}, accept() { peer.accepted = true; }, close(code, reason) { peer.code = code; peer.reason = reason; } };
    }
  };
  globalThis.Response = class extends response {
    constructor(body, init) { if (init?.status === 101) return { status: 101, webSocket: init.webSocket }; super(body, init); }
  };
  t.after(() => { globalThis.Response = response; if (pair === undefined) delete globalThis.WebSocketPair; else globalThis.WebSocketPair = pair; });
  async function upgrade(ip, query = '', continent) {
    const request = new Request('https://game.test/crumbwar/play' + query,
      { headers: { Upgrade: 'websocket', Origin: 'https://game.test', 'CF-Connecting-IP': ip } });
    if (continent) request.cf = { continent };
    const res = await worker.fetch(request, env, ctx);
    await Promise.all(tasks.splice(0));
    return res;
  }
  async function join(ip, query) {
    const res = await upgrade(ip, query);
    return res.webSocket?.code ?? res.status;
  }
  return { upgrade, directory, rooms, env, ctx, join, db, restartDirectory() { directory = makeDirectory(); } };
}

test('the hourly report prunes stored metrics older than 14 days and keeps the boundary hour', t => {
  const hour = 3_600_000, fortnight = 14 * 24 * hour;
  const start = hour;
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const { directory } = harness(t);
  const report = joins => directory.report('', 0, undefined, { joins });
  report(1);
  t.mock.timers.tick(hour);
  report(2);
  t.mock.timers.tick(fortnight);
  report(3);
  assert.deepEqual(directory.metrics(0).map(row => [row.hour, row.key, row.v]), [
    [start + hour, 'joins', 2], [start + hour + fortnight, 'joins', 3],
  ]);
});

test('reported joins fill all 58 assignable seats before opening another room', async t => {
  const { directory, rooms, join } = harness(t);
  for (let i = 0; i < 58; i++) assert.equal(await join('person-' + i), 101);
  assert.deepEqual([...rooms.keys()], ['enam-0']);
  assert.equal(directory.list()[0].pending, 0);
  assert.equal(await join('next'), 101);
  assert.equal(rooms.get('enam-1').people(), 1);
});

for (const mode of ['classic', 'feast', 'rush']) test(mode + ' joins the invited room and refuses when its last seat is taken', async t => {
  const { join, upgrade, rooms, env, directory } = harness(t, mode);
  env.HUMAN_CAP = 4; // Two assignable seats, two held back by normal matchmaking.
  const query = '?mode=' + mode;
  const hostRoom = mode === 'classic' ? 'enam-1' : mode + ':enam-1';
  assert.equal(await join('192.0.2.1', query), 101);
  assert.equal(await join('192.0.2.2', query + '&avoid=enam-0'), 101);
  const host = rooms.get(hostRoom);
  assert.equal(host.people(), 1);
  const invite = query + '&room=' + host.name;
  assert.equal(await join('192.0.2.3', invite), 101);
  assert.equal(host.people(), 2);
  const refused = await upgrade('192.0.2.4', invite);
  assert.equal(refused.webSocket.code, ROOM_FULL_CODE);
  assert.equal(refused.webSocket.reason, 'full');
  assert.equal(host.people(), 2);
  assert.equal(await join('192.0.2.4', query), 101, 'ordinary matchmaking still has a seat elsewhere');
  assert.ok(directory.list().every(r => r.pending === 0));
});

test('malformed, unknown and expired invites use ordinary matchmaking without opening the named room', async t => {
  const { join, rooms, directory } = harness(t);
  for (const room of ['bad!', 'lt-fake', 'weur-42', 'enam-99999']) {
    assert.equal(await join('192.0.2.1', '?room=' + room), 101);
  }
  directory.report('enam-8', 1, PROTO);
  directory.rooms.get('enam-8').at -= 60_000;
  assert.equal(await join('192.0.2.2', '?room=enam-8'), 101);
  assert.deepEqual([...rooms.keys()], ['enam-0']);
  assert.equal(rooms.get('enam-0').people(), 5);
});

test('a friend in another region reserves the host region’s last seat even with concurrent invites', async t => {
  const { upgrade, rooms, env, directory } = harness(t, 'rush');
  env.HUMAN_CAP = 4;
  assert.equal((await upgrade('192.0.2.1', '?mode=rush', 'EU')).status, 101);
  const host = rooms.get('rush:weur-0');
  const lookup = t.mock.method(env.DIRECTORY, 'getByName');
  const invite = '?mode=rush&room=' + host.name;
  const arrivals = await Promise.all(['192.0.2.2', '192.0.2.3'].map(ip => upgrade(ip, invite, 'NA')));
  assert.deepEqual(arrivals.map(r => r.webSocket.code ?? r.status).sort((a, b) => a - b), [101, ROOM_FULL_CODE]);
  assert.ok(lookup.mock.calls.length >= 2);
  assert.ok(lookup.mock.calls.every(call => call.arguments[0] === 'dir:rush:weur'));
  assert.equal(host.people(), 2);
  assert.equal(directory.list()[0].pending, 0);
});

test('a room invite retains the per-address seat limit and releases refused reservations', async t => {
  const { join, rooms, directory } = harness(t);
  for (let i = 0; i < 4; i++) assert.equal(await join('192.0.2.1', i ? '?room=enam-0' : ''), 101);
  assert.equal(await join('192.0.2.1', '?room=enam-0'), 429);
  assert.equal(rooms.get('enam-0').people(), 4);
  assert.equal(directory.list()[0].pending, 0);
});

test('the room refuses a full invitation even when its directory headcount is behind', async t => {
  const { join, rooms, env, directory } = harness(t);
  env.HUMAN_CAP = 4;
  assert.equal(await join('192.0.2.1'), 101);
  assert.equal(await join('192.0.2.2'), 101);
  directory.report('enam-0', 1, PROTO);
  assert.equal(await join('192.0.2.3', '?room=enam-0'), ROOM_FULL_CODE);
  assert.equal(rooms.get('enam-0').people(), 2);
  assert.equal(directory.list()[0].pending, 0);
});

test('a refusal releases its reservation without changing the headcount', async t => {
  const { directory, join } = harness(t);
  for (let i = 0; i < 4; i++) assert.equal(await join('same'), 101);
  assert.equal(await join('same'), 429);
  const [r] = directory.list();
  assert.equal(r.people, 4);
  assert.equal(r.pending, 0);
});

test('an empty report preserves other joins still on their way', t => {
  const { directory } = harness(t);
  const reserve = id => directory.assign('enam', 2, [], PROTO, id);
  assert.equal(reserve('first'), 'enam-0');
  assert.equal(reserve('second'), 'enam-0');
  directory.report('enam-0', 0, PROTO);
  assert.equal(reserve('third'), 'enam-1');
  directory.report('enam-0', 1, PROTO, null, 'second');
  directory.report('enam-0', 1, PROTO, null, 'second');
  assert.equal(directory.list().find(r => r.name === 'enam-0').pending, 1, 'duplicates cannot clear a different reservation');
});

test('room headcounts reach the directory in order across join and departure', async t => {
  const { env, ctx } = harness(t);
  const arrivals = [], deliveries = [];
  // Calls sharing one RPC stub arrive in order. Different stubs may arrive in either order.
  env.DIRECTORY.getByName = () => {
    const batch = [];
    deliveries.push(batch);
    return { report: async (_name, people) => { batch.push(people); } };
  };
  const other = new Room(ctx, env);
  other.name = 'enam-0'; other.mode = 'classic';
  other.clients.set({}, {});
  other.report();
  other.clients.clear();
  other.report();
  for (const batch of deliveries.reverse()) arrivals.push(...batch);
  assert.deepEqual(arrivals, [1, 0]);
});

test('a late assignment survives the previous headcount going stale', async () => {
  const { assign } = await import('../src/assign.mjs');
  const rooms = new Map([['enam-0', { people: 1, at: 0, pending: [], proto: PROTO }]]);
  assert.equal(assign(rooms, 'enam', 2, [], 44_999, PROTO, 'late'), 'enam-0');
  assert.equal(assign(rooms, 'enam', 2, [], 45_001, PROTO, 'other'), 'enam-1');
  assert.equal(assign(rooms, 'enam', 2, ['enam-1'], 50_000, PROTO, 'after-timeout'), 'enam-0');
});

test('fresh reservations cannot keep a stale room eligible', async () => {
  const { assign } = await import('../src/assign.mjs');
  const rooms = new Map([['enam-0', { people: 1, at: 0, pending: [], proto: PROTO }]]);
  assert.equal(assign(rooms, 'enam', 58, [], 44_999, PROTO, 'in-flight'), 'enam-0');
  assert.equal(assign(rooms, 'enam', 58, [], 45_001, PROTO, 'next'), 'enam-1');
  assert.equal(rooms.get('enam-0').pending[0].id, 'in-flight');
});

for (const resume of [false, true]) {
  test(`a thrown ${resume ? 'resume' : 'assigned join'} RPC tries another room and preserves unrelated reservations`, async t => {
    const { directory, rooms, join } = harness(t);
    assert.equal(directory.assign('enam', 58, [], PROTO, 'unrelated'), 'enam-0');
    let failures = 0;
    rooms.set('enam-0', { async fetch() { failures++; throw new Error('room offline'); } });
    const errors = t.mock.method(console, 'error', () => {});
    const query = resume ? '?room=enam-0&resume=0123456789abcdef' : '';
    assert.equal(await join('next', query), 101);
    assert.equal(failures, 1);
    assert.equal(errors.mock.callCount(), 1);
    assert.equal(rooms.get('enam-1').people(), 1);
    assert.deepEqual(directory.rooms.get('enam-0').pending.map(p => p.id), ['unrelated']);
  });
}

test('directory status expires abandoned reservations without another join', t => {
  const { directory } = harness(t);
  t.mock.method(Date, 'now', () => 1_000_000);
  directory.assign('enam', 2, [], PROTO, 'abandoned');
  assert.equal(directory.list()[0].pending, 1);
  Date.now.mock.mockImplementation(() => 1_005_000);
  assert.equal(directory.list()[0].pending, 0);
});

test('a room reserves disconnected seats while reporting only connected people', t => {
  const { directory } = harness(t);
  directory.report('enam-0', 0, PROTO, null, null, 2);
  assert.equal(directory.assign('enam', 2, [], PROTO, 'newcomer'), 'enam-1');
  assert.equal(directory.list().find(r => r.name === 'enam-0').people, 0);
  assert.equal(directory.peak.peakPeople, 0);
  directory.report('enam-0', 0, PROTO);
  assert.ok(!directory.rooms.has('enam-0'), 'empty room disappears when the held seats expire');
});

test('new arrivals prefer a room with playing people over a room with more held seats', t => {
  const { directory } = harness(t);
  directory.report('enam-0', 0, PROTO, null, null, 2);
  directory.report('enam-1', 1, PROTO);
  assert.equal(directory.assign('enam', 58, [], PROTO, 'newcomer'), 'enam-1');
});

test('Haul reserves a disconnected seat, admits its owner, and seals a table after the join window', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100000 });
  const { directory, rooms, join } = harness(t, 'haul');
  assert.equal(await join('first', '?mode=haul'), 101);
  assert.equal(await join('second', '?mode=haul'), 101);
  const room = rooms.get('haul:enam-0'), client = [...room.haul.clients.values()][0];
  room.webSocketClose(client.ws, 1006);
  assert.equal(directory.rooms.get('enam-0').heldSeats, 1);
  assert.equal(directory.rooms.get('enam-0').people, 1);
  assert.equal(await join('third', '?mode=haul'), 101);
  assert.equal(rooms.get('haul:enam-1').people(), 1);
  assert.equal(await join('first', '?mode=haul&room=enam-0&resume=' + client.token), 101);
  assert.equal([...room.haul.clients.values()].at(-1).seat, client.seat);
  const next = rooms.get('haul:enam-1').haul;
  for (let i = 0; i < 200; i++) next.tick();
  assert.equal(await join('fourth', '?mode=haul'), 101);
  assert.equal(rooms.get('haul:enam-2').people(), 1);
});

test('a second Haul player arriving at 8.5 seconds joins the same room with a stalled ledger', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100_000 });
  const { rooms, env, join, directory } = harness(t, 'haul');
  // Keep address signing off the native thread pool while advancing virtual time.
  t.mock.method(directory, 'seatKey', async digest => digest);
  t.mock.method(console, 'error', () => {});
  assert.equal(await join('first', '?mode=haul'), 101);
  const room = rooms.get('haul:enam-0');
  for (let i = 0; i < 170; i++) t.mock.timers.tick(50);
  assert.equal(room.haul.state.tick, 170);
  assert.ok(room.haul.joinable());
  const status = t.mock.fn(() => {
    // Allow the normal reservation and upgrade to run. A ledger wait instead
    // takes the first room past its ten-second opening before the second join.
    setImmediate(() => {
      for (let i = 0; i < 40; i++) t.mock.timers.tick(50);
    });
    return new Promise(() => {});
  });
  env.ROOM_LEDGER = { getByName: () => ({ status }) };
  assert.equal(await join('second', '?mode=haul'), 101);
  assert.equal(status.mock.callCount(), 1);
  assert.equal(room.people(), 2);
  assert.equal(rooms.size, 1);
});

for (const mode of ['haul', 'classic']) test(mode + ' reclaims a late seat without waiting for a stalled ledger', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100_000 });
  const { rooms, env, join } = harness(t, mode);
  const query = '?mode=' + mode;
  assert.equal(await join('first', query), 101);
  const [room] = rooms.values(), table = room.haul ?? room;
  const [client] = table.clients.values();
  room.webSocketClose(client.ws, 1006);
  t.mock.timers.tick(mode === 'haul' ? 10_500 : 28_500);
  const status = t.mock.fn(() => {
    queueMicrotask(() => t.mock.timers.tick(2000));
    return new Promise(() => {});
  });
  env.ROOM_LEDGER = { getByName: () => ({ status }) };
  assert.equal(await join('first', query + '&room=enam-0&resume=' + client.token), 101);
  const [back] = table.clients.values();
  assert.equal(back.token, client.token);
  assert.equal(room.haul ? back.seat : back.ant, room.haul ? client.seat : client.ant);
  assert.equal(status.mock.callCount(), 0);
});

for (const mode of ['classic', 'haul']) for (const recovery of ['raised limits', 'missing binding', 'restart', 'rollover', 'error', 'timeout']) {
  test(mode + ' refreshes a room closure in the background despite cached open, recovery via ' + recovery, async t => {
    const now = Date.UTC(2026, 11, 22, 23, 58), midnight = Date.UTC(2026, 11, 23);
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
    t.mock.method(console, 'error', () => {});
    const { rooms, env, ctx, join, upgrade, directory } = harness(t, mode);
    const status = t.mock.fn(() => ({ open: true }));
    const daily = { reason: 'budget-day', until: midnight };
    env.ROOM_LEDGER = { getByName: () => ({ status, report: () => daily }) };
    const query = '?mode=' + mode;
    assert.equal(await join('first', query), 101);
    const [[name, room]] = rooms;
    t.mock.timers.setTime(now + 59_000);
    assert.equal(admission(env, ctx), null);
    t.mock.timers.tick(1000);
    await new Promise(resolve => setImmediate(resolve));
    if (room.haul) {
      const [client] = room.haul.clients.values();
      room.webSocketClose(client.ws, 1006);
      assert.equal(await join('first', query + '&room=enam-0&resume=' + client.token), 101);
      for (let i = 0; i < 1000 && room.haul.state; i++) room.haul.tick();
    }
    assert.equal(room.people(), 0);
    assert.equal(status.mock.callCount(), 2, 'reclaim skips admission');
    const closed = { reason: 'budget-month', until: Date.UTC(2027, 0, 1) };
    status.mock.mockImplementationOnce(() => closed);
    const refused = await upgrade('second', query);
    assert.equal(refused.webSocket.code, 4030);
    assert.deepEqual(JSON.parse(refused.webSocket.reason), daily, 'refuses from the previous report');
    assert.deepEqual(room.clock.closed, closed, 'refreshes the expiry');
    assert.equal(status.mock.callCount(), 3, 'one authoritative room read');
    assert.equal(directory.rooms.get('enam-0').pending.length, 0);
    assert.deepEqual([...ctx.storage.kv.keys()], ['roomTime']);

    if (recovery === 'missing binding') delete env.ROOM_LEDGER;
    if (recovery === 'restart') rooms.set(name, new Room(ctx, env));
    if (recovery === 'rollover') t.mock.timers.setTime(closed.until);
    if (recovery === 'error') status.mock.mockImplementationOnce(() => { throw new Error('offline'); });
    if (recovery === 'timeout') status.mock.mockImplementationOnce(() => {
      queueMicrotask(() => t.mock.timers.tick(2000));
      return new Promise(() => {});
    });
    if (recovery === 'error' || recovery === 'timeout') {
      assert.equal(await join('second', query), 4030);
      assert.deepEqual(room.clock.closed, closed, 'a failed read retains the closure');
    }
    if (['raised limits', 'error', 'timeout'].includes(recovery)) {
      assert.equal(await join('second', query), 4030, 'this refusal starts the successful read');
      assert.equal(room.clock.closed, null);
    }
    assert.equal(await join('second', query), 101);
    assert.equal(rooms.get(name).people(), 1);
    assert.equal(rooms.get(name).clock.closed, null);
    const calls = { 'missing binding': 3, restart: 3, rollover: 4, 'raised limits': 4, error: 5, timeout: 5 };
    assert.equal(status.mock.callCount(), calls[recovery]);
  });
}

test('a Crumbwar resume without a reservation needs admission before a replacement seat', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100_000 });
  const { rooms, env, join } = harness(t);
  env.ROOM_LEDGER = { getByName: () => ({ status: () => ({ until: 86_400_000, reason: 'budget-day' }) }) };
  const tasks = [];
  admission(env, { waitUntil: task => tasks.push(task) });
  await Promise.all(tasks);
  assert.equal(await join('first', '?room=enam-0&resume=0123456789abcdef'), 4030);
  assert.equal(rooms.get('enam-0').people(), 0);
});

for (const failure of ['throw', 'stale', 'gone']) {
  test(`Haul resume when the designated room reports ${failure}`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { directory, rooms, join } = harness(t, 'haul');
    directory.report('enam-0', 1, HAUL_VERSION);
    let calls = 0;
    rooms.set('haul:enam-0', { async fetch() {
      calls++;
      if (failure === 'throw') throw new Error('room offline');
      return new Response(null, { status: failure === 'stale' ? 421 : 410 });
    } });
    const errors = t.mock.method(console, 'error', () => {});
    const status = await join('first', '?mode=haul&room=enam-0&resume=0123456789abcdef');
    assert.equal(calls, 1);
    assert.equal(errors.mock.callCount(), failure === 'throw' ? 1 : 0);
    if (failure === 'gone') {
      assert.equal(status, 410);
      assert.equal(rooms.size, 1);
    } else {
      assert.equal(status, 101);
      assert.equal(rooms.get('haul:enam-1').people(), 1);
      assert.equal(directory.rooms.get('enam-1').pending.length, 0);
    }
  });
}

for (const mode of ['haul', 'haul-practice']) test('an empty ' + mode + ' room of another protocol stays out of circulation', t => {
  const { directory } = harness(t, mode);
  directory.report('enam-0', 0, HAUL_VERSION + 1);
  assert.equal(directory.assign('enam', 2, [], HAUL_VERSION, 'fresh'), 'enam-1');
  directory.report('enam-0', 0, HAUL_VERSION);
  assert.equal(directory.rooms.has('enam-0'), false);
});

test('concurrent Practice joins reserve separate tables before either player arrives', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100000 });
  const { rooms, join } = harness(t, 'haul-practice');
  assert.deepEqual(await Promise.all([join('first', '?mode=haul-practice'), join('second', '?mode=haul-practice')]), [101, 101]);
  assert.equal(rooms.size, 2);
  for (const room of rooms.values()) {
    assert.equal(room.haul.state.mode, 'practice');
    assert.equal(room.people(), 1);
  }
});

for (const mode of ['haul-practice', 'haul']) test(mode + ' admits two live seats per address, including concurrent joins and resumes', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100_000 });
  const { rooms, join } = harness(t, mode);
  const query = '?mode=' + mode;
  const addresses = ['2001:db8::1', '2001:db8::2', '2001:db8::3'];
  const statuses = await Promise.all(addresses.map(ip => join(ip, query)));
  assert.deepEqual(statuses.sort(), [101, 101, 4029]);
  assert.equal(await join('192.0.2.2', query), 101);
  const room = rooms.get(mode + ':enam-0');
  const client = room.haul.clients.values().next().value;
  const back = query + '&room=enam-0&resume=' + client.token;
  assert.equal(await join('2001:db8::4', back), 101, 'replacing a live connection costs no extra seat');
  room.webSocketClose([...room.haul.clients.values()].at(-1).ws, 1006);
  assert.equal(await join('2001:db8::5', query), 101, 'a departure releases the live seat');
  assert.equal(await join('2001:db8::6', back), 4029, 'a reserved room seat still needs address capacity to reconnect');
});

test('a silent Haul room releases its address quota after its headcount goes stale', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 100_000;
  t.mock.method(Date, 'now', () => now);
  const { rooms, join } = harness(t, 'haul-practice');
  const take = () => join('192.0.2.1', '?mode=haul-practice');
  assert.equal(await take(), 101);
  assert.equal(await take(), 101);
  assert.equal(await take(), 4029);
  rooms.clear(); // No empty reports arrive from the lost rooms.
  now += 60_000;
  assert.equal(await take(), 101);
});

// lab-k135 (2026-12-07): the address HMAC key lives in the Directory's memory, so a restart restarts the count.
// The two live tables keep their seats; the address can take at most one more quota until they end.
test('a restarted directory restarts the address count once while the two practice tables remain live', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100_000 });
  const { join, restartDirectory } = harness(t, 'haul-practice');
  const take = () => join('192.0.2.9', '?mode=haul-practice');
  assert.equal(await take(), 101);
  assert.equal(await take(), 101);
  restartDirectory();
  assert.equal(await take(), 101);
  assert.equal(await take(), 101);
  assert.equal(await take(), 4029);
});

test('a late practice admission cannot use a grant after its address capacity has expired', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 100_000;
  t.mock.method(Date, 'now', () => now);
  const { join, env } = harness(t, 'haul-practice');
  const getRoom = env.ROOM.get.bind(env.ROOM);
  let delayed, resumeDelivery;
  const dispatched = new Promise(resolve => { delayed = resolve; });
  const gate = new Promise(resolve => { resumeDelivery = resolve; });
  let first = true;
  env.ROOM.get = name => first ? { async fetch(request) {
    first = false;
    delayed();
    await gate;
    return getRoom(name).fetch(request);
  } } : getRoom(name);
  const take = query => join('192.0.2.9', '?mode=haul-practice' + query);
  const late = take('');
  await dispatched;
  now += 60_000;
  // Force the newer seats into other rooms so the stale room itself is still empty.
  assert.equal(await take('&avoid=enam-0'), 101);
  assert.equal(await take('&avoid=enam-0'), 101);
  resumeDelivery();
  assert.equal(await late, 4029);
});

test('Haul quotas survive a pending join, renew active seats and purge expired receipts', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 100_000;
  t.mock.method(Date, 'now', () => now);
  const { rooms, directory, db, join, ctx } = harness(t, 'haul-practice');
  const query = '?mode=haul-practice', ip = '192.0.2.9';
  assert.equal(await join(ip, query), 101);
  const room = rooms.get('haul-practice:enam-0');
  const client = room.haul.clients.values().next().value;
  const row = db.prepare('SELECT * FROM haul_seat').get();
  assert.equal(row.address === ip || row.receipt === client.token, false);
  const digest = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip)))));
  assert.notEqual(row.address, digest, 'the stored value is keyed, not the plain digest');
  const pending = crypto.randomUUID();
  assert.equal(await directory.assign('enam', 1, [], HAUL_VERSION, pending, digest), 'enam-1');
  directory.report('enam-1', 0, HAUL_VERSION, null, null, 0, true, []);
  assert.equal(await join(ip, query), 4029);
  now += 30_000;
  const tasks = [];
  ctx.waitUntil = p => tasks.push(p);
  room.report();
  await Promise.all(tasks);
  const expiry = db.prepare('SELECT expires FROM haul_seat WHERE live = 1').get().expires;
  assert.ok(Math.abs(expiry - now - 45_000) <= 11_250, 'the heartbeat renewed the directory lease');
  now += 30_000;
  await directory.alarm();
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM haul_seat').get().n, 1);
  assert.equal(await join(ip, query), 101);
  assert.equal(await join(ip, query), 4029);
  now += 30_000; // The original room missed its next lease renewal.
  assert.equal(await join(ip, query + '&avoid=enam-0'), 101);
  let closed;
  client.ws.close = code => { closed = code; };
  room.webSocketMessage(client.ws, 'p');
  room.haul.checkPeers(now);
  assert.equal(room.people(), 1, 'the clock alone cannot evict a responsive socket');
  room.report();
  await Promise.all(tasks);
  assert.equal(closed, 4002);
  assert.equal(room.people(), 0, 'the directory omitted the receipt after the lease expired');
});

test('one missed regular Haul report still leaves time for the next renewal', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 100_000;
  t.mock.method(Date, 'now', () => now);
  const { rooms, db, join, ctx } = harness(t, 'haul');
  assert.equal(await join('192.0.2.9', '?mode=haul'), 101);
  const room = rooms.get('haul:enam-0');
  const client = room.haul.clients.values().next().value;
  const tasks = [];
  ctx.waitUntil = p => tasks.push(p);
  async function heartbeat() {
    now += 15_000;
    room.webSocketMessage(client.ws, 'p');
    room.haul.checkPeers(now);
    room.report();
    await Promise.all(tasks.splice(0));
  }
  await heartbeat();
  const errors = t.mock.method(console, 'error', () => {});
  room.directory = { report: async () => { throw new Error('unavailable'); } };
  await heartbeat();
  assert.equal(errors.mock.callCount(), 1);
  await heartbeat();
  assert.equal(room.people(), 1);
  assert.ok(db.prepare('SELECT expires FROM haul_seat').get().expires > now + 30_000);
});

test('a late Haul report reply revokes only receipts included in its request', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { rooms, join, ctx } = harness(t, 'haul');
  assert.equal(await join('192.0.2.1', '?mode=haul'), 101);
  const room = rooms.get('haul:enam-0');
  const first = room.haul.clients.values().next().value;
  let reply;
  const tasks = [];
  ctx.waitUntil = p => tasks.push(p);
  room.directory = { report: () => new Promise(resolve => { reply = resolve; }) };
  room.report();
  room.directory = null;
  assert.equal(await join('192.0.2.2', '?mode=haul'), 101);
  reply([]);
  await Promise.all(tasks);
  assert.equal(room.haul.clients.has(first.ws), false);
  assert.equal(room.people(), 1);
});

test('the live Haul address quota defaults to six seats', async () => {
  const { HAUL_SEATS_PER_ADDRESS } = await import('../src/directory.mjs');
  assert.equal(HAUL_SEATS_PER_ADDRESS, 6);
});

test('the address cap accepts the upgrade and sends a distinct close frame', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { join, upgrade } = harness(t, 'haul-practice');
  const args = ['192.0.2.1', '?mode=haul-practice'];
  assert.equal(await join(...args), 101);
  assert.equal(await join(...args), 101);
  const refused = await upgrade(...args);
  assert.equal(refused.status, 101);
  assert.equal(refused.webSocket.accepted, true);
  assert.equal(refused.webSocket.code, 4029);
});

test('lab-k135: a restarted Directory keys addresses afresh; held seats still renew and nobody is locked out', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 100_000;
  t.mock.method(Date, 'now', () => now);
  const { rooms, join, db, ctx, restartDirectory } = harness(t, 'haul-practice');
  const ip = '192.0.2.7', query = '?mode=haul-practice';
  assert.equal(await join(ip, query), 101);
  assert.equal(await join(ip, query), 101);
  assert.equal(await join(ip, query), 4029, 'the cap of two holds under one key');
  const stored = db.prepare('SELECT address FROM haul_seat').all().map(row => row.address);
  assert.equal(new Set(stored).size, 1);
  // Simulate the stored form before this change for one row: a plain SHA-256 digest of the address key.
  const plain = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip)))));
  assert.notEqual(stored[0], plain);
  db.prepare('UPDATE haul_seat SET address = ? WHERE rowid = (SELECT min(rowid) FROM haul_seat)').run(plain);
  restartDirectory(); // eviction or deploy: the in-memory key is gone
  const tasks = [];
  ctx.waitUntil = p => tasks.push(p);
  now += 15_000;
  for (const room of rooms.values()) { room.directory = null; room.report(); }
  await Promise.all(tasks.splice(0));
  assert.equal(db.prepare("SELECT count(*) AS n FROM haul_seat WHERE address = ''").get().n, 2, 'old digests, plain or keyed, are blanked');
  assert.equal(db.prepare('SELECT count(*) AS n FROM haul_seat WHERE live = 1 AND expires > ?').get(now + 30_000).n, 2, 'held seats renew by receipt');
  for (const room of rooms.values()) assert.equal(room.people(), 1, 'no seated player loses a seat');
  assert.equal(await join(ip, query), 101, 'the address is admitted again under the new key');
  assert.equal(await join(ip, query), 101);
  assert.equal(await join(ip, query), 4029, 'the count restarts at most once per lost key');
});

test('a thrown Haul room admission releases its unconfirmed address slot before retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'error', () => {});
  const { rooms, join, db } = harness(t, 'haul-practice');
  const take = () => join('192.0.2.1', '?mode=haul-practice');
  assert.equal(await take(), 101);
  rooms.set('haul-practice:enam-1', { async fetch() { throw new Error('room offline'); } });
  assert.equal(await take(), 101);
  assert.equal(db.prepare('SELECT count(*) AS n FROM haul_seat WHERE live = 0').get().n, 0);
  assert.equal(rooms.get('haul-practice:enam-2').people(), 1);
});

for (const failure of ['rpc', 'lookup']) test('a Directory ' + failure + ' outage allows a held Haul seat to resume and refuses a fresh seat', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'error', () => {});
  const { env, rooms, join } = harness(t, 'haul-practice');
  const ip = '192.0.2.1', query = '?mode=haul-practice';
  assert.equal(await join(ip, query), 101);
  const room = rooms.get('haul-practice:enam-0');
  const seat = room.haul.clients.values().next().value;
  const outage = async () => { throw new Error('directory offline'); };
  room.directory = null;
  const getDirectory = env.DIRECTORY.getByName;
  env.DIRECTORY.getByName = () => {
    if (failure === 'lookup') throw new Error('directory unavailable');
    return { assign: outage, report: outage };
  };
  room.webSocketClose(seat.ws, 1006);
  const back = query + '&room=enam-0&resume=' + seat.token;
  assert.equal(await join(ip, back), 101);
  const resumed = room.haul.clients.values().next().value;
  assert.ok(resumed.token === seat.token && resumed.seat === seat.seat);
  assert.equal(await join(ip, query + '&recover=1&explicit=1'), 503);
  assert.equal(rooms.size, 1);
  env.DIRECTORY.getByName = getDirectory;
  const tasks = [];
  room.ctx.waitUntil = task => tasks.push(task);
  room.directory = null;
  room.report();
  await Promise.all(tasks);
  assert.equal(room.people(), 1, 'the next successful report confirms the resumed seat');
});

test('a held seat that changes address during an outage must get a grant at its new address on recovery', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'error', () => {});
  const { env, rooms, ctx, join, db } = harness(t, 'haul-practice');
  const query = '?mode=haul-practice', moved = '192.0.2.2';
  assert.equal(await join('192.0.2.1', query), 101);
  const room = rooms.get('haul-practice:enam-0'), seat = room.haul.clients.values().next().value;
  const back = query + '&room=enam-0&resume=' + seat.token;
  const lookup = env.DIRECTORY.getByName;
  env.DIRECTORY.getByName = () => { throw new Error('directory unavailable'); };
  room.directory = null;
  assert.equal(await join(moved, back), 101);
  assert.equal(room.people(), 1);
  env.DIRECTORY.getByName = lookup;
  const tasks = [];
  ctx.waitUntil = task => tasks.push(task);
  room.report();
  await Promise.all(tasks);
  assert.equal(room.people(), 0, 'the Directory has no receipt for the new address');
  assert.equal(await join(moved, back), 101, 'the normal redial can reclaim the held seat');
  await Promise.all(tasks);
  assert.equal(db.prepare('SELECT count(*) AS n FROM haul_seat WHERE live=1').get().n, 1);
  assert.equal(await join(moved, query), 101);
  assert.equal(await join(moved, query), 4029, 'the resumed seat counts at the new address');
});

test('keyed load-test joins can exceed the address cap in ordinary Haul rooms', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { env, join, db } = harness(t, 'haul-practice');
  env.LOADTEST_KEY = crypto.randomUUID();
  const take = query => join('127.0.0.1', '?mode=haul-practice' + query);
  assert.equal(await take(''), 101);
  assert.equal(await take(''), 101);
  for (let n = 0; n < 3; n++) assert.equal(await take('&lt=' + env.LOADTEST_KEY), 101);
  assert.equal(db.prepare('SELECT count(*) AS n FROM haul_seat WHERE live = 1').get().n, 2);
  assert.equal(await take('&lt=invalid'), 4029);
});
