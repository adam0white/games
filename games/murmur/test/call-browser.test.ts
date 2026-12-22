/** The phone call in a real browser: it opens by itself once, can be left and heard again, and touches no other save. */
import type { Browser, Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { CALL_SAVE } from '../src/campaign/call/save.ts';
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
/** Waits for the page turn guard, then answers. */
async function answer(page: Page, id: string) {
  await page.waitForTimeout(380);
  const button = page.locator(id);
  if (await button.evaluate((el) => el.matches('#hl-go, #hl-quiet.primary, #call-end')))
    await page.locator('#hl-text').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
  await button.click();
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
      expect(await page.locator('#hl-text').innerText()).toContain('That tick is mine. I’ll ring him.');
      // Left here, the title page comes, and the call does not open by itself again.
      await page.locator('#call-leave').click();
      await page.locator('#call').waitFor();
      await page.reload();
      await page.locator('#call').click();
      expect(await page.locator('#hl-text').innerText()).toContain('That tick is mine. I’ll ring him.');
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
      expect(await page.locator('#hl-text').innerText()).toContain('Dilan rings Mum.');
      expect(await page.locator('#hl-text').innerText()).toContain('Halil eats at the counter.');
      const played = JSON.parse((await stored(page, CALL_SAVE.combined)) ?? 'null');
      expect(played.taps.filter((tap: string) => tap === 'say')).toHaveLength(2);
      expect(await stored(page, 'murmur-halil-v1')).toBe(halil);
      expect(await stored(page, 'murmur-finished-v1')).toBe(WEEK);
      expect(await stored(page, 'murmur-week-v1')).toBeNull();
      await answer(page, '#call-end');
      await page.locator('#new').waitFor();
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 120_000);

for (const [width, height] of [
  [390, 844],
  [1280, 800],
] as const)
  it(`can be read both ways at its own address, and then leaves no trace, at ${width}`, async () => {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const text = () => page.locator('#hl-text').innerText();
    const shot = async (name: string) => {
      await page.waitForTimeout(900);
      if (process.env.MURMUR_SHOTS)
        await page.screenshot({ path: `${process.env.MURMUR_SHOTS}/with-call-${name}-${width}.png` });
    };
    const silent = async (first: string) => {
      await answer(page, '#hl-go');
      await answer(page, '#hl-quiet');
      expect(await text()).toContain(first);
      for (const id of ['#hl-go', '#hl-quiet', '#hl-go', '#hl-quiet', '#hl-go', '#hl-quiet', '#hl-go'])
        await answer(page, id);
      await page.locator('#call-end').waitFor();
    };
    try {
      // One story finished is not enough, and what is stored of it stays as it was.
      await page.goto(url);
      await page.locator('#new').waitFor();
      await page.evaluate((week) => localStorage.setItem('murmur-finished-v1', week), WEEK);
      await page.goto(`${url}?with=call`);
      await page.getByRole('heading', { name: 'A phone call' }).waitFor();
      const before = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
      await shot('open');
      await silent('That tick is mine. I’ll ring him.');
      await shot('last');
      await page.locator('#call-again').click();
      await silent('That tick is mine. I’ll ring him.');
      await answer(page, '#call-other');
      await silent('She leaves the box in the cage');
      await shot('last-other');
      expect(await page.locator('.hl-warn').count()).toBe(0);
      expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))).toBe(before);
      expect(await stored(page, CALL_SAVE.delivery)).toBeNull();
      expect(await stored(page, CALL_SAVE.collection)).toBeNull();
      expect(await stored(page, CALL_SAVE.combined)).toBeNull();
      await answer(page, '#call-end');
      await page.locator('#new').waitFor();
      expect(new URL(page.url()).search).toBe('');
      expect(await page.locator('#call').count()).toBe(0);
      await page.reload();
      await page.locator('#new').waitFor();
      expect(await page.locator('.halil').count()).toBe(0);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 180_000);

