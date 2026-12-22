import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { OFF_KEY, PLAYER_KEY } from '../../../../packages/lab-client/src/identity.ts';
import { PERSONA_ORIGINS } from '../../../../packages/lab-client/src/persona.ts';
import { identityParentAllowed } from './identity-origin.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function identityFrame() {
  const parent = { postMessage: vi.fn() };
  const frame = Object.assign(new EventTarget(), { parent });
  vi.stubGlobal('window', frame);
  const values = new Map([[PLAYER_KEY, 'a'.repeat(32)]]);
  const storage = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    removeItem: vi.fn((key: string) => values.delete(key)),
  };
  vi.stubGlobal('localStorage', storage);
  await import('./identity.ts');
  function send(origin: string, action: string) {
    const data = { type: 'hf-lab-identity', action };
    frame.dispatchEvent(Object.assign(new Event('message'), { origin, source: parent, data }));
  }
  return { send, storage, values, postMessage: parent.postMessage };
}

it.each(['get', 'off', 'on'])('ignores identity %s from an unlisted sibling', async (action) => {
  const { send, storage, postMessage } = await identityFrame();
  send('https://evil.adamwhite.work', action);
  expect(postMessage).not.toHaveBeenCalled();
  expect(storage.getItem).not.toHaveBeenCalled();
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(storage.removeItem).not.toHaveBeenCalled();
});

it('answers identity reads and applies both preference changes for every approved parent', async () => {
  const { send, values, postMessage } = await identityFrame();
  for (const origin of PERSONA_ORIGINS) {
    const player = values.get(PLAYER_KEY);
    send(origin, 'get');
    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ player, off: false }), origin);
    send(origin, 'off');
    expect(values.get(OFF_KEY)).toBe('1');
    expect(values.has(PLAYER_KEY)).toBe(false);
    expect(postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ player: null, off: true }),
      origin,
    );
    send(origin, 'on');
    expect(values.has(OFF_KEY)).toBe(false);
    expect(values.get(PLAYER_KEY)).toMatch(/^[a-f0-9]{32}$/);
    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ off: false }), origin);
  }
});

it('restricts the identity frame ancestors to exactly the approved parents', () => {
  const headers = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8');
  const rule = headers.split(/\r?\n\r?\n/).find((block) => block.split(/\r?\n/)[0] === '/lab/identity/*');
  const ancestors = rule?.match(/^ +Content-Security-Policy: .*?frame-ancestors +([^;\n]+)/m)?.[1];
  expect(ancestors?.trim().split(/\s+/).sort()).toEqual([...PERSONA_ORIGINS].sort());
});

it('admits the games site on both hosts and refuses unlisted origins', () => {
  for (const origin of [
    'https://human.adamwhite.work',
    'https://play.adamwhite.work',
    'https://pass.adamwhite.work',
    'https://pocketpicnic.party',
  ])
    expect(identityParentAllowed(origin), origin).toBe(true);
  for (const origin of [
    'https://adamwhite.work',
    'https://nested.play.adamwhite.work',
    'https://play.adamwhite.work:8443',
    'http://play.adamwhite.work',
    'http://pocketpicnic.party',
    'https://pocketpicnic.party:8443',
    'https://pocketpicnic.party.evil.com',
    'https://evilpocketpicnic.party',
    'https://www.pocketpicnic.party',
    'https://pocketpicnic.partyy',
    'https://pocketpicnic.party/',
    'https://POCKETPICNIC.PARTY',
    'null',
  ])
    expect(identityParentAllowed(origin), origin).toBe(false);
});
