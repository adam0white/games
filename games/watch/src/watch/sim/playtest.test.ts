import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { stableStringify } from '../../shared/playtest.ts';
import { DAY } from './config.ts';
import { publicFixture } from './public-fixture.ts';
import { endState, replay, ruleHash, scenarioForState, WatchRun } from './run.ts';
import { startWinter, YEAR_DAYS } from './season.ts';
import { buildFrame } from './view.ts';

it('exports a complete current actor archive alongside the mounted game input log', () => {
  const run = new WatchRun(7);
  run.input({ k: 'start' });
  run.input({ k: 'begin' });
  run.step();
  const file = JSON.parse(JSON.stringify(run.export()));
  expect(file.end.actors.archive.archive.format).toBe('hf-run');
  expect(ruleHash(replay(file))).toBe(file.end.ruleHash);
});

it('compares a winter-two saved lead history with its deterministic reconstruction', () => {
  // Start at the autumn boundary to exercise the real transition without playing a year.
  const saved = publicFixture(YEAR_DAYS * DAY);
  const reconstructed = publicFixture(YEAR_DAYS * DAY);
  startWinter(saved);
  startWinter(reconstructed);

  expect(saved.year).toBe(2);
  expect(saved.leads[2]).toBe(saved.winter.lead);
  expect(stableStringify(JSON.parse(JSON.stringify(saved.leads)))).toBe(stableStringify(reconstructed.leads));
});
