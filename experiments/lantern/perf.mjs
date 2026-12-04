// Round seventeen: where a modifier's frame time goes, in a real browser. Not part of CI (it needs Playwright and a few minutes):
//   PLAYWRIGHT=<dir with playwright> node experiments/lantern/perf.mjs [ids,ids|none ...] [--view=2d,3d,first] [--secs=8] [--cpu=6] [--size=414x774] [--profile]
// Round eighteen-B: an entry look:<id>=<step> in a stack sets a page knob (extras.js), e.g. look:wire=on,look:stars=2000; each line also
// gives the median time between frames.
// For each stack and view it opens a story night (night 12, a returning player's save) in headless Chromium at the size and CPU throttle
// given, keeps the boat alive (hearts and a grace are refilled each frame, so the run stays in play the whole window; the river and the
// modifiers still run) and reports, per frame: the rAF callback's work (median and p95, ms, performance.now around every rAF callback),
// the 2D canvas calls made (fills, strokes, paths, gradients, every CanvasRenderingContext2D method call) and the WebGL draw calls.
// With --profile it also prints the functions with the most self time (Chrome's sampling profiler). Wall-clock numbers here are
// noisy; the counted work (calls per frame) is what scripts/lantern-round17.test.mjs pins in node.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), flag = (k, d) => args.find(a => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const stacks = args.filter(a => !a.startsWith('--')).map(a => a === 'none' ? [] : a.split(','));
if (!stacks.length) stacks.push([], ['tide'], ['spark'], ['duet'], ['gale'], ['moonless'], ['drought'], ['oneheart'], ['restless'], ['ice'], ['skittish'], ['tide', 'gale', 'restless']);
const views = flag('view', '2d,3d').split(','), secs = Number(flag('secs', 8)), cpu = Number(flag('cpu', 6)), [W, H] = flag('size', '414x774').split('x').map(Number), profile = args.includes('--profile');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (path.endsWith('/')) path += 'index.html';
  try { const file = join(root, path); if (!file.startsWith(root)) throw 0; const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch();
// Counts every 2D context call and WebGL draw, and times every rAF callback. Installed before the page's own scripts.
const counting = () => {
  const c = window.__perf = { frames: [], calls: 0, draws: 0, on: false };
  for (const P of [CanvasRenderingContext2D.prototype]) for (const k of Object.getOwnPropertyNames(P)) {
    const d = Object.getOwnPropertyDescriptor(P, k); if (typeof d.value !== 'function' || k === 'constructor') continue;
    const f = d.value; P[k] = function (...a) { c.calls++; return f.apply(this, a); };
  }
  for (const P of [WebGL2RenderingContext.prototype]) for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) { const f = P[k]; P[k] = function (...a) { c.draws++; return f.apply(this, a); }; }
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(now => {
    const a = performance.now(), calls = c.calls, draws = c.draws; cb(now);
    if (!c.on) return;
    const f = c.frames.at(-1)?.[3] === now ? c.frames.at(-1) : c.frames[c.frames.push([0, 0, 0, now]) - 1]; // every callback of one frame adds up
    f[0] += performance.now() - a; f[1] += c.calls - calls; f[2] += c.draws - draws;
  });
};
const q = (xs, p) => { const v = [...xs].sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(p * v.length))] ?? NaN; };
console.log(`size ${W}x${H}, cpu x${cpu}, ${secs} s a cell; ms is rAF work; calls and draws are per frame (median)`);
console.log('view | stack | frames | ms median | ms p95 | 2D calls | GL draws | frame interval median ms');
for (const view of views) for (const ids of stacks) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await page.addInitScript(counting);
  await page.goto(`${base}/lantern/?lang=en`);
  await page.evaluate(([view, ids]) => {
    localStorage.clear();
    const set = { 'lantern-night': '12', 'lantern-tutorial': '1', 'lantern-hint': '1', 'lantern-bank': '40', 'lantern-howto-seen': '1', 'lantern-music': '0', 'lantern-sound': '0', 'lantern-view': view, 'lantern-name': 'Ada', 'lantern:set:howto': '0' };
    for (const id of ids) if (id.startsWith('look:')) { const [k, v] = id.slice(5).split('='); set[`lantern:set:look_${k}`] = v; } else set[`lantern:set:mod_${id}`] = '1';
    for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
  }, [view, ids]);
  await page.goto(`${base}/lantern/?lang=en`);
  await page.waitForFunction(() => window.lanternState?.().screen === 'menu');
  const cdp = await page.context().newCDPSession(page);
  await page.click('#play');
  await page.waitForFunction(() => window.lanternState().playing);
  await page.evaluate(() => { const keep = () => { const s = window.lanternSim?.(); if (s && !s.over) { s.hearts = 9; s.safe = Math.max(s.safe, 1); if (s.light < 0.3 && !s.mods?.includes('spark')) s.light = 0.6; } requestAnimationFrame(keep); }; keep(); });
  await page.waitForTimeout(800);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (profile) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  await page.evaluate(() => { window.__perf.frames = []; window.__perf.on = true; });
  await page.waitForTimeout(secs * 1000);
  const frames = await page.evaluate(() => { window.__perf.on = false; return window.__perf.frames; });
  const playing = await page.evaluate(() => window.lanternState().playing);
  let top = '';
  if (profile) {
    const { profile: p } = await cdp.send('Profiler.stop'), self = new Map(), dt = new Map();
    for (let i = 0; i < p.samples.length; i++) dt.set(p.samples[i], (dt.get(p.samples[i]) ?? 0) + (p.timeDeltas[i] ?? 0));
    let all = 0; for (const n of p.nodes) { const t = dt.get(n.id) ?? 0, cf = n.callFrame, k = `${cf.functionName || '(anon)'} ${cf.url.split('/').pop()}:${cf.lineNumber + 1}`; if (cf.functionName === '(idle)' || cf.functionName === '(program)') continue; all += t; self.set(k, (self.get(k) ?? 0) + t); }
    top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, t]) => `    ${(100 * t / all).toFixed(1)}% ${k}`).join('\n');
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const ms = frames.map(f => f[0]);
  console.log(`${view} | ${ids.join('+') || 'none'} | ${frames.length}${playing ? '' : ' (left play)'} | ${q(ms, 0.5).toFixed(2)} | ${q(ms, 0.95).toFixed(2)} | ${q(frames.map(f => f[1]), 0.5)} | ${q(frames.map(f => f[2]), 0.5)} | ${q(frames.slice(1).map((f, i) => f[3] - frames[i][3]), 0.5).toFixed(2)}`);
  if (top) console.log(top);
  await page.close();
}
await browser.close(); server.close();
