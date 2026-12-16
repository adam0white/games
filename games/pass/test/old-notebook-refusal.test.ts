import { expect, it } from 'vitest';
import { replayExport, validateReplayFile } from '../src/sim/continuation.ts';
import { newGame, replay } from '../src/sim/kitchen.ts';

const refusal = 'Keep this file and start a new game';

it('refuses a file from earlier rules, whole and unchanged', async () => {
  for (const game of ['pass@12', 'pass@19', 'pass@20']) {
    const file = { game, seed: 7, inputs: [] };
    const original = structuredClone(file);
    expect(() => replayExport(file)).toThrow(refusal);
    await expect(validateReplayFile(file)).rejects.toThrow(refusal);
    expect(() => newGame(7, game)).toThrow(refusal);
    expect(() => replay(7, [], undefined, game)).toThrow(refusal);
    expect(file).toEqual(original);
  }
});

it('refuses an earlier file whose label was changed to the current rules', async () => {
  const file = { game: 'pass@21', seed: 7, inputs: [], state: { version: 'pass@19', minute: 1200 } };
  await expect(
    validateReplayFile(file as unknown as Parameters<typeof validateReplayFile>[0]),
  ).rejects.toThrow();
});
