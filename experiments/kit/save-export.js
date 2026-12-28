// A copy of a game's saves on this device as one file. It reads the game's localStorage keys and IndexedDB
// databases as they are, so the same file works from the game and from the page that replaces it after archiving.
// See README.md ("save-export.js").
//
//   const spec = { game: 'smallworks', local: ['small-works-'], skip: ['small-works-hf-lab-feedback-name'], saves: ['small-works-cast-local-v2'], dbs: ['small-works-saves-hf4'] };
//   await collect(spec)             the envelope below, as an object
//   await exportSave(spec)          downloads <game>-save-<date>.json; returns { name, text, records }
//   await importSave(text, spec)    writes a file back on a device that has no save for the game (hasSave); refuses otherwise
//   archiveNotice({ ...spec, title, closes })   the closing notice with Export and Import, at the top of the page
//
// The file: { format: FORMAT, game, origin, exportedAt, localStorage: { key: text }, indexedDB: { name: { version,
// stores: { store: { keyPath, autoIncrement, indexes?: [{ name, keyPath, unique, multiEntry }], records: [[key, value]] } } } } }. IndexedDB keys and values go
// through encode(): JSON as is, and a tagged object for what JSON cannot hold (undefined, NaN, dates, bytes, Map, Set).
export const FORMAT = 'play-save-export/1';

const toBase64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const fromBase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
const VIEWS = { Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array, BigInt64Array, BigUint64Array, DataView };

/** A structured-clone value as JSON. Blobs are read, so this is async. */
export async function encode(value) {
  if (value === undefined) return { $: 'undefined' };
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number') return Number.isFinite(value) && !Object.is(value, -0) ? value : { $: 'number', v: Object.is(value, -0) ? '-0' : String(value) };
  if (typeof value === 'bigint') return { $: 'bigint', v: String(value) };
  if (value instanceof Date) return { $: 'date', v: Number.isNaN(value.getTime()) ? 'NaN' : value.getTime() };
  if (value instanceof ArrayBuffer) return { $: 'bytes', v: toBase64(new Uint8Array(value)) };
  if (ArrayBuffer.isView(value)) {
    const { buffer, byteOffset, byteLength } = value;
    const shape = byteOffset || byteLength !== buffer.byteLength ? { byteOffset, byteLength } : {};
    return { $: 'view', type: value.constructor.name, ...shape, v: toBase64(new Uint8Array(buffer)) };
  }
  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    const file = typeof File !== 'undefined' && value instanceof File ? { name: value.name, lastModified: value.lastModified } : {};
    return { $: 'blob', type: value.type, ...file, v: toBase64(new Uint8Array(await value.arrayBuffer())) };
  }
  if (value instanceof Map) return { $: 'map', v: await Promise.all([...value].map(async ([k, v]) => [await encode(k), await encode(v)])) };
  if (value instanceof Set) return { $: 'set', v: await Promise.all([...value].map(encode)) };
  if (Array.isArray(value)) return Promise.all(value.map(encode));
  const entries = [];
  for (const [k, v] of Object.entries(value)) entries.push([k, await encode(v)]);
  const out = Object.fromEntries(entries);
  return Object.hasOwn(out, '$') ? { $: 'object', v: out } : out;
}

export function decode(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(decode);
  if (!Object.hasOwn(value, '$')) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decode(v)]));
  const { $: tag, v } = value;
  if (tag === 'undefined') return undefined;
  if (tag === 'number') return Number(v);
  if (tag === 'bigint') return BigInt(v);
  if (tag === 'date') return new Date(v === null ? NaN : Number(v));
  if (tag === 'bytes') return fromBase64(v).buffer;
  if (tag === 'view') {
    const bytes = fromBase64(v), View = Object.hasOwn(VIEWS, value.type) && VIEWS[value.type];
    if (!View) throw new Error(`Unknown byte view ${value.type}`);
    const { byteOffset = 0, byteLength = bytes.byteLength } = value;
    return View === DataView ? new DataView(bytes.buffer, byteOffset, byteLength) : new View(bytes.buffer, byteOffset, byteLength / View.BYTES_PER_ELEMENT);
  }
  if (tag === 'blob') return value.name !== undefined && typeof File !== 'undefined'
    ? new File([fromBase64(v)], value.name, { type: value.type, lastModified: value.lastModified })
    : new Blob([fromBase64(v)], { type: value.type });
  if (tag === 'map') return new Map(v.map(([k, x]) => [decode(k), decode(x)]));
  if (tag === 'set') return new Set(v.map(decode));
  if (tag === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x)]));
  throw new Error(`Unknown tag ${tag}`);
}

