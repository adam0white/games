// Lantern's modifiers (round sixteen; owner, 2026-12-03: "make them on par with the main game as if they're just light addons on top ...
// Maybe we can offer these as difficulty modifiers that compound"). Round seventeen (owner, 2026-12-03: "Make most of the knobs, with
// default being x1.0 and it going both extremes to allow for interesting combinations that almost break the game"): most modifiers are
// knobs. A modifier is a small module that changes a story night of the main river: the same sim (sim.js, untouched), renderer, HUD, shop
// stats and results. This file is the registry and the one place a pick is applied, so the page, the bots and the night card all read the
// same numbers.
//
// A module declares: id; bit (its place in a dare link: append only, never reuse); name and rule ({ en, tr }, one line); group (river,
// light, boat or meta: where the sheet lists it); conflicts (ids it cannot be set with, away from their defaults); steps, a list of
// [code, value] from the easy end to the hard end of its parameter (a switch has ['off', 0], ['on', 1]); def, the code of the step that
// changes nothing (x1); legacy, the code of round sixteen's on (an old save's mod_<id> = '1' and an old ?mods= link mean that step);
// k(value), its fixed numbers against Lantern's own (speed, drain, embers, hearts, sight, swing: factors, 1 when left out); optional
// label(code) -> { en, tr } or text, the step's name when it is not its code; and optional hooks, which read the value as r.v[id]:
// start(r) once after create, factors(r) per tick for a speed or drain that changes with the water, before(r, target) -> target before
// each sim step, after(r) after it, nums(s, value) -> [[word key, text]] for the sheet and the night card.
//
// Round eighteen-A (owner, 2026-12-04: "The stats are just more modifiers, no? ... should we turn those into ones that discount the earned
// embers?"): the shop's five stats are easy-side steps. A module may declare grant(code) -> [stat, level] for a step that is a stat level
// (sim.js STATS: hearts, barrier, calm, wick, pull); startRun puts that level in s.st, exactly where create() put a bought stat, so the
// sim steps the same. wire is a module's link order (knobs/unknobs) when steps were inserted after round seventeen: old codes keep their
// place in a ?knobs= link and new codes are appended. A save that bought stats keeps them as a free grant: reward(pick, free) prices a
// stat step at ×1 when free holds that stat at that level or higher.
//
// A pick is { id: code } with only steps away from their defaults. Its reward comes from each step's factor (PRICE, fitted by
// mods-fit.mjs from measured play, NOTES "Round seventeen"; stacked by totalOf since round nineteen), held between FLOOR and CAP and
// rounded to hundredths: a step that makes the
// night easier pays under ×1, a harder one over. A run on no modifiers, or with every knob at its default, steps sim.js exactly as
// before (stepRun calls step(s, target) and nothing else), so the bots, the parity check and the server's rows are unchanged.
import { step, create, pace, nightPace, spacingDivisor, swingChance, narrowing, gradeOf, reach, half, GOAL, ICE, ICE_NIGHT2, DT } from '../sim.js?v=27';
import tide from './tide.js?v=7';
import spark from './spark.js?v=5';
import duet from './duet.js?v=5';
import gale from './gale.js?v=6';
import moonless, { moonShow } from './moonless.js?v=6';
export { moonShow };
import drought from './drought.js?v=6';
import oneheart from './oneheart.js?v=6';
import restless from './restless.js?v=6';
import ice from './ice.js?v=6';
import skittish from './skittish.js?v=6';
import paceKnob from './pace.js?v=4';
import flame from './flame.js?v=4';
import bare from './bare.js?v=1';
import field from './field.js?v=3';
import reachKnob from './reach.js?v=1';
import hull from './hull.js?v=2';
import boulders from './boulders.js?v=3';
import { PRICE } from './prices.js?v=6';
import { nightAt } from '../nights.js?v=2';

