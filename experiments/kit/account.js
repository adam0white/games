// Optional passkey accounts on pocketpicnic.party (games bead lab-72tc; owner, 2026-12-09: "Entirely optional and not
// pushed"). The client for workers/account (/account-api/), the passkey ceremonies and the sync driver. The rule itself
// is in account-sync.js.
//
// Only /you/ and the root page sync. The host move can pause uploads. Guests make no account request.
import { collectSite, progressOf, fresh, lanternSetting, resetKey, WATCH_SCENE_GROUP } from './move.js';
import { readDatabase, decode, writeLocalCopy } from './save-export.js';
import { RECORD, MAX_BODY, SITE, UNITY_FILES, TAKE_WINDOW, readRecord, accountGroup, databaseGroup, splitBundle, realSave, hashGroup, plan, mergeSite, keyHashes, encodeBody, decodeBody, describeGroup, takeMark, databaseMismatch, clubCodes, TOOK, disowned } from './account-sync.js';
import { CLUB_KEY } from './club.js';

export const API = '/account-api/';
/** The one host accounts live on: a passkey belongs to it (its RP ID). */
export const HOST = 'pocketpicnic.party';

// lab-vr4w. Keep the last owner or UNKNOWN across sign-out. A leading ! means the
// player left this browser's data out. A previous client sends whenever RECORD exists, so keep
// it absent while checking a sign-in, waiting for consent or using only the account's copies.
const OWNER = 'hub:acct:owner', SHARED = 'hub:acct:shared';
// The Worker issues 16 hex digits. Reserve a longer hex value for unknown ownership in the same storage format.
const UNKNOWN = '0'.repeat(32);
const validTag = value => typeof value === 'string' && /^[a-f0-9]{8,64}$/.test(value) && value !== UNKNOWN;
const validSession = value => /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);

// Cached /you/ calls readRecord(null) to render a restricted sign-in. Only the guarded
// client opts in, so a cached upload driver still sees a guest when RECORD is absent.
readRecord.restricted = () => {
  try { return typeof window !== 'undefined' && validSession(localStorage.getItem(SHARED)); } catch { return false; }
};
// Sync uses only the supplied storage, without the page's display fallback.
const storedRecord = text => text === null ? null : readRecord(text);
function sessionSnapshot(storage) {
  const raw = storage.getItem(RECORD), shared = storage.getItem(SHARED), marker = storage.getItem(OWNER);
  const current = () => storage.getItem(RECORD) === raw && storage.getItem(SHARED) === shared && storage.getItem(OWNER) === marker;
  const record = validSession(shared) ? { groups: {} } : storedRecord(raw);
  const known = validTag(marker) || (marker?.startsWith('!') && validTag(marker.slice(1)));
  // An old tab can record the cookie's tag even after a refused upload. Only OWNER indicates consent.
  const owner = known ? marker : UNKNOWN;
  return { raw, shared, marker, record, owner, current };
}
export function accountRecord(storage) {
  try { return sessionSnapshot(storage ?? localStorage).record; } catch { return null; }
}
export const signedIn = storage => accountRecord(storage) !== null;

function remember(storage, owner) {
  storage.setItem(OWNER, owner);
  if (storage.getItem(OWNER) !== owner) throw new Error('Cannot remember account');
}
// Upgrade a still-signed-in browser before discarding its last evidence of ownership.
function clearSession(storage) {
  const { marker, owner } = sessionSnapshot(storage);
  if (marker !== owner) remember(storage, owner);
  storage.removeItem(RECORD);
  storage.removeItem(SHARED);
}
function restrict(storage) {
  clearSession(storage);
  const session = crypto.randomUUID();
  storage.setItem(SHARED, session);
  if (storage.getItem(SHARED) !== session) throw new Error('Cannot remember sign-in');
  return session;
}
// A host move can add another player's data even to a signed-in browser. Invalidate outstanding choices
// before each batch of writes. A no-op or device-only import does not change the upload choice.
export function pauseForImport(storage, keys, databases = []) {
  if (!keys.some(accountGroup) && !databases.some(databaseGroup)) return;
  if (!sessionSnapshot(storage).record) return;
  remember(storage, UNKNOWN);
  restrict(storage);
}
function startSession(storage) {
  const { raw, marker, shared } = sessionSnapshot(storage);
  // A take survives some pre-upgrade sign-outs. A reset alone can also come from a guest.
  const first = raw === null && marker === null && shared === null && storage.getItem(TOOK) === null;
  // Persist UNKNOWN before the first GET. Only this ceremony can adopt a guest without asking.
  const session = restrict(storage);
  return runSync({ storage, sendOnly: true, settings: true, cards: true }, first ? session : null);
}
function checkSession(storage, account) {
  if (!validTag(account) || storage.getItem(OWNER) !== account || storage.getItem(SHARED) !== null ||
      storedRecord(storage.getItem(RECORD))?.account !== account) throw new ApiError(409, { error: 'account changed' });
}

/** WebAuthn with discoverable passkeys is there (the page shows nothing else when it is not). */
export const passkeysWork = () => typeof window !== 'undefined' && typeof window.PublicKeyCredential === 'function' && typeof navigator.credentials?.create === 'function';

