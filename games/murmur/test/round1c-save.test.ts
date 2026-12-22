// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GAME_VERSION } from '../src/sim/game.ts';
import { memoryDb } from './memory-db.ts';

vi.mock('../src/ui/lab.ts', () => ({
  lab: { screen: vi.fn(), trackRun: vi.fn(), setPersonaRecording: vi.fn(), captureSave: vi.fn() },
}));
vi.mock('../src/ui/continuity.ts', () => ({
  gateContinuity: vi.fn(async () => {}),
  installContinuity: vi.fn(),
  invalidateContinuity: vi.fn(),
  shelf: { ready: Promise.resolve() },
}));

const saveKey = 'murmur-week-v1';
const oldKey = 'murmur-save-v1';
const oldWeeks = {
  'plain inputs': JSON.stringify({ version: '0.9.0', seed: 17, inputs: [] }),
  'a replay save': JSON.stringify({ format: 'murmur-replay-save/1', host: { version: '0.11.0', day: 3 } }),
  'a packed notebook': JSON.stringify({ format: 'murmur-notebook/1', encoding: 'gzip-base64', data: 'H4sI' }),
  'a damaged save': '{malformed saved notebook',
};
let app: typeof import('../src/ui/app.ts');

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('location', new URL('http://localhost/'));
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('indexedDB', memoryDb());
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

/** A week in play, left for the title page. */
async function leaveAWeek(seed = 17, version = GAME_VERSION) {
  app.tester.start(seed, version);
  app.tester.skipToCard();
  button('#menu').click();
  button('#bp-title').click();
  await app.tester.flushSave();
  const log = localStorage.getItem(saveKey);
  if (!log) throw Error('The week was not saved.');
  return log;
}

it.each(Object.entries(oldWeeks))(
  'shows one plain page for %s, and starts a new week from it',
  async (_name, raw) => {
    localStorage.setItem(oldKey, raw);
    await app.start();
    expect(document.querySelector('#old-week')?.textContent).toBe(
      'This week was made in an earlier version and can’t continue.',
    );
    expect(document.querySelector('#cont')).toBeNull();
    expect(document.querySelector('#halil-go')).not.toBeNull();
    expect(localStorage.getItem(oldKey)).toBe(raw);
    expect(button('#confirm-new').textContent).toBe('Start a new week');
    button('#confirm-new').click();
    await vi.waitFor(() => expect(document.querySelector('#hush')).not.toBeNull(), { timeout: 30_000 });
    expect(app.tester.state).toMatchObject({ version: GAME_VERSION, day: 1 });
    expect(localStorage.getItem(oldKey)).toBeNull();
    expect(JSON.parse(localStorage.getItem(saveKey) ?? '{}')).toMatchObject({
      format: 'murmur-week/1',
      day: 1,
    });
  },
  60_000,
);

it('keeps an old week until the new one is stored', async () => {
  localStorage.setItem(oldKey, oldWeeks['plain inputs']);
  await app.start();
  failSaveWrites();
  button('#confirm-new').click();
  await vi.waitFor(() => expect(document.querySelector('#hush')).not.toBeNull(), { timeout: 30_000 });
  expect(localStorage.getItem(oldKey)).toBe(oldWeeks['plain inputs']);
  expect(document.getElementById('save-warning')?.textContent).toContain('could not be saved');
}, 60_000);

it.each(['0.15.0', GAME_VERSION])(
  'opens the saved %s week with the choice made just before the page closed',
  async (version) => {
    await leaveAWeek(17, version);
    await vi.waitFor(() => expect(document.getElementById('cont')).not.toBeNull());
    button('#cont').click();
    await vi.waitFor(() => expect(document.getElementById('hush')).not.toBeNull());
    // This answer reaches the log at once. Its day has not ended, so no copy holds it.
    app.tester.quiet();
    const left = app.tester.state;
    const log = localStorage.getItem(saveKey);
    expect(log).toContain('"kind":"quiet"');
    const db = indexedDB;
    vi.resetModules();
    document.body.innerHTML = '<main id="app"></main>';
    vi.stubGlobal('indexedDB', db);
    app = await import('../src/ui/app.ts');
    await app.start();
    expect(button('#cont').textContent).toContain('Resume · Mon');
    button('#cont').click();
    await vi.waitFor(() => expect(app.tester.state).not.toBeNull(), { timeout: 30_000 });
    expect(app.tester.state?.version).toBe(version);
    expect(app.tester.state?.inputs).toEqual(left?.inputs);
    expect(app.tester.state?.minute).toBe(left?.minute);
    app.tester.skipToCard();
    app.tester.quiet();
    expect(document.getElementById('save-warning')).toBeNull();
  },
  60_000,
);

