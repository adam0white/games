import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { BOARD } from '../src/board.mjs';
import { addressTag, keyedTag } from '../src/core.mjs';
import { handleLangRequest } from '../src/langreq.mjs';

// Stored address values are keyed (owner decision 2026-12-02, lab-0wh0). The Worker's addressTag is a plain SHA-256 of
// (scope, day, address), so an IPv4 one can be found by trying addresses. The objects store HMAC-SHA-256 of it under a
// random key made for each UTC day, and the midnight alarm deletes that key. The real Board and DailyCounter classes run
// on real SQLite with a stand-in alarm, as in retention.test.mjs.
let source = await readFile(new URL('../src/index.mjs', import.meta.url), 'utf8');
source = source.replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }')
  .replace(/from '(\.\/[^']+)'/g, (_, p) => `from '${new URL('../src/' + p, import.meta.url).href}'`);
const { Board, DailyCounter } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

function storage() {
  const db = new DatabaseSync(':memory:');
  const sql = { exec(q, ...binds) { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...binds) : (st.run(...binds), []); return { toArray: () => rows }; } };
  const s = { sql, db, alarm: null, getAlarm: async () => s.alarm, setAlarm: async at => { s.alarm = at; }, deleteAlarm: async () => { s.alarm = null; }, deleteAll: async () => {} };
  return s;
}
const count = (s, table) => s.db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c;
const dump = s => JSON.stringify(s.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(t => [t.name, s.db.prepare(`SELECT * FROM ${t.name}`).all()]));
// The platform clears an alarm as it runs it; the stand-in does the same here.
async function fire(object, at) { object.ctx.storage.alarm = null; const real = Date.now; Date.now = () => at; try { await object.alarm(); } finally { Date.now = real; } }

const DAY = '2026-12-02', NEXT = '2026-12-03', T = Date.parse(`${DAY}T20:00:00Z`), MIDNIGHT = Date.parse(`${NEXT}T00:00:00Z`);
const IP = '203.0.113.77', OTHER = '198.51.100.4';
const from = ip => new Request('https://play.adamwhite.work/', { headers: { 'CF-Connecting-IP': ip } });
const ID = n => `player-${String(n).padStart(4, '0')}-0123456789abcdef`, R = n => `run-${String(n).padStart(6, '0')}-0123456789abcdef`;
// '*' is the language requests' all-addresses row.
const stored = (s, table, col = 'who') => s.db.prepare(`SELECT DISTINCT ${col} AS v FROM ${table}`).all().map(r => r.v).filter(v => v && v !== '*');
// Neither the address nor its unkeyed tag is anywhere in the object's storage; what is there is 32 hex characters.
function clean(s, plain, table, col) {
  const all = dump(s);
  assert.ok(!all.includes(IP) && !all.includes(OTHER), 'no address');
  for (const p of plain) assert.ok(!all.includes(p), 'no unkeyed tag');
  for (const v of stored(s, table, col)) assert.match(v, /^[0-9a-f]{32}$/);
}

test('keyedTag: same day and object give the same value, another day or another object a different one', async () => {
  const a = storage(), b = storage(), tag = await addressTag('board:lantern-daily', DAY, from(IP));
  const one = await keyedTag(a.sql, DAY, tag);
  assert.match(one, /^[0-9a-f]{32}$/); assert.notEqual(one, tag);
  assert.equal(await keyedTag(a.sql, DAY, tag), one, 'stable within the day');
  assert.notEqual(await keyedTag(a.sql, DAY, await addressTag('board:lantern-daily', DAY, from(OTHER))), one, 'addresses stay apart');
  assert.notEqual(await keyedTag(a.sql, NEXT, tag), one, 'the same input under the next day\'s key differs');
  assert.notEqual(await keyedTag(b.sql, DAY, tag), one, 'each object has its own key');
  assert.deepEqual(a.db.prepare('SELECT day FROM day_key ORDER BY day').all().map(r => r.day), [DAY, NEXT], 'one key a day');
  assert.match(a.db.prepare('SELECT k FROM day_key WHERE day = ?').get(DAY).k, /^[0-9a-f]{64}$/, '32 random bytes');
  assert.equal(await keyedTag(a.sql, DAY, ''), ''); assert.equal(await keyedTag(a.sql, DAY, null), null);
  const empty = storage(); await keyedTag(empty.sql, DAY, null);
  assert.equal(empty.db.prepare('SELECT COUNT(*) AS c FROM sqlite_master').get().c, 0, 'no address, no table');
});

