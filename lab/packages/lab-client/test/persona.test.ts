import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  acceptPersona,
  boundedPersonaJson,
  closePersonaBranch,
  createPersona,
  isPersonaConsentMessage,
  isPersonaMessage,
  PERSONA_LIMITS,
  PERSONA_ORIGINS,
  type PersonaShelfState,
  personaChannel,
  validatePersona,
} from '../src/persona.ts';

afterEach(() => vi.unstubAllGlobals());
const body = {
  format: 'hf-persona/1' as const,
  castId: 'hf.cast.zeynep.pass',
  castRevision: '1',
  branchId: 'a',
  parentRevision: null,
  source: { game: 'pass', build: 'abc', engine: '2.14.1', rules: '1' },
  transfer: { format: 'hf-persona-state/1', traits: { honesty: 0.7 } },
  limitations: ['No world state.'],
};
const empty = (): PersonaShelfState => ({ revisions: [], heads: {} });
describe('persona shelf contract', () => {
  it('checks content hashes and rejects hostile structure, prototypes and byte overflow', async () => {
    const p = await createPersona(body);
    expect(await validatePersona(JSON.parse(JSON.stringify(p)))).toEqual(p);
    await expect(validatePersona({ ...p, transfer: { altered: true } })).rejects.toThrow('checksum');
    expect(() => boundedPersonaJson(JSON.parse('{"__proto__":{}}'))).toThrow('Unsafe');
    expect(() => boundedPersonaJson({ a: 'x'.repeat(33000) })).toThrow();
    let nested: unknown = 1;
    for (let n = 0; n < 26; n++) nested = { nested };
    expect(() => boundedPersonaJson(nested)).toThrow('complex');
    expect(PERSONA_ORIGINS.has('https://play.adamwhite.work')).toBe(true);
    expect(PERSONA_ORIGINS.has('https://evil.adamwhite.work')).toBe(false);
    expect(PERSONA_ORIGINS.has('http://pass.adamwhite.work')).toBe(false);
  });
  it('admits only exact participating parent windows with explicit persona opt-in', () => {
    const parent = {};
    const message = {
      type: 'hf-persona-request',
      id: 'a'.repeat(32),
      optedIn: true,
      action: 'get',
      castId: body.castId,
    };
    expect(isPersonaMessage('https://pass.adamwhite.work', parent, parent, message)).toBe(true);
    for (const action of ['prepare', 'prepareBatch']) {
      const prepare = { ...message, action };
      expect(isPersonaMessage('https://pass.adamwhite.work', parent, parent, prepare)).toBe(true);
      expect(
        isPersonaMessage('https://pass.adamwhite.work', parent, parent, {
          ...prepare,
          peerOrder: 'cast-id/2',
        }),
      ).toBe(true);
      expect(
        isPersonaMessage('https://pass.adamwhite.work', parent, parent, { ...prepare, peerOrder: 'other' }),
      ).toBe(false);
    }
    expect(isPersonaMessage('https://evil.adamwhite.work', parent, parent, message)).toBe(false);
    expect(isPersonaMessage('https://pass.adamwhite.work', {}, parent, message)).toBe(false);
    expect(
      isPersonaMessage('https://pass.adamwhite.work', parent, parent, { ...message, optedIn: false }),
    ).toBe(false);
    expect(
      isPersonaMessage('https://pass.adamwhite.work', parent, parent, { ...message, action: 'read-all' }),
    ).toBe(false);
  });
  it('advances one person transactionally, preserves other people and refuses competing histories', async () => {
    const first = await createPersona(body);
    let state = acceptPersona(empty(), first);
    const target = await createPersona({
      ...body,
      parentRevision: first.revision,
      source: { ...body.source, game: 'goodhands' },
    });
    state = acceptPersona(state, target);
    expect(acceptPersona(state, target)).toBe(state);
    const continued = await createPersona({
      ...body,
      parentRevision: target.revision,
      transfer: { continued: true },
    });
    state = acceptPersona(state, continued);
    expect(() => acceptPersona(state, target)).toThrow('conflict');
    expect(() => acceptPersona(state, target, true)).toThrow('conflict');
    expect(() => acceptPersona(state, first, true)).toThrow('conflict');
    const stale = await createPersona({
      ...body,
      parentRevision: first.revision,
      transfer: { changed: true },
    });
    expect(() => acceptPersona(state, stale)).toThrow('conflict');
    const second = await createPersona({ ...body, castId: 'hf.cast.dilan.murmur' });
    state = acceptPersona(state, second);
    expect(Object.keys(state.heads)).toHaveLength(2);
    const fork = await createPersona({ ...body, branchId: 'fork' });
    expect(() => acceptPersona(state, fork)).toThrow('conflict');
    state = acceptPersona(state, fork, true);
    expect(state.heads[first.castId]).toBe(fork.revision);
    expect(() => acceptPersona(state, stale)).toThrow('conflict');
  });
  it('prunes old non-head cache entries while preserving active heads and stale-write refusal', async () => {
    let state = empty();
    let parent: string | null = null;
    for (let n = 0; n < PERSONA_LIMITS.revisions; n++) {
      const p = await createPersona({ ...body, parentRevision: parent, transfer: { n } });
      state = acceptPersona(state, p);
      parent = p.revision;
    }
    const p = await createPersona({ ...body, parentRevision: parent, transfer: { n: 11 } });
    const oldHead = state.heads[body.castId];
    const next = acceptPersona(state, p);
    expect(next.revisions).toHaveLength(PERSONA_LIMITS.revisions);
    expect(next.heads[body.castId]).toBe(p.revision);
    expect(state.heads[body.castId]).toBe(oldHead);
    expect(state.revisions).toHaveLength(PERSONA_LIMITS.revisions);
    const stale = await createPersona({
      ...body,
      parentRevision: oldHead ?? null,
      transfer: { stale: true },
    });
    expect(() => acceptPersona(next, stale)).toThrow('conflict');
  });
});

