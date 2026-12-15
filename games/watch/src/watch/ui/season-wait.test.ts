import { expect, it } from 'vitest';
import { DayPace, daysGone, OPEN_DAYS } from './season-wait.ts';

it('counts the days from the thaw to the next winter', () => {
  expect(daysGone(90 / 365)).toBe(0);
  expect(daysGone(151 / 365)).toBe(61);
  expect(daysGone(365 / 365)).toBe(OPEN_DAYS);
});

it('tells the time left from the days just seen, and leaves pauses out', () => {
  const pace = new DayPace();
  for (let d = 0; d <= 3; d++) pace.note(d, d * 2000, true);
  expect(pace.minutesLeft(3)).toBeNull();
  pace.note(4, 8000, true);
  // 271 days at two seconds each.
  expect(pace.minutesLeft(4)).toBe(10);
  // Held for five minutes, then the next day: the pause is not a slow day.
  pace.note(4, 9000, false);
  pace.note(4, 309_000, true);
  pace.note(5, 311_000, true);
  expect(pace.minutesLeft(5)).toBe(9);
  // A hidden page: one long gap is dropped.
  pace.note(6, 611_000, true);
  expect(pace.minutesLeft(6)).toBe(9);
});
