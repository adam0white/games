// The proof that goes with a score on Sling's daily board (2026-11-30): the throws of the run, replayed by the Worker
// (workers/lab-ai/src/bots.mjs) with these same rules on the day's garden. The page records each throw as it leaves the
// sling; the board takes the score only if the replay wins with that score. The page and the server import this file, so
// both read a proof the same way.
//
// p = { d: 'YYYY-MM-DD', t: [[tick, from, kind, dx, dy], ...] }
//   tick  the garden's tick when the seed left (s.tick before launch): the page steps the garden only between inputs,
//         so the same ticks and the same pulls give the same garden.
//   from  the flower it left from (s.selected); kind 'd', 'a' or 'p' (s.kind); dx, dy the pull the page passed to launch.
//
// Time. The score's second term is the page's own clock (main.js frame): in steady pace it is at least ticks / 60 s; in
// quick pace a tick in flight is 1/60 s and a tick spent aiming 1/81 s (the garden runs 1.35 times as fast as the
// clock). A replay knows which ticks were flight, so the claimed seconds must be at least that bound. A score can claim
// more seconds than the bound (a person aims slower than the garden ticks), never fewer.
import { DT, KIND_IDS, create, select, choose, launch, step, resolve, busy, score } from './sim.js';

// throws: a pouch holds at most par + 2 + 2 (roomy) and par is at most 30 (sim.js solve), so 40 is more than any garden.
// ticks: the last throw's tick; 300,000 is over an hour of quick play. A replay costs one sim step per tick (see the test
// in workers/lab-ai/test/sling.test.mjs for the measured time). extra: the replay always gives the roomy pouch's two
// extra dandelions; a run in the tight pouch plays the same throws the same way, and more seeds only cost score.
// fast: the quick pace's speed (main.js frame).
// ticketMs: the run ticket must be as old as the replay's ticks at the quick pace, less this much for the ticket's trip.
export const PROOF = { throws: 40, ticks: 300_000, pull: 1000, flowers: 64, extra: 2, fast: 1.35, ticketMs: 1000 };

const num = v => typeof v === 'number' && Number.isFinite(v);
/** The proof in a clean form, or null when its shape is wrong. Checks shape and bounds only; replay() checks the play. */
export function readProof(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).length !== 2 || typeof p.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.d)) return null;
  if (!Array.isArray(p.t) || p.t.length < 1 || p.t.length > PROOF.throws) return null;
  const out = [];
  let last = -1;
  for (const x of p.t) {
    if (!Array.isArray(x) || x.length !== 5) return null;
    const [tick, from, kind, dx, dy] = x;
    if (!Number.isInteger(tick) || tick <= last || tick > PROOF.ticks || !Number.isInteger(from) || from < 0 || from >= PROOF.flowers) return null;
    if (!KIND_IDS.includes(kind) || !num(dx) || !num(dy) || Math.abs(dx) > PROOF.pull || Math.abs(dy) > PROOF.pull) return null;
    out.push([tick, from, kind, dx, dy]); last = tick;
  }
  return { d: p.d, t: out };
}

/** Plays the throws on garden l. Returns { won, seeds, ticks, seconds, best } or null when a throw could not have been made.
 * seconds is the fewest whole seconds the page's clock can show for this run; best is the highest score it allows. */
export function replay(l, throws) {
  const s = create(l, { extra: PROOF.extra });
  let flight = 0, aim = 0;
  const tick = () => { if (busy(s)) flight++; else aim++; step(s); };
  for (const [at, from, kind, dx, dy] of throws) {
    while (s.tick < at && s.status === 'play') tick();
    // The page throws only while the garden is still on and waiting for a throw, from a flower that exists.
    if (s.status !== 'play' || s.tick !== at || busy(s)) return null;
    if (from !== s.selected && !select(s, from)) return null;
    if (kind !== s.kind && !choose(s, kind)) return null;
    if (!launch(s, dx, dy)) return null;
  }
  // The last throw's flight, bursts and the thistle's answer. resolve() stops when the garden is won or waits again.
  const before = s.tick;
  resolve(s);
  flight += s.tick - before;
  const won = s.status === 'won';
  // The page carries less than one tick of its clock from frame to frame (acc), so a frame that starts a flight can hold
  // one tick that the clock counted at the aiming rate: one tick of slack per throw, and one more.
  const seconds = Math.min(999, Math.floor((flight + aim / PROOF.fast - throws.length - 1) * DT - 1e-6));
  return { won, seeds: s.seeds, ticks: s.tick, seconds: Math.max(0, seconds), best: won ? score(s.seeds, Math.max(0, seconds)) : 0 };
}

/** Whether score sc is one this replay earns: the garden won, the same number of seeds, and no fewer seconds than the
 * run's ticks allow. Returns { why, ticks }: why is '' when it is, or the reason it is not; ticks is the replay's length. */
export function judge(l, p, sc) {
  const q = readProof(p), no = why => ({ why, ticks: 0 });
  if (!q) return no('shape');
  if (q.d !== l.daily) return no('day');
  const r = replay(l, q.t);
  if (!r) return no('throw');
  if (!r.won) return no('lost');
  if (!Number.isInteger(sc) || sc > 1_000_000 || Math.floor((1_000_000 - sc) / 1000) !== r.seeds) return no('seeds');
  if (sc > r.best) return no('time');
  return { why: '', ticks: r.ticks };
}
