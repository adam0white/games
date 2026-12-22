// A story game autosaves its whole run many times a minute. Only the newest save in each minute is uploaded (games#950).
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createLab, SAVE_INTERVAL_MS } from '../src/index.ts';

type Envelope = { kind: string; runId: string; data: { text: string } };
const envelopes: Envelope[] = [];
const listeners = new Map<string, (() => void)[]>();
const listen = (name: string, fn: () => void) => listeners.set(name, [...(listeners.get(name) ?? []), fn]);
const page = { visibilityState: 'visible', addEventListener: listen };
let lab: ReturnType<typeof createLab> | undefined;
beforeEach(() => {
  envelopes.length = 0;
  listeners.clear();
  page.visibilityState = 'visible';
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  vi.stubGlobal('location', { hostname: 'human.adamwhite.work', origin: 'https://human.adamwhite.work' });
  vi.stubGlobal('window', undefined);
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('indexedDB', undefined);
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('sessionStorage', storage);
  vi.stubGlobal('document', page);
  vi.stubGlobal('addEventListener', listen);
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const value = JSON.parse(gunzipSync(new Uint8Array(await (init.body as Blob).arrayBuffer())).toString());
    envelopes.push(value);
    return Response.json({ ok: true, id: value.id });
  });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  lab?.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const saves = () => envelopes.filter((e) => e.kind === 'save').map((e) => JSON.parse(e.data.text));
// Uploads hash and compress in real time while the client's own timers are faked.
const realTimeout = setTimeout;
const pause = (ms: number) => new Promise((done) => realTimeout(done, ms));
async function settle(count: number) {
  for (let i = 0; i < 500 && saves().length < count; i++) await pause(10);
  await pause(50); // room for an upload that should not happen
  expect(saves()).toHaveLength(count);
}
const start = () => {
  lab = createLab({ game: 'glance', build: {}, captureErrors: false });
  return lab;
};

it('sends the first save at once, then only the newest one each minute', async () => {
  const lab = start();
  for (let day = 1; day <= 30; day++) lab.captureSave({ day });
  await settle(1);
  expect(saves()).toEqual([{ day: 1 }]);
  vi.advanceTimersByTime(SAVE_INTERVAL_MS - 1);
  await settle(1);
  vi.advanceTimersByTime(1);
  await settle(2);
  expect(saves()).toEqual([{ day: 1 }, { day: 30 }]);
  lab.captureSave({ day: 31 });
  await settle(2);
  vi.advanceTimersByTime(SAVE_INTERVAL_MS);
  await settle(3);
  expect(saves().at(-1)).toEqual({ day: 31 });
  // A quiet minute opens the way for the next save.
  vi.advanceTimersByTime(SAVE_INTERVAL_MS);
  lab.captureSave({ day: 32 });
  await settle(4);
  expect(saves().at(-1)).toEqual({ day: 32 });
});

it('keeps the save as it was when the game changes the same object later', async () => {
  const lab = start();
  const state = { day: 1 };
  lab.captureSave({ day: 0 });
  await settle(1);
  lab.captureSave(state);
  state.day = 99;
  vi.advanceTimersByTime(SAVE_INTERVAL_MS);
  await settle(2);
  expect(saves()).toEqual([{ day: 0 }, { day: 1 }]);
});

it('keeps the first save of a minute as it was too', async () => {
  const lab = start();
  const state = { day: 1 };
  lab.captureSave(state);
  state.day = 99;
  await settle(1);
  expect(saves()).toEqual([{ day: 1 }]);
  // A value with no JSON form is skipped and does not hold back the next save.
  vi.advanceTimersByTime(SAVE_INTERVAL_MS);
  const circular: Record<string, unknown> = {};
  circular.self = circular;
  expect(() => lab.captureSave(circular)).not.toThrow();
  lab.captureSave({ day: 2 });
  await settle(2);
  expect(saves().at(-1)).toEqual({ day: 2 });
});

it('sends the held save when the page is hidden', async () => {
  const lab = start();
  lab.captureSave({ day: 1 });
  lab.captureSave({ day: 2 });
  page.visibilityState = 'hidden';
  for (const fn of listeners.get('visibilitychange') ?? []) fn();
  await settle(2);
  expect(saves()).toContainEqual({ day: 2 }); // two uploads at once may arrive in either order
});

it('sends the last save of a run under that run, and the first of the next at once', async () => {
  const lab = start();
  let run = 1;
  lab.trackRun(() => undefined, { runKey: () => run });
  lab.captureSave({ run: 1, day: 1 });
  lab.captureSave({ run: 1, day: 2 });
  run = 2;
  lab.captureSave({ run: 2, day: 1 });
  await settle(3);
  const of = (wanted: number) =>
    new Set(
      envelopes
        .filter((e) => e.kind === 'save' && JSON.parse(e.data.text).run === wanted)
        .map((e) => e.runId),
    );
  expect(saves()).toContainEqual({ run: 1, day: 2 });
  expect(of(1).size).toBe(1);
  expect(of(2)).not.toEqual(of(1));
});

it('never sends a held save after recording is switched off', async () => {
  const lab = start();
  lab.captureSave({ day: 1 });
  await settle(1);
  lab.captureSave({ day: 2 });
  lab.setTelemetryOff(true);
  vi.advanceTimersByTime(SAVE_INTERVAL_MS * 2);
  await settle(1);
  expect(saves()).toEqual([{ day: 1 }]);
});

it('marks a record from a browser signed in to the notes page with a bare yes, and no other', async () => {
  start().captureSave({ day: 1 });
  await settle(1);
  expect(envelopes[0]).not.toHaveProperty('known');
  lab?.dispose();
  localStorage.setItem('notes.k', 'tester-secret');
  start().captureSave({ day: 2 });
  await settle(2);
  expect(envelopes.at(-1)).toHaveProperty('known', true);
  expect(JSON.stringify(envelopes)).not.toContain('tester-secret');
});
