// Round 5 (0.4.0) in a real browser with real touch events: mend, sent ahead, and the five things 0.3.3 left unchecked in
// a browser (the start-again card of a second chance below the floor, a trait chosen by a tap, the two-press call, the
// change card's sum, and all of it in WebKit at 320 wide). Runs are built here with the game's own sim and stored the
// way the page stores them, so each screen is reached in a second. Not run in CI.
//   PLAYWRIGHT=<folder with playwright in node_modules> VW=390 VH=844 [LOC=tr-TR] [BROWSER=webkit] node round5.mjs <path to experiments> <shots dir> <tag>
// Prints one JSON result and an `errors [...]` line; exits 1 when a step did not do what it should. One walk at a time.
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, normalize } from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const root = process.argv[2], out = process.argv[3], tag = process.argv[4] ?? 'a';
const sim = await import(pathToFileURL(join(root, 'defence/sim.js'))), camp = await import(pathToFileURL(join(root, 'defence/campaign.js')));
const { SITES, ORDER, newRun, act, step, toSave, waveCount, TPS } = sim;
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml' };
const server = createServer(async (req, res) => { let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[p.split('.').pop()] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(b); } catch { res.writeHead(404); res.end(); } });
await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(process.env.PLAYWRIGHT + '/x.js'); const pw = require('playwright'), engine = process.env.BROWSER === 'webkit' ? 'webkit' : 'chromium';
const browser = await pw[engine].launch();
const VW = +(process.env.VW || 390), VH = +(process.env.VH || 844);
const res = { engine, size: `${VW}x${VH}` }, bad = [], errs = [];
const must = (ok, what) => { if (!ok) bad.push(what); return ok; };
// runs and campaigns as the page stores them
const held = (ids, marks = { held: true, whole: true, third: false }, prot = 0) => { const c = camp.fresh(); for (const id of ids) camp.record(c, { site: id, won: true, kept: 0.7, prot, marks }); return c; };
const full = (id, wave, o = {}) => { const s = newRun(3, o, id), kinds = ['rush', 'mark', 'eat']; s.prot = 999; for (let n = 0; n < s.pools.length; n++) { act(s, { t: 'open', n, kind: kinds[n % 3] }); act(s, { t: 'grow', n, br: 'a' }); act(s, { t: 'grow', n, br: 'a' }); } while (s.wave < wave && s.phase !== 'lost' && s.phase !== 'won') step(s); s.ev.length = 0; return s; };
try {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, hasTouch: true, locale: process.env.LOC ?? 'en-US' });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/404|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.route('**/lab/**', r => r.fulfill({ status: 204, body: '' }));
  const st = () => page.evaluate(() => window.defenceState()); const shot = n => page.screenshot({ path: `${out}/${tag}-${n}.png` });
  const wait = ms => page.waitForTimeout(ms);
  const menu = () => page.waitForFunction(() => window.defenceState?.()?.screen === 'menu', null, { timeout: 30000 });
  const tap = (x, y) => page.touchscreen.tap(x, y);
  const adv = (bot, secs) => page.evaluate(([b, n]) => window.defenceAdvance(b, n), [bot, secs]);
  const text = sel => page.$eval(sel, e => (e.hidden || getComputedStyle(e).display === 'none' ? null : e.innerText.replace(/\n+/g, ' | ')));
  const shown = sel => page.$eval(sel, e => !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0);
  // inside the screen, and not under another element of the same row
  const inside = sel => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; });
  const tray = () => page.evaluate(() => { const b = [...document.querySelectorAll('#tray .pick')].filter(e => !e.hidden && e.getBoundingClientRect().width > 0).map(e => { const r = e.getBoundingClientRect(); return { id: e.id, l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), cut: e.scrollWidth > e.clientWidth + 1 }; }); return { b, ok: b.every(x => x.l >= -1 && x.r <= innerWidth + 1 && x.b <= innerHeight + 1 && !x.cut) && b.every((x, i) => b.every((y, j) => i === j || x.r <= y.l + 1 || y.r <= x.l + 1 || x.b <= y.t + 1 || y.b <= x.t + 1)) }; });
  const noScroll = () => page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1);
  const start = async (store = {}) => { await page.goto(`${base}/defence/?test`); await page.evaluate(v => { localStorage.clear(); for (const [k, x] of Object.entries(v)) localStorage.setItem(k, x); }, store); await page.reload(); await menu(); await wait(400); };
  const run = s => ({ [sim.RUN_KEY]: JSON.stringify(toSave(s)) }), C = c => ({ [camp.CAMPAIGN_KEY]: JSON.stringify(c) });
  const num = /\d+/;

  // A. mend: the hint with its price, the cell's card, the Mend button in the tray, the toast, the tissue back at the wave's end
  { const s = full('airway', 3); s.prot = 30; s.vit = SITES.airway.vit - 3; for (const h of s.hosts) { h.inf = 0; h.skip = 0; }
    await start({ ...run(s), ...C(held(['gut'])) }); await page.tap('#play'); await wait(900); let q = await st();
    must(q.screen === 'play' && q.site === 'airway', 'the stored airway run did not continue'); res.mendStatus = q.status; must(/12/.test(q.status ?? ''), 'a full grown board with tissue missing is not pointed at a mend with its price'); res.mendTell = await text('#toast'); await shot('r5-01-mend-hint');
    const h = q.things.hosts[0]; await tap(h.x, h.y); await wait(400); q = await st(); res.mendCard = await text('#card'); must(q.inspect === 'host' && /12/.test(res.mendCard ?? ''), 'a tap on a tissue cell does not say what a mend costs');
    res.mendButton = await shown('#p_mend') ? await text('#p_mend') : null; must(!!res.mendButton && /12/.test(res.mendButton), 'the tray does not offer Mend with its price'); res.mendTray = await tray(); must(res.mendTray.ok, 'the tray with Mend in it is cut off or its buttons overlap'); must(await noScroll(), 'the play screen scrolls sideways with Mend shown'); await shot('r5-02-mend-card');
    await page.tap('#p_mend'); await wait(400); q = await st(); res.mendToast = await text('#toast'); must(q.prot === 18 && num.test(res.mendToast ?? ''), 'a tap on Mend did not mend, or said nothing'); await shot('r5-03-mended');
    const v0 = q.vit; for (let i = 0; i < 200 && (q = await st()).phase !== 'calm' && q.screen === 'play'; i++) await adv('idle', 1); await wait(300); q = await st(); res.mendBack = { from: v0, to: q.vit, toast: await text('#toast') }; must(q.screen !== 'play' || q.vit >= v0 + 1 - 1e-6 || q.phase !== 'calm', 'the mended tissue did not come back when the wave was over'); await shot('r5-04-mend-back'); }

  // B. sent ahead: its own line on the win card, the next place's start, the map's line
  { const s = full('gut', 2); s.wave = waveCount(s); s.phase = 'wave'; s.queue = []; s.foes = []; s.prot = 31; s.vit = SITES.gut.vit - 2; for (const h of s.hosts) h.inf = 0;
    await start(run(s)); await page.tap('#play'); await wait(2200); let q = await st(); must(q.screen === 'end' && q.result?.won, 'the stored gut run did not end in a win');
    res.sent = await text('#endSent'); res.sends = await text('#endSends'); must(/31/.test(res.sent ?? '') && /6/.test(res.sent ?? '') && /5/.test(res.sent ?? ''), 'the win card does not say what was unspent, what goes ahead and at what rate');
    res.sentFit = { line: await inside('#endSent'), next: await inside('#endNext'), side: await noScroll() }; must(res.sentFit.line && res.sentFit.next && res.sentFit.side, 'the win card with the sent line does not fit the screen'); await shot('r5-05-win-sent');
    await page.tap('#endMap'); await wait(600); res.mapSent = await text('#siteCard'); must(/\+\s?6/.test(res.mapSent ?? ''), 'the map does not say what was sent ahead to the next place'); await shot('r5-06-map-sent');
    const c = camp.load(JSON.parse(await page.evaluate(k => localStorage.getItem(k), camp.CAMPAIGN_KEY))), want = SITES.airway.prot + camp.supplyFor(c, 'airway') + camp.sentFor(c, 'airway');
    await page.tap('#mapPlay'); await wait(900); q = await st(); res.sentStart = { site: q.site, prot: q.prot, want }; must(q.site === 'airway' && q.prot === want && camp.sentFor(c, 'airway') === 6, 'the next place did not begin with the protein sent ahead'); await shot('r5-07-airway-start'); }

  // C1. a second chance below the floor: the card offers the place's start and says why
  { const s = full('airway', 3); for (let i = 0; i < 4000 && !(s.wave === 5 && s.phase === 'calm'); i++) step(s); s.ev.length = 0;
    const cp = JSON.parse(s.cp ?? 'null'); res.cpWave = cp?.wave ?? null;
    if (must(!!cp, 'the built run has no checkpoint to fall back to')) { cp.vit = 0.5; s.cp = JSON.stringify(cp); s.vit = 0.001; s.pools = s.pools.map(() => null); s.cells = [];
      await start({ ...run(s), ...C(held(['gut'])) }); await page.tap('#play'); await wait(600); let q = await st();
      for (let i = 0; i < 400 && (q = await st()).screen === 'play'; i++) await adv('idle', 2); await wait(1500); q = await st();
      res.startOver = { screen: q.screen, lost: q.result?.lost, retryShown: await shown('#endRetry'), note: await text('#retryNote'), again: await text('#endAgain') };
      must(q.screen === 'end' && q.result?.lost && !res.startOver.retryShown && num.test(res.startOver.note ?? '') && !!res.startOver.again, 'a second chance below the floor is offered, or the card does not say why it is not');
      must(await inside('#endAgain') && await noScroll(), 'the start-again card does not fit the screen'); await shot('r5-10-start-again'); } }

  // C2. a trait chosen by a tap says what it gives and what it costs; a second tap takes it off again
  { await start(C(held(['gut', 'airway']))); await page.tap('#mapButton'); await wait(500); let q = await st();
    must(q.screen === 'map', 'the map did not open from the menu'); await page.tap('#tabMarrow'); await wait(300);
    const first = await page.$('#traits button:not([disabled])'); if (must(!!first, 'no trait is open with the gut held')) {
      res.traitWords = await first.innerText(); await first.tap(); await wait(350); q = await st(); res.traitNote = await text('#slotNote'); must(q.traits.length === 1 && (res.traitNote ?? '').length > 8, 'a tap on a trait did not choose it, or nothing confirms it'); await shot('r5-11-trait-chosen');
      must(/\d/.test(res.traitWords ?? ''), 'a trait does not state its trade in numbers');
      const again = await page.$('#traits button.on'); await again.tap(); await wait(350); q = await st(); res.traitOff = await text('#slotNote'); must(q.traits.length === 0, 'a second tap did not take the trait off'); } }

  // C3. the two-press call by touch: the first tap asks, the second brings the wave
  { const s = full('gut', 2); for (let i = 0; i < 4000 && s.phase !== 'calm'; i++) step(s); s.ev.length = 0; s.next = s.tick + 12 * TPS;
    await start(run(s)); await page.tap('#play'); await wait(700); let q = await st(); const w0 = q.wave; res.callBefore = q.status;
    await page.tap('#status'); await wait(350); q = await st(); res.callAsk = q.status; must(q.phase === 'calm' && q.wave === w0 && res.callAsk !== res.callBefore, 'one tap called the wave, or the first tap asked nothing'); await shot('r5-12-call-asked');
    await wait(600); await page.tap('#status'); await wait(500); q = await st(); res.callDone = { phase: q.phase, wave: q.wave }; must(q.phase === 'wave' && q.wave === w0 + 1, 'the second tap did not bring the wave'); }

  // C4. the change card's sum: the new pool's price less what the old one gives back
  { const s = newRun(3, {}, 'gut'); s.prot = 40; act(s, { t: 'open', n: 5, kind: 'rush' }); act(s, { t: 'grow', n: 5 }); for (let i = 0; i < 30 * TPS; i++) step(s); s.ev.length = 0; s.prot = 40;
    await start(run(s)); await page.tap('#play'); await wait(700); let q = await st(); await tap(q.niches[5].x, q.niches[5].y); await wait(350); await page.tap('#p_swap'); await wait(300); await page.tap('#p_eat'); await wait(350); q = await st();
    res.changeSum = { sum: q.card?.sum ?? null, becomes: q.card?.becomes ?? null, text: await text('#card'), pending: q.pending };
    const n = (res.changeSum.text ?? '').match(/\d+/g)?.map(Number) ?? []; must(q.pending?.t === 'swap' && !!q.card?.sum && n.length >= 3, 'the change card shows no sum');
    must(await page.$eval('#card', e => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }), 'the change card with its sum runs off the screen'); await shot('r5-13-change-sum');
    const p0 = q.prot; await page.tap('#p_eat'); await wait(400); q = await st(); res.changePaid = { kind: q.pools[5]?.kind, paid: p0 - q.prot }; must(q.pools[5]?.kind === 'eat' && n.includes(res.changePaid.paid), 'the change did not cost what its card said'); }

  // D. the gum (0.4.0): three places held, Play goes to the gum; the opening card names the film; the first glow is an
  // Eater at a spot that reaches it; the Eater peels the patch and the screen says so; a touch on the patch answers
  { await start(C(held(['gut', 'airway', 'skin']))); res.gumPlay = await text('#play'); await page.tap('#play'); await wait(900); let q = await st();
    must(q.screen === 'play' && q.site === 'gum', 'with three places held, Play did not go to the gum'); res.gumCard = await text('#card'); res.gumStatus = q.status;
    must(q.card?.icon === 'film' && (res.gumCard ?? '').length > 40, 'the gum opening card does not show the film'); must(q.want?.why === 'film' && q.want?.kind === 'eat', 'the first glow on the gum is not the film\'s Eater');
    must(q.films?.[0]?.up === true && q.films?.[1]?.up === false, 'the first patch does not stand at the start, or the second does'); must(await noScroll(), 'the gum screen scrolls sideways'); await shot('r5-14-gum-start');
    const f0 = q.films[0]; // a held finger asks (a tap there sends the collector); held through the devtools session, so Chromium only
    if ((process.env.BROWSER ?? 'chromium') === 'chromium') { const cdp = await ctx.newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: f0.x, y: f0.y + 30 }] }); await wait(900); q = await st(); res.gumFilmCard = await text('#card'); must(q.inspect === 'film', 'a held finger on the film patch does not answer'); await shot('r5-15-gum-film-card'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(300); q = await st(); }
    const n = q.want?.n ?? 3, sp = q.niches[n]; await tap(sp.x, sp.y); await wait(350); q = await st(); res.gumSpot = await text('#card'); must(q.sel === n, 'the glowing spot was not selected'); await shot('r5-16-gum-spot');
    await page.tap('#p_eat'); await wait(300); q = await st(); if (!q.pools[n]) { await page.tap('#p_eat'); await wait(300); q = await st(); } must(q.pools[n]?.kind === 'eat', 'the Eater was not opened at the glowing spot');
    for (let i = 0; i < 14 && (q = await st()).films[0].up; i++) await adv('idle', 1); await wait(300); q = await st(); res.gumPeeled = { up: q.films[0].up, toast: await text('#toast'), status: q.status }; must(q.films[0].up === false, 'the Eater did not peel the film'); await shot('r5-17-gum-peeled');
    await page.evaluate(() => window.defenceAdvance('sensible', 400)); await wait(400); q = await st(); res.gumLater = { screen: q.screen, wave: q.wave, films: q.films?.map(f => f.up) }; await shot('r5-18-gum-later'); }
  // E. between places (0.4.0): the map card of a held place (recovery by marks, what was at stake, what is next, what was
  // met, the guide and back), and the marrow's trade named on the card of the place to play
  { const c = camp.fresh(); for (const [id, w, t3] of [['gut', false, false], ['airway', true, false], ['skin', true, true]]) camp.record(c, { site: id, won: true, kept: 0.7, prot: 0, marks: { held: true, whole: w, third: t3 } }); camp.see(c, ['bac', 'vir', 'fun', 'signal', 'cap', 'breath', 'branch', 'clu', 'help', 'knit']);
    await start(C(c)); await page.tap('#mapButton'); await wait(600); const whole = () => page.$eval('#map > div', e => e.scrollHeight <= e.clientHeight + 2 && e.getBoundingClientRect().bottom <= innerHeight + 1); res.map = {};
    for (const [i, id] of ['gut', 'airway', 'skin', 'gum'].entries()) { await page.tap(`#siteList button:nth-of-type(${i + 1})`); await wait(300); res.map[id] = { card: await text('#siteCard'), whole: await whole(), noScroll: await noScroll() }; must(res.map[id].whole, `the map card of ${id} is cut off`); must(res.map[id].noScroll, `the map with ${id} chosen scrolls sideways`); await shot('r5-2' + i + '-map-' + id); }
    must(/\d/.test(await text('#mapTrade') ?? '') === false, 'a trade is named before one is chosen'); await page.tap('#mapTrade'); await wait(300); must(await page.$eval('#mapMarrow', e => !e.hidden), 'the trade line did not open the marrow'); await page.tap('#traits button:not([disabled])'); await wait(300); res.slotNote = await text('#slotNote'); must(await whole(), 'the marrow page is cut off'); await page.tap('#tabPlaces'); await wait(300); res.trade = await text('#mapTrade'); must(VH <= 620 ? (res.trade ?? '').length > 4 : /\d/.test(res.trade ?? ''), 'the chosen trade is not named on the card (with its numbers on a tall screen)'); must(await whole(), 'the map card with a trade named is cut off'); await shot('r5-24-map-trade');
    await page.tap('#siteList button:nth-of-type(2)'); await wait(300); await page.tap('#mapMet'); await wait(400); let q = await st(); must(q.screen === 'guide', 'Met here did not open the field guide'); await shot('r5-25-guide-from-map'); await page.tap('#guideBack'); await wait(400); q = await st(); must(q.screen === 'map', 'Back from the guide did not return to the map'); }
} catch (e) { bad.push('walk threw: ' + String(e).slice(0, 400)); }
await browser.close(); server.close();
console.log(JSON.stringify(res, null, 1)); console.log('errors', JSON.stringify(errs)); console.log('failed', JSON.stringify(bad));
process.exit(bad.length || errs.length ? 1 : 0);
