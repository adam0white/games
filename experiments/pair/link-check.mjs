// Two phones at one table: PLAYWRIGHT=<dir with playwright> node experiments/pair/link-check.mjs
// One Chromium, two contexts (two phones that share nothing): a Pixel 7 in English and a 320x568 phone in Turkish. Their
// sockets go to the real table (workers/lab-ai Table class and handleTable, with stand-ins for the platform and its
// storage) through Playwright's WebSocket routing, with a delay each way, as experiments/small/pitch/link-check.mjs does.
// Local: no deployed server is touched; the club server is mocked. Covers: an old save on phone A (names carried over),
// A (which has never seen a sheet) ticking "keep the gift ideas for me" beside the code it made, B opening the link on a
// fresh phone (invited: Join the one main button, no Make button, one tap), a third phone at a code nobody is at, the same check pictures on both, colours,
// a whole game where each phone answers both rows on one screen and A always submits first while B's socket is watched
// (nothing of A's answer reaches B before B has locked its own), a nudge and an emoji, one stop vote (no stop), a reload
// of A mid-question, keep going (both), other games a little stronger each set, "argue it out" on both phones (the one
// who gives way wins), the same end on both, the hidden gift guide (A gets a sheet, B never does), A's details reaching
// B, "Play with ... again" after both reload, stop early (both), a club made on one phone and joined on the other, Play
// again, and A going to Paper Pitch with B following to the same pitch table. The screen rule (screen-rule.js) is read on
// the live page at every screenshot. Screenshots go to $SHOTS.
import assert from 'node:assert/strict';
import { SHOTS, base, server, chromium, devices, P, shot as plainShot, until, phone, CLUB } from './check-harness.mjs';
// Every screenshot also reads the screen rule on the live page (one main action, three actions, three quiet controls).
const views = [];
const audit = page => P(page, async () => (await import('/pair/screen-rule.js')).audit());
async function shot(page, name) { await plainShot(page, name); if (!name.includes('pitch') && !name.startsWith('fail')) views.push([name, await audit(page)]); }
const shown = (page, sel) => P(page, sel => { const el = document.querySelector(sel); return !!el && el.getClientRects().length > 0; }, sel);
// On the ask screen: tap option `k` (the bank's order) in the "you" row and option `m` in the "them" row, then Submit.
async function answer(page, k, m) {
  await until(page, () => pairState().screen === 'ask', 'the ask screen');
  const i = await P(page, () => pairState().i);
  const [n, o] = await P(page, ([k, m]) => { const opts = pairCheck.opts(), cards = pairCheck.cards(); return [cards.indexOf(opts[k]), cards.indexOf(opts[m])]; }, [k, m]);
  assert.ok(n >= 0 && o >= 0, 'the wanted cards are on screen');
  await page.locator(`#choices .choice[data-n="${n}"]`).click();
  await page.locator(`#guesses .choice[data-n="${o}"]`).click();
  await page.click('#submit');
  await until(page, i => pairState().screen !== 'ask' || pairState().i !== i, `submitted ${i}`, i);
}
// Round r: A picks r%4 for herself and guesses B right on even rounds; B picks (r+1)%4 and always guesses A right.
const A_SELF = r => r % 4, A_GUESS = r => (r % 2 ? r + 2 : r + 1) % 4, B_SELF = r => (r + 1) % 4, B_GUESS = r => r % 4;
const expected = n => n + Math.ceil(n / 2);
const wait = ms => new Promise(res => setTimeout(res, ms));

const results = [];
const ok = (name, fn) => fn().then(() => { results.push(['ok', name]); console.log(`ok   ${name}`); });
const browser = await chromium.launch();
const A = await phone(browser, 'A', devices['Pixel 7']), B = await phone(browser, 'B', { ...devices['Pixel 7'], viewport: { width: 320, height: 568 }, screen: { width: 320, height: 568 } });
const both = async (fn, what, arg) => { for (const X of [A, B]) await until(X.page, fn, `${X.name} ${what}`, arg); };
const tapBoth = async sel => { for (const X of [A, B]) await X.page.click(sel); };

