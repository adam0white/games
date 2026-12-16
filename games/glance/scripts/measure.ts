/**
 * Plays whole weeks with four kinds of player who know only what the desk knows, and prints how each week went.
 * A fifth, the oracle, knows the true level: when it cannot keep the town dry, the weather is at fault.
 *
 *   node scripts/measure.ts [--seeds 20] [--from 1] [--player careful] [--upto 5] [--nights]
 *
 * Twenty weeks take minutes, so hold the suite lock (docs/playtest.md).
 */
import {
  type Dawn,
  type GameState,
  type Job,
  keeperAsleep,
  keeperOf,
  NIGHTS,
  newGame,
  planOf,
  queueInput,
  step,
  watchFrom,
} from '../src/sim/dam.ts';
import type { KeeperId } from '../src/sim/keepers.ts';

export const PLAYERS = ['careful', 'trusting', 'frightened', 'hands off', 'oracle'] as const;
export type Player = (typeof PLAYERS)[number];

/** What a player learns from a few nights: what each turn lets out, and how high that puts the river. */
const riverAfter = (level: number, turns: number) =>
  1 +
  0.17 *
    (0.4 +
      2.3 * turns * Math.sqrt(Math.max(0, level - 2)) +
      (level > 5 ? 12 * (level - 5) * Math.sqrt(level - 5) : 0));

const reports = (s: GameState, gauge: string) =>
  s.reports.filter((r) => r.gauge === gauge && !s.held.includes(r));

function free(s: GameState): KeeperId | undefined {
  const on = planOf(s).keepers.filter((id) => id === 'dai' || id === 'callum');
  const idle = (id: KeeperId) => {
    const k = keeperOf(s, id);
    return !keeperAsleep(s, id) && (!k.job || k.job.job === 'stove') && !k.pending;
  };
  const awake =
    on.find(idle) ?? on.find((id) => !keeperAsleep(s, id) && keeperOf(s, id).job?.job === 'level');
  // Nobody has reported for a while, so the desk calls the one who is asleep.
  const last = Math.max(watchFrom(s.night), ...s.reports.filter((r) => r.who !== 'nerys').map((r) => r.at));
  return (
    awake ??
    (s.minute - last > 45 ? on.find((id) => !keeperOf(s, id).pending && !keeperOf(s, id).job) : undefined)
  );
}

/** What this player believes the level is, from what has reached the desk and from nothing else. */
function believed(s: GameState, player: Player): number | null {
  if (player === 'oracle') return s.water.level;
  const heard = reports(s, 'level');
  if (player !== 'careful') return heard.at(-1)?.value ?? null;
  const late = s.minute - watchFrom(s.night) > 270;
  const flash = s.flashes.at(-1);
  // A flash shows the wall. It outweighs any man for three quarters of an hour.
  if (flash && s.minute - flash.at <= 45) return flash.level;
  // A figure written at an earlier time was copied from the book.
  const honest = heard.filter((r) => r.wrote === r.at);
  const recent = honest.filter((r) => s.minute - r.at <= 75);
  const use = recent.length ? recent : honest.slice(-1);
  if (!use.length) return flash?.level ?? null;
  const fair = use.map((r) => r.value + (r.who === 'callum' ? -0.3 : late ? 0.25 : 0.05));
  const mean = fair.reduce((a, b) => a + b, 0) / fair.length;
  return flash && s.minute - flash.at <= 100 ? (mean + flash.level) / 2 : mean;
}

interface Memo {
  asked: number;
  order: { job: Job; who: KeeperId; at: number } | null;
}
interface Tally {
  orders: number;
  done: number;
  refused: number;
  lost: number;
  unavailable: number;
  disorder: number;
}
const noTally = (): Tally => ({ orders: 0, done: 0, refused: 0, lost: 0, unavailable: 0, disorder: 0 });

