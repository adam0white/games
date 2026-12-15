// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GAME_VERSION } from '../src/sim/game.ts';

vi.mock('../src/ui/lab.ts', () => ({
  lab: { screen: vi.fn(), trackRun: vi.fn(), setPersonaRecording: vi.fn(), captureSave: vi.fn() },
}));
vi.mock('../src/ui/continuity.ts', () => ({
  gateContinuity: vi.fn(async () => {}),
  installContinuity: vi.fn(),
  invalidateContinuity: vi.fn(),
  shelf: { ready: Promise.resolve() },
}));

const saveKey = 'murmur-save-v1';
const oldNotebook = JSON.stringify({ version: '0.9.0', seed: 17, inputs: [] });
let app: typeof import('../src/ui/app.ts');

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('location', new URL('http://localhost/'));
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  document.body.innerHTML = '<main id="app"></main>';
  localStorage.clear();
  app = await import('../src/ui/app.ts');
});

afterEach(async () => {
  await app.tester.flushSave();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function button(selector: string) {
  const item = document.querySelector<HTMLButtonElement>(selector);
  if (!item) throw Error(`Missing ${selector}`);
  return item;
}

function failSaveWrites() {
  const storage = localStorage;
  vi.stubGlobal('localStorage', {
    getItem: storage.getItem.bind(storage),
    setItem(key: string, value: string) {
      if (key === saveKey) throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
      storage.setItem(key, value);
    },
    removeItem: storage.removeItem.bind(storage),
  });
}

it('requires confirmation on Start and exposes a 0.9.0 notebook download on the title', async () => {
  localStorage.setItem(saveKey, oldNotebook);
  await app.start();
  button('#new').click();
  expect(document.querySelector<HTMLElement>('#new-confirm')?.hidden).toBe(false);
  expect(localStorage.getItem(saveKey)).toBe(oldNotebook);
  expect(button('#download-old').closest('.title')).not.toBeNull();
  button('#cancel-new').click();
  expect(localStorage.getItem(saveKey)).toBe(oldNotebook);
  expect(app.tester.state).toBeNull();
});

it('requires confirmation before replacing an unreadable notebook from Other ways to begin', async () => {
  const unreadable = '{malformed saved notebook';
  localStorage.setItem(saveKey, unreadable);
  await app.start();
  button('#other-ways').click();
  button('#next-edition').click();
  expect(document.querySelector<HTMLElement>('#second-confirm')?.hidden).toBe(false);
  expect(localStorage.getItem(saveKey)).toBe(unreadable);
  button('#second-cancel').click();
  expect(app.tester.state).toBeNull();
});

it('keeps the previous notebook when a confirmed replacement cannot be written', async () => {
  localStorage.setItem(saveKey, oldNotebook);
  await app.start();
  button('#new').click();
  failSaveWrites();
  button('#confirm-new').click();
  await vi.waitFor(() => expect(document.querySelector('#hush')).not.toBeNull(), { timeout: 10_000 });
  expect(localStorage.getItem(saveKey)).toBe(oldNotebook);
});

it('reports a quota failure immediately after Say nothing and keeps the previous checkpoint', async () => {
  app.tester.start(17);
  app.tester.skipToCard();
  await app.tester.flushSave();
  const previous = localStorage.getItem(saveKey);
  expect(previous).not.toBeNull();
  failSaveWrites();
  app.tester.quiet();
  expect(app.tester.state?.inputs.at(-1)?.kind).toBe('quiet');
  expect(document.querySelector('[role="alert"]')?.textContent).toContain('This choice could not be saved.');
  expect(localStorage.getItem(saveKey)).toBe(previous);
});

it('preserves the notebook written by another tab after the replacement prompt', async () => {
  localStorage.setItem(saveKey, oldNotebook);
  await app.start();
  button('#new').click();
  const otherTab = JSON.stringify({ version: '0.9.0', seed: 19, inputs: [] });
  localStorage.setItem(saveKey, otherTab);
  button('#confirm-new').click();
  await vi.waitFor(() => expect(document.querySelector('#hush')).not.toBeNull(), { timeout: 10_000 });
  expect(localStorage.getItem(saveKey)).toBe(otherTab);
  expect(document.getElementById('save-warning')?.textContent).toContain('could not be saved');
});

it('keeps the browser copy on file selection until Load and replace notebook is confirmed', async () => {
  localStorage.setItem(saveKey, oldNotebook);
  await app.start();
  button('#menu').click();
  const file = document.querySelector<HTMLInputElement>('#file');
  if (!file) throw Error('Missing run file input');
  const select = () => {
    const data = new DataTransfer();
    data.items.add(new File([JSON.stringify({ version: GAME_VERSION, seed: 23, inputs: [] })], 'run.json'));
    file.files = data.files;
    file.dispatchEvent(new Event('change', { bubbles: true }));
  };
  select();
  await vi.waitFor(() => expect(document.getElementById('load-confirm')).not.toBeNull());
  expect(localStorage.getItem(saveKey)).toBe(oldNotebook);
  button('#load-cancel').click();
  expect(app.tester.state).toBeNull();
  expect(localStorage.getItem(saveKey)).toBe(oldNotebook);
  select();
  await vi.waitFor(() => expect(document.getElementById('load-confirm')).not.toBeNull());
  button('#load-confirm').click();
  await vi.waitFor(() => expect(app.tester.state?.seed).toBe(23));
  expect(localStorage.getItem(saveKey)).not.toBe(oldNotebook);
});

it('resumes and saves after this tab compacts the checkpoint shown on the title', async () => {
  app.tester.start(17);
  app.tester.skipToCard();
  await app.tester.flushSave();
  const codec = await import('../src/ui/notebook.ts');
  const compress = codec.compactNotebook;
  const pause = Promise.withResolvers<void>();
  vi.spyOn(codec, 'compactNotebook').mockImplementationOnce(async (run) => {
    await pause.promise;
    return compress(run);
  });
  button('#menu').click();
  button('#bp-title').click();
  try {
    await vi.waitFor(() => expect(document.getElementById('cont')).not.toBeNull());
    expect(localStorage.getItem(saveKey)).toContain('murmur-replay-save/1');
  } finally {
    pause.resolve();
  }
  await app.tester.flushSave();
  expect(localStorage.getItem(saveKey)).toContain('murmur-notebook/1');
  button('#cont').click();
  await vi.waitFor(() => expect(document.getElementById('hush')).not.toBeNull());
  app.tester.quiet();
  expect(document.getElementById('save-warning')).toBeNull();
  expect(localStorage.getItem(saveKey)).toContain('"kind":"quiet"');
});
