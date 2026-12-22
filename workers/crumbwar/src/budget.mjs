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

export async function budgetStatus(env) {
  let timeout;
  try {
    return await Promise.race([
      env.ROOM_LEDGER.getByName('global').status(),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Ledger timeout')), 2000); }),
    ]);
  } catch {
    unavailable();
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function currentReason(state) {
  if (!state?.reason) return null;
  const today = new Date(Date.now()).toISOString().slice(0, 10);
  const current = state.reason === 'budget-month' ? state.month === today.slice(0, 7) : state.day === today;
  return current ? state.reason : null;
}

// undefined needs a read. null is a settled open verdict.
export function cachedAdmission(env) {
  const entry = cache.get(env.ROOM_LEDGER), now = Date.now();
  if (entry && now >= entry.at && now < entry.until) return entry.reason;
}

// A request owns its deadline. Only a successful read can populate the cache.
export async function admission(env) {
  const cached = cachedAdmission(env);
  if (cached !== undefined) return cached;
  const binding = env.ROOM_LEDGER, at = Date.now();
  const state = await budgetStatus(env);
  const reason = currentReason(state);
  if (!state || (state.reason && !reason)) return null;
  const latest = cache.get(binding);
  if (!latest || latest.at <= at) {
    cache.set(binding, { at, until: at + Math.min(30_000, DAY - at % DAY), reason });
  }
  return reason;
}

// One clock per object. pending includes time in flight until the ledger acknowledges it.
export class RoomClock {
  constructor(host, onClosed) {
    this.host = host;
    this.onClosed = onClosed;
    this.generation = 0;
    const kv = host.ctx.storage.kv;
    this.closed = kv?.get('budgetClosed');
    this.pending = kv?.get('unreportedMs') ?? 0;
    this.savedAt = this.pending ? Date.now() : -Infinity;
  }

  get reason() { return currentReason(this.closed); }

  start() {
    if (this.from != null || !this.host.env.ROOM_LEDGER) return;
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
    this.to = Date.now();
    this.pending += Math.max(0, this.to - this.from);
    this.from = stop ? null : this.to;
    if (!stop) this.schedule();
    if (!this.sending && (!stop || this.pending)) {
      this.sending = this.send().catch(error => console.error(error)).finally(() => { this.sending = null; });
      this.host.ctx.waitUntil(this.sending);
    }
    return this.sending;
  }

  async send() {
    if (this.from != null) await this.report();
    // A stop during an RPC leaves its last interval here, in the same waitUntil.
    // Only another start and stop can leave more time after the final report.
    while (this.from == null && this.pending) {
      const generation = this.generation;
      if (await this.report()) continue;
      await new Promise(resolve => setTimeout(resolve, 250));
      if (generation !== this.generation || await this.report()) continue;
      if (generation === this.generation) {
        console.error(new Error(`Room ledger lost ${this.pending / 1000} seconds at shutdown.`));
        this.pending = 0;
        this.clearSaved();
      }
    }
  }

  clearSaved() {
    const kv = this.host.ctx.storage.kv;
    if (this.savedAt !== -Infinity && kv.get('unreportedMs')) kv.delete('unreportedMs');
  }

  async report() {
    const { generation, pending, to, host } = this;
    let state;
    try {
      state = await host.env.ROOM_LEDGER.getByName('global').report({ from: to - pending, to });
    } catch {
      unavailable();
      if (this.from != null && Date.now() - this.savedAt >= MINUTE) {
        host.ctx.storage.kv.put('unreportedMs', this.pending);
        this.savedAt = Date.now();
      }
      return false;
    }
    this.pending -= pending;
    this.clearSaved();
    const reason = currentReason(state);
    if (reason && generation === this.generation && reason !== this.reason) {
      this.closed = { reason, day: state.day, month: state.month };
      host.ctx.storage.kv.put('budgetClosed', this.closed);
      this.onClosed(reason);
    }
    return true;
  }
}
