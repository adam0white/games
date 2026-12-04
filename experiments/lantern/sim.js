// Lantern: pure, seeded simulation. No DOM. One tick is 1/60 s; the only input is a target x in [0, 1].
// Story: a night is one river of length GOAL; each night is harder and every night from 2 to 20 adds one new thing.
// Nights 21 to 50 (tester t1, note #73) hold all twenty things and put one old thing up front.
// Endless: one river with no dawn. Difficulty rises continuously, with a new unlock step every 300 points.
import { grade, toward } from '../kit/curve.js?v=1';
import { nightAt } from './nights.js?v=2';

export const DT = 1 / 60;
export const GOAL = 78; // river length; about ninety seconds
export const BOAT = 0.022;
export const NIGHTS = 50;
// Round eighteen-A: a story night's own stack of values (nights.js), or null for the endless river and the tower. Round eighteen-B: a
// night past 50 (the More nights knob) has a made row too (nights.js nightAt); NIGHTS stays the story's own length.
export const nightRow = s => (!s.endless && !s.tower ? nightAt(s.stage) : null);
// A hazard is on: a story night lists it (nights.js hazards); elsewhere it comes at its level, as before.
const has = (s, lv, at, name) => { const T = nightRow(s); return T ? T.has[name] === true : lv >= at; };
const FIRST_ROW = 2.2;
// Powers are rare pickups: boost (fast and unbreakable for a moment), slow (the river slows, the way to dawn does not), size (a smaller boat four times in five, a bigger one otherwise).
// magnet (embers swim to the boat) and flare (the flame is filled and does not fade) are the lab's own two.
export const POWERS = ['boost', 'slow', 'size', 'magnet', 'flare'];
export const LAST = { boost: 2.5, slow: 5, size: 6, magnet: 7, flare: 6 };
// Hearts and the force field are abilities too (tester t1, note #121): they lie in the river only when found in the Abilities pack and switched on.
// They keep their own places in the river (the gifts below); a gift that is not switched on is laid down and left out, so a seed's river does not change.
export const GIFTS = ['heart', 'shield'];
export const ABILITIES = [...POWERS, ...GIFTS];
// Stats are bought with embers for one run. Each is a level from 0: hearts (start with more), barrier (the force field lasts 1.5 s longer a level; it was hits a shield takes),
// calm (the river runs 4% slower a level), wick (the flame fades 8% slower a level), pull (pickups are taken from further away).
// The force field (tester t1, answer to question #72): a blue pickup that for FIELD seconds pushes rocks out of the boat's way. A heart stays the spare life.
export const FIELD = 4;
// After a rebirth the story nights run faster (tester t1, answer to question #79): REBORN_PACE a rebirth, counted up to five rebirths.
export const REBORN_PACE = 0.06;
export const STATS = { hearts: 2, barrier: 2, calm: 3, wick: 3, pull: 3 }; // the top level of each
// A damaged save (review round of 2026-11-30): a number read from it is a whole number from lo to hi, and anything not finite reads as lo.
export const whole = (v, lo, hi) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; };
// lantern-stats as read: only the stats named in STATS, each from 0 to its top. The stored text keeps its format; this only reads it.
export const cleanStats = raw => Object.fromEntries(Object.keys(STATS).filter(k => raw && typeof raw === 'object' && Object.hasOwn(raw, k)).map(k => [k, whole(raw[k], 0, STATS[k])]));

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function score(s) { return Math.floor(s.t * 10 + s.extra); } // a boost on the endless river scores the extra river it covers
// The boat's size, and how far to dawn (0 to 1). Slow water credits the distance it holds back, so the count keeps its speed.
// Round eighteen-B: s.hull is the Hull knob's real boat size (mods/hull.js); unset, as on every run without the knob, it is 1.
export function boat(s) { return BOAT * (s.size ? (s.big ? 1.4 : 0.6) : 1) * (s.hull ?? 1); }
export function progress(s) { return Math.min(1, (s.y + s.bonus) / GOAL); }
// Difficulty step: the night in story, one step per 300 points in endless.
export function level(s) { return s.endless ? 1 + Math.floor(Math.floor(s.t * 10) / 300) : s.stage; }
// The tower: the river climbs in tight turns that ease as it rises, and runs dead straight for the last stretch before dawn.
export const FLOORS = 10;
// The tower has two sectors of 50 levels. Level 1 holds night 6's things and a new thing joins every two levels.
export const LEVELS = 50;
export const SECTORS = 2;
export const towerStage = climb => Math.min(20, 6 + Math.floor((climb - 1) / 2));
export function gradeOf(s, points = s.t * 10) {
  if (s.tower) return grade(s.climb - 1, 40);
  if (s.endless) return grade(points / 300, 10);
  return grade(s.stage === 2 ? NIGHT2_STEP : s.stage - 1, 20);
}
// Round fifteen (owner: approved "ease night 2 only so the step from night 1 is smaller"): story night 2 sits half-way along the
// gradient between nights 1 and 2 (pace, row spacing, narrowing, swinging rocks), and its ice comes on ICE_NIGHT2 of rows, not ICE.
// Night 3 and later are as they were. Wherever a story night 2 river is built (Spark's night 2, Tide's stages on river 2, Duet's
// night 2 pace through nightPace) it is the eased one.
export const NIGHT2_STEP = 0.5, ICE = 0.3, ICE_NIGHT2 = 0.18;
const iceChance = s => nightRow(s)?.ice ?? ICE;
const storyPace = D => toward(1, 1 + 1.3 * 69 / 49, D);
// Keep the exact initial pace. Subtracting the limit in toward rounds it up by one ULP at D = 0.
const towerPace = D => D === 0 ? 1.2 : toward(1.2, 1.2 + 1.8 * 139 / 99, D);
const endlessPace = D => toward(1, 2.7, D);
export const nightPace = n => storyPace(gradeOf({ stage: n }));
export const climbPace = climb => towerPace(gradeOf({ tower: true, climb }));

