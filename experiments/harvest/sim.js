// Harvest Morning: the rules. Pure; runs in Node for the bots. No Date.now or Math.random: every chance comes from the
// seeded rng in the state. World units are field cells: the field is cols x rows cells, y grows downward, and below the
// last row runs the lane (the verge) where the cart stands.
import { gradient } from '../kit/curve.js';
import { cost, share } from '../kit/econ.js';
import { onDay } from '../kit/daily.js';

export const DT = 1 / 30;
export const SWEEP = 5; // seconds the rain takes to cross a field whose level names no sweep
export const MORNING_MAX = 193; // seconds: the longest morning a weather glass can make (NOTES)
export const GRACE = 2; // seconds after the rain has crossed the field before the cart leaves: the last dash, in the rain
export const IDLE = 5; // seconds the farmer may stand still before hired neighbours stop working
export const MUD = 0.72, SPOIL = 0.3; // in the rain: walking speed times MUD; each sheaf on the back loses SPOIL grain a second
export const GOLD = 3, GOLD_CUT = 0.45; // golden wheat: grain in a sheaf, and how fast it cuts against plain wheat
export const SOGGY = 0.5; // a shower halves the grain of a sheaf left lying
export const SHOWER_T = 2.5, SHOWER_WARN = 6; // a shower crosses in SHOWER_T seconds and is announced SHOWER_WARN seconds ahead
export const OX = 1.4, OX_SLACK = 0.8; // the ox pulls the cart along the lane at OX cells a second once the farmer is OX_SLACK cells off

// Player
export const SPEED = 3.1, WADE = 2.3, CARRY_SLOW = 0.05, CARRY_FLOOR = 0.6; // cells/s on open ground, in standing wheat; slower per sheaf carried
export const CUT = 2.6, BLUNT = 0.3, FLAT = 0.38, REACH = 1.05; // cut progress per second, times when blunt / when wheat is flattened
export const PICK = 0.7, CARRY = 3, CART_R = 1.15, WHET_T = 1.0;
// Hazards
export const CROW_EAT = 0.22, CROW_FLY = 4.5, SCARE = 1.7, CHILD_SCARE = 1.1, NEST_BONUS = 12, WIND_R = 1.9;
export const LANE = 1.7; // depth of the lane below the field

// The neighbours. price: grain for a whole morning's work; pay is taken pro rata for the time they actually worked
// (hired to sent home, or to the end). Each has their own reason, drawn as a picture on the page (see art.js).
export const HELP = {
  strong: { price: 18, speed: 2.5, wade: 2.0, carry: 10 },             // carries sheaves to the cart; reason: a hungry baby
  child: { price: 6, speed: 3.9, carry: 1 },                           // chases crows, and between crows runs single sheaves to the cart; reason: a sweet
  old: { price: 10 },                                                  // ties bundles at the cart: you carry double; reason: bread for winter
  fast: { price: 14, speed: 3.3, wade: 2.8, cut: 4.2, carry: 3, trample: 0.12 }, // cuts fast but tramples some; reason: a wedding ring
};
export const HELPERS = ['strong', 'child', 'old', 'fast'];
export const RIVAL = { fast: 'strong' }; // the fast one will not work beside the strong one (and says so with a picture)

// ---------------------------------------------------------------- tools, bought between mornings (kit/econ.js)
// Each tool has levels. The price of the next level is cost(base, rate, owned), rounded. What a level does is a share
// (diminishing returns) of the tool's top effect, so the first level is the largest step and no tool ever doubles a speed.
export const TOOLS = {
  glass: { max: 3, base: 24, rate: 2.1, top: 0.24, k: 1.5 },  // a weather glass: an earlier start, so a longer morning (+10%, +14%, +16%)
  boots: { max: 4, base: 20, rate: 2.1, top: 0.5, k: 2 },    // walking speed: +17%, +25%, +30%, +33%
  straps: { max: 3, base: 30, rate: 2.3 },                   // one more sheaf on the back per level
  tarp: { max: 1, base: 60, rate: 1 },                       // an oilskin cape: the load on the back does not spoil in the rain, and the mud does not slow the farmer
  ox: { max: 1, base: 80, rate: 1 },                         // an ox: the cart follows the farmer along the lane
};
export const TOOL_IDS = Object.keys(TOOLS);
export const price = (id, owned = 0) => owned >= TOOLS[id].max ? Infinity : Math.round(cost(TOOLS[id].base, TOOLS[id].rate, owned));
const lvl = (tools, id) => Math.max(0, Math.min(TOOLS[id].max, Math.floor(Number(tools?.[id]) || 0)));
// What a set of tools does, as multipliers and counts. `off` (a mutation for the bots) makes every tool do nothing.
export function toolMods(tools = {}) {
  if (MUT === 'no-tools') tools = {};
  const f = id => 1 + TOOLS[id].top * share(lvl(tools, id), TOOLS[id].k);
  return { time: f('glass'), speed: f('boots'), carry: lvl(tools, 'straps'), tarp: lvl(tools, 'tarp') > 0, ox: lvl(tools, 'ox') > 0 };
}

