import { canonicalPersona } from '@adam0white/lab-client';
import { assertCastMetadata } from '../sim/cast-authority.ts';
import {
  hasWillingness,
  isHf4Edition,
  isOutcomesEdition,
  requireCurrentEdition,
  requireCurrentNativePackage,
  START_FRESH,
  trustBand,
} from '../sim/edition.ts';
/**
 * The Two Voices UI: plain DOM over the pure sim. The UI reads state and queues inputs; it never changes the sim
 * directly. Real time drives sim minutes, continuously: fast between cards (dead time skipped quickly), strongly
 * slowed while a card is open (never a hard pause), then a short readable beat after each answer.
 */

import { PEOPLE_ACROSS_GAMES, telemetryNotice, telemetryToggle } from '@adam0white/lab-kit';
import { castIntroduction } from '../sim/canonical-cast.ts';
import { PULL, YOU } from '../sim/dilan-content.ts';
import { playedFirstWeek } from '../sim/firstweek.ts';
import {
  anotherWeek,
  type CardView,
  canAnotherWeek,
  cardView,
  clock,
  cloneState,
  ctxOf,
  DAY_NAMES,
  fingerprint,
  GAME_VERSION,
  insistCarries,
  isEdition,
  LEGACY_VERSION,
  NEXT_VERSION,
  newGame,
  nextCardAt,
  OUTCOMES_VERSION,
  queueInput,
  replay,
  restoreState,
  runToCard,
  step,
  trustOf,
  weekdayOf,
  weekOf,
} from '../sim/game.ts';
import { departureReleaseDescription } from '../sim/one-cast.ts';
import { weekStanding } from '../sim/standing.ts';
import type {
  Answer,
  Final,
  GameState,
  GameStateSnapshot,
  Input,
  LogLine,
  NewInput,
  Page,
} from '../sim/types.ts';
import { freshCanonicalWeek, rebuildSnapshot } from './cast-chapter.ts';
import { castNotices } from './cast-notices.ts';
import { gateContinuity, installContinuity, invalidateContinuity } from './continuity.ts';
import { required } from './dom.ts';
import { showFeedback } from './feedback.ts';
import { openHalil } from './halil.ts';
import { HALIL_ANNOUNCED } from './halil-announced.ts';
import { doneLine, journalLines, journalMinute, liveRecords, type MomentRecord } from './journal.ts';
import { lab } from './lab.ts';
import { assertNotebookState, compactNotebook, expandNotebook, savedLocation } from './notebook.ts';
import {
  checkpoint,
  continuityMessage,
  initOneCast,
  recordingState,
  releaseAndCheckpoint,
  validateRun,
} from './one-cast.ts';
import {
  answerThoughts,
  answerVoice,
  attributedWords,
  cardThought,
  conversationWords,
  finalInputWords,
  finalNoteLabel,
  intentionWords,
  quotedWords,
  scenePreview,
  sceneWords,
  sentenceWords,
  trustChangeWords,
  trustShiftWords,
  willingnessWords,
  yourVoiceWords,
} from './presentation.ts';
import {
  anotherWeekSuggestions,
  dayRecap,
  type RecapEvent,
  recapEvents,
  recapLabel,
  recapThreads,
} from './recap.ts';
import { otherChoiceWords, replyWords } from './reply.ts';
import { actForAnswer, type Look, mountScene, type SceneHandle, sceneForMoment } from './scene/scene.ts';
import { notebookTally } from './tally.ts';
import { bindPeople, PREMISE, peopleHtml, titleScene } from './title.ts';

declare const __HUMAN_FRAMEWORK_VERSION__: string;

let diagnosticError = '';

const SAVE = 'murmur-save-v1';
/** Real seconds an open card lasts (its whole window). */
const CARD_SECONDS = 64;
/** Real seconds after an answer when the clock runs slowly, so her words can be read. */
const READ_SECONDS = 3;
/** Between cards: the remaining gap shrinks with this time constant (s), never slower than GAP_FLOOR min/s. */
const GAP_TAU = 1.8;
const GAP_FLOOR = 15;
const STEADY_MINUTES_PER_SECOND = 50;
/** How long the day's last answer stays before the evening page turns (ms). */
const TURN_MS = 3000;
const HOLD_MS = 600;
const CHOICE_GUARD_MS = 350;

interface Save {
  format?: 'murmur-save/2';
  version?: string;
  seed: number;
  inputs: Input[];
  state?: GameStateSnapshot;
  /** Fraction of the next simulation minute already shown; never changes HF state. */
  clockFraction?: number;
}

const notice = telemetryNotice();
// Use the game's palette and text sizing for the shared notice.
for (const property of ['font', 'color', 'background', 'border', 'padding']) {
  notice?.style.removeProperty(property);
}

const app = document.getElementById('app') as HTMLElement;
let s: GameState | null = null;
let loadGeneration = 0;
let finishStartup: () => void = () => {};
const startupReady = new Promise<void>((resolve) => {
  finishStartup = resolve;
});
let fast = false;
let pacing: 'automatic' | 'slow' | 'steady' | 'fast' = 'automatic';
// Preferences must not stop startup when the browser blocks site storage; play continues and saving reports its own failure.
function readPref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writePref(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
const SCENE_LOOK = 'murmur-scene-look';
const NO_TIMER = 'murmur-no-timer';
function sceneLook(): Look {
  const look = readPref(SCENE_LOOK);
  return look === 'lamp' || look === 'off' ? look : 'ink';
}
let tutorial: 'choice' | 'result' | 'off' = 'off';
let muted = readPref('murmur-warning-muted') === '1';
let noTimer = readPref(NO_TIMER) === '1';
let sound: AudioContext | null = null;
let warnedCard = '';
// Create or resume audio only after a real user gesture, as browsers require.
function prepareSound() {
  if (!muted) {
    sound ??= new AudioContext();
    if (sound.state === 'suspended') void sound.resume();
  }
}
document.addEventListener('pointerdown', prepareSound, { passive: true });
document.addEventListener('keydown', prepareSound);
let renderedCard = '';
let cardVisibleAt: number | null = null;
let guardedChoices: HTMLButtonElement[] = [];
let heldChoice: { at: number; finish: () => void; cancel: () => void } | null = null;
let pressGeneration = 0;
let screen: 'title' | 'day' | 'evening' | 'end' = 'title';
let feedbackOpen = false;
// Presentation preference only; never saved or passed to the simulation.
let raf = 0;
let last = 0;
let carry = 0;
let answeredAt = -1e9;
let turnAt = 0;
let view: { key: string; v: CardView } | null = null;
let scene: SceneHandle | null = null;
let cardSizeObserver: ResizeObserver | undefined;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
reducedMotion.addEventListener('change', (event) => scene?.setReducedMotion(event.matches));
let drawn = { log: '', sheet: '' };
let menuPausedAt: number | null = null;
let clockHolds = 0;
let waitingToResume = false;
let activePanel: { kind: 'info' | 'menu' | 'external'; close: () => void } | null = null;
const journalMarkup = new WeakMap<HTMLElement, string>();
let history: { state: GameState; minute: number; applied: number; records: MomentRecord[] } | null = null;
let toast = '';
let failureRetry: (() => void) | null = null;
const failedAdmissions = new WeakSet<GameState>();

const cardKey = (card?: GameState['card']) => (card ? `${card.moment}@${card.openedAt}` : '');

function recordFailure(error: unknown, message: string, retry: () => void) {
  console.warn('Two Voices could not complete the action.', error);
  diagnosticError = error instanceof Error ? error.message : String(error);
  toast = message;
  failureRetry = retry;
}

function tryAdvance(advance: (state: GameState) => void): boolean {
  const current = s;
  if (!current) return false;
  try {
    advance(current);
    if (failedAdmissions.delete(current)) document.getElementById('admission-error')?.remove();
    return true;
  } catch (error) {
    failedAdmissions.add(current);
    diagnosticError = error instanceof Error ? error.message : String(error);
    console.warn('Two Voices could not advance the day.', error);
    if (!document.getElementById('admission-error')) {
      const alert = document.createElement('p');
      alert.id = 'admission-error';
      alert.className = 'start-error';
      alert.setAttribute('role', 'alert');
      alert.textContent = 'This step could not finish. Try again or reload to resume your saved notebook.';
      const anchor = app.querySelector('.state-strip, .page-body');
      anchor?.after(alert);
    }
    drawStatus();
    return false;
  }
}
let wake: { release(): Promise<void> } | null = null;

// Gate is installed before automatic telemetry obtains a run.
lab.setPersonaRecording('initializing-history');
installContinuity(
  () => recordingState(s),
  () => checkpoint(s, writeSave),
);

// ---------- save ----------

async function readSave(raw: string | null): Promise<Save | null> {
  try {
    const parsed = raw === null ? null : JSON.parse(raw);
    if (parsed?.host?.version) requireCurrentEdition(parsed.host.version);
    if (parsed?.version) requireCurrentEdition(parsed.version);
    let sv: Save | null = parsed;
    if (parsed?.format === 'murmur-notebook/1') sv = (await expandNotebook(parsed)) as unknown as Save;
    if (parsed?.format === 'murmur-replay-save/1') {
      requireCurrentNativePackage({ engine: parsed.hfEngine });
      const host = parsed.host as Omit<GameStateSnapshot, 'hf'>;
      assertCastMetadata(host);
      const state = rebuildSnapshot(host),
        { hf, ...rebuiltHost } = state;
      if (canonicalPersona(hf.run.engine) !== canonicalPersona(parsed.hfEngine)) throw Error(START_FRESH);
      if (hf.run.hashes.full !== parsed.hfHash || canonicalPersona(rebuiltHost) !== canonicalPersona(host))
        throw new Error('The saved input checkpoint does not reconstruct exactly.');
      sv = {
        format: 'murmur-save/2',
        version: host.version,
        seed: host.seed,
        inputs: host.inputs,
        state,
        clockFraction: parsed.clockFraction,
      };
    }
    if (sv && 'format' in sv && sv.format !== 'murmur-save/2') throw Error('Unsupported save format.');
    if (
      sv?.format &&
      (!sv.state ||
        sv.version !== sv.state.version ||
        sv.seed !== sv.state.seed ||
        JSON.stringify(sv.inputs) !== JSON.stringify(sv.state.inputs))
    )
      throw Error('Malformed saved notebook.');
    if (!sv) return null;
    if (
      sv.clockFraction !== undefined &&
      (!Number.isFinite(sv.clockFraction) || sv.clockFraction < 0 || sv.clockFraction >= 1)
    )
      throw Error('Malformed saved clock boundary.');
    if (sv.state) assertNotebookState(sv.state);
    if (!Number.isSafeInteger(sv.seed) || !Array.isArray(sv.inputs) || (sv.version && !isEdition(sv.version)))
      throw Error('Unknown or malformed saved edition.');
    return sv;
  } catch (error) {
    toast =
      error instanceof Error && error.message === START_FRESH
        ? START_FRESH
        : 'This saved notebook could not be read. It remains in this browser.';
    return null;
  }
}
let saveGeneration = 0;
let latestSave: Promise<void> = Promise.resolve();
let saveAuthority: string | null = null;
let compactedFrom: string | null = null;
let saveWarning = '';

function drawSaveWarning() {
  const current = document.getElementById('save-warning');
  if (!saveWarning) {
    current?.remove();
    return;
  }
  const page = app.querySelector('.day, .page');
  if (!page || current) return;
  const alert = document.createElement('div');
  alert.className = 'toast';
  alert.id = 'save-warning';
  alert.setAttribute('role', 'alert');
  alert.textContent = saveWarning;
  page.prepend(alert);
}

/** Replace only the checkpoint this tab loaded, saved, or was given permission to replace. */
function storeSave(value: unknown) {
  if (localStorage.getItem(SAVE) !== saveAuthority)
    throw new Error('The saved notebook changed in another tab.');
  const raw = JSON.stringify(value);
  localStorage.setItem(SAVE, raw);
  saveAuthority = raw;
  compactedFrom = null;
}

function adoptSaveAuthority(raw: string | null) {
  // This tab can finish packing the same checkpoint while the title or confirmation is open.
  if (raw !== null && raw === compactedFrom) return;
  saveAuthority = raw;
  compactedFrom = null;
}

function writeSave() {
  if (!s || failedAdmissions.has(s)) return;
  const generation = ++saveGeneration;
  try {
    assertCastMetadata(s);
    const state = cloneState(s);
    const clockFraction = s.phase === 'day' ? carry % 1 : 0;
    const payload = {
      format: 'murmur-save/2',
      version: s.version,
      seed: s.seed,
      inputs: state.inputs,
      state,
      clockFraction,
    };
    if ('hf' in state) {
      // This explicit intermediate format reconstructs every HF value, including the archive hash.
      // It is written synchronously so a reload during compression cannot lose the last input.
      const { hf, ...host } = state;
      storeSave({
        format: 'murmur-replay-save/1',
        hfEngine: hf.run.engine,
        host,
        hfHash: hf.run.hashes.full,
        clockFraction,
      });
      latestSave = compactNotebook(payload)
        .then((compact) => {
          if (generation === saveGeneration) {
            const intermediate = saveAuthority;
            storeSave(compact);
            compactedFrom = intermediate;
            lab.captureSave(compact);
          }
        })
        .catch((error) => {
          if (generation === saveGeneration)
            diagnosticError = `Full archive compression: ${String(error)}. The exact input checkpoint remains saved.`;
        });
    } else {
      storeSave(payload);
      lab.captureSave(payload);
    }
    saveWarning = '';
  } catch (error) {
    diagnosticError = `Could not save this input: ${String(error)}`;
    saveWarning = 'This choice could not be saved. Download this run before closing the page.';
  }
  drawSaveWarning();
}

// ---------- helpers ----------

const esc = (x: string) =>
  x.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** Trust as a 0..1 position on the page (never shown as a number). */
const pos = (t: number) => clamp((t - 0.25) / 0.5, 0, 1);
/** The pull's pencil: its hand grows with her trust in it. */
const pencilStyle = (t: number, growth = 16) =>
  `font-size:${(18 + pos(t) * growth).toFixed(1)}px;--other-voice-angle:${(-1.2 - pos(t) * 1.6).toFixed(2)}deg`;
/** A hand-drawn stroke: jittered points between two ends, deterministic per key. */
function wob(x1: number, y1: number, x2: number, y2: number, key: number, amp = 1.2): string {
  let d = `M${x1.toFixed(1)} ${y1.toFixed(1)}`;
  const n = 4;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const j = i === n ? 0 : Math.sin(key * 12.9898 + i * 78.233) * amp;
    d += ` L${(x1 + (x2 - x1) * t + j * 0.5).toFixed(1)} ${(y1 + (y2 - y1) * t + j).toFixed(1)}`;
  }
  return d;
}
/** Tally marks in pencil: one to three strokes. */
function tally(marks: number, key: number): string {
  const w = 8 + marks * 7;
  let p = '';
  for (let i = 0; i < marks; i++) {
    const x = 3 + i * 7;
    p += `<path d="${wob(x, 5, x, 17, key + i, 0.35)}"/>`;
  }
  return `<svg class="tally" viewBox="0 0 ${w} 20" width="${w}" height="20" aria-hidden="true">${p}</svg><span class="sr-only">${marks} intention ${marks === 1 ? 'mark' : 'marks'}. </span>`;
}
const tick = (key: number) =>
  `<svg class="tick" viewBox="0 0 18 16" width="18" height="16" aria-hidden="true"><path d="M2 9 L7 13 L16 2" transform="rotate(${(Math.sin(key) * 4).toFixed(1)} 9 8)"/></svg>`;
