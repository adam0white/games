// The page in a real browser, with the 3D picture and with the flat one (WebGL refused).
// The 3D pages carry ?picture=3d, because on a machine without a graphics card the page would change to the flat picture by itself.
//   PLAYWRIGHT=<directory containing playwright> node page.check.mjs [chromium] [--only=390x844] [--break=picture|blank]
// SHOTS=<folder> keeps screenshots. BROWSER_ARGS adds launch switches. --break must make it fail: it takes the picture away.
import { answerLab } from '../kit/check/lab-record.mjs';
import { start, play, save, replay } from './sim.js';
import { choose } from './bots.js';
import { moments } from './report.js';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), SHOTS = process.env.SHOTS;
const option = name => process.argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1];
const broken = option('break'), only = option('only');
if (SHOTS) await mkdir(SHOTS, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  let file = resolve(root, '.' + path);
  if (path.endsWith('/')) file = join(file, 'index.html');
  try {
    assert.ok(file.startsWith(root + sep));
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'playwright') : 'playwright');
const browser = await chromium.launch({ args: (process.env.BROWSER_ARGS || '').split(' ').filter(Boolean) });

// Written by the page as it was before rules 2, after one night: Hale was promised the next night off.
const OLD = '{"v":1,"unlocked":0,"seed":1,"best":{},"stars":{},"trust":[0.5,0.5,0.5,0.5],"memory":[{"kept":0,"broken":0,"pushed":0,"hurt":0,"good":0},{"kept":0,"broken":0,"pushed":0,"hurt":0,"good":0},{"kept":0,"broken":0,"pushed":0,"hurt":0,"good":0},{"kept":0,"broken":0,"pushed":0,"hurt":0,"good":0}],"look":"moon","sound":"on","motion":"full","gear":"none","current":{"v":1,"setup":{"level":0,"seed":1,"day":"","gear":"none","trust":[0.5,0.5,0.5,0.5]},"moves":[{"orders":[{"job":"track"},{"job":"track","promise":"rest"},{"job":"track"},{"job":"haul"}]}]}}';

// Storm Coast after four careless nights: one crew is owed a night off and another its pay, and there is coin for the pay.
const forced = ['track', 'bridge', 'haul', 'bridge'].map(job => ({ job, insist: true }));
const HURT = { v: 1, setup: { level: 1, seed: 1, day: '', gear: 'none', trust: [.5, .5, .5, .5], rules: 2 }, moves: [{ orders: forced }, { orders: forced }] };
const WET = JSON.parse('{"v":1,"setup":{"level":1,"seed":18,"day":"","gear":"none","trust":[0.5,0.5,0.5,0.5],"rules":2},"moves":[{"orders":[{"job":"track"},{"job":"bridge"},{"job":"bridge","promise":"rest"},{"job":"haul"}],"buy":["rails"],"fire":0},{"orders":[{"job":"track"},{"job":"bridge"},{"job":"camp"},{"job":"bridge","promise":"rest"}],"fire":1},{"orders":[{"job":"track","promise":"rest"},{"job":"track","promise":"rest"},{"job":"haul"},{"job":"camp"}],"buy":["rails"],"fire":3},{"orders":[{"job":"camp"},{"job":"camp"},{"job":"track"},{"job":"track"}],"buy":["rails"],"fire":0},{"orders":[{"job":"track"},{"job":"track"},{"job":"track"},{"job":"haul"}],"buy":["rails"],"fire":2},{"orders":[{"job":"track"},{"job":"track"},{"job":"track","promise":"rest"},{"job":"track"}],"fire":1}]}');
const OWED = { v: 1, setup: { level: 5, seed: 5, day: '', gear: 'none', trust: [.5, .5, .5, .5], rules: 2 }, moves: [['track', 'bridge pay', 'shore', 'haul'], ['track', 'track', 'shore pay', 'haul'], ['tunnel rest', 'tunnel', 'tunnel rest', 'haul'],
  ['bridge pay', 'bridge', 'track', 'haul pay'], ['track', 'bridge pay', 'tunnel', 'haul'], ['tunnel', 'tunnel', 'tunnel', 'haul'], ['track rest', 'camp', 'tunnel rest', 'camp'], ['track insist', 'track insist', 'track rest', 'camp']]
  .map((night, n) => ({ orders: night.map(o => { const [job, how] = o.split(' '); return { job, ...(how === 'insist' ? { insist: true } : how && { promise: how }) }; }), ...(n === 2 && { buy: ['lamps'], fire: 0 }) })) };

