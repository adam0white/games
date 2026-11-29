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
// The owner's notes of 2026-11-29 afternoon: a loading Play button that says it is loading; a rank that is not ready
// lights up what it needs; a shift number picks the shift and only the Rush button starts it; the setting is explained.
// 1. Loading: hold the guest models back and read the Play button while it waits.
let hold = true; await page.route('**/models/people/**', async r => { while (hold) await new Promise(d => setTimeout(d, 50)); await r.continue(); });
await page.reload(); await page.waitForSelector('html.ready', { timeout: 60000 }); await page.waitForTimeout(1500);
const L = await page.evaluate(() => { const b = document.getElementById('play'); return { text: b.textContent, dis: b.disabled, op: getComputedStyle(b).opacity, load: b.style.getPropertyValue('--load'), stripes: getComputedStyle(b, '::after').animationName }; });
console.log('loading', JSON.stringify(L)); await shot('loading');
assert.ok(/^Loading \d+%$/.test(L.text) && L.dis && L.op === '1' && L.stripes === 'loadStripe', 'the waiting Play button says it is loading, with a number and moving stripes');
assert.ok(parseInt(L.load) >= 50, 'the room models are in, so it is past half: ' + L.load);
hold = false; await page.waitForFunction(() => window.kitchenState?.()?.screen === 'menu', null, { timeout: 60000 });
const P = await page.evaluate(() => ({ text: document.getElementById('play').textContent, dis: document.getElementById('play').disabled }));
assert.ok(!P.dis && !/Loading/.test(P.text), 'ready: the Play button is back: ' + P.text);
// 2. Shop: a Diner saving for the Bistro without a microwave or a third tray.
await page.evaluate(() => { localStorage.setItem('kitchen-save', JSON.stringify({ v: 1, coins: 40, tier: 1, day: 3, served: 9, best: 60, tutorial: true, sound: false, dayAtTier: 1, built: { tray: 2, knife: 1, stove: 1, micro: 0, blender: 0, tables: 1 } })); localStorage.setItem('kitchen-rush', JSON.stringify({ plays: 3, rung: 2, rungs: { 0: 3, 1: 2 } })); });
await page.reload(); await page.waitForFunction(() => window.kitchenState?.()?.screen === 'menu', null, { timeout: 60000 });
await page.locator('#toShop').click(); await page.waitForTimeout(500);
await page.locator('#starGo').click(); await page.waitForTimeout(250);
const F = await page.evaluate(() => [...document.querySelectorAll('.flash')].map(e => e.querySelector('button[data-b]')?.dataset.b ?? e.id ?? e.className).join(' ') + ' | ' + [...document.querySelectorAll('#builds .bld.flash button[data-b]')].map(b => b.dataset.b).join(' '));
console.log('flash', F); await shot('need');
const rows = F.split(' | ')[1].split(' ');
assert.ok(rows.includes('tray') && rows.includes('micro') && rows.includes('tables'), 'the three missing buildings light up');
assert.ok(/pill/.test(F) || (await page.locator('#shopCoins').evaluate(e => e.parentElement.classList.contains('flash'))), 'the coins light up when short');
assert.equal((await st()).tier, 1, 'nothing was bought');
await page.locator('#shopBack').click(); await page.waitForTimeout(400);
// 3. Rush numbers: shift 1 is picked, nothing starts; the Rush button plays shift 1.
assert.equal((await st()).screen, 'menu');
const before = await page.locator('#rush').textContent();
await page.locator('#nights [data-rung="0"]').click(); await page.waitForTimeout(600);
let s = await st(); assert.ok(s.screen === 'menu' && !s.rush, 'a number does not start a shift');
const after = await page.locator('#rush').textContent(); console.log('rush button', JSON.stringify([before, after]));
assert.ok(/Shift 1\b/.test(after) && after !== before, 'the Rush button now names shift 1');
assert.ok(await page.locator('#nights [data-rung="0"]').evaluate(b => b.classList.contains('at')), 'the picked number is marked');
await shot('picked');
await page.locator('#rush').click(); await page.waitForFunction(() => window.kitchenState().rush, null, { timeout: 30000 });
s = await st(); assert.equal(s.rush.rung, 0, 'Rush plays the picked shift');
// 4. The setting is explained beside it.
await page.keyboard.press('Escape'); await page.waitForTimeout(300);
const N = await page.locator('#juggleNote2').textContent(); assert.ok(N.length > 20, 'the switching setting has a line that says what it does');
await shot('pausenote');
assert.deepEqual(errs, []); console.log('menu3: ok'); await browser.close(); server.close();
