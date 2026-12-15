import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { load, loadParts, remove, save } from '../src/ui/store.ts';

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('games-rope-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('pages');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
async function records(write?: [string, unknown]): Promise<Record<string, any>> {
  const db = await open();
  return new Promise((resolve) => {
    const tx = db.transaction('pages', 'readwrite'),
      store = tx.objectStore('pages');
    if (write) store.put(write[1], write[0]);
    const keys = store.getAllKeys(),
      values = store.getAll();
    tx.oncomplete = () => {
      db.close();
      resolve(Object.fromEntries(keys.result.map((key, i) => [String(key), values.result[i]])));
    };
  });
}
const long = (word: string) => `${word} on the ridge `.repeat(5000);

it('keeps the climb and its start compressed beside a short text, and replaces an older save', async () => {
  await records(['games-rope.save.cast.v1', 'an older save']);
  expect(await load()).toBe('an older save');
  expect(await loadParts('an older save')).toBeNull();
  const parts = { state: long('now'), start: long('start') };
  expect(await save('first', 'not the older save', undefined, parts)).toBe(false);
  expect(await save('first', 'an older save', undefined, parts)).toBe(true);
  const held = await records();
  expect(Object.keys(held)).toEqual(['games-rope.save.v3']);
  expect(held['games-rope.save.v3'].state.bytes.byteLength).toBeLessThan(parts.state.length / 10);
  expect(await load()).toBe('first');
  expect(await loadParts('first')).toEqual(parts);
});

it('never hands one save the climb of another', async () => {
  const next = { state: long('later'), start: long('start') };
  expect(await save('second', 'stale', undefined, next)).toBe(false);
  expect(await save('second', 'first', undefined, next)).toBe(true);
  expect(await loadParts('first')).toBeNull();
  expect(await loadParts('second')).toEqual(next);
  expect(await remove('second')).toBe(true);
  expect(await load()).toBeNull();
});
