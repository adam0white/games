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
const midnight = noon + 12 * hour, jan = Date.UTC(2027, 0, 1);
const daily = { reason: 'budget-day', until: midnight };
const monthly = { reason: 'budget-month', until: jan };
const report = (object, totalMs, epoch = 'first', objectKey = 'one') =>
  object.report({ objectKey, epoch, totalMs });
const chargeHours = (object, hours) => report(object, hours * hour);

function ledger(t, now = noon) {
  if (now !== null) t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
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
  return { env, make, object, db, ctx };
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
const fetchGame = (env, path, continent = 'NA', ctx) => {
  const request = new Request('https://game.test' + path, { headers: { Origin: 'https://game.test', Upgrade: 'websocket' } });
  request.cf = { continent };
  return worker.fetch(request, env, ctx);
};

function background() {
  const tasks = [];
  return { tasks, waitUntil(task) { tasks.push(task); }, async drain() { await Promise.all(tasks.splice(0)); } };
}

test('all newly reported time goes to the UTC day of arrival, even across a reset', t => {
  const { object, make, db } = ledger(t, midnight - 8750);
  report(object, 5000);
  t.mock.timers.tick(10_000);
  const state = report(make(), 15_000);
  assert.equal(state.day, '2026-12-23');
  assert.equal(state.dayHours, 10_000 / hour);
  assert.equal(state.monthHours, 15_000 / hour);
  assert.equal(state.until, null);
  assert.deepEqual(make().status(), state);
  assert.equal(db.prepare('SELECT ms FROM days WHERE day=?').get('2026-12-22').ms, 5000);
});

test('older and duplicate totals never lower the stored total, a new epoch starts at zero', t => {
  const { object, db } = ledger(t);
  for (const total of [1000, 1000, 700, 1500]) report(object, total);
  report(object, 300, 'second');
  report(object, 500, 'second');
  report(object, 500, 'second', 'two');
  assert.equal(db.prepare('SELECT ms FROM days').get().ms, 2500);
  assert.equal(db.prepare('SELECT count(*) AS n FROM rooms').get().n, 2);
});

test('a failed room checkpoint rolls back the daily charge too', t => {
  const { object, db } = ledger(t);
  db.exec("CREATE TRIGGER fail BEFORE INSERT ON rooms BEGIN SELECT RAISE(ABORT, 'offline'); END");
  assert.throws(() => report(object, 2000), /offline/);
  assert.equal(object.status().dayHours, 0);
  db.exec('DROP TRIGGER fail');
  assert.equal(report(object, 2000).dayHours, 2000 / hour);
});

test('ledger pruning runs once per UTC day across reconstruction and respects last contact', t => {
  const { object, make, db, ctx } = ledger(t);
  const sql = t.mock.method(ctx.storage.sql, 'exec');
  const prunes = () => sql.mock.calls.filter(c => /DELETE FROM rooms/i.test(c.arguments[0])).length;
  report(object, 500);
  report(object, 500, 'first', 'silent');
  for (let i = 0; i < 85; i++) report(make(), 500);
  assert.equal(prunes(), 1);
  t.mock.timers.tick(30 * day);
  report(make(), 500);
  t.mock.timers.tick(11 * day);
  report(make(), 100, 'first', 'new');
  report(make(), 600);
  assert.equal(prunes(), 3);
  assert.deepEqual(db.prepare('SELECT key FROM rooms ORDER BY key').all().map(r => r.key), ['new', 'one']);
  assert.equal(object.status().dayHours, 200 / hour);
});

test('the daily limit closes admission before assignment in every mode and region', async t => {
  const { object, env } = ledger(t);
  sockets(t);
  // Without the guard this path would be admitted.
  env.ROOM = { idFromName: n => n, get: () => ({ fetch: () => new Response('joined') }) };
  chargeHours(object, DAY_ROOM_HOURS);
  const ctx = background();
  assert.equal(admission(env, ctx), null);
  await ctx.drain();
  for (const mode of ['classic', 'feast', 'rush', 'haul', 'haul-practice']) {
    const path = mode.startsWith('haul') ? '/haul/socket' : '/crumbwar/play';
    for (const continent of ['NA', 'SA', 'EU', 'AF', 'AS', 'OC']) {
      const response = await fetchGame(env, path + '?mode=' + mode, continent);
      assert.deepEqual(response.webSocket, { code: 4030, reason: JSON.stringify(daily) });
    }
  }
  assert.equal((await fetchGame(env, '/crumbwar/play?room=weur-0')).webSocket.reason, JSON.stringify(daily));
  const { alerts } = await (await fetchGame(env, '/crumbwar/api/health')).json();
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, 'budget_closed');
  assert.equal(JSON.parse(alerts[0].detail).dayHours, DAY_ROOM_HOURS);
  assert.equal((await fetchGame(env, '/haul/api/metrics')).status, 404);
  env.LOADTEST_KEY = crypto.randomUUID();
  const metrics = await (await fetchGame(env, '/haul/api/metrics?lt=' + env.LOADTEST_KEY)).json();
  assert.deepEqual(metrics.budget, { day: '2026-12-22', dayHours: DAY_ROOM_HOURS, dayLimit: DAY_ROOM_HOURS, since: '2026-11-22',
    monthHours: DAY_ROOM_HOURS, monthLimit: MONTH_ROOM_HOURS, open: false, ...daily });
  const regional = await fetchGame(env, '/crumbwar/api/status?lt=' + env.LOADTEST_KEY);
  assert.ok(Array.isArray(await regional.json()));
  assert.deepEqual(JSON.parse(regional.headers.get('X-Room-Budget')), metrics.budget);
  env.ROOM.getByName = () => ({ stats: () => ({ running: false }) });
  const single = await fetchGame(env, '/crumbwar/api/status?room=enam-0&lt=' + env.LOADTEST_KEY);
  assert.deepEqual((await single.json()).budget, metrics.budget);
  t.mock.timers.tick(12 * hour);
  assert.deepEqual([object.status().open, object.status().dayHours, object.status().monthHours], [true, 0, DAY_ROOM_HOURS]);
});

