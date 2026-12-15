// Live extras through the real page: a wrong catch sticks, the bin takes it, Toss costs coins, a second wrong one tips
// the tray, R starts over, and the old card still comes with the setting on "card". Has assertions; prints PASS or FAIL.
//   PLAYWRIGHT=<node_modules with playwright> VW=390 VH=844 [LOC=tr-TR] node live.mjs <path to experiments> <shots dir> [tag]
import { createServer } from 'node:http'; import { readFile, mkdir } from 'node:fs/promises'; import { join, normalize } from 'node:path'; import { createRequire } from 'node:module';
const root = process.argv[2], out = process.argv[3], tag = process.argv[4] ?? 'live'; await mkdir(out, { recursive: true });
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', glb: 'model/gltf-binary', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', mp3: 'audio/mpeg', svg: 'image/svg+xml' };
const server = createServer(async (req, res) => { let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[p.split('.').pop()] ?? 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); } });
await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(process.env.PLAYWRIGHT + '/x.js'); const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] });
const VW = +(process.env.VW || 390), VH = +(process.env.VH || 844);
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, hasTouch: true, locale: process.env.LOC ?? 'en-US' });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
await page.route('**/lab/**', r => r.fulfill({ status: 204, body: '' }));
const sim = await import(join(root, 'kitchen/sim.js')); const beats = JSON.parse(await readFile(join(root, 'kitchen/story/beats.json'), 'utf8'));
const TIER = 4, save = sim.newSave(); Object.assign(save, { tier: TIER, day: 22, coins: 310, served: 96, tutorial: true, sound: false, dayAtTier: 9 });
for (let t = 1; t <= TIER; t++) for (const [k, v] of Object.entries(sim.TIERS[t].needs ?? {})) save.built[k] = Math.max(save.built[k], v);
const story = { seen: beats.filter(b => b.rank <= TIER).map(b => b.id), open: [], done: beats.filter(b => b.mission).map(b => b.mission.id), choice: {} };
const st = () => page.evaluate(() => window.kitchenState()); const shot = n => page.screenshot({ path: `${out}/${tag}-${VW}-${n}.png` });
const y = Math.round(VH * 0.71); let px = 195; const fails = [], res = {};
const check = (ok, what, got) => { if (!ok) fails.push(got === undefined ? what : `${what} (got ${JSON.stringify(got)})`); };
async function openDay(extra) {
  await page.goto(`${base}/kitchen/`);
  await page.evaluate(([s, story, extra]) => { localStorage.clear(); localStorage.setItem('kitchen-save', JSON.stringify(s)); localStorage.setItem('kitchen:hint', '1'); localStorage.setItem('kitchen-story', JSON.stringify(story)); if (extra) localStorage.setItem('kitchen-extra', extra); }, [save, story, extra]);
  await page.reload(); await page.waitForFunction(() => window.kitchenState?.()?.screen === 'menu', null, { timeout: 90000 }); await page.waitForTimeout(600);
  await page.evaluate(() => document.getElementById('play').click());
  for (let i = 0; i < 80; i++) { const s = await st(); if (s.phase === 'catch') break; await page.evaluate(() => document.querySelector('#storyBtns button')?.click()); await page.evaluate(() => window.kitchenCall(0)); await page.waitForTimeout(250); }
  check((await st()).phase === 'catch', 'reached a catch', (await st()).phase);
  px = VW / 2; await page.mouse.move(px, y);
}
const toCatch = async () => { for (let i = 0; i < 400; i++) { const s = await st(); if (s.phase === 'catch' && s.screen === 'play') return; await page.evaluate(() => { document.querySelector('#storyBtns button')?.click(); window.kitchenCall(0); }); if (['chop', 'blend', 'ring', 'close', 'micro'].includes(s.phase)) { await page.evaluate(() => window.kitchenAim?.()); await page.keyboard.press('Space'); } if (s.phase === 'fry') { await page.keyboard.down('Space'); await page.waitForTimeout(500); await page.keyboard.up('Space'); } await page.waitForTimeout(120); } }; /* cook whatever the last order turned into, then call the next guest */
// Stand under the lowest thing the ticket does not want until something is wrong on the tray.
async function wrong(until) { for (let i = 0; i < 600; i++) { const s = await st(); if (until(s)) return s; const bad = s.items.filter(it => !((s.need?.[it.id] ?? 0) > (s.got?.[it.id] ?? 0)) && it.x * sim.BIN_SIDE < 0.3).sort((p, q) => p.y - q.y)[0]; const want = bad ? bad.x : 0.25 * -sim.BIN_SIDE; px = Math.max(5, Math.min(VW - 5, px + (want - s.tray) * VW * 0.12)); await page.mouse.move(px, y);   /* steer by what the tray reports: the pointer-to-lane scale differs by screen and the tray trails */
  /* never near the bin: that would bin it */ await page.waitForTimeout(40); } return st(); }