const rule = (key: number) =>
  `<svg class="rule" viewBox="0 0 300 6" preserveAspectRatio="none" aria-hidden="true"><path d="${wob(2, 3, 298, 3, key, 1)}"/></svg>`;
const header = (_menu = true, when = false) =>
  `<header class="top"><span class="when">${when || screen !== 'title' ? `<span class="dayname notebook-text"><span id="dayname" class="long">${s ? DAY_NAMES[s.day] : ''}</span><span id="dayshort" class="short">${s ? DAY_NAMES[s.day]?.slice(0, 3) : ''}</span></span> <span class="clock" id="clock">${s ? (screen === 'evening' ? '· in bed' : screen === 'end' ? '· week is done' : clock(s.minute)) : ''}</span><span class="week-label" id="week-label" ${!s || weekOf(s.day) < 2 ? 'hidden' : ''}> · ${s && weekOf(s.day) === 3 ? 'third' : 'second'} week</span>` : ''}</span><div class="top-controls"><button class="info-btn" id="info" aria-label="Information">i</button><button class="menu-btn" id="menu" aria-label="Game menu">≡</button></div></header>${when ? `<div class="state-strip"><div class="state-time"><span id="state-words" role="status"></span><svg class="timer" viewBox="0 0 300 6" preserveAspectRatio="none" aria-hidden="true" hidden><path id="timer" pathLength="100" d="${wob(2, 3, 298, 3, 1, 1)}"/></svg></div><button class="quiet" id="resume-day" hidden>Resume day</button><div id="next-choice-slot"></div></div>` : ''}`;
const credit = () =>
  `<p class="credit soft small">Dilan is a person from the <a data-leave target="_blank" rel="noopener noreferrer" href="https://human.adamwhite.work/">Human Framework ${__HUMAN_FRAMEWORK_VERSION__}</a>.</p>`;

function holdClock() {
  heldChoice?.cancel();
  pressGeneration++;
  clockHolds++;
  if (menuPausedAt === null) menuPausedAt = performance.now();
  drawStatus();
}
function resumeClock() {
  clockHolds = Math.max(0, clockHolds - 1);
  if (clockHolds) return;
  const now = performance.now();
  const paused = now - (menuPausedAt ?? now);
  answeredAt += paused;
  if (cardVisibleAt !== null && guardedChoices.length) cardVisibleAt += paused;
  if (turnAt) turnAt += paused;
  last = now;
  menuPausedAt = null;
  drawStatus();
}
function bindHeader() {
  const toggle = (kind: 'info' | 'menu', open: () => void) => {
    const previous = activePanel;
    previous?.close();
    if (previous?.kind === kind || activePanel?.kind === kind) return;
    activePanel?.close();
    open();
  };
  document.getElementById('menu')?.addEventListener('click', () => toggle('menu', backPage));
  document.getElementById('info')?.addEventListener('click', () => toggle('info', infoPage));
}
function overlay(markup: string, className: string, onClose?: () => void) {
  holdClock();
  const previous = document.activeElement as HTMLElement | null;
  const background = [...app.children] as HTMLElement[];
  const inert = background.map((node) => node.inert);
  const dayChildren = background.flatMap((node) =>
    node.matches('.day') ? ([...node.children] as HTMLElement[]) : [],
  );
  const childInert = dayChildren.map((node) => node.inert);
  const el = document.createElement('div');
  el.className = className;
  el.innerHTML = markup;
  for (const node of background) {
    if (!node.matches('.top')) node.inert = true;
    // The day contains its header; leave the header available while holding the rest.
    if (node.matches('.day')) {
      node.inert = false;
      for (const child of node.children) if (!child.matches('.top')) (child as HTMLElement).inert = true;
    }
  }
  app.append(el);
  const close = () => {
    if (!el.isConnected) return;
    el.remove();
    background.forEach((node, i) => {
      node.inert = inert[i] ?? false;
    });
    dayChildren.forEach((node, index) => {
      node.inert = childInert[index] ?? false;
    });
    resumeClock();
    previous?.focus();
    onClose?.();
  };
  el.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    }
    if (event.key !== 'Tab') return;
    const controls = [
      ...el.querySelectorAll<HTMLElement>('button:not(:disabled), a, input, textarea, summary'),
    ].filter((node) => node.getClientRects().length);
    const first = controls[0],
      last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  });
  el.addEventListener('click', (event) => {
    if (event.target === el) close();
  });
  el.querySelector<HTMLElement>('[data-close]')?.addEventListener('click', close);
  el.querySelector<HTMLElement>('button, textarea')?.focus();
  return { el, close };
}
// Keep a way back in this tab when a link leads to a different site.
app.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-leave]');
  if (!link) return;
  event.preventDefault();
  const previous = activePanel;
  const label = link.textContent?.trim() ?? '';
  const back =
    previous?.kind === 'menu'
      ? 'Back to the menu'
      : link.closest('.feedback')
        ? 'Back to Feedback'
        : 'Back to the game';
  const panel = overlay(
    `<section class="other-ways" role="dialog" aria-modal="true" aria-label="${esc(label)}">
      <button data-close>${back}</button><h2>${esc(label)}</h2>
      <a href="${esc(link.href)}" target="_blank" rel="noopener noreferrer">Open ${esc(label)} in a new tab</a>
    </section>`,
    'backpage-wrap external-wrap',
    () => {
      if (activePanel?.close === panel.close) activePanel = previous;
    },
  );
  activePanel = { kind: 'external', close: panel.close };
});

