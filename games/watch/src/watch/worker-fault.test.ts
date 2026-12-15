/** A fault in a day nobody plays never shows the page that the game stopped. The lab is told what went wrong. */
import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { playerError } from '../shared/player-error.ts';
import type { MainToWorker, WorkerReply } from './protocol.ts';
import { WATCH_SCENARIO_VERSION } from './sim/rules.ts';

const fault = { on: false };
vi.mock('@adam0white/human-framework', async (load) => {
  const hf = await load<typeof import('@adam0white/human-framework')>();
  return {
    ...hf,
    step: (...args: Parameters<typeof hf.step>) =>
      fault.on
        ? ({
            ok: false,
            error: { code: 'limit-exceeded', path: '$.runtime', message: 'injected' },
          } as ReturnType<typeof hf.step>)
        : hf.step(...args),
  };
});

type Reply = WorkerReply & { gen: number };
it('goes from a dawn to the next dusk though no hour of the day can be lived', async () => {
  const replies: Reply[] = [];
  let receive: ((event: MessageEvent<MainToWorker>) => void) | undefined;
  vi.stubGlobal('addEventListener', (_type: string, callback: typeof receive) => {
    receive = callback;
  });
  vi.stubGlobal('postMessage', (value: Reply) => replies.push(structuredClone(value)));
  await import('./worker.ts');
  const send = (data: MainToWorker) =>
    receive?.({ data: structuredClone(data) } as MessageEvent<MainToWorker>);
  const phase = () => replies.findLast((r) => r.type === 'frame')?.frame.phase;
  const of = <T extends Reply['type']>(type: T) =>
    replies.filter((r): r is Extract<Reply, { type: T }> => r.type === type);
  send({ type: 'init', gen: 1, seed: 7, scenarioVersion: WATCH_SCENARIO_VERSION });
  send({ type: 'input', input: { k: 'start' } });
  send({ type: 'input', input: { k: 'begin' } });
  send({ type: 'speed', speed: 'fast' });
  for (let i = 0; i < 4000 && phase() !== 'dawn'; i++) send({ type: 'tick', dtMs: 250 });
  expect(phase()).toBe('dawn');
  fault.on = true;
  send({ type: 'input', input: { k: 'toDusk' }, requestId: 9 });
  await vi.waitFor(() => expect(phase() === 'dusk' || of('error').length > 0).toBe(true), {
    timeout: 60_000,
  });
  // What the player would have read before.
  expect(of('error').map((r) => playerError(r.message, 'play'))).toEqual([]);
  expect(phase()).toBe('dusk');
  expect(of('recovered')).toHaveLength(1);
  expect(of('recovered')[0]?.message).toMatch(
    /still.*limit-exceeded.*injected.*seed 7, year 1, dusk, minute \d+/,
  );
}, 120_000);

it('says that the game stopped whatever the detail of the fault holds', () => {
  expect(playerError('limit-exceeded; submitted {"provenance":1}', 'play')).toMatch(/^The game stopped/);
});
