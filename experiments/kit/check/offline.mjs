// Browser runs of the site's service worker (kit/sw.js at /sw.js, kit/offline.js; bead lab-wece), one engine a run:
//   node experiments/kit/check/offline.mjs webkit|chromium [--bytes]
// The checkout is served through the real Worker module (createHandler) by a local server that answers the way
// production does: Cache-Control public, max-age=0, must-revalidate on files and pages, an ETag, and 304 for a match.
// http://localhost:<port> stands in for pocketpicnic.party and http://127.0.0.1:<port> for play.adamwhite.work.
// Playwright's routing is not used for the site: in WebKit a page under a service worker bypasses it. The lab endpoint is
// answered inside the page (a fetch wrapper that reports to the check), which works the same in both engines.
// --bytes adds the byte table: first and repeat loads of / and /vine/, without and with the worker.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { createHandler } from '../../../src/worker.mjs';
import { scopedHeaders } from '../../../scripts/lib.mjs';
import { ENDPOINT } from '../lab.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const engine = process.argv[2];
assert.ok(['webkit', 'chromium', 'firefox'].includes(engine), 'usage: offline.mjs webkit|chromium|firefox [--bytes]');
const BYTES = process.argv.includes('--bytes');
const require = createRequire(resolve(process.env.PLAYWRIGHT || join(root, 'lab'), 'package.json'));
const pw = require('playwright');
const sleep = ms => new Promise(done => setTimeout(done, ms));