// At D = grade(p, half), rate 1 moves p / (p + half) of the way to the limit.
// Match the old row spacing at night 50, tower level 100 and 7,200 endless points.
const STORY_SPACING_LIMIT = 1 + (1.288 * 1.15 - 1) * 69 / 49;
const TOWER_SPACING_START = 1.06; // tower level 1 starts with night 6's things
const TOWER_SPACING_LIMIT = TOWER_SPACING_START + (1.228 * (1 + 0.15 * 99 / 49) - TOWER_SPACING_START) * 139 / 99;
const ENDLESS_SPACING_LIMIT = 1 + 0.288 * 34 / 24;
export function spacingDivisor(s, D = gradeOf(s)) {
  const T = nightRow(s); if (T) return T.spacing;
  if (s.tower) return toward(TOWER_SPACING_START, TOWER_SPACING_LIMIT, D);
  if (s.endless) return toward(1, ENDLESS_SPACING_LIMIT, D);
  return toward(1, STORY_SPACING_LIMIT, D);
}
export function narrowing(s) {
  if (s.endless) return 0;
  const T = nightRow(s); if (T) return T.narrow;
  // The tower stays within the narrowing certified at level 50.
  return toward(0, s.tower ? 0.012 : 0.012 * 69 / 49, gradeOf(s));
}
export function swingChance(s, D = gradeOf(s)) {
  const T = nightRow(s); if (T) return T.swing;
  if (s.tower) return toward(0.3, 0.5, D);
  return toward(0, 0.5, D, s.endless ? 4 : 8);
}
export function centre(s, y) {
  if (s.tower) { const a = Math.max(0, Math.min(1, 1 - y / (0.85 * GOAL))); return 0.5 + a * (0.25 * Math.sin(y * 0.55 + s.p1) + 0.06 * Math.sin(y * 1.3 + s.p2)); }
  return 0.5 + 0.17 * Math.sin(y * 0.33 + s.p1) + 0.07 * Math.sin(y * 0.81 + s.p2);
}
// The river narrows all the way down. A story night pinches hard in its last tenth; the endless river keeps narrowing slowly.
export function half(s, y) {
  const k = Math.min(1, y / GOAL);
  if (s.endless) return Math.max(0.16, 0.27 - 0.07 * k - 0.012 * Math.max(0, y / GOAL - 1));
  return 0.27 - 0.07 * k - 0.035 * Math.max(0, (k - 0.88) / 0.12) - narrowing(s);
}
// The waterfall: a short stretch of fast water, from night 5 at the halfway mark and every 60 units of the endless river. fall() is how
// strong it is here, 0 to 1. Round eighteen-A (owner: "make the speed up more gradual so it's not jumpy"): on a story night it is a raised
// cosine over the night's fallLen (6 river units), so the speed rises from nothing with no sudden step, to fallPeak (+45%) at its middle.
// The endless river, Today's river and the tower keep the old half sine over 3 units at +70%, so their rivers and boards are unchanged.
export function fall(s, y) {
  let d;
  const T = nightRow(s);
  if (T) { const at = T.falls.findLast(f => y > GOAL * (f - 0.1)) ?? T.falls[0]; if (at === undefined) return 0; d = y - GOAL * at; return d >= 0 && d < T.fallLen ? Math.sin(d / T.fallLen * Math.PI) ** 2 : 0; }
  if (s.endless) d = (y + 20) % 60; else if (s.stage >= 16 && y > GOAL * 0.7) d = y - GOAL * 0.8; else if (s.stage >= 5) d = y - GOAL * 0.5; else return 0;
  return d >= 0 && d < 3 ? Math.sin(d / 3 * Math.PI) : 0;
}
export function pace(s) {
  const D = gradeOf(s);
  if (s.tower) return towerPace(D);
  if (s.endless) return endlessPace(D);
  const T = nightRow(s); if (T) return T.pace * s.hard;
  return storyPace(D) * s.hard;
}
const forwardSpeed = (s, p) => (0.62 + 0.62 * Math.min(1, s.y / GOAL)) * p * (1 + (nightRow(s)?.fallPeak ?? 0.7) * fall(s, s.y));
export function speed(s) { return forwardSpeed(s, pace(s)) * (s.boost ? 1.8 : 1) * s.calm; }

