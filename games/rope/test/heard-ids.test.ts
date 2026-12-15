import { expect, it } from 'vitest';
import { restore, step } from '../src/sim/climb.ts';
import { receive } from '../src/sim/commands.ts';
import { packState } from '../src/sim/hf4.ts';
import { newSeason } from '../src/sim/season.ts';

const heard = (text: string, at: number) =>
  [
    {
      channel: 'social',
      kind: 'speech',
      actorId: 'wren',
      targetId: 'tamar',
      summary: text,
      at,
      salience: 0.5,
    },
  ] as unknown as Parameters<typeof receive>[2];

it('numbers two things heard in one minute apart, when the queue empties between them', () => {
  const { climb } = newSeason(7);
  const tamar = climb.people.find((p) => p.id === 'tamar');
  if (!tamar) throw Error('no Tamar');
  const ids = new Set<string>();
  for (const text of ['one', 'two']) {
    climb.hfQueue = [];
    receive(climb, tamar, heard(text, climb.minute));
    const input = climb.hfQueue[0];
    if (input?.kind !== 'observation.received') throw Error('nothing was heard');
    ids.add(input.id).add(input.payload.evidenceId);
    for (const percept of input.payload.percepts) ids.add(percept.id);
  }
  expect(ids.size).toBe(6);
});

it('opens a save that stopped on a repeated id, and goes on', () => {
  const { climb } = newSeason(7);
  const tamar = climb.people.find((p) => p.id === 'tamar');
  if (!tamar) throw Error('no Tamar');
  // Ids as a save held them until 2026-12-15, with the queue's length as the number.
  const minute = climb.minute;
  const put = (text: string) => {
    climb.hfQueue = [];
    receive(climb, tamar, heard(text, minute));
    const input = climb.hfQueue[0];
    if (input?.kind !== 'observation.received') throw Error('nothing was heard');
    input.id = `host:${input.at}:0:observation.received`;
    input.payload.evidenceId = `rope-evidence:${minute}:tamar:0`;
    for (const percept of input.payload.percepts) percept.id = `rope-percept:${minute}:tamar:0:0`;
  };
  put('one');
  step(climb);
  put('two');
  delete climb.idCount;
  const save = packState(climb);
  expect(() => step(climb)).toThrow('Causal receipt was already applied');
  const opened = restore(save);
  step(opened);
  expect(opened.minute).toBe(minute + 2);
  expect(opened.hfQueue.some((input) => input.kind === 'observation.received')).toBe(false);
});
