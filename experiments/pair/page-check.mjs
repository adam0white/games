// One phone, the whole way through: PLAYWRIGHT=<dir with playwright> node experiments/pair/page-check.mjs
// Two phones' worth of settings (320x568 in Turkish, a Pixel 7 in English), one browser context each, no table server
// needed. It reads the screen rule (screen-rule.js) on every screen one phone can show, and checks on the live page:
//   - the menu: one main button, the rest folded under "more"; the last way played is the main one next time,
//   - hand-over: a holder who answers twice in a row is told to keep the phone, not to pass it to themself,
//   - answer cards: named by their own words (aria-labelledby), with a colour badge on each row's label,
//   - a fresh rematch: the same draw again shares no question with the game before it,
//   - Keep, Delete and Delete all when the phone refuses the write: the screen says so and nothing changes,
//   - a kept sheet offers the second idea of a pick that has one,
//   - the lab records carry no input trace (no taps, keys, resizes or focus) across a round, a sheet and a second run.
// MUTATE=<name> serves a known bad copy of one file; the check must then fail:
//   trace, blindkeep, answern, oneidea, twomains, selfpass, stale, nobadge
import assert from 'node:assert/strict';
import { base, server, chromium, devices, P, shot, until, phone, setRewrite } from './check-harness.mjs';
import { waitForRuns } from '../kit/check/lab-record.mjs';
import { OPTION, source } from './words.js';

const MUTATE = process.env.MUTATE ?? '';
const BAD = {
  trace: ['/pair/main.js', 'trace: false', 'trace: true'],
  blindkeep: ['/pair/main.js', 'if (!writeJson(NOTES_KEY, next)) return false;', 'writeJson(NOTES_KEY, next);'],
  answern: ['/pair/main.js', "c.setAttribute('aria-labelledby', words.id);", "c.setAttribute('aria-label', t('option', { n: n + 1 }));"],
  oneidea: ['/pair/main.js', 'ideaItems(s.picks, true)', 'ideaItems(s.picks)'],
  twomains: ['/pair/', 'id="moreButton" class="quiet"', 'id="moreButton" class="main"'],
  selfpass: ['/pair/sim.js', 'export const keeps = g =>', 'export const keeps = g => false &&'],
  stale: ['/pair/main.js', 'skip: lastOne?.qs ?? []', 'skip: []'],
  nobadge: ['/pair/style.css', '.rowLabel::before {', '.rowLabelOff::before {'],
};
if (MUTATE && !BAD[MUTATE]) { console.log(`unknown mutation ${MUTATE}`); process.exit(2); }
if (MUTATE) {
  const [file, from, to] = BAD[MUTATE];
  let hit = false;
  setRewrite((path, body) => { if (path !== file) return body; const s = String(body); assert.ok(s.includes(from), `${file} no longer holds "${from}"`); hit = true; return Buffer.from(s.replace(from, to)); });
  process.on('exit', () => { if (!hit) console.log(`the mutation ${MUTATE} was never served`); });
}

const SMALL = { ...devices['Pixel 7'], viewport: { width: 320, height: 568 }, screen: { width: 320, height: 568 } };
const INPUT = new Set(['d', 'p', 'm', 'u', 'x', 'k', 'kf', 'K', 'b', 'resize', 'blur', 'focus']);
const TWO_IDEAS = [...OPTION.keys()].find(id => (source(id)?.ideas?.en?.length ?? 0) > 1);
const browser = await chromium.launch();
let exit = 0, count = 0;
async function ok(name, fn) {
  try { await fn(); count++; console.log(`ok   ${name}`); }
  catch (e) { exit = 1; console.log(`FAIL ${name}\n     ${e.message.split('\n').slice(0, 6).join(' | ')}`); }
}
const state = page => P(page, () => { const s = window.pairState(); return { screen: s.screen, i: s.i, step: s.step, phase: s.phase, qs: s.qs, notes: s.notes }; });
const seen = (page, sel) => P(page, sel => { const el = document.querySelector(sel); return !!el && el.getClientRects().length > 0; }, sel);
const text = (page, sel) => P(page, sel => document.querySelector(sel)?.textContent.trim() ?? '', sel);
const mains = page => P(page, () => [...document.querySelectorAll('.screen.on button.main')].filter(b => b.getClientRects().length > 0).map(b => b.id));
const audit = page => P(page, async () => (await import('/pair/screen-rule.js')).audit());

