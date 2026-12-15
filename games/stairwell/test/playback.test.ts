import { expect, test } from 'vitest';
import { actBuilding, openBuilding } from '../src/sim/hf-game.ts';
import { canWait, playback, untilSomethingHappens } from '../src/ui/playback.ts';

test('Automatic gives orders extra time and keeps travel brisk', () => {
  const world = openBuilding(11);
  expect(playback(world, false, false).rate).toBe(2);
  expect(canWait(world, false)).toBe(true);
  actBuilding(world, { kind: 'go', to: 'bakery' });
  expect(playback(world, false, false).rate).toBe(6);
  expect(playback(world, false, true).rate).toBe(0);
  expect(playback(world, true, false).rate).toBe(0);
});
test('month reading and conversation pause the clock too', () => {
  const world = openBuilding(11, 'stairwell@15');
  expect(playback(world, false, true)).toEqual({ rate: 0, reason: 'You are reading. Time is paused.' });
  expect(playback(world, true, false)).toEqual({ rate: 0, reason: 'You are talking. Time is paused.' });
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
