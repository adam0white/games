// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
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

  const pointer = (type: string, detail = 0) =>
    new PointerEvent(type, { pointerId: 7, isPrimary: true, detail });
  button.dispatchEvent(pointer('pointerdown'));
  button.click();
  expect(act).not.toHaveBeenCalled();

  clock.mockReturnValue(400);
  button.dispatchEvent(pointer('pointerup'));
  button.dispatchEvent(pointer('click', 1));
  expect(act).not.toHaveBeenCalled();

  button.dispatchEvent(pointer('pointerdown'));
  button.dispatchEvent(pointer('pointerup'));
  button.dispatchEvent(pointer('click', 1));
  button.click();
  expect(act).toHaveBeenCalledTimes(2);
});

it('scrolls unread text one viewport at a time and remembers when the last line was shown', () => {
  const region = document.createElement('div');
  Object.defineProperties(region, {
    scrollHeight: { value: 750 },
    clientHeight: { value: 300 },
  });
  let top = 0;
  vi.spyOn(region, 'scrollTop', 'get').mockImplementation(() => top);
  vi.spyOn(region, 'scrollTop', 'set').mockImplementation((y) => {
    top = Math.min(y, 450);
  });
  const read = readingEnd(region);
  expect(read.unread()).toBe(true);
  expect(read.revealMore()).toBe(true);
  expect(top).toBeGreaterThan(0);
  expect(top).toBeLessThanOrEqual(300);
  expect(read.unread()).toBe(true);
  expect(read.revealMore()).toBe(true);
  expect(top).toBe(450);
  region.scrollTop = 0;
  expect(read.revealMore()).toBe(false);
});
