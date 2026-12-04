// The bot rows on Lantern's daily board (2026-11-30). Each new UTC day the Board object runs Lantern's own sim on that day's
// river with the three measured policies from experiments/lantern/policies.mjs, and the scores they reach become rows
// labelled as bots. The river and the run are made exactly as the page makes a daily endless run (experiments/lantern/
// index.html: daySeed, then dailyRiver(seed, abilities, {}), which has the calm opening), with no abilities: a player who has bought nothing.
// From DAILY_SET.from (sim.js, round fifteen) every player and these bots ride today's river with one loadout (dailyLoadout); days before
// it keep no abilities and no stats, so their rows do not change.
// The sim is bundled into this Worker at deploy time, so a change to sim.js reaches the bots only with a lab-ai deploy.
import { dailyRiver, dailyLoadout, step, score } from '../../../experiments/lantern/sim.js?v=25';
import { policies } from '../../../experiments/lantern/policies.mjs?v=5';
import { daily as slingDaily, dailyRoute as slingRoute, solve as slingSolve, keepDaily, score as slingScore } from '../../../experiments/sling/sim.js';
import { play as slingPlay } from '../../../experiments/sling/policies.mjs';
import { judge as slingJudge, readProof as slingRead, PROOF as SLING_PROOF } from '../../../experiments/sling/proof.mjs';
import { BOT_NAMES } from './board.mjs';

