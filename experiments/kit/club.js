// Friends' clubs: a small private board for a group of friends on the daily games, joined by link, no account.
// The server is workers/lab-ai/src/club.mjs (/lab-api/club/...). /today/ makes, joins, shows and leaves clubs; a daily game
// calls clubScore after its score was accepted on the public daily board, and clubForget when the player stops sharing.
//
//   import { clubs, makeClub, joinClub, leaveClub, readClub, clubScore, clubForget, clubLink, clubFromLink } from '../kit/club.js';
//   clubs()                                   [{ c: CODE, k: member key, n: name }] on this device, at most CLUB_MAX
//   await makeClub('River crew')              { code, name } | { error }
//   await joinClub(code)                      { name, members } | { error: 'full' | 'none' | 'max' | 'net' }
//   await leaveClub(code)                     always forgets it here; tells the server when it can, and again later if not
//   await readClub(code)                      { name, members, day, rows: [{ g, n, s }] } | { error }
//   clubScore({ g, id, n, s, r })             nothing at all when this device is in no club
//   clubForget(id)                            take that public board id's rows off this device's clubs
//
// Storage: kit:clubs = { v: 1, list: [{ c, k, n }] }. k is a random member key made here and sent only to the club's own
// address; it is the only thing that lets this device post to the club. The format never changes (kit/README.md).
// kit:clubs:waiting = { v: 1, leave: [{ c, k }], join: [{ c, k, t }], make: { k, t } | null } (2026-12-22, lab-igx): what
// the server has not confirmed yet. leave: clubs left here whose seat the server may still hold; the key is kept until the
// server says the seat is gone, and every later club call asks again. join: the key a join was sent with, written before
// the request, so a join asked again takes the same seat and not a second one. make: the key a make was sent with, so a
// make asked again the same day gets the same club (the server's /make). A device that cannot write this record (storage
// blocked) makes and joins nothing. The record never leaves the device (kit/account-sync.js does not carry it).
// Since 2026-12-22 the club's code travels in the request body, never in the address (lab-30s).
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

export const CLUB_WAITING = 'kit:clubs:waiting';
const WAIT_MAX = 8, WAIT_DAYS = 30 * 86400_000;
const pair = x => x && typeof x === 'object' && cleanClubCode(x.c) === x.c && goodKey(x.k);
function waiting(store = { readJson, writeJson }) {
  const w = store.readJson(CLUB_WAITING, null), ok = w && w.v === 1;
  return {
    leave: ok && Array.isArray(w.leave) ? w.leave.filter(pair).map(x => ({ c: x.c, k: x.k })).slice(-WAIT_MAX) : [],
    join: ok && Array.isArray(w.join) ? w.join.filter(x => pair(x) && Number.isFinite(x.t)).map(x => ({ c: x.c, k: x.k, t: x.t })).slice(-WAIT_MAX) : [],
    make: ok && w.make && goodKey(w.make.k) && Number.isFinite(w.make.t) ? { k: w.make.k, t: w.make.t } : null,
  };
}
// Every change reads the record again and writes it in the same step, so two tabs do not undo each other.
function wait(change, store = { readJson, writeJson }) { const w = waiting(store); change(w); return store.writeJson(CLUB_WAITING, { v: 1, leave: w.leave.slice(-WAIT_MAX), join: w.join.slice(-WAIT_MAX), make: w.make }) !== false; }
const sameDay = (a, b) => new Date(a).toISOString().slice(0, 10) === new Date(b).toISOString().slice(0, 10);

export function memberKey(random = n => globalThis.crypto.getRandomValues(new Uint8Array(n))) {
  return Array.from(random(24), b => (b % 36).toString(36)).join('');
}
export function clubLink(code, where = globalThis.location) { const u = new URL('/today/', where.href); u.searchParams.set('club', code); return withSrc(u.href); }
export function clubFromLink(where = globalThis.location) { try { return cleanClubCode(new URL(where.href).searchParams.get('club')); } catch { return ''; } }

