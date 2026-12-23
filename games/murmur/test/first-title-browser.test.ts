/** The static title page in a real browser, with the game's own script held back as a slow connection would. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Browser, chromium, type Page } from 'playwright';
import { build, type PreviewServer, preview } from 'vite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { MIDDLING } from '../src/campaign/call/rules.ts';
import { CALL_SAVE } from '../src/campaign/call/save.ts';

let server: PreviewServer;
let browser: Browser;
let origin: string;
const outDir = mkdtempSync(join(tmpdir(), 'two-voices-title-'));
beforeAll(async () => {
  await build({ logLevel: 'silent', build: { outDir, emptyOutDir: true } });
  server = await preview({
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0 },
  });
  origin = server.resolvedUrls?.local[0] ?? '';
  browser = await chromium.launch();
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
  rmSync(outDir, { recursive: true, force: true });
});

/** The page with its game held back, and the way to let the game arrive. */
async function open(page: Page, address = ''): Promise<() => void> {
  let arrive = () => {};
  const held = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.route('https://human.adamwhite.work/**', (route) => route.abort());
  await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
  await page.route('**/assets/app-*.js', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(origin + address, { waitUntil: 'commit' });
  await page.locator('[data-first-start]').waitFor();
  return arrive;
}
const places = (page: Page, button: string) =>
  page.evaluate(
    (selector) =>
      ['h1', '.page-body p', '.title-scene', '.person p', '.lk-telemetry-notice', selector].map((name) => {
        const { x, y, width, height } =
          document.querySelector(name)?.getBoundingClientRect() ?? new DOMRect();
        return [name === selector ? 'button' : name, x, y, width, height];
      }),
    button,
  );

it.each([
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
])(
  'gives way to the game without moving at $width×$height',
  async (viewport) => {
    const page = await browser.newPage({ viewport });
    const arrive = await open(page);
    await page.getByRole('button', { name: 'Start', exact: true }).waitFor();
    const before = await places(page, '[data-first-start]');
    arrive();
    await page.locator('#new').waitFor();
    expect(await places(page, '#new')).toEqual(before);
    expect(await page.locator('[data-first-title]').count()).toBe(0);
    expect(await page.locator('[data-first-late]').count()).toBe(0);
    expect(await page.getByText('We record and link play').count()).toBe(1);
    await page.close();
  },
  60_000,
);

it('keeps an early press, and never offers Start over a saved week', async () => {
  const page = await browser.newPage();
  let arrive = await open(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  expect(await page.locator('[data-first-start]').textContent()).toBe('Opening…');
  arrive();
  await page.locator('#hush').waitFor();
  await page.locator('#hush').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('murmur-week-v1'))).not.toBeNull();

  // Pressing Start early leaves the notice before its four seconds, so mark it as seen here.
  await page.evaluate(() => localStorage.setItem('hf-lab:once:telemetry-notice-v1', '1'));
  arrive = await open(page);
  // The first script has run once it has put away a notice this player has seen; only then would Start be offered.
  await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-first-notice]')?.hidden);
  await page.evaluate(() => indexedDB.databases());
  expect(await page.locator('[data-first-start]').textContent()).toBe('Loading…');
  expect(await page.locator('[data-first-start]').isDisabled()).toBe(true);
  arrive();
  await page.locator('#cont').waitFor();
  expect(await page.locator('.page-actions button').first().textContent()).toContain('Resume');
  await page.close();
}, 90_000);

it('offers no week and claims no recording at an address for another story', async () => {
  const page = await browser.newPage();
  const arrive = await open(page, '?with=call');
  await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-first-notice]')?.hidden);
  expect(await page.locator('[data-first-start]').textContent()).toBe('Loading…');
  arrive();
  await page.getByRole('heading', { name: 'A phone call' }).waitFor();
  expect(await page.getByText('We record and link play').count()).toBe(0);
  expect(await page.getByText('Your choices on this call stay on this device.').isVisible()).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('hf-lab:once:telemetry-notice-v1'))).toBeNull();
  await page.close();
}, 60_000);

it.each(['halil', 'call'])(
  'shows the first recording notice on the %s link',
  async (story) => {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
    if (story === 'call') {
      const startingCall = {
        format: 'murmur-call/2',
        variant: 'combined',
        before: MIDDLING,
        taps: [],
        savedAt: 1,
      };
      await page.addInitScript(({ key, record }) => localStorage.setItem(key, record), {
        key: CALL_SAVE.combined,
        record: JSON.stringify(startingCall),
      });
    }
    const arrive = await open(page, `?with=${story}`);
    expect(await page.locator('[data-first-start]').isDisabled()).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem('hf-lab:once:telemetry-notice-v1'))).toBeNull();
    arrive();
    const disclosure = page
      .locator('.halil')
      .getByText('We record and link play across games on this device; switch Recording off in the menu.');
    await disclosure.waitFor();
    // The notice counts as seen after four seconds in full view, not when it appears.
    await disclosure.scrollIntoViewIfNeeded();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('hf-lab:once:telemetry-notice-v1')), {
        timeout: 15_000,
      })
      .toBe('1');
    await page.reload();
    await page.locator('.halil').waitFor();
    expect(await disclosure.count()).toBe(0);
    await page.close();
  },
  60_000,
);

it('says so when the game cannot be fetched', async () => {
  const page = await browser.newPage();
  await page.route('**/assets/app-*.js', (route) => route.abort());
  await page.goto(origin, { waitUntil: 'commit' });
  await page.getByRole('button', { name: 'The game did not load. Try again' }).waitFor();
  expect(await page.locator('h1').textContent()).toBe('Two Voices');
  await page.close();
}, 60_000);

it.each(['no-preference', 'reduce'] as const)(
  'offers to load the page again when the first script is lost, with %s for motion',
  async (reducedMotion) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion });
    let lost = true;
    await page.route('**/assets/*.js', (route) => (lost ? route.abort() : route.continue()));
    await page.goto(`${origin}?with=halil`, { waitUntil: 'commit' });
    const link = page.locator('[data-first-late]');
    await link.waitFor({ state: 'attached' });
    expect(await link.isVisible()).toBe(false);
    await link.waitFor({ state: 'visible', timeout: 30_000 });
    expect(await page.locator('h1').isVisible()).toBe(true);
    lost = false;
    await link.click();
    // The same address, so the same story.
    await page.locator('.halil').waitFor();
    expect(page.url()).toContain('?with=halil');
    expect(await link.count()).toBe(0);
    await page.close();
  },
  90_000,
);

it('plays Dilan’s week without the later stories, and says when one of them did not arrive', async () => {
  const page = await browser.newPage();
  await page.route('**/assets/campaigns-*.js', (route) => route.abort());
  await page.goto(`${origin}?with=halil`);
  await page.getByText('This part did not load. Check your connection, then reload the page.').waitFor();
  await page.locator('#new').click();
  await page.locator('#hush').waitFor();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.goto(`${origin}?with=halil`);
  await page.getByText('Halil is sixty-one.').waitFor();
  await page.close();
}, 60_000);
