import { expect, it } from 'vitest';
import { newGame, offersFor } from '../src/sim/dam.ts';
import { predict } from '../src/sim/hf4.ts';

it('uses the real framework verdict and picks the same words for the same replay inputs', () => {
  const s = newGame(7);
  const r = predict(s.people[0]!, offersFor(s, 'dai'), {
    voiceId: 'engineer',
    affordanceId: 'level',
    strength: 0.6,
  });
  expect(r).toBeDefined();
  expect(r!.verdict).toBe('assented');
  expect(['Yes, I’ll do that.', 'I’ll do that.']).toContain(r!.says);
  expect(
    predict(s.people[0]!, offersFor(s, 'dai'), {
      voiceId: 'engineer',
      affordanceId: 'level',
      strength: 0.6,
    })!.says,
  ).toBe(r!.says);
});
