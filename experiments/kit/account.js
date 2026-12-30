// Optional passkey accounts on pocketpicnic.party (games bead lab-72tc; owner, 2026-12-09: "Entirely optional and not
// pushed"). The client for workers/account (/account-api/), the passkey ceremonies and the sync driver. The rule itself
// is in account-sync.js.
//
// A guest never loads this file's network side: everything here starts from RECORD (hub:acct), which only a sign-up or
// sign-in writes. The session cookie is HttpOnly, so the page cannot read it; RECORD is the page's only sign that this
// browser is signed in. Only /you/ and the root page run sync. Exile also uses the account turn for an explicit copy.
import { collectSite, progressOf, fresh, lanternSetting, resetKey, WATCH_SCENE_GROUP } from './move.js';
import { readDatabase, decode, inTurn } from './save-export.js';
import { RECORD, TURN, MAX_BODY, SITE, UNITY_FILES, TAKE_WINDOW, readRecord, accountGroup, databaseGroup, splitBundle, realSave, hashGroup, plan, mergeSite, keyHashes, encodeBody, decodeBody, describeGroup, takeMark, databaseMismatch, clubCodes, TOOK, disowned } from './account-sync.js';
import { CLUB_KEY } from './club.js';

export const API = '/account-api/';
/** The one host accounts live on: a passkey belongs to it (its RP ID). */
export const HOST = 'pocketpicnic.party';

export const signedIn = (storage = localStorage) => readRecord(storage.getItem(RECORD)) !== null;
/** WebAuthn with discoverable passkeys is there (the page shows nothing else when it is not). */
export const passkeysWork = () => typeof window !== 'undefined' && typeof window.PublicKeyCredential === 'function' && typeof navigator.credentials?.create === 'function';

class ApiError extends Error { constructor(status, body) { super(body?.error || `account server answered ${status}`); this.status = status; this.body = body; } }
async function api(path, { method = 'GET', body, fetch = globalThis.fetch.bind(globalThis), keepalive = false, signal } = {}) {
  const init = { method, credentials: 'same-origin', cache: 'no-store', ...(signal ? { signal } : {}) };
  if (method !== 'GET') { init.headers = { 'Content-Type': 'application/json' }; init.body = JSON.stringify(body ?? {}); }
  // keepalive (a send while the page goes away) takes at most 64 KB of bodies in flight; a larger body waits for the next load.
  if (keepalive && (init.body?.length ?? 0) < 60_000) init.keepalive = true;
  const response = await fetch(`${API}${path}`, init);
  let data = null; try { data = await response.json(); } catch { /* an empty or broken answer */ }
  return { status: response.status, ok: response.ok, data };
}
const must = async (path, opts) => { const r = await api(path, opts); if (!r.ok) throw new ApiError(r.status, r.data); return r.data; };