/** The game's localStorage keys: exact names, or prefixes ending in '-', ':' or '/'; minus `skip`. */
export function localKeys(storage, { local = [], skip = [] }) {
  const keys = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key === null || skip.includes(key)) continue;
    if (local.some(want => want === key || (/[-:/]$/.test(want) && key.startsWith(want)))) keys.push(key);
  }
  return keys.sort();
}

const done = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
const settled = tx => new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('The save database transaction stopped.')); });
const storeShape = os => ({
  keyPath: os.keyPath, autoIncrement: os.autoIncrement,
  indexes: [...os.indexNames].map(name => {
    const ix = os.index(name);
    return { name, keyPath: ix.keyPath, unique: ix.unique, multiEntry: ix.multiEntry };
  }),
});
export function sameSchema(a, b) {
  if (a.version !== b.version) return false;
  const shape = db => Object.entries(db.stores).sort(([a], [b]) => a.localeCompare(b)).map(([name, store]) =>
    [name, store.keyPath, store.autoIncrement, [...(store.indexes ?? [])].sort((a, b) => a.name.localeCompare(b.name))
      .map(ix => [ix.name, ix.keyPath, ix.unique, ix.multiEntry])]);
  return JSON.stringify(shape(a)) === JSON.stringify(shape(b));
}

/** Change local keys in one task. Undo only writes that still hold the value written by this copy. */
export function writeLocalCopy(storage, before, copy, { replace = false } = {}) {
  const old = new Map(before), next = new Map(copy), written = new Map();
  const restore = () => {
    for (const [key, value] of written) {
      if (!old.has(key) && storage.getItem(key) === value) storage.removeItem(key);
    }
    for (const [key, value] of written) {
      if (old.has(key) && storage.getItem(key) === value) storage.setItem(key, old.get(key));
    }
  };
  try {
    for (const key of new Set([...old.keys(), ...next.keys()])) {
      if (storage.getItem(key) !== (old.get(key) ?? null)) throw new Error('The local save changed.');
    }
    for (const [key, value] of next) {
      storage.setItem(key, value);
      written.set(key, value);
    }
    if (replace) for (const key of old.keys()) if (!next.has(key)) {
      storage.removeItem(key);
      written.set(key, null);
    }
  } catch (error) {
    restore();
    throw error;
  }
  return restore;
}

// How long a reset or a copy from the account waits for another tab's turn before it gives up with nothing changed.
const TURN_WAIT = 10_000;
/**
 * One tab at a time for a reset and for writing the account's copy (Web Locks). The browser frees the lock of a tab that
 * dies. Never hold it over a request. Without Web Locks the work runs at once: the reset mark, read inside each
 * database transaction, still orders the two (kit/account.js replaceDatabase, emptyDatabase below).
 */
export function inTurn(work) {
  const locks = globalThis.navigator?.locks;
  if (typeof locks?.request !== 'function') return Promise.resolve().then(work);
  const waiting = new AbortController(), timer = setTimeout(() => waiting.abort(), TURN_WAIT);
  return locks.request('hub:acct:saves', { signal: waiting.signal }, () => { clearTimeout(timer); return work(); });
}

// Opens a database only if it exists: indexedDB.open() on a missing name would create an empty one.
async function openExisting(name) {
  if (typeof indexedDB.databases === 'function') {
    const all = await indexedDB.databases();
    if (!all.some(db => db.name === name)) return null;
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    let created = false;
    request.onupgradeneeded = event => { if (event.oldVersion === 0) { created = true; request.transaction.abort(); } };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => (created ? resolve(null) : reject(request.error));
    request.onblocked = () => reject(new Error(`The save database ${name} is open in another tab.`));
  });
}

