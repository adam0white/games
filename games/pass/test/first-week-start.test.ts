/** “Begin at the second week” and “Begin at the first party” play a week before the player sees anything. */
import { expect, it } from 'vitest';
import { FIRST_WEEKS, paidFirstWeekSlices } from '../src/sim/firstweek.ts';
import type { GameState } from '../src/sim/kitchen.ts';
import { drain } from '../src/sim/slices.ts';

it('tries another story when the helper ends the week short, instead of failing the start', () => {
  const tried: number[] = [];
  const start = (short: number, pace?: 'nevin') =>
    drain(
      paidFirstWeekSlices(0.99, pace, function* (seed) {
        tried.push(seed);
        yield 1;
        if (tried.length <= short) throw new Error('The first week ended short.');
        return { seed } as GameState;
      }),
    );
  for (const pace of [undefined, 'nevin'] as const) {
    const seeds = FIRST_WEEKS[pace ?? 'usual'];
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(seeds.length).toBeGreaterThan(3);
    tried.length = 0;
    expect(start(2, pace).seed).toBe(tried[2]);
    expect(tried).toEqual([seeds.at(-1), seeds[0], seeds[1]]);
  }
});

it('reaches a paid Sunday', () => {
  const s = drain(paidFirstWeekSlices(0));
  expect(s.phase).toBe('sunday');
  expect(s.reports.some((r) => r.bill?.week === 1 && r.bill.paid)).toBe(true);
}, 600_000);
