import { expect, it } from 'vitest';
import { memberState, queueInput, startClimb, step } from '../src/sim/climb.ts';
import { DAYS_BETWEEN, dayOfClimb, newSeason, nextClimb } from '../src/sim/season.ts';

it('keeps four real calendar days between the three mountain openings', () => {
  expect([1, 2, 3].map(dayOfClimb)).toEqual([3, 7, 11]);
  expect(DAYS_BETWEEN).toBe(4);
});
it('closes the last season without replacing its people or source Run', () => {
  const { climb, season } = newSeason(4);
  climb.climbNo = 3;
  climb.over = true;
  expect(nextClimb(season, climb, null)).toBeNull();
  expect(season.over).toBe(true);
  expect(season.people).toEqual(climb.people);
  expect(season.past).toEqual([{ inputs: climb.inputs, until: climb.minute, branch: null }]);
});

it('lets Bilal and Wren mention other work once on the last climb, and only there', () => {
  const said = (climb: ReturnType<typeof startClimb>, words: string) =>
    climb.journal.filter((j) => j.text.includes(words)).length;
  expect(said(startClimb(7, 3), 'reservoir')).toBe(0);
  const last = startClimb(7, dayOfClimb(3), undefined, 'kestrel', 3);
  expect(said(last, 'fittings at a reservoir')).toBe(1);
  queueInput(last, { t: 'lead', dir: 'up' });
  queueInput(last, { t: 'say', to: 'all', act: 'climb', force: 'ask' });
  for (let i = 0; i < 240 && !said(last, 'notebook'); i++) {
    expect(memberState(last, 'wren').high).toBe('hut');
    step(last);
  }
  expect(memberState(last, 'wren').high).toBe('lake');
  expect(said(last, 'notebook')).toBe(1);
}, 120_000);
