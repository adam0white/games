import { DurableObject } from 'cloudflare:workers';
import { DAY_ROOM_HOURS, MONTH_ROOM_HOURS } from './budget-limits.mjs';

const DAY = 86_400_000;
const date = ms => new Date(ms).toISOString().slice(0, 10);

// The single ledger receives only wall-clock intervals and random report IDs.
// SQLite keeps integer milliseconds so short rooms and partial seconds add up.
export class RoomLedger extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, ms INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS receipts (id TEXT PRIMARY KEY, at INTEGER NOT NULL)');
  }

  report(intervals) {
    const now = Date.now();
    this.ctx.storage.transactionSync(() => {
      if (this.pruned !== date(now)) this.sql.exec('DELETE FROM receipts WHERE at < ?', now - 32 * DAY);
      for (const { id, from, to } of intervals) {
        // A lost RPC response may cause a retry after this write committed.
        if (!this.sql.exec('INSERT OR IGNORE INTO receipts VALUES (?, ?) RETURNING id', id, now).toArray().length) continue;
        for (let start = from; start < to;) {
          const end = Math.min(to, start - start % DAY + DAY);
          this.sql.exec('INSERT INTO days VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET ms = ms + excluded.ms',
            date(start), end - start);
          start = end;
        }
      }
    });
    this.pruned = date(now);
    return this.status();
  }

  status() {
    const day = date(Date.now()), month = day.slice(0, 7);
    const [row] = this.sql.exec(`SELECT sum(CASE WHEN day=? THEN ms ELSE 0 END) AS today, sum(ms) AS total
      FROM days WHERE day BETWEEN ? AND ?`, day, month + '-01', day).toArray();
    const dayHours = (row.today || 0) / 3_600_000, monthHours = (row.total || 0) / 3_600_000;
    const reason = monthHours >= MONTH_ROOM_HOURS ? 'budget-month' : dayHours >= DAY_ROOM_HOURS ? 'budget-day' : null;
    const state = { day, dayHours, dayLimit: DAY_ROOM_HOURS, month, monthHours, monthLimit: MONTH_ROOM_HOURS, open: !reason, reason };
    if (reason) {
      const period = reason === 'budget-month' ? month : day;
      if (this.ctx.storage.kv.get('alerted') !== period) {
        this.ctx.storage.kv.put('alerted', period);
        this.ctx.waitUntil(this.alert(state, period));
      }
    }
    return state;
  }

  async alert(state, period) {
    const detail = { mode: 'all', ...state };
    console.error(JSON.stringify({ event: 'budget_closed', ...detail }));
    try {
      this.env.METRICS?.writeDataPoint({ indexes: ['budget_closed'], blobs: [state.reason],
        doubles: [state.dayHours, state.monthHours] });
    } catch (error) { console.error(error); }
    try {
      await this.env.DIRECTORY.getByName('alerts').alert('budget_closed', 'global', false, JSON.stringify(detail));
    } catch (error) {
      console.error(error);
      // Retry on the next read unless a later closure has already been recorded.
      if (this.ctx.storage.kv.get('alerted') === period) this.ctx.storage.kv.delete('alerted');
    }
  }
}
