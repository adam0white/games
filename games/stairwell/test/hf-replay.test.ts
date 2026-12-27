import { readFileSync } from 'node:fs';
import { createPersona, initialPersonaLife, lifeAdmission, preparePersonaLife } from '@adam0white/lab-client';
import { expect, test } from 'vitest';
import { buildingSpec, OPENING, openingPerson } from '../src/sim/hf-authoring.ts';
import { currentDeparture, retainedOpening } from '../src/sim/hf-cast.ts';
import { actBuilding, advanceBuildingMinute, buildingEngine, openBuilding } from '../src/sim/hf-game.ts';
import { replayBuilding } from '../src/sim/hf-replay.ts';
import { BuildingRun } from '../src/sim/hf-run.ts';
import { BUILDING_EDITIONS, GAME_VERSION, WORK_START_VERSION } from '../src/sim/hf-world.ts';

test('complete outer replay reconstructs actual ordered routes and an active JSON continuation', () => {
  const world = openBuilding(7, WORK_START_VERSION);
  actBuilding(world, { kind: 'go', to: 'roof' });
  while (world.k.walk) advanceBuildingMinute(world);
  actBuilding(world, { kind: 'go', to: 'room' });
  advanceBuildingMinute(world);
  expect(world.k.walk).not.toBeNull();
  expect(world.inputs).toHaveLength(2);
  const checkpoint = buildingEngine(world).checkpoint();
  const rebuilt = replayBuilding(JSON.parse(JSON.stringify(checkpoint)));
  expect(buildingEngine(rebuilt).checkpoint()).toEqual(checkpoint);
  while (world.k.walk) {
    advanceBuildingMinute(world);
    advanceBuildingMinute(rebuilt);
  }
  expect(buildingEngine(rebuilt).checkpoint()).toEqual(buildingEngine(world).checkpoint());
});

test('retained opening authoring is reconstructed without substituting fresh people', async () => {
  const source = BuildingRun.open(buildingSpec(19), [openingPerson('hacer')], {});
  const departure = currentDeparture(source, 'hacer', []);
  const parent = await createPersona({
    format: 'hf-persona/1',
    castId: 'hf.cast.hacer.voice',
    castRevision: '1',
    branchId: 'outer-replay-control',
    parentRevision: null,
    source: {
      game: 'stairwell',
      engine: departure.transfer.portable.source.engine,
      build: 'public-control',
      rules: '14',
    },
    transfer: {
      ...departure.transfer,
      life: initialPersonaLife('hf.cast.hacer.voice', 'outer-replay-control', 0),
    },
    limitations: [],
  });
  const arrival = retainedOpening(parent, OPENING, openingPerson('hacer'));
  const life = preparePersonaLife(parent, 12 * 3600000);
  const world = openBuilding(7, GAME_VERSION, [arrival], [life]);
  expect(world.nativeLife).toEqual([life]);
  expect(world.lifeNotes?.hacer).toBe(lifeAdmission(life, 'stairwell').line);
  expect(world.residents.find((resident) => resident.id === 'hacer')?.until).toBe(480);
  const invalidLife = structuredClone(life);
  invalidLife.clockMs++;
  expect(() => openBuilding(7, GAME_VERSION, [arrival], [invalidLife])).toThrow();
  actBuilding(world, { kind: 'go', to: 'landing:0' });
  advanceBuildingMinute(world);
  const checkpoint = buildingEngine(world).checkpoint();
  expect(checkpoint.arrivals.map((person) => person.id)).toEqual(['hacer']);
  const rebuilt = replayBuilding(JSON.parse(JSON.stringify(checkpoint)));
  expect(buildingEngine(rebuilt).checkpoint()).toEqual(checkpoint);
});

// Captured with published client 0.5.21 and the Hawaiian collator on Node 26.
// The synthetic branch and clock match the release's peer-order control.
test('replays a saved Hawaiian peer order without changing the record or accepting it as a new projection', async () => {
  const source = BuildingRun.open(buildingSpec(19), [openingPerson('sevim')], {});
  const departure = currentDeparture(source, 'sevim', []);
  const { portable } = departure.transfer;
  const parent = await createPersona({
    format: 'hf-persona/1',
    castId: portable.castId,
    castRevision: portable.castRevision,
    branchId: 'peer-order',
    parentRevision: null,
    source: { game: 'stairwell', engine: portable.source.engine, build: 'public-control', rules: '14' },
    transfer: { ...departure.transfer, life: initialPersonaLife(portable.castId, 'peer-order', 0) },
    limitations: [],
  });
  const arrival = retainedOpening(parent, OPENING, openingPerson('sevim'));
  const { life, clockMs } = JSON.parse(
    readFileSync(new URL('./fixtures/peer-order-0521-haw.json', import.meta.url), 'utf8'),
  );
  const saved = { parent, life, clockMs };
  const current = preparePersonaLife(parent, clockMs);
  expect(current.peerOrder).toBe('cast-id/2');
  expect(current.life.notices).not.toEqual(saved.life.notices);
  expect(() => openBuilding(7, GAME_VERSION, [arrival], [{ ...saved, peerOrder: 'cast-id/2' }])).toThrow(
    /pinned time/,
  );
  for (const input of [saved, current]) {
    const before = structuredClone(input);
    const world = openBuilding(7, GAME_VERSION, [arrival], [input]);
    actBuilding(world, { kind: 'go', to: 'landing:0' });
    advanceBuildingMinute(world);
    const archive = buildingEngine(world).checkpoint();
    const restored = replayBuilding(JSON.parse(JSON.stringify(archive)));
    expect(restored.nativeLife).toEqual([before]);
    expect(buildingEngine(restored).checkpoint()).toEqual(archive);
    expect(input).toEqual(before);
  }
});

