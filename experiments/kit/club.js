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
// kit-room:clubs:waiting = { v: 1, leave: [{ c, k }], join: [{ c, k, t }], make: { k, t, n } | null } (2026-12-22, lab-igx): what
// the server has not confirmed yet. leave: clubs left here whose seat the server may still hold; the key is kept until the
// server says the seat is gone, and every later club call asks again. join: the key a join was sent with, written before
// the request, so a join asked again takes the same seat and not a second one; a leave ends it, and a key that was left
// is never used again. make: the key and name a make was sent with, so the same make asked again the same day gets the
// same club (the server's /make). A device that cannot write this record (storage
// blocked) makes and joins nothing. The record never leaves the device: its key is under kit-room:, which kit/account-sync.js
// (ACCOUNT_NEVER) has always kept out of accounts, pages already open included.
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

export const CLUB_WAITING = 'kit-room:clubs:waiting';
const WAIT_MAX = 8, WAIT_DAYS = 30 * 86400_000;
const pair = x => x && typeof x === 'object' && cleanClubCode(x.c) === x.c && goodKey(x.k);
function waiting(store = { readJson, writeJson }) {
  const w = store.readJson(CLUB_WAITING, null), ok = w && w.v === 1;
  return {
    leave: ok && Array.isArray(w.leave) ? w.leave.filter(pair).map(x => ({ c: x.c, k: x.k })).slice(-WAIT_MAX) : [],
    join: ok && Array.isArray(w.join) ? w.join.filter(x => pair(x) && Number.isFinite(x.t)).map(x => ({ c: x.c, k: x.k, t: x.t })).slice(-WAIT_MAX) : [],
    make: ok && w.make && goodKey(w.make.k) && Number.isFinite(w.make.t) ? { k: w.make.k, t: w.make.t, n: text(w.make.n, 64) } : null,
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

async function call(path, body, { fetcher = globalThis.fetch, ms = 5000 } = {}, any404 = false) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    const res = await fetcher(`${API}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal, keepalive: true });
    let out = null; try { out = await res.json(); } catch {}
    if (res.ok && out && typeof out === 'object') return out;
    // 'none' only when the club's own server says so: a 404 from anywhere else (a route that is not there yet, an edge
    // error page) is a failed request, and must not read as a club that was deleted. Scores and removals (any404) keep the
    // older reading, where every 404 is 'none'.
    return { error: res.status === 409 ? (out?.error === 'made' ? 'made' : 'full') : (res.status === 404 || res.status === 410) && (any404 || out?.error === 'none') ? 'none' : res.status === 429 ? 'busy' : 'net' };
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
    // The seat is listed again (an account brought the club back with this key): it is kept, and the leave is called off.
    if (clubs(opts.store).some(y => y.c === x.c && y.k === x.k)) { wait(w => { w.leave = w.leave.filter(y => !(y.c === x.c && y.k === x.k)); }, opts.store); continue; }
    const out = await call('leave', { c: x.c, k: x.k }, opts);
    if (!out.error || out.error === 'none') wait(w => { w.leave = w.leave.filter(y => !(y.c === x.c && y.k === x.k)); }, opts.store);
  }
}
const anyWaiting = store => { const w = waiting(store); return w.leave.length > 0; };

// Finish what waits (seats left offline): after every make and join, and beside every read.
function clubsSettle(opts = {}) { return anyWaiting(opts.store) ? inLine(() => settle(opts)).catch(() => {}) : Promise.resolve(); }
const after = (job, opts) => { const out = inLine(job); out.then(() => clubsSettle(opts), () => {}); return out; };

export function makeClub(name, opts = {}) {
  return after(async () => {
    if (clubs(opts.store).length >= CLUB_MAX) return { error: 'max' };
    const now = (opts.now ?? Date.now)(), want = String(name ?? '').slice(0, 64);
    for (let tries = 0; ; tries++) {
      const had = waiting(opts.store).make;
      // The key is written down before the request. The same make asked again the same day (the answer was lost) gets the
      // same club; a make with another name is another make, with its own key.
      const again = had && sameDay(had.t, now) && had.n === want, k = again ? had.k : memberKey();
      if (!wait(w => { w.make = { k, t: again ? had.t : now, n: want }; }, opts.store)) return { error: 'store' };
      const out = await call('make', { name: want, k }, opts);
      const mine = w => { if (w.make?.k === k) w.make = null; }; // only this make's own note is cleared
      // 'made': this key made a club today and is no longer in it. The server makes no second one for it: once more, new key.
      if (out.error === 'made') { wait(mine, opts.store); if (tries < 1) continue; return { error: 'net' }; }
      if (out.error || !cleanClubCode(out.code)) return { error: out.error ?? 'net' };
      const n = text(out.name, CLUB_NAME), list = clubs(opts.store); // read again: another tab may have changed it meanwhile
      // The note is gone: another tab finished this same make first. Its list says how that ended; a club it has since left is not listed again.
      if (waiting(opts.store).make?.k !== k && !list.some(x => x.c === out.code)) return { error: 'net' };
      const kept = list.some(x => x.c === out.code) || (list.length < CLUB_MAX && save([...list, { c: out.code, k, n }], opts.store) !== false);
      wait(w => { mine(w); if (!kept) w.leave.push({ c: out.code, k }); }, opts.store);
      if (!kept) { await settle(opts); return { error: list.length >= CLUB_MAX ? 'max' : 'store' }; }
      return { code: out.code, name: n };
    }
  }, opts);
}

export function joinClub(code, opts = {}) {
  return after(async () => {
    let list = clubs(opts.store), had = list.find(x => x.c === code);
    if (!had && list.length >= CLUB_MAX) return { error: 'max' };
    // A seat left here and not yet given up on the server goes first, so the leave cannot land after this join.
    if (waiting(opts.store).leave.some(x => x.c === code)) { await settle(opts); if (waiting(opts.store).leave.some(x => x.c === code)) return { error: 'net' }; }
    list = clubs(opts.store); had = list.find(x => x.c === code);
    const now = (opts.now ?? Date.now)(), was = waiting(opts.store).join.find(x => x.c === code);
    const k = had?.k ?? was?.k ?? memberKey(), t = was?.k === k ? was.t : now;
    if (!had && !wait(w => { w.join = [...w.join.filter(x => x.c !== code), { c: code, k, t }]; }, opts.store)) return { error: 'store' };
    const out = await call('join', { c: code, k }, opts);
    // This try still stands when its own note is there (a leave in any tab takes the note away), or the club was listed.
    const stands = () => clubs(opts.store).some(x => x.c === code && x.k === k) || (!had && waiting(opts.store).join.some(x => x.c === code && x.k === k && x.t === t));
    const mine = w => { w.join = w.join.filter(x => !(x.c === code && x.k === k)); };
    // 'full' and 'none' mean no seat was taken; any other failure may have taken one, so the key stays for the next try.
    if (out.error) { if (out.error === 'full' || out.error === 'none') wait(mine, opts.store); return out; }
    // The club was left while this answer was on its way: the seat this answer reports is given back, not listed.
    if (!stands()) { wait(w => { mine(w); w.leave.push({ c: code, k }); }, opts.store); await settle(opts); return { error: 'net' }; }
    const n = text(out.name, CLUB_NAME) || 'Friends';
    list = clubs(opts.store); had = list.find(x => x.c === code); // read again: another tab may have changed it meanwhile
    let kept;
    if (had) kept = had.k === k ? save(list.map(x => (x.c === code ? { ...x, n } : x)), opts.store) !== false : false; // another tab sat down first: its seat stays
    else kept = list.length < CLUB_MAX && save([...list, { c: code, k, n }], opts.store) !== false;
    const extra = !kept && had?.k !== k; // a seat taken with this key that this device does not keep is given back
    wait(w => { mine(w); if (extra) w.leave.push({ c: code, k }); }, opts.store);
    if (extra) await settle(opts);
    if (!kept && !had) return { error: list.length >= CLUB_MAX ? 'max' : 'store' };
    return { name: n, members: out.members };
  }, opts);
}

export function leaveClub(code, opts = {}) {
  return inLine(async () => {
    const list = clubs(opts.store), had = list.find(x => x.c === code);
    // Not listed: a join still on its way for this club is called off (its note goes, and its answer is not kept).
    if (!had) { wait(w => { const j = w.join.filter(x => x.c === code); w.join = w.join.filter(x => x.c !== code); for (const x of j) w.leave.push({ c: code, k: x.k }); }, opts.store); await settle(opts); return { ok: true }; }
    // The key is kept until the server confirms, so a leave made offline is finished later (settle).
    const noted = wait(w => { w.join = w.join.filter(x => x.c !== code); w.leave = [...w.leave.filter(x => !(x.c === code && x.k === had.k)), { c: code, k: had.k }]; }, opts.store);
    // The list could not be written: the club stays listed, so its seat stays too.
    // Neither write may fail: without the note an offline leave would lose the key, without the list change the club stays.
    if (!noted) return { error: 'store' };
    if (save(clubs(opts.store).filter(x => x.c !== code), opts.store) === false) { wait(w => { w.leave = w.leave.filter(x => !(x.c === code && x.k === had.k)); }, opts.store); return { error: 'store' }; }
    await settle(opts); return waiting(opts.store).leave.some(x => x.c === code && x.k === had.k) ? { error: 'net' } : { ok: true };
  });
}

export async function readClub(code, opts = {}) {
  clubsSettle(opts); // not awaited: a read never waits on a leave
  const out = await call('read', { c: code }, opts);
  if (out.error) return out;
  const rows = (Array.isArray(out.rows) ? out.rows : []).filter(r => r && typeof r.g === 'string' && typeof r.n === 'string' && Number.isFinite(r.s)).map(r => ({ g: r.g, n: r.n.slice(0, 32), s: Math.floor(r.s) }));
  return { name: text(out.name, CLUB_NAME) || 'Friends', members: Number.isInteger(out.members) ? out.members : 0, day: text(out.day, 10), rows };
}

// After the public daily took the run. Sends nothing when this device is in no club.
export async function clubScore({ g, id, n, s, r }, opts = {}) {
  const list = clubs(opts.store);
  if (!list.length) return null;
  const out = await call('score', { g, id, n, s, r, c: list.map(x => [x.c, x.k]) }, opts, true);
  return out.error ? null : out;
}
export async function clubForget(id, opts = {}) {
  const list = clubs(opts.store);
  if (!list.length || !id) return null;
  return call('remove', { id, c: list.map(x => x.c) }, opts, true);
}