it('takes the facts of this device at its own address once both stories are finished', async () => {
  const page = await browser.newPage();
  try {
    const week = JSON.stringify({ owned: false, blamed: true, calls: 0 });
    await open(page, { 'murmur-finished-v1': week });
    await page.evaluate((halil) => localStorage.setItem('murmur-halil-v1', halil), encode(month()));
    await page.goto(`${url}?with=call`);
    await answer(page, '#hl-go');
    await page.locator('[data-cue="waiting"]').waitFor();
    const kept = JSON.parse((await stored(page, CALL_SAVE.combined)) ?? 'null');
    expect(kept).toMatchObject({ before: { owned: false, blamed: true, calls: 0 }, taps: ['go'] });
    for (let n = 0; n < 4; n++) {
      await answer(page, '#hl-quiet');
      await answer(page, '#hl-go');
    }
    const played = await stored(page, CALL_SAVE.combined);
    // The other way round is only for reading, so it never replaces the call that was played.
    await answer(page, '#call-other');
    await answer(page, '#hl-go');
    await page.locator('[data-cue="ready"]').waitFor();
    expect(await stored(page, CALL_SAVE.combined)).toBe(played);
  } finally {
    await page.close();
  }
}, 120_000);

it('scrolls the call text separately and advances on the first Go on press', async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
  try {
    await page.goto(`${url}?with=call`);
    const text = page.locator('#hl-text');
    await text.locator('.hl-copy').evaluate((el) => {
      const tail = document.createElement('p');
      tail.style.paddingTop = '1200px';
      tail.textContent = 'The last line.';
      el.append(tail);
    });
    await page.locator('#hl-text.has-more').waitFor();
    await text.press('PageDown');
    await page.locator('#hl-text.has-above.has-more').waitFor();
    expect(await page.locator('.halil').getAttribute('data-step')).toBe('open');
    await answer(page, '#hl-go');
    expect(await page.locator('.halil').getAttribute('data-step')).toBe('card');
    expect(await page.locator('#call-say').getAttribute('aria-describedby')).toBe('hl-counter');
    expect(await page.locator('#hl-quiet').getAttribute('aria-describedby')).toBe('hl-counter');
  } finally {
    await page.close();
  }
}, 60_000);

it('plays the script in the address and returns to a finished save of the other script', async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
  try {
    const finished = JSON.stringify({
      format: 'murmur-call/2',
      variant: 'delivery',
      before: { owned: true, blamed: false, calls: 3, plain: false, call: false, door: false },
      taps: ['go', 'quiet', 'go', 'quiet', 'go', 'quiet', 'go', 'quiet', 'go'],
      savedAt: 1,
    });
    await open(page, {
      [CALL_SAVE.delivery]: finished,
      'murmur-finished-v1': WEEK,
      'murmur-halil-v1': encode(month()),
    });
    await page.locator('#new').waitFor();
    await page.goto(`${url}?with=call`);
    await answer(page, '#hl-go');
    expect(await page.locator('#call-say').textContent()).toContain('Put your name beside the tick.');
    expect(await stored(page, CALL_SAVE.delivery)).toBe(finished);
    await page.goto(`${url}?with=call&call=collection`);
    await expect.poll(() => page.locator('#hl-text').textContent()).toContain('waiting to be collected');
    await answer(page, '#hl-go');
    await answer(page, '#hl-quiet');
    expect(await page.locator('#hl-text').textContent()).toContain('She dials in front of Ece.');
    expect(await stored(page, CALL_SAVE.delivery)).toBe(finished);
    await page.goto(`${url}?with=call&call=delivery`);
    await page.locator('#call-end').waitFor();
    await page.goto(`${url}?with=call&call=collection`);
    await expect.poll(() => page.locator('#hl-text').textContent()).toContain('She dials in front of Ece.');
  } finally {
    await page.close();
  }
}, 120_000);

it('offers an old call on the title and starts it from the beginning', async () => {
  const page = await browser.newPage();
  try {
    const legacy = JSON.stringify({
      format: 'murmur-call/1',
      before: { owned: false, blamed: false, calls: 3, plain: false, call: false, door: false },
      taps: ['go', 'quiet'],
    });
    await open(page, { 'murmur-call-v1': legacy });
    await page.locator('#call').click();
    await page.getByRole('heading', { name: 'A phone call' }).waitFor();
    expect(await stored(page, CALL_SAVE.delivery)).toBeNull();
    expect(await stored(page, CALL_SAVE.collection)).toBeNull();
    expect(await stored(page, CALL_SAVE.combined)).toBeNull();
    expect(await stored(page, 'murmur-call-v1')).toBe(legacy);
  } finally {
    await page.close();
  }
}, 60_000);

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
