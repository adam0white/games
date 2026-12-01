import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, normalize } from 'node:path'; import { createRequire } from 'node:module';
const root = process.argv[2], out = process.argv[3], tag = process.argv[4] ?? 'a';
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', glb: 'model/gltf-binary', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg', svg: 'image/svg+xml' };
const server = createServer(async (req, res) => { let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[p.split('.').pop()] ?? 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); } });
await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(process.env.PLAYWRIGHT + '/x.js'); const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] });
const VW = +(process.env.VW || 390), VH = +(process.env.VH || 844);
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, hasTouch: true, locale: process.env.LOC ?? 'en-US' });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
await page.route('**/lab/**', r => r.fulfill({ status: 204, body: '' }));
await page.goto(`${base}/kitchen/`);
const TIER = 4, SAVE = { v: 1, coins: 140, tier: TIER, day: 4, served: 9, best: 60, tutorial: true, sound: false, dayAtTier: 1, built: { tray: TIER + 1, knife: 1, stove: 1, micro: 1, blender: 1, tables: 2 } };
await page.evaluate(SAVE => { localStorage.setItem('kitchen-save', JSON.stringify(SAVE)); localStorage.setItem('kitchen:hint', '1'); localStorage.setItem('kitchen-story', JSON.stringify({ seen: 99 })); localStorage.setItem('kitchen-rush', JSON.stringify({ plays: 2 })); }, SAVE);
if (process.env.PEOPLE) await page.evaluate(v => localStorage.setItem('kitchen-people', v), process.env.PEOPLE);
await page.addInitScript(() => { window.__ft = []; let l = 0; const f = t => { if (l) window.__ft.push(t - l); l = t; if (window.__ft.length > 20000) window.__ft.shift(); requestAnimationFrame(f); }; requestAnimationFrame(f); });
await page.reload(); await page.waitForFunction(() => window.kitchenState?.()?.screen === 'menu', null, { timeout: 60000 });
const st = () => page.evaluate(() => window.kitchenState()); const shot = n => page.screenshot({ path: `${out}/${tag}-${n}.png` });
// Pause during a fist fight: the fight hides, Resume is on top, taps while paused do not count, Resume brings it back.
await page.evaluate(() => window.kitchenRush(7, 'rush', null)); await page.waitForFunction(() => window.kitchenState().rush?.line?.length >= 1, null, { timeout: 30000 });
await page.waitForTimeout(1500);
let opened = false;
for (let i = 0; i < 6 && !opened; i++) {
  const chips = await page.$$('#rail .chip:not(.gap)');
  for (const c of chips) {
    await c.click().catch(() => {}); await page.waitForTimeout(450);
    const b = await page.$('#actsList button[data-a="fight"]:not([disabled])');
    if (b) { await b.click(); opened = true; break; }
    await page.click('#actsClose').catch(() => {}); await page.waitForTimeout(200);
  }
  if (!opened) await page.waitForTimeout(1500);
}
await page.waitForTimeout(300);
const vis = id => page.evaluate(id => getComputedStyle(document.getElementById(id)).display, id);
const r = { opened, before: await vis('fight') };
await page.keyboard.press('Escape'); await page.waitForTimeout(300);
r.paused = await vis('fight');
r.top = await page.evaluate(() => { const b = document.getElementById('resume').getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.id; });
const t0 = (await st()).fight?.taps;
await page.evaluate(() => { for (let i = 0; i < 30; i++) document.getElementById('fightTap').click(); });
const t1 = (await st()).fight?.taps;
r.taps = [t0, t1]; await shot('paused'); console.log('mid', JSON.stringify(r));
await page.click('#resume'); await page.waitForTimeout(300); r.after = await vis('fight');
console.log(JSON.stringify(r), errs.slice(0, 3));
const ok = opened && r.before === 'flex' && r.paused === 'none' && r.top === 'resume' && t0 === t1 && r.after === 'flex' && !errs.length;
console.log(ok ? 'pausefight: ok' : 'pausefight: FAIL'); await browser.close(); server.close(); process.exit(ok ? 0 : 1);
