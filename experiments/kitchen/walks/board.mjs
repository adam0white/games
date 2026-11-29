// Chopping: every piece and every settled bit sits on the board, not inside it. Plays a Rush shift. Asserts; prints "board: ok".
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

const res = {}; const y = Math.round(VH * 0.71);
const off = process.env.PEOPLE === 'off';
const begin = async (seed, night = 'rush') => { await page.evaluate(([a, b]) => window.kitchenRush(a, b, null), [seed, night]); await page.waitForFunction(() => window.kitchenState().rush); await page.waitForFunction(o => o ? window.kitchenState().rush?.line.length >= 3 : window.kitchenState().rush?.people >= 3, off, { timeout: 30000 }).catch(() => console.log('never three people')); await page.waitForTimeout(1600); };
const geom = async () => { const s = await st(); return { people: s.rush.people, line: s.rush.line.length, lift: s.rush.lift, tray: s.rush.trayPx, halos: s.rush.halos, clear: s.rush.halos.every(h => h.y > s.rush.trayPx), inside: s.rush.halos.every(h => h.x > 0 && h.x < VW && h.y < VH) }; };
let sx = null;
const calib = async () => { await page.mouse.move(60, y); await page.waitForTimeout(400); const a = (await st()).tray; await page.mouse.move(VW - 60, y); await page.waitForTimeout(400); const b = (await st()).tray; sx = t => 60 + (t - a) / (b - a) * (VW - 120); };
import assert from 'node:assert/strict';
const seen = {}; let worst = 9, worstBit = 9, chops = 0, radishShot = false, flew = 0;
const fit = await page.evaluate(() => window.kitchenBoardFit()); const sunk = fit.filter(f => f.old < 0); console.log('sunk the old way:', JSON.stringify(sunk.map(f => f.id + ' ' + f.old)));
assert.ok(sunk.some(f => f.id === 'radish'), 'the old placement put the radish inside the board (the reported bug)'); assert.ok(fit.every(f => f.now >= 0 && f.now < 0.01), 'every ingredient now sits on the board: ' + JSON.stringify(fit.filter(f => !(f.now >= 0 && f.now < 0.01))));
await begin(5); await calib();
const t0 = Date.now(); let last = null;
while (Date.now() - t0 < 150000 && chops < 10) {
  const s = await st(); if (s.screen !== 'play') break;
  if (s.phase === 'sky') { const it = s.rush.items.filter(i => i.owner != null).sort((p, q) => p.y - q.y)[0]; if (it) await page.mouse.move(Math.max(5, Math.min(VW - 5, sx(it.x))), y); }
  else if (s.phase === 'fry' && s.cook?.band) { await page.keyboard.down('Space'); const mid = (s.cook.band[0] + s.cook.band[1]) / 2; for (let i = 0; i < 400; i++) { const k = await st(); if (k.phase !== 'fry' || !k.cook || k.cook.d >= mid) break; await page.waitForTimeout(15); } await page.keyboard.up('Space'); await page.waitForTimeout(250); }
  else if (s.phase === 'chop') {
    const low = await page.evaluate(() => window.kitchenChopLow());
    if (low && low.pieces.length && last !== s.t) { if (!low.pieces.some(p => p.id in seen && false)) chops++; for (const p of low.pieces) { seen[p.id] = Math.min(seen[p.id] ?? 9, p.low); worst = Math.min(worst, p.low); } if (!radishShot && low.pieces.some(p => p.id === 'radish')) { radishShot = true; await page.waitForTimeout(400); await shot('radish'); } for (const b of low.bits) worstBit = Math.min(worstBit, b); }
    await page.evaluate(() => window.kitchenAim?.()); await page.keyboard.press('Space');
    for (let f = 0; f < 4; f++) { await page.waitForTimeout(40); flew = Math.max(flew, (await page.evaluate(() => window.kitchenChopLow()))?.flying ?? 0); }
  } else await page.keyboard.press('Space');
  await page.waitForTimeout(45);
}
console.log(JSON.stringify({ seen, worst, worstBit, chops, flew }));
assert.ok(flew > 0, 'cut slices fly up before they settle');
assert.ok(Object.keys(seen).length >= 2, 'pieces were chopped'); assert.ok(worst >= -0.001, 'no piece inside the board: ' + worst); assert.ok(worstBit === 9 || worstBit >= -0.001, 'no settled bit inside the board: ' + worstBit);
assert.deepEqual(errs, []); console.log('board: ok'); await browser.close(); server.close();
