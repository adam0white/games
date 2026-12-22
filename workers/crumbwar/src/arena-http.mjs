import { ARENA_API, LEGACY_ARENA_API, POOL } from './arena-config.mjs';
import { addrKey } from './addr-key.mjs';
import { guestCookie, LEGACY_COOKIE_PATH, needsRenewal, newGuest, readCarry, readGuest, signCarry, UUID, validAdminKey } from './arena-identity.mjs';
import { NEW_ORIGIN, NONCE, OLD_ORIGIN } from '../public/haul/carry-protocol.js';
import { BOT_ANCHORS } from '../public/haul/bot-anchors.js';
import { botListing, DAY_MS } from '../public/haul/ratings.js';
import { HAUL_VERSION } from '../public/haul/play/wire.js';
import { checkNewGuest } from './turnstile.mjs';
import { admission, cachedAdmission } from './budget.mjs';
import { BUDGET_CODE, UPDATE_CODE } from '../public/crumbwar/shared/version.js';

const admissions = new Set(['join', 'challenge', 'practice', 'fallback', 'invite', 'claim']);
const reads = new Set(['status', 'board', 'play']);
const writes = new Set(['guest', 'profile', 'join', 'cancel', 'challenge', 'practice', 'fallback', 'invite', 'claim', 'tester-unlock']);
// `profile` too (2026-11-30): one Arena object serves every guest, and an alias change is a write to it.
// `cancel` too (sweep 2026-12-02): it updates the guest's row in the same object.
const limited = new Set(['join', 'cancel', 'challenge', 'practice', 'fallback', 'invite', 'claim', 'tester-unlock', 'profile']);
// `status` and `play` cannot share the 60 a minute limit: a queued page polls every second, and a dropped match page
// redials every 500 ms for 22 s, where a refused redial is a forfeit. Each counts on its own key against POLL_LIMIT
// (600 a minute per address), so polling tabs never use up the redials. See DECISIONS.md, "Round 2".
const polled = new Set(['status', 'play']);
// Only the rate limiter sees the address. A guest can clear their cookie.
const overLimit = async (env, request, scope, limiter = env.JOIN_LIMIT) => !!limiter &&
  !(await limiter.limit({ key: scope + ':' + addrKey(request.headers.get('CF-Connecting-IP') || 'local') })).success;
// Reads fail open, as joins do in index.mjs: a limiter outage must not hide the board.
const readOverLimit = (env, request, scope, limiter) => overLimit(env, request, scope, limiter).catch(() => false);
const json = (value, status = 200, headers) => Response.json(value, {
  status, headers: { 'Cache-Control': 'private, no-store', ...headers },
});
const fail = (status, error, headers) => json({ error }, status, headers);
// Browsers expose a refused upgrade as 1006. Send actionable refusals on the open socket.
export function closeWith(code, why) {
  const pair = new WebSocketPair();
  pair[1].accept(); pair[1].close(code, why);
  return new Response(null, { status: 101, webSocket: pair[0] });
}

async function readBody(request) {
  // Bound chunked requests too.
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0, text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1024) { void reader.cancel(); return null; }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const body = JSON.parse(text + decoder.decode());
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch { return null; }
}

async function carry(request, env, url, issue, legacy) {
  const count = outcome => {
    try { env.METRICS?.writeDataPoint({ indexes: ['arena-carry'], blobs: [issue ? 'issue' : 'redeem', outcome], doubles: [1] }); } catch {}
  };
  const done = (outcome, status, headers = {}) => {
    count(outcome);
    return new Response(null, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } });
  };
  if (url.origin !== (issue ? OLD_ORIGIN : NEW_ORIGIN) || (!issue && legacy)) return done('route', 404);
  if (request.method !== 'POST') return done('method', 405, { Allow: 'POST' });
  if (request.headers.get('Origin') !== url.origin) return done('origin', 403);
  if (!env.ARENA_SECRET) return done('unavailable', 503);
  try {
    if (await overLimit(env, request, 'arena-carry-' + (issue ? 'issue' : 'redeem'))) return done('limited', 429, { 'Retry-After': '60' });
    const body = await readBody(request);
    if (typeof body?.nonce !== 'string' || !NONCE.test(body.nonce)) return done('bad-nonce', 400);
    const guest = await readGuest(request.headers.get('Cookie'), env.ARENA_SECRET);
    if (issue) {
      if (!guest.id) return done(guest.invalid ? 'invalid-cookie' : 'no-guest', guest.invalid ? 401 : 204);
      const token = await signCarry(env.ARENA_SECRET, guest.id, body.nonce);
      count('issued');
      return json({ token });
    }
    const id = await readCarry(env.ARENA_SECRET, body.token, body.nonce);
    if (!id) return done('invalid-token', 401);
    if (guest.id) return done('kept', 204);
    const moved = await newGuest(env.ARENA_SECRET, Date.now(), id);
    return done('carried', 204, { 'Set-Cookie': guestCookie(moved) });
  } catch {
    return done('unavailable', 503);
  }
}

