/** What a week of advice does to her trust: good advice she took earns it, bad advice costs it. */
import { expect, it } from 'vitest';
import { ctxOf, newGame, openMoment, optionsOf, queueInput, runToCard } from '../src/sim/game.ts';
import type { Ctx, GameState, Opt } from '../src/sim/types.ts';

type Say = { option: string; insist?: boolean } | null;
type Adviser = (card: { options: Opt[]; pullTo: string; c: Ctx }) => Say;

const worth = (option: Opt, c: Ctx) => {
  const {
    food: _food,
    water: _water,
    ...gives
  } = (typeof option.gives === 'function' ? option.gives(c) : (option.gives ?? {})) as Record<string, number>;
  return Object.values(gives).reduce((sum, value) => sum + value, 0);
};
const best: Adviser = ({ options, pullTo, c }) => ({
  option: options.filter((o) => o.id !== pullTo).sort((a, b) => worth(b, c) - worth(a, c))[0]!.id,
});
const worst: Adviser = ({ options, c }) => ({
  option: [...options].sort((a, b) => worth(a, c) - worth(b, c))[0]!.id,
});

function saturday(adviser: Adviser) {
  const s: GameState = newGame(17);
  while (s.phase !== 'end') {
    if (s.phase === 'evening') queueInput(s, { kind: 'next' });
    runToCard(s);
    const m = openMoment(s);
    if (!m) continue;
    const say = adviser({ options: optionsOf(s, m), pullTo: m.pull.to, c: ctxOf(s) });
    queueInput(s, say ? { kind: 'say', ...say } : { kind: 'quiet' });
  }
  return s.final!.hands;
}

it('trusts a good adviser at least as much as the other voice by Saturday', () => {
  const { start, end } = saturday(best);
  expect(start.you).toBeLessThan(start.pull);
  expect(end.you).toBeGreaterThanOrEqual(end.pull);
}, 120_000);

it('trusts a bad adviser less than on Monday', () => {
  const { start, end } = saturday(worst);
  expect(end.you).toBeLessThan(start.you - 0.1);
  expect(end.you).toBeLessThan(end.pull);
}, 120_000);

it('gives no credit for repeating the other voice', () => {
  const { start, end } = saturday(({ pullTo }) => ({ option: pullTo }));
  expect(end.you).toBeLessThanOrEqual(start.you);
}, 120_000);

it('leaves trust where it was when you say nothing', () => {
  const { start, end } = saturday(() => null);
  expect(Math.abs(end.you - start.you)).toBeLessThan(0.02);
}, 120_000);
