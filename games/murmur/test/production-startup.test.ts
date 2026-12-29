/** Actual minified startup/layout only; central services blocked, no profile/shared write or player verdict. */
import { execFileSync } from 'node:child_process';
import { chromium, webkit } from 'playwright';
import { type PreviewServer, preview } from 'vite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { waitsForGame } from './browser.ts';

let server: PreviewServer;
let origin: string;
beforeAll(async () => {
  execFileSync('npm', ['run', 'build'], { stdio: 'pipe' });
  server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
  origin = server.resolvedUrls?.local[0] ?? '';
  if (!origin) throw new Error('Preview did not provide a local URL.');
}, 60_000);
afterAll(async () => {
  const httpServer = server?.httpServer;
  if (httpServer)
    await new Promise<void>((resolve, reject) =>
      httpServer.close((error) => (error ? reject(error) : resolve())),
    );
});
for (const engine of [chromium, webkit])
  for (const viewport of [
    { width: 360, height: 690 },
    { width: 1280, height: 800 },
    { width: 412, height: 891 },
    { width: 820, height: 1180 },
    { width: 1180, height: 820 },
  ])
    it(`renders the production bundle and recording controls in ${engine.name()} at ${viewport.width}×${viewport.height}`, async () => {
      const browser = await engine.launch();
      try {
        const context = await browser.newContext({ viewport, extraHTTPHeaders: { DNT: '1' } });
        await context.route('https://human.adamwhite.work/**', (route) => route.abort());
        const page = waitsForGame(await context.newPage());
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(origin);
        await expect(page.locator('body').innerText()).resolves.toContain('Two Voices');
        await expect(page.locator('body').innerText()).resolves.toContain('We record and link play');
        const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        expect(await overflow()).toBe(false);
        await page.locator('#menu').click();
        const menu = page.getByRole('dialog', { name: 'Game menu' });
        expect(await overflow()).toBe(false);
        await menu.getByText('More tools', { exact: true }).click();
        const recording = menu.getByRole('checkbox', { name: 'Recording', exact: true });
        expect(await recording.isVisible()).toBe(true);
        expect(await recording.isEnabled()).toBe(true);
        expect(await menu.getByRole('link', { name: 'Lab privacy', exact: true }).isVisible()).toBe(true);
        expect(await overflow()).toBe(false);
        await page.locator('#bp-close').click();
        await page.getByRole('button', { name: 'Start', exact: true }).click();
        await page.locator('#hush').waitFor({ timeout: 30_000 });
        expect(await page.evaluate(() => window.__murmur.state?.version)).toBe('0.16.0');
        expect(await overflow()).toBe(false);
        for (const selector of ['#menu', '#hush']) {
          const box = await page.locator(selector).boundingBox();
          expect(box?.height).toBeGreaterThanOrEqual(44);
          expect(box?.width).toBeGreaterThanOrEqual(44);
          expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
        }
        expect(errors).toEqual([]);
        await context.close();
      } finally {
        await browser.close();
      }
    }, 60_000);

it('opens, plays and reports unsaved choices when the browser blocks site storage', async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 360, height: 690 } });
    await context.route('https://human.adamwhite.work/**', (route) => route.abort());
    // Browsers that block site data throw SecurityError from the localStorage getter itself.
    await context.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Site storage is blocked.', 'SecurityError');
        },
      });
    });
    const page = waitsForGame(await context.newPage());
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(origin);
    await expect(page.locator('body').innerText()).resolves.toContain('Two Voices');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await page.locator('#hush').waitFor({ timeout: 30_000 });
    expect(await page.locator('[data-tutorial-skip]').count()).toBe(0);
    await page.locator('#hush').click();
    expect(await page.evaluate(() => window.__murmur.state?.inputs.at(-1)?.kind)).toBe('quiet');
    await expect
      .poll(() => page.locator('body').innerText(), { timeout: 10_000 })
      .toContain('could not be saved');
    expect(errors).toEqual([]);
    await context.close();
  } finally {
    await browser.close();
  }
}, 60_000);

