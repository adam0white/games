// Friends' clubs (2026-11-30): a small private board for a group of friends on a daily game, shared by link. No account.
//   POST /lab-api/club/make        { name, k }                   make a club; answers { code, name }. The same k within the
//                                                                UTC day answers with the same club (a lost reply can be asked again)
//   POST /lab-api/club/read        { c }                         { name, members, day, rows: [{ g, n, s }] }: today's scores
//   POST /lab-api/club/join        { c, k }                      join on this device
//   POST /lab-api/club/leave       { c, k }                      leave on this device
//   POST /lab-api/club/room        { c, k } (+ q: true)          the club's room, for members only: read plus who is here and the
//                                                                tables members have set (the room section below)
//   POST /lab-api/club/table       { c, k, g, code }             a member sets a table for a friends' game
//   POST /lab-api/club/untable     { c, k, code }                and takes their own away
// Since 2026-12-22 the code travels in the body (lab-30s): a path is kept in request logs and traces, a body is not.
// Pages cached before that still use the three older routes, which stay:
//   POST /lab-api/club/new         { name, k }                   make a club; answers { code, name }
//   GET  /lab-api/club/<CODE>                                    as read
//   POST /lab-api/club/<CODE>      { join: k } | { leave: k }    join or leave on this device
//   POST /lab-api/club/score       { g, id, n, s, r, c: [[CODE, k], ...] }   copy a public daily score to the player's clubs
//   POST /lab-api/club/remove      { id, c: [CODE, ...] }        take that player's rows off those clubs
// A club is one Board Durable Object named `club:<CODE>` (no new class, so no migration). Its tables are this file's own
// (club_meta, club_members, club_scores); no board function ever runs on it, because no board name can contain ':'.
//
// What is stored: the club's name as typed (tidied), each member's random key (made on the device, never returned), and
// for today only, each member's best score per game with the name they shared and their public board id (kept only so a
// "stop sharing" can take the row away), and the public board ids that stopped sharing today (club_gone, so a late copy
// cannot put a row back). No address and nothing else; a club nobody touches for CLUB.idleMs is deleted.
// The count object 'club:count' keeps, for today only, a hash of (day, address) with how many clubs it made (CLUB.perAddressNew).
//
// A score reaches a club only after the same run was accepted on the game's public daily board: the public object's `done`
// table must hold that ticket with that id and that score, from this UTC day (clubVouch). So a club inherits the public
// board's run tickets and limits, needs the player's existing yes to share, and has no bot rows.
import { originAllowed, utcDay, readCapped, clientKey, addressTag } from './core.mjs';
import { shownName, rudeName, limitsFor, DAILY } from './board.mjs';

export const CLUB = {
  // Ticketed daily boards in club card order. Append new games at the end.
  games: ['lantern-daily', 'sling-daily'],
  members: 30, perDevice: 5, name: 24, body: 512,
  // Clubs made per UTC day, for the whole world: a cap on storage that no number of addresses can pass.
  dailyNew: 500,
  // Clubs one address may make in a UTC day (2026-12-01), so one address cannot spend the whole of dailyNew.
  perAddressNew: 3,
  idleMs: 30 * 24 * 3600_000,
  cacheSeconds: 20, cacheVersion: 1,
};
// The club's room (2026-12-22, lab-03k0; owner 2026-12-03: groups play together "without sharing a link or room code for
// each game"). A member sets a table for a friends' game: the page makes the game's usual four-letter code and tells the
// club, and the other members see the table on the club's card and sit down with one tap. Nothing changes in the games:
// the table is the game's own /lab-api/table/ or /lab-api/room/ under that code.
//   games: the friends' games a table can be for. The list grows at the end only (the page shows them in this order).
//   live: games played at the same moment (a relay or race room, nothing kept): a table for one is shown for liveMs.
//         A turn-based table keeps its moves for a day (table.mjs TABLE.idleMs), and is shown that long.
//   hereMs: a member is "here" for this long after their page last asked for the room.
export const CLUB_ROOM = {
  games: ['pitch', 'duel', 'pair', 'lantern-race'], live: ['duel', 'lantern-race'], tables: 6,
  hereMs: 90_000, liveMs: 20 * 60_000, turnMs: 24 * 3600_000, labels: 32,
  monthly: 300_000, report: 200,
};
// Eight characters from 32 that cannot be misread (no I, O, 0, 1): about 10^12 codes, made on the server.
export const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE = /^[A-HJ-NP-Z2-9]{8}$/;
export function newClubCode(random = n => crypto.getRandomValues(new Uint8Array(n))) {
  return Array.from(random(8), b => ALPHABET[b & 31]).join(''); // 256 is a multiple of 32, so every letter is equally likely
}
const goodKey = v => typeof v === 'string' && /^[A-Za-z0-9]{16,40}$/.test(v);
const goodId = v => typeof v === 'string' && /^[A-Za-z0-9-]{20,64}$/.test(v);
const goodCode = v => typeof v === 'string' && CODE.test(v);
// The same characters a board name allows, up to 24; a rude name becomes "Friends", as does an empty one.
export const clubName = v => {
  const n = typeof v === 'string' ? v.normalize('NFKC').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, CLUB.name).trim() : '';
  return n && !rudeName(n) ? n : 'Friends';
};

