// The hill room: lockstep ordering for 2 to 4 players (docs/design/colony/05-tech.md, "Room protocol").
// No Cloudflare imports, so Node tests can drive it with node:sqlite and a fake clock (test/hill.test.mjs).
// room.mjs wraps it in a Durable Object.
//
// - The room seals ticks on its own 20 Hz clock and never waits for a client. A command goes into the
//   tick the client asked for, or the next open tick if that one is sealed.
// - Commands carry (seat, id). A repeat of a stored or pending (seat, id) is acknowledged again and dropped.
// - Durable before acknowledged: a tick's commands and the sealed mark commit in one SQLite transaction
//   before the ack and the broadcast. The mark is a lease: it is written as "sealed through T + LEASE".
//   No tick at or below the mark ever gets a command after a restart, so the room may broadcast empty
//   ticks up to the mark without a write each. One write a second instead of twenty (NOTES.md).
// - Role: relay (orders commands, compares client hashes) or authority (also runs the sim and compares
//   every client hash with its own). Set when the room is made, only where env.DEBUG_ROLES is "1".
import { PROTO, HZ, TICK_MS, HASH_EVERY, SEATS, encodeSealed } from './protocol.mjs';
import { Sim, SIM_VERSION, encodeCommand } from '../../../experiments/cinderhill/sim/sim.js';
import { snapshot, restore } from '../../../experiments/cinderhill/sim/snapshot.js';

export const LEASE = HZ; // ticks the sealed mark runs ahead of the last broadcast tick
export const CHECKPOINT_EVERY = 30 * HZ; // authority: a sim checkpoint every 30 s
const MAX_BATCH = 2 * HZ; // a late timer seals at most 2 s of ticks at once; beyond that the clock slips
const AHEAD = 10 * HZ; // a command may ask for a tick at most 10 s ahead
const STOP_AFTER = 5000; // ms with no socket before the clock stops
const KEEP_HASHES = 30; // seconds of hashes kept for comparison
const WAR_REPLACEMENT_MIN = 300000; // war room revision 3 understands the terminal seat-replaced close
// Abuse limits (security review 2026-11-30). A page can be edited, so one seat must not be able to make the room store
// without bound. A new order past CMD_PER_SECOND in a rolling second, or past ROOM_BYTES / SEATS of one seat's stored orders, is dropped
// unacknowledged and counted in stat.limited. Honest play sends about one order a second per seat (wire.js, loadtest).
export const CMD_PER_SECOND = 40;
export const ROOM_BYTES = 16 * 1024 * 1024;

const int = v => (Number.isInteger(v) && v >= -0x80000000 && v <= 0x7fffffff ? v : null);
const ints = (a, max) => (Array.isArray(a) && a.length <= max && a.length % 2 === 0 && a.every(v => int(v) !== null) ? a : null);

/** A client's order to the sim's encoding, or null. Only the sim's five command types, with bounded sizes. */
export function cleanCommand(cmd, tick, seat, id) {
  if (!cmd || typeof cmd !== 'object') return null;
  const base = { tick, seat, id, type: cmd.type };
  if (cmd.type === 1) { const p = ints(cmd.points, 128); return p && p.length >= 2 ? encodeCommand({ ...base, layer: int(cmd.layer) ?? 0, points: p }) : null; }
  if (cmd.type === 2) { const c = ints(cmd.cells, 512); return c && c.length >= 2 ? encodeCommand({ ...base, cells: c }) : null; }
  if (cmd.type === 3) { const [l, x, y, h] = [cmd.layer ?? 0, cmd.x, cmd.y, cmd.hold ?? 100].map(int); return [l, x, y, h].includes(null) ? null : encodeCommand({ ...base, layer: l, x, y, hold: h }); }
  if (cmd.type === 4) return encodeCommand({ ...base, on: !!cmd.on });
  if (cmd.type === 5) { const seq = cmd.seq, d = int(cmd.delta); return Number.isInteger(seq) && seq >= 0 && seq <= 0xffffffff && d !== null && d !== 0 ? encodeCommand({ ...base, seq, delta: Math.max(-64, Math.min(64, d)) }) : null; } // crews
  return null;
}

