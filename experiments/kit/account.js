// Optional passkey accounts on pocketpicnic.party (games bead lab-72tc; owner, 2026-12-09: "Entirely optional and not
// pushed"). The client for workers/account (/account-api/), the passkey ceremonies and the sync driver. The rule itself
// is in account-sync.js.
//
// A guest never loads this file's network side: everything here starts from RECORD (hub:acct), which only a sign-up or
// sign-in writes. The session cookie is HttpOnly, so the page cannot read it; RECORD is the page's only sign that this
// browser is signed in. Only /you/ and the root page call this, never a game page.
import { collectSite, progressOf, fresh } from './move.js';
import { writeDatabase, readDatabase, decode } from './save-export.js';
import { RECORD, MAX_BODY, SITE, UNITY_FILES, readRecord, accountGroup, databaseGroup, splitBundle, realSave, hashGroup, plan, mergeSite, keyHashes, encodeBody, decodeBody } from './account-sync.js';

export const API = '/account-api/';
/** The one host accounts live on: a passkey belongs to it (its RP ID). */
export const HOST = 'pocketpicnic.party';

export const signedIn = (storage = localStorage) => readRecord(storage.getItem(RECORD)) !== null;
/** WebAuthn with discoverable passkeys is there (the page shows nothing else when it is not). */
export const passkeysWork = () => typeof window !== 'undefined' && typeof window.PublicKeyCredential === 'function' && typeof navigator.credentials?.create === 'function';

class ApiError extends Error { constructor(status, body) { super(body?.error || `account server answered ${status}`); this.status = status; this.body = body; } }
async function api(path, { method = 'GET', body, fetch = globalThis.fetch.bind(globalThis), keepalive = false } = {}) {
  const init = { method, credentials: 'same-origin', cache: 'no-store' };
  if (method !== 'GET') { init.headers = { 'Content-Type': 'application/json' }; init.body = JSON.stringify(body ?? {}); }
  // keepalive (a send while the page goes away) takes at most 64 KB of bodies in flight; a larger body waits for the next load.
  if (keepalive && (init.body?.length ?? 0) < 60_000) init.keepalive = true;
  const response = await fetch(`${API}${path}`, init);
  let data = null; try { data = await response.json(); } catch { /* an empty or broken answer */ }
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

/** Makes an account with a new passkey and keeps this browser's saves in it. */
export async function createAccount({ storage = localStorage } = {}) {
  const { id, options } = await must('register/options', { method: 'POST' });
  await must('register/verify', { method: 'POST', body: { id, response: await create(options) } });
  storage.setItem(RECORD, JSON.stringify({ groups: {} }));
  // Only sends: nothing of the account's is written here until the player brings it in on /you/.
  return syncAccount({ storage, sendOnly: true, settings: true });
}
/** Signs in with a passkey this site made (the browser offers them; no name to type). */
export async function signIn({ storage = localStorage } = {}) {
  const { id, options } = await must('signin/options', { method: 'POST' });
  await must('signin/verify', { method: 'POST', body: { id, response: await get(options) } });
  // A record from another account would match versions by chance; the account tag in syncAccount guards that too.
  const before = readRecord(storage.getItem(RECORD));
  storage.setItem(RECORD, JSON.stringify(before ?? { groups: {} }));
  return syncAccount({ storage, sendOnly: true, settings: true });
}
// Adding or removing a passkey and deleting the account need this account's passkey within the last five minutes, not
// only the session cookie. The server says so with 428; the page then asks for the passkey once and tries again.
async function confirmPasskey() {
  const { id, options } = await must('confirm/options', { method: 'POST' });
  await must('confirm/verify', { method: 'POST', body: { id, response: await get(options) } });
}
async function confirmed(work) {
  try { return await work(); } catch (error) { if (error?.status !== 428) throw error; }
  await confirmPasskey();
  return work();
}
export async function addPasskey() {
  await confirmed(async () => {
    const { id, options } = await must('passkey/options', { method: 'POST' });
    await must('passkey/verify', { method: 'POST', body: { id, response: await create(options) } });
  });
}
/** Removes one passkey (by the reference GET state lists). The server refuses to remove the last one. */
export async function removePasskey(ref) { await confirmed(() => must('passkey/remove', { method: 'POST', body: { ref } })); }
/** Ends the session. This browser's saves stay as they are; only the record that it is signed in goes. */
export async function signOut({ storage = localStorage } = {}) {
  const r = await api('signout', { method: 'POST' });
  if (!r.ok && r.status !== 401) throw new ApiError(r.status, r.data);
  storage.removeItem(RECORD);
}
/** Deletes the account and every save the server holds for it, at once. This browser's saves stay. */
export async function deleteAccount({ storage = localStorage } = {}) {
  await confirmed(() => must('delete', { method: 'POST' }));
  storage.removeItem(RECORD);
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

/**
 * Writes the account's copy of one group. `replace`: this browser's keys and databases of the group that the copy does
 * not have are removed (a database is emptied), so the game is exactly the account's. Without it only what is missing
 * here is added. Device keys, the record and other groups' keys are never written, whatever the body holds.
 * All or nothing: new keys are written before old ones go, and on any failure this browser's copy of the group (keys and
 * databases, as read before) is put back and the error passed on.
 */
export async function applyGroup(slug, group, storage = localStorage, { replace = true } = {}) {
  const want = own(slug, group);
  const keysBefore = groupKeys(storage, slug);
  const names = (await localDatabases()).filter(n => databaseGroup(n) === slug);
  const before = {}; for (const n of names) { const db = await readDatabase(n); if (db) before[n] = db; }
  try {
    for (const [k, v] of Object.entries(want.localStorage)) if (replace || storage.getItem(k) === null) storage.setItem(k, v);
    if (replace) for (const k of Object.keys(keysBefore)) if (!(k in want.localStorage)) storage.removeItem(k);
    for (const [name, db] of Object.entries(want.indexedDB)) {
      if (!names.includes(name)) await writeDatabase(name, db);
      else if (replace) await replaceDatabase(name, db);
    }
    if (replace) for (const name of names) if (!(name in want.indexedDB)) await replaceDatabase(name, { stores: {} });
  } catch (error) {
    try {
      for (const k of Object.keys(groupKeys(storage, slug))) if (!(k in keysBefore)) storage.removeItem(k);
      for (const [k, v] of Object.entries(keysBefore)) if (storage.getItem(k) !== v) storage.setItem(k, v);
    } catch { /* storage refuses even the old values: nothing more can be done here */ }
    for (const name of new Set([...names, ...Object.keys(want.indexedDB)])) {
      try { if (before[name]) await replaceDatabase(name, before[name]); else if (!names.includes(name)) await replaceDatabase(name, { stores: {} }); } catch { /* as above */ }
    }
    throw error;
  }
}
const groupKeys = (storage, slug) => { const o = {}; for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k !== null && accountGroup(k) === slug) o[k] = storage.getItem(k); } return o; };

