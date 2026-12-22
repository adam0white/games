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
function chargeHours(object, hours) {
  for (let i = 0; i < hours; i++) {
    const to = noon - Math.floor(i / DAY_ROOM_HOURS) * day;
    object.report({ from: to - hour, to });
  }
}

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

test('a report splits milliseconds at UTC midnight and totals survive restart', t => {
  const midnight = Date.UTC(2026, 11, 23);
  const { object, make, db } = ledger(t, midnight + 1250);
  const state = object.report({ from: midnight - 8750, to: midnight + 1250 });
  assert.equal(state.day, '2026-12-23');
  assert.equal(state.dayHours, 1250 / hour);
  assert.equal(state.monthHours, 10_000 / hour);
  assert.deepEqual(make().status(), state);
  assert.equal(db.prepare('SELECT ms FROM days WHERE day=?').get('2026-12-22').ms, 8750);
});

test('the daily limit closes admission before assignment in every mode and region', async t => {
  const { object, env } = ledger(t);
  sockets(t);
  // Without the guard this path would be admitted.
  env.ROOM = { idFromName: n => n, get: () => ({ fetch: () => new Response('joined') }) };
  chargeHours(object, DAY_ROOM_HOURS);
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
  chargeHours(object, MONTH_ROOM_HOURS);
  assert.equal(object.status().monthHours, MONTH_ROOM_HOURS);
  t.mock.timers.tick(day);
  assert.equal(object.status().dayHours, 0);
  const response = await fetchGame(env, '/haul/socket');
  assert.deepEqual(response.webSocket, { code: 4030, reason: 'budget-month' });
  const jan = Date.UTC(2027, 0, 1);
  t.mock.timers.setTime(jan + 2000);
  const state = object.report({ from: jan - 1000, to: jan + 2000 });
  assert.equal(state.open, true);
  assert.equal(state.monthHours, 2000 / hour);
  assert.equal(state.dayHours, state.monthHours);
});

test('admission caches only settled verdicts for 30 seconds at most and never past UTC midnight', async t => {
  const { env, object } = ledger(t, noon + 12 * hour - 40_000);
  const reads = t.mock.method(object, 'status');
  assert.deepEqual(await Promise.all([admission(env), admission(env)]), [null, null]);
  assert.equal(await admission(env), null);
  assert.equal(reads.mock.callCount(), 2);
  chargeHours(object, DAY_ROOM_HOURS);
  t.mock.timers.tick(29_999);
  assert.equal(await admission(env), null);
  t.mock.timers.tick(1);
  assert.equal(await admission(env), 'budget-day');
  t.mock.timers.tick(10_000);
  assert.equal(await admission(env), null);
});

test('cancelling a stale read cannot cancel a concurrent admission or cache a failure', async t => {
  const { env, object } = ledger(t);
  const first = new AbortController();
  const status = t.mock.method(object, 'status', () => ({ day: '2026-12-22', reason: 'budget-day' }));
  status.mock.mockImplementationOnce(() => new Promise((_, reject) => {
    first.signal.addEventListener('abort', () => reject(first.signal.reason));
  }));
  const cancelled = admission(env);
  const other = admission(env);
  first.abort();
  assert.equal(await cancelled, null);
  assert.equal(await other, 'budget-day');
  assert.equal(await admission(env), 'budget-day');
  assert.equal(status.mock.callCount(), 2);
});

test('each stale admission has its own two-second deadline', async t => {
  const { env, object } = ledger(t);
  t.mock.method(object, 'status', () => new Promise(() => {}));
  const first = admission(env);
  t.mock.timers.tick(1000);
  let settled = false;
  const second = admission(env).finally(() => { settled = true; });
  t.mock.timers.tick(1000);
  assert.equal(await first, null);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  t.mock.timers.tick(1000);
  assert.equal(await second, null);
});

test('a failed or stalled ledger admits seats and logs at most once a minute', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: noon + day });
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