/** The war build's order: integers the room does not read (experiments/cinderhill/war/wire.js), bounded in count. */
const WAR_INTS = 1400;
export function cleanWar(cmd, tick, seat, id) {
  const a = cmd?.ints;
  if (!Array.isArray(a) || a.length < 1 || a.length > WAR_INTS || !a.every(v => int(v) !== null)) return null;
  return Int32Array.from([tick, seat, id, ...a]);
}

/** A catch-up as sealed frames that each fit the frame's 16-bit command count and stay under about 1 MiB (review round 2:
 *  past 65,535 orders the count wrapped and a page lost orders). Each frame but the last says it is sealed through the tick
 *  before the next frame's first command. A frame ends at a tick boundary (review 2026-12-07): a page that dropped between
 *  two frames of one tick had filed the first part, asked for that tick again, and filed that part twice. A single tick
 *  is never cut, as in a live frame (the rate limit holds one tick to a few thousand orders). */
export const FRAME_COMMANDS = 60000, FRAME_BYTES = 1 << 20;
export function catchUp(commands, through) {
  const frames = [];
  let from = 0, bytes = 0;
  for (let k = 0; k < commands.length; k++) {
    const size = 2 + 4 * commands[k].length;
    if (k > from && (k - from >= FRAME_COMMANDS || bytes + size > FRAME_BYTES)) {
      let cut = k; while (cut > from && commands[cut - 1][0] === commands[k][0]) cut--;
      if (cut === from) cut = k; // one tick larger than a frame: cut inside it, as before
      frames.push(encodeSealed(commands[cut][0] - 1, commands.slice(from, cut)));
      bytes = 0; for (let j = cut; j < k; j++) bytes += 2 + 4 * commands[j].length;
      from = cut;
    }
    bytes += size;
  }
  frames.push(encodeSealed(through, commands.slice(from)));
  return frames;
}

