// A two-seat game in the existing Room Durable Object. Both seats use the same order interface.
// A ghost reserves its seat for 12 seconds. Its rival can keep playing against a bot during the gap.
import { createHaul, stepHaul, HZ } from '../public/haul/play/sim.js';
import { ANTS, FRAME_EVERY, FINAL_HARVEST_SPEED, loserStart } from '../public/haul/play/rules.js';
import { HAUL_VERSION, PRACTICE_MODE, packFrame, rematchesUsedUp } from '../public/haul/play/wire.js';
import { extendGroove, nextSeries, scoreGame } from '../public/haul/play/series.js';
import { applyHaulInput, BotScheduler } from './haul-bot-scheduler.mjs';
import { BUDGET_CODE, STALE_ROOM_STATUS, UPDATE_CODE } from '../public/crumbwar/shared/version.js';
import { ROOM_COUNTS, delta } from './metrics.mjs';

const STEP_MS = 1000 / HZ, RESUME_MS = 12_000, VOTE_MS = 90_000;
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const token = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16);

export class HaulRoom {
  constructor(host) {
    this.host = host;
    this.practice = host.mode === PRACTICE_MODE;
    this.clients = new Map();
    this.ghosts = new Map();
    this.events = [];
    this.emit = event => { this.events.push(event); this.bots.events.push(event); };
    this.round = 0;
    this.wallTicks = 0;
    this.timer = null;
    this.expiry = null;
  }

  reset(cloth = false) {
    const previous = this.state;
    const roster = [null, null];
    for (const c of this.clients.values()) roster[c.seat] = c.token;
    const keepCloth = cloth && previous && !previous.series?.finished &&
      roster.every((player, seat) => player === this.roster[seat]);
    this.roster = roster;
    this.round++;
    this.wallTicks = 0;
    this.state = createHaul(keepCloth ? previous.seed : seed(), {
      layout: keepCloth ? previous.layout : this.round % 2 ? 'short-haul' : 'short-sugar', round: this.round,
    });
    this.state.mode = this.practice ? 'practice' : 'rival';
    if (cloth) {
      this.state.series = nextSeries(keepCloth ? previous : null, this.groove);
      if (keepCloth) {
        const winner = previous.result.winner;
        this.state.cracker.x = loserStart(winner === null ? null : 1 - winner);
      }
    }
    this.bots = new BotScheduler(Array(2).fill(this.practice ? 'practice' : 'rival'), this.state, this.round);
    this.groove = this.state.series?.groove ?? [0, 0];
    this.trackGroove();
    this.events = [];
    this.ghosts.clear();
    for (const c of this.clients.values()) { c.again = false; c.cloth = false; }
    this.finishedAt = null;
  }

  closeBudget(reason) {
    if (!this.state) return;
    this.closedReason = reason;
    if (!this.state.result) return; // Send the final frame before closing the table.
    for (const ws of this.clients.keys()) {
      try { ws.close(BUDGET_CODE, reason); } catch {}
    }
    this.clients.clear();
    this.ghosts.clear();
    clearTimeout(this.timer);
    this.timer = null;
    this.expire();
  }

  joinable() {
    if (!this.state) return true;
    if (this.practice || this.closedReason) return false;
    return !this.state.series && this.clients.size > 0 && this.clients.size + this.ghosts.size < 2 && this.state.tick < 10 * HZ && this.state.cracker.owner === null && !this.state.result;
  }

