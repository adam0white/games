import registry from '../games.json' with { type: 'json' };
import { validateRegistry } from '../scripts/lib.mjs';
import { archivedHosts, handoffFrom, labHome, labMoved, movePath, noticeSkip, notesPaths, pageMoved, playHost, playOnlyPaths, redirectFrom, rootRedirects, secondHost, secondHostNoindex, siteHosts } from '../worker-settings.mjs';
import { isProbe } from './probe.mjs';
import { notFound, robots, sitemap, SITEMAP_TYPE, wantsPage } from './notfound.mjs';
import { atom, FEED_TYPE } from '../experiments/today/feed.js';
import { NEWS } from '../experiments/today/news.js';
import { visit } from './visit.mjs';

const PLAY = `https://${playHost}`;
const SECOND = `https://${secondHost}`;
// The site's origins (worker-settings.mjs siteHosts). A visitor stays on the host they came to: every redirect below
// is built from the request's own origin, and only after it matched this exact list.
const SITES = new Set(siteHosts.map(host => `https://${host}`));
const SHELF = 'https://human.adamwhite.work/games/';
// The folder the all-games page is built from. The page is served at the site root.
const HUB = '/all/';
// Icons a browser asks for at the site root on its own (a tab showing a file with no icon link; iOS on Add to Home
// Screen). dist/ has nothing at its top level but folders, so they are answered with the root page's icons.
// The web app manifest (bead lab-wece) is answered the same way: it names the root page as start_url, so it lives at the root.
export const ROOT_ICONS = { '/favicon.ico': 'favicon.ico', '/apple-touch-icon.png': 'apple-touch-icon.png', '/apple-touch-icon-precomposed.png': 'apple-touch-icon.png', '/manifest.webmanifest': 'manifest.webmanifest' };
// The site's service worker (experiments/kit/sw.js; bead lab-wece), at the root so its scope is the whole site. Served on
// the second host only: play.adamwhite.work gets a 404, so nothing can register it there during the move (its move page
// unregisters service workers). no-cache makes each browser check it on every navigation, which is how sw.js OFF reaches them.
export const SW_PATH = '/sw.js', SW_SOURCE = '/kit/sw.js';
export const SW_HEADERS = { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/', 'X-Content-Type-Options': 'nosniff' };
async function serviceWorker(request, env, url) {
  if (url.origin !== SECOND) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  const asset = await env.ASSETS.fetch(new Request(new URL(SW_SOURCE, url), { method: request.method }));
  if (asset.status !== 200) return asset;
  return new Response(request.method === 'HEAD' ? null : asset.body, { headers: SW_HEADERS });
}

// Experiments moved from /proto/<slug>/ to /<slug>/ (lab items from /proto/lab/<name>/ to /lab/<name>/) on
// 2026-11-23. Returns the new path for an old one, or null. /proto/ had no page; it goes to the all-games page (the site root).
// The caller puts its own origin in front, so a path such as //evil.example/ stays on this site.
export function experimentPath(pathname) {
  if (pathname !== '/proto' && !pathname.startsWith('/proto/')) return null;
  const rest = pathname.slice('/proto'.length);
  return rest === '' || rest === '/' ? labHome : rest;
}

// /lab/ is retired (2026-11-28). Returns where an address under it goes now: a moved page's new address (labMoved
// in worker-settings.mjs), and the all-games page for /lab, /lab/ and any name the table does not know. Null for
// a path that is not under /lab.
export function labPath(pathname, moved = labMoved) {
  if (pathname !== '/lab' && !pathname.startsWith('/lab/')) return null;
  const match = /^\/lab\/([a-z0-9-]+)(?:\/.*)?$/.exec(pathname);
  return match && Object.hasOwn(moved, match[1]) ? moved[match[1]] : labHome;
}

// A top-level page folded into a game (pageMoved in worker-settings.mjs): where /<name> and anything under it goes
// now, or null.
export function foldedPath(pathname, moved = pageMoved) {
  const match = /^\/([a-z0-9-]+)(?:\/.*)?$/.exec(pathname);
  return match && Object.hasOwn(moved, match[1]) ? moved[match[1]] : null;
}

// The second-host guard (worker-settings.mjs notesPaths, playOnlyPaths): what the Worker answers on pocketpicnic.party
// for a path that another Worker serves, behind host-keyed protection, on play.adamwhite.work. Null for any other path.
export function secondHostGuard(request) {
  const url = new URL(request.url);
  const first = url.pathname.split('/')[1] ?? '';
  // Case and encoding are folded the way a scanner might vary them; /NOTES/ and /%6Eotes/ are refused too.
  let name = first; try { name = decodeURIComponent(first); } catch { /* judged as it is */ }
  name = name.toLowerCase();
  const playAddress = `${PLAY}${url.pathname}${url.search}`;
  if (notesPaths.includes(name)) return wantsPage(request) ? Response.redirect(playAddress, 302) : new Response('Not found', { status: 404, headers: { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } });
  if (playOnlyPaths.includes(name)) return Response.redirect(playAddress, 302);
  return null;
}

// Every answer on the second host carries X-Robots-Tag: noindex while the switch is on (worker-settings.mjs).
// An answer that already carries the header (the Lefthand engine below, whose body is sent as stored) is left as it is.
function marked(response) {
  if (!secondHostNoindex || response.headers.get('X-Robots-Tag')) return response;
  const out = new Response(response.body, response);
  out.headers.set('X-Robots-Tag', 'noindex');
  return out;
}

// The move from the first host to the second (worker-settings.mjs handoffFrom, redirectFrom; bead lab-ad73). Which phase
// the first host is in at `now`: 'notice', 'handoff' or 'redirect'.
export function movePhase(now = Date.now(), dates = { handoffFrom, redirectFrom }) {
  if (dates.redirectFrom && now >= Date.parse(dates.redirectFrom)) return 'redirect';
  if (dates.handoffFrom && now >= Date.parse(dates.handoffFrom)) return 'handoff';
  return 'notice';
}
export const isMovePath = pathname => pathname === `/${movePath}` || pathname.startsWith(`/${movePath}/`);
const escapeHtml = text => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// The move page (kit/move-page.js does the work). No store, no referrer, no framing, and only this site's scripts.
export const MOVE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
};
export function movePage(url) {
  // Without scripts the page still leads on, carrying nothing: to the same address on the second host (from /move/ itself, to its root).
  const onward = escapeHtml(`${SECOND}${isMovePath(url.pathname) ? '/' : url.pathname + url.search}`);
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Pocket Picnic Party</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:12px;padding:24px;box-sizing:border-box;background:#1d1b19;color:#f6f1e7;font:17px/1.45 system-ui,sans-serif;text-align:center">
<p id="move-status">Moving to pocketpicnic.party…</p><noscript><p><a style="color:inherit" href="${onward}">Continue to pocketpicnic.party</a></p></noscript>
<script type="module" src="/kit/move-page.js"></script></body></html>`;
  return new Response(body, { headers: MOVE_HEADERS });
}
// The notice on first-host pages before the handoff (kit/moved.js), added to the page as it is served. Not on the move
// page, not on frozen pages (noticeSkip), and only on HTML that the assets answered with 200.
export function wantsNotice(url, request, response) {
  if (url.origin !== PLAY || isMovePath(url.pathname) || !wantsPage(request) || response.status !== 200) return false;
  if (!/^text\/html\b/.test(response.headers.get('Content-Type') || '')) return false;
  const first = url.pathname.split('/')[1] ?? '';
  return !noticeSkip.includes(first);
}
export const NOTICE_TAG = '<script type="module" src="/kit/moved.js"></script>';
function withNotice(url, request, response) {
  if (!wantsNotice(url, request, response) || typeof HTMLRewriter === 'undefined') return response;
  // At the end of the document, so a page without a literal <body> tag gets it too (the parser puts it in the body).
  return new HTMLRewriter().onDocument({ end(end) { end.append(NOTICE_TAG, { html: true }); } }).transform(response);
}

// topLevel is the list of top-level names in dist/, from vite.config.ts. Null (Wrangler, tests) skips that check.
export function createHandler(games, archived = archivedHosts, topLevel = null, moveDates = { handoffFrom, redirectFrom }) {
  validateRegistry({ hfVersion: '0.0.0', games }, archived);
  // Archived games' old hosts (worker-settings.mjs). A 302, not a 301, so removing a host from the list rolls back.
  const retired = new Set(archived);
  const legacy = new Map(games.filter(game => game.redirectEnabled === true && game.legacyOrigin).map(game => [game.legacyOrigin, game.slug]));
  const zoneManaged = new Set(games.filter(game => game.redirectEnabled === true && game.redirectMode === 'zone').map(game => game.legacyOrigin));
  const handler = {
    // The clock for movePhase; tests replace it.
    now: () => Date.now(),
    async fetch(request, env) {
      const url = new URL(request.url);
      if (retired.has(url.hostname)) return Response.redirect(SHELF, 302);
      if (url.origin === SECOND) {
        if (isMovePath(url.pathname)) return movePage(url);
        const guarded = secondHostGuard(request);
        return marked(guarded ?? await site(request, env, url));
      }
      if (url.origin === PLAY) {
        // The move page is served on both hosts in every phase (the guard and the site below never see /move/).
        if (isMovePath(url.pathname)) return movePage(url);
        const phase = movePhase(handler.now(), moveDates);
        if (phase === 'redirect') return Response.redirect(`${SECOND}${url.pathname}${url.search}`, 302);
        if (phase === 'handoff' && wantsPage(request)) return movePage(url);
        return withNotice(url, request, await site(request, env, url));
      }
      return legacyHost(request, url);
    }
  };
  // The site itself, on either host. url.origin is one of SITES here, so a redirect keeps the visitor on their host.
  async function site(request, env, url) {
    const HERE = url.origin;
    if (!SITES.has(HERE)) return new Response('Not found', { status: 404 });
    // The site root is the all-games page (owner, 2026-11-28: "I want it at the root"). Its file stays in
    // experiments/all/, so the root is answered with that asset, and the address it held for a day goes to the root.
    if (url.pathname === '/') return env.ASSETS.fetch(new Request(new URL(`${HUB}${url.search}`, url), request));
    // The manifest belongs to the second host only (kit/offline.js links it there); the first host is moving away.
    if (url.pathname === '/manifest.webmanifest' && HERE !== SECOND) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
    if (Object.hasOwn(ROOT_ICONS, url.pathname)) return env.ASSETS.fetch(new Request(new URL(`${HUB}${ROOT_ICONS[url.pathname]}`, url), request));
    if (url.pathname === SW_PATH) return serviceWorker(request, env, url);
    if (rootRedirects.includes(url.pathname)) return Response.redirect(`${HERE}/${url.search}`, 302);
    const moved = experimentPath(url.pathname);
    if (moved) return Response.redirect(`${HERE}${moved}${url.search}`, 301);
    const left = labPath(url.pathname) ?? foldedPath(url.pathname);
    if (left) return Response.redirect(`${HERE}${left}${left.includes('?') ? url.search.replace(/^\?/, '&') : url.search}`, 302);
    // The Atom feed of what changed (experiments/today/news.js), linked from /today/. Built here, not a file in dist/.
    if (url.pathname === '/feed.xml') {
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
      return new Response(request.method === 'HEAD' ? null : atom(NEWS, { site: HERE }), { headers: { 'Content-Type': FEED_TYPE, 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' } });
    }
    // The sitemap and robots.txt (src/notfound.mjs), built from the catalogs. Not files: dist/ has only folders at its top.
    if (url.pathname === '/sitemap.xml' || url.pathname === '/robots.txt') {
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
      // The second host has no sitemap while it is unannounced (secondHostNoindex): its robots.txt names none and
      // /sitemap.xml is a 404 there. The first host's sitemap lists only first-host addresses.
      if (HERE === SECOND && secondHostNoindex && url.pathname === '/sitemap.xml') return new Response('Not found', { status: 404, headers: { 'X-Content-Type-Options': 'nosniff' } });
      const [body, type] = url.pathname === '/robots.txt' ? [robots(HERE === SECOND && secondHostNoindex ? null : HERE), 'text/plain; charset=utf-8'] : [sitemap(), SITEMAP_TYPE];
      return new Response(request.method === 'HEAD' ? null : body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
    }
    // The anonymous visit count. Before the probe check: /r is not a folder in dist/.
    if (url.pathname === '/r') return visit(request, env, topLevel);
    // A scanner's file probe gets the short answer; a page address the site does not have gets the "not here" page
    // when a browser asks for HTML (src/notfound.mjs). Neither reaches the assets.
    if (isProbe(url.pathname, null)) return new Response('Not found', { status: 404, headers: { 'X-Content-Type-Options': 'nosniff' } });
    if (isProbe(url.pathname, topLevel)) return wantsPage(request) ? notFound(request) : new Response('Not found', { status: 404, headers: { 'X-Content-Type-Options': 'nosniff' } });
    if (/^\/lefthand\/engine\/game-[a-f0-9]+\.wasm$/.test(url.pathname)) {
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
      url.pathname += '.gz';
      const headers = new Headers(request.headers);
      headers.set('Accept-Encoding', 'identity');
      headers.delete('Range');
      headers.delete('If-Range');
      const asset = await env.ASSETS.fetch(new Request(url, { method: request.method, headers }));
      if (asset.status !== 200) return asset;
      const resultHeaders = new Headers(asset.headers);
      resultHeaders.set('Content-Type', 'application/wasm');
      resultHeaders.set('Content-Encoding', 'gzip');
      resultHeaders.set('Cache-Control', 'public, max-age=31536000, immutable, no-transform');
      resultHeaders.delete('Content-Length');
      if (HERE === SECOND && secondHostNoindex) resultHeaders.set('X-Robots-Tag', 'noindex');
      return new Response(request.method === 'HEAD' ? null : asset.body, { status: asset.status, headers: resultHeaders, encodeBody: 'manual' });
    }
    const asset = await env.ASSETS.fetch(request);
    return asset.status === 404 && wantsPage(request) ? notFound(request) : asset;
  }
  // A legacy per-game host (games.json legacyOrigin): its service worker and redirects go to the first host.
  function legacyHost(request, url) {
    const slug = legacy.get(url.origin);
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return new Response('Not found', { status: 404 });
    if (url.pathname === '/sw.js') {
      const destination = `${PLAY}/${slug}`;
      const script = `self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.registration.unregister();
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  await Promise.allSettled(clients.map(async client => {
    const url = new URL(client.url);
    if (url.origin === self.location.origin) {
      await client.navigate(${JSON.stringify(destination)} + url.pathname + url.search + url.hash);
    }
  }));
})()));
`;
      return new Response(script, { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store, no-cache, must-revalidate', 'Service-Worker-Allowed': '/' } });
    }
    if (zoneManaged.has(url.origin)) return new Response('Not found', { status: 404 });
    return Response.redirect(`${PLAY}/${slug}${url.pathname}${url.search}`, 302);
  }
  return handler;
}
// Build and deploy preflight verify every enabled alias before upload.
export default createHandler(registry.games, archivedHosts, typeof __TOP_LEVEL__ === 'undefined' ? null : __TOP_LEVEL__);
