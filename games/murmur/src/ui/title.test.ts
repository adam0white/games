import { expect, it } from 'vitest';
import { dayStart } from '../sim/dilan-content.ts';
import { newGame, queueInput, runToCard } from '../sim/game.ts';
import { BEFORE_MONDAY, titleScene } from './title.ts';
import { type WeekLog, weekLog } from './week-save.ts';

it('shows her room just before the alarm when there is no saved week', () => {
  expect(titleScene(null)).toBe(BEFORE_MONDAY);
  expect(BEFORE_MONDAY).toMatchObject({ place: 'bed', minuteOfDay: 6 * 60 + 39, props: { asleep: true } });
});

it('shows a saved week at the place and minute it was left', () => {
  const s = newGame(17);
  runToCard(s);
  expect(titleScene(weekLog(s, 'a', 0))).toMatchObject({ place: 'bed', props: { alarm: true, shelf: 1 } });
  queueInput(s, { kind: 'quiet' });
  // Answered, with no card open: still there, and the alarm has stopped.
  expect(titleScene(weekLog(s, 'a', 0))).toMatchObject({ place: 'bed', props: { alarm: false } });
  const at = (over: Partial<WeekLog>) => titleScene({ ...weekLog(s, 'a', 0), ...over });
  const noon = dayStart(1) + 760;
  expect(at({ card: 'lunch-1', minute: noon })).toMatchObject({ place: 'canteen', minuteOfDay: 760 });
  // A new morning with nothing answered yet is at home, not where yesterday ended.
  expect(at({ day: 2, minute: dayStart(2) + 399 })).toMatchObject({
    place: 'home',
    minuteOfDay: 399,
    day: 2,
  });
  expect(at({ shelf: 3 })).toMatchObject({ props: { shelf: 3 } });
  expect(at({ card: 'no-such-moment' })).toMatchObject({ place: 'home' });
}, 60_000);
