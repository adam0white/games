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
import { playYear, BOTS, legal } from './bots.mjs';

const which = process.argv[2] ?? 'chromium';
let ran = { r3: 0, polish: 0 };
const ONLY = process.argv[3] ?? ''; // 'r3': only the round-3 section; 'book': only the book, recap and winter mark; 'polish' [part of a name]: only the 2026-12-22 section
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
async function open(size, lang, save = null, extra = '', more = {}) {
  const ctx = await browser.newContext({ ...(device ?? {}), viewport: size, screen: size, ...more });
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
// the act a bot would take here: read a quiet card; take the planned side if the village can pay it, else one it can
const legalAct = (s, a) => { if (!SIM.DECIDE.has(s.card.kind)) return 'n'; const o = Object.fromEntries([s.options?.left, s.options?.right].filter(Boolean).map(x => [x.who, x])); return (a === 'w' || a === 'c') && o[a]?.ok ? a : o.w?.ok ? 'w' : o.c?.ok ? 'c' : 't'; };
async function playOut(page, acts) { for (let k = 0; k < 400; k++) { const s = await st(page); if (s.screen !== 'play' || s.done || !s.card) break; await page.evaluate(a => window.advisorsPlay([a]), legalAct(s, acts[s.acts])); } }
const until = (page, fn, arg, what) => page.waitForFunction(fn, arg, { timeout: 15000 }).catch(() => { throw new Error(`timed out: ${what}`); });
// The way into a garden. After a season's last card the recap stands first (2026-12-22): it must fit its screen with
// no scroll, name the season, and let the keeper through by its button. A visit from the menu has no recap.
let recaps = 0;
// `visit`: a garden opened from the menu, which must have no recap. Any other way in is a season's close and must have one.
async function toGarden(page, what, visit = false) {
  await until(page, () => ['recap', 'garden'].includes(window.advisorsState().screen), null, `${what} (recap or garden)`);
  const s = await st(page);
  ok((s.screen === 'recap') === !visit, `${what}: ${visit ? 'a visit from the menu goes straight into the garden' : 'a season\'s close stops at the recap'} (${s.screen})`);
  if (s.screen === 'recap') {
    recaps++;
    const size = page.viewportSize(), where = `${size.width}x${size.height} recap before ${what}`;
    ok(s.recap?.fits && s.recap.text && !/\{|\bwho\.|recap[A-Z]/.test(s.recap.text), `${where}: fits with no scroll and every word written (${JSON.stringify(s.recap).slice(0, 300)})`);
    ok(s.recap.choices >= 1 || s.recap.winter.meals === 0, `${where}: at least one choice is told`);
    await layoutOk(page, where);
    await sleep(500); await page.click('#recapGo');
    await until(page, () => window.advisorsState().screen === 'garden', null, what);
  }
}

// no scroll; every visible control on screen, none overlapping another
async function layoutOk(page, where) {
  const r = await page.evaluate(() => {
    const vis = [...document.querySelectorAll('button, #endTitle, #endLine, .head p, select, input')].filter(el => { const b = el.getBoundingClientRect(), cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 && !el.closest('[hidden]') && !el.closest('[inert]') && (!el.classList.contains('sr') || el === document.activeElement); });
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
  const cs = await page.evaluate(() => window.advisorsState()); if (cs.screen === 'play') ok(!cs.crowded, `${where}: a course overruns its panel`);
  return r;
}
async function shot(page, size, lang, name) {
  if (!shots || !(size.width === 390 || size.width === 320) || size.height < size.width) return;
  await sleep(700);
  await page.screenshot({ path: join(shots, `${which}-${size.width}x${size.height}-${lang}-${name}.png`) });
}
const shot360 = async (page, lang, name) => { if (!shots) return; await sleep(500); await page.screenshot({ path: join(shots, `${which}-360x740-${lang}-${name}.png`) }); };
const tapAt = async (page, x, y) => { if (device) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
// play acts one at a time until `stop(state)` or the season ends
async function playUntil(page, acts, from, stop) {
  let i = from;
  for (; i < acts.length; i++) { const s = await st(page); if (s.done || (stop && stop(s))) break; await page.evaluate(a => window.advisorsPlay([a]), acts[i]); }
  return i;
}

const year = playYear('random', 5); // the same seed the page plays (?seed=5)
if (!ONLY) {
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
      if (s.card && SIM.DECIDE.has(s.card.kind)) { const side = s.sides.left === year[0].acts[s.acts] ? 'left' : 'right'; await tapAt(page, s.panels[side].x, s.panels[side].y); }
      else await page.evaluate(() => window.advisorsPlay(['n']));
      await until(page, n => window.advisorsState().acts > n && !window.advisorsState().busy, s.acts, 'a tapped card leaves');
      await sleep(700);
    }
    let i = (await st(page)).acts;
    ok(JSON.stringify(year[0].acts.slice(0, i)) === JSON.stringify((await page.evaluate(() => JSON.parse(localStorage.getItem('advisors:season:v3')).seasons[0].acts)).slice(0, i)), `${where}: taps made the bot's choices`);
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
    await toGarden(page, 'garden 1');
    await sleep(600); await layoutOk(page, `${where} season 1 garden`);
    // a person, tapped twice: what they say, then what came of it later
    let g = (await st(page)).garden, open = await page.evaluate(ps => ps.map(p => document.elementFromPoint(p.x, p.y)?.tagName === 'CANVAS'), g.people);
    let person = g.people.find((p, k) => open[k] && p.x > 20 && p.x < size.width - 20 && p.y > 40 && p.y < size.height - 60);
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
    await toGarden(page, 'garden 2');
    await sleep(500); await layoutOk(page, `${where} season 2 garden`);
    ok(errors.length === 0, `${where}: page errors: ${errors.join(' | ')}`);
  } catch (e) { ok(false, `${where}: ${e.message}`); }
  await ctx.close();

  // a finished year, from its save
  const saved = { v: 3, seasons: year.map(s => ({ seed: s.seed, acts: s.acts, r: s.r })) };
  const y = await open(size, lang, { key: SIM.SAVE_KEY, value: JSON.stringify(saved) });
  try {
    // a finished year is not a finished village (year two follows): its garden is behind 'stay in the garden'
    await y.page.click(await y.page.isVisible('#stayGarden') ? '#stayGarden' : '#play'); await toGarden(y.page, 'year garden', true);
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
    while (!SIM.DECIDE.has(s.card.kind)) { await page.evaluate(() => window.advisorsPlay(['n'])); s = await st(page); }
    await act('pick', () => tapAt(page, s.panels.right.x, s.panels.right.y), { wait: 120 });
    // a tap while the chosen card is still leaving chooses nothing, and says so softly
    await act('early', () => tapAt(page, s.panels.left.x, s.panels.left.y), { wait: 300, alone: false });
    await sleep(500); s = await st(page);
    while (!SIM.DECIDE.has(s.card.kind)) { await page.evaluate(() => window.advisorsPlay(['n'])); s = await st(page); }
    await act('nudge', async () => { await page.mouse.move(s.cardAt.x, s.cardAt.y); await page.mouse.down(); await page.mouse.move(s.cardAt.x + 30, s.cardAt.y, { steps: 3 }); await page.mouse.up(); });
    await act('back', () => page.evaluate(({ x, y }) => { const c = document.querySelector('canvas'); const ev = (t, dx) => c.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x + dx, clientY: y, bubbles: true })); ev('pointerdown', 0); ev('pointermove', 40); ev('pointercancel', 40); }, s.cardAt));
    await act('pause', () => page.click('#pause'));
    await act('resume', () => page.click('#resume'));
    await sleep(300);
    // a consequence card arriving: news
    for (let k = 0; k < 40; k++) { s = await st(page); if (s.card?.kind === 'news') break; await page.evaluate(a => window.advisorsPlay([a]), legalAct(s, year[0].acts[s.acts])); }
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
    await playOut(page, year[0].acts);
    await toGarden(page, 'garden');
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
} // !ONLY

// ---------------------------------------------------------------- round 3
// Each line here was run against the round-2 page first and failed (scratchpad record in NOTES.md).
const V3 = acts => ({ key: SIM.SAVE_KEY, value: JSON.stringify(acts) });
// The first point in a careful-or-other bot's season (rules 3) where `pred` holds: its save.
function findSave(pred, bots = ['always-warm', 'careful', 'random', 'always-cool', 'watcher'], seeds = 300) {
  for (const name of bots) for (let seed = 1; seed < seeds; seed++) {
    const s = SIM.newSeason(seed), r = SIM.rng(seed ^ 0x5bd1e995);
    for (let k = 0; !s.done && k < 400; k++) {
      const c = SIM.card(s);
      if (pred(s, c)) return { seed, name, s, save: { v: 3, seasons: [{ seed, acts: s.acts.slice(), r: s.r }] } };
      if (!SIM.DECIDE.has(c.kind)) { SIM.act(s, 'n'); continue; }
      let p = BOTS[name](s, c, r); if (p === 'L') p = SIM.sides(s).left; else if (p === 'R') p = SIM.sides(s).right;
      SIM.act(s, legal(s, p));
    }
  }
  return null;
}
const decide = c => SIM.DECIDE.has(c.kind);
const R3ONLY = ONLY === 'polish' ? '' : process.argv[4] ?? '', want = name => ONLY !== 'book' && ONLY !== 'polish' && (!R3ONLY || name.includes(R3ONLY)); // r3 <part of a name>: those alone
async function r3(name, size, save, fn, extra = '') {
  if (!want(name)) return;
  ran.r3++;
  const o = await open(size, 'en', save ? V3(save) : null, extra);
  try { await fn(o); ok(o.errors.length === 0, `r3 ${name}: page errors: ${o.errors.join(' | ')}`); }
  catch (e) { ok(false, `r3 ${name}: ${e.message}`); }
  await o.ctx.close();
}
const toPlay = async page => { await page.click('#play'); await until(page, () => window.advisorsState().screen === 'play', null, 'play'); await sleep(700); };
const stored = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), SIM.SAVE_KEY);
const P = { width: 390, height: 844 };
{
  // 1. a side the village cannot pay is shown with its shortfall, and a tap on it does nothing
  const f = findSave((s, c) => { const o = decide(c) && SIM.options(s); return o && (o.w.ok !== o.c.ok); });
  ok(!!f, 'r3 disabled: a season with an unpayable side exists');
  if (f) await r3('disabled', P, f.save, async ({ page }) => {
    await toPlay(page);
    const s = await st(page), bad = ['left', 'right'].find(k => s.options?.[k] && !s.options[k].ok), good = bad === 'left' ? 'right' : 'left';
    ok(!!bad, `r3 disabled: the page marks the unpayable side (${JSON.stringify(s.options)})`);
    if (!bad) return;
    ok(/needs \d+ · you have \d+/.test(s.options[bad].short ?? ''), `r3 disabled: its shortfall is written ("${s.options[bad].short}")`);
    ok(await page.getAttribute(`#choices [data-side=${bad}]`, 'aria-disabled') === 'true', 'r3 disabled: its DOM choice is disabled');
    await tapAt(page, s.panels[bad].x, s.panels[bad].y); await sleep(900);
    ok((await st(page)).acts === s.acts, 'r3 disabled: a tap on it chooses nothing');
    await page.keyboard.press(bad === 'left' ? 'ArrowLeft' : 'ArrowRight'); await sleep(900);
    ok((await st(page)).acts === s.acts, 'r3 disabled: its arrow key chooses nothing');
    await tapAt(page, s.panels[good].x, s.panels[good].y); await sleep(900);
    ok((await st(page)).acts === s.acts + 1, 'r3 disabled: the payable side is chosen');
  });
  // 2. neither side payable: the third course waits; a helper's idea is a third course too
  for (const kind of ['wait', 'idea']) {
    const g = findSave((s, c) => { const o = decide(c) && SIM.options(s); return o?.t?.kind === kind && o.t.ok; });
    ok(!!g, `r3 third ${kind}: a season offering it exists`);
    if (g) await r3(`third ${kind}`, P, g.save, async ({ page }) => {
      await toPlay(page);
      const s = await st(page);
      ok(s.options?.third?.kind === kind && await page.isVisible('#third'), `r3 third ${kind}: the third course is offered (${JSON.stringify(s.options?.third)})`);
      await page.click('#third', { timeout: 3000 }); await sleep(900);
      const after = await stored(page);
      ok(after.seasons[0].acts.length === s.acts + 1 && after.seasons[0].acts.at(-1) === 't', `r3 third ${kind}: it is taken and saved`);
    });
  }
  // The carter's idea has no scheduled news. Its result must not consume the next day's first card.
  const healer = findSave((s, c) => c.id === 'kin' && s.day === 15 && SIM.options(s).t?.ok && s.blur < SIM.MASK_AT, ['careful']);
  ok(!!healer, 'day 15: the carter can help');
  if (healer) await r3('third healer', { width: 320, height: 568 }, healer.save, async ({ page }) => {
    await toPlay(page);
    ok(await page.getByRole('button', { name: /carter can fetch/ }).count() === 1, 'day 15: only one carter choice');
    ok(await page.isVisible('#third canvas') && /Later:/.test(await page.textContent('#third')), 'day 15: the idea has an icon and Later line');
    await page.click('#third');
    await until(page, () => window.advisorsState().card.kind === 'result', null, 'carter result');
    ok(/healer for both/.test(await page.textContent('#prompt')), 'day 15: the carter helped both');
    const save = await stored(page), next = SIM.card(SIM.fromSave(save));
    await sleep(700); await page.click('#choices [data-side=n]');
    const after = await st(page);
    ok(after.card.id === next.id && JSON.stringify(save) === JSON.stringify(await stored(page)), 'day 15: reading the result does not spend another act');
  });
  await r3('beekeeper', P, { v: 3, seasons: [{ seed: 7, r: 3, acts: [...'wwww'] }] }, async ({ page }) => {
    await toPlay(page);
    ok(!/Later:/.test(await page.textContent('#choices')), 'day 5: by default no choice says what comes later');
    await page.evaluate(() => localStorage.setItem('advisors:set:later', 'always')); await page.reload(); await toPlay(page);
    const buy = await page.textContent('#choices [data-side=left]'), help = await page.textContent('#choices [data-side=right]');
    ok(/Buy his hives.*−1 coin · Later: it comes back to you/.test(buy), 'buying hives costs one coin and brings a question');
    ok(/Carry his honey.*Later: a large gain/.test(help), 'helping the beekeeper brings the gain');
  });
  await r3('pointer choices', { width: 500, height: 760 }, null, async ({ page }) => {
    await toPlay(page);
    const s = await st(page);
    await page.click('#choices [data-side=right]', { timeout: 3000 });
    await sleep(1000);
    const save = await stored(page);
    ok(save.seasons[0].acts.length === 1 && save.seasons[0].acts[0] === s.sides.right, 'clicking the named panel chooses exactly once');
    await page.click('#pause');
    ok(await page.$eval('#paused > div', el => getComputedStyle(el).backgroundColor === 'rgb(28, 18, 48)'), 'the pause panel is opaque');
    ok(await page.$eval('#choices', el => !!el.closest('[inert]')), 'pause takes the choices out of tab order');
  });
  // 3. the prompt and named choices in the DOM; Enter on a choice chooses it; a held key chooses once (F4)
  await r3('dom choices', P, null, async ({ page }) => {
    await toPlay(page);
    let s = await st(page);
    ok((await page.textContent('#prompt'))?.includes(s.card.line), `r3 dom: the prompt is the card's line`);
    const names = await page.$$eval('#choices button', bs => bs.map(b => ({ side: b.dataset.side, text: b.textContent })));
    ok(names.length >= 2 && names[0].side === 'left' && names[1].side === 'right' && names[0].text.includes(s.texts.left.text) && names[1].text.includes(s.texts.right.text), `r3 dom: the choices are named in screen order (${JSON.stringify(names)})`);
    // 2026-12-14 playtest: a screen reader heard "icon_ch +1" and "later_leave_large" inside these buttons.
    ok(names.every(n => !/[a-z]_[a-z]/.test(n.text)), `r3 dom: no raw word key in a choice (${JSON.stringify(names)})`);
    ok(await page.$$eval('#choices [data-side=third]', bs => bs.length) === 0, 'r3 dom: the third course is one button (#third), not also a copy');
    await page.focus('#choices [data-side=right]'); await page.keyboard.press('Enter'); await sleep(1000);
    ok((await st(page)).acts === 1, 'r3 dom: Enter on a named choice chooses it');
    for (let k = 0; k < 10; k++) { s = await st(page); if (decide(s.card)) break; await page.evaluate(() => window.advisorsPlay(['n'])); await sleep(200); }
    await sleep(500); s = await st(page);
    await page.evaluate(async () => {
      const key = repeat => dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', repeat, bubbles: true }));
      key(false); for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 50)); key(true); }
    });
    await sleep(300);
    ok((await st(page)).acts === s.acts + 1, `r3 F4: a held arrow makes one act (${(await st(page)).acts - s.acts})`);
    // F8: a press begun while a card leaves chooses nothing on the next card
    for (let k = 0; k < 10; k++) { s = await st(page); if (decide(s.card) && !s.busy) break; await page.evaluate(() => window.advisorsPlay(['n'])); await sleep(300); }
    await sleep(600); s = await st(page);
    await page.mouse.click(s.panels.left.x, s.panels.left.y);
    await sleep(60); await page.mouse.move(s.panels.right.x, s.panels.right.y); await page.mouse.down();
    await sleep(1400); await page.mouse.up(); await sleep(600);
    ok((await st(page)).acts === s.acts + 1, `r3 F8: a press across two cards adds no act to the second (${(await st(page)).acts - s.acts})`);
  });
  // 4. exact numbers: what a side shows is what the village gets (F9), and news shows its source
  await r3('exact', P, null, async ({ page }) => {
    await toPlay(page);
    let bad = [], seen = 0, news = 0, sums = 0;
    for (let k = 0; k < 40; k++) {
      const s = await st(page); if (s.done || s.screen !== 'play') break;
      const side = decide(s.card) ? (s.options?.left?.ok === false ? 'right' : 'left') : null;
      const shown = side ? s.deltas?.[side] : s.deltas?.n, before = s.vil;
      // a card read without choosing prints its exact change, on the card and in the prompt (owner's note 8)
      if (!side) {
        const p = await page.textContent('#prompt');
        for (const q of ['g', 'c', 'f', 'ch']) if (shown?.[q]) {
          sums++;
          const n = Math.abs(shown[q]);
          const unit = { g: 'grain', c: n === 1 ? 'coin' : 'coins', f: n === 1 ? 'person' : 'people', ch: 'cheer' }[q];
          const w = `${shown[q] > 0 ? '+' : '−'}${n} ${unit}`;
          if (!p.includes(w) || !s.sub?.includes(w) || /[+−]1 (coins|people)\b/.test(p)) bad.push(`${s.card.id} does not print ${w}`);
        }
      }
      if (!side && s.card.kind === 'news') { news++; if (!/From day \d+/.test(await page.textContent('#prompt'))) bad.push(`news ${s.card.id} has no source`); }
      if (side) await page.evaluate(sd => window.advisorsPlay([window.advisorsState().sides[sd]]), side); else await page.evaluate(() => window.advisorsPlay(['n']));
      const after = (await st(page)).vil, got = { g: after.grain - before.grain, c: after.coins - before.coins, f: after.folk - before.folk, ch: after.cheer - before.cheer };
      seen++;
      for (const q of ['g', 'c', 'f', 'ch']) if ((shown?.[q] ?? 0) !== got[q]) bad.push(`${s.card.id} ${side ?? 'n'} ${q}: shown ${shown?.[q] ?? 0}, got ${got[q]}`);
    }
    ok(seen > 20 && sums > 0 && !bad.length, `r3 8 9 F9: every shown change is the change made, and quiet cards print theirs (${seen} cards, ${news} news, ${sums} printed): ${bad.slice(0, 4).join('; ')}`);
  });
  // 5. the forecast strip, the day-before warning, the aim, the winter folk count
  const w = findSave((s, c) => decide(c) && SIM.forecast(s).warn);
  ok(!!w, 'r3 forecast: a season with a winter warning exists');
  if (w) await r3('forecast', P, w.save, async ({ page }) => {
    await toPlay(page);
    const s = await st(page), text = await page.textContent('#forecast').catch(() => '');
    ok(s.forecast?.warn === true && /Tomorrow the store won't last/.test(text), `r3 2: the day-before warning shows ("${text}")`);
  });
  await r3('aim', P, null, async ({ page }) => {
    await toPlay(page);
    const text = await page.textContent('#forecast').catch(() => '');
    // 2026-12-22: with the store well ahead the strip is one line (setting forecast=short, the default); the full strip is a setting away
    ok(/^Late frost in \d+ days ✓Aim: no one leaves$/.test(text) && (await st(page)).forecast.brief === true, `r3 2 14: the short forecast and the season's aim at the start ("${text}")`);
    await page.evaluate(() => localStorage.setItem('advisors:set:forecast', 'full')); await page.reload(); await toPlay(page);
    const full = await page.textContent('#forecast').catch(() => '');
    ok(/in \d+ days · needs \d+ sacks/.test(full) && /Aim: no family leaves/.test(full) && (await st(page)).forecast.brief === false, `r3 2 14: the full forecast and the season's aim at the start ("${full}")`);
  });
  const wc = findSave((s, c) => c.kind === 'winter');
  if (wc) await r3('winter card', P, wc.save, async ({ page }) => {
    await toPlay(page);
    const text = await page.textContent('#prompt');
    ok(/\d+ people \(\d+ families\)/.test(text), `r3 2: the winter card counts the folk ("${text}")`);
  });
  // 6. a finished season: the main button goes on in the village; a new village is behind a confirm
  const done1 = playYear('careful', 5, undefined, 1);
  const doneSave = { v: 3, seasons: [{ seed: 5, acts: done1[0].acts, r: 3 }] };
  // the garden's reveal: the camera starts over the centre and settles on the keeper; under reduced motion it starts there
  if (want('reveal')) for (const motion of ['no-preference', 'reduce']) {
    const o = await open(P, 'en', V3(doneSave), '', { reducedMotion: motion });
    try {
      await o.page.click('#stayGarden'); await toGarden(o.page, 'garden', true);
      const k0 = (await st(o.page)).garden.keeper.y; await sleep(2500); const k1 = (await st(o.page)).garden.keeper.y;
      if (motion === 'reduce') ok(Math.abs(k0 - k1) < 3, `r3 6 reduced motion: the garden opens on the keeper, still (${k0} then ${k1})`);
      else ok(k0 - k1 > 60, `r3 6: the garden opens with the camera settling on the keeper (${k0} then ${k1})`);
      ok(o.errors.length === 0, `r3 reveal ${motion}: page errors: ${o.errors.join(' | ')}`);
    } catch (e) { ok(false, `r3 reveal ${motion}: ${e.message}`); }
    await o.ctx.close();
  }
  // the year's close tells the lights' meaning in a dawn year, not in a tangled one (STORY.md)
  for (const [bot, told] of [['careful', true], ['random', false]]) {
    const yr = playYear(bot, 5);
    await r3(`year told ${bot}`, { width: 320, height: 568 }, { v: 3, seasons: yr.map(q => ({ seed: q.seed, acts: q.acts, r: q.r })) }, async ({ page }) => {
      await page.click('#stayGarden'); await toGarden(page, 'garden', true); await sleep(300);
      const line = await page.textContent('#endLine');
      await sleep(400); await layoutOk(page, `r3 year told ${bot} 320x568`);
      ok(/no light of its own/.test(line) === told, `r3 year: ${bot}'s year ${told ? 'tells' : 'does not tell'} the lights' meaning ("${line}")`);
    });
  }
  await r3('continue', P, doneSave, async ({ page }) => {
    const main = await page.textContent('#play');
    ok(/season 2/i.test(main), `r3 13: the main button goes on to season 2 ("${main}")`);
    ok(await page.isVisible('#newVillage') && !(await page.getAttribute('#newVillage', 'class') ?? '').includes('main'), 'r3 13: a new village is a small control');
    await page.click('#newVillage'); await sleep(200);
    ok(await page.isVisible('#leaveAsk') && (await stored(page)).seasons[0].acts.length === done1[0].acts.length, 'r3 13: it asks first and changes nothing');
    await page.click('#leaveNo'); await sleep(200);
    ok(!(await page.isVisible('#leaveAsk')), 'r3 13: No keeps the village');
    await page.click('#play'); await until(page, () => window.advisorsState().season === 2 && window.advisorsState().screen === 'play', null, 'season 2');
    ok((await st(page)).days === 16, 'r3 13: season 2 has 16 days');
  });
  await r3('visit during season', P, doneSave, async ({ page }) => {
    await toPlay(page);
    await page.evaluate(() => window.advisorsPlay(['w']));
    const before = await st(page), save = await stored(page);
    await page.click('#pause'); await page.click('#toMenu'); await page.click('#stayGarden');
    ok((await st(page)).garden?.ending === SIM.closing(done1[0]), 'the completed garden remains available during season 2');
    await page.click('#again');
    const after = await st(page);
    ok(after.screen === 'play' && after.season === 2 && after.card.id === before.card.id && JSON.stringify(await stored(page)) === JSON.stringify(save),
      'the garden returns to the same choice without changing the save');
  });
  // 7. F2: two tabs; B starts a new village and chooses; A's later "new village" must not erase B's choice, even when
  // A never heard B's writes (its storage events blocked)
  // 7. F2: two tabs on a finished season. A opens "new village"; meanwhile B starts a new village and chooses. A's
  // confirm must not erase B's choice: with storage events heard (A takes up B's village, its confirm closes) and
  // with them never heard (A's Yes finds the stored save changed and takes it up instead).
  for (const heard of [true, false]) if (want('F2')) {
    const what = heard ? 'events heard' : 'events unheard';
    const o = await open(P, 'en', V3(doneSave));
    try {
      const a = o.page, b = await o.ctx.newPage(); b.on('pageerror', e => o.errors.push(String(e)));
      await b.goto(`${base}/advisors/?lang=en&seed=5&labRunSource=agent`); await until(b, () => window.advisorsState?.().screen === 'menu', null, 'B menu');
      if (!heard) await a.evaluate(() => Object.defineProperty(StorageEvent.prototype, 'key', { get: () => null }));
      await a.click('#newVillage');
      await b.click('#newVillage'); await b.click('#leaveYes'); await until(b, () => window.advisorsState().screen === 'play', null, 'B play'); await sleep(600);
      await b.evaluate(() => window.advisorsPlay([window.advisorsState().sides.right]));
      const bs = await stored(b); await sleep(300);
      if (heard) ok(!(await a.isVisible('#leaveYes')), `r3 F2 ${what}: A's confirm closes when it takes up B's village`);
      else await a.click('#leaveYes');
      await sleep(900);
      const after = await stored(a), as = await st(a);
      ok(bs.seasons.length === 1 && bs.seasons[0].acts.length === 1 && JSON.stringify(after) === JSON.stringify(bs) && as.acts === 1, `r3 F2 ${what}: B's new village and its choice survive (${JSON.stringify(after.seasons.map(x => x.acts.length))}, A shows ${as.acts} acts)`);
      ok(o.errors.length === 0, `r3 F2 ${what}: page errors: ${o.errors.join(' | ')}`);
    } catch (e) { ok(false, `r3 F2 ${what}: ${e.message}`); }
    await o.ctx.close();
  }
  // 8. F3: a refused write is shown, kept in memory, and retried
  await r3('unsaved', P, null, async ({ page }) => {
    await toPlay(page);
    await page.evaluate(k => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (key === k && window.__fail) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, key, v); }; window.__fail = true; }, SIM.SAVE_KEY);
    await page.evaluate(() => window.advisorsPlay([window.advisorsState().sides.right]));
    await sleep(300);
    ok((await st(page)).unsaved === true && await page.isVisible('#unsaved'), 'r3 F3: a refused write is shown');
    ok((await stored(page)).seasons[0].acts.length === 0, 'r3 F3: (the write was refused)');
    await page.evaluate(() => { window.__fail = false; }); await sleep(2600);
    const s = await st(page);
    ok(s.unsaved === false && !(await page.isVisible('#unsaved')) && (await stored(page)).seasons[0].acts.length === s.acts, 'r3 F3: the retry saves it and the notice goes');
  });
  // 9. F11: the keyboard reaches a resident and hears both accounts
  await r3('garden keys', P, doneSave, async ({ page }) => {
    await page.click('#stayGarden').catch(() => page.evaluate(() => window.advisorsGarden?.()));
    await toGarden(page, 'garden', true); await sleep(800);
    let s = await st(page), target = s.garden.people[0];
    for (let k = 0; k < 40 && target; k++) {
      s = await st(page); target = s.garden.people.find(p => p.id === target.id); const dx = target.x - s.garden.keeper.x, dy = target.y + 18 - s.garden.keeper.y;
      if (Math.hypot(dx, dy) < 50) break;
      await page.keyboard.press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : (dy > 0 ? 'ArrowDown' : 'ArrowUp')); await sleep(450);
    }
    await page.keyboard.press('Enter'); await sleep(300);
    const b1 = (await st(page)).garden.bubble;
    await page.keyboard.press('Enter'); await sleep(300);
    const b2 = (await st(page)).garden.bubble;
    ok(b1?.kind === 'person' && !b1.later && b2?.later === true && (await page.textContent('#say')) === b2.text, `r3 F11: Enter twice by a resident: their account, then what came later (${JSON.stringify([b1, b2])})`);
  });
  // 10. F18: a door or wall is hit at its drawn centre (foot, angle and size, computed here)
  const walled = playYear('always-cool', 1, undefined, 1);
  await r3('wall hit', { width: 1280, height: 800 }, { v: 3, seasons: [{ seed: 1, acts: walled[0].acts, r: 3 }] }, async ({ page }) => {
    await page.click('#stayGarden').catch(() => {}); await toGarden(page, 'garden', true); await sleep(1500);
    const n = ((await st(page)).garden.walls ?? []).filter(q => q.foot).length;
    let hit = 0, tried = 0;
    for (let k = 0; k < n && tried < 4; k++) {
      // the keeper walks to each tap and the camera follows, so every wall is placed afresh before its tap
      await sleep(2500);
      const s = await st(page), z = s.garden.zoom, q = s.garden.walls.filter(w => w.foot)[k];
      const a = q.angle + Math.PI / 2, cx = q.foot.x + Math.sin(a) * 27 * z, cy = q.foot.y - Math.cos(a) * 27 * z;
      if (cx < 20 || cy < 80 || cx > 1260 || cy > 700) continue;
      tried++; await page.mouse.click(cx, cy); await sleep(300);
      const b = (await st(page)).garden.bubble; if (b && b.kind === q.kind && b.id === q.id) hit++; else console.log(`F18 miss: ${q.kind} ${q.id} at ${cx.toFixed(0)},${cy.toFixed(0)}: ${JSON.stringify(b)}`);
    }
    ok(tried > 0 && hit === tried, `r3 F18: walls hit at their drawn centre (${hit}/${tried} of ${n})`);
  });
  // 11. F19: a short square screen still has two usable choices
  await r3('320x320', { width: 320, height: 320 }, null, async ({ page }) => {
    await toPlay(page);
    const s = await st(page);
    ok(s.rects.panels.left.h > 40 && s.rects.panels.right.h > 40, `r3 F19: both panels usable at 320x320 (${s.rects.panels.left.h}, ${s.rects.panels.right.h})`);
    await tapAt(page, s.panels.left.x, s.panels.left.y); await sleep(900);
    ok((await st(page)).acts === 1, 'r3 F19: a tap on a panel chooses at 320x320');
  });
  // 12. readability at 320x568: no line squeezed below 14 px through a whole season
  await r3('320x568 text', { width: 320, height: 568 }, null, async ({ page }) => {
    await toPlay(page);
    let min = 99, cards = 0;
    for (let k = 0; k < 40; k++) {
      await sleep(250); const s = await st(page); if (s.screen !== 'play' || s.done) break;
      min = Math.min(min, s.textMin ?? 0); cards++;
      await page.evaluate(() => { const s = window.advisorsState(); window.advisorsPlay([s.card && ['day', 'ask', 'return'].includes(s.card.kind) ? (s.options?.left?.ok === false ? s.sides.right : s.sides.left) : 'n']); });
    }
    ok(cards > 20 && min >= 14, `r3 7: smallest text at 320x568 over ${cards} cards: ${min} px`);
    await layoutOk(page, 'r3 320x568');
  });
  // 13. F22: menu and pause show the same setting
  await r3('settings', P, null, async ({ page }) => {
    await page.click('#optsButton'); await page.click('#menuOpts .setting:nth-of-type(3) button:nth-of-type(2)');
    await toPlay(page); await page.click('#pause'); await sleep(300);
    const pressed = sel => page.$$eval(`${sel} button`, bs => bs.map(b => b.getAttribute('aria-pressed')));
    // 2026-12-22: the pause card shows three settings and keeps the rest behind "More options"; together they are the menu's
    const both = await page.$$eval('#pauseOpts button, #pauseMore button', bs => bs.map(b => b.getAttribute('aria-pressed')));
    // each setting by its own name: which of its values is pressed, on the menu and on the pause card
    const byName = sel => page.$$eval(sel, ps => Object.fromEntries(ps.map(p => [p.dataset.setting, [...p.querySelectorAll('button')].findIndex(b => b.getAttribute('aria-pressed') === 'true')]).sort((a, b) => a[0].localeCompare(b[0]))));
    const same = async what => { const menu = await byName('#menuOpts .setting'), card = await byName('#pauseOpts .setting, #pauseMore .setting'); ok(Object.keys(menu).length >= 9 && JSON.stringify(menu) === JSON.stringify(card) && Object.values(menu).every(i => i >= 0), `r3 F22: each setting shows the same value on the menu and the pause card (${what}: ${JSON.stringify(menu)} / ${JSON.stringify(card)})`); return menu; };
    const was = await same('at first');
    ok((await page.$$eval('#pauseOpts .setting', x => x.length)) === 3 && !(await page.isVisible('#pauseMore')), 'polish: the pause card shows three settings until More options');
    ok(JSON.stringify((await pressed('#menuOpts')).slice().sort()) === JSON.stringify(both.slice().sort()) && both.length > 12, `r3 F22: menu and pause agree (${both.length} buttons)`);
    await page.click('#moreOpts'); await sleep(150);
    // every setting behind "More options" turned on the pause card: the menu follows, name by name
    for (const id of ['forecast', 'news', 'memory', 'aims', 'later', 'year2', 'ledger']) await page.click(`#pauseMore .setting[data-setting="${id}"] button[aria-pressed="false"]`);
    const now2 = await same('after turning six on the pause card');
    ok(['forecast', 'news', 'memory', 'aims', 'later', 'year2', 'ledger'].every(id => now2[id] !== was[id]) && now2.numbers === was.numbers, 'r3 F22: the six turned, the others stayed');
    // the pause card's Ledgers button follows its setting at once
    ok(!(await page.isVisible('#ledgerPause')), 'review 7: with ledgers turned off on the pause card, its button goes at once');
    await page.click('#pauseMore .setting[data-setting="ledger"] button[aria-pressed="false"]'); await sleep(100);
    ok(await page.isVisible('#ledgerPause'), 'review 7: turned on again, the button is back at once');
    const third = sel => page.$$eval(`${sel} .setting:nth-of-type(3) button`, bs => bs.map(b => b.getAttribute('aria-pressed')));
    ok(JSON.stringify(await third('#menuOpts')) === JSON.stringify(await third('#pauseOpts')) && (await third('#pauseOpts'))[1] === 'true', 'r3 F22: the setting changed on the menu is the one pressed on the pause card');
  });
  // 14. F21: an ordinary visit (no agent mark, webdriver false) has no check hooks
  if (want('F21')) {
    const ctx = await browser.newContext({ ...(device ?? {}), viewport: P });
    await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
    const page = await ctx.newPage();
    await page.goto(`${base}/advisors/?lang=en`); await page.waitForFunction(() => document.querySelector('#play')?.textContent, null, { timeout: 15000 });
    ok(await page.evaluate(() => typeof window.advisorsPlay === 'undefined' && typeof window.advisorsState === 'undefined'), 'r3 F21: no check hooks on an ordinary visit');
    await ctx.close();
  }
  // 15. a round-2 save mid-season: it loads under its old rules, finishes in 12 days, goes on into a 16-day season,
  // and the round-2 key is never written
  if (want('v2')) {
    const r2 = playYear('random', 5, { r: 2 }, 1)[0], half = r2.acts.slice(0, 9), v2 = JSON.stringify({ v: 2, seasons: [{ seed: 5, acts: half }] });
    const o = await open(P, 'en', { key: 'advisors:season:v2', value: v2 });
    try {
      const page = o.page; await toPlay(page);
      ok((await st(page)).days === 12 && (await st(page)).forecast === null, 'r3 v2: a round-2 season keeps 12 days and no forecast');
      await page.evaluate(a => window.advisorsPlay(a), r2.acts.slice(9));
      await toGarden(page, 'v2 garden');
      await page.click('#again'); await until(page, () => window.advisorsState().season === 2 && window.advisorsState().screen === 'play', null, 'v2 season 2');
      const s = await st(page), sv = await stored(page);
      ok(s.days === 16 && sv.v === 3 && sv.seasons[0].r === 2 && sv.seasons[1].r === 3, `r3 v2: it goes on into a 16-day season (${s.days}, ${JSON.stringify(sv.seasons.map(x => x.r))})`);
      ok(await page.evaluate(() => localStorage.getItem('advisors:season:v2')) === v2, 'r3 v2: the round-2 key is untouched');
      ok(o.errors.length === 0, `r3 v2: page errors: ${o.errors.join(' | ')}`);
    } catch (e) { ok(false, `r3 v2: ${e.message}`); }
    await o.ctx.close();
  }
}

