// Two phones at one table: PLAYWRIGHT=<dir with playwright> node experiments/pair/link-check.mjs
// One Chromium, two contexts (two phones that share nothing): a Pixel 7 in English and a 320x568 phone in Turkish. Their
// sockets go to the real table (workers/lab-ai Table class and handleTable, with stand-ins for the platform and its
// storage) through Playwright's WebSocket routing, with a delay each way, as experiments/small/pitch/link-check.mjs does.
// Local: no deployed server is touched; the club server is mocked. Covers: an old save on phone A (names carried over),
// A ticking "keep the gift ideas for me" and making a table, joining by link, the same check pictures on both, colours,
// a whole game where each phone answers both rows on one screen and A always submits first while B's socket is watched
// (nothing of A's answer reaches B before B has locked its own), a nudge and an emoji, one stop vote (no stop), a reload
// of A mid-question, keep going (both), other games a little stronger each set, "argue it out" on both phones (the one
// who gives way wins), the same end on both, the hidden gift guide (A gets a sheet, B never does), A's details reaching
// B, "Play with ... again" after both reload, stop early (both), a club made on one phone and joined on the other, Play
// again, and A going to Paper Pitch with B following to the same pitch table. Screenshots go to $SHOTS.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { answerLab, allowLocalSend } from '../kit/check/lab-record.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..'), worker = resolve(root, '../workers/lab-ai/src');
const SHOTS = process.env.SHOTS || join(process.env.TMPDIR || '/tmp', 'pair-link-shots');
await mkdir(SHOTS, { recursive: true });

// ---------------------------------------------------------------- the real table, off the platform (as in workers/lab-ai/test/table.test.mjs)
let source = await readFile(join(worker, 'index.mjs'), 'utf8');
source = source.replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }')
  .replace(/from '(\.\/[^']+)'/g, (_, p) => `from '${new URL(p, 'file://' + worker + '/').href}'`);
const { Table, handleTable } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const NativeResponse = globalThis.Response;
globalThis.Response = class { constructor(body, init) { return init?.status === 101 ? { ...init, body } : new NativeResponse(body, init); } };
class ServerSocket {
  constructor() { this.readyState = 1; this.attachment = null; this.out = []; this.to = null; }
  accept() {}
  send(q) { if (this.readyState !== 1) throw new Error('closed'); this.to ? this.to.message(q) : this.out.push(['m', q]); }
  close(code) { if (this.readyState === 3) return; this.readyState = 3; this.to ? this.to.close(code) : this.out.push(['c', code]); }
  attach(to) { this.to = to; for (const [kind, v] of this.out.splice(0)) kind === 'm' ? to.message(v) : to.close(v); }
  serializeAttachment(c) { this.attachment = structuredClone(c); }
  deserializeAttachment() { return structuredClone(this.attachment); }
}
globalThis.WebSocketPair = class { constructor() { this[0] = { server: null }; this[1] = new ServerSocket(); this[0].server = this[1]; } };
const tables = new Map();
function ctxFor() {
  const kept = new Map();
  return { sockets: [], getWebSockets() { return this.sockets.filter(s => s.readyState === 1); }, acceptWebSocket(ws) { this.sockets.push(ws); },
    blockConcurrencyWhile: fn => fn(),
    storage: { get: async k => structuredClone(kept.get(k)), put: async (k, v) => { kept.set(k, structuredClone(v)); }, deleteAll: async () => { kept.clear(); }, setAlarm: async () => {} } };
}
const env = { TABLE_JOIN: { limit: async () => ({ success: true }) }, TABLE: { idFromName: n => n, get: n => { if (!tables.has(n)) { const t = new Table(ctxFor(), {}); t.queue = Promise.resolve(); tables.set(n, t); } return tables.get(n); } } };
const inOrder = (t, fn) => (t.queue = t.queue.then(fn).catch(e => console.error(e)));

// One page's line to the table, `latency` ms each way plus up to `jitter`, in order. Every frame each way is written to
// net.wire in the order this phone sent or got it: that is what the peek line reads.
function line(net) {
  return async ws => {
    const url = new URL(ws.url()), held = [];
    let server = null, table = null, lastIn = 0, lastOut = 0, open = true;
    const later = (dir, fn) => { const t = Date.now(), at = Math.max(dir === 'in' ? lastIn : lastOut, t + net.latency + Math.random() * net.jitter); if (dir === 'in') lastIn = at; else lastOut = at; setTimeout(fn, at - t); };
    ws.onMessage(text => { net.wire.push(['sent', text]); server ? later('in', () => server.readyState === 1 && inOrder(table, () => table.webSocketMessage(server, text))) : held.push(text); });
    ws.onClose(() => { open = false; if (server) later('in', () => { if (server.readyState === 1) { server.readyState = 3; inOrder(table, () => table.webSocketClose(server, 1000, '')); } }); });
    const res = await handleTable(new Request(`https://play.adamwhite.work${url.pathname}`, { headers: { Origin: 'https://play.adamwhite.work', Upgrade: 'websocket', 'CF-Connecting-IP': '203.0.113.9' } }), env);
    if (res.status !== 101) { ws.close({ code: 1011 }); return; }
    server = res.webSocket.server; table = tables.get(url.pathname.split('/').slice(-2).join('/'));
    server.attach({ message: q => later('out', () => { if (!open) return; net.wire.push(['got', q]); ws.send(q); }), close: code => later('out', () => { open = false; ws.close({ code }).catch(() => {}); }) });
    for (const text of held.splice(0)) inOrder(table, () => table.webSocketMessage(server, text));
  };
}

