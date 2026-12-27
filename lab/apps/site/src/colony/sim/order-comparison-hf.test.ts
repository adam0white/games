import { readFileSync } from 'node:fs';
import {
  canonicalCast,
  createPersona,
  preparePersonaLife,
  projectPortablePerson,
} from '@adam0white/lab-client';
import { expect, it, vi } from 'vitest';
import type { CastChapter } from '../../shared/cast-chapter.ts';
import { ColonyGame } from './game.ts';
import { createFrameworkHumanSide } from './human.ts';
import { CURRENT_RULES } from './human-side.ts';
import { type ComparisonSource, compareOrder, type StoreDifference } from './order-comparison.ts';

/** Synthetic first-edition arrival with its authored Left Hand role. No shelf reads or writes. */
async function retainedOpening(): Promise<CastChapter> {
  const castId = 'hf.cast.idris.well';
  const { actors } = JSON.parse(
    readFileSync(
      new URL('../../../../../packages/lab-client/test/legacy-capture.json', import.meta.url),
      'utf8',
    ),
  );
  const person = actors[castId];
  const engine = person.engine;
  person.id = 'idris';
  person.body.satiety = 0.43;
  const parent = await createPersona({
    format: 'hf-persona/1',
    castId,
    castRevision: canonicalCast(castId).revision,
    branchId: 'order-comparison-control',
    parentRevision: null,
    source: { game: 'lefthand', engine, build: 'synthetic', rules: 'portable-1' },
    transfer: projectPortablePerson({ castId, game: 'lefthand', engine, person, history: [] }),
    limitations: [],
  });
  return { version: 'site-cast/1', input: preparePersonaLife(parent, 0) };
}

it('repeats the actual HF village with retained people and agrees with dense minute observations', async () => {
  const cast = await retainedOpening();
  const make = () =>
    new ColonyGame(1, createFrameworkHumanSide, CURRENT_RULES, 'early-warning', structuredClone(cast));
  const original = make(),
    changed = make();
  for (const game of [original, changed]) {
    game.issue({ personId: 'yusuf', placeId: 'site' });
    game.advance(1);
    game.issue({
      personId: 'maryam',
      placeId: game === original ? 'kitchen' : 'well',
      insist: true,
      rush: true,
    });
  }
  let first: StoreDifference | null = null;
  for (let n = 1; n < 71; n++) {
    original.advance(1);
    changed.advance(1);
    const a = original.humanWorld.resources,
      b = changed.humanWorld.resources;
    if (!first && JSON.stringify(a) !== JSON.stringify(b))
      first = { minute: original.minute, original: { ...a }, alternative: { ...b } };
  }
  expect(first).toMatchObject({ minute: 55, original: { meals: 4 }, alternative: { meals: 0 } });
  const source: ComparisonSource = {
    day: 2,
    until: original.minute,
    seed: original.seed,
    log: original.log,
    cast: original.castChapter,
    original: original.storesThrough(original.minute),
  };
  const replay = vi.spyOn(ColonyGame, 'replay');
  try {
    const result = compareOrder(source, { index: 2, placeId: 'well' }, createFrameworkHumanSide);
    expect(replay).toHaveBeenCalledTimes(1);
    const game = replay.mock.results[0]?.value as ColonyGame;
    expect(game.castChapter?.input).toEqual(cast.input);
    expect(game.castChapter).toEqual(original.castChapter);
    expect(game.castChapter).not.toBe(source.cast);
    expect(game.log).toEqual(changed.log);
    expect(result.first).toEqual(first);
    expect(result.final.alternative).toEqual(changed.humanWorld.resources);
    expect(result.goals).toEqual(changed.goals().map(({ id, human }) => ({ id, human })));
  } finally {
    replay.mockRestore();
  }
}, 30_000);
