// Fix round for 0.4.0, cold play 8: what a phone showed cut or run together, measured in a real browser. The top bar's
// captions (none over another, none under the pause button, none cut, "known" still there at 320 wide), the Signal
// button's two lines inside the button, the Guard slot, the Mend button, the film counter on the gum, the pause panel's
// last row on the screen, and the map's lines for the place just held. Runs are built with the game's own sim and stored the way the page stores them. Not run in CI.
//   PLAYWRIGHT=<folder with playwright in node_modules> VW=320 VH=568 [LOC=tr-TR] [BROWSER=webkit] node layout.mjs <path to experiments> <shots dir> <tag>
// Prints one JSON result, an `errors [...]` line and a `failed [...]` line; exits 1 when anything is listed. One walk at a time.
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, normalize } from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const root = process.argv[2], out = process.argv[3], tag = process.argv[4] ?? 'a';
const sim = await import(pathToFileURL(join(root, 'defence/sim.js'))), camp = await import(pathToFileURL(join(root, 'defence/campaign.js')));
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
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, hasTouch: true, locale: process.env.LOC ?? 'en-US' });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/404|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.route('**/lab/**', r => r.fulfill({ status: 204, body: '' }));
  const shot = n => page.screenshot({ path: `${out}/${tag}-${n}.png` }), wait = ms => page.waitForTimeout(ms);
  const menu = () => page.waitForFunction(() => window.defenceState?.()?.screen === 'menu', null, { timeout: 30000 });
  const start = async (store = {}) => { await page.goto(`${base}/defence/?test`); await page.evaluate(v => { localStorage.clear(); for (const [k, x] of Object.entries(v)) localStorage.setItem(k, x); }, store); await page.reload(); await menu(); await wait(400); };
  const run = s => ({ [sim.RUN_KEY]: JSON.stringify(toSave(s)) }), C = c => ({ [camp.CAMPAIGN_KEY]: JSON.stringify(c) });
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
} catch (e) { bad.push(`the walk broke: ${e.message.split('\n')[0]}`); }
await browser.close(); server.close();
console.log(JSON.stringify(res, null, 1)); console.log('errors', JSON.stringify(errs)); console.log('failed', JSON.stringify(bad));
process.exit(bad.length || errs.length ? 1 : 0);