// ---- One tab at a time. ----
// Everything that reads and then writes the record, or changes the session, is one turn (a Web Lock), so a sign-in or a
// sign-out never lands in the middle of another tab's pass and no pass writes back an older record. Never ask for a turn
// inside a turn (it would wait for itself) or while holding inTurn's lock (save-export.js); a turn may take that one.
// A turn writes its id and a step count to TURN, again before every request and every write. A waiter that sees no new
// step for TURN_SILENCE (a tab the phone suspended while it held the lock, a request that hangs) takes the lock over.
// The old holder, when it goes on, finds another id there and stops (Superseded): it asks and writes nothing more. The
// browser also tells it that its lock is gone, which holds when storage is too full to keep an id.
// Without Web Locks nobody waits, and the last turn to start is the one that goes on.
const TURN_POLL = 1000, TURN_SILENCE = 30;
/** Another tab took over this tab's turn: nothing more was asked or written here. */
export class Superseded extends Error { constructor() { super('Another tab went on with the account.'); this.superseded = true; } }
const pageLocks = storage => { try { return typeof window !== 'undefined' && storage === window.localStorage ? globalThis.navigator?.locks ?? null : null; } catch { return null; } };
// WebKit can deliver the next tab's Web Lock before the last tab's storage updates. A late removal of
// TURN erases the new mark. A late record can also undo a take. Give the storage process a round trip
// at both ends of the lock. This reduces the race in WebKit. The turn checks below still apply.
async function storageRoundTrip() {
  let timer;
  try {
    await Promise.race([navigator.storage.estimate(), new Promise(resolve => { timer = setTimeout(resolve, 250); })]);
  } catch { /* unavailable in some browsers */ }
  finally { clearTimeout(timer); }
}
/** work(step): step() throws Superseded when the turn was taken over, else marks a step. Resolves as work does. */
export function turn(storage, work, { locks = pageLocks(storage), poll = TURN_POLL, silence = TURN_SILENCE, signal } = {}) {
  if (signal?.aborted) return Promise.reject(signal.reason);
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  let n = 0, value = null, lost = false;
  // Full storage must not stop a sign-out: with no id written, an empty TURN is this turn's.
  const mark = () => { const next = `${id} ${++n}`; try { storage.setItem(TURN, next); value = next; } catch { if (n === 1) { storage.removeItem(TURN); value = null; } } };
  const step = () => { if (lost || (n && storage.getItem(TURN) !== value)) throw new Superseded(); mark(); };
  const inPage = !!locks && locks === pageLocks(storage);
  const run = async () => {
    if (inPage) await storageRoundTrip();
    if (signal?.aborted) throw signal.reason;
    step();
    try { return await work(step); }
    finally {
      if (value !== null && storage.getItem(TURN) === value) storage.removeItem(TURN);
      if (inPage) await storageRoundTrip();
    }
  };
  if (typeof locks?.request !== 'function') return run();
  return new Promise((resolve, reject) => {
    const waiting = new AbortController();
    let started = false, seen = storage.getItem(TURN), quiet = 0;
    // A request of ours ended by itself: a started turn was taken over (its caller hears of it at the next step), or
    // the turn went to another tab before it began here.
    // Cancellation only withdraws a waiter. Once work starts, it owns its requests and writes.
    const cancel = () => { clearInterval(timer); waiting.abort(); reject(signal.reason); };
    const doneWaiting = () => { clearInterval(timer); signal?.removeEventListener('abort', cancel); };
    const gone = error => { if (started) lost = true; else { doneWaiting(); reject(error?.name === 'AbortError' ? new Superseded() : error); } };
    const go = () => {
      if (started || signal?.aborted) return undefined;
      started = true; doneWaiting();
      const done = run(); done.then(resolve, reject);
      return done.catch(() => {});
    };
    // Counted in looks, not in time: a waiter that was asleep itself must see the silence, not the clock.
    const timer = setInterval(() => {
      const now = storage.getItem(TURN);
      if (now !== seen) { seen = now; quiet = 0; return; }
      if (++quiet < silence || started) return;
      clearInterval(timer); waiting.abort();
      locks.request(TURN, { steal: true }, go).catch(gone);
    }, poll);
    signal?.addEventListener('abort', cancel, { once: true });
    locks.request(TURN, { signal: waiting.signal }, go).catch(error => { if (!waiting.signal.aborted) gone(error); });
  });
}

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

