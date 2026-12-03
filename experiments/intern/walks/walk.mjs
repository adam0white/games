// A walk through the real page in a headless phone browser, with real touch events:
//   PLAYWRIGHT=$HOME/code/human-framework timeout 600 node experiments/intern/walks/walk.mjs [--quick] [--company] [--out=FOLDER]
// It plays the first chapter by hand (lessons, a miss, coaching, the solo), buys a hand, then opens saved positions
// from the scripted player for the town, the late chapters and the ending. Screenshots go to a temp folder that is
// printed at the end; every screen also reports how far the page overflows its window (0 is no scroll).
// --quick skips the hand-played chapter. --company walks only the Company (chapter 4). --out=FOLDER keeps the
// screenshots there instead of a temp folder.
import { createServer } from 'node:http';
import { readFile, mkdtemp, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { play } from '../bots.mjs';
import * as rules from '../sim.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const quick = process.argv.includes('--quick'), onlyCompany = process.argv.includes('--company');
const asked = process.argv.find(arg => arg.startsWith('--out='))?.slice(6);
const need = createRequire(pathToFileURL(join(process.env.PLAYWRIGHT || process.cwd(), 'package.json')));
const { webkit, chromium } = need('playwright');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(root, '.' + path);
    if (!file.startsWith(root)) throw new Error('outside');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
const out = asked ? resolve(asked) : await mkdtemp(join(tmpdir(), 'intern-walk-'));
if (asked) await mkdir(out, { recursive: true });
const sleep = ms => new Promise(done => setTimeout(done, ms));
const report = [];

async function shot(page, name) {
  await sleep(350);
  const over = await page.evaluate(() => Math.max(0, document.documentElement.scrollHeight - innerHeight));
  const wide = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth));
  await page.screenshot({ path: join(out, name + '.png') });
  report.push({ name, overflow: over, sideways: wide });
}
const game = page => page.evaluate(() => window.internState());
async function until(page, test, what, ms = 40000) {
  const end = Date.now() + ms;
  for (;;) {
    if (await page.evaluate(test)) return;
    if (Date.now() > end) throw new Error('walk: timed out waiting for ' + what);
    await sleep(120);
  }
}
const gaugeOf = state => (state.co && !state.late ? state.co.at.gauge : state.bench.gauge);
// Set the gauge with touches on the track, the way a thumb does, until it reads `want`.
async function setGauge(page, want) {
  for (let tries = 0; tries < 12; tries++) {
    const now = gaugeOf((await game(page)).state);
    if (now === want) return;
    const box = await page.locator('#gauge').boundingBox();
    const x = box.x + 11 + (box.width - 22) * want / 100 + (tries > 3 ? (want - now) * .8 : 0);
    await page.touchscreen.tap(x, box.y + box.height / 2);
    await sleep(60);
    const after = gaugeOf((await game(page)).state);
    if (Math.abs(after - want) <= 3 && after !== want) {
      await page.locator('#gauge').focus();
      for (let i = 0; i < Math.abs(want - after); i++) await page.keyboard.press(want > after ? 'ArrowRight' : 'ArrowLeft');
    }
  }
  assert.equal(gaugeOf((await game(page)).state), want, 'walk: the gauge could not be set by touch');
}
// The page drops a tap on a button drawn under the finger in the last 300 ms; the walk taps again as a person would.
const dropped = page => page.evaluate(() => { const g = window.internState?.(); return g ? g.slips + g.fresh : 0; });
const tap = async (page, id) => {
  const before = await dropped(page);
  await page.locator('#' + id).tap();
  if (await dropped(page) === before) return;
  await page.waitForTimeout(350);
  await page.locator('#' + id).tap();
};

