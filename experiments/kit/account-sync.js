// The sync rule for optional accounts (games bead lab-72tc), as pure functions. kit/account.js runs it; the account page
// (/you/) and the root page call that. scripts/account-sync.test.mjs holds the rule as a table.
//
// What is kept: the bundle kit/move.js collectSite(storage, { mode: 'another-device' }) gathers (the one gatherer), split
// by move.js groupOf into one body per game and one for the site. The lab group (browser id, unsent records, recording
// switch, channel tag) never travels in that mode, on purpose: two devices must never become one lab id.
//
// The rule, per group. Saves carry no timestamps, so "newer" is never guessed. This device remembers, for each group,
// the server's version at its last sync (v) and a hash of its own content then (h), in RECORD.
//   - neither changed: nothing.
//   - this device changed, the server did not: send.
//   - the server changed, this device did not: take the server's.
//   - this device has no real save (nothing, or only keys a first visit writes, move.js FRESH): take the server's.
//   - the server has none: send (if this device has a real save).
//   - both changed, or no record yet and both have a save: 'compare'. The driver reads the server's body: the same
//     content is adopted; content still equal to what this device last synced means only this device changed (send);
//     anything else is a conflict the player settles on /you/. Nothing is sent or overwritten until then.
//   - the site group never asks: in place of 'compare' it merges ('merge', key by key against the last sync; mergeSite),
//     writes the result here and sends it. It holds only plain settings (SETTINGS): a key move.js puts in the site group
//     that is not one is a save, and goes in a group of its own ('misc-<prefix>') under the ordinary rule.
//   - for TAKE_WINDOW after this device took a game's copy, a change here is asked about ('ask'), never sent: a tab of
//     that game left open writes its old state back, and sending it would carry old progress to every device. Content
//     equal to what this device had before the take is asked about at any time, and once a pass has asked, the group
//     stays asked about until the player picks (the window running out never turns it into a send).
//   - a body over MAX_BODY is not sent ('big') and the account page names the game.
import { fresh, groupOf, travels } from './move.js';

/** This device's sync record. It must not travel itself; splitBundle drops it (move.js has no rule for it yet). */
export const RECORD = 'hub:acct';
/** The largest body the account Worker keeps (workers/account/src/core.mjs MAX_BODY; a test keeps the two equal). */
export const MAX_BODY = 900_000;
export const SITE = 'site';

const SLUG = /^[a-z0-9-]{1,40}$/;

/**
 * The only keys the site group holds and merges without asking: settings and markers whose loss costs no progress.
 *   kit:*          language, music, clubs, the kit's "seen this" markers (kit:home:done:*, kit:ask:*)
 *   all:set:*      the root page's own settings (look, previews)
 *   <name>:set:*   a page's settings under kit/settings.js, where the name is no game slug move.js knows
 *   hub:opened     { slug: time } of presses on the root page and the small games' home; merged per game
 *   hub:results    { slug: { runs, wins, last, at, wonAt } }; merged per game, the entry with the later `at` kept
 *   hub:small:*    the small games' home: intro seen, sound, open section, order, deck position
 * Not here, though their names look like it: hub:c:* (the small home's night streak, progress) and hub:seen (this
 * device's own visit times, below).
 */
export const SETTINGS = [/^kit:/, /^all:set:/, /^[a-z0-9-]+:set:/, /^hub:opened$/, /^hub:results$/, /^hub:small:/];
// Keys whose JSON object holds one entry per game, merged entry by entry.
const BY_GAME = { 'hub:opened': v => (typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v + 'T00:00:00Z') || 0 : 0), 'hub:results': v => (Number.isFinite(v?.at) ? v.at : 0) };
/**
 * Keys that never go to the account, though move.js would carry them to another device: this record; hub:seen (when this
 * device last opened the root page, its "welcome back" rule); switches that are consent (Neighbours' persona opt-in and
 * recording); and agent markers (kit:home:agent, kit:ask:agent: an automated browser, not the player).
 */
export const ACCOUNT_NEVER = [/^hub:acct$/, /^hub:seen$/, /^hub:streak$/, /^hf-persona-opt-in$/, /^hf-persona-recording:/, /:agent$/];
/** After a take, how long a change here is asked about rather than sent. */
export const TAKE_WINDOW = 15 * 60_000;

