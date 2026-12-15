/** A window half a laptop wide, where controls and page text once met. */
import type { Browser, Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { launchBrowser } from './browser.ts';

let browser: Browser;
let server: ViteDevServer;
let page: Page;
beforeAll(async () => {
  server = await createServer({ server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  browser = await launchBrowser();
  page = await browser.newPage({ viewport: { width: 500, height: 844 } });
  await page.goto(server.resolvedUrls?.local[0] ?? '');
  await page.waitForFunction(() => window.__murmur);
  await page.evaluate(() => window.__murmur.ready);
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

/** Anything on the page that can scroll sideways. */
const sideways = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('#app, #app *')]
      .filter((el) => ['auto', 'scroll'].includes(getComputedStyle(el).overflowX))
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.className || el.id),
  );

it('keeps the status, the journal and the way onward apart on the last choice of a day', async () => {
  await page.evaluate(() => {
    const m = window.__murmur;
    m.fast = true;
    m.start(17);
  });
  await page.locator('#hush').waitFor();
  expect(await sideways()).toEqual([]);
  await page.evaluate(() => {
    const m = window.__murmur;
    while ((m.state?.queue.length ?? 0) > 1) m.skipToCard();
    m.fast = false;
    m.say(m.view()?.options[0]?.id ?? '');
  });
  // Nothing is left to choose, so the button names where it goes. The day also ends by itself, and on a slow machine
  // it can end between two steps of a test, so the button is read and pressed in one.
  const label = await page.evaluate(() => {
    const button = document.getElementById('hurry');
    button?.click();
    return button?.textContent?.trim();
  });
  expect(label).toBe('End the day');
  await page.waitForFunction(
    () => document.getElementById('state-words')?.textContent === 'The day is done.',
  );
  const status = await page.locator('#state-words').boundingBox();
  const journal = await page.locator('#journal').boundingBox();
  expect(status!.y + status!.height).toBeLessThanOrEqual(journal!.y);
  expect(await page.locator('#journal').evaluate((el) => getComputedStyle(el).maskImage)).toContain(
    'gradient',
  );
  expect(await sideways()).toEqual([]);
}, 120_000);

it('gives the buttons at the end of the week one width, below the tally', async () => {
  await page.evaluate(() => {
    const m = window.__murmur;
    m.fast = true;
    m.start(17);
    while (m.state?.phase !== 'end')
      if (m.state?.phase === 'evening') m.next();
      else m.skipToCard();
  });
  await page.locator('#again').waitFor({ timeout: 60_000 });
  await page.locator('.final-tally summary').click();
  const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
  const [tally, feedback, fresh] = [await box('#notebook-tally'), await box('#send'), await box('#again')];
  expect(feedback.width).toBe(fresh.width);
  expect(tally.y + tally.height).toBeLessThanOrEqual(feedback.y);
  expect(await sideways()).toEqual([]);
}, 300_000);
