import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { handleLangRequest, validateLangRequest, langCode, langAdd, langRead, LANGREQ } from '../src/langreq.mjs';

function fakeSql() {
  const db = new DatabaseSync(':memory:');
  return { db, exec: (q, ...binds) => { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...binds) : (st.run(...binds), []); return { toArray: () => rows }; } };
}
function fakeEnv({ perIp = 1000 } = {}) {
  const objects = new Map(), counts = {}, keys = [];
  return {
    objects, keys,
    PER_IP: { limit: async ({ key }) => { keys.push(key); counts[key] = (counts[key] || 0) + 1; return { success: counts[key] <= perIp }; } },
    DAILY: { idFromName: n => n, get: id => { if (!objects.has(id)) { const sql = fakeSql(); objects.set(id, { sql, langAdd: async (q, day, who) => langAdd(sql, q, day, who), langRead: async () => langRead(sql) }); } return objects.get(id); } },
  };
}
const DAY = Date.UTC(2026, 11, 1, 12);
function req(body, { method = 'POST', origin = 'https://play.adamwhite.work', ip = '203.0.113.5', type = 'application/json', raw } = {}) {
  return new Request('https://play.adamwhite.work/lab-api/lang-request', { method, body: method === 'POST' ? raw ?? JSON.stringify(body) : undefined, headers: { ...(origin ? { Origin: origin } : {}), ...(method === 'POST' ? { 'Content-Type': type } : {}), 'CF-Connecting-IP': ip } });
}
const call = async (env, r, now = DAY) => { const res = await handleLangRequest(r, env, undefined, { now: () => now }); return { status: res.status, body: await res.json() }; };
const read = env => call(env, req(null, { method: 'GET', origin: null }));
const ok = (lang, extra = {}) => ({ lang, page: 'ant-promotion', cur: 'en', ...extra });

test('a typed name maps to a language code in English, Turkish or the language itself, else other', () => {
  for (const [name, code] of [['Spanish', 'es'], ['español', 'es'], ['İspanyolca', 'es'], ['ispanyolca', 'es'], ['  GERMAN ', 'de'], ['Almanca', 'de'], ['Deutsch', 'de'], ['fr', 'other'], ['no', 'other'], ['Kürtçe', 'ku'], ['日本語', 'ja'], ['Farsça', 'fa'], ['Tamil', 'ta'], ['தமிழ்', 'ta'], ['Malayalam', 'ml'], ['മലയാളം', 'ml'], ['Klingon', 'other'], ['<script>', 'other']]) assert.equal(langCode(name), code, name);
});

test('only lang, page and cur are accepted, each checked', () => {
  assert.deepEqual(validateLangRequest(ok('French')), { code: 'fr', page: 'ant-promotion', cur: 'en' });
  assert.deepEqual(validateLangRequest(ok('French', { page: '' })), { code: 'fr', page: '/', cur: 'en' });
  assert.deepEqual(validateLangRequest(ok('French', { page: 'small' })), { code: 'fr', page: 'small', cur: 'en' });
  assert.deepEqual(validateLangRequest(ok('French', { page: 'buy-cheap-pills' })), { code: 'fr', page: 'other', cur: 'en' }, 'a page the site does not have is counted as other');
  for (const bad of [null, [], {}, ok(''), ok('   '), ok('x'.repeat(LANGREQ.name + 1)), ok(5), ok('French', { cur: 'de' }), ok('French', { page: '../x' }), ok('French', { page: 'A' }), { ...ok('French'), note: 'hi' }]) assert.equal(validateLangRequest(bad), null, JSON.stringify(bad));
});

