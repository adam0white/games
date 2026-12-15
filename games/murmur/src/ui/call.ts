/** The phone call between Dilan and Halil. It looks like a page of Halil's month, and keeps its own save. */
import './halil.css';
import { callPicture } from '../campaign/call/pictures.ts';
import {
  accepts,
  apply,
  begin,
  type Call,
  type CallId,
  HEAD,
  opposite,
  ready,
  type Tap,
} from '../campaign/call/rules.ts';
import { loadCall, storeCall } from '../campaign/call/save.ts';
import { CALL_TEXT, lastLines, OPEN } from '../campaign/call/text.ts';
import { esc, go, html, more, pencilHtml, reader, reading } from './halil-page.ts';
import { mountScene } from './scene/scene.ts';
import type { Look } from './scene/types.ts';

/** A tap meant for the last page must not answer this one. */
const GUARD_MS = 350;
const TIMES = ['nothing', 'one thing', 'two things'];
const WHO = { Dilan: ['She', 'hers'], Halil: ['He', 'his'], both: ['They', 'theirs'] } as const;

export interface CallOptions {
  /** Null keeps the call in memory only: nothing is stored, and nothing says it was played. */
  keep: Storage | null;
  before: Call['before'];
  /** Offer the call with the opposite facts on its last page. That one is only ever kept in memory. */
  bothWays?: boolean;
  look: Look;
  sound: boolean;
  leave(): void;
  screen(name: string): void;
}

export function openCall(app: HTMLElement, options: CallOptions) {
  let { keep, screen } = options;
  const saved = keep && loadCall(keep);
  let before = saved?.before ?? options.before;
  let taps: Tap[] = saved ? [...saved.taps] : [];
  let call = saved?.call ?? begin(before);
  let shownAt = 0;
  const store = () => !keep || storeCall(keep, before, taps);
  // Kept at once, so the call opens by itself only one time.
  let kept = store();

  app.innerHTML = `<main class="halil">
    <header class="hl-top"><h1 class="hl-when" tabindex="-1"><span id="hl-day"></span> <span id="hl-clock" class="clock"></span></h1>
      <button class="menu-btn hl-leave" id="call-leave">Leave</button></header>
    <div class="hl-scene" id="hl-scene"></div>
    <div class="hl-page" id="hl-page"></div>
  </main>`;
  const page = app.querySelector('#hl-page') as HTMLElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scene = mountScene(app.querySelector('#hl-scene') as HTMLElement, {
    look: options.look,
    reducedMotion: reduced.matches,
    sound: options.sound,
  });
  const read = reader(page, () => {
    shownAt = performance.now();
  });

  function leave() {
    read.stop();
    scene.destroy();
    options.leave();
  }
  function take(tap: Tap) {
    if (performance.now() - shownAt < GUARD_MS || !accepts(call).includes(tap)) return;
    call = apply(call, tap);
    taps.push(tap);
    kept = store();
    draw(true);
  }

  function cardHtml(id: CallId): string {
    const t = CALL_TEXT[id];
    const is = ready(before, id);
    const [they, theirs] = WHO[HEAD[id]];
    const words = reading(html(t.scene(call)) + pencilHtml(t.pencil));
    const cue = `<p class="hl-cue" data-cue="${is ? 'ready' : 'waiting'}">${esc(is ? t.ready : t.waiting)}</p>`;
    if (call.words === 0)
      return `${words}<div class="hl-act">${cue}<p class="hl-own">You have said all you can on this call.</p>${go('Go on', 'hl-quiet')}</div>`;
    const note = is
      ? `${they} ${HEAD[id] === 'both' ? 'have' : 'has'} started without you. If you stay quiet, it is ${theirs}.`
      : '';
    return `${words}<div class="hl-act">${cue}
      ${more}<p class="hl-your"><span class="label">Your voice</span><span class="hl-strokes" aria-hidden="true">${'<i></i>'.repeat(call.words)}</span><span class="hl-left">${call.words === 2 ? 'You can say two things' : 'You can say one more thing'}</span></p>
      <button class="hl-say" id="call-say"><span class="hl-ink">${esc(t.yours)}</span></button>
      <p class="hl-note"${note ? '' : ' hidden'}>${note}</p>
      <button class="quiet" id="hl-quiet">Stay quiet</button></div>`;
  }
  function stepHtml(): string {
    const { step } = call;
    if (step.kind === 'open')
      return `${reading(`<h2 class="hl-title">A phone call</h2>${html(OPEN)}`)}<div class="hl-act">${go('Go on')}</div>`;
    if (step.kind === 'card') return cardHtml(step.id);
    if (step.kind === 'after') {
      const t = CALL_TEXT[step.id];
      const spoke = taps.at(-1) === 'say';
      const had = spoke || call.words > 0;
      const you = spoke
        ? `<p class="hl-you"><span class="hl-who">You</span> ${esc(t.yours)}</p>`
        : had
          ? '<p class="hl-you hl-you--quiet">You stay quiet.</p>'
          : '';
      return `${reading(you + html(t[call.did[step.id] ?? 'undone'](call)))}<div class="hl-act">${go('Go on')}</div>`;
    }
    return `${reading(`${html(lastLines(call))}<p class="hl-last">On this call you said ${TIMES[2 - call.words]}.</p>`)}<div class="hl-act"><button class="primary" id="call-end">To the title page</button><button class="quiet" id="call-again">Hear it again</button>${options.bothWays ? '<button class="quiet" id="call-other">Hear it the other way</button>' : ''}</div>`;
  }

  function draw(moved: boolean) {
    shownAt = performance.now();
    const { step } = call;
    const id = step.kind === 'card' || step.kind === 'after' ? step.id : null;
    const head = id ? HEAD[id] : null;
    (app.querySelector('#hl-day') as HTMLElement).textContent =
      head === 'both' ? 'Dilan and Halil' : (head ?? 'October');
    (app.querySelector('#hl-clock') as HTMLElement).textContent = id ? CALL_TEXT[id].clock(call) : '';
    page.innerHTML = `${kept ? '' : '<p class="hl-warn" role="status">This browser is not keeping your place.</p>'}${stepHtml()}`;
    read.watch();
    for (const [button, tap] of [
      ['#hl-go', 'go'],
      ['#hl-quiet', 'quiet'],
      ['#call-say', 'say'],
    ] as const)
      page.querySelector(button)?.addEventListener(
        'click',
        read.onward(() => take(tap)),
      );
    page.querySelector('#call-end')?.addEventListener('click', leave);
    const restart = () => {
      taps = [];
      call = begin(before);
      kept = store();
      draw(true);
    };
    page.querySelector('#call-again')?.addEventListener('click', restart);
    page.querySelector('#call-other')?.addEventListener('click', () => {
      keep = null;
      screen = () => {};
      before = opposite(before);
      restart();
    });
    if (moved) page.querySelector<HTMLElement>('#hl-text')?.focus({ preventScroll: true });
    scene.show(callPicture(call));
    if (step.kind === 'card') scene.voice('pencil');
    screen(`call ${id ?? step.kind}`);
  }
  app.querySelector('#call-leave')?.addEventListener('click', leave);
  draw(false);
  app.querySelector<HTMLElement>('.hl-when')?.focus({ preventScroll: true });
}
