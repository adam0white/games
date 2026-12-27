import { expect, it } from 'vitest';
import { fingerprint, newGame, queueInput, replyRequest, step } from '../src/sim/dam.ts';
import { TURNS } from '../src/sim/water.ts';
import { gateTargets, watchGoal } from '../src/ui/watch-copy.ts';

it('offers every gate position except the current reading and prints the goal on the first watch', () => {
  expect(watchGoal(1)).toBe('Keep the water in the dam and the town dry.');
  expect(watchGoal(2)).toBe('');
  expect(gateTargets(TURNS)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  expect(gateTargets(TURNS, 3)).toEqual([0, 1, 2, 4, 5, 6]);
});

it('links the keeper’s answer and report to one request without attributing his scheduled call or changing replay', () => {
  const desk = newGame(501);
  const plain = newGame(501);
  const ask = { kind: 'ask', keeper: 'dai', job: 'level' } as const;
  queueInput(desk, ask, 'request');
  queueInput(plain, ask);
  for (let i = 0; i < 96; i++) {
    step(desk);
    step(plain);
  }
  const lines = desk.said.filter((l) => l.who === 'dai');
  expect(lines.filter((line) => replyRequest(line) === 'request').map((line) => line.kind)).toEqual([
    'answer',
    'report',
  ]);
  const scheduled = lines.find((line) => line.text.includes('kettle'));
  expect(scheduled).toBeDefined();
  if (scheduled) expect(replyRequest(scheduled)).toBeUndefined();
  expect(plain.said.map(replyRequest).every((id) => id === undefined)).toBe(true);
  expect(desk.inputs).toEqual(plain.inputs);
  expect(desk.said).toEqual(plain.said);
  expect(fingerprint(desk)).toEqual(fingerprint(plain));
});
