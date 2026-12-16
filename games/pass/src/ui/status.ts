import { STATIONS, type Station } from '../sim/cooks.ts';
import {
  bookingOf,
  type GameState,
  gasOut,
  nameOf,
  OVEN_HOT,
  onShift,
  owed,
  type Said,
  stationOf,
  stationsTonight,
} from '../sim/kitchen.ts';
import { VERB_WORD } from '../sim/lines.ts';
import { openQuestion } from './questions.ts';
import { actionableStaffing, canCoverStation } from './staffing.ts';

export function noCoverWords(station: string): string {
  return `Nobody can take over ${station} now.`;
}

/** A station the chef chose to leave empty, while that absence continues and nobody is working there. */
function leftEmpty(s: GameState, missing: readonly Station[]): Station[] {
  const stations = (s.staffing ?? [])
    .filter((d) => d.state === 'left' && d.open !== false && missing.includes(d.station))
    .map((d) => d.station);
  return [...new Set(stations)];
}

/** The chef left the station empty for a while, that while is over, and still nobody went back. */
function overdue(s: GameState, station: Station): boolean {
  const last = (s.staffing ?? []).findLast((d) => d.state === 'left' && d.station === station);
  return !!last && s.minute >= last.until;
}

function stationList(stations: readonly Station[]): string {
  return stations.length === 3
    ? 'the grill, the cold side and the oven'
    : stations.map((st) => VERB_WORD[st]).join(' and ');
}

export interface ServiceStatus {
  text: string;
  needsResponse: boolean;
}

/** A visible reason for the current wait, without predicting a cook's decision. */
export function serviceStatus(s: GameState): ServiceStatus {
  const status = (text: string, needsResponse = false): ServiceStatus => ({ text, needsResponse });
  const queued = s.inputs.slice(s.applied).filter((input) => input.at <= s.minute);
  const asking = openQuestion(s);
  if (asking?.kind === 'request') return status(`${nameOf(s, asking.who)} is waiting for your answer.`, true);
  if (asking?.kind === 'staff') {
    const place = VERB_WORD[asking.station] ?? asking.station;
    return status(`Nobody is at ${place}. Who takes over?`, true);
  }
  if (asking?.kind === 'table') return status(`Table ${asking.table} asks why they are waiting.`, true);

  const uncovered = actionableStaffing(s)[0];
  if (uncovered) return status(noCoverWords(VERB_WORD[uncovered.station] ?? uncovered.station));

  const queuedAsk = queued.find(
    (input) => input.kind === 'ask' && s.cooks.some((c) => c.id === input.cook && c.here && !c.gone),
  );
  if (queuedAsk?.kind === 'ask') return status(`Waiting for ${nameOf(s, queuedAsk.cook)}’s answer.`);

  const pending = s.cooks.find((c) => c.here && !c.gone && c.pending);
  // Their words are already on the page: what is left is only the walk.
  const replied =
    pending && s.said.some((l) => l.who === pending.id && l.kind === 'answer' && l.at >= s.minute - 1);
  if (pending && !replied) return status(`Waiting for ${nameOf(s, pending.id)}’s answer.`);

  const open = s.tickets.filter((t) => t.status === 'open');
  if (!open.length)
    return status(
      s.tickets.some((t) => t.status === 'waiting')
        ? 'Waiting for the next order.'
        : 'No orders are waiting. Waiting for closing time.',
    );

  const staffed = new Set<Station | null>(onShift(s).map((id) => stationOf(s, id)));
  const waitingForPlate = open.some(
    (t) => t.due === undefined && t.doneGrill >= t.grill && t.doneCold >= t.cold && t.doneOven >= t.oven,
  );
  if (s.plates.clean <= 0 && waitingForPlate) {
    if (staffed.has('dish') || !stationsTonight(s).includes('dish'))
      return status('Food is waiting for clean plates.');
    if (!canCoverStation(s, 'dish'))
      return status(`Food is waiting for clean plates. ${noCoverWords('the dishes')}`);
    return status('Food is waiting for clean plates. Choose a cook to wash the dishes.', true);
  }
  const remaining = owed(s);
  const needed = (['grill', 'cold', 'oven'] as const).filter((st) => remaining[st] > 0);
  const dark = gasOut(s);
  const missing = needed.filter((st) => !staffed.has(st) && (!dark || st === 'cold'));
  if (missing.length) {
    // The chef's own answer stays visible while the absence it answered continues. Every other
    // missing station keeps its own line and its own prompt.
    const left = leftEmpty(s, missing);
    const others = missing.filter((st) => !left.includes(st));
    const leftText = left.some((st) => overdue(s, st))
      ? `Nobody is at ${stationList(left)}, and orders are waiting.`
      : left.length
        ? `Nobody is at ${stationList(left)}, as you decided.`
        : '';
    if (left.length && !others.length) return status(leftText);
    const names = stationList(others);
    const rest = others.every((station) => !canCoverStation(s, station))
      ? status(noCoverWords(names))
      : status(
          `${names[0]?.toUpperCase()}${names.slice(1)} ${others.length === 1 ? 'needs' : 'need'} a cook.`,
          true,
        );
    return left.length ? status(`${leftText} ${rest.text}`, rest.needsResponse) : rest;
  }

  if (dark && (remaining.grill > 0 || remaining.oven > 0))
    return status('Waiting for gas. The grill and the oven are off.');
  if (remaining.oven > 0 && s.oven.heat < OVEN_HOT)
    return status(
      s.oven.heat <= 0.15
        ? 'The oven is cold. Waiting for it to heat up.'
        : 'Waiting for the oven to heat up.',
    );
  if (needed.length) return status('Waiting for the cooks to finish the food.');

  return status('Food is ready for the pass.');
}

