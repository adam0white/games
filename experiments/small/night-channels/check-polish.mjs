// Browser checks for the 2026-12-22 polish round: the fewest-cuts mark and the tally, the wild gardens, the settings
// card, the dated share link, the cell readout by keys, the reduced-motion repaint and the water's notes.
// Run alone: node check.mjs polish. Each part runs even if an earlier one failed, and every failure is listed.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { answerLab, allowLocalSend } from '../../kit/check/lab-record.mjs';
import * as sim from './sim.js';
import { par, fewest, PARS, FEWEST } from './plan.js';
import { tables } from './words.js';

const SAVE = 'night-channels:save', BESTS = 'night-channels:gardens', WILD = 'night-channels:wild';
const view = page => page.evaluate(() => window.channelView());
const ready = page => page.waitForFunction(() => window.channelView?.().screen === 'play', null, { polling: 100 });

// only: the numbers of the parts to run (1 to 9), for a short session on a busy machine; none runs them all.
export async function polish(chromium, origin, only = []) {
  const url = origin + '/small/night-channels/';
  const browser = await chromium.launch();
  const failures = [], done = [];
  let index = 0;
  async function part(name, fn) {
    if (only.length && !only.includes(++index)) return;
    try { await fn(); done.push(name); console.log('ok   polish: ' + name); }
    catch (error) { failures.push(name); console.error('FAIL polish: ' + name + '\n     ' + String(error.message).split('\n').slice(0, 6).join('\n     ')); }
  }
  // A phone page with its own storage. seed: localStorage before the first script. Clock fixed at `time`.
  async function open({ query = '', seed = {}, time = '2026-11-24T18:00:00Z', reduced = false, size = { width: 390, height: 844 }, send = false } = {}) {
    const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const lab = await answerLab(context, origin);
    if (send) await allowLocalSend(context);
    await context.addInitScript(values => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      for (const [k, v] of Object.entries(values)) localStorage.setItem(k, v);
    }, seed);
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.setFixedTime(new Date(time));
    await page.goto(url + query);
    await ready(page);
    const session = await context.newCDPSession(page);
    async function draw(ids) {
      const { state: s, geometry: g } = await view(page);
      const box = await page.locator('#garden').boundingBox();
      const pts = ids.map(i => ({ x: box.x + g.x + ((i % s.cols) + 0.5) * g.size, y: box.y + g.y + (Math.floor(i / s.cols) + 0.5) * g.size }));
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
      for (let k = 1; k < pts.length; k++) for (let part = 1; part <= 4; part++) {
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: pts[k - 1].x + (pts[k].x - pts[k - 1].x) * part / 4, y: pts[k - 1].y + (pts[k].y - pts[k - 1].y) * part / 4 }] });
        await delay(10);
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    // The first recorded run that fits, waited for; and one named event of a record, as text.
    const run = async fits => { for (let t = 0; t < 8000 && !lab.sent.some(r => r.kind === 'run' && fits(r)); t += 100) await delay(100); const r = lab.sent.find(r => r.kind === 'run' && fits(r)); assert.ok(r, 'the run was recorded'); return r; };
    const find = (record, name) => JSON.stringify((record.data.events ?? []).filter(e => JSON.stringify(e).includes('"' + name + '"')));
    // One tap per cell, for cuts that are not one line (a branching tree).
    async function taps(ids) { for (const i of ids) { await draw([i]); await delay(30); } }
    const win = async drags => { for (const d of drags) await draw(d); await page.waitForFunction(() => window.channelView().screen === 'won', null, { timeout: 90000, polling: 100 }); };
    const list = async () => { const v = await view(page); if (v.screen === 'won' && v.level === sim.GARDENS && !v.day && !v.wild) await page.tap('#next'); else { await page.tap('#pause'); await page.tap('#gardens'); } await page.waitForFunction(() => window.channelView().screen === 'selection'); };
    const card = () => page.evaluate(() => { const c = document.querySelector('.screen.on .card'), r = c.getBoundingClientRect(); return { over: c.scrollHeight - c.clientHeight, bottom: Math.round(r.bottom), height: innerHeight, wide: document.documentElement.scrollWidth - innerWidth }; });
    return { context, page, lab, errors, draw, taps, win, list, card, run, find, close: () => context.close() };
  }
  const all = Object.fromEntries(PARS.map((p, k) => [k + 1, p]));
  const finished = { [SAVE]: JSON.stringify({ unlocked: 30, completed: true, sound: true }), [BESTS]: JSON.stringify(all) };
  try {
    await part('a first garden won in the fewest cuts says so, and the list counts it', async () => {
      const a = await open({ query: '?hint=0' });
      assert.match(await a.page.locator('#result').innerText(), /Par · 3 cuts/, 'before play the line gives par');
      await a.win([[24, 31, 38]]);
      assert.equal(await a.page.locator('#result').innerText(), '3 cuts · fewest possible ✦');
      await a.page.tap('#next'); await ready(a.page); await a.list();
      assert.equal(await a.page.locator('#levels .fewest').count(), 1);
      assert.equal(await a.page.locator('#tally').innerText(), 'In bloom 1 / 30 · at par 1 · fewest ✦ 1');
      assert.equal(await a.page.locator('#pickWild').isVisible(), false, 'the wild gardens wait for garden 30');
      assert.deepEqual(a.errors, []);
      await a.close();
    });
    await part('thirty gardens at par: the tally, the target beyond par, and the cards fit 320 x 568 in both languages', async () => {
      const a = await open({ query: '?hint=0&from=small', seed: finished, size: { width: 320, height: 568 } });
      assert.equal((await view(a.page)).level, 30);
      assert.equal(await a.page.locator('#result').innerText(), 'Best · 11 cuts · fewest 10 ✦', 'garden 30 at par names the fewer cuts there are');
      const same = PARS.filter((p, k) => p === FEWEST[k]).length;
      for (const lang of ['en', 'tr']) {
        await a.list();
        assert.equal(await a.page.locator('#levels .par').count(), 30);
        assert.equal(await a.page.locator('#levels .fewest').count(), same, 'the fewest mark is on the gardens whose par is the fewest');
        const words = tables[lang];
        assert.equal(await a.page.locator('#tally').innerText(), words.allBloom + ' ' + words.tally.replace('{done}', 30).replace('{total}', 30).replace('{par}', 30).replace('{few}', same));
        assert.equal(await a.page.locator('#pickWild').isVisible(), true, 'the wild gardens are open');
        let c = await a.card();
        assert.ok(c.over <= 0 && c.bottom <= c.height && c.wide <= 0, lang + ': the list fits ' + JSON.stringify(c));
        await a.page.tap('#return'); await a.page.tap('#pause'); c = await a.card();
        assert.ok(c.over <= 0 && c.bottom <= c.height && c.wide <= 0, lang + ': the pause card fits ' + JSON.stringify(c));
        await a.page.tap('#openOptions'); c = await a.card();
        assert.ok(c.over <= 0 && c.bottom <= c.height && c.wide <= 0, lang + ': the settings card fits ' + JSON.stringify(c));
        assert.equal(await a.page.locator('#panel .setting').count(), 3);
        await a.page.tap('#optionsBack');
        assert.equal((await view(a.page)).screen, 'paused', 'Back returns to the pause card');
        if (lang === 'en') await a.page.tap('#lang');
        await a.page.tap('#resume');
      }
      assert.deepEqual(a.errors, []);
      await a.close();
    });
    await part('garden 30 ends with the finale, and the wild gardens keep their own bests', async () => {
      const a = await open({ query: '?hint=0&labRunSource=agent', seed: finished, send: true });
      const before = await a.page.evaluate(k => k.map(x => localStorage.getItem(x)), [SAVE, BESTS]);
      await a.win(par(sim, 30).drags);
      assert.ok((await view(a.page)).effects.includes('finale'), 'the last garden plays the finale');
      await a.list();
      await a.page.tap('#pickWild'); await ready(a.page);
      let v = await view(a.page);
      assert.equal(v.wild, 1); assert.equal(v.day, null);
      assert.deepEqual(v.state.cells.map(c => c.kind), sim.create(10, 'wild/1').cells.map(c => c.kind), 'wild garden 1 is the generator seeded with wild/1');
      assert.match(await a.page.locator('#folio').innerText(), /wild garden 1/i);
      await a.page.waitForFunction(() => window.channelView().par !== null && window.channelView().fewest !== null);
      v = await view(a.page);
      assert.equal(v.par, par(sim, 10, 'wild/1').cuts); assert.equal(v.fewest, fewest(sim, 10, 'wild/1').cuts);
      await a.taps(fewest(sim, 10, 'wild/1').order); await a.win([]);
      assert.match(await a.page.locator('#result').innerText(), /fewest possible ✦/);
      assert.equal(await a.page.evaluate(k => localStorage.getItem(k), WILD), JSON.stringify({ 1: v.fewest }));
      assert.deepEqual(await a.page.evaluate(k => k.map(x => localStorage.getItem(x)), [SAVE, BESTS]), before, 'the campaign save and bests are untouched');
      assert.equal(await a.page.locator('#share').isVisible(), false, 'a wild garden has no daily share');
      // A wild garden is recorded as wild N with no garden number: it borrows garden 10's generator but is not garden 10.
      const wildRun = await a.run(r => r.data.start?.wild === 1);
      assert.equal(wildRun.data.start.garden, null); assert.equal(wildRun.data.summary.garden, null); assert.equal(wildRun.data.summary.wild, 1);
      assert.equal(wildRun.data.start.daily, false);
      const done = a.find(wildRun, 'garden-complete');
      assert.ok(done.includes('"garden":null') && done.includes('"wild":1'), 'garden-complete names the wild garden: ' + done);
      assert.equal(a.lab.sent.filter(r => r.kind === 'run' && r.data.start?.garden === 10).length, 0, 'nothing is recorded as garden 10');
      await a.page.tap('#next'); await ready(a.page);
      assert.equal((await view(a.page)).wild, 2, 'Next goes to the next wild garden');
      await a.page.reload(); await ready(a.page);
      assert.equal((await view(a.page)).level, 30, 'a reload opens the thirty, as before');
      await a.list();
      assert.match(await a.page.locator('#pickWild').innerText(), /Wild garden 2/);
      assert.deepEqual(a.errors, []);
      await a.close();
    });
    await part('settings: the palette, the water pace and par-only cuts, kept and recorded', async () => {
      const a = await open({ query: '?hint=0&labRunSource=agent', seed: finished, send: true });
      await a.page.tap('#pause'); await a.page.tap('#openOptions');
      await a.page.tap('#panel [data-setting=look] [data-value=clay]');
      assert.equal(await a.page.locator('html').getAttribute('data-look'), 'clay');
      await a.page.tap('#panel [data-setting=allowance] [data-value=par]');
      assert.equal((await view(a.page)).state.remaining, PARS[29], 'an untouched garden takes the par budget at once');
      await a.page.tap('#panel [data-setting=pace] [data-value=steady]');
      await a.page.reload(); await ready(a.page);
      let v = await view(a.page);
      assert.deepEqual(v.settings, { look: 'clay', pace: 'steady', allowance: 'par' }, 'the choices survive a reload');
      assert.equal(v.look, 'clay'); assert.equal(v.state.budget, PARS[29]);
      await a.page.tap('#daily'); await ready(a.page);
      v = await view(a.page);
      assert.equal(v.state.budget, sim.create(10, v.day).budget, 'the daily keeps its own budget');
      await a.page.tap('#openList'); await a.page.locator('#levels button').nth(1).tap(); await ready(a.page);
      assert.equal((await view(a.page)).state.budget, PARS[1]);
      // Steady water never hurries; the default does once the bed is joined.
      const drags = par(sim, 2).drags;
      for (const d of drags) await a.draw(d);
      let hurried = false;
      for (;;) { const now = await view(a.page); hurried ||= now.hurry; if (now.screen === 'won') break; await delay(60); }
      assert.equal(hurried, false, 'steady water does not hurry');
      await a.page.tap('#retry'); await ready(a.page);
      await a.page.tap('#pause'); await a.page.tap('#openOptions');
      await a.page.tap('#panel [data-setting=pace] [data-value=fast]'); await a.page.tap('#optionsBack'); await a.page.tap('#resume');
      for (const d of drags) await a.draw(d);
      hurried = false;
      for (;;) { const now = await view(a.page); hurried ||= now.hurry; if (now.screen === 'won') break; await delay(60); }
      assert.equal(hurried, true, 'the default pace hurries once the bed is joined');
      for (let t = 0; t < 8000 && a.lab.sent.filter(r => r.kind === 'run' && r.data.outcome === 'won').length < 2; t += 100) await delay(100);
      const runs = a.lab.sent.filter(r => r.kind === 'run' && r.data.outcome === 'won');
      assert.ok(runs.length >= 2, 'both runs were recorded');
      assert.equal(runs[0].data.start.look, 'clay'); assert.equal(runs[0].data.start.pace, 'steady'); assert.equal(runs[0].data.start.allowance, 'par');
      assert.equal(runs[0].data.start.cuts, undefined, 'the setting does not share a name with the cuts count'); assert.equal(typeof runs[0].data.summary.cuts, 'number');
      assert.equal(runs.at(-1).data.start.pace, 'fast');
      // A change outside a run goes at once as its own record; one inside a run goes with that run's events.
      const changes = JSON.stringify(a.lab.sent.flatMap(r => r.data?.events ?? []).filter(e => JSON.stringify(e).includes('setting')));
      for (const id of ['look', 'allowance', 'pace']) assert.ok(changes.includes('"' + id + '"'), 'a change of ' + id + ' is recorded: ' + changes.slice(0, 300));
      // ?look= opens a palette for that page view only: the chosen Terracotta is still the saved setting afterwards.
      const kept = await a.page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.includes(':set:')).sort()));
      await a.page.goto(url + '?look=moon&hint=0'); await ready(a.page);
      assert.equal(await a.page.locator('html').getAttribute('data-look'), 'moon');
      assert.equal((await view(a.page)).settings.look, 'clay', 'the address does not change the setting');
      assert.equal(await a.page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.includes(':set:')).sort())), kept, 'the address writes no setting');
      assert.ok(!kept.includes(':set:cuts'), 'no setting is stored under the old name');
      // A press on the saved palette ends the address's palette, though it changes no setting.
      await a.page.tap('#pause'); await a.page.tap('#openOptions');
      await a.page.tap('#panel [data-setting=look] [data-value=clay]');
      assert.equal(await a.page.locator('html').getAttribute('data-look'), 'clay', 'the pressed palette shows');
      await a.page.goto(url + '?hint=0'); await ready(a.page);
      assert.equal(await a.page.locator('html').getAttribute('data-look'), 'clay', 'without the address the chosen palette is back');
      assert.deepEqual(a.errors, []);
      await a.close();
    });
    await part('the shared daily line links to its day, and only a real past day opens', async () => {
      const a = await open({ query: '?hint=0&labRunSource=agent', seed: finished, send: true });
      await a.page.tap('#daily'); await ready(a.page);
      await a.page.waitForFunction(() => window.channelView().fewest !== null);
      const day = (await view(a.page)).day, map = (await view(a.page)).state.cells.map(c => c.kind);
      assert.equal(day, '2026-11-24');
      await a.page.evaluate(() => { try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch {} });
      await a.taps(fewest(sim, 10, day).order); await a.win([]);
      await a.page.tap('#share'); await a.page.waitForFunction(() => !!window.lastShare);
      const lines = (await a.page.evaluate(() => window.lastShare)).split('\n');
      assert.equal(lines.length, 3);
      assert.match(lines[1], /✦$/, 'a fewest-cuts daily carries the mark');
      const link = new URL(lines[2]);
      assert.equal(link.searchParams.get('daily'), day); assert.equal(link.pathname, '/small/night-channels/');
      // Today's daily is a result, as before: its best is kept, and its records now name the day.
      const few = fewest(sim, 10, day).cuts;
      assert.equal(await a.page.evaluate(k => localStorage.getItem(k), SAVE + ':best:' + day), String(few));
      const todayRun = await a.run(r => r.data.start?.daily === true);
      assert.equal(todayRun.data.start.day, day); assert.equal(todayRun.data.start.late, undefined); assert.equal(todayRun.data.summary.late, undefined);
      assert.ok(a.find(todayRun, 'daily-finished').includes('"day":"' + day + '"'), 'daily-finished names the day');
      await a.close();
      // Two days later, on a device that never played: the link opens that day's garden; Daily garden goes to today's.
      // A past day is a visit, not a result: it keeps no best (here it would have lowered 99), and its records say late.
      const b = await open({ query: '?daily=' + day + '&hint=0&labRunSource=agent', time: '2026-11-26T18:00:00Z', send: true, seed: { [SAVE + ':best:' + day]: '99' } });
      assert.equal(await b.page.locator('#result').innerText(), 'The garden of ' + day + ' · a visit');
      const bests = () => b.page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.includes(':best:'))));
      const held = await bests();
      await b.taps(fewest(sim, 10, day).order); await b.win([]);
      assert.equal(await b.page.locator('#result').innerText(), few + ' cuts · a visit, not kept');
      assert.equal(await b.page.locator('#share').isVisible(), false, 'a visit has no result to share');
      assert.equal(await bests(), held, 'a visit writes no best for any day');
      const lateRun = await b.run(r => r.data.start?.late === true);
      assert.equal(lateRun.data.start.day, day); assert.equal(lateRun.data.summary.late, true); assert.equal(lateRun.data.summary.day, day);
      assert.equal(b.find(lateRun, 'daily-finished'), '[]', 'a visit is not a daily finish');
      assert.ok(b.find(lateRun, 'garden-complete').includes('"late":true'));
      assert.deepEqual(b.errors, []);
      await b.page.tap('#retry'); await ready(b.page);
      let v = await view(b.page);
      assert.equal(v.day, day); assert.deepEqual(v.state.cells.map(c => c.kind), map, 'the same garden as the sender played');
      assert.equal(await b.page.locator('#daily').isVisible(), true);
      await b.page.tap('#daily'); await ready(b.page);
      assert.equal((await view(b.page)).day, '2026-11-26');
      assert.equal(await b.page.locator('#daily').isVisible(), false);
      await b.close();
      for (const bad of ['2026-11-27', '2026-11-23', '2026-02-30', 'tomorrow', '']) {
        const c = await open({ query: '?daily=' + bad + '&hint=0', time: '2026-11-26T18:00:00Z' });
        v = await view(c.page);
        assert.equal(v.day, null, '?daily=' + bad + ' opens the page as usual'); assert.equal(v.level, 1);
        await c.close();
      }
    });
    await part('keys: moving the ring says where it is and spends nothing', async () => {
      // Without ?keys=1: its held-arrow repeat would move the ring twice when a busy machine holds a press past 250 ms.
      const a = await open({ query: '?hint=0' });
      await a.page.locator('#garden').focus();
      await a.page.keyboard.press('ArrowDown');
      assert.equal(await a.page.locator('#result').innerText(), 'Row 2 · column 4 · channel, wet');
      await a.page.keyboard.press('ArrowDown'); await a.page.keyboard.press('ArrowDown');
      assert.equal(await a.page.locator('#result').innerText(), 'Row 4 · column 4 · soil');
      for (const k of ['ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowUp']) await a.page.keyboard.press(k);
      assert.equal(await a.page.locator('#result').innerText(), 'Row 2 · column 2 · stone');
      const v = await view(a.page);
      assert.equal(v.state.remaining, v.state.budget, 'looking spends no cuts');
      await a.page.tap('#pause'); await a.page.tap('#lang'); await a.page.tap('#resume');
      await a.page.locator('#garden').focus(); await a.page.keyboard.press('ArrowDown');
      assert.equal(await a.page.locator('#result').innerText(), 'Satır 3 · sütun 2 · toprak');
      await a.close();
      // With no cuts left the line says to wait or replant; moving the ring does not cover it (steady water, par-only
      // cuts, garden 22: sixteen cuts spent and a long wait for the water).
      const b = await open({ query: '?hint=0', seed: finished });
      await b.page.tap('#pause'); await b.page.tap('#openOptions');
      await b.page.tap('#panel [data-setting=allowance] [data-value=par]'); await b.page.tap('#panel [data-setting=pace] [data-value=steady]');
      await b.page.tap('#optionsBack'); await b.page.tap('#gardens');
      await b.page.locator('#levels button').nth(21).tap(); await ready(b.page);
      for (const d of par(sim, 22).drags) await b.draw(d);
      assert.equal((await view(b.page)).state.remaining, 0);
      const line = await b.page.locator('#result').innerText();
      assert.equal(line, 'Wait or replant ↺');
      await b.page.locator('#garden').focus(); await b.page.keyboard.press('ArrowDown'); await b.page.keyboard.press('ArrowRight');
      const after = await view(b.page);
      if (after.screen !== 'won') assert.equal(await b.page.locator('#result').innerText(), line, 'the ring moves; the line stays');
      else assert.fail('the garden flowered before the keys were pressed: pick a slower garden');
      await b.close();
    });
    await part('reduced motion: a finished garden is painted once, then left until it changes', async () => {
      const counts = {};
      for (const reduced of [true, false]) {
        const a = await open({ query: '?hint=0', reduced });
        await a.win([[24, 31, 38]]);
        await delay(2600);
        const p0 = (await view(a.page)).paints; await delay(1000);
        const p1 = (await view(a.page)).paints;
        counts[reduced ? 'reduced' : 'moving'] = p1 - p0;
        if (reduced) {
          await a.page.setViewportSize({ width: 391, height: 844 }); await delay(400);
          const p2 = (await view(a.page)).paints;
          assert.ok(p2 > p1 && p2 - p1 <= 4, 'a resize repaints the finished garden once or so: ' + (p2 - p1));
        }
        await a.close();
      }
      assert.equal(counts.reduced, 0, 'no repaint of a settled garden under reduced motion');
      assert.ok(counts.moving >= 5, 'without reduced motion the meadow keeps moving: ' + counts.moving);
    });
    await part('the head of the water plays a rising run, one note at most every 70 ms', async () => {
      const a = await open({ query: '?hint=0', seed: finished });
      await a.list(); await a.page.locator('#levels button').nth(21).tap(); await ready(a.page);
      await a.page.evaluate(() => {
        window.notes = [];
        const api = window.kitAudio[0], tone = api.tone.bind(api);
        api.tone = (f, dur, ...rest) => { if (dur === .26) window.notes.push([performance.now(), f]); return tone(f, dur, ...rest); };
      });
      await a.win(par(sim, 22).drags);
      const notes = await a.page.evaluate(() => window.notes);
      assert.ok(notes.length >= 8 && notes.length <= 17, 'garden 22 (16 cuts) plays 8 to 17 notes: ' + notes.length);
      for (let k = 1; k < notes.length; k++) assert.ok(notes[k][0] - notes[k - 1][0] >= 69, 'notes are at least 70 ms apart');
      assert.ok(notes[1][1] > notes[0][1] && notes[2][1] > notes[1][1], 'the run rises');
      assert.deepEqual(a.errors, []);
      await a.close();
    });
    await part('Undo takes back one stroke at a time, fits 320 x 568 in both languages, and the best stays honest', async () => {
      const a = await open({ query: '?hint=0&labRunSource=agent', seed: finished, size: { width: 320, height: 568 }, send: true });
      const { page } = a, soil = async () => (await view(page)).state.cells.map(c => c.dug), cuts = async () => (await view(page)).state.remaining;
      await a.list(); await page.locator('#levels button').nth(1).tap(); await ready(page);
      const route = par(sim, 2).drags, off = [43, 44, 45], before = await soil(), full = await cuts();
      assert.equal(await page.locator('#undo').isVisible(), false, 'no Undo before the first cut');
      assert.equal(await page.locator('#daily').isVisible(), true);
      await a.draw(off.slice(0, 2)); const one = await soil(); await a.draw(off.slice(2));
      assert.equal(await cuts(), full - 3);
      for (const lang of ['en', 'tr']) {
        if (lang === 'tr') { await page.tap('#pause'); await page.tap('#lang'); await page.tap('#resume'); }
        const bar = await page.evaluate(() => { const r = [...document.querySelectorAll('.controls button')].filter(b => !b.hidden).map(b => ({ id: b.id, l: b.getBoundingClientRect().left, r: b.getBoundingClientRect().right, w: b.scrollWidth - b.clientWidth })); return { r, foot: document.querySelector('footer').getBoundingClientRect().bottom, line: document.querySelector('#result').textContent }; });
        assert.deepEqual(bar.r.map(b => b.id), ['undo', 'openList'], lang + ': Undo stands where Daily garden was');
        assert.ok(bar.r[0].l >= 0 && bar.r[0].r < bar.r[1].l && bar.r[1].r <= 320 && bar.r.every(b => b.w <= 0) && bar.foot <= 568, lang + ': the bar fits ' + JSON.stringify(bar));
        assert.equal(bar.line, tables[lang].isolated);
        const lines = await page.evaluate(w => { const e = document.querySelector('#result'), was = e.textContent, h = () => document.querySelector('.caption').getBoundingClientRect().height; const a = h(); e.textContent = w.thirsty; const b = h(); e.textContent = w.undone.replace('{n}', 12); const c = h(); e.textContent = was; return [a, b, c]; }, { thirsty: tables[lang].thirsty, undone: tables[lang].undone });
        assert.ok(lines.every(h => h === lines[0]), lang + ': no message moves the garden ' + lines);
        if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/undo-' + lang + '.png' });
      }
      await page.tap('#undo'); assert.deepEqual(await soil(), one, 'the last stroke only'); assert.equal(await cuts(), full - 2);
      assert.match(await page.locator('#result').textContent(), /^(Geri alındı · \d+ kaldı|Yatak kopuk)/);
      await page.locator('#garden').focus(); await page.keyboard.press('Control+z');
      assert.deepEqual(await soil(), before, 'Z takes back the first stroke'); assert.equal(await cuts(), full);
      assert.equal(await page.locator('#undo').isDisabled(), true);
      const spot = await page.locator('#undo').boundingBox(); await page.touchscreen.tap(spot.x + 10, spot.y + 10);
      assert.equal((await view(page)).day, null, 'one tap too many opens no daily garden');
      // The moment the last bed opens, Undo's place must not turn into Daily garden under the finger.
      await page.evaluate(() => { window.atWin = null; new MutationObserver(() => { if (!window.atWin && !document.querySelector('#next').hidden) window.atWin = { undo: !document.querySelector('#undo').hidden && document.querySelector('#undo').disabled, daily: !document.querySelector('#daily').hidden }; }).observe(document.querySelector('#next'), { attributes: true }); });
      await a.win(route);
      assert.deepEqual(await page.evaluate(() => window.atWin), { undo: true, daily: false });
      await page.waitForFunction(() => document.querySelector('#undo').hidden && !document.querySelector('#daily').hidden, null, { timeout: 5000 });
      assert.equal(await page.locator('#undo').isVisible(), false, 'nothing to undo in a finished garden');
      await page.locator('#garden').focus(); await page.keyboard.press('z');
      assert.equal((await view(page)).screen, 'won');
      const v = await view(page); assert.equal(v.gardenBest, PARS[1]); assert.equal(v.state.budget - v.state.remaining, PARS[1]);
      const kept = await a.run(r => JSON.stringify(r).includes('"undos":2'));
      assert.ok(kept);
      assert.deepEqual(a.errors, []);
      await a.close();
    });
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify({ polish: { passed: done.length, failed: failures } }));
  if (failures.length) process.exitCode = 1;
}
