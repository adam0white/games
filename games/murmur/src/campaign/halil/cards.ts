/** Halil's month as data: who is in it, which day each part is, and when and where each card happens.
 * Ages and relations are stated here once; every line of text that needs one reads it from this table. */
import { CARD_RULES, type CardRule, type Thread } from './rules.ts';

export const CAST = {
  halil: { name: 'Halil', age: 61, relation: 'the person whose head you are in' },
  nuran: { name: 'Nuran', age: null, relation: 'his wife of 35 years' },
  selin: { name: 'Selin', age: 32, relation: 'his daughter' },
  riza: { name: 'Rıza', age: 63, relation: 'his friend since they were boys' },
  hacer: { name: 'Hacer', age: 58, relation: 'his neighbour across the landing' },
  osman: { name: 'Osman', age: 55, relation: 'the market trader who owns the workshop' },
} as const;
export type CastId = keyof typeof CAST;

/** Years married. The notebook scene counts them aloud. */
export const YEARS_MARRIED = 35;

export interface Part {
  part: number;
  /** Day of Ramadan, or 0 for the holiday. */
  ramadan: number;
  weekday: string;
  words: number;
}
/** Ramadan 1 is a Tuesday, so every weekday is fixed. No year is printed anywhere. */
export const PARTS_OF_MONTH: readonly Part[] = [
  { part: 1, ramadan: 1, weekday: 'Tuesday', words: 5 },
  { part: 2, ramadan: 4, weekday: 'Friday', words: 4 },
  { part: 3, ramadan: 15, weekday: 'Tuesday', words: 3 },
  { part: 4, ramadan: 26, weekday: 'Saturday', words: 2 },
  { part: 5, ramadan: 30, weekday: 'Wednesday', words: 1 },
  { part: 6, ramadan: 0, weekday: 'Thursday', words: 1 },
];
export const dayName = (part: number): string => {
  const p = PARTS_OF_MONTH[part - 1];
  if (!p) return '';
  return p.ramadan ? `Ramadan ${p.ramadan}` : 'Eid';
};

/** The phrase he learns on each thread. It is your line on every card of that thread. */
export const PHRASE: Record<Thread, string> = {
  table: 'Sit down for it.',
  plain: 'Say it before they ask.',
  door: 'Leave the door open.',
  call: 'Tell her the true thing.',
  walk: 'Go, and walk back slowly.',
};

export interface Card extends CardRule {
  /** Minute of the day. All times follow one unnamed town in a Ramadan that starts in early March:
   * the sunset call moves from 18:50 to 19:20 and first light from 05:45 to 05:00 (claim 16). */
  minute: number;
}

const at = (h: number, m: number) => h * 60 + m;
const TIMES: Record<string, number> = {
  'hl-1-table-a': at(5, 10),
  'hl-1-plain': at(17, 50),
  'hl-1-door': at(18, 20),
  'hl-1-table-b': at(18, 50),
  'hl-1-call': at(21, 0),
  // The drummer passes about two hours before first light (claim 8).
  'hl-2-table': at(3, 50),
  'hl-2-plain': at(13, 40),
  'hl-2-door': at(16, 10),
  // The night prayer cannot be over before a quarter past nine on this date (claim 5).
  'hl-2-walk': at(21, 15),
  'hl-2-call': at(21, 40),
  'hl-3-table': at(4, 45),
  'hl-3-walk': at(11, 0),
  'hl-3-door': at(14, 30),
  'hl-3-plain': at(17, 30),
  'hl-3-call': at(21, 15),
  'hl-4-table-a': at(4, 35),
  'hl-4-call': at(13, 0),
  'hl-4-door': at(17, 20),
  'hl-4-table-b': at(19, 20),
  'hl-4-walk': at(21, 40),
  'hl-5-table': at(4, 30),
  'hl-5-plain': at(11, 0),
  'hl-5-walk': at(14, 30),
  'hl-5-door': at(17, 45),
  'hl-5-call': at(21, 30),
};

export const CARDS: readonly Card[] = CARD_RULES.map((rule) => {
  const minute = TIMES[rule.id];
  if (minute === undefined) throw Error(`No time for ${rule.id}.`);
  return { ...rule, minute };
});
export const cardById = (id: string): Card => {
  const card = CARDS.find((c) => c.id === id);
  if (!card) throw Error(`Unknown card ${id}.`);
  return card;
};
export const cardsOf = (part: number): Card[] => CARDS.filter((c) => c.part === part);

/** The holiday's five scenes, in order, with their times. */
export const EID_SCENES: readonly { thread: Thread; minute: number }[] = [
  { thread: 'walk', minute: at(7, 40) },
  { thread: 'table', minute: at(8, 30) },
  { thread: 'door', minute: at(10, 0) },
  { thread: 'plain', minute: at(11, 30) },
  { thread: 'call', minute: at(14, 0) },
];

export const clockOf = (minute: number): string =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
