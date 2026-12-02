// Two phones at one table: PLAYWRIGHT=<dir with playwright> node experiments/pair/link-check.mjs
// One Chromium, two contexts (two phones that share nothing): a Pixel 7 in English and a 320x568 phone in Turkish. Their
// sockets go to the real table (workers/lab-ai Table class and handleTable, with stand-ins for the platform and its
// storage) through Playwright's WebSocket routing, with a delay each way, as experiments/small/pitch/link-check.mjs does.
// Local: no deployed server is touched. Covers: an old save on phone A (names carried over), making a table and joining
// by link, the same check pictures on both, both picking the same colour (B moves to the next one on both phones), a
// whole game by tap where A always answers first and B's socket is watched (nothing of A's answer reaches B before B has
// locked its own), a reload of A mid-question, the same end on both, A's details reaching B, and "Play with ... again"
// after both reload: same pair, no pictures, straight into the game. Screenshots go to $SHOTS.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { answerLab } from '../kit/check/lab-record.mjs';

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
  await answerLab(context, base);
  await context.routeWebSocket(/\/lab-api\/table\//, line(net));
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !(m.text().startsWith('Failed to load resource') && /\/notes\//.test(m.location()?.url ?? ''))) errors.push(`${m.text()} ${m.location()?.url ?? ''}`); }); // /notes/ is the site's feedback button, not served here
  page.on('response', r => { if (r.status() >= 400 && !r.url().includes('/notes/')) errors.push(`${r.status()} ${r.url()}`); });
  return { name, context, page, errors, net };
}
// Tap the card that is option `k` of the question on screen (the bank's order), then wait for the phase to move on.
async function tapOption(page, k) {
  const before = await P(page, () => pairState().phase);
  const n = await P(page, k => { const want = pairCheck.opts()[k]; return pairCheck.cards().indexOf(want); }, k);
  assert.ok(n >= 0, 'the wanted card is on screen');
  await page.locator(`#choices .choice[data-n="${n}"]`).click();
  await until(page, b => pairState().phase !== b, `phase after ${before}`, before);
}
// Round r: A picks r%4 for herself and guesses B right on even rounds; B picks (r+1)%4 and always guesses A right.
const A_SELF = r => r % 4, A_GUESS = r => (r % 2 ? r + 2 : r + 1) % 4, B_SELF = r => (r + 1) % 4, B_GUESS = r => r % 4;

async function rounds(qs, first) {
  for (let r = 0; r < qs.length; r++) {
    // A answers both sides and locks; only then does B.
    await tapOption(A.page, A_SELF(r));
    if (first && r === 0) await shot(A.page, 'a-guess-en');
    await tapOption(A.page, A_GUESS(r));
    await until(A.page, () => pairState().screen === 'wait' || pairState().screen === 'reveal', 'A locked in');
    if (first && r === 0) await shot(A.page, 'a-wait-en');
    if (first && r === 3) {
      // A reloads while waiting for B: A comes back to the same table, the same question, still locked in.
      await A.page.reload();
      await until(A.page, i => pairState().i === i && pairState().phase === 'wait', 'A back after reload', r);
    }
    await new Promise(res => setTimeout(res, 300)); // A's lock is surely at the table and on its way to B
    await tapOption(B.page, B_SELF(r));
    await tapOption(B.page, B_GUESS(r));
    for (const X of [A, B]) await until(X.page, () => pairState().phase === 'reveal', `${X.name} reveal ${r}`);
    if (first && r === 0) { await new Promise(res => setTimeout(res, 1200)); await shot(A.page, 'a-reveal-en'); await shot(B.page, 'b-reveal-tr-320'); }
    for (const X of [A, B]) { await until(X.page, () => !document.getElementById('next').disabled, `${X.name} next ${r}`); await X.page.click('#next'); }
  }
}

const results = [];
const ok = (name, fn) => fn().then(() => { results.push(['ok', name]); console.log(`ok   ${name}`); });
const browser = await chromium.launch();
const A = await phone(browser, 'A', devices['Pixel 7']), B = await phone(browser, 'B', { ...devices['Pixel 7'], viewport: { width: 320, height: 568 }, screen: { width: 320, height: 568 } });
let exit = 0;
try {
  // A has played on one phone before this version: only pair:prefs with the two names.
  await A.page.goto(`${base}/pair/?lang=en`);
  await P(A.page, () => { localStorage.clear(); localStorage.setItem('pair:prefs', JSON.stringify({ v: 1, sound: false, games: 2, names: ['Ada', 'Bo'] })); });
  await A.page.reload();
  await ok('an old save: the two names carry over to one-phone play and A\'s own name', async () => {
    const s = await P(A.page, () => ({ me: JSON.parse(localStorage.getItem('pair:me:v1')), name0: document.getElementById('name0').value, prefs: JSON.parse(localStorage.getItem('pair:prefs')) }));
    assert.equal(s.me.name, 'Ada'); assert.equal(s.name0, 'Ada'); assert.equal(s.prefs.games, 2);
  });

  // A makes a table and picks teal.
  await A.page.click('#two');
  await A.page.locator('#swMe .swatch').nth(1).click();
  await shot(A.page, 'a-setup-en');
  await A.page.click('#make');
  await until(A.page, () => /^[A-Z]{4}$/.test(document.getElementById('codeShown').textContent) && !document.getElementById('codeBox').hidden, 'a code');
  const code = await P(A.page, () => document.getElementById('codeShown').textContent);
  await A.page.click('#shareGo');
  const link = await P(A.page, () => window.__sharedLink?.url ?? '');
  assert.ok(link.includes(`room=${code}`), `shared link ${link}`);
  await shot(A.page, 'a-code-en');

  // B has never opened the page: from the link, B gives a name and also picks teal, then joins.
  await B.page.goto(`${base}/pair/?room=${code}&lang=tr`);
  await until(B.page, c => pairState().screen === 'link' && document.getElementById('code').value === c, 'B on the join screen with the code', code);
  await B.page.fill('#myName', 'Bo');
  await B.page.locator('#swMe .swatch').nth(1).click();
  await shot(B.page, 'b-join-tr-320');
  await B.page.click('#joinGo');
  for (const X of [A, B]) await until(X.page, () => !document.getElementById('checkBox').hidden, `${X.name} sees the check pictures`);
  await ok('pairing: both phones show the same two check pictures', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => document.getElementById('checkIcons').innerHTML)));
    assert.ok(a.includes('<svg') && a === b);
  });
  await shot(B.page, 'b-check-tr-320');
  await A.page.click('#startGo'); await B.page.click('#startGo');
  for (const X of [A, B]) await until(X.page, () => pairState().screen === 'ask' && pairState().phase === 'answer', `${X.name} in the game`);
  await ok('colours: both picked teal; on both phones A is teal and B is the next free colour, and each phone is tinted its own player\'s colour with the name shown', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => ({ c: pairState().colours, n: pairState().names, tint: pairState().tint, whose: document.getElementById('whoseName').textContent, band: getComputedStyle(document.getElementById('whose')).display }))));
    assert.deepEqual(a.c, ['teal', 'violet']); assert.deepEqual(b.c, a.c);
    assert.deepEqual(a.n, ['Ada', 'Bo']); assert.deepEqual(b.n, a.n);
    assert.equal(a.whose, 'Ada'); assert.equal(b.whose, 'Bo'); assert.notEqual(a.band, 'none');
    assert.ok(a.tint && b.tint && a.tint !== b.tint, `${a.tint} ${b.tint}`);
  });
  await shot(A.page, 'a-ask-en'); await shot(B.page, 'b-ask-tr-320');

  const qs = await P(A.page, () => pairState().qs);
  await ok('both phones drew the same questions', async () => assert.deepEqual(await P(B.page, () => pairState().qs), qs));
  await rounds(qs, true);
  await ok('a reload mid-question: A came back at the same table and question and kept its locked answers (the game went on to the end)', async () => {
    assert.equal(await P(A.page, () => pairState().screen), 'end');
  });
  await ok('peek: nothing B\'s socket got before B locked a question carries A\'s open for it; A\'s lock did arrive first', async () => {
    const moves = []; // [direction, seat, kind, round]
    for (const [dir, text] of B.net.wire) {
      const q = JSON.parse(text);
      if (dir === 'sent' && q.t === 'm') moves.push(['sent', 1, q.m[0], q.m[1]]);
      if (dir === 'got' && q.t === 'm') moves.push(['got', q.s, q.m[0], q.m[1]]);
      if (dir === 'got' && q.t === 'you') for (const m of q.log) moves.push(['got', m[0], m[1], m[2]]);
    }
    for (let r = 0; r < qs.length; r++) {
      const myLock = moves.findIndex(m => m[0] === 'sent' && m[2] === 3 && m[3] === r);
      assert.ok(myLock >= 0, `B never locked ${r}`);
      const early = moves.slice(0, myLock).filter(m => m[0] === 'got' && m[1] !== 1 && m[2] === 4 && m[3] === r);
      assert.deepEqual(early, [], `A's open for ${r} reached B before B locked`);
      assert.ok(moves.slice(0, myLock).some(m => m[0] === 'got' && m[1] !== 1 && m[2] === 3 && m[3] === r), `A's lock for ${r} had not reached B: the order was not tested`);
    }
  });
  await ok('the server never got a name, colour or detail: no frame from either phone holds one in the clear, and both seats are "Friend"', async () => {
    const all = [...A.net.wire, ...B.net.wire].map(w => w[1]).join('\n');
    for (const w of ['Ada', '"Bo"', 'teal', 'violet', 'cooks']) assert.ok(!all.includes(w), w);
    const t = [...tables.values()][0], kept = await t.ctx.storage.get('table');
    assert.ok(!kept || JSON.stringify(kept).match(/Friend/), 'seat names');
  });
  await ok('the same end on both phones', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => pairState().result)));
    assert.equal(a.score, 12); assert.deepEqual(b, a);
  });
  await shot(A.page, 'a-end-en'); await shot(B.page, 'b-end-tr-320');

  // A goes on: what we found out, then the few facts about herself (asked once), then her sheet about B.
  await A.page.click('#learnedGo'); await until(A.page, () => pairState().screen === 'learned', 'learned');
  await shot(A.page, 'a-learned-en');
  await A.page.click('#learnedNext'); await until(A.page, () => pairState().screen === 'about', 'about');
  await A.page.locator('#ages .chip').nth(2).click(); await A.page.locator('#tags .chip').nth(3).click();
  await shot(A.page, 'a-about-en');
  await A.page.click('#aboutSave'); await until(A.page, () => pairState().screen === 'teaser', 'teaser');
  await A.page.click('#sheetGo'); await until(A.page, () => pairState().screen === 'sheet', 'sheet');
  await shot(A.page, 'a-sheet-en');
  await ok('A\'s details reach B (sealed), and B keeps them with the pair', async () => {
    await until(B.page, () => (JSON.parse(localStorage.getItem('pair:pairs:v1'))?.pairs[0]?.details?.tags ?? []).includes('cooks'), 'B has A\'s details');
  });
  await B.page.click('#learnedGo'); await B.page.click('#learnedNext');
  await until(B.page, () => pairState().screen === 'about', 'B about');
  await shot(B.page, 'b-about-tr-320');
  await B.page.click('#aboutSkip'); await until(B.page, () => pairState().screen === 'teaser', 'B teaser');
  await B.page.click('#sheetGo'); await until(B.page, () => pairState().screen === 'sheet', 'B sheet');
  await shot(B.page, 'b-sheet-tr-320');
  await ok('each sheet names the other player and has ideas', async () => {
    for (const X of [A, B]) assert.ok(await P(X.page, () => document.querySelectorAll('#ideas li b').length >= 3));
  });

  // Both leave, reload, and play again by one tap.
  for (const X of [A, B]) { await X.page.click('#sheetNext'); await X.page.click('#endMenu'); await until(X.page, () => pairState().screen === 'menu' && !location.search.includes('room='), `${X.name} menu`); await X.page.reload(); }
  await ok('remembered pairs survive a reload: each menu offers "Play with <name> again"', async () => {
    assert.match(await P(A.page, () => document.querySelector('#pairsMenu button')?.textContent ?? ''), /Bo/);
    assert.match(await P(B.page, () => document.querySelector('#pairsMenu button')?.textContent ?? ''), /Ada/);
  });
  await shot(A.page, 'a-menu-pairs-en'); await shot(B.page, 'b-menu-pairs-tr-320');
  await A.page.click('#pairsMenu button'); await B.page.click('#pairsMenu button');
  for (const X of [A, B]) await until(X.page, () => pairState().screen === 'ask' && pairState().phase === 'answer', `${X.name} back in a game`);
  await ok('playing again: same pair id, the pair\'s own table, no check pictures, straight into the game', async () => {
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => pairState().link)));
    assert.equal(a.mode, 'pair'); assert.equal(a.pair, b.pair); assert.notEqual(a.code, code); assert.equal(a.code, b.code);
  });
  // Play again on the pair's own table: finish this game, A taps Play again first and waits, then B.
  const both = async (fn, what) => { for (const X of [A, B]) await until(X.page, fn, `${X.name} ${what}`); };
  const fresh = async (game, what) => {
    await both(() => pairState().screen === 'ask' && pairState().phase === 'answer' && pairState().i === 0, what);
    const [a, b] = await Promise.all([A, B].map(X => P(X.page, () => ({ game: pairState().link.game, qs: pairState().qs, code: pairState().link.code }))));
    assert.ok(a.game > game, `${what}: game ${a.game} after ${game}`); assert.deepEqual(b, a);
    return a;
  };
  let now = await P(A.page, () => ({ game: pairState().link.game, qs: pairState().qs }));
  await rounds(now.qs, false);
  await both(() => pairState().screen === 'end', 'end of the second game');
  await A.page.click('#learnedGo'); await A.page.click('#learnedNext'); await A.page.click('#sheetSkip');
  await A.page.click('#again');
  await until(A.page, () => pairState().screen === 'link', 'A waits for B');
  await A.page.waitForTimeout(1500);
  await ok('Play again: while A waits for B\'s tap, the screen says so', async () => {
    assert.match(await P(A.page, () => document.getElementById('linkStatus').textContent), /Bo/);
  });
  await B.page.click('#learnedGo'); await B.page.click('#learnedNext'); await B.page.click('#sheetSkip'); await B.page.click('#again');
  now = await fresh(now.game, 'a new game after Play again');
  await ok('Play again on the pair\'s table: a new game for both, from question 1', async () => assert.ok(now.qs.length === 8));
  await rounds(now.qs, false);
  await both(() => pairState().screen === 'end', 'end of the third game');
  // Both leave and reload; A taps "Play with Bo again" first, B two seconds later. The table still holds the finished game.
  for (const X of [A, B]) { await X.page.click('#learnedGo'); await X.page.click('#learnedNext'); await X.page.click('#sheetSkip'); await X.page.click('#endMenu'); await X.page.reload(); }
  await A.page.click('#pairsMenu button'); await A.page.waitForTimeout(2000); await B.page.click('#pairsMenu button');
  now = await fresh(now.game, 'a new game after both came back to a finished table');
  await ok('coming back to the pair\'s table after a finished game, one phone well after the other: a new game for both', async () => assert.ok(now.qs.length === 8));
  await ok('Skip on "about you" keeps details given before', async () => {
    assert.ok((await P(A.page, () => JSON.parse(localStorage.getItem('pair:me:v1')).details?.tags ?? [])).includes('cooks'));
  });
  await ok('no page errors on either phone', async () => { assert.deepEqual([...A.errors, ...B.errors], []); });
} catch (e) {
  exit = 1; console.log(`FAIL ${e.message.split('\n')[0]}`);
  for (const X of [A, B]) await shot(X.page, `fail-${X.name}`).catch(() => {});
  console.log('errors', JSON.stringify([...A.errors, ...B.errors]).slice(0, 800));
} finally {
  await browser.close(); server.close();
}
console.log(`\n${results.length} passed${exit ? ', 1 failed' : ''} (local: the real Table class in this process, no deployed server). Shots: ${SHOTS}`);
process.exit(exit);
