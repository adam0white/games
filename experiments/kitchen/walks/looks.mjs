// WebKit reports model fetches cut off by this walk's own reloads as 'access control' and texture errors; those are filtered there.
// The phone check (kit/check/phone.mjs) is the clean-load check in that engine.
// Every look: the Rush ticket rail measured, a banner and a staged reward badge shot. LOOKS=a,b picks looks; BROWSER=webkit.
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, normalize } from 'node:path'; import { createRequire } from 'node:module';
const root = process.argv[2], out = process.argv[3], tag = process.argv[4] ?? 'a';
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', glb: 'model/gltf-binary', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg', svg: 'image/svg+xml' };
const server = createServer(async (req, res) => { let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[p.split('.').pop()] ?? 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); } });
await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(process.env.PLAYWRIGHT + '/x.js'); const pw = require('playwright'); const engine = process.env.BROWSER === 'webkit' ? 'webkit' : 'chromium';
const browser = await pw[engine].launch(engine === 'chromium' ? { args: ['--use-angle=metal', '--enable-gpu'] } : {});
const VW = +(process.env.VW || 390), VH = +(process.env.VH || 844);
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, hasTouch: true, locale: process.env.LOC ?? 'en-US' });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text()) && !(engine === 'webkit' && /access control checks|Couldn't load texture/.test(m.text()))) errs.push(m.text()); });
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
const menu = () => page.waitForFunction(() => window.kitchenState?.()?.screen === 'menu', null, { timeout: 60000 });
for (const look of (process.env.LOOKS || 'diner,toon,night,storybook,diorama,comic,clay').split(',')) {
  await page.evaluate(l => localStorage.setItem('kitchen-look', l), look); await page.reload(); await menu(); await page.waitForTimeout(500);
  await begin(7); await page.waitForTimeout(900);
  // The banner is staged too: the page's own markup and class, so every look shows the plate.
  await page.evaluate(() => { const b = document.getElementById('banner'); b.innerHTML = '<span class="plate">Chop!<small>Shift 1</small></span>'; b.style.display = 'block'; b.classList.add('on'); }); await page.waitForTimeout(350); await shot(look + '-1-banner'); await page.evaluate(() => document.getElementById('banner').classList.remove('on'));
  await page.waitForTimeout(1600);
  // The reward badge is staged: the page's own class on an element at the sign, shot at 0.6 s of its 1.25 s life.
  await page.evaluate(() => { const el = document.createElement('div'); el.className = 'floater gold pay'; el.textContent = '\u2605\u2605\u2605 +74'; el.style.left = innerWidth / 2 + 'px'; el.style.top = innerHeight * 0.42 + 'px'; document.getElementById('float').append(el); });
  await page.waitForTimeout(600); await shot(look + '-2-rail');
  const lane = (await st()).rush.lanePx, rb = await page.$eval('#rail', e => e.getBoundingClientRect().bottom);   // how much of the fall is below the tickets
  res[look + ' fall'] = { top: Math.round(lane[0]), tray: Math.round(lane[1]), rail: Math.round(rb), seen: +((lane[1] - Math.max(rb, lane[0])) / (lane[1] - lane[0])).toFixed(2) };
  res[look] = await page.evaluate(() => { const c = [...document.querySelectorAll('#rail .chip:not(.gap)')].map(e => e.getBoundingClientRect()); const im = [...document.querySelectorAll('#rail .need')].map(n => ({ n: n.children.length, px: Math.round(n.firstElementChild?.getBoundingClientRect().width ?? 0), wide: [...n.children].some(i => i.getBoundingClientRect().left < n.parentElement.getBoundingClientRect().left || i.getBoundingClientRect().right > n.parentElement.getBoundingClientRect().right) })); const pay = document.querySelector('.floater.pay'); return { chips: c.length, left: Math.round(Math.min(...c.map(r => r.left))), right: Math.round(Math.max(...c.map(r => r.right))), bottom: Math.round(Math.max(...c.map(r => r.bottom))), vw: innerWidth, need: im, payOpacity: pay ? +getComputedStyle(pay).opacity : null, look: localStorage.getItem('kitchen-look') }; });
}
console.log(JSON.stringify(res)); console.log('errors', errs.filter(e => !(engine === 'webkit' && /access control checks|Couldn't load texture/.test(e))));
await browser.close(); server.close();
