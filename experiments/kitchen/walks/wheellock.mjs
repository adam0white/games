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
const shot = n => page.screenshot({ path: `${out}/${tag}-${n}.png` });
// Before the Bistro the Wheel button shows locked with the rank it opens at; a tap explains and opens nothing.
const S0 = { v: 1, coins: 20, tier: 0, day: 3, served: 6, best: 10, tutorial: true, sound: false, dayAtTier: 2, built: { tray: 1, knife: 1, stove: 0, micro: 0, blender: 0, tables: 1, decor: 1 } };
const lockRun = async (save) => {
  await page.evaluate(S => { localStorage.clear(); localStorage.setItem('kitchen-save', JSON.stringify(S)); localStorage.setItem('kitchen:hint', '1'); localStorage.setItem('kitchen-story', JSON.stringify({ seen: ['r0d1_open', 'r0d2_gus', 'r0d2_crumb', 'r0d3_note'], open: [], done: [], choice: {} })); }, save);
  await page.reload(); await page.waitForFunction(() => window.kitchenState?.()?.screen === 'menu', null, { timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#play.loading'), null, { timeout: 60000 }).catch(() => {});
  await page.click('#play');
  for (let i = 0; i < 12; i++) { const b = await page.$('#story button'); if (b && await b.isVisible()) { await b.click(); await page.waitForTimeout(400); } else break; }
  await page.waitForFunction(() => getComputedStyle(document.getElementById('wheelBtn')).display === 'flex', null, { timeout: 20000 }).catch(() => {});
  return page.evaluate(() => { const b = document.getElementById('wheelBtn'); return { shown: getComputedStyle(b).display, locked: b.classList.contains('locked'), text: b.textContent }; });
};
const a = await lockRun(S0); await shot('locked');
await page.evaluate(() => document.getElementById('wheelBtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
await page.waitForTimeout(200);
const after = await page.evaluate(() => ({ coach: document.getElementById('coachText').textContent, wheel: getComputedStyle(document.getElementById('wheel')).display }));
const b = await lockRun({ ...S0, tier: 2, built: { ...S0.built, tray: 3, micro: 1, tables: 2 } });
console.log(JSON.stringify({ a, after, b }), errs.slice(0, 3));
const ok = a.shown === 'flex' && a.locked && /🔒/.test(a.text) && /opens at|açılır/.test(after.coach) && after.wheel === 'none' && b.shown === 'flex' && !b.locked && !errs.length;
console.log(ok ? 'wheellock: ok' : 'wheellock: FAIL'); await browser.close(); server.close(); process.exit(ok ? 0 : 1);
