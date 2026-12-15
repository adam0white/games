import type {
  DeepReadonly,
  RunJournalChunk,
  RunJournalHead,
  RunJournalOpening,
} from '@adam0white/human-framework';
import { canonicalPersona } from '@adam0white/lab-client';
import {
  type NativeJournalSnapshot,
  type NativeNotebook,
  notebookEnvelope,
  notebookFromJournal,
  readNativeNotebook,
} from './native-notebook.ts';
import { fileMode } from './session-route.ts';

export interface NativeStore {
  get(): Promise<unknown>;
  put(value: NativeNotebook): Promise<void>;
  clear(): Promise<void>;
}

export type SaveRevision = string | null;
type IndexedRead = {
  value: unknown;
  revision: SaveRevision;
  checkpoint?: 'pending' | 'verified' | 'recovered';
};
export type IndexedReadMode = 'read' | 'fast' | { verify: SaveRevision };

export class SaveRevisionError extends Error {
  constructor() {
    super('The saved notebook changed in another tab. Reload to open the latest notebook.');
    this.name = 'SaveRevisionError';
  }
}

export class LegacyNativeSaveError extends Error {
  constructor() {
    super('An old save cannot be opened by this game version. Keep the old save and start fresh.');
    this.name = 'LegacyNativeSaveError';
  }
}

/** A successful read found a record this version cannot open. Keep the original
 * value separate from validated notebooks so recovery never invents a run. */
export class UnreadableNativeSaveError extends Error {
  readonly raw: unknown;
  constructor(
    raw: unknown,
    cause: unknown,
    readonly revision?: SaveRevision,
  ) {
    super(
      'The saved notebook cannot be opened by this version. Keep the original notebook and start fresh.',
      { cause },
    );
    this.name = 'UnreadableNativeSaveError';
    this.raw = raw;
  }
}

export function createNativeStorage(options: {
  store: () => NativeStore;
  fileMode: () => boolean;
  legacy: () => string | null;
}) {
  return {
    async loadNativeSaved(): Promise<NativeNotebook | null> {
      if (options.fileMode()) return null;
      const value = await options.store().get();
      if (value === undefined) {
        if (options.legacy() !== null) throw new LegacyNativeSaveError();
        return null;
      }
      try {
        return readNativeNotebook(value);
      } catch (cause) {
        throw new UnreadableNativeSaveError(value, cause);
      }
    },
    async saveNativeSaved(notebook: NativeNotebook): Promise<void> {
      if (options.fileMode()) throw new Error('Saved-file play cannot write the normal save.');
      const valid = readNativeNotebook(notebook);
      await options.store().put(valid);
    },
    async clearNativeSaved(): Promise<void> {
      if (options.fileMode()) throw new Error('Saved-file play cannot clear the normal save.');
      await options.store().clear();
    },
  };
}

const DB = 'stairwell-native-notebook';
const STORE = 'notebook';
const KEY = 'current';
type JournalRecord = {
  format: 'stairwell-journal/1';
  opening: DeepReadonly<RunJournalOpening>;
  head: RunJournalHead;
  world: NativeJournalSnapshot['world'];
  receipts?: unknown;
  checkpoint?: { digest: string; archive: NativeJournalSnapshot['archive'] };
};
const chunkKey = (digest: string) => `journal:${digest}`;
const isJournalRecord = (record: unknown): record is JournalRecord =>
  record !== null && typeof record === 'object' && (record as JournalRecord).format === 'stairwell-journal/1';
function revisionOf(record: unknown): SaveRevision {
  if (record === undefined) return null;
  if (!isJournalRecord(record)) return JSON.stringify(record);
  // Installing or repairing a derived cache never changes a save's revision.
  const { checkpoint: _checkpoint, ...head } = record;
  return JSON.stringify(head);
}

function checkpointOf(record: JournalRecord, archive: NativeJournalSnapshot['archive']) {
  return { digest: record.head.digest, archive };
}

function cachedNotebook(record: JournalRecord): NativeNotebook | undefined {
  try {
    const checkpoint = record.checkpoint;
    if (
      !checkpoint ||
      checkpoint.digest !== record.head.digest ||
      checkpoint.archive.current.at !== record.head.at ||
      checkpoint.archive.current.counters.nextTransaction !== record.head.ordinal + 1 ||
      canonicalPersona(checkpoint.archive.initial) !== canonicalPersona(record.opening.initial)
    )
      return;
    return readNativeNotebook(notebookEnvelope(record.world, record.receipts, checkpoint.archive));
  } catch {
    // A cache can be discarded whenever its journal can still be read.
  }
}

