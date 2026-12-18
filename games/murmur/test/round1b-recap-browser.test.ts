import { createServer } from 'vite';
import { expect, it } from 'vitest';
import { GAME_VERSION } from '../src/sim/edition.ts';
import { launchBrowser } from './browser.ts';

it('keeps the Wednesday kitchen call and opens the Friday car-park call on Saturday at 390×844', async () => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  const browser = await launchBrowser().catch(async (error) => {
    await server.close();
    throw error;
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    const origin = server.resolvedUrls?.local[0];
    if (!origin) throw Error('The Murmur test server has no local address');
    await page.goto(origin);
    await page.evaluate(async (edition) => {
      const game = window.__murmur;
      await game.ready;
      game.fast = true;
      game.start(17, edition);
    }, GAME_VERSION);
    const reach = (target: number) =>
      page.evaluate(async (day) => {
        const game = window.__murmur;
        const s = game.state;
        if (!s) throw Error('Expected a running notebook');
        const load = new Function('return import("/murmur/src/sim/game.ts")') as () => Promise<
          typeof import('../src/sim/game.ts')
        >;
        const { runToCard, queueInput } = await load();
        for (let turns = 0; turns < 80; turns++) {
          if (s.day === day && s.phase !== 'day') {
            game.skipToCard();
            return;
          }
          if (s.phase === 'evening') queueInput(s, { kind: 'next' });
          else if (s.phase === 'day') {
            runToCard(s);
            if (s.card?.moment === 'alarm-5') queueInput(s, { kind: 'say', option: 'up', insist: true });
            else if (s.card?.moment === 'note-3') queueInput(s, { kind: 'say', option: 'call' });
            else if (s.card?.moment === 'lunch-5') queueInput(s, { kind: 'say', option: 'bowl' });
            else if (s.card?.moment === 'bowl-5') queueInput(s, { kind: 'say', option: 'call' });
            else if (s.card) queueInput(s, { kind: 'quiet' });
          } else break;
        }
        throw Error(`Did not reach day ${day}'s summary`);
      }, target);
    await reach(2);
    await page.getByRole('heading', { name: 'Tuesday, in bed' }).waitFor();
    await page.locator('[data-day-event="mistake-2"]').waitFor();
    await page.getByRole('button', { name: 'Continue to Wednesday' }).click();
    await reach(3);
    await page.getByRole('heading', { name: 'Wednesday, in bed' }).waitFor();
    expect(await page.locator('[data-day-event="note-3"]').textContent()).toContain(
      'called from the kitchen',
    );
    expect(await page.locator('.km .kept').allTextContents()).toEqual(
      expect.arrayContaining([expect.stringMatching(/kept:\s*call to Mum/i)]),
    );
    expect(await page.locator('.km .missed').allTextContents()).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/call to Mum/i)]),
    );
    await page.getByRole('button', { name: 'Continue to Thursday' }).click();
    await reach(5);
    await page.getByRole('heading', { name: 'Friday, in bed' }).waitFor();
    expect(await page.locator('[data-day-event="bowl-5"]').textContent()).toContain(
      'called from the car park',
    );
    await page.getByRole('button', { name: 'Continue to Saturday' }).click();
    await reach(6);
    await page.getByRole('heading', { name: 'Saturday' }).waitFor();
    await page.locator('.week-lookback > summary').click();
    const check = page.locator('[data-recap-event="bowl-5"]');
    expect(await check.locator('p').isVisible()).toBe(false);
    await check.locator('summary').tap();
    expect(await check.locator('p').isVisible()).toBe(true);
    expect(await check.locator('p').textContent()).toMatch(/\d{2}:\d{2} She called from the car park/);
    expect(await page.locator('[data-recap-event="note-3"] summary').textContent()).toMatch(
      /kept:\s*call to Mum/i,
    );
    expect(
      await page.locator('.week-pages').locator('[data-recap-event="dinner-3"] summary').textContent(),
    ).toMatch(/kept:?\s*dinner with Aylin/i);
    expect(await page.locator('.week-pages .missed .sr-only').first().textContent()).toMatch(/missed/i);
    const flowsAfterGrid = await page.locator('.week-pages').evaluate((grid) => {
      const another = document.querySelector('#another');
      return (
        !!another &&
        grid.closest('.page-body') === another.closest('.page-body') &&
        Boolean(grid.compareDocumentPosition(another) & Node.DOCUMENT_POSITION_FOLLOWING)
      );
    });
    expect(flowsAfterGrid).toBe(true);
    for (const selector of ['.sday .kept summary', '.sday .missed s']) {
      const fontSizes = await page
        .locator(selector)
        .evaluateAll((nodes) => nodes.map((node) => Number.parseFloat(getComputedStyle(node).fontSize)));
      expect(fontSizes.length, selector).toBeGreaterThan(0);
      expect(Math.min(...fontSizes), selector).toBeGreaterThanOrEqual(17);
    }
  } finally {
    await browser.close();
    await server.close();
  }
}, 240_000);
