// The booth: Face Shift's ladder of sitters (2026-11-24). Pure rules: no clock, no page, no unseeded randomness.
// The classic four rounds stay in sim.js, unchanged.
//
// A face is seven numbers in [-1, 1]. Where the finger lands picks the part; the drag moves that part's number
// from where it was (relative travel, 85 px = 1). Parts open one rung at a time; a locked part's number stays 0.
//   w head width       head (anywhere that is not a part): horizontal travel
//   o open eyes, mouth head: vertical travel (down opens)
//   b brows            brow: up raises, down knits
//   m mouth corners    mouth: up smiles, down frowns
//   l eyelids          eyes: up opens wide, down closes
//   n nose             nose: down grows it, up shrinks it
//   e ears             ears: up pricks them tall, down makes them floppy
import { mulberry32 as randomGenerator, fnv1a as daySeed } from '../../kit/seed.js';
import { onDay } from '../../kit/daily.js';
export const DT = 1 / 60;
export const PARAMS = Object.freeze(['w', 'o', 'b', 'm', 'l', 'n', 'e']);
export const PART_PARAM = Object.freeze({ brow: 'b', mouth: 'm', eyes: 'l', nose: 'n', ears: 'e' });
export const REACH = 85;
export const PHOTO_TIME = 0.65;
export const LEAVE_TIME = 0.8;
export const NEXT_TIME = 1.6;
export const MEMORY_TIME = 2.5;
export const LAUGH_TRAVEL = 7;
export const SWING_TIME = 4.5;
export const SNEEZE_AT = 0.5;
export const ENCORE_LIVES = 3;
const EPSILON = 1e-9;

// Targets with a name. Numbers left out are 0.
export const FACES = Object.freeze({
  wide: { w: 0.75 }, long: { w: -0.7 },
  gasp: { o: 0.8 }, hush: { o: -0.75 },
  grin: { w: 0.6, o: 0.5 }, pinch: { w: -0.6, o: -0.6 }, yawn: { w: -0.45, o: 0.8 }, squash: { w: 0.8, o: -0.55 },
  surprised: { b: 0.85, o: 0.6 }, angry: { b: -0.85, w: 0.35, o: -0.3 },
  happy: { m: 0.85, o: 0.25 }, sour: { m: -0.8, w: -0.4, b: -0.4 },
  sleepy: { l: -0.85, o: -0.5, b: -0.25 }, startled: { l: 0.8, b: 0.75, o: 0.45 },
  clown: { n: 0.9, m: 0.8, w: 0.4 }, snooty: { n: -0.75, b: 0.55, l: -0.45, m: -0.3 },
  smug: { m: 0.55, l: -0.6, b: 0.4, w: 0.2 },
  cat: { e: 0.9, w: -0.3, n: -0.6, m: 0.35 }, dog: { e: -0.9, w: 0.4, o: 0.3, n: 0.5 },
  bunny: { e: 1, w: -0.5, l: 0.35, o: -0.3 }, pig: { n: 0.8, e: 0.4, w: 0.65, l: -0.3 },
  owl: { l: 0.9, b: 0.6, w: 0.3, n: -0.55, e: 0.45 }, mouse: { e: 0.3, w: -0.6, n: -0.4, o: 0.35 },
  // 2026-11-26: four more sitters.
  frog: { w: 0.85, o: 0.5, l: 0.65, n: -0.8 }, grumpy: { m: -0.85, b: -0.7, l: -0.45, w: 0.25 },
  baby: { w: 0.55, o: -0.35, l: 0.55, n: -0.65, e: -0.35 }, goblin: { e: 0.85, n: 0.75, m: 0.55, b: -0.6, w: -0.3 },
});
// The daily picks from the sitters it had when it began, so a day's five never change under a saved best. A new sitter
// or twist goes at the end of DAILY_NAMES or DAILY_MODS with a step in NAME_STEPS or MOD_STEPS (kit/daily.js); until
// that step's date the daily draws exactly as before. Not frozen, so scripts/stable-picks.test.mjs can append to them.
export const DAILY_NAMES = ['wide', 'long', 'gasp', 'hush', 'grin', 'pinch', 'yawn', 'squash', 'surprised', 'angry', 'happy',
  'sour', 'sleepy', 'startled', 'clown', 'snooty', 'smug', 'cat', 'dog', 'bunny', 'pig', 'owl', 'mouse'];

