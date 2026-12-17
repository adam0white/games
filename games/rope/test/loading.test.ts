// @vitest-environment happy-dom
// The way from one climb to the next, and back into a saved one. Restoring a saved Run executes the whole season
// again, so these tests count restores instead of measuring time.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { type ClimbState, clock, queueInput, replay, snapshot, step } from '../src/sim/climb.ts';
import { choices, factsOf, inputPhrase, outcomeWords, replayWithout } from '../src/sim/debrief.ts';
import { ENGINE_VERSION, forkState, packState, stateStamp } from '../src/sim/hf4.ts';
import { newSeason, nextClimb, type SeasonState } from '../src/sim/season.ts';
import { runFrames } from '../src/ui/frames.ts';
import { Game } from '../src/ui/game.ts';
import { playScripted } from './script.ts';
import { ValleyWorker } from './valley-worker.ts';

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
/** Replays of the day, and lives of the days between two climbs. */
let workers: FakeWorker[] = [];
let valleys: FakeWorker[] = [];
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
  valleys = [];
  hf.restores = 0;
  // A tab the player has left gets no animation frames. Loading must not need them.
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('indexedDB', undefined);
  vi.stubGlobal('fetch', async () => ({ ok: false }));
  vi.stubGlobal(
    'Worker',
    class extends ValleyWorker {
      constructor(url: URL) {
        super(url);
        (this.valley ? valleys : workers).push(this as FakeWorker);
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
    // Their memory goes with the worker. The page never held a second live climb.
    expect(valleys.map((worker) => worker.terminated)).toEqual([true]);
    expect([...shown].some((words) => /day [1-4] of 4/.test(words))).toBe(true);

    queueInput(game.climb, { t: 'lead', dir: 'up' });
    queueInput(game.climb, { t: 'say', to: 'all', act: 'climb', force: 'ask' });
    for (let i = 0; i < 60; i++) step(game.climb);
    game.save();
    await game.flushSave();
    const text = localStorage.getItem(KEY)!;
    const saved = JSON.parse(text);
    const before = snapshot(game.climb);
    expect(saved.state).toBe(packState(game.climb));
    expect(saved.season.past).toEqual([
      { inputs: day.climb.inputs, until: day.climb.minute, told: [], branch: null },
    ]);
    game.destroy();

    const back = await boot();
    click('[data-a="continue"]');
    await vi.waitFor(
      () => expect(back.climb || document.body.textContent?.includes('could not resume')).toBeTruthy(),
      { timeout: 60_000 },
    );
    expect(snapshot(back.climb)).toBe(before);
    expect(hf.restores).toBe(0);
    step(back.climb);
    step(game.climb);
    expect(snapshot(back.climb)).toBe(snapshot(game.climb));
  },
  SLOW,
);

it('refuses a damaged copy with a way to a new season, and keeps the save', { timeout: 60_000 }, async () => {
  const { season, climb } = newSeason(7);
  for (let i = 0; i < 3; i++) step(climb);
  const state = JSON.parse(packState(climb));
  const version = structuredClone(state);
  state.hfCopy.body = state.hfCopy.body.replace('"started":true', '"started":false');
  version.hfCopy.engine.package = '@adam0white/human-framework@99.0.0';
  for (const bad of [state, version]) {
    const text = JSON.stringify({
      v: 3,
      engine: ENGINE_VERSION,
      season,
      start: season.start,
      state: JSON.stringify(bad),
      inputs: climb.inputs,
      minute: climb.minute,
      over: false,
      disclosure: { unlocked: [], seen: [] },
      ownership: {
        runId: 'local-test',
        heads: [],
        sources: [],
        fileOrigin: false,
        localOnly: true,
      },
    });
    localStorage.setItem(KEY, text);
    const game = await boot();
    click('[data-a="continue"]');
    await vi.waitFor(() => expect(document.querySelector('[data-fresh]')).not.toBeNull(), {
      timeout: 20_000,
    });
    expect(game.climb).toBeFalsy();
    expect(localStorage.getItem(KEY)).toBe(text);
  }
  expect(hf.restores).toBe(0);
});

it(
  'lives the valley days while the player reads, and again only when the people changed',
  async () => {
    const game = await boot();
    game.season = { ...day.season, past: [], history: [] };
    game.climb = forkState(day.climb);
    game.start = day.season.start;
    game.disc = { unlocked: [], seen: [] };
    game.continuity.localOnly = true;
    game.continuity.attach({ season: game.season, climb: game.climb });
    game.debriefPage();
    await vi.waitFor(() => expect(game.preparing).not.toBeNull(), { timeout: 20_000 });
    const first = game.preparing;
    expect(game.prepareNext()).toBe(first);
    // Nothing the player sees or saves has moved on yet.
    expect(game.climb.climbNo).toBe(1);
    expect(game.season.past).toEqual([]);
    const best = { input: 0, who: 'oskar', sentence: 'A test sentence.', score: 1 };
    game.climb.journal.push({ at: game.climb.minute, text: 'Something changed at the hut.' });
    const second = game.prepareNext();
    expect(second).not.toBe(first);
    expect(first.stopped).toBe(true);
    game.branch = best;
    await game.advanceNow();
    expect(game.climb.climbNo).toBe(2);
    expect(valleys.map((worker) => worker.terminated)).toEqual([true, true]);
    expect(game.season.past[0].branch).toEqual(best);
    expect(game.season.history[0].branch).toEqual(best);
    expect(game.preparing).toBeNull();
  },
  SLOW,
);

it('offers at most three different things the player said, all of them answered', () => {
  const { climb } = day;
  const offered = choices(climb);
  expect(offered.length).toBeGreaterThan(0);
  expect(offered.length).toBeLessThanOrEqual(3);
  const words = offered.map((i) =>
    inputPhrase(climb.inputs[i]!).replace(/^(asked|urged|insisted that) /, ''),
  );
  expect(new Set(words).size).toBe(words.length);
  for (const i of offered) {
    const inp = climb.inputs[i]!;
    expect(['say', 'promise', 'tell']).toContain(inp.t);
    if (inp.t === 'say') expect(climb.lines.some((line) => line.input === i)).toBe(true);
  }
  const silent = { ...climb, inputs: climb.inputs.filter((x) => x.t === 'lead') };
  expect(choices(silent)).toEqual([]);
});

it('plays the day once for one thing, and gets what a separate replay gets', { timeout: SLOW }, () => {
  const { climb } = day;
  const input = choices(climb)[0]!;
  const frames = replayWithout(day.season.start!, climb, input);
  let next = frames.next();
  let minutes = 0;
  while (!next.done) {
    expect(next.value).toBeGreaterThan(climb.startMinute);
    minutes++;
    next = frames.next();
  }
  expect(minutes).toBeGreaterThan(60);
  expect(hf.restores).toBeLessThanOrEqual(1);
  const apart = factsOf(
    replay(
      day.season.start!,
      climb.inputs.filter((_, i) => i !== input),
    ),
  );
  const told = next.value;
  if (told) expect(told.alternative).toBe(outcomeWords(climb, apart[told.who]!));
  else
    for (const [who, then] of Object.entries(factsOf(climb)))
      expect([who, apart[who]!.summit, apart[who]!.home]).toEqual([who, then.summit, then.home]);
});

async function results(): Promise<Driver> {
  const game = await boot();
  game.season = { ...day.season, past: [], history: [] };
  game.climb = forkState(day.climb);
  game.start = day.season.start;
  game.disc = { unlocked: [], seen: [] };
  game.continuity.localOnly = true;
  game.continuity.attach({ season: game.season, climb: game.climb });
  game.debriefPage();
  return game;
}
const said = () => document.querySelector('[data-what-if]')?.textContent ?? '';
const offers = () => [...document.querySelectorAll<HTMLButtonElement>('[data-what-if-try]')];

it(
  'replays nothing until asked, then one day at a time, and ends each worker',
  async () => {
    const game = await results();
    const count = offers().length;
    expect(count).toBeGreaterThan(1);
    // One long task at a time, or a phone runs out of memory: the valley days come first.
    await vi.waitFor(() => expect(game.preparing).not.toBeNull(), { timeout: 20_000 });
    let lived = false;
    void game.preparing.result.then(() => {
      lived = true;
    });
    offers()[0]!.click();
    expect(offers().every((button) => button.disabled)).toBe(true);
    expect(said()).toContain('valley');
    await vi.waitFor(() => expect(workers.length > 0 || lived).toBe(true), { timeout: SLOW });
    expect(lived).toBe(true);
    await vi.waitFor(() => expect(workers).toHaveLength(1));
    workers[0]!.onmessage!({ data: { minute: game.climb.startMinute + 60 } });
    expect(said()).toContain(`Playing the day again: ${clock(game.climb.startMinute + 60)}.`);
    const branch = { input: 0, who: 'oskar', sentence: 'A test sentence.', score: 2 };
    workers[0]!.onmessage!({ data: { branch } });
    expect(workers[0]!.terminated).toBe(true);
    expect(said()).toContain(branch.sentence);
    expect(game.branch).toEqual(branch);
    expect(offers()).toHaveLength(count - 1);

    // Another one. The first answer stays, and a lesser one does not replace it in the season's record.
    offers()[0]!.click();
    await vi.waitFor(() => expect(workers).toHaveLength(2));
    workers[1]!.onmessage!({ data: { branch: null } });
    expect(workers[1]!.terminated).toBe(true);
    expect(said()).toContain(branch.sentence);
    expect(said()).toContain('much the same for everyone');
    expect(game.branch).toEqual(branch);

    // The answers outlast the journal.
    game.journalPage();
    click('[data-a="close"]');
    expect(said()).toContain(branch.sentence);
    expect(workers).toHaveLength(2);
  },
  SLOW,
);

it(
  'ends the replay when the player leaves the page or goes on, and offers it again after a failure',
  async () => {
    const game = await results();
    const start = async () => {
      const before = workers.length;
      offers()[0]!.click();
      await vi.waitFor(() => expect(workers).toHaveLength(before + 1), { timeout: SLOW });
      return workers.at(-1)!;
    };
    const count = offers().length;
    const failing = await start();
    failing.onerror!();
    expect(failing.terminated).toBe(true);
    expect(said()).toContain('could not be played again');
    expect(offers()).toHaveLength(count);
    expect(offers().some((button) => button.disabled)).toBe(false);

    const left = await start();
    game.journalPage();
    expect(left.terminated).toBe(true);
    left.onmessage!({ data: { branch: { input: 0, who: 'oskar', sentence: 'Too late.', score: 9 } } });
    click('[data-a="close"]');
    expect(said()).not.toContain('Too late.');
    expect(offers()).toHaveLength(count);

    const going = await start();
    await game.advanceNow();
    expect(going.terminated).toBe(true);
    expect(game.climb.climbNo).toBe(2);
    expect(game.season.history[0].branch).toBeNull();
  },
  SLOW,
);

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

it('does not draw a saved climb number or minute that is not a number', async () => {
  const markup = '<img src=x onerror=alert(1)>';
  for (const [climbNo, minute] of [
    [markup, 300],
    [1, markup],
    [0, 300],
    [99, 300],
  ]) {
    const season = { climbNo, history: [], over: false };
    localStorage.setItem(KEY, JSON.stringify({ v: 3, engine: ENGINE_VERSION, season, minute, state: '{}' }));
    await boot();
    expect(document.querySelector('img')).toBeNull();
    expect(document.querySelector('[data-old-save]')?.textContent).toContain('can’t continue');
    expect(document.querySelector('[data-a="continue"]')).toBeNull();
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
