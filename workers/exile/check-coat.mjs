// No server or account. A fresh browser context reads only repository assets.
// The synthetic household is saved to that context and reopened by the normal solo worker.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';

const [engine = 'chromium'] = process.argv.slice(2);
const root = fileURLToPath(new URL('../../experiments/', import.meta.url));
const origin = 'http://127.0.0.1:46983';
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml',
  '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };

// The old charters and long trips are fixture inputs. Ask the real authority
// to make each choice. Change only this fresh context's local household.
async function stage(step) {
  const { openValley } = await import('/exile/hf/host.js');
  const { addPlayer, command } = await import('/exile/frontier/simulation.js');
  const { context } = await import('/exile/frontier/life.js');
  const { conversation, entries } = await import('/exile/frontier/story/coat-scenes.js');
  const { homeFor } = await import('/exile/frontier/valley.js');
  const { ISLANDS } = await import('/exile/frontier/tidewater.js');
  const { residentSpot } = await import('/exile/frontier/economy.js');
  const { journey } = await import('/exile/frontier/record.js');
  const { households } = await import('/exile/frontier/households.js');
  const { cabinet } = await import('/exile/hf/cabinet.js');
  const first = step === 'crossing';
  const slot = first ? null : (await households())[0];
  const holder = await cabinet(1, slot?.revision, !first);
  const w = first ? openValley({ seed: 258, difficulty: 'hearth' }) : holder.session.w;
  const p = first ? addPlayer(w, 'p1') : w.players.p1;
  const stand = npc => {
    const { x, z } = npc === 'home' ? homeFor('home') : residentSpot(w, npc);
    Object.assign(p, { x, z });
  };
  function act(topic, path) {
    for (const key of path.split(' ')) {
      const npc = topic === 'home' ? 'home' : entries(w, p, context(w, p)).find(q => q.id === topic && !q.done).npc;
      stand(npc);
      const scene = conversation(w, p, npc, context(w, p), topic);
      const result = command(w, p.id, { kind: 'choice', npc, choice: scene.choices.find(c => c.key === key).id });
      if (!result.ok) throw Error(result.message);
    }
  }
  if (first || step === 'mill') {
    Object.assign(p.bag, { grain: 45, wood: 50, coin: 40, herb: 8, iron: 4, fish: 4, rope: 3, stone: 4 });
  }
  if (first) {
    act('opening', 'grain');
    act('bread', 'seed loft names wheels commons');
    act('river', 'light wood three lease mix ferries');
    act('crown', 'grain scrap ring petition hour assembly');
    stand('ivo');
  } else if (step === 'review') act('home', 'apprentice plan');
  else if (step === 'mill') {
    act('crown', 'family vote assembly');
    act('river', 'high crew clerk ferries');
    act('bread', 'pool benches late commons');
    act('home', 'tenant plan sign');
    stand('nell');
  } else if (step === 'gear') {
    p.gear.find(g => g.id === p.worn.body).wear = 29;
  } else if (step === 'island') {
    const { x, z } = ISLANDS.light.goal;
    p.coasts.push('light');
    p.stats.landings++;
    Object.assign(p, { x, z });
  } else {
    if (step === 'offer') w.market.hill.wool = 4;
    stand(step === 'offer' ? 'dena' : step);
  }
  await holder.save(first ? { w, record: journey(p.look) } : holder.session);
}

