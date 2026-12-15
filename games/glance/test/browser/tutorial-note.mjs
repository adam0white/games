// The tutorial note must never lie over the picture, the tiles, the radio line or the log, at any step.
// Needs a dev server: GLANCE_TEST_URL, or http://127.0.0.1:5189/glance/?file=1. SHOTS names a folder for pictures.
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { newGame } from '../../src/sim/dam.ts';
import { exportCurrent } from '../../src/sim/run.ts';

const run = JSON.stringify({
  run: exportCurrent(newGame(7)),
  runId: 'synthetic-test',
  heads: [],
  fileOrigin: false,
  sources: [],
});
const url = process.env.GLANCE_TEST_URL ?? 'http://127.0.0.1:5189/glance/?file=1';
const sizes = [
  [1280, 800],
  [1024, 768],
  [1440, 900],
  [390, 844],
  [375, 667],
];
const parts = [
  '.topbar',
  '#concern',
  '#desk-goal',
  '#scene',
  '#board',
  '#latest-radio',
  '#sheet',
  '#skip-bar',
];

const browser = await (process.env.BROWSER === 'webkit' ? webkit : chromium).launch({ headless: true });
try {
  for (const [width, height] of sizes) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(30000);
    await page.addInitScript(() => {
      localStorage.setItem('hf-lab-player', '1234567890abcdef1234567890abcdef');
      localStorage.setItem('hf-lab-recording-off', '1');
    });
    await page.goto(url);
    await page
      .locator('#file')
      .setInputFiles({ name: 'opening.json', mimeType: 'application/json', buffer: Buffer.from(run) });
    const seen = [];
    const look = async (cue, waited = 'false') => {
      await page.locator(`.tutorial-cue[data-cue=${cue}][data-waited=${waited}]`).waitFor();
      const bad = await page.evaluate((names) => {
        const note = document.querySelector('.tutorial-cue').getBoundingClientRect();
        const out = [];
        if (note.top < 0 || note.bottom > innerHeight || note.right > innerWidth)
          out.push('outside the window');
        for (const name of names) {
          const el = document.querySelector(name);
          const r = el?.getBoundingClientRect();
          if (!r?.width || !r.height) continue;
          const x = Math.min(note.right, r.right) - Math.max(note.left, r.left);
          const y = Math.min(note.bottom, r.bottom) - Math.max(note.top, r.top);
          if (x > 1 && y > 1) out.push(`over ${name} by ${Math.round(y)} px`);
        }
        return out;
      }, parts);
      if (process.env.SHOTS)
        await page.screenshot({
          path: `${process.env.SHOTS}/note-${width}x${height}-${seen.length + 1}-${cue}.png`,
        });
      assert.deepEqual(bad, [], `${width}x${height}, step ${cue}`);
      seen.push(waited === 'true' ? `${cue} (waited)` : cue);
    };
    const until = async (cue) => {
      for (let i = 0; i < 90 && !(await page.locator(`.tutorial-cue[data-cue=${cue}]`).count()); i++)
        await page.evaluate(() => window.__glance.step(1));
    };
    const replay = async () => {
      await page.locator('#menu').click();
      await page.getByRole('button', { name: 'Replay tutorial' }).click();
    };
    await page.locator('.first-call [data-job=level]').click();
    await until('gate');
    await look('gate');
    await page.locator('[data-g=gate]').click();
    await look('gate-choice');
    await page.locator('#sheet [data-job=gate]').first().click();
    await look('radio');
    // His answer, then the log keeps its newest line above Skip.
    await page.evaluate(() => window.__glance.step(1));
    await look('radio');
    const hidden = await page.evaluate(() => {
      const sheet = document.getElementById('sheet');
      return sheet.scrollHeight - sheet.scrollTop - sheet.clientHeight;
    });
    assert.ok(
      hidden <= 4,
      `${width}x${height}: ${Math.round(hidden)} px of the log lie below its newest line`,
    );
    await until('answer');
    await look('answer');
    await replay();
    await look('read');
    await page.locator('[data-g=level]').click();
    await look('read');
    await page.locator('#sheet [data-job=level]').first().click();
    await look('radio');
    await until('gate');
    await look('gate');
    console.log(`${width}x${height}: ${seen.join(', ')}`);
    await page.close();
  }
  console.log('PASS: the tutorial note covers nothing at any step');
} finally {
  await browser.close();
}
