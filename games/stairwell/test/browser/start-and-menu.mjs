import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const preview = new URL(process.env.STAIRWELL_TEST_URL ?? 'http://127.0.0.1:5179/stairwell/');
const play = new URL(preview.pathname, 'https://play.adamwhite.work');
const identityOrigin = 'https://human.adamwhite.work';
const browser = await chromium.launch({ headless: true });

async function withFreshPhone(bridge, test) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: 'block',
  });
  try {
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      // The SDK only opens the history bridge on a supported game origin.
      // Fulfill that origin from the local preview without reaching production.
      if (url.origin === play.origin) {
        const response = await route.fetch({ url: new URL(url.pathname + url.search, preview).href });
        await route.fulfill({ response });
      } else if (url.origin === identityOrigin && bridge === 'silent') {
        await route.fulfill({ contentType: 'text/html', body: '<html lang="en"></html>' });
      } else {
        await route.abort();
      }
    });
    const page = await context.newPage();
    await page.goto(play.href, { waitUntil: 'domcontentloaded' });
    await test(page);
  } finally {
    await context.close();
  }
}

async function assertMonday(page) {
  await page.locator('[data-a=go]').waitFor({ timeout: 10_000 });
  assert.match(await page.locator('.topbar-words').textContent(), /Monday/);
  assert.equal(await page.getByRole('dialog', { name: 'The new game could not start.' }).count(), 0);
}

try {
  await withFreshPhone('blocked', async (page) => {
    await page.getByRole('button', { name: 'Begin on Monday', exact: true }).tap();
    await assertMonday(page);
    await page.getByText('This game starts with local residents.', { exact: true }).waitFor();
    assert.equal(await page.locator('iframe[title="Fictional person shelf"]').count(), 0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Check and continue', exact: true }).tap();
    await assertMonday(page);
    assert.equal(await page.locator('iframe[title="Fictional person shelf"]').count(), 0);
  });

  await withFreshPhone('blocked', async (page) => {
    const other = page.getByRole('button', { name: /Other ways to begin/ });
    await other.tap();
    const ways = page.getByRole('dialog', { name: 'Other ways to begin' });
    await ways.getByRole('button', { name: 'People across games' }).tap();
    const people = page.getByRole('dialog', { name: 'People across games' });
    assert.equal(
      await people.getByRole('link', { name: /Open the character shelf/ }).getAttribute('target'),
      '_blank',
    );
    await people.getByRole('button', { name: 'Back to game' }).tap();
    await ways.getByRole('button', { name: 'Back to game' }).tap();

    await page.getByRole('button', { name: 'Game menu' }).tap();
    const menu = page.getByRole('dialog', { name: 'Game menu' });
    await menu.getByRole('button', { name: 'Lab privacy' }).tap();
    await page
      .getByRole('dialog', { name: 'Lab privacy' })
      .getByRole('button', { name: 'Back to game' })
      .tap();
    await menu.getByRole('button', { name: 'Feedback' }).tap();
    await page
      .getByRole('dialog', { name: 'Feedback' })
      .getByRole('button', { name: 'Back', exact: true })
      .tap();
    await menu.getByRole('button', { name: 'Back', exact: true }).tap();
    await other.tap();
    await ways.getByRole('link', { name: 'Play a saved file' }).tap();
    await page.getByRole('link', { name: 'Back to The Stairwell' }).tap();
    await page.getByRole('button', { name: 'Begin on Monday', exact: true }).waitFor();
  });

  for (const [bridge, choice] of [
    ['blocked', 'Begin with earlier character history'],
    ['silent', 'Play four weeks with earlier character history'],
  ]) {
    await withFreshPhone(bridge, async (page) => {
      await page.getByRole('button', { name: /Other ways to begin/ }).tap();
      await page.getByRole('button', { name: choice, exact: true }).tap();
      await assertMonday(page);
      assert.equal(await page.locator('iframe[title="Fictional person shelf"]').count(), 1);
      const notice = page.getByText(
        'Shared history is unavailable, so this game starts with local residents.',
        {
          exact: true,
        },
      );
      assert.equal(await notice.count(), 1);
      await notice.waitFor({ state: 'visible' });
    });
  }
  console.log('PASS: fresh and saved local starts, history failure and timeout, and menu Back controls');
} finally {
  await browser.close();
}
