import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { firstPartyBoard } from '../../src/sim/firstweek.ts';
import { boardDefaults, queueInput, step } from '../../src/sim/kitchen.ts';
import { firstSunday, keepKitchen, keptKitchen } from './kitchen-save.ts';

async function title(page: Page) {
  await page.clock.install({ time: new Date('2026-10-20T12:00:00Z') });
  await page.addInitScript(() => {
    // The practice hints move the page to the button they explain.
    localStorage.setItem('pass-teaching-done', '1');
    Math.random = () => 0;
  });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
}

async function targets(page: Page, selector: string, firstScreen = true, scroll = false) {
  for (const target of await page.locator(selector).all()) {
    if (scroll) await target.scrollIntoViewIfNeeded();
    await expect(target).toBeVisible();
    if (scroll) await expect(target).toBeInViewport({ ratio: 1 });
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.width).toBeGreaterThanOrEqual(44);
    if (firstScreen) {
      expect(box?.y).toBeGreaterThanOrEqual(0);
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(690);
    }
  }
}

test('title pace is selected visibly and recorded before the first board input', async ({ page }) => {
  await title(page);
  const pace = page.locator('input[name="pace"][value="nevin"]');
  await expect(pace).not.toBeChecked();
  await pace.check();
  await expect(pace).toBeChecked();
  await targets(page, '.start-approaches label, #new, #other-ways');
  await page.locator('#new').tap();
  await page.locator('#open-service').tap();
  await expect
    .poll(async () => (await keptKitchen(page)).inputs)
    .toMatchObject([{ kind: 'pace', value: 'nevin' }, { kind: 'board' }, { kind: 'open' }]);
});

