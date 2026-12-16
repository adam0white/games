import { expect, test } from 'vitest';
import {
  actBuilding,
  advanceBuildingMinute,
  applyBuildingEvents,
  buildingEngine,
  buildingTransaction,
  completeBuildingTask,
  openBuilding,
  restoreBuilding,
} from '../src/sim/hf-game.ts';
import { askNewsBuilding, deliverBuildingClaim } from '../src/sim/hf-player-speech.ts';
import { beliefProbability } from '../src/sim/hf-readings.ts';
import { trustedStoryListenerBuilding } from '../src/sim/hf-stories.ts';

test('Burak can discuss the fund after hearing consent on Saturday', () => {
  const world = openBuilding(7);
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
  const world = openBuilding(7);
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
  const world = openBuilding(7);
  const hacer = world.tasks.find((task) => task.kind === 'bread' && task.for === 'hacer')!;
  const sevim = world.tasks.find((task) => task.kind === 'bread' && task.for === 'sevim')!;
  hacer.carried = sevim.carried = true;
  // At the bakery nobody from the building sees it.
  world.k.at = 'bakery';
  actBuilding(world, { kind: 'prank', what: 'swap' });
  const before = beliefProbability(buildingEngine(world), 'hacer', 'sevim:nosy');
  for (let i = 0; i < 60; i++) advanceBuildingMinute(world);
  expect(beliefProbability(buildingEngine(world), 'hacer', 'sevim:nosy')).toBe(before);
  completeBuildingTask(world, hacer, true);
  expect(world.protocol.paperMixups).toEqual([{ at: world.minute + 60, reader: 'hacer', other: 'sevim' }]);
  // The discovery comes at its time, in this building and in one opened from a save.
  const restored = restoreBuilding(buildingEngine(world).state());
  for (const each of [world, restored]) {
    const belief = () => beliefProbability(buildingEngine(each), 'hacer', 'sevim:nosy');
    const untouched = belief();
    for (let i = 0; i < 59; i++) advanceBuildingMinute(each);
    expect(belief()).toBe(untouched);
    advanceBuildingMinute(each);
    expect(belief()).toBeGreaterThan(untouched);
  }
  expect(buildingEngine(restored).checkpoint()).toEqual(buildingEngine(world).checkpoint());
});