const entries = (slug, group) => Object.entries(group?.localStorage ?? {}).filter(([k]) => !fresh(slug, k)).sort(([a], [b]) => (a < b ? -1 : 1));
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
    info[slug] = { group, h: await hashGroup(slug, group), real: realSave(slug, group), big };
  }
  return { info, unity: UNITY_FILES in bundle.indexedDB };
}
const EMPTY = { localStorage: {}, indexedDB: {} };

/**
 * One sync pass under the rule in account-sync.js. Returns { signedIn: false } for a guest (and makes no request), else
 * { signedIn: true, conflicts: [{ slug, here, account, at }], big, full, sent, taken, failed, waiting: [slug],
 *   unity: bool, groups: { slug: { v, t } }, passkeys, keys }. A 401 means the session ended: the record goes and this
 * browser is a guest.
 * sendOnly: only send (the root page). Nothing is written here; `waiting` names the games whose account copy is newer
 * or needs a choice, for /you/. settings (with sendOnly, on /you/): the site group, which holds settings only, may still
 * be taken or merged. databasesOf(slug): this browser's databases of a group now (tests pass their own).
 */
export async function syncAccount({ storage = localStorage, fetch, keepalive = false, sendOnly = false, settings = false, now: clock = Date.now, databasesOf = groupDatabases } = {}) {
  const record = readRecord(storage.getItem(RECORD));
  if (!record) return { signedIn: false };
  const opts = { fetch, keepalive };
  const st = await api('state', opts);
  if (st.status === 401) { storage.removeItem(RECORD); return { signedIn: false, ended: true }; }
  if (!st.ok) throw new ApiError(st.status, st.data);
  // Versions from another account mean nothing here.
  if (record.account && record.account !== st.data.account) record.groups = {};
  record.account = st.data.account;
  const server = Object.fromEntries(st.data.groups.map(g => [g.slug, { v: g.version, at: g.updatedAt }]));
  const { info: local, unity } = await localGroups(storage);
  const now = clock();
  const actions = plan({ record, local, server, now });
  const out = { signedIn: true, conflicts: [], big: [], full: [], sent: [], taken: [], failed: [], waiting: [], unity, passkeys: st.data.passkeys, keys: st.data.keys ?? [] };
  // What both sides hold after this pass. The site group also keeps a hash per key, the base of its next merge. After
  // a take the group also keeps this device's hash before it and the time (account-sync.js TAKE_WINDOW).
  const keep = (slug, v, h, group, taken = null) => { record.groups[slug] = { v, h, t: now, ...(slug === SITE ? { k: keyHashes(group) } : {}), ...(taken ? { p: taken, w: now } : {}) }; };
  const fetchBody = async slug => { const r = await api(`group/${slug}`, opts); if (!r.ok) throw new ApiError(r.status, r.data); return { v: r.data.version, group: own(slug, await decodeBody(r.data.body)) }; };
  const send = async (slug, group, base, h) => {
    const r = await api(`group/${slug}`, { ...opts, method: 'PUT', body: { base, body: await encodeBody(group) } });
    if (r.ok) { keep(slug, r.data.version, h, group); out.sent.push(slug); }
    // No room in the account: too many groups, or its total size. Named on /you/ as not kept.
    else if ((r.status === 409 && r.data?.error === 'too many groups') || (r.status === 413 && r.data?.error === 'account full')) out.full.push(slug);
    else if (r.status === 413) out.big.push(slug);
    // 409: someone wrote first. Nothing is recorded, so the next pass sees "the server changed" and compares.
    else if (r.status !== 409) throw new ApiError(r.status, r.data);
  };
  // This browser's copy of one group now: a game open in another tab may have written (keys or databases) since the
  // pass read them; then nothing is written over it and the next pass decides again.
  const unchanged = async (slug, L) => (await hashGroup(slug, { localStorage: groupKeys(storage, slug), indexedDB: await databasesOf(slug) })) === (L?.h ?? await hashGroup(slug, EMPTY));
  const conflict = (slug, L, group) => out.conflicts.push({ slug, here: summary(slug, L?.group), account: summary(slug, group), at: server[slug].at });
  for (const [slug, action] of Object.entries(actions).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const L = local[slug], R = record.groups[slug];
    if (sendOnly && action !== 'send' && action !== 'none' && action !== 'big' && !(settings && slug === SITE)) {
      if (slug !== SITE) out.waiting.push(slug);
      if (action === 'ask' && R) R.hold = true;
      continue;
    }
    try {
      if (action === 'none') { if (R && server[slug]) R.t ??= now; if (R) delete R.hold; }
      else if (action === 'big') out.big.push(slug);
      else if (action === 'send') await send(slug, L.group, server[slug]?.v ?? 0, L.h);
      else if (action === 'take') {
        const { v, group } = await fetchBody(slug);
        // A copy with no save in it never replaces a save here: the player chooses.
        if (L?.real && !realSave(slug, group)) { conflict(slug, L, group); continue; }
        if (!(await unchanged(slug, L))) continue;
        await applyGroup(slug, group, storage);
        keep(slug, v, await hashGroup(slug, group), group, L?.h ?? await hashGroup(slug, EMPTY)); out.taken.push(slug);
      } else {
        const { v, group } = await fetchBody(slug);
        const h = await hashGroup(slug, group);
        if (h === L.h) keep(slug, v, h, group);
        // Just after a take a change here may be an open tab's old state: never sent without the player.
        else if (action === 'ask') { R.hold = true; conflict(slug, L, group); }
        // The server still holds what this device last synced: only this device changed (a 409 for a version bump).
        else if (R && h === R.h) await send(slug, L.group, v, L.h);
        else if (action === 'merge') {
          if (!(await unchanged(slug, L))) continue;
          const merged = own(slug, mergeSite(L.group, group, R?.k ?? null));
          await applyGroup(slug, merged, storage);
          await send(slug, merged, v, await hashGroup(slug, merged));
        } else conflict(slug, L, group);
      }
    } catch (error) { out.failed.push(slug); if (error?.status === 401) { storage.removeItem(RECORD); return { signedIn: false, ended: true }; } }
  }
  // Groups the server no longer has and this device has no save for are forgotten.
  for (const slug of Object.keys(record.groups)) if (!server[slug] && !out.sent.includes(slug) && !local[slug]?.real) delete record.groups[slug];
  record.at = now;
  storage.setItem(RECORD, JSON.stringify(record));
  out.groups = Object.fromEntries(Object.entries(record.groups).map(([slug, g]) => [slug, { v: g.v, t: g.t ?? null }]));
  return out;
}

