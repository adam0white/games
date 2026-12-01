// Three computer players for today's garden, for the bot rows on Sling's daily board (workers/lab-ai/src/bots.mjs).
// They play sim.js through the player's own inputs only: wait, pick a flower, pick a seed, pull. Pure: the same garden
// and seed give the same run on every machine.
//   quick    the greedy solver's route (sim.js solve), thrown exactly and at once: par, and no time spent aiming.
//   careful  aims for 2 s before each throw, picks the greedy guide's throw for the garden as it is then, and pulls
//            up to 3 units off on each axis (the careful thumb in NOTES.md).
//   shaky    aims for 3 s and pulls up to 7 units off (the clumsy thumb). With the same seeds it is slower than careful,
//            so the three rows keep their order whenever they finish with the same seeds.
// The aiming time is spent in the garden (the wind and the bird move on), so the thumbs plan after it, not before.
// A run is capped at THUMB.throws throws.
import { create, select, choose, launch, resolve, step, guide, solve } from './sim.js';

export const THUMB = { throws: 40, idle: 30 };
const rng = seed => { let r = seed >>> 0; return () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; }; };
const wait = (s, n) => { for (let i = 0; i < n && s.status === 'play'; i++) step(s); };

/** Plays l: before each throw waits think ticks, then throws route's next throw (when given) or the guide's, with every
 * pull off by up to jitter units. Returns the finished state (won, lost or stopped at the cap). */
export function thumb(l, { seed = 1, jitter = 0, think = 0, route = null } = {}) {
  const r = rng(seed), s = create(l);
  for (let k = 0; s.status === 'play' && k < THUMB.throws; k++) {
    wait(s, think);
    const shot = route ? route[k] : guide(s, { robustOnly: true }) || guide(s);
    if (!shot) { wait(s, THUMB.idle); continue; }
    wait(s, shot.wait || 0);
    select(s, shot.from); choose(s, shot.kind || 'd');
    launch(s, shot.dx + (r() * 2 - 1) * jitter, shot.dy + (r() * 2 - 1) * jitter); resolve(s);
    if (route && s.status === 'play' && !route[k + 1]) break;
  }
  return s;
}

export const POLICIES = { quick: { jitter: 0, think: 0 }, careful: { jitter: 3, think: 120 }, shaky: { jitter: 7, think: 180 } };

/** Every policy's finished run on garden l: { quick: state, careful: state, shaky: state }. seed varies the thumbs by day. */
export function play(l, seed) {
  const route = solve(l)?.shots || [], out = {};
  for (const [name, p] of Object.entries(POLICIES)) out[name] = thumb(l, { seed: seed + p.jitter, jitter: p.jitter, think: p.think, route: name === 'quick' ? route : null });
  return out;
}
