/** Scenario 28 lives quiet stretches in longer steps. Scenarios 26 and 27 replay to what they were played to. */
import { expect, it } from 'vitest';
import { planInputs } from '../../../test/watch/plans.ts';
import { actorRuntime } from './actor.ts';
import { DAY } from './config.ts';
import { dayOfYear, FIRST_DAY, living } from './life.ts';
import { personOf } from './people.ts';
import { publicFixture } from './public-fixture.ts';
import { markWatchScenario } from './rules.ts';
import { ruleHash, WatchRun } from './run.ts';
import { liveDays, SPRING_DAY, winterEnd } from './season.ts';

// Made on the source before scenario 28 existed (61e801d5).
it.each([
  [26, '0bb0c27e', 'dbb7b8aa'],
  [27, '6f86a1e5', '0ee51951'],
] as const)(
  'scenario %i still plays its first night and day as released',
  (scenario, dawn, dusk) => {
    const run = new WatchRun(7, undefined, undefined, scenario);
    const s = run.state;
    run.input({ k: 'start' });
    for (const i of planInputs(s, 'matched', true)) run.input(i);
    for (let i = 0; i < 3; i++) run.step();
    run.input({ k: 'begin' });
    const walls = ['west', 'gate', 'mill', 'east'] as const;
    for (let k = 1; s.phase === 'night'; k++) {
      run.step();
      const m = s.moment;
      const choice = m?.options[k % m.options.length]?.id;
      if (m && choice && s.minute === m.opened + 2) run.input({ k: 'answer', id: m.id, choice });
      if (k === 200) run.input({ k: 'bell' });
      if (k % 150 === 0) run.input({ k: 'lantern', section: walls[(k / 150) % 4] ?? 'west' });
    }
    expect(ruleHash(s)).toBe(dawn);
    run.input({ k: 'toDusk' });
    expect(ruleHash(s)).toBe(dusk);
  },
  120_000,
);

it('keeps everyone fed, rested and well over two weeks nobody watches, with two choices a day each', () => {
  const s = publicFixture(DAY * 7);
  s.year = 1;
  const runtime = actorRuntime(s);
  const advance = runtime.advance.bind(runtime);
  let choices = 0;
  runtime.advance = (...args) => {
    const result = advance(...args);
    for (const e of result.events) if (e.data.kind === 'decision') choices += 1;
    return result;
  };
  const people = living(s).map((p) => p.id);
  liveDays(s, s.minute + 14 * DAY);
  for (const id of people) {
    const p = personOf(s, id);
    if (!p) throw new Error(`Missing ${id}.`);
    expect(p.body.alive).toBe(true);
    expect(p.body.health).toBeGreaterThan(0.95);
    expect(p.body.satiety).toBeGreaterThan(0.75);
    expect(p.body.sleepDebtHours).toBeLessThan(1);
  }
  // The Keeper lives here too. A few more come from a day's work ending early.
  expect(choices).toBeGreaterThanOrEqual(14 * 2 * people.length);
  expect(choices).toBeLessThan(14 * 4 * (people.length + 1));
  expect(Object.values(s.yearGrain.stints).reduce((a, b) => a + b, 0)).toBeGreaterThan(5);
}, 120_000);

it('reads the wall every minute while a raider is near, and every five while nothing is', () => {
  const steps = (scenario: number, pos: number | null) => {
    const run = new WatchRun(7);
    run.input({ k: 'start' });
    run.input({ k: 'begin' });
    const s = run.state;
    markWatchScenario(s, scenario);
    while (s.minute < s.nightStart + 60) run.step();
    s.tokens =
      pos === null
        ? []
        : [
            {
              id: 900,
              kind: 'wolf',
              section: 'gate',
              state: 'coming',
              pos,
              hp: 99,
              climb: 0,
              since: s.minute,
            },
          ];
    const runtime = actorRuntime(s);
    const advance = runtime.advance.bind(runtime);
    let wakes = 0;
    runtime.advance = (...args) => {
      wakes += 1;
      return advance(...args);
    };
    const from = s.minute;
    // One minute at a time, so the raider stands where it was put.
    for (; s.minute < from + 10; ) {
      for (const t of s.tokens) t.pos = pos ?? t.pos;
      run.step();
    }
    return wakes;
  };
  const near = steps(28, 0.9);
  expect(steps(28, null)).toBeLessThan(near / 2);
  expect(steps(27, null)).toBeGreaterThanOrEqual(near / 2);
}, 120_000);

it('opens the first winter late, so the thaw comes a few weeks after the nights, and the next year is whole', () => {
  const s = new WatchRun(7).state;
  expect(dayOfYear(s)).toBe(FIRST_DAY);
  expect(winterEnd(s)).toBe((SPRING_DAY - FIRST_DAY) * DAY);
  s.year = 2;
  expect(winterEnd(s) - (SPRING_DAY - FIRST_DAY) * DAY).toBe(365 * DAY);
  s.year = 1;
  markWatchScenario(s, 27);
  expect(dayOfYear(s)).toBe(0);
  expect(winterEnd(s)).toBe(SPRING_DAY * DAY);
});