// Tabulate the distance of a boat at normal speed, including waterfalls, using the same ticks as step.
// Cache the distance once per second as needed and interpolate back to nominal points for each row.
const nominal = { endless: true, t: 0, y: 0 };
const nominalDistances = [0];
function nominalPoints(y) {
  while (nominal.y < y) {
    for (let i = 0; i < 60; i++) {
      nominal.t += DT;
      nominal.y += forwardSpeed(nominal, endlessPace(gradeOf(nominal))) * DT;
    }
    if (!Number.isFinite(nominal.y) || nominal.y <= nominalDistances.at(-1)) throw new Error('Invalid nominal endless distance');
    nominalDistances.push(nominal.y);
  }
  let lo = 0, hi = nominalDistances.length - 1;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (nominalDistances[mid] < y) lo = mid; else hi = mid;
  }
  if (lo === hi) return 0;
  return 10 * (lo + (y - nominalDistances[lo]) / (nominalDistances[hi] - nominalDistances[lo]));
}

export function reach(light) { return 0.17 + 0.6 * light; }
// Stretches of weather, each a fixed length of river that comes round again. Night 7 fog, night 9 wind, night 13 rain.
function zone(s, y, from, period, len, off, name) { return has(s, level(s), from, name) && y > 8 && (y + off) % period < len; }
export const fog = (s, y) => zone(s, y, 7, 26, 5, 18, 'fog'); // the first stretch of each starts about a tenth of the way down
export const wind = (s, y) => zone(s, y, 9, 25, 4, 13, 'wind') ? (Math.floor((y + 13) / 25) % 2 ? 1 : -1) : 0; // -1 blows left, 1 right
export const rain = (s, y) => zone(s, y, 13, 37, 6, 27, 'rain');
// Night 19 lightning, every nine seconds: -1 during the flash, 1 while the eyes recover, else 0.
export function dazzle(s) { if (!has(s, level(s), 19, 'flash')) return 0; const p = (s.t + 2) % 9; return p < 0.35 ? -1 : p < 2.4 ? 1 : 0; }
// How far the boat can see: the flame's reach, cut by fog and by the moments after lightning.
export function sight(s) { return reach(s.light) * (fog(s, s.y) ? 0.6 : 1) * (dazzle(s) > 0 ? 0.6 : 1); }

export function create(seed, stage = 1, mode = false, powers = ABILITIES, stats = {}, climb = 1, reborn = 0) { // reborn: rebirths so far; story nights only // mode: false for a story night, true for the endless river, 'tower' for the climb; climb: the tower level
  const endless = mode === true, tower = mode === 'tower';
  const st = Object.fromEntries(Object.entries(STATS).map(([k, top]) => [k, whole(stats?.[k], 0, top)]));
  const r = rng(seed), q = rng(seed ^ 0x9e3779b9); // powers draw from their own stream, so the rocks and embers of a seed never change
  const s = { seed, stage, endless, tower, climb: Math.max(1, Math.min(LEVELS * SECTORS, Math.floor(climb) || 1)), q, st, calm: 1 - 0.04 * st.calm, take: 0.05 + 0.012 * st.pull, on: powers.filter(k => POWERS.includes(k)), gifts: powers.filter(k => GIFTS.includes(k)), powers: [], nextPower: 10 + q() * 10, boost: 0, slow: 0, size: 0, magnet: 0, flare: 0, big: false, bonus: 0, extra: 0, hearts: 1 + st.hearts, ice: -9, iceSide: 1, isle: -9, warm: 0, shield: 0, field: 0, hard: mode ? 1 : 1 + REBORN_PACE * Math.max(0, Math.min(5, Math.floor(reborn) || 0)), safe: 0, nextGift: 9 + r() * 5, r, p1: r() * 6.28, p2: r() * 6.28, t: 0, y: 0, x: 0.5, light: 1, rocks: [], embers: [], next: FIRST_ROW, events: [], over: null, taken: 0, grazes: 0 };
  if (endless) s.courseRocks = [];
  s.x = centre(s, 0);
  return s;
}

// True when a pickup at (x, y) can be taken without touching this rock anywhere in the rock's travel.
function clearOf(x, y, k) {
  if (k.vy) return !(Math.abs(x - k.x0) < k.rad + k.a + 0.075 && y > k.y0 - k.rad - 0.08 && y < k.y0 + 3);
  if (k.kind === 'chaser') return Math.abs(y - k.y0) > k.rad + 0.08; // it can be anywhere across the river
  const dx = Math.max(0, Math.abs(x - k.x0) - k.a - k.len), dy = Math.max(0, Math.abs(y - k.y0) - k.b);
  return Math.hypot(dx, dy) > k.rad + 0.048;
}
const clear = (s, x, y) => (s.courseRocks ?? s.rocks).every(k => Math.abs(k.y0 - y) > 4 || clearOf(x, y, k));
function rock(x, y, rad, kind = '') { return { x, x0: x, y, y0: y, rad, kind, len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false }; }

function layRocks(s, row, y) {
  s.rocks.push(...row);
  if (!s.endless) return;
  // Pickup placement can consume different numbers of random draws. Check the seeded rock geometry
  // so drifting ice, steering and shields cannot change the draws used by later rows.
  s.courseRocks = s.courseRocks.filter(k => k.y0 >= y - 4);
  s.courseRocks.push(...row.map(k => ({ ...k })));
}

