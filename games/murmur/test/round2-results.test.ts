import { expect, it } from 'vitest';
import { newGame, queueInput, runToCard } from '../src/sim/game.ts';
import { freshResult } from '../src/sim/result-lines.ts';

const ALARM = 'She slept through the second alarm, and the third.';

it('tells a repeated outcome in new words, the authored line first', () => {
  const used: string[] = [];
  const told = Array.from({ length: 5 }, () => freshResult(used, ALARM));
  expect(told[0]).toBe(ALARM);
  expect(new Set(told).size).toBe(5);
  expect(freshResult(used, ALARM)).toBe(ALARM);
  expect(freshResult([], 'She stayed.')).toBe('She stayed.');
});

it('prints no outcome twice in a silent first week', () => {
  const s = newGame(17);
  for (let turn = 0; turn < 90 && s.phase !== 'end'; turn++) {
    if (s.phase === 'evening') queueInput(s, { kind: 'next' });
    runToCard(s);
    if (s.card) queueInput(s, { kind: 'quiet' });
  }
  const lines = s.log.filter((line) => line.who === 'narrator').map((line) => line.text);
  expect(lines.filter((line, index) => lines.indexOf(line) !== index)).toEqual([]);
}, 240_000);