/** The record, or null when there is none (a guest). A record that does not parse is an empty one, never an error. */
export function readRecord(text) {
  if (text === null || text === undefined) return null;
  let raw; try { raw = JSON.parse(text); } catch { raw = null; }
  const groups = {};
  if (raw && typeof raw === 'object' && raw.groups && typeof raw.groups === 'object' && !Array.isArray(raw.groups))
    for (const [slug, g] of Object.entries(raw.groups))
      if (SLUG.test(slug) && g && Number.isInteger(g.v) && g.v >= 0 && typeof g.h === 'string') {
        const k = g.k && typeof g.k === 'object' && !Array.isArray(g.k) && Object.values(g.k).every(x => typeof x === 'string') ? g.k : null;
        // p, w: this device's hash before its last take of the group, and when (TAKE_WINDOW). hold: a pass found a change
        // here it would not send (an 'ask'); it stays asked about until the player picks.
        const taken = typeof g.p === 'string' && Number.isFinite(g.w);
        groups[slug] = { v: g.v, h: g.h, ...(Number.isFinite(g.t) ? { t: g.t } : {}), ...(k ? { k } : {}), ...(taken ? { p: g.p, w: g.w } : {}), ...(g.hold === true ? { hold: true } : {}) };
      }
  return { ...(typeof raw?.account === 'string' && /^[a-f0-9]{8,64}$/.test(raw.account) ? { account: raw.account } : {}), groups };
}

/** Which group a key belongs to for the account, or null when it never goes there. */
export function accountGroup(key) {
  if (ACCOUNT_NEVER.some(r => r.test(key)) || !travels(key, 'another-device')) return null;
  const g = groupOf(key);
  if (g !== SITE) return g === 'lab' ? null : g;
  return SETTINGS.some(r => r.test(key)) ? SITE : miscGroup(key);
}
/**
 * The group of a save that names no game slug: 'misc-' and the key's first word, or its first two when the first is
 * shorter than four letters ('his-word-save-v1' is misc-his-word, 'haul:finished-casual' misc-haul, 'hub:c:night'
 * misc-hub-c), so one game's keys stay together.
 */
export function miscGroup(key) {
  const words = String(key).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const name = (words[0]?.length < 4 && words[1] ? `${words[0]}-${words[1]}` : words[0] ?? 'x').slice(0, 35);
  return `misc-${name}`;
}

/**
 * The group of an IndexedDB database. A database move.js puts in the site group (no game's name in it, such as Unity's
 * '/idbfs', which /exile/ opened in Chromium on 2026-12-09, empty before any play) is a group of its own, 'db-<name>':
 * in the site body a large one would make the site's settings too large to keep, and a database is saved data, not a
 * setting.
 */
export const UNITY_FILES = '/idbfs';
export function databaseGroup(name) {
  // Unity's file system database is one for every Unity game on the site (Exile today), so it cannot be one game's
  // save; it is not kept for now, and /you/ says so.
  if (name === UNITY_FILES) return null;
  if (ACCOUNT_NEVER.some(r => r.test(name)) || !travels(name, 'another-device')) return null;
  const g = groupOf(name);
  if (g === 'lab') return null;
  if (g !== SITE) return g;
  return `db-${String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 37) || 'x'}`;
}

/** A collectSite payload as { slug: { localStorage, indexedDB } }. */
export function splitBundle(bundle) {
  const out = {};
  const at = slug => (out[slug] ??= { localStorage: {}, indexedDB: {} });
  for (const [key, value] of Object.entries(bundle?.localStorage ?? {})) { const g = accountGroup(key); if (g) at(g).localStorage[key] = value; }
  for (const [name, db] of Object.entries(bundle?.indexedDB ?? {})) { const g = databaseGroup(name); if (g) at(g).indexedDB[name] = db; }
  return out;
}

const records = db => Object.values(db?.stores ?? {}).reduce((n, s) => n + (s.records?.length ?? 0), 0);
/** True when the group holds a save: a key a first visit does not write, or a database record (move.js hasSaveHere). */
export function realSave(slug, group) {
  if (Object.keys(group?.localStorage ?? {}).some(key => !fresh(slug, key))) return true;
  return Object.values(group?.indexedDB ?? {}).some(db => records(db) > 0);
}

