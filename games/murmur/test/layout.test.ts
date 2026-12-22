import type { Browser, Locator } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { playedFirstWeek } from '../src/sim/firstweek.ts';
import { anotherWeek, cloneState, newGame, queueInput, runToCard } from '../src/sim/game.ts';
import { packWeek, weekLog } from '../src/ui/week-save.ts';
import { chooseSeed, launchBrowser } from './browser.ts';

let browser: Browser;
let server: ViteDevServer;
let url: string;
beforeAll(async () => {
  server = await createServer({ server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  url = server.resolvedUrls?.local[0] ?? '';
  browser = await launchBrowser();
});
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

async function waitForStableBox(locator: Locator) {
  await locator.waitFor();
  await locator.evaluate(async (el) => {
    await document.fonts.ready;
    const nextBox = () =>
      new Promise<DOMRect>((resolve) => requestAnimationFrame(() => resolve(el.getBoundingClientRect())));
    let before = await nextBox();
    while (true) {
      const { x, y, width, height } = before;
      const box = await nextBox();
      if (x === box.x && y === box.y && width === box.width && height === box.height) return;
      before = box;
    }
  });
}

for (const width of [360, 1280]) {
  it(`keeps answers pinned and reading inside the card at ${width}`, async () => {
    const height = width === 360 ? 690 : 800;
    const page = await browser.newPage({ viewport: { width, height } });
    try {
      await page.goto(`${url}`);
      await page.evaluate(() => {
        window.__murmur.fast = true;
        window.__murmur.start(1);
      });
      const hush = page.locator('#hush');
      await waitForStableBox(hush);
      expect(await page.locator('.card-actions').count()).toBe(1);
      const before = await hush.boundingBox();
      if (!before) throw Error('Missing Say nothing');
      await page.locator('.card-text').evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      expect(await hush.boundingBox()).toEqual(before);
      expect(before.y + before.height).toBeLessThanOrEqual(height);
      expect(await page.evaluate(() => document.scrollingElement!.scrollHeight)).toBeLessThanOrEqual(height);
      // Before the first decision the journal has no entries; the card uses that space.
      expect(await page.locator('#journal .journal-entry').count()).toBe(0);
      if (width === 360) {
        expect(await page.locator('#journal').isVisible()).toBe(false);
      } else {
        const card = await page.locator('.card').boundingBox();
        const scene = await page.locator('#day-scene').boundingBox();
        if (!card || !scene) throw Error('Missing card or scene');
        // From 900 px the picture runs across the top, with the card below it.
        expect(card.y).toBeGreaterThanOrEqual(scene.y + scene.height);
      }
    } finally {
      await page.close();
    }
  }, 30000);
}
it('releases feedback and reading holds when returning to the title page', async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 690 } });
  try {
    await page.goto(`${url}`);
    await page.evaluate(() => {
      window.__murmur.fast = true;
      window.__murmur.start(1);
    });
    await page.locator('#menu').click();
    await page.locator('#bp-send').click();
    await page.locator('#menu').click();
    await page.locator('#bp-title').click();
    await page.locator('#cont').click();
    await page.locator('#menu').click();
    await page.locator('#bp-send').click();
    expect(await page.locator('.feedback').count()).toBe(1);
  } finally {
    await page.close();
  }
}, 30000);
for (const mode of ['linked', 'off', 'privacy'] as const) {
  it(`sends feedback through the ${mode} consent path and remembers its name`, async () => {
    const page = await browser.newPage();
    try {
      await page.addInitScript((mode) => {
        localStorage.removeItem('hf-lab-recording-off');
        if (mode === 'off') localStorage.setItem('hf-lab-recording-off', '1');
        if (mode === 'privacy') Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => true });
      }, mode);
      await page.goto(`${url}`);
      await page.evaluate(async () => {
        const path = '/murmur/src/ui/lab.ts';
        const { lab } = await new Function('path', 'return import(path)')(path);
        const calls: unknown[] = [];
        Object.assign(window, { feedbackCalls: calls });
        lab.sendFeedback = async (...args: unknown[]) => {
          calls.push(['feedback', ...args]);
          return 'stub';
        };
        lab.sendRun = async (...args: unknown[]) => {
          calls.push(['run', ...args]);
          return 'stub';
        };
        window.__murmur.fast = true;
        window.__murmur.start(1);
      });
      await page.locator('#menu').click();
      // The SDK deliberately disables recording on localhost. Model its on state for this form-only test.
      if (mode === 'linked')
        await page.evaluate(async () => {
          const { lab } = await new Function('return import("/murmur/src/ui/lab.ts")')();
          Object.defineProperty(lab, 'telemetryOn', { get: () => true });
        });
      await page.locator('#bp-send').click();
      const share = page.getByRole('checkbox', {
        name: 'Share this run and my play with the lab',
        exact: true,
      });
      expect(await share.count()).toBe(mode === 'linked' ? 0 : 1);
      if (mode !== 'linked') {
        expect(await share.isVisible()).toBe(true);
        expect(await share.isChecked()).toBe(false);
      }
      await page.locator('[data-verdict="keep"]').click();
      await page.locator('#feedback-note').fill('I wanted to read the reply.');
      await page.locator('.feedback-name summary').click();
      await page.locator('#feedback-name').fill('  tester  ');
      expect((await page.locator('#feedback-note').boundingBox())?.height).toBeGreaterThanOrEqual(100);
      if (mode === 'off') {
        expect(await page.locator('#feedback-send').isDisabled()).toBe(false);
      }
      if (mode === 'privacy') {
        expect(await page.locator('#feedback-send').isDisabled()).toBe(false);
      }
      await page.locator('#feedback-send').click();
      await page.waitForFunction(() =>
        document.querySelector('#feedback-status')?.textContent?.includes('Your note is stored'),
      );
      expect(await page.locator('#feedback-status').innerText()).toBe(
        'Sent. Your note is stored. Reference stub.',
      );
      const calls = await page.evaluate(() => Reflect.get(window, 'feedbackCalls'));
      expect(calls).toHaveLength(1);
      expect(calls[0][0]).toBe('feedback');
      const extra = calls[0].at(-1);
      expect(extra.name).toBe('tester');
      if (mode === 'linked')
        expect(extra.run).toEqual({
          ...(await page.evaluate(() => {
            const { version, seed, inputs } = window.__murmur.state!;
            return { version, seed, inputs };
          })),
          game: 'murmur',
          summary: expect.objectContaining({ day: 1, phase: 'day' }),
        });
      else expect(extra.run).toBeUndefined();
      expect(calls[0][1]).toContain('Verdict: keep');
      expect(await page.evaluate(() => localStorage.getItem('murmur-lab-feedback-name'))).toBe('tester');
      await page.locator('#feedback-send').click();
      await page.locator('#bp-send').click();
      expect(await page.locator('#feedback-name').inputValue()).toBe('tester');
    } finally {
      await page.close();
    }
  }, 30000);
}
it('offers privacy beside Recording and gives the scene the journal’s space on a phone', async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 690 } });
  page.setDefaultTimeout(300000);
  try {
    // Build the actual long journal headlessly, then render its ordinary saved notebook.
    // Re-rendering and saving every earlier card is unrelated to this layout assertion.
    const state = anotherWeek(playedFirstWeek(1));
    while (state.card?.moment !== 'bus-10') {
      if (state.phase === 'evening') queueInput(state, { kind: 'next' });
      else {
        runToCard(state);
        if (state.card && state.card.moment !== 'bus-10') queueInput(state, { kind: 'quiet' });
      }
    }
    await page.goto(`${url}`);
    await page.evaluate(
      async ({ log, packed }) => {
        const { storeCopy, WEEK_KEY } = await new Function('return import("/murmur/src/ui/week-save.ts")')();
        await storeCopy(
          log.id,
          Uint8Array.from(atob(packed), (c) => c.charCodeAt(0)),
        );
        localStorage.setItem(WEEK_KEY, JSON.stringify(log));
      },
      { log: weekLog(state, 'long', 0), packed: Buffer.from(await packWeek(state)).toString('base64') },
    );
    await page.reload();
    await chooseSeed(page, 1);
    await page.locator('#menu').click();
    await page.locator('.more-tools > summary').click();
    const privacy = page.locator('.menu-footer');
    expect(await privacy.getByRole('link', { name: 'Lab privacy', exact: true }).isVisible()).toBe(true);
    expect(await privacy.getByRole('checkbox', { name: 'Recording', exact: true }).isVisible()).toBe(true);
    await page.locator('#bp-close').click();
    await page.evaluate(() => (window.__murmur.fast = true));
    await page.locator('#cont').click();
    await page.waitForFunction(() => window.__murmur.view()?.id === 'bus-10');
    expect(await page.evaluate(() => window.__murmur.view()?.id)).toBe('bus-10');
    const journal = page.locator('#journal');
    expect(await journal.locator('.journal-entry').count()).toBeGreaterThan(0);
    expect(await journal.isVisible()).toBe(false);
    expect((await page.getByRole('region', { name: 'Scene' }).boundingBox())?.height).toBeGreaterThan(0);
    await page.evaluate(() => (window.__murmur.fast = false));
    await page.locator('#hush').click();
    await journal.waitFor({ state: 'visible' });
    expect(await journal.locator('.record-yours').last().innerText()).toContain('You said nothing.');
  } finally {
    await page.close();
  }
}, 420000);
it('refreshes Send when the shared recording preference changes after the form opens', async () => {
  const page = await browser.newPage();
  try {
    await page.addInitScript(() => localStorage.setItem('hf-lab-recording-off', '1'));
    await page.goto(`${url}`);
    await page.locator('#menu').click();
    await page.locator('#bp-send').click();
    expect(await page.locator('#feedback-send').isDisabled()).toBe(false);
    await page.evaluate(async () => {
      const { lab } = await new Function('return import("/murmur/src/ui/lab.ts")')();
      lab.setEventsOff(false);
    });
    expect(await page.locator('#feedback-send').isDisabled()).toBe(false);
  } finally {
    await page.close();
  }
}, 30000);
it('records a refusal once in plain words, in a current run', async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 690 } });
  try {
    await page.goto(`${url}`);
    await page.evaluate(() => {
      window.__murmur.fast = true;
      window.__murmur.start(9);
    });
    await page.locator('#hush').waitFor();
    // On Monday a tap gets her up, so ask for the walk, which she turns down while she is tired.
    await page.evaluate(() => {
      const game = window.__murmur;
      for (let n = 0; n < 8 && game.state?.card?.moment !== 'slump-1'; n++) game.quiet();
      game.say('walk');
    });
    const journal = await page.locator('#journal').innerText();
    expect(journal).toContain(
      'You suggested “Drink some water and walk around the yard.” She turned that down and chose “Have the coffee.”',
    );
    expect(journal).not.toMatch(/pencil’s way|She didn’t\. She|She put yours off/);
  } finally {
    await page.close();
  }
}, 30000);