// Rounds from..to-1 of the game on screen. hooks[r](phase) runs extra steps: 'a' after A submitted, 'pre' before A answers.
async function rounds(from, to, hooks = {}) {
  for (let r = from; r < to; r++) {
    await hooks[r]?.('pre');
    await answer(A.page, A_SELF(r), A_GUESS(r));
    await until(A.page, () => pairState().screen === 'wait' || pairState().screen === 'reveal', 'A locked in');
    await hooks[r]?.('a');
    await wait(300); // A's lock is surely at the table and on its way to B
    await answer(B.page, B_SELF(r), B_GUESS(r));
    await both(r => pairState().screen === 'reveal' && pairState().i === r, `reveal ${r}`, r);
    await hooks[r]?.('reveal');
    for (const X of [A, B]) { await until(X.page, () => !document.getElementById('next').disabled, `${X.name} next ${r}`); await X.page.click('#next'); }
  }
}
// Both ask to stop: A first; B is told, opens it from the notice and agrees. Both land on the end.
async function stopBoth() {
  await both(() => pairState().screen === 'ask', 'on a question before the stop');
  await A.page.click('#ask .stopGo'); await A.page.click('#stopA');
  await until(B.page, () => pairState().link.votes[0].stop === 1 && !document.getElementById('noticeGo').hidden, 'B told A wants to stop');
  await B.page.click('#noticeGo'); await until(B.page, () => pairState().screen === 'stop', 'B on the stop card');
  await B.page.click('#stopA');
  await both(() => pairState().screen === 'end' && pairState().stopped === true, 'at the end after both stopped');
}

// From the end card through "what we learned" (skipping about-you and the sheet) to the end buttons.
async function toButtons(X) {
  for (let k = 0; k < 8; k++) {
    const st = await P(X.page, () => ({ s: pairState().screen, again: !document.getElementById('endButtons').hidden }));
    if (st.s === 'end' && st.again) return;
    const sel = st.s === 'end' ? '#learnedGo' : { learned: '#learnedNext', about: '#aboutSkip', teaser: '#sheetSkip' }[st.s];
    assert.ok(sel, `${X.name} on ${st.s}`);
    await X.page.click(sel); await X.page.waitForTimeout(150);
  }
  throw new Error(`${X.name} never reached the end buttons`);
}

