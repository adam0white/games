// The practice meadow's staging (note #274, 2026-11-29; the effect line rebuilt 2026-12-23, lab-jsy): every one of the 51 skills works there,
// and does what its words in words.js ('does.Frog' and so on) say.
// node experiments/ant-promotion/practice-bots.mjs [--dir=<another copy of this folder>]   exits 1 when a line fails.
// For each animal and seed, two copies of the staged world get the same input every step. A also presses the skill once, when the page's button
// would pulse or at the moment its words ask for (`when` in SHOW); B never does. So anything that differs comes from the skill and not from the steering. Nothing clears a wait. Lines:
//  1. fires: A's skill fires within 8 s in at least 7 of 8 seeds;
//  2. does what it says: A shows the skill's own effect (SHOW below) and B does not, in at least 7 of 8;
//  3. time to read: a player who never presses and stands still is not caught in the first 5 s in any seed;
//  4. for a skill that acts on a hunter: the staged hunter is chasing that player within 12 s in at least 7 of 8 seeds;
//  5. the check itself: with the skill swapped for one that fires and does nothing, line 2 fails.
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
const arg = process.argv.find(a => a.startsWith('--dir='));
const dir = pathToFileURL(resolve(arg ? arg.slice(6) : dirname(fileURLToPath(import.meta.url)))).href;
const { create, step, SPAWN_WEIGHTS, FORMS, powerOf, me, level } = await import(dir + '/sim.js');
const { SKILLS } = await import(dir + '/skills.js');
const P = await import(dir + '/practice.js');
const HZ = 60, PREY = P.PREY_SKILLS;
export const SEEDS = 8, FIRES = 7, SHOWS = 7;
export const animals = P.practiceAnimals();

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const turn = a => Math.atan2(Math.sin(a), Math.cos(a));
const toward = (s, o, k = 1) => { if (!o) return {}; const a = Math.atan2(o.y - s.player.y, o.x - s.player.x); return { x: Math.cos(a) * k, y: Math.sin(a) * k }; };
const mob = (s, id) => s.mobs.find(m => m.id === id);
const nearest = (s, list) => list.slice().sort((a, b) => gap(a, s.player) - gap(b, s.player))[0];
const weaker = s => s.mobs.filter(m => powerOf(m) < me(s).power);

// How the scripted player steers. c.H and c.Y are the ids of the staged hunter and the staged prey.
const still = () => ({});
const face = (s, c) => toward(s, mob(s, c.H), 0.02); // turns to the hunter, all but standing still
const run = (s, c) => toward(s, mob(s, c.H), -1);
const attack = (s, c) => toward(s, mob(s, c.H));
const side = (s, c) => { const d = toward(s, mob(s, c.H)); return { x: -d.y || 0, y: d.x || 0 }; };
const LEAP = 200; // about how far the Rabbit lands
const line = s => { const m = weaker(s).sort((a, b) => Math.abs(gap(a, s.player) - LEAP) - Math.abs(gap(b, s.player) - LEAP))[0]; return m ? toward(s, m, gap(m, s.player) > LEAP + 15 ? 1 : gap(m, s.player) < LEAP - 15 ? -1 : 0.02) : {}; }; // lines up a prey a leap away
const pick = k => s => toward(s, nearest(s, s.items.filter(i => i.k === k)));

// What A shows and B does not. k: steps since the press. c.a and c.b: the staged hunter in A and in B; c.ya and c.yb: the staged prey.
const held = c => c.B.dead && !c.A.dead; // the same steps got B caught
const back = (c, n) => c.a && (held(c) || !c.B.dead && c.b && gap(c.a, c.A.player) - gap(c.b, c.B.player) >= n); // the hunter is n further off
const touched = c => !c.A.dead && c.a && !(c.A.player.safe > 0 && !c.A.player.shell) && powerOf(c.a) > c.F.power && gap(c.a, c.A.player) < (FORMS[c.a.f].r + c.F.r) * 0.85; // a hunter's bite that did not kill
const ate = (s, id) => s.ate.some(e => e.id === id);
const pulled = c => ate(c.A, c.Y) && !ate(c.B, c.Y) || c.ya && c.yb && gap(c.yb, c.B.player) - gap(c.ya, c.A.player) >= 30; // the prey came to you
const lost = c => { if (c.b?.alert && !c.B.dead && c.a && !c.a.alert && !c.A.dead) c.unseen = (c.unseen || 0) + 1; return c.unseen >= 15; }; // it sees you in B and not in A, for a quarter of a second
const moved = s => gap(s.player, s.at);
const pace = (c, lo, hi) => { if (c.k === 30 && !c.A.dead && !c.B.dead) { const r = moved(c.A) / moved(c.B); c.pace = r > lo && r < hi; } return c.pace; }; // how much further A went in the first half second
const snacks = s => s.seen.filter(e => e.t === 'snack');
// How far the page shows, from its own zoom lines (one per view), so a view the page ignores does not count.
const zooms = () => readFileSync(new URL(dir + '/index.html'), 'utf8').split('\n').filter(l => /^\s*zoom = .*level\(s\)/.test(l)).map(l => new Function('s', 'level', 'W', 'H', 'let zoom; ' + l + '; return zoom;'));