function infoPage() {
  const content =
    screen === 'title'
      ? '<h2>Dilan</h2><p>Dilan is thirty-three. She delivers parcels from a courier depot in Istanbul.</p><p>There are two voices in her head. One is yours. The other got there first.</p>'
      : screen === 'day'
        ? [
            '<h2>The two voices</h2>',
            '<p>Tap a choice to suggest it. Press and hold a choice to insist. Insisting can cost her trust, and she can still say no.</p>',
            hasWillingness(s?.version)
              ? '<p>You can insist twice a day. After that, holding counts as a tap.</p>'
              : '<p>When her trust is low, she hears a hold as a weaker suggestion.</p>',
            hasWillingness(s?.version)
              ? '<p>When she has learned some of your words, you can whisper them on a choice they fit. A whisper is a little stronger than a tap. Each one works once a day.</p>'
              : '',
            '<p>Choose “Say nothing” to let her decide without your advice. The pencil handwriting shows the other voice.</p>',
            '<p>Under “Your voice”, the first line shows how much she trusts you. The words below each choice show how she feels about it.</p>',
            '<p>“She is willing.” A tap should be enough.</p>',
            '<p>“Not for a tap. Hold to insist.” A tap will not change her mind. Holding could.</p>',
            '<p>“She is against it today.” She is unlikely to follow that suggestion.</p>',
            '<p>If time runs out, she chooses for herself. Select “No timer” in the Game menu to keep a choice open until you answer.</p>',
            '<p>Time passes faster between choices. Next choice moves the clock to her next choice. It never skips one. After the last choice, End the day opens her evening page.</p>',
            '<p>Pace in the Game menu changes the time between choices. The clock pauses in the menu and on this page.</p>',
            '<p class="desktop-only">Press Shift+Enter to insist on the selected choice.</p>',
          ].join('')
        : screen === 'evening'
          ? '<h2>Her page</h2><p>A tick marks something she followed through on today. A crossed-out line marks something she missed.</p><p>More marks mean a stronger intention.</p><p>“Words she is starting to use” lists phrases she is learning. Larger words are phrases she has practised more.</p>'
          : '<h2>Saturday</h2><p>These lines compare how much she trusted each voice on Monday evening and Saturday.</p><p>The tally counts your suggestions, times you insisted, and times you chose to say nothing.</p><p>Another week continues with the same Dilan.</p>';
  const panel = overlay(
    `<section class="info-panel" role="dialog" aria-modal="true" aria-label="Information"><button class="overlay-close" data-close aria-label="Close information">×</button>${content}</section>`,
    'info-wrap',
    () => {
      if (activePanel?.close === panel.close) activePanel = null;
    },
  );
  activePanel = { kind: 'info', close: panel.close };
}
function feedback(returnToMenu = false) {
  if (feedbackOpen) return;
  feedbackOpen = true;
  holdClock();
  showFeedback({
    app,
    lab,
    getRun: compactRun,
    feedbackChoices: true,
    close: () => {
      feedbackOpen = false;
      resumeClock();
      if (returnToMenu) backPage();
    },
  });
}

let debugSeed = '';
function selectedSeed(): number | null {
  if (!/^\d+$/.test(debugSeed)) return null;
  const seed = Number(debugSeed);
  return Number.isSafeInteger(seed) && seed <= 0xffff_ffff ? seed : null;
}
const randomSeed = () => (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;

// ---------- title ----------

export async function start() {
  if ('serviceWorker' in navigator && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1')
    navigator.serviceWorker.register('/murmur/sw.js', { scope: '/murmur/' }).catch(() => {});
  await initOneCast();
  // Do not allow the title's autosend hook to capture a cached continuing run.
  await gateContinuity(recordingState(s));
  lab.trackRun(() => compactRun(), {
    runKey: () => s?.seed ?? 'title',
    getLogs: () => s?.log.slice(-40).map((line) => line.text) ?? [],
  });
  if (new URLSearchParams(location.search).get('with') === 'halil') playHalil();
  else if (!s) await title();
  finishStartup();
}

function expireToast() {
  const alert = app.querySelector('.toast:not(#save-warning)');
  if (alert) setTimeout(() => alert.remove(), 4000);
}

function destroyScene() {
  cardSizeObserver?.disconnect();
  cardSizeObserver = undefined;
  scene?.destroy();
  scene = null;
}

function siteStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** Halil's month has its own page, rules and save. Dilan's week is put away first, so nothing of hers is written. */
function playHalil() {
  loadGeneration++;
  destroyScene();
  cancelAnimationFrame(raf);
  s = null;
  openHalil(app, { leave: () => void title(), screen: (name) => lab.screen(name) });
}

async function title() {
  const titleGeneration = ++loadGeneration;
  destroyScene();
  feedbackOpen = false;
  clockHolds = 0;
  menuPausedAt = null;
  waitingToResume = false;
  activePanel = null;
  cancelAnimationFrame(raf);
  releaseWake();
  screen = 'title';
  lab.screen('title');
  const savedRaw = readPref(SAVE);
  const save = await readSave(savedRaw);
  if (titleGeneration !== loadGeneration) return;
  let saved: GameState | GameStateSnapshot | null = null;
  try {
    saved =
      save?.state ??
      (save
        ? replay(save.seed, save.inputs, undefined, save.version ?? LEGACY_VERSION, undefined, false)
        : null);
  } catch (error) {
    recordFailure(error, 'We could not open your saved week. Your saved week is still here.', title);
  }
  const showNotice = notice && (!notice.dataset.shown || notice.isConnected);
  app.innerHTML = `${header()}<div class="page title"><div class="page-body">
    <h1>Two Voices</h1>
    <p>${PREMISE}</p>
    ${toast ? `<div class="${failureRetry ? 'start-error' : 'toast'}" role="alert"><p>${esc(toast)}</p>${failureRetry ? '<div class="failure-actions"><button id="start-retry">Try again</button><button id="start-feedback">Feedback</button></div>' : ''}</div>` : ''}
    </div>${HALIL_ANNOUNCED ? '' : '<div class="title-scene" id="title-scene"></div>'}
    <div class="title-spacer" id="title-spacer"></div>
    ${peopleHtml(
      `${saved ? `<button class="primary" id="cont">Resume · ${esc(DAY_NAMES[saved.day]?.slice(0, 3) ?? '')} ${clock(saved.minute)}</button>` : ''}
      <button class="${savedRaw === null ? 'primary' : ''}" id="new">${savedRaw === null ? 'Start' : 'New game'}</button>
      <div id="new-confirm" hidden><p>Start a new game? This replaces your saved notebook.</p><div class="confirm-actions"><button id="confirm-new">Start new game</button><button id="cancel-new">Cancel</button></div></div>
      ${savedRaw !== null && !saved ? '<button class="row" id="download-old">Download saved notebook</button>' : ''}
      <button class="row" id="other-ways">Other ways to begin <span aria-hidden="true">▸</span></button>`,
      sceneLook(),
      siteStorage(),
    )}</div>`;
  bindPeople(app, playHalil, siteStorage());
  const picture = document.getElementById('title-scene');
  if (picture) {
    // Silent: the room's sounds belong to play.
    scene = mountScene(picture, { look: sceneLook(), reducedMotion: reducedMotion.matches, sound: false });
    scene.show(titleScene(saved));
    if (!saved) {
      picture.classList.add('title-voices');
      scene.voice('pencil');
    }
  }
  toast = '';
  const retry = failureRetry;
  failureRetry = null;
  bindHeader();
  drawSaveWarning();
  document.getElementById('start-retry')?.addEventListener('click', (event) => {
    (event.currentTarget as HTMLButtonElement).disabled = true;
    retry?.();
  });
  document.getElementById('start-feedback')?.addEventListener('click', () => feedback());
  expireToast();
  if (notice && showNotice) {
    document.getElementById('title-spacer')?.append(notice);
    notice.dataset.shown = '1';
  }
  document.getElementById('cont')?.addEventListener('click', async () => {
    if (!saved) return;
    const attempt = ++loadGeneration;
    // After Monday, checking the save replays enough of the week to stop the page for seconds. Say so first.
    if (saved.day > 1) {
      const resume = document.getElementById('cont') as HTMLButtonElement;
      resume.disabled = true;
      resume.textContent = 'Opening your week…';
      await new Promise((done) => setTimeout(done, 50));
      if (attempt !== loadGeneration) return;
    }
    try {
      const loaded = await validateRun(save?.state ?? cloneState(saved as GameState));
      if (attempt !== loadGeneration) return;
      invalidateContinuity();
      await gateContinuity(recordingState(loaded));
      if (attempt !== loadGeneration) return;
      s = loaded;
      adoptSaveAuthority(savedRaw);
      saveWarning = '';
      enter();
      carry = save?.clockFraction ?? 0;
      drawStatus();
    } catch (error) {
      if (attempt !== loadGeneration) return;
      recordFailure(error, 'We could not resume your saved week. Your saved week is still here.', () => {
        document.getElementById('cont')?.click();
      });
      title();
    }
  });
  let approvedSave: string | null = null;
  document.getElementById('new')?.addEventListener('click', () => {
    approvedSave = readPref(SAVE);
    if (approvedSave === null) void newWeek(selectedSeed() ?? randomSeed(), approvedSave);
    else {
      required(document.getElementById('new-confirm')).hidden = false;
      required(document.getElementById('new')).hidden = true;
    }
  });
  document
    .getElementById('confirm-new')
    ?.addEventListener('click', () => newWeek(selectedSeed() ?? randomSeed(), approvedSave));
  document.getElementById('cancel-new')?.addEventListener('click', () => {
    required(document.getElementById('new-confirm')).hidden = true;
    required(document.getElementById('new')).hidden = false;
  });
  document.getElementById('download-old')?.addEventListener('click', () => {
    if (savedRaw !== null) downloadNotebook(savedRaw, 'two-voices-old-notebook.json');
  });
  document.getElementById('other-ways')?.addEventListener('click', () => {
    const { el, close } = overlay(
      `<section class="other-ways" role="dialog" aria-modal="true" aria-label="Other ways to begin">
        <button data-close>Back to the game</button><h2>Other ways to begin</h2>
        <button id="second">Begin at the second week</button>
        <p>Her first week is played for you. You start on Monday of the second week.</p>
        <label><input id="second-three-weeks" type="checkbox"> Play a third week</label>
        <button id="next-edition">Start the three-week story</button>
        <button id="outcomes-edition">Start the story with the outcomes week</button>
        <div id="second-confirm" hidden><p>Start a new game? This replaces your saved notebook.</p><button id="second-confirm-new">Start new game</button><button id="second-cancel">Cancel</button></div>
        ${saved ? `<p>${esc(save?.state ? savedLocation(saved) : 'This older save keeps your answers but gives no exact saved minute. Resume opens its next choice.')}</p>` : ''}
        <p>${esc(castIntroduction())}</p>
        <p>People from other games can bring their earlier choices here if they’re free to join.</p>
        ${credit()}
      </section>`,
      'backpage-wrap other-ways-overlay',
    );
    const beginSecondWeek = async (approved: string | null) => {
      const version = el.querySelector<HTMLInputElement>('#second-three-weeks')?.checked
        ? NEXT_VERSION
        : GAME_VERSION;
      close();
      const attempt = ++loadGeneration;
      invalidateContinuity();
      const next = anotherWeek(playedFirstWeek(selectedSeed() ?? randomSeed(), version));
      await gateContinuity(recordingState(next));
      if (attempt !== loadGeneration) return;
      s = next;
      adoptSaveAuthority(approved);
      carry = 0;
      writeSave();
      enter();
    };
    let begin: (value: string | null) => void = beginSecondWeek;
    let approved: string | null = null;
    const choose = (action: (value: string | null) => void) => {
      begin = action;
      approved = readPref(SAVE);
      if (approved !== null) required(el.querySelector<HTMLElement>('#second-confirm')).hidden = false;
      else begin(approved);
    };
    const beginCampaign = (version: string, approved: string | null) => {
      close();
      void newWeek(selectedSeed() ?? randomSeed(), approved, version);
    };
    el.querySelector('#second')?.addEventListener('click', () => choose(beginSecondWeek));
    el.querySelector('#next-edition')?.addEventListener('click', () =>
      choose((value) => beginCampaign(NEXT_VERSION, value)),
    );
    el.querySelector('#outcomes-edition')?.addEventListener('click', () =>
      choose((value) => beginCampaign(OUTCOMES_VERSION, value)),
    );
    el.querySelector('#second-confirm-new')?.addEventListener('click', () => begin(approved));
    el.querySelector('#second-cancel')?.addEventListener('click', () => {
      required(el.querySelector<HTMLElement>('#second-confirm')).hidden = true;
    });
  });
}

async function newWeek(seed: number, approved: string | null, version = GAME_VERSION, useShelf = true) {
  const attempt = ++loadGeneration;
  invalidateContinuity();
  // Only creation may inspect the shelf. A loaded run never changes underneath play.
  let next: GameState;
  const localDevelopment = ['localhost', '127.0.0.1'].includes(location.hostname);
  try {
    next =
      useShelf && !localDevelopment
        ? await freshCanonicalWeek(seed, () => attempt === loadGeneration, version)
        : newGame(seed, version);
    runToCard(next);
  } catch (error) {
    if (attempt === loadGeneration) {
      recordFailure(
        error,
        readPref(SAVE) !== null
          ? 'We could not start a new game. Your saved week is still here.'
          : 'We could not start the game. You can try again or send Feedback.',
        () => {
          void newWeek(seed, approved, version, useShelf);
        },
      );
      title();
    }
    return;
  }
  if (attempt !== loadGeneration) return;
  if (!useShelf || localDevelopment) next.castScope = 'local';
  await gateContinuity(recordingState(next));
  if (attempt !== loadGeneration) return;
  s = next;
  adoptSaveAuthority(approved);
  warnedCard = '';
  carry = 0;
  writeSave();
  enter();
}

function bindImport(btn: HTMLElement | null, input: HTMLElement | null) {
  const file = input as HTMLInputElement | null;
  if (!btn || !file) return;
  btn.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    file.value = '';
    const attempt = ++loadGeneration;
    try {
      const parsed = JSON.parse(await f.text());
      const ex = (parsed && ('format' in parsed || parsed.state) ? await expandNotebook(parsed) : parsed) as {
        game?: string;
        version?: string;
        seed: number;
        inputs: Input[];
        state?: GameStateSnapshot;
      };
      if (typeof ex.seed !== 'number' || !Array.isArray(ex.inputs)) throw new Error('not a run');
      const version = ex.version ?? ex.state?.version ?? LEGACY_VERSION;
      requireCurrentEdition(version);
      if (!isEdition(version) || (ex.version && ex.state?.version && ex.version !== ex.state.version))
        throw new Error('unknown or conflicting edition');
      if (
        ex.state &&
        (ex.seed !== ex.state.seed || JSON.stringify(ex.inputs) !== JSON.stringify(ex.state.inputs))
      )
        throw Error('Conflicting notebook prefix.');
      const until = ex.state?.minute;
      const r = ex.state
        ? await validateRun(ex.state)
        : replay(ex.seed, ex.inputs, until, version, undefined, false);
      // A timeout can end a day without advancing its minute. Include that boundary.
      if (ex.state && ex.state.phase !== 'day' && r.phase === 'day' && r.minute === until) step(r);
      let note = 'The saved run was replayed.';
      if (ex.state) {
        // validateRun already replays and compares the complete current snapshot.
        // Compare its full JSON here without creating another HF run for a status line.
        const want = isHf4Edition(version) ? canonicalPersona(ex.state) : fingerprint(restoreState(ex.state));
        note =
          fingerprint(r) === want
            ? 'The saved run was replayed. It matches the file.'
            : 'The saved run was replayed, but it differs from the file.';
      }
      if (attempt !== loadGeneration) return;
      const approved = readPref(SAVE);
      const load = async () => {
        invalidateContinuity();
        r.fileHistory = true;
        if (r.cast) {
          r.castScope = 'file';
          r.castHeadScopes = {};
        }
        await gateContinuity(recordingState(r), Boolean(r.personaHead));
        if (attempt !== loadGeneration) return;
        s = r;
        adoptSaveAuthority(approved);
        carry = 0;
        writeSave();
        toast = note;
        enter();
      };
      if (approved !== null || s) {
        const { el, close } = overlay(
          '<section class="other-ways" role="dialog" aria-modal="true" aria-label="Replace saved notebook"><p>Load this run? This replaces your current notebook.</p><button id="load-confirm">Load and replace notebook</button><button id="load-cancel" data-close>Cancel</button></section>',
          'backpage-wrap',
        );
        el.querySelector('#load-confirm')?.addEventListener('click', async () => {
          close();
          if (attempt === loadGeneration) await load();
        });
      } else {
        await load();
      }
    } catch (error) {
      toast =
        error instanceof Error && error.message === START_FRESH
          ? START_FRESH
          : 'This file could not be loaded. It may come from an older version of The Two Voices. Start a new game instead.';
      if (s) enter();
      else title();
    }
  });
}