const rect = id => page.evaluate(id => { const e = document.getElementById(id), b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, shown: getComputedStyle(e).display !== 'none' && b.width > 0 }; }, id);
const apart = (p, q) => p.r <= q.l || q.r <= p.l || p.b <= q.t || q.b <= p.t, inside = r => r.l >= 0 && r.t >= 0 && r.r <= VW && r.b <= VH;

await openDay('live');
let s = await wrong(s => s.stuck || s.phase !== 'catch'); check(!!s.stuck, 'a wrong catch sticks', s.stuck); check(s.extra == null && s.screen === 'play', 'play did not stop', [s.extra, s.screen]);
await page.waitForTimeout(250); await shot('1-stuck');
{ const toss = await rect('liveToss'), tip = await rect('liveTip'), ticket = await rect('ticket'), bin = await rect('bin');
  check(toss.shown && tip.shown && bin.shown, 'Toss, Start over and the bin show', { toss: toss.shown, tip: tip.shown, bin: bin.shown });
  check(inside(toss) && inside(tip), 'both buttons are on screen', { toss, tip }); check(apart(toss, ticket) && apart(tip, ticket), 'the buttons clear the ticket', { toss, tip, ticket });
  check(toss.b - toss.t >= 44 && tip.b - tip.t >= 44, 'both buttons are at least 44 px tall', [toss.b - toss.t, tip.b - tip.t]); check(bin.l >= 0 && bin.r <= VW, 'the bin is on screen', bin); res.rects = { toss, tip, ticket, bin }; }
// a second wrong one tips the tray
{ const r0 = s.restarts; s = await wrong(k => k.restarts > r0 || k.phase !== 'catch' || !k.stuck); check(s.restarts === r0 + 1 && !s.stuck, 'a second wrong one tips the tray and the order starts over', { restarts: [r0, s.restarts], stuck: s.stuck, got: s.got, phase: s.phase, tray: s.tray, coins: s.coins, need: s.need }); await page.waitForTimeout(200); await shot('2-tipped'); }
await toCatch(); s = await wrong(s => s.stuck || s.phase !== 'catch'); check(!!s.stuck, 'a wrong catch sticks again', s.stuck);
const coins0 = s.coins, re0 = s.restarts;
await page.mouse.move(sim.BIN_SIDE < 0 ? 2 : VW - 2, y); s = await (async () => { for (let i = 0; i < 80; i++) { const k = await st(); if (!k.stuck) return k; await page.waitForTimeout(40); } return st(); })();
check(!s.stuck, 'held at the bin it comes off'); check(s.coins === coins0, 'for free', [coins0, s.coins]); check(s.restarts === re0 || s.restarts === re0 + 1, 'restarts sane', s.restarts);
check(!(await rect('liveToss')).shown, 'the buttons leave with it');
// Toss: pay
await toCatch(); s = await wrong(s => s.stuck || s.phase !== 'catch'); if (s.stuck) { const c0 = s.coins, got0 = JSON.stringify(s.got); await page.tap('#liveToss'); await page.waitForTimeout(150); const k = await st(); res.cost = c0 - k.coins; check(!k.stuck, 'Toss takes it off'); check(c0 - k.coins === sim.payCost(save), 'Toss costs the shown price', [c0 - k.coins, sim.payCost(save)]); check(JSON.stringify(k.got) === got0 || k.phase !== 'catch', 'Toss keeps the rest', [got0, k.got]); } else check(false, 'second wrong catch never came');
// R starts over
await toCatch(); s = await wrong(s => s.stuck || s.phase !== 'catch'); if (s.stuck) { const r0 = s.restarts; await page.keyboard.press('r'); await page.waitForTimeout(150); const k = await st(); check(k.restarts === r0 + 1 && !k.stuck, 'R starts the order over', [r0, k.restarts, k.stuck]); }
// pause while stuck: nothing moves, the buttons do nothing
await toCatch(); s = await wrong(s => s.stuck || s.phase !== 'catch'); if (s.stuck) { await page.keyboard.press('p'); await page.waitForTimeout(200); const c0 = (await st()).coins; await page.evaluate(() => document.getElementById('liveToss').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); const k = await st(); check(k.paused && k.coins === c0 && !!k.stuck, 'Toss does nothing under the pause card', { paused: k.paused, coins: [c0, k.coins], stuck: k.stuck }); await page.evaluate(() => document.getElementById('quit').click()); await page.waitForTimeout(400); check(!(await rect('liveToss')).shown && !(await rect('bin')).shown, 'quitting clears the buttons and the bin'); }
// the old card with the setting on "card"
await openDay('card'); s = await wrong(s => s.extra || s.stuck || s.phase !== 'catch'); await page.waitForTimeout(900); const k = await st();
check(!!k.extra && !k.stuck && k.screen === 'extra', 'the setting "card" brings the old card', { extra: k.extra, stuck: k.stuck, screen: k.screen }); check(!(await rect('bin')).shown, 'no bin with the card'); await shot('3-card');
console.log(JSON.stringify(res)); console.log('errors', errs); console.log(fails.length || errs.length ? `FAIL\n${fails.join('\n')}` : 'PASS');
await browser.close(); server.close(); process.exit(fails.length || errs.length ? 1 : 0);
