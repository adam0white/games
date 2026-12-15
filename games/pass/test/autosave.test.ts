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
import {
  Autosave,
  current,
  follows,
  type Held,
  type KitchenStorage,
  type Write,
} from '../src/ui/autosave.ts';

type Host = { state: GameState };
/** The browser's storage over a plain map, shared by every window that opens it. `dead` is a page that is gone. */
function device() {
  const records = new Map<string, Write<Host>['record']>();
  const closing: { held?: Held<Host> } = {};
  const fail = { next: false };
  const window = (page = { dead: false }): KitchenStorage<Host> => ({
    read: async (week) => {
      const held = current(records.get('kitchen'), closing.held);
      if (week === undefined) return structuredClone(held?.record ?? records.get('kitchen') ?? null);
      return structuredClone((held?.page?.week === week ? held.page.record : records.get(`${week}`)) ?? null);
    },
    earlier: async () => false,
    async hold(value) {
      closing.held = structuredClone(value);
    },
    async write(value) {
      if (fail.next) throw new Error('quota');
      const { record, page: turned, pages } = structuredClone(value);
      // The page needs one more step after it has read what is there. A page that is gone never takes it.
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (page.dead) return new Promise(() => {});
      if (!follows(records.get('kitchen'), closing.held, value)) return false;
      for (const sunday of [current(records.get('kitchen'), closing.held)?.page, turned])
        if (sunday && pages.includes(sunday.week)) records.set(`${sunday.week}`, sunday.record);
      records.set('kitchen', record);
      delete closing.held;
      for (const key of records.keys())
        if (key !== 'kitchen' && !pages.includes(Number(key))) records.delete(key);
      return true;
    },
  });
  return { records, fail, window, storage: window() };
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
  expect(values(await reopen(store))).toEqual(values(s));
  expect(await store.write(capture(s))).toBe('saved');
  expect(records.get('kitchen')?.body).not.toBeTypeOf('string');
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

it('a page that closes keeps the last choice and the Sunday it held, though no other step of it runs', async () => {
  const { window } = device();
  const page = { dead: false };
  const store = new Autosave(window(page));
  const s = newGame(42, 'pass@20');
  await store.write(capture(s));
  const sunday = values(s);
  // This save is being compressed when the player makes a choice and closes the page.
  void store.write(capture(s, [1], 1));
  await Promise.resolve();
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  void store.write(capture(s, [1]), true);
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
  page.dead = true;

  const next = new Autosave(window());
  expect(values(await reopen(next))).toEqual(values(s));
  expect(values(await reopen(next, 1))).toEqual(sunday);
  // The next ordinary save takes its place and keeps the Sunday.
  expect(await next.write(capture(s, [1]))).toBe('saved');
  expect(values(await reopen(new Autosave(window())))).toEqual(values(s));
  expect(values(await reopen(new Autosave(window()), 1))).toEqual(sunday);
});

it('a window that was only hidden goes on saving, and another window cannot replace what it left', async () => {
  const { window } = device();
  const hidden = new Autosave(window());
  const s = newGame(42, 'pass@20');
  await hidden.write(capture(s));
  const idle = new Autosave(window());
  const older = await reopen(idle);
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  expect(await hidden.write(capture(s), true)).toBe('saved');
  expect(await idle.write(capture(older))).toBe('elsewhere');
  // A third window opens what was left but saves nothing yet. The first one comes back and saves.
  const third = new Autosave(window());
  const opened = await reopen(third);
  expect(values(opened)).toEqual(values(s));
  expect(await hidden.write(capture(s))).toBe('saved');
  expect(await third.write(capture(opened))).toBe('elsewhere');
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
