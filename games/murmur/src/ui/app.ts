import { canonicalPersona } from '@adam0white/lab-client';
import { is016Text, requireCurrentEdition, START_FRESH, trustBand } from '../sim/edition.ts';
/**
 * The Two Voices UI: plain DOM over the pure sim. The UI reads state and queues inputs; it never changes the sim
 * directly. Real time drives sim minutes, continuously: fast between cards (dead time skipped quickly), strongly
 * slowed while a card is open (never a hard pause), then a short readable beat after each answer.
 */

import { PEOPLE_ACROSS_GAMES, telemetryNotice, telemetryToggle } from '@adam0white/lab-kit';
import { homePlay } from '../../../../experiments/kit/home.js';
import { MIDDLING } from '../campaign/call/rules.ts';
import { bothFinished, hasPlayedCall, keepFinished, loadCall } from '../campaign/call/save.ts';
import { castIntroduction } from '../sim/canonical-cast.ts';
import { LABEL, PULL, YOU } from '../sim/dilan-content.ts';
import {
  anotherWeek,
  type CardView,
  canAnotherWeek,
  cardView,
  clock,
  ctxOf,
  DAY_NAMES,
  fingerprint,
  GAME_VERSION,
  insistCarries,
  isEdition,
  newGame,
  nextCardAt,
  queueInput,
  replay,
  runToCard,
  step,
  trustOf,
  weekdayOf,
  weekOf,
} from '../sim/game.ts';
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
import type { CallOptions } from './call.ts';
import { callAtAddress } from './call-address.ts';
import { freshCanonicalWeek } from './cast-chapter.ts';
import { castNotices } from './cast-notices.ts';
import { aboutYouWords, choicesThatLedHere, weekReflection } from './choices.ts';
import { gateContinuity, installContinuity, invalidateContinuity } from './continuity.ts';
import { required } from './dom.ts';
import { showFeedback } from './feedback.ts';
import { gameMenuSections } from './game-menu.ts';
import type { MonthRecorder } from './halil.ts';
import { HALIL_ANNOUNCED } from './halil-announced.ts';
import {
  doneLine,
  journalLines,
  journalMinute,
  liveRecords,
  type MomentRecord,
  pullInsisted,
} from './journal.ts';
import { lab } from './lab.ts';
import { labRun } from './lab-run.ts';
import { calendarDay, expandNotebook, savedLocation } from './notebook.ts';
import { checkpoint, initOneCast, recordingState, validateRun } from './one-cast.ts';
import { PAGE_GUARD_MS, pageControls, readingEnd } from './page-controls.ts';
import {
  answerThoughts,
  answerVoice,
  attributedWords,
  cardThought,
  choiceWords,
  conversationWords,
  finalInputWords,
  finalNoteLabel,
  followedWords,
  intentionWords,
  noteWords,
  playScreenName,
  quotedWords,
  sceneWords,
  sentenceWords,
  sharedWillingnessWords,
  trustShiftWords,
  trustStory,
  willingness,
  willingnessWords,
  yourVoiceWords,
} from './presentation.ts';
import { dayRecap, type RecapEvent, recapEvents, recapLabel, recapThreads } from './recap.ts';
import { pullWords } from './remembered.ts';
import { otherChoiceWords, replyWords } from './reply.ts';
import { actForAnswer, type Look, mountScene, type SceneHandle, sceneForMoment } from './scene/scene.ts';
import { openSecondWeek } from './second-week.ts';
import { notebookTally } from './tally.ts';
import { bindPeople, halilScene, PREMISE, peopleHtml, titleScene } from './title.ts';
import { openWeekFile, type WeekFile, weekFile } from './week-file.ts';
import {
  keepOnlyCopy,
  OLD_WEEK_KEY,
  openWeek,
  packWeek,
  readLog,
  storeCopy,
  WEEK_KEY,
  weekLog,
} from './week-save.ts';

declare const __HUMAN_FRAMEWORK_VERSION__: string;

let diagnosticError = '';

const SAVE = WEEK_KEY;
/** Real seconds an open card lasts (its whole window). */
const CARD_SECONDS = 64;
/** Real seconds after an answer when the clock runs slowly, so her words can be read. */
const READ_SECONDS = 3;
/** The next moment waits until what came of a choice can be read: two seconds, and a third of one for each word. */
const readHold = (words: number) => clamp(2 + words / 3, READ_SECONDS, 12);
/** Between cards: the remaining gap shrinks with this time constant (s), never slower than GAP_FLOOR min/s. */
const GAP_TAU = 1.8;
const GAP_FLOOR = 15;
const STEADY_MINUTES_PER_SECOND = 50;
/** How long the day's last answer stays before the evening page turns (ms). */
const TURN_MS = 3000;
const HOLD_MS = 600;
let notice: HTMLElement | null | undefined;
function placeNotice(host: HTMLElement, readingCall = false) {
  if (notice === undefined) {
    notice = telemetryNotice(undefined, readingCall ? { preservation: 'preserve' } : undefined);
    if (readingCall && notice) notice.textContent = 'Your choices on this call stay on this device.';
    for (const property of ['font', 'color', 'background', 'border', 'padding'])
      notice?.style.removeProperty(property);
  }
  if (notice) host.append(notice);
  return notice;
}

/** Let the shared notice finish its once-per-device check and paint before starting a recording. */
async function showDeepLinkNotice(readingCall: boolean) {
  const placeholder = app.querySelector<HTMLElement>('[data-first-notice]');
  const host = placeholder?.parentElement ?? app;
  placeholder?.remove();
  const mounted = placeNotice(host, readingCall);
  if (!mounted) return;
  await new Promise<void>((resolve) => {
    const changed = () => {
      if (mounted.isConnected && mounted.style.visibility === 'hidden') return;
      watch.disconnect();
      if (!mounted.isConnected) resolve();
      else requestAnimationFrame(() => setTimeout(resolve, 0));
    };
    const watch = new MutationObserver(changed);
    watch.observe(host, { childList: true, attributes: true, subtree: true });
    changed();
  });
}

const app = document.getElementById('app') as HTMLElement;
let s: GameState | null = null;
let month: MonthRecorder | null = null;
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
let guardedResult: { button: HTMLButtonElement; ready: () => boolean } | null = null;
let resultReading: ReturnType<typeof readingEnd> | null = null;
let heldChoice: { at: number; finish: () => void; cancel: () => void } | null = null;
let pressGeneration = 0;
let screen: 'title' | 'day' | 'evening' | 'end' = 'title';
let feedbackOpen = false;
// Presentation preference only; never saved or passed to the simulation.
let raf = 0;
let last = 0;
let carry = 0;
let answeredAt = -1e9;
/** Seconds the answer just given stays up before time moves on by itself. */
let holdSeconds = READ_SECONDS;
let turnAt = 0;
let view: { key: string; v: CardView } | null = null;
let scene: SceneHandle | null = null;
/** Halil's room on the title page, beside hers. */
let secondScene: SceneHandle | null = null;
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

installContinuity(
  () => recordingState(s),
  () => checkpoint(s, saveWithCopy),
);

// ---------- save ----------

/** The week being played, by the name its log and its copy share. */
let weekId = '';
let latestSave: Promise<void> | null = null;
let copyWanted = false;
let saveAuthority: string | null = null;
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

/** Write only over the week this tab loaded, saved, or was given permission to replace. */
function storeLog(raw: string, approved: string | null) {
  if (readPref(SAVE) !== approved) throw new Error('The saved week changed in another tab.');
  localStorage.setItem(SAVE, raw);
}