it('quotes an already quoted suggestion only once in the journal', async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 690 } });
  try {
    await page.goto(`${url}`);
    await page.evaluate(() => {
      window.__murmur.fast = true;
      window.__murmur.start(1);
      window.__murmur.skipToCard();
      for (let i = 0; i < 20 && window.__murmur.view()?.id !== 'lunch-1'; i++) window.__murmur.quiet();
      window.__murmur.say('defend');
    });
    const journal = await page.locator('#journal .record-yours').allTextContents();
    expect(journal.join(' ')).toContain('“She found it, didn’t she?”');
    expect(journal.join(' ')).not.toContain('““');
  } finally {
    await page.close();
  }
}, 30000);

it('keeps an explicitly started run when the asynchronous bootstrap finishes later', async () => {
  const page = await browser.newPage({
    viewport: { width: 360, height: 690 },
    serviceWorkers: 'block',
    extraHTTPHeaders: { DNT: '1' },
  });
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('https://murmur.adamwhite.work/**', async (route) => {
    const requested = new URL(route.request().url());
    await route.fulfill({
      response: await route.fetch({ url: new URL(requested.pathname + requested.search, url).href }),
    });
  });
  await page.route('**/lab/api/**', (route) => route.abort());
  const identity = 'https://human.adamwhite.work/lab/identity/**';
  await page.route(identity, async (route) => {
    await held;
    await route.abort();
  });
  try {
    const requested = page.waitForRequest(identity);
    await page.goto('https://murmur.adamwhite.work/', { waitUntil: 'domcontentloaded' });
    await requested;
    await page.waitForFunction(() => Boolean(window.__murmur));
    await page.evaluate(() => {
      window.__murmur.fast = true;
      window.__murmur.start(31);
    });
    release();
    await page.evaluate(() => window.__murmur.ready);
    expect(await page.locator('#dayroot').count()).toBe(1);
    expect(await page.locator('#new').count()).toBe(0);
    expect(await page.evaluate(() => window.__murmur.state?.seed)).toBe(31);
  } finally {
    release();
    await page.close();
  }
}, 30000);