// Validate a POST body for a path. Unknown fields are refused. Returns the clean request or null.
export function validateClub(kind, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const keys = Object.keys(body), only = (...f) => keys.length === f.length && f.every(k => Object.hasOwn(body, k));
  if (kind === 'read') return only('c') && goodCode(body.c) ? { c: body.c } : null;
  if (kind === 'join' || kind === 'leave') return only('c', 'k') && goodCode(body.c) && goodKey(body.k) ? { c: body.c, [kind]: body.k } : null;
  if (kind === 'room') return (only('c', 'k') || (only('c', 'k', 'q') && body.q === true)) && goodCode(body.c) && goodKey(body.k) ? { c: body.c, k: body.k, quiet: body.q === true } : null;
  if (kind === 'table') return only('c', 'k', 'g', 'code') && goodCode(body.c) && goodKey(body.k) && CLUB_ROOM.games.includes(body.g) && typeof body.code === 'string' && /^[A-Z]{4}$/.test(body.code) ? { c: body.c, k: body.k, g: body.g, code: body.code } : null;
  if (kind === 'untable') return only('c', 'k', 'code') && goodCode(body.c) && goodKey(body.k) && typeof body.code === 'string' && /^[A-Z]{4}$/.test(body.code) ? { c: body.c, k: body.k, code: body.code } : null;
  if (kind === 'new' || kind === 'make') return only('name', 'k') && typeof body.name === 'string' && goodKey(body.k) ? { name: clubName(body.name), k: body.k } : null;
  if (kind === 'code') {
    if (only('join') && goodKey(body.join)) return { join: body.join };
    if (only('leave') && goodKey(body.leave)) return { leave: body.leave };
    return null;
  }
  if (kind === 'score') {
    if (!only('g', 'id', 'n', 's', 'r', 'c') || !CLUB.games.includes(body.g) || !goodId(body.id) || !goodId(body.r)) return null;
    const n = shownName(body.n);
    if (!n || !Number.isInteger(body.s) || body.s < 1 || body.s > limitsFor(body.g).max) return null;
    if (!Array.isArray(body.c) || !body.c.length || body.c.length > CLUB.perDevice) return null;
    if (!body.c.every(p => Array.isArray(p) && p.length === 2 && goodCode(p[0]) && goodKey(p[1]))) return null;
    return { g: body.g, id: body.id, n, s: body.s, r: body.r, c: [...new Map(body.c.map(([code, k]) => [code, k]))] };
  }
  if (kind === 'remove') {
    if (!only('id', 'c') || !goodId(body.id) || !Array.isArray(body.c) || !body.c.length || body.c.length > CLUB.perDevice || !body.c.every(goodCode)) return null;
    return { id: body.id, c: [...new Set(body.c)] };
  }
  return null;
}

// ---------- inside the public board's object: read only ----------
/** Was this run's score accepted on this public board, under this id, today? Reads `done` and `gone`; writes nothing. */
export function clubVouch(sql, r, id, s, day) {
  try {
    if (sql.exec('SELECT 1 FROM gone WHERE id = ?', id).toArray().length) return false;
    const was = sql.exec('SELECT id, s, t FROM done WHERE r = ?', r).toArray()[0];
    return !!was && was.id === id && was.s === s && utcDay(was.t) === day;
  } catch { return false; } // a board that never took a score has no tables yet
}

// ---------- inside a club's own object ----------
/** Is there a club here? Only reads: in an object with no club the table is missing, the read throws, and nothing is stored.
 * Any other failed read is thrown on (sweep 2026-12-02): taken as "no club", one failed read let a leave delete a full club. */
