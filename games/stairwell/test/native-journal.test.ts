import { exportRun, restoreRunJournal } from '@adam0white/human-framework';
import { expect, test, vi } from 'vitest';
import { actBuilding, advanceBuildingMinute, buildingEngine, openBuilding } from '../src/sim/hf-game.ts';
import type { NativeNotebook } from '../src/ui/native-notebook.ts';
import { notebookEnvelope } from '../src/ui/native-notebook.ts';

test('journal chunks restore the complete run and reject reordered or changed history', () => {
  const world = openBuilding(7);
  const engine = buildingEngine(world);
  const first = engine.exportJournal();
  advanceBuildingMinute(world);
  const second = engine.exportJournal(first.cursor);
  if (!first.opening) throw Error('Expected journal opening');
  expect(second.chunk).not.toBeNull();
  const chunks = [first.chunk, second.chunk].filter((chunk) => chunk !== null);
  const archive = { opening: first.opening, chunks, head: second.head };
  const restored = restoreRunJournal(archive);
  expect(restored.ok).toBe(true);
  if (restored.ok) expect(exportRun(restored.value.run)).toEqual(engine.checkpoint().archive);
  expect(restoreRunJournal({ ...archive, chunks: [...chunks].reverse() }).ok).toBe(false);
  expect(
    restoreRunJournal({
      ...archive,
      head: { ...archive.head, ordinal: archive.head.ordinal + 1 },
    }).ok,
  ).toBe(false);
});

