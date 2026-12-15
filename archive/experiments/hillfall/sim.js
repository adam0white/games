// Hillfall sim: pure rules, no page, no clock. Runs the same in Node (bots.mjs) and in the page.
// Deterministic for a seed and a command list: only + - * / and Math.sqrt on state, and one seeded stream.
import { makeMap, CELL } from './maps.js';

export const HZ = 20;
export const TEAMS = 2;

// cost, train seconds, hp, damage, cooldown s, range, speed (units/s), radius, tier
export const UNITS = {
  worker:  { cost: 50,  time: 5,  hp: 40,  dmg: 4,  cd: 1.0, range: 1.3, speed: 5.2, r: 0.45, tier: 1, pop: 1 },
  soldier: { cost: 60,  time: 6,  hp: 95,  dmg: 10, cd: 0.8, range: 1.4, speed: 5.6, r: 0.55, tier: 1, pop: 1 },
  spitter: { cost: 85,  time: 8,  hp: 55,  dmg: 13, cd: 1.2, range: 7.5, speed: 5.0, r: 0.5,  tier: 1, pop: 1, air: true, shot: true },
  beetle:  { cost: 170, time: 13, hp: 430, dmg: 24, cd: 1.5, range: 1.9, speed: 3.3, r: 0.95, tier: 2, pop: 3, armor: 4, siege: 2.5 },
  wasp:    { cost: 130, time: 10, hp: 80,  dmg: 11, cd: 0.7, range: 2.4, speed: 9.0, r: 0.6,  tier: 2, pop: 2, fly: true, air: true },
  gnat:    { cost: 0,   time: 0,  hp: 26,  dmg: 5,  cd: 0.5, range: 1.6, speed: 9.5, r: 0.3,  tier: 9, pop: 0, fly: true, air: true },
};
export const KINDS = Object.keys(UNITS);
export const TRAINABLE = ['worker', 'soldier', 'spitter', 'beetle', 'wasp'];

export const POWERS = {
  frenzy: { cd: 26, r: 8, first: 5 },   // speed and attack rate for 8 s
  mend:   { cd: 34, r: 8, first: 11 },  // heals 60% of each unit's full health
  gnats:  { cd: 46, r: 3, first: 19 },  // short-lived fliers
};
export const OPENERS = {
  raid:    { units: ['soldier', 'soldier', 'soldier', 'spitter'], food: -50 },
  harvest: { units: ['worker', 'worker', 'spitter', 'spitter'], food: 50 },
  wings:   { units: ['wasp', 'wasp', 'spitter'], food: -50 },
};
export const MUTATORS = ['feast', 'brood', 'giants', 'skies', 'storm', 'sudden'];

