import { PRIVATE_CLUES } from '../sim/cast-scenes.ts';
import type { Station } from '../sim/cooks.ts';
import { cookOf, type GameState, nameOf, personOf } from '../sim/kitchen.ts';
import { VERB_WORD } from '../sim/lines.ts';
import { lira } from './words.ts';

/** Private offers have one answer per notebook. Reading availability never changes the run. */
export function offerUnavailable(s: GameState, who: string): string | null {
  if (s.privateAccounts?.[who] || s.said.some((line) => line.who === who && line.text === PRIVATE_CLUES[who]))
    return 'You already heard this account. You can ask about what they said during service.';
  if (s.inputs.some((i) => i.kind === 'cast-talk' && i.who === who && i.choice === 'listen'))
    return 'You already heard this account. You can ask about what they said during service.';
  const cook = cookOf(s, who);
  if (!cook.here || cook.gone) return 'They are away from the kitchen. Ask when they return.';
  if (s.phase === 'service' && personOf(s, who).activity)
    return `${nameOf(s, who)} is working now. Ask before the doors open, or after closing time.`;
  return null;
}

const clock = (minute: number) =>
  `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

/** Report observed outcomes, never assign a hypothetical loss to an unstaffed minute. */
export function closingChoices(s: GameState): string {
  const lost = s.tickets.filter((t) => t.status === 'walked' && t.due === undefined);
  const loss = lost.reduce((sum, t) => sum + t.price, 0);
  const place = (station: Station) => VERB_WORD[station] ?? station;
  const nights = (s.board?.rows ?? [])
    .map((row) => {
      const meal = cookOf(s, row.cook).night.meal;
      return [
        `${nameOf(s, row.cook)} ${row.accepted ? 'agreed to work at' : 'did not agree to work at'} ${place(row.station)}${
          meal ? ` and ate at ${clock(meal.at)}` : ', and had no meal tonight'
        }.`,
        meal
          ? meal.cover
            ? `${nameOf(s, meal.cover)} took over ${place(row.station)}.`
            : `Nobody took over ${place(row.station)}.`
          : '',
      ].join(' ');
    })
    .join('\n');
  const request =
    s.request && s.request.state !== 'asking'
      ? `${nameOf(s, s.request.who)}’s request: ${s.request.ignored ? 'you did not answer; they decided for themselves' : s.request.state === 'yes' ? 'you said yes' : 'you said no'}.`
      : '';
  const wedding = s.tickets.find((t) => t.due !== undefined);
  const weddingWords = wedding
    ? wedding.status === 'served'
      ? wedding.servedAt !== undefined && wedding.servedAt <= (wedding.due ?? 0)
        ? `Wedding trays arrived on time: ${lira(wedding.price)} paid.`
        : `Wedding trays arrived late: ${lira(Math.round(wedding.price * 0.55))} paid, ${lira(wedding.price - Math.round(wedding.price * 0.55))} less than agreed.`
      : `The wedding delivery was not completed: ${lira(wedding.price)} in agreed payment was lost.`
    : '';
  return [
    nights,
    request,
    weddingWords,
    lost.length
      ? `Table${lost.length === 1 ? '' : 's'} ${lost.map((t) => t.table).join(', ')} left without eating: ${lira(loss)} in booked meals was lost.`
      : '',
  ]
    .filter((line) => line.trim())
    .join('\n');
}

/** Visible during service, including after a lost order leaves the rail. */
export function serviceAccount(s: GameState): string {
  const lost = s.tickets.filter((t) => t.status === 'walked' && t.due === undefined);
  const served = s.tickets.filter((t) => t.status === 'served' && t.due === undefined);
  const causes = new Map<string, number[]>();
  for (const t of lost) {
    const waiting = [
      t.doneGrill < t.grill ? 'the grill' : '',
      t.doneCold < t.cold ? 'the cold side' : '',
      t.doneOven < t.oven ? 'the oven' : '',
    ].filter(Boolean);
    const cause = waiting.length
      ? `Left waiting for ${waiting.join(' and ')}`
      : 'Left before the food reached the table';
    causes.set(cause, [...(causes.get(cause) ?? []), t.table]);
  }
  const lines = [...causes].map(
    ([cause, tables]) => `${cause}: table${tables.length === 1 ? '' : 's'} ${tables.join(', ')}.`,
  );
  return [
    `Tables: ${served.length} served; ${lost.length} left.`,
    `Lost meal payments: ${lira(lost.reduce((sum, t) => sum + t.price, 0))}.`,
    ...lines,
  ].join(' ');
}
