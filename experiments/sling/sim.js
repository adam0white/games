// Seed Sling's rules. World units are pixels in a 360 x 560 garden, y down.
// All motion uses one fixed tick. No browser state, no Math.random, no clock: the caller steps it.
// The page, the bots and the solver all run this file, so a route the solver finds is a route a player can throw.
import { grade, toward } from '../kit/curve.js';
import { RAW } from './levels.js';

export const DT = 1 / 60;
export const WIDTH = 360, HEIGHT = 560, LEVELS = RAW.length;
export const GRAVITY = 650, GAIN = 5.2, MAX_PULL = 100, RADIUS = 4, BIRD_R = 11, BURST_GAP = 9;
// Seed kinds. g scales gravity, w scales how hard the wind pushes, gain scales launch speed.
// d dandelion: the plain seed. a acorn: heavy, ignores wind, breaks twig fences, clears thistles, birds leave it.
// p puff: light, floats about half as high again as a dandelion, falls slowly, and the wind shoves it.
export const KINDS = { d: { g: 1, w: 1, gain: 1 }, a: { g: 1, w: 0, gain: 0.86 }, p: { g: 0.4, w: 2.2, gain: 0.8 } };
export const KIND_IDS = ['d', 'a', 'p'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---- The one difficulty gradient (kit/curve.js). progress is the garden's index; every scalar is rounded so two
// engines that differ in the last bit of exp/log1p still build the same garden.
// Floors, in human units: a patch is never narrower than 30 world units (about a thumb pad on a 360-wide phone),
// a garden always carries at least 2 spare seeds, a bird never crosses in under 2.5 s (150 ticks one way is half its
// period of 300), a gust never pushes harder than 64 units/s^2 (a tenth of gravity), and the aim arc never shows
// less than 0.6 s of flight (9 dots, 4 ticks apart).
export const HALF = 6;
export function tune(progress) {
  const D = grade(progress, HALF);
  return {
    D: Math.round(D * 1000) / 1000,
    width: Math.round(toward(1, 0.6, D) * 100) / 100,
    spare: Math.max(2, Math.round(toward(3.4, 2, D))),
    wind: Math.round(toward(16, 64, D)),
    bird: Math.max(300, Math.round(toward(520, 300, D) / 20) * 20),
    dots: Math.max(9, Math.round(toward(46, 9, D))),
  };
}

// ---- Gardens. levels.js holds the hand-made layouts; this turns one into the garden the rules run.
export function build(raw, progress, id) {
  const T = tune(progress);
  const st = raw.start || [20, 510, 95];
  const platforms = [{ x: st[0], y: st[1], w: st[2], type: 'soil', target: false }];
  const fit = (x, y, w) => { const nw = Math.max(30, Math.round(w * T.width)); return { x: Math.round(x + (w - nw) / 2), y, w: nw }; };
  for (const [x, y, w] of raw.soil || []) platforms.push({ ...fit(x, y, w), type: 'soil', target: true });
  for (const [x, y, w, r] of raw.pods || []) platforms.push({ ...fit(x, y, w), type: 'soil', target: true, pod: r });
  for (const type of ['rock', 'water', 'thorn', 'lily']) for (const [x, y, w] of raw[type] || []) platforms.push({ x, y, w, type, target: false });
  let thistle = null;
  if (raw.thistle) {
    const [x, y, reach] = raw.thistle;
    thistle = { platform: platforms.length, x, y, reach };
    platforms.push({ x: x - 24, y, w: 48, type: 'soil', target: false, root: true });
  }
  const special = (raw.a || 0) + (raw.p || 0);
  const par = raw.par || platforms.filter(p => p.target).length;
  return {
    id, key: raw.k, idea: raw.idea || '', progress, platforms, thistle, par,
    walls: (raw.walls || []).map(([x, y, h, twig]) => ({ x, y, h, twig: !!twig })),
    bees: (raw.bees || []).map(([x, y, vx, vy]) => ({ x, y, r: 16, vx, vy })),
    birds: (raw.birds || []).map(([x0, x1, y, phase]) => ({ x0, x1, y, period: T.bird, phase: phase || 0 })),
    wind: raw.wind ? Math.round(T.wind * raw.wind) : 0, windPeriod: 240,
    start: { x: st[0] + st[2] / 2 - 2, y: st[1] },
    pouch: { d: Math.max(0, par - special) + T.spare + (raw.more || 0), a: raw.a || 0, p: raw.p || 0 },
    dots: T.dots, daily: null,
  };
}
export function level(index = 0) {
  index = clamp(Math.floor(Number(index) || 0), 0, LEVELS - 1);
  return build(RAW[index], index, index);
}

export function windAt(l, tick) {
  return (l.wind || 0) * Math.sin(2 * Math.PI * tick / (l.windPeriod || 240));
}
export function birdAt(b, tick) {
  const u = ((tick + b.phase) % b.period) / b.period, tri = u < 0.5 ? u * 2 : 2 - u * 2;
  return { x: b.x0 + (b.x1 - b.x0) * tri, y: b.y, dir: (u < 0.5 ? 1 : -1) * Math.sign(b.x1 - b.x0 || 1) };
}

// extra: more dandelions in the pouch (the "roomy pouch" setting). Stars still count against par.
export function create(l = level(0), { extra = 0 } = {}) {
  const s = {
    level: l, flowers: [{ ...l.start, seed: 0, platform: 0 }], selected: 0, kind: 'd',
    left: { d: l.pouch.d + Math.max(0, extra | 0), a: l.pouch.a, p: l.pouch.p },
    seed: null, wseed: null, seeds: 0, tick: 0, phase: 'aim', status: 'play', reason: '',
    pending: [], weeds: [], broken: [], rootDead: !l.thistle, weedAim: null, chain: 0, best: 0, events: [],
  };
  if (!s.left.d) s.kind = s.left.a ? 'a' : 'p';
  retarget(s);
  return s;
}
export const total = s => s.left.d + s.left.a + s.left.p;
export const busy = s => !!(s.seed || s.wseed || s.pending.length || s.phase !== 'aim');
const flowerOn = (s, i) => s.flowers.some(f => f.platform === i);
const weedOn = (s, i) => s.weeds.includes(i);
const centre = p => ({ x: p.x + p.w / 2, y: p.y });
export function remaining(s) {
  let n = 0;
  for (let i = 0; i < s.level.platforms.length; i++) if (s.level.platforms[i].target && !flowerOn(s, i)) n++;
  return n;
}

export function select(s, index) {
  if (s.status !== 'play' || s.phase !== 'aim' || !Number.isInteger(index) || !s.flowers[index]) return false;
  s.selected = index;
  s.events.push({ e: 'select', index });
  return true;
}
export function choose(s, kind) {
  if (s.status !== 'play' || s.phase !== 'aim' || !KINDS[kind] || !s.left[kind]) return false;
  s.kind = kind;
  s.events.push({ e: 'kind', kind });
  return true;
}

export function launch(s, dx, dy) {
  if (s.status !== 'play' || s.phase !== 'aim' || !Number.isFinite(dx) || !Number.isFinite(dy)) return false;
  const d = Math.hypot(dx, dy);
  if (d < 7) return false;
  if (!s.left[s.kind]) { const k = KIND_IDS.find(k => s.left[k]); if (!k) return false; s.kind = k; }
  const factor = d > MAX_PULL ? MAX_PULL / d : 1, K = KINDS[s.kind], f = s.flowers[s.selected];
  s.seeds++; s.left[s.kind]--; s.chain = 0;
  const thrown = s.kind;
  s.seed = { x: f.x, y: f.y - 9, vx: -dx * factor * GAIN * K.gain, vy: -dy * factor * GAIN * K.gain, kind: thrown, age: 0, bounces: 0, carried: 0, bee: -1, scared: false };
  s.phase = 'fly';
  s.events.push({ e: 'launch', from: s.selected, kind: thrown, dx: dx * factor, dy: dy * factor });
  // The seed in hand is always one the pouch still holds, so the arc and the pouch show the next throw.
  if (!s.left[s.kind]) s.kind = KIND_IDS.find(k => s.left[k]) || s.kind;
  return true;
}

// One tick of one seed in flight, the player's or the thistle's. Returns null while it flies,
// { lost: reason, x, y } when it is gone, or { land: platformIndex, x } when it settles on soil or a lily.
function advance(s, b) {
  const l = s.level, K = KINDS[b.kind];
  b.age++;
  const oldX = b.x, oldY = b.y;
  if (b.carried > 0) {
    b.carried--;
    b.x += b.vx * DT; b.y += b.vy * DT;
    if (!b.carried) s.events.push({ e: 'bee-release', x: b.x, y: b.y });
  } else {
    b.vx += windAt(l, s.tick) * K.w * DT;
    b.vy += GRAVITY * K.g * DT;
    b.x += b.vx * DT; b.y += b.vy * DT;
  }
  for (let i = 0; i < l.bees.length; i++) {
    const bee = l.bees[i];
    if (b.bee === i || b.carried || Math.hypot(b.x - bee.x, b.y - bee.y) > bee.r + RADIUS) continue;
    b.bee = i; b.carried = 24; b.vx = bee.vx; b.vy = bee.vy;
    s.events.push({ e: 'bee', index: i, x: b.x, y: b.y });
  }
  for (let i = 0; i < l.birds.length; i++) {
    const at = birdAt(l.birds[i], s.tick);
    if (Math.hypot(b.x - at.x, b.y - at.y) > BIRD_R + RADIUS) continue;
    if (b.kind !== 'a') return { lost: 'bird', x: at.x, y: at.y, bird: i };
    if (!b.scared) { b.scared = true; s.events.push({ e: 'scare', bird: i, x: at.x, y: at.y }); }
  }
  for (let i = 0; i < l.walls.length; i++) {
    const w = l.walls[i];
    if (s.broken.includes(i) || oldX === b.x || (oldX - w.x) * (b.x - w.x) > 0 || oldX === w.x) continue;
    const t = (w.x - oldX) / (b.x - oldX), y = oldY + (b.y - oldY) * t;
    if (y < w.y - RADIUS || y > w.y + w.h + RADIUS) continue;
    if (w.twig && b.kind === 'a') {
      s.broken.push(i); b.vx *= 0.7;
      s.events.push({ e: 'break', wall: i, x: w.x, y });
    } else {
      b.x = w.x + (oldX < w.x ? -1 : 1) * 2; b.y = y; b.vx = -b.vx * 0.7; b.bounces++;
      s.events.push({ e: 'wall', wall: i, x: w.x, y });
    }
  }
  // Swept top-surface crossing, so a fast seed cannot pass through a narrow ledge.
  // Thorns also catch a seed crossing upward; other surfaces only act on descent.
  let hit = null;
  for (let i = 0; i < l.platforms.length; i++) {
    const p = l.platforms[i], top = p.y - RADIUS;
    const descending = oldY <= top && b.y >= top;
    const thornUp = p.type === 'thorn' && oldY >= p.y + RADIUS && b.y <= p.y + RADIUS;
    if (!descending && !thornUp) continue;
    const edge = thornUp ? p.y + RADIUS : top;
    const t = (edge - oldY) / (b.y - oldY || 1), x = oldX + (b.x - oldX) * t;
    if (x >= p.x - RADIUS && x <= p.x + p.w + RADIUS && (!hit || t < hit.t)) hit = { p, i, x, t };
  }
  if (hit) {
    const { p, i, x } = hit;
    if (p.type === 'water' || p.type === 'thorn') return { lost: p.type, x, y: p.y };
    if (p.type === 'rock') {
      b.y = p.y - RADIUS - 0.1; b.x = x; b.vy = -Math.abs(b.vy) * 0.78; b.bounces++;
      s.events.push({ e: 'bounce', x: b.x, y: b.y });
      if (b.bounces > 5 || Math.abs(b.vy) < 38) return { lost: 'rest', x: b.x, y: b.y };
    } else return { land: i, x };
  }
  if (b.x < -20 || b.x > WIDTH + 20 || b.y > HEIGHT + 20 || b.age >= 600) return { lost: 'away', x: clamp(b.x, 0, WIDTH), y: clamp(b.y, 0, HEIGHT) };
  return null;
}

function grow(s, i, x, how) {
  const p = s.level.platforms[i];
  const w = s.weeds.indexOf(i);
  if (w >= 0) { s.weeds.splice(w, 1); s.events.push({ e: 'clear', platform: i }); }
  const index = s.flowers.length;
  s.flowers.push({ x: clamp(x, p.x + RADIUS, p.x + p.w - RADIUS), y: p.y, seed: s.seeds * 31 + i * 7, platform: i });
  s.chain++; s.best = Math.max(s.best, s.chain);
  s.events.push({ e: 'flower', index, platform: i, target: !!p.target, how, chain: s.chain });
  if (p.pod) {
    // A pod throws its bloom to every open patch inside its ring, nearest first, one every BURST_GAP ticks.
    const c = centre(p), near = [];
    for (let j = 0; j < s.level.platforms.length; j++) {
      const q = s.level.platforms[j];
      if (j === i || !q.target || flowerOn(s, j) || s.pending.some(e => e.platform === j)) continue;
      const d = Math.hypot(centre(q).x - c.x, centre(q).y - c.y);
      if (d <= p.pod) near.push({ j, d });
    }
    near.sort((a, b) => a.d - b.d || a.j - b.j);
    s.events.push({ e: 'burst', platform: i, n: near.length });
    near.forEach((n, k) => s.pending.push({ at: s.tick + BURST_GAP * (k + 1), platform: n.j, from: i }));
  }
  return index;
}

function landPlayer(s, b, i, x) {
  const p = s.level.platforms[i];
  if (p.root && !s.rootDead) {
    if (b.kind !== 'a') { s.events.push({ e: 'lost', reason: 'weed', x, y: p.y }); return; }
    s.rootDead = true; s.weedAim = null;
    s.events.push({ e: 'root', platform: i, cleared: s.weeds.slice() });
    s.weeds = [];
    return;
  }
  if (weedOn(s, i)) {
    if (b.kind !== 'a') { s.events.push({ e: 'lost', reason: 'weed', x, y: p.y }); return; }
    s.selected = grow(s, i, x, 'acorn');
    return;
  }
  const f = s.flowers.findIndex(f => f.platform === i);
  if (f >= 0) { s.selected = f; s.events.push({ e: 'land', index: f, platform: i }); return; }
  s.selected = grow(s, i, x, 'seed');
}

// The thistle plays by the same rules: one seed, the same flight, a patch it must actually hit.
// Its next throw is fixed when the player's turn starts and shown on the page, so it can be beaten to the patch.
function retarget(s) {
  s.weedAim = null;
  const l = s.level;
  if (s.rootDead || !l.thistle) return;
  const plants = [l.thistle.platform, ...s.weeds];
  const picks = [];
  for (let i = 0; i < l.platforms.length; i++) {
    const p = l.platforms[i];
    if (!p.target || flowerOn(s, i) || weedOn(s, i)) continue;
    for (const from of plants) {
      const a = centre(l.platforms[from]), c = centre(p), d = Math.hypot(a.x - c.x, a.y - c.y);
      if (d <= l.thistle.reach) picks.push({ d, from, to: i });
    }
  }
  // Nearest first, and only a throw that the rules carry to its patch from here: a ring on a patch the thistle
  // cannot hit would be a threat that never comes.
  picks.sort((p, q) => p.d - q.d || p.to - q.to || p.from - q.from);
  for (const pick of picks) {
    const a = centre(l.platforms[pick.from]), c = centre(l.platforms[pick.to]);
    for (const n of [70, 84, 56, 98, 112]) {
      const t = n * DT, vy = (c.y - RADIUS - (a.y - 9) - GRAVITY * DT * DT * n * (n + 1) / 2) / t, vx = (c.x - a.x) / t;
      const dx = -vx / GAIN, dy = -vy / GAIN;
      if (Math.hypot(dx, dy) > MAX_PULL) continue;
      const sim = copy(s), b = { x: a.x, y: a.y - 9, vx: -dx * GAIN, vy: -dy * GAIN, kind: 'd', age: 0, bounces: 0, carried: 0, bee: -1, scared: false, weed: true, to: pick.to };
      let r = null;
      for (let k = 0; k < 400 && !r; k++) { sim.tick++; r = advance(sim, b); }
      if (r && !r.lost && r.land === pick.to) { s.weedAim = { from: pick.from, to: pick.to, dx, dy }; return; }
    }
  }
}

function settle(s) {
  if (s.seed || s.wseed || s.pending.length || s.phase === 'aim' || s.status !== 'play') return;
  if (!remaining(s)) { s.status = 'won'; s.phase = 'done'; s.events.push({ e: 'won', seeds: s.seeds, seconds: s.tick * DT }); return; }
  if (s.phase === 'fly' && s.weedAim && !s.rootDead) {
    const a = s.weedAim, p = s.level.platforms[a.from], c = centre(p);
    s.wseed = { x: c.x, y: c.y - 9, vx: -a.dx * GAIN, vy: -a.dy * GAIN, kind: 'd', age: 0, bounces: 0, carried: 0, bee: -1, scared: false, weed: true, to: a.to };
    s.phase = 'weed';
    s.events.push({ e: 'weed-launch', from: a.from, to: a.to });
    return;
  }
  retarget(s);
  s.phase = 'aim';
  if (!total(s)) return fail(s, 'empty');
  // A thistle patch needs an acorn or a pod's burst. With neither left the garden cannot be finished.
  if (s.weeds.length && !s.left.a) {
    const l = s.level;
    const saved = i => l.platforms.some((p, j) => p.pod && !flowerOn(s, j) && !weedOn(s, j) && Math.hypot(centre(p).x - centre(l.platforms[i]).x, centre(p).y - centre(l.platforms[i]).y) <= p.pod);
    if (s.weeds.some(i => !saved(i))) return fail(s, 'overgrown');
  }
}
function fail(s, reason) {
  s.status = 'lost'; s.phase = 'done'; s.reason = reason;
  s.events.push({ e: 'over', reason, seeds: s.seeds });
}

export function step(s) {
  if (s.status !== 'play') return;
  s.tick++;
  while (s.pending.length && s.pending[0].at <= s.tick) {
    const e = s.pending.shift();
    if (!flowerOn(s, e.platform)) grow(s, e.platform, centre(s.level.platforms[e.platform]).x, 'burst');
  }
  if (s.seed) {
    const r = advance(s, s.seed);
    if (r) {
      const b = s.seed; s.seed = null;
      if (r.lost) s.events.push({ e: 'lost', reason: r.lost, x: r.x, y: r.y });
      else landPlayer(s, b, r.land, r.x);
    }
  } else if (s.wseed) {
    const r = advance(s, s.wseed);
    if (r) {
      const b = s.wseed; s.wseed = null;
      const p = r.lost ? null : s.level.platforms[r.land];
      if (p && p.target && !flowerOn(s, r.land) && !weedOn(s, r.land)) { s.weeds.push(r.land); s.events.push({ e: 'weed-take', platform: r.land }); }
      else s.events.push({ e: 'weed-miss', x: r.x, y: r.lost ? r.y : p.y, reason: r.lost || 'taken' });
      void b;
    }
  }
  settle(s);
}

// Run until the throw, its bursts and the thistle's answer are all over.
export function resolve(s, max = 2400) {
  for (let i = 0; i < max && busy(s) && s.status === 'play'; i++) step(s);
  return s;
}

export function copy(s) {
  return { ...s, flowers: s.flowers.map(f => ({ ...f })), left: { ...s.left }, seed: s.seed ? { ...s.seed } : null, wseed: s.wseed ? { ...s.wseed } : null,
    pending: s.pending.map(e => ({ ...e })), weeds: s.weeds.slice(), broken: s.broken.slice(), weedAim: s.weedAim ? { ...s.weedAim } : null, events: [] };
}

// The dotted arc: the flight of the seed in hand from now, as the rules would fly it. Leaves the run untouched.
// max is in points (4 ticks each). The arc ends where the seed lands, is lost, or max runs out.
export function preview(s, dx, dy, max = 60) {
  const c = copy(s), points = [];
  if (!launch(c, dx, dy)) return points;
  for (let i = 0; i < max * 4 && c.seed; i++) {
    if (!(i % 4)) points.push({ x: c.seed.x, y: c.seed.y });
    step(c);
  }
  return points;
}
// The thistle's announced throw, for the page to draw.
export function weedPreview(s) {
  if (!s.weedAim || s.rootDead) return [];
  const a = s.weedAim, c = centre(s.level.platforms[a.from]), points = [];
  let x = c.x, y = c.y - 9, vx = -a.dx * GAIN, vy = -a.dy * GAIN;
  const end = s.level.platforms[a.to].y - RADIUS;
  for (let i = 0; i < 160 && (vy < 0 || y < end); i++) {
    if (!(i % 4)) points.push({ x, y });
    vy += GRAVITY * DT; x += vx * DT; y += vy * DT;
  }
  return points;
}

// ---- Solver. It proposes throws by inverse ballistics (and, when rich, a coarse fan of pulls for bank shots),
// then keeps only what the rules above actually do with them. Nothing here is used to move the player's seed.
export function sig(s) {
  return s.flowers.map(f => f.platform).sort((a, b) => a - b).join(',') + '|' + s.weeds.slice().sort((a, b) => a - b).join(',') + '|' + s.broken.slice().sort().join(',') + '|' + (s.rootDead ? 1 : 0) + '|' + s.left.d + ',' + s.left.a + ',' + s.left.p + '|' + s.status;
}
const clocked = l => !!(l.wind || l.birds.length);
function tryShot(s, from, kind, dx, dy) {
  const c = copy(s);
  c.selected = from; c.kind = kind;
  if (!launch(c, dx, dy)) return null;
  resolve(c);
  return c;
}
// What a throw is worth: patches bloomed, fences opened, the thistle's root. A thistle gaining a patch is not progress.
function worth(before, after) {
  if (after.status === 'won') return 100 - after.seeds;
  const lily = after.flowers.length - before.flowers.length;
  const targets = remaining(before) - remaining(after);
  return targets * 3 + (lily - targets) * 0.4 + (after.broken.length - before.broken.length) * 1.5 + (after.rootDead && !before.rootDead ? 4 : 0) - (after.weeds.length - before.weeds.length) * 1.2;
}
const JITTER = [[3, 0], [-3, 0], [0, 3], [0, -3]];
// Every distinct useful result reachable with one throw from s, each with one representative pull.
// robust: the same result also comes from pulls 3 units off in each direction, and (in a garden with wind or birds)
// from letting go 8 ticks late: a throw a thumb can repeat, not a fluke.
export function options(s, { rich = false, waits = null, robustOnly = false } = {}) {
  const out = new Map();
  if (s.status !== 'play' || busy(s)) return [];
  const l = s.level;
  for (const wait of waits || (clocked(l) ? [0, 60, 120, 180] : [0])) {
    const base = copy(s);
    for (let i = 0; i < wait; i++) step(base);
    for (const kind of KIND_IDS) {
      if (!base.left[kind]) continue;
      const K = KINDS[kind], g = GRAVITY * K.g, gain = GAIN * K.gain;
      const drift = [0]; let wv = 0, wp = 0;
      const far = Math.round(136 / Math.sqrt(K.g));
      for (let k = 1; k <= far; k++) { wv += windAt(l, base.tick + k) * K.w * DT; wp += wv * DT; drift[k] = wp; }
      const points = [];
      for (let i = 0; i < l.platforms.length; i++) {
        const p = l.platforms[i];
        if (flowerOn(base, i)) continue;
        const wanted = p.target ? (!weedOn(base, i) || kind === 'a') : p.type === 'lily' || (p.root && !base.rootDead && kind === 'a');
        if (!wanted) continue;
        for (const f of [0.5, 0.28, 0.72]) points.push({ x: p.x + p.w * f, y: p.y - RADIUS });
      }
      for (const bee of l.bees) points.push({ x: bee.x, y: bee.y });
      if (rich) {
        for (const p of l.platforms) if (p.type === 'rock') points.push({ x: p.x + p.w / 2, y: p.y - RADIUS });
        const direct = points.length;
        for (let w = 0; w < l.walls.length; w++) for (let k = 0; k < direct; k += 3) points.push({ x: 2 * l.walls[w].x - points[k].x, y: points[k].y });
      }
      for (let from = base.flowers.length - 1; from >= 0; from--) {
        const f = base.flowers[from], pulls = [];
        for (const pt of points) for (let n = 36; n <= far; n += 4) {
          const t = n * DT, vy = (pt.y - (f.y - 9) - g * DT * DT * n * (n + 1) / 2) / t;
          if (vy + g * t < 40) continue;
          const vx = (pt.x - f.x - drift[n]) / t, dx = -vx / gain, dy = -vy / gain;
          if (Math.hypot(dx, dy) <= MAX_PULL - 0.5) pulls.push([dx, dy]);
        }
        if (rich) for (let a = 0; a < 20; a++) for (const m of [50, 66, 82, 97]) {
          const ang = Math.PI * (0.12 + 0.76 * a / 19);
          pulls.push([Math.cos(ang) * m, Math.sin(ang) * m]);
        }
        for (const [dx, dy] of pulls) {
          const c = tryShot(base, from, kind, dx, dy);
          if (!c) continue;
          const value = worth(base, c);
          if (value <= 0) continue;
          const key = sig(c), had = out.get(key);
          if (had && had.robust) continue;
          let robust = JITTER.every(([jx, jy]) => { const j = tryShot(base, from, kind, dx + jx, dy + jy); return j && sig(j) === key; });
          if (robust && clocked(l)) { const late = copy(base); for (let i = 0; i < 8; i++) step(late); const j = tryShot(late, from, kind, dx, dy); robust = !!j && sig(j) === key; }
          if (had && !robust) continue;
          if (robustOnly && !robust) continue;
          out.set(key, { from, kind, dx, dy, wait, phase: base.tick % 240, value, robust, key });
        }
      }
    }
  }
  return [...out.values()].sort((a, b) => Number(b.robust) - Number(a.robust) || b.value - a.value || a.wait - b.wait);
}
export function apply(s, shot) {
  for (let i = 0; i < (shot.wait || 0); i++) step(s);
  select(s, shot.from); choose(s, shot.kind || 'd');
  launch(s, shot.dx, shot.dy);
  return resolve(s);
}
// The best single throw from here by the greedy measure: what a careful player would try next.
export function guide(s, o = {}) {
  const list = options(s, o);
  if (!list.length) return null;
  return list.slice().sort((a, b) => b.value - a.value || Number(b.robust) - Number(a.robust) || a.wait - b.wait)[0];
}
// Greedy route: enough to prove a garden can be finished and to set a daily's par. The campaign's pars come from
// the wider search in bots.mjs and are stored in levels.js.
export function solve(l, o = {}) {
  const s = create(l, { extra: 40 }), shots = [];
  for (let k = 0; k < 30 && s.status === 'play'; k++) {
    const shot = guide(s, { robustOnly: true, ...o }) || guide(s, o);
    if (!shot) return null;
    apply(s, shot); shots.push(shot);
  }
  return s.status === 'won' ? { shots, par: shots.length } : null;
}

function random(seed) {
  let r = seed >>> 0;
  return () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; };
}

