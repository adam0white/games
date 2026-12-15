/** A view is given back only for exactly the save, the marks and the bytes it was kept with. */
import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import { digest, ViewCache } from './view-cache.ts';

afterEach(() => vi.unstubAllGlobals());
let n = 0;
const fresh = (marks: (string | number)[] = ['rules', 1], name = `views-${++n}`) => ({
  name,
  cache: new ViewCache(name, marks),
});

function raw<T>(name: string, use: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(name, 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = use(open.result.transaction('views', 'readwrite').objectStore('views'));
      req.onsuccess = () => {
        open.result.close();
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    };
  });
}

it('gives a view back for the same page, save and marks only', async () => {
  const { name, cache } = fresh();
  const save = await digest('the saved text');
  expect(await cache.write('a', save, '{"x":1}')).toBe(true);
  expect(await cache.read('a', save)).toBe('{"x":1}');
  expect(await cache.read('b', save)).toBeNull();
  expect(await cache.read('a', await digest('the saved text.'))).toBeNull();
  expect(await fresh(['rules', 2], name).cache.read('a', save)).toBeNull();
  expect(await fresh(['rules', 1], name).cache.read('a', save)).toBe('{"x":1}');
});

it.each([
  ['view', '{"x":2}'],
  ['view', 7],
  ['sum', ''],
  ['save', 'other'],
])('refuses an entry whose %s was changed', async (key, value) => {
  const { name, cache } = fresh();
  const save = await digest('text');
  await cache.write('a', save, '{"x":1}');
  const entry = await raw(name, (s) => s.get('a'));
  await raw(name, (s) => s.put({ ...entry, [key]: value }));
  expect(await cache.read('a', save)).toBeNull();
});

it('drops the views of pages that are gone', async () => {
  const { cache } = fresh();
  const save = await digest('text');
  await cache.write('a', save, '1');
  await cache.write('b', save, '2');
  await cache.keepOnly(['b']);
  expect(await cache.read('a', save)).toBeNull();
  expect(await cache.read('b', save)).toBe('2');
});

it('fails quietly without storage, with storage that refuses, and without hashing', async () => {
  const save = await digest('text');
  const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  const { cache } = fresh();
  expect(await cache.write('a', save, '1')).toBe(false);
  put.mockRestore();
  // The next write is not held back by the one that failed.
  expect(await cache.write('a', save, '1')).toBe(true);
  vi.stubGlobal('indexedDB', undefined);
  const none = fresh().cache;
  expect(await none.write('a', save, '1')).toBe(false);
  expect(await none.read('a', save)).toBeNull();
  await none.keepOnly([]);
  vi.stubGlobal('crypto', {});
  expect(await digest('text')).toBeNull();
  expect(await cache.write('a', null, '1')).toBe(false);
  expect(await cache.read('a', null)).toBeNull();
});

it('does not keep a page waiting for a database that never answers', async () => {
  vi.stubGlobal('indexedDB', { open: () => ({}) });
  const { cache } = fresh();
  const save = await digest('text');
  void cache.write('a', save, '1');
  const from = performance.now();
  expect(await cache.read('a', save)).toBeNull();
  expect(performance.now() - from).toBeLessThan(2000);
});