it('opts into sharing through one unchecked checkbox and sends the note', async () => {
  const page = await browser.newPage();
  try {
    await page.addInitScript(() => localStorage.setItem('hf-lab-recording-off', '1'));
    await page.goto(`${url}`);
    await page.evaluate(async () => {
      const { lab } = await new Function('return import("/murmur/src/ui/lab.ts")')();
      lab.setPersonaRecording('legacy-title-fixture');
      const calls: unknown[] = [];
      Object.assign(window, { scopedFeedbackCalls: calls });
      lab.sendFeedback = async (...args: unknown[]) => {
        calls.push(args);
        return 'scoped-note';
      };
    });
    await page.locator('#menu').click();
    await page.locator('#bp-send').click();
    const share = page.getByRole('checkbox', {
      name: 'Share this run and my play with the lab',
      exact: true,
    });
    expect(await share.count()).toBe(1);
    expect(await share.isVisible()).toBe(true);
    expect(await share.isChecked()).toBe(false);
    await share.check();
    expect(await page.locator('#feedback-send').isEnabled()).toBe(true);
    await page.locator('#feedback-note').fill('Share my play with this note.');
    await page.locator('#feedback-send').click();
    await expect.poll(() => page.evaluate(() => Reflect.get(window, 'scopedFeedbackCalls').length)).toBe(1);
    const calls = await page.evaluate(() => Reflect.get(window, 'scopedFeedbackCalls'));
    expect(calls[0][1].sharePlay).toBe(true);
  } finally {
    await page.close();
  }
}, 30000);

