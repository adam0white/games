import type { Browser, Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { launchBrowser } from './browser.ts';

let server: ViteDevServer;
let browser: Browser;
let origin: string;
beforeAll(async () => {
  server = await createServer({ server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  origin = server.resolvedUrls?.local[0] ?? '';
  browser = await launchBrowser();
}, 30_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

async function openGuide(page: Page) {
  await page.locator('#new').click();
  await page.locator('.opt').first().waitFor();
  await page.locator('#menu').click();
  await page.locator('#bp-tutorial').click();
}

it('guides the first choice through actual controls without reading body text', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  try {
    await page.goto(origin);
    await openGuide(page);
    const prompt = page.locator('[data-tutorial-target]');
    await expect.poll(() => prompt.count()).toBe(1);
    const target = page.locator('.tutorial-target');
    await expect.poll(() => target.count()).toBe(1);
    await page.waitForTimeout(350);
    await target.click();
    await expect.poll(() => page.locator('.journal .record-yours').count()).toBe(1);
    await expect.poll(() => page.locator('[data-tutorial-consequence]').count()).toBe(1);
    await page.locator('[data-tutorial-skip]').click();
    await expect.poll(() => page.locator('[data-tutorial-target]').count()).toBe(0);
    await page.locator('#menu').click();
    await expect.poll(() => page.locator('#bp-tutorial').count()).toBe(1);
  } finally {
    await page.close();
  }
}, 30_000);

it('offers a mute for the ten-second warning', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin);
    await page.locator('#menu').click();
    const mute = page.locator('#bp-sound');
    await expect.poll(() => mute.count()).toBe(1);
    await mute.click();
    expect(await mute.getAttribute('aria-pressed')).toBe('true');
    await page.locator('#bp-close').click();
    await page.locator('#menu').click();
    expect(await page.locator('#bp-sound').getAttribute('aria-pressed')).toBe('true');
  } finally {
    await page.close();
  }
}, 30_000);

it('labels the two voices separately from the choices', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin);
    await page.locator('#new').click();
    await page.locator('.opt').first().waitFor();
    expect(await page.locator('[data-voice="other"]').count()).toBe(1);
    expect(await page.locator('[data-voice="you"]').count()).toBe(1);
  } finally {
    await page.close();
  }
}, 30_000);

it('sounds once near ten seconds and stays silent when muted', async () => {
  for (const muted of [false, true]) {
    const page = await browser.newPage();
    try {
      await page.addInitScript((isMuted) => {
        if (isMuted) localStorage.setItem('murmur-warning-muted', '1');
        const host = window as unknown as { __tones: number; AudioContext: unknown };
        host.__tones = 0;
        host.AudioContext = class {
          state = 'running';
          currentTime = 0;
          destination = {};
          createOscillator() {
            return {
              frequency: { value: 0 },
              connect: (gain: unknown) => gain,
              start: () => host.__tones++,
              stop: () => {},
            };
          }
          createGain() {
            return {
              gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
              connect: () => {},
            };
          }
        };
      }, muted);
      await page.goto(origin);
      await page.locator('#new').click();
      await page.locator('.opt').first().waitFor();
      await page.evaluate(() => {
        const state = window.__murmur.state;
        if (!state?.card) throw new Error('Expected a card');
        state.minute = state.card.closesAt;
      });
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => (window as unknown as { __tones: number }).__tones)).toBe(0);
      await page.waitForTimeout(4_000);
      expect(await page.evaluate(() => (window as unknown as { __tones: number }).__tones)).toBe(
        muted ? 0 : 2,
      );
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => (window as unknown as { __tones: number }).__tones)).toBe(
        muted ? 0 : 2,
      );
    } finally {
      await page.close();
    }
  }
}, 60_000);

it('skip ahead stops at the next choice without answering it', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin);
    await page.locator('#new').click();
    await page.locator('.opt').first().waitFor();
    await page.waitForTimeout(350);
    await page.locator('.opt').first().click();
    await page.locator('#hurry').click();
    await page.locator('.opt').first().waitFor();
    const state = await page.evaluate(() => ({
      card: window.__murmur.state?.card,
      inputs: window.__murmur.state?.inputs,
    }));
    expect(state.card).not.toBeNull();
    expect(state.inputs).toHaveLength(1);
  } finally {
    await page.close();
  }
}, 30_000);

it('keeps the consequence visible until the player advances or skips the guide', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin);
    await openGuide(page);
    await page.locator('.opt').first().waitFor();
    await page.waitForTimeout(350);
    await page.locator('.opt').first().click();
    await page.waitForTimeout(8000);
    expect(await page.locator('[data-tutorial-consequence]').count()).toBe(1);
    expect(await page.locator('#hurry').count()).toBe(1);
    await page.locator('#hurry').click();
    await page.locator('.opt').first().waitFor();
  } finally {
    await page.close();
  }
}, 30_000);

it('keeps the consequence and next control visible on a phone', async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 690 }, reducedMotion: 'reduce' });
  try {
    await page.goto(origin);
    await openGuide(page);
    await page.locator('.opt').first().waitFor();
    await page.waitForTimeout(350);
    await page.locator('.opt').first().click();
    const consequence = await page.locator('[data-tutorial-consequence]').boundingBox();
    const next = await page.locator('#hurry').boundingBox();
    expect(consequence).not.toBeNull();
    expect(next).not.toBeNull();
    expect(next!.y + next!.height).toBeLessThanOrEqual(690);
    expect(
      await page.locator('#hurry').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }),
    ).toBe(true);
  } finally {
    await page.close();
  }
}, 30_000);

