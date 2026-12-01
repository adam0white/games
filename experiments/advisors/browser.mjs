// Two Advisors in a real browser: every screen of a year at three sizes, in English and Turkish, and every action
// answered with sound. One browser per run (the machine may be loaded):
//
//   PLAYWRIGHT=<dir with node_modules> node experiments/advisors/browser.mjs chromium
//   PLAYWRIGHT=<dir with node_modules> node experiments/advisors/browser.mjs webkit      (iPhone 13, touch; also its 390x664)
//   SHOTS=<dir> also saves a picture of each new round-2 screen at 390x844 and 320x568.
//
// For each size and language: the menu, season 1 played to its garden (a few cards by real taps, the rest with
// advisorsPlay), a second tap on a person for the later fact, "Begin season 2", a returning person's card, season 2 to
// its garden, and a finished year's garden from a saved year. Each screen: no page error, no scroll, no two controls
// overlapping or off screen.
//
// Sound, once per browser at 390x844: each action is checked for its fx name and a counted cue (advisorsState().cues),
// and, where the audio context runs, for a level heard at a tap on the destination (peak above silence, below 0 dBFS).
// The two voices are rendered offline (OfflineAudioContext): heard, under 0 dBFS, different at no blur, one at full.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as SIM from './sim.js';
import { playYear } from './bots.mjs';

