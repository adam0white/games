// Opening an invite link (?room=CODE): PLAYWRIGHT=<dir with playwright> node experiments/pair/entry-check.mjs
// Every way a phone can arrive with a code in the address, each in its own browser context, against the real table code
// in this process (check-harness.mjs; no deployed server):
//   1. fresh storage            2. a name but no saved pair      3. already paired with the sender (the old link, a new link)
//   4. a code nobody is at, a table that is full, a table the sender has left
//   5. a reload: the maker while waiting (with no name), the joiner and the maker in the middle of a game
// The owner's note (2026-12-03): "When joining an invite ... make a room shouldn't be the easy option there." So an
// invited phone sees Join as the one main button and no Make button, joins in one tap, a failed join says why and offers
// one next step, and a reload is never taken for an invite. The screen rule (screen-rule.js) is read on every screen here.
// OBSERVE=1 prints what each state shows and asserts nothing (how the "before" was recorded). MUTATE=inviteasmake serves
// the page with the invite ignored (the old entry): the check must then fail.
import assert from 'node:assert/strict';
import { base, server, chromium, devices, P, shot, until, phone, setRewrite } from './check-harness.mjs';

const OBSERVE = process.env.OBSERVE === '1', MUTATE = process.env.MUTATE ?? '';
if (MUTATE === 'inviteasmake') setRewrite((path, body) => (path === '/pair/main.js' ? Buffer.from(String(body).replace('const invited = code =>', 'const invited = code => false &&')) : body));
else if (MUTATE) { console.log(`unknown mutation ${MUTATE}`); process.exit(2); }

const SMALL = { ...devices['Pixel 7'], viewport: { width: 320, height: 568 }, screen: { width: 320, height: 568 } };
const browser = await chromium.launch();
const phones = [];
let n = 0;
async function fresh(lang = 'en', device = devices['Pixel 7']) { const X = await phone(browser, `p${++n}`, device); X.lang = lang; phones.push(X); return X; }
const open = (X, code = '') => X.page.goto(`${base}/pair/?${code ? `room=${code}&` : ''}lang=${X.lang}`);
const seen = (page, sel) => P(page, sel => { const el = document.querySelector(sel); return !!el && el.getClientRects().length > 0; }, sel);
// What the screen shows: the screen, the visible main buttons, whether Make can be seen, the status line, the rule.
const look = page => P(page, async () => {
  const vis = el => !!el && el.getClientRects().length > 0, on = document.querySelector('.screen.on'), s = window.pairState();
  const { audit } = await import('/pair/screen-rule.js').catch(() => ({ audit: () => ({ why: 'no rule' }) }));
  return { screen: s.screen, phase: s.phase, mains: [...on.querySelectorAll('button.main')].filter(vis).map(b => b.id), make: vis(document.getElementById('make')), join: vis(document.getElementById('joinGo')),
    code: vis(document.getElementById('codeShown')) ? document.getElementById('codeShown').textContent : '', title: (on.querySelector('h2')?.textContent ?? '').trim(),
    status: vis(document.getElementById('linkStatus')) ? document.getElementById('linkStatus').textContent.trim() : '', link: s.link && { status: s.link.status, seat: s.link.seat, paired: s.link.paired, mode: s.link.mode },
    pairs: s.pairs.length, name: document.getElementById('myName').value, rule: audit().why };
});
const settle = (page, ms = 1500) => page.waitForTimeout(ms);
// A phone that makes a table. Returns its code. Works on the old page (name and Make on one screen) and the new (steps).
async function make(X, name = 'Ada') {
  await open(X); await until(X.page, () => window.pairState?.().screen === 'menu', 'menu');
  await X.page.click('#two');
  if (name && await seen(X.page, '#myName')) await X.page.fill('#myName', name); // a phone with a name skips step 1
  if (await seen(X.page, '#whoNext')) await X.page.click('#whoNext');
  await X.page.click('#make');
  await until(X.page, () => /^[A-Z]{4}$/.test(document.getElementById('codeShown').textContent) && document.getElementById('codeShown').getClientRects().length > 0 && pairState().link?.status === 'live', 'a code, live');
  return P(X.page, () => document.getElementById('codeShown').textContent);
}
// The invited phone taps Join (typing a name first when asked to).
async function join(X, name = '') {
  if (name) await X.page.fill('#myName', name);
  await X.page.click('#joinGo');
}
async function startBoth(A, B) {
  for (const X of [A, B]) await until(X.page, () => document.getElementById('startGo').getClientRects().length > 0, `${X.name} sees the check pictures`);
  for (const X of [A, B]) await X.page.click('#startGo');
  for (const X of [A, B]) await until(X.page, () => pairState().screen === 'ask', `${X.name} in the game`);
}