// ---------------------------------------------------------------- the mornings: one gradient (kit/curve.js)
// progress is the day minus one. Every scalar that makes a morning harder reads this one gradient: easy on day 1,
// comfortably hard by day 5 (half = 4), and nearing limits that a hand can still meet. The limits are promises:
//   sec     seconds for each grain standing in the field until the rain has crossed it all (never under 0.5: `hard`)
//   crow    seconds between crows (never under 3.5)
//   need    the share of the field's grain that one star asks for (never over 0.86)
//   cells   the size of the field in cells (never over 150: 10 by 14 fits a 320 px phone)
//   gold    the share of the cells that grow golden wheat (never over 0.2)
export const CURVE = gradient({ half: 4 }, {
  sec: { start: 1.5, limit: 0.8, hard: [0.5, 2.4] },
  crow: { start: 14, limit: 4.6, hard: [3.5, 20] },
  need: { start: 0.4, limit: 0.78, hard: [0.3, 0.86] },
  cells: { start: 30, limit: 150, rate: 0.75, hard: [20, 150] },
  gold: { start: 0.0, limit: 0.2, hard: [0, 0.2] },
});
export const LEAD = 0.3; // the rain reaches the field's edge after this share of the morning; it crosses the field in the rest
export const PACE = { gentle: 1.5, calm: 1.3, steady: 1, brisk: 0.82 }; // a pace setting multiplies the clock (sec); the promises above still hold
export const SHAPES = ['rect', 'oval', 'L', 'diamond', 'ring', 'two', 'hourglass'];
export const DIRS = ['n', 'w', 'e']; // where the rain comes from: the far side (north), the left, the right
// Stable days (owner, 2026-12-03): Today's field draws from the shapes and sides it had on its date (kit/daily.js), and a
// numbered day past 12 from the first seven shapes and three sides, so a new shape never changes a day already played.
// A new shape or side goes at the end, with a step here for Today's field; numbered days need their own dated rule.
export const SHAPE_STEPS = [['', 7]], DIR_STEPS = [['', 3]], DAY_SHAPES = 7, DAY_DIRS = 3;
// The first twelve mornings each bring one new thing; after them the days go on for ever, mixed from a seed of the day.
const FIRST = [
  { shape: 'rect', dir: 'n', cart: 0.5, learn: 'cut' },
  { shape: 'oval', dir: 'n', cart: 0.3, learn: 'crows' },
  { shape: 'rect', dir: 'w', cart: 0.5, learn: 'strong' },
  { shape: 'oval', dir: 'n', cart: 0.2, learn: 'stone' },
  { shape: 'rect', dir: 'e', cart: 0.75, learn: 'child' },
  { shape: 'L', dir: 'n', cart: 0.3, learn: 'wind' },
  { shape: 'rect', dir: 'w', cart: 0.5, learn: 'fast' },
  { shape: 'diamond', dir: 'n', cart: 0.5, learn: 'nest' },
  { shape: 'rect', dir: 'e', cart: 0.5, learn: 'shower' },
  { shape: 'ring', dir: 'n', cart: 0.75, learn: 'pond' },
  { shape: 'two', dir: 'w', cart: 0.9, learn: 'far' },
  { shape: 'hourglass', dir: 'e', cart: 0.5, learn: 'all' },
];
const count = (cols, rows, shape) => mask(cols, rows, shape).reduce((a, b) => a + b, 0);
// The morning of a day (1, 2, 3, ...). Everything about it follows from the day alone, so a day's stars compare.
export function dayLevel(day, { pace = 1, daily = null, date = '' } = {}) {
  day = Math.max(1, Math.floor(day) || 1);
  const g = CURVE.at(day - 1, { mode: { sec: pace } });
  const r = rng(daily ?? (day * 7919 + 13) >>> 0);
  const fixed = daily === null ? FIRST[day - 1] : null;
  const shapes = daily === null ? SHAPES.slice(0, DAY_SHAPES) : onDay(SHAPES, SHAPE_STEPS, date);
  const dirs = daily === null ? DIRS.slice(0, DAY_DIRS) : onDay(DIRS, DIR_STEPS, date);
  const shape = fixed?.shape ?? shapes[Math.floor(r() * shapes.length)];
  const dir = fixed?.dir ?? dirs[Math.floor(r() * dirs.length)];
  const cols = Math.max(5, Math.min(10, Math.round(Math.sqrt(g.cells * 0.78))));
  let rows = Math.max(5, Math.min(14, Math.round(g.cells / cols)));
  while (rows < 14 && count(cols, rows, shape) < g.cells * 0.92) rows++; // a shape with holes gets more rows, to hold the day's cells
  const cells = count(cols, rows, shape), goldN = day >= 3 ? Math.round(g.gold * cells) : 0, value = cells + (GOLD - 1) * goldN;
  const cart = Math.round((0.6 + (fixed?.cart ?? r()) * (cols - 1.2)) * 2) / 2;
  const lines = dir === 'n' ? rows : cols;
  const all = g.sec * value, time = Math.round(all * LEAD), sweep = Math.round(all * (1 - LEAD));
  const top = 0.96, s1 = g.need, s2 = s1 + (top - s1) * 0.45, s3 = s1 + (top - s1) * 0.85;
  const help = day >= 7 ? ['strong', 'child', 'old', 'fast'] : day >= 5 ? ['strong', 'child'] : day >= 3 ? ['strong'] : [];
  const windN = day >= 6 ? 1 + (day >= 9 ? 1 : 0) + (day >= 14 ? 1 : 0) : 0;
  return {
    day, cols, rows, shape, dir, time, sweep, cart, goldN, value,
    crows: day >= 2 ? Math.round(g.crow * 10) / 10 : 0,
    wind: Array.from({ length: windN }, (_, k) => Math.round(time * (0.3 + 0.5 * k / Math.max(1, windN)))),
    stone: day >= 4 ? (day >= 10 ? 2 : 1) : 0,
    nest: day >= 8 && (daily !== null || day % 2 === 0),
    showers: day >= 9 && (daily !== null || day % 3 === 0 || day > 12) ? [Math.round(time * 0.5)] : [],
    help, stars: [s1, s2, s3].map(f => Math.round(f * value)),
    learn: daily !== null ? 'daily' : fixed?.learn ?? ['storm', 'gold', 'shower', 'wind', 'crows'][day % 5],
  };
}
export const LEVELS = Array.from({ length: 12 }, (_, i) => dayLevel(i + 1));

