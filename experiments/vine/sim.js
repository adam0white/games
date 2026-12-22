// Night Vine's rules. Pure: runs in the page and in Node (bots.mjs). 30 ticks a second, one seed per bed.
// The vine grows only in lamplight and bends toward the lamp. A night ends at dawn. Bindweed heads for the same
// window, creeps in the dark and runs in the light, and comes back faster after each cut.
import { gradient } from '../kit/curve.js';

export const DT = 1 / 30;
export const REACH = 118;        // the lamp lights this far; full strength inside CORE
export const CORE = 66;
export const WARM = 32;          // a lamp this near a tip thaws frost for it
export const BEDS = 15;
const INTERNODE = 11;
const FROST = 0.2;               // growth through an unwarmed frosted pane
const LONG_REST = 0.9;           // minimum seconds after a cut with the longer rest setting
const DAILY_REST_FROM = '2026-12-12';  // first local glasshouse with the option, after 2026-12-11 00:00 UTC worldwide
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clampAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

// One gradient for every scalar difficulty touches (kit/curve.js). progress = bed number - 1; the endless arbour
// keeps counting. The bounds are promises: a night is never shorter than 1.08 times the bed's par (the time a
// direct, well-lit route takes), bindweed never outgrows the fastest plant in light.
export const CURVE = gradient({ half: 3 }, {
  slack: { start: 2.4, limit: 1.12, hard: [1.08, 3.4] },   // night length as a multiple of par
  weed: { start: 0.6, limit: 0.9, hard: [0, 1.2] },      // bindweed speed in full light, as a share of 35 units/s
  creep: { start: 0.42, limit: 0.56, hard: [0, 0.8] },    // the share of that speed it keeps in the dark
  regrow: { start: 3.2, limit: 1.5, hard: [LONG_REST, 4] }, // base seconds before anger shortens the rest
  wilt: { start: 11, limit: 5.5, hard: [5, 12] },         // seconds of full shade a flower survives
});
export const PACE = { calm: { slack: 1.3, weed: 0.85 }, brisk: {} };   // a setting (kit/settings.js): multiplies values
// The Bindweed setting (2026-12-22): 'gentle' runs bindweed at this share of its speed on the same bed. Off by default;
// a gentle run keeps no star, no arbour best and no daily result (main.js). Nothing else reads it, so 'classic' is unchanged.
export const GENTLE = 0.6;
// The daily takes the new fork rule from this day (UTC day of the shared daily); earlier glasshouses keep the old one, so
// one shared bed gives the same result before and after a deploy. The campaign and the arbour take it at once.
export const FORK_FROM = '2026-12-26';
// The third star is still open: every flower alive and no trellis eye held by bindweed (the page's moon-star cue asks).
export const thirdStarOpen = s => s.flowers.every(f => !f.dead) && s.arms.every(a => a.choked < 0);

// Three plants. rate: units/s in full light. turn: radians a tick. leaf: leaf size. hardy: frost does not slow it.
export const PLANTS = {
  grape: { rate: 35, turn: 0.105, leaf: 1, hardy: false },
  jasmine: { rate: 47, turn: 0.07, leaf: 0.72, hardy: false },
  ivy: { rate: 29, turn: 0.15, leaf: 1.12, hardy: true },
};

