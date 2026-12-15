/** One bad day must not end a chronicle: whatever fails, the weeks nobody plays reach the thaw. */
import { beforeEach, expect, it, vi } from 'vitest';

const MINUTE = 60_000;
const DAY = 1440;
type Ask = { from: number; mode: string };
/** What the framework refuses, by the people's own clock, and how often it was asked. */
const fault = { code: 'limit-exceeded', when: (_: Ask) => false, refused: 0 };
/** Thrown by the game's own code while it makes the offers of this day. */
const broken = { day: -1 };
vi.mock('@adam0white/human-framework', async (load) => {
  const hf = await load<typeof import('@adam0white/human-framework')>();
  return {
    ...hf,
    step: (...[run, batch]: Parameters<typeof hf.step>) => {
      const at = hf.inspect(run, { perspective: { kind: 'host' }, people: [], select: ['current'] });
      const from = at.ok && at.value.current ? at.value.current.at / MINUTE : 0;
      if (!fault.when({ from, mode: batch.fidelity?.mode ?? 'fine' })) return hf.step(run, batch);
      fault.refused += 1;
      return { ok: false, error: { code: fault.code, path: '$.runtime', message: 'injected' } } as ReturnType<
        typeof hf.step
      >;
    },
  };
});
vi.mock('./life.ts', async (load) => {
  const life = await load<typeof import('./life.ts')>();
  return {
    ...life,
    routineFor: (...args: Parameters<typeof life.routineFor>) => {
      const routine = life.routineFor(...args);
      return (...asked: Parameters<typeof routine>) => {
        if (asked[1] === broken.day) throw new TypeError('injected in the game');
        return routine(...asked);
      };
    },
  };
});
beforeEach(() => {
  Object.assign(fault, { code: 'limit-exceeded', when: () => false, refused: 0 });
  broken.day = -1;
});

/** A village at the dawn of its last watch, with only the weeks to the thaw ahead. */
async function lastDawn() {
  const { WatchRun } = await import('./run.ts');
  const { liveDays } = await import('./season.ts');
  const run = new WatchRun(7);
  const s = run.state;
  run.input({ k: 'start' });
  liveDays(s, DAY);
  s.phase = 'dawn';
  s.winterNight = s.winter.nights;
  return { run, s, liveDays, time: async () => (await import('./actor.ts')).actorRuntime(s).time() / MINUTE };
}

it('lives a day at home when the game’s own code fails on it, and goes on as before', async () => {
  const { s, liveDays, time } = await lastDawn();
  broken.day = 2;
  liveDays(s, 4 * DAY);
  expect(s.minute).toBe(4 * DAY);
  expect(await time()).toBe(4 * DAY);
  expect(s.roughDays).toEqual([
    { day: 2, how: 'plain', why: expect.stringContaining('injected in the game') },
  ]);
  // It was a lived day: everyone ate and slept.
  for (const p of s.community.people) expect(p.body.satiety).toBeGreaterThan(0.5);
}, 120_000);

it('lives a missed day late once it can be lived', async () => {
  const { s, liveDays, time } = await lastDawn();
  fault.code = 'invalid-admission';
  fault.when = ({ from }) => from >= DAY;
  liveDays(s, 2 * DAY);
  expect(s.minute).toBe(2 * DAY);
  expect(await time()).toBe(DAY);
  expect(s.roughDays?.map((r) => r.how)).toEqual(['still']);
  expect(s.chronicle.at(-1)?.text).toMatch(/^No account was kept of day \d+ of the year\.$/);
  fault.when = () => false;
  liveDays(s, 4 * DAY);
  expect(await time()).toBe(4 * DAY);
  expect(s.roughDays?.map((r) => [r.day, r.how])).toEqual([
    [1, 'still'],
    [2, 'plain'],
  ]);
}, 120_000);

it.each(['limit-exceeded', 'invalid-admission'])(
  'reaches the thaw when every day from the third on is refused (%s)',
  async (code) => {
    const { run, s } = await lastDawn();
    fault.code = code;
    fault.when = ({ from }) => from >= 3 * DAY;
    expect(run.input({ k: 'toDusk' })).toBe(true);
    expect(s.phase).toBe('thaw');
    const { winterEnd } = await import('./season.ts');
    expect(s.minute).toBe(winterEnd(s));
    const still = (s.roughDays ?? []).filter((r) => r.how === 'still').map((r) => r.day);
    expect(still).toEqual(Array.from({ length: winterEnd(s) / DAY - 3 }, (_, i) => i + 3));
    const told = s.chronicle.filter((l) => l.still);
    expect(told).toHaveLength(1);
    expect(told[0]?.text).toMatch(/^No account was kept of days \d+ to 90 of the year\.$/);
    expect(run.export().end.roughDays?.[0]?.why).toContain('injected');
    // A fault that stays is not met with the whole ladder of other ways on every day.
    expect(fault.refused).toBeLessThan(200);
  },
  120_000,
);
