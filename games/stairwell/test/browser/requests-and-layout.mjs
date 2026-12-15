// Run against Vite dev. A Tuesday with an open pair of requests, on a short phone and on a desktop.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { actBuilding, advanceBuildingMinute, openBuilding } from '../../src/sim/hf-game.ts';
import { activeContestedSituation } from '../../src/sim/hf-situations.ts';
import { nativeNotebook } from '../../src/ui/native-notebook.ts';

const url = process.env.STAIRWELL_TEST_URL ?? 'http://127.0.0.1:5179/stairwell/';
const world = openBuilding(453, 'stairwell@20');
while (!activeContestedSituation(world)) {
  if (world.phase === 'day') advanceBuildingMinute(world);
  else actBuilding(world, { kind: 'next' });
}
const buffer = Buffer.from(JSON.stringify(nativeNotebook(world)));
const browser = await chromium.launch();
try {
  for (const [width, height] of [
    [360, 640],
    [1280, 720],
  ]) {
    const phone = width < 900;
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: phone,
      isMobile: phone,
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(120_000);
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort(),
    );
    await page.goto(new URL('file/?lab=1', url).href);
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'tuesday.json', mimeType: 'application/json', buffer });
    const requests = page.locator('[data-situation]');
    await requests.waitFor();

    // Automatic waits while there is something to decide: reading costs no deadline.
    const minute = () => page.evaluate(() => window.__st.s.minute);
    const opened = await minute();
    await page.waitForTimeout(3_000);
    assert.equal(await minute(), opened, 'The clock ran while the player was reading');
    assert.match(await page.locator('.clock-rate').textContent(), /Time waits for your next move/);

    // With a running clock, open the requests while a clock tick is in flight: the choices must not stay disabled.
    await page.locator('.game-menu').click();
    await page.getByText('Clock speed', { exact: true }).click();
    await page.getByRole('button', { name: 'Fast · 12 min/s' }).click();
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(300 + i * 130);
      await requests.click();
      const dialog = page.locator('dialog.situation');
      await dialog.waitFor();
      const choices = await dialog
        .locator('[data-settle]')
        .evaluateAll((all) => all.map((b) => ({ off: b.disabled, text: b.textContent })));
      assert.equal(choices.length, 2);
      for (const choice of choices) {
        assert.equal(choice.off, false, 'An idle caretaker must be able to choose');
        assert.match(choice.text, /\d+ min.*Helps \p{L}+\. Lets \p{L}+ down\./u);
      }
      await dialog.locator('form button').click();
    }

    await page.evaluate(() => {
      const game = window.__st;
      game.clearSelection();
      game.s.k.at = 'door:sevim';
      game.s.residents.find((resident) => resident.id === 'sevim').where = 'home';
      game.setSheet('none');
      game.render();
    });
    await page.getByRole('button', { name: 'Close conversation' }).waitFor();
    const box = await page.evaluate(() => {
      const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
      return {
        sheet: rect('.play-panel > .sheet').height,
        stripTop: rect('.state-strip').top,
        stripBottom: rect('.state-strip').bottom,
        tabsTop: rect('.sheet-tabs').top,
      };
    });
    assert.ok(box.sheet >= 60, `The spoken line has no room: ${JSON.stringify(box)}`);
    assert.ok(
      box.stripTop >= -1 && box.stripBottom <= box.tabsTop + 1,
      `The status line overlaps its neighbours: ${JSON.stringify(box)}`,
    );
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/conversation-${width}.png` });

    // She goes back to her flat from the step: the line agrees with the map, which shows her in.
    const line = await page.evaluate(() => {
      const game = window.__st;
      const sevim = game.s.residents.find((resident) => resident.id === 'sevim');
      game.s.k.at = 'step';
      game.s.residents.forEach((resident) => {
        if (resident.where === 'step') resident.where = 'shop';
      });
      sevim.where = 'step';
      game.render();
      sevim.where = 'home';
      game.render();
      return document.querySelector('.sheet .departure')?.textContent;
    });
    assert.equal(line, 'Sevim has gone home to flat 2.');
    await page.close();
    console.log(`PASS: requests and conversation layout at ${width}×${height}`);
  }
} finally {
  await browser.close();
}
