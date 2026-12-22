const MINUTE = 60_000, DAY = 86_400_000;
const cache = new WeakMap();
let loggedAt = -Infinity;

function unavailable() {
  const now = Date.now();
  if (now - loggedAt >= MINUTE) {
    loggedAt = now;
    console.error(new Error('Room ledger unavailable. Keeping the last verdict.'));
  }
}

async function readStatus(binding) {
  let timeout;
  try {
    return await Promise.race([
      binding.getByName('global').status(),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Ledger timeout')), 2000); }),
    ]);
  } catch {
    unavailable();
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function closure(state) {
  return state?.reason && Date.now() < state.until ? { reason: state.reason, until: state.until } : null;
}

// Keep only settled data and a flag across requests. The request that starts
// a refresh owns its RPC and deadline. No other request waits on its promise.
export function budgetStatus(env, ctx) {
  const binding = env.ROOM_LEDGER;
  if (!binding) return null;
  let entry = cache.get(binding);
  if (!entry) {
    entry = { state: null, refreshAt: 0, readingAt: 0 };
    cache.set(binding, entry);
  }
  const now = Date.now();
  if (entry.state?.reason && now >= entry.state.until) entry.state = null;
  // A refresh whose request was cancelled may never settle. Let another start after 5 s.
  if ((!entry.readingAt || now - entry.readingAt > 5000) && (!entry.state || now >= entry.refreshAt)) {
    entry.readingAt = now;
    const task = readStatus(binding).then(state => {
      if (entry.readingAt === now) entry.readingAt = 0;
      if (!state || (state.reason && !closure(state))) return;
      entry.state = state;
      entry.refreshAt = now + Math.min(30_000, DAY - now % DAY);
    });
    ctx?.waitUntil(task);
  }
  return entry.state;
}

// For the authenticated metrics and status answers only: a fresh read, awaited.
export const budgetTotals = env => env.ROOM_LEDGER ? readStatus(env.ROOM_LEDGER) : null;

export function admission(env, ctx) {
  return closure(budgetStatus(env, ctx));
}

export class RoomClock {
  constructor(host, onClosed) {
    this.host = host;
    this.onClosed = onClosed;
    this.verdict = null;
    this.generation = 0;
    this.savedAt = -Infinity;
  }

  get closed() {
    if (this.verdict && (!this.host.env.ROOM_LEDGER || Date.now() >= this.verdict.until)) this.verdict = null;
    return this.verdict;
  }

  // Refuse this fresh seat immediately. A raised limit can reopen the next
  // attempt even if the last session's final report is still outstanding.
  admission() {
    const closed = this.closed;
    if (closed && !this.reading) {
      this.reading = true;
      this.host.ctx.waitUntil(readStatus(this.host.env.ROOM_LEDGER).then(state => {
        this.reading = false;
        if (state && this.closed === closed) this.verdict = closure(state);
      }));
    }
    return closed;
  }

  start() {
    if (this.from != null || !this.host.env.ROOM_LEDGER) return;
    this.record ??= this.host.ctx.storage.kv.get('roomTime') ?? { epoch: crypto.randomUUID(), totalMs: 0 };
    this.generation++;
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
    clearTimeout(this.timer);
    const now = Date.now();
    const { epoch, totalMs } = this.record;
    this.record = { epoch, totalMs: totalMs + Math.max(0, now - this.from) };
    this.from = stop ? null : now;
    if (!stop) this.schedule();
    if (stop || now - this.savedAt >= MINUTE) {
      this.host.ctx.storage.kv.put('roomTime', this.record);
      this.savedAt = now;
    }
    if (this.sending) {
      if (stop) this.finalDue = true;
      return this.sending;
    }
    return this.send();
  }

  // A stop during a report queues just the final report. Minute ticks
  // need no queue because every report includes the whole total.
  release() {
    this.sending = null;
    if (this.finalDue) {
      this.finalDue = false;
      this.send();
    }
  }

  send() {
    this.sending = this.report().catch(error => console.error(error)).finally(() => this.release());
    this.host.ctx.waitUntil(this.sending);
    return this.sending;
  }

  async report() {
    const { generation, host, verdict } = this;
    let state;
    try {
      state = await host.env.ROOM_LEDGER.getByName('global').report({
        objectKey: host.ctx.id.toString(), ...this.record,
      });
    } catch {
      unavailable();
      return;
    }
    // A newer status read may have cleared or replaced the closure.
    if (generation !== this.generation || verdict !== this.verdict) return;
    const closed = closure(state);
    if (closed && closed.reason !== this.closed?.reason) {
      this.verdict = closed;
      this.onClosed?.(closed);
    }
  }
}
