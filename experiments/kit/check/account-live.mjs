// A live check of the optional accounts (games bead lab-72tc) on https://pocketpicnic.party: the deployed site and the
// deployed account Worker, nothing routed or stubbed except the lab's own play records (lab-api, /r, the visit beacons),
// which are aborted so this run is not counted as play. Passkeys come from Chromium's virtual authenticator (CDP).
// It makes exactly ONE account (the live limit is three new accounts per address per day) and deletes it at the end,
// in a finally block, even when a step fails. It prints no token, cookie value, credential id, account id or save body.
//   cd workers/account && npx wrangler tail games-account --format json > <log>   (in the background, optional)
//   PLAYWRIGHT=<dir with playwright> TAIL_LOG=<log> node experiments/kit/check/account-live.mjs
// D1 is read with wrangler (remote) from workers/account, so the run needs wrangler signed in to the account.
// REHEARSE=<persist dir> sends /account-api/* to a local wrangler dev (ACCOUNT_API, default http://127.0.0.1:8790) and
// reads its local D1 instead, so the steps and the cleanup can be tried without spending a live account:
//   cd workers/account && npx wrangler d1 migrations apply games-account --local --persist-to <dir>
//   npx wrangler dev --port 8790 --ip 127.0.0.1 --persist-to <dir>
// FAIL_AFTER_CREATE=1 throws right after the account is made, to show the finally block deletes it.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const SITE = 'https://pocketpicnic.party';
const { chromium } = createRequire(join(resolve(process.env.PLAYWRIGHT ?? '.'), 'x.js'))('playwright');

