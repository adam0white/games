import { expect, it } from 'vitest';
import { dayStart } from '../sim/dilan-content.ts';
import { cloneState, newGame, queueInput, runToCard } from '../sim/game.ts';
import type { GameState } from '../sim/types.ts';
import { BEFORE_MONDAY, titleScene } from './title.ts';

it('shows her room just before the alarm when there is no saved week', () => {
  expect(titleScene(null)).toBe(BEFORE_MONDAY);
  expect(BEFORE_MONDAY).toMatchObject({ place: 'bed', minuteOfDay: 6 * 60 + 39, props: { asleep: true } });
});

it('shows a saved week at the place and minute it was left, from a live game or a stored one', () => {
  const s = newGame(17);
  runToCard(s);
  expect(titleScene(s)).toMatchObject({ place: 'bed', props: { alarm: true, shelf: 1 } });
  queueInput(s, { kind: 'quiet' });
  // Answered, with no card open: still there, and the alarm has stopped.
  expect(titleScene(s)).toMatchObject({ place: 'bed', props: { alarm: false } });
  const at = (over: Partial<GameState>) => titleScene({ ...cloneState(s), ...over } as GameState);
  const card = { moment: 'lunch-1', openedAt: 0, closesAt: 0, borrowed: false };
  const noon = dayStart(1) + 760;
  expect(at({ card, minute: noon })).toMatchObject({ place: 'canteen', minuteOfDay: 760 });
  // A new morning with nothing answered yet is at home, not where yesterday ended.
  expect(at({ day: 2, minute: dayStart(2) + 399 })).toMatchObject({
    place: 'home',
    minuteOfDay: 399,
    day: 2,
  });
  expect(at({ flags: { shelf: 3 } })).toMatchObject({ props: { shelf: 3 } });
  expect(at({ card: { ...card, moment: 'no-such-moment' } })).toMatchObject({ place: 'home' });
}, 60_000);