/** Detect a local save without creating a database or reading any of its values. */
export async function hasRecords(name, store) {
  const db = await openExisting(name);
  if (!db) return false;
  try {
    return db.objectStoreNames.contains(store) && (await done(db.transaction(store).objectStore(store).count())) > 0;
  } finally { db.close(); }
}

/** One database as the file holds it ({ version, stores }), or null when the origin has no database by that name. */
export async function readDatabase(name) {
  const db = await openExisting(name);
  if (!db) return null;
  try {
    const out = { version: db.version, stores: {} };
    for (const store of db.objectStoreNames) {
      const tx = db.transaction(store, 'readonly'), os = tx.objectStore(store);
      // Indexes too (read while the transaction is open), so a database written back on another origin has the shape
      // its game created (Unity's IDBFS indexes by timestamp).
      const indexes = [...os.indexNames].map(name => { const ix = os.index(name); return { name, keyPath: ix.keyPath, unique: ix.unique, multiEntry: ix.multiEntry }; });
      const [keys, values] = await Promise.all([done(os.getAllKeys()), done(os.getAll())]);
      await settled(tx);
      const records = [];
      for (let i = 0; i < keys.length; i++) records.push([await encode(keys[i]), await encode(values[i])]);
      out.stores[store] = { keyPath: os.keyPath, autoIncrement: os.autoIncrement, ...(indexes.length ? { indexes } : {}), records };
    }
    return out;
  } finally { db.close(); }
}

/** Every save the game keeps on this device, as one JSON-ready object. */
export async function collect(spec, now = new Date()) {
  const localStorageOut = {};
  for (const key of localKeys(localStorage, spec)) localStorageOut[key] = localStorage.getItem(key);
  const indexedDBOut = {};
  for (const name of spec.dbs ?? []) { const db = await readDatabase(name); if (db) indexedDBOut[name] = db; }
  return { format: FORMAT, game: spec.game, origin: location.origin, exportedAt: now.toISOString(), localStorage: localStorageOut, indexedDB: indexedDBOut };
}

/** How many saved things the file holds: localStorage keys plus IndexedDB records. */
export function records(envelope) {
  let n = Object.keys(envelope.localStorage).length;
  for (const db of Object.values(envelope.indexedDB)) for (const store of Object.values(db.stores)) n += store.records.length;
  return n;
}

export const fileName = (game, now = new Date()) => `${game}-save-${now.toISOString().slice(0, 10)}.json`;

/** Builds the file and hands it to the browser as a download. */
export async function exportSave(spec, now = new Date()) {
  return downloadSave(await collect(spec, now), now);
}

export function downloadSave(envelope, now = new Date()) {
  const text = JSON.stringify(envelope), name = fileName(envelope.game, now);
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { name, text, records: records(envelope) };
}

/**
 * True when the device already holds a save for the game: a record in one of its databases, or one of the
 * localStorage keys in `saves`. Other keys are settings a game writes on first load, so they do not count.
 */
export async function hasSave(spec) {
  const envelope = await collect(spec);
  if ((spec.saves ?? []).some(key => Object.hasOwn(envelope.localStorage, key))) return true;
  return records({ localStorage: {}, indexedDB: envelope.indexedDB }) > 0;
}

/**
 * Writes an exported file back. Refuses a file for another game and refuses when this device already has a save
 * for the game, so an import never overwrites play (the player exports and clears that first).
 */
export async function importSave(text, spec) {
  let envelope;
  try { envelope = JSON.parse(text); } catch { throw new Error('This file is not a save export.'); }
  if (envelope?.format !== FORMAT) throw new Error('This file is not a save export.');
  if (envelope.game !== spec.game) throw new Error(`This file holds a save for ${envelope.game}, not this game.`);
  if (await hasSave(spec)) throw new Error('This device already has a save for this game. Nothing was changed.');
  for (const [name, db] of Object.entries(envelope.indexedDB ?? {})) if ((spec.dbs ?? []).includes(name)) await writeDatabase(name, db);
  for (const [key, value] of Object.entries(envelope.localStorage ?? {}))
    if (localKeys({ length: 1, key: () => key }, spec).length) localStorage.setItem(key, value);
  return records(envelope);
}

