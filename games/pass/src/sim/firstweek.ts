/**
 * Begin at the second week (pass@9): a steady hand runs week 1 with a fixed host policy whose decisions are
 * ordinary inputs, so the notebook replays exactly. Returns the state on Sunday of week 1, phase 'sunday'.
 */
import { advanceSlices } from './host-policy.ts';
import { type Booking, GAME_VERSION, type GameState, newGameSlices, queueInput } from './kitchen.ts';
import { drain, type Slices } from './slices.ts';

/**
 * Stories in which the helper is known to pay the first bill. In others the week ends short, and a start that fails
 * after a minute of waiting is no start. A change to the rules can change this: run `beginAtWeekTwo` for each again.
 */
export const FIRST_WEEKS = {
  usual: [2654435761, 1013904226, 3668339987, 2027808452, 387276917],
  nevin: [2654435761, 1013904226, 3668339987, 2027808452, 387276917],
};

/** A first week by the helper that ends with its bill paid. `pick` is a random number from 0 up to 1. */
export function* paidFirstWeekSlices(
  pick: number,
  pace?: 'nevin',
  run = beginAtWeekTwoSlices,
): Slices<GameState> {
  const seeds = FIRST_WEEKS[pace ?? 'usual'];
  const first = Math.floor(pick * seeds.length);
  let problem: unknown;
  for (let i = 0; i < seeds.length; i++)
    try {
      return yield* run(seeds[(first + i) % seeds.length] as number, pace);
    } catch (error) {
      problem = error;
    }
  throw problem;
}

export function* beginAtWeekTwoSlices(
  seed: number,
  pace?: 'nevin',
  edition = GAME_VERSION,
): Slices<GameState> {
  const s = yield* newGameSlices(seed, edition);
  if (pace) queueInput(s, { kind: 'pace', value: pace });
  for (let turns = 0; turns <= 10000; turns++) {
    if (s.lost || s.phase === 'end') throw new Error('The first-week host run ended in a loss.');
    if (s.phase === 'sunday') {
      if (s.sunday?.week !== 1 || !s.reports.some((r) => r.bill?.week === 1 && r.bill.paid))
        throw new Error('The first-week host run did not reach Sunday with its bill paid.');
      return s;
    }
    if (turns === 10000) throw new Error('The first-week host run exceeded 10000 turns.');
    yield* advanceSlices(s, 'flex-chef', 'promise-none');
    yield s.minute;
  }
  throw new Error('The first-week host run did not finish.');
}
export const beginAtWeekTwo = (...args: Parameters<typeof beginAtWeekTwoSlices>): GameState =>
  drain(beginAtWeekTwoSlices(...args));

/**
 * After the player's first Sunday choices, run the preceding nights with ordinary host inputs.
 * Stop at the earliest promised party's board (or the earliest party if none was promised).
 * The player owns that board; `runToSeating` then hands them the service shortly before the party sits.
 */
export function* firstPartyBoardSlices(s: GameState): Slices<Booking> {
  const parties = (s.bookings ?? []).filter((b) => b.week === 2);
  const promised = parties.filter((b) => b.promised);
  const target = [...(promised.length ? promised : parties)].sort((a, b) => a.at - b.at)[0];
  if (!target) throw new Error('No first party is booked.');
  for (let turns = 0; turns < 10000; turns++) {
    if (s.phase === 'board' && s.night === target.night) return target;
    if (s.lost || s.phase === 'end' || s.night > target.night)
      throw new Error('The host did not reach the first party board.');
    yield* advanceSlices(s, 'flex-chef', 'promise-none');
    yield s.minute;
  }
  throw new Error('The first-party host run exceeded 10000 turns.');
}
export const firstPartyBoard = (...args: Parameters<typeof firstPartyBoardSlices>): Booking =>
  drain(firstPartyBoardSlices(...args));

/** Minutes before the party's seating at which the player takes the pass. */
export const HANDOVER_LEAD = 20;

/**
 * Once the player has set the target night's board and opened the doors, the steady hand runs the
 * service with ordinary host inputs until HANDOVER_LEAD minutes before the party's seating. The chef
 * may be mid-portion at the hand-over; the player carries on from there. Rules are untouched.
 */
export function* runToSeatingSlices(s: GameState, target: Pick<Booking, 'night' | 'at'>): Slices<void> {
  const until = target.at - HANDOVER_LEAD;
  for (let turns = 0; turns < 10000; turns++) {
    if (s.phase !== 'service' || s.night !== target.night || s.minute >= until) return;
    yield* advanceSlices(s, 'flex-chef', 'promise-none');
    yield s.minute;
  }
  throw new Error('The first-party host run exceeded 10000 turns.');
}
export const runToSeating = (...args: Parameters<typeof runToSeatingSlices>): void =>
  drain(runToSeatingSlices(...args));