test('a stale admission reply crossing midnight cannot close the new day', async t => {
  const { env, object } = ledger(t, noon + 12 * hour - 1);
  const late = Promise.withResolvers();
  const status = t.mock.method(object, 'status');
  status.mock.mockImplementationOnce(() => late.promise);
  const pending = admission(env);
  t.mock.timers.tick(1);
  late.resolve({ day: '2026-12-22', reason: 'budget-day' });
  assert.equal(await pending, null);
  assert.equal(await admission(env), null);
  assert.equal(status.mock.callCount(), 2);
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
  const { host, flush } = metered(t, ({ from, to }) => {
    durations.push(to - from);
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

test('two failed reports carry forward one saved number across a room reset', async t => {
  t.mock.method(console, 'error', () => {});
  const attempts = [];
  const { host, flush } = metered(t, ({ from, to }) => {
    attempts.push(to - from);
    if (attempts.length <= 2) throw new Error('offline');
    return { open: true };
  });
  host.clock.start();
  t.mock.timers.tick(60_000);
  await flush();
  assert.equal(host.ctx.storage.kv.get('unreportedMs'), 60_000);
  // Reset 10 s after the checkpoint. Discard all old in-memory timers.
  t.mock.timers.tick(10_000);
  clearTimeout(host.clock.timer);
  const replacement = new Room(host.ctx, host.env);
  replacement.clock.start();
  t.mock.timers.tick(60_000);
  await flush();
  assert.equal(host.ctx.storage.kv.get('unreportedMs'), 120_000);
  t.mock.timers.tick(60_000);
  await flush();
  assert.deepEqual(attempts, [60_000, 120_000, 180_000]);
  assert.equal(host.ctx.storage.kv.has('unreportedMs'), false);
});

test('a stalled report skips ticks and flushes only the remaining time at shutdown', async t => {
  const first = Promise.withResolvers(), attempts = [];
  const { host, flush } = metered(t, ({ from, to }) => {
    attempts.push(to - from);
    return attempts.length === 1 ? first.promise : { open: true };
  });
  host.clock.start();
  for (let i = 0; i < 4; i++) t.mock.timers.tick(60_000);
  t.mock.timers.tick(1000);
  host.clock.stop();
  assert.deepEqual(attempts, [60_000]);
  first.resolve({ open: true });
  await flush();
  assert.deepEqual(attempts, [60_000, 181_000]);
});

test('early reports carry failed time in memory and checkpoint at most once a minute', async t => {
  t.mock.method(console, 'error', () => {});
  const attempts = [];
  const { host, flush } = metered(t, ({ from, to }) => {
    attempts.push(to - from);
    if (attempts.length < 4) throw new Error('offline');
    return { open: true };
  });
  const kv = host.ctx.storage.kv;
  const saves = t.mock.method(kv, 'put');
  host.clock.start();
  for (let i = 0; i < 3; i++) {
    t.mock.timers.tick(10_000);
    await host.clock.flush();
  }
  assert.equal(saves.mock.callCount(), 1);
  assert.equal(kv.get('unreportedMs'), 10_000);
  t.mock.timers.tick(60_000);
  await flush();
  assert.deepEqual(attempts, [10_000, 20_000, 30_000, 90_000]);
  assert.equal(kv.has('unreportedMs'), false);
});

test('shutdown retries once, logs lost seconds once and drops the outage total', async t => {
  const logged = t.mock.method(console, 'error', () => {});
  const report = t.mock.fn(() => { throw new Error('offline'); });
  const { host, flush } = metered(t, report);
  const alarm = host.ctx.storage.setAlarm = t.mock.fn();
  host.clock.start();
  t.mock.timers.tick(60_000);
  await flush();
  t.mock.timers.tick(2500);
  host.clock.stop();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(report.mock.callCount(), 2);
  t.mock.timers.tick(1000);
  await flush();
  t.mock.timers.tick(31 * day);
  assert.equal(alarm.mock.callCount(), 0);
  assert.equal(report.mock.callCount(), 3);
  assert.equal(logged.mock.calls.filter(c => /lost 62\.5 seconds/.test(c.arguments[0])).length, 1);
  assert.equal(host.ctx.storage.kv.has('unreportedMs'), false);
  report.mock.mockImplementation(() => ({ open: true }));
  host.clock.start();
  t.mock.timers.tick(60_000);
  await flush();
  const [last] = report.mock.calls.at(-1).arguments;
  assert.equal(last.to - last.from, 60_000);
});

for (const period of ['day', 'month']) test('a late ' + period + ' closure cannot cross its UTC boundary', async t => {
  const response = Promise.withResolvers();
  const { host, flush } = metered(t, () => response.promise);
  const reset = Date.UTC(2027, 0, 1);
  t.mock.timers.setTime(reset - 61_000);
  const client = await join(host);
  t.mock.timers.tick(60_000);
  t.mock.timers.tick(1001);
  response.resolve({ reason: 'budget-' + period, month: '2026-12', day: '2026-12-31' });
  await flush();
  assert.equal(client.ws.closed, undefined);
  assert.equal(host.clock.reason, null);
});

test('a late closure from a stopped clock cannot close the next session', async t => {
  const response = Promise.withResolvers();
  const { host, flush } = metered(t, () => response.promise);
  const first = await join(host);
  host.drop(first.ws);
  t.mock.timers.tick(30_000);
  assert.equal(host.world, null);
  const next = await join(host);
  response.resolve({ reason: 'budget-day', day: '1970-01-01' });
  await flush();
  assert.equal(next.ws.closed, undefined);
  assert.equal(host.clock.reason, null);
});

test('Crumbwar closes all sockets and cancels timers on the first closed report', async t => {
  const { host, flush } = metered(t, () => ({ open: false, reason: 'budget-month', month: '1970-01' }));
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
  const { host, flush } = metered(t, () => ({ open: false, reason: 'budget-day', day: '1970-01-01' }));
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
  const { host, flush } = metered(t, () => ({ open: false, reason: 'budget-day', day: '1970-01-01' }));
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
  const { host, flush } = metered(t, row => { rows.push(row); return { open: true }; });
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
  chargeHours(object, DAY_ROOM_HOURS);
  assert.equal(object.status().reason, 'budget-day');
  await Promise.resolve();
  env.DIRECTORY = original;
  assert.equal(object.status().reason, 'budget-day');
  assert.equal((await (await fetchGame(env, '/crumbwar/api/health')).json()).alerts.length, 1);
});

test('a throwing ledger leaves a new Haul seat and its rematch playable', async t => {
  t.mock.method(console, 'error', () => {});
  const { host, flush } = metered(t);
  host.env.ROOM_LEDGER.getByName = () => { throw new Error('offline'); };
  host.env.ROOM = { idFromName: name => name, get: () => host };
  host.env.DIRECTORY.getByName = () => ({ assign: () => 'enam-0', report: async () => {} });
  host.mode = host.world = null;
  assert.equal((await fetchGame(host.env, '/haul/socket')).status, 101);
  const table = host.haul, [client] = table.clients.values();
  t.mock.timers.tick(500);
  while (!table.state.result) table.tick();
  host.webSocketMessage(client.ws, '[1,"again"]');
  await flush();
  assert.equal(table.round, 2);
  assert.equal(client.ws.closed, undefined);
});

test('a stalled Haul rematch report leaves play open without starting another RPC', async t => {
  const report = t.mock.fn(() => new Promise(() => {}));
  const { host } = metered(t, report);
  host.mode = host.world = null;
  await host.fetch(new Request('https://room/?name=enam-0&mode=haul&v=' + HAUL_VERSION));
  const table = host.haul, [client] = table.clients.values();
  t.mock.timers.tick(500);
  while (!table.state.result) table.tick();
  host.webSocketMessage(client.ws, '[1,"again"]');
  assert.equal(table.round, 1);
  for (let i = 0; i < 3; i++) t.mock.timers.tick(1000);
  assert.equal(table.round, 2);
  assert.equal(report.mock.callCount(), 1);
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
