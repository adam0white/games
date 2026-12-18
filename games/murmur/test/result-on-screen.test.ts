/** A choice and what came of it are on the screen together, and stay there long enough to read. */
import type { Browser, Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { launchBrowser, waitsForGame } from './browser.ts';

let browser: Browser;
let server: ViteDevServer;
beforeAll(async () => {
  server = await createServer({ server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  browser = await launchBrowser();
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

async function firstCard(): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await page.clock.install();
  await page.goto(server.resolvedUrls?.local[0] ?? '');
  await waitsForGame(page);
  await page.evaluate(() => window.__murmur.ready);
  await page.evaluate(() => window.__murmur.start(17));
  await page.locator('#hush').waitFor();
  await page.clock.runFor(500);
  return page;
}

it('shows what came of a choice at once, and not the words just read on the card', async () => {
  const page = await firstCard();
  try {
    const scene = await page.locator('#card-text .scene').innerText();
    await page.locator('[data-o="up"]').click();
    const journal = page.locator('#journal');
    // The clock has not been run: nothing here needed a wait.
    expect(await journal.innerText()).toContain('She was up before the second alarm.');
    expect(await journal.innerText()).not.toContain(scene);
    expect(await page.locator('#hurry').innerText()).toBe('Next choice');
    const picture = await page.locator('#day-scene').boundingBox();
    const words = await journal.boundingBox();
    const next = await page.locator('#hurry').boundingBox();
    if (!picture || !words || !next) throw Error('Missing the result picture, words or button');
    expect(picture.y + picture.height).toBeLessThanOrEqual(words.y);
    expect(next.y + next.height).toBeLessThanOrEqual(picture.y);
    expect(next.width).toBeGreaterThanOrEqual(350);
    expect(next.height).toBeGreaterThanOrEqual(44);
    const result = await page.getByText('She was up before the second alarm.').last().boundingBox();
    expect(result!.y + result!.height).toBeLessThanOrEqual(844);

    await page.locator('#hurry').click();
    await page.locator('#hush').waitFor();
    // The journal has the whole morning again.
    expect(await journal.textContent()).toContain(scene);
  } finally {
    await page.close();
  }
}, 60_000);

it('keeps a clipped result on screen and scrolls it with the same Next choice button', async () => {
  const page = await firstCard();
  try {
    await page.setViewportSize({ width: 320, height: 568 });
    const journal = page.locator('#journal');
    // Add the overflow in the same task that draws the result, before any scroll event can mark it read.
    const clip = await journal.evaluate((el) => {
      window.__murmur.say('up');
      const tail = document.createElement('p');
      tail.textContent = 'The last line.';
      tail.style.paddingTop = '1200px';
      el.append(tail);
      return { overflow: el.scrollHeight - el.clientHeight - el.scrollTop, height: el.clientHeight };
    });
    expect(clip.height).toBeGreaterThan(0);
    expect(clip.overflow).toBeGreaterThan(clip.height);
    await page.clock.runFor(20_000);
    const next = page.getByRole('button', { name: 'Next choice', exact: true });
    expect(await next.isEnabled()).toBe(true);
    const original = await next.elementHandle();
    const top = () => journal.evaluate((el) => el.scrollTop);
    const before = await top();
    await next.tap();
    expect(await top()).toBeGreaterThan(before);
    expect(await page.locator('#hush').count()).toBe(0);
    expect(await next.count()).toBe(1);
    expect(await original.evaluate((button) => button.isConnected)).toBe(true);
    await journal.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await next.tap();
    await page.locator('#hush').waitFor();
  } finally {
    await page.close();
  }
}, 60_000);

it('keeps a long result up until it can be read', async () => {
  const page = await firstCard();
  try {
    await page.evaluate(() => {
      const m = window.__murmur;
      while (m.state?.card?.moment !== 'bus-1') {
        m.say(m.view()?.options[0]?.id ?? '');
        m.skipToCard();
      }
    });
    await page.locator('.opt[data-o="call"]').waitFor();
    await page.clock.runFor(500);
    // Held, so that she makes the call whatever the day was like.
    await page.evaluate(() => window.__murmur.say('call', true));
    expect(await page.locator('#journal').innerText()).toContain('They talked for twenty minutes.');
    await page.clock.runFor(9_000);
    expect(await page.locator('#hush').count()).toBe(0);
    await page.clock.runFor(12_000);
    expect(await page.locator('#hush').count()).toBe(1);
  } finally {
    await page.close();
  }
}, 60_000);

it('names the way on after the last choice of a day, and goes there at once', async () => {
  const page = await firstCard();
  try {
    await page.evaluate(() => {
      const m = window.__murmur;
      while ((m.state?.queue.length ?? 0) > 1) m.skipToCard();
      m.say(m.view()?.options[0]?.id ?? '');
    });
    expect(await page.locator('#hurry').innerText()).toBe('End the day');
    await page.locator('#hurry').click();
    await page.clock.runFor(200);
    expect(await page.locator('#next').count()).toBe(1);
  } finally {
    await page.close();
  }
}, 60_000);