/** Makes an account with a new passkey and keeps this browser's saves in it. */
export async function createAccount({ storage = localStorage, turns } = {}) {
  const { id, options } = await must('register/options', { method: 'POST' });
  const response = await create(options);
  return turn(storage, async step => {
    await must('register/verify', { method: 'POST', body: { id, response } });
    // The session is on from here. A turn taken over meanwhile still leaves a record, or the page would show a guest.
    let ours = true; try { step(); } catch { ours = false; }
    if (ours || storage.getItem(RECORD) === null) storage.setItem(RECORD, JSON.stringify({ groups: {} }));
    // Only sends: nothing of the account's is written here until the player brings it in on /you/.
    return syncPass(step, { storage, sendOnly: true, settings: true, cards: true });
  }, turns);
}
/** Signs in with a passkey this site made (the browser offers them; no name to type). */
export async function signIn({ storage = localStorage, turns } = {}) {
  const { id, options } = await must('signin/options', { method: 'POST' });
  const response = await get(options);
  return turn(storage, async step => {
    await must('signin/verify', { method: 'POST', body: { id, response } });
    // A record from another account would match versions by chance; the account tag in syncPass guards that. A record
    // that is here stays as it is; none is written even when the turn was taken over, for the session is on.
    if (storage.getItem(RECORD) === null) storage.setItem(RECORD, JSON.stringify({ groups: {} }));
    return syncPass(step, { storage, sendOnly: true, settings: true, cards: true });
  }, turns);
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
 * One turn that ends this browser's session: `request` asks the server, `forget` drops what this browser keeps of it.
 * When the turn was taken over while the server answered, the session has ended all the same, so it is not an error.
 * A new turn then looks: with no session forget(); with one, another tab has signed in since and the record is its own.
 */
async function leaving(storage, turns, request, forget, ended = () => true) {
  let done = null;
  try {
    return await turn(storage, async step => { const result = await request(); done = { result }; if (ended(result)) { step(); forget(); } return result; }, turns);
  } catch (error) { if (!done || !(error instanceof Superseded)) throw error; }
  try { await turn(storage, async step => { const st = await api('state'); step(); if (st.status === 401) forget(); }, turns); } catch { /* no answer: the next pass gets its 401 */ }
  return done.result;
}
/**
 * Removes one passkey (by the reference GET state lists), and the sessions it opened. The server refuses to remove the
 * last one. When it opened this browser's session, this browser is signed out: { signedOut: true }, and the record goes.
 */
export async function removePasskey(ref, { storage = localStorage, turns } = {}) {
  return confirmed(() => leaving(storage, turns, async () => {
    const r = await must('passkey/remove', { method: 'POST', body: { ref } });
    return { signedOut: !!r?.signedOut };
  }, () => storage.removeItem(RECORD), r => r.signedOut));
}
/** Ends the session and forgets the shared nickname on this browser. Game saves stay. */
export async function signOut({ storage = localStorage, turns } = {}) {
  await leaving(storage, turns, async () => {
    const r = await api('signout', { method: 'POST' });
    if (!r.ok && r.status !== 401) throw new ApiError(r.status, r.data);
  }, () => {
    storage.removeItem(RECORD);
    try { storage.removeItem('kit:name'); storage.removeItem('kit-room:typed-name'); } catch { /* the session has ended; the name stays if storage refuses */ }
  });
}
/** Deletes the account and every save the server holds for it, at once. This browser's saves stay. */
export async function deleteAccount({ storage = localStorage, turns } = {}) {
  await confirmed(() => leaving(storage, turns, () => must('delete', { method: 'POST' }), () => storage.removeItem(RECORD)));
}
export async function accountState() { return must('state'); }
/**
 * Asks the server to refuse uploads of these games built before now: it moves each game's version on and keeps the save,
 * so an upload already on its way no longer matches (409). A reset (you/local-saves.js) calls it after its marks are set
 * and before it clears. Best effort: signed out, offline, too slow or an older Worker (404), the reset goes on without it.
 */
export async function refuseEarlierUploads(slugs, { storage = localStorage, fetch } = {}) {
  if (!signedIn(storage)) return false;
  try { return (await api('reset', { method: 'POST', body: { slugs }, fetch, signal: AbortSignal.timeout(3000) })).ok; } catch { return false; }
}
/**
 * A reset is one turn of the account, so no pass of another tab runs between its marks and its clearing: a first upload
 * answered after the clearing took the mark away, and the next save replaced the account's copy unasked (lab-3ikz).
 * work(step) calls step() before each game it clears: when another tab took the turn over meanwhile, that throws
 * Superseded and the reset stops there. A guest has nothing to wait for.
 */
export function resetInTurn(work, { storage = localStorage, turns } = {}) { return signedIn(storage) ? turn(storage, work, turns) : work(() => {}); }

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
// still() is read inside the transaction, before anything is cleared. A reset sets its mark before its own transaction
// and compares the records in it, and the browser runs the two in turn, in any tabs: either this sees the mark and
// writes nothing, or the reset sees other records and clears nothing.
async function replaceDatabase(name, db, still = () => true) {
  const handle = await request(indexedDB.open(name));
  try {
    const stores = [...handle.objectStoreNames];
    if (Object.keys(db?.stores ?? {}).some(st => !stores.includes(st))) throw new Error(`The save database ${name} has another shape here.`);
    if (!stores.length) return;
    const rows = stores.map(st => (db?.stores?.[st]?.records ?? []).map(([key, value]) => [decode(key), decode(value)]));
    const tx = handle.transaction(stores, 'readwrite'), written = finished(tx);
    let stopped = null;
    tx.objectStore(stores[0]).count().onsuccess = () => {
      try {
        if (!still()) throw new ApiError(409, { error: 'conflict' });
        stores.forEach((st, i) => {
          const os = tx.objectStore(st); os.clear();
          for (const [key, value] of rows[i]) os.keyPath === null ? os.put(value, key) : os.put(value);
        });
      } catch (error) { stopped = error; tx.abort(); }
    };
    try { await written; } catch (error) { throw stopped ?? error; }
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
 * databases, as read before) is put back and the error passed on. The exception is a reset of the game that began since
 * `reset` was read and has cleared the keys: they stay cleared.
 * `same()` says whether the save here is still the one the caller decided on. It is asked once the turn has come (the
 * wait may be seconds, and a game may save meanwhile): if not, a 409 and nothing is written.
 * `ready(want)` is given what will be written and resolves to a function called right before the first write, with no
 * wait between: what must be on record before the save changes goes there. When it throws, nothing is written.
 * `step()` (turn) is asked before the first write, in each database's transaction and before anything is put back: a tab
 * that lost its turn half-way stops there, and the record's `pend` leaves the rest to the next pass.
 */
export function applyGroup(slug, group, storage = localStorage, { replace = true, reset = storage.getItem(resetKey(slug)), same = async () => true, ready = async () => () => {}, step = () => {} } = {}) {
  return inTurn(() => writeGroup(slug, group, storage, { replace, reset, same, ready, step }));
}
async function writeGroup(slug, group, storage, { replace, reset, same, ready, step }) {
  const still = () => storage.getItem(resetKey(slug)) === reset;
  const want = own(slug, group);
  const keysBefore = groupKeys(storage, slug), had = canonicalKeys(storage, slug);
  for (const [key, value] of Object.entries(keysBefore)) {
    const preference = key.replace(/~def$/, '');
    if (lanternSetting(preference) && Object.hasOwn(keysBefore, preference)) want.localStorage[key] = value;
  }
  const names = (await localDatabases()).filter(n => databaseGroup(n) === slug);
  const before = {}; for (const n of names) { const db = await readDatabase(n); if (db) before[n] = db; }
  for (const [name, db] of Object.entries(want.indexedDB)) { const why = databaseMismatch(before[name] ?? null, db); if (why) throw new NotWritten(why); }
  const commit = await ready(want);
  // had: a key written since keysBefore was read, up to this line, counts too. The first write follows with no wait.
  if (!(await same()) || !still() || canonicalKeys(storage, slug) !== had) throw new ApiError(409, { error: 'conflict' });
  step();
  commit();
  const written = [];
  let left = null;
  try {
    for (const [k, v] of Object.entries(want.localStorage)) if (replace || storage.getItem(k) === null) storage.setItem(k, v);
    if (replace) for (const k of Object.keys(keysBefore)) if (!(k in want.localStorage)) storage.removeItem(k);
    left = canonicalKeys(storage, slug);
    if (replace) for (const name of new Set([...Object.keys(want.indexedDB), ...names])) { await replaceDatabase(name, want.indexedDB[name] ?? { stores: {} }, () => { step(); return still(); }); written.push(name); }
  } catch (error) {
    step();
    // Keys no longer as left here, with a new reset mark: the reset cleared them. A mark alone is a reset still waiting
    // its turn; it compares the save again before it clears anything.
    if (!still() && left !== null && canonicalKeys(storage, slug) !== left) throw error;
    try {
      for (const k of Object.keys(groupKeys(storage, slug))) if (!(k in keysBefore)) storage.removeItem(k);
      for (const [k, v] of Object.entries(keysBefore)) if (storage.getItem(k) !== v) storage.setItem(k, v);
    } catch { /* storage refuses even the old values: nothing more can be done here */ }
    for (const name of written) { try { if (before[name]) await replaceDatabase(name, before[name]); } catch { /* as above */ } }
    throw error;
  }
  return want;
}
const groupKeys = (storage, slug) => { const o = {}; for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k !== null && accountGroup(k) === slug) o[k] = storage.getItem(k); } return o; };
const canonicalKeys = (storage, slug) => JSON.stringify(Object.entries(groupKeys(storage, slug)).sort());
const hashNow = async (storage, slug, databasesOf = groupDatabases) => hashGroup(slug, { localStorage: groupKeys(storage, slug), indexedDB: await databasesOf(slug) });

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
// v 0: an upload or a take that has not finished yet, so nothing is known to be kept.
export const keptGroups = (record, emptyHash) => Object.fromEntries(Object.entries(record.groups)
  .filter(([, group]) => group.v > 0 && group.h !== emptyHash).map(([slug, group]) => [slug, { v: group.v, t: group.t ?? null }]));
