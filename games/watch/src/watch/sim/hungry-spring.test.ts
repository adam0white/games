/** A hungry spring is hard on everyone, but it must not starve the newborn or keep a family awake for nights on end. */
import { expect, it } from 'vitest';
import { DAY } from './config.ts';
import { familyComes } from './fair.ts';
import { bear, HARVEST_DAY, living } from './life.ts';
import { personOf } from './people.ts';
import { publicFixture } from './public-fixture.ts';
import { ration } from './rough-day.ts';
import { WatchRun } from './run.ts';
import { liveDays } from './season.ts';

it('nurses a newborn and lets a family that came at midnight sleep', () => {
  const midnight = 7 * DAY;
  const s = publicFixture(midnight);
  s.yearGrain.hungry = true;
  const mother = personOf(s, 'samira');
  const father = personOf(s, 'idris');
  if (!mother || !father) throw new Error('The parents are missing.');
  const child = bear(s, mother, father, s.minute).id;
  const first = s.nextBorn;
  familyComes(s, s.minute, 'refugees');
  const family = [0, 1, 2].map((n) => `n${first + n}`);
  liveDays(s, midnight + DAY);
  // They lay down in the night they came, and had their breakfast.
  for (const id of family) {
    expect(personOf(s, id)?.body.sleepDebtHours).toBeLessThan(1);
    expect(personOf(s, id)?.body.satiety).toBeGreaterThan(0.5);
  }
  liveDays(s, midnight + 10 * DAY);
  expect(personOf(s, child)?.body.health).toBeGreaterThan(0.95);
  expect(personOf(s, child)?.body.satiety).toBeGreaterThan(0.5);
  // One night lost is about ten hours owed. Nobody loses two.
  for (const p of living(s)) expect(p.body.sleepDebtHours).toBeLessThan(15);
}, 180_000);

it('eats its fill again once the new grain is in', () => {
  const s = new WatchRun(7).state;
  s.yearGrain.hungry = true;
  // The first year opens on its sixtieth day.
  s.minute = (HARVEST_DAY - 60 - 1) * DAY;
  expect(ration(s)).toBe(0.35);
  s.minute += DAY;
  expect(ration(s)).toBe(0.6);
});