async function firstChapter(page, tag) {
  await page.goto(`${base}/intern/?lang=en&labRunSource=agent`);
  await page.evaluate(() => localStorage.clear());   // a fresh run: the Company's positions were opened first
  await page.goto(`${base}/intern/?lang=en&labRunSource=agent`);
  await page.waitForSelector('#play');
  await shot(page, tag + '-00-menu');
  await tap(page, 'play');
  await page.waitForSelector('#open');
  await shot(page, tag + '-01-bench-closed');
  await tap(page, 'open');
  await shot(page, tag + '-02-bench-open');
  // A test with nothing moved: a visible miss that earns nothing.
  await tap(page, 'test');
  let g = await game(page);
  assert.equal(g.state.hand.n, 0, 'walk: an untouched test earned a repair');
  assert.equal(g.state.bench.failed, true, 'walk: an untouched test was not a miss');
  await shot(page, tag + '-03-bench-miss');
  const started = Date.now();
  for (let lesson = 0; lesson < 4; lesson++) {
    g = await game(page);
    if (g.state.bench.phase === 'lit') { await tap(page, 'next'); await until(page, () => window.internState().state.bench.phase === 'open', 'the next unit to open'); }   // one tap: put away, next one open
    g = await game(page);
    if (g.state.bench.phase === 'closed') await tap(page, 'open');
    g = await game(page);
    await setGauge(page, g.state.bench.target + (lesson === 1 ? 4 : 0));
    await until(page, () => !document.getElementById('test').disabled, 'the test button');
    await tap(page, 'test');
    if (lesson === 0) await shot(page, tag + '-04-bench-holds');
    await until(page, () => window.internState().state.bench.phase === 'lit', 'the unit to hold');
  }
  console.log('four lessons by touch took', Math.round((Date.now() - started) / 1000), 's of real time');
  await shot(page, tag + '-05-ready-to-coach');
  await tap(page, 'handoff');
  await shot(page, tag + '-06-mina-tries');
  await until(page, () => window.internState().state.bench.phase === 'open', 'Mina to ask');
  await shot(page, tag + '-07-mina-asks');
  g = await game(page);
  await setGauge(page, g.state.bench.target);
  await tap(page, 'test');
  await until(page, () => window.internState().state.coach?.unit === 1 && window.internState().state.bench.phase === 'open', 'her second try');
  await shot(page, tag + '-08-mina-asks-again');
  await tap(page, 'test');                       // let it stand
  await until(page, () => window.internState().state.coachDone, 'coaching to end');
  await shot(page, tag + '-09-ready-for-solo');
  await tap(page, 'handoff');
  await shot(page, tag + '-10-solo');
  await until(page, () => window.internState().state.stage === 1, 'the solo to finish');
  console.log('first handoff by touch at', Math.round((await game(page)).state.t / 1000), 's of game time');
  await sleep(3500);
  await shot(page, tag + '-11-street');
  await tap(page, 'tab-shop');
  await shot(page, tag + '-12-shop');
  await until(page, () => !document.getElementById('buy-hands-0').disabled, 'coins for a hand', 60000);
  await tap(page, 'buy-hands-0');
  await tap(page, 'tab-people');
  await shot(page, tag + '-13-people');
  await tap(page, 'tab-bench');
  await shot(page, tag + '-14-bench-tab');
  // A flagged place may already wait: the bench tab then opened it, and the walk puts it right.
  if ((await game(page)).state.bench.phase === 'open') {
    g = await game(page);
    await setGauge(page, g.state.bench.target + g.state.bench.spring);
    await tap(page, 'test');
    await until(page, () => window.internState().state.bench.phase !== 'hold', 'the unit to hold');
  }
  await tap(page, 'tab-work');
  await until(page, () => window.internState().view.piled > 0, 'a flagged place', 90000);
  await shot(page, tag + '-15-flagged');
  await tap(page, 'goBench');                    // opens the waiting unit by itself
  await until(page, () => window.internState().tab === 'bench' && window.internState().state.bench.phase === 'open', 'the waiting unit to open');
  await shot(page, tag + '-16-springy');
}