const eyes = await (await browser.newContext()).newPage(); // decodes screenshots, so a blank canvas is judged by what is on the screen
async function open(kind, width, height, { stored, search = '', still = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 900, reducedMotion: still ? 'reduce' : 'no-preference' });
  const errors = [];
  await context.route('**/*', route => route.request().url().startsWith(base) || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort());
  await answerLab(context, base);
  if (kind === 'flat' || broken === 'picture') await context.addInitScript(all => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) || (all && this.id === 'valley') ? null : real.call(this, type, ...rest); };
  }, broken === 'picture');
  // Seven frames a second, as a browser without a graphics card manages.
  if (kind === 'slow') await context.addInitScript(() => { const real = requestAnimationFrame; window.requestAnimationFrame = f => setTimeout(() => real(f), 130); });
  if (broken === 'blank') await context.addInitScript(() => addEventListener('DOMContentLoaded', () => { document.head.append(Object.assign(document.createElement('style'), { textContent: '#valley{opacity:0}' })); }));
  if (stored) await context.addInitScript(value => { localStorage['nighttrain:works'] ??= value; }, stored);
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.stack || String(e)));
  // three reports the missing WebGL twice; nothing else may be logged.
  page.on('console', m => { if (m.type() === 'error' && !((kind === 'flat' || broken) && /WebGL/.test(m.text()))) errors.push(m.text()); });
  await page.goto(`${base}/nighttrain/?labRunSource=agent${kind === '3d' ? '&picture=3d' : ''}${search}`);
  await page.waitForFunction(() => document.body.dataset.screen, null, { timeout: 60000 });
  return { context, page, errors, kind, width, height, name: `${kind} ${width}x${height}` };
}
const visible = (page, id) => page.locator('#' + id).isVisible();
const press = (v, id) => v.width < 900 ? v.page.tap('#' + id) : v.page.click('#' + id);
const shot = (v, name) => SHOTS && v.page.screenshot({ path: join(SHOTS, `${v.kind}-${v.width}x${v.height}-${name}.png`) });

// With `full` the whole screen fits. Without it the page may scroll under the Send button, and is judged at its end.
async function sound(v, where, full = true) {
  const { page, name, kind } = v, at = `${name}, ${where}`;
  assert.deepEqual(v.errors, [], `${at}: page errors`);
  assert.equal(await page.evaluate(() => document.body.dataset.picture), kind, `${at}: which picture is drawn`);
  const png = (await page.locator('#board').screenshot({ timeout: 60000 })).toString('base64');
  const seen = await eyes.evaluate(async data => {
    const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob()), c = document.createElement('canvas');
    c.width = bitmap.width; c.height = bitmap.height;
    const g = c.getContext('2d'); g.drawImage(bitmap, 0, 0);
    const p = g.getImageData(0, 0, c.width, c.height).data, colours = new Set();
    for (let i = 0; i < p.length; i += 4 * 7) colours.add((p[i] >> 4) * 256 + (p[i + 1] >> 4) * 16 + (p[i + 2] >> 4));
    return { colours: colours.size, height: c.height };
  }, png);
  assert.ok(seen.colours > 60, `${at}: the picture is blank (${seen.colours} colours)`);
  assert.ok(seen.height >= (v.width < 900 ? 110 : 300), `${at}: the picture is ${seen.height} px high`);
  if (!full) await v.page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const page_ = await page.evaluate(() => {
    const on = [...document.querySelectorAll('main button, main a, #voice, #teach, #dawn, #effect, #due, #status, #board, #bars')].filter(e => e.checkVisibility() && e.id !== 'whistle' && e.textContent.trim() + e.id);
    const box = e => e.getBoundingClientRect(), out = [];
    on.forEach((a, i) => on.slice(i + 1).forEach(b => {
      if (a.contains(b) || b.contains(a)) return;
      const p = box(a), q = box(b);
      if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1.5 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1.5) out.push(`${a.id || a.textContent} covers ${b.id || b.textContent}`);
    }));
    const clipped = [...document.querySelectorAll('main button, #crew b, #crew em, #crew span, #bars span, #status, #sky, #title')].filter(e => e.checkVisibility() && e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map(e => `${e.id || e.parentElement.id}: ${e.textContent}`);
    const send = document.getElementById('send'), low = Math.max(...on.map(e => box(e).bottom));
    return { out, clipped, wide: document.documentElement.scrollWidth - innerWidth, tall: document.documentElement.scrollHeight - innerHeight, low,
      send: send.checkVisibility() ? [box(send).top, box(send).bottom] : null };
  });
  assert.deepEqual(page_.out, [], `${at}: overlap`);
  assert.deepEqual(page_.clipped, [], `${at}: text is cut off`);
  assert.ok(page_.wide <= 0, `${at}: ${page_.wide} px too wide`);
  if (page_.send) assert.ok(page_.send[0] >= 0 && page_.send[1] <= v.height, `${at}: Send is off the screen`);
  if (full) assert.ok(page_.tall <= 1, `${at}: ${page_.tall} px too tall`);
  if (!full) await v.page.evaluate(() => scrollTo(0, 0));
  else assert.ok(page_.low > v.height * 2 / 3, `${at}: the lower third is empty`);
}
// Send, watch or skip the night, and wait for the next evening.
async function send(v, watch) {
  const { page } = v, before = await page.textContent('#eyebrow'), from = Date.now();
  await page.waitForTimeout(550);
  await press(v, 'send');
  await page.waitForFunction(() => document.body.classList.contains('night'), null, { timeout: 15000 });
  assert.equal(await page.evaluate(() => document.body.classList.contains('night') ? document.querySelectorAll('#jobs button:enabled').length : 0), 0, `${v.name}: jobs can be changed while the night plays`);
  if (watch) {
    const told = new Set();
    let mid = false;
    while (await page.evaluate(() => document.body.classList.contains('night'))) {
      const line = await page.evaluate(() => { const c = document.getElementById('caption'); return c.hidden ? '' : c.textContent; });
      if (line) told.add(line);
      if (told.size === 2 && !mid) { mid = true; await shot(v, 'night'); }
      assert.ok(Date.now() - from < 60000, `${v.name}: the night never ends`);
      await page.waitForTimeout(60);
    }
    assert.ok(told.size >= 3, `${v.name}: the night told ${told.size} lines`);
  } else { await page.waitForTimeout(450); await press(v, 'send').catch(() => {}); }
  await page.waitForFunction(old => !document.body.classList.contains('night') && document.getElementById('eyebrow').textContent !== old, before, { timeout: 30000 });
  await page.waitForTimeout(80);
}

