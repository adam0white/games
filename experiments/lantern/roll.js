// Round twenty-one (owner: "especially love the random mode where it breaks all at once"; his rolls: 14 of 29 ended in under 3 s): a roll
// of Random every night is checked before its river starts. The light-limited bot of mods-fit.mjs (mods/bot.js) rides the roll for
// CHECK_S seconds on the run's own seed and on two more; a roll it cannot keep alive that long on the run's seed, or on two of the three,
// is rolled again, up to TRIES times, and then the roll that lasted longest is kept. A roll still breaks the night: it only has to give
// the player a few seconds. Pure: no page, no Math.random but the roll's own rand.
import { create, GRACE_PASS } from './sim.js?v=27';
import { startRun, stepRun, rollPick, reward } from './mods/index.js?v=7';
import { competent } from './mods/bot.js?v=1';

export const CHECK_S = 3, TRIES = 40;
// How long (seconds, at most secs) the bot lasts on one seed.
export function lasts(seed, night, pick, secs = CHECK_S, abilities = undefined) {
  const s = create(seed, night, false, abilities, {});
  s.gentle = true; s.grace = GRACE_PASS; s.pass = true;
  const r = startRun(s, pick), mem = new Map();
  while (!s.over && s.t < secs) { stepRun(r, competent(r, mem)); if (mem.size > 400) for (const k of mem.keys()) if (k.y < s.y - 0.5) mem.delete(k); }
  return s.over && s.over !== 'dawn' ? s.t : secs;
}
// Three seeds' times for a pick: the run's own seed first.
export const times = (seed, night, pick, abilities) => [seed, seed + 7919, seed + 15838].map((q, i) => lasts(q, night, pick, CHECK_S, i ? undefined : abilities));
const fine = ts => ts[0] >= CHECK_S && ts.filter(t => t >= CHECK_S).length >= 2;
// A roll for a night: { pick, x (its total), times, tries }. stepsOf, rand and wild as rollPick takes them; abilities, the run's own.
export function rollNight(seed, night, stepsOf, rand = Math.random, wild = 'wild', abilities = undefined, free = null) {
  let best = null;
  for (let i = 1; i <= TRIES; i++) {
    const pick = rollPick(stepsOf, rand, wild), ts = times(seed, night, pick, abilities), worst = Math.min(ts[0], ...ts.slice(1).sort((a, b) => b - a).slice(0, 1));
    if (!best || worst > best.worst) best = { pick, times: ts, worst, tries: i };
    if (fine(ts)) return { pick, x: reward(pick, free, night), times: ts, tries: i };
  }
  return { pick: best.pick, x: reward(best.pick, free, night), times: best.times, tries: TRIES };
}