function writeLog(current: GameState) {
  const raw = JSON.stringify(weekLog(current, weekId, current.phase === 'day' ? carry % 1 : 0));
  storeLog(raw, saveAuthority);
  saveAuthority = raw;
  lab.captureSave(labRun(current));
}

async function copyWeek(current: GameState) {
  const id = weekId;
  const packed = await packWeek(current);
  if (id === weekId) await storeCopy(id, packed);
}

function refuseSave(error: unknown) {
  diagnosticError = `Could not save this input: ${String(error)}`;
  saveWarning = 'This choice could not be saved. Download this run before closing the page.';
  drawSaveWarning();
}

/**
 * The log holds every choice at once. The copy is larger and takes a noticeable part of a second to make late in the
 * story, so it follows at the end of a day and when the page is left. One copy is made at a time.
 */
function writeSave(copy = s?.phase !== 'day') {
  if (!s || failedAdmissions.has(s)) return;
  try {
    writeLog(s);
    saveWarning = '';
    if (copy) {
      copyWanted = true;
      latestSave ??= (async () => {
        while (copyWanted) {
          // Let the page show itself first.
          await new Promise((done) => setTimeout(done, 0));
          copyWanted = false;
          if (s) await copyWeek(s);
        }
      })()
        .catch(refuseSave)
        .finally(() => {
          latestSave = null;
        });
    }
  } catch (error) {
    refuseSave(error);
  }
  drawSaveWarning();
}
const saveWithCopy = () => writeSave(true);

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
  `<header class="top"><span class="when">${when || screen !== 'title' ? `<span class="dayname notebook-text"><span id="dayname" class="long">${s ? DAY_NAMES[s.day] : ''}</span><span id="dayshort" class="short">${s ? DAY_NAMES[s.day]?.slice(0, 3) : ''}</span></span> <span class="clock" id="clock">${s ? (screen === 'evening' ? '· in bed' : screen === 'end' ? '· week is done' : clock(s.minute)) : ''}</span><span class="week-label" id="week-label" ${!s || weekOf(s.day) < 2 ? 'hidden' : ''}> · ${s && weekOf(s.day) === 3 ? 'third' : 'second'} week</span>` : ''}</span><div class="top-controls"><button class="info-btn" id="info" aria-label="Information">i</button><button class="menu-btn" id="menu" aria-label="Game menu">≡</button></div></header>${when ? `<div class="state-strip"><div class="state-time"><span id="state-words" role="status"></span><svg class="timer" viewBox="0 0 300 6" preserveAspectRatio="none" aria-hidden="true" hidden><path id="timer" pathLength="100" d="${wob(2, 3, 298, 3, 1, 1)}"/></svg></div><button class="quiet" id="resume-day" hidden>Resume day</button></div>` : ''}`;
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
  const edition = screen === 'title' ? readLog(readPref(SAVE)) : s;
  const current = is016Text(edition ?? { version: GAME_VERSION });
  const insist = current
    ? '<p>If Dilan goes against the other voice six times in a row in one week, it can insist too.</p>'
    : '';
  const content =
    screen === 'title'
      ? !current
        ? '<h2>Dilan</h2><p>Dilan is thirty-three. She delivers parcels from a courier depot in Istanbul.</p><p>There are two voices in her head. One is yours. The other got there first.</p>'
        : '<h2>Dilan</h2><p>Dilan is thirty-three. She delivers parcels in Istanbul and assigns routes to other drivers.</p><p>There are two voices in her head. One is yours. The other got there first. Tap a choice to suggest it, or say nothing and let Dilan decide.</p>' +
          insist
      : screen === 'day'
        ? [
            '<h2>The two voices</h2>',
            '<p>Tap a choice to suggest it. Press and hold to insist. She can still say no. She may trust your advice less after a hold.</p>',
            '<p>You can insist twice a day. After two holds, every hold counts as a tap.</p>',
            current
              ? '<p>Dilan sometimes puts your advice in her own words or borrows someone else’s. You can whisper the phrase to suggest the choice beside it. It carries a little more weight than a tap. You can use each phrase once a day.</p>'
              : '<p>If Dilan learns a phrase from you, you can sometimes whisper it back to her. It carries a little more weight than a tap. You can use each phrase once a day.</p>',
            insist,
            '<p>The pencil handwriting is the other voice. Choose “Say nothing” to let Dilan decide without your advice.</p>',
            '<p>Read beside “Your voice” to see how open Dilan is to your advice. Check each choice for an exception. When the choices differ, the ones that need a hold or are likely to fail say so.</p>',
            current
              ? '<p>A tick means Dilan chose what you suggested. She can trust both voices at once.</p>'
              : '<p>A tick next to your suggestion means Dilan chose it.</p>',
            '<p>If time runs out, she chooses for herself. Select “No timer” in the Game menu to keep a choice open until you answer.</p>',
            current
              ? '<p>Time passes faster between choices. The time you see includes what Dilan did. Next choice moves the clock to her next choice. It never skips one. After the last choice, End the day opens her evening page.</p>'
              : '<p>Time passes faster between choices. Next choice moves the clock to her next choice. It never skips one. After the last choice, End the day opens her evening page.</p>',
            '<p>Use “Pace and timer” in the Game menu to change the time between choices. The clock pauses here and in the menu.</p>',
            '<p class="desktop-only">Press Shift+Enter to insist on the selected choice.</p>',
          ].join('')
        : screen === 'evening'
          ? '<h2>Her notebook</h2><p>A tick means she did what she planned. She crosses out plans she missed.</p><p>The pencil strokes show how much she wants to do something. Larger phrases are words she has practised more.</p>'
          : '<h2>Saturday</h2><p>Dilan looks back on something she did this week. Open “Look back on the week” for her plans, your choices and how her trust changed.</p><p>Another week continues with the same Dilan.</p>';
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
    getRun: () => s && labRun(s),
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
  const call = callAtAddress();
  const halil = new URLSearchParams(location.search).get('with') === 'halil';
  if (call || halil) await showDeepLinkNotice(call?.keep === null);
  const disclosure = notice?.isConnected ? notice : undefined;
  if (call?.keep !== null) {
    // Install the gate before automatic telemetry obtains a run.
    lab.setPersonaRecording('initializing-history');
    await initOneCast();
    // Do not allow the title's autosend hook to capture a cached continuing run.
    await gateContinuity(recordingState(s));
    lab.trackRun(() => month?.read() ?? (s && labRun(s)), {
      // Separate starts can have the same seed.
      runKey: () => (month ? `halil:${month.key}` : s ? weekId : 'title'),
      getLogs: () => s?.log.slice(-40).map((line) => line.text) ?? [],
    });
  }
  if (call)
    await showCall({
      ...call,
      notice: disclosure,
      bothWays: true,
      // A new page, because this one may have been opened without recording.
      leave: () => location.replace(location.pathname),
      screen: call.keep ? (name) => lab.screen(name) : () => {},
    });
  else if (halil) await playHalil(disclosure);
  else if (!s) title();
  finishStartup();
  // Also for a player who is offline by the time a story ends.
  fetchCampaigns().catch(() => {});
}

function expireToast() {
  const alert = app.querySelector('.toast:not(#save-warning)');
  if (alert) setTimeout(() => alert.remove(), 4000);
}

function destroyScene() {
  cardSizeObserver?.disconnect();
  cardSizeObserver = undefined;
  resultReading?.stop();
  resultReading = null;
  guardedResult = null;
  scene?.destroy();
  scene = null;
  secondScene?.destroy();
  secondScene = null;
}

function siteStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

