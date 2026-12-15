/** Halil's play screen: one picture, what happens, the other voice, and whether you speak.
 * It owns the page while it is open and gives it back through `leave`. No clock: nothing here waits for time. */
import './halil.css';
import { type Card, clockOf, dayName, PARTS_OF_MONTH, PHRASE } from '../campaign/halil/cards.ts';
import { eidText, eidVersion, lastLines } from '../campaign/halil/eid.ts';
import { type Line, lines } from '../campaign/halil/lines.ts';
import { lookBack } from '../campaign/halil/lookback.ts';
import { evening, opening } from '../campaign/halil/pages.ts';
import {
  afterPicture,
  cardPicture,
  eidAskPicture,
  eidPicture,
  eveningPicture,
  lastPicture,
  openingPicture,
} from '../campaign/halil/pictures.ts';
import { readyAlone, wouldHear, wouldYield } from '../campaign/halil/rules.ts';
import { clear, load, store } from '../campaign/halil/save.ts';
import { textOf } from '../campaign/halil/text.ts';
import { accepts, apply, begin, type Input, partOf, replay, type Story } from '../campaign/halil/view.ts';
import { mountScene, type SceneHandle } from './scene/scene.ts';
import type { ActKind, Look, SceneSpec } from './scene/types.ts';
import { bindPeople, foreignHtml } from './title.ts';

const HOLD_MS = 600;
/** A tap meant for the last page must not answer this one. */
const GUARD_MS = 350;
/** The first card where a plain word can never be enough. */
const FIRST_HARD = 'hl-1-door';
const LOOK = 'murmur-scene-look';
const MUTED = 'murmur-warning-muted';
const HINTS = 'murmur-halil-hints';
const TIMES = ['', 'once', 'twice', 'three times', 'four times', 'five times'];

export interface HalilOptions {
  leave(): void;
  /** Where the player is, for the same screen record the other story keeps. */
  screen(name: string): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const pref = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const setPref = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};
/** Storage itself can be refused; then the month is played without a save, and the page says so. */
const storage = (): Storage | null => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};

const name = (who: string) =>
  who.replace(/^[^,]+/, (w) => (w === 'RIZA' ? 'Rıza' : w.charAt(0) + w.slice(1).toLocaleLowerCase('en')));
function lineHtml(l: Line): string {
  if (l.kind === 'speech')
    return `<p class="hl-speech"><span class="hl-who">${esc(name(l.who))}</span> ${esc(l.text)}</p>`;
  if (l.kind === 'pencil')
    return `<p class="hl-pencil"><span class="sr-only">The other voice: </span>${esc(l.text)}</p>`;
  if (l.kind === 'hers') return `<p class="hl-hers">“${esc(l.text)}”</p>`;
  return `<p>${esc(l.text)}</p>`;
}
const html = (raw: Parameters<typeof lines>[0]) => lines(raw).map(lineHtml).join('');

