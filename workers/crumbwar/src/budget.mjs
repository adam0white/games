const MINUTE = 60_000, DAY = 86_400_000;
const cache = new WeakMap();
let loggedAt = -Infinity;

async function callLedger(env, intervals) {
  let timeout;
  try {
    const ledger = env.ROOM_LEDGER.getByName('global');
    return await Promise.race([
      intervals ? ledger.report(intervals) : ledger.status(),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Ledger timeout')), 2000); }),
    ]);
  } catch {
    const now = Date.now();
    if (now - loggedAt >= MINUTE) {
      loggedAt = now;
      console.error(new Error('Room ledger unavailable. Admissions remain open.'));
    }
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export const budgetStatus = env => callLedger(env);

// Cache only the admission verdict, never the authenticated totals. Concurrent
// joins share the same read. Even a closed verdict expires at midnight UTC.
export function admission(env) {
  const binding = env.ROOM_LEDGER, now = Date.now();
  const entry = cache.get(binding);
  if (entry && now >= entry.at && now < entry.until) return entry.reason;
  const reason = budgetStatus(env).then(state => state?.reason ?? null);
  if (binding) cache.set(binding, { at: now, until: now + Math.min(30_000, DAY - now % DAY), reason });
  return reason;
}

// One clock per object, independent of tick rate, seat count and reconnects.
// A failed RPC leaves the exact intervals in SQLite for the next report. A
// stopped room retries by alarm so it can sleep between attempts.
export class RoomClock {
  constructor(host, onClosed, retry) {
    this.host = host;
    this.onClosed = onClosed;
    this.retry = retry;
    this.sending = Promise.resolve();
  }

  start() {
    if (this.from != null || !this.host.env.ROOM_LEDGER) return;
    this.from = Date.now();
    this.schedule();
  }

  schedule() {
    this.timer = setTimeout(() => this.flush(), MINUTE);
  }

  stop() {
    if (this.from != null) this.flush(true);
  }

  flush(stop = false) {
    const from = this.from, to = Date.now();
    clearTimeout(this.timer);
    this.from = stop ? null : to;
    if (!stop) this.schedule();
    const interval = to > from ? { id: crypto.randomUUID(), from, to } : null;
    if (stop && !interval && !this.host.ctx.storage.kv.get('unreported')) return;
    const task = this.enqueue(interval);
    this.host.ctx.waitUntil(task);
    return task;
  }

  retryPending() {
    if (this.host.ctx.storage.kv.get('unreported')) return this.enqueue();
  }

  enqueue(interval) {
    // A stop may arrive while the minute report is still in flight.
    this.sending = this.sending.then(() => this.send(interval)).catch(error => console.error(error));
    return this.sending;
  }

  async send(interval) {
    const { ctx, env } = this.host;
    const kv = ctx.storage.kv;
    const saved = kv.get('unreported');
    // Cover a whole UTC month, including retries just after rollover.
    // The ledger keeps receipts one day longer.
    const cutoff = Date.now() - 31 * DAY;
    const pending = (saved ?? []).filter(item => item.to > cutoff);
    if (interval) pending.push(interval);
    if (!pending.length && this.from == null) {
      if (saved) kv.delete('unreported');
      return;
    }
    const state = await callLedger(env, pending.length ? pending : null);
    if (!state) {
      if (pending.length) {
        kv.put('unreported', pending);
        if (this.from == null) await this.retry();
      }
      return;
    }
    if (saved) kv.delete('unreported');
    if (this.from != null && state.reason) this.onClosed(state.reason);
  }
}