test('Begin at the second week opens two party choices and saves its Sunday', async ({ page }) => {
  await title(page);
  await page.locator('#other-ways').tap();
  await page.getByRole('button', { name: 'Begin at the second week', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Sunday, week 1' })).toBeVisible();
  await expect(page.locator('.party-card')).toHaveCount(2);
  for (const card of await page.locator('.party-card').all()) {
    for (const name of ['Promise it', 'No promise']) {
      const button = card.getByRole('button', { name, exact: true });
      await button.scrollIntoViewIfNeeded();
      await expect(button).toBeInViewport({ ratio: 1 });
    }
    await targets(page, '.party-card button', false);
  }
  const promise = page.locator('.party-card [data-val="promise"]').first();
  const key = await promise.getAttribute('data-key');
  await promise.tap();
  await expect
    .poll(async () => (await keptKitchen(page)).inputs.at(-1))
    .toMatchObject({ kind: 'choose', key, value: 'promise' });
  expect((await keptKitchen(page)).pages).toEqual([1]);
  await expect(page.locator(`button[data-key="${key}"][data-val="promise"]`)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const plain = page.locator('.party-card [data-val="plain"]:enabled').first();
  const plainKey = await plain.getAttribute('data-key');
  await plain.tap();
  await expect
    .poll(async () => (await keptKitchen(page)).inputs.at(-1))
    .toMatchObject({ kind: 'choose', key: plainKey, value: 'plain' });
  await page.reload();
  await page.locator('#other-ways').click();
  await expect(page.getByRole('button', { name: 'Turn back to Sunday, week 1', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Turn back to Sunday, week 1', exact: true }).click();
  await expect(page.locator('#title-confirm')).toContainText(
    'Everything you played after that Sunday will be lost.',
  );
  await page.locator('#title-confirm-yes').click();
  await expect(page.locator(`button[data-key="${key}"][data-val="promise"]`)).toBeEnabled();
});

/** The first night with a promised party, at one of its three moments. */
async function savedParty(page: Page, phase: 'board' | 'service' | 'evening') {
  const s = firstSunday();
  for (const id of s.sunday?.parties ?? [])
    queueInput(s, { kind: 'choose', key: `promise:${id}`, value: 'promise' });
  const booking = firstPartyBoard(s);
  if (phase !== 'board') {
    queueInput(s, { kind: 'board', rows: boardDefaults(s) });
    queueInput(s, { kind: 'open' });
    while (s.phase === 'service' && (phase === 'evening' || s.minute <= booking.at)) {
      if (s.request?.state === 'asking') queueInput(s, { kind: 'answer', choice: 'yes' });
      // No clean plate, so the party's order is still open when it is looked at.
      if (phase === 'service' && s.minute === booking.at - 1) s.plates = { clean: 0, pile: 0, dirty: [] };
      step(s);
    }
  }
  await page.clock.install({ time: new Date('2026-10-20T12:00:00Z') });
  await keepKitchen(page, s);
  await page.goto('/');
  await page.locator('#cont').click();
  await expect(page.locator('.title-page')).toHaveCount(0);
  return { s, booking };
}

const shots = join(process.env.PASS_SHOTS || join(tmpdir(), 'pass-shots'), 'ui-shots');
for (const width of [360, 1280]) {
  test(`title and Sunday renders at ${width}`, async ({ page }) => {
    mkdirSync(shots, { recursive: true });
    await page.setViewportSize({ width, height: width === 360 ? 690 : 800 });
    await title(page);
    if (process.env.PASS_SCREENSHOTS === '1')
      await page.screenshot({ animations: 'disabled', path: `${shots}/title-${width}.png` });
    await page.locator('#other-ways').tap();
    await page.locator('#week-two').tap();
    await expect(page.locator('.party-card')).toHaveCount(2);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    if (process.env.PASS_SCREENSHOTS === '1')
      await page.screenshot({ animations: 'disabled', path: `${shots}/sunday-${width}.png` });
    if (process.env.PASS_SCREENSHOTS === '1')
      await page.screenshot({
        animations: 'disabled',
        path: `${shots}/sunday-full-${width}.png`,
        fullPage: true,
      });
    if (width === 360) {
      for (const button of await page.locator('.party-card:first-of-type button').all()) {
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeInViewport({ ratio: 1 });
        const box = await button.boundingBox();
        expect(box?.height).toBeGreaterThanOrEqual(44);
        expect(box?.width).toBeGreaterThanOrEqual(44);
      }
    }
  });
  for (const phase of ['board', 'service', 'evening'] as const) {
    test(`party ${phase} renders at ${width}`, async ({ page }) => {
      mkdirSync(shots, { recursive: true });
      await page.setViewportSize({ width, height: width === 360 ? 690 : 800 });
      const { s, booking } = await savedParty(page, phase);
      await page.evaluate(() => document.fonts.ready);
      if (phase === 'service') await page.locator('#more').click();
      if (phase === 'service') await page.locator('.party-slip').scrollIntoViewIfNeeded();
      if (process.env.PASS_SCREENSHOTS === '1')
        await page.screenshot({ animations: 'disabled', path: `${shots}/${phase}-${width}.png` });
      if (process.env.PASS_SCREENSHOTS === '1')
        await page.screenshot({
          animations: 'disabled',
          path: `${shots}/${phase}-full-${width}.png`,
          fullPage: true,
        });
      if (phase === 'board') {
        await expect(page.locator('.board-parties')).toContainText(
          /No breaks fall during the party|Breaks during the party: /,
        );
        if (width === 360) await targets(page, '#open-service');
      }
      if (phase === 'evening') {
        const outcome = s.reports.at(-1)?.parties?.find((p) => p.party === booking.party);
        if (!outcome?.outcome) throw new Error('Expected reported party outcome');
        await expect(page.locator('.party-outcome')).toContainText(
          outcome.walked
            ? 'I had promised them.'
            : outcome.outcome === 'kept'
              ? 'It came on time, as you promised.'
              : 'We had agreed on a time.',
        );
      }
    });
  }
}

test('second-week start keeps Nevin’s pace as its first ordinary input', async ({ page }) => {
  await title(page);
  await page.locator('input[name="pace"][value="nevin"]').check();
  await page.locator('#other-ways').tap();
  await page.locator('#week-two').tap();
  await expect(page.getByRole('heading', { name: 'Sunday, week 1' })).toBeVisible();
  await expect
    .poll(async () => (await keptKitchen(page)).inputs[0])
    .toMatchObject({ kind: 'pace', value: 'nevin' });
});

test('evening and loss pages name a broken promise without claiming a short bill', async ({ page }) => {
  await savedParty(page, 'evening');
  await page.evaluate(() => {
    const app = Reflect.get(window, '__pass');
    const s = app.state;
    const report = s.reports.at(-1);
    report.parties = [{ party: s.bookings[0].party, promised: true, outcome: 'broken', waited: 7 }];
    report.bill = {
      week: 2,
      owed: 'Ahmet the butcher',
      amount: 3000,
      paid: true,
      short: 0,
      promiseBroken: true,
    };
    app.refresh();
  });
  await expect(page.locator('.party-outcome')).toContainText('We had agreed on a time.');
  await expect(page.locator('.page')).toContainText(
    'A promise was broken this week. That is one strike against the restaurant.',
  );
  await page.evaluate(() => {
    const app = Reflect.get(window, '__pass');
    app.state.lost = true;
    app.state.phase = 'end';
    app.refresh();
  });
  await expect(page.locator('.page')).toContainText(
    'A promise was broken this week. That is one strike against the restaurant.',
  );
  await expect(page.locator('.page')).not.toContainText('₺0 short');
});

test('the party line follows proposed meal breaks by cook name', async ({ page }) => {
  await savedParty(page, 'board');
  await expect(page.locator('.board-parties')).toContainText('No breaks fall during the party.');
  const selim = page.locator('[data-board-cook="selim"]');
  await selim.getByRole('button', { name: /^Change / }).tap();
  await selim.getByRole('button', { name: '19:45 during the rush', exact: true }).tap();
  await selim.getByRole('button', { name: 'Done', exact: true }).tap();
  await expect(page.locator('.board-parties')).toContainText(
    'Proposed breaks during the party: Selim’s break, 19:45–20:05.',
  );
});

test('the second-week board says nobody is on the oven and goes when someone takes it', async ({ page }) => {
  await title(page);
  await page.locator('#other-ways').tap();
  await page.getByRole('button', { name: 'Begin at the second week', exact: true }).tap();
  for (const button of await page.locator('.party-card [data-val="plain"]').all()) await button.tap();
  await page.getByRole('button', { name: 'Open on Wednesday', exact: true }).tap();
  const note = page.locator('.board-uncovered');
  // The days off are played in full first.
  await expect(note).toContainText('Nobody is working at the oven tonight.', { timeout: 60_000 });
  await expect(note).toContainText('The oven stays hot only while a cook stands at it.');
  if (process.env.PASS_SCREENSHOTS === '1') await page.screenshot({ path: `${shots}/board-oven-phone.png` });
  const rafi = page.locator('[data-board-cook="rafi"]');
  await rafi.getByRole('button', { name: /^Change / }).tap();
  await page
    .getByRole('dialog', { name: 'Rafi’s plan' })
    .getByRole('group', { name: /Station/ })
    .getByRole('button', { name: /oven/i })
    .tap();
  await expect(page.locator('.board-uncovered')).toHaveCount(0);
});
