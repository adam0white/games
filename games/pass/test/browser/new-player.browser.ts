/** What the first nights say to somebody who does only what the screen asks. */
import { expect, type Page, test } from '@playwright/test';
import { advance } from '../../src/sim/host-policy.ts';
import { boardDefaults, type GameState, LEFT_STATION, newGame, queueInput } from '../../src/sim/kitchen.ts';
import { keepKitchen } from './kitchen-save.ts';

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
test.beforeEach(({ page }) =>
  page.route('https://human.adamwhite.work/**', (route) => route.fulfill({ status: 204, body: '' })),
);
async function resume(page: Page, s: GameState) {
  await page.clock.install();
  await keepKitchen(page, s);
  await page.goto('/');
  await page.locator('#cont').click();
}

test('the first plan starts at its beginning and says each thing once', async ({ page }) => {
  await page.goto('/');
  await page.locator('#new').click();
  await expect(page.locator('[data-tutorial-step="plan"]')).toBeVisible();
  expect(await page.locator('.board-body').evaluate((el) => el.scrollTop)).toBe(0);
  const card = await page.locator('[data-board-cook="dilek"]').innerText();
  expect(card.match(/18:35–18:55/g)?.length).toBeLessThanOrEqual(2);
  expect(card.match(/nobody is at the cold side/g)).toHaveLength(1);
});

test('a cook who did not agree says so, and their answer is one tap away', async ({ page }) => {
  test.setTimeout(120_000);
  let refused: GameState | undefined;
  for (const seed of [42, 7, 99, 1, 2, 3, 4, 5]) {
    const s = newGame(seed);
    while (s.night < 4 && !refused) {
      if (s.phase === 'board' && s.board?.rows.some((row) => row.answer && !row.accepted)) refused = s;
      else if (s.phase === 'board' && !s.board?.agreed)
        queueInput(s, { kind: 'board', rows: boardDefaults(s) });
      else advance(s, 'ask');
    }
    if (refused) break;
  }
  if (!refused) throw new Error('Nobody refused a plan in eight stories');
  await resume(page, refused);
  const rows = refused.board?.rows ?? [];
  for (const row of rows) {
    const answer = page.locator(`[data-board-cook="${row.cook}"] .board-more`);
    await expect(answer).not.toHaveAttribute('open');
    if (row.accepted) continue;
    await expect(page.locator(`[data-board-cook="${row.cook}"] .board-short`)).toContainText(
      'has not agreed',
    );
    await answer.locator('summary').click();
    await expect(answer.locator('.hand')).toBeVisible();
  }
});

test('the card about an empty station says where the cook is and what a move costs', async ({ page }) => {
  // Night 2 has a third cook.
  const s = newGame(42);
  while (s.night < 2 || s.phase !== 'service') advance(s, 'ask');
  await resume(page, s);
  await expect(page.locator('[data-pick="selim"]')).toBeVisible();
  const show = (cookDoing: string | null, otherToo: boolean) =>
    page.evaluate(
      async ([reason, doing, both]) => {
        const path = '/pass/src/ui/app.ts';
        const { _debug } = await import(path);
        const state = _debug.state;
        const work = (id: string) => state.people.find((p: { id: string }) => p.id === id);
        const selim = work('selim').activity;
        const away = work('dilek');
        away.activity = doing
          ? {
              ...selim,
              affordanceId: 'toilet',
              affordance: { ...selim.affordance, id: 'toilet', label: doing },
            }
          : null;
        const rafi = work('rafi');
        if (rafi && both) rafi.activity = selim;
        state.staffing = [
          {
            id: 0,
            who: 'dilek',
            station: 'cold',
            until: state.minute + 20,
            reason,
            state: 'asking',
            open: true,
          },
        ];
        _debug.draw();
      },
      [LEFT_STATION, cookDoing, otherToo] as const,
    );
  const card = page.locator('.staffing-card');
  await show('use the bathroom', false);
  await expect(card).toContainText('Dilek is in the bathroom.');
  await expect(card).toContainText('This can last about 20 minutes');
  await expect(card.locator('[data-cover="selim"]')).toContainText('Then nobody works at the grill.');
  await show('use the bathroom', true);
  await expect(card.locator('[data-cover="selim"]')).toContainText('Another cook stays at the grill.');
  await show(null, false);
  await expect(card).toContainText('Dilek has stopped work for a moment.');
  await expect(card).not.toContainText('This can last');
  await card.locator('[data-cover=""]').click();
  await expect(card).not.toContainText('You are waiting for their answer.');
});

test('the cooks’ buttons stay where they are when an order comes or goes', async ({ page }) => {
  const s = newGame(42);
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  await resume(page, s);
  await expect(page.locator('[data-pick="selim"]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const tops = await page.evaluate(async () => {
    const path = '/pass/src/ui/app.ts';
    const { _debug } = await import(path);
    const state = _debug.state;
    const ticket = { ...state.tickets[0], at: state.minute, grill: 1, cold: 1, status: 'open' };
    return [[], [ticket]].map((tickets) => {
      state.tickets = tickets;
      _debug.draw();
      const height = document.querySelector('#rail')?.getBoundingClientRect().height;
      return { slips: document.querySelectorAll('#rail .slip').length, height };
    });
  });
  expect(tops.map((row) => row.slips)).toEqual([0, 1]);
  expect(Math.abs((tops[1]?.height ?? 0) - (tops[0]?.height ?? 99))).toBeLessThan(1);
});

test('the practice ends a while after the player has read the reply and closed the panel', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/');
  await page.locator('#new').click();
  await page.locator('#open-service').click();
  await page.locator('[data-pick="dilek"]').click();
  await page.locator('[data-v][data-now]').click();
  const practice = page.locator('[data-tutorial-step="result"]');
  await page.clock.runFor(3000);
  await expect(practice).toBeVisible();
  // Opened again in time, it stays.
  await page.locator('#close').click();
  await page.clock.runFor(2000);
  await page.locator('[data-pick="dilek"]').click();
  await page.clock.runFor(9000);
  await expect(practice).toBeVisible();
  await page.locator('#close').click();
  await page.clock.runFor(9000);
  await expect(page.locator('[data-tutorial-step]')).toHaveCount(0);
});
