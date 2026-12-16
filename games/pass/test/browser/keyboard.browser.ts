/** The focus stays where a keyboard player put it. */

import { expect, type Page, test } from '@playwright/test';
import { advance } from '../../src/sim/host-policy.ts';
import { type GameState, LEFT_STATION, newGame } from '../../src/sim/kitchen.ts';
import { keepKitchen } from './kitchen-save.ts';

test.use({ serviceWorkers: 'block' });
test.beforeEach(({ page }) =>
  page.route('https://human.adamwhite.work/**', (route) => route.fulfill({ status: 204, body: '' })),
);

/** Closes the open menu, does something at once, and waits for the browser's later `close` event. */
const closeThenAtOnce = (page: Page, selector: string, act: 'focus' | 'click') =>
  page.evaluate(
    async ([wanted, what]) => {
      const dialog = document.querySelector('dialog[open]') as HTMLDialogElement;
      const closed = new Promise((resolve) => dialog.addEventListener('close', resolve));
      dialog.querySelector<HTMLElement>('#menu-back, #people-close')?.click();
      document.querySelector<HTMLElement>(wanted as string)?.[what as 'focus' | 'click']();
      await closed;
    },
    [selector, act] as const,
  );

test('closing the menu does not take the focus from the next button', async ({ page }) => {
  await page.goto('/');
  await page.locator('#game-menu').click();
  await closeThenAtOnce(page, '.info-button', 'focus');
  await expect(page.locator('.info-button')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('#phase-help')).toBeVisible();
  await expect(page.locator('.game-menu-dialog')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Left alone, the focus goes back to the button that opened the menu.
  await page.locator('#game-menu').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.game-menu-dialog')).toHaveCount(0);
  await expect(page.locator('#game-menu')).toBeFocused();
});

test('a menu pressed again at once opens again, and stays in charge of the clock', async ({ page }) => {
  await page.goto('/');
  await page.locator('#new').click();
  await page.locator('#people').click();
  await closeThenAtOnce(page, '#game-menu', 'click');
  await expect(page.locator('.people-dialog')).toHaveCount(0);
  await expect(page.locator('.game-menu-dialog')).toHaveCount(1);
  await closeThenAtOnce(page, '#people', 'click');
  await expect(page.locator('.game-menu-dialog')).toHaveCount(0);
  await expect(page.locator('.people-dialog')).toHaveCount(1);
});

test('a button that stays keeps the focus when the one before it goes away', async ({ page }) => {
  // Night 2 has a third cook, so one can go and somebody is still there to ask.
  const s: GameState = newGame(42);
  while (s.night < 2 || s.phase !== 'service') advance(s, 'ask');
  await page.clock.install();
  await keepKitchen(page, s);
  await page.goto('/');
  await page.locator('#cont').click();
  await expect(page.locator('[data-pick="selim"]')).toBeVisible();
  const before = await page.evaluate(async (reason) => {
    const path = '/pass/src/ui/app.ts';
    const { _debug } = await import(path);
    const state = _debug.state;
    state.staffing = [
      { id: 0, who: 'dilek', station: 'cold', until: state.minute + 20, reason, state: 'asking', open: true },
    ];
    _debug.draw();
    const leave = document.querySelector<HTMLElement>('[data-cover=""]');
    leave?.focus();
    const offered = document.querySelectorAll('[data-cover]').length;
    state.cooks.find((cook: { id: string }) => cook.id === 'selim').gone = true;
    _debug.draw();
    return {
      offered,
      now: document.querySelectorAll('[data-cover]').length,
      kept: leave?.isConnected && document.activeElement === leave,
    };
  }, LEFT_STATION);
  expect(before).toEqual({ offered: 3, now: 2, kept: true });
});
