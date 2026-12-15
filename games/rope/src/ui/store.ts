/** A save is a short text (what the player did, and when) and two long ones: the climb now and the climb at its
 * start. IndexedDB holds the three in one record, the long ones compressed, so the title page opens only the short
 * one. The first key holds saves from earlier versions: read so the title page can say so, removed by the next save. */
const DB = 'games-rope-v1';
const STORE = 'pages';
const KEY = 'games-rope.save.cast.v1';
const PACKED_KEY = 'games-rope.save.v3';
export interface Parts {
  state: string;
  start: string;
}
interface Bytes {
  form: 'gzip' | 'utf8';
  bytes: Uint8Array<ArrayBuffer>;
}
interface Stored {
  text: string;
  state: Bytes;
  start: Bytes;
}
const isStored = (value: unknown): value is Stored =>
  !!value && typeof value === 'object' && 'text' in value && 'state' in value && 'start' in value;
/** Without IndexedDB the whole save is one text in localStorage, as it was. */
export const holdsParts = (): boolean => typeof indexedDB !== 'undefined';
const through = async (bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
async function pack(text: string): Promise<Bytes> {
  const bytes = new TextEncoder().encode(text);
  return typeof CompressionStream === 'undefined'
    ? { form: 'utf8', bytes }
    : { form: 'gzip', bytes: await through(bytes, new CompressionStream('gzip')) };
}
const unpack = async ({ form, bytes }: Bytes): Promise<string> =>
  new TextDecoder().decode(form === 'gzip' ? await through(bytes, new DecompressionStream('gzip')) : bytes);
/** A climb starts once and is saved many times. */
let packedStart: { text: string; bytes: Bytes } | null = null;
async function packParts(parts: Parts): Promise<{ state: Bytes; start: Bytes }> {
  if (packedStart?.text !== parts.start) packedStart = { text: parts.start, bytes: await pack(parts.start) };
  return { state: await pack(parts.state), start: packedStart.bytes };
}
type Guard = () => boolean;
function legacy(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(Error('Native save database is blocked.'));
    };
  });
}
async function read(): Promise<unknown> {
  let db: IDBDatabase | undefined;
  try {
    db = await open();
    return await new Promise<unknown>((resolve, reject) => {
      const tx = db!.transaction(STORE, 'readonly'),
        store = tx.objectStore(STORE),
        request = store.get(PACKED_KEY),
        old = store.get(KEY);
      tx.oncomplete = () => resolve(request.result ?? old.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db?.close();
  }
}
export async function load(): Promise<string | null> {
  if (!holdsParts()) return legacy();
  try {
    const value = await read();
    if (isStored(value)) return value.text;
    return typeof value === 'string' ? value : value === undefined ? legacy() : null;
  } catch {
    return null;
  }
}
/** The long texts that belong to this short one, or null when another tab has saved since. */
export async function loadParts(text: string | null): Promise<Parts | null> {
  if (!holdsParts()) return null;
  const value = await read();
  if (!isStored(value) || value.text !== text) return null;
  return { state: await unpack(value.state), start: await unpack(value.start) };
}
let pending: Promise<unknown> = Promise.resolve();
function ordered(operation: () => Promise<boolean>): Promise<boolean> {
  const result = pending.then(operation);
  pending = result.catch(() => false);
  return result;
}
export function save(
  text: string,
  expected?: string | null,
  current: Guard = () => true,
  parts: Parts = { state: '', start: '' },
): Promise<boolean> {
  return ordered(() => mutate(text, expected, current, parts));
}
export function remove(expected?: string | null, current: Guard = () => true): Promise<boolean> {
  return ordered(() => mutate(null, expected, current));
}
async function mutate(
  text: string | null,
  expected: string | null | undefined,
  current: Guard,
  parts?: Parts,
): Promise<boolean> {
  if (!current()) return false;
  if (typeof indexedDB === 'undefined') {
    try {
      if ((expected !== undefined && legacy() !== expected) || !current()) return false;
      if (text === null) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, text);
      return true;
    } catch {
      return false;
    }
  }
  let db: IDBDatabase | undefined;
  try {
    const next = text === null || !parts ? null : { text, ...(await packParts(parts)) };
    db = await open();
    if (!current()) return false;
    const result = await new Promise<{ applied: boolean; legacyBefore: string | null }>((resolve, reject) => {
      const tx = db!.transaction(STORE, 'readwrite'),
        store = tx.objectStore(STORE),
        packed = store.get(PACKED_KEY),
        request = store.get(KEY);
      let applied = false,
        legacyBefore: string | null = null;
      request.onsuccess = () => {
        legacyBefore = legacy();
        const held: unknown = packed.result;
        const value: unknown = request.result;
        if (held !== undefined && !isStored(held)) return;
        if (value !== undefined && typeof value !== 'string') return;
        const previous = held?.text ?? value ?? legacyBefore;
        // This compare and the write share one transaction, including across browser tabs.
        if ((expected !== undefined && previous !== expected) || !current()) return;
        if (next === null) store.delete(PACKED_KEY);
        else store.put(next, PACKED_KEY);
        store.delete(KEY);
        applied = true;
      };
      tx.oncomplete = () => resolve({ applied, legacyBefore });
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    if (result.applied && result.legacyBefore !== null && legacy() === result.legacyBefore) {
      try {
        localStorage.removeItem(KEY);
      } catch {}
    }
    return result.applied;
  } catch {
    return false;
  } finally {
    db?.close();
  }
}
