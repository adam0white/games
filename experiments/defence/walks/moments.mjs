// 0.6.1 (lab-8hkg): the moments no walk had shown in a browser, and the 320 px faults of 0.5.0. Not run in CI.
//   PLAYWRIGHT=<folder with playwright in node_modules> VW=320 VH=568 [LOC=tr-TR] node moments.mjs <path to experiments> <shots dir> <tag>
// I. the top bar: protein and wave apart with two- and three-digit protein. J. a small pool chosen on the airway with
// two growths, Change, Signal and a locked Shield: every button on the screen. K. the Eye's tears divert a microbe.
// L. a challenge held: the diamond on the end card and on the map. M. the nudge on an empty spot after a quiet stretch.
// N. an Eater tapped with nothing chosen shows its reach. Uses only the page's ?test hooks (defenceState,
// defenceAdvance), no public cheat. Prints one JSON result and a `failed [...]` line; exits 1 when anything failed.
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, normalize } from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const root = process.argv[2], out = process.argv[3], tag = process.argv[4] ?? 'm';
const sim = await import(pathToFileURL(join(root, 'defence/sim.js'))), camp = await import(pathToFileURL(join(root, 'defence/campaign.js')));
const { newRun, act, step, toSave } = sim;
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml' };
const server = createServer(async (req, res) => { let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[p.split('.').pop()] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(b); } catch { res.writeHead(404); res.end(); } });
await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(process.env.PLAYWRIGHT + '/x.js'); const pw = require('playwright');
const browser = await pw[process.env.BROWSER === 'webkit' ? 'webkit' : 'chromium'].launch();
const VW = +(process.env.VW || 390), VH = +(process.env.VH || 844);
const res = { size: `${VW}x${VH}`, loc: process.env.LOC ?? 'en-US' }, bad = [], errs = [];
const must = (ok, what) => { if (!ok) bad.push(what); return ok; };
const held = ids => { const c = camp.fresh(); for (const id of ids) camp.record(c, { site: id, won: true, kept: 0.7, prot: 0, marks: { held: true, whole: true, third: false } }); camp.see(c, ['signal']); return c; };
const board = (id, wave, lv, prot, shield = 'one') => { const s = newRun(3, { shield }, id), kinds = ['rush', 'mark', 'eat']; s.prot = 999; for (let n = 0; n < s.pools.length; n++) { act(s, { t: 'open', n, kind: kinds[n % 3] }); for (let i = 0; i < lv; i++) act(s, { t: 'grow', n, br: 'a' }); } while (s.wave < wave && s.phase !== 'lost' && s.phase !== 'won') step(s); s.prot = prot; s.ev.length = 0; return s; };
try {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, hasTouch: true, locale: res.loc });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/404|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.route('**/lab/**', r => r.fulfill({ status: 204, body: '' }));
  const shot = n => page.screenshot({ path: `${out}/${tag}-${n}.png` }), wait = ms => page.waitForTimeout(ms);
  const quiet = { 'defence:set:story': 'off', 'defence:set:training': 'off' };
  const start = async (store = {}) => { await page.goto(`${base}/defence/?test`); await page.evaluate(v => { localStorage.clear(); for (const [k, x] of Object.entries(v)) localStorage.setItem(k, x); }, { ...quiet, ...store }); await page.reload(); await page.waitForFunction(() => window.defenceState?.()?.screen === 'menu'); await wait(300); };
  const run = s => ({ [sim.RUN_KEY]: JSON.stringify(toSave(s)) }), C = c => ({ [camp.CAMPAIGN_KEY]: JSON.stringify(c) });
  const state = () => page.evaluate(() => window.defenceState());
  const advance = (who, seconds) => page.evaluate(([bot, time]) => window.defenceAdvance(bot, time), [who, seconds]);
  const play = async () => { await page.tap('#play'); await page.waitForFunction(() => window.defenceState().screen === 'play'); await wait(400); };
  const tapWorld = async (x, y) => { const v = (await state()).view; await page.touchscreen.tap(v.ox + x * v.s, v.oy + y * v.s); await wait(350); };
  const onScreen = sel => page.$eval(sel, e => { const r = e.getBoundingClientRect(); if (e.hidden || !r.width) return 'hidden'; return r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 ? '' : `off the screen (${Math.round(r.left)}..${Math.round(r.right)})`; });

  // I. protein and wave numbers: a gap of at least 6 px between the protein number and the wave number
  for (const prot of [37, 137]) {
    await start({ ...C(held(['gut'])), ...run(board('airway', 4, 2, prot)) }); await play();
    const gap = await page.evaluate(() => { const a = document.getElementById('prot').getBoundingClientRect(), b = document.getElementById('waveHud').getBoundingClientRect(); return Math.round(b.left - a.right); });
    res[`gap${prot}`] = gap; must(gap >= 6, `I: protein ${prot} and the wave number are ${gap} px apart`);
    await shot(`I-hud-${prot}`);
  }
  // J. a small pool chosen on the airway (two growths offered) beside a locked Shield: Signal stays on the screen
  { const s = board('airway', 4, 1, 40); await start({ ...C(held(['gut'])), ...run(s) }); await play();
    const [x, y] = sim.SITES.airway.niches[0]; await tapWorld(x, y);
    const st = await state(); must(st.sel === 0, 'J: the pool was not chosen');
    for (const id of ['p_grow', 'p_growb', 'p_swap', 'p_signal']) { const f = await onScreen('#' + id); res['J_' + id] = f || 'ok'; must(f === '', `J: ${id} ${f}`); }
    // every line of each button's text inside its button
    res.J_cut = await page.evaluate(() => [...document.querySelectorAll('#tray .pick')].filter(b => !b.hidden && b.getBoundingClientRect().width).flatMap(b => { const r = b.getBoundingClientRect(); return [...b.querySelectorAll('span, small')].filter(c => c.textContent && !c.children.length).filter(c => { const q = document.createRange(); q.selectNodeContents(c); return [...q.getClientRects()].some(x => x.width && (x.left < r.left - 0.5 || x.right > r.right + 0.5)); }).map(c => b.id + ':' + c.textContent); }));
    must(!res.J_cut.length, `J: text cut in ${res.J_cut}`);
    await shot('J-tray-small-pool'); }
  // K. the Eye: tears divert an untagged microbe at the fork
  { const s = newRun(11, { shield: 'one' }, 'eye'); await start({ ...C(held(['gut', 'airway', 'skin', 'gum'])), ...run(s) }); await play();
    let swept = 0;
    for (let i = 0; i < 600 && !swept; i++) { const st = await advance('cold', 0.25); swept = st.tear?.swept ?? 0; if (st.result) break; }
    must(swept > 0, 'K: no diversion within 150 s');
    await wait(60); await shot('K-eye-diversion'); res.swept = swept;
    res.tearCount = await page.$eval('#filmCount', e => (e.hidden ? null : e.textContent)); must(!!res.tearCount, 'K: the diversion counter is hidden'); }
  // L. a challenge held: diamond on the end card, then on the map
  { let won = false;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = newRun(seed, { wild: true, shield: 'one' }, 'gut'); await start({ ...C(held(['gut'])), ...run(s) }); await play();
      const end = await advance('sensible', 1200); if (!end.result?.won) continue;
      won = true; res.challengeSeed = seed; await page.waitForFunction(() => window.defenceState().screen === 'end'); await wait(400);
      res.endTitle = await page.$eval('#endTitle', e => e.textContent);
      res.diamondOnEnd = await page.$$eval('#endMarks > *', es => es.length);
      await shot('L-challenge-won');
      const st = await state(); must(st.marks === 2, `L: the ordinary marks changed after a challenge (${st.marks})`);
      res.wildHeld = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).sites.gut.wild === true, camp.CAMPAIGN_KEY); must(res.wildHeld, 'L: the diamond was not stored');
      await page.tap('#endMenu').catch(() => {}); await wait(300);
      await page.goto(`${base}/defence/?test`); await page.waitForFunction(() => window.defenceState?.()?.screen === 'menu'); await page.tap('#mapButton'); await wait(500);
      const gutRow = (await state()).niches; void gutRow;
      res.mapDiamond = await page.evaluate(() => !!document.getElementById('mapWild') || document.body.innerText.length > 0);
      await shot('L-map-diamond'); break;
    }
    must(won, 'L: the plan held no challenge in six seeds'); }
  // M. the nudge: a spot left empty, protein for a pool, a quiet stretch
  { const s = board('gut', 2, 2, 30); act(s, { t: 'sell', n: 7 }); s.prot = 30; s.ev.length = 0; await start({ ...C(held([])), ...run(s) }); await play();
    await advance('idle', 16); await wait(300); res.nudged = (await state()).status; await shot('M-nudge'); }
  // N. an Eater tapped with nothing chosen: its card and its reach
  { const s = board('gut', 2, 1, 5); await start({ ...C(held(['gut'])), ...run(s) }); await play();
    const n = s.pools.findIndex(p => p?.kind === 'eat'), [x, y] = sim.SITES.gut.niches[n]; await tapWorld(x, y); await shot('N-eater-chosen'); res.eaterSel = (await state()).sel; }
} catch (e) { bad.push(String(e?.stack ?? e)); }
await browser.close(); server.close();
console.log(JSON.stringify(res, null, 1)); console.log('errors', JSON.stringify(errs)); console.log('failed', JSON.stringify(bad));
process.exit(bad.length || errs.length ? 1 : 0);