// ---- The server ------------------------------------------------------------------------------------------------
const SECOND = 'https://pocketpicnic.party', PLAY = 'https://play.adamwhite.work';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.unityweb': 'application/octet-stream', '.wasm': 'application/wasm' };
// A "deploy": a path served with other bytes from now on.
const deployed = new Map();
// Paths whose request fails at the network (the connection is closed), and paths answered 200 text/html (an error page
// under a file's name).
const broken = new Set(), wrongType = new Set();
const own = new Map();
function headersFor(path) {
  const slug = path.split('/')[1] || '';
  if (!own.has(slug)) {
    const rules = [], file = slug && join(root, 'experiments', slug, '_headers');
    if (file && existsSync(file)) for (const line of scopedHeaders(slug, readFileSync(file, 'utf8')).split('\n')) {
      if (!line.trim() || line.trimStart().startsWith('#') || /^\s+!/.test(line)) continue;
      if (!/^\s/.test(line)) rules.push({ at: line.trim(), set: {} });
      else { const at = line.indexOf(':'); rules.at(-1).set[line.slice(0, at).trim()] = line.slice(at + 1).trim(); }
    }
    own.set(slug, rules);
  }
  const out = {};
  for (const { at, set } of own.get(slug)) if (at.endsWith('*') ? path.startsWith(at.slice(0, -1)) : path === at) Object.assign(out, set);
  return out;
}
const ASSETS = {
  async fetch(request) {
    const url = new URL(request.url);
    let path = normalize(decodeURIComponent(url.pathname));
    if (wrongType.has(path)) return new Response('<!doctype html><title>Not here</title>', { headers: { 'Content-Type': types['.html'] } });
    if (deployed.has(path)) return new Response(deployed.get(path), { headers: { 'Content-Type': types[extname(path.endsWith('/') ? 'x.html' : path)] ?? 'application/octet-stream', ...headersFor(path) } });
    let file = join(root, 'experiments', path);
    if (!file.startsWith(join(root, 'experiments'))) return new Response('Not found', { status: 404 });
    if (existsSync(file) && statSync(file).isDirectory()) {
      if (!path.endsWith('/')) return new Response(null, { status: 307, headers: { Location: `${path}/${url.search}` } });
      file = join(file, 'index.html');
    }
    if (!existsSync(file) || statSync(file).isDirectory()) return new Response('Not found', { status: 404 });
    if (deployed.has(path.endsWith('/') ? `${path}index.html` : path)) return new Response(deployed.get(`${path}index.html`), { headers: { 'Content-Type': types['.html'], ...headersFor(path) } });
    return new Response(readFileSync(file), { headers: { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', ...headersFor(path) } });
  },
};
const handler = createHandler([], [], null);
const env = { ASSETS, VISITS: { writeDataPoint() {} } };
const log = [];
let bodyBytes = 0;
const server = createServer(async (req, res) => {
  try {
    if (broken.has(req.url.split('?')[0])) { log.push({ path: req.url, status: 0, bytes: 0 }); req.socket.destroy(); return; }
    const host = (req.headers.host || '').split(':')[0], second = host === 'localhost', dest = req.headers['sec-fetch-dest'];
    const site = second ? SECOND : PLAY, here = `http://${req.headers.host}`;
    const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string' && k !== 'host') headers.set(k, v);
    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await new Promise(done => { const parts = []; req.on('data', p => parts.push(p)); req.on('end', () => done(Buffer.concat(parts))); });
    const answer = await handler.fetch(new Request(`${site}${req.url}`, { method: req.method, headers, body }), env);
    const out = {};
    for (const [k, v] of answer.headers) out[k] = k === 'location' ? v.replace(SECOND, `http://localhost:${port}`).replace(PLAY, `http://127.0.0.1:${port}`) : v;
    let bytes = Buffer.from(await answer.arrayBuffer());
    // The Worker's own answers (sw.js, the move page) carry their own Cache-Control; files and pages get the assets' default.
    if (answer.status === 200 && !out['cache-control']) out['cache-control'] = 'public, max-age=0, must-revalidate';
    if (answer.status === 200) {
      const etag = `"${createHash('sha1').update(bytes).digest('hex').slice(0, 16)}"`;
      out.etag = etag;
      if (req.headers['if-none-match'] === etag) { log.push({ host, path: req.url, status: 304, bytes: 0, dest }); res.writeHead(304, { etag, 'cache-control': out['cache-control'] }); return res.end(); }
    }
    log.push({ host, path: req.url, status: answer.status, bytes: bytes.length, dest });
    bodyBytes += bytes.length;
    delete out['content-length']; delete out['content-encoding'];
    res.writeHead(answer.status, out); res.end(req.method === 'HEAD' ? undefined : bytes);
    void here;
  } catch (error) { console.error(error); res.writeHead(500); res.end(); }
});
await new Promise(done => server.listen(0, done));
const port = server.address().port;
const NEW = `http://localhost:${port}`, OLD = `http://127.0.0.1:${port}`;

// ---- The browser ------------------------------------------------------------------------------------------------
// Use the full Chromium WebGL implementation for Alder and the site.
const browser = await pw[engine].launch(engine === 'chromium' ? { channel:'chromium', args:['--enable-gpu','--enable-webgl'] } : {});
let failures = 0;
const ok = (name, fn) => fn().then(() => console.log(`ok   ${engine} ${name}`), error => { failures++; console.log(`FAIL ${engine} ${name}: ${error.message.split('\n')[0]}`); });

// A context like a returning player's phone: the check key that lets kit/offline.js register under automation (optOut
// sets kit:offline = 0), lab sends allowed on localhost, and the lab endpoint answered in the page while `lab.up` is true.
async function phone({ register = true, optOut = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
  const lab = { up: true, posts: [] };
  await context.exposeBinding('__labUp', () => lab.up);
  await context.exposeBinding('__labPost', (_, b64) => { try { lab.posts.push(JSON.parse(gunzipSync(Buffer.from(b64, 'base64')).toString())); } catch { lab.posts.push(null); } });
  await context.addInitScript(([endpoint, register, optOut]) => {
    // Outside Chrome-family browsers it is opt-in (kit/offline.js byDefault): the check opts in there, so the worker itself stays covered in both engines.
    try { if (register) { localStorage.setItem('kit:offline:agent', '1'); if (!optOut && !/Chrome\//.test(navigator.userAgent) && localStorage.getItem('kit:offline') === null) localStorage.setItem('kit:offline', '1'); } if (optOut) localStorage.setItem('kit:offline', '0'); localStorage.setItem('hf-lab-send-localhost', '1'); localStorage.setItem('hf-lab-notice-seen', '3'); } catch {}
    const real = globalThis.fetch;
    globalThis.fetch = async (input, init = {}) => {
      if (String(input?.url ?? input) !== endpoint) return real(input, init);
      if (!(await globalThis.__labUp())) throw new TypeError('Load failed');
      const bytes = new Uint8Array(init.body instanceof ArrayBuffer ? init.body : await new Response(init.body).arrayBuffer());
      let s = ''; for (const b of bytes) s += String.fromCharCode(b);
      await globalThis.__labPost(btoa(s));
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
  }, [ENDPOINT, register, optOut]);
  const page = await context.newPage();
  page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  return { context, page, lab };
}
const controlled = page => page.evaluate(() => !!navigator.serviceWorker?.controller);
const cached = page => page.evaluate(async () => { const out = []; for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) out.push(`${name} ${new URL(r.url).pathname}`); return out; });
const registrations = page => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(r => r.scope));
async function settle(page) { await page.waitForLoadState('load'); await sleep(1200); }
async function vinePlayable(page) {
  await page.waitForFunction(() => window.vineState?.().screen, null, { timeout: 8000 });
  const t0 = await page.evaluate(() => window.vineState().time);
  const box = await page.locator('#field').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2 + 20, { steps: 4 }); await page.mouse.up();
  await page.waitForFunction(t0 => window.vineState().time > t0 || window.vineState().started, t0, { timeout: 8000 });
}
// A navigation that fails is followed by the browser's own error page; wait for it, so the next navigation is not cut off.
async function goOffline(context, page, url) { await context.setOffline(true); return page.goto(url).then(r => r, async e => { await sleep(700); return { error: e.message }; }); }

await ok('(1) registers on the second host, not on the first', async () => {
  const { context, page } = await phone();
  await page.goto(`${NEW}/`); await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true), null, { timeout: 10000 });
  assert.deepEqual(await registrations(page), [`${NEW}/`]);
  await settle(page);
  const copies = await cached(page);
  for (const path of ['/', '/kit/save.js', '/all/hub.js', '/today/']) assert.ok(copies.includes(`pp-offline-v1 ${path}`), `${path} copied on the first visit`);
  await page.reload(); assert.equal(await controlled(page), true, 'the second load is controlled');
  const old = await context.newPage();
  await old.goto(`${OLD}/`); await settle(old);
  assert.equal(await old.evaluate(() => 'serviceWorker' in navigator && isSecureContext), true, 'the first-host stand-in could register');
  assert.deepEqual(await registrations(old), [], 'nothing registered on the first host');
  assert.equal((await old.request.get(`${OLD}/sw.js`)).status(), 404, '/sw.js is a 404 on the first host');
  const sw = await page.request.get(`${NEW}/sw.js`);
  assert.equal(sw.headers()['cache-control'], 'no-cache'); assert.equal(sw.headers()['service-worker-allowed'], '/');
  assert.equal(await page.locator('link[rel="manifest"]').getAttribute('href'), '/manifest.webmanifest', 'the root links the manifest on the second host');
  assert.equal(await old.locator('link[rel="manifest"]').count(), 0, 'no manifest link on the first host');
  assert.equal((await old.request.get(`${OLD}/manifest.webmanifest`)).status(), 404, 'no manifest on the first host');
  assert.deepEqual(page.errors, []); await context.close();
  // On by default; kit:offline = 0 never registers, and removes a registration made before.
  {
    const out = await phone({ optOut: true });
    await out.page.goto(`${NEW}/`); await settle(out.page); await sleep(800);
    assert.deepEqual(await registrations(out.page), [], 'nothing registers with kit:offline = 0');
    await out.context.close();
    const later = await phone();
    await later.page.goto(`${NEW}/`); await later.page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true), null, { timeout: 10000 });
    await later.page.evaluate(() => localStorage.setItem('kit:offline', '0'));
    await later.page.reload(); await settle(later.page);
    for (let t = 0; t < 30 && (await registrations(later.page)).length; t++) await sleep(200);
    assert.deepEqual(await registrations(later.page), [], 'opting out unregisters the worker on the next hub visit');
    // That page is still controlled by the worker, which may copy its late files after the page deleted the copies;
    // the next visit (no longer controlled) deletes those.
    await later.page.reload(); await settle(later.page);
    assert.equal(await controlled(later.page), false, 'the visit after is not controlled');
    for (let t = 0; t < 20 && (await cached(later.page)).length; t++) await sleep(200);
    assert.deepEqual(await cached(later.page), [], 'and its copies are deleted by the visit after');
    await later.context.close();
  }
  // The other two pages that load kit/offline.js, each under its own Content-Security-Policy.
  for (const path of ['/today/', '/small/']) {
    const other = await phone();
    await other.page.goto(`${NEW}${path}`); await other.page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true), null, { timeout: 10000 });
    assert.deepEqual(await registrations(other.page), [`${NEW}/`], `${path} registers`);
    await settle(other.page); assert.deepEqual(other.page.errors, [], path); await other.context.close();
  }
});

