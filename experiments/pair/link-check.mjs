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
// Round 6 adds: the status strip on both phones (answering, locked in, on a fun question, away, paused), the just-for-fun
// panel inside the wait screen (it closes itself, and the lab hears the pick), an answer submitted and then paused at
// once (the other phone goes on), a page on the wire before this one (told to reload), argue it out in step (one phone
// alone starts nothing, "never mind", both live within half a second, a held button, the other side's count moving
// live), the end hub with its round trips, either player filling in the other's details (hub and wait screen), a
// question coming back in the second game together, and argue inside the end hub.
// Known bad, each must fail: MUTATE=pausehold | solostart | latestart | nohold | funsilent
// OLD=<folder holding pair/ and kit/ of an older commit>: the old page is that export instead of this page on wire 2.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SHOTS, base, server, chromium, devices, P, shot as plainShot, until, phone, setRewrite, CLUB } from './check-harness.mjs';
import * as net from './net.js';
const BAD = {
  pausehold: ['/pair/main.js', "if (paused && mode !== 'two') { held = commit; return; }", 'if (paused) { held = commit; return; }'],
  solostart: ['/pair/main.js', "link.argIn(a.n); argueDraw(); fx('argueIn', voice.button, null);", "link.argIn(a.n); argueGo(a.n); fx('argueIn', voice.button, null);"],
  latestart: ['/pair/main.js', "a.phase = 'count'; a.count = 3; a.c0 = performance.now();", "a.phase = 'count'; a.count = 3; a.c0 = performance.now() + (seat ? 1500 : 0);"],
  nohold: ['/pair/main.js', 'if (a.down[s] && now - a.heldAt[s] >= HOLD_MS)', 'if (false)'],
  funsilent: ['/pair/main.js', "event('fun', funLab(", "(() => 0)('fun', funLab("],
};
const mutate = process.env.MUTATE ?? '';
if (mutate) {
  const bad = BAD[mutate]; if (!bad) { console.error(`unknown mutation ${mutate}`); process.exit(2); }
  setRewrite((path, body) => { if (path !== bad[0]) return body; const text = String(body); assert.ok(text.includes(bad[1]), `the mutation ${mutate} no longer applies`); return text.replace(bad[1], bad[2]); });
}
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
    if (await hooks[r]?.('pre') !== 'answered') {
      await answer(A.page, A_SELF(r), A_GUESS(r));
      await until(A.page, () => pairState().screen === 'wait' || pairState().screen === 'reveal', 'A locked in');
    }
    await hooks[r]?.('a');
    await wait(600); // A's lock is surely at the table and on its way to B (it may wait one round trip behind a status move)
    if (!(await P(B.page, r => pairState().i === r && pairState().screen === 'reveal', r))) await answer(B.page, B_SELF(r), B_GUESS(r));
    await both(r => pairState().screen === 'reveal' && pairState().i === r, `reveal ${r}`, r);
    await hooks[r]?.('reveal');
    for (const X of [A, B]) { await until(X.page, () => !document.getElementById('next').disabled, `${X.name} next ${r}`); await X.page.click('#next'); }
  }
}
// Both ask to stop: A first; B is told, opens it from the notice and agrees. Both land on the end.
async function stopBoth() {
  await both(() => ['ask', 'more'].includes(pairState().screen), 'past the last answer');
  // The question that came back can be the eighth: then the two keep going first, so there is a question to stop on.
  if (await P(A.page, () => pairState().screen === 'more')) await tapBoth('#moreGo');
  await both(() => pairState().screen === 'ask', 'on a question before the stop');
  await A.page.click('#ask .stopGo'); await A.page.click('#stopA');
  await until(B.page, () => pairState().link.votes[0].stop === 1 && !document.getElementById('noticeGo').hidden, 'B told A wants to stop');
  await B.page.click('#noticeGo'); await until(B.page, () => pairState().screen === 'stop', 'B on the stop card');
  await B.page.click('#stopA');
  await both(() => pairState().screen === 'end' && pairState().stopped === true, 'at the end after both stopped');
}

