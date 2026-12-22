import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Directory, Room, worker, mockRoom, join } from './helpers/room.mjs';
import { DAY_ROOM_HOURS, MONTH_ROOM_HOURS } from '../src/budget-limits.mjs';
import { admission } from '../src/budget.mjs';
import { HAUL_VERSION, unpackFrame } from '../public/haul/play/wire.js';

const { RoomLedger } = await import('../src/index.mjs');
class KV extends Map { put(key, value) { this.set(key, value); } }
const hour = 3_600_000, day = 24 * hour;
const noon = Date.UTC(2026, 11, 22, 12);
const interval = (from, to) => ({ id: crypto.randomUUID(), from, to });

function ledger(t, now = noon) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
  t.mock.method(console, 'error', () => {});
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const ctx = { waitUntil() {}, storage: {
    kv: new KV(),
    sql: { exec(sql, ...args) {
      const rows = db.prepare(sql).all(...args);
      return { toArray: () => rows };
    } },
    transactionSync(fn) {
      db.exec('BEGIN');
      try { const value = fn(); db.exec('COMMIT'); return value; }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  } };
  const directory = new Directory(ctx, {});
  const metrics = directory.metrics.bind(directory);
  directory.metrics = async since => metrics(since);
  const alert = directory.alert.bind(directory);
  directory.alert = async (...args) => alert(...args);
  const env = { DIRECTORY: { getByName: () => directory } };
  const make = () => new RoomLedger(ctx, env);
  const object = make();
  env.ROOM_LEDGER = { getByName(name) { assert.equal(name, 'global'); return object; } };
  return { env, make, object, db };
}

function sockets(t) {
  const original = globalThis.Response, pair = globalThis.WebSocketPair;
  globalThis.Response = class extends original {
    constructor(body, init) { if (init?.status === 101) return init; super(body, init); }
  };
  globalThis.WebSocketPair = class {
    constructor() {
      const peer = this[0] = {};
      this[1] = { accept() {}, close(code, reason) { Object.assign(peer, { code, reason }); } };
    }
  };
  t.after(() => {
    globalThis.Response = original;
    if (pair) globalThis.WebSocketPair = pair;
    else delete globalThis.WebSocketPair;
  });
}
const fetchGame = (env, path, continent = 'NA') => {
  const request = new Request('https://game.test' + path, { headers: { Origin: 'https://game.test', Upgrade: 'websocket' } });
  request.cf = { continent };
  return worker.fetch(request, env);
};

test('a retry across UTC midnight splits milliseconds once, even after restart', t => {
  const midnight = Date.UTC(2026, 11, 23);
  const { object, make, db } = ledger(t, midnight + 1250);
  const report = [interval(midnight - 8750, midnight + 1250)];
  const state = object.report(report);
  assert.equal(state.day, '2026-12-23');
  assert.equal(state.dayHours, 1250 / hour);
  assert.equal(state.monthHours, 10_000 / hour);
  assert.deepEqual(make().report(report), state);
  assert.equal(db.prepare('SELECT ms FROM days WHERE day=?').get('2026-12-22').ms, 8750);
});

test('the daily limit closes admission before assignment in every mode and region', async t => {
  const { object, env } = ledger(t);
  sockets(t);
  // Without the guard this path would be admitted.
  env.ROOM = { idFromName: n => n, get: () => ({ fetch: () => new Response('joined') }) };
  object.report(Array.from({ length: DAY_ROOM_HOURS }, () => interval(noon - hour, noon)));
  for (const mode of ['classic', 'feast', 'rush', 'haul', 'haul-practice']) {
    const path = mode.startsWith('haul') ? '/haul/socket' : '/crumbwar/play';
    for (const continent of ['NA', 'SA', 'EU', 'AF', 'AS', 'OC']) {
      const response = await fetchGame(env, path + '?mode=' + mode, continent);
      assert.deepEqual(response.webSocket, { code: 4030, reason: 'budget-day' });
    }
  }
  assert.equal((await fetchGame(env, '/crumbwar/play?room=weur-0')).webSocket.reason, 'budget-day');
  const { alerts } = await (await fetchGame(env, '/crumbwar/api/health')).json();
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, 'budget_closed');
  assert.equal(JSON.parse(alerts[0].detail).dayHours, DAY_ROOM_HOURS);
  assert.equal((await fetchGame(env, '/haul/api/metrics')).status, 404);
  env.LOADTEST_KEY = crypto.randomUUID();
  const metrics = await (await fetchGame(env, '/haul/api/metrics?lt=' + env.LOADTEST_KEY)).json();
  assert.deepEqual(metrics.budget, { day: '2026-12-22', dayHours: DAY_ROOM_HOURS, dayLimit: DAY_ROOM_HOURS, month: '2026-12',
    monthHours: DAY_ROOM_HOURS, monthLimit: MONTH_ROOM_HOURS, open: false, reason: 'budget-day' });
  const regional = await fetchGame(env, '/crumbwar/api/status?lt=' + env.LOADTEST_KEY);
  assert.ok(Array.isArray(await regional.json()));
  assert.deepEqual(JSON.parse(regional.headers.get('X-Room-Budget')), metrics.budget);
  env.ROOM.getByName = () => ({ stats: () => ({ running: false }) });
  const single = await fetchGame(env, '/crumbwar/api/status?room=enam-0&lt=' + env.LOADTEST_KEY);
  assert.deepEqual((await single.json()).budget, metrics.budget);
  t.mock.timers.tick(12 * hour);
  assert.deepEqual([object.status().open, object.status().dayHours, object.status().monthHours], [true, 0, DAY_ROOM_HOURS]);
});

