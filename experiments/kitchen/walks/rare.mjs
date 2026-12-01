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
await page.goto(`${base}/kitchen/?recipe=egg`);
// Rare visitors and strict guests (tester t1, 2026-12-01). Every guest orders eggs (one fry step); the walk lifts the pan too
// early, so each dish misses the green. STRICT=off must not throw. Prints one JSON line and ok or FAIL.
const SAVE = { v: 1, coins: 200, tier: 1, day: 5, served: 12, best: 60, tutorial: true, sound: false, dayAtTier: 2, built: { tray: 2, knife: 1, stove: 1, micro: 0, blender: 0, tables: 2, decor: 1 } };
await page.evaluate(([S, strict]) => { localStorage.clear(); localStorage.setItem('kitchen-save', JSON.stringify(S)); localStorage.setItem('kitchen:hint', '1'); localStorage.setItem('kitchen-story', JSON.stringify({ seen: 99 })); localStorage.setItem('kitchen-strict', strict); }, [SAVE, process.env.STRICT ?? 'on']);
await page.reload(); await page.waitForFunction(() => window.kitchenState?.()?.screen === 'menu', null, { timeout: 60000 });
await page.waitForFunction(() => !document.querySelector('#play.loading'), null, { timeout: 60000 }).catch(() => {});
const rs = () => page.evaluate(() => window.kitchenRareState()); const shot = n => page.screenshot({ path: `${out}/${tag}-${n}.png` });
const wf = (f, a, ms = 25000) => page.waitForFunction(f, a, { timeout: ms }).then(() => true).catch(() => false);
await page.evaluate(() => { window.kitchenCritic(); window.kitchenRobber(); });
await page.tap('#play');
const callNext = async () => { for (let i = 0; i < 150; i++) { await page.tap('#storyBtns button', { timeout: 200 }).catch(() => {}); if (await page.evaluate(() => window.kitchenCall(0))) return true; await page.waitForTimeout(200); } return false; };
// The story's daily special can swap a dish for a chop-only one: then chop slowly, so the dish misses three stars.
const slowChop = async () => { await page.waitForTimeout(6000); for (let k = 0; k < 60; k++) { if ((await rs()).phase !== 'chop') return true; await page.tap('#storyBtns button', { timeout: 100 }).catch(() => {}); await page.evaluate(() => { document.activeElement?.blur(); window.kitchenAim(); }); await page.keyboard.press(' '); await page.waitForTimeout(250); } return false; };
const badFry = async () => { await page.evaluate(() => window.kitchenSkipCatch()); if (!await wf(() => ['fry', 'chop'].includes(window.kitchenRareState().phase))) return false; if ((await rs()).phase === 'chop') return slowChop(); for (let k = 0; k < 4; k++) { await page.waitForTimeout(300); await page.tap('#storyBtns button', { timeout: 200 }).catch(() => {}); await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.down(' '); const went = await wf(() => window.kitchenRareState().fry > 0.15, null, 3000); await page.keyboard.up(' '); if (went) return true; } return false; /* a story card mid-day takes Space: close it and press again */ };
const res = { strict: process.env.STRICT ?? 'on' };
// Guest 1: an ordinary guest, a raw egg.
res.call1 = await callNext(); await wf(() => window.kitchenRareState().phase === 'catch');
res.fry1 = await badFry();
res.g1 = await wf(() => ['thrown', 'ring', 'serve', 'open'].includes(window.kitchenRareState().phase)) && await rs();
if (res.g1?.thrown) { await page.waitForTimeout(250); await shot('strict'); }
// Ring up: Space on the register until the guest has gone.
for (let i = 0; i < 60; i++) { const ph = (await rs()).phase; if (!['thrown', 'serve', 'ring', 'open', 'close', 'leave'].includes(ph)) break; if (ph === 'ring' || ph === 'close') { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press(' '); } await page.waitForTimeout(250); }
// The robber comes in after the first guest.
res.rob = await wf(() => window.kitchenRareState().robber === 'flex', null, 40000);
if (res.rob) {
  await page.waitForTimeout(1500); await shot('robber');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300); res.robPaused = await page.evaluate(() => [window.kitchenState().screen, getComputedStyle(document.getElementById('robber')).display]);
  await page.tap('#resume'); await page.waitForTimeout(300); res.robResumed = (await rs()).robber;
  const before = (await rs()).coins;
  if (process.env.ROB === 'fight') { await page.tap('#rob_fight'); await page.waitForTimeout(300); await page.evaluate(() => window.kitchenFight(true)); await page.waitForTimeout(1600); const after = await rs(); res.robFight = { before, after: after.coins, stolen: after.stolen }; }
  else { await page.focus('#rob_give'); await page.keyboard.press('Enter'); await page.waitForTimeout(400); /* the keyboard works on the card */ const after = await rs(); res.robGive = { before, after: after.coins, stolen: after.stolen }; }
}
// Guest 2: the famous chef. The heart beats; a raw egg costs half the coins.
res.call2 = await callNext(); await wf(() => window.kitchenRareState().phase === 'catch');
res.critic = await rs(); await page.waitForTimeout(700); await shot('critic');
const before2 = (await rs()).coins;
if (process.env.GIVEUP) {   // one Catch again, then the button says Give up
  await page.evaluate(() => window.kitchenExtra()); await page.waitForTimeout(300); res.btn1 = await page.textContent('#restart'); await page.tap('#restart'); await page.waitForTimeout(400);
  await page.evaluate(() => window.kitchenExtra()); await page.waitForTimeout(300); res.btn2 = await page.textContent('#restart'); await shot('giveup'); await page.tap('#restart');
  res.fry2 = res.btn1 === 'Catch again' && res.btn2 === 'Give up';
} else { res.fry2 = await badFry(); if (!res.fry2) res.fry2At = await page.evaluate(() => ({ ...window.kitchenRareState(), story: document.getElementById('story')?.style.display, screen: window.kitchenState().screen, active: document.activeElement?.id })); }
res.verdict = await wf(() => window.kitchenRareState().phase === 'verdict') && await rs(); await page.waitForTimeout(200); await shot('verdict');
res.before2 = before2;
console.log(JSON.stringify(res).slice(0, 300)); console.log('errors', errs.slice(0, 5));
const on = res.strict === 'on';
const ok = res.call1 && res.fry1 && (on ? res.g1.thrown && res.g1.strict && res.g1.price === 5 : !res.g1.thrown && !res.g1.strict)
  && res.rob && res.robPaused[0] === 'paused' && res.robPaused[1] === 'none' && res.robResumed === 'flex'
  && (process.env.ROB === 'fight' ? res.robFight.after > res.robFight.before && res.robFight.stolen === 0 : res.robGive.after < res.robGive.before && res.robGive.stolen === res.robGive.before - res.robGive.after)
  && res.fry2 && res.critic.critic && res.critic.heart && res.verdict && res.verdict.criticTook > 0 && res.verdict.criticTook === Math.floor((res.verdict.coins + res.verdict.criticTook) / 2) && !res.verdict.heart && !errs.length;
if (!ok) console.log(JSON.stringify(res, null, 1));
console.log(ok ? 'rare: ok' : 'rare: FAIL'); await browser.close(); server.close(); process.exit(ok ? 0 : 1);