// The new thing of each later night. A row of the river is sometimes given over to one of these.
// log 6: a trunk lying out from one bank. pool 8: a whirlpool that pulls the boat in. gate 11: trunks from both banks with one gap.
// chaser 12: a rock that drifts toward the boat. hidden 15: a rock under the water that shows only when close.
// spinner 17: two rocks turning about a point. geyser 18: a spout that is deadly only while it blows. isle 20: rocks down the middle.
const SPECIAL = [[6, 'log'], [8, 'pool'], [11, 'gate'], [12, 'chaser'], [15, 'hidden'], [17, 'spinner'], [18, 'geyser'], [20, 'isle']];
function open(s, y, kind, chance) {
  // A pickup in open water beside this row.
  if (s.r() >= chance) return;
  for (let tries = 0; tries < 6; tries++) {
    const ey = y + 0.45, ec = centre(s, ey), ex = ec + (s.r() * 2 - 1) * (half(s, ey) - 0.05);
    if (clear(s, ex, ey)) { s.embers.push({ x: ex, y: ey, got: false, kind }); return; }
  }
}
// No pickup may sit where a rock is or will be: drop any earlier one this row would cover.
function cover(s, row) { const free = e => e.got || row.every(q => clearOf(e.x, e.y, q)); s.embers = s.embers.filter(free); s.powers = s.powers.filter(free); }
// A power in open water, about two a night (tester t1, 2026-11-23: powers should be rarer). Which one, and whether a size power grows the boat, is settled here and not when it is taken.
function power(s, y) {
  if (y < s.nextPower || !s.on.length) return;
  for (let tries = 0; tries < 4; tries++) {
    const py = y + 0.5, pc = centre(s, py), px = pc + (s.q() * 2 - 1) * (half(s, py) - 0.07);
    if (clear(s, px, py) && s.embers.every(e => Math.hypot(e.x - px, e.y - py) > 0.11)) { s.powers.push({ x: px, y: py, got: false, kind: s.on[Math.floor(s.q() * s.on.length)], big: s.q() < 0.2 }); s.nextPower = y + 26 + s.q() * 14; return; }
  }
}
function gift(s, y) {
  if (y <= s.nextGift) return;
  // Rare, in open water. A field pushes rocks aside. A heart is a spare life.
  const gy = y + 0.5, gc = centre(s, gy), gx = gc + (s.r() * 2 - 1) * (half(s, gy) - 0.07), kind = s.r() < 0.4 ? 'heart' : 'shield';
  if (clear(s, gx, gy)) { if (s.gifts.includes(kind)) s.embers.push({ x: gx, y: gy, got: false, kind }); s.nextGift = y + 16 + s.r() * 8; }
}
function special(s, y, c, h, k, lv) {
  if (y - s.ice < 1.5) return false; // the row after ice keeps its own rule
  const row = [];
  if (y < s.isle) row.push(rock(c, y, 0.035, 'isle'));
  else {
    const kinds = SPECIAL.filter(q => has(s, lv, q[0], q[1]));
    if (s.r() > Math.min(0.34, 0.1 + 0.03 * kinds.length)) return false;
    let kind = kinds[Math.floor(s.r() * kinds.length)][1];
    const tonight = s.stage > 20 && !s.tower ? SPECIAL[(s.stage - 21) % SPECIAL.length] : SPECIAL.find(q => q[0] === s.stage); // from night 21 the old things take turns up front
    if (!s.endless && tonight && s.r() < 0.5) kind = tonight[1]; // tonight's new thing shows up most
    const u = s.r() * 2 - 1, side = u < 0 ? -1 : 1, tight = !s.endless && k > 0.85; // not in a story night's last pinch
    if (kind === 'log') { const q = rock(0, y, 0.018, 'log'); q.len = 0.05 + s.r() * 0.05; q.x = q.x0 = c + side * (h - q.len - 0.02); row.push(q); }
    else if (kind === 'pool') row.push(rock(c + u * (h - 0.09), y, 0.022, 'pool'));
    else if (kind === 'gate') {
      if (tight) return false;
      const m = c + u * (h - 0.11);
      for (const [lo, hi] of [[c - h, m - 0.075], [m + 0.075, c + h]]) { const len = (hi - lo) / 2 - 0.018; if (len > 0.005) { const q = rock((lo + hi) / 2, y, 0.018, 'log'); q.len = len; row.push(q); } }
    }
    else if (kind === 'chaser') row.push(rock(c + u * (h - 0.06), y, 0.035, 'chaser'));
    else if (kind === 'hidden') row.push(rock(c + u * (h - 0.06), y, 0.03 + s.r() * 0.02, 'hidden'));
    else if (kind === 'spinner') {
      if (tight) return false;
      const w = (1.3 + s.r() * 0.8) * side, ph = s.r() * 6.28, x = c + side * (h - 0.115);
      for (const turn of [0, Math.PI]) { const q = rock(x, y, 0.028, 'spinner'); q.a = q.b = 0.075; q.w = q.wy = w; q.ph = ph + turn; q.phy = Math.PI / 2; row.push(q); }
    }
    else if (kind === 'geyser') { const q = rock(c + u * (h - 0.07), y, 0.05, 'geyser'); q.ph = s.r() * 6.28; row.push(q); }
    else { if (!s.endless && k > 0.75) return false; s.isle = y + 2.4; row.push(rock(c, y, 0.035, 'isle')); }
  }
  layRocks(s, row, y);
  cover(s, row);
  open(s, y, 'ember', 0.55);
  if (has(s, lv, 10, 'wisp')) open(s, y, 'wisp', 0.12);
  power(s, y);
  return true;
}

