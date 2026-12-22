// Know Each Other: what this phone keeps, as pure functions (check.mjs runs them in Node; main.js reads and writes).
// AGENTS.md: storage keys and formats never change. So the old keys keep their shapes (pair:prefs, pair:notes:v1, read
// by main.js and sim.js as before) and everything new has its own versioned key:
//   pair:me:v1     { v: 1, name, colour, details | null, salt }       this phone's player (two phones)
//   pair:local:v1  { v: 1, names: [a, b], colours: [a, b], details: [a, b] }   the two players on this one phone
//   pair:pairs:v1  { v: 1, pairs: [{ id, key, name, colour, details, tries, games, at }] }   remembered two-phone pairs
//   pair:keys:v1   { v: 1, keys: { CODE: { jwk, at } } }               a pairing in progress (cleared when it completes)
//   pair:hide:v1   { v: 1, seen: bool, pairs: [pair ids] }              a sheet was seen here; pairs whose sheet this phone hides
//   pair:filled:v1 { v: 1, local: [bool, bool], pairs: { id: details } } details one player filled in for the other
//   pair:extra:v1  { v: 1, argues: n, clubs: { id: CLUBCODE } }          argue-it-out rounds played; a club per pair
//   pair:ui:v1     { v: 1, mode: 'one' | 'two' | '' }                   the way played last (the menu offers it first)
//   pair:table:v1  { v: 1, code, made: bool, hide: bool }  in sessionStorage (this tab only): the table this tab sits at
//   pair:past:v1   { v: 1, local: { question: [pick0, pick1, hit0, hit1] }, pairs: { id: { question: [mine, theirs, myHit, theirHit] } } }
//                  (round 6) what was answered the last time each question came up: on this one phone, and with each
//                  remembered partner. Option ids (never words), 1/0 for a right guess. A question may then come back.
//   pair:who:v1    { v: 1, merged: true, was: { me, local } }   (round 6) the one-time merge of the two "my name" fields:
//                  pair:me:v1 is this phone's player in BOTH ways to play; `was` keeps what both fields held before.
// A value of another version, or none, reads as empty: nothing is guessed from it.
import { cleanDetails, COLOURS } from './sim.js';

export const ME = 'pair:me:v1', LOCAL = 'pair:local:v1', PAIRS = 'pair:pairs:v1', KEYS = 'pair:keys:v1', PREFS = 'pair:prefs';
export const HIDE = 'pair:hide:v1', FILLED = 'pair:filled:v1', EXTRAS_KEY = 'pair:extra:v1';
export const UI = 'pair:ui:v1', TAB = 'pair:table:v1', PAST = 'pair:past:v1', WHO = 'pair:who:v1';
export const PAST_CAP = 400;
export const PAIRS_CAP = 12;
const name = v => String(v ?? '').trim().slice(0, 14);
export { name as cleanName };
const colour = (v, d) => (COLOURS.includes(v) ? v : d);
const hex = (v, n) => (typeof v === 'string' && new RegExp(`^[0-9a-f]{${n}}$`).test(v) ? v : '');

// This phone's player. `salt` is a random secret that never leaves the phone: it makes this phone's answer locks
// (net.js) impossible to open early. `fresh()` gives the random hex for a new one.
export function readMe(raw, prefs = null, fresh = () => '') {
  const ok = raw && typeof raw === 'object' && raw.v === 1;
  const old = Array.isArray(prefs?.names) ? prefs.names : [];
  return { v: 1, name: ok ? name(raw.name) : name(old[0]), colour: colour(ok && raw.colour, 'coral'), details: ok ? cleanDetails(raw.details) : null,
    salt: (ok && hex(raw.salt, 32)) || fresh() };
}