export function clubExists(sql) {
  try { return sql.exec("SELECT 1 FROM club_meta WHERE k = 'name'").toArray().length > 0; } catch (error) {
    if (/no such table/i.test(String(error?.message ?? error))) return false;
    throw error;
  }
}
function clubTables(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS club_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS club_members (k TEXT PRIMARY KEY, t INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS club_scores (g TEXT NOT NULL, day TEXT NOT NULL, k TEXT NOT NULL, id TEXT NOT NULL, n TEXT NOT NULL, s INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (g, day, k))');
}
// club_gone: a public board id that stopped sharing, with the UTC day it did; swept at midnight (board.mjs BY_DAY).
const goneTable = sql => sql.exec('CREATE TABLE IF NOT EXISTS club_gone (id TEXT PRIMARY KEY, day TEXT NOT NULL)');
const meta = (sql, k) => sql.exec('SELECT v FROM club_meta WHERE k = ?', k).toArray()[0]?.v ?? '';
const setMeta = (sql, k, v) => sql.exec('INSERT INTO club_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, String(v));
const touch = (sql, now) => { setMeta(sql, 'touched', now); sql.exec('DELETE FROM club_scores WHERE day < ?', utcDay(now)); };
const members = sql => sql.exec('SELECT COUNT(*) AS c FROM club_members').toArray()[0].c;

/** Make the club with its first member. Refuses a code that is already a club ('taken'). */
export function clubMake(sql, name, k, now) {
  if (clubExists(sql)) return { ok: false, why: 'taken' };
  clubTables(sql);
  setMeta(sql, 'name', name); setMeta(sql, 'made', now); touch(sql, now);
  sql.exec('INSERT OR IGNORE INTO club_members (k, t) VALUES (?, ?)', k, now);
  return { ok: true, name };
}
/** Today's rows, best first within each game, and how many members there are. No keys and no ids leave. */
export function clubRead(sql, day) {
  if (!clubExists(sql)) return { ok: false, why: 'none' };
  const rows = sql.exec('SELECT g, n, s FROM club_scores WHERE day = ? ORDER BY g, s DESC, t ASC', day).toArray().map(r => ({ g: r.g, n: r.n, s: r.s }));
  return { ok: true, name: meta(sql, 'name'), members: members(sql), day, rows };
}
/** Is this key a member of the club here? Only reads. */
export function clubHas(sql, k) { return clubExists(sql) && sql.exec('SELECT 1 FROM club_members WHERE k = ?', k).toArray().length > 0 ? { ok: true, name: meta(sql, 'name') } : { ok: false }; }
export function clubJoin(sql, k, now) {
  if (!clubExists(sql)) return { ok: false, why: 'none' };
  const had = sql.exec('SELECT 1 FROM club_members WHERE k = ?', k).toArray().length;
  if (!had && members(sql) >= CLUB.members) return { ok: false, why: 'full' };
  if (!had) sql.exec('INSERT INTO club_members (k, t) VALUES (?, ?)', k, now);
  touch(sql, now);
  return { ok: true, name: meta(sql, 'name'), members: members(sql) };
}
/** Leave: the member and their rows go. The last member to leave empties the club (the caller then deletes it all). */
export function clubLeave(sql, k, now) {
  if (!clubExists(sql)) return { ok: true, empty: true };
  sql.exec('DELETE FROM club_members WHERE k = ?', k);
  sql.exec('DELETE FROM club_scores WHERE k = ?', k);
  if (hasRoom(sql)) { sql.exec('DELETE FROM club_seen WHERE k = ?', k); sql.exec('DELETE FROM club_tables WHERE k = ?', k); }
  touch(sql, now);
  return { ok: true, empty: members(sql) === 0 };
}
// ---------- the club's room (CLUB_ROOM) ----------
const roomUsage = sql => JSON.parse(meta(sql, 'roomUsage') || '{}');
// Count every request reaching an existing club, including refusals. Keep the increment and the route's SQL
// together before the first await. A guessed code must never create storage.
export function roomRequest(sql, env, now, run, reporting) {
  if (!clubExists(sql)) return { out: { ok: false, why: 'none' } };
  const stamped = utcDay(now).slice(0, 7), usage = roomUsage(sql);
  const month = usage.month > stamped ? usage.month : stamped; // charge late arrivals to the current month
  if (usage.month === month && usage.closed) return { out: { ok: false, why: 'rest', month } };
  const n = usage.month === month ? usage.n + 1 : 1;
  setMeta(sql, 'roomUsage', JSON.stringify({ month, n }));
  const out = run(sql);
  return { out, report: !reporting && n % CLUB_ROOM.report === 0 ? reportRoom(sql, env, month, n) : null };
}
async function reportRoom(sql, env, month, n) {
  try {
    while (n >= CLUB_ROOM.report) {
      const closed = await clubObject(env, 'count').roomSpend(month, n);
      if (!clubExists(sql)) return; // the last member left during the RPC
      const usage = roomUsage(sql);
      if (usage.month === month) {
        usage.n = Math.max(0, usage.n - n); // a late answer for an earlier club with this code must not leave a debt
        usage.closed = closed;
        setMeta(sql, 'roomUsage', JSON.stringify(usage));
        if (closed) return;
      }
      // Another batch may already be due, even in a new month.
      month = usage.month;
      n = usage.n - usage.n % CLUB_ROOM.report;
    }
  } catch (error) {
    // Keep n for the next multiple. A lost reply can count the batch twice on retry.
    // Closing slightly early is safe for a cost guard.
    console.error(error);
  }
}

// Only on club:count. No outbound calls. A delayed report cannot replace a newer month's total.
export function roomSpend(sql, month, n, limit = CLUB_ROOM.monthly) {
  sql.exec('CREATE TABLE IF NOT EXISTS club_room_spend (id INTEGER PRIMARY KEY, month TEXT NOT NULL, total INTEGER NOT NULL)');
  const last = sql.exec('SELECT month, total FROM club_room_spend WHERE id = 1').toArray()[0];
  if (last && last.month > month) return false;
  const before = last?.month === month ? last.total : 0, total = before + n;
  sql.exec('INSERT OR REPLACE INTO club_room_spend (id, month, total) VALUES (1, ?, ?)', month, total);
  if (before < limit && total >= limit) console.warn(JSON.stringify({ event: 'club_room_closed', month, total, limit }));
  return total >= limit;
}

// club_seen: when each member's page last asked for the room. A quiet look (q: true) is kept as a time below zero: it
// lists nobody, and an older ordinary look that arrives after it cannot undo it (the newest look by request time wins).
// club_tables: the tables members set: the game, the game's own four-letter code, who set it and when.
// Both are trimmed on every room call and by the club's alarm (roomSweep), and go with the member (clubLeave) and with the club.
const hasRoom = sql => sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'club_seen'").toArray().length > 0;
function roomTables(sql, now) {
  sql.exec('CREATE TABLE IF NOT EXISTS club_seen (k TEXT PRIMARY KEY, t INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS club_tables (g TEXT NOT NULL, code TEXT NOT NULL, k TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (g, code))');
  roomTrim(sql, now);
}
function roomTrim(sql, now) {
  sql.exec('DELETE FROM club_seen WHERE abs(t) <= ?', now - CLUB_ROOM.hereMs);
  for (const g of CLUB_ROOM.games) sql.exec('DELETE FROM club_tables WHERE g = ? AND t <= ?', g, now - (CLUB_ROOM.live.includes(g) ? CLUB_ROOM.liveMs : CLUB_ROOM.turnMs));
  sql.exec(`DELETE FROM club_tables WHERE g NOT IN (${CLUB_ROOM.games.map(() => '?').join(',')})`, ...CLUB_ROOM.games);
}
/** For the club's alarm and its writes: delete room rows past their keep, and say when to look again (the next midnight
 * UTC while any are left, else null). Creates no table. */
export function roomSweep(sql, now) {
  if (!hasRoom(sql)) return null;
  roomTrim(sql, now);
  const any = t => sql.exec(`SELECT 1 FROM ${t} LIMIT 1`).toArray().length > 0;
  return any('club_seen') || any('club_tables') ? Date.parse(utcDay(now)) + 86400_000 : null;
}
/** A member's label in the room: two small numbers made from their key, which the page shows as two words ("Amber
 * Otter"). Nobody types it, so there is nothing to moderate, and it says nothing about the person. The key never leaves. */
export function roomLabel(k) {
  const h = salt => { let x = 2166136261; for (const c of salt + k) x = Math.imul(x ^ c.charCodeAt(0), 16777619); x ^= x >>> 15; x = Math.imul(x, 2246822507); return (x ^ (x >>> 13)) >>> 0; };
  return [h('a') % CLUB_ROOM.labels, h('b') % CLUB_ROOM.labels];
}
const isMember = (sql, k) => sql.exec('SELECT 1 FROM club_members WHERE k = ?', k).toArray().length > 0;
/** The room, for a member: today's rows (as clubRead), who is here and the tables that are set. quiet: look without being listed. */
export function clubRoom(sql, k, now, quiet = false) {
  if (!isMember(sql, k)) return { ok: false, why: 'member' };
  roomTables(sql, now);
  sql.exec('INSERT INTO club_seen (k, t) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET t = excluded.t WHERE abs(club_seen.t) < abs(excluded.t) OR (abs(club_seen.t) = abs(excluded.t) AND excluded.t < 0)', k, quiet ? -now : now); // on a tie the quiet look wins
  // A room in use is a club in use: its idle expiry moves on, at most once an hour (a page asks every half minute).
  if (now - (Number(meta(sql, 'touched')) || 0) >= 3600_000) touch(sql, now);
  const read = clubRead(sql, utcDay(now));
  // Only members are listed (a seat that was left takes its rows with it), each by label, the asker marked.
  // In label order: the order must say nothing about the keys.
  const here = sql.exec('SELECT s.k FROM club_seen s JOIN club_members m ON m.k = s.k WHERE s.t > 0').toArray().map(r => ({ w: roomLabel(r.k), ...(r.k === k ? { me: true } : {}) }))
    .sort((a, b) => a.w[0] - b.w[0] || a.w[1] - b.w[1] || (b.me ? 1 : 0) - (a.me ? 1 : 0));
  const tables = sql.exec('SELECT g, code, k, t FROM club_tables ORDER BY t DESC, code').toArray().map(r => ({ g: r.g, code: r.code, w: roomLabel(r.k), t: r.t, ...(r.k === k ? { mine: true } : {}) }));
  return { ...read, me: roomLabel(k), here, tables, now };
}
/** A member sets a table. One per member per game (a new one takes the old one's place); at most CLUB_ROOM.tables a club. */
export function clubTable(sql, { k, g, code }, now) {
  if (!isMember(sql, k)) return { ok: false, why: 'member' };
  roomTables(sql, now);
  // A table another member already set under this code stays theirs: the page then just sits down at it.
  if (sql.exec('SELECT 1 FROM club_tables WHERE g = ? AND code = ? AND k <> ?', g, code, k).toArray().length) return { ok: true };
  // One table a member a game, and one game a code for a member (untable names a table by its code alone).
  // A request that was held up does not take the place of a table this member set after it.
  if (sql.exec('SELECT 1 FROM club_tables WHERE k = ? AND (g = ? OR code = ?) AND t > ?', k, g, code, now).toArray().length) return { ok: true };
  sql.exec('DELETE FROM club_tables WHERE k = ? AND (g = ? OR code = ?)', k, g, code);
  if (sql.exec('SELECT COUNT(*) AS c FROM club_tables').toArray()[0].c >= CLUB_ROOM.tables) return { ok: false, why: 'many' };
  sql.exec('INSERT INTO club_tables (g, code, k, t) VALUES (?, ?, ?, ?)', g, code, k, now);
  touch(sql, Math.max(now, Number(meta(sql, 'touched')) || 0)); // never backwards
  return { ok: true };
}
/** A member takes their own table away. */
export function clubUntable(sql, { k, code }, now) {
  if (!isMember(sql, k)) return { ok: false, why: 'member' };
  roomTables(sql, now);
  sql.exec('DELETE FROM club_tables WHERE code = ? AND k = ?', code, k);
  return { ok: true };
}

/** Keep a member's best score of the day for a game. Only a member may post; the score was vouched for by the caller. */
export function clubPut(sql, { g, k, id, n, s }, now) {
  if (!clubExists(sql)) return { ok: false, why: 'none' };
  if (!sql.exec('SELECT 1 FROM club_members WHERE k = ?', k).toArray().length) return { ok: false, why: 'member' };
  const day = utcDay(now);
  goneTable(sql);
  if (sql.exec('SELECT 1 FROM club_gone WHERE id = ? AND day >= ?', id, day).toArray().length) return { ok: false, why: 'gone' };
  touch(sql, now);
  const old = sql.exec('SELECT s FROM club_scores WHERE g = ? AND day = ? AND k = ?', g, day, k).toArray()[0];
  if (!old) sql.exec('INSERT INTO club_scores (g, day, k, id, n, s, t) VALUES (?, ?, ?, ?, ?, ?, ?)', g, day, k, id, n, s, now);
  else if (s > old.s) sql.exec('UPDATE club_scores SET id = ?, n = ?, s = ?, t = ? WHERE g = ? AND day = ? AND k = ?', id, n, s, now, g, day, k);
  else sql.exec('UPDATE club_scores SET id = ?, n = ? WHERE g = ? AND day = ? AND k = ?', id, n, g, day, k);
  return { ok: true };
}
/** Take a public board id's rows off this club (the player stopped sharing). Membership stays. The id is also kept in
 * club_gone for the rest of the UTC day (review 2026-12-07): a copy the public board vouched for before the removal can
 * reach the club after it, and clubPut refuses that id. A copy is only ever for today, so today is long enough. */
export function clubRemove(sql, id, now = Date.now()) {
  if (!clubExists(sql)) return { ok: true };
  sql.exec('DELETE FROM club_scores WHERE id = ?', id);
  goneTable(sql);
  sql.exec('INSERT INTO club_gone (id, day) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET day = excluded.day', id, utcDay(now));
  return { ok: true };
}
/** For the alarm: 'none' (not a club: leave the object alone), 'drop' (idle too long) or the time to look again. */
export function clubExpiry(sql, now) {
  if (!clubExists(sql)) return 'none';
  const touched = Number(meta(sql, 'touched')) || 0;
  return now - touched >= CLUB.idleMs ? 'drop' : touched + CLUB.idleMs;
}
/** The counts of clubs made today, in one object named 'club:count': the world's, and one address hash's (who). */
function madeCounts(sql, day, who) {
  sql.exec('CREATE TABLE IF NOT EXISTS club_made (day TEXT PRIMARY KEY, n INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS club_made_by (day TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, who))');
  sql.exec('DELETE FROM club_made WHERE day < ?', day);
  sql.exec('DELETE FROM club_made_by WHERE day < ?', day);
  const n = sql.exec('SELECT n FROM club_made WHERE day = ?', day).toArray()[0]?.n ?? 0;
  const mine = sql.exec('SELECT n FROM club_made_by WHERE day = ? AND who = ?', day, who).toArray()[0]?.n ?? 0;
  return { n, mine, why: n >= CLUB.dailyNew ? 'cap' : mine >= CLUB.perAddressNew ? 'address' : '' };
}
// club_made_key (in 'club:count', 2026-12-22): for today only, a hash of the member key a club was made with and that
// club's code, written in the same step as the count. A make whose reply was lost is asked again with the same key and
// gets the same club back instead of a second one. Deleted at midnight UTC with the counts (board.mjs BY_DAY).
const madeKeys = sql => sql.exec('CREATE TABLE IF NOT EXISTS club_made_key (kh TEXT PRIMARY KEY, code TEXT NOT NULL, day TEXT NOT NULL)');
/** The code of the club this key made today, or ''. */
export function clubMadeWith(sql, day, kh) {
  madeKeys(sql);
  return sql.exec('SELECT code FROM club_made_key WHERE kh = ? AND day = ?', kh, day).toArray()[0]?.code ?? '';
}
/** May this address make a club today? Counts nothing: the count is taken after the club is made (clubCount). */
export function clubCheck(sql, day, who) {
  const { why } = madeCounts(sql, day, who);
  return why ? { ok: false, why } : { ok: true };
}
/** Count a club that was made. Refuses past a cap (a race with another make); the caller then takes the club back. */
export function clubCount(sql, day, who, kh = '', code = '', today = day) {
  if (kh) {
    // The key is claimed and counted in this one step, and only once: of two makes with one key that arrive together,
    // the second is told the first one's code ('made') and counts nothing. A make from a day that is over ('late': it
    // started before midnight and got here after a newer one) counts nothing either.
    madeKeys(sql);
    const was = sql.exec('SELECT code, day FROM club_made_key WHERE kh = ?', kh).toArray()[0];
    // today is this object's own UTC day at this moment: a make that began before midnight and counts after it is late
    // even when midnight's sweep has already taken the record it would have met.
    if (day !== today || (was && was.day > day)) return { ok: false, why: 'late' };
    // One record a key a day. A key whose club is gone, or that left it, makes no second club that day ('made' with a
    // code it is no longer in): the page makes a new key for a new club (kit/club.js), so only a replay meets this.
    if (was && was.day === day) return was.code === code ? { ok: true, again: true } : { ok: false, why: 'made', code: was.code };
  }
  const { n, why } = madeCounts(sql, day, who);
  if (why) return { ok: false, why };
  if (kh) sql.exec('INSERT INTO club_made_key (kh, code, day) VALUES (?, ?, ?) ON CONFLICT(kh) DO UPDATE SET code = excluded.code, day = excluded.day', kh, code, day);
  sql.exec('INSERT INTO club_made (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1', day);
  sql.exec('INSERT INTO club_made_by (day, who, n) VALUES (?, ?, 1) ON CONFLICT(day, who) DO UPDATE SET n = n + 1', day, who);
  return { ok: true, n: n + 1 };
}

// ---------- the Worker side ----------
const json = (status, body, origin) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(originAllowed(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}) },
});
const hex = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), b => b.toString(16).padStart(2, '0')).join('');
// The cache is keyed by a hash of the code (lab-30s), so the code is in no address the platform could record.
const cacheKey = async (code, day) => new Request(`https://games-lab-ai.cache/club/v${CLUB.cacheVersion}/${await hex(`club ${code}`)}/${day}`);
export const clubObject = (env, code) => env.BOARD.get(env.BOARD.idFromName(`club:${code}`));
const limited = async (env, name, key) => { try { return !(await env[name].limit({ key })).success; } catch (error) { console.error('limiter', error); return true; } };
const FIXED = ['new', 'make', 'read', 'join', 'leave', 'room', 'table', 'untable', 'score', 'remove'];

