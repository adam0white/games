#!/usr/bin/env node
// Fresh-link run (docs/playtest/README.md): open Lantern the way a stranger does, from an invite link in a browser that has never
// seen the site, and play to a dawn on an iPhone-sized and an Android-sized browser. It knows nothing the screen does not say:
// it seeds no save, passes no ?lang=, and picks every button by its visible words from a short list of words any player
// would press (Play, Start, Continue, Next, Go on, Try again ...). Every screen where no such word was visible, every
// instruction line, every lost run and its cause, and every wait longer than STALL_MS is logged as a finding.
//
//   PLAYWRIGHT=<dir with playwright> node scripts/playtest-fresh-link.mjs [url] [--out=<dir>] [--only=webkit|chromium]
//   default url: https://play.adamwhite.work/lantern/?src=fw  (live; records are marked agent, because Playwright sets
//   navigator.webdriver, so they never count toward the gate, and the visit beacon stays silent)
//
// Steering is not learned from the screen: the run steers with Lantern's own "greedy" bot policy (experiments/lantern/
// policies.mjs: rocks inside the lit band, embers within reach), read through the agent-only sim hook, and moves a touch
// pointer on the river by relative travel as a finger does. So it tests the path to a dawn (menus, practice, cards, the
// question), not whether a person can learn to steer. The one exception to "no prior knowledge": localStorage kit:ask:agent
// is set, so the end-of-session question shows as it does for a person (kit/ask.js hides it from automated browsers).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const URL0 = args.find(a => /^https?:/.test(a)) ?? 'https://play.adamwhite.work/lantern/?src=fw';
// Screenshots and a JSON log per browser go outside the repository.
const OUT = resolve(opt('out', join(tmpdir(), 'playtest-fresh-link'))), ONLY = opt('only', '');
const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const { webkit, chromium } = require('playwright');
const STALL_MS = 15000, RUN_LIMIT = 12, TIME_LIMIT = 12 * 60e3;
// Words a player presses without being told, best first. Anything else is a choice the screen must explain.
const PRESS = [/^play night \d+/i, /^play$/i, /^play lantern/i, /^start/i, /^go on/i, /^continue/i, /^next/i, /^got it/i, /^ok$/i, /^try again/i, /^play again/i, /^same river/i, /^new river/i, /^show result/i, /^let.?s go/i];
const PHONES = {
  webkit: { engine: webkit, ctx: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' } },
  chromium: { engine: chromium, ctx: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' } },
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

// What a player sees: the screen's name, its visible heading and lines, its visible buttons.
const look = page => page.evaluate(() => {
  const vis = el => { const r = el.getBoundingClientRect(), st = getComputedStyle(el); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05 && r.bottom > 0 && r.top < innerHeight; };
  const st = window.lanternState?.() ?? {};
  const ask = document.querySelector('.kit-ask');
  const scope = ask ?? document;
  const buttons = [...scope.querySelectorAll('button')].filter(vis).filter(b => !b.disabled).map(b => ({ text: b.textContent.replace(/\s+/g, ' ').trim(), id: b.id, cls: b.className }));
  const lines = [...scope.querySelectorAll('h1, h2, p, #say, #tip, #fedNote')].filter(vis).map(e => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 12);
  return { screen: ask ? 'question' : st.screen, playing: !!st.playing, paused: !!st.paused, tutor: st.tutor ?? -1, over: st.over ?? null, stage: st.stage, buttons, lines, say: document.getElementById('say')?.style.opacity !== '0' ? document.getElementById('say')?.textContent ?? '' : '', tip: document.getElementById('tip')?.textContent ?? '' };
});

// A finger on the river: down at the middle, then relative travel toward the policy's x; lifted and put down again near an edge.
async function steerLoop(page, ms) {
  return page.evaluate(async ms => {
    const { policies } = await import('/lantern/policies.mjs');
    const c = document.getElementById('c'), W = innerWidth, y = innerHeight * 0.7;
    let fx = W / 2, down = false;
    const send = (type, x) => c.dispatchEvent(new PointerEvent(type, { pointerId: 11, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, pressure: type === 'pointerup' ? 0 : 0.5, bubbles: true, cancelable: true }));
    const end = performance.now() + ms;
    while (performance.now() < end) {
      const st = window.lanternState(), s = window.lanternSim?.();
      if (!st.playing || st.paused || !s || st.screen !== 'play') break;
      if (!down) { fx = W / 2; send('pointerdown', fx); down = true; }
      const want = policies.greedy(s), err = want - s.x;
      fx += Math.max(-24, Math.min(24, err * W * 0.9));
      if (fx < 30 || fx > W - 30) { send('pointerup', fx); down = false; continue; }
      send('pointermove', fx);
      await new Promise(r => setTimeout(r, 40));
    }
    if (down) send('pointerup', fx);
    return true;
  }, ms).catch(() => false);
}

async function run(name) {
  const { engine, ctx } = PHONES[name], findings = [], log = [], t0 = Date.now();
  const note = (kind, text, extra = {}) => { const f = { t: Math.round((Date.now() - t0) / 1000), kind, text, ...extra }; findings.push(f); console.log(`  [${name} ${f.t}s] ${kind}: ${text}`); };
  const browser = await engine.launch(), context = await browser.newContext({ ...ctx, locale: 'en-US' }), page = await context.newPage();
  await context.addInitScript(() => { try { localStorage.setItem('kit:ask:agent', '1'); } catch {} });
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  const lab = []; page.on('request', r => { if (r.url().includes('/lab/api/linked') && r.method() === 'POST') lab.push(r.url()); });
  await page.goto(URL0, { waitUntil: 'load' });
  try { await page.waitForFunction(() => window.lanternState, null, { timeout: 20000 }); } catch { note('stall', 'the page did not finish loading in 20 s'); }
  let last = '', since = Date.now(), runs = 0, dawn = false, seenLines = new Set(), shots = 0;
  const shot = async tag => { if (shots++ < 40) await page.screenshot({ path: join(OUT, `${name}-${String(shots).padStart(2, '0')}-${tag}.png`) }).catch(() => {}); };
  while (Date.now() - t0 < TIME_LIMIT && runs <= RUN_LIMIT) {
    const v = await look(page).catch(() => null);
    if (!v) { await sleep(500); continue; }
    const key = `${v.screen}|${v.playing}|${v.paused}|${v.lines.join('/')}|${v.buttons.map(b => b.text).join('/')}`;
    if (key !== last) { last = key; since = Date.now(); log.push({ t: Math.round((Date.now() - t0) / 1000), ...v }); if (!v.playing) await shot(v.screen ?? 'screen'); }
    for (const l of [v.say, v.tip].filter(Boolean)) if (!seenLines.has(l)) { seenLines.add(l); note('instruction', l); }
    if (v.playing && !v.paused && v.screen === 'play') { await steerLoop(page, 4000); continue; }
    if (v.screen === 'card' && v.over === 'dawn' && v.tutor < 0) dawn = true;
    if (v.screen === 'question') {
      note('question', `"${v.lines[0]}" after ${runs} runs`);
      await shot('question');
      await page.fill('.kit-ask-text', 'fresh-link agent run, not a person').catch(() => {});
      await page.tap('.kit-ask-skip').catch(() => page.click('.kit-ask-skip')).catch(() => {}); // a finger, as on a phone (a mouse click made the page say "Move the mouse")
      await sleep(800); continue;
    }
    if (dawn) { note('dawn', `reached a dawn after ${runs} runs, ${Math.round((Date.now() - t0) / 1000)} s from the invite link`); await shot('dawn'); await sleep(1500); const q = await look(page).catch(() => null); if (q?.screen === 'question') continue; break; }
    if (v.screen === 'card' && !v.paused && v.over && v.over !== 'dawn' && !log.at(-1)?.counted) { log.at(-1).counted = true; runs++; note('lost', `${v.lines.slice(0, 2).join(' | ')}`); }
    const pick = PRESS.map(re => v.buttons.find(b => re.test(b.text))).find(Boolean);
    if (!pick) {
      if (Date.now() - since > STALL_MS) {
        const main = v.buttons.find(b => /main/.test(b.cls)) ?? v.buttons[0];
        note('unclear', `no button with a plain go-ahead word on screen "${v.screen}"; visible: ${v.buttons.map(b => b.text).join(' · ') || 'none'}${main ? `; pressing "${main.text}"` : ''}`, { lines: v.lines });
        // A tap, as below: a mouse click here made the page's next line say "Move the mouse" until the first touch (2026-12-07).
        if (main) { const loc = page.locator('button:visible', { hasText: main.text }).first(); await loc.tap({ timeout: 3000 }).catch(() => loc.click({ timeout: 3000 })).catch(() => {}); }
        since = Date.now();
      }
      await sleep(500); continue;
    }
    if (Date.now() - since > STALL_MS) note('stall', `waited ${Math.round((Date.now() - since) / 1000)} s on "${v.screen}" before "${pick.text}"`);
    await sleep(700); // a person reads the card first; the result card ignores taps for 600 ms
    const loc = pick.id ? page.locator(`#${pick.id}`) : page.locator('button:visible', { hasText: pick.text }).first();
    await loc.tap({ timeout: 3000 }).catch(async () => { await loc.click({ timeout: 3000 }).catch(e => note('stall', `could not press "${pick.text}": ${e.message.split('\n')[0]}`)); });
    await sleep(600);
  }
  if (!dawn) note('stall', `no dawn within ${RUN_LIMIT} runs or ${TIME_LIMIT / 60e3} min`);
  for (const e of errors) note('page error', e);
  const recordsSent = lab.length;
  writeFileSync(join(OUT, `${name}.json`), JSON.stringify({ url: URL0, phone: name, viewport: ctx.viewport, dawn, runs, recordsSent, findings, screens: log }, null, 1));
  await browser.close();
  return { name, dawn, runs, recordsSent, findings };
}

mkdirSync(OUT, { recursive: true });
const results = [];
for (const name of Object.keys(PHONES)) if (!ONLY || ONLY === name) { console.log(`${name}: ${URL0}`); results.push(await run(name)); }
console.log('\nSummary');
for (const r of results) console.log(`  ${r.name}: ${r.dawn ? 'dawn reached' : 'NO dawn'} after ${r.runs} lost runs; ${r.findings.filter(f => ['stall', 'unclear', 'page error'].includes(f.kind)).length} stalls or unclear moments; ${r.recordsSent} lab records sent`);
process.exit(results.every(r => r.dawn) ? 0 : 1);