function enter() {
  notice?.remove();
  if (!s) return;
  if (tutorial === 'result') tutorial = 'choice';
  heldChoice?.cancel();
  view = null;
  feedbackOpen = false;
  menuPausedAt = null;
  clockHolds = 0;
  waitingToResume = false;
  activePanel = null;
  turnAt = 0;
  if (s.phase === 'day') day();
  else if (s.phase === 'evening') evening();
  else ending();
  drawSaveWarning();
}

// ---------- the day ----------

function skippedPeopleNotice() {
  return castNotices(s)
    .map((text) => `<p class="soft small cast-skip-notice">${esc(text)}</p>`)
    .join('');
}

function day() {
  if (!s) return;
  destroyScene();
  screen = 'day';
  lab.screen(`day ${s.day}`);
  requestWake();
  drawn = { log: '', sheet: '' };
  renderedCard = '';
  cardVisibleAt = null;
  app.innerHTML = `<div class="day" id="dayroot">
    ${header(true, true)}
    ${toast ? `<div class="toast" id="toast">${esc(toast)}</div>` : ''}
    <div class="journal" id="journal"></div>
    <div class="sr-only" id="journal-live" aria-live="polite" aria-atomic="true"></div>
    <div class="day-scene" id="day-scene"></div>
    <div class="sheet" id="sheet"></div>
  </div>`;
  scene = mountScene(required(document.getElementById('day-scene')), {
    look: sceneLook(),
    reducedMotion: reducedMotion.matches,
    sound: !muted,
  });
  if (toast) {
    const t = toast;
    setTimeout(() => {
      if (toast === t) toast = '';
      document.getElementById('toast')?.remove();
    }, 4000);
  }
  bindHeader();
  document.getElementById('resume-day')?.addEventListener('click', () => {
    if (!waitingToResume || document.hidden) return;
    waitingToResume = false;
    resumeClock();
    app.querySelector<HTMLElement>('.opt:not(:disabled), #card-text, #hurry')?.focus({ preventScroll: true });
  });
  expireToast();
  drawDay();
  last = performance.now();
  carry = 0;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}

/** Sim minutes per real second, now. */
function rate(nowMs: number): number {
  if (!s) return 0;
  if (s.card) {
    const win = s.card.closesAt - s.card.openedAt;
    // The card closes on the window's last step: `win` steps after the one that opened it.
    return win / CARD_SECONDS;
  }
  if ((nowMs - answeredAt) / 1000 < READ_SECONDS) return 1;
  const next = nextCardAt(s);
  const remaining = next === null ? 1 : Math.max(1, next - s.minute);
  return pacing === 'steady' ? STEADY_MINUTES_PER_SECOND : Math.max(GAP_FLOOR, remaining / GAP_TAU);
}

function frame(t: number) {
  if (!s) return;
  const key = cardKey(s.card);
  const visibleAt = key === renderedCard ? cardVisibleAt : null;
  const elapsed = Math.max(0, (t - (s.card ? Math.max(last, visibleAt ?? t) : last)) / 1000);
  const dt = Math.min(0.25, elapsed);
  last = t;
  if (
    document.hidden ||
    menuPausedAt !== null ||
    failedAdmissions.has(s) ||
    (tutorial === 'result' && s.phase === 'day' && s.answer && !s.card)
  ) {
    drawStatus();
    raf = requestAnimationFrame(frame);
    return;
  }
  if (heldChoice && t >= heldChoice.at) {
    heldChoice.finish();
    raf = requestAnimationFrame(frame);
    return;
  }
  // This is the first frame able to show the card and its full timer together.
  if (key && key === renderedCard && cardVisibleAt === null) cardVisibleAt = t;
  if (guardedChoices.length && choiceAvailable(t)) {
    for (const button of guardedChoices) button.disabled = false;
    guardedChoices = [];
  }
  if (s.phase === 'day') {
    if (fast) {
      if (!s.card) tryAdvance(runToCard);
    } else if (!noTimer || !s.card) {
      carry +=
        dt *
        rate(t) *
        (s.card || (t - answeredAt) / 1000 < READ_SECONDS
          ? 1
          : { automatic: 1, slow: 0.5, steady: 1, fast: 2 }[pacing]);
      while (carry >= 1 && s.phase === 'day') {
        carry -= 1;
        const had = !!s.card;
        if (!tryAdvance(step)) break;
        if (had && !s.card) {
          if (records().at(-1)?.quiet === 'timeout') scene?.act('timeout');
          if (tutorial === 'choice') tutorial = 'result';
          answeredAt = t;
          carry = 0;
          break;
        }
        if (!had && s.card) {
          carry = 0;
          break;
        }
      }
    }
    if (s.phase === 'day') drawDay();
  }
  if (s.phase !== 'day') {
    if (turnAt === 0) turnAt = t + (fast ? 0 : TURN_MS);
    drawDay();
    if (t >= turnAt) {
      releaseWake();
      writeSave();
      enter();
      return;
    }
  }
  raf = requestAnimationFrame(frame);
}

function currentView(): CardView | null {
  if (!s?.card) return null;
  const key = cardKey(s.card);
  if (view?.key !== key) {
    const v = cardView(s);
    if (!v) return null;
    view = { key, v };
  }
  return view.v;
}

function drawDay() {
  if (!s) return;
  const dn = document.getElementById('dayname');
  const ck = document.getElementById('clock');
  if (dn) dn.textContent = DAY_NAMES[s.day] ?? '';
  const ds = document.getElementById('dayshort');
  if (ds) ds.textContent = (DAY_NAMES[s.day] ?? '').slice(0, 3);
  if (ck) ck.textContent = clock(s.card?.openedAt ?? journalMinute(s));
  const week = document.getElementById('week-label');
  if (week) {
    week.hidden = weekOf(s.day) < 2;
    week.textContent = ` · ${weekOf(s.day) === 3 ? 'third' : 'second'} week`;
  }
  const shown = journalLines(s);
  const logKey = `${shown.length}:${s.card?.openedAt ?? ''}:${s.applied}:${doneLine(s) ? 1 : 0}`;
  if (drawn.log !== logKey) {
    drawn.log = logKey;
    drawJournal(shown);
  }
  document.getElementById('dayroot')?.classList.toggle('has-card', !!s.card);
  const key = s.card
    ? `card:${cardKey(s.card)}`
    : `${s.phase}:${s.answer?.moment ?? ''}:${s.answer?.at ?? ''}:${doneLine(s, s.answer) ? 1 : 0}`;
  if (drawn.sheet !== key) {
    drawn.sheet = key;
    drawSheet();
    // The sheet's new height moves the journal's bottom; keep the latest line in view.
    const j = document.getElementById('journal');
    if (j) j.scrollTop = j.scrollHeight;
  }
  drawStatus();
}

