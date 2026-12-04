// Lantern's modifiers (round sixteen; owner, 2026-12-03: "make them on par with the main game as if they're just light addons on top ...
// Maybe we can offer these as difficulty modifiers that compound"). A modifier is a small module that changes a story night of the main
// river: the same sim (sim.js, untouched), renderer, HUD, shop stats and results. This file is the registry and the one place a stack is
// applied, so the page, the bots and the night card all read the same numbers.
//
// A module declares: id; bit (its place in a dare link's mask: append only, never reuse); name and rule ({ en, tr }, one line); group
// (river, light or boat: where the sheet lists it); reward (what it multiplies a night's embers by); conflicts (ids it cannot stack with);
// k, its fixed numbers against Lantern's own (speed, drain, embers, hearts: each a factor, 1 when left out); and optional hooks:
// start(r) once after create, factors(r) per tick for a speed or drain that changes with the water, before(r, target) -> target before
// each sim step, after(r) after it, nums() -> [[word key, text]] for the sheet and the night card.
//
// Stacking: effects compose (speed and drain factors multiply; hooks run in bit order); rewards multiply, capped at CAP:
//   reward(stack) = min(CAP, product of each modifier's reward), rounded to hundredths.
// A run on no modifiers steps sim.js exactly as before (stepRun calls step(s, target) and nothing else), so the bots, the parity check
// and the server's rows are unchanged.
import { step, create, pace, nightPace, spacingDivisor, swingChance, narrowing, gradeOf, reach, half, GOAL, ICE, ICE_NIGHT2, DT } from '../sim.js?v=24';
import tide from './tide.js?v=1';
import spark from './spark.js?v=1';
import duet from './duet.js?v=1';
import gale from './gale.js?v=1';
import moonless from './moonless.js?v=1';
import drought from './drought.js?v=1';
import oneheart from './oneheart.js?v=1';
import restless from './restless.js?v=1';
import ice from './ice.js?v=1';
import skittish from './skittish.js?v=1';

export const MODS = [tide, spark, duet, gale, moonless, drought, oneheart, restless, ice, skittish].sort((a, b) => a.bit - b.bit);
export const CAP = 3;
export const GROUPS = ['river', 'light', 'boat'];
export const byId = Object.fromEntries(MODS.map(m => [m.id, m]));
// The old side modes that are now modifiers; a link with ?mode=<id> opens the main river with that one on.
export const FROM_MODE = ['tide', 'spark', 'duet'];

// A clean stack: known ids, each once, in bit order; a modifier that conflicts with one before it is dropped.
export function clean(ids) {
  const out = [];
  for (const m of MODS) if (Array.isArray(ids) && ids.includes(m.id) && !out.some(id => m.conflicts.includes(id) || byId[id].conflicts.includes(m.id))) out.push(m.id);
  return out;
}
export const clash = (a, b) => byId[a]?.conflicts.includes(b) || byId[b]?.conflicts.includes(a);
export function reward(ids) { return Math.round(100 * Math.min(CAP, clean(ids).reduce((p, id) => p * byId[id].reward, 1))) / 100; }
// A dare link carries the stack as a bit mask in base 36 (?mods=...). Unknown bits are ignored, so an old page reads a newer link safely.
export const encode = ids => clean(ids).reduce((n, id) => n + 2 ** byId[id].bit, 0).toString(36);
export function decode(text) {
  if (typeof text !== 'string' || !/^[0-9a-z]{1,6}$/.test(text)) return [];
  const n = parseInt(text, 36);
  return clean(MODS.filter(m => Math.floor(n / 2 ** m.bit) % 2).map(m => m.id));
}
// A dare link (kit/dare.js) carries the river; the stack rides beside it as ?mods=, so the link's own format is unchanged.
export function linkMods(href, ids) { if (!href || !clean(ids).length) return href; const u = new URL(href); u.searchParams.set('mods', encode(ids)); return u.href; }
export const modsOf = search => decode(new URLSearchParams(search).get('mods') ?? '');
const fixed = (ids, key) => clean(ids).reduce((p, id) => p * (byId[id].k?.[key] ?? 1), 1);

