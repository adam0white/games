// The menu: coin pill, the cog and its settings, the Shop name, and styles opened by rank. Asserts; prints "cog: ok".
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
const simj = await import('../sim.js');
const menuAt = async (tier, extra = {}) => { await page.evaluate(([S, tier, extra]) => { localStorage.removeItem('kitchen-look'); for (const [k, v] of Object.entries(extra.ls ?? {})) localStorage.setItem(k, v); localStorage.setItem('kitchen-save', JSON.stringify({ ...S, tutorial: true, tier, day: 7, dayAtTier: 1, coins: 180, ...(extra.save ?? {}) })); }, [simj.newSave(), tier, extra]); await page.reload(); await page.waitForFunction(() => window.kitchenState?.()?.screen === 'menu', null, { timeout: 60000 }); await page.waitForTimeout(500); };
const q = () => page.evaluate(() => { const r = id => { const e = document.getElementById(id), b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height), shown: b.width > 0 && getComputedStyle(e).visibility !== 'hidden', text: e.textContent.trim() }; }; return { bal: r('menuBal'), pill: r('menuCoins'), cog: r('cog'), set: r('menuSet'), look: r('look1'), next: r('lookNext'), shop: r('toShop'), play: r('play'), rush: r('rush'), line: r('menuLine'), notice: !!document.querySelector('.lab-notice'), vh: innerHeight, vw: innerWidth, expanded: document.getElementById('cog').getAttribute('aria-expanded'), label: document.getElementById('cog').getAttribute('aria-label'), lookKey: localStorage.getItem('kitchen-look') }; });
const tr = (process.env.LOC ?? '').startsWith('tr');
// Rank 0: balance on top, settings hidden, Shop named Shop.
await menuAt(0); let m = await q(); await shot('1-closed');
assert.equal(m.bal.text, '180'); assert.ok(m.pill.shown && m.pill.top < m.play.top, 'coin pill above the Day button');
assert.ok(m.line.top < m.play.top && m.line.left >= m.pill.right && m.line.right <= m.cog.left && m.line.text.length > 2, 'rank beside the balance'); assert.ok(m.cog.shown && m.cog.w >= 44 && m.cog.h >= 44 && m.cog.left > m.pill.right, 'cog at the right, finger sized');
assert.equal(m.set.shown, false, 'settings start hidden'); assert.equal(m.expanded, 'false'); assert.equal(m.label, tr ? 'Ayarlar' : 'Settings');
assert.equal(m.shop.text, tr ? 'Dükkân' : 'Shop'); assert.ok(!/180/.test(m.line.text), 'the rank line no longer repeats coins');
for (const k of ['play', 'rush', 'shop']) assert.ok(m[k].bottom <= m.vh && m[k].left >= 0 && m[k].right <= m.vw, k + ' on screen with settings closed');
res.closed = { play: m.play.bottom, rush: m.rush.bottom, shop: m.shop.bottom, vh: m.vh, notice: m.notice };
// Open the cog.
assert.equal(await page.evaluate(() => document.getElementById('menuSet').inert), true, 'closed settings cannot be focused');
{ // The settings open as a panel over the card: it scales in over several frames, and no menu button moves.
  const before = await q();
  await page.evaluate(() => { window.__h = []; const f = () => { const r = document.getElementById('menuSet').getBoundingClientRect(); window.__h.push([Math.round(r.width), ['play', 'rush', 'toShop', 'menuCoins'].map(i => Math.round(document.getElementById(i).getBoundingClientRect().top)).join(',')]); if (window.__h.length < 40) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await page.tap('#cog'); await page.waitForTimeout(800); const h = await page.evaluate(() => window.__h); const ws = [...new Set(h.map(x => x[0]))], end = ws.at(-1);
  assert.ok(ws.filter(v => v > 0 && v < end).length >= 3, 'the panel grows over frames: ' + ws); assert.equal(new Set(h.map(x => x[1])).size, 1, 'no menu button moves while the panel opens: ' + [...new Set(h.map(x => x[1]))]);
  const after = await q(); for (const k of ['play', 'rush', 'shop']) assert.equal(after[k].top, before[k].top, k + ' stays put'); res.grow = ws.slice(0, 10);
  const set = after.set; assert.ok(set.top >= 0 && set.bottom <= after.vh && set.left >= 0 && set.right <= after.vw, 'the panel fits on screen: ' + JSON.stringify(set));
}
m = await q(); await shot('2-open'); assert.equal(await page.evaluate(() => document.getElementById('menuSet').inert), false);
assert.equal(m.set.shown, true); assert.equal(m.expanded, 'true'); assert.ok(m.cog.top >= 0 && m.cog.bottom <= m.vh, 'the cog stays on screen while settings are open: ' + m.cog.top); assert.ok(await page.evaluate(() => !!document.querySelector('#menuSet input[type=checkbox]')), 'the record switch is behind the cog'); assert.ok(m.look.shown && m.next.text.length > 5, 'next-style line shown');
res.open = { next: m.next.text, setBottom: m.set.bottom };
// Rank 0 cycles three styles and returns.
const seen = []; for (let i = 0; i < 4; i++) { await page.tap('#look1'); await page.waitForTimeout(150); seen.push((await q()).lookKey); }
assert.deepEqual(seen.slice(0, 3).sort(), ['diner', 'storybook', 'toon'].sort(), 'rank 0 has the three free styles: ' + seen); assert.equal(seen[3], seen[0]); res.rank0 = seen;
await page.tap('#cog'); await page.waitForTimeout(450); assert.equal((await q()).set.shown, false, 'cog closes');
await page.tap('#cog'); await page.waitForTimeout(400); await page.mouse.click(5, 5); await page.tap('h1', { force: true }).catch(() => {}); await page.waitForTimeout(400); assert.equal((await q()).set.shown, false, 'a tap outside the panel closes it');
await page.tap('#cog'); await page.waitForTimeout(400); await page.tap('#toShop', { force: true }); await page.waitForTimeout(400); { const z = await page.evaluate(() => [window.kitchenState().screen, document.getElementById('menuSet').classList.contains('open')]); assert.deepEqual(z, ['menu', false], 'the dismissing tap closes the panel and does not also open the shop'); }
await page.tap('#cog'); await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForTimeout(300); assert.equal((await q()).set.shown, false, 'Escape closes the panel');
// A locked shift explains itself on its own line, not in the top bar.
await page.tap('#nights .pip[data-lock]'); await page.waitForTimeout(200); { const l = await page.evaluate(() => ({ lock: document.getElementById('lockLine').textContent, w: document.getElementById('lockLine').scrollWidth <= innerWidth, line: document.getElementById('menuLine').textContent })); assert.ok(l.lock.length > 8 && l.w, 'lock line'); assert.equal(l.line, (await q()).line.text); res.lock = l.lock; }
// Shop title.
await page.tap('#toShop'); await page.waitForTimeout(400); const title = await page.evaluate(() => document.querySelector('.shopTop h2').textContent); assert.equal(title, tr ? 'Dükkân' : 'Shop'); await shot('3-shop');
// Rank 2 adds two; a kept style above rank stays.
await menuAt(2); await page.tap('#cog'); const s2 = new Set(); for (let i = 0; i < 9; i++) { await page.tap('#look1'); await page.waitForTimeout(120); s2.add((await q()).lookKey); }
assert.deepEqual([...s2].sort(), ['comic', 'diner', 'diorama', 'storybook', 'toon'], 'rank 2: ' + [...s2]); res.rank2 = [...s2];
await menuAt(0, { ls: { 'kitchen-look': 'balloon' } }); await page.tap('#cog'); await page.waitForTimeout(200); m = await q(); assert.equal(m.lookKey, 'balloon', 'a style already chosen is kept'); assert.ok(m.next.text.length > 12 && !/(Every|Bütün)/.test(m.next.text), 'rank 0 still names a next style: ' + m.next.text); { const k = new Set(); for (let i = 0; i < 5; i++) { await page.tap('#look1'); await page.waitForTimeout(120); k.add((await q()).lookKey); } assert.deepEqual([...k].sort(), ['balloon', 'diner', 'storybook', 'toon'], 'the kept style stays in the cycle: ' + [...k]); } res.kept = m.look.text;
await menuAt(5); await page.tap('#cog'); await page.waitForTimeout(200); m = await q(); const s5 = new Set(); for (let i = 0; i < 10; i++) { await page.tap('#look1'); await page.waitForTimeout(120); s5.add((await q()).lookKey); } assert.equal(s5.size, 8); res.all = (await q()).next.text;
// Loading: while the card can be seen, nothing on it moves or changes size.
for (const tier of [1]) { await page.addInitScript(() => { window.__log = []; let last = ''; const f = () => { const card = document.querySelector('#menu .card'); if (card && +getComputedStyle(card).opacity > 0 && performance.now() < 3000) { const s = ['menuCoins', 'menuLine', 'cog', 'play', 'rush', 'nights', 'toShop'].map(i => { const r = document.getElementById(i).getBoundingClientRect(); return [r.top, r.left, r.width, r.height].map(Math.round).join(','); }).join(' ') + ' ' + Math.round(card.getBoundingClientRect().height); if (s !== last) { window.__log.push(Math.round(performance.now()) + 'ms ' + s); last = s; } } requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await menuAt(tier); await page.waitForTimeout(3000); const log = await page.evaluate(() => window.__log); assert.equal(log.length, 1, 'the visible menu never shifts while loading:\n' + log.join('\n')); res.load = log[0].split(' ')[0]; }
// Before the tutorial there is no balance to show.
await menuAt(0, { save: { tutorial: false, coins: 0 } }); m = await q(); assert.equal(m.pill.shown, false, 'no pill before the tutorial'); assert.ok(m.cog.shown);
console.log(JSON.stringify(res, null, 1)); assert.deepEqual(errs, []); console.log('cog: ok');
await browser.close(); server.close();
