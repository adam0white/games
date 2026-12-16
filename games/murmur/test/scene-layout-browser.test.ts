import type { Browser, Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { launchBrowser } from './browser.ts';

let server: ViteDevServer;
let browser: Browser;
let url: string;
beforeAll(async () => {
  server = await createServer({ server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  url = server.resolvedUrls?.local[0] ?? '';
  browser = await launchBrowser();
});
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

async function pictures(page: Page, look: 'Ink' | 'Lamp' | 'Off') {
  await page.getByRole('button', { name: 'Game menu' }).click();
  const group = page.getByRole('group', { name: 'Pictures' });
  const selected = group.getByRole('button', { name: look, exact: true });
  await selected.click();
  expect(await selected.getAttribute('aria-pressed')).toBe('true');
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
}

async function measureChoices(page: Page) {
  await expect.poll(() => page.locator('#hush').isEnabled()).toBe(true);
  return page.locator('.card-actions').evaluate((actions) => {
    const choices = [...actions.querySelectorAll('.opt')];
    const last = choices.at(-1);
    const silence = actions.querySelector('#hush');
    if (!last || !silence) throw Error('Missing card choices');
    const hit = (button: Element) => {
      const box = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 3));
    };
    return {
      lastBottom: last.getBoundingClientRect().bottom,
      silenceBottom: silence.getBoundingClientRect().bottom,
      viewportBottom: window.visualViewport?.height ?? window.innerHeight,
      visible: [...choices, silence].every(hit),
    };
  });
}

function expectInView(box: Awaited<ReturnType<typeof measureChoices>>) {
  expect(box.lastBottom).toBeLessThanOrEqual(box.viewportBottom);
  expect(box.silenceBottom).toBeLessThanOrEqual(box.viewportBottom);
  expect(box.visible).toBe(true);
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 360, height: 690 },
]) {
  it(`keeps the last choice above the fold with Pictures on and off at ${viewport.width}×${viewport.height}`, async () => {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    try {
      await page.goto(url);
      await page.evaluate(async () => {
        await window.__murmur.ready;
        window.__murmur.fast = true;
        window.__murmur.start(17);
        window.__murmur.skipToCard();
      });
      await page.locator('#hush').waitFor();
      const scene = page.locator('#day-scene');
      await expect.poll(() => scene.getAttribute('data-scene-state')).toBe('on');
      expect(await scene.locator('.scn--ink').count()).toBe(1);
      expect(await scene.locator('.scn--still[aria-hidden="true"]').count()).toBe(1);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect.poll(() => scene.locator('.scn--still').count()).toBe(0);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect.poll(() => scene.locator('.scn--still').count()).toBe(1);
      await pictures(page, 'Lamp');
      expect(await scene.locator('.scn--lamp').count()).toBe(1);
      expectInView(await measureChoices(page));
      await pictures(page, 'Off');
      expect(await scene.getAttribute('data-scene-state')).toBe('off');
      expect(await scene.isVisible()).toBe(false);
      expectInView(await measureChoices(page));
      await pictures(page, 'Ink');
      await page.evaluate(async () => {
        const load = new Function('path', 'return import(path)') as (
          path: string,
        ) => Promise<typeof import('../src/sim/game.ts')>;
        const { queueInput, runToCard } = await load('/murmur/src/sim/game.ts');
        const state = window.__murmur.state;
        if (!state) throw Error('Missing game');
        for (let i = 0; i < 45; i++) {
          if (state.phase === 'evening') queueInput(state, { kind: 'next' });
          runToCard(state);
          if (state.card?.moment === 'dinner-3') return;
          if (state.card) queueInput(state, { kind: 'quiet' });
        }
        throw Error('Wednesday dinner did not open');
      });
      // The test jumps two and a half days outside the app, so the first draw rebuilds the journal records from
      // Monday once (seconds in WebKit). Play itself resumes the records instead (test/journal-resume.test.ts).
      await expect
        .poll(() => page.locator('.card-text .scene').textContent(), { timeout: 15_000 })
        .toContain('Mum is cutting the cake');
      expect(await page.locator('.opt').count()).toBeGreaterThanOrEqual(3);
      expect(await page.locator('#journal .journal-entry').count()).toBeGreaterThan(0);
      expect(await scene.getAttribute('data-scene-state')).toMatch(/^(on|tiny)$/);
      expectInView(await measureChoices(page));
      await pictures(page, 'Off');
      expect(await scene.isVisible()).toBe(false);
      expectInView(await measureChoices(page));
      expect(await page.evaluate(() => localStorage.getItem('murmur-scene-look'))).toBe('off');
    } finally {
      await page.close();
    }
  }, 30_000);
}

it('puts the full-width scene above both Dilan columns at 1280×720', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  try {
    await page.goto(url);
    await page.evaluate(async () => {
      const game = window.__murmur;
      await game.ready;
      game.fast = true;
      game.start(17);
      game.skipToCard();
      game.quiet();
    });
    await page.locator('#journal .journal-entry').first().waitFor();
    await page.locator('.card').waitFor();
    for (const look of ['Ink', 'Lamp'] as const) {
      await pictures(page, look);
      const scene = await page.locator('#day-scene').boundingBox();
      const journal = await page.locator('#journal').boundingBox();
      const card = await page.locator('.card').boundingBox();
      if (!scene || !journal || !card) throw Error('Expected the scene, journal and choices to be visible');
      expect(scene.width).toBeGreaterThan(1000);
      expect(scene.width).toBeLessThanOrEqual(1100);
      expect(scene.y + scene.height).toBeLessThanOrEqual(Math.min(journal.y, card.y));
      expect(journal.x + journal.width).toBeLessThanOrEqual(card.x);
    }
  } finally {
    await page.close();
  }
}, 30_000);

// The panel is a height-limited flex column; its buttons shrank below their words, so the second line of
// "Start the story with the outcomes week" spilled onto the text under it at 360 px.
it('keeps every Other ways to begin control as tall as its words at 360×690', async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 690 }, reducedMotion: 'reduce' });
  try {
    await page.goto(url);
    await page.evaluate(() => window.__murmur.ready);
    await page.getByRole('button', { name: /Other ways to begin/ }).click();
    const panel = page.locator('.other-ways');
    await panel.waitFor();
    const clipped = await panel.evaluate((root) =>
      [...root.children]
        .filter((el) => el instanceof HTMLElement && el.offsetParent !== null)
        .filter((el) => el.scrollHeight > el.clientHeight + 1)
        .map((el) => el.textContent?.trim().slice(0, 40)),
    );
    expect(clipped).toEqual([]);
  } finally {
    await page.close();
  }
}, 30_000);