// The fifteen beds. w: window. arms: trellis eyes that bear grapes. flowers: x of each pot on the bench.
// weeds: [x, y] where bindweed roots. frost: [x, y, r] cold panes. bough: an old branch already shading flower 0.
const beds = [
  { w: [240, 95] },
  { w: [126, 86], arms: [[222, 249]] },
  { w: [262, 100], weeds: [[338, 196]] },
  { w: [235, 81], arms: [[106, 273]], flowers: [279], bough: true },
  { w: [112, 92], arms: [[236, 236]], weeds: [[26, 180]] },
  { w: [176, 70], arms: [[262, 262]], frost: [[222, 170, 54]] },
  { w: [262, 92], arms: [[232, 292], [120, 205]], weeds: [[338, 210]], plant: 'jasmine' },
  { w: [96, 84], arms: [[236, 276]], flowers: [262], weeds: [[30, 176]], frost: [[120, 190, 50]] },
  { w: [180, 66], arms: [[100, 258], [252, 196]], weeds: [[22, 190], [338, 300]] },
  { w: [252, 86], arms: [[110, 262], [226, 222]], weeds: [[338, 196]], frost: [[196, 150, 62]], plant: 'ivy' },
  { w: [108, 80], arms: [[230, 290], [112, 226], [228, 168]], flowers: [84], weeds: [[338, 250]], bough: true },
  { w: [258, 98], arms: [[96, 280], [238, 240]], flowers: [70, 296], weeds: [[338, 214]], frost: [[250, 170, 46]], plant: 'jasmine' },
  { w: [180, 62], arms: [[92, 250], [268, 250], [180, 170]], weeds: [[22, 230], [338, 180]], frost: [[180, 118, 44]] },
  { w: [92, 96], arms: [[250, 286], [246, 180], [130, 196]], flowers: [322], weeds: [[338, 160], [22, 300]], plant: 'ivy', frost: [[150, 140, 52]] },
  { w: [246, 72], arms: [[100, 290], [240, 250], [108, 178]], flowers: [72, 290], weeds: [[338, 240], [22, 140]], frost: [[236, 150, 48]], bough: true },
];

function random(s) {
  s.random = (Math.imul(1664525, s.random) + 1013904223) >>> 0;
  return s.random / 4294967296;
}

function node(s, parent, x, y, depth, leaf, weed = false) {
  const n = { x, y, parent, alive: true, born: s.time, depth, leaf, weed,
    size: (weed ? 9 + random(s) * 4 : ((depth ? 12 : 16) + random(s) * 8) * s.plant.leaf), phase: random(s) * 2 * Math.PI };
  s.nodes.push(n);
  return s.nodes.length - 1;
}

function shoot(s, i, depth, angle, budget = Infinity, weed = false) {
  const n = s.nodes[i];
  return { node: i, x: n.x, y: n.y, depth, angle, budget, length: 0, weed, sleep: 0, lit: 0,
    count: 0, fork: 3 + Math.floor(random(s) * 3), lean: random(s) < 0.5 ? -1 : 1 };
}

function plant(s) {
  const trunk = [[153,440],[151,429],[153,418],[156,407],[155,396],[151,385],
    [148,374],[149,363],[154,352],[158,341],[158,330]];
  let top = -1;
  for (const [i, [x, y]] of trunk.entries()) {
    top = node(s, top, x, y, 0, i % 2 ? (i % 4 === 1 ? 1 : -1) : 0);
  }
  s.tips.push(shoot(s, top, 0, -Math.PI / 2));
  let fork = 5;
  for (const [x, y, leaf] of [[141,381,-1],[132,378,0],[123,371,1],[118,361,-1]]) {
    fork = node(s, fork, x, y, 1, leaf);
  }
  s.tips.push(shoot(s, fork, 1, -2.2, 3));
  for (const n of s.nodes) n.born = -3;
}