export async function arenaFetch(request, env, fetcher = fetch) {
  const url = new URL(request.url);
  const legacy = url.pathname.startsWith(LEGACY_ARENA_API);
  const action = url.pathname.slice((legacy ? LEGACY_ARENA_API : ARENA_API).length);
  if (action === 'carry-issue' || action === 'carry-redeem') return carry(request, env, url, action === 'carry-issue', legacy);
  if (action === 'admin/unpublish') {
    if (!await validAdminKey(request.headers.get('Authorization'), env.LOADTEST_KEY)) return fail(404, 'Unknown Arena route.');
    if (request.method !== 'POST') return fail(405, 'Method not allowed.', { Allow: 'POST' });
    const body = await readBody(request);
    if (typeof body?.alias !== 'string' || !body.alias.length || [...body.alias].length > 24) return new Response(null, { status: 400 });
    await env.ARENA.getByName(POOL).unpublish(body.alias);
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!reads.has(action) && !writes.has(action)) return fail(404, 'Unknown Arena route.');
  const method = writes.has(action) ? 'POST' : 'GET';
  if (request.method !== method) return fail(405, 'Method not allowed.', { Allow: method });
  const origin = request.headers.get('Origin');
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  // A status poll renews a queue ticket. A sibling origin must not keep it alive.
  if (action === 'status' && ((origin && origin !== url.origin) || ['same-site', 'cross-site'].includes(fetchSite))) {
    return fail(403, 'Use the Arena on this site.');
  }
  if ((method === 'POST' || action === 'play') && origin !== url.origin) {
    return fail(403, 'Use the Arena on this site.');
  }
  const supportsBots = request.headers.get('X-Haul-Bot-Terms') === '1';
  const ladder = env.ARENA.getByName(POOL);
  if (action === 'board') {
    // The board needs no cookie, and one Arena object serves every guest: count reads by address on their own key.
    if (await readOverLimit(env, request, 'arena-board')) return fail(429, 'Too many requests. Try again in a minute.', { 'Retry-After': '60' });
    const board = await ladder.board();
    if (!supportsBots) return json({ board });
    const now = Date.now(), day = Math.floor(now / DAY_MS);
    return json({ board, bots: BOT_ANCHORS.bots.map((_, i) => botListing(BOT_ANCHORS, i, { day })),
      resetInMs: DAY_MS - now % DAY_MS });
  }
  if (!env.ARENA_SECRET) return fail(503, 'Guest sign-in is unavailable.');
  if (polled.has(action) && await readOverLimit(env, request, 'arena-' + action, env.POLL_LIMIT)) {
    return fail(429, 'Too many requests. Try again in a minute.', { 'Retry-After': '60' });
  }

  let guest = await readGuest(request.headers.get('Cookie'), env.ARENA_SECRET);
  if (guest.invalid) {
    return fail(401, 'Guest cookie expired or invalid.', { 'Set-Cookie': guestCookie(null, legacy ? LEGACY_COOKIE_PATH : ARENA_API) });
  }
  // Only the old path receives a pre-move cookie. Check there before a guest
  // can acquire a second profile or lose a pending ticket on the new page.
  if (!legacy && !guest.id && (action === 'status' || action === 'guest')) {
    url.pathname = LEGACY_ARENA_API + action;
    url.search = '?copyGuest=1';
    return new Response(null, { status: 307, headers: { Location: url.href, 'Cache-Control': 'private, no-store' } });
  }
  if (!guest.id && action === 'status') return json(null);
  // A returning guest's `guest` call is a status read of the lobby (below), so it counts on the status budget (sweep 2026-12-02).
  if (guest.id && action === 'guest' && await readOverLimit(env, request, 'arena-status', env.POLL_LIMIT)) {
    return fail(429, 'Too many requests. Try again in a minute.', { 'Retry-After': '60' });
  }
  if (!guest.id && action !== 'guest') return fail(401, 'Join as a guest first.');
  if ((limited.has(action) || !guest.id) && await overLimit(env, request, 'arena')) {
    return fail(429, 'Too many joins. Try again in a minute.', { 'Retry-After': '60' });
  }
  if (admissions.has(action)) {
    const reason = await admission(env);
    if (reason) return fail(503, reason);
  }
  const creating = !guest.id;
  if (creating) {
    // After the redirect above, so the single-use token is spent on the request that makes the guest.
    const refused = await checkNewGuest(request, env, fetcher);
    if (refused) return refused;
    guest = await newGuest(env.ARENA_SECRET);
  }
  if (action === 'play') {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return fail(426, 'WebSocket upgrade required.');
    // A refused upgrade reads as 1006 and the page would redial past its reservation. Close with the update code (F6).
    if (url.searchParams.get('v') !== String(HAUL_VERSION)) return closeWith(UPDATE_CODE, 'game updated');
    const id = url.searchParams.get('match');
    if (!UUID.test(id)) return fail(404, 'Match unavailable.');
    const claim = await ladder.roster(id, guest.id, true);
    if (!claim) return fail(404, 'Match unavailable.');
    if (!claim.started) {
      const closed = await admission(env);
      if (closed) return closeWith(BUDGET_CODE, closed);
    }
    return env.ARENA_MATCH.getByName(id).fetch(new Request('https://match/play', {
      headers: { Upgrade: 'websocket', 'x-arena-player': guest.id, 'x-arena-match': id, 'x-arena-claim': JSON.stringify(claim) },
    }));
  }
  let body = {};
  if (['profile', 'claim', 'challenge'].includes(action) || (['fallback', 'cancel'].includes(action) && request.body)) {
    body = await readBody(request);
    if (!body) return fail(400, 'Expected a small JSON object.');
  }
  if (!supportsBots && action === 'challenge') return fail(409, 'Reload to review the current bot terms.');
  // A cached lobby can echo an entire offer. It can still take a human pair,
  // but it cannot attest to bot terms it doesn't understand.
  if (!supportsBots && action === 'fallback' && Object.keys(body).length) body.day = null;
  // A lobby refresh can also resume a running match. On a cache miss, inspect
  // the queue without pairing, then check admission only for a ticket or invite.
  const poll = action === 'status' || action === 'guest';
  if (poll && cachedAdmission(env) !== null) body.closed = true;
  let reply = await ladder.lobby(guest.id, poll ? 'status' : action, body);
  if (poll && body.closed && (reply.queued || reply.invite)) {
    const reason = await admission(env);
    if (reason) reply.budgetReason = reason;
    else if (reply.queued) reply = await ladder.lobby(guest.id, 'status', {});
  }
  if (reply.error) return fail(reply.status, reply.error);
  // A cached pre-ladder client throws on an unknown duel mode. Require a reload
  // before it can enter a reservation whose rating terms it cannot display.
  if (!supportsBots && reply.match?.kind === 'bot') return fail(409, 'Reload to resume the bot match.');
  if (!supportsBots && reply.recent) {
    reply.recent = reply.recent.map(row => row.kind === 'bot' ? { ...row, kind: 'practice' } : row);
  }
  const response = json(reply);
  // An active guest's cookie is reissued for the same id, at most once a day, on both paths (F3).
  const renewing = !creating && needsRenewal(guest);
  if (renewing) guest = await newGuest(env.ARENA_SECRET, Date.now(), guest.id);
  if (creating || renewing) response.headers.append('Set-Cookie', guestCookie(guest, LEGACY_COOKIE_PATH));
  if (creating || renewing || (legacy && url.searchParams.get('copyGuest') === '1')) {
    response.headers.append('Set-Cookie', guestCookie(guest));
  }
  return response;
}