/**
 * Writes one database as readDatabase() returned it: creates the stores it lacks (at the file's version) and puts
 * every record. Records already there under the same key are replaced, so callers check for a save first (hasSave,
 * kit/move.js). A device whose database is at a newer version than the file keeps its version.
 */
export async function writeDatabase(name, db, { addOnly = false, emptyOnly = false } = {}) {
  const existing = await openExisting(name), at = existing?.version ?? 0; existing?.close();
  const open = indexedDB.open(name, emptyOnly && at ? at : Math.max(db.version, at) || 1);
  open.onupgradeneeded = event => {
    if (emptyOnly && event.oldVersion) { open.transaction.abort(); return; }
    for (const [store, shape] of Object.entries(db.stores)) {
      const os = open.result.objectStoreNames.contains(store) ? open.transaction.objectStore(store) : open.result.createObjectStore(store, { keyPath: shape.keyPath ?? undefined, autoIncrement: shape.autoIncrement });
      for (const ix of shape.indexes ?? []) if (!os.indexNames.contains(ix.name)) os.createIndex(ix.name, ix.keyPath, { unique: ix.unique, multiEntry: ix.multiEntry });
    }
  };
  const handle = await new Promise((resolve, reject) => {
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
    open.onblocked = () => {
      open.onupgradeneeded = () => open.transaction.abort();
      open.onsuccess = () => open.result.close();
      reject(new Error(`The save database ${name} is open in another tab.`));
    };
  });
  try {
    const expected = Object.keys(db.stores), stores = expected.filter(store => handle.objectStoreNames.contains(store));
    if ((addOnly || emptyOnly) && stores.length !== expected.length) throw new Error('The save database has different stores.');
    if (stores.length) {
      const tx = handle.transaction(stores, 'readwrite');
      const finished = settled(tx), method = addOnly || emptyOnly ? 'add' : 'put';
      try {
        if (emptyOnly) {
          const actual = [...handle.objectStoreNames];
          if (actual.length !== stores.length || !sameSchema(db, { version: handle.version, stores: Object.fromEntries(actual.map(store => [store, storeShape(tx.objectStore(store))])) })) {
            throw new Error('The save database has a different schema.');
          }
          const counts = await Promise.all(stores.map(store => done(tx.objectStore(store).count())));
          if (counts.some(Boolean)) throw new Error('The save database already holds progress.');
        }
        for (const store of stores) {
          const os = tx.objectStore(store);
          const shape = db.stores[store];
          if (addOnly && (JSON.stringify(os.keyPath) !== JSON.stringify(shape.keyPath) || os.autoIncrement !== shape.autoIncrement)) {
            throw new Error('The save database has a different key path.');
          }
          for (const [key, value] of shape.records) os.keyPath === null ? os[method](decode(value), decode(key)) : os[method](decode(value));
        }
      } catch (error) {
        tx.abort();
        await finished.catch(() => {});
        throw error;
      }
      await finished;
    }
  } finally { handle.close(); }
}

/** Clear only the confirmed records, comparing inside the transaction that performs the clear. */
export async function emptyDatabase(name, expected, still = () => true) {
  const handle = await openExisting(name);
  if (!handle) return false;
  try {
    const stores = [...handle.objectStoreNames];
    if (!stores.length || handle.version !== expected.version || stores.length !== Object.keys(expected.stores).length) return false;
    const tx = handle.transaction(stores, 'readwrite'), finished = settled(tx);
    const actual = Object.fromEntries(stores.map(store => [store, storeShape(tx.objectStore(store))]));
    if (!sameSchema(expected, { version: handle.version, stores: actual })) { await finished; return false; }
    const snapshots = Promise.all(stores.map(async store => {
      const os = tx.objectStore(store);
      const [keys, values] = await Promise.all([done(os.getAllKeys()), done(os.getAll())]);
      return Promise.all(keys.map(async (key, i) => [await encode(key), await encode(values[i])]));
    }));
    // Encoding a Blob can finish in another task. Keep one request pending until the comparison is ready.
    let matches;
    snapshots.then(records => {
      matches = records.every((list, i) => JSON.stringify(list) === JSON.stringify(expected.stores[stores[i]].records));
    }, () => { matches = false; });
    const check = () => {
      tx.objectStore(stores[0]).count().onsuccess = () => {
        if (matches === undefined) check();
        else if (matches && still()) for (const store of stores) tx.objectStore(store).clear();
        else { matches = false; tx.abort(); }
      };
    };
    check();
    try { await finished; } catch (error) { if (matches === false) return false; throw error; }
    return true;
  } finally { handle.close(); }
}