/** Did the player act (say something, or choose quiet) on the card that opened at `at`? */
function actedOn(at: number, until: number): boolean {
  return !!s?.inputs.some((i) => (i.kind === 'say' || i.kind === 'quiet') && i.at >= at && i.at < until);
}

/** Presentation cache only; the records are reconstructed without changing the simulation. */
function records(): MomentRecord[] {
  if (!s) return [];
  if (history?.state !== s || history.minute !== s.minute || history.applied !== s.applied) {
    history = { state: s, minute: s.minute, applied: s.applied, records: liveRecords(s) };
  }
  return history.records;
}

function recordHtml(record: MomentRecord): string {
  const yours = record.said
    ? `You ${record.insisted ? 'insisted on' : record.answer.whispered ? 'whispered' : 'suggested'} ${esc(quotedWords(record.answer.whispered ? sentenceWords(record.answer.whispered) : record.said.ink))}${record.said.id === record.chosen.id ? ' ✓' : esc(otherChoiceWords(record))}`
    : `You said nothing${record.quiet === 'timeout' ? ' because time ran out' : ''}. She chose ${esc(quotedWords(record.chosen.ink))}`;
  const a = record.answer;
  const reply = s ? replyWords(s, a, record.chosenLabel) : undefined;
  const shift =
    record.trustBefore === undefined || record.trustAfter === undefined
      ? undefined
      : trustShiftWords(record.trustBefore, record.trustAfter);
  const holdHint =
    s &&
    a.said &&
    a.said !== a.chosen &&
    !a.insisted &&
    insistCarries(s) &&
    !s.inputs.some((i) => i.kind === 'say' && i.insist) &&
    records().find((r) => r.answer.said && r.answer.said !== r.answer.chosen)?.answer.at === a.at;
  return `<p class="record-yours">${yours}</p>${reply ? `<p class="voice-label" data-voice="dilan">${answerVoice('dilan')}</p><p class="record-reply her notebook-text">${esc(quotedWords(sentenceWords(reply)))}</p>` : ''}${shift ? `<p class="trust-shift">${esc(shift)}</p>` : ''}${holdHint ? '<p class="hint">Next time, hold a choice to insist. It can cost trust.</p>' : ''}${thoughtHtml(a)}${a.learned ? `<p class="margin notebook-text">She keeps these words in mind: ${esc(quotedWords(sentenceWords(a.learned)))}</p>` : ''}`;
}

/** Long enough for a screen reader to take an announcement from the live region. */
const ANNOUNCED_MS = 1500;

function drawJournal(lines: LogLine[]) {
  if (!s) return;
  const el = document.getElementById('journal');
  if (!el) return;
  const scenes = lines.filter((l) => l.who === 'scene').map((l) => l.at);
  const past = new Map(records().map((record) => [record.sceneAt, record]));
  const entries: { key: string; html: string }[] = [];
  for (const l of lines) {
    const key = `line:${s.log.indexOf(l)}`;
    if (l.who === 'scene') {
      const next = scenes.find((x) => x > l.at) ?? Number.POSITIVE_INFINITY;
      const record = past.get(l.at);
      const away = record ? record.quiet === 'timeout' : !actedOn(l.at, next);
      const stamp = /^\d\d:\d\d/.test(l.text) ? '' : `<span class="jt">${clock(l.at)}</span> `;
      entries.push({
        key,
        html: `${away ? '<p class="away">This happened while you were away.</p>' : ''}<p class="jl jscene">${stamp}${esc(sceneWords(s, l.text, l.at))}</p>`,
      });
      if (record) {
        const template = document.createElement('template');
        template.innerHTML = recordHtml(record);
        const counts = new Map<string, number>();
        for (const paragraph of template.content.children) {
          const role = paragraph.className;
          const index = counts.get(role) ?? 0;
          counts.set(role, index + 1);
          entries.push({ key: `record:${record.sceneAt}:${role}:${index}`, html: paragraph.outerHTML });
        }
      }
    } else {
      const html =
        l.who === 'pull'
          ? `<p class="voice-label" data-voice="other">${answerVoice(l.who)}</p><p class="jl ${past.get(l.at)?.answer.borrowed ? 'borrowed' : 'pencil other-voice'}">${esc(l.text)}</p>`
          : l.who === 'dilan'
            ? `<p class="voice-label" data-voice="dilan">${answerVoice(l.who)}</p><p class="jl notebook-text her">${esc(quotedWords(sentenceWords(l.text)))}</p>`
            : `<p class="jl ${l.who === 'you' ? 'yours' : 'n'}"><span class="jt">${clock(l.at)}</span> ${esc(l.who === 'narrator' ? conversationWords(s, l.text, l.at) : l.text)}</p>`;
      entries.push({ key, html });
    }
  }
  // Keep existing nodes: a new arrival must not replay old highlights or announcements.
  const initial = el.dataset.ready !== 'true';
  const existing = new Map(
    [...el.children].map((node) => [(node as HTMLElement).dataset.key, node as HTMLElement]),
  );
  const announcements: string[] = [];
  for (const entry of entries) {
    let node = existing.get(entry.key);
    if (!node) {
      node = document.createElement('div');
      node.className = 'journal-entry';
      node.dataset.key = entry.key;
    }
    existing.delete(entry.key);
    if (journalMarkup.get(node) !== entry.html) {
      node.innerHTML = entry.html;
      journalMarkup.set(node, entry.html);
      if (!initial) {
        node.classList.add('journal-new');
        node.addEventListener('animationend', () => node?.classList.remove('journal-new'), { once: true });
        announcements.push(node.textContent ?? '');
      }
    }
    const position = entries.indexOf(entry);
    if (el.children[position] !== node) el.insertBefore(node, el.children[position] ?? null);
  }
  for (const node of existing.values()) node.remove();
  el.dataset.ready = 'true';
  if (announcements.length) {
    const live = document.getElementById('journal-live');
    if (live) {
      const words = announcements.join(' ');
      live.textContent = words;
      // The journal holds these lines too. Once announced, empty the copy, or a reader moving through the page
      // meets each line twice.
      setTimeout(() => {
        if (live.textContent === words) live.textContent = '';
      }, ANNOUNCED_MS);
    }
  }
  el.scrollTop = el.scrollHeight;
}

function choiceAvailable(at = performance.now()) {
  return cardVisibleAt !== null && at - cardVisibleAt >= CHOICE_GUARD_MS;
}

const guideChoiceWords = () =>
  noTimer
    ? '↓ Guide Dilan’s week. Tap a choice or say nothing to let her decide without your advice.'
    : '↓ Guide Dilan’s week. Tap a choice. Time out: she decides without your advice.';

function drawSheet() {
  if (!s) return;
  const el = document.getElementById('sheet');
  const nextSlot = document.getElementById('next-choice-slot');
  if (!el || !nextSlot) return;
  heldChoice?.cancel();
  cardSizeObserver?.disconnect();
  cardSizeObserver = undefined;
  const key = cardKey(s.card);
  const newMoment = key !== renderedCard;
  if (newMoment) {
    renderedCard = key;
    cardVisibleAt = null;
  }
  guardedChoices = [];
  const v = currentView();
  if (v && s.card) {
    nextSlot.replaceChildren();
    el.className = 'sheet open';
    el.innerHTML = cardHtml(v);
    bindCardReading(el);
    if (newMoment && scene) {
      const at = sceneForMoment(v.id, v.place);
      scene.show({
        ...at,
        minuteOfDay: s.minute % 1440,
        day: s.day,
        mood: { tired: ctxOf(s).tired ? 0.8 : 0.15, tense: 0 },
        props: { ...at.props, shelf: s.flags.shelf ?? at.props.shelf ?? 0 },
      });
      scene.voice('pencil');
    }
    if (tutorial === 'choice') {
      const target = el.querySelector<HTMLButtonElement>('.opt');
      target?.classList.add('tutorial-target');
      target?.insertAdjacentHTML(
        'beforebegin',
        `<p class="tutorial-prompt" data-tutorial-target><span>${guideChoiceWords()}</span><button data-tutorial-skip>Skip guide</button></p>`,
      );
      el.querySelector('[data-tutorial-skip]')?.addEventListener('click', finishTutorial);
    }
    const options = [...el.querySelectorAll<HTMLButtonElement>('button.opt')];
    for (const b of options) bindChoice(b, (held) => sayIt(b.dataset.o ?? '', held), true);
    const silence = el.querySelector<HTMLButtonElement>('#hush');
    if (silence) bindChoice(silence, hush);
    const whisper = el.querySelector<HTMLButtonElement>('#whisper');
    if (whisper) bindChoice(whisper, () => whisperIt(whisper.dataset.o ?? ''));
    if (!choiceAvailable()) {
      guardedChoices = [...options, silence, whisper].filter((button) => button !== null);
      for (const button of guardedChoices) button.disabled = true;
    }
    return;
  }
  el.className = 'sheet';
  const canAdvance = s.phase === 'day' && s.answer && journalLines(s).some((line) => line.who === 'scene');
  el.innerHTML = skippedPeopleNotice() + (canAdvance ? '' : gapHtml());
  // After the day's last choice the same button goes to her evening page, or to the end of the week.
  const onward =
    nextCardAt(s) !== null ? 'Next choice' : weekdayOf(s.day) === 6 ? 'End the week' : 'End the day';
  nextSlot.innerHTML = canAdvance ? `<button class="quiet" id="hurry">${onward}</button>` : '';
  if (tutorial === 'result' && s.answer) {
    el.insertAdjacentHTML(
      'afterbegin',
      '<p class="tutorial-prompt" data-tutorial-consequence>Read Dilan’s answer above. <button data-tutorial-skip>Skip guide</button></p>',
    );
    el.querySelector('[data-tutorial-skip]')?.addEventListener('click', finishTutorial);
    const next = document.getElementById('hurry');
    next?.classList.add('tutorial-target');
  }
  document.getElementById('hurry')?.addEventListener('click', () => {
    if (menuPausedAt !== null || document.hidden || s?.card || s?.phase !== 'day') return;
    if (tutorial === 'result') finishTutorial();
    carry = 0;
    if (!tryAdvance(runToCard)) return;
    writeSave();
    drawDay();
  });
}

