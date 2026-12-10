// Optional passkey accounts on pocketpicnic.party (games bead lab-72tc; owner, 2026-12-09: "Entirely optional and not
// pushed"). The client for workers/account (/account-api/), the passkey ceremonies and the sync driver. The rule itself
// is in account-sync.js.
//
// A guest never loads this file's network side: everything here starts from RECORD (hub:acct), which only a sign-up or
// sign-in writes. The session cookie is HttpOnly, so the page cannot read it; RECORD is the page's only sign that this
// browser is signed in. Only /you/ and the root page call this, never a game page.
import { collectSite, progressOf, fresh } from './move.js';
import { writeDatabase } from './save-export.js';
import { RECORD, MAX_BODY, SITE, readRecord, accountGroup, databaseGroup, splitBundle, realSave, hashGroup, plan, mergeSite, keyHashes, encodeBody, decodeBody } from './account-sync.js';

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
  return syncAccount({ storage });
}
/** Signs in with a passkey this site made (the browser offers them; no name to type). */
export async function signIn({ storage = localStorage } = {}) {
  const { id, options } = await must('signin/options', { method: 'POST' });
  await must('signin/verify', { method: 'POST', body: { id, response: await get(options) } });
  // A record from another account would match versions by chance; the account tag in syncAccount guards that too.
  const before = readRecord(storage.getItem(RECORD));
  storage.setItem(RECORD, JSON.stringify(before ?? { groups: {} }));
  return syncAccount({ storage });
}
export async function addPasskey() {
  const { id, options } = await must('passkey/options', { method: 'POST' });
  await must('passkey/verify', { method: 'POST', body: { id, response: await create(options) } });
}
/** Ends the session. This browser's saves stay as they are; only the record that it is signed in goes. */
export async function signOut({ storage = localStorage } = {}) {
  const r = await api('signout', { method: 'POST' });
  if (!r.ok && r.status !== 401) throw new ApiError(r.status, r.data);
  storage.removeItem(RECORD);
}
/** Deletes the account and every save the server holds for it, at once. This browser's saves stay. */
export async function deleteAccount({ storage = localStorage } = {}) {
  await must('delete', { method: 'POST' });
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
const deleteDb = name => new Promise((resolve, reject) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = resolve; r.onerror = () => reject(r.error); r.onblocked = () => reject(new Error(`The save database ${name} is open in another tab.`)); });
async function localDatabases() { return typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).map(d => d.name).filter(n => typeof n === 'string') : []; }

/**
 * Writes the account's copy of one group. `replace`: this browser's keys and databases of the group that the copy does
 * not have are removed first, so the game is exactly the account's. Without it only what is missing here is added.
 * Device keys, the record and other groups' keys are never written, whatever the body holds.
 */
export async function applyGroup(slug, group, storage = localStorage, { replace = true } = {}) {
  const want = own(slug, group);
  if (replace) {
    const drop = []; for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k !== null && accountGroup(k) === slug && !(k in want.localStorage)) drop.push(k); }
    for (const k of drop) storage.removeItem(k);
    for (const name of await localDatabases()) if (databaseGroup(name) === slug) await deleteDb(name);
  }
  for (const [k, v] of Object.entries(want.localStorage)) if (replace || storage.getItem(k) === null) storage.setItem(k, v);
  const here = replace ? [] : await localDatabases();
  for (const [name, db] of Object.entries(want.indexedDB)) if (!here.includes(name)) await writeDatabase(name, db);
}

const entries = (slug, group) => Object.entries(group?.localStorage ?? {}).filter(([k]) => !fresh(slug, k)).sort(([a], [b]) => (a < b ? -1 : 1));
const summary = (slug, group) => { const p = progressOf(entries(slug, group)); const n = Object.values(group?.indexedDB ?? {}).length; return n && p.items !== undefined ? { items: p.items + n } : p; };

async function localGroups(storage) {
  const groups = splitBundle(await collectSite(storage, { mode: 'another-device' }));
  const info = {};
  for (const [slug, group] of Object.entries(groups)) {
    // Encoding every game on every pass is wasted work: a group whose JSON is well under the cap cannot pass it, and one
    // twenty times over it (a Unity game's files) is not compressed just to learn that.
    const size = JSON.stringify(group).length;
    const big = size > MAX_BODY * 20 || (size > MAX_BODY * 0.7 && (await encodeBody(group)).length > MAX_BODY);
    info[slug] = { group, h: await hashGroup(slug, group), real: realSave(slug, group), big };
  }
  return info;
}

/**
 * One sync pass under the rule in account-sync.js. Returns { signedIn: false } for a guest (and makes no request), else
 * { signedIn: true, conflicts: [{ slug, here, account, at }], big: [slug], sent: [slug], taken: [slug], failed: [slug],
 *   groups: { slug: { v, t } }, passkeys }. A 401 means the session ended: the record goes and this browser is a guest.
 * sendOnly: only send (the pass as a page goes away, which must not write a game's keys as the player opens that game).
 */