/** A Monday left at an open card, in the form the game stores. */
function mondaySave(): string {
  const s = newGame(17);
  runToCard(s);
  queueInput(s, { kind: 'quiet' });
  runToCard(s);
  return JSON.stringify(weekLog(s, 'monday', 0));
}
it('shows the title picture and every way to begin without scrolling', async () => {
  const month = '{"format":"murmur-halil/1","rules":"h2","inputs":["go"],"at":""}';
  const saves: [string, string | null, string | null][] = [
    ['new', null, null],
    ['saved', mondaySave(), month],
    ['unreadable', '{malformed saved notebook', null],
  ];
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
    { width: 1280, height: 720 },
  ])
    for (const [name, save, halil] of saves)
      for (const look of ['ink', 'off']) {
        const where = `${name}, ${look}, ${viewport.width}x${viewport.height}`;
        const context = await browser.newContext({ viewport });
        try {
          await context.addInitScript(
            ([saved, picture, his]) => {
              if (saved) localStorage.setItem('murmur-week-v1', saved);
              if (his) localStorage.setItem('murmur-halil-v1', his);
              localStorage.setItem('murmur-scene-look', picture ?? '');
            },
            [save, look, halil] as const,
          );
          const page = await context.newPage();
          await page.goto(url);
          await page.locator(name === 'unreadable' ? '#confirm-new' : '#new').waitFor();
          await page.evaluate(() => document.fonts.ready);
          if (name === 'unreadable') {
            // One plain page: the sentence and one button, both in view.
            for (const part of ['.title h1', '#old-week', '#confirm-new']) {
              const box = await page.locator(part).boundingBox();
              expect(box?.y, `${part}: ${where}`).toBeGreaterThanOrEqual(0);
              expect((box?.y ?? 0) + (box?.height ?? Infinity), `${part}: ${where}`).toBeLessThanOrEqual(
                viewport.height,
              );
            }
            expect(await page.locator('#new, #cont').count(), where).toBe(0);
            continue;
          }
          const picture = page.locator('#title-scene');
          await page.waitForFunction(
            (state) => document.getElementById('title-scene')?.dataset.sceneState === state,
            look === 'off' ? 'off' : 'on',
          );
          expect(await picture.isVisible(), where).toBe(look !== 'off');
          expect(await page.locator('#title-scene-halil').isVisible(), where).toBe(look !== 'off');
          expect(await page.locator('#halil-again').count(), where).toBe(name === 'saved' ? 1 : 0);
          expect(
            await page.locator('.title').evaluate((el) => el.scrollHeight - el.clientHeight),
            where,
          ).toBeLessThanOrEqual(0);
          // Both voices are there before the first week; a saved week shows only where she was left.
          expect(await page.locator('.title-voices').count(), where).toBe(name === 'saved' ? 0 : 1);
          if (look !== 'off')
            expect(await picture.locator(name === 'saved' ? '.scn-view' : '.place-bed').count(), where).toBe(
              1,
            );
          if (name === 'saved') expect(await page.locator('#cont').isVisible(), where).toBe(true);
          const main = name === 'saved' ? '#cont' : '#new';
          for (const part of ['.title h1', main, '#halil-go', '#other-ways']) {
            const box = await page.locator(part).boundingBox();
            expect(box?.y, `${part}: ${where}`).toBeGreaterThanOrEqual(0);
            expect((box?.y ?? 0) + (box?.height ?? Infinity), `${part}: ${where}`).toBeLessThanOrEqual(
              viewport.height,
            );
          }
        } finally {
          await context.close();
        }
      }
}, 240_000);

