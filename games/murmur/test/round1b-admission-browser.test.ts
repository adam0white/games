import { createServer } from 'vite';
import { expect, it } from 'vitest';
import { launchBrowser } from './browser.ts';

it('resumes the last good notebook after a failed choice and pagehide on a phone', async () => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  try {
    const origin = server.resolvedUrls?.local[0];
    if (!origin) throw new Error('Expected the Vite test address');
    const browser = await launchBrowser();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      // Exercise the synchronous checkpoint used when reloading before gzip finishes.
      await page.addInitScript(() => {
        Object.defineProperty(window, 'CompressionStream', {
          value: class {
            constructor() {
              throw new Error('Keep the synchronous checkpoint for this test');
            }
          },
        });
      });
      await page.route('**/src/sim/hf4-offers.ts*', async (route) => {
        const response = await route.fetch();
        const source = await response.text();
        const before = 'actionId: choice.action,';
        if (!source.includes(before)) throw new Error('Could not inject the invalid HF offer');
        await route.fulfill({
          status: response.status(),
          contentType: 'application/javascript',
          body: source.replace(
            before,
            'actionId: window.__rejectMurmurOffer ? "unregistered-action" : choice.action,',
          ),
        });
      });
      await page.goto(origin);
      await page.locator('#new').click();
      const choice = page.locator('.opt').first();
      await choice.waitFor();
      const saved = await page.evaluate(async () => {
        window.__murmur.fast = true;
        await window.__murmur.flushSave();
        Object.defineProperty(window, '__rejectMurmurOffer', { value: true });
        return localStorage.getItem('murmur-save-v1');
      });
      expect(JSON.parse(saved ?? 'null')).toMatchObject({ format: 'murmur-replay-save/1' });
      await page.waitForTimeout(800);
      await choice.tap();
      await expect.poll(() => page.locator('#admission-error').textContent()).toContain('saved notebook');
      await page.evaluate(async () => {
        window.dispatchEvent(new PageTransitionEvent('pagehide'));
        await window.__murmur.flushSave();
      });
      expect(await page.evaluate(() => localStorage.getItem('murmur-save-v1'))).toBe(saved);
      expect(errors).toEqual([]);

      await page.reload();
      await page.locator('#cont').click();
      await page.locator('.opt').first().waitFor();
      expect(await page.evaluate(() => window.__murmur.state?.inputs)).toEqual([]);
      expect(await page.evaluate(() => window.__murmur.state?.card?.moment)).toBe('alarm-1');
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
}, 120_000);