function cardHtml(v: CardView): string {
  if (!s) return '';
  const recalled = cardThought(s, v);
  const tYou = trustOf(s, YOU);
  const tPull = trustOf(s, PULL);
  const trust = trustBand(tYou);
  const capped = v.holdsLeft === 0;
  const holdLimit = capped
    ? 'Holding counts as a tap.'
    : !insistCarries(s)
      ? 'She hears a hold as a weaker suggestion now.'
      : '';
  const pull = `<p class="voice-label other-label" data-voice="other">${v.borrowed ? 'Other voice, using your voice if you stay quiet' : 'Other voice'}</p><p class="pull notebook-text${v.borrowed ? ' borrowed ink' : ' other-voice'}" ${v.borrowed ? `data-trust="${trust}"` : `style="${pencilStyle(tPull, 6)}"`}>${esc(v.pullLine)}</p>`;
  const resolve = v.resolve
    ? `<p class="resolve">${tally(v.resolve.marks, v.id.length)}<span class="notebook-text">${esc(intentionWords(s, v.resolve.label))}</span></p>`
    : '';
  const forecast = v.forecast ? `<p class="thought notebook-text">${esc(v.forecast)}</p>` : '';
  const opts = v.options
    .map(
      (o) =>
        `<button class="opt" data-o="${esc(o.id)}" aria-keyshortcuts="Shift+Enter" ${holdLimit ? `aria-describedby="hold-limit" title="${esc(holdLimit)}"` : 'title="Tap to suggest. Hold or press Shift+Enter to insist."'}><span class="fill"></span><span class="ink" data-trust="${trust}">${esc(o.ink)}</span><span class="lean notebook-text">${willingnessWords(o.lean, o.pushed, !!holdLimit)}</span></button>`,
    )
    .join('');
  const whisper = v.whisper
    ? `<button class="whisper" id="whisper" data-o="${esc(v.whisper.option)}"><span class="whisper-words">Whisper: ${esc(quotedWords(sentenceWords(v.whisper.phrase)))}</span><span class="lean notebook-text">${willingnessWords(v.whisper.lean, v.whisper.lean)}</span></button>`
    : '';
  const words = scenePreview(sceneWords(s, v.scene, s.card?.openedAt ?? s.minute));
  return `<div class="card">
    <div class="card-reading">
      <div class="card-text" id="card-text" role="region" aria-label="Scene and other voice" tabindex="0">
        <p class="scene">${esc(words.lead)}${words.rest ? `<span class="scene-rest" hidden>${esc(words.rest)}</span>` : ''}</p>
        ${resolve}${forecast}${pull}${recalled ? `<p class="stayed notebook-text">${esc(attributedWords(recalled))} <span class="who">she thinks.</span></p>` : ''}
        ${v.hint && tutorial === 'off' && insistCarries(s) ? `<p class="hint">${esc(v.hint)}</p>` : ''}
      </div>
      <button type="button" class="card-more" aria-controls="card-text" hidden>More</button>
    </div>
    <div class="opts card-actions"><div class="your-head"><p class="voice-label your-label" data-voice="you">Your voice</p>
      <p class="voice-trust" data-level="${trust}">${yourVoiceWords(tYou)}</p></div>
      ${holdLimit ? `<p class="voice-trust" id="hold-limit">${esc(holdLimit)}</p>` : ''}${whisper}${opts}
      <button class="hush" id="hush">Say nothing</button>
    </div>
  </div>`;
}

function bindCardReading(sheet: HTMLElement) {
  const reading = required(sheet.querySelector<HTMLElement>('.card-reading'));
  const copy = required(reading.querySelector<HTMLElement>('.card-text'));
  const more = required(reading.querySelector<HTMLButtonElement>('.card-more'));
  const rest = copy.querySelector<HTMLElement>('.scene-rest');
  const update = () => {
    const hasMore = rest?.hidden === true || copy.scrollHeight - copy.scrollTop > copy.clientHeight + 1;
    if (!hasMore && document.activeElement === more) copy.focus({ preventScroll: true });
    reading.classList.toggle('has-more', hasMore);
    more.hidden = !hasMore;
  };
  more.addEventListener('click', () => {
    if (rest) rest.hidden = false;
    copy.scrollTop += Math.max(24, copy.clientHeight - 44);
    update();
  });
  copy.addEventListener('scroll', update, { passive: true });
  if (typeof ResizeObserver !== 'undefined') {
    cardSizeObserver = new ResizeObserver(update);
    cardSizeObserver.observe(copy);
  }
  void document.fonts?.ready.then(() => {
    if (copy.isConnected) update();
  });
  update();
}

function drawStatus() {
  const words = document.getElementById('state-words');
  const el = document.getElementById('timer');
  if (!words || !el || !s) return;
  const clockStarted = !noTimer && s.card && cardVisibleAt !== null;
  const paused = menuPausedAt !== null || failedAdmissions.has(s);
  let left = 0;
  if (s.card && clockStarted) {
    const win = Math.max(1, s.card.closesAt - s.card.openedAt);
    left = clamp((s.card.closesAt - s.minute + 1 - (fast ? 0 : carry)) / win, 0, 1);
  }
  el.setAttribute('stroke-dasharray', `${(left * 100).toFixed(1)} 100`);
  el.closest('svg')?.toggleAttribute('hidden', !clockStarted);
  el.classList.toggle('urgent', !!clockStarted && left * CARD_SECONDS <= 10);
  const key = cardKey(s.card);
  if (clockStarted && left * CARD_SECONDS <= 10 && warnedCard !== key && !paused) {
    warnedCard = key;
    if (!muted && sound?.state === 'running') {
      for (const delay of [0, 0.2]) {
        const tone = sound.createOscillator();
        const gain = sound.createGain();
        tone.frequency.value = 660;
        gain.gain.setValueAtTime(0.035, sound.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, sound.currentTime + delay + 0.09);
        tone.connect(gain).connect(sound.destination);
        tone.start(sound.currentTime + delay);
        tone.stop(sound.currentTime + delay + 0.1);
      }
    }
  }
  document.getElementById('resume-day')?.toggleAttribute('hidden', !waitingToResume || document.hidden);
  const status = paused
    ? waitingToResume
      ? 'Paused'
      : 'Time is paused.'
    : s.phase !== 'day'
      ? 'The day is done.'
      : s.card
        ? clockStarted
          ? `${Math.ceil(left * CARD_SECONDS)} second${Math.ceil(left * CARD_SECONDS) === 1 ? '' : 's'} to suggest`
          : ''
        : (performance.now() - answeredAt) / 1000 < READ_SECONDS
          ? 'She is answering.'
          : '';
  if (words.textContent !== status) words.textContent = status;
}

function gapHtml(): string {
  if (!s) return '';
  return s.answer
    ? ''
    : `<div class="gap"><p class="soft">${s.day === 1 ? 'Her alarm is about to ring.' : 'The day starts.'}</p></div>`;
}

/** These are her reported thoughts, not a promise to agree next time. */
function thoughtHtml(answer: Answer): string {
  return (s ? answerThoughts(s, answer, records()) : [])
    .map(
      (line) =>
        `<p class="stayed notebook-text">${esc(attributedWords(line))} <span class="who">she thinks.</span></p>`,
    )
    .join('');
}

/** A release must belong to this control and card, and stay within tap distance. */
function bindChoice(button: HTMLButtonElement, submit: (held: boolean) => void, canHold = false) {
  const state = s;
  const key = cardKey(s?.card);
  let press: { id: number; x: number; y: number; generation: number } | undefined;
  const current = () =>
    button.isConnected &&
    !button.disabled &&
    s === state &&
    cardKey(s?.card) === key &&
    menuPausedAt === null &&
    !document.hidden &&
    choiceAvailable();
  const cancel = () => {
    press = undefined;
    if (heldChoice?.cancel === cancel) heldChoice = null;
    button.classList.remove('holding');
  };
  const finish = () => {
    const allowed = current();
    cancel();
    if (allowed) submit(true);
  };
  const remainingMs = (now: number) => {
    if (!s?.card || cardVisibleAt === null) return 0;
    if (fast || noTimer) return Infinity;
    const elapsed = clamp(now - Math.max(last, cardVisibleAt), 0, 250);
    return ((s.card.closesAt - s.minute + 1 - carry) / rate(now)) * 1000 - elapsed;
  };
  if (canHold) button.addEventListener('contextmenu', (event) => event.preventDefault());
  button.addEventListener('pointerdown', (event) => {
    if (press && press.generation !== pressGeneration) cancel();
    if (event.button !== 0 || !event.isPrimary || !current() || press || !s?.card) return;
    const now = performance.now();
    const remaining = remainingMs(now);
    if (remaining <= 0) return;
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, generation: pressGeneration };
    if (canHold && HOLD_MS <= remaining) {
      heldChoice?.cancel();
      heldChoice = { at: now + HOLD_MS, finish, cancel };
      button.classList.add('holding');
    }
  });
  const moved = (event: PointerEvent) =>
    press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10;
  button.addEventListener('pointermove', (event) => {
    if (event.pointerId === press?.id && moved(event)) cancel();
  });
  for (const type of ['pointerleave', 'pointercancel'] as const)
    button.addEventListener(type, (event) => {
      if (event.pointerId === press?.id) cancel();
    });
  button.addEventListener('pointerup', (event) => {
    if (!press || event.pointerId !== press.id) return;
    const now = performance.now();
    if (heldChoice?.finish === finish && now >= heldChoice.at && !moved(event)) {
      finish();
      return;
    }
    const allowed =
      press.generation === pressGeneration && !moved(event) && remainingMs(now) > 0 && current();
    cancel();
    if (allowed) submit(false);
  });
  button.addEventListener('click', (event) => {
    if (event.detail === 0 && current()) submit(canHold && event.shiftKey);
  });
}

/** Say nothing, now: she decides with only the pull. */
function hush(): Answer | null {
  return answerCard({ kind: 'quiet' });
}

function answerCard(input: NewInput): Answer | null {
  if (menuPausedAt !== null || document.hidden || s?.phase !== 'day' || !s.card) return null;
  if (input.kind === 'say') scene?.voice('you');
  if (!tryAdvance((state) => queueInput(state, input))) return null;
  if (tutorial === 'choice') tutorial = 'result';
  carry = 0;
  writeSave();
  answeredAt = performance.now();
  const a = s.answer;
  if (a)
    scene?.act(
      actForAnswer(input.kind === 'quiet' ? { quiet: 'explicit', moment: a.moment, chosen: a.chosen } : a),
    );
  if (fast) tryAdvance(runToCard);
  drawDay();
  return a;
}

function finishTutorial() {
  tutorial = 'off';
  writePref('murmur-tutorial-done', '1');
  drawn.sheet = '';
  drawDay();
}

function sayIt(option: string, insist: boolean): Answer | null {
  return answerCard(insist ? { kind: 'say', option, insist: true } : { kind: 'say', option });
}

function whisperIt(option: string): Answer | null {
  return answerCard({ kind: 'say', option, whisper: true });
}

// ---------- evening ----------

function evening() {
  destroyScene();
  cancelAnimationFrame(raf);
  if (!s) return;
  const pg = s.pages.at(-1);
  if (!pg) return;
  screen = 'evening';
  lab.screen(`day ${s.day}: evening`);
  lab.milestone(`day ${s.day} done`);
  app.innerHTML = `${header()}<div class="page notebook">
    ${toast ? `<div class="toast">${esc(toast)}</div>` : ''}
    <div class="page-body">${pageHtml(pg, recapEvents(s, records()))}</div>
    <div class="page-actions actions"><button class="primary" id="next">Continue to ${esc(DAY_NAMES[s.day + 1] ?? 'Saturday')}</button></div>
  </div>`;
  toast = '';
  bindHeader();
  expireToast();
  document.getElementById('next')?.addEventListener('click', nextDay);
}