test('month closure persists across days and resets at the UTC year boundary', async t => {
  const { env, object } = ledger(t);
  sockets(t);
  object.report(Array.from({ length: MONTH_ROOM_HOURS }, (_, i) => {
    const end = noon - Math.floor(i / DAY_ROOM_HOURS) * day;
    return interval(end - hour, end);
  }));
  assert.equal(object.status().monthHours, MONTH_ROOM_HOURS);
  t.mock.timers.tick(day);
  assert.equal(object.status().dayHours, 0);
  const response = await fetchGame(env, '/haul/socket');
  assert.deepEqual(response.webSocket, { code: 4030, reason: 'budget-month' });
  const jan = Date.UTC(2027, 0, 1);
  t.mock.timers.setTime(jan + 2000);
  const state = object.report([interval(jan - 1000, jan + 2000)]);
  assert.equal(state.open, true);
  assert.equal(state.monthHours, 2000 / hour);
  assert.equal(state.dayHours, state.monthHours);
});

test('admission shares reads for 30 seconds at most and never past UTC midnight', async t => {
  const { env, object } = ledger(t, noon + 12 * hour - 40_000);
  const reads = t.mock.method(object, 'status');
  assert.deepEqual(await Promise.all([admission(env), admission(env)]), [null, null]);
  assert.equal(reads.mock.callCount(), 1);
  object.report(Array.from({ length: DAY_ROOM_HOURS }, () => interval(noon - hour, noon)));
  t.mock.timers.tick(29_999);
  assert.equal(await admission(env), null);
  t.mock.timers.tick(1);
  assert.equal(await admission(env), 'budget-day');
  t.mock.timers.tick(10_000);
  assert.equal(await admission(env), null);
});

test('a failed or stalled ledger admits seats and logs at most once a minute', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: noon });
  const logged = t.mock.method(console, 'error', () => {});
  const env = {
    ROOM_LEDGER: { getByName: () => ({ status() { throw new Error('offline'); } }) },
    DIRECTORY: { getByName: () => ({ assign: () => 'enam-0' }) },
    ROOM: { idFromName: n => n, get: () => ({ fetch: () => new Response('joined') }) },
  };
  for (let i = 0; i < 2; i++) {
    assert.equal(await (await fetchGame(env, '/crumbwar/play')).text(), 'joined');
    t.mock.timers.tick(30_000);
  }
  assert.equal(logged.mock.callCount(), 1);
  env.ROOM_LEDGER.getByName = () => ({ status: () => new Promise(() => {}) });
  const verdict = admission(env);
  t.mock.timers.tick(2000);
  assert.equal(await verdict, null);
  assert.equal(logged.mock.callCount(), 2);
});

function metered(t, report) {
  const host = mockRoom(t);
  const tasks = [];
  host.ctx.waitUntil = task => tasks.push(task);
  host.ctx.storage.kv = new KV();
  host.env.ROOM_LEDGER = { getByName: () => ({ report }) };
  const flush = async () => { while (tasks.length) await Promise.all(tasks.splice(0)); };
  return { host, flush };
}

test('wall time includes reconnect and final grace, excludes sleep and counts a room once', async t => {
  const durations = [];
  const { host, flush } = metered(t, rows => {
    durations.push(rows.reduce((sum, r) => sum + r.to - r.from, 0));
    return { open: true };
  });
  const first = await join(host), second = await join(host);
  t.mock.timers.tick(40_000);
  host.drop(first.ws);
  host.drop(second.ws);
  t.mock.timers.tick(21_000);
  await flush();
  assert.deepEqual(durations, [61_000]);
  const back = await join(host, 'explicit=1&resume=' + first.token);
  t.mock.timers.tick(4000);
  host.drop(back.ws);
  t.mock.timers.tick(30_000);
  await flush();
  t.mock.timers.tick(hour);
  await flush();
  assert.deepEqual(durations, [61_000, 34_000]);
  assert.equal(host.world, null);
});

