import { expect, test } from 'vitest';
import { actBuilding, advanceBuildingMinute, openBuilding } from '../src/sim/hf-game.ts';
import { canWait, playback, untilSomethingHappens } from '../src/ui/playback.ts';

test('Automatic gives orders extra time and keeps travel brisk', () => {
  const world = openBuilding(11, 'stairwell@17');
  expect(playback(world, false, false).rate).toBe(2);
  expect(canWait(world, false)).toBe(true);
  actBuilding(world, { kind: 'go', to: 'bakery' });
  expect(playback(world, false, false).rate).toBe(6);
  expect(playback(world, false, true).rate).toBe(0);
  expect(playback(world, true, false).rate).toBe(0);
});
test.each(['stairwell@15', 'stairwell@16'] as const)(
  '%s advances six minutes in ten seconds of reading Orders or talking',
  (edition) => {
    const world = openBuilding(11, edition);
    expect(playback(world, false, true).rate * 10).toBe(6);
    expect(playback(world, true, false).rate * 10).toBe(6);
  },
);

test.each(['stairwell@18', 'stairwell@19'] as const)(
  '%s pauses during Orders and conversations',
  (edition) => {
    const world = openBuilding(11, edition);
    expect(playback(world, false, true).rate).toBe(0);
    expect(playback(world, true, false).rate).toBe(0);
  },
);

test('stairwell@14 retains the slow orders clock and allows Skip only when idle with no orders', () => {
  const world = openBuilding(11, 'stairwell@14');
  expect(playback(world, false, false).rate).toBe(0.6);
  expect(playback(world, false, false, 12).rate).toBe(0.6);
  expect(canWait(world, false)).toBe(false);
  for (const task of world.tasks) if (task.from <= world.minute) task.done = world.minute;
  expect(playback(world, false, false).rate).toBe(6);
  expect(canWait(world, false)).toBe(true);
  expect(canWait(world, false, true)).toBe(false);
  actBuilding(world, { kind: 'go', to: 'bakery' });
  expect(canWait(world, false)).toBe(false);
});

test('stairwell@14 Skip can still end the day while stairwell@17 stops before night', () => {
  const old = openBuilding(11, 'stairwell@14');
  const revised = openBuilding(11, 'stairwell@17');
  for (const world of [old, revised]) {
    world.minute = 1259;
    world.tasks = [];
    expect(canWait(world, false)).toBe(true);
  }
  expect(untilSomethingHappens(revised)).toBe(0);
  expect(untilSomethingHappens(old)).toBe(1);
  expect(old.phase).toBe('night');
});

test('Fast keeps its selected rate with open orders and Skip remains available', () => {
  const world = openBuilding(11, 'stairwell@17');
  expect(playback(world, false, false, 12).rate).toBe(12);
  expect(canWait(world, false)).toBe(true);
});

test('Skip stops with enough time to finish an open job and holds an open conversation', () => {
  const world = openBuilding(7, 'stairwell@17');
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
  const world = openBuilding(7, 'stairwell@17');
  actBuilding(world, { kind: 'go', to: 'door:hacer' });
  const arrival = world.k.walk!.at1;
  untilSomethingHappens(world);
  expect(world.minute).toBe(arrival);
  expect(world.k.at).toBe('door:hacer');
});

test('one jump at Burak’s door reaches his return and actually hands over the parcel', () => {
  const world = openBuilding(8, 'stairwell@17');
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