class ApiError extends Error { constructor(status, body) { super(body?.error || `account server answered ${status}`); this.status = status; this.body = body; } }
async function api(path, { method = 'GET', body, account, fetch = globalThis.fetch.bind(globalThis), keepalive = false } = {}) {
  const init = { method, credentials: 'same-origin', cache: 'no-store' };
  if (method !== 'GET') { init.headers = { 'Content-Type': 'application/json' }; init.body = JSON.stringify(body ?? {}); }
  if (account) (init.headers ??= {})['X-Account-Tag'] = account;
  // keepalive (a send while the page goes away) takes at most 64 KB of bodies in flight; a larger body waits for the next load.
  if (keepalive && (init.body?.length ?? 0) < 60_000) init.keepalive = true;
  const response = await fetch(`${API}${path}`, init);
  let data = null; try { data = await response.json(); } catch { /* an empty or broken answer */ }
  if (account && response.status === 412) throw new ApiError(412, data);
  return { status: response.status, ok: response.ok, data };
}
const must = async (path, opts) => { const r = await api(path, opts); if (!r.ok) throw new ApiError(r.status, r.data); return r.data; };

// ---- Passkeys: the server's JSON options to the browser's buffers and back (base64url). ----
const b64url = buffer => { const bytes = new Uint8Array(buffer); let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''); };
const buf = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)).buffer;
const ids = list => (list ?? []).map(c => ({ ...c, id: buf(c.id) }));
function toJSON(credential) {
  const r = credential.response;
  const response = { clientDataJSON: b64url(r.clientDataJSON) };
  if (r.attestationObject) { response.attestationObject = b64url(r.attestationObject); response.transports = typeof r.getTransports === 'function' ? r.getTransports() : []; }
  if (r.authenticatorData) { response.authenticatorData = b64url(r.authenticatorData); response.signature = b64url(r.signature); if (r.userHandle) response.userHandle = b64url(r.userHandle); }
  return { id: credential.id, rawId: b64url(credential.rawId), type: credential.type, authenticatorAttachment: credential.authenticatorAttachment ?? undefined, clientExtensionResults: credential.getClientExtensionResults?.() ?? {}, response };
}
async function create(options) {
  const publicKey = { ...options, challenge: buf(options.challenge), user: { ...options.user, id: buf(options.user.id) }, excludeCredentials: ids(options.excludeCredentials) };
  return toJSON(await navigator.credentials.create({ publicKey }));
}
async function get(options) {
  return toJSON(await navigator.credentials.get({ publicKey: { ...options, challenge: buf(options.challenge), allowCredentials: ids(options.allowCredentials) } }));
}

/** Makes an account with a new passkey and checks whether this browser's data can sync. */
export async function createAccount({ storage = localStorage } = {}) {
  const { id, options } = await must('register/options', { method: 'POST' });
  await must('register/verify', { method: 'POST', body: { id, response: await create(options) } });
  return startSession(storage);
}
/** Signs in with a passkey this site made (the browser offers them; no name to type). */
export async function signIn({ storage = localStorage } = {}) {
  const { id, options } = await must('signin/options', { method: 'POST' });
  await must('signin/verify', { method: 'POST', body: { id, response: await get(options) } });
  return startSession(storage);
}
// Adding or removing a passkey and deleting the account need this account's passkey within the last five minutes, not
// only the session cookie. The server says so with 428; the page then asks for the passkey (a confirm ceremony) and
// stops there: Safari may allow one WebAuthn call per press of a button, so adding a passkey (a second call, create())
// under the same press could be refused. The player presses the button again to finish (Confirmed).
export class Confirmed extends Error { constructor() { super('Confirmed. Press again to finish.'); this.confirmed = true; } }
async function confirmPasskey() {
  const { id, options } = await must('confirm/options', { method: 'POST' });
  await must('confirm/verify', { method: 'POST', body: { id, response: await get(options) } });
}
async function confirmed(work) {
  try { return await work(); } catch (error) { if (error?.status !== 428) throw error; }
  await confirmPasskey();
  throw new Confirmed();
}
export async function addPasskey() {
  await confirmed(async () => {
    const { id, options } = await must('passkey/options', { method: 'POST' });
    await must('passkey/verify', { method: 'POST', body: { id, response: await create(options) } });
  });
}
/**
 * Removes one passkey (by the reference GET state lists), and the sessions it opened. The server refuses to remove the
 * last one. When it opened this browser's session, this browser is signed out: { signedOut: true }, and the record goes.
 */
export async function removePasskey(ref, { storage = localStorage } = {}) {
  const r = await confirmed(() => must('passkey/remove', { method: 'POST', body: { ref } }));
  if (r?.signedOut) clearSession(storage);
  return { signedOut: !!r?.signedOut };
}
/** Ends the session. This browser's saves stay as they are; only the record that it is signed in goes. */
export async function signOut({ storage = localStorage } = {}) {
  const r = await api('signout', { method: 'POST' });
  if (!r.ok && r.status !== 401) throw new ApiError(r.status, r.data);
  clearSession(storage);
}
/** Deletes the account and every save the server holds for it, at once. This browser's saves stay. */
export async function deleteAccount({ storage = localStorage } = {}) {
  await confirmed(() => must('delete', { method: 'POST' }));
  clearSession(storage);
}
export async function accountState() { return must('state'); }

// ---- Writing one group into this browser. ----

