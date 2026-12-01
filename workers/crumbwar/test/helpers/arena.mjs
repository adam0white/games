import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const base = 'export class DurableObject { constructor(ctx, env) { this.ctx=ctx; this.env=env; } }';
const hook = registerHooks({ resolve(spec, context, next) {
  return spec === 'cloudflare:workers'
    ? { url: 'data:text/javascript,' + encodeURIComponent(base), shortCircuit: true }
    : next(spec, context);
} });
const { Arena, eloDelta } = await import('../../src/arena-ladder.mjs');
hook.deregister();

export { eloDelta };

export function setup(t, now = 100_000, apis = ['Date']) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  t.mock.timers.enable({ apis, now });
  let alarmAt = null;
  const startup = [];
  const storage = {
    getAlarm: async () => alarmAt,
    setAlarm: async at => { alarmAt = at; },
    sql: { exec(sql, ...params) {
      if (/^\s*CREATE TABLE/.test(sql)) return db.exec(sql);
      const rows = db.prepare(sql).all(...params);
      return { toArray: () => rows.map(row => ({ ...row })) };
    } },
    transactionSync(fn) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = fn();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const metrics = [];
  const make = () => new Arena({ storage, blockConcurrencyWhile: run => startup.push(run()) }, { METRICS: { writeDataPoint: sample => metrics.push(sample) } });
  const arena = make();
  const ids = Array.from({ length: 5 }, () => crypto.randomUUID());
  const lobby = (p, action, body) => arena.lobby(ids[p], action, body);
  const pair = (a, b) => {
    assert.equal(lobby(a, 'join').queued, true);
    const match = lobby(b, 'join').match;
    assert.equal(match.kind, 'ranked');
    return arena.roster(match.id, ids[a]);
  };
  return { arena, ids, db, make, ready: () => Promise.all(startup), getAlarm: storage.getAlarm, lobby, pair, metrics, sql: storage.sql, advance: ms => t.mock.timers.tick(ms) };
}
