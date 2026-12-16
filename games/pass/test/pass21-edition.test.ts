/** pass@21 is the only current edition: older HF4 notebooks are refused, and pass@21 replays exactly. */
import { expect, it } from 'vitest';
import { validateReplayFile } from '../src/sim/continuation.ts';
import { verifyCommunity } from '../src/sim/hf4-person.ts';
import {
  boardDefaults,
  cloneState,
  exportRun,
  newGame,
  personOf,
  queueInput,
  step,
} from '../src/sim/kitchen.ts';

const raw = (s: ReturnType<typeof newGame>) => JSON.parse(JSON.stringify(cloneState(s)));

it('replays pass@21 exactly across a finished prayer and the next inputs', async () => {
  const s = newGame(7, 'pass@21');
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  let visited = false;
  for (let i = 0; i < 500 && s.phase === 'service' && !visited; i++) {
    step(s);
    if (personOf(s, 'selim').activity?.affordanceId === 'pray') visited = true;
  }
  expect(visited, 'Selim must pray in the played prefix').toBe(true);
  for (let i = 0; i < 8; i++) step(s);
  const file = exportRun(s, '4.17.0');
  const replayed = await validateReplayFile(file);
  expect(raw(replayed)).toEqual(raw(s));
  for (let i = 0; i < 40; i++) {
    step(s);
    step(replayed);
  }
  expect(raw(replayed)).toEqual(raw(s));
  expect(verifyCommunity(s.chef).verified).toBe(true);
  expect(verifyCommunity(replayed.chef).verified).toBe(true);
}, 120000);
