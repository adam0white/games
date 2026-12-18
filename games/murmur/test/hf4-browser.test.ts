/** Current UI smoke through the public diagnostic control; no screenshots or hosted writes. */
import { PEOPLE_ACROSS_GAMES } from '@adam0white/lab-kit';
import { createServer } from 'vite';
import { expect, it } from 'vitest';
import { launchBrowser } from './browser.ts';

for (const viewport of [
  { width: 360, height: 690 },
  { width: 1280, height: 800 },
])
  it(`plays and reloads a current HF4 card at ${viewport.width}×${viewport.height}`, async () => {
    const server = await createServer({ server: { host: '127.0.0.1', port: 0 } });
    await server.listen();
    const browser = await launchBrowser();
    try {
      const page = await browser.newPage({ viewport });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(server.resolvedUrls!.local[0]!);
      expect(PEOPLE_ACROSS_GAMES).toBe('People across games');
      await page.locator('#menu').click();
      await page.getByText('More tools', { exact: true }).click();
      await expect(
        page.getByRole('link', { name: PEOPLE_ACROSS_GAMES, exact: true }).getAttribute('href'),
      ).resolves.toBe('https://human.adamwhite.work/lab/people/');
      await page.locator('#bp-close').click();
      await page.evaluate(() => {
        window.__murmur.fast = true;
        window.__murmur.start(17);
      });
      await page.locator('#hush').waitFor();
      const first = await page.evaluate(() => window.__murmur.view()!.id);
      await page.evaluate(() => {
        const v = window.__murmur.view()!;
        window.__murmur.say(v.options[0]!.id);
      });
      await page.waitForFunction((id) => Boolean(window.__murmur.state?.chosen[id]), first);
      // No wait: the choice is in the log, and the copy may not hold it yet.
      await page.reload();
      await page.locator('#cont').click();
      await page.waitForFunction(() => window.__murmur.state?.version === '0.15.0');
      expect(await page.evaluate((id) => window.__murmur.state?.chosen[id], first)).toBeTruthy();
      expect(errors).toEqual([]);
    } finally {
      await browser.close();
      await server.close();
    }
  }, 120000);
