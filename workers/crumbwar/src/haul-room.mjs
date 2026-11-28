// A two-seat game in the existing Room Durable Object. Both seats use the same order interface.
// A ghost reserves its seat for 12 seconds. Its rival can keep playing against a bot during the gap.
import { createHaul, stepHaul, botOrders, orderCrew, HZ } from '../public/crumbwar/haul/sim.js';
import { HAUL_VERSION, packFrame } from '../public/crumbwar/haul/wire.js';
import { STALE_ROOM_STATUS } from '../public/crumbwar/shared/version.js';
import { ROOM_COUNTS, delta } from './metrics.mjs';

const STEP_MS = 1000 / HZ, FRAME_EVERY = 5, RESUME_MS = 12_000;
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const token = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16);

export class HaulRoom {
  constructor(host) {
    this.host = host;
    this.clients = new Map();
    this.ghosts = new Map();
    this.events = [];
    this.emit = event => this.events.push(event);
    this.round = 0;
    this.timer = null;
    this.expiry = null;
  }

  reset() {
    this.round++;
    // Each first round presents the drag from the other nest. A rematch changes the food route.
    this.state = createHaul(seed(), { layout: this.round % 2 ? 'short-haul' : 'short-sugar', nearSeat: 1, round: this.round });
    this.events = [];
    this.ghosts.clear();
    for (const c of this.clients.values()) c.again = false;
    this.finishedAt = null;
  }

  joinable() {
    if (!this.state) return true;
    return this.clients.size > 0 && this.clients.size + this.ghosts.size < 2 && this.state.tick < 10 * HZ && !this.state.result;
  }

  join(q) {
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
    if (!resume && !this.joinable()) return refuse('refusedFull', 409, 'full');

    if (previous) {
      this.clients.delete(previous.ws);
      previous.ws.close(4001, 'replaced');
    }
    this.ghosts.delete(resume);
    clearTimeout(this.expiry);
    if (!this.state) this.reset();
    // Deliver accumulated transitions to their observers before the new seat starts its record.
    if (this.events.length) this.broadcast();
    const unavailable = [...this.clients.values(), ...this.ghosts.values()].map(c => c.seat);
    const seat = previous?.seat ?? reserved?.seat ?? (unavailable.includes(0) ? 1 : 0);
    const pair = new WebSocketPair(), ws = pair[1];
    host.ctx.acceptWebSocket(ws);
    const now = Date.now();
    const returning = previous || reserved;
    const c = { seat, ws, token: resume || token(), heard: now, refill: now, tokens: 20,
      again: returning?.again ?? false, lagRetryUntil: returning?.lagRetryUntil ?? 0 };
    this.clients.set(ws, c);
    host.stat.joins++;
    this.send(c, JSON.stringify({ kind: 'welcome', room: host.name, seat, token: c.token }));
    this.broadcast();
    if (!this.maybeRematch() && c.again) this.send(c, '{"kind":"waiting"}');
    this.start();
    host.report(undefined, q.get('reservation'));
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  expire() {
    const now = Date.now();
    for (const [key, g] of this.ghosts) if (g.until <= now) this.ghosts.delete(key);
    if (this.state && !this.clients.size && !this.ghosts.size) {
      this.state = null;
      this.round = 0;
      clearTimeout(this.expiry);
      this.report();
    }
  }

  report() {
    const { stat, sent } = this.host;
    const counts = delta(stat, sent, ROOM_COUNTS);
    counts.roomMinutes = (this.activeSteps || 0) / (HZ * 60);
    this.activeSteps = 0;
    this.host.report(counts);
  }

  send(c, message) {
    try { c.ws.send(message); this.host.stat.bytesOut += message.length; this.host.stat.msgsOut++; }
    catch (error) {
      console.error(error);
      this.host.stat.sendFailed++;
      this.drop(c.ws);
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
    for (const c of this.clients.values()) this.send(c, frame);
  }

  drop(ws, reserveSeat = true) {
    const c = this.clients.get(ws);
    if (!c) return;
    this.clients.delete(ws);
    if (reserveSeat) this.ghosts.set(c.token, { seat: c.seat, again: c.again, lagRetryUntil: c.lagRetryUntil, until: Date.now() + RESUME_MS });
    if (!this.clients.size) {
      clearTimeout(this.timer);
      this.timer = null;
      clearTimeout(this.expiry);
      if (this.ghosts.size) this.expiry = setTimeout(() => this.expire(), RESUME_MS);
      else this.expire();
    } else if (!this.maybeRematch()) this.broadcast();
    this.report();
  }

  maybeRematch() {
    if (!this.state?.result || !this.clients.size || this.ghosts.size || ![...this.clients.values()].every(c => c.again)) return false;
    this.reset();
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
    if (cmd.length === 2 && cmd[1] === 'again') {
      if (!s.result) return;
      c.again = true;
      if (!this.maybeRematch()) this.send(c, '{"kind":"waiting"}');
    } else if (cmd.length === 3 && (cmd[1] === 0 || cmd[1] === 1) && (cmd[2] === 'sugar' || cmd[2] === 'haul')) {
      orderCrew(s, c.seat, cmd[1], cmd[2], this.emit);
    } else kick('kickType');
  }

  start() {
    if (this.timer !== null || !this.clients.size) return;
    this.next = Date.now() + STEP_MS;
    const wake = () => {
      const now = Date.now();
      if (this.state.result) {
        this.expire();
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

  checkPeers(now) {
    for (const c of this.clients.values()) {
      const idle = !c.again && this.finishedAt != null && now - this.finishedAt > 90_000;
      if (idle || now - c.heard > 12_000) {
        this.host.kick(c, idle ? 4003 : 4004, idle ? 'idle' : 'lagging', idle ? 'kickIdle' : 'kickNoPing');
      }
    }
  }

  tick() {
    const s = this.state;
    const humans = this.humans();
    for (let seat = 0; seat < 2; seat++) if (!humans[seat]) botOrders(s, seat, this.emit);
    stepHaul(s, this.emit);
    this.activeSteps = (this.activeSteps || 0) + 1;
    if (s.tick % FRAME_EVERY === 0 || s.result) this.broadcast();
    if (s.result) this.lastResultReport = this.finishedAt = Date.now();
    if (s.tick % HZ === 0) {
      this.expire();
      this.checkPeers(Date.now());
    }
    if (s.tick === 10 * HZ || s.tick % (15 * HZ) === 0 || s.result) this.report();
  }

  stats() {
    return { ...this.host.stat, mode: 'haul', protocol: HAUL_VERSION, running: !!this.state, room: this.host.name,
      tick: this.state?.tick ?? 0, people: this.clients.size, ants: this.state ? 40 : 0, cap: 2 };
  }
}