type Campaigns = typeof import('./campaigns.ts');
let campaigns: Campaigns | null = null;
const fetchCampaigns = async () => {
  campaigns ??= await import('./campaigns.ts');
};
/** Opens at once when they have arrived. Until then the page stays as it is, and any other choice wins. */
async function withCampaigns(open: (arrived: Campaigns) => void): Promise<void> {
  const attempt = loadGeneration;
  if (!campaigns)
    try {
      await fetchCampaigns();
    } catch {
      if (attempt !== loadGeneration) return;
      toast = 'This part did not load. Check your connection, then reload the page.';
      title();
      return;
    }
  if (campaigns && attempt === loadGeneration) open(campaigns);
}

/** Halil's month has its own page, rules and save. Dilan's week is put away first, so nothing of hers is written. */
function playHalil(disclosure?: HTMLElement) {
  loadGeneration++;
  destroyScene();
  cancelAnimationFrame(raf);
  s = null;
  return withCampaigns(({ openHalil }) =>
    openHalil(app, {
      leave: title,
      notice: disclosure?.isConnected ? disclosure : undefined,
      screen: (name) => lab.screen(name),
      track: (run) => {
        month = run;
        if (run) homePlay('murmur', Date.now());
      },
    }),
  );
}

/** The call between the two of them opens by itself once, when both stories have been finished here. */
function playCall(fromTitle = false): boolean {
  const keep = siteStorage();
  const saved = keep && loadCall(keep);
  const before = saved?.before ?? (keep && bothFinished(keep));
  if (!before && !fromTitle) return false;
  void showCall({
    keep: before ? keep : null,
    before: before || MIDDLING,
    variant: saved?.variant,
    leave: title,
    screen: (name) => lab.screen(name),
  });
  return true;
}
function showCall(options: Omit<CallOptions, 'look' | 'sound'>) {
  loadGeneration++;
  destroyScene();
  cancelAnimationFrame(raf);
  s = null;
  return withCampaigns(({ openCall }) =>
    openCall(app, {
      ...options,
      notice: options.notice?.isConnected ? options.notice : undefined,
      look: sceneLook(),
      sound: readPref('murmur-warning-muted') !== '1',
    }),
  );
}

/** A week whose copy this version refused to open. */
let refusedWeek = '';
let openingWeek = false;

async function whileOpeningWeek(
  words: string,
  failure: string,
  retry: () => void,
  open: (attempt: number, status: HTMLElement) => Promise<void>,
) {
  if (openingWeek) return;
  openingWeek = true;
  const attempt = ++loadGeneration;
  try {
    destroyScene();
    cancelAnimationFrame(raf);
    releaseWake();
    screen = 'title';
    app.innerHTML =
      '<div class="page title"><div class="page-body"><p id="opening-week" role="status" tabindex="-1"></p></div></div>';
    const status = required(document.getElementById('opening-week'));
    status.textContent = words;
    status.focus();
    // Wait for a paint. The timeout also lets a background tab finish opening.
    await new Promise<void>((resolve) => {
      const frame = requestAnimationFrame(() => {
        clearTimeout(timeout);
        setTimeout(finish, 0);
      });
      const timeout = setTimeout(finish, 100);
      function finish() {
        clearTimeout(timeout);
        cancelAnimationFrame(frame);
        resolve();
      }
    });
    if (attempt === loadGeneration) await open(attempt, status);
  } catch (error) {
    if (attempt === loadGeneration) {
      void gateContinuity(recordingState(s)).catch(() => {});
      recordFailure(error, failure, retry);
      title();
    }
  } finally {
    openingWeek = false;
  }
}

