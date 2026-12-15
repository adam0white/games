import { expect, test } from 'vitest';
import type { Task } from '../src/sim/building-types.ts';
import {
  actBuilding,
  advanceBuildingMinute,
  completeBuildingTask,
  openBuilding,
} from '../src/sim/hf-game.ts';
import { planDay, reportBuilding } from '../src/sim/hf-world.ts';
import { readOf } from '../src/ui/native-reads.ts';
import { orderOutcome, workCounts } from '../src/ui/plain-guidance.ts';
import { nightlyConsequences, nightRecap, sundayVoteReason } from '../src/ui/recap.ts';

test('a resident’s work record is visible even when her private feelings and trust are unobserved', () => {
  const world = openBuilding(7, 'stairwell@17');
  const bread = world.tasks.find((task) => task.kind === 'bread' && task.for === 'hacer')!;
  expect(readOf(world, 'hacer').warmth).toContain("don't know");
  completeBuildingTask(world, bread, false);
  expect(readOf(world, 'hacer').warmth).toBe('You completed 1 job on time for Hacer this week.');
  expect(readOf(world, 'hacer').word).toContain('trust');
});

test('the recap and the squares both count a forwarded parcel and completed bins on time', () => {
  const world = openBuilding(7, 'stairwell@17');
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

test('a no vote after a promise cites this week’s missed or completed work', () => {
  const world = openBuilding(7, 'stairwell@18');
  const hacer = world.residents.find((entry) => entry.id === 'hacer')!;
  hacer.vote = 'no';
  hacer.word = 'yes';
  world.phase = 'sunday';
  world.minute = 13 * 1440 + 662;
  const oldMiss = world.tasks.find((task) => task.for === 'hacer')!;
  oldMiss.done = 1260;
  planDay(world, 13);
  const bread = world.tasks.find(
    (task) => task.from >= 12 * 1440 && task.kind === 'bread' && task.for === 'hacer',
  )!;
  bread.hook = false;
  bread.done = bread.by;
  expect(sundayVoteReason(world, hacer.id)).toMatch(/Saturday.*bread.*already pay for/);
  delete bread.hook;
  bread.done = 12 * 1440 + 1260;
  expect(sundayVoteReason(world, hacer.id)).toMatch(/Saturday.*no bread/);
  hacer.vote = 'yes';
  expect(sundayVoteReason(world, hacer.id)).toBeUndefined();
});

test('a witnessed newspaper swap and a face-to-face invention return in the night recap', () => {
  const world = openBuilding(7, 'stairwell@17');
  for (const task of world.tasks)
    if (task.kind === 'bread' && ['hacer', 'sevim'].includes(task.for)) task.carried = true;
  actBuilding(world, { kind: 'prank', what: 'swap' });
  expect(world.said.some((line) => line.text === 'Hacer saw you do it.')).toBe(true);
  world.k.at = 'door:hacer';
  actBuilding(world, { kind: 'invent', who: 'hacer', about: 'burak', trait: 'unreliable' });
  expect(world.residents.find((entry) => entry.id === 'hacer')?.told).toContainEqual({
    prop: 'burak:unreliable',
    value: true,
    lie: true,
    at: world.minute,
  });
  expect(nightlyConsequences(world)).toEqual([]);
  world.minute = 1260;
  world.phase = 'night';
  expect(nightlyConsequences(world)).toEqual([
    expect.objectContaining({ who: 'hacer', text: expect.stringContaining('swap the newspapers') }),
    expect.objectContaining({ who: 'hacer', text: expect.stringContaining('Burak is unreliable') }),
  ]);
});

test('the recap leads with the strongest consequence and keeps both residents and tomorrow’s work visible', () => {
  const world = openBuilding(7, 'stairwell@20');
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
    pleased: [expect.any(String)],
    sore: [expect.any(String), expect.any(String)],
    owed: ['Book a new visit.', 'Collect bread at 07:00.'],
    other: ['The gate was left open.'],
  });
  expect(new Set(recap.sore).size).toBe(2);
});

test('a resident who tipped and was then let down is listed once, as sore', () => {
  const world = openBuilding(7, 'stairwell@20');
  world.phase = 'night';
  world.minute = 1260;
  const report = reportBuilding(world);
  report.consequences = [{ summary: 'The van left.', weight: 3, pleased: 'burak', sore: 'sevim' }];
  world.said.push({ who: 'sevim', kind: 'voice', at: 600, text: 'Thank you. (₺10)' });
  expect(nightRecap(world)).toMatchObject({ pleased: ['Burak'], sore: ['Sevim'] });
});