it('plays the week again from its choices when the copy is gone', async () => {
  const log = await leaveAWeek();
  vi.resetModules();
  document.body.innerHTML = '<main id="app"></main>';
  vi.stubGlobal('indexedDB', memoryDb());
  localStorage.setItem(saveKey, log);
  app = await import('../src/ui/app.ts');
  await app.start();
  button('#cont').click();
  await vi.waitFor(() => expect(app.tester.state).not.toBeNull(), { timeout: 30_000 });
  expect(app.tester.state).toMatchObject({ seed: 17, day: 1, card: { moment: 'alarm-1' } });
  expect(document.querySelector('#old-week')).toBeNull();
}, 60_000);

async function resumeDamagedCopy(guests: boolean) {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const data = JSON.parse(await leaveAWeek(17, '0.15.0'));
  if (guests) data.guests = true;
  const log = JSON.stringify(data);
  localStorage.setItem(saveKey, log);
  const { storeCopy } = await import('../src/ui/week-save.ts');
  await storeCopy(data.id, new Uint8Array([31, 139, 8, 0, 1, 2, 3]));
  vi.resetModules();
  document.body.innerHTML = '<main id="app"></main>';
  app = await import('../src/ui/app.ts');
  await app.start();
  button('#cont').click();
  return log;
}

it('resumes the saved week from its log when the copy is damaged', async () => {
  const log = await resumeDamagedCopy(false);
  await vi.waitFor(() => expect(document.querySelector('#hush')).not.toBeNull());
  expect(document.querySelector('#old-week')).toBeNull();
  expect(app.tester.state).toMatchObject({ version: '0.15.0', seed: 17, card: { moment: 'alarm-1' } });
  expect(localStorage.getItem(saveKey)).toBe(log);
});

it('offers a fresh start when a damaged copy held the only guest data', async () => {
  const log = await resumeDamagedCopy(true);
  await vi.waitFor(() => expect(document.querySelector('#old-week')).not.toBeNull());
  expect(document.querySelector('#old-week')?.textContent).toBe('This saved week can’t be opened any more.');
  button('#confirm-new').click();
  await vi.waitFor(() => expect(document.querySelector('#hush')).not.toBeNull(), { timeout: 30_000 });
  expect(localStorage.getItem(saveKey)).not.toBe(log);
}, 60_000);

it('asks before a new game replaces the saved week', async () => {
  const log = await leaveAWeek();
  button('#new').click();
  expect(document.querySelector<HTMLElement>('#new-confirm')?.hidden).toBe(false);
  button('#cancel-new').click();
  button('#other-ways').click();
  button('#second').click();
  expect(document.querySelector<HTMLElement>('#second-confirm')?.hidden).toBe(false);
  button('#second-cancel').click();
  expect(localStorage.getItem(saveKey)).toBe(log);
}, 60_000);

