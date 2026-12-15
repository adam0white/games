/** Tonight's plan on a phone, and the button that keeps last night's plan. */
import { expect, type Page, test } from '@playwright/test';
import { advance } from '../../src/sim/host-policy.ts';
import { boardDefaults, type GameState, newGame } from '../../src/sim/kitchen.ts';
import { keepKitchen } from './kitchen-save.ts';

test.use({ serviceWorkers: 'block' });
function secondNight(): GameState {
  const s = newGame(42);
  while (s.night < 2 || s.phase !== 'board') advance(s, 'ask');
  return s;
}
async function resume(page: Page, s: GameState) {
  await page.route('https://human.adamwhite.work/**', (route) => route.fulfill({ status: 204, body: '' }));
  await keepKitchen(page, s);
  await page.goto('/');
  await page.locator('#cont').click();
  await expect(page.locator('.board-row').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const [width, height] of [
  [320, 690],
  [360, 690],
  [390, 844],
] as const) {
  test(`the plan fits a phone at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await resume(page, secondNight());
    const inside = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await inside()).toBe(true);
    expect(await page.locator('.board-body').evaluate((el) => el.scrollTop)).toBe(0);
    await expect(page.locator('#open-service')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#same-board')).toBeInViewport({ ratio: 1 });
    // The last cook's card can be read to its end, above the buttons.
    const last = page.locator('.board-row').last();
    await last.evaluate((el) => el.scrollIntoView({ block: 'end' }));
    const card = await last.boundingBox();
    const actions = await page.locator('#board-form > .actions').boundingBox();
    if (!card || !actions) throw new Error('Expected the last card and the buttons');
    expect(card.y + card.height).toBeLessThanOrEqual(actions.y + 1);

    await page.locator('[data-board-cook="selim"] .board-change').click();
    const choices = page.locator('.board-editor .board-chips button');
    const boxes = await choices.evaluateAll((buttons) =>
      buttons.map((button) => {
        const { x, y, width, height } = button.getBoundingClientRect();
        return { label: button.textContent ?? '', x, y, width, height };
      }),
    );
    expect(boxes.length).toBeGreaterThan(5);
    for (const [i, a] of boxes.entries()) {
      expect(a.height, a.label).toBeGreaterThanOrEqual(44);
      expect(a.width, a.label).toBeGreaterThanOrEqual(44);
      for (const b of boxes.slice(i + 1))
        expect(
          a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height,
          `${a.label} over ${b.label}`,
        ).toBe(false);
    }
    expect(await inside()).toBe(true);
    await page.locator('.board-editor [data-field="break"]:not([aria-pressed="true"])').first().click();
    await expect(page.locator('#board-done')).toBeInViewport({ ratio: 1 });
    await page.locator('#board-done').click();
    await expect(page.locator('#ask-board')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#same-board')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#open-service')).toHaveCount(0);
  });
}

test('“Same plan as last night” drops the changes and asks the cooks in one tap', async ({ page }) => {
  test.setTimeout(90_000);
  const s = secondNight();
  const lastNight = boardDefaults(s).map(({ cook, station, breakAt }) => ({ cook, station, breakAt }));
  await resume(page, s);
  await page.locator('[data-board-cook="selim"] .board-change').click();
  await page.locator('.board-editor [data-field="station"]:not([aria-pressed="true"])').first().click();
  await page.locator('#board-done').click();
  await expect(page.locator('#ask-board')).toBeVisible();
  await page.locator('#same-board').click();
  await expect(page.locator('#open-service')).toBeEnabled();
  await expect(page.locator('#ask-board')).toHaveCount(0);
  await expect(page.locator('.board-answer')).toHaveCount(lastNight.length);
  const board = await page.evaluate(async () => {
    const path = '/pass/src/ui/app.ts';
    const { _debug } = await import(path);
    const rows = _debug.state.board.rows as { cook: string; station: string; breakAt: number }[];
    return rows.map(({ cook, station, breakAt }) => ({ cook, station, breakAt }));
  });
  expect(board).toEqual(lastNight);
});
