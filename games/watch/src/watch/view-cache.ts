/**
 * A disposable copy of what a saved page looks like, so a page that takes long to open can be read at once while it
 * is rebuilt. This file knows nothing of any game: a page is an id and its saved text, a view is plain JSON data.
 *
 * A view is only a picture. It is never played on, and the save stays the only authority. It is given back only if it
 * belongs to exactly this saved text (SHA-256), these marks (the rules and the build that made it) and its own
 * checksum. Anything else (no entry, an older save, a newer build, damage, no storage, no hashing outside a secure
 * page) gives null, and the caller opens the page as if this file did not exist.
 *
 * It has its own IndexedDB database. The saves' database keeps its version and its stores, and deleting this one
 * loses nothing.
 */

/** The SHA-256 of a text, or null where the browser offers none. */
export async function digest(text: string): Promise<string | null> {
  try {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

interface Entry {
  page: string;
  /** The digest of the saved text this view was drawn from. */
  save: string;
  /** What else must be the same: the rules, the build. */
  marks: string;
  /** The view as JSON. */
  view: string;
  /** The digest of everything above. */
  sum: string;
}

const STORE = 'views';
/** A page never waits longer than this for its view. */
const PATIENCE_MS = 1000;
const sumOf = (e: Omit<Entry, 'sum'>) => digest(JSON.stringify([e.page, e.save, e.marks, e.view]));

function settled<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export class ViewCache {
  private readonly name: string;
  private readonly marks: string;
  private opening: Promise<IDBDatabase> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  /** `name` is this cache's own database. `marks` names the rules and the build: another value sees no entry. */
  constructor(name: string, marks: readonly (string | number)[]) {
    this.name = name;
    this.marks = JSON.stringify(marks);
  }

  private db(): Promise<IDBDatabase> {
    this.opening ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(this.name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'page' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('blocked'));
    });
    return this.opening;
  }

  /** The view of this page as JSON, or null if there is none that can be trusted. `save` is its text's digest. */
  async read(page: string, save: string | null): Promise<string | null> {
    if (save === null) return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(resolve, PATIENCE_MS, null);
    });
    const view = await Promise.race([this.find(page, save), late]);
    clearTimeout(timer);
    return view;
  }

  private async find(page: string, save: string): Promise<string | null> {
    try {
      await this.queue;
      const db = await this.db();
      const e: Partial<Entry> | undefined = await settled(
        db.transaction(STORE, 'readonly').objectStore(STORE).get(page),
      );
      if (!e || e.page !== page || e.save !== save || e.marks !== this.marks || typeof e.view !== 'string')
        return null;
      return e.sum === (await sumOf({ page, save, marks: e.marks, view: e.view })) ? e.view : null;
    } catch {
      return null;
    }
  }

  /** Keeps a view of the page just saved. Resolves false, and nothing else happens, if it could not be kept. */
  write(page: string, save: string | null, view: string): Promise<boolean> {
    if (save === null) return Promise.resolve(false);
    const job = this.queue.then(async () => {
      try {
        const entry = { page, save, marks: this.marks, view };
        const sum = await sumOf(entry);
        if (sum === null) return false;
        const tx = (await this.db()).transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put({ ...entry, sum } satisfies Entry);
        await done(tx);
        return true;
      } catch {
        return false;
      }
    });
    this.queue = job;
    return job;
  }

  /** Drops the views of pages that are no longer saved. */
  keepOnly(pages: readonly string[]): Promise<void> {
    const job = this.queue.then(async () => {
      try {
        const store = (await this.db()).transaction(STORE, 'readwrite').objectStore(STORE);
        for (const key of await settled(store.getAllKeys()))
          if (!pages.includes(String(key))) store.delete(key);
        await done(store.transaction);
      } catch {
        // Housekeeping only.
      }
    });
    this.queue = job;
    return job;
  }
}
