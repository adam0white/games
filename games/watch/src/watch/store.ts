/**
 * The chronicle's saved pages, kept in IndexedDB from the worker (spec §6: the chronicle is the menu, volumes are
 * the save slots, no rewind within a volume). Each kept page is the run's whole state with its people in it, and the
 * input log (`Snapshot`), gzipped where the browser can. Opening one lives nothing again.
 *
 * A page is a line that names its format and its SHA-256, and then the snapshot. A page that does not fit its checksum
 * is damaged and counts as gone. The format, the rules (`scenario`) and the framework build (`engine`) each have their
 * own version, and a page of another version is old: it is listed as such and never opened.
 *
 * Four kinds of page per chronicle.
 * - `auto`, the running page: one per chronicle, written often (after inputs, every few real seconds while the
 *   clock runs, when the chronicle opens and when the tab is hidden), so little is lost on a reload. "Continue"
 *   always opens this page: there is no going back to an earlier page of the same chronicle.
 * - `night`, the last dusk. A night that fails is gone back to from here.
 * - `season`, a backup taken as each season opens. Only the last two are kept, and only to open the chronicle if
 *   its running page cannot be read. Explicit recovery can open a locally owned backup; it replaces later local progress without claiming new heads.
 * - `volume`, kept when a volume closes: the book on the shelf. It is never pruned while its chronicle is kept.
 *   Taking up a closed volume starts a *new* chronicle from that page; the old chronicle stays as it was.
 *
 * Every storage call is wrapped: without IndexedDB (a private window, blocked site data, a preview) the game plays
 * on and the shelf simply has nothing to load. Saving never touches the run: the snapshot text is taken
 * synchronously between minutes and written in the background, one write at a time.
 */
import { FRAMEWORK_PACKAGE_VERSION as ENGINE } from '../shared/playtest.ts';
import { type Snapshot, WATCH_SCENARIO_VERSION } from './sim/run.ts';

export interface PageInfo {
  /** `${chronicle}:auto`, `${chronicle}:night`, `${chronicle}:${year}:${season}` or `${chronicle}:vol:${n}`. */
  id: string;
  /** Which chronicle (one per new game, and one per volume taken up again). */
  chronicle: string;
  kind: 'auto' | 'night' | 'season' | 'volume';
  /** Unique per committed write. Earlier pages have only savedAt. */
  stamp?: string;
  /** Computed from the actual local snapshot when listing, never an ownership grant. */
  castRecovery?: true;
  seed: number;
  year: number;
  /** The season or page the save was taken in, in words for the shelf. */
  when: string;
  /** What its granary holds and what its people need until the harvest, in sacks. */
  grain: number;
  need: number;
  /** Wall-clock time of the save (for ordering only; never part of the run). */
  savedAt: number;
  /** The versions it was written by. Any other than this build's is an old page (`old`). */
  format: number;
  scenario: number;
  engine: string;
  /** Computed when listing: this build cannot open it. */
  old?: true;
  /** A closed volume's book: its numeral, title and how its question ended. */
  volume?: { numeral: string; title: string; end: string | null };
}

/** Each live chronicle owns one cursor. A second tab with an earlier cursor must reopen. */
export type PageCursor = { stamp: string | null; conflict?: boolean };
const stampOf = (info: PageInfo | undefined) => (info ? (info.stamp ?? `old/${info.savedAt}`) : null);

const DB = 'night-watch-pages';
export const PAGE_FORMAT = 1;
/** Where earlier versions kept their pages. Those hold a log to be lived again, which this version cannot do. */
const OLD_DBS = ['night-watch', 'night-watch-views'];
const INFO = 'info';
const DATA = 'data';
/** Season backups kept per chronicle. */
const KEEP_SEASONS = 2;
/** Chronicles kept on the shelf; older ones are dropped whole. */
const KEEP_CHRONICLES = 4;

let opening: Promise<IDBDatabase | null> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function open(): Promise<IDBDatabase | null> {
  if (opening) return opening;
  opening = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(INFO)) db.createObjectStore(INFO, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(DATA)) db.createObjectStore(DATA);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

