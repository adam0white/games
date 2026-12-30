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
//   - this device has no real save (nothing, or only keys a first visit writes, move.js FRESH): check the server's.
//     A version already checked and found empty has nothing to take.
//   - the server has none: send (if this device has a real save).
//   - both changed, or no record yet and both have a save: 'compare'. The driver reads the server's body: the same
//     content is adopted; content still equal to what this device last synced means only this device changed (send);
//     anything else is a conflict the player settles on /you/. Nothing is sent or overwritten until then.
//   - the site group never asks: in place of 'compare' it merges ('merge', key by key against the last sync; mergeSite),
//     writes the result here and sends it. It holds only plain settings (SETTINGS): a key move.js puts in the site group
//     that is not one is a save, and goes in a group of its own ('misc-<prefix>') under the ordinary rule.
//   - after this device took a game's copy, a tab of that game left open may write its old state back; sending it would
//     carry old progress to every device. So a change here is asked about ('ask'), never sent, when it shows that:
//       content equal to what was here before the take (any time, until a send after TAKE_WINDOW succeeds);
//       within TAKE_WINDOW, any key back at its value before the take where the take changed it (a key the take
//       brought that is gone again counts, unless a database of the game changed: Rope and Small Works move a legacy
//       key into their database and then remove it), or any key with less progress (keyProgress) than it had taken.
//     Within TAKE_WINDOW, when this device had any key or database of the game before the take (fresh keys count: the
//     game was opened here, so a tab of it may be open), a change is sent only with positive evidence that it descends
//     from what was taken: the taken state had progress, every key that had it has as much or more, and no key the
//     taken state has is missing. Otherwise it is asked about. A game with no readable progress field (Grapevine,
//     Defence, Fox with compressed saves, Ant Promotion, Advisors, Cinderhill, the database games) is always asked about then.
//     Remaining gap: a game that writes nothing when opened, open in a tab on a device that had nothing of it, writes a
//     fresh save after the take that holds no less progress than taken: it looks like playing on. kit/took.js reloads
//     such a tab on the take, for the games that load it.
//     Once /you/ has drawn the card for a group, it stays asked about until the player picks; the root page draws no
//     card, so what it holds is decided again on every pass.
//   - a body over MAX_BODY is not sent ('big') and the account page names the game.
import { fresh, groupOf, travels, progressOf, realSave, WATCH_SCENE_GROUP, WATCH_SCENE_KEYS } from './move.js';
import { CLUB_KEY, CLUB_MAX, cleanClubCode } from './club.js';

/** This device's sync record. It must not travel itself; splitBundle drops it (move.js has no rule for it yet). */
export const RECORD = 'hub:acct';
/** The largest body the account Worker keeps (workers/account/src/core.mjs MAX_BODY; a test keeps the two equal). */
export const MAX_BODY = 400_000;
export const SITE = 'site';

const SLUG = /^[a-z0-9-]{1,40}$/;
const numberMap = x => !!x && typeof x === 'object' && !Array.isArray(x) && Object.values(x).every(Number.isFinite);
const hashMap = x => !!x && typeof x === 'object' && !Array.isArray(x) && Object.values(x).every(v => typeof v === 'string');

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
 * recording); agent markers (kit:home:agent, kit:ask:agent: an automated browser, not the player); and kit:offline, this
 * browser's opt-in to the site's service worker (kit/offline.js), which belongs to the browser it was set in.
 * Added 2026-12-10, after an owner's account was seen holding them: every key of the lab (hf-lab-*, hf-lab:*: its
 * notice markers, debug and check switches, run ids; the about page says the lab's records are not part of an account),
 * the tester notes page's keys (notes.*), and a live table's seat key (kit-room:<game>:<code>, which holds a seat for
 * this browser; the about page lists club keys, not table seats).
 */
export const ACCOUNT_NEVER = [/^hub:acct$/, /^hub:acct:/, /^hub:seen$/, /^hub:streak$/, /^hf-persona-opt-in$/, /^hf-persona-recording:/, /:agent$/, /^kit:offline$/,
  /^hf-lab[-:]/, /^notes\./, /^kit-room:/];
