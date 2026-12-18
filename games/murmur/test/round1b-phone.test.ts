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
    expect(await next.isDisabled()).toBe(true);
    await page.clock.runFor(380);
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

it('ignores a press started on Next choice and released on the incoming card', async () => {
  await phone(async (page) => {
    await page.clock.runFor(450);
    await page.locator('.opt').first().tap();
    await page.clock.runFor(380);
    const next = await page.locator('#hurry').boundingBox();
    if (!next) throw Error('Missing Next choice');
    await page.mouse.move(next.x + next.width / 2, next.y + next.height / 2);
    await page.mouse.down();
    await page.clock.runFor(20_000);
    expect(await page.locator('#hurry').count()).toBe(0);
    expect(await page.locator('#hush').isEnabled()).toBe(true);
    const hush = await page.locator('#hush').boundingBox();
    if (!hush) throw Error('Missing Say nothing');
    await page.mouse.move(hush.x + hush.width / 2, hush.y + hush.height / 2);
    await page.mouse.up();
    expect(await page.evaluate(() => window.__murmur.state?.inputs.length)).toBe(1);
    for (const choice of await page.locator('.opt, #hush').all()) {
      const box = await choice.boundingBox();
      if (!box) throw Error('Missing choice');
      expect(next.y + next.height).toBeLessThanOrEqual(box.y);
    }
    await page.touchscreen.tap(next.x + next.width / 2, next.y + next.height / 2);
    expect(await page.evaluate(() => window.__murmur.state?.inputs.length)).toBe(1);
    await page.locator('#hush').tap();
    expect(await page.evaluate(() => window.__murmur.state?.inputs.length)).toBe(2);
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
    await page.evaluate(() => document.fonts.ready);
    await page.clock.runFor(450);
    const layout = await page.locator('.card').evaluate((card) => {
      const words = card.querySelector('.pull')?.getBoundingClientRect();
      const choice = card.querySelector('.your-label')?.getBoundingClientRect();
      if (!words || !choice) throw Error('Missing voice or choices');
      return choice.top - words.bottom;
    });
    expect(layout).toBeGreaterThanOrEqual(0);
    expect(layout).toBeLessThan(24);
    const picture = await page.locator('#day-scene').boundingBox();
    expect(picture?.height).toBeGreaterThanOrEqual(220);
    expect(picture?.height).toBeLessThanOrEqual(240);
    expect(await page.locator('.your-head #shared-willingness').textContent()).toBe('She’s listening.');
    expect(await page.locator('.opt .lean').count()).toBe(0);
    await page.locator('[data-o="up"]').tap();
    const next = page.getByRole('button', { name: 'Next choice', exact: true });
    await page.clock.runFor(380);
    expect(await next.isEnabled()).toBe(true);
    await next.tap();
    expect(await page.evaluate(() => window.__murmur.state?.card?.moment)).toBe('note-1');
    await page.clock.runFor(450);
    const reply = page.locator('[data-o="reply"]');
    expect(await reply.isEnabled()).toBe(true);
    await reply.tap();
    expect(await page.locator('#journal').textContent()).toContain('She sent Aylin a thumbs-up');
    await page.clock.runFor(380);
    expect(await next.isEnabled()).toBe(true);
    await next.tap();
    expect(await page.locator('#journal').isVisible()).toBe(false);
  });
}, 30_000);

it('keeps Monday lunch’s other voice and buttons fully in view at 320×568', async () => {
  await phone(
    async (page) => {
      await page.evaluate(async () => {
        const game = window.__murmur;
        for (let n = 0; n < 4 && game.view()?.id !== 'lunch-1'; n++) game.skipToCard();
        if (game.view()?.id !== 'lunch-1') throw Error('Monday lunch did not open');
        await document.fonts.ready;
      });
      await page.clock.runFor(450);
      const layout = await page.locator('.card').evaluate((card) => {
        const pencil = card.querySelector('.pull');
        const head = card.querySelector('.your-head');
        const status = head?.querySelector('.voice-trust')?.getBoundingClientRect();
        const title = head?.querySelector('.your-label')?.getBoundingClientRect();
        if (!pencil?.lastChild || !head || !status || !title) throw Error('Missing voices');
        const words = document.createRange();
        words.selectNodeContents(pencil.lastChild);
        return {
          oneRow: status.top < title.bottom && title.top < status.bottom,
          pencilVisible: [...words.getClientRects()]
            .filter((rect) => rect.width > 1)
            .every((rect) => {
              const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
              return pencil.contains(hit) && rect.bottom <= head.getBoundingClientRect().top;
            }),
          buttonsVisible: [...card.querySelectorAll('.opt, #hush')].every((button) => {
            const box = button.getBoundingClientRect();
            const hit = document.elementFromPoint(box.x + box.width / 2, box.bottom - 2);
            return box.height >= 44 && box.bottom <= innerHeight && button.contains(hit);
          }),
        };
      });
      expect(layout).toEqual({ oneRow: true, pencilVisible: true, buttonsVisible: true });
    },
    { width: 320, height: 568 },
  );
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
    expect(
      await page.locator('.pull').evaluate((el) => {
        const words = el.getBoundingClientRect();
        const choices = document.querySelector('.card-actions')?.getBoundingClientRect();
        const hit = document.elementFromPoint(words.x + words.width / 2, words.top + words.height / 2);
        return !!choices && words.bottom <= choices.top && el.contains(hit);
      }),
    ).toBe(true);
  });
}, 90_000);

it('scrolls long scene copy while the pencil voice and choices stay put on a short phone', async () => {
  await phone(
    async (page) => {
      // Aylin's kitchen has the evening's longest words.
      await wednesday(page, 'table-3');
      await page.locator('.card-text .scene').evaluate((el) => {
        el.append(' They waited for the kettle to boil.'.repeat(30));
      });
      await page.clock.runFor(400);
      const copy = page.locator('.card-text');
      expect(await page.getByRole('button', { name: 'More', exact: true }).count()).toBe(0);
      expect(
        await page.locator('.card-reading').evaluate((el) => el.classList.contains('can-scroll-down')),
      ).toBe(true);
      expect((await page.locator('#day-scene').boundingBox())?.height).toBeGreaterThanOrEqual(72);
      expect(await page.locator('#day-scene').getAttribute('data-scene-state')).toBe('on');
      const pencil = await page.locator('.pull').boundingBox();
      expect(pencil?.height).toBeGreaterThan(0);
      expect(await copy.evaluate((el) => el.clientHeight)).toBeGreaterThan(0);
      const choices = page.locator('.opt, #hush');
      const choicePositions = () =>
        choices.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
      const before = await choicePositions();
      expect(before.length).toBeGreaterThan(1);
      expect(
        await choices.evaluateAll((els) =>
          els.every((choice) => {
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
        await copy.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop),
      ).toBeLessThanOrEqual(1);
      expect(await page.locator('.pull').boundingBox()).toEqual(pencil);
      expect(await choicePositions()).toEqual(before);
      expect(
        await page.locator('.card-reading').evaluate((el) => el.classList.contains('can-scroll-down')),
      ).toBe(false);
      await copy.press('Home');
      expect(await copy.evaluate((el) => el.scrollTop)).toBe(0);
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
