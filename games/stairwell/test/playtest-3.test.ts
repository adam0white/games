import { expect, test } from 'vitest';
import { RIDS } from '../src/sim/building-cast.ts';
import { raiseAnswer } from '../src/sim/building-copy.ts';
import { actBuilding, advanceBuildingMinute, openBuilding } from '../src/sim/hf-game.ts';
import type { BuildingEdition, BuildingWorld } from '../src/sim/hf-world.ts';
import { departureLine } from '../src/ui/plain-guidance.ts';
import { PLANNING, playback } from '../src/ui/playback.ts';

function advanceTo(world: BuildingWorld, minute: number) {
  while (world.minute < minute) {
    if (world.phase === 'day') advanceBuildingMinute(world);
    else actBuilding(world, { kind: 'next' });
  }
}
function visit(world: BuildingWorld, who: string) {
  const resident = world.residents.find(({ id }) => id === who);
  if (!resident) throw Error(`Missing ${who}`);
  resident.where = 'home';
  world.k.at = `door:${who}` as typeof world.k.at;
  return resident;
}

test('S2: the Automatic clock waits while orders are open, and a chosen speed still runs', () => {
  const world = openBuilding(11, 'stairwell@20');
  expect(playback(world, false, false)).toEqual({ rate: 0, reason: PLANNING });
  expect(playback(world, false, false, 6).rate).toBe(6);
  expect(playback(world, false, false, null, true).rate).toBe(2);
  expect(playback(openBuilding(11, 'stairwell@17'), false, false).rate).toBe(2);
  actBuilding(world, { kind: 'go', to: 'bakery' });
  expect(playback(world, false, false).rate).toBe(6);
});

test('S4: each resident answers the raise request in their own words', () => {
  for (const yes of [true, false])
    for (const week of ['new', 'good', 'let-down', 'caught'] as const)
      expect(new Set(RIDS.map((who) => raiseAnswer(who, yes, week))).size).toBe(RIDS.length);
  const world = openBuilding(8, 'stairwell@20');
  advanceTo(world, 3 * 1440 + 11 * 60);
  const answers = (['hacer', 'sevim', 'burak', 'tarik'] as const).map((who) => {
    const resident = visit(world, who);
    actBuilding(world, { kind: 'word', who });
    const line = world.said.findLast((entry) => entry.who === who && entry.kind === 'voice')?.text;
    expect(resident.word ?? world.residents.find(({ id }) => id === who)?.word).toMatch(/^(yes|no)$/);
    const word = world.residents.find(({ id }) => id === who)?.word;
    expect(line).toBe(raiseAnswer(who, word === 'yes', 'let-down'));
    return line;
  });
  expect(new Set(answers).size).toBe(4);
});

test('S5: nobody tells you the water notice as news once the water is off', () => {
  const told = (edition: BuildingEdition) => {
    const world = openBuilding(8, edition);
    advanceTo(world, 2 * 1440 + 11 * 60);
    const from = world.lineNo;
    for (const who of ['hacer', 'sevim', 'tarik'] as const) {
      visit(world, who);
      actBuilding(world, { kind: 'news', who });
    }
    return world.said.filter((line) => (line.n ?? -1) >= from && line.text.includes('water will be off'));
  };
  expect(told('stairwell@17').length).toBeGreaterThan(0);
  expect(told('stairwell@20')).toEqual([]);
});

test.each([
  ['shop', 'shop'],
  ['door:hacer', 'visit:hacer'],
] as const)('a parcel goes to its owner when you meet at %s', (at, where) => {
  const meet = (edition: BuildingEdition) => {
    const world = openBuilding(8, edition);
    advanceTo(world, 11 * 60);
    const burak = world.residents.find(({ id }) => id === 'burak');
    if (!burak) throw Error('Missing Burak');
    burak.where = where;
    burak.until = world.minute + 30;
    world.k.at = at;
    world.tasks.push({
      id: world.nextTask++,
      kind: 'parcel',
      for: 'burak',
      label: 'a paper parcel',
      place: 'door:burak',
      from: world.minute,
      by: world.minute + 60,
      carried: true,
    });
    advanceBuildingMinute(world);
    return world.tasks.at(-1);
  };
  expect(meet('stairwell@20')).toMatchObject({ hook: false, done: expect.any(Number) });
  expect(meet('stairwell@17')?.done).toBeUndefined();
});

test('S3: the departure line agrees with where the map shows the resident', () => {
  const world = openBuilding(8, 'stairwell@20');
  const tarik = visit(world, 'tarik');
  expect(departureLine(world, 'tarik')).toBe('Tarık is still here. Finish what you are doing first.');
  world.k.at = 'step';
  expect(departureLine(world, 'tarik')).toBe('Tarık has gone home to flat 7.');
  tarik.where = 'shop';
  expect(departureLine(world, 'tarik')).toBe('Tarık has gone.');
});
