// Fix round for 0.4.0, cold play 8: what a phone showed cut or run together, measured in a real browser. The top bar's
// captions (none over another, none under the pause button, none cut, "known" still there at 320 wide), the Signal
// button's two lines inside the button, the Guard slot, the Mend button, the film counter on the gum, the pause panel's
// last row on the screen, and the map's lines for the place just held. Round 7 adds the story, body map taps,
// hands-on exercises, and vessel shield. Runs are built with the game's own sim and stored the way the page stores them. Not run in CI.
//   PLAYWRIGHT=<folder with playwright in node_modules> VW=320 VH=568 [LOC=tr-TR] [BROWSER=webkit] [MOTION=reduce] node layout.mjs <path to experiments> <shots dir> <tag>
// Prints one JSON result, an `errors [...]` line and a `failed [...]` line; exits 1 when anything is listed. One walk at a time.
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, normalize } from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const root = process.argv[2], out = process.argv[3], tag = process.argv[4] ?? 'a';
const sim = await import(pathToFileURL(join(root, 'defence/sim.js'))), camp = await import(pathToFileURL(join(root, 'defence/campaign.js')));
const { BODY_AT } = await import(pathToFileURL(join(root, 'defence/art.js')));
const story = await import(pathToFileURL(join(root, 'defence/story.js')));
const { newRun, act, step, toSave } = sim;
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml' };
const server = createServer(async (req, res) => { let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[p.split('.').pop()] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(b); } catch { res.writeHead(404); res.end(); } });
await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(process.env.PLAYWRIGHT + '/x.js'); const pw = require('playwright'), engine = process.env.BROWSER === 'webkit' ? 'webkit' : 'chromium';
const browser = await pw[engine].launch();
const VW = +(process.env.VW || 390), VH = +(process.env.VH || 844);
const res = { engine, size: `${VW}x${VH}`, loc: process.env.LOC ?? 'en-US' }, bad = [], errs = [];
const must = (ok, what) => { if (!ok) bad.push(what); return ok; };
const held = ids => { const c = camp.fresh(); for (const id of ids) camp.record(c, { site: id, won: true, kept: 0.7, prot: 0, marks: { held: true, whole: true, third: false } }); camp.see(c, ['signal']); return c; };
// a full grown board at `wave`, every kind this place sends already known, signals burned: the widest the top bar gets
const full = (id, wave, burned = 0) => { const s = newRun(3, {}, id), kinds = ['rush', 'mark', 'eat']; s.prot = 999; for (let n = 0; n < s.pools.length; n++) { act(s, { t: 'open', n, kind: kinds[n % 3] }); act(s, { t: 'grow', n, br: 'a' }); act(s, { t: 'grow', n, br: 'a' }); } while (s.wave < wave && s.phase !== 'lost' && s.phase !== 'won') step(s); for (const k of sim.SITES[id].foes) s.mem[k] = Math.max(s.mem[k] ?? 0, 3); if (burned) { s.stats.burned = burned; s.stats.signals = 3; s.vit -= burned; } s.prot = 137; s.ev.length = 0; return s; };
try {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, hasTouch: true, locale: process.env.LOC ?? 'en-US', reducedMotion: process.env.MOTION === 'reduce' ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/404|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.route('**/lab/**', r => r.fulfill({ status: 204, body: '' }));
  const shot = n => page.screenshot({ path: `${out}/${tag}-${n}.png` }), wait = ms => page.waitForTimeout(ms);
  const menu = () => page.waitForFunction(() => window.defenceState?.()?.screen === 'menu', null, { timeout: 30000 });
  const settings = { 'defence:set:story': 'off', 'defence:set:training': 'off' };
  const storyOn = { 'defence:set:story': 'on' }, trainingOn = { 'defence:set:training': 'auto', 'defence:set:hints': 'off' };
  const start = async (store = {}) => { await page.goto(`${base}/defence/?test`); await page.evaluate(v => { localStorage.clear(); for (const [k, x] of Object.entries(v)) localStorage.setItem(k, x); }, { ...settings, ...store }); await page.reload(); await menu(); await wait(400); };
  const run = s => ({ [sim.RUN_KEY]: JSON.stringify(toSave(s)) }), C = c => ({ [camp.CAMPAIGN_KEY]: JSON.stringify(c) });
  const state = () => page.evaluate(() => window.defenceState());
  const openScreen = name => page.waitForFunction(screen => window.defenceState().screen === screen, name);
  const advance = (who, seconds) => page.evaluate(([bot, time]) => window.defenceAdvance(bot, time), [who, seconds]);
  const playSeeded = async () => {
    await page.evaluate(() => {
      const { now } = Date, { random } = Math;
      Date.now = () => 3;
      Math.random = () => 0;
      document.getElementById('play').addEventListener('click', () => { Date.now = now; Math.random = random; }, { once: true });
    });
    await page.tap('#play');
  };
  // The top bar: every caption that shows, with its box; a caption is cut when its text is wider than its box or its
  // box leaves its stat's row; two collide when their boxes overlap; none may reach under the pause button.
  const bar = () => page.evaluate(() => {
    const vis = e => !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0, box = e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
    const caps = [...document.querySelectorAll('#hud .stat small')].filter(vis).map(e => ({ id: e.id || e.dataset.i18n, text: e.textContent, ...box(e), cut: e.scrollWidth > e.clientWidth + 1 }));
    const vals = [...document.querySelectorAll('#hud .stat')].map(e => box(e)), pause = box(document.getElementById('pause')), hud = box(document.getElementById('hud'));
    const over = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
    const clash = []; for (let i = 0; i < caps.length; i++) for (let j = i + 1; j < caps.length; j++) if (over(caps[i], caps[j])) clash.push(`${caps[i].text}/${caps[j].text}`);
    for (let i = 0; i < vals.length; i++) for (let j = i + 1; j < vals.length; j++) if (over(vals[i], vals[j])) clash.push(`stat ${i}/stat ${j}`);
    return { caps: caps.map(c => c.text), clash, cut: caps.filter(c => c.cut || c.l < -0.5 || c.b > hud.b + 0.5).map(c => c.text), under: caps.filter(c => c.r > pause.l + 0.5).map(c => c.text).concat(vals.some(v => v.r > pause.l + 0.5) ? ['a stat'] : []), known: !!document.getElementById('memCap') && vis(document.getElementById('memCap')), spare: Math.round(pause.l - Math.max(...vals.map(v => v.r), ...caps.map(c => c.r))) };
  });
  const okBar = async (what, known = true) => { const b = await bar(); res[what] = `${b.caps.join(' | ')} (${b.spare} px to spare)`; must(!b.clash.length, `${what}: captions over one another: ${b.clash}`); must(!b.cut.length, `${what}: cut captions: ${b.cut}`); must(!b.under.length, `${what}: under the pause button: ${b.under}`); if (known) must(b.known, `${what}: the "known" caption is gone`); };
  // every line of text inside a tray button lies inside that button, and the button inside the screen
  const fits = sel => page.$eval(sel, e => { const r = e.getBoundingClientRect(); if (e.hidden || !r.width) return 'hidden'; if (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) return 'off the screen'; if (r.width < 44) return 'narrower than 44px'; for (const c of e.querySelectorAll('b, span, small')) { if (c.hidden || !c.textContent || getComputedStyle(c).display === 'none') continue; const range = document.createRange(); range.selectNodeContents(c); for (const q of range.getClientRects()) if (q.width > 0 && (q.left < r.left + 1 || q.right > r.right - 1 || q.top < r.top - 0.5 || q.bottom > r.bottom - 2)) return `"${c.textContent}" leaves the button`; } return ''; });
  const guardTray = () => page.evaluate(() => {
    const box = e => {
      const { x, y, width, height } = e.getBoundingClientRect();
      return [x, y, width, height];
    };
    const slot = document.getElementById('guardSlot'), guard = document.getElementById('guard');
    const buttons = Object.fromEntries([...document.querySelectorAll('#tray button')]
      .filter(e => e !== guard && !e.hidden && getComputedStyle(e).visibility === 'visible')
      .map(e => [e.id, box(e)]));
    return { slot: slot && box(slot), buttons, locked: guard.disabled };
  });
  const selectAirwayPool = async () => {
    const { view: v } = await page.evaluate(() => window.defenceState()), [x, y] = sim.SITES.airway.niches[0];
    await page.touchscreen.tap(v.ox + x * v.s, v.oy + y * v.s);
    await wait(300);
    return v;
  };

  // A. the first screen of the first place: one-digit protein, "next" under the wave
  await start(); await page.tap('#play'); await page.waitForFunction(() => window.defenceState().screen === 'play'); await wait(500); await okBar('A gut start', false); await shot('A-start');
  const initialSlot = (await guardTray()).slot;
  must(initialSlot?.[2] > 0 && initialSlot[3] > 0, 'A: the Guard slot has no room at the start');
  // B. the airway with signals burned (the longest tissue caption), every kind known, a pool chosen: Signal with its price
  const airway = full('airway', 4, 1.62), partial = structuredClone(airway);
  must(act(partial, { t: 'sell', n: partial.pools.length - 1 }), 'B: could not make a fixture with an empty spot');
  await start({ ...C(held(['gut'])), ...run(partial) }); await page.tap('#play'); await page.waitForFunction(() => window.defenceState().screen === 'play');
  await selectAirwayPool();
  const beforeGuard = await guardTray();
  await start({ ...C(held(['gut'])), ...run(airway) }); await page.tap('#play'); await page.waitForFunction(() => window.defenceState().screen === 'play'); await wait(400); await okBar('B airway burned');
  const v = await selectAirwayPool(), afterGuard = await guardTray();
  must(beforeGuard.locked && !afterGuard.locked, 'B: the Guard fixtures did not cross the unlock');
  must(!!beforeGuard.buttons.p_grow && !!afterGuard.buttons.p_grow, 'B: Grow is missing from a Guard fixture');
  must(beforeGuard.slot?.[2] > 0 && JSON.stringify(beforeGuard) === JSON.stringify({ ...afterGuard, locked: true }), 'B: the Guard slot or other buttons moved at unlock');
  res.signal = await page.$eval('#p_signal', e => e.innerText.replace(/\n+/g, ' | ')); { const f = await fits('#p_signal'); must(f === '', `B: the Signal button: ${f}`); } for (const id of ['p_swap', 'p_sell', 'p_grow']) { const f = await fits('#' + id); must(f === '' || f === 'hidden', `B: ${id}: ${f}`); } await shot('B-signal');
  must(await fits('#guard') === '', 'B: Guard and Signal do not fit together');
  await page.tap('#guard'); await wait(120);
  must(await page.$eval('#guardLabel', e => { const range = document.createRange(); range.selectNodeContents(e); return range.getClientRects().length === 1 && /14/.test(e.textContent); }), 'B: the active Guard timer wraps or is missing');
  await shot('B-shield-active');
  // C. the pause panel: its last row is on the screen (or the panel scrolls to it)
  await page.touchscreen.tap(v.ox + 5, v.oy + 300 * v.s); await wait(200); await page.tap('#pause'); await wait(400);
  const lastRow = await page.evaluate(() => { const p = document.querySelector('#paused > div'), rows = [...p.querySelectorAll('button')].filter(e => !e.hidden && e.getBoundingClientRect().width > 0); const off = rows.filter(e => { const r = e.getBoundingClientRect(); const q = p.getBoundingClientRect(); return r.bottom > Math.min(innerHeight, q.bottom) - 2 || r.top < Math.max(0, q.top) - 0.5 || r.left < q.left - 0.5 || r.right > q.right + 0.5; }).map(e => e.id || e.className); return { n: rows.length, off, scrolls: p.scrollHeight > p.clientHeight + 1 }; });
  res.pause = lastRow; must(lastRow.n >= 4 && !lastRow.off.length, `C: pause panel buttons off the screen: ${lastRow.off}`); await shot('C-pause'); await page.tap('#resume'); await wait(300);
  // D. the gum: film counter under the wave dots, four known kinds, a tissue cell asked about: Mend
  const g = full('gum', 3, 0.54); g.stats.filmSecs = 27.4; g.vit -= 3;
  await start({ ...C(held(['gut', 'airway', 'skin'])), ...run(g) }); await page.tap('#play'); await page.waitForFunction(() => window.defenceState().screen === 'play'); await wait(400); await okBar('D gum');
  res.film = await page.$eval('#filmCount', e => (e.hidden ? null : e.textContent)); must(/27/.test(res.film ?? '') && /30/.test(res.film ?? ''), `D: the film counter reads "${res.film}"`);
  must(await page.$eval('#filmCount', e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom <= innerHeight + 0.5 && r.left >= 0 && r.right <= innerWidth; }), 'D: the film counter is off the screen');
  const v2 = (await page.evaluate(() => window.defenceState())).view, cell = sim.SITES.gum.hosts.findIndex((_, h) => sim.mendable(g, h)); if (must(cell >= 0, 'D: no cell to mend')) { await page.touchscreen.tap(v2.ox + sim.SITES.gum.hosts[cell][0] * v2.s, v2.oy + sim.SITES.gum.hosts[cell][1] * v2.s); await wait(400); const f = await fits('#p_mend'); must(f === '', `D: the Mend button: ${f}`); await wait(5200); must((await fits('#p_mend')) === '', 'D: the Mend button went after the card\'s time'); await shot('D-mend'); }
  // E. the map after a hold: the card of the place that comes next carries the lines of the place just held (on a short screen the one that says what is next), and Play is on the screen
  await start(C(held(['gut']))); await page.tap('#mapButton'); await wait(500);
  res.mapBeat = await page.$$eval('#siteCard .beat.was', es => es.filter(e => getComputedStyle(e).display !== 'none').map(e => e.textContent)); must(res.mapBeat.length === (VH <= 620 ? 1 : 2), `E: the map shows ${res.mapBeat.length} lines of the place just held`);
  must(await page.$eval('#mapPlay', e => { const r = e.getBoundingClientRect(), q = document.querySelector('#map > div').getBoundingClientRect(); return r.width > 0 && r.bottom <= Math.min(innerHeight, q.bottom) + 0.5; }), 'E: Play on the map is cut off'); await shot('E-map');

  const body = await page.locator('#bodyMap').boundingBox();
  const bodyScale = Math.min(body.width / 200, body.height / 300);
  res.bodyParts = [];
  for (const id of sim.ORDER) {
    const [x, y] = BODY_AT[id];
    await page.touchscreen.tap(body.x + (body.width - 200 * bodyScale) / 2 + x * bodyScale,
      body.y + (body.height - 300 * bodyScale) / 2 + y * bodyScale);
    const selected = (await state()).mapSelected;
    must(selected === id, `E: tapping ${id} on the body selected ${selected}`);
    res.bodyParts.push(selected);
  }

  const textFits = selector => page.$eval(selector, el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height || !el.textContent.trim()) return 'missing text';
    const clip = [...range.getClientRects()].some(r => r.width &&
      (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5));
    return clip || el.scrollWidth > el.clientWidth + 1 ? 'text outside its box' : '';
  });
  const storyCard = async (key, shotName) => {
    await openScreen('story');
    const scene = (await state()).story;
    must(scene.key === key, `${shotName}: ${scene.key} instead of ${key}`);
    for (const selector of ['#storyTitle', '#storyBody', '#storyProgress', '#storySkip', '#storyNext']) {
      const problem = await textFits(selector);
      must(!problem, `${shotName}: ${selector}: ${problem}`);
    }
    for (const selector of ['#storySkip', '#storyNext']) {
      const b = await page.locator(selector).boundingBox();
      must(b?.width >= 44 && b?.height >= 44 && b.x >= -0.5 && b.y + b.height <= VH + 0.5, `${shotName}: ${selector} outside its tap target`);
    }
    const image = await page.locator('#storyArt').boundingBox();
    must(image?.height > 0 && image.y >= -0.5 && image.y + image.height < VH, `${shotName}: illustration not fully visible`);
    await shot(shotName);
  };

  // F. Story replay still works with automatic cards switched off.
  await page.tap('#mapStory');
  await storyCard('story_open_1', 'F-map-replay');
  await page.keyboard.press('ArrowRight');
  must((await state()).story?.key === 'story_open_2', 'F: arrow key did not advance the story');
  await page.tap('#storySkip');
  await openScreen('map');
  const met = held(['gut']);
  camp.see(met, ['eat', 'bac']);
  await start({ ...C(met), ...storyOn });
  await page.tap('#guideButton');
  must(await page.locator('#guideList .fieldNote').count() > 0, 'F: the met Eater lacks its story annotation');
  await shot('F-guide-memory');
  await page.tap('#guideStory');
  await storyCard('story_open_1', 'F-guide-replay');
  await page.tap('#storySkip');
  await openScreen('guide');
  await page.tap('#guideBack');
  await page.tap('#optsButton');
  for (const name of ['story', 'training']) {
    const row = page.locator(`#menuOpts [data-setting="${name}"]`);
    await row.scrollIntoViewIfNeeded();
    must(await row.locator('button').count() === (name === 'story' ? 2 : 3), `F: ${name} missing options`);
  }
  await shot('F-story-training-options');

  // G. The opening, transitions, loss, and closing. The completed chapters use actual wave and result events.
  await start(storyOn);
  await playSeeded();
  for (const [i, card] of story.opening().entries()) {
    await storyCard(card.key, `G-opening-${i + 1}`);
    must((await state()).story?.total === 6, 'G: opening progress omitted the Gut card');
    await page.tap(i === 1 ? '#storyArt' : '#storyNext');
  }
  for (const [i, id] of sim.ORDER.entries()) {
    if (i > 0) {
      await start({ ...C(held(sim.ORDER.slice(0, i))), ...storyOn, [story.OPENING_KEY]: '1' });
      await playSeeded();
    }
    await storyCard(story.before(id)[0].key, `G-before-${id}`);
    await page.tap('#storyNext');
    await openScreen('play');
    const end = await advance('sensible', 900);
    must(end.result?.won === true, `G: sensible play failed to hold ${id}`);
    if (!end.result?.won) continue;
    if (process.env.MOTION !== 'reduce') await shot(`G-moment-held-${id}`);
    const after = story.after(id, true, i === sim.ORDER.length - 1);
    for (const [n, card] of after.entries()) {
      await storyCard(card.key, n ? 'G-ending' : `G-after-${id}`);
      await page.tap('#storyNext');
    }
    await openScreen('end');
  }
  await start({ ...storyOn, [story.OPENING_KEY]: '1' });
  await playSeeded();
  await openScreen('story');
  await page.tap('#storySkip');
  await openScreen('play');
  const lost = await advance('tapone', 900);
  must(lost.result?.won === false, 'G: the loss fixture did not lose');
  if (process.env.MOTION !== 'reduce') await shot('G-moment-lost');
  await storyCard(story.after('gut', false)[0].key, 'G-loss');
  await page.tap('#storyNext');
  await openScreen('end');

  // H. Follow the first-run exercises by touch. Advance the game's clock only while waiting for waves and collection.
  const tapPoint = ({ x, y }) => page.touchscreen.tap(x, y);
  const choose = async n => {
    const s = await state();
    if (s.sel !== n && s.niches[n]) { await tapPoint(s.niches[n]); await wait(350); }
  };
  const clear = async () => {
    const s = await state();
    if (s.sel !== null) { await tapPoint(s.niches[s.sel]); await wait(350); }
  };
  const pressTwice = async id => { await page.tap(`#${id}`); await wait(250); if (await page.locator(`#${id}`).isVisible() && await page.locator(`#${id}`).isEnabled()) await page.tap(`#${id}`, { timeout: 3000 }).catch(() => {}); await wait(250); };
  const lessonFit = async (name, button = null, point = false) => {
    const problem = await textFits('#trainingText');
    must(!problem, `${name}: training text ${problem}`);
    must(await fits('#trainingSkip') === '', `${name}: Skip training is cut off`);
    const s = await state();
    const p = point ? s.trainingPoint : await page.locator(button ?? '#trainingSkip').boundingBox();
    must(!!p, `${name}: missing marked control`);
    if (!p) return;
    const target = point ? p : { x: p.x + p.width / 2, y: p.y + p.height / 2 };
    const covers = await page.evaluate(({ x, y, point, button }) => {
      const hits = document.elementsFromPoint(x, y);
      if (point && hits.some(el => ['trainingNote', 'card', 'toast'].includes(el.id))) return true;
      return point ? hits[0]?.id !== 'c' : !hits[0]?.closest(button);
    }, { ...target, point, button: button ?? '#trainingSkip' });
    must(!covers, `${name}: a card covers the marked control`);
    await shot(name);
  };
  const waitLesson = async (goal, captureWave = false) => {
    for (let i = 0; i < 120; i++) {
      const s = await state();
      if (goal(s.training)) return s.training;
      if (s.screen !== 'play') throw new Error('training run ended before the requested step');
      const a = s.training?.action;
      if (a?.t === 'grow') { await choose(a.n); await pressTwice('p_grow'); }
      else if (a?.t === 'open') { await choose(a.n); await pressTwice('p_' + a.kind); }
      else if (a?.t === 'swap') {
        await choose(a.n); await page.tap('#p_swap'); await pressTwice('p_' + a.kind);
      } else if (s.wave > 0 && !a && s.prot >= sim.COST.rush && s.training?.key !== 'watch') {
        const free = s.pools.findIndex(p => p === null);
        if (free >= 0) { await choose(free); await pressTwice('p_rush'); }
      }
      const next = await advance('idle', 1);
      if (captureWave && s.wave === 0 && next.wave === 1) await shot('H-wave-start');
      await wait(30);
    }
    throw new Error('the requested training step never appeared');
  };
  const action = t => lesson => lesson?.action?.t === t;
  const teaching = key => lesson => lesson?.key === key;

  await start(trainingOn);
  await playSeeded();
  await openScreen('play');
  const first = await waitLesson(action('open'));
  await lessonFit('H-open-spot', null, true);
  await choose(first.action.n);
  await lessonFit('H-open-control', '#p_eat');
  await pressTwice('p_eat');
  await waitLesson(teaching('watch'));
  await lessonFit('H-watch', null, true);
  await waitLesson(action('aim'), true);
  await clear();
  await lessonFit('H-collector', null, true);
  await tapPoint((await state()).trainingPoint);
  await page.waitForFunction(() => window.defenceState().training?.key === 'gather');
  await lessonFit('H-gather', null, true);
  const growing = await waitLesson(action('grow'));
  await choose(growing.action.n);
  await lessonFit('H-grow', '#p_grow');
  await pressTwice('p_grow');
  const signal = await waitLesson(action('signal'));
  await choose(signal.action.n);
  await lessonFit('H-signal', '#p_signal');
  const holdButton = await page.locator('#p_signal').boundingBox();
  await page.mouse.move(holdButton.x + holdButton.width / 2, holdButton.y + holdButton.height / 2);
  await page.mouse.down();
  await wait(1000);
  await page.mouse.up();
  const signalled = await state();
  must(signalled.zones > 0 && signalled.wave < 6, 'H: holding Signal did not turn it on before wave 6');
  await waitLesson(action('preview'));
  await lessonFit('H-preview', '#wavePreview');
  await page.tap('#wavePreview');
  await lessonFit('H-preview-read', '#wavePreview');
  await page.tap('#wavePreview');
  await waitLesson(action('call'));
  await clear();
  await wait(550); // the tray returns the status control with a short tap-through guard
  await lessonFit('H-call', '#status');
  const calledFrom = (await state()).wave;
  await page.tap('#status');
  await lessonFit('H-call-confirm', '#status');
  await page.tap('#status');
  // The confirmation lapses after a few seconds, and the screenshot above takes part of them: ask again if it did.
  for (let n = 0; n < 3 && !(await page.waitForFunction(wave => window.defenceState().wave > wave, calledFrom, { timeout: 4000 }).then(() => true, () => false)); n++) { await page.tap('#status'); await wait(300); await page.tap('#status'); }
  must((await state()).wave > calledFrom, 'H: the taught Call did not bring the wave');
  must(await page.waitForFunction(() => localStorage.getItem('defence:training:done:v1') === '1', null, { timeout: 8000 }).then(() => true, () => false), `H: training was not marked done after the Call (${JSON.stringify((await state()).training)})`);

  await start(trainingOn);
  await playSeeded();
  await openScreen('play');
  await choose((await waitLesson(action('open'))).action.n);
  const beforeSkip = await page.locator('#p_eat').boundingBox();
  await page.tap('#trainingSkip');
  const afterSkip = await page.locator('#p_eat').boundingBox();
  must(!(await state()).training && JSON.stringify(beforeSkip) === JSON.stringify(afterSkip), 'H: skipping training moved the build control or left a lesson open');

  // I. Shield unlock, block, and expiry. A spawned capsule starts a few seconds before the vessel.
  const trained = full('gut', 8);
  await start({ ...run(trained), ...trainingOn, 'defence:training:run:v1': JSON.stringify({ seed: trained.seed, status: 'active' }) });
  await page.tap('#play');
  await openScreen('play');
  await page.waitForFunction(() => window.defenceState().training?.key === 'guard');
  await page.waitForSelector('#guard', { state: 'visible', timeout: 5000 }).catch(async () => { await shot('I-shield-missing'); console.log('guard hidden', JSON.stringify(await page.evaluate(() => ({ g: document.querySelector('#guard').hidden, slot: document.querySelector('#guardSlot').hidden, st: window.defenceState() }))).slice(0, 900)); });
  await lessonFit('I-shield-unlock', '#guard');
  const vessel = (await state()).trainingPoint;
  must(vessel !== null && vessel.y > VH / 2 && vessel.y < VH - 96, 'I: the training ring misses the visible vessel');
  const block = full('airway', 4);
  sim.spawnFoe(block, 'cap', 0, sim.laneLength(0, 'airway') - 52);
  const blockFixture = structuredClone(block);
  must(act(blockFixture, { t: 'guard' }), 'I: the block fixture cannot shield the vessel');
  for (let i = 0; i < 10 * sim.TPS && !blockFixture.guard?.used; i++) step(blockFixture);
  must(blockFixture.guard?.used, 'I: the capsule cannot reach this fixture’s shield');
  await start({ ...C(held(['gut'])), ...run(block) });
  await page.tap('#play');
  await openScreen('play');
  await page.tap('#guard');
  await page.waitForFunction(() => /(?:blocked|önledi|durdurdu)/i.test(document.getElementById('guardNotice').textContent));
  await shot('I-shield-blocked');

  const expires = full('airway', 4);
  await start({ ...C(held(['gut'])), ...run(expires) });
  await page.tap('#play');
  await openScreen('play');
  await page.tap('#guard');
  await advance('idle', sim.GUARD.secs);
  await page.waitForFunction(() => /(?:faded|söndü)/i.test(document.getElementById('guardNotice').textContent));
  await shot('I-shield-expired');
} catch (e) { bad.push(`the walk broke: ${e.message.split('\n')[0]}`); }
await browser.close(); server.close();
console.log(JSON.stringify(res, null, 1)); console.log('errors', JSON.stringify(errs)); console.log('failed', JSON.stringify(bad));
process.exit(bad.length || errs.length ? 1 : 0);