/**
 * Synthetic linked receipts: what the production page really sends, piece by piece. Nothing reaches the lab service.
 * The saved copy of a week is hundreds of times larger than its inputs, so it must never be part of an upload.
 */
it('sends the lab only inputs, a summary and the version, to the end of the week and in Feedback', async () => {
  const { gunzipSync } = await import('node:zlib');
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const seen = new Set<string>();
    const sent: { kind: string; bytes: number; data: { upload: string; index: number; text: string } }[] = [];
    // A reserved synthetic HTTPS origin makes normal recording eligible without changing the client.
    await context.route('https://play.adamwhite.work/**', async (route) => {
      const url = new URL(route.request().url());
      const response = await route.fetch({ url: new URL(`${url.pathname}${url.search}`, origin).href });
      await route.fulfill({ response });
    });
    await context.route('https://human.adamwhite.work/**', async (route) => {
      const request = route.request();
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      const body = request.postDataBuffer();
      if (request.method() === 'OPTIONS') await route.fulfill({ status: 204, headers });
      else if (body) {
        const record = JSON.parse(gunzipSync(body).toString());
        // The client sends a record again, with the same id, when an answer takes over 15 s. The clock below jumps 60 s.
        // A record without an id is always kept.
        if (!record.id || !seen.has(record.id))
          sent.push({ kind: record.kind ?? 'run', bytes: body.length, data: record.data ?? record });
        seen.add(record.id);
        await route.fulfill({ json: { ok: true, id: record.id ?? 'synthetic' }, headers });
      } else await route.abort();
    });
    const page = waitsForGame(await context.newPage());
    await page.clock.install();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('https://play.adamwhite.work/murmur/');
    await page.evaluate(async () => {
      await window.__murmur.ready;
      window.__murmur.fast = true;
      window.__murmur.start(17);
    });
    const whole = (kind: string) => {
      const uploads = new Map<string, { bytes: number; text: string }>();
      for (const record of sent.filter((r) => r.kind === kind).sort((a, b) => a.data.index - b.data.index)) {
        const upload = uploads.get(record.data.upload) ?? { bytes: 0, text: '' };
        uploads.set(record.data.upload, {
          bytes: upload.bytes + record.bytes,
          text: upload.text + record.data.text,
        });
      }
      return [...uploads.values()].map(({ bytes, text }) => ({ bytes, value: JSON.parse(text) }));
    };
    const playTo = (phase: string, day: number) =>
      page.evaluate(
        async ([phase, day]) => {
          const game = window.__murmur;
          for (let turn = 0; !(game.state?.phase === phase && game.state.day === day); turn++) {
            if (turn > 120) throw Error('The week did not get there.');
            if (game.state?.phase === 'evening') game.next();
            else if (game.state?.card) game.quiet();
            else game.skipToCard();
          }
          await game.flushSave();
        },
        [phase, day] as const,
      );
    const expectSmall = (kind: string, day: number, phase: string, limit: number) =>
      expect
        .poll(() => {
          const upload = whole(kind).findLast(
            ({ value }) => value.summary?.day === day && value.summary.phase === phase,
          );
          if (!upload) return 'not sent yet';
          console.info(`${kind} upload, day ${day} ${phase}: ${upload.bytes} bytes on the wire`);
          expect(Object.keys(upload.value).sort()).toEqual(['game', 'inputs', 'seed', 'summary', 'version']);
          return upload.bytes < limit;
        }, SENT)
        .toBe(true);
    const SENT = { timeout: 20_000 };
    await playTo('evening', 1);
    await page.clock.runFor(60_100);
    await expectSmall('save', 1, 'evening', 3_000);
    await expectSmall('run', 1, 'evening', 3_000);
    await playTo('end', 6);
    await page.clock.runFor(60_100);
    await expectSmall('save', 6, 'end', 6_000);
    await expectSmall('run', 6, 'end', 6_000);
    const before = sent.length;
    await page.locator('#menu').click();
    await page.locator('#bp-send').click();
    await page.locator('#feedback-note').fill('Synthetic production transport control');
    await page.locator('#feedback-send').click();
    await page.clock.runFor(1_000);
    await page.waitForFunction(() =>
      document.querySelector('#feedback-status')?.textContent?.includes('Your note is stored'),
    );
    const feedback = sent.slice(before);
    expect(feedback.some((record) => JSON.stringify(record.data).includes('Synthetic production'))).toBe(
      true,
    );
    expect(feedback.reduce((sum, record) => sum + record.bytes, 0)).toBeLessThan(12_000);
    // Her person, the run and the journal stay on the device.
    const everything = sent.map((record) => JSON.stringify(record.data)).join('\n');
    expect(everything).not.toMatch(/"hf\\*"|murmur-notebook|journal\\*":|retained/);
    console.info(
      `all uploads of the week: ${sent.length}, ${sent.reduce((sum, r) => sum + r.bytes, 0)} bytes`,
    );
    expect(errors).toEqual([]);
    await context.close();
  } finally {
    await browser.close();
  }
}, 180_000);

