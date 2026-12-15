import { readFile, writeFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { validateReplayFile } from '../../src/sim/continuation.ts';
import { boardDefaults, newGame, plainState, queueInput, step } from '../../src/sim/kitchen.ts';
import { labRecord } from '../../src/ui/lab-record.ts';

async function menu(page: Page) {
  await page.locator('#game-menu').click();
  await page.getByText('Help and version', { exact: true }).click();
}
async function copy(page: Page, path: string) {
  const pending = page.waitForEvent('download');
  await page.locator('#help-copy').click();
  await (await pending).saveAs(path);
  return JSON.parse(await readFile(path, 'utf8'));
}
async function chooseFile(page: Page, path: string) {
  const pending = page.waitForEvent('filechooser');
  await page.locator('#help-open').click();
  await (await pending).setFiles(path);
}
async function nativeBytes(page: Page) {
  return page.evaluate(async () => {
    const result: Record<string, unknown> = {};
    for (const item of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(item.name as string);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const stores: Record<string, unknown> = {};
      for (const name of db.objectStoreNames)
        stores[name] = await new Promise((resolve, reject) => {
          const request = db.transaction(name, 'readonly').objectStore(name).getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      db.close();
      result[item.name as string] = stores;
    }
    // Opening a file first saves the kitchen on the page again. That gives a new revision of the same kitchen.
    return JSON.stringify(result, (key, value) =>
      key === 'stamp' || key === 'digest'
        ? undefined
        : value instanceof ArrayBuffer
          ? [...new Uint8Array(value)].join()
          : value,
    );
  });
}

for (const [width, height] of [
  [360, 690],
  [1280, 800],
] as const) {
  test(`current files survive public input and reload at ${width}x${height}`, async ({ page }, info) => {
    test.setTimeout(240000);
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => localStorage.setItem('hf-lab-recording-off', '1'));
    await page.goto('/?lab=1');
    await page.locator('#new').click();
    await page.locator('#open-service').click();
    await page.waitForTimeout(6500);
    await page.locator('#people').click();
    await page.getByRole('button', { name: 'Talk with Selim another time', exact: true }).click();
    await menu(page);
    const before = await copy(page, info.outputPath('native.json'));
    await page.reload();
    await page.locator('#cont').click();
    await menu(page);
    await page.locator('#help-verify').click();
    await expect(page.locator('#help-result')).toHaveText('The replay matches this game.');
    await page.waitForFunction(() =>
      document.querySelector('#save-result')?.textContent?.includes('saved and paused'),
    );
    const original = await nativeBytes(page);
    await chooseFile(page, info.outputPath('native.json'));
    await page.locator('#help-play').click();
    await expect(page.locator('.run-status')).toContainText('matches the saved game');
    await menu(page);
    const imported = await copy(page, info.outputPath('imported.json'));
    expect(imported.continuity.fileOrigin).toBe(true);
    expect(imported.continuity.ownedHeads).toEqual({});
    expect(imported.state).toEqual(before.state);
    expect(await nativeBytes(page)).toBe(original);
    await page.locator('#menu-back').click();
    await page.waitForTimeout(1500);
    await page.locator('#people').click();
    await page.getByRole('button', { name: 'Talk with Selim another time', exact: true }).click();
    await menu(page);
    const next = await copy(page, info.outputPath('next.json'));
    expect(next.inputs.length).toBeGreaterThan(before.inputs.length);
    expect(plainState(await validateReplayFile(next))).toEqual(next.state);
    expect(await nativeBytes(page)).toBe(original);
    for (const kind of ['host', 'cook']) {
      const corrupt = structuredClone(next);
      if (kind === 'host') corrupt.state.till += 1;
      else corrupt.state.people[0].now += 1;
      const path = info.outputPath(`corrupt-${kind}.json`);
      await writeFile(path, JSON.stringify(corrupt));
      await chooseFile(page, path);
      await expect(page.locator('#help-result')).toContainText('Keep the original file');
      expect(await nativeBytes(page)).toBe(original);
      const still = await copy(page, info.outputPath(`after-${kind}.json`));
      expect(still.state).toEqual(next.state);
    }
    expect(pageErrors).toEqual([]);
  });
}

test('a lab recording opens as a file, though it holds only the inputs', async ({ page }) => {
  test.setTimeout(240_000);
  const s = newGame(42, 'pass@20', undefined, true);
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  while (s.minute < 18 * 60) step(s);
  await page.addInitScript(() => localStorage.setItem('hf-lab-recording-off', '1'));
  await page.goto('/');
  await page.locator('#new').click();
  await menu(page);
  await page.locator('#help-file').setInputFiles({
    name: 'recording.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(labRecord(s, '4.17.0'))),
  });
  await page.locator('#help-play').click({ timeout: 120_000 });
  await expect(page.locator('#clock')).toContainText('18:0', { timeout: 60_000 });
});

test('cancelling the file chooser keeps the kitchen on the page', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.clock.install();
  await page.addInitScript(() => localStorage.setItem('hf-lab-recording-off', '1'));
  await page.goto('/?lab=1');
  await page.locator('#new').click();
  await page.locator('#open-service').click();
  await expect(page.locator('.new-log-line').first()).toBeVisible();
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 100));
  await menu(page);
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#help-open').click();
  await chooser;
  await page.clock.runFor(4000);
  await page.locator('#menu-back').click();
  await expect(page.locator('#clock')).toBeVisible();
  await expect(page.locator('#sheet')).toBeVisible();
  expect(pageErrors).toEqual([]);
});
