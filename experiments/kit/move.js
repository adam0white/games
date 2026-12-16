// Save carry-over from the old address to the new one (games bead lab-ad73). The site moved from play.adamwhite.work
// to pocketpicnic.party. Browser storage is per origin, so a returning player's saves, settings, daily state, lab
// browser id and channel tag stay behind unless they are carried. See README.md ("move.js") and
// docs/infrastructure.md ("Moving to the second host").
//
// How it travels: top-level navigations only (no iframe: Safari partitions storage in a third-party frame), between
// the two exact origins below, in the URL fragment (never sent to a server, so never in a log), and always pulled by
// the new address: the new page makes a one-time nonce, keeps it in its own sessionStorage, and asks the old page
// for the payload with it; the old page answers only to NEW, and the new page refuses any answer without its nonce.
// A link that someone else crafted can therefore neither plant data on the new address nor send it anywhere else.
// Payloads larger than one fragment go in parts, one round trip each (PART chars).
//
// What travels: every localStorage key except NEVER (tester links, typed feedback names, the lab's unsent queue, this
// module's own markers), and every IndexedDB database. Rule on arrival (importSite):
//   - a game's keys and databases move as one group (groupOf); if the new address already has a save for that game
//     (hasSaveHere: a key that a fresh visit does not write, FRESH, or a database record), the new address keeps
//     its own and the report says so. Storage has no timestamps, so "newer" is judged by place: the new address wins.
//   - the lab identity (browser id, where it came from, first channel tag) comes from the old address, so a moved
//     player stays one browser; an opt-out on either side wins and no id is written.
//   - every other key (site settings, hub, kit) is written only where the new address does not have it.
// Storage keys are never renamed.
import { readDatabase, writeDatabase } from './save-export.js';

export const OLD = 'https://play.adamwhite.work';
export const NEW = 'https://pocketpicnic.party';
export const MOVE_PATH = '/move/';
export const FORMAT = 'play-move/1';
// Site keys that are maps by game slug; importSite joins them (see there).
const BY_GAME = ['hub:opened', 'hub:results'];
// Fragment parts: Chromium and WebKit drop a navigation whose URL passes about 2 MB (measured 2026-12-09: 1.9 MB
// arrived, 4 MB did not). 400 000 characters leaves room for every browser and the rest of the URL.
export const PART = 400_000;
// The most the move carries automatically (encoded characters). The receiving page keeps the parts in
// sessionStorage, which holds about 5 MB; above this the largest databases stay behind and the report says so.
export const MAX_ENCODED = 3_500_000;
// Markers: on the old address, what was last sent (its digest), so a later visit sends nothing new; on the new
// address, that a move happened and what it did.
export const SENT = 'kit:move:sent', DONE = 'kit:move:done', PULL = 'kit:move:pull';

export const isOld = origin => origin === OLD;
export const isNew = origin => origin === NEW;

/** Keys that never travel, in either mode. */
export const NEVER = [
  /feedback-name/i, // a name typed for feedback travels only when it lives in a game's own save
  /^notes\.k$/, // the tester link for the notes page, which the new address does not serve
  /^kit:move:/, /^kit:moved-notice:/, // this module's own markers
];
export const QUEUE = 'hf-lab-kit-queue'; // kit/lab.js: lab records not yet sent
/**
 * Keys that belong to this device and browser, not to the player: the lab browser id and where it came from, the HF
 * client's id, the unsent record queue, the recording switch and its per-game and privacy-signal overrides, and the
 * channel tag a browser first arrived with. They travel in 'same-browser' mode (this move: it is the same browser on a
 * new address) and never in 'another-device' mode (accounts: restoring them would merge two devices into one id,
 * send another device's records again, or override a consent choice made on this device).
 */
export const DEVICE = [/^hf-lab-player$/, /^hf-lab-player-from$/, /^hf-lab-top-level-player$/, /^hf-lab-kit-queue$/, /^hf-lab-recording-off$/,
  /^hf-lab-events-off:/, /^hf-lab-privacy-override/, /^kit:src$/, /^hf-lab-notice-seen$/,
  /^hub:acct$/, /^hub:party$/]; // this browser's account sync record and the time it last opened Party