/** Only the keys and databases that belong to `slug` and may come from another device. */
function own(slug, group) {
  return {
    localStorage: Object.fromEntries(Object.entries(group?.localStorage ?? {}).filter(([k, v]) => accountGroup(k) === slug && typeof v === 'string')),
    indexedDB: Object.fromEntries(Object.entries(group?.indexedDB ?? {}).filter(([name, db]) => databaseGroup(name) === slug && db && typeof db === 'object' && db.stores)),
  };
}
async function localDatabases() { return typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).map(d => d.name).filter(n => typeof n === 'string') : []; }
const request = r => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
const finished = tx => new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('The save database write stopped.')); });
const recordCount = db => Object.values(db?.stores ?? {}).reduce((n, st) => n + (st.records?.length ?? 0), 0);

/** This browser's databases of one group now, as collectSite reads them (empty ones left out). */
export async function groupDatabases(slug) {
  const out = {};
  for (const name of await localDatabases()) if (databaseGroup(name) === slug) { const db = await readDatabase(name); if (db && recordCount(db)) out[name] = db; }
  return out;
}

// A database that exists here is replaced in place: every store cleared and refilled in one transaction. Opening it with
// no version cannot be blocked by a game tab holding it, and the transaction is all or nothing. Deleting the database
// would be blocked by such a tab and still happen later, when it closes. A copy whose stores this database lacks
// would need a version change (blocked the same way), so it is refused and this browser's copy stays.
async function replaceDatabase(name, db) {
  const handle = await request(indexedDB.open(name));
  try {
    const stores = [...handle.objectStoreNames];
    if (Object.keys(db?.stores ?? {}).some(st => !stores.includes(st))) throw new Error(`The save database ${name} has another shape here.`);
    if (!stores.length) return;
    const tx = handle.transaction(stores, 'readwrite');
    for (const st of stores) {
      const os = tx.objectStore(st); os.clear();
      for (const [key, value] of db?.stores?.[st]?.records ?? []) os.keyPath === null ? os.put(decode(value), decode(key)) : os.put(decode(value));
    }
    await finished(tx);
  } finally { handle.close(); }
}

/** A copy of a database that cannot be written here (applyGroup): `reason` 'missing' or how the shape differs. */
export class NotWritten extends Error { constructor(reason) { super(`The account's copy of a save database was not written here (${reason}).`); this.reason = reason; } }

/**
 * Writes the account's copy of one group. `replace`: this browser's keys and databases of the group that the copy does
 * not have are removed (a database is emptied), so the game is exactly the account's. Without it only what is missing
 * here is added. Device keys, the record and other groups' keys are never written, whatever the body holds.
 * A database is written only into the same database here, at the same version and with the same stores, key paths and
 * auto-increment: creating it would leave it at the copy's version, and the game's own open at its version could then
 * fail (VersionError). A copy that does not fit throws NotWritten before anything is written: the player opens the game
 * here once, then brings the account's copy in.
 * All or nothing: new keys are written before old ones go, and on any failure this browser's copy of the group (keys and
 * databases, as read before) is put back and the error passed on.
 */
export async function applyGroup(slug, group, storage = localStorage, { replace = true, reset = storage.getItem(resetKey(slug)) } = {}) {
  const want = own(slug, group);
  const keysBefore = groupKeys(storage, slug);
  for (const [key, value] of Object.entries(keysBefore)) {
    const preference = key.replace(/~def$/, '');
    if (lanternSetting(preference) && Object.hasOwn(keysBefore, preference)) want.localStorage[key] = value;
  }
  const names = (await localDatabases()).filter(n => databaseGroup(n) === slug);
  const before = {}; for (const n of names) { const db = await readDatabase(n); if (db) before[n] = db; }
  for (const [name, db] of Object.entries(want.indexedDB)) { const why = databaseMismatch(before[name] ?? null, db); if (why) throw new NotWritten(why); }
  if (storage.getItem(resetKey(slug)) !== reset) throw new ApiError(409, { error: 'conflict' });
  try {
    for (const [k, v] of Object.entries(want.localStorage)) if (replace || storage.getItem(k) === null) storage.setItem(k, v);
    if (replace) for (const k of Object.keys(keysBefore)) if (!(k in want.localStorage)) storage.removeItem(k);
    if (replace) for (const [name, db] of Object.entries(want.indexedDB)) await replaceDatabase(name, db);
    if (replace) for (const name of names) if (!(name in want.indexedDB)) await replaceDatabase(name, { stores: {} });
  } catch (error) {
    try {
      for (const k of Object.keys(groupKeys(storage, slug))) if (!(k in keysBefore)) storage.removeItem(k);
      for (const [k, v] of Object.entries(keysBefore)) if (storage.getItem(k) !== v) storage.setItem(k, v);
    } catch { /* storage refuses even the old values: nothing more can be done here */ }
    for (const name of names) { try { if (before[name]) await replaceDatabase(name, before[name]); } catch { /* as above */ } }
    throw error;
  }
  return want;
}
const groupKeys = (storage, slug) => { const o = {}; for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k !== null && accountGroup(k) === slug) o[k] = storage.getItem(k); } return o; };

const entries = (slug, group) => Object.entries(group?.localStorage ?? {}).filter(([k, v]) => !fresh(slug, k, v) && !lanternSetting(k)).sort(([a], [b]) => (a < b ? -1 : 1));
const summary = (slug, group) => { const p = progressOf(entries(slug, group)); const n = Object.values(group?.indexedDB ?? {}).length; return n && p.items !== undefined ? { items: p.items + n } : p; };