// Back on the end hub (round 6: every side trip returns to it, and Play again is always on it).
async function toButtons(X) {
  await until(X.page, () => pairState().screen === 'end' && !pairState().argue && document.getElementById('again').getClientRects().length > 0, `${X.name} on the end hub`);
}
// Argue it out on two phones, from `sel` on A: A asks, B says "I'm in", both go live. Returns when both are live.
async function argueBoth(sel) {
  await A.page.click(sel); await until(A.page, () => pairState().argue?.phase === 'intro' && pairState().argue.shown, 'A on the argue card');
  await A.page.click('#argueStart');
  await until(B.page, () => pairState().argue?.phase === 'invited' && pairState().argue.shown, 'B sees the invitation at once');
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
  // A phone still on the page from before this round (wire 2) opens a link made by this page (wire 3): the table tells
  // it to reload, with one button that does. By default the old page is this page with the old wire number; with OLD
  // it is a real export of an older commit.
  await ok(`an older page meets this one${process.env.OLD ? ' (a real export of an older commit)' : ''}: it is told the other phone runs another version, and offered Reload`, async () => {
    const D = await phone(browser, 'D', devices['Pixel 7']), E = await phone(browser, 'E', devices['Pixel 7']);
    const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml' };
    if (process.env.OLD) await E.context.route(u => u.href.startsWith(base) && /^\/(pair|kit)\//.test(u.pathname) && !u.pathname.includes('lab-api'), async route => {
      const u = new URL(route.request().url()), file = join(process.env.OLD, u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname);
      try { await route.fulfill({ status: 200, contentType: types[file.split('.').pop()] ?? 'application/octet-stream', body: await readFile(file) }); } catch { await route.fulfill({ status: 404, body: '' }); }
    });
    else await E.context.route('**/pair/link.js', async route => { const text = await readFile(new URL('./link.js', import.meta.url), 'utf8'); assert.ok(text.includes('export const WIRE = 3;')); await route.fulfill({ status: 200, contentType: 'text/javascript', body: text.replace('export const WIRE = 3;', 'export const WIRE = 2;') }); });
    await D.page.goto(`${base}/pair/?lang=en`); await D.page.click('#two');
    if (await shown(D.page, '#whoNext')) await D.page.click('#whoNext');
    await D.page.click('#make');
    await until(D.page, () => /^[A-Z]{4}$/.test(document.getElementById('codeShown').textContent) && document.getElementById('codeShown').getClientRects().length > 0, 'D has a code');
    const made = await P(D.page, () => document.getElementById('codeShown').textContent);
    await E.page.goto(`${base}/pair/?room=${made}&lang=en`);
    await until(E.page, () => document.getElementById('joinGo').getClientRects().length > 0, 'E invited');
    await E.page.click('#joinGo');
    await until(E.page, () => /another version/.test(document.getElementById('linkStatus').textContent) && document.getElementById('linkRetry').getClientRects().length > 0, 'E told to reload');
    assert.match(await E.page.textContent('#linkRetry'), /Reload/);
    await shot(E.page, 'e-old-page-en');
    assert.equal(await P(D.page, () => pairState().link.status), 'live', 'the phone on this page was thrown off its own table');
    for (const X of [D, E]) await X.page.context().close();
  });
  await ok('pairing: both phones show the same two check pictures', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => document.getElementById('checkIcons').innerHTML)));
    assert.ok(a.includes('<svg') && a === b);
  });
  await tapBoth('#startGo');
  await both(() => pairState().screen === 'ask' && pairState().phase === 'answer', 'in the game');
  await ok('colours: both picked teal; on both phones A is teal and B is the next free colour, and each phone is tinted its own player\'s colour', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => ({ c: pairState().colours, n: pairState().names, tint: pairState().tint, whose: document.getElementById('whoseName').textContent, band: getComputedStyle(document.getElementById('whose')).display }))));
    assert.deepEqual(a.c, ['teal', 'violet']); assert.deepEqual(b.c, a.c);
    assert.deepEqual(a.n, ['Ada', 'Bo']); assert.deepEqual(b.n, a.n);
    assert.equal(a.whose, 'Ada'); assert.equal(b.whose, 'Bo'); assert.equal(a.band, 'none'); // round 6: the strip (the OTHER player) has the top of the screen on two phones
    assert.ok(a.tint && b.tint && a.tint !== b.tint, `${a.tint} ${b.tint}`);
  });
  await ok('the ask screen: both rows, five real choices and one "None of these" last (or five on a fixed question), Submit only after a pick in each row', async () => {
    for (const X of [A, B]) {
      const s = await P(X.page, () => ({ you: document.querySelectorAll('#choices .choice').length, them: document.querySelectorAll('#guesses .choice').length, cards: pairCheck.cards(), sub: document.getElementById('submit').disabled }));
      assert.ok(s.you >= 5 && s.you <= 6 && s.you === s.them, JSON.stringify(s)); assert.equal(s.sub, true);
      assert.ok(s.cards.filter(id => /\.(none|other)$/.test(id)).length <= 1 && !s.cards.some(id => /\.other$/.test(id)), `cards ${s.cards}`);
      if (s.you === 6) assert.match(s.cards.at(-1), /\.none$/);
    }
  });
  const stripOf = X => P(X.page, () => { const el = document.getElementById('strip'), r = el.getBoundingClientRect(); return { text: pairState().strip, their: pairState().their, top: Math.round(r.top), h: Math.round(r.height), wide: document.getElementById('stripText').scrollWidth <= document.getElementById('stripText').clientWidth + 1 && document.getElementById('stripText').scrollHeight <= document.getElementById('stripText').clientHeight + 1 }; });
  await ok('the status strip: on both phones, at the top of the play screen, it says the other player is answering', async () => {
    await both(() => pairState().their === 'answer', 'sees the other answering');
    const [a, b] = await Promise.all([A, B].map(stripOf));
    assert.match(a.text, /^Bo · answering/); assert.match(b.text, /^Ada · cevaplıyor/);
    for (const s of [a, b]) { assert.ok(s.top >= 0 && s.top < 80 && s.h > 0, JSON.stringify(s)); assert.ok(s.wide, `the strip's words are cut off: ${s.text}`); }
  });
  await shot(A.page, 'a-ask-en'); await shot(B.page, 'b-ask-tr-320');
  const qs = await P(A.page, () => pairState().qs);
  await ok('both phones drew the same questions', async () => assert.deepEqual(await P(B.page, () => pairState().qs), qs));

  let emoji = '';
  await rounds(0, qs.length, {
    0: async at => {
      if (at === 'a') {
        await shot(A.page, 'a-wait-en');
        await until(B.page, () => pairState().their === 'wait', 'B sees A locked in');
        await ok('the strip while one waits: B reads "locked in, waiting" with how far A is; A still reads "answering"', async () => {
          const b = await stripOf(B); assert.match(b.text, /^Ada · kilitledi, bekliyor · 1\/8/); assert.ok(b.wide, `the strip's words are cut off at 320 px: ${b.text}`); assert.match((await stripOf(A)).text, /^Bo · answering · 0 of 8/);
        });
        await shot(B.page, 'b-ask-strip-tr-320');
        // Just for fun, inside the wait screen: the lock status stays on screen, B is told, and A's pick goes to the lab.
        await A.page.click('#funGo'); await until(A.page, () => pairState().fun.open, 'the fun panel');
        await ok('just for fun opens inside the wait screen, under the lock status, and the other phone\'s strip says so', async () => {
          assert.equal(await P(A.page, () => pairState().screen), 'wait'); assert.ok(await shown(A.page, '#waitSub')); assert.ok(await shown(A.page, '#funPanel'));
          assert.ok(await P(A.page, () => document.getElementById('waitSub').getBoundingClientRect().top < document.getElementById('funPanel').getBoundingClientRect().top));
          await until(B.page, () => pairState().their === 'fun', 'B sees A on a fun question');
          assert.match((await stripOf(B)).text, /^Ada · eğlencelik soruda/);
        });
        await A.page.locator('#funRows .chip').nth(1).click();
        await until(A.page, () => Object.keys(pairState().fun.picks).length === 1, 'A picked');
        await shot(A.page, 'a-wait-fun-en');
      }
      if (at === 'reveal') {
        await ok('just for fun closes itself when the answers open: A is on the result, not held in the panel', async () => assert.equal(await P(A.page, () => pairState().fun.open), false));
        await wait(1200); await shot(A.page, 'a-reveal-en'); await shot(B.page, 'b-reveal-tr-320');
        await ok('the reveal on two phones: two plain lines per player, one verdict, the score in one place', async () => {
          for (const X of [A, B]) { const s = await P(X.page, () => ({ rows: ['row0', 'row1'].map(id => document.getElementById(id).textContent.trim().length), verdict: document.getElementById('verdict').textContent.trim(), score: document.getElementById('scoreLine').textContent.trim() })); assert.ok(s.rows.every(n => n > 10) && s.verdict && /\d/.test(s.score), JSON.stringify(s)); }
        });
      }
    },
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
    3: async at => { if (at === 'a') { await A.page.waitForTimeout(600); await A.page.reload(); await until(A.page, () => pairState().i === 3 && pairState().phase === 'wait', 'A back after reload'); } },
    // B's phone goes away while A waits (the page is left): A is told, and told why nothing moves. B comes back.
    4: async at => {
      if (at !== 'a') return;
      const url = B.page.url();
      await B.page.goto('about:blank');
      await until(A.page, () => pairState().their === 'away', 'A sees B away');
      await ok('away: the strip says so, and the wait card says the answers open when the other phone is back', async () => {
        assert.match((await stripOf(A)).text, /^Bo · away/); assert.match(await A.page.textContent('#waitSub'), /Bo/);
        assert.equal(await P(A.page, () => pairState().phase), 'wait', 'A\'s answers opened without B');
      });
      await shot(A.page, 'a-wait-away-en');
      await B.page.goto(url); await until(B.page, () => pairState().screen === 'ask' && pairState().i === 4, 'B back on the question');
      await until(A.page, () => pairState().their === 'answer', 'A sees B back');
    },
    // The owner's report: "I answered all questions but the game locks her progress because my game is paused."
    // A submits and pauses in the same moment (before round 6 the answer was held back until Resume), and stays paused.
    5: async at => {
      if (at !== 'pre') return;
      await until(A.page, () => pairState().screen === 'ask' && pairState().i === 5, 'A on question 5');
      const [n, o] = await P(A.page, ([k, m]) => { const opts = pairCheck.opts(), cards = pairCheck.cards(); return [cards.indexOf(opts[k]), cards.indexOf(opts[m])]; }, [A_SELF(5), A_GUESS(5)]);
      await A.page.locator(`#choices .choice[data-n="${n}"]`).click(); await A.page.locator(`#guesses .choice[data-n="${o}"]`).click();
      await P(A.page, () => { document.getElementById('submit').click(); document.getElementById('pause').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); });
      assert.equal(await P(A.page, () => pairState().paused), true, 'A is not paused');
      await until(B.page, () => pairState().their === 'paused', 'B sees A paused');
      await ok('paused: the other phone\'s strip says so', async () => assert.match((await stripOf(B)).text, /^Ada · duraklattı/));
      await shot(B.page, 'b-ask-paused-tr-320');
      await answer(B.page, B_SELF(5), B_GUESS(5));
      await ok('a pause holds nothing back: A answered and paused at once; B answers and gets the result while A is still paused', async () => {
        await until(B.page, () => pairState().screen === 'reveal' && pairState().i === 5, 'B on the result while A is paused', undefined, 8000);
        assert.equal(await P(A.page, () => pairState().paused), true);
      });
      await A.page.click('#resume');
      await until(A.page, () => !pairState().paused && pairState().screen === 'reveal' && pairState().i === 5, 'A catches up after Resume');
      return 'answered';
    },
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

  // Argue it out, in step (round 6). A asks; B's card opens by itself and says who asked.
  await argueBoth('#argueOffer');
  await ok('argue: the invitation shows on the other phone at once, as a card and on the strip; both drew the same variant', async () => {
    assert.equal(await P(A.page, () => pairState().argue.v), await P(B.page, () => pairState().argue.v));
    assert.match(await B.page.textContent('#argueSub'), /Ada/);
    await until(B.page, () => pairState().their === 'argue', 'B\'s strip says A is at the argue card');
    assert.match(await A.page.textContent('#argueHow'), /Hold or tap/); assert.match(await B.page.textContent('#argueHow'), /Basılı tut ya da dokun/);
  });
  await shot(A.page, 'a-argue-asked-en'); await shot(B.page, 'b-argue-invited-tr-320');
  await ok('argue: one phone alone starts nothing (no countdown, no round) however long it waits; after a few seconds it is told the other is not there yet', async () => {
    await wait(1500);
    assert.equal(await P(A.page, () => pairState().argue.phase), 'asked'); assert.equal(await P(B.page, () => pairState().argue.phase), 'invited');
    await until(A.page, () => /does not seem to be there/.test(document.getElementById('argueWaitLine').textContent) && document.getElementById('argueCancel').getClientRects().length > 0, 'A told B is not in yet, with a way out', undefined, 9000);
    assert.equal(await P(A.page, () => pairState().argue.phase), 'asked');
  });
  await shot(A.page, 'a-argue-gone-en');
  await A.page.click('#argueCancel');
  await ok('argue: "never mind" closes the card on both phones and the other is told', async () => {
    await both(() => !pairState().argue, 'the argue card closed');
    await until(B.page, () => /Ada/.test(pairState().notice), 'B told it was called off');
    await both(() => pairState().screen === 'more', 'still on the keep-going card');
  });
  await argueBoth('#argueOffer');
  await ok('argue: the next try is a new one on both phones', async () => { assert.equal(await P(A.page, () => pairState().argue.n), 1); assert.equal(await P(B.page, () => pairState().argue.n), 1); });
  await B.page.click('#argueStart'); // "I'm in"
  await both(() => pairState().argue?.phase === 'count' || pairState().argue?.phase === 'live', 'the countdown');
  await shot(B.page, 'b-argue-count-tr-320');
  await both(() => pairState().argue.phase === 'live', 'argue live', undefined);
  await ok('argue: both phones go live together (within half a second of each other)', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => pairState().argue.liveAt)));
    assert.ok(Math.abs(a - b) < 500, `A went live ${a - b} ms after B`);
  });
  // A holds the button down and never taps again; B taps three times, then gives way.
  const box = await A.page.locator('#push0').boundingBox();
  await A.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await A.page.mouse.down();
  await wait(1300);
  await ok('argue: a held button pushes, and the other phone sees that side\'s count move while the round runs', async () => {
    const mine = await P(A.page, () => pairState().argue.tallies[0].push);
    assert.ok(mine >= 5, `1.3 s of holding pushed ${mine} times`);
    await until(B.page, () => Number(document.getElementById('argueCount0').textContent) > 0 && pairState().argue.phase === 'live', 'B sees A\'s count move live', undefined, 4000);
  });
  await shot(B.page, 'b-argue-live-tr-320');
  for (let k = 0; k < 3; k++) await B.page.click('#push1');
  await B.page.click('#give1');
  await shot(A.page, 'a-argue-live-en');
  await A.page.mouse.up();
  await both(() => pairState().argue.phase === 'done', 'argue revealed', undefined);
  await ok('argue: the same reveal on both phones, and the one who pushed more loses', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => pairState().argue.result)));
    assert.deepEqual(a, b); assert.equal(a.loud, 0); assert.deepEqual(a.win, [false, true]); assert.equal(a.kind, 'one');
  });
  await shot(A.page, 'a-argue-end-en'); await shot(B.page, 'b-argue-end-tr-320');
  await tapBoth('#argueBack');
  await both(() => pairState().screen === 'more' && !pairState().argue, 'back on the keep-going card');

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
  await ok('the end hub: one pick and at most two other games, each a card with a picture and a few words; Paper Pitch (one table for both) is among them', async () => {
    for (const X of [A, B]) {
      await until(X.page, () => document.querySelectorAll('#gamesBox a.gameCard').length >= 2, `${X.name} game cards`);
      const cards = await P(X.page, () => [...document.querySelectorAll('#gamesBox a.gameCard')].map(a => ({ slug: a.dataset.slug, pick: a.classList.contains('pick'), thumb: !!a.querySelector('.thumb'), hook: a.querySelector('.hook')?.textContent.trim() ?? '' })));
      assert.ok(cards.length <= 3 && cards.filter(c => c.pick).length === 1 && cards[0].pick, JSON.stringify(cards));
      assert.ok(cards.every(c => c.thumb) && cards.some(c => c.slug === 'pitch'), JSON.stringify(cards));
      for (const c of cards) assert.ok(c.hook.split(/\s+/).length <= (c.pick ? 10 : 6), `a long hook: ${c.hook}`); // the pick carries its reason ("picked for you two"), the others a hook of about five words
    }
  });
  await ok('the end hub on both phones: the score in a plain sentence, each player\'s line, and "what you found out" the one main button', async () => {
    for (const X of [A, B]) {
      const s = await P(X.page, () => ({ title: document.getElementById('endTitle').textContent, each: document.getElementById('endEach').textContent, mains: [...document.querySelectorAll('#end button.main')].filter(b => b.getClientRects().length).map(b => b.id), hub: pairState().hub }));
      assert.match(s.title, new RegExp(`\\b${qs2.length * 2}\\b.*\\b${expected(qs2.length)}\\b`)); assert.ok(/Ada/.test(s.each) && /Bo/.test(s.each), s.each);
      assert.deepEqual(s.mains, ['learnedGo']); assert.deepEqual(Object.values(s.hub), [false, false, false, false, false]);
    }
  });
  await shot(A.page, 'a-end-en'); await shot(B.page, 'b-end-tr-320');
  // Filling in for the other player only shapes this phone's own ideas, so B, whose phone shows none, is not offered it.
  await ok('B, whose phone shows no ideas, is not offered to fill in A\'s details', async () => assert.equal(await shown(B.page, '#fillRow'), false));

  // A goes on: what we found out and back; then her sheet about B, which first asks the few facts about herself.
  await A.page.click('#learnedGo'); await until(A.page, () => pairState().screen === 'learned', 'learned');
  await shot(A.page, 'a-learned-en');
  await A.page.click('#learnedNext'); await until(A.page, () => pairState().screen === 'end' && pairState().hub.learned, 'A back on the hub');
  await ok('the hub after a side trip: the visited row is ticked and the next one is the main button', async () => {
    assert.ok(await P(A.page, () => document.getElementById('learnedGo').classList.contains('seen')));
    assert.deepEqual(await P(A.page, () => [...document.querySelectorAll('#end button.main')].filter(b => b.getClientRects().length).map(b => b.id)), ['sheetLater']);
  });
  await shot(A.page, 'a-end-ticked-en');
  await A.page.click('#sheetLater'); await until(A.page, () => pairState().screen === 'about', 'about');
  await ok('A enters her own details, and the card says how they travel', async () => {
    assert.equal(await shown(A.page, '#aboutNote'), false); assert.match(await A.page.textContent('#aboutSub'), /locked/);
    await A.page.locator('#ages .chip').nth(2).click(); await A.page.locator('#tags .chip').nth(3).click();
    await A.page.click('#aboutSave'); await until(A.page, () => pairState().screen === 'sheet', 'sheet');
    const kept = await P(A.page, () => JSON.parse(localStorage.getItem('pair:me:v1')).details);
    assert.ok(kept && kept.tags.includes('cooks') && kept.age, JSON.stringify(kept));
  });
  await shot(A.page, 'a-sheet-en');
  await ok('A\'s details reach B (sealed), and B keeps them with the pair', async () => {
    await until(B.page, () => (JSON.parse(localStorage.getItem('pair:pairs:v1'))?.pairs[0]?.details?.tags ?? []).includes('cooks'), 'B has A\'s details');
  });
  const bScreens = [];
  await B.page.exposeFunction('__seen', s => bScreens.push(s));
  await P(B.page, () => { const o = new MutationObserver(() => window.__seen(pairState().screen)); for (const el of document.querySelectorAll('.screen')) o.observe(el, { attributes: true }); });
  await B.page.click('#learnedGo'); await until(B.page, () => pairState().screen === 'learned', 'B learned'); await B.page.click('#learnedNext');
  await until(B.page, () => pairState().screen === 'end' && pairState().hub.learned, 'B back at the end hub');
  await ok('hidden gift guide: A has a sheet with ideas; B\'s phone never offers, builds or shows one', async () => {
    assert.ok(await P(A.page, () => pairState().sheetShown && document.querySelectorAll('#ideas li b').length >= 3));
    const b = await P(B.page, () => ({ shown: pairState().sheetShown, ideas: document.querySelectorAll('#ideas li').length, later: document.getElementById('sheetLater').hidden, notes: pairState().notes }));
    assert.deepEqual(b, { shown: false, ideas: 0, later: true, notes: 0 });
    assert.ok(!bScreens.some(s => ['teaser', 'look', 'sheet', 'about'].includes(s)), `B saw ${bScreens}`);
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
  await A.page.click('#sheetNext'); await until(A.page, () => pairState().screen === 'end' && pairState().hub.sheet, 'A back on the hub');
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
  // The second game together: one question the two answered before comes back (both phones remember it).
  const back = await P(A.page, () => ({ again: pairState().again, qs: pairState().qs }));
  await ok('again: in the second game together exactly one question from before comes back, the same one on both phones', async () => {
    assert.equal(back.again.length, 1, JSON.stringify(back.again)); assert.ok(qs2.includes(back.again[0]) && back.qs.includes(back.again[0]));
    assert.deepEqual(await P(B.page, () => pairState().again), back.again);
    assert.equal(back.qs.filter(id => qs2.includes(id)).length, 1, 'more than the marked question came back');
  });
  const at = back.qs.indexOf(back.again[0]), n2 = Math.max(2, at + 1);
  const steps2 = [[], []]; // the extra steps of rounds 0 and 1, and of the round the question comes back in
  const hooks2 = {}; for (const r of new Set([0, 1, at])) hooks2[r] = async when => { for (const fn of steps2[r] ?? []) await fn(when); };
  steps2[at] ??= [];
  // While A waits again, a just-for-fun pick inside a game that is not reloaded: the lab must hear it at the game's end.
  steps2[1].push(async when => {
    if (when !== 'a') return;
    await A.page.click('#funGo'); await until(A.page, () => pairState().fun.open, 'the fun panel again');
    await A.page.locator('#funRows .chip').nth(0).click(); await until(A.page, () => Object.keys(pairState().fun.picks).length === 1, 'A picked again');
  });
    // While A waits, A fills in B's details (B has given none): from the wait screen, and back to it.
  steps2[0].push(async when => {
      if (when !== 'a') return;
      await ok('A fills in B\'s details from the wait screen and is back on the wait screen; they stay on A\'s phone', async () => {
        await until(A.page, () => document.getElementById('aboutGo').dataset.fill === '1' && document.getElementById('aboutGo').getClientRects().length > 0, 'the wait screen offers to fill in for B');
        assert.match(await A.page.textContent('#aboutGo'), /Bo/);
        await A.page.click('#aboutGo'); await until(A.page, () => pairState().screen === 'about', 'A on the details card');
        await A.page.locator('#ages .chip').nth(3).click(); await A.page.click('#aboutSave');
        await until(A.page, () => pairState().screen === 'wait', 'A back on the wait screen');
        await until(B.page, () => true, 'B'); await wait(400);
        assert.ok(!B.net.wire.some(([dir, text]) => { const q = JSON.parse(text); return dir === 'got' && q.t === 'm' && q.m[0] === 8; }), 'filled-in details reached B');
        assert.ok(await P(A.page, () => Object.values(JSON.parse(localStorage.getItem('pair:filled:v1')).pairs).some(d => d.age)), 'A\'s phone did not keep them');
        assert.equal(await P(B.page, () => JSON.parse(localStorage.getItem('pair:me:v1')).details), null, 'what A filled in was written over B\'s own details');
      });
  });
  steps2[at].push(async when => {
      if (when === 'pre') { await ok('again: the question that came back is marked on the question card', async () => { for (const X of [A, B]) { await until(X.page, i => pairState().screen === 'ask' && pairState().i === i, `${X.name} on the question again`, at); assert.ok(await shown(X.page, '#askAgain'), `${X.name}: no mark`); } }); await shot(B.page, 'b-ask-again-tr-320'); }
      if (when === 'reveal') { await ok('again: the result says how the guess went against last time', async () => { for (const X of [A, B]) { assert.ok(await shown(X.page, '#revAgain')); await until(X.page, () => document.getElementById('againLine').textContent.trim().length > 8, `${X.name}: no line about last time`); } }); await wait(900); await shot(A.page, 'a-reveal-again-en'); await shot(B.page, 'b-reveal-again-tr-320'); }
  });
  await rounds(0, n2, hooks2);
  await stopBoth();
  await ok('stop early, both agreed: the game ends on both phones after the questions both answered', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => ({ r: pairState().result, n: pairState().qs.length }))));
    assert.equal(a.n, n2); assert.deepEqual(b, a); assert.equal(a.r.score, expected(n2));
  });
  // Argue it out inside the end hub: asked on A, B's card opens on its hub, both play, both are back on the same hub.
  await argueBoth('#argueRow');
  await ok('argue inside the end hub: both phones stay on the end screen', async () => { for (const X of [A, B]) assert.equal(await P(X.page, () => pairState().screen), 'end'); });
  await B.page.click('#argueStart');
  await both(() => pairState().argue?.phase === 'live', 'argue live on the hub');
  await shot(B.page, 'b-end-argue-live-tr-320');
  await A.page.click('#push0'); await A.page.click('#give0'); await B.page.click('#give1');
  await both(() => pairState().argue?.phase === 'done', 'argue revealed on the hub', undefined, 20000);
  await shot(B.page, 'b-end-argue-done-tr-320');
  await tapBoth('#argueBack');
  await ok('argue inside the end hub: Done is the same end hub again, with the row ticked, on both phones', async () => {
    await both(() => pairState().screen === 'end' && !pairState().argue && pairState().hub.argue === true, 'back on the hub');
    for (const X of [A, B]) assert.ok(await shown(X.page, '#endTitle'));
  });
  await ok('just for fun on the end hub (B): a panel under the hub\'s rows, the score stays on screen, Done closes it', async () => {
    await B.page.click('#funRow'); await until(B.page, () => pairState().fun.open, 'B\'s fun panel');
    assert.equal(await P(B.page, () => pairState().screen), 'end');
    await B.page.locator('#funRows .chip').nth(2).click(); await until(B.page, () => Object.keys(pairState().fun.picks).length === 1, 'B picked');
    await shot(B.page, 'b-end-fun-tr-320');
    await B.page.click('#funBack'); await until(B.page, () => !pairState().fun.open && pairState().hub.fun, 'B\'s panel closed');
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
    assert.equal(A.club[0]?.path, 'make'); assert.ok(!/Ada|Bo\b/.test(A.club[0].body.name), A.club[0].body.name);
    assert.equal(B.club[0]?.path, 'join'); assert.equal(B.club[0].body.c, CLUB);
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
  // From here on the frames are Paper Pitch's, whose table shows the name on its card to the friend once Join is tapped.
  const ours = [A, B].map(X => X.net.wire.map(w => w[1]).join('\n')).join('\n');
  // Paper Pitch waits for a tap on Join before it sends anything (its review fix of 2026-12-07); the code is filled in.
  for (const X of [A, B]) { await until(X.page, () => window.__pitch?.screen === 'friend' && document.getElementById('joinCode').value.length === 4, `${X.name}: the code is filled in`); await X.page.click('#joinTable'); }
  await both(() => window.__pitch?.room?.status === 'live' && document.querySelectorAll('#score .seat-light.on').length === 2, 'seated at the pitch table', undefined);
  await ok('follow: both are seated at one Paper Pitch table', async () => {
    const seats = await Promise.all([A, B].map(X => P(X.page, () => window.__pitch.room.seat)));
    assert.deepEqual(seats.slice().sort(), [0, 1]);
  });
  await shot(A.page, 'a-pitch-en'); await shot(B.page, 'b-pitch-tr-320');

  await ok('the lab got rounds, argue, promo, club and stop records, and no name or free text', async () => {
    await wait(1500);
    const sent = JSON.stringify([...A.lab.sent, ...B.lab.sent]);
    for (const w of ['"round"', '"argue"', '"promo"', '"club"', '"stop"', '"poke"', '"fun"', '"cues"', '"again":true']) assert.ok(sent.includes(w), `no ${w} in the lab records`);
    assert.doesNotMatch(sent, /"(about|age|gender|tags|details)":/, 'the About you form reached the lab');
    // Just for fun: each phone's pick is in its own records, by question and option id, with that phone's seat.
    const funOf = X => X.lab.sent.filter(r => r.game === 'pair' && r.kind === 'run').flatMap(r => r.data.events ?? []).filter(e => e.type === 'fun');
    for (const [X, seat] of [[A, 0], [B, 1]]) { const fun = funOf(X); assert.ok(fun.length >= 1 && fun.every(e => Object.keys(e.data).sort().join() === 'ch,ms,o,p,q' && e.data.p === seat && typeof e.data.q === 'string' && typeof e.data.o === 'string'), `${X.name}: ${JSON.stringify(fun)}`); }
    for (const w of ['Ada', '"Bo"', 'teal', 'violet', CLUB, pairTable.pair, `"${code}"`, `room=${code}`, `"${pairTable.code}"`, `room=${pairTable.code}`, `"${rooms[0]}"`]) assert.ok(!sent.includes(w), `${w} in the lab records`);
  });
  await ok('the server never got a name, colour or detail: no frame of this game from either phone holds one in the clear', async () => {
    const all = ours; assert.ok(all.length > 1000, 'no frames were read');
    for (const w of ['Ada', '"Bo"', 'teal', 'violet', 'cooks']) assert.ok(!all.includes(w), w);
  });
  await ok(`the screen rule held on every screen looked at (${views.length} views)`, async () => {
    const bad = views.filter(([, a]) => a.why).map(([name, a]) => `${name} (${a.screen}${a.step ? '/' + a.step : ''}): ${a.why}`);
    assert.deepEqual(bad, []); assert.ok(views.length >= 40, `only ${views.length} views`);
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
