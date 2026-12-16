/** The one question that is open now. Two never stand on the page together: the next waits for the answer. */
import { type GameState, nameOf, owed, type StaffingDecision, stationOf } from '../sim/kitchen.ts';
import { EXPLAIN_MINUTES, TABLE_WAITS, type TableAsk } from '../sim/kitchen-edition.ts';
import { VERB_WORD } from '../sim/lines.ts';
import { availableStaffing } from './staffing.ts';

export type OpenQuestion =
  | { kind: 'request'; who: string }
  | ({ kind: 'staff' } & StaffingDecision)
  | ({ kind: 'table' } & TableAsk);

export function openQuestion(s: GameState): OpenQuestion | null {
  if (s.phase !== 'service') return null;
  if (s.request?.state === 'asking') return { kind: 'request', who: s.request.who };
  const staffing = availableStaffing(s)[0];
  if (staffing) return { ...staffing, kind: 'staff' };
  if (s.tableAsk?.state === 'asking') return { ...s.tableAsk, kind: 'table' };
  return null;
}

const time = (minute: number) =>
  `${String(Math.floor((minute % 1440) / 60)).padStart(2, '0')}:${String(Math.ceil(minute % 60)).padStart(2, '0')}`;

/** What each answer to a table costs, beside its button. */
export function tableChoices(s: GameState, ask: TableAsk): { go: string; stay: string } {
  const ticket = s.tickets.find((t) => t.id === ask.ticket);
  const station = stationOf(s, ask.who);
  const place = station ? (VERB_WORD[station] ?? station) : '';
  const work = station && station !== 'dish' ? owed(s)[station] : 0;
  const missing = ticket
    ? [
        [ticket.grill - ticket.doneGrill, 'from the grill'],
        [ticket.cold - ticket.doneCold, 'from the cold side'],
        [ticket.oven - ticket.doneOven, 'from the oven'],
      ]
        .filter(([n]) => Number(n) > 0)
        .map(([n, from]) => `${n} ${from}`)
        .join(' and ')
    : '';
  return {
    go: `The table waits until ${time(ask.leavesAt + TABLE_WAITS)}. ${place ? `${nameOf(s, ask.who)} is away from ${place} for ${EXPLAIN_MINUTES} minutes${work ? `, and ${work} ${work === 1 ? 'portion waits' : 'portions wait'} there` : ''}.` : ''}`,
    stay: `The table leaves at ${time(ask.leavesAt)} if their food is late.${missing ? ` They still need ${missing}.` : ''}`,
  };
}

/** One line for the top of a cook's job list, while somebody else waits for an answer. */
export function questionLine(s: GameState, q: OpenQuestion): string {
  if (q.kind === 'request') return `${nameOf(s, q.who)} is waiting for your answer.`;
  if (q.kind === 'staff')
    return `Who takes over ${VERB_WORD[q.station] ?? q.station} from ${nameOf(s, q.who)}?`;
  return `Table ${q.table} is waiting for an answer.`;
}