// The same as the page's daySeed (index.html): FNV-1a of "lantern <day>", folded into a positive 31-bit seed.
export const daySeed = d => { let h = 2166136261; for (const c of `lantern ${d}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) % 2147483647 || 1; };
// Over 730 days from 2026-01-01 the longest run took 7,593 steps (about two minutes of river; 8,041 with the calm opening of 2026-11-30) and the three runs of a day
// took at most 48 ms in Node. The cap is four times the longest; a run that reaches it is left out, so every bot row is a
// finished run and the CPU spent once a day stays bounded.
export const BOT_RUN = { steps: 30_000 };

/** The bot rows for a day: [{ id: 'bot:<policy>', n, s }]. Pure: the same day gives the same rows everywhere. */
export function lanternBots(day) {
  const seed = daySeed(day), rows = [], set = dailyLoadout(day);
  for (const [policy, steer] of Object.entries(policies)) {
    const s = dailyRiver(seed, set ? set.powers : [], set ? set.stats : {});
    let i = 0;
    while (!s.over && i < BOT_RUN.steps) { step(s, steer(s)); i++; }
    if (s.over && score(s) >= 1) rows.push({ id: `bot:${policy}`, n: BOT_NAMES[policy], s: score(s) });
  }
  return rows;
}

// ---- Sling (2026-11-30). Today's garden is built from the UTC date by Sling's own sim.js (daily), the same function the
// page runs. A build runs the greedy solver on each candidate garden: 3 to 973 ms in Node over 150 days. The object keeps
// the day's garden in its meta table, with the route the build's solver found (the bots follow it), so it is built once a
// day per board, not once per request or per cold start.
// Who builds it: the first proof that needs it (a post pays for its own check), or the board's alarm, which a request
// sets when the bots are due and the garden is not kept yet. A request never builds the garden for the bots.
const keptGarden = (day, sql) => {
  const kept = sql?.exec("SELECT v FROM meta WHERE k = 'garden'").toArray()[0]?.v;
  if (!kept) return null;
  try { const g = JSON.parse(kept); return g && g.l?.daily === day && Array.isArray(g.route) ? g : null; } catch { return null; }
};
/** Today's garden and its route: { l, route }. sql: the board's storage, or nothing (then the build is not kept). */
export function slingBuild(day, sql = null) {
  const kept = keptGarden(day, sql);
  if (kept) { keepDaily(kept.l); return { l: slingDaily(day), route: kept.route }; }
  // daily() gives the route of a garden it built. One handed back to it (keepDaily, as another board in this isolate
  // does from its own storage) has none, and the solver runs once more for it.
  const l = slingDaily(day), route = slingRoute(day) || slingSolve(l)?.shots || [];
  sql?.exec("INSERT INTO meta (k, v) VALUES ('garden', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", JSON.stringify({ l, route }));
  return { l, route };
}
/** Today's garden for day (slingBuild without the route). */
export const slingGarden = (day, sql = null) => slingBuild(day, sql).l;
// The thumbs' random pulls are seeded from the date, so every object computes the same rows for a day.
export const slingSeed = d => { let h = 2166136261; for (const c of `sling ${d}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** The bot rows for today's garden: Quick, Careful and Shaky bot (experiments/sling/policies.mjs), or null while the
 * garden is not built yet: then later() is called (the object sets its alarm) and the bots are written when it has been.
 * Without later (a test, or a caller with no alarm) the garden is built here. A bot that does not finish has no row.
 * The three runs follow the build's route and run no search; they share THUMB.budget ticks (policies.mjs). Over the 150 days from
 * 2026-12-01, in Node: Quick finished all 150 at par, Careful all 150, Shaky 112; on 4 days a lower bot scored above a
 * higher one. The three runs took 0.5 ms on average and at most 8 ms (workers/lab-ai/test/sling.test.mjs). */
// Aiming (2026-12-03). A bot's run spends no ticks aiming, so its clock was the flights alone: par in 3 to 6 seconds
// (995,997), a time no person can reach, since a person's clock runs while they aim. Each bot now pays aim seconds for
// every seed it throws, on top of the run's own seconds. A person who finishes at par and aims faster than Quick bot
// beats all three; the order Quick, Careful, Shaky holds whenever they use the same seeds.
export const SLING_AIM = { quick: 5, careful: 8, shaky: 12 };
export const slingBotScore = (policy, s) => slingScore(s.seeds, s.tick / 60 + s.seeds * (SLING_AIM[policy] ?? SLING_AIM.shaky));
export function slingBots(day, sql = null, later = null) {
  if (later && !keptGarden(day, sql)) { later(); return null; }
  const { l, route } = slingBuild(day, sql), rows = [];
  for (const [policy, { s }] of Object.entries(slingPlay(l, route, slingSeed(day)))) {
    if (s.status === 'won') rows.push({ id: `bot:${policy}`, n: BOT_NAMES[policy], s: slingBotScore(policy, s) });
  }
  return rows;
}
/** A score's proof on a Sling board: true when the run's throws, replayed on day's garden, win it with score s. The
 * proof's day must be the board's day (a daily board) or the run ticket's day. Cheap checks run before the garden is
 * built: the shape, the day, and the ticket's age against the last throw's tick (the replay runs at least that long).
 * ageMs, the age of the run's ticket, must cover the replay's ticks at the quick pace, less one second for the ticket's trip. */
const oldEnough = (ageMs, ticks) => ageMs >= ticks * 1000 / 60 / SLING_PROOF.fast - SLING_PROOF.ticketMs;
export function slingProof(sql, day, p, s, ageMs) {
  const q = slingRead(p);
  if (!q || q.d !== day || !oldEnough(ageMs, q.t.at(-1)[0])) return false;
  const out = slingJudge(slingGarden(day, sql), q, s);
  return !out.why && oldEnough(ageMs, out.ticks);
}

// Which boards get bots, and how. A board not listed here has none. A seeder is called as bots(day, sql, later) and returns
// the rows, or null when they are not ready (later() was called to finish them outside the request).
export const SEEDERS = { 'lantern-daily': lanternBots, 'sling-daily': slingBots };
export const seederFor = game => (Object.hasOwn(SEEDERS, game) ? SEEDERS[game] : null);
// Which boards take a score only with a proof, and how it is checked. 'sling' is the board Sling posted to before
// 2026-11-30; it is closed since 2026-12-01 (board.mjs CLOSED), so its posts get 410 before any proof is read.
export const PROVERS = { sling: slingProof, 'sling-daily': slingProof };
export const proverFor = game => (Object.hasOwn(PROVERS, game) ? PROVERS[game] : null);
