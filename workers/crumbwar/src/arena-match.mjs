import { DurableObject } from 'cloudflare:workers';
import { haulAdapter as game } from './haul-adapter.mjs';
import { RoomClock } from './budget.mjs';
import { BUDGET_CODE } from '../public/crumbwar/shared/version.js';
import { POOL } from './arena-config.mjs';

const GRACE_MS = 12_000, HEARTBEAT_MS = 12_000, WATCHDOG_MS = 120_000;
const RETRY_MS = 5000;
const RESULT_RETENTION_MS = 24 * 60 * 60 * 1000;
const MAX_CLOCK_STALL = 5000;
// A void stores only { reason, winner }. Its cause goes to the metric, so the lab can tell deploy restarts from
// early leaves: reset, expired, refused, not-ready, start-failed, stall, both-left, no-move or watchdog.
const VOID = (cause) => ({ reason: 'void', winner: null, cause });

// Each named object admits only the roster issued by the ladder for that match.
// A running simulation lives in memory. Its start marker and terminal receipt
// live in SQLite, so a restart either delivers the same result or voids the round.
export class ArenaMatch extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.saved = ctx.storage.kv.get('match');
    this.clock = new RoomClock(this, reason => {
      // A running Arena match always settles and never rematches in this object.
      if (this.saved.phase !== 'waiting') return;
      for (const [seat, peer] of this.peers.entries()) {
        if (peer) this.disconnect(seat, peer, BUDGET_CODE, reason);
      }
      this.finish(VOID(reason));
    }, () => {
      if (this.saved?.phase === 'settled') return this.scheduleCleanup();
    });
    this.peers = [null, null];
    this.missingSince = [null, null];
    this.remaining = [GRACE_MS, GRACE_MS];
    // The message allowance belongs to the seat, not the socket: a fresh socket must not refill it.
    this.buckets = [null, null];
    if (['starting', 'running'].includes(this.saved?.phase)) {
      this.recordResult(VOID('reset'));
    }
  }

  write(update) {
    const next = { ...this.saved, ...update };
    this.ctx.storage.kv.put('match', next);
    this.saved = next;
  }

  ladder() { return this.env.ARENA.getByName(POOL); }
  ready() { return this.saved.claim.players.every((p, seat) => !p || this.peers[seat]); }
  expired(seat, now) {
    return this.missingSince[seat] !== null && now - this.missingSince[seat] >= this.remaining[seat];
  }

  async fetch(request) {
    const headers = request.headers;
    if (headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('upgrade required', { status: 426 });
    const player = headers.get('x-arena-player'), id = headers.get('x-arena-match');
    // The Worker constructs these headers after authenticating the cookie and querying the ladder.
    let claim;
    try { claim = JSON.parse(headers.get('x-arena-claim')); } catch { /* invalid internal request */ }
    if (!player || !id || claim?.id !== id || claim.pool !== POOL || id !== this.ctx.id.name ||
        !claim.players.includes(player)) return new Response('no seat', { status: 403 });
    if (!this.saved) {
      if (Date.now() >= claim.expiresAt) return new Response('claim expired', { status: 410 });
      // A failed first alarm leaves only an expiring ladder reservation.
      await this.ctx.storage.setAlarm(claim.expiresAt);
      if (!this.saved) this.write({ claim, phase: 'waiting' });
    }
    const pinned = this.saved.claim;
    if (claim.kind !== pinned.kind || (pinned.kind === 'bot' &&
        ['id', 'version', 'elo', 'k', 'day'].some(key => claim.bot?.[key] !== pinned.bot?.[key]))) {
      return new Response('reservation changed', { status: 409 });
    }
    if (this.pendingResult) this.finish(this.pendingResult);
    const { phase } = this.saved;
    const seat = this.saved.claim.players.indexOf(player), now = Date.now();
    if (seat < 0) return new Response('no seat', { status: 403 });
    if (phase === 'settled' && !this.saved.deleteAt) await this.retainLegacyResult();
    if (phase === 'waiting' && now >= this.saved.claim.expiresAt) this.finish(VOID('expired'));
    if (this.saved.phase === 'running') {
      this.resolveDrops(now);
      if (this.saved.phase === 'running' && this.expired(seat, now)) return new Response('seat expired', { status: 410 });
    }

    if (this.pendingResult) return new Response('settlement pending', { status: 503 });
    const pair = new WebSocketPair(), ws = pair[1], previous = this.peers[seat];
    // Standard sockets keep their event listeners and the short match in memory while connected.
    ws.accept();
    const peer = { ws, heard: now, bucket: this.buckets[seat] ??= { refill: now, tokens: 20 } };
    this.peers[seat] = peer;
    // Standard sockets also hold the match awake while waiting for a peer.
    this.clock.start();
    if (previous) previous.ws.close(4001, 'seat replaced');
    ws.addEventListener('message', e => this.message(seat, peer, e.data));
    ws.addEventListener('close', () => this.drop(seat, peer));
    ws.addEventListener('error', () => this.disconnect(seat, peer, 1011, 'connection lost'));
    if (this.saved.phase === 'running' && this.missingSince[seat] !== null) {
      this.metric('reconnect', [], [1]);
      this.remaining[seat] -= now - this.missingSince[seat];
      this.missingSince[seat] = null;
    }
    this.send(seat, JSON.stringify({ kind: 'welcome', seat, mode: this.saved.claim.kind === 'bot' ? 'practice' : this.saved.claim.kind }));
    switch (this.saved.phase) {
      case 'waiting':
        this.send(seat, '{"kind":"waiting"}');
        this.checkHeartbeats(now);
        if (this.ready()) this.ctx.waitUntil(this.start());
        break;
      case 'starting': this.send(seat, '{"kind":"waiting"}'); break;
      case 'running':
        this.resolveDrops(now);
        if (this.saved.phase === 'running') {
          if (this.ready()) {
            // Keep the clock unchanged when a second tab replaces a live socket.
            if (!previous) this.nextTick = now + game.stepMs;
            this.broadcast();
          } else this.notifyAbsence(1 - seat, now);
        }
        break;
      case 'terminal': this.requestDelivery(); break;
      case 'settled': this.tellResult(seat); break;
    }
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async start() {
    const watchdog = Date.now() + WATCHDOG_MS;
    this.write({ phase: 'starting', watchdog });
    try {
      // If the ladder commits start but its response is lost, this object still wakes and voids.
      await this.ctx.storage.setAlarm(watchdog);
      const allowed = await this.ladder().start(this.saved.claim);
      if (this.saved.phase !== 'starting') return;
      this.checkHeartbeats(Date.now());
      if (!allowed || !this.ready()) return this.finish(VOID(allowed ? 'not-ready' : 'refused'));
      this.state = game.create(this.saved.claim.seed ?? 1, this.saved.claim);
      this.write({ phase: 'running' });
      this.lastWake = Date.now();
      this.broadcast(); // Both players see the fixed opening before the first tick.
      this.nextTick = Date.now() + game.stepMs;
      this.timer = setInterval(() => this.wake(), game.stepMs);
    } catch {
      console.error(new Error('Arena start confirmation failed'));
      this.finish(VOID('start-failed'));
    }
  }

  message(seat, peer, data) {
    if (this.peers[seat] !== peer) return;
    const now = Date.now();
    const bucket = peer.bucket;
    bucket.tokens = Math.min(20, bucket.tokens + (now - bucket.refill) / 100) - 1;
    bucket.refill = peer.heard = now;
    if (bucket.tokens < 0 || typeof data !== 'string' || data.length > 64) return this.disconnect(seat, peer, 1008, 'input');
    if (data === 'p') return this.send(seat, '{"kind":"pong"}');
    if (this.pendingResult || this.saved.phase !== 'running' || !this.ready()) return;
    let input;
    try { input = JSON.parse(data); } catch { return this.disconnect(seat, peer, 1008, 'input'); }
    game.applyInput(this.state, seat, input);
  }

  send(seat, text) {
    const peer = this.peers[seat];
    if (!peer) return;
    try { peer.ws.send(text); } catch {
      console.error(new Error('Arena socket write failed'));
      this.disconnect(seat, peer, 1011, 'connection lost');
    }
  }
  disconnect(seat, peer, code, reason) {
    if (this.peers[seat] !== peer) return;
    this.drop(seat, peer);
    try { peer.ws.close(code, reason); } catch { /* already closed */ }
  }
  drop(seat, peer) {
    if (this.peers[seat] !== peer) return;
    this.peers[seat] = null;
    if (this.saved.phase !== 'running' && !this.peers.some(Boolean)) this.clock.stop();
    if (this.saved.phase === 'running') {
      this.missingSince[seat] = Date.now();
      this.notifyAbsence(seat, this.missingSince[seat]);
    }
  }

  notifyAbsence(seat, now) {
    const elapsed = now - (this.missingSince[seat] ?? now);
    this.send(1 - seat, JSON.stringify({ kind: 'reconnecting', remainingMs: Math.max(0, this.remaining[seat] - elapsed) }));
  }

  resolveDrops(now) {
    if (this.pendingResult) return this.finish(this.pendingResult);
    // Heartbeat and reconnect deadlines are unreliable after a stalled server.
    // Check on admission too: a returning socket can precede the next timer callback.
    if (now - this.lastWake > MAX_CLOCK_STALL) return this.finish(VOID('stall'));
    const expired = [0, 1].filter(seat => this.expired(seat, now));
    if (!expired.length) return;
    const winner = this.peers.findIndex(Boolean);
    if (expired.includes(0) && this.saved.claim.bot?.k > 0) this.finish({ reason: 'forfeit', winner: 1 });
    else if (winner >= 0) this.finish({ reason: 'forfeit', winner });
    // When both dropped, each gets their own remaining grace, including the later leaver.
    else if (this.saved.claim.players.every((p, seat) => !p || expired.includes(seat))) this.finish(VOID('both-left'));
  }

  checkHeartbeats(now) {
    for (const [seat, peer] of this.peers.entries()) {
      if (peer && now - peer.heard > HEARTBEAT_MS) this.disconnect(seat, peer, 4004, 'heartbeat');
    }
  }

  broadcast() {
    for (let seat = 0; seat < 2; seat++) {
      if (this.peers[seat]) this.send(seat, game.view(this.state, seat));
    }
    if (this.ready()) this.sentOpening = true;
  }

  wake() {
    if (this.pendingResult) return this.finish(this.pendingResult);
    if (this.saved.phase !== 'running') return;
    const now = Date.now();
    if (now - this.lastWake > MAX_CLOCK_STALL) return this.finish(VOID('stall'));
    this.lastWake = now;
    this.checkHeartbeats(now);
    this.resolveDrops(now);
    if (this.pendingResult || this.saved.phase !== 'running' || !this.ready()) return;
    while (this.nextTick <= now && this.ready()) {
      this.nextTick += game.stepMs;
      const frame = game.tick(this.state), result = game.outcome(this.state);
      if (result) return this.finish(result);
      if (frame) this.broadcast();
    }
  }

  finish(result) {
    if (this.saved.phase === 'terminal' || this.saved.phase === 'settled') return;
    const canForfeit = this.sentOpening && (this.saved.claim.bot?.k > 0 || this.state?.hadOrder);
    this.pendingResult ??= result.reason === 'forfeit' && !canForfeit ? VOID('no-move') : result;
    try {
      this.recordResult(this.pendingResult);
    } catch {
      console.error(new Error('Retrying Arena terminal write'));
      // Persist a transient failure before yielding the object. A longer outage
      // leaves the same outcome pending for the next tick or durable alarm.
      try { this.recordResult(this.pendingResult); }
      catch { return; }
    }
    this.pendingResult = null;
    clearInterval(this.timer);
    if (!this.peers.some(Boolean)) this.clock.stop();
    if (this.saved.result.reason === 'horn') this.broadcast();
    this.requestDelivery();
  }

  metric(event, details, doubles) {
    try {
      this.env.METRICS?.writeDataPoint({ indexes: ['arena'],
        blobs: [POOL, event, this.saved.claim.kind, ...details], doubles });
    } catch { console.error(new Error('Arena match metric failed')); }
  }

  recordResult({ cause, ...result }) {
    this.write({ phase: 'terminal', result });
    const seat = result.reason === 'void' ? 'void' : ['left', 'right'][result.winner] ?? 'draw';
    const margin = this.state && game.scoreMargin(this.state);
    this.metric('terminal', result.reason === 'void' ? [result.reason, seat, cause ?? 'unknown'] : [result.reason, seat], margin === undefined ? [1] : [1, margin, 1]);
  }

  requestDelivery() {
    this.ctx.waitUntil(this.deliver().catch(() => {
      console.error(new Error('Arena settlement pending retry'));
    }));
  }

  deliver() {
    if (this.delivery) return this.delivery;
    this.delivery = this.settle().finally(() => { this.delivery = null; });
    return this.delivery;
  }

  async settle() {
    if (this.saved.phase !== 'terminal') return;
    // Installing the retry before RPC covers a lost ACK and outlasts automatic alarm retries.
    await this.ctx.storage.setAlarm(Date.now() + RETRY_MS);
    const { claim, result } = this.saved;
    const receipt = await this.ladder().settle(claim, result);
    if (!receipt.ok) throw new Error('Arena rejected settlement');
    const checked = this.env.ARENA_TEST_RETRY === '1';
    if (checked) {
      const retry = await this.ladder().settle(claim, result);
      if (!retry.ok || retry.applied !== false) throw new Error('Arena applied duplicate settlement');
    }
    const deleteAt = Date.now() + RESULT_RETENTION_MS;
    this.write({ phase: 'settled', checked, deleteAt });
    for (const seat of [0, 1]) this.tellResult(seat);
    // The retry alarm is still armed if installing the cleanup alarm fails.
    await this.scheduleCleanup();
  }

  // Never replace the watchdog or settlement retry with a reporting alarm.
  scheduleCleanup() {
    const { deleteAt } = this.saved;
    const retry = this.ctx.storage.kv.get('unreported');
    return this.ctx.storage.setAlarm(retry ? Math.min(deleteAt, Date.now() + 300_000) : deleteAt);
  }

  tellResult(seat) {
    const peer = this.peers[seat];
    if (!peer) return;
    this.send(seat, JSON.stringify({ kind: 'result', ...this.saved.result,
      ...(this.saved.checked && { testRetryApplied: false }) }));
    this.disconnect(seat, peer, 1000, 'finished');
  }

  async retainLegacyResult() {
    // Older settled objects have no settlement timestamp. Start retention on their next visit.
    const deleteAt = Date.now() + RESULT_RETENTION_MS;
    await this.ctx.storage.setAlarm(deleteAt);
    this.write({ deleteAt });
  }

  async alarm() {
    if (!this.saved) return;
    if (this.saved.phase === 'settled') {
      if (!this.saved.deleteAt) return this.retainLegacyResult();
      await this.clock.retryPending();
      if (Date.now() < this.saved.deleteAt) return this.scheduleCleanup();
      await this.ctx.storage.deleteAll();
      this.saved = undefined;
      return;
    }
    if (this.saved.phase !== 'terminal') {
      const until = this.saved.phase === 'waiting' ? this.saved.claim.expiresAt : this.saved.watchdog;
      if (!this.pendingResult && Date.now() < until) return this.ctx.storage.setAlarm(until);
      this.finish(this.pendingResult ?? VOID(this.saved.phase === 'waiting' ? 'expired' : 'watchdog'));
      if (this.pendingResult) throw new Error('Arena terminal write pending retry');
    }
    await this.deliver();
  }
}