// One new thing per rung. `unlock` opens a part; `mod` changes what the eye or hand must do.
//   memory  the portrait shows for MEMORY_TIME, then turns face down
//   moving  the sitter's face drifts while you copy it
//   mirror  every drag moves the other way
//   spoon   the portrait is seen in a spoon: upside down and squashed
//   twins   two faces, two portraits; each drag works on the face it lands on
//   sneeze  halfway through a good hold the sitter sneezes, and one part of your face jolts: set it again
//   swing   the sitter's mood swings between two faces every SWING_TIME seconds; either one counts while it shows
//   laugh   no portrait: pull faces until the sitter laughs
export const RUNGS = Object.freeze([
  { id: 'stretch', unlock: ['w'], pool: ['wide', 'long'] },
  { id: 'open', unlock: ['o'], pool: ['gasp', 'hush'] },
  { id: 'both', pool: ['grin', 'pinch', 'yawn', 'squash'] },
  { id: 'brow', unlock: ['b'], pool: ['surprised', 'angry'] },
  { id: 'mouth', unlock: ['m'], pool: ['happy', 'sour'] },
  { id: 'lids', unlock: ['l'], pool: ['sleepy', 'startled'] },
  { id: 'nose', unlock: ['n'], pool: ['clown', 'snooty'] },
  { id: 'ears', unlock: ['e'], pool: ['cat', 'dog', 'bunny'] },
  { id: 'memory', mod: 'memory', pool: 'all' },
  { id: 'moving', mod: 'moving', pool: 'all' },
  { id: 'mirror', mod: 'mirror', pool: 'all' },
  { id: 'spoon', mod: 'spoon', pool: 'all' },
  { id: 'twins', mod: 'twins', pool: 'simple' },
  { id: 'sneeze', mod: 'sneeze', pool: 'all', patience: 11 },
  { id: 'swing', mod: 'swing', pool: 'simple', patience: 11 },
  { id: 'quick', count: 4, patience: 5.5, pool: 'simple' },
  { id: 'laugh', mod: 'laugh', count: 1, patience: 15, pool: [] },
].map((rung, i) => Object.freeze({
  count: 2, unlock: [], mod: null,
  tol: +(0.3 - i * 0.011).toFixed(3), hold: +(0.45 + i * 0.01).toFixed(2), patience: +(12 - i * 0.2).toFixed(2),
  ...rung,
})));
export const DAILY_MODS = [null, 'memory', 'moving', 'spoon', 'mirror'];
export const NAME_STEPS = [['', 23]], MOD_STEPS = [['', 5]];
// Encore (2026-11-26): after the ladder, sitters keep coming with every part open and a twist each time, a little
// stricter and a little less patient, until ENCORE_LIVES of them have left. ENCORE_RUNGS is far more than anyone plays.
const ENCORE_MODS = [null, 'memory', 'moving', 'mirror', 'spoon', 'sneeze', 'swing', 'twins'];
const ENCORE_RUNGS = 60;
export function encoreRungs(seed) {
  const random = randomGenerator((seed ^ 0xe7c02e) >>> 0);
  let last = null;
  return Array.from({ length: ENCORE_RUNGS }, (_, i) => {
    let mod = ENCORE_MODS[Math.floor(random() * ENCORE_MODS.length)];
    if (mod === last) mod = ENCORE_MODS[(ENCORE_MODS.indexOf(mod) + 1) % ENCORE_MODS.length];
    last = mod;
    const k = Math.min(1, i / 20);
    return Object.freeze({ id: 'encore', n: i + 1, unlock: i === 0 ? [...PARAMS] : [], mod, pool: mod === 'twins' ? 'simple' : 'all', count: 3,
      tol: +(0.24 - 0.09 * k).toFixed(3), hold: 0.55, patience: +(11 - 4 * k).toFixed(2) });
  });
}

