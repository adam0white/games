// Body Defence: the gut-lining rung, as a pure seeded simulation. No window, no clock, no Math.random: it runs the same
// in the page and in Node (bots.mjs, check.mjs). The page calls step() at a fixed rate and draws the state.
//
// Inputs are only what a player can do (act):
//   { t: 'open', n, kind }   open a pool of kind 'eat' | 'rush' | 'mark' at niche n
//   { t: 'grow', n }         grow the pool at niche n (two times at most)
//   { t: 'signal', n }       cytokine signal at the pool at niche n (from wave 3, once every 20 s per pool)
//   { t: 'aim', x, y }       where the collector drifts
//   { t: 'call' }            between waves: call the next wave now, for a little protein (more the earlier)
// The whole state is plain JSON (the random source is a number in it), so a save is the state itself.
import { gradient } from '../kit/curve.js';
import { share } from '../kit/econ.js';
import { follow } from '../kit/feel.js';

export const SAVE_KEY = 'defence:run:v1';
export const SAVE_VERSION = 1;
export const DT = 0.05;                 // seconds per tick
export const TPS = 20;                  // ticks per second
export const WORLD = { w: 360, h: 600 };
export const HOME = { x: 180, y: 548, r: 26 };
export const VITALITY = 22;
export const START_PROTEIN = 6;
export const FIRST_WAVE_AT = 15;        // seconds after the run begins
export const CALM = 14;                 // seconds between waves
export const SIGNAL_FROM = 3;           // the wave from which signalling is offered (1-based)

// Two paths from the gaps in the lining to the vessel. They pass close in the middle.
export const LANES = [
  [[90, 30], [90, 150], [42, 222], [58, 320], [150, 378], [122, 470], [104, 610]],
  [[270, 30], [270, 150], [318, 222], [302, 320], [210, 378], [238, 470], [256, 610]],
];
// Fixed spots where a pool can open. Big targets on purpose.
export const NICHES = [
  [152, 176], [208, 176], [112, 292], [248, 292], [180, 322], [180, 430], [52, 446], [308, 446],
];
export const NICHE_R = 26;
// Tissue cells: they feed protein while healthy; a virus can take one.
export const HOSTS = [[120, 230, 0], [240, 230, 1], [84, 410, 0], [276, 410, 1]];

export const KINDS = ['eat', 'rush', 'mark'];
export const COST = { eat: 5, rush: 4, mark: 5 };
export const GROW = [6, 9];             // the first and second growth
export const RANGE = [72, 90, 108];     // by level
const EAT = { cap: [1, 1, 2], speed: 36, dps: 7, rest: 2, regen: 8, cleanse: 3 };
const RUSH = { cap: [3, 4, 6], speed: 112, burst: 22, regen: [3.6, 2.8, 2.0], vsFungus: 0.3 };
const MARK = { every: [1.3, 1.0, 0.8], speed: 150, hit: 3, tag: 3, slow: 0.5, amp: 1.5 };
const HOT = { r: 100, secs: 12, cd: 20, rate: 2.0, move: 1.5, hold: 0.6, burn: 0.045 };
export const SIGNAL = HOT;
const GATHER = 40;                      // the collector picks up drops this near its resting spot by itself
const DROP_LIFE = 30, CARRY = 3, COLLECTOR_RATE = 1.6, COLLECTOR_TOP = 50;
const FUNGUS_DRAG = 0.5;               // a held fungus moves at this share of its speed
const HOST_EVERY = 16, INCUBATE = 7, SHED_EVERY = 6, SHEDS = 5, SCAR = 2;

// Pathogen kinds: health, speed, radius, cost on reaching the vessel, protein dropped when cleared.
export const FOES = {
  bac: { hp: 30, speed: 22, r: 9, leak: 1, drop: 1 },
  vir: { hp: 6, speed: 32, r: 4.5, leak: 1, drop: 0 },
  fun: { hp: 220, speed: 10, r: 19, leak: 3, drop: 4 },
};

// One gradient for every scalar difficulty touches (principles §1): pathogen health and speed by wave (0-based).
export const GRADE = gradient({ half: 2 }, {
  hp: { start: 1, limit: 2.4, rate: 1, hard: [1, 2.6] },
  speed: { start: 1, limit: 1.3, rate: 1, hard: [1, 1.4] },
});

