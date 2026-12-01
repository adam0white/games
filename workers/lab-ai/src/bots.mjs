// The bot rows on Lantern's daily board (2026-11-30). Each new UTC day the Board object runs Lantern's own sim on that day's
// river with the three measured policies from experiments/lantern/policies.mjs, and the scores they reach become rows
// labelled as bots. The river and the run are made exactly as the page makes a daily endless run (experiments/lantern/
// index.html: daySeed, then create(seed, 1, true, abilities, {})), with no abilities: a player who has bought nothing.
// The sim is bundled into this Worker at deploy time, so a change to sim.js reaches the bots only with a lab-ai deploy.
import { create, step, score } from '../../../experiments/lantern/sim.js?v=19';
import { policies } from '../../../experiments/lantern/policies.mjs?v=1';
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
// Which boards get bots, and how. A board not listed here has none.
export const SEEDERS = { 'lantern-daily': lanternBots };
export const seederFor = game => (Object.hasOwn(SEEDERS, game) ? SEEDERS[game] : null);
