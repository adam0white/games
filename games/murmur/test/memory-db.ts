/** The few IndexedDB calls the saved week makes, kept in memory for tests that have no browser. */
export function memoryDb(): IDBFactory {
  const kept = new Map<IDBValidKey, unknown>();
  const answer = (value: unknown) => ({ result: value });
  const store = {
    put: (value: unknown, key: IDBValidKey) => answer(void kept.set(key, structuredClone(value))),
    get: (key: IDBValidKey) => answer(structuredClone(kept.get(key))),
    getAllKeys: () => answer([...kept.keys()]),
    delete: (key: IDBValidKey) => answer(void kept.delete(key)),
  };
  const later = (target: Record<string, unknown>, event: string) => {
    queueMicrotask(() => (target[event] as () => void)());
    return target;
  };
  const db = {
    createObjectStore: () => store,
    transaction: () => later({ objectStore: () => store }, 'oncomplete'),
    close: () => {},
  };
  return { open: () => later({ result: db }, 'onsuccess') } as unknown as IDBFactory;
}
