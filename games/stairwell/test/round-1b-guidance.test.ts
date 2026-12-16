import { expect, test } from 'vitest';
import { advanceBuildingMinute, completeBuildingTask, openBuilding } from '../src/sim/hf-game.ts';
import { rOf } from '../src/sim/hf-view.ts';
import { sayBuilding } from '../src/sim/hf-world.ts';
import {
  dayJournalRows,
  nextOrderLabel,
  plainText,
  recipientAtDoor,
  totalTips,
} from '../src/ui/plain-guidance.ts';

test('the running amount counts tips and excludes other money in the tin', () => {
  const world = openBuilding(8);
  const bread = world.tasks.find((task) => task.kind === 'bread' && task.for === 'hacer')!;
  world.k.at = 'door:hacer';
  rOf(world, 'hacer').where = 'home';
  completeBuildingTask(world, bread, false);
  const earned = world.reports[0]?.tips ?? 0;
  expect(earned).toBeGreaterThan(0);
  world.k.money += 300;
  expect(totalTips(world)).toBe(earned);
});

test('the Thursday pharmacy deadline beats a carried parcel due at 20:00', () => {
  const world = openBuilding(8);
  const thursday = 3 * 1440;
  world.minute = thursday + 18 * 60;
  world.tasks = [
    {
      id: 1,
      kind: 'parcel',
      for: 'burak',
      label: 'parcel',
      place: 'door:burak',
      carried: true,
      from: thursday + 720,
      by: thursday + 1200,
    },
    {
      id: 2,
      kind: 'shopping',
      for: 'derya',
      label: 'pharmacy bag',
      place: 'door:derya',
      pickup: 'shop',
      from: thursday + 930,
      by: thursday + 1140,
    },
  ];
  expect(nextOrderLabel(world)).toBe('Next due 19:00');
  expect(world.tasks.map((task) => task.id)).toEqual([1, 2]);
  world.minute += 61;
  expect(nextOrderLabel(world)).toBe('Overdue since 19:00');
});

test('waiting at an occupied door describes sleep', () => {
  const world = openBuilding(8);
  while (world.minute < 8 * 60) advanceBuildingMinute(world);
  expect(recipientAtDoor(world, 'derya')).toBe('Derya is asleep.');
});

test('the plant job acknowledgement displays one period and preserves the original', () => {
  const original = 'I noticed the work you did: Water his plants. The key is under the mat.. Thank you.';
  expect(plainText(original)).toBe(
    'I noticed the work you did: Water his plants. The key is under the mat. Thank you.',
  );
});

test('a Wednesday notice changes tense in the journal without rewriting the stored entry', () => {
  const world = openBuilding(8);
  const notice = 'Hacer: The water will be off on Wednesday from 10:00 to 12:00.';
  world.minute = 2 * 1440 + 599;
  sayBuilding(world, 'narrator', notice, 'heard');
  expect(dayJournalRows(world).at(-1)?.said.text).toBe(notice);
  world.minute++;
  expect(dayJournalRows(world).at(-1)?.said.text).toBe('Hacer: The water is off until 12:00.');
  world.minute += 120;
  expect(dayJournalRows(world).at(-1)?.said.text).toBe(
    'Hacer: The water was off on Wednesday from 10:00 to 12:00.',
  );
  expect(world.said.at(-1)?.text).toBe(notice);
});