let exit = 0, pairTable = null;
try {
  // A has played on one phone before this version: only pair:prefs with the two names. A has never seen a gift sheet:
  // "keep the gift ideas for me" is offered all the same (round 5), beside the code A makes.
  await A.page.goto(`${base}/pair/?lang=en`);
  await P(A.page, () => { localStorage.clear(); localStorage.setItem('pair:prefs', JSON.stringify({ v: 1, sound: false, games: 2, names: ['Ada', 'Bo'] })); });
  await A.page.reload();
  await ok('an old save: the two names carry over to one-phone play and A\'s own name', async () => {
    const s = await P(A.page, () => ({ me: JSON.parse(localStorage.getItem('pair:me:v1')), name0: document.getElementById('name0').value, prefs: JSON.parse(localStorage.getItem('pair:prefs')) }));
    assert.equal(s.me.name, 'Ada'); assert.equal(s.name0, 'Ada'); assert.equal(s.prefs.games, 2);
  });

  // A makes a table, picks teal and keeps the gift ideas for herself.
  await shot(A.page, 'a-menu-en');
  await A.page.click('#two');
  await ok('A has a name: the two-phone screen opens on step 2, make or join, with Make the one main button', async () => {
    assert.match(await A.page.textContent('#linkStep'), /2/);
    assert.deepEqual(await P(A.page, () => [...document.querySelectorAll('#link button.main')].filter(b => b.getClientRects().length).map(b => b.id)), ['make']);
  });
  await shot(A.page, 'a-way-en');
  await A.page.click('#whoEdit');
  await A.page.locator('#swMe .swatch').nth(1).click();
  await shot(A.page, 'a-who-en');
  await A.page.click('#whoNext');
  await A.page.click('#make');
  await until(A.page, () => /^[A-Z]{4}$/.test(document.getElementById('codeShown').textContent) && document.getElementById('codeShown').getClientRects().length > 0, 'a code');
  await ok('the hide tick is beside the code on a phone that has never seen a sheet, with one line of help', async () => {
    assert.equal(await P(A.page, () => localStorage.getItem('pair:hide:v1')), null);
    assert.ok(await shown(A.page, '#hideTick'));
    assert.ok((await A.page.textContent('#hideBox')).trim().length > 20);
  });
  await ok('the maker sees the code and that it waits for the other phone to open the link', async () => assert.match(await A.page.textContent('#shareWait'), /Waiting for the other phone/));
  await A.page.click('#hideTick');
  const code = await P(A.page, () => document.getElementById('codeShown').textContent);
  await A.page.click('#shareGo');
  const link = await P(A.page, () => window.__sharedLink?.url ?? '');
  assert.ok(link.includes(`room=${code}`), `shared link ${link}`);
  await shot(A.page, 'a-code-hide-en');

  // B has never opened the page: from the link, B gives a name and also picks teal, then joins.
  await B.page.goto(`${base}/pair/?room=${code}&lang=tr`);
  await until(B.page, c => pairState().screen === 'link' && document.getElementById('code').value === c, 'B on the invited screen with the code', code);
  await ok('a fresh phone opening the link is invited: a name is filled in, Join is the only main button, there is no Make button, and it has not joined yet', async () => {
    const b = await P(B.page, () => ({ mains: [...document.querySelectorAll('#link button.main')].filter(x => x.getClientRects().length).map(x => x.id), name: document.getElementById('myName').value, link: pairState().link?.status ?? 'off' }));
    assert.deepEqual(b.mains, ['joinGo']); assert.ok(b.name.length > 0); assert.equal(b.link, 'off');
    assert.equal(await shown(B.page, '#make'), false); assert.equal(await shown(B.page, '#code'), false);
  });
  await shot(B.page, 'b-invited-tr-320');
  await B.page.fill('#myName', 'Bo');
  await B.page.locator('#swMe .swatch').nth(1).click();
  await ok('the hide tick is only on the phone that made the code', async () => assert.equal(await shown(B.page, '#hideTick'), false));
  await B.page.click('#joinGo'); // the one tap
  await both(() => document.getElementById('startGo').getClientRects().length > 0, 'sees the check pictures');
  await ok('the tick stays with the maker until Start (it rides in the profile Start sends), and never shows on the joiner', async () => {
    assert.equal(await shown(A.page, '#hideTick'), true); assert.equal(await P(A.page, () => document.getElementById('hideTick').checked), true);
    assert.equal(await shown(B.page, '#hideTick'), false);
  });
  await shot(A.page, 'a-check-en'); await shot(B.page, 'b-check-tr-320');
  // A third phone with a code nobody is at (an old or mistyped link): after Join it says so, offers one next step, and
  // never shows the Make button or "your code".
  await ok('a code nobody is at: the reason in plain words, one next step, no Make button', async () => {
    const C = await phone(browser, 'C', devices['Pixel 7']);
    await C.page.goto(`${base}/pair/?room=QQZZ&lang=en`);
    await until(C.page, () => pairState().screen === 'link' && document.getElementById('joinGo').getClientRects().length > 0, 'C invited');
    await C.page.click('#joinGo');
    await until(C.page, () => /Nobody else is at this code/.test(document.getElementById('linkStatus').textContent) && document.getElementById('linkStatus').getClientRects().length > 0, 'C told nobody is there');
    assert.equal(await shown(C.page, '#linkOwn'), true); assert.equal(await shown(C.page, '#make'), false); assert.equal(await shown(C.page, '#codeShown'), false);
    await shot(C.page, 'c-dead-en');
    assert.deepEqual(C.errors, []);
    await C.page.context().close();
  });
  await ok('pairing: both phones show the same two check pictures', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => document.getElementById('checkIcons').innerHTML)));
    assert.ok(a.includes('<svg') && a === b);
  });
  await tapBoth('#startGo');
  await both(() => pairState().screen === 'ask' && pairState().phase === 'answer', 'in the game');
  await ok('colours: both picked teal; on both phones A is teal and B is the next free colour, and each phone is tinted its own player\'s colour with the name shown', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => ({ c: pairState().colours, n: pairState().names, tint: pairState().tint, whose: document.getElementById('whoseName').textContent, band: getComputedStyle(document.getElementById('whose')).display }))));
    assert.deepEqual(a.c, ['teal', 'violet']); assert.deepEqual(b.c, a.c);
    assert.deepEqual(a.n, ['Ada', 'Bo']); assert.deepEqual(b.n, a.n);
    assert.equal(a.whose, 'Ada'); assert.equal(b.whose, 'Bo'); assert.notEqual(a.band, 'none');
    assert.ok(a.tint && b.tint && a.tint !== b.tint, `${a.tint} ${b.tint}`);
  });
  await ok('the ask screen: both rows, "none" and "something else" last, Submit only after a pick in each row', async () => {
    for (const X of [A, B]) {
      const s = await P(X.page, () => ({ you: document.querySelectorAll('#choices .choice').length, them: document.querySelectorAll('#guesses .choice').length, last: pairCheck.cards().slice(-2), sub: document.getElementById('submit').disabled }));
      assert.ok(s.you >= 4 && s.you === s.them, JSON.stringify(s)); assert.equal(s.sub, true);
      assert.ok(s.last.every(id => /none|other/.test(id)), `last cards ${s.last}`);
    }
  });
  await shot(A.page, 'a-ask-en'); await shot(B.page, 'b-ask-tr-320');
  const qs = await P(A.page, () => pairState().qs);
  await ok('both phones drew the same questions', async () => assert.deepEqual(await P(B.page, () => pairState().qs), qs));

  let emoji = '';
  await rounds(0, qs.length, {
    0: async at => { if (at === 'a') await shot(A.page, 'a-wait-en'); if (at === 'reveal') { await wait(1200); await shot(A.page, 'a-reveal-en'); await shot(B.page, 'b-reveal-tr-320'); } },
    // While A waits: a nudge, then an emoji, each shown on B's phone.
    1: async at => {
      if (at !== 'a') return;
      await A.page.click('#nudgeGo');
      await until(B.page, () => /Ada/.test(pairState().notice), 'B told of the nudge');
      emoji = await A.page.locator('#emojiBar .emoji').nth(2).textContent();
      await A.page.locator('#emojiBar .emoji').nth(2).click();
      await until(B.page, e => pairState().notice.includes(e), 'B got the emoji', emoji);
      await shot(B.page, 'b-emoji-tr-320');
    },
    // A asks to stop, alone: B is told, nothing stops; A takes it back.
    2: async at => {
      if (at !== 'pre') return;
      await A.page.click('#ask .stopGo'); await A.page.click('#stopA');
      await until(B.page, () => pairState().link.votes[0].stop === 1 && pairState().notice !== '', 'B told A wants to stop');
      await shot(B.page, 'b-stop-asked-tr-320');
      await A.page.waitForTimeout(500);
      await ok('stop early needs both: one vote stops nothing on either phone', async () => { for (const X of [A, B]) assert.equal(await P(X.page, () => pairState().stopped), false); });
      await A.page.click('#stopBack');
      await until(B.page, () => pairState().link.votes[0].stop === 0, 'B sees the vote taken back');
    },
    // A reloads while waiting for B: A comes back to the same table, the same question, still locked in.
    3: async at => { if (at === 'a') { await A.page.reload(); await until(A.page, () => pairState().i === 3 && pairState().phase === 'wait', 'A back after reload'); } },
  });
  await ok('a nudge and an emoji from A reached B\'s phone', async () => assert.ok(emoji.length > 0));

  // The keep-going card, with other games: one line on B's phone (no game finished before), a pick on A's (two before).
  await both(() => pairState().screen === 'more', 'on the keep-going card');
  await both(() => pairState().promo.shown.length > 0, 'other games drawn');
  await ok('other games, by how much each phone has played: B sees a line, A a pick', async () => {
    assert.equal(await P(B.page, () => pairState().promo.step), 'line');
    assert.equal(await P(A.page, () => pairState().promo.step), 'pick');
  });
  await shot(A.page, 'a-more-en'); await shot(B.page, 'b-more-tr-320');

  // Argue it out, on both phones: A pushes, B pushes a little then gives way. B wins.
  await tapBoth('#argueOffer');
  await both(() => pairState().screen === 'argue' && pairState().argue.phase === 'intro', 'on the argue card');
  await ok('argue: both phones drew the same variant', async () => assert.equal(await P(A.page, () => pairState().argue.v), await P(B.page, () => pairState().argue.v)));
  await shot(B.page, 'b-argue-intro-tr-320');
  await tapBoth('#argueStart');
  await both(() => pairState().argue.phase === 'live', 'argue live', undefined);
  for (let k = 0; k < 15; k++) await A.page.click('#push0');
  for (let k = 0; k < 3; k++) await B.page.click('#push1');
  await B.page.click('#give1');
  await shot(A.page, 'a-argue-live-en');
  await both(() => pairState().argue.phase === 'done', 'argue revealed', undefined);
  await ok('argue: the same reveal on both phones, and the one who pushed more loses', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => pairState().argue.result)));
    assert.deepEqual(a, b); assert.equal(a.loud, 0); assert.deepEqual(a.win, [false, true]); assert.equal(a.kind, 'one');
  });
  await shot(A.page, 'a-argue-end-en'); await shot(B.page, 'b-argue-end-tr-320');
  await tapBoth('#argueBack');
  await both(() => pairState().screen === 'more', 'back on the keep-going card');

  // Keep going: both tap it, four more questions.
  await A.page.click('#moreGo');
  await until(A.page, () => document.getElementById('moreGo').disabled, 'A waits for B to keep going');
  await B.page.click('#moreGo');
  await both(n => pairState().screen === 'ask' && pairState().qs.length > n && pairState().i === n, 'on the first extra question', qs.length);
  const qs2 = await P(A.page, () => pairState().qs);
  await ok('keep going: the same extra questions on both phones', async () => assert.deepEqual(await P(B.page, () => pairState().qs), qs2));
  await rounds(qs.length, qs2.length);
  await both(() => pairState().screen === 'more', 'on the keep-going card again');
  await both(() => pairState().promo.shown.length > 0, 'other games drawn again');
  await ok('other games a little stronger each set: B now sees a card', async () => assert.equal(await P(B.page, () => pairState().promo.step), 'card'));
  // One "See how we did" ends the game for both (the other phone follows by itself).
  await A.page.click('#finishGo');
  await both(() => pairState().screen === 'end', 'at the end');
  await ok('peek: nothing B\'s socket got before B locked a question carries A\'s open for it; A\'s lock did arrive first', async () => {
    const moves = []; // [direction, seat, kind, round]
    for (const [dir, text] of B.net.wire) {
      const q = JSON.parse(text);
      if (dir === 'sent' && q.t === 'm') moves.push(['sent', 1, q.m[0], q.m[1]]);
      if (dir === 'got' && q.t === 'm') moves.push(['got', q.s, q.m[0], q.m[1]]);
      if (dir === 'got' && q.t === 'you') for (const m of q.log) moves.push(['got', m[0], m[1], m[2]]);
    }
    for (let r = 0; r < qs2.length; r++) {
      const myLock = moves.findIndex(m => m[0] === 'sent' && m[2] === 3 && m[3] === r);
      assert.ok(myLock >= 0, `B never locked ${r}`);
      const early = moves.slice(0, myLock).filter(m => m[0] === 'got' && m[1] !== 1 && m[2] === 4 && m[3] === r);
      assert.deepEqual(early, [], `A's open for ${r} reached B before B locked`);
      assert.ok(moves.slice(0, myLock).some(m => m[0] === 'got' && m[1] !== 1 && m[2] === 3 && m[3] === r), `A's lock for ${r} had not reached B: the order was not tested`);
    }
  });
  await ok('the same end on both phones', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => pairState().result)));
    assert.equal(a.score, expected(qs2.length)); assert.deepEqual(b, a);
  });
  await ok('the end screen links other games for two, with a pick for the pair', async () => {
    for (const X of [A, B]) await until(X.page, () => document.querySelectorAll('#gamesBox a').length >= 3, `${X.name} games links`);
  });
  await shot(A.page, 'a-end-en'); await shot(B.page, 'b-end-tr-320');

  // A goes on: what we found out, the few facts about herself, then her sheet about B. B: the plain game, no sheet.
  await A.page.click('#learnedGo'); await until(A.page, () => pairState().screen === 'learned', 'learned');
  await shot(A.page, 'a-learned-en');
  await A.page.click('#learnedNext'); await until(A.page, () => pairState().screen === 'about', 'about');
  await A.page.locator('#ages .chip').nth(2).click(); await A.page.locator('#tags .chip').nth(3).click();
  await A.page.click('#aboutSave'); await until(A.page, () => pairState().screen === 'teaser', 'teaser');
  await A.page.click('#sheetGo'); await until(A.page, () => pairState().screen === 'sheet', 'sheet');
  await shot(A.page, 'a-sheet-en');
  await ok('A\'s details reach B (sealed), and B keeps them with the pair', async () => {
    await until(B.page, () => (JSON.parse(localStorage.getItem('pair:pairs:v1'))?.pairs[0]?.details?.tags ?? []).includes('cooks'), 'B has A\'s details');
  });
  const bScreens = [];
  await B.page.exposeFunction('__seen', s => bScreens.push(s));
  await P(B.page, () => { const o = new MutationObserver(() => window.__seen(pairState().screen)); for (const el of document.querySelectorAll('.screen')) o.observe(el, { attributes: true }); });
  await B.page.click('#learnedGo'); await B.page.click('#learnedNext');
  await until(B.page, () => pairState().screen === 'about', 'B about');
  await shot(B.page, 'b-about-tr-320');
  await B.page.click('#aboutSkip');
  await until(B.page, () => pairState().screen === 'end', 'B back at the end, with no teaser');
  await ok('hidden gift guide: A has a sheet with ideas; B\'s phone never offers, builds or shows one', async () => {
    assert.ok(await P(A.page, () => pairState().sheetShown && document.querySelectorAll('#ideas li b').length >= 3));
    const b = await P(B.page, () => ({ shown: pairState().sheetShown, ideas: document.querySelectorAll('#ideas li').length, later: document.getElementById('sheetLater').hidden, notes: pairState().notes }));
    assert.deepEqual(b, { shown: false, ideas: 0, later: true, notes: 0 });
    assert.ok(!bScreens.some(s => ['teaser', 'look', 'sheet'].includes(s)), `B saw ${bScreens}`);
  });
  await shot(B.page, 'b-end-after-tr-320');
  await ok('the end at 320x568: Play again and Menu can be reached under the nudge bar (scrolled into view, nothing covers them)', async () => {
    for (const id of ['again', 'endMenu']) {
      const top = await P(B.page, id => { const el = document.getElementById(id); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return at === el || el.contains(at) ? '' : `${at?.id || at?.className || at?.localName} is over #${id}`; }, id);
      assert.equal(top, '');
    }
    await plainShot(B.page, 'b-end-bottom-tr-320');
  });

  // Both leave, reload, and play again by one tap.
  await A.page.click('#sheetNext'); await until(A.page, () => pairState().screen === 'end', 'A end');
  for (const X of [A, B]) { await X.page.click('#endMenu'); await until(X.page, () => pairState().screen === 'menu' && !location.search.includes('room='), `${X.name} menu`); await X.page.reload(); }
  await ok('remembered pairs survive a reload: each menu offers "Play with <name> again"', async () => {
    assert.match(await P(A.page, () => document.querySelector('#pairsMenu button')?.textContent ?? ''), /Bo/);
    assert.match(await P(B.page, () => document.querySelector('#pairsMenu button')?.textContent ?? ''), /Ada/);
  });
  await shot(A.page, 'a-menu-pairs-en');
  await tapBoth('#pairsMenu button');
  await both(() => pairState().screen === 'ask' && pairState().phase === 'answer', 'back in a game');
  await ok('playing again: same pair id, the pair\'s own table, no check pictures, straight into the game', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => pairState().link)));
    assert.equal(a.mode, 'pair'); assert.equal(a.pair, b.pair); assert.notEqual(a.code, code); assert.equal(a.code, b.code);
    pairTable = a;
  });
  const fresh = async (game, what) => {
    await both(() => pairState().screen === 'ask' && pairState().phase === 'answer' && pairState().i === 0, what);
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => ({ game: pairState().link.game, qs: pairState().qs, code: pairState().link.code }))));
    assert.ok(a.game > game, `${what}: game ${a.game} after ${game}`); assert.deepEqual(b, a);
    return a;
  };
  let now = await P(A.page, () => ({ game: pairState().link.game }));
  // The second game together: two questions, then both stop.
  await rounds(0, 2);
  await stopBoth();
  await ok('stop early, both agreed: the game ends on both phones after the questions both answered', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => ({ r: pairState().result, n: pairState().qs.length }))));
    assert.equal(a.n, 2); assert.deepEqual(b, a); assert.equal(a.r.score, expected(2));
  });
  await ok('the gift guide stays hidden from B in later games with the same partner', async () => assert.equal(await P(B.page, () => pairState().sheetShown), false));

  // A club: offered at the end of the second game together. A makes it; its code reaches B over the table; B joins.
  await both(() => !document.getElementById('clubBox').hidden && !document.getElementById('clubGo').hidden, 'offered a club');
  await shot(A.page, 'a-club-offer-en');
  await A.page.click('#clubGo');
  await until(A.page, () => !document.getElementById('clubOpen').hidden, 'A made the club');
  await until(B.page, () => document.getElementById('clubBox').dataset.act === 'join', 'B asked to join');
  await shot(B.page, 'b-club-join-tr-320');
  await B.page.click('#clubGo');
  await until(B.page, () => !document.getElementById('clubOpen').hidden, 'B joined the club');
  await ok('club (server mocked): made on A with a name of animals only, joined on B by the code A sent, both open /today/?club=CODE', async () => {
    assert.equal(A.club[0]?.path, 'new'); assert.ok(!/Ada|Bo\b/.test(A.club[0].body.name), A.club[0].body.name);
    assert.equal(B.club[0]?.path, CLUB);
    for (const X of [A, B]) assert.match(await P(X.page, () => document.getElementById('clubOpen').href), new RegExp(`/today/\\?club=${CLUB}`));
    const all = [...A.net.wire, ...B.net.wire].map(w => w[1]).join('\n');
    assert.ok(!all.includes(CLUB), 'the club code went over the table in the clear');
  });
  await shot(B.page, 'b-club-done-tr-320');

  // Play again on the pair's own table: A taps Play again first and waits, then B. One question, then both stop.
  await toButtons(A);
  await A.page.click('#again');
  await until(A.page, () => pairState().screen === 'link', 'A waits for B');
  await A.page.waitForTimeout(1500);
  await ok('Play again: while A waits for B\'s tap, the screen says so', async () => assert.match(await P(A.page, () => document.getElementById('linkStatus').textContent), /Bo/));
  await toButtons(B); await B.page.click('#again');
  now = await fresh(now.game, 'a new game after Play again');
  await rounds(0, 1);
  await stopBoth();

  // A goes to Paper Pitch from the end screen; B is told and follows; both land at one pitch table.
  await A.page.locator('#gamesBox a[href*="/small/pitch/"]').first().click();
  await until(B.page, () => !document.getElementById('noticeGo').hidden && /Ada/.test(pairState().notice), 'B told A went to another game');
  await shot(B.page, 'b-follow-tr-320');
  await B.page.click('#noticeGo');
  for (const X of [A, B]) await X.page.waitForURL(/\/small\/pitch\/\?/, { timeout: 15000 });
  const rooms = [A, B].map(X => new URL(X.page.url()).searchParams.get('room'));
  await ok('follow: both phones opened Paper Pitch with the same fresh room code', async () => { assert.match(rooms[0], /^[A-Z]{4}$/); assert.equal(rooms[1], rooms[0]); assert.notEqual(rooms[0], code); });
  await both(() => window.__pitch?.room?.status === 'live' && document.querySelectorAll('#score .seat-light.on').length === 2, 'seated at the pitch table', undefined);
  await ok('follow: both are seated at one Paper Pitch table', async () => {
    const seats = await Promise.all([A, B].map(X => P(X.page, () => window.__pitch.room.seat)));
    assert.deepEqual(seats.slice().sort(), [0, 1]);
  });
  await shot(A.page, 'a-pitch-en'); await shot(B.page, 'b-pitch-tr-320');

  await ok('the lab got rounds, argue, promo, club and stop records, and no name or free text', async () => {
    await wait(1500);
    const sent = JSON.stringify([...A.lab.sent, ...B.lab.sent]);
    for (const w of ['"round"', '"argue"', '"promo"', '"club"', '"stop"', '"poke"']) assert.ok(sent.includes(w), `no ${w} in the lab records`);
    for (const w of ['Ada', '"Bo"', 'teal', 'violet', CLUB, pairTable.pair, `"${code}"`, `room=${code}`, `"${pairTable.code}"`, `room=${pairTable.code}`, `"${rooms[0]}"`]) assert.ok(!sent.includes(w), `${w} in the lab records`);
  });
  await ok('the server never got a name, colour or detail: no frame from either phone holds one in the clear', async () => {
    const all = [...A.net.wire, ...B.net.wire].map(w => w[1]).join('\n');
    for (const w of ['Ada', '"Bo"', 'teal', 'violet', 'cooks']) assert.ok(!all.includes(w), w);
  });
  await ok(`the screen rule held on every screen looked at (${views.length} views)`, async () => {
    const bad = views.filter(([, a]) => a.why).map(([name, a]) => `${name} (${a.screen}${a.step ? '/' + a.step : ''}): ${a.why}`);
    assert.deepEqual(bad, []); assert.ok(views.length >= 30, `only ${views.length} views`);
  });
  await ok('no page errors on either phone', async () => { assert.deepEqual([...A.errors, ...B.errors], []); });
} catch (e) {
  exit = 1; console.log(`FAIL ${e.message.split('\n')[0]}`);
  for (const X of [A, B]) await shot(X.page, `fail-${X.name}`).catch(() => {});
  console.log('errors', JSON.stringify([...A.errors, ...B.errors]).slice(0, 800));
} finally {
  await browser.close(); server.close();
}
console.log(`\n${results.length} passed${exit ? ', 1 failed' : ''} (local: the real Table class in this process, no deployed server; the club server mocked). Shots: ${SHOTS}`);
process.exit(exit);
