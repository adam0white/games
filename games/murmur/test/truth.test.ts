/** Whole first weeks, played by different kinds of player. What the pages say later must agree with what happened. */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { choicesThatLedHere } from '../src/ui/choices.ts';
import { momentRecords } from '../src/ui/journal.ts';
import { type Player, playWeek, script } from './played-week.ts';
import { contradictions } from './story-truth.ts';

type Wishes = Record<string, string>;
/** Asks for the listed choices, and for anything else falls back on a habit. */
const asks =
  (wishes: Wishes, habit: 'nothing' | 'pull' | 'against' = 'against'): Player =>
  (card) => {
    const wish = wishes[card.id];
    if (wish && card.options.includes(wish)) return { option: wish };
    if (habit === 'nothing') return null;
    return { option: habit === 'pull' ? card.pullTo : card.options.find((id) => id !== card.pullTo)! };
  };
/** Any button, one press in four held, and now and then nothing. */
const anyButton = (seed: number): Player => {
  let x = seed;
  const next = (n: number) => {
    x = (x * 48271) % 2147483647;
    return x % n;
  };
  return (card) =>
    next(6) === 0 ? null : { option: card.options[next(card.options.length)]!, insist: next(4) === 0 };
};
const sleepsIn = Object.fromEntries([1, 2, 3, 4, 5].map((day) => [`alarm-${day}`, 'snooze']));

const PLAYERS: Record<string, { seed: number; player: Player }> = {
  'says nothing': { seed: 17, player: () => null },
  'always argues with the other voice': { seed: 17, player: asks({}) },
  'calls Mum on Wednesday morning and never again': { seed: 17, player: asks({ 'note-3': 'call' }, 'pull') },
  'calls Mum on Monday only, and owns up at the kettle': {
    seed: 29,
    player: asks({
      'alarm-1': 'snooze',
      'late-1': 'lie',
      'alarm-2': 'up',
      'murat-2': 'own',
      'alarm-3': 'snooze',
      'bus-2': 'scroll',
      'mistake-2': 'quiet',
      'ece-4': 'tell',
      'lunch-1': 'defend',
      'bus-4': 'scroll',
      'lunch-5': 'busy',
      'bus-5': 'scroll',
    }),
  },
  'lies on Monday, then tells Murat every day': {
    seed: 17,
    player: asks({
      ...sleepsIn,
      'late-1': 'lie',
      'slump-1': 'coffee',
      'lunch-1': 'laugh',
      'lunch-3': 'outside',
      'ece-1': 'pin',
      'route-3': 'route',
      'dinner-3': 'home',
      'lunch-4': 'defend',
      'lunch-5': 'bowl',
      'bowl-5': 'stay',
    }),
  },
  'asks for the private conversations': {
    seed: 41,
    player: asks({
      'lunch-2': 'reveal-ece',
      'route-3': 'reveal-murat',
      'dinner-3': 'reveal-aylin',
      'shelf-4': 'reveal-dilan',
      'handover-5': 'handover',
      'shelf-visit-6': 'repair-with-aylin',
    }),
  },
  'presses any button, one': { seed: 101, player: anyButton(101) },
  'presses any button, two': { seed: 202, player: anyButton(202) },
};

describe('a week that agrees with itself', () => {
  it.each(Object.entries(PLAYERS))(
    'someone who %s',
    (name, { seed, player }) => {
      const week = playWeek(seed, player);
      const to = process.env.MURMUR_WEEK_TEXT;
      if (to) writeFileSync(`${to}/${name.replaceAll(/\W+/gu, '-')}.txt`, script(week));
      expect(week.state.pages).toHaveLength(5);
      expect(contradictions(week)).toEqual([]);
      const led = choicesThatLedHere(week.state, momentRecords(week.state));
      expect(led.map((choice) => choice.person).sort()).toEqual(['Aylin', 'Ece', 'Mum', 'Murat']);
    },
    300_000,
  );
});