/**
 * Settles one conflict: 'keep' sends this browser's copy over the account's; 'use' replaces this browser's with it
 * (refused when the account's copy holds no save and this browser's does).
 */
export async function resolveConflict(slug, pick, { storage = localStorage, fetch, now: clock = Date.now } = {}) {
  const record = readRecord(storage.getItem(RECORD));
  if (!record) throw new Error('signed out');
  const opts = { fetch };
  const r = await api(`group/${slug}`, opts);
  if (!r.ok) throw new ApiError(r.status, r.data);
  const now = clock();
  const here = splitBundle(await collectSite(storage, { mode: 'another-device' }))[slug] ?? EMPTY;
  const site = group => (slug === SITE ? { k: keyHashes(group) } : {});
  if (pick === 'use') {
    const group = own(slug, await decodeBody(r.data.body));
    if (realSave(slug, here) && !realSave(slug, group)) throw new Error('the account copy is empty');
    await applyGroup(slug, group, storage);
    record.groups[slug] = { v: r.data.version, h: await hashGroup(slug, group), t: now, ...site(group), p: await hashGroup(slug, here), w: now };
  } else if (pick === 'keep') {
    const put = await api(`group/${slug}`, { ...opts, method: 'PUT', body: { base: r.data.version, body: await encodeBody(here) } });
    if (!put.ok) throw new ApiError(put.status, put.data);
    record.groups[slug] = { v: put.data.version, h: await hashGroup(slug, here), t: now, ...site(here) };
  } else throw new Error(`unknown pick ${pick}`);
  storage.setItem(RECORD, JSON.stringify(record));
}

export { SITE };