test('a board stores only the keyed value, limits per address as before, and the midnight alarm deletes the key', async () => {
  const s = storage(), board = new Board({ storage: s }, {}), game = 'lantern-daily';
  const mine = await addressTag(`board:${game}`, DAY, from(IP)), theirs = await addressTag(`board:${game}`, DAY, from(OTHER));
  const put = async (n, who, at = T + n) => { board.start(R(n), at - 600_000); return board.put({ id: ID(n), n: 'Ada', s: 100 + n, r: R(n) }, at, true, DAY, 18, game, who); };
  for (let i = 1; i <= BOARD.perAddressNew; i++) assert.equal((await put(i, mine)).ok, true);
  assert.deepEqual(await put(99, mine), { ok: false, why: 'address', place: 0, rows: [] }, 'the same address on the same day is still capped');
  assert.equal((await put(98, theirs)).ok, true, 'another address is not');
  assert.equal(count(s, 'newby'), 2, 'one row per address');
  clean(s, [mine, theirs], 'newby');
  assert.equal(count(s, 'day_key'), 1);
  await fire(board, T + 5000);
  assert.equal(count(s, 'day_key'), 1, 'an alarm on the same day keeps the key');
  assert.equal(s.alarm, MIDNIGHT, 'set again for midnight');
  await fire(board, MIDNIGHT + 1);
  assert.equal(count(s, 'day_key'), 0, 'yesterday\'s key is gone'); assert.equal(count(s, 'newby'), 0);
});

test('the club counter keys check and take alike, and its midnight alarm deletes the key', async () => {
  const s = storage(), counter = new Board({ storage: s }, {}), who = await addressTag('club', DAY, from(IP));
  assert.equal((await counter.clubCheck(DAY, who)).ok, true);
  assert.equal((await counter.clubTake(DAY, who)).ok, true);
  assert.equal((await counter.clubCheck(DAY, who)).ok, true);
  assert.equal((await counter.clubTake(DAY, who)).ok, true);
  assert.equal(stored(s, 'club_made_by').length, 1, 'check and take see one address');
  clean(s, [who], 'club_made_by');
  await fire(counter, MIDNIGHT + 1);
  assert.equal(count(s, 'day_key'), 0); assert.equal(count(s, 'club_made_by'), 0);
});

test('language requests through the Worker: the object keys the value; the alarm deletes the key', async () => {
  const objects = new Map();
  const env = { PER_IP: { limit: async () => ({ success: true }) }, DAILY: { idFromName: n => n, get: id => { if (!objects.has(id)) objects.set(id, new DailyCounter({ storage: storage() }, {})); return objects.get(id); } } };
  const post = ip => handleLangRequest(new Request('https://play.adamwhite.work/lab-api/lang-request', { method: 'POST', body: JSON.stringify({ lang: 'German', page: 'ant-promotion', cur: 'en' }), headers: { Origin: 'https://play.adamwhite.work', 'Content-Type': 'application/json', 'CF-Connecting-IP': ip } }), env, undefined, { now: () => T });
  for (let i = 0; i < 3; i++) assert.equal((await post(IP)).status, 200);
  const s = env.DAILY.get('lang-requests').ctx.storage;
  assert.equal(s.db.prepare("SELECT n FROM lang_day WHERE who != '*'").get().n, 3, 'the same address counts as one');
  clean(s, [await addressTag('lang', DAY, from(IP))], 'lang_day');
  assert.equal(s.alarm, MIDNIGHT);
  await fire(env.DAILY.get('lang-requests'), MIDNIGHT + 1);
  assert.equal(count(s, 'day_key'), 0); assert.equal(count(s, 'lang_day'), 0);
});

test('river tickets keep the keyed value; the river alarm comes at midnight for the key and deletes it', async () => {
  const s = storage(), river = new DailyCounter({ storage: s }, {}), who = await addressTag('river', DAY, from(IP));
  const late = MIDNIGHT - 600_000;
  await river.riverStart(R(1), late, who); await river.riverStart(R(2), late + 1, who);
  assert.equal(stored(s, 'river_runs', 'ip').length, 1, 'one address, one value');
  clean(s, [who], 'river_runs', 'ip');
  assert.equal(s.alarm, MIDNIGHT, 'midnight comes before the tickets\' 2 h');
  await fire(river, MIDNIGHT + 1);
  assert.equal(count(s, 'day_key'), 0, 'the key is gone');
  assert.equal(count(s, 'river_runs'), 2, 'the tickets keep their own 2 h');
  assert.ok(s.alarm > MIDNIGHT + 1, 'and the alarm comes back for them');
  await fire(river, late + 3 * 3600_000);
  assert.equal(count(s, 'river_runs'), 0);
});
