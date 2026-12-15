/** Quiet stretches are lived in longer steps. */
import { expect, it } from 'vitest';
import { actorRuntime } from './actor.ts';
import { DAY } from './config.ts';
import { dayOfYear, FIRST_DAY, living } from './life.ts';
import { personOf } from './people.ts';
import { publicFixture } from './public-fixture.ts';
import { WatchRun } from './run.ts';
import { liveDays, SPRING_DAY, winterEnd } from './season.ts';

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
  const steps = (pos: number | null) => {
    const run = new WatchRun(7);
    run.input({ k: 'start' });
    run.input({ k: 'begin' });
    const s = run.state;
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
  const near = steps(0.9);
  expect(steps(null)).toBeLessThan(near / 2);
}, 120_000);

it('opens the first winter late, so the thaw comes a few weeks after the nights, and the next year is whole', () => {
  const s = new WatchRun(7).state;
  expect(dayOfYear(s)).toBe(FIRST_DAY);
  expect(winterEnd(s)).toBe((SPRING_DAY - FIRST_DAY) * DAY);
  s.year = 2;
  expect(winterEnd(s) - (SPRING_DAY - FIRST_DAY) * DAY).toBe(365 * DAY);
});
