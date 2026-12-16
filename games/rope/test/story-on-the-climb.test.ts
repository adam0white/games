// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type ClimbState, MOUNTAINS, queueInput, step } from '../src/sim/climb.ts';
import { newSeason, type SeasonState } from '../src/sim/season.ts';
import { Game } from '../src/ui/game.ts';

vi.mock('../src/ui/scene.ts', () => ({
  Scene: class {
    at = new Map();
    mount = async () => {};
    draw = () => {};
  },
}));
vi.mock('@adam0white/lab-client', async (original) => ({
  ...(await original<typeof import('@adam0white/lab-client')>()),
  personaChannel: () => ({ ready: Promise.resolve(true), enabled: false, setEnabled() {}, request: vi.fn() }),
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
interface Driver {
  climb: ClimbState;
  season: SeasonState;
  disc: { told?: string[] };
  skipping: boolean;
  last: number;
  begin(c: ClimbState, start: string): void;
  closePage(): void;
  flushSave(): Promise<void>;
  frame(): void;
  debriefPage(): void;
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false })),
  );
  vi.stubGlobal(
    'Worker',
    class {
      postMessage() {}
    },
  );
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const skip = () => document.querySelector<HTMLButtonElement>('.skip-button')!;
const telling = () => document.querySelector<HTMLElement>('.telling')!;

async function setup(): Promise<Driver> {
  const game = new Game(document.querySelector<HTMLElement>('#app') as HTMLElement);
  await game.boot();
  const d = game as unknown as Driver;
  const { season, climb } = newSeason(41);
  d.season = season;
  d.begin(climb, season.start as string);
  await vi.runAllTimersAsync();
  await d.flushSave();
  d.closePage();
  return d;
}
/** One press of Skip, and the frames until it stops. */
function press(d: Driver): void {
  vi.advanceTimersByTime(400);
  d.frame();
  skip().click();
  for (let i = 0; i < 6000 && d.skipping; i++) {
    d.last = performance.now() - 100;
    d.frame();
  }
}

it('tells the story on the climb: Ezra’s map at once, and a person within minutes, large, with hour and place', async () => {
  const d = await setup();
  const start = d.climb.minute;
  press(d);
  expect(telling().textContent).toContain('Ezra');
  press(d);
  expect(d.climb.minute - start).toBeLessThanOrEqual(6);
  expect(telling().classList.contains('scene-line')).toBe(true);
  expect(telling().textContent).toContain('Tamar');
  // The first lesson is on the page at the same time, and does not take the line's place.
  expect(document.querySelector('.note')).not.toBeNull();
  expect(telling().querySelector('small')?.textContent).toMatch(/^05:0\d · /);
}, 30_000);

it('Skip passes over no line of the story in the first two hours, and the evening recalls only what was shown', async () => {
  const d = await setup();
  queueInput(d.climb, { t: 'lead', dir: 'up' });
  const seen: string[] = [];
  for (let i = 0; i < 40 && d.climb.minute < d.climb.startMinute + 120; i++) {
    press(d);
    const text = telling().querySelector('.hand')?.textContent;
    if (text && seen.at(-1) !== text) seen.push(text);
  }
  const scenes = d.climb.journal.filter((j) => j.scene).map((j) => j.text);
  expect(scenes.length).toBeGreaterThanOrEqual(6);
  expect(d.disc.told).toEqual(scenes);
  expect(seen.length).toBe(scenes.length);
  // A line that was never on the page is not among the evening's memories.
  d.climb.journal.push({ at: d.climb.minute, text: 'Nobody saw this line.', story: true, scene: true });
  d.debriefPage();
  const page = document.querySelector('.page')?.textContent ?? '';
  expect(page).not.toContain('Nobody saw this line.');
}, 60_000);

it('shows your own arrival on the summit as a line of the story', async () => {
  const d = await setup();
  // The last step of the last stretch is authored. The arrival is the engine's own.
  const c = d.climb;
  const last = MOUNTAINS.hollin!.legs.find((l) => l.to === 'summit')!;
  c.leader.pos = { place: null, leg: last.id, t: 0.98 };
  c.leader.move = {
    leg: last.id,
    dir: 'up',
    from: 0.98,
    toT: 1,
    start: c.minute,
    end: c.minute + 2,
  } as never;
  for (let i = 0; i < 12 && !telling().textContent?.includes('You stood on the summit of Hollin Crag'); i++)
    press(d);
  expect(c.leader.summitAt ?? d.climb.leader.summitAt).not.toBeUndefined();
  expect(telling().classList.contains('scene-line')).toBe(true);
  expect(telling().textContent).toContain('You stood on the summit of Hollin Crag');
  expect(d.disc.told?.some((x) => x.startsWith('You stood on the summit'))).toBe(true);
}, 30_000);

it('says what stands by the path where the path has it: no meadow on the snow', () => {
  for (const id of ['hollin', 'tooth', 'kestrel'])
    for (const sight of MOUNTAINS[id]!.approach ?? [])
      expect(
        MOUNTAINS[id]!.legs.some((l) => l.id === sight.leg),
        sight.text,
      ).toBe(true);
  const { climb: c } = newSeason(41);
  // You wait at the hut all morning: nothing is seen on the way.
  for (let i = 0; i < 200; i++) step(c);
  expect(c.journal.some((j) => /meadow grass|cowbells/.test(j.text))).toBe(false);
}, 60_000);
