/** The phone call between Dilan and Halil. It looks like a page of Halil's month, and keeps its own save. */
import './halil.css';
import { callPicture } from '../campaign/call/pictures.ts';
import {
  accepts,
  apply,
  begin,
  CALL_VARIANT,
  type Call,
  type CallId,
  type CallVariant,
  callScreen,
  HEAD,
  opposite,
  ready,
  type Tap,
} from '../campaign/call/rules.ts';
import { loadCall, storeCall } from '../campaign/call/save.ts';
import { callScript, lastLines } from '../campaign/call/text.ts';
import { describeChoices, esc, go, html, pencilHtml, reader, reading, wordCounter } from './halil-page.ts';
import { pageControls } from './page-controls.ts';
import { mountScene } from './scene/scene.ts';
import type { Look } from './scene/types.ts';

const WHO = { Dilan: ['She', 'hers'], Halil: ['He', 'his'], both: ['Dilan', 'hers'] } as const;

export interface CallOptions {
  /** Null keeps the call in memory only: nothing is stored, and nothing says it was played. */
  keep: Storage | null;
  before: Call['before'];
  variant?: CallVariant;
  /** Offer the call with the opposite facts on its last page. That one is only ever kept in memory. */
  bothWays?: boolean;
  look: Look;
  sound: boolean;
  notice?: HTMLElement;
  leave(): void;
  screen(name: string): void;
}

export function openCall(app: HTMLElement, options: CallOptions) {
  let { keep } = options;
  const saved = keep && loadCall(keep, options.variant);
  const variant = options.variant ?? saved?.variant ?? CALL_VARIANT;
  const { cards, open } = callScript(variant);
  let before = saved?.before ?? options.before;
  let taps: Tap[] = saved ? [...saved.taps] : [];
  let call = saved?.call ?? begin(before);
  const store = () => !keep || storeCall(keep, variant, before, taps);
  // Kept at once, so the call opens by itself only one time.
  let kept = store();

  app.innerHTML = `<main class="halil">
    <header class="hl-top"><h1 class="hl-when" tabindex="-1"><span id="hl-day"></span> <span id="hl-clock" class="clock"></span></h1>
      <span class="hl-counter" id="hl-counter"></span><button class="menu-btn hl-leave" id="call-leave">Leave</button></header>
    <div class="hl-scene" id="hl-scene"></div>
    <div class="hl-page" id="hl-page"></div>
  </main>`;
  const root = app.querySelector('.halil') as HTMLElement;
  const page = app.querySelector('#hl-page') as HTMLElement;
  if (options.notice) root.querySelector('.hl-top')?.after(options.notice);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scene = mountScene(app.querySelector('#hl-scene') as HTMLElement, {
    look: options.look,
    reducedMotion: reduced.matches,
    sound: options.sound,
  });
  const read = reader(page);

  function leave() {
    read.stop();
    scene.destroy();
    options.leave();
  }
  function take(tap: Tap) {
    if (!accepts(call).includes(tap)) return;
    call = apply(call, tap);
    taps.push(tap);
    kept = store();
    draw(true);
  }

  function cardHtml(id: CallId): string {
    const t = cards[id];
    const is = ready(before, id);
    const [they, theirs] = WHO[HEAD[id]];
    const words = reading(html(t.scene(call)) + pencilHtml(t.pencil));
    const cue = `<p class="hl-cue" data-cue="${is ? 'ready' : 'waiting'}">${esc(is ? t.ready : t.waiting)}${call.words ? ' <span class="label">Your voice ↓</span>' : ''}</p>`;
    if (call.words === 0)
      return `${words}<div class="hl-act">${cue}<p class="hl-own">You have said all you can on this call.</p>${go('Go on', 'hl-quiet')}</div>`;
    const note = is ? `${they} has started without you. If you stay quiet, it is ${theirs}.` : '';
    return `${words}<div class="hl-act">${cue}
      <button class="hl-say" id="call-say"><span class="hl-ink">${esc(t.yours)}</span></button>
      <p class="hl-note"${note ? '' : ' hidden'}>${note}</p>
      <button class="quiet" id="hl-quiet">Stay quiet</button></div>`;
  }
  function stepHtml(): string {
    const { step } = call;
    if (step.kind === 'open')
      return `${reading(`<h2 class="hl-title">A phone call</h2>${html(open)}`)}<div class="hl-act">${go('Go on')}</div>`;
    if (step.kind === 'card') return cardHtml(step.id);
    if (step.kind === 'after') {
      const t = cards[step.id];
      const spoke = taps.at(-1) === 'say';
      const had = spoke || call.words > 0;
      const you = spoke
        ? `<p class="hl-you"><span class="hl-who">You</span> ${esc(t.yours)}</p>`
        : had
          ? '<p class="hl-you hl-you--quiet">You stay quiet.</p>'
          : '';
      return `${reading(you + html(t[call.did[step.id] ?? 'undone'](call)))}<div class="hl-act">${go('Go on')}</div>`;
    }
    return `${reading(html(lastLines(variant, call)))}<div class="hl-act"><button class="primary" id="call-end">To the title page</button><button class="quiet" id="call-again">Hear it again</button>${options.bothWays ? '<button class="quiet" id="call-other">Hear it the other way</button>' : ''}</div>`;
  }

  function draw(moved: boolean) {
    const controls = pageControls();
    const { step } = call;
    root.dataset.step = step.kind;
    wordCounter(
      app.querySelector('#hl-counter') as HTMLElement,
      step.kind === 'last' ? 0 : call.words,
      step.kind === 'last'
        ? ''
        : (['No words left', 'You can say one more thing', 'You can say two things'][call.words] ?? ''),
    );
    const id = step.kind === 'card' || step.kind === 'after' ? step.id : null;
    const head = id ? HEAD[id] : null;
    (app.querySelector('#hl-day') as HTMLElement).textContent =
      head === 'both' ? 'Dilan and Halil' : (head ?? 'October');
    (app.querySelector('#hl-clock') as HTMLElement).textContent = id ? cards[id].clock(call) : '';
    page.innerHTML = `${kept ? '' : '<p class="hl-warn" role="status">This browser is not keeping your place.</p>'}${stepHtml()}`;
    read.watch();
    if (step.kind === 'card') describeChoices(page);
    const bind = (selector: string, act: () => void) =>
      controls.bind(page.querySelector<HTMLButtonElement>(selector), act);
    for (const [button, tap] of [
      ['#hl-go', 'go'],
      ['#hl-quiet', 'quiet'],
      ['#call-say', 'say'],
    ] as const)
      bind(button, () => {
        const onward = tap === 'go' || (tap === 'quiet' && call.words === 0);
        if (!onward || !read.revealMore()) take(tap);
      });
    bind('#call-end', () => {
      if (!read.revealMore()) leave();
    });
    const restart = () => {
      taps = [];
      call = begin(before);
      kept = store();
      draw(true);
    };
    bind('#call-again', restart);
    bind('#call-other', () => {
      keep = null;
      before = opposite(before);
      restart();
    });
    if (moved) page.querySelector<HTMLElement>('#hl-text')?.focus({ preventScroll: true });
    scene.show(callPicture(call));
    if (step.kind === 'card') scene.voice('pencil');
    if (keep) options.screen(callScreen(variant, step));
  }
  app.querySelector('#call-leave')?.addEventListener('click', leave);
  draw(false);
  app.querySelector<HTMLElement>('.hl-when')?.focus({ preventScroll: true });
}
