// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { openGamePanel } from '../src/ui/game-menu.ts';
import { pageControls, readingEnd } from '../src/ui/page-controls.ts';

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it('ignores an old pointer sequence and permits a fresh pointer or keyboard activation', () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  const button = document.createElement('button');
  document.body.append(button);
  const act = vi.fn();
  pageControls().bind(button, act);

  const pointer = (type: string, pointerId = 7, clientX = 0) =>
    new PointerEvent(type, { pointerType: 'touch', pointerId, isPrimary: true, clientX });
  button.dispatchEvent(pointer('pointerdown'));
  button.click();
  expect(act).not.toHaveBeenCalled();

  clock.mockReturnValue(400);
  button.dispatchEvent(pointer('pointerup'));
  button.dispatchEvent(new MouseEvent('click', { detail: 1 }));
  expect(act).not.toHaveBeenCalled();

  button.dispatchEvent(pointer('pointerdown'));
  button.dispatchEvent(pointer('pointerup', 8));
  button.dispatchEvent(pointer('pointercancel'));
  button.dispatchEvent(pointer('pointerup'));
  button.dispatchEvent(pointer('pointerdown'));
  button.dispatchEvent(pointer('pointerup', 7, 30));
  expect(act).not.toHaveBeenCalled();

  button.dispatchEvent(pointer('pointerdown'));
  button.dispatchEvent(pointer('pointerup'));
  expect(act).toHaveBeenCalledTimes(1);
  button.dispatchEvent(new PointerEvent('click', { pointerId: 1, detail: 1 }));
  expect(act).toHaveBeenCalledTimes(1);
  button.click();
  expect(act).toHaveBeenCalledTimes(2);
});

it('fades clipped result text and remembers when the reader reaches the last line', () => {
  const region = document.createElement('div');
  Object.defineProperties(region, {
    scrollHeight: { value: 750 },
    clientHeight: { value: 300 },
  });
  const read = readingEnd(region);
  expect(read.unread()).toBe(true);
  expect(region.scrollTop).toBe(0);
  expect(region.classList.contains('can-scroll-down')).toBe(true);
  region.scrollTop = 450;
  region.dispatchEvent(new Event('scroll'));
  expect(read.unread()).toBe(false);
  expect(region.classList.contains('can-scroll-down')).toBe(false);
  region.scrollTop = 0;
  expect(read.unread()).toBe(false);
  expect(region.classList.contains('can-scroll-down')).toBe(true);
  read.stop();
  expect(region.classList.contains('can-scroll-down')).toBe(false);
});

it('returns focus to the menu opener when Escape starts outside the panel', () => {
  const root = document.createElement('main');
  const opener = document.createElement('button');
  root.append(opener);
  document.body.append(root);
  const { el, close } = openGamePanel(root, opener, 'menu', '<button data-close>Close game menu</button>');
  try {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(el.isConnected).toBe(false);
    expect(root.inert).toBe(false);
    expect(document.activeElement).toBe(opener);
  } finally {
    close();
  }
});
