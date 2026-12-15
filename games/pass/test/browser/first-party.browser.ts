import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

test('first party start shows both Sunday choices and hands over the service before the party sits', async ({
  page,
}) => {
  // The first week is played for real, so the browser's own clock must run.
  test.setTimeout(400_000);
  await page.addInitScript(() => {
    // The practice hints scroll to the button they explain. This test reads the page without them.
    localStorage.setItem('pass-teaching-done', '1');
    Math.random = () => 0;
  });
  await page.goto('/');
  await page.locator('#other-ways').click();
  await page.getByRole('button', { name: 'Begin at the first party', exact: true }).click();
  const nav = page.getByRole('navigation', { name: 'Next week’s parties' });
  await expect(nav).toBeInViewport({ ratio: 1, timeout: 180_000 });
  const links = nav.getByRole('link');
  await expect(links).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    await links.nth(i).click();
    const href = await links.nth(i).getAttribute('href');
    const card = page.locator(href ?? 'missing');
    await card.getByRole('button', { name: 'Promise it', exact: true }).click();
  }
  // Reload on Sunday must preserve the shortcut intent and both promises, the last made a moment ago.
  const leave = page.locator('#open');
  await expect(leave).toHaveText(/^Open on \w+day$/u);
  const label = (await leave.textContent()) ?? 'missing';
  await page.reload();
  await page.locator('#cont').click();
  await expect(leave).toHaveText(label);
  await leave.click();
  await expect(page.locator('#board-form')).toBeVisible({ timeout: 120_000 });
  const open = page.locator('#open-service');
  await expect(open).toHaveText(/\d\d:\d\d/u);
  const time = (await open.textContent())?.match(/\d\d:\d\d/u)?.[0] ?? 'missing';
  await open.click();
  await expect(page.locator('#clock')).toContainText(time, { timeout: 120_000 });
  await expect(page.locator('#caption')).toContainText('You promised');
  await expect(page.locator('#caption')).toContainText(`An experienced helper ran your plan until ${time}.`);
  await expect(page.locator('#caption')).toContainText('Now you run the pass.');
  const handover = await page.locator('#caption .hand').first().textContent();
  await page.reload();
  await page.locator('#cont').click();
  await expect(page.locator('#caption .hand').first()).toHaveText(handover ?? '');
  if (process.env.PASS_SCREENSHOTS === '1')
    await page.screenshot({
      path: join(process.env.PASS_SHOTS || join(tmpdir(), 'pass-shots'), 'first-party-phone.png'),
    });
});
