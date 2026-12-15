/**
 * The framework's solver can refuse a stretch of a body's time, and then refuses it on every try (seen 2026-12-15:
 * "The next climb could not start", and Try again gave the same). The climb and the days in the valley must go on, and
 * the run must still replay.
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { queueInput, replay, snapshot, step } from '../src/sim/climb.ts';
import { forkState, packState } from '../src/sim/hf4.ts';
import { dayOfClimb, newSeason, nextClimb } from '../src/sim/season.ts';

type Asked = { until: number; mode: string; from: number };
/** Refuse by the body clock, as the solver does, so that a replay meets the same refusals. */
const refuse = { when: (_: Asked) => false, refused: [] as Asked[], taken: [] as Asked[] };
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
            message: 'limit-exceeded: numerical cell unresolved; use shorter span',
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

it('goes on climbing over a moment that cannot be calculated, and replays to the same state', () => {
  const s = newSeason(7).climb;
  const start = packState(s);
  queueInput(s, { t: 'say', to: 'all', act: 'climb', force: 'ask' });
  for (let i = 0; i < 5; i++) step(s);
  const bad = (s.minute + 1) * MINUTE + 4674;
  // As seen: every fine step past one millisecond is refused, however short it is.
  refuse.when = ({ mode, from, until }) => mode === 'fine' && from <= bad && until > bad;
  const minute = s.minute;
  for (let i = 0; i < 10; i++) step(s);
  expect(refuse.refused.length).toBeGreaterThan(0);
  expect(refuse.taken.some((x) => x.mode === 'daily')).toBe(true);
  expect(refuse.taken.at(-1)?.mode).toBe('fine');
  expect(s.minute).toBe(minute + 10);
  expect(snapshot(replay(start, s.inputs, s.minute))).toBe(snapshot(s));
}, 60_000);

it('takes short spans where the other solver refuses as well', () => {
  const s = newSeason(7).climb;
  for (let i = 0; i < 3; i++) step(s);
  const from = s.minute * MINUTE;
  refuse.when = (x) => x.from < from + 3 * MINUTE && x.until - x.from > 1000;
  for (let i = 0; i < 4; i++) step(s);
  expect(s.minute * MINUTE).toBe(from + 4 * MINUTE);
  expect(refuse.refused.length).toBeGreaterThan(0);
}, 60_000);

it('starts the next climb when a day in the valley has such a moment, and the same save gives the same climb', () => {
  const { season, climb } = newSeason(7);
  climb.over = true;
  const bad = (dayOfClimb(1) * 1440 + 2 * 1440 + 210) * MINUTE + 4674;
  refuse.when = ({ mode, from, until }) => mode === 'fine' && from <= bad && until > bad;
  const again = { season: structuredClone(season), climb: forkState(climb) };
  const next = nextClimb(season, climb, null);
  expect(refuse.refused.length).toBeGreaterThan(0);
  expect(next?.climbNo).toBe(2);
  expect(refuse.taken.at(-1)?.mode).toBe('fine');
  const same = nextClimb(again.season, again.climb, null);
  expect(next && same && snapshot(same) === snapshot(next)).toBe(true);
}, 120_000);