// ---------------------------------------------------------------- pages
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let file = normalize(join(root, decodeURIComponent(url.pathname)));
  if (url.pathname.endsWith('/')) file = join(file, 'index.html');
  try { if (!file.startsWith(root)) throw 0; const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body); }
  catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(import.meta.url);
const { chromium, devices } = (process.env.PLAYWRIGHT ? createRequire(join(resolve(process.env.PLAYWRIGHT), 'package.json')) : require)('playwright');
const P = (page, fn, arg) => page.evaluate(fn, arg);
const shot = async (page, name) => { await page.waitForTimeout(450); return page.screenshot({ path: join(SHOTS, `${name}.png`), timeout: 60000 }); };
async function until(page, fn, what, arg, ms = 20000) {
  try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }); }
  catch { throw new Error(`timed out waiting for: ${what}; state=${JSON.stringify(await P(page, () => { const s = window.pairState?.(); return s && { screen: s.screen, phase: s.phase, i: s.i, link: s.link }; }).catch(() => null))}`); }
}
async function phone(browser, name, device) {
  const context = await browser.newContext({ ...device }), page = await context.newPage(), errors = [], net = { latency: 40, jitter: 30, wire: [] };
  await context.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.__sharedLink = d; } }); });
  await context.route('**/*', route => { const u = route.request().url(); return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? route.continue() : route.abort(); });
  const lab = await answerLab(context, base), club = [];
  await allowLocalSend(context);
  await context.routeWebSocket(/\/lab-api\/table\//, line(net));
  // The club server is stood in for (mocked): a new club gets one fixed code, a join answers two members.
  await context.route(/\/lab-api\/club\//, route => {
    const r = route.request(), path = new URL(r.url()).pathname.split('/').pop(), body = r.postDataJSON?.() ?? null;
    club.push({ path, body });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(path === 'new' ? { code: CLUB, name: body?.name ?? '' } : { name: 'x', members: 2 }) });
  });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !(m.text().startsWith('Failed to load resource') && /\/notes\//.test(m.location()?.url ?? ''))) errors.push(`${m.text()} ${m.location()?.url ?? ''}`); }); // /notes/ is the site's feedback button, not served here
  page.on('response', r => { if (r.status() >= 400 && !r.url().includes('/notes/')) errors.push(`${r.status()} ${r.url()}`); });
  return { name, context, page, errors, net, lab, club };
}// On the ask screen: tap option `k` (the bank's order) in the "you" row and option `m` in the "them" row, then Submit.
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
const CLUB = 'ABCD2345';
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
    const st = await P(X.page, () => ({ s: pairState().screen, go: !document.getElementById('learnedGo').hidden, again: !document.getElementById('endButtons').hidden }));
    if (st.s === 'end' && st.again) return;
    const sel = st.s === 'end' ? '#learnedGo' : { learned: '#learnedNext', about: '#aboutSkip', teaser: '#sheetSkip' }[st.s];
    assert.ok(sel, `${X.name} on ${st.s}`);
    await X.page.click(sel); await X.page.waitForTimeout(150);
  }
  throw new Error(`${X.name} never reached the end buttons`);
}

let exit = 0, pairTable = null;
try {
  // A has played on one phone before this version: only pair:prefs with the two names. A has also seen a gift sheet before,
  // which is when "keep the gift ideas for me" is offered.
  await A.page.goto(`${base}/pair/?lang=en`);
  await P(A.page, () => { localStorage.clear(); localStorage.setItem('pair:prefs', JSON.stringify({ v: 1, sound: false, games: 2, names: ['Ada', 'Bo'] })); localStorage.setItem('pair:hide:v1', JSON.stringify({ v: 1, seen: true, pairs: [] })); });
  await A.page.reload();
  await ok('an old save: the two names carry over to one-phone play and A\'s own name', async () => {
    const s = await P(A.page, () => ({ me: JSON.parse(localStorage.getItem('pair:me:v1')), name0: document.getElementById('name0').value, prefs: JSON.parse(localStorage.getItem('pair:prefs')) }));
    assert.equal(s.me.name, 'Ada'); assert.equal(s.name0, 'Ada'); assert.equal(s.prefs.games, 2);
  });

  // A makes a table, picks teal and keeps the gift ideas for herself.
  await A.page.click('#two');
  await A.page.locator('#swMe .swatch').nth(1).click();
  await shot(A.page, 'a-setup-en');
  await A.page.click('#make');
  await until(A.page, () => /^[A-Z]{4}$/.test(document.getElementById('codeShown').textContent) && !document.getElementById('codeBox').hidden, 'a code');
  await until(A.page, () => !document.getElementById('hideBox').hidden, 'the hide tick is offered');
  await A.page.click('#hideTick');
  const code = await P(A.page, () => document.getElementById('codeShown').textContent);
  await A.page.click('#shareGo');
  const link = await P(A.page, () => window.__sharedLink?.url ?? '');
  assert.ok(link.includes(`room=${code}`), `shared link ${link}`);
  await shot(A.page, 'a-code-hide-en');

  // B has never opened the page: from the link, B gives a name and also picks teal, then joins.
  await B.page.goto(`${base}/pair/?room=${code}&lang=tr`);
  await until(B.page, c => pairState().screen === 'link' && document.getElementById('code').value === c, 'B on the join screen with the code', code);
  await B.page.fill('#myName', 'Bo');
  await B.page.locator('#swMe .swatch').nth(1).click();
  await ok('the hide tick is only on the phone that made the code', async () => assert.equal(await P(B.page, () => document.getElementById('hideBox').hidden), true));
  await B.page.click('#joinGo');
  await both(() => !document.getElementById('checkBox').hidden, 'sees the check pictures');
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
