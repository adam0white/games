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
// A pick is { id: code } with only steps away from their defaults. Its reward is the product of each step's factor (PRICE, fitted by
// mods-fit.mjs from measured play, NOTES "Round seventeen"), held between FLOOR and CAP and rounded to hundredths: a step that makes the
// night easier pays under ×1, a harder one over. A run on no modifiers, or with every knob at its default, steps sim.js exactly as
// before (stepRun calls step(s, target) and nothing else), so the bots, the parity check and the server's rows are unchanged.
import { step, create, pace, nightPace, spacingDivisor, swingChance, narrowing, gradeOf, reach, half, GOAL, ICE, ICE_NIGHT2, DT } from '../sim.js?v=24';
import tide from './tide.js?v=3';
import spark from './spark.js?v=2';
import duet from './duet.js?v=2';
import gale from './gale.js?v=2';
import moonless from './moonless.js?v=2';
import drought from './drought.js?v=2';
import oneheart from './oneheart.js?v=2';
import restless from './restless.js?v=2';
import ice from './ice.js?v=2';
import skittish from './skittish.js?v=2';
import paceKnob from './pace.js?v=1';
import flame from './flame.js?v=1';
import bare from './bare.js?v=1';
import { PRICE } from './prices.js?v=2';

export const MODS = [tide, spark, duet, gale, moonless, drought, oneheart, restless, ice, skittish, paceKnob, flame, bare].sort((a, b) => a.bit - b.bit);
export const FLOOR = 0.2, CAP = 5;
export const GROUPS = ['river', 'light', 'boat', 'meta'];
export const byId = Object.fromEntries(MODS.map(m => [m.id, m]));
// The ten of round sixteen, which have a lantern:set:mod_<id> save (on/off); the knobs keep their step under lantern:set:knob_<id>.
export const OLD = ['tide', 'spark', 'duet', 'gale', 'moonless', 'drought', 'oneheart', 'restless', 'ice', 'skittish'];
export const SWITCH = ['spark', 'duet'];
// The old side modes that are now modifiers; a link with ?mode=<id> opens the main river with that one on.
export const FROM_MODE = ['tide', 'spark', 'duet'];
export const codes = id => byId[id].steps.map(st => st[0]);
export const valueOf = (id, code) => (byId[id].steps.find(st => st[0] === code) ?? byId[id].steps.find(st => st[0] === byId[id].def))[1];
// A step's factor on the reward (1 at the default).
export const price = (id, code) => code === byId[id]?.def ? 1 : PRICE[id]?.[code] ?? 1;
// A clean pick: known ids, known codes, defaults dropped, in bit order; a modifier that conflicts with one before it is dropped. Takes a
// pick ({ id: code }), or a list of ids (each at its legacy step, as round sixteen's stacks were) or of 'id:code'.
export function pick(x) {
  const raw = {};
  if (Array.isArray(x)) for (const e of x) { const [id, code] = String(e).split(':'); if (byId[id]) raw[id] = code ?? byId[id].legacy; }
  else if (x && typeof x === 'object') for (const [id, code] of Object.entries(x)) if (byId[id]) raw[id] = String(code);
  const out = {};
  for (const m of MODS) {
    const code = raw[m.id]; if (code == null || code === m.def || !codes(m.id).includes(code)) continue;
    if (Object.keys(out).some(id => m.conflicts.includes(id) || byId[id].conflicts.includes(m.id))) continue;
    out[m.id] = code;
  }
  return out;
}
export const clean = x => Object.keys(pick(x));
export const clash = (a, b) => byId[a]?.conflicts.includes(b) || byId[b]?.conflicts.includes(a);
export function reward(x) { const p = pick(x); return Math.round(100 * Math.min(CAP, Math.max(FLOOR, Object.entries(p).reduce((a, [id, code]) => a * price(id, code), 1)))) / 100; }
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
export const knobs = x => Object.entries(pick(x)).map(([id, code]) => byId[id].bit.toString(36) + codes(id).indexOf(code).toString(36)).join('');
export function unknobs(text) {
  if (typeof text !== 'string' || !/^([0-9a-z]{2}){1,16}$/.test(text)) return {};
  const raw = {};
  for (let i = 0; i < text.length; i += 2) { const m = MODS.find(q => q.bit === parseInt(text[i], 36)), code = m && codes(m.id)[parseInt(text[i + 1], 36)]; if (code) raw[m.id] = code; }
  return pick(raw);
}
// A dare link (kit/dare.js) carries the river; the pick rides beside it as ?knobs=, so the link's own format is unchanged.
export function linkMods(href, x) { const p = pick(x); if (!href || !Object.keys(p).length) return href; const u = new URL(href); u.searchParams.delete('mods'); u.searchParams.set('knobs', knobs(p)); return u.href; }
export const modsOf = search => { const q = new URLSearchParams(search); return q.has('knobs') ? unknobs(q.get('knobs')) : decode(q.get('mods') ?? ''); };
const fixed = (p, key) => Object.entries(p).reduce((a, [id, code]) => a * (byId[id].k(valueOf(id, code))?.[key] ?? 1), 1);