function done(tx: IDBTransaction): Promise<boolean> {
  return new Promise((resolve) => {
    tx.oncomplete = () => resolve(true);
    tx.onabort = () => resolve(false);
  });
}

function request<T>(req: IDBRequest<T>): Promise<T | null> {
  return new Promise((resolve) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

/** Historical gzip Blobs, the same gzip bytes, or plain text. */
type Packed = ArrayBuffer | Blob | string;

export async function digest(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

const PAGE_LINE = /^night-watch-page\/(\d+) ([0-9a-f]{64})\n/;
async function seal(text: string): Promise<string> {
  return `night-watch-page/${PAGE_FORMAT} ${await digest(text)}\n${text}`;
}
/** The snapshot in a kept page, or null if it is damaged. */
async function unseal(page: string): Promise<Snapshot | null> {
  const line = PAGE_LINE.exec(page);
  if (!line || Number(line[1]) !== PAGE_FORMAT) return null;
  const text = page.slice(line[0].length);
  return (await digest(text)) === line[2] ? (JSON.parse(text) as Snapshot) : null;
}

/** Gzips a page's text where the browser can (else keeps the text). */
export async function pack(text: string): Promise<Blob | string> {
  try {
    if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined') return text;
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    return await new Response(stream).blob();
  } catch {
    return text;
  }
}

export async function unpack(data: Packed): Promise<string | null> {
  try {
    if (typeof data === 'string') return data;
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  } catch {
    return null;
  }
}

/** Every saved page, newest first ([] without storage). */
export async function listPages(): Promise<PageInfo[]> {
  try {
    const db = await open();
    if (!db) return [];
    const all = await request(
      db.transaction(INFO, 'readonly').objectStore(INFO).getAll() as IDBRequest<PageInfo[]>,
    );
    return (all ?? [])
      .sort((a, b) => b.savedAt - a.savedAt)
      .map((p) =>
        p.format === PAGE_FORMAT && p.scenario === WATCH_SCENARIO_VERSION && p.engine === ENGINE
          ? p
          : { ...p, old: true as const },
      );
  } catch {
    return [];
  }
}

async function readPage(id: string, cursor?: PageCursor): Promise<Snapshot | null> {
  try {
    const db = await open();
    if (!db) return null;
    const tx = db.transaction([INFO, DATA], 'readonly');
    const dataRequest = request(tx.objectStore(DATA).get(id) as IDBRequest<Packed>);
    if (cursor) {
      const current = await request(
        tx.objectStore(INFO).get(`${id.split(':')[0]}:auto`) as IDBRequest<PageInfo | undefined>,
      );
      if (current === null) return null;
      cursor.stamp = stampOf(current);
    }
    const data = await dataRequest;
    if (data === null || data === undefined) return null;
    const text = await unpack(data);
    return text === null ? null : await unseal(text);
  } catch {
    return null;
  }
}

/**
 * A saved page's snapshot, or null if it is gone, damaged or storage is unavailable. A chronicle's running page that
 * cannot be read falls back to its last dusk, and then to its newest season backup.
 */
export async function loadPage(id: string, cursor?: PageCursor): Promise<Snapshot | null> {
  await queue.catch(() => {});
  const page = await readPage(id, cursor);
  if (page || !id.endsWith(':auto')) return page;
  const chronicle = id.slice(0, -':auto'.length);
  const pages = (await listPages()).filter((p) => !p.old && p.chronicle === chronicle);
  for (const kind of ['night', 'season']) {
    for (const p of pages) {
      if (p.kind !== kind) continue;
      const backup = await readPage(p.id);
      if (backup) return backup;
    }
  }
  return null;
}

/** Whether this browser still holds a chronicle of an earlier version. Looking never creates the storage. */
export async function hasOldChronicle(): Promise<boolean> {
  if ((await listPages()).some((p) => p.old && p.kind === 'auto')) return true;
  return (await Promise.all(OLD_DBS.map(hasLegacyPage))).some(Boolean);
}
function hasLegacyPage(database: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(database);
      req.onupgradeneeded = () => req.transaction?.abort();
      req.onerror = (e) => {
        e.preventDefault();
        resolve(false);
      };
      req.onsuccess = () => {
        const db = req.result;
        const close = (found: boolean) => {
          db.close();
          resolve(found);
        };
        if (!db.objectStoreNames.contains(INFO)) return close(false);
        const count = db.transaction(INFO, 'readonly').objectStore(INFO).count();
        count.onsuccess = () => close(count.result > 0);
        count.onerror = () => close(false);
      };
    } catch {
      resolve(false);
    }
  });
}