// Today's river (2026-11-30): the same endless river for everyone on a UTC day, with a calm opening. Its first rocks come
// after about eight seconds instead of three, one ember lies on the centre line (as on a gentle story night after the first),
// and up to about twenty seconds each row is a gentle night's easy row: one rock on the far side, an ember beside it. Then
// the endless river goes on as usual: its rows take their difficulty from the distance, so from there it is as hard as ever. The page (index.html), its dares and the server's bot rows (workers/lab-ai/src/bots.mjs) all make it here, so
// they ride the same river. A dare link marks it with the gentle bit, which an endless link never used (dare-river.js).
// Round fifteen (owner: "daily should offer a preset selection of stats for everyone"): from DAILY_SET.from (a UTC day) today's river
// is played by every player and the server's bots with one loadout: these powers on and these stats, whatever the player owns. Days
// before it keep their old rule (the player's own powers, no stats; the bots none), so the boards and pins of those days stand.
export const DAILY_SET = { from: '2026-12-10', powers: [...POWERS], stats: { hearts: 1, calm: 1, pull: 1 } };
export const dailyLoadout = day => typeof day === 'string' && day >= DAILY_SET.from ? { powers: [...DAILY_SET.powers], stats: { ...DAILY_SET.stats } } : null;
export function dailyRiver(seed, powers = [], stats = {}) { const s = create(seed, 1, true, powers, stats); s.daily = true; return s; }

// Distance at unboosted full speed before the first waterfall. Use full speed
// even with Calm equipped so a seed keeps the same opening.
const openingDistance = (s, seconds) => GOAL * Math.expm1(0.62 * pace(s) * seconds / GOAL);
const gentleFirst = s => s.gentle && s.stage === 1 && !s.endless && !s.tower;

function gentleOpening(s) {
  const y = openingDistance(s, 2.3), c = centre(s, y), h = half(s, y);
  const start = centre(s, 0), direction = Math.sign(c - start) || 1;
  const x = gentleFirst(s) ? Math.max(c - h + 0.08, Math.min(c + h - 0.08, start + direction * 0.095)) : c;
  s.embers.push({ x, y, got: false, kind: 'ember', opening: gentleFirst(s) });
  // The extra clearance accounts for rocks that swing along the river.
  s.next = openingDistance(s, 8) + 0.36;
  if (!gentleFirst(s)) return;

  // A bend of embers before the first hazard. This pattern consumes no random numbers.
  for (const [seconds, offset] of [[3.4, 0.075], [4.65, 0.015], [5.9, -0.075]]) {
    const ey = openingDistance(s, seconds);
    s.embers.push({ x: centre(s, ey) + direction * offset, y: ey, got: false, kind: 'ember' });
  }
  const ry = openingDistance(s, 8.12) + 0.07, rc = centre(s, ry);
  const side = rc >= start ? 1 : -1;
  s.rocks.push({ ...rock(rc + side * 0.12, ry, 0.045), opening: true });
  const ey = ry + 0.63;
  s.embers.push({ x: centre(s, ey) - side * 0.085, y: ey, got: false, kind: 'ember' });
  s.next = ry + 1.75;
}

function gentleRow(s, y, c, h) {
  // Early rocks keep to the far side of the channel so an idle boat can
  // pass. Later rocks trade sides and close in toward the centre.
  const start = centre(s, 0);
  const easy = y < openingDistance(s, 20) + 0.12;
  const side = easy ? (c >= start ? 1 : -1) : (s.r() < 0.5 ? -1 : 1);
  const rad = 0.033 + s.r() * 0.017;
  const offset = easy ? 0.12 + s.r() * 0.05 : 0.085 + s.r() * (h - 0.15);
  const k = rock(c + side * offset, y, rad);
  s.rocks.push(k);
  const ey = y + 0.56, ec = centre(s, ey);
  s.embers.push({ x: ec - side * (0.035 + s.r() * 0.065), y: ey, got: false, kind: 'ember' });
  gift(s, y);
  power(s, y);
  s.next += 1.32 + s.r() * 0.57;
}