// A generated bed for the endless arbour and the daily glasshouse: more on it as the gradient rises.
function generate(s, progress) {
  const right = random(s) < 0.5, side = on => (on === right ? 1 : -1);
  const armCount = progress < 1 ? 1 : 2 + (random(s) < Math.min(0.6, progress / 14) ? 1 : 0);
  const arms = Array.from({ length: armCount }, (_, i) => [180 + side(i % 2 === 0) * (62 + 34 * random(s)), 292 - i * 58 + 14 * random(s)]);
  const w = [96 + 168 * random(s), 68 + 26 * random(s)];
  const weeds = [];
  const weedCount = progress < 2 ? 0 : progress < 7 ? 1 : 2;
  for (let i = 0; i < weedCount; i++) weeds.push([i % 2 === (w[0] > 180 ? 0 : 1) ? 22 : 338, 110 + 150 * random(s)]);
  const frost = progress >= 4 && random(s) < 0.6 ? [[120 + 120 * random(s), 130 + 60 * random(s), 42 + 14 * random(s)]] : [];
  const flowers = progress < 3 ? [right ? 62 : 298] : random(s) < 0.5 ? [60, 300] : [right ? 62 : 298];
  const roll = random(s), plantKind = progress < 3 || roll < 0.5 ? 'grape' : roll < 0.75 ? 'jasmine' : 'ivy';
  return { w, arms, flowers, weeds, frost, plant: plantKind };
}

// The time a direct, fully lit route takes: pot to each trellis eye from the lowest up, then the window.
function parFor(s) {
  let at = { x: 158, y: 330 }, length = 0;
  for (const stop of [...s.arms].sort((a, b) => b.y - a.y).concat(s.window)) { length += dist(at, stop); at = stop; }
  return length / s.plant.rate + 1.5 * s.arms.length + 1.5;
}

// mode: 'bed' (the fifteen), 'endless' (level is the span) or 'daily' (seed is the day). pace: 'brisk' or 'calm'.
// The seed the page plants each numbered bed with (growth noise; the layout is fixed per bed). Every player meets these
// fifteen, so bots.mjs holds each to its own line: the skilled gardener takes three stars at three reaction speeds on
// both nights, and the casual one opens the next bed most of the time. Picked by search, not by hand.
const PLANTED = [9002, 9273, 9544, 9815, 10086, 10357, 10628, 121765, 11170, 90631, 11712, 11983, 28092, 12525, 68229];
export const bedSeed = level => PLANTED[level - 1] ?? 8731 + level * 271;

export function createBed(level = 1, seed = 1, mode = 'bed', { pace = 'brisk', rest = 'classic', day = '', weed = 'classic', fork = 'last' } = {}) {
  if (mode === true) mode = 'endless'; else if (!mode) mode = 'bed';
  level = Math.max(1, Math.trunc(level) || 1);
  const restLocked = mode === 'daily' && day < DAILY_REST_FROM;
  const s = { level, seed: seed >>> 0, random: seed >>> 0, mode, endless: mode === 'endless', pace, time: 0, status: 'growing',
    restLocked, rest: restLocked ? 'classic' : rest,
    nodes: [], tips: [], lamp: { x: 150, y: 300 }, window: null, arms: [], flowers: [], frost: [], anger: 1, weedCuts: 0, grown: 0 };
  const progress = mode === 'bed' ? Math.min(level, BEDS) - 1 : mode === 'daily' ? 9 : level + 1;
  s.progress = progress;
  s.tune = CURVE.at(progress, { mode: PACE[pace] ?? {} });
  // fork 'lead' (the page asks for it, 2026-12-22): two stems cut at one joint leave the leading shoot's bud. The default stays
  // 'last' because the daily's fairness filter (gardener.js fairSeed) plays beds with the defaults, and two dailies in 2027
  // would have drawn another bed under the new rule.
  if (fork === 'lead' && !(mode === 'daily' && day < FORK_FROM)) s.lead = true;
  if (weed === 'gentle') { s.gentle = true; s.tune = { ...s.tune, weed: s.tune.weed * GENTLE }; }
  const layout = mode === 'bed' ? beds[Math.min(level, BEDS) - 1] : generate(s, progress);
  s.kind = layout.plant ?? 'grape';
  s.plant = PLANTS[s.kind];
  const [x, y] = layout.w;
  s.window = { x, y, reached: false };
  s.arms = (layout.arms ?? []).map(([x, y]) => ({ x, y, grip: -1, fruit: 0, ripe: false, choked: -1 }));
  s.flowers = (layout.flowers ?? []).map(x => ({ x, y: 426, shade: 0, stress: 0, dead: false }));
  s.frost = (layout.frost ?? []).map(([x, y, r]) => ({ x, y, r }));
  plant(s);
  if (layout.bough && s.flowers.length) {
    // An old bough already shades the first flower. It bears no growing tip until the player prunes it.
    const flower = s.flowers[0];
    const direction = Math.sign(flower.x - s.nodes[4].x);
    const reach = flower.x - direction * 10;
    let parent = 4;
    const joints = Math.round(Math.abs(reach - s.nodes[parent].x) / INTERNODE);
    for (let i = 1; i <= joints; i++) {
      const f = i / joints;
      parent = node(s, parent, 155 + (reach - 155) * f, 396 - 24 * Math.sin(f * 1.6), 1, i % 2 || i === joints ? direction : -direction);
      s.nodes[parent].born = -3;
    }
    for (let i = 1; i <= 3; i++) {
      parent = node(s, parent, reach + Math.sin(i * 0.9) * 3, 372 - 9 * i, 1, direction);
      s.nodes[parent].born = -3;
    }
    flower.shade = shadeAt(s, flower.x, flower.y);
    flower.stress = 0.3;
  }
  s.roots = [];
  for (const [wx, wy] of layout.weeds ?? []) {
    const root = node(s, -1, wx, wy, 0, 0, true);
    s.nodes[root].born = -3;
    s.roots.push(root);
    s.tips.push(shoot(s, root, 0, Math.atan2(s.window.y - wy, s.window.x - wx), Infinity, true));
  }
  s.par = parFor(s);
  s.night = s.par * s.tune.slack;
  s.mark = s.par * (1 + 0.2 * (s.tune.slack - 1));   // home before the moon passes this: the third star
  return s;
}