// The eight waves. Each group: kind, count, lane (0, 1, or 2 for alternating), gap in seconds, start offset, health factor.
export const WAVES = [
  [['bac', 6, 0, 2.6, 0, 0.4]],          // 0.4 health: any first pick holds it alone
  [['bac', 10, 2, 1.8, 0]],
  [['vir', 6, 1, 1.6, 0], ['bac', 5, 0, 2.4, 2]],
  [['bac', 16, 2, 1.1, 0], ['bac', 5, 2, 3, 6, 1.7]],
  [['vir', 12, 2, 1.0, 0], ['bac', 8, 2, 1.8, 3]],
  [['bac', 24, 2, 0.75, 0], ['vir', 6, 2, 1.5, 6]],
  [['fun', 1, 0, 1, 2], ['bac', 12, 2, 1.1, 0], ['vir', 8, 1, 1.2, 8]],
  [['fun', 2, 2, 9, 0], ['bac', 22, 2, 0.85, 1], ['vir', 12, 2, 1.0, 5]],
];

// ---------------------------------------------------------------- randomness
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function rand(s) { s.r = (s.r + 0x6d2b79f5) >>> 0; let t = s.r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

// ---------------------------------------------------------------- geometry
const PATH = LANES.map(pts => { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, cum, len: cum.at(-1) }; });
export const laneLength = lane => PATH[lane].len;
export function at(lane, d) {
  const { pts, cum } = PATH[lane];
  let i = 1; while (i < pts.length - 1 && cum[i] < d) i++;
  const u = Math.max(0, Math.min(1, (d - cum[i - 1]) / (cum[i] - cum[i - 1])));
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u];
}
function nearestD(lane, x, y) { let best = 0, bd = Infinity; for (let d = 0; d <= PATH[lane].len; d += 4) { const [px, py] = at(lane, d); const q = (px - x) ** 2 + (py - y) ** 2; if (q < bd) { bd = q; best = d; } } return best; }
const HOST_D = HOSTS.map(([x, y, lane]) => nearestD(lane, x, y));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------------------------------------------------------------- a new run
export function newRun(seed = 1, opts = {}) {
  return {
    v: SAVE_VERSION, seed, r: (seed * 2654435761) >>> 0, opts: { ...opts }, tick: 0, id: 1,
    phase: 'calm', wave: 0, next: FIRST_WAVE_AT * TPS, queue: [],
    vit: VITALITY, prot: START_PROTEIN,
    pools: NICHES.map(() => null),
    cells: [], foes: [], puffs: [], drops: [],
    hosts: HOSTS.map(([x, y, lane], i) => ({ x, y, lane, inf: 0, timer: HOST_EVERY * TPS * (0.4 + 0.15 * i), shed: 0, cleanse: 0 })),
    col: { x: HOME.x, y: HOME.y - 30, ax: HOME.x, ay: HOME.y - 30, carry: 0 },
    mem: { bac: 0, vir: 0, fun: 0 },
    stats: { gathered: 0, spent: 0, bound: 0, leaks: 0, burned: 0, signals: 0, infectedSecs: 0, leakBy: { bac: 0, vir: 0, fun: 0 }, scars: 0, called: 0, cleansed: 0, cleared: 0, opened: 0, grown: 0, firstOpen: null, waveAt: [] },
    ev: [],
  };
}
export const done = s => s.phase === 'won' || s.phase === 'lost';