// The Company by hand: pull a sample, read it, see what one reading is worth, read two more, reset the workshop.
async function companyByHand(page, tag) {
  const shop = (await game(page)).view.co.suggest.shop;
  // "Pull a sample from workshop N" in the strip; a phone on its side has no strip suggestion, so the row's own button.
  await tap(page, await page.locator('#suggest').isVisible() ? 'suggest' : 'co-pull-' + shop);
  await shot(page, tag + '-company-1-pulled');
  await tap(page, 'tab-bench');
  await until(page, () => Boolean(window.internState().state.co.at), 'the sample on the gauge');
  await shot(page, tag + '-company-2-sample');
  for (let n = 1; n <= 3; n++) {
    await setGauge(page, 50 + (await game(page)).state.co.at.off);
    await tap(page, 'coRead');
    await page.waitForSelector('#coLeave');
    await shot(page, `${tag}-company-3-read-${n}`);
    if (n < 3) { await tap(page, 'coMore'); await until(page, () => Boolean(window.internState().state.co.at), 'the next sample'); }
  }
  // A reset when the readings ask for one (it keeps the player at the bench); otherwise the workshop is left alone.
  if (await page.locator('#coSet').isEnabled()) {
    await tap(page, 'coSet');
    await until(page, () => window.internState().state.co.sets > 0, 'the reset');
    assert.equal((await game(page)).tab, 'bench', 'walk: the reset moved the player off the bench');
  } else await tap(page, 'coLeave');
  await shot(page, tag + '-company-4-after-bench');
  await tap(page, 'tab-work');
  await sleep(1500);
  await shot(page, tag + '-company-5-line');
}

// A saved position from the scripted player, opened as a returning player would open it.
async function seeded(page, tag, name, state, { ago = 0, lang = 'en', theme = 'lamp', tabs = [] } = {}) {
  await page.goto(`${base}/intern/?lang=${lang}&labRunSource=agent`);
  await page.evaluate(([state, ago, theme]) => {
    localStorage.clear();
    localStorage.setItem('intern:run:v3', JSON.stringify({ state, at: Date.now() - ago, revision: 1, theme }));
    localStorage.setItem('intern:set:theme', theme);
  }, [state, ago, theme]);
  await page.goto(`${base}/intern/?lang=${lang}&labRunSource=agent`);
  await page.waitForSelector('#play');
  await tap(page, 'play');
  if (ago >= 30000) { await page.waitForSelector('#awayDialog[open]'); await shot(page, `${tag}-${name}-away`); await tap(page, 'awayOk'); }
  await shot(page, `${tag}-${name}`);
  for (const id of tabs) { await tap(page, 'tab-' + id); await shot(page, `${tag}-${name}-${id}`); }
}

const positions = {
  benchOpen: rules.act(rules.create(3), 'open'),
  minaAsks: play('sensible', { until: s => Boolean(s.coach) && s.bench.phase === 'open' }).state,
  street: play('sensible', { until: s => s.stage === 1 && s.sites[0].done >= 30 }).state,
  town: play('sensible', { until: s => s.stage === 2 && s.crews.length === 3 }).state,
  townFull: play('sensible', { until: s => s.stage === 2 && s.crews.length === 4 && s.sites[5].done > 20 }).state,
  // The Company: twenty-one seconds after the third handoff (Jo has spoken, nothing pressed), mid-way with readings
  // on the chart, and the goal reached.
  company: rules.advance(play('sensible', { until: s => s.stage === 3 }).state, 21),
  companyMid: play('sensible', { until: s => s.stage === 3 && s.co.changes === 1 && s.co.shops.filter(shop => shop.reads.length >= 3).length >= 2 && !s.co.at }).state,
  companySign: play('sensible', { until: s => s.stage === 3 && !s.co.at && rules.view(s).co.shops.some(shop => shop.sign) }).state,
  companyDone: play('sensible', { until: s => s.stage === 3 && rules.canHandoff(s) }).state,
  // The account on the table (the first press of the handoff), a door check that keeps a workshop failing, and the
  // line with nothing required (the card offers the optional routine sample).
  companyAccount: rules.act(play('sensible', { until: s => s.stage === 3 && rules.canHandoff(s) }).state, 'handoff'),
  companyDoor: rules.advance(rules.act(play('sensible', { until: s => s.stage === 3 && s.co.changes === 1 && !s.co.at && !s.co.tray.length }).state, 'band', 0, 4), 60),
  companyCalm: play('sensible', { until: s => s.stage === 3 && s.co.changes === 1 && Boolean(rules.view(s).co.suggest.optional) }).state,
  // The count met and one workshop knocked off its mark: Ravi waits (its next 40 take about four minutes).
  companyWaiting: (() => { const s = structuredClone(play('sensible', { until: s => s.stage === 3 && rules.canHandoff(s) }).state); s.co.shops[1].centre = 15000; return rules.advance(s, 240); })(),
  late: play('sensible', { until: s => s.stage === 4 && s.late.order }).state,
  almost: play('sensible', { until: s => s.stage === 6 && s.late.worlds === 2 && s.late.order && rules.view(s).late.eta < 3 }).state,
};

