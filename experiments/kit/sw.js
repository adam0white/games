// The site's service worker (bead lab-wece, owner 2026-12-09: "prepare for offline play, too, that'll benefit our
// performance and other footprints"). src/worker.mjs serves this file at /sw.js on pocketpicnic.party only, with
// Cache-Control: no-cache; kit/offline.js registers it from the root page, /today/, /small/ and /party/. Never on
// play.adamwhite.work: that host's move page unregisters every service worker there (kit/move-page.js).
//
// What it does (network first, decided per page load; the coordinator's review of 2026-12-09 chose correctness over speed):
// a page (HTML) always goes to the network. When the network answers, that page load is online: every file it asks for
// goes to the network too, exactly as without this worker (fetch(event.request), so the browser's own cache and 304s
// still apply), and each answer is copied behind it. Only when the page's own request fails is the page served from this
// device's copy, and that load is offline: its files come from the copy, the network only where there is no copy. When
// the worker does not know the page's mode (it was stopped and restarted), a file tries the network and falls back to
// the copy. A file that fails on an online page fails exactly as it would without this worker. So online a player never
// runs a copy; offline a page can still mix versions when a deploy landed between two
// files' last fetch (the hub pages ask for every file they loaded to be copied when it has no copy, which narrows that).
// A game is copied as it is played. Nothing else is changed: requests this worker does not answer go to the network.
//
// A classic script, not a module worker, so it runs in every Safari that has service workers; route() is a pure
// function that scripts/offline.test.mjs loads from this file in node:vm.
//
// Rollback: set OFF to true and deploy. Each browser fetches /sw.js again on its next navigation (no-cache), installs
// that version at once, deletes this worker's copies and unregisters it. Then set kit/offline.js ON to false.
'use strict';

const OFF = false;
// Lantern is frozen for the stranger playtest (docs/playtest/lantern-freeze.md). While true, nothing under /lantern/
// and nothing a Lantern page asks for is answered or copied here: it all goes to the network, with no fallback. The one
// exception is in the fetch handler: after a restart a Lantern page's requests are answered with fetch(req), not copied.
const LANTERN_FROZEN = true;
// The copies' cache name carries the version; activate deletes every older one. Raise it when the stored format changes.
const VERSION = 1;
const PREFIX = 'pp-offline-';
const CACHE = `${PREFIX}v${VERSION}`;
const OLD_HOST = 'play.adamwhite.work';
// Limits: the copies stay under MAX_BYTES (or half of what the browser offers this site, if less) and MAX_ENTRIES;
// the oldest-stored go first. A file over MAX_FILE is never copied (Exile's two Unity files are 6.2 and 7.5 MB).
const MAX_BYTES = 150 * 1024 * 1024, MAX_ENTRIES = 2000, MAX_FILE = 30 * 1024 * 1024;
// The rooms and local save controls must start offline on a cold HTTP cache. The test walks their module graphs.
// Save rows are chosen from the device after install. Keep the small
// stills only, plus Daily's larger Lantern drawing. No game code or saves.
const stills = ['lantern', 'ant-promotion', 'kitchen', 'cinderhill', 'exile', 'haul', 'crumbwar', 'defence', 'fox',
  'murmur', 'stairwell', 'watch', 'pass', 'glance', 'rope', 'advisors', 'pair', 'thankful'];