// Today's field: everyone on a date gets the same field from one seed.
// The seed of today's field for a UTC date 'YYYY-MM-DD' (FNV-1a), the same on every device.
export const dateSeed = d => { let h = 2166136261; for (const ch of 'harvest-' + d) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
// A day-9 morning (every hazard, every neighbour) whose shape, storm side and cart come from the date.
// opts.date: the daily's UTC date (YYYY-MM-DD), which sets the shapes and sides it draws from; without it, the first ones.
export function dailyLevel(seed, opts = {}) { return dayLevel(9, { ...opts, daily: (seed ^ 0x9e3779b9) >>> 0 }); }

let MUT = null; // a deliberately broken rule for `node bots.mjs --mutate` and `node measure.mjs --off`
export function mutate(name) { MUT = name; }

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function mask(cols, rows, shape) {
  const m = new Uint8Array(cols * rows), cx = cols / 2, cy = rows / 2;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const px = x + 0.5, py = y + 0.5, dx = (px - cx) / cx, dy = (py - cy) / cy;
    let on = true;
    if (shape === 'oval') on = dx * dx + dy * dy <= 1.12;
    else if (shape === 'L') on = !(px > cols * 0.56 && py < rows * 0.45);
    else if (shape === 'diamond') on = Math.abs(dx) + Math.abs(dy) <= 1.25;
    else if (shape === 'ring') on = Math.hypot(px - cx, py - cy * 0.9) > Math.min(cols, rows) * 0.2;
    else if (shape === 'two') on = !(Math.abs(py - rows * 0.42) < 0.6) && !(px > cols * 0.7 && py < rows * 0.42);
    else if (shape === 'hourglass') on = Math.abs(dx) <= 0.45 + 0.6 * Math.abs(dy);
    m[y * cols + x] = on ? 1 : 0;
  }
  return m;
}

// Cell states
export const NONE = 0, STAND = 1, LYING = 2, GONE = 3;

export function create({ level = 0, seed = 1, L = null, tools = null } = {}) {
  L = L ?? LEVELS[level] ?? dayLevel(level + 1);
  const r = rng(seed), cols = L.cols, rows = L.rows, n = cols * rows, m = mask(cols, rows, L.shape);
  const st = new Uint8Array(n), grain = new Float32Array(n), prog = new Float32Array(n), flat = new Uint8Array(n), gold = new Uint8Array(n), soggy = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (m[i]) { st[i] = STAND; grain[i] = 1; }
  const cart = { x: L.cart, y: rows + LANE / 2, grain: 0, vx: 0 };
  const dist = i => Math.hypot((i % cols) + 0.5 - cart.x, Math.floor(i / cols) + 0.5 - cart.y);
  const far = i => dist(i) > 3;
  const cells = [...st.keys()].filter(i => st[i] === STAND);
  // the hare's nest: a plus of five standing cells away from the cart
  let nest = [];
  if (L.nest) {
    const nd = L.dir ?? 'w', dry = i => { const x = i % cols, y = Math.floor(i / cols); return (nd === 'n' ? y / rows : nd === 'e' ? (cols - 1 - x) / cols : x / cols) >= 0.45; };
    const ok = i => { const x = i % cols, y = Math.floor(i / cols); return x > 0 && x < cols - 1 && y > 0 && y < rows - 1 && far(i) && dry(i) && [i, i - 1, i + 1, i - cols, i + cols].every(j => st[j] === STAND); };
    const can = cells.filter(ok); const c = can[Math.floor(r() * can.length)];
    if (c !== undefined) nest = [c, c - 1, c + 1, c - cols, c + cols];
  }
  const stones = [];
  for (let k = 0; k < (L.stone ?? 0); k++) {
    const can = cells.filter(i => far(i) && !nest.includes(i) && !stones.includes(i));
    if (can.length) stones.push(can[Math.floor(r() * can.length)]);
  }
  // Golden wheat grows in one or two patches in the far half of the field (far from the cart): worth more, further to carry.
  let goldLeft = L.goldN ?? 0;
  if (goldLeft > 0) {
    const order = cells.filter(i => !nest.includes(i)).sort((a, b) => dist(b) - dist(a));
    const pool = order.slice(0, Math.max(goldLeft, Math.ceil(order.length * 0.5)));
    const patches = goldLeft > 7 ? 2 : 1;
    for (let p = 0; p < patches && goldLeft > 0; p++) {
      const want = p === patches - 1 ? goldLeft : Math.ceil(goldLeft / 2);
      const c = pool[Math.floor(r() * pool.length)], cxp = (c % cols) + 0.5, cyp = Math.floor(c / cols) + 0.5;
      const near = pool.filter(i => !gold[i]).sort((a, b) => Math.hypot((a % cols) + 0.5 - cxp, Math.floor(a / cols) + 0.5 - cyp) - Math.hypot((b % cols) + 0.5 - cxp, Math.floor(b / cols) + 0.5 - cyp));
      for (const i of near.slice(0, want)) { gold[i] = 1; grain[i] = GOLD; goldLeft--; }
    }
  }
  let value = 0; for (let i = 0; i < n; i++) value += grain[i];
  const helpers = {};
  for (const id of HELPERS) helpers[id] = { id, offered: L.help.includes(id), hired: false, ever: false, gone: false, worked: 0, x: cart.x, y: cart.y + 0.2, carry: 0, carryN: 0, tx: null, ty: null, back: false, think: 0, face: 0, cutting: 0 };
  const mod = toolMods(tools ?? {});
  // A weather glass lengthens the morning, but never past MORNING_MAX (2026-12-02: calm pace with three glasses ran
  // 247 s on day 73); a calm morning already longer than that keeps its own length and gains nothing from the glass.
  const stretch = Math.min(mod.time, Math.max(1, (MORNING_MAX - GRACE) / (L.time + (L.sweep ?? SWEEP))));
  if (stretch > 1) L = { ...L, time: Math.round(L.time * stretch), sweep: Math.round((L.sweep ?? SWEEP) * stretch) };
  const dir = L.dir ?? 'w', lines = dir === 'n' ? rows : cols;
  return {
    L, level, seed, r, t: 0, cols, rows, st, grain, prog, flat, gold, soggy, nest, nestAlive: nest.length > 0, stones, found: [],
    total: cells.length, value, cart, mod, dir, lines, sweep: L.sweep ?? SWEEP,
    me: { x: cart.x, y: cart.y - 0.3, carry: 0, carryN: 0, blunt: false, whet: 0, face: 0, moving: false, cutting: 0, wet: false, still: 0 },
    helpers, crows: [], nextCrow: L.crows ? 4 + L.crows * 0.5 : Infinity, winds: (L.wind ?? []).slice(), front: -1,
    showers: (L.showers ?? []).slice(), shower: null, warned: 0,
    lazy: false, over: false, why: null, result: null, ev: [], stats: { cut: 0, eaten: 0, trampled: 0, soaked: 0, scared: 0, hires: 0, spoiled: 0, soggy: 0, loads: 0, firstLoad: null },
  };
}

