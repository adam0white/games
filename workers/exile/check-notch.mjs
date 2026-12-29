// No server or account. A fresh browser context reads only repository assets.
// The synthetic household is saved to that context and reopened by the normal solo worker.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';

const pw = createRequire(process.env.PLAYWRIGHT ? resolve(process.env.PLAYWRIGHT, 'package.json') : import.meta.url)('playwright');
const [engine = 'chromium'] = process.argv.slice(2);
const root = fileURLToPath(new URL('../../experiments/', import.meta.url));
const origin = 'http://127.0.0.1:46983';
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml',
  '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };

async function seed() {
  const { openValley } = await import('/exile/hf/host.js');
  const { addPlayer, command } = await import('/exile/frontier/simulation.js');
  const { context } = await import('/exile/frontier/life.js');
  const { conversation, entries } = await import('/exile/frontier/story/notch.js');
  const { homeFor } = await import('/exile/frontier/valley.js');
  const { residentSpot } = await import('/exile/frontier/economy.js');
  const { journey } = await import('/exile/frontier/record.js');
  const { cabinet } = await import('/exile/hf/cabinet.js');
  const w = openValley({ seed: 4, difficulty: 'hearth' }), p = addPlayer(w, 'p1');
  Object.assign(p.bag, { grain: 45, wood: 50, coin: 40, herb: 8, iron: 4, fish: 4, rope: 3, stone: 4 });
  for (const [topic, path] of Object.entries({
    opening: 'grain', bread: 'seed loft names wheels commons', river: 'light wood three lease mix ferries',
    crown: 'grain scrap ring petition hour assembly', home: 'tenant plan sign',
  })) for (const key of path.split(' ')) {
    const npc = topic === 'home' ? 'home' : entries(w, p, context(w, p)).find(q => q.id === topic).npc;
    const { x, z } = npc === 'home' ? homeFor('home') : residentSpot(w, npc);
    Object.assign(p, { x, z });
    const scene = conversation(w, p, npc, context(w, p), topic);
    const result = command(w, p.id, { kind: 'choice', npc, choice: scene.choices.find(c => c.key === key).id });
    if (!result.ok) throw Error(result.message);
  }
  p.bag.grain = 11;
  await (await cabinet(1, undefined, false)).save({ w, record: journey(p.look) });
}

// Read a save made in this disposable context. Repositioning and scripted
// charters avoid testing the ride here. Rest, choices and verification stay real.
async function stage(next) {
  const { households } = await import('/exile/frontier/households.js');
  const { cabinet } = await import('/exile/hf/cabinet.js');
  const { command } = await import('/exile/frontier/simulation.js');
  const { context } = await import('/exile/frontier/life.js');
  const { conversation, entries } = await import('/exile/frontier/story/notch.js');
  const { homeFor } = await import('/exile/frontier/valley.js');
  const { residentSpot } = await import('/exile/frontier/economy.js');
  const [slot] = await households();
  const holder = await cabinet(1, slot.revision, true);
  const { w } = holder.session, p = w.players.p1;
  const stand = npc => {
    const { x, z } = npc === 'home' ? homeFor('home') : residentSpot(w, npc);
    Object.assign(p, { x, z });
  };
  function run(action) {
    const result = command(w, p.id, action);
    if (!result.ok) throw Error(result.message);
  }
  if (next === 'dawn') {
    stand('home');
    run({ kind: 'rest' });
    stand('mara');
  } else {
    const path = next === 'review' ? { bread: 'pool benches late commons', river: 'high crew clerk ferries',
      crown: 'family vote assembly', home: 'apprentice plan' } : { bread: 'pool' };
    for (const [topic, order] of Object.entries(path)) for (const key of order.split(' ')) {
      const npc = topic === 'home' ? 'home' : entries(w, p, context(w, p)).find(q => q.id === topic && !q.done).npc;
      stand(npc);
      const scene = conversation(w, p, npc, context(w, p), topic);
      run({ kind: 'choice', npc, choice: scene.choices.find(c => c.key === key).id });
    }
    if (next === 'hill') stand('oda');
  }
  await holder.save(holder.session);
  return { day: w.day, bread: p.bag.bread, wood: p.bag.wood, shelf: w.market.camp.bread };
}

