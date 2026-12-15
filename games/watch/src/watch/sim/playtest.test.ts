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

it('reconstructs the exact saved state of a pre-fix chronicle through its first dawn talk', () => {
  // Captured from 6c063babd0bc1764d3f45f61c502a3d01a527a4d before the fixes.
  const storedRun = {
    scenario: 26,
    seed: 7,
    inputs: [
      { m: 1020, i: { k: 'start' } },
      { m: 1020, i: { k: 'post', watcher: 'kian', post: 'gate-1' } },
      { m: 1020, i: { k: 'post', watcher: 'tamar', post: 'gate-2' } },
      { m: 1020, i: { k: 'lantern', section: 'gate' } },
      { m: 1020, i: { k: 'begin' } },
      { m: 1800, i: { k: 'talk', who: 'kian', topic: 'night' } },
    ],
    endMinute: 1800,
  } satisfies Parameters<typeof replay>[0];
  const state = replay(storedRun);
  const snapshotJson = JSON.parse(
    JSON.stringify({
      scenario: storedRun.scenario,
      seed: storedRun.seed,
      log: storedRun.inputs,
      state,
    }),
  );
  expect(createHash('sha256').update(stableStringify(snapshotJson)).digest('hex')).toBe(
    '8ccf66382e580e1e742f6a6b0883c8f9ba0dc4a33ccfd3fc066876a8308b2fed',
  );
  expect(endState(state)).toMatchObject({ fullHash: 'b545e00f', ruleHash: 'c085f707' });
  expect(scenarioForState(state)).toBe(26);

  const dusk = new WatchRun(storedRun.seed, undefined, undefined, storedRun.scenario);
  for (const { i } of storedRun.inputs.slice(0, 4)) expect(dusk.input(i)).toBe(true);
  const resumed = WatchRun.resume(JSON.parse(dusk.snapshotText()));
  expect(resumed.export().scenario).toBe(26);
  expect(resumed.input({ k: 'post', watcher: 'tamar', post: 'gate-1' })).toBe(true);
  expect(resumed.state.posts.kian).toBeNull();
  resumed.step();
  expect(buildFrame(resumed.state, 0, false).requestReplies).toEqual([]);
}, 240_000);
