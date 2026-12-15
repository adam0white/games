// @vitest-environment happy-dom
// When the game cannot calculate what happens next, the page says so and gives a way on. Nothing stands still for good.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newSeason } from '../src/sim/season.ts';
import { Game } from '../src/ui/game.ts';

const broken = vi.hoisted(() => ({ climb: false, valley: false }));
vi.mock('../src/sim/climb.ts', async (original) => {
  const actual = await original<typeof import('../src/sim/climb.ts')>();
  return {
    ...actual,
    advanceFrame: (s: Parameters<typeof actual.advanceFrame>[0]) => {
      if (broken.climb) throw new Error('limit-exceeded: numerical cell unresolved');
      return actual.advanceFrame(s);
    },
  };
});
vi.mock('../src/sim/season.ts', async (original) => {
  const actual = await original<typeof import('../src/sim/season.ts')>();
  return {
    ...actual,
    nextClimbFrames: (...args: Parameters<typeof actual.nextClimbFrames>) => {
      if (broken.valley) throw new Error('limit-exceeded: numerical cell unresolved');
      return actual.nextClimbFrames(...args);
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

// A test reaches private members of the page.
let d: any;
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const text = (selector: string) => document.querySelector(selector)?.textContent ?? '';
beforeEach(async () => {
  broken.climb = broken.valley = false;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) =>
    setTimeout(() => fn(performance.now()), 0),
  );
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

it('says so when a minute cannot be calculated, and starts the climb again', async () => {
  const began = d.climb.minute;
  d.begin(d.climb, d.start, true);
  d.slowUntil = 0;
  broken.climb = true;
  await vi.waitFor(() => expect(text('.page h1')).toBe('This climb cannot go on'), 20_000);
  // Feedback comes back to the same page, not to a climb that stands still.
  press('[data-feedback]');
  press('[data-feedback-back]');
  expect(text('.page h1')).toBe('This climb cannot go on');
  broken.climb = false;
  press('[data-climb-again]');
  const from = d.climb.minute;
  expect(from).toBe(began);
  d.closePage();
  d.slowUntil = 0;
  await vi.waitFor(() => expect(d.climb.minute).toBeGreaterThan(from), 20_000);
}, 60_000);

it('offers the climb again when the next one cannot start', async () => {
  d.begin(d.climb, d.start, true);
  d.climb.over = true;
  d.debriefPage();
  broken.valley = true;
  press('[data-a="next"]');
  await vi.waitFor(
    () => expect(text('[data-checkpoint-status]')).toContain('The next climb could not start.'),
    20_000,
  );
  press('[data-checkpoint-status] [data-climb-again]');
  expect(d.climb.over).toBe(false);
  expect(d.climb.climbNo).toBe(1);
  expect(d.playing).toBe(true);
}, 60_000);