/** A marker a take writes (slug and time) so an open page of that game reloads (kit/took.js). Never kept. */
export const TOOK = 'hub:acct:took';
/** Which tab's turn it is with the record and the session (account.js turn): its id and step. Never kept. */
export const TURN = 'hub:acct:turn';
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
        // t: last sync time. k: the site group's per-key hashes. The take marker (all four or none): p, this device's
        // hash before its last take of the group; w, when; pk and tk, per-key hashes before and of what was taken; pg,
        // the progress taken; tp, the progress per key taken; had, whether this device had any key or database of the game
        // before the take. hold: /you/ drew this group's card; asked about until the player picks. cc: the site group's
        // club codes at the last sync. pend: a take was begun and not seen finished. up: the hash of an upload sent whose
        // answer is not on record yet (v 0: nothing is known of the account's copy).
        const take = ['p', 'w', 'pk', 'tk'].filter(f => f in g);
        const bad = ('t' in g && !Number.isFinite(g.t)) || ('k' in g && !hashMap(g.k)) || ('hold' in g && typeof g.hold !== 'boolean')
          || (take.length > 0 && (take.length < 4 || typeof g.p !== 'string' || !Number.isFinite(g.w) || !hashMap(g.pk) || !hashMap(g.tk)))
          || ('pg' in g && !(Array.isArray(g.pg) && g.pg.length === 2 && typeof g.pg[0] === 'string' && Number.isFinite(g.pg[1])))
          || ('tp' in g && !numberMap(g.tp)) || ('had' in g && typeof g.had !== 'boolean')
          || ('pend' in g && g.pend !== true) || ('up' in g && typeof g.up !== 'string')
          || ('cc' in g && !(Array.isArray(g.cc) && g.cc.every(c => typeof c === 'string')));
        // A malformed group is kept as 'bad': it plans as if there were no record (compare), never a send or a take.
        groups[slug] = bad ? { v: g.v, h: g.h, bad: true } : { v: g.v, h: g.h, ...(Number.isFinite(g.t) ? { t: g.t } : {}), ...('k' in g ? { k: g.k } : {}),
          ...(take.length ? { p: g.p, w: g.w, pk: g.pk, tk: g.tk } : {}), ...('pg' in g ? { pg: g.pg } : {}), ...('tp' in g ? { tp: g.tp } : {}),
          ...('had' in g ? { had: g.had } : {}), ...('cc' in g ? { cc: g.cc } : {}), ...(g.hold === true ? { hold: true } : {}),
          ...(g.pend === true ? { pend: true } : {}), ...('up' in g ? { up: g.up } : {}) };
      }
  // checked: { slug: version } of the account's groups this browser holds nothing of, read once at that version to see
  // whether the client still owns them (disowned below).
  const checked = {};
  if (raw?.checked && typeof raw.checked === 'object' && !Array.isArray(raw.checked))
    for (const [slug, v] of Object.entries(raw.checked)) if (SLUG.test(slug) && Number.isInteger(v) && v >= 0) checked[slug] = v;
  // real: { slug: version } of waiting copies already read and found to hold a real save, so a page that only sends does
  // not read them again.
  const real = {};
  if (raw?.real && typeof raw.real === 'object' && !Array.isArray(raw.real))
    for (const [slug, v] of Object.entries(raw.real)) if (SLUG.test(slug) && Number.isInteger(v) && v >= 0) real[slug] = v;
  return { ...(typeof raw?.account === 'string' && /^[a-f0-9]{8,64}$/.test(raw.account) ? { account: raw.account } : {}), groups,
    ...(Object.keys(checked).length ? { checked } : {}), ...(Object.keys(real).length ? { real } : {}) };
}

/**
 * True when the account's copy of a group holds only keys this client keeps out of the account (ACCOUNT_NEVER grew
 * since an older client sent them), so the pass deletes it. Narrow on purpose: a group with a database, with no key, or
 * with any key that still travels (in this group or another) is kept, and the site group always is. A client running
 * older rules never deletes a newer client's group: the never-list only grows, so a key that is out for an older client
 * is out for a newer one.
 */