test('valid HF recovery cannot conceal changed host consequences or a missing outer action', () => {
  const world = openBuilding(7);
  actBuilding(world, { kind: 'go', to: 'roof' });
  advanceBuildingMinute(world);
  const checkpoint = buildingEngine(world).checkpoint();
  const changedHost = structuredClone(checkpoint);
  changedHost.world.k.money++;
  expect(() => replayBuilding(changedHost)).toThrow(/Keep the file/);
  const missingAction = structuredClone(checkpoint);
  missingAction.world.inputs = [];
  missingAction.world.applied = 0;
  expect(() => replayBuilding(missingAction)).toThrow(/Keep the file/);
  expect(buildingEngine(world).checkpoint()).toEqual(checkpoint);
});

test('an unsupported recorded command refuses without changing the source checkpoint', () => {
  const checkpoint = buildingEngine(openBuilding(7)).checkpoint();
  checkpoint.world.inputs.push({ kind: 'cast-pause', who: 'hacer', at: checkpoint.world.minute });
  checkpoint.world.applied++;
  const before = structuredClone(checkpoint);
  expect(() => replayBuilding(checkpoint)).toThrow(/Keep the file/);
  expect(checkpoint).toEqual(before);
});

const accepts = (checkpoint: unknown) => {
  try {
    replayBuilding(structuredClone(checkpoint));
    return true;
  } catch (error) {
    expect((error as Error).message).toMatch(/Keep the file/);
    return false;
  }
};

test('a replay reports progress, and refuses a file that was changed', () => {
  const world = openBuilding(7);
  actBuilding(world, { kind: 'go', to: 'bakery' });
  while (world.minute < 460) advanceBuildingMinute(world);
  actBuilding(world, { kind: 'go', to: 'room' });
  while (world.minute < 480) advanceBuildingMinute(world);
  const checkpoint = JSON.parse(JSON.stringify(buildingEngine(world).checkpoint()));

  const progress: number[] = [];
  const opened = replayBuilding(structuredClone(checkpoint), (done) => progress.push(done));
  expect(buildingEngine(opened).checkpoint()).toEqual(checkpoint);
  expect(progress).toEqual([...progress].sort((a, b) => a - b));
  expect(progress.at(-1)).toBe(1);

  type Save = typeof checkpoint;
  const damage: Record<string, (save: Save) => void> = {
    'host money': (save) => save.world.k.money++,
    'host minute': (save) => save.world.minute++,
    'a dropped command': (save) => {
      save.world.inputs.pop();
      save.world.applied--;
    },
    'a changed command': (save) => {
      save.world.inputs[0].to = 'roof';
    },
    'a changed seed': (save) => save.world.seed++,
    'the result': (save) => {
      save.run = '0'.repeat(64);
    },
    'the HF version': (save) => {
      save.engine.build = '0'.repeat(64);
    },
    'an invented arrival': (save) => save.arrivals.push({ id: 'hacer' }),
    'a missing result': (save) => delete save.run,
    'an extra field': (save) => {
      save.extra = true;
    },
  };
  for (const [name, change] of Object.entries(damage)) {
    const save = structuredClone(checkpoint);
    change(save);
    expect(save, name).not.toEqual(checkpoint);
    expect(accepts(save), name).toBe(false);
    expect(accepts(save), `one replay: ${name}`).toBe(false);
  }
});

test.each(BUILDING_EDITIONS)('%s replays to the same state', (edition) => {
  const world = openBuilding(11, edition);
  actBuilding(world, { kind: 'go', to: 'bakery' });
  while (world.minute < 450) advanceBuildingMinute(world);
  const checkpoint = JSON.parse(JSON.stringify(buildingEngine(world).checkpoint()));
  expect(buildingEngine(replayBuilding(structuredClone(checkpoint))).checkpoint()).toEqual(checkpoint);
});
