// @vitest-environment happy-dom
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { GAME_VERSION, queueInput, runToCard } from '../src/sim/game.ts';
import * as journal from '../src/ui/journal.ts';
import { memoryDb } from './memory-db.ts';

vi.mock('../src/ui/lab.ts', () => ({
  lab: { screen: vi.fn(), setPersonaRecording: vi.fn(), captureSave: vi.fn(), milestone: vi.fn() },
}));
vi.mock('../src/ui/continuity.ts', () => ({
  gateContinuity: vi.fn(async () => {}),
  installContinuity: vi.fn(),
  invalidateContinuity: vi.fn(),
  shelf: { enabled: false },
}));

let game: typeof import('../src/ui/app.ts').tester;
let now = 0;
let frameId = 0;
const frames = new Map<number, FrameRequestCallback>();
const readJournal = journal.liveRecords;

beforeAll(async () => {
  document.body.innerHTML = '<main id="app"></main>';
  vi.stubGlobal('indexedDB', memoryDb());
  localStorage.setItem('murmur-warning-muted', '1');
  localStorage.setItem('murmur-scene-look', 'off');
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
    frames.set(++frameId, next);
    return frameId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  // These controls read the live host; replaying the entire journal adds work unrelated to input.
  vi.spyOn(journal, 'liveRecords').mockReturnValue([]);
  ({ tester: game } = await import('../src/ui/app.ts'));
});
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function tick(elapsed: number) {
  now += elapsed;
  const pending = [...frames.keys()];
  if (!pending.length) throw new Error('Expected a pending frame');
  for (const id of pending) {
    const next = frames.get(id);
    frames.delete(id);
    next?.(now);
  }
}

function tickFor(elapsed: number) {
  for (let rest = elapsed; rest > 0; rest -= 250) tick(Math.min(250, rest));
}

function countdown() {
  return document.getElementById('timer')?.getAttribute('stroke-dasharray');
}

function button(selector: string) {
  const element = document.querySelector<HTMLButtonElement>(selector);
  if (!element) throw new Error(`Expected ${selector}`);
  return element;
}

const pointer = (type: string) =>
  new PointerEvent(type, { bubbles: true, pointerId: 1, isPrimary: true, pointerType: 'touch' });

function chooseSeed() {
  const input = document.querySelector<HTMLInputElement>('#debug-seed');
  if (!input) throw Error('Missing seed control');
  input.value = '17';
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

it('starts the full timer on the first frame and guards input from the same point', () => {
  game.start(17);
  game.skipToCard();
  const opened = game.state?.minute;
  const silence = button('#hush');
  const initiallyDisabled = silence.disabled;
  const initialStatus = document.getElementById('state-words')?.textContent;
  tick(26_000);
  expect(document.getElementById('state-words')?.textContent).toBe('64 seconds to suggest');
  expect(game.state?.minute).toBe(opened);
  expect(initiallyDisabled).toBe(true);
  expect(document.querySelector('.your-head #shared-willingness')?.textContent).toBe('She’s listening.');
  expect(button('.opt').getAttribute('aria-describedby')).toBe('shared-willingness');
  expect(document.querySelectorAll('.opt .lean')).toHaveLength(0);
  expect(initialStatus).toBe('');
  tick(349);
  for (const choice of document.querySelectorAll<HTMLButtonElement>('.opt, #hush')) {
    expect(choice.disabled).toBe(true);
    choice.click();
  }
  silence.dispatchEvent(pointer('pointerdown'));
  tick(17);
  expect(silence.disabled).toBe(false);
  silence.dispatchEvent(pointer('pointerup'));
  expect(game.state?.inputs).toHaveLength(0);
  silence.click();
  expect(game.state?.inputs).toHaveLength(1);
});

it('spends the same countdown on a 30-second frame gap as on a quarter-second frame', () => {
  function afterGap(gap: number) {
    game.start(17);
    game.skipToCard();
    tick(16);
    const before = countdown();
    tick(gap);
    expect(countdown()).not.toBe(before);
    expect(game.state?.card?.moment).toBe('alarm-1');
    return countdown();
  }
  expect(afterGap(30_000)).toBe(afterGap(250));
});

it('holds a blurred, hidden or page-hidden card at the same time until Resume day is tapped', () => {
  for (const event of ['blur', 'pagehide', 'visibilitychange']) {
    game.start(17);
    game.skipToCard();
    tick(16);
    tickFor(5_000);
    const before = countdown();
    const original = Object.getOwnPropertyDescriptor(document, 'hidden');
    if (event === 'visibilitychange') {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event(event));
      now += 30_000;
      if (original) Object.defineProperty(document, 'hidden', original);
      else Reflect.deleteProperty(document, 'hidden');
      document.dispatchEvent(new Event(event));
    } else window.dispatchEvent(new Event(event));
    expect(button('#resume-day').hidden).toBe(false);
    expect(document.getElementById('state-words')?.textContent).toBe('Paused');
    tick(30_000);
    expect(countdown()).toBe(before);
    button('#hush').click();
    expect(game.state?.inputs).toHaveLength(0);
    button('#resume-day').click();
    expect(countdown()).toBe(before);
    expect(button('#resume-day').hidden).toBe(true);
    tickFor(1_000);
    expect(countdown(), `${event}: ${document.getElementById('state-words')?.textContent}`).not.toBe(before);
  }
});