test('the 31-day closure persists across days and a new year, and reopens when the old day leaves the window', async t => {
  const { env, object } = ledger(t);
  sockets(t);
  chargeHours(object, MONTH_ROOM_HOURS);
  assert.equal(object.status().monthHours, MONTH_ROOM_HOURS);
  t.mock.timers.tick(day);
  assert.equal(object.status().dayHours, 0);
  const until = Date.UTC(2026, 11, 22) + 31 * day;
  const ctx = background();
  admission(env, ctx);
  await ctx.drain();
  const response = await fetchGame(env, '/haul/socket');
  assert.deepEqual(response.webSocket, { code: 4030, reason: JSON.stringify({ reason: 'budget-month', until }) });
  t.mock.timers.setTime(until - 1);
  assert.equal(object.status().open, false);
  t.mock.timers.setTime(until);
  const state = report(object, MONTH_ROOM_HOURS * hour + 3000);
  assert.equal(state.open, true);
  assert.equal(state.monthHours, 3000 / hour);
  assert.equal(state.dayHours, state.monthHours);
});

test('no 31 days in a row exceed the monthly limit, wherever the billing month starts', t => {
  const { object, db } = ledger(t, Date.UTC(2026, 10, 1, 12));
  let total = 0, reopened = 0;
  for (let i = 0; i < 120; i++) {
    const before = object.status();
    if (before.open) report(object, (total += DAY_ROOM_HOURS) * hour);
    const after = object.status();
    if (after.reason === 'budget-month') {
      // The promised time is the first midnight at which the games really open again.
      const now = Date.now();
      t.mock.timers.setTime(after.until - 1);
      assert.equal(object.status().reason, 'budget-month');
      t.mock.timers.setTime(after.until);
      assert.equal(object.status().open, true);
      t.mock.timers.setTime(now);
      reopened++;
    }
    t.mock.timers.tick(day);
  }
  assert.ok(reopened > 20);
  const days = db.prepare('SELECT day, ms FROM days ORDER BY day').all();
  for (const start of days) {
    const from = Date.parse(start.day);
    const sum = days.filter(d => Date.parse(d.day) >= from && Date.parse(d.day) < from + 31 * day).reduce((n, d) => n + d.ms, 0) / hour;
    // One last day may cross the limit: these reports arrive a whole day at a time.
    assert.ok(sum < MONTH_ROOM_HOURS + DAY_ROOM_HOURS, start.day + ' ' + sum);
  }
});

