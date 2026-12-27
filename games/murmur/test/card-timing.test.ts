import { expect, it } from 'vitest';
import { forkState, logOffset, newGame, queueInput, runToCard, step } from '../src/sim/game.ts';
import { CARD_SECONDS, cardRate, cardWindow, gapRate, readHold } from '../src/ui/card-timing.ts';

it('keeps the whole choice window for cards of different lengths', () => {
  expect(CARD_SECONDS).toBe(64);
  for (const length of [3, 5, 8, 15]) {
    const c = { openedAt: 99, closesAt: 99 + length };
    expect(cardWindow(c)).toBe(length);
    expect(cardRate(c) * 63).toBeLessThan(length);
    expect(cardRate(c) * 64).toBe(length);
  }
  const s = newGame(1);
  runToCard(s);
  if (!s.card) throw Error('The first card did not open');
  const rate = cardRate(s.card);
  const early = Math.floor(rate * 63);
  for (let m = 0; m < early; m++) step(s);
  expect(s.card).not.toBeNull();
  for (let m = early; m < rate * 64; m++) step(s);
  expect(s.card).toBeNull();
  expect(s.answer).not.toBeNull();
  expect([readHold(1), readHold(15), readHold(40)]).toEqual([3, 7, 12]);
  expect([gapRate(10), gapRate(90), gapRate(90, true)]).toEqual([15, 50, 50]);
});

it('counts the lines lost from a full log and carries the cursor into a fork without serializing it', () => {
  const s = newGame(1);
  runToCard(s);
  const line = { who: 'narrator', text: 'The same words.', at: s.minute } as const;
  while (s.log.length < 400) s.log.unshift({ ...line });
  const fork = forkState(s);
  queueInput(fork, { kind: 'quiet' });
  const dropped = logOffset(fork);
  expect(dropped).toBeGreaterThan(0);
  expect(fork.log).toHaveLength(400);
  expect(fork.log.slice(0, -dropped)).toEqual(s.log.slice(dropped));
  expect(logOffset(s)).toBe(0);
  expect(logOffset(forkState(fork))).toBe(dropped);
  expect(logOffset({ ...fork, log: structuredClone(fork.log) })).toBe(0);
});