export function aim(s, x, y) {
  if (Number.isFinite(x) && Number.isFinite(y)) {
    s.lamp.x = clamp(x, 12, 348);
    s.lamp.y = clamp(y, 27, 425);
  }
}

// Lamplight at a point: 1 inside CORE, fading to nothing at REACH.
export const lightAt = (s, p) => clamp((REACH - dist(s.lamp, p)) / (REACH - CORE), 0, 1);
export const frostAt = (s, p) => s.frost.some(f => dist(f, p) < f.r);

// Overlapping leaf silhouettes intercept successive fractions of the overhead light.
function shadeFrom(s, x, y, gone) {
  let sunlight = 1;
  for (let i = 0; i < s.nodes.length; i++) {
    const n = s.nodes[i];
    if (!n.alive || !n.leaf || n.y >= y - 4 || gone?.[i]) continue;
    const size = n.size * clamp((s.time - n.born) / 0.95, 0, 1);
    if (!size) continue;
    const centre = n.x + n.leaf * size * 0.53;
    const cover = 1 - Math.abs(x - centre) / (size * 0.78);
    if (cover > 0) sunlight *= 1 - 0.72 * cover;
  }
  return 1 - sunlight;
}
export const shadeAt = (s, x, y) => shadeFrom(s, x, y, null);

