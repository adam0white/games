/** First-party start words. Reading these never advances the notebook. */
import { planOf } from '../sim/campaign.ts';
import { HANDOVER_LEAD } from '../sim/firstweek.ts';
import { type GameState, nameOf, onShift, stationOf, stationsTonight } from '../sim/kitchen.ts';
import { clockWords, lira } from './words.ts';

export function sundayOpenLabel(s: GameState, firstPartyStart: boolean): string {
  if ((s.sunday?.week ?? 0) >= 4) return 'Close the notebook';
  if (firstPartyStart && s.sunday?.week === 1) {
    const parties = (s.bookings ?? []).filter((b) => b.week === 2);
    const promised = parties.filter((b) => b.promised);
    const target = [...(promised.length ? promised : parties)].sort((a, b) => a.at - b.at)[0];
    if (target) return `Open on ${planOf(target.night).title}`;
  }
  return 'Open on Wednesday';
}

/** The helper runs the first part of this night. Say so, with the time, before the doors open. */
export const takeOverAt = (party: { at: number }) => party.at - HANDOVER_LEAD;
export const handoverNotice = (opens: number, partyAt: number) =>
  `The doors open at ${clockWords(opens)}. An experienced helper runs your plan until ${clockWords(partyAt - HANDOVER_LEAD)}, ${HANDOVER_LEAD} minutes before the party. Then you run the pass.`;

const AT_STATION = { grill: 'the grill', cold: 'the cold side', dish: 'the dishes', oven: 'the oven' };
const count = (n: number, one: string, many: string) => `${n === 0 ? 'No' : n} ${n === 1 ? one : many}`;
/** What the plan did while the helper ran it, in two lines read from the kitchen itself. */
export function skippedAccount(s: GameState, openedWith: number, partyAt: number): string {
  const tables = s.tickets.filter((t) => t.due === undefined);
  const served = tables.filter((t) => t.status === 'served').length;
  const left = tables.filter((t) => t.status === 'walked').length;
  const taken = s.till - openedWith;
  const where = onShift(s).map((id) => {
    const station = stationOf(s, id);
    return { station, name: nameOf(s, id) };
  });
  const staffed = where.flatMap(({ station, name }) =>
    station ? [`${name} is at ${AT_STATION[station]}`] : [],
  );
  const empty = stationsTonight(s).filter((station) => !where.some((cook) => cook.station === station));
  return [
    `An experienced helper ran your plan until ${clockWords(takeOverAt({ at: partyAt }))}. ${count(served, 'table', 'tables')} ate, ${left === 0 ? 'none' : left} left without eating, and the till took ${lira(taken)}.`,
    `${staffed.length ? `${staffed.join(', ')}.` : 'No cook is at a station right now.'}${empty.length ? ` Nobody is at ${empty.map((station) => AT_STATION[station]).join(' or ')}.` : ''}`,
  ].join(' ');
}

/**
 * The hand-over words saved when the player took the pass. Saves made before they were saved have no record
 * of what the chef held then, so they get the neutral line rather than a reading of the current kitchen.
 */
export const handoverHands = (saved: string | undefined): string =>
  saved ?? 'An experienced helper ran the service until you took over.';