async function localGroups(storage) {
  const bundle = await collectSite(storage, { mode: 'another-device' });
  const groups = splitBundle(bundle);
  const info = {};
  for (const [slug, group] of Object.entries(groups)) {
    // Encoding every game on every pass is wasted work: a group whose JSON is well under the cap cannot pass it, and one
    // twenty times over it (a Unity game's files) is not compressed just to learn that.
    const size = JSON.stringify(group).length;
    const big = size > MAX_BODY * 20 || (size > MAX_BODY * 0.7 && (await encodeBody(group)).length > MAX_BODY);
    info[slug] = { group, ...(await describeGroup(slug, group)), big };
  }
  return { info, unity: UNITY_FILES in bundle.indexedDB };
}
const EMPTY = { localStorage: {}, indexedDB: {} };
export const keptGroups = (record, emptyHash) => Object.fromEntries(Object.entries(record.groups)
  .filter(([, group]) => group.h !== emptyHash).map(([slug, group]) => [slug, { v: group.v, t: group.t ?? null }]));
// The site group's part of the record: a hash per key (the base of its next merge) and its club codes (whether a club
// was left since, account-sync.js clubsNeedChoice).
const siteRecord = (slug, group) => (slug === SITE ? { k: keyHashes(group), cc: clubCodes(group?.localStorage?.[CLUB_KEY]) } : {});
// Tells an open page of the game a take just wrote to reload (kit/took.js), so its old state is not written back. Best
// effort: storage that refuses it changes nothing else.
const announceTake = (storage, slug, now) => { try { storage.setItem(TOOK, JSON.stringify({ slug, at: now })); } catch { /* storage full or blocked */ } };
const hadHere = async (slug, L) => !!L || (await localDatabases()).some(n => databaseGroup(n) === slug);
/** "Use the account's" where the account's copy holds no save and this browser's does: refused, nothing written. */
export class EmptyCopy extends Error { constructor() { super('the account copy is empty'); this.empty = true; } }

// The browser still contains someone else's keys. A later change to just one setting would
// send the whole group again. Keep this path GET-only, including after reload and sign-out.
// Leave copies settings once. Capture them at the click, before even GET state, to preserve later changes.
const sitePreferences = new Set(['kit:lang', 'kit:music', 'kit:name', 'hub:small:sound', 'hub:small:view']);
const preference = (slug, key) => slug === SITE ? sitePreferences.has(key) || key.includes(':set:')
  : slug === WATCH_SCENE_GROUP || /[-:]name$|:set:/.test(key) || lanternSetting(key.replace(/~def$/, ''));
const progressKeys = (slug, keys) => Object.fromEntries(Object.entries(keys).filter(([key]) => !preference(slug, key)));
function preferencesAtChoice(storage) {
  const before = new Map();
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key !== null && preference(accountGroup(key), key)) before.set(key, storage.getItem(key));
  }
  return before;
}
async function readAccountCopies({ storage, opts, server, sendOnly, settings, leave, restore, out, current, ended }) {
  out.groups = Object.fromEntries(Object.entries(server).map(([slug, g]) => [slug, { v: g.v, t: g.at }]));
  if (sendOnly && !settings && !leave) return out;
  for (const slug of Object.keys(server)) {
    if (!leave && (slug === SITE || slug === WATCH_SCENE_GROUP)) continue;
    const reset = storage.getItem(resetKey(slug));
    try {
      const r = await must(`group/${slug}`, opts);
      const group = own(slug, await decodeBody(r.body));
      if (!current()) return { signedIn: false };
      if (storage.getItem(resetKey(slug)) !== reset) continue;
      const setting = key => preference(slug, key);
      if (leave && !reset) {
        const local = groupKeys(storage, slug);
        const preferences = Object.entries(group.localStorage).filter(([key]) => {
          const base = key.replace(/~def$/, '');
          return setting(key) && !(lanternSetting(base) && Object.hasOwn(local, base)) && local[key] === leave.get(key);
        });
        if (preferences.length) writeLocalCopy(storage, Object.entries(local), preferences);
      }
      // Clubs, results and opened history are neither preferences nor a game to offer for restore.
      if (slug === SITE) continue;
      // A name by itself is no reason to offer a replacement that would erase local progress.
      const save = { ...group, localStorage: progressKeys(slug, group.localStorage) };
      if (!realSave(slug, save)) continue;
      const here = { localStorage: progressKeys(slug, groupKeys(storage, slug)), indexedDB: await groupDatabases(slug) };
      const localHash = await hashGroup(slug, here);
      if (await hashGroup(slug, save) === localHash) continue;
      // Only replace the copies the button offered. A new save on either side waits for another press.
      const offered = restore?.[slug];
      if (sendOnly || !offered || offered.version !== r.version || offered.localHash !== localHash || offered.reset !== reset) {
        out.accountOnly.saves[slug] = { version: r.version, localHash, reset };
        out.waiting.push(slug); out.restorable.push(slug);
        continue;
      }
      if (!current()) return { signedIn: false };
      const local = Object.entries(groupKeys(storage, slug)).filter(([key]) => setting(key));
      await applyGroup(slug, { ...save, localStorage: { ...Object.fromEntries(local), ...save.localStorage } }, storage, { reset });
      if (reset && storage.getItem(resetKey(slug)) === reset) storage.removeItem(resetKey(slug));
      announceTake(storage, slug, Date.now());
      out.taken.push(slug);
    } catch (error) {
      if (error?.status === 412) throw error;
      if (error?.status === 401) return ended();
      if (error instanceof NotWritten) (error.reason === 'missing' ? out.openFirst : out.differs).push(slug);
      else out.failed.push(slug);
    }
  }
  return out;
}

