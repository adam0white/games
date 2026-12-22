// Long playtest of the real page (2026-12-22 polish round): SHOTS=<dir> PLAYWRIGHT=<dir holding playwright> node play.mjs <night1|night2|night3|daily|endless|orb|still|practice> [--how=finger|mouse|keys] [--w=390 --h=844] [--tag=x] [--q=&extra] [--want=4] [--limit=ms]
// finger: PointerEvents sent on the page's own frames at a person's speed (not trusted events; for a loaded machine).
// mouse, keys: real CDP input; add --q=&labPace=0.15 so a slow machine draws at a person's speed in game time.
// Seeds a real-format save with all three nights open unless --fresh. Prints one line a level and saves screenshots.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdirSync } from 'node:fs';
const root = resolve(process.env.ROOT || new URL('../..', import.meta.url).pathname);
const OUT = process.env.SHOTS || join(tmpdir(), 'ring-play');
mkdirSync(OUT, { recursive: true });
const arg = (n, d) => (process.argv.find(a => a.startsWith(`--${n}=`)) || '').slice(n.length + 3) || d;
const MOTH = +((process.argv.find(a => a.startsWith('--moth=')) || '').slice(7) || 95);
const what = process.argv[2] || 'night2', VW = +arg('w', 390), VH = +arg('h', 844), TAG = arg('tag', what), Q = arg('q', ''), WANT = +arg('want', 4), LIMIT = +arg('limit', 420000);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  let file = resolve(root, `.${decodeURIComponent(pathname)}`);
  if (pathname.endsWith('/')) file = join(file, 'index.html');
  try { if (!file.startsWith(root + sep)) throw 0; const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body); }
  catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(d => server.listen(0, '127.0.0.1', d));
const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(import.meta.url);
const { chromium } = require(join(process.env.PLAYWRIGHT || '.', 'playwright'));
const sleep = ms => new Promise(d => setTimeout(d, ms));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await context.newPage();
const errors = [];
await context.route('**/*', r => { const u = new URL(r.request().url()); return u.origin === base || u.protocol === 'data:' || u.protocol === 'blob:' ? r.continue() : r.abort(); });
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errors.push(m.text()); });
const R = expr => page.evaluate(`(() => { const r = window.__ring; return ${expr}; })()`);
const snap = () => R('({ mode: r.mode, kind: r.kind, phase: r.phase, level: r.level, round: r.round, score: r.score, wicks: r.wicks, light: r.light, target: r.target, cleared: r.cleared, dawn: r.dawnLeft, idea: r.idea, rek: r.rekindle, counts: r.counts })');
const shot = name => page.screenshot({ path: join(OUT, `${TAG}-${name}.png`) });