function title() {
  // Never in front of a message about a week that did not open.
  const callPlayed = hasPlayedCall(siteStorage());
  if (!toast && !refusedWeek && !callPlayed && playCall()) return;
  ++loadGeneration;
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
  const saved = readLog(savedRaw);
  const old = savedRaw !== null ? !saved || saved.id === refusedWeek : readPref(OLD_WEEK_KEY) !== null;
  const showNotice = notice === undefined || notice?.isConnected;
  app.innerHTML = `${header()}<div class="page title"><div class="page-body">
    <h1>Two Voices</h1>
    ${old ? '' : `<p>${PREMISE}</p>`}
    ${toast ? `<div class="${failureRetry ? 'start-error' : 'toast'}" role="alert"><p>${esc(toast)}</p>${failureRetry ? '<div class="failure-actions"><button id="start-retry">Try again</button><button id="start-feedback">Feedback</button></div>' : ''}</div>` : ''}
    </div>
    <div class="title-spacer" id="title-spacer"></div>
    ${old && !HALIL_ANNOUNCED ? '' : `<div class="title-pictures"><div class="title-scene" id="title-scene"></div>${HALIL_ANNOUNCED ? '<div class="title-scene" id="title-scene-halil"></div>' : ''}</div>`}
    ${peopleHtml(
      old
        ? {
            about: `<p id="old-week">${saved ? 'This saved week can’t be opened any more.' : START_FRESH}</p>`,
            actions: '<button class="primary" id="confirm-new">Start a new week</button>',
          }
        : {
            actions: `${saved ? `<button class="primary" id="cont">Resume · ${esc(calendarDay(saved.minute).slice(0, 3))} ${clock(saved.minute)}</button>` : ''}
      <button class="${savedRaw === null ? 'primary' : ''}" id="new">${savedRaw === null ? 'Start' : 'New game'}</button>
      <div id="new-confirm" hidden><p>Start a new game? This replaces your saved notebook.</p><div class="confirm-actions"><button id="confirm-new">Start new game</button><button id="cancel-new">Cancel</button></div></div>`,
          },
      `${callPlayed ? '<button class="row" id="call">The phone call between Dilan and Halil</button>' : ''}
      ${old ? '' : '<button class="row" id="other-ways">Other ways to begin <span aria-hidden="true">▸</span></button>'}`.trim(),
      siteStorage(),
    )}</div>`;
  bindPeople(app, () => playHalil(), siteStorage());
  document.getElementById('call')?.addEventListener('click', () => playCall(true));
  const picture = document.getElementById('title-scene');
  const his = document.getElementById('title-scene-halil');
  // Silent: the room's sounds belong to play.
  const quietly = { look: sceneLook(), reducedMotion: reducedMotion.matches, sound: false };
  if (his) {
    secondScene = mountScene(his, quietly);
    secondScene.show(halilScene());
  }
  if (picture) {
    scene = mountScene(picture, quietly);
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
  if (showNotice) placeNotice(required(document.getElementById('title-spacer')));
  const resume = () => {
    if (!saved) return;
    void whileOpeningWeek(
      'Opening your week…',
      'We could not resume your saved week. Your saved week is still here.',
      resume,
      async (attempt, status) => {
        const loaded = await openWeek(saved, (day) => {
          status.textContent = `Opening your week… ${DAY_NAMES[day] ?? ''}`;
        });
        if (attempt !== loadGeneration) return;
        if (!loaded) {
          refusedWeek = saved.id;
          title();
          return;
        }
        invalidateContinuity();
        await gateContinuity(recordingState(loaded));
        if (attempt !== loadGeneration) return;
        s = loaded;
        weekId = saved.id;
        saveAuthority = savedRaw;
        saveWarning = '';
        enter();
        carry = saved.clockFraction;
        drawStatus();
      },
    );
  };
  document.getElementById('cont')?.addEventListener('click', resume);
  let approvedSave: string | null = null;
  document.getElementById('new')?.addEventListener('click', () => {
    if (openingWeek) return;
    approvedSave = readPref(SAVE);
    if (approvedSave === null) void newWeek(selectedSeed() ?? randomSeed(), approvedSave);
    else {
      required(document.getElementById('new-confirm')).hidden = false;
      required(document.getElementById('new')).hidden = true;
    }
  });
  document
    .getElementById('confirm-new')
    ?.addEventListener('click', () => newWeek(selectedSeed() ?? randomSeed(), old ? savedRaw : approvedSave));
  document.getElementById('cancel-new')?.addEventListener('click', () => {
    required(document.getElementById('new-confirm')).hidden = true;
    required(document.getElementById('new')).hidden = false;
  });
  document.getElementById('other-ways')?.addEventListener('click', () => {
    if (openingWeek) return;
    const { el } = overlay(
      `<section class="other-ways" role="dialog" aria-modal="true" aria-label="Other ways to begin">
        <button data-close>Back to the game</button><h2>Other ways to begin</h2>
        <button id="second">Begin at the second week</button>
        <p>Her first week is played for you. You start on Monday of the second week.</p>
        <div id="second-confirm" hidden><p>Start a new game? This replaces your saved notebook.</p><button id="second-confirm-new">Start new game</button><button id="second-cancel">Cancel</button></div>
        ${saved ? `<p>${esc(savedLocation(saved))}</p>` : ''}
        <p>${esc(castIntroduction())}</p>
        <p>People from other games can bring their earlier choices here if they’re free to join.</p>
        ${credit()}
      </section>`,
      'backpage-wrap other-ways-overlay',
    );
    let approved: string | null = null;
    el.querySelector('#second')?.addEventListener('click', () => {
      if (openingWeek) return;
      approved = readPref(SAVE);
      if (approved !== null) required(el.querySelector<HTMLElement>('#second-confirm')).hidden = false;
      else void beginSecondWeek(null);
    });
    el.querySelector('#second-confirm-new')?.addEventListener('click', () => beginSecondWeek(approved));
    el.querySelector('#second-cancel')?.addEventListener('click', () => {
      required(el.querySelector<HTMLElement>('#second-confirm')).hidden = true;
    });
  });
}

function beginSecondWeek(approved: string | null, seed = selectedSeed() ?? undefined) {
  return whileOpeningWeek(
    'Her first week is being played…',
    approved === null
      ? 'We could not start the second week. Try again.'
      : 'We could not start the second week. Your saved week is still here.',
    () => void beginSecondWeek(approved, seed),
    async (attempt) => {
      const { next, packed } = await openSecondWeek(seed);
      if (attempt !== loadGeneration) return;
      invalidateContinuity();
      await gateContinuity(recordingState(next));
      if (attempt === loadGeneration) await beginWeek(next, approved, packed);
    },
  );
}

function newWeek(seed: number, approved: string | null, version = GAME_VERSION) {
  return whileOpeningWeek(
    'Opening a new week…',
    approved !== null
      ? 'We could not start a new game. Your saved week is still here.'
      : 'We could not start the game. You can try again or send Feedback.',
    () => void newWeek(seed, approved, version),
    async (attempt) => {
      invalidateContinuity();
      // Only creation may inspect the shelf. A loaded run never changes underneath play.
      const localDevelopment = ['localhost', '127.0.0.1'].includes(location.hostname);
      const next = localDevelopment
        ? newGame(seed, version)
        : await freshCanonicalWeek(seed, () => attempt === loadGeneration, version);
      if (attempt !== loadGeneration) return;
      runToCard(next);
      if (localDevelopment) next.castScope = 'local';
      await gateContinuity(recordingState(next));
      if (attempt === loadGeneration) await beginWeek(next, approved);
    },
  );
}

/** The copy comes first, so there is never a log without one. The week being replaced keeps its own until then. */
async function beginWeek(next: GameState, approved: string | null, prepared?: Uint8Array<ArrayBuffer>) {
  const attempt = loadGeneration;
  const id = crypto.randomUUID();
  let refused: unknown;
  try {
    await storeCopy(id, prepared ?? (await packWeek(next)));
  } catch (error) {
    if (prepared) throw error;
    refused = error;
  }
  if (attempt !== loadGeneration) return;
  const raw = JSON.stringify(weekLog(next, id, 0));
  const previous = s;
  const previousId = weekId;
  let saved = false;
  try {
    if (prepared) {
      // The second-week start replaces the old log only after its new page is ready.
      s = next;
      weekId = id;
      enter();
    }
    storeLog(raw, approved);
    saved = true;
  } catch (error) {
    if (prepared) {
      s = previous;
      weekId = previousId;
      throw error;
    }
    refused = error;
  }
  s = next;
  weekId = id;
  saveAuthority = approved;
  carry = 0;
  saveWarning = '';
  warnedCard = '';
  if (saved) {
    saveAuthority = raw;
    lab.captureSave(labRun(next));
  }
  if (refused) refuseSave(refused);
  if (prepared) drawSaveWarning();
  else enter();
  if (saved && !refused) forgetOldWeeks();
}

/** The week just saved has replaced every earlier one on this device. */
function forgetOldWeeks() {
  void keepOnlyCopy(weekId).catch(() => {});
  for (const key of Object.keys(localStorage))
    if (key === OLD_WEEK_KEY || key.startsWith('murmur-held-cast')) localStorage.removeItem(key);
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
      const ex = (
        parsed && ('format' in parsed || parsed.state) ? await expandNotebook(parsed) : parsed
      ) as WeekFile & { state?: GameStateSnapshot };
      if (typeof ex.seed !== 'number' || !Array.isArray(ex.inputs)) throw new Error('not a run');
      const version = ex.version ?? ex.state?.version ?? '';
      requireCurrentEdition(version);
      if (!isEdition(version) || (ex.version && ex.state?.version && ex.version !== ex.state.version))
        throw new Error('unknown or conflicting edition');
      if (
        ex.state &&
        (ex.seed !== ex.state.seed || JSON.stringify(ex.inputs) !== JSON.stringify(ex.state.inputs))
      )
        throw Error('Conflicting notebook prefix.');
      let r: GameState;
      let same: boolean | undefined;
      if (ex.state) {
        // This plays the notebook again and compares the complete state.
        r = await validateRun(ex.state);
        same = fingerprint(r) === canonicalPersona(ex.state);
      } else ({ s: r, same } = await openWeekFile({ ...ex, version }));
      const note =
        same === undefined
          ? 'The saved run was replayed.'
          : same
            ? 'The saved run was replayed. It matches the file.'
            : 'The saved run was replayed, but it differs from the file.';
      if (attempt !== loadGeneration) return;
      const approved = readPref(SAVE);
      const load = async () => {
        invalidateContinuity();
        r.fileHistory = true;
        if (r.cast) {
          r.castScope = 'file';
          r.castHeadScopes = {};
        }
        await gateContinuity(recordingState(r), false);
        if (attempt !== loadGeneration) return;
        toast = note;
        await beginWeek(r, approved);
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
  lab.screen(playScreenName(s.day));
  homePlay('murmur', Date.now());
  requestWake();
  drawn = { log: '', sheet: '' };
  renderedCard = '';
  cardVisibleAt = null;
  app.innerHTML = `<div class="day" id="dayroot">
    ${header(true, true)}
    ${toast ? `<div class="toast" id="toast">${esc(toast)}</div>` : ''}
    <div class="day-scene" id="day-scene"></div>
    <div class="journal" id="journal" role="region" aria-label="Journal" tabindex="0"></div>
    <div class="sr-only" id="journal-live" aria-live="polite" aria-atomic="true"></div>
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

/** Slow keeps an answer up for twice as long, and Fast for half. */
const reading = (nowMs: number) =>
  (nowMs - answeredAt) / 1000 < holdSeconds / { automatic: 1, slow: 0.5, steady: 1, fast: 2 }[pacing];

/** What came of the choice is on the page with the choice. The clock goes to the end of it, and no further. */
function showResult() {
  if (!s) return;
  const a = s.answer;
  const done = a && s.log.find((l) => l.who === 'narrator' && l.at >= a.at);
  const next = nextCardAt(s);
  if (done && s.phase === 'day' && !s.card && (next === null || done.at < next))
    tryAdvance((state) => {
      while (state.phase === 'day' && !state.card && state.minute < done.at) step(state);
    });
  const words = [a ? replyWords(s, a) : '', done ? conversationWords(s, done.text, done.at) : '']
    .join(' ')
    .trim();
  holdSeconds = readHold(words.split(/\s+/u).length);
}

/** Sim minutes per real second, now. */
function rate(nowMs: number): number {
  if (!s) return 0;
  if (s.card) {
    const win = s.card.closesAt - s.card.openedAt;
    // The card closes on the window's last step: `win` steps after the one that opened it.
    return win / CARD_SECONDS;
  }
  if (reading(nowMs)) return 0;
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
  if (guardedResult?.ready()) {
    guardedResult.button.disabled = false;
    guardedResult = null;
  }
  const unreadResult = resultReading?.unread() && !fast;
  if (
    document.hidden ||
    menuPausedAt !== null ||
    failedAdmissions.has(s) ||
    unreadResult ||
    (tutorial === 'result' && s.phase === 'day' && s.answer && !s.card)
  ) {
    if (unreadResult && menuPausedAt === null && !document.hidden) answeredAt = t;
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
      carry += dt * rate(t) * (s.card ? 1 : { automatic: 1, slow: 0.5, steady: 1, fast: 2 }[pacing]);
      while (carry >= 1 && s.phase === 'day') {
        carry -= 1;
        const had = !!s.card;
        if (!tryAdvance(step)) break;
        if (had && !s.card) {
          if (records().at(-1)?.quiet === 'timeout') scene?.act('timeout');
          if (tutorial === 'choice') tutorial = 'result';
          answeredAt = t;
          carry = 0;
          showResult();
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
  const at = s.card?.openedAt ?? journalMinute(s);
  const dayName = is016Text(s) ? calendarDay(at) : (DAY_NAMES[s.day] ?? '');
  if (dn) dn.textContent = dayName;
  const ds = document.getElementById('dayshort');
  if (ds) ds.textContent = dayName.slice(0, 3);
  if (ck) ck.textContent = clock(at);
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
    if (j && !resultReading) j.scrollTop = j.scrollHeight;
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
  const current = s && is016Text(s);
  const followedPull = current && s && record.answer.pullWon && pullInsisted(s, record);
  const yours = record.said
    ? `You ${record.insisted ? 'insisted on' : record.answer.whispered ? 'whispered' : 'suggested'} ${esc(quotedWords(record.answer.whispered ? sentenceWords(record.answer.whispered) : record.said.ink))}${record.said.id === record.chosen.id ? ' ✓' : followedPull ? '' : esc(otherChoiceWords(record))}`
    : `You said nothing${record.quiet === 'timeout' ? ' because time ran out' : ''}. She chose ${esc(quotedWords(record.chosen.ink))}`;
  const a = record.answer;
  const result = followedPull
    ? ` The other voice insisted. She went with it.${record.said && a.said !== a.chosen ? ` She chose ${esc(quotedWords(record.chosen.ink))}` : ''}`
    : '';
  const pending =
    current && !record.completed && a.chosen !== 'none'
      ? record.moment === 'dinner-3' && a.chosen !== 'home'
        ? ' Dilan sits down for dinner.'
        : ['bus-8', 'bus-10'].includes(record.moment) && a.chosen === 'call'
          ? ' Dilan dials Mum’s number.'
          : ''
      : '';
  const reply = s && !followedPull ? replyWords(s, a) : undefined;
  const shift =
    record.trustBefore === undefined || record.trustAfter === undefined
      ? undefined
      : trustShiftWords(record.trustBefore, record.trustAfter);
  const holdHint =
    !followedPull &&
    s &&
    a.said &&
    a.said !== a.chosen &&
    !a.insisted &&
    insistCarries(s) &&
    !s.inputs.some((i) => i.kind === 'say' && i.insist) &&
    records().find((r) => r.answer.said && r.answer.said !== r.answer.chosen)?.answer.at === a.at;
  return `<p class="record-yours">${yours}${result}${pending}</p>${reply ? `<p class="voice-label" data-voice="dilan">${answerVoice('dilan')}</p><p class="record-reply her notebook-text">${esc(quotedWords(sentenceWords(reply)))}</p>` : ''}${shift ? `<p class="trust-shift">${esc(shift)}</p>` : ''}${holdHint ? '<p class="hint">Next time, hold a choice to insist. It can cost trust.</p>' : ''}${thoughtHtml(a)}${a.learned ? `<p class="margin notebook-text">${current ? 'She remembers your advice this way:' : 'She keeps these words in mind:'} ${esc(quotedWords(sentenceWords(a.learned)))}</p>` : ''}`;
}

/** Long enough for a screen reader to take an announcement from the live region. */
const ANNOUNCED_MS = 1500;

function drawJournal(lines: LogLine[]) {
  if (!s) return;
  const el = document.getElementById('journal');
  if (!el) return;
  const scenes = lines.filter((l) => l.who === 'scene').map((l) => l.at);
  const past = new Map(records().map((record) => [record.sceneAt, record]));
  // The card's own words were read a moment ago. They come back to the journal with the next card.
  const answered = !s.card && answeredAt > 0 ? s.answer : null;
  const justRead = answered
    ? records().find((r) => r.answer.at === answered.at && r.quiet !== 'timeout')
    : undefined;
  const entries: { key: string; html: string; read?: boolean; result?: boolean }[] = [];
  for (const l of lines) {
    const read = l.at === justRead?.sceneAt && (l.who === 'scene' || l.who === 'pull');
    const key = `line:${s.log.indexOf(l)}`;
    if (l.who === 'scene') {
      const next = scenes.find((x) => x > l.at) ?? Number.POSITIVE_INFINITY;
      const record = past.get(l.at);
      const away = record ? record.quiet === 'timeout' : !actedOn(l.at, next);
      const stamp = /^\d\d:\d\d/.test(l.text) ? '' : `<span class="jt">${clock(l.at)}</span> `;
      entries.push({
        key,
        read,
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
          entries.push({
            key: `record:${record.sceneAt}:${role}:${index}`,
            html: paragraph.outerHTML,
            result: record.answer.at === answered?.at,
          });
        }
      }
    } else {
      const html =
        l.who === 'pull'
          ? `<p class="voice-label" data-voice="other">${answerVoice(l.who)}</p><p class="jl ${past.get(l.at)?.answer.borrowed ? 'borrowed' : 'pencil other-voice'}">${esc(pullWords(s, l.text, l.at))}</p>`
          : l.who === 'dilan'
            ? `<p class="voice-label" data-voice="dilan">${answerVoice(l.who)}</p><p class="jl notebook-text her">${esc(quotedWords(sentenceWords(l.text)))}</p>`
            : `<p class="jl ${l.who === 'you' ? 'yours' : 'n'}"><span class="jt">${clock(l.at)}</span> ${esc(l.who === 'narrator' ? conversationWords(s, l.text, l.at) : l.text)}</p>`;
      entries.push({ key, html, read, result: !read && !!answered && l.at >= answered.at });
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
      if (!initial && !entry.read) {
        node.classList.add('journal-new');
        node.addEventListener('animationend', () => node?.classList.remove('journal-new'), { once: true });
        announcements.push(node.textContent ?? '');
      }
    }
    node.hidden = entry.read === true;
    node.toggleAttribute('data-result-line', entry.result === true);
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
  if (!resultReading) el.scrollTop = el.scrollHeight;
}

function choiceAvailable(at = performance.now()) {
  return cardVisibleAt !== null && at - cardVisibleAt >= PAGE_GUARD_MS;
}

const guideChoiceWords = () =>
  noTimer
    ? '↓ Guide Dilan’s week. Tap a choice or say nothing to let her decide without your advice.'
    : s && !is016Text(s)
      ? '↓ Guide Dilan’s week. Tap a choice. Time out: she decides without your advice.'
      : '↓ Tap a choice. The timer runs during the guide. If it runs out, she decides without your advice.';

function drawSheet() {
  if (!s) return;
  const el = document.getElementById('sheet');
  if (!el) return;
  guardedResult = null;
  resultReading?.stop();
  resultReading = null;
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
    el.className = 'sheet open';
    el.innerHTML = cardHtml(v);
    if (newMoment && scene) {
      const at = sceneForMoment(
        v.id,
        v.id === 'bus-17' && is016Text(s) && s.flags.w3?.route === 'family' ? 'aylin' : v.place,
      );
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
    bindCardReading(el);
    return;
  }
  el.className = 'sheet';
  const canAdvance = s.answer && journalLines(s).some((line) => line.who === 'scene');
  // After the day's last choice the same button goes to her evening page, or to the end of the week.
  const onward =
    s.phase === 'day' && nextCardAt(s) !== null
      ? 'Next choice'
      : weekdayOf(s.day) === 6
        ? 'End the week'
        : 'End the day';
  el.innerHTML =
    skippedPeopleNotice() +
    (canAdvance ? `<button class="primary" id="hurry" disabled>${onward}</button>` : gapHtml());
  if (tutorial === 'result' && s.answer) {
    el.insertAdjacentHTML(
      'afterbegin',
      `<p class="tutorial-prompt" data-tutorial-consequence>Read ${is016Text(s) ? 'what Dilan did' : 'Dilan’s answer'} above. <button data-tutorial-skip>Skip guide</button></p>`,
    );
    el.querySelector('[data-tutorial-skip]')?.addEventListener('click', finishTutorial);
  }
  const next = el.querySelector<HTMLButtonElement>('#hurry');
  if (!next) return;
  if (tutorial === 'result' && s.answer) next.classList.add('tutorial-target');
  const controls = pageControls();
  guardedResult = { button: next, ready: controls.ready };
  const journal = required(document.getElementById('journal'));
  const first = journal.querySelector<HTMLElement>('[data-result-line]');
  if (first) {
    // Earlier entries remain accessible by scrolling back. Start at the first line of this answer.
    journal.scrollTop = Math.max(
      0,
      journal.scrollTop + first.getBoundingClientRect().top - journal.getBoundingClientRect().top - 16,
    );
  } else journal.scrollTop = journal.scrollHeight;
  resultReading = readingEnd(journal);
  controls.bind(
    next,
    () => {
      if (!s || s.card) return;
      if (tutorial === 'result') finishTutorial();
      if (s.phase !== 'day') {
        resultReading?.stop();
        resultReading = null;
        turnAt = 1;
        return;
      }
      carry = 0;
      if (!tryAdvance(runToCard)) return;
      writeSave();
      drawDay();
    },
    () => menuPausedAt === null && !document.hidden,
  );
}

function cardHtml(v: CardView): string {
  if (!s) return '';
  const current = is016Text(s);
  const recalled = cardThought(s, v);
  const tYou = trustOf(s, YOU);
  const tPull = trustOf(s, PULL);
  const trust = trustBand(tYou);
  const capped = v.holdsLeft === 0;
  const holdLimit = capped ? 'Both holds used today. Holding now counts as a tap.' : '';
  const pull = pullWords(s, v.pullLine, s.card?.openedAt ?? s.minute);
  const resolve = v.resolve
    ? `<p class="resolve" title="More pencil strokes mean she wants to do this more.">${tally(v.resolve.marks, v.id.length)}<span class="notebook-text">${esc(intentionWords(s, v.resolve.label))}</span></p>`
    : '';
  const forecast = v.forecast ? `<p class="thought notebook-text">${esc(v.forecast)}</p>` : '';
  const options = v.options.map((option) => ({
    ...option,
    willingness: willingness(option.lean, option.pushed, capped),
  }));
  const whisperWillingness = v.whisper && willingness(v.whisper.lean, v.whisper.lean);
  const firstWillingness = options[0]?.willingness;
  const shared =
    (!whisperWillingness || whisperWillingness === firstWillingness) &&
    options.every((option) => option.willingness === firstWillingness)
      ? firstWillingness
      : undefined;
  const description = [shared && 'shared-willingness', capped && 'hold-limit'].filter(Boolean).join(' ');
  const describedBy = description ? `aria-describedby="${description}"` : '';
  const opts = options
    .map(
      (o) =>
        `<button class="opt" data-o="${esc(o.id)}" aria-keyshortcuts="Shift+Enter" ${describedBy} title="${holdLimit || 'Tap to suggest. Hold or press Shift+Enter to insist.'}"><span class="fill"></span><span class="ink" data-trust="${trust}">${esc(choiceWords(o.ink))}</span>${shared || (!current && o.willingness === 'tap') ? '' : `<span class="lean">${willingnessWords(o.lean, o.pushed, capped)}</span>`}</button>`,
    )
    .join('');
  const phrase = v.whisper && esc(quotedWords(sentenceWords(v.whisper.phrase)));
  const whisperLabel = current
    ? `Whisper ${phrase} · ${esc(choiceWords(options.find((o) => o.id === v.whisper?.option)?.ink ?? ''))}`
    : `Whisper a phrase she learned: ${phrase}`;
  const whisper = v.whisper
    ? `<button class="whisper" id="whisper" data-o="${esc(v.whisper.option)}" ${shared ? 'aria-describedby="shared-willingness"' : ''}><span class="whisper-words">${whisperLabel}</span>${shared || whisperWillingness === 'tap' ? '' : `<span class="lean">${willingnessWords(v.whisper.lean, v.whisper.lean)}</span>`}</button>`
    : '';
  const words = sceneWords(s, v.scene, s.card?.openedAt ?? s.minute);
  return `<div class="card">
    <div class="card-reading">
      <div class="card-text" id="card-text" role="region" aria-label="Scene" tabindex="0">
        <div class="card-copy">
          <p class="scene">${esc(words)}</p>
          ${resolve}${forecast}${recalled ? `<p class="stayed notebook-text">${esc(attributedWords(recalled))} <span class="who">she thinks.</span></p>` : ''}
          ${v.borrowed ? `<p class="hint">${current ? 'If you say nothing, the other voice can sound like you.' : 'The other voice can use your words if you stay quiet.'}</p>` : ''}
          ${v.hint && tutorial === 'off' && insistCarries(s) ? `<p class="hint">${esc(current && v.hint === 'Press and hold an option to insist.' ? 'A tap suggests. Hold only if you want to insist.' : v.hint)}</p>` : ''}
        </div>
      </div>
    </div>
    <p class="pull notebook-text other-voice" style="${pencilStyle(tPull, 6)}">${v.pullInsists ? '<span data-voice="other">The other voice insists. </span>' : '<span class="sr-only" data-voice="other">Other voice. </span>'}${esc(pull)}</p>
    <div class="opts card-actions"><div class="your-head"><p class="voice-label your-label" data-voice="you">Your voice</p>
      <p class="voice-trust" ${shared ? 'id="shared-willingness"' : ''} data-level="${trust}">${shared ? sharedWillingnessWords[shared] : yourVoiceWords(tYou)}</p></div>
      ${holdLimit ? `<p class="voice-trust" id="hold-limit">${esc(holdLimit)}</p>` : ''}${whisper}${opts}
      <button class="hush" id="hush">Say nothing</button>
    </div>
  </div>`;
}

function bindCardReading(sheet: HTMLElement) {
  const reading = required(sheet.querySelector<HTMLElement>('.card-reading'));
  const copy = required(reading.querySelector<HTMLElement>('.card-text'));
  const content = required(copy.querySelector<HTMLElement>('.card-copy'));
  const updateFade = () => {
    if (!copy.isConnected) return;
    reading.classList.toggle('can-scroll-down', copy.scrollHeight - copy.scrollTop > copy.clientHeight + 1);
  };
  copy.addEventListener('scroll', updateFade, { passive: true });
  copy.addEventListener('keydown', (event) => {
    if (event.target !== copy || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'Home' && event.key !== 'End') return;
    if (copy.scrollHeight <= copy.clientHeight) return;
    event.preventDefault();
    copy.scrollTop = event.key === 'End' ? copy.scrollHeight : 0;
  });
  if (typeof ResizeObserver !== 'undefined') {
    cardSizeObserver = new ResizeObserver(updateFade);
    cardSizeObserver.observe(copy);
    cardSizeObserver.observe(content);
  }
  void document.fonts?.ready.then(updateFade);
  updateFade();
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
        : // Her answer and what came of it are already on the page.
          '';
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
  showResult();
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
  lab.screen(playScreenName(s.day, true));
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
  const current = !!s && is016Text(s);
  const k = pg.day * 7;
  const recap = dayRecap(pg.day, events, pg, current);
  const kept = recap.checks
    .map(
      ({ label, event }, i) =>
        `<li class="kept">${tick(k + i)}<span class="sr-only">kept: </span>${esc(recapLabel(label, false, recap.factBased, event, current))}</li>`,
    )
    .join('');
  const missed = recap.missed
    .map(
      (x) =>
        `<li class="missed"><span class="sr-only">missed: </span><s>${esc(recapLabel(x, true, recap.factBased, undefined, current))}</s></li>`,
    )
    .join('');
  const resolves = pg.resolves
    .map(
      (r, i) =>
        `<li>${tally(r.marks, k + 3 + i)}<span class="notebook-text">${esc(!current ? r.label : r.label === LABEL.alarm ? 'get up by seven' : r.label === LABEL.bedtime ? (pg.day >= 15 ? 'go to bed earlier' : 'put my phone down by 21:55') : r.label)}</span></li>`,
    )
    .join('');
  const phrases = pg.phrases
    .map(
      (ph) =>
        `<span class="phrase notebook-text" style="opacity:${(0.45 + clamp(ph.weight, 0, 1) * 0.55).toFixed(2)};font-size:${(19 + clamp(ph.weight, 0, 1) * 8).toFixed(0)}px">${esc(ph.text)}${!current ? '' : ph.text === 'Make time to talk' ? ' (listen to Mum)' : ph.text === 'Make time for the call' ? ' (ring Mum)' : ''}</span>`,
    )
    .join('');
  const alone = [...new Set(pg.turnedAlone)]
    .map(
      (x) =>
        `<p class="notebook-text her">${!current ? 'I did that without your advice.' : x === 'Put your feet on the floor' ? 'I got up on my own this morning.' : 'I remembered this on my own.'} ${esc(quotedWords(sentenceWords(x)))}</p>`,
    )
    .join('');
  return `<h2 class="notebook-text dayhead">${esc(DAY_NAMES[pg.day] ?? '')}, in bed</h2>
    ${rule(k)}
    ${recap.highlights.map((event) => `<p class="n" data-day-event="${esc(event.moment)}">${esc(event.text)}</p>`).join('')}
    ${alone}
    ${kept || missed ? `<div class="block"><p class="label">Plans she kept or missed</p><ul class="km">${kept}${missed}</ul></div>` : ''}
    ${resolves ? `<div class="block"><p class="label">What she wants to do</p><p class="soft">More pencil strokes mean she wants it more.</p><ul class="resolves">${resolves}</ul></div>` : ''}
    <div class="block"><p class="label">${current && pg.day >= 15 ? 'What she remembers' : 'What she thinks of you'}</p><p class="notebook-text to-you">${esc(aboutYouWords(pg, s?.pages ?? [], records(), s?.version))}</p></div>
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
  const keep = siteStorage();
  if (keep) keepFinished(keep, s);
  const weekRecords = records();
  const events = recapEvents(s, weekRecords);
  const standing = weekStanding(s);
  screen = 'end';
  lab.screen(weekOf(s.day) === 1 ? 'ending' : `week ${weekOf(s.day)}: ending`);
  lab.milestone('ending reached');
  if (standing) lab.milestone(`week ${standing.kind}`);
  app.innerHTML = `${header()}<div class="page notebook">
    ${toast ? `<div class="toast">${esc(toast)}</div>` : ''}
    <div class="page-body">${finalHtml(s, f, events, weekRecords)}
    ${is016Text(s) && !canAnotherWeek(s) ? '<p class="soft">New game replaces all three weeks. To play Halil’s month, choose “To the title page” in the menu. The call opens after both stories.</p>' : ''}
    <section class="another-week">
    <div class="page-actions actions end-actions">
      <button id="send">Feedback</button>
      <button class="${canAnotherWeek(s) ? '' : 'primary'}" id="again">New game</button><div id="end-confirm" hidden><p>Start a new game? This replaces your saved week.</p><button id="end-confirm-new">Start new game</button><button id="end-cancel-new">Cancel</button></div>
      ${canAnotherWeek(s) ? '<button class="primary" id="another">Another week</button>' : ''}
    </div></section></div></div>`;
  bindHeader();
  expireToast();
  toast = '';
  void checkpoint(s, saveWithCopy).catch((error) => {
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
    writeSave(true);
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

function stripHtml(f: Final, events: readonly RecapEvent[], current: boolean): string {
  const short = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const strip = f.strip
    .map((d, i) => {
      const recap = dayRecap(d.day, events, d, current);
      const kept = recap.checks
        .map(
          ({ label, event }, j) =>
            `<details class="recap-check kept" data-recap-event="${esc(event.moment)}"><summary>${tick(i * 5 + j)}<span class="sr-only">kept: </span>${esc(recapLabel(label, false, recap.factBased, event, current))}</summary><p><time>${clock(event.end)}</time> ${esc(event.text)}</p></details>`,
        )
        .join('');
      const missed = recap.missed
        .map(
          (x) =>
            `<span class="missed"><span class="sr-only">missed: </span><s>${esc(recapLabel(x, true, recap.factBased, undefined, current))}</s></span>`,
        )
        .join('');
      return `<div class="sday"><span class="notebook-text">${short[weekdayOf(d.day)] ?? ''}</span>${kept}${missed}</div>`;
    })
    .join('');
  return `<div class="strip">${strip}</div>`;
}

function finalHtml(
  state: GameState,
  f: Final,
  events: readonly RecapEvent[],
  weekRecords: readonly MomentRecord[],
): string {
  const current = is016Text(state);
  const week = weekOf(state.day);
  const drafts = state.past ?? [];
  const weekLabel = ['First week', 'Second week', 'Third week'];
  const reflection = weekReflection(state, weekRecords);
  const finalInput = finalInputWords(state, weekRecords);
  const noteLabel = finalNoteLabel(state, f);
  const led = choicesThatLedHere(state, weekRecords);
  const threads = week === 1 ? recapThreads(f.threads ?? [], events, current) : (f.threads ?? []);
  const saturday = dayRecap(state.day, events, undefined, current).highlights;
  const outcome =
    week === 1
      ? f.sent === 'send'
        ? f.line
        : ''
      : week === 2
        ? f.line.replace(/^“Let me try Monday first\.” /u, '')
        : '';
  const told = new Set([
    outcome,
    ...led.map((choice) => choice.outcome),
    ...saturday.map((event) => event.text),
  ]);
  const followUps = [...new Set(threads)].filter((line) => line && !told.has(line));
  return `<h2 class="notebook-text dayhead">Saturday</h2>
    ${rule(61)}
    <p class="notebook-text her week-reflection">${esc(reflection)}</p>
    ${f.note && noteLabel ? `<div class="voicenote"><p class="label">${esc(noteLabel)}</p><p class="note">“${esc(noteWords(f.note))}”</p></div>` : ''}
    ${saturday.map((event) => `<p class="n" data-day-event="${esc(event.moment)}">${esc(event.text)}</p>`).join('')}
    ${outcome ? `<p class="n">${esc(outcome)}</p>` : ''}
    <details class="week-lookback"><summary>Look back on the week</summary>
    ${finalInput ? `<p class="final-input notebook-text">${esc(finalInput)}</p>` : ''}
    ${led.length ? `<div class="block led-here"><p class="label">Earlier choices</p>${led.map((choice) => `<p class="n"><b>${esc(choice.heading)}, ${esc(choice.day)}.</b> ${esc(choice.yours)} ${esc(choice.after)}</p>`).join('')}</div>` : ''}
    ${followUps.length ? `<div class="block threads">${followUps.map((x) => `<p class="n">${esc(x)}</p>`).join('')}</div>` : ''}
    <div class="block hands"><p class="label">Trust in the two voices</p>${handsHtml(f, followedWords(state, weekRecords))}</div>
    <p class="soft">Ticks mark plans she kept. She crosses out plans she missed.</p>
    <div class="week-pages">${drafts.map((prior, index) => `<div class="block first-week"><p class="label">${weekLabel[index]}</p>${index > 0 || prior.sent === 'send' ? `<p class="n">${esc(prior.line)}</p>` : ''}${stripHtml(prior, events, current)}</div>`).join('')}<div class="block current-week"><p class="label">${weekLabel[week - 1]}</p>${stripHtml(f, events, current)}</div></div>
    <details class="final-tally"><summary>Your recorded choices</summary><div id="notebook-tally">${notebookTally(state)}</div></details></details>`;
}

/** Whom she followed and whom she trusts, in lines whose size shows how the two voices changed. Never a trust number. */
function handsHtml(f: Final, summary: string): string {
  const { followed, monday, saturday, change } = trustStory(f.hands, summary);
  const inked = (words: string, h: { you: number; pull: number }) =>
    esc(words)
      .replace(
        'the other voice',
        `<span class="notebook-text other-voice pencil-inline" style="${pencilStyle(h.pull)}">the other voice</span>`,
      )
      .replace(/\byou\b/u, `<span class="ink" data-trust="${trustBand(h.you)}">you</span>`);
  return [
    esc(followed),
    `${inked(monday, f.hands.start)} ${inked(saturday, f.hands.end)}`,
    ...(change ? [esc(change)] : []),
  ]
    .map((line) => `<p class="handline">${line}</p>`)
    .join('');
}

// ---------- the back page (menu) ----------

function backPage() {
  lab.screen('back page');
  const look = sceneLook();
  const { el, close } = overlay(
    `<section class="backpage" role="dialog" aria-modal="true" aria-label="Game menu">
    <div class="menu-heading"><h2>Game menu${s && screen !== 'title' ? ` · ${esc(calendarDay(s.card?.openedAt ?? journalMinute(s)).slice(0, 3))} ${clock(s.card?.openedAt ?? journalMinute(s))}` : ''}</h2><button data-close aria-label="Close game menu">×</button></div>
    <div class="menu-body">
    ${skippedPeopleNotice()}
    ${screen === 'day' ? '<p class="soft small">Time is paused while this menu is open.</p>' : ''}
    ${gameMenuSections({
      pictures: `<fieldset class="menu-speed" aria-label="Pictures">${(['ink', 'lamp', 'off'] as const).map((value) => `<button class="chip" data-look="${value}" aria-pressed="${look === value}">${value.charAt(0).toUpperCase() + value.slice(1)}</button>`).join('')}</fieldset>`,
      sound: `<button class="chip" id="bp-sound" aria-pressed="${muted}">Mute game sounds</button>`,
      guide: `<button class="chip" id="bp-guide">How to play</button>${screen === 'day' ? ` <button class="chip" id="bp-tutorial">${readPref('murmur-tutorial-done') ? 'Replay guide' : 'Show guide'}</button>` : ''}`,
      pace: `<fieldset class="menu-speed" aria-label="Pace between choices"><p class="caption">Changes the time between choices. Steady keeps an even speed.</p>${(['automatic', 'slow', 'steady', 'fast'] as const).map((value) => `<button class="chip" data-speed="${value}" aria-pressed="${pacing === value}">${value.charAt(0).toUpperCase() + value.slice(1)}</button>`).join('')}</fieldset>
      <button class="chip" id="bp-timer" aria-pressed="${noTimer}">No timer</button>`,
      feedback: '<button class="row" id="bp-send">Feedback</button>',
      title: screen !== 'title' ? '<button class="row" id="bp-title">To the title page</button>' : undefined,
      games: '<a class="row" href="/?who=story">All games</a>',
      tools: `
    <a class="row" data-leave target="_blank" rel="noopener noreferrer" href="https://human.adamwhite.work/lab/people/">${esc(PEOPLE_ACROSS_GAMES)}</a>
    ${s ? '<button class="row" id="bp-export">Download this run</button>' : ''}
    <div class="menu-footer"><a class="row" data-leave target="_blank" rel="noopener noreferrer" href="https://pocketpicnic.party/about/#privacy">Lab privacy</a><div id="menu-recording"></div></div>
    <button class="row" id="bp-fullscreen">Full screen</button>
    <button class="row" id="bp-new">New game</button><div id="bp-confirm" hidden><p>Start a new game? This replaces your saved week.</p><button id="bp-confirm-new">Start new game</button><button id="bp-cancel-new">Cancel</button></div>
    <div class="debug-content">
      <h3>Debug</h3>
      <p class="soft small provenance">${s ? `Week ${weekOf(s.day)} · run ${s.seed} · edition ${s.version} · ` : ''}Human Framework ${__HUMAN_FRAMEWORK_VERSION__}</p>
      <label>Seed for next game <input id="debug-seed" inputmode="numeric" pattern="[0-9]*" value="${esc(debugSeed)}" placeholder="Random" /></label>
      <button id="load">Load a playtest run</button><input type="file" id="file" accept="application/json,.json" hidden />
      ${s ? '<button id="bp-replay">Verify replay</button>' : ''}<p id="debug-status" role="status"></p>
      <pre>${esc(diagnosticError)}</pre>
    </div>`,
    })}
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
      const { same } = await openWeekFile(await weekFile(s));
      required(el.querySelector('#debug-status')).textContent = same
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
  el.querySelector('#bp-guide')?.addEventListener('click', () => {
    close();
    infoPage();
  });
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
    writeSave(true);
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

function downloadNotebook(value: string, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([value], { type: 'application/json' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function download() {
  if (!s) return;
  const name = `two-voices-${s.seed}-week${weekOf(s.day)}-${(DAY_NAMES[s.day] ?? 'day').toLowerCase()}.json`;
  downloadNotebook(JSON.stringify(await weekFile(s)), name);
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
  writeSave(true);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseDay();
    writeSave(true);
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
    saveAuthority = readPref(SAVE);
    weekId = crypto.randomUUID();
    s = newGame(seed ?? selectedSeed() ?? randomSeed(), version);
    carry = 0;
    void gateContinuity(recordingState(s));
    writeSave(true);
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