// The mirror booth (2026-12-22, a wildcard): no sitter and no clock. Pull any face; the booth says which sitter it looks
// like; the shutter (freeShot) takes it as it is; FREE_SHOTS photos make a strip. A mode of its own: no ladder, daily or
// encore path reads any of this.
export const FREE_SHOTS = 4, FREE_KNOWN = 0.4; // below FREE_KNOWN the booth names nobody: the card shows '?', and the photo keeps no name or costume
const FREE_RUNG = Object.freeze({ id: 'free', unlock: [...PARAMS], mod: 'free', pool: [], count: 1, tol: 0.2, hold: 1, patience: Infinity });
// Which named face a face is nearest to (the largest gap over the seven numbers, as the booth judges a copy), and how near: 1 exact, 0 at 0.8 off.
export function lookalike(face) {
  let name = null, best = Infinity;
  for (const [n, p] of Object.entries(FACES)) { let d = 0; for (const k of PARAMS) d = Math.max(d, Math.abs((face[k] || 0) - (p[k] || 0))); if (d < best - EPSILON) { best = d; name = n; } }
  return { name, score: Math.max(0, Math.min(1, 1 - best / 0.8)) };
}
export function freeShot(state) {
  if (state.mode !== 'free' || state.phase !== 'play' || state.shots.length >= FREE_SHOTS) return state;
  const who = lookalike(state.faces[0]);
  const shot = { rung: 'free', ri: 0, index: state.shots.length, name: who.score >= FREE_KNOWN ? who.name : null, mod: 'free', points: Math.round(who.score * 100), quality: +who.score.toFixed(3), age: +state.age.toFixed(3), faces: [{ ...state.faces[0] }] };
  return { ...state, phase: 'photo', phaseTime: 0, held: 0, shots: [...state.shots, shot] };
}

const clamp1 = n => Math.max(-1, Math.min(1, Number.isFinite(n) ? n : 0));
export const neutral = () => ({ w: 0, o: 0, b: 0, m: 0, l: 0, n: 0, e: 0 });
const full = p => ({ ...neutral(), ...p });

export { randomGenerator }; // kit/seed.js

// The UTC day as a seed: the same five sitters for everyone that day.
export { daySeed }; // kit/seed.js

export function unlockedAt(rungs, ri) {
  const open = new Set();
  for (let i = 0; i <= ri && i < rungs.length; i++) for (const p of rungs[i].unlock) open.add(p);
  return open;
}

function poolFor(rung, open) {
  if (Array.isArray(rung.pool)) return rung.pool;
  const fits = Object.keys(FACES).filter(name => Object.keys(FACES[name]).every(k => open.has(k)));
  return rung.pool === 'simple' ? fits.filter(name => Object.keys(FACES[name]).length <= 2) : fits;
}

function makeTarget(name, random, open) {
  const p = neutral();
  for (const [k, v] of Object.entries(FACES[name])) if (open.has(k)) p[k] = clamp1(Math.max(-0.95, Math.min(0.95, v + (random() - 0.5) * 0.2)));
  return p;
}

function targetsFor(rung, open, random) {
  const pool = poolFor(rung, open);
  const out = [];
  let last = null;
  for (let i = 0; i < rung.count; i++) {
    if (rung.mod === 'laugh') { out.push({ name: 'laugh', mod: 'laugh', p: neutral() }); continue; }
    if (rung.mod === 'free') { out.push({ name: 'free', mod: 'free', p: neutral() }); continue; }
    let name = pool[Math.floor(random() * pool.length)];
    if (pool.length > 1 && name === last) name = pool[(pool.indexOf(name) + 1) % pool.length];
    last = name;
    const target = { name, mod: rung.mod, p: makeTarget(name, random, open), phase: random() * Math.PI * 2 };
    if (rung.mod === 'swing') {
      let other = pool[Math.floor(random() * pool.length)];
      if (other === name && pool.length > 1) other = pool[(pool.indexOf(other) + 1) % pool.length];
      target.nameAlt = other; target.pAlt = makeTarget(other, random, open);
    }
    if (rung.mod === 'sneeze') {
      // The jolt: one of the open numbers knocked half the way across.
      const keys = PARAMS.filter(k => open.has(k));
      target.kick = { [keys[Math.floor(random() * keys.length)]]: random() < 0.5 ? -0.5 : 0.5 };
    }
    if (rung.mod === 'twins') {
      let other = pool[Math.floor(random() * pool.length)];
      if (other === name && pool.length > 1) other = pool[(pool.indexOf(other) + 1) % pool.length];
      target.name2 = other; target.p2 = makeTarget(other, random, open);
    }
    out.push(target);
  }
  return out;
}

export function dailyRungs(day) {
  const random = randomGenerator(daySeed(day) ^ 0x51f15e);
  const names = onDay(DAILY_NAMES, NAME_STEPS, day).filter(n => Object.keys(FACES[n]).length >= 2);
  const mods = Object.freeze(onDay(DAILY_MODS, MOD_STEPS, day));
  const order = mods.map(() => names[Math.floor(random() * names.length)]);
  return [Object.freeze({ id: 'daily', unlock: [...PARAMS], mod: null, pool: order, count: mods.length,
    tol: 0.22, hold: 0.55, patience: 12, mods })];
}

