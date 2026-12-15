/** What was in the till when tonight’s doors opened. The bar marks how far tonight has to reach from there. */
import type { GameState } from '../sim/kitchen.ts';

export interface OpeningTill {
  night: number;
  till: number;
}
const openings = new WeakMap<GameState, OpeningTill>();

/** The plan page is the last page before the doors open, so the till it shows is the opening till. */
export function openingTill(s: GameState): OpeningTill {
  const known = openings.get(s);
  if (s.phase !== 'board' && known?.night === s.night) return known;
  const now = { night: s.night, till: s.till };
  openings.set(s, now);
  return now;
}

/** A reopened kitchen brings the figure from its save. */
export function rememberOpeningTill(s: GameState, saved: OpeningTill | undefined) {
  if (saved?.night === s.night) openings.set(s, { night: saved.night, till: saved.till });
}
