/** One change to the Human village, entirely local to the two workers. */
import type { CastChapter } from '../../shared/cast-chapter.ts';
import { ColonyGame, type GoalView, type LogEntry, type ResourcePoint } from './game.ts';
import { CURRENT_RULES, type HumanSideFactory } from './human-side.ts';
import type { PlaceId } from './map.ts';
import { placesFor } from './orders.ts';
import { DAY3_END, END_MINUTE, type Minute, type Resources } from './world-types.ts';

export type ReportDay = 2 | 3;
export type OrderChange = { index: number; placeId: PlaceId };
export type ComparisonSource = {
  day: ReportDay;
  until: Minute;
  seed: number;
  log: LogEntry[];
  cast?: CastChapter;
  original: ResourcePoint[];
};
export type StoreDifference = {
  minute: Minute;
  original: Resources;
  alternative: Resources;
};
export interface OrderComparison {
  first: StoreDifference | null;
  final: StoreDifference;
  goals: Pick<GoalView, 'id' | 'human'>[];
  injuries: number;
}

/** The Day 2 report remains available after continuing. Never carry Day 3 inputs back into it. */
export function comparisonSource(game: ColonyGame, day: ReportDay): ComparisonSource {
  const until = day === 2 ? END_MINUTE : DAY3_END;
  if (!game.ended || game.minute < until || (day !== 2 && day !== 3)) throw Error('Report unavailable.');
  const continuation = game.log.findIndex((e) => e.kind === 'continue');
  const log = day === 2 && continuation !== -1 ? game.log.slice(0, continuation) : game.log;
  return {
    day,
    until,
    seed: game.seed,
    log: structuredClone(log),
    cast: structuredClone(game.castChapter),
    original: game.storesThrough(until),
  };
}

/** Preserve the person's instruction, its card, all modifiers and the ordinal used by later cancellations. */
export function changeOrder(log: readonly LogEntry[], change: OrderChange): LogEntry[] {
  const entry = log[change.index];
  if (
    !Number.isSafeInteger(change.index) ||
    entry?.kind !== 'order' ||
    entry.input.placeId === change.placeId ||
    !placesFor(entry.input.personId, CURRENT_RULES).includes(change.placeId)
  )
    throw Error('Choose another destination.');
  const alternative = structuredClone([...log]);
  alternative[change.index] = { ...entry, input: { ...entry.input, placeId: change.placeId } };
  return alternative;
}

const stores = ({ grain, water, timber, meals }: Resources): Resources => ({ grain, water, timber, meals });

/** Walk only the minutes at which either run changed stores. The first row in each is the same first order. */
export function firstDifference(
  original: readonly ResourcePoint[],
  alternative: readonly ResourcePoint[],
): StoreDifference | null {
  let i = 0,
    j = 0;
  let a = original[0],
    b = alternative[0];
  if (!a || !b || a.minute !== b.minute) throw Error('Missing opening stores.');
  for (;;) {
    if (a.grain !== b.grain || a.water !== b.water || a.timber !== b.timber || a.meals !== b.meals)
      return { minute: Math.max(a.minute, b.minute), original: stores(a), alternative: stores(b) };
    const left = original[i + 1],
      right = alternative[j + 1];
    if (!left && !right) return null;
    if (left && (!right || left.minute <= right.minute)) {
      a = left;
      i++;
    }
    if (right && (!left || right.minute <= left.minute)) {
      b = right;
      j++;
    }
  }
}

/** Play the changed log through the same deadline exactly once. No Solo or policy run is needed. */
export function compareOrder(
  source: ComparisonSource,
  change: OrderChange,
  factory: HumanSideFactory,
  progress?: (minute: Minute) => void,
): OrderComparison {
  const log = changeOrder(source.log, change);
  const order = log[change.index];
  const final = source.original.at(-1);
  if (!order || !final || final.minute > source.until || order.minute >= source.until)
    throw Error('Report incomplete.');
  const game = ColonyGame.replay(
    source.seed,
    factory,
    log,
    source.until,
    CURRENT_RULES,
    structuredClone(source.cast),
    progress,
  );
  if (game.minute !== source.until || JSON.stringify(game.log) !== JSON.stringify(log))
    throw Error('The run could not be repeated.');
  const first = firstDifference(source.original, game.storesThrough(source.until));
  if (first && first.minute <= order.minute) throw Error('The village changed before the selected order.');
  return {
    first,
    final: { minute: source.until, original: stores(final), alternative: stores(game.humanWorld.resources) },
    goals: game.goals(source.day).map(({ id, human }) => ({ id, human })),
    injuries: game.scoreboard().human.injuries,
  };
}
