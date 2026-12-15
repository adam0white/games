import { expect, test } from '@playwright/test';
import { boardDefaults, newGame, queueInput } from '../../src/sim/kitchen.ts';
import { keepKitchen } from './kitchen-save.ts';

test.beforeEach(async ({ page }) => {
  const s = newGame(42);
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  await page.clock.install();
  await page.addInitScript(() => localStorage.setItem('hf-lab-recording-off', '1'));
  await keepKitchen(page, s);
  await page.goto('/');
  await page.locator('#cont').click();
  await expect(page.locator('#clock')).toBeVisible();
});

test('quiet service exposes agreements and dates its journal without opening the introduction', async ({
  page,
}) => {
  await expect(page.locator('.journal details')).not.toHaveAttribute('open', '');
  await expect(page.locator('.journal > .hand').first()).toContainText('cold side until 18:35');
  await expect(page.locator('.journal > .hand').first().locator('time')).toHaveText('17:25');
  await page.locator('.journal summary').click();
  await page.clock.runFor(1000);
  await expect(page.locator('.journal details')).toHaveAttribute('open', '');
  await expect(page.locator('.journal')).toContainText('grill until 18:10');
});

test('counter-offer names its cook and a non-station activity explains their whereabouts', async ({
  page,
}) => {
  // The made-up activity must last until the page is read.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  // The minute passes first: it can bring an order or longer words, which is not what this test is about.
  await page.evaluate(async () => {
    const path = '/pass/src/ui/app.ts';
    const { _debug } = await import(path);
    _debug.step(1);
    _debug.draw();
  });
  // A font that arrives later wraps the lines above differently.
  await page.evaluate(() => document.fonts.ready);
  const otherCook = await page.locator('[data-pick="dilek"]').boundingBox();
  await page.evaluate(async () => {
    const path = '/pass/src/ui/app.ts';
    const { _debug } = await import(path);
    // UI-only fixture: simulate a recorded answer and current prayer, without altering rules.
    const s = _debug.state;
    s.lastAnswer = {
      who: 'selim',
      at: s.minute,
      text: 'Let me pray first, Chef.',
      verdict: 'modified',
      counter: 'dish',
    };
    const simPath = '/pass/src/sim/kitchen.ts';
    const { personOf } = await import(simPath);
    const activity = personOf(s, 'selim').activity;
    if (!activity) throw new Error('Expected activity');
    activity.affordanceId = 'pray';
    activity.affordance.label = 'pray maghrib';
    _debug.draw();
  });
  expect(await page.locator('[data-pick="dilek"]').boundingBox()).toEqual(otherCook);
  await expect(page.locator('[data-counter]')).toContainText('Selim');
  await page.locator('[data-pick="selim"]').click();
  await expect(page.locator('.station-duration')).toContainText('saying the sunset prayer, in the storeroom');
  await expect(page.locator('.panel-reply')).toContainText('Let me pray first');
  await page.evaluate(async () => {
    const path = '/pass/src/ui/app.ts';
    const { _debug } = await import(path);
    const s = _debug.state;
    s.said.push({ ...s.lastAnswer, kind: 'answer' });
    s.lastAnswer = { who: 'dilek', at: s.minute, text: 'Fine.', verdict: 'assented' };
    _debug.draw();
  });
  await expect(page.locator('.panel-reply')).toContainText('Let me pray first');
});