const cx = (s, i) => (i % s.cols) + 0.5, cy = (s, i) => Math.floor(i / s.cols) + 0.5;
const idx = (s, x, y) => (x < 0 || y < 0 || x >= s.cols || y >= s.rows) ? -1 : Math.floor(y) * s.cols + Math.floor(x);
export const limit = s => (s.helpers.old.hired ? 2 : 1) * (CARRY + s.mod.carry);
export const timeLeft = s => s.L.time - s.t;
export const raining = s => s.t >= s.L.time;
// The working morning: from the start until the rain takes the last line. Pay is a share of this.
export const morning = s => s.L.time + s.sweep * (s.lines - 1) / s.lines;
export const endTime = s => s.L.time + s.sweep + GRACE;
// The storm. The rain front crosses the field line by line from the side named by s.dir: 'n' from the far rows down to
// the lane, 'w' from the left, 'e' from the right. frontAt: how many lines (a fraction) are in the rain at time t.
export const frontAt = (s, t = s.t) => Math.max(0, Math.min(1, (t - s.L.time) / s.sweep)) * s.lines;
export const lineOf = (s, x, y) => s.dir === 'n' ? y : s.dir === 'e' ? s.cols - x : x; // how far a point is from the storm side, in lines
// When the rain reaches a cell (seconds into the morning).
export const lineAt = (s, i) => Math.floor(lineOf(s, s.dir === 'e' ? (i % s.cols) + 1 - 1e-9 : i % s.cols, Math.floor(i / s.cols)));
export const soakAt = (s, i) => MUT === 'no-storm' ? Infinity : s.L.time + Math.floor(lineOf(s, s.dir === 'e' ? (i % s.cols) + 1 - 1e-9 : i % s.cols, Math.floor(i / s.cols))) / s.lines * s.sweep;
// Is a point in the rain now? After the front has crossed the field it rains everywhere, the lane included.
// The edge of the rain, in lines from the storm's side. It enters a line as that line's time comes and the line is lost
// when the edge has crossed it, so what the player sees coming is what takes the wheat.
export const edgeAt = (s, t = s.t) => Math.max(0, Math.min(s.lines, (t - s.L.time) / s.sweep * s.lines + 1));
// Is a point on soaked ground now? The lines the rain has taken; after the last one, everywhere, the lane included.
export const inRain = (s, x, y) => s.t >= s.L.time && (s.t >= s.L.time + s.sweep || lineOf(s, x, y) < Math.min(s.lines, Math.ceil(frontAt(s) - 1e-9)));

function emit(s, type, data = {}) { if (s.ev.length < 400) s.ev.push({ type, t: s.t, ...data }); }

// Move an agent toward (tx, ty) at its speed; slower in standing wheat, slower still in the rain. Returns true when it arrived.
function move(s, a, tx, ty, speed, wade) {
  const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
  const i = idx(s, a.x, a.y), sp = (i >= 0 && s.st[i] === STAND ? wade : speed) * (MUT !== 'no-storm' && inRain(s, a.x, a.y) && !(a === s.me && s.mod.tarp) ? MUD : 1) * DT;
  if (d < 1e-3) return true;
  const k = Math.min(1, sp / d);
  a.x += dx * k; a.y += dy * k; a.face = Math.atan2(dy, dx);
  a.x = Math.max(0.25, Math.min(s.cols - 0.25, a.x)); a.y = Math.max(0.25, Math.min(s.rows + LANE - 0.25, a.y));
  return d <= sp;
}

