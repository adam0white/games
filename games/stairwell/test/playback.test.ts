import { expect, test } from 'vitest';
import { actBuilding, advanceBuildingMinute, openBuilding } from '../src/sim/hf-game.ts';
import { MONTH_VERSION, WORK_START_VERSION } from '../src/sim/hf-world.ts';
import { canWait, playback, untilSomethingHappens } from '../src/ui/playback.ts';

test('Automatic gives orders extra time and keeps travel brisk', () => {
  const world = openBuilding(11);
  expect(playback(world, false, false, null, true).rate).toBe(2);
  expect(canWait(world, false)).toBe(true);
  actBuilding(world, { kind: 'go', to: 'bakery' });
  expect(playback(world, false, false).rate).toBe(6);
  expect(playback(world, false, true).rate).toBe(0);
  expect(playback(world, true, false).rate).toBe(0);
});
test.each([MONTH_VERSION, WORK_START_VERSION] as const)(
  '%s pauses during Orders and conversations',
  (edition) => {
    const world = openBuilding(11, edition);
    expect(playback(world, false, true).rate).toBe(0);
    expect(playback(world, true, false).rate).toBe(0);
  },
);

test('Skip stops before night', () => {
  const world = openBuilding(11);
  world.minute = 1259;
  world.tasks = [];
  expect(canWait(world, false)).toBe(true);
  expect(untilSomethingHappens(world)).toBe(0);
});

test('Fast keeps its selected rate with open orders and Skip remains available', () => {
  const world = openBuilding(11);
  expect(playback(world, false, false, 12).rate).toBe(12);
  expect(canWait(world, false)).toBe(true);
});

test('Skip stops with enough time to finish an open job and holds an open conversation', () => {
  const world = openBuilding(7);
  world.tasks = [
    {
      id: 1,
      kind: 'job',
      for: 'burak',
      label: 'test job',
      place: 'room',
      work: 8,
      from: world.minute,
      by: world.minute + 11,
    },
  ];
  expect(untilSomethingHappens(world)).toBe(3);
  expect(world.minute + 8).toBe(world.tasks[0]?.by);
  expect(untilSomethingHappens(world)).toBe(0);
  expect(canWait(world, true)).toBe(false);
});

test('Skip stops as soon as the selected door becomes a conversation', () => {
  const world = openBuilding(7);
  actBuilding(world, { kind: 'go', to: 'door:hacer' });
  const arrival = world.k.walk!.at1;
  untilSomethingHappens(world);
  expect(world.minute).toBe(arrival);
  expect(world.k.at).toBe('door:hacer');
});

test('one jump at Burak’s door reaches his return and actually hands over the parcel', () => {
  const world = openBuilding(8);
  const parcel = world.tasks.find((task) => task.kind === 'parcel' && task.for === 'burak')!;
  while (world.minute < parcel.from) advanceBuildingMinute(world);
  actBuilding(world, { kind: 'go', to: 'room' });
  actBuilding(world, { kind: 'go', to: 'door:burak' });
  while (world.k.walk || world.k.busyTask !== null) advanceBuildingMinute(world);
  expect(parcel.carried).toBe(true);
  expect(parcel.done).toBeUndefined();
  expect(world.residents.find((resident) => resident.id === 'burak')?.where).toBe('work');
  const before = world.minute;

  untilSomethingHappens(world, parcel.id);

  expect(world.minute - before).toBeGreaterThan(300);
  expect(world.residents.find((resident) => resident.id === 'burak')?.where).toBe('home');
  expect(parcel.done).toBe(world.minute);
  expect(parcel.hook).toBe(false);
});
