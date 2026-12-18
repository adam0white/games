/** Halil's play screen: one picture, what happens, the other voice, and whether you speak.
 * It owns the page while it is open and gives it back through `leave`. No clock: nothing here waits for time. */
import './halil.css';
import { PEOPLE_ACROSS_GAMES, telemetryToggle } from '@adam0white/lab-kit';
import { type Card, clockOf, dayName, PARTS_OF_MONTH, PHRASE } from '../campaign/halil/cards.ts';
import { eidText, eidVersion, lastLines } from '../campaign/halil/eid.ts';
import { heldBefore, heldElsewhere, leftBefore, lookBack } from '../campaign/halil/lookback.ts';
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
import { monthRun, monthScreen } from '../campaign/halil/record.ts';
import { CLINIC, canLearn, readyAlone, wouldHear, wouldYield } from '../campaign/halil/rules.ts';
import { clear, load, store } from '../campaign/halil/save.ts';
import { textOf } from '../campaign/halil/text.ts';
import { accepts, apply, begin, type Input, partOf, replay, type Story } from '../campaign/halil/view.ts';
import { showFeedback } from './feedback.ts';
import { gameMenuSections, openGamePanel } from './game-menu.ts';
import { describeChoices, esc, go, html, pencilHtml, reader, reading, wordCounter } from './halil-page.ts';
import { lab } from './lab.ts';
import { pageControls } from './page-controls.ts';
import { mountScene, type SceneHandle } from './scene/scene.ts';
import type { ActKind, Look, SceneSpec } from './scene/types.ts';
import { bindPeople, foreignHtml } from './title.ts';

const HOLD_MS = 600;
/** The first card where a plain word can never be enough. */
const FIRST_HARD = 'hl-1-door';
/** Her notebook and the last call end on their own words. Nothing is said about you under them. */
const UNREMARKED = new Set(['hl-4-table-b', 'hl-5-call']);
const LOOK = 'murmur-scene-look';
const MUTED = 'murmur-warning-muted';
const HINTS = 'murmur-halil-hints';
const TIMES = ['', 'once', 'twice', 'three times', 'four times', 'five times'];
const DAY_JUMP = [
  'The first day',
  'Three days later',
  'Eleven days later',
  'Eleven days later',
  'Four days later',
  'The next morning',
];

export interface MonthRecorder {
  key: number;
  read(): ReturnType<typeof monthRun>;
}

export interface HalilOptions {
  leave(): void;
  notice?: HTMLElement;
  /** Where the player is, for the same screen record the other story keeps. */
  screen(name: string): void;
  track(run: MonthRecorder | null): void;
}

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

