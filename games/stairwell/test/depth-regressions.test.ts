import { expect, test } from 'vitest';
import {
  actBuilding,
  advanceBuildingMinute,
  applyBuildingEvents,
  buildingEngine,
  buildingTransaction,
  completeBuildingTask,
  nightVisitorLine,
  openBuilding,
} from '../src/sim/hf-game.ts';
import { askNewsBuilding, deliverBuildingClaim } from '../src/sim/hf-player-speech.ts';
import { beliefProbability } from '../src/sim/hf-readings.ts';
import { trustedStoryListenerBuilding } from '../src/sim/hf-stories.ts';

const edition = 'stairwell@17';

test('the late visitor does not enter an empty flat during Derya’s shift', () => {
  const world = openBuilding(7, edition);
  expect(buildingEngine(world).active.some((a) => a.offer.id === 'derya-night-work')).toBe(true);
  expect(nightVisitorLine(world, 2)).toContain('nobody answered');
  expect(nightVisitorLine(openBuilding(7, 'stairwell@14'), 2)).toContain('Derya let him in');
});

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

test.each([
  'stairwell@14',
  'stairwell@15',
  'stairwell@16',
  'stairwell@17',
  'stairwell@18',
  'stairwell@19',
] as const)('edition %s keeps its full checkpoint through a native notebook replay', async (version) => {
  const { nativeNotebook, restoreNativeNotebook } = await import('../src/ui/native-notebook.ts');
  const world = openBuilding(7, version);
  actBuilding(world, { kind: 'go', to: 'bakery' });
  advanceBuildingMinute(world);
  const packet = nativeNotebook(world);
  const restored = restoreNativeNotebook(JSON.parse(JSON.stringify(packet))).world;
  expect(buildingEngine(restored).checkpoint()).toEqual(packet.engine);
});
