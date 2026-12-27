/** Current mounted snapshots round-trip through gzip and IndexedDB. The shelf preserves closed volumes,
 * bounds season backups and can recover an unreadable running page. File sessions never write native pages.
 */
import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { FRAMEWORK_PACKAGE_VERSION } from '../shared/playtest.ts';
import { endState, replay, WATCH_SCENARIO_VERSION, WatchRun } from './sim/run.ts';
import {
  listPages,
  loadPage,
  PAGE_FORMAT,
  type PageCursor,
  type PageInfo,
  pack,
  pruneIds,
  savePage,
  unpack,
} from './store.ts';

const page = (id: string, chronicle: string, kind: PageInfo['kind'], savedAt: number): PageInfo => ({
  id,
  chronicle,
  kind,
  seed: 1,
  year: 1,
  when: 'spring',
  savedAt,
  format: PAGE_FORMAT,
  scenario: WATCH_SCENARIO_VERSION,
  engine: FRAMEWORK_PACKAGE_VERSION,
  grain: 20,
  need: 14,
});

describe('Game 3 saves (G3-4)', () => {
  it('cold-restores an actual mounted run through the gzip and IndexedDB store and goes on as the run does', async () => {
    const first = new WatchRun(7);
    first.input({ k: 'start' });
    first.input({ k: 'begin' });
    for (let n = 0; n < 4; n++) first.step();
    expect(await savePage([page('c1:auto', 'c1', 'auto', 1)], first.snapshotText())).toBe(true);
    const snap = await loadPage('c1:auto');
    expect(snap).not.toBeNull();
    if (!snap) throw new Error('Missing stored snapshot');
    const resumed = WatchRun.resume(snap);
    resumed.step();
    first.step();
    expect(endState(resumed.state)).toEqual(endState(first.state));
    const exp = resumed.export();
    expect(endState(replay(exp))).toEqual(endState(resumed.state));
  }, 30000);

  it('gzip round-trips a page', async () => {
    const text = JSON.stringify({ a: 'x'.repeat(5000), b: [1, 2, 3] });
    const packed = await pack(text);
    expect(typeof packed).not.toBe('string');
    // Previously saved Blobs and the current raw bytes must both remain readable.
    expect(packed).toBeInstanceOf(Blob);
    expect(await unpack(packed)).toBe(text);
    expect(await unpack(await (packed as Blob).arrayBuffer())).toBe(text);
  });

  it('a browser that refuses a Blob still keeps the page, as bytes', async () => {
    const put = IDBObjectStore.prototype.put;
    const kept: unknown[] = [];
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      if (value instanceof Blob) throw new DOMException('refused', 'DataCloneError');
      if (value instanceof ArrayBuffer) kept.push(value);
      return put.call(this, value, key);
    };
    try {
      const run = new WatchRun(3);
      run.input({ k: 'start' });
      expect(await savePage([page('c8:auto', 'c8', 'auto', 7)], run.snapshotText())).toBe(true);
      expect(kept).toHaveLength(1);
      expect((await loadPage('c8:auto'))?.state.minute).toBe(run.state.minute);
    } finally {
      IDBObjectStore.prototype.put = put;
    }
  });

  it('rolls back both metadata and bytes if the browser refuses part of a grouped write', async () => {
    const auto = page('refuse:auto', 'refuse', 'auto', 1);
    const night = page('refuse:night', 'refuse', 'night', 1);
    const original = new WatchRun(4).snapshotText();
    expect(await savePage([auto, night], original)).toBe(true);
    const before = (await listPages()).filter((p) => p.chronicle === 'refuse');
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      if (key === night.id) throw new DOMException('refused', 'DataCloneError');
      return put.call(this, value, key);
    };
    try {
      expect(
        await savePage(
          [
            { ...auto, savedAt: 2 },
            { ...night, savedAt: 2 },
          ],
          new WatchRun(8).snapshotText(),
        ),
      ).toBe(false);
    } finally {
      IDBObjectStore.prototype.put = put;
    }
    expect((await listPages()).filter((p) => p.chronicle === 'refuse')).toEqual(before);
    for (const { id } of before) expect((await loadPage(id))?.seed).toBe(4);
  });
  it('lets one tab advance its queue and refuses the stale tab even at an identical wall time', async () => {
    const auto = page('tabs:auto', 'tabs', 'auto', 1000);
    const first: PageCursor = { stamp: null },
      other: PageCursor = { stamp: null };
    const run = new WatchRun(8);
    expect(await savePage([auto], run.snapshotText(), first)).toBe(true);
    await loadPage(auto.id, other);
    expect(other.stamp).toEqual(first.stamp);
    const initial = run.snapshotText();
    run.input({ k: 'start' });
    const dusk = run.snapshotText();
    run.input({ k: 'begin' });
    const night = run.snapshotText();
    expect(await Promise.all([savePage([auto], dusk, first), savePage([auto], night, first)])).toEqual([
      true,
      true,
    ]);
    expect(await savePage([auto], initial, other)).toBe(false);
    expect(other.conflict).toBe(true);
    const recovered: PageCursor = { stamp: null };
    expect((await loadPage(auto.id, recovered))?.state.phase).toBe('night');
    expect(recovered.stamp).toEqual(first.stamp);
    expect(await savePage([auto], night, recovered)).toBe(true);
  });
  it('prefers the last readable dusk to a newer season and skips old-format backups', async () => {
    const auto = page('backup:auto', 'backup', 'auto', 4);
    const night = page('backup:night', 'backup', 'night', 2);
    const season = page('backup:1:spring', 'backup', 'season', 3);
    const run = new WatchRun(12);
    run.input({ k: 'start' });
    expect(await savePage([night], run.snapshotText())).toBe(true);
    run.input({ k: 'begin' });
    expect(await savePage([season], run.snapshotText())).toBe(true);
    expect(await savePage([auto], 'broken')).toBe(true);
    expect((await loadPage(auto.id))?.state.phase).toBe('dusk');
    expect(await savePage([{ ...night, format: 0 }], '{}')).toBe(true);
    const cursor: PageCursor = { stamp: null };
    expect((await loadPage(auto.id, cursor))?.state.phase).toBe('night');
    expect(await savePage([auto], run.snapshotText(), cursor)).toBe(true);
  });
  it('keeps an older edition intact when current chronicles need pruning', async () => {
    const old = { ...page('old:auto', 'old', 'auto', -1), scenario: 31 };
    const text = JSON.stringify({ ...new WatchRun(32).snapshot(), scenario: 31 });
    expect(await savePage([old], text)).toBe(true);
    const current = Array.from({ length: 6 }, (_, i) => page('fresh' + i + ':auto', 'fresh' + i, 'auto', i));
    const all = await listPages();
    const kept = all.find((p) => p.id === old.id);
    expect(kept?.old).toBe(true);
    expect(pruneIds([...current, ...all], 'fresh5')).not.toContain(old.id);
    expect(
      await savePage([page('fresh5:1:summer', 'fresh5', 'season', 8)], new WatchRun(32).snapshotText()),
    ).toBe(true);
    expect((await loadPage(old.id))?.scenario).toBe(31);
  });

  it('the shelf keeps closed volumes and two season backups, and drops the oldest chronicles whole', () => {
    const all = [
      page('c5:auto', 'c5', 'auto', 50),
      page('c5:2:summer', 'c5', 'season', 49),
      page('c5:2:spring', 'c5', 'season', 48),
      page('c5:1:autumn', 'c5', 'season', 47),
      page('c5:vol:1', 'c5', 'volume', 46),
      page('c4:auto', 'c4', 'auto', 40),
      page('c3:auto', 'c3', 'auto', 30),
      page('c2:auto', 'c2', 'auto', 20),
      page('c1:auto', 'c1', 'auto', 10),
      page('c1:vol:1', 'c1', 'volume', 9),
    ];
    const drop = pruneIds(all, 'c5');
    expect(drop).toContain('c5:1:autumn');
    expect(drop).not.toContain('c5:vol:1');
    expect(drop).not.toContain('c5:2:spring');
    expect(drop).toEqual(expect.arrayContaining(['c1:auto', 'c1:vol:1']));
    expect(drop).not.toContain('c2:auto');
    // The chronicle being written is never dropped, even if older than the rest.
    expect(pruneIds(all, 'c1')).not.toContain('c1:vol:1');
  });

  it('a running page that cannot be read opens from its newest season backup', async () => {
    const run = new WatchRun(3);
    run.input({ k: 'start' });
    expect(await savePage([page('c9:1:winter', 'c9', 'season', 5)], run.snapshotText())).toBe(true);
    expect(await savePage([page('c9:auto', 'c9', 'auto', 6)], '{not json')).toBe(true);
    const snap = await loadPage('c9:auto');
    expect(snap?.state.minute).toBe(run.state.minute);
    expect((await listPages()).some((p) => p.id === 'c9:auto')).toBe(true);
  });
});

