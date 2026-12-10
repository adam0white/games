// The site's service worker (bead lab-wece, owner 2026-12-09: "prepare for offline play, too, that'll benefit our
// performance and other footprints"). src/worker.mjs serves this file at /sw.js on pocketpicnic.party only, with
// Cache-Control: no-cache; kit/offline.js registers it from the root page, /today/ and /small/. Never on
// play.adamwhite.work: that host's move page unregisters every service worker there (kit/move-page.js).
//
// What it does: a page (HTML) comes from the network every time it can, and from this device's copy only when the
// network fails or does not answer within NAV_WAIT. A file (js, css, a picture, a font, a Unity build) comes from the
// copy and is fetched again behind it for the next load (stale-while-revalidate); a file whose answer says
// "immutable" is not fetched again. A page whose HTML is new to this device (changed since its copy, or never seen)
// takes every file from the network for that load, so a deploy never mixes a new page with old modules. A game is
// copied as it is played; the root page's files are copied on the first visit (kit/offline.js sends their list).
// Nothing else is changed: requests this worker does not answer go to the network as if it were not there.
//
// A classic script, not a module worker, so it runs in every Safari that has service workers; route() is a pure
// function that scripts/offline.test.mjs loads from this file in node:vm.
//
// Rollback: set OFF to true and deploy. Each browser fetches /sw.js again on its next navigation (no-cache), installs
// that version at once, deletes this worker's copies and unregisters it. Then set kit/offline.js ON to false.
'use strict';

const OFF = false;
// Lantern is frozen for the stranger playtest (docs/playtest/lantern-freeze.md). While true, nothing under /lantern/
// and nothing a Lantern page asks for is answered or copied here: it all goes to the network, with no fallback.
const LANTERN_FROZEN = true;
// The copies' cache name carries the version; activate deletes every older one. Raise it when the stored format changes.
const VERSION = 1;
const PREFIX = 'pp-offline-';
const CACHE = `${PREFIX}v${VERSION}`;
const OLD_HOST = 'play.adamwhite.work';
// Limits: the copies stay under MAX_BYTES (or half of what the browser offers this site, if less) and MAX_ENTRIES;
// the oldest-stored go first. A file over MAX_FILE is never copied (Exile's two Unity files are 6.2 and 7.5 MB).
const MAX_BYTES = 150 * 1024 * 1024, MAX_ENTRIES = 2000, MAX_FILE = 30 * 1024 * 1024;
// How long a page waits for the network before its copy is used instead (the network answer still refreshes the copy).
const NAV_WAIT = 5000;
// Copied when the worker installs: the root page and what it needs, and /today/.
const PRECACHE = ['/', '/all/hub.css', '/all/hub.js', '/all/played.js', '/all/site.js', '/all/mark.svg', '/today/', '/today/strip.css',
  '/kit/settings.js', '/kit/i18n.js', '/kit/save.js', '/kit/lang.js', '/kit/community.js', '/kit/daily.js', '/kit/seed.js', '/kit/visit.js',
  '/experiments/catalog.js', '/small/catalog.js'];

// First path parts that always go straight to the network. worker-settings.mjs reservedPaths (other Workers' routes, the
// visit count, the move, redirects); /account-api/; and the registered games (games.json), which keep their own service
// workers under their own paths (AGENTS.md). scripts/offline.test.mjs fails when a reserved path or a game is missing here.
const PASS_PARTS = ['proto', 'lab', 'notes', 'lab-api', 'cdn-cgi', 'crumbwar', 'haul', 'r', 'move', 'account-api',
  'rope', 'glance', 'smallworks', 'murmur', 'stairwell', 'pass', 'warren', 'neighbours', 'lefthand', 'word'];
// Server-backed games among them (worker-settings.mjs playOnlyPaths): a page there that cannot load gets the
// "needs a connection" page instead of the browser's error. Never copied.
const SERVER_PARTS = ['crumbwar', 'haul'];
// Single files that go straight to the network: the move's own scripts, this worker, and the Worker's built answers.
const PASS_FILES = ['/move', '/kit/move.js', '/kit/move-page.js', '/kit/moved.js', '/sw.js', '/kit/sw.js', '/kit/offline.js', '/r', '/feed.xml', '/sitemap.xml', '/robots.txt'];