// A run: the sim state plus each modifier's own state. Call after the page has set what it sets on s (gentle, grace, pass).
export function startRun(s, ids = []) {
  const r = { s, ids: clean(ids), mods: null };
  r.mods = r.ids.map(id => byId[id]);
  for (const m of r.mods) m.start?.(r);
  return r;
}
// One tick. Speed and drain factors go in through s.calm (which scales both the river's speed and the flame's drain in sim.js) and the
// Wick stat (which scales only the drain), and are put back after the step, so a stack never changes a number the sim keeps.
export function stepRun(r, target) {
  const s = r.s;
  if (!r.mods.length) return step(s, target);
  let fs = 1, fd = 1;
  for (const m of r.mods) {
    fs *= m.k?.speed ?? 1; fd *= m.k?.drain ?? 1;
    const f = m.factors?.(r); if (f) { fs *= f.speed ?? 1; fd *= f.drain ?? 1; }
  }
  for (const m of r.mods) if (m.before) target = m.before(r, target);
  const calm = s.calm, wick = s.st.wick;
  s.calm = calm * fs; s.st.wick = (1 - (1 - 0.08 * wick) * fd / fs) / 0.08;
  step(s, target);
  s.calm = calm; s.st.wick = wick;
  if (!s.over || s.over === 'dawn') for (const m of r.mods) m.after?.(r);
  r.fs = fs; r.fd = fd;
  return s;
}

// The night card: a night's numbers, read from the sim's own functions, and what a stack does to them. The node test steps the real
// sim with each stack and checks these against what it measures.
// gentle: a gentle story night (the page's default), which gives a spare heart; reborn: the player's rebirths (each quickens the river).
export function nightCard(night, ids = [], stats = {}, { gentle = false, reborn = 0 } = {}) {
  const n = Math.max(1, Math.floor(night) || 1), s = create(1, n, false, [], stats, 1, reborn), stack = clean(ids);
  const p = pace(s), D = gradeOf(s), speedK = fixed(stack, 'speed'), drainK = fixed(stack, 'drain'), emberK = fixed(stack, 'embers');
  const start = 0.62 * p * s.calm, end = 1.24 * p * s.calm;
  // Seconds to dawn at the river's own speed (no waterfall, no boost): y = GOAL (e^(0.62 p calm t / GOAL) - 1) reaches GOAL at ln 2.
  const dawn = GOAL * Math.LN2 / (0.62 * p * s.calm * speedK);
  const rows = 10 * spacingDivisor(s, D) / (0.95 - 0.15 + 0.175); // rows per ten units, at the river's middle
  const burn = 0.04 * p * s.calm * (1 - 0.08 * s.st.wick) * drainK; // flame lost per second at the start, without the warmth of an ember
  const light = fixed(stack, 'sight');
  return {
    night: n, pace: p, speed: [start * speedK, end * speedK], dawn,
    rows, swing: Math.min(0.7, swingChance(s, D) + (stack.includes('restless') ? 1 : 0)), ice: n >= 2 ? (n === 2 ? ICE_NIGHT2 : ICE) : 0,
    width: 2 * half(s, 0), narrowing: narrowing(s),
    burn, flame: burn > 0 ? 1 / burn : Infinity, sight: reach(light) / reach(1), embers: emberK, hearts: stack.includes('oneheart') ? 1 : gentle ? Math.max(s.hearts, 2 + s.st.hearts) : s.hearts,
    hazards: hazards(n), stack, reward: reward(stack), mods: stack.map(id => ({ id, reward: byId[id].reward, nums: byId[id].nums(s) })), sim: s,
  };
}
// What a night brings, from sim.js's thresholds (fog 7, wind 9, wisps 10, rain 13, lightning 19; the special rows from night 6).
export const HAZARDS = [[2, 'ice'], [4, 'bob'], [5, 'fall'], [6, 'log'], [7, 'fog'], [8, 'pool'], [9, 'wind'], [10, 'wisp'], [11, 'gate'], [12, 'chaser'], [13, 'rain'], [14, 'slide'], [15, 'hidden'], [17, 'spinner'], [18, 'geyser'], [19, 'flash'], [20, 'isle']];
export const hazards = n => HAZARDS.filter(h => n >= h[0]).map(h => h[1]);
// Where a night stands against night 1 and against night 50: the product of its pace and row density. A stack's difficulty is shown as
// its reward, which the bots' table in NOTES ties to how much harder it plays.
export const grade = n => { const a = create(1, n, false, []), one = create(1, 1, false, []); return pace(a) * spacingDivisor(a) / (pace(one) * spacingDivisor(one)); };
export { DT, nightPace };