// JSON with object keys sorted at every level, so the same content always gives the same text.
const canonical = value => (Array.isArray(value) ? `[${value.map(canonical).join(',')}]`
  : value && typeof value === 'object' ? `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
    : JSON.stringify(value) ?? 'null');

// A per-game key's value as canonical JSON, so the same entries in another order are the same value.
const norm = (key, value) => { if (!(key in BY_GAME)) return value; try { const o = JSON.parse(value); return o && typeof o === 'object' && !Array.isArray(o) ? canonical(o) : value; } catch { return value; } };

/** SHA-256 of the group's content without its FRESH keys (opening a game is not a change), as hex. */
export async function hashGroup(slug, group) {
  const local = Object.fromEntries(Object.entries(group?.localStorage ?? {}).filter(([key]) => !fresh(slug, key)).map(([k, v]) => [k, norm(k, v)]));
  const text = canonical({ localStorage: local, indexedDB: group?.indexedDB ?? {} });
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * The action for every group: { slug: 'none' | 'send' | 'take' | 'compare' | 'ask' | 'merge' | 'big' }.
 * record: readRecord() of this device; local: { slug: { h, real, big } }; server: { slug: { v } }; now: ms.
 */
export function plan({ record, local, server, now = Date.now() }) {
  const out = {};
  for (const slug of new Set([...Object.keys(local ?? {}), ...Object.keys(server ?? {})])) {
    const L = local?.[slug], S = server?.[slug], R = record?.groups?.[slug];
    if (L?.big) out[slug] = 'big';
    else if (!S) out[slug] = L?.real ? 'send' : 'none';
    else if (!L?.real) out[slug] = 'take';
    else if (!R) out[slug] = slug === SITE ? 'merge' : 'compare';
    else {
      const mine = L.h !== R.h, theirs = S.v !== R.v;
      const justTaken = slug !== SITE && ((Number.isFinite(R.w) && now - R.w < TAKE_WINDOW) || L.h === R.p || R.hold === true);
      out[slug] = !mine && !theirs ? 'none' : mine && justTaken ? 'ask' : mine && !theirs ? 'send' : !mine ? 'take' : slug === SITE ? 'merge' : 'compare';
    }
  }
  return out;
}

// A short hash of one value (FNV-1a, 32 bits), for the site group's per-key record. Not a security measure: it only
// tells "the same as at the last sync" from "changed".
const fnv = text => { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
/** { key: hash } of a group's localStorage, kept in the record for the site group. */
export const keyHashes = group => Object.fromEntries(Object.entries(group?.localStorage ?? {}).map(([k, v]) => [k, fnv(norm(k, String(v)))]));

// hub:opened and hub:results: every game either side has, the entry with the later time where both have one (this
// device's on a tie), keys in a fixed order. A side that does not parse gives way to the other.
function mergeByGame(key, here, there) {
  const parse = v => { try { const o = JSON.parse(v); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; } };
  const a = parse(here), b = parse(there);
  if (!a || !b) return a ? here : there;
  const time = BY_GAME[key], out = { ...a };
  for (const [slug, v] of Object.entries(b)) if (!(slug in out) || time(v) > time(out[slug])) out[slug] = v;
  return canonical(out);
}

/**
 * The site group's merge, key by key against `base` (keyHashes of what both sides held at this device's last sync):
 * a key only one side changed (added, changed or removed) takes that side's; a key both changed keeps this device's.
 * With no base (a first sync), every key either side has, this device's value where both have one. The root page
 * rewrites its own keys on every visit, so "this device wins" for the whole group would undo a setting changed on the
 * other device.
 */
export function mergeSite(here, account, base) {
  const h = here?.localStorage ?? {}, a = account?.localStorage ?? {}, out = {};
  for (const key of new Set([...Object.keys(h), ...Object.keys(a)])) {
    const hv = h[key], av = a[key];
    let value;
    if (key in BY_GAME && hv !== undefined && av !== undefined) value = mergeByGame(key, hv, av);
    else if (!base || hv === av) value = hv ?? av;
    else {
      const was = base[key], mine = (hv === undefined ? undefined : fnv(norm(key, hv))) !== was, theirs = (av === undefined ? undefined : fnv(norm(key, av))) !== was;
      value = !mine ? av : !theirs ? hv : hv ?? av;
    }
    if (value !== undefined) out[key] = value;
  }
  return { localStorage: out, indexedDB: { ...(account?.indexedDB ?? {}), ...(here?.indexedDB ?? {}) } };
}

// Bodies: 'z' + base64url(gzip(JSON)) where the browser has CompressionStream, else 'j' + base64url(JSON).
const b64url = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''); };
const unb64url = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function encodeBody(group) {
  const bytes = new TextEncoder().encode(JSON.stringify({ localStorage: group.localStorage ?? {}, indexedDB: group.indexedDB ?? {} }));
  return typeof CompressionStream === 'function' ? 'z' + b64url(await through(bytes, new CompressionStream('gzip'))) : 'j' + b64url(bytes);
}
export async function decodeBody(text) {
  if (typeof text !== 'string' || !/^[zj][A-Za-z0-9_-]*$/.test(text)) throw new Error('not an account body');
  const bytes = unb64url(text.slice(1));
  const value = JSON.parse(new TextDecoder().decode(text[0] === 'z' ? await through(bytes, new DecompressionStream('gzip')) : bytes));
  const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!plain(value) || !plain(value.localStorage) || !plain(value.indexedDB)) throw new Error('not an account body');
  return value;
}

