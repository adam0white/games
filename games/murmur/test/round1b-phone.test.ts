import type { Browser, Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { launchBrowser } from './browser.ts';

let browser: Browser;
let server: ViteDevServer;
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

async function phone(play: (page: Page) => Promise<void>, viewport = { width: 390, height: 844 }) {
  const page = await browser.newPage({ viewport, hasTouch: true });
  try {
    const start = new Date('2026-12-14T12:00:00Z');
    await page.clock.install({ time: start });
    await page.clock.pauseAt(new Date(start.getTime() + 1_000));
    await page.addInitScript(() => localStorage.setItem('murmur-tutorial-done', '1'));
    await page.goto(url);
    await page.evaluate(async () => {
      await window.__murmur.ready;
      window.__murmur.start(17);
      window.__murmur.skipToCard();
    });
    await page.locator('.opt').first().waitFor();
    await play(page);
  } finally {
    await page.close();
  }
}

it('shows a fully legible card before starting the clock and guards all new choices', async () => {
  await phone(async (page) => {
    await page.clock.runFor(450);
    await page.locator('.opt').first().tap();
    const next = page.getByRole('button', { name: 'Next choice' });
    // Run the actual Next handler and inspect the incoming card before a frame can elapse.
    const initial = await next.evaluate((button) => {
      (button as HTMLButtonElement).click();
      const card = document.querySelector('.card');
      if (!card) throw Error('Next choice did not open a card');
      const controls = [...card.querySelectorAll<HTMLButtonElement>('.opt, #hush')];
      const before = controls.map((control) => control.disabled);
      for (const control of controls) control.click();
      return {
        before,
        opacity: getComputedStyle(card).opacity,
        status: document.querySelector('#state-words')?.textContent,
        inputs: window.__murmur.state?.inputs.length,
      };
    });
    expect(initial.before.length).toBeGreaterThan(1);
    expect(initial.before.every(Boolean)).toBe(true);
    expect(initial.opacity).toBe('1');
    expect(initial.status).not.toContain('seconds');
    expect(initial.inputs).toBe(1);
    await page.clock.runFor(200);
    expect(await page.locator('#state-words').textContent()).toBe('64 seconds to suggest');
    expect(await page.locator('#hush').isDisabled()).toBe(true);
    const hush = await page.locator('#hush').boundingBox();
    if (!hush) throw Error('Missing Say nothing');
    await page.touchscreen.tap(hush.x + hush.width / 2, hush.y + hush.height / 2);
    expect(await page.evaluate(() => window.__murmur.state?.inputs.length)).toBe(1);
    await page.clock.runFor(250);
    expect(await page.locator('#hush').isEnabled()).toBe(true);
    await page.locator('#hush').tap();
    expect(await page.evaluate(() => window.__murmur.state?.inputs.length)).toBe(2);
  });
}, 30_000);

it('keeps the old Next target outside every choice after automatic advance', async () => {
  await phone(async (page) => {
    await page.clock.runFor(450);
    await page.locator('.opt').first().tap();
    const next = await page.locator('#hurry').boundingBox();
    if (!next) throw Error('Missing Next choice');
    await page.clock.runFor(20_000);
    expect(await page.locator('#hurry').count()).toBe(0);
    expect(await page.locator('#hush').isEnabled()).toBe(true);
    for (const choice of await page.locator('.opt, #hush').all()) {
      const box = await choice.boundingBox();
      if (!box) throw Error('Missing choice');
      expect(box.y).toBeGreaterThanOrEqual(next.y + next.height);
    }
    await page.touchscreen.tap(next.x + next.width / 2, next.y + next.height / 2);
    expect(await page.evaluate(() => window.__murmur.state?.inputs.length)).toBe(1);
  });
}, 30_000);

it('keeps Resume visible with diagnostics open and returns from each lab menu page', async () => {
  await phone(async (page) => {
    await page.locator('#menu').click();
    const resume = page.getByRole('button', { name: 'Resume', exact: true });
    const position = await resume.boundingBox();
    if (!position) throw Error('Missing Resume');
    expect(position.y + position.height).toBeLessThanOrEqual(844);
    expect(await page.locator('.provenance').isVisible()).toBe(false);
    await page.getByText('More tools', { exact: true }).click();
    expect(await page.locator('.provenance').isVisible()).toBe(true);
    expect(await page.locator('#file').isVisible()).toBe(false);
    expect(await page.getByRole('button', { name: 'Load a playtest run' }).count()).toBe(1);
    expect(await resume.boundingBox()).toEqual(position);
    for (const label of ['People across games', 'Lab privacy']) {
      await page.getByRole('link', { name: label, exact: true }).click();
      const panel = page.getByRole('dialog', { name: label });
      expect(await panel.isVisible()).toBe(true);
      expect(await panel.getByRole('link').getAttribute('target')).toBe('_blank');
      await panel.getByRole('button', { name: 'Back to the menu' }).click();
      expect(await panel.count()).toBe(0);
      expect(await resume.isVisible()).toBe(true);
    }
    expect(
      await page
        .getByRole('checkbox', { name: 'Recording' })
        .evaluate((el) => getComputedStyle(el).accentColor),
    ).not.toBe('auto');
    await resume.tap();
  });
}, 30_000);

it('puts the voice and its choices together on the phone', async () => {
  await phone(async (page) => {
    const layout = await page.locator('.card').evaluate((card) => {
      const words = card.querySelector('.pull')?.getBoundingClientRect();
      const choice = card.querySelector('.your-label')?.getBoundingClientRect();
      const reading = card.querySelector('.card-reading')?.getBoundingClientRect();
      if (!words || !choice || !reading) throw Error('Missing voice or choices');
      return { voice: words.bottom, choice: choice.top, gap: choice.top - reading.bottom };
    });
    expect(layout.voice).toBeLessThan(layout.choice);
    expect(layout.gap).toBeLessThan(32);
    expect(await page.locator('.voice-trust').textContent()).toBe('She considers your advice.');
  });
}, 30_000);

async function wednesday(page: Page, card: 'table-3' | 'dinner-3') {
  await page.evaluate(async (card) => {
    const load = new Function('path', 'return import(path)') as (
      path: string,
    ) => Promise<typeof import('../src/sim/game.ts')>;
    const { queueInput, runToCard } = await load('/murmur/src/sim/game.ts');
    const state = window.__murmur.state;
    if (!state) throw Error('Missing game');
    for (let i = 0; i < 45; i++) {
      if (state.phase === 'evening') queueInput(state, { kind: 'next' });
      runToCard(state);
      if (state.card?.moment === card) return;
      if (state.card) queueInput(state, { kind: 'quiet' });
    }
    throw Error(`Wednesday’s ${card} did not open`);
  }, card);
  await page.clock.runFor(50);
}

it('keeps Wednesday dinner’s other voice clear of the choice area', async () => {
  await phone(async (page) => {
    await wednesday(page, 'dinner-3');
    expect(await page.locator('.scene').textContent()).toContain('Mum is cutting the cake');
    await page.locator('.pull').scrollIntoViewIfNeeded();
    expect(
      await page.locator('.pull').evaluate((el) => {
        const words = el.getBoundingClientRect();
        const choices = document.querySelector('.card-actions')?.getBoundingClientRect();
        // The other voice is drawn slightly rotated, so its box corners lie outside the glyphs; probe the middle.
        const hit = document.elementFromPoint(words.x + words.width / 2, words.top + words.height / 2);
        return !!choices && words.bottom <= choices.top && el.contains(hit);
      }),
    ).toBe(true);
  });
}, 90_000);

it('scrolls the full scene without a button and keeps choices and a 72 px picture on a short phone', async () => {
  await phone(
    async (page) => {
      // Aylin's kitchen has the evening's longest words.
      await wednesday(page, 'table-3');
      await page.clock.runFor(400);
      const copy = page.locator('.card-text');
      expect(await page.getByRole('button', { name: 'More', exact: true }).count()).toBe(0);
      expect(
        await page.locator('.card-reading').evaluate((el) => el.classList.contains('can-scroll-down')),
      ).toBe(true);
      expect((await page.locator('#day-scene').boundingBox())?.height).toBeGreaterThanOrEqual(72);
      expect(await page.locator('#day-scene').getAttribute('data-scene-state')).toBe('on');
      expect(
        await page.locator('.opt, #hush').evaluateAll((choices) =>
          choices.every((choice) => {
            const box = choice.getBoundingClientRect();
            const hit = document.elementFromPoint(box.x + box.width / 2, box.bottom - 2);
            return box.bottom <= innerHeight && box.height >= 44 && choice.contains(hit);
          }),
        ),
      ).toBe(true);
      await copy.focus();
      await copy.press('End');
      await page.clock.runFor(500);
      expect(await copy.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      expect(
        await page.locator('.card-reading').evaluate((el) => el.classList.contains('can-scroll-down')),
      ).toBe(false);
    },
    { width: 320, height: 568 },
  );
}, 90_000);

it('scrolls the last recap line and tally fully above the controls', async () => {
  await phone(async (page) => {
    await page.evaluate(async () => {
      const load = new Function('path', 'return import(path)') as (
        path: string,
      ) => Promise<typeof import('../src/sim/firstweek.ts')>;
      const { playedFirstWeek } = await load('/murmur/src/sim/firstweek.ts');
      const game = window.__murmur;
      game.fast = true;
      const state = game.state;
      if (!state) throw Error('Missing game');
      Object.assign(state, playedFirstWeek(17));
      game.skipToCard();
    });
    await page.locator('.week-lookback > summary').click();
    await page.locator('.final-tally summary').click();
    const belowTally = page.locator('.end-actions');
    await belowTally.scrollIntoViewIfNeeded();
    expect(
      await belowTally.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const grid = document.querySelector('.week-pages');
        const tally = document.querySelector('.final-tally');
        return (
          !!grid &&
          !!tally &&
          rect.top >= 0 &&
          tally.getBoundingClientRect().bottom <= rect.top &&
          grid.getBoundingClientRect().bottom <= rect.top &&
          getComputedStyle(el).position !== 'sticky'
        );
      }),
    ).toBe(true);
  });
}, 90_000);