function cutCell(s, i, who) {
  s.st[i] = LYING; s.prog[i] = 0; s.stats.cut++;
  if (s.nest.includes(i) && s.nestAlive) { s.nestAlive = false; emit(s, 'hare', { x: cx(s, i), y: cy(s, i) }); }
  const k = s.stones.indexOf(i);
  if (k >= 0) {
    s.stones.splice(k, 1); s.found.push(i);
    if (who === 'me') { s.me.blunt = true; emit(s, 'stone', { x: cx(s, i), y: cy(s, i) }); }
  }
  if (who === 'fast' && s.r() < HELP.fast.trample) { s.st[i] = GONE; s.grain[i] = 0; s.stats.trampled++; emit(s, 'trample', { x: cx(s, i), y: cy(s, i) }); return; }
  emit(s, 'cut', { x: cx(s, i), y: cy(s, i), who, gold: s.gold[i] === 1 });
}

// Standing wheat within reach of (x, y) is cut at `rate` progress per second.
function swing(s, a, rate, who) {
  const R = REACH;
  let any = 0;
  for (let y = Math.floor(a.y - R); y <= Math.floor(a.y + R); y++) for (let x = Math.floor(a.x - R); x <= Math.floor(a.x + R); x++) {
    const i = idx(s, x, y); if (i < 0 || s.st[i] !== STAND) continue;
    if (Math.hypot(x + 0.5 - a.x, y + 0.5 - a.y) > R) continue;
    // The nest is cut only by the farmer walking into it; the fast one passing through on the way to other wheat never
    // cuts it (2026-12-02: his straight walk crossed it and his swing took it).
    if (s.nestAlive && s.nest.includes(i) && (who === 'fast' || who === 'me' && !s.nest.includes(idx(s, a.x, a.y)))) continue;
    s.prog[i] += rate * (s.flat[i] && who !== 'fast' ? FLAT : 1) * (s.gold[i] ? GOLD_CUT : 1) * DT; // the fast one's swing goes through flattened wheat
    any = 1;
    if (s.prog[i] >= 1) cutCell(s, i, who);
  }
  return any;
}
// Lying sheaves within reach are bundled onto the back, up to `max`.
function gather(s, a, max, who, R = PICK) {
  for (let y = Math.floor(a.y - R); y <= Math.floor(a.y + R); y++) for (let x = Math.floor(a.x - R); x <= Math.floor(a.x + R); x++) {
    if (a.carryN >= max) return;
    const i = idx(s, x, y); if (i < 0 || s.st[i] !== LYING) continue;
    if (Math.hypot(x + 0.5 - a.x, y + 0.5 - a.y) > R) continue;
    const got = s.grain[i];
    a.carry += got; a.carryN++; s.st[i] = GONE; s.grain[i] = 0;
    emit(s, 'pick', { x: x + 0.5, y: y + 0.5, who, n: a.carryN, grain: got, gold: s.gold[i] === 1 });
  }
}
function unload(s, a, who) {
  if (a.carryN > 0 && Math.hypot(a.x - s.cart.x, a.y - s.cart.y) < CART_R) {
    s.cart.grain += a.carry; s.stats.loads++; if (s.stats.firstLoad === null) s.stats.firstLoad = s.t;
    emit(s, 'drop', { n: a.carryN, grain: a.carry, who }); a.carry = 0; a.carryN = 0;
  }
}

// --- the player's actions (the page and the bots call the same functions)
export function whet(s) {
  if (s.over || !s.me.blunt || s.me.whet > 0) return false;
  s.me.whet = WHET_T; emit(s, 'whet'); return true;
}
// Tap a neighbour: hire them, or send home one who is working. Returns 'hired', 'refused', 'home' or 'no'.
export function hire(s, id) {
  const h = s.helpers[id];
  if (s.over || !h || !h.offered || h.gone) return 'no';
  if (h.hired) { // sent home: they drop what they carry at the cart on the way
    h.hired = false; h.gone = true; if (h.carry) { s.cart.grain += h.carry; h.carry = 0; h.carryN = 0; }
    emit(s, 'home', { id }); return 'home';
  }
  const rival = RIVAL[id];
  if (rival && s.helpers[rival].ever) { emit(s, 'refuse', { id, rival }); return 'refused'; }
  h.hired = true; h.ever = true; s.stats.hires++; emit(s, 'hire', { id }); return 'hired';
}
export function wages(s) {
  let pay = 0; const each = {};
  // A share of the working morning for the time worked, the same however the morning ends.
  const whole = morning(s);
  for (const id of HELPERS) { const h = s.helpers[id]; const w = Math.ceil(HELP[id].price * Math.min(1, h.worked / whole) - 1e-9); each[id] = w; pay += w; }
  return { pay: MUT === 'free-help' ? 0 : pay, each };
}