const firstPart = path => (path.split('/')[1] ?? '').toLowerCase();
// What to do with one request. Pure: plain values in, one word out.
//   pass    not answered here (the browser's own fetch)
//   server  a page of a server-backed game: the network, else the "needs a connection" page; never copied
//   page    a page: the network first, the copy when the network fails
//   file    a file: the copy first, fetched again behind it
//   fixed   a versioned file (?v= or a content hash in its name): the copy, fetched only when missing
// r: { url, method, mode, range, cache, client } with client the URL of the page that asked (null for a navigation or
// when unknown), scope the worker's origin, frozen LANTERN_FROZEN.
function route(r, scope, frozen = LANTERN_FROZEN) {
  if (r.method !== 'GET' || r.range || r.cache === 'no-store' || r.cache === 'only-if-cached') return 'pass';
  let url; try { url = new URL(r.url); } catch { return 'pass'; }
  if (url.origin !== scope || !/^https?:$/.test(url.protocol)) return 'pass';
  const path = url.pathname, part = firstPart(path);
  // /kit/account*.js (accounts) go to the network like the account API, so a sign-in never runs old code.
  if (PASS_FILES.includes(path) || path.startsWith('/kit/account')) return 'pass';
  if (frozen && part === 'lantern') return 'pass';
  if (PASS_PARTS.includes(part)) return passOrServer(part, r);
  if (r.client && r.mode !== 'navigate') {
    let from; try { from = new URL(r.client); } catch { from = null; }
    if (from && from.origin === scope) {
      const at = firstPart(from.pathname);
      if ((frozen && at === 'lantern') || PASS_PARTS.includes(at)) return 'pass';
    }
  }
  if (r.mode === 'navigate') return 'page';
  if (/[?&]v=/.test(url.search) || /[.-][0-9a-f]{8,}\.[a-z0-9]+$/i.test(path)) return 'fixed';
  return 'file';
}
function passOrServer(part, r) { return r.mode === 'navigate' && SERVER_PARTS.includes(part) ? 'server' : 'pass'; }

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
self.offline = { route, offlinePage, OFF, LANTERN_FROZEN, VERSION, CACHE, PREFIX, PRECACHE, PASS_PARTS, SERVER_PARTS, PASS_FILES, MAX_FILE };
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
    await Promise.allSettled(PRECACHE.map(path => fetchInto(cache, new Request(path), path === '/' || path.endsWith('/'))));
  })()));
  self.addEventListener('activate', event => event.waitUntil((async () => {
    if (off) { await dropAll(); await self.registration.unregister(); return; }
    for (const name of await caches.keys()) if (ours(name) && name !== CACHE) await caches.delete(name);
  })()));
  if (off) return;

  // Pages whose HTML was new to this device on this load (by client id): their files come from the network first.
  const fresh = new Set();
  const markFresh = id => { if (!id) return; fresh.add(id); if (fresh.size > 64) fresh.delete(fresh.values().next().value); };

  self.addEventListener('fetch', event => {
    const req = event.request;
    const r = { url: req.url, method: req.method, mode: req.mode, range: req.headers.has('range'), cache: req.cache, client: null };
    let how = route(r, self.location.origin);
    // The page that asked, from its referrer when that is a page of this site (a module's own imports name the module).
    if (how !== 'pass' && req.mode !== 'navigate' && req.referrer) { r.client = req.referrer; how = route(r, self.location.origin); }
    if (how === 'pass') return;
    event.respondWith((async () => {
      // A module imported by another module carries that module's address as referrer: ask for the page itself.
      if (req.mode !== 'navigate' && event.clientId) {
        let client = null; try { client = await self.clients.get(event.clientId); } catch {}
        if (client && route({ ...r, client: client.url }, self.location.origin) === 'pass') return fetch(req);
      }
      if (how === 'server') return fetch(req).catch(() => offlinePage(new URL(req.url), self.navigator?.language));
      if (how === 'page') return page(event);
      return file(event, how === 'fixed');
    })());
  });

  // A page's copy is kept under its address without the query (?src=home, ?daily=1 open the same file).
  const pageKey = url => { const u = new URL(url); return `${u.origin}${u.pathname}`; };
  async function page(event) {
    const req = event.request, cache = await caches.open(CACHE), key = pageKey(req.url);
    const net = fetch(req).then(async res => {
      if (keepable(res)) {
        // New to this device? By ETag when both have one; else by the text (live pages carry no ETag; a page is small).
        const old = await cache.match(key), tags = [res.headers.get('ETag'), old?.headers.get('ETag')];
        const same = !old ? false : tags[0] && tags[1] ? tags[0] === tags[1] : (await res.clone().text()) === (await old.text());
        if (!same) markFresh(event.resultingClientId);
        later(event, store(cache, key, res.clone()));
      } else markFresh(event.resultingClientId);
      return res;
    });
    // The network's answer is used whenever it comes in time; the copy only when the network fails or is slow.
    const slow = new Promise(done => setTimeout(done, NAV_WAIT, 'slow'));
    try {
      const first = await Promise.race([net, slow]);
      if (first !== 'slow') return first;
      const copy = await cache.match(key);
      if (copy) { later(event, net); return copy; }
      return await net;
    } catch {
      return (await cache.match(key)) ?? offlinePage(new URL(req.url), self.navigator?.language);
    }
  }
  // Keeps the worker alive for work behind an answer; if the event can no longer be extended, the work still runs.
  const later = (event, work) => { const done = Promise.resolve(work).catch(() => {}); try { event.waitUntil(done); } catch {} };
  // Answers go to the page as they arrive; the copy is written behind them (later), so a file still streams.
  async function file(event, fixed) {
    const req = event.request, cache = await caches.open(CACHE);
    const copy = await cache.match(req);
    if (!copy) return fetch(req).then(res => { if (keepable(res)) later(event, store(cache, req, res.clone())); return res; });
    if (fixed || current(copy)) return copy;
    if (event.clientId && fresh.has(event.clientId)) return check(event, cache, req, copy).catch(() => copy);
    later(event, check(event, cache, req, copy));
    return copy;
  }
  // A copy needs no check while its answer said so: immutable, or younger than its max-age (the previews' hour). Most
  // files say max-age=0, so they are checked on every use, as the browser's own cache would.
  function current(copy) {
    const control = copy.headers.get('Cache-Control') || '';
    if (/\bimmutable\b/.test(control)) return true;
    const age = Number(/\bmax-age=(\d+)/.exec(control)?.[1] || 0);
    return age > 0 && !/\bno-cache\b/.test(control) && Date.now() - Number(copy.headers.get('X-Offline-At') || 0) < age * 1000;
  }
  // Asks whether a copy is still current, with its own ETag (WebKit's worker does not reuse the page's HTTP cache, so a
  // plain fetch there downloads the whole file every time). 304: the copy is current; 200: the new file replaces it.
  async function check(event, cache, req, copy) {
    const headers = {}, etag = copy.headers.get('ETag'), modified = copy.headers.get('Last-Modified');
    if (etag) headers['If-None-Match'] = etag; else if (modified) headers['If-Modified-Since'] = modified;
    const res = await fetch(req.url, { headers, credentials: 'same-origin' });
    if (res.status === 304) {
      // Kept in the trim order once a day, without a download.
      if (Date.now() - Number(copy.headers.get('X-Offline-At') || 0) > 86400000) later(event, store(cache, req, copy.clone()));
      return copy;
    }
    if (keepable(res)) later(event, store(cache, req, res.clone()));
    return res;
  }

  // Only a whole, plain, same-site 200 that allows storing, and not too big.
  function keepable(res) {
    if (!res || res.status !== 200 || res.type !== 'basic' || res.redirected) return false;
    if (/\bno-store\b/i.test(res.headers.get('Cache-Control') || '')) return false;
    if (res.headers.has('Content-Range')) return false;
    const length = Number(res.headers.get('Content-Length'));
    return !(length > MAX_FILE);
  }
  // Each copy carries when it was stored and its size, read back when the copies are trimmed.
  async function store(cache, key, res) {
    try {
      const body = await res.blob();
      if (body.size > MAX_FILE) return;
      const headers = new Headers(res.headers);
      headers.set('X-Offline-At', String(Date.now())); headers.set('X-Offline-Size', String(body.size));
      await cache.put(key, new Response(body, { status: res.status, statusText: res.statusText, headers }));
      trimSoon();
    } catch { /* storage full or refused: the page still has its network answer */ }
  }
  // warm: the page has just loaded the file, so the HTTP cache's copy is current (no request at all in Chromium).
  async function fetchInto(cache, req, isPage, mode = 'no-cache') {
    const res = await fetch(req, { cache: mode });
    if (keepable(res)) await store(cache, isPage ? pageKey(res.url || req.url) : req, res);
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

  // The first page that registers is not controlled yet: it sends the addresses it loaded, which are copied now.
  self.addEventListener('message', event => {
    const data = event.data;
    if (!data || data.type !== 'warm' || !Array.isArray(data.urls)) return;
    const pageUrl = typeof data.page === 'string' ? data.page : null;
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE);
      for (const url of data.urls.slice(0, 200)) {
        if (typeof url !== 'string') continue;
        const how = route({ url, method: 'GET', mode: url === pageUrl ? 'navigate' : 'no-cors', range: false, cache: 'default', client: url === pageUrl ? null : pageUrl }, self.location.origin);
        if (how !== 'page' && how !== 'file' && how !== 'fixed') continue;
        const key = how === 'page' ? pageKey(url) : url;
        if (await cache.match(key)) continue;
        try { await fetchInto(cache, new Request(url), how === 'page', 'force-cache'); } catch {}
      }
    })());
  });
}
