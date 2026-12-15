/**
 * The speed of the game's own clock, for a tester that needs a long time for each move: `?labPace=0.5` together with
 * `?labRunSource=agent` (docs/agent-play.md). Only the clock that moves the night reads it. A held button, a menu and
 * every press keep real time.
 *
 * The lab client takes `labRunSource` out of the address when it starts. This file reads the address when it is
 * imported, and lab.ts imports it, so the reading comes first.
 */
export function paceFrom(search: string): number {
  const query = new URLSearchParams(search);
  if (query.get('labRunSource') !== 'agent') return 1;
  const pace = Number(query.get('labPace'));
  return pace >= 0.1 && pace < 1 ? pace : 1;
}

export const labPace = paceFrom(typeof location === 'undefined' ? '' : location.search);

/** A time in milliseconds on the game's clock. */
export const gameTime = (now: number): number => now * labPace;

/** The player's own choice in the menu. It belongs to this browser, not to one saved watch. */
export const PACES = ['Automatic', 'Slow', 'Steady', 'Fast'] as const;
export type Pace = (typeof PACES)[number];
const RATES: Record<Pace, number> = { Automatic: 1.4, Slow: 0.8, Steady: 1.4, Fast: 2.4 };
export const rateOf = (pace: Pace): number => RATES[pace];

const KEY = 'glance-pace-v1';
export function readPace(): Pace {
  try {
    const kept = localStorage.getItem(KEY);
    return PACES.find((pace) => pace === kept) ?? 'Automatic';
  } catch {
    return 'Automatic';
  }
}
export function keepPace(pace: Pace): void {
  try {
    localStorage.setItem(KEY, pace);
  } catch {
    /* The choice still holds until the page closes. */
  }
}

/** The line under Skip. While it skips, time is already moving to the next event, so there is nothing to add. */
export function skipCaption(radioOut: boolean, pending: boolean, skipping: boolean): string {
  if (radioOut) return 'The radio is out.';
  return pending || skipping ? '' : 'No report is on its way.';
}