const won = (() => { let s = start({ level: 1, seed: 1 }); while (!s.outcome) s = play(s, choose(s, 'careful')); return s; })();
assert.equal(won.outcome, 'won', 'the ride needs a won line');
const profile = more => JSON.stringify({ ...JSON.parse(OLD), current: null, ...more });

try {
  for (const kind of ['3d', 'flat']) for (const [width, height] of [[390, 844], [360, 660], [1440, 813]]) {
    if (only && only !== `${width}x${height}`) continue;
    let v = await open(kind, width, height);
    const { page } = v;
    await sound(v, 'menu'); await shot(v, 'menu');
    await press(v, 'how'); assert.ok(await visible(page, 'shutHelp'), 'How it works opens'); await press(v, 'shutHelp');
    await press(v, 'play');
    // Night 1: nothing to decide.
    await page.waitForTimeout(200); await sound(v, 'night 1'); await shot(v, 'n1');
    assert.equal(await page.locator('#jobs button:visible, #deal button:visible, #shop button:visible').count(), 0, 'night 1 has only Send');
    assert.match(await page.textContent('#teach'), /straight from another job/);
    await send(v, true);
    // Night 2: the first no.
    await sound(v, 'night 2'); await shot(v, 'n2');
    assert.match(await page.textContent('#dawn'), /Night 1/);
    assert.match(await page.textContent('#teach'), /says no/);
    assert.equal(await page.locator('#jobs button:visible, #shop button:visible').count(), 0, 'night 2 adds only offers');
    await press(v, 'deal-rest'); await sound(v, 'night 2 with a promise');
    await send(v, false);
    // Night 3: payday and jobs.
    await sound(v, 'night 3'); await shot(v, 'n3');
    assert.match(await page.textContent('#teach'), /payday/i);
    assert.ok(await visible(page, 'job-haul') && !await visible(page, 'fire'), 'night 3 adds jobs');
    assert.equal(await page.locator('#job-bridge, #job-tunnel, #job-shore').count(), 0, 'no bridge or tunnel work on a line without them');
    await send(v, false);
    await sound(v, 'night 4', height > 700); await shot(v, 'n4');
    assert.ok(await visible(page, 'fire') && await visible(page, 'buy-rails'), 'night 4 has every tool');
    assert.deepEqual(v.errors, []);
    await v.context.close();

    // A save from before this version goes on, under its own rules.
    v = await open(kind, width, height, { stored: OLD });
    await press(v, 'resume'); await v.page.waitForTimeout(200);
    await sound(v, 'old save', height > 700);
    assert.match(await v.page.textContent('#eyebrow'), /NIGHT 2|night 2/i);
    assert.match(await v.page.textContent('#crew1'), /rest due/);
    await send(v, false); await sound(v, 'old save, next night', height > 700);
    assert.equal(replay(JSON.parse(await v.page.evaluate(() => localStorage['nighttrain:works'])).current).night, 2, 'the old save is carried on');
    await v.context.close();

    // A strike and what mends it are on the screen whoever is picked.
    v = await open(kind, width, height, { stored: profile({ taught: 4, unlocked: 5, current: OWED }) });
    await press(v, 'resume'); await v.page.waitForTimeout(200);
    await shot(v, 'strike'); await sound(v, 'strike', height > 700);
    const owed = replay(OWED).crews.flatMap((c, i) => c.owed ? [[i, c.owed]] : []).sort((a, b) => b[1].localeCompare(a[1]));
    assert.deepEqual(owed.map(([, what]) => what), ['rest', 'pay']);
    assert.equal(await v.page.locator('#strike p').count(), 2, 'both debts show');
    await press(v, 'settle-' + owed[1][0]);
    assert.equal(await v.page.getAttribute('#settle-' + owed[1][0], 'aria-pressed'), 'true');
    await v.page.waitForTimeout(100); await sound(v, 'debt paid', height > 700); await shot(v, 'paid');
    await v.context.close();

    // Picking a hurt crew moves nothing under the finger.
    v = await open(kind, width, height, { stored: profile({ taught: 4, unlocked: 5, current: HURT }) });
    await press(v, 'resume'); await v.page.waitForTimeout(200);
    const tops = [], hurtOne = replay(HURT).crews.findIndex(c => c.hurt);
    for (const i of [(hurtOne + 1) % 4, hurtOne]) { await press(v, 'crew' + i); tops.push(await v.page.locator('#crew0').evaluate(b => Math.round(b.getBoundingClientRect().top))); }
    assert.ok(Math.abs(tops[0] - tops[1]) <= 2, `${v.name}: the crew cards moved from ${tops[0]} to ${tops[1]}`);
    await v.page.keyboard.press('t');
    assert.equal(await v.page.getAttribute('#job-camp', 'aria-pressed'), 'true', 'a key cannot send a hurt crew to work');
    await shot(v, 'hurt'); await v.context.close();

    // A wet bridge keeps everybody in: the page says what would change that.
    v = await open(kind, width, height, { stored: profile({ taught: 4, unlocked: 5, current: WET }) });
    await press(v, 'resume'); await v.page.waitForTimeout(200);
    assert.match(await v.page.textContent('#effect'), /lamps/i);
    await shot(v, 'wet'); await v.context.close();

    // The ride tells the line as it was.
    v = await open(kind, width, height, { stored: profile({ unlocked: 2, won: save(won), last: save(won) }) });
    await press(v, 'rideMenu');
    const tale = moments(save(won)).filter(Boolean).map(m => m.text);
    assert.deepEqual(await v.page.locator('#moments li').allTextContents(), tale);
    await v.page.waitForFunction(() => !document.getElementById('caption').hidden, null, { timeout: 30000 });
    assert.ok(tale.includes(await v.page.textContent('#caption')));
    await v.page.waitForTimeout(2500); await sound(v, 'ride', false); await shot(v, 'ride');
    await v.context.close();
    console.log(`${v.name} ok`);
  }
  if (!only) {
    // Without ?picture, a browser that draws 3D slowly gets the flat valley by itself.
    {
      const v = await open('slow', 390, 844);
      assert.equal(await v.page.evaluate(() => document.body.dataset.picture), '3d', 'it starts in 3D');
      await v.page.waitForFunction(() => document.body.dataset.picture === 'flat', null, { timeout: 15000 });
      console.log(`slow 3D goes flat after ${await v.page.evaluate(() => (performance.now() / 1000).toFixed(1))} s`);
      await v.context.close();
    }
    // Reduced motion: Send goes straight to the result. Keys: a number picks, Enter sends.
    const v = await open('flat', 1440, 813, { still: true, search: '&keys=1' });
    await v.page.click('#play');
    assert.ok(await v.page.locator('.kit-keys.on').isVisible(), 'the key line shows with ?keys=1');
    await v.page.click('#crew0'); await v.page.keyboard.press('4');
    assert.equal(await v.page.getAttribute('#crew3', 'aria-pressed'), 'true');
    await v.page.keyboard.press('Enter');
    assert.match(await v.page.textContent('#eyebrow'), /night 2/i, 'no wait for the night');
    await sound(v, 'reduced motion'); await v.context.close();
    for (const kind of ['3d', 'flat']) {
      const a = await open(kind, 390, 844, { search: '&auto=1' });
      await a.page.waitForFunction(() => document.body.dataset.auto, null, { timeout: 120000 }).catch(() => assert.fail(`auto did not finish: ${a.errors}`));
      assert.equal(await a.page.evaluate(() => document.body.dataset.auto), 'won', 'auto wins the first line');
      await sound(a, 'auto end', false); await a.context.close();
    }
    console.log('reduced motion, keys and auto ok');
  }
  console.log('page ok');
} finally { await browser.close(); server.close(); }