it('reads continuity consent without enabling it at construction and preserves local consent bytes', async () => {
  let centralEnabled = false;
  const messages: Record<string, unknown>[] = [];
  function browser(origin: string) {
    const local = new Map<string, string>();
    const listeners = new Set<(event: unknown) => void>();
    let load: (() => void) | undefined;
    const frame = {
      addEventListener: (_kind: string, listener: () => void) => {
        load = listener;
      },
      contentWindow: {
        postMessage: (message: Record<string, unknown>) => {
          messages.push(message);
          if (message.type === 'hf-persona-consent' && message.action === 'set')
            centralEnabled = message.enabled === true;
          queueMicrotask(() => {
            for (const receive of listeners)
              receive({
                origin: 'https://human.adamwhite.work',
                source: frame.contentWindow,
                data: {
                  type:
                    message.type === 'hf-persona-consent' ? 'hf-persona-consent-reply' : 'hf-persona-reply',
                  id: message.id,
                  value: message.type === 'hf-persona-consent' ? centralEnabled : [],
                },
              });
          });
        },
      },
    };
    vi.stubGlobal('location', { origin });
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => local.get(key) ?? null,
      setItem: (key: string, value: string) => local.set(key, value),
    });
    vi.stubGlobal('document', {
      body: { append: () => queueMicrotask(() => load?.()) },
      createElement: () => frame,
    });
    vi.stubGlobal('window', {
      addEventListener: (_kind: string, fn: (event: unknown) => void) => listeners.add(fn),
      removeEventListener: (_kind: string, fn: (event: unknown) => void) => listeners.delete(fn),
    });
    local.set('hf-persona-opt-in', '0');
    const channel = personaChannel({ preservation: 'preserve' });
    return {
      ...channel,
      get ready() {
        return channel.ready;
      },
      get enabled() {
        return channel.enabled;
      },
      local,
    };
  }
  const source = browser('https://pass.adamwhite.work');
  expect(await source.ready).toBe(false);
  expect(source.local.get('hf-persona-opt-in')).toBe('0');
  expect(messages[0]?.action).toBe('get');
  source.setEnabled(true);
  expect(await source.ready).toBe(true);
  const target = browser('https://goodhands.adamwhite.work');
  expect(target.enabled).toBe(false);
  expect(await target.ready).toBe(true);
  expect(messages.every((message) => message.type === 'hf-persona-consent')).toBe(true);
  expect(messages.every((message) => message.envelope === undefined && message.castId === undefined)).toBe(
    true,
  );
  await expect(target.request({ action: 'list' })).resolves.toEqual([]);
  target.setEnabled(false);
  await target.ready;
  const nextGame = browser('https://hearsay.adamwhite.work');
  expect(await nextGame.ready).toBe(false);
});

it('rejects consent status exchanges from unapproved origins, sibling frames and malformed choices', () => {
  const parent = {};
  const request = { type: 'hf-persona-consent', id: 'a'.repeat(32), action: 'get' };
  expect(isPersonaConsentMessage('https://pass.adamwhite.work', parent, parent, request)).toBe(true);
  expect(isPersonaConsentMessage('https://evil.adamwhite.work', parent, parent, request)).toBe(false);
  expect(isPersonaConsentMessage('https://pass.adamwhite.work', {}, parent, request)).toBe(false);
  expect(
    isPersonaConsentMessage('https://pass.adamwhite.work', parent, parent, {
      ...request,
      action: 'set',
      enabled: 'true',
    }),
  ).toBe(false);
});