const SHOW = {
  Beetle: { before: face, see: c => [...c.ids].some(id => { const m = mob(c.A, id), o = mob(c.B, id); return m && o && !c.B.dead && gap(m, c.A.at) - gap(o, c.A.at) >= 40; }) },
  'Fire Ant': { see: pulled },
  Spider: { see: c => c.k > 30 && c.a && gap(c.a, c.A.at) < 100 && back(c, 25) },
  Scorpion: { after: run, see: c => c.a && c.b && powerOf(c.b) - powerOf(c.a) === 25 },
  Wasp: { see: c => touched(c) && held(c) },
  Mantis: { see: c => ate(c.A, c.H) && held(c) },
  Crab: { after: run, see: c => !c.A.dead && c.a && moved(c.A) > 100 && gap(c.a, c.A.player) < FORMS[c.a.f].r + c.F.r && (c.B.dead || gap(c.b, c.B.player) > FORMS[c.b.f].r + c.F.r + 5) },
  Mouse: { see: pulled },
  Frog: { see: c => c.k === 0 && ate(c.A, c.Y) && !ate(c.B, c.Y) },
  Mole: { see: c => touched(c) && !c.a.alert && held(c) },
  Lizard: { after: run, see: c => c.a && !c.a.alert && gap(c.a, c.A.at) < 25 && moved(c.A) > 100 && (held(c) || c.b && gap(c.b, c.B.at) >= 60) },
  Bat: { see: c => { if (c.ya?.alert) c.no = true; return !c.no && c.ya && c.yb?.alert; } },
  Porcupine: { see: c => held(c) && gap(c.a, c.A.player) > 100 && c.A.seen.some(e => e.t === 'stun' && e.shell) },
  Squirrel: { after: pick('nut'), see: c => snacks(c.A).filter(e => e.gain === 1).length === 4 && !snacks(c.B).length },
  Snake: { see: pulled },
  Turtle: { when: 60, see: c => held(c) && c.a?.stun > 0 },
  Rabbit: { before: line, see: c => c.k === 0 && moved(c.A) - moved(c.B) > 150 && c.A.seen.some(e => e.t === 'stun' && !e.shell) },
  Owl: { see: lost },
  Badger: { see: c => { if (c.a && gap(c.a, c.A.at) < 110 + FORMS[c.a.f].r) c.no = true; return !c.no && c.k > 60 && held(c); } },
  Cat: { see: c => held(c) && c.A.seen.some(e => e.t === 'life') },
  Fox: { when: 'chased', after: side, see: c => { const f = c.A.items.find(i => i.k === 'fox'); return c.k > 30 && f && c.a && !c.a.alert && Math.abs(turn(Math.atan2(f.y - c.a.y, f.x - c.a.x) - c.a.a)) < 0.2 && back(c, 30); } },
  Dog: { see: c => c.a && gap(c.a, c.A.player) > c.from + 40 && back(c, 60) },
  Eagle: { after: run, see: c => pace(c, 1.7, 2.1) && (c.dark = c.dark || lost(c)) },
  Lynx: { before: still, after: (s, c) => toward(s, mob(s, c.H), 0.3), see: c => { const p = pace(c, 0.7, 0.8), l = lost(c); return p && l; } },
  Boar: { before: face, after: attack, see: c => held(c) && gap(c.a, c.A.player) > 100 && c.A.seen.some(e => e.t === 'stun' && e.shell) },
  Deer: { after: run, see: c => { const o = c.k === 0 && c.a?.fx?.at; if (o) { c.other = o; c.was = gap(o, c.a); } return c.other && c.a && !c.a.alert && gap(c.a, c.other) < Math.min(c.was, 60) && back(c, 40); } },
  Wolf: { see: c => c.A.ate.length - c.B.ate.length >= 2 },
  Gorilla: { after: attack, see: c => me(c.A).power - me(c.B).power === 12 && back(c, 40) },
  Ostrich: { see: lost },
  Panther: { when: 'behind', before: attack, after: attack, see: c => ate(c.A, c.H) && !ate(c.B, c.H) },
  Crocodile: { when: 'prey', see: c => c.A.ate.length > c.B.ate.length },
  Cheetah: { after: run, see: c => pace(c, 1.5, 1.7) },
  Python: { when: 'leaves', see: c => { const z = c.A.zones[0]; return z && [...c.ids].some(id => { const m = mob(c.A, id), o = mob(c.B, id); return m && o && m.coil === z && gap(m, z) < z.r - FORMS[m.f].r + 1 && gap(o, z) > z.r - FORMS[m.f].r + 15; }); } },
  Bear: { see: c => c.B.dead && snacks(c.A).some(e => e.gain === 3) },
  Zebra: { see: lost },
  Tiger: { after: (s, c) => toward(s, mob(s, c.marked) || mob(s, c.Y)), see: c => { if (c.k === 0) c.marked = c.A.mobs.find(m => m.mark)?.id; const a = c.A.ate.find(e => e.id === c.marked), b = c.B.ate.find(e => e.id === c.marked); return a && b && a.gain === b.gain * 3; } },
  Hippo: { see: c => ate(c.A, c.Y) && !ate(c.B, c.Y) && gap(c.yb, c.B.player) > c.F.r + FORMS[c.yb.f].r },
  Lion: { see: c => c.k === 120 && [...c.ids].some(id => { const m = mob(c.A, id), o = mob(c.B, id), p = c.start.get(id); return m?.stun > 0 && o && powerOf(m) < c.F.power && gap(m, p) < 2 && gap(o, p) > 20; }) },
  Komodo: { when: 'prey', see: c => { if (c.k === 0) c.bit = c.A.mobs.find(m => m.venom > 0)?.id; const m = mob(c.B, c.bit); return c.k > 230 && c.k < 250 && m && !mob(c.A, c.bit) && c.A.items.some(i => i.k === 'meal' && i.xp > 0 && i.f === m.f); } },
  Elephant: { before: face, see: c => c.k === 0 && back(c, 150) },
  Giraffe: { see: c => zooms().length === 2 && zooms().every(z => z(c.B, level, 390, 664) / z(c.A, level, 390, 664) > 1.5) },
  Sabertooth: { see: c => snacks(c.A).length - snacks(c.B).length >= 3 },
  'T-Rex': { after: side, see: c => { if (c.k === 0) { c.aa = c.a.a; c.ba = c.b.a; } return c.a && c.b && Math.abs(turn(c.a.a - c.aa)) < 1e-6 && Math.abs(turn(c.b.a - c.ba)) > 0.3; } },
  Raptor: { see: pulled },
  Pterodactyl: { see: c => c.k === 0 && back(c, 500) },
  Yeti: { see: c => c.a?.winded > 0 && lost(c) },
  Griffin: { see: c => touched(c) && held(c) },
  Basilisk: { see: c => c.k === 60 && c.a && !c.A.dead && Math.abs(turn(Math.atan2(c.A.player.y - c.a.y, c.A.player.x - c.a.x) - c.a.a)) > 2.5 && back(c, 20) },
  Dragon: { see: c => { const n = c.A.items.filter(i => i.k === 'meal').length; return c.k === 0 && n > 0 && n <= 3 && !mob(c.A, c.Y) && !!mob(c.B, c.Y); } },
  Thunderbird: { see: pulled },
  Hydra: { see: c => c.k === 0 && c.A.ate.length === Math.min(3, c.reach) && c.A.ate.length > c.B.ate.length },
};

