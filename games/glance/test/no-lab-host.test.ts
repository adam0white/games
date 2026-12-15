/** The game starts when the page that keeps people across games is blocked, down or silent. The real lab client
 * runs here against a frame that never replies, as a browser shows each of the three. */
import { type Lab, type PersonaRequest, personaChannel } from '@adam0white/lab-client';
import { IDBFactory } from 'fake-indexeddb';
import { afterAll, expect, it, vi } from 'vitest';
import { Continuity } from '../src/continuity.ts';
import { CandidateValidation } from '../src/validation.ts';

// The client's own limits can end after a test does, so the stand-ins stay until the whole file is done.
afterAll(async () => {
  await new Promise((done) => setTimeout(done, 3500));
  vi.unstubAllGlobals();
}, 10_000);

const lab = {
  build: () => ({ c: 'test' }),
  setPersonaRecording() {},
  allowPersonaRecording() {},
} as unknown as Lab;

/** Without a Worker the checks run here, as in Node; they refuse when a window says this is a browser. */
const checks = CandidateValidation.prototype as unknown as { prepare(...args: unknown[]): Promise<unknown> };
const prepare = checks.prepare;
checks.prepare = function (...args) {
  const page = globalThis.window;
  vi.stubGlobal('window', undefined);
  const work = prepare.apply(this, args);
  vi.stubGlobal('window', page);
  return work;
};

/** A blocked frame and an error page both finish loading, and nothing in them replies. A silent host never loads. */
function host(loads: boolean) {
  const sent: string[] = [];
  vi.stubGlobal('location', { origin: 'https://pocketpicnic.party', hostname: 'pocketpicnic.party' });
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('document', {
    createElement: () =>
      Object.assign(new EventTarget(), {
        contentWindow: { postMessage: (m: { action: string }) => sent.push(m.action) },
      }),
    body: {
      append: (frame: EventTarget) => loads && setTimeout(() => frame.dispatchEvent(new Event('load'))),
    },
  });
  return sent;
}

it.each([
  ['aborted', true],
  ['answering 503', true],
  ['never answering', false],
])(
  'starts, starts again and resumes with the host %s',
  async (_name, loads) => {
    const sent = host(loads);
    const c = new Continuity(lab, personaChannel());
    for (const seed of [7, 8]) {
      const pressed = performance.now();
      const state = await c.fresh(seed);
      expect(performance.now() - pressed).toBeLessThan(10_000);
      expect(state.people.map((p) => p.id)).toEqual(['dai', 'callum', 'nerys', 'bilal', 'wren']);
      expect(state.chapter ?? null).toBeNull();
      expect(c.heads).toEqual([]);
      const later = new Continuity(lab, personaChannel());
      expect((await later.loadLocal(c.localSave(state))).seed).toBe(seed);
      // The end of a run asks nothing of the host either.
      expect((await c.checkpointAll()).published).toBe(0);
    }
    expect(sent.filter((action) => action.startsWith('put'))).toEqual([]);
  },
  60_000,
);

const answering = (request: (r: PersonaRequest) => Promise<unknown>) => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  return new Continuity(lab, { enabled: true, ready: Promise.resolve(), setEnabled() {}, request } as never);
};

it('starts without them while the title still offers an opening that holds these people', async () => {
  const request = vi.fn(async () => null);
  const c = answering(request);
  vi.spyOn(c, 'pendingPreparations').mockResolvedValue([{ phase: 'unknown' }] as never);
  expect((await c.fresh(7)).people).toHaveLength(5);
  expect(c.heads).toEqual([]);
  expect(request).not.toHaveBeenCalled();
}, 60_000);

it('still refuses a real conflict about who holds a person', async () => {
  const c = answering(async () => {
    throw new Error('The current history has changed.');
  });
  await expect(c.fresh(7)).rejects.toThrow('has changed');
}, 60_000);

it.each(['ready', 'request'])(
  'does not wait for a host whose %s never settles',
  async (part) => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    const never = new Promise<never>(() => {});
    const c = new Continuity(lab, {
      enabled: true,
      ready: part === 'ready' ? never : Promise.resolve(),
      setEnabled() {},
      request: () => never,
    } as never);
    expect((await c.fresh(7)).people).toHaveLength(5);
  },
  30_000,
);
