// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import { requireValue } from '../../shared/require-value.ts';
import { PictureSettings, usePictureSettings } from './PictureSettings.tsx';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function MenuPictureSettings() {
  return createElement(PictureSettings, usePictureSettings());
}

const node = document.createElement('div');
let root: ReturnType<typeof createRoot> | undefined;
const choice = (name: string) => {
  const label = requireValue([...node.querySelectorAll('label')].find((el) => el.textContent === name));
  return requireValue(label.querySelector('input'));
};

async function mount() {
  document.body.append(node);
  root = createRoot(node);
  await act(() => root?.render(createElement(MenuPictureSettings)));
}

afterEach(async () => {
  await act(() => root?.unmount());
  root = undefined;
  node.remove();
  localStorage.clear();
});

it('defaults to Ink and silent sound, then restores the menu selections after a remount', async () => {
  await mount();
  expect(choice('Ink').checked).toBe(true);
  expect(choice('Sound').checked).toBe(false);
  await act(() => choice('Ember').click());
  await act(() => choice('Sound').click());
  expect(localStorage.getItem('hf-watch-scene-look')).toBe('ember');
  expect(localStorage.getItem('hf-watch-scene-sound')).toBe('1');
  await act(() => root?.unmount());
  await mount();
  expect(choice('Ember').checked).toBe(true);
  expect(choice('Sound').checked).toBe(true);
  await act(() => choice('Off').click());
  expect(localStorage.getItem('hf-watch-scene-look')).toBe('off');
});

it('uses the default for an unknown picture and syncs the choices after a storage event', async () => {
  localStorage.setItem('hf-watch-scene-look', 'unknown');
  await mount();
  expect(choice('Ink').checked).toBe(true);
  await act(() => {
    localStorage.setItem('hf-watch-scene-look', 'off');
    window.dispatchEvent(new StorageEvent('storage', { key: 'hf-watch-scene-look' }));
  });
  expect(choice('Off').checked).toBe(true);
});
