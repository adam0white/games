/** The phone call in a real browser: it opens by itself once, can be left and heard again, and touches no other save. */
import type { Browser, Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { encode } from '../src/campaign/halil/save.ts';
import { accepts, apply, begin, type Input } from '../src/campaign/halil/view.ts';
import { launchBrowser } from './browser.ts';

let server: ViteDevServer;
let browser: Browser;
let url = '';
beforeAll(async () => {
  server = await createServer({
    server: { port: 0, host: '127.0.0.1' },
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

const month = (): Input[] => {
  let s = begin();
  const inputs: Input[] = [];
  while (s.step.kind !== 'last') {
    const input = accepts(s).includes('quiet') ? 'quiet' : 'go';
    s = apply(s, input);
    inputs.push(input);
  }
  return inputs;
};
const WEEK = JSON.stringify({ owned: true, blamed: false, calls: 3 });
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
async function open(page: Page, saves: Record<string, string>) {
  await page.goto(url);
  await page.evaluate((given) => {
    for (const [key, value] of Object.entries(given)) localStorage.setItem(key, value);
  }, saves);
  await page.reload();
}
/** Reads to the end of the page, then answers. */
async function answer(page: Page, id: string) {
  await page.waitForTimeout(380);
  for (let n = 0; n < 8 && (await page.locator(`${id}[data-held]`).count()); n++) {
    await page.locator(id).click();
    await page.waitForTimeout(380);
  }
  await page.locator(id).click();
}

for (const [width, height] of [
  [360, 640],
  [1280, 800],
] as const)
  it(`opens by itself once and is kept, at ${width}`, async () => {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const shot = async (name: string) => {
      if (process.env.MURMUR_SHOTS)
        await page.screenshot({ path: `${process.env.MURMUR_SHOTS}/call-${name}-${width}.png` });
    };
    try {
      const halil = encode(month());
      await open(page, { 'murmur-finished-v1': WEEK, 'murmur-halil-v1': halil });
      await page.getByRole('heading', { name: 'A phone call' }).waitFor();
      await page.waitForTimeout(900);
      await shot('open');
      await answer(page, '#hl-go');
      // Dilan had owned her mistake, so she is ready to ring without you.
      await page.locator('[data-cue="ready"]').waitFor();
      await page.waitForTimeout(900);
      await shot('ring');
      for (const id of ['#hl-quiet', '#hl-text'])
        expect(await page.locator(id).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await answer(page, '#hl-quiet');
      expect(await page.locator('#hl-text').innerText()).toContain(
        'She has dialled before she has sat down.',
      );
      // Left here, the title page comes, and the call does not open by itself again.
      await page.locator('#call-leave').click();
      await page.locator('#call').waitFor();
      await page.reload();
      await page.locator('#call').click();
      expect(await page.locator('#hl-text').innerText()).toContain(
        'She has dialled before she has sat down.',
      );
      await answer(page, '#hl-go');
      await page.waitForTimeout(900);
      await shot('plain');
      await answer(page, '#call-say');
      await answer(page, '#hl-go');
      await answer(page, '#call-say');
      await answer(page, '#hl-go');
      expect(await page.locator('#call-say').count()).toBe(0);
      await page.waitForTimeout(900);
      await shot('stay');
      await answer(page, '#hl-quiet');
      await answer(page, '#hl-go');
      await page.waitForTimeout(900);
      await shot('last');
      expect(await page.locator('#hl-text').innerText()).toContain('On this call you said two things.');
      expect(await stored(page, 'murmur-halil-v1')).toBe(halil);
      expect(await stored(page, 'murmur-finished-v1')).toBe(WEEK);
      expect(await stored(page, 'murmur-week-v1')).toBeNull();
      await page.locator('#call-end').click();
      await page.locator('#new').waitFor();
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 120_000);

it('does not open while one of the stories is unfinished', async () => {
  const page = await browser.newPage();
  try {
    await open(page, { 'murmur-finished-v1': WEEK, 'murmur-halil-v1': encode(month().slice(0, -1)) });
    await page.locator('#new').waitFor();
    expect(await page.locator('#call').count()).toBe(0);
  } finally {
    await page.close();
  }
}, 60_000);