// One tick. inp: { x, y } in world cells (where the finger points) or null (finger up).
export function step(s, inp = null) {
  if (s.over) return;
  s.t += DT;
  const me = s.me;
  // The player
  me.moving = false; me.cutting = 0;
  if (me.whet > 0) { me.whet -= DT; if (me.whet <= 0) { me.whet = 0; me.blunt = false; emit(s, 'sharp'); } }
  else {
    if (inp) {
      const slow = Math.max(CARRY_FLOOR, 1 - CARRY_SLOW * me.carryN) * s.mod.speed;
      const ox = me.x, oy = me.y;
      move(s, me, inp.x, inp.y, SPEED * slow, WADE * slow);
      me.moving = Math.hypot(me.x - ox, me.y - oy) > 1e-4;
    }
    me.cutting = swing(s, me, CUT * (me.blunt ? BLUNT : 1), 'me');
  }
  const backBefore = me.carryN;
  gather(s, me, limit(s), 'me');
  // In the rain the load on the back spoils (a tarpaulin keeps it dry).
  const wet = inRain(s, me.x, me.y) && MUT !== 'no-storm';
  if (wet && !me.wet) emit(s, 'wet', { x: me.x, y: me.y });
  me.wet = wet;
  if (wet && me.carry > 0 && !s.mod.tarp) {
    const lost = Math.min(me.carry, SPOIL * me.carryN * DT), before = Math.ceil(me.carry - 1e-6);
    me.carry -= lost; s.stats.spoiled += lost;
    // A load spoiled to nothing is nothing to carry: the back is free again (2026-12-02: three empty slots stayed full).
    if (me.carry <= 1e-6) { me.carry = 0; me.carryN = 0; }
    if (Math.ceil(me.carry - 1e-6) < before) emit(s, 'spoil', { x: me.x, y: me.y });
  }
  unload(s, me, 'me');
  // The ox pulls the cart along the lane after the farmer.
  if (s.mod.ox) {
    const dx = me.x - s.cart.x, want = me.carryN > 0 && Math.abs(dx) > OX_SLACK ? Math.sign(dx) * OX : 0; // it comes to meet a loaded back
    s.cart.vx = want; s.cart.x = Math.max(0.6, Math.min(s.cols - 0.6, s.cart.x + want * DT));
  }
  // The neighbours
  // Neighbours work beside the farmer, not for an idle one: when the farmer has stood still for IDLE seconds they stop
  // (and are still paid) until the farmer moves again.
  // Only work restarts their clock: cutting, sharpening, picking up, unloading, or walking a load (2026-12-02: stepping
  // 0.004 cell back and forth in the lane kept them working, and a day was won without a cut).
  const worked = me.cutting || me.whet > 0 || me.carryN !== backBefore || (me.moving && me.carryN > 0);
  me.still = worked ? 0 : me.still + DT;
  // With nothing left for the farmer to cut or pick up, a neighbour still walks his last load in.
  const lazy = me.still >= IDLE && s.st.some((v, i) => v === LYING || (v === STAND && !(s.nestAlive && s.nest.includes(i))));
  if (lazy && !s.lazy && HELPERS.some(id => s.helpers[id].hired)) emit(s, 'lazy');
  s.lazy = lazy;
  for (const id of HELPERS) { const h = s.helpers[id]; if (h.hired) { h.worked += DT; if (!lazy) ACT[id](s, h); else h.cutting = 0; } }
  // Crows
  crows(s);
  // Wind
  while (s.winds.length && s.t >= s.winds[0]) { s.winds.shift(); gust(s); }
  // A shower: a quick band of rain from the left that leaves sheaves lying on the ground soggy (half their grain).
  // Standing wheat and the load on the back are not hurt.
  if (s.showers.length && s.warned < 1 && s.t >= s.showers[0] - SHOWER_WARN && s.t < s.L.time) { s.warned = 1; emit(s, 'shower-warn', { at: s.showers[0] }); }
  if (!s.shower && s.showers.length && s.t >= s.showers[0]) { s.showers.shift(); s.warned = 0; if (s.t < s.L.time) { s.shower = { t0: s.t, col: 0 }; emit(s, 'shower'); } }
  if (s.shower) {
    const f = Math.min(s.cols, Math.ceil((s.t - s.shower.t0) / SHOWER_T * s.cols));
    while (s.shower.col < f) {
      const col = s.shower.col++;
      for (let y = 0; y < s.rows; y++) { const i = y * s.cols + col; if (s.st[i] === LYING && !s.soggy[i]) { s.soggy[i] = 1; s.stats.soggy += s.grain[i] * (1 - SOGGY); s.grain[i] *= SOGGY; emit(s, 'soggy', { x: cx(s, i), y: cy(s, i) }); } }
    }
    if (s.shower.col >= s.cols) s.shower = null;
  }
  // The storm: the rain front crosses the field; what it reaches is lost unless it is in the cart.
  if (s.t >= s.L.time) {
    if (s.front < 0) { s.front = 0; emit(s, 'storm', { dir: s.dir }); }
    const f = Math.min(s.lines, Math.ceil(frontAt(s) - 1e-9));
    while (s.front < f) { // s.front: lines soaked so far
      const line = s.front++;
      for (let k = 0; k < (s.dir === 'n' ? s.cols : s.rows); k++) {
        const i = s.dir === 'n' ? line * s.cols + k : k * s.cols + (s.dir === 'e' ? s.cols - 1 - line : line);
        if (MUT !== 'no-storm' && s.nestAlive && s.nest.includes(i)) { s.nestAlive = false; emit(s, 'hare', { x: cx(s, i), y: cy(s, i), rain: true }); }
        if (MUT !== 'no-storm' && (s.st[i] === STAND || s.st[i] === LYING)) { s.st[i] = GONE; s.stats.soaked += s.grain[i]; s.grain[i] = 0; }
      }
      emit(s, 'soak', { line, dir: s.dir, col: s.dir === 'n' ? -1 : s.dir === 'e' ? s.cols - 1 - line : line, row: s.dir === 'n' ? line : -1 });
    }
    if (s.t >= endTime(s)) return finish(s, 'rain');
  }
  if (cleared(s)) finish(s, s.stats.soaked > 0 ? 'rain' : 'cleared');
}