// ---------------------------------------------------------------- 2026-12-22: the book of people, the recap, the winter mark
// Tester ideas (lab-5n5a). A second-season village of a keeper who wavers, cut mid-season, at a small phone, the
// 360 px phone and a phone on its side, in English and Turkish. `node browser.mjs chromium book` runs this alone.
if (!ONLY || ONLY === 'book') {
  const BOOK = await import('./book.js');
  const two = playYear('random', 3, undefined, 2), cut = 14;
  const save = { v: 3, seasons: two.map((s, k) => ({ seed: s.seed, acts: k === 1 ? s.acts.slice(0, cut) : s.acts, r: s.r })) }, rest = two[1].acts.slice(cut);
  const want = BOOK.people(save).map(e => e.who);
  // the game's own keys, byte for byte (`hub:opened` is kit/home.js's: the first press or key on the page writes it once)
  const snap = page => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('advisors:')).sort()));
  const focus = page => page.evaluate(() => document.activeElement?.id ?? null);
  const raw = text => /\{\w+\}|\bwho\.\w|\b(later|ret)\.\w+|\.(say|wall|after)\b|recap[A-Z]|book[A-Z]/.test(text);
  for (const size of [{ width: 320, height: 568 }, { width: 360, height: 740 }, { width: 844, height: 390 }]) for (const lang of ['en', 'tr']) {
    const where = `book ${size.width}x${size.height} ${lang}`;
    const { ctx, page, errors } = await open(size, lang, { key: SIM.SAVE_KEY, value: JSON.stringify(save) });
    try {
      // the book from the menu: every person met, one a page; every page fits its screen and is written
      ok(await page.isVisible('#bookMenu'), `${where}: the menu offers the book`);
      await layoutOk(page, `${where} menu`);
      let before = await snap(page);
      await page.click('#bookMenu'); await sleep(250);
      let s = await st(page);
      ok(s.book?.from === 'menu' && JSON.stringify(s.book.people) === JSON.stringify(want), `${where}: the book holds the people of the save (${s.book?.people})`);
      ok(await focus(page) === 'bookClose', `${where}: the open book takes the focus`);
      const seen = [];
      for (let i = 0; i < want.length; i++) {
        const b = (await st(page)).book; seen.push(b.who);
        ok(b.fits && b.name && b.lines.length >= 1 && !raw(b.name + b.lines.join(' ')), `${where}: ${b.who}'s page fits and is written (${JSON.stringify(b.lines).slice(0, 160)})`);
        if (i === 0) await layoutOk(page, `${where} open book`);
        await page.keyboard.press('ArrowRight');
      }
      ok(new Set(seen).size === want.length && (await st(page)).book.who === seen[0], `${where}: Right turns through every page and comes round`);
      // a face in the row opens that person
      if (await page.isVisible(`#bookFaces button[data-who="stranger"]`)) { await page.click(`#bookFaces button[data-who="stranger"]`); ok((await st(page)).book.who === 'stranger', `${where}: a face opens its page`); }
      else for (let i = 0; i < want.length && (await st(page)).book.who !== 'stranger'; i++) await page.click('#bookNext');
      s = await st(page);
      ok(s.book.who === 'stranger' && s.book.lines.length >= 2 && s.book.fits, `${where}: the stranger's page keeps more than one line (${JSON.stringify(s.book.lines).slice(0, 200)})`);
      if (size.width === 360) await shot360(page, lang, 'book');
      await page.keyboard.press('Escape'); s = await st(page);
      ok(!s.book && s.screen === 'menu' && await focus(page) === 'bookMenu', `${where}: Escape closes the book and gives the focus back`);
      ok(await snap(page) === before, `${where}: opening the book wrote nothing to storage`);
      // the winter mark: drawn as book.js gives it, and it says what the strip says
      await page.click('#play'); await until(page, () => window.advisorsState().screen === 'play', null, 'play'); await sleep(900);
      s = await st(page);
      const live = SIM.fromSave(save), f = SIM.forecast(live), m = BOOK.winterMark(live);
      // a short screen hides the strip (visibility, not display), and the bar with it
      ok(s.forecastSeen === size.height >= 480 && s.markSeen === (size.height >= 480 && !!(s.mark && s.mark.drawn)), `${where}: the strip and its bar are seen only where there is room (strip ${s.forecastSeen}, bar ${s.markSeen})`);
      if (size.height >= 480) {
        ok(s.mark && s.mark.store === f.store && s.mark.need === f.needs && s.mark.cover === f.cover, `${where}: the mark is the forecast's (${JSON.stringify(s.mark)})`);
        ok(s.mark?.drawn && Math.abs(s.mark.drawn.fill - m.fill) < 0.02 && Math.abs(s.mark.drawn.notch - m.notch) < 0.02 && s.mark.drawn.width >= 200, `${where}: the bar is drawn to the mark (${JSON.stringify(s.mark?.drawn)} for ${m.fill.toFixed(3)}, ${m.notch.toFixed(3)})`);
        const text = await page.textContent('#forecast');
        // one line when the store is at least three sacks ahead of the test (2026-12-22); otherwise the forecast's numbers
        const ahead = f.meals > 0 && !f.warn && !f.missing && f.store - f.needs >= 3;
        ok(s.forecast.brief === ahead && (ahead ? text.includes('✓') && !/\d+ (sacks|çuval)/.test(text) : text.includes(String(f.needs)) && text.includes(String(f.store))), `${where}: the strip says the same numbers, or one line when well ahead (${ahead}: "${text}")`);
        await layoutOk(page, `${where} play with the mark`);
        if (size.width === 360) await shot360(page, lang, 'mark');
      }
      // the book from the pause card: the season stays paused, the pause key does not reach it, the focus comes back
      await page.keyboard.press('Escape'); await until(page, () => window.advisorsState().paused, null, 'pause'); await sleep(250);
      ok(await page.isVisible('#bookPause'), `${where}: the pause card offers the book`);
      // a phone on its side scrolls the pause card (as before the book's button: 491 px of card in 388); not judged here
      if (size.height >= 480) await layoutOk(page, `${where} pause card`);
      before = await snap(page);
      await page.click('#bookPause'); await sleep(200); await page.keyboard.press('p'); await sleep(100); s = await st(page);
      ok(s.book?.from === 'pause' && s.paused && s.screen === 'play', `${where}: the book over the pause card keeps the pause (${JSON.stringify({ from: s.book?.from, paused: s.paused })})`);
      // the season in hand: only what its cards showed (no garden voice), and its acts untouched
      const open2 = s.book.people.length; ok(open2 === want.length, `${where}: the same people from the pause card`);
      await page.click('#bookClose'); s = await st(page);
      ok(!s.book && s.paused && await focus(page) === 'bookPause', `${where}: closing returns to the pause card`);
      ok(await snap(page) === before, `${where}: the book from pause wrote nothing to storage`);
      await page.click('#resume'); await until(page, () => !window.advisorsState().paused, null, 'resume');
      const acts = (await st(page)).acts; ok(acts === cut, `${where}: the season stands where it stood (${acts} acts)`);
      // the recap: after the last card, before the garden; then the book from the recap and from the garden
      // the last cards are played by real taps, so the page's own last-card transition is what leads to the recap
      await page.evaluate(a => window.advisorsPlay(a), rest.slice(0, -3)); await sleep(700);
      for (let i = 0; i < 12 && (await st(page)).screen === 'play'; i++) {
        await until(page, () => { const x = window.advisorsState(); return x.screen !== 'play' || (x.card && !x.busy); }, null, 'a card to tap');
        const x = await st(page); if (x.screen !== 'play') break;
        const at = x.options ? x.panels[x.options.left?.ok === false ? 'right' : 'left'] : x.cardAt;
        await page.mouse.click(at.x, at.y);
        await until(page, n => { const y = window.advisorsState(); return y.screen !== 'play' || y.acts > n; }, x.acts, 'the tap to be taken').catch(() => {});
      }
      await until(page, () => window.advisorsState().screen === 'recap', null, 'the recap after the last card, tapped by hand'); await sleep(300);
      s = await st(page);
      const closed = BOOK.recap(await stored(page));
      ok(!!closed && closed.season === 2, `${where}: the season the taps closed is saved`);
      // a key held through the last card (its repeats, and the button's own activation from one) does not walk on
      await sleep(600);
      await page.evaluate(() => { const b = document.getElementById('recapGo'); b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true })); b.click(); });
      await sleep(200); ok((await st(page)).screen === 'recap', `${where}: a held key does not skip the recap`);
      // the bar stays inside the card, and tells what its sentence tells
      ok(!s.recap.bar || (s.recap.barAt?.inside && s.recap.bar.covered === (s.recap.winter.missing === 0)), `${where}: the recap's bar is inside the card and agrees with its sentence (${JSON.stringify(s.recap.barAt)} ${JSON.stringify(s.recap.bar)})`);
      ok(s.recap?.fits && !raw(s.recap.text), `${where}: the recap fits with no scroll and is written (${s.recap?.text.slice(0, 200)})`);
      ok(s.recap.season === 2 && s.recap.choices >= 1 && JSON.stringify([s.recap.helped, s.recap.turned, s.recap.mended, s.recap.left, s.recap.winter]) === JSON.stringify([closed.helped, closed.turned, closed.mended, closed.left, closed.winter]), `${where}: the recap tells book.js's season (${JSON.stringify(s.recap).slice(0, 200)})`);
      ok(await focus(page) === 'recapGo', `${where}: the recap's button has the focus`);
      await layoutOk(page, `${where} recap`);
      if (size.width === 360) await shot360(page, lang, 'recap');
      before = await snap(page);
      await page.click('#recapBook'); await sleep(200); s = await st(page);
      ok(s.book?.from === 'recap' && s.book.fits, `${where}: the recap opens the book`);
      // on the recap the garden has not been seen: the book is the one book.js gives for an unwalked season
      { const pages = BOOK.people(await stored(page)); ok(JSON.stringify(pages.map(e => e.who)) === JSON.stringify(s.book.people) && pages.reduce((best, e) => (e.last >= best.last ? e : best)).who === s.book.who, `${where}: the recap's book opens at the person heard from last (${s.book.who})`); }
      await page.keyboard.press('Escape'); ok(await focus(page) === 'recapBook' && (await st(page)).screen === 'recap', `${where}: and the book closes back to the recap`);
      ok(await snap(page) === before, `${where}: the recap and its book wrote nothing to storage`);
      await sleep(500); await page.click('#recapGo'); await until(page, () => window.advisorsState().screen === 'garden', null, 'garden'); await sleep(600);
      await layoutOk(page, `${where} garden with the book button`);
      await page.click('#bookGarden'); await sleep(200); s = await st(page);
      // the season has closed: its people now speak as the garden does, and tell what came of it
      ok(s.book?.from === 'garden' && s.book.fits && !raw(s.book.lines.join(' ')), `${where}: the garden opens the book (${s.book?.who})`);
      // closing it leaves the keys to the garden: Enter speaks to whoever is near, it does not open the book again
      await page.keyboard.press('Escape'); await sleep(150);
      ok(await focus(page) !== 'bookGarden', `${where}: the garden's book button does not keep the focus (${await focus(page)})`);
      await page.keyboard.press('Enter'); await sleep(200); ok(!(await st(page)).book, `${where}: Enter in the garden does not reopen the book`);
      // the menu's garden visit has no recap
      await page.click('#gardenMenu'); await until(page, () => window.advisorsState().screen === 'menu', null, 'menu');
      await page.click('#stayGarden'); await sleep(400); ok((await st(page)).screen === 'garden', `${where}: a visit from the menu goes straight into the garden`);
      ok(errors.length === 0, `${where}: page errors: ${errors.join(' | ')}`);
    } catch (e) { ok(false, `${where}: ${e.message}`); }
    await ctx.close();
  }
  // a keeper in the fog: the season in hand keeps the moon's borrowed words; once it closes, the wall is named
  {
    const cool = playYear('always-cool', 7, undefined, 1)[0], k = 20, fog = { v: 3, seasons: [{ seed: cool.seed, acts: cool.acts.slice(0, k), r: cool.r }] };
    const { ctx, page, errors } = await open({ width: 360, height: 740 }, 'en', { key: SIM.SAVE_KEY, value: JSON.stringify(fog) });
    try {
      await page.click('#bookMenu'); await sleep(200); const all = [];
      const n = (await st(page)).book.of; for (let i = 0; i < n; i++) { all.push(...(await st(page)).book.lines); await page.keyboard.press('ArrowRight'); }
      const text = all.join(' | ');
      ok(/“[^”]+”/.test(text) && !/A gate that stayed barred|Later/.test(text), `book fog: the open season quotes its cards and names no wall ("${text.slice(0, 200)}")`);
      ok(BOOK.people(fog).some(e => e.moments.some(m => m.lines.some(p => p.key.endsWith('.c.mask')))), 'book fog: this save has a course taken in borrowed words');
      await page.keyboard.press('Escape'); await page.click('#play'); await until(page, () => window.advisorsState().screen === 'play', null, 'play');
      await page.evaluate(a => window.advisorsPlay(a), cool.acts.slice(k)); await until(page, () => window.advisorsState().screen === 'recap', null, 'recap');
      const r = (await st(page)).recap; ok(r.fits && r.turned.length > 0 && r.helped.length === 0 === (BOOK.recap(SIM.toSave(cool)).helped.length === 0), `book fog: the closed season's recap names who was turned away (${r.turned})`);
      const toStranger = async () => { for (let i = 0; i < 30 && (await st(page)).book.who !== 'stranger'; i++) await page.click('#bookNext'); return (await st(page)).book.lines.join(' '); };
      await page.click('#recapBook'); await sleep(200);
      ok(!/A gate that stayed barred|Later/.test(await toStranger()), 'book fog: on the recap, before the garden, the book still speaks as the cards did');
      await page.click('#bookClose'); await sleep(500); await page.click('#recapGo'); await until(page, () => window.advisorsState().screen === 'garden', null, 'garden'); await sleep(400);
      await page.click('#bookGarden'); await sleep(200);
      ok(/A gate that stayed barred/.test(await toStranger()), 'book fog: once its garden is walked, the book speaks as the garden does');
      ok(errors.length === 0, `book fog: page errors: ${errors.join(' | ')}`);
    } catch (e) { ok(false, `book fog: ${e.message}`); }
    await ctx.close();
  }
  // a store short of the need: the notch stands past the grain and the coins
  {
    const w = findSave((s, c) => decide(c) && s.day >= 8 && SIM.forecast(s).missing > 1, ['always-warm', 'random', 'alternate'], 200);
    ok(!!w, 'mark short: a season short of its winter exists');
    if (w) { const { ctx, page, errors } = await open({ width: 360, height: 740 }, 'en', V3(w.save));
      try {
        await toPlay(page); const s = await st(page);
        ok(s.mark && !s.mark.covered && s.mark.drawn.notch > s.mark.drawn.fill + 0.02 && s.mark.drawn.notch <= 0.81, `mark short: the notch stands beyond the store (${JSON.stringify(s.mark)})`);
        await shot360(page, 'en', 'mark-short');
        ok(errors.length === 0, `mark short: page errors: ${errors.join(' | ')}`);
      } catch (e) { ok(false, `mark short: ${e.message}`); }
      await ctx.close(); }
  }
  // Nothing unseen, on the page: a garden counts as walked only when it was entered in this visit, in this village.
  {
    const garden = /You opened the gate when the soup was thin|You carried my honey down the hill|hives went to you/;
    const pages = async page => { const all = []; const n = (await st(page)).book.of; for (let i = 0; i < n; i++) { const b = (await st(page)).book; all.push(...b.lines); await page.keyboard.press('ArrowRight'); } return all.join(' | '); };
    const warm = playYear('careful', 5, undefined, 1)[0], cool = playYear('always-cool', 5, undefined, 1)[0];
    ok(garden.test(Object.values({ a: 'You opened the gate when the soup was thin.' }).join()) && warm.log.some(e => e.id === 'stranger' && e.pick === 'w'), 'book walked: the careful keeper of seed 5 opens the gate');
    // a reload at the recap, then on into season 2 without entering the garden
    { const { ctx, page, errors } = await open({ width: 360, height: 740 }, 'en', V3(SIM.toSave(warm)));
      try {
        await page.click('#play'); await until(page, () => ['play', 'garden'].includes(window.advisorsState().screen), null, 'season 2 or the garden');
        let s = await st(page);
        if (s.screen === 'garden') ok(false, 'book walked: Continue after a reload leads through the garden; this case needs another way in');
        else {
          await sleep(600); await page.keyboard.press('Escape'); await until(page, () => window.advisorsState().paused, null, 'pause'); await page.click('#bookPause'); await sleep(200);
          const text = await pages(page);
          ok(s.season === 2 && !garden.test(text) && !/Later/.test(text) && /“Open the gate\. Share the soup\.”/.test(text), `book walked: after a reload at the recap the book reads as the cards did ("${text.slice(0, 160)}")`);
        }
        ok(errors.length === 0, `book walked reload: page errors: ${errors.join(' | ')}`);
      } catch (e) { ok(false, `book walked reload: ${e.message}`); }
      await ctx.close(); }
    // a second village with the same seed, with no reload between: the first village's garden visit is not its own
    { const { ctx, page, errors } = await open({ width: 360, height: 740 }, 'en', V3(SIM.toSave(cool)));
      try {
        await page.click('#stayGarden'); await toGarden(page, 'first village garden', true); await sleep(300);
        await page.click('#bookGarden'); await sleep(200); ok(/A gate that stayed barred/.test(await pages(page)), 'book walked: the first village, its garden walked, is told as the garden tells it');
        await page.click('#bookClose'); await page.click('#gardenMenu'); await until(page, () => window.advisorsState().screen === 'menu', null, 'menu');
        await page.click('#newVillage'); await page.click('#leaveYes'); await until(page, () => window.advisorsState().screen === 'play' && window.advisorsState().acts === 0, null, 'a new village'); await sleep(400);
        await page.evaluate(a => window.advisorsPlay(a), warm.acts); await until(page, () => window.advisorsState().screen === 'recap', null, 'the new village\'s recap'); await sleep(300);
        ok(JSON.stringify((await stored(page)).seasons[0].acts) === JSON.stringify(warm.acts), 'book walked: the new village has the same seed and the careful keeper\'s acts');
        await page.click('#recapBook'); await sleep(200); let text = await pages(page);
        ok(!garden.test(text) && !/Later/.test(text), `book walked: a new village with the same seed does not inherit the old garden visit ("${text.slice(0, 160)}")`);
        await page.click('#bookClose'); await sleep(500); await page.click('#recapGo'); await until(page, () => window.advisorsState().screen === 'garden', null, 'garden'); await sleep(300);
        await page.click('#bookGarden'); await sleep(200); text = await pages(page);
        ok(/You opened the gate when the soup was thin/.test(text), 'book walked: once its own garden is entered, it is told as the garden tells it');
        ok(errors.length === 0, `book walked village: page errors: ${errors.join(' | ')}`);
      } catch (e) { ok(false, `book walked village: ${e.message}`); }
      await ctx.close(); }
  }
  // the last winter meal eaten, days still to play: no bar (it stayed drawn: `#forecast span` outranked `.mark[hidden]`)
  {
    const w = findSave((s, c) => decide(c) && !s.done && s.log.some(e => e.kind === 'winter') && BOOK.winterMark(s) === null, ['careful', 'random', 'always-warm'], 60);
    ok(!!w, 'mark gone: a season with its last meal eaten and a choice still to make exists');
    // reach it by play, so the bar was drawn the card before
    if (w) { const { ctx, page, errors } = await open({ width: 360, height: 740 }, 'en', V3({ v: 3, seasons: [{ ...w.save.seasons[0], acts: w.save.seasons[0].acts.slice(0, -1) }] }));
      try {
        await toPlay(page); const was = await st(page);
        await page.evaluate(a => window.advisorsPlay([a]), w.save.seasons[0].acts.at(-1)); await sleep(700);
        const now = await st(page);
        ok(was.markSeen && now.mark === null && now.markSeen === false, `mark gone: the bar leaves with the last meal (before ${was.markSeen}, after ${now.markSeen}, day ${now.day})`);
        ok(errors.length === 0, `mark gone: page errors: ${errors.join(' | ')}`);
      } catch (e) { ok(false, `mark gone: ${e.message}`); }
      await ctx.close(); }
  }
  console.log(`recaps passed through on the way to a garden: ${recaps}`);
}