it('holds an open card while No timer is selected and resumes its countdown from the same time', () => {
  game.start(17);
  game.skipToCard();
  tick(16);
  tickFor(5_000);
  const before = countdown();
  button('#menu').click();
  expect(button('#bp-timer').getAttribute('aria-pressed')).toBe('false');
  button('#bp-timer').click();
  expect(button('#bp-timer').getAttribute('aria-pressed')).toBe('true');
  button('#bp-close').click();
  tickFor(65_000);
  expect(document.querySelector('svg.timer')?.hasAttribute('hidden')).toBe(true);
  expect(game.state?.card?.moment).toBe('alarm-1');
  button('#menu').click();
  button('#bp-timer').click();
  button('#bp-close').click();
  expect(countdown()).toBe(before);
  tick(250);
  expect(countdown()).not.toBe(before);
});

it('places Next below the result and ignores a release without a press on the incoming card', () => {
  game.start(17);
  game.skipToCard();
  tick(16);
  tick(400);
  button('.opt').click();
  const next = button('#sheet > #hurry.primary');
  const journal = document.getElementById('journal');
  expect(journal?.compareDocumentPosition(next)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  for (let i = 0; i < 80; i++) tick(250);
  expect(document.getElementById('hurry')).toBeNull();
  expect(game.state?.card?.moment).toBe('note-1');
  const silence = button('#hush');
  expect(silence.disabled).toBe(false);
  silence.dispatchEvent(pointer('pointerup'));
  silence.dispatchEvent(new MouseEvent('click', { detail: 1 }));
  expect(game.state?.inputs).toHaveLength(1);
});

it('requires a fresh press on Say nothing after activating Next choice', () => {
  game.start(17);
  game.skipToCard();
  tick(16);
  tick(400);
  button('.opt').click();
  button('#hurry').click();
  expect(game.state?.card).toBeNull();
  tick(380);
  button('#hurry').click();
  const silence = button('#hush');
  expect(silence.disabled).toBe(true);
  silence.dispatchEvent(pointer('pointerdown'));
  tick(16);
  tick(400);
  silence.dispatchEvent(pointer('pointerup'));
  silence.dispatchEvent(new MouseEvent('click', { detail: 1 }));
  expect(game.state?.inputs).toHaveLength(1);
  expect(game.state?.answer?.said).not.toBeNull();
});

it('opens the next card on the first fresh Next choice tap with unread result text', () => {
  game.start(17);
  game.skipToCard();
  tick(16);
  tick(400);
  button('[data-o="up"]').click();
  const journal = document.querySelector<HTMLElement>('#journal');
  if (!journal) throw new Error('Missing result journal');
  Object.defineProperties(journal, { clientHeight: { value: 300 }, scrollHeight: { value: 700 } });
  journal.scrollTop = 0;
  const next = button('#hurry');
  tick(380);
  expect(game.state?.card).toBeNull();
  expect(journal.scrollTop).toBe(0);
  expect(journal.classList.contains('can-scroll-down')).toBe(true);
  next.dispatchEvent(pointer('pointerdown'));
  next.dispatchEvent(pointer('pointerup'));
  expect(game.state?.card?.moment).toBe('note-1');
  expect(next.isConnected).toBe(false);
});

it('keeps the same card live when an atomic input retains that card', () => {
  game.start(17);
  game.skipToCard();
  tick(16);
  const state = game.state;
  if (!state?.card) throw new Error('Expected an alarm card');
  queueInput(state, { kind: 'next' });
  expect(state.card?.moment).toBe('alarm-1');
  tick(400);
  const silence = button('#hush');
  expect(silence.disabled).toBe(false);
  silence.click();
  expect(state.inputs.at(-1)?.kind).toBe('quiet');
});

it('handles Home and End inside the focused scene when it overflows', () => {
  game.start(17);
  game.skipToCard();
  const scene = document.getElementById('card-text');
  if (!scene) throw Error('Missing scene');
  Object.defineProperties(scene, { clientHeight: { value: 80 }, scrollHeight: { value: 240 } });
  scene.focus();
  const end = new KeyboardEvent('keydown', { key: 'End', cancelable: true });
  scene.dispatchEvent(end);
  expect(end.defaultPrevented).toBe(true);
  expect(scene.scrollTop).toBeGreaterThan(0);
  const home = new KeyboardEvent('keydown', { key: 'Home', cancelable: true });
  scene.dispatchEvent(home);
  expect(home.defaultPrevented).toBe(true);
  expect(scene.scrollTop).toBe(0);
});

it('returns from the lab link panel to the menu and keeps diagnostics in its disclosure', () => {
  game.start(17);
  game.skipToCard();
  button('#menu').click();
  expect(
    [...document.querySelectorAll('.game-menu-sections > section > h3')].map(
      (heading) => heading.textContent,
    ),
  ).toEqual([
    'Pictures',
    'Sound',
    'Guide (hints)',
    'Pace and timer',
    'Feedback',
    'To the title page',
    'All games',
  ]);
  const tools = document.querySelector<HTMLDetailsElement>('.more-tools');
  expect(tools?.querySelector('summary')?.textContent).toBe('More tools');
  expect(tools?.open).toBe(false);
  if (tools) tools.open = true;
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    'a[href$="/lab/people/"], a[href$="/about/#privacy"]',
  )) {
    link.click();
    const back = button('.external-wrap [data-close]');
    expect(back.textContent).toBe('Back to the menu');
    back.click();
    expect(document.querySelector('.external-wrap')).toBeNull();
    expect(button('#bp-close').textContent).toBe('Resume');
  }
  button('#bp-close').click();
  expect(document.querySelector('.backpage')).toBeNull();
});

