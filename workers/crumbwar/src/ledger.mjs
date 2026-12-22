import { DurableObject } from 'cloudflare:workers';
import { DAY_ROOM_HOURS, MONTH_ROOM_HOURS } from './budget-limits.mjs';

const DAY = 86_400_000;
const date = ms => new Date(ms).toISOString().slice(0, 10);

// Keep the highest cumulative total for each object in its current storage epoch.
// SQLite keeps integer milliseconds so short rooms and partial seconds add up.
export class RoomLedger extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, ms INTEGER NOT NULL)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS rooms (
      key TEXT PRIMARY KEY, epoch TEXT NOT NULL, total_ms INTEGER NOT NULL, seen_day TEXT NOT NULL)`);
  }

  report({ objectKey, epoch, totalMs }) {
    const now = Date.now(), day = date(now);
    this.ctx.storage.transactionSync(() => {
      const [row] = this.sql.exec('SELECT epoch, total_ms FROM rooms WHERE key=?', objectKey).toArray();
      const previous = row?.epoch === epoch ? row.total_ms : 0;
      const delta = totalMs - previous;
      if (delta > 0) {
        this.sql.exec('INSERT INTO days VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET ms = ms + excluded.ms',
          day, delta);
      }
      this.sql.exec('INSERT OR REPLACE INTO rooms VALUES (?, ?, ?, ?)', objectKey, epoch, Math.max(previous, totalMs), day);
      const kv = this.ctx.storage.kv;
      if (kv.get('prunedDay') !== day) {
        this.sql.exec('DELETE FROM rooms WHERE seen_day < ?', date(now - 40 * DAY));
        kv.put('prunedDay', day);
      }
    });
    return this.status();
  }

  status() {
    const now = Date.now(), day = date(now), month = day.slice(0, 7);
    const [row] = this.sql.exec(`SELECT sum(CASE WHEN day=? THEN ms ELSE 0 END) AS today, sum(ms) AS total
      FROM days WHERE day BETWEEN ? AND ?`, day, month + '-01', day).toArray();
    const dayHours = (row.today || 0) / 3_600_000, monthHours = (row.total || 0) / 3_600_000;
    const reason = monthHours >= MONTH_ROOM_HOURS ? 'budget-month' : dayHours >= DAY_ROOM_HOURS ? 'budget-day' : null;
    const utc = new Date(now);
    const until = reason === 'budget-month' ? Date.UTC(utc.getUTCFullYear(), utc.getUTCMonth() + 1, 1)
      : reason ? now - now % DAY + DAY : null;
    const state = { day, dayHours, dayLimit: DAY_ROOM_HOURS, month, monthHours, monthLimit: MONTH_ROOM_HOURS, open: !reason, reason, until };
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