it('starts a new game while the guide is showing a consequence', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin);
    await openGuide(page);
    await page.locator('.opt').first().waitFor();
    await page.waitForTimeout(350);
    await page.locator('.opt').first().click();
    await page.locator('[data-tutorial-consequence]').waitFor();
    await page.locator('#menu').click();
    await page.locator('.more-tools > summary').click();
    await page.locator('#bp-new').click();
    await page.locator('#bp-confirm-new').click();
    await page.locator('.opt').first().waitFor({ timeout: 5000 });
  } finally {
    await page.close();
  }
}, 30_000);

it('offers a direct next-choice control and explains the cost of letting time run out', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin);
    await openGuide(page);
    await page.locator('.opt').first().waitFor();
    expect(await page.locator('[data-tutorial-target]').textContent()).toContain('without your advice');
    await page.waitForTimeout(350);
    await page.locator('.opt').first().click();
    const next = page.getByRole('button', { name: 'Next choice' });
    expect(await next.count()).toBe(1);
    const start = Date.now();
    await next.click();
    await page.locator('.opt').first().waitFor();
    expect(Date.now() - start).toBeLessThan(2000);
    expect(await page.evaluate(() => window.__murmur.state?.inputs.length)).toBe(1);
  } finally {
    await page.close();
  }
}, 30_000);

it('keeps every first-choice control inside the phone viewport', async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 690 }, reducedMotion: 'reduce' });
  try {
    await page.goto(origin);
    await openGuide(page);
    await page.locator('.opt').first().waitFor();
    for (const selector of ['[data-tutorial-target]', '.tutorial-target', '[data-tutorial-skip]']) {
      const visible = await page.locator(selector).evaluate((element) => {
        const r = element.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return (
          r.left >= 0 &&
          r.top >= 0 &&
          r.right <= innerWidth &&
          r.bottom <= innerHeight &&
          (hit === element || element.contains(hit))
        );
      });
      expect(visible, selector).toBe(true);
    }
    const bottoms = await page
      .locator('.card button')
      .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().bottom));
    expect(Math.max(...bottoms)).toBeLessThanOrEqual(690);
  } finally {
    await page.close();
  }
}, 30_000);

it('waits for Resume day during a paused evening transition', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin);
    await page.locator('#new').click();
    await page.locator('#hush').waitFor();
    await page.evaluate(() => {
      const game = window.__murmur;
      const state = game.state;
      if (!state?.card) throw Error('Expected a card');
      state.card = { ...state.card, moment: 'bed-1' };
      state.queue = ['bed-1'];
      game.fast = true;
      game.quiet();
      game.fast = false;
      if (state.phase !== 'evening' || !document.querySelector('.day'))
        throw Error('Expected a pending page turn');
      let hidden = true;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange'));
      hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await page.locator('#state-words').textContent()).toBe('Paused');
    await page.getByRole('button', { name: 'Resume day' }).click();
    await page.getByRole('button', { name: 'Continue to Tuesday' }).waitFor({ timeout: 6000 });
  } finally {
    await page.close();
  }
}, 30_000);

it('dragging a choice or silence control never submits', async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 690 }, hasTouch: true });
  try {
    await page.goto(origin);
    await page.locator('#new').click();
    const option = page.locator('.opt').first();
    await option.waitFor();
    await page.waitForTimeout(350);
    for (const control of [option, page.locator('#hush')]) {
      const box = await control.boundingBox();
      if (!box) throw Error('Expected a visible choice');
      const x = box.x + box.width / 2;
      const y = box.y + 8;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 20);
      await page.waitForTimeout(650);
      await page.mouse.up();
      expect(await page.evaluate(() => window.__murmur.state?.inputs.length)).toBe(0);
      expect(await control.evaluate((el) => getComputedStyle(el).touchAction)).toBe('pan-y');
    }
    await option.click();
    expect(await page.evaluate(() => window.__murmur.state?.inputs.length)).toBe(1);
  } finally {
    await page.close();
  }
}, 30_000);

it('shows new entries above the controls at phone size and keeps a way back from lab links', async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 690 } });
  try {
    await page.goto(origin);
    await page.locator('#new').click();
    const choice = page.locator('.opt').first();
    await choice.waitFor();
    for (const selector of ['.scene', '.pull', '.card-actions .lean', '#state-words']) {
      expect(
        await page
          .locator(selector)
          .first()
          .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
      ).toBeGreaterThanOrEqual(17);
    }
    for (const selector of ['.opt', '#hush', '#menu', '#info']) {
      const size = await page.locator(selector).first().boundingBox();
      expect(size?.height).toBeGreaterThanOrEqual(44);
      expect(size?.width).toBeGreaterThanOrEqual(44);
    }
    await page.waitForTimeout(350);
    await choice.click();
    await page.locator('#journal .journal-new').first().waitFor();
    expect(await page.locator('#sheet').textContent()).not.toContain('You suggested');
    for (const label of ['People across games', 'Lab privacy']) {
      await page.locator('#menu').click();
      await page.locator('.more-tools > summary').click();
      await page.getByRole('link', { name: label, exact: true }).click();
      const returnPanel = page.getByRole('dialog', { name: label });
      expect(await returnPanel.getByRole('link').getAttribute('target')).toBe('_blank');
      await returnPanel.getByRole('button', { name: 'Back to the menu' }).click();
      await page.locator('#bp-close').click();
      expect(await returnPanel.count()).toBe(0);
      expect(await page.evaluate(() => window.__murmur.state?.inputs.length)).toBe(1);
    }
  } finally {
    await page.close();
  }
}, 30_000);
