/** When Halil is fasting. From the dawn call to the sunset call nothing to eat or drink stands in front of him.
 * Dawn moves from 05:45 to 05:00 and sunset from 18:50 to 19:20 over the month (claim 16). */
import { PARTS_OF_MONTH } from './cards.ts';

const along = (ramadan: number, first: number, last: number) =>
  Math.round(first + ((last - first) * (ramadan - 1)) / 29);
export const dawnOf = (ramadan: number) => along(ramadan, 5 * 60 + 45, 5 * 60);
export const sunsetOf = (ramadan: number) => along(ramadan, 18 * 60 + 50, 19 * 60 + 20);

/** On Ramadan 15 the fast ends at eleven, on medical orders, whoever gave them. */
export const FAST_STOPPED = { part: 3, minute: 11 * 60 };

export function isFasting(part: number, minute: number): boolean {
  const day = PARTS_OF_MONTH[part - 1]?.ramadan ?? 0;
  if (!day || minute < dawnOf(day) || minute >= sunsetOf(day)) return false;
  return part !== FAST_STOPPED.part || minute < FAST_STOPPED.minute;
}