export const MODS = [tide, spark, duet, gale, moonless, drought, oneheart, restless, ice, skittish, paceKnob, flame, bare, field, reachKnob, hull, boulders].sort((a, b) => a.bit - b.bit);
// Round nineteen (owner: "Allow more than x5 and less than 0.2 or slightly negative like x-0.1 as if it's so fun it burns embers to keep
// playing"): a pick's total runs from FLOOR to CAP; below EASE an easy stack runs into ease debt and the total goes under zero (totalOf).
// A run that ends before dawn banks at most LOST_CAP (round nineteen, finding 1: a stack that dies fast must not farm a raised ceiling).
// Round twenty-one (a sweep of about 390,000 bot runs: Flame life ×0.33 died on purpose banked 109 embers a minute on night 3 against
// about 30 plain): LOST_CAP is ×1, so a run that ends before dawn banks what it caught and no more. Reward ceiling still starts at ×5
// (CAP_LEAST).
export const FLOOR = -0.1, CAP = 25, EASE = 0.2, LOST_CAP = 1, CAP_LEAST = 5;
// Round nineteen (owner: "X5 is reached too easily"): the harder factors add up as a HARD-norm of their logarithms, so one large factor
// counts in full, small ones beside it add little, and only several large ones reach a high total (one ×4 step and three small ones make
// about ×5; three ×4 steps and a ×3 make ×25). Calibrated on the fit bot (NOTES.md, round nineteen): at HARD 1.5 the owner loadout reaches
// dawn on at most about a quarter of ×5 stacks and on none of the ×10 ones. The easier factors go the other way: the easiest counts in
// full, the next at the power 1 / STACK and so on, so a pile of easy steps cannot bank faster than the plain river (a fast river with four
// times the embers banked 1.13× the plain river a minute at a plain product of ×0.2).
export const HARD = 1.5, STACK = 0.6;
// Round eighteen-B (owner: "knobs for knobs"): four knobs about the knobs, open once night 50 is beaten. The page sets them (setMeta) from
// its settings; at their defaults (here) every function below answers as before, so the bots, the fit and the parity check, which never
// call setMeta, are unchanged.
//   reach   Knob stretch. Round twenty-two (owner: "I'd like it better if extending the knobs actually extended them instead of
//           multiplying their existing values"): over ×1 it adds steps past each end of a knob (the module's ext, one a side at ×1.5, two
//           at ×2, three at ×3), under ×1 it takes steps off each end (one at ×0.75, two at ×0.5, three at ×0.25; never the default or a
//           stat level). A step's code means one value and one price at every stretch; only the steps offered change (steps).
//   fine    Finer steps: the sheet shows the half steps between neighbouring steps (fineOf); a pick and a link accept them always
//   floor, cap   where the reward is held (-0.1 and 25 by default since round nineteen). A floor of 0 or more holds the total there as
//           before round nineteen (the old Reward floor steps); a floor under 0 is the deepest an easy stack's ease debt goes.
export const META_DEF = Object.freeze({ reach: 1, fine: false, floor: FLOOR, cap: CAP });
let META = META_DEF;
const LADDERS = new Map();
export const meta = () => META;
export function setMeta(m = {}) {
  const num = (v, d, lo, hi) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
  META = Object.freeze({ reach: num(m.reach, 1, 0.25, 4), fine: m.fine === true, floor: num(m.floor, FLOOR, -1, EASE), cap: num(m.cap, CAP, CAP_LEAST, 1e6) });
  LADDERS.clear();
  return META;
}
// Round eighteen-B: the beyond group (Hull) shows once night 50 is beaten.
export const GROUPS = ['river', 'light', 'boat', 'meta', 'beyond'];
export const byId = Object.fromEntries(MODS.map(m => [m.id, m]));
// The ten of round sixteen, which have a lantern:set:mod_<id> save (on/off); the knobs keep their step under lantern:set:knob_<id>.
export const OLD = ['tide', 'spark', 'duet', 'gale', 'moonless', 'drought', 'oneheart', 'restless', 'ice', 'skittish'];
export const SWITCH = ['spark', 'duet'];
// The old side modes that are now modifiers; a link with ?mode=<id> opens the main river with that one on.
export const FROM_MODE = ['tide', 'spark', 'duet'];
export const codes = id => byId[id].steps.map(st => st[0]);
// Round twenty-two: the steps Knob stretch adds (the module's ext: lo past the first listed step, hi past the last, nearest first), each
// [code, value, side, tier] with tier 1 to 3 the least stretch tier that offers it. Values run on past the last listed step (a geometric
// run for a ratio, a straight one for a share) and stop inside the module's bound.
const EXT = new Map();
export function extOf(id) {
  if (EXT.has(id)) return EXT.get(id);
  const e = byId[id]?.ext ?? {}, out = [];
  for (const side of ['lo', 'hi']) (e[side] ?? []).forEach(([c, v], i) => out.push([c, v, side, i + 1]));
  EXT.set(id, out); return out;
}
// Every whole step of a knob in order, the added ones included: [[code, value]].
const FULL = new Map();
function fullSteps(id) {
  if (FULL.has(id)) return FULL.get(id);
  const m = byId[id], x = extOf(id), out = [...x.filter(q => q[2] === 'lo').reverse().map(q => [q[0], q[1]]), ...m.steps, ...x.filter(q => q[2] === 'hi').map(q => [q[0], q[1]])];
  FULL.set(id, out); return out;
}
export const fullCodes = id => fullSteps(id).map(st => st[0]);
// Round eighteen-B: Finer steps. A half step 'a~b' sits between neighbouring steps a and b (both numbers, neither a stat level); its value
// is their geometric mean (both above 0) or their mean, its price the geometric mean of theirs. A module opts in with fine (true, or a
// test of the two values). Halves go last in the link order, after the module's own wire. Round twenty-two: the halves beside an added
// step come after the listed ones, so every old half keeps its place.
const HALF = new Map();
export function fineOf(id) {
  if (HALF.has(id)) return HALF.get(id);
  const m = byId[id], st = m ? fullSteps(id) : [], added = new Set(extOf(id).map(q => q[0])), out = [], late = [];
  if (m?.fine) for (let i = 0; i + 1 < st.length; i++) {
    const [a, va] = st[i], [b, vb] = st[i + 1];
    if (typeof va !== 'number' || typeof vb !== 'number' || m.grant?.(a) || m.grant?.(b)) continue;
    if (typeof m.fine === 'function' && !m.fine(va, vb)) continue;
    (added.has(a) || added.has(b) ? late : out).push(`${a}~${b}`);
  }
  out.push(...late);
  HALF.set(id, out); return out;
}
const addedCodes = id => extOf(id).map(q => q[0]);
const addedHalves = id => fineOf(id).filter(h => h.split('~').some(c => addedCodes(id).includes(c)));
const listedHalves = id => fineOf(id).filter(h => !addedHalves(id).includes(h));
export const allCodes = id => [...codes(id), ...listedHalves(id), ...addedCodes(id), ...addedHalves(id)];
export const wireOf = id => [...(byId[id].wire ?? codes(id)), ...listedHalves(id), ...addedCodes(id), ...addedHalves(id)];
// The step a half sits between, in the knob's order ([a, b]), or null for a whole step.
export const halfOf = (id, code) => (fineOf(id).includes(code) ? code.split('~') : null);
// Round twenty-two: the stretch tier (steps added a side) and squeeze (listed steps taken off a side) of a Knob stretch.
export const tierOf = (r = META.reach) => (r >= 3 ? 3 : r >= 2 ? 2 : r >= 1.5 ? 1 : 0);
export const squeezeOf = (r = META.reach) => (r <= 0.25 ? 3 : r <= 0.5 ? 2 : r <= 0.75 ? 1 : 0);
// The tier a step needs (0 for a listed step; a half needs its further end's).
export const tierNeed = (id, code) => Math.max(0, ...(halfOf(id, code) ?? [code]).map(c => extOf(id).find(q => q[0] === c)?.[3] ?? 0));
// The listed steps a squeeze takes off: from each end inwards, n steps that are neither the default nor a stat level.
function squeezed(id, n) {
  const m = byId[id], cs = codes(id), d = cs.indexOf(m.def), out = new Set();
  for (const side of [cs.slice(0, Math.max(0, d)), cs.slice(d + 1).reverse()]) {
    let k = 0;
    for (const c of side) { if (k >= n) break; if (!grantOf(id, c)) { out.add(c); k++; } }
  }
  return out;
}
// Round twenty-two: the whole steps a knob offers at the current Knob stretch, in order (the page adds halves with ladder). A switch and a
// knob without ext offer their listed steps, less a squeeze.
export function steps(id) {
  const t = tierOf(), gone = squeezed(id, squeezeOf());
  return fullCodes(id).filter(c => (extOf(id).find(q => q[0] === c)?.[3] ?? 0) <= t && !gone.has(c));
}
// Round twenty-two: the step a held code plays at the current Knob stretch. A listed step plays itself (a squeeze never takes the held
// step); an added step past the stretch's tier plays the furthest offered whole step on its side (the save keeps the code, so raising the
// stretch again brings it back). A link's step is not snapped (the page asks only for the held setting).
export function openCode(id, code) {
  if (!byId[id] || tierNeed(id, code) <= tierOf()) return code;
  const all = fullCodes(id), at = c => all.indexOf(c), d = at(byId[id].def);
  const i = (halfOf(id, code) ?? [code]).map(at).sort((a, b) => Math.abs(a - d) - Math.abs(b - d))[0];
  const lo = Math.min(i, d), hi = Math.max(i, d), open = steps(id).filter(c => at(c) >= lo && at(c) <= hi);
  return open.sort((a, b) => Math.abs(at(b) - d) - Math.abs(at(a) - d))[0] ?? byId[id].def;
}
// The steps the sheet offers in order: the knob's own, with each half between its two when Finer steps is on.
export function ladder(id, list = codes(id)) {
  if (!META.fine) return list;
  const out = [];
  for (let i = 0; i < list.length; i++) { out.push(list[i]); const h = `${list[i]}~${list[i + 1]}`; if (i + 1 < list.length && fineOf(id).includes(h)) out.push(h); }
  return out;
}
// The stat a step stands for ([stat, level]) or null; the stats of a pick ({ stat: level }).
export const grantOf = (id, code) => byId[id]?.grant?.(code) ?? null;
export const STAT_IDS = ['hearts', 'barrier', 'calm', 'wick', 'pull'];
export function statsOf(x) { const out = {}; for (const [id, code] of Object.entries(pick(x))) { const g = grantOf(id, code); if (g) out[g[0]] = Math.max(out[g[0]] ?? 0, g[1]); } return out; }
// The pick that stands for a save's stats ({ stat: level }): each stat at its own knob's step. The page sets it once on a save that had
// bought stats (index.html grant); a dare link's stats go into create() as before.
export function grantPick(free) {
  const out = {};
  for (const [stat, lv] of Object.entries(free ?? {})) for (const m of MODS) { const c = codes(m.id).find(q => String(grantOf(m.id, q)) === `${stat},${lv}`); if (c) { out[m.id] = c; break; } }
  return pick(out);
}
// Round nineteen (a code review: lantern-stats-free holding [] or 0 lost a bought grant for good): a save's grant from lantern-stats-free
// (kept, parsed JSON or null) and lantern-stats (stats, parsed JSON), each cleaned by clean (sim.js cleanStats). A kept value that is not a
// plain object counts as absent: the grant is rebuilt from lantern-stats. write: the JSON to store in lantern-stats-free, or null.
// lantern-stats-paid holds what was paid, not levels, so it cannot rebuild one.
const object = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
export function freeOf(kept, stats, clean) {
  if (object(kept)) return { grant: clean(kept), write: null };
  const grant = clean(object(stats) ? stats : {});
  return { grant, write: Object.values(grant).some(n => n > 0) ? JSON.stringify(grant) : null };
}
// The easy steps a knob has that are stat levels: open from the first night, as the shop was.
export const easyCodes = id => codes(id).filter(c => grantOf(id, c));
export const valueOf = (id, code) => {
  const h = halfOf(id, code);
  if (h) { const a = valueOf(id, h[0]), b = valueOf(id, h[1]); return a > 0 && b > 0 ? Math.sqrt(a * b) : (a + b) / 2; }
  const st = fullSteps(id);
  return (st.find(q => q[0] === code) ?? st.find(q => q[0] === byId[id].def))[1];
};
// A run's value. Round twenty-two: the step's own value at every Knob stretch (until round twenty-one the stretch pushed each listed step
// towards the module's bound; now it offers more steps instead, steps).
export const runValue = (id, code) => valueOf(id, code);
const numOf = v => (typeof v === 'number' ? v : typeof v?.gale === 'number' ? v.gale : null);
// Round twenty-one: Random every night (owner: "excuse them and a few other select ones from random"). A roll never touches a look, a
// theme or a knob for knobs (those are page settings, extras.js, never in a pick), nor ROLL_SKIP: Hull (its big steps make most rolls
// trivial and its small ones pointless) and Duet (it needs two thumbs or two players). Bare night (it hides the HUD the roll's reveal
// needs) rolls only at Unhinged. stepsOf(id): the steps open to the save, default included, or none. wild: extras.js wild.
export const ROLL_SKIP = ['hull', 'duet'];
export const rollable = (id, wild = 'wild') => Boolean(byId[id]) && !ROLL_SKIP.includes(id) && (id !== 'bare' || wild === 'unhinged');
export function rollPick(stepsOf, rand = Math.random, wild = 'wild') {
  const p = {};
  for (const m of MODS) {
    if (!rollable(m.id, wild)) continue;
    let cs = stepsOf(m.id) ?? [];
    const d = cs.indexOf(m.def);
    if (wild === 'mild') {
      if (rand() >= 0.35) continue;
      cs = cs.filter((c, i) => d < 0 || Math.abs(i - d) <= Math.ceil((i < d ? d : cs.length - 1 - d) / 2));
    }
    if (wild === 'unhinged') cs = cs.filter(c => c !== m.def);
    if (!cs.length) continue;
    // Round twenty-one (the owner's session replayed: 58% of rolls totalled under ×0): a knob first draws a side, its default, an easier
    // step or a harder one, each as likely as the others where it has them, then a step on that side.
    const sides = [cs.filter(c => c === m.def), cs.filter(c => c !== m.def && price(m.id, c) < 1), cs.filter(c => c !== m.def && price(m.id, c) >= 1)].filter(q => q.length);
    const side = sides[Math.floor(rand() * sides.length)], c = side[Math.floor(rand() * side.length)];
    if (c && c !== m.def && !Object.keys(p).some(id => clash(id, m.id, p[id], c))) p[m.id] = c;
  }
  return pick(p);
}
// Round twenty-two (owner: "allow for same roll, slightly easier or harder"): a roll nudged one way. Two or three of the pick's knobs
// (three when rand says so and the pick has them) each move one step along stepsOf(id) to the neighbour that pays less (easier, dir -1) or
// more (harder, dir 1); a knob with no such neighbour is passed over for another. keep: ids that never move (a bought stat step).
// worth(pick) is the total the card shows; a step that leaves it where it was or moves it the other way (a knob that is idle or moot
// beside another, priced ×1) is passed over too. Returns { pick, moved: [id] }.
export function nudge(x, dir, stepsOf, rand = Math.random, keep = [], worth = q => reward(q)) {
  const p = pick(x), ids = Object.keys(p).filter(id => !keep.includes(id) && !SWITCH.includes(id)), want = Math.min(ids.length, rand() < 0.5 ? 2 : 3), out = { ...p }, moved = [];
  for (const id of [...ids].sort(() => rand() - 0.5)) {
    if (moved.length >= want) break;
    const cs = stepsOf(id) ?? [], i = cs.indexOf(p[id]), f = price(id, p[id]);
    const next = [cs[i - 1], cs[i + 1]].filter(c => c != null && i >= 0 && (dir < 0 ? price(id, c) < f : price(id, c) > f));
    if (!next.length) continue;
    const c = next.sort((a, b) => Math.abs(price(id, a) - f) - Math.abs(price(id, b) - f))[0];
    // A step onto the default would take the knob out of the roll, and its chip with it; the card must show what changed.
    if (c === byId[id].def) continue;
    const q = pick({ ...out, [id]: c });
    if ((q[id] ?? byId[id].def) !== c || Object.keys(out).some(o => o !== id && !(o in q))) continue;
    if (dir < 0 ? !(worth(q) < worth(out)) : !(worth(q) > worth(out))) continue;
    out[id] = c; moved.push(id);
  }
  return { pick: pick(out), moved };
}
// Round nineteen (owner: "Make each step of each knob matter; I see 4 and 9 hearts have the same multiplier"): along each side of a
// knob's default, going away from ×1, the factors move one way only and no two share a value. A side is one chain in step order, or two
// when its stat steps (grant) go the other way from its other steps (River speed: Calm water is easier, a slow river harder). A chain's
// way is that of its far end's factor (a chain whose factors are all ×1 goes down on the easy side, before the default, and up after).
// With split, stat steps are always a chain of their own (Knob stretch moves the other steps, never a stat level).
// chains(id, list, raw, split) -> [[code, ...] going away from the default, up (true) or down].
export function chains(id, list, raw, split = false) {
  const m = byId[id], d = list.indexOf(m.def), out = [];
  for (const [side, after] of [[list.slice(0, d).reverse(), false], [list.slice(d + 1), true]]) {
    const way = part => { const far = [...part].reverse().find(c => raw[c] !== 1); return far ? raw[far] > 1 : after; };
    const stat = c => Boolean(grantOf(id, halfOf(id, c)?.[0] ?? c)), a = side.filter(stat), b = side.filter(c => !stat(c));
    if (a.length && b.length && (split || way(a) !== way(b))) out.push([a, way(a)], [b, way(b)]);
    else if (side.length) out.push([side, way(side)]);
  }
  return out;
}
// Moves each factor of a chain only as far as needed: every step at least `gap` (a share) and `step` (hundredths) further from ×1 than
// the one before it. Returns { code: factor }.
export function monotone(id, list, raw, gap = 0.03, step = 0.02, split = false) {
  const out = { ...raw };
  for (const [chain, up] of chains(id, list, raw, split)) {
    let prev = 1;
    for (const c of chain) {
      const p = out[c];
      if (up && !(p >= prev * (1 + gap) - 1e-9 && p >= prev + step - 1e-9)) out[c] = Math.ceil(100 * Math.max(prev * (1 + gap), prev + step) - 1e-9) / 100;
      if (!up && !(p <= prev / (1 + gap) + 1e-9 && p <= prev - step + 1e-9)) out[c] = Math.max(0.01, Math.floor(100 * Math.min(prev / (1 + gap), prev - step) + 1e-9) / 100);
      prev = out[c];
    }
  }
  return out;
}
// A knob's factors, half steps included: PRICE (already monotone, mods-fit.mjs) for a listed step, a half the geometric mean of its two.
// Two steps that play the same value take the lower factor. Then the steps are held strictly apart (a hundredth). Round twenty-two: the
// factors no longer depend on Knob stretch. A step Knob stretch adds is priced as round twenty-one priced a stretched step (price **
// reach): the last listed step's factor raised to the added step's distance from the default over that step's (logarithms for a ratio,
// grow 'ratio'; plain differences for a share, grow 'add'), so its factor carries on the fitted curve the way its value carries on.
function ladderPrices(id) {
  if (LADDERS.has(id)) return LADDERS.get(id);
  const m = byId[id], list = [], raw = {}, best = new Map(), cs = codes(id), halves = fineOf(id);
  for (const c of fullCodes(id)) { list.push(c); const h = halves.find(q => q.startsWith(`${c}~`)); if (h) list.push(h); }
  const dist = c => { const v = numOf(valueOf(id, c)), d = numOf(valueOf(id, m.def)); return m.grow === 'add' ? v - d : Math.log(v); };
  const whole = c => {
    if (c === m.def) return 1;
    const x = extOf(id).find(q => q[0] === c);
    if (!x) return PRICE[id]?.[c] ?? 1;
    const last = x[2] === 'lo' ? cs[0] : cs[cs.length - 1], p = PRICE[id]?.[last] ?? 1;
    return Math.round(100 * p ** (dist(c) / dist(last))) / 100;
  };
  const key = c => (c === m.def || grantOf(id, c) ? `step ${c}` : JSON.stringify(valueOf(id, c)));
  const join = q => { best.clear(); for (const c of q) { const b = best.get(key(c)); if (b == null || raw[c] < b) best.set(key(c), raw[c]); } for (const c of q) raw[c] = best.get(key(c)); };
  // The whole steps first, then each half from its two, then all together (a half can play what a whole step plays).
  const wholes = list.filter(c => !halfOf(id, c));
  for (const c of wholes) raw[c] = whole(c);
  join(wholes);
  for (const c of list) { const h = halfOf(id, c); if (h) raw[c] = Math.round(100 * Math.sqrt(raw[h[0]] * raw[h[1]])) / 100; }
  join(list);
  const out = monotone(id, list, raw, 0, 0.01, false);
  LADDERS.set(id, out); return out;
}
// A step's factor on the reward (1 at the default).
// free: the stats a save bought before round eighteen-A ({ stat: level }); a stat step at or under that level is ×1.
export function price(id, code, free = null) {
  if (code === byId[id]?.def || !byId[id]) return 1;
  const g = free && grantOf(id, code);
  if (g && (free[g[0]] ?? 0) >= g[1]) return 1;
  return ladderPrices(id)[code] ?? 1;
}
// A clean pick: known ids, known codes, defaults dropped, in bit order; a modifier that conflicts with one before it is dropped. Takes a
// pick ({ id: code }), or a list of ids (each at its legacy step, as round sixteen's stacks were) or of 'id:code'.
export function pick(x) {
  const raw = {};
  if (Array.isArray(x)) for (const e of x) { const [id, code] = String(e).split(':'); if (byId[id]) raw[id] = code ?? byId[id].legacy; }
  else if (x && typeof x === 'object') for (const [id, code] of Object.entries(x)) if (byId[id]) raw[id] = String(code);
  const out = {};
  for (const m of MODS) {
    const code = raw[m.id]; if (code == null || code === m.def || !allCodes(m.id).includes(code)) continue;
    if (Object.keys(out).some(id => clash(id, m.id, out[id], code))) continue;
    out[m.id] = code;
  }
  return out;
}
export const clean = x => Object.keys(pick(x));
// Round nineteen (a code review: Spark on dropped a bought Long wick): a stat step (grant) clashes with nothing, as a bought stat went
// with any modifier. Pass the codes to ask about two steps; without them, two knobs (a stat step's knob still clashes at its other steps).
export const clash = (a, b, ca = null, cb = null) => !(ca && grantOf(a, ca)) && !(cb && grantOf(b, cb)) && Boolean(byId[a]?.conflicts.includes(b) || byId[b]?.conflicts.includes(a));
// Round nineteen (a code review: a stack that dies fast at Reward ceiling ×75 banked 126 embers a minute against 30.8): the factor a run
// banks at. Reward ceiling holds only for a run that reached dawn; any other run banks at most LOST_CAP, and never more than its own total
// (an easy stack's ease debt holds).
// Round twenty-one (owner: "losing paid and winning cost"): a total under ×0 burns in full on a run that ends before dawn and half on a
// dawn, so reaching dawn never costs more than sinking.
export const paid = (x, dawn) => Math.round(100 * (dawn ? (x < 0 ? x / 2 : x) : Math.min(LOST_CAP, x))) / 100;
// Round twenty-one: the least a run banks needs progress. Nothing under LEAST_FROM of the river, all of it from LEAST_FULL, a straight line
// between. A plain run (no pick) keeps round nineteen's rule: the least from the first stroke.
export const LEAST_FROM = 0.1, LEAST_FULL = 0.5;
export const leastShare = progress => Math.min(1, Math.max(0, (progress - LEAST_FROM) / (LEAST_FULL - LEAST_FROM)));
// What a run banks, as index.html bankRun banks it, so the farm tests and the replays bank exactly as the page: got0 is the embers caught
// with the page's own boons (rebirth, a mode's share) before the factor; x the pick's total; least the page's LEAST.
export function banked(got0, x, dawn, progress, least = 0, picked = true) {
  const mult = paid(x, dawn), got = Math.round(got0 * mult), leastN = Math.round(least * Math.min(1, mult) * (picked ? leastShare(progress) : 1));
  const out = mult < 0 ? got : Math.max(leastN, got);
  return { mult, got, leastN, banked: out, least: out > got };
}
// A pick's total from its factors: the harder ones as the HARD-norm of their logarithms; the easier ones, easiest first, at 1 / STACK to
// the power of their place.
// Under EASE the product runs into ease debt, a straight line from EASE down to the floor at a product of 0, so a very easy stack burns
// embers (a total under 0). A floor of 0 or more holds the total there instead, as before round nineteen. Rounded to hundredths.
// Round twenty-one (the sweep: a random roll's median total was ×0.08 to ×0.14, and a hard knob beside easy ones barely counted): when a
// pick has both, the easy side moves from that steep stacking towards the same HARD-norm as the hard side, the more so the harder the
// hard side (MIX: half way at a hard side of ×1.5). A pick with only easy or only hard steps totals exactly as before.
export const MIX = Math.log(1.5);
const normOf = ls => ls.reduce((a, l) => a + Math.abs(l) ** HARD, 0) ** (1 / HARD);
export function totalOf(fs, floor = META.floor, cap = META.cap) {
  const hard = fs.filter(f => f > 1).sort((a, b) => b - a);
  const easy = fs.filter(f => f < 1).sort((a, b) => a - b);
  const steep = easy.reduce((a, f, i) => a + Math.log(f) * STACK ** -i, 0), h = normOf(hard.map(Math.log));
  let p;
  if (!hard.length || !easy.length) p = easy.reduce((a, f, i) => a * f ** (STACK ** -i), 1) * Math.exp(hard.reduce((a, f) => a + Math.log(f) ** HARD, 0) ** (1 / HARD));
  else { const k = h / (h + MIX); p = Math.exp(h + (1 - k) * steep - k * normOf(easy.map(Math.log))); }
  const t = floor < 0 && p < EASE ? p + (p - EASE) * -floor / EASE : Math.max(floor, p);
  return Math.round(100 * Math.min(cap, t)) / 100;
}
// A stat step beside a knob its own knob clashes with (Long wick under Spark, which needs no wick) changes nothing, so it is ×1.
const idle = (p, id, code) => Boolean(grantOf(id, code)) && Object.keys(p).some(o => o !== id && clash(o, id));
// Round nineteen (calibration: Spark with Embers ×0.1, priced ×4.12, reached dawn on 100% of the owner's night 10 runs against 90% plain):
// Spark's flame never runs out, so fewer embers cost it nothing, and a harder Embers step beside Spark is ×1 (moot).
// Round twenty-one, measured with the competent bot (NOTES.md, "Round twenty-one"): two more harder steps change nothing, so each is ×1.
// Grip sure with any Gale step (Gale ×100% with sure grip reached dawn as often as the plain river on nights 1, 10 and 25), and a shorter
// Flame life on night 1 (Flame life ×0.33 stretched ×4, a flame of 6.5%, reached dawn on 6 of 6 seeds and caught as many embers as plain;
// from night 2 it sank every time). mootBy names what makes the step moot: a knob's id, or 'night' for night 1. night is the run's night,
// or null where no night is known (then night 1 is not assumed).
export function mootBy(p, id, code, night = null) {
  if (price(id, code) <= 1) return null;
  if (id === 'drought' && p.spark) return 'spark';
  if (id === 'gale' && p.ice === 'sure') return 'ice';
  if (id === 'flame' && night === 1) return 'night';
  return null;
}
export const moot = (p, id, code, night = null) => Boolean(mootBy(p, id, code, night));
// Round twenty-one (the sweep: Flame life ×0.33 with River speed ×2 played as River speed ×2 alone, and banked 6.0× the plain river a
// minute): a faster river carries the boat further on one flame, so beside a River speed step over ×1 a shorter Flame life is priced as the
// flame times the speed, read off Flame life's own steps (between two steps, a straight line in logarithms; ×1 from the default up).
function flameAt(v) {
  const pts = fullCodes('flame').map(c => [valueOf('flame', c), c]).filter(([w]) => typeof w === 'number').map(([w, c]) => [Math.log(w), Math.log(price('flame', c))]).sort((a, b) => a[0] - b[0]);
  const l = Math.log(v);
  if (l >= 0) return 1;
  if (l <= pts[0][0]) return Math.exp(pts[0][1]);
  const i = pts.findIndex(q => q[0] >= l), [a, b] = [pts[i - 1], pts[i]];
  return Math.round(100 * Math.exp(a[1] + (b[1] - a[1]) * (l - a[0]) / (b[0] - a[0]))) / 100;
}
// A step's factor inside a pick: ×1 when idle or moot; Flame life beside a faster river as above; else its own price.
export function priceIn(p, id, code, free = null, night = null) {
  if (idle(p, id, code) || moot(p, id, code, night)) return 1;
  const own = price(id, code, free);
  if (id === 'flame' && own > 1 && p.pace) {
    const sp = runValue('pace', p.pace), f = runValue('flame', code);
    if (typeof sp === 'number' && sp > 1 && typeof f === 'number') return Math.min(own, flameAt(f * sp));
  }
  return own;
}
export function reward(x, free = null, night = null) { const p = pick(x); return totalOf(Object.entries(p).map(([id, code]) => priceIn(p, id, code, free, night))); }
// A pick in words for the run record: 'none', or each id (at its legacy step) or 'id:code', joined by '+'. Round sixteen's records
// ('tide+gale') read the same.
export const label = x => Object.entries(pick(x)).map(([id, code]) => code === byId[id].legacy ? id : `${id}:${code}`).join('+') || 'none';
// Dare links. Round sixteen's ?mods= is a bit mask in base 36 (each modifier at its legacy step); it still opens. Round seventeen writes
// ?knobs=: two base 36 characters a modifier, its bit and its step's place in steps. Unknown bits and steps are ignored, so an old page
// reads a newer link safely.
export const encode = x => clean(x).filter(id => pick(x)[id] === byId[id].legacy).reduce((n, id) => n + 2 ** byId[id].bit, 0).toString(36);
export function decode(text) {
  if (typeof text !== 'string' || !/^[0-9a-z]{1,6}$/.test(text)) return {};
  const n = parseInt(text, 36);
  return pick(MODS.filter(m => OLD.includes(m.id) && Math.floor(n / 2 ** m.bit) % 2).map(m => m.id));
}
export const knobs = x => Object.entries(pick(x)).map(([id, code]) => byId[id].bit.toString(36) + wireOf(id).indexOf(code).toString(36)).join('');
export function unknobs(text) {
  if (typeof text !== 'string' || !/^([0-9a-z]{2}){1,24}$/.test(text)) return {};
  const raw = {};
  for (let i = 0; i < text.length; i += 2) { const m = MODS.find(q => q.bit === parseInt(text[i], 36)), code = m && wireOf(m.id)[parseInt(text[i + 1], 36)]; if (code) raw[m.id] = code; }
  return pick(raw);
}
// A dare link (kit/dare.js) carries the river; the pick rides beside it as ?knobs=, so the link's own format is unchanged.
// Round nineteen (a code review: a dare link carried Hull, which the friend's page may not have open): what a dare may carry. A knob of
// the beyond group and a half step (Finer steps, a beyond knob) stay at home; the page hides the dare when the run had either (dareable).
export const dareSafe = x => Object.fromEntries(Object.entries(pick(x)).filter(([id, code]) => byId[id].group !== 'beyond' && !halfOf(id, code)));
export const dareable = x => Object.keys(dareSafe(x)).length === Object.keys(pick(x)).length;
export function linkMods(href, x) { const p = dareSafe(x); if (!href || !Object.keys(p).length) return href; const u = new URL(href); u.searchParams.delete('mods'); u.searchParams.set('knobs', knobs(p)); return u.href; }
export const modsOf = search => { const q = new URLSearchParams(search); return dareSafe(q.has('knobs') ? unknobs(q.get('knobs')) : decode(q.get('mods') ?? '')); };
const fixed = (p, key) => Object.entries(p).reduce((a, [id, code]) => a * (byId[id].k(runValue(id, code))?.[key] ?? 1), 1);

