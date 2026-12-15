// @vitest-environment happy-dom
// The way from one climb to the next, and back into a saved one. Restoring a saved Run executes the whole season
// again, so these tests count restores instead of measuring time.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { type ClimbState, queueInput, snapshot, step } from '../src/sim/climb.ts';
import { debriefFrames } from '../src/sim/debrief.ts';
import { forkState, stateStamp } from '../src/sim/hf4.ts';
import { newSeason, nextClimb, type SeasonState } from '../src/sim/season.ts';
import { runFrames } from '../src/ui/frames.ts';
import { Game } from '../src/ui/game.ts';
import { playScripted } from './script.ts';

const hf = vi.hoisted(() => ({ restores: 0 }));
vi.mock('@adam0white/human-framework', async (original) => {
  const actual = await original<typeof import('@adam0white/human-framework')>();
  return {
    ...actual,
    restoreRun: (...args: Parameters<typeof actual.restoreRun>) => {
      hf.restores++;
      return actual.restoreRun(...args);
    },
  };
});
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
    trackRun: () => () => {},
    captureSave() {},
    telemetryOn: false,
    setTelemetryOff() {},
  },
}));

const KEY = 'games-rope.save.cast.v1';
const SLOW = 600_000;
interface FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: (() => void) | null;
  terminated: boolean;
}
let workers: FakeWorker[] = [];
let games: Game[] = [];
// A test reaches private members of the page.
type Driver = any;

async function boot(): Promise<Driver> {
  document.body.innerHTML = '<div id="app"></div>';
  const game = new Game(document.querySelector('#app')!);
  games.push(game);
  await game.boot();
  return game;
}
const click = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!.click();

/** One whole day on the first mountain, played once for this file. */
let day: { season: SeasonState; climb: ClimbState };
beforeAll(() => {
  day = newSeason(7);
  playScripted(day.climb, { turnAt: 12 * 60 });
}, SLOW);
beforeEach(() => {
  workers = [];
  hf.restores = 0;
  // A tab the player has left gets no animation frames. Loading must not need them.
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('indexedDB', undefined);
  vi.stubGlobal('fetch', async () => ({ ok: false }));
  vi.stubGlobal(
    'Worker',
    class {
      onmessage = null;
      onerror = null;
      terminated = false;
      constructor() {
        workers.push(this);
      }
      postMessage() {}
      terminate() {
        this.terminated = true;
      }
    },
  );
  localStorage.clear();
  history.replaceState(null, '', '/');
});
afterEach(() => {
  for (const game of games) game.destroy();
  games = [];
  vi.unstubAllGlobals();
});

it(
  'walks into the next climb and back into its save without restoring an earlier climb',
  async () => {
    const game = await boot();
    game.season = { ...day.season, past: [], history: [] };
    game.climb = forkState(day.climb);
    game.start = day.season.start;
    game.disc = { unlocked: [], seen: [] };
    game.continuity.localOnly = true;
    game.continuity.attach({ season: game.season, climb: game.climb });
    game.debriefPage();
    const shown = new Set<string>();
    const watch = new MutationObserver(() => {
      const words = document.querySelector('[data-checkpoint-status]')?.textContent;
      if (words) shown.add(words);
    });
    watch.observe(document.body, { subtree: true, childList: true, characterData: true });
    await game.advanceNow();
    watch.disconnect();
    expect(game.climb.climbNo).toBe(2);
    expect(hf.restores).toBe(0);
    expect(workers.every((worker) => worker.terminated)).toBe(true);
    expect([...shown].some((words) => /day [1-4] of 4/.test(words))).toBe(true);

    for (let i = 0; i < 3; i++) step(game.climb);
    game.save();
    await game.flushSave();
    const text = localStorage.getItem(KEY)!;
    const saved = JSON.parse(text);
    const before = snapshot(game.climb);
    expect(saved.state).toBe(before);
    expect(saved.season.past).toEqual([{ inputs: day.climb.inputs, until: day.climb.minute, branch: null }]);
    game.destroy();

    const back = await boot();
    const progress = new Set<string>();
    const look = new MutationObserver(() => {
      const words = document.querySelector('[data-wait-status]')?.textContent;
      if (words) progress.add(words);
    });
    look.observe(document.body, { subtree: true, childList: true, characterData: true });
    click('[data-a="continue"]');
    await vi.waitFor(
      () => expect(back.climb || document.body.textContent?.includes('could not resume')).toBeTruthy(),
      { timeout: SLOW, interval: 50 },
    );
    look.disconnect();
    expect(snapshot(back.climb)).toBe(before);
    expect(hf.restores).toBe(0);
    expect(progress.size).toBeGreaterThanOrEqual(3);
    step(back.climb);
    step(game.climb);
    expect(snapshot(back.climb)).toBe(snapshot(game.climb));
  },
  SLOW,
);