// ---------------------------------------------------------------- inputs
export function canOpen(s, n, kind) { return !done(s) && n >= 0 && n < NICHES.length && !s.pools[n] && KINDS.includes(kind) && s.prot >= COST[kind]; }
export function canGrow(s, n) { const p = s.pools[n]; return !done(s) && !!p && p.lv < 2 && s.prot >= GROW[p.lv]; }
export const callBonus = s => Math.min(3, Math.floor((s.next - s.tick) / TPS / 4));
export function canCall(s) { return !done(s) && s.phase === 'calm' && s.wave > 0 && s.wave < WAVES.length; }
export function signalOpen(s) { return s.wave >= SIGNAL_FROM; }
export function canSignal(s, n) { const p = s.pools[n]; return !done(s) && !!p && signalOpen(s) && s.tick >= p.cd; }
export function act(s, a) {
  if (done(s)) return false;
  if (a.t === 'aim') { s.col.ax = Math.max(8, Math.min(WORLD.w - 8, +a.x)); s.col.ay = Math.max(40, Math.min(WORLD.h - 8, +a.y)); return true; }
  if (a.t === 'call') {
    if (!canCall(s)) return false;
    const bonus = Math.max(0, callBonus(s)); s.prot += bonus; s.next = s.tick; s.stats.called = (s.stats.called ?? 0) + 1;
    s.ev.push({ e: 'call', bonus });
    return true;
  }
  if (a.t === 'open') {
    if (!canOpen(s, a.n, a.kind)) { s.ev.push({ e: 'refuse', n: a.n, why: s.pools[a.n] ? 'taken' : 'protein' }); return false; }
    s.prot -= COST[a.kind]; s.stats.spent += COST[a.kind]; s.stats.opened++;
    if (s.stats.firstOpen === null) s.stats.firstOpen = s.tick;
    const [x, y] = NICHES[a.n];
    const hot = Math.max(0, ...zonesNow(s).filter(z => Math.hypot(z.x - x, z.y - y) <= HOT.r).map(z => z.until));
    s.pools[a.n] = { kind: a.kind, lv: 0, x, y, regen: 0, fire: 0, hot, cd: 0 };
    if (a.kind === 'eat') addCell(s, a.n, 'eat');
    if (a.kind === 'rush') for (let i = 0; i < 2; i++) addCell(s, a.n, 'rush');
    s.ev.push({ e: 'open', n: a.n, kind: a.kind });
    return true;
  }
  if (a.t === 'grow') {
    if (!canGrow(s, a.n)) { s.ev.push({ e: 'refuse', n: a.n, why: s.pools[a.n]?.lv >= 2 ? 'full' : 'protein' }); return false; }
    const p = s.pools[a.n]; s.prot -= GROW[p.lv]; s.stats.spent += GROW[p.lv]; p.lv++; s.stats.grown++;
    if (p.kind === 'eat' && count(s, a.n) < EAT.cap[p.lv]) addCell(s, a.n, 'eat');
    s.ev.push({ e: 'grow', n: a.n, lv: p.lv });
    return true;
  }
  if (a.t === 'signal') {
    if (!canSignal(s, a.n)) { s.ev.push({ e: 'refuse', n: a.n, why: 'signal' }); return false; }
    const src = s.pools[a.n]; src.cd = s.tick + HOT.cd * TPS; s.stats.signals++;
    for (const p of s.pools) if (p && Math.hypot(p.x - src.x, p.y - src.y) <= HOT.r) p.hot = s.tick + HOT.secs * TPS;
    s.zones = (s.zones ?? []).filter(z => z.until > s.tick);
    s.zones.push({ x: src.x, y: src.y, until: s.tick + HOT.secs * TPS, n: a.n });
    s.ev.push({ e: 'signal', n: a.n });
    return true;
  }
  return false;
}
function addCell(s, n, kind) { const p = s.pools[n]; s.cells.push({ id: s.id++, kind, n, x: p.x + (rand(s) - 0.5) * 10, y: p.y + (rand(s) - 0.5) * 10, tgt: null, hold: 0 }); }
const count = (s, n) => s.cells.reduce((k, c) => k + (c.n === n), 0);
export const zonesNow = s => (s.zones ?? []).filter(z => z.until > s.tick);
const hotAt = (s, n) => { const p = s.pools[n]; return !!p && p.hot > s.tick; };
const inZone = (s, x, y) => zonesNow(s).some(z => Math.hypot(z.x - x, z.y - y) <= HOT.r);

// Damage against a kind, after memory: 1 + 0.6 × share(kills, 8) = 1 + 0.6 × kills / (kills + 8).
export const memoryOf = (s, kind) => s.opts.noMemory ? 1 : 1 + 0.6 * share(s.mem[kind], 8);
function hurt(s, f, amount) {
  f.hp -= amount * memoryOf(s, f.k) * (f.tag > s.tick ? MARK.amp : 1);
  if (f.hp <= 0 && !f.dead) {
    f.dead = true; s.mem[f.k]++; s.stats.cleared++;
    for (let i = 0; i < FOES[f.k].drop; i++) s.drops.push({ id: s.id++, x: f.x + (rand(s) - 0.5) * 16 * (i > 0), y: f.y + (rand(s) - 0.5) * 16 * (i > 0), age: 0 });
    s.ev.push({ e: 'clear', k: f.k, x: f.x, y: f.y });
  }
}
export const foeRadius = f => FOES[f.k].r * Math.max(0.42, Math.sqrt(Math.max(0, f.hp) / f.max));

