// Friends' clubs: a small private board for a group of friends on the daily games, joined by link, no account.
// The server is workers/lab-ai/src/club.mjs (/lab-api/club/...). /today/ makes, joins, shows and leaves clubs; a daily game
// calls clubScore after its score was accepted on the public daily board, and clubForget when the player stops sharing.
//
//   import { clubs, makeClub, joinClub, leaveClub, readClub, clubScore, clubForget, clubLink, clubFromLink } from '../kit/club.js';
//   clubs()                                   [{ c: CODE, k: member key, n: name }] on this device, at most CLUB_MAX
//   await makeClub('River crew')              { code, name } | { error }
//   await joinClub(code)                      { name, members } | { error: 'full' | 'none' | 'max' | 'net' }
//   await leaveClub(code)                     always forgets it here; tells the server when it can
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

export function clubs(store = { readJson, writeJson }) {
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
    const res = await fetcher(`${API}/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal, keepalive: true } : { signal: stop.signal, headers: { accept: 'application/json' } });
    let out = null; try { out = await res.json(); } catch {}
    if (res.ok && out && typeof out === 'object') return out;
    return { error: res.status === 409 ? 'full' : res.status === 404 || res.status === 410 ? 'none' : res.status === 429 ? 'busy' : 'net' };
  } catch { return { error: 'net' }; } finally { clearTimeout(timer); }
}

export async function makeClub(name, opts = {}) {
  const list = clubs(opts.store);
  if (list.length >= CLUB_MAX) return { error: 'max' };
  const k = memberKey(), out = await call('new', { name: String(name ?? '').slice(0, 64), k }, opts);
  if (out.error || !cleanClubCode(out.code)) return { error: out.error ?? 'net' };
  save([...list, { c: out.code, k, n: text(out.name, CLUB_NAME) }], opts.store);
  return { code: out.code, name: text(out.name, CLUB_NAME) };
}

export async function joinClub(code, opts = {}) {
  const list = clubs(opts.store), had = list.find(x => x.c === code);
  if (!had && list.length >= CLUB_MAX) return { error: 'max' };
  const k = had?.k ?? memberKey(), out = await call(code, { join: k }, opts);
  if (out.error) return out;
  const n = text(out.name, CLUB_NAME) || 'Friends';
  save(had ? list.map(x => (x.c === code ? { ...x, n } : x)) : [...list, { c: code, k, n }], opts.store);
  return { name: n, members: out.members };
}

export async function leaveClub(code, opts = {}) {
  const list = clubs(opts.store), had = list.find(x => x.c === code);
  save(list.filter(x => x.c !== code), opts.store);
  return had ? call(code, { leave: had.k }, opts) : { ok: true };
}

export async function readClub(code, opts = {}) {
  const out = await call(code, null, opts);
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
