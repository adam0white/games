// The front door. It serves nothing itself: the page is static (public/), and this code only chooses a room
// for a WebSocket and hands the socket to that room's Durable Object.
export { Room } from './room.mjs';
export { Directory } from './directory.mjs';
export { Arena } from './arena-ladder.mjs';
export { ArenaMatch } from './arena-match.mjs';
import { ARENA_API, LEGACY_ARENA_API } from './arena-config.mjs';
import { arenaFetch, closeWith } from './arena-http.mjs';
import { RESERVATION_MS } from './assign.mjs';
import { addrKey } from './addr-key.mjs';
import { getMode } from '../public/crumbwar/shared/modes.js';
import { HAUL_ADDRESS_LIMIT_CODE, HAUL_VERSION, PRACTICE_MODE, isHaulMode } from '../public/haul/play/wire.js';
import { PROTO } from '../public/crumbwar/shared/config.js';
import { pageVerdict, UPDATE_CODE, ROOM_FULL_CODE, STALE_ROOM_STATUS } from '../public/crumbwar/shared/version.js';
import { summarize, HOUR, KEEP_HOURS, hourOf } from './metrics.mjs';
import { CARRY_PATH, NEW_ORIGIN, OLD_ORIGIN } from '../public/haul/carry-protocol.js';

const HINTS = { NA: 'enam', SA: 'sam', EU: 'weur', AF: 'afr', AS: 'apac', OC: 'oc' };
// A room is named <region>-<n>. A load test room (lt-<name>) has no region in its name; an unknown hint is an error on Cloudflare.
const REGIONS = new Set(Object.values(HINTS));
// The page and the socket share a host, so the Origin a browser sends must name the host that was asked for.
// (wrangler dev rewrites both to the route's host, so the same rule holds locally.)
const sameSite = (origin, url) => { try { return new URL(origin).host === url.host; } catch { return false; } };

