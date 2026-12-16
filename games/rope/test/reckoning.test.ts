// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type ClimbState, clock, MOUNTAINS, memberState, snapshot, step } from '../src/sim/climb.ts';
import { factsOf } from '../src/sim/debrief.ts';
import { remembers } from '../src/sim/evening.ts';
import { newSeason, type SeasonState } from '../src/sim/season.ts';
import { Game } from '../src/ui/game.ts';
import { ValleyWorker } from './valley-worker.ts';

vi.mock('../src/ui/scene.ts', () => ({
  Scene: class {
    mount = async () => {};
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
    build() {
      return { c: 'test' };
    },
    screen() {},
    milestone() {},
    trackRun() {
      return () => {};
    },
    captureSave() {},
    telemetryOn: false,
    setTelemetryOff() {},
  },
}));
interface Driver {
  climb: ClimbState;
  season: SeasonState;
  begin(c: ClimbState, start: string): void;
  debriefPage(): void;
  seasonPage(): void;
  journalPage(): void;
  advance(): void;
  flushSave(): Promise<void>;
}
beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false })),
  );
  vi.stubGlobal('Worker', ValleyWorker);
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
});
afterEach(() => vi.unstubAllGlobals());
const button = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].findLast((b) => b.textContent === text);
async function setup() {
  const game = new Game(document.querySelector<HTMLElement>('#app') as HTMLElement);
  await game.boot();
  const driver = game as unknown as Driver;
  const { season, climb } = newSeason(41);
  driver.season = season;
  driver.begin(climb, season.start as string);
  await driver.flushSave();
  return driver;
}
it('keeps real turn-time choices and offers no tally preference or live total', async () => {
  const d = await setup();
  expect([...document.querySelectorAll('[data-hour]')].map((b) => b.textContent)).toEqual([
    'We turn at 12:00',
    'We turn at 13:00',
    'We turn at 14:00',
  ]);
  button("We'll see")?.click();
  const before = snapshot(d.climb);
  const saved = localStorage.getItem('rope.save.v1');
  document.querySelector<HTMLButtonElement>('[aria-label="Game menu"]')?.click();
  expect(document.querySelector('[data-reckoning]')).toBeNull();
  document.querySelector<HTMLButtonElement>('[data-menu-close]')?.click();
  d.journalPage();
  expect(snapshot(d.climb)).toBe(before);
  expect(localStorage.getItem('rope.save.v1')).toBe(saved);
});
it('says the day in words and counts nothing', async () => {
  const d = await setup();
  const c = d.climb;
  c.over = true;
  for (const m of c.members)
    Object.assign(m, { high: 'col', homeAt: c.minute + 400, turnedAt: c.minute + 200 });
  Object.assign(memberState(c, 'oskar'), { high: 'top', summitAt: c.minute + 300 });
  Object.assign(c.leader, {
    high: 'col',
    turnedAt: c.day * 1440 + 13 * 60,
    turnedWhere: { name: 'on the ridge', left: 12 },
  });
  c.promise = { at: c.minute, hour: 13, hearers: c.members.map((m) => m.id), status: 'kept' };
  const before = snapshot(c);
  d.debriefPage();
  const page = document.querySelector('.page')!;
  expect(page.textContent).not.toMatch(/points?\b|tally|\d+ of \d+ people/);
  expect(page.querySelector('[data-summit-words]')?.textContent).toBe(
    'Oskar stood on the summit. You did not.',
  );
  // The promised turn is seen and named, with its place and its price.
  expect(page.querySelector('[data-promise-result]')?.textContent).toBe(
    'You kept your word. You had promised to turn at 13:00. You turned at 13:00, on the ridge. The summit was about 10 minutes of walking away, and you gave it up.',
  );
  expect(page.querySelectorAll('[data-memory]')).toHaveLength(5);
  // A line Tamar says on the way is not the talk you asked her for, and nobody is cheerful while one is still out.
  c.journal.push({ at: c.minute, who: 'tamar', text: 'Tamar said, “I am not sure.”', scene: true });
  const told = (over: object = {}) =>
    remembers(c, { ...factsOf(c), ...over }).find((x) => x.who === 'tamar')!.text;
  expect(told()).toContain('You turned when you had said you would');
  expect(told({ nell: { ...factsOf(c).nell!, homeAt: null } })).toContain('Not everyone was back');
  c.journal.pop();
  expect(snapshot(c)).toBe(before);
});
it('does not call a day at the hut a climb', async () => {
  const d = await setup();
  const c = d.climb;
  for (let i = 0; i < 1000 && !c.over; i++) step(c);
  // It ends at noon, not at 23:00, and nobody is said to be out on the mountain.
  expect(clock(c.minute)).toBe('12:00');
  expect(c.journal.at(-1)?.text).toBe('Nobody left the hut that day.');
  d.debriefPage();
  const page = document.querySelector('.page')!;
  expect(page.textContent).toContain('Nobody left the hut today.');
  expect(page.textContent).not.toMatch(/on the mountain when it got dark|came back before dark/);
}, 60_000);
it('ends the season with Ezra: his place, who passed it, and what you wrote under his page', async () => {
  const d = await setup();
  const c = d.climb;
  const end = (over: object, you: object) => {
    d.season.history = [
      {
        climbNo: 3,
        mountain: 'kestrel',
        facts: Object.fromEntries(
          c.members.map((m) => [
            m.id,
            {
              high: 'schrund',
              summit: false,
              home: true,
              homeAt: 900,
              hurt: 0,
              hurtWhere: null,
              turnedAt: 700,
              turnedWhere: null,
            },
          ]),
        ),
        you: {
          high: 'schrund',
          summitAt: null,
          homeAt: 900,
          turnedAt: 780,
          turnedWhere: null,
          pastEzra: false,
          word: null,
          ...you,
        },
        remembered: [],
        unhealed: ['nell'],
        branch: null,
        notes: [],
      },
    ] as never;
    Object.assign(d.season.history[0]!.facts, over);
    d.season.over = true;
    d.seasonPage();
    return document.querySelector('[data-ezra]')!.textContent!;
  };
  const top = {
    high: 'summit',
    summit: true,
    home: true,
    homeAt: 900,
    hurt: 0,
    hurtWhere: null,
    turnedAt: 700,
    turnedWhere: null,
  };
  const went = end({ tamar: top, bilal: top }, { high: 'summit', summitAt: 750, pastEzra: true });
  expect(went).toContain('Ezra turned back at the broad ledge');
  expect(went).toContain('Tamar Vale, Bilal and you went on past that place.');
  expect(went).toContain('Tamar Vale touched the rock where he had turned.');
  expect(went).toContain('Bilal’s tin is empty now.');
  expect(document.querySelector('[data-unhealed]')?.textContent).toContain('Nell went home with an injury');
  const ridge = MOUNTAINS.kestrel!.legs.find((l) => l.from === 'shoulder')!.name;
  expect(end({ nell: { ...top, summit: false, high: 'shoulder', turnedWhere: ridge } }, {})).toContain(
    'Nell went on past that place.',
  );
  const turned = end({}, { word: { hour: 13, status: 'kept' } });
  expect(turned).toContain('This summer nobody came as far as he did.');
  expect(turned).toContain('We turned at 13:00, because I had said we would.');
});