// When to press: the page's rule for the button's pulse (powerHelps in index.html), for the staged animals, unless the skill names its moment.
function pulses(s, F, K, c) {
  const h = mob(s, c.H), d = h ? gap(h, s.player) : Infinity;
  if (F.name === 'Lion') return weaker(s).some(m => (m.walk || m.alert) && gap(m, s.player) < 230);
  if (F.name === 'Rabbit') return weaker(s).some(m => Math.abs(gap(m, s.player) - LEAP) < 30 && Math.abs(turn(Math.atan2(m.y - s.player.y, m.x - s.player.x) - s.player.a)) < 0.15); // its words: land by prey
  if (c.when === 'leaves') return weaker(s).some(m => m.walk && gap(m, s.player) > 90 && gap(m, s.player) < 145 && Math.abs(turn(Math.atan2(m.y - s.player.y, m.x - s.player.x) - m.a)) < 1);
  if (c.when === 'behind') return d < 140 && !h.alert;
  if (c.when === 'prey') return weaker(s).some(m => gap(m, s.player) < K.reach + FORMS[m.f].r + F.r);
  if (PREY.has(F.name)) return weaker(s).some(m => gap(m, s.player) < (K.reach || 160));
  return d < (c.when > 0 ? c.when : 170) && (h.alert || !K.kept && c.when !== 'chased' && s.t >= P.HUNTER_WAIT);
}
const stage = (F, seed) => {
  const s = create(seed, P.practiceStack(F), 0, SPAWN_WEIGHTS, false, null, [], { cover: true, teach: false }); P.practiceStage(s, F);
  return Object.assign(s, { ate: [], seen: [] });
};
function tick(s, input) { // one step as the page takes it, noting who was eaten and what happened
  if (s.dead) return;
  const was = new Map(s.mobs.map(m => [m, m.id]));
  step(s, input); P.practiceTick(s); s.seen.push(...s.events);
  for (const e of s.events) if (e.t === 'eat') for (const [m, id] of was) if (m.gone && m.x === e.x && m.y === e.y) s.ate.push({ id, gain: e.gain });
}
const ids = (s, F) => { const l = s.mobs.filter(m => m.staged); return { H: l.find(m => powerOf(m) > F.power)?.id, Y: l.find(m => powerOf(m) < F.power)?.id }; };

