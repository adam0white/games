import { replay } from '@adam0white/human-framework';
import { createPersona, initialPersonaLife, lifeAdmission, preparePersonaLife } from '@adam0white/lab-client';
import { expect, test } from 'vitest';
import { buildingSpec, OPENING, openingPerson } from '../src/sim/hf-authoring.ts';
import { currentDeparture, retainedOpening } from '../src/sim/hf-cast.ts';
import { actBuilding, advanceBuildingMinute, buildingEngine, openBuilding } from '../src/sim/hf-game.ts';
import { replayBuilding, resumeBuilding } from '../src/sim/hf-replay.ts';
import { admitted, BuildingRun } from '../src/sim/hf-run.ts';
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
  const archive = buildingEngine(rebuilt).checkpoint().archive;
  expect(admitted(replay(archive)).fullHash).toBe(archive.hashes.full);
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
  expect(checkpoint.archive.initial.people.find((person) => person.id === 'hacer')?.portable).toBeDefined();
  const rebuilt = replayBuilding(JSON.parse(JSON.stringify(checkpoint)));
  expect(buildingEngine(rebuilt).checkpoint()).toEqual(checkpoint);
  const progress: (number | null)[] = [];
  const resumed = resumeBuilding(JSON.parse(JSON.stringify(checkpoint)), (done) => progress.push(done));
  expect(buildingEngine(resumed).checkpoint()).toEqual(checkpoint);
  expect(progress).not.toContain(null);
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

const accepts = (open: (checkpoint: unknown) => unknown, checkpoint: unknown) => {
  try {
    open(structuredClone(checkpoint));
    return true;
  } catch (error) {
    expect((error as Error).message).toMatch(/Keep the file/);
    return false;
  }
};

test('one replay opens the same save as the complete check and refuses the same damage', () => {
  const world = openBuilding(7);
  actBuilding(world, { kind: 'go', to: 'bakery' });
  while (world.minute < 460) advanceBuildingMinute(world);
  actBuilding(world, { kind: 'go', to: 'room' });
  while (world.minute < 480) advanceBuildingMinute(world);
  const checkpoint = JSON.parse(JSON.stringify(buildingEngine(world).checkpoint()));

  const progress: (number | null)[] = [];
  const opened = resumeBuilding(structuredClone(checkpoint), (done) => progress.push(done));
  expect(buildingEngine(opened).checkpoint()).toEqual(checkpoint);
  // Null would mean that the single replay gave up and the complete check ran.
  expect(progress).not.toContain(null);
  expect(progress).toEqual([...progress].sort((a, b) => Number(a) - Number(b)));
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
    'a person now': (save) => save.archive.current.people.hacer.life.bornAt--,
    'a person at the opening': (save) => {
      save.archive.initial.people[0].id = 'someone';
    },
    'the recorded history': (save) => {
      const text = JSON.stringify(save.archive.history);
      save.archive.history = JSON.parse(text.replace('receipt:', 'receipx:'));
    },
    'a hash': (save) => {
      save.archive.hashes.full = '0'.repeat(64);
    },
    'the engine name': (save) => {
      save.archive.engine.build = '0'.repeat(64);
    },
    'a missing archive': (save) => delete save.archive,
    'an extra field': (save) => {
      save.extra = true;
    },
  };
  for (const [name, change] of Object.entries(damage)) {
    const save = structuredClone(checkpoint);
    change(save);
    expect(save, name).not.toEqual(checkpoint);
    expect(accepts(replayBuilding, save), `complete check: ${name}`).toBe(false);
    expect(accepts(resumeBuilding, save), `one replay: ${name}`).toBe(false);
  }
});

test.each(BUILDING_EDITIONS)(
  '%s opens with one replay to the same state as the complete check',
  (edition) => {
    const world = openBuilding(11, edition);
    actBuilding(world, { kind: 'go', to: 'bakery' });
    while (world.minute < 450) advanceBuildingMinute(world);
    const checkpoint = JSON.parse(JSON.stringify(buildingEngine(world).checkpoint()));
    const progress: (number | null)[] = [];
    const resumed = resumeBuilding(structuredClone(checkpoint), (done) => progress.push(done));
    const complete = replayBuilding(structuredClone(checkpoint));
    expect(progress).not.toContain(null);
    expect(buildingEngine(resumed).checkpoint()).toEqual(buildingEngine(complete).checkpoint());
    expect(buildingEngine(resumed).checkpoint()).toEqual(checkpoint);
  },
);
