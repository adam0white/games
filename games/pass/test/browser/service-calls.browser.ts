/** The questions of a service, the job lists, the pause button and the closing page, on a phone. */
import { expect, type Page, test } from '@playwright/test';
import { boardDefaults, type GameState, newGame, queueInput, step } from '../../src/sim/kitchen.ts';
import { openQuestion } from '../../src/ui/questions.ts';
import { firstSunday, keepKitchen } from './kitchen-save.ts';

/** The first service, played until the kitchen asks the chef who takes over a station. */
function asked(): GameState {
  const s = newGame(1000);
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  while (openQuestion(s)?.kind !== 'staff') step(s);
  return s;
}

async function resume(page: Page, s: GameState) {
  await page.addInitScript(() => localStorage.setItem('pass-teaching-done', '1'));
  await keepKitchen(page, s);
  await page.goto('/');
  await page.getByRole('button', { name: /^Resume/ }).click();
}

test('a question never hides a job list, and its card goes when it is answered', async ({ page }) => {
  await resume(page, asked());
  await expect(page.locator('.staffing-card')).toBeVisible();
  await expect(page.locator('#status')).toContainText('The clock is slow until you answer.');

  await page.locator('[data-pick="selim"]').tap();
  for (const job of ['grill', 'cold', 'break'])
    await expect(page.locator(`[data-v="${job}"]`)).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.staffing-card')).toHaveCount(0);

  // One line above the jobs leads back to the question.
  await page.locator('[data-question]').tap();
  await expect(page.locator('.staffing-card')).toBeVisible();
  await page.locator('[data-cover=""]').tap();
  await expect(page.locator('.staffing-card')).toHaveCount(0);
  await expect(page.locator('#status')).not.toContainText('Who takes over?');
});

test('the pause button stops the clock, says so, and starts it again', async ({ page }) => {
  await resume(page, asked());
  await page.locator('[data-cover=""]').tap();
  const button = page.locator('#pause');
  await button.tap();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#status')).toContainText('The kitchen is paused.');
  const stood = await page.locator('#clock').textContent();
  await page.waitForTimeout(2500);
  await expect(page.locator('#clock')).toHaveText(stood ?? '');
  await button.tap();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#clock')).not.toHaveText(stood ?? '', { timeout: 30_000 });
});

test('the menu shows which speed is chosen', async ({ page }) => {
  await resume(page, asked());
  await page.locator('#game-menu').tap();
  const speeds = page.locator('#menu-speed button');
  await expect(speeds.and(page.locator('[aria-pressed="true"]'))).toHaveCount(1);
  await speeds.last().tap();
  await expect(speeds.last()).toHaveAttribute('aria-pressed', 'true');
  await expect(speeds.and(page.locator('[aria-pressed="true"]'))).toHaveCount(1);
});

test('the closing page of Saturday starts with the bill', async ({ page }) => {
  const s = firstSunday();
  s.phase = 'evening';
  s.sunday = null;
  await resume(page, s);
  const first = page.locator('.evening-page .page-body > h2 + *');
  await expect(first).toHaveClass(/bill-result/);
  await expect(first).toContainText('The bank was paid.');
});