/**
 * One sync pass under the rule in account-sync.js. Returns { signedIn: false } for a guest (and makes no request), else
 * { signedIn: true, conflicts: [{ slug, v, here, account, at }], choices, waiting, big, full, sent, taken, failed,
 *   openFirst, differs, unity: bool, groups: { slug: { v, t } }, passkeys, keys }. A 401 means the session ended: the
 * record goes and this browser is a guest.
 * browserChoice: different or unknown ownership. Pass that choice back with pick 'bring'
 * or 'leave'. An accountOnly session makes no uploads unless the player explicitly changes the choice.
 * sendOnly: only send (the root page; /you/ on load). No save is written here. `waiting` names the games whose account
 * copy is newer (Bring them in takes it); `choices` the games where both differ and the player picks (a card each in
 * `conflicts`). To tell a choice from the same content, the account's copy is read; that writes nothing but the record.
 * settings (with sendOnly, on /you/): the site group, which holds settings only, may still be taken or merged.
 * cards: the page draws the cards (/you/), so each stays until the player picks (the record's hold); the root page draws
 * none and its choices are decided again on every pass. A full pass (Bring them in) draws them too.
 * databasesOf(slug): this browser's databases of a group now (tests pass their own).
 */
export function syncAccount(options = {}) { return runSync(options); }

async function runSync(options, first = null) {
  try { return await syncPass(options, { first }); }
  catch (error) { return refreshOnChange(error, options); }
}

// Drop every pending action and choice on 412. Read state once even if the cookie switched back.
function refreshOnChange(error, { storage, fetch, keepalive }) {
  if (error?.status !== 412) throw error;
  return syncPass({ storage, fetch, keepalive }, { stateOnly: true });
}