it('commits a hold at 600ms with one second left, even when released after the deadline', () => {
  game.start(17);
  game.skipToCard();
  tick(16);
  tickFor(63_000);
  expect(document.getElementById('state-words')?.textContent).toBe('1 second to suggest');
  const choice = button('.opt');
  choice.dispatchEvent(pointer('pointerdown'));
  tickFor(599);
  expect(game.state?.inputs).toHaveLength(0);
  tick(1);
  expect(game.state?.inputs.at(-1)).toMatchObject({ kind: 'say', insist: true });
  tick(500);
  choice.dispatchEvent(pointer('pointerup'));
  expect(game.state?.inputs).toHaveLength(1);
});

it('does not turn an incomplete late hold into a tap after the card expires', () => {
  game.start(17);
  game.skipToCard();
  tick(16);
  tickFor(63_650);
  const choice = button('.opt');
  choice.dispatchEvent(pointer('pointerdown'));
  tickFor(700);
  choice.dispatchEvent(pointer('pointerup'));
  expect(game.state?.card).toBeNull();
  expect(game.state?.inputs).toHaveLength(0);
});

it('says before submitting that another hold counts as a tap', () => {
  const s = game.start(17);
  s.stats.insisted = 2;
  game.skipToCard();
  tick(16);
  tick(400);
  const choice = button('.opt');
  expect(choice.title).toBe('Both holds used today. Holding now counts as a tap.');
  expect(choice.getAttribute('aria-describedby')?.split(' ')).toContain('hold-limit');
  expect(document.getElementById('hold-limit')?.textContent).toBe(choice.title);
  choice.dispatchEvent(new MouseEvent('click', { shiftKey: true }));
  expect(s.answer?.insisted).toBe(false);
});

it.each([
  { selector: '.opt[data-o="up"]', verdict: 'assented' },
  { selector: '#hush', verdict: undefined },
])('prints nothing from Dilan when she says nothing after $selector', ({ selector, verdict }) => {
  const records = vi.mocked(journal.liveRecords).mockImplementation(readJournal);
  try {
    const state = game.start(17);
    game.skipToCard();
    tick(16);
    tick(400);
    expect(document.querySelector('.card .pull [data-voice="other"]')?.textContent?.trim()).toBe(
      'Other voice.',
    );
    button(selector).click();
    expect(state.answer?.verdict).toBe(verdict);
    const pencil = document.querySelector('.journal .other-voice');
    expect(pencil?.previousElementSibling?.textContent).toBe('Other voice');
    expect(document.querySelector('.journal .record-reply')).toBeNull();
    expect(document.querySelector('.journal [data-voice="dilan"]')).toBeNull();
  } finally {
    records.mockReturnValue([]);
  }
});