const browser = await pw[engine].launch();
async function check(width, height, touch) {
  const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch,
    serviceWorkers: 'block' });
  const page = await c.newPage(), errors = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => errors.push(e.message));
  await c.routeWebSocket('**/*', r => r.close());
  await c.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== 'GET' || !/^\/(exile|kit|kitchen)\//.test(url.pathname))
      return route.fulfill({ status: 204 });
    const file = join(root, url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname);
    try {
      await route.fulfill({ body: await readFile(file), contentType: types[extname(file)] || 'application/octet-stream' });
    } catch {
      errors.push('Missing ' + url.pathname);
      await route.fulfill({ status: 404 });
    }
  });
  const shot = name => process.env.EXILE_FRAMES && page.screenshot({
    path: join(process.env.EXILE_FRAMES, engine + '-' + width + '-' + name + '.png'),
  });
  const panel = page.locator('#panel');
  const press = button => touch ? button.tap() : button.click();
  const resume = async () => {
    await page.reload();
    await press(page.locator('[data-do=continue]:visible').first());
    await page.waitForFunction(() => window.__exile?.playing && __exile.ready);
  };
  try {
    await page.goto(origin + '/exile/?debug=1&atlas=1&labRunSource=agent');
    await page.waitForFunction(() => window.__exile?.ready);
    await page.evaluate(seed);
    await resume();
    await press(page.locator('#quick [data-value=journal]:visible').first());
    const entry = panel.locator('article.entry').filter({ hasText: 'The Last Notch' });
    if (!await entry.isVisible()) await press(panel.locator('[data-fold=elsewhere] summary').first());
    await press(entry.getByRole('button', { name: 'Open chest' }));
    const choices = panel.locator('.choices button[data-do=act]');
    await choices.first().waitFor();
    assert.equal(await choices.count(), 2);
    assert.equal(await panel.locator('#heading').count(), 1);
    assert.match(await panel.innerText(), /give 7 barley once, or decide later\. No one pays you\./i);
    assert.match(await panel.innerText(), /road kitchens/i);
    for (const offer of await choices.all()) {
      assert.equal(await offer.locator('.itemLabel').filter({ hasText: /barley/i }).count(), 2,
        'Show the barley icon on the offer and on its cost.');
    }
    await shot('gift');
    if (touch) {
      const more = panel.locator('[aria-controls=conversationChoices]');
      if (await more.isVisible()) {
        assert.match(await more.innerText(), /2 choices/);
        await press(more);
        assert.equal(await page.evaluate(() => document.activeElement.id), 'conversationChoices');
      }
    }
    for (const button of await choices.all()) {
      await button.scrollIntoViewIfNeeded();
      const fit = await button.evaluate(b => {
        const r = b.getBoundingClientRect();
        return r.height >= 44 && r.left >= 0 && r.right <= innerWidth + .5 && b.scrollWidth <= b.clientWidth + 1 &&
          b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
      assert.ok(fit, await button.innerText());
    }
    const choice = choices.nth(touch ? 1 : 0);
    if (touch) await choice.tap();
    else {
      await choice.focus();
      await page.keyboard.press('Enter');
    }
    const kind = touch ? 'kitchens' : 'stall';
    await page.waitForFunction(k => __exile.p.story.notch?.kind === k, kind);
    assert.equal(await page.evaluate(() => __exile.p.bag.grain), 4);
    await shot('receipt');
    await resume();
    assert.equal(await page.evaluate(() => __exile.p.story.notch.kind), kind);
    assert.equal(await page.evaluate(() => __exile.p.bag.grain), 4);
    const next = async step => {
      await page.reload();
      await page.waitForFunction(() => window.__exile?.ready && !__exile.playing);
      const before = await page.evaluate(stage, step);
      await resume();
      await press(page.locator('#quick [data-value=journal]:visible').first());
      return before;
    };
    const findTask = async title => {
      const task = panel.locator('article.entry').filter({ hasText: title });
      if (!await task.isVisible()) await press(panel.locator('[data-fold=elsewhere] summary').first());
      await press(task.getByRole('button', { name: /Speak to / }).first());
    };
    const choose = async (index, name) => {
      const button = choices.nth(index);
      await button.scrollIntoViewIfNeeded();
      assert.ok(await button.evaluate(b => {
        const r = b.getBoundingClientRect();
        return r.height >= 44 && r.left >= 0 && r.right <= innerWidth + .5 && b.scrollWidth <= b.clientWidth + 1 &&
          b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      }), await button.innerText());
      await shot(name);
      if (touch) await button.tap();
      else {
        await button.focus();
        await page.keyboard.press('Enter');
      }
    };

    const before = await next('dawn');
    assert.equal(before.day, 2);
    await findTask('After dark');
    await choices.first().waitFor();
    assert.equal(await choices.count(), 2);
    assert.match(await panel.innerText(), /Mum.*after dark/);
    assert.match(await choices.first().innerText(), /1 flatbread/i);
    assert.match(await choices.last().innerText(), /crowns/i);
    await choose(touch ? 0 : 1, 'return');
    const practice = touch ? 'bake' : 'tally';
    await page.waitForFunction(k => __exile.p.story.notch?.practice?.kind === k, practice);
    assert.deepEqual(await page.evaluate(() => [__exile.p.bag.bread, __exile.p.bag.wood, __exile.w.market.camp.bread]),
      [before.bread + Number(touch), before.wood - Number(!touch), before.shelf + Number(touch)]);
    await shot('worked');
    await next('review');
    assert.equal(await page.evaluate(() => __exile.p.story.notch.practice.kind), practice);
    const review = panel.locator('article.entry.leadQuest').filter({ hasText: 'Review the transfer' });
    await press(review.getByRole('button', { name: 'Open chest', exact: true }));
    await choices.first().waitFor();
    assert.equal(await choices.count(), 4);
    const transferCopy = await panel.innerText();
    assert.match(transferCopy, /You remember the mill\. What should .+ know\? Leave one note or sign without one\./);
    assert.doesNotMatch(transferCopy, /play both lives/i);
    await choose(touch ? 2 : 3, 'note');
    const note = touch ? 'words' : 'figures';
    await page.waitForFunction(k => __exile.p.story.notch.note === k, note);
    await choices.nth(2).waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => __exile.p.story.generation), 2);
    for (const transfer of [false, true]) {
      let message;
      page.once('dialog', async dialog => {
        message = dialog.message();
        if (transfer) await dialog.accept();
        else await dialog.dismiss();
      });
      await choose(0, 'sign');
      assert.match(message, /22 years.*cannot undo/);
      if (!transfer) assert.equal(await page.evaluate(() => __exile.p.story.generation), 2);
    }
    await page.waitForFunction(() => __exile.p.story.generation === 3);
    assert.equal(await page.evaluate(() => __exile.p.story.notch.practice.price), undefined);
    await next('hill');
    await findTask('Thirty places');
    await choices.first().waitFor();
    assert.equal(await choices.count(), 3);
    await choose(2, 'hill');
    await page.waitForFunction(() => __exile.p.story.notch.used);
    await resume();
    assert.equal(await page.evaluate(() => __exile.p.story.decisions.hands), touch ? 'lateBread' : 'tallyDoor');
    assert.deepEqual(errors, []);
    console.log(engine, width, height, kind, practice, note, 'passed');
  } catch (e) {
    console.error(errors, await page.locator('body').innerText().catch(() => ''));
    await shot('error');
    throw e;
  } finally {
    await c.close();
  }
}
try {
  await check(320, 568, true);
  await check(1100, 720, false);
} finally {
  await browser.close();
}