async function repairCheckpoint(
  revision: SaveRevision,
  archive: NativeJournalSnapshot['archive'],
): Promise<void> {
  const db = await open();
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readwrite'),
      store = tx.objectStore(STORE),
      request = store.get(KEY);
    request.onsuccess = () => {
      const record: unknown = request.result;
      try {
        if (isJournalRecord(record) && revision === revisionOf(record))
          store.put({ ...record, checkpoint: checkpointOf(record, archive) }, KEY);
      } catch {
        tx.abort();
      }
    };
    // A quota or storage failure can leave the journal usable without its cache.
    tx.oncomplete = tx.onabort = () => resolve();
  });
}

export async function loadIndexedDirect(mode: IndexedReadMode = 'read'): Promise<IndexedRead> {
  const db = await open();
  const read = await new Promise<
    IndexedRead | { recovered: IndexedRead; archive: NativeJournalSnapshot['archive'] }
  >((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly'),
      store = tx.objectStore(STORE);
    const current = store.get(KEY);
    let revision: SaveRevision;
    let record: unknown;
    let cached: NativeNotebook | undefined;
    let keys: IDBRequest<IDBValidKey[]> | undefined;
    let values: IDBRequest<unknown[]> | undefined;
    current.onsuccess = () => {
      record = current.result;
      try {
        revision = revisionOf(record);
      } catch (cause) {
        reject(new UnreadableNativeSaveError(record, cause));
        return;
      }
      if (!isJournalRecord(record) || (typeof mode === 'object' && revision !== mode.verify)) return;
      cached = cachedNotebook(record);
      if (cached && mode === 'fast') return;
      keys = store.getAllKeys();
      values = store.getAll();
    };
    tx.oncomplete = () => {
      if (typeof mode === 'object' && revision !== mode.verify) {
        resolve({ value: undefined, revision });
        return;
      }
      if (!isJournalRecord(record) || !keys || !values) {
        resolve(cached ? { value: cached, revision, checkpoint: 'pending' } : { value: record, revision });
        return;
      }
      const records = values.result;
      const raw = {
        record,
        entries: keys.result.map((key, index) => [key, records[index]]),
      };
      try {
        const entries = new Map(raw.entries as [IDBValidKey, unknown][]);
        const chunks: RunJournalChunk[] = [];
        let digest = record.head.digest;
        while (digest !== record.opening.digest) {
          if (chunks.length > record.head.ordinal) throw Error('Invalid journal chain.');
          const chunk = entries.get(chunkKey(digest)) as RunJournalChunk | undefined;
          if (!chunk || chunk.digest !== digest) throw Error('Missing journal chunk.');
          chunks.push(chunk);
          digest = chunk.previous;
        }
        const rebuilt = notebookFromJournal(record.world, record.receipts, {
          opening: record.opening,
          chunks: chunks.reverse(),
          head: record.head,
        });
        const archive = rebuilt.engine.archive;
        if (cached && canonicalPersona(cached.engine.archive) === canonicalPersona(archive))
          resolve({
            value: typeof mode === 'object' ? undefined : rebuilt,
            revision,
            checkpoint: 'verified',
          });
        else resolve({ recovered: { value: rebuilt, revision, checkpoint: 'recovered' }, archive });
      } catch (cause) {
        reject(new UnreadableNativeSaveError(raw, cause, revision));
      }
    };
    tx.onabort = () => reject(tx.error ?? new Error('Native save transaction aborted.'));
    tx.onerror = () => reject(tx.error ?? new Error('Native save transaction failed.'));
  });
  if (!('recovered' in read)) return read;
  await repairCheckpoint(read.recovered.revision, read.archive);
  return read.recovered;
}

async function loadIndexed(mode: IndexedReadMode = 'read'): Promise<IndexedRead> {
  if (typeof Worker === 'undefined') return loadIndexedDirect(mode);
  const worker = new Worker(new URL('./native-storage.worker.ts', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    worker.onmessage = (
      event: MessageEvent<{
        ok: boolean;
        value?: IndexedRead;
        raw?: unknown;
        revision?: SaveRevision;
        unreadable?: boolean;
        error?: string;
      }>,
    ) => {
      worker.terminate();
      if (event.data.ok && event.data.value) resolve(event.data.value);
      else if (event.data.unreadable)
        reject(
          new UnreadableNativeSaveError(event.data.raw, new Error(event.data.error), event.data.revision),
        );
      else reject(new Error(event.data.error || 'Native save could not be read.'));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || 'Native save worker failed.'));
    };
    worker.onmessageerror = () => {
      worker.terminate();
      reject(new Error('Native save worker response could not be read.'));
    };
    worker.postMessage(mode);
  });
}

/** The head, host snapshot, and newly appended chunk commit in one transaction. */
export async function saveNativeJournal(
  snapshot: NativeJournalSnapshot,
  expected?: SaveRevision,
): Promise<SaveRevision> {
  if (fileMode === 'file') throw new Error('Saved-file play cannot write the normal save.');
  try {
    return await commitNativeJournal(snapshot, expected, true);
  } catch (error) {
    if (!(error instanceof Error) || error.name !== 'QuotaExceededError') throw error;
    return commitNativeJournal(snapshot, expected, false);
  }
}