it('records the finished month and named month and call screens in the production bundle', async () => {
  const { gunzipSync } = await import('node:zlib');
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const parts: { kind: string; data: { upload: string; index: number; text: string } }[] = [];
    const screens: string[] = [];
    await context.addInitScript(() => {
      localStorage.setItem('murmur-scene-look', 'off');
      localStorage.setItem('murmur-finished-v1', JSON.stringify({ owned: false, blamed: false, calls: 0 }));
    });
    await context.route('https://play.adamwhite.work/**', async (route) => {
      const url = new URL(route.request().url());
      const response = await route.fetch({ url: new URL(`${url.pathname}${url.search}`, origin).href });
      await route.fulfill({ response });
    });
    await context.route('https://human.adamwhite.work/**', async (route) => {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      const body = route.request().postDataBuffer();
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (!body) return route.abort();
      const record = JSON.parse((body[0] === 0x1f ? gunzipSync(body) : body).toString());
      if (record.kind === 'events') {
        for (const [kind, , label] of record.data.e) {
          if (kind === 'scr') screens.push(label);
        }
      } else if (typeof record.data?.text === 'string') parts.push(record);
      return route.fulfill({ json: { ok: true, id: record.id ?? 'synthetic' }, headers });
    });
    const uploads = (kind: 'save' | 'run') => {
      const all = new Map<string, string>();
      for (const { data } of parts
        .filter((part) => part.kind === kind)
        .sort((a, b) => a.data.index - b.data.index))
        all.set(data.upload, (all.get(data.upload) ?? '') + data.text);
      return [...all.values()].flatMap((piece) => {
        try {
          return [JSON.parse(piece)];
        } catch {
          return [];
        }
      });
    };
    const page = await context.newPage();
    await page.clock.install();
    await page.goto('https://play.adamwhite.work/murmur/?with=halil');
    await page.locator('.halil .lk-telemetry-notice').waitFor();
    await page.locator('#hl-go').waitFor();
    for (let n = 0; n < 90 && (await page.locator('.halil').getAttribute('data-step')) !== 'last'; n++) {
      await page.clock.runFor(400);
      await page.locator('#hl-go, #hl-quiet').click();
    }
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('murmur-halil-v1') ?? 'null'));
    expect(await page.locator('.halil').getAttribute('data-step')).toBe('last');
    await page.clock.runFor(60_100);
    for (const kind of ['save', 'run'] as const)
      await expect
        .poll(() => uploads(kind).findLast((value) => value.summary?.phase === 'last'), { timeout: 20_000 })
        .toEqual({
          game: 'murmur',
          version: `halil-${saved.rules}`,
          seed: 0,
          inputs: saved.inputs,
          summary: {
            day: 0,
            phase: 'last',
            outcomes: expect.objectContaining({ 'hl-1-table-a': 'undone' }),
            eid: { walk: 'not', table: 'not', door: 'not', plain: 'not', call: 'not' },
            eidWordUsed: false,
          },
        });
    await page.locator('#hl-text').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.locator('#hl-stop').click();
    await page.getByRole('heading', { name: 'A phone call' }).waitFor();
    await page.clock.runFor(20_100);
    await expect
      .poll(() => screens, { timeout: 20_000 })
      .toEqual(expect.arrayContaining(['halil: Ramadan 1: card table a', 'halil: Eid: last', 'call: open']));
    await page.goto('https://play.adamwhite.work/murmur/?with=call&call=collection');
    await page.getByRole('heading', { name: 'A phone call' }).waitFor();
    await page.clock.runFor(400);
    await page.locator('#hl-go').click();
    await page.clock.runFor(20_100);
    await expect
      .poll(() => screens, { timeout: 20_000 })
      .toEqual(expect.arrayContaining(['call (collection): open', 'call (collection): ring']));
    await context.close();
  } finally {
    await browser.close();
  }
}, 120_000);

