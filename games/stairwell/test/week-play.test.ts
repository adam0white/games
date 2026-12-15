import { expect, test } from 'vitest';
import { actBuilding, advanceBuildingMinute, buildingEngine, openBuilding } from '../src/sim/hf-game.ts';
import { currentBody } from '../src/sim/hf-readings.ts';
import { activeContestedSituation } from '../src/sim/hf-situations.ts';
import { NOTHING_HEARD } from '../src/sim/hf-speech.ts';
import { dayOf } from '../src/sim/hf-view.ts';
import type { BuildingWorld } from '../src/sim/hf-world.ts';
import { untilSomethingHappens } from '../src/ui/playback.ts';

const meet = (world: BuildingWorld, who: 'hacer' | 'derya') => {
  world.k.at = `door:${who}`;
  const person = world.residents.find((resident) => resident.id === who);
  if (!person) throw Error('Missing resident');
  person.where = 'home';
  return person;
};

test('a resident tells a piece of news once, and then says that there is nothing new', () => {
  const world = openBuilding(7);
  const hacer = meet(world, 'hacer');
  const ask = () => {
    const from = world.lineNo;
    actBuilding(world, { kind: 'news', who: 'hacer' });
    hacer.newsDay = 0;
    return world.said
      .filter((line) => (line.n ?? 0) >= from && line.who === 'hacer')
      .map((line) => line.text);
  };
  const told: string[] = [];
  for (let i = 0; i < 6; i++) {
    const lines = ask();
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(told).not.toContain(line);
    told.push(
      ...lines.filter((line) => !line.startsWith('Nothing new') && !line.startsWith('I have no news')),
    );
  }
  expect(told.length).toBeGreaterThan(0);
});

test('Skip passes over talk the player has heard and people with nothing left to say today', () => {
  const world = openBuilding(7);
  const known = new Set<string>(NOTHING_HEARD);
  let overheard = 0;
  while (world.phase === 'day' && dayOf(world.minute) === 1) {
    for (const resident of world.residents) resident.newsDay = 1;
    for (const line of world.said) if (line.kind === 'heard') known.add(line.text);
    const from = world.lineNo;
    const { reason, minutes } = untilSomethingHappens(world, undefined, true);
    const fresh = world.said.filter((line) => (line.n ?? 0) >= from && line.kind === 'heard');
    if (reason === 'You overheard something new.') {
      overheard++;
      expect(fresh.some((line) => !known.has(line.text))).toBe(true);
    }
    expect(reason).not.toMatch(/ is home\.$/);
    if (!minutes) advanceBuildingMinute(world);
  }
  expect(overheard).toBeGreaterThan(0);
});

test('a request says when the resident it lets down has promised a vote', () => {
  const world = openBuilding(7);
  while (!activeContestedSituation(world))
    if (world.phase === 'day') advanceBuildingMinute(world);
    else actBuilding(world, { kind: 'next' });
  const people = world.situations?.find(
    (entry) => entry.opensAt <= world.minute && entry.result === undefined,
  )?.people;
  const down = world.residents.find((resident) => resident.id === people?.[1]);
  if (!down) throw Error('Missing resident');
  expect(activeContestedSituation(world)?.choices[0].cost).not.toContain('promised');
  down.word = 'yes';
  const choices = activeContestedSituation(world)?.choices;
  expect(choices?.[0].cost).toMatch(/down\. \w+ promised you a vote and will /);
  expect(choices?.[1].cost).not.toContain('promised');
});

test('the caretaker eats when the day ends, as the notebook says', () => {
  const world = openBuilding(7);
  while (world.phase === 'day') advanceBuildingMinute(world);
  const hunger = () => currentBody(buildingEngine(world), 'kapici').readout.hunger;
  const evening = hunger();
  actBuilding(world, { kind: 'next' });
  expect(evening).toBeGreaterThan(0.5);
  expect(hunger()).toBeLessThan(0.2);
});