// A run: the sim state plus each modifier's own state. Call after the page has set what it sets on s (gentle, grace, pass).
export function startRun(s, x = {}) {
  const p = pick(x), r = { s, pick: p, ids: Object.keys(p), mods: null, v: {} };
  r.mods = r.ids.map(id => byId[id]);
  for (const id of r.ids) r.v[id] = valueOf(id, p[id]);
  r.k = r.mods.map(m => m.k(r.v[m.id]));
  r.speedK = r.k.reduce((a, k) => a * (k.speed ?? 1), 1); r.drainK = r.k.reduce((a, k) => a * (k.drain ?? 1), 1);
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
  for (const m of r.pre) target = m.before(r, target);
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
export function nightCard(night, x = {}, stats = {}, { gentle = false, reborn = 0 } = {}) {
  const n = Math.max(1, Math.floor(night) || 1), s = create(1, n, false, [], stats, 1, reborn), p = pick(x), ids = Object.keys(p);
  const q = create(1, n, false, [], stats, 1, reborn); if (gentle) q.gentle = true;
  const P = pace(s), D = gradeOf(s), speedK = fixed(p, 'speed'), drainK = fixed(p, 'drain'), emberK = fixed(p, 'embers'), rockK = fixed(p, 'rocks');
  const start = 0.62 * P * s.calm, end = 1.24 * P * s.calm;
  // Seconds to dawn at the river's own speed (no waterfall, no boost): y = GOAL (e^(0.62 p calm t / GOAL) - 1) reaches GOAL at ln 2.
  const dawn = GOAL * Math.LN2 / (0.62 * P * s.calm * speedK);
  const rows = 10 * spacingDivisor(s, D) / (0.95 - 0.15 + 0.175); // rows per ten units, at the river's middle
  // Round seventeen: Tide takes out some rocks in its channel; the card counts them as fewer rows (rocks per row stay).
  const burn = 0.04 * P * s.calm * (1 - 0.08 * s.st.wick) * drainK; // flame lost per second at the start, without the warmth of an ember
  const light = fixed(p, 'sight'), swing = p.restless ? valueOf('restless', p.restless) : null, hearts = p.oneheart ? valueOf('oneheart', p.oneheart) : null;
  return {
    night: n, pace: P, speed: [start * speedK, end * speedK], dawn,
    rows: rows * rockK, swing: swing == null ? swingChance(s, D) : swing < 0 ? 0 : Math.min(0.7, swingChance(s, D) + swing), ice: n >= 2 ? (n === 2 ? ICE_NIGHT2 : ICE) : 0,
    width: 2 * half(s, 0), narrowing: narrowing(s),
    burn, flame: burn > 0 ? 1 / burn : Infinity, sight: reach(light) / reach(1), embers: emberK, hearts: hearts ?? (gentle ? Math.max(s.hearts, 2 + s.st.hearts) : s.hearts),
    hazards: hazards(n), pick: p, stack: ids, reward: reward(p), mods: ids.map(id => ({ id, code: p[id], reward: price(id, p[id]), nums: byId[id].nums(s, valueOf(id, p[id])) })), sim: s,
  };
}
// What a night brings, from sim.js's thresholds (fog 7, wind 9, wisps 10, rain 13, lightning 19; the special rows from night 6).
export const HAZARDS = [[2, 'ice'], [4, 'bob'], [5, 'fall'], [6, 'log'], [7, 'fog'], [8, 'pool'], [9, 'wind'], [10, 'wisp'], [11, 'gate'], [12, 'chaser'], [13, 'rain'], [14, 'slide'], [15, 'hidden'], [17, 'spinner'], [18, 'geyser'], [19, 'flash'], [20, 'isle']];
export const hazards = n => HAZARDS.filter(h => n >= h[0]).map(h => h[1]);
// Where a night stands against night 1 and against night 50: the product of its pace and row density.
export const grade = n => { const a = create(1, n, false, []), one = create(1, 1, false, []); return pace(a) * spacingDivisor(a) / (pace(one) * spacingDivisor(one)); };
export { DT, nightPace };
