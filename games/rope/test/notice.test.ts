// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { telemetryNotice } from '@adam0white/lab-kit';
import { afterEach, expect, it, vi } from 'vitest';
import { firstTitle } from '../../../shared/first-title.ts';
import { Game } from '../src/ui/game.ts';

vi.mock('../src/ui/scene.ts', () => ({
  Scene: class {
    mount = async () => {};
  },
}));
vi.mock('@adam0white/lab-client', async (original) => ({
  ...(await original<typeof import('@adam0white/lab-client')>()),
  personaChannel: () => ({ ready: Promise.resolve(true), enabled: false, setEnabled() {}, request: vi.fn() }),
  watchPersonaCheckpoint: () => () => {},
}));
vi.mock('../src/ui/lab.ts', () => ({
  lab: {
    screen() {},
    trackRun() {
      return () => {};
    },
    telemetryOn: false,
    setTelemetryOff() {},
  },
}));
afterEach(() => vi.unstubAllGlobals());

it.each(['on', 'off', 'DNT', 'GPC'])('agrees with the kit while loading with recording %s', async (mode) => {
  localStorage.clear();
  if (mode === 'off') localStorage.setItem('hf-lab-recording-off', '1');
  vi.stubGlobal('navigator', {
    doNotTrack: mode === 'DNT' ? '1' : null,
    globalPrivacyControl: mode === 'GPC',
  });
  document.body.innerHTML =
    '<div data-first-title><button data-first-start></button><p data-first-notice></p></div><div id="app"></div>';
  await firstTitle({
    root: '#app',
    start: '#new',
    resume: '#continue',
    kept: /^rope/,
    load: async () => {
      const first = document.querySelector<HTMLElement>('[data-first-notice]');
      expect(first?.hidden).toBe(mode !== 'on');
      expect(localStorage.getItem('hf-lab:once:telemetry-notice-v1')).toBeNull();
      expect(telemetryNotice(undefined, { preservation: 'preserve' }) !== null).toBe(mode === 'on');
      document.querySelector('[data-first-title]')?.remove();
      document.querySelector('#app')?.append(document.createElement('button'));
    },
  });
});

it('mounts the actual non-null SDK notice once and retains its parent through page changes', async () => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  const game = new Game(document.querySelector<HTMLElement>('#app') as HTMLElement);
  await game.boot();
  const footer = document.querySelector('.recording-footer');
  const notice = document.querySelector('.lk-telemetry-notice');
  expect(notice).not.toBeNull();
  expect(notice?.parentElement).toBe(footer);
  document.querySelector<HTMLButtonElement>('.menu-trigger')?.click();
  document.querySelector<HTMLButtonElement>('[data-menu-send]')?.click();
  expect(document.querySelector('.lk-telemetry-notice')).toBe(notice);
  expect(document.querySelector('.recording-footer')).toBe(footer);
  // The asynchronous SDK suppressor removes this exact node. It must not leave a clone.
  notice?.remove();
  expect(document.querySelectorAll('.lk-telemetry-notice')).toHaveLength(0);
  expect(document.querySelector('.recording-footer')).toBe(footer);
});

it('leaves the notice the full viewport width and its natural height', () => {
  const css = readFileSync('src/ui/style.css', 'utf8');
  const hosts = [...css.matchAll(/\.recording-footer\s*\{([^}]+)\}/g)];
  expect(hosts).toHaveLength(1);
  expect(hosts[0]?.[1]).not.toMatch(
    /(?:padding|font-size|line-height|min-height|max-height|height|overflow)\s*:/,
  );
  expect(hosts[0]?.[1]).toContain('left: 0');
  expect(hosts[0]?.[1]).toContain('right: 0');
});
