// Round eighteen-B: the nights past 50 and random knob stacks, played to the end by mods-fit's competent bot.
//   node experiments/lantern/bots-beyond.mjs [stacks=240] [seeds=6]
// Owner: "Every combination must load, run and end." Each run must end by itself (dawn, the flame out, or the last heart) within an hour of
// river time, and no number the page reads may be NaN or infinite on any tick. Stacks draw every knob at any step (half steps and Hull
// included) with Knob reach, Finer steps and the reward's floor and ceiling drawn too; a fixed set of corner stacks goes first.
// Exit code 1 on any failure. NOTES.md "Round eighteen-B" has the last counts.
import { create, GRACE_PASS, GOAL } from './sim.js?v=27';
import * as M from './mods/index.js?v=8';
import { competent } from './mods-fit.mjs';
import { MIN_GAP } from './mods/duet.js?v=5';

const STACKS = Number(process.argv[2]) || 240, SEEDS = Number(process.argv[3]) || 6, CAP = 60 * 3600;
const LOADOUTS = [{}, { hearts: 2, calm: 3, wick: 3, pull: 3 }];
const rng = seed => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const bad = v => typeof v === 'number' && !Number.isFinite(v);
function play(seed, night, pick, loadout) {
  const s = create(seed, night, false, undefined, loadout);
  s.gentle = true; s.grace = GRACE_PASS; s.pass = true;
  const r = M.startRun(s, pick), mem = new Map(), spark = r.mods.find(m => m.id === 'spark'), duet = r.ids.includes('duet');
  let i = 0;
  for (; i < CAP && !s.over; i++) {
    if (spark && r.tin > 0 && r.vis < 0.3) spark.strike(r);
    let target;
    if (duet) { const x = s.x; s.x = (x + r.x2) / 2; target = competent(r, mem) - MIN_GAP / 2; s.x = x; r.target2 = target + MIN_GAP; }
    else target = competent(r, mem);
    M.stepRun(r, target);
    if (mem.size > 400) for (const k of mem.keys()) if (k.y < s.y - 0.5) mem.delete(k);
    if (i % 30 === 0) for (const k of ['x', 'y', 'light', 't', 'taken', 'hearts', 'bonus']) if (bad(s[k])) return { fail: `${k} is ${s[k]} at tick ${i}` };
  }
  for (const k of ['x', 'y', 'light', 't', 'taken', 'hearts']) if (bad(s[k])) return { fail: `${k} is ${s[k]} at the end` };
  if (!s.over) return { fail: `no end after ${i} ticks (y ${s.y.toFixed(2)} of ${GOAL})` };
  return { over: s.over, ticks: i };
}
const fails = [], seen = { runs: 0, dawn: 0, ticks: 0, slowest: 0, ends: {} };
function run(what, seed, night, pick, loadout) {
  const o = play(seed, night, pick, loadout); seen.runs++;
  if (o.fail) { fails.push(`${what}: ${o.fail}`); return; }
  seen.ticks += o.ticks; seen.slowest = Math.max(seen.slowest, o.ticks); seen.ends[o.over] = (seen.ends[o.over] ?? 0) + 1; if (o.over === 'dawn') seen.dawn++;
}
const t0 = Date.now();
// 1. Nights past 50, no knobs: a sample along the curve to the largest safe integer.
const NIGHTS_PAST = [51, 52, 60, 75, 100, 150, 300, 1000, 1e5, 1e9, Number.MAX_SAFE_INTEGER];
for (const night of NIGHTS_PAST) for (const [li, lo] of LOADOUTS.entries()) for (let k = 1; k <= SEEDS; k++) run(`night ${night} loadout ${li} seed ${k}`, k * 7919 + li, night, {}, lo);
const pastRuns = seen.runs;
// 2. Corner stacks: every knob at its hardest and its easiest step, with Hull at both ends. Round twenty-two: the ends are the furthest
// steps Knob stretch ×3 adds (mods/index.js fullCodes), played at reach 1 (as a link carrying them is) and at ×3.
const hardest = Object.fromEntries(M.MODS.map(m => [m.id, M.fullCodes(m.id).at(-1)])), easiest = Object.fromEntries(M.MODS.map(m => [m.id, M.fullCodes(m.id)[0]]));
const corners = [hardest, easiest, { ...hardest, hull: 'h3' }, { ...easiest, hull: 'h0.5' }, { pace: 'x3', boulders: 'x2', hull: 'h3', gale: 'g100' }, { pace: 'x0.35', flame: 'x3', spark: 'on' }];
for (const [ci, c] of corners.entries()) for (const reach of [1, 3]) for (const night of [1, 50, 1000]) {
  M.setMeta({ reach, fine: true });
  run(`corner ${ci} reach ${reach} night ${night}: ${JSON.stringify(M.pick(c))}`, 31 + ci, night, c, LOADOUTS[ci % 2]);
}
// 3. Random stacks: every knob at a random step (halves included) half the time, a random night (a third past 50), random knobs for knobs.
const rand = rng(20261204);
const any = list => list[Math.floor(rand() * list.length)];
for (let i = 0; i < STACKS; i++) {
  const meta = { reach: any([0.25, 0.5, 1, 1, 1.5, 2, 3]), fine: rand() < 0.5, floor: any([0.2, 0.1, 0.05, 0.01]), cap: any([5, 10, 25, 100]) };
  M.setMeta(meta);
  const p = {}; for (const m of M.MODS) if (rand() < 0.5) p[m.id] = any(M.allCodes(m.id));
  const night = rand() < 0.34 ? any(NIGHTS_PAST) : 1 + Math.floor(rand() * 50), pick = M.pick(p), x = M.reward(pick);
  if (!(x >= meta.floor - 1e-9 && x <= meta.cap + 1e-9)) fails.push(`stack ${i}: reward ${x} outside ${meta.floor}..${meta.cap}`);
  run(`stack ${i} night ${night} ${JSON.stringify(meta)} ${JSON.stringify(pick)}`, 1000 + i, night, pick, any(LOADOUTS));
}
M.setMeta(M.META_DEF);
const secs = ((Date.now() - t0) / 1000).toFixed(0);
console.log(`${fails.length ? 'FAIL' : 'ok  '} ${seen.runs} runs (${pastRuns} on nights past 50, ${corners.length * 6} corner stacks, ${STACKS} random stacks) in ${secs} s: ${seen.runs - fails.length} ended with every number finite; ends ${JSON.stringify(seen.ends)}; slowest ${(seen.slowest / 60).toFixed(0)} s of river`);
for (const f of fails.slice(0, 20)) console.log('  ', f);
process.exit(fails.length ? 1 : 0);