function same(a, b) { // compares every character, so the time taken does not reveal a prefix
  if (typeof a !== 'string' || typeof b !== 'string' || !b || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// The Haul directory persists short-lived leases. This digest only travels to it; it stores an HMAC of it under a
// key held in its memory (directory.mjs, seatKey).
async function seatDigest(key) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

// Counts for Analytics Engine: what happened to a join, and where it came from (a continent, never an address).
const roomName = (mode, name) => mode === 'classic' ? name : `${mode}:${name}`;
const directoryName = (mode, region) => mode === 'classic' ? `dir:${region}` : `dir:${mode}:${region}`;
const count = (env, kind, what, where, mode) => { try { env.METRICS?.writeDataPoint({ indexes: [kind], blobs: [kind, what, where || '', mode], doubles: [1] }); } catch {} };

// Joins refused here, before any room is asked, are also counted for the hourly totals. They are kept in this
// isolate and sent to the region's directory at most once a minute, so a flood of refused joins buys at most one
// Durable Object write a minute per isolate. Counts still held when the isolate ends are lost; Analytics Engine
// has the exact numbers.
const held = new Map();
let sentAt = 0;
function refuse(env, ctx, region, key, mode) {
  const name = directoryName(mode, region);
  const c = held.get(name) ?? held.set(name, {}).get(name);
  c[key] = (c[key] || 0) + 1;
  flush(env, ctx);
}
function flush(env, ctx) {
  if (!held.size || Date.now() - sentAt < 60_000 || !ctx) return;
  sentAt = Date.now();
  for (const [name, counts] of held) ctx.waitUntil(Promise.resolve()
    .then(() => env.DIRECTORY.getByName(name).report('', 0, undefined, counts))
    .catch(error => console.error(error)));
  held.clear();
}


function moved(url, pathname, headers) {
  url.pathname = pathname;
  return new Response(null, { status: 301, headers: { Location: url.href, ...headers } });
}

// A pre-move ranked tab fetches the old game page as HTML to mount its match.
// Navigating to that same address opens the unified lobby. A fragment that did
// not reach the Worker is inherited by the browser when following the redirect.
function oldHaulPage(request, url) {
  const path = url.pathname;
  if (/^\/crumbwar\/haul(?:\/(?:index\.html)?)?$/.test(path)) {
    const dest = request.headers.get('Sec-Fetch-Dest');
    const shell = dest === 'empty' || (dest === 'iframe' && url.searchParams.has('queued'));
    return moved(url, shell ? '/haul/play/' : '/haul/', { Vary: 'Sec-Fetch-Dest', 'Cache-Control': 'private, no-store' });
  }
  if (/^\/crumbwar\/duels\/haul(?:\/(?:index\.html)?)?$/.test(path)) return moved(url, '/haul/');
  if (path === '/crumbwar/duels/haul/lobby.js' || path === '/crumbwar/haul/haul.js') {
    url.searchParams.set('entry', path.endsWith('/lobby.js') ? 'lobby' : 'play');
    return moved(url, '/haul/legacy-entry.js');
  }
  if (path === '/crumbwar/duels/ratings.js') return moved(url, '/haul/ratings.js');
  if (path === '/crumbwar/duels/haul/transport.js') return moved(url, '/haul/ranked-transport.js');
  if (path.startsWith('/crumbwar/duels/haul/')) return moved(url, path.replace('/crumbwar/duels/haul/', '/haul/'));
  if (path.startsWith('/crumbwar/haul/')) return moved(url, path.replace('/crumbwar/haul/', '/haul/play/'));
  return null;
}

function oldDocument(request, url) {
  const dest = request.headers.get('Sec-Fetch-Dest');
  if (dest === 'document' || request.mode === 'navigate' && dest !== 'iframe') return true;
  if (dest === 'iframe') return !url.searchParams.has('queued');
  return !dest && /\btext\/html\b/.test(request.headers.get('Accept') ?? '');
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), q = url.searchParams, trusted = same(q.get('lt'), env.LOADTEST_KEY);
    const path = url.pathname;
    if (path === CARRY_PATH) {
      const asset = await env.ASSETS.fetch(request);
      if (url.origin !== OLD_ORIGIN || request.method !== 'HEAD' || request.headers.get('Origin') !== NEW_ORIGIN) return asset;
      // The new game checks the old bridge without cookies before replacing its current page.
      const headers = new Headers(asset.headers);
      headers.set('Access-Control-Allow-Origin', NEW_ORIGIN);
      headers.append('Vary', 'Origin');
      return new Response(null, { status: asset.status, headers });
    }
    // An OLD match shell is also a page address. For a page navigation, fetch the underlying games-static custom
    // domain. The Route runs first, so this subrequest reaches the custom domain without running this Route again.
    const shell = /^\/haul\/play(?:\/(?:index\.html)?)?$/.test(path);
    const alias = /^\/crumbwar\/(?:duels\/)?haul(?:\/(?:index\.html)?)?$/.test(path);
    if (url.origin === OLD_ORIGIN && (shell || alias) && oldDocument(request, url)) return fetch(request);
    if (shell) {
      const asset = await env.ASSETS.fetch(request);
      if (url.origin !== OLD_ORIGIN) return asset;
      const headers = new Headers(asset.headers);
      headers.append('Vary', 'Sec-Fetch-Dest, Accept');
      headers.set('Cache-Control', 'private, no-store');
      return new Response(asset.body, { status: asset.status, headers });
    }
    if (path === '/haul' || path === '/crumbwar') return moved(url, path + '/');
    // The wildcard also catches a slashless request with a query. Leave neighboring paths with games-static.
    if (url.origin === NEW_ORIGIN && !/^\/(?:haul|crumbwar)\//.test(path)) return fetch(request);
    if (path.startsWith(ARENA_API) || path.startsWith(LEGACY_ARENA_API)) return arenaFetch(request, env);
    if (path.startsWith('/crumbwar/')) {
      const redirect = oldHaulPage(request, url);
      if (redirect) return redirect;
    }
    const standalone = path.startsWith('/haul/');
    const base = standalone ? '/haul' : '/crumbwar';
    const mode = q.get('mode') ?? (standalone ? 'haul' : 'classic');
    const haul = isHaulMode(mode), version = haul ? HAUL_VERSION : PROTO;
    if (!haul && (standalone || !getMode(mode) || getMode(mode).enabled === false)) return new Response('unknown mode', { status: 400 });
    if (path === base + '/api/status') {
      if (!trusted) return new Response('not found', { status: 404 });
      const region = q.get('region') || 'enam';
      const body = q.get('room') ? await env.ROOM.getByName(roomName(mode, q.get('room'))).stats() : await env.DIRECTORY.getByName(directoryName(mode, region)).list();
      return Response.json(body, { headers: { 'Cache-Control': 'no-store' } });
    }
    // The watch job reads this. It needs no key: an alert names a room, a head count and a tick rate, nothing about a
    // player, and only the last six hours are shown. Alerts from load test rooms are shown to the load test key only.
    if (path === base + '/api/health') {
      // Each read reaches the one `alerts` Directory object. Count it per address, as the Arena board is.
      if (!trusted && env.JOIN_LIMIT) {
        let ok = true;
        try { ok = (await env.JOIN_LIMIT.limit({ key: 'health:' + addrKey(request.headers.get('CF-Connecting-IP') || 'local') })).success; } catch {}
        if (!ok) return new Response('too many requests, wait a minute', { status: 429, headers: { 'Retry-After': '60' } });
      }
      const alerts = await env.DIRECTORY.getByName('alerts').alerts(Date.now() - 6 * 3600_000, trusted);
      return Response.json({ now: Date.now(), alerts }, { headers: { 'Cache-Control': trusted ? 'no-store' : 'public, max-age=60' } });
    }
    // Hourly totals for the last 14 days (or ?hours=N), per region, from each regional directory. Numbers only.
    // `lt` holds load test rooms and is left out of the totals. Same key check as the status call.
    if (path === base + '/api/metrics') {
      if (!trusted) return new Response('not found', { status: 404 });
      const hours = Math.min(KEEP_HOURS, Math.max(1, Number(q.get('hours')) || KEEP_HOURS)), since = hourOf(Date.now()) - (hours - 1) * HOUR, byRegion = {};
      // A region whose directory fails is logged and named in missing, so its gap is not read as an empty hour.
      const missing = [];
      await Promise.all([...REGIONS, 'lt'].map(async r => { byRegion[r] = await env.DIRECTORY.getByName(directoryName(mode, r)).metrics(since).catch(error => { console.error('metrics', r, String(error?.message ?? error)); missing.push(r); return []; }); }));
      return Response.json({ now: Date.now(), hours, mode, protocol: version, ...summarize(byRegion), missing: missing.sort() }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (path !== (standalone ? '/haul/socket' : '/crumbwar/play')) return new Response('not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected a WebSocket', { status: 426 });
    // A browser on another site sends that site's Origin. Refuse it, so nobody can embed the game's sockets.
    const where = request.cf?.continent || '';
    const hint = HINTS[where] ?? 'enam', cap = Number(env.HUMAN_CAP || 60);
    flush(env, ctx);
    if (!trusted && !sameSite(request.headers.get('Origin'), url)) { count(env, 'join', 'forbidden', where, mode); refuse(env, ctx, hint, 'refusedForbidden', mode); return new Response('forbidden', { status: 403 }); }
    // Version check, page side: before the rate limit, so the reload that follows is the join that counts.
    if (pageVerdict(q.get('v'), version) === 'reload') { count(env, 'join', 'stale-page', where, mode); refuse(env, ctx, hint, 'refusedStalePage', mode); return closeWith(UPDATE_CODE, 'game updated'); }
    const ip = addrKey(request.headers.get('CF-Connecting-IP') || 'local');
    // Joins from one address are limited before the directory or any room does work. The count is kept per
    // Cloudflare location and is approximate (Cloudflare documentation). If the limiter fails, the join goes on.
    if (!trusted && env.JOIN_LIMIT) {
      let ok = true;
      try { ok = (await env.JOIN_LIMIT.limit({ key: ip })).success; } catch {}
      if (!ok) { count(env, 'join', 'limited', where, mode); refuse(env, ctx, hint, 'refusedLimited', mode); return new Response('too many joins, wait a minute', { status: 429, headers: { 'Retry-After': '30' } }); }
    }
    let resume = /^[0-9a-f]{16}$/.test(q.get('resume') || '') ? q.get('resume') : '';
    const join = (name, extra = '') => env.ROOM.get(env.ROOM.idFromName(roomName(mode, name)), { locationHint: REGIONS.has(name.split('-')[0]) ? name.split('-')[0] : hint })
      .fetch(new Request(`https://room/?name=${name}&mode=${mode}&v=${version}&ip=${encodeURIComponent(ip)}${trusted ? '&trusted=1' : ''}${resume ? '&resume=' + resume : ''}${extra}`, request));
    // A load test names its own room and size. Those rooms are never offered to anyone else.
    if (trusted && /^lt-[a-z0-9]{1,16}$/.test(q.get('room') || '')) return join(q.get('room'), (/^\d{1,3}$/.test(q.get('cap') || '') ? '&cap=' + q.get('cap') : '') + (/^\d{1,3}$/.test(q.get('burn') || '') ? '&burn=' + q.get('burn') : ''));
    // Coming back after a dropped connection: the same room, if it still remembers the token.
    // `avoid`: a page that met a room of another protocol (one from before rooms could refuse) asks not to be sent there again.
    const back = q.get('room') || '', avoid = /^[a-z]{2,5}-\d{1,5}$/.test(q.get('avoid') || '') ? q.get('avoid') : '';
    const tried = avoid ? [avoid] : [];
    const tryJoin = async (name, extra) => {
      try { return await join(name, extra); }
      catch (error) { console.error(error); return null; }
    };
    const seats = mode === PRACTICE_MODE ? 1 : haul ? 2 : cap - 2;
    const address = haul && !trusted ? await seatDigest(ip) : null;
    const assignedJoin = async (region, resumeRoom, inviteRoom) => {
      const reservation = crypto.randomUUID();
      const deadline = Date.now() + RESERVATION_MS;
      let dir, name;
      try {
        dir = env.DIRECTORY.getByName(directoryName(mode, region));
        if (inviteRoom) {
          const result = await dir.reserveInvite(inviteRoom, seats, version, reservation);
          if (result === 'full') return closeWith(ROOM_FULL_CODE, 'full');
          if (result !== 'reserved') return null;
          name = inviteRoom;
        } else name = await dir.assign(region, seats, tried, version, reservation, address, resumeRoom);
      } catch (error) {
        console.error(error);
        if (resumeRoom) return tryJoin(resumeRoom, '&explicit=1&recover=1');
        return new Response('directory unavailable', { status: 503 });
      }
      if (!name) {
        refuse(env, ctx, region, 'refusedLimited', mode);
        return closeWith(HAUL_ADDRESS_LIMIT_CODE, 'address seat limit');
      }
      const r = await tryJoin(name, '&reservation=' + reservation + (address ? '&deadline=' + deadline : '') + (inviteRoom ? '&invite=1' : ''));
      if (!r || r.status >= 400) await dir.cancel(name, reservation, Boolean(address)).catch(error => console.error(error));
      if (inviteRoom && r?.status === 409) return closeWith(ROOM_FULL_CODE, 'full');
      if (!r || r.status === 409 || r.status === STALE_ROOM_STATUS) tried.push(name);
      return r;
    };
    // Only a name the directory could have issued (<region>-<n>): any other prefix would create a Room object per name.
    const region = back.split('-')[0];
    const namedRoom = back !== avoid && /^[a-z]{2,5}-\d{1,5}$/.test(back) && REGIONS.has(region);
    if (!haul && !q.has('resume') && namedRoom) {
      const r = await assignedJoin(region, null, back);
      if (r && r.status !== 410 && r.status !== STALE_ROOM_STATUS) return r;
    }
    if (resume && namedRoom) {
      let r = await tryJoin(back, '&explicit=1');
      if (haul && r?.status === 428) r = await assignedJoin(region, back);
      if (r?.status === 101 || (haul && r && r.status !== STALE_ROOM_STATUS)) return r;
      if (!r || r.status === STALE_ROOM_STATUS) {
        tried.push(back);
        // A different table cannot honor this table's seat token.
        resume = '';
      }
    }
    for (let i = 0; i < 3; i++) {
      const r = await assignedJoin(hint);
      // 409: full. 421: the room runs another protocol (old code after a deploy); its players stay, new ones go elsewhere.
      if (r && r.status !== 409 && r.status !== STALE_ROOM_STATUS) return r;
    }
    refuse(env, ctx, hint, 'refusedBusy', mode);
    return new Response('busy', { status: 503 });
  },
};