function grow(s, tip) {
  if (tip.sleep > 0) { tip.sleep -= DT; tip.lit = 0; return; }
  const goal = tip.weed ? s.window : s.lamp;
  const dx = goal.x - tip.x;
  const dy = goal.y - tip.y;
  const distance = Math.hypot(dx, dy);
  const light = lightAt(s, tip);
  tip.lit = light;
  // Frost is read before a tip that is not growing returns: a lamp held right on a frozen tip thaws it (sweep 2026-12-02).
  const cold = frostAt(s, tip) && !(s.plant.hardy && !tip.weed) && dist(s.lamp, tip) > WARM ? FROST : 1;
  tip.cold = cold < 1;
  if (!tip.weed && (distance < 8 || light <= 0)) return;
  const n = s.nodes[tip.node];
  const lateral = tip.depth ? tip.lean * (0.25 + 0.55 * tip.budget / 7) : 0;
  const heading = Math.atan2(dy, dx) + lateral + Math.sin(n.phase + tip.length / 18) * (tip.weed ? 0.5 : 0.09);
  const turn = tip.weed ? 0.09 : s.plant.turn;
  tip.angle += clamp(clampAngle(heading - tip.angle), -turn, turn);
  // Light at the tip drives extension. Old wood stays where it formed.
  const rate = tip.weed
    ? 35 * s.tune.weed * s.anger * (s.tune.creep + (1 - s.tune.creep) * light)
    : s.plant.rate * (tip.depth ? 0.62 : 1) * light * (1 - 0.3 * shadeAt(s, tip.x, tip.y)) * clamp((distance - 6) / 14, 0.14, 1);
  const step = DT * rate * cold;
  tip.x = clamp(tip.x + step * Math.cos(tip.angle), 10, 350);
  tip.y = clamp(tip.y + step * Math.sin(tip.angle), 25, 435);
  tip.length = dist(tip, n);
  if (!tip.weed) s.grown += step;
  if (tip.length < INTERNODE) return;
  tip.count++;
  const leaf = tip.count % 2 ? (tip.count % 4 === 1 ? 1 : -1) : 0;
  tip.node = node(s, tip.node, tip.x, tip.y, tip.depth, leaf, tip.weed);
  tip.length = 0;
  tip.budget--;
  if (!tip.weed && tip.depth === 0 && tip.count >= tip.fork) {
    // Lateral buds inherit the parent's heading, then curve toward the lamp.
    const angle = tip.angle + tip.lean * 1.25;
    const offshoot = shoot(s, tip.node, 1, angle, 4 + Math.floor(random(s) * 4));
    offshoot.lean = tip.lean;
    s.tips.push(offshoot);
    tip.lean *= -1;
    tip.fork = tip.count + 4 + Math.floor(random(s) * 3);
  }
}

function tend(s, from) {
  for (const arm of s.arms) {
    if (arm.grip === -1 && arm.choked === -1) {
      const tip = s.tips.find(t => dist(t, arm) <= 19 && dist(s.nodes[t.node], arm) <= 25);
      if (tip?.weed) arm.choked = tip.node;
      else if (tip) arm.grip = tip.node;
    }
    if (arm.grip >= 0 && !arm.ripe) {
      const illumination = clamp(1 - dist(s.lamp, arm) / 100, 0, 1);
      arm.fruit = Math.min(1, arm.fruit + illumination * DT / 1.35);
      arm.ripe = arm.fruit === 1;
    }
  }
  for (const flower of s.flowers) {
    if (flower.dead) continue;
    flower.shade = shadeAt(s, flower.x, flower.y);
    flower.stress = clamp(flower.stress + DT * (flower.shade - 0.38) / (s.tune.wilt * 0.62), 0, 1);
    if (flower.stress >= 1) flower.dead = true;
  }
  // The window goes to the tip that crossed its edge first within this tick, and only before dawn (sweep 2026-12-02:
  // the order of the checks used to decide a close finish). A tie between the vine and the bindweed goes to the bindweed.
  let first = null;
  for (const tip of s.tips) {
    if (dist(tip, s.window) >= WINDOW) continue;
    const at = s.time - DT * (1 - crossing(from?.get(tip) ?? tip, tip, s.window));
    if (!first || at < first.at || (at === first.at && tip.weed)) first = { at, weed: tip.weed };
  }
  if (first && first.at <= s.night) {
    if (first.weed) { s.status = 'choked'; return; }
    s.window.reached = true;
    s.status = 'won';
  } else if (s.time >= s.night) s.status = 'dawn';
}
export const WINDOW = 22;
// Where along the step from a to b a tip first comes within WINDOW of the window w: 0 at a, 1 at b.
function crossing(a, b, w) {
  const dx = b.x - a.x, dy = b.y - a.y, fx = a.x - w.x, fy = a.y - w.y;
  const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - WINDOW * WINDOW;
  if (C <= 0 || !A) return 0;
  return clamp((-B - Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A), 0, 1);
}