  join(q, address) {
    const host = this.host;
    const refuse = (counter, status, message) => {
      host.stat[counter]++;
      return new Response(message, { status });
    };
    if (Number(q.get('v')) !== HAUL_VERSION) {
      host.stat.refusedProtocol++;
      this.report();
      return new Response('protocol', { status: STALE_ROOM_STATUS });
    }
    this.expire();
    const resume = q.get('resume');
    const previous = resume && [...this.clients.values()].find(c => c.token === resume);
    const reserved = this.ghosts.get(resume);
    if (resume && !previous && !reserved) return refuse('refusedGone', 410, 'gone');
    const returning = previous || reserved;
    if (returning && q.has('budget')) {
      this.closeBudget(q.get('budget'));
      if (!this.state) return new Response('finished', { status: 410 });
    }
    const recover = q.get('recover') === '1' && returning?.receipt;
    const deadline = Number(q.get('deadline'));
    if (q.has('deadline') && Date.now() >= deadline) return refuse('refusedFull', 409, 'seat reservation expired');
    // A ghost or changed address normally needs a grant. During a Directory outage
    // the Worker can resume a seat this room still holds until reports resume.
    if (address && q.has('explicit') && previous?.address !== address && !recover)
      return new Response('seat reservation required', { status: 428 });
    if (!resume && !this.joinable()) return refuse('refusedFull', 409, 'full');

    if (previous) {
      this.clients.delete(previous.ws);
      previous.ws.close(4001, 'replaced');
    }
    if (this.ghosts.delete(resume)) this.scheduleExpiry();
    if (!this.state) this.reset();
    // Deliver accumulated transitions to their observers before the new seat starts its record.
    if (this.events.length) this.broadcast();
    const unavailable = [...this.clients.values(), ...this.ghosts.values()].map(c => c.seat);
    const seat = previous?.seat ?? reserved?.seat ?? (unavailable.includes(0) ? 1 : 0);
    const pair = new WebSocketPair(), ws = pair[1];
    host.ctx.acceptWebSocket(ws);
    const now = Date.now();
    // After an address change, the next successful report omits this unconfirmed
    // receipt. The client then redials for a grant at its current address.
    let receipt = deadline ? q.get('reservation') : returning?.receipt;
    if (recover && returning.address !== address) receipt = crypto.randomUUID();
    const c = { seat, ws, address, receipt, token: resume || token(), heard: now, refill: returning?.refill ?? now, tokens: returning?.tokens ?? 20,
      again: returning?.again ?? false, cloth: returning?.cloth ?? false, lagRetryUntil: returning?.lagRetryUntil ?? 0 };
    this.clients.set(ws, c);
    // A human may join a bot seat during the opening. A replacement after
    // permanent departure cannot inherit that human's result or cloth.
    this.roster[seat] ??= c.token;
    host.stat.joins++;
    host.clock.start();
    this.send(c, JSON.stringify({ kind: 'welcome', room: host.name, seat, token: c.token }));
    this.broadcast();
    if (!this.maybeRematch() && c.again) this.send(c, '{"kind":"waiting"}');
    this.start();
    host.report(undefined, q.get('reservation'));
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  expire() {
    const now = Date.now();
    const held = this.ghosts.size;
    for (const [key, g] of this.ghosts) {
      if (g.until <= now) this.ghosts.delete(key);
    }
    if (this.state && !this.clients.size && !this.ghosts.size) {
      this.host.clock.stop();
      this.closedReason = null;
      this.state = null;
      this.round = 0;
      this.report();
    } else if (held !== this.ghosts.size) {
      if (this.endDepartedSeries()) this.broadcast();
      if (!this.maybeRematch()) this.host.report();
    }
    this.scheduleExpiry();
  }

  scheduleExpiry() {
    clearTimeout(this.expiry);
    let next = Infinity;
    for (const g of this.ghosts.values()) next = Math.min(next, g.until);
    this.expiry = Number.isFinite(next) ? setTimeout(() => this.expire(), Math.max(0, next - Date.now())) : null;
  }

  endDepartedSeries() {
    if (!this.state?.series || this.state.result) return false;
    delete this.state.series;
    return true;
  }

  report() {
    const { stat, sent } = this.host;
    const counts = delta(stat, sent, ROOM_COUNTS);
    counts.roomMinutes = (this.activeSteps || 0) / (HZ * 60);
    this.activeSteps = 0;
    this.host.report(counts);
  }

  send(c, message, failed) {
    try { c.ws.send(message); this.host.stat.bytesOut += message.length; this.host.stat.msgsOut++; }
    catch (error) {
      console.error(error);
      this.host.stat.sendFailed++;
      if (failed) failed.push(c.ws);
      else this.drop(c.ws);
    }
  }

  humans() {
    const humans = [false, false];
    for (const c of this.clients.values()) humans[c.seat] = true;
    return humans;
  }

  broadcast() {
    const events = this.events;
    this.events = [];
    const frame = packFrame(this.state, this.round, this.humans(), events);
    // A drop can broadcast again. Finish delivering this frame and its ordered events first.
    const failed = [];
    for (const c of this.clients.values()) this.send(c, frame, failed);
    for (const ws of failed) this.drop(ws);
  }

  drop(ws, reserveSeat = true) {
    const c = this.clients.get(ws);
    if (!c) return;
    this.clients.delete(ws);
    const now = Date.now();
    if (reserveSeat && !this.voteExpired(c, now)) {
      const voteDeadline = c.again || this.finishedAt == null ? Infinity : this.finishedAt + VOTE_MS;
      this.ghosts.set(c.token, {
        seat: c.seat, address: c.address, receipt: c.receipt, again: c.again, cloth: c.cloth, lagRetryUntil: c.lagRetryUntil,
        tokens: c.tokens, refill: c.refill, until: Math.min(now + RESUME_MS, voteDeadline),
      });
    } else this.endDepartedSeries();
    this.scheduleExpiry();
    if (!this.clients.size) {
      clearTimeout(this.timer);
      this.timer = null;
      if (!this.ghosts.size) this.expire();
    } else if (!this.maybeRematch()) this.broadcast();
    this.report();
  }

  maybeRematch(checked = false) {
    const voters = [...this.clients.values()];
    if (!this.state?.result || !voters.length || this.ghosts.size || !voters.every(c => c.again)) return false;
    if (this.closedReason) return false;
    // Early rounds can end before the first minute report. Charge elapsed
    // time on a vote and check the roster again after the RPC.
    if (!checked && this.host.env.ROOM_LEDGER) {
      if (!this.checking) {
        this.checking = true;
        const state = this.state;
        this.host.ctx.waitUntil(this.host.clock.flush().then(() => {
          this.checking = false;
          if (this.state === state) this.maybeRematch(true);
        }));
      }
      return false;
    }
    this.reset(voters.every(c => c.cloth));
    this.broadcast();
    this.start();
    this.host.report();
    return true;
  }

  message(ws, data) {
    const c = this.clients.get(ws), s = this.state;
    if (!c || !s) return;
    const now = Date.now();
    c.tokens = Math.min(20, c.tokens + (now - c.refill) / 100) - 1;
    c.refill = now;
    this.host.stat.msgsIn++;
    const kick = reason => this.host.kick(c, 1008, 'input', reason);
    if (c.tokens < 0) return kick('kickRate');
    if (typeof data !== 'string' || data.length > 40) return kick('kickSize');
    c.heard = now;
    if (data === 'p') return this.send(c, '{"kind":"pong"}');
    let cmd;
    try { cmd = JSON.parse(data); } catch { return kick('kickType'); }
    if (!Array.isArray(cmd) || !Number.isSafeInteger(cmd[0])) return kick('kickType');
    if (cmd[0] !== this.round) return; // late packet from a completed round
    if (cmd[1] === 'again' && (cmd.length === 2 || (cmd.length === 3 && cmd[2] === 1))) {
      if (!s.result) return;
      if (rematchesUsedUp(this.round)) {
        // Only a cached page still offers this vote. Its update handler offers a reload.
        try { ws.close(UPDATE_CODE, 'table finished'); } catch {}
        this.drop(ws, false);
        return;
      }
      if (this.voteExpired(c, now)) return this.host.kick(c, 4003, 'idle', 'kickIdle');
      // An ordinary vote vetoes the cloth for this rematch, even on a retry.
      c.cloth = cmd[2] === 1 && (!c.again || c.cloth);
      c.again = true;
      if (!this.maybeRematch()) this.send(c, '{"kind":"waiting"}');
    } else if (cmd.length === 3 && cmd[1] === 'pull' && Number.isInteger(cmd[2]) && cmd[2] >= 0 && cmd[2] <= ANTS) {
      applyHaulInput(s, this.round, c.seat, cmd, this.emit);
    } else if (cmd.length === 3 && cmd[1] === 'spend' && (cmd[2] === 'grip' || cmd[2] === 'rush')) {
      applyHaulInput(s, this.round, c.seat, cmd, this.emit);
    } else kick('kickType');
  }

  start() {
    if (this.timer !== null || !this.clients.size) return;
    this.next = Date.now() + STEP_MS;
    const wake = () => {
      const now = Date.now();
      if (this.state.result) {
        this.maybeRematch();
        this.checkPeers(now);
        if (this.clients.size && now - this.lastResultReport >= 15_000) {
          this.host.report();
          this.lastResultReport = now;
        }
        this.next = now + (this.state?.result ? 1000 : STEP_MS);
      } else {
        let steps = 0;
        while (this.clients.size && !this.state.result && this.next <= now && steps++ < 3) {
          this.tick();
          this.next += STEP_MS;
        }
        if (this.next <= now) this.next = now + STEP_MS;
      }
      this.timer = this.clients.size ? setTimeout(wake, Math.max(0, this.next - Date.now())) : null;
    };
    this.timer = setTimeout(wake, STEP_MS);
  }

  voteExpired(c, now) {
    return !c.again && this.finishedAt != null && now - this.finishedAt >= VOTE_MS;
  }

  checkPeers(now) {
    for (const c of this.clients.values()) {
      const idle = this.voteExpired(c, now);
      if (idle || now - c.heard > 12_000) {
        this.host.kick(c, idle ? 4003 : 4004, idle ? 'idle' : 'lagging', idle ? 'kickIdle' : 'kickNoPing');
      }
    }
  }

  confirmSeats(receipts, leases) {
    const revoked = receipts.filter(receipt => !leases.some(row => row.receipt === receipt));
    for (const ghost of this.ghosts.values()) if (revoked.includes(ghost.receipt)) ghost.receipt = null;
    for (const c of this.clients.values()) {
      if (!revoked.includes(c.receipt)) continue;
      c.receipt = null;
      this.drop(c.ws);
      try { c.ws.close(4002, 'seat expired'); } catch {}
    }
  }

  trackGroove() {
    extendGroove(this.groove, this.state.cracker.x);
  }

  tick() {
    const s = this.state;
    if (!s || s.result) return;
    const previousTick = s.tick;
    const locked = s.cracker.owner !== null;
    if (!locked) this.bots.act(this.humans(), (seat, order) => applyHaulInput(s, this.round, seat, order, this.emit));
    // Once the cracker is home both teams must forage until the horn. Keep
    // every scoring tick but run that forced harvest in fewer wall ticks.
    const steps = locked ? FINAL_HARVEST_SPEED : 1;
    for (let i = 0; i < steps && !s.result; i++) stepHaul(s, this.emit);
    this.bots.observe(s, this.round);
    this.trackGroove();
    if (s.result && s.series) scoreGame(s.series, s.result.winner);
    this.wallTicks++;
    this.activeSteps = (this.activeSteps || 0) + 1; // bill room-minutes in wall time
    if (this.wallTicks % FRAME_EVERY === 0 || s.result) this.broadcast();
    if (s.result && this.closedReason) return this.closeBudget(this.closedReason);
    if (s.result) this.lastResultReport = this.finishedAt = Date.now();
    if (this.wallTicks % HZ === 0) this.checkPeers(Date.now());
    const admissionClosed = !locked && previousTick < 10 * HZ && (s.tick >= 10 * HZ || s.cracker.owner !== null);
    if (admissionClosed || this.wallTicks % (15 * HZ) === 0 || s.result) this.report();
  }

  stats() {
    return { ...this.host.stat, mode: this.host.mode, protocol: HAUL_VERSION, running: !!this.state, room: this.host.name,
      tick: this.state?.tick ?? 0, people: this.clients.size, ants: this.state ? 40 : 0, cap: this.practice ? 1 : 2 };
  }
}