// The site group's part of the record: a hash per key (the base of its next merge) and its club codes (whether a club
// was left since, account-sync.js clubsNeedChoice).
const siteRecord = (slug, group) => (slug === SITE ? { k: keyHashes(group), cc: clubCodes(group?.localStorage?.[CLUB_KEY]) } : {});
const TAKE_FIELDS = ['p', 'w', 'pk', 'tk', 'pg', 'tp', 'had'];
// The record of a group while a take is being written: what will be here once it is, the take's marker, and `pend`. A
// pass that stops between the save and the record (the tab closes, the turn is taken over) leaves this. The next pass
// finds that content here and finishes the take, or finds something else and asks the player: with `pend` a game here
// may be half the account's copy, so it is never sent on the record's word.
const pending = (slug, v, h, group, mark, now) => ({ v, h, t: now, ...siteRecord(slug, group), ...mark, pend: true });
// The base of the site group's merge. After a take that was cut off, only a setting that holds the taken value was
// written for sure. For any other the base is its value from before the take: still the same here means not written yet, so
// the account's comes in; changed here since means both sides changed, so lists combine and clubs may ask. A setting put
// back to its value from before the take looks not written, and the account's comes in.
const siteBase = (R, here) => {
  if (!R?.pend || !R.k || !R.pk) return R?.k ?? null;
  const base = { ...R.k }, now = keyHashes(here);
  for (const key of new Set([...Object.keys(base), ...Object.keys(R.pk)])) if (now[key] !== R.k[key]) { if (key in R.pk) base[key] = R.pk[key]; else delete base[key]; }
  return base;
};
// Tells an open page of the game a take just wrote to reload (kit/took.js), so its old state is not written back. Best
// effort: storage that refuses it changes nothing else.
const announceTake = (storage, slug, now) => { try { storage.setItem(TOOK, JSON.stringify({ slug, at: now })); } catch { /* storage full or blocked */ } };
const hadHere = async (slug, L) => !!L || (await localDatabases()).some(n => databaseGroup(n) === slug);
/** "Use the account's" where the account's copy holds no save and this browser's does: refused, nothing written. */
export class EmptyCopy extends Error { constructor() { super('the account copy is empty'); this.empty = true; } }

