// The identity frame outlives neither its lab client nor a newer recording choice.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createLab } from '../src/index.ts';

const OFF = 'hf-lab-recording-off';
const PLAYER = 'hf-lab-player';
type Listener = (event: unknown) => void;
type Post = { type: string; action: string; requestId: string };
let values: Map<string, string>;
let listeners: { type: string; fn: Listener }[];
let posts: Post[];
let frame: { attached: boolean; load?: () => void; contentWindow: unknown };
let lab: ReturnType<typeof createLab> | undefined;

const emit = (type: string, event: unknown = {}) => {
  for (const entry of [...listeners]) if (entry.type === type) entry.fn(event);
};
const reply = (data: Record<string, unknown>) =>
  emit('message', {
    origin: 'https://human.adamwhite.work',
    source: frame.contentWindow,
    data: { type: 'hf-lab-identity', player: data.off ? null : 'c'.repeat(32), ...data },
  });

beforeEach(() => {
  values = new Map();
  listeners = [];
  posts = [];
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  const target = {
    addEventListener: (type: string, fn: Listener) => listeners.push({ type, fn }),
    removeEventListener: (type: string, fn: Listener) => {
      listeners = listeners.filter((entry) => entry.type !== type || entry.fn !== fn);
    },
  };
  const element: typeof frame & Record<string, unknown> = {
    attached: false,
    contentWindow: { postMessage: (message: Post) => posts.push(message) },
    addEventListener: (_type: string, fn: () => void) => {
      element.load = fn;
    },
    remove: () => {
      element.attached = false;
    },
  };
  frame = element;
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('sessionStorage', { ...storage, getItem: () => null, setItem: () => {} });
  vi.stubGlobal('location', {
    hostname: 'pass.adamwhite.work',
    origin: 'https://pass.adamwhite.work',
    pathname: '/',
  });
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('indexedDB', undefined);
  vi.stubGlobal('fetch', async () => Response.json({}));
  vi.stubGlobal('window', target);
  vi.stubGlobal('addEventListener', target.addEventListener);
  vi.stubGlobal('removeEventListener', target.removeEventListener);
  vi.stubGlobal('dispatchEvent', (event: Event) => emit(event.type, event));
  vi.stubGlobal('document', {
    ...target,
    visibilityState: 'visible',
    body: {
      append: () => {
        element.attached = true;
      },
    },
    createElement: () => element,
  });
});
afterEach(() => {
  lab?.dispose();
  lab = undefined;
  vi.unstubAllGlobals();
});
const start = () => {
  lab = createLab({ game: 'pass', build: {} });
  return lab;
};
const otherTabTurnsOff = () => {
  values.set(OFF, '1');
  values.delete(PLAYER);
  emit('storage', { key: OFF });
};

it('keeps an opt-out from another tab when the answer to an older question arrives', () => {
  const lab = start();
  frame.load?.();
  const asked = posts[0];
  otherTabTurnsOff();
  expect(lab.telemetryOn).toBe(false);
  reply({ requestId: asked?.requestId, revision: 0, off: false });
  expect([values.get(OFF), values.has(PLAYER), lab.telemetryOn]).toEqual(['1', false, false]);
  // Only the tab where the player chose tells the central page.
  expect(posts.map((post) => post.action)).toEqual(['get']);
  // The central page then reports that opt-out, and later an opt-in made in another game.
  reply({ revision: 1, off: true });
  expect(lab.telemetryOn).toBe(false);
  reply({ revision: 2, off: false });
  expect([values.get(OFF), values.get(PLAYER), lab.telemetryOn]).toEqual([undefined, 'c'.repeat(32), true]);
});

it('keeps that opt-out when the frame loads only afterwards, and still hears a later opt-in', () => {
  const lab = start();
  otherTabTurnsOff();
  frame.load?.();
  expect(posts.map((post) => post.action)).toEqual(['get']);
  reply({ requestId: posts[0]?.requestId, revision: 0, off: false });
  expect([values.get(OFF), lab.telemetryOn]).toEqual(['1', false]);
  reply({ revision: 2, off: false });
  expect([values.get(OFF), lab.telemetryOn]).toEqual([undefined, true]);
});

it("still waits for the central page's answer to this page's own opt-out", () => {
  const lab = start();
  frame.load?.();
  reply({ requestId: posts[0]?.requestId, revision: 0, off: false });
  lab.setTelemetryOff(true);
  expect(posts.at(-1)?.action).toBe('off');
  reply({ requestId: posts.at(-1)?.requestId, revision: 1, off: true });
  lab.setTelemetryOff(false);
  expect(posts.at(-1)?.action).toBe('on');
  reply({ requestId: posts.at(-1)?.requestId, revision: 2, off: false });
  expect([values.get(OFF), values.get(PLAYER), lab.telemetryOn]).toEqual([undefined, 'c'.repeat(32), true]);
});

it('removes its frame and every listener on dispose and then writes nothing', () => {
  const lab = start();
  frame.load?.();
  const late = listeners.filter((entry) => entry.type === 'message');
  expect(late).toHaveLength(1);
  const before = new Map(values);
  lab.dispose();
  expect(listeners).toEqual([]);
  expect(frame.attached).toBe(false);
  for (const { fn } of late)
    fn({
      origin: 'https://human.adamwhite.work',
      source: frame.contentWindow,
      data: { type: 'hf-lab-identity', requestId: posts[0]?.requestId, revision: 5, off: true, player: null },
    });
  expect(values).toEqual(before);
});

it('still delivers a choice made just before dispose, then removes the frame', () => {
  const lab = start();
  lab.setTelemetryOff(true);
  lab.dispose();
  expect(frame.attached).toBe(true);
  frame.load?.();
  expect(posts.at(-1)?.action).toBe('off');
  values.set(OFF, 'untouched');
  reply({ revision: 0, off: false });
  expect(frame.attached).toBe(true);
  reply({ requestId: posts.at(-1)?.requestId, revision: 1, off: true });
  expect(values.get(OFF)).toBe('untouched');
  expect(listeners).toEqual([]);
  expect(frame.attached).toBe(false);
});

it('drops an opt-in that waited for the frame when recording was switched off after dispose', () => {
  const lab = start();
  lab.setTelemetryOff(false);
  lab.dispose();
  expect(frame.attached).toBe(true);
  otherTabTurnsOff();
  // A browser drops what was posted before the frame loaded.
  posts.length = 0;
  frame.load?.();
  expect(posts).toEqual([]);
  expect(values.get(OFF)).toBe('1');
  expect(listeners).toEqual([]);
  expect(frame.attached).toBe(false);
});

it('does not deliver a waiting opt-in before this page hears that another tab switched recording off', () => {
  const lab = start();
  lab.setTelemetryOff(false);
  values.set(OFF, '1');
  posts.length = 0;
  frame.load?.();
  expect(posts.map((post) => post.action)).toEqual(['get']);
  reply({ requestId: posts[0]?.requestId, revision: 0, off: false });
  expect([values.get(OFF), lab.telemetryOn]).toEqual(['1', false]);
});