test('cold joins share one background read and the next join observes its closure', async t => {
  const { env, object } = ledger(t);
  sockets(t);
  const ctx = background(), read = Promise.withResolvers();
  const status = t.mock.method(object, 'status', () => read.promise);
  const assign = t.mock.fn(() => 'enam-0');
  env.DIRECTORY = { getByName: () => ({ assign }) };
  env.ROOM = { idFromName: n => n, get: () => ({ fetch: () => new Response('joined') }) };
  const enter = () => fetchGame(env, '/crumbwar/play', 'NA', ctx);
  assert.equal(await (await enter()).text(), 'joined');
  assert.equal(ctx.tasks.length, 1);
  assert.equal(await (await enter()).text(), 'joined');
  assert.equal(status.mock.callCount(), 1);
  read.resolve(daily);
  await ctx.drain();
  assert.equal((await enter()).webSocket.reason, JSON.stringify(daily));
  assert.equal(assign.mock.callCount(), 2);
  assert.equal(status.mock.callCount(), 1);
});

test('operator status and metrics read fresh totals and give up on a stalled ledger after two seconds', async t => {
  const { env, object } = ledger(t);
  const status = t.mock.method(object, 'status', () => new Promise(() => {}));
  env.LOADTEST_KEY = crypto.randomUUID();
  const get = endpoint => fetchGame(env, '/crumbwar/api/' + endpoint + '?lt=' + env.LOADTEST_KEY);
  const expire = async pending => {
    while (status.mock.callCount() === calls) await new Promise(resolve => setImmediate(resolve));
    calls++;
    t.mock.timers.tick(2000);
    return pending;
  };
  let calls = 0;
  assert.equal((await expire(get('status'))).headers.get('X-Room-Budget'), 'null');
  assert.equal((await (await expire(get('metrics'))).json()).budget, null);
  // Each answer is a new read, so a change shows at once and not after the 30-second cache.
  for (const state of [daily, { open: true }]) {
    status.mock.mockImplementation(() => state);
    assert.deepEqual((await (await get('metrics')).json()).budget, state);
  }
});

test('a refresh that never settles lets another start after five seconds', async t => {
  const { env, object } = ledger(t);
  const ctx = background();
  const status = t.mock.method(object, 'status', () => daily);
  status.mock.mockImplementationOnce(() => new Promise(() => {}));
  // A cancelled request loses its deadline timer too.
  const timer = t.mock.method(globalThis, 'setTimeout', () => 0);
  assert.equal(admission(env, ctx), null);
  timer.mock.restore();
  ctx.tasks.length = 0;
  t.mock.timers.tick(5000);
  assert.equal(admission(env, ctx), null);
  assert.equal(status.mock.callCount(), 1);
  t.mock.timers.tick(1);
  assert.equal(admission(env, ctx), null);
  assert.equal(status.mock.callCount(), 2);
  await ctx.drain();
  assert.deepEqual(admission(env, ctx), daily);
});

test('one 30-second cache window per isolate, then the first refresh learns the limit', async t => {
  const { env, object } = ledger(t, midnight - 40_000);
  const ctx = background();
  const reads = t.mock.method(object, 'status');
  assert.equal(admission(env, ctx), null);
  await ctx.drain();
  assert.equal(admission(env, ctx), null);
  assert.equal(reads.mock.callCount(), 1);
  chargeHours(object, DAY_ROOM_HOURS);
  t.mock.timers.tick(29_999);
  assert.equal(admission(env, ctx), null);
  assert.equal(ctx.tasks.length, 0);
  t.mock.timers.tick(1);
  assert.equal(admission(env, ctx), null);
  assert.equal(ctx.tasks.length, 1);
  await ctx.drain();
  assert.deepEqual(admission(env, ctx), daily);
  t.mock.timers.tick(10_000);
  assert.equal(admission(env, ctx), null);
  assert.equal(ctx.tasks.length, 1);
  await ctx.drain();
});