// A run: the sim state plus each modifier's own state. Call after the page has set what it sets on s (gentle, grace, pass).
export function startRun(s, x = {}) {
  const p = pick(x), r = { s, pick: p, ids: Object.keys(p), mods: null, v: {} };
  r.mods = r.ids.map(id => byId[id]);
  for (const id of r.ids) r.v[id] = runValue(id, p[id]);
  r.k = r.mods.map(m => m.k(r.v[m.id]));
  r.speedK = r.k.reduce((a, k) => a * (k.speed ?? 1), 1); r.drainK = r.k.reduce((a, k) => a * (k.drain ?? 1), 1);
  // Round eighteen-A: a stat step sets its level as create() set a bought one (never lower than a level the run already has).
  for (const [stat, lv] of Object.entries(statsOf(p))) s.st[stat] = Math.max(s.st[stat] ?? 0, lv);
  if (r.ids.some(id => grantOf(id, p[id]))) { s.calm = 1 - 0.04 * s.st.calm; s.take = 0.05 + 0.012 * s.st.pull; }
  r.live = r.mods.filter(m => m.factors); r.pre = r.mods.filter(m => m.before); r.post = r.mods.filter(m => m.after);
  for (const m of r.mods) m.start?.(r);
  return r;
}
// One tick. Speed and drain factors go in through s.calm (which scales both the river's speed and the flame's drain in sim.js) and the
// Wick stat (which scales only the drain), and are put back after the step, so a pick never changes a number the sim keeps.
export function stepRun(r, target) {
  const s = r.s;
  if (!r.mods.length) return step(s, target);
  let fs = r.speedK, fd = r.drainK;
  for (const m of r.live) { const f = m.factors(r); fs *= f.speed ?? 1; fd *= f.drain ?? 1; }
  // Round eighteen-B: any stack, however far Knob reach pushes it, steps a river that moves and ends: speed is held between ×0.05 and ×8,
  // drain at or under ×50 (Spark's 0 stays 0), and a factor that is not a number counts as ×1.
  fs = Number.isFinite(fs) ? Math.min(8, Math.max(0.05, fs)) : 1; fd = Number.isFinite(fd) ? Math.min(50, Math.max(0, fd)) : 1;
  for (const m of r.pre) target = m.before(r, target);
  // Round eighteen-A: with no speed or drain factor the sim steps untouched (a stat step alone works through s.st), so a save that bought
  // stats steps tick for tick as on round seventeen.
  if (fs === 1 && fd === 1) { step(s, target); if (!s.over || s.over === 'dawn') for (const m of r.post) m.after(r); r.fs = fs; r.fd = fd; return s; }
  const calm = s.calm, wick = s.st.wick;
  s.calm = calm * fs; s.st.wick = (1 - (1 - 0.08 * wick) * fd / fs) / 0.08;
  step(s, target);
  s.calm = calm; s.st.wick = wick;
  if (!s.over || s.over === 'dawn') for (const m of r.post) m.after(r);
  r.fs = fs; r.fd = fd;
  return s;
}

