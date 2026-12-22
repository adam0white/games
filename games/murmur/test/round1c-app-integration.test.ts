// @vitest-environment happy-dom
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { required } from '../src/ui/dom.ts';
import { liveRecords, pullInsisted } from '../src/ui/journal.ts';

const scene = vi.hoisted(() => ({
  show: vi.fn(),
  act: vi.fn(),
  voice: vi.fn(),
  tick: vi.fn(),
  setLook: vi.fn(),
  setSound: vi.fn(),
  setReducedMotion: vi.fn(),
  freezeAct: vi.fn(),
  destroy: vi.fn(),
}));
vi.mock('../src/ui/scene/scene.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/ui/scene/scene.ts')>()),
  mountScene: vi.fn(() => scene),
}));
vi.mock('../src/ui/lab.ts', () => ({
  lab: {
    screen: vi.fn(),
    milestone: vi.fn(),
    trackRun: vi.fn(),
    setPersonaRecording: vi.fn(),
    captureSave: vi.fn(),
  },
}));
vi.mock('../src/ui/continuity.ts', () => ({
  gateContinuity: vi.fn(async () => {}),
  installContinuity: vi.fn(),
  invalidateContinuity: vi.fn(),
  shelf: { ready: Promise.resolve() },
}));

let app: typeof import('../src/ui/app.ts');
let now = 0;
let frame: FrameRequestCallback | undefined;
const reducedMotion = Object.assign(new EventTarget(), { matches: true });

beforeAll(async () => {
  document.body.innerHTML = '<main id="app"></main>';
  vi.stubGlobal('location', new URL('http://localhost/'));
  vi.stubGlobal('matchMedia', () => reducedMotion);
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
    frame = next;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    frame = undefined;
  });
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  app = await import('../src/ui/app.ts');
});

afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function tick(ms: number) {
  now += ms;
  if (!frame) throw Error('Expected a pending animation frame');
  frame(now);
}

function button(selector: string) {
  const element = document.querySelector<HTMLButtonElement>(selector);
  if (!element) throw Error(`Missing ${selector}`);
  return element;
}

it('plays a choice with the guide off and reports blocked storage without waiting for Skip guide', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('Site storage is blocked.', 'SecurityError');
    },
  });
  try {
    await app.start();
    button('#new').click();
    await vi.waitFor(() => expect(document.querySelector('#hush')).not.toBeNull());
    expect(document.querySelector('[data-tutorial-skip]')).toBeNull();
    tick(16);
    tick(400);
    button('#hush').click();
    expect(app.tester.state?.inputs.at(-1)?.kind).toBe('quiet');
    expect(document.querySelector('#save-warning')?.textContent).toContain('could not be saved');
  } finally {
    if (descriptor) Object.defineProperty(window, 'localStorage', descriptor);
    else Reflect.deleteProperty(window, 'localStorage');
  }
});

it('mounts the moment before the journal and routes advice, silence, and timeout to it', async () => {
  vi.clearAllMocks();
  const { actForAnswer, mountScene } = await import('../src/ui/scene/scene.ts');
  app.tester.start(17);
  app.tester.skipToCard();
  const element = document.getElementById('day-scene');
  expect(element?.previousElementSibling?.className).toBe('state-strip');
  expect(element?.nextElementSibling?.id).toBe('journal');
  expect(element?.nextElementSibling?.nextElementSibling?.nextElementSibling?.id).toBe('sheet');
  expect(mountScene).toHaveBeenCalledWith(element, { look: 'ink', reducedMotion: true, sound: true });
  const state = required(app.tester.state);
  expect(scene.show).toHaveBeenCalledTimes(1);
  expect(scene.show).toHaveBeenLastCalledWith(
    expect.objectContaining({ day: 1, place: app.tester.view()?.place, minuteOfDay: state.minute % 1440 }),
  );
  expect(scene.voice).toHaveBeenLastCalledWith('pencil');

  const answer = required(app.tester.say('up'));
  expect(scene.voice).toHaveBeenLastCalledWith('you');
  expect(scene.act).toHaveBeenLastCalledWith(actForAnswer(answer));
  app.tester.skipToCard();
  expect(app.tester.quiet()).not.toBeNull();
  expect(scene.act).toHaveBeenLastCalledWith('own');
  app.tester.skipToCard();
  tick(16);
  for (let elapsed = 0; elapsed < 65_000; elapsed += 250) tick(250);
  expect(scene.act).toHaveBeenLastCalledWith('timeout');
  expect(scene.tick).not.toHaveBeenCalled();

  button('#menu').click();
  const pictures = document.querySelector('[aria-label="Pictures"]');
  const off = [...(pictures?.querySelectorAll('button') ?? [])].find((item) => item.textContent === 'Off');
  expect(off).toBeDefined();
  off?.click();
  expect(scene.setLook).toHaveBeenLastCalledWith('off');
  expect(localStorage.getItem('murmur-scene-look')).toBe('off');
  button('#bp-sound').click();
  expect(scene.setSound).toHaveBeenLastCalledWith(false);
  reducedMotion.dispatchEvent(Object.assign(new Event('change'), { matches: false }));
  expect(scene.setReducedMotion).toHaveBeenLastCalledWith(false);
  button('#bp-title').click();
  await vi.waitFor(() => expect(document.querySelector('.title')).not.toBeNull());
  expect(scene.destroy).toHaveBeenCalled();
  expect(document.getElementById('day-scene')).toBeNull();
  await app.tester.flushSave();
});

it.each(['0.15.0', '0.16.0'])(
  'shows the other voice insisting only when the %s rule fires',
  async (version) => {
    // The same Monday gives the pencil a run of losses and leaves its trust ahead on Tuesday.
    const game = app.tester;
    const s = game.start(1000, version);
    for (const option of ['up', 'reply', 'talk', 'outside', 'walk', 'call', 'write']) {
      game.skipToCard();
      expect(game.say(option, option === 'walk' || option === 'write')?.chosen).toBe(option);
    }
    game.skipToCard();
    expect(s.phase).toBe('evening');
    game.next();
    game.skipToCard();
    expect(s.card?.moment).toBe('late-2');
    const label = document.querySelector('.card .pull [data-voice="other"]');
    button('#info').click();
    const guide = document.querySelector('.info-panel')?.textContent;
    button('.info-panel [data-close]').click();
    const result = game.say('truth');
    // A packed record loses the in-memory forecast.
    const restored = structuredClone(required(liveRecords(s).at(-1)));
    expect(restored.moment).toBe('late-2');
    expect(pullInsisted(s, restored)).toBe(version === '0.16.0');
    const page = document.querySelector('#journal')?.textContent;
    if (version === '0.16.0') {
      expect(label?.classList.contains('sr-only')).toBe(false);
      expect(label?.textContent).toContain('The other voice insists.');
      expect(guide).toContain('six times in a row');
      expect(result?.chosen).toBe('lie');
      expect(page).toContain('She went with the other voice because it insisted.');
      expect(page).not.toContain('She turned that down');
    } else {
      expect(label?.textContent?.trim()).toBe('Other voice.');
      expect(guide).not.toContain('six times in a row');
      expect(result?.chosen).toBe('truth');
      expect(page).not.toContain('because it insisted');
    }
    await game.flushSave();
  },
  120_000,
);