function enterRung(state) {
  const rung = state.rungs[state.ri];
  const open = unlockedAt(state.rungs, state.ri);
  const random = randomGenerator((state.seed + Math.imul(state.ri + 1, 0x9e3779b1)) >>> 0);
  let targets;
  if (rung.id === 'daily') {
    targets = rung.pool.map((name, i) => ({ name, mod: rung.mods[i], p: makeTarget(name, random, open), phase: random() * Math.PI * 2 }));
  } else targets = targetsFor(rung, open, random);
  return { ...state, rung, open: [...open], targets, index: 0, faces: rung.mod === 'twins' ? [neutral(), neutral()] : [neutral()],
    grab: null, phase: 'play', age: 0, held: 0, qsum: 0, phaseTime: 0, laugh: 0, rungScore: 0, rungPhotos: 0 };
}

// mode 'booth' climbs RUNGS from `from`; mode 'daily' plays the day's five sitters.
// wait: the first sitter waits for the first touch (the page's cold open): no clock, no patience until then.
// mode 'encore' is the endless run after the ladder.
export function createBooth({ seed = 1, mode = 'booth', day = '2026-01-01', from = 0, mutate = null, wait = false } = {}) {
  const rungs = mode === 'daily' ? dailyRungs(day) : mode === 'encore' ? encoreRungs(seed >>> 0) : mode === 'free' ? [FREE_RUNG] : RUNGS;
  const base = {
    mode, day: mode === 'daily' ? day : null, seed: (mode === 'daily' ? daySeed(day) : Number(seed)) >>> 0, rungs, ri: Math.max(0, Math.min(rungs.length - 1, from | 0)),
    score: 0, streak: 0, bestStreak: 0, shots: [], missed: 0, results: [], elapsed: 0,
    ...(mutate ? { mutate } : {}), ...(wait ? { wait: true } : {}),
  };
  return enterRung(base);
}

// The target the sitter is showing now (a drifting face moves with the pose's age).
export function targetNow(state, which = 0) {
  const t = state.targets[Math.min(state.index, state.targets.length - 1)];
  if (t.mod === 'swing') return swingSide(state) ? t.pAlt : t.p;
  const p = which === 1 ? t.p2 : t.p;
  if (t.mod !== 'moving') return p;
  const out = { ...p };
  const keys = PARAMS.filter(k => p[k] !== 0).slice(0, 2);
  keys.forEach((k, i) => { out[k] = clamp1(p[k] + 0.22 * Math.sin(state.age * Math.PI * 2 / 5 + t.phase + i * 2.1)); });
  return out;
}

// Which mood a swinging sitter shows: 0 the first, 1 the other.
export function swingSide(state) { return Math.floor((state.age + EPSILON) / SWING_TIME) % 2; }

export function portraitVisible(state) {
  const t = state.targets[Math.min(state.index, state.targets.length - 1)];
  return t.mod !== 'memory' || state.age < MEMORY_TIME;
}

export function errorOf(state) {
  const t = state.targets[Math.min(state.index, state.targets.length - 1)];
  let err = 0;
  state.faces.forEach((face, i) => { const goal = targetNow(state, i); for (const k of PARAMS) err = Math.max(err, Math.abs(face[k] - goal[k])); });
  return t.mod === 'laugh' ? 1 : err;
}

export function tolOf(state) {
  const t = state.targets[Math.min(state.index, state.targets.length - 1)];
  return state.rung.tol + (t.mod === 'moving' ? 0.03 : 0);
}

// 1 at a perfect copy, 2/3 at the edge of a match, 0 far off. The page draws this as the likeness meter.
export function likeness(state) {
  if (state.targets[state.index]?.mod === 'laugh') return Math.min(1, state.laugh);
  return Math.max(0, Math.min(1, 1 - errorOf(state) / (3 * tolOf(state))));
}

// Which part a finger lands on. x and y are in the face's own frame: the unstretched head is about 100 across
// from the centre to the cheek, nose at (0, 11), eyes at (+-32, -19), mouth at (0, 43). Locked parts are head.
// Where the game points when a number is furthest off: [x, y, drag axis] in face units. Head numbers point at the
// cheek, because the centre and the chin belong to the nose and the mouth once those open.
export const CUE_SPOT = { w: [-66, 18, 'x'], o: [66, 18, 'y'], b: [0, -52, '-y'], m: [0, 46, '-y'], l: [-32, -19, '-y'], n: [0, 11, 'y'], e: [-78, -92, '-y'] };

