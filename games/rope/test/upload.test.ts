// @vitest-environment happy-dom
// What leaves this browser. A saved copy is several megabytes, so it stays in this browser's own save.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queueInput, step } from '../src/sim/climb.ts';
import { FRAMEWORK_VERSION, packState } from '../src/sim/hf4.ts';
import { climberTransfer } from '../src/sim/passport.ts';
import { newSeason, replayExport } from '../src/sim/season.ts';
import { Game } from '../src/ui/game.ts';

const lab = vi.hoisted(() => ({
  getRun: (): unknown => null,
  getLogs: (): string[] => [],
  feedback: [] as unknown[],
  saves: [] as unknown[],
}));
vi.mock('../src/ui/scene.ts', () => ({
  Scene: class {
    mount = async () => {};
    draw() {}
    destroy() {}
    at = new Map();
  },
}));
vi.mock('@adam0white/lab-client', async (original) => ({
  ...(await original<typeof import('@adam0white/lab-client')>()),
  personaChannel: () => ({ ready: Promise.resolve(), enabled: false, setEnabled() {}, request: vi.fn() }),
  watchPersonaCheckpoint: () => () => {},
}));
vi.mock('../src/ui/lab.ts', () => ({
  lab: {
    setPersonaRecording() {},
    allowPersonaRecording() {},
    build: () => ({ c: 'test' }),
    screen() {},
    milestone() {},
    trackRun: (getRun: () => unknown, options: { getLogs: () => string[] }) => {
      lab.getRun = getRun;
      lab.getLogs = options.getLogs;
      return () => {};
    },
    sendFeedback: async (note: string, options: object) => lab.feedback.push({ note, ...options }),
    captureSave: (value: unknown) => lab.saves.push(value),
    preservationStatus: 'standard',
    telemetryOn: true,
    setTelemetryOff() {},
  },
}));

// A test reaches private members of the page.
let d: any;
beforeEach(async () => {
  lab.feedback = [];
  lab.saves = [];
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('indexedDB', undefined);
  vi.stubGlobal('fetch', async () => ({ ok: false }));
  vi.stubGlobal(
    'Worker',
    class {
      postMessage() {}
      terminate() {}
    },
  );
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  d = new Game(document.querySelector('#app')!);
  await d.boot();
  const { season, climb } = newSeason(7);
  queueInput(climb, { t: 'lead', dir: 'up' });
  queueInput(climb, { t: 'say', to: 'all', act: 'climb', force: 'ask' });
  for (let i = 0; i < 20; i++) step(climb);
  d.season = season;
  d.climb = climb;
  d.start = season.start;
  d.disc = { unlocked: [], seen: [] };
  d.continuity.localOnly = true;
  d.continuity.attach({ season, climb });
});
afterEach(() => {
  d.destroy();
  vi.unstubAllGlobals();
});
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;

it('sends the lab a few kilobytes of inputs, results and version, late in a season too', async () => {
  // The size of a third climb's record: two long climbs behind it, and a long day so far.
  const inputs = Array.from({ length: 60 }, (_, i) => ({ ...d.climb.inputs[1], at: d.climb.minute + i }));
  d.season.past = [1, 2].map(() => ({ inputs, until: d.climb.minute, branch: null }));
  d.climb.climbNo = 3;
  d.climb.inputs.push(...inputs);
  const copy = packState(d.climb);
  expect(copy.length).toBeGreaterThan(200_000);
  const run = lab.getRun();
  expect(run).toMatchObject({ seed: 7, engine: FRAMEWORK_VERSION, climbNo: 3 });
  expect(bytes(run)).toBeLessThan(32 * 1024);
  expect(bytes(lab.getLogs())).toBeLessThan(16 * 1024);
  d.save();
  await d.flushSave();
  expect(lab.saves).toEqual([]);

  d.feedbackPage();
  document.querySelector<HTMLTextAreaElement>('[data-feedback-note]')!.value = 'A note.';
  document.querySelector<HTMLInputElement>('[data-feedback-choice="true"], [data-share]')?.click();
  const send = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Submit')!;
  send.click();
  await vi.waitFor(() => expect(lab.feedback).toHaveLength(1));
  expect(bytes(lab.feedback)).toBeLessThan(32 * 1024);
  expect(JSON.stringify([run, lab.feedback])).not.toMatch(/hfCopy|"hf"|"state"|"start"/);
});

it('keeps the saved copy out of a downloaded run, which still plays again from its seed', () => {
  const run = d.runExport();
  expect(run.start).toBe('');
  expect(JSON.stringify(run)).not.toContain('hfCopy');
  expect(replayExport(run).minute).toBe(d.climb.minute);
});

it('keeps the saved copy out of a person’s shared history', async () => {
  const { climb } = newSeason(7);
  climb.over = true;
  queueInput(climb, { t: 'release-person', to: 'oskar' });
  for (let i = 0; i < 30 && !climb.hfReleased.oskar; i++) step(climb);
  step(climb);
  const { transfer } = await climberTransfer(climb, 'oskar');
  expect(JSON.stringify(transfer)).not.toContain('hfCopy');
  expect(bytes(transfer)).toBeLessThan(256 * 1024);
});