const browser = await pw[engine].launch();
async function check(width, height, touch) {
  const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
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
  const panel = page.locator('#panel');
  let step;
  const shot = name => process.env.EXILE_FRAMES && page.screenshot({
    path: join(process.env.EXILE_FRAMES, engine + '-' + width + '-coat-' + name + '.png'),
  });
  const press = el => touch ? el.tap() : el.click();
  const quick = id => press(page.locator('#quick [data-value=' + id + ']:visible').first());
  async function next(scene, journal = true) {
    step = scene;
    if (scene !== 'crossing') await page.reload();
    await page.waitForFunction(() => window.__exile?.ready && !__exile.playing);
    await page.evaluate(stage, scene);
    await page.reload();
    await press(page.locator('[data-do=continue]:visible').first());
    await page.waitForFunction(() => window.__exile?.playing && __exile.ready);
    if (journal) {
      await quick('journal');
      // Mobile taps may return before the first journal frame. Only decide
      // whether to turn to More quests once the current entries are visible.
      await panel.locator('article.entry').first().waitFor();
    }
  }
  async function visit(title = 'The Borrowed Coat') {
    const entry = panel.locator('article.entry').filter({ hasText: title });
    if (!await entry.isVisible()) await press(panel.locator('button[data-do=readSection][data-value=elsewhere]').first());
    await press(entry.locator('button[data-do=mission]').first());
    await panel.locator('#heading').waitFor();
  }
  async function choose(name, label) {
    const button = panel.getByRole('button', { name }).first();
    await button.scrollIntoViewIfNeeded();
    assert.ok(await button.evaluate(b => {
      const r = b.getBoundingClientRect();
      return r.height >= 44 && r.left >= 0 && r.right <= innerWidth + .5 && b.scrollWidth <= b.clientWidth + 1 &&
        b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    }), await button.innerText());
    if (label) await shot(label);
    if (touch) await button.tap();
    else {
      await button.focus();
      await page.keyboard.press('Enter');
    }
  }
  try {
    await page.goto(origin + '/exile/?debug=1&atlas=1&labRunSource=agent');
    await next('crossing');
    assert.match(await panel.locator('.leadQuest').innerText(), /The Borrowed Coat/);
    await shot('journal');
    await visit();
    await choose(/Feel inside/, 'crossing');
    await page.waitForFunction(() => !!__exile.p.story.coat);
    await panel.locator('.coatPage').waitFor();
    assert.match(await panel.locator('.nextContact').innerText(), /Dena.*Lambing Hill/);
    await shot('lining');

    await next('offer');
    await visit();
    const options = panel.locator('.choices');
    const terms = await options.innerText();
    assert.match(terms, /Shelf 4 → 2\. Return 2 wool to this stall\./);
    assert.match(terms, /At handover, your successor inherits what you still owe\./);
    assert.match(terms, /Until repaid, the crew cannot supply wool for the 3-rope project\./);
    assert.ok(await options.locator('.itemIcon').count());
    await choose(/Borrow 2 wool/i, 'offer');
    await page.waitForFunction(() => !!__exile.p.story.coat.loan);
    assert.equal(await page.evaluate(() => __exile.p.bag.wool), 3);

    await next('review');
    await visit('Review the transfer');
    assert.match(await panel.innerText(), /still owes 2 wool/i);
    page.once('dialog', d => d.accept());
    await choose(/Play as /, 'review');
    await page.waitForFunction(() => __exile.p.story.generation === 2);

    await next('home');
    await visit();
    await choose(/Did you put the wool back/i, 'question');
    await page.waitForFunction(() => !!__exile.p.story.coat.read);
    assert.match(await panel.innerText(), /still owed 2 wool/);

    await next('ivo');
    await visit();
    await choose(touch ? /Watch from the rail/ : /Offer your hand/, 'rail');
    await panel.locator('.coatPage.tug figcaption').waitFor();
    assert.equal(await panel.locator('figcaption').innerText(), 'Two pulls');
    const motion = await panel.locator('.coatPage .fold').evaluate(g => getComputedStyle(g).animationName);
    assert.equal(motion, touch ? 'none' : 'coatPull');
    await shot('pulls');

    await next('mill');
    await visit();
    await choose(touch ? /Take the other end/ : /Put on the sleeve/, 'fire');
    await panel.locator('figcaption').waitFor();
    assert.match(await panel.innerText(), /Six/);
    await shot('six');
    await choose(/Choose the ending/);
    if (touch) {
      await choose(/Learn the travelling mend/, 'endings');
      await page.waitForFunction(() => __exile.p.story.coat.end?.kind === 'seam');
      await next('gear', false);
      await quick('pack');
      await press(panel.getByRole('button', { name: 'Equipment', exact: true }).first());
      const coatId=await page.evaluate(()=>__exile.p.worn.body);
      await press(panel.locator('.toolRow[data-value="'+coatId+'"]'));
      await choose(/Mend.*wool/i, 'repair');
      await page.waitForFunction(() => __exile.p.gear.find(g => g.id === __exile.p.worn.body).wear === 100);
      assert.equal(await page.evaluate(() => __exile.p.bag.wool), 2);
    } else {
      await choose(/Ask Dena/, 'endings');
      await page.waitForFunction(() => __exile.p.story.coat.plan === true);
      await next('dena');
      await visit();
      assert.match(await panel.innerText(), /still owes 2 wool/);
      await choose(/Make 3 rope/, 'public');
      await page.waitForFunction(() => __exile.p.story.coat.end?.kind === 'bundle');
      assert.equal(await page.evaluate(() => __exile.p.story.coat.end.crew), false);
    }

    await next('dena', false);
    await quick('market');
    assert.match(await panel.locator('.coatShelf').innerText(), /owes 2 wool/i);
    await choose(/Return 2 wool/i, 'repay');
    await page.waitForFunction(() => __exile.p.story.coat.loan.paid.length === 1);
    await panel.locator('.coatShelf').waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => __exile.p.bag.wool), 0);
    await next('island', false);
    await page.waitForFunction(() => __exile.choices[0]?.kind === 'sound');
    await page.keyboard.press('e');
    await panel.locator('.coatStop h3').filter({hasText:'The Borrowed Coat'}).waitFor();
    assert.equal(await panel.locator('.coatStop .ordinal').count(),0);
    await choose(/Unpick the splice/, 'westlight');
    await page.waitForFunction(() => !!__exile.p.story.coat.visits?.light);
    assert.equal(await page.evaluate(() => __exile.p.straits), null);
    assert.deepEqual(errors, []);
    console.log(engine, width, height, touch ? 'reduced, watch, seam' : 'motion, hand, public line', 'passed');
  } catch (error) {
    console.error(step, errors, await panel.innerText().catch(() => ''));
    await shot('error');
    throw error;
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