test('a cancelled refresh keeps the last closure and the next attempt retries', async t => {
  const { env, object } = ledger(t);
  const ctx = background(), read = Promise.withResolvers();
  const status = t.mock.method(object, 'status', () => ({ open: true }));
  status.mock.mockImplementationOnce(() => daily);
  admission(env, ctx);
  await ctx.drain();
  t.mock.timers.tick(30_000);
  status.mock.mockImplementationOnce(() => read.promise);
  assert.deepEqual(admission(env, ctx), daily);
  assert.deepEqual(admission(env, ctx), daily);
  assert.equal(status.mock.callCount(), 2);
  read.reject(new Error('cancelled'));
  await ctx.drain();
  assert.deepEqual(admission(env, ctx), daily);
  await ctx.drain();
  assert.equal(admission(env, ctx), null);
  assert.equal(status.mock.callCount(), 3);
});

test('one two-second background deadline preserves closure until expiry and ignores late replies', async t => {
  const { env, object } = ledger(t, midnight - 33_000);
  const ctx = background(), read = Promise.withResolvers();
  const status = t.mock.method(object, 'status', () => read.promise);
  status.mock.mockImplementationOnce(() => daily);
  admission(env, ctx);
  await ctx.drain();
  t.mock.timers.tick(30_000);
  assert.deepEqual(admission(env, ctx), daily);
  t.mock.timers.tick(1999);
  assert.deepEqual(admission(env, ctx), daily);
  assert.equal(status.mock.callCount(), 2);
  t.mock.timers.tick(1);
  await ctx.drain();
  assert.deepEqual(admission(env, ctx), daily);
  assert.equal(status.mock.callCount(), 3);
  t.mock.timers.tick(1000);
  assert.equal(admission(env, ctx), null);
  t.mock.timers.tick(1000);
  await ctx.drain();
  read.resolve(monthly);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(admission(env, ctx), null);
  await ctx.drain();
  assert.deepEqual(admission(env, ctx), monthly);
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
  const ctx = background();
  assert.equal(admission(env, ctx), null);
  t.mock.timers.tick(2000);
  await ctx.drain();
  assert.equal(logged.mock.callCount(), 2);
});

test('a stale admission reply crossing midnight cannot close the new day', async t => {
  const { env, object } = ledger(t, noon + 12 * hour - 1);
  const late = Promise.withResolvers();
  const status = t.mock.method(object, 'status');
  status.mock.mockImplementationOnce(() => late.promise);
  const ctx = background();
  assert.equal(admission(env, ctx), null);
  t.mock.timers.tick(1);
  late.resolve(daily);
  await ctx.drain();
  assert.equal(admission(env, ctx), null);
  await ctx.drain();
  assert.equal(status.mock.callCount(), 2);
});

function metered(t, report) {
  const host = mockRoom(t);
  const tasks = [];
  host.ctx.waitUntil = task => tasks.push(task);
  host.ctx.id = 'room-one';
  host.ctx.storage.kv = new KV();
  host.env.ROOM_LEDGER = { getByName: () => ({ report }) };
  const flush = async () => { while (tasks.length) await Promise.all(tasks.splice(0)); };
  return { host, flush };
}

test('a room opened during the last cache window closes on its next minute report', async t => {
  const { host, flush } = metered(t, row => object.report(row));
  const { object, env } = ledger(t, null);
  const ctx = background();
  assert.equal(admission(env, ctx), null);
  await ctx.drain();
  chargeHours(object, DAY_ROOM_HOURS);
  t.mock.timers.tick(29_999);
  assert.equal(admission(env, ctx), null);
  const client = await join(host);
  t.mock.timers.tick(1);
  assert.equal(admission(env, ctx), null);
  await ctx.drain();
  assert.equal(admission(env, ctx).reason, 'budget-day');
  t.mock.timers.tick(59_998);
  assert.equal(client.ws.closed, undefined);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(client.ws.closed, 4030);
  assert.equal(host.world, null);
  assert.equal(object.status().dayHours, DAY_ROOM_HOURS + 1 / 60);
});