// deps.cache is a Cache (caches.default in the Worker); deps.now is a clock for the tests.
export async function handleClub(request, env, ctx = { waitUntil() {} }, deps = {}) {
  const url = new URL(request.url), origin = request.headers.get('Origin');
  const m = /^\/lab-api\/club\/(new|make|read|join|leave|room|table|untable|score|remove|[A-Z0-9]{8})$/.exec(url.pathname);
  // 'code' is the older shape, with the club's code in the path.
  let kind = m ? (FIXED.includes(m[1]) ? m[1] : 'code') : null, code = kind === 'code' ? m[1] : null;
  if (!kind || (code && !goodCode(code))) return json(404, { error: 'not found' }, origin);
  if (origin ? !originAllowed(origin) : request.method !== 'GET') return json(403, { error: 'origin' }, null);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600', Vary: 'Origin' } });
  }
  const now = deps.now ? deps.now() : Date.now(), day = utcDay(now), cache = deps.cache, ip = clientKey(request);
  const forget = codes => { if (cache) for (const c of codes) ctx.waitUntil(cacheKey(c, day).then(key => cache.delete(key)).catch(error => console.error(error))); };

  let q = null;
  if (request.method === 'POST') {
    if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) return json(400, { error: 'type' }, origin);
    if (Number(request.headers.get('Content-Length') || 0) > CLUB.body) return json(413, { error: 'size' }, origin);
    let text;
    try { text = await readCapped(request, CLUB.body); } catch { return json(400, { error: 'body' }, origin); }
    if (text === null || text.length > CLUB.body) return json(413, { error: 'size' }, origin);
    let body;
    try { body = JSON.parse(text); } catch { return json(400, { error: 'json' }, origin); }
    q = validateClub(kind, body);
    if (!q) return json(400, { error: 'fields' }, origin);
    // The newer routes carry the code in the body; from here on they are the same requests as the older ones.
    if (kind === 'read' || kind === 'join' || kind === 'leave') { code = q.c; if (kind !== 'read') kind = 'code'; }
  } else if (request.method === 'GET' && kind === 'code') kind = 'read';
  else return json(405, { error: 'method' }, origin);

  if (kind === 'read') {
    const key = cache ? await cacheKey(code, day) : null;
    if (cache) { const hit = await cache.match(key); if (hit) return json(200, await hit.json(), origin); }
    // A miss reaches the object, so misses are limited per address: guessing codes costs one try each, at TABLE_JOIN's pace.
    if (await limited(env, 'TABLE_JOIN', `clubread:${ip}`)) return json(429, { error: 'busy' }, origin);
    let out;
    try { out = await clubObject(env, code).clubRead(day); } catch (error) { console.error(error); return json(503, { error: 'club' }, origin); }
    if (!out.ok) return json(404, { error: 'none' }, origin);
    const body = { name: out.name, members: out.members, day, rows: out.rows };
    if (cache) ctx.waitUntil(cache.put(key, new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${CLUB.cacheSeconds}` } })));
    return json(200, body, origin);
  }
  if (kind === 'room' || kind === 'table' || kind === 'untable') {
    // The room is asked for every half minute by each member whose club card is open, so it has the looser limit that
    // tables have (friends on one Wi-Fi share an address); setting a table is a write and has the boards' limit.
    if (await limited(env, kind === 'room' ? 'TABLE_JOIN' : 'PER_IP', `club${kind === 'room' ? 'room' : 'table'}:${ip}`)) return json(429, { error: 'busy' }, origin);
    let out;
    try {
      const club = clubObject(env, q.c);
      const run = at => kind === 'room' ? club.clubRoom(q.k, at, q.quiet) : kind === 'table' ? club.clubTable({ k: q.k, g: q.g, code: q.code }, at) : club.clubUntable({ k: q.k, code: q.code }, at);
      out = await run(now);
      if (out.why === 'rest') {
        // Never run the request again with a newer time: it could undo what the member did since. The page asks again.
        const date = new Date(out.month ?? now), next = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
        const at = deps.now ? deps.now() : Date.now();
        const res = json(503, { error: 'rest' }, origin);
        res.headers.set('Retry-After', String(Math.max(1, Math.ceil((next - at) / 1000))));
        return res;
      }
    } catch (error) { console.error(error); return json(503, { error: 'club' }, origin); }
    if (!out.ok) return out.why === 'none' ? json(404, { error: 'none' }, origin) : out.why === 'many' ? json(409, { error: 'many' }, origin) : json(403, { error: 'member' }, origin);
    if (kind !== 'room') return json(200, { ok: true }, origin);
    return json(200, { name: out.name, members: out.members, day: out.day, rows: out.rows, me: out.me, here: out.here, tables: out.tables, now: out.now }, origin);
  }
  // The same per-address limit as the boards, under its own keys. The address is the limiter's key only; it is not stored.
  const making = kind === 'new' || kind === 'make';
  if (await limited(env, 'PER_IP', `club${making ? 'new' : ''}:${ip}`)) return json(429, { error: 'busy' }, origin);

  try {
    if (making) {
      const counter = env.BOARD.get(env.BOARD.idFromName('club:count')), who = await addressTag('club', day, request);
      // make: a key that made a club today gets that club again, while the key is still a member of it. Counts nothing.
      const kh = kind === 'make' ? await hex(`made ${q.k}`) : '';
      // The club a key made today, if the key is still a member of it.
      const madeBefore = async () => {
        const had = await counter.clubMadeWith(day, kh);
        if (!had) return null;
        const was = await clubObject(env, had).clubHas(q.k);
        // The key made a club today and is not in it now: no second club for that key today (409; the page takes a new key).
        return was.ok ? json(200, { code: had, name: was.name }, origin) : json(409, { error: 'made' }, origin);
      };
      if (kh) { const before = await madeBefore(); if (before) return before; }
      // Check both caps, make the club, then count it: a make that fails counts nothing.
      const capped = why => (why === 'address' ? json(429, { error: 'busy' }, origin) : json(503, { error: 'daily cap' }, origin));
      const may = await counter.clubCheck(day, who);
      // Refused by a cap: an overlapping make with this key may just have taken the last place, and then that is the answer.
      if (!may.ok) return (kh && await madeBefore()) || capped(may.why);
      // A new code is drawn on the rare chance that one is already a club.
      for (let i = 0; i < 3; i++) {
        const c = newClubCode(deps.random), club = clubObject(env, c), out = await club.clubMake(q.name, q.k, now);
        if (!out.ok) continue;
        let took;
        try { took = await counter.clubTake(day, who, kh, c, deps.now ? utcDay(deps.now()) : undefined); } catch (error) {
          // The count may or may not have happened (its answer was lost). On the older route that is a failed request
          // and the club stays, as before. On make the record says which: this club (answer it), another (this one
          // goes), or none or no answer (this one stays, uncounted, as the README's accepted limit).
          if (!kh) throw error;
          let had = '';
          // A stub whose call failed keeps failing (Cloudflare's Durable Object stub rule), so the record is read through a new one.
          try { had = await env.BOARD.get(env.BOARD.idFromName('club:count')).clubMadeWith(day, kh); } catch (again) { console.error(again); throw error; }
          if (had === c) return json(200, { code: c, name: out.name }, origin);
          if (had) await club.clubDrop();
          throw error;
        }
        if (took.ok) return json(200, { code: c, name: out.name }, origin);
        await club.clubDrop();
        // Another make with this key got there first: this one's club is gone, and the answer is the first one's.
        if (took.why === 'made') return (await madeBefore()) ?? json(503, { error: 'club' }, origin);
        if (took.why === 'late') return json(503, { error: 'club' }, origin);
        return capped(took.why);
      }
      return json(503, { error: 'club' }, origin);
    }
    if (kind === 'code') {
      const out = q.join ? await clubObject(env, code).clubJoin(q.join, now) : await clubObject(env, code).clubLeave(q.leave, now);
      forget([code]);
      if (!out.ok) return out.why === 'full' ? json(409, { error: 'full' }, origin) : json(404, { error: 'none' }, origin);
      return json(200, q.join ? { name: out.name, members: out.members } : { ok: true }, origin);
    }
    if (kind === 'score') {
      const vouched = DAILY.includes(q.g) ? await env.BOARD.get(env.BOARD.idFromName(q.g)).clubVouchName(q.r, q.id, q.s, day) : null;
      if (!vouched) return json(422, { error: 'run' }, origin);
      if (typeof vouched.n === 'string' && vouched.n) q.n = vouched.n; // the public board's name for this id
      const kept = [], gone = [];
      await Promise.all(q.c.map(async ([c, k]) => {
        try { const out = await clubObject(env, c).clubPut({ g: q.g, k, id: q.id, n: q.n, s: q.s }, now); (out.ok ? kept : out.why === 'none' ? gone : []).push(c); } catch (error) { console.error(error); }
      }));
      forget(kept);
      return json(200, { kept: kept.sort(), gone: gone.sort() }, origin);
    }
    // Any club that did not answer makes the whole removal a 503 (review 2026-12-07): the page keeps the id queued and asks
    // again (Lantern's boardForget), and asking a club again is harmless.
    let failed = 0;
    await Promise.all(q.c.map(async c => { try { await clubObject(env, c).clubRemove(q.id, now); } catch (error) { console.error(error); failed++; } }));
    forget(q.c);
    return failed ? json(503, { error: 'club' }, origin) : json(200, { ok: true }, origin);
  } catch (error) { console.error(error); return json(503, { error: 'club' }, origin); }
}
