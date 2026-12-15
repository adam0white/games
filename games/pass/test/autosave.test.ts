import { expect, it } from 'vitest';
import {
  boardDefaults,
  copyKitchen,
  fingerprint,
  type GameState,
  newGame,
  openKitchen,
  queueInput,
} from '../src/sim/kitchen.ts';
import { Autosave, type KitchenStorage, type Write } from '../src/ui/autosave.ts';

type Host = { state: GameState };
/** The browser's transaction rules over a plain map, shared by every window that opens it. */
function device() {
  const records = new Map<string, Write<Host>['record']>();
  const fail = { next: false };
  const storage: KitchenStorage<Host> = {
    read: async (page) => structuredClone(records.get(page === undefined ? 'kitchen' : `${page}`) ?? null),
    earlier: async () => false,
    async write({ record, after, page, pages }) {
      if (fail.next) throw new Error('quota');
      const stamp = records.get('kitchen')?.stamp;
      if (after && (stamp?.kitchen !== after.kitchen || stamp.revision !== after.revision)) return false;
      records.set('kitchen', structuredClone(record));
      if (page) records.set(`${page.week}`, structuredClone(page.record));
      for (const key of records.keys())
        if (key !== 'kitchen' && !pages.includes(Number(key))) records.delete(key);
      return true;
    },
  };
  return { records, fail, storage };
}
const capture =
  (s: GameState, pages: number[] = [], page?: number) =>
  () => {
    const { state, people, host: run, run: copy } = copyKitchen(s);
    return { host: { state }, people, run, copy, pages, ...(page === undefined ? {} : { page }) };
  };
async function reopen(store: Autosave<Host>, page?: number) {
  const record = await store.read(page);
  if (!record) throw new Error('Missing save');
  const { host, people, run, copy } = await record.open();
  return openKitchen({ state: host.state, people, host: run, run: copy });
}
const values = (s: GameState) => JSON.parse(fingerprint(s));

it('keeps the kitchen whole, compressed or not, and a failed save leaves the last one', async () => {
  const { storage, fail, records } = device();
  const store = new Autosave(storage);
  const s = newGame(42, 'pass@20');
  expect(await store.write(capture(s))).toBe('saved');
  expect(records.get('kitchen')?.body).not.toBeTypeOf('string');
  const before = values(s);
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  fail.next = true;
  expect(await store.write(capture(s))).toBe('failed');
  expect(values(await reopen(store))).toEqual(before);
  fail.next = false;
  expect(await store.write(capture(s), true)).toBe('saved');
  expect(records.get('kitchen')?.body).toBeTypeOf('string');
  expect(values(await reopen(store))).toEqual(values(s));
});

it('a window that fell behind cannot overwrite the kitchen that moved on elsewhere', async () => {
  const { storage } = device();
  const s = newGame(42, 'pass@20');
  await new Autosave(storage).write(capture(s));
  const first = new Autosave(storage);
  const second = new Autosave(storage);
  const ahead = await reopen(first);
  const behind = await reopen(second);
  queueInput(ahead, { kind: 'board', rows: boardDefaults(ahead) });
  expect(await first.write(capture(ahead))).toBe('saved');
  expect(await second.write(capture(behind))).toBe('elsewhere');
  expect(values(await reopen(new Autosave(storage)))).toEqual(values(ahead));
  // It stays refused, and the window that is ahead goes on saving.
  expect(await second.write(capture(behind))).toBe('elsewhere');
  expect(await first.write(capture(ahead))).toBe('saved');
  // A player who chooses a new kitchen still gets one.
  second.replace();
  expect(await second.write(capture(behind))).toBe('saved');
  expect(await first.write(capture(ahead))).toBe('elsewhere');
});

it('a page that closes does not wait for a save still being compressed, and keeps the Sunday it held', async () => {
  const { storage, records } = device();
  const store = new Autosave(storage);
  const s = newGame(42, 'pass@20');
  await store.write(capture(s));
  const sunday = values(s);
  // This save is being compressed when the player makes a choice and closes the page.
  const slow = store.write(capture(s, [1], 1));
  await Promise.resolve();
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  const closed = store.write(capture(s, [1]), true);
  // Nothing but the steps the browser has already queued: the page is gone before any compression ends.
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
  expect(values(await reopen(new Autosave(storage)))).toEqual(values(s));
  expect(await closed).toBe('saved');
  expect(await slow).toBe('saved');
  expect(records.get('kitchen')?.stamp.revision).toBe(2);
  expect(values(await reopen(new Autosave(storage)))).toEqual(values(s));
  expect(values(await reopen(new Autosave(storage), 1))).toEqual(sunday);
  // This window is still the latest one, and goes on saving.
  expect(await store.write(capture(s, [1]))).toBe('saved');
});

it('turning back right after a reload replaces the later save, and drops later Sundays', async () => {
  const { storage, records } = device();
  const first = new Autosave(storage);
  const s = newGame(42, 'pass@20');
  await first.write(capture(s, [1], 1));
  const sunday = values(s);
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  await first.write(capture(s, [1, 2], 2));
  // A reload: this window has only read the title page's record.
  const reloaded = new Autosave(storage);
  await reloaded.read();
  const back = await reopen(reloaded, 1);
  expect(values(back)).toEqual(sunday);
  reloaded.replace();
  expect(await reloaded.write(capture(back, [1]))).toBe('saved');
  expect(values(await reopen(new Autosave(storage)))).toEqual(sunday);
  expect([...records.keys()].sort()).toEqual(['1', 'kitchen']);
});