// One SQL statement against the live database; returns its rows. The command line can hold a credential id, so it is
// never printed; only the rows' counts and sizes are.
const REHEARSE = process.env.REHEARSE, API = process.env.ACCOUNT_API ?? 'http://127.0.0.1:8790';
function d1(sql) {
  const where = REHEARSE ? ['--local', '--persist-to', REHEARSE] : ['--remote'];
  let out;
  // A failed command's message repeats its command line, which can hold an id: only a fixed message leaves here.
  try { out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'games-account', ...where, '--json', '--command', sql], { cwd: join(root, 'workers/account'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch { throw new Error('d1 query failed'); }
  const parsed = JSON.parse(out.slice(out.indexOf('[')));
  return parsed[parsed.length - 1].results;
}

const results = [];
let failed = false;
const step = (label, ok) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${label}`); console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); if (!ok) throw new Error(label); };
const note = text => { results.push(`note ${text}`); console.log(`note ${text}`); };

// Values that must never reach the Worker's logs; kept in memory only, and compared as booleans at the end.
const secrets = { tokens: new Set(), credentialIds: new Set(), bodies: new Set(), account: null };
const b64url = s => s.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

const storage = page => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
const settled = page => page.waitForFunction(() => window.youState && !window.youState().busy && window.youState().view !== 'none', null, { timeout: 30000 });
const you = page => page.evaluate(() => window.youState());
const status = page => page.textContent('#status');
async function openYou(page) { await page.goto(`${SITE}/you/`, { waitUntil: 'domcontentloaded' }); await settled(page); return you(page); }
async function bringIn(page) { const s = await openYou(page); if (!(await page.isVisible('#bring'))) return s; await page.click('#bring'); await settled(page); return you(page); }
// A press that may need the passkey again (the session's last passkey use is over five minutes old): the page confirms
// and asks for a second press. Returns whether it did.
async function press(page, target) {
  const locate = () => (typeof target === 'string' ? page.locator(target) : target());
  await locate().click(); await settled(page);
  if (!/Confirmed. Press again to finish/.test(await status(page))) return false;
  await locate().click(); await settled(page);
  return true;
}

// CHROME: a Chromium binary to use when this Playwright's own build is not installed.
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const errors = [];
async function device() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  context.accountCalls = [];
  context.on('request', req => {
    const url = new URL(req.url());
    if (url.origin !== SITE || !url.pathname.startsWith('/account-api/')) return;
    context.accountCalls.push(`${req.method()} ${url.pathname}`);
    if (req.method() === 'PUT') { try { const b = JSON.parse(req.postData() ?? '{}').body; if (typeof b === 'string' && b.length >= 16) secrets.bodies.add(b); } catch { /* not JSON */ } }
  });
  // The lab's play records and visit beacons only, answered empty as the local checks do: this run is not play.
  await context.route(u => (u.origin === SITE && (u.pathname.startsWith('/lab-api/') || u.pathname === '/r')) || u.hostname === 'human.adamwhite.work' || u.hostname === 'static.cloudflareinsights.com', route => route.fulfill({ status: 204, body: '' }));
  if (REHEARSE) await context.route(`${SITE}/account-api/**`, async route => {
    const req = route.request(), url = new URL(req.url());
    const res = await fetch(`${API}${url.pathname}`, { method: req.method(), headers: await req.allHeaders(), body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() });
    const out = {}; res.headers.forEach((v, k) => { out[k] = v; });
    const cookie = res.headers.getSetCookie(); if (cookie.length) out['set-cookie'] = cookie.join('\n');
    return route.fulfill({ status: res.status, headers: out, body: Buffer.from(await res.arrayBuffer()) });
  });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  const auth = {
    list: async () => (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials,
    add: async raw => cdp.send('WebAuthn.addCredential', { authenticatorId, credential: raw }),
    remove: async raw => cdp.send('WebAuthn.removeCredential', { authenticatorId, credentialId: raw.credentialId }).catch(() => {}),
  };
  return { context, page, auth };
}
// Two virtual authenticators holding one passkey count apart (a synced passkey does not), and the server refuses a
// counter that went back. Before a device uses the shared passkey, its copy is moved ahead of every earlier use.
let counter = 1000;
async function freshen(dev, raw) { await dev.auth.remove(raw); await dev.auth.add({ ...raw, signCount: counter }); counter += 1000; }
const cookieOf = async context => (await context.cookies(SITE)).find(c => c.name === '__Host-acct');
const seed = (page, entries) => page.evaluate(entries => { for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, entries);

let made = false, deleted = false, shared = null;
// Every passkey this run saw, for the cleanup (the server opens the account with whichever of them it still holds).
const passkeys = new Map();
const remember = async dev => { for (const raw of await dev.auth.list()) { passkeys.set(raw.credentialId, raw); secrets.credentialIds.add(raw.credentialId); secrets.credentialIds.add(b64url(raw.credentialId)); } };
const devices = [];
const base = {};
try {
  base.bytes = d1('SELECT bytes FROM stored WHERE id = 1')[0]?.bytes;
  base.accounts = d1('SELECT COUNT(*) AS n FROM accounts')[0].n;
  base.madeBy = d1('SELECT COUNT(*) AS n, COALESCE(SUM(n), 0) AS made FROM made_by')[0];
  note(`before: stored.bytes ${base.bytes}, accounts ${base.accounts}, made_by rows ${base.madeBy.n} (sum ${base.madeBy.made})`);

  // 1. A guest on the root page, /you/ and one game: no account request, no cookie, and the header's one Account link.
  const G = await device(); devices.push(G);
  for (const path of ['/', '/you/', '/kitchen/']) { await G.page.goto(`${SITE}${path}`, { waitUntil: 'load' }); await G.page.waitForTimeout(1000); }
  step(`guest: no request to /account-api/ (${G.context.accountCalls.length})`, G.context.accountCalls.length === 0);
  step('guest: no account cookie', (await cookieOf(G.context)) === undefined);
  await G.page.goto(`${SITE}/`, { waitUntil: 'load' });
  const links = await G.page.locator('a[href="/you/"]').count(), topLinks = await G.page.locator('header a#acct[href="/you/"]').count();
  step(`guest: the root page has one link to /you/, in its header (${links}, ${topLinks})`, links === 1 && topLinks === 1);
  note(`guest: header Account link visible: ${await G.page.isVisible('header a#acct')}`);
  await G.context.close(); devices.length = 0;

  // 2. Browser A: harmless saves, then an account made on /you/.
  const A = await device(); devices.push(A);
  await A.page.goto(`${SITE}/kit/i18n.js`);
  await seed(A.page, { 'lantern-night': '6', 'lantern-start': '1', 'kitchen-save': '{"day":3}', 'kit:music': '0' });
  step('A: /you/ shows the guest view', (await openYou(A.page)).view === 'guest');
  made = true; // from the press on: the finally block deletes whatever account this run may have made
  await A.page.click('#create'); await settled(A.page);
  await remember(A);
  if (process.env.FAIL_AFTER_CREATE) throw new Error('forced failure after the account was made');
  const a1 = await you(A.page);
  step(`A: account made and its saves sent (view ${a1.view}, sent ${a1.last?.sent})`, a1.view === 'account' && a1.last.sent.includes('lantern') && a1.last.sent.includes('kitchen'));
  const ca = await cookieOf(A.context);
  if (ca) secrets.tokens.add(ca.value);
  step(`A: cookie __Host-acct is HttpOnly, Secure, SameSite=Strict, path / and lasts about 90 days`, !!ca && ca.httpOnly && ca.secure && ca.sameSite === 'Strict' && ca.path === '/' && Math.abs(ca.expires * 1000 - Date.now() - 90 * 86400_000) < 3600_000);
  const state = await A.page.evaluate(async () => (await fetch('/account-api/state', { cache: 'no-store' })).json());
  step(`A: state lists the groups sent (${state.groups.map(g => g.slug).sort().join(', ')}) and one passkey`, ['lantern', 'kitchen', 'site'].every(s => state.groups.some(g => g.slug === s)) && state.passkeys === 1);
  [shared] = await A.auth.list();
  step('A: the passkey is discoverable and belongs to pocketpicnic.party', shared.isResidentCredential && shared.rpId === 'pocketpicnic.party');
  secrets.account = d1(`SELECT account_id FROM credentials WHERE credential_id = '${b64url(shared.credentialId)}'`)[0]?.account_id ?? null;
  step('D1: the passkey is stored and names one account', typeof secrets.account === 'string');

  // 4. Browser B, a fresh context with the same passkey: signs in, sees the games waiting, brings them in; plays on, and
  //    the root page sends it; A brings it in.
  const B = await device(); devices.push(B);
  await freshen(B, shared);
  await B.page.goto(`${SITE}/kit/i18n.js`);
  await seed(B.page, { 'night-vine:save': '{"day":2}' });
  step('B: starts as a guest, with no account request', (await openYou(B.page)).view === 'guest' && B.context.accountCalls.length === 0);
  await B.page.click('#signin'); await settled(B.page);
  const b0 = await you(B.page);
  const cb = await cookieOf(B.context);
  if (cb) secrets.tokens.add(cb.value);
  step(`B: signed in; the games wait for Bring (waiting ${b0.last?.waiting}); no game written yet`, b0.view === 'account' && b0.last.waiting.includes('lantern') && b0.last.waiting.includes('kitchen') && (await storage(B.page))['lantern-night'] === undefined);
  await B.page.click('#bring'); await settled(B.page);
  const b1 = await you(B.page), bs = await storage(B.page);
  step(`B: brought them in (taken ${b1.last?.taken})`, b1.last.taken.includes('lantern') && bs['lantern-night'] === '6' && bs['kitchen-save'] === '{"day":3}' && bs['kit:music'] === '0' && bs['night-vine:save'] === '{"day":2}');
  // 6. A second passkey on B, then removed, within five minutes of B's sign-in, so each takes one press (the two-press
  //    path for an older session cannot be made live). B's authenticator already holds the shared passkey, which the
  //    browser refuses to make twice, so the copy is taken off B first (as a second device's own passkey would be new).
  const s6 = B.context.accountCalls.length;
  await B.auth.remove(shared);
  step('B: adding a passkey took one press', !(await press(B.page, '#add')));
  step(`B: a second passkey added; the list shows 2 (status "${await status(B.page)}")`, (await B.page.evaluate(() => window.youState().last.passkeys)) === 2 && (await B.page.locator('#keys li').count()) === 2);
  step('B: the passkey rows show dates and Remove, no ids', (await B.page.locator('#keys li').allTextContents()).every(r => /Passkey added/.test(r) && /Remove/.test(r) && ![...secrets.credentialIds].some(id => r.includes(id))));
  await remember(B);
  step('B: removing it took one press', !(await press(B.page, () => B.page.locator('#keys li').last().locator('button.remove'))));
  step(`B: removed it; one passkey left, with no Remove (calls ${B.context.accountCalls.slice(s6).join(', ')})`, (await B.page.evaluate(() => window.youState().last.passkeys)) === 1 && (await B.page.locator('#keys button.remove').count()) === 0 && (await you(B.page)).view === 'account');

  await B.page.evaluate(() => localStorage.setItem('lantern-night', '7'));
  const bc = B.context.accountCalls.length;
  await B.page.goto(`${SITE}/`, { waitUntil: 'load' });
  await B.page.waitForFunction(() => JSON.parse(localStorage.getItem('hub:acct') || '{}').groups?.lantern?.v >= 2, null, { timeout: 20000 });
  step(`B: playing on is sent from the root page (${B.context.accountCalls.slice(bc).join(', ')})`, B.context.accountCalls.slice(bc).includes('PUT /account-api/group/lantern'));
  const aj = await bringIn(A.page);
  step(`A: brings B's night 7 in (taken ${aj.last.taken})`, aj.last.taken.includes('lantern') && (await storage(A.page))['lantern-night'] === '7');

  // 5. Lantern changed on both: the card shows on B's /you/ load; Keep and Use each do what they say.
  for (const [pick, mine, theirs, want] of [['keep', '11', '9', '11'], ['use', '12', '14', '14']]) {
    await A.page.evaluate(n => localStorage.setItem('lantern-night', n), theirs);
    await B.page.evaluate(n => localStorage.setItem('lantern-night', n), mine);
    const a0 = await bringIn(A.page);
    step(`${pick}: A's night ${theirs} is sent (sent ${a0.last.sent})`, a0.last.sent.includes('lantern') && a0.last.conflicts.length === 0);
    const c = await openYou(B.page);
    step(`${pick}: B's /you/ shows the Lantern card on load and overwrote nothing`, c.last.conflicts.map(x => x.slug).join() === 'lantern' && (await storage(B.page))['lantern-night'] === mine);
    const card = B.page.locator('.conflict[data-slug="lantern"]');
    step(`${pick}: the card shows both nights`, (await card.locator('.here').textContent()).includes(`night ${mine}`) && (await card.locator('.there').textContent()).includes(`night ${theirs}`));
    await card.locator(pick === 'keep' ? 'button.keep' : 'button.use').click(); await settled(B.page);
    step(`${pick}: B has night ${want} and no card`, (await storage(B.page))['lantern-night'] === want && (await B.page.evaluate(() => window.youState().last.conflicts.length)) === 0);
    const a = await bringIn(A.page);
    step(`${pick}: A syncs to night ${want} with no card`, (await storage(A.page))['lantern-night'] === want && a.last.conflicts.length === 0);
  }

  // 7. B signs out: every save stays, the cookie and the record go.
  const before = await storage(B.page);
  await B.page.click('#signout'); await settled(B.page);
  const after = await storage(B.page);
  step('B: signed out, a guest again', (await you(B.page)).view === 'guest');
  step('B: the cookie is gone', (await cookieOf(B.context)) === undefined);
  step('B: every save stays, only hub:acct goes', Object.keys(before).filter(k => k !== 'hub:acct').every(k => after[k] === before[k]) && after['hub:acct'] === undefined);

  // 3. A near-cap write from A's signed-in page (last, so no device brings this test group in): 400,000 characters fit in
  //    one D1 statement, one more is refused. The account delete below removes the group.
  await openYou(A.page);
  const put = n => A.page.evaluate(async n => (await fetch('/account-api/group/zz-check', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Account-Tag': JSON.parse(localStorage.getItem('hub:acct')).account }, body: JSON.stringify({ base: 0, body: 'j' + 'a'.repeat(n - 1) }) })).status, n);
  secrets.bodies.add('j' + 'a'.repeat(63));
  const near = await put(390_000);
  step(`A: PUT zz-check with a 390,000-character body answers ${near}`, near === 200);
  const over = await put(400_001);
  step(`A: PUT zz-check with a 400,001-character body answers ${over}`, over === 413);

  // 8. A deletes the account: the page asks once, then the passkey (the session is likely over five minutes old).
  const aBefore = await storage(A.page);
  await A.page.click('#delete');
  step('A: delete asks once first', await A.page.isVisible('#confirm'));
  await freshen(A, shared);
  const twiceD = await press(A.page, '#confirmYes');
  note(`delete: needed the passkey again and a second press: ${twiceD}`);
  step(`A: deleted, a guest again (view ${(await you(A.page)).view})`, (await you(A.page)).view === 'guest');
  deleted = true;
  step('A: the cookie is gone', (await cookieOf(A.context)) === undefined);
  const aAfter = await storage(A.page);
  step('A: every save stays, only hub:acct goes', Object.keys(aBefore).filter(k => k !== 'hub:acct').every(k => aAfter[k] === aBefore[k]) && aAfter['hub:acct'] === undefined);
  step(`no page errors (${errors.length})`, errors.length === 0);
} catch (error) {
  failed = true;
  if (!results.at(-1)?.startsWith('FAIL')) console.log(`FAIL ${error.message.split('\n')[0]}`);
} finally {
  // Whatever happened, the account this run made goes: a fresh context signs in with each passkey this run saw (the
  // server refuses the ones it does not hold) and deletes. A fresh sign-in counts as a confirm, so one press does.
  if (made && !deleted) {
    for (const raw of passkeys.values()) {
      try {
        const C = await device(); devices.push(C);
        await freshen(C, raw);
        await C.page.goto(`${SITE}/you/`, { waitUntil: 'domcontentloaded' });
        const r = await C.page.evaluate(async () => { const m = await import('/kit/account.js'); await m.signIn(); try { await m.deleteAccount(); } catch (e) { if (!e.confirmed) throw e; await m.deleteAccount(); } return 'deleted'; });
        deleted = r === 'deleted';
        console.log(`cleanup: account deleted by a fresh sign-in: ${deleted}`);
        if (deleted) break;
      } catch (error) { console.log(`cleanup: sign-in and delete failed: ${error.message.split('\n')[0]}`); }
    }
    if (!passkeys.size) console.log('cleanup: no passkey was made, so no account to delete');
    if (passkeys.size && !deleted) console.log('cleanup: THE ACCOUNT MAY STILL EXIST; delete it by hand before another run');
  }
  for (const d of devices) await d.context.close().catch(() => {});
  await browser.close();
}

// D1 after: nothing of the account in any table, and the site's byte count back where it started.
try {
  if (secrets.account) {
    const id = secrets.account.replaceAll("'", "''");
    const left = Object.fromEntries(['accounts|id', 'credentials|account_id', 'sessions|account_id', '"groups"|account_id', 'challenges|account_id'].map(t => { const [table, col] = t.split('|'); return [table, d1(`SELECT COUNT(*) AS n FROM ${table} WHERE ${col} = '${id}'`)[0].n]; }));
    try { step(`D1: no row of the account is left (${JSON.stringify(left)})`, Object.values(left).every(n => n === 0)); } catch { failed = true; }
  }
  const bytes = d1('SELECT bytes FROM stored WHERE id = 1')[0]?.bytes;
  try { step(`D1: stored.bytes is back to ${base.bytes} (${bytes})`, bytes === base.bytes); } catch { failed = true; }
  const madeBy = d1('SELECT COUNT(*) AS n, COALESCE(SUM(n), 0) AS made FROM made_by')[0];
  note(`after: accounts ${d1('SELECT COUNT(*) AS n FROM accounts')[0].n} (before ${base.accounts}); made_by rows ${madeBy.n} (sum ${madeBy.made}), a day-scoped count the cron deletes after midnight UTC`);
} catch (error) { failed = true; console.log(`FAIL D1 read: ${error.message.split('\n')[0]}`); }

// The Worker's logs (wrangler tail): no token, cookie value, credential id, account id or save body. Booleans only.
if (process.env.TAIL_LOG) {
  await new Promise(r => setTimeout(r, 15000));
  const log = await readFile(process.env.TAIL_LOG, 'utf8');
  const events = (log.match(/"outcome"/g) ?? []).length;
  const has = list => [...list].some(v => v && log.includes(v));
  console.log(`logs: events seen ${events > 0} (${events})`);
  const cookieInLog = has(secrets.tokens) || /__Host-acct=[A-Za-z0-9_-]{8}/.test(log);
  console.log(`logs: contain a session token or Set-Cookie value: ${cookieInLog}`);
  console.log(`logs: contain a credential id: ${has(secrets.credentialIds)}`);
  console.log(`logs: contain the account id: ${has([secrets.account])}`);
  console.log(`logs: contain a request body: ${has(secrets.bodies)}`);
  if (events === 0 || cookieInLog || has(secrets.credentialIds) || has([secrets.account]) || has(secrets.bodies)) failed = true;
}
console.log(failed ? 'live check FAILED' : 'live check passed');
process.exit(failed ? 1 : 0);
