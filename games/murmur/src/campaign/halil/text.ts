/** Every card's words, by id. */
import { CARDS } from './cards.ts';
import type { CardText } from './lines.ts';
import { EARLY } from './text-early.ts';
import { LATE } from './text-late.ts';

const ALL: Record<string, CardText> = { ...EARLY, ...LATE };

export function textOf(id: string): CardText {
  const text = ALL[id];
  if (!text) throw Error(`Nothing is written for ${id}.`);
  return text;
}
/** Cards that have their words. Used by the tests to see that none is missing. */
export const WRITTEN: readonly string[] = CARDS.map((c) => c.id).filter((id) => id in ALL);