// The two players on one phone. Migration: a phone that only has the old pair:prefs (names) keeps its names.
export function readLocal(raw, prefs = null) {
  if (raw && typeof raw === 'object' && raw.v === 1 && Array.isArray(raw.names)) {
    const c = [colour(raw.colours?.[0], 'coral'), colour(raw.colours?.[1], 'teal')];
    return { v: 1, names: [name(raw.names[0]), name(raw.names[1])], colours: c, details: [0, 1].map(i => cleanDetails(raw.details?.[i])) };
  }
  const old = Array.isArray(prefs?.names) ? prefs.names : [];
  return { v: 1, names: [name(old[0]), name(old[1])], colours: ['coral', 'teal'], details: [null, null] };
}

// Remembered pairs: the other phone's player as last seen, and the pair key both phones agreed (never sent anywhere).
export function readPairs(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.pairs)) return { v: 1, pairs: [] };
  const pairs = raw.pairs.filter(p => p && hex(p.id, 16) && hex(p.key, 64)).map(p => ({
    id: p.id, key: p.key, name: name(p.name), colour: colour(p.colour, 'teal'), details: cleanDetails(p.details),
    tries: Math.max(0, Math.min(9, Number(p.tries) | 0)), games: Math.max(0, Number(p.games) | 0), at: Number(p.at) || 0,
    code: /^[A-Z]{4}$/.test(p.code) ? p.code : '', // the invite table it was made at: a reload there finds the pair
  }));
  const seen = new Set();
  return { v: 1, pairs: pairs.filter(p => !seen.has(p.id) && seen.add(p.id)).slice(0, PAIRS_CAP) };
}
// Add or update one pair (the newest first). Fields not given keep their value.
export function rememberPair(all, p) {
  const old = all.pairs.find(x => x.id === p.id) ?? {};
  const next = { ...old, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) };
  return readPairs({ v: 1, pairs: [next, ...all.pairs.filter(x => x.id !== p.id)] });
}
export const forgetPair = (all, id) => ({ v: 1, pairs: all.pairs.filter(p => p.id !== id) });

// Pairings in progress: this phone's half of the key exchange for one table code, kept so a reload can finish it.
// Older than a day (the table is gone by then) reads as gone.
export function readKeys(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !raw.keys || typeof raw.keys !== 'object') return { v: 1, keys: {} };
  const keys = {};
  for (const [code, k] of Object.entries(raw.keys)) if (/^[A-Z]{4}$/.test(code) && k && typeof k.jwk === 'object' && now - (Number(k.at) || 0) < 864e5) keys[code] = { jwk: k.jwk, at: Number(k.at) };
  return { v: 1, keys };
}

// The hidden cheat sheet: whether this phone has seen a sheet (only then is "keep the gift ideas for me" offered), and
// the pairs it keeps the sheet to itself with.
export function readHide(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return { v: 1, seen: false, pairs: [] };
  return { v: 1, seen: !!raw.seen, pairs: Array.isArray(raw.pairs) ? [...new Set(raw.pairs.filter(id => hex(id, 16)))].slice(0, PAIRS_CAP) : [] };
}
// Details filled in for the other player: on this phone (local[p]: player p's details in pair:local:v1 were filled in
// by the other one) and per remembered pair (what this phone's player filled in for that partner).
export function readFilled(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return { v: 1, local: [false, false], pairs: {} };
  const pairs = {};
  for (const [id, d] of Object.entries(raw.pairs ?? {})) if (hex(id, 16) && cleanDetails(d)) pairs[id] = cleanDetails(d);
  return { v: 1, local: [0, 1].map(i => !!raw.local?.[i]), pairs };
}

// Small extras: how many "argue it out" rounds this phone has played (the next variant follows it), and the friends' club
// made or joined with each remembered pair (so the club is offered once, then shown as a link).
export function readExtra(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return { v: 1, argues: 0, clubs: {} };
  const clubs = {};
  for (const [id, c] of Object.entries(raw.clubs ?? {})) if (hex(id, 16) && /^[A-HJ-NP-Z2-9]{8}$/.test(c)) clubs[id] = c;
  return { v: 1, argues: Math.max(0, Math.min(1e6, Math.floor(Number(raw.argues) || 0))), clubs };
}