it('a complete file session leaves all four existing chronicle info and Blob bytes unchanged through play/hide/export', async () => {
  for (let n = 1; n <= 4; n++) {
    const source = new WatchRun(n);
    source.input({ k: 'start' });
    expect(
      await savePage([page(`preserve${n}:auto`, `preserve${n}`, 'auto', 1000 + n)], source.snapshotText()),
    ).toBe(true);
  }
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('night-watch-pages', 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const rawRows = async () => {
    const result: Record<string, unknown> = {};
    for (const name of ['info', 'data']) {
      const tx = database.transaction(name, 'readonly');
      const store = tx.objectStore(name);
      const values = await new Promise<unknown[]>((resolve) => {
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result);
      });
      result[name] = await Promise.all(
        values.map(async (value) =>
          value instanceof Blob
            ? { type: value.type, bytes: Array.from(new Uint8Array(await value.arrayBuffer())) }
            : value,
        ),
      );
    }
    return result;
  };
  const before = await rawRows();
  const beforeChronicles = new Set((await listPages()).map((info) => info.chronicle));
  expect([...beforeChronicles]).toEqual(
    expect.arrayContaining(['preserve1', 'preserve2', 'preserve3', 'preserve4']),
  );
  let receive!: (event: { data: unknown }) => void;
  const replies: Record<string, unknown>[] = [];
  let loaded!: (reply: Record<string, unknown>) => void;
  const fileLoaded = new Promise<Record<string, unknown>>((resolve) => {
    loaded = resolve;
  });
  vi.stubGlobal('addEventListener', (_type: string, handler: typeof receive) => {
    receive = handler;
  });
  vi.stubGlobal('postMessage', (reply: Record<string, unknown>) => {
    replies.push(reply);
    if (reply.type === 'fileLoaded' && reply.gen === 1) loaded(reply);
  });
  try {
    await import('./worker.ts');
    const send = (data: Record<string, unknown>) => receive({ data });
    const source = new WatchRun(991);
    source.input({ k: 'start' });
    const file = { ...source.export(), snapshot: source.snapshot() };
    send({ type: 'fileSession' });
    send({ type: 'loadFile', gen: 1, text: JSON.stringify(file) });
    // Await the real generation's completion before playing or releasing worker globals.
    // The existing test deadline still bounds native replay and file hashing.
    expect((await fileLoaded).ok).toBe(true);
    send({ type: 'input', input: { k: 'begin' } });
    for (let n = 0; n < 150; n++) send({ type: 'tick', dtMs: 250 });
    send({ type: 'hold', on: true });
    send({ type: 'save' });
    send({ type: 'export', requestId: 1 });
    expect(replies.some((reply) => reply.type === 'exported')).toBe(true);
    expect(replies.some((reply) => ['shelf', 'saved', 'castReady'].includes(String(reply.type)))).toBe(false);
    expect(await rawRows()).toEqual(before);
    const pages = await listPages();
    expect(new Set(pages.map((info) => info.chronicle))).toEqual(beforeChronicles);
  } finally {
    database.close();
    vi.unstubAllGlobals();
  }
});