/** Whether the last order was begun, refused in words, or dropped without a word. */
function follow(s: GameState, memo: Memo, tally: Tally) {
  const o = memo.order;
  if (!o) return;
  const k = keeperOf(s, o.who);
  const spoken = s.said.filter((x) => x.who === o.who && x.kind === 'answer' && x.at >= o.at);
  if (
    (k.job?.job === o.job && k.job.startedAt >= o.at) ||
    spoken.some((x) => x.text.includes('doing it now')) ||
    // He had said yes and gone, and the dam was lost in the same minute.
    (s.phase === 'end' && spoken.some((x) => x.text.includes('I’m going')))
  )
    tally.done++;
  else if (spoken.some((x) => /\b(no|not|won’t|can’t|cannot|first|instead|later)\b/i.test(x.text)))
    tally.refused++;
  else if (s.minute - o.at >= 40 || s.phase !== 'watch') tally.lost++;
  else return;
  memo.order = null;
}

function minute(s: GameState, player: Player, memo: Memo, tally: Tally) {
  if (player === 'hands off') return;
  const ask = (who: KeeperId, job: Job, target?: number) => {
    memo.asked = s.minute;
    memo.order = { job, who, at: s.minute };
    tally.orders++;
    queueInput(
      s,
      target === undefined ? { kind: 'ask', keeper: who, job } : { kind: 'ask', keeper: who, job, target },
    );
  };
  const m = s.minute - watchFrom(s.night);
  const plan = planOf(s);
  const who = s.radioOut || memo.order ? undefined : free(s);
  const heard = reports(s, 'bridge').at(-1);
  const river = heard && s.minute - heard.at < 70 ? heard.value : null;
  const careful = player === 'careful' || player === 'oracle';
  if (plan.inn && m % (careful ? 75 : 150) === 25) queueInput(s, { kind: 'ring' });
  const level = believed(s, player);
  const gate = s.board.gate?.value ?? (s.night === 1 ? 0 : 1);

  // A warning needs no keeper.
  if (plan.inn && s.warnedAt === null && level !== null) {
    if (careful && ((river ?? 0) >= 4.5 || riverAfter(level, gate) >= 4.75 || level >= 5.45))
      queueInput(s, { kind: 'warn' });
    if (player === 'trusting' && ((river ?? 0) >= 5 || level >= 5.6)) queueInput(s, { kind: 'warn' });
    if (player === 'frightened' && m >= 60) queueInput(s, { kind: 'warn' });
  }
  if (!who) return;
  if (careful && s.treeKnown && s.water.blocked) return ask(who, 'clear');
  const last = reports(s, 'level').at(-1);
  const stale = s.minute - Math.max(last?.at ?? -999, memo.asked);
  if (stale >= (level === null ? 15 : careful ? 35 : 45)) return ask(who, 'level');
  if (level === null || m % 5) return;

  let want: number;
  if (careful) {
    want = level > 4.9 ? 6 : level > 4.2 ? 5 : level > 3.6 ? 4 : level > 3 ? 3 : 2;
    // The lane comes first until the water is near the top: never let out more than the river can carry.
    if (level < 5.65)
      while (want > 2 && riverAfter(level, want) > (river !== null && river >= 4 ? 3.9 : 4.4)) want--;
    else want = 6;
  } else if (player === 'trusting')
    want = level >= 5.4 ? 6 : level >= 5 ? 5 : level >= 4.6 ? 4 : level >= 4.2 ? 3 : level >= 3.6 ? 2 : 1;
  else want = level >= 3.2 ? 6 : 4;
  if (want !== gate && s.minute - memo.asked >= 20) return ask(who, 'gate', want);
  if (careful && plan.keepers.length > 1 && m === 120) ask('dai', 'nap');
}

export function playWeek(seed: number, player: Player, nights = Number.POSITIVE_INFINITY) {
  const s = newGame(seed);
  const tally = noTally();
  let memo: Memo = { asked: -99, order: null };
  const count = () => {
    const lines = s.said.filter((x) => x.at >= watchFrom(s.night) - 1);
    const first = s.said.findIndex((x) => x.at >= watchFrom(s.night));
    const tonight = first < 0 ? [] : s.said.slice(first);
    tally.unavailable += lines.filter((x) => x.text.includes('not available')).length;
    tally.disorder += tonight.filter((x, i) => i > 0 && x.at < (tonight[i - 1]?.at ?? 0)).length;
  };
  while (s.phase !== 'end') {
    if (s.phase === 'dawn') {
      count();
      if (s.night >= nights) return { s, tally };
      queueInput(s, { kind: 'next' });
      memo = { asked: -99, order: null };
      continue;
    }
    minute(s, player, memo, tally);
    step(s);
    follow(s, memo, tally);
  }
  count();
  return { s, tally };
}

