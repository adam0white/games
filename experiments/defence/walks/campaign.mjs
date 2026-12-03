// A walk through the real page with real touch events: the first minute, the cards, both end cards, the three places,
// the map, the marrow, the field guide, and a round 2 save that continues. Not run in CI.
//   PLAYWRIGHT=<folder with playwright in node_modules> VW=390 VH=844 [LOC=tr-TR] node campaign.mjs <path to experiments> <shots dir> <tag>
// Prints one JSON result and an `errors [...]` line; exits 1 when a step did not do what it should. One walk at a time.
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, normalize } from 'node:path'; import { createRequire } from 'node:module';
const root = process.argv[2], out = process.argv[3], tag = process.argv[4] ?? 'a';
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml' };
const server = createServer(async (req, res) => { let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[p.split('.').pop()] ?? 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); } });
await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(process.env.PLAYWRIGHT + '/x.js'); const { chromium } = require('playwright');
const browser = await chromium.launch();
const VW = +(process.env.VW || 390), VH = +(process.env.VH || 844);
const res = {}, bad = [], errs = [];
const must = (ok, what) => { if (!ok) bad.push(what); return ok; };
try {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, hasTouch: true, locale: process.env.LOC ?? 'en-US' });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/404|ERR_/.test(m.text())) errs.push(m.text()); });
  await page.route('**/lab/**', r => r.fulfill({ status: 204, body: '' }));
  const cdp = await ctx.newCDPSession(page);
  const st = () => page.evaluate(() => window.defenceState()); const shot = n => page.screenshot({ path: `${out}/${tag}-${n}.png` });
  const wait = ms => page.waitForTimeout(ms);
  const menu = () => page.waitForFunction(() => window.defenceState?.()?.screen === 'menu', null, { timeout: 30000 });
  const tap = (x, y) => page.touchscreen.tap(x, y);
  const hold = async (x, y, ms, during) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await wait(ms); await during?.(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const centre = async sel => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const adv = (bot, secs) => page.evaluate(([b, n]) => window.defenceAdvance(b, n), [bot, secs]);
  const text = sel => page.$eval(sel, e => (e.hidden || getComputedStyle(e).display === 'none' ? null : e.innerText.replace(/\n+/g, ' | ')));
  const fits = async () => page.evaluate(() => ({ scroll: document.scrollingElement.scrollHeight > innerHeight + 1 || document.scrollingElement.scrollWidth > innerWidth + 1, card: (() => { const c = document.getElementById('card'); if (!c || c.hidden) return null; const r = c.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), inside: r.x >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight }; })() }));
  const fresh = async () => { await page.goto(`${base}/defence/?test`); await page.evaluate(() => localStorage.clear()); await page.reload(); await menu(); await wait(500); };

  // 1. the first minute
  await fresh(); await shot('01-menu'); res.version = await text('#version');
  await page.tap('#play'); await wait(900);
  let s = await st(); must(s.screen === 'play' && s.site === 'gut' && s.wave === 0, 'a fresh Play did not land in the gut');
  res.story1 = s.card?.text; await shot('02-first-seconds'); res.fit0 = await fits(); must(!res.fit0.scroll, 'the play screen scrolls');
  const spot = s.niches[5]; await tap(spot.x, spot.y); await wait(350); s = await st(); must(s.sel === 5, 'a tap on a spot did not select it');
  await shot('03-spot-chosen');
  await page.tap('#p_rush'); await wait(350); s = await st(); must(s.pending?.kind === 'rush' && s.pools[5] === null, 'the first tap on a kind did not preview it');
  res.preview = s.card; res.vs = await text('#cardVs'); await shot('04-preview-rush'); res.fit1 = await fits(); must(res.fit1.card?.inside, 'the card runs off the screen');
  await page.tap('#p_eat'); await wait(250); await shot('05-preview-eat');
  await page.tap('#p_eat'); await wait(350); s = await st(); must(s.pools[5]?.kind === 'eat' && s.pending === null, 'the second tap did not place the pool');
  await wait(2500); s = await st(); res.story2 = s.card?.text; await shot('06-placed-wave-preview');
  // 0.3.2: the card never lies over the wave chips, with a spot's panel open too
  const clear = async name => { const q = await st(), f = await fits(); if (q.chipsTop !== null && f.card) must(f.card.y + f.card.h <= q.chipsTop + 1, `${name}: the card (bottom ${f.card.y + f.card.h}) covers the wave chips (top ${q.chipsTop})`); return q.chipsTop !== null && !!f.card; };
  res.chipsClear = await clear('after the first pool'); await tap(s.niches[4].x, s.niches[4].y); await wait(350); res.chipsClearPanel = await clear('with a spot chosen'); await shot('06b-panel-and-chips');
  // a tap on open ground with a card asked for only closes it; the next one moves the ring
  { const h0 = s.things.hosts[0]; await tap(s.niches[4].x, s.niches[4].y); await wait(250); must((await st()).sel === null, 'a second tap on a spot did not close its panel'); await hold(h0.x, h0.y, 650); await wait(200); const a0 = await st(); const gx = s.view.ox + 120 * s.view.s, gy = s.view.oy + 470 * s.view.s;
    if (a0.inspect) { await tap(gx, gy); await wait(250); const a1 = await st(); must(a1.inspect === null && a1.rest.x === a0.rest.x && a1.rest.y === a0.rest.y, 'a tap that closed a card moved the collector'); await tap(gx, gy); await wait(250); const a2 = await st(); must(a2.rest.x !== a0.rest.x || a2.rest.y !== a0.rest.y, 'a tap on open ground did not move the collector'); res.closeThenMove = true; await shot('06c-ring-moving'); } }
  // hold on a tissue cell, then on a gap: the card answers, the collector's order stands
  const host = s.things.hosts[0]; await hold(host.x, host.y, 650, async () => { res.inspectHost = (await st()).inspect; res.hostCard = (await st()).card?.text; await shot('07-hold-tissue'); });
  must(res.inspectHost === 'host', 'holding a tissue cell did not explain it');
  await wait(300); const gapY = s.view.oy + 46 * s.view.s, gapX = s.view.ox + 180 * s.view.s;
  await hold(gapX - 60 * s.view.s, gapY, 650, async () => { res.inspectGap = (await st()).inspect; res.gapCard = await text('#card'); await shot('08-hold-gap'); });
  // a drag steers the collector and asks nothing
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: VW / 2, y: s.view.oy + 300 * s.view.s }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: VW / 2 + 40, y: s.view.oy + 330 * s.view.s }] }); await wait(700);
  res.dragInspect = (await st()).inspect; await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); must(res.dragInspect === null, 'a drag asked what was there');
  // the wave arrives on its own clock
  await page.waitForFunction(() => window.defenceState().foes > 0, null, { timeout: 30000 }); await wait(1500); await shot('09-wave-1');
  s = await st(); const foe = s.things.foes[0]; if (foe) { await hold(foe.x, foe.y, 600, async () => { res.inspectFoe = (await st()).inspect; await shot('10-hold-foe'); }); }
  // 2. growing and the signal
  s = await adv('sensible', 95); await wait(400); const grown = s.pools.findIndex(p => p && p.lv < 2), g = s.niches[grown];
  await tap(g.x, g.y); await wait(350); res.growCard = (await st()).card; await shot('11-grow-card');
  s = await adv('sensible', 60); await wait(300); s = await st();
  if (s.sel === null) { const n = s.pools.findIndex(Boolean); await tap(s.niches[n].x, s.niches[n].y); await wait(300); }
  res.signalShown = await page.$eval('#p_signal', e => !e.hidden);
  if (res.signalShown) { const [sx, sy] = await centre('#p_signal'); const z0 = (await st()).zones; res.signalLabel = await text('#p_signal'); await hold(sx, sy, 380, async () => { res.signalCard = (await st()).card?.text; await shot('12-signal-held'); }); await wait(200); must((await st()).zones === z0, 'letting go early still signalled'); res.shortTap = await text('#toast'); must(!!res.shortTap, 'a short tap on Signal said nothing'); await shot('12b-short-tap'); await hold(sx, sy, 1000); await wait(200); res.signalled = (await st()).zones > z0; await shot('13-signal-burning'); must(res.signalled, 'a full hold did not signal'); }
  // 3. pause, and the menu with a run waiting
  await page.tap('#pause'); await wait(400); await shot('14-paused'); must(await page.$eval('#card', e => e.hidden) && await page.$eval('#toast', e => e.hidden), 'a card or a toast lies over the pause screen'); await page.tap('#toMenu'); await wait(500); await shot('15-menu-run-waiting'); res.menuWaiting = await text('#play');
  // 3b. a taken cell: the count to scarring is on the board and on its card
  await fresh(); await page.tap('#play'); await wait(400); s = await adv('tapone', 60); for (let i = 0; i < 90 && s.screen === 'play' && !s.things.hosts.some(h => h.inf === 1 || h.inf === 2); i++) s = await adv('tapone', 3);
  { const h = s.things.hosts.find(h => h.inf === 1 || h.inf === 2); must(!!h, 'no cell was taken with nobody defending'); if (h) { await tap(h.x, h.y); await wait(300); res.takenCard = (await st()).card; await shot('15b-taken-cell'); must(/\d/.test(res.takenCard?.more ?? ''), 'the card of a taken cell gives no time'); } }
  // 4. the spread player on the gut: the end card says why
  await fresh(); await page.tap('#play'); await wait(400); s = await adv('spread', 900); await wait(1200); s = await st();
  res.spread = { result: s.result && { lost: s.result.lost, kept: +s.result.kept.toFixed(2), marks: s.result.marks }, title: await text('#endTitle'), went: await text('#endWent'), advice: await text('#endAdvice'), retry: await text('#endRetry'), next: await text('#endNext') };
  must(s.screen === 'end', 'the spread run did not reach the end card'); await shot('16-end-spread'); res.fitEnd = await fits();
  // 5. a loss, and the second chance
  await fresh(); await page.tap('#play'); await wait(400); s = await adv('idle', 60); await adv('only-mark', 900); await wait(1200); s = await st();
  res.loss = { screen: s.screen, lost: s.result?.lost, wave: s.wave, advice: await text('#endAdvice'), retry: await text('#endRetry'), note: await text('#retryNote') }; await shot('17-end-lost');
  if (res.loss.retry) { await page.tap('#endRetry'); await wait(700); s = await st(); res.second = { screen: s.screen, retries: s.retries, phase: s.phase, wave: s.wave }; must(s.screen === 'play' && s.retries === 1, 'the second chance did not start'); await shot('18-second-chance'); }
  // 6. the careful player: three places, the map, the marrow, the guide
  await fresh(); await page.tap('#play'); await wait(400); await adv('sensible', 900); await wait(1500); s = await st();
  res.gut = { marks: s.result?.marks, story: await text('#endStory'), marksText: await text('#endMarks'), next: await text('#endNext') }; must(s.result?.won, 'the careful plan did not hold the gut'); await shot('19-end-won-gut');
  res.marrowOnWin = await page.evaluate(() => { const b = document.getElementById('endMarrow'), n = document.getElementById('endNext'); const r = b.getBoundingClientRect(), q = n.getBoundingClientRect(); return { shown: !b.hidden, inView: r.bottom <= innerHeight && r.top >= 0, nextInView: q.bottom <= innerHeight && q.top >= 0 }; }); must(res.marrowOnWin.shown && res.marrowOnWin.inView && res.marrowOnWin.nextInView, 'the first win card does not show Next and the marrow button without scrolling');
  await page.tap('#endNext'); await wait(900); s = await st(); must(s.screen === 'play' && s.site === 'airway', 'Next did not open the airway'); res.airwayStart = { prot: s.prot, card: s.card?.text }; await shot('20-airway-start');
  s = await adv('sensible', 120); await wait(300); const one = s.pools.findIndex(p => p && p.lv === 1);
  if (one >= 0) { await tap(s.niches[one].x, s.niches[one].y); await wait(350); res.branchCard = (await st()).card; await shot('21-airway-two-growths'); if (await page.$eval('#p_growb', e => !e.hidden)) { await page.tap('#p_growb'); await wait(300); res.branchPreview = (await st()).pending; await shot('22-airway-branch-preview'); await tap(s.niches[one].x, s.niches[one].y); } }
  await wait(200); await adv('sensible', 30); await wait(400); await shot('23-airway-mid');
  await adv('sensible', 900); await wait(1500); s = await st(); res.airway = { won: s.result?.won, marks: s.result?.marks }; await shot('24-end-airway');
  if (s.result?.won) { await page.tap('#endNext'); await wait(900); s = await st(); must(s.site === 'skin', 'Next did not open the knee'); await shot('25-knee-start'); await adv('clean', 200); await wait(500); await shot('26-knee-mid'); await adv('clean', 900); await wait(1500); s = await st(); res.skin = { won: s.result?.won, marks: s.result?.marks, next: await text('#endNext') }; await shot('27-end-knee'); }
  await page.tap('#endMap'); await wait(700); s = await st(); res.map = { screen: s.screen, held: s.held, marks: s.marks, count: await text('#mapCount'), card: await text('#siteCard'), next: await text('#siteList p') }; await shot('28-map'); res.fitMap = await fits();
  const whole = sel => page.$eval(sel, e => e.scrollHeight <= e.clientHeight + 2); res.mapWhole = await whole('#map > div'); must(res.mapWhole, 'the places page of the map is cut off');
  await page.tap('#tabMarrow'); await wait(300); res.marrowWhole = await whole('#map > div'); must(res.marrowWhole, 'the marrow page is cut off');
  const trait = await page.$('#traits button:not([disabled])'); if (trait) { await trait.tap(); await wait(300); res.traits = (await st()).traits; await shot('29-marrow-chosen'); must(res.traits.length === 1, 'a trait was not chosen'); }
  
  await page.tap('#mapBack'); await wait(400); await page.tap('#guideButton'); await wait(500); res.guide = { count: await text('#guideCount'), seen: (await st()).seen, whole: [] }; for (const g of ['cells', 'body', 'foes', 'places']) { await page.tap('#gt_' + g); await wait(250); res.guide.whole.push(await whole('#guide > div')); await shot('31-guide-' + g); } must(res.guide.whole.every(Boolean), 'a field guide page is cut off'); await page.tap('#guideBack'); await wait(300); await shot('32-menu-after');
  await page.reload(); await menu(); s = await st(); res.kept = { held: s.held, marks: s.marks, traits: s.traits }; must(s.held.length === res.map.held.length, 'the campaign did not survive a reload');
  // 7. a round 2 save continues
  const lock = JSON.parse(await readFile(join(root, 'defence/fixtures/round2-lock.json'), 'utf8')), old = lock.saves[0].save;
  await page.evaluate(v => { localStorage.clear(); localStorage.setItem('defence:run:v1', JSON.stringify(v)); }, old); await page.reload(); await menu(); await wait(300); await shot('33-menu-old-save');
  await page.tap('#play'); await wait(600); s = await st(); res.old = { classic: s.classic, site: s.site, waves: s.waves, tickAhead: s.tick - old.tick, wave: s.wave };
  must(s.screen === 'play' && s.classic && s.tick >= old.tick && s.tick - old.tick < 60, 'the round 2 save did not continue where it stopped'); await shot('34-old-save-playing');
  res.oldKeyUntouched = await page.evaluate(v => localStorage.getItem('defence:run:v1') === JSON.stringify(v), old); must(res.oldKeyUntouched, 'the round 2 key was rewritten');
} catch (e) { bad.push('walk threw: ' + String(e).slice(0, 300)); }
await browser.close(); server.close();
console.log(JSON.stringify(res, null, 1)); console.log('errors', JSON.stringify(errs)); console.log('failed', JSON.stringify(bad));
process.exit(bad.length || errs.length ? 1 : 0);