function pageHtml(pg: Page, events: readonly RecapEvent[]): string {
  const k = pg.day * 7;
  const recap = dayRecap(pg.day, events, pg);
  const kept = recap.checks
    .map(
      ({ label, event }, i) =>
        `<li class="kept">${tick(k + i)}<span class="sr-only">kept: </span>${esc(recapLabel(label, false, recap.factBased, event))}</li>`,
    )
    .join('');
  const missed = recap.missed
    .map(
      (x) =>
        `<li class="missed"><span class="sr-only">missed: </span><s>${esc(recapLabel(x, true, recap.factBased))}</s></li>`,
    )
    .join('');
  const resolves = pg.resolves
    .map((r, i) => `<li>${tally(r.marks, k + 3 + i)}<span class="notebook-text">${esc(r.label)}</span></li>`)
    .join('');
  const phrases = pg.phrases
    .map(
      (ph) =>
        `<span class="phrase notebook-text" style="opacity:${(0.45 + clamp(ph.weight, 0, 1) * 0.55).toFixed(2)};font-size:${(19 + clamp(ph.weight, 0, 1) * 8).toFixed(0)}px">${esc(ph.text)}</span>`,
    )
    .join('');
  const alone = [...new Set(pg.turnedAlone)]
    .map(
      (x) =>
        `<p class="notebook-text her">I did that without your advice. ${esc(quotedWords(sentenceWords(x)))}</p>`,
    )
    .join('');
  return `<h2 class="notebook-text dayhead">${esc(DAY_NAMES[pg.day] ?? '')}, in bed</h2>
    ${rule(k)}
    ${recap.highlights.map((event) => `<p class="n" data-day-event="${esc(event.moment)}">${esc(event.text)}</p>`).join('')}
    ${alone}
    ${kept || missed ? `<ul class="km">${kept}${missed}</ul>` : ''}
    ${resolves ? `<div class="block"><p class="label">Her intentions · more marks mean a stronger intention</p><ul class="resolves">${resolves}</ul></div>` : ''}
    <div class="block"><p class="label">What she thinks of you</p><p class="notebook-text to-you">${esc(pg.aboutYou)}</p></div>
    ${phrases ? `<div class="block margin-list"><p class="label">Words she is starting to use · larger words mean more practice</p><div class="phrases">${phrases}</div></div>` : ''}`;
}

function nextDay() {
  if (s?.phase !== 'evening') return;
  if (!tryAdvance((state) => queueInput(state, { kind: 'next' }))) return;
  writeSave();
  answeredAt = -1e9;
  if (fast) tryAdvance(runToCard);
  enter();
}

// ---------- the end ----------

function ending() {
  destroyScene();
  cancelAnimationFrame(raf);
  if (!s?.final) return;
  const f = s.final;
  const events = recapEvents(s, records());
  const suggestions = anotherWeekSuggestions(
    s,
    events,
    records(),
    !HALIL_ANNOUNCED || readPref('murmur-halil-v1') !== null,
  );
  const standing = weekStanding(
    s.facts
      ? s
      : {
          ...s,
          pages: s.pages.map((page) => ({
            ...page,
            kept: dayRecap(page.day, events, page).checks.map((check) => check.label),
          })),
        },
  );
  screen = 'end';
  lab.screen('ending');
  lab.milestone('ending reached');
  if (standing) lab.milestone(`week ${standing.kind}`);
  app.innerHTML = `${header()}<div class="page notebook">
    ${toast ? `<div class="toast">${esc(toast)}</div>` : ''}
    <div class="page-body">${finalHtml(f, events, standing)}
    ${
      s.returnChapter
        ? `<section><h2 class="notebook-text">Back from the garden</h2><p>${esc(s.log.findLast((line) => line.text.startsWith('I am back from the garden.'))?.text ?? '')}</p><p>The previous week stays in this notebook. Another week continues from her visit.</p></section>`
        : s.version === '0.5.0'
          ? `<section><h2 class="notebook-text">A short visit</h2><p>Her week of deliveries is over. Dilan can visit Hatice’s tea garden in Istanbul. The people there are separate from the people in this story, even when they share a name. Aylin is still her sister. Mum, Ece and Murat from the depot remain part of her life.</p><p>She will pause these unfinished plans for the visit: ${esc(
              departureReleaseDescription(s).join(', ') || 'none',
            )}. The unfinished shelf stays at home for this visit. When she returns, she will start these plans again. This week’s record keeps her earlier progress and any promises tied to a date. She cannot leave while an alarm, dinner or call promise remains unresolved. Paused work does not count as finished.</p><button id="depart">Pause unfinished plans and visit</button><p id="departure-status" role="status">${esc(continuityMessage())}</p><a data-leave target="_blank" rel="noopener noreferrer" href="https://hearsay.adamwhite.work/">Visit Hearsay</a></section>`
          : ''
    }
    <details class="final-tally"><summary>Your recorded choices</summary><div id="notebook-tally">${notebookTally(s, true)}</div></details>
    <section class="another-week">
    <h2 class="notebook-text">Another week</h2>
    ${suggestions.map((line) => `<p>${esc(line)}</p>`).join('')}
    <div class="page-actions actions end-actions">
      <button id="send">Feedback</button>
      <button class="${canAnotherWeek(s) ? '' : 'primary'}" id="again">New game</button><div id="end-confirm" hidden><p>Start a new game? This replaces your saved week.</p><button id="end-confirm-new">Start new game</button><button id="end-cancel-new">Cancel</button></div>
      ${canAnotherWeek(s) ? '<button class="primary" id="another">Another week</button>' : ''}
    </div></section></div></div>`;
  bindHeader();
  expireToast();
  toast = '';
  document.getElementById('depart')?.addEventListener('click', async () => {
    try {
      if (!s) return;
      await releaseAndCheckpoint(s, writeSave);
      required(document.getElementById('departure-status')).textContent =
        continuityMessage() || 'Her visit is saved. Continue to the tea garden to meet her there.';
    } catch (error) {
      required(document.getElementById('departure-status')).textContent = String(error);
    }
  });
  void checkpoint(s, writeSave).catch((error) => {
    diagnosticError = error instanceof Error ? error.message : String(error);
  });
  document.getElementById('another')?.addEventListener('click', () => {
    if (!s || !canAnotherWeek(s)) return;
    const advanced = tryAdvance((state) => {
      s = anotherWeek(state);
    });
    if (!advanced) return;
    carry = 0;
    void gateContinuity(recordingState(s));
    writeSave();
    enter();
  });
  let approvedSave: string | null = null;
  document.getElementById('again')?.addEventListener('click', () => {
    approvedSave = readPref(SAVE);
    required(document.getElementById('end-confirm')).hidden = false;
  });
  document.getElementById('end-cancel-new')?.addEventListener('click', () => {
    required(document.getElementById('end-confirm')).hidden = true;
  });
  document
    .getElementById('end-confirm-new')
    ?.addEventListener('click', () => newWeek(selectedSeed() ?? randomSeed(), approvedSave));
  document.getElementById('send')?.addEventListener('click', () => feedback());
}

function stripHtml(f: Final, events: readonly RecapEvent[]): string {
  const short = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const strip = f.strip
    .map((d, i) => {
      const recap = dayRecap(d.day, events, d);
      const kept = recap.checks
        .map(
          ({ label, event }, j) =>
            `<details class="recap-check kept" data-recap-event="${esc(event.moment)}"><summary>${tick(i * 5 + j)}<span class="sr-only">kept: </span>${esc(recapLabel(label, false, recap.factBased, event))}</summary><p><time>${clock(event.end)}</time> ${esc(event.text)}</p></details>`,
        )
        .join('');
      const missed = recap.missed
        .map(
          (x) =>
            `<span class="missed"><span class="sr-only">missed: </span><s>${esc(recapLabel(x, true, recap.factBased))}</s></span>`,
        )
        .join('');
      return `<div class="sday"><span class="notebook-text">${short[weekdayOf(d.day)] ?? ''}</span>${kept}${missed}</div>`;
    })
    .join('');
  return `<div class="strip">${strip}</div>`;
}

function finalHtml(
  f: Final,
  events: readonly RecapEvent[],
  standing: ReturnType<typeof weekStanding>,
): string {
  const week = s ? weekOf(s.day) : 1;
  const outcomes = !!s && week === 3 && isOutcomesEdition(s.version);
  const drafts = s?.past ?? [];
  const weekLabel = ['the first week', 'the second week', 'the third week'];
  const phrases = f.phrases
    .map(
      (ph) =>
        `<span class="phrase notebook-text" style="opacity:${(0.45 + clamp(ph.weight, 0, 1) * 0.55).toFixed(2)};font-size:${(19 + clamp(ph.weight, 0, 1) * 8).toFixed(0)}px">${esc(ph.text)}</span>`,
    )
    .join('');
  const unasked = f.unasked.map((x) => `<p class="notebook-text her">${esc(sentenceWords(x))}</p>`).join('');
  const finalInput = s && !outcomes ? finalInputWords(s, records()) : undefined;
  const noteLabel = s ? finalNoteLabel(s, f) : '';
  const threads = week === 1 ? recapThreads(f.threads ?? [], events) : (f.threads ?? []);
  const saturday = s ? dayRecap(s.day, events).highlights : [];
  const outcome = week === 1 && f.sent !== 'send' ? undefined : f.line;
  return `<h2 class="notebook-text dayhead">Saturday</h2>
    ${rule(61)}
    ${standing ? `<div class="standing standing-${standing.kind}" role="status"><p class="standing-title">${esc(standing.title)}</p><p class="n">${esc(standing.line)}</p></div>` : ''}
    ${f.note && noteLabel ? `<div class="voicenote"><p class="label">${esc(noteLabel)}</p><p class="note">“${esc(f.note)}”</p></div>` : ''}
    ${finalInput ? `<p class="final-input notebook-text">${esc(finalInput)}</p>` : ''}
    ${saturday.map((event) => `<p class="n" data-day-event="${esc(event.moment)}">${esc(event.text)}</p>`).join('')}
    ${outcome ? `<p class="n">${esc(outcome)}</p>` : ''}
    ${threads.length > 0 ? `<div class="block threads"><p class="label">What else happened</p>${threads.map((x) => `<p class="n">${esc(x)}</p>`).join('')}</div>` : ''}
    ${phrases ? `<div class="block margin-list"><p class="label">Words she now uses herself · larger words mean more practice</p><div class="phrases">${phrases}</div></div>` : ''}
    ${unasked ? `<div class="block"><p class="label">What she did without your advice</p>${unasked}</div>` : ''}
    <div class="block hands"><p class="label">Trust in the two voices</p>${handsHtml(f)}</div>
    <div class="week-pages">${drafts.map((prior, index) => `<div class="block first-week"><p class="label">${weekLabel[index]}</p>${index > 0 || prior.sent === 'send' ? `<p class="n">${esc(prior.line)}</p>` : ''}${stripHtml(prior, events)}</div>`).join('')}<div class="block current-week"><p class="label">${weekLabel[week - 1]}</p>${stripHtml(f, events)}</div></div>`;
}

