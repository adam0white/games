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
// Switching freely (a Rush setting): the setting turns it on, nothing goes to the stove by itself, Sky leaves a live dish
// untouched, the sky falls while away, Back returns to the same station, and a fry left on the heat burns with the button red.
await page.locator('#cog').click(); await page.waitForTimeout(400);
const en = !process.env.LOC || process.env.LOC.startsWith('en'), one = await page.locator('#juggle1').textContent();
if (en) assert.equal(one, 'Rush: one dish at a time');
await page.locator('#juggle1').click(); const two = await page.locator('#juggle1').textContent(); assert.notEqual(two, one); if (en) assert.equal(two, 'Rush: switch freely');
assert.equal(await page.evaluate(() => localStorage.getItem('kitchen-juggle')), 'juggle');
await page.locator('#cog').click(); await page.waitForTimeout(300);
await begin(5); await calib();
assert.ok((await st()).rush.juggle, 'the shift took the setting');
const tap = async () => { const b = await page.locator('#swap').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(120); };
const live = s => s.cook && !s.cook.over && ['chop', 'fry', 'micro', 'blend'].includes(s.phase);
const r = { waited: false, left: 0, untouched: 0, fell: false, caughtAway: 0, back: 0, burnt: false, served0: 0, kinds: [] };
const fry = async () => { await page.keyboard.down('Space'); for (let i = 0; i < 400; i++) { const k = await st(); if (k.phase !== 'fry' || !k.cook || k.cook.over || k.cook.d >= (k.cook.band[0] + k.cook.band[1]) / 2) break; await page.waitForTimeout(15); } await page.keyboard.up('Space'); };
const work = async s => {
  if (s.phase === 'fry') await fry();
  else if (s.phase === 'chop') { await page.evaluate(() => window.kitchenAim?.()); await page.keyboard.press('Space'); }
  else if (s.phase === 'micro') { if (s.cook.p >= s.cook.band[0] + 0.02 && s.cook.p <= s.cook.band[1] - 0.02) await page.keyboard.press('Space'); }
  else await page.keyboard.press('Space');
};
const t0 = Date.now(); let shots = 0;
while (Date.now() - t0 < 170000 && !(r.back >= 2 && r.burnt)) {
  let s = await st(); if (s.screen !== 'play' || s.rush?.over) break;
  if (s.phase === 'sky' && s.rush.swap === 'cook') {
    if (!r.waited) { await page.waitForTimeout(700); s = await st(); assert.equal(s.phase, 'sky', 'nothing goes to the stove by itself'); assert.ok(s.rush.swapShown && /cook/.test(s.rush.swapCls)); r.waited = true; if (!shots++) await shot('cook'); }
    await tap(); continue;
  }
  if (live(s) && !s.rush.away && (r.back < 2 || (s.phase === 'fry' && !r.burnt))) {
    const burnRun = r.back >= 2 && s.phase === 'fry';
    if (s.phase === 'fry') { await page.keyboard.down('Space'); for (let i = 0; i < 200; i++) { const k = await st(); if (k.cook.d > 0.12 || k.cook.over) break; await page.waitForTimeout(15); } }
    s = await st(); if (!live(s)) { await page.keyboard.up('Space'); continue; }
    const at = { phase: s.phase, recipe: s.recipe, kind: s.cook.kind };
    if (r.left === 0) await shot('station');
    await tap(); await page.keyboard.up('Space'); r.left++;
    let a = await st(); assert.equal(a.phase, 'sky'); assert.equal(a.rush.away, at.phase); assert.ok(a.cook && !a.cook.over, 'the tap that left did not finish the step (' + at.kind + ')'); r.untouched++;
    const ys = a.rush.items.map(i => i.y).join(); const tray0 = a.rush.tray?.length ?? 0;
    const until = Date.now() + (burnRun ? 20000 : 3500);
    while (Date.now() < until) {
      a = await st();
      if (a.rush.items.map(i => i.y).join() !== ys) r.fell = true;
      const it = a.rush.items.filter(i => i.owner != null).sort((p, q) => p.y - q.y)[0]; if (it) await page.mouse.move(Math.max(5, Math.min(VW - 5, sx(it.x))), y);
      if (burnRun && /good/.test(a.rush.swapCls) && !r.good) { r.good = true; await shot('good'); }
      if (burnRun && /burn/.test(a.rush.swapCls)) { await shot('burn'); break; }
      await page.waitForTimeout(60);
    }
    r.caughtAway += Math.max(0, (a.rush.tray?.length ?? 0) - tray0);
    if (burnRun) assert.ok(/burn/.test(a.rush.swapCls) && a.cook.d > a.cook.band[1], 'a fry left on the heat reaches the burn zone and the button says so');
    if (r.back === 0) await shot('away');
    await tap(); a = await st();
    assert.equal(a.phase, at.phase, 'Back returns to the same station'); assert.equal(a.recipe, at.recipe); assert.equal(a.cook.kind, at.kind); assert.ok(!a.rush.away);
    r.back++; r.kinds.push(at.kind);
    if (burnRun) { for (let i = 0; i < 40; i++) { a = await st(); if (a.cook?.over || a.phase !== 'fry') break; await page.waitForTimeout(30); } r.burnt = true; assert.ok(a.cook?.over || a.phase !== 'fry', 'the burnt fry is judged on return'); }
    continue;
  }
  if (s.phase === 'sky') { const it = s.rush.items.filter(i => i.owner != null).sort((p, q) => p.y - q.y)[0]; if (it) await page.mouse.move(Math.max(5, Math.min(VW - 5, sx(it.x))), y); }
  else if (live(s)) await work(s);
  await page.waitForTimeout(45);
}
const end = await st(); r.served0 = end.rush?.served ?? 0;
console.log(JSON.stringify(r));
assert.ok(r.waited && r.back >= 2 && r.untouched >= 2, 'left and came back at least twice');
assert.ok(r.fell, 'the sky fell while the dish was left');
assert.ok(r.burnt, 'a fry was left to burn'); assert.ok(r.good, 'the button turned green in the band before it turned red');
assert.ok(r.served0 >= 1, 'dishes are still served');
await page.keyboard.press('Escape'); await page.waitForTimeout(300); assert.equal((await st()).screen, 'paused'); assert.equal(await page.locator('#swap').evaluate(b => getComputedStyle(b).display), 'none', 'no switch button over the pause card');
assert.deepEqual(errs, []); console.log('juggle: ok'); await browser.close(); server.close();
