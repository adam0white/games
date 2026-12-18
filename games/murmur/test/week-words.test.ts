/** Single lines that once said something the week had not shown. Whole weeks are in truth.test.ts. */
import { expect, it } from 'vitest';
import { newGame } from '../src/sim/game.ts';
import { weekStanding } from '../src/sim/standing.ts';
import type { GameState, Page } from '../src/sim/types.ts';
import { spokenAction, willingnessWords } from '../src/ui/presentation.ts';
import { type Player, playWeek } from './played-week.ts';

/** A finished first week in which only the listed choices were carried out. */
function weekOf(...done: string[]): GameState {
  const s = newGame(17);
  s.day = 6;
  s.phase = 'end';
  s.final = {} as NonNullable<GameState['final']>;
  s.facts = done.map((id, i) => ({
    id,
    day: 1 + i,
    minute: (1 + i) * 1440 + 600,
    how: id,
    who: 'dilan' as const,
  }));
  s.pages = [{ day: 5, kept: ['kept'], missed: ['missed', 'missed'] } as Page];
  return s;
}
const standing = (...done: string[]) => weekStanding(weekOf(...done))?.line ?? '';

it('does not count Aylin as left out when Dilan stayed for her dinner', () => {
  expect(standing('route-3:no', 'dinner-3:late')).not.toContain('Aylin');
  expect(standing('route-3:route', 'dinner-3:late')).toContain('was late for Aylin’s birthday');
  expect(standing('route-3:route', 'dinner-3:home')).toContain('left Aylin’s birthday early');
});

it('says what she told Murat in the order she told it', () => {
  const others = ['shadow-4:stay'];
  expect(standing(...others, 'late-1:lie', 'late-2:truth')).not.toContain('ring road');
  expect(standing(...others, 'late-1:truth', 'late-2:lie')).toContain('went back to blaming the ring road');
  expect(standing(...others, 'late-1:lie')).toContain('never told Murat the truth');
});

it('puts a button’s own words into her sentence', () => {
  expect(spokenAction('Finish your own board with a coffee.')).toBe('finish my own board with a coffee');
  expect(spokenAction('Keep your eyes on the delivery board.')).toBe('keep my eyes on the delivery board');
  expect(spokenAction('leave the phone down')).toBe('leave the phone down');
});

/** Tries every choice the card says a tap can't move: by tap on one card, by hold on the next. */
it('keeps the promise under each choice', () => {
  const promised: { words: string; insist: boolean }[] = [];
  let hold = false;
  const player: Player = (card) => {
    const view = card.view();
    const words = (o: (typeof view.options)[number]) =>
      willingnessWords(o.lean, o.pushed, view.holdsLeft === 0);
    const option = view.options.find((o) => words(o).startsWith('Hold to insist.')) ?? view.options[0]!;
    const insist = words(option).startsWith('Hold to insist.') && hold;
    if (words(option).startsWith('Hold to insist.')) hold = !hold;
    promised.push({ words: words(option), insist });
    return { option: option.id, insist };
  };
  const { taps } = playWeek(17, player);
  const outcomes = promised.map((promise, i) => ({ ...promise, took: taps[i]!.took }));
  expect(outcomes.filter((o) => o.words.startsWith('Hold to insist.') && !o.insist && o.took)).toEqual([]);
  expect(outcomes.filter((o) => o.words.startsWith('Hold to insist.') && o.insist && !o.took)).toEqual([]);
  expect(outcomes.filter((o) => o.words === 'A tap may be enough.' && !o.took)).toEqual([]);
  expect(outcomes.filter((o) => o.words.startsWith('Hold to insist.') && !o.insist).length).toBeGreaterThan(
    0,
  );
  expect(outcomes.filter((o) => o.insist).length).toBeGreaterThan(0);
}, 300_000);
