import { expect, it } from 'vitest';
import { dayStart } from '../src/sim/dilan-content.ts';
import { playedFirstWeek } from '../src/sim/firstweek.ts';
import { anotherWeek, canAnotherWeek, ctxOf, newGame, queueInput, runToCard } from '../src/sim/game.ts';
import { momentById } from '../src/sim/moments.ts';
import type { Ctx, GameState, Opt } from '../src/sim/types.ts';
import { weekTwoThreads } from '../src/sim/week2.ts';
import { trustChangeWords } from '../src/ui/presentation.ts';

const words = (value: string | ((c: Ctx) => string), c: Ctx) =>
  typeof value === 'function' ? value(c) : value;

function option(s: GameState, id: string, choice: string, c: Ctx): Opt {
  const m = momentById(id);
  const o = (typeof m.options === 'function' ? m.options(c) : m.options).find((o) => o.id === choice);
  if (!o) throw Error(`Missing ${id}/${choice}`);
  return o;
}

it('leads on from the second Saturday to a third week', () => {
  const state = anotherWeek(playedFirstWeek(17));
  for (let turns = 0; turns < 90 && state.phase !== 'end'; turns++) {
    if (state.phase === 'evening') queueInput(state, { kind: 'next' });
    runToCard(state);
    if (state.card) queueInput(state, { kind: 'quiet' });
  }
  expect(state).toMatchObject({ day: 13, phase: 'end' });
  expect(canAnotherWeek(state)).toBe(true);
  anotherWeek(state);
  runToCard(state);
  expect(state).toMatchObject({ day: 15, phase: 'day', card: { moment: 'alarm-15' } });
}, 240_000);

it('gives the two promised calls to Mum their own interruptions', () => {
  const state = newGame(17);
  const descriptions = [8, 10].map((day) => {
    const m = momentById(`mum-attention-${day}`);
    const context = { ...ctxOf(state), day, weekday: day - 7, week: 2 };
    expect(words(m.scene, context)).toMatch(/twenty minutes/);
    expect(option(state, m.id, 'listen', context).phrase?.text).not.toMatch(/ten minutes/);
    expect(option(state, `bus-${day}`, 'call', context).phrase).toBeUndefined();
    return words(m.scene, context);
  });
  expect(new Set(descriptions).size).toBe(2);
});

it('resolves the missed Friday deadline and the cancelled tea on Saturday', () => {
  const state = newGame(17);
  state.day = 13;
  state.minute = dayStart(13) + 600;
  state.flags.w2 = { letter: 'bowl', letterRead: true, aylin: 'yes', close: 'stay' };
  const lines = weekTwoThreads(state).join(' ');
  expect(lines).toMatch(/Friday’s deadline had passed without her signed copy/);
  expect(lines).toMatch(/Aylin replied to the apology Dilan sent after staying at the depot/);
  expect(lines).not.toMatch(/Aylin rang|angry|waited by the phone/);
});

it('links the returned copy and the tea that happened to their completed choices', () => {
  const state = newGame(17);
  state.day = 13;
  state.flags.w2 = { letter: 'sign', aylin: 'yes', close: 'open', earlyBus: true };
  const c = ctxOf(state);
  const sign = option(state, 'letter-decision-8', 'sign', c);
  expect(words(sign.done, c)).toContain('office’s letter slot');
  const lines = weekTwoThreads(state).join(' ');
  expect(lines).toMatch(/office.*received her signed copy on time/);
  expect(lines).toMatch(/Aylin.*Friday’s tea/);
});

it('describes trust moving even while Dilan still trusts the other voice more', () => {
  const start = { you: 0.5, pull: 0.75 };
  expect(trustChangeWords({ start, end: { you: 0.62, pull: 0.74 } })).toContain('your advice more');
  expect(trustChangeWords({ start, end: { you: 0.4, pull: 0.75 } })).toContain('your advice less');
  expect(trustChangeWords({ start, end: { you: 0.49, pull: 0.74 } })).toBeUndefined();
});