test('a request is counted by code; the typed text is stored nowhere', async () => {
  const env = fakeEnv();
  assert.deepEqual(await call(env, req(ok('Español'))), { status: 200, body: { ok: true, known: true } });
  assert.equal((await call(env, req(ok('spanish', { cur: 'tr', page: '' })), DAY)).status, 200);
  assert.deepEqual(await call(env, req(ok('My secret name 123'), { ip: '198.51.100.7' })), { status: 200, body: { ok: true, known: false } }, 'the form can ask for another spelling');
  const { status, body } = await read(env);
  assert.equal(status, 200);
  assert.deepEqual(body.langs, { es: 2, other: 1 });
  assert.equal(body.total, 3);
  assert.deepEqual(body.rows, [{ code: 'es', page: '/', cur: 'tr', n: 1 }, { code: 'es', page: 'ant-promotion', cur: 'en', n: 1 }, { code: 'other', page: 'ant-promotion', cur: 'en', n: 1 }]);
  const dump = JSON.stringify([...env.objects.values()].map(o => o.sql.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(t => o.sql.db.prepare(`SELECT * FROM ${t.name}`).all())));
  assert.doesNotMatch(dump, /Español|spanish|secret|203\.0\.113|198\.51/i, 'no typed text and no address in storage');
  assert.deepEqual(env.keys, ['lang:203.0.113.5', 'lang:203.0.113.5', 'lang:198.51.100.7', 'langread:203.0.113.5'], 'the limiter has keys of its own');
});

test('one address adds at most perAddress a day, the site at most daily; past that the answer is still ok', async () => {
  const env = fakeEnv();
  for (let i = 0; i < LANGREQ.perAddress + 3; i++) assert.equal((await call(env, req(ok('French')))).status, 200);
  assert.equal((await read(env)).body.total, LANGREQ.perAddress);
  assert.equal((await call(env, req(ok('French')), DAY + 86400_000)).status, 200, 'next day');
  assert.equal((await read(env)).body.total, LANGREQ.perAddress + 1, 'the next day counts again');
  const sql = fakeSql();
  for (let i = 0; i < LANGREQ.daily + 5; i++) langAdd(sql, { code: 'de', page: '/', cur: 'en' }, '2026-12-01', `who${i}`);
  assert.equal(langRead(sql).total, LANGREQ.daily, 'the daily cap holds across addresses');
});

test('refused: a foreign or missing Origin on POST, a wrong type, a long body, bad JSON, the limiter', async () => {
  const env = fakeEnv({ perIp: 1 });
  assert.equal((await call(env, req(ok('French'), { origin: 'https://evil.example' }))).status, 403);
  assert.equal((await call(env, req(ok('French'), { origin: null }))).status, 403);
  assert.equal((await call(env, req(ok('French'), { type: 'text/plain' }))).status, 400);
  assert.equal((await call(env, req(null, { raw: JSON.stringify(ok('x'.repeat(400))) }))).status, 413);
  assert.equal((await call(env, req(null, { raw: '{' }))).status, 400);
  assert.equal((await call(env, req(ok('French')))).status, 200);
  assert.equal((await call(env, req(ok('French')))).status, 429, 'the per-address limiter');
  assert.equal((await call(env, req(null, { method: 'DELETE' }))).status, 405);
  assert.equal((await read(env)).body.total, 1);
});

// Review 2026-12-07 F12: a request stamped before midnight UTC that arrives after the new day's first one.
test('a late request from the day before neither counts nor erases the new day\'s limits', () => {
  const sql = fakeSql(), q = { code: 'de', page: '/', cur: 'en' };
  for (let i = 0; i < LANGREQ.perAddress; i++) assert.equal(langAdd(sql, q, '2026-12-02', 'who1').counted, true);
  assert.equal(langAdd(sql, q, '2026-12-02', 'who1').counted, false, 'B is full for this address');
  assert.equal(langAdd(sql, q, '2026-12-01', 'who1').counted, false, 'a delayed day A request is not counted');
  assert.equal(langAdd(sql, q, '2026-12-02', 'who1').counted, false, 'and B is still full afterwards');
  assert.equal(langRead(sql).total, LANGREQ.perAddress);
});
