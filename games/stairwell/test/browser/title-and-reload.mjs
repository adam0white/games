/** The title shows the building with every button in reach, and work that is done survives an immediate reload. */
import assert from 'node:assert/strict';
import * as playwright from 'playwright';

const url = process.env.STAIRWELL_TEST_URL ?? 'http://127.0.0.1:5179/stairwell/';
const browserName = process.env.STAIRWELL_TEST_BROWSER ?? 'chromium';
const browser = await playwright[browserName].launch({ headless: true });
const sizes = [
  [390, 844],
  [360, 640],
  [1280, 720],
];

async function assertTitleFits(page, saved) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const picture = await page.locator('.title-building .cutaway').boundingBox();
    assert.ok(picture && picture.height >= 96, `picture at ${width}x${height}`);
    const parts = [
      '.title-notebook',
      '[data-a=other]',
      '[data-a=new]',
      ...(saved ? ['[data-a=continue]'] : []),
    ];
    for (const part of parts) {
      const reach = await page.locator(part).evaluate((node) => {
        const box = node.getBoundingClientRect();
        const body = node.closest('.page-body, .action-bar').getBoundingClientRect();
        return box.top >= body.top - 1 && box.bottom <= Math.min(body.bottom, innerHeight) + 1;
      });
      assert.ok(reach, `${part} is on screen at ${width}x${height}`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

const gained = (page) =>
  page.evaluate(() => ({
    clock: document.querySelector('.topbar-words').textContent,
    work: document.querySelector('.state-strip').textContent.match(/Jobs today \d+\/\d+/)?.[0],
    tips: document.querySelector('.state-strip').textContent.match(/₺\d+/)?.[0],
  }));

try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  await page.goto(url);
  await page.locator('[data-a=new]').waitFor();
  await assertTitleFits(page, false);
  await page.locator('[data-a=new]').tap();
  for (const arrived of [/bakery/, /flat \d/]) {
    await page.locator('[data-a=go]:not([disabled])').tap();
    await page.waitForFunction(
      (words) => {
        const top = document.querySelector('.topbar-words').textContent;
        return !top.includes('→') && new RegExp(words).test(top);
      },
      arrived.source,
      { timeout: 30_000 },
    );
  }
  const before = await gained(page);
  assert.match(before.work, /Jobs today 1\//);
  await page.waitForTimeout(1000);
  await page.reload();
  await page.locator('[data-a=continue]').waitFor();
  await assertTitleFits(page, true);
  const clock = before.clock.match(/\d\d:\d\d/)[0];
  assert.ok((await page.locator('#saved-summary').textContent()).includes(clock));
  assert.ok((await page.locator('.title-building').getAttribute('aria-label')).includes(clock));
  await page.locator('[data-a=continue]').tap();
  await page.locator('.state-strip').waitFor({ timeout: 30_000 });
  assert.deepEqual(await gained(page), before);
  console.log(
    `PASS: title picture and buttons at three sizes; a delivery survives a reload (${browserName})`,
  );
  await context.close();
} finally {
  await browser.close();
}