// Everything that can be saved is in the cart (a hare's nest left standing on purpose does not count against it).
export function cleared(s) {
  for (let i = 0; i < s.st.length; i++) { if (s.st[i] === LYING) return false; if (s.st[i] === STAND && !(s.nestAlive && s.nest.includes(i))) return false; }
  if (s.me.carryN) return false;
  for (const id of HELPERS) if (s.helpers[id].carryN) return false;
  return true;
}

export function payout(s) {
  const { pay, each } = wages(s), cart = Math.floor(s.cart.grain + 1e-6);
  // The hare's nest pays only when everything else is in (NOTES; 2026-12-02 it also paid on Stop here with wheat still
  // standing) on a worked field: half of the first star's grain in the cart. L.nestEarly keeps the old rule for the
  // 2026-12-02 daily, whose cards were already shared.
  const bonus = s.nestAlive && (s.L.nestEarly || cleared(s)) && (!s.L.stars || cart >= s.L.stars[0] / 2) ? NEST_BONUS : 0;
  const kept = Math.max(0, cart - pay) + bonus;
  const stars = s.L.stars ? s.L.stars.filter(v => kept >= v).length : 0;
  return { cart, pay, each, bonus, kept, stars };
}

// The cart counts whole grain, rounded down, so the loss is rounded up: the card said 31 + 14 of 46 (2026-12-15).
function finish(s, why) {
  s.over = true; s.why = why;
  for (const id of HELPERS) s.helpers[id].hired = false;
  const settled = payout(s);
  const { kept, stars } = settled;
  s.result = { why, ...settled, passed: s.L.stars ? stars >= 1 : kept > 0, t: s.t, value: Math.round(s.value), lost: Math.ceil(s.stats.soaked + s.stats.eaten + s.stats.spoiled + s.stats.soggy - 1e-6) };
  emit(s, 'end', { kept, stars });
}
// Leave the field before the rain: what is in the cart counts, helpers are paid for what they worked.
export function stop(s) { if (!s.over) finish(s, 'stopped'); }

function gust(s) {
  const stand = [...s.st.keys()].filter(i => s.st[i] === STAND);
  if (!stand.length) return;
  const c = stand[Math.floor(s.r() * stand.length)], x = cx(s, c), y = cy(s, c);
  for (const i of stand) if (Math.hypot(cx(s, i) - x, cy(s, i) - y) <= WIND_R) s.flat[i] = 1;
  emit(s, 'wind', { x, y });
}

function crows(s) {
  if (s.t >= s.nextCrow) {
    s.nextCrow += s.L.crows;
    if (s.crows.length < 4 && s.t < s.L.time) {
      const x = 0.5 + s.r() * (s.cols - 1);
      const c = { x, y: -1.5, tx: x, ty: 0, target: -1, eating: false, flee: false, flap: s.r() * 6 };
      pickTarget(s, c); s.crows.push(c); emit(s, 'crow', { x: c.x });
    }
  }
  const child = s.helpers.child;
  for (const c of s.crows) {
    if (!c.flee) {
      const near = Math.hypot(s.me.x - c.x, s.me.y - c.y) < SCARE || (child.hired && Math.hypot(child.x - c.x, child.y - c.y) < CHILD_SCARE) || inRain(s, c.x, Math.max(0, c.y));
      if (near && c.y > -1) { c.flee = true; c.eating = false; c.tx = c.x + (c.x < s.cols / 2 ? -4 : 4); c.ty = -3; s.stats.scared++; emit(s, 'scare', { x: c.x, y: c.y }); continue; }
      if (c.target < 0 || !(s.st[c.target] === LYING || s.st[c.target] === STAND)) { c.eating = false; if (!pickTarget(s, c)) { c.flee = true; c.tx = c.x; c.ty = -3; continue; } }
      if (!c.eating) {
        const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy), sp = CROW_FLY * DT;
        if (d <= sp) { c.x = c.tx; c.y = c.ty; c.eating = true; emit(s, 'land', { x: c.x, y: c.y }); } else { c.x += dx / d * sp; c.y += dy / d * sp; }
      } else {
        const i = c.target, bite = Math.min(s.grain[i], CROW_EAT * DT);
        s.grain[i] -= bite; s.stats.eaten += bite;
        if (s.grain[i] <= 0.02) { s.stats.eaten += s.grain[i]; s.grain[i] = 0; s.st[i] = GONE; emit(s, 'eaten', { x: c.x, y: c.y }); c.target = -1; c.eating = false; }
      }
    } else {
      const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy), sp = CROW_FLY * 1.4 * DT;
      if (d <= sp) c.gone = true; else { c.x += dx / d * sp; c.y += dy / d * sp; }
    }
  }
  s.crows = s.crows.filter(c => !c.gone);
}
// A crow goes for lying sheaves first (easy pickings), else standing wheat, and prefers the side the rain reaches last; never one another crow is on, never the hare's nest.
function pickTarget(s, c) {
  const taken = new Set(s.crows.map(o => o.target));
  let best = -1, bd = Infinity;
  for (const want of [LYING, STAND]) {
    for (let i = 0; i < s.st.length; i++) if (s.st[i] === want && !taken.has(i) && !(s.nestAlive && s.nest.includes(i))) { const d = Math.hypot(cx(s, i) - c.x, cy(s, i) - c.y) + s.r() * 3 - (s.lines - lineAt(s, i)) * -1.5; if (d < bd) { bd = d; best = i; } }
    if (best >= 0) break;
  }
  if (best < 0) return false;
  c.target = best; c.tx = cx(s, best) + (s.r() - 0.5) * 0.3; c.ty = cy(s, best) + (s.r() - 0.5) * 0.3; return true;
}

