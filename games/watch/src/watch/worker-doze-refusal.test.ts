/**
 * The framework's refusal "unresolved positive doze eligibility", wherever it comes: the player keeps the village and
 * has a way on. The refusal is put in by hand, because nobody in this village can bring it about (last test).
 */
import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import type { MainToWorker, WorkerReply } from './protocol.ts';
import { publicFixture } from './sim/public-fixture.ts';
import { WATCH_SCENARIO_VERSION } from './sim/rules.ts';

const fault = { on: false, refused: 0 };
vi.mock('@adam0white/human-framework', async (load) => {
  const hf = await load<typeof import('@adam0white/human-framework')>();
  return {
    ...hf,
    step: (...args: Parameters<typeof hf.step>) => {
      if (!fault.on) return hf.step(...args);
      fault.refused += 1;
      return {
        ok: false,
        error: {
          code: 'limit-exceeded',
          path: '$.runtime',
          message: 'limit-exceeded: unresolved positive doze eligibility',
        },
      } as ReturnType<typeof hf.step>;
    },
  };
});

type Reply = WorkerReply & { gen: number };
it('keeps the village and goes on when the refusal comes every time the night is begun, and all the next day', async () => {
  const replies: Reply[] = [];
  let receive: ((event: MessageEvent<MainToWorker>) => void) | undefined;
  vi.stubGlobal('addEventListener', (_type: string, callback: typeof receive) => {
    receive = callback;
  });
  vi.stubGlobal('postMessage', (value: Reply) => replies.push(structuredClone(value)));
  await import('./worker.ts');
  const send = (data: MainToWorker) =>
    receive?.({ data: structuredClone(data) } as MessageEvent<MainToWorker>);
  const frame = () => replies.findLast((r) => r.type === 'frame')?.frame;
  const said = () => replies.flatMap((r) => (r.type === 'returned' ? [r.text] : []));
  const errors = () => replies.filter((r) => r.type === 'error');
  send({ type: 'init', gen: 1, seed: 7, scenarioVersion: WATCH_SCENARIO_VERSION });
  send({ type: 'input', input: { k: 'start' } });
  const grain = frame()?.grain;
  fault.on = true;
  for (let tries = 0; tries < 3; tries++) {
    expect(frame()?.phase).toBe('dusk');
    send({ type: 'input', input: { k: 'begin' } });
    for (let i = 0; i < 40 && frame()?.phase === 'night'; i++) send({ type: 'tick', dtMs: 250 });
  }
  expect(fault.refused).toBeGreaterThan(2);
  expect(errors()).toEqual([]);
  expect(frame()?.phase).toBe('dawn');
  expect(frame()?.grain).toBe(grain);
  expect(said().at(-1)).toMatch(/passed over/);
  // The day after it is lived without the framework, and the next dusk can be played.
  send({ type: 'input', input: { k: 'toDusk' }, requestId: 9 });
  await vi.waitFor(() => expect(frame()?.phase).toBe('dusk'), { timeout: 60_000 });
  expect(errors()).toEqual([]);
  expect(frame()?.winter?.night).toBe(2);
}, 120_000);

it('cannot be brought about by anyone here: the framework asks it only of people who sit or lie down to doze', () => {
  fault.on = false;
  const s = publicFixture(7 * 1440);
  const { people } = s.community;
  expect(people.length).toBeGreaterThan(5);
  for (const p of people) expect(p.body.doze.context.posture).toBe('upright');
});