await ok('(2)(3)(5)(6)(7) offline play, needs-connection page, the lab record once, Lantern and the move untouched', async () => {
  const { context, page, lab } = await phone();
  await page.goto(`${NEW}/`); await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true)); await settle(page);
  // Through an old address that redirects (/proto/vine/ to /vine/): the redirect keeps the client id the worker passed.
  await page.goto(`${NEW}/proto/vine/`); assert.equal(new URL(page.url()).pathname, '/vine/'); assert.equal(await controlled(page), true); await vinePlayable(page); await settle(page);
  assert.ok((await cached(page)).includes('pp-offline-v1 /vine/'), 'the played game is copied');
  assert.ok((await cached(page)).includes('pp-offline-v1 /vine/main.js'), 'and its files, after arriving through a redirect');
  // (6) Lantern online: its page and the files it asks for come from the network, so a "deploy" of a kit file it shares
  // with the root (already copied) is what it runs at once.
  deployed.set('/kit/save.js', readFileSync(join(root, 'experiments/kit/save.js'), 'utf8') + '\n;globalThis.__deploy = "save-v2";\n');
  const before = log.length, answered = [], seen = [];
  const watch = res => { const u = new URL(res.url()); if (u.origin !== NEW) return; seen.push(u.pathname); if (engine === 'chromium' && res.fromServiceWorker()) answered.push(u.pathname); };
  page.on('response', watch);
  await page.goto(`${NEW}/lantern/`); await page.waitForLoadState('load'); await sleep(1500);
  page.off('response', watch);
  assert.equal(await controlled(page), true, 'the Lantern page is controlled (so this is a real test of passing)');
  assert.equal(await page.evaluate(() => globalThis.__deploy), 'save-v2', 'Lantern runs the network copy of a kit file the worker holds');
  assert.ok(seen.some(p => p === '/kit/names.js') || seen.some(p => p === '/kit/community.js'), `Lantern's nested kit imports were loaded: ${seen.filter(p => p.startsWith('/kit/')).join(' ')}`);
  assert.deepEqual(answered, [], 'no Lantern response came from the worker');
  const scripts = log.slice(before).filter(e => e.host === 'localhost' && /\.m?js(?:\?|$)/.test(e.path) && !e.path.startsWith('/sw.js'));
  const dests = [...new Set(scripts.map(e => e.dest))];
  if (dests.length === 1 && dests[0] === undefined) console.log(`     ${engine}: the browser sends no Sec-Fetch-Dest; destination not checked`);
  else assert.deepEqual(scripts.filter(e => e.dest !== 'script').map(e => `${e.path} ${e.dest}`), [], 'every Lantern script reached the server as a script, not through the worker');
  console.log(`     ${engine}: Lantern load ${seen.length} responses, ${answered.length} from the worker; ${scripts.length} scripts at the server, Sec-Fetch-Dest ${dests.join(',')}`);
  assert.ok(log.slice(before).some(e => e.path.startsWith('/kit/save.js') && e.host === 'localhost'), 'kit/save.js fetched from the server for Lantern');
  assert.ok(!(await cached(page)).some(k => k.includes('/lantern/')), 'nothing under /lantern/ is copied');
  deployed.delete('/kit/save.js');
  // A kit file Lantern reaches only through another kit module (kit/lang.js imports kit/community.js), so its referrer is
  // that module, not the page: the worker asks which page it is for.
  assert.ok((await cached(page)).includes('pp-offline-v1 /kit/community.js'), 'kit/community.js is held from the root');
  deployed.set('/kit/community.js', readFileSync(join(root, 'experiments/kit/community.js'), 'utf8') + '\n;globalThis.__nested = "community-v2";\n');
  await page.goto(`${NEW}/lantern/`); await page.waitForLoadState('load'); await sleep(800);
  assert.equal(await page.evaluate(() => globalThis.__nested), 'community-v2', 'Lantern runs the network copy of a nested kit import');
  deployed.delete('/kit/community.js');
  // (7) the move page and the account API: from the server each time, never copied, no fallback.
  const move = await page.goto(`${NEW}/move/`);
  if (engine === 'chromium') assert.equal(move.fromServiceWorker(), false, '/move/ is not answered by the worker');
  const hits = () => log.filter(e => e.path.startsWith('/account-api/')).length;
  const h0 = hits();
  await page.goto(`${NEW}/vine/`); await page.waitForLoadState('load');
  await page.evaluate(() => Promise.all([fetch('/account-api/me'), fetch('/account-api/me')]));
  assert.equal(hits() - h0, 2, 'both account requests reached the server');
  // /kit/move.js reads local save formats and is needed offline on /you/.
  // Keep the migration page, its two scripts and all account requests out.
  const paths = (await cached(page)).map(k => k.slice(k.indexOf(' ') + 1));
  assert.ok(paths.includes('/kit/move.js'), 'the local save reader is available');
  assert.deepEqual(paths.filter(path => /^\/(?:account-api|move)(?:\/|$)|^\/kit\/(?:move-page|moved)\.js$/i.test(path)), [],
    'no copy of the move page, its scripts or the account API');
  // Offline: the root and the played game open; the game is playable.
  lab.up = false;
  for (const path of ['/', '/?src=home']) { const r = await goOffline(context, page, `${NEW}${path}`); assert.ok(!r.error, `${path} opens offline: ${r.error}`); await page.waitForSelector('main'); }
  const r = await goOffline(context, page, `${NEW}/vine/?daily=1`); assert.ok(!r.error, r.error);
  await vinePlayable(page);
  // (5) a run finished offline: kit/lab.js queues it; the page has no connection, so nothing arrives.
  const token = `off${Date.now()}`;
  await page.evaluate(async token => {
    const { lab } = await import('/kit/lab.js');
    const rec = lab('vine'), card = document.createElement('div');
    card.style.cssText = 'position:fixed;left:0;top:0;padding:8px;background:#000;color:#fff;z-index:9'; document.body.append(card); rec.notice(card);
    await new Promise(done => setTimeout(done, 400));
    rec.start({ offlineCheck: token }); rec.end('done', { offlineCheck: token });
    await new Promise(done => setTimeout(done, 800));
  }, token);
  const mine = () => lab.posts.filter(p => p?.data?.summary?.offlineCheck === token);
  assert.equal(mine().length, 0, 'nothing sent while offline');
  assert.ok(await page.evaluate(token => (localStorage.getItem('hf-lab-kit-queue') || '').includes(token), token), 'the record waits in hf-lab-kit-queue');
  // The account page opens from its copy and says plainly that the account needs a connection.
  await context.setOffline(false);
  await page.goto(`${NEW}/you/`); await page.waitForLoadState('load'); await sleep(800);
  { const x = await goOffline(context, page, `${NEW}/you/`); assert.ok(!x.error, x.error); }
  await page.waitForFunction(() => /No connection/.test(document.getElementById('status')?.textContent || ''), null, { timeout: 5000 }).catch(async () => { throw new Error(`/you/ offline: status ${JSON.stringify(await page.evaluate(() => [document.getElementById('status')?.textContent, navigator.onLine, document.title]))} cached ${(await cached(page)).filter(k => /you|account|i18n/.test(k)).join(',')}, errors ${page.errors.slice(-3).join(' | ')}`); });
  { const x = await goOffline(context, page, `${NEW}/you/?lang=tr`); assert.ok(!x.error, x.error); }
  await page.waitForFunction(() => /Bağlantı yok/.test(document.getElementById('status')?.textContent || ''), null, { timeout: 5000 });
  // (6) offline, Lantern gets no copy and no fallback; (7) nor does the move page.
  for (const path of ['/lantern/', '/move/']) { const x = await goOffline(context, page, `${NEW}${path}`); assert.ok(x.error || x.status() !== 200 || !(await page.content()).includes('offline-line'), `${path} offline is not answered by the worker`); assert.ok(x.error, `${path} offline fails as without a worker`); }
  // (3) a game never visited, and a server-backed game: the "needs a connection" page.
  for (const path of ['/cinderhill/', '/crumbwar/']) {
    const x = await goOffline(context, page, `${NEW}${path}`); assert.ok(!x.error, x.error);
    assert.match(await page.textContent('h1'), /Needs a connection/, path);
    assert.equal(await page.getAttribute('#offline-home', 'href'), '/');
  }
  // Reconnect: the record is sent on the next page load that shows a notice, exactly once.
  await context.setOffline(false); lab.up = true;
  await sleep(1500);
  const afterReconnect = mine().length;
  await page.goto(`${NEW}/vine/`); await page.waitForLoadState('load');
  for (let t = 0; t < 40 && mine().length < 1; t++) await sleep(200);
  await page.reload(); await page.waitForLoadState('load'); await sleep(1500);
  assert.equal(mine().filter(p => p.kind === 'run').length, 1, `the offline run arrived once (records with the token: ${mine().length}; before the reload: ${afterReconnect})`);
  console.log(`     ${engine}: offline run sent ${afterReconnect ? 'on reconnect' : 'on the next load, not on reconnect'}`);
  assert.deepEqual(page.errors.filter(e => !/Load failed|Failed to fetch|NetworkError|network/i.test(e)), []);
  await context.close();
});

