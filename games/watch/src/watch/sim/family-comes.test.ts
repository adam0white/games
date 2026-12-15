/** A family let in at the fair or fleeing up the valley: the thaw used to fail whenever one came. */
import { expect, it } from 'vitest';
import { actorRuntime } from './actor.ts';
import { spousesOf } from './actor-life.ts';
import { DAY } from './config.ts';
import { familyComes } from './fair.ts';
import { living } from './life.ts';
import { markWatchScenario } from './rules.ts';
import { WatchRun } from './run.ts';
import { liveDays } from './season.ts';

it.each([26, 27, 28])('scenario %i takes in a whole family, tied to one another', (scenario) => {
  const run = new WatchRun(1, undefined, undefined, scenario);
  run.input({ k: 'start' });
  const s = run.state;
  markWatchScenario(s, scenario);
  const before = living(s).length;
  const first = s.nextBorn;
  familyComes(s, s.minute, 'refugees');
  const family = living(s).filter((p) => [0, 1, 2].some((n) => p.id === `n${first + n}`));
  expect(living(s)).toHaveLength(before + 3);
  const [man, wife, child] = family;
  if (!man || !wife || !child) throw new Error('The family did not all come.');
  expect(spousesOf(man)).toEqual([wife.id]);
  expect(spousesOf(wife)).toEqual([man.id]);
  for (const parent of [man, wife]) {
    expect(parent.social.relationships.find((r) => r.otherId === child.id)?.roles).toContain('child');
    expect(child.social.relationships.find((r) => r.otherId === parent.id)?.roles).toContain('parent');
  }
  expect(s.chronicle.at(-1)?.text).toContain('fleeing a raid');
  // They live on with the rest, and the people's archive still replays.
  const midnight = (Math.floor(s.minute / DAY) + 1) * DAY;
  liveDays(s, midnight + DAY);
  expect(family.every((p) => living(s).some((q) => q.id === p.id))).toBe(true);
  // One is enough: this replays the whole run.
  if (scenario === 28) actorRuntime(s).verify();
});
