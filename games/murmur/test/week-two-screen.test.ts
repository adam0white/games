/** The second week says what it is about on the first screen of a phone, whatever the first week did. */
import type { Browser } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { anotherWeek, runToCard } from '../src/sim/game.ts';
import { packWeek, weekLog } from '../src/ui/week-save.ts';
import { launchBrowser } from './browser.ts';
import { type Player, playWeek } from './played-week.ts';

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

const histories: [string, number, Player][] = [
  ['blamed the system', 4, (card) => ({ option: card.pullTo })],
  ['owned the mistake', 3, (card) => ({ option: card.options.find((id) => id !== card.pullTo)! })],
];
it.each(histories)(
  'shows Friday without a tap after a week in which she %s',
  async (_, count, player) => {
    const state = anotherWeek(playWeek(17, player).state);
    runToCard(state);
    expect(state.card?.moment).toBe('back-8');
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(120000);
    try {
      await page.goto(url);
      await page.evaluate(
        async ({ log, packed }) => {
          const { storeCopy, WEEK_KEY } = await new Function(
            'return import("/murmur/src/ui/week-save.ts")',
          )();
          await storeCopy(
            log.id,
            Uint8Array.from(atob(packed), (c) => c.charCodeAt(0)),
          );
          localStorage.setItem(WEEK_KEY, JSON.stringify(log));
        },
        { log: weekLog(state, 'screen', 0), packed: Buffer.from(await packWeek(state)).toString('base64') },
      );
      await page.reload();
      await page.locator('#cont').click();
      await page.waitForFunction(() => window.__murmur.view()?.id === 'back-8');
      await page.evaluate(() => document.fonts.ready);
      expect(await page.locator('.opt').count()).toBe(count);
      expect(await page.locator('.scene').textContent()).toContain('“Friday, you close the depot. Alone.”');
      expect(await page.getByRole('button', { name: 'More', exact: true }).count()).toBe(0);
      const { visible, controls, scrollTop } = await page.locator('.card').evaluate((card) => {
        const box = card.querySelector('.card-text');
        if (!box) throw Error('Missing scene text');
        const visible = [...card.querySelectorAll('.scene, .pull')].every((words) => {
          const limit = (words.matches('.scene') ? box : card).getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(words.lastChild ?? words);
          return [...range.getClientRects()]
            .filter((rect) => rect.width > 1)
            .every((rect) => rect.top >= limit.top - 1 && rect.bottom <= limit.bottom + 1);
        });
        const controls = [...document.querySelectorAll('.opt, #hush')].every((button) => {
          const rect = button.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.bottom - 2);
          return rect.height >= 44 && rect.bottom <= innerHeight && button.contains(hit);
        });
        return {
          visible,
          controls,
          scrollTop: box.scrollTop,
        };
      });
      expect(scrollTop).toBe(0);
      expect(visible).toBe(true);
      expect(controls).toBe(true);
    } finally {
      await page.close();
    }
  },
  300000,
);
