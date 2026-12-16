// A first-time player follows visible controls and never reads body copy.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const url = process.env.STAIRWELL_TEST_URL ?? 'http://127.0.0.1:5179/stairwell/';
async function title(width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 500,
    serviceWorkers: 'block',
  });
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort(),
  );
  await page.goto(url);
  return page;
}
async function opening(width, height, work = false) {
  const page = await title(width, height);
  if (work) {
    await page.locator('[data-a=other]').click();
    await page.locator('[data-work-start]').click();
  } else {
    await page.getByRole('button', { name: 'Begin on Monday' }).click();
  }
  // The game starts asynchronously; count() does not wait for the map.
  await page.locator('.scene .door').first().waitFor({ timeout: 10_000 });
  return page;
}
try {
  const cold = await title(360, 690);
  await cold.locator('[data-a=other]').click();
  await cold.locator('[data-people]').click();
  await cold
    .getByRole('dialog', { name: 'People across games' })
    .getByRole('button', { name: 'Back to game' })
    .click();
  await cold.locator('.other-ways[open]').getByRole('button', { name: 'Back to game' }).click();
  const start = performance.now();
  await cold.getByRole('button', { name: 'Begin on Monday' }).tap();
  await cold.locator('[data-a=go]').waitFor({ timeout: 10_000 });
  await cold.locator('[data-a=go]').tap();
  await cold.locator('.travel-status').waitFor({ timeout: 10_000 });
  const seconds = (performance.now() - start) / 1000;
  assert.ok(seconds <= 10, `Default opening and first choice took ${seconds.toFixed(2)} seconds`);
  await cold.locator('[data-a=wait]').tap();
  await cold.getByRole('button', { name: 'Resume clock' }).waitFor({ timeout: 10_000 });
  const phone = await opening(360, 690);
  const doors = phone.locator('.door > .hit');
  assert.equal(await doors.count(), 5);
  for (const hit of await doors.all()) {
    const box = await hit.boundingBox();
    assert.ok(box && box.width >= 44 && box.height >= 44, JSON.stringify(box));
    const { x, y, width, height } = box;
    await phone.touchscreen.tap(x + width / 2, y + height / 2);
    assert.equal(await hit.evaluate((rect) => rect.parentElement.getAttribute('aria-pressed')), 'true');
  }
  await phone.locator('.door[data-go="door:hacer"]').tap();
  await phone.locator('[data-a=go]').tap();
  await phone.locator('[data-a=close][aria-label="Close conversation"]').waitFor({ timeout: 30_000 });
  // A first visit can open without a spoken line (Hacer is busy at 07:01), so do not wait for one.
  const previousLine = await phone
    .locator('.journal')
    .evaluate((journal) => journal.querySelector('[data-n]:last-child')?.getAttribute('data-n') ?? null);
  await phone.getByRole('button', { name: 'Anything new?' }).click();
  await phone.waitForFunction(
    (old) => (document.querySelector('.journal [data-n]:last-child')?.getAttribute('data-n') ?? null) !== old,
    previousLine,
  );
  // The answer stands above the choices, whole, and the log below does not print it again.
  const answer = phone.locator('.door-context > .said');
  const [spoken, box, height] = [
    await answer.textContent(),
    await answer.boundingBox(),
    await phone.evaluate(() => innerHeight),
  ];
  assert.ok(spoken && box && box.y >= 0 && box.y + box.height <= height);
  // The log holds the answer. The one row it may hide is that answer, so nothing else can go missing.
  const rows = await phone
    .locator('.journal > [data-n]')
    .evaluateAll((all) =>
      all.map((row) => ({
        shown: row.checkVisibility(),
        words: row.querySelector('.hand')?.textContent ?? '',
      })),
    );
  assert.ok(rows.length > 0, 'The log is empty after an answer');
  const hidden = rows.filter((row) => !row.shown);
  assert.ok(
    hidden.length <= 1 && hidden.every((row) => row.words && spoken.includes(row.words)),
    JSON.stringify(rows),
  );
  for (const words of await phone.locator('.journal > [data-n]:visible > .hand').allTextContents())
    assert.ok(!spoken.includes(words), `The log repeats the spoken line: ${words}`);
  assert.ok(
    await phone.locator('.journal').evaluate((journal) => {
      const viewport = journal.getBoundingClientRect();
      const range = document.createRange();
      const text = document.createTreeWalker(journal, NodeFilter.SHOW_TEXT);
      const lines = [];
      while (text.nextNode()) {
        if (!text.currentNode.textContent.trim()) continue;
        range.selectNodeContents(text.currentNode);
        for (const rect of range.getClientRects()) {
          if (rect.width && !lines.some((line) => Math.abs(line.bottom - rect.bottom) < 3)) lines.push(rect);
        }
      }
      return (
        // Nothing is left for the log when the answer above is all that was said.
        lines
          .slice(-2)
          .every(
            (line) =>
              line.top >= viewport.top - 1 && line.bottom <= Math.min(viewport.bottom + 1, innerHeight),
          )
      );
    }),
  );
  assert.equal(await phone.locator('[data-a=wait]').isDisabled(), true);
  await phone.locator('.game-menu').click();
  assert.equal(await phone.getByText('Debug', { exact: true }).count(), 0);
  await phone.getByRole('button', { name: 'Lab privacy' }).click();
  await phone.getByRole('button', { name: 'Back to game' }).click();
  await phone.getByText('Clock speed', { exact: true }).click();
  await phone.getByRole('button', { name: 'Fast · 12 min/s' }).click();
  assert.equal(
    await phone.getByRole('button', { name: 'Fast · 12 min/s' }).getAttribute('aria-pressed'),
    'true',
  );
  await phone.getByRole('button', { name: 'Resume', exact: true }).click();
  const desktop = await opening(1280, 800);
  assert.equal(await desktop.locator('.scene .door').count(), 5);
  assert.ok(await desktop.locator('.journal').isVisible());
  console.log(
    `PASS: default opening in ${seconds.toFixed(2)}s, phone doors, conversation, and desktop journal`,
  );
  const page = await opening(390, 844, true);
  await page.locator('.tutorial-prompt').waitFor({ timeout: 30000 });
  await page.locator('[data-tab=orders]').click();
  const order = page.locator('.tutorial-target[data-t]');
  await order.waitFor();
  await order.click();
  await page.locator('.tutorial-target[data-a=go]').click();
  await page.locator('.tutorial-target.travel-status').waitFor();
  await page.locator('[data-tab=orders]').waitFor();
  await page.locator('.tutorial-target[data-a=go]').waitFor({ timeout: 60000 });
  await page.locator('.tutorial-target[data-a=go]').click();
  await page.locator('.tutorial-target.order-pips').waitFor({ timeout: 60000 });
  assert.equal(await page.locator('.tutorial-prompt').count(), 1);
  await page.locator('.tutorial-prompt button').click();
  assert.equal(await page.locator('.tutorial-prompt').count(), 0);
  await page.locator('.game-menu').click();
  await page.getByRole('button', { name: 'Replay tutorial' }).click();
  await page.locator('.tutorial-prompt').waitFor();
  await page.locator('.tutorial-prompt button').click();
  assert.equal(await page.locator('.tutorial-prompt').count(), 0);
  const direct = await opening(390, 844, true);
  await direct.locator('.tutorial-prompt').waitFor({ timeout: 30000 });
  await direct.locator('[data-a=go]').click();
  await direct.locator('.tutorial-target.travel-status').waitFor();
  await direct.locator('.tutorial-target[data-a=go]').waitFor({ timeout: 60000 });
  await direct.locator('.tutorial-target[data-a=go]').click();
  await direct.locator('.tutorial-target.order-pips').waitFor({ timeout: 60000 });
  // Editions 17+ steer the tutorial to the next order that can still be on time, so a random
  // opening may never show the late prompt. Use seed 8 at 09:05, when every bread order is overdue
  // and nothing else is open. The notebook is built in the page with the game's own modules.
  const late = await title(390, 844);
  const lateFile = new URL('file/', url);
  lateFile.searchParams.set('lab', '1');
  await late.goto(lateFile.href);
  const lateNotebook = await late.evaluate(async () => {
    const { advanceBuildingMinute, openBuilding } = await import('/stairwell/src/sim/hf-game.ts');
    const { openTasks } = await import('/stairwell/src/sim/hf-view.ts');
    const { nativeNotebook } = await import('/stairwell/src/ui/native-notebook.ts');
    const world = openBuilding(8);
    while (world.minute < 9 * 60 + 5) advanceBuildingMinute(world);
    return {
      allOverdue: openTasks(world).every((task) => task.by < world.minute),
      text: JSON.stringify(nativeNotebook(world)),
    };
  });
  assert.ok(lateNotebook.allOverdue);
  await late.locator('input[type=file]').setInputFiles({
    name: 'late-at-0905.json',
    mimeType: 'application/json',
    buffer: Buffer.from(lateNotebook.text),
  });
  await late.locator('[data-a=go]').waitFor({ timeout: 30000 });
  await late.locator('.game-menu').click();
  await late.getByRole('button', { name: 'Replay tutorial' }).click();
  await late.locator('.tutorial-late').waitFor();
  assert.equal(await late.locator('.tutorial-late').count(), 1);
  await late.locator('[data-a=go]').click();
  await late.locator('.tutorial-target[data-a=go]').waitFor({ timeout: 60000 });
  await late.locator('.tutorial-target[data-a=go]').click();
  await late.locator('.tutorial-target.order-pips').waitFor({ timeout: 60000 });
  assert.equal(await late.locator('.tutorial-prompt.tutorial-late').count(), 1);
  console.log('PASS: first order, on-time and late outcomes, replay, skip and direct Go');
} finally {
  await browser.close();
}