const PRECACHE = ['/', '/small/', '/today/', '/party/', '/you/',
  '/manifest.webmanifest', '/kit/games.json', '/all/previews/lantern-m.webp',
  ...stills.map(slug => '/all/previews/' + slug + '-s.webp'),
  '/all/badge-chip.js', '/all/badge-dailies.js', '/all/badge-halil.js', '/all/badges.js', '/all/badge-store.js', '/all/badge-sheet.js', '/all/badge-art.js', '/all/badges.css',
  '/all/extras.js', '/all/facts.js', '/all/hub.css', '/all/hub.js', '/all/icons.js', '/all/mark.svg', '/all/played.js',
  '/all/rooms.css', '/all/rooms.js', '/all/site.js', '/all/top.js',
  '/defence/campaign.js', '/defence/sites.js', '/experiments/catalog.js', '/fox/compact.js',
  '/kit/account-sync.js', '/kit/account.js', '/kit/audio.js', '/kit/club.js', '/kit/community.js', '/kit/daily.js',
  '/kit/daycard.js', '/kit/econ.js', '/kit/fireflies.js', '/kit/friend.js', '/kit/home.js', '/kit/i18n.js', '/kit/lab.js',
  '/kit/lang.js', '/kit/mark.js', '/kit/move.js', '/kit/music.js', '/kit/my-name.js', '/kit/offline.js', '/kit/profile.js', '/kit/river.js', '/kit/room.js', '/kit/save-export.js',
  '/kit/save.js', '/kit/seed.js', '/kit/settings.js', '/kit/share.js', '/kit/visit.js',
  '/party/party.css', '/party/party.js', '/party/stickers.js', '/party/words.js',
  '/small/arrivals.js', '/small/art.js', '/small/catalog.js', '/small/draw.js', '/small/main.js', '/small/marks.js',
  '/small/shuffle.js', '/small/style.css', '/small/wild-pour/daily.js', '/small/words.js',
  '/today/art.js', '/today/club.js', '/today/clubroom.js', '/today/clubs.js', '/today/dailies.js', '/today/follow.js', '/today/names.js',
  '/today/news.js', '/today/picnic.js', '/today/pulse.js', '/today/river.js', '/today/room.js', '/today/three.js', '/today/today.css',
  '/today/today.js', '/today/words.js',
  '/you/local-saves.js', '/you/offline.js', '/you/rows.js', '/you/save-controls.js', '/you/words.js', '/you/you.css', '/you/you.js'];

// First path parts that always go straight to the network. worker-settings.mjs reservedPaths (other Workers' routes, the
// visit count, the move, redirects); /account-api/; and the registered games (games.json), which keep their own service
// workers under their own paths (AGENTS.md). scripts/offline.test.mjs fails when a reserved path or a game is missing here.
const PASS_PARTS = ['proto', 'lab', 'notes', 'lab-api', 'cdn-cgi', 'crumbwar', 'haul', 'r', 'move', 'exile-api', 'account-api',
  'rope', 'glance', 'murmur', 'stairwell', 'pass', 'watch',
  // The Worker redirects these closed game addresses to their save pages.
  'smallworks', 'neighbours', 'lefthand', 'warren', 'word'];
// Server-backed games among them (worker-settings.mjs playOnlyPaths): a page there that cannot load gets the
// "needs a connection" page instead of the browser's error. Never copied.
const SERVER_PARTS = ['crumbwar', 'haul'];
// Move navigation scripts, the worker itself, and the Worker's built answers go straight to the network.
const PASS_FILES = ['/move', '/kit/move-page.js', '/kit/moved.js', '/sw.js', '/kit/sw.js', '/r', '/feed.xml', '/sitemap.xml', '/robots.txt'];

const firstPart = path => (path.split('/')[1] ?? '').toLowerCase();
// What to do with one request. Pure: plain values in, one word out.
//   pass    not answered here (the browser's own fetch)
//   server  a page of a server-backed game: the network, else the "needs a connection" page; never copied
//   page    a page: the network, the copy only when the network fails
//   file    a file: the network while its page is online, the copy while its page is offline (and on a network failure)
// There is no cache-first rule for versioned names: this repository reuses ?v= across content changes.
// r: { url, method, mode, range, cache, client } with client the URL of the page that asked (null for a navigation or
// when unknown), scope the worker's origin, frozen LANTERN_FROZEN.
function route(r, scope, frozen = LANTERN_FROZEN) {
  if (r.method !== 'GET' || r.range || r.cache === 'no-store' || r.cache === 'only-if-cached') return 'pass';
  let url; try { url = new URL(r.url); } catch { return 'pass'; }
  if (url.origin !== scope || !/^https?:$/.test(url.protocol)) return 'pass';
  const path = url.pathname, part = firstPart(path);
  // /kit/account*.js are ordinary files: online they come from the network like every file, and offline /you/ needs them
  // to say that the account needs a connection. The account API itself (/account-api/) always passes.
  if (PASS_FILES.includes(path)) return 'pass';
  if (frozen && part === 'lantern') return 'pass';
  if (PASS_PARTS.includes(part)) return passOrServer(part, r);
  if (r.client && r.mode !== 'navigate') {
    let from; try { from = new URL(r.client); } catch { from = null; }
    if (from && from.origin === scope) {
      const at = firstPart(from.pathname);
      if ((frozen && at === 'lantern') || PASS_PARTS.includes(at)) return 'pass';
    }
  }
  return r.mode === 'navigate' ? 'page' : 'file';
}
function passOrServer(part, r) { return r.mode === 'navigate' && SERVER_PARTS.includes(part) ? 'server' : 'pass'; }