async function write(
  db: IDBDatabase,
  infos: PageInfo[],
  data: Packed,
  cursor?: PageCursor,
): Promise<boolean> {
  const first = infos[0];
  if (!first || cursor?.conflict || infos.some((p) => p.chronicle !== first.chronicle)) return false;
  const tx = db.transaction([INFO, DATA], 'readwrite');
  const complete = done(tx);
  const stamp = crypto.randomUUID();
  const refuse = () => {
    try {
      tx.abort();
    } catch {
      /* A failed request already ended the transaction. */
    }
  };
  const put = () => {
    try {
      for (const info of infos) {
        tx.objectStore(INFO).put({ ...info, stamp });
        tx.objectStore(DATA).put(data, info.id);
      }
    } catch {
      // A synchronous clone failure does not automatically roll back its info writes.
      refuse();
    }
  };
  if (cursor) {
    // Compare and publish in the same transaction. Clock equality says nothing about ownership.
    const current = tx.objectStore(INFO).get(`${first.chronicle}:auto`);
    current.onsuccess = () => {
      if (stampOf(current.result) !== cursor.stamp) {
        cursor.conflict = true;
        refuse();
      } else put();
    };
  } else put();
  const ok = await complete;
  if (ok && cursor && infos.some((p) => p.kind === 'auto')) cursor.stamp = stamp;
  return ok;
}

/**
 * Queues a page to be written, under each of these names (the text is the snapshot as JSON, taken now). A write that
 * fails leaves the page that was there. Older season backups and chronicles
 * beyond the kept number are dropped after the write (`pruneIds`). Resolves false if nothing was kept.
 */
export function savePage(infos: PageInfo[], text: string, cursor?: PageCursor): Promise<boolean> {
  const job = queue.then(async () => {
    try {
      const db = await open();
      if (!db) return false;
      const data = await pack(await seal(text));
      // A rejected Blob can strand the transaction in private WebKit and block every
      // subsequent save, including a retry. Start with the supported gzip bytes.
      const bytes = typeof data === 'string' ? data : await data.arrayBuffer();
      if (!(await write(db, infos, bytes, cursor))) return false;
      const kept = infos.find((info) => info.kind === 'season' || info.kind === 'volume');
      if (kept) await prune(db, kept.chronicle);
      return true;
    } catch {
      return false;
    }
  });
  queue = job;
  return job;
}

/**
 * The pages to drop, given every page newest first and the chronicle being written: season backups beyond the last
 * two of that chronicle, and every page of chronicles beyond the newest few (the one being written always stays).
 * Closed volumes of a kept chronicle are never dropped.
 */
export function pruneIds(all: PageInfo[], current: string): string[] {
  // Other editions remain readable by their originating builds.
  all = all.filter((p) => !p.old);
  const drop: string[] = [];
  const seasons = all.filter((p) => p.chronicle === current && p.kind === 'season');
  for (const p of seasons.slice(KEEP_SEASONS)) drop.push(p.id);
  const chronicles: string[] = [current];
  for (const p of all) if (!chronicles.includes(p.chronicle)) chronicles.push(p.chronicle);
  for (const c of chronicles.slice(KEEP_CHRONICLES))
    for (const p of all) if (p.chronicle === c) drop.push(p.id);
  return drop;
}

async function prune(db: IDBDatabase, current: string): Promise<void> {
  try {
    const drop = pruneIds(await listPages(), current);
    if (drop.length === 0) return;
    const tx = db.transaction([INFO, DATA], 'readwrite');
    for (const id of drop) {
      tx.objectStore(INFO).delete(id);
      tx.objectStore(DATA).delete(id);
    }
    await done(tx);
  } catch {
    // Pruning is housekeeping: a failure leaves an extra page, nothing worse.
  }
}
