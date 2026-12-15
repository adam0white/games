import { expect, test } from 'vitest';
import { foundWorkLine } from '../src/sim/building-copy.ts';
import { actBuilding, advanceBuildingMinute, openBuilding } from '../src/sim/hf-game.ts';
import { type BuildingEdition, JOBS } from '../src/sim/hf-world.ts';

function thanksForCarpet(edition: BuildingEdition) {
  const world = openBuilding(8, edition);
  while (world.minute < 11 * 60) advanceBuildingMinute(world);
  const hacer = world.residents.find((resident) => resident.id === 'hacer');
  if (!hacer) throw Error('Missing Hacer');
  hacer.where = 'home';
  world.k.at = 'door:hacer';
  world.pendingWork.push({ who: 'hacer', task: 0, label: 'beat her carpet on the balcony', found: true });
  actBuilding(world, { kind: 'go', to: 'step' });
  return world.said.filter((line) => line.who === 'hacer' && line.text.startsWith('I noticed')).at(-1)?.text;
}

test('a resident thanks you for found work in her own words, without the caretaker’s task label', () => {
  // Before: "I noticed the work you did: beat her carpet on the balcony. Thank you." and, for
  // Burak, "...: Water his plants. The key is under the mat.. Thank you."
  expect(thanksForCarpet('stairwell@20')).toBe('I noticed you beat my carpet on the balcony. Thank you.');
  for (const { label } of JOBS) {
    const line = foundWorkLine(label);
    expect(line).not.toMatch(/\b(her|his)\b|\.\.|: [A-Z]/);
    expect(line).toMatch(/^I noticed .+\. Thank you\.$/);
  }
});

test('older editions keep their recorded wording', () => {
  expect(thanksForCarpet('stairwell@17')).toBe(
    'I noticed the work you did: beat her carpet on the balcony. Thank you.',
  );
});

function unclearTalk(edition: BuildingEdition) {
  const world = openBuilding(8, edition);
  actBuilding(world, { kind: 'go', to: 'step' });
  while (world.phase === 'day') {
    advanceBuildingMinute(world);
    const line = world.said.find(({ text }) => text.startsWith('You could not make out'));
    if (line) return line.text;
  }
}

test('unclear talk is described in plain words, and older editions keep their recorded line', () => {
  expect(unclearTalk('stairwell@20')).toBe('You could not make out what they said.');
  expect(unclearTalk('stairwell@17')).toBe('You could not make out a claim.');
});