const results = [], seenRows = [];
let exit = 0;
const note = (state, o) => { seenRows.push([state, o]); if (OBSERVE) console.log(`     ${state}: ${JSON.stringify(o)}`); };
async function ok(name, fn) {
  try { await fn(); results.push(name); console.log(`ok   ${name}`); }
  catch (e) { if (OBSERVE) { console.log(`seen ${name} (${e.message.split('\n')[0]})`); return; } exit = 1; console.log(`FAIL ${name}\n     ${e.message.split('\n')[0]}`); }
}
const want = (cond, what) => { if (!OBSERVE) assert.ok(cond, what); };
const invitedScreen = (o, what) => {
  want(o.screen === 'link', `${what}: on ${o.screen}`);
  want(o.mains.join() === 'joinGo', `${what}: main buttons ${o.mains.join() || 'none'}`);
  want(!o.make, `${what}: Make a code is on the screen`);
  want(o.rule === '', `${what}: ${o.rule}`);
};

try {
  // ---------------------------------------------------------------- 1. fresh storage
  await ok('1. a fresh phone opening an invite: "you are invited", a name already filled in, Join the one main button, no Make button; one tap joins', async () => {
    const M = await fresh(), J = await fresh('tr', SMALL), code = await make(M);
    await open(J, code); await settle(J.page);
    const o = await look(J.page); note('1 fresh', o); await shot(J.page, 'entry-1-fresh-tr-320');
    invitedScreen(o, 'fresh');
    want(o.name.length > 0, 'no name filled in');
    want(o.link === null || o.link.status === 'off', 'it joined before any tap');
    await join(J);
    await startBoth(M, J);
    want((await look(J.page)).pairs === 1, 'one saved pair');
    // Both phones remember that they played on two phones (the menu's main button next time).
    for (const X of [M, J]) want(await P(X.page, () => JSON.parse(localStorage.getItem('pair:ui:v1') ?? '{}').mode) === 'two', `${X.name} did not remember the two-phone way`);
  });

  // ---------------------------------------------------------------- 2. a name, no saved pair
  await ok('2. a phone with a name and no saved pair: the same invited screen with its own name, one tap joins', async () => {
    const M = await fresh(), J = await fresh(), code = await make(M);
    await open(J); await P(J.page, () => { const me = JSON.parse(localStorage.getItem('pair:me:v1')); localStorage.setItem('pair:me:v1', JSON.stringify({ ...me, name: 'Bo' })); });
    await open(J, code); await settle(J.page);
    const o = await look(J.page); note('2 named', o); await shot(J.page, 'entry-2-named-en');
    invitedScreen(o, 'named'); want(o.name === 'Bo', `name shown: ${o.name}`);
    if (o.join) await join(J);
    await startBoth(M, J);
  });

  // ---------------------------------------------------------------- 3. already paired with the sender
  await ok('3. already paired: the old link again goes back to that table with no invite screen; a new link from the same friend is an invite (a second saved pair: known limit)', async () => {
    const M = await fresh(), J = await fresh(), code = await make(M);
    await open(J, code); await settle(J.page); await join(J, 'Bo'); await startBoth(M, J);
    // The old link once more (a second tap on the same message): straight back into the game.
    await open(J, code);
    await until(J.page, () => pairState().screen === 'ask', 'back in the game from the old link');
    const again = await look(J.page); note('3 old link', again);
    want(again.pairs === 1, `pairs after the old link: ${again.pairs}`);
    // The friend makes a new code and sends a new link.
    const code2 = await make(M); assert.notEqual(code2, code);
    await open(J, code2); await settle(J.page);
    const o = await look(J.page); note('3 new link', o); await shot(J.page, 'entry-3-paired-en');
    invitedScreen(o, 'paired, new link'); want(o.name === 'Bo', `name shown: ${o.name}`);
    if (o.join) await join(J);
    await startBoth(M, J);
    note('3 after joining', { pairs: (await look(J.page)).pairs });
  });

  // ---------------------------------------------------------------- 4. dead, full, stale
  await ok('4a. a code nobody is at: after Join the screen says nobody is there and offers one next step; no Make-a-code main button, no "Your code"', async () => {
    const J = await fresh('tr', SMALL);
    await open(J, 'QQZZ'); await settle(J.page);
    const before = await look(J.page); note('4a dead, on arrival', before);
    invitedScreen(before, 'dead code, on arrival');
    if (before.join) await join(J);
    await settle(J.page, 2500);
    const o = await look(J.page); note('4a dead, after Join', o); await shot(J.page, 'entry-4a-dead-tr-320');
    want(o.screen === 'link' && o.status.length > 8, `no reason shown: "${o.status}"`);
    want(!o.make && o.code === '', 'the Make button or "Your code" is shown to a phone that came to join');
    want(o.mains.length <= 1 && o.rule === '', `mains ${o.mains.join()} ${o.rule}`);
    want(await seen(J.page, '#linkOwn'), 'no next step offered');
  });
  await ok('4b. a full table: the reason in plain words, one next step, not the Make screen', async () => {
    const M = await fresh(), J = await fresh(), K = await fresh(), code = await make(M);
    await open(J, code); await settle(J.page); await join(J, 'Bo'); await startBoth(M, J);
    await open(K, code); await settle(K.page);
    if ((await look(K.page)).join) await join(K);
    await until(K.page, () => pairState().link?.status === 'full', 'the table says full');
    await settle(K.page, 400);
    const o = await look(K.page); note('4b full', o); await shot(K.page, 'entry-4b-full-en');
    want(/two phones/.test(o.status), `status "${o.status}"`);
    want(!o.make && o.mains.length <= 1 && o.rule === '', `make ${o.make} mains ${o.mains.join()} ${o.rule}`);
    want(await seen(K.page, '#linkOwn'), 'no next step offered');
    if (!OBSERVE) {
      // The one next step: a new link of this phone's own, ready to send.
      await K.page.click('#linkOwn');
      await until(K.page, () => document.getElementById('codeShown').getClientRects().length > 0 && pairState().link?.status === 'live', 'a new code');
      assert.notEqual(await P(K.page, () => document.getElementById('codeShown').textContent), code);
    }
  });
  await ok('4c. the sender has left the table: the screen says so and waits; when the sender comes back the phones pair', async () => {
    const M = await fresh(), J = await fresh(), code = await make(M);
    await M.page.goto('about:blank');
    await open(J, code); await settle(J.page);
    if ((await look(J.page)).join) await join(J);
    await settle(J.page, 2500);
    const o = await look(J.page); note('4c sender away', o); await shot(J.page, 'entry-4c-away-en');
    want(o.status.length > 8 && !o.make && o.code === '' && o.rule === '', `status "${o.status}" make ${o.make} code "${o.code}" ${o.rule}`);
    await open(M, code);
    await startBoth(M, J);
  });

  // ---------------------------------------------------------------- 5. reloads
  await ok('5a. the maker (no name) reloads while waiting: back at the same table with the code still shown, not on an invite screen', async () => {
    const M = await fresh(), code = await make(M, '');
    await M.page.reload(); await settle(M.page, 2000);
    const o = await look(M.page); note('5a maker reload, waiting', o); await shot(M.page, 'entry-5a-maker-reload-en');
    want(o.screen === 'link' && o.code === code, `screen ${o.screen}, code "${o.code}"`);
    want(o.link?.status === 'live' && o.link.seat === 0, `link ${JSON.stringify(o.link)}`);
    want(!o.join && o.rule === '', `Join shown: ${o.join}; ${o.rule}`);
  });
  await ok('5b. joiner and maker reload in the middle of a game: each comes straight back to the question', async () => {
    const M = await fresh(), J = await fresh('tr', SMALL), code = await make(M);
    await open(J, code); await settle(J.page); await join(J, 'Bo'); await startBoth(M, J);
    for (const X of [J, M]) {
      await X.page.reload();
      await until(X.page, () => pairState().screen === 'ask' && pairState().phase === 'answer', `${X.name} back in the game after a reload`);
      const o = await look(X.page); note(`5b ${X === J ? 'joiner' : 'maker'} reload mid-game`, o);
      want(o.rule === '', o.rule);
    }
    want(new URL(J.page.url()).searchParams.get('room') === code, 'the code left the address');
  });
  await ok('no page errors', async () => { const e = phones.flatMap(X => X.errors); want(e.length === 0, e.join(' | ')); if (OBSERVE && e.length) console.log('     errors', e.join(' | ')); });
} catch (e) {
  exit = 1; console.log(`FAIL ${e.message.split('\n')[0]}`);
} finally {
  await browser.close(); server.close();
}
console.log(`\n${results.length} passed${exit ? ', failed' : ''}${OBSERVE ? ' (observe only: nothing asserted)' : ''}${MUTATE ? ` (mutation: ${MUTATE})` : ''}`);
process.exit(exit);
