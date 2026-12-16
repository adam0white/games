/** Board suggestions are player inputs, not new simulation rules. */

import { LAST_NIGHT, planOf, weekOf } from '../sim/campaign.ts';
import { RUSH_FROM, RUSH_TO } from '../sim/cooks.ts';
import {
  type BoardRow,
  boardDefaults,
  forkState,
  type GameState,
  nameOf,
  queueInputSlices,
} from '../sim/kitchen.ts';
import { drain, type Slices } from '../sim/slices.ts';

type BoardMoneyState = Pick<GameState, 'night' | 'till' | 'carry' | 'wagesDue' | 'seen' | 'crew' | 'version'>;
/** Board-only projection: current active crew attend the remaining services; future changes are unknown. */
export function boardMoneyEstimate(s: BoardMoneyState) {
  const plan = planOf(s.night);
  const nights = weekOf(plan.week).weekdays.filter((day) => day >= plan.weekday).length;
  const wages = s.crew.filter((m) => !m.founder && !m.left).reduce((sum, m) => sum + m.wage, 0);
  const bill = weekOf(plan.week).bill + s.carry + s.wagesDue + (s.seen ?? 0) + wages * nights;
  const need = Math.max(0, bill - s.till);
  return { bill, nights, need, average: nights > 0 ? Math.ceil(need / nights / 10) * 10 : 0 };
}

export function breakSlots(current: number): { minute: number; label: string }[] {
  return [...new Set([1090, 1115, 1185, 1260, current])]
    .sort((a, b) => a - b)
    .map((minute) => ({
      minute,
      label: `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')} ${minute < RUSH_FROM ? 'before' : minute >= RUSH_TO ? 'after' : 'during'} the rush`,
    }));
}

const hhmm = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
/** The early table arrives at 18:12 and needs the grill and the cold side until 18:24. */
const EARLY_ARRIVES = 18 * 60 + 12;
const EARLY_LEAVES = 18 * 60 + 24;

/**
 * Plain consequences of the plan as it stands: a meal break with nobody to cover it leaves its station
 * empty while the early table waits. It names the cook, the break and the station; it changes nothing.
 */
export function earlyCoverageWarnings(s: GameState, rows: readonly BoardRow[]): string[] {
  if (s.night > 3) return [];
  const agreed = s.board?.agreed ? s.board.rows : [];
  const place: Record<string, string> = { grill: 'grill', cold: 'cold side' };
  const out: string[] = [];
  for (const row of rows) {
    const where = place[row.station];
    if (!where || row.breakAt >= EARLY_LEAVES || row.breakAt + 20 <= EARLY_ARRIVES) continue;
    const answer = agreed.find(
      (a) =>
        a.cook === row.cook &&
        a.station === row.station &&
        a.breakAt === row.breakAt &&
        a.cover === row.cover,
    );
    if (row.cover && answer?.coverAccepted !== false) continue;
    const staffed = rows.some(
      (other) =>
        other.cook !== row.cook &&
        other.station === row.station &&
        (other.breakAt >= EARLY_LEAVES || other.breakAt + 20 <= EARLY_ARRIVES),
    );
    if (staffed) continue;
    const name = nameOf(s, row.cook);
    const plan = `${name}\u2019s meal break (${hhmm(row.breakAt)}\u2013${hhmm(row.breakAt + 20)})`;
    // The station empties at the later of the break start and the early table's arrival.
    const emptyAt = Math.max(row.breakAt, EARLY_ARRIVES);
    const when =
      emptyAt === EARLY_ARRIVES
        ? 'at 18:12'
        : `from ${hhmm(emptyAt)}, while the early table is still waiting`;
    out.push(
      row.cover
        ? `${plan} leaves the ${where} empty ${when} because the cook you chose to cover said no.`
        : emptyAt === EARLY_ARRIVES
          ? `${plan} leaves the ${where} empty when the early table arrives at 18:12.`
          : `${plan} leaves the ${where} empty ${when}.`,
    );
  }
  return out;
}

/** Half-open local-minute intervals: touching endpoints do not overlap. */
function overlaps(a: number, duration: number, b: number, end: number): boolean {
  return a < end && a + duration > b;
}