export function openHalil(app: HTMLElement, options: HalilOptions) {
  const keep = storage();
  const loaded = keep ? load(keep) : { kind: 'none' as const };
  // A month this code cannot read is never written over unasked. It can be taken away as a file.
  if (loaded.kind === 'foreign') {
    app.innerHTML = `<main class="page title"><div class="page-body"><h1>Halil</h1>
      <div class="person"><div class="actions">${foreignHtml()}<button class="quiet" id="hl-title-page">To the title page</button></div></div></div></main>`;
    if (options.notice) app.querySelector('.page-body')?.prepend(options.notice);
    options.screen('halil: saved month unavailable');
    bindPeople(app, () => openHalil(app, options), keep);
    app.querySelector('#hl-title-page')?.addEventListener('click', options.leave);
    return;
  }
  let inputs: Input[] = loaded.kind === 'ok' ? [...loaded.inputs] : [];
  let story: Story = loaded.kind === 'ok' ? loaded.story : begin();
  let kept = keep !== null;
  const track = () => options.track({ key: performance.now(), read: () => monthRun(story, inputs) });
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
      <span class="hl-counter" id="hl-counter"></span><div class="top-controls"><button class="info-btn" id="hl-info" aria-label="Information">i</button><button class="menu-btn" id="hl-menu" aria-label="Game menu">≡</button></div></header>
    <div class="hl-scene" id="hl-scene"></div>
    <div class="hl-page" id="hl-page"></div>
  </main>`;
  const root = app.querySelector('.halil') as HTMLElement;
  const page = app.querySelector('#hl-page') as HTMLElement;
  if (options.notice) root.querySelector('.hl-top')?.after(options.notice);
  track();
  const scene: SceneHandle = mountScene(app.querySelector('#hl-scene') as HTMLElement, {
    look: look(),
    reducedMotion: reduced.matches,
    sound: pref(MUTED) !== '1',
  });
  const onMotion = () => scene.setReducedMotion(reduced.matches);
  reduced.addEventListener('change', onMotion);
  const read = reader(page);

  function leave() {
    clearTimeout(pictureTimer);
    cancelHold?.();
    read.stop();
    reduced.removeEventListener('change', onMotion);
    scene.destroy();
    options.track(null);
    options.leave();
  }

  function take(input: Input) {
    if (!accepts(story).includes(input)) return;
    cancelHold?.();
    const before = story;
    story = apply(story, input);
    inputs.push(input);
    if (keep) kept = store(keep, inputs);
    if (kept) lab.captureSave(monthRun(story, inputs));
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

  /** What your line would meet. Where he has already begun it says nothing that the cue does not, except the
   * first time, when it says what speaking would do. Nothing there may invite you to speak. */
  function noteFor(card: Card, ready: boolean): string {
    const { head } = story;
    if (ready && !Object.values(story.did).some((d) => d.ready))
      return 'He has started without you. If you speak now, he does it because you said so.';
    if (ready) return '';
    const next = card.part === 5 ? 'tomorrow' : 'next time';
    if (canLearn(head, card) && wouldHear(head, card)) {
      const today = 'Say it, and he does it today. Leave it to him, and he misses it today.';
      return `${today} ${askedLate() ? `He may begin by himself ${next}.` : `But ${next} he may begin by himself.`}`;
    }
    if (card.part >= 3 && card.id !== CLINIC && head.stage[card.thread] === 2 && wouldHear(head, card))
      return 'He has nearly got this by himself. Say it, and it happens today, but you will have told him again.';
    if (wouldHear(head, card)) return 'He is listening.';
    if (wouldYield(head, card) && card.id !== CLINIC && heldBefore(story, card))
      return 'He did this before because you held. It has not become easier for him. You can hold again.';
    if (wouldYield(head, card))
      return card.id === FIRST_HARD
        ? 'He will let a tap go by. Hold to insist. He gives in, but he minds. You can insist once a day.'
        : 'A plain word won’t do it. Hold your line down to insist.';
    return head.insisted && wouldYield({ ...head, insisted: false }, card)
      ? 'A plain word won’t do it, and you have insisted once today already.'
      : 'He won’t hear this today, even if you insist.';
  }

  /** You have met this choice before, so it is put in fewer words. */
  const askedLate = () =>
    Object.entries(story.did).some(([id, d]) => Number(id.split('-')[1]) >= 3 && id !== CLINIC && !d.auto);

  function cardHtml(card: Card): string {
    const t = textOf(card.id);
    const { head } = story;
    const ready = readyAlone(head, card);
    const canSpeak = head.words > 0 && head.stage[card.thread] < 3;
    const cue = `<p class="hl-cue" data-cue="${ready ? 'ready' : 'waiting'}">${esc(ready ? t.ready : t.waiting)}${hints && ready ? ' <span class="hl-plain">He would do this without you.</span>' : ''}${canSpeak ? ' <span class="label">Your voice ↓</span>' : ''}</p>`;
    const words = reading(html(t.scene(story)) + pencilHtml(t.pencil(story)));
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
    return `${words}<div class="hl-act">${cue}
      ${says}<p class="hl-note" id="hl-note"${note ? '' : ' hidden'}>${note}</p>
      <button class="quiet" id="hl-quiet">${canLearn(head, card) ? 'Leave it to him' : 'Stay quiet'}</button></div>`;
  }

  /** A page where nothing is asked: what he did, or did not do, while you said nothing. */
  function ownHtml(cards: readonly Card[]): string {
    const parts = cards.map((card) => {
      const t = textOf(card.id);
      const d = story.did[card.id];
      if (!d) return '';
      const alone = d.outcome === 'alone';
      const raw = t.brief
        ? (alone ? t.brief.alone : t.brief.undone)(story)
        : [...t.scene(story), ...(alone ? (t.alone ?? ((s) => t.said(s, 0))) : t.undone)(story)];
      const day = leftBefore(story, card);
      const came = day
        ? `<p class="hl-came">You left this to him on ${day}. Today he began by himself.</p>`
        : '';
      const remark = story.firstAlone === card.id ? pencilHtml('Nobody told him to do that.') : '';
      return `<section class="hl-own-part">${html(raw)}${came}${remark}</section>`;
    });
    const spent = cards.some((card) => !story.did[card.id]?.ready);
    const own = cards.some((card) => story.did[card.id]?.ready);
    const line = own
      ? spent
        ? 'You have said all you can today. Some of it he does without you.'
        : 'He did not need you for this.'
      : 'You have said all you can today.';
    return `${reading(parts.join(''))}<div class="hl-act">${cards.some((card) => UNREMARKED.has(card.id)) ? '' : `<p class="hl-own">${line}</p>`}${go('Go on')}</div>`;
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
          ? `<p class="hl-you hl-you--quiet">${d.left ? 'You leave it to him.' : 'You stay quiet.'}</p>`
          : ''
        : `<p class="hl-you"><span class="hl-who">You${d.move === 'insist' ? ', insisting' : ''}</span> ${esc(t.yours[d.wording] ?? t.yours[0])}</p>`;
    // Once: he had begun, and you spoke over it.
    const over = Object.entries(story.did).find(([, o]) => o.ready && o.move !== 'quiet');
    const taken =
      over?.[0] === card.id ? '<p>He was about to. Now he is doing it because he was told.</p>' : '';
    const price =
      d.outcome === 'insisted' && card.id !== CLINIC && !heldElsewhere(story, card)
        ? '<p class="hl-price">He did it because you would not let go. He trusts you a little less, and it does not become a habit.</p>'
        : '';
    const learned = d.left
      ? `<p class="hl-came">Later he thinks of it himself. It is too late for today. ${card.part === 5 ? 'Tomorrow' : 'Next time'} he may not wait for you.</p>`
      : '';
    const remark = story.firstAlone === card.id ? pencilHtml('Nobody told him to do that.') : '';
    const closer =
      d.outcome === 'alone' && t.look
        ? `<button class="hl-look" id="hl-look">Look closer: ${esc(t.look.name)}</button><p class="hl-looked" id="hl-looked" hidden>${esc(t.look.text)}</p>`
        : '';
    return `${reading(you + taken + html(raw) + price + learned + remark + closer)}<div class="hl-act">${go('Go on')}</div>`;
  }

  /** Whether the card just played could have gone another way. */
  function hadChoice(): boolean {
    return accepts(replay(inputs.slice(0, -1))).length > 1;
  }

  function wordsToday(part: number): string {
    const n = TIMES[PARTS_OF_MONTH[part - 1]?.words ?? 0];
    if (part === 1)
      return `You are a voice in Halil’s head. The other one is in pencil. Speak or stay quiet and see what he does. You can speak ${n} today.`;
    if (part > 5) return 'A new day. You can speak once today.';
    const progress = Object.values(story.head.stage).some((stage) => stage === 3)
      ? ' He can do more on his own now.'
      : '';
    return `A new day. You can speak ${n} today.${progress}`;
  }

  function firstNightWithWords(part: number): boolean {
    return (
      story.head.words > 0 &&
      PARTS_OF_MONTH.slice(0, part - 1).every(
        ({ part: day, words }) =>
          Object.entries(story.did).filter(([id, did]) => id.startsWith(`hl-${day}-`) && did.move !== 'quiet')
            .length === words,
      )
    );
  }

  function stepHtml(): string {
    const step = story.step;
    switch (step.kind) {
      case 'open':
      case 'eid-open': {
        const part = partOf(step);
        const day = PARTS_OF_MONTH[part - 1];
        return `${reading(`<h2 class="hl-title">${DAY_JUMP[part - 1]}</h2><p class="soft">${day?.weekday ?? ''}</p>${html(opening(story, part))}<p class="hl-count">${wordsToday(part)}</p>`)}<div class="hl-act">${go('Begin the day')}</div>`;
      }
      case 'card':
        return cardHtml(step.card);
      case 'after':
        return afterHtml(step.card);
      case 'own':
        return ownHtml(step.cards);
      case 'evening': {
        return `${reading(`<h2 class="hl-title">Night</h2><p class="hl-night">“${esc(evening(story, step.part))}”</p>${firstNightWithWords(step.part) ? '<p class="hl-count">Any words you have left are gone when the day ends.</p>' : ''}`)}<div class="hl-act">${go('Go on')}<button class="quiet" id="hl-stop">Stop here</button></div>`;
      }
      case 'eid-ask':
        return `${reading(html(eidText(step.thread).lead(story)))}<div class="hl-act">
          <button id="hl-word" class="hl-say">${esc(PHRASE[step.thread])}</button><button class="quiet" id="hl-quiet">Stay quiet</button></div>`;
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
        return `${reading(`${html(lastLines(story))}${lookBack(story)}`)}<div class="hl-act"><button id="hl-stop">To the title page</button><button class="quiet" id="hl-again">Another month</button>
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
      case 'own':
        return picture(afterPicture(story, step.cards.at(-1) as Card).spec);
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
    if (step.kind === 'own') return step.cards[0]?.minute ?? null;
    if (step.kind === 'eid' || step.kind === 'eid-ask') return step.minute;
    return null;
  }

  function bindSay(button: HTMLButtonElement, ready: () => boolean) {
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
      if (e.button !== 0 || !e.isPrimary || !ready()) return;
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
      if (e.detail === 0 && ready()) take(e.shiftKey ? insist : say);
    });
  }

  function draw(before: Story | null, input: Input | null) {
    const controls = pageControls();
    const step = story.step;
    const part = partOf(step);
    const at = minute();
    const day = app.querySelector('#hl-day') as HTMLElement;
    day.textContent = dayName(part);
    const words = part < 6 ? story.head.words : Number(!story.eidWordUsed);
    wordCounter(
      app.querySelector('#hl-counter') as HTMLElement,
      step.kind === 'last' ? 0 : words,
      step.kind === 'last' ? '' : words === 0 ? 'No words left today' : `You can speak ${TIMES[words]} today`,
    );
    (app.querySelector('#hl-clock') as HTMLElement).textContent = at === null ? '' : clockOf(at);
    root.dataset.step = step.kind;
    page.innerHTML = `${kept ? '' : '<p class="hl-warn" role="status">This browser is not keeping your place. If you close the page, the month starts again.</p>'}${stepHtml()}`;
    const text = page.querySelector<HTMLElement>('#hl-text');
    read.watch();
    if (step.kind === 'card' || step.kind === 'eid-ask') describeChoices(page);
    const bind = (selector: string, act: () => void) =>
      controls.bind(page.querySelector<HTMLButtonElement>(selector), act);
    const onward = (input: Input) => {
      if (!read.revealMore()) take(input);
    };
    bind('#hl-go', () => onward('go'));
    const quiet = page.querySelector<HTMLButtonElement>('#hl-quiet');
    controls.bind(quiet, () => {
      if (quiet?.classList.contains('primary')) onward('quiet');
      else take('quiet');
    });
    bind('#hl-word', () => take('say'));
    bind('#hl-stop', () => {
      if (step.kind !== 'last' || !read.revealMore()) leave();
    });
    for (const b of page.querySelectorAll<HTMLButtonElement>('[data-say]')) bindSay(b, controls.ready);
    page.querySelector('#hl-look')?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).hidden = true;
      const line = page.querySelector<HTMLElement>('#hl-looked');
      if (!line) return;
      line.hidden = false;
      line.tabIndex = -1;
      line.focus({ preventScroll: true });
      if (text) text.scrollTop = text.scrollHeight;
      read.fade();
    });
    bind('#hl-again', () => {
      page.querySelector('#hl-sure')?.removeAttribute('hidden');
      page.querySelector('#hl-again')?.setAttribute('hidden', '');
      page.querySelector<HTMLElement>('#hl-sure-go')?.focus();
    });
    bind('#hl-sure-no', () => draw(null, null));
    bind('#hl-sure-go', () => {
      if (keep) clear(keep);
      inputs = [];
      story = begin();
      kept = keep !== null;
      track();
      draw(null, null);
    });
    if (before) text?.focus({ preventScroll: true });
    showPicture(before, input);
    options.screen(monthScreen(step));
  }

  // ---------- menu ----------

  const infoButton = root.querySelector<HTMLButtonElement>('#hl-info') as HTMLButtonElement;
  const menuButton = root.querySelector<HTMLButtonElement>('#hl-menu') as HTMLButtonElement;

  function information(opener = infoButton) {
    cancelHold?.();
    openGamePanel(
      root,
      opener,
      'info-wrap',
      `<section class="info-panel" role="dialog" aria-modal="true" aria-label="Information">
        <button class="overlay-close" data-close aria-label="Close information">×</button>
        <h2>How to play</h2>
        <p>You are a voice in Halil’s head. The pencil writing is the other voice.</p>
        <p>Tap a choice to speak, or stay quiet and see what he does. A thing he does because you said so stays yours.</p>
        <p>Hold your choice to insist. You can insist once a day. On a keyboard, use Shift and Enter.</p>
        <p>Read what he is doing before you speak. The marks at the top show how many times you can still speak today.</p>
      </section>`,
    );
  }

  function menu() {
    cancelHold?.();
    options.screen('halil: menu');
    const hadHints = hints;
    const at = minute();
    const when = `${dayName(partOf(story.step))}${at === null ? '' : ` ${clockOf(at)}`}`;
    let muted = pref(MUTED) === '1';
    const { el, close } = openGamePanel(
      root,
      menuButton,
      'backpage-wrap',
      `<section class="backpage" role="dialog" aria-modal="true" aria-label="Game menu">
        <div class="menu-heading"><h2>Game menu · ${esc(when)}</h2><button data-close aria-label="Close game menu">×</button></div>
        <div class="menu-body">${gameMenuSections({
          pictures: `<fieldset class="menu-speed" aria-label="Pictures">${(['ink', 'lamp', 'off'] as const).map((value) => `<button class="chip" data-look="${value}" aria-pressed="${look() === value}">${value.charAt(0).toUpperCase() + value.slice(1)}</button>`).join('')}</fieldset>`,
          sound: `<button class="chip" id="hl-sound" aria-pressed="${muted}">Mute game sounds</button>`,
          guide: `<button class="chip" id="hl-guide">How to play</button> <button class="chip" id="hl-hints" aria-pressed="${hints}" aria-describedby="hl-hint-note">Plain hints</button><p id="hl-hint-note" class="soft">Tells you when he would do it without you.</p>`,
          feedback: '<button class="row" id="hl-feedback">Feedback</button>',
          title: '<button class="row" id="hl-title-page">To the title page</button>',
          games: '<a class="row" href="/?who=story">All games</a>',
          tools: `<a class="row" target="_blank" rel="noopener noreferrer" href="https://human.adamwhite.work/lab/people/">${esc(PEOPLE_ACROSS_GAMES)}</a>
          <div class="menu-footer"><a class="row" target="_blank" rel="noopener noreferrer" href="https://pocketpicnic.party/about/#privacy">Lab privacy</a><div id="menu-recording"></div></div>`,
        })}</div>
        <button class="primary" id="hl-close">Resume</button>
      </section>`,
      () => {
        if (hints !== hadHints) draw(null, null);
        else options.screen(monthScreen(story.step));
      },
    );
    el.querySelector('#menu-recording')?.append(telemetryToggle(lab));
    el.querySelector('#hl-close')?.addEventListener('click', close);
    el.querySelector('#hl-title-page')?.addEventListener('click', () => {
      close();
      leave();
    });
    el.querySelector('#hl-guide')?.addEventListener('click', () => {
      close();
      information(menuButton);
    });
    el.querySelector('#hl-feedback')?.addEventListener('click', () => {
      close();
      showFeedback({
        app,
        lab,
        getRun: () => monthRun(story, inputs),
        runPeriod: 'month',
        feedbackChoices: true,
        close: menu,
      });
    });
    el.querySelector('#hl-sound')?.addEventListener('click', (event) => {
      muted = !muted;
      setPref(MUTED, muted ? '1' : '0');
      scene.setSound(!muted);
      (event.currentTarget as HTMLElement).setAttribute('aria-pressed', String(muted));
    });
    el.querySelector('#hl-hints')?.addEventListener('click', (event) => {
      hints = !hints;
      setPref(HINTS, hints ? '1' : '0');
      (event.currentTarget as HTMLElement).setAttribute('aria-pressed', String(hints));
    });
    const pictures = el.querySelectorAll<HTMLButtonElement>('[data-look]');
    for (const button of pictures)
      button.addEventListener('click', () => {
        const next = button.dataset.look as Look;
        setPref(LOOK, next);
        scene.setLook(next);
        for (const item of pictures) item.setAttribute('aria-pressed', String(item === button));
      });
  }
  infoButton.addEventListener('click', () => information());
  menuButton.addEventListener('click', menu);

  draw(null, null);
  app.querySelector<HTMLElement>('.hl-when')?.focus({ preventScroll: true });
}
