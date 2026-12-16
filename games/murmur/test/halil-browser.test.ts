import type { Browser, Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { canLearn, readyAlone, wouldHear } from '../src/campaign/halil/rules.ts';
import { decode, encode } from '../src/campaign/halil/save.ts';
import { accepts, apply, begin, type Input } from '../src/campaign/halil/view.ts';
import { launchBrowser } from './browser.ts';

/** The same game with the title page's switch set each way, whatever the source says today. */
let servers: ViteDevServer[] = [];
let browser: Browser;
let hidden = '';
let shown = '';
/** Any bytes will do: Halil's side must not read them, change them or remove them. */
const DILAN = '{"format":"murmur-save/2","not":"a real notebook"}';

const serve = async (on: boolean) => {
  let turned = 0;
  const server = await createServer({
    server: { port: 0, host: '127.0.0.1', hmr: false, ws: false },
    logLevel: 'error',
    cacheDir: `node_modules/.vite-halil-${on}`,
    plugins: [
      {
        name: 'halil-announced',
        enforce: 'pre',
        transform(code, id) {
          if (!id.includes('halil-announced.ts')) return;
          turned++;
          return code.replace(/HALIL_ANNOUNCED: boolean = (true|false)/, `HALIL_ANNOUNCED: boolean = ${on}`);
        },
      },
    ],
  });
  await server.listen();
  servers.push(server);
  await server.transformRequest('/src/ui/halil-announced.ts');
  expect(turned).toBe(1);
  return server.resolvedUrls?.local[0] ?? '';
};
beforeAll(async () => {
  hidden = await serve(false);
  shown = await serve(true);
  browser = await launchBrowser();
}, 120_000);
afterAll(async () => {
  await browser?.close();
  for (const server of servers) await server.close();
  servers = [];
});

async function open(page: Page, saves: Record<string, string>, url = hidden) {
  await page.addInitScript((given) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [key, value] of Object.entries(given)) localStorage.setItem(key, value);
  }, saves);
  await page.goto(`${url}?with=halil`);
}
const step = (page: Page) => page.locator('.halil').getAttribute('data-step');
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
/** Reads to the end first, as the page asks, then taps. */
const tap = async (page: Page, selector: string) => {
  await page.waitForTimeout(380);
  for (let i = 0; i < 12 && (await page.locator(`${selector}[data-held]`).count()); i++) {
    await page.locator(selector).first().click();
    await page.waitForTimeout(380);
  }
  await page.locator(selector).first().click();
};

