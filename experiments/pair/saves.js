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
// A value of another version, or none, reads as empty: nothing is guessed from it.
import { cleanDetails, COLOURS } from './sim.js';

export const ME = 'pair:me:v1', LOCAL = 'pair:local:v1', PAIRS = 'pair:pairs:v1', KEYS = 'pair:keys:v1', PREFS = 'pair:prefs';
export const HIDE = 'pair:hide:v1', FILLED = 'pair:filled:v1', EXTRAS_KEY = 'pair:extra:v1';
export const UI = 'pair:ui:v1', TAB = 'pair:table:v1';
export const PAIRS_CAP = 12;
const name = v => String(v ?? '').trim().slice(0, 14);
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