test('IndexedDB commits chunks with the matching host snapshot and rejects a stale predecessor', async () => {
  const fake = await import('fake-indexeddb');
  Object.assign(globalThis, {
    indexedDB: fake.indexedDB,
    IDBKeyRange: fake.IDBKeyRange,
  });
  const { saveNativeJournal, loadNativeSaved, clearNativeSaved } = await import(
    '../src/ui/native-storage.ts'
  );
  const { createNativeOwnerDispatcher } = await import('../src/ui/native-owner-core.ts');
  const dispatch = createNativeOwnerDispatcher({
    project: () => ({}) as never,
  });
  dispatch({ kind: 'open', args: [7] });
  const first = dispatch({
    kind: 'journal',
  }) as import('../src/ui/native-notebook.ts').NativeJournalSnapshot;
  await saveNativeJournal(first);
  dispatch({ kind: 'journal-commit', token: first.token });
  dispatch({ kind: 'step' });
  const second = dispatch({
    kind: 'journal',
  }) as import('../src/ui/native-notebook.ts').NativeJournalSnapshot;
  const invalid = structuredClone(second);
  invalid.journal.head.ordinal++;
  await expect(saveNativeJournal(invalid)).rejects.toThrow();
  expect((await loadNativeSaved())?.minute).toBe(first.world.minute);
  await saveNativeJournal(second);
  dispatch({ kind: 'journal-commit', token: second.token });
  dispatch({ kind: 'journal-commit', token: second.token });
  const loaded = await loadNativeSaved();
  expect(loaded?.minute).toBe(second.world.minute);
  expect(loaded?.engine.archive).toEqual(
    (
      dispatch({
        kind: 'checkpoint',
      }) as import('../src/sim/hf-run.ts').BuildingCheckpoint<unknown>
    ).archive,
  );
  const reopened = createNativeOwnerDispatcher({
    project: () => ({}) as never,
  });
  reopened({ kind: 'notebook', input: loaded });
  dispatch({ kind: 'step' });
  reopened({ kind: 'step' });
  expect(reopened({ kind: 'checkpoint' })).toEqual(dispatch({ kind: 'checkpoint' }));
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('stairwell-native-notebook', 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('notebook', 'readwrite');
    tx.objectStore('notebook').delete(`journal:${second.journal.head.digest}`);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  let verify: (() => Promise<NativeNotebook | null>) | undefined;
  expect((await loadNativeSaved(undefined, (check) => (verify = check)))?.minute).toBe(second.world.minute);
  expect(verify).toBeDefined();
  await expect(verify?.()).rejects.toThrow(/cannot be opened/i);
  await expect(loadNativeSaved()).rejects.toThrow(/cannot be opened/i);
  db.close();
  await clearNativeSaved();
});

async function changeCache(
  change: (record: { checkpoint?: { archive: { hashes: { full: string } } } }) => void,
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('stairwell-native-notebook', 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('notebook', 'readwrite');
      const store = tx.objectStore('notebook');
      const request = store.get('current');
      request.onsuccess = () => {
        change(request.result);
        store.put(request.result, 'current');
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

test('old journals backfill their cache once and a mismatched cache is repaired from the journal', async () => {
  const { indexedDB } = await import('fake-indexeddb');
  Object.assign(globalThis, { indexedDB });
  const { saveNativeJournal, loadNativeSaved, clearNativeSaved } = await import(
    '../src/ui/native-storage.ts'
  );
  const world = openBuilding(7);
  try {
    advanceBuildingMinute(world);
    const engine = buildingEngine(world);
    const { cursor: _cursor, ...journal } = engine.exportJournal();
    const archive = engine.checkpoint().archive;
    const clean = notebookEnvelope(world, undefined, archive);
    const revision = await saveNativeJournal({ token: 1, world, journal, archive });
    await changeCache((record) => delete record.checkpoint);
    const verify = { current: undefined as (() => Promise<NativeNotebook | null>) | undefined };
    const read = () =>
      loadNativeSaved(
        (actual) => expect(actual).toBe(revision),
        (check) => (verify.current = check),
      );
    expect(await read()).toEqual(clean);
    expect(verify.current).toBeUndefined();
    expect(await read()).toEqual(clean);
    expect(verify.current).toBeDefined();
    expect(await verify.current?.()).toBeNull();

    await changeCache((record) => {
      if (!record.checkpoint) throw Error('Expected a restored checkpoint');
      record.checkpoint.archive.hashes.full = '0'.repeat(64);
    });
    expect((await read())?.engine.archive.hashes.full).not.toBe(archive.hashes.full);
    expect(await verify.current?.()).toEqual(clean);
    expect(await read()).toEqual(clean);
    expect(await verify.current?.()).toBeNull();
  } finally {
    await clearNativeSaved();
  }
});

test('the journal still commits when storage refuses its optional checkpoint', async () => {
  const { indexedDB, IDBObjectStore } = await import('fake-indexeddb');
  Object.assign(globalThis, { indexedDB });
  const { saveNativeJournal, loadNativeSaved, clearNativeSaved } = await import(
    '../src/ui/native-storage.ts'
  );
  const world = openBuilding(7);
  const engine = buildingEngine(world);
  const first = engine.exportJournal();
  const { cursor: _cursor, ...journal } = first;
  const revision = await saveNativeJournal({ token: 1, world, journal, archive: engine.exportArchive() });
  advanceBuildingMinute(world);
  const { cursor: _next, ...next } = engine.exportJournal(first.cursor);
  const put = IDBObjectStore.prototype.put;
  const quota = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
    this: IDBObjectStore,
    record,
    key,
  ) {
    if (key === 'current' && record?.checkpoint) throw new DOMException('Full', 'QuotaExceededError');
    return put.call(this, record, key);
  });
  try {
    await saveNativeJournal({ token: 2, world, journal: next, archive: engine.exportArchive() }, revision);
    const supplied = vi.fn();
    expect((await loadNativeSaved(undefined, supplied))?.minute).toBe(world.minute);
    expect(supplied).not.toHaveBeenCalled();
  } finally {
    quota.mockRestore();
    await clearNativeSaved();
  }
});

test('a long journal opens from its checkpoint before running the substantially slower verification', async () => {
  const { indexedDB } = await import('fake-indexeddb');
  Object.assign(globalThis, { indexedDB });
  const { saveNativeJournal, loadNativeSaved, clearNativeSaved } = await import(
    '../src/ui/native-storage.ts'
  );
  const world = openBuilding(7);
  const engine = buildingEngine(world);
  let cursor: ReturnType<typeof engine.exportJournal>['cursor'] | undefined;
  let revision: string | null | undefined;
  let bytes = 0;
  try {
    for (let block = 0; block < 4; block++) {
      for (let minute = 0; minute < 400; minute++) {
        if (world.phase === 'night') actBuilding(world, { kind: 'next' });
        advanceBuildingMinute(world);
      }
      const { cursor: next, ...journal } = engine.exportJournal(cursor);
      cursor = next;
      bytes += Buffer.byteLength(JSON.stringify(journal.chunk));
      revision = await saveNativeJournal(
        { token: block, world, journal, archive: engine.checkpoint().archive },
        revision,
      );
    }
    expect(bytes).toBeGreaterThan(500_000);
    let verify: (() => Promise<NativeNotebook | null>) | undefined;
    const start = performance.now();
    const cached = await loadNativeSaved(undefined, (check) => (verify = check));
    const fetchMs = performance.now() - start;
    expect(cached?.engine.archive.hashes.full).toBe(engine.checkpoint().archive.hashes.full);
    expect(verify).toBeDefined();
    const verificationStart = performance.now();
    expect(await verify?.()).toBeNull();
    const verifyMs = performance.now() - verificationStart;
    expect(
      fetchMs,
      `checkpoint ${fetchMs.toFixed(0)} ms / journal ${verifyMs.toFixed(0)} ms for ${bytes} bytes`,
    ).toBeLessThan(verifyMs / 2);
    console.info(
      `Long journal ${bytes} bytes, checkpoint ${fetchMs.toFixed(0)} ms, verification ${verifyMs.toFixed(0)} ms`,
    );
  } finally {
    await clearNativeSaved();
  }
}, 120_000);

test('an older title tab cannot replace a newer saved journal with a reopened journal', async () => {
  const { indexedDB } = await import('fake-indexeddb');
  Object.assign(globalThis, { indexedDB });
  const { saveNativeJournal, loadNativeSaved, clearNativeSaved } = await import(
    '../src/ui/native-storage.ts'
  );
  const { createNativeOwnerDispatcher } = await import('../src/ui/native-owner-core.ts');
  const owner = () => createNativeOwnerDispatcher({ project: () => ({}) as never });
  const monday = owner();
  const snapshot = (dispatch: ReturnType<typeof owner>) =>
    dispatch({ kind: 'journal' }) as import('../src/ui/native-notebook.ts').NativeJournalSnapshot;
  monday({ kind: 'open', args: [7] });
  const first = snapshot(monday);
  await saveNativeJournal(first);
  monday({ kind: 'journal-commit', token: first.token });
  let revision: string | null | undefined;
  let verify: (() => Promise<NativeNotebook | null>) | undefined;
  const loaded = await loadNativeSaved(
    (value) => {
      revision = value;
    },
    (check) => {
      verify = check;
    },
  );
  expect(verify).toBeDefined();
  const stale = owner();
  stale({ kind: 'notebook', input: loaded });
  monday({ kind: 'step' });
  const current = snapshot(monday);
  await saveNativeJournal(current);
  try {
    await expect(verify?.()).rejects.toThrow(/changed/i);
    await expect(saveNativeJournal(snapshot(stale), revision)).rejects.toThrow(/changed/i);
    expect((await loadNativeSaved())?.minute).toBe(current.world.minute);
  } finally {
    await clearNativeSaved();
  }
});