// The way played last on this phone: the menu puts it first.
export const readUi = raw => ({ v: 1, mode: raw && typeof raw === 'object' && raw.v === 1 && ['one', 'two'].includes(raw.mode) ? raw.mode : '' });
// The table this tab sits at (sessionStorage): whether this phone made the code, and the tick beside it. A reload reads
// it back; another tab, or the same tab at another code, reads nothing.
export function readTab(raw, code = '') {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !/^[A-Z]{4}$/.test(raw.code) || (code && raw.code !== code)) return null;
  return { v: 1, code: raw.code, made: !!raw.made, hide: !!raw.hide };
}

// ---------------------------------------------------------------- round 6: asked before, and one name for this phone
const optId = v => (typeof v === 'string' && /^[a-z0-9]+\.[a-z0-9]+$/i.test(v) ? v : '');
const pastRows = raw => {
  const out = {};
  if (raw && typeof raw === 'object') for (const [q, r] of Object.entries(raw).slice(-PAST_CAP)) if (/^[a-z0-9]+$/i.test(q) && Array.isArray(r) && optId(r[0]) && optId(r[1])) out[q] = [r[0], r[1], r[2] ? 1 : 0, r[3] ? 1 : 0];
  return out;
};
export function readPast(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return { v: 1, local: {}, pairs: {} };
  const pairs = {};
  for (const [id, rows] of Object.entries(raw.pairs ?? {}).slice(0, PAIRS_CAP)) if (hex(id, 16)) pairs[id] = pastRows(rows);
  return { v: 1, local: pastRows(raw.local), pairs };
}
// One revealed question into the history. where: 'local' (one phone: a and b are players 1 and 2) or a pair id (two
// phones: a is this phone's player, b the partner). Each of a, b: { self: option id, hit: bool }.
export function rememberPast(past, where, question, a, b) {
  const next = { v: 1, local: { ...past.local }, pairs: { ...past.pairs } };
  const rows = where === 'local' ? next.local : (next.pairs[where] = { ...(next.pairs[where] ?? {}) });
  delete rows[question]; rows[question] = [a.self, b.self, a.hit ? 1 : 0, b.hit ? 1 : 0]; // the newest last: the cap drops the oldest
  return readPast(next);
}
// This phone's player is one person in both ways to play (round 6). Until then the one-phone menu kept player 1 in
// pair:local:v1 and the two-phone screen kept "me" in pair:me:v1, and the two could differ. The first read merges them:
// the two-phone name wins when both were set (it was typed as "your name"), else the one that was set; the colour
// follows the name it came with. Nothing is dropped: `was` keeps both. After that pair:me:v1 leads and player 1 of
// pair:local:v1 is written with it, so an older page still finds a name where it looks.
export function mergeWho(raw, me, local) {
  if (raw && typeof raw === 'object' && raw.v === 1 && raw.merged) { local.names[0] = me.name; local.colours[0] = me.colour; return { who: raw, changed: false }; }
  const was = { me: { name: me.name, colour: me.colour }, local: { name: local.names[0], colour: local.colours[0] } };
  if (!me.name && local.names[0]) { me.name = local.names[0]; me.colour = local.colours[0]; }
  if (!me.details && local.details[0]) me.details = local.details[0];
  local.names[0] = me.name; local.colours[0] = me.colour;
  if (local.colours[1] === me.colour) local.colours[1] = COLOURS[(COLOURS.indexOf(me.colour) + 1) % COLOURS.length];
  return { who: { v: 1, merged: true, was }, changed: true };
}
// Player 2 on one phone: the name typed for them, else the partner played with last on two phones, else '' (an animal).
export const secondName = (local, pairs) => local.names[1] || pairs.pairs[0]?.name || '';
