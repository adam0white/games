// @vitest-environment happy-dom

import type { Lab } from '@adam0white/lab-client';
import { expect, it, vi } from 'vitest';
import { bindCastWorker, postCastMessage } from '../shared/cast-runtime.ts';
import type { MainToWorker } from './protocol.ts';
import { replay, WATCH_SCENARIO_VERSION, WatchRun } from './sim/run.ts';

vi.mock('@adam0white/lab-client', async (load) => ({
  ...(await load<typeof import('@adam0white/lab-client')>()),
  personaChannel: () => ({ ready: Promise.resolve(false), enabled: false }),
}));

it.each(['milder', 'hard'] as const)(
  'applies and logs the latest opening winter choice (%s) after replacing the title preview',
  async (winter) => {
    const postMessage = vi.fn<(message: MainToWorker) => void>();
    const worker = Object.assign(new EventTarget(), { postMessage }) as unknown as Worker;
    const cleanup = bindCastWorker(worker, 'watch', { setPersonaRecording: vi.fn() } as unknown as Lab);
    const init = { type: 'init', gen: 1, seed: 7, scenarioVersion: WATCH_SCENARIO_VERSION } as const;
    const milder = { type: 'input', input: { k: 'winter', winter: 'milder' } } as const;
    const hard = { type: 'input', input: { k: 'winter', winter: 'hard' } } as const;
    try {
      postCastMessage(worker, 'watch', { ...init, castPreview: true });
      postCastMessage(worker, 'watch', milder);
      if (winter === 'hard') postCastMessage(worker, 'watch', hard);
      postCastMessage(worker, 'watch', { type: 'input', input: { k: 'start' } });
      await vi.waitFor(() =>
        expect(postMessage).toHaveBeenLastCalledWith({ type: 'input', input: { k: 'start' } }),
      );
      const messages = postMessage.mock.calls.map(([message]) => message);
      const start = messages.findLastIndex((message) => message.type === 'init');
      const run = new WatchRun(init.seed);
      expect(start).toBeGreaterThan(0);
      for (const message of messages.slice(start + 1)) {
        if (message.type === 'input') expect(run.input(message.input)).toBe(true);
      }
      expect(run.state.phase).toBe('dusk');
      expect(run.state.winterSetting?.active ?? 'hard').toBe(winter);
      expect(run.log.map(({ i }) => i)).toEqual([{ k: 'winter', winter }, { k: 'start' }]);
      expect(replay(run.export()).winterSetting?.active ?? 'hard').toBe(winter);
    } finally {
      cleanup();
    }
  },
);
