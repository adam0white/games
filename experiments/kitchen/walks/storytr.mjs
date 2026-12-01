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
// Run with LOC=tr-TR. Story in Turkish: the day-2 scene, its mission and the mission chip read in Turkish; a broken story save still starts a day.
const SAVE = { v: 1, coins: 20, tier: 0, day: 2, served: 3, best: 10, tutorial: true, sound: false, dayAtTier: 1, built: { tray: 1, knife: 1, stove: 0, micro: 0, blender: 0, tables: 1, decor: 1 } };
const run = async (story) => {
  await page.evaluate(([S, st]) => { localStorage.clear(); localStorage.setItem('kitchen-save', JSON.stringify(S)); localStorage.setItem('kitchen:hint', '1'); if (st) localStorage.setItem('kitchen-story', st); }, [SAVE, story]);
  await page.reload(); await page.waitForFunction(() => window.kitchenState?.()?.screen === 'menu', null, { timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#play.loading'), null, { timeout: 60000 }).catch(() => {});
  await page.click('#play'); await page.waitForTimeout(2500);
};
await run(JSON.stringify({ seen: ['r0d1_open'], open: [], done: [], choice: {} }));
const card = await page.evaluate(() => ({ shown: getComputedStyle(document.getElementById('story')).display, who: document.getElementById('storyWho').textContent, lines: document.getElementById('storyLines').textContent, mission: document.getElementById('storyMission').textContent }));
console.log(JSON.stringify(card)); await page.screenshot({ path: `${out}/${tag}-card.png` });
const ok1 = card.shown === 'block' && /Görev/.test(card.mission) && !/Gus wants/.test(card.mission) && !/Carrot sticks/.test(card.lines);
for (let i = 0; i < 4; i++) { const b = await page.$('#storyBtns button'); if (!b || !(await b.isVisible())) break; await b.click(); await page.waitForTimeout(500); }
await page.waitForTimeout(1500);
const chip = await page.evaluate(() => document.getElementById('mission').textContent); console.log('chip', chip);
await page.screenshot({ path: `${out}/${tag}-chip.png` });
await run(JSON.stringify({ seen: [], open: [{ id: 'x', text: '<img src=x onerror=window.__x=1>', goal: { type: 'serve', n: '<b>' }, got: 0, reward: 1 }, 5], special: { day: 2, textTpl: 9 } }));
const broke = await page.evaluate(() => ({ screen: window.kitchenState().screen, x: window.__x ?? 0 }));
console.log('broken save', JSON.stringify(broke), 'errors', errs.slice(0, 3));
const ok = ok1 && !/Gus wants/.test(chip) && broke.screen === 'play' && !broke.x && !errs.length;
console.log(ok ? 'storytr: ok' : 'storytr: FAIL'); await browser.close(); server.close(); process.exit(ok ? 0 : 1);
