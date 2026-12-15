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
/** "the grill", "the grill and the oven", "the grill, the dishes and the oven" */
const listed = (names: readonly string[], last: 'and' | 'or') =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${last} ${names.at(-1)}`;

/** What the plan did while the helper ran it, in two lines read from the kitchen itself. */
export function skippedAccount(s: GameState, openedWith: number, partyAt: number): string {
  const tables = s.tickets.filter((t) => t.due === undefined);
  const served = tables.filter((t) => t.status === 'served').length;
  const left = tables.filter((t) => t.status === 'walked').length;
  const taken = s.till - openedWith;
  const cooks = onShift(s);
  const at = (station: string | null) =>
    cooks.filter((id) => stationOf(s, id) === station).map((id) => nameOf(s, id));
  const stations = stationsTonight(s);
  const staffed = stations.flatMap((station) => {
    const names = at(station);
    return names.length
      ? [`${listed(names, 'and')} ${names.length === 1 ? 'is' : 'are'} at ${AT_STATION[station]}.`]
      : [];
  });
  const empty = stations
    .filter((station) => !at(station).length)
    .map((station) => AT_STATION[station] as string);
  return [
    `An experienced helper ran your plan until ${clockWords(takeOverAt({ at: partyAt }))}. ${count(served, 'table', 'tables')} ate, ${left === 0 ? 'none' : left} left without eating, and the till took ${lira(taken)}.`,
    ...staffed,
    ...(empty.length ? [`Nobody is at ${listed(empty, 'or')}.`] : []),
  ].join(' ');
}

/**
 * The hand-over words saved when the player took the pass. Saves made before they were saved have no record
 * of what the chef held then, so they get the neutral line rather than a reading of the current kitchen.
 */
export const handoverHands = (saved: string | undefined): string =>
  saved ?? 'An experienced helper ran the service until you took over.';
