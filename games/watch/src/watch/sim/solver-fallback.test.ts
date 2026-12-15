/** The fine solver can refuse a body's next cell (lab record, 2026-12-15). The night must go on and still replay. */
import { expect, it, vi } from 'vitest';

const refuse = { next: 0, calls: [] as { until: number; inputs: number; mode: string }[] };
vi.mock('@adam0white/human-framework', async (load) => {
  const hf = await load<typeof import('@adam0white/human-framework')>();
  return {
    ...hf,
    step: (...[run, batch]: Parameters<typeof hf.step>) => {
      const mode = batch.fidelity?.mode ?? 'fine';
      const at = hf.inspect(run, { perspective: { kind: 'host' }, people: [], select: ['current'] });
      const spans = at.ok && at.value.current ? at.value.current.at < batch.until : true;
      if (refuse.next > 0 && mode === 'fine' && spans) {
        refuse.next--;
        refuse.calls.push({ until: batch.until, inputs: batch.inputs.length, mode });
        return {
          ok: false,
          error: {
            code: 'limit-exceeded',
            path: '$.runtime',
            message: 'limit-exceeded: numerical cell unresolved; use shorter span',
          },
        } as ReturnType<typeof hf.step>;
      }
      if (refuse.calls.length) refuse.calls.push({ until: batch.until, inputs: batch.inputs.length, mode });
      return hf.step(run, batch);
    },
  };
});

it('crosses a refused span at the daily fidelity, then returns to fine steps and replays exactly', async () => {
  const { actorRuntime } = await import('./actor.ts');
  const { WatchRun } = await import('./run.ts');
  const run = new WatchRun(7);
  run.input({ k: 'start' });
  run.input({ k: 'begin' });
  for (let i = 0; i < 5; i++) run.step();
  const before = run.state.minute;
  refuse.next = 2;
  for (let i = 0; i < 5; i++) run.step();
  expect(refuse.next).toBe(0);
  expect(refuse.calls.some((call) => call.mode === 'daily')).toBe(true);
  expect(refuse.calls.at(-1)?.mode).toBe('fine');
  expect(run.state.minute).toBe(before + 5);
  actorRuntime(run.state).verify();
}, 60_000);
