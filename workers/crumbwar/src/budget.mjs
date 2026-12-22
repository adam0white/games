const MINUTE = 60_000, DAY = 86_400_000;
const cache = new WeakMap();
let loggedAt = -Infinity;

function unavailable() {
  const now = Date.now();
  if (now - loggedAt >= MINUTE) {
    loggedAt = now;
    console.error(new Error('Room ledger unavailable. Admissions remain open.'));
  }
}

async function withDeadline(read) {
  let timeout;
  try {
    return await Promise.race([
      read(),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Ledger timeout')), 2000); }),
    ]);
  } catch {
    unavailable();
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function budgetStatus(env) {
  return withDeadline(() => env.ROOM_LEDGER.getByName('global').status());
}

function closure(state) {
  return state?.reason && Date.now() < state.until ? { reason: state.reason, until: state.until } : null;
}

// undefined needs a read. null is a settled open verdict.
export function cachedAdmission(env) {
  const entry = cache.get(env.ROOM_LEDGER), now = Date.now();
  if (entry && now >= entry.at && now < entry.until) return entry.closed;
}

// A request owns its deadline. Only a successful read can populate the cache.
export async function admission(env) {
  const cached = cachedAdmission(env);
  if (cached !== undefined) return cached;
  const binding = env.ROOM_LEDGER, at = Date.now();
  const state = await budgetStatus(env);
  const closed = closure(state);
  if (!state || (state.reason && !closed)) return null;
  const latest = cache.get(binding);
  if (!latest || latest.at <= at) {
    cache.set(binding, { at, until: at + Math.min(30_000, DAY - at % DAY), closed });
  }
  return closed;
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

  // Bypass the Worker's cache. The deadline includes waiting for an outstanding
  // report. A timed-out RPC still owns the slot until it actually settles.
  async recheck() {
    const previous = this.closed;
    if (!previous) return null;
    const state = await withDeadline(async () => {
      while (this.sending && this.closed === previous) await this.sending;
      if (this.closed !== previous) return this.closed;
      this.reading ??= this.readStatus().finally(() => this.release('reading'));
      return this.reading;
    });
    if (this.closed === previous) this.verdict = closure(state);
    return this.closed;
  }

  async readStatus() {
    try {
      return await this.host.env.ROOM_LEDGER.getByName('global').status();
    } catch {
      unavailable();
      return null;
    }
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
    if (this.sending || this.reading) {
      if (stop) this.finalDue = true;
      return this.sending ?? this.reading;
    }
    return this.send();
  }

  // A stop during either call queues just the final report. Minute ticks
  // need no queue because every report includes the whole total.
  release(slot) {
    this[slot] = null;
    if (this.finalDue) {
      this.finalDue = false;
      this.send();
    }
  }

  send() {
    this.sending = this.report().catch(error => console.error(error)).finally(() => this.release('sending'));
    this.host.ctx.waitUntil(this.sending);
    return this.sending;
  }

  async report() {
    const { generation, host } = this;
    let state;
    try {
      state = await host.env.ROOM_LEDGER.getByName('global').report({
        objectKey: host.ctx.id.toString(), ...this.record,
      });
    } catch {
      unavailable();
      return;
    }
    if (generation !== this.generation) return;
    const closed = closure(state);
    if (closed && closed.reason !== this.closed?.reason) {
      this.verdict = closed;
      this.onClosed?.(closed);
    }
  }
}
