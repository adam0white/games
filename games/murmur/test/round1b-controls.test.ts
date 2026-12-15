// @vitest-environment happy-dom
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { queueInput } from '../src/sim/game.ts';

vi.mock('../src/ui/lab.ts', () => ({ lab: { screen: vi.fn(), setPersonaRecording: vi.fn() } }));
vi.mock('../src/ui/continuity.ts', () => ({
  gateContinuity: vi.fn(),
  installContinuity: vi.fn(),
  invalidateContinuity: vi.fn(),
}));

let game: typeof import('../src/ui/app.ts').tester;
let now = 0;
let frame: FrameRequestCallback | undefined;

beforeAll(async () => {
  document.body.innerHTML = '<main id="app"></main>';
  localStorage.setItem('murmur-warning-muted', '1');
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
    frame = next;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    frame = undefined;
  });
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  ({ tester: game } = await import('../src/ui/app.ts'));
});
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function tick(elapsed: number) {
  now += elapsed;
  if (!frame) throw new Error('Expected a pending frame');
  frame(now);
}

function button(selector: string) {
  const element = document.querySelector<HTMLButtonElement>(selector);
  if (!element) throw new Error(`Expected ${selector}`);
  return element;
}

const pointer = (type: string) =>
  new PointerEvent(type, { bubbles: true, pointerId: 1, isPrimary: true, pointerType: 'touch' });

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

it('places Next separately and ignores a release without a press on the incoming card', () => {
  game.start(17);
  game.skipToCard();
  tick(16);
  tick(400);
  button('.opt').click();
  expect(button('#hurry').closest('.state-strip')).not.toBeNull();
  for (let i = 0; i < 80; i++) tick(250);
  expect(document.getElementById('hurry')).toBeNull();
  expect(game.state?.card?.moment).toBe('note-1');
  const silence = button('#hush');
  expect(silence.disabled).toBe(false);
  silence.dispatchEvent(pointer('pointerup'));
  silence.dispatchEvent(new MouseEvent('click', { detail: 1 }));
  expect(game.state?.inputs).toHaveLength(1);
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

it('returns from the lab link panel to the menu and keeps diagnostics in its disclosure', () => {
  game.start(17);
  game.skipToCard();
  button('#menu').click();
  expect(document.querySelector('.menu-links summary')?.textContent).toBe('For developers');
  expect(document.querySelector('.menu-links details')?.hasAttribute('open')).toBe(false);
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    'a[href$="/lab/people/"], a[href$="/lab/privacy/"]',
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