// ---------------------------------------------------------------- one tick
export function step(s) {
  if (done(s)) return;
  s.tick++;
  waves(s);
  const finalWaveCleared = s.phase === 'wave' && s.wave >= WAVES.length && !s.queue.length && !s.foes.length;
  hosts(s);
  foes(s);
  cells(s);
  puffs(s);
  collector(s);
  // inflammation: each burning zone costs tissue
  const zs = zonesNow(s);
  if (zs.length && !s.opts.noInflame) { const burn = HOT.burn * DT * zs.length; s.vit -= burn; s.stats.burned += burn; }
  s.foes = s.foes.filter(f => !f.dead && !f.gone);
  s.drops = s.drops.filter(d => d.age < DROP_LIFE * TPS);
  if (s.vit <= 0) { s.vit = 0; s.phase = 'lost'; s.ev.push({ e: 'lost', wave: s.wave }); }
  else if (finalWaveCleared && !s.foes.length) {
    s.phase = 'won'; s.ev.push({ e: 'won' });
  }
}
export function runFor(s, seconds) { for (let i = 0; i < seconds * TPS && !done(s); i++) step(s); }

function waves(s) {
  if (s.phase === 'calm' && s.tick >= s.next) {
    const w = WAVES[s.wave], g = GRADE.at(s.wave, { pace: 1 });
    s.queue = [];
    for (const [k, n, lane, gap, off, hpf = 1] of w) for (let i = 0; i < n; i++) {
      const jitter = (rand(s) - 0.5) * gap * 0.4;
      s.queue.push({ at: s.tick + Math.round((off + i * gap + jitter + 0.5) * TPS), k, lane: lane === 2 ? (i + (rand(s) < 0.15)) % 2 : lane, hp: FOES[k].hp * g.hp * hpf, speed: FOES[k].speed * g.speed });
    }
    s.queue.sort((a, b) => a.at - b.at);
    s.phase = 'wave'; s.wave++; s.stats.waveAt.push(s.tick);
    s.ev.push({ e: 'wave', wave: s.wave });
  }
  if (s.phase === 'wave') {
    while (s.queue.length && s.queue[0].at <= s.tick) { const q = s.queue.shift(); spawn(s, q.k, q.lane, 0, q.hp, q.speed); }
    if (s.wave < WAVES.length && !s.queue.length && !s.foes.length) {
      s.phase = 'calm'; s.next = s.tick + CALM * TPS; s.ev.push({ e: 'calm', wave: s.wave });
    }
  }
}
// For checks: a pathogen of kind k at distance d along a lane, at base health and speed.
export const spawnFoe = (s, k, lane, d) => spawn(s, k, lane, d, FOES[k].hp, FOES[k].speed);
function spawn(s, k, lane, d, hp, speed) {
  const [x, y] = at(lane, d);
  s.foes.push({ id: s.id++, k, lane, d, x, y, hp, max: hp, speed, tag: 0, held: 0, seen: s.mem[k] > 0 });
}

function hosts(s) {
  for (const [i, h] of s.hosts.entries()) {
    if (!h.inf) {
      if (--h.timer <= 0) { h.timer = HOST_EVERY * TPS; s.drops.push({ id: s.id++, x: h.x + (rand(s) - 0.5) * 20, y: h.y + 16, age: 0 }); s.ev.push({ e: 'feed', h: i }); }
      continue;
    }
    s.stats.infectedSecs += DT; // a taken or scarred cell: lost cell-seconds
    if (h.inf === 3) continue; // scarred: lost for this run
    if (h.inf === 1 && --h.shed <= 0) { h.inf = 2; h.shed = 0; h.sheds = 0; s.ev.push({ e: 'burst', h: i }); }
    if (h.inf === 2 && --h.shed <= 0) {
      if (h.sheds >= SHEDS) { h.inf = 3; h.cleanse = 0; s.vit -= SCAR; s.stats.scars = (s.stats.scars ?? 0) + 1; s.ev.push({ e: 'scar', h: i }); continue; }
      h.shed = SHED_EVERY * TPS; h.sheds++;
      const g = GRADE.at(Math.max(0, s.wave - 1));
      spawn(s, 'vir', h.lane, HOST_D[i] + 8, FOES.vir.hp * g.hp, FOES.vir.speed * g.speed);
      s.ev.push({ e: 'shed', h: i });
    }
  }
}