const which = process.argv[2] ?? 'chromium';
const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const pw = require('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.env.SHOTS;
if (shots) await mkdir(shots, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
    const file = join(root, p); if (!file.startsWith(root)) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

let failed = 0, passed = 0;
const ok = (cond, what) => { if (cond) passed++; else { failed++; console.log(`FAIL ${which} ${what}`); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// A tap on the audio destination: everything the page plays passes a gain node and an analyser on its way out.
const AUDIO_TAP = () => {
  window.__peak = 0;
  const Real = window.AudioContext || window.webkitAudioContext; if (!Real) return;
  class Tapped extends Real {
    constructor(...a) {
      super(...a);
      const out = super.destination, gain = this.createGain(), an = this.createAnalyser(); an.fftSize = 2048;
      gain.connect(an); gain.connect(out);
      Object.defineProperty(this, 'destination', { get: () => gain });
      const buf = new Float32Array(an.fftSize);
      setInterval(() => { an.getFloatTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v)); window.__peak = Math.max(window.__peak, m); }, 15);
    }
  }
  window.AudioContext = Tapped; if (window.webkitAudioContext) window.webkitAudioContext = Tapped;
};

const browser = await pw[which].launch(which === 'chromium' ? { args: ['--autoplay-policy=no-user-gesture-required'] } : {});
const device = which === 'webkit' ? pw.devices['iPhone 13'] : null;
if (device) console.log(`iPhone 13 profile: viewport ${JSON.stringify(device.viewport)}, touch ${device.hasTouch}, mobile ${device.isMobile}`);
async function open(size, lang, save = null, extra = '') {
  const ctx = await browser.newContext({ ...(device ?? {}), viewport: size, screen: size });
  await ctx.addInitScript(AUDIO_TAP);
  await ctx.addInitScript(save => { try { localStorage.setItem('advisors:hint', '1'); if (save && !sessionStorage.getItem('seeded')) { localStorage.setItem(save.key, save.value); sessionStorage.setItem('seeded', '1'); } } catch {} }, save);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|404/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${base}/advisors/?lang=${lang}&seed=5&labRunSource=agent${extra}`);
  await page.waitForFunction(() => window.advisorsState?.().screen === 'menu', null, { timeout: 15000 });
  return { ctx, page, errors };
}
const st = page => page.evaluate(() => window.advisorsState());
const until = (page, fn, arg, what) => page.waitForFunction(fn, arg, { timeout: 15000 }).catch(() => { throw new Error(`timed out: ${what}`); });

// no scroll; every visible control on screen, none overlapping another
async function layoutOk(page, where) {
  const r = await page.evaluate(() => {
    const vis = [...document.querySelectorAll('button, #endTitle, #endLine, .head p, select, input')].filter(el => { const b = el.getBoundingClientRect(), cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 && !el.closest('[hidden]'); });
    const rects = vis.map(el => ({ id: el.id || el.textContent.trim().slice(0, 18), b: el.getBoundingClientRect() }));
    const off = rects.filter(({ b }) => b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1).map(r => r.id);
    const over = [];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i].b, b = rects[j].b, w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 2 && h > 2 && !vis[i].contains(vis[j]) && !vis[j].contains(vis[i])) over.push(`${rects[i].id} / ${rects[j].id}`);
    }
    const se = document.scrollingElement;
    return { scroll: se.scrollHeight > innerHeight + 1 || se.scrollWidth > innerWidth + 1, off, over, squeezed: window.advisorsState().squeezed };
  });
  ok(!r.scroll, `${where}: the page scrolls`);
  ok(!r.off.length, `${where}: off screen: ${r.off.join(', ')}`);
  ok(!r.over.length, `${where}: overlapping: ${r.over.join(', ')}`);
  return r;
}
async function shot(page, size, lang, name) {
  if (!shots || !(size.width === 390 || size.width === 320) || size.height < size.width) return;
  await sleep(700);
  await page.screenshot({ path: join(shots, `${which}-${size.width}x${size.height}-${lang}-${name}.png`) });
}
const tapAt = async (page, x, y) => { if (device) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
// play acts one at a time until `stop(state)` or the season ends
async function playUntil(page, acts, from, stop) {
  let i = from;
  for (; i < acts.length; i++) { const s = await st(page); if (s.done || (stop && stop(s))) break; await page.evaluate(a => window.advisorsPlay([a]), acts[i]); }
  return i;
}

const year = playYear('random', 5); // the same seed the page plays (?seed=5)
const sizes = [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 }];
if (device) sizes.push(device.viewport); // the phone's own page area (Safari's bars taken off)
for (const size of sizes) for (const lang of ['en', 'tr']) {
  const where = `${size.width}x${size.height} ${lang}`;
  const { ctx, page, errors } = await open(size, lang);
  try {
    await layoutOk(page, `${where} menu`);
    await page.click('#play'); await until(page, () => window.advisorsState().screen === 'play', null, 'play');
    await sleep(500); await layoutOk(page, `${where} season 1 play`);
    // two cards by real taps on a light's panel
    for (let k = 0; k < 2; k++) {
      const s = await st(page);
      if (s.card && s.card.kind !== 'news' && s.card.kind !== 'winter') { const side = s.sides.left === year[0].acts[s.acts] ? 'left' : 'right'; await tapAt(page, s.panels[side].x, s.panels[side].y); }
      else await page.evaluate(() => window.advisorsPlay(['n']));
      await until(page, n => window.advisorsState().acts > n && !window.advisorsState().busy, s.acts, 'a tapped card leaves');
      await sleep(700);
    }
    let i = (await st(page)).acts;
    ok(JSON.stringify(year[0].acts.slice(0, i)) === JSON.stringify((await page.evaluate(() => JSON.parse(localStorage.getItem('advisors:season:v2')).seasons[0].acts)).slice(0, i)), `${where}: taps made the bot's choices`);
    if (where === '390x844 en') {
      // the drawn lantern in the late season: day 9 against the last card (the flame is about 13 px tall per level)
      i = await playUntil(page, year[0].acts, i, s => s.day >= 9); await sleep(2500);
      const d9 = await st(page);
      i = await playUntil(page, year[0].acts, i, s => s.acts >= year[0].acts.length - 1); await sleep(2500);
      const last = await st(page);
      const shift = Math.abs(last.lanternDrawn - d9.lanternDrawn);
      console.log(`lantern drawn: day ${d9.day} ${d9.lanternDrawn} (heart ${d9.heart}), day ${last.day} ${last.lanternDrawn} (heart ${last.heart}); shift ${shift.toFixed(3)} = ${(shift * 13).toFixed(1)} px of flame`);
      ok(typeof d9.lanternDrawn === 'number' && Math.abs(d9.lanternDrawn - d9.lantern) < 0.02 && Math.abs(last.lanternDrawn - last.lantern) < 0.02, `${where}: the drawn lantern reaches its level late in the season`);
    }
    await playUntil(page, year[0].acts, i);
    await until(page, () => window.advisorsState().screen === 'garden', null, 'garden 1');
    await sleep(600); await layoutOk(page, `${where} season 1 garden`);
    // a person, tapped twice: what they say, then what came of it later
    let g = (await st(page)).garden, person = g.people.find(p => p.x > 20 && p.x < size.width - 20 && p.y > 60 && p.y < size.height - 140);
    if (person) {
      await tapAt(page, person.x, person.y); await sleep(1500); g = (await st(page)).garden;
      const p2 = g.people.find(p => p.id === person.id) ?? person; await tapAt(page, p2.x, p2.y); await sleep(300);
      const b = (await st(page)).garden.bubble; ok(b?.later === true && b.text && !/^[a-z]+(\.[a-z]+)+$/.test(b.text), `${where}: a second tap tells a later fact (${JSON.stringify(b)})`);
    } else ok(false, `${where}: no person in view in the season 1 garden`);
    // the same village goes on
    await page.click('#again'); await until(page, () => window.advisorsState().screen === 'play' && window.advisorsState().season === 2, null, 'season 2');
    await sleep(900); await layoutOk(page, `${where} season 2 play`);
    i = await playUntil(page, year[1].acts, 0, s => s.card?.kind === 'return');
    const r = await st(page);
    ok(r.card?.kind === 'return' && r.card.line && !r.card.line.includes('{') && !r.card.line.startsWith('ret.'), `${where}: a person from season 1 comes back (${r.card?.id}: ${r.card?.line})`);
    ok(r.texts && Object.values(r.texts).every(x => x.text && !x.text.startsWith('ret.')), `${where}: the return card's courses are written`);
    await sleep(400); await layoutOk(page, `${where} returning person`); await shot(page, size, lang, 'returning');
    const ret = i; i = await playUntil(page, year[1].acts, i, s => s.acts > ret && s.card?.kind === 'day');
    await sleep(600); await layoutOk(page, `${where} season 2 day card`); await shot(page, size, lang, 'season2-day');
    await playUntil(page, year[1].acts, i);
    await until(page, () => window.advisorsState().screen === 'garden', null, 'garden 2');
    await sleep(500); await layoutOk(page, `${where} season 2 garden`);
    ok(errors.length === 0, `${where}: page errors: ${errors.join(' | ')}`);
  } catch (e) { ok(false, `${where}: ${e.message}`); }
  await ctx.close();

  // a finished year, from its save
  const saved = { v: 2, seasons: year.map(s => ({ seed: s.seed, acts: s.acts })) };
  const y = await open(size, lang, { key: SIM.SAVE_KEY, value: JSON.stringify(saved) });
  try {
    await y.page.click('#play'); await until(y.page, () => window.advisorsState().screen === 'garden', null, 'year garden');
    const s = await st(y.page);
    ok(s.garden.year === SIM.yearEnding(year[3]) && s.garden.regions.length >= 3, `${where}: the year's garden (${s.garden.year}, ${s.garden.regions})`);
    const title = await y.page.textContent('#endTitle');
    ok(title && !title.startsWith('year_'), `${where}: the year's title "${title}"`);
    await sleep(500); await layoutOk(y.page, `${where} year garden`); await shot(y.page, size, lang, 'year-garden');
    ok(y.errors.length === 0, `${where} year: page errors: ${y.errors.join(' | ')}`);
  } catch (e) { ok(false, `${where} year: ${e.message}`); }
  await y.ctx.close();
}

// ---------------------------------------------------------------- sound
{
  const size = { width: 390, height: 844 };
  const { ctx, page, errors } = await open(size, 'en', null, '&music=0'); // no music bed: the tap hears the cues alone
  const heard = [], unheard = [], idle = [], unmeasured = [];
  async function act(name, fn, { expectCue = true, wait = 350, alone = true } = {}) {
    // the level with nothing playing, then the action's own level
    if (alone) { await sleep(450); await page.evaluate(() => { window.__peak = 0; }); await sleep(200); }
    const before = await page.evaluate(() => { const quiet = window.__peak; window.__peak = 0; const s = window.advisorsState(); return { cues: s.cues, fx: s.fx.length, audio: s.audio, quiet }; });
    if (before.audio === 'running') idle.push(`${name} ${before.quiet.toFixed(4)}`);
    await fn(); await sleep(wait);
    const after = await page.evaluate(() => ({ s: window.advisorsState(), peak: window.__peak }));
    const named = after.s.fx.slice(-8).includes(name);
    ok(named, `sound: ${name} is logged (${after.s.fx.slice(-6)})`);
    if (expectCue) ok(after.s.cues > before.cues, `sound: ${name} plays a cue`);
    else ok(after.s.cues === before.cues, `sound: ${name} plays nothing (sound is off)`);
    if (expectCue && !alone) unmeasured.push(`${name} (sounds over the cue before it)`);
    else if (expectCue && before.audio === 'running') (after.peak > Math.max(0.003, before.quiet * 2) && after.peak < 1 ? heard : unheard).push(`${name} ${after.peak.toFixed(4)}`);
    else if (expectCue) unmeasured.push(`${name} (audio ${before.audio})`);
    return after.s;
  }
  try {
    await act('play', () => page.click('#play'));
    let s = await st(page);
    ok(s.fx.includes('day'), 'sound: the first day is announced');
    await sleep(600); s = await st(page);
    while (s.card.kind === 'news' || s.card.kind === 'winter') { await page.evaluate(() => window.advisorsPlay(['n'])); s = await st(page); }
    await act('pick', () => tapAt(page, s.panels.right.x, s.panels.right.y), { wait: 120 });
    // a tap while the chosen card is still leaving chooses nothing, and says so softly
    await act('early', () => tapAt(page, s.panels.left.x, s.panels.left.y), { wait: 300, alone: false });
    await sleep(500); s = await st(page);
    while (s.card.kind === 'news' || s.card.kind === 'winter') { await page.evaluate(() => window.advisorsPlay(['n'])); s = await st(page); }
    await act('nudge', async () => { await page.mouse.move(s.cardAt.x, s.cardAt.y); await page.mouse.down(); await page.mouse.move(s.cardAt.x + 30, s.cardAt.y, { steps: 3 }); await page.mouse.up(); });
    await act('back', () => page.evaluate(({ x, y }) => { const c = document.querySelector('canvas'); const ev = (t, dx) => c.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x + dx, clientY: y, bubbles: true })); ev('pointerdown', 0); ev('pointermove', 40); ev('pointercancel', 40); }, s.cardAt));
    await act('pause', () => page.click('#pause'));
    await act('resume', () => page.click('#resume'));
    await sleep(300);
    // a consequence card arriving: news
    for (let k = 0; k < 40; k++) { s = await st(page); if (s.card?.kind === 'news') break; await page.evaluate(a => window.advisorsPlay([a]), year[0].acts[s.acts]); }
    if (s.card?.kind === 'news') { await sleep(700); await act('news', () => page.keyboard.press('Enter'), { wait: 400 }); } else ok(false, 'sound: no news card reached');
    await act('pause', () => page.click('#pause'));
    await act('leave', () => page.click('#toMenu'));
    await act('options', () => page.click('#optsButton'));
    await act('options', () => page.click('#optsButton'));
    await act('lang', () => page.click('#menu .language'));
    await act('lang', () => page.click('#menu .language'));
    await act('sound', () => page.click('#sound'), { expectCue: false });
    await act('sound', () => page.click('#sound'));
    await act('play', () => page.click('#play'));
    await page.evaluate(acts => window.advisorsPlay(acts), year[0].acts);
    await until(page, () => window.advisorsState().screen === 'garden', null, 'garden');
    ok((await st(page)).fx.includes('garden'), 'sound: the garden opens with its chord');
    await sleep(500);
    await act('walk', () => tapAt(page, 30, 200), { wait: 600 });
    ok((await st(page)).fx.includes('step'), 'sound: the keeper\'s steps');
    const p = (await st(page)).garden.people.find(q => q.y > 60 && q.y < 700 && q.x > 20 && q.x < 370);
    if (p) await act('speak', () => tapAt(page, p.x, p.y)); else ok(false, 'sound: no person to tap');
    await act('again', () => page.click('#again'), { wait: 500 });
  } catch (e) { ok(false, `sound: ${e.message}`); }
  ok(errors.length === 0, `sound: page errors: ${errors.join(' | ')}`);
  const audio = (await st(page).catch(() => ({}))).audio;
  if (audio === 'running') { ok(unheard.length === 0, `sound: silent or clipping at the destination: ${unheard.join(', ')}`); console.log(`heard at the destination (peak, no music bed): ${heard.join(', ')}`); console.log(`idle level before each action: ${idle.join(', ')}`); if (unmeasured.length) console.log(`not level-measured: ${unmeasured.join(', ')}`); }
  else console.log(`UNVERIFIED ${which}: the audio context is "${audio}", so the destination level was not measured; cues were counted`);

  // the two voices, rendered offline
  const v = await page.evaluate(async () => {
    const { voiceParams, sing } = await import('/advisors/voice.js');
    const render = async p => { const oc = new OfflineAudioContext(2, 44100 * 0.7, 44100); sing(oc, oc.destination, p, 0); const b = await oc.startRendering(); return [b.getChannelData(0), b.getChannelData(1)]; };
    const stats = ch => { let peak = 0, sum = 0; for (const c of ch) for (const x of c) { peak = Math.max(peak, Math.abs(x)); sum += x * x; } return { peak, rms: Math.sqrt(sum / (ch[0].length * 2)) }; };
    const diff = (a, b) => { let m = 0; for (let k = 0; k < 2; k++) for (let i = 0; i < a[k].length; i++) m = Math.max(m, Math.abs(a[k][i] - b[k][i])); return m; };
    const w0 = await render(voiceParams('w', 0, 'left')), c0 = await render(voiceParams('c', 0, 'right'));
    const w1 = await render(voiceParams('w', 1, 'left')), c1 = await render(voiceParams('c', 1, 'right'));
    return { w0: stats(w0), c0: stats(c0), apart: diff(w0, c0), same: diff(w1, c1) };
  });
  ok(v.w0.rms > 0.003 && v.c0.rms > 0.003, `voices: heard offline (rms ${v.w0.rms.toFixed(4)}, ${v.c0.rms.toFixed(4)})`);
  ok(v.w0.peak < 1 && v.c0.peak < 1, `voices: under 0 dBFS (peak ${v.w0.peak.toFixed(3)}, ${v.c0.peak.toFixed(3)})`);
  ok(v.apart > 0.01, `voices: warm and cool differ at no blur (${v.apart.toFixed(4)})`);
  ok(v.same < 1e-4, `voices: one voice at full blur (${v.same})`);
  console.log(`voices offline: warm peak ${v.w0.peak.toFixed(3)} rms ${v.w0.rms.toFixed(4)}; cool peak ${v.c0.peak.toFixed(3)} rms ${v.c0.rms.toFixed(4)}; apart ${v.apart.toFixed(3)}; at full blur ${v.same}`);
  await ctx.close();
}

await browser.close(); server.close();
console.log(`\n${which}: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
