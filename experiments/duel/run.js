// Thumb Duel: the endless run (2026-12-22). Pure: the page and bots.mjs read the same rules.
//
// One duel after another against the ladder's bot, which climbs a little with every win. A lost duel costs a heart, a
// draw costs nothing, and the run ends when the hearts are gone. The score is the duels won. The bot is always the
// Fair one and the duels are every duel the player has opened: the Bot and Duels options do not ease a run, so every
// best is earned on the same terms. The rules of each duel are sim.js's, untouched.
import { rand, KINDS } from './sim.js';
import { ROTATION, unlockedAt } from './ladder.js';

export const RUN = { hearts: 3, step: 1 / 3, top: 20, medals: [4, 8, 12] }; // step: ladder ranks the bot climbs per win (measured: NOTES.md)
export const runRank = wins => Math.min(RUN.top, wins * RUN.step);
export const runKinds = top => ROTATION.mixed.filter(k => unlockedAt(top).includes(k));
// The bot's name for the strip: the ladder rank it plays at or just past.
export const runRankName = wins => Math.floor(runRank(wins));

export function newRun(seed, kinds) {
  const deck = KINDS.filter(k => kinds.includes(k));
  return { seed: (seed >>> 0) || 1, box: { r: (seed >>> 0) || 1 }, kinds: deck.length ? deck : ['tug'], pool: [], last: null, wins: 0, lost: 0, duels: 0, hearts: RUN.hearts, over: false };
}
// The next duel: every open kind once in a shuffled order, then a fresh shuffle that never opens with the kind just played.
export function nextDuel(run) {
  if (!run.pool.length) {
    const p = run.kinds.slice();
    for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(rand(run.box) * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    if (p.length > 1 && p[0] === run.last) p.push(p.shift());
    run.pool = p;
  }
  const kind = run.pool.shift(); run.last = kind;
  return { kind, rank: runRank(run.wins), seed: (Math.floor(rand(run.box) * 4294967296) >>> 0) || 1 };
}
// winner: 0 the player, 1 the bot, -1 a draw.
export function scoreDuel(run, winner) {
  run.duels++;
  if (winner === 0) run.wins++;
  else if (winner === 1) { run.lost++; run.hearts--; }
  if (run.hearts <= 0) run.over = true;
  return run.over;
}
export const medalFor = wins => RUN.medals.filter(m => wins >= m).length; // 0 none, 1 bronze, 2 silver, 3 gold

// The record a finished run leaves (its own storage key, duel-run). day: the shared UTC day the run ended on.
// A day streak counts days in a row with at least one finished run.
export const blankRecord = () => ({ v: 1, best: 0, runs: 0, day: '', dayBest: 0, streak: 0, bestStreak: 0 });
const dayBefore = day => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
export function recordRun(old, wins, day) {
  const r = { ...blankRecord(), ...old }, news = { best: wins > r.best && wins > 0, medal: medalFor(wins) > medalFor(r.best) ? medalFor(wins) : 0, streak: false };
  if (r.day !== day) { r.streak = r.day === dayBefore(day) ? r.streak + 1 : 1; r.dayBest = 0; r.day = day; news.streak = r.streak >= 2; }
  r.runs++; r.best = Math.max(r.best, wins); r.dayBest = Math.max(r.dayBest, wins); r.bestStreak = Math.max(r.bestStreak, r.streak);
  return { record: r, news };
}
// What the card shows today: yesterday's streak is still alive until today ends; older than that it has lapsed.
export function recordToday(old, day) {
  const r = { ...blankRecord(), ...old };
  if (r.day === day) return { ...r, played: true };
  return { ...r, dayBest: 0, streak: r.day === dayBefore(day) ? r.streak : 0, played: false };
}
