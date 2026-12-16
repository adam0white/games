import { hasFullHistory } from '@adam0white/human-framework';
import { expect, it } from 'vitest';
import { queueInput, restore, snapshot, step } from '../src/sim/climb.ts';
import { forgetPast, forkState, hfRunOf, packState, runCheck } from '../src/sim/hf4.ts';
import { newSeason, valleyFrames } from '../src/sim/season.ts';
import { runInWorker } from '../src/ui/frames.ts';

it('drops the past of the season each game hour, and nobody lives differently for it', () => {
  const { climb } = newSeason(7);
  queueInput(climb, { t: 'lead', dir: 'up' });
  step(climb);
  step(climb);
  // The same climb twice: one drops its past now, the other keeps it until the hour.
  const cut = forkState(climb);
  forgetPast(cut);
  expect(hasFullHistory(hfRunOf(cut))).toBe(false);
  expect(hasFullHistory(hfRunOf(climb))).toBe(true);
  expect(runCheck(cut)).toEqual(runCheck(climb));
  do {
    step(climb);
    step(cut);
  } while (climb.minute % 60 !== 0);
  expect(hasFullHistory(hfRunOf(climb))).toBe(false);
  expect(snapshot(cut)).toBe(snapshot(climb));

  // The stored copy opens a run without its past, and that run goes on in the same way.
  const opened = restore(packState(climb));
  expect(hasFullHistory(hfRunOf(opened))).toBe(false);
  for (let i = 0; i < 3; i++) {
    step(climb);
    step(opened);
  }
  expect(snapshot(opened)).toBe(snapshot(climb));
}, 180_000);

it('drops the past in the valley too, so four days of it never pile up', () => {
  const { climb } = newSeason(7);
  step(climb);
  step(climb);
  const from = climb.minute;
  const days = valleyFrames(climb, climb.startMinute + 3 * 1440);
  expect(hasFullHistory(hfRunOf(climb))).toBe(true);
  while (climb.minute < from + 130) if (days.next().done) break;
  expect(hasFullHistory(hfRunOf(climb))).toBe(false);
}, 180_000);

it('lets go of the thread while a worker does long work, so what is dead can be collected', async () => {
  function* work(): Generator<number, string, void> {
    for (let i = 0; i < 100; i++) yield i;
    return 'done';
  }
  let turns = 0;
  const clock = setInterval(() => turns++, 0);
  const seen: number[] = [];
  expect(await runInWorker(work(), (i) => seen.push(i))).toBe('done');
  clearInterval(clock);
  expect(seen).toHaveLength(100);
  expect(turns).toBeGreaterThanOrEqual(5);
});