function foes(s) {
  const zs = zonesNow(s);
  for (const f of s.foes) {
    if (f.dead) continue;
    // held in an eater's grip: small pathogens stop; the fungus drags the eater along at half speed
    if (f.held && f.k !== 'fun') continue;
    // swelling in a hot zone holds pathogens back as well as your collector
    const slow = (f.held ? FUNGUS_DRAG : 1) * (f.tag > s.tick ? MARK.slow : 1) * (zs.length && zs.some(z => Math.hypot(z.x - f.x, z.y - f.y) <= HOT.r) ? HOT.hold : 1);
    f.d += f.speed * slow * DT;
    [f.x, f.y] = at(f.lane, f.d);
    if (f.k === 'vir') {
      for (const [i, h] of s.hosts.entries()) if (!h.inf && h.lane === f.lane && Math.abs(f.d - HOST_D[i]) < 6) {
        h.inf = 1; h.shed = INCUBATE * TPS; f.gone = true; s.ev.push({ e: 'infect', h: i }); break;
      }
    }
    if (!f.gone && f.d >= PATH[f.lane].len) { f.gone = true; s.vit -= FOES[f.k].leak; s.stats.leaks += FOES[f.k].leak; s.stats.leakBy ??= {}; s.stats.leakBy[f.k] = (s.stats.leakBy[f.k] ?? 0) + FOES[f.k].leak; s.ev.push({ e: 'leak', k: f.k, lane: f.lane }); }
  }
}

