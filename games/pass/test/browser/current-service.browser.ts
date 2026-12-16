/** The board and the service page with a kitchen in the middle of the story, and a save that fails. */
import { expect, type Page, test } from '@playwright/test';
import { advance } from '../../src/sim/host-policy.ts';
import { boardDefaults, type GameState, newGame, openAt, queueInput, step } from '../../src/sim/kitchen.ts';
import { keepKitchen, keptKitchen } from './kitchen-save.ts';

test.use({ serviceWorkers: 'block' });
async function resume(page: Page, s: GameState) {
  await page.route('https://human.adamwhite.work/**', (route) => route.fulfill({ status: 204, body: '' }));
  await page.clock.install();
  await keepKitchen(page, s);
  await page.goto('/');
  await page.locator('#cont').click();
  await expect(page.locator('.title-page')).toHaveCount(0);
}
function opened() {
  const s = newGame(42);
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  return s;
}

test('a changed break keeps the chosen cover and the other cooks’ plans', async ({ page }) => {
  test.setTimeout(90_000);
  const s = newGame(42);
  while (s.night < 2) advance(s, 'ask');
  await resume(page, s);
  const rows = page.locator('.board-row');
  await rows.first().locator('.board-change').click();
  await page.locator('[data-field="cover"][data-value="rafi"]').click();
  await page.locator('[data-field="break"][data-value="1260"]').click();
  await page.locator('#board-done').click();
  await expect(rows.first()).toContainText('21:00');
  await expect(rows.first()).toContainText('You will ask Rafi to cover the grill');
  await expect(rows.nth(1)).toContainText('Dilek’s planned meal break is 18:35–18:55 at the cold side.');
});

test('a payment is in the till and in the earlier conversations, and not a line of its own', async ({
  page,
}) => {
  const s = opened();
  while (!s.tickets.some((ticket) => ticket.status === 'served')) step(s);
  const receipt = s.said.findLast((line) => line.text.includes(' added to the till.'));
  if (!receipt) throw new Error('Expected a paid order');
  await resume(page, s);
  await expect(page.locator('.till-bar')).toContainText(`₺${s.till}`);
  await expect(page.getByText(receipt.text)).toBeHidden();
  await page.locator('.earlier > summary').click();
  await expect(page.locator('.earlier').getByText(receipt.text)).toBeVisible();
});

test('the journal leaves out a line from an earlier night', async ({ page }) => {
  const s = opened();
  s.said.push({
    at: openAt(s.night) - 10,
    who: 'narrator',
    text: 'Yesterday Selim left the kitchen.',
    kind: 'journal',
  });
  await resume(page, s);
  await expect(page.locator('.journal')).toContainText('cold side until 18:35');
  await expect(page.locator('.journal')).not.toContainText('Yesterday Selim');
});

test('a save that fails says so, keeps the one before it, and the next try works', async ({ page }) => {
  await page.goto('/');
  await page.locator('#new').click();
  await expect(page.locator('#open-service')).toBeVisible();
  await expect.poll(async () => (await keptKitchen(page)).revision).toBeGreaterThan(0);
  const before = await keptKitchen(page);
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = original.apply(this, args);
      if (args[1] === 'readwrite') {
        IDBDatabase.prototype.transaction = original;
        queueMicrotask(() => tx.abort());
      }
      return tx;
    };
  });
  await page.locator('#game-menu').click();
  await expect(page.locator('#save-result')).toContainText('could not save');
  expect(await keptKitchen(page)).toEqual(before);
  await page.locator('#menu-back').click();
  await page.locator('#game-menu').click();
  await expect(page.locator('#save-result')).toContainText('The game is saved');
  expect((await keptKitchen(page)).revision).toBeGreaterThan(before.revision);
});

test('a cook’s condition is told in words, without numbers', async ({ page }) => {
  await page.goto('/');
  await page.locator('#new').click();
  await page.locator('#people').click();
  const condition = page.getByRole('region', { name: 'My current condition' });
  await expect(condition).toContainText('I feel');
  expect(await condition.textContent()).not.toMatch(/[0-9]|valence|arousal|successRate/);
});