export function disowned(slug, group) {
  if (slug === SITE || !group || typeof group !== 'object') return false;
  const keys = Object.keys(group.localStorage ?? {});
  return keys.length > 0 && Object.keys(group.indexedDB ?? {}).length === 0 && keys.every(k => accountGroup(k) === null);
}

/** Which group a key belongs to for the account, or null when it never goes there. */
export function accountGroup(key) {
  if (ACCOUNT_NEVER.some(r => r.test(key)) || !travels(key, 'another-device')) return null;
  if (WATCH_SCENE_KEYS.includes(key)) return WATCH_SCENE_GROUP;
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
export { realSave };

// JSON with object keys sorted at every level, so the same content always gives the same text.
const canonical = value => (Array.isArray(value) ? `[${value.map(canonical).join(',')}]`
  : value && typeof value === 'object' ? `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
    : JSON.stringify(value) ?? 'null');

// A per-game key's value as canonical JSON, so the same entries in another order are the same value.
const norm = (key, value) => { if (!(key in BY_GAME)) return value; try { const o = JSON.parse(value); return o && typeof o === 'object' && !Array.isArray(o) ? canonical(o) : value; } catch { return value; } };

/** SHA-256 of the group's content without its FRESH keys (opening a game is not a change), as hex. */
export async function hashGroup(slug, group) {
  const local = Object.fromEntries(Object.entries(group?.localStorage ?? {}).filter(([key, value]) => !fresh(slug, key, value)).map(([k, v]) => [k, norm(k, v)]));
  const text = canonical({ localStorage: local, indexedDB: group?.indexedDB ?? {} });
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Words that name progress in a key's name or a JSON field. `unlocked` with them: a game's "current level" may be
// lower than the level it unlocked (Vine, Night Sand, Night Rubbing choose a lower bed or plate), and the highest
// number counts, so choosing a lower one is not going back.
const PROGRESS = 'night|day|level|turn|round|floor|unlocked';
const NAMED = new RegExp(`(?:^|[-:_])(?:${PROGRESS})$`), FIELD = new RegExp(`"(?:${PROGRESS})"\\s*:\\s*(\\d{1,6})\\b`, 'g');
// Keys whose progress words are not progress: any kit/settings.js key; Cinderhill's settings, which use their own names
// (cinderhill:war:day is how long a day lasts); Ant Promotion's save, whose rival keeps its chase "turn" rate
// (ant-promotion/sim.js TEMPERAMENTS, 3.5 to 7), so a new rival would read as progress going back.
const NOT_PROGRESS = [/:set:/, /^cinderhill:war:/, /^ant-promotion:/];
/**
 * The progress one key holds: the highest progress number in it (its own value when its name ends in a progress word,
 * and every such JSON field), or null when it holds none. Pitch's ladder moves down after two losses, so its played
 * count is its progress where the save has one.
 */
export function keyProgress(slug, key, value) {
  if (NOT_PROGRESS.some(r => r.test(key))) return null;
  const text = String(value ?? '');
  if (key === 'lantern-tutor-at' && /^\d+$/.test(text)) return Number(text);
  if (slug === 'pitch') { const m = /"played"\s*:\s*(\d{1,9})\b/.exec(text); if (m) return Number(m[1]); }
  let best = NAMED.test(key) && /^\d{1,6}$/.test(text) ? Number(text) : null;
  for (const m of text.matchAll(FIELD)) best = Math.max(best ?? 0, Number(m[1]));
  return best;
}

/**
 * What plan() needs of one group's content: { h: hashGroup, real: realSave, kh: a hash per key (FRESH keys left out, as
 * in h) and per database ('db:' and its name), kp: { key: keyProgress } for the keys that hold progress, any: the group
 * has any key (FRESH keys included) or database, pg: [word, n] as move.js progressOf reads it (older records) }.
 */
export async function describeGroup(slug, group) {
  const kh = {}, kp = {};
  for (const [k, v] of Object.entries(group?.localStorage ?? {})) if (!fresh(slug, k, v)) {
    kh[k] = fnv(norm(k, String(v)));
    const n = keyProgress(slug, k, v); if (n !== null) kp[k] = n;
  }
  for (const [name, db] of Object.entries(group?.indexedDB ?? {})) kh[`db:${name}`] = fnv(canonical(db));
  const p = progressOf(Object.entries(group?.localStorage ?? {}).filter(([k, v]) => !fresh(slug, k, v)).sort(([a], [b]) => (a < b ? -1 : 1)));
  const any = Object.keys(group?.localStorage ?? {}).length > 0 || Object.keys(group?.indexedDB ?? {}).length > 0;
  return { h: await hashGroup(slug, group), real: realSave(slug, group), kh, kp, any, ...(p.at ? { pg: p.at } : {}) };
}
/**
 * The record's take marker, from describeGroup of what was here before the take and of what was taken. had: whether
 * this device had any key or database of the game before the take (the driver also counts an empty database).
 */
export const takeMark = (pre, taken, now, had = pre.any) => ({ p: pre.h, w: now, pk: pre.kh, tk: taken.kh, tp: taken.kp ?? {}, had: !!had, ...(taken.pg ? { pg: taken.pg } : {}) });

// True when a change here after a take shows a tab's old state, or (for a game this device had) does not show that it
// descends from what was taken (the rule at the top).
function looksStale(R, L, now) {
  if (typeof R.p !== 'string') return false;
  if (L.h === R.p) return true;
  if (!(now - R.w < TAKE_WINDOW)) return false;
  const kh = L.kh ?? {};
  // A database of the game changed since the take: a localStorage key gone meanwhile was moved into it (Rope, Small
  // Works), not reverted.
  const moved = Object.keys(kh).some(k => k.startsWith('db:') && kh[k] !== R.tk[k]);
  const gone = k => !(k in kh) && !k.startsWith('db:') && moved;
  if (L.kh) for (const k of new Set([...Object.keys(R.pk), ...Object.keys(R.tk), ...Object.keys(kh)])) if (kh[k] === R.pk[k] && R.pk[k] !== R.tk[k] && !gone(k)) return true;
  if (R.tp && L.kp) { for (const [k, n] of Object.entries(R.tp)) if (!((L.kp[k] ?? -1) >= n) && !gone(k)) return true; }
  else if (R.pg && L.pg && R.pg[0] === L.pg[0] && L.pg[1] < R.pg[1]) return true;
  if (R.had === true) {
    if (!R.tp || !Object.keys(R.tp).length) return true;
    if (Object.keys(R.tk).some(k => !(k in kh) && !gone(k))) return true;
  }
  return false;
}

/**
 * The action for every group: { slug: 'none' | 'send' | 'take' | 'compare' | 'ask' | 'merge' | 'big' }.
 * record: readRecord() of this device; local: { slug: { h, real, big, kh?, pg? } } (describeGroup); server:
 * { slug: { v } }; emptyHash: the hash of a group checked and found empty; now: ms.
 */
export function plan({ record, local, server, emptyHash, now = Date.now() }) {
  const out = {};
  for (const slug of new Set([...Object.keys(local ?? {}), ...Object.keys(server ?? {})])) {
    const L = local?.[slug], S = server?.[slug], R = record?.groups?.[slug]?.bad ? undefined : record?.groups?.[slug];
    if (L?.big) out[slug] = 'big';
    else if (!S) out[slug] = L?.real ? 'send' : 'none';
    else if (!L?.real) out[slug] = R && R.v === S.v && R.h === emptyHash ? 'none' : 'take';
    else if (!R) out[slug] = slug === SITE ? 'merge' : 'compare';
    else {
      const mine = L.h !== R.h, theirs = S.v !== R.v;
      const held = slug !== SITE && mine && (R.hold === true || looksStale(R, L, now));
      out[slug] = !mine && !theirs ? 'none' : held ? 'ask' : mine && !theirs ? 'send' : !mine ? 'take' : slug === SITE ? 'merge' : 'compare';
    }
  }
  return out;
}

/** Why a database copy cannot be written into this browser's database of that name (null: it can). */
export function databaseMismatch(here, copy) {
  if (!here) return 'missing';
  if (copy?.version !== here.version) return 'version';
  for (const [store, shape] of Object.entries(copy?.stores ?? {})) {
    const mine = here.stores?.[store];
    if (!mine) return 'store';
    if (canonical(mine.keyPath ?? null) !== canonical(shape?.keyPath ?? null)) return 'keyPath';
    if (!!mine.autoIncrement !== !!shape?.autoIncrement) return 'autoIncrement';
  }
  return null;
}

// A short hash of one value (FNV-1a, 32 bits), for the site group's per-key record. Not a security measure: it only
// tells "the same as at the last sync" from "changed".
const fnv = text => { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
/** { key: hash } of a group's localStorage, kept in the record for the site group. */
export const keyHashes = group => Object.fromEntries(Object.entries(group?.localStorage ?? {}).map(([k, v]) => [k, fnv(norm(k, String(v)))]));

const parseObject = v => { try { const o = JSON.parse(v); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; } };
// hub:results: the later run's entry (last, at), with the most runs and wins either device counted and the later win.
// Fields neither side has stay out.
function mergeResult(a, b) {
  if (!a || typeof a !== 'object' || !b || typeof b !== 'object') return BY_GAME['hub:results'](b) > BY_GAME['hub:results'](a) ? b : a;
  const out = { ...(BY_GAME['hub:results'](b) > BY_GAME['hub:results'](a) ? b : a) };
  for (const f of ['runs', 'wins', 'wonAt']) { const xs = [a[f], b[f]].filter(Number.isFinite); if (xs.length) out[f] = Math.max(...xs); }
  return out;
}
// hub:opened and hub:results: every game either side has; where both have one, the later entry (hub:opened) or the
// combined one (hub:results), this device's on a tie. Keys in a fixed order. A side that does not parse gives way.
function mergeByGame(key, here, there) {
  const a = parseObject(here), b = parseObject(there);
  if (!a || !b) return a ? here : there;
  const time = BY_GAME[key], out = { ...a };
  for (const [slug, v] of Object.entries(b)) out[slug] = !(slug in out) ? v : key === 'hub:results' ? mergeResult(out[slug], v) : time(v) > time(out[slug]) ? v : out[slug];
  return canonical(out);
}
// kit:clubs ({ v: 1, list: [{ c, k, n }] }, kit/club.js): every club either side is in, by code, this device's entry
// where both have one, at most CLUB_MAX with this device's first; written sorted by code so both devices write the same.
const clubList = text => { const o = parseObject(text); return o?.v === 1 && Array.isArray(o.list) ? o.list.filter(x => x && typeof x === 'object' && cleanClubCode(x.c) === x.c && typeof x.k === 'string') : null; };
/** The club codes a kit:clubs value holds, in order ([] when there is none or it does not parse). */
export const clubCodes = text => (clubList(text) ?? []).map(x => x.c);
const clubNames = text => (clubList(text) ?? []).map(x => (typeof x.n === 'string' && x.n) || 'Friends');
// Both devices changed kit:clubs, and combining them would drop clubs (past CLUB_MAX: a club and its member key gone
// without a word) or bring back a club one side left since the last sync (it is in the last sync's codes and missing on
// one side while the other still has it). Then the player chooses.
function clubsNeedChoice(here, there, before) {
  const a = clubCodes(here), b = clubCodes(there);
  if (new Set([...a, ...b]).size > CLUB_MAX) return true;
  return (before ?? []).some(c => a.includes(c) !== b.includes(c));
}
function mergeClubs(here, there) {
  const la = clubList(here), lb = clubList(there);
  if (!la || !lb) return la ? here : there;
  const seen = new Set(), out = [];
  for (const x of [...la, ...lb]) if (!seen.has(x.c) && out.length < CLUB_MAX) { seen.add(x.c); out.push(x); }
  return canonical({ v: 1, list: out.sort((x, y) => (x.c < y.c ? -1 : 1)) });
}
const MERGE = { 'hub:opened': v => mergeByGame('hub:opened', ...v), 'hub:results': v => mergeByGame('hub:results', ...v), [CLUB_KEY]: v => mergeClubs(...v) };

/**
 * The site group's merge, key by key against `base` (keyHashes of what both sides held at this device's last sync):
 * a key only one side changed (added, changed or removed) takes that side's; a key both changed keeps this device's,
 * except the keys that hold one entry per game or club (MERGE), which combine both. With no base (a first sync), every
 * key either side has, combined or this device's where both have one. The root page rewrites its own keys on every
 * visit, so "this device wins" for the whole group would undo a setting changed on the other device.
 * kit:clubs is the one exception that asks: see clubsNeedChoice. clubsBase: the club codes at the last sync (the
 * record's cc). The result then has clubChoice { here, account } (club names), and this device's list.
 */
export function mergeSite(here, account, base, { clubsBase = null, clubs = null } = {}) {
  const h = here?.localStorage ?? {}, a = account?.localStorage ?? {}, out = {};
  let clubChoice;
  for (const key of new Set([...Object.keys(h), ...Object.keys(a)])) {
    const hv = h[key], av = a[key];
    const both = () => {
      if (key === CLUB_KEY && hv !== undefined && av !== undefined && clubsNeedChoice(hv, av, clubsBase)) {
        // The player's pick on /you/ (clubs: 'here' or 'account'); without one, this device's list stays and the caller
        // sends nothing until the pick.
        if (clubs === 'account') return av;
        if (clubs !== 'here') clubChoice = { here: clubNames(hv), account: clubNames(av) };
        return hv;
      }
      return key in MERGE && hv !== undefined && av !== undefined ? MERGE[key]([hv, av]) : hv ?? av;
    };
    let value;
    if (hv === av) value = hv;
    else if (!base) value = both();
    else {
      const was = base[key], mine = (hv === undefined ? undefined : fnv(norm(key, hv))) !== was, theirs = (av === undefined ? undefined : fnv(norm(key, av))) !== was;
      value = !mine ? av : !theirs ? hv : both();
    }
    if (value !== undefined) out[key] = value;
  }
  return { localStorage: out, indexedDB: { ...(account?.indexedDB ?? {}), ...(here?.indexedDB ?? {}) }, ...(clubChoice ? { clubChoice } : {}) };
}

// Bodies: 'z' + base64url(gzip(JSON)) where the browser has CompressionStream, else 'j' + base64url(JSON).
const b64url = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''); };
const unb64url = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
async function through(bytes, stream, maxBytes = Infinity) {
  let output = new Blob([bytes]).stream().pipeThrough(stream);
  if (Number.isFinite(maxBytes)) {
    let size = 0;
    output = output.pipeThrough(new TransformStream({ transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > maxBytes) throw new RangeError('account body too large');
      controller.enqueue(chunk);
    } }));
  }
  return new Uint8Array(await new Response(output).arrayBuffer());
}
export async function encodeBody(group) {
  const bytes = new TextEncoder().encode(JSON.stringify({ localStorage: group.localStorage ?? {}, indexedDB: group.indexedDB ?? {} }));
  return typeof CompressionStream === 'function' ? 'z' + b64url(await through(bytes, new CompressionStream('gzip'))) : 'j' + b64url(bytes);
}
export async function decodeBody(text, { maxBytes = Infinity } = {}) {
  if (typeof text !== 'string' || !/^[zj][A-Za-z0-9_-]*$/.test(text)) throw new Error('not an account body');
  const bytes = unb64url(text.slice(1));
  if (text[0] === 'j' && bytes.length > maxBytes) throw new RangeError('account body too large');
  const value = JSON.parse(new TextDecoder().decode(text[0] === 'z' ? await through(bytes, new DecompressionStream('gzip'), maxBytes) : bytes));
  const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!plain(value) || !plain(value.localStorage) || !plain(value.indexedDB)) throw new Error('not an account body');
  return value;
}

