import { expect, it } from 'vitest';
import { CAST } from '../src/sim/cast.ts';
import { newGame } from '../src/sim/dam.ts';

it('creates five allocated HF people, and only two of them work at the dam', () => {
  const s = newGame(7);
  expect(s.people.map((p) => p.id)).toEqual(['dai', 'callum', 'nerys', 'bilal', 'wren']);
  expect(s.keepers.map((p) => p.id)).toEqual(['dai', 'callum']);
  expect(CAST.dai.castId).toBe('hf.cast.dai.glance');
});
