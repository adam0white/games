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
/** Waits for the page turn guard, then taps. */
const tap = async (page: Page, selector: string) => {
  await page.waitForTimeout(380);
  const button = page.locator(selector).first();
  if (await button.evaluate((el) => el.matches('#hl-go, #hl-quiet.primary, #hl-stop')))
    await page.locator('#hl-text').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
  await button.click();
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
    expect(await page.locator('#hl-note').innerText()).toContain('Leave it to him, and he misses it today.');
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

  it('keeps the cost clear after the first offer and adds no remark under her notebook', async () => {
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
      /^Say it, and he does it today\. Leave it to him, and he misses it today\. He may begin by himself (?:next time|tomorrow)\.$/u,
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
    expect(
      await page.locator('#hl-text').evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize)),
    ).toBeGreaterThanOrEqual(17);
    await page.close();
  });

  it('keeps the pencil line, the cue and both choices visible on a short card at 320 × 568', async () => {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
    try {
      const inputs: Input[] = ['go', 'quiet', 'go', 'quiet', 'go', 'quiet', 'go'];
      await open(page, { 'murmur-halil-v1': encode(inputs) });
      const pencil = page.locator('.hl-pencil');
      await pencil.waitFor();
      expect(await pencil.textContent()).toContain('Standing is quicker.');
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await expect
        .poll(() =>
          pencil.evaluate((el) => {
            const region = el.closest('#hl-text');
            return !!region && el.getBoundingClientRect().bottom <= region.getBoundingClientRect().bottom;
          }),
        )
        .toBe(true);
      expect(await page.locator('.hl-cue').textContent()).toContain('Your voice ↓');
      for (const selector of ['.hl-cue', '.hl-say', '#hl-quiet']) {
        const box = await page.locator(selector).boundingBox();
        expect(box ? box.y + box.height : Infinity).toBeLessThanOrEqual(568);
      }
    } finally {
      await page.close();
    }
  });

  it('opens the same guide from Information and the menu, and brings Feedback back to the menu', async () => {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
    try {
      await open(page, {});
      await page.locator('#hl-info').click();
      const info = page.getByRole('dialog', { name: 'Information' });
      const guide = await info.textContent();
      expect(guide).toContain('How to play');
      await info.getByRole('button', { name: 'Close information' }).click();
      await page.locator('#hl-menu').click();
      const menu = page.getByRole('dialog', { name: 'Game menu' });
      expect(await menu.locator('.game-menu-sections h3').allTextContents()).toEqual([
        'Pictures',
        'Sound',
        'Guide (hints)',
        'Feedback',
        'To the title page',
        'All games',
      ]);
      expect(await menu.getByRole('link', { name: 'All games' }).getAttribute('href')).toBe('/?who=story');
      expect(await menu.locator('.more-tools').getAttribute('open')).toBeNull();
      await menu.getByRole('button', { name: 'How to play' }).click();
      expect(await info.textContent()).toBe(guide);
      await info.getByRole('button', { name: 'Close information' }).click();
      await page.locator('#hl-menu').click();
      await menu.getByRole('button', { name: 'Plain hints' }).click();
      expect(await stored(page, 'murmur-halil-hints')).toBe('1');
      await menu.getByRole('button', { name: 'Feedback' }).click();
      await page.locator('#feedback-back').click();
      await menu.getByRole('button', { name: 'Resume' }).click();
      expect(await menu.count()).toBe(0);
      expect(await page.locator('.halil').getAttribute('inert')).toBeNull();
    } finally {
      await page.close();
    }
  });

  it('gives the first card a tall picture and makes room when its text grows at 390 × 844', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await open(page, {});
    await tap(page, '#hl-go');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const text = page.locator('#hl-text');
    const pictureHeight = () => page.locator('#hl-scene').evaluate((el) => el.getBoundingClientRect().height);
    const fits = () => text.evaluate((el) => el.scrollHeight <= el.clientHeight + 2);
    await expect.poll(pictureHeight).toBeGreaterThanOrEqual(220);
    await expect.poll(fits).toBe(true);
    const tall = await pictureHeight();
    expect(tall).toBeLessThanOrEqual(231);
    expect(await page.locator('.hl-text .hl-pencil').last().innerText()).toContain(
      'It is only bread. Stand.',
    );
    for (const selector of ['.hl-say', '#hl-quiet', '#hl-menu']) {
      const box = await page.locator(selector).boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    }
    await text.evaluate((el) => {
      const copy = el.querySelector<HTMLElement>('.hl-copy');
      if (!copy) throw new Error('The card has no text container.');
      const extra = document.createElement('div');
      extra.style.height = `${el.clientHeight - copy.offsetHeight + 60}px`;
      copy.append(extra);
    });
    await expect.poll(pictureHeight).toBeLessThan(tall - 50);
    await expect.poll(fits).toBe(true);
    const quietBottom = await page.locator('#hl-quiet').evaluate((el) => el.getBoundingClientRect().bottom);
    expect(quietBottom).toBeLessThanOrEqual(844);
    await page.close();
  });

  it('uses Go on to read a long page, then advances with a fresh press', async () => {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
    const inputs: Input[] = ['go', 'say', 'go', 'say', 'go', 'quiet', 'go', 'quiet'];
    await open(page, { 'murmur-halil-v1': encode(inputs) });
    const button = page.locator('#hl-go');
    await button.waitFor();
    const text = page.locator('#hl-text');
    // Keep more than a screenful unread even if the fonts or picture change.
    await text.locator('.hl-copy').evaluate((el) => {
      const tail = document.createElement('p');
      tail.style.paddingTop = '1200px';
      tail.textContent = 'The last line.';
      el.append(tail);
    });
    await page.locator('#hl-text.has-more').waitFor();
    expect(await button.innerText()).toBe('Go on');
    expect(await page.getByRole('button', { name: 'More', exact: true }).count()).toBe(0);
    await page.waitForTimeout(400);
    await button.click();
    await page.locator('#hl-text.has-above.has-more').waitFor();
    await page.waitForTimeout(400);
    await button.click();
    expect(await step(page)).toBe('after');
    const stillHere = decode(await stored(page, 'murmur-halil-v1'));
    expect(stillHere.kind === 'ok' && stillHere.inputs).toEqual(inputs);
    await text.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.locator('#hl-text.has-above:not(.has-more)').waitFor();
    const old = await button.boundingBox();
    if (!old) throw Error('Missing Go on');
    await page.mouse.move(old.x + old.width / 2, old.y + old.height / 2);
    await page.mouse.down();
    await button.evaluate((el) => (el as HTMLButtonElement).click());
    expect(await step(page)).toBe('card');
    await page.waitForTimeout(400);
    const quiet = await page.locator('#hl-quiet').boundingBox();
    if (!quiet) throw Error('Missing Stay quiet');
    await page.mouse.move(quiet.x + quiet.width / 2, quiet.y + quiet.height / 2);
    await page.mouse.up();
    const saved = decode(await stored(page, 'murmur-halil-v1'));
    expect(saved.kind === 'ok' && saved.inputs).toEqual([...inputs, 'go']);
    await page.close();
  });

  it('marks the day change, gives a fresh allowance and mentions unused words once', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await open(page, {});
    for (let day = 1; day <= 2; day++) {
      await tap(page, '#hl-go');
      for (let turn = 0; turn < 20 && (await step(page)) !== 'evening'; turn++) {
        await tap(page, (await step(page)) === 'card' ? '#hl-quiet' : '#hl-go');
      }
      expect(await step(page)).toBe('evening');
      expect((await page.locator('#hl-text').innerText()).includes('words you have left are gone')).toBe(
        day === 1,
      );
      await tap(page, '#hl-go');
      if (day === 1) {
        expect(await page.locator('#hl-day').innerText()).toBe('Ramadan 4');
        expect(await page.locator('#hl-text').innerText()).toContain('Three days later');
        expect(await page.locator('#hl-text').innerText()).toContain('You can speak four times today.');
        expect(await page.locator('#hl-text').innerText()).not.toContain('He can do more on his own now.');
      }
    }
    await page.close();
  });

  it('names progress on a morning when a habit is his own', async () => {
    let story = begin();
    const inputs: Input[] = [];
    while (story.step.kind !== 'last') {
      const { step, head } = story;
      if (step.kind === 'open' && head.stage.table === 3) break;
      const allowed = accepts(story);
      const input =
        step.kind === 'card' && step.card.thread === 'table' && head.stage.table === 0
          ? 'say'
          : allowed.includes('quiet')
            ? 'quiet'
            : 'go';
      inputs.push(input);
      story = apply(story, input);
    }
    expect(story.step.kind).toBe('open');
    expect(story.head.stage.table).toBe(3);
    const page = await browser.newPage();
    try {
      await open(page, { 'murmur-halil-v1': encode(inputs) });
      expect(await page.locator('#hl-text').innerText()).toContain('He can do more on his own now.');
    } finally {
      await page.close();
    }
  });

  it('returns focus to Game menu after hints redraw the reading region', async () => {
    const page = await browser.newPage();
    try {
      await open(page, {});
      await page.locator('#hl-text').focus();
      const opener = page.getByRole('button', { name: 'Game menu', exact: true });
      const menu = page.getByRole('dialog', { name: 'Game menu', exact: true });
      await opener.click();
      expect(await menu.getByRole('button', { name: 'Close game menu', exact: true }).count()).toBe(1);
      await menu.getByRole('button', { name: 'Plain hints' }).click();
      await page.keyboard.press('Escape');
      expect(await menu.count()).toBe(0);
      expect(await opener.evaluate((el) => document.activeElement === el)).toBe(true);
    } finally {
      await page.close();
    }
  });

  it('says what his hand already does, once, and never offers to make him do it', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const inputs = ['go', 'say', 'go', 'say', 'go', 'quiet', 'go'];
    await open(page, { 'murmur-halil-v1': encode(inputs as Input[]) });
    await page.locator('.hl-cue[data-cue="ready"]').waitFor();
    expect(await page.locator('#hl-note').innerText()).toContain('started without you');
    expect(await page.locator('.hl-act').innerText()).not.toContain('He will do it if you say so');
    expect(await page.locator('#hl-counter').getAttribute('title')).toBe('You can speak three times today');
    await expect
      .poll(() => page.locator('.hl-say').first().getAttribute('aria-describedby'))
      .toContain('hl-counter');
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