export function partAt(x, y, open) {
  const has = p => open.includes ? open.includes(p) : open.has(p);
  const ax = Math.abs(x);
  let part = 'head';
  if (y < -58 && ax > 52 && ax < 125 && y > -150) part = 'ears';
  else if (y >= -66 && y < -37 && ax <= 58) part = 'brow';
  else if (y >= -37 && y < -3 && ax >= 12 && ax <= 56) part = 'eyes';
  else if (ax < 16 && y >= -3 && y < 25) part = 'nose';
  else if (y >= 25 && y < 72 && ax < 48) part = 'mouth';
  if (part !== 'head' && !has(PART_PARAM[part])) part = 'head';
  return part;
}

function applyGrab(from, part, dx, dy) {
  const p = { ...from };
  if (part === 'head') { p.w = from.w + dx; p.o = from.o + dy; }
  else if (part === 'nose') p.n = from.n + dy;
  else p[PART_PARAM[part]] = from[PART_PARAM[part]] - dy;
  return p;
}

function lockAndClamp(p, open) {
  const out = {};
  for (const k of PARAMS) out[k] = open.includes(k) ? clamp1(p[k]) : 0;
  return out;
}

function nextSitter(state) {
  const next = { ...state, held: 0, qsum: 0, age: 0, phaseTime: 0, laugh: 0, sneezed: false, faces: state.faces.map(neutral) };
  delete next.patienceAge;
  // A finger still down keeps working from the fresh face.
  if (next.grab) next.grab = { ...next.grab, rebase: true };
  if (state.index + 1 < state.targets.length) return { ...next, index: state.index + 1, phase: 'play' };
  const result = { rung: state.rung.id, photos: state.rungPhotos, of: state.targets.length, score: state.rungScore };
  return { ...next, phase: 'next', results: [...state.results, result] };
}