// ---------------------------------------------------------------- the polish round, 2026-12-22 (third argument `polish`, or a full run)
if (!ONLY || ONLY === 'polish') {
  const BOOK = await import('./book.js'), words = await import('./words.js');
  const PONLY = ONLY === 'polish' ? process.argv[4] ?? '' : '';
  const setKeys = (page, kv) => page.evaluate(kv => { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); }, kv);
  async function pol(name, size, lang, save, fn, { extra = '', set = null, more = {} } = {}) {
    if (PONLY && !name.includes(PONLY)) return;
    ran.polish++;
    const o = await open(size, lang, save ? V3(save) : null, extra, more);
    try {
      if (set) { await setKeys(o.page, set); await o.page.reload(); await o.page.waitForFunction(() => window.advisorsState?.().screen === 'menu', null, { timeout: 15000 }); }
      await fn(o); ok(o.errors.length === 0, `polish ${name}: page errors: ${o.errors.join(' | ')}`);
    } catch (e) { ok(false, `polish ${name}: ${e.message.slice(0, 300)}`); }
    await o.ctx.close();
  }
  // Is a text really on the canvas? Each fillText of a watched text (by its words and its font) is measured on the canvas
  // itself: the pixels its box held just before and just after. Every entry is kept, so no check samples a moment.
  // Known bad: the badge at alpha 0, the badge without its words, a change without its number.
  const watchInk = page => page.evaluate(() => {
    if (window.__ink) { window.__ink.length = 0; return; }
    const ink = window.__ink = [], P = CanvasRenderingContext2D.prototype, real = P.fillText; window.__watch = [];
    P.fillText = function (txt, x, y, ...rest) {
      if (this.canvas.id !== 'c' || !window.__watch.some(w => w.text === txt && this.font.includes(w.font))) return real.call(this, txt, x, y, ...rest);
      // a centred line starts half its width to the left of x: sampled from x, half the box is empty (WebKit's lighter ink then fell under the limit)
      const m = this.getTransform(), w = this.measureText(txt).width, q = m.transformPoint({ x: this.textAlign === 'center' ? x - w / 2 : x, y: y - 9 }), W = Math.max(1, Math.ceil(w * m.a)), H = Math.ceil(18 * m.d);
      const a = this.getImageData(q.x, q.y, W, H).data; real.call(this, txt, x, y, ...rest); const b = this.getImageData(q.x, q.y, W, H).data;
      let px = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 200) px++;
      ink.push({ text: txt, share: px / (W * H), x: q.x / m.a, y: q.y / m.d });
    };
  });
  const watch = (page, list) => page.evaluate(l => { window.__watch = l; window.__ink.length = 0; }, list);
  const inked = (page, texts, what) => until(page, ts => ts.every(x => window.__ink.some(i => i.text === x && i.share > 0.08)), texts, what);
  const play = async page => { await page.click('#play'); await until(page, () => window.advisorsState().screen === 'play', null, 'play'); await sleep(500); };
  const step = (page, a) => page.evaluate(a => window.advisorsPlay([a]), a);
  const SIZES = [{ width: 320, height: 568 }, { width: 360, height: 740 }, { width: 390, height: 844 }];
  const warmYear = playYear('always-warm', 2, undefined, 4), coolYear = playYear('always-cool', 3, undefined, 4), careYear = playYear('careful', 7, undefined, 8);
  const saveOf = (year, n, cut = null) => ({ v: 3, seasons: year.slice(0, n).map((s, i) => ({ seed: s.seed, r: s.r, acts: i === n - 1 && cut !== null ? s.acts.slice(0, cut) : s.acts.slice() })) });

  // 1. B2: a card read without choosing holds all its words, at three phone sizes, in both languages. Known bad: the
  // travellers' news at 360x740 in English, whose second line ran out of the card and over the lights (before/ page).
  for (const size of SIZES) for (const lang of ['en', 'tr']) await pol(`news sweep ${size.width}x${size.height} ${lang}`, size, lang, null, async ({ page }) => {
    let cards = 0, tall = 0; const bad = [], ids = new Set();
    for (const [year, n] of [[warmYear, 1], [coolYear, 1], [warmYear, 4], [careYear, 5]]) {
      await page.evaluate(v => { localStorage.setItem(v.key, v.value); }, V3(saveOf(year, n, 0))); await page.reload(); await page.waitForFunction(() => window.advisorsState?.().screen === 'menu'); await play(page);
      const acts = year[n - 1].acts;
      for (let k = 0; k < acts.length; k++) {
        if (acts[k] === 'n') {
          await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
          const s = await st(page), q = s.quiet, c = s.rects.card;
          if (!q || s.card.kind === 'result') { await step(page, 'n'); continue; }
          cards++; ids.add(s.card.id); if (q.rows > 4) tall++;
          const lowest = Math.min(s.lights ? Math.min(s.lights.left.y, s.lights.right.y) - 12 : 1e9, size.height);
          if (!(q.fits && q.size >= 14 && q.textBottom <= (q.goTop ?? q.cardBottom) + 0.5 && q.textBottom <= q.cardBottom - 8 && (q.goBottom ?? 0) <= q.cardBottom + 0.5 && q.cardBottom <= lowest && c.y >= 0 && c.x >= 0 && c.x + c.w <= size.width + 0.5))
            bad.push(`${s.card.id} ${JSON.stringify(q)} card ${Math.round(c.y)}..${Math.round(c.y + c.h)} lights ${Math.round(lowest)}`);
        }
        await step(page, acts[k]);
      }
    }
    ok(cards >= 40 && ids.has('travellers.w') && !bad.length, `polish 1 ${size.width}x${size.height} ${lang}: every card read without choosing holds its words above "Tap to go on", inside the card, clear of the lights (${cards} cards, ${ids.size} kinds): ${bad.slice(0, 3).join(' ; ')}`);
  });

  // 3. B3: a change floats beside its count (or on a tab over the day dots), never through it
  for (const size of SIZES.slice(0, 2)) for (const reduce of [false, true]) await pol(`floats ${size.width} ${reduce ? 'reduced' : 'motion'}`, size, 'en', saveOf(warmYear, 2, 0), async ({ page }) => {
    await play(page); await watchInk(page); let seen = 0, tabs = 0; const bad = [];
    const hit = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;
    for (let k = 0; k < 26 && seen < 14; k++) {
      const s = await st(page); if (s.done || !s.card) break;
      if (!s.options) { await step(page, 'n'); continue; }
      const side = s.options.left.ok ? 'left' : 'right';
      await sleep(500); // past the new card's first moment, when a press chooses nothing
      await watch(page, Array.from({ length: 60 }, (_, v) => ['+', '\u2212'].map(m => ({ text: m + v, font: '800 14px' }))).flat());
      await tapAt(page, s.panels[side].x, s.panels[side].y);
      await until(page, n => window.advisorsState().acts > n, s.acts, 'the pick');
      // every counter the pick changed must be drawn with its change (the draw numbers each one), however slow the frame
      const after = await st(page), changed = Object.keys(s.numbers).filter(k => after.numbers[k] !== s.numbers[k]);
      await until(page, ([keys, n]) => { const f = window.advisorsState().floats; return keys.every(k => f[k] && f[k].n > n); }, [changed, s.floatN], `the change of ${changed} to be drawn`);
      await inked(page, changed.map(k => { const d = after.numbers[k] - s.numbers[k]; return (d > 0 ? '+' : '\u2212') + Math.abs(d); }), `the number of each change (${changed}) to be seen`);
      const f = Object.fromEntries(Object.entries((await st(page)).floats).filter(([k]) => changed.includes(k))), boxes = Object.values(f);
      for (const [key, b] of Object.entries(f)) {
        seen++; if (b.tab) tabs++;
        if (hit(b, b.count) || b.x < 0 || b.x + b.w > size.width || boxes.some(o => o !== b && (hit(b, o) || hit(b, o.count)))) bad.push(`${key} ${JSON.stringify(b)}`);
      }
      await until(page, () => !window.advisorsState().busy, null, 'the card to leave'); await sleep(250);
    }
    ok(seen >= 8 && !bad.length, `polish 3 ${size.width}x${size.height}${reduce ? ' reduced motion' : ''}: each change stands clear of every count and of the other changes (${seen} seen, ${tabs} on a tab): ${bad.slice(0, 3).join(' ; ')}`);
  }, { more: reduce ? { reducedMotion: 'reduce' } : {} });

  // 2. the dawn mark answers a dawn pick and no other; the winter aim asks for what the season deals
  const dawnAt = findSave((s, c) => c.kind === 'day' && s.day > 3 && ['w', 'c'].some(k => SIM.isDawn(c, k) && SIM.options(s)[k].ok) && ['w', 'c'].some(k => !SIM.isDawn(c, k) && SIM.options(s)[k].ok), ['careful']);
  ok(!!dawnAt, 'polish 2: a card with a dawn side and another side exists');
  if (dawnAt) for (const dawn of [true, false]) await pol(`dawn ${dawn ? 'pick' : 'other pick'}`, P, 'en', dawnAt.save, async ({ page }) => {
    await play(page); const s = await st(page), c = SIM.card(SIM.fromSave(dawnAt.save));
    const side = ['left', 'right'].find(k => SIM.isDawn(c, s.sides[k]) === dawn);
    await watchInk(page); await watch(page, [{ text: words.tables.en.dawnMark, font: 'px' }, { text: words.tables.en.dawnWhy, font: 'px' }]);
    await tapAt(page, s.panels[side].x, s.panels[side].y);
    await until(page, n => window.advisorsState().acts > n, s.acts, 'the pick');
    if (dawn) await inked(page, [words.tables.en.dawnMark, words.tables.en.dawnWhy], 'the badge to be seen');
    // the badge's draw sets `dawn.drawn` to the number of its pick: waited for, not sampled inside its 1.9 seconds
    if (dawn) await until(page, n => { const d = window.advisorsState().dawn; return d.picks === n + 1 && d.drawn === d.picks && window.advisorsState().fx.includes('dawn'); }, s.dawn.picks, 'the dawn badge to be drawn and its cue to sound');
    else await sleep(1200);
    const a = await st(page), said = await page.textContent('#say');
    ok(a.acts === s.acts + 1 && a.dawn.picks === s.dawn.picks + (dawn ? 1 : 0) && a.dawn.drawn === s.dawn.drawn + (dawn ? 1 : 0) && a.fx.includes('dawn') === dawn && /dawn/.test(said) === dawn, `polish 2: the dawn mark ${dawn ? 'answers a dawn choice' : 'stays away from another choice'} (${JSON.stringify({ dawn: a.dawn, said })})`);
  });
  {
    // a village under way before this round keeps three for the seasons already dealt, and says how many are possible
    let old = null;
    for (let seed = 1; seed < 60 && !old; seed++) { const y = playYear('careful', seed, undefined, 4); if (SIM.aim(y[3]).possible === 2) old = y; }
    const cut = old[3].acts.length - 3, live = SIM.fromSave(saveOf(old, 4, cut)), have = SIM.aim(live).have;
    await pol('dawn old village', P, 'en', saveOf(old, 4, cut), async ({ page }) => {
      await play(page); let s = await st(page), text = await page.textContent('#forecast');
      ok(s.sim.dawnFrom === 5 && s.aim.goal === 3 && s.aim.possible === 2 && /only 2 possible/.test(text), `polish 2: a season dealt before the change keeps its goal of three and says two are possible ("${text}", ${JSON.stringify(s.sim)})`);
      await setKeys(page, { 'advisors:set:aims': 'stretch' }); await page.reload(); await page.waitForFunction(() => window.advisorsState?.().screen === 'menu'); await play(page); const hard = await page.textContent('#forecast');
      ok(/Harder aim: 3 hard days at dawn/.test(hard) && /only 2 possible/.test(hard) && !/every hard day/.test(hard), `review 8: the harder aim of that winter names its three and says two are possible, never "every hard day" ("${hard}")`);
      await page.evaluate(() => localStorage.removeItem('advisors:set:aims')); await page.reload(); await page.waitForFunction(() => window.advisorsState?.().screen === 'menu'); await play(page);
      const kept = await page.evaluate(() => localStorage.getItem('advisors:aims'));
      ok(kept === JSON.stringify({ v: 1, list: [[old[0].seed, 5]] }), `polish 2: the old village's first load writes where the new goal begins (${kept})`);
      // the same village begun under the new goal
      await setKeys(page, { 'advisors:aims': JSON.stringify({ v: 1, list: [[old[0].seed, 1]] }) }); await page.reload(); await page.waitForFunction(() => window.advisorsState?.().screen === 'menu'); await play(page);
      s = await st(page); text = await page.textContent('#forecast');
      ok(s.sim.dawnFrom === 1 && s.aim.goal === 2 && s.aim.have === have && !/possible/.test(text), `polish 2: dealt under the new goal the same winter asks for two ("${text}")`);
      ok(JSON.stringify((await stored(page)).seasons.map(x => x.acts.length)) === JSON.stringify(saveOf(old, 4, cut).seasons.map(x => x.acts.length)), 'polish 2: neither reading changed the save');
      // review 3: a marker of another version, shape, village or range is no marker: the winter keeps its goal of three
      for (const forged of [{ v: 99, seed: old[0].seed, from: 0 }, { v: 1, seed: old[0].seed, from: 1 }, { v: 1, list: [[old[0].seed, 0]] }, { v: 1, list: [[old[0].seed + 1, 1]] }, { v: 1, list: [[old[0].seed, 1]], more: 1 }]) {
        await setKeys(page, { 'advisors:aims': JSON.stringify(forged) }); await page.reload(); await page.waitForFunction(() => window.advisorsState?.().screen === 'menu'); await play(page);
        s = await st(page); ok(s.sim.dawnFrom === 5 && s.aim.goal === 3 && s.aim.met === false, `review 3: the marker ${JSON.stringify(forged)} does not change a winter already dealt (${JSON.stringify(s.aim)})`);
      }
    });
    // the cutover holds across a reload: three seasons closed before this round, the fourth dealt after it
    await pol('dawn next season', P, 'en', saveOf(old, 3), async ({ page }) => {
      ok((await st(page)).sim.dawnFrom === 4, 'polish 2: three seasons dealt before the change: the new goal begins with the fourth');
      await play(page); let s = await st(page);
      ok(s.season === 4 && s.aim.goal === 2 && s.aim.possible === 2, `polish 2: the season dealt next asks for what it deals (${JSON.stringify(s.aim)})`);
      await step(page, old[3].acts[0]); await page.reload(); await page.waitForFunction(() => window.advisorsState?.().screen === 'menu'); await play(page); s = await st(page);
      ok(s.season === 4 && s.sim.dawnFrom === 4 && s.aim.goal === 2, `polish 2: after a reload that season still asks for two (${JSON.stringify([s.sim, s.aim])})`);
    });
    // review 3: tab B reads on in the old winter in the very moment tab A begins a new village (after A's first look at
    // the save, before A's own write; the draw of the new seed stands in that gap). A takes up B's save, writes no
    // cutoff for the village that never stood, and the old winter keeps its goal of three.
    await pol('dawn two tabs', P, 'en', saveOf(old, 4, cut), async ({ page }) => {
      await page.goto(`${base}/advisors/?lang=en&labRunSource=agent`); await page.waitForFunction(() => window.advisorsState?.().screen === 'menu');
      const theirs = JSON.stringify(saveOf(old, 4, cut + 1)), before = await page.evaluate(() => localStorage.getItem('advisors:aims'));
      await page.click('#newVillage'); await until(page, () => document.getElementById('leaveYes').offsetParent !== null, null, 'the confirm');
      const wrote = await page.evaluate(([k, v]) => { const random = Math.random; let n = 0; Math.random = () => { n++; localStorage.setItem(k, v); return random(); }; document.getElementById('leaveYes').click(); Math.random = random; return n; }, [SIM.SAVE_KEY, theirs]);
      const now = await page.evaluate(k => ({ save: localStorage.getItem(k), aims: localStorage.getItem('advisors:aims') }), SIM.SAVE_KEY), s = await st(page);
      ok(wrote > 0 && now.save === theirs && before === JSON.stringify({ v: 1, list: [[old[0].seed, 5]] }) && now.aims === before, `review 3 two tabs: the other tab's save stands and so does its cutoff (${wrote}, ${before} / ${now.aims})`);
      ok(s.season === 4 && s.sim.dawnFrom === 5 && s.aim.goal === 3 && s.aim.met === false, `review 3 two tabs: the old winter keeps its goal of three (${JSON.stringify([s.sim, s.aim])})`);
    });
    // a new village whose first write is refused gets its cutoff when a write stands
    await pol('dawn refused write', P, 'en', null, async ({ page }) => {
      await page.evaluate(k => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (key === k && window.__fail) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, key, v); }; window.__fail = true; }, SIM.SAVE_KEY);
      await play(page); ok((await st(page)).unsaved && await page.evaluate(() => localStorage.getItem('advisors:aims')) === null, 'review 3: a village that is not saved has no cutoff stored');
      await page.evaluate(() => { window.__fail = false; }); await until(page, () => !window.advisorsState().unsaved, null, 'the retry');
      const k = await page.evaluate(() => localStorage.getItem('advisors:aims')); ok(k === JSON.stringify({ v: 1, list: [[(await stored(page)).seasons[0].seed, 1]] }), `review 3: the retry that saves it stores its cutoff (${k})`);
    });
    // a new village writes its own mark
    await pol('dawn new village', P, 'en', null, async ({ page }) => {
      await play(page); const k = JSON.parse(await page.evaluate(() => localStorage.getItem('advisors:aims')));
      ok(JSON.stringify(k) === JSON.stringify({ v: 1, list: [[(await stored(page)).seasons[0].seed, 1]] }) && (await st(page)).sim.dawnFrom === 1, `polish 2: a new village is dealt under the new goal (${JSON.stringify(k)})`);
    });
  }

  // the dawn mark never lies over a card or a course: each frame that draws it is compared with what the player reads.
  // Known bad: the badge at the card's middle (320x568 with the full forecast, and 568x320, both in Turkish)
  for (const [w, h] of [[320, 568], [568, 320], [360, 740]]) await pol(`dawn place ${w}`, { width: w, height: h }, 'tr', dawnAt.save, async ({ page }) => {
    await play(page); const s = await st(page), c = SIM.card(SIM.fromSave(dawnAt.save)), side = ['left', 'right'].find(k => SIM.isDawn(c, s.sides[k]));
    await page.evaluate(() => { const seen = window.__boxes = []; const f = () => { const a = window.advisorsState(); if (a.dawn.box) seen.push({ b: a.dawn.box, card: a.rects.card, panels: a.rects.panels ?? null, on: a.card?.id, H: innerHeight, W: innerWidth }); requestAnimationFrame(f); }; f(); });
    await watchInk(page); await watch(page, [{ text: words.tables.tr.dawnMark, font: 'px' }]);
    await tapAt(page, s.panels[side].x, s.panels[side].y); await inked(page, [words.tables.tr.dawnMark], 'the badge to be seen');
    await until(page, ([n, id]) => { const a = window.advisorsState(); return a.dawn.picks > n && !a.dawn.box && a.card && a.card.id !== id; }, [s.dawn.picks, s.card.id], 'the badge to go');
    const seen = await page.evaluate(() => window.__boxes), over = seen.filter(({ b, card, panels, H, W }) => b.x < 0 || b.x + b.w > W || b.y + b.h > H || [card, ...Object.values(panels ?? {})].some(q => q && Math.min(b.x + b.w, q.x + q.w) - Math.max(b.x, q.x) > 0.5 && Math.min(b.y + b.h, q.y + q.h) - Math.max(b.y, q.y) > 0.5));
    ok(seen.length > 5 && seen.some(x => x.on !== s.card.id) && !over.length, `review the dawn mark at ${w}x${h}: clear of the card and its courses in every frame (${seen.length} frames, ${over.length} over: ${JSON.stringify(over[0] ?? null)})`);
  }, { set: w === 320 ? { 'advisors:set:forecast': 'full' } : null });

  // on a short screen the winter's warning comes with the day's name; the dawn mark must not keep it back, since the next
  // touch ends both. Known bad: the whole banner held until the mark was gone
  {
    // always-sun, seed 185: the one case found in 9,900 seasons (11 bots, 300 seeds, 3 seasons)
    const y = playYear('always-warm', 185, undefined, 1), sv = saveOf(y, 1, 19), s = SIM.fromSave(sv), n = SIM.fromSave(saveOf(y, 1, 20)), f = SIM.forecast(n), k = y[0].acts[19];
    const warned = SIM.isDawn(SIM.card(s), k) && n.day !== s.day && f?.warn ? { sv, k, families: f.families } : null;
    ok(!!warned, 'review: a dawn choice on the eve of a short winter exists');
    if (warned) await pol('dawn warning 568', { width: 568, height: 320 }, 'en', warned.sv, async ({ page }) => {
      await play(page); const s = await st(page), side = ['left', 'right'].find(k => s.sides[k] === warned.k), text = words.t.count('fc_warn', warned.families, { families: warned.families });
      await watchInk(page); await watch(page, [{ text, font: 'px' }]); await tapAt(page, s.panels[side].x, s.panels[side].y);
      await until(page, n => window.advisorsState().acts > n, s.acts, 'the pick');
      await page.evaluate(() => { window.__whileMark = 0; const f = () => { if (window.advisorsState().dawn.box && window.__ink.some(i => i.share > 0.08)) window.__whileMark++; requestAnimationFrame(f); }; f(); });
      await until(page, () => window.advisorsState().dawn.box === null && window.advisorsState().dawn.drawn > 0, null, 'the mark to go');
      const n = await page.evaluate(() => window.__whileMark); ok(n > 5, `review dawn warning: "${text}" is seen while the dawn mark still stands (${n} frames)`);
    });
  }

  // 4, 5. the garden opens whole and names its cause; the first step brings the view close and leaves only the title
  for (const size of [...SIZES.slice(0, 2), { width: 1280, height: 720 }]) for (const [name, year] of [['always-sun', warmYear], ['always-moon', coolYear], ['careful', careYear]]) await pol(`garden ${name} ${size.width}`, size, 'en', saveOf(year, 4), async ({ page }) => {
    await page.click('#stayGarden'); await until(page, () => window.advisorsState().screen === 'garden', null, 'garden'); await sleep(2600);
    let s = await st(page); const whole = s.garden.framed, headWhole = s.head;
    ok(whole.mode === 'whole' && whole.share >= 0.8 && whole.total > 20, `polish 5 ${size.width}x${size.height} ${name}: the garden opens whole, clear of its words and buttons (${JSON.stringify(whole)})`);
    const c = BOOK.cause(saveOf(year, 4));
    // the year's cause stands under the title where the screen is 700 px tall or more; a shorter screen keeps the head small
    ok(s.garden.cause?.year === c.year.kind && (size.height < 700 ? s.garden.why === null : s.garden.why && s.garden.why.length > 20 && !/\{|why_|whyY_|who\./.test(s.garden.why)), `polish 4 ${size.width}x${size.height} ${name}: the garden says why it is a ${c.year.ending} year ("${s.garden.why}")`);
    if (c.year.kind === 'standing' && size.height >= 700) ok(s.garden.why.includes(`season ${c.year.first.season}, day ${c.year.first.day}`), `polish 4 ${name}: the oldest standing wall is named by its day ("${s.garden.why}")`);
    await layoutOk(page, `polish 5 ${size.width}x${size.height} ${name} whole`);
    // a step: only the title stays. Known bad: the walking view under the full head (the page before this round)
    await page.keyboard.press('ArrowRight'); await sleep(1500); s = await st(page);
    ok(s.garden.framed.mode === 'walk' && s.head < headWhole * 0.5 && s.head <= 64 && s.garden.zoom > whole.zoom, `polish 5 ${size.width}x${size.height} ${name}: on the first step the view comes close and the head is its title (${s.head} of ${headWhole} px, ${JSON.stringify(s.garden.framed)})`);
    console.log(`     garden ${name} ${size.width}x${size.height}: whole ${whole.clear}/${whole.total} clear at zoom ${whole.zoom}; walking ${s.garden.framed.clear}/${s.garden.framed.total} at zoom ${s.garden.framed.zoom}`);
    await page.focus('#gardenHead'); await page.keyboard.press('Enter'); await sleep(1500); s = await st(page);
    ok(s.garden.framed.mode === 'whole' && s.garden.framed.share >= 0.8 && s.head === headWhole, `polish 5 ${size.width}x${size.height} ${name}: Enter on the title shows the whole garden again (${JSON.stringify(s.garden.framed)})`);
    // and then the keys belong to the walk again, after Enter on the title and after a click on it: Enter talks.
    // Known bad: the title kept the focus and took every Enter after it
    if (size.width === 1280) for (const how of ['Enter', 'click']) {
      if (how === 'click') { await page.keyboard.press('ArrowLeft'); await sleep(900); await page.click('#gardenHead'); await sleep(900); ok((await st(page)).garden.framed.mode === 'whole', `review garden ${name}: a click on the title shows the whole garden`); }
      let said = null;
      for (let k = 0; k < 40 && !said; k++) {
        const { keeper, people } = (await st(page)).garden, to = people.map(q => [q.x - keeper.x, q.y + 18 - keeper.y]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0];
        await page.keyboard.press(Math.abs(to[0]) > Math.abs(to[1]) ? (to[0] < 0 ? 'ArrowLeft' : 'ArrowRight') : to[1] < 0 ? 'ArrowUp' : 'ArrowDown'); await sleep(500); await page.keyboard.press('Enter'); await sleep(150);
        if (await page.isVisible('#bubble')) said = await page.textContent('#bubble');
      }
      const g = (await st(page)).garden.framed; ok(!!said && g.mode === 'walk', `review garden ${name}: after ${how} on the title, an arrow and Enter still talk to whoever is near ("${said}", ${g.mode})`);
    }
  });
  {
    let lost = null;
    for (let seed = 1; seed < 80 && !lost; seed++) { const y = playYear('random', seed, undefined, 1), c = BOOK.recap(saveOf(y, 1)).why; if (c.kind === 'wall' && !c.mended) lost = y; }
    ok(!!lost, 'polish 4: a season that lost its orchard to a wall exists');
    if (lost) for (const size of [SIZES[0], P]) for (const lang of ['en', 'tr']) await pol(`recap cause ${size.width} ${lang}`, size, lang, saveOf(lost, 1, lost[0].acts.length - 1), async ({ page }) => {
      await play(page); await step(page, lost[0].acts.at(-1)); await until(page, () => window.advisorsState().screen === 'recap', null, 'recap'); await sleep(300);
      const why = await page.textContent('#recapWhy'), c = BOOK.recap(saveOf(lost, 1)).why, s = await st(page);
      ok(await page.isVisible('#recapWhy') && why.includes(lang === 'tr' ? `${c.day}. gün` : `day ${c.day}`) && !/\{|why_/.test(why) && s.recap.fits, `polish 4 ${size.width} ${lang}: the recap leads with the day the orchard was lost, and still fits ("${why}")`);
      if (size.width > 320) ok(/[“"]/.test(why), `polish 4 ${size.width} ${lang}: with room, the words chosen that day are quoted ("${why}")`);
    });
  }

  // 6. the forecast is one line when the store is well ahead, and the picture gets the room
  for (const lang of ['en', 'tr']) await pol(`forecast ${lang}`, SIZES[0], lang, saveOf(careYear, 2, 0), async ({ page }) => {
    const walk = async () => { await page.evaluate(v => { localStorage.setItem(v.key, v.value); }, V3(saveOf(careYear, 2, 0))); await page.reload(); await page.waitForFunction(() => window.advisorsState?.().screen === 'menu'); await play(page); const out = []; const acts = careYear[1].acts; for (let k = 0; k < acts.length - 1; k++) { const s = await st(page); if (s.forecast) out.push({ text: s.forecast.text, brief: s.forecast.brief, lines: s.forecast.lines, pic: s.pic, quiet: !s.options, crowded: s.crowded, min: s.textMin }); await step(page, acts[k]); } return out; };
    const short = await walk();
    await setKeys(page, { 'advisors:set:forecast': 'full' });
    const full = await walk();
    const share = list => list.filter(x => !x.quiet && x.pic >= 40).length / list.filter(x => !x.quiet).length;
    ok(short.length === full.length && short.every(x => !x.brief || x.lines === 1) && short.filter(x => x.brief).length >= short.length * 0.8 && full.every(x => !x.brief && x.lines >= 2), `polish 6 320x568 ${lang}: one line while the store is ahead (${short.filter(x => x.brief).length} of ${short.length} cards; lines ${[...new Set(short.map(x => x.lines))]}; full ${[...new Set(full.map(x => x.lines))]}; two lines: ${[...new Set(short.filter(x => x.brief && x.lines > 1).map(x => x.text))].slice(0, 3).join(' | ')})`);
    console.log(`     forecast ${lang} 320x568: short pics ${short.filter(x => !x.quiet).map(x => x.pic).join(',')} | full pics ${full.filter(x => !x.quiet).map(x => x.pic).join(',')} | short lines ${short.map(x => x.lines).join('')}`);
    ok(share(short) >= 0.9 && share(short) > share(full) && short.every(x => !x.crowded), `polish 6 320x568 ${lang}: the picture shows on ${(share(short) * 100).toFixed(0)}% of choice cards (full strip: ${(share(full) * 100).toFixed(0)}%)`);
  });

  // each "Later" note that is due stands on its course at 320x568: a missing one reads as "nothing comes later".
  // Known bad: the panels at 150 px whatever they hold, once the one-line forecast let the picture in (27 of 33)
  for (const lang of ['en', 'tr']) for (const n of [1, 2]) await pol(`later notes ${lang} ${n}`, SIZES[0], lang, saveOf(careYear, n, 0), async ({ page }) => {
    await play(page); let due = 0; const bad = []; let hidden = 0, memories = 0;
    for (const a of careYear[n - 1].acts.slice(0, -1)) {
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); const s = await st(page);
      if (s.notes) for (const [side, x] of Object.entries(s.notes)) { if (x.due) due++; if (x.due && !x.drawn) bad.push(`day ${s.day} ${s.card.id} ${side}`); }
      if (s.notes && s.crowded) bad.push(`day ${s.day} ${s.card.id} crowded`);
      if (s.memory) { memories++; if (s.memory.drawn !== s.sub) hidden++; }
      await step(page, a);
    }
    ok(due >= 30 && !bad.length, `review later notes 320x568 ${lang} season ${n}: all ${due} notes due are drawn: ${bad.slice(0, 4).join(' ; ')}`);
    if (n === 2) ok(memories > 5 && !hidden, `review memory 320x568 ${lang}: the line of the last meeting is drawn to its last word (${memories} lines, ${hidden} cut)`);
  }, { set: { 'advisors:set:later': 'always' } });
  // the longest lines at 320 px need a fourth line; none may lose its end. Known bad: three lines at most
  for (const [lang, seed, n, id] of [['tr', 14, 2, 'fire'], ['en', 10, 5, 'flock']]) await (async () => {
    const y = playYear('random', seed, undefined, n); let sv = null;
    for (let cut = 0; cut < y[n - 1].acts.length && !sv; cut++) { const x = saveOf(y, n, cut), c = SIM.card(SIM.fromSave(x)); if (c?.id === id && c.kind === 'day') sv = x; }
    ok(!!sv, `review memory: ${id} is met again (seed ${seed})`);
    if (sv) await pol(`memory long ${lang}`, SIZES[0], lang, sv, async ({ page }) => { await play(page); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); const s = await st(page); ok(s.sub && s.memory?.drawn === s.sub && !s.crowded, `review memory long ${lang}: every word of the line is drawn ("${s.memory?.drawn}" of "${s.sub}")`); });
  })();
  // the scene is never under that line: its band begins where the picture ends. Known bad: the band over its lower third
  for (const [w, h] of [[568, 320], [320, 568]]) for (const lang of ['en', 'tr']) await pol(`memory picture ${w} ${lang}`, { width: w, height: h }, lang, saveOf(careYear, 2, 0), async ({ page }) => {
    await play(page); let n = 0; const bad = [];
    for (const a of careYear[1].acts.slice(0, -1)) {
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); const s = await st(page);
      if (s.memory?.band && s.pic > 0) { n++; if (s.memory.band.y < s.rects.pic.y + s.rects.pic.h - 0.5 || s.pic < 36 || s.memory.drawn !== s.sub) bad.push(`day ${s.day} ${s.card.id} ${JSON.stringify([s.memory.band, s.rects.pic])}`); }
      await step(page, a);
    }
    ok(n > 5 && !bad.length, `review memory picture ${w}x${h} ${lang}: the picture is whole above the line (${n} cards): ${bad.slice(0, 2).join(' ; ')}`);
  });

  // 7. a morning's news read together: fewer taps, the same save
  {
    const acts = warmYear[0].acts, target = JSON.stringify(saveOf(warmYear, 1));
    for (const mode of ['one', 'together']) await pol(`news ${mode}`, SIZES[1], 'en', saveOf(warmYear, 1, 0), async ({ page }) => {
      await play(page); let taps = 0, most = 0;
      for (let k = 0; k < 80; k++) {
        await until(page, () => !window.advisorsState().busy, null, 'idle'); const s = await st(page); if (s.screen !== 'play' || s.done || !s.card) break;
        most = Math.max(most, s.rows);
        if (!s.options) { await sleep(Math.max(650, 560 + 220 * s.rows)); await tapAt(page, s.cardAt.x, s.cardAt.y); }
        else { const side = ['left', 'right'].find(x => s.sides[x] === legalAct(s, acts[s.acts])); await sleep(380); await tapAt(page, s.panels[side].x, s.panels[side].y); }
        taps++; await sleep(350);
        const a = await st(page); if (a.acts === s.acts && a.screen === 'play') { await sleep(500); if ((await st(page)).acts === s.acts) throw new Error(`a tap on ${s.card.id} did nothing`); }
      }
      await until(page, () => ['recap', 'garden'].includes(window.advisorsState().screen), null, 'the season to close');
      const norm = o => JSON.stringify(o.seasons.map(x => [x.seed, x.r, x.acts.join('')])), saved = norm(await stored(page));
      ok(saved === norm(JSON.parse(target)), `polish 7 ${mode}: the season saved is the always-sun season, act for act`);
      ok(mode === 'one' ? taps === acts.length && most <= 1 : taps <= 29 && most >= 2, `polish 7 ${mode}: ${taps} taps for ${acts.length} cards (most cards on one: ${most})`);
      console.log(`     news ${mode}: ${taps} taps, ${acts.length} acts`);
    }, { set: { 'advisors:set:news': mode } });
  }

  // 8. "you have stood here before"
  {
    const m = (() => { for (let cut = 0; cut < careYear[1].acts.length; cut++) { const sv = saveOf(careYear, 2, cut), x = BOOK.memory(sv); if (x && !x.fog) return { sv, x }; } return null; })();
    ok(!!m, 'polish 8: a second-season card met before exists');
    if (m) for (const size of [SIZES[0], SIZES[2]]) for (const lang of ['en', 'tr']) await pol(`memory ${size.width} ${lang}`, size, lang, m.sv, async ({ page }) => {
      await play(page); let s = await st(page);
      ok(s.memory && s.memory.season === m.x.season && s.memory.day === m.x.day && s.sub && !/\{|came[A-Z]|memory/.test(s.sub) && !s.crowded && s.textMin >= 14, `polish 8 ${size.width} ${lang}: the card says what was chosen last time and what came of it ("${s.sub}", ${JSON.stringify(s.memory)})`);
      await layoutOk(page, `polish 8 ${size.width} ${lang}`);
      await setKeys(page, { 'advisors:set:memory': 'off' }); await page.reload(); await page.waitForFunction(() => window.advisorsState?.().screen === 'menu'); await play(page); s = await st(page);
      ok(s.memory === null && !s.sub, `polish 8 ${size.width} ${lang}: with the setting off the card says nothing of it`);
    });
    await pol('memory first season', P, 'en', saveOf(careYear, 1, 9), async ({ page }) => { await play(page); const s = await st(page); ok(s.memory === null, 'polish 8: no memory on a first meeting'); });
  }

  // 9. the ledgers
  {
    const cut = warmYear[1].acts.findIndex((a, i) => a === 'n' && i > 14), sv = saveOf(warmYear, 2, cut), live = SIM.fromSave(sv), led = BOOK.ledger(sv);
    for (const size of [SIZES[0], P]) await pol(`ledger ${size.width}`, size, 'en', sv, async ({ page }) => {
      await play(page); const before = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('advisors:') && !k.includes(':set:')).sort()));
      let s = await st(page); const acts = s.acts;
      ok(!s.options && s.lights, `polish 9 ${size.width}: a card read without choosing shows the two idle lights`);
      // a tap on an idle light opens that light's ledger and does not read the card on
      const side = 'right', who = s.sides[side] === 'w' ? 'sun' : 'moon';
      await sleep(600); await tapAt(page, s.lights[side].x, s.lights[side].y); await sleep(350); s = await st(page);
      ok(s.ledger && s.acts === acts && (s.ledger.merged || s.ledger.at === who) && s.ledger.rows === led.sun.length + led.moon.length + led.blur.length + led.own.length && s.ledger.rows === SIM.decisions(live).length, `polish 9 ${size.width}: a light's ledger opens over the card with every choice of the season (${JSON.stringify(s.ledger).slice(0, 200)})`);
      ok(!/\{|ledger_|came[A-Z]/.test(s.ledger.text) && /still to come|a family left|families left|\+|−/.test(s.ledger.text), `polish 9 ${size.width}: each row says what came back or that it is still to come`);
      await layoutOk(page, `polish 9 ${size.width} ledger`);
      await page.keyboard.press('Escape'); await sleep(300); s = await st(page);
      ok(!s.ledger && s.acts === acts && s.screen === 'play' && !s.paused, `polish 9 ${size.width}: Escape closes the ledger and the card is still unread`);
      // from the pause card: the pause stays, the focus comes back
      await page.keyboard.press('Escape'); await until(page, () => window.advisorsState().paused, null, 'pause'); await sleep(250);
      await layoutOk(page, `polish 9 ${size.width} pause card`);
      await page.click('#ledgerPause'); await sleep(250); s = await st(page);
      ok(s.ledger && s.paused, `polish 9 ${size.width}: the ledgers open from the pause card`);
      await page.click('#ledgerClose'); await sleep(250); s = await st(page);
      ok(!s.ledger && s.paused && await page.evaluate(() => document.activeElement?.id) === 'ledgerPause', `polish 9 ${size.width}: closing returns to the pause card`);
      const after = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('advisors:') && !k.includes(':set:')).sort()));
      ok(before === after, `polish 9 ${size.width}: reading the ledgers stores nothing`);
      // with the setting off there is no button and a tap on a light reads on
      await setKeys(page, { 'advisors:set:ledger': 'off' }); await page.reload(); await page.waitForFunction(() => window.advisorsState?.().screen === 'menu'); await play(page); s = await st(page);
      await sleep(700); await tapAt(page, s.lights[side].x, s.lights[side].y); await sleep(400); const off = await st(page);
      ok(!off.ledger && off.acts === acts + 1, `polish 9 ${size.width}: with the setting off a tap there reads on`);
    });
    await pol('pause card tr', SIZES[0], 'tr', sv, async ({ page }) => { await play(page); await page.keyboard.press('Escape'); await until(page, () => window.advisorsState().paused, null, 'pause'); await sleep(250); await layoutOk(page, 'polish 320x568 tr pause card'); });
  }

  // review 1: a save that is no save opens the menu, as it did before this round, and is not written over by the load
  for (const [n, bad] of ['{"v":3,"seasons":[null]}', '{"v":3,"seasons":[]}', '{"v":3,"seasons":[{"seed":"x"}]}', '{"v":3,"seasons":7}', '[1,2]', '7', '"x"', '{"v":3,"seasons":[{"seed":5,"acts":["w"],"r":9}]}', '{broken'].entries()) await pol(`bad save ${n}`, P, 'en', null, async ({ page }) => {
    await page.evaluate(v => { localStorage.setItem('advisors:season:v3', v); localStorage.setItem('advisors:aims', '{"v":99,"seed":3,"from":0}'); }, bad); await page.reload();
    await page.waitForFunction(() => window.advisorsState?.().screen === 'menu', null, { timeout: 8000 });
    const s = await st(page);
    ok(s.screen === 'menu' && s.season === null && await page.isVisible('#play') && await page.evaluate(() => localStorage.getItem('advisors:season:v3')) === bad, `review 1: the save ${bad} opens the menu and stays as it was`);
  });
  // review 4: a morning read together never acknowledges a row that is not on the screen
  {
    // the morning with the most cards read without choosing, in a careful village of seed 6 (the review's case: six rows)
    const six = playYear('careful', 6, undefined, 8); let best = null;
    six.forEach((s, k) => { let run = 0; s.acts.forEach((a, i) => { run = a === 'n' ? run + 1 : 0; if (run && (!best || run > best.rows)) best = { season: k + 1, at: i - run + 1, rows: run }; }); });
    ok(best && best.rows >= 5, `review 4: a morning of five or more rows exists (${JSON.stringify(best)})`);
    for (const size of [{ width: 568, height: 320 }, { width: 320, height: 568 }, P]) for (const lang of ['tr', 'en']) await pol(`together fits ${size.width}x${size.height} ${lang}`, size, lang, saveOf(six, best.season, best.at), async ({ page }) => {
      await play(page); const pages = []; let acts = (await st(page)).acts; const start = acts;
      for (let k = 0; k < 8; k++) {
        await until(page, () => !window.advisorsState().busy, null, 'idle');
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const s = await st(page); if (s.options || s.screen !== 'play' || !s.card) break;
        const q = s.quiet, c = s.rects.card, n = Math.max(1, s.rows);
        ok(q && q.fits && q.size >= 14 && q.textBottom <= (q.goTop ?? q.cardBottom) + 0.5 && (q.goBottom ?? 0) <= q.cardBottom + 0.5 && c.y >= 0 && c.y + c.h <= size.height + 0.5 && q.cardBottom <= size.height + 0.5, `review 4 ${size.width}x${size.height} ${lang}: a card of ${n} rows is whole on the screen (${JSON.stringify(q)}, card ${Math.round(c.y)}..${Math.round(c.y + c.h)})`);
        await sleep(600 + 220 * n); await tapAt(page, s.cardAt.x, s.cardAt.y);
        await until(page, a => window.advisorsState().acts > a, acts, 'the tap to read on');
        const now = (await st(page)).acts; ok(now - acts === n, `review 4 ${size.width}x${size.height} ${lang}: one tap acknowledged the ${n} rows shown, no more (${now - acts})`);
        pages.push(n); acts = now;
      }
      ok(acts - start === best.rows && JSON.stringify((await stored(page)).seasons.at(-1).acts) === JSON.stringify(six[best.season - 1].acts.slice(0, best.at + best.rows)), `review 4 ${size.width}x${size.height} ${lang}: the morning's ${best.rows} rows were read in pages of ${pages.join(', ')}, and the save is the same as one by one`);
      if (size.height === 320) ok(pages.length > 1, `review 4 568x320 ${lang}: six rows do not fit that screen, so they came in pages (${pages})`);
      console.log(`     together ${size.width}x${size.height} ${lang}: pages ${pages.join(', ')}`);
    }, { set: { 'advisors:set:news': 'together' } });
  }
  // review 4: a phone turned with six rows on the card groups them again for the new screen
  {
    const six = playYear('careful', 6, undefined, 8), at = six[6].acts.lastIndexOf('n') - 5; // season 7, day 16
    await pol('together turned', P, 'tr', saveOf(six, 7, at), async ({ page }) => {
      await play(page); await until(page, () => !window.advisorsState().busy, null, 'idle'); const was = await st(page);
      await page.setViewportSize({ width: 568, height: 320 }); await sleep(300); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const s = await st(page); ok(was.rows === 6 && s.rows < 6 && s.quiet?.fits && s.quiet.cardBottom <= 320.5, `review 4 turned: ${was.rows} rows upright, ${s.rows} on the turned screen (${JSON.stringify(s.quiet)})`);
      await sleep(900 + 220 * Math.max(1, s.rows)); await tapAt(page, s.cardAt.x, s.cardAt.y); await until(page, n => window.advisorsState().acts > n, s.acts, 'the tap to read on');
      const n = (await st(page)).acts - s.acts; ok(n === Math.max(1, s.rows), `review 4 turned: one tap acknowledged the ${Math.max(1, s.rows)} shown (${n})`);
    }, { set: { 'advisors:set:news': 'together' } });
  }
  // review 7: a press that begins on a light and ends off it does nothing; so does one that only ends on a light
  {
    const cut = warmYear[1].acts.findIndex((a, i) => a === 'n' && i > 14), sv = saveOf(warmYear, 2, cut);
    await pol('light gesture', P, 'en', sv, async ({ page }) => {
      await play(page); await sleep(900); const s = await st(page), l = s.lights.right;
      await page.mouse.move(l.x, l.y); await page.mouse.down(); await page.mouse.move(l.x + 60, l.y - 40, { steps: 3 }); await page.mouse.up(); await sleep(400);
      let a = await st(page); ok(!a.ledger && a.acts === s.acts, `review 7: pressed on a light, let go beside it: nothing (${JSON.stringify({ ledger: !!a.ledger, acts: a.acts - s.acts })})`);
      await page.mouse.move(s.cardAt.x, s.cardAt.y); await page.mouse.down(); await page.mouse.move(l.x, l.y, { steps: 3 }); await page.mouse.up(); await sleep(400);
      a = await st(page); ok(!a.ledger && a.acts === s.acts, `review 7: pressed on the card, let go on a light: nothing (${JSON.stringify({ ledger: !!a.ledger, acts: a.acts - s.acts })})`);
      await page.mouse.move(l.x, l.y); await page.mouse.down(); await page.mouse.up(); await sleep(400);
      a = await st(page); ok(!!a.ledger && a.acts === s.acts, 'review 7: pressed and let go on the light: its ledger');
    });
  }

  // review 7: leaving in the middle of a dawn choice takes its cue and its badge along
  if (dawnAt) await pol('quit at dawn', P, 'en', dawnAt.save, async ({ page }) => {
    await play(page); await sleep(500); const s = await st(page), c = SIM.card(SIM.fromSave(dawnAt.save)), side = ['left', 'right'].find(k => SIM.isDawn(c, s.sides[k]));
    // the pick, the pause and the way to the menu in one task, so the 260 ms cue cannot come before them on a slow machine
    const r = await page.evaluate(([x, y]) => {
      const at = { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: x, clientY: y, button: 0 }, el = document.getElementById('c');
      el.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1 })); el.dispatchEvent(new PointerEvent('pointerup', at));
      const picks = window.advisorsState().dawn.picks;
      document.getElementById('pause').click(); document.getElementById('toMenu').click();
      const a = window.advisorsState(); return { picks, screen: a.screen, acts: a.acts, drawn: a.dawn.drawn };
    }, [s.panels[side].x, s.panels[side].y]);
    ok(r.picks === s.dawn.picks + 1 && r.acts === s.acts + 1 && r.screen === 'menu', `review 7: a dawn choice, then the menu at once (${JSON.stringify(r)})`);
    await page.click('#play'); await until(page, () => window.advisorsState().screen === 'play', null, 'play again'); await sleep(900);
    const a = await st(page), said = await page.textContent('#say');
    ok(!a.fx.includes('dawn') && a.dawn.drawn === r.drawn && !/dawn/.test(said), `review 7: no dawn cue and no badge after leaving (${JSON.stringify({ dawn: a.dawn, fx: a.fx, said })})`);
  });
  // 10, 11, 13. year two is announced; from memory drops the "Later" marks; stretch aims; the keyboard lesson
  await pol('year two', P, 'en', saveOf(careYear, 4), async ({ page }) => {
    ok(/Begin year 2/.test(await page.textContent('#play')), `polish 10: after four seasons the menu offers year 2 ("${await page.textContent('#play')}")`);
  });
  {
    const at = (() => { for (let cut = 0; cut < careYear[4].acts.length; cut++) { const live = SIM.fromSave(saveOf(careYear, 5, cut)), c = SIM.card(live); if (c.kind === 'day' && SIM.BY_ID[c.id].type === 'classic') return cut; } return 0; })();
    await pol('from memory', P, 'en', saveOf(careYear, 5, at), async ({ page }) => {
      await play(page); let s = await st(page); const told = Object.values(s.texts).filter(x => x.later).length;
      await setKeys(page, { 'advisors:set:year2': 'remembered' }); await page.reload(); await page.waitForFunction(() => window.advisorsState?.().screen === 'menu'); await play(page); s = await st(page);
      ok(told >= 1 && Object.values(s.texts).every(x => !x.later) && Object.values(s.marks).every(x => !x), `polish 10: in year two "from memory" the lights no longer say what comes later (told: ${told} marks; remembered: ${JSON.stringify(s.marks)})`);
    }, { set: { 'advisors:set:later': 'always' } });
    await pol('from memory year one', P, 'en', saveOf(careYear, 1, 6), async ({ page }) => { await play(page); const s = await st(page); ok(!s.options || Object.values(s.texts).some(x => x.later), 'polish 10: year one keeps its marks under "from memory"'); }, { set: { 'advisors:set:later': 'always', 'advisors:set:year2': 'remembered' } });
    // 2026-12-24: by default the marks teach on the first two days of a village only. Known bad: the marks on every day.
    for (const [cut, want] of [[0, true], [6, false]]) await pol(`later first ${cut}`, P, 'en', saveOf(careYear, 1, cut), async ({ page }) => {
      await play(page); const s = await st(page);
      ok(!!s.options && Object.values(s.texts).some(x => x.later) === want, `later: day ${s.day} ${want ? 'has' : 'has no'} mark`);
    });
    await pol('later never', P, 'en', saveOf(careYear, 1, 0), async ({ page }) => { await play(page); const s = await st(page); ok(Object.values(s.texts).every(x => !x.later), 'later: never means not on day 1 either'); }, { set: { 'advisors:set:later': 'never' } });
  }
  await pol('stretch', SIZES[0], 'en', saveOf(careYear, 2, 4), async ({ page }) => {
    await play(page); const text = await page.textContent('#forecast');
    ok(/Harder aim: 10 trees by day 12/.test(text), `polish 11: the harder aim is on the strip ("${text}")`);
    await layoutOk(page, 'polish 11 320x568');
  }, { set: { 'advisors:set:aims': 'stretch' } });
  await pol('keys lesson', P, 'en', null, async ({ page }) => {
    await play(page); const s = await st(page);
    ok(s.keysLesson === true && s.hint === false, `polish 13: with ?keys=1 the first card teaches by key caps, with no finger (${JSON.stringify({ lesson: s.keysLesson, hint: s.hint })})`);
    await page.keyboard.press('ArrowLeft'); await sleep(900); const a = await st(page);
    ok(a.acts === 1 && a.keysLesson === false, 'polish 13: the left arrow chooses, and the caps go with the first choice');
  }, { extra: '&keys=1' });
  await pol('touch lesson', P, 'en', null, async ({ page }) => { await play(page); const s = await st(page); ok(s.keysLesson === false, 'polish 13: without ?keys=1 there are no key caps'); });

  // no setting of this round changes what a season's acts do: the same acts, every setting turned, the same save
  {
    const acts = careYear[0].acts, out = [];
    for (const set of [null, { 'advisors:set:forecast': 'full', 'advisors:set:news': 'together', 'advisors:set:memory': 'off', 'advisors:set:ledger': 'off', 'advisors:set:aims': 'stretch', 'advisors:set:later': 'never', 'advisors:set:year2': 'remembered' }]) await pol(`settings ${set ? 'turned' : 'default'}`, P, 'en', null, async ({ page }) => {
      await page.evaluate(() => { history.replaceState(null, '', location.pathname + '?lang=en&seed=7&labRunSource=agent'); }); await page.reload(); await page.waitForFunction(() => window.advisorsState?.().screen === 'menu');
      await play(page); await playOut(page, acts); await sleep(300);
      const s = await st(page); out.push(JSON.stringify([await stored(page), s.vil, s.ending]));
    }, { set });
    if (!PONLY || 'settings'.includes(PONLY)) ok(out.length === 2 && out[0] === out[1] && JSON.parse(out[0])[0].seasons[0].acts.join('') === acts.join(''), 'polish: every setting turned, the same acts make the same save, village and ending');
  }
}
// a section or filter that ran no case is a mistyped argument, not a pass
if (!['', 'r3', 'book', 'polish'].includes(ONLY)) ok(false, `unknown section "${ONLY}" (r3, book or polish)`);
if (ONLY === 'polish' && process.argv[4] && !ran.polish) ok(false, `the filter "${process.argv[4]}" matches no polish case`);
if (ONLY === 'r3' && process.argv[4] && !ran.r3) ok(false, `the filter "${process.argv[4]}" matches no r3 case`);
await browser.close(); server.close();
console.log(`\n${which}: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