// The night card: a night's numbers, read from the sim's own functions, and what a pick does to them. The node test steps the real
// sim with each knob at both ends and checks these against what it measures.
// gentle: a gentle story night (the page's default), which gives a spare heart; reborn: the player's rebirths (each quickens the river).
// free: a save's granted stats (price); stats: stat levels the run has besides the pick (an old dare link's).
export function nightCard(night, x = {}, stats = {}, { gentle = false, reborn = 0, free = null } = {}) {
  const p = pick(x), ids = Object.keys(p), sp = statsOf(p);
  stats = Object.fromEntries(STAT_IDS.map(k => [k, Math.max(Number(stats?.[k]) || 0, sp[k] ?? 0)]));
  const n = Math.max(1, Math.floor(night) || 1), s = create(1, n, false, [], stats, 1, reborn);
  const q = create(1, n, false, [], stats, 1, reborn); if (gentle) q.gentle = true;
  const P = pace(s), D = gradeOf(s), speedK = fixed(p, 'speed'), drainK = fixed(p, 'drain'), emberK = fixed(p, 'embers'), rockK = fixed(p, 'rocks');
  const start = 0.62 * P * s.calm, end = 1.24 * P * s.calm;
  // Seconds to dawn at the river's own speed (no waterfall, no boost): y = GOAL (e^(0.62 p calm t / GOAL) - 1) reaches GOAL at ln 2.
  const dawn = GOAL * Math.LN2 / (0.62 * P * s.calm * speedK);
  const rows = 10 * spacingDivisor(s, D) / (0.95 - 0.15 + 0.175); // rows per ten units, at the river's middle
  // Round seventeen: Tide takes out some rocks in its channel; the card counts them as fewer rows (rocks per row stay).
  const burn = 0.04 * P * s.calm * (1 - 0.08 * s.st.wick) * drainK; // flame lost per second at the start, without the warmth of an ember
  const light = fixed(p, 'sight'), swing = p.restless ? runValue('restless', p.restless) : null, hearts = p.oneheart && !grantOf('oneheart', p.oneheart) ? runValue('oneheart', p.oneheart) : null;
  return {
    night: n, pace: P, speed: [start * speedK, end * speedK], dawn,
    rows: rows * rockK, swing: swing == null ? swingChance(s, D) : swing < 0 ? 0 : Math.min(0.7, swingChance(s, D) + swing), ice: nightAt(n) ? (nightAt(n).has.ice ? nightAt(n).ice : 0) : n >= 2 ? (n === 2 ? ICE_NIGHT2 : ICE) : 0,
    width: 2 * half(s, 0), narrowing: narrowing(s),
    burn, flame: burn > 0 ? 1 / burn : Infinity, sight: reach(light) / reach(1), embers: emberK, hearts: hearts ?? (gentle ? Math.max(s.hearts, 2 + s.st.hearts) : s.hearts),
    hazards: hazards(n), own: nightStack(n), pick: p, stack: ids, reward: reward(p, free), mods: ids.map(id => ({ id, code: p[id], reward: price(id, p[id], free), nums: byId[id].nums(s, runValue(id, p[id])) })), sim: s,
  };
}
// What a night brings, from sim.js's thresholds (fog 7, wind 9, wisps 10, rain 13, lightning 19; the special rows from night 6).
export const HAZARDS = [[2, 'ice'], [4, 'bob'], [5, 'fall'], [6, 'log'], [7, 'fog'], [8, 'pool'], [9, 'wind'], [10, 'wisp'], [11, 'gate'], [12, 'chaser'], [13, 'rain'], [14, 'slide'], [15, 'hidden'], [17, 'spinner'], [18, 'geyser'], [19, 'flash'], [20, 'isle']];
export const hazards = n => (nightAt(n) ? nightAt(n).hazards.split(' ').filter(Boolean) : HAZARDS.filter(h => n >= h[0]).map(h => h[1]));
// Round eighteen-A (owner: "the nights' increasing difficulty are just required modifiers, too, no?"): a night's own stack, read from
// nights.js against night 1: its river pace and rock rows as factors, how much narrower it runs, its swing chance, its waterfalls and the
// hazards it brings. The sheet shows it beside the player's pick. Round eighteen-B: nights past 50 have made rows (nights.js nightAt).
export function nightStack(n) {
  const T = nightAt(n), one = nightAt(1); if (!T) return null;
  return { pace: T.pace / one.pace, rows: T.spacing / one.spacing, narrow: T.narrow, swing: T.swing, falls: T.falls.length, hazards: hazards(n) };
}
// Where a night stands against night 1 and against night 50: the product of its pace and row density.
export const grade = n => { const a = create(1, n, false, []), one = create(1, 1, false, []); return pace(a) * spacingDivisor(a) / (pace(one) * spacingDivisor(one)); };
export { DT, nightPace };
