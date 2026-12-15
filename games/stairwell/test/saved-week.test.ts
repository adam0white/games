import { expect, test } from 'vitest';
import {
  actBuilding,
  advanceBuildingMinute,
  buildingEngine,
  openBuilding,
  restoreBuilding,
} from '../src/sim/hf-game.ts';
import { activeContestedSituation, canResolveContestedSituation } from '../src/sim/hf-situations.ts';
import { dayOf, faceToFace, openTasks, rOf } from '../src/sim/hf-view.ts';
import type { BuildingWorld } from '../src/sim/hf-world.ts';
import { labRecord } from '../src/ui/lab-record.ts';

/** One move of a caretaker who does the orders, settles requests and asks for votes. */
function move(world: BuildingWorld): void {
  if (world.phase !== 'day') {
    actBuilding(world, { kind: 'next' });
    return;
  }
  if (!world.k.walk && world.k.busyTask === null && world.k.busyUntil <= world.minute) {
    if (dayOf(world.minute) >= 4)
      for (const who of faceToFace(world))
        if (!rOf(world, who).word) actBuilding(world, { kind: 'word', who });
    const request = activeContestedSituation(world);
    if (request && canResolveContestedSituation(world))
      actBuilding(world, { kind: 'settle-situation', situation: request.id, choice: 0 });
    const to = openTasks(world)
      .sort((a, b) => a.by - b.by)
      .map((task) => (task.carried || !task.pickup ? task.place : task.pickup))
      .find((place) => place !== world.k.at);
    if (to && !world.k.walk) actBuilding(world, { kind: 'go', to });
  }
  advanceBuildingMinute(world);
}

/** The moments when the player closes the page. Each needs a different part of the state. */
const CLOSES: [string, (world: BuildingWorld) => boolean][] = [
  ['Monday, with an order in hand', (w) => dayOf(w.minute) === 1 && openTasks(w).some((t) => t.carried)],
  ['Wednesday, on the way', (w) => dayOf(w.minute) === 3 && !!w.k.walk],
  ['Saturday night', (w) => dayOf(w.minute) === 6 && w.phase === 'night'],
  ['the meeting, before the vote', (w) => w.phase === 'sunday' && !!w.meeting && !w.meeting.done],
];

test('a week closed and opened four times ends exactly as a week played straight through', () => {
  const straight = openBuilding(453);
  let resumed = openBuilding(453);
  const left = [...CLOSES];
  const uploads = new Map<number, number>();
  while (straight.phase !== 'end') {
    move(straight);
    move(resumed);
    if (straight.phase === 'night')
      uploads.set(dayOf(straight.minute), JSON.stringify(labRecord(straight)).length);
    if (left[0]?.[1](resumed)) {
      left.shift();
      resumed = restoreBuilding(JSON.parse(JSON.stringify(buildingEngine(resumed).state())));
    }
  }
  expect(left.map(([name]) => name)).toEqual([]);
  expect(resumed.meeting?.done).toBe(true);
  // What the lab receives once a minute: 0.8 KB on Monday night and 4.9 KB on Saturday night.
  expect([...uploads.keys()]).toEqual([1, 2, 3, 4, 5, 6]);
  expect(uploads.get(1)).toBeLessThan(2_000);
  expect(uploads.get(6)).toBeLessThan(8_000);
  expect(buildingEngine(resumed).checkpoint()).toEqual(buildingEngine(straight).checkpoint());
}, 300_000);

test('after a resume, a rejected action leaves the building as it was and play goes on', () => {
  const world = openBuilding(7);
  actBuilding(world, { kind: 'go', to: 'bakery' });
  advanceBuildingMinute(world);
  const resumed = restoreBuilding(JSON.parse(JSON.stringify(buildingEngine(world).state())));
  advanceBuildingMinute(world);
  advanceBuildingMinute(resumed);
  const before = buildingEngine(resumed).checkpoint();
  expect(() =>
    buildingEngine(resumed).transaction((run) => {
      run.world.k.money = 999;
      run.advance(run.now + 60_000, {
        action: () => {
          throw Error('The step failed.');
        },
        communication: () => {
          throw Error('The step failed.');
        },
      });
      throw Error('The step failed.');
    }),
  ).toThrow('The step failed.');
  expect(buildingEngine(resumed).checkpoint()).toEqual(before);
  for (let i = 0; i < 30; i++) {
    advanceBuildingMinute(world);
    advanceBuildingMinute(resumed);
  }
  expect(buildingEngine(resumed).checkpoint()).toEqual(buildingEngine(world).checkpoint());
});
