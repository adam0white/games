import registry from '../games.json' with { type: 'json' };
import { validateRegistry } from '../scripts/lib.mjs';
import { archivedHosts, labHome, labMoved, pageMoved, rootRedirects } from '../worker-settings.mjs';
import { isProbe } from './probe.mjs';
import { notFound, robots, sitemap, SITEMAP_TYPE, wantsPage } from './notfound.mjs';
import { atom, FEED_TYPE } from '../experiments/today/feed.js';
import { NEWS } from '../experiments/today/news.js';
import { visit } from './visit.mjs';

const PLAY = 'https://play.adamwhite.work';
const SHELF = 'https://human.adamwhite.work/games/';
// The folder the all-games page is built from. The page is served at the site root.
const HUB = '/all/';
// Icons a browser asks for at the site root on its own (a tab showing a file with no icon link; iOS on Add to Home
// Screen). dist/ has nothing at its top level but folders, so they are answered with the root page's icons.
export const ROOT_ICONS = { '/favicon.ico': 'favicon.ico', '/apple-touch-icon.png': 'apple-touch-icon.png', '/apple-touch-icon-precomposed.png': 'apple-touch-icon.png' };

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

// topLevel is the list of top-level names in dist/, from vite.config.ts. Null (Wrangler, tests) skips that check.
export function createHandler(games, archived = archivedHosts, topLevel = null) {
  validateRegistry({ hfVersion: '0.0.0', games }, archived);
  // Archived games' old hosts (worker-settings.mjs). A 302, not a 301, so removing a host from the list rolls back.
  const retired = new Set(archived);
  const legacy = new Map(games.filter(game => game.redirectEnabled === true && game.legacyOrigin).map(game => [game.legacyOrigin, game.slug]));
  const zoneManaged = new Set(games.filter(game => game.redirectEnabled === true && game.redirectMode === 'zone').map(game => game.legacyOrigin));
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (retired.has(url.hostname)) return Response.redirect(SHELF, 302);
      if (url.origin === PLAY) {
        // The site root is the all-games page (owner, 2026-11-28: "I want it at the root"). Its file stays in
        // experiments/all/, so the root is answered with that asset, and the address it held for a day goes to the root.
        if (url.pathname === '/') return env.ASSETS.fetch(new Request(new URL(`${HUB}${url.search}`, url), request));
        if (Object.hasOwn(ROOT_ICONS, url.pathname)) return env.ASSETS.fetch(new Request(new URL(`${HUB}${ROOT_ICONS[url.pathname]}`, url), request));
        if (rootRedirects.includes(url.pathname)) return Response.redirect(`${PLAY}/${url.search}`, 302);
        const moved = experimentPath(url.pathname);
        if (moved) return Response.redirect(`${PLAY}${moved}${url.search}`, 301);
        const left = labPath(url.pathname) ?? foldedPath(url.pathname);
        if (left) return Response.redirect(`${PLAY}${left}${left.includes('?') ? url.search.replace(/^\?/, '&') : url.search}`, 302);
        // The Atom feed of what changed (experiments/today/news.js), linked from /today/. Built here, not a file in dist/.
        if (url.pathname === '/feed.xml') {
          if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
          return new Response(request.method === 'HEAD' ? null : atom(NEWS), { headers: { 'Content-Type': FEED_TYPE, 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' } });
        }
        // The sitemap and robots.txt (src/notfound.mjs), built from the catalogs. Not files: dist/ has only folders at its top.
        if (url.pathname === '/sitemap.xml' || url.pathname === '/robots.txt') {
          if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
          const [body, type] = url.pathname === '/robots.txt' ? [robots(), 'text/plain; charset=utf-8'] : [sitemap(), SITEMAP_TYPE];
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
          return new Response(request.method === 'HEAD' ? null : asset.body, { status: asset.status, headers: resultHeaders, encodeBody: 'manual' });
        }
        const asset = await env.ASSETS.fetch(request);
        return asset.status === 404 && wantsPage(request) ? notFound(request) : asset;
      }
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
  };
}
// Build and deploy preflight verify every enabled alias before upload.
export default createHandler(registry.games, archivedHosts, typeof __TOP_LEVEL__ === 'undefined' ? null : __TOP_LEVEL__);