/**
 * One sync pass under the rule in account-sync.js. Returns { signedIn: false } for a guest (and makes no request), else
 * { signedIn: true, conflicts: [{ slug, v, here, account, at }], choices, waiting, big, full, sent, taken, failed,
 *   openFirst, differs, unity: bool, groups: { slug: { v, t } }, passkeys, keys }. A 401 means the session ended: the
 * record goes and this browser is a guest.
 * sendOnly: only send (the root page; /you/ on load). No save is written here. `waiting` names the games whose account
 * copy is newer (Bring them in takes it); `choices` the games where both differ and the player picks (a card each in
 * `conflicts`). To tell a choice from the same content, the account's copy is read; that writes nothing but the record.
 * settings (with sendOnly, on /you/): the site group, which holds settings only, may still be taken or merged.
 * cards: the page draws the cards (/you/), so each stays until the player picks (the record's hold); the root page draws
 * none and its choices are decided again on every pass. A full pass (Bring them in) draws them too.
 * databasesOf(slug): this browser's databases of a group now (tests pass their own).
 * One pass at a time in this browser (turn). turns: its locks and wait (tests).
 */
export async function syncAccount({ storage = localStorage, turns, ...options } = {}) {
  if (!readRecord(storage.getItem(RECORD))) return { signedIn: false };
  return turn(storage, step => syncPass(step, { storage, ...options }), turns);
}
async function syncPass(step, { storage, fetch, keepalive = false, sendOnly = false, settings = false, cards = false, now: clock = Date.now, databasesOf = groupDatabases }) {
  const opts = { fetch, keepalive };
  const ask = (path, o = opts) => { step(); return api(path, o); };
  // The record is stored as each group settles, so a pass that stops leaves what it did. False: storage refused it.
  const store = () => { step(); try { storage.setItem(RECORD, JSON.stringify(record)); return true; } catch { return false; } };
  if (storage.getItem(RECORD) === null) return { signedIn: false }; // signed out while this pass waited: ask nothing
  const st = await ask('state');
  if (st.status === 401) { step(); storage.removeItem(RECORD); return { signedIn: false, ended: true }; }
  if (!st.ok) throw new ApiError(st.status, st.data);
  // Read after the first answer: another tab's last write may reach this one a moment after its lock does.
  const record = readRecord(storage.getItem(RECORD));
  if (!record) return { signedIn: false };
  // A malformed group record is no record: its games are compared, never sent or taken on its word.
  for (const [slug, g] of Object.entries(record.groups)) if (g.bad) delete record.groups[slug];
  // Versions from another account mean nothing here.
  if (record.account && record.account !== st.data.account) { record.groups = {}; delete record.checked; delete record.real; }
  record.account = st.data.account;
  const server = Object.fromEntries(st.data.groups.map(g => [g.slug, { v: g.version, at: g.updatedAt }]));
  // The reset marks before this pass reads the saves. A mark that is not here was made after, so what was read is old.
  const resets = {}, marks = resetKey('');
  for (let i = 0; i < storage.length; i++) { const key = storage.key(i); if (key?.startsWith(marks)) resets[key.slice(marks.length)] = storage.getItem(key); }
  const resetOf = slug => resets[slug] ?? null;
  const { info: local, unity } = await localGroups(storage);
  const now = clock();
  // Groups of the account this browser holds nothing of, under 'misc-' (where keys the client stopped sending were
  // filed): each is read once per version, and one whose keys the client no longer sends is deleted from the account
  // and leaves this pass. Before plan, so it is never "waiting". A failure is tried again on the next pass.
  const checked = {}, inspected = {};
  for (const slug of Object.keys(server)) {
    if (!slug.startsWith('misc-') || local[slug]) continue;
    if (record.checked?.[slug] === server[slug].v) { checked[slug] = server[slug].v; continue; }
    try {
      const r = await ask(`group/${slug}`);
      if (!r.ok) continue;
      const body = await decodeBody(r.data.body);
      if (!disowned(slug, body)) {
        checked[slug] = r.data.version;
        inspected[slug] = { v: r.data.version, group: own(slug, body) };
        continue;
      }
      const d = await ask(`group/${slug}`, { ...opts, method: 'DELETE' });
      if (d.status === 401) { step(); storage.removeItem(RECORD); return { signedIn: false, ended: true }; }
      if (d.ok) { delete server[slug]; delete record.groups[slug]; }
    } catch (error) { if (error instanceof Superseded) throw error; /* a body that does not decode, or no network: kept, and read again next pass */ }
  }
  if (Object.keys(checked).length) record.checked = checked; else delete record.checked;
  const emptyHash = await hashGroup(SITE, EMPTY);
  const actions = plan({ record, local, server, emptyHash, now });
  const out = { signedIn: true, conflicts: [], choices: [], waiting: [], restorable: [], big: [], full: [], sent: [], taken: [], failed: [], openFirst: [], differs: [], unity, passkeys: st.data.passkeys, keys: st.data.keys ?? [] };
  // What both sides hold after this pass. The site group also keeps a hash per key, the base of its next merge. A take
  // marks the group (account-sync.js takeMark); the mark stays through sends within TAKE_WINDOW and through adopting the
  // same content, and goes with the first send after the window.
  const keep = (slug, v, h, group, { mark = null, sent = false } = {}) => {
    const R = record.groups[slug];
    const carried = mark ?? (R?.p !== undefined && !(sent && now - R.w >= TAKE_WINDOW) ? Object.fromEntries(TAKE_FIELDS.filter(f => f in R).map(f => [f, R[f]])) : null);
    record.groups[slug] = { v, h, t: now, ...siteRecord(slug, group), ...(carried ?? {}) };
    store();
  };
  // The account's copy is what this browser holds. After a take that stopped half-way, that take is finished: its marker
  // counts from now, and an open page of the game is told to reload.
  const adopt = (slug, v, h, group) => {
    const unfinished = record.groups[slug]?.pend === true;
    if (unfinished) record.groups[slug].w = now;
    keep(slug, v, h, group);
    if (unfinished && slug !== SITE) announceTake(storage, slug, now);
  };
  const fetchBody = async slug => {
    if (inspected[slug]) return inspected[slug];
    const r = await ask(`group/${slug}`);
    if (!r.ok) throw new ApiError(r.status, r.data);
    return { v: r.data.version, group: own(slug, await decodeBody(r.data.body)) };
  };
  const send = async (slug, group, base, h) => {
    const body = await encodeBody(group);
    const reset = storage.getItem(resetKey(slug));
    if (reset !== resetOf(slug) || (base && reset !== null)) return;
    // On record before it goes out: when the answer never comes, a later pass knows this content as its own.
    const before = record.groups[slug];
    record.groups[slug] = { ...(before ?? { v: 0, h: '' }), up: h };
    store();
    const r = await ask(`group/${slug}`, { ...opts, method: 'PUT', body: { base, body } });
    if (!r.ok) { if (before) record.groups[slug] = before; else delete record.groups[slug]; store(); }
    if (r.ok) {
      if (reset && storage.getItem(resetKey(slug)) === reset) storage.removeItem(resetKey(slug));
      keep(slug, r.data.version, h, group, { sent: true }); out.sent.push(slug);
    }
    // No room in the account (too many groups, its total size) or on the site. Named on /you/ as not kept.
    else if ((r.status === 409 && r.data?.error === 'too many groups') || (r.status === 413 && (r.data?.error === 'account full' || r.data?.error === 'site full'))) out.full.push(slug);
    else if (r.status === 413) out.big.push(slug);
    // 409: someone wrote first. Nothing is recorded, so the next pass sees "the server changed" and compares.
    else if (r.status !== 409) throw new ApiError(r.status, r.data);
  };
  // This browser's copy of one group now: a game open in another tab may have written (keys or databases) since the
  // pass read them; then nothing is written over it and the next pass decides again.
  const unchanged = async (slug, L) => (await hashNow(storage, slug, databasesOf)) === (L?.h ?? await hashGroup(slug, EMPTY));
  // A choice for the player: a card on /you/ and, where a card is drawn, a hold that stays until the pick.
  const conflict = (slug, L, group, v) => {
    out.choices.push(slug);
    out.conflicts.push({ slug, v, here: summary(slug, L?.group), account: summary(slug, group), at: server[slug].at,
      ...(!realSave(slug, group) ? { accountEmpty: true } : {}),
      ...(resetOf(slug) ? { reset: resetOf(slug), localHash: L?.h } : {}) });
    if ((cards || !sendOnly) && record.groups[slug]) record.groups[slug].hold = true;
  };
  const offer = (slug, L, version) => {
    out.waiting.push(slug);
    if (!L?.real && (resetOf(slug) || record.groups[slug]?.v === version)) out.restorable.push(slug);
  };
  for (const [slug, planned] of Object.entries(actions).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const L = local[slug], R = record.groups[slug], reset = resetOf(slug);
    // A reset asks before this browser's new save replaces the account's. With no copy there, it is a first upload.
    const action = reset && server[slug] && L?.real && planned !== 'big' ? 'ask'
      : planned === 'send' && R?.pend && server[slug] ? (slug === SITE ? 'merge' : 'compare') : planned;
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
      if (action === 'none') {
        if (R && server[slug] && R.h !== emptyHash) R.t ??= now;
        if (R) delete R.hold;
        if (R?.pend && L?.real) adopt(slug, R.v, R.h, L.group);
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
        // Only the version moved on (a reset on another device, refuseEarlierUploads): nothing newer to bring in.
        if (L?.real && await hashGroup(slug, group) === L.h) { adopt(slug, v, L.h, group); continue; }
        if (justSend) { (record.real ??= {})[slug] = v; offer(slug, L, v); continue; }
        if (!(await unchanged(slug, L)) || storage.getItem(resetKey(slug)) !== reset) continue;
        let taken = null, mark = null, begun = false, applied;
        const ready = async want => {
          taken = await describeGroup(slug, want);
          mark = takeMark(L ?? await describeGroup(slug, EMPTY), taken, now, await hadHere(slug, L));
          return () => {
            record.groups[slug] = pending(slug, v, taken.h, want, mark, now); begun = true;
            if (!store()) throw new Error('The account record cannot be stored here.'); // no marker, no take
          };
        };
        try { applied = await applyGroup(slug, group, storage, { reset, same: () => unchanged(slug, L), ready, step }); } catch (error) {
          if (error instanceof Superseded) throw error;
          if (begun) { if (R) record.groups[slug] = R; else delete record.groups[slug]; store(); }
          if (!(error instanceof NotWritten)) throw error; (error.reason === 'missing' ? out.openFirst : out.differs).push(slug); continue; }
        keep(slug, v, taken.h, applied, { mark }); out.taken.push(slug);
        if (slug !== SITE) {
          if (reset && storage.getItem(resetKey(slug)) === reset) storage.removeItem(resetKey(slug));
          announceTake(storage, slug, now);
        }
      } else {
        const { v, group } = await fetchBody(slug);
        const h = await hashGroup(slug, group);
        if (h === L.h) adopt(slug, v, h, group);
        // After a take a change here may be an open tab's old state: never sent without the player.
        else if (action === 'ask') conflict(slug, L, group, v);
        // The server still holds what this device last synced: only this device changed (a 409 for a version bump).
        else if (R && h === R.h && !R.pend) await send(slug, L.group, v, L.h);
        // The server holds an upload of this browser whose answer was lost: the same, once that is on record.
        else if (R?.up !== undefined && h === R.up && slug !== SITE) { keep(slug, v, h, group); await send(slug, L.group, v, L.h); }
        else if (slug !== SITE && !realSave(slug, group)) { if (await unchanged(slug, L)) await send(slug, L.group, v, L.h); }
        else if (action === 'merge') {
          if (!(await unchanged(slug, L))) continue;
          const result = mergeSite(L.group, group, siteBase(R, L.group), { clubsBase: R?.cc ?? null });
          const merged = own(slug, result);
          await applyGroup(slug, merged, storage, { same: () => unchanged(slug, L), step });
          // Friends' clubs the merge would drop or bring back: the other settings came in, this device's clubs stay, and
          // nothing is sent until the player picks on /you/. The record is not moved on, so each pass asks again.
          if (result.clubChoice) { out.choices.push(slug); out.conflicts.push({ slug, kind: 'clubs', v, here: result.clubChoice.here, account: result.clubChoice.account, at: server[slug].at }); continue; }
          await send(slug, merged, v, await hashGroup(slug, merged));
        } else conflict(slug, L, group, v);
      }
    } catch (error) { if (error instanceof Superseded) throw error; out.failed.push(slug); if (error?.status === 401) { step(); storage.removeItem(RECORD); return { signedIn: false, ended: true }; } }
  }
  // Groups the server no longer has and this device has no save for are forgotten.
  for (const slug of Object.keys(record.groups)) if (!server[slug] && !out.sent.includes(slug) && !local[slug]?.real) delete record.groups[slug];
  for (const slug of Object.keys(record.real ?? {})) {
    if (record.real[slug] !== server[slug]?.v || (record.groups[slug]?.v === server[slug].v && !out.waiting.includes(slug))) delete record.real[slug];
  }
  record.at = now;
  step(); storage.setItem(RECORD, JSON.stringify(record));
  out.groups = keptGroups(record, emptyHash);
  return out;
}