await ok('a first offline visit to Daily and You starts their controls from the precache', async () => {
  const { context, page } = await phone();
  try {
    await page.goto(`${NEW}/`);
    await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true));
    await context.setOffline(true);
    await page.goto(`${NEW}/today/?lang=tr`);
    await page.waitForFunction(() => document.documentElement.lang === 'tr' && !!document.querySelector('#rooms [data-room="today"][aria-current="page"]'));
    await page.goto(`${NEW}/you/?lang=tr`);
    await page.waitForFunction(() => window.youState?.().view === 'guest' || window.youState?.().view === 'nokeys');
    await page.locator('#save-file').setInputFiles({ name: 'lantern.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({
      format: 'play-save-export/1', game: 'lantern', localStorage: { 'lantern-night': '6' }, indexedDB: {},
    })) });
    const row = page.locator('#local-games [data-slug="lantern"]');
    await row.waitFor();
    await row.locator('img').evaluate(img => { img.loading = 'eager'; return img.decode(); });
    assert.equal(await page.evaluate(() => localStorage.getItem('lantern-night')), '6');
    assert.deepEqual(page.errors, []);
  } finally { await context.close(); }
});

await ok('(4) a deploy online: every file from the network on the next load, as without the worker', async () => {
  const { context, page } = await phone();
  await page.goto(`${NEW}/`); await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true)); await settle(page);
  await page.goto(`${NEW}/vine/`); await vinePlayable(page); await settle(page);
  assert.equal(await controlled(page), true);
  const feel = readFileSync(join(root, 'experiments/kit/feel.js'), 'utf8'), main = readFileSync(join(root, 'experiments/vine/main.js'), 'utf8');
  const mark = () => page.evaluate(() => globalThis.__feel ?? 'v1');
  // A file alone changed: the next load runs it.
  deployed.set('/kit/feel.js', feel + '\n;globalThis.__feel = "v2";\n');
  await page.reload(); await page.waitForLoadState('load'); await sleep(400);
  assert.equal(await mark(), 'v2', 'a changed file is in use on the next load');
  // An export renamed, the HTML unchanged: the importer and the module change together and meet on the next load.
  deployed.set('/kit/feel.js', feel + '\n;globalThis.__feel = "v3";\nexport const FEEL_RENAMED = "v3";\n');
  deployed.set('/vine/main.js', 'import { FEEL_RENAMED } from "../kit/feel.js"; globalThis.__renamed = FEEL_RENAMED;\n' + main);
  await page.reload(); await page.waitForLoadState('load'); await sleep(400);
  assert.equal(await page.evaluate(() => globalThis.__renamed), 'v3'); await vinePlayable(page);
  // Lazy imports: a module loaded later imports a new export of another module, both copied at their old version.
  const lazy = v => { deployed.set('/kit/zz-lazy-a.js', `import { B${v} } from "./zz-lazy-b.js"; export const A = B${v};\n`); deployed.set('/kit/zz-lazy-b.js', `export const B${v} = "v${v}";\n`); deployed.set('/kit/zz-v.js', `export const V = "v${v}";\n`); };
  const load = () => page.evaluate(async () => { const a = await import('/kit/zz-lazy-a.js'); const v = await import('/kit/zz-v.js?v=1'); return `${a.A} ${v.V}`; }).catch(e => `error ${e.message}`);
  lazy(1); await page.reload(); await page.waitForLoadState('load'); assert.equal(await load(), 'v1 v1');
  await page.reload(); await page.waitForLoadState('load'); await sleep(600);
  assert.ok((await cached(page)).includes('pp-offline-v1 /kit/zz-lazy-b.js'), 'the old lazy module is held');
  lazy(2); // a deploy, after the page loaded; ?v=1 kept although zz-v.js changed
  assert.equal(await load(), 'v2 v2', 'a lazy import after a deploy gets the deployed files, as without the worker');
  await page.reload(); await page.waitForLoadState('load');
  if (engine === 'chromium') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('ServiceWorker.enable'); await cdp.send('ServiceWorker.stopAllWorkers');
    lazy(3);
    assert.equal(await load(), 'v3 v3', 'after the worker was stopped, a lazy import still gets the deployed files');
  }
  assert.deepEqual(page.errors, []);
  for (const k of ['/kit/feel.js', '/vine/main.js', '/kit/zz-lazy-a.js', '/kit/zz-lazy-b.js', '/kit/zz-v.js']) deployed.delete(k);
  await context.close();
});