async function syncPass({ storage, browser, fetch, keepalive = false, sendOnly = false, settings = false, cards = false, now: clock = Date.now, databasesOf = groupDatabases }, { first, stateOnly }) {
  let session;
  try { storage ??= localStorage; session = sessionSnapshot(storage); } catch { return { signedIn: false }; }
  const { record, owner } = session;
  if (!record) return { signedIn: false };
  const ended = () => {
    if (session.current()) clearSession(storage);
    return { signedIn: false, ended: true };
  };
  // A malformed group record is no record: its games are compared, never sent or taken on its word.
  for (const [slug, g] of Object.entries(record.groups)) if (g.bad) delete record.groups[slug];
  const before = browser?.pick === 'leave' ? preferencesAtChoice(storage) : null;
  const st = await api('state', { fetch, keepalive });
  if (st.status === 401) return ended();
  if (!st.ok) throw new ApiError(st.status, st.data);
  if (!session.current()) return { signedIn: false };
  const { account } = st.data;
  if (!validTag(account)) throw new Error('Missing account tag');
  const opts = { fetch, keepalive, account };
  const out = { signedIn: true, conflicts: [], choices: [], waiting: [], restorable: [], big: [], full: [], sent: [], taken: [], failed: [], openFirst: [], differs: [], unity: false, passkeys: st.data.passkeys, keys: st.data.keys ?? [] };
  if (stateOnly) out.interrupted = true;
  const server = Object.fromEntries(st.data.groups.map(g => [g.slug, { v: g.version, at: g.updatedAt }]));
  const adopting = owner !== account && !(first && first === session.shared);
  if (adopting) {
    const shared = !validSession(session.shared) || session.raw !== null ? restrict(storage) : session.shared;
    const pick = browser?.account === account && browser.session === shared ? browser.pick : null;
    if (pick !== 'bring') {
      if (pick === 'leave') {
        remember(storage, '!' + account);
        restrict(storage); // invalidate the other tabs' outstanding choices
      } else if (owner !== '!' + account) return { ...out, browserChoice: { account, session: shared } };
      session = sessionSnapshot(storage);
      out.accountOnly = { account, session: session.shared, saves: {} };
      const restore = pick === 'restore' ? browser.saves : null;
      if (stateOnly) return out;
      return readAccountCopies({ storage, opts, server, sendOnly, settings, leave: pick === 'leave' ? before : null, restore, out, current: session.current, ended });
    }
  }
  if (stateOnly) return out;
  // A failed Bring must not let the next automatic pass run an ordinary first merge.
  // Keep the choice current and the upload record absent until Bring finishes.
  const active = () => {
    if (!adopting) return checkSession(storage, account);
    if (!session.current()) throw new ApiError(409, { error: 'account changed' });
  };
  if (adopting) {
    sendOnly = true;
    settings = true;
  } else {
    if (session.marker !== account) remember(storage, account);
    if (record.account !== account) {
      if (record.account) { record.groups = {}; delete record.checked; delete record.real; }
      record.account = account;
      storage.setItem(RECORD, JSON.stringify(record));
    }
    if (session.shared !== null) storage.removeItem(SHARED);
    session = sessionSnapshot(storage);
  }
  // The reset marks before this pass reads the saves. A mark that is not here was made after, so what was read is old.
  const resets = {}, marks = resetKey('');
  for (let i = 0; i < storage.length; i++) { const key = storage.key(i); if (key?.startsWith(marks)) resets[key.slice(marks.length)] = storage.getItem(key); }
  const resetOf = slug => resets[slug] ?? null;
  const { info: local, unity } = await localGroups(storage);
  out.unity = unity;
  const now = clock();
  // Groups of the account this browser holds nothing of, under 'misc-' (where keys the client stopped sending were
  // filed): each is read once per version, and one whose keys the client no longer sends is deleted from the account
  // and leaves this pass. Before plan, so it is never "waiting". A failure is tried again on the next pass.
  const checked = {}, inspected = {};
  for (const slug of Object.keys(server)) {
    if (!slug.startsWith('misc-') || local[slug]) continue;
    if (record.checked?.[slug] === server[slug].v) { checked[slug] = server[slug].v; continue; }
    try {
      const r = await api(`group/${slug}`, opts);
      if (!r.ok) continue;
      const body = await decodeBody(r.data.body);
      if (!disowned(slug, body)) {
        checked[slug] = r.data.version;
        inspected[slug] = { v: r.data.version, group: own(slug, body) };
        continue;
      }
      active();
      const d = await api(`group/${slug}`, { ...opts, method: 'DELETE' });
      if (d.status === 401) return ended();
      if (d.ok) { delete server[slug]; delete record.groups[slug]; }
    } catch (error) {
      if (error?.status === 412) throw error;
      // A body that does not decode, or no network: kept, and read again next pass.
    }
  }
  if (Object.keys(checked).length) record.checked = checked; else delete record.checked;
  const emptyHash = await hashGroup(SITE, EMPTY);
  const actions = plan({ record, local, server, emptyHash, now });
  // What both sides hold after this pass. The site group also keeps a hash per key, the base of its next merge. A take
  // marks the group (account-sync.js takeMark); the mark stays through sends within TAKE_WINDOW and through adopting the
  // same content, and goes with the first send after the window.
  const keep = (slug, v, h, group, { mark = null, sent = false } = {}) => {
    const R = record.groups[slug];
    const carried = mark ?? (R?.p !== undefined && !(sent && now - R.w >= TAKE_WINDOW) ? Object.fromEntries(['p', 'w', 'pk', 'tk', 'pg', 'tp', 'had'].filter(f => f in R).map(f => [f, R[f]])) : null);
    record.groups[slug] = { v, h, t: now, ...siteRecord(slug, group), ...(carried ?? {}) };
  };
  const fetchBody = async slug => {
    if (inspected[slug]) return inspected[slug];
    const r = await api(`group/${slug}`, opts);
    if (!r.ok) throw new ApiError(r.status, r.data);
    return { v: r.data.version, group: own(slug, await decodeBody(r.data.body)) };
  };
  const send = async (slug, group, base, h) => {
    const body = await encodeBody(group);
    const reset = storage.getItem(resetKey(slug));
    if (reset !== resetOf(slug) || (base && reset !== null)) return;
    active();
    const r = await api(`group/${slug}`, { ...opts, method: 'PUT', body: { base, body } });
    if (r.ok) {
      if (reset && storage.getItem(resetKey(slug)) === reset) storage.removeItem(resetKey(slug));
      // Adding a missing preference to a game with a pending save choice does not settle that choice.
      if (h) keep(slug, r.data.version, h, group, { sent: true });
      out.sent.push(slug);
      return r.data.version;
    }
    // No room in the account (too many groups, its total size) or on the site. Named on /you/ as not kept.
    else if ((r.status === 409 && r.data?.error === 'too many groups') || (r.status === 413 && (r.data?.error === 'account full' || r.data?.error === 'site full'))) out.full.push(slug);
    else if (r.status === 413) out.big.push(slug);
    // 409: someone wrote first. Nothing is recorded, so the next pass sees "the server changed" and compares.
    else if (adopting || r.status !== 409) throw new ApiError(r.status, r.data);
  };
  // This browser's copy of one group now: a game open in another tab may have written (keys or databases) since the
  // pass read them; then nothing is written over it and the next pass decides again.
  const unchanged = async (slug, L) => (await hashGroup(slug, { localStorage: groupKeys(storage, slug), indexedDB: await databasesOf(slug) })) === (L?.h ?? await hashGroup(slug, EMPTY));
  // A choice for the player: a card on /you/ and, where a card is drawn, a hold that stays until the pick.
  const conflict = (slug, L, group, v) => {
    out.choices.push(slug);
    out.conflicts.push({ tag: account, slug, v, here: summary(slug, L?.group), account: summary(slug, group), at: server[slug].at,
      ...(!realSave(slug, group) ? { accountEmpty: true } : {}),
      ...(resetOf(slug) ? { reset: resetOf(slug), localHash: L?.h } : {}) });
    if ((cards || !sendOnly) && record.groups[slug]) record.groups[slug].hold = true;
  };
  const offer = (slug, L, version) => {
    out.waiting.push(slug);
    if (!L?.real && (resetOf(slug) || record.groups[slug]?.v === version)) out.restorable.push(slug);
  };
  // Restricted Bring only. The account wins at the key level, even for clubs and history.
  // Game progress stays separate so Bring them in and the conflict cards still control replacement.
  const bring = async (slug, L) => {
    const { v, group } = await fetchBody(slug);
    const here = L?.group ?? EMPTY;
    const progress = copy => ({ ...copy, localStorage: progressKeys(slug, copy.localStorage) });
    const saved = slug !== SITE && realSave(slug, progress(group));
    const settingsOf = copy => Object.entries(copy.localStorage).filter(([key]) => slug === SITE || preference(slug, key));
    const additions = saved ? Object.fromEntries(settingsOf(here)) : here.localStorage;
    const combined = {
      localStorage: { ...additions, ...group.localStorage },
      indexedDB: saved ? group.indexedDB : here.indexedDB,
    };
    active();
    if (storage.getItem(resetKey(slug)) !== null) return;
    // A name alone can count as a save. Leave new such keys with the offered game until restore.
    const waiting = saved && !L?.real;
    const incoming = settingsOf(group).filter(([key, value]) => !waiting || !realSave(slug, { localStorage: { [key]: value } }));
    if (incoming.length) writeLocalCopy(storage, Object.entries(here.localStorage), incoming);

    const differs = saved && await hashGroup(slug, progress(here)) !== await hashGroup(slug, progress(group));
    const h = await hashGroup(slug, combined);
    let version = v;
    if (h !== await hashGroup(slug, group)) version = await send(slug, combined, v, differs ? null : h) ?? v;
    else if (!differs) keep(slug, v, h, combined);
    if (waiting) offer(slug, L, version);
    else if (differs) conflict(slug, L, combined, version);
  };
  for (const [slug, planned] of Object.entries(actions).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const L = local[slug], R = record.groups[slug], reset = resetOf(slug);
    // A reset asks before this browser's new save replaces the account's. With no copy there, it is a first upload.
    const action = reset && server[slug] && L?.real && planned !== 'big' ? 'ask' : planned;
    const justSend = sendOnly && !(settings && (slug === SITE || slug === WATCH_SCENE_GROUP));
    if (action === 'take' && slug === WATCH_SCENE_GROUP && (justSend || reset)) continue;
    if (action === 'take' && justSend) {
      if (keepalive || slug === SITE) continue;
      // Legacy misc groups with nothing here were inspected above or on an earlier pass.
      if (slug.startsWith('misc-') && !L && !inspected[slug]) {
        if (checked[slug] === server[slug].v) offer(slug, L, server[slug].v);
        continue;
      }
    } else if (action === 'merge' && justSend) {
      continue;
    }
    try {
      if (adopting && server[slug] && !reset && action !== 'big') {
        await bring(slug, L);
      } else if (action === 'none') {
        if (R && server[slug] && R.h !== emptyHash) R.t ??= now;
        if (R) delete R.hold;
      }
      else if (action === 'big') out.big.push(slug);
      else if (action === 'send') await send(slug, L.group, server[slug]?.v ?? 0, L.h);
      else if (action === 'take') {
        // Already read and found to be a real save: it waits, with no second read of the same version.
        if (justSend && record.real?.[slug] === server[slug].v) { offer(slug, L, server[slug].v); continue; }
        const { v, group } = await fetchBody(slug);
        if (!realSave(slug, group)) {
          // A previously synced save vanished on the account: keep the local save and leave the existing choice.
          if (L?.real) conflict(slug, L, group, v);
          else if (slug !== SITE) record.groups[slug] = { v, h: emptyHash };
          continue;
        }
        if (justSend) { (record.real ??= {})[slug] = v; offer(slug, L, v); continue; }
        if (!(await unchanged(slug, L)) || storage.getItem(resetKey(slug)) !== reset) continue;
        active();
        let applied;
        try { applied = await applyGroup(slug, group, storage, { reset }); } catch (error) { if (!(error instanceof NotWritten)) throw error; (error.reason === 'missing' ? out.openFirst : out.differs).push(slug); continue; }
        const taken = await describeGroup(slug, applied);
        keep(slug, v, taken.h, applied, { mark: takeMark(L ?? await describeGroup(slug, EMPTY), taken, now, await hadHere(slug, L)) }); out.taken.push(slug);
        if (slug !== SITE) {
          if (reset && storage.getItem(resetKey(slug)) === reset) storage.removeItem(resetKey(slug));
          announceTake(storage, slug, now);
        }
      } else {
        const { v, group } = await fetchBody(slug);
        const h = await hashGroup(slug, group);
        if (h === L.h) keep(slug, v, h, group);
        // After a take a change here may be an open tab's old state: never sent without the player.
        else if (action === 'ask') conflict(slug, L, group, v);
        // The server still holds what this device last synced: only this device changed (a 409 for a version bump).
        else if (R && h === R.h) await send(slug, L.group, v, L.h);
        else if (slug !== SITE && !realSave(slug, group)) { if (await unchanged(slug, L)) await send(slug, L.group, v, L.h); }
        else if (action === 'merge') {
          if (!(await unchanged(slug, L))) continue;
          const result = mergeSite(L.group, group, R?.k ?? null, { clubsBase: R?.cc ?? null });
          const merged = own(slug, result);
          active();
          await applyGroup(slug, merged, storage);
          // Friends' clubs the merge would drop or bring back: the other settings came in, this device's clubs stay, and
          // nothing is sent until the player picks on /you/. The record is not moved on, so each pass asks again.
          if (result.clubChoice) { out.choices.push(slug); out.conflicts.push({ tag: account, slug, kind: 'clubs', v, here: result.clubChoice.here, account: result.clubChoice.account, at: server[slug].at }); continue; }
          await send(slug, merged, v, await hashGroup(slug, merged));
        } else conflict(slug, L, group, v);
      }
    } catch (error) {
      if (error?.status === 412) throw error;
      if (error?.status === 401) return ended();
      if (adopting) throw error;
      out.failed.push(slug);
    }
  }
  // Groups the server no longer has and this device has no save for are forgotten.
  for (const slug of Object.keys(record.groups)) if (!server[slug] && !out.sent.includes(slug) && !local[slug]?.real) delete record.groups[slug];
  for (const slug of Object.keys(record.real ?? {})) {
    if (record.real[slug] !== server[slug]?.v || (record.groups[slug]?.v === server[slug].v && !out.waiting.includes(slug))) delete record.real[slug];
  }
  active();
  record.at = now;
  if (adopting) {
    record.account = account;
    remember(storage, account);
  }
  storage.setItem(RECORD, JSON.stringify(record));
  if (adopting) storage.removeItem(SHARED);
  out.groups = keptGroups(record, emptyHash);
  return out;
}

