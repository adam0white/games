// Friends' clubs: a small private board for a group of friends on the daily games, joined by link, no account.
// The server is workers/lab-ai/src/club.mjs (/lab-api/club/...). /today/ makes, joins, shows and leaves clubs; a daily game
// calls clubScore after its score was accepted on the public daily board, and clubForget when the player stops sharing.
//
//   import { clubs, makeClub, joinClub, leaveClub, readClub, clubScore, clubForget, clubLink, clubFromLink } from '../kit/club.js';
//   clubs()                                   [{ c: CODE, k: member key, n: name }] on this device, at most CLUB_MAX
//   await makeClub('River crew')              { code, name } | { error }
//   await joinClub(code)                      { name, members } | { error: 'full' | 'none' | 'max' | 'busy' | 'storage' | 'net' }
//   await leaveClub(code)                     forgets the key only after the Worker confirms the leave
//   await readClub(code)                      { name, members, day, rows: [{ g, n, s }] } | { error }
//   clubScore({ g, id, n, s, r })             nothing at all when this device is in no club
//   clubForget(id)                            take that public board id's rows off this device's clubs
//
// Storage: kit:clubs = { v: 1, list: [{ c, k, n }] }. k is a random member key made here and sent only to the club's own
// address; it is the only thing that lets this device post to the club. The format never changes (kit/README.md).
import { readJson, writeJson } from './save.js';
import { withSrc } from './friend.js';

export const CLUB_KEY = 'kit:clubs', CLUB_MAX = 5, CLUB_NAME = 24;
const API = '/lab-api/club';
export const CLUB_CODE = /^[A-HJ-NP-Z2-9]{8}$/;
export const cleanClubCode = v => { const s = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return CLUB_CODE.test(s) ? s : ''; };
const goodKey = v => typeof v === 'string' && /^[A-Za-z0-9]{16,40}$/.test(v);
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

// A request in flight or awaiting rollback has a saved credential but is not yet a confirmed membership.
const reservations = new Map();
export function clubs(store) { return savedClubs(store).filter(x => !reservations.has(x.k)); }
function savedClubs(store = { readJson, writeJson }) {
  const saved = store.readJson(CLUB_KEY, null);
  const list = saved && saved.v === 1 && Array.isArray(saved.list) ? saved.list : [];
  const seen = new Set();
  return list.filter(x => x && cleanClubCode(x.c) === x.c && goodKey(x.k) && !seen.has(x.c) && seen.add(x.c))
    .map(x => ({ c: x.c, k: x.k, n: text(x.n, CLUB_NAME) || 'Friends' })).slice(0, CLUB_MAX);
}
const save = (list, store = { readJson, writeJson }) => store.writeJson(CLUB_KEY, { v: 1, list: list.slice(0, CLUB_MAX) });

export function memberKey(random = n => globalThis.crypto.getRandomValues(new Uint8Array(n))) {
  return Array.from(random(24), b => (b % 36).toString(36)).join('');
}
export function clubLink(code, where = globalThis.location) { const u = new URL('/today/', where.href); u.searchParams.set('club', code); return withSrc(u.href); }
export function clubFromLink(where = globalThis.location) { try { return cleanClubCode(new URL(where.href).searchParams.get('club')); } catch { return ''; } }

async function call(path, body, { fetcher = globalThis.fetch, ms = 5000 } = {}) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    const init = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }
      : { headers: { accept: 'application/json' } };
    const res = await fetcher(`${API}/${path}`, { ...init, referrerPolicy: 'origin', signal: stop.signal });
    let out = null; try { out = await res.json(); } catch {}
    if (res.ok && out && typeof out === 'object') return out;
    // Only the old Worker's explicit unknown-route response permits a code in the path. A missing club says 'none'.
    if (res.status === 404 && out?.error === 'not found') return { error: 'legacy' };
    if (res.status === 503 && out?.error === 'daily cap') return { error: 'busy' };
    return { error: res.status === 409 ? 'full' : res.status === 404 || res.status === 410 ? 'none' : res.status === 429 ? 'busy' : 'net' };
  } catch { return { error: 'net' }; } finally { clearTimeout(timer); }
}

async function access(code, action, opts) {
  if (!CLUB_CODE.test(code)) return { error: 'none' };
  const out = await call('access', { code, ...action }, opts);
  return out.error === 'legacy' ? call(code, action, opts) : out;
}

// Read inside the lock, including the five-club check. Re-read before committing too, for pages without Web Locks.
const storageError = { error: 'storage' };
let tail = Promise.resolve();
function change(fn) {
  const run = async () => {
    const locks = globalThis.navigator?.locks;
    return locks ? locks.request(CLUB_KEY, fn) : fn();
  };
  tail = tail.then(run).catch(() => storageError);
  return tail;
}
function forget(c, k, store) {
  const list = savedClubs(store);
  const rest = list.filter(x => x.c !== c || x.k !== k);
  if (rest.length !== list.length && !save(rest, store)) return false;
  reservations.delete(k);
  return true;
}

