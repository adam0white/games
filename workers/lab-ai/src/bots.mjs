// The bot rows on Lantern's daily board (2026-11-30). Each new UTC day the Board object runs Lantern's own sim on that day's
// river with the three measured policies from experiments/lantern/policies.mjs, and the scores they reach become rows
// labelled as bots. The river and the run are made exactly as the page makes a daily endless run (experiments/lantern/
// index.html: daySeed, then create(seed, 1, true, abilities, {})), with no abilities: a player who has bought nothing.
// The sim is bundled into this Worker at deploy time, so a change to sim.js reaches the bots only with a lab-ai deploy.
import { create, step, score } from '../../../experiments/lantern/sim.js?v=19';
import { policies } from '../../../experiments/lantern/policies.mjs?v=1';
import { daily as slingDaily, keepDaily, score as slingScore } from '../../../experiments/sling/sim.js';
import { play as slingPlay } from '../../../experiments/sling/policies.mjs';
import { judge as slingJudge, readProof as slingRead, PROOF as SLING_PROOF } from '../../../experiments/sling/proof.mjs';
import { BOT_NAMES } from './board.mjs';

// The same as the page's daySeed (index.html): FNV-1a of "lantern <day>", folded into a positive 31-bit seed.
export const daySeed = d => { let h = 2166136261; for (const c of `lantern ${d}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) % 2147483647 || 1; };
// Over 730 days from 2026-01-01 the longest run took 7,593 steps (about two minutes of river) and the three runs of a day
// took at most 48 ms in Node. The cap is four times the longest; a run that reaches it is left out, so every bot row is a
// finished run and the CPU spent once a day stays bounded.
export const BOT_RUN = { steps: 30_000 };

/** The bot rows for a day: [{ id: 'bot:<policy>', n, s }]. Pure: the same day gives the same rows everywhere. */
export function lanternBots(day) {
  const seed = daySeed(day), rows = [];
  for (const [policy, steer] of Object.entries(policies)) {
    const s = create(seed, 1, true, [], {});
    let i = 0;
    while (!s.over && i < BOT_RUN.steps) { step(s, steer(s)); i++; }
    if (s.over && score(s) >= 1) rows.push({ id: `bot:${policy}`, n: BOT_NAMES[policy], s: score(s) });
  }
  return rows;
}

// ---- Sling (2026-11-30). Today's garden is built from the UTC date by Sling's own sim.js (daily), the same function the
// page runs. A build runs the greedy solver on each candidate garden: 3 to 973 ms in Node over 150 days. The object keeps
// the day's garden in its meta table, so it is built once a day per board, not once per request or per cold start.
/** Today's garden for day. sql: the board's storage, or nothing (then the build is not kept). */
export function slingGarden(day, sql = null) {
  const kept = sql?.exec("SELECT v FROM meta WHERE k = 'garden'").toArray()[0]?.v;
  if (kept) { try { const l = JSON.parse(kept); if (l.daily === day) { keepDaily(l); return slingDaily(day); } } catch {} }
  const l = slingDaily(day);
  sql?.exec("INSERT INTO meta (k, v) VALUES ('garden', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", JSON.stringify(l));
  return l;
}
// The thumbs' random pulls are seeded from the date, so every object computes the same rows for a day.
export const slingSeed = d => { let h = 2166136261; for (const c of `sling ${d}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** The bot rows for today's garden: Quick, Careful and Shaky bot (experiments/sling/policies.mjs). A bot that does not
 * finish the garden has no row. Over the 150 days from 2026-12-01, in Node: Quick finished all 150 at par, Careful all 150
 * (0.01 seeds over par on average, slower), Shaky 124 (0.84 over); on one day of the 150 a lower bot scored above a
 * higher one. The garden and the three runs took 246 ms of CPU on average and 3.96 s on the worst day (2026-12-04). */
export function slingBots(day, sql = null) {
  const l = slingGarden(day, sql), rows = [];
  for (const [policy, s] of Object.entries(slingPlay(l, slingSeed(day)))) {
    if (s.status === 'won') rows.push({ id: `bot:${policy}`, n: BOT_NAMES[policy], s: slingScore(s) });
  }
  return rows;
}
/** A score's proof on a Sling board: true when the run's throws, replayed on day's garden, win it with score s. The
 * proof's day must be the board's day (a daily board) or the run ticket's day. Cheap checks run before the garden is
 * built: the shape, the day. ageMs, the age of the run's ticket, must cover the replay's ticks at the quick pace, less
 * one second for the ticket's trip. */
export function slingProof(sql, day, p, s, ageMs) {
  const q = slingRead(p);
  if (!q || q.d !== day) return false;
  const out = slingJudge(slingGarden(day, sql), q, s);
  return !out.why && ageMs >= out.ticks * 1000 / 60 / SLING_PROOF.fast - SLING_PROOF.ticketMs;
}

// Which boards get bots, and how. A board not listed here has none. A seeder is called as bots(day, sql).
export const SEEDERS = { 'lantern-daily': lanternBots, 'sling-daily': slingBots };
export const seederFor = game => (Object.hasOwn(SEEDERS, game) ? SEEDERS[game] : null);
// Which boards take a score only with a proof, and how it is checked. 'sling' is the board Sling posted to before
// 2026-11-30; a page from before then sends no proof, so its scores are refused (422).
export const PROVERS = { sling: slingProof, 'sling-daily': slingProof };
export const proverFor = game => (Object.hasOwn(PROVERS, game) ? PROVERS[game] : null);
