// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { admitNative } from '../src/file-admission.ts';
import { exportRun, type GameState, replay } from '../src/sim/dam.ts';
import { exportCurrent } from '../src/sim/run.ts';
import { deskStrip } from '../src/ui/desk-strip.ts';
import { BrowserWorker, disposeBrowserWorkers } from './browser-worker.ts';

vi.mock('../src/ui/lab.ts', () => ({
  lab: {
    setPersonaRecording() {},
    allowPersonaRecording() {},
    build: () => ({ c: 'test' }),
    screen() {},
    milestone() {},
    openSendDialog() {},
    trackRun() {},
    captureSave: vi.fn(),
    sendFeedback: async () => 'stored',
    sendRun: async () => 'queued',
    setEventsOff() {},
    privacySignalOn: false,
    privacyOverride: false,
  },
}));
vi.mock('@adam0white/lab-client', async (original) => ({
  ...(await original<typeof import('@adam0white/lab-client')>()),
  personaChannel: () => ({
    ready: Promise.resolve(true),
    enabled: false,
    setEnabled() {},
    request: async () => null,
  }),
  watchPersonaCheckpoint: () => () => {},
}));

const KEY = 'glance-cast-local-v3';
const settle = async () => {
  for (let n = 0; n < 100; n++) await Promise.resolve();
};
const click = async (id: string) => {
  const button = document.getElementById(id);
  expect(button, id).not.toBeNull();
  button?.click();
  await settle();
};
const keep = (s: GameState) =>
  localStorage.setItem(
    KEY,
    JSON.stringify({ run: exportCurrent(s), runId: 'desk', heads: [], fileOrigin: false, sources: [] }),
  );
