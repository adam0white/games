import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { boardStart, daySweep } from '../src/board.mjs';
import { riverStart, riverSweep } from '../src/river.mjs';

// Review 2026-12-07 F23: the ticket tables are swept, evicted and counted by time and address on every ticket. Each of
// those reads must use an index, not a scan of every retained ticket (Durable Object SQLite bills each row read).
function fakeSql() {
  const db = new DatabaseSync(':memory:');
  return { db, exec: (q, ...binds) => { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...binds) : (st.run(...binds), []); return { toArray: () => rows }; } };
}
const plan = (sql, q) => sql.db.prepare(`EXPLAIN QUERY PLAN ${q}`).all(...Array((q.match(/\?/g) || []).length).fill(0)).map(r => r.detail).join(' | ');
const T = Date.parse('2026-12-07T12:00:00Z'), R = n => `run-${String(n).padStart(6, '0')}-0123456789abcdef`;

test('board ticket tables: expiry, eviction and the next sweep use an index', () => {
  const sql = fakeSql();
  for (let i = 0; i < 50; i++) boardStart(sql, R(i), T + i);
  for (const t of ['runs', 'done', 'gone']) {
    assert.doesNotMatch(plan(sql, `DELETE FROM ${t} WHERE t < ?`), /^SCAN/, `${t} expiry`);
    assert.match(plan(sql, `SELECT MIN(t) AS t FROM ${t}`), /USING COVERING INDEX/, `${t} first`);
  }
  assert.match(plan(sql, 'SELECT r FROM runs ORDER BY t ASC LIMIT ?'), /INDEX runs_t/, 'oldest ticket');
  assert.notEqual(daySweep(sql, T), null);
});

test('river ticket tables: expiry, the per-address count and eviction use an index', () => {
  const sql = fakeSql();
  for (let i = 0; i < 50; i++) riverStart(sql, R(i), T + i, `ip${i % 3}`);
  for (const t of ['river_runs', 'river_done']) assert.match(plan(sql, `SELECT MIN(t) AS t FROM ${t}`), /USING COVERING INDEX/, `${t} first`);
  assert.match(plan(sql, 'SELECT COUNT(*) AS c FROM river_runs WHERE ip = ?'), /INDEX river_runs_ip/);
  assert.match(plan(sql, 'SELECT r FROM river_runs WHERE ip = ? ORDER BY t ASC LIMIT ?'), /INDEX river_runs_ip/);
  assert.match(plan(sql, 'SELECT r FROM river_runs ORDER BY t ASC LIMIT ?'), /INDEX river_runs_t/);
  const oldest = sql.db.prepare('SELECT t FROM river_runs ORDER BY t LIMIT 1').get().t;
  assert.equal(riverSweep(sql, T + 100), oldest + 2 * 3600_000 + 1, 'the next sweep is the oldest ticket\'s expiry, as before');
});