function spawn(s) {
  if (s.next === FIRST_ROW && !s.tower && (s.endless ? s.daily : s.gentle)) gentleOpening(s);
  // Draw seeded rows one at a time, well ahead of the light.
  while (s.next < s.y + 2.4) {
    const y = s.next, c = centre(s, y), h = half(s, y), k = Math.min(1, y / GOAL);
    if (gentleFirst(s) || (s.daily && s.endless && y < openingDistance(s, 20) + 0.12)) { gentleRow(s, y, c, h); continue; }
    const points = s.endless ? nominalPoints(y) : undefined;
    const lv = points === undefined ? level(s) : 1 + Math.floor(points / 300);
    const D = gradeOf(s, points);
    s.next += (0.95 - 0.3 * k + s.r() * 0.35) / spacingDivisor(s, D);
    if (fall(s, y) > 0 || fall(s, y + 0.8) > 0) continue; // the waterfall itself is the hazard
    if (has(s, lv, 6, 'log') && special(s, y, c, h, k, lv)) continue;
    const rad = 0.03 + s.r() * 0.03;
    const off = (s.r() * 2 - 1) * (h - rad - 0.01);
    const first = rock(c + off, y, rad), row = [first];
    // Ice drifts into the row ahead of it, so that row keeps one small rock on the ice's side and the far side stays open.
    const iced = y - s.ice < 1.5;
    if (iced) { first.rad = Math.min(rad, 0.035); first.x0 = first.x = c + s.iceSide * Math.abs(off); s.r(); s.r(); }
    else if (has(s, lv, 2, 'ice') && s.r() < iceChance(s)) { first.ice = true; first.rad = 0.05 + s.r() * 0.025; first.vy = 0.22; first.x0 = first.x = c + (s.r() * 2 - 1) * (h - first.rad - 0.01); s.ice = y; s.iceSide = first.x < c ? -1 : 1;
      if (has(s, lv, 14, 'slide') && s.r() < 0.4) { first.a = Math.min(0.07, Math.max(0, h - Math.abs(first.x0 - c) - first.rad - 0.01)); first.w = 1 + s.r(); first.ph = s.r() * 6.28; } // night 14: ice that slides from side to side
    }
    else if (s.r() < Math.min(0.7, Math.max(0, (k - 0.5) * 1.1) + swingChance(s, D))) {
      // Rocks that swing from side to side: past halfway on night 1, more of them every night after.
      first.a = Math.min(0.09, Math.max(0, h - Math.abs(off) - rad - 0.01)); first.w = 1.4 + s.r() * 1.2; first.ph = s.r() * 6.28;
    } else if (has(s, lv, 4, 'bob') && s.r() < 0.3) { first.b = 0.22; first.wy = 1.6 + s.r(); first.ph = s.r() * 6.28; } // rocks that ride up and down the current
    if (s.r() < 0.3 + 0.3 * k) {
      // A second rock on the far side leaves one clear channel.
      const rad2 = 0.028 + s.r() * 0.02, side = off > 0 ? -1 : 1;
      const off2 = side * (0.08 + s.r() * (h - rad2 - 0.09));
      if (!iced && !first.ice && !first.a && !first.b && Math.abs(off2 - off) > rad + rad2 + 0.11) row.push(rock(c + off2, y + (s.r() - 0.5) * 0.2, rad2));
    }
    layRocks(s, row, y);
    cover(s, row);
    if (s.r() < (nightRow(s)?.ember ?? 0.62)) {
      // Embers sit beside the rock more often than in open water: light costs nerve.
      const near = s.r() < 0.55 && !iced && !first.ice && !first.a && !first.b;
      for (let tries = 0; tries < 6; tries++) {
        const ey = y + (near && !tries ? 0 : 0.45), ec = centre(s, ey), eh = half(s, ey);
        let ex = near && !tries ? c + off + (off > 0 ? -1 : 1) * (rad + 0.05) : ec + (s.r() * 2 - 1) * (eh - 0.05);
        ex = Math.max(ec - eh + 0.04, Math.min(ec + eh - 0.04, ex));
        if (clear(s, ex, ey)) { s.embers.push({ x: ex, y: ey, got: false, kind: 'ember' }); break; }
      }
    }
    gift(s, y);
    if (has(s, lv, 10, 'wisp')) open(s, y, 'wisp', 0.1); // night 10: false embers that steal light
    power(s, y);
  }
}

// A tower try that starts part-way up a level (tester t1, note #142): the boat sets off just past floor f's ledge.
// The water ahead is left empty for as long as a fresh run's (2.2 units at the start's speed), and a start on a
// waterfall moves to just below it. Rows are still drawn in order from the seed, so the rest of the river is unchanged.
export function startAt(s, f) {
  f = Math.max(0, Math.min(FLOORS - 1, Math.floor(f) || 0)); if (!f) return s;
  let y = f * GOAL / FLOORS + 0.3;
  for (let d = 0; d < 8 && (fall(s, y) > 0 || fall(s, y + 2) > 0); d += 0.5) y += 0.5; // past the fast water and its lip
  s.y = y + 2.2 * (1 + Math.min(1, y / GOAL)) - 2.4; spawn(s);
  s.rocks = []; s.embers = []; s.powers = []; s.y = y; s.x = centre(s, y); s.from = f;
  return s;
}

// After a lost heart nothing breaks the boat for GRACE seconds. The page may set s.grace (seconds) and s.pass (owner, 2026-12-01: "two rocks
// in a row" took both hearts): with s.pass, a rock, log or floe the hull touches during the grace is spent and cannot take a heart later
// in that pass, so the grace never ends inside a hazard. create() sets neither, so the bots, the modes and the server's rows play as before.
export const GRACE = 1.6, GRACE_PASS = 2.6; // GRACE_PASS: the page's default since 2026-12-01 (NOTES, Owner calls): no two blows 2.5 s apart in 2,400 bot runs
// A blow: a shield left from an old save takes it, else a spare heart does, else the run ends. Returns true when the run ended.
function blow(s, cause, x, y) {
  s.impact = { x, y, cause };
  if (s.shield) { s.shield--; s.safe = 1.2; s.events.push('break'); return false; }
  if (s.hearts > 1) { s.hearts--; s.safe = s.grace ?? GRACE; s.events.push('hurt'); return false; }
  s.hearts = 0; s.over = cause; s.events.push('hit'); return true;
}