await ok('(4b) online, a failed file and an error page under a file name: as without the worker, and the copy kept', async () => {
  const s1 = 'export const S = "copy";\n', typed = 'export const T = "good";\n';
  // A plain import on a fresh page each time (the module map is per page), loaded first on an earlier page.
  const plainImport = (page, path) => page.evaluate(async path => { try { const m = await import(path); return `ok ${m.S ?? m.T}`; } catch (e) { return `error ${e.name}`; } }, path);
  const run = async register => {
    const { context, page } = await phone({ register });
    deployed.set('/kit/zz-s1.js', s1); deployed.set('/kit/zz-type.js', typed);
    await page.goto(`${NEW}/`); if (register) await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true)); await settle(page);
    await page.reload(); await settle(page);
    assert.equal(await plainImport(page, '/kit/zz-s1.js'), 'ok copy'); assert.equal(await plainImport(page, '/kit/zz-type.js'), 'ok good');
    await sleep(600);
    if (register) { const c = await cached(page); assert.ok(c.includes('pp-offline-v1 /kit/zz-s1.js') && c.includes('pp-offline-v1 /kit/zz-type.js'), 'both copied'); }
    // A deploy: the next load's request for zz-s1.js fails at the network; zz-type.js comes back as an HTML page.
    await page.reload(); await settle(page);
    broken.add('/kit/zz-s1.js'); wrongType.add('/kit/zz-type.js');
    const got = [await plainImport(page, '/kit/zz-s1.js'), await plainImport(page, '/kit/zz-type.js')];
    broken.delete('/kit/zz-s1.js'); wrongType.delete('/kit/zz-type.js');
    await sleep(800);
    let copy = null;
    if (register) copy = await page.evaluate(async () => (await (await caches.open('pp-offline-v1')).match('/kit/zz-type.js'))?.text());
    await context.close();
    return { got, copy };
  };
  const without = await run(false), withWorker = await run(true);
  console.log(`     ${engine}: no worker ${without.got.join(' | ')}; worker ${withWorker.got.join(' | ')}`);
  assert.deepEqual(withWorker.got, without.got, 'the same outcome as without the worker');
  assert.ok(withWorker.got.every(g => g.startsWith('error')), 'both fail; neither runs an old copy');
  assert.equal(withWorker.copy, typed, 'the HTML answer did not replace the good copy');
  deployed.delete('/kit/zz-s1.js'); deployed.delete('/kit/zz-type.js');
});