test('wall time includes reconnect and final grace, excludes sleep and counts a room once', async t => {
  const totals = [];
  const { host, flush } = metered(t, ({ totalMs }) => {
    totals.push(totalMs);
    return { open: true };
  });
  const first = await join(host), second = await join(host);
  t.mock.timers.tick(40_000);
  host.drop(first.ws);
  host.drop(second.ws);
  t.mock.timers.tick(21_000);
  await flush();
  assert.deepEqual(totals, [61_000]);
  const back = await join(host, 'explicit=1&resume=' + first.token);
  t.mock.timers.tick(4000);
  host.drop(back.ws);
  t.mock.timers.tick(30_000);
  await flush();
  t.mock.timers.tick(hour);
  await flush();
  assert.deepEqual(totals, [61_000, 95_000]);
  assert.equal(host.world, null);
});

test('85 one-minute commits with 84 lost acknowledgements charge exactly 85 minutes', async t => {
  const { host, flush } = metered(t, row => {
    const state = object.report(row);
    if (++calls < 85) throw new Error('acknowledgement lost');
    return state;
  });
  const { object, db } = ledger(t, null);
  let calls = 0;
  host.clock.start();
  for (let i = 0; i < 85; i++) {
    t.mock.timers.tick(60_000);
    await flush();
  }
  assert.equal(calls, 85);
  assert.equal(db.prepare('SELECT ms FROM days').get().ms, 85 * 60_000);
  assert.equal(object.status().open, true);
});

test('a reset resumes the same epoch after both a committed and an undelivered report', async t => {
  const attempts = [];
  const { host, flush } = metered(t, row => {
    attempts.push(row);
    if (attempts.length === 2) throw new Error('offline');
    return object.report(row);
  });
  const { object, db } = ledger(t, null);
  let room = host;
  for (let i = 0; i < 3; i++) {
    room.clock.start();
    t.mock.timers.tick(60_000);
    await flush();
    t.mock.timers.tick(10_000);
    clearTimeout(room.clock.timer);
    room = new Room(host.ctx, host.env);
  }
  assert.ok(attempts[0].epoch);
  assert.deepEqual(attempts, [60_000, 120_000, 180_000].map(totalMs =>
    ({ objectKey: 'room-one', epoch: attempts[0].epoch, totalMs })));
  assert.equal(db.prepare('SELECT ms FROM days').get().ms, 180_000);
});

test('a stalled report blocks new calls but not checkpoints or the final total', async t => {
  const first = Promise.withResolvers(), attempts = [];
  const { host, flush } = metered(t, ({ totalMs }) => {
    attempts.push(totalMs);
    return attempts.length === 1 ? first.promise : { open: true };
  });
  host.clock.start();
  for (let i = 0; i < 4; i++) t.mock.timers.tick(60_000);
  assert.equal(host.ctx.storage.kv.get('roomTime').totalMs, 240_000);
  t.mock.timers.tick(1000);
  host.clock.stop();
  assert.equal(host.ctx.storage.kv.get('roomTime').totalMs, 241_000);
  assert.deepEqual(attempts, [60_000]);
  first.resolve({ open: true });
  await flush();
  assert.deepEqual(attempts, [60_000, 241_000]);
});

const freshSeat = host => host.fetch(new Request('https://room/?name=enam-0&mode=classic'));

