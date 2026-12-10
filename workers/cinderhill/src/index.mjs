// Cinderhill friends' hill: the room spike (S1 deployed, roadmap 04). Routes, all under /room/<code>/:
//   ws      WebSocket join; query proto, sim, have, token (and role, ants, seed where DEBUG_ROLES is "1")
//   stats   the room's counters (JSON)
//   log     the room's whole command log, only where DEBUG_ROLES is "1"
//   bench   runs ?ticks= ticks of a fresh sim with ?ants= ants in one call, only where DEBUG_ROLES is "1" (read its CPU in wrangler tail)
// One Durable Object per room code (getByName). Joins are rate limited per address, as in Crumbwar.
export { HillRoom } from './room.mjs';

const CODE = /^[a-z0-9]{4,24}$/;
// A browser always sends Origin on a WebSocket upgrade; Node test clients send none. A foreign page may not join.
// The site's two hosts (worker-settings.mjs siteHosts), exact match, and a local server.
const ORIGIN = /^(https:\/\/(play\.adamwhite\.work|pocketpicnic\.party)|http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?)$/;

/** An IPv6 address's /64 (one subscriber's usual allocation), so rotating the low bits does not get new keys. */
export function addressKey(ip) {
  if (!ip.includes(':')) return ip;
  try {
    const h = new URL(`http://[${ip}]/`).hostname.slice(1, -1), [l = '', r = ''] = h.split('::');
    const head = l ? l.split(':') : [], tail = r ? r.split(':') : [];
    const all = h.includes('::') ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail] : head;
    return `${all.slice(0, 4).map(x => x.padStart(4, '0')).join(':')}::/64`;
  } catch { return 'unknown'; }
}

/** The join limiter, keyed per address (an IPv6 /64 is one key). A limiter error, or a missing binding, refuses: it fails
 *  closed (review 2026-12-07: a deploy without the binding let every join through). Joins and stats reads count separately. */
async function limited(env, request, kind) {
  if (!env.JOIN_LIMIT) { console.error(new Error('JOIN_LIMIT binding missing')); return true; }
  try { return !(await env.JOIN_LIMIT.limit({ key: kind + addressKey(request.headers.get('cf-connecting-ip') || 'unknown') })).success; } catch (e) { console.error(e); return true; }
}
const busy = () => new Response('too many joins, wait a minute', { status: 429, headers: { 'Retry-After': '30' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return Response.json({ ok: true, version: env.VERSION?.id ?? 'local' });
    const m = url.pathname.match(/^\/room\/([^/]+)\/(ws|stats|log|bench)$/);
    if (!m || !CODE.test(m[1])) return new Response('not found', { status: 404 });
    const room = env.ROOM.getByName(`hill:${m[1]}`);
    if (m[2] === 'stats') return (await limited(env, request, 'stats:')) ? busy() : Response.json(await room.stats());
    if (m[2] === 'log' || m[2] === 'bench') {
      if (env.DEBUG_ROLES !== '1') return new Response('not found', { status: 404 });
      return Response.json(m[2] === 'log' ? await room.log() : await room.bench(Number(url.searchParams.get('ants')), Number(url.searchParams.get('ticks'))));
    }
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected a WebSocket', { status: 426 });
    const origin = request.headers.get('Origin');
    if (origin && !ORIGIN.test(origin)) return new Response('origin', { status: 403 });
    if (await limited(env, request, '')) return busy();
    return room.fetch(request);
  },
};