const NOTICE_TEXT = {
  closing: (title, when) => `${title} closes on ${when}. Your progress is saved only in this browser. Export it to keep a copy.`,
  closed: (title, when) => `${title} ${when ? `closed on ${when}` : 'has closed'}. Your progress may still be saved in this browser. Export it to keep a copy.`,
  exported: (name, n) => `Saved ${name} (${n} ${n === 1 ? 'item' : 'items'}).`,
  empty: 'There is no save for this game in this browser.',
  imported: (n, closed) => `Imported ${n} ${n === 1 ? 'item' : 'items'}.${closed ? '' : ' Reload the page to play.'}`,
  failed: 'The export failed. Try again, or use another browser where you played.',
};
const when = closes => new Date(`${closes}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/**
 * The closing notice: one line of text, Export my save, Import a save, and Hide (for this tab only), placed at the
 * top of `into` (default: document.body) so it pushes the game down and covers nothing. `closed: true` is the
 * wording for the page that replaces the game after archiving, without Hide.
 */
export function archiveNotice(spec, into = document.body) {
  const { game, title, closes, closed = false } = spec, hideKey = `kit:archive-notice:hidden:${game}`;
  try { if (!closed && sessionStorage.getItem(hideKey) === '1') return null; } catch { /* storage blocked: show it */ }
  const box = document.createElement('section');
  box.className = 'kit-archive-notice';
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Closing notice');
  box.style.cssText = 'box-sizing:border-box;width:100%;padding:10px 14px;background:#2b2824;color:#f6f1e7;font:15px/1.4 system-ui,sans-serif;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;position:relative;z-index:10';
  const text = Object.assign(document.createElement('p'), {
    textContent: closed ? NOTICE_TEXT.closed(title, closes && when(closes)) : NOTICE_TEXT.closing(title, when(closes)),
  });
  text.style.cssText = 'margin:0;flex:1 1 220px';
  const status = Object.assign(document.createElement('p'), { className: 'kit-archive-status' });
  status.setAttribute('role', 'status');
  status.style.cssText = 'margin:0;flex:1 1 100%;min-height:0';
  const button = (label, onClick) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
    b.style.cssText = 'font:inherit;padding:8px 12px;min-height:44px;border-radius:6px;border:1px solid #f6f1e7;background:transparent;color:inherit;cursor:pointer';
    b.addEventListener('click', onClick);
    return b;
  };
  const picker = Object.assign(document.createElement('input'), { type: 'file', accept: 'application/json,.json', hidden: true });
  picker.addEventListener('change', async () => {
    const file = picker.files?.[0]; picker.value = '';
    if (!file) return;
    try { status.textContent = NOTICE_TEXT.imported(await importSave(await file.text(), spec), closed); }
    catch (error) { status.textContent = error.message; }
  });
  const buttons = [
    button('Export my save', async () => {
      try {
        const envelope = await collect(spec);
        if (!records(envelope)) { status.textContent = NOTICE_TEXT.empty; return; }
        const out = await exportSave(spec);
        status.textContent = NOTICE_TEXT.exported(out.name, out.records);
      } catch (error) { console.error(error); status.textContent = NOTICE_TEXT.failed; }
    }),
    button('Import a save', () => picker.click()),
  ];
  if (!closed) buttons.push(button('Hide', () => { try { sessionStorage.setItem(hideKey, '1'); } catch { /* hide anyway */ } box.remove(); }));
  box.append(text, ...buttons, picker, status);
  into.prepend(box);
  return box;
}
