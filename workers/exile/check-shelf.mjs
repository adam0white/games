// Ride a real household to Lambing Hill and import its controls on a small
// screen. The solo worker owns every choice and the three nights that follow.
import assert from 'node:assert/strict';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { buffer } from 'node:stream/consumers';
import browsers from './browsers.mjs';
import { fresh, reopen, snapshot } from '../../experiments/exile/hf/host.js';
import { choose, move, replay, settle } from '../../experiments/exile/hf/playback.js';
import { agrees, exported, readJourney } from '../../experiments/exile/frontier/record.js';
import { currentGoal } from '../../experiments/exile/frontier/wayfinding.js';
import { nearby } from '../../experiments/exile/frontier/life.js';
import { bearing } from '../../experiments/exile/frontier/valley.js';
import { option } from '../../scripts/exile-coat-fixture.mjs';

const [engine = 'chromium'] = process.argv.slice(2);
const game = settle({ seed: 34, difficulty: 'hearth', ...fresh }), { w } = game, p = w.players.p1;
const choice = option(w, p, 'mara', 'grain', 'opening').id;
assert.ok((await choose(game, { kind: 'choice', npc: 'mara', choice })).ok);
assert.ok((await choose(game, { kind: 'mount' })).ok);
while (!nearby(w, p, 'oda')) {
  assert.ok(w.tick < 400);
  const yaw = bearing(p, currentGoal(w, p, 'task-1-shelf').point);
  move(game, 2, { x: Math.sin(yaw), z: -Math.cos(yaw), yaw, sprint: true });
}
assert.ok((await choose(game, { kind: 'mount' })).ok);
const root = fileURLToPath(new URL('../../experiments/', import.meta.url));
const origin = 'http://127.0.0.1:46983';
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml',
  '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const browser = await browsers[engine].launch();
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const errors = [];
  page.setDefaultTimeout(25000);
  page.on('pageerror', e => errors.push(e.message));
  await page.routeWebSocket('**/*', r => r.close());
  await page.route('**/*', async route => {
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
  const quick = id => page.locator('#quick [data-value=' + id + ']:visible').first().tap();
  const close = () => panel.locator('.folioStatus [data-do=close]').tap();
  const button = name => panel.getByRole('button', { name }).first();
  const shot = name => process.env.EXILE_FRAMES && page.screenshot({ path: join(process.env.EXILE_FRAMES, engine + '-' + name + '.png') });
  const entry = panel.locator('article.entry').filter({ hasText: 'The dry shelf' });
  async function journal() {
    await quick('journal');
    await entry.waitFor({ state: 'attached' });
    if (!await entry.isVisible()) await panel.locator('button[data-do=readSection][data-value=elsewhere]').tap();
    await entry.scrollIntoViewIfNeeded();
    return entry.innerText();
  }
  async function pick(name) {
    await panel.locator('#heading').filter({ hasText: 'The dry shelf' }).waitFor();
    assert.equal(await panel.locator('nav.topic [data-value=shelf]').count(), 0);
    await shot(name);
    const choices = panel.locator('.choices button[data-do=act]');
    for (const b of await choices.all()) {
      await b.scrollIntoViewIfNeeded();
      assert.ok(await b.evaluate(node => {
        const r = node.getBoundingClientRect();
        return r.height >= 44 && r.left >= 0 && r.right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1 &&
          node.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      }), await b.innerText());
    }
    await button(new RegExp(name)).tap();
    await panel.locator('[data-do=reply]').waitFor();
    await shot(name + '-receipt');
    await button(/Leave/).tap();
    await panel.waitFor({ state: 'hidden' });
  }
  async function dawn(day) {
    await quick('pause');
    await button(/^Town$/).tap();
    await button(/Rest until dawn/).tap();
    await page.waitForFunction(n => __exile.w.day === n, day);
    if (await panel.isVisible()) await close();
    await panel.waitFor({ state: 'hidden' });
  }
  await page.goto(origin + '/exile/?atlas=1&debug=1&labRunSource=agent&touch=1&households=1');
  await page.setInputFiles('#householdFile', { name: 'hill.json', mimeType: 'application/json', buffer: Buffer.from(exported(w, game.record)) });
  await page.locator('button[data-do=adopt][data-value="1"]').tap();
  await page.waitForFunction(() => window.__exile?.playing && __exile.ready);
  try {
    const shepherd = async () => {
      await page.locator('#hud [data-do=use]:visible').filter({ hasText: 'Oda' }).first().tap();
      await panel.locator('[data-value=personal]').first().tap();
    };
    await shepherd();
    await shot('personal');
    await button(/Ask about the wet sack/).tap();
    await pick('Tie a thread');
    await dawn(2);
    assert.match(await journal(), /1 timber/);
    await shot('deadline');
    await entry.locator('[data-do=mission]').tap();
    await pick('Lift the seed');
    assert.equal(await page.evaluate(() => __exile.p.bag.wood), 3);
    await dawn(3);
    await journal();
    await entry.locator('[data-do=mission]').tap();
    await pick('Send it to Barley Mill');
    await dawn(4);
    assert.equal(await page.evaluate(() => __exile.p.story.shelf.saved), 2);
    await shepherd();
    await button(/Ask about the flood mark/).tap();
    await panel.locator('#heading').filter({ hasText: 'The dry shelf' }).waitFor();
    assert.match(await panel.innerText(), /Two sacks above it. Bone dry/);
    await shot('flood-mark');
    await button(/Leave/).tap();
    await panel.waitFor({ state: 'hidden' });
    await quick('journal');
    await panel.locator('[data-do=panel][data-value=history]').first().tap();
    assert.match(await panel.innerText(), /saved 2 barley at Barley Mill/);
    await shot('answer');
    await close();
    await panel.waitFor({ state: 'hidden' });
    await quick('pause');
    await page.locator('#panel button.fileLink').tap();
    const [download] = await Promise.all([page.waitForEvent('download'), panel.locator('[data-do=export]').tap()]);
    const file = (await buffer(await download.createReadStream())).toString();
    // Replay without recovery. WebKit and Node can round herd yaw differently.
    const back = await replay(readJourney(file), async () => {});
    const { w: { herds, ...actual }, record } = readJourney(exported(back.w, back.record));
    const { w: { herds: originalHerds, ...expected }, record: moves } = readJourney(file);
    assert.deepEqual(record, moves);
    assert.ok(agrees(herds, originalHerds));
    assert.deepEqual(actual, expected);
    const cold = reopen(snapshot(back.w));
    assert.deepEqual(cold.players.p1.story, expected.players.p1.story);
    assert.deepEqual(cold.market, expected.market);
    const changed = readJourney(file);
    const start = changed.record.moves.find(row => row[1]?.choice?.startsWith('shelf.'));
    start[1].choice += '.stale';
    await assert.rejects(replay(changed, async () => {}), /No save was replaced/);
    assert.deepEqual(errors, []);
    console.log(engine + ' · Lambing Hill protected 2 barley on day 4.');
  } catch (e) {
    console.error(errors, (await panel.innerText()).slice(-1200));
    await shot('failure');
    throw e;
  }
} finally {
  await browser.close();
}
