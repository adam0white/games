// @vitest-environment happy-dom
// What the player is told about their own day, about someone hurt beside them, and about a request at the hut.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type ClimbState, memberState } from '../src/sim/climb.ts';
import { newSeason, tapeOf } from '../src/sim/season.ts';
import { Game } from '../src/ui/game.ts';

const silent = vi.hoisted(() => ({ until: 0 }));
vi.mock('../src/sim/climb.ts', async (original) => {
  const actual = await original<typeof import('../src/sim/climb.ts')>();
  // Someone asleep answers when they next decide something. The engine runs as always; its answer is out of sight
  // between frames until then.
  let hidden: Pick<ClimbState, 'hfReleased' | 'hfRequests'> | null = null;
  return {
    ...actual,
    advanceFrame: (s: ClimbState) => {
      if (hidden) Object.assign(s, hidden);
      hidden = null;
      const before = s.minute;
      const result = actual.advanceFrame(s);
      // With the answer given, the finished day has nothing left to do and its clock stands.
      if (s.hfReleased.oskar && !s.hfPhase && s.minute === before)
        s.minute = Math.min(silent.until, before + 5);
      if (s.minute < silent.until) {
        hidden = { hfReleased: s.hfReleased, hfRequests: s.hfRequests };
        s.hfReleased = {};
        s.hfRequests = { ...s.hfRequests, oskar: s.hfRequests.oskar ?? ({} as never) };
      }
      return result;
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
const text = (selector: string) => document.querySelector(selector)?.textContent ?? '';
beforeEach(async () => {
  silent.until = 0;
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

it('offers real help beside someone who is hurt, until the two go down together', () => {
  const c: ClimbState = d.climb;
  const nell = memberState(c, 'nell');
  d.closePage();
  for (const x of [nell, c.leader]) {
    x.pos = { place: 'meadow', leg: null, t: 0 };
    x.path = ['meadow'];
  }
  d.renderSheet();
  expect(document.querySelector('.ask-bar.hurt')).toBeNull();
  nell.injuries.push({ at: c.minute, severity: 0.5, leg: 'meadow', caught: false });
  d.renderSheet();
  expect(text('.ask-bar.hurt')).toContain('You are beside Nell, who is badly hurt.');
  const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('.ask-bar.hurt button')];
  expect(buttons().map((b) => b.textContent)).toEqual(['go down with her', 'take her pack']);
  buttons()[0]!.click();
  expect(c.inputs.slice(-2)).toMatchObject([
    { t: 'say', to: 'nell', act: 'descend' },
    { t: 'lead', dir: 'with', who: 'nell' },
  ]);
  c.leader.follow = 'nell';
  nell.move = { leg: 'meadow', dir: 'down', start: c.minute, end: c.minute + 60, t0: 1 } as any;
  d.renderSheet();
  expect(document.querySelector('.ask-bar.hurt')).toBeNull();
});

it('says where the player is, what they carry, and whether they kept their hour', () => {
  const c: ClimbState = d.climb;
  d.closePage();
  c.leader.rations = 1;
  c.leader.carrying = ['wren'];
  d.renderSheet();
  expect(text('.movement-status')).toContain(
    'You: standing still at the hut, 1 meal left, carrying the pack of Wren.',
  );
  c.over = true;
  c.leader.high = 'meadow';
  c.leader.turnedAt = c.day * 1440 + 13 * 60;
  for (const [status, words] of [
    ['kept', 'You kept your word. You had promised to turn at 13:00.'],
    ['broken', 'You broke your word. You had promised to turn at 13:00'],
    ['open', 'The day ended before then.'],
  ] as const) {
    c.promise = { at: c.minute, hour: 13, hearers: [], status };
    d.debriefPage();
    expect(text('[data-promise-result]')).toContain(words);
  }
  c.promise = null;
  d.debriefPage();
  expect(text('[data-promise-result]')).toBe(
    'You promised no hour. You turned at 13:00, about 5 minutes of walking below the summit.',
  );
});

it('keeps a request at the hut open until it is answered, and does not offer it to someone still out', async () => {
  const c: ClimbState = d.climb;
  c.over = true;
  memberState(c, 'wren').pos = { place: 'meadow', leg: null, t: 0 };
  d.debriefPage();
  const button = (who: string) => document.querySelector<HTMLButtonElement>(`[data-depart="${who}"]`)!;
  expect(button('wren').disabled).toBe(true);
  expect(text('.departure')).toContain('Wren is still on the mountain');
  silent.until = c.minute + 32;
  const heard = new Set<string>();
  const watch = new MutationObserver(() => heard.add(text('[data-depart-status]')));
  watch.observe(document.body, { subtree: true, childList: true, characterData: true });
  button('oskar').click();
  await vi.waitFor(() => expect(c.hfReleased.oskar).toBe(true), { timeout: 100_000 });
  await vi.waitFor(() => expect(d.releaseBoundary).toBeNull(), { timeout: 100_000 });
  watch.disconnect();
  expect(c.minute).toBeGreaterThanOrEqual(silent.until);
  expect([...heard].some((x) => x.includes('Oskar has not answered yet. Your request stands.'))).toBe(true);
  expect(text('[data-depart-status]')).toBe('Oskar ended this mountain trip at the hut.');
}, 120_000);

it('sends the lab what the player did, never the text of a chosen file or a saved history', () => {
  const marker = 'private words from a chosen file';
  d.season.selectedText = marker;
  d.climb.people[0].displayNameForTest = marker;
  d.climb.journal.push({ at: d.climb.minute, text: marker });
  d.start = marker;
  expect(JSON.stringify(d.recordingExport())).not.toContain(marker);
  expect(Object.keys(d.recordingExport()).sort()).toEqual(Object.keys(tapeOf(d.season, d.climb, 'x')).sort());
});

it('keeps the chosen pace over a reload, and starts a new climb on automatic', async () => {
  const { season, climb } = newSeason(7);
  d.begin(climb, season.start, true);
  d.gameMenu();
  document.querySelector<HTMLButtonElement>('[data-pace="fast"]')!.click();
  expect(d.speed).toBe('fast');
  d.destroy();
  document.body.innerHTML = '<div id="app"></div>';
  d = new Game(document.querySelector('#app')!);
  await d.boot();
  d.season = season;
  d.disc = { unlocked: [], seen: [] };
  d.begin(climb, season.start, true);
  expect(d.speed).toBe('fast');
  d.begin(climb, season.start);
  expect(d.speed).toBe('auto');
});

it('takes a speech bubble off the page once its time is over', () => {
  d.scene.at.set('oskar', { x: 100, y: 200 });
  d.bubble('oskar', 'I need sleep first.', 'no');
  d.placeBubbles(performance.now());
  expect(text('.bubbles')).toContain('I need sleep first.');
  d.placeBubbles(performance.now() + 9_000);
  expect(text('.bubbles')).toBe('');
});

it('puts the nightfall warning before the hint about slow time', () => {
  const c: ClimbState = d.climb;
  d.closePage();
  for (const mem of c.members) mem.homeAt = c.minute;
  const wren = memberState(c, 'wren');
  wren.homeAt = null;
  wren.pos = { place: 'meadow', leg: null, t: 0 };
  wren.path = ['meadow'];
  d.slowUntil = performance.now() + 60_000;
  d.renderTop();
  expect(d.paceEl.textContent).toContain('Time moves slowly');
  c.minute = c.day * 1440 + 19 * 60 + 20;
  d.renderTop();
  expect(d.paceEl.textContent).toContain('It will be dark at 20:15. Wren is still on the mountain.');
});

it('keeps offering what-ifs in a file after a request at the hut has moved it to a copy of the climb', async () => {
  const c: ClimbState = d.climb;
  c.over = true;
  d.entry = 'file';
  d.fitsFile = () => true;
  d.debriefPage();
  const before = d.climb;
  document.querySelector<HTMLButtonElement>('[data-depart="oskar"]')!.click();
  await vi.waitFor(() => expect(d.releaseBoundary).toBeNull(), { timeout: 100_000 });
  expect(d.climb).not.toBe(before);
  expect(d.whatIf.climb).toBe(d.climb);
}, 120_000);
