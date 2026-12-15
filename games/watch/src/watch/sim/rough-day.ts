/**
 * One bad day must not end a chronicle. Every stretch nobody plays (the day between two watches, the weeks to the thaw,
 * the open seasons) is lived through `lived`: the state is kept before it, and if living it fails for any reason the
 * state is put back and the day is lived again in a plainer way, then not at all.
 *
 * - `plain`: everyone stays at home. Nobody is offered work or company, the meal and the night's sleep are as ever, and
 *   the bodies are solved finely in short spans. Days that could not be lived before it are lived late, in order.
 * - `still`: only the village's clock passes. The people's clock waits, so a later plain day can make it up.
 *
 * Both are recorded in the state, and the chronicle says which days nobody kept account of. The cause goes to the lab
 * record.
 */

import type { Json, Offer } from '@adam0white/human-framework';
import {
  actorAt,
  actorInput,
  actorPeople,
  actorRuntime,
  adoptRuntime,
  type Person,
  publicOffer,
  type SimEvent,
} from './actor.ts';
import { flushActors, physicalLedger, schedulePrayerDay } from './actor-world.ts';
import { DAY } from './config.ts';
import { minuteMs } from './hf4.ts';
import { ageOf, chronicle, dayHook, dayOfYear, HARVEST_DAY, readDeaths } from './life.ts';
import { keepWorks } from './remember.ts';
import { installActorViews, type RoughDay, type WatchState } from './state.ts';

/** A day nobody watches: people rise at six, eat at two in the afternoon and lie down at nine. */
export const RISE = 6 * 60;
export const MEAL = 14 * 60;
export const LIE_DOWN = 21 * 60;
/** Minutes a choice stays open, so that everyone has finished the last thing and begun the next. */
export const CHOOSING = 5;
/** After this many days in a row that could not be lived at all, only one day a week is tried. */
const STUCK_DAYS = 2;
const WEEK = 7;

/** Keeps the state as it is now. The function it gives puts it back, and can be used more than once. */
export function keep(s: WatchState): () => void {
  const people = actorRuntime(s).fork();
  // The packed copy of the people is never changed in place, and it is large.
  const { actors, ...rest } = s;
  const { copy, ...desk } = actors;
  const before = structuredClone({ rest, desk });
  return () => {
    for (const key of Object.keys(s)) Reflect.deleteProperty(s, key);
    const again = structuredClone(before);
    Object.assign(s, again.rest, {
      actors: { copy, ...again.desk },
    });
    adoptRuntime(s, people.fork());
    installActorViews(s);
  };
}

/** The offers each person holds from now on, with the village's ledger as it stands. */
export function offerEach(s: WatchState, people: readonly Person[], offersOf: (p: Person) => Offer[]): void {
  const ledger = physicalLedger(s);
  ledger.year = s.year;
  ledger.ration = ration(s);
  s.actors.queued.push(
    ...actorRuntime(s).offerInputs(
      actorAt(s),
      people.map((p) => ({ person: p.id, offers: offersOf(p) })),
      ledger as unknown as Json,
    ),
  );
}
/** What one meal gives. After a hungry thaw everyone eats less until the new grain is in. */
export const ration = (s: WatchState): number =>
  s.yearGrain.hungry && dayOfYear(s) < HARVEST_DAY ? 0.35 : 0.6;

function serve(s: WatchState, p: Person, name: string, food: number, water: number, at?: number): void {
  const eaten = `watch:${name}:${p.id}:${Math.floor((at ?? s.minute) / DAY)}`;
  actorInput(
    s,
    'body.received',
    {
      person: p.id,
      evidenceId: eaten,
      receipt: { type: 'consumed', actionReceipt: eaten, received: { food, water } },
    },
    undefined,
    // Without an hour it is now, which may be a moment after the minute that has just closed.
    at === undefined ? undefined : minuteMs(at),
  );
}

/** A child at the breast uses up food half as fast again as a grown person, and a village's one meal starves it. */
const NURSED_YEARS = 2;
const NURSING = [10 * 60, MEAL, 18 * 60];
/**
 * The village's meal is the host's: it is eaten whatever the day was spent on. The youngest are nursed through the day
 * as well, and do not go short when the granary does.
 */
export function serveMeal(s: WatchState, people: readonly Person[], day: number): void {
  for (const p of people) {
    serve(s, p, 'meal', ration(s), 1, day * DAY + MEAL);
    if (ageOf(p, s.minute) >= NURSED_YEARS) continue;
    for (const [i, at] of NURSING.entries())
      if (day * DAY + at > s.minute) serve(s, p, `nursing-${i}`, 0.4, 0.5, day * DAY + at);
  }
}

/**
 * Breakfast comes with waking and supper with the end of the day's work. Whoever did not sleep, or could not work, is
 * given it now, so that one bad hour does not also cost them their food.
 */
export function serveMissed(s: WatchState, people: readonly Person[], name: 'breakfast' | 'supper'): void {
  for (const p of people) serve(s, p, name, ration(s), 0.5);
}

export const nightSleep = (p: Person, day: number): Offer =>
  publicOffer(p.id, {
    id: `quiet:${day}:sleep`,
    action: 'sleep',
    label: 'sleep at home',
    duration: RISE + DAY - LIE_DOWN,
    effort: 0,
    mode: 'sleep',
    advertises: { sleep: 0.9, rest: 0.5 },
  });

