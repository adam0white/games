/** Presentation of public world facts. No private Person state or inferred intention. */
import { type BoardRow, type GameState, nameOf, onShift, stationOf } from '../sim/kitchen.ts';
import { VERB_WORD } from '../sim/lines.ts';
import { SELIM_PRAYER_WINDOW } from '../sim/public-calendar.ts';

const time = (minute: number) =>
  `${String(Math.floor((minute % 1440) / 60)).padStart(2, '0')}:${String(Math.ceil(minute % 60)).padStart(2, '0')}`;

export function publicPrayerPlan(s: GameState, who: string, breakAt?: number): string {
  if (who !== 'selim' || !onShift(s).includes(who)) return '';
  const { from, until } = SELIM_PRAYER_WINDOW;
  const meal =
    breakAt === undefined
      ? ''
      : breakAt % 1440 < until && (breakAt % 1440) + 20 > from
        ? ' The meal break is at the same time.'
        : '';
  return `Selim’s time for the sunset prayer is ${time(from)}–${time(until)}.${meal}`;
}

export function cookRequestWarning(s: GameState, who: string): string {
  const station = stationOf(s, who);
  const others = onShift(s).filter((id) => id !== who && stationOf(s, id) === station);
  return station && others.length === 0
    ? `${nameOf(s, who)} is the only cook at ${VERB_WORD[station]}. A request to move or step away can leave ${VERB_WORD[station]} empty.`
    : '';
}

export function agreementStatus(s: GameState, row: BoardRow, revised: boolean): string {
  const name = nameOf(s, row.cook);
  if (revised) return `Waiting for a new answer from ${name}. The previous answer is below.`;
  const main = row.accepted
    ? `${name} agreed.`
    : `${name} has not agreed to this plan. You can change the plan, or open the doors and ask ${name} again later.`;
  return row.cover
    ? `${main} ${nameOf(s, row.cover)} ${row.coverAccepted ? 'agreed' : 'has not agreed'} to cover.`
    : main;
}