/** Public alternate starts only; no historical fixture or implied full-campaign/owner acceptance. */
it('sends the lab nothing about a call that is only being read', async () => {
  const { gunzipSync } = await import('node:zlib');
  const browser = await chromium.launch();
  try {
    const sent: string[] = [];
    const context = await browser.newContext();
    await context.route('https://play.adamwhite.work/**', async (route) => {
      const url = new URL(route.request().url());
      const response = await route.fetch({ url: new URL(`${url.pathname}${url.search}`, origin).href });
      await route.fulfill({ response });
    });
    await context.route('https://human.adamwhite.work/**', async (route) => {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      const body = route.request().postDataBuffer();
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (!body) return route.abort();
      sent.push((body[0] === 0x1f ? gunzipSync(body) : body).toString());
      return route.fulfill({ json: { ok: true, id: 'synthetic' }, headers });
    });
    const page = await context.newPage();
    await page.clock.install();
    const read = async () => {
      for (let n = 0; n < 60 && !(await page.locator('#call-end').count()); n++) {
        await page.clock.runFor(400);
        await page.locator('#hl-go, #hl-quiet').first().click();
      }
      await page.locator('#call-end').waitFor();
      await page.clock.runFor(150_000);
    };
    await page.goto('https://play.adamwhite.work/murmur/?with=call');
    await page.getByRole('heading', { name: 'A phone call' }).waitFor();
    await read();
    await page.locator('#call-other').click();
    await read();
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    await page.clock.runFor(5_000);
    console.info(`sent while reading the call: ${JSON.stringify(sent).slice(0, 600)}`);
    expect(sent).toEqual([]);
  } finally {
    await browser.close();
  }
}, 120_000);

/** The plain page for a week from an earlier version, in the production bundle, and the same sentence for a file. */
it('says once that an older week cannot continue, and starts a new one', async () => {
  const raw = JSON.stringify({ version: '0.9.0', seed: 17, inputs: [], state: { version: '0.9.0' } });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ extraHTTPHeaders: { DNT: '1' } });
    await context.route('https://human.adamwhite.work/**', (route) => route.abort());
    const page = waitsForGame(await context.newPage());
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(origin);
    await page.evaluate((raw) => localStorage.setItem('murmur-save-v1', raw), raw);
    await page.reload();
    await page.locator('#old-week').waitFor();
    expect(await page.locator('#old-week').innerText()).toBe(
      'This week was made in an earlier version and can’t continue.',
    );
    expect(await page.locator('#cont').count()).toBe(0);
    await page.locator('#menu').click();
    await page.getByText('More tools', { exact: true }).click();
    await page
      .locator('#file')
      .setInputFiles({ name: 'old-week.json', mimeType: 'application/json', buffer: Buffer.from(raw) });
    await expect.poll(() => page.locator('.start-error, .toast').count()).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__murmur.state)).toBeNull();
    await page.locator('#confirm-new').click();
    await page.locator('#hush').waitFor({ timeout: 30_000 });
    expect(await page.evaluate(() => localStorage.getItem('murmur-save-v1'))).toBeNull();
    await page.reload();
    await page.locator('#cont').click();
    await page.locator('#hush').waitFor({ timeout: 30_000 });
    expect(errors).toEqual([]);
    await context.close();
  } finally {
    await browser.close();
  }
}, 90_000);
