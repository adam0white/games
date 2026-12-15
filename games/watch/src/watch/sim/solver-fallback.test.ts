/**
 * HF's solvers can refuse a body's next stretch (lab record, 2026-12-15; the fine one at night, and the daily one in
 * the weeks nobody plays, where a village had no second try and its chronicle ended). The village must go on, and
 * the run must still replay.
 */
import { beforeEach, expect, it, vi } from 'vitest';

type Batch = { until: number; mode: string; from: number };
/** Refuse by the body clock, as the real solver would, so a replay of the run meets the same refusals. */
const refuse = {
  when: (_: Batch) => false,
  refused: [] as Batch[],
  taken: [] as Batch[],
};
vi.mock('@adam0white/human-framework', async (load) => {
  const hf = await load<typeof import('@adam0white/human-framework')>();
  return {
    ...hf,
    step: (...[run, batch]: Parameters<typeof hf.step>) => {
      const at = hf.inspect(run, { perspective: { kind: 'host' }, people: [], select: ['current'] });
      const from = at.ok && at.value.current ? at.value.current.at : batch.until;
      const asked = { until: batch.until, mode: batch.fidelity?.mode ?? 'fine', from };
      if (from < batch.until && refuse.when(asked)) {
        refuse.refused.push(asked);
        return {
          ok: false,
          error: {
            code: 'limit-exceeded',
            path: '$.runtime',
            message: 'limit-exceeded: unresolved positive doze eligibility',
          },
        } as ReturnType<typeof hf.step>;
      }
      refuse.taken.push(asked);
      return hf.step(run, batch);
    },
  };
});
beforeEach(() => {
  refuse.when = () => false;
  refuse.refused = [];
  refuse.taken = [];
});
const MINUTE = 60_000;

it('crosses a refused span of a night at the daily fidelity, then returns to fine steps and replays exactly', async () => {
  const { actorRuntime } = await import('./actor.ts');
  const { WatchRun } = await import('./run.ts');
  const run = new WatchRun(7);
  run.input({ k: 'start' });
  run.input({ k: 'begin' });
  for (let i = 0; i < 5; i++) run.step();
  const before = run.state.minute;
  refuse.when = ({ mode, from }) =>
    mode === 'fine' && from >= before * MINUTE && from < (before + 2) * MINUTE;
  for (let i = 0; i < 5; i++) run.step();
  expect(refuse.refused.length).toBeGreaterThan(0);
  expect(refuse.taken.some((step) => step.mode === 'daily')).toBe(true);
  expect(refuse.taken.at(-1)?.mode).toBe('fine');
  expect(run.state.minute).toBe(before + 5);
  actorRuntime(run.state).verify();
}, 60_000);

it.each([
  [
    'a whole span but not its shorter parts',
    (s: Batch) => s.mode === 'daily' && s.until - s.from > 90 * MINUTE,
  ],
  ['the daily solver whatever the span', (s: Batch) => s.mode === 'daily'],
])(
  'lives an unplayed day when its solver refuses %s',
  async (_name, when) => {
    const { actorRuntime } = await import('./actor.ts');
    const { WatchRun } = await import('./run.ts');
    const { liveDays } = await import('./season.ts');
    const run = new WatchRun(7);
    const s = run.state;
    run.input({ k: 'start' });
    const midnight = (Math.floor(s.minute / 1440) + 1) * 1440;
    liveDays(s, midnight);
    refuse.when = (step) =>
      step.until > (midnight + 600) * MINUTE && step.from < (midnight + 800) * MINUTE && when(step);
    liveDays(s, midnight + 1440);
    expect(refuse.refused.length).toBeGreaterThan(0);
    expect(s.minute).toBe(midnight + 1440);
    // The framework's own other ways across were enough: the day was not given up for a plainer one.
    expect(s.roughDays).toBeUndefined();
    expect(actorRuntime(s).time()).toBe(s.minute * MINUTE);
    // The day was lived: everyone chose a thing to do, and it and the night's sleep were finished.
    const done = run.state.actors.sequence;
    refuse.when = () => false;
    liveDays(s, midnight + 2880);
    expect(run.state.actors.sequence).toBeGreaterThan(done);
    actorRuntime(s).verify();
  },
  120_000,
);