it(
  'lets the player leave a Resume that is still working, and keeps the save',
  async () => {
    const { season, climb } = newSeason(7);
    for (let i = 0; i < 40; i++) step(climb);
    const text = JSON.stringify({
      v: 3,
      engine: (await import('../src/sim/hf4.ts')).ENGINE_VERSION,
      season,
      start: season.start,
      state: snapshot(climb),
      inputs: climb.inputs,
      minute: climb.minute,
      over: false,
      disclosure: { unlocked: [], seen: [] },
      ownership: {
        runId: 'local-test',
        heads: [],
        sources: [],
        archives: [],
        fileOrigin: false,
        localOnly: true,
      },
    });
    localStorage.setItem(KEY, text);
    const game = await boot();
    click('[data-a="continue"]');
    await vi.waitFor(() => expect(document.querySelector('[data-wait]')).not.toBeNull());
    click('[data-back]');
    expect(document.querySelector('[data-a="continue"]')).not.toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(game.climb).toBeFalsy();
    expect(localStorage.getItem(KEY)).toBe(text);
  },
  SLOW,
);

it('compares inputs from one live day instead of restoring the season for each', { timeout: SLOW }, () => {
  const frames = debriefFrames(day.season.start!, day.climb, 2);
  const seen = [frames.next()];
  while (!seen.at(-1)!.done) seen.push(frames.next());
  const steps = seen.filter((x) => !x.done).map((x) => x.value as { checked: number; of: number });
  expect(steps.map((x) => x.checked)).toEqual([0, 1, 2]);
  expect(steps.every((x) => x.of === 2)).toBe(true);
  expect(hf.restores).toBeLessThanOrEqual(1);
});

it('shows how far the comparison has got, keeps its best result, and says when it fails', async () => {
  const game = await boot();
  game.season = day.season;
  game.climb = day.climb;
  game.start = day.season.start;
  game.debriefPage();
  const words = () => document.querySelector('[data-branch]')?.textContent ?? '';
  const best = { i: 0, sentence: 'A test sentence about one thing you said.', score: 1 };
  workers[0]!.onmessage!({ data: { checked: 3, of: 20, best: null } });
  expect(words()).toContain('3 of 20 tried');
  workers[0]!.onmessage!({ data: { checked: 4, of: 20, best } });
  expect(words()).toContain(best.sentence);
  expect(words()).toContain('4 of 20 tried');
  // The journal and back: the same comparison goes on.
  game.journalPage();
  click('[data-a="close"]');
  expect(workers).toHaveLength(1);
  expect(words()).toContain(best.sentence);
  workers[0]!.onerror!();
  expect(words()).toContain(best.sentence);
  expect(words()).toContain('could not be made');
});

it('answers an old save at once with one plain page and a new season', async () => {
  for (const old of [
    { v: 2, engine: 'rope', season: { climbNo: 3 }, state: '{}' },
    { v: 1 },
    { v: 3, engine: 'another edition', season: { climbNo: 2 }, state: '{}' },
  ]) {
    localStorage.setItem(KEY, JSON.stringify(old));
    await boot();
    expect(document.querySelector('[data-old-save]')?.textContent).toContain('can’t continue');
    expect(document.querySelector('[data-a="continue"]')).toBeNull();
    expect(document.querySelector('[data-a="new"]')?.textContent).toBe('Begin a new season');
  }
  expect(hf.restores).toBe(0);
});

it('branches a live climb that then goes its own way', () => {
  const { climb } = newSeason(11);
  for (let i = 0; i < 3; i++) step(climb);
  const before = snapshot(climb);
  const branch = forkState(climb);
  expect(snapshot(branch)).toBe(before);
  queueInput(branch, { t: 'lead', dir: 'up' });
  const stamp = stateStamp(climb);
  for (let i = 0; i < 5; i++) step(branch);
  expect(snapshot(climb)).toBe(before);
  expect(stateStamp(climb)).toBe(stamp);
  expect(stateStamp(branch)).not.toBe(stamp);
  expect(hf.restores).toBe(0);
});

it('lets the page answer between slices of long work, and stops when it is no longer wanted', async () => {
  let wanted = true;
  let taps = 0;
  let made = 0;
  const timer = setInterval(() => {
    if (++taps === 3) wanted = false;
  }, 1);
  const work = (function* () {
    for (;;) {
      const until = performance.now() + 5;
      while (performance.now() < until);
      yield ++made;
    }
  })();
  expect(await runFrames(work, undefined, () => wanted)).toBeUndefined();
  clearInterval(timer);
  expect(taps).toBeGreaterThanOrEqual(3);
  expect(made).toBeGreaterThan(0);
});

it('closes the third climb without any valley days', () => {
  const { season, climb } = newSeason(4);
  climb.climbNo = 3;
  climb.over = true;
  expect(nextClimb(season, climb, null)).toBeNull();
  expect(hf.restores).toBe(0);
});