/** Describe only the draft and recorded answers, never a future activity. */
export function plannedBreakText(s: GameState, rows: readonly BoardRow[], row: BoardRow, revised: boolean) {
  const place = { grill: 'grill', cold: 'cold side', dish: 'dishes', oven: 'oven' };
  const station = place[row.station];
  const name = nameOf(s, row.cook);
  const interval = `${hhmm(row.breakAt)}–${hhmm(row.breakAt + 20)}`;
  const prefix = `${name}’s planned meal break is ${interval} at the ${station}.`;
  const answer =
    !revised && s.board?.agreed
      ? s.board.rows.find(
          (old) =>
            old.cook === row.cook &&
            old.station === row.station &&
            old.breakAt === row.breakAt &&
            old.cover === row.cover,
        )
      : undefined;
  const cover = row.cover ? nameOf(s, row.cover) : null;
  const relief = !cover
    ? ''
    : answer?.accepted && answer.coverAccepted === true
      ? `${cover} agreed to cover the ${station} for this interval.`
      : answer?.coverAccepted === false
        ? `${cover} did not agree to cover the ${station} for this interval.`
        : `You will ask ${cover} to cover the ${station} for this interval. Cover is not agreed.`;
  const others = rows.filter(
    (other) =>
      other.cook !== row.cook &&
      other.station === row.station &&
      !overlaps(other.breakAt, 20, row.breakAt, row.breakAt + 20) &&
      !rows.some(
        (borrow) =>
          borrow.cover === other.cook &&
          borrow.cook !== row.cook &&
          overlaps(borrow.breakAt, 20, row.breakAt, row.breakAt + 20) &&
          (revised ||
            s.board?.rows.some(
              (old) =>
                old.cook === borrow.cook &&
                old.accepted &&
                old.coverAccepted &&
                old.cover === borrow.cover &&
                old.breakAt === borrow.breakAt,
            )),
      ) &&
      (revised ||
        s.board?.rows.some(
          (old) =>
            old.cook === other.cook &&
            old.accepted &&
            old.station === other.station &&
            old.breakAt === other.breakAt,
        )),
  );
  const staffing = others.length
    ? `${revised ? 'In this proposed plan' : 'In the agreed plan'}, ${others.map((other) => nameOf(s, other.cook)).join(' and ')} ${others.length === 1 ? 'is' : 'are'} also assigned to the ${station} throughout this interval.`
    : cover
      ? ''
      : `Nobody takes over, so nobody works at the ${station} for those 20 minutes.`;
  const borrowed = row.cover ? rows.find((other) => other.cook === row.cover) : undefined;
  const tradeoff =
    borrowed && borrowed.station !== row.station
      ? `If ${cover} takes over, they leave the ${place[borrowed.station]}; that station may need cover too.`
      : '';
  const then = others.length
    ? `${others.map((other) => nameOf(s, other.cook)).join(' and ')} ${others.length === 1 ? 'stays' : 'stay'} at the ${station}.`
    : !cover
      ? row.station === 'dish'
        ? 'Then the dishes wait.'
        : `Then nobody is at the ${station}.`
      : answer?.accepted && answer.coverAccepted === true
        ? `${cover} takes over.`
        : answer?.coverAccepted === false
          ? `${cover} did not agree to take over.`
          : `You will ask ${cover} to take over.`;
  return {
    /** The whole plan of one cook on the page before service. The rest is in `gap`. */
    short: `Works at the ${station}. Eats ${interval}. ${then}`,
    gap: [prefix, relief, staffing, tradeoff].filter(Boolean).join(' '),
    rush: overlaps(row.breakAt, 20, RUSH_FROM, RUSH_TO)
      ? `${name}’s planned meal break (${interval}) overlaps the rush (${hhmm(RUSH_FROM)}–${hhmm(RUSH_TO)}) at the ${station}.`
      : '',
  };
}

export function openingBoard(s: GameState): BoardRow[] {
  const rows = boardDefaults(s);

  // The plan never assigns relief without a player's choice. Previous choices survive.
  return rows.map((row) => ({
    ...row,
    cover: s.previousBoard?.some((old) => old.cook === row.cook) ? row.cover : null,
  }));
}

export function sameBoard(a: BoardRow[], b: BoardRow[]): boolean {
  return (
    a.length === b.length &&
    a.every((row, i) => {
      const other = b[i];
      return (
        other &&
        row.cook === other.cook &&
        row.station === other.station &&
        row.breakAt === other.breakAt &&
        row.cover === other.cover
      );
    })
  );
}

const previews = new WeakMap<GameState, { inputs: number; rows: BoardRow[] }>();
const known = (s: GameState): BoardRow[] | undefined => {
  if (s.board?.agreed) return s.board.rows;
  const preview = previews.get(s);
  return preview?.inputs === s.inputs.length ? preview.rows : undefined;
};
/** Whether the cooks' answers to the opening plan are ready to show without any work. */
export const boardRepliesReady = (s: GameState) => known(s) !== undefined;

/**
 * Real answers to the opening plan, worked out in a copy of the kitchen. Only an input can change them, so
 * each plan page works them out once, not on every press. The copy branches the live run: making it by
 * restoring a checkpoint executed the whole run again, which is what used to freeze this page.
 */
export function* boardReplySlices(s: GameState): Slices<BoardRow[]> {
  const ready = known(s);
  if (ready) return ready;
  const inputs = s.inputs.length;
  const preview = forkState(s);
  yield* queueInputSlices(preview, { kind: 'board', rows: openingBoard(s) });
  const rows = preview.board?.rows ?? [];
  previews.set(s, { inputs, rows });
  return rows;
}
export const boardReplies = (s: GameState): BoardRow[] => drain(boardReplySlices(s));

/**
 * How much of the money still needed tonight should bring in. The nights of a week get busier, so each night's share
 * follows its tables: a Monday on which every table ate must not look like a failure.
 */
export function shareTonight(night: number, needed: number): number {
  const { week } = planOf(night);
  let left = 0;
  for (let n = night; n <= LAST_NIGHT && planOf(n).week === week; n++) left += planOf(n).tables;
  return left > 0 ? Math.ceil((Math.max(0, needed) * planOf(night).tables) / left / 10) * 10 : 0;
}

/** A cook's answer to the plan, and under it what the cook who takes over said. Each has their own quotation marks. */
export function answerLines(answer: string): string[] {
  const cover = / (\p{Lu}\p{L}+: “[^”]*”)$/u.exec(answer);
  return cover ? [`“${answer.slice(0, cover.index)}”`, cover[1] as string] : [`“${answer}”`];
}