// One seed of lines 1 and 2: { fired, shown }.
export function tryOnce(F, seed) {
  const A = stage(F, seed), B = stage(F, seed), W = SHOW[F.name], K = SKILLS[F.name], c = { ...ids(A, F), A, B, F, when: W.when, k: -1 };
  for (let i = 0; i < 8 * HZ && c.k < 0 && !A.dead; i++) {
    const input = (W.before || still)(A, c), ready = !(A.player.cd > 0) && pulses(A, F, K, c);
    if (ready) { c.ids = new Set(A.mobs.map(m => m.id)); c.start = new Map(A.mobs.map(m => [m.id, { x: m.x, y: m.y }])); c.from = mob(A, c.H) ? gap(mob(A, c.H), A.player) : 0; c.reach = weaker(A).filter(m => gap(m, A.player) < 170 + F.r + FORMS[m.f].r).length; A.at = B.at = { x: A.player.x, y: A.player.y }; A.ate = []; B.ate = []; A.seen = []; B.seen = []; }
    tick(A, { ...input, power: ready }); tick(B, input);
    if (A.events.some(e => e.t === 'power')) c.k = 0;
  }
  if (c.k < 0) return { fired: false, shown: false };
  for (; c.k < 10 * HZ; c.k++) {
    c.a = mob(A, c.H); c.b = mob(B, c.H); c.ya = mob(A, c.Y); c.yb = mob(B, c.Y);
    if (W.see(c)) return { fired: true, shown: true };
    if (A.dead) break;
    const input = (W.after || still)(A, c); tick(A, input); tick(B, input);
  }
  return { fired: true, shown: false };
}
// One seed of lines 3 and 4: a player who stands still and never presses.
export function standStill(F, seed) {
  const s = stage(F, seed), { H } = ids(s, F); let early = false, chased = false;
  for (let i = 0; i < 12 * HZ && !s.dead; i++) { tick(s, {}); if (s.dead && i < 5 * HZ) early = true; if (mob(s, H)?.alert) chased = true; }
  return { early, chased };
}
// Runs fn with the animal's skill swapped for one that fires, takes its wait and does nothing.
export function inert(F, fn) { const K = SKILLS[F.name]; SKILLS[F.name] = { ...K, kept: 0, use: () => true }; try { return fn(); } finally { SKILLS[F.name] = K; } }
export const tally = (F, seeds = SEEDS) => { let fired = 0, shown = 0; for (let seed = 1; seed <= seeds; seed++) { const r = tryOnce(F, seed); fired += r.fired; shown += r.shown; } return { fired, shown }; };

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const fails = [];
  for (const F of animals) {
    const hunts = !PREY.has(F.name), { fired, shown } = tally(F), none = inert(F, () => tally(F)); let early = 0, chased = 0;
    for (let seed = 1; seed <= SEEDS; seed++) { const r = standStill(F, seed); early += r.early; chased += r.chased; }
    console.log(`${String(F.level).padStart(2)} ${F.name.padEnd(12)} fires ${fired}/${SEEDS}  shows ${shown}/${SEEDS}  inert ${none.shown}/${none.fired}  caught early ${early}  ${hunts ? `hunter chases ${chased}/${SEEDS}` : 'prey skill'}`);
    if (fired < FIRES) fails.push(`${F.name}: fires ${fired}/${SEEDS}`);
    if (shown < SHOWS) fails.push(`${F.name}: does what it says ${shown}/${SEEDS}`);
    if (early) fails.push(`${F.name}: caught in the first 5 s without pressing, ${early} seeds`);
    if (hunts && chased < 7) fails.push(`${F.name}: hunter chases ${chased}/${SEEDS}`);
    if (none.shown) fails.push(`${F.name}: a skill that does nothing passes ${none.shown}/${SEEDS}`);
  }
  if (fails.length) { console.log(`\nFAIL ${fails.length}:\n  ` + fails.join('\n  ')); process.exit(1); }
  console.log('\npractice: ok, every skill does what it says, and one that does nothing fails');
}