async function boot() {
  vi.resetModules();
  document.body.innerHTML = '<div id="app"></div>';
  const app = await import('../src/ui/app.ts');
  app.start();
  await settle();
  return app._debug;
}
beforeEach(() => {
  vi.stubGlobal('Worker', BrowserWorker);
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  localStorage.clear();
  window.history.replaceState({}, '', '/');
});
afterEach(() => {
  disposeBrowserWorkers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A first night with a level reading on the board, whose tile fades a little each minute. */
const readNight = () =>
  replay(7, [{ at: 1321, kind: 'ask', keeper: 'dai', job: 'level', insist: false }], 1345);

it('keeps every desk button, and the keyboard focus, while twelve minutes pass', async () => {
  keep(readNight());
  const debug = await boot();
  await click('cont');
  const buttons = () => [...document.querySelectorAll<HTMLElement>('#board button, #concern .keeper-chip')];
  const before = buttons();
  expect(before.length).toBeGreaterThanOrEqual(4);
  const level = document.querySelector<HTMLElement>('[data-g="level"]');
  level?.focus();
  const look = () => document.getElementById('board')?.innerHTML;
  const first = look();
  await debug.step(12);
  await settle();
  // The words did change: the same elements carry them.
  expect(look()).not.toBe(first);
  expect(buttons()).toEqual(before);
  for (const [n, button] of buttons().entries()) expect(button).toBe(before[n]);
  expect(document.activeElement).toBe(level);
  level?.click();
  expect(document.querySelector('.watch.sheet-open')).not.toBeNull();
}, 60_000);

it('keeps the buttons of an open inspection while minutes pass', async () => {
  keep(readNight());
  const debug = await boot();
  await click('cont');
  document.querySelector<HTMLElement>('[data-g="level"]')?.click();
  const ask = document.querySelector<HTMLElement>('#sheet [data-job="level"]');
  ask?.focus();
  await debug.step(6);
  await settle();
  expect(document.querySelector('#sheet [data-job="level"]')).toBe(ask);
  expect(document.activeElement).toBe(ask);
}, 60_000);

it('keeps the chosen pace after a reload and leaves it out of the saved watch', async () => {
  await boot();
  await click('menu');
  document.querySelector<HTMLElement>('[data-pace="Slow"]')?.click();
  await settle();
  await boot();
  await click('menu');
  expect(document.querySelector('[data-pace="Slow"]')?.getAttribute('aria-pressed')).toBe('true');
  expect(localStorage.getItem(KEY) ?? '').not.toContain('Slow');
}, 60_000);

it('saves a watch without the engine’s history, and opens it again in the same state', async () => {
  const s = replay(
    7,
    [
      { at: 1321, kind: 'ask', keeper: 'dai', job: 'level', insist: false },
      { at: 1335, kind: 'ask', keeper: 'dai', job: 'gate', target: 2, insist: true },
    ],
    1400,
  );
  keep(s);
  const text = localStorage.getItem(KEY) as string;
  expect(JSON.parse(text).run.state.hf.run).toBeUndefined();
  expect(JSON.parse(text).journal).toBeUndefined();
  // One night in, the history alone was more than 250,000 characters.
  expect(text.length).toBeLessThan(60_000);
  const opened = await admitNative(text);
  expect(exportCurrent(opened.state)).toEqual(exportCurrent(s));
  const changed = JSON.parse(text);
  changed.run.state.water.level += 0.5;
  await expect(admitNative(JSON.stringify(changed))).rejects.toThrow('does not replay the same way');
}, 60_000);

it('shows the gate and the last three level readings as they were written', () => {
  const s = replay(7, [], 1400);
  expect(exportRun(s, 'x').state.reports.length).toBeGreaterThan(0);
  const level = s.reports.find((r) => r.gauge === 'level');
  if (!level) throw Error('No level reading.');
  s.reports = [1320, 1350, 1380, 1410].map((at, n) => ({
    ...level,
    at: at + 5,
    wrote: at,
    value: 4 + n / 10,
  }));
  s.board.gate = { ...level, gauge: 'gate', value: 2 };
  const el = document.createElement('div');
  el.innerHTML = deskStrip(s);
  expect(el.textContent).toBe('Gate 2 / 6Level 4.10 22:304.20 23:004.30 23:30');
  // A report held back by the radio has not reached the desk.
  s.held = [s.reports.at(-1)!];
  el.innerHTML = deskStrip(s);
  expect(el.textContent).not.toContain('23:30');
});

/** How much of the desk shows. The style sheet hides the rest by this value; happy-dom does not apply it. */
const desk = () => document.querySelector<HTMLElement>('.watch')?.dataset.desk;

it('starts a new player with no level anywhere, one request and no notes', async () => {
  const debug = await boot();
  await click('new');
  const s = debug.state as GameState;
  expect(s.board.level).toBeNull();
  const words = document.getElementById('latest-radio')?.textContent ?? '';
  expect(words).toContain('I have not been down to read the level yet');
  expect(words).not.toMatch(/point|\d/);
  expect(document.querySelector('[data-g="level"]')?.textContent).toContain('not read');
  expect(document.getElementById('desk-strip')?.textContent).toBe('');
  expect(desk()).toBe('first');
  expect(document.querySelector('.tutorial-cue')).toBeNull();
  expect(document.querySelectorAll('.first-call button')).toHaveLength(1);
  expect(document.getElementById('skip-bar')?.hidden).toBe(true);
}, 60_000);

it('adds the rest of the desk as reports arrive', async () => {
  const debug = await boot();
  await click('new');
  const s = debug.state as GameState;
  const ask = async () => {
    const button = document.querySelector<HTMLElement>('[data-job="level"]');
    button?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    button?.dispatchEvent(new Event('pointerup', { bubbles: true }));
    await settle();
  };
  await ask();
  expect(desk()).toBe('first');
  expect(document.getElementById('skip-bar')?.hidden).toBe(false);
  for (let n = 0; n < 40 && !s.board.level; n++) await debug.step(1);
  expect(desk()).toBe('second');
  expect(document.querySelector('.tutorial-cue')?.textContent).toContain('Now tap Gate');
  const levels = () => s.reports.filter((r) => r.gauge === 'level').length;
  for (let n = 0; n < 90 && levels() < 2; n++) await debug.step(1);
  expect(levels()).toBe(2);
  expect(desk()).toBe('whole');
  expect(document.getElementById('desk-strip')?.textContent).toMatch(/Level \d\.\d\d .*\d\.\d\d /);
}, 60_000);

it('offers the level request again when he is free and nobody has read it', async () => {
  const debug = await boot();
  await click('new');
  const s = debug.state as GameState;
  expect(document.querySelector('.first-call [data-job="level"]')).not.toBeNull();
  // He is asked about the gate first. Once that is over, refused or done, the level is still unread.
  (document.querySelector('[data-g="gate"]') as HTMLElement).click();
  const gate = document.querySelector<HTMLElement>('#sheet [data-job="gate"]');
  gate?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  gate?.dispatchEvent(new Event('pointerup', { bubbles: true }));
  await settle();
  expect(document.querySelector('.first-call')).toBeNull();
  const level = () => document.querySelector('.first-call [data-job="level"]');
  for (let n = 0; n < 40 && !level(); n++) await debug.step(1);
  expect(s.inputs.some((i) => i.kind === 'ask')).toBe(true);
  expect(s.board.level).toBeNull();
  expect(level()).not.toBeNull();
}, 60_000);

it('hides the parts a new player does not need yet', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync('src/ui/style.css', 'utf8');
  const rule = css.match(/\.watch\[data-desk="first"\] :is\(([^)]*)\),[^{]*\{\s*display: none;/)?.[0] ?? '';
  for (const part of [
    '.state-strip',
    '.desk-reminder',
    '.log',
    '#compare-observations',
    '[data-watch-arrangements]',
  ])
    expect(rule).toContain(part);
});

it('gives the tutorial note its own row above the desk', async () => {
  const debug = await boot();
  await click('new');
  const button = document.querySelector<HTMLElement>('.first-call [data-job="level"]');
  button?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  button?.dispatchEvent(new Event('pointerup', { bubbles: true }));
  await settle();
  for (let n = 0; n < 40 && !document.querySelector('.tutorial-cue'); n++) await debug.step(1);
  const note = document.querySelector<HTMLElement>('.tutorial-cue');
  expect(note?.parentElement?.classList.contains('watch')).toBe(true);
  expect(note?.nextElementSibling?.classList.contains('desk-main')).toBe(true);
  expect(note?.getAttribute('style')).toBeNull();
  // Nothing may lift it out of the page: then the rows below could not make room for it.
  // `npm run test:tutorial-note` measures the overlap itself in a real browser.
  const { readFileSync } = await import('node:fs');
  const css = readFileSync('src/ui/style.css', 'utf8');
  const rules = [...css.matchAll(/\.tutorial-cue \{([^}]*)\}/g)].map((m) => m[1]).join('');
  expect(rules).toContain('flex: none');
  expect(rules).not.toMatch(/position:|top:|z-index:|transform:/);
}, 60_000);

it('does not say that no report is coming while it skips to the next event', async () => {
  const { skipCaption } = await import('../src/ui/pace.ts');
  expect(skipCaption(false, false, true)).toBe('');
  expect(skipCaption(false, false, false)).toBe('No report is on its way.');
  expect(skipCaption(false, true, false)).toBe('');
  expect(skipCaption(true, true, true)).toBe('The radio is out.');
});

it('keeps the wide desk readable: whole statuses, even gate choices, a menu in the middle', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync('src/ui/style.css', 'utf8');
  const wide = [...css.matchAll(/@media \(min-width: 768px\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]).join('\n');
  expect(wide).toMatch(/#concern \.keeper-chip \{\s*flex: 0 1 auto;/);
  expect(wide).toMatch(/#concern \.keeper-chip > span \{[^}]*-webkit-line-clamp: 2/);
  expect(wide).toMatch(/\.board:has\(\.gauge:nth-child\(4\)\) \{\s*grid-template-columns: repeat\(4,/);
  expect(wide).toMatch(/\.game-dialog \{\s*inset: 0;\s*margin: auto;/);
  // The last rule for the gate choices is the one in force. There are always six of them.
  const turns = [...css.matchAll(/\.verbs\.turns \{\s*grid-template-columns: ([^;]+);/g)].at(-1)?.[1];
  expect(turns).toBe('repeat(3, minmax(0, 1fr))');
});

it('shows the same figure as the Level tile', async () => {
  keep(replay(7, [{ at: 1321, kind: 'ask', keeper: 'dai', job: 'level', insist: false }], 1420));
  await boot();
  await click('cont');
  const tile = document.querySelector('[data-g="level"] .num')?.textContent?.replace(' m', '');
  expect(tile).toMatch(/^\d\.\d\d$/);
  expect([...document.querySelectorAll('.strip-level b')].at(-1)?.textContent).toBe(tile);
}, 60_000);

/** Runs the desk's own frame loop for some seconds of real time and gives the game minutes that passed. */
async function minutesIn(seconds: number, search: string) {
  let next: FrameRequestCallback | undefined;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    next = callback;
    return 1;
  });
  window.history.replaceState({}, '', `/${search}`);
  keep(readNight());
  const debug = await boot();
  await click('cont');
  const from = debug.state?.minute ?? 0;
  for (let t = 0; t < seconds * 10; t++) {
    vi.advanceTimersByTime(100);
    const frame = next;
    next = undefined;
    void frame?.(performance.now());
    await settle();
  }
  return (debug.state?.minute ?? 0) - from;
}

it('runs the night at the tester’s pace, and only for an agent run', async () => {
  const plain = await minutesIn(40, '?labPace=0.1');
  const slowed = await minutesIn(40, '?labPace=0.1&labRunSource=agent');
  expect(plain).toBeGreaterThanOrEqual(20);
  expect(slowed).toBeLessThanOrEqual(plain / 5);
}, 60_000);