test('a stalled final report cannot delay a refusal or undo a background reopening', async t => {
  const final = Promise.withResolvers();
  const status = t.mock.fn(() => ({ open: true }));
  const report = t.mock.fn(() => final.promise);
  report.mock.mockImplementationOnce(() => daily);
  const { host, flush } = metered(t);
  host.env.ROOM_LEDGER = { getByName: () => ({ report, status }) };
  await join(host);
  t.mock.timers.tick(60_000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(host.world, null);
  assert.equal(report.mock.callCount(), 2);
  assert.equal((await freshSeat(host)).status, 403);
  assert.equal(status.mock.callCount(), 1);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(host.clock.closed, null);
  final.resolve(daily);
  await flush();
  assert.equal(host.clock.closed, null);
  assert.equal((await freshSeat(host)).status, 101);
});

test('concurrent fresh seats share one background read and its late answer cannot reclose a room', async t => {
  t.mock.method(console, 'error', () => {});
  const read = Promise.withResolvers();
  const status = t.mock.fn(() => read.promise);
  const { host, flush } = metered(t);
  host.env.ROOM_LEDGER = { getByName: () => ({ report: () => daily, status }) };
  await join(host);
  t.mock.timers.tick(60_000);
  await flush();
  const refusals = await Promise.all([freshSeat(host), freshSeat(host)]);
  assert.deepEqual(refusals.map(r => r.status), [403, 403]);
  assert.equal(status.mock.callCount(), 1);
  t.mock.timers.tick(2000);
  await flush();
  assert.deepEqual(host.clock.closed, daily);
  t.mock.timers.setTime(midnight);
  await Promise.all([join(host), join(host)]);
  read.resolve(monthly);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(host.clock.closed, null);
  assert.equal(host.people(), 2);
  assert.equal(status.mock.callCount(), 1);
});

test('early flushes checkpoint at most once a minute plus stop', async t => {
  const { host, flush } = metered(t, () => ({ open: true }));
  const kv = host.ctx.storage.kv;
  const saves = t.mock.method(kv, 'put');
  host.clock.start();
  for (let i = 0; i < 3; i++) {
    t.mock.timers.tick(10_000);
    await host.clock.flush();
  }
  assert.equal(saves.mock.callCount(), 1);
  assert.equal(kv.get('roomTime').totalMs, 10_000);
  host.clock.stop();
  await flush();
  assert.equal(saves.mock.callCount(), 2);
  assert.equal(kv.get('roomTime').totalMs, 30_000);
});

for (const committed of [false, true]) test('one failed final attempt survives restart, committed=' + committed, async t => {
  const attempts = [];
  const { host, flush } = metered(t, row => {
    attempts.push(row);
    if (attempts.length === 1) {
      if (committed) object.report(row);
      throw new Error('offline');
    }
    return object.report(row);
  });
  const { object, db } = ledger(t, null);
  host.clock.start();
  t.mock.timers.tick(45_000);
  host.clock.stop();
  await flush();
  t.mock.timers.tick(day);
  await flush();
  assert.equal(attempts.length, 1);
  assert.deepEqual([...host.ctx.storage.kv.values()], [{ epoch: attempts[0].epoch, totalMs: 45_000 }]);
  const replacement = new Room(host.ctx, host.env);
  replacement.clock.start();
  t.mock.timers.tick(60_000);
  await flush();
  assert.deepEqual(attempts[1], { ...attempts[0], totalMs: 105_000 });
  assert.equal(db.prepare('SELECT sum(ms) AS ms FROM days').get().ms, 105_000);
  assert.equal(object.status().dayHours, (committed ? 60_000 : 105_000) / hour);
});

for (const period of ['day', 'month']) test('a late ' + period + ' closure cannot cross its UTC boundary', async t => {
  const response = Promise.withResolvers();
  const { host, flush } = metered(t, () => response.promise);
  const reset = Date.UTC(2027, 0, 1);
  t.mock.timers.setTime(reset - 61_000);
  const client = await join(host);
  t.mock.timers.tick(60_000);
  t.mock.timers.tick(1001);
  response.resolve({ reason: 'budget-' + period, until: reset });
  await flush();
  assert.equal(client.ws.closed, undefined);
  assert.equal(host.clock.closed, null);
});

test('a late closure from a stopped clock cannot close the next session', async t => {
  const response = Promise.withResolvers();
  const { host, flush } = metered(t, () => response.promise);
  const first = await join(host);
  host.drop(first.ws);
  t.mock.timers.tick(30_000);
  assert.equal(host.world, null);
  const next = await join(host);
  response.resolve({ reason: 'budget-day', until: day });
  await flush();
  assert.equal(next.ws.closed, undefined);
  assert.equal(host.clock.closed, null);
});

test('Crumbwar closes all sockets and cancels timers on the first closed report', async t => {
  const { host, flush } = metered(t, () => ({ open: false, reason: 'budget-month', until: 31 * day }));
  const a = await join(host), b = await join(host);
  const close = t.mock.method(a.ws, 'close');
  t.mock.timers.tick(60_000);
  await flush();
  assert.deepEqual(close.mock.calls[0].arguments, [4030, JSON.stringify({ reason: 'budget-month', until: 31 * day })]);
  assert.equal(b.ws.closed, 4030);
  assert.equal(host.world, null);
  assert.equal(host.timer, null);
  assert.equal(host.emptyTimer, null);
});

for (const mode of ['haul', 'haul-practice']) test(mode + ' sends the horn before budget closure and cannot rematch', async t => {
  const { host, flush } = metered(t, () => ({ open: false, reason: 'budget-day', until: day }));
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

test('a Haul vote before the first minute starts a round without a ledger call', async t => {
  const report = t.mock.fn(() => daily);
  const { host, flush } = metered(t, report);
  host.mode = host.world = null;
  await host.fetch(new Request('https://room/?name=enam-0&mode=haul&v=' + HAUL_VERSION));
  const table = host.haul, [client] = table.clients.values();
  t.mock.timers.tick(500);
  while (!table.state.result) table.tick();
  host.webSocketMessage(client.ws, '[1,"again"]');
  await flush();
  assert.equal(report.mock.callCount(), 0);
  assert.equal(table.round, 2);
  assert.equal(client.ws.closed, undefined);
});

test('a failed first welcome still counts the empty 30-second grace timer', async t => {
  const rows = [];
  const { host, flush } = metered(t, row => { rows.push(row); return { open: true }; });
  host.ctx.acceptWebSocket = ws => { ws.send = () => { throw new Error('closed'); }; };
  await host.fetch(new Request('https://room/?name=enam-0'));
  assert.equal(host.people(), 0);
  t.mock.timers.tick(30_000);
  await flush();
  assert.equal(rows[0].totalMs, 30_000);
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

test('a unanimous Haul rematch starts on the final vote despite a stalled minute report', async t => {
  const report = t.mock.fn(() => new Promise(() => {}));
  const { host } = metered(t, report);
  host.mode = host.world = null;
  for (let i = 0; i < 2; i++) {
    assert.equal((await host.fetch(new Request('https://room/?name=enam-0&mode=haul&v=' + HAUL_VERSION))).status, 101);
  }
  const table = host.haul, [first, second] = table.clients.values();
  t.mock.timers.setTime(Date.now() + 59_999);
  for (const c of [first, second]) host.webSocketMessage(c.ws, 'p');
  t.mock.timers.tick(1);
  assert.equal(report.mock.callCount(), 1);
  while (!table.state.result) table.tick();
  host.webSocketMessage(first.ws, '[1,"again"]');
  assert.equal(table.round, 1);
  host.webSocketMessage(second.ws, '[1,"again"]');
  assert.equal(table.round, 2);
  for (const c of [first, second]) assert.equal(unpackFrame(JSON.parse(c.ws.sent.at(-1))).state.round, 2);
  assert.equal(report.mock.callCount(), 1);
});

test('duplicate Haul votes start only one rematch even when a report later settles', async t => {
  const read = Promise.withResolvers();
  const report = t.mock.fn(() => read.promise);
  const { host, flush } = metered(t, report);
  host.mode = host.world = null;
  await host.fetch(new Request('https://room/?name=enam-0&mode=haul&v=' + HAUL_VERSION));
  const table = host.haul, [client] = table.clients.values();
  t.mock.timers.tick(500);
  host.clock.flush();
  while (!table.state.result) table.tick();
  for (let i = 0; i < 3; i++) host.webSocketMessage(client.ws, '[1,"again"]');
  assert.equal(table.round, 2);
  assert.equal(report.mock.callCount(), 1);
  read.resolve({ open: true });
  await flush();
  assert.equal(table.round, 2);
  assert.equal(unpackFrame(JSON.parse(client.ws.sent.at(-1))).state.round, 2);
});