async function commitNativeJournal(
  snapshot: NativeJournalSnapshot,
  expected: SaveRevision | undefined,
  withCheckpoint: boolean,
): Promise<SaveRevision> {
  const db = await open();
  return new Promise<SaveRevision>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite'),
      store = tx.objectStore(STORE);
    let failure: unknown;
    let revision: SaveRevision = null;
    const current = store.get(KEY);
    current.onsuccess = () => {
      const { opening, chunk, head } = snapshot.journal;
      const prior: unknown = current.result;
      const previous = isJournalRecord(prior) ? prior : undefined;
      if (expected !== undefined) {
        try {
          if (expected !== revisionOf(prior)) throw new SaveRevisionError();
        } catch {
          failure = new SaveRevisionError();
          tx.abort();
          return;
        }
      }
      const base = opening
        ? {
            lineage: opening.digest,
            digest: opening.digest,
            ordinal: 0,
            at: opening.initial.spec.start,
          }
        : previous?.head;
      const savedOpening = opening ?? previous?.opening;
      if (
        !savedOpening ||
        !base ||
        (chunk
          ? chunk.previous !== base.digest ||
            chunk.lineage !== base.lineage ||
            chunk.first !== base.ordinal + 1 ||
            head.digest !== chunk.digest ||
            head.ordinal !== chunk.last ||
            head.at !== chunk.at ||
            head.lineage !== chunk.lineage
          : JSON.stringify(head) !== JSON.stringify(base))
      ) {
        failure = new Error('The saved journal head changed before this save.');
        tx.abort();
        return;
      }
      try {
        if (opening) store.clear();
        if (chunk) store.put(chunk, chunkKey(chunk.digest));
        const record: JournalRecord = {
          format: 'stairwell-journal/1',
          opening: savedOpening,
          head,
          world: snapshot.world,
          ...(snapshot.receipts === undefined ? {} : { receipts: snapshot.receipts }),
          ...(withCheckpoint ? { checkpoint: { digest: head.digest, archive: snapshot.archive } } : {}),
        };
        revision = revisionOf(record);
        store.put(record, KEY);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(revision);
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Native journal transaction aborted.'));
  });
}
let connection: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      let failed = false;
      const request = indexedDB.open(DB, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onerror = () => {
        failed = true;
        reject(request.error);
      };
      request.onblocked = () => {
        failed = true;
        reject(new Error('Native save database is blocked.'));
      };
      request.onsuccess = () => {
        const db = request.result;
        if (failed) {
          db.close();
          return;
        }
        db.onversionchange = () => {
          db.close();
          connection = undefined;
        };
        resolve(db);
      };
    }).catch((error: unknown) => {
      connection = undefined;
      throw error;
    });
  }
  return connection as Promise<IDBDatabase>;
}
async function operation<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error ?? request.error ?? new Error('Native save transaction aborted.'));
    tx.onerror = () => reject(tx.error ?? request.error ?? new Error('Native save transaction failed.'));
  });
}
const indexedStore: NativeStore = {
  get: async () => (await loadIndexed()).value,
  put: async (value) => {
    await operation('readwrite', (store) => store.put(value, KEY));
  },
  clear: async () => {
    await operation('readwrite', (store) => store.clear());
  },
};
const normal = createNativeStorage({
  store: () => indexedStore,
  fileMode: () => fileMode === 'file',
  legacy: () => localStorage.getItem('stairwell:notebook'),
});
export async function loadNativeSaved(
  onRead?: (revision: SaveRevision) => void,
  onCheckpoint?: (verify: () => Promise<NativeNotebook | null>) => void,
): Promise<NativeNotebook | null> {
  if (fileMode === 'file') return null;
  try {
    const { value, revision, checkpoint } = await loadIndexed(onCheckpoint ? 'fast' : 'read');
    onRead?.(revision);
    if (value === undefined) {
      if (localStorage.getItem('stairwell:notebook') !== null) throw new LegacyNativeSaveError();
      return null;
    }
    if (checkpoint === 'pending')
      onCheckpoint?.(async () => {
        const checked = await loadIndexed({ verify: revision });
        if (checked.revision !== revision) throw new SaveRevisionError();
        return checked.checkpoint === 'recovered' ? (checked.value as NativeNotebook) : null;
      });
    if (checkpoint) return value as NativeNotebook;
    try {
      return readNativeNotebook(value);
    } catch (cause) {
      throw new UnreadableNativeSaveError(value, cause, revision);
    }
  } catch (error) {
    if (error instanceof UnreadableNativeSaveError && error.revision !== undefined) onRead?.(error.revision);
    throw error;
  }
}
export const { saveNativeSaved, clearNativeSaved } = normal;