// In-page finger: the machine is too loaded for CDP mouse moves (9 s a ring), so the path is walked on the page's own
// frames with PointerEvents on the canvas, at a person's speed against the game clock.
const BOT = (WANT, MOTH, SPEED) => {
  const c = document.getElementById('c'), r = window.__ring;
  const radiusAt = t => t < 0.8 ? 1.25 - 0.4 * t / 0.8 : t < 1.4 ? 0.85 + 0.15 * (t - 0.8) / 0.6 : 1;
  const lassoPath = (cx, cy, rad, vw, vh) => { const a0 = Math.atan2(vh / 2 - cy, vw / 2 - cx), pts = []; for (let t = 0; t <= 2 * Math.PI + 0.9; t += 6 / Math.max(14, rad * radiusAt(t))) { const rr = rad * radiusAt(t); pts.push([cx + Math.cos(a0 + t) * rr, cy + Math.sin(a0 + t) * rr]); } return pts; };
  const ev = (type, x, y) => c.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true }));
  function plan() {
    const cs = r.creatures(), map = r.map(), vw = innerWidth, vh = innerHeight, th = r.thorns();
    const flies = cs.filter(o => (o.kind === 'firefly' || o.kind === 'golden') && !o.scared && !o.asleep), moths = cs.filter(o => o.kind === 'moth'), orbs = cs.filter(o => o.kind === 'orb');
    const rmax = 78 * map.sc, top = map.oy + 10; let best = null;
    for (const f of flies) {
      const mates = flies.filter(o => (o.col === f.col || o.kind === 'golden') && Math.hypot(o.x - f.x, o.y - f.y) < rmax);
      let cx = mates.reduce((a, o) => a + o.x, 0) / mates.length, cy = mates.reduce((a, o) => a + o.y, 0) / mates.length;
      const other = Math.min(Infinity, ...flies.filter(o => o.kind === 'firefly' && o.col !== f.col).map(o => Math.hypot(o.x - cx, o.y - cy)));
      const limit = Math.min(rmax, other - 20 * map.sc);
      const inside = mates.filter(o => Math.hypot(o.x - cx, o.y - cy) + 16 * map.sc <= limit);
      if (!inside.length || limit < 34) continue;
      const rad = Math.min(limit, Math.max(34, Math.max(...inside.map(o => Math.hypot(o.x - cx, o.y - cy))) + 16 * map.sc));
      if (moths.some(m => Math.hypot(m.x - cx, m.y - cy) < rad * 1.25 + MOTH * map.sc)) continue;
      let bad = false; for (let k = 0; k < th.length; k += 2) if (Math.hypot(th[k] - cx, th[k + 1] - cy) < rad * 1.3 + 22 * map.sc) bad = true;
      if (bad) continue;
      if (f.col === 0 && orbs.some(o => Math.hypot(o.x - cx, o.y - cy) < rad + 12)) continue;
      cx = Math.min(vw - rad * 1.25 - 4, Math.max(rad * 1.25 + 4, cx)); cy = Math.min(vh - rad * 1.25 - 4, Math.max(top + rad * 1.25, cy));
      const n = inside.reduce((a, o) => a + (o.big ? 2 : 1), 0);
      if (!best || n > best.n) best = { cx, cy, rad, n, col: f.col };
    }
    return best && { ...best, pts: lassoPath(best.cx, best.cy, best.rad, vw, vh) };
  }
  const B = window.__bot = { log: [], drawing: false, frames: 0, slow: 0, worst: 0, idle: 0, on: true };
  let path = null, k = 0, wait = 0, last = performance.now(), before = null, n = 0, t0 = 0;
  const frame = now => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000), raw = now - last; last = now; B.frames++; if (raw > 34) B.slow++; if (raw > B.worst) B.worst = raw;
    if (!B.on || r.mode !== 'play' || r.phase !== 'play') { if (path) { ev('pointercancel', 0, 0); path = null; B.drawing = false; } return; }
    if (path) {
      k += SPEED * dt / 6 * 1; // path points are about 6 px apart
      const i = Math.min(path.length - 1, Math.floor(k));
      ev('pointermove', path[i][0], path[i][1]);
      if (i >= path.length - 1) {
        ev('pointerup', path[i][0], path[i][1]); path = null; B.drawing = false; wait = 0.22;
        const b = before, want = n, started = t0; setTimeout(() => { const a = r.counts; B.log.push({ level: r.level, round: r.round, n: want, ms: Math.round(performance.now() - started), res: a.pure > b.c.pure ? '+' + (r.score - b.score) : a.mixed > b.c.mixed ? 'MIX' : a.snaps > b.c.snaps ? 'SNAP' : (a.thorns || 0) > (b.c.thorns || 0) ? 'THORN' : (a.orbBreaks || 0) > (b.c.orbBreaks || 0) ? 'BREAK' : 'x' }); }, 150);
      }
      return;
    }
    if (wait > 0) { wait -= dt; return; }
    if (r.rekindle > 0) return;
    const p = plan(), dawn = r.dawnLeft;
    if (!p || !(r.kind === 'still' || p.n * p.n >= r.target - r.light || p.n >= WANT || (dawn < 0.5 && p.n >= 3) || (dawn < 0.3 && p.n >= 2) || dawn < 0.15)) { B.idle += dt; return; }
    path = p.pts; k = 0; n = p.n; t0 = performance.now(); before = { c: r.counts, score: r.score }; B.drawing = true;
    ev('pointerdown', path[0][0], path[0][1]);
  };
  requestAnimationFrame(frame);
};
const PLAN = () => {
  const r = window.__ring, MOTH = window.__MOTH || 95;
  const radiusAt = t => t < 0.8 ? 1.25 - 0.4 * t / 0.8 : t < 1.4 ? 0.85 + 0.15 * (t - 0.8) / 0.6 : 1;
  const lassoPath = (cx, cy, rad, vw, vh) => { const a0 = Math.atan2(vh / 2 - cy, vw / 2 - cx), pts = []; for (let t = 0; t <= 2 * Math.PI + 0.9; t += 6 / Math.max(14, rad * radiusAt(t))) { const rr = rad * radiusAt(t); pts.push([cx + Math.cos(a0 + t) * rr, cy + Math.sin(a0 + t) * rr]); } return pts; };
  const cs = r.creatures(), map = r.map(), vw = innerWidth, vh = innerHeight, th = r.thorns();
  const flies = cs.filter(o => (o.kind === 'firefly' || o.kind === 'golden') && !o.scared && !o.asleep), moths = cs.filter(o => o.kind === 'moth');
  const rmax = 70 * map.sc, top = map.oy + 10; let best = null;
  for (const f of flies) {
    const mates = flies.filter(o => (o.col === f.col || o.kind === 'golden') && Math.hypot(o.x - f.x, o.y - f.y) < rmax);
    let cx = mates.reduce((a, o) => a + o.x, 0) / mates.length, cy = mates.reduce((a, o) => a + o.y, 0) / mates.length;
    const other = Math.min(Infinity, ...flies.filter(o => o.kind === 'firefly' && o.col !== f.col).map(o => Math.hypot(o.x - cx, o.y - cy)));
    const limit = Math.min(rmax, other / (window.__SQUARE ? 1.5 : 1) - 20 * map.sc);
    const inside = mates.filter(o => Math.hypot(o.x - cx, o.y - cy) + 16 * map.sc <= limit);
    if (!inside.length || limit < 34) continue;
    const rad = Math.min(limit, Math.max(34, Math.max(...inside.map(o => Math.hypot(o.x - cx, o.y - cy))) + 16 * map.sc));
    if (moths.some(m => Math.hypot(m.x - cx, m.y - cy) < rad * 1.45 + MOTH * map.sc)) continue;
    let bad = false; for (let k = 0; k < th.length; k += 2) if (Math.hypot(th[k] - cx, th[k + 1] - cy) < rad * 1.45 + 22 * map.sc) bad = true;
    if (bad) continue;
    cx = Math.min(vw - rad * 1.25 - 30, Math.max(rad * 1.25 + 30, cx)); cy = Math.min(vh - rad * 1.25 - 80, Math.max(top + rad * 1.25 + 20, cy));
    const n = inside.reduce((a, o) => a + (o.big ? 2 : 1), 0);
    if (!best || n > best.n) best = { cx, cy, rad, n, col: f.col };
  }
  return best && { ...best, pts: lassoPath(best.cx, best.cy, best.rad, vw, vh) };
};
const log = (...a) => console.log(...a);
async function playRun(label) {
  await page.evaluate(`(${BOT})(${WANT}, ${MOTH}, ${+arg('speed', 520)})`);
  const t0 = Date.now(); let last = null, lt0 = Date.now(), shots = new Set(), c0 = null, i0 = 0;
  const line = async st => { const c = st.counts, b = await R('({ log: window.__bot.log, idle: window.__bot.idle })'); const rings = b.log.filter(x => x.level === last.level && x.round === last.round).map(x => `${x.n}→${x.res}`); log(`  ${label} L${last.level + 1}${last.round ? ' r' + last.round : ''} [${last.idea}] ${((Date.now() - lt0) / 1000).toFixed(1)}s rings ${rings.join(',')} | pure +${c.pure - c0.pure} mixed +${c.mixed - c0.mixed} snaps +${c.snaps - c0.snaps} eaten +${c.eaten - c0.eaten} thorns +${(c.thorns || 0) - (c0.thorns || 0)} | cleared ${st.cleared} wicks ${st.wicks} score ${st.score} idle ${(b.idle - i0).toFixed(1)}s`); i0 = b.idle; };
  while (Date.now() - t0 < LIMIT) {
    const st = await snap();
    if (st.mode === 'end') { if (last) await line(st); break; }
    if (st.mode !== 'play') { await sleep(100); continue; }
    if (!last || st.level !== last.level || st.round !== last.round) {
      if (last) await line(st); else c0 = st.counts;
      last = st; lt0 = Date.now(); c0 = st.counts; shots = new Set();
      await sleep(400); await shot(`L${st.level + 1}${st.round ? 'r' + st.round : ''}-a-banner`);
    }
    const name = `L${st.level + 1}${st.round ? 'r' + st.round : ''}`;
    if (!shots.has('b') && Date.now() - lt0 > 3500 && await R('window.__bot.drawing')) { shots.add('b'); await shot(`${name}-b-draw`); }
    else if (!shots.has('c') && Date.now() - lt0 > 14000) { shots.add('c'); await shot(`${name}-c-mid`); }
    await sleep(120);
  }
  await sleep(900); await shot('end');
  const end = await page.evaluate(() => ({ top: document.getElementById('endTop').textContent, title: document.getElementById('endTitle').textContent, line: document.getElementById('endLine').textContent, total: document.getElementById('total').textContent, stars: document.getElementById('stars').textContent, results: window.__ring.results.map(v => +v.toFixed(2)), fx: [...new Set(window.__ring.fx)].join(' '), bot: { frames: window.__bot.frames, slow: window.__bot.slow, worst: Math.round(window.__bot.worst), ms: window.__bot.log.map(x => x.ms).sort((a, b) => a - b)[window.__bot.log.length >> 1] } }));
  log(`  END ${label}: ${JSON.stringify(end)} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

// Real input drivers (CDP): keys, and the mouse with ?labPace so a loaded machine still draws at a person's speed in game time.
async function nodePlan() { return page.evaluate(`(${PLAN})()`); }
async function keysRing(p) {
  const cur = () => R('r.cursor()'), hold = async (key, done) => { await page.keyboard.down(key); const t = Date.now(); while (!(await done()) && Date.now() - t < 6000) await sleep(15); await page.keyboard.up(key); };
  const m = 10, x0 = p.cx - p.rad - m, y0 = p.cy - p.rad - m, x1 = p.cx + p.rad + m, y1 = p.cy + p.rad + m;
  let c = await cur();
  if (c.x < x0) await hold('ArrowRight', async () => (await cur()).x >= x0); else await hold('ArrowLeft', async () => (await cur()).x <= x0);
  c = await cur();
  if (c.y < y0) await hold('ArrowDown', async () => (await cur()).y >= y0); else await hold('ArrowUp', async () => (await cur()).y <= y0);
  await page.keyboard.press(' ');
  await hold('ArrowRight', async () => (await cur()).x >= x1);
  await hold('ArrowDown', async () => (await cur()).y >= y1);
  await hold('ArrowLeft', async () => (await cur()).x <= x0);
  await hold('ArrowUp', async () => (await cur()).y <= y0 + 4);
  if ((await cur()).down) await page.keyboard.press(' ');
}
async function mouseRing(p) {
  const pts = p.pts.filter((_, i) => i % 3 === 0);
  await page.mouse.move(pts[0][0], pts[0][1]); await page.mouse.down();
  for (let k = 1; k < pts.length; k++) await page.mouse.move(pts[k][0], pts[k][1]);
  await page.mouse.up();
}
async function realRun(label, ringFn) {
  const t0 = Date.now(); let last = null, lt0 = 0, c0 = null, rings = [], shots = 0;
  const line = st => log(`  ${label} L${last.level + 1} [${last.idea}] ${((Date.now() - lt0) / 1000).toFixed(1)}s real rings ${rings.join(',')} | pure +${st.counts.pure - c0.pure} mixed +${st.counts.mixed - c0.mixed} snaps +${st.counts.snaps - c0.snaps} | light ${last.light}/${last.target} cleared ${st.cleared} wicks ${st.wicks} score ${st.score}`);
  while (Date.now() - t0 < LIMIT) {
    const st = await snap();
    if (st.mode === 'end') { if (last) line(st); break; }
    if (st.mode !== 'play' || st.phase !== 'play') { await sleep(80); continue; }
    if (!last || st.level !== last.level) { if (last) line(st); lt0 = Date.now(); c0 = st.counts; rings = []; shots = 0; await shot(`L${st.level + 1}-a`); }
    last = st;
    if (st.rek > 0) { await sleep(40); continue; }
    const p = await nodePlan();
    if (!p || !(p.n * p.n >= st.target - st.light || p.n >= WANT || (st.dawn < 0.5 && p.n >= 3) || (st.dawn < 0.3 && p.n >= 2) || st.dawn < 0.15)) { await sleep(100); continue; }
    const d0 = Date.now(); await ringFn(p); await sleep(150);
    const a = await snap(); if (a.mode !== 'play') continue;
    rings.push(`${p.n}→${a.counts.pure > st.counts.pure ? '+' + (a.score - st.score) : a.counts.mixed > st.counts.mixed ? 'MIX' : a.counts.snaps > st.counts.snaps ? 'SNAP' : 'x'}(${Date.now() - d0}ms)`);
    if (!shots++) await shot(`L${st.level + 1}-b`);
  }
  await sleep(900); await shot('end');
  log(`  END ${label}: ${JSON.stringify(await page.evaluate(() => ({ title: document.getElementById('endTitle').textContent, line: document.getElementById('endLine').textContent, total: document.getElementById('total').textContent, results: window.__ring.results.map(v => +v.toFixed(2)), status: document.getElementById('playStatus').textContent })))} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
const SAVE = { 'ring:v1': JSON.stringify({ v: 1, sound: true, nights: 3, dawns: 2, best: 900, bestRing: 7, endless: true, endlessBest: 300, daily: {} }), 'ring:nights': JSON.stringify({ v: 1, open: 3, pick: what === 'night3' ? 2 : what === 'night2' ? 1 : 0, best: [0, 0, 0] }) };
const url = `${base}/small/ring/?hint=0&lang=en&labRunSource=agent&labNoAutoPause=1${Q}`;
await page.goto(url);
if (!process.argv.includes('--fresh')) { await page.evaluate(s => { for (const k in s) localStorage.setItem(k, s[k]); }, SAVE); await page.goto(url); }
await page.waitForFunction(() => window.__ring?.ready && window.__ring.mode === 'menu', null, { timeout: 20000 });
await shot('menu');
const btn = { still: '#still', practice: '#play', night1: '#play', night2: '#play', night3: '#play', daily: '#daily', endless: '#endless', orb: '#orb' }[what];
await page.click(btn); if (what === 'orb') { await sleep(1700); await shot('orbcard'); await page.click('#orbGo'); }
const HOW = arg('how', 'finger');
if (HOW === 'keys') { await page.evaluate(() => { window.__SQUARE = 1; }); await page.locator('#c').focus(); await realRun(what + ' keys', keysRing); }
else if (HOW === 'mouse') await realRun(what + ' mouse', mouseRing);
else await playRun(what);
if (process.argv.includes('--again')) { await page.click('#again'); await sleep(300); log('  after Again: ' + JSON.stringify(await R('({kind:r.kind,night:r.night,mode:r.mode})'))); await page.click('#pause'); await sleep(300); await shot('paused'); await page.click('#toMenu'); await sleep(300); await shot('menu-after'); }
log('  save: ' + JSON.stringify(await R('r.save()')).slice(0, 400)); log('  nights: ' + JSON.stringify(await R('r.nights()')));
log('  errors: ' + JSON.stringify(errors));
await browser.close(); server.close();
