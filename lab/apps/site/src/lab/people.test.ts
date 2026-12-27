// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { URL as NodeURL } from 'node:url';
import { expect, it, vi } from 'vitest';
import { PERSONA_CONSENT_KEY } from '../../../../packages/lab-client/src/persona.ts';
import { shelfRequest } from './persona-store.ts';

vi.mock('./persona-store.ts', () => ({ shelfRequest: vi.fn(async () => []) }));

it('exposes continuity on the shelf without rewriting preferences or changing recording', async () => {
  document.body.innerHTML =
    readFileSync(new NodeURL('../../lab/people/index.html', import.meta.url), 'utf8').split('<script')[0] ??
    '';
  vi.stubGlobal('localStorage', window.localStorage);
  localStorage.setItem('hf-lab-recording-off', '1');
  const get = vi.spyOn(window.localStorage, 'getItem');
  const set = vi.spyOn(window.localStorage, 'setItem');
  try {
    await import('./people.ts');
    const toggle = document.querySelector<HTMLInputElement>('#continuity');
    if (!toggle) throw new Error('Missing shelf preference');
    const refresh = () => window.dispatchEvent(new StorageEvent('storage', { key: PERSONA_CONSENT_KEY }));
    expect(toggle.checked).toBe(true);
    expect(set).not.toHaveBeenCalled();
    toggle.click();
    expect(toggle.checked).toBe(false);
    expect(localStorage.getItem(PERSONA_CONSENT_KEY)).toBe('0');
    toggle.click();
    expect(toggle.checked).toBe(true);
    expect(localStorage.getItem(PERSONA_CONSENT_KEY)).toBe('1');
    expect(set.mock.calls.map(([key]) => key)).toEqual([PERSONA_CONSENT_KEY, PERSONA_CONSENT_KEY]);
    expect(localStorage.getItem('hf-lab-recording-off')).toBe('1');
    expect(shelfRequest).toHaveBeenCalledExactlyOnceWith({ action: 'list' });
    localStorage.setItem(PERSONA_CONSENT_KEY, 'unknown');
    refresh();
    expect(toggle.checked).toBe(false);
    set.mockImplementationOnce(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    toggle.click();
    expect(toggle.checked).toBe(false);
    expect(document.querySelector('#continuity-status')?.textContent).toContain('could not save');
    get.mockImplementationOnce(() => {
      throw new DOMException('Denied', 'SecurityError');
    });
    refresh();
    expect(toggle.checked).toBe(false);
    expect(toggle.disabled).toBe(true);
  } finally {
    get.mockRestore();
    set.mockRestore();
    localStorage.clear();
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  }
});
