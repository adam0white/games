// One phone, the whole way through: PLAYWRIGHT=<dir with playwright> node experiments/pair/page-check.mjs
// Two phones' worth of settings (320x568 in Turkish, a Pixel 7 in English), one browser context each, no table server
// needed. It reads the screen rule (screen-rule.js) on every screen one phone can show, and checks on the live page:
//   - the menu: one main button, the rest folded under "more"; the last way played is the main one next time,
//   - hand-over: a holder who answers twice in a row is told to keep the phone, not to pass it to themself,
//   - answer cards: named by their own words (aria-labelledby), with a colour badge on each row's label,
//   - a fresh rematch: the same draw again shares no question with the game before it,
//   - Keep, Delete and Delete all when the phone refuses the write: the screen says so and nothing changes,
//   - a kept sheet offers the second idea of a pick that has one,
//   - the lab records carry no input trace (no taps, keys, resizes or focus) across a round, a sheet and a second run,
//   - round 6: one name for this phone's player in both ways to play; the reveal in plain lines with the running score
//     in one place; the end hub (every side trip comes back to it, a tick on what was seen, the next unseen row is the
//     main button); argue it out inside the hub, where a held button pushes as well as a tapped one; a just-for-fun
//     question as a panel in the hub, each player's pick told to the lab by id; at most three next-game cards.
// MUTATE=<name> serves a known bad copy of one file; the check must then fail:
//   gendermute, aboutlab, trace, blindkeep, answern, oneidea, twomains, selfpass, stale, nobadge, funsilent, nohold, othername, hubforget, sixrows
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
  gendermute: ['/pair/sim.js', "d && (d.gender === 'f' || d.gender === 'm')", 'false'],
  aboutlab: ['/pair/sim.js', 'n: g.qs.length });', 'n: g.qs.length, about: g.details });'],
  funsilent: ['/pair/main.js', "event('fun', funLab(", "(() => 0)('fun', funLab("],
  nohold: ['/pair/main.js', 'if (a.down[s] && now - a.heldAt[s] >= HOLD_MS)', 'if (false)'],
  othername: ['/pair/main.js', 'names: [me.name, secondName(local, pairs())], animals, details', "names: ['', ''], animals, details"],
  hubforget: ['/pair/main.js', 'g.hub.learned = true;', ''],
  sixrows: ['/pair/', '<button id="fillRow" class="hubRow" hidden></button>', '<button id="fillRow" class="hubRow" hidden></button><button class="hubRow">x</button><button class="hubRow">y</button>'],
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
  const tap = async (step, selector) => {
    try { await page.click(selector); }
    catch (e) { throw new Error(`${step}: ${e.message}`); }
  };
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
    else throw new Error(`no move on ${s.screen}`);
    await until(page, key => { const s = window.pairState(); return `${s.screen}:${s.i}:${s.step}:${s.phase}` !== key; }, `past ${key}`, key);
  }
  const playTo = async stop => { for (let k = 0; k < 200; k++) { if (stop(await state(page))) return; await move(); } throw new Error('the game never got there'); };

  const labEvents = type => X.lab.sent.filter(r => r.game === 'pair' && r.kind === 'run').flatMap(r => r.data.events ?? []).filter(e => e.type === type);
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

  await ok(`${tag} one name for this phone's player: typed under "more", it is player 1 on one phone and "you" on two phones`, async () => {
    await page.click('#moreButton'); await page.fill('#name0', 'Kai'); await page.click('#moreButton');
    assert.equal(await P(page, () => window.pairState().me.name), 'Kai');
    await P(page, () => window.pairCheck.begin(0, 3, 'turns')); await on('pass');
    assert.equal(await P(page, () => window.pairState().shownNames[0]), 'Kai', 'one phone does not use this phone\'s name');
    await page.click('#pause'); await until(page, () => window.pairState().paused, 'paused'); await page.click('#toMenu'); await on('menu');
    await page.click('#two'); await on('link');
    await until(page, () => document.getElementById('whoEdit').getClientRects().length > 0, 'step 2 at once: the phone has a name');
    assert.match(await text(page, '#whoEdit'), /Kai/, 'two phones show another name');
    await page.click('#linkBack'); await on('menu');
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
    assert.equal(await text(page, '#say'), '', 'the first verdict is still in the live region');
    assert.equal(await P(page, () => { window.dispatchEvent(new Event('blur')); return pairState().paused; }), false, 'a hand-over auto-paused');
    assert.ok(await seen(page, '#flowGo'), 'Less passing disappeared after question one');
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

  await ok(`${tag} Up and Down focus the same column without picking an answer`, async () => {
    for (const id of ['choices', 'guesses']) {
      const cards = page.locator(`#${id} .choice`);
      await cards.first().press('ArrowDown');
      assert.ok(await cards.nth(3).evaluate(el => el === document.activeElement), `${id} down to row two`);
      await page.keyboard.press('ArrowUp');
      assert.ok(await cards.first().evaluate(el => el === document.activeElement), `${id} up to row one`);
      assert.equal(await page.locator(`#${id} [aria-checked="true"]`).count(), 0);
    }
  });

  await ok(`${tag} the reveal: two plain lines per player (picked, guessed with right or wrong in words), one verdict, the running score in one place`, async () => {
    await playTo(s => s.screen === 'reveal'); await until(page, () => !document.getElementById('next').disabled, 'Next is ready'); await view('reveal-lines');
    const o = await P(page, () => ({ lines: [...document.querySelectorAll('#reveal .rline')].map(l => l.textContent.trim()), marks: [...document.querySelectorAll('#reveal .rline .mark')].map(m => m.textContent.trim()), verdict: document.getElementById('verdict').textContent.trim(), score: document.getElementById('scoreLine').textContent.trim(), fits: document.querySelector('#reveal .card').scrollWidth <= document.querySelector('#reveal .card').clientWidth + 1 }));
    assert.equal(o.lines.length, 4, `${o.lines.length} lines`);
    assert.equal(o.marks.length, 2); for (const m of o.marks) assert.match(m, /right|wrong|doğru|yanlış/, `a mark with no word: ${m}`);
    assert.ok(o.verdict.length > 4, 'no verdict');
    assert.match(o.score, /\d+.*\d+/, `the running score: ${o.score}`);
    assert.ok(o.fits, 'the reveal is wider than its card');
  });

  await ok(`${tag} the end hub: the score in a plain sentence, each player's line, a list of places to go; "what you found out" is the main button`, async () => {
    await playTo(s => s.screen === 'end'); await view('end-hub');
    assert.deepEqual(await mains(page), ['learnedGo']);
    assert.ok(await seen(page, '#endFun'), 'the score title is on by default');
    assert.match(await text(page, '#endTitle'), /Out of \d+ guesses, \d+ were right|\d+ tahminden \d+ tanesi doğru/);
    assert.match(await text(page, '#endEach'), /Kai/);
    const rows = await P(page, () => [...document.querySelectorAll('#hubRows .hubRow')].filter(b => b.getClientRects().length > 0).map(b => b.id));
    assert.deepEqual(rows.slice(0, 4), ['learnedGo', 'sheetLater', 'argueRow', 'funRow']);
    assert.ok(await seen(page, '#again'), 'no Play again on the hub');
    const cards = await P(page, () => ({ box: document.getElementById('gamesBox').getClientRects().length > 0, n: document.querySelectorAll('#gamesBox .gameCard').length, picks: document.querySelectorAll('#gamesBox .gameCard.pick').length, thumbs: document.querySelectorAll('#gamesBox .gameCard .thumb').length, hooks: [...document.querySelectorAll('#gamesBox .gameCard .hook')].map(h => h.textContent.trim().split(/\s+/).length) }));
    assert.ok(cards.box && cards.n >= 1 && cards.n <= 3, `${cards.n} next-game cards`);
    assert.equal(cards.picks, 1, 'not exactly one pick'); assert.equal(cards.thumbs, cards.n, 'a card with no picture');
  });

  await ok(`${tag} skipping the other player's details leaves the row unticked`, async () => {
    await tap('open partner details', '#fillRow'); await on('about');
    await tap('skip partner details', '#aboutSkip'); await on('end');
    assert.ok(await seen(page, '#fillRow'));
    assert.equal(await seen(page, '#fillRow.seen'), false);
    assert.equal(await page.getAttribute('#fillRow', 'aria-description'), null);
  });

  await ok(`${tag} Keep when the phone refuses the write: the screen says so, Keep stays, nothing is kept; then it works`, async () => {
    await page.click('#learnedGo'); await on('learned'); await view('learned');
    // Every side trip comes back to the hub: what was seen has a tick, the next unseen row is the main button.
    await page.click('#learnedNext'); await on('end'); await view('end-hub-2');
    assert.ok(await P(page, () => document.getElementById('learnedGo').classList.contains('seen')), 'no tick on a row that was seen');
    assert.deepEqual(await mains(page), ['sheetLater']);
    await page.click('#sheetLater');
    for (let k = 0; k < 3 && (await until(page, () => ['about', 'look'].includes(window.pairState().screen), 'about or look'), (await state(page)).screen === 'about'); k++) {
      if (!k) await view('about');
      const who = await text(page, '#aboutTitle'); await page.click('#aboutSkip');
      await until(page, who => window.pairState().screen !== 'about' || document.getElementById('aboutTitle').textContent.trim() !== who, 'past about', who);
    }
    await on('look'); await view('look');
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
  });

  await ok(`${tag} full notes: cancel keeps all 30; a stale choice, a refused write and a retry replace only the chosen sheet`, async () => {
    const key = 'pair:notes:v1', saved = await P(page, k => localStorage.getItem(k), key);
    const full = Array.from({ length: 30 }, (_, i) => ({ id: 's' + i, at: 30000 - i * 1000, about: '', picks: [TWO_IDEAS] }));
    const write = sheets => P(page, ([key, sheets]) => localStorage.setItem(key, JSON.stringify({ v: 1, sheets })), [key, sheets]);
    const read = () => P(page, k => JSON.parse(localStorage.getItem(k)).sheets, key);
    await write(full);
    await page.click('#keep');
    const picker = page.locator('#replaceSheet');
    assert.equal(await picker.locator('option').count(), 30);
    assert.equal(await picker.inputValue(), 's29');
    await picker.selectOption('s8'); await page.click('#cancelReplace');
    assert.equal(await picker.isVisible(), false);
    assert.deepEqual(await read(), full);
    await page.click('#keep'); await picker.selectOption('s8');
    full[8] = { ...full[8], id: 'from-other-tab' };
    await write(full); await page.click('#keep');
    assert.deepEqual(await read(), full);
    assert.equal(await picker.locator('option[value="s8"]').count(), 0);
    await picker.selectOption('s12'); await refuse(true); await page.click('#keep');
    assert.deepEqual(await read(), full);
    assert.equal(await picker.inputValue(), 's12');
    assert.match(await text(page, '#fullLine'), /Not kept|Saklanamadı/);
    await refuse(false); await page.click('#keep');
    assert.ok(await seen(page, '#keptLine'));
    const after = await read();
    assert.equal(after.length, 30);
    assert.deepEqual(after.slice(1), full.filter(s => s.id !== 's12'));
    await P(page, ([k, v]) => localStorage.setItem(k, v), [key, saved]);
    await page.click('#sheetNext'); await on('end'); await view('end-after');
    assert.deepEqual(await mains(page), ['argueRow']);
  });

  await ok(`${tag} argue it out, inside the hub: a held button pushes as well as a tapped one; Done is back at the hub`, async () => {
    await page.click('#argueRow'); await until(page, () => window.pairState().argue?.shown, 'the argue card'); await view('end-argue');
    assert.equal((await state(page)).screen, 'end', 'argue left the end screen');
    assert.match(await text(page, '#argueHow'), /Hold or tap|Basılı tut ya da dokun/);
    await page.click('#argueStart'); await until(page, () => window.pairState().argue?.phase === 'live', 'the round is live');
    // Player 1 holds for a second and a half and never taps again; player 2 taps three times.
    const b = await page.locator('#push0').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
    for (let k = 0; k < 3; k++) { await page.locator('#push1').dispatchEvent('pointerdown'); await page.locator('#push1').dispatchEvent('pointerup'); }
    await page.waitForTimeout(1500); await view('end-argue-live'); await page.mouse.up();
    const t = await P(page, () => window.pairState().argue.tallies.map(x => x.push));
    assert.ok(t[0] >= 5, `a button held for 1.5 s pushed ${t[0]} times`);
    assert.equal(t[1], 3, `three taps pushed ${t[1]} times`);
    await until(page, () => window.pairState().argue?.phase === 'done', 'the result', null, 15000); await view('end-argue-done');
    await page.click('#argueBack'); await until(page, () => !window.pairState().argue, 'the hub again');
    assert.equal((await state(page)).screen, 'end'); assert.ok(await seen(page, '#hubRows'));
    assert.equal(await text(page, '#say'), '', 'the argument result is still in the live region');
    assert.deepEqual(await mains(page), ['funRow']);
  });

  await ok(`${tag} just for fun, a panel in the hub: the score stays on screen, each player picks, and the lab hears each pick by id`, async () => {
    await page.click('#funRow'); await until(page, () => window.pairState().fun.open, 'the fun panel'); await view('end-fun');
    assert.equal((await state(page)).screen, 'end'); assert.ok(await seen(page, '#endTitle'), 'the score left the screen');
    const rows = await P(page, () => document.querySelectorAll('#funRows .funRow').length);
    assert.equal(rows, 2, 'one phone: a row for each player');
    const q = await P(page, () => window.pairState().fun.q);
    for (const p of [0, 1]) await page.locator(`#funRows .funRow:nth-child(${p + 1}) .chip`).nth(p + 1).click();
    const picks = await P(page, () => window.pairState().fun.picks);
    assert.equal(Object.keys(picks).length, 2);
    await until(page, () => true, 'a beat'); await page.waitForTimeout(300);
    const heard = labEvents('fun').filter(e => e.data.q === q);
    assert.deepEqual(heard.map(e => e.data.p).sort(), [0, 1], `the lab heard ${heard.length} fun picks`);
    for (const e of heard) { assert.equal(e.data.o, picks[e.data.p]); assert.ok(OPTION.has(e.data.o) || /^fun/.test(e.data.o)); assert.equal(typeof e.data.ms, 'number'); assert.deepEqual(Object.keys(e.data).sort(), ['ch', 'ms', 'o', 'p', 'q']); }
    await page.click('#funBack'); await until(page, () => !window.pairState().fun.open, 'the panel closed');
    assert.ok(await P(page, () => document.getElementById('funRow').classList.contains('seen')));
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

  await ok(`${tag} gender picks the gift on screen: the same ticks give a woman, a man and "prefer not to say" different ideas`, async () => {
    // A phone with nothing saved: the players above skipped the card, which counts as asked.
    await P(page, () => localStorage.clear()); await page.goto(`${base}/pair/?lang=${lang}`); await on('menu');
    await P(page, () => window.pairCheck.begin(0, 9, 'turns')); await on('pass'); await playTo(s => s.screen === 'end');
    const lines = [];
    for (const n of [0, 1, 3]) {
      await page.click('#fillRow'); await on('about');
      if (!lines.length) await page.locator('#tags .chip').nth(3).click();
      await page.locator('#genders .chip').nth(n).click();
      if (n === 1) await view('about-gender');
      await page.click('#aboutSave'); await on('end');
      await page.click('#sheetLater');
      for (let k = 0; k < 3; k++) {
        await until(page, () => ['about', 'look'].includes(window.pairState().screen), 'about or look');
        if ((await state(page)).screen === 'look') break;
        await page.click('#aboutSkip'); await page.waitForTimeout(100);
      }
      const all = [];
      for (let k = 0; k < 2; k++) { await on('look'); await page.click('#lookGo'); await on('sheet'); all.push(...await P(page, () => [...document.querySelectorAll('#ideas li')].filter(li => li.getBoundingClientRect().height > 0).map(li => li.querySelector('b')?.textContent))); if (!k && n === 1) await view('sheet-gender'); await page.click('#sheetNext'); }
      await on('end'); lines.push(all);
    }
    const want = ['f.f.cooks', 'f.m.cooks', 'f.cooks'].map(id => source(id).ideas[lang][0]);
    await P(page, () => window.pairCheck.begin(0, 10, 'turns')); await on('pass'); await playTo(s => s.screen === 'reveal'); // a run that starts with the form filled in
    await page.click('#pause'); await until(page, () => window.pairState().paused, 'paused'); await page.click('#toMenu'); await on('menu');
    lines.forEach((all, i) => assert.deepEqual(want.filter(w => all.includes(w)), [want[i]], `sheet ${i}: ${all.join(' | ')}`));
  });

  await ok(`${tag} the lab records carry no input: a finished game, a sheet, a second run, and not one tap, key, resize or focus in a trace`, async () => {
    await waitForRuns(X.lab, 'pair', 4);
    const told = JSON.stringify(X.lab.sent.filter(r => r.game === 'pair'));
    assert.doesNotMatch(told, /"(about|age|gender|tags|details)":/, 'the About you form reached the lab');
    const traces = X.lab.sent.filter(r => r.game === 'pair' && Array.isArray(r.data?.trace)), items = traces.flatMap(r => r.data.trace);
    assert.ok(X.lab.sent.filter(r => r.game === 'pair' && r.kind === 'run').length >= 2, `only ${X.lab.sent.length} records reached the lab`);
    assert.ok(traces.length >= 2, 'no record with a trace was looked at');
    const input = items.filter(x => Array.isArray(x) && INPUT.has(x[1]));
    assert.equal(input.length, 0, `${input.length} input items in the trace (${[...new Set(input.map(x => x[1]))].join(', ')})`);
  });

  await ok(`${tag} the scale stays in order and the result is accessible only after the reveal`, async () => {
    for (const id of ['temp', 'spicy']) {
      const [cards, opts] = await P(page, id => { pairCheck.question(id); return [pairCheck.cards(), pairCheck.opts()]; }, id);
      assert.deepEqual(cards, opts, id);
    }
    // Inspect in the same task as the render, before even the quick timer can fire.
    const hiddenMarks = start => {
      if (start) pairCheck.question('temp', 'reveal');
      return [...document.querySelectorAll('#reveal .mark')].map(el => !!el.closest('[aria-hidden="true"]'));
    };
    assert.deepEqual(await P(page, hiddenMarks, true), [true, true]);
    await until(page, () => !document.getElementById('next').disabled, 'temperature verdict');
    assert.deepEqual(await P(page, hiddenMarks, false), [false, false]);
    assert.ok(await text(page, '#say'));
    await tap('advance past the temperature verdict', '#next'); await on('pass');
    assert.equal(await text(page, '#say'), '');
  });

  await ok(`${tag} switch to Less passing after question one and turn off labels from Pause`, async () => {
    await tap('switch to Less passing on question two', '#flowGo');
    assert.equal(await P(page, () => pairState().flow), 'batch');
    assert.match(await text(page, '#passTitle'), /7/);
    await tap('pause at the batch hand-over', '#pause');
    await tap('turn off result labels', '#pauseOpts [data-setting="labels"] [data-value="off"]');
    await tap('resume the batch hand-over', '#resume');
    await P(page, () => pairCheck.end()); await on('end');
    assert.equal(await seen(page, '#endFun'), false);
    assert.ok(await seen(page, '#endEach'));
    await tap('show the picks without personality labels', '#learnedGo'); await on('learned');
    assert.equal(await seen(page, '#styleLines'), false);
    assert.ok(await seen(page, '#sameList'));
    assert.doesNotMatch(await text(page, '#sameList'), /Opposites|Zıt kutuplar/);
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