// Today's garden. The caller supplies a UTC YYYY-MM-DD; the same date builds the same garden on every device
// (integers from an LCG, and curve values that tune() has already rounded). Nine patches in three rows, one or two
// of them pods, with wind, water, a stone and often a bird. A garden the greedy solver cannot finish is discarded.
// built.route: the throws of the solver's route for that garden, kept for the board's bots (dailyRoute); null when the
// garden was handed back by keepDaily.
const built = { key: '', json: '', route: null };
// A garden built elsewhere by this same function (the page's worker) can be handed back, so the page's thread never runs the solver.
export function keepDaily(l) { if (l && typeof l.daily === 'string' && l.id === 'daily' && Array.isArray(l.platforms)) { built.key = l.daily; built.json = JSON.stringify(l); built.route = null; } }
export const hasDaily = key => built.key === key;
/** The route daily(key) found when it built that garden, or null when it did not build it. */
export const dailyRoute = key => (built.key === key && built.route ? JSON.parse(JSON.stringify(built.route)) : null);
// The daily garden is graded as the last campaign garden was when it began (LEVELS - 1 = 23). The grade is kept by date
// (steps as in kit/daily.js), so more campaign gardens never change a day's garden: a new grade needs a step dated two days
// or more after the change ships and after the lab-ai deploy (its bots build the same garden). The lookup is inline so the
// daily worker imports the same modules as before; sling/check.mjs excuses cancelled worker loads by file name (2026-12-03).
export const DAILY_PROGRESS = [['', 23]];
const progressOn = day => DAILY_PROGRESS.reduce((n, [from, count]) => (from <= day ? count : n), DAILY_PROGRESS[0][1]);
export function daily(date) {
  const key = date instanceof Date ? date.toISOString().slice(0, 10) : String(date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Number.isFinite(Date.parse(key + 'T00:00:00Z')) || new Date(key + 'T00:00:00Z').toISOString().slice(0, 10) !== key) throw new Error('daily needs a valid UTC date');
  if (built.key === key) return JSON.parse(built.json);   // the page asks again on every retry; the answer cannot change
  const hash = [...key].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const rng = random(hash), progress = progressOn(key);
  for (let attempt = 0; attempt <= 40; attempt++) {
    const plain = attempt === 40, raw = { k: 'daily', soil: [], pods: [], water: [[130, 522, 215]], rock: [[146, 471, 55]] };
    const podAt = plain ? [] : [Math.floor(rng() * 9), Math.floor(rng() * 9)];
    let n = 0;
    for (const y of [422, 309, 196]) for (const x of [24, 143, 260]) {
      const px = plain ? x : x + Math.round((rng() - 0.5) * 16), py = plain ? y : y + Math.round((rng() - 0.5) * 16), w = plain ? 100 : 88 + Math.floor(rng() * 24);
      if (podAt.includes(n++)) raw.pods.push([px, py, w, 135]); else raw.soil.push([px, py, w]);
    }
    if (!plain) {
      const gust = rng(), side = rng() < 0.5 ? 1 : -1;
      if (gust < 0.65) raw.wind = side;   // about one day in three is still
      if (rng() < 0.6) raw.birds = [[40, 320, 250 + Math.round(rng() * 20), Math.floor(rng() * 4) * 60]];
      if (rng() < 0.5) raw.thorn = [[111, 356, 34]];
    }
    const l = build(raw, progress, 'daily');
    l.daily = key; l.attempt = attempt;
    const answer = solve(l);
    if (answer) { l.par = answer.par; l.pouch = { d: answer.par + 2, a: 0, p: 0 }; built.key = key; built.json = JSON.stringify(l); built.route = answer.shots; return l; }
  }
  throw new Error('daily fallback has no solution');
}

// Higher is better, within the board's 1..1,000,000 range. A ranked run accepts
// 0..999 seeds; the secondary time term is always less than one seed.
export function score(seeds, seconds) {
  if (typeof seeds === 'object') { seconds = seeds.tick * DT; seeds = seeds.seeds; }
  return 1000000 - clamp(Math.floor(Number(seeds) || 0), 0, 999) * 1000 - Math.min(999, Math.max(0, Math.floor(Number(seconds) || 0)));
}
// Stars for a finished garden: 3 at par or under, 2 one over, 1 for any other finish.
export const starsFor = (seeds, par) => seeds <= par ? 3 : seeds <= par + 1 ? 2 : 1;
