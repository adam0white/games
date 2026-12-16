/** The kitchen picture during service, and the two pages that a player reads most. */
import { expect, type Page, test } from '@playwright/test';
import { advance } from '../../src/sim/host-policy.ts';
import { type GameState, newGame } from '../../src/sim/kitchen.ts';
import { keepKitchen } from './kitchen-save.ts';

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => {
  await page.route('https://human.adamwhite.work/**', (route) => route.fulfill({ status: 204, body: '' }));
  await page.addInitScript(() => localStorage.setItem('pass-teaching-done', '1'));
});
async function resume(page: Page, s: GameState) {
  await page.clock.install();
  await keepKitchen(page, s);
  await page.goto('/');
  await page.locator('#cont').click();
}
function secondNight(ready: (s: GameState) => boolean) {
  const s = newGame(42);
  while (s.night < 2 || s.phase !== 'service' || !ready(s)) advance(s, 'ask');
  return s;
}
const open = (s: GameState) => s.tickets.filter((t) => t.status === 'open').length;

test('a cook in the picture does the same as their button, and a slip opens the orders', async ({ page }) => {
  test.setTimeout(90_000);
  await resume(
    page,
    secondNight((s) => open(s) > 1 && s.request?.state !== 'asking' && !s.staffing?.some((d) => d.open)),
  );
  const button = page.locator('[data-pick="dilek"]');
  await page.locator('#scene .cook[data-cook="dilek"] .hit').click({ force: true });
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.verbs')).toBeVisible();
  await page.locator('#scene .name[data-cook="dilek"]').click({ force: true });
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#scene .slip-drawn').first().click({ force: true });
  await expect(page.locator('#rail .slip').first()).toBeVisible();
  await page.locator('#more').click();
  await expect(page.locator('#service-more')).toBeHidden();
  await expect(page.locator('#scene svg')).toHaveAttribute(
    'aria-label',
    /Selim is .*Dilek is .*Rafi is .*open orders/,
  );
});

for (const [width, height] of [
  [390, 844],
  [360, 690],
] as const)
  test(`nothing that happens in a night moves the cooks’ buttons at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    test.setTimeout(150_000);
    await resume(
      page,
      secondNight(() => true),
    );
    await expect(page.locator('[data-pick="selim"]')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const seen = await page.evaluate(async () => {
      const path = '/pass/src/ui/app.ts';
      const { _debug } = await import(path);
      const places = new Set<string>();
      const where: string[] = [];
      const status = new Set<string>();
      const cut = new Set<string>();
      while (_debug.state.phase === 'service' && _debug.state.minute % 1440 < 21 * 60) {
        _debug.step(1);
        if (_debug.state.phase !== 'service') break;
        _debug.draw();
        status.add(document.querySelector('#status')?.textContent ?? '');
        for (const id of ['status', 'caption']) {
          const line = document.getElementById(id);
          if (line && line.scrollHeight > line.clientHeight + 1) cut.add(line.textContent ?? '');
        }
        const at = [...document.querySelectorAll('[data-pick]')]
          .map((button) => {
            const box = button.getBoundingClientRect();
            return [box.x, box.y, box.width, box.height].map(Math.round).join(' ');
          })
          .join(' / ');
        if (!places.has(at)) where.push(document.querySelector('#status')?.textContent ?? '');
        places.add(at);
      }
      return { where, places: [...places], lines: status.size, cut: [...cut] };
    });
    // The night said several different things meanwhile.
    expect(seen.lines).toBeGreaterThan(5);
    expect(seen.places, seen.where.join(' | ')).toHaveLength(1);
    expect(seen.cut, 'lines that do not fit in their row').toEqual([]);
  });

test('the newest reply stands on the page once', async ({ page }) => {
  test.setTimeout(90_000);
  for (const width of [390, 1280]) await page.setViewportSize({ width, height: 844 });
  const s = secondNight((now) => now.said.some((x) => x.kind === 'answer' && now.minute - x.at <= 2));
  const reply = s.said.findLast((x) => x.kind === 'answer' && x.who !== 'chef')?.text ?? '-';
  await resume(page, s);
  await expect(page.locator('#caption')).toContainText(reply);
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const times = (await page.locator('#app').innerText()).split(reply).length - 1;
    expect(times, `${width} wide`).toBe(1);
  }
});

test('before service the goal, the money, every plan and the doors fit on a phone', async ({ page }) => {
  test.setTimeout(90_000);
  const s = newGame(42);
  while (s.night < 2) advance(s, 'ask');
  await resume(page, s);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.board-goal')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.till-bar')).toBeInViewport({ ratio: 1 });
  for (const cook of ['selim', 'dilek', 'rafi'])
    await expect(page.locator(`[data-board-cook="${cook}"] .board-short`)).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#open-service')).toBeInViewport({ ratio: 1 });
  // Three cooks, and then a fourth, who can join in the third week.
  for (const cooks of [3, 4]) {
    const over = await page.locator('.board-body').evaluate((el, count) => {
      const rows = [...el.querySelectorAll('.board-row')];
      if (rows.length < count) {
        rows[0]?.after((rows[0] as Element).cloneNode(true));
        // The early table and the help of the first week are gone when a fourth cook can work here.
        el.querySelector('.early-booking')?.remove();
        const goal = document.querySelector('.board-goal');
        if (goal) goal.textContent = 'Earn enough by Saturday to pay the bill.';
      }
      return { rows: el.querySelectorAll('.board-row').length, by: el.scrollHeight - el.clientHeight };
    }, cooks);
    expect(over.rows).toBe(cooks);
    expect(over.by, `${cooks} cooks`).toBeLessThanOrEqual(0);
  }
});

test('a player who wants less motion sees a still kitchen that is still true', async ({ page }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await resume(
    page,
    secondNight((s) => open(s) > 1),
  );
  await expect(page.locator('#scene .cook').first()).toBeAttached();
  const moving = await page.evaluate(async () => {
    const path = '/pass/src/ui/app.ts';
    const { _debug } = await import(path);
    let most = 0;
    let looks = '';
    const untold: string[] = [];
    for (let i = 0; i < 30 && _debug.state.phase === 'service'; i++) {
      _debug.step(1);
      _debug.draw();
      most = Math.max(
        most,
        (document.querySelector('#scene') as HTMLElement).getAnimations({ subtree: true }).length,
      );
      const picture = document.querySelector('#scene svg')?.getAttribute('aria-label') ?? '';
      for (const button of document.querySelectorAll('[data-pick]')) {
        const words = (button.getAttribute('aria-label') ?? '').split('. ').slice(1).join('. ');
        if (!words || !picture.includes(`${words}.`)) untold.push(`${button.ariaLabel} / ${picture}`);
        looks += words;
      }
    }
    return { most, looks, untold };
  });
  expect(moving.most).toBe(0);
  // A cook's button says in words what the picture shows.
  expect(moving.untold).toEqual([]);
  expect(moving.looks).toContain('is hurrying');
});
