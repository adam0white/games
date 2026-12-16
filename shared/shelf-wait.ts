/**
 * The page that keeps people across games can be slow, blocked or down. A game never depends on it: a start waits
 * this long for it, then goes on with fresh people and leaves every saved history as it was.
 */
export const SHELF_WAIT_MS = 2000;
const UNAVAILABLE = 'Shelf unavailable. The game goes on without it.';

/** True for this file's own refusal and for the lab client's. A real conflict about a person is not one. */
export const shelfUnavailable = (error: unknown) => String(error).includes('Shelf unavailable');

/**
 * One time limit for everything a start reads before it writes. It ends with the first answer: the page is there,
 * and from then on the lab client's own limit for each request applies.
 */
export function shelfWait(ms = SHELF_WAIT_MS) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(UNAVAILABLE)), ms);
  });
  late.catch(() => {});
  return {
    until: <T>(work: Promise<T>): Promise<T> => Promise.race([work, late]),
    end: () => clearTimeout(timer),
  };
}