async function call(path, body, { fetcher = globalThis.fetch, ms = 5000 } = {}) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    const res = await fetcher(`${API}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal, keepalive: true });
    let out = null; try { out = await res.json(); } catch {}
    if (res.ok && out && typeof out === 'object') return out;
    // 'none' only when the club's own server says so: a 404 from anywhere else (a route that is not there yet, an edge
    // error page) is a failed request, and must not read as a club that was deleted.
    return { error: res.status === 409 ? 'full' : (res.status === 404 || res.status === 410) && out?.error === 'none' ? 'none' : res.status === 429 ? 'busy' : 'net' };
  } catch { return { error: 'net' }; } finally { clearTimeout(timer); }
}

// One club change at a time on this page: a join waits for the leave before it, and so on.
let line = Promise.resolve();
const inLine = job => { const next = line.then(job, job); line = next.catch(() => {}); return next; };

// Ask the server again about every seat left here that it has not confirmed. Each asks with the key the seat was taken
// with; a seat that is gone, or a club that is, ends the asking. Harmless to repeat, and two tabs may both ask.
async function settle(opts) {
  const now = (opts.now ?? Date.now)();
  wait(w => { w.join = w.join.filter(x => now - x.t < WAIT_DAYS); if (w.make && !sameDay(w.make.t, now)) w.make = null; }, opts.store);
  for (const x of waiting(opts.store).leave) {
    const out = await call('leave', { c: x.c, k: x.k }, opts);
    if (!out.error || out.error === 'none') wait(w => { w.leave = w.leave.filter(y => !(y.c === x.c && y.k === x.k)); }, opts.store);
  }
}
const anyWaiting = store => { const w = waiting(store); return w.leave.length > 0; };

export function makeClub(name, opts = {}) {
  return inLine(async () => {
    if (clubs(opts.store).length >= CLUB_MAX) return { error: 'max' };
    const now = (opts.now ?? Date.now)(), had = waiting(opts.store).make;
    // The key is written down before the request. Asked again the same day (the answer was lost), it gets the same club.
    const k = had && sameDay(had.t, now) ? had.k : memberKey();
    if (!wait(w => { w.make = { k, t: had && had.k === k ? had.t : now }; }, opts.store)) return { error: 'store' };
    const out = await call('make', { name: String(name ?? '').slice(0, 64), k }, opts);
    // 'made': this key made a club today and is no longer in it. The server makes no second one for it; the next try takes a new key.
    if (out.error === 'made') wait(w => { w.make = null; }, opts.store);
    if (out.error || !cleanClubCode(out.code)) return { error: out.error ?? 'net' };
    const n = text(out.name, CLUB_NAME), list = clubs(opts.store); // read again: another tab may have changed it meanwhile
    const kept = list.some(x => x.c === out.code) || (list.length < CLUB_MAX && save([...list, { c: out.code, k, n }], opts.store) !== false);
    wait(w => { w.make = null; if (!kept) w.leave.push({ c: out.code, k }); }, opts.store);
    if (!kept) { await settle(opts); return { error: list.length >= CLUB_MAX ? 'max' : 'store' }; }
    return { code: out.code, name: n };
  });
}

export function joinClub(code, opts = {}) {
  return inLine(async () => {
    let list = clubs(opts.store), had = list.find(x => x.c === code);
    if (!had && list.length >= CLUB_MAX) return { error: 'max' };
    // A seat left here and not yet given up on the server goes first, so the leave cannot land after this join.
    if (waiting(opts.store).leave.some(x => x.c === code)) { await settle(opts); if (waiting(opts.store).leave.some(x => x.c === code)) return { error: 'net' }; }
    const now = (opts.now ?? Date.now)(), was = waiting(opts.store).join.find(x => x.c === code);
    const k = had?.k ?? was?.k ?? memberKey();
    if (!had && !wait(w => { w.join = [...w.join.filter(x => x.c !== code), { c: code, k, t: now }]; }, opts.store)) return { error: 'store' };
    const out = await call('join', { c: code, k }, opts);
    // 'full' and 'none' mean no seat was taken; any other failure may have taken one, so the key stays for the next try.
    if (out.error) { if (out.error === 'full' || out.error === 'none') wait(w => { w.join = w.join.filter(x => x.c !== code); }, opts.store); return out; }
    const n = text(out.name, CLUB_NAME) || 'Friends';
    list = clubs(opts.store); had = list.find(x => x.c === code); // read again: another tab may have changed it meanwhile
    let kept;
    if (had) kept = had.k === k ? save(list.map(x => (x.c === code ? { ...x, n } : x)), opts.store) !== false : false; // another tab sat down first: its seat stays
    else kept = list.length < CLUB_MAX && save([...list, { c: code, k, n }], opts.store) !== false;
    const extra = !kept && had?.k !== k; // a seat taken with this key that this device does not keep is given back
    wait(w => { w.join = w.join.filter(x => x.c !== code); if (extra) w.leave.push({ c: code, k }); }, opts.store);
    if (extra) await settle(opts);
    if (!kept && !had) return { error: list.length >= CLUB_MAX ? 'max' : 'store' };
    return { name: n, members: out.members };
  });
}

export function leaveClub(code, opts = {}) {
  return inLine(async () => {
    const list = clubs(opts.store), had = list.find(x => x.c === code);
    if (!had) return { ok: true };
    // The key is kept until the server confirms, so a leave made offline is finished later (settle).
    const noted = wait(w => { w.leave = [...w.leave.filter(x => !(x.c === code && x.k === had.k)), { c: code, k: had.k }]; }, opts.store);
    save(clubs(opts.store).filter(x => x.c !== code), opts.store);
    if (noted) { await settle(opts); return waiting(opts.store).leave.some(x => x.c === code && x.k === had.k) ? { error: 'net' } : { ok: true }; }
    return call('leave', { c: code, k: had.k }, opts);
  });
}

export async function readClub(code, opts = {}) {
  if (anyWaiting(opts.store)) inLine(() => settle(opts)).catch(() => {}); // not awaited: a read never waits on a leave
  const out = await call('read', { c: code }, opts);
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
