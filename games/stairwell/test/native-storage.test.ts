import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { actBuilding, advanceBuildingMinute, buildingEngine, openBuilding } from '../src/sim/hf-game.ts';
import type { NativeSave } from '../src/ui/native-notebook.ts';

const local = new Map<string, string>();
beforeEach(() => {
  vi.resetModules();
  local.clear();
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => local.get(key) ?? null,
    removeItem: (key: string) => local.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

const storage = () => import('../src/ui/native-storage.ts');
const saveOf = (world: ReturnType<typeof openBuilding>): NativeSave => ({
  format: 'stairwell-save/1',
  state: buildingEngine(world).state(),
});
/** Write straight into the database, as an earlier version or a fault would. */
const put = (key: string, value: unknown) =>
  new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('stairwell-native-notebook', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('notebook');
    request.onsuccess = () => {
      const tx = request.result.transaction('notebook', 'readwrite');
      tx.objectStore('notebook').put(value, key);
      tx.oncomplete = () => {
        request.result.close();
        resolve();
      };
      tx.onabort = () => reject(tx.error);
    };
  });

test('a save is read back whole and the next one replaces it', async () => {
  const { loadNativeSaved, saveNative } = await storage();
  expect(await loadNativeSaved()).toBeNull();
  const world = openBuilding(7);
  const first = saveOf(world);
  const revision = await saveNative(first, null);
  expect(await loadNativeSaved()).toEqual(first);
  actBuilding(world, { kind: 'go', to: 'bakery' });
  advanceBuildingMinute(world);
  const second = saveOf(world);
  await saveNative(second, revision);
  expect(await loadNativeSaved()).toEqual(second);
});

test('a tab with an older view cannot write over a newer save', async () => {
  const { loadNativeSaved, saveNative, SaveRevisionError } = await storage();
  const world = openBuilding(7);
  const old = await saveNative(saveOf(world), null);
  advanceBuildingMinute(world);
  const newer = saveOf(world);
  await saveNative(newer, old);
  await expect(saveNative(saveOf(openBuilding(8)), old)).rejects.toBeInstanceOf(SaveRevisionError);
  expect(await loadNativeSaved()).toEqual(newer);
});

test.each(['journal', 'local'])(
  'a week kept by an earlier version (%s) is refused, then cleared by a new week',
  async (kind) => {
    if (kind === 'journal') await put('current', { format: 'stairwell-journal/1' });
    else local.set('stairwell:notebook', '{}');
    const { loadNativeSaved, saveNative } = await storage();
    const onRead = vi.fn();
    await expect(loadNativeSaved(onRead)).rejects.toMatchObject({ name: 'EarlierSaveError' });
    expect(onRead).toHaveBeenCalledWith(null);
    const save = saveOf(openBuilding(7));
    await saveNative(save, null);
    expect(await loadNativeSaved()).toEqual(save);
    expect(local.size).toBe(0);
  },
);

test.each<[string, string, (save: any) => unknown]>([
  [
    'other rules',
    'EarlierSaveError',
    (save) => {
      save.state.world.version = 'stairwell@23';
      return save;
    },
  ],
  [
    'the edition before this one',
    'EarlierSaveError',
    (save) => {
      save.state.world.version = 'stairwell@29';
      return save;
    },
  ],
  [
    'another HF version',
    'EarlierSaveError',
    (save) => {
      save.state.run.engine.build = '0'.repeat(64);
      return save;
    },
  ],
  ['another save format', 'EarlierSaveError', (save) => ({ ...save, format: 'stairwell-save/0' })],
  [
    'a changed resident',
    'DamagedSaveError',
    (save) => {
      save.state.run.body = save.state.run.body.replace('hacer', 'hacek');
      return save;
    },
  ],
  [
    'a building at another minute than its residents',
    'DamagedSaveError',
    (save) => {
      save.state.world.minute++;
      return save;
    },
  ],
  [
    'a missing part of the building',
    'DamagedSaveError',
    (save) => {
      delete save.state.world.tasks;
      return save;
    },
  ],
  ['nothing', 'EarlierSaveError', () => null],
])('a save with %s is refused as %s, and a new week can replace it', async (_name, error, change) => {
  await put('week', { revision: 'known', save: change(structuredClone(saveOf(openBuilding(7)))) });
  const { loadNativeSaved, saveNative } = await storage();
  let revision: string | null = null;
  await expect(
    loadNativeSaved((read) => {
      revision = read;
    }),
  ).rejects.toMatchObject({ name: error });
  expect(revision).toBe('known');
  const save = saveOf(openBuilding(8));
  await saveNative(save, revision);
  expect(await loadNativeSaved()).toEqual(save);
});

test('module import does not open a database, and a failed open can be tried again', async () => {
  const open = vi.fn(() => {
    throw new Error('Storage is off');
  });
  const working = indexedDB;
  vi.stubGlobal('indexedDB', { open });
  const { loadNativeSaved } = await storage();
  expect(open).not.toHaveBeenCalled();
  await expect(loadNativeSaved()).rejects.toThrow('Storage is off');
  vi.stubGlobal('indexedDB', working);
  expect(await loadNativeSaved()).toBeNull();
});

test('file play never reads or writes the normal save', async () => {
  vi.stubGlobal('location', { pathname: '/stairwell/file/' });
  const open = vi.spyOn(indexedDB, 'open');
  const { loadNativeSaved, saveNative, clearNativeSaved } = await storage();
  expect(await loadNativeSaved()).toBeNull();
  await expect(saveNative(saveOf(openBuilding(7)))).rejects.toThrow(/Saved-file play/);
  await expect(clearNativeSaved()).rejects.toThrow(/Saved-file play/);
  expect(open).not.toHaveBeenCalled();
});