export const MODES = ['same-browser', 'another-device'];
/** True when the key travels in this mode. */
export function travels(key, mode = 'same-browser') {
  if (!MODES.includes(mode)) throw new Error(`unknown mode ${mode}`);
  if (NEVER.some(rule => rule.test(key))) return false;
  return mode === 'same-browser' || !DEVICE.some(rule => rule.test(key));
}
export const never = key => !travels(key, 'same-browser');

// The lab identity and the opt-out (kit/lab.js, kit/friend.js CHANNEL).
export const ID_KEYS = ['hf-lab-player', 'hf-lab-player-from', 'kit:src'];
export const OFF = 'hf-lab-recording-off';

// Every game group for saves, including archived games whose exports still use the original keys and databases.
// scripts/move.test.mjs checks new game folders. The /saves/ pages read each game's own storage group.
export const SLUGS = [
  'advisors', 'alibi', 'ant-promotion', 'borrowed', 'cinderhill', 'defence', 'ducklings', 'duel', 'exile', 'fixit',
  'flock', 'fox', 'grapevine', 'harvest', 'kitchen', 'lantern', 'pair', 'sling', 'today', 'vine',
  'night-bells', 'night-channels', 'night-podwire', 'night-rubbing', 'night-saltplate', 'night-sand', 'night-splitlight',
  'pitch', 'ring', 'thankful', 'wild-pour', 'wild2-face-shift',
  'child', 'commonstead', 'days', 'glance', 'goodhands', 'hearsay', 'island', 'lefthand', 'murmur', 'neighbours', 'pass',
  'rope', 'smallworks', 'smoke', 'stairwell', 'valley', 'warren', 'word',
  // Older names that keys still carry (folded or moved pages).
  'night-flock-2', 'night-vine', 'lantern-tide', 'small',
  'watch',
];
// Prefixes that name a game other than by its slug.
export const ALIASES = {
  'small-works-': 'smallworks', 'games-rope.': 'rope', 'games-rope-': 'rope', 'night-flock-2': 'flock', 'night-vine': 'vine', 'lantern-tide': 'lantern',
  // Save keys and databases whose names do not start with their page's slug (review 2026-12-10). Without these they
  // fell to 'site', which copies a key only when the new address lacks it and offers no per-game choice.
  'his-word-': 'word',
  'alder-': 'neighbours', 'alder:': 'neighbours', 'checkpoint-revision': 'neighbours', 'named-town:': 'neighbours', 'hf.cast.': 'neighbours',
  'haul:': 'haul', 'haul-': 'haul', 'crumbwar:': 'crumbwar', 'crumbwar-': 'crumbwar',
  'night-watch': 'watch',
};
const SEP = ['-', ':', '.', '@', '/', '_'];
const BY_LENGTH = [...SLUGS].sort((a, b) => b.length - a.length);

/** The group a key (or a database name) belongs to: 'lab', 'site', or a game slug. Null for a key that never travels. */
export function groupOf(key) {
  if (never(key)) return null;
  if (ID_KEYS.includes(key) || key === OFF || key === QUEUE) return 'lab';
  if (key.startsWith('hf-') || key.startsWith('kit:') || key.startsWith('hub:') || key.startsWith('all:')) return 'site';
  // Archived saves stay with the site. Without this exception, "fox-" groups these two trials with a real Fox save.
  if (key.startsWith('fox-late:') || key.startsWith('fox-moon:')) return 'site';
  for (const [prefix, slug] of Object.entries(ALIASES)) if (key.startsWith(prefix)) return slug;
  const slug = BY_LENGTH.find(s => key === s || SEP.some(sep => key.startsWith(s + sep)));
  return slug ?? 'site';
}

