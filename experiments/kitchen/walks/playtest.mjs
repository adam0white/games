// A stepped-time playtest server for model players who cannot react in real time. It opens the real page from a
// mid-game save, freezes the page's clock, and advances it only when a command arrives. A model reads a screenshot,
// decides, sends one command, and gets the next screenshot. With assist on, a follower does the reflex steps (the
// catch, chop, fry, microwave, blender, register) so the player can reach and judge every card, number and button.
//
//   PLAYWRIGHT=<node_modules with playwright> node playtest.mjs <path to experiments> <shots dir> [port] [preset]
//   presets: bistro (rank 2, day 9), fine (rank 4, day 22), sky (rank 7, day 44), fresh (no save)
//
// Commands (plain GET, each answers JSON with the new screenshot path and the page's visible text):
//   /shot                         look, no time passes
//   /tap?x=&y=[&ms=600]           tap, then let ms of game time pass
//   /hold?x=&y=&ms=               press, let ms pass, release
//   /drag?x1=&y1=&x2=&y2=[&ms=400] drag over ms of game time
//   /tray?x=[&ms=300]             slide a finger to x at tray height and keep it there for ms
//   /key?k=Space[&ms=300]         press a key
//   /wait?ms=                     let time pass (at most 8000)
//   /assist?on=1|0                the follower plays the reflex steps while time passes
//   /auto[?max=40000]             with assist: run until something needs a decision (a card, a menu, a new guest to call)
//   /reset?preset=                reload from a preset save
// The follower reads the page's own test state; the model player sees only pictures and visible text.
import { createServer } from 'node:http'; import { readFile, mkdir } from 'node:fs/promises'; import { join, normalize } from 'node:path'; import { createRequire } from 'node:module';
const root = process.argv[2], out = process.argv[3], port = +(process.argv[4] || 8801); let preset = process.argv[5] || 'bistro';
await mkdir(out, { recursive: true });
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', glb: 'model/gltf-binary', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', mp3: 'audio/mpeg', svg: 'image/svg+xml', woff2: 'font/woff2' };
const files = createServer(async (req, res) => { let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[p.split('.').pop()] ?? 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); } });
await new Promise(d => files.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${files.address().port}`;
const require = createRequire(process.env.PLAYWRIGHT + '/x.js'); const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] });
const VW = +(process.env.VW || 390), VH = +(process.env.VH || 844);
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, hasTouch: true, locale: process.env.LOC ?? 'en-US' });
let page, errs = [], n = 0, assist = false, sx = null; const y = Math.round(VH * 0.71);

const sim = await import(join(root, 'kitchen/sim.js'));
// A save a player could really hold at this rank: every rank's needs met, a tray they can buy, some coins towards the next rank.
function saveAt(tier, day, coins, served) { const s = sim.newSave(); Object.assign(s, { tier, day, coins, served, best: 40 + tier * 30, tutorial: true, sound: false, dayAtTier: 3 }); for (let t = 1; t <= tier; t++) for (const [k, v] of Object.entries(sim.TIERS[t].needs ?? {})) s.built[k] = Math.max(s.built[k], v); s.built.tray = Math.max(s.built.tray, Math.min(sim.BUILDINGS.tray.max[tier], tier + 1)); return s; }
const beats = JSON.parse(await readFile(join(root, 'kitchen/story/beats.json'), 'utf8'));
const seenTo = (tier, dayAt) => beats.filter(b => b.rank < tier || (b.rank === tier && (b.day ?? 0) < dayAt)).map(b => b.id);   // the story as far as a player at this day would have read it
const PRESETS = {
  fresh: null,
  bistro: { save: saveAt(2, 9, 95, 31), rush: { plays: 2, rung: 1 } },
  fine: { save: saveAt(4, 22, 310, 96), rush: { plays: 7, rung: 4, turn: 7, done: {} } },
  sky: { save: saveAt(7, 44, 720, 240), rush: { plays: 15, rung: 8, turn: 15, done: {} } },
};
for (const P of Object.values(PRESETS)) if (P) P.story = { seen: seenTo(P.save.tier, P.save.dayAtTier), open: [], done: beats.filter(b => b.rank < P.save.tier && b.mission).map(b => b.mission.id), choice: {} };
const st = () => page.evaluate(() => window.kitchenState?.() || null);
async function open(name) {
  preset = name; if (page) await page.close(); page = await ctx.newPage(); errs = [];
  page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  await page.route('**/lab/**', r => r.fulfill({ status: 204, body: '' }));
  await page.clock.install();
  await page.goto(`${base}/kitchen/`);
  const P = PRESETS[name];
  await page.evaluate(P => { localStorage.clear(); if (!P) return; localStorage.setItem('kitchen-save', JSON.stringify(P.save)); localStorage.setItem('kitchen:hint', '1'); localStorage.setItem('kitchen-story', JSON.stringify(P.story)); localStorage.setItem('kitchen-rush', JSON.stringify(P.rush)); }, P);
  await page.reload(); await page.waitForFunction(() => window.kitchenState?.()?.screen === 'menu', null, { timeout: 90000 });
  await page.waitForTimeout(1200); await page.clock.pauseAt(await page.evaluate(() => Date.now() + 50)); sx = null;
}
const visible = () => page.evaluate(() => { const seen = el => { const r = el.getBoundingClientRect(), c = getComputedStyle(el); return r.width > 2 && r.height > 2 && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05 && r.bottom > 0 && r.top < innerHeight; }; const outp = []; const walk = el => { if (el.nodeType === 3) { const s = el.textContent.trim(); if (s) outp.push(s); return; } if (el.nodeType !== 1 || !seen(el) || el.inert) return; if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') { const r = el.getBoundingClientRect(); outp.push(`[${el.innerText.replace(/\s+/g, ' ').trim()}${el.disabled ? ' (disabled)' : ''} @${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}]`); return; } for (const c of el.childNodes) walk(c); }; walk(document.body); return outp.join(' · ').slice(0, 2500); });
async function shot(note) { const f = join(out, `${String(++n).padStart(3, '0')}.png`); await page.screenshot({ path: f }); return { png: f, size: `${VW}x${VH} css px (image is 2x)`, text: await visible(), note, errors: errs.length ? errs.slice(-3) : undefined }; }
async function calib() { await page.mouse.move(60, y); await page.clock.runFor(500); const a = (await st()).tray; await page.mouse.move(VW - 60, y); await page.clock.runFor(500); const b = (await st()).tray; if (Math.abs(b - a) > 0.01) sx = t => 60 + (t - a) / (b - a) * (VW - 120); }
const REFLEX = new Set(['catch', 'sky', 'chop', 'fry', 'micro', 'blend', 'ring', 'close', 'caught', 'enter']);
let fryDown = false;
// One 50 ms slice of the follower: what a steady hand would do in this phase.
async function follow(s) {
  if (!s || s.screen !== 'play' || s.paused) return;
  if (fryDown && s.phase !== 'fry') { await page.keyboard.up('Space'); fryDown = false; }
  if (s.phase === 'catch' || s.phase === 'sky') {
    if (!sx) await calib(); if (!sx) return;
    let want;
    if (s.rush) want = s.rush.items?.filter(i => i.owner != null).sort((p, q) => p.y - q.y)[0];
    else want = s.items.filter(i => (s.need?.[i.id] ?? 0) > (s.got?.[i.id] ?? 0)).sort((p, q) => p.y - q.y)[0];
    if (want) await page.mouse.move(Math.max(5, Math.min(VW - 5, sx(want.x))), y);
    else { const near = (s.rush ? s.rush.items ?? [] : s.items).slice().sort((p, q) => p.y - q.y)[0]; if (near) await page.mouse.move(sx(near.x) > VW / 2 ? 30 : VW - 30, y); }   // nothing wanted is falling: step out from under the lowest thing
  } else if (s.phase === 'fry' && s.cook?.band && !s.cook.over) {
    const mid = (s.cook.band[0] + s.cook.band[1]) / 2;
    if (!fryDown && s.cook.d < mid) { await page.keyboard.down('Space'); fryDown = true; } else if (fryDown && s.cook.d >= mid) { await page.keyboard.up('Space'); fryDown = false; }
  } else if (s.phase === 'micro' && s.cook?.band) { if (s.cook.p >= s.cook.band[0] && s.cook.p <= s.cook.band[1]) await page.keyboard.press('Space'); }
  else if (s.phase === 'chop') { await page.evaluate(() => window.kitchenAim?.()); await page.keyboard.press('Space'); }
  else if (s.phase === 'blend' || s.phase === 'ring' || s.phase === 'close') await page.keyboard.press('Space');
}
async function run(ms) { ms = Math.max(0, Math.min(60000, ms)); if (!assist) { await page.clock.runFor(ms); return; } for (let t = 0; t < ms; t += 50) { await follow(await st()); await page.clock.runFor(50); } }
// What a decision looks like: any card or menu, or a play phase the follower does not handle.
const decision = async () => { const s = await st(); if (!s) return 'loading'; if (s.screen !== 'play') return s.screen; if (s.rush?.sheet) return 'sheet'; if (s.wheel) return 'wheel'; if (await page.evaluate(() => { const e = document.getElementById('story'); return e && getComputedStyle(e).display !== 'none'; })) return 'story card'; if (!REFLEX.has(s.phase)) return s.phase; return null; };
const cmds = {
  shot: async () => shot(),
  tap: async q => { await page.touchscreen.tap(+q.x, +q.y); await run(+(q.ms ?? 600)); return shot(); },
  hold: async q => { await page.mouse.move(+q.x, +q.y); await page.mouse.down(); await run(+(q.ms ?? 800)); await page.mouse.up(); await run(150); return shot(); },
  drag: async q => { const ms = +(q.ms ?? 400), k = Math.max(2, Math.round(ms / 40)); await page.mouse.move(+q.x1, +q.y1); await page.mouse.down(); for (let i = 1; i <= k; i++) { await page.mouse.move(+q.x1 + (+q.x2 - +q.x1) * i / k, +q.y1 + (+q.y2 - +q.y1) * i / k); await page.clock.runFor(ms / k); } await page.mouse.up(); await run(150); return shot(); },
  tray: async q => { await page.mouse.move(+q.x, y); await run(+(q.ms ?? 300)); return shot(); },
  key: async q => { await page.keyboard.press(q.k); await run(+(q.ms ?? 300)); return shot(); },
  wait: async q => { await run(Math.min(8000, +(q.ms ?? 1000))); return shot(); },
  assist: async q => { assist = q.on === '1' || q.on === 'true'; return shot(`assist ${assist ? 'on' : 'off'}`); },
  auto: async q => { const was = assist; assist = true; const max = Math.min(120000, +(q.max ?? 40000)); let t = 0, why = null; const d0 = await decision(); await run(400); for (; t < max; t += 200) { why = await decision(); if (why && !(why === 'order' && d0 === 'order')) break; why = null; await run(200); } /* the order beat (the Wheel's window) stops once; asking again lets it pass */ assist = was; return shot(why ? `stopped after ${((t + 400) / 1000).toFixed(1)} s of game time: ${why}` : `ran ${max / 1000} s of game time without a decision`); },
  ...(process.env.PT_EVAL ? { eval: async q => ({ value: await page.evaluate(q.js) }) } : {}),   // the builder's own checks only; a blind player's server is started without it
  reset: async q => { await open(q.preset || preset); return shot(`preset ${preset}`); },
};
await open(preset);
let busy = Promise.resolve();
createServer((req, res) => { const u = new URL(req.url, 'http://x'), c = cmds[u.pathname.slice(1)]; if (!c) { res.writeHead(404); res.end('{"error":"unknown command"}'); return; } busy = busy.then(async () => { try { const r = await c(Object.fromEntries(u.searchParams)); res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(r)); } catch (e) { res.writeHead(500); res.end(JSON.stringify({ error: String(e).slice(0, 400) })); } }); }).listen(port, '127.0.0.1', () => console.log(`playtest ready on http://127.0.0.1:${port} preset ${preset}`));
process.on('SIGTERM', async () => { await browser.close(); process.exit(0); });