function targetsIn(s, p, range) { return s.foes.filter(f => !f.dead && !f.gone && Math.hypot(f.x - p.x, f.y - p.y) <= range); }
// Free virus particles are too small for eaters and rushers to catch: only the markers' antibodies neutralise them.
const catchable = f => f.k !== 'vir';
function cells(s) {
  for (const [n, p] of s.pools.entries()) {
    if (!p) continue;
    const hot = hotAt(s, n), rate = hot ? HOT.rate : 1, range = RANGE[p.lv];
    if (p.kind === 'rush') {
      if (count(s, n) < RUSH.cap[p.lv]) { p.regen += DT * rate; if (p.regen >= RUSH.regen[p.lv]) { p.regen = 0; addCell(s, n, 'rush'); s.ev.push({ e: 'regrow', n }); } }
      else p.regen = 0;
    }
    if (p.kind === 'eat' && count(s, n) < EAT.cap[p.lv]) { p.regen += DT; if (p.regen >= EAT.regen) { p.regen = 0; addCell(s, n, 'eat'); } }
    if (p.kind === 'mark') {
      p.fire -= DT * rate;
      if (p.fire <= 0) {
        const ts = targetsIn(s, p, range);
        if (ts.length) {
          // the unmarked one furthest along, else the one furthest along
          ts.sort((a, b) => ((b.tag > s.tick ? 0 : 1000) + b.d / 1000) - ((a.tag > s.tick ? 0 : 1000) + a.d / 1000) || b.d - a.d);
          s.puffs.push({ x: p.x, y: p.y, to: ts[0].id, life: 3 * TPS, n });
          p.fire = MARK.every[p.lv]; s.ev.push({ e: 'puff', n });
        } else p.fire = 0;
      }
    }
  }
  const byId = new Map(s.foes.map(f => [f.id, f]));
  const near = new Map(), nearOf = (n, p, range) => { if (!near.has(n)) near.set(n, targetsIn(s, p, range)); return near.get(n).filter(f => !f.dead); };
  const claimed = new Set(); for (const c of s.cells) if (c.kind === 'rush' && c.tgt) claimed.add(c.tgt);
  for (const c of s.cells) {
    if (c.spent) continue;
    const p = s.pools[c.n], hot = hotAt(s, c.n), range = RANGE[p.lv];
    let tgt = c.tgt && byId.get(c.tgt);
    if (tgt && (tgt.dead || tgt.gone || Math.hypot(tgt.x - p.x, tgt.y - p.y) > range * 1.3)) { if (tgt.held === c.id) tgt.held = 0; tgt = null; c.tgt = null; }
    if (c.kind === 'rush') {
      if (!tgt) { const ts = nearOf(c.n, p, range).filter(f => catchable(f) && !(claimed.has(f.id) && f.hp <= RUSH.burst)); ts.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y)); tgt = ts[0]; c.tgt = tgt?.id ?? null; if (tgt) claimed.add(tgt.id); }
      const sp = RUSH.speed * (hot ? HOT.move : 1);
      if (tgt) {
        if (moveTo(c, tgt.x, tgt.y, sp) <= foeRadius(tgt) + 3) {
          hurt(s, tgt, RUSH.burst * (tgt.k === 'fun' ? RUSH.vsFungus : 1));
          if (!s.opts.noBind) { c.spent = true; s.stats.bound++; }
          else c.tgt = null;
          s.ev.push({ e: 'bind', n: c.n, x: c.x, y: c.y });
        }
      } else home(c, p, sp);
    } else if (c.kind === 'eat') {
      const sp = EAT.speed * (hot ? HOT.move : 1), rate = hot ? HOT.rate : 1;
      if (tgt?.held && tgt.held !== c.id) { tgt = null; c.tgt = null; c.hold = 0; }
      // an infected tissue cell in range is cleaned when nothing walks nearer
      if (c.host != null && !(s.hosts[c.host].inf === 1 || s.hosts[c.host].inf === 2)) c.host = null;
      const resting = (c.rest ?? 0) > s.tick;
      if (!tgt && c.host == null && !resting) {
        const ts = nearOf(c.n, p, range).filter(f => catchable(f) && (!f.held || f.held === c.id));
        ts.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
        tgt = ts[0]; c.tgt = tgt?.id ?? null;
        if (!tgt) { const hi = s.hosts.findIndex(h => (h.inf === 1 || h.inf === 2) && Math.hypot(h.x - p.x, h.y - p.y) <= range + 10 && !s.cells.some(o => o !== c && o.host === s.hosts.indexOf(h))); if (hi >= 0) c.host = hi; }
      }
      if (tgt) {
        if (moveTo(c, tgt.x, tgt.y, sp) <= foeRadius(tgt) + 8) { tgt.held = c.id; c.hold = 1; hurt(s, tgt, EAT.dps * rate * DT); if (tgt.dead) { c.tgt = null; c.hold = 0; c.rest = s.tick + Math.round(EAT.rest / rate * TPS); } }
      } else if (c.host != null) {
        const h = s.hosts[c.host];
        if (moveTo(c, h.x, h.y, sp) <= 12) {
          h.cleanse += DT * rate;
          if (h.cleanse >= EAT.cleanse) { h.inf = 0; h.cleanse = 0; h.timer = HOST_EVERY * TPS; s.stats.cleansed++; s.drops.push({ id: s.id++, x: h.x, y: h.y + 14, age: 0 }); s.ev.push({ e: 'cleanse', h: c.host }); c.host = null; }
        }
      } else { c.hold = 0; home(c, p, sp); }
    }
  }
  s.cells = s.cells.filter(c => !c.spent);
}
function moveTo(c, x, y, sp) {
  const dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy), stepLen = sp * DT;
  if (d > stepLen) { c.x += dx / d * stepLen; c.y += dy / d * stepLen; return d - stepLen; }
  c.x = x; c.y = y; return 0;
}
function home(c, p, sp) { const k = c.id % 6, a = k / 6 * Math.PI * 2; moveTo(c, p.x + Math.cos(a) * 9, p.y + Math.sin(a) * 9, sp * 0.6); }

function puffs(s) {
  const byId = new Map(s.foes.map(f => [f.id, f]));
  for (const q of s.puffs) {
    const f = byId.get(q.to);
    if (!f || f.dead || f.gone) { q.life = 0; continue; }
    const hot = hotAt(s, q.n);
    const dx = f.x - q.x, dy = f.y - q.y, d = Math.hypot(dx, dy), sp = MARK.speed * (hot ? HOT.move : 1) * DT;
    if (d <= sp + foeRadius(f)) {
      f.tag = s.tick + MARK.tag * TPS;
      hurt(s, f, f.k === 'vir' ? f.max * 2 : MARK.hit);
      q.life = 0; s.ev.push({ e: 'mark', x: f.x, y: f.y });
    } else { q.x += dx / d * sp; q.y += dy / d * sp; q.life--; }
  }
  s.puffs = s.puffs.filter(q => q.life > 0);
}