export class Hill {
  constructor(ctx, env, deps = {}) {
    this.ctx = ctx; this.env = env ?? {};
    // The room's clock never runs backward: a wall clock stepped back (review 2026-12-07) would hold every tick and
    // acknowledgement until it caught up, and leave rate-limit times in the future. Forward steps slip (MAX_BATCH).
    const wall = deps.now ?? (() => Date.now());
    let last = -Infinity, skew = 0;
    this.now = () => { const w = wall(); if (w < last) skew += last - w; last = w; return w + skew; };
    this.every = deps.setInterval ?? ((f, ms) => setInterval(f, ms));
    this.stopEvery = deps.clearInterval ?? (h => clearInterval(h));
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v)`);
    // One row written per command: the key is the order the sim applies them in, with no second index.
    // Repeats are found in memory (`stored`, loaded here), so (seat, id) needs no index of its own.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS orders (tick INTEGER, seat INTEGER, id INTEGER, body BLOB, PRIMARY KEY (tick, seat, id)) WITHOUT ROWID`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS seats (seat INTEGER PRIMARY KEY, token TEXT)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS checkpoint (one INTEGER PRIMARY KEY, tick INTEGER, sim INTEGER, bytes BLOB)`);
    const meta = Object.fromEntries(this.sql.exec(`SELECT k, v FROM meta`).toArray().map(r => [r.k, r.v]));
    this.cfg = meta.cfg ? JSON.parse(meta.cfg) : null; // { seed, ants, role }
    this.mark = meta.mark ?? -1; // durable: every tick <= mark is sealed
    this.sealed = this.mark; // the last tick broadcast (after a restart, the mark)
    this.boots = (meta.boots ?? 0) + (this.cfg ? 1 : 0);
    if (this.cfg) this.sql.exec(`INSERT OR REPLACE INTO meta VALUES ('boots', ?)`, this.boots);
    this.stored = new Map(this.sql.exec(`SELECT seat, id, tick FROM orders`).toArray().map(r => [`${r.seat}:${r.id}`, r.tick]));
    // Stored bytes by seat: one seat filling the room's budget blocked every other seat's orders (review round 3).
    this.bytes = new Map(this.sql.exec(`SELECT seat, coalesce(sum(length(body)), 0) AS b FROM orders GROUP BY seat`).toArray().map(r => [r.seat, r.b]));
    this.rate = new Map(); // seat -> times of its recent new orders (memory only)
    this.pending = []; // [tick, encoded command, socket]
    this.pendingKeys = new Set();
    this.timer = null; this.emptySince = 0;
    this.sim = null; this.ownHash = new Map(); this.seen = new Map(); this.hashedBy = new Map(); /* seat -> last tick it hashed */ // tick -> hash
    this.stat = { joins: 0, refused: 0, cmds: 0, dups: 0, late: 0, bad: 0, hashes: 0, compared: 0, mismatches: 0, firstMismatch: null, slips: 0, catchUpTicks: 0, checkpoints: 0, checkpointBytes: 0, restoredFrom: null, replayed: 0, markWrites: 0, limited: 0 };
  }

  // ---- joining ----

  /** Handle the WebSocket upgrade. Returns a Response. */
  join(request, makePair = () => new WebSocketPair()) {
    const q = new URL(request.url).searchParams;
    const pair = makePair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    const refuse = (code, why) => { this.stat.refused++; server.close(code, why); return new Response(null, { status: 101, webSocket: client }); };
    // A war room is a relay for the war build (experiments/cinderhill/war): the room does not hold its sim, so the
    // first page's version is the room's, and a page of another version or the other game is sent away.
    const war = q.get('game') === 'war', simWant = war ? (this.cfg?.sim ?? (Number(q.get('sim')) | 0)) : SIM_VERSION;
    if (Number(q.get('proto')) !== PROTO || Number(q.get('sim')) !== simWant || (this.cfg && (this.cfg.game === 'war') !== war)) {
      server.send(JSON.stringify({ t: 'reload', proto: PROTO, sim: simWant }));
      return refuse(4005, 'version');
    }
    if (!this.cfg && war) {
      this.cfg = { seed: (Number(q.get('seed')) >>> 0) || 2026, ants: 0, role: 'relay', game: 'war', sim: simWant };
      this.sql.exec(`INSERT OR REPLACE INTO meta VALUES ('cfg', ?)`, JSON.stringify(this.cfg));
    }
    if (!this.cfg) {
      const debug = this.env.DEBUG_ROLES === '1';
      const role = debug && q.get('role') === 'authority' ? 'authority' : 'relay';
      const ants = Math.max(0, Math.min(5000, Number(q.get('ants')) | 0 || 2000));
      const seed = (Number(q.get('seed')) >>> 0) || 2026;
      this.cfg = { seed, ants, role };
      this.sql.exec(`INSERT OR REPLACE INTO meta VALUES ('cfg', ?)`, JSON.stringify(this.cfg));
    }
    // A seat: the token from an earlier join, or the next free seat. A page may bring a fresh token of its own to its first
    // join; the new seat takes it, so a page whose welcome was lost finds the same seat on its retry (review 2026-12-07:
    // four lost welcomes filled the room).
    const token = /^[0-9a-f]{16}$/.test(q.get('token') || '') ? q.get('token') : '';
    let seat = token ? this.sql.exec(`SELECT seat FROM seats WHERE token = ?`, token).toArray()[0]?.seat : undefined;
    let mine = token;
    if (seat === undefined) {
      const taken = this.sql.exec(`SELECT count(*) AS n FROM seats`).one().n;
      if (taken >= SEATS) return refuse(4001, 'full');
      seat = taken;
      mine = token || [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
      this.sql.exec(`INSERT INTO seats VALUES (?, ?)`, seat, mine);
    }
    // The seat's generation: a join without `gen` (a page load) takes the seat and starts a new one; a page's automatic
    // reconnect brings the generation its welcome named and is sent away when another tab has taken the seat since
    // (review 2026-12-07: an old tab's retry took the seat back and sent a stored order again under a new id).
    let gen = 0;
    if (war && simWant >= WAR_REPLACEMENT_MIN) {
      gen = this.sql.exec(`SELECT v FROM meta WHERE k = ?`, `gen:${seat}`).toArray()[0]?.v | 0;
      if (q.has('gen')) { if (Number(q.get('gen')) !== gen) return refuse(4006, 'seat replaced'); }
      else this.sql.exec(`INSERT OR REPLACE INTO meta VALUES (?, ?)`, `gen:${seat}`, ++gen);
    }
    if (war && simWant >= WAR_REPLACEMENT_MIN) for (const ws of this.ctx.getWebSockets()) {
      if (ws === server || ws.deserializeAttachment()?.seat !== seat) continue;
      ws.serializeAttachment({}); // a message already in flight must not claim an order id
      ws.close(4006, 'seat replaced');
    }
    server.serializeAttachment({ seat });
    this.stat.joins++;
    this.start();
    // The seat's next unused order id: a page that reloads starts its ids at 1 again, and the room would take its first
    // orders for ones it already has and drop them.
    let next = (this.sql.exec(`SELECT coalesce(max(id), 0) AS m FROM orders WHERE seat = ?`, seat).one().m | 0) + 1;
    for (const [, c] of this.pending) if (c[1] === seat && c[2] >= next) next = c[2] + 1;
    server.send(JSON.stringify({ t: 'welcome', proto: PROTO, sim: SIM_VERSION, ...this.cfg, seat, seats: this.ctx.getWebSockets().length, token: mine, gen, next, sealed: this.sealed, boots: this.boots, version: this.env.VERSION?.id ?? 'local', object: this.ctx.id?.toString?.() ?? '' }));
    // Catch-up: everything sealed from the client's next tick on.
    const have = Math.max(0, Number(q.get('have')) | 0);
    if (this.sealed >= have) {
      const rows = this.sql.exec(`SELECT body FROM orders WHERE tick >= ? AND tick <= ? ORDER BY tick, seat, id`, have, this.sealed).toArray();
      for (const frame of catchUp(rows.map(r => new Int32Array(new Uint8Array(r.body).slice().buffer)), this.sealed)) server.send(frame);
      this.stat.catchUpTicks += this.sealed - have + 1;
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---- the clock ----

  start() {
    this.emptySince = 0;
    if (this.timer) return;
    if (this.cfg.role === 'authority' && !this.sim) this.loadSim();
    this.anchorAt = this.now(); this.anchorTick = this.sealed + 1;
    this.timer = this.every(() => this.pump(), TICK_MS);
  }

  stop() {
    if (this.timer) this.stopEvery(this.timer);
    this.timer = null;
    if (this.sim) { this.checkpoint(); this.sim = null; this.ownHash.clear(); }
  }

  /** Seal every tick that is due. Runs on the timer and on every incoming message (whose clock is fresh). */
  pump() {
    if (!this.timer) return;
    const now = this.now();
    if (this.ctx.getWebSockets().length === 0) {
      if (!this.emptySince) this.emptySince = now;
      else if (now - this.emptySince > STOP_AFTER) return this.stop();
    } else this.emptySince = 0;
    let due = this.anchorTick + Math.floor((now - this.anchorAt) / TICK_MS) - 1;
    if (due - this.sealed > MAX_BATCH) { this.stat.slips++; this.anchorTick -= due - this.sealed - MAX_BATCH; due = this.sealed + MAX_BATCH; }
    while (this.sealed < due) this.seal(this.sealed + 1);
  }

  seal(t) {
    const mine = [], keep = [];
    for (const p of this.pending) (p[0] <= t ? mine : keep).push(p);
    const cmds = mine.map(([, c]) => { c[0] = t; return c; }).sort((a, b) => a[1] - b[1] || a[2] - b[2]);
    // The mark is written only when it must move; a command in a tick the mark already covers commits alone.
    if (cmds.length || t > this.mark) {
      const mark = t > this.mark ? t + LEASE : this.mark;
      this.ctx.storage.transactionSync(() => {
        for (const c of cmds) this.sql.exec(`INSERT INTO orders VALUES (?, ?, ?, ?)`, t, c[1], c[2], new Uint8Array(c.buffer, c.byteOffset, c.byteLength));
        if (mark !== this.mark) this.sql.exec(`INSERT OR REPLACE INTO meta VALUES ('mark', ?)`, mark);
      });
      for (const c of cmds) this.stored.set(`${c[1]}:${c[2]}`, t);
      if (mark !== this.mark) this.stat.markWrites++;
      this.mark = mark;
    }
    // Only after the commit: a transaction that throws leaves its orders pending for the next try (review 2026-12-07).
    this.pending = keep;
    this.sealed = t;
    for (const [, c, ws] of mine) { this.pendingKeys.delete(`${c[1]}:${c[2]}`); this.send(ws, JSON.stringify({ t: 'ack', id: c[2], tick: t })); }
    const frame = encodeSealed(t, cmds);
    for (const ws of this.ctx.getWebSockets()) this.send(ws, frame);
    if (this.sim) this.stepSim(t, cmds);
  }

  send(ws, data) { try { ws.send(data); } catch { /* closed; the close handler cleans up */ } }

  // ---- messages ----

  message(ws, data) {
    const seat = ws.deserializeAttachment()?.seat;
    if (!Number.isInteger(seat) || seat < 0 || seat >= SEATS) { this.stat.bad++; return; }
    this.pump();
    let m;
    try { m = typeof data === 'string' && data.length < (this.cfg?.game === 'war' ? 16384 : 4096) ? JSON.parse(data) : null; } catch { m = null; }
    if (!m) { this.stat.bad++; return; }
    if (m.t === 'cmd') return this.command(ws, seat, m);
    if (m.t === 'hash') return this.hash(ws, seat, m);
    this.stat.bad++;
  }

  command(ws, seat, m) {
    const id = int(m.id);
    if (id === null || id < 1) { this.stat.bad++; return; }
    const key = `${seat}:${id}`;
    // Acked when its tick seals, on the socket that sent it last: a page that reconnected hears it (review 2026-12-07).
    if (this.pendingKeys.has(key)) { this.stat.dups++; for (const p of this.pending) if (p[1][1] === seat && p[1][2] === id) p[2] = ws; return; }
    const stored = this.stored.get(key);
    if (stored !== undefined) { this.stat.dups++; return this.send(ws, JSON.stringify({ t: 'ack', id, tick: stored, dup: true })); }
    let tick = int(m.tick) ?? 0;
    if (tick <= this.sealed) { tick = this.sealed + 1; this.stat.late++; }
    if (tick > this.sealed + AHEAD) { this.stat.bad++; return; }
    const c = this.cfg.game === 'war' ? cleanWar(m.cmd, tick, seat, id) : cleanCommand(m.cmd, tick, seat, id);
    if (!c) { this.stat.bad++; return; }
    const now = this.now(), times = (this.rate.get(seat) ?? []).filter(t => t > now - 1000);
    const used = this.bytes.get(seat) ?? 0;
    if (times.length >= CMD_PER_SECOND || used + c.byteLength > ROOM_BYTES / SEATS) { this.rate.set(seat, times); this.stat.limited++; return; }
    times.push(now); this.rate.set(seat, times); this.bytes.set(seat, used + c.byteLength);
    this.pending.push([tick, c, ws]); this.pendingKeys.add(key); this.stat.cmds++;
  }

  hash(ws, seat, m) {
    const tick = int(m.tick), h = Number.isInteger(m.h) ? m.h | 0 : null;
    // A page hashes only ticks the room has sealed (a sim that stepped tick T reports T + 1). Anything later is refused: it would be the
    // relay's reference before any honest page got there, and the map would grow without bound (review round 2).
    if (tick === null || h === null || tick % HASH_EVERY || tick > this.sealed + 1 || tick <= this.sealed - KEEP_HASHES * HZ) { this.stat.bad++; return; }
    // One hash a seat a tick, in order: a seat cannot report a tick twice to be compared again.
    if (tick <= (this.hashedBy.get(seat) ?? -1)) return;
    this.hashedBy.set(seat, tick);
    this.stat.hashes++;
    // A relay has no hash of its own: the first page to report a tick is compared with the next. Neither can be
    // trusted over the other, so a disagreement is told to both (review round 3: a cheater reporting first made an
    // honest page alone believe it had drifted).
    const first = this.cfg.role === 'authority' ? null : this.seen.get(tick);
    const ref = this.cfg.role === 'authority' ? this.ownHash.get(tick) : first?.h;
    if (ref === undefined) {
      if (this.cfg.role !== 'authority') { this.seen.set(tick, { h, ws }); this.trim(this.seen, tick); }
      return;
    }
    this.stat.compared++;
    if (ref !== h) {
      this.stat.mismatches++;
      if (!this.stat.firstMismatch) { this.stat.firstMismatch = { tick, seat }; console.error(JSON.stringify({ event: 'desync', tick, seat, role: this.cfg.role })); }
      this.send(ws, JSON.stringify({ t: 'desync', tick }));
      if (first && first.ws !== ws && !first.told) { first.told = true; this.send(first.ws, JSON.stringify({ t: 'desync', tick })); }
    }
  }

  trim(map, tick) { for (const k of map.keys()) if (k < tick - KEEP_HASHES * HZ) map.delete(k); }

  close() { this.pump(); }

  // ---- authority ----

  /** Restore the last checkpoint (or start fresh) and replay the stored commands up to the sealed tick. */
  loadSim() {
    const cp = this.sql.exec(`SELECT tick, sim, bytes FROM checkpoint WHERE one = 1`).toArray()[0];
    let sim = null;
    if (cp && cp.sim === SIM_VERSION) { try { sim = restore(new Uint8Array(cp.bytes)); this.stat.restoredFrom = cp.tick; } catch (e) { console.error(e); } }
    sim ??= new Sim({ seed: this.cfg.seed, ants: this.cfg.ants });
    const rows = this.sql.exec(`SELECT body FROM orders WHERE tick >= ? AND tick <= ? ORDER BY tick, seat, id`, sim.tick, this.sealed).toArray();
    const cmds = rows.map(r => new Int32Array(new Uint8Array(r.body).slice().buffer));
    let at = 0;
    // Each tick's commands are queued just before that tick, as live: the pending queue is part of the hash.
    while (sim.tick <= this.sealed) { while (at < cmds.length && cmds[at][0] === sim.tick) sim.queueCommand(cmds[at++]); sim.step(); this.stat.replayed++; if (sim.tick % HASH_EVERY === 0 && this.sealed - sim.tick < KEEP_HASHES * HZ) this.ownHash.set(sim.tick, sim.hashes().total | 0); sim.drainEvents(); }
    this.sim = sim;
  }

  stepSim(t, cmds) {
    const sim = this.sim;
    if (sim.tick !== t) { console.error(JSON.stringify({ event: 'sim_behind', simTick: sim.tick, t })); this.loadSim(); return; }
    for (const c of cmds) sim.queueCommand(c);
    sim.step();
    if (sim.tick % HASH_EVERY === 0) { this.ownHash.set(sim.tick, sim.hashes().total | 0); this.trim(this.ownHash, sim.tick); }
    sim.drainEvents();
    if (sim.tick % CHECKPOINT_EVERY === 0) this.checkpoint();
  }

  checkpoint() {
    if (!this.sim) return;
    const bytes = snapshot(this.sim);
    this.sql.exec(`INSERT OR REPLACE INTO checkpoint VALUES (1, ?, ?, ?)`, this.sim.tick, SIM_VERSION, bytes);
    this.stat.checkpoints++; this.stat.checkpointBytes = bytes.length;
  }

  // ---- reading ----

  stats() {
    return { ...this.stat, cfg: this.cfg, sealed: this.sealed, mark: this.mark, boots: this.boots, ticking: !!this.timer, sockets: this.ctx.getWebSockets().length, version: this.env.VERSION?.id ?? 'local', object: this.ctx.id?.toString?.() ?? '' };
  }

  /** Debug only: run a fresh sim for `ticks` ticks inside one call, so the call's CPU time (wrangler tail,
   *  `cpuTime`) is the deployed cost of that many ticks. The clock does not advance during computation. */
  bench(ants, ticks) {
    const sim = new Sim({ seed: 2026, ants: Math.max(0, Math.min(5000, ants | 0)) });
    for (let k = 0; k < Math.min(2000, ticks | 0); k++) { sim.step(); if (sim.tick % HASH_EVERY === 0) sim.hashes(); sim.drainEvents(); }
    return { ants: sim.n, ticks: sim.tick };
  }

  /** The whole command log (debug only): for checking a run offline. */
  log() {
    const commands = this.sql.exec(`SELECT body FROM orders ORDER BY tick, seat, id`).toArray().map(r => Array.from(new Int32Array(new Uint8Array(r.body).slice().buffer)));
    return { cfg: this.cfg, sealed: this.sealed, commands };
  }
}