export function openHalil(app: HTMLElement, options: HalilOptions) {
  const keep = storage();
  const loaded = keep ? load(keep) : { kind: 'none' as const };
  // A month this code cannot read is never written over unasked. It can be taken away as a file.
  if (loaded.kind === 'foreign') {
    app.innerHTML = `<main class="page title"><div class="page-body"><h1>Halil</h1>
      <div class="person"><div class="actions">${foreignHtml()}<button class="quiet" id="hl-title-page">To the title page</button></div></div></div></main>`;
    bindPeople(app, () => openHalil(app, options), keep);
    app.querySelector('#hl-title-page')?.addEventListener('click', options.leave);
    return;
  }
  let inputs: Input[] = loaded.kind === 'ok' ? [...loaded.inputs] : [];
  let story: Story = loaded.kind === 'ok' ? loaded.story : begin();
  let kept = true;
  let shownAt = 0;
  /** The end of this page's words has been on the screen. */
  let reachedEnd = false;
  let pictureTimer = 0;
  let cancelHold: (() => void) | null = null;
  let hints = pref(HINTS) === '1';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const look = (): Look => {
    const v = pref(LOOK);
    return v === 'lamp' || v === 'off' ? v : 'ink';
  };

  app.innerHTML = `<main class="halil">
    <header class="hl-top"><h1 class="hl-when" tabindex="-1"><span id="hl-day"></span> <span id="hl-clock" class="clock"></span></h1>
      <button class="menu-btn" id="hl-menu" aria-label="Game menu">≡</button></header>
    <div class="hl-scene" id="hl-scene"></div>
    <div class="hl-page" id="hl-page"></div>
  </main>`;
  const root = app.querySelector('.halil') as HTMLElement;
  const page = app.querySelector('#hl-page') as HTMLElement;
  const scene: SceneHandle = mountScene(app.querySelector('#hl-scene') as HTMLElement, {
    look: look(),
    reducedMotion: reduced.matches,
    sound: pref(MUTED) !== '1',
  });
  const onMotion = () => scene.setReducedMotion(reduced.matches);
  reduced.addEventListener('change', onMotion);
  const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => fade());

  function leave() {
    clearTimeout(pictureTimer);
    cancelHold?.();
    resized?.disconnect();
    reduced.removeEventListener('change', onMotion);
    scene.destroy();
    options.leave();
  }

  function take(input: Input) {
    if (performance.now() - shownAt < GUARD_MS || !accepts(story).includes(input)) return;
    cancelHold?.();
    const before = story;
    story = apply(story, input);
    inputs.push(input);
    if (keep) kept = store(keep, inputs);
    else kept = false;
    draw(before, input);
  }

  function picture(spec: SceneSpec) {
    clearTimeout(pictureTimer);
    scene.show(spec);
  }
  /** He answers where he stands; then the picture moves on to what came of it. */
  function answerThen(act: ActKind | null, spec: SceneSpec) {
    clearTimeout(pictureTimer);
    if (!act || look() === 'off' || reduced.matches) {
      scene.show(spec);
      return;
    }
    scene.voice('you');
    scene.act(act);
    pictureTimer = window.setTimeout(() => scene.show(spec), 1000);
  }

  // ---------- the pages ----------

  const go = (label: string, id = 'hl-go') =>
    `<button class="primary" id="${id}" data-onward="${label}">${label}</button>`;
  const reading = (inner: string) =>
    `<div class="hl-read"><div class="hl-text" id="hl-text" role="region" aria-label="What happens" tabindex="0">${inner}</div></div>`;
  /** Above a choice, for words that do not fit. A page with only one way on uses that button instead. */
  const more = '<button class="hl-more" id="hl-more" hidden>More</button>';

  /** What your line would meet. Where he has already begun it says nothing that the cue does not, except the
   * first time, when it says what speaking would do. Nothing there may invite you to speak. */
  function noteFor(card: Card, ready: boolean): string {
    const { head } = story;
    if (ready && !Object.values(story.did).some((d) => d.ready))
      return 'Look: he has started without you. If you say it now, he does it because you said so. If you stay quiet, it is his.';
    if (ready) return '';
    if (wouldHear(head, card)) return 'He is listening.';
    if (wouldYield(head, card))
      return card.id === FIRST_HARD
        ? 'Said once, he would let it go by. Hold your line down to insist: he gives in, but he minds. You can do that once a day.'
        : 'A plain word won’t do it. Hold your line down to insist.';
    return head.insisted && wouldYield({ ...head, insisted: false }, card)
      ? 'A plain word won’t do it, and you have insisted once today already.'
      : 'He won’t hear this today, even if you insist.';
  }

  function cardHtml(card: Card): string {
    const t = textOf(card.id);
    const { head } = story;
    const ready = readyAlone(head, card);
    const cue = `<p class="hl-cue" data-cue="${ready ? 'ready' : 'waiting'}">${esc(ready ? t.ready : t.waiting)}${hints && ready ? ' <span class="hl-plain">He would do this without you.</span>' : ''}</p>`;
    const words = reading(
      html(t.scene(story)) +
        `<p class="hl-pencil"><span class="sr-only">The other voice: </span>${esc(t.pencil(story))}</p>`,
    );
    if (head.words === 0 && head.stage[card.thread] < 3)
      return `${words}<div class="hl-act">${cue}<p class="hl-own">You have said all you can today. See what he does.</p>${go('Go on', 'hl-quiet')}</div>`;
    if (head.stage[card.thread] === 3)
      return `${words}<div class="hl-act">${cue}<p class="hl-own">“${esc(PHRASE[card.thread])}” He says this one to himself now.</p>${go('Go on', 'hl-quiet')}</div>`;
    const note = noteFor(card, ready);
    const canInsist = !head.insisted;
    const says = t.yours
      .map(
        (y, i) =>
          `<button class="hl-say" data-say="${i}" aria-describedby="hl-note"${canInsist ? ' aria-keyshortcuts="Shift+Enter"' : ''}><span class="hl-fill" aria-hidden="true"></span><span class="hl-ink">${esc(y)}</span></button>`,
      )
      .join('');
    const left = `You can speak ${TIMES[head.words]} today`;
    const strokes = Array.from({ length: head.words }, () => '<i></i>').join('');
    return `${words}<div class="hl-act">${cue}
      ${more}<p class="hl-your"><span class="label">Your voice</span><span class="hl-strokes" aria-hidden="true">${strokes}</span><span class="hl-left">${left}</span></p>
      ${says}<p class="hl-note" id="hl-note"${note ? '' : ' hidden'}>${note}</p>
      <button class="quiet" id="hl-quiet">Stay quiet</button></div>`;
  }

  function afterHtml(card: Card): string {
    const t = textOf(card.id);
    const d = story.did[card.id];
    if (!d) return '';
    const raw =
      d.outcome === 'said'
        ? t.said(story, d.wording)
        : d.outcome === 'insisted'
          ? t.insisted(story, d.wording)
          : d.outcome === 'alone'
            ? (t.alone ?? ((s) => t.said(s, 0)))(story)
            : d.outcome === 'refused'
              ? (t.refused ?? t.undone)(story, d.wording)
              : t.undone(story);
    const you =
      d.move === 'quiet'
        ? hadChoice()
          ? '<p class="hl-you hl-you--quiet">You stay quiet.</p>'
          : ''
        : `<p class="hl-you"><span class="hl-who">You${d.move === 'insist' ? ', insisting' : ''}</span> ${esc(t.yours[d.wording] ?? t.yours[0])}</p>`;
    // Once: he had begun, and you spoke over it.
    const over = Object.entries(story.did).find(([, o]) => o.ready && o.move !== 'quiet');
    const taken =
      over?.[0] === card.id ? '<p>He was about to. Now he is doing it because he was told.</p>' : '';
    const remark =
      story.firstAlone === card.id
        ? '<p class="hl-pencil"><span class="sr-only">The other voice: </span>Nobody told him to do that.</p>'
        : '';
    const closer =
      d.outcome === 'alone' && t.look
        ? `<button class="hl-look" id="hl-look">Look closer: ${esc(t.look.name)}</button><p class="hl-looked" id="hl-looked" hidden>${esc(t.look.text)}</p>`
        : '';
    return `${reading(you + taken + html(raw) + remark + closer)}<div class="hl-act">${go('Go on')}</div>`;
  }

  /** Whether the card just played could have gone another way. */
  function hadChoice(): boolean {
    return accepts(replay(inputs.slice(0, -1))).length > 1;
  }

  function wordsToday(part: number): string {
    const n = TIMES[PARTS_OF_MONTH[part - 1]?.words ?? 0];
    if (part === 1)
      return `You are a voice in Halil’s head. There is another one, in pencil. At each moment you can say your line, or stay quiet and see what he does. You can speak ${n} today.`;
    if (part > 5) return 'You can speak once, in the whole day.';
    return `You can speak ${n} today.`;
  }

  function stepHtml(): string {
    const step = story.step;
    switch (step.kind) {
      case 'open':
      case 'eid-open': {
        const part = partOf(step);
        const day = PARTS_OF_MONTH[part - 1];
        return `${reading(`<h2 class="hl-title">${part > 5 ? 'The holiday' : dayName(part)}</h2><p class="soft">${day?.weekday ?? ''}</p>${html(opening(story, part))}<p class="hl-count">${wordsToday(part)}</p>`)}<div class="hl-act">${go('Begin the day')}</div>`;
      }
      case 'card':
        return cardHtml(step.card);
      case 'after':
        return afterHtml(step.card);
      case 'evening': {
        return `${reading(`<h2 class="hl-title">Night</h2><p class="hl-night">“${esc(evening(story, step.part))}”</p>`)}<div class="hl-act">${go('Go on')}<button class="quiet" id="hl-stop">Stop here</button></div>`;
      }
      case 'eid-ask':
        return `${reading(html(eidText(step.thread).lead(story)))}<div class="hl-act">
          ${more}<p class="hl-your"><span class="label">Your voice</span><span class="hl-strokes" aria-hidden="true"><i></i></span><span class="hl-left">You can speak once today</span></p>
          <p class="hl-faint">${esc(PHRASE[step.thread])}</p>
          <button id="hl-word">Say it</button><button class="quiet" id="hl-quiet">Stay quiet</button></div>`;
      case 'eid': {
        const how = story.eid[step.thread] ?? 'not';
        // The scene's first lines were read already if you were asked about it.
        const asked = inputs.at(-1) === 'say' || inputs.at(-1) === 'quiet';
        const lead = asked ? [] : eidText(step.thread).lead(story);
        const you = asked
          ? how === 'said'
            ? `<p class="hl-you"><span class="hl-who">You</span> ${esc(PHRASE[step.thread])}</p>`
            : '<p class="hl-you hl-you--quiet">You stay quiet.</p>'
          : '';
        return `${reading(you + html([...lead, ...eidVersion(story, step.thread, how)]))}<div class="hl-act">${go('Go on')}</div>`;
      }
      case 'last':
        return `${reading(`${html(lastLines(story))}<p class="hl-last">${story.eidWordUsed ? 'Today you said one thing.' : 'Today you said nothing.'}</p>${lookBack(story)}`)}<div class="hl-act"><button id="hl-stop">To the title page</button><button class="quiet" id="hl-again">Another month</button>
          <div id="hl-sure" hidden><p class="small">Start his month again? This one is replaced.</p><div class="confirm-actions"><button id="hl-sure-go">Start again</button><button id="hl-sure-no">Cancel</button></div></div></div>`;
    }
  }

  function showPicture(before: Story | null, input: Input | null) {
    const step = story.step;
    if (step.kind === 'after') {
      const { spec } = afterPicture(story, step.card);
      const outcome = story.did[step.card.id]?.outcome;
      const spoke = before?.step.kind === 'card' && input !== null && input !== 'quiet';
      const act: ActKind | null = !spoke
        ? null
        : outcome === 'refused'
          ? 'refuse'
          : outcome === 'insisted'
            ? 'insisted'
            : 'agree';
      answerThen(act, spec);
      return;
    }
    switch (step.kind) {
      case 'open':
        return picture(openingPicture(story, step.part));
      case 'eid-open':
        return picture(openingPicture(story, 6));
      case 'card':
        picture(cardPicture(story, step.card));
        return scene.voice('pencil');
      case 'evening':
        return picture(eveningPicture(story, step.part));
      case 'eid-ask':
        return picture(eidAskPicture(story, step.thread));
      case 'eid':
        return picture(eidPicture(story, step.thread, story.eid[step.thread] ?? 'not'));
      case 'last':
        return picture(lastPicture(story));
    }
  }

  function minute(): number | null {
    const step = story.step;
    if (step.kind === 'card' || step.kind === 'after') return step.card.minute;
    if (step.kind === 'eid' || step.kind === 'eid-ask') return step.minute;
    return null;
  }

  // ---------- reading: the way on waits until the last line has been on the screen ----------

  function fade() {
    const text = page.querySelector<HTMLElement>('#hl-text');
    if (!text) return;
    // Measured at the last line, not at the blank space under it.
    const last = [...text.children].reverse().find((el) => !(el as HTMLElement).hidden);
    const rest =
      !!last &&
      last.getBoundingClientRect().bottom > text.getBoundingClientRect().top + text.clientHeight + 2;
    if (!rest && text.scrollTop > 0) reachedEnd = true;
    text.classList.toggle('has-more', rest);
    text.classList.toggle('has-above', text.scrollTop > 4);
    const held = rest && !reachedEnd;
    const aside = page.querySelector<HTMLElement>('#hl-more');
    if (aside) {
      if (!held && document.activeElement === aside) text.focus({ preventScroll: true });
      aside.hidden = !held;
    }
    const onward = page.querySelector<HTMLElement>('[data-onward]');
    if (onward) {
      const label = held ? 'More' : (onward.dataset.onward ?? '');
      if (onward.textContent !== label) onward.textContent = label;
      onward.toggleAttribute('data-held', held);
    }
  }
  /** The next screenful, starting at the first line that was not wholly visible. */
  function readOn() {
    const text = page.querySelector<HTMLElement>('#hl-text');
    if (!text) return;
    const top = text.getBoundingClientRect().top;
    const cut = [...text.children].find(
      (el) => el.getBoundingClientRect().bottom > top + text.clientHeight - 24,
    );
    const by = cut ? cut.getBoundingClientRect().top - top - 12 : 0;
    text.scrollBy({ top: by > 24 ? by : Math.max(40, text.clientHeight - 32) });
    fade();
    // A second tap meant for "More" must not turn the page.
    shownAt = performance.now();
  }
  const onward = (input: Input) => (e: Event) => {
    if ((e.currentTarget as HTMLElement).hasAttribute('data-held')) readOn();
    else take(input);
  };

  function bindSay(button: HTMLButtonElement) {
    const second = button.dataset.say === '1';
    const say: Input = second ? 'say2' : 'say';
    const insist: Input = second ? 'insist2' : 'insist';
    let press: { id: number; x: number; y: number } | null = null;
    let timer = 0;
    const stop = () => {
      clearTimeout(timer);
      press = null;
      button.classList.remove('is-held');
      if (cancelHold === stop) cancelHold = null;
    };
    button.addEventListener('contextmenu', (e) => e.preventDefault());
    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary || performance.now() - shownAt < GUARD_MS) return;
      cancelHold?.();
      press = { id: e.pointerId, x: e.clientX, y: e.clientY };
      cancelHold = stop;
      if (!accepts(story).includes(insist)) return;
      button.classList.add('is-held');
      timer = window.setTimeout(() => {
        stop();
        take(insist);
      }, HOLD_MS);
    });
    button.addEventListener('pointermove', (e) => {
      if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10)
        stop();
    });
    for (const type of ['pointerleave', 'pointercancel'] as const) button.addEventListener(type, stop);
    button.addEventListener('pointerup', (e) => {
      if (!press || e.pointerId !== press.id) return;
      stop();
      take(say);
    });
    // A keyboard or a screen reader sends a click with no pointer behind it.
    button.addEventListener('click', (e) => {
      if (e.detail === 0) take(e.shiftKey ? insist : say);
    });
  }

  function draw(before: Story | null, input: Input | null) {
    shownAt = performance.now();
    reachedEnd = false;
    const step = story.step;
    const part = partOf(step);
    const at = minute();
    const day = app.querySelector('#hl-day') as HTMLElement;
    day.textContent = part > 5 ? 'The holiday' : dayName(part);
    (app.querySelector('#hl-clock') as HTMLElement).textContent = at === null ? '' : clockOf(at);
    root.dataset.step = step.kind;
    page.innerHTML = `${kept ? '' : '<p class="hl-warn" role="status">This browser is not keeping your place. If you close the page, the month starts again.</p>'}${stepHtml()}`;
    const text = page.querySelector<HTMLElement>('#hl-text');
    text?.addEventListener('scroll', fade, { passive: true });
    page.querySelector('#hl-more')?.addEventListener('click', readOn);
    page.querySelector('#hl-go')?.addEventListener('click', onward('go'));
    page.querySelector('#hl-quiet')?.addEventListener('click', onward('quiet'));
    page.querySelector('#hl-word')?.addEventListener('click', () => take('say'));
    page.querySelector('#hl-stop')?.addEventListener('click', leave);
    for (const b of page.querySelectorAll<HTMLButtonElement>('.hl-say')) bindSay(b);
    page.querySelector('#hl-look')?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).hidden = true;
      const line = page.querySelector<HTMLElement>('#hl-looked');
      if (!line) return;
      line.hidden = false;
      line.tabIndex = -1;
      line.focus({ preventScroll: true });
      if (text) text.scrollTop = text.scrollHeight;
      fade();
    });
    page.querySelector('#hl-again')?.addEventListener('click', () => {
      page.querySelector('#hl-sure')?.removeAttribute('hidden');
      page.querySelector('#hl-again')?.setAttribute('hidden', '');
      page.querySelector<HTMLElement>('#hl-sure-go')?.focus();
    });
    page.querySelector('#hl-sure-no')?.addEventListener('click', () => draw(null, null));
    page.querySelector('#hl-sure-go')?.addEventListener('click', () => {
      if (keep) clear(keep);
      inputs = [];
      story = begin();
      draw(null, null);
    });
    if (text) resized?.observe(text);
    fade();
    void document.fonts?.ready.then(fade);
    if (before) text?.focus({ preventScroll: true });
    showPicture(before, input);
    options.screen(
      `halil ${step.kind === 'card' || step.kind === 'after' ? step.card.id : `${step.kind} ${part}`}`,
    );
  }

  // ---------- menu ----------

  function menu() {
    cancelHold?.();
    const el = document.createElement('div');
    el.className = 'backpage-wrap hl-menu';
    const chip = (group: string, value: string, label: string, on: boolean) =>
      `<button class="chip" data-${group}="${value}" aria-pressed="${on}">${label}</button>`;
    el.innerHTML = `<section class="backpage" role="dialog" aria-modal="true" aria-label="Game menu">
      <div class="menu-heading"><h2>Game menu</h2></div>
      <div class="menu-body">
        <p>Say one thing, or stay quiet and see what he does. A thing he does because you said so stays yours. Hold your line to insist; you can insist once a day.</p>
        <p>The line above “Your voice” says what he is doing. Read it before you speak. From a keyboard, Shift and Enter insists.</p>
        <fieldset class="hl-set"><legend>Pictures</legend>${chip('look', 'ink', 'Ink', look() === 'ink')}${chip('look', 'lamp', 'Lamp', look() === 'lamp')}${chip('look', 'off', 'Off', look() === 'off')}</fieldset>
        <fieldset class="hl-set"><legend>Sound</legend>${chip('sound', '1', 'On', pref(MUTED) !== '1')}${chip('sound', '0', 'Off', pref(MUTED) === '1')}</fieldset>
        <fieldset class="hl-set"><legend>Plain hints</legend>${chip('hints', '0', 'Off', !hints)}${chip('hints', '1', 'On', hints)}<p class="small soft">On: the game also tells you when he would do it without you.</p></fieldset>
        <button class="row" id="hl-title-page">To the title page</button>
        <p class="small soft">Your place is kept after every choice.</p>
      </div><button class="primary" id="hl-close">Resume</button></section>`;
    root.inert = true;
    app.append(el);
    const close = () => {
      el.remove();
      root.inert = false;
      app.querySelector<HTMLElement>('#hl-menu')?.focus();
    };
    const pick = (group: string, value: string) => {
      for (const b of el.querySelectorAll<HTMLElement>(`[data-${group}]`))
        b.setAttribute('aria-pressed', String(b.dataset[group] === value));
    };
    el.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const b = target.closest<HTMLElement>('button');
      if (target === el || b?.id === 'hl-close') return close();
      if (b?.id === 'hl-title-page') {
        el.remove();
        return leave();
      }
      if (b?.dataset.look) {
        setPref(LOOK, b.dataset.look);
        scene.setLook(b.dataset.look as Look);
        pick('look', b.dataset.look);
      }
      if (b?.dataset.sound) {
        setPref(MUTED, b.dataset.sound === '1' ? '0' : '1');
        scene.setSound(b.dataset.sound === '1');
        pick('sound', b.dataset.sound);
      }
      if (b?.dataset.hints) {
        hints = b.dataset.hints === '1';
        setPref(HINTS, b.dataset.hints);
        pick('hints', b.dataset.hints);
        draw(null, null);
      }
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
      if (e.key !== 'Tab') return;
      const all = [...el.querySelectorAll<HTMLElement>('button')];
      const end = e.shiftKey ? all[0] : all.at(-1);
      if (document.activeElement !== end) return;
      e.preventDefault();
      (e.shiftKey ? all.at(-1) : all[0])?.focus();
    });
    el.querySelector<HTMLElement>('#hl-close')?.focus();
  }
  app.querySelector('#hl-menu')?.addEventListener('click', menu);

  draw(null, null);
  app.querySelector<HTMLElement>('.hl-when')?.focus({ preventScroll: true });
}
