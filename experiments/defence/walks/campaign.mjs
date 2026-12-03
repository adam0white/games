// A walk through the real page with real touch events: the first minute, the cards, both end cards, the three places,
// the map, the marrow, the field guide, a round 2 save that continues, and (0.3.3) the opening card, the guided
// signal, change and sell, the guide from the pause card and the airway's loss card. Not run in CI.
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
  const beside = (a, b) => page.evaluate(([a, b]) => { const r = document.querySelector(a).getBoundingClientRect(), q = document.querySelector(b).getBoundingClientRect(); return { right: Math.round(r.right), left: Math.round(q.left), clear: r.width > 0 && (r.right <= q.left + 0.5 || r.bottom <= q.top || r.top >= q.bottom) }; }, [a, b]);
  // the legends under the top bar's numbers: none lies on the next, none leaves the screen (0.3.3 fix: the tissue legend also counts what signals burned)
  const caps = () => page.evaluate(() => { const pz = document.getElementById('pause').getBoundingClientRect(), all = [...document.querySelectorAll('#hud .stat small')].filter(e => !e.hidden && e.getBoundingClientRect().width > 0).map(e => e.getBoundingClientRect()); return { tissue: document.getElementById('capTissue').innerText, wave: document.getElementById('capWave').innerText, clear: all.every((b, i) => b.left >= -0.5 && b.right <= innerWidth + 0.5 && (i === 0 || all[i - 1].right <= b.left + 1) && (b.right <= pz.left + 0.5 || b.bottom <= pz.top || b.top >= pz.bottom)) }; });
  const fresh = async () => { await page.goto(`${base}/defence/?test`); await page.evaluate(() => localStorage.clear()); await page.reload(); await menu(); await wait(500); };

  // 1. the first minute
  await fresh(); await shot('01-menu'); res.version = await text('#version');
  await page.tap('#play'); await wait(900);
  let s = await st(); must(s.screen === 'play' && s.site === 'gut' && s.wave === 0, 'a fresh Play did not land in the gut');
  res.story1 = s.card?.text; await shot('02-first-seconds'); res.fit0 = await fits(); must(!res.fit0.scroll, 'the play screen scrolls');
  const spot = s.niches[5]; await tap(spot.x, spot.y); await wait(350); s = await st(); must(s.sel === 5, 'a tap on a spot did not select it');
  await shot('03-spot-chosen');
  res.rushGut = Math.round((await centre('#p_rush'))[0]); await page.tap('#p_rush'); await wait(350); s = await st(); must(s.pending?.kind === 'rush' && s.pools[5] === null, 'the first tap on a kind did not preview it');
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
  await wait(200); await adv('sensible', 30); await wait(400); await shot('23-airway-mid'); res.hudAirway = await beside('.memBox', '#pause'); must(res.hudAirway.clear, 'KNOWN runs under the pause button on the airway');
  await adv('sensible', 900); await wait(1500); s = await st(); res.airway = { won: s.result?.won, marks: s.result?.marks }; await shot('24-end-airway');
  if (s.result?.won) { await page.tap('#endNext'); await wait(900); s = await st(); must(s.site === 'skin', 'Next did not open the knee'); await wait(10200); s = await st(); res.kneeBrief = await text('#card'); must(s.card?.shut?.length > 0, 'the knee opening card does not say which gaps close'); res.fitKneeBrief = await fits(); must(res.fitKneeBrief.card?.inside && !res.fitKneeBrief.scroll, 'the knee opening card, with the gaps that close, runs off the screen'); await shot('25-knee-start'); { const c = s.niches[0]; await tap(c.x, c.y); await wait(400); res.rushKnee = Math.round((await centre('#p_rush'))[0]); res.helpToast = await text('#toast'); res.barKnee = await page.evaluate(() => [...document.querySelectorAll('#tray .pick')].filter(b => !b.hidden && getComputedStyle(b).visibility !== 'hidden').map(b => b.id)); must(Math.abs(res.rushKnee - res.rushGut) <= 1, 'Rushers sits elsewhere in the build bar on the knee than on the gut'); must(res.barKnee.at(-1) === 'p_help', 'Helper is not the last kind in the knee build bar'); res.capsKneeStart = await caps(); must(res.capsKneeStart.clear, 'a legend in the top bar lies on the next one or under the pause button before the knee begins'); await shot('25b-knee-bar'); await tap(c.x, c.y); await wait(300); }
    // the gap that closes is said one wave ahead, and the line is still up when the calm is seen
    for (let i = 0; i < 400 && !((s = await st()).wave === 2 && s.phase === 'calm') && s.screen === 'play'; i++) await adv('clean', 0.5); res.gapSoon = await text('#toast'); must(/gap|açıklı/.test(res.gapSoon ?? ''), 'the calm before the left gap closes does not say so'); await shot('25c-knee-gap-soon');
    await adv('clean', 200); await wait(500); await shot('26-knee-mid'); res.hudKnee = await beside('.memBox', '#pause'); must(res.hudKnee.clear, 'KNOWN runs under the pause button on the knee'); res.capsKnee = await caps(); must(res.capsKnee.clear, 'a legend in the top bar lies on the next one on the knee'); { const q = await st(), n = q.pools.findIndex(Boolean); await tap(q.niches[n].x, q.niches[n].y); await wait(300); await page.tap('#p_swap'); await wait(300); res.trayKnee = await page.evaluate(() => [...document.querySelectorAll('#tray .pick')].filter(b => !b.hidden).map(b => ({ id: b.id, w: Math.round(b.getBoundingClientRect().width), cut: [...b.querySelectorAll('span')].some(e => e.scrollWidth > e.clientWidth + 1) || b.scrollWidth > b.clientWidth + 1 }))); must(res.trayKnee.length === 5 && !res.trayKnee.some(b => b.cut), 'a tray button is cut off with Change open on the knee'); await shot('26b-knee-change'); await page.tap('#p_swap'); await wait(200); await tap(q.niches[n].x, q.niches[n].y); await wait(250); } await adv('clean', 900); await wait(1500); s = await st(); res.skin = { won: s.result?.won, marks: s.result?.marks, next: await text('#endNext') }; await shot('27-end-knee'); }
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
  // 8. round 4 (0.3.3): what will come, a pool that cannot be afforded, the guided signal, change and sell, the guide from the pause card
  await fresh(); await page.tap('#play'); await wait(10600); s = await st(); res.brief = s.card;
  must(Array.isArray(s.card?.brief) && s.card.brief.some(b => b.foe === 'fun' && b.kind === 'eat'), 'the opening card does not list what will come'); await shot('40-brief-gut'); res.fitBrief = await fits(); must(res.fitBrief.card?.inside, 'the opening card runs off the screen');
  res.briefText = await text('#card');
  { const c = s.niches[5]; await tap(c.x, c.y); await wait(300); await page.tap('#p_rush'); await wait(250); await page.tap('#p_rush'); await wait(350); must((await st()).pools[5]?.kind === 'rush', 'the rusher pool was not placed');
    const d = s.niches[4]; await tap(d.x, d.y); await wait(300); await page.tap('#p_eat'); await wait(250); await page.tap('#p_eat'); await wait(350); res.short = await text('#toast'); must(/\d/.test(res.short ?? '') && (await st()).pools[4] === null, 'a pool that cannot be afforded says nothing'); await shot('41-short-of-protein'); await tap(d.x, d.y); await wait(250); }
  for (let i = 0; i < 120 && !(s = await st()).guided && s.wave < 4 && s.screen === 'play'; i++) await adv('idle', 1);
  must(s.guided, 'the signal was never taught on the gut'); res.teach = s.card; res.teachStatus = s.status;
  if (s.guided) {
    await wait(300); res.teachText = await text('#card'); res.fitTeach = await fits(); must(res.fitTeach.card?.inside, 'the signal lesson runs off the screen'); await shot('42-guided-signal'); res.capsClear = await page.evaluate(() => { const a = document.querySelector('#hud .stat:nth-child(3) small').getBoundingClientRect(), b = document.getElementById('memCap').getBoundingClientRect(); return b.width === 0 || a.right <= b.left + 1; }); must(res.capsClear, 'the KNOWN legend lies on the WAVE legend'); const t0 = (await st()).tick; await wait(1500); must((await st()).tick === t0, 'the game went on under the signal lesson');
    const g = s.niches[s.teach]; if ((await st()).sel !== s.teach) { await tap(g.x, g.y); await wait(300); } res.signalButton = await text('#p_signal');
    const [sx, sy] = await centre('#p_signal'); await hold(sx, sy, 1300); await wait(900); const a = await st(); must(a.zones === 1 && a.tick > t0, 'the guided signal was not given, or the game did not go on after it'); await shot('43-after-signal');
    if (a.sel !== s.teach) { await tap(g.x, g.y); await wait(300); } for (let i = 0; i < 30 && !/\d[.,]\d/.test(res.signalAfter = (await text('#p_signal')) ?? ''); i++) { await adv('idle', 1); await wait(120); } const price = /\d+[.,]\d+/.exec(res.signalAfter ?? '')?.[0]; must(!!price && (res.teachText ?? '').includes(price), 'the signal lesson does not say the price the button shows afterwards');
  }
  s = await st(); if (s.sel !== 5) { await tap(s.niches[5].x, s.niches[5].y); await wait(300); }
  await page.tap('#p_swap'); await wait(300); res.changeCard = (await st()).card; await shot('44-change-open'); res.fitChange = await fits(); must(res.fitChange.card?.inside !== false, 'the change card runs off the screen');
  await page.evaluate(() => window.defenceAdvance('idle', 0)); await page.tap('#p_mark'); await wait(300); s = await st(); res.swapPreview = s.card; must(s.pending?.t === 'swap' && s.pools[5].kind === 'rush', 'the first tap on a kind changed the pool, or did nothing'); await shot('45-change-preview');
  if (s.prot >= 4) { await page.tap('#p_mark'); await wait(350); s = await st(); res.swapped = s.pools[5]?.kind; res.swapToast = await text('#toast'); }
  await page.tap('#p_swap'); await wait(250); await page.tap('#p_sell'); await wait(300); s = await st(); res.sellCard = s.card; must(!!s.pools[5] && s.pending?.t === 'sell', 'one tap sold the pool'); await shot('46-sell-preview');
  await page.tap('#p_sell'); await wait(350); s = await st(); must(s.pools[5] === null, 'the second tap did not sell the pool'); res.sellToast = await text('#toast'); await shot('47-sold');
  await page.tap('#pause'); await wait(400); await shot('48-paused-with-guide'); await page.tap('#pauseGuide'); await wait(400); must((await st()).screen === 'guide', 'the pause card does not open the field guide'); await shot('49-guide-from-pause');
  await page.tap('#guideBack'); await wait(400); s = await st(); must(s.screen === 'play' && s.paused, 'Back from the guide did not return to the paused run'); await page.tap('#resume'); await wait(300);
  // the airway as the cold player met it: the opening card, the fungus named two waves ahead, the loss card and the second chance
  await fresh(); await page.tap('#play'); await wait(400); await adv('sensible', 900); await wait(1500); await page.tap('#endNext'); await wait(10600); s = await st(); res.briefAirway = await text('#card');
  must(s.site === 'airway' && Array.isArray(s.card?.brief), 'the airway does not open with what will come'); await shot('50-brief-airway');
  { const w = s.want; must(w && !w.swap && s.pools[w.n] === null, 'no spot glows on the airway before the first build'); if (w) { const c = s.niches[w.n]; await tap(c.x, c.y); await wait(400); const t = await st(); res.spotWants = { want: w, card: t.card, text: await text('#card'), status: t.status }; must(t.sel === w.n && !t.card?.brief && !!t.card?.text, 'the glowing spot does not say which kind it asks for and why'); await shot('51-spot-wants'); await tap(c.x, c.y); await wait(250); } }
  
  for (let i = 0; i < 500 && !((s = await st()).wave === 5 && s.phase === 'calm') && s.screen === 'play'; i++) await adv('spread', 1);
  await wait(500); res.thenAt = { wave: s.wave, phase: s.phase, status: s.status }; await shot('52-airway-then-fungus');
  for (let i = 0; i < 300 && !((s = await st()).wave >= 7) && s.screen === 'play'; i++) await adv('spread', 1); await wait(300); res.late = { status: s.status, prot: s.prot }; res.capsLate = await caps(); must(res.capsLate.clear, 'a legend in the top bar lies on the next one late on the airway'); await shot('53-airway-late');
  await adv('spread', 900); await wait(1500); s = await st(); res.fillerEnd = { lost: s.result?.lost, wave: s.wave, went: await text('#endWent'), advice: await text('#endAdvice'), retry: await text('#endRetry') }; await shot('54-airway-loss-card');
  if (s.result?.lost && res.fillerEnd.retry) { await page.tap('#endRetry'); await wait(700); s = await st(); res.retryCard = s.card; must(s.phase === 'calm' && !!s.card?.text, 'the second chance does not say what to change'); await shot('55-retry-card');
    // lost again: the card counts this try alone and does not call the chance used beside the button that offers it
    await adv('idle', 200); await wait(1500); s = await st();
    if (s.result?.lost) { res.retryEnd = { sub: await text('#endSub'), rows: await text('#results'), retry: await text('#endRetry'), note: await text('#retryNote'), again: await text('#endAgain'), from: !!s.result.from, cells: await page.$eval('#results', e => e.children.length), top: await page.evaluate(() => document.querySelector('#end > div').scrollTop), fit: await page.evaluate(() => { const c = document.querySelector('#end > div'), r = c.getBoundingClientRect(); return c.scrollWidth <= c.clientWidth + 1 && r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && document.scrollingElement.scrollWidth <= innerWidth + 1; }) };
      must(res.retryEnd.from && res.retryEnd.cells === 10, 'the card after a second chance has no row for this try'); must(res.retryEnd.fit, 'the card after a second chance runs off the side'); must(res.retryEnd.top === 0, 'the card after a second chance opens scrolled down, its title cut off'); must(res.retryEnd.retry !== null || res.retryEnd.again !== null, 'the card after a second chance offers nothing'); await shot('55b-second-loss-card'); } }
  // a full board that lacks an answer: the pool to change is ringed and the status line says so
  for (let go = 0; go < 4 && !s.want?.swap; go++) { // the seed is new each time: on some the last rusher is not paid for before the capsules break through
    await fresh(); await page.tap('#play'); await wait(400); await adv('sensible', 900); await wait(1500); await page.tap('#endNext'); await wait(600);
    for (let i = 0; i < 320 && !(s = await st()).want?.swap && s.screen === 'play' && s.wave < 7; i++) await adv('only-rush', 1);
    res.needSwapTry = { go, screen: s.screen, wave: s.wave, tick: s.tick, prot: s.prot };
  }
  await wait(400); s = await st(); res.needSwap = { want: s.want, status: s.status, wave: s.wave, pools: s.pools?.map(p => p?.kind ?? '-').join(' ') }; must(!!s.want?.swap && new RegExp(`(^|\\D)${s.want.cost} protein`).test(s.status ?? ''), 'a full board with no answer to what comes is not asked to change a pool, with the price'); await shot('56-need-swap');
  // the tissue legend once signals have burned tissue (the longest it gets): still clear of the next legend
  await fresh(); await page.tap('#play'); await wait(400); await adv('sensible', 900); await wait(1500); await page.tap('#endNext'); await wait(600);
  for (let i = 0; i < 30 && (await st()).screen === 'play' && !/−/.test((await caps()).tissue); i++) await adv('filler', 15); await wait(400); res.capsBurn = await caps(); res.signalWord = await text('#p_signal'); must(res.capsBurn.clear, 'the tissue legend with the signal count lies on the next legend'); must(/−/.test(res.capsBurn.tissue), 'the walk never saw the tissue legend count a signal'); await shot('57-signal-count');
} catch (e) { bad.push('walk threw: ' + String(e).slice(0, 300)); }
await browser.close(); server.close();
console.log(JSON.stringify(res, null, 1)); console.log('errors', JSON.stringify(errs)); console.log('failed', JSON.stringify(bad));
process.exit(bad.length || errs.length ? 1 : 0);