type Week = ReturnType<typeof playWeek>;
const lost = (d: Dawn) => d.overtopped || !!d.daytimeLoss;
const dry = (d: Dawn) => d.mill === 'dry' && d.square === 'dry' && !lost(d);

/** One line for the whole week, then one for each night. `upTo` cuts a longer game to its first nights. */
function print(player: Player, weeks: Week[], upTo: number, everyNight: boolean) {
  const runs = weeks.map(({ s }) => s.dawns.filter((d) => d.night <= upTo));
  const of = (f: (ds: Dawn[]) => boolean) => `${runs.filter(f).length}/${runs.length}`;
  const sum = (f: (d: Dawn) => boolean) => runs.reduce((a, ds) => a + ds.filter(f).length, 0);
  const first = (f: (d: Dawn) => boolean) => runs.map((ds) => ds.find(f)?.night ?? '-').join(' ');
  console.log(
    `${player}, first ${upTo} nights: town dry all week ${of((ds) => ds.every(dry))} | no unwarned flood ${of((ds) => ds.every((d) => !lost(d) && d.mill !== 'flooded'))} | dam lost ${of((ds) => ds.some(lost))} | nights the lane flooded without help ${sum((d) => d.mill === 'flooded')}, after a warning ${sum((d) => d.mill === 'saved')} | false alarms ${sum((d) => d.falseAlarm)}`,
  );
  console.log(`  first wet night: ${first((d) => !dry(d))}`);
  console.log(`  first false alarm: ${first((d) => d.falseAlarm)}`);
  if (!everyNight) return;
  for (let n = 1; n <= upTo; n++) {
    const ds = runs.flatMap((r) => r.filter((d) => d.night === n));
    if (!ds.length) continue;
    const avg = (f: (d: Dawn) => number) => (ds.reduce((a, d) => a + f(d), 0) / ds.length).toFixed(2);
    console.log(
      `  night ${n}, ${ds.length} weeks: level ${avg((d) => d.series[0]?.level ?? 0)} at 22:00, highest ${avg((d) => d.maxLevel)} (${Math.max(...ds.map((d) => d.maxLevel)).toFixed(2)} at most), ${avg((d) => d.series.at(-1)?.level ?? 0)} at dawn | river ${avg((d) => d.maxBridge)} | lane flooded ${ds.filter((d) => d.mill === 'flooded').length}, after a warning ${ds.filter((d) => d.mill === 'saved').length} | dam lost ${ds.filter(lost).length} | wrong ${avg((d) => d.misses.length)}, asleep ${avg((d) => d.dozes.length)}`,
    );
  }
}

if (process.argv[1]?.endsWith('measure.ts')) {
  const arg = (name: string, or: string) => {
    const at = process.argv.indexOf(`--${name}`);
    return at < 0 ? or : (process.argv[at + 1] ?? or);
  };
  const from = Number(arg('from', '1'));
  const seeds = Array.from({ length: Number(arg('seeds', '20')) }, (_, i) => from + i);
  const only = arg('player', '');
  const nights = Number(arg('upto', String(NIGHTS)));
  const every = process.argv.includes('--nights');
  for (const player of PLAYERS.filter((p) => !only || p === only)) {
    const weeks = seeds.map((seed) => playWeek(seed, player, nights));
    print(player, weeks, Math.min(5, nights), every);
    if (nights > 5) print(player, weeks, nights, every);
    const t = weeks.reduce((a, { tally }) => {
      for (const key of Object.keys(a) as (keyof Tally)[]) a[key] += tally[key];
      return a;
    }, noTally());
    console.log(
      `  orders ${t.orders}: begun ${t.done}, refused or put off aloud ${t.refused}, dropped without a word ${t.lost} | "not available" lines ${t.unavailable} | lines out of order ${t.disorder}\n`,
    );
  }
}
