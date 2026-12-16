/** The third week: it follows the second, agrees with what happened there, and ends the story. */
import { expect, it } from 'vitest';
import { anotherWeek, canAnotherWeek, ctxOf, DAY_NAMES, newGame, queueInput } from '../src/sim/game.ts';
import { momentById } from '../src/sim/moments.ts';
import type { GameState } from '../src/sim/types.ts';
import { thirdWeekNote } from '../src/sim/week3.ts';
import { choicesThatLedHere } from '../src/ui/choices.ts';
import { momentRecords } from '../src/ui/journal.ts';
import { finalNoteLabel } from '../src/ui/presentation.ts';
import { morningAfter } from '../src/ui/remembered.ts';
import { openWeek, readLog, weekLog } from '../src/ui/week-save.ts';
import { type Player, playWeek } from './played-week.ts';

const against: Player = (card) => ({ option: card.options.find((id) => id !== card.pullTo)! });

it('follows the second week, remembers its own days, and ends the story on the third Saturday', async () => {
  const state = newGame(17);
  playWeek(17, against, { from: state });
  queueInput(state, { kind: 'next' });
  playWeek(17, against, { from: state });
  // A finished two-week story from the edition before goes on from its inputs.
  const log = { ...weekLog(state, 'two-weeks', 0), version: '0.14.0' };
  expect(readLog(JSON.stringify({ ...log, guests: true }))).toBeNull();
  const opened = await openWeek(readLog(JSON.stringify(log))!, () => {});
  expect(opened?.version).toBe(state.version);
  expect(opened?.facts).toEqual(state.facts);
  expect(opened?.final).toEqual(state.final);
  expect(canAnotherWeek(opened!)).toBe(true);

  anotherWeek(state);
  const { shown } = playWeek(17, against, { from: state });
  expect(state).toMatchObject({ day: 20, phase: 'end' });
  expect(canAnotherWeek(state)).toBe(false);
  expect(state.past).toHaveLength(2);
  for (const day of [15, 16, 17, 18, 19]) {
    const first = shown.find((line) => line.kind === 'scene' && line.day === day)!;
    expect(first.text, `day ${day}`).toContain(morningAfter(state, first.at) ?? 'a morning line');
  }
  const led = choicesThatLedHere(state, momentRecords(state));
  expect(led.map((choice) => choice.person)).toEqual(expect.arrayContaining(['Mum', 'Ece', 'Aylin']));
  for (const choice of led)
    expect(
      shown.some(
        (line) =>
          line.text === choice.outcome &&
          line.day >= 15 &&
          DAY_NAMES[((line.day - 1) % 7) + 1] === choice.day,
      ),
      choice.outcome,
    ).toBe(true);
  expect(state.final?.line).toContain('Three weeks.');
  expect(finalNoteLabel(state, { ...state.final!, sent: 'revise' })).toBe(
    'Voice note to Mum · revised and sent',
  );
}, 400_000);

const scene = (s: GameState, id: string) => {
  const words = momentById(id).scene;
  return typeof words === 'function' ? words(ctxOf(s)) : words;
};
const friday = (w2: Record<string, string | boolean>, ...facts: string[]) => {
  const s = newGame(17);
  s.flags.w2 = w2;
  s.facts = facts.map((id) => ({
    id,
    day: Number(id.match(/-(\d+):/u)?.[1]),
    minute: 0,
    who: 'dilan' as const,
    how: '',
  }));
  return s;
};

it('has Ece ask for practice only if somebody else closed the depot on the second Friday', () => {
  for (const alone of [
    { close: 'stay', call: 'wait' },
    { close: 'open', call: 'ask' },
    { close: 'open', call: 'tell' },
  ])
    expect(scene(friday(alone), 'close-19')).toContain('she can close alone');
  for (const helped of [
    { close: 'stay', call: 'mouse' },
    { close: 'open', call: 'leave' },
  ])
    expect(scene(friday(helped), 'close-19')).toContain('another closing practice');
});

it('says Ece wrote on the second Saturday only if she did', () => {
  const silent = friday({ earlyBus: true, saturday: 'down' }, 'reading-10:public', 'error-10:room');
  expect(thirdWeekNote(ctxOf(silent))).toContain('I heard nothing from Ece');
  const wrote = friday({ earlyBus: true, saturday: 'down' });
  expect(thirdWeekNote(ctxOf(wrote))).toContain('left Ece’s message unanswered');
});
