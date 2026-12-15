/**
 * The saved kitchen. One record holds the game's state and the framework's copy of the run from the same
 * moment, so Resume opens it at once and never plays the story again.
 *
 * Every write names the record it follows. When another window has saved since, the write is refused: two
 * windows of one kitchen would otherwise replace each other's evenings.
 */
import type { RunCopy } from '@adam0white/human-framework';
import type { KitchenRunHost } from '../sim/hf4-run.ts';

/** What the game hands over: everything but the run's long text travels as plain data. */
export interface Saved<T> {
  host: T;
  people: string[];
  run: KitchenRunHost;
  copy: RunCopy;
}
interface Stamp {
  kitchen: string;
  revision: number;
}
interface Stored<T> extends Omit<Saved<T>, 'copy'> {
  stamp: Stamp;
  copy: Omit<RunCopy, 'body'>;
  /** The run's text, compressed unless the page was closing. */
  body: ArrayBuffer | string;
}
export interface Write<T> {
  record: Stored<T>;
  /** The record this one follows. `null` replaces whatever is there: the player chose to. */
  after: Stamp | null;
  /** Set when a Sunday opens: the same moment is kept for turning back. */
  page?: number;
  /** The Sundays that still belong to this story. Others are deleted. */
  pages: readonly number[];
}
export interface KitchenStorage<T> {
  read(page?: number): Promise<Stored<T> | null>;
  /** False when the stored record is not the one this write follows. */
  write(value: Write<T>): Promise<boolean>;
  /** Whether this device holds a save from before kitchens were kept whole. */
  earlier(): Promise<boolean>;
}

const KITCHEN = 'kitchen';
const pageKey = (week: number) => `sunday:${week}`;
const sameStamp = (a: Stamp | undefined, b: Stamp) =>
  !!a && a.kitchen === b.kitchen && a.revision === b.revision;

export function indexedKitchenStorage<T>(): KitchenStorage<T> {
  let db: Promise<IDBDatabase> | undefined;
  const open = () => {
    db ??= new Promise<IDBDatabase>((resolve, reject) => {
      // The name and both stores date from the earlier save. Its records stay where they are.
      const request = indexedDB.open('pass-journal', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('head');
        request.result.createObjectStore('chunks', { keyPath: ['lineage', 'first'] });
      };
      request.onsuccess = () => {
        request.result.onclose = () => {
          db = undefined;
        };
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Saved game storage is blocked.'));
    });
    // One failure must not refuse every later save.
    db.catch(() => {
      db = undefined;
    });
    return db;
  };
  const get = async <V>(read: (heads: IDBObjectStore) => IDBRequest<V>) => {
    const database = await open();
    return new Promise<V>((resolve, reject) => {
      const tx = database.transaction('head', 'readonly');
      const request = read(tx.objectStore('head'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? new Error('Save read aborted.'));
    });
  };
  return {
    read: async (page) =>
      (await get<Stored<T> | undefined>((heads) =>
        heads.get(page === undefined ? KITCHEN : pageKey(page)),
      )) ?? null,
    earlier: async () => (await get((heads) => heads.getKey('current'))) !== undefined,
    async write({ record, after, page, pages }) {
      const database = await open();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('head', 'readwrite');
        const heads = tx.objectStore('head');
        const previous = heads.get(KITCHEN);
        const keys = heads.getAllKeys();
        let written = false;
        keys.onsuccess = () => {
          if (after && !sameStamp((previous.result as Stored<T> | undefined)?.stamp, after)) return;
          heads.put(record, KITCHEN);
          if (page !== undefined) heads.put(record, pageKey(page));
          const kept = new Set(pages.map(pageKey));
          for (const key of keys.result)
            if (typeof key === 'string' && key.startsWith('sunday:') && !kept.has(key)) heads.delete(key);
          written = true;
        };
        tx.oncomplete = () => resolve(written);
        tx.onabort = () => reject(tx.error ?? new Error('Save write aborted.'));
      });
    },
  };
}

/** The browser compresses off the page's own thread. */
async function pack(body: string): Promise<ArrayBuffer | string> {
  if (typeof CompressionStream === 'undefined') return body;
  return new Response(new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
}
async function unpack(body: ArrayBuffer | string): Promise<string> {
  if (typeof body === 'string') return body;
  return new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

export interface Capture<T> extends Saved<T> {
  page?: number;
  pages: readonly number[];
}
export type SaveResult = 'saved' | 'failed' | 'elsewhere';

export class Autosave<T> {
  /** The record this page last read or wrote. */
  private stamp: Stamp | null = null;
  private replacing = false;
  private tail: Promise<unknown> = Promise.resolve();
  constructor(private storage: KitchenStorage<T>) {}

  async read(page?: number): Promise<{ host: T; open: () => Promise<Saved<T>> } | null> {
    await this.tail;
    const stored = await this.storage.read(page);
    if (!stored) {
      if (page === undefined) this.stamp = null;
      return null;
    }
    if (page === undefined) this.stamp = stored.stamp;
    return {
      host: stored.host,
      open: async () => ({
        host: stored.host,
        people: stored.people,
        run: stored.run,
        copy: { ...stored.copy, body: await unpack(stored.body) },
      }),
    };
  }
  earlier() {
    return this.storage.earlier();
  }
  /** The player chose to put a new kitchen in place of the saved one. */
  replace() {
    this.replacing = true;
  }
  /** `closing` writes at once, uncompressed: the page may not live long enough to compress. */
  write(capture: () => Capture<T> | null, closing = false): Promise<SaveResult> {
    const work = async (): Promise<SaveResult> => {
      try {
        const value = capture();
        if (!value) return 'saved';
        const fresh = this.replacing || !this.stamp;
        const after = fresh ? null : this.stamp;
        const stamp = after
          ? { kitchen: after.kitchen, revision: after.revision + 1 }
          : { kitchen: crypto.randomUUID(), revision: 1 };
        const { body, ...copy } = value.copy;
        const { page, pages, host, people, run } = value;
        const record = { stamp, host, people, run, copy, body: closing ? body : await pack(body) };
        if (!(await this.storage.write({ record, after, pages, ...(page === undefined ? {} : { page }) })))
          return 'elsewhere';
        this.stamp = stamp;
        if (fresh) this.replacing = false;
        return 'saved';
      } catch (error) {
        console.error('The kitchen could not be saved', error);
        return 'failed';
      }
    };
    const result = this.tail.then(work);
    this.tail = result;
    return result;
  }
}
