// Browser runs of the optional accounts (games bead lab-72tc): /you/, kit/account.js and the account Worker, with real
// passkeys from Chromium's virtual authenticator (CDP WebAuthn). The site is the real Worker module (createHandler) on
// the real origin, https://pocketpicnic.party, through Playwright routing, as check/move.mjs does; /account-api/* goes
// to a local run of workers/account (wrangler dev), so the RP ID and origin are the production ones and the cookie is
// the browser's own.
//   cd workers/account && npx wrangler d1 migrations apply games-account --local --persist-to <dir>
//   npx wrangler dev --port 8790 --ip 127.0.0.1 --persist-to <dir>
//   PW_CHROMIUM=<playwright dir> ACCOUNT_API=http://127.0.0.1:8790 ACCOUNT_DB=<dir> node experiments/kit/check/account.mjs
// PW_WEBKIT=<dir> adds WebKit: the guest checks, and the passkey run with Playwright's context.credentials (WebKit has no CDP).
import { createRequire } from 'node:module';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { createHandler } from '../../../src/worker.mjs';
import { decodeBody } from '../account-sync.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const SITE = 'https://pocketpicnic.party';
const API = process.env.ACCOUNT_API ?? 'http://127.0.0.1:8790';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };
const ASSETS = {
  async fetch(request) {
    let path = normalize(decodeURIComponent(new URL(request.url).pathname));
    if (path.endsWith('/')) path += 'index.html';
    try { return new Response(await readFile(join(root, 'experiments', path)), { headers: { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' } }); }
    catch { return new Response('Not found', { status: 404 }); }
  },
};
const env = { ASSETS, VISITS: { writeDataPoint() {} } };
// /you/'s own Content-Security-Policy (experiments/you/_headers; the static files carry it in production), so a page
// that needs more than the policy allows fails here: every violation is a page error below.
const YOU_CSP = /Content-Security-Policy: (.+)/.exec(await readFile(join(root, 'experiments/you/_headers'), 'utf8'))[1].trim();
const handler = createHandler([], [], null);

// Every request of a context: the account server's go to wrangler dev with their own headers (Origin, Cookie), the
// rest to the site Worker. Requests to /account-api/ are counted per context.
function holdAnswer(context, path) { const h = { path }; const seen = new Promise(r => { h.seen = r; }); h.gone = new Promise(r => { h.go = r; }); context.hold = h; return { seen, go: h.go }; }
async function serve(context) {
  context.accountCalls = [];
  await context.route(`${SITE}/**`, async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.pathname.startsWith('/account-api/')) {
      context.accountCalls.push(`${req.method()} ${url.pathname}`);
      const headers = await req.allHeaders();
      // WebKit stores the cookie (context.cookies() has it) but a routed request's headers never show it, so the jar's
      // cookies for this address are added here, as the network layer would. Chromium shows them itself.
      if (!headers.cookie) { const jar = await context.cookies(req.url()); if (jar.length) headers.cookie = jar.map(c => `${c.name}=${c.value}`).join('; '); }
      const res = await fetch(`${API}${url.pathname}`, { method: req.method(), headers, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() });
      const out = {}; res.headers.forEach((v, k) => { out[k] = v; });
      // context.hold: one answer kept back, as on a slow line ({ path, seen, go }: seen resolves here, go lets it on).
      const hold = context.hold; if (hold?.path === url.pathname) { context.hold = null; hold.seen(); await hold.gone; }
      const cookie = res.headers.getSetCookie(); if (cookie.length) out['set-cookie'] = cookie.join('\n');
      return route.fulfill({ status: res.status, headers: out, body: Buffer.from(await res.arrayBuffer()) });
    }
    if (url.pathname.startsWith('/lab-api/') || url.pathname === '/r' || url.pathname.startsWith('/notes/')) return route.fulfill({ status: 404, body: '' });
    const res = await handler.fetch(new Request(req.url(), { method: req.method(), headers: req.headers() }), env);
    const headers = Object.fromEntries(res.headers);
    if (url.pathname.startsWith('/you/')) headers['content-security-policy'] = YOU_CSP;
    if (res.status >= 300 && res.status < 400) return route.fulfill({ status: res.status, headers });
    return route.fulfill({ status: res.status, headers, body: Buffer.from(await res.arrayBuffer()) });
  });
  await context.route('https://human.adamwhite.work/**', route => route.fulfill({ status: 204, body: '' }));
  await context.addInitScript(() => addEventListener('securitypolicyviolation', e => console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`)));
  await context.route('https://static.cloudflareinsights.com/**', route => route.fulfill({ status: 204, body: '' }));
}

// Read the local D1 the dev server writes (wrangler --persist-to).
async function readDb(read) {
  const dir = join(process.env.ACCOUNT_DB, 'v3/d1/miniflare-D1DatabaseObject');
  const file = (await readdir(dir)).find(f => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
  const db = new DatabaseSync(join(dir, file), { readOnly: true });
  try { return read(db); }
  finally { db.close(); }
}
const dbCounts = () => readDb(db => Object.fromEntries(['accounts', 'credentials', 'sessions', 'groups'].map(t => [t, db.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get().n])));

// Use Exile's own writer, fallback reader and album. An omitted database on the second device alone would not prove
// privacy. Bringing in a save can skip an uploaded database that was never opened on this device. Inspect the copies too.
const writeHousehold = page => page.evaluate(async () => {
  const { createWorld, addPlayer, tick } = await import('/exile/frontier/simulation.js');
  const { newSave } = await import('/exile/frontier/archive.js');
  const { access } = await import('/exile/frontier/plates.js');
  const { settle } = await import('/exile/hf/playback.js');
  const { cabinet } = await import('/exile/hf/cabinet.js');
  const files = await cabinet(1);
  const head = await files.save(settle({ seed: 731, difficulty: 'hearth' }));
  if (!head.full || head.seed !== 731) return false;
  const world = createWorld({ seed: 87201 }), save = newSave(1);
  addPlayer(world, 'p1');
  for (let i = 0; i < 300; i++) {
    tick(world, {});
    if (i === 99 || i === 299) { const error = save(world); if (error) throw new Error(error); }
  }
  localStorage.setItem('exile:alder:lastParty', 'fixture');
  localStorage.setItem('exile:alder:story', JSON.stringify('choice'));
  const image = new Blob(['local fixture']);
  await access('keep', { image, thumb: image });
  return (await access('list')).length === 1;
});
const restoredHousehold = page => page.evaluate(async () => {
  const { loadSlot } = await import('/exile/frontier/archive.js');
  const key = 'exile:alder:slot-1', current = localStorage.getItem(key), first = loadSlot(1);
  if (!current || first?.w.seed !== 87201 || first.w.tick !== 300 || first.backup) return false;
  if (localStorage.getItem('exile:alder:story') !== null) return false;
  if (localStorage.getItem('exile:alder:lastParty') !== null || (await indexedDB.databases()).some(d => ['exile:field-album:v1', 'exile:alder:residents'].includes(d.name))) return false;
  try {
    localStorage.setItem(key, 'interrupted write');
    const older = loadSlot(1);
    return older?.backup && older.w.seed === 87201 && older.w.tick === 100;
  } finally { localStorage.setItem(key, current); }
});
const householdOnly = copy => Object.keys(copy.indexedDB).length === 0
  && Object.keys(copy.localStorage).sort().join() === 'exile:alder:slot-1,exile:alder:slot-1-previous';

// Makes every session's last passkey use old, as five minutes passing would (the dev server's clock cannot be moved), so
// the next delete or passkey change must ask for the passkey again.
async function staleConfirm() {
  const dir = join(process.env.ACCOUNT_DB, 'v3/d1/miniflare-D1DatabaseObject');
  const file = (await readdir(dir)).find(f => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
  const db = new DatabaseSync(join(dir, file));
  try { db.prepare('UPDATE sessions SET confirmed_at = 0').run(); } finally { db.close(); }
}

const storage = page => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
const idb = (page, name) => page.evaluate(name => new Promise(res => { const o = indexedDB.open(name); o.onsuccess = () => { const db = o.result; if (!db.objectStoreNames.length) { db.close(); return res(null); } const tx = db.transaction('saves'); const r = tx.objectStore('saves').getAll(); r.onsuccess = () => { db.close(); res(r.result); }; }; }), name);
const settled = page => page.waitForFunction(() => window.youState && !window.youState().busy && window.youState().view !== 'none', null, { timeout: 20000 });
async function openYou(page) { await page.goto(`${SITE}/you/`, { waitUntil: 'domcontentloaded' }); await settled(page); return page.evaluate(() => window.youState()); }
// /you/ only sends on load; the account's newer saves come in when the player presses Bring them in.
async function bringIn(page) { const s = await openYou(page); if (!(await page.isVisible('#bring'))) return s; await page.click('#bring'); await settled(page); return page.evaluate(() => window.youState()); }

// Two authenticators: Chromium's own virtual authenticator over CDP (the browser's real WebAuthn code), and Playwright's
// context.credentials (1.64), which stands in for navigator.credentials inside the page. The second is the only one
// WebKit has; it checks this site's page code there, not Safari's own passkey code.
const AUTH = {
  async cdp(context, page) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    return {
      list: async () => (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.map(c => ({ id: c.credentialId, rpId: c.rpId, resident: c.isResidentCredential, raw: c })),
      add: async c => cdp.send('WebAuthn.addCredential', { authenticatorId, credential: c.raw }),
      remove: async c => cdp.send('WebAuthn.removeCredential', { authenticatorId, credentialId: c.id }),
    };
  },
  async playwright(context) {
    await context.credentials.install();
    return {
      list: async () => (await context.credentials.get()).map(c => ({ id: c.id, rpId: c.rpId, resident: true, raw: c })),
      add: async c => context.credentials.create(c.rpId, c.raw),
      remove: async c => context.credentials.delete(c.id),
    };
  },
};

async function passkeyRun(name, engine, kind, results) {
  const browser = await engine.launch();
  const step = (label, ok) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name} (${kind} authenticator): ${label}`); assert.ok(ok, label); };
  const errors = [];
  const device = async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await serve(context);
    const page = await context.newPage();
    // WebKit words a request cut off by leaving the page (a preview picture, a body being compressed) as an access
    // control error. A request the page's own policy refuses is caught by the listener below.
    page.on('pageerror', e => { if (!(name === 'webkit' && /^(?:Error: )?(?:Fetch API cannot load|Cannot load blob:).* due to access control checks\.$/.test(e.message ?? String(e)))) errors.push(String(e)); });
    page.on('console', m => { if (/CSP violation|Content Security Policy/.test(m.text())) errors.push(m.text()); });
    if (process.env.CHECK_CONSOLE) page.on('console', m => console.log('console:', m.text()));
    return { context, page, auth: await AUTH[kind](context, page) };
  };
  const seed = (page, entries, db) => page.evaluate(async ([entries, db]) => {
    for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    if (db) await new Promise((res, rej) => { const o = indexedDB.open('small-works-saves-hf4', 1); o.onupgradeneeded = () => o.result.createObjectStore('saves'); o.onsuccess = () => { const tx = o.result.transaction('saves', 'readwrite'); tx.objectStore('saves').put(db, 'slot-1'); tx.oncomplete = () => { o.result.close(); res(); }; tx.onerror = rej; }; });
  }, [entries, db]);
  try {
    // 1. Browser A: a guest with saves opens /you/, sees the guest view and has made no account request; creates an account.
    const A = await device();
    await A.page.goto(`${SITE}/kit/i18n.js`);
    step('A has a full household, a legacy household with a backup and one private photograph', await writeHousehold(A.page));
    await seed(A.page, { 'lantern-night': '6', 'lantern-bank': '240', 'lantern-start': '1', 'kitchen-save': '{"day":3}', 'kit:music': '0', 'hub:opened': '{"lantern":1}', 'hf-lab-player': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'hf-lab-kit-queue': '[{"g":"vine"}]' }, { cast: 'a', turn: 12 });
    step('a guest on /you/ sees the guest view', (await openYou(A.page)).view === 'guest');
    step('a guest made no request to /account-api/', A.context.accountCalls.length === 0);
    step('a guest has no cookie', (await A.context.cookies()).length === 0);
    const full = A.page.locator('#local-games [data-slug="exile-households"]');
    await full.waitFor({ state: 'visible' });
    step('full households link to the in-game exporter and have no generic backup',
      await full.locator('a').getAttribute('href') === '/exile/?households=1' && await full.locator('.local-backup').count() === 0);
    const download = A.page.waitForEvent('download');
    await A.page.click('#local-games [data-slug="exile"] .local-backup');
    const file = await (await download).path();
    step('the old-format Exile file holds only the legacy household and its fallback', householdOnly(JSON.parse(await readFile(file, 'utf8'))));
    const guest = await device();
    await openYou(guest.page);
    await guest.page.locator('#save-file').setInputFiles(file);
    await guest.page.waitForSelector('#local-games [data-slug="exile"]');
    step('a fresh guest can load both household revisions from the file without an account', await restoredHousehold(guest.page) && !guest.context.accountCalls.length);
    await guest.context.close();
    await A.page.click('#create'); await settled(A.page);
    const a1 = await A.page.evaluate(() => window.youState());
    step(`A created an account (view ${a1.view}, sent ${a1.last?.sent}, status "${await A.page.textContent('#status')}", calls ${A.context.accountCalls.join(', ')})`, a1.view === 'account' && a1.last.sent.includes('lantern') && a1.last.sent.includes('smallworks'));
    const cookies = await A.context.cookies();
    step('A has the session cookie: __Host-acct, HttpOnly, Secure, SameSite=Strict, path /', cookies.length === 1 && cookies[0].name === '__Host-acct' && cookies[0].httpOnly && cookies[0].secure && cookies[0].sameSite === 'Strict' && cookies[0].path === '/');
    const afterCreate = await dbCounts();
    step(`the server holds one account, one passkey, one session and A's groups (${JSON.stringify(afterCreate)})`, afterCreate.accounts === 1 && afterCreate.credentials === 1 && afterCreate.sessions === 1 && afterCreate.groups >= 3);
    step('the account distinguishes Alder Valley from the local Unity campaign and private party access',
      await A.page.isVisible('#unity') && /Alder Valley.*field album.*private party access.*Unity/.test(await A.page.textContent('#unity')));
    step('the page lists the kept games', (await A.page.locator('#games li').count()) >= 3);
    const uploaded = await readDb(db => db.prepare('SELECT body FROM "groups" WHERE slug = ?').get('exile'));
    step('the account copy omits the HF household, party reminder, Story mark and album', uploaded && householdOnly(await decodeBody(uploaded.body)));

    // 2. Browser B, another device: its own small save and a Lantern visit with no play; the same passkey (copied
    //    between virtual authenticators, as a synced passkey would be). It signs in and A's saves arrive.
    const B = await device();
    const credentials = await A.auth.list();
    step('A\'s passkey is discoverable (resident) and belongs to pocketpicnic.party', credentials.length === 1 && credentials[0].resident && credentials[0].rpId === 'pocketpicnic.party');
    await B.auth.add(credentials[0]);
    await B.page.goto(`${SITE}/kit/i18n.js`);
    await seed(B.page, { 'night-vine:save': '{"day":2}', 'lantern-start': '1', 'lantern-howto-seen': '1', 'hf-lab-player': 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' });
    step('B starts as a guest', (await openYou(B.page)).view === 'guest' && B.context.accountCalls.length === 0);
    await B.page.click('#signin'); await settled(B.page);
    const b0 = await B.page.evaluate(() => window.youState());
    step(`B signed in; no game of the account's is written until B asks, only the site's settings (waiting ${b0.last?.waiting}, taken ${b0.last?.taken})`, b0.view === 'account' && b0.last.taken.every(g => g === 'site') && b0.last.waiting.includes('lantern') && (await storage(B.page))['lantern-night'] === undefined);
    step('the page asks to close other tabs of those games first', await B.page.isVisible('#waiting') && /Close any other tabs/.test(await B.page.textContent('#waiting')));
    step('B has no household until the player brings it in', b0.last.waiting.includes('exile') && !(await storage(B.page))['exile:alder:slot-1']);
    const recheck = B.context.accountCalls.length;
    await B.page.click('#check'); await settled(B.page);
    step('Check again reads the account and leaves the household waiting', B.context.accountCalls.slice(recheck).includes('GET /account-api/state')
      && await B.page.isVisible('#bring') && !(await storage(B.page))['exile:alder:slot-1']);
    await B.page.click('#bring'); await settled(B.page);
    const b1 = await B.page.evaluate(() => window.youState());
    const bs = await storage(B.page);
    step(`B brought A's games in (taken ${b1.last?.taken}, conflicts ${b1.last?.conflicts?.length})`, b1.view === 'account' && b1.last.conflicts.length === 0 && b1.last.taken.includes('lantern'));
    step('B has A\'s Lantern night, kitchen save and settings', bs['lantern-night'] === '6' && bs['kitchen-save'] === '{"day":3}' && bs['kit:music'] === '0');
    step('B can load both household revisions without A’s party reminder or field album', b1.last.taken.includes('exile') && await restoredHousehold(B.page));
    // B never opened Small Works here, so its database does not exist: it is not created (the game's own open at its
    // version could then fail), and the page says to open the game once first.
    const names = () => B.page.evaluate(async () => (await indexedDB.databases()).map(d => d.name));
    step(`B's database save waits until the game was opened here (openFirst ${b1.last?.openFirst})`, b1.last.openFirst.includes('smallworks') && !(await names()).includes('small-works-saves-hf4') && /Open these games here once/.test(await B.page.textContent('#openFirst')));
    // B opens the game: it creates its database at its own version, empty. Now the account's copy comes in.
    const gameOpen = () => B.page.evaluate(() => new Promise((res, rej) => { const o = indexedDB.open('small-works-saves-hf4', 1); o.onupgradeneeded = () => o.result.createObjectStore('saves'); o.onsuccess = () => { o.result.close(); res('ok'); }; o.onerror = () => rej(o.error?.name); }));
    await gameOpen();
    const b1b = await bringIn(B.page);
    step(`B has A's IndexedDB save once the game was opened (taken ${b1b.last?.taken})`, b1b.last.taken.includes('smallworks') && JSON.stringify(await idb(B.page, 'small-works-saves-hf4')) === '[{"cast":"a","turn":12}]');
    step('the game\'s own open at its version still works after the copy came in', (await gameOpen()) === 'ok');
    step('B keeps its own lab id and gets no lab queue', bs['hf-lab-player'] === 'b'.repeat(32) && bs['hf-lab-kit-queue'] === undefined);
    step('B keeps its own game', bs['night-vine:save'] === '{"day":2}');

    // Visit both devices in turn, without playing. Party used to manufacture a save on every visit.
    for (let visit = 0; visit < 3; visit++) {
      for (const player of [A, B]) {
        await player.page.goto(`${SITE}/party/`);
        await player.page.waitForFunction(() => !!localStorage.getItem('hub:party'));
        const state = await openYou(player.page);
        // A still has B's original Vine copy waiting. No visit-only group may join it or create a conflict.
        step('Party visits and account reloads leave no new choice or save waiting', state.last.choices.length === 0
          && state.last.waiting.every(slug => player === A && slug === 'vine'));
      }
    }

    // 3. Each plays a different game, then both sync (the root page's quiet sync on A, /you/ on B): no conflict.
    await A.page.evaluate(() => localStorage.setItem('kitchen-save', '{"day":4}'));
    await B.page.evaluate(() => localStorage.setItem('night-vine:save', '{"day":3}'));
    const calls = A.context.accountCalls.length;
    await A.page.goto(`${SITE}/`, { waitUntil: 'load' });
    await A.page.waitForFunction(() => JSON.parse(localStorage.getItem('hub:acct') || '{}').groups?.kitchen?.v >= 2, null, { timeout: 15000 });
    step('the root page synced A quietly (state read, kitchen sent)', A.context.accountCalls.slice(calls).includes('GET /account-api/state'));
    step('the root page shows one Account link, top right, visible to a browser with an account, and nothing else about accounts', (await A.page.locator('header.top #acct[href="/you/"]').count()) === 1 && (await A.page.locator('a[href="/you/"]').count()) === 1 && (await A.page.isVisible('#acct')));
    await A.page.evaluate(() => localStorage.setItem('kit:music', '1'));
    await openYou(B.page); // B sends its vine day
    const aCalls = A.context.accountCalls.length;
    await A.page.goto(`${SITE}/`, { waitUntil: 'load' });
    await A.page.waitForFunction(() => /newer saves waiting/.test(document.querySelector('#acct').getAttribute('aria-label')) && document.querySelector('#acct .top-dot').checkVisibility(), null, { timeout: 15000 });
    step('the root page says the account has newer saves, and writes none of them', (await storage(A.page))['night-vine:save'] !== '{"day":3}');
    // The waiting copy is read once, to tell a save from a first visit's defaults; the same version is not read again.
    const reads = from => A.context.accountCalls.slice(from).filter(c => c.startsWith('GET /account-api/group/') && !c.startsWith('GET /account-api/group/misc-'));
    const firstReads = reads(aCalls), again = A.context.accountCalls.length;
    await A.page.goto(`${SITE}/`, { waitUntil: 'load' });
    await A.page.waitForFunction(() => /newer saves waiting/.test(document.querySelector('#acct').getAttribute('aria-label')), null, { timeout: 15000 });
    step('a waiting copy is read once per version', firstReads.length <= 1 && firstReads.every(c => c.endsWith('/vine')) && reads(again).length === 0);
    await openYou(B.page);
    step('a setting changed on A reaches B when /you/ loads, with no Bring', (await storage(B.page))['kit:music'] === '1');
    const b2 = await bringIn(B.page);
    const a2 = await bringIn(A.page);
    step(`different games on each: no conflict (B ${b2.last.conflicts.length}, A ${a2.last.conflicts.length})`, b2.last.conflicts.length === 0 && a2.last.conflicts.length === 0);
    step('A has B\'s new vine day; B has A\'s new kitchen day', (await storage(A.page))['night-vine:save'] === '{"day":3}' && (await bringIn(B.page), (await storage(B.page))['kitchen-save'] === '{"day":4}'));

    // A newer IndexedDB save comes in while a tab on B holds that database open: the write is in place (never blocked
    // by the tab, never a delete that lands when the tab closes), and the save is still there after the tab closes.
    await A.page.evaluate(() => new Promise(res => { const o = indexedDB.open('small-works-saves-hf4'); o.onsuccess = () => { const tx = o.result.transaction('saves', 'readwrite'); tx.objectStore('saves').put({ cast: 'a', turn: 13 }, 'slot-1'); tx.oncomplete = () => { o.result.close(); res(); }; }; }));
    await openYou(A.page);
    const holder = await B.context.newPage();
    await holder.goto(`${SITE}/kit/i18n.js`);
    await holder.evaluate(() => new Promise(res => { const o = indexedDB.open('small-works-saves-hf4'); o.onsuccess = () => { window.held = o.result; res(); }; }));
    const bTook = await bringIn(B.page);
    await holder.close();
    await B.page.waitForTimeout(300);
    step(`a newer database save comes in while another tab holds it open, and stays after that tab closes (taken ${bTook.last.taken})`, bTook.last.taken.includes('smallworks') && JSON.stringify(await idb(B.page, 'small-works-saves-hf4')) === '[{"cast":"a","turn":13}]');

    // Nothing new on either side, IndexedDB save included: a pass writes nothing.
    await bringIn(A.page); await bringIn(B.page);
    const puts = () => [...A.context.accountCalls, ...B.context.accountCalls].filter(c => c.startsWith('PUT')).length;
    const p0 = puts();
    await bringIn(A.page); await bringIn(B.page); await openYou(A.page); await A.page.goto(`${SITE}/`, { waitUntil: 'load' }); await A.page.waitForTimeout(800);
    step(`passes with nothing new send nothing (${puts() - p0} PUTs)`, puts() === p0);

    // The second review's journey: B took Lantern minutes ago, plays on, opens the root page: the play goes to the account
    // at once (it is ahead of what B took), the Account entry does not say a choice is waiting, and A brings it in.
    await B.page.evaluate(() => localStorage.setItem('lantern-night', '7'));
    const bc = B.context.accountCalls.length;
    await B.page.goto(`${SITE}/`, { waitUntil: 'load' });
    await B.page.waitForFunction(() => JSON.parse(localStorage.getItem('hub:acct') || '{}').groups?.lantern?.v >= 2, null, { timeout: 15000 });
    step(`journey: B's play just after its take is sent from the root page (${B.context.accountCalls.slice(bc).join(', ')})`, B.context.accountCalls.slice(bc).includes('PUT /account-api/group/lantern') && !/choice/.test(await B.page.getAttribute('#acct', 'aria-label')));
    const aj = await bringIn(A.page);
    step(`journey: A brings B's night 7 in (taken ${aj.last.taken})`, aj.last.taken.includes('lantern') && (await storage(A.page))['lantern-night'] === '7');

    // 4. The same game changed on both: a conflict on the second to sync, both copies intact, each button does what it says.
    for (let [pick, mine, theirs, want] of [['keep', '11', '9', '11'], ['use', '12', '14', '14']]) {
      await A.page.evaluate(n => localStorage.setItem('lantern-night', n), theirs);
      await B.page.evaluate(n => localStorage.setItem('lantern-night', n), mine);
      const a0 = await bringIn(A.page);
      // A took Lantern minutes ago (in the round before, or the journey): a night ahead of the one it took is playing on, and sent.
      step(`${pick}: A's night ${theirs}, ahead of the night it took, is sent at once (sent ${a0.last.sent}, conflicts ${a0.last.conflicts.length})`, a0.last.sent.includes('lantern') && a0.last.conflicts.length === 0);
      // B's root page says a choice is waiting (both changed), and writes nothing.
      await B.page.goto(`${SITE}/`, { waitUntil: 'load' });
      await B.page.waitForFunction(() => /a choice is waiting/.test(document.querySelector('#acct').getAttribute('aria-label')) && document.querySelector('#acct .top-dot').checkVisibility(), null, { timeout: 15000 });
      step(`${pick}: B's root page says a choice is waiting and keeps B's night`, (await storage(B.page))['lantern-night'] === mine);
      const c = await openYou(B.page);
      step(`${pick}: /you/ shows B the Lantern card on load, without Bring, and nothing was overwritten`, c.last.conflicts.map(x => x.slug).join() === 'lantern' && (await storage(B.page))['lantern-night'] === mine);
      const card = B.page.locator('.conflict[data-slug="lantern"]');
      step(`${pick}: the conflict card shows both sides`, (await card.locator('.here').textContent()).includes(`night ${mine}`) && (await card.locator('.there').textContent()).includes(`night ${theirs}`));
      if (pick === 'keep') {
        // A writes again after B's card was drawn: Keep is refused (409) and the card is drawn again with A's new night.
        theirs = '10';
        await A.page.evaluate(n => localStorage.setItem('lantern-night', n), theirs);
        const ac = A.context.accountCalls.length;
        await A.page.goto(`${SITE}/`, { waitUntil: 'load' });
        for (let i = 0; i < 150 && !A.context.accountCalls.slice(ac).includes('PUT /account-api/group/lantern'); i++) await A.page.waitForTimeout(100);
        step(`keep: A writes night 10 after B's card was drawn (${A.context.accountCalls.slice(ac).join(', ')})`, A.context.accountCalls.slice(ac).includes('PUT /account-api/group/lantern'));
        await card.locator('button.keep').click(); await settled(B.page);
        step(`keep: B's Keep over the card's old version is refused and the card is drawn again (status "${await B.page.textContent('#status')}")`, /changed on another device/.test(await B.page.textContent('#status')) && (await card.locator('.there').textContent()).includes('night 10') && (await storage(B.page))['lantern-night'] === mine);
      }
      await card.locator(pick === 'keep' ? 'button.keep' : 'button.use').click(); await settled(B.page);
      step(`${pick}: B has night ${want} and no conflict`, (await storage(B.page))['lantern-night'] === want && (await B.page.evaluate(() => window.youState().last.conflicts.length)) === 0);
      const a = await bringIn(A.page);
      step(`${pick}: A syncs to night ${want} with no conflict`, (await storage(A.page))['lantern-night'] === want && a.last.conflicts.length === 0);
    }

    // Review round three (H1). B had Grapevine and Sky Kitchen before (it brought them in earlier); A plays both on; a
    // Grapevine tab is open on B when B brings them in. kit/took.js reloads that tab. What a tab that did not reload
    // would write (Grapevine's fresh state) is asked about, not sent; Kitchen played on after the take is sent.
    await A.page.evaluate(() => { localStorage.setItem('grapevine-save', '{"v":1,"opened":6}'); localStorage.setItem('kitchen-save', '{"day":5}'); });
    await openYou(A.page);
    const bg = await bringIn(B.page);
    step(`round three: B brings Grapevine in for the first time (taken ${bg.last.taken})`, bg.last.taken.includes('grapevine') && (await storage(B.page))['grapevine-save'] === '{"v":1,"opened":6}');
    await A.page.evaluate(() => { localStorage.setItem('grapevine-save', '{"v":1,"opened":7}'); localStorage.setItem('kitchen-save', '{"day":6}'); });
    await openYou(A.page);
    const tab = await B.context.newPage();
    await tab.goto(`${SITE}/grapevine/`, { waitUntil: 'load' });
    await tab.evaluate(() => { window.beforeTake = 1; });
    const reloaded = tab.waitForEvent('load', { timeout: 15000 }).then(() => true, () => false);
    const bt = await bringIn(B.page);
    step(`round three: B takes A's Grapevine and Kitchen while a Grapevine tab is open (taken ${bt.last.taken})`, bt.last.taken.includes('grapevine') && bt.last.taken.includes('kitchen'));
    step('round three: kit/took.js reloaded the open Grapevine tab', (await reloaded) && (await tab.evaluate(() => window.beforeTake)) === undefined);
    step('round three: the take is recorded as a game this device had', JSON.parse((await storage(B.page))['hub:acct']).groups.grapevine.had === true);
    await tab.close();
    await B.page.evaluate(() => { localStorage.setItem('grapevine-save', '{"v":1,"opened":1}'); localStorage.setItem('kitchen-save', '{"day":7}'); });
    const rc = B.context.accountCalls.length;
    await B.page.goto(`${SITE}/`, { waitUntil: 'load' });
    await B.page.waitForFunction(() => /a choice is waiting/.test(document.querySelector('#acct').getAttribute('aria-label')) && document.querySelector('#acct .top-dot').checkVisibility(), null, { timeout: 15000 });
    const rcalls = B.context.accountCalls.slice(rc);
    step(`round three: Kitchen played on is sent; Grapevine's fresh state is not, and the Account entry says a choice is waiting (${rcalls.join(', ')})`, rcalls.includes('PUT /account-api/group/kitchen') && !rcalls.includes('PUT /account-api/group/grapevine'));
    const gc = await openYou(B.page);
    step(`round three: /you/ shows the Grapevine card (${gc.last.conflicts.map(c => c.slug)})`, gc.last.conflicts.map(c => c.slug).join() === 'grapevine');
    await B.page.locator('.conflict[data-slug="grapevine"] button.use').click(); await settled(B.page);
    step('round three: Use my account\'s brings A\'s Grapevine back', (await storage(B.page))['grapevine-save'] === '{"v":1,"opened":7}');
    await bringIn(A.page);
    step('round three: A has B\'s Kitchen day 7', (await storage(A.page))['kitchen-save'] === '{"day":7}');
    // The reviewer's literal case: B never had Advisors; an Advisors tab is open on B (opening it writes nothing) when B
    // brings A's copy in. The tab is reloaded. Had it not been, what it wrote would be sent: this device had nothing of
    // the game, so the rule has nothing to tell a stale tab by (the remaining gap, account-sync.js).
    const adv = '{"v":3,"seasons":[{"seed":4,"acts":["a","n","b"],"r":3}]}';
    await A.page.evaluate(v => localStorage.setItem('advisors:season:v3', v), adv);
    await openYou(A.page);
    const atab = await B.context.newPage();
    await atab.goto(`${SITE}/advisors/`, { waitUntil: 'load' });
    step('round three: opening Advisors on B wrote no Advisors key', !Object.keys(await storage(B.page)).some(k => k.startsWith('advisors')));
    await atab.evaluate(() => { window.beforeTake = 1; });
    const areloaded = atab.waitForEvent('load', { timeout: 15000 }).then(() => true, () => false);
    const ba = await bringIn(B.page);
    step(`round three: a new device brings Advisors in with an Advisors tab open; the take records had false (taken ${ba.last.taken})`, ba.last.taken.includes('advisors') && JSON.parse((await storage(B.page))['hub:acct']).groups.advisors.had === false);
    step('round three: kit/took.js reloaded the open Advisors tab', (await areloaded) && (await atab.evaluate(() => window.beforeTake)) === undefined);
    await atab.close();
    await B.page.evaluate(() => localStorage.setItem('advisors:season:v3', '{"v":3,"seasons":[{"seed":9,"acts":[],"r":3}]}'));
    const ac = B.context.accountCalls.length;
    await openYou(B.page);
    step(`round three, the gap pinned: without the reload, the tab's fresh season would be sent (${B.context.accountCalls.slice(ac).join(', ')})`, B.context.accountCalls.slice(ac).includes('PUT /account-api/group/advisors'));
    await bringIn(A.page);
    // Review round three (M2): B leaves a friends' club while A joins another. B's /you/ draws the clubs card with both
    // lists and sends nothing of the site group; Keep this device's makes B's list the account's.
    const clubs = cs => JSON.stringify({ v: 1, list: cs.map(c => ({ c, k: `member${c}`, n: `Club ${c[0]}` })) });
    await A.page.evaluate(v => localStorage.setItem('kit:clubs', v), clubs(['AAAAAAAA', 'BBBBBBBB']));
    await openYou(A.page); await openYou(B.page);
    step('clubs: B has A\'s two clubs', (await storage(B.page))['kit:clubs'] === clubs(['AAAAAAAA', 'BBBBBBBB']));
    await B.page.evaluate(v => localStorage.setItem('kit:clubs', v), clubs(['AAAAAAAA']));
    await A.page.evaluate(v => localStorage.setItem('kit:clubs', v), clubs(['AAAAAAAA', 'BBBBBBBB', 'CCCCCCCC']));
    await openYou(A.page);
    const cc0 = B.context.accountCalls.length;
    await openYou(B.page);
    const ccard = B.page.locator('.conflict[data-slug="site"]');
    step(`clubs: B's /you/ shows the friends' clubs card with both lists, and sends no settings (${B.context.accountCalls.slice(cc0).join(', ')})`,
      /Friends' clubs/.test(await ccard.locator('h3').textContent()) && (await ccard.locator('.here').textContent()).includes('Club A') && !(await ccard.locator('.here').textContent()).includes('Club B')
      && (await ccard.locator('.there').textContent()).includes('Club C') && !B.context.accountCalls.slice(cc0).includes('PUT /account-api/group/site'));
    await ccard.locator('button.keep').click(); await settled(B.page);
    step('clubs: Keep this device\'s leaves B in one club and no card', (await storage(B.page))['kit:clubs'] === clubs(['AAAAAAAA']) && (await B.page.locator('.conflict').count()) === 0);
    await openYou(A.page);
    step('clubs: A follows B\'s pick', (await storage(A.page))['kit:clubs'] === clubs(['AAAAAAAA']));

    // Two tabs of one browser (kit/account.js turn). The root page's pass has asked for the account's list when /you/ in
    // another tab brings a newer save in: the take waits, and its marker is still on record after both.
    const recordB = async () => JSON.parse((await storage(B.page))['hub:acct'] ?? 'null');
    await A.page.evaluate(() => localStorage.setItem('lantern-night', '30')); await openYou(A.page); await openYou(B.page);
    const second = await B.context.newPage();
    let held = holdAnswer(B.context, '/account-api/state');
    await second.goto(`${SITE}/`, { waitUntil: 'load' }); await held.seen;
    await B.page.click('#bring'); await B.page.waitForTimeout(1500);
    step('two tabs: a take waits for the pass of another tab', (await storage(B.page))['lantern-night'] !== '30');
    held.go(); await settled(B.page);
    const marked = (await recordB()).groups.lantern;
    step(`two tabs: then it is written, with its marker on record (${Object.keys(marked)})`, (await storage(B.page))['lantern-night'] === '30' && marked.pk && marked.tk && !marked.pend);
    // A tab that never gets its answer keeps the others for about half a minute, no longer.
    held = holdAnswer(B.context, '/account-api/state');
    await second.goto(`${SITE}/`, { waitUntil: 'load' }); await held.seen;
    const from = Date.now();
    await B.page.goto(`${SITE}/you/`, { waitUntil: 'domcontentloaded' });
    await B.page.waitForFunction(() => window.youState && !window.youState().busy && window.youState().view !== 'none', null, { timeout: 60000 });
    const waited = Math.round((Date.now() - from) / 1000), was = JSON.stringify(await recordB());
    step(`two tabs: a silent tab is passed over (after ${waited} s)`, waited >= 25 && waited <= 45 && (await B.page.evaluate(() => !!window.youState().last)));
    held.go(); await second.waitForTimeout(1000);
    step('two tabs: the silent tab changes nothing when it goes on', JSON.stringify(await recordB()) === was);

    // A tab passed over between a game's keys and its database: the transaction stops, whatever was saved since stays.
    const dbWas = JSON.stringify(await idb(B.page, 'small-works-saves-hf4'));
    const stopped = await B.page.evaluate(async () => {
      const { applyGroup, Superseded, groupDatabases } = await import('/kit/account.js');
      const now = await groupDatabases('smallworks'); let steps = 0;
      const emptied = Object.fromEntries(Object.entries(now).map(([n, db]) => [n, { ...db, stores: Object.fromEntries(Object.entries(db.stores).map(([s, v]) => [s, { ...v, records: [] }])) }]));
      try { await applyGroup('smallworks', { localStorage: {}, indexedDB: emptied }, localStorage, { step: () => { if (++steps > 1) throw new Superseded(); } }); return 'written'; }
      catch (error) { return error.superseded ? 'stopped' : String(error); }
    });
    step(`two tabs: a tab that lost its turn does not write a database (${stopped})`, stopped === 'stopped' && dbWas.length > 4 && JSON.stringify(await idb(B.page, 'small-works-saves-hf4')) === dbWas);

    // 5. A second passkey on B, then B signs out: saves stay, the cookie and the record go, and no further request.
    // The copied passkey is already on B's authenticator, so adding one there is refused, as a passkey manager does.
    // A stale confirmation: the first press asks for the passkey (a confirm) and stops; the second press adds. Safari
    // may allow one WebAuthn call per press, so the two are never chained under one.
    await staleConfirm();
    await B.page.bringToFront();
    const before5 = B.context.accountCalls.length;
    await B.page.click('#add'); await settled(B.page);
    step(`add with a stale sign-in: the first press confirms and asks for a second (status "${await B.page.textContent('#status')}")`, /Confirmed. Press again to finish/.test(await B.page.textContent('#status')) && B.context.accountCalls.slice(before5).includes('POST /account-api/confirm/verify') && !B.context.accountCalls.slice(before5).includes('POST /account-api/passkey/verify'));
    await B.page.click('#add'); await settled(B.page);
    const duplicate = await B.page.textContent('#status');
    step(`adding a passkey where this account already has one says so (status "${duplicate}")`, /already has a passkey/.test(duplicate)
      && !B.context.accountCalls.slice(before5).includes('POST /account-api/passkey/verify')
      && (await dbCounts()).credentials === 1);
    await B.auth.remove(credentials[0]);
    await B.page.click('#add'); await settled(B.page);
    step('B added a second passkey', (await B.page.evaluate(() => window.youState().last.passkeys)) === 2);
    const keyRows = await B.page.locator('#keys li').allTextContents();
    step(`the page lists both passkeys by date, with Remove and no ids (${keyRows.length})`, keyRows.length === 2 && keyRows.every(r => /Passkey added/.test(r) && /Remove/.test(r) && !r.includes(credentials[0].id)));
    await B.page.locator('#keys li').last().locator('button.remove').click(); await settled(B.page);
    step('B removed the passkey it added; the last one has no Remove', (await B.page.evaluate(() => window.youState().last.passkeys)) === 1 && (await B.page.locator('#keys button.remove').count()) === 0);
    const before = await storage(B.page);
    held = holdAnswer(B.context, '/account-api/state');
    await second.goto(`${SITE}/`, { waitUntil: 'load' }); await held.seen;
    await B.page.click('#signout'); await B.page.waitForTimeout(1000);
    step('two tabs: sign-out waits for the pass of another tab', !B.context.accountCalls.includes('POST /account-api/signout'));
    held.go(); await settled(B.page); await second.close();
    const after = await storage(B.page);
    step('sign-out: B is a guest again', (await B.page.evaluate(() => window.youState().view)) === 'guest');
    step('sign-out: the cookie is gone', (await B.context.cookies()).length === 0);
    const kept = Object.keys(before).filter(k => k !== 'hub:acct').every(k => after[k] === before[k]) && after['hub:acct'] === undefined;
    step('sign-out: every save stays, only hub:acct goes', kept);
    const n = B.context.accountCalls.length;
    for (const path of ['/', '/you/', '/kitchen/']) { await B.page.goto(`${SITE}${path}`, { waitUntil: 'load' }); await B.page.waitForTimeout(600); }
    step('after sign-out no page asks the account server', B.context.accountCalls.length === n);

    // 6. A deletes the account: one confirm step, the server is empty, A's saves stay, the passkey opens nothing.
    await openYou(A.page);
    const aBefore = await storage(A.page);
    await A.page.click('#delete');
    step('delete asks once first', await A.page.isVisible('#confirm'));
    await staleConfirm();
    // The passkey was copied to B and used there, so the server's counter is ahead of A's copy (two virtual
    // authenticators count apart; a synced passkey does not). A's copy is moved ahead, as a real one-device passkey's is.
    const [mine] = await A.auth.list();
    await A.auth.remove(mine); await A.auth.add({ ...mine, raw: { ...mine.raw, signCount: 1000 } });
    await A.page.click('#confirmYes'); await settled(A.page);
    step(`delete with a stale sign-in asks for the passkey first (428, then confirm) and for a second press (status "${await A.page.textContent('#status')}")`, (await A.page.evaluate(() => window.youState().view)) === 'account' && A.context.accountCalls.includes('POST /account-api/confirm/verify') && /Confirmed. Press again to finish/.test(await A.page.textContent('#status')) && await A.page.isVisible('#confirmYes'));
    await A.page.click('#confirmYes'); await settled(A.page);
    step(`the second press deletes (view ${await A.page.evaluate(() => window.youState().view)}, calls ${A.context.accountCalls.slice(-3).join(', ')})`, (await A.page.evaluate(() => window.youState().view)) === 'guest');
    const counts = await dbCounts();
    step(`delete: the server keeps nothing (${JSON.stringify(counts)})`, counts.accounts === 0 && counts.credentials === 0 && counts.sessions === 0 && counts.groups === 0);
    const aAfter = await storage(A.page);
    step('delete: A\'s saves stay', Object.keys(aBefore).filter(k => k !== 'hub:acct').every(k => aAfter[k] === aBefore[k]) && aAfter['hub:acct'] === undefined);
    step('delete: the cookie is gone', (await A.context.cookies()).length === 0);
    await A.page.click('#signin'); await settled(A.page);
    step('delete: the passkey no longer opens an account', (await A.page.evaluate(() => window.youState().view)) === 'guest' && /does not open an account/.test(await A.page.textContent('#status')));

    step(`no page errors (${errors.join(' | ')})`, errors.length === 0);
    await A.context.close(); await B.context.close();
  } finally { await browser.close(); }
}

// A fresh browser on the root page, /you/ and a game: no request to the account server, no cookie, and /you/ shows
// the guest view (or says plainly that passkeys are missing). On the first host, /you/ points to the second.
async function guestRun(name, engine, results) {
  const browser = await engine.launch();
  const step = (label, ok) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${label}`); assert.ok(ok, label); };
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await serve(context);
    await context.route('https://play.adamwhite.work/**', async route => { const req = route.request(); const res = await handler.fetch(new Request(req.url(), { headers: req.headers() }), env); return route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) }); });
    const page = await context.newPage();
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (/CSP violation|Content Security Policy/.test(m.text())) errors.push(m.text()); });
    for (const path of ['/', '/you/', '/kitchen/', '/you/?lang=tr']) {
      await page.goto(`${SITE}${path}`, { waitUntil: 'load' });
      // Leaving while a texture is still loading can report that cancelled request as a WebKit page error.
      if (path === '/kitchen/') await page.waitForFunction(() => !!window.kitchenState?.());
      await page.waitForTimeout(800);
    }
    step('a guest browser asks the account server nothing', context.accountCalls.length === 0);
    step('a guest browser has no cookie', (await context.cookies()).length === 0);
    const view = await page.evaluate(() => window.youState().view);
    step(`/you/ shows the guest view (${view})`, view === 'guest' || view === 'nokeys');
    step('/you/ in Turkish', (await page.textContent('#create')) === 'Geçiş anahtarıyla hesap oluştur' && (await page.getAttribute('html', 'lang')) === 'tr');
    await page.goto(`${SITE}/?lang=en`, { waitUntil: 'load' });
    step('a guest sees one Account link on the root page, top right, and none in its footer', (await page.locator('a[href="/you/"]').count()) === 1 && (await page.isVisible('header.top #acct')) && (await page.getAttribute('#acct', 'aria-label')) === 'Account' && (await page.locator('.foot a[href="/you/"]').count()) === 0);
    await page.goto('https://play.adamwhite.work/you/', { waitUntil: 'load' });
    // Since handoffFrom (worker-settings.mjs, 2026-12-12) the first host answers with the move page, which lands here.
    await page.waitForURL(`${SITE}/you/**`); await settled(page);
    step('/you/ on the first host moves on to /you/ on pocketpicnic.party, still as a guest', ['guest', 'nokeys'].includes((await page.evaluate(() => window.youState())).view) && context.accountCalls.length === 0);
    step(`no page errors (${errors.join(' | ')})`, errors.length === 0);
  } finally { await browser.close(); }
}

const results = [];
let failed = false;
const load = dir => createRequire(join(resolve(dir), 'x.js'))('playwright');
try {
  // Each passkey run starts from an empty account server (it ends by deleting the account it made).
  if (process.env.PW_CHROMIUM) { const { chromium } = load(process.env.PW_CHROMIUM); await guestRun('chromium', chromium, results); await passkeyRun('chromium', chromium, 'cdp', results); }
  if (process.env.PW_WEBKIT) { const { webkit } = load(process.env.PW_WEBKIT); await guestRun('webkit', webkit, results); await passkeyRun('webkit', webkit, 'playwright', results); }
} catch (error) { failed = true; results.push(`FAIL ${error.message}`); }
console.log(results.join('\n'));
process.exit(failed ? 1 : 0);