describe('Halil in the browser', { timeout: 120_000 }, () => {
  it('plays a day, keeps his place, and leaves Dilan’s notebook byte for byte as it was', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await open(page, { 'murmur-week-v1': DILAN }, shown);
    await page.locator('#hl-go').waitFor();
    await tap(page, '#hl-go');
    expect(await page.locator('.hl-cue').getAttribute('data-cue')).toBe('waiting');
    await tap(page, '.hl-say');
    expect(await page.locator('#hl-text').innerText()).toContain('It makes the noise it always made');
    await tap(page, '#hl-go');
    await tap(page, '#hl-quiet');
    expect(await page.locator('#hl-text').innerText()).toContain('Lucky customer');
    await tap(page, '#hl-go');
    // The door: a plain tap would fail today; holding makes him do it.
    await page.waitForTimeout(380);
    await page.locator('.hl-say').first().click({ delay: 750 });
    expect(await page.locator('#hl-text').innerText()).toContain('gas bill');
    const taps = decode(await stored(page, 'murmur-halil-v1'));
    expect(taps.kind === 'ok' && taps.inputs).toEqual(['go', 'say', 'go', 'quiet', 'go', 'insist']);
    await page.reload();
    await page.locator('.halil').waitFor();
    expect(await step(page)).toBe('after');
    expect(await page.locator('#hl-clock').textContent()).toBe('18:20');
    await page.locator('#hl-menu').click();
    await page.locator('#hl-title-page').click();
    await page.locator('#halil-go').waitFor();
    expect(await page.locator('#halil-go').innerText()).toContain('Ramadan 1');
    expect(await stored(page, 'murmur-week-v1')).toBe(DILAN);
    await page.close();
  });

  it('says what holding costs, remembers it on the next such card, and adds nothing to the clinic', async () => {
    /** Every tap up to a card, holding on the cards named and staying quiet on the rest. */
    const upTo = (card: string, held: string[]): Input[] => {
      const inputs: Input[] = [];
      let s = begin();
      while (!(s.step.kind === 'card' && s.step.card.id === card)) {
        const wants =
          s.step.kind === 'card' && held.includes(s.step.card.id) && accepts(s).includes('insist');
        const input: Input = s.step.kind !== 'card' ? 'go' : wants ? 'insist' : 'quiet';
        inputs.push(input);
        s = apply(s, input);
      }
      return inputs;
    };
    const at = async (inputs: Input[]) => {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await open(page, { 'murmur-halil-v1': encode(inputs) });
      await page.locator('.hl-say').first().waitFor();
      return page;
    };
    const hold = async (page: Page) => {
      await page.waitForTimeout(380);
      await page.locator('.hl-say').first().click({ delay: 750 });
    };
    const first = await at(upTo('hl-2-walk', []));
    await hold(first);
    expect(await first.locator('.hl-price').innerText()).toContain('it does not become a habit');
    await first.close();

    const again = await at(upTo('hl-4-walk', ['hl-2-walk']));
    expect(await again.locator('#hl-note').innerText()).toBe(
      'He did this before because you held. It has not become easier for him. You can hold again.',
    );
    await again.close();

    const clinic = await at(upTo('hl-3-walk', ['hl-2-walk']));
    expect(await clinic.locator('#hl-note').innerText()).toBe(
      'A plain word won’t do it. Hold your line down to insist.',
    );
    await clinic.close();
    const firstHeld = await at(upTo('hl-3-walk', []));
    await hold(firstHeld);
    expect(await firstHeld.locator('#hl-text').innerText()).toContain('The corridor has been painted.');
    expect(await firstHeld.locator('.hl-price').count()).toBe(0);
    await firstHeld.close();
  });

  it('offers to leave a thing to him, and later shows that he does it without a question', async () => {
    const inputs: Input[] = [];
    let s = begin();
    const play = (stop: () => boolean) => {
      while (!stop()) {
        const { step, head } = s;
        const input: Input =
          step.kind !== 'card'
            ? 'go'
            : !readyAlone(head, step.card) && !canLearn(head, step.card) && wouldHear(head, step.card)
              ? 'say'
              : 'quiet';
        inputs.push(input);
        s = apply(s, input);
      }
    };
    play(() => s.step.kind === 'card' && s.step.card.id === 'hl-3-door');
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await open(page, { 'murmur-halil-v1': encode(inputs) });
    await page.locator('#hl-quiet').waitFor();
    expect(await page.locator('#hl-quiet').innerText()).toBe('Leave it to him');
    expect(await page.locator('#hl-note').innerText()).toContain('today he misses it');
    await tap(page, '#hl-quiet');
    const missed = await page.locator('#hl-text').innerText();
    expect(missed).toContain('You leave it to him.');
    expect(missed).toContain('Next time he may not wait for you.');
    await page.close();

    play(() => s.step.kind === 'own' && s.step.part === 4 && s.step.cards.length > 1);
    const own = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await open(own, { 'murmur-halil-v1': encode(inputs) });
    await own.locator('#hl-go').waitFor();
    expect(await step(own)).toBe('own');
    expect(await own.locator('.hl-own-part').count()).toBeGreaterThan(1);
    expect(await own.locator('#hl-text').innerText()).toContain(
      'You left this to him on Ramadan 15. Today he began by himself.',
    );
    expect(await own.locator('.hl-act').innerText()).toContain('He did not need you for this.');
    expect(await own.locator('.hl-say, #hl-quiet').count()).toBe(0);
    await tap(own, '#hl-go');
    const after = decode(await stored(own, 'murmur-halil-v1'));
    expect(after.kind === 'ok' && after.inputs.length).toBe(inputs.length + 1);
    await own.close();
  });

  it('explains the choice to leave it to him once, and adds no remark under her notebook', async () => {
    const reach = (stop: (s: ReturnType<typeof begin>) => boolean) => {
      const inputs: Input[] = [];
      let s = begin();
      while (!stop(s)) {
        if (inputs.length > 200) throw Error('That page did not come');
        const { step, head } = s;
        const input: Input =
          step.kind !== 'card'
            ? 'go'
            : !readyAlone(head, step.card) && !canLearn(head, step.card) && wouldHear(head, step.card)
              ? 'say'
              : 'quiet';
        inputs.push(input);
        s = apply(s, input);
      }
      return encode(inputs);
    };
    const note = async (save: string) => {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await open(page, { 'murmur-halil-v1': save });
      await page.locator('#hl-quiet').waitFor();
      const text = await page.locator('#hl-note').innerText();
      await page.close();
      return text;
    };
    const offers: string[] = [];
    reach((s) => {
      const { step, head } = s;
      if (step.kind === 'card' && canLearn(head, step.card) && wouldHear(head, step.card))
        if (!offers.includes(step.card.id)) offers.push(step.card.id);
      return s.step.kind === 'last' || offers.length > 1;
    });
    expect(offers.length).toBe(2);
    const at = (id: string) => reach((s) => s.step.kind === 'card' && s.step.card.id === id);
    expect(await note(at(offers[0]!))).toContain('But next time he may begin by himself.');
    expect(await note(at(offers[1]!))).toMatch(
      /^Say it, and it happens today\. Leave it to him, and (?:next time|tomorrow) may be his\.$/u,
    );

    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await open(page, {
      'murmur-halil-v1': reach(
        (s) => s.step.kind === 'own' && s.step.cards.some((card) => card.id === 'hl-4-table-b'),
      ),
    });
    await page.locator('#hl-go').waitFor();
    expect(await step(page)).toBe('own');
    expect(await page.locator('.hl-act .hl-own').count()).toBe(0);
    await page.close();
  });

  it('ignores a tap that lands as the page turns', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await open(page, {});
    await page.locator('#hl-go').waitFor();
    await page.locator('#hl-text').evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await page.waitForTimeout(380);
    await page.evaluate(() => {
      (document.querySelector('#hl-go') as HTMLElement).click();
      (document.querySelector('#hl-quiet') as HTMLElement).click();
    });
    expect(await step(page)).toBe('card');
    await page.close();
  });

  it('never plays or replaces a month made under other rules until asked', async () => {
    const other = '{"format":"murmur-halil/1","rules":"h9","inputs":["go"],"at":""}';
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await open(page, { 'murmur-halil-v1': other, 'murmur-week-v1': DILAN });
    await page.locator('#halil-download').waitFor();
    expect(await stored(page, 'murmur-halil-v1')).toBe(other);
    await page.locator('#halil-again').click();
    await page.locator('#halil-cancel').click();
    expect(await stored(page, 'murmur-halil-v1')).toBe(other);
    await page.locator('#halil-again').click();
    await page.locator('#halil-confirm-go').click();
    await page.locator('.halil').waitFor();
    expect(await step(page)).toBe('open');
    expect(await stored(page, 'murmur-week-v1')).toBe(DILAN);
    await page.close();
  });

  it('keeps every control on the screen and the cue in view at the smallest size', async () => {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
    await open(page, {});
    await page.locator('#hl-go').waitFor();
    await tap(page, '#hl-go');
    for (const selector of ['.hl-cue', '.hl-say', '#hl-quiet', '#hl-scene']) {
      const box = await page.locator(selector).first().boundingBox();
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(320);
      expect((box?.y ?? 0) + (box?.height ?? 999)).toBeLessThanOrEqual(568);
    }
    expect((await page.locator('#hl-scene').boundingBox())?.height).toBeGreaterThanOrEqual(72);
    await page.close();
  });

  it('waits for the end of a long page before it lets the player go on', async () => {
    const page = await browser.newPage({ viewport: { width: 360, height: 690 } });
    const inputs = ['go', 'say', 'go', 'say', 'go', 'quiet', 'go', 'quiet'];
    await open(page, { 'murmur-halil-v1': encode(inputs as Input[]) });
    const button = page.locator('#hl-go');
    await button.waitFor();
    // Make the page certainly too short for its words, whatever they are.
    await page.setViewportSize({ width: 360, height: 340 });
    await page.waitForFunction(() => document.querySelector('#hl-go')?.textContent === 'More');
    const before = await stored(page, 'murmur-halil-v1');
    const lastLineShown = () =>
      page.evaluate(() => {
        const text = document.querySelector('#hl-text') as HTMLElement;
        const last = [...text.querySelectorAll(':scope > :not([hidden])')].at(-1) as HTMLElement;
        return last.getBoundingClientRect().bottom <= text.getBoundingClientRect().bottom + 1;
      });
    expect(await lastLineShown()).toBe(false);
    let taps = 0;
    while ((await button.innerText()) === 'More' && taps++ < 20) {
      await page.waitForTimeout(380);
      await button.click();
      expect(await step(page)).toBe('after');
    }
    expect(taps).toBeGreaterThan(0);
    expect(await button.innerText()).toBe('Go on');
    expect(await lastLineShown()).toBe(true);
    expect(await stored(page, 'murmur-halil-v1')).toBe(before);
    await page.waitForTimeout(380);
    await button.click();
    expect(await step(page)).toBe('card');
    await page.close();
  });

  it('says what his hand already does, once, and never offers to make him do it', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const inputs = ['go', 'say', 'go', 'say', 'go', 'quiet', 'go'];
    await open(page, { 'murmur-halil-v1': encode(inputs as Input[]) });
    await page.locator('.hl-cue[data-cue="ready"]').waitFor();
    expect(await page.locator('#hl-note').innerText()).toContain('started without you');
    expect(await page.locator('.hl-act').innerText()).not.toContain('He will do it if you say so');
    expect(await page.locator('.hl-left').innerText()).toBe('You can speak three times today');
    await tap(page, '.hl-say');
    expect(await page.locator('#hl-text').innerText()).toContain('because he was told');
    await page.close();
  });

  it('with the switch off the title page shows only Dilan, and his link still opens his month', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(hidden);
    await page.locator('#new').waitFor();
    expect(await page.locator('.title').innerText()).not.toMatch(/Halil|Ramadan/);
    expect(await page.locator('.title').innerText()).toContain('You’re a voice in Dilan’s head.');
    expect(await page.locator('.people, .person, [id^=halil]').count()).toBe(0);
    await page.goto(`${hidden}?with=halil`);
    await page.locator('.halil').waitFor();
    await page.locator('#hl-menu').click();
    await page.locator('#hl-title-page').click();
    await page.locator('#new').waitFor();
    expect(await page.locator('.person').count()).toBe(0);
    await page.close();
  });

  it('with the switch on the title page offers both, and says what Halil’s month is about', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(shown);
    await page.locator('#halil-go').waitFor();
    expect(await page.locator('.person').count()).toBe(2);
    expect(await page.locator('[aria-labelledby=person-halil]').innerText()).toContain('since his wife died');
    await page.locator('#halil-go').click();
    await page.locator('.halil').waitFor();
    await page.close();
  });

  it('resumes both stories from the title page after a reload', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route('https://human.adamwhite.work/**', (route) => route.abort());
    await page.goto(shown);
    await page.locator('#halil-go').click();
    await page.locator('#hl-go').waitFor();
    await tap(page, '#hl-go');
    await expect.poll(() => stored(page, 'murmur-halil-v1')).not.toBeNull();
    await page.goto(shown);
    await page.locator('#new').click();
    await page.locator('#hush').click();
    await expect.poll(() => stored(page, 'murmur-week-v1')).not.toBeNull();
    await page.goto(shown);
    expect(await page.locator('#halil-go').innerText()).toContain('Resume');
    await page.locator('#cont').click();
    await page.locator('#hush, #next').first().waitFor();
    await page.goto(shown);
    await page.locator('#halil-go').click();
    await page.locator('.halil').waitFor();
    expect(await step(page)).not.toBe('open');
    await page.close();
  });
});
