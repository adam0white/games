import { DamagedSaveError, EarlierSaveError, type NativeSave, readNativeSave } from './native-notebook.ts';
import { fileMode } from './session-route.ts';

/** Names one write of the save. Another tab's write gives another name. */
export type SaveRevision = string | null;

export class SaveRevisionError extends Error {
  constructor() {
    super('The saved notebook changed in another tab. Reload to open the latest notebook.');
    this.name = 'SaveRevisionError';
  }
}

const DB = 'stairwell-native-notebook';
const STORE = 'notebook';
const KEY = 'week';
/** Where earlier versions kept a week, outside this database. */
const EARLIER_NOTEBOOK = 'stairwell:notebook';
const EARLIER_RECOVERY = 'stairwell-native-cast-v4';

let recoveryCleared = false;

type SaveRecord = { revision: string; save: NativeSave };
const revisionOf = (record: unknown): SaveRevision =>
  record === undefined ? null : String((record as Partial<SaveRecord> | null)?.revision);

let connection: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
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
  return connection;
}

function earlierNotebook(): boolean {
  try {
    return localStorage.getItem(EARLIER_NOTEBOOK) !== null;
  } catch {
    return false;
  }
}

/** The saved week, or null. A week that cannot continue is refused with EarlierSaveError or DamagedSaveError. */
export async function loadNativeSaved(onRead?: (revision: SaveRevision) => void): Promise<NativeSave | null> {
  if (fileMode === 'file') return null;
  const db = await open();
  const { record, count } = await new Promise<{ record: unknown; count: number }>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const record = tx.objectStore(STORE).get(KEY);
    const count = tx.objectStore(STORE).count();
    tx.oncomplete = () => resolve({ record: record.result, count: count.result });
    tx.onabort = () => reject(tx.error ?? new Error('The saved notebook could not be read.'));
  });
  onRead?.(revisionOf(record));
  if (record === undefined) {
    // Earlier versions used other keys here.
    if (count > 0 || earlierNotebook()) throw new EarlierSaveError();
    return null;
  }
  if (record === null || typeof record !== 'object')
    throw new DamagedSaveError(new Error('The save is not a record.'));
  return readNativeSave((record as Partial<SaveRecord>).save);
}

/** One record holds the whole save, so a save is either complete or absent. */
export async function saveNative(save: NativeSave, expected?: SaveRevision): Promise<SaveRevision> {
  if (fileMode === 'file') throw new Error('Saved-file play cannot write the normal save.');
  const db = await open();
  const revision = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    let failure: unknown;
    const current = store.get(KEY);
    current.onsuccess = () => {
      if (expected !== undefined && expected !== revisionOf(current.result)) {
        failure = new SaveRevisionError();
        tx.abort();
        return;
      }
      try {
        // This also removes a week from an earlier version, once a new one is kept.
        store.clear();
        store.put({ revision, save } satisfies SaveRecord, KEY);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('The notebook could not be saved.'));
  });
  if (earlierNotebook()) localStorage.removeItem(EARLIER_NOTEBOOK);
  if (!recoveryCleared) {
    recoveryCleared = true;
    indexedDB.deleteDatabase(EARLIER_RECOVERY);
  }
  return revision;
}

export async function clearNativeSaved(): Promise<void> {
  if (fileMode === 'file') throw new Error('Saved-file play cannot clear the normal save.');
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('The notebook could not be cleared.'));
  });
}