export async function syncAccount({ storage = localStorage, fetch, keepalive = false, sendOnly = false } = {}) {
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
  const local = await localGroups(storage);
  const actions = plan({ record, local, server });
  const out = { signedIn: true, conflicts: [], big: [], sent: [], taken: [], failed: [], passkeys: st.data.passkeys };
  const now = Date.now();
  // What both sides hold after this pass. The site group also keeps a hash per key, the base of its next merge.
  const keep = (slug, v, h, group) => { record.groups[slug] = { v, h, t: now, ...(slug === SITE ? { k: keyHashes(group) } : {}) }; };
  const fetchBody = async slug => { const r = await api(`group/${slug}`, opts); if (!r.ok) throw new ApiError(r.status, r.data); return { v: r.data.version, group: own(slug, await decodeBody(r.data.body)) }; };
  const send = async (slug, group, base, h) => {
    const r = await api(`group/${slug}`, { ...opts, method: 'PUT', body: { base, body: await encodeBody(group) } });
    if (r.ok) { keep(slug, r.data.version, h, group); out.sent.push(slug); }
    else if (r.status === 413) out.big.push(slug);
    // 409: someone wrote first. Nothing is recorded, so the next pass sees "the server changed" and compares.
    else if (r.status !== 409) throw new ApiError(r.status, r.data);
  };
  // This browser's keys of one group now. A game open in another tab may have written since the pass read them; then
  // nothing is written over them and the next pass decides again.
  const keysNow = slug => { const o = {}; for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k !== null && accountGroup(k) === slug) o[k] = storage.getItem(k); } return o; };
  const unchanged = async (slug, L) => { const dbs = L?.group.indexedDB ?? {}; return (await hashGroup(slug, { localStorage: keysNow(slug), indexedDB: dbs })) === (await hashGroup(slug, { localStorage: L?.group.localStorage ?? {}, indexedDB: dbs })); };
  for (const [slug, action] of Object.entries(actions).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const L = local[slug], R = record.groups[slug];
    if (sendOnly && action !== 'send' && action !== 'none') continue;
    try {
      if (action === 'none') { if (R && server[slug]) R.t ??= now; }
      else if (action === 'big') out.big.push(slug);
      else if (action === 'send') await send(slug, L.group, server[slug]?.v ?? 0, L.h);
      else if (action === 'take') {
        const { v, group } = await fetchBody(slug);
        if (!(await unchanged(slug, L))) continue;
        await applyGroup(slug, group, storage);
        keep(slug, v, await hashGroup(slug, group), group); out.taken.push(slug);
      } else {
        const { v, group } = await fetchBody(slug);
        const h = await hashGroup(slug, group);
        if (h === L.h) keep(slug, v, h, group);
        // The server still holds what this device last synced: only this device changed (a 409 for a version bump).
        else if (R && h === R.h) await send(slug, L.group, v, L.h);
        else if (action === 'merge') {
          if (!(await unchanged(slug, L))) continue;
          const merged = own(slug, mergeSite(L.group, group, R?.k ?? null));
          await applyGroup(slug, merged, storage);
          await send(slug, merged, v, await hashGroup(slug, merged));
        } else out.conflicts.push({ slug, here: summary(slug, L.group), account: summary(slug, group), at: server[slug].at });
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

/** Settles one conflict: 'keep' sends this browser's copy over the account's; 'use' replaces this browser's with it. */
export async function resolveConflict(slug, pick, { storage = localStorage, fetch } = {}) {
  const record = readRecord(storage.getItem(RECORD));
  if (!record) throw new Error('signed out');
  const opts = { fetch };
  const r = await api(`group/${slug}`, opts);
  if (!r.ok) throw new ApiError(r.status, r.data);
  const now = Date.now();
  if (pick === 'use') {
    const group = own(slug, await decodeBody(r.data.body));
    await applyGroup(slug, group, storage);
    record.groups[slug] = { v: r.data.version, h: await hashGroup(slug, group), t: now, ...(slug === SITE ? { k: keyHashes(group) } : {}) };
  } else if (pick === 'keep') {
    const group = splitBundle(await collectSite(storage, { mode: 'another-device' }))[slug] ?? { localStorage: {}, indexedDB: {} };
    const put = await api(`group/${slug}`, { ...opts, method: 'PUT', body: { base: r.data.version, body: await encodeBody(group) } });
    if (!put.ok) throw new ApiError(put.status, put.data);
    record.groups[slug] = { v: put.data.version, h: await hashGroup(slug, group), t: now, ...(slug === SITE ? { k: keyHashes(group) } : {}) };
  } else throw new Error(`unknown pick ${pick}`);
  storage.setItem(RECORD, JSON.stringify({ ...record, groups: record.groups }));
}

export { SITE };