await ok('(9) Exile: resume one household offline in Unity, Three and the map', async () => {
  // Serve the release module graph. Both the solo worker and the display
  // import the resident helper under content-dependent URLs.
  const { exileBundle } = await import('../../../scripts/exile-bundle.mjs');
  const historyStart = log.length;
  const entries = [['frontier/main.js', 'view'], ['hf/solo.js', 'solo']];
  const { context, page } = await phone();
  const button = (action, value) => page.locator('button[data-do="' + action + '"]' + (value ? '[data-value="' + value + '"]' : '') + ':visible').first();
  const click = (action, value) => button(action, value).click();
  const go = renderer => NEW + '/exile/?debug=1&labRunSource=agent&' + (renderer === 'map' ? 'atlas=1' : 'renderer=' + renderer);
  const ready = renderer => page.waitForFunction(mode => {
    const game = window.__exile, v = game?.view;
    return game?.ready && (mode === 'unity' ? v?.engine === 'unity' && v.unity.frames > 1 :
      mode === 'map' ? !!v?.atlas : v?.engine === 'three' && v.renderer.info.render.triangles > 500);
  }, renderer, { timeout: 20000 });
  const save = async () => {
    await click('panel','pause');
    await click('files','open');
    await page.locator('#panel[data-page=pause] section.gameFile').waitFor();
    await click('exit');
    await button('continue').waitFor();
  };
  const play = async () => {
    await page.waitForFunction(() => window.__exile?.playing && __exile.ready && !__exile.panel);
    await page.locator('#objective').filter({ hasText: /Safiye|Toll Fort/ }).waitFor();
    const state = await page.evaluate(() => {
      const { p, w } = __exile;
      return [w.seed, p.story.opening, p.bag.grain, p.bag.coin, p.title, w.hf];
    });
    assert.equal(state[0], 87201);
    assert.equal(state[1], 'case');
    assert.equal(state[5], '5.3.1');
    return state;
  };
  try {
    for (const [file, kind] of entries) deployed.set('/exile/' + file, (await exileBundle(root, kind)).code);
    await page.goto(NEW + '/');
    await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true));
    await settle(page);
    await page.goto(go('unity'));
    assert.ok(await controlled(page));
    await ready('unity');
    await click('new');
    await click('title', 'world');
    await page.fill('#seed', '87201');
    await click('begin');
    await button('use').filter({ hasText: 'Mara' }).waitFor();
    await click('use');
    await page.locator('#panel .choices button:visible').filter({ hasText: /sealed case/i }).click();
    await page.waitForFunction(() => !!__exile.p.story.opening);
    await click('close');
    const state = await play();
    await save();
    const build = ['loader.js','data.unityweb','framework.js.unityweb','wasm.unityweb'].map(name => '/exile/Alder/Alder.' + name);
    const asset = file => '/exile/hf/' + file + '?v=' + createHash('sha256')
      .update(readFileSync(join(root, 'experiments/exile/hf', file))).digest('hex').slice(0, 16);
    const current = asset('engine-5.3.1.js'), learning = asset('engine-5.2.js'), prior = asset('engine.js');
    const { BUILD } = await import('../../exile/frontier/signals.js');
    const solo = '/exile/hf/solo.js?v=' + BUILD;
    // waitForFunction sees a truthy Promise even when it resolves false.
    // Poll the result, including the exact content hash of each HF import.
    const waitCopied = async paths => {
      for (let n = 0; n < 100; n++) {
        const keys = await page.evaluate(async () => (await (await caches.open('pp-offline-v1')).keys())
          .flatMap(k => [new URL(k.url).pathname, k.url.slice(location.origin.length)]));
        if (paths.every(p => keys.includes(p))) return;
        await sleep(50);
      }
      assert.fail('Missing offline copies: ' + paths.join(', '));
    };
    await waitCopied([...build, ...entries.map(([file]) => '/exile/' + file), solo, current, asset('residents.js')]);
    const sizes = await page.evaluate(async paths => {
      const c = await caches.open('pp-offline-v1');
      const entries = (await c.keys()).filter(k => paths.includes(new URL(k.url).pathname));
      return Promise.all(entries.map(async k => Number((await c.match(k)).headers.get('X-Offline-Size'))));
    }, build);
    assert.equal(sizes.length, 4);
    assert.ok(sizes.every(bytes => bytes > 0));
    if (engine === 'chromium') {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.clearBrowserCache');
      await cdp.detach();
    }
    await context.setOffline(true); await sleep(500);
    const before = log.length, failed = [];
    page.on('requestfailed', req => failed.push(new URL(req.url()).pathname));
    for (const renderer of ['unity','three','map']) {
      const r = await goOffline(context, page, go(renderer)); assert.ok(!r.error, r.error);
      await ready(renderer);
      await click('continue');
      assert.deepEqual(await play(), state);
      await ready(renderer);
      await save();
    }
    assert.deepEqual(failed.filter(f => f.startsWith('/exile/')), [], 'no Exile file failed offline');
    // Chromium's service worker update check runs outside Playwright's offline switch.
    const reached = log.slice(before).map(e => e.host + e.path).filter(p => !p.endsWith('/sw.js'));
    assert.deepEqual(reached, [], 'no requests reached the server offline');
    await context.setOffline(false);
    await page.goto(go('three'));
    await click('continue');
    assert.deepEqual(await play(), state);
    await ready('three');
    const requested = path => log.slice(historyStart).some(r => r.path.split('?')[0] === path.split('?')[0]);
    assert.ok(!requested(prior) && !requested(learning), 'a current-only household fetched a historical engine');
    if (engine === 'chromium') {
      await save();
      const { settle: earlier } = await import('../../exile/hf/playback.js');
      const { exported } = await import('../../exile/frontier/record.js');
      const { w, record } = earlier({ seed: 87202, lived: true });
      const file = { name: 'earlier.json', mimeType: 'application/json', buffer: Buffer.from(exported(w, record)) };
      const opened = () => page.waitForFunction(() => window.__exile?.playing &&
        __exile.w.seed === 87202 && __exile.w.lived === 1 && __exile.w.hf === undefined);
      await click('title', 'slots');
      await page.setInputFiles('#householdFile', file);
      await click('adopt', '2'); await opened(); await save();
      await waitCopied([prior]);
      const cdp = await context.newCDPSession(page);
      for (const missing of [solo, current, prior]) {
        await page.evaluate(async ([key, upgrade]) => {
          const c = await caches.open('pp-offline-v1');
          if (!await c.delete(key)) throw Error('No copy to evict');
          if (upgrade) await c.put('/exile/hf/solo.js', new Response(
            'onmessage=({data})=>postMessage({id:data.id,ready:true,householdReplay:3})',
            { headers: { 'Content-Type': 'text/javascript' } }));
        }, [missing, missing === solo]);
        if (missing === prior) {
          // Still offline. A valid old file must explain how to recover.
          await click('title', 'slots'); await page.setInputFiles('#householdFile', file);
          await click('adopt', '3');
          await page.locator('#alert').filter({ hasText: /online.*No save was changed/i }).waitFor();
        }
        // No Continue online. Only the title can restore the missing files.
        await context.setOffline(false); await page.goto(go('map')); await ready('map');
        await waitCopied([solo, current, prior]);
        await cdp.send('Network.clearBrowserCache');
        const result = await goOffline(context, page, go('map'));
        assert.ok(!result.error, result.error); await ready('map');
        await click('continue', '2'); await opened(); await save();
      }
      assert.ok(!requested(learning), 'a 2.2 return fetched the 2.3 engine');
      // Add a 2.3 household to the remaining slot. Its engine should be
      // loaded on adoption and recovered by a title-only visit if evicted.
      const previous = earlier({ seed: 87203, lived: true, hf: '5.2.0' });
      const readPrevious = () => page.waitForFunction(() => window.__exile?.playing &&
        __exile.w.seed === 87203 && __exile.w.hf === '5.2.0' && __exile.w.rules === undefined);
      await context.setOffline(false); await page.goto(go('map')); await ready('map');
      await click('title', 'slots');
      await page.setInputFiles('#householdFile', { name: 'learning.json', mimeType: 'application/json',
        buffer: Buffer.from(exported(previous.w, previous.record)) });
      await click('adopt', '3'); await readPrevious(); await save();
      await waitCopied([learning]);
      assert.ok(await page.evaluate(async key => (await caches.open('pp-offline-v1')).delete(key), learning));
      await page.goto(go('map')); await ready('map');
      await waitCopied([solo, current, learning, prior]);
      await cdp.send('Network.clearBrowserCache');
      const again = await goOffline(context, page, go('map'));
      assert.ok(!again.error, again.error); await ready('map');
      await click('continue', '3'); await readPrevious(); await save();
      await cdp.detach();
    }
    assert.deepEqual(page.errors, []);
    console.log('    ', engine, 'Exile Alder bytes', sizes.join(' '));
  } finally {
    for (const [file] of entries) deployed.delete('/exile/' + file);
    await context.close();
  }
});