it('accepts asynchronous shelf replies on the transferred request port without weakening window checks', async () => {
  const values = new Map<string, string>();
  let loaded: (() => void) | undefined;
  const post = vi.fn((message: Record<string, unknown>, origin: string, ports?: MessagePort[]) => {
    expect(origin).toBe('https://human.adamwhite.work');
    const port = ports?.[0];
    expect(port).toBeDefined();
    queueMicrotask(() => {
      port?.postMessage({
        type: message.type === 'hf-persona-consent' ? 'hf-persona-consent-reply' : 'hf-persona-reply',
        id: message.id,
        value: message.type === 'hf-persona-consent' ? true : [],
      });
      port?.close();
    });
  });
  const frame = {
    contentWindow: { postMessage: post },
    addEventListener: (_type: string, fn: () => void) => {
      loaded = fn;
    },
  };
  vi.stubGlobal('location', { origin: 'https://pass.adamwhite.work' });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  vi.stubGlobal('document', {
    body: { append: () => queueMicrotask(() => loaded?.()) },
    createElement: () => frame,
  });
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  const shelf = personaChannel();
  expect(await shelf.ready).toBe(true);
  await expect(shelf.request({ action: 'list' })).resolves.toEqual([]);
  expect(post).toHaveBeenCalledTimes(2);
});

it('starts the first shelf exchange after synchronous module initialization', async () => {
  const values = new Map<string, string>();
  let loaded: (() => void) | undefined;
  const post = vi.fn((message: Record<string, unknown>, origin: string, ports?: MessagePort[]) => {
    expect(origin).toBe('https://human.adamwhite.work');
    const port = ports?.[0];
    expect(port).toBeDefined();
    queueMicrotask(() => {
      port?.postMessage({
        type: message.type === 'hf-persona-consent' ? 'hf-persona-consent-reply' : 'hf-persona-reply',
        id: message.id,
        value: message.type === 'hf-persona-consent' ? true : [],
      });
      port?.close();
    });
  });
  const frame = {
    contentWindow: { postMessage: post },
    addEventListener: (_type: string, fn: () => void) => {
      loaded = fn;
    },
  };
  let initializing = true;
  vi.stubGlobal('location', {
    get origin() {
      if (initializing) throw new Error('Module initialization is still running.');
      return 'https://pass.adamwhite.work';
    },
  });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  vi.stubGlobal('document', {
    body: { append: () => queueMicrotask(() => loaded?.()) },
    createElement: () => frame,
  });
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  const shelf = personaChannel();
  initializing = false;
  expect(await shelf.ready).toBe(true);
  await expect(shelf.request({ action: 'list' })).resolves.toEqual([]);
  expect(post).toHaveBeenCalledTimes(2);
});

it('refuses a fork that reuses the id of any earlier branch, not only of the head', async () => {
  const first = await createPersona(body);
  const dead = await closePersonaBranch(first, body.source, 5);
  let state = acceptPersona(acceptPersona({ revisions: [], heads: {} }, first), dead);
  state = acceptPersona(state, await createPersona({ ...body, branchId: 'other' }), true);
  const again = await createPersona({ ...body, transfer: { again: true } });
  expect(() => acceptPersona(state, again, true)).toThrow('A fork needs a new branch and no parent.');
  // Another person may use the same branch id.
  const someone = await createPersona({ ...body, castId: 'hf.cast.dilan.murmur' });
  expect(acceptPersona(state, someone, true).heads[someone.castId]).toBe(someone.revision);
});

it('checks, hashes and returns the content as it was at the call when the caller changes it meanwhile', async () => {
  const original = { ...body, transfer: { traits: { honesty: 0.7 } } };
  const p = await createPersona(original);
  const before = structuredClone(p);
  const validating = validatePersona(p);
  (p.transfer.traits as { honesty: number }).honesty = 0.1;
  expect(await validating).toEqual(before);
  const creating = createPersona(original);
  original.transfer.traits.honesty = 0.1;
  expect(await creating).toEqual(before);
});

/** A shelf frame whose load and replies the test controls. */
function shelfPage() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const values = new Map<string, string>();
  const posts: Record<string, unknown>[] = [];
  const listeners = new Set<(event: unknown) => void>();
  let load: (() => void) | undefined;
  const frame = {
    addEventListener: (_type: string, fn: () => void) => {
      load = fn;
    },
    contentWindow: { postMessage: (message: Record<string, unknown>) => posts.push(message) },
  };
  vi.stubGlobal('MessageChannel', undefined);
  vi.stubGlobal('location', { origin: 'https://pass.adamwhite.work' });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  vi.stubGlobal('document', { body: { append: () => {} }, createElement: () => frame });
  vi.stubGlobal('window', {
    addEventListener: (_type: string, fn: (event: unknown) => void) => listeners.add(fn),
    removeEventListener: (_type: string, fn: (event: unknown) => void) => listeners.delete(fn),
  });
  const pass = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
  return {
    posts,
    pass,
    load: async () => {
      load?.();
      await pass();
    },
    reply: async (index: number, value: unknown) => {
      const message = posts[index];
      if (!message) throw new Error(`No message ${index}`);
      const type = message.type === 'hf-persona-consent' ? 'hf-persona-consent-reply' : 'hf-persona-reply';
      for (const receive of [...listeners])
        receive({
          origin: 'https://human.adamwhite.work',
          source: frame.contentWindow,
          data: { type, id: message.id, value },
        });
      await pass();
    },
    stored: () => values.get('hf-persona-opt-in'),
  };
}

