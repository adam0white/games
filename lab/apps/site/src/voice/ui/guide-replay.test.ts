// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { sampleFrame } from '../sim/fixtures.ts';
import { App } from './App.tsx';
import type { Voice, VoiceActions } from './useVoice.ts';

const channel = vi.hoisted(() => ({ file: false, voice: undefined as Voice | undefined }));
vi.mock('./useVoice.ts', () => ({ useVoice: () => channel.voice }));
vi.mock('../../shared/cast-runtime.ts', async (original) => ({
  ...(await original<typeof import('../../shared/cast-runtime.ts')>()),
  get fileSession() {
    return channel.file;
  },
}));
vi.mock('../../shared/lab.tsx', () => ({
  gameLabs: { voice: {} },
  useLabScreen: () => {},
  LabMenuContent: () => null,
}));

it.each([false, true])(
  'reopens a skipped Voice guide on a later day without replaying the run (file=%s)',
  async (file) => {
    channel.file = file;
    const frame = structuredClone(sampleFrame);
    Object.assign(frame, { day: 1, phase: 'day', muted: false, intro: undefined, log: [] });
    const change = vi.fn();
    const actions = new Proxy(
      { begin: change, replay: change, loadPlaytest: change, dismissIntro: change, exportPlaytest: change },
      {
        get: (target, key) => Reflect.get(target, key) ?? vi.fn(),
      },
    ) as unknown as VoiceActions;
    channel.voice = {
      frame,
      actions,
      between: null,
      report: null,
      telegraph: null,
      why: null,
      whyOpen: false,
      whyMissing: false,
      error: null,
      mock: false,
      reading: false,
      sceneReading: false,
      runId: 0,
      playtest: null,
      savedRun: null,
      paceSetting: 'automatic',
      skipping: false,
    };
    const el = document.createElement('div');
    document.body.append(el);
    const root = createRoot(el);
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const guide = () => el.querySelector('[aria-label="First suggestion guide"]');
    const menu = () => el.querySelector<HTMLButtonElement>('button[aria-label="Game menu"]')?.click();
    try {
      await act(() => root.render(createElement(App)));
      expect(guide()?.textContent).toContain('Skip guide');
      await act(() => guide()?.querySelector('button')?.click());
      expect(guide()).toBeNull();
      channel.voice = { ...channel.voice, frame: { ...frame, day: 3, dayLabel: 'Third day' } };
      await act(() => root.render(createElement(App)));
      expect(guide()).toBeNull();
      expect(el.querySelector('input[type=file]')).toBeNull();
      await act(menu);
      const panel = el.querySelector<HTMLElement>('[role=dialog][aria-label="Game menu"]');
      expect(panel).not.toBeNull();
      if (file) {
        expect(panel?.querySelector('input[type=file]')).not.toBeNull();
        expect(panel?.textContent).toContain('Download complete game file');
        expect(panel?.textContent).not.toContain('New game');
        expect(el.textContent).toContain('This file stays in this tab.');
      }
      const replay = [...(panel?.querySelectorAll('button') ?? [])].find(
        (button) => button.textContent === 'Replay first suggestion guide',
      );
      expect(replay).toBeDefined();
      await act(() => replay?.click());
      expect(el.querySelector('[role=dialog][aria-label="Game menu"]')).toBeNull();
      expect(guide()?.textContent).toContain('Help Halil reach his goals.');
      expect(change).not.toHaveBeenCalled();
      expect(channel.voice.frame?.day).toBe(3);
    } finally {
      await act(() => root.unmount());
      el.remove();
      channel.file = false;
      Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
    }
  },
);