await ok('(8) the kill switch: OFF true unregisters and deletes the copies', async () => {
  const { context, page } = await phone();
  await page.goto(`${NEW}/`); await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true)); await settle(page);
  await page.reload(); assert.equal(await controlled(page), true);
  assert.ok((await cached(page)).length > 0);
  deployed.set('/kit/sw.js', readFileSync(join(root, 'experiments/kit/sw.js'), 'utf8').replace('const OFF = false;', 'const OFF = true;'));
  await page.reload(); await page.waitForLoadState('load');
  let regs, copies;
  for (let t = 0; t < 50; t++) { regs = await registrations(page); copies = await cached(page); if (!regs.length && !copies.length) break; await sleep(200); }
  // offline.js registers again on that load; the OFF worker removes itself again. Wait for the last one to go.
  assert.deepEqual(copies, [], 'no copies left');
  assert.deepEqual(regs, [], 'no registration left');
  await page.reload(); await settle(page);
  for (let t = 0; t < 30 && (await registrations(page)).length; t++) await sleep(200);
  assert.deepEqual(await cached(page), []);
  deployed.delete('/kit/sw.js');
  await context.close();
});

if (BYTES) {
  // Each arm is a new browser. For a game, the root is visited first in both arms (as a player arrives), so the kit files
  // it shares are in the HTTP cache either way, and with the worker it is registered; then the game's first load is counted.
  const measure = async (register, path) => {
    const { context, page } = await phone({ register });
    const at = () => log.length;
    if (path !== '/') { await page.goto(`${NEW}/`); await settle(page); if (register) await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true)); await sleep(1500); }
    let a = at();
    await page.goto(`${NEW}${path}`); await settle(page); await sleep(1500);
    const firstLog = log.slice(a);
    a = at();
    await page.reload(); await settle(page); await sleep(1500);
    const repeatLog = log.slice(a);
    a = at();
    await context.setOffline(true); const off = await page.reload().then(() => 'opens', () => 'fails'); await context.setOffline(false);
    await context.close();
    const sum = l => ({ requests: l.length, full: l.filter(e => e.status === 200).length, not_modified: l.filter(e => e.status === 304).length, bytes: l.reduce((s, e) => s + e.bytes, 0) });
    return { first: sum(firstLog), repeat: sum(repeatLog), offline: off };
  };
  for (const path of ['/', '/vine/']) for (const register of [false, true]) {
    const m = await measure(register, path);
    console.log(`bytes ${engine} ${path} ${register ? 'with worker' : 'no worker  '} first ${m.first.requests} req ${m.first.bytes} B (${m.first.not_modified} 304) | repeat ${m.repeat.requests} req ${m.repeat.bytes} B (${m.repeat.full} 200, ${m.repeat.not_modified} 304) | offline reload ${m.offline}`);
  }
}

await browser.close();
server.close();
console.log(failures ? `${failures} failed` : `all passed (${engine})`);
process.exit(failures ? 1 : 0);
