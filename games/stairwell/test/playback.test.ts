import { expect, test } from 'vitest';
import { actBuilding, advanceBuildingMinute, openBuilding } from '../src/sim/hf-game.ts';
import { activeContestedSituation } from '../src/sim/hf-situations.ts';
import { clockOf } from '../src/sim/hf-view.ts';
import { MONTH_VERSION, WORK_START_VERSION } from '../src/sim/hf-world.ts';
import { recommendedOrder } from '../src/ui/order-rows.ts';
import { backAt, canWait, dueJob, playback, SPEEDS, untilSomethingHappens } from '../src/ui/playback.ts';

test('Automatic waits for a player who stands free, with or without orders, and keeps travel brisk', () => {
  const world = openBuilding(11);
  // Nobody should watch an empty clock, so time moves only with a trip, work, Skip or Resume.
  const idle = openBuilding(11);
  idle.tasks = [];
  expect(playback(world, false, false).rate).toBe(0);
  expect(playback(idle, false, false).rate).toBe(0);
  expect(playback(world, false, false, null, true).rate).toBe(3);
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

test('the speeds are in the order of their names, and Automatic is never slower than Slow', () => {
  const rate = (name: string) => SPEEDS.find(([speed]) => speed === name)?.[1] ?? 0;
  expect(rate('Slow')).toBeLessThan(rate('Steady'));
  expect(rate('Steady')).toBeLessThan(rate('Fast'));
  const waiting = openBuilding(11);
  const walking = openBuilding(11);
  actBuilding(walking, { kind: 'go', to: 'bakery' });
  const idle = openBuilding(11);
  idle.tasks = [];
  for (const world of [waiting, walking, idle]) {
    const automatic = playback(world, false, false, null, true).rate;
    expect(automatic).toBeGreaterThan(rate('Slow'));
    expect(automatic).toBeLessThanOrEqual(rate('Fast'));
  }
});

test('Skip stops before night', () => {
  const world = openBuilding(11);
  world.minute = 1259;
  world.tasks = [];
  expect(canWait(world, false)).toBe(true);
  expect(untilSomethingHappens(world)).toEqual({ minutes: 0, reason: 'The day ends at 21:00.' });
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
      by: world.minute + 31,
    },
  ];
  expect(untilSomethingHappens(world)).toEqual({
    minutes: 13,
    reason: 'Start by 07:23 for Burak’s job, due at 07:31.',
  });
  // Ten minutes are left to read, to choose and to begin.
  expect(world.minute + 8 + 10).toBe(world.tasks[0]?.by);
  expect(dueJob(world)?.id).toBe(1);
  expect(untilSomethingHappens(world).minutes).toBe(0);
  expect(canWait(world, true)).toBe(false);
});

test('Skip stops as soon as the selected door becomes a conversation', () => {
  const world = openBuilding(7);
  actBuilding(world, { kind: 'go', to: 'door:hacer' });
  const arrival = world.k.walk!.at1;
  expect(untilSomethingHappens(world).reason).toBe('You have arrived.');
  expect(world.minute).toBe(arrival);
  expect(world.k.at).toBe('door:hacer');
});

test('a known shift defers even the first parcel trip but leaves other work and the door wait available', () => {
  const world = openBuilding(8);
  const parcel = world.tasks.find((task) => task.kind === 'parcel' && task.for === 'burak')!;
  while (world.minute < parcel.from) advanceBuildingMinute(world);
  expect(backAt(world, parcel.for)).toBe(18 * 60 + 15);
  expect(recommendedOrder(world, [parcel])).toBeUndefined();
  actBuilding(world, { kind: 'go', to: 'room' });
  expect(parcel.carried).toBe(true);
  expect(parcel.tried).toBeUndefined();
  const other = world.tasks.find((task) => task.kind === 'bread')!;
  expect(recommendedOrder(world, [parcel, other])).toBe(other);
  expect(recommendedOrder(world, [parcel])).toBeUndefined();
  // A departure warning must not select the deferred trip over the main recommendation.
  world.tasks = [parcel];
  parcel.by = 18 * 60 + 15;
  while (world.minute < parcel.by - 10) advanceBuildingMinute(world);
  expect(backAt(world, parcel.for)).toBe(parcel.by);
  expect(dueJob(world)).toBeUndefined();
  world.k.at = parcel.place;
  expect(recommendedOrder(world, [parcel])).toBe(parcel);
  world.k.at = 'room';
  world.residents.find((resident) => resident.id === parcel.for)!.where = 'home';
  expect(recommendedOrder(world, [parcel])).toBe(parcel);
  expect(dueJob(world)).toBe(parcel);
});