function collector(s) {
  const c = s.col, slow = inZone(s, c.x, c.y) && !s.opts.noInflame ? 0.5 : 1;
  // Where it heads: home on its own once full; else a drop within GATHER of the spot you set, while it is near that
  // spot; else the spot. So a player sets a resting spot now and then instead of steering every second.
  let tx = c.ax, ty = c.ay;
  if (c.carry >= CARRY) { tx = HOME.x; ty = HOME.y; }
  else if (Math.hypot(c.x - c.ax, c.y - c.ay) <= GATHER + 12) {
    let bd = Infinity;
    for (const d0 of s.drops) { if (d0.age >= DROP_LIFE * TPS) continue; const da = Math.hypot(d0.x - c.ax, d0.y - c.ay); if (da <= GATHER) { const dc = Math.hypot(d0.x - c.x, d0.y - c.y); if (dc < bd) { bd = dc; tx = d0.x; ty = d0.y; } } }
  }
  c.auto = tx !== c.ax || ty !== c.ay;
  // It drifts after the target (kit/feel.js follow), never faster than its top speed.
  const nx = follow(c.x, tx, DT, COLLECTOR_RATE), ny = follow(c.y, ty, DT, COLLECTOR_RATE);
  let dx = nx - c.x, dy = ny - c.y; const d = Math.hypot(dx, dy), top = COLLECTOR_TOP * slow * DT;
  if (d > top) { dx *= top / d; dy *= top / d; }
  c.x += dx; c.y += dy;
  for (const d0 of s.drops) {
    d0.age++;
    if (c.carry < CARRY && Math.hypot(d0.x - c.x, d0.y - c.y) <= 16) { d0.age = Infinity; c.carry++; s.ev.push({ e: 'pick', carry: c.carry }); }
  }
  if (c.carry && Math.hypot(c.x - HOME.x, c.y - HOME.y) <= HOME.r) { s.prot += c.carry; s.stats.gathered += c.carry; s.ev.push({ e: 'unload', n: c.carry }); c.carry = 0; }
}
export const COLLECTOR = { rate: COLLECTOR_RATE, top: COLLECTOR_TOP, carry: CARRY, dropLife: DROP_LIFE, gather: GATHER };

// ---------------------------------------------------------------- results and saves
export function result(s) {
  return {
    won: s.phase === 'won', lost: s.phase === 'lost', wave: s.wave, kept: Math.max(0, s.vit) / VITALITY,
    seconds: s.tick / TPS, gathered: s.stats.gathered, spent: s.stats.spent, bound: s.stats.bound, burned: s.stats.burned,
    signals: s.stats.signals, leaks: s.stats.leaks, infectedSecs: s.stats.infectedSecs, cleansed: s.stats.cleansed,
    leakBy: { bac: 0, vir: 0, fun: 0, ...s.stats.leakBy }, scars: s.stats.scars ?? 0,
    learned: Object.entries(s.mem).filter(([, v]) => v > 0).map(([k]) => k), mem: { ...s.mem },
  };
}
export function toSave(s) { const { ev, ...rest } = s; return JSON.parse(JSON.stringify({ ...rest, ev: [] }, (k, v) => v === Infinity ? 1e9 : v)); }
export function fromSave(o) {
  const obj = x => !!x && typeof x === 'object' && !Array.isArray(x), num = x => typeof x === 'number' && Number.isFinite(x);
  if (!obj(o) || o.v !== SAVE_VERSION || !num(o.tick) || !num(o.vit) || !num(o.prot) || !num(o.wave) || !num(o.next) || !num(o.r)) return null;
  if (!Array.isArray(o.pools) || o.pools.length !== NICHES.length || !o.pools.every(p => p === null || (obj(p) && KINDS.includes(p.kind) && num(p.lv)))) return null;
  if (!Array.isArray(o.hosts) || o.hosts.length !== HOSTS.length || !o.hosts.every(obj)) return null;
  if (!['foes', 'cells', 'puffs', 'drops', 'queue'].every(k => Array.isArray(o[k]))) return null;
  if (!obj(o.col) || !num(o.col.x) || !num(o.col.y) || !obj(o.mem) || !obj(o.stats) || !obj(o.opts)) return null;
  if (!['calm', 'wave', 'won', 'lost'].includes(o.phase)) return null;
  const { x, y, ax, ay } = o.col;
  return { ...o, col: { ...o.col, ax: num(ax) ? ax : x, ay: num(ay) ? ay : y }, ev: [] };
}