it('restarts the guide after leaving its answer and beginning at the second week', async () => {
  game.start(17);
  game.skipToCard();
  button('#menu').click();
  button('#bp-tutorial').click();
  tick(16);
  tick(400);
  button('.opt').click();
  expect(document.querySelector('[data-tutorial-consequence]')?.textContent).toContain(
    'Read what Dilan did above.',
  );
  button('#menu').click();
  chooseSeed();
  button('#bp-title').click();
  await vi.waitFor(() => expect(document.querySelector('#other-ways')).not.toBeNull(), {
    timeout: 15_000,
  });
  button('#other-ways').click();
  button('#second').click();
  button('#second-confirm-new').click();
  await vi.waitFor(() => expect(document.querySelector('#dayroot')).not.toBeNull(), {
    timeout: 30_000,
  });
  game.fast = true;
  try {
    tick(16);
    expect(game.state?.day).toBe(8);
    expect(game.state?.card?.moment).toMatch(/-8$/);
    expect(document.querySelector('[data-tutorial-target]')).not.toBeNull();
    button('[data-tutorial-skip]').click();
  } finally {
    game.fast = false;
  }
}, 60_000);

it('starts week two and leaves the next card unanswered after Next', async () => {
  game.start(17);
  button('#menu').click();
  chooseSeed();
  button('#bp-title').click();
  await vi.waitFor(() => expect(document.querySelector('#other-ways')).not.toBeNull(), {
    timeout: 30_000,
  });
  button('#other-ways').click();
  button('#second').click();
  button('#second-confirm-new').click();
  await vi.waitFor(() => expect(document.querySelector('#dayroot')).not.toBeNull(), {
    timeout: 30_000,
  });
  const s = game.state;
  if (!s) throw Error('Expected a running notebook');
  expect(s.version).toBe(GAME_VERSION);
  expect(s.day).toBe(8);
  let reachedBus = false;
  for (let turns = 0; !reachedBus && s.day === 8 && turns < 30; turns++) {
    if (s.phase === 'evening') queueInput(s, { kind: 'next' });
    else {
      runToCard(s);
      if (s.card?.moment === 'returns-8') {
        game.say('let');
        const count = s.inputs.length;
        tick(380);
        button('#hurry').click();
        expect(game.view()).toMatchObject({ id: 'bus-8', scene: expect.stringContaining('on the bus') });
        const silence = button('#hush');
        silence.dispatchEvent(pointer('pointerdown'));
        tick(16);
        tick(400);
        silence.dispatchEvent(pointer('pointerup'));
        silence.dispatchEvent(new MouseEvent('click', { detail: 1 }));
        expect(s.inputs).toHaveLength(count);
        reachedBus = true;
      } else if (s.card) queueInput(s, { kind: 'quiet' });
    }
  }
  expect(reachedBus).toBe(true);
}, 120_000);

it('reports a held Offer to practise closing the depot next week on the second Saturday', () => {
  const s = game.start(17);
  s.day = 13;
  s.queue = ['ece-13'];
  s.card = { moment: 'ece-13', openedAt: s.minute, closesAt: s.minute + 5, borrowed: false };
  const view = game.view();
  const said = view?.options.find((option) => option.id === 'offer');
  queueInput(s, { kind: 'say', option: 'offer', insist: true });
  const answer = s.answer;
  const chosen = view?.options.find((option) => option.id === answer?.chosen);
  if (!view || !said || !answer || !chosen) throw Error('Missing Saturday answer');

  // Supply the record a full two-week journal would produce from this answer.
  const records = vi.mocked(journal.liveRecords).mockReturnValue([
    {
      moment: 'ece-13',
      sceneAt: answer.at,
      scene: view.scene,
      answer,
      said,
      chosen,
      chosenAction: '',
      insisted: answer.insisted === true,
      quiet: null,
      completed: false,
    },
  ]);
  try {
    s.phase = 'end';
    s.final = {
      note: '',
      sent: '',
      phrases: [],
      unasked: [],
      threads: [],
      strip: [],
      hands: { start: { you: 0.5, pull: 0.6 }, end: { you: 0.4, pull: 0.6 } },
      line: '',
    };
    game.skipToCard();
    expect(document.querySelector('.final-input')?.textContent).toMatch(
      /You insisted on .*Offer to practise closing the depot next week/i,
    );
    expect(document.querySelector('.hands')?.textContent).toMatch(
      /Since Monday, Dilan came to trust|trust in each voice stayed/,
    );
  } finally {
    records.mockReturnValue([]);
  }
});

it('exposes one and three intention marks as distinct text in the evening notebook', () => {
  const s = game.start(17);
  const label = 'I said I’d get up when the alarm rings.';
  s.pages = [
    {
      day: 1,
      style: '',
      kept: [],
      missed: [],
      resolves: [
        { label, marks: 1 },
        { label, marks: 3 },
      ],
      aboutYou: '',
      phrases: [],
      turnedAlone: [],
      learned: [],
      hands: { you: 0.5, pull: 0.5 },
    },
  ];
  s.phase = 'evening';
  game.skipToCard();
  expect(
    [...document.querySelectorAll('.resolves li .sr-only')].map((node) => node.textContent?.trim()),
  ).toEqual(['1 intention mark.', '3 intention marks.']);
});
