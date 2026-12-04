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
// A pick is { id: code } with only steps away from their defaults. Its reward is the product of each step's factor (PRICE, fitted by
// mods-fit.mjs from measured play, NOTES "Round seventeen"), held between FLOOR and CAP and rounded to hundredths: a step that makes the
// night easier pays under ×1, a harder one over. A run on no modifiers, or with every knob at its default, steps sim.js exactly as
// before (stepRun calls step(s, target) and nothing else), so the bots, the parity check and the server's rows are unchanged.
import { step, create, pace, nightPace, spacingDivisor, swingChance, narrowing, gradeOf, reach, half, GOAL, ICE, ICE_NIGHT2, DT } from '../sim.js?v=27';
import tide from './tide.js?v=6';
import spark from './spark.js?v=5';
import duet from './duet.js?v=5';
import gale from './gale.js?v=5';
import moonless, { moonShow } from './moonless.js?v=5';
export { moonShow };
import drought from './drought.js?v=5';
import oneheart from './oneheart.js?v=5';
import restless from './restless.js?v=5';
import ice from './ice.js?v=5';
import skittish from './skittish.js?v=5';
import paceKnob from './pace.js?v=3';
import flame from './flame.js?v=3';
import bare from './bare.js?v=1';
import field from './field.js?v=3';
import reachKnob from './reach.js?v=1';
import hull from './hull.js?v=1';
import boulders from './boulders.js?v=2';
import { PRICE } from './prices.js?v=4';
import { nightAt } from '../nights.js?v=2';

export const MODS = [tide, spark, duet, gale, moonless, drought, oneheart, restless, ice, skittish, paceKnob, flame, bare, field, reachKnob, hull, boulders].sort((a, b) => a.bit - b.bit);
export const FLOOR = 0.2, CAP = 5;
// Round eighteen-B (owner: "knobs for knobs"): four knobs about the knobs, open once night 50 is beaten. The page sets them (setMeta) from
// its settings; at their defaults (here) every function below answers as before, so the bots, the fit and the parity check, which never
// call setMeta, are unchanged.
//   reach   Knob reach: each numeric step's distance from ×1 is raised to this power (push(v, m) in each module, bounded there so the sim
//           still steps), and its price with it (price ** reach)
//   fine    Finer steps: the sheet shows the half steps between neighbouring steps (fineOf); a pick and a link accept them always
//   floor, cap   where the reward is held (0.2 and 5 by default)
export const META_DEF = Object.freeze({ reach: 1, fine: false, floor: FLOOR, cap: CAP });
let META = META_DEF;
export const meta = () => META;
export function setMeta(m = {}) {
  const num = (v, d, lo, hi) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
  META = Object.freeze({ reach: num(m.reach, 1, 1, 4), fine: m.fine === true, floor: num(m.floor, FLOOR, 0.001, FLOOR), cap: num(m.cap, CAP, CAP, 1e6) });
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
// Round eighteen-B: Finer steps. A half step 'a~b' sits between neighbouring steps a and b (both numbers, neither a stat level); its value
// is their geometric mean (both above 0) or their mean, its price the geometric mean of theirs. A module opts in with fine (true, or a
// test of the two values). Halves go last in the link order, after the module's own wire.
const HALF = new Map();
export function fineOf(id) {
  if (HALF.has(id)) return HALF.get(id);
  const m = byId[id], out = [];
  if (m?.fine) for (let i = 0; i + 1 < m.steps.length; i++) {
    const [a, va] = m.steps[i], [b, vb] = m.steps[i + 1];
    if (typeof va !== 'number' || typeof vb !== 'number' || m.grant?.(a) || m.grant?.(b)) continue;
    if (typeof m.fine === 'function' && !m.fine(va, vb)) continue;
    out.push(`${a}~${b}`);
  }
  HALF.set(id, out); return out;
}
export const allCodes = id => [...codes(id), ...fineOf(id)];
export const wireOf = id => [...(byId[id].wire ?? codes(id)), ...fineOf(id)];
// The step a half sits between, in the knob's order ([a, b]), or null for a whole step.
export const halfOf = (id, code) => (fineOf(id).includes(code) ? code.split('~') : null);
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
  return (byId[id].steps.find(st => st[0] === code) ?? byId[id].steps.find(st => st[0] === byId[id].def))[1];
};
// A run's value: Knob reach pushes it past the listed steps (push in the module), never for a stat level.
export const runValue = (id, code) => { const v = valueOf(id, code), m = byId[id]; return META.reach !== 1 && m.push && !grantOf(id, code) ? m.push(v, META.reach) : v; };
// Round nineteen (a code review: ice s1.6 at Knob reach 4 priced ×39 while its slide had stopped at 2 s): the reach a step's value really
// gets, the smallest m from 1 to the Knob reach whose push gives what the full reach gives. Once a module's bound holds the value, more
// reach changes nothing on the river, and so nothing in the price. A value that never meets its bound gets the whole reach.
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
export function reachOf(id, code) {
  const R = META.reach, m = byId[id];
  if (R === 1 || !m?.push || grantOf(id, code)) return 1;
  const v = valueOf(id, code), top = m.push(v, R);
  if (same(m.push(v, 1), top)) return 1;
  let lo = 1, hi = R;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (same(m.push(v, mid), top)) hi = mid; else lo = mid; }
  return hi;
}
// A step's factor on the reward (1 at the default).
// free: the stats a save bought before round eighteen-A ({ stat: level }); a stat step at or under that level is ×1.
export function price(id, code, free = null) {
  if (code === byId[id]?.def) return 1;
  const h = halfOf(id, code);
  if (h) return Math.round(100 * Math.sqrt(price(id, h[0], free) * price(id, h[1], free))) / 100;
  const g = free && grantOf(id, code);
  const p = g && (free[g[0]] ?? 0) >= g[1] ? 1 : PRICE[id]?.[code] ?? 1;
  const m = reachOf(id, code);
  return m !== 1 ? Math.round(100 * p ** m) / 100 : p;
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
// banks at. Reward ceiling and floor hold only for a run that reached dawn; any other run is held between FLOOR and CAP, as with the knobs
// at their defaults.
export const paid = (x, dawn) => (dawn ? x : Math.round(100 * Math.min(CAP, Math.max(FLOOR, x))) / 100);
// A stat step beside a knob its own knob clashes with (Long wick under Spark, which needs no wick) changes nothing, so it is ×1.
const idle = (p, id, code) => Boolean(grantOf(id, code)) && Object.keys(p).some(o => o !== id && clash(o, id));
export function reward(x, free = null) { const p = pick(x); return Math.round(100 * Math.min(META.cap, Math.max(META.floor, Object.entries(p).reduce((a, [id, code]) => a * (idle(p, id, code) ? 1 : price(id, code, free)), 1)))) / 100; }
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