/** The hours after midnight at which whoever is still awake may lie down until the morning. */
export const LATE_TO_BED = [0, 3 * 60];
export const lateSleep = (p: Person, day: number, from: number): Offer => ({
  ...nightSleep(p, day),
  id: `quiet:${day}:late-sleep:${from}`,
  durationMs: minuteMs(RISE - from),
});

const alive = (s: WatchState): Person[] => actorPeople(s).filter((p) => p.body.alive);

/** Lives from now to `until`, no later than the next midnight, with everyone at home. */
function* plainHours(s: WatchState, until: number): Generator<SimEvent[], void> {
  const day = Math.floor(s.minute / DAY),
    start = day * DAY,
    events = [...s.actorEvents];
  s.actorEvents = [];
  const live = function* (to: number): Generator<SimEvent[], void> {
    while (s.minute < to) {
      const next = Math.min(to, s.minute + 60);
      events.push(...flushActors(s, next, false, { mode: 'fine' }));
      s.minute = next;
      yield [];
    }
  };
  for (const p of alive(s))
    if (s.cast[p.id]?.prays || p.id === 'keeper') schedulePrayerDay(s, p.id, day, actorAt(s));
  offerEach(s, alive(s), () => []);
  if (s.minute < start + MEAL && until > start + MEAL) serveMeal(s, alive(s), day);
  if (s.minute <= start + LIE_DOWN && until > start + LIE_DOWN + CHOOSING) {
    yield* live(start + LIE_DOWN);
    offerEach(s, alive(s), (p) => [nightSleep(p, day)]);
    yield* live(start + LIE_DOWN + CHOOSING);
    offerEach(s, alive(s), () => []);
  }
  yield* live(until);
  keepWorks(s, events);
  readDeaths(s, events);
  if (until === start + DAY) dayHook(s)(undefined, day, until);
  yield events;
}

/** Days the people's clock missed, lived late and plainly, and then the stretch from `from` to `until`. */
function* plainly(s: WatchState, from: number, until: number): Generator<SimEvent[], void> {
  s.minute = Math.min(from, Math.floor(actorRuntime(s).time() / 60_000));
  while (s.minute < from) yield* plainHours(s, Math.min(from, (Math.floor(s.minute / DAY) + 1) * DAY));
  while (s.minute < until) yield* plainHours(s, Math.min(until, (Math.floor(s.minute / DAY) + 1) * DAY));
}

const missed = (s: WatchState, day: number): boolean =>
  s.roughDays?.some((r) => r.day === day && r.how === 'still') ?? false;

/** What went wrong and where, for the lab record. */
export function whyOf(error: unknown): string {
  if (!(error instanceof Error)) return String(error).slice(0, 1200);
  const at = (error.stack ?? '').split('\n').find((line) => /^\s+at /.test(line));
  return `${error.message.slice(0, 300)} ${at?.trim().slice(0, 120) ?? ''}`.trim();
}

/** The plain day is told only where the state shows it; the chronicle tells of days nobody kept account of. */
export function recordRough(s: WatchState, day: number, how: RoughDay['how'], why: string): void {
  s.roughDays = [...(s.roughDays ?? []), { day, how, why }];
  if (how === 'plain') return;
  const n = dayOfYear(s, day * DAY) + 1;
  const last = s.chronicle.at(-1);
  const told = last?.still;
  if (last && told && told.to === n - 1) {
    last.still = { from: told.from, to: n };
    last.minute = s.minute;
    last.text = `No account was kept of days ${told.from} to ${n} of the year.`;
    return;
  }
  chronicle(s, 'winter', `No account was kept of day ${n} of the year.`);
  const line = s.chronicle.at(-1);
  if (line) line.still = { from: n, to: n };
}

/** Does `work`, or puts the state back as it was and records why. False when it could not be done. */
export function attempt(s: WatchState, work: () => void): boolean {
  const back = keep(s);
  try {
    work();
    return true;
  } catch (error) {
    back();
    recordRough(s, Math.floor(s.minute / DAY), 'plain', whyOf(error));
    return false;
  }
}

/**
 * Lives from now to `until` (no later than the next midnight) by `whole`. If that fails, plainly; if that fails too, the
 * stretch passes without the people. Nothing is thrown, and the clock always stands at `until` afterwards.
 */
export function* lived(
  s: WatchState,
  until: number,
  whole: () => Generator<SimEvent[], void>,
): Generator<SimEvent[], void> {
  const from = s.minute,
    day = Math.floor(from / DAY),
    back = keep(s);
  let why = '';
  const behind = missed(s, day - 1);
  let run = 0;
  while (missed(s, day - 1 - run)) run += 1;
  // The people's clock is behind: the missed days come first, so the whole day is not tried.
  const ways =
    run >= STUCK_DAYS && day % WEEK !== 0
      ? []
      : behind
        ? (['plain'] as const)
        : (['whole', 'plain'] as const);
  for (const way of ways) {
    try {
      yield* way === 'whole' ? whole() : plainly(s, from, until);
      if (way === 'plain') recordRough(s, day, 'plain', why || 'a day before it could not be lived');
      return;
    } catch (error) {
      why ||= whyOf(error);
      back();
    }
  }
  s.minute = until;
  recordRough(s, day, 'still', why || 'the days before it could not be lived');
  yield [];
}
