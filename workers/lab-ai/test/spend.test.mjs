import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { handle, readSpend, takeOne } from '../src/core.mjs';

// The daily spend read and the shared counter. /lab-api/quest was retired on 2026-12-02 (its only page is archived):
// it now gets the same 404 as any unknown path and touches no limiter, counter or model. index.mjs sends every path that
// is not a board, club, river, language request, room or table to handle(), so handle() is the Worker's answer here.
const PERSONA = { name: 'Old Scar', title: 'Keeper of the Grass', temperament: 'stalker', persistence: 2, territory: 2, lines: { rise: 'Hello, little Ant.', notice: 'Hello again.', escape: 'Come back!', kill: 'Crunch!', beaten: 'Good work!' } };
const GOOD = { event: 'rise', form: 'Wasp', playerForm: 'Ant', kills: 1 };
const QUEST = { giver: 'beetle', kind: 'fetch', target: 'seed', count: 3, mood: 'grumpy', variant: 0 };
const NOW = Date.UTC(2026, 10, 23, 12), DAY = '2026-11-23';
// Real SQLite under the same cursor interface as Durable Object storage.
function fakeSql() {
  const db = new DatabaseSync(':memory:');
  return { db, exec: (q, ...binds) => { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...binds) : (st.run(...binds), []); return { toArray: () => rows }; } };
}
function fakeEnv({ perIp = 100, global = 100, cap = 100 } = {}) {
  const sql = fakeSql(), calls = [], keys = [], counts = {}, daily = [];
  const limiter = (name, max) => ({ limit: async ({ key }) => { keys.push([name, key]); const k = name + key; counts[k] = (counts[k] || 0) + 1; return { success: counts[k] <= max }; } });
  return {
    sql, calls, keys, daily, MODEL: '@cf/test/model', DAILY_CAP: String(cap), PER_IP: limiter('ip', perIp), GLOBAL: limiter('global', global),
    DAILY: { idFromName: n => { assert.equal(n, 'global'); return n; }, get: () => ({ take: async (...args) => { daily.push(args); return takeOne(sql, ...args); }, spend: async day => readSpend(sql, day) }) },
    AI: { run: async (model, input, options) => { calls.push({ model, input, options }); return { response: PERSONA }; } },
  };
}
const ctx = () => { const waits = []; return { waits, waitUntil: p => waits.push(p) }; };
const deps = extra => ({ now: () => NOW, ...extra });
function req(body, { path = '/lab-api/persona', method = 'POST', origin = 'https://play.adamwhite.work', ip = '203.0.113.5' } = {}) {
  return new Request(`https://play.adamwhite.work${path}`, { method, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}), headers: { ...(origin ? { Origin: origin } : {}), 'Content-Type': 'application/json', 'CF-Connecting-IP': ip } });
}
const spend = (env, options = {}, extra = {}) => handle(req(null, { path: '/lab-api/spend', method: 'GET', origin: null, ...options }), env, ctx(), deps(extra));

test('/lab-api/quest is gone: every method gets the unknown-path 404 and spends nothing', async () => {
  const env = fakeEnv();
  const unknown = await handle(req(QUEST, { path: '/lab-api/nothing-here' }), env, ctx(), deps());
  const want = { status: unknown.status, body: await unknown.text(), type: unknown.headers.get('Content-Type') };
  assert.equal(want.status, 404);
  for (const method of ['POST', 'GET', 'OPTIONS', 'PUT']) {
    for (const origin of ['https://play.adamwhite.work', null]) {
      const res = await handle(req(QUEST, { path: '/lab-api/quest', method, origin }), env, ctx(), deps());
      assert.deepEqual({ status: res.status, body: await res.text(), type: res.headers.get('Content-Type') }, want, `${method} ${origin}`);
    }
  }
  assert.equal(env.calls.length, 0, 'no model call'); assert.equal(env.keys.length, 0, 'no limiter call'); assert.equal(env.daily.length, 0, 'no counter call');
  assert.deepEqual(readSpend(env.sql, DAY), { persona: 0, quest: 0 });
  // persona, the remaining model route, still answers.
  assert.equal((await handle(req(GOOD), env, ctx(), deps())).status, 200);
  assert.deepEqual(readSpend(env.sql, DAY), { persona: 1, quest: 0 });
});

test('a missing inference binding does not consume daily allowance', async () => {
  const env = fakeEnv();
  delete env.AI;
  const res = await handle(req(GOOD), env, ctx(), deps());
  assert.equal(res.status, 502); assert.deepEqual(await res.json(), { error: 'model' });
  assert.deepEqual(readSpend(env.sql, DAY), { persona: 0, quest: 0 });
});

test('spend returns only current-day aggregate counts, permits same-site reads, and fails closed', async () => {
  const env = fakeEnv();
  const res = await spend(env); assert.equal(res.status, 200); assert.equal(res.headers.get('Cache-Control'), 'no-store'); assert.deepEqual(await res.json(), { day: DAY, calls: { persona: 0, quest: 0 }, cap: 100 });
  assert.equal((await spend(env, { origin: 'http://localhost:8787' })).headers.get('Access-Control-Allow-Origin'), 'http://localhost:8787');
  assert.equal((await spend(env, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await spend(env, { method: 'POST', origin: 'https://play.adamwhite.work' })).status, 405);
  const pre = await spend(env, { method: 'OPTIONS', origin: 'http://localhost:8787' }); assert.equal(pre.status, 204); assert.equal(pre.headers.get('Access-Control-Allow-Methods'), 'GET');
  assert.equal(env.calls.length, 0); assert.equal(env.keys.length, 0, 'reading counts does not consume model rate limits');
  assert.equal((await handle(req(GOOD), env, ctx(), deps())).status, 200);
  assert.deepEqual(await (await spend(env)).json(), { day: DAY, calls: { persona: 1, quest: 0 }, cap: 100 });
  env.DAILY.get = () => { throw new Error('down'); };
  assert.equal((await spend(env)).status, 503); assert.equal((await handle(req(GOOD, { ip: '198.51.100.9' }), env, ctx(), deps())).status, 503); assert.equal(env.calls.length, 1);
});

test('spend on real SQLite preserves legacy days and the cap while backfilling persona calls once', () => {
  const sql = fakeSql();
  sql.exec('CREATE TABLE days (day TEXT PRIMARY KEY, n INTEGER NOT NULL)'); sql.exec('INSERT INTO days (day, n) VALUES (?, ?)', DAY, 4);
  assert.deepEqual(readSpend(sql, DAY), { persona: 4, quest: 0 });
  assert.deepEqual(takeOne(sql, DAY, 6, 'quest'), { ok: true, n: 5 });
  assert.deepEqual(takeOne(sql, DAY, 6), { ok: true, n: 6 });
  assert.deepEqual(takeOne(sql, DAY, 6, 'quest'), { ok: false, n: 6 });
  for (let i = 0; i < 3; i++) assert.deepEqual(readSpend(sql, DAY), { persona: 5, quest: 1 });
  assert.deepEqual(readSpend(sql, '2026-11-24'), { persona: 0, quest: 0 });
  assert.throws(() => takeOne(sql, DAY, 100, 'unknown'), /endpoint/);
  assert.deepEqual(sql.exec('SELECT day, n FROM days').toArray().map(r => ({ ...r })), [{ day: DAY, n: 6 }]);
});
