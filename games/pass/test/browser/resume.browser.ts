/** Saves in a real browser: coming back, two windows, and a save from an earlier version. */
import { expect, type Page, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
const quiet = async (page: Page) => {
  await page.addInitScript(() => localStorage.setItem('hf-lab-recording-off', '1'));
  await page.route('https://human.adamwhite.work/**', (route) => route.abort());
};
const start = async (page: Page) => {
  await page.goto('/');
  await page.locator('#new').click();
  await expect(page.locator('.people-board')).toBeVisible({ timeout: 60_000 });
};
const changePlan = async (page: Page) => {
  await page.locator('#open-service').click();
  await expect(page.locator('#clock')).toBeVisible({ timeout: 60_000 });
};
const saved = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('pass-journal');
        open.onsuccess = () => {
          const read = open.result.transaction('head', 'readonly').objectStore('head').get('kitchen');
          read.onsuccess = () => {
            resolve(read.result?.stamp?.revision ?? 0);
            open.result.close();
          };
        };
        open.onerror = () => resolve(0);
      }),
  );

test('a kitchen comes back where it was after the page is closed', async ({ page }) => {
  test.setTimeout(180_000);
  await quiet(page);
  await start(page);
  const before = await saved(page);
  await changePlan(page);
  await expect.poll(() => saved(page), { timeout: 60_000 }).toBeGreaterThan(before);
  await page.reload();
  await page.locator('#cont').click();
  await expect(page.locator('#clock')).toBeVisible({ timeout: 30_000 });
});

test('a window left behind cannot replace the later save, and says so', async ({ context }) => {
  test.setTimeout(180_000);
  const first = await context.newPage();
  await quiet(first);
  await start(first);
  await expect.poll(() => saved(first)).toBeGreaterThan(0);
  const second = await context.newPage();
  await quiet(second);
  await second.goto('/');
  await second.locator('#cont').click();
  const before = await saved(second);
  await changePlan(second);
  await expect.poll(() => saved(second), { timeout: 60_000 }).toBeGreaterThan(before);
  await first.bringToFront();
  await changePlan(first);
  await expect(first.locator('.moved-on')).toContainText('moved on in another window', { timeout: 60_000 });
  const later = await saved(first);
  await first.locator('.moved-on button').click();
  await first.locator('#cont').click();
  await expect(first.locator('#clock')).toBeVisible({ timeout: 30_000 });
  expect(await saved(first)).toBeGreaterThanOrEqual(later);
});

test('a save from an earlier version gets one plain page and no wait', async ({ page }) => {
  await quiet(page);
  await page.addInitScript(() =>
    localStorage.setItem('pass-save-hf4-2', '{"format":2,"seed":1,"inputs":[]}'),
  );
  await page.goto('/');
  await expect(page.locator('.old-save')).toContainText('earlier version of the game');
  await expect(page.locator('#cont')).toHaveCount(0);
  await expect(page.locator('#new')).toBeVisible();
});

test('a press made just before the page closes is still there', async ({ page }) => {
  test.setTimeout(120_000);
  await quiet(page);
  await start(page);
  // The page goes in the same moment as the press shows, long before an ordinary save would run.
  const gone = page.waitForEvent('load');
  await page
    .evaluate(() => {
      const shown = new MutationObserver(() => {
        if (!document.querySelector('#clock')) return;
        shown.disconnect();
        location.reload();
      });
      shown.observe(document.body, { childList: true, subtree: true });
      document.querySelector<HTMLButtonElement>('#open-service')?.click();
    })
    .catch(() => {});
  await gone;
  await page.locator('#cont').click();
  await expect(page.locator('#clock')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#open-service')).toHaveCount(0);
});

test('a double press on New game begins one kitchen', async ({ page }) => {
  test.setTimeout(120_000);
  await quiet(page);
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    const kitchens: string[] = [];
    Object.assign(window, { kitchens });
    IDBObjectStore.prototype.put = function (value, key) {
      const kitchen = (value?.record ?? value)?.stamp?.kitchen;
      if (kitchen && !kitchens.includes(kitchen)) kitchens.push(kitchen);
      return put.call(this, value, key);
    };
  });
  const failures: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('New game failed')) failures.push(message.text());
  });
  await page.goto('/');
  // Both presses land before the page has had a moment to change.
  await page.locator('#new').evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(page.locator('.people-board')).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(3000);
  await expect(page.locator('.working')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { kitchens: string[] }).kitchens.length)).toBe(1);
  // Without the guard the second start breaks the first, and the player reads that the game could not start.
  expect(failures).toEqual([]);
});