// Round nineteen: the point of the boat's path this tick, from (x0, y0) to (x1, y1), that came nearest rock k (a disc, or a log's capsule
// of half length k.len). The distance along the path is convex, so a ternary search finds it.
// SWEEP is the narrowest plain window: twice the smallest rock's radius (0.028) plus the boat's (BOAT 0.022).
export const SWEEP = 0.1;
function nearest(k, x0, y0, x1, y1) {
  const far = t => { const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; return Math.hypot(Math.max(0, Math.abs(k.x - x) - k.len), k.y - y); };
  let a = 0, b = 1;
  for (let i = 0; i < 40; i++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (far(m1) <= far(m2)) b = m2; else a = m1; }
  const t = (a + b) / 2;
  return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
}
// A dim flame below the floor must stay dim.
const dim = (light, loss, floor) => Math.min(light, Math.max(floor, light - loss));

export function step(s, target) {
  s.events.length = 0;
  if (s.impact) delete s.impact;
  if (s.emberPickup) delete s.emberPickup;
  if (s.over) return s;
  spawn(s);
  s.t += DT;
  const sl = s.slow ? 0.5 : 1, flow = sl * (s.boost ? 1.8 : 1) * s.calm, v = speed(s) * DT; // flow: how fast the river passes, against its usual pace
  // Where the boat was before this tick moved it (the sweep below).
  const x0 = s.x, y0 = s.y;
  s.y += v * sl; s.bonus += v * (1 - sl); if (s.boost) s.extra += 8 * DT;
  const max = 0.95 * pace(s) * DT, dx = Math.max(0, Math.min(1, target)) - s.x;
  s.x += Math.max(-max, Math.min(max, dx)) + wind(s, s.y) * 0.22 * DT;
  // An ember holds the flame steady for a moment before it starts to fade again.
  s.warm = Math.max(0, s.warm - DT); s.safe = Math.max(0, s.safe - DT);
  if (s.field) { s.field = Math.max(0, s.field - DT); if (!s.field) { s.safe = Math.max(s.safe, 0.5); s.events.push('fieldEnd'); } } // a moment's grace as it fades
  s.boost = Math.max(0, s.boost - DT); s.slow = Math.max(0, s.slow - DT); s.magnet = Math.max(0, s.magnet - DT); s.flare = Math.max(0, s.flare - DT);
  if (s.flare) { s.light = 1; s.warm = Math.max(s.warm, DT); }
  if (s.magnet) for (const e of s.embers) if (!e.got && e.kind === 'ember') { const dx = s.x - e.x, dy = s.y - e.y, d = Math.hypot(dx, dy); if (d < 0.32 && d > 0.001) { const m = Math.min(d, 0.9 * DT); e.x += dx / d * m; e.y += dy / d * m; e.pulled = true; } }
  if (s.size) { s.size = Math.max(0, s.size - DT); if (!s.size && !s.big) s.safe = Math.max(s.safe, 0.5); } // growing back beside a rock is not a blow
  for (const e of s.powers) if (!e.got && Math.hypot(e.x - s.x, e.y - s.y) < s.take) {
    e.got = true; s[e.kind] = LAST[e.kind];
    if (e.kind === 'boost') s.safe = Math.max(s.safe, LAST.boost + 0.6); // nothing breaks the boat while it flies, or just after
    if (e.kind === 'size') { s.big = e.big; if (e.big) s.safe = Math.max(s.safe, 0.8); }
    s.events.push(e.kind === 'size' ? (e.big ? 'big' : 'small') : e.kind);
  }
  const wick = gentleFirst(s) ? 0.7 + 0.3 * Math.max(0, Math.min(1, (progress(s) - 0.15) / 0.3)) : 1;
  if (!s.warm) s.light -= (0.04 + 0.025 * Math.min(1, s.y / GOAL)) * pace(s) * (rain(s, s.y) ? 1.6 : 1) * sl * s.calm * (1 - 0.08 * s.st.wick) * wick * (nightRow(s)?.burn ?? 1) * DT;
  for (const e of s.embers) if (!e.got && Math.hypot(e.x - s.x, e.y - s.y) < (e.kind === 'wisp' ? 0.05 : s.take)) {
    e.got = true;
    if (e.kind === 'wisp') { s.light = dim(s.light, 0.2, 0.05); s.events.push('wisp'); }
    else if (e.kind === 'shield') { s.field = FIELD + 1.5 * s.st.barrier; s.events.push('shield'); }
    else if (e.kind === 'heart') { s.hearts = Math.max(s.hearts, Math.min(3, s.hearts + 1)); s.events.push('heart'); } // round thirteen: a heart never takes one away (a gentle river with Hearts +2 starts at 4)
    else {
      const before = Math.max(0, s.light);
      s.taken++;
      s.light = Math.min(1, s.light + 0.3);
      s.warm = 2.5;
      s.emberPickup = { x: e.x, y: e.y, before, after: s.light };
      s.events.push('ember');
    }
  }
  // Round nineteen (a code review: at River speed ×3 on night 50 the boat moved about 0.21 a tick, past a rock it never touched): on a tick
  // that moves the boat further than SWEEP and could land a blow, each rock is met where the boat's path came nearest it (nearest). A
  // smaller boat (s.hull, the Hull knob) or smaller rocks (s.rockSize, the Boulders knob) narrow the window, and the gate with it. Every
  // other tick measures at the boat's end point, exactly as before.
  const sweep = !s.safe && !s.field && Math.hypot(s.x - x0, s.y - y0) > SWEEP * Math.min(1, s.hull ?? 1, s.rockSize ?? 1);
  for (const k of s.rocks) {
    if (k.vy) k.y0 += k.vy * DT * flow; // ice drifts by the stretch of river passed, so the river laid down ahead never depends on powers taken
    if (k.a) k.x = k.x0 + k.a * Math.sin(s.t * k.w + k.ph);
    k.y = k.b ? k.y0 + k.b * Math.sin(s.t * k.wy + k.ph + k.phy) : k.y0;
    if (k.kind) {
      const near = k.y0 > s.y - 0.2 && k.y0 < s.y + 1.6;
      if (k.kind === 'chaser' && near) { k.x0 += Math.max(-0.08 * DT, Math.min(0.08 * DT, s.x - k.x0)); k.x = k.x0; }
      if (k.kind === 'geyser') k.on = Math.sin(s.t * 2.4 + k.ph) > -0.2;
      if (k.kind === 'pool' && Math.hypot(k.x - s.x, k.y - s.y) < 0.16) s.x += Math.sign(k.x - s.x) * 0.3 * DT;
    }
    let bx = s.x, by = s.y;
    if (sweep && k.on) [bx, by] = nearest(k, x0, y0, s.x, s.y);
    const d = Math.hypot(Math.max(0, Math.abs(k.x - bx) - k.len), k.y - by) - k.rad - boat(s);
    if (!k.on) continue;
    if (s.field && d < 0.012) { // the force field shoves the rock sideways, out of the boat's way, and keeps it inside the river
      const c = centre(s, k.y0), h = half(s, k.y0), dir = Math.sign(k.x - bx) || (k.x0 < c ? -1 : 1), move = 0.012 - d;
      k.x0 = Math.max(c - h, Math.min(c + h, k.x0 + dir * move)); k.x = k.a ? k.x0 + k.a * Math.sin(s.t * k.w + k.ph) : k.x0;
      const free = e => e.got || Math.hypot(Math.max(0, Math.abs(e.x - k.x0) - k.len - k.a), e.y - k.y0) > k.rad + k.b + 0.048; // a pickup the rock is shoved onto is lost
      s.embers = s.embers.filter(free); s.powers = s.powers.filter(free);
      if (!k.pushed) { k.pushed = true; s.events.push('push'); }
      continue;
    }
    if (d <= 0) {
      k.grazed = true; // A rock the hull touches cannot award a near miss.
      if (d < 0 && s.safe && s.pass) k.spent = true;
      if (d < 0 && !s.safe && !k.spent) {
        const x = Math.max(k.x - k.len, Math.min(k.x + k.len, bx));
        const r = Math.hypot(bx - x, by - k.y);
        const atX = r ? x + (bx - x) * k.rad / r : x;
        const atY = r ? k.y + (by - k.y) * k.rad / r : k.y - k.rad;
        if (s.pass) k.spent = true;
        if (blow(s, k.ice ? 'ice' : k.kind || 'rock', atX, atY)) return s;
      }
      continue;
    }
    if (!k.grazed && d < 0.022 && k.y < s.y) { k.grazed = true; s.grazes++; s.light = Math.min(1, s.light + 0.05); s.events.push('graze'); }
  }
  const c = centre(s, s.y), edge = half(s, s.y) - boat(s);
  if (Math.abs(s.x - c) > edge) {
    // Just after a blow the bank only holds the boat in; otherwise it is a blow, and the boat is set back inside.
    if (s.safe || s.field) s.x = c + Math.sign(s.x - c) * edge; // the force field holds the boat off the bank too
    else if (s.gentle) { // a gentle river (the page sets s.gentle on story nights): the reeds push the boat back; each touch dims the flame a little
      s.x = c + Math.sign(s.x - c) * edge;
      if (!s.brushed) { s.brushed = true; s.light = dim(s.light, 0.06, 0.12); s.events.push('brush'); }
    }
    else { if (blow(s, 'bank', c + Math.sign(s.x - c) * half(s, s.y), s.y)) return s; s.x = c + Math.sign(s.x - c) * (edge - 0.03); }
  } else if (s.brushed && Math.abs(s.x - c) < edge - 0.02) s.brushed = false;
  // Round thirteen (a code review: a Flare taken on the tick the flame ran out still ended the run in the dark; its fill comes on the next
  // tick): a Flare that burns keeps the run. Every other tick is as before.
  if (s.light <= 0) { s.light = 0; if (!s.flare) { s.over = 'dark'; s.events.push('out'); return s; } }
  if (!s.endless && s.y + s.bonus >= GOAL) { s.over = 'dawn'; s.events.push('dawn'); }
  if (s.rocks.length && s.rocks[0].y0 < s.y - 1.5) s.rocks = s.rocks.filter(k => k.y0 >= s.y - 1.5);
  while (s.embers.length && s.embers[0].y < s.y - 1) s.embers.shift();
  while (s.powers.length && s.powers[0].y < s.y - 1) s.powers.shift();
  return s;
}
