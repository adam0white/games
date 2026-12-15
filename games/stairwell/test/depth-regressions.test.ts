import { createHash } from 'node:crypto';
import { canonicalPersona } from '@adam0white/lab-client';
import { expect, test } from 'vitest';
import type { Place } from '../src/sim/building-types.ts';
import {
  actBuilding,
  advanceBuildingMinute,
  applyBuildingEvents,
  buildingEngine,
  buildingTransaction,
  completeBuildingTask,
  openBuilding,
} from '../src/sim/hf-game.ts';
import { askNewsBuilding, deliverBuildingClaim } from '../src/sim/hf-player-speech.ts';
import { beliefProbability } from '../src/sim/hf-readings.ts';
import { trustedStoryListenerBuilding } from '../src/sim/hf-stories.ts';
import type { BuildingEdition, BuildingWorld } from '../src/sim/hf-world.ts';
import { nativeNotebook, restoreNativeNotebook } from '../src/ui/native-notebook.ts';

const edition = 'stairwell@17';

test('Burak can discuss the fund after hearing consent on Saturday', () => {
  const world = openBuilding(7, edition);
  for (let i = 0; i < 30 && !trustedStoryListenerBuilding(world, 'burak'); i++) {
    buildingTransaction(world, (candidate) =>
      applyBuildingEvents(candidate, [
        {
          kind: 'social.received',
          payload: {
            person: 'burak',
            other: 'kapici',
            evidenceId: `fund-test:${i}`,
            event: { kind: 'gift', byMe: false, magnitude: 1 },
          },
        },
      ]),
    );
  }
  expect(trustedStoryListenerBuilding(world, 'burak')).toBe(true);
  // Hold the host at Saturday's available follow-up with the actual HF relationship.
  world.minute = 5 * 1440 + 17 * 60;
  world.k.at = 'door:burak';
  const burak = world.residents.find((entry) => entry.id === 'burak')!;
  burak.newsDay = 6;
  burak.where = 'home';
  world.boilerBroken = true;
  Object.assign(world.stories!.fund, { bookRead: true, consentPassed: true });
  buildingTransaction(world, (candidate) => askNewsBuilding(candidate, 'burak'));
  expect(world.stories!.fund.repairAt).toBe(5 * 1440 + 19 * 60);
});

test('repeated inventions do not erase a delivered water warning', () => {
  const world = openBuilding(7, edition);
  buildingTransaction(world, (candidate) => {
    deliverBuildingClaim(candidate, 'hacer', 'notice:water', true, 0.95, false);
    for (let i = 0; i < 40; i++) deliverBuildingClaim(candidate, 'hacer', 'burak:lazy', true, 0.95, true);
  });
  expect(world.residents.find((resident) => resident.id === 'hacer')?.told).toContainEqual({
    prop: 'notice:water',
    value: true,
    at: world.minute,
    lie: false,
  });
});

test('each crossword discovery starts after that paper is delivered', () => {
  const world = openBuilding(7, edition);
  const hacer = world.tasks.find((task) => task.kind === 'bread' && task.for === 'hacer')!;
  const sevim = world.tasks.find((task) => task.kind === 'bread' && task.for === 'sevim')!;
  hacer.carried = sevim.carried = true;
  actBuilding(world, { kind: 'prank', what: 'swap' });
  const before = beliefProbability(buildingEngine(world), 'hacer', 'sevim:nosy');
  for (let i = 0; i < 60; i++) advanceBuildingMinute(world);
  expect(beliefProbability(buildingEngine(world), 'hacer', 'sevim:nosy')).toBe(before);
  completeBuildingTask(world, hacer, true);
  expect(world.protocol.paperMixups).toEqual([{ at: world.minute + 60, reader: 'hacer', other: 'sevim' }]);
});

function deliverSwappedPaper(version: BuildingEdition): BuildingWorld {
  const world = openBuilding(7, version);
  function travel(to: Place) {
    actBuilding(world, { kind: 'go', to });
    expect(world.k.walk).not.toBeNull();
    while (world.k.walk) advanceBuildingMinute(world);
    expect(world.k.at).toBe(to);
  }
  travel('bakery');
  actBuilding(world, { kind: 'prank', what: 'swap' });
  travel('door:hacer');
  return world;
}

function expectSavedNotebookReplay(world: BuildingWorld, expectedHash: string): void {
  const restored = restoreNativeNotebook(JSON.parse(JSON.stringify(nativeNotebook(world)))).world;
  const restoredHash = createHash('sha256')
    .update(canonicalPersona(nativeNotebook(restored)))
    .digest('hex');
  expect(restoredHash).toBe(expectedHash);
}

// Canonical hashes of the complete saved notebooks produced by the recipe above.
// The @14–16 notebooks came from b640d10a before revised rules, and @17–19 from da9b7ac6.
test.each([
  ['stairwell@14', '80ff5f6c3af2a55cd8ddbf2cb7fcccd06169a1a21d2dc2c4ef0b574b0ac3dc69'],
  ['stairwell@15', 'eae83b8fccd94ad3ca2e952ecedbf51a4489c6402a36be4002ab7ad7fac1a387'],
  ['stairwell@16', 'ff570206b7c3b1fdfee2d6465e5b25dab8f88e70bf42150359f14df0fb42cfed'],
  ['stairwell@17', 'e3509438c74dae52447d5f9c820fb985f4ee7dabdf0b120c48e50e327e379c3c'],
  ['stairwell@18', '5d9a8665d5b4e88e85f88e6602dcae71fc5243ef8376a2f151e7e049d40143f0'],
  ['stairwell@19', '2aec67534ab3a35ab5688722689be8c396417c86d2564a98cd9a2e1b998a7344'],
] as const)('edition %s replays the saved crossword consequences', (version, expectedHash) => {
  const world = deliverSwappedPaper(version);
  while (world.minute < 500) advanceBuildingMinute(world);
  expectSavedNotebookReplay(world, expectedHash);
});

// Same source commits, with the game continued through the second midnight.
test.each([
  ['stairwell@14', 'Derya let him in', '2680a6553afd600d1583483818a24662a8538ee8402f8de8a3d0a4f325e91a88'],
  [
    'stairwell@17',
    'Derya was working, and nobody answered',
    'e48a4bc1b94ddf0e097f381b4fa743d79969bcde7fc9f5ece3d9343727295243',
  ],
] as const)(
  'edition %s replays the Tuesday night visitor through real page turns',
  (version, line, expectedHash) => {
    const world = deliverSwappedPaper(version);
    for (let day = 1; day <= 2; day++) {
      const night = (day - 1) * 1440 + 1260;
      while (world.minute < night) advanceBuildingMinute(world);
      expect(world.phase).toBe('night');
      actBuilding(world, { kind: 'next' });
    }
    const visitor = world.said.find((event) => event.at === 1440 + 1410 && event.kind === 'event');
    expect(visitor?.text).toContain(line);
    expectSavedNotebookReplay(world, expectedHash);
  },
);
