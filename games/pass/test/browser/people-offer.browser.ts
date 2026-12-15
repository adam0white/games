import { expect, test } from '@playwright/test';

test('People offer displays its answer and explains its disabled state', async ({ page }) => {
  await page.route('https://human.adamwhite.work/**', (route) => route.fulfill({ status: 204, body: '' }));
  await page.clock.install();
  await page.goto('/');
  await page.locator('#new').click();
  await page.locator('#people').click();
  const people = page.getByRole('dialog', { name: 'People', exact: true });
  const offer = people.getByRole('button', { name: /Selim offers to share/ });
  await offer.click();
  await expect(people.getByRole('status')).toContainText('Nobody’s initials');
  await expect(offer).toBeDisabled();
  await expect(people).toContainText('already heard');
  await people.locator('#people-close').click();
  await page.locator('#open-service').click();
  await expect(page.locator('.service')).toBeVisible();
});
