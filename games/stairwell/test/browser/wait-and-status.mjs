import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { actBuilding, advanceBuildingMinute, openBuilding } from '../../src/sim/hf-game.ts';
import { clockOf, openTasks } from '../../src/sim/hf-view.ts';
import { nativeNotebook } from '../../src/ui/native-notebook.ts';

// Use a real replayable run at the reported situation. No test-only browser hooks or storage stubs.
const world = openBuilding(8, 'stairwell@17');
function go(to) {
  actBuilding(world, { kind: 'go', to });
  while (world.k.walk || world.k.busyTask !== null) advanceBuildingMinute(world);
}
go('bakery');
go('door:hacer');
const parcel = world.tasks.find((task) => task.kind === 'parcel' && task.for === 'burak');
while (world.minute < parcel.from) advanceBuildingMinute(world);
go('room');
go('door:burak');
assert.equal(parcel.carried, true);
assert.equal(parcel.done, undefined);
assert.equal(world.residents.find((resident) => resident.id === 'burak').where, 'work');
const tips = world.reports.reduce((sum, day) => sum + day.tips, 0);
assert.ok(tips > 0);
const earliestDeadline = Math.min(...openTasks(world).map((task) => task.by));
assert.ok(earliestDeadline < parcel.by, 'A later carried parcel must not control the HUD deadline');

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
  await page.locator('input[type=file]').setInputFiles({
    name: 'waiting-at-buraks-door.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(nativeNotebook(world))),
  });
  const wait = page.getByRole('button', { name: 'Skip to when Burak is back' });
  await wait.waitFor();
  assert.match(await page.locator('.job-count').textContent(), /^Jobs today 3\/\d+$/);
  assert.equal(await page.locator('.running-tips').textContent(), `Tips ₺${tips}`);
  assert.match(await page.locator('.next-due').textContent(), new RegExp(`${clockOf(earliestDeadline)}$`));
  assert.ok(await page.getByRole('button', { name: 'Skip to the next decision' }).isVisible());

  await page.getByRole('button', { name: 'Choose the next job' }).tap();
  await page.locator('[data-a=go], [data-start-work]').waitFor();
  await page.locator('[data-tab=none]').tap();
  await wait.tap();
  await page.getByRole('button', { name: 'Resume clock' }).waitFor();
  await page.getByRole('button', { name: 'Close conversation' }).waitFor();
  assert.equal(await wait.count(), 0);
  assert.match(await page.locator('.job-count').textContent(), /^Jobs today 4\/\d+$/);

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
