/** The game starts when the page that keeps people across games is blocked, down or silent. The real lab client
 * runs here against a frame that never replies, as a browser shows each of the three. */
import { type Lab, type PersonaRequest, personaChannel } from '@adam0white/lab-client';

import { afterAll, expect, it, vi } from 'vitest';
import { Continuity } from '../src/ui/continuity.ts';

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

/** A blocked frame and an error page both finish loading, and nothing in them replies. A silent host never loads. */
function host(loads: boolean) {
  const sent: string[] = [];
  vi.stubGlobal('location', { origin: 'https://pocketpicnic.party', hostname: 'pocketpicnic.party' });
  vi.stubGlobal('window', new EventTarget());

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
    const continuity = new Continuity(lab, personaChannel());
    for (const seed of [8, 9]) {
      const pressed = performance.now();
      const state = await continuity.fresh(seed);
      expect(performance.now() - pressed).toBeLessThan(10_000);
      expect(state.climb.people).toHaveLength(5);
      expect(state.season.chapter ?? null).toBeNull();
      expect(continuity.ownership()).toMatchObject({ localOnly: true, heads: [], fileOrigin: false });
      // The end of a climb and the next one ask nothing of the host.
      await continuity.checkpointAll();
      const later = new Continuity(lab, personaChannel());
      await later.restoreOwnership(state, continuity.ownership());
      expect(later.localOnly).toBe(true);
    }
    expect(sent.filter((action) => action.startsWith('put'))).toEqual([]);
  },
  60_000,
);

/** The shelf of a first visit: nobody has been in another game. */
const shelf = (request: (r: PersonaRequest) => Promise<unknown>) =>
  new Continuity(lab, { enabled: true, ready: Promise.resolve(true), setEnabled() {}, request } as never);

it('keeps its claim when the host stops answering in the middle of it', async () => {
  const continuity = shelf(async (r) => {
    if (r.action === 'putBatch') throw new Error('Shelf unavailable. Use a local file.');
    return null;
  });
  await continuity.fresh(8);
  expect(continuity.localOnly).toBe(false);
  expect(continuity.heads).toHaveLength(5);
});

it('sends no history and lets the next climb start when the host has gone by the end of one', async () => {
  let gone = false;
  const sent: string[] = [];
  const continuity = shelf((r) => {
    sent.push(r.action);
    return gone ? new Promise(() => {}) : Promise.resolve(null);
  });
  await continuity.fresh(8);
  gone = true;
  sent.length = 0;
  await continuity.checkpointAll();
  expect(sent).toEqual(['get']);
  expect(continuity.status).toContain('could not be saved this time');
}, 30_000);

it('still refuses a real conflict about who holds a person', async () => {
  const continuity = shelf(async (r) => {
    if (r.action === 'putBatch') throw new Error('The current history has changed.');
    return null;
  });
  await expect(continuity.fresh(8)).rejects.toThrow('has changed');
});

it.each(['ready', 'request'])(
  'does not wait for a host whose %s never settles',
  async (part) => {
    const never = new Promise<never>(() => {});
    const continuity = new Continuity(lab, {
      enabled: true,
      ready: part === 'ready' ? never : Promise.resolve(true),
      setEnabled() {},
      request: () => never,
    } as never);
    expect((await continuity.fresh(8)).climb.people).toHaveLength(5);
    expect(continuity.localOnly).toBe(true);
  },
  30_000,
);