/**
 * Settles one conflict: 'keep' sends this browser's copy over the account's; 'use' replaces this browser's with it
 * (refused when the account's copy holds no save and this browser's does). version: the account's version the card
 * was drawn from; when the account has moved on since, nothing is written and a 409 says to draw the card again.
 */
export async function resolveConflict(slug, pick, { storage = localStorage, turns, ...options } = {}) {
  return turn(storage, step => settlePick(step, slug, pick, { storage, ...options }), turns);
}
async function settlePick(step, slug, pick, { storage, fetch, now: clock = Date.now, version, choice }) {
  const opts = { fetch };
  const ask = (path, o = opts) => { step(); return api(path, o); };
  const store = () => { step(); storage.setItem(RECORD, JSON.stringify(record)); };
  if (storage.getItem(RECORD) === null) throw new Error('signed out');
  const r = await ask(`group/${slug}`);
  if (!r.ok) throw new ApiError(r.status, r.data);
  const record = readRecord(storage.getItem(RECORD)); // after the first answer, as in syncPass
  if (!record) throw new Error('signed out');
  if (Number.isInteger(version) && r.data.version !== version) throw new ApiError(409, { error: 'conflict', version: r.data.version });
  const now = clock(), reset = storage.getItem(resetKey(slug));
  const here = splitBundle(await collectSite(storage, { mode: 'another-device' }))[slug] ?? EMPTY;
  if (choice && ((choice.reset ?? null) !== reset || (choice.localHash && choice.localHash !== await hashGroup(slug, here)))) {
    throw new ApiError(409, { error: 'conflict', version: r.data.version });
  }
  const site = group => siteRecord(slug, group);
  const same = async () => (await hashNow(storage, slug)) === (await hashGroup(slug, here));
  if (slug === SITE) {
    // The friends' clubs card: the other settings merge as on every pass; the clubs are the side the player picked.
    if (pick !== 'keep' && pick !== 'use') throw new Error(`unknown pick ${pick}`);
    const R = record.groups[SITE];
    const merged = own(SITE, mergeSite(here, own(SITE, await decodeBody(r.data.body)), siteBase(R, here), { clubsBase: R?.cc ?? null, clubs: pick === 'keep' ? 'here' : 'account' }));
    await applyGroup(SITE, merged, storage, { same, step });
    const put = await ask(`group/${SITE}`, { ...opts, method: 'PUT', body: { base: r.data.version, body: await encodeBody(merged) } });
    if (!put.ok) throw new ApiError(put.status, put.data);
    record.groups[SITE] = { v: put.data.version, h: await hashGroup(SITE, merged), t: now, ...site(merged) };
  } else if (pick === 'use') {
    const group = own(slug, await decodeBody(r.data.body));
    if (!realSave(slug, group)) throw new EmptyCopy();
    const R = record.groups[slug];
    let applied, mark, begun = false;
    const ready = async want => {
      applied = await describeGroup(slug, want);
      mark = takeMark(await describeGroup(slug, here), applied, now, await hadHere(slug, Object.keys(here.localStorage).length || Object.keys(here.indexedDB).length ? here : null));
      return () => { record.groups[slug] = pending(slug, r.data.version, applied.h, want, mark, now); begun = true; store(); };
    };
    try { await applyGroup(slug, group, storage, { reset, same, ready, step }); } catch (error) {
      if (begun && !(error instanceof Superseded)) { if (R) record.groups[slug] = R; else delete record.groups[slug]; try { store(); } catch { /* the first error says it */ } }
      throw error;
    }
    record.groups[slug] = { v: r.data.version, h: applied.h, t: now, ...site(group), ...mark };
    store();
    announceTake(storage, slug, now);
  } else if (pick === 'keep') {
    // Over the version the card showed (the server answers 409 if another device wrote since).
    if (!realSave(slug, here)) throw new ApiError(409, { error: 'conflict', version: r.data.version });
    const body = await encodeBody(here);
    if (storage.getItem(resetKey(slug)) !== reset) throw new ApiError(409, { error: 'conflict' });
    const h = await hashGroup(slug, here), before = record.groups[slug];
    record.groups[slug] = { ...(before ?? { v: 0, h: '' }), up: h };
    try { store(); } catch (error) { if (error instanceof Superseded) throw error; /* storage full: the upload still goes */ }
    const put = await ask(`group/${slug}`, { ...opts, method: 'PUT', body: { base: Number.isInteger(version) ? version : r.data.version, body } });
    if (!put.ok) {
      if (before) record.groups[slug] = before; else delete record.groups[slug];
      try { store(); } catch { /* the refusal says it */ }
      throw new ApiError(put.status, put.data);
    }
    record.groups[slug] = { v: put.data.version, h, t: now, ...site(here) };
  } else throw new Error(`unknown pick ${pick}`);
  store();
  if (reset && storage.getItem(resetKey(slug)) === reset) storage.removeItem(resetKey(slug));
}
/**
 * A pick on /you/: settles that one game, then a pass that only sends (settings included) and draws the cards again.
 * It never takes another game's newer copy; that waits for Bring them in.
 */
export async function settleConflict(slug, pick, version, { storage = localStorage, fetch, now, choice, turns } = {}) {
  return turn(storage, async step => {
    await settlePick(step, slug, pick, { storage, fetch, now, version, choice });
    return syncPass(step, { storage, fetch, now, sendOnly: true, settings: true, cards: true });
  }, turns);
}

export { SITE };
