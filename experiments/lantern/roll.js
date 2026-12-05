// Round twenty-one (owner: "especially love the random mode where it breaks all at once"; his rolls: 14 of 29 ended in under 3 s): a roll
// of Random every night is checked before its river starts. The light-limited bot of mods-fit.mjs (mods/bot.js) rides the roll for
// CHECK_S seconds on the run's own seed and on two more; a roll it cannot keep alive that long on the run's seed, or on two of the three,
// is rolled again, up to TRIES times, and then the roll that lasted longest is kept. A roll still breaks the night: it only has to give
// the player a few seconds. Pure: no page, no Math.random but the roll's own rand.
import { create, GRACE, GRACE_PASS } from './sim.js?v=27';
import { startRun, stepRun, rollPick, reward } from './mods/index.js?v=8';
import { competent } from './mods/bot.js?v=2';

// Round twenty-two (the owner's lab records: he plays the classic river, where a bank hit is a blow, and 24 of his 49 rolls ended in under
// 3 s; 10 of 27 early ends came before his first touch): the check rides the run's own river rule (rule: gentle, pass and grace as the
// page set them on the run, the run's stats and rebirths), and a roll must also let a boat nobody steers live IDLE_S seconds on the run's
// seed. rule left out: the gentle river with the pass grace, as round twenty-one checked.
export const CHECK_S = 3, TRIES = 40, IDLE_S = 1.5;
export const RULE_DEF = Object.freeze({ gentle: true, pass: true, grace: GRACE_PASS, stats: {}, reborn: 0 });
function ride(seed, night, pick, secs, abilities, rule, idle) {
  const q = { ...RULE_DEF, ...(rule ?? {}) }, s = create(seed, night, false, abilities, q.stats ?? {}, 1, q.reborn ?? 0);
  if (q.gentle) { s.gentle = true; s.hearts = Math.max(s.hearts, 2 + s.st.hearts); }
  s.pass = Boolean(q.pass); s.grace = q.grace ?? (q.pass ? GRACE_PASS : GRACE);
  const r = startRun(s, pick), mem = new Map();
  while (!s.over && s.t < secs) { stepRun(r, idle ? s.x : competent(r, mem)); if (mem.size > 400) for (const k of mem.keys()) if (k.y < s.y - 0.5) mem.delete(k); }
  return s.over && s.over !== 'dawn' ? s.t : secs;
}
// How long (seconds, at most secs) the bot lasts on one seed.
export const lasts = (seed, night, pick, secs = CHECK_S, abilities = undefined, rule = undefined) => ride(seed, night, pick, secs, abilities, rule, false);
// How long (at most secs) a boat nobody steers lasts.
export const idles = (seed, night, pick, secs = IDLE_S, abilities = undefined, rule = undefined) => ride(seed, night, pick, secs, abilities, rule, true);
// Three seeds' times for a pick: the run's own seed first.
export const times = (seed, night, pick, abilities, rule = undefined, secs = CHECK_S) => [seed, seed + 7919, seed + 15838].map((q, i) => lasts(q, night, pick, secs, i ? undefined : abilities, rule));
const fine = (ts, idle) => ts[0] >= CHECK_S && ts.filter(t => t >= CHECK_S).length >= 2 && idle >= IDLE_S;
// A roll for a night: { pick, x (its total), times, idle, tries }. stepsOf, rand and wild as rollPick takes them; abilities and rule, the
// run's own.
export function rollNight(seed, night, stepsOf, rand = Math.random, wild = 'wild', abilities = undefined, free = null, rule = undefined) {
  let best = null;
  for (let i = 1; i <= TRIES; i++) {
    const pick = rollPick(stepsOf, rand, wild), ts = times(seed, night, pick, abilities, rule), idle = idles(seed, night, pick, IDLE_S, abilities, rule);
    const worst = Math.min(ts[0], ...ts.slice(1).sort((a, b) => b - a).slice(0, 1), idle >= IDLE_S ? Infinity : idle);
    if (!best || worst > best.worst) best = { pick, times: ts, idle, worst, tries: i };
    if (fine(ts, idle)) return { pick, x: reward(pick, free, night), times: ts, idle, tries: i };
  }
  return { pick: best.pick, x: reward(best.pick, free, night), times: best.times, idle: best.idle, tries: TRIES };
}
// Round twenty-two: how long the bot keeps a pick alive on the run's seed, up to secs (the honest marks: long shot under LONG_S, sinks at
// once under SINK_S).
export const LONG_S = 8, SINK_S = 1;
export const survives = (seed, night, pick, secs = LONG_S, abilities = undefined, rule = undefined) => lasts(seed, night, pick, secs, abilities, rule);
