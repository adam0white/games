import { expect, test } from 'vitest';
import { KAPICI, RIDS } from '../src/sim/building-cast.ts';
import { FIRST_KINDS, SITUATION_KINDS, STORY_KINDS } from '../src/sim/building-types.ts';
import { nameOf } from '../src/sim/building-words.ts';
import {
  actBuilding,
  advanceBuildingMinute,
  buildingEngine,
  openBuilding,
  restoreBuilding,
} from '../src/sim/hf-game.ts';
import { currentTies } from '../src/sim/hf-readings.ts';
import { replayBuilding } from '../src/sim/hf-replay.ts';
import { activeContestedSituation, planContestedSituations } from '../src/sim/hf-situations.ts';
import type { BuildingWorld } from '../src/sim/hf-world.ts';
import { WORK_START_VERSION } from '../src/sim/hf-world.ts';
import { untilSomethingHappens } from '../src/ui/playback.ts';

function advanceTo(world: BuildingWorld, minute: number) {
  while (world.minute < minute) {
    if (world.phase !== 'day') throw Error('Expected a daytime game minute');
    advanceBuildingMinute(world);
  }
}

test('a seeded workweek has one conflict on Monday morning and eight after it, each of its own kind', () => {
  const world = openBuilding(453);
  expect(world.situations).toMatchObject([{ kind: 'notice', people: ['hacer', 'sevim'] }]);
  expect(world.situations?.[0]?.opensAt).toBeGreaterThanOrEqual(9 * 60);
  expect(world.situations?.[0]?.opensAt).toBeLessThan(10 * 60);
  for (let day = 2; day <= 6; day++) {
    planContestedSituations(world, day);
    const todays = world.situations?.filter((situation) => Math.floor(situation.opensAt / 1440) === day - 1);
    expect(todays?.map((situation) => new Set(situation.people).size)).toEqual(
      day === 4 || day === 5 ? [2] : [2, 2],
    );
    expect(todays?.map((situation) => Math.floor((situation.opensAt % 1440) / 60))).toEqual(
      day === 4 ? [10] : day === 5 ? [15] : [10, 15],
    );
  }
  expect(new Set(world.situations?.map((situation) => situation.kind))).toEqual(
    new Set([...FIRST_KINDS, ...SITUATION_KINDS, ...STORY_KINDS]),
  );
  const same = openBuilding(453);
  const different = openBuilding(723, WORK_START_VERSION);
  for (let day = 2; day <= 6; day++) {
    planContestedSituations(same, day);
    planContestedSituations(different, day);
  }
  const schedule = (candidate: BuildingWorld) =>
    candidate.situations?.map(({ kind, people, opensAt }) => ({ kind, people, opensAt }));
  expect(schedule(world)).toEqual(schedule(same));
  expect(schedule(world)).not.toEqual(schedule(different));
});

test('Skip stops on the opening and either choice costs time and changes both residents’ real memories and ties', () => {
  const world = openBuilding(453);
  advanceTo(world, 1260);
  actBuilding(world, { kind: 'next' });
  const first = world.situations?.[1];
  if (!first) throw Error('Missing the Tuesday morning requests');
  advanceTo(world, first.opensAt - 1);
  expect(activeContestedSituation(world)).toBeUndefined();
  expect(untilSomethingHappens(world)).toEqual({
    minutes: 1,
    reason: 'Two residents want something from you.',
  });
  expect(world.said.at(-1)?.text).toContain('have each sent you a request');
  const opening = buildingEngine(world).state();
  for (const choice of [0, 1] as const) {
    const fork = restoreBuilding(opening);
    const [pleased, sore] = choice === 0 ? first.people : [first.people[1], first.people[0]];
    const affection = (who: string) =>
      currentTies(buildingEngine(fork), who).find((tie) => tie.otherId === KAPICI)?.affection ?? 0;
    const before = [affection(pleased), affection(sore)] as const;
    actBuilding(fork, { kind: 'settle-situation', situation: first.opensAt, choice });
    const effect = fork.reports.find(({ day }) => day === 2)?.consequences?.[0];
    expect(effect).toMatchObject({ pleased, sore });
    expect(activeContestedSituation(fork)).toBeUndefined();
    expect(fork.k.walk?.at1).toBeGreaterThan(fork.minute);
    expect(affection(pleased)).toBeGreaterThan(before[0]);
    expect(affection(sore)).toBeLessThan(before[1]);
    const { current } = buildingEngine(fork).inspect({
      perspective: { kind: 'host' },
      people: [pleased, sore],
      select: ['current'],
    });
    for (const person of [pleased, sore]) {
      expect(
        current?.people[person]?.memory.episodes.some((episode) => episode.summary === effect?.summary),
      ).toBe(true);
      // Somebody who sleeps or works answers with a note.
      expect(
        fork.said.some(
          (line) =>
            line.at === fork.minute &&
            (line.who === person || line.text.startsWith(`${nameOf(person)} sent you a note: `)),
        ),
      ).toBe(true);
    }
    if (effect?.owed)
      expect(
        fork.tasks.some((task) => task.for === sore && task.from === 2 * 1440 + 420 && task.work === 6),
      ).toBe(true);
    actBuilding(fork, { kind: 'settle-situation', situation: first.opensAt, choice });
    expect(fork.reports.find(({ day }) => day === 2)?.consequences).toHaveLength(1);
    const snapshot = buildingEngine(fork).checkpoint();
    expect(buildingEngine(replayBuilding(snapshot)).checkpoint()).toEqual(snapshot);
  }
  advanceTo(world, first.opensAt + 60);
  expect(activeContestedSituation(world)).toBeUndefined();
  expect(world.situations?.[1]?.result).toBe('expired');
  expect(world.reports.find(({ day }) => day === 2)?.consequences?.[0]).toMatchObject({
    sore: first.people[0],
    alsoSore: first.people[1],
  });
});

test('fabrication and either prank give dated reactions', () => {
  const world = openBuilding(7);
  const [listener, about] = RIDS;
  if (!listener || !about) throw Error('Missing the two residents for the test');
  world.k.at = `door:${listener}`;
  actBuilding(world, { kind: 'invent', who: listener, about, trait: 'lazy' });
  world.k.at = 'room';
  actBuilding(world, { kind: 'prank', what: 'gate' });
  const newspaperResidents = RIDS.slice(0, 2);
  for (const task of world.tasks)
    if (task.kind === 'bread' && newspaperResidents.includes(task.for)) task.carried = true;
  actBuilding(world, { kind: 'prank', what: 'swap' });
  const consequences = world.reports.find(({ day }) => day === 1)?.consequences ?? [];
  expect(consequences.map((item) => item.summary)).toEqual([
    expect.stringContaining('asked you for a source'),
    expect.stringContaining('Please keep the courtyard gate shut'),
    expect.stringContaining('made you put them back'),
  ]);
  for (const item of consequences)
    expect(
      world.said.some(
        (line) => line.kind === 'event' && line.text === item.summary && line.at === world.minute,
      ),
    ).toBe(true);
});