async function run(lang, device, tag) {
  const X = await phone(browser, tag, device), page = X.page, views = [];
  // The phone can be told to refuse writes to the notes: setItem throws, removeItem does nothing.
  await X.context.addInitScript(() => {
    const set = Storage.prototype.setItem, del = Storage.prototype.removeItem;
    Storage.prototype.setItem = function (k, v) { if (window.__refuse && k === 'pair:notes:v1') throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };
    Storage.prototype.removeItem = function (k) { if (window.__refuse && k === 'pair:notes:v1') return; return del.call(this, k); };
  });
  const view = async name => { await shot(page, `page-${name}-${tag}`); views.push([name, await audit(page)]); };
  const on = (screen, what = screen) => until(page, screen => window.pairState?.().screen === screen, what, screen);
  const refuse = yes => P(page, yes => { window.__refuse = yes; }, yes);
  // One step of a one-phone game, whatever the screen: Ready, answer, Next, finish the set, the fun question.
  const looked = new Set();
  async function move() {
    const s = await state(page), key = `${s.screen}:${s.i}:${s.step}:${s.phase}`;
    if (!looked.has(s.screen)) { looked.add(s.screen); await view(s.screen); }
    if (s.screen === 'pass') await page.click('#ready');
    else if (s.screen === 'ask') { await page.locator('#choices .choice[data-n="0"]').click(); await page.locator('#guesses .choice[data-n="1"]').click(); await page.click('#submit'); }
    else if (s.screen === 'reveal') { await until(page, () => !document.getElementById('next').disabled, 'Next is ready'); await page.click('#next'); }
    else if (s.screen === 'more') await page.click('#finishGo');
    else if (s.screen === 'fun') await page.click('#funNext');
    else throw new Error(`no move on ${s.screen}`);
    await until(page, key => { const s = window.pairState(); return `${s.screen}:${s.i}:${s.step}:${s.phase}` !== key; }, `past ${key}`, key);
  }
  const playTo = async stop => { for (let k = 0; k < 200; k++) { if (stop(await state(page))) return; await move(); } throw new Error('the game never got there'); };

  await page.goto(`${base}/pair/?lang=${lang}`); await on('menu');

  await ok(`${tag} the menu: Play is the one main button; names, colours, settings and notes are folded under "more"`, async () => {
    await view('menu');
    assert.deepEqual(await mains(page), ['play']);
    assert.equal(await seen(page, '#menuMore'), false, '"more" is open on arrival');
    await page.click('#moreButton'); await view('menu-more');
    for (const sel of ['#name0', '#name1', '#sound', '#aboutStart']) assert.ok(await seen(page, sel), `${sel} is not under "more"`);
    await page.click('#moreButton');
    assert.equal(await seen(page, '#menuMore'), false, '"more" does not fold again');
    // The way played last is the main one next time (pair:ui:v1).
    await P(page, () => localStorage.setItem('pair:ui:v1', JSON.stringify({ v: 1, mode: 'two' }))); await page.reload(); await on('menu'); await view('menu-two');
    assert.deepEqual(await mains(page), ['two']);
    await P(page, () => localStorage.removeItem('pair:ui:v1')); await page.reload(); await on('menu');
  });

  await ok(`${tag} two phones, step 1 then step 2, one main button each; Back is back at the menu, and looking joined nothing`, async () => {
    await page.click('#two'); await on('link'); await view('link-who');
    assert.deepEqual(await mains(page), ['whoNext']);
    await page.click('#whoNext'); await until(page, () => document.getElementById('make').getClientRects().length > 0, 'step 2'); await view('link-way');
    assert.deepEqual(await mains(page), ['make']);
    assert.match(await text(page, '#linkStep'), /2/);
    await page.click('#linkBack'); await on('menu');
    assert.deepEqual(await mains(page), ['play']);
    assert.equal(await P(page, () => window.pairState().link?.status ?? 'off'), 'off', 'looking at the steps joined a table');
  });

  let qs1 = [];
  await ok(`${tag} hand-over: the first card passes the phone, and a holder who answers twice in a row is told to keep it`, async () => {
    await P(page, () => window.pairCheck.begin(0, 7, 'turns')); await on('pass');
    qs1 = (await state(page)).qs.slice();
    const first = await text(page, '#passTitle');
    assert.doesNotMatch(first, /keep the phone|sende kalsın/, `the first card: ${first}`);
    await playTo(s => s.screen === 'pass' && s.i === 1 && s.step === 0);
    await view('pass-keep');
    const again = await text(page, '#passTitle');
    assert.match(again, /keep the phone|sende kalsın/, `the second question's first card: ${again}`);
    assert.ok(await P(page, () => document.getElementById('pass').classList.contains('stay')), 'the hand-over picture still moves');
  });

  await ok(`${tag} answer cards: each is named by its own words, and each row's label carries that player's colour`, async () => {
    await playTo(s => s.screen === 'ask');
    const o = await P(page, () => ({
      cards: [...document.querySelectorAll('#choices .choice, #guesses .choice')].map(c => { const w = document.getElementById(c.getAttribute('aria-labelledby') ?? ''); return { label: c.getAttribute('aria-label') ?? '', name: w?.textContent.trim() ?? '', inside: !!w && c.contains(w) }; }),
      badges: ['youLabel', 'themLabel'].map(id => getComputedStyle(document.getElementById(id), '::before').backgroundColor),
    }));
    assert.ok(o.cards.length >= 4, 'no answer cards');
    for (const c of o.cards) { assert.ok(c.name && c.inside, `a card with no words for a name (${c.label})`); assert.doesNotMatch(c.label, /\d/, `a card named "${c.label}"`); }
    assert.ok(o.badges.every(b => b !== 'rgba(0, 0, 0, 0)'), `a row label with no colour (${o.badges.join(' | ')})`);
    assert.notEqual(o.badges[0], o.badges[1], 'both row labels have the same colour');
  });

  await ok(`${tag} the end: first the score and "what you found out" as the one main button`, async () => {
    await playTo(s => s.screen === 'end'); await view('end-first');
    assert.deepEqual(await mains(page), ['learnedGo']);
    assert.equal(await seen(page, '#again'), false, 'Play again shows before the first look');
  });

  await ok(`${tag} Keep when the phone refuses the write: the screen says so, Keep stays, nothing is kept; then it works`, async () => {
    await page.click('#learnedGo'); await on('learned'); await view('learned');
    await page.click('#learnedNext');
    for (let k = 0; k < 3 && (await until(page, () => ['about', 'teaser'].includes(window.pairState().screen), 'about or teaser'), (await state(page)).screen === 'about'); k++) {
      if (!k) await view('about');
      const who = await text(page, '#aboutTitle'); await page.click('#aboutSkip');
      await until(page, who => window.pairState().screen !== 'about' || document.getElementById('aboutTitle').textContent.trim() !== who, 'past about', who);
    }
    await on('teaser'); await view('teaser');
    await page.click('#sheetGo'); await on('look'); await view('look');
    await page.click('#lookGo'); await on('sheet'); await view('sheet');
    assert.ok(await seen(page, '#keep'), 'the sheet has nothing to keep');
    await refuse(true); await page.click('#keep');
    await until(page, () => document.getElementById('fullLine').getClientRects().length > 0, 'a line about the failed write').catch(() => {});
    assert.match(await text(page, '#fullLine'), /Not kept|Saklanamadı/);
    assert.ok(await seen(page, '#keep'), 'Keep went away');
    assert.equal(await seen(page, '#keptLine'), false, 'the screen says Kept');
    assert.equal(await P(page, () => localStorage.getItem('pair:notes:v1')), null, 'something was stored');
    await view('sheet-refused');
    await refuse(false); await page.click('#keep');
    await until(page, () => document.getElementById('keptLine').getClientRects().length > 0, 'Kept');
    assert.equal(await P(page, () => JSON.parse(localStorage.getItem('pair:notes:v1')).sheets.length), 1);
    await page.click('#sheetNext'); await on('look'); await page.click('#lookGo'); await on('sheet');
    await page.click('#sheetNext'); await on('end'); await view('end-after');
    assert.deepEqual(await mains(page), ['again']);
  });

  await ok(`${tag} a fresh rematch: the same draw again shares no question with the game before`, async () => {
    // Twice the same seed, one after the other (the draw also mixes in the details, which the end of game 1 may have set).
    await P(page, () => window.pairCheck.begin(0, 9, 'turns')); await on('pass');
    const qsA = (await state(page)).qs.slice();
    await P(page, () => window.pairCheck.begin(0, 9, 'turns'));
    const qs2 = (await state(page)).qs;
    assert.equal(qs2.length, qs1.length);
    assert.deepEqual(qs2.filter(q => qsA.includes(q)), [], 'questions asked again');
    await playTo(s => s.screen === 'reveal'); // a second run, one round in, for the lab records
    await page.click('#pause'); await until(page, () => window.pairState().paused, 'paused'); await view('paused');
    await page.click('#toMenu'); await until(page, () => !window.pairState().paused && window.pairState().screen === 'menu', 'the menu');
  });

  await ok(`${tag} kept sheets: "Another idea" swaps the line; Delete and Delete all say so when the phone refuses, and nothing goes`, async () => {
    await P(page, id => { const n = JSON.parse(localStorage.getItem('pair:notes:v1')); n.sheets.push({ id: 'seed-1-0', at: Date.now(), about: '', picks: [id] }); localStorage.setItem('pair:notes:v1', JSON.stringify(n)); }, TWO_IDEAS);
    await page.click('#moreButton'); await page.click('#notesLink'); await on('notes'); await view('notes');
    const another = page.locator('#notesList .another');
    assert.ok(await another.count() >= 1, 'no "Another idea" on a pick with two ideas');
    const line = () => P(page, () => document.querySelector('#notesList .another').parentElement.querySelector('b').textContent);
    const before = await line(); await another.first().click(); const after = await line();
    assert.notEqual(after, before, 'the idea did not change');
    await another.first().click(); assert.equal(await line(), before, 'a pick with two ideas does not come back to the first');
    const notes = () => P(page, () => [document.querySelectorAll('#notesList .note').length, JSON.parse(localStorage.getItem('pair:notes:v1') ?? '{"sheets":[]}').sheets.length]);
    assert.deepEqual(await notes(), [2, 2]);
    await refuse(true);
    await page.locator('#notesList .del').first().click();
    assert.match(await text(page, '#notesLine'), /Nothing changed|Değişmedi/); assert.ok(await seen(page, '#notesLine'));
    assert.deepEqual(await notes(), [2, 2], 'a sheet went although the write failed');
    await view('notes-refused');
    await page.click('#deleteAll'); await page.click('#deleteAll');
    assert.deepEqual(await notes(), [2, 2], 'the sheets went although the delete failed');
    assert.ok(await seen(page, '#notesLine'));
    await refuse(false);
    await page.locator('#notesList .del').first().click();
    await until(page, () => document.querySelectorAll('#notesList .note').length === 1, 'one sheet left');
    assert.deepEqual(await notes(), [1, 1]);
    await page.click('#deleteAll'); await page.click('#deleteAll');
    await until(page, () => document.querySelectorAll('#notesList .note').length === 0, 'no sheet left');
    assert.equal(await P(page, () => localStorage.getItem('pair:notes:v1')), null);
    await page.click('#notesBack'); await on('menu');
  });

  await ok(`${tag} the lab records carry no input: a finished game, a sheet, a second run, and not one tap, key, resize or focus in a trace`, async () => {
    await waitForRuns(X.lab, 'pair', 2);
    const traces = X.lab.sent.filter(r => r.game === 'pair' && Array.isArray(r.data?.trace)), items = traces.flatMap(r => r.data.trace);
    assert.ok(X.lab.sent.filter(r => r.game === 'pair' && r.kind === 'run').length >= 2, `only ${X.lab.sent.length} records reached the lab`);
    assert.ok(traces.length >= 2, 'no record with a trace was looked at');
    const input = items.filter(x => Array.isArray(x) && INPUT.has(x[1]));
    assert.equal(input.length, 0, `${input.length} input items in the trace (${[...new Set(input.map(x => x[1]))].join(', ')})`);
  });

  await ok(`${tag} the screen rule held on every screen looked at (${views.length} views)`, async () => {
    const bad = views.filter(([, a]) => a.why).map(([name, a]) => `${name}: ${a.why}`);
    assert.deepEqual(bad, []);
    assert.ok(views.length >= 15, `only ${views.length} views`);
  });
  await ok(`${tag} no page errors`, async () => assert.deepEqual(X.errors, []));
  await X.context.close();
}

try {
  await run('tr', SMALL, 'tr-320');
  if (!MUTATE) await run('en', devices['Pixel 7'], 'en-pixel'); // a known bad is shown once, on the small phone
} catch (e) { exit = 1; console.log(`FAIL (stopped) ${e.stack}`); }
finally { await browser.close(); server.close(); }
console.log(`\n${count} passed${exit ? ', failed' : ''}${MUTATE ? ` (mutation ${MUTATE})` : ''}`);
process.exit(exit);
