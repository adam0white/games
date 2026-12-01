// Three computer players for today's garden, for the bot rows on Sling's daily board (workers/lab-ai/src/bots.mjs).
// They play sim.js through the player's own inputs only: wait, pick a flower, pick a seed, pull. Pure: the same garden,
// route and seed give the same run on every machine.
//
// Bounded (2026-11-30). The bots run no search: all three follow the route the garden's own check found (sim.js daily
// runs solve; dailyRoute keeps its throws). Their cost is the garden's ticks, and BUDGET caps the ticks of one day's three
// runs; a run that would pass its share stops there and has no row.
//   quick    the route, thrown exactly and at once: par, and no time spent aiming.
//   careful  aims first (a pause), then throws each route throw with its pull up to 1 unit off; a throw that does not do
//            what the route's throw does is thrown again.
//   shaky    a longer pause and pulls up to 4 units off.
// Wind and the bird come back every cycle(l) ticks, so a throw made a whole number of cycles after the route's own tick
// flies as the route's did. A pause and a wait before a throw thrown again are both cut to land on that phase.
import { create, select, choose, launch, resolve, step, copy } from './sim.js';

// throws: the most throws one run makes. budget: the ticks of all three runs of a day, including each throw tried on a
// copy to see whether the thumb's throw did what the route's would. Measured in workers/lab-ai/test/sling.test.mjs.
export const THUMB = { throws: 40, budget: 30_000 };
// pause: whole cycles of at least that many ticks, and each policy's pause is at least one cycle longer than the one
// before it, so with the same seeds a later policy is slower.
export const POLICIES = { quick: { jitter: 0, pause: 0 }, careful: { jitter: 1, pause: 120 }, shaky: { jitter: 4, pause: 180 } };

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
/** The garden's clock: the ticks after which wind and every bird are where they were. 1 in a still garden. */
export function cycle(l) {
  let c = 1;
  if (l.wind) c = l.windPeriod || 240;
  for (const b of l.birds || []) c = c / gcd(c, b.period) * b.period;
  return c;
}
const rng = seed => { let r = seed >>> 0; return () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; }; };
// What a throw changed, for the comparison: the status, and the patch each flower stands on, in order (a route's throw
// names its flower by that order). Where on the patch it landed may differ.
const mark = s => `${s.status} ${s.flowers.map(f => f.platform).join(' ')} ${s.weeds.join(' ')} ${s.broken.join(' ')}`;

/** Plays garden l along route ([{ from, kind, dx, dy, wait }], the route's throws). jitter: how far off each pull may be;
 * pause: ticks before the first throw, rounded up to whole cycles. budget: the most ticks the run may use (steps and
 * tried throws). Returns { s, ticks }: the finished or stopped state, and the ticks used. */
export function thumb(l, route, { seed = 1, jitter = 0, pause = 0, budget = Infinity } = {}) {
  const r = rng(seed), s = create(l), c = cycle(l);
  let used = 0;
  const wait = n => { for (let i = 0; i < n && s.status === 'play' && used < budget; i++) { step(s); used++; } };
  // The route's tick for each throw, played once exactly on a copy: the phase each throw is thrown at.
  const plan = [], q = create(l);
  for (const shot of route) {
    for (let i = 0; i < (shot.wait || 0); i++) step(q);
    plan.push(q.tick); select(q, shot.from); choose(q, shot.kind || 'd'); launch(q, shot.dx, shot.dy); resolve(q);
  }
  used += q.tick;
  wait(Math.ceil(pause / c) * c);
  for (let k = 0, n = 0; k < route.length && s.status === 'play' && n < THUMB.throws && used < budget; n++) {
    const shot = route[k];
    wait(((plan[k] - s.tick) % c + c) % c);
    if (used >= budget || s.status !== 'play') break;
    // The route's throw from here, on a copy: what this throw should do.
    const want = copy(s), before = want.tick;
    select(want, shot.from); choose(want, shot.kind || 'd'); launch(want, shot.dx, shot.dy); resolve(want);
    used += want.tick - before;
    const at = s.tick;
    select(s, shot.from); choose(s, shot.kind || 'd');
    if (launch(s, shot.dx + (r() * 2 - 1) * jitter, shot.dy + (r() * 2 - 1) * jitter) === false) break;
    resolve(s); used += s.tick - at;
    if (mark(s) === mark(want)) k++;
    else if (s.status !== 'play' || !s.left.d) break;
  }
  return { s, ticks: used };
}

/** Every policy's run on garden l along route: { quick: { s, ticks }, ... }. seed varies the thumbs by day. The day's
 * budget is shared in order: each run may use what the runs before it left. */
export function play(l, route, seed) {
  const out = {}, c = cycle(l);
  let left = THUMB.budget, pause = 0;
  for (const [name, p] of Object.entries(POLICIES)) {
    pause = Math.max(Math.ceil(p.pause / c) * c, p.pause ? pause + c : 0);
    out[name] = thumb(l, route, { seed: seed + p.jitter, jitter: p.jitter, pause, budget: left });
    left -= out[name].ticks;
  }
  return out;
}
