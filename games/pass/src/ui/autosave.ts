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
  /** A Sunday that opened since the last write, kept for turning back. Usually the same moment as `record`. */
  page?: { week: number; record: Stored<T> };
  /** The Sundays that still belong to this story. Others are deleted. */
  pages: readonly number[];
  /** The window that writes. */
  by: string;
}
/**
 * What a closing page leaves. The page is gone before it could read the stored record and then write, so this is
 * one write under its own key, and whoever reads it next checks it against the stored record.
 */
export interface Held<T> {
  record: Stored<T>;
  /** The records it may follow: the last one confirmed, and one that was on its way. Empty for a new kitchen. */
  after: readonly Stamp[];
  page?: { week: number; record: Stored<T> };
  by: string;
}
export interface KitchenStorage<T> {
  read(page?: number): Promise<Stored<T> | null>;
  /** Must reach the device without another step from the page. */
  hold(value: Held<T>): Promise<void>;
  /** False when the stored record is not the one this write follows. */
  write(value: Write<T>): Promise<boolean>;
  /** Whether this device holds a save from before kitchens were kept whole. */
  earlier(): Promise<boolean>;
}

const KITCHEN = 'kitchen';
const CLOSING = 'closing';
const pageKey = (week: number) => `sunday:${week}`;
const sameStamp = (a: Stamp | undefined, b: Stamp) =>
  !!a && a.kitchen === b.kitchen && a.revision === b.revision;

/** What the closing page left, unless another window has saved since. */
export function current<T>(head: Stored<T> | undefined, held: Held<T> | undefined): Held<T> | undefined {
  return held && (!held.after.length || held.after.some((stamp) => sameStamp(head?.stamp, stamp)))
    ? held
    : undefined;
}
/** Whether a write follows the latest record, so that no window replaces what another one saved. */
export function follows<T>(head: Stored<T> | undefined, held: Held<T> | undefined, value: Write<T>): boolean {
  if (!value.after) return true;
  const last = current(head, held);
  if (last && sameStamp(last.record.stamp, value.after)) return true;
  return (!last || last.by === value.by) && sameStamp(head?.stamp, value.after);
}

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
  const get = async <V>(read: (heads: IDBObjectStore) => () => V) => {
    const database = await open();
    return new Promise<V>((resolve, reject) => {
      const tx = database.transaction('head', 'readonly');
      const result = read(tx.objectStore('head'));
      tx.oncomplete = () => resolve(result());
      tx.onabort = () => reject(tx.error ?? new Error('Save read aborted.'));
    });
  };
  return {
    read: (page) =>
      get((heads) => {
        const head: IDBRequest<Stored<T> | undefined> = heads.get(KITCHEN);
        const closing: IDBRequest<Held<T> | undefined> = heads.get(CLOSING);
        const turned: IDBRequest<Stored<T> | undefined> | null =
          page === undefined ? null : heads.get(pageKey(page));
        return () => {
          const held = current(head.result, closing.result);
          if (!turned) return held?.record ?? head.result ?? null;
          return (held?.page?.week === page ? held?.page?.record : turned.result) ?? null;
        };
      }),
    earlier: () =>
      get((heads) => {
        const key = heads.getKey('current');
        return () => key.result !== undefined;
      }),
    async hold(value) {
      const database = await open();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('head', 'readwrite');
        tx.objectStore('head').put(value, CLOSING);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error('Save write aborted.'));
        tx.commit?.();
      });
    },
    async write(value) {
      const { record, page, pages } = value;
      const database = await open();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('head', 'readwrite');
        const heads = tx.objectStore('head');
        const head: IDBRequest<Stored<T> | undefined> = heads.get(KITCHEN);
        const closing: IDBRequest<Held<T> | undefined> = heads.get(CLOSING);
        const keys = heads.getAllKeys();
        let written = false;
        keys.onsuccess = () => {
          if (!follows(head.result, closing.result, value)) return;
          heads.put(record, KITCHEN);
          for (const turned of [current(head.result, closing.result)?.page, page])
            if (turned && pages.includes(turned.week)) heads.put(turned.record, pageKey(turned.week));
          heads.delete(CLOSING);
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
export async function unpack(body: ArrayBuffer | string): Promise<string> {
  if (typeof body === 'string') return body;
  return new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

export interface Capture<T> extends Saved<T> {
  page?: number;
  pages: readonly number[];
}
function stored<T>(value: Capture<T>, stamp: Stamp, packed?: ArrayBuffer | string): Stored<T> {
  const { host, people, run } = value;
  const { body, ...copy } = value.copy;
  return { stamp, host, people, run, copy, body: packed ?? body };
}
export type SaveResult = 'saved' | 'failed' | 'elsewhere';

export class Autosave<T> {
  /** The record this page last read or wrote. */
  private stamp: Stamp | null = null;
  private replacing = false;
  /** Counts the saves taken, so that an older one can tell that a newer one has overtaken it. */
  private turn = 0;
  /** The record on its way to the device. */
  private writing: Stamp | null = null;
  /** A Sunday that is not on the device yet. A save that overtakes its own save takes it along. */
  private sunday: { week: number; of: Capture<T> } | null = null;
  /** The highest revision this window gave out. A closing save takes one that the stored record never had. */
  private revision = 0;
  private readonly by = crypto.randomUUID();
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
    this.sunday = null;
  }
  /**
   * `closing` writes at once, uncompressed, and does not wait for a save that is still being compressed: the page
   * may not live long enough for either. That earlier save is then out of date and is not written.
   */
  write(capture: () => Capture<T> | null, closing = false): Promise<SaveResult> {
    const work = async (): Promise<SaveResult> => {
      try {
        const value = capture();
        if (!value) return 'saved';
        const turn = ++this.turn;
        const fresh = this.replacing || !this.stamp;
        const { page, pages } = value;
        if (page !== undefined) this.sunday = { week: page, of: value };
        const packed = closing ? value.copy.body : await pack(value.copy.body);
        if (turn !== this.turn) return 'saved';
        // A write the device has not confirmed yet comes first there, so this one follows it.
        const after = fresh && !this.writing ? null : (this.writing ?? this.stamp);
        const revision = Math.max(after?.revision ?? 0, this.revision) + 1;
        const stamp = { kitchen: after?.kitchen ?? crypto.randomUUID(), revision };
        this.revision = revision;
        const record = stored(value, stamp, packed);
        const sunday = this.sunday;
        const turned = sunday && {
          week: sunday.week,
          record: sunday.of === value ? record : stored(sunday.of, stamp),
        };
        const sundayPage = turned ? { page: turned } : {};
        if (closing) {
          const may = after ? [this.writing, this.stamp].filter((one) => one !== null) : [];
          await this.storage.hold({ record, after: may, by: this.by, ...sundayPage });
          return 'saved';
        }
        this.writing = stamp;
        const written = await this.storage
          .write({ record, after, pages, by: this.by, ...sundayPage })
          .finally(() => {
            if (this.writing === stamp) this.writing = null;
          });
        if (!written) return 'elsewhere';
        this.stamp = stamp;
        if (this.sunday === sunday) this.sunday = null;
        if (fresh) this.replacing = false;
        return 'saved';
      } catch (error) {
        console.error('The kitchen could not be saved', error);
        return 'failed';
      }
    };
    const result = closing ? work() : this.tail.then(work);
    this.tail = Promise.all([this.tail, result]);
    return result;
  }
}