for (const viewport of [
  { width: 375, height: 812 },
  { width: 1280, height: 800 },
]) {
  it(`keeps the whole title and expanded Debug readable at ${viewport.width}`, async () => {
    const page = await browser.newPage({ viewport });
    try {
      await page.goto(url);
      await page.locator('#new').waitFor();
      await page.evaluate(() => document.fonts.ready);
      // Check actual painted text, not merely its presence in the DOM.
      for (const paragraph of await page.locator('.title .page-body > p').all()) {
        await paragraph.scrollIntoViewIfNeeded();
        expect(
          await paragraph.evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return [...range.getClientRects()].every((rect) => {
              const x = rect.x + rect.width / 2,
                y = rect.y + rect.height / 2;
              return y >= 0 && y < innerHeight && el.contains(document.elementFromPoint(x, y));
            });
          }),
        ).toBe(true);
      }
      await page.locator('#other-ways').scrollIntoViewIfNeeded();
      const cast = await page.locator('.title .page-body > p').last().boundingBox();
      const other = await page.locator('#other-ways').boundingBox();
      expect(other!.y).toBeGreaterThanOrEqual(cast!.y + cast!.height);
      await page.locator('#new').click();
      await page.locator('#menu').click();
      const resume = page.locator('#bp-close');
      const resumeBefore = await resume.boundingBox();
      await page.getByText('More tools', { exact: true }).click();
      expect(await resume.boundingBox()).toEqual(resumeBefore);
      const download = page.waitForEvent('download');
      await page.locator('#bp-export').click();
      expect((await download).suggestedFilename()).toMatch(/^two-voices-.*\.json$/);
    } finally {
      await page.close();
    }
  }, 30000);
}

it('shows every answer in full beside a whisper in a wide, short window', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  try {
    await page.addInitScript(() => localStorage.setItem('murmur-tutorial-done', '1'));
    await page.goto(`${url}`);
    for (const moment of ['bus-1', 'dinner-3']) {
      await page.evaluate(async (target) => {
        const game = window.__murmur;
        await game.ready;
        if (!game.state) game.start(17);
        game.skipToCard();
        for (let n = 0; n < 60 && game.state?.card?.moment !== target; n++) {
          if (game.state?.phase === 'evening') game.next();
          else {
            const view = game.view();
            if (view) game.say((view.options.find((option) => !option.isPull) ?? view.options[0]!).id);
          }
          if (game.state?.phase === 'day' && !game.state.card) game.skipToCard();
        }
      }, moment);
      await page.locator('.whisper').waitFor();
      const cut = await page.locator('.card-actions').evaluate((box) => {
        const limit = box.getBoundingClientRect().bottom + 1;
        return [...box.querySelectorAll('button')]
          .filter((el) => el.scrollHeight > el.clientHeight + 1 || el.getBoundingClientRect().bottom > limit)
          .map((el) => el.textContent);
      });
      expect(cut, moment).toEqual([]);
    }
  } finally {
    await page.close();
  }
  // This plays the rules from Monday to Wednesday, which a busy test machine does slowly.
}, 120000);