/** The last table that left without paying, for a few minutes: the player must not miss it. */
export function tableLost(s: GameState): string {
  const line = s.said.findLast((x) => x.who === 'narrator' && /^Table \d+ left after waiting/u.test(x.text));
  return line && s.minute - line.at <= 4 ? line.text : '';
}

/** The moment when the till holds the whole bill, for a few minutes. */
export function billReached(s: GameState): string {
  const line = s.said.findLast((x) => x.who === 'narrator' && x.text.startsWith('The till now holds the '));
  return line && s.minute - line.at <= 6 ? line.text : '';
}

/** Only the nearest walkout is named; patience stays in the world's words. */
export function tableAboutToLeave(s: GameState): number | null {
  let nearest: { id: number; left: number } | null = null;
  for (const ticket of s.tickets) {
    if (ticket.status !== 'open' || ticket.due !== undefined || ticket.platedAt !== undefined) continue;
    const left =
      ticket.patience + (bookingOf(s, ticket.id)?.promised ? 0 : s.apron ? 12 : 0) - (s.minute - ticket.at);
    if (left <= 8 && (!nearest || left < nearest.left)) nearest = { id: ticket.id, left };
  }
  return nearest?.id ?? null;
}

/** Explain a recorded autonomous move after a refused whole-night board assignment. */
export function journalWords(s: GameState, line: Said): string {
  if (line.who !== 'narrator' || line.kind !== 'journal') return line.text;
  for (const row of s.board?.rows ?? []) {
    if (row.accepted !== false) continue;
    const name = nameOf(s, row.cook);
    const prefix = `${name} left `;
    if (!line.text.startsWith(prefix)) continue;
    const station = VERB_WORD[row.station];
    const from = STATIONS.find((place) =>
      line.text.startsWith(`${prefix}${VERB_WORD[place]} for ${station}`),
    );
    if (!from || !new RegExp(` for ${station}(?:[;,.])`, 'u').test(line.text)) continue;
    return `${name}: “I said no to ${station} for the whole night. But I can work there for a short time now. I left ${line.text.slice(prefix.length)}”`;
  }
  return line.text;
}