describe('shelf channel timing', () => {
  afterEach(() => vi.useRealTimers());

  it('serves later requests through a frame that loaded after the first exchange gave up', async () => {
    const page = shelfPage();
    const shelf = personaChannel();
    await page.pass(3000);
    expect(await shelf.ready).toBe(false);
    expect(page.posts).toEqual([]);
    await page.pass(1000);
    await page.load();
    shelf.setEnabled(true);
    const list = shelf.request({ action: 'list' });
    await page.pass();
    expect(page.posts[0]).toMatchObject({ type: 'hf-persona-consent', action: 'set', enabled: true });
    await page.reply(0, true);
    expect(page.posts[1]).toMatchObject({ type: 'hf-persona-request', action: 'list' });
    await page.reply(1, []);
    expect(await list).toEqual([]);
    expect(page.posts[1]).not.toHaveProperty('peerOrder');
    const request = shelf.request({ action: 'prepare', castId: body.castId });
    await page.pass();
    expect(page.posts[2]).toMatchObject({ action: 'prepare', peerOrder: 'cast-id/2' });
    await page.reply(2, null);
    expect(await request).toBeNull();
    const batch = shelf.request({ action: 'prepareBatch', castIds: [body.castId] });
    await page.pass();
    expect(page.posts[3]).toMatchObject({ action: 'prepareBatch', peerOrder: 'cast-id/2' });
    await page.reply(3, { inputs: [] });
    expect(await batch).toEqual({ inputs: [] });
  });

  it('still refuses each exchange after three seconds while the frame never loads', async () => {
    const page = shelfPage();
    const shelf = personaChannel();
    await page.pass(3000);
    shelf.setEnabled(true);
    await page.pass(3000);
    expect(await shelf.ready).toBe(true);
    const list = shelf.request({ action: 'list' }).catch(String);
    await page.pass(3000);
    expect(await list).toContain('Shelf unavailable');
    expect(page.posts).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps a newer continuity choice when an older consent answer arrives and the set is never answered', async () => {
    const page = shelfPage();
    const shelf = personaChannel();
    await page.pass();
    await page.load();
    shelf.setEnabled(false);
    await page.reply(0, true);
    expect(page.posts[1]).toMatchObject({ action: 'set', enabled: false });
    expect([page.stored(), shelf.enabled]).toEqual(['0', false]);
    await page.pass(3000);
    expect(await shelf.ready).toBe(false);
    expect([page.stored(), shelf.enabled]).toEqual(['0', false]);
  });

  it('ignores the answer to an earlier set after a later choice', async () => {
    const page = shelfPage();
    const shelf = personaChannel();
    await page.pass();
    await page.load();
    await page.reply(0, false);
    shelf.setEnabled(true);
    await page.pass();
    shelf.setEnabled(false);
    await page.reply(1, true);
    expect([page.stored(), shelf.enabled]).toEqual(['0', false]);
    await page.reply(2, false);
    expect(await shelf.ready).toBe(false);
  });

  it('does not post a waiting request once the player turned continuity off', async () => {
    const page = shelfPage();
    const shelf = personaChannel();
    await page.pass();
    await page.load();
    const list = shelf.request({ action: 'list' }).catch(String);
    shelf.setEnabled(false);
    await page.reply(0, true);
    await page.reply(1, false);
    expect(await list).toContain('Enable fictional person continuity first.');
    expect(page.posts.map((message) => message.type)).not.toContain('hf-persona-request');
  });

  it('rechecks the choice after a request waited for the frame', async () => {
    const page = shelfPage();
    const shelf = personaChannel();
    await page.pass(3000);
    shelf.setEnabled(true);
    await page.pass(3000);
    const list = shelf.request({ action: 'list' }).catch(String);
    await page.pass(1000);
    shelf.setEnabled(false);
    await page.load();
    await page.pass(3000);
    expect(await list).toContain('Enable fictional person continuity first.');
    expect(page.posts.map((message) => message.type)).not.toContain('hf-persona-request');
  });
});