function nearest(s, a, test) {
  let best = -1, bd = Infinity;
  for (let i = 0; i < s.st.length; i++) if (test(i)) { const d = Math.hypot(cx(s, i) - a.x, cy(s, i) - a.y); if (d < bd) { bd = d; best = i; } }
  return best;
}
const homeSpot = (s, h, k) => ({ x: Math.max(0.6, Math.min(s.cols - 0.6, s.cart.x + k)), y: s.rows + LANE * 0.6 });

// How each neighbour works.
const ACT = {
  strong(s, h) {
    const P = HELP.strong;
    if ((h.think -= DT) <= 0 || h.tx === null) {
      h.think = 0.4;
      const i = h.carryN < P.carry ? nearest(s, h, j => s.st[j] === LYING) : -1;
      if (i >= 0) { h.tx = cx(s, i); h.ty = cy(s, i); h.back = false; } else if (h.carryN > 0) h.back = true; else { const p = homeSpot(s, h, -1.2); h.tx = p.x; h.ty = p.y; h.back = false; }
    }
    if (h.carryN >= P.carry) h.back = true;
    if (h.back) { h.tx = s.cart.x; h.ty = s.cart.y; }
    move(s, h, h.tx, h.ty, P.speed, P.wade);
    gather(s, h, P.carry, 'strong');
    const before = h.carryN; unload(s, h, 'strong'); if (before && !h.carryN) { h.think = 0; h.back = false; }
  },
  fast(s, h) {
    const P = HELP.fast;
    // Cut and carry a small load. Cutting alone leaves grain for the crows, not the cart.
    // Once returning, keep the cart as the goal until the load is delivered.
    if (h.carryN >= P.carry) h.back = true;
    if (h.back) { h.tx = s.cart.x; h.ty = s.cart.y; }
    else if ((h.think -= DT) <= 0 || h.tx === null || s.st[idx(s, h.tx, h.ty)] === GONE) {
      h.think = 0.3;
      const safe = j => !(s.nestAlive && s.nest.includes(j));
      let i = nearest(s, h, j => s.st[j] === LYING && safe(j));
      if (i < 0) i = nearest(s, h, j => s.st[j] === STAND && safe(j));
      if (i >= 0) { h.tx = cx(s, i); h.ty = cy(s, i); }
      else if (h.carryN) h.back = true;
      else { const p = homeSpot(s, h, 1.4); h.tx = p.x; h.ty = p.y; }
    }
    if (h.tx === null) { h.tx = s.cart.x; h.ty = s.cart.y; }
    move(s, h, h.tx, h.ty, P.speed, P.wade);
    h.cutting = h.back ? 0 : swing(s, h, P.cut, 'fast');
    gather(s, h, P.carry, 'fast');
    const before = h.carryN; unload(s, h, 'fast'); if (before && !h.carryN) { h.think = 0; h.tx = null; h.back = false; }
  },
  child(s, h) {
    const P = HELP.child;
    let best = null, bd = Infinity;
    for (const c of s.crows) if (!c.flee && c.y > -0.5) { const d = Math.hypot(c.x - h.x, c.y - h.y); if (d < bd) { bd = d; best = c; } }
    if (best) { h.tx = best.x; h.ty = best.y; }
    else if (h.carryN) { h.tx = s.cart.x; h.ty = s.cart.y; }
    else if ((h.think -= DT) <= 0 || h.tx === null) {
      h.think = 0.4;
      const i = nearest(s, h, j => s.st[j] === LYING && soakAt(s, j) > s.t + 1);
      if (i >= 0) { h.tx = cx(s, i); h.ty = cy(s, i); } else { const p = homeSpot(s, h, 2.2); h.tx = p.x; h.ty = p.y; }
    }
    move(s, h, h.tx, h.ty, P.speed, P.speed);
    if (!best) gather(s, h, P.carry, 'child');
    const before = h.carryN; unload(s, h, 'child'); if (before && !h.carryN) h.think = 0;
  },
  old(s, h) { const p = homeSpot(s, h, 0.9); h.tx = p.x; h.ty = s.cart.y - 0.1; move(s, h, h.tx, h.ty, 1.2, 1.2); },
};

// A short fingerprint of the state, for the determinism check.
export function digest(s) {
  let h = 2166136261;
  const mix = v => { h ^= Math.round(v * 1000) | 0; h = Math.imul(h, 16777619) >>> 0; };
  mix(s.t); mix(s.me.x); mix(s.me.y); mix(s.me.carry); mix(s.cart.grain); mix(s.cart.x); for (let i = 0; i < s.st.length; i++) mix(s.st[i] * 7 + s.grain[i]);
  for (const c of s.crows) { mix(c.x); mix(c.y); }
  for (const id of HELPERS) { const a = s.helpers[id]; mix(a.x); mix(a.y); mix(a.carry); }
  return h.toString(16);
}
export const counts = s => { let stand = 0, lying = 0; for (const v of s.st) { if (v === STAND) stand++; else if (v === LYING) lying++; } return { stand, lying }; };
export const center = (s, i) => ({ x: cx(s, i), y: cy(s, i) });