const sizes = [
  { tag: 'p390', browser: webkit, context: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, full: true },
  { tag: 'p664', browser: webkit, context: { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, full: false },   // a phone with the browser's bars showing
  { tag: 'p802', browser: webkit, context: { viewport: { width: 390, height: 802 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, full: false },   // just above the short-phone rules
  { tag: 'd1280', browser: chromium, context: { viewport: { width: 1280, height: 720 }, hasTouch: true }, full: false },
  { tag: 'p320', browser: webkit, context: { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, full: false },
  { tag: 'l568', browser: webkit, context: { viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, full: false },
  { tag: 't768', browser: webkit, context: { viewport: { width: 768, height: 1024 }, hasTouch: true }, full: false },
];
let failed = null;
try {
  for (const size of sizes) {
    const browser = await size.browser.launch();
    const context = await browser.newContext(size.context);
    const page = await context.newPage();
    page.on('pageerror', error => { failed = failed ?? new Error(`${size.tag}: page error: ${error.message}`); });
    await page.route('**/*', route => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
    await seeded(page, size.tag, 'company', positions.company, {});
    await companyByHand(page, size.tag);
    await seeded(page, size.tag, 'company-mid', positions.companyMid, { tabs: ['bench', 'people'] });
    await seeded(page, size.tag, 'company-sign', positions.companySign, { tabs: ['bench'] });
    await seeded(page, size.tag, 'company-mid-tr-kitchen', positions.companyMid, { lang: 'tr', theme: 'kitchen', tabs: ['people'] });
    await seeded(page, size.tag, 'company-done-garden', positions.companyDone, { theme: 'garden' });
    await seeded(page, size.tag, 'company-waiting', positions.companyWaiting, { tabs: ['bench'] });
    await seeded(page, size.tag, 'company-waiting-tr', positions.companyWaiting, { lang: 'tr' });
    await seeded(page, size.tag, 'company-account', positions.companyAccount, {});
    await seeded(page, size.tag, 'company-account-tr', positions.companyAccount, { lang: 'tr' });
    await seeded(page, size.tag, 'company-door', positions.companyDoor, { tabs: ['bench'] });
    await seeded(page, size.tag, 'company-door-tr', positions.companyDoor, { lang: 'tr' });
    await seeded(page, size.tag, 'company-calm', positions.companyCalm, {});
    if (onlyCompany) { await browser.close(); if (failed) break; continue; }
    if (size.full && !quick) await firstChapter(page, size.tag);
    await seeded(page, size.tag, 'bench-open', positions.benchOpen);
    await seeded(page, size.tag, 'mina-asks', positions.minaAsks);
    await seeded(page, size.tag, 'street', positions.street, { tabs: ['shop', 'people', 'bench'] });
    await seeded(page, size.tag, 'town', positions.town, { tabs: ['shop', 'people', 'bench'] });
    await seeded(page, size.tag, 'town-tr-garden', positions.townFull, { lang: 'tr', theme: 'garden', tabs: ['shop', 'people'] });
    await seeded(page, size.tag, 'street-kitchen-away', positions.street, { ago: 95000, theme: 'kitchen' });
    await seeded(page, size.tag, 'late', positions.late, { tabs: ['bench', 'people'] });
    // The ledger a late chapter shows: the Company's row carries the account earned on the line.
    await tap(page, 'chain'); await shot(page, size.tag + '-late-ledger');
    if (size.tag === 'p390' || size.tag === 'd1280') {
      await seeded(page, size.tag, 'ending', positions.almost, {});
      await until(page, () => window.internState().screen === 'finish', 'the ending', 30000);
      await shot(page, size.tag + '-ending-finish');
    }
    await browser.close();
    if (failed) break;
  }
} catch (error) { failed = failed ?? error; }
server.close();
console.table(report);
console.log('screenshots:', out);
if (failed) { console.error(failed); process.exit(1); }
