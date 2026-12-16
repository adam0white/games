import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Use a real replayable run at the reported situation. No test-only browser hooks or storage stubs.
// The notebook is built inside the page with the game's own modules (Vite dev): a notebook
// built in Node can differ from the browser in the last bit of Math.log and fail replay.
async function buildWaitingNotebook(page) {
  return page.evaluate(async () => {
    const { actBuilding, advanceBuildingMinute, openBuilding } = await import(
      '/stairwell/src/sim/hf-game.ts'
    );
    const { clockOf, openTasks } = await import('/stairwell/src/sim/hf-view.ts');
    const { nativeNotebook } = await import('/stairwell/src/ui/native-notebook.ts');
    const world = openBuilding(8);
    const go = (to) => {
      actBuilding(world, { kind: 'go', to });
      while (world.k.walk || world.k.busyTask !== null) advanceBuildingMinute(world);
    };
    go('bakery');
    go('door:hacer');
    const parcel = world.tasks.find((task) => task.kind === 'parcel' && task.for === 'burak');
    while (world.minute < parcel.from) advanceBuildingMinute(world);
    go('room');
    go('door:burak');
    // Counted from the orders themselves. How many are done by now depends on who was at home.
    const finished = world.tasks.filter((task) => task.done !== undefined).length;
    const earliestDeadline = Math.min(...openTasks(world).map((task) => task.by));
    return {
      text: JSON.stringify(nativeNotebook(world)),
      finished,
      parcel: parcel.id,
      carried: parcel.carried,
      done: parcel.done ?? null,
      burakWhere: world.residents.find((resident) => resident.id === 'burak').where,
      tips: world.reports.reduce((sum, day) => sum + day.tips, 0),
      earliestDeadline,
      parcelBy: parcel.by,
      deadlineClock: clockOf(earliestDeadline),
    };
  });
}

const url = process.env.STAIRWELL_TEST_URL ?? 'http://127.0.0.1:5179/stairwell/';
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true });
  page.setDefaultTimeout(60_000);
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort(),
  );
  const file = new URL('file/', url);
  file.searchParams.set('lab', '1');
  await page.goto(file.href);
  const run = await buildWaitingNotebook(page);
  assert.equal(run.carried, true);
  assert.equal(run.done, null);
  assert.equal(run.burakWhere, 'work');
  const tips = run.tips;
  assert.ok(tips > 0);
  assert.ok(run.earliestDeadline < run.parcelBy, 'A later carried parcel must not control the HUD deadline');
  await page.locator('input[type=file]').setInputFiles({
    name: 'waiting-at-buraks-door.json',
    mimeType: 'application/json',
    buffer: Buffer.from(run.text),
  });
  const wait = page.getByRole('button', { name: 'Skip to when Burak is back' });
  // With other work left, the main button offers that work. Waiting for Burak is a choice from the orders.
  await page.locator('[data-a=go], [data-start-work]').waitFor();
  assert.equal(await wait.count(), 0);
  const choose = async () => {
    await page.locator('[data-tab=orders]').tap();
    await page.locator(`[data-t="${run.parcel}"]`).tap();
    await wait.waitFor();
  };
  await choose();
  assert.ok(run.finished > 0);
  assert.match(
    await page.locator('.job-count').textContent(),
    new RegExp(`^Jobs today ${run.finished}/\\d+$`),
  );
  assert.equal(await page.locator('.running-tips').textContent(), `Tips ₺${tips}`);
  assert.match(await page.locator('.next-due').textContent(), new RegExp(`${run.deadlineClock}$`));
  assert.ok(await page.getByRole('button', { name: 'Skip to the next decision' }).isVisible());

  await page.getByRole('button', { name: 'Choose the next job' }).tap();
  await page.locator('[data-a=go], [data-start-work]').waitFor();
  await page.locator('[data-tab=none]').tap();
  await choose();
  // Waiting stops on the way for each order that is about to be late, and says so. Then it goes on.
  const close = page.getByRole('button', { name: 'Close conversation' });
  for (let stops = 0; stops < 12 && !(await close.count()); stops++) {
    if (!(await wait.count())) await choose();
    const before = await page.locator('.topbar, header').first().textContent();
    await wait.tap();
    await page.waitForFunction(
      (old) => document.querySelector('.topbar, header')?.textContent !== old,
      before,
    );
    await page.getByRole('button', { name: 'Resume clock' }).waitFor();
  }
  await close.waitFor();
  assert.equal(await wait.count(), 0);
  const count = await page.locator('.job-count').textContent();
  assert.ok(Number(count.match(/^Jobs today (\d+)\//)?.[1]) > run.finished, count);

  const snapshot = await page.locator('.day').ariaSnapshot();
  assert.doesNotMatch(snapshot, /^\s*- button(?:\s+\[[^\n]*\])?\s*$/m);
  assert.doesNotMatch(snapshot, /^\s*- button "BUTTON"/m);
  await page.getByRole('button', { name: 'Game menu' }).tap();
  await page.getByText('Debug', { exact: true }).tap();
  await page.getByText('No build information is available.', { exact: true }).waitFor();
  console.log('PASS: waiting controls, deadline and tips, parcel handover, and named conversation buttons');
} finally {
  await browser.close();
}
