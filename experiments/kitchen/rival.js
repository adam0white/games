// The restaurant across the street (rival days). Pure rules; main.js draws them. Notes: NOTES.md, "rival days".
// On a rival day three guests arrive "torn": a flag over their head runs down from the moment they join the line.
// Plate their dish before the flag drops and they are yours (a point and a bonus). Later than that they still eat and
// pay, but the point goes across the street. Two of three wins the day. A Story day still cannot be lost: the stake is
// the bonus, the prize and the streak. Its randomness is its own stream, so it never moves another seeded draw.
import { rng } from './sim.js';

export const RIVAL_FROM = 2;                      // from the Bistro, where the line has three seats
export const TORN = 3;                            // an odd number: no ties
export const RIVAL_EVERY = 3;                     // every third day
export const isRivalDay = save => !!save.tutorial && save.tier >= RIVAL_FROM && save.day % RIVAL_EVERY === 0;
// Seconds from joining the line to the plate. One steady figure at every rank (measured: a new hand who calls flagged
// guests first wins about half of rival days from the Bistro to the top; one who never chooses wins almost none).
export const tornTime = tier => (tier < 4 ? 59 : 67);   // the small early line (four or five guests, most of them flagged) needs the shorter flag
export const tornBonus = price => Math.max(2, Math.round(price * 0.5));
export const winPrize = tier => 20 + 10 * tier;
// Which guests are torn: never the first (the day needs a breath), never a famous chef or a robber, spread out.
export function markTorn(plan, seed) {
  const r = rng((seed ^ 0x51ca1) >>> 0), ok = plan.map((p, i) => i).filter(i => i > 0 && !plan[i].critic && !plan[i].robber);
  if (ok.length < TORN) return [];   // too few guests to flag: main.js holds no race that day
  const pick = []; while (pick.length < TORN) pick.push(ok.splice(Math.floor(r() * ok.length), 1)[0]);
  for (const i of pick) plan[i].torn = true;
  return pick.sort((a, b) => a - b);
}
export const result = (mine, theirs) => (mine > theirs ? 'won' : 'lost');
// Who to call. 'flag': the torn guest whose flag is lowest, else whoever is closest to walking out. 'auto': the game's own
// default (closest to walking out), which is what a player who never chooses gets.
export function choose(line, policy) {
  const torn = line.filter(e => e.flag != null);
  if (policy === 'flag' && torn.length) return torn.reduce((a, e) => (e.flag < a.flag ? e : a));
  return line.reduce((a, e) => (!a || e.left < a.left ? e : a), null);
}
// A whole rival day with a service time per guest (seconds; a function of the guest index). For rival-measure.mjs and bots.
// It follows the page: a flag that runs out in the line is the rival's at once and is gone; the flag of the guest being
// cooked for stops at the plate, `tail` seconds before the cook is free again (serving, the register, the walk back);
// nobody is called until `call` seconds after the cook is free (sim.AUTO_CALL).
export function simulateRivalDay({ tier, seats, n, service, torn, policy, patience, arriveEvery, time = tornTime(tier), open = 2, call = 2.5, tail = 5 }) {
  const line = []; let next = 0, t = 0, arrive = 0, busy = 0, picking = 0, walkouts = 0, served = 0, mine = 0, theirs = 0, cur = null;
  const dt = 0.25, isTorn = new Set(torn), pat = typeof patience === 'function' ? patience : () => patience;
  while ((next < n || line.length || busy > 0) && t < 3600) {
    t += dt;
    if (next < n && line.length < seats && (arrive -= dt) <= 0) { line.push({ i: next, left: pat(next), flag: isTorn.has(next) ? time : null }); next++; arrive = next < open ? 1.2 : arriveEvery; }
    for (const e of line) { e.left -= dt; if (e.flag != null && (e.flag -= dt) <= 0) { e.flag = null; theirs++; } }
    for (const e of line.filter(e => e.left <= 0)) { line.splice(line.indexOf(e), 1); walkouts++; if (e.flag != null) theirs++; }
    if (busy > 0) {
      busy -= dt;
      if (cur.flag != null) { if (busy <= tail) { mine++; cur.flag = null; } else if ((cur.flag -= dt) <= 0) { theirs++; cur.flag = null; } }
      if (busy <= 0) { served++; cur = null; }
      continue;
    }
    if (!line.length) continue;
    if ((picking += dt) < call) continue;
    picking = 0; cur = choose(line, policy); line.splice(line.indexOf(cur), 1); busy = service(cur.i);
  }
  return { walkouts, served, mine, theirs, won: mine > theirs };
}