it('shows a waiting page before opening week two and ignores another activation', async () => {
  await app.start();
  const log = await leaveAWeek();
  const { lab } = await import('../src/ui/lab.ts');
  const runKey = vi.mocked(lab.trackRun).mock.lastCall?.[1]?.runKey;
  const opening = vi.spyOn(await import('../src/ui/second-week.ts'), 'openSecondWeek');
  const newGame = button('#new');
  button('#other-ways').click();
  button('#second').click();
  const confirm = button('#second-confirm-new');
  confirm.click();
  const waiting = document.querySelector('#opening-week');
  expect(waiting?.textContent).toBe('Her first week is being played…');
  expect(document.querySelector('#app button, #app [role="dialog"]')).toBeNull();
  expect(opening).not.toHaveBeenCalled();
  expect(localStorage.getItem(saveKey)).toBe(log);
  confirm.click();
  newGame.click();
  expect(document.querySelector('#opening-week')).toBe(waiting);
  await vi.waitFor(() => expect(document.querySelector('#dayroot')).not.toBeNull(), { timeout: 3_000 });
  expect(opening).toHaveBeenCalledTimes(1);
  expect(app.tester.state).toMatchObject({ version: GAME_VERSION, day: 8 });
  const written = JSON.parse(localStorage.getItem(saveKey) ?? '{}');
  expect(written).toMatchObject({ seed: 17, day: 8 });
  expect(runKey?.()).toBe(written.id);
  expect(written.id).not.toBe(JSON.parse(log).id);
});

it.each(['copy', 'log'])(
  'reports a failed second-week %s write on the title and can still resume the previous week',
  async (part) => {
    const log = await leaveAWeek(23);
    if (part === 'copy')
      vi.spyOn(await import('../src/ui/week-save.ts'), 'storeCopy').mockRejectedValueOnce(
        Error('Copy failed'),
      );
    else failSaveWrites();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    button('#other-ways').click();
    button('#second').click();
    button('#second-confirm-new').click();
    await vi.waitFor(() =>
      expect(document.querySelector('.start-error')?.textContent).toContain(
        'We could not start the second week. Your saved week is still here.',
      ),
    );
    expect(localStorage.getItem(saveKey)).toBe(log);
    button('#cont').click();
    await vi.waitFor(() => expect(document.querySelector('#hush')).not.toBeNull());
    expect(app.tester.state).toMatchObject({ seed: 23, day: 1 });
  },
);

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
  const log = await leaveAWeek();
  button('#new').click();
  const otherTab = log.replace('"seed":17', '"seed":19');
  expect(otherTab).not.toBe(log);
  localStorage.setItem(saveKey, otherTab);
  button('#confirm-new').click();
  await vi.waitFor(() => expect(document.querySelector('#hush')).not.toBeNull(), { timeout: 10_000 });
  expect(localStorage.getItem(saveKey)).toBe(otherTab);
  expect(document.getElementById('save-warning')?.textContent).toContain('could not be saved');
});

it('keeps the browser copy on file selection until Load and replace notebook is confirmed', async () => {
  const log = await leaveAWeek();
  const playing = app.tester.state;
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
  expect(localStorage.getItem(saveKey)).toBe(log);
  button('#load-cancel').click();
  expect(app.tester.state).toBe(playing);
  expect(localStorage.getItem(saveKey)).toBe(log);
  select();
  await vi.waitFor(() => expect(document.getElementById('load-confirm')).not.toBeNull());
  button('#load-confirm').click();
  // The new week is stored before the old one is given up.
  await vi.waitFor(() => expect(JSON.parse(localStorage.getItem(saveKey) ?? '{}').seed).toBe(23), {
    timeout: 20_000,
  });
  await vi.waitFor(() => expect(app.tester.state?.seed).toBe(23));
  await vi.waitFor(() => expect(document.querySelector('#hush')).not.toBeNull(), { timeout: 20_000 });
}, 60_000);

it('refuses a file from an earlier version with one sentence, and keeps the week', async () => {
  const log = await leaveAWeek();
  button('#menu').click();
  const file = document.querySelector<HTMLInputElement>('#file');
  if (!file) throw Error('Missing run file input');
  const data = new DataTransfer();
  data.items.add(new File([oldWeeks['plain inputs']], 'run.json'));
  file.files = data.files;
  file.dispatchEvent(new Event('change', { bubbles: true }));
  await vi.waitFor(() =>
    expect(document.body.textContent).toContain(
      'This week was made in an earlier version and can’t continue.',
    ),
  );
  expect(localStorage.getItem(saveKey)).toBe(log);
}, 60_000);