test('a stopped room retries accumulated time by alarm after a restart', async t => {
  t.mock.method(console, 'error', () => {});
  const batches = [];
  const { host, flush } = metered(t, rows => {
    batches.push(structuredClone(rows));
    if (batches.length < 3) throw new Error('lost reply');
    return { open: true };
  });
  let alarm;
  host.ctx.storage.setAlarm = at => { alarm = at; };
  t.mock.timers.setTime(Date.UTC(2026, 11, 31, 23, 58));
  const client = await join(host);
  t.mock.timers.tick(60_000);
  await flush();
  host.drop(client.ws);
  t.mock.timers.tick(30_000);
  await flush();
  assert.ok(alarm > Date.now());
  t.mock.timers.setTime(alarm);
  await new Room(host.ctx, host.env).alarm();
  assert.deepEqual(batches[2], batches[1]);
  assert.deepEqual(batches[2][0], batches[0][0]);
  assert.deepEqual(batches[2].map(r => r.to - r.from), [60_000, 30_000]);
  assert.equal(host.ctx.storage.kv.has('unreported'), false);
});

test('Crumbwar closes all sockets and cancels timers on the first closed report', async t => {
  const { host, flush } = metered(t, () => ({ open: false, reason: 'budget-month' }));
  const a = await join(host), b = await join(host);
  const close = t.mock.method(a.ws, 'close');
  t.mock.timers.tick(60_000);
  await flush();
  assert.deepEqual(close.mock.calls[0].arguments, [4030, 'budget-month']);
  assert.equal(b.ws.closed, 4030);
  assert.equal(host.world, null);
  assert.equal(host.timer, null);
  assert.equal(host.emptyTimer, null);
});

for (const mode of ['haul', 'haul-practice']) test(mode + ' sends the horn before budget closure and cannot rematch', async t => {
  const { host, flush } = metered(t, () => ({ open: false, reason: 'budget-day' }));
  host.mode = host.world = null;
  await host.fetch(new Request('https://room/?name=enam-0&mode=' + mode + '&v=' + HAUL_VERSION));
  const table = host.haul, [client] = table.clients.values();
  // A delayed wake advances at most three game ticks. Keep the connection alive.
  t.mock.timers.setTime(Date.now() + 59_999);
  host.webSocketMessage(client.ws, 'p');
  t.mock.timers.tick(1);
  await flush();
  assert.equal(client.ws.closed, undefined);
  for (let i = 0; i < 1000 && table.state; i++) table.tick();
  assert.ok(unpackFrame(JSON.parse(client.ws.sent.at(-1))).state.result);
  host.webSocketMessage(client.ws, '[1,"again"]');
  assert.equal(client.ws.closed, 4030);
  assert.equal(table.state, null);
  assert.equal(table.timer, null);
});

test('a Haul vote before the first minute must pass the ledger before a reset', async t => {
  const { host, flush } = metered(t, () => ({ open: false, reason: 'budget-day' }));
  host.mode = host.world = null;
  await host.fetch(new Request('https://room/?name=enam-0&mode=haul&v=' + HAUL_VERSION));
  const table = host.haul, [client] = table.clients.values();
  t.mock.timers.tick(500);
  while (!table.state.result) table.tick();
  host.webSocketMessage(client.ws, '[1,"again"]');
  await flush();
  assert.equal(client.ws.closed, 4030);
  assert.equal(table.state, null);
});

test('a failed first welcome still counts the empty 30-second grace timer', async t => {
  const rows = [];
  const { host, flush } = metered(t, batch => { rows.push(...batch); return { open: true }; });
  host.ctx.acceptWebSocket = ws => { ws.send = () => { throw new Error('closed'); }; };
  await host.fetch(new Request('https://room/?name=enam-0'));
  assert.equal(host.people(), 0);
  t.mock.timers.tick(30_000);
  await flush();
  assert.equal(rows[0].to - rows[0].from, 30_000);
  assert.equal(host.world, null);
});

test('telemetry failures cannot reopen the budget or suppress the next alert attempt', async t => {
  const { object, env } = ledger(t);
  env.METRICS = { writeDataPoint() { throw new Error('unavailable'); } };
  const original = env.DIRECTORY;
  env.DIRECTORY = { getByName: () => ({ alert: async () => { throw new Error('offline'); } }) };
  assert.equal(object.report(Array.from({ length: DAY_ROOM_HOURS }, () => interval(noon - hour, noon))).reason, 'budget-day');
  await Promise.resolve();
  env.DIRECTORY = original;
  assert.equal(object.status().reason, 'budget-day');
  assert.equal((await (await fetchGame(env, '/crumbwar/api/health')).json()).alerts.length, 1);
});

test('Haul rechecks votes after the ledger replies and starts only one rematch', async t => {
  let grant, reports = 0;
  const { host, flush } = metered(t, () => {
    reports++;
    return new Promise(resolve => { grant = resolve; });
  });
  host.mode = host.world = null;
  await host.fetch(new Request('https://room/?name=enam-0&mode=haul&v=' + HAUL_VERSION));
  const table = host.haul, [client] = table.clients.values();
  t.mock.timers.tick(500);
  while (!table.state.result) table.tick();
  for (let i = 0; i < 3; i++) host.webSocketMessage(client.ws, '[1,"again"]');
  await Promise.resolve();
  assert.equal(table.round, 1);
  assert.equal(reports, 1);
  grant({ open: true });
  await flush();
  assert.equal(table.round, 2);
  assert.equal(unpackFrame(JSON.parse(client.ws.sent.at(-1))).state.round, 2);
});