// Keys a fresh visit writes before any play (measured 2026-12-09: each experiment page loaded in a new Chromium
// browser, keys read after 2.5 s). They do not count as a save, so a player who only opened a game on the new address
// still gets their old progress. A pattern ending in * is a prefix. Small Rubbing writes night-rubbing:save on a fresh
// visit, and Know Each Other writes pair:me:v1 (the player's own name and colour); both are real save keys too, so they
// are not listed, and such a visit keeps the new address's save (the conservative side).
export const FRESH = {
  fox: ['fox:welcome', 'fox:set:buying', 'fox:set:buying~def'],
  // WebKit, 2026-12-09: a first visit writes lantern-start and lantern-howto-seen; the first-screen choice adds
  // lantern-tutorial ("Show me how") or lantern-tutor-at ("Skip, just play"); /today/ writes lantern-intro.
  lantern: ['lantern-start', 'lantern-howto-seen', 'lantern-intro', 'lantern-tutorial', 'lantern-tutor-at', 'lantern:set:*'],
  'night-rubbing': ['night-rubbing:more'],
};
// Keys a first visit writes that are real saves too, so they count as a save (the conservative side, named here so
// experiments/kit/check/move.mjs --first-visit can tell a known one from a new one).
export const FIRST_VISIT_SAVES = { 'night-rubbing': ['night-rubbing:save'], pair: ['pair:local:v1', 'pair:me:v1', 'pair:who:v1'] };
export const fresh = (slug, key) => (FRESH[slug] ?? []).some(p => (p.endsWith('*') ? key.startsWith(p.slice(0, -1)) : key === p));

const sorted = object => Object.fromEntries(Object.entries(object).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

async function databaseNames() {
  if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return [];
  return (await indexedDB.databases()).map(db => db.name).filter(name => typeof name === 'string' && !never(name)).sort();
}
const recordCount = db => Object.values(db?.stores ?? {}).reduce((n, store) => n + store.records.length, 0);

/**
 * Everything this origin would carry in `mode`, in a fixed order, so the same storage gives the same digest:
 * { format: FORMAT, mode, from: origin, localStorage: { key: text }, indexedDB: { name: { version, stores } } }
 * (databases as save-export.js readDatabase returns them; empty databases are left out).
 */
export async function collectSite(storage = localStorage, { mode = 'same-browser', filter = () => true } = {}) {
  const local = {};
  for (let i = 0; i < storage.length; i++) { const key = storage.key(i); if (key !== null && travels(key, mode) && filter(key)) local[key] = storage.getItem(key); }
  const dbs = {};
  for (const name of (await databaseNames()).filter(filter)) { const db = await readDatabase(name); if (db && recordCount(db)) dbs[name] = db; }
  return { format: FORMAT, mode, from: location.origin, localStorage: sorted(local), indexedDB: dbs };
}
export const isEmpty = payload => !Object.keys(payload.localStorage).length && !Object.keys(payload.indexedDB).length;

// Text <-> fragment-safe characters: JSON, UTF-8, deflate where the browser has it, base64url. The first character
// says which: 'z' deflated, 'j' plain.
const b64url = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''); };
const unb64url = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
async function through(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
export async function pack(payload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return typeof CompressionStream === 'function' ? 'z' + b64url(await through(bytes, new CompressionStream('deflate-raw'))) : 'j' + b64url(bytes);
}
export async function unpack(text) {
  if (typeof text !== 'string' || !/^[zj][A-Za-z0-9_-]*$/.test(text)) throw new Error('not a move payload');
  const bytes = unb64url(text.slice(1));
  return JSON.parse(new TextDecoder().decode(text[0] === 'z' ? await through(bytes, new DecompressionStream('deflate-raw')) : bytes));
}
export async function digest(text) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Send these keys in a move, but don't restart a completed move when a page view updates them.
const VISIT_KEYS = /^(?:hub:(?:seen|opened|streak|party|acct(?::.*)?)|hub:small:three|hf-lab-kit-queue|hf-lab-notice-seen)$/;
export async function moveDigest(payload) {
  const local = Object.entries(payload.localStorage).filter(([key]) => !VISIT_KEYS.test(key) && !fresh(groupOf(key), key));
  return digest(JSON.stringify([local, payload.indexedDB]));
}

export async function alreadyMoved(payload, storage = localStorage) {
  let last;
  try { last = JSON.parse(storage.getItem(SENT) ?? 'null')?.d; } catch { return false; }
  if (typeof last !== 'string') return false;
  // Match older acknowledgments too, when the original snapshot still matches.
  return last === await moveDigest(payload) || last === (await encodeSite(payload)).digest;
}

/**
 * The payload as fragment parts. Above MAX_ENCODED the largest databases stay behind (left: their names).
 * Returns { text, parts, digest, left }.
 */
export async function encodeSite(payload) {
  const left = [];
  let text = await pack(payload);
  const bySize = Object.entries(payload.indexedDB).map(([name, db]) => [name, JSON.stringify(db).length]).sort((a, b) => b[1] - a[1]);
  while (text.length > MAX_ENCODED && bySize.length) {
    const [name] = bySize.shift();
    delete payload.indexedDB[name]; left.push(name);
    text = await pack(payload);
  }
  const parts = [];
  for (let i = 0; i < text.length; i += PART) parts.push(text.slice(i, i + PART));
  return { text, parts, digest: await digest(text), left };
}

/** True when this origin holds a save for the game: a key a fresh visit does not write, or a database record. */
async function hasSaveHere(slug, storage, dbNames) {
  for (let i = 0; i < storage.length; i++) { const key = storage.key(i); if (key !== null && groupOf(key) === slug && !fresh(slug, key)) return true; }
  for (const name of dbNames) if (groupOf(name) === slug && recordCount(await readDatabase(name)) > 0) return true;
  return false;
}

/**
 * A short progress note for a game's saved keys, for the choice between two saves: the first night, day, level, turn
 * or round number the save holds (a key such as lantern-night, or a field in a JSON save), else how many items it has.
 * Returns { at: ['night', 6] } or { items: n }.
 */
export function progressOf(entries) {
  for (const [key, value] of entries) {
    const word = /(?:^|[-:_])(night|day|level|turn|round|floor)$/.exec(key)?.[1];
    if (word && /^\d{1,6}$/.test(value ?? '')) return { at: [word, Number(value)] };
  }
  for (const [, value] of entries) {
    const m = /"(night|day|level|turn|round|floor)"\s*:\s*(\d{1,6})\b/.exec(value ?? '');
    if (m) return { at: [m[1], Number(m[2])] };
  }
  return { items: entries.length };
}
const keysOf = (storage, slug) => { const out = []; for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k !== null && groupOf(k) === slug) out.push([k, storage.getItem(k)]); } return out.sort(); };