// Uncertain requests may already have taken a seat. Undo them with the saved key, including on reconnect.
// Only /new on the legacy Worker returns a different code from the one reserved here.
async function rollback(opts) {
  for (const [k, seat] of reservations) {
    if (seat.store !== opts.store) continue;
    if (seat.remote && !(await access(seat.remote, { leave: k }, opts)).ok) return false;
    if (!forget(seat.c, k, opts.store)) return false;
  }
  return true;
}
export function retryClubCleanup(opts = {}) {
  return reservations.size ? change(() => rollback(opts)) : Promise.resolve(true);
}

async function create(name, k, opts) {
  const out = await call('create', { name, k }, opts);
  if (out.error === 'legacy') return call('new', { name, k }, opts);
  if (out.error !== 'net') return out;
  // Only /create is safe to replay. The old /new chooses a fresh code every time.
  const retry = await call('create', { name, k }, opts);
  return retry.error ? out : retry;
}

async function enter(c, k, name, making, opts) {
  if (!await rollback(opts) || globalThis.navigator?.onLine === false) return { error: 'net' };
  const list = savedClubs(opts.store), had = list.find(x => x.c === c);
  if (!had && list.length >= CLUB_MAX) return { error: 'max' };
  if (making && had) return { error: 'net' };
  if (had) k = had.k;
  else {
    if (!save([...list, { c, k, n: text(name, CLUB_NAME) || 'Friends' }], opts.store)) return storageError;
    reservations.set(k, { c, remote: c, store: opts.store });
  }
  const out = making ? await create(name, k, opts) : await access(c, { join: k }, opts);
  const code = making ? out.code : c, n = text(out.name, CLUB_NAME) || 'Friends';
  if (out.error || !CLUB_CODE.test(code)) {
    if (!had) {
      if (out.error && out.error !== 'net') reservations.get(k).remote = null; // definite refusal
      await rollback(opts);
    }
    return out.error ? out : { error: 'net' };
  }
  const current = savedClubs(opts.store), seat = current.find(x => x.c === c && x.k === k);
  const saved = seat && ((seat.n === n && c === code) || save(current.map(x => x === seat ? { c: code, k, n } : x), opts.store));
  if (!saved) {
    if (!had) {
      reservations.get(k).remote = code;
      await rollback(opts);
    }
    return storageError;
  }
  reservations.delete(k);
  return making ? { code, name: n } : { name: n, members: out.members };
}

export function makeClub(name, opts = {}) {
  return change(async () => {
    // Same derivation as /create. The code is available before the request without exposing the member key.
    const k = memberKey(), hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k)));
    const c = Array.from(hash.slice(0, 8), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b & 31]).join('');
    return enter(c, k, String(name ?? '').slice(0, 64), true, opts);
  });
}

export function joinClub(code, opts = {}) {
  if (!CLUB_CODE.test(code)) return Promise.resolve({ error: 'none' });
  return change(() => enter(code, memberKey(), opts.name, false, opts));
}

export function leaveClub(code, opts = {}) {
  return change(async () => {
    const had = clubs(opts.store).find(x => x.c === code);
    if (had && opts.key && had.k !== opts.key) return { ok: true };
    // The card still knows its seat if storage became unreadable after it was drawn.
    const key = had?.k ?? opts.key;
    if (!key) return { ok: true };
    const out = await access(code, { leave: key }, opts);
    if (out.ok !== true) return out.error ? out : { error: 'net' };
    return forget(code, key, opts.store) ? { ok: true } : storageError;
  });
}

export async function readClub(code, opts = {}) {
  const out = await access(code, null, opts);
  if (out.error) return out;
  const rows = (Array.isArray(out.rows) ? out.rows : []).filter(r => r && typeof r.g === 'string' && typeof r.n === 'string' && Number.isFinite(r.s)).map(r => ({ g: r.g, n: r.n.slice(0, 32), s: Math.floor(r.s) }));
  return { name: text(out.name, CLUB_NAME) || 'Friends', members: Number.isInteger(out.members) ? out.members : 0, day: text(out.day, 10), rows };
}

// After the public daily took the run. Sends nothing when this device is in no club.
export async function clubScore({ g, id, n, s, r }, opts = {}) {
  const list = clubs(opts.store);
  if (!list.length) return null;
  const out = await call('score', { g, id, n, s, r, c: list.map(x => [x.c, x.k]) }, opts);
  return out.error ? null : out;
}
export async function clubForget(id, opts = {}) {
  const list = clubs(opts.store);
  if (!list.length || !id) return null;
  return call('remove', { id, c: list.map(x => x.c) }, opts);
}