// input: { active, part, face, dx, dy }. dx and dy are finger travel since touch-down, in units of REACH.
export function stepBooth(state, input = {}, dt = DT) {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError('dt must be finite and nonnegative');
  if (state.phase === 'done') return state;
  let next = { ...state };
  const dx = clamp3(input.dx), dy = clamp3(input.dy);
  if (state.phase === 'photo' || state.phase === 'leave') {
    next.phaseTime += dt;
    if (!input.active) next.grab = null;
    if (next.phaseTime + EPSILON >= (state.phase === 'photo' ? PHOTO_TIME : LEAVE_TIME)) {
      // The mirror booth: the face stays as it was pulled; the strip is full after FREE_SHOTS.
      if (state.mode === 'free') return state.shots.length >= FREE_SHOTS ? { ...next, phase: 'done', grab: null } : { ...next, phase: 'play', phaseTime: 0, ...(next.grab ? { grab: { ...next.grab, rebase: true } } : {}) };
      if (state.mode === 'encore' && state.phase === 'leave' && state.missed >= ENCORE_LIVES) {
        const result = { rung: state.rung.id, photos: state.rungPhotos, of: state.index + 1, score: state.rungScore };
        return { ...next, phase: 'done', grab: null, results: [...state.results, result] };
      }
      next = nextSitter(next);
    }
    return next;
  }
  if (state.phase === 'next') {
    next.phaseTime += dt;
    if (!input.active) next.grab = null;
    if (next.phaseTime + EPSILON >= NEXT_TIME) {
      if (state.ri + 1 >= state.rungs.length) return { ...next, phase: 'done' };
      next = enterRung({ ...next, ri: state.ri + 1 });
      // A finger held across rungs keeps working, on a face the new rung has (twins to one face: the first).
      if (input.active && state.grab) next.grab = { ...state.grab, face: Math.min(state.grab.face, next.faces.length - 1), rebase: true };
    }
    return next;
  }

  // Play: move the grabbed part. A waiting booth stands still until the first touch, then never waits again.
  if (state.wait) { if (!input.active) return state; next.wait = false; }
  const mirror = state.targets[state.index].mod === 'mirror' ? -1 : 1;
  if (input.active) {
    let grab = state.grab;
    const faceIndex = Math.max(0, Math.min(state.faces.length - 1, input.face | 0));
    if (!grab) {
      const part = state.mutate === 'part' || !(part0 => part0 === 'head' || state.open.includes(PART_PARAM[part0]))(input.part) ? 'head' : input.part;
      // Travel counts from touch-down, so a quick first flick is not lost between ticks.
      grab = { part, face: faceIndex, from: { ...state.faces[faceIndex] }, dx: 0, dy: 0 };
    } else if (grab.rebase) {
      const face = Math.min(grab.face, state.faces.length - 1);
      grab = { ...grab, face, rebase: false, from: { ...state.faces[face] }, dx, dy };
    }
    next.grab = grab;
    const moved = lockAndClamp(applyGrab(grab.from, grab.part, (dx - grab.dx) * mirror, (dy - grab.dy) * mirror), state.open);
    const before = state.faces[grab.face];
    let travel = 0;
    for (const k of PARAMS) travel += Math.abs(moved[k] - before[k]);
    next.laugh = state.laugh + Math.min(travel, 0.12) / LAUGH_TRAVEL;
    next.faces = state.faces.map((f, i) => i === grab.face ? moved : f);
  } else next.grab = null;

  // Optional booth help stops only the deadline. Speed bonuses, holds and moving targets use real play time.
  if (state.mode === 'booth' && input.pausePatience) next.patienceAge = state.patienceAge ?? state.age;
  else if (state.patienceAge !== undefined) next.patienceAge += dt;
  next.age += dt;
  next.elapsed += dt;
  const target = state.targets[state.index];
  if (target.mod === 'free') return next;
  if (target.mod === 'laugh') {
    if (next.laugh >= 1) return snap(next, 1);
  } else {
    const err = errorOf(next), tol = tolOf(next);
    if (err <= tol + EPSILON) { next.held += dt; next.qsum += (1 - err / tol) * dt; } else { next.held = 0; next.qsum = 0; }
    if (target.mod === 'sneeze' && !state.sneezed && next.held + EPSILON >= state.rung.hold * SNEEZE_AT) {
      // Achoo: the face jolts, the hold starts over, and a finger still down works on from the jolted face.
      const face = { ...next.faces[0] };
      for (const [k, v] of Object.entries(target.kick)) face[k] = clamp1(face[k] + (Math.abs(face[k] + v) > 1 ? -v : v));
      next.faces = [lockAndClamp(face, state.open), ...next.faces.slice(1)];
      next.sneezed = true; next.sneezeAge = next.age; next.held = 0; next.qsum = 0;
      if (next.grab) next.grab = { ...next.grab, rebase: true };
    }
    if (next.held + EPSILON >= state.rung.hold) return snap(next, next.held > 0 ? next.qsum / next.held : 0);
  }
  if ((next.patienceAge ?? next.age) + EPSILON >= state.rung.patience) {
    return { ...next, phase: 'leave', phaseTime: 0, held: 0, streak: 0, missed: state.missed + 1,
      shots: [...state.shots, { rung: state.rung.id, ri: state.ri, index: state.index, missed: true, faces: next.faces.map(f => ({ ...f })) }] };
  }
  return next;
}

const clamp3 = n => Math.max(-3, Math.min(3, Number.isFinite(n) ? n : 0));

// Points: likeness while holding (up to 40), speed against the sitter's patience (up to 20), 40 for the photo,
// all times the streak (x1, x1.25 ... x2 from four quick photos in a row).
export function pointsFor(quality, age, patience, streak) {
  const speed = Math.max(0, Math.min(1, 1 - age / patience));
  return Math.round((40 + 40 * Math.max(0, Math.min(1, quality)) + 20 * speed) * (1 + 0.25 * Math.min(streak, 4)));
}

function snap(state, quality) {
  const points = pointsFor(quality, state.age, state.rung.patience, state.streak);
  const quick = state.age < state.rung.patience * 0.6;
  const streak = quick ? state.streak + 1 : 0;
  const t = state.targets[state.index];
  const shot = { rung: state.rung.id, ri: state.ri, index: state.index, name: t.name, mod: t.mod, points, quality: +quality.toFixed(3), age: +state.age.toFixed(3),
    faces: state.faces.map(f => ({ ...f })), target: { ...targetNow(state) }, ...(t.p2 ? { target2: { ...targetNow(state, 1) }, name2: t.name2 } : {}),
    ...(t.mod === 'swing' ? { shown: swingSide(state) ? t.nameAlt : t.name } : {}) };
  // target: the pose the sitter showed at the shutter (a moving or swinging sitter's live pose), as the contact sheet draws it.
  return { ...state, phase: 'photo', phaseTime: 0, score: state.score + points, rungScore: state.rungScore + points, rungPhotos: state.rungPhotos + 1,
    streak, bestStreak: Math.max(state.bestStreak, streak), shots: [...state.shots, shot] };
}