/** Removes every key and database of a game from this origin (only for a player's own choice of the old save). */
async function clearGroup(slug, storage) {
  for (const [key] of keysOf(storage, slug)) storage.removeItem(key);
  for (const name of await databaseNames()) if (groupOf(name) === slug)
    await new Promise((resolve, reject) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = resolve; r.onerror = () => reject(r.error); r.onblocked = () => reject(new Error(`The save database ${name} is open in another tab.`)); });
}

/**
 * Writes a payload from the old address into this origin under the rules at the top. Returns the report:
 * { brought: [slug], kept: [slug], keptDetail: [{ slug, here, old }], site: n, id: 'moved' | 'same' | 'off' | 'none',
 *   queued: n, left: [db] }. `replace` names games whose save here the player chose to swap for the old address's
 * (the choice on /move/): their keys and databases here are removed first, then the old ones written.
 */
export async function importSite(payload, storage = localStorage, { replace = [] } = {}) {
  if (payload?.format !== FORMAT || !isOld(payload.from) || (payload.mode ?? 'same-browser') !== 'same-browser') throw new Error('not a move payload');
  const report = { brought: [], kept: [], keptDetail: [], replaced: [], site: 0, id: 'none', queued: 0, left: [] };
  const old = payload.localStorage ?? {};
  const groups = new Map();
  const add = (slug, kind, name) => { if (!groups.has(slug)) groups.set(slug, { local: [], dbs: [] }); groups.get(slug)[kind].push(name); };
  for (const key of Object.keys(payload.localStorage ?? {})) { const g = groupOf(key); if (g && g !== 'lab' && g !== 'site') add(g, 'local', key); }
  for (const name of Object.keys(payload.indexedDB ?? {})) { const g = groupOf(name); if (g) add(g === 'site' || g === 'lab' ? `db:${name}` : g, 'dbs', name); }
  const here = await databaseNames();
  for (const [slug, { local, dbs }] of [...groups].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const saved = slug.startsWith('db:') ? recordCount(await readDatabase(slug.slice(3))) > 0 : await hasSaveHere(slug, storage, here);
    if (saved && replace.includes(slug) && !slug.startsWith('db:')) { await clearGroup(slug, storage); report.replaced.push(slug); }
    else if (saved) {
      report.kept.push(slug);
      // Offered as a choice only when the two saves differ (a repeat move finds the same save on both sides).
      const mine = keysOf(storage, slug).filter(([k]) => !fresh(slug, k)), theirs = local.filter(k => !fresh(slug, k)).map(k => [k, payload.localStorage[k]]).sort();
      if (!slug.startsWith('db:') && JSON.stringify(mine) !== JSON.stringify(theirs)) report.keptDetail.push({ slug, here: progressOf(mine), old: progressOf(theirs) });
      continue;
    }
    for (const name of dbs) await writeDatabase(name, payload.indexedDB[name]);
    for (const key of local) storage.setItem(key, payload.localStorage[key]);
    report.brought.push(slug);
  }
  // Site keys: only where this origin has none. The homes' two maps by game (hub:opened, hub:results) are joined
  // instead: a game page writes them (kit/home.js: a finished run, and since 2026-12-15 a started one), so one run played
  // here before the move would otherwise leave every other game's entry behind. This origin's entry for a game wins.
  for (const [key, value] of Object.entries(payload.localStorage ?? {})) {
    if (groupOf(key) !== 'site') continue;
    const here = storage.getItem(key);
    if (here !== null && BY_GAME.includes(key)) {
      try {
        const mine = JSON.parse(here), theirs = JSON.parse(value), map = v => v && typeof v === 'object' && !Array.isArray(v);
        if (map(theirs) && (map(mine) || mine === null)) {
          const joined = { ...theirs, ...(mine ?? {}) };
          if (Object.keys(joined).length !== Object.keys(mine ?? {}).length) { storage.setItem(key, JSON.stringify(joined)); report.site++; }
        }
      } catch { /* an unreadable map on either side: this origin's stays */ }
      continue;
    }
    if (here !== null) continue;
    storage.setItem(key, value); report.site++;
  }
  // Unsent lab records: added to this origin's queue, once each. The old address deletes its copy only after this
  // page confirms the import (kit/move-page.js, the ack step), so a record is neither lost nor sent from both.
  if (old[QUEUE]) {
    let mine = [], theirs = [];
    try { mine = JSON.parse(storage.getItem(QUEUE) ?? '[]'); theirs = JSON.parse(old[QUEUE]); } catch { /* a broken queue is left as it is */ }
    if (Array.isArray(mine) && Array.isArray(theirs)) {
      const seen = new Set(mine.map(r => JSON.stringify(r)));
      const merged = [...mine, ...theirs.filter(r => !seen.has(JSON.stringify(r)))];
      if (merged.length !== mine.length) storage.setItem(QUEUE, JSON.stringify(merged));
      report.queued = merged.length - mine.length;
    }
  }
  // The lab identity: an opt-out on either side wins; otherwise the old browser id, its origin note and its first channel tag.
  if (old[OFF] === '1' || storage.getItem(OFF) === '1') {
    storage.setItem(OFF, '1');
    for (const key of ['hf-lab-player', 'hf-lab-player-from']) storage.removeItem(key);
    if (old['kit:src'] && storage.getItem('kit:src') === null) storage.setItem('kit:src', old['kit:src']);
    report.id = 'off';
  } else if (/^[a-f0-9]{16,64}$/.test(old['hf-lab-player'] ?? '')) {
    report.id = storage.getItem('hf-lab-player') === old['hf-lab-player'] ? 'same' : 'moved';
    for (const key of ID_KEYS) if (old[key] !== undefined) storage.setItem(key, old[key]);
    if (old['hf-lab-player-from'] === undefined) storage.removeItem('hf-lab-player-from');
  }
  return report;
}

/** A landing address on the new origin: a path on this site, never the move page itself, never another host. */
export function safeTarget(to) {
  if (typeof to !== 'string' || !to.startsWith('/') || to.startsWith('//') || to.startsWith('/\\')) return '/';
  let url; try { url = new URL(to, NEW); } catch { return '/'; }
  // The move page itself only as a plain address (the choice comes back to it), never with a fragment or query.
  if (url.pathname === MOVE_PATH && !url.search && !url.hash) return MOVE_PATH;
  if (url.origin !== NEW || url.pathname === '/move' || url.pathname.startsWith(MOVE_PATH)) return '/';
  return url.pathname + url.search + url.hash;
}
