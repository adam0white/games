/** The timer starts when the card first becomes visible. Every window lasts 64 real seconds. */
export const CARD_SECONDS = 64;
type CardWindow = { openedAt: number; closesAt: number };
export function cardWindow(card: CardWindow): number {
  return card.closesAt - card.openedAt;
}
/** The last sim minute closes the card, one full window after the opening step. */
export function cardRate(card: CardWindow): number {
  return cardWindow(card) / CARD_SECONDS;
}

export const READ_SECONDS = 3;
/** Two seconds plus a third of a second per word, between three and twelve. */
export function readHold(words: number): number {
  return Math.min(12, Math.max(READ_SECONDS, 2 + words / 3));
}

/** In automatic mode, the distance to the next card determines the gap speed. */
export function gapRate(remaining: number, steady = false): number {
  return steady ? 50 : Math.max(15, remaining / 1.8);
}