export function tick(s) {
  if (s.status !== 'growing') return;
  s.time += DT;
  const tips = s.tips.slice(), from = new Map(tips.map(t => [t, { x: t.x, y: t.y }]));
  for (const tip of tips) grow(s, tip);
  s.tips = s.tips.filter(t => t.budget > 0);
  tend(s, from);
}

// Stars for a finished bed: the window; every bunch ripe and every flower alive; and, with those, home before
// the moon's mark. Dashing for the window alone is one star.
export function stars(s) {
  if (s.status !== 'won') return 0;
  const kept = s.arms.every(a => a.ripe) && s.flowers.every(f => !f.dead);
  return 1 + (kept ? 1 : 0) + (kept && s.time <= s.mark ? 1 : 0);
}

function pointDistance(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function crosses(a, b, c, d) {
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return true;
  return Math.min(pointDistance(c, a, b), pointDistance(d, a, b),
    pointDistance(a, c, d), pointDistance(b, c, d)) <= 4;
}
const rooted = (s, n) => n.parent < 0 || (!n.weed && n.parent < 1);

// A flick from (x1, y1) to (x2, y2) cuts every stem it crosses, the player's and the bindweed's alike.
// Returns the number of pieces that fell. s.lastCut says how many were bindweed.
export function prune(s, x1, y1, x2, y2) {
  const a = { x: x1, y: y1 }, b = { x: x2, y: y2 };
  s.lastCut = { vine: 0, weed: 0 };
  if (s.status !== 'growing' || dist(a, b) < 15) return 0;
  const buds = new Map();
  let removed = 0;
  // Parents always precede their children. One pass severs every descendant.
  for (const n of s.nodes) {
    if (!n.alive || rooted(s, n)) continue;
    const p = s.nodes[n.parent];
    if (p.alive && !crosses(a, b, p, n)) continue;
    n.alive = false;
    removed++;
    s.lastCut[n.weed ? 'weed' : 'vine']++;
    // Two stems cut at one fork leave one bud: the leading shoot's, which grows without limit. (Without s.lead the
    // later node wins, so a flick across the trunk and its first side branch left a five-joint bud and then no tip at all.)
    if (p.alive && !(s.lead && buds.get(n.parent)?.depth < n.depth)) buds.set(n.parent, n);
  }
  // A flick through the unfinished last internode also trims that shoot.
  for (const t of s.tips) {
    const p = s.nodes[t.node];
    if (p.alive && t.length > 1 && t.sleep <= 0 && crosses(a, b, p, t)) {
      t.budget = 0;
      if (!(s.lead && buds.get(t.node)?.depth < t.depth)) buds.set(t.node, { depth: t.depth, weed: t.weed });
      removed++;
      s.lastCut[t.weed ? 'weed' : 'vine']++;
    }
  }
  s.tips = s.tips.filter(t => s.nodes[t.node].alive && t.budget > 0);
  let angered = false;
  for (const [i, { depth, weed }] of buds) {
    const p = s.nodes[i];
    if (s.tips.some(t => t.node === i)) continue;
    if (weed) {
      // Cut bindweed rests, then shoots again from the cut, faster than before.
      const bud = shoot(s, i, 0, Math.atan2(s.window.y - p.y, s.window.x - p.x), Infinity, true);
      s.tips.push(bud);
      angered = true;
    } else {
      const base = s.nodes[p.parent] ?? p;
      s.tips.push(shoot(s, i, depth, Math.atan2(p.y - base.y, p.x - base.x), depth ? 5 : Infinity));
    }
  }
  if (angered) {
    // Every cut makes the bindweed angrier: it rests for less time and runs faster, up to three times its speed.
    s.weedCuts++; s.anger = Math.min(3, s.anger * 1.22);
    const rest = Math.max(s.rest === 'long' ? LONG_REST : 0, s.tune.regrow / s.anger);
    for (const t of s.tips) if (t.weed && t.count === 0 && t.sleep <= 0 && t.length === 0) t.sleep = rest;
  }
  for (const arm of s.arms) {
    if (arm.grip >= 0 && !s.nodes[arm.grip].alive) Object.assign(arm, { grip: -1, fruit: 0, ripe: false });
    if (arm.choked >= 0 && !s.nodes[arm.choked].alive) arm.choked = -1;
  }
  return removed;
}

// ---- What the screen teaches. The page draws it as a finger while a rule is new (the Guide setting).
export const CUE = { leadIdle: 2.2, flickAfter: 1, afterCut: 0.6, stall: 1, near: 20 };

// When the finger shows the plan (the page's steer() and bots.mjs both run this). g carries the timing from frame to frame:
// { idle, threat, planned, plannedAt, tipAt, stalled }. A flick shows once its threat has lasted CUE.flickAfter; a carry
// shows after CUE.leadIdle seconds with no input, or at once when the growing tip has stopped (sweep 2026-12-02: a
// player who did each carry as shown waited 2.2 s at every stop and lost four of the first seven beds).
export function guide(s, g, dt, elapsed, { started = true, teachWeed = false } = {}) {
  g.idle += dt;
  if (elapsed - g.plannedAt >= .25 || g.plannedAt < 0) {
    const tip = leader(s);
    g.stalled = !!(tip && ((g.tipAt && Math.hypot(tip.x - g.tipAt.x, tip.y - g.tipAt.y) < CUE.stall) || dist(tip, s.lamp) < CUE.near));
    g.tipAt = tip && { x: tip.x, y: tip.y };
    // A shaded flower can otherwise occupy the finger until bindweed wins the daily.
    g.planned = (teachWeed ? weedCut(s, Infinity) : null) ?? cue(s);
    g.plannedAt = elapsed;
  }
  g.threat = g.planned?.kind === 'flick' ? g.threat + dt : 0;
  if (!g.planned) return null;
  if (g.planned.kind === 'flick') return g.threat >= CUE.flickAfter ? g.planned : null;
  return (!started ? elapsed >= .7 : g.idle >= CUE.leadIdle || g.stalled) ? g.planned : null;
}
// A cut is not a carry: after one the next carry waits CUE.afterCut at most, not the whole CUE.leadIdle.
export function afterCut(g, idleBefore) { g.idle = Math.max(idleBefore, CUE.leadIdle - CUE.afterCut); }

// What a flick from a to b would do, without changing the bed.
export function previewCut(s, x1, y1, x2, y2) {
  const a = { x: x1, y: y1 }, b = { x: x2, y: y2 };
  const gone = new Uint8Array(s.nodes.length);
  let removed = 0, weed = 0;
  s.nodes.forEach((n, i) => {
    if (!n.alive || rooted(s, n)) return;
    const p = s.nodes[n.parent];
    if (gone[n.parent] || crosses(a, b, p, n)) { gone[i] = 1; removed++; if (n.weed) weed++; }
  });
  const shade = s.flowers.map(f => shadeFrom(s, f.x, f.y, gone));
  const fruit = s.arms.some(arm => arm.grip >= 0 && gone[arm.grip]);
  return { removed, weed, shade, fruit };
}
function across(s, i, half = 22) {
  const n = s.nodes[i], p = s.nodes[n.parent];
  const mx = (n.x + p.x) / 2, my = (n.y + p.y) / 2, len = Math.hypot(n.x - p.x, n.y - p.y) || 1;
  const ux = -(n.y - p.y) / len * half, uy = (n.x - p.x) / len * half;
  // Both ends stay on the bed, where a finger can start and end.
  const sx = clamp(mx, 8 + Math.abs(ux), 352 - Math.abs(ux)), sy = clamp(my, 8 + Math.abs(uy), 472 - Math.abs(uy));
  return { from: { x: sx - ux, y: sy - uy }, to: { x: sx + ux, y: sy + uy } };
}

// The cut that clears every shaded flower while dropping the least wood, as a flick across one stem.
function shadeCut(s) {
  if (!s.flowers.some(f => !f.dead && f.shade > 0.38)) return null;
  let best = null;
  for (let i = 1; i < s.nodes.length; i++) {
    const n = s.nodes[i];
    if (!n.alive || rooted(s, n) || !s.nodes[n.parent].alive) continue;
    const { from, to } = across(s, i);
    const view = previewCut(s, from.x, from.y, to.x, to.y);
    if (!view.removed || view.shade.some((v, k) => !s.flowers[k].dead && v > 0.3)) continue;
    const cost = view.removed - 2 * view.weed + (view.fruit ? 1000 : 0) + (n.depth === 0 && !n.weed ? 40 : 0);
    if (!best || cost < best.cost) best = { cost, from, to };
  }
  return best && { kind: 'flick', why: 'shade', from: best.from, to: best.to };
}

// The first cuttable piece of the bindweed whose tip is nearest its prize: a flick there sets it back furthest.
export function weedCut(s, within = 110) {
  let worst = null;
  for (const t of s.tips) {
    if (!t.weed || t.sleep > 0) continue;
    const prize = Math.min(dist(t, s.window), ...s.arms.filter(a => a.grip < 0 && a.choked < 0).map(a => dist(t, a) + 30));
    if (prize < within && (!worst || prize < worst.prize)) worst = { prize, t };
  }
  const choke = s.arms.find(a => a.choked >= 0);
  let i = worst ? worst.t.node : choke ? choke.choked : -1;
  if (i < 0) return null;
  while (s.nodes[i].parent >= 0 && s.nodes[s.nodes[i].parent].parent >= 0) i = s.nodes[i].parent;
  if (s.nodes[i].parent < 0) return null;   // nothing has grown from the root yet
  return { kind: 'flick', why: 'weed', ...across(s, i, 24) };
}
export const leader = s => s.tips.find(t => !t.weed && t.depth === 0) ?? s.tips.find(t => !t.weed) ?? null;

// The next thing to do, as the screen shows it: a flick that saves a flower or sets the bindweed back, else where
// to carry the lamp. Null while the lamp is already doing its job.
export function cue(s) {
  if (s.status !== 'growing') return null;
  const cut = shadeCut(s) ?? weedCut(s);
  if (cut) return cut;
  const ripening = s.arms.find(a => a.grip >= 0 && !a.ripe);
  if (ripening) return dist(s.lamp, ripening) < 30 ? null : { kind: 'tap', at: { x: ripening.x, y: ripening.y } };
  const tip = leader(s);
  if (!tip) return null;
  const target = [...s.arms].filter(a => a.grip < 0 && a.choked < 0).sort((a, b) => dist(tip, a) - dist(tip, b))[0] ?? s.window;
  // In a cold pane the lamp has to stay close to thaw the tip.
  const chill = frostAt(s, tip) && !s.plant.hardy;
  const gap = dist(tip, target), lead = Math.min(gap, chill ? 26 : 62);
  const to = { x: tip.x + (target.x - tip.x) / (gap || 1) * lead, y: tip.y + (target.y - tip.y) / (gap || 1) * lead };
  if (dist(s.lamp, to) < (lead === gap ? 6 : chill ? 10 : 26) && tip.lit > 0.5) return null;
  return { kind: 'lead', from: { x: tip.x, y: tip.y }, to, at: to };
}
