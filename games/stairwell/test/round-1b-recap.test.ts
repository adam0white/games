import { expect, test } from 'vitest';
import type { Task } from '../src/sim/building-types.ts';
import {
  actBuilding,
  advanceBuildingMinute,
  completeBuildingTask,
  openBuilding,
} from '../src/sim/hf-game.ts';
import { reportBuilding } from '../src/sim/hf-world.ts';
import { readOf } from '../src/ui/native-reads.ts';
import { orderOutcome, workCounts } from '../src/ui/plain-guidance.ts';
import { nightRecap } from '../src/ui/recap.ts';

test('a resident’s work record is visible even when her private feelings and trust are unobserved', () => {
  const world = openBuilding(7);
  const bread = world.tasks.find((task) => task.kind === 'bread' && task.for === 'hacer')!;
  expect(readOf(world, 'hacer').warmth).toContain("don't know");
  completeBuildingTask(world, bread, false);
  expect(readOf(world, 'hacer').warmth).toBe('You completed 1 job on time for Hacer this week.');
  expect(readOf(world, 'hacer').word).toContain('trust');
});

test('the recap and the squares both count a forwarded parcel and completed bins on time', () => {
  const world = openBuilding(7);
  const parcel: Task = {
    id: world.nextTask++,
    kind: 'parcel',
    for: 'burak',
    label: 'a parcel',
    place: 'door:burak',
    from: world.minute,
    by: world.minute + 120,
    carried: true,
  };
  world.tasks.push(parcel);
  world.k.at = 'door:hacer';
  actBuilding(world, { kind: 'misdeliver', who: 'hacer', task: parcel.id });
  for (let minute = 0; minute < 60; minute++) advanceBuildingMinute(world);
  const bins = world.tasks.find((task) => task.kind === 'bins')!;
  completeBuildingTask(world, bins, false, bins.by - 1);
  const filled = world.tasks.filter((task) => orderOutcome(task) === 'done');
  expect(filled.map((task) => task.kind)).toEqual(['bins', 'parcel']);
  expect(workCounts(world, 1).done).toBe(filled.length);
});

test('the recap leads with the strongest consequence and keeps both residents and tomorrow’s work visible', () => {
  const world = openBuilding(7);
  world.phase = 'night';
  world.minute = 1260;
  const [first, second] = world.residents;
  const report = reportBuilding(world);
  if (!first || !second) throw Error('Missing recap fixture');
  report.consequences = [
    { summary: 'The gate was left open.', weight: 1, sore: first.id },
    {
      summary: 'The repairer cancelled.',
      weight: 4,
      pleased: first.id,
      sore: second.id,
      owed: 'Book a new visit.',
    },
  ];
  world.said.push({
    who: second.id,
    kind: 'voice',
    at: 1240,
    text: 'You have already heard these stories today.',
  });
  const recap = nightRecap(world);
  expect(recap).toEqual({
    lead: 'The repairer cancelled.',
    // The first was helped and has a complaint on the same day. The complaint is what the player needs to see.
    pleased: [],
    sore: [expect.any(String), expect.any(String)],
    reasons: ['The repairer cancelled.', 'The gate was left open.'],
    owed: ['Book a new visit.', 'Collect bread at 07:00.'],
    other: ['The gate was left open.'],
  });
  expect(new Set(recap.sore).size).toBe(2);
});

test('a resident who tipped and was then let down is listed once, as sore', () => {
  const world = openBuilding(7);
  world.phase = 'night';
  world.minute = 1260;
  const report = reportBuilding(world);
  report.consequences = [{ summary: 'The van left.', weight: 3, pleased: 'burak', sore: 'sevim' }];
  world.said.push({ who: 'sevim', kind: 'voice', at: 600, text: 'Thank you. (₺10)' });
  expect(nightRecap(world)).toMatchObject({ pleased: ['Burak'], sore: ['Sevim'] });
});