test('Skip recommends an untried parcel when the recipient returns after the deadline', () => {
  const world = openBuilding(10);
  const parcel = world.tasks.find((task) => task.kind === 'parcel' && task.for === 'derya')!;
  while (world.minute < 19 * 60 + 35) advanceBuildingMinute(world);
  expect(untilSomethingHappens(world).reason).toContain('Leave by 19:57 for Derya’s parcel');
  expect(world.minute).toBe(19 * 60 + 47);
  expect(backAt(world, parcel.for)).toBeGreaterThan(parcel.by);
  expect(dueJob(world)).toBe(parcel);
  expect(recommendedOrder(world, [parcel])).toBe(parcel);
});

test('Skip announces a parcel recipient who joins the idle caretaker on the step', () => {
  const world = openBuilding(10);
  actBuilding(world, { kind: 'go', to: 'step' });
  while (world.minute < 929) advanceBuildingMinute(world);
  expect(untilSomethingHappens(world)).toEqual({ minutes: 1, reason: 'Derya is here.' });
});

test('Skip stops when a parcel recipient wakes, even before pickup and when they go outside', () => {
  const world = openBuilding(10);
  const parcel = world.tasks.find((task) => task.kind === 'parcel' && task.for === 'derya')!;
  while (world.minute < 929) advanceBuildingMinute(world);
  world.tasks = [parcel];
  expect(backAt(world, parcel.for)).toBe(930);
  const skipped = untilSomethingHappens(world);
  expect(world.minute).toBe(930);
  expect(skipped.reason).toContain('step');
});

test('waiting at Burak’s door warns before each due time and hands over the parcel on his return', () => {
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

  const reasons: string[] = [];
  let warned = false;
  while (parcel.done === undefined && reasons.length < 30) {
    const open = world.tasks.filter((task) => task.done === undefined && task.by > world.minute);
    const from = world.minute;
    const skipped = untilSomethingHappens(world, parcel.id, warned);
    expect(skipped.minutes).toBe(world.minute - from);
    // A press never carries an order past its due time, unless the player was told one minute before.
    // The parcel itself was tried in time, so its own hour no longer matters.
    for (const task of open)
      if (world.minute >= task.by && task.id !== parcel.id) expect(from).toBe(task.by - 1);
    reasons.push(skipped.reason);
    warned = true;
  }
  expect(reasons.length).toBeGreaterThan(1);
  expect(reasons.at(-1)).toBe('Burak is back.');

  expect(world.minute - before).toBeGreaterThan(300);
  expect(world.residents.find((resident) => resident.id === 'burak')?.where).toBe('home');
  expect(parcel.done).toBe(world.minute);
  expect(parcel.hook).toBe(false);
});

test('a parcel brought in time to a closed door is never late, and comes back as an order the next day', () => {
  const world = openBuilding(8);
  const parcel = world.tasks.find((task) => task.kind === 'parcel' && task.for === 'burak')!;
  while (world.minute < parcel.from) advanceBuildingMinute(world);
  actBuilding(world, { kind: 'go', to: 'room' });
  actBuilding(world, { kind: 'go', to: 'door:burak' });
  while (world.k.walk || world.k.busyTask !== null) advanceBuildingMinute(world);
  expect(parcel.tried).toBeLessThanOrEqual(world.minute);
  parcel.by = world.minute + 10;
  world.tasks = [parcel];
  expect(untilSomethingHappens(world, parcel.id).reason).not.toContain('is due at');
  // He comes home to nobody: the caretaker has left the door.
  world.k.at = 'room';
  while (world.phase === 'day') advanceBuildingMinute(world);
  expect(parcel.done).toBeUndefined();
  expect(parcel.from).toBeGreaterThan(1440);
  expect(
    world.residents.find(({ id }) => id === 'burak')?.memories?.some((m) => m.kind === 'missed') ?? false,
  ).toBe(false);
  expect(world.said.some((line) => line.text.includes('It is on tomorrow’s list'))).toBe(true);
});

test('Skip stops before two residents give up waiting for an answer', () => {
  const world = openBuilding(453);
  while (!activeContestedSituation(world))
    if (world.phase === 'day') advanceBuildingMinute(world);
    else actBuilding(world, { kind: 'next' });
  const closes = activeContestedSituation(world)!.closesAt;
  world.tasks = [];
  let reason = '';
  for (let i = 0; i < 40 && world.minute < closes - 1; i++) ({ reason } = untilSomethingHappens(world));
  expect(world.minute).toBe(closes - 1);
  expect(reason).toBe(`Two residents still wait for your answer, until ${clockOf(closes)}.`);
  expect(activeContestedSituation(world)).toBeDefined();
});

test('Skip during a walk to a door does not say to leave for that door', () => {
  const world = openBuilding(7);
  const task = world.tasks.find((task) => task.kind === 'bread' && task.for === 'hacer')!;
  task.carried = true;
  world.tasks = [task];
  actBuilding(world, { kind: 'go', to: task.place });
  task.by = world.k.walk!.at1 + 5;
  expect(untilSomethingHappens(world).reason).toBe('You have arrived.');
});
