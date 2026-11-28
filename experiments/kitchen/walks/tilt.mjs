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
// The tray's lean is its lag, drawn (2026-11-28). A Rush at the start of the gradient and one at rank 10: the lean at
// rest, during a steady sweep of the finger, half a second after it stops, and held against the edge of the screen.
const menu = () => page.waitForFunction(() => window.kitchenState?.()?.screen === 'menu', null, { timeout: 60000 });
const sim = await import('../sim.js');
const sweep = async (from, to, ms) => { const n = Math.round(ms / 16); let max = 0; const t0 = Date.now(); for (let i = 0; i <= n; i++) { await page.mouse.move(from + (to - from) * i / n, y); const w = t0 + (i + 1) * 16 - Date.now(); if (w > 0) await page.waitForTimeout(w); if (i > n / 2) max = Math.max(max, Math.abs((await st()).lean)); } return { max: +max.toFixed(3), ms: Date.now() - t0 }; };
for (const [k, tier, day, lag] of [['start', 0, 1], ['rank10', 10, 60], ['rank10light', 10, 60, 'light']]) {
  await page.evaluate(lag => { if (lag) localStorage.setItem('kitchen-traylag', lag); else localStorage.removeItem('kitchen-traylag'); }, lag ?? null);
  await page.evaluate(([SAVE, tier, day]) => { localStorage.setItem('kitchen-save', JSON.stringify({ ...SAVE, tutorial: true, tier, day, dayAtTier: tier ? 4 : 0, coins: 100, built: { tray: 1, knife: 1, stove: 1, micro: 1, blender: 1, tables: 2, decor: 1 } })); }, [sim.newSave(), tier, day]);
  await page.reload(); await menu(); await begin(12); await calib();
  await page.mouse.move(sx(-0.5), y); await page.waitForTimeout(700); const r = { grade: (await st()).grade, rest: (await st()).lean };
  r.sweep = await sweep(sx(-0.5), sx(0.5), 600); const stopAt = Date.now(); await page.waitForTimeout(500); r.afterStop = (await st()).lean; await shot(`${k}-rest`);
  await page.mouse.move(sx(-0.2), y); await page.waitForTimeout(400); await page.mouse.move(VW - 1, y); await page.waitForTimeout(80); await shot(`${k}-lean`); await page.waitForTimeout(700); const e = await st(); r.edge = { lean: e.lean, tray: e.tray };
  res[k] = r;
}
res.ratio = +(res.rank10.sweep.max / res.start.sweep.max).toFixed(2); res.lightRatio = +(res.rank10light.sweep.max / res.start.sweep.max).toFixed(2);
// the setting through the pause card
await page.tap('#pause'); await page.waitForTimeout(400); const b0 = await page.$eval('#lag2', e => e.innerText); await page.$eval('#lag2', e => e.click()); await page.waitForTimeout(200);
res.toggle = { before: b0, after: await page.$eval('#lag2', e => e.innerText), stored: await page.evaluate(() => localStorage.getItem('kitchen-traylag')) };
await page.tap('#quit').catch(() => page.$eval('#quit', e => e.click())); await page.waitForTimeout(900); res.menuLean = (await st()).lean;
console.log(JSON.stringify(res)); console.log('errors', errs);
const bad = [];
for (const k of ['start', 'rank10', 'rank10light']) { const r = res[k]; if (Math.abs(r.rest) > 0.002) bad.push(`${k}: leans at rest`); if (!(r.sweep.max > 0.02 && r.sweep.max <= 0.25)) bad.push(`${k}: sweep lean ${r.sweep.max}`); if (Math.abs(r.afterStop) > 0.02) bad.push(`${k}: still leaning after a stop`); if (Math.abs(r.edge.lean) > 0.002) bad.push(`${k}: leans against the edge`); }
if (!(res.ratio > 1.5)) bad.push('rank 10 does not lean further than the start'); if (Math.abs(res.lightRatio - 1) > 0.1) bad.push('light is not the first-day tray');
if (res.toggle.before === res.toggle.after || res.toggle.stored !== 'heavy') bad.push('the pause card button does not switch the setting');
if (Math.abs(res.menuLean) > 0.002) bad.push('a lean is left on the menu'); if (errs.length) bad.push('page errors');
if (bad.length) { console.log('FAILED', bad); process.exitCode = 1; } else console.log('tilt: ok');
await browser.close(); server.close();
