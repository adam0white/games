/** Run against the Watch Vite server. This uses the app's worker and actual touch hit testing. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL(process.argv[2] ?? 'http://127.0.0.1:5188/watch/');
url.searchParams.set('seed', '7');

async function screenBox(locator, viewport) {
  await locator.waitFor();
  const box = await locator.boundingBox();
  const label = (await locator.getAttribute('aria-label')) ?? (await locator.textContent());
  assert(box && box.width > 0 && box.height > 0, `No visible box for ${label}`);
  assert(
    box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height,
    `Off screen at ${viewport.width}x${viewport.height}: ${label} ${JSON.stringify(box)}`,
  );
  return box;
}

async function checkControl(button, viewport, below = 0) {
  const box = await screenBox(button, viewport);
  const label = (await button.getAttribute('aria-label')) ?? (await button.textContent());
  assert(box.y >= below, `Control overlaps the scene: ${label}`);
  const covered = await button.evaluate((el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return [
      [width / 2, 1],
      [width / 2, height - 1],
      [1, height / 2],
      [width - 1, height / 2],
      [width / 2, height / 2],
    ].some(([x, y]) => !el.contains(document.elementFromPoint(left + x, top + y)));
  });
  assert(!covered, `Clipped or covered touch target at ${viewport.width}x${viewport.height}: ${label}`);
}

async function checkScene(page, phase, viewport) {
  const canvas = page.locator(`.phase-${phase} .w-mapwrap .watch-scene canvas[role="img"]`);
  const box = await screenBox(canvas, viewport);
  const ratio = box.height / viewport.height;
  const minimum = viewport.height * 0.38 - 1; // Allow one CSS pixel of layout rounding.
  assert(box.height >= minimum && ratio <= 0.45, `${phase} scene height is ${(ratio * 100).toFixed(1)}%`);
  await page.waitForFunction((selector) => {
    const canvas = document.querySelector(selector);
    const context = canvas?.getContext('2d');
    return context && context.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3] > 0;
  }, `.phase-${phase} .watch-scene canvas[role="img"]`);
  return box;
}

async function waitForDawn(page) {
  const dawn = page.locator('.phase-dawn');
  const silence = page.getByRole('button', { name: /say nothing/ });
  const deadline = Date.now() + 120_000;
  while (!(await dawn.count())) {
    assert(Date.now() < deadline, 'The first watch never reached dawn');
    if (await silence.isVisible()) await silence.tap();
    await page.waitForTimeout(150);
  }
}

const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    const page = await browser.newPage({
      viewport,
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
      reducedMotion: 'reduce',
    });
    try {
      await page.goto(url.href);
      await page.getByRole('button', { name: 'Go up to the wall' }).tap();
      const dusk = await checkScene(page, 'dusk', viewport);
      const begin = page.getByRole('button', { name: 'Begin the watch', exact: true });
      await checkControl(begin, viewport, dusk.y + dusk.height);

      // The store opens the granary, and the same tap's click must not close it again.
      await page.touchscreen.tap(dusk.x + dusk.width * 0.7, dusk.y + dusk.height * 0.86);
      const granary = page.getByRole('dialog', { name: 'Granary' });
      await granary.waitFor();
      await page.waitForTimeout(400);
      assert(await granary.isVisible(), 'The granary closed on the tap that opened it');
      await granary.getByRole('button', { name: 'Done' }).tap();
      await granary.waitFor({ state: 'hidden' });

      // The East wall has no watchers on seed 7. Its centre is between the two post slots.
      const tapEastWall = (box) => page.touchscreen.tap(box.x + box.width * 0.875, box.y + box.height * 0.57);
      await page.getByRole('button', { name: /Starts at Gate/ }).waitFor();
      await tapEastWall(dusk);
      await page.getByRole('button', { name: /Starts at East wall/ }).waitFor();
      await page.locator('.w-dusk .w-roster .w-person-tamar').tap();
      const posting = await checkScene(page, 'dusk', viewport);
      const postChoices = page.locator('.w-dusk .w-places button:not([disabled])');
      await postChoices.first().waitFor();
      for (const choice of await postChoices.all())
        await checkControl(choice, viewport, posting.y + posting.height);
      await checkControl(
        page.getByRole('button', { name: 'Done', exact: true }),
        viewport,
        posting.y + posting.height,
      );
      await tapEastWall(posting);
      await page
        .locator('.w-posted-line')
        .filter({ hasText: /Tamar.* is posted on the east wall/i })
        .waitFor();

      await checkControl(begin, viewport, dusk.y + dusk.height);
      await begin.tap();
      const night = await checkScene(page, 'night', viewport);
      const lantern = page.getByRole('group', { name: 'Move the lantern' }).getByRole('button');
      assert.equal(await lantern.count(), 4);
      for (const wall of await lantern.all()) await checkControl(wall, viewport, night.y + night.height);
      await checkControl(
        page.locator('.w-night-commit').getByRole('button', { name: /Ring the bell/ }),
        viewport,
        night.y + night.height,
      );
      const speeds = page.getByRole('group', { name: 'Speed' });
      for (const label of ['Slow', 'Steady', 'Fast']) {
        await checkControl(speeds.getByRole('button', { name: label, exact: true }), viewport);
      }
      // A watcher's sheet keeps its requests on screen, below the picture.
      await page.locator('.w-night-roster button').first().tap();
      await page.waitForTimeout(300);
      const sheet = await page.locator('.phase-night .watch-scene canvas[role="img"]').boundingBox();
      for (const name of ['Send relief', 'Send help'])
        await checkControl(page.getByRole('button', { name, exact: true }), viewport, sheet.y + sheet.height);
      await page.locator('.w-account-close').tap();
      await speeds.getByRole('button', { name: 'Fast', exact: true }).tap();
      await waitForDawn(page);

      const dawn = await checkScene(page, 'dawn', viewport);
      await checkControl(
        page.getByRole('button', { name: 'On to dusk', exact: true }),
        viewport,
        dawn.y + dawn.height,
      );
      console.log(`PASS ${viewport.width}x${viewport.height} scene, primary controls and wall posting`);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