/** Two lines whose size shows how the two voices changed over the week. Never a number. */
function handsHtml(f: Final): string {
  const side = (h: { you: number; pull: number }) => {
    const d = h.pull - h.you;
    return d > 0.08 ? 'pencil' : d < -0.08 ? 'you' : 'even';
  };
  const line = (when: string, h: { you: number; pull: number }, then?: { you: number; pull: number }) => {
    const pencil = `<span class="notebook-text other-voice pencil-inline" style="${pencilStyle(h.pull)}">the other voice</span>`;
    const you = `<span class="ink" data-trust="${trustBand(h.you)}">you</span>`;
    const now = side(h);
    const still = then && side(then) === now ? ' still' : '';
    const rel =
      now === 'pencil'
        ? `she${still} trusted ${pencil} more than ${you}`
        : now === 'you'
          ? `she${still} trusted ${you} more than ${pencil}`
          : `she${still} trusted ${pencil} and ${you} about the same`;
    return `<p class="handline">${when}, ${rel}.</p>`;
  };
  const change = s ? trustChangeWords(s.version, f.hands) : undefined;
  return (
    line('On Monday evening', f.hands.start) +
    line('By Saturday', f.hands.end, f.hands.start) +
    (change ? `<p class="handline">${esc(change)}</p>` : '')
  );
}

// ---------- the back page (menu) ----------

function backPage() {
  lab.screen('back page');
  const look = sceneLook();
  const { el, close } = overlay(
    `<section class="backpage" role="dialog" aria-modal="true" aria-label="Game menu">
    <div class="menu-heading"><h2>Game menu${s && screen !== 'title' ? ` · ${esc(DAY_NAMES[s.day]?.slice(0, 3) ?? '')} ${clock(s.card?.openedAt ?? journalMinute(s))}` : ''}</h2><button data-close aria-label="Close game menu">×</button></div>
    <div class="menu-body">
    ${skippedPeopleNotice()}
    ${screen === 'day' ? '<p class="soft small">Time is paused while this menu is open.</p>' : ''}
    ${`<fieldset class="menu-speed"><legend>Pace between moments</legend><p class="caption">Pace changes the time between choices. Steady keeps an even speed.</p>${(['automatic', 'slow', 'steady', 'fast'] as const).map((value) => `<button class="chip" data-speed="${value}" aria-pressed="${pacing === value}">${value.charAt(0).toUpperCase() + value.slice(1)}</button>`).join('')}</fieldset>`}
    <fieldset class="menu-speed" aria-label="Pictures"><legend>Pictures</legend>${(['ink', 'lamp', 'off'] as const).map((value) => `<button class="chip" data-look="${value}" aria-pressed="${look === value}">${value.charAt(0).toUpperCase() + value.slice(1)}</button>`).join('')}</fieldset>
    ${screen === 'day' ? `<button class="row" id="bp-tutorial">${readPref('murmur-tutorial-done') ? 'Replay guide' : 'Show guide'}</button>` : ''}
    <button class="row" id="bp-sound" aria-pressed="${muted}">Mute game sounds</button>
    <button class="row" id="bp-timer" aria-pressed="${noTimer}">No timer</button>
    <button class="row" id="bp-send">Feedback <span aria-hidden="true">▸</span></button>
    <button class="row" id="bp-fullscreen">Full screen</button>
    <button class="row" id="bp-new">New game</button><div id="bp-confirm" hidden><p>Start a new game? This replaces your saved week.</p><button id="bp-confirm-new">Start new game</button><button id="bp-cancel-new">Cancel</button></div>
    ${screen !== 'title' ? '<button class="row" id="bp-title">To the title page</button>' : ''}
    <a class="row" href="/?who=story">All games</a>
    <a class="row" data-leave target="_blank" rel="noopener noreferrer" href="https://human.adamwhite.work/lab/people/">${esc(PEOPLE_ACROSS_GAMES)}</a>
    ${s ? '<button class="row" id="bp-export">Download this run</button>' : ''}
    <div class="menu-footer"><div id="menu-recording"></div><div class="menu-links"><a data-leave target="_blank" rel="noopener noreferrer" href="https://human.adamwhite.work/lab/privacy/">Lab privacy</a><details><summary>For developers</summary><div class="debug-content">
      <h3>Debug</h3>
      <p class="soft small provenance">${s ? `Week ${weekOf(s.day)} · run ${s.seed} · edition ${s.version} · ` : ''}Human Framework ${__HUMAN_FRAMEWORK_VERSION__}</p>
      <label>Seed for next game <input id="debug-seed" inputmode="numeric" pattern="[0-9]*" value="${esc(debugSeed)}" placeholder="Random" /></label>
      <button id="load">Load a playtest run</button><input type="file" id="file" accept="application/json,.json" hidden />
      ${s ? '<button id="bp-replay">Verify replay</button>' : ''}<p id="debug-status" role="status"></p>
      <pre>${esc(diagnosticError)}</pre>
    </div></details></div></div>
    </div>
    <button class="primary" id="bp-close">${screen === 'title' ? 'Close' : 'Resume'}</button>
  </section>`,
    'backpage-wrap',
    () => {
      if (activePanel?.close === close) activePanel = null;
    },
  );
  activePanel = { kind: 'menu', close };
  el.querySelector('#menu-recording')?.append(telemetryToggle(lab));
  el.querySelector<HTMLInputElement>('#debug-seed')?.addEventListener('input', (event) => {
    debugSeed = (event.currentTarget as HTMLInputElement).value;
  });
  bindImport(el.querySelector('#load'), el.querySelector('#file'));
  el.querySelector('#bp-export')?.addEventListener('click', download);
  el.querySelector('#bp-replay')?.addEventListener('click', async () => {
    if (!s) return;
    try {
      const pinned = cloneState(s);
      const rebuilt = await validateRun(pinned);
      required(el.querySelector('#debug-status')).textContent =
        fingerprint(rebuilt) ===
        (isHf4Edition(pinned.version) ? canonicalPersona(pinned) : fingerprint(restoreState(pinned)))
          ? 'Replay matches this run.'
          : 'Replay differs from this run.';
    } catch (error) {
      required(el.querySelector('#debug-status')).textContent = String(error);
    }
  });
  let approvedSave: string | null = null;
  el.querySelector('#bp-new')?.addEventListener('click', () => {
    approvedSave = readPref(SAVE);
    required(el.querySelector<HTMLElement>('#bp-confirm')).hidden = false;
  });
  el.querySelector('#bp-cancel-new')?.addEventListener('click', () => {
    required(el.querySelector<HTMLElement>('#bp-confirm')).hidden = true;
  });
  el.querySelector('#bp-confirm-new')?.addEventListener('click', () => {
    close();
    void newWeek(selectedSeed() ?? randomSeed(), approvedSave);
  });
  el.querySelector('#bp-close')?.addEventListener('click', close);
  el.querySelector('#bp-tutorial')?.addEventListener('click', () => {
    tutorial = 'choice';
    close();
    drawn.sheet = '';
    drawDay();
  });
  el.querySelector('#bp-sound')?.addEventListener('click', (event) => {
    muted = !muted;
    writePref('murmur-warning-muted', muted ? '1' : '0');
    scene?.setSound(!muted);
    (event.currentTarget as HTMLElement).setAttribute('aria-pressed', String(muted));
  });
  el.querySelector('#bp-timer')?.addEventListener('click', (event) => {
    noTimer = !noTimer;
    writePref(NO_TIMER, noTimer ? '1' : '0');
    (event.currentTarget as HTMLElement).setAttribute('aria-pressed', String(noTimer));
    const prompt = app.querySelector('[data-tutorial-target] span');
    if (prompt) prompt.textContent = guideChoiceWords();
    drawStatus();
  });
  el.querySelector('#bp-send')?.addEventListener('click', () => {
    close();
    feedback(true);
  });
  el.querySelector('#bp-title')?.addEventListener('click', () => {
    close();
    writeSave();
    title();
  });
  el.querySelector('#bp-fullscreen')?.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  });
  for (const button of el.querySelectorAll<HTMLButtonElement>('[data-speed]'))
    button.addEventListener('click', () => {
      pacing = button.dataset.speed as typeof pacing;
      for (const item of el.querySelectorAll('[data-speed]'))
        item.setAttribute('aria-pressed', String(item === button));
    });
  for (const button of el.querySelectorAll<HTMLButtonElement>('[data-look]'))
    button.addEventListener('click', () => {
      const next = button.dataset.look as Look;
      writePref(SCENE_LOOK, next);
      scene?.setLook(next);
      for (const item of el.querySelectorAll('[data-look]'))
        item.setAttribute('aria-pressed', String(item === button));
    });
}

async function compactRun() {
  const run = exportRun();
  return run ? compactNotebook(run) : null;
}
function exportRun() {
  if (!s) return null;
  return {
    game: 'murmur',
    version: s.version,
    seed: s.seed,
    inputs: s.inputs,
    state: cloneState(s),
    oneCast: s.oneCast ?? [],
  };
}

function downloadNotebook(value: string, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([value], { type: 'application/json' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function download() {
  const ex = exportRun();
  if (!ex || !s) return;
  const blob = new Blob([JSON.stringify(ex)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `two-voices-${s.seed}-week${weekOf(s.day)}-${(DAY_NAMES[s.day] ?? 'day').toLowerCase()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- phone niceties ----------

async function requestWake() {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> };
    };
    if (nav.wakeLock && !wake) wake = await nav.wakeLock.request('screen');
  } catch {}
}
function releaseWake() {
  wake?.release().catch(() => {});
  wake = null;
}
function pauseDay() {
  if (screen !== 'day' || waitingToResume) return;
  waitingToResume = true;
  holdClock();
}
window.addEventListener('blur', pauseDay);
window.addEventListener('pagehide', () => {
  pauseDay();
  writeSave();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseDay();
    writeSave();
    cancelAnimationFrame(raf);
    return;
  }
  if (s && screen === 'day') {
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(frame);
    drawStatus();
    requestWake();
  }
});

// ---------- automated playtesters ----------

/**
 * `window.__murmur`. `say` answers the open card; `quiet` says nothing on it, at once; `next` turns the evening page; `skipToCard` lets an open card
 * close in silence, then runs to the next card (or the evening). With `fast` on, nothing waits on real time:
 * gaps are skipped at once and cards stay open until answered or skipped.
 */
export const tester = {
  async flushSave() {
    await latestSave;
  },
  get ready() {
    return startupReady;
  },
  get state(): GameState | null {
    return s;
  },
  get fast(): boolean {
    return fast;
  },
  set fast(v: boolean) {
    fast = v;
  },
  start(seed?: number, version = GAME_VERSION) {
    ++loadGeneration;
    // The documented tester start is an explicit fresh authored run, never an automatic arrival.
    invalidateContinuity();
    adoptSaveAuthority(readPref(SAVE));
    s = newGame(seed ?? selectedSeed() ?? randomSeed(), version);
    carry = 0;
    void gateContinuity(recordingState(s));
    writeSave();
    enter();
    return s;
  },
  view(): CardView | null {
    return s?.card ? currentView() : null;
  },
  say(option: string, insist = false) {
    return sayIt(option, insist);
  },
  quiet() {
    return hush();
  },
  next() {
    nextDay();
    return s;
  },
  skipToCard() {
    if (!s) return null;
    if (s.phase === 'day') {
      const advanced = tryAdvance((state) => {
        while (state.card) step(state);
        runToCard(state);
      });
      if (!advanced) return s;
      writeSave();
    }
    if (s.phase === 'day') {
      if (!app.querySelector('.day')) day();
      else drawDay();
    } else enter();
    return s;
  },
};
