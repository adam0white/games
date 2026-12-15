/** Run against the Watch Vite server. This uses actual touch hit-testing, the app and its worker. */
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const url = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'http://127.0.0.1:5188/watch/';
const profile = process.argv.includes('--profile');
const browser = await chromium.launch({ headless: true });

async function reachable(button) {
  await button.scrollIntoViewIfNeeded();
  const blocked = await button.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return [
      [r.left + 4, r.top + 4],
      [r.right - 4, r.top + 4],
      [r.left + 4, r.bottom - 4],
      [r.right - 4, r.bottom - 4],
      [r.left + r.width / 2, r.top + r.height / 2],
    ].filter(([x, y]) => !el.contains(document.elementFromPoint(x, y)));
  });
  assert.deepEqual(blocked, [], `covered touch points for "${await button.textContent()}"`);
}

async function tap(button) {
  await reachable(button);
  await button.tap();
}

async function openNight(page) {
  await tap(page.getByRole('button', { name: 'Go up to the wall' }));
  await tap(page.getByRole('button', { name: 'Skip guide' }));
  await tap(page.getByRole('button', { name: 'Begin the watch' }));
  await page.locator('.phase-night').waitFor();
}

async function waitForDawn(page) {
  await tap(page.getByRole('button', { name: 'Fast', exact: true }));
  const start = Date.now();
  while (!(await page.locator('.phase-dawn').count())) {
    assert(Date.now() - start < 120_000, 'the first watch never reached dawn');
    const decision = page.getByRole('button', { name: /say nothing/ });
    if (await decision.count()) await decision.tap();
    await page.waitForTimeout(150);
  }
}

try {
  for (const [width, height] of [
    [390, 844],
    [360, 640],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
    });
    const cdp = await page.context().newCDPSession(page);
    let profiling = false;
    try {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.addInitScript(() => {
        window.watchTimings = [];
        if (PerformanceObserver.supportedEntryTypes.includes('event')) {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries())
              if (entry.name === 'click' || entry.name === 'pointerup')
                window.watchTimings.push({
                  name: entry.name,
                  inputDelay: entry.processingStart - entry.startTime,
                  duration: entry.duration,
                });
          }).observe({ type: 'event', durationThreshold: 16, buffered: true });
        }
      });
      const target = new URL(url);
      target.searchParams.set('seed', '7');
      await page.goto(target.href);
      if (profile) {
        await cdp.send('Profiler.enable');
        await cdp.send('Profiler.start');
        profiling = true;
      }
      const menu = page.getByRole('button', { name: 'Game menu' });
      await tap(menu);
      await tap(page.getByRole('button', { name: 'People across games' }));
      await tap(page.getByRole('button', { name: 'Back to the menu' }));
      await tap(page.getByRole('button', { name: 'Hopes for the winter ahead' }));
      const hopes = page.getByRole('dialog', { name: 'The village’s hopes' });
      const radios = hopes.locator('fieldset > label');
      assert.equal(await radios.count(), 2);
      const [a, b] = await Promise.all([radios.nth(0).boundingBox(), radios.nth(1).boundingBox()]);
      assert(a && b && a.y + a.height <= b.y, 'Hopes labels overlap');
      await tap(hopes.getByRole('button', { name: 'Done' }));
      await tap(page.getByRole('button', { name: 'Resume' }));
      await openNight(page);
      const ticker = page.getByLabel('What the Keeper hears');
      await page.waitForFunction(
        () => {
          const item = document.querySelector('.w-ticker li');
          return item && !item.textContent.includes('settles in');
        },
        null,
        { timeout: 20_000 },
      );
      assert.ok(await ticker.textContent());
      await tap(page.locator('.w-night-roster .w-person-kian'));
      const help = page.getByRole('button', { name: 'Send help', exact: true });
      const relief = page.getByRole('button', { name: 'Send relief', exact: true });
      await reachable(help);
      await reachable(relief);
      const helpBefore = await help.boundingBox();
      const reliefBefore = await relief.boundingBox();
      await page.waitForTimeout(1800);
      assert.deepEqual(await help.boundingBox(), helpBefore, 'Help moved as danger changed');
      assert.deepEqual(await relief.boundingBox(), reliefBefore, 'Relief moved as danger changed');
      await tap(help);
      await tap(page.locator('.w-helper-head button'));
      await tap(relief);
      await tap(page.locator('.w-helper-head button'));
      await tap(page.locator('.w-account-close'));
      await waitForDawn(page);
      const ask = page.getByRole('button', { name: /Ask Kian and Ada about visiting/ });
      for (const chip of await page.getByRole('group', { name: 'Speak with' }).getByRole('button').all())
        await reachable(chip);
      await tap(ask);
      const care = page.getByRole('button', { name: 'Let them care for each other today' });
      const stay = page.getByRole('button', { name: 'Stay here together' });
      await reachable(care);
      await reachable(stay);
      await tap(care);
      await care.waitFor({ state: 'hidden' });
      await stay.waitFor();
      await stay.tap({ timeout: 120_000 });
      const next = page.getByRole('button', { name: 'On to dusk' });
      await tap(next);
      await page.locator('.phase-dusk').waitFor();
      console.log(`PASS ${width}x${height}: touch targets, urgent position, opening activity and dawn`);
    } finally {
      try {
        if (profiling) {
          const { profile: cpu } = await cdp.send('Profiler.stop');
          const prefix = join(tmpdir(), `watch-${width}x${height}`);
          await writeFile(`${prefix}.cpuprofile`, JSON.stringify(cpu));
          const timings = await page.evaluate(() => window.watchTimings);
          await writeFile(`${prefix}-input.json`, JSON.stringify(timings, null, 2));
          console.log(`Saved ${prefix}.cpuprofile and ${prefix}-input.json`);
        }
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