// Whether an answer's Content-Type is what the request expects, so a copy is never an error page under a file's name
// (a 200 text/html for a .js address, say). By the request's destination, else by the address's extension. Pure.
function fits(type, dest, path) {
  type = (type || '').split(';')[0].trim().toLowerCase();
  const ext = (/\.([a-z0-9]+)$/i.exec(path)?.[1] ?? (path.endsWith('/') ? 'html' : '')).toLowerCase();
  const want = { document: 'html', iframe: 'html', frame: 'html', script: 'js', worker: 'js', sharedworker: 'js', style: 'css', image: 'image', manifest: 'json' }[dest]
    ?? { html: 'html', htm: 'html', js: 'js', mjs: 'js', css: 'css', json: 'json', webmanifest: 'json', png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', avif: 'image', svg: 'image', ico: 'image' }[ext];
  if (want === 'html') return type === 'text/html';
  if (want === 'js') return /^(?:text|application)\/(?:x-)?(?:javascript|ecmascript)$/.test(type);
  if (want === 'css') return type === 'text/css';
  if (want === 'json') return /^application\/(?:[\w.+-]+\+)?json$/.test(type);
  if (want === 'image') return type.startsWith('image/');
  return type !== 'text/html';
}

// The page for a navigation that cannot load and has no copy: one line, a way to try again and a way home, in the
// site's night look. English or Turkish by the browser's language. No script, so no policy can block it.
function offlinePage(url, lang) {
  const tr = /^tr\b/i.test(lang || '');
  const w = tr
    ? { title: 'Bağlantı gerekiyor', line: 'Bu sayfa internet bağlantısı ister ve bu cihazda kopyası yok.', retry: 'Tekrar dene', home: 'Tüm oyunlar' }
    : { title: 'Needs a connection', line: 'This page needs the internet, and this device has no copy of it yet.', retry: 'Try again', home: 'All games' };
  const href = (url.pathname + url.search).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const body = `<!doctype html><html lang="${tr ? 'tr' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><meta name="theme-color" content="#0b0d14"><title>${w.title} · Pocket Picnic Party</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:14px;padding:24px;box-sizing:border-box;text-align:center;color:#efe8da;font:17px/1.5 Georgia,'Times New Roman',serif;background:radial-gradient(120% 60vh at 50% -10vh,#3a2450 0%,#171428 48%,#0b0d14 100%) no-repeat #0b0d14">
<p style="margin:0;font:italic 22px/1.1 Georgia,serif;color:#ffb347">pocket picnic party</p>
<h1 style="margin:0;font-weight:normal;font-size:30px;color:#ffd9a0">${w.title}</h1>
<p id="offline-line" style="margin:0;color:#b9b2a4">${w.line}</p>
<p style="margin:8px 0 0;display:flex;gap:12px;justify-content:center;flex-wrap:wrap;font:600 16px/1 -apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif">
<a id="offline-retry" href="${href}" style="padding:14px 18px;border-radius:10px;background:#ffd9a0;color:#1a1408;text-decoration:none">${w.retry}</a>
<a id="offline-home" href="/" style="padding:14px 18px;border-radius:10px;border:1px solid #ffffff3a;color:#efe8da;text-decoration:none">${w.home}</a></p>
</body></html>`;
  return new Response(body, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

// Exported for scripts/offline.test.mjs (node:vm), which has no service worker globals.
self.offline = { route, fits, offlinePage, OFF, LANTERN_FROZEN, VERSION, CACHE, PREFIX, PRECACHE, PASS_PARTS, SERVER_PARTS, PASS_FILES, MAX_FILE };
if (typeof self.addEventListener === 'function' && typeof caches !== 'undefined') start();

function start() {
  const off = OFF || self.location.hostname === OLD_HOST;
  const ours = name => name.startsWith(PREFIX);
  const dropAll = async () => { for (const name of await caches.keys()) if (ours(name)) await caches.delete(name); };

  // An update installs at once: OFF must take effect on the next navigation, and nothing here is kept between versions
  // that the next version could misread (older caches are deleted, pages come from the network). No clients.claim():
  // the page that registers stays uncontrolled and sends its files' addresses instead (the "warm" message).
  self.addEventListener('install', event => event.waitUntil((async () => {
    await self.skipWaiting();
    if (off) return;
    const cache = await caches.open(CACHE);
    await Promise.allSettled(PRECACHE.map(path => fillGap(cache, new URL(path, self.location.origin).href, path.endsWith('/'), 'no-cache')));
  })()));
  self.addEventListener('activate', event => event.waitUntil((async () => {
    if (off) { await dropAll(); await self.registration.unregister(); return; }
    for (const name of await caches.keys()) if (ours(name) && name !== CACHE) await caches.delete(name);
  })()));
  if (off) return;

  // Each page load's mode by its client id, in memory: 'online' when its HTML came from the network, 'offline' when from
  // the copy. Unknown after the worker restarts: then a file tries the network first.
  const modes = new Map();
  const setMode = (id, mode) => { if (!id) return; modes.set(id, mode); if (modes.size > 64) modes.delete(modes.keys().next().value); };
  // Page loads whose requests this worker leaves alone (a Lantern page while frozen, a registered game, the move page),
  // by the client id their navigation creates. A module imported by a module carries that module's address as referrer,
  // not the page's, so the referrer alone misses Lantern's nested imports; the client id does not.
  const passed = new Set();
  const pass = id => { if (!id) return; passed.add(id); if (passed.size > 64) passed.delete(passed.values().next().value); };

  self.addEventListener('fetch', event => {
    const req = event.request;
    const r = { url: req.url, method: req.method, mode: req.mode, range: req.headers.has('range'), cache: req.cache, client: null };
    let how = route(r, self.location.origin);
    if (req.mode === 'navigate') {
      // A redirect keeps the client id: a passed address that redirects to a page of this site (/proto/vine/ to /vine/)
      // must not leave that page passed.
      if (how === 'pass' || how === 'server') pass(event.resultingClientId); else passed.delete(event.resultingClientId);
      if (how === 'pass') return;
    } else {
      if (event.clientId && passed.has(event.clientId)) return;
      // The page that asked, from its referrer when that is a page of this site.
      if (how !== 'pass' && req.referrer) { r.client = req.referrer; how = route(r, self.location.origin); }
      if (how === 'pass') return;
    }
    event.respondWith((async () => {
      // Only after a restart (the set is empty): the page is not known, and respondWith had to be called before asking
      // who it is. If it is a passed page, this worker still answers, with fetch(req) and no copy: the same file, but the
      // server sees Sec-Fetch-Dest: empty and WebKit sends no If-None-Match. The page is passed from then on.
      if (req.mode !== 'navigate' && event.clientId && !modes.has(event.clientId)) {
        let client = null; try { client = await self.clients.get(event.clientId); } catch {}
        if (client && route({ ...r, client: client.url }, self.location.origin) === 'pass') { pass(event.clientId); return fetch(req); }
      }
      if (how === 'server') return fetch(req).catch(() => offlinePage(new URL(req.url), self.navigator?.language));
      if (how === 'page') return page(event);
      return file(event);
    })());
  });

  // A page's copy is kept under its address without the query (?src=home, ?daily=1 open the same file).
  const pageKey = url => { const u = new URL(url); return `${u.origin}${u.pathname}`; };
  // Keeps the worker alive for work behind an answer; if the event can no longer be extended, the work still runs.
  const later = (event, work) => { const done = Promise.resolve(work).catch(() => {}); try { event.waitUntil(done); } catch {} };
  async function page(event) {
    const req = event.request;
    let res;
    try { res = await fetch(req); } catch {
      const copy = await (await caches.open(CACHE)).match(pageKey(req.url));
      setMode(event.resultingClientId, 'offline');
      return copy ?? offlinePage(new URL(req.url), self.navigator?.language);
    }
    // Any answer, even an error or a redirect, means the network is there: this load is online.
    setMode(event.resultingClientId, 'online');
    if (keepable(res, 'document', new URL(req.url).pathname)) { const copy = res.clone(); later(event, caches.open(CACHE).then(cache => store(cache, pageKey(req.url), copy))); }
    return res;
  }
  // Answers go to the page as they arrive; the copy is written behind them (later), so a file still streams.
  async function file(event) {
    const req = event.request, mode = modes.get(event.clientId);
    // Online: exactly the network's answer or failure, never a copy.
    if (mode === 'online') { const res = await fetch(req); keep(event, req, res); return res; }
    if (mode === 'offline') {
      const copy = await (await caches.open(CACHE)).match(req);
      if (copy) return copy;
    }
    let res;
    try { res = await fetch(req); } catch (error) {
      // Offline or unknown (the worker restarted): the copy when the network fails.
      const copy = await (await caches.open(CACHE)).match(req);
      if (copy) return copy;
      throw error;
    }
    keep(event, req, res);
    return res;
  }
  const keep = (event, req, res) => { if (keepable(res, req.destination, new URL(req.url).pathname)) { const copy = res.clone(); later(event, caches.open(CACHE).then(cache => store(cache, req, copy))); } };

  // Only a whole, plain, same-site 200 that allows storing by anyone, and not too big. Never an answer that is private
  // or sets a cookie (a worker cannot see Set-Cookie on a same-site answer, but the rule says it anyway), and only of the
  // type the request expects (fits): an answer that fails this leaves the old copy as it was.
  function keepable(res, dest, path) {
    if (!res || res.status !== 200 || res.type !== 'basic' || res.redirected) return false;
    if (!fits(res.headers.get('Content-Type'), dest, path)) return false;
    if (/\b(?:no-store|private)\b/i.test(res.headers.get('Cache-Control') || '')) return false;
    if (res.headers.has('Set-Cookie') || res.headers.has('Content-Range')) return false;
    const length = Number(res.headers.get('Content-Length'));
    return !(length > MAX_FILE);
  }
  // Each copy carries when it was stored and its size, read back when the copies are trimmed. An answer whose ETag
  // matches the copy's is not written again.
  async function store(cache, key, res) {
    try {
      const old = await cache.match(key), etag = res.headers.get('ETag');
      if (old && etag && old.headers.get('ETag') === etag && Date.now() - Number(old.headers.get('X-Offline-At') || 0) < 86400000) return;
      const body = await res.blob();
      if (body.size > MAX_FILE) return;
      const headers = new Headers(res.headers);
      headers.set('X-Offline-At', String(Date.now())); headers.set('X-Offline-Size', String(body.size));
      await cache.put(key, new Response(body, { status: res.status, statusText: res.statusText, headers }));
      trimSoon();
    } catch { /* storage full or refused: the page still has its network answer */ }
  }
  // Copies a file or page that has no copy yet (install, and the hub pages' list). The page has just loaded it, so the
  // HTTP cache's answer is current: force-cache asks the network only when that cache has nothing.
  async function fillGap(cache, url, isPage, mode) {
    const key = isPage ? pageKey(url) : url;
    if (await cache.match(key)) return;
    const res = await fetch(new Request(url), { cache: mode });
    if (keepable(res, isPage ? 'document' : '', new URL(url).pathname)) await store(cache, key, res);
  }
  // Oldest-stored first. A file fetched again behind its copy is stored again, so what is played stays.
  let trimming = null;
  function trimSoon() { trimming ??= new Promise(done => setTimeout(done, 2000)).then(trim).finally(() => { trimming = null; }); }
  async function trim() {
    const cache = await caches.open(CACHE), keys = await cache.keys();
    let limit = MAX_BYTES;
    try { const { quota } = await self.navigator.storage.estimate(); if (quota) limit = Math.min(limit, quota / 2); } catch {}
    const items = [];
    for (const key of keys) { const res = await cache.match(key); items.push({ key, at: Number(res?.headers.get('X-Offline-At')) || 0, size: Number(res?.headers.get('X-Offline-Size')) || 0 }); }
    items.sort((a, b) => a.at - b.at);
    let total = items.reduce((sum, item) => sum + item.size, 0), count = items.length;
    for (const item of items) {
      if (total <= limit && count <= MAX_ENTRIES) break;
      await cache.delete(item.key); total -= item.size; count--;
    }
  }

  // A hub page sends the addresses it loaded after each load (kit/offline.js); those with no copy are copied. On the first
  // visit that is everything, because the registering page is not controlled.
  self.addEventListener('message', event => {
    const data = event.data;
    if (!data || data.type !== 'warm' || !Array.isArray(data.urls)) return;
    const pageUrl = typeof data.page === 'string' ? data.page : null;
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE);
      for (const url of data.urls.slice(0, 200)) {
        if (typeof url !== 'string') continue;
        const how = route({ url, method: 'GET', mode: url === pageUrl ? 'navigate' : 'no-cors', range: false, cache: 'default', client: url === pageUrl ? null : pageUrl }, self.location.origin);
        if (how !== 'page' && how !== 'file') continue;
        try { await fillGap(cache, url, how === 'page', 'force-cache'); } catch {}
      }
    })());
  });
}
