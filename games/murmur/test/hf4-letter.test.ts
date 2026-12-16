/** Prospective paper-reading choices only; no invented tenancy terms or player/owner verdict. */
import { expect, it } from 'vitest';
import { newGame } from '../src/sim/game.ts';
import { momentsOf } from '../src/sim/moments.ts';
import type { Ctx } from '../src/sim/types.ts';
import { weekTwoThreads } from '../src/sim/week2.ts';

it('offers reading before signature and gates the later decision on completed reading', () => {
  const ctx: Ctx = {
    day: 8,
    week: 2,
    weekday: 1,
    flags: {},
    chosen: {},
    missedMum: 0,
    tired: false,
    note: '',
    phrases: [],
  };
  const moments = momentsOf(8);
  const letter = moments.find((m) => m.id === 'letter-8')!;
  const options = typeof letter.options === 'function' ? letter.options(ctx) : letter.options;
  const read = options.find((o) => o.id === 'read');
  expect(read?.action).toBe('read-letter');
  expect(read?.duration).toBe(10);
  expect(options.map((o) => o.id)).toEqual(expect.arrayContaining(['read', 'sign', 'unopened', 'bowl']));
  const decision = moments.find((m) => m.id === 'letter-decision-8')!;
  expect(decision).toBeDefined();
  expect(decision.when?.(ctx)).toBe(false);
  expect(decision.when?.({ ...ctx, flags: { w2: { letter: 'read' } } })).toBe(true);
  expect(String(read?.done)).toContain('left it open on the table, unsigned');
  const state = newGame(17);
  letter.after?.(state, 'read');
  decision.after?.(state, 'bowl');
  expect(state.flags.w2).toMatchObject({ letter: 'bowl', letterRead: true });
  expect(weekTwoThreads(state)).toContain(
    'On Saturday the building office texted that Friday’s deadline had passed without her signed copy. She would have to ring on Monday to ask for another copy.',
  );
});

it('asks again on Friday only if she has read that Friday is the day', () => {
  const ctx = { flags: {} } as Ctx;
  const due = momentsOf(12).find((m) => m.id === 'letter-12')!;
  const when = (w2: Record<string, string | boolean>) => due.when?.({ ...ctx, flags: { w2 } });
  expect(when({ letter: 'bowl', letterRead: true })).toBe(true);
  expect(when({ letter: 'bowl' })).toBe(false);
  expect(when({ letter: 'unopened' })).toBe(false);
  expect(when({ letter: 'sign', letterRead: true })).toBe(false);
  const state = newGame(17);
  state.flags.w2 = { letter: 'bowl', letterRead: true };
  due.after?.(state, 'sign');
  expect(weekTwoThreads(state).join(' ')).toContain('received her signed copy on time');
});