/**
 * Settles one conflict: 'keep' sends this browser's copy over the account's; 'use' replaces this browser's with it
 * (refused when the account's copy holds no save and this browser's does). version: the account's version the card
 * was drawn from; when the account has moved on since, nothing is written and a 409 says to draw the card again.
 */
export async function resolveConflict(slug, pick, { storage = localStorage, fetch, now: clock = Date.now, version, choice } = {}) {
  const record = storedRecord(storage.getItem(RECORD));
  if (!record) throw new Error('signed out');
  const active = () => checkSession(storage, record.account);
  active();
  if (choice?.tag && choice.tag !== record.account) throw new ApiError(409, { error: 'account changed' });
  const opts = { fetch, account: record.account };
  const r = await api(`group/${slug}`, opts);
  if (!r.ok) throw new ApiError(r.status, r.data);
  if (Number.isInteger(version) && r.data.version !== version) throw new ApiError(409, { error: 'conflict', version: r.data.version });
  const now = clock(), reset = storage.getItem(resetKey(slug));
  const here = splitBundle(await collectSite(storage, { mode: 'another-device' }))[slug] ?? EMPTY;
  if (choice && ((choice.reset ?? null) !== reset || (choice.localHash && choice.localHash !== await hashGroup(slug, here)))) {
    throw new ApiError(409, { error: 'conflict', version: r.data.version });
  }
  const site = group => siteRecord(slug, group);
  if (slug === SITE) {
    // The friends' clubs card: the other settings merge as on every pass; the clubs are the side the player picked.
    if (pick !== 'keep' && pick !== 'use') throw new Error(`unknown pick ${pick}`);
    const R = record.groups[SITE];
    const merged = own(SITE, mergeSite(here, own(SITE, await decodeBody(r.data.body)), R?.k ?? null, { clubsBase: R?.cc ?? null, clubs: pick === 'keep' ? 'here' : 'account' }));
    active();
    await applyGroup(SITE, merged, storage);
    const body = await encodeBody(merged);
    active();
    const put = await api(`group/${SITE}`, { ...opts, method: 'PUT', body: { base: r.data.version, body } });
    if (!put.ok) throw new ApiError(put.status, put.data);
    record.groups[SITE] = { v: put.data.version, h: await hashGroup(SITE, merged), t: now, ...site(merged) };
  } else if (pick === 'use') {
    const group = own(slug, await decodeBody(r.data.body));
    if (!realSave(slug, group)) throw new EmptyCopy();
    active();
    const applied = await describeGroup(slug, await applyGroup(slug, group, storage, { reset }));
    record.groups[slug] = { v: r.data.version, h: applied.h, t: now, ...site(group), ...takeMark(await describeGroup(slug, here), applied, now, await hadHere(slug, Object.keys(here.localStorage).length || Object.keys(here.indexedDB).length ? here : null)) };
    announceTake(storage, slug, now);
  } else if (pick === 'keep') {
    // Over the version the card showed (the server answers 409 if another device wrote since).
    if (!realSave(slug, here)) throw new ApiError(409, { error: 'conflict', version: r.data.version });
    const body = await encodeBody(here);
    if (storage.getItem(resetKey(slug)) !== reset) throw new ApiError(409, { error: 'conflict' });
    active();
    const put = await api(`group/${slug}`, { ...opts, method: 'PUT', body: { base: Number.isInteger(version) ? version : r.data.version, body } });
    if (!put.ok) throw new ApiError(put.status, put.data);
    record.groups[slug] = { v: put.data.version, h: await hashGroup(slug, here), t: now, ...site(here) };
  } else throw new Error(`unknown pick ${pick}`);
  active();
  if (reset && storage.getItem(resetKey(slug)) === reset) storage.removeItem(resetKey(slug));
  storage.setItem(RECORD, JSON.stringify(record));
}
/**
 * A pick on /you/: settles that one game, then a pass that only sends (settings included) and draws the cards again.
 * It never takes another game's newer copy; that waits for Bring them in.
 */
export async function settleConflict(slug, pick, version, { storage = localStorage, fetch, now, choice } = {}) {
  try { await resolveConflict(slug, pick, { storage, fetch, now, version, choice }); }
  catch (error) { return refreshOnChange(error, { storage, fetch }); }
  return syncAccount({ storage, fetch, now, sendOnly: true, settings: true, cards: true });
}

export { SITE };
