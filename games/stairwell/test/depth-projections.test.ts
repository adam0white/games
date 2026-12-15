import { expect, test } from 'vitest';
import { completeBuildingTask, openBuilding } from '../src/sim/hf-game.ts';
import { sayBuilding } from '../src/sim/hf-world.ts';
import { dayJournalRows, orderOutcome, overlayVoice, workCounts } from '../src/ui/plain-guidance.ts';

test('the breakfast journal carries the overnight visitor clue with its original time', () => {
  const world = openBuilding(7);
  world.minute = 1440 + 1410;
  sayBuilding(world, 'narrator', 'A man rang the bell at flat 5.', 'event');
  world.minute = 2 * 1440 + 420;
  sayBuilding(world, 'narrator', 'The bakery is open.');
  expect(dayJournalRows(world).map(({ said }) => said.at)).toContain(1440 + 1410);
});

test('an order-only clock interruption never repeats the previous voice', () => {
  const world = openBuilding(7);
  sayBuilding(world, 'hacer', 'The paper came this morning.', 'voice');
  const before = world.lineNo;
  sayBuilding(world, 'narrator', 'A parcel arrived.');
  expect(overlayVoice(world, before)).toBeUndefined();
});

test('the work record counts completed bins and distinguishes missed bread', () => {
  const world = openBuilding(7);
  const bins = world.tasks.find((task) => task.kind === 'bins')!;
  completeBuildingTask(world, bins, false);
  const bread = world.tasks.find((task) => task.kind === 'bread')!;
  bread.done = 1260; // The host closes unfinished orders with this timestamp.
  expect([workCounts(world, 1).done, orderOutcome(bread)]).toEqual([1, 'missed']);
});
