import type { Browser, Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { decode } from '../src/campaign/halil/save.ts';
import { launchBrowser } from './browser.ts';

let server: ViteDevServer;
let browser: Browser;
let url = '';
/** Any bytes will do: Halil's side must not read them, change them or remove them. */
const DILAN = '{"format":"murmur-save/2","not":"a real notebook"}';

beforeAll(async () => {
  server = await createServer({
    server: { port: 0, host: '127.0.0.1', hmr: false, ws: false },
    logLevel: 'error',
  });
  await server.listen();
  url = server.resolvedUrls?.local[0] ?? '';
  browser = await launchBrowser();
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

async function open(page: Page, saves: Record<string, string>) {
  await page.addInitScript((given) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [key, value] of Object.entries(given)) localStorage.setItem(key, value);
  }, saves);
  await page.goto(`${url}?with=halil`);
}
const step = (page: Page) => page.locator('.halil').getAttribute('data-step');
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
const tap = async (page: Page, selector: string) => {
  await page.waitForTimeout(380);
  await page.locator(selector).first().click();
};

describe('Halil in the browser', { timeout: 120_000 }, () => {
  it('plays a day, keeps his place, and leaves Dilan’s notebook byte for byte as it was', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await open(page, { 'murmur-save-v1': DILAN });
    await page.locator('#hl-go').waitFor();
    await tap(page, '#hl-go');
    expect(await page.locator('.hl-cue').getAttribute('data-cue')).toBe('waiting');
    await tap(page, '.hl-say');
    expect(await page.locator('#hl-text').innerText()).toContain('It makes the noise it always made');
    await tap(page, '#hl-go');
    await tap(page, '#hl-quiet');
    expect(await page.locator('#hl-text').innerText()).toContain('Lucky customer');
    await tap(page, '#hl-go');
    // The door: a plain tap would fail today; holding makes him do it.
    await page.waitForTimeout(380);
    await page.locator('.hl-say').first().click({ delay: 750 });
    expect(await page.locator('#hl-text').innerText()).toContain('gas bill');
    const taps = decode(await stored(page, 'murmur-halil-v1'));
    expect(taps.kind === 'ok' && taps.inputs).toEqual(['go', 'say', 'go', 'quiet', 'go', 'insist']);
    await page.reload();
    await page.locator('.halil').waitFor();
    expect(await step(page)).toBe('after');
    expect(await page.locator('#hl-clock').textContent()).toBe('18:20');
    await page.locator('#hl-menu').click();
    await page.locator('#hl-title-page').click();
    await page.locator('#halil-go').waitFor();
    expect(await page.locator('#halil-go').innerText()).toContain('Ramadan 1');
    expect(await stored(page, 'murmur-save-v1')).toBe(DILAN);
    await page.close();
  });

  it('ignores a tap that lands as the page turns', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await open(page, {});
    await page.locator('#hl-go').waitFor();
    await page.waitForTimeout(380);
    await page.evaluate(() => {
      (document.querySelector('#hl-go') as HTMLElement).click();
      (document.querySelector('#hl-quiet') as HTMLElement).click();
    });
    expect(await step(page)).toBe('card');
    await page.close();
  });

  it('never plays or replaces a month made under other rules until asked', async () => {
    const other = '{"format":"murmur-halil/1","rules":"h9","inputs":["go"],"at":""}';
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await open(page, { 'murmur-halil-v1': other, 'murmur-save-v1': DILAN });
    await page.locator('#halil-download').waitFor();
    expect(await stored(page, 'murmur-halil-v1')).toBe(other);
    await page.locator('#halil-again').click();
    await page.locator('#halil-cancel').click();
    expect(await stored(page, 'murmur-halil-v1')).toBe(other);
    await page.locator('#halil-again').click();
    await page.locator('#halil-confirm-go').click();
    await page.locator('.halil').waitFor();
    expect(await step(page)).toBe('open');
    expect(await stored(page, 'murmur-save-v1')).toBe(DILAN);
    await page.close();
  });

  it('keeps every control on the screen and the cue in view at the smallest size', async () => {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
    await open(page, {});
    await page.locator('#hl-go').waitFor();
    await tap(page, '#hl-go');
    for (const selector of ['.hl-cue', '.hl-say', '#hl-quiet', '#hl-scene']) {
      const box = await page.locator(selector).first().boundingBox();
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(320);
      expect((box?.y ?? 0) + (box?.height ?? 999)).toBeLessThanOrEqual(568);
    }
    expect((await page.locator('#hl-scene').boundingBox())?.height).toBeGreaterThanOrEqual(72);
    await page.close();
  });
});