export const C = {
  startFood: 150, startWorkers: 4, carry: 10, harvestTicks: 30, hillIncome: 1, stumpIncome: 1.5,
  popBase: 30, popStump: 8, popMax: 70, tierCost: 200, tierTime: 18,
  hillR: 4.3, hillHp: 4000, hillRange: 10, hillDmg: 20, hillCd: 0.6,
  thornRange: 8, thornDmg: 9, thornCd: 1.0, thornGrow: 20,
  captureR: 4.5, captureTime: 4, aggro: 9.5, nightfall: 9 * 60, hardEnd: 15 * 60,
  pickup: 2.4, delivery: 6, haulSpeed: 2.25, respawn: 14, swarmFlight: 2,
  windfallEvery: 75, windfallAmount: 600,
};

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Sim {
  // cfg: { seed, map, mode: 'skirmish'|'laststand', mut: [..], income: [1,1], openers: ['harvest','harvest'] }
  constructor(cfg = {}) {
    this.cfg = { seed: 1, map: 'garden', mode: 'skirmish', mut: [], income: [1, 1], ...cfg };
    this.rand = rng(this.cfg.seed * 7919 + 13);
    this.map = makeMap(this.cfg.map, this.cfg.seed);
    const m = this.map;
    this.W = m.W; this.H = m.H; this.gw = m.gw; this.gh = m.gh; this.block = m.block;
    this.mut = new Set(this.cfg.mut);
    this.tick = 0; this.nextId = 1; this.units = []; this.byId = new Map();
    this.events = []; this.queue = []; this.shots = []; this.fields = new Map(); this.over = null;
    this.last = this.cfg.mode === 'laststand';
    const hp = C.hillHp * (this.mut.has('sudden') ? 0.5 : 1);
    this.hills = m.hills.map((h, team) => (this.last && team === 1) ? null : { team, x: h.x, y: h.y, hp, maxHp: hp, cd: 0, lastHit: -999 });
    this.stumps = m.stumps.map((s, i) => ({ i, x: s.x, y: s.y, owner: -1, cap: 0, capTeam: -1, since: 0, cd: 0 }));
    const feast = this.mut.has('feast') ? 2 : 1;
    this.piles = m.piles.map((p, i) => ({ i, x: p.x, y: p.y, amount: p.amount * feast, max: p.amount * feast, kind: p.kind }));
    this.teams = [0, 1].map(team => ({
      team, food: C.startFood, tier: 1, tierLeft: 0, queue: [], building: null, rally: null,
      power: { frenzy: POWERS.frenzy.first * HZ, mend: POWERS.mend.first * HZ, gnats: POWERS.gnats.first * HZ },
      opener: null, escort: false, stats: { trained: 0, lost: 0, killed: 0, gathered: 0, captured: 0, dealt: 0, honey: 0, steals: 0 },
    }));
    for (const hill of this.hills) {
      if (!hill) continue;
      const t = this.teams[hill.team], dir = hill.team === 0 ? 1 : -1;
      t.rally = this.openNear(hill.x + m.front[hill.team].x * 5, hill.y + m.front[hill.team].y * 5);
      t.home = t.rally;
      for (let i = 0; i < C.startWorkers; i++) this.spawn('worker', hill.team, hill.x + dir * (2.5 + i * 0.4), hill.y + (i - 1.5) * 1.2);
    }
    this.wave = 0; this.waveAt = 20 * HZ; this.windfallAt = C.windfallEvery * HZ; this.windfalls = 0;
    this.hash = new Map();
    // All five maps reserve an open centre. Later drops move the fight to the flanks.
    this.honey = this.cfg.mode === 'skirmish' ? {
      x: this.W / 2, y: this.H / 2, carrier: 0, lastTeam: -1, ready: 6 * HZ, round: 0, strike: null,
    } : null;
  }

  // ---- helpers
  cellOf(x, y) { const cx = Math.min(this.gw - 1, Math.max(0, Math.floor(x / CELL))), cy = Math.min(this.gh - 1, Math.max(0, Math.floor(y / CELL))); return cy * this.gw + cx; }
  blockedAt(x, y) { return x < 0.5 || y < 0.5 || x > this.W - 0.5 || y > this.H - 0.5 || this.block[this.cellOf(x, y)] !== 0; }
  openNear(x, y) {
    x = Math.min(this.W - 1, Math.max(1, x)); y = Math.min(this.H - 1, Math.max(1, y));
    if (!this.blockedAt(x, y)) return { x, y };
    for (let r = 1; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const nx = x + dx * CELL, ny = y + dy * CELL;
      if (!this.blockedAt(nx, ny)) return { x: nx, y: ny };
    }
    return { x, y };
  }
  emit(type, data) { this.events.push({ type, ...data }); }
  stat(kind) {
    const s = UNITS[kind];
    if (kind === 'beetle' && this.mut.has('giants')) return this._giant ??= { ...s, hp: s.hp * 2, tier: 1 };
    if (kind === 'wasp' && this.mut.has('skies')) return this._sky ??= { ...s, cost: 90, tier: 1 };
    return s;
  }
  popOf(team) { let n = 0; for (const u of this.units) if (u.team === team) n += UNITS[u.kind].pop; const t = this.teams[team]; for (const q of t.queue) n += UNITS[q].pop; if (t.building) n += UNITS[t.building.kind].pop; return n; }
  popCap(team) { let n = C.popBase; for (const s of this.stumps) if (s.owner === team) n += C.popStump; return Math.min(C.popMax, n); }
  stumpsOf(team) { let n = 0; for (const s of this.stumps) if (s.owner === team) n++; return n; }

  spawn(kind, team, x, y, extra = null) {
    const s = this.stat(kind), p = s.fly ? { x, y } : this.openNear(x, y);
    const u = { id: this.nextId++, team, kind, x: p.x, y: p.y, hp: s.hp, maxHp: s.hp, cd: 0, state: 'idle', tx: p.x, ty: p.y, target: 0, carry: 0, pile: -1, work: 0, buff: 0, life: 0, fx: team === 0 ? 1 : -1, fy: 0, dx: 0, dy: 0, moving: false, lastHit: -999, think: this.nextId % 4, fly: !!s.fly };
    if (extra) Object.assign(u, extra);
    if (kind === 'worker') u.state = 'harvest';
    this.units.push(u); this.byId.set(u.id, u);
    this.emit('spawn', { id: u.id, team, kind, x: u.x, y: u.y });
    return u;
  }

  // ---- commands: the only way a player or an AI changes the game
  cmd(c) { this.queue.push(c); }
  apply(c) {
    const t = this.teams[c.team]; if (!t || this.over) return;
    if (c.t === 'opener') {
      if (t.opener || !OPENERS[c.kind]) return;
      t.opener = c.kind; const o = OPENERS[c.kind], h = this.hills[c.team]; t.food += o.food;
      t.escort = !!this.honey;
      o.units.forEach((k, i) => {
        const u = this.spawn(k, c.team, t.rally.x + (i - (o.units.length - 1) / 2) * 1.3, t.rally.y + (c.team ? 1 : -1) * (i % 2));
        if (k !== 'worker' && t.escort) u.state = 'escort';
      });
      this.emit('opener', { team: c.team, kind: c.kind, x: h.x, y: h.y });
    } else if (c.t === 'train') {
      const s = this.stat(c.kind); if (!TRAINABLE.includes(c.kind) || s.tier > t.tier) return this.emit('refused', { team: c.team, why: 'tier' });
      if (t.food < s.cost) return this.emit('refused', { team: c.team, why: 'food' });
      if (this.popOf(c.team) + s.pop > this.popCap(c.team)) return this.emit('refused', { team: c.team, why: 'pop' });
      if (t.queue.length >= 8) return this.emit('refused', { team: c.team, why: 'queue' });
      t.food -= s.cost; t.queue.push(c.kind);
    } else if (c.t === 'cancel') {
      const k = t.queue.pop(); if (k) t.food += this.stat(k).cost;
    } else if (c.t === 'tier') {
      if (t.tier >= 2 || t.tierLeft > 0 || t.food < C.tierCost) return this.emit('refused', { team: c.team, why: 'food' });
      t.food -= C.tierCost; t.tierLeft = C.tierTime * HZ;
    } else if (c.t === 'escort' && this.honey) {
      // The whole-colony order includes future hatches. A detachment can change
      // orders without changing the destination of the rest of the brood.
      t.escort = true;
      for (const u of this.units) if (u.team === c.team && u.kind !== 'worker' && u.kind !== 'gnat') {
        u.state = 'escort'; u.target = 0;
      }
    } else if (c.t === 'rally') {
      t.escort = false;
      t.rally = this.openNear(c.x, c.y);
    } else if (c.t === 'move' || c.t === 'amove') {
      const n = c.ids.length; let k = 0;
      const side = Math.ceil(Math.sqrt(n));
      for (const id of c.ids) {
        const u = this.byId.get(id); if (!u || u.team !== c.team) continue;
        const ox = ((k % side) - (side - 1) / 2) * 1.4, oy = (Math.floor(k / side) - (side - 1) / 2) * 1.4; k++;
        const p = u.fly ? { x: c.x + ox, y: c.y + oy } : this.openNear(c.x + ox, c.y + oy);
        u.tx = p.x; u.ty = p.y; u.target = 0; u.state = c.t; u.pile = -1; u.work = 0;
      }
    } else if (c.t === 'attack') {
      const foe = this.byId.get(c.target);
      if (!foe || foe.team === c.team) return;
      for (const id of c.ids) {
        const u = this.byId.get(id); if (!u || u.team !== c.team) continue;
        const p = u.fly ? foe : this.openNear(foe.x, foe.y);
        u.target = c.target; u.state = 'amove'; u.pile = -1; u.tx = p.x; u.ty = p.y;
      }
    } else if (c.t === 'harvest') {
      for (const id of c.ids) { const u = this.byId.get(id); if (!u || u.team !== c.team || u.kind !== 'worker') continue; u.state = 'harvest'; u.pile = c.pile ?? -1; u.target = 0; }
    } else if (c.t === 'power') {
      const p = POWERS[c.kind]; if (!p || t.power[c.kind] > 0) return this.emit('refused', { team: c.team, why: 'cooldown' });
      t.power[c.kind] = p.cd * HZ * (this.mut.has('storm') ? 0.4 : 1);
      if (c.kind === 'gnats') { for (let i = 0; i < 4; i++) this.spawn('gnat', c.team, c.x + (i % 2 - 0.5) * 0.9, c.y + (i < 2 ? -0.5 : 0.5), { life: 8 * HZ, state: 'amove', tx: c.x, ty: c.y }); }
      else for (const u of this.units) {
        if (u.team !== c.team) continue; const dx = u.x - c.x, dy = u.y - c.y; if (dx * dx + dy * dy > p.r * p.r) continue;
        if (c.kind === 'frenzy') u.buff = 8 * HZ; else u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.6);
      }
      this.emit('power', { team: c.team, kind: c.kind, x: c.x, y: c.y, r: p.r });
    }
  }

  // ---- flow fields: breadth-first distances to a goal cell, cached
  field(goal) {
    let f = this.fields.get(goal);
    if (f) return f;
    const { gw, gh, block } = this, n = gw * gh;
    f = new Uint16Array(n).fill(65535); f[goal] = 0;
    const q = new Int32Array(n); let head = 0, tail = 0; q[tail++] = goal;
    while (head < tail) {
      const c = q[head++], cx = c % gw, cy = (c - cx) / gw, d = f[c] + 1;
      for (let k = 0; k < 4; k++) {
        const nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const nc = ny * gw + nx; if (block[nc] || f[nc] <= d) continue;
        f[nc] = d; q[tail++] = nc;
      }
    }
    if (this.fields.size > 96) this.fields.delete(this.fields.keys().next().value);
    this.fields.set(goal, f);
    return f;
  }
  lineClear(x0, y0, x1, y1) {
    // Visit every crossed tile. Sampling skipped narrow corners and made a
    // carrier alternate between a false shortcut and the route around a rock.
    const a = this.cellOf(x0, y0), b = this.cellOf(x1, y1);
    let x = a % this.gw, y = (a - x) / this.gw;
    const gx = b % this.gw, gy = (b - gx) / this.gw;
    const sx = x < gx ? 1 : -1, sy = y < gy ? 1 : -1;
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    let tx = Math.abs((x + (sx > 0 ? 1 : 0)) * CELL - x0) * dy;
    let ty = Math.abs((y + (sy > 0 ? 1 : 0)) * CELL - y0) * dx;
    while (x !== gx || y !== gy) {
      if (x !== gx && (y === gy || tx < ty)) { x += sx; tx += CELL * dy; }
      else { y += sy; ty += CELL * dx; }
      if (this.block[y * this.gw + x]) return false;
    }
    return true;
  }
  // sets u.dx,u.dy to a unit direction toward (gx,gy), around rocks and water for walkers
  steer(u, gx, gy) {
    let dx = gx - u.x, dy = gy - u.y; const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.05) { u.dx = 0; u.dy = 0; return d; }
    if (!u.fly && !this.lineClear(u.x, u.y, gx, gy)) {
      const goal = this.cellOf(gx, gy), f = this.field(goal), c = this.cellOf(u.x, u.y), cx = c % this.gw, cy = (c - cx) / this.gw;
      let best = f[c], bx = cx, by = cy;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue; const nx = cx + ox, ny = cy + oy; if (nx < 0 || ny < 0 || nx >= this.gw || ny >= this.gh) continue;
        const nc = ny * this.gw + nx; if (this.block[nc]) continue;
        if (ox && oy && (this.block[cy * this.gw + nx] || this.block[ny * this.gw + cx])) continue; // no corner cutting
        if (f[nc] < best) { best = f[nc]; bx = nx; by = ny; }
      }
      if (bx !== cx || by !== cy) { dx = (bx + 0.5) * CELL - u.x; dy = (by + 0.5) * CELL - u.y; }
    }
    const l = Math.sqrt(dx * dx + dy * dy) || 1; u.dx = dx / l; u.dy = dy / l;
    return d;
  }

  // ---- spatial hash
  rebuildHash() {
    const h = this.hash; h.clear();
    for (const u of this.units) { const k = (Math.floor(u.y / 4) << 8) | Math.floor(u.x / 4); const b = h.get(k); if (b) b.push(u); else h.set(k, [u]); }
  }
  near(x, y, r, fn) {
    const x0 = Math.floor((x - r) / 4), x1 = Math.floor((x + r) / 4), y0 = Math.floor((y - r) / 4), y1 = Math.floor((y + r) / 4);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { const b = this.hash.get((cy << 8) | cx); if (b) for (const u of b) fn(u); }
  }
  canHit(s, target) { return !target.fly || !!s.air || this.honey?.carrier === target.id; }
  findEnemy(u, s, r) {
    let best = null, bd = r * r;
    this.near(u.x, u.y, r, o => {
      if (o.team === u.team || o.hp <= 0 || !this.canHit(s, o)) return;
      const dx = o.x - u.x, dy = o.y - u.y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = o; }
    });
    return best;
  }

  damage(from, to, amount, isHill) {
    const fs = from ? this.stat(from.kind) : null;
    if (isHill) {
      if (fs?.siege) amount *= fs.siege;
      to.hp -= amount; to.lastHit = this.tick;
      if (from) this.teams[from.team].stats.dealt += amount;
      this.emit('hillhit', { team: to.team, x: to.x, y: to.y, amount });
      return;
    }
    const ts = this.stat(to.kind);
    if (from?.kind === 'wasp' && (to.kind === 'worker' || to.kind === 'beetle')) amount *= 2;
    else if (ts.armor) amount = Math.max(2, amount - ts.armor);
    to.hp -= amount; to.lastHit = this.tick;
    if (from) this.teams[from.team].stats.dealt += amount;
    this.emit('hit', { id: to.id, x: to.x, y: to.y, team: to.team, fly: to.fly });
    if (to.hp <= 0 && !to.dead) {
      to.dead = true; this.teams[to.team].stats.lost++; if (from) this.teams[from.team].stats.killed++;
      this.emit('death', { id: to.id, kind: to.kind, team: to.team, x: to.x, y: to.y, fly: to.fly });
    } else if (from && to.state === 'idle' && this.canHit(ts, from) && !to.target) { to.target = from.id; }
    else if (from && to.kind === 'worker' && to.state === 'harvest' && to.team === 1 - from.team) to.scared = this.tick + 3 * HZ;
  }

  strike(u, s, target, isHill) {
    u.cd = Math.round(s.cd * HZ * (u.buff > 0 ? 0.6 : 1));
    const tx = target.x, ty = target.y; const l = Math.sqrt((tx - u.x) * (tx - u.x) + (ty - u.y) * (ty - u.y)) || 1;
    u.fx = (tx - u.x) / l; u.fy = (ty - u.y) / l;
    if (s.shot) { const delay = Math.max(2, Math.round(l / 1.2)); this.shots.push({ at: this.tick + delay, from: u.id, team: u.team, kind: u.kind, to: isHill ? -(target.team + 1) : target.id, dmg: s.dmg }); this.emit('shot', { x: u.x, y: u.y, tx, ty, team: u.team, ticks: delay, fly: !!target.fly }); }
    else { this.damage(u, target, s.dmg, isHill); this.emit('bite', { id: u.id, x: u.x, y: u.y, team: u.team, kind: u.kind }); }
  }

  step() {
    if (this.over) return;
    this.tick++;
    const q = this.queue; this.queue = []; for (const c of q) this.apply(c);
    const sec = this.tick % HZ === 0;

    // economy and production
    for (const t of this.teams) {
      const hill = this.hills[t.team]; if (!hill) continue;
      const mult = this.cfg.income[t.team] ?? 1;
      if (sec) { const inc = (C.hillIncome + this.stumpsOf(t.team) * C.stumpIncome) * mult; t.food += inc; t.stats.gathered += inc; }
      for (const k in t.power) if (t.power[k] > 0) t.power[k]--;
      if (t.tierLeft > 0 && --t.tierLeft === 0) { t.tier = 2; this.emit('tier', { team: t.team, x: hill.x, y: hill.y }); }
      if (!t.building && t.queue.length) { const kind = t.queue.shift(), total = Math.round(this.stat(kind).time * HZ * 0.65 * (this.mut.has('brood') ? 0.5 : 1)); t.building = { kind, left: total, total }; }
      if (t.building && --t.building.left <= 0) {
        const u = this.spawn(t.building.kind, t.team, hill.x + this.map.front[t.team].x * 2.6, hill.y + this.map.front[t.team].y * 2.6);
        if (u.kind !== 'worker') {
          u.state = t.escort ? 'escort' : 'amove';
          const p = this.openNear(t.rally.x + (this.rand() - 0.5) * 3, t.rally.y + (this.rand() - 0.5) * 3);
          u.tx = p.x; u.ty = p.y;
        }
        t.stats.trained++; t.building = null;
      }
    }

    this.rebuildHash();

    // stumps: stand near one with no enemy to take it
    if (this.tick % 5 === 0) for (const s of this.stumps) {
      let a = 0, b = 0;
      this.near(s.x, s.y, C.captureR, u => { if (u.kind === 'gnat') return; const dx = u.x - s.x, dy = u.y - s.y; if (dx * dx + dy * dy <= C.captureR * C.captureR) { if (u.team === 0) a++; else b++; } });
      const who = a && !b ? 0 : b && !a ? 1 : -1;
      s.contested = a > 0 && b > 0;
      if (who >= 0 && who !== s.owner) {
        if (s.capTeam !== who) { s.capTeam = who; s.cap = 0; }
        s.cap += 5;
        if (s.cap >= C.captureTime * HZ) { const from = s.owner; s.owner = who; s.cap = 0; s.capTeam = -1; s.since = this.tick; this.teams[who].stats.captured++; this.emit('capture', { stump: s.i, team: who, from, x: s.x, y: s.y }); }
      } else if (s.cap > 0 && who < 0 && !s.contested) s.cap = Math.max(0, s.cap - 5);
    }

    // units
    for (const u of this.units) {
      if (u.dead) continue;
      const s = this.stat(u.kind);
      if (u.cd > 0) u.cd--; if (u.buff > 0) u.buff--;
      if (u.life > 0 && --u.life === 0) { u.dead = true; this.emit('death', { id: u.id, kind: u.kind, team: u.team, x: u.x, y: u.y, fly: u.fly, quiet: true }); continue; }
      u.moving = false;
      const thinkNow = (this.tick + u.think) % 4 === 0;
      const enemyHill = this.hills[1 - u.team];

      if (u.kind === 'worker' && u.state === 'harvest') { this.workerStep(u, s, thinkNow); continue; }
      if (this.honey?.carrier === u.id) {
        // Carrying costs all attacks, even for a beetle. The escort can fight.
        const home = this.hills[u.team];
        u.target = 0; this.steer(u, home.x, home.y); u.moving = true; continue;
      }
      if (u.state === 'escort') {
        const drop = this.honey, carrier = this.byId.get(drop.carrier);
        const d2 = (u.x - drop.x) ** 2 + (u.y - drop.y) ** 2;
        u.tx = drop.x; u.ty = drop.y;
        if (carrier && carrier.team !== u.team && this.canHit(s, carrier)) u.target = carrier.id;
        else if (d2 > 11 ** 2 || (!carrier && d2 < 6 ** 2 && drop.ready <= this.tick)) {
          // Run past distractions when stranded, or when the drop is in reach.
          u.target = 0; this.steer(u, drop.x, drop.y); u.moving = true; continue;
        }
      }

      // choose a target
      let target = null, isHill = false;
      if (u.target > 0) { target = this.byId.get(u.target); if (!target || target.dead || !this.canHit(s, target)) { target = null; u.target = 0; if (u.state === 'attack') u.state = 'idle'; } }
      else if (u.target < 0) { const h = this.hills[-u.target - 1]; if (h && h.hp > 0) { target = h; isHill = true; } else { u.target = 0; u.state = 'idle'; } }
      if (!target && u.state !== 'move' && thinkNow) {
        const e = this.findEnemy(u, s, u.state === 'idle' ? C.aggro * 0.8 : C.aggro);
        if (e) { target = e; u.target = e.id; }
        else if (enemyHill && u.state !== 'idle') { const dx = enemyHill.x - u.x, dy = enemyHill.y - u.y; if (dx * dx + dy * dy < C.aggro * C.aggro) { target = enemyHill; isHill = true; u.target = -(enemyHill.team + 1); } }
      }
      if (target) {
        const dx = target.x - u.x, dy = target.y - u.y, d = Math.sqrt(dx * dx + dy * dy), reach = s.range + (isHill ? C.hillR : 0);
        if (d <= reach) { if (u.cd <= 0) this.strike(u, s, target, isHill); u.dx = 0; u.dy = 0; }
        else {
          // a unit defending in place gives up a chase that leads far from its post
          if (u.state === 'idle' && !isHill) { const hx = u.tx - u.x, hy = u.ty - u.y; if (hx * hx + hy * hy > 14 * 14) { u.target = 0; target = null; } }
          if (target) { if (thinkNow || (!u.dx && !u.dy)) this.steer(u, target.x, target.y); u.moving = true; }
        }
        if (target) continue;
      }
      if (u.state === 'move' || u.state === 'amove' || u.state === 'idle' || u.state === 'escort') {
        const dx = u.tx - u.x, dy = u.ty - u.y, d2 = dx * dx + dy * dy;
        if (d2 > (u.state === 'idle' ? 2.2 : 0.6)) { if (thinkNow || (!u.dx && !u.dy)) this.steer(u, u.tx, u.ty); u.moving = true; }
        else { if (u.state !== 'escort') u.state = 'idle'; u.dx = 0; u.dy = 0; }
      }
    }

    // movement, with a soft push apart
    for (const u of this.units) {
      if (u.dead) continue;
      const s = this.stat(u.kind);
      let vx = 0, vy = 0;
      if (u.moving) {
        const speed = this.honey?.carrier === u.id ? C.haulSpeed : s.speed;
        const sp = speed * (u.buff > 0 ? 1.4 : 1) / HZ;
        vx = u.dx * sp; vy = u.dy * sp;
        if (u.dx || u.dy) { u.fx = u.dx; u.fy = u.dy; }
      }
      let px = 0, py = 0;
      this.near(u.x, u.y, 1.6, o => {
        if (o === u || o.dead || o.fly !== u.fly) return;
        const dx = u.x - o.x, dy = u.y - o.y, rr = s.r + UNITS[o.kind].r, d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) return;
        if (d2 < 0.0001) { px += ((u.id * 7) % 5 - 2) * 0.02; py += ((u.id * 3) % 5 - 2) * 0.02; return; }
        const d = Math.sqrt(d2), push = (rr - d) / rr * 0.12; px += dx / d * push; py += dy / d * push;
      });
      vx += px; vy += py;
      if (!vx && !vy) continue;
      let nx = u.x + vx, ny = u.y + vy;
      if (u.fly) { u.x = Math.min(this.W - 0.5, Math.max(0.5, nx)); u.y = Math.min(this.H - 0.5, Math.max(0.5, ny)); continue; }
      for (const h of this.hills) { if (!h) continue; const dx = nx - h.x, dy = ny - h.y, d2 = dx * dx + dy * dy; if (d2 < C.hillR * C.hillR && d2 > 0.0001) { const d = Math.sqrt(d2); nx = h.x + dx / d * C.hillR; ny = h.y + dy / d * C.hillR; } }
      if (this.blockedAt(nx, ny)) { if (!this.blockedAt(nx, u.y)) ny = u.y; else if (!this.blockedAt(u.x, ny)) nx = u.x; else { nx = u.x; ny = u.y; u.dx = 0; u.dy = 0; } }
      u.x = nx; u.y = ny;
    }

    // hills and thorn guards shoot
    for (const h of this.hills) {
      if (!h || h.hp <= 0) continue;
      if (h.cd > 0) { h.cd--; continue; }
      const found = [];
      this.near(h.x, h.y, C.hillRange, o => { if (o.team === h.team || o.dead) return; const dx = o.x - h.x, dy = o.y - h.y, d = dx * dx + dy * dy; if (d < C.hillRange * C.hillRange) found.push([d, o.id, o]); });
      if (found.length) {
        found.sort((a, b) => a[0] - b[0] || a[1] - b[1]); h.cd = Math.round(C.hillCd * HZ);
        for (const [d, , o] of found.slice(0, 2)) { const delay = Math.max(2, Math.round(Math.sqrt(d) / 1.2)); this.shots.push({ at: this.tick + delay, from: 0, team: h.team, to: o.id, dmg: C.hillDmg }); this.emit('shot', { x: h.x, y: h.y, tx: o.x, ty: o.y, team: h.team, ticks: delay, fly: o.fly, high: true }); }
      }
    }
    for (const st of this.stumps) {
      if (st.owner < 0) continue;
      if (this.tick - st.since < C.thornGrow * HZ) continue;
      if (st.cd > 0) { st.cd--; continue; }
      let best = null, bd = C.thornRange * C.thornRange;
      this.near(st.x, st.y, C.thornRange, o => { if (o.team === st.owner || o.dead) return; const dx = o.x - st.x, dy = o.y - st.y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = o; } });
      if (best) { st.cd = C.thornCd * HZ; const delay = Math.max(2, Math.round(Math.sqrt(bd) / 1.2)); this.shots.push({ at: this.tick + delay, from: 0, team: st.owner, to: best.id, dmg: C.thornDmg }); this.emit('shot', { x: st.x, y: st.y, tx: best.x, ty: best.y, team: st.owner, ticks: delay, fly: best.fly, high: true }); }
    }

    // shots land
    if (this.shots.length) {
      const keep = [];
      for (const sh of this.shots) {
        if (sh.at > this.tick) { keep.push(sh); continue; }
        const from = sh.from ? (this.byId.get(sh.from) ?? { kind: sh.kind, team: sh.team }) : null;
        if (sh.to < 0) { const h = this.hills[-sh.to - 1]; if (h && h.hp > 0) this.damage(from, h, sh.dmg, true); }
        else { const t = this.byId.get(sh.to); if (t && !t.dead) this.damage(from, t, sh.dmg, false); }
      }
      this.shots = keep;
    }

    if (this.honey) this.honeyStep();

    // the dead leave
    let anyDead = false; for (const u of this.units) if (u.dead) { anyDead = true; this.byId.delete(u.id); }
    if (anyDead) this.units = this.units.filter(u => !u.dead);

    // windfall: fruit drops in the middle, worth a fight
    if (this.tick >= this.windfallAt && !this.last) {
      this.windfallAt += C.windfallEvery * HZ; const spots = this.map.windfall, sp = spots[this.windfalls++ % spots.length];
      const feast = this.mut.has('feast') ? 2 : 1;
      this.piles.push({ i: this.piles.length, x: sp.x, y: sp.y, amount: C.windfallAmount * feast, max: C.windfallAmount * feast, kind: 'fruit', fresh: this.tick });
      this.emit('windfall', { x: sp.x, y: sp.y, pile: this.piles.length - 1 });
    }

    if (this.last) this.lastStand();

    // nightfall: after nine minutes the side holding less ground crumbles
    const secs = this.tick / HZ;
    if (!this.last && secs >= C.nightfall && sec) {
      if (secs === C.nightfall) this.emit('nightfall', {});
      const a = this.stumpsOf(0), b = this.stumpsOf(1), h0 = this.hills[0], h1 = this.hills[1];
      const rate = 12 + (secs - C.nightfall) * 0.25;
      const loser = a < b ? 0 : b < a ? 1 : (h0.hp / h0.maxHp <= h1.hp / h1.maxHp ? 0 : 1);
      this.hills[loser].hp -= rate; if (secs >= C.hardEnd) this.hills[loser].hp = 0;
    }

    // the end
    for (const h of this.hills) if (h && h.hp <= 0 && !this.over) {
      this.over = { winner: 1 - h.team, tick: this.tick, wave: this.wave };
      this.emit('over', { winner: 1 - h.team, x: h.x, y: h.y });
    }
  }

  dropSite(x, y) {
    // Some open tiles are isolated by water. Both hills share a component.
    const h = this.hills[0], f = this.field(this.cellOf(h.x, h.y));
    if (!this.blockedAt(x, y) && f[this.cellOf(x, y)] !== 65535) return { x, y };
    let p = null, best = Infinity;
    for (let i = 0; i < f.length; i++) {
      if (f[i] === 65535) continue;
      const cx = i % this.gw, px = (cx + 0.5) * CELL, py = ((i - cx) / this.gw + 0.5) * CELL;
      const dist = (x - px) ** 2 + (y - py) ** 2;
      if (dist < best) { p = { x: px, y: py }; best = dist; }
    }
    return p;
  }

  honeyStep() {
    const d = this.honey;
    if (d.strike?.at === this.tick) {
      const { team } = d.strike, h = this.hills[1 - team];
      const amount = Math.ceil(h.maxHp / 3);
      this.damage(null, h, amount, true);
      this.teams[team].stats.dealt += amount;
      // Breaking a chamber releases the defenders inside. Both sides see them,
      // and they count toward the normal population cap.
      const guard = this.teams[h.team];
      let guards = 0;
      for (const kind of ['soldier', 'spitter', 'soldier']) {
        if (h.hp <= 0 || this.popOf(h.team) >= this.popCap(h.team)) break;
        this.spawn(kind, h.team, guard.home.x + (guards++ - 1) * 1.4, guard.home.y, {
          state: guard.escort ? 'escort' : 'amove', tx: guard.rally.x, ty: guard.rally.y,
        });
      }
      this.emit('swarm', { team, x: h.x, y: h.y, amount, guards });
      d.strike = null;
    }
    if (this.tick < d.ready) return;
    if (this.tick === d.ready) this.emit('honey', { x: d.x, y: d.y });
    const u = this.byId.get(d.carrier);
    if (u) {
      if (u.dead) {
        // A wasp can die over water. Move the drop to a walkable bank.
        const p = this.dropSite(u.x, u.y);
        d.x = p.x; d.y = p.y; d.carrier = 0; d.ready = this.tick + HZ / 2;
        this.emit('drop', { team: u.team, ...p });
        return;
      }
      d.x = u.x; d.y = u.y;
      const h = this.hills[u.team];
      if ((h.x - d.x) ** 2 + (h.y - d.y) ** 2 > C.delivery ** 2) return;
      const stats = this.teams[u.team].stats;
      stats.honey++;
      d.strike = { team: u.team, at: this.tick + C.swarmFlight * HZ };
      this.emit('deliver', { team: u.team, x: d.x, y: d.y, n: stats.honey });
      const spots = this.map.windfall;
      const next = spots[++d.round % spots.length];
      d.x = next.x; d.y = next.y; d.ready = this.tick + C.respawn * HZ; d.carrier = 0; d.lastTeam = -1;
      return;
    }
    let best = null, dist = C.pickup ** 2;
    for (const ant of this.units) {
      if (ant.dead || ant.kind === 'worker' || ant.kind === 'gnat' || ant.state === 'move') continue;
      const r = (ant.x - d.x) ** 2 + (ant.y - d.y) ** 2;
      if (r < dist) { dist = r; best = ant; }
    }
    if (!best) return;
    const steal = d.lastTeam !== -1 && d.lastTeam !== best.team;
    if (steal) this.teams[best.team].stats.steals++;
    d.lastTeam = best.team; d.carrier = best.id; d.x = best.x; d.y = best.y;
    this.emit('lift', { team: best.team, x: d.x, y: d.y, id: best.id, steal });
  }

  workerStep(u, s, thinkNow) {
    const hill = this.hills[u.team]; if (!hill) return;
    // flee a little when bitten, toward home
    if (u.scared > this.tick && (hill.x - u.x) ** 2 + (hill.y - u.y) ** 2 > 6 ** 2) {
      u.work = 0; this.steer(u, hill.x, hill.y); u.moving = true; return;
    }
    if (u.carry > 0) {
      let hx = hill.x, hy = hill.y, bd = (hill.x - u.x) * (hill.x - u.x) + (hill.y - u.y) * (hill.y - u.y);
      for (const st of this.stumps) if (st.owner === u.team) { const d = (st.x - u.x) * (st.x - u.x) + (st.y - u.y) * (st.y - u.y); if (d < bd) { bd = d; hx = st.x; hy = st.y; } }
      if (bd < 5.4 * 5.4) { const t = this.teams[u.team]; t.food += u.carry; t.stats.gathered += u.carry; this.emit('deposit', { team: u.team, x: u.x, y: u.y, amount: u.carry }); u.carry = 0; }
      else { if (thinkNow || (!u.dx && !u.dy)) this.steer(u, hx, hy); u.moving = true; }
      return;
    }
    let p = u.pile >= 0 ? this.piles[u.pile] : null;
    if (!p || p.amount <= 0) {
      if (!thinkNow) return;
      let best = null, bs = 1e9;
      for (const q of this.piles) {
        if (q.amount <= 0) continue;
        const d = Math.sqrt((q.x - u.x) * (q.x - u.x) + (q.y - u.y) * (q.y - u.y)), home = Math.sqrt((q.x - hill.x) * (q.x - hill.x) + (q.y - hill.y) * (q.y - hill.y));
        const score = d + home * 0.8; if (score < bs) { bs = score; best = q; }
      }
      if (!best) { u.state = 'idle'; u.tx = u.x; u.ty = u.y; return; }
      u.pile = best.i; p = best; u.work = 0;
    }
    const dx = p.x - u.x, dy = p.y - u.y, d2 = dx * dx + dy * dy;
    if (d2 > 2.2 * 2.2) { if (thinkNow || (!u.dx && !u.dy)) this.steer(u, p.x, p.y); u.moving = true; u.work = 0; return; }
    u.dx = 0; u.dy = 0; const l = Math.sqrt(d2) || 1; u.fx = dx / l; u.fy = dy / l;
    if (++u.work >= C.harvestTicks) {
      const take = Math.min(C.carry * (this.mut.has('feast') ? 2 : 1), p.amount); p.amount -= take; u.carry = take; u.work = 0;
      if (p.amount <= 0) this.emit('pileEmpty', { pile: p.i, x: p.x, y: p.y });
    }
  }

  // Last Stand: raids from the edges, each one bigger, until the hill falls
  lastStand() {
    if (this.tick < this.waveAt) return;
    this.wave++; this.waveAt = this.tick + Math.max(22, 34 - this.wave) * HZ;
    let budget = 150 + this.wave * 95 + this.wave * this.wave * 6;
    const kinds = this.wave < 3 ? ['soldier'] : this.wave < 5 ? ['soldier', 'spitter'] : this.wave < 8 ? ['soldier', 'spitter', 'wasp', 'soldier'] : ['soldier', 'spitter', 'wasp', 'beetle'];
    const edges = this.map.edges, e = edges[Math.floor(this.rand() * edges.length)], hill = this.hills[0];
    let i = 0;
    while (budget > 0 && i < 60) {
      const kind = kinds[Math.floor(this.rand() * kinds.length)]; budget -= UNITS[kind].cost;
      this.spawn(kind, 1, e.x + (this.rand() - 0.5) * 8, e.y + (this.rand() - 0.5) * 8, { state: 'amove', tx: hill.x, ty: hill.y }); i++;
    }
    this.emit('wave', { wave: this.wave, x: e.x, y: e.y, n: i });
  }

  // a cheap state fingerprint: two runs of one seed and command list must agree
  digest() {
    let h = 2166136261 >>> 0; const mix = v => { h ^= (v * 1000 | 0); h = Math.imul(h, 16777619) >>> 0; };
    mix(this.tick); for (const t of this.teams) mix(t.food); for (const hl of this.hills) if (hl) mix(hl.hp);
    if (this.honey) {
      const d = this.honey;
      for (const v of [d.x, d.y, d.carrier, d.lastTeam, d.ready, d.round, d.strike?.at ?? 0]) mix(v);
      for (const t of this.teams) { mix(t.stats.honey); mix(t.stats.steals); }
    }
    for (const u of this.units) { mix(u.id); mix(u.x); mix(u.y); mix(u.hp); }
    return h;
  }
}
