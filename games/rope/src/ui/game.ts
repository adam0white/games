/**
 * The browser game: clock and tactical slowdown, the thumb sheet, speech bubbles, margin notes, and the notebook
 * pages (title, journal, debrief, season). All play goes through `queueInput` + `step`, so the save is the start
 * state and the input log, and the export replays exactly.
 */

import {
  canonicalPersona,
  FEEDBACK_LABELS,
  personaChannel,
  validatePersona,
  watchPersonaCheckpoint,
} from '@adam0white/lab-client';
import {
  feedbackPersonaControl,
  feedbackSharePlay,
  telemetryNotice,
  telemetryToggle,
} from '@adam0white/lab-kit';
import { homePlay } from '../../../../experiments/kit/home.js';
import { siteMark } from '../../../../experiments/kit/mark.js';
import {
  advanceFrame,
  approachEstimate,
  CAST_EDITION,
  type ClimbState,
  canHear,
  clock,
  dayAccount,
  distance,
  drainAdvance,
  FACTS,
  type Force,
  forkOf,
  hurtToday,
  type Line,
  type MemberState,
  MOUNTAINS,
  memberState,
  type NewInput,
  nightWarning,
  personOf,
  posXY,
  queueInput,
  restore,
  snapshot,
  step,
  stillHurt,
  waitingFor,
} from '../sim/climb.ts';
import { ALTERNATIVE_CAPTION, type Branch, choices, inputPhrase, outcomeWords } from '../sim/debrief.ts';
import { DISCOVERIES } from '../sim/discoveries.ts';
import {
  ezraWords,
  homeWords,
  type Memory,
  nobodyLeft,
  remembers,
  summitWords,
  wordWords,
  yourDay,
} from '../sim/evening.ts';
import { ENGINE_VERSION, FRAMEWORK_VERSION, forkState, packState, stateStamp } from '../sim/hf4.ts';
import { coldAt, type Leg, legsUp, type Mountain, routeName, SEASON } from '../sim/mountain.ts';
import { MEMBERS, memberOf } from '../sim/party.ts';
import { portableOf } from '../sim/passport.ts';
import {
  DAYS_BETWEEN,
  dayOfClimb,
  exportClimb,
  newSeason,
  nextClimb,
  nextClimbFrames,
  rebuildFrames,
  type SeasonState,
  scenesOf,
  tapeOf,
} from '../sim/season.ts';
import {
  askingWords,
  companyComing,
  haltReason,
  helpCall,
  hurtCall,
  namesOf,
  openAsks,
  promiseDue,
  ropeHere,
} from './calls.ts';
import { Continuity, fileEntry, type Ownership } from './continuity.ts';
import type { ReplayMessage } from './debrief.worker.ts';
import { type Disclosure, has, markSeen, type Note, newDisclosure, nextNote } from './disclosure.ts';
import { DisplaySession } from './display.ts';
import { fieldNotice } from './field.ts';
import { breathe, runFrames } from './frames.ts';
import { lab } from './lab.ts';
import { climbMilestones, climbScreen } from './labnames.ts';
import { moodWord } from './look.ts';
import { PACE } from './pace.ts';
import { patchChildren } from './patch.ts';
import { displayText } from './plain-english.ts';
import {
  attentionNeeded,
  attentionWords,
  eventStamp,
  type HeardTold,
  playbackRate,
  type SkipFacts,
  skipFacts,
  skipHeld,
  skipStops,
  skipStopWords,
  tellHeard,
} from './playback.ts';
import { Scene } from './scene.ts';
import { skippedMetadata } from './skip-metadata.ts';
import { RopeStage } from './stage.ts';
import * as nativeStore from './store.ts';
import type { ValleyMessage } from './valley.worker.ts';

const SAVE_KEY = 'games-rope.save.cast.v1';
const SLOW_MS = PACE.slowMs;
const BUBBLE_MS = 7500;
/** As long as the fade in the stylesheet. */
const BUBBLE_FADE_MS = 600;
/** The results page settles before the game starts on the days after it. */
const PREPARE_MS = 1500;
const SPEEDS = ['auto', 'slow', 'normal', 'fast'] as const;
type Speed = (typeof SPEEDS)[number];
const PACE_KEY = 'games-rope.pace';

interface Save {
  v: 3;
  edition?: string;
  /** Beside this text in IndexedDB; inside it in a file and in localStorage. */
  state: string;
  season: SeasonState;
  start: string;
  inputs: ClimbState['inputs'];
  minute: number;
  disclosure: Disclosure;
  over: boolean;
  engine?: string;
  ownership?: Ownership;
}

/** One line for the mountain page. A scene is a line of the story: larger, with its hour and its place. */
interface Telling {
  text: string;
  at: number;
  where: string;
  scene?: true;
}

type Panel =
  | 'main'
  | 'people'
  | 'more'
  | 'calls'
  | 'force'
  | 'partner'
  | 'tell'
  | 'promise'
  | 'route'
  | 'scout'
  | 'leader-more'
  | 'answers';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html) el.innerHTML = html;
  return el;
};

const esc = (t: string): string =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
const bold = (t: string): string => esc(displayText(t)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

/** Game minutes the results page gives a person to answer a request to end the trip. */
const RELEASE_WAIT = 12 * 60;
/** Technical error text is for the lab's own view, never for an ordinary player. */
const labView = (): boolean => new URLSearchParams(location.search).get('lab') === '1';

/** A party rests, waits and tires: it needs about this much longer than the map says (counted over whole seasons). */
const PARTY_PACE = 1.15;
/** How long a party takes from a place up to the summit, to ten minutes. */
function walkMinutes(m: Mountain, from: string, before = 0): number {
  let minutes = before;
  for (let lg = legsUp(m, from)[0]; lg; lg = legsUp(m, lg.to)[0]) minutes += lg.minutes;
  return Math.round((minutes * PARTY_PACE) / 10) * 10;
}
function walkWords(m: Mountain, from: string, before = 0): string {
  const near = walkMinutes(m, from, before);
  const hours = Math.floor(near / 60);
  return `about ${[hours ? `${hours} h` : '', near % 60 ? `${near % 60} min` : ''].filter(Boolean).join(' ')}`;
}

/** Game minutes a request and its answers stay below the buttons. */
const REQUEST_SHOWN_MIN = 45;

export class Game {
  private static owners = new WeakMap<HTMLElement, Game>();
  private static finalSaves = new WeakMap<HTMLElement, Promise<void>>();
  private savedText: string | null;

  private current(): boolean {
    return !this.disposed && Game.owners.get(this.root) === this;
  }
  private readonly entry = fileEntry(location.pathname);
  private continuity = new Continuity(lab!, this.entry === 'native' ? personaChannel() : null);
  private originalFile: { text: string; sha256: string; ownership?: Ownership } | null = null;
  private fileGeneration = 0;
  private recordingGeneration = 0;
  private recordingBlocked = false;
  private starting = false;
  private startupError = '';
  private unsupportedSave = false;
  private root: HTMLElement;
  private noticeFooter = h('footer', 'recording-footer');
  private saveNotice = h('p', 'caption');
  private scene = new Scene();
  private stage: RopeStage | null = null;
  private disposed = false;
  private booted = false;
  private lifetime = new AbortController();
  private footerObserver: ResizeObserver | null = null;
  private untrack: (() => void) | undefined;
  private unwatch: (() => void) | undefined;
  private frameId = 0;
  private top = h('div', 'top');
  private whereEl = h('div', 'where');
  private speed: Speed = 'auto';
  private dayStrip = h('div', 'day-strip');
  private dayBar = h('div', 'day-bar');
  private leaderBar = h('div', 'leader-bar');
  private skipButton = h('button', 'skip-button', 'skip');
  private skipStarted = 0;
  private infoEl: HTMLElement | null = null;
  private pageKind = 'title';
  private answersInput = -1;
  private paceEl = h('div', 'clock-rate');
  private sceneEl = h('div', 'scene');
  private display = new DisplaySession();
  private bubblesEl = h('div', 'bubbles');
  private noteEl = h('div', 'note');
  private movementEl = h('div', 'movement-status');
  private stampEl = h('div', 'stamp');
  /** The story's own place on the page: one line at a time, large, with its hour and its place. */
  private tellEl = h('div', 'telling');
  private tellings: Telling[] = [];
  private tellUntil = 0;
  private sheet = h('div', 'sheet');
  private season!: SeasonState;
  private climb!: ClimbState;
  private start = '';
  private disc: Disclosure = newDisclosure();
  private slowUntil = 0;
  private stampUntil = 0;
  private noteUntil = 0;
  private endAt = 0;
  /** Walking the rest of the day quickly: on only while nothing is left to decide (`onlyWalkingLeft`). */
  private skipping = false;
  private heardTold: HeardTold = new Map();
  private minuteBefore: { skip: boolean; stamp: string; facts: SkipFacts | null; read: number } | null = null;
  /** Why the last Skip stopped, from public facts, shown until the player acts or half an hour passes. */
  private stopWords: { text: string; at: number } | null = null;
  private acc = 0;
  private fileFrame: ClimbState | null = null;
  private last = performance.now();
  private target = 'all';
  private verb: string | null = null;
  private partner: string | null = null;
  private panel: Panel = 'main';
  private shownLines = 0;
  private shownJournal = 0;
  private bubbles = new Map<string, { el: HTMLElement; until: number; minute: number }>();
  private note: Note | null = null;
  private playing = false;
  private uiTick = 0;
  private lastSave = 0;
  private saveEvery = 30_000;
  private menuEl: HTMLElement | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.savedText = null;
    if (this.entry !== 'native') return;
    try {
      this.savedText = localStorage.getItem(SAVE_KEY);
    } catch {
      this.savedText = null;
    }
  }

  async boot(): Promise<void> {
    if (this.booted || this.disposed) return;
    const predecessor = Game.owners.get(this.root);
    if (predecessor && this.entry !== 'native' && predecessor.entry === 'native')
      throw new Error('Close the active native game before opening file mode.');
    if (predecessor && predecessor.entry === 'native') {
      predecessor.save();
      await predecessor.flushSave();
    }
    predecessor?.destroy();
    await Game.finalSaves.get(this.root);
    Game.owners.set(this.root, this);
    this.booted = true;
    if (this.entry === 'native') this.savedText = await nativeStore.load();
    // The page that serves the fonts can be silent. The game starts without them, in the fonts of the device.
    await Promise.race([document.fonts?.ready, new Promise((done) => setTimeout(done, 2000))]);
    if (!this.current()) return;
    const info = h('button', 'top-info', 'i');
    info.setAttribute('aria-label', 'About this part of the climb');
    info.onclick = () => this.openInfo();
    const menu = h('button', 'menu-trigger', '<span>Menu</span> ≡');
    menu.setAttribute('aria-label', 'Game menu');
    menu.onclick = () => this.gameMenu();
    const journal = h('button', 'journal-trigger', 'Journal');
    journal.onclick = () => this.journalPage();
    this.top.append(this.whereEl, journal, info, menu);
    this.dayStrip.append(this.dayBar, this.paceEl);
    this.skipButton.hidden = true;
    const skipHelp =
      'Skip ahead until something happens. It stops when there is something to tell about one of you. It stops for a fall, for someone who wants to go down, and for the answer of someone you spoke to. It stops when someone can no longer hear you. It stops after two hours at most.';
    this.skipButton.setAttribute('aria-label', 'Skip to the next event');
    this.skipButton.setAttribute('aria-description', skipHelp);
    this.skipButton.title = skipHelp;
    this.skipButton.onclick = () => {
      if (!this.climb || skipHeld(this.climb) || this.panel !== 'main') return;
      // A line you have read makes room for the next one, and only then for time.
      if (this.nextTelling()) return;
      this.slowUntil = 0;
      this.skipping = true;
      this.minuteBefore = null;
      this.stopWords = null;
      this.skipStarted = this.climb.minute;
      this.acc = 0;
      this.renderTop();
      this.renderSheet();
    };
    this.tellEl.setAttribute('role', 'status');
    this.tellEl.onclick = () => this.nextTelling();
    this.sceneEl.append(
      this.bubblesEl,
      this.stampEl,
      this.noteEl,
      this.tellEl,
      this.movementEl,
      this.skipButton,
    );
    const stopSkip = () => {
      if (this.skipping) {
        this.skipping = false;
        this.minuteBefore = null;
        this.acc = 0;
        this.renderTop();
      }
    };
    this.sceneEl.addEventListener('pointerdown', stopSkip);
    this.sheet.addEventListener('pointerdown', stopSkip);
    this.root.append(this.top, this.dayStrip, this.sceneEl, this.sheet, this.leaderBar, this.noticeFooter);
    const notice = telemetryNotice(undefined, this.entry === 'file' ? { preservation: 'preserve' } : {});
    if (notice) this.noticeFooter.append(notice);
    if (this.entry === 'native') {
      this.saveNotice.setAttribute('role', 'status');
      this.noticeFooter.append(this.saveNotice);
    }
    this.footerObserver = new ResizeObserver(() => {
      this.root.style.setProperty('--footer-height', `${this.noticeFooter.getBoundingClientRect().height}px`);
    });
    this.footerObserver.observe(this.noticeFooter);
    await this.scene.mount(this.sceneEl);
    if (!this.current()) {
      this.scene.destroy();
      return;
    }
    this.scene.onTap = (id) => {
      if (id === 'leader') return;
      this.pickTarget(id);
    };
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.save();
      },
      { signal: this.lifetime.signal },
    );
    window.addEventListener(
      'pagehide',
      () => {
        this.fileGeneration++;
        this.save();
        // The active SDK owns its asynchronous final snapshot. Do not dispose it here.
      },
      { signal: this.lifetime.signal },
    );
    this.frameId = requestAnimationFrame(() => this.frame());
    if (this.entry === 'native') this.trackRun();
    if (this.entry === 'native')
      this.unwatch = watchPersonaCheckpoint(() => {
        if (this.climb?.over) void this.checkpointBoundary();
      });
    window.addEventListener(
      'storage',
      (event) => {
        if (event.key === null) this.continuity.invalidate();
      },
      { signal: this.lifetime.signal },
    );
    this.titlePage();
    if (this.entry === 'file' && new URLSearchParams(location.search).get('tutorial') === '1') {
      const { season, climb } = newSeason(42);
      const start = season.start ?? packState(climb);
      const text = JSON.stringify(exportClimb(start, climb, FRAMEWORK_VERSION, season.chapter, season.past));
      const prepared = await decodeFile(text);
      if (!this.current()) return;
      const continuity = new Continuity(lab!, null);
      await continuity.restoreOwnership(
        { season: prepared.save.season, climb: prepared.climb },
        prepared.save.ownership,
        true,
      );
      if (!this.current()) return;
      this.continuity = continuity;
      this.originalFile = prepared.original;
      this.season = prepared.save.season;
      this.disc = prepared.save.disclosure;
      this.begin(prepared.climb, prepared.start);
    }
  }

  private recordingAllowed(): boolean {
    if (this.entry === 'native') return true;
    if (this.entry !== 'file' || this.recordingBlocked) return false;
    if (lab!.preservationStatus === 'existing-local') return true;
    if (lab!.preservationStatus === 'standard') return false;
    this.recordingBlocked = true;
    lab!.dispose();
    return false;
  }

  private trackRun(): void {
    this.untrack?.();
    const generation = ++this.recordingGeneration;
    if (!this.current() || (lab!.preservationStatus !== 'standard' && !this.recordingAllowed())) return;
    const current = () =>
      this.current() && generation === this.recordingGeneration && this.recordingAllowed();
    this.untrack = lab!.trackRun(
      () => {
        if (!current() || !this.climb || !this.season) return null;
        return this.recordingExport();
      },
      {
        runKey: () => (this.climb ? `${this.climb.seed}:${this.climb.climbNo}` : 'title'),
        getLogs: () =>
          current() && this.climb
            ? [
                ...this.climb.journal.slice(-20).map((line) => line.text),
                ...this.climb.lines.slice(-20).map((line) => `${line.who}: ${line.says}`),
              ]
            : [],
      },
    );
  }

  private syncStage(): void {
    if (!this.current() || (this.pageOpen() && this.pageKind === 'title')) {
      this.stage?.destroy();
      this.stage = null;
      return;
    }
    this.stage ??= new RopeStage(this.root, (width, height) => this.scene.resize(width, height));
    this.stage.show(this.pageOpen() ? this.pageKind : this.panel, this.pageOpen() ? 'full' : 'fit');
  }

  destroy(): void {
    if (this.disposed) return;
    this.saveFinal();
    this.disposed = true;
    this.recordingGeneration++;
    this.fileGeneration++;
    this.continuity.generation++;
    this.lifetime.abort();
    this.footerObserver?.disconnect();
    this.untrack?.();
    this.unwatch?.();
    cancelAnimationFrame(this.frameId);
    this.stage?.destroy();
    this.stage = null;
    this.stopDebrief();
    this.stopPreparing();
    this.scene.destroy();
    this.display.destroy();
    for (const node of [
      this.top,
      this.dayStrip,
      this.sceneEl,
      this.sheet,
      this.leaderBar,
      this.noticeFooter,
      this.pageEl,
      this.menuEl,
      this.infoEl,
    ])
      node?.remove();
    if (Game.owners.get(this.root) === this) {
      Game.owners.delete(this.root);
      delete this.root.dataset.screen;
      this.root.style.removeProperty('--footer-height');
    }
  }

  // ------------------------------------------------------------ season and saves

  private load(): Save | null {
    if (this.entry !== 'native') return null;
    try {
      const raw = this.savedText;
      const saved = raw ? (JSON.parse(raw) as Save) : null;
      if (!saved) return null;
      if (
        saved.v !== 3 ||
        saved.engine !== ENGINE_VERSION ||
        (saved.edition ?? CAST_EDITION) !== CAST_EDITION ||
        (typeof saved.state !== 'string' && !nativeStore.holdsParts())
      ) {
        this.unsupportedSave = true;
        return null;
      }
      // A backup file can put any text here (the account page restores one), and the title page draws both numbers.
      const { climbNo } = saved.season;
      if (
        !Number.isInteger(climbNo) ||
        climbNo < 1 ||
        climbNo > SEASON.length ||
        !Number.isFinite(saved.minute)
      ) {
        this.unsupportedSave = true;
        return null;
      }
      return saved;
    } catch {
      return null;
    }
  }

  private saving = false;
  private saveTask: Promise<void> | null = null;
  private saveAgain = false;
  private finalSaveTask: Promise<void> | null = null;

  private async flushSave(): Promise<void> {
    while (this.saveTask) await this.saveTask;
    await this.finalSaveTask;
  }

  private errorDetail(error: unknown): string {
    return labView() ? `<pre>${esc(String(error))}</pre>` : '';
  }

  private save(): void {
    if (!this.current() || !this.climb || !this.season || this.transitioning) return;
    if (this.entry !== 'native') {
      return;
    }
    if (this.saveTask) {
      this.saveAgain = true;
      return;
    }
    const climb = this.climb,
      generation = this.continuity.generation;
    const current = () => this.current() && this.climb === climb && generation === this.continuity.generation;
    this.saving = true;
    this.sheet.inert = true;
    this.leaderBar.inert = true;
    this.sheet.setAttribute('aria-busy', 'true');
    if (this.pageEl) this.pageEl.inert = true;
    this.paceEl.textContent = 'Saving. Time is paused.';
    // Let the pause show before the copy is made.
    this.saveTask = (async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (!current()) return;
      const began = performance.now();
      const { text, parts } = this.nativeSave();
      if (!(await nativeStore.save(text, this.savedText, current, parts))) {
        if (current())
          this.saveNotice.textContent =
            'This progress was not saved. Storage is unavailable or another tab owns the saved season. Download this run before closing.';
        return;
      }
      this.savedText = text;
      // Time is paused while a save is written. A slower phone saves less often.
      this.saveEvery = Math.max(30_000, 20 * (performance.now() - began));
      if (current()) this.saveNotice.textContent = '';
    })()
      .catch((error) => {
        if (current())
          this.saveNotice.innerHTML = `This progress was not saved. Download before closing. ${this.errorDetail(error)}`;
      })
      .finally(() => {
        this.saving = false;
        this.sheet.inert = this.pageOpen();
        this.leaderBar.inert = this.pageOpen();
        this.sheet.removeAttribute('aria-busy');
        if (this.pageEl) this.pageEl.inert = false;
        this.saveTask = null;
        if (this.current() && this.climb) this.renderTop();
        if (this.saveAgain) {
          this.saveAgain = false;
          this.save();
        }
      });
  }

  private nativeSave(): { text: string; parts: nativeStore.Parts } {
    const climb = this.climb;
    const parts = { state: packState(climb), start: this.start };
    const s: Omit<Save, 'state' | 'start'> & Partial<Save> = {
      v: 3,
      edition: CAST_EDITION,
      ...(nativeStore.holdsParts() ? {} : parts),
      engine: ENGINE_VERSION,
      // The people who left are for a file the player downloads. Every save would carry them again.
      ownership: this.continuity.ownership(false),
      season: { ...this.season, start: null },
      inputs: climb.inputs,
      minute: climb.minute,
      disclosure: this.disc,
      over: climb.over,
    };
    return { text: JSON.stringify(s), parts };
  }

  private saveFinal(): void {
    if (this.entry !== 'native' || !this.climb || !this.season) {
      this.save();
      return;
    }
    // Capture the last accepted state before synchronous teardown invalidates
    // callbacks. Queue its exact CAS after any preceding save has settled.
    const { text, parts } = this.nativeSave(),
      prior = this.saveTask;
    const task = (async () => {
      await prior;
      const current = () => {
        const owner = Game.owners.get(this.root);
        return owner === undefined || owner === this;
      };
      if (await nativeStore.save(text, this.savedText, current, parts)) this.savedText = text;
    })().finally(() => {
      if (Game.finalSaves.get(this.root) === task) Game.finalSaves.delete(this.root);
    });
    this.finalSaveTask = task;
    Game.finalSaves.set(this.root, task);
  }

  private async newGame(): Promise<void> {
    if (this.entry !== 'native' || !this.current() || this.starting) return;
    this.starting = true;
    try {
      await this.flushSave();
      if (!this.current()) return;
      const seed = (Date.now() % 1_000_000_007) | 0;
      const { season, climb } = await this.continuity.fresh(seed);
      if (!this.current()) return;
      this.startupError = '';
      this.unsupportedSave = false;
      this.season = season;
      this.disc = newDisclosure();
      this.begin(climb, season.start ?? packState(climb));
      await this.continuity.recording();
    } catch (error) {
      if (!this.current()) return;
      console.error('Season start failed', error);
      this.startupError = String(error);
      this.openPage(
        `<div class="page-body"><h1>The season has not begun</h1><p>The game could not start this season. Your saved season has not been replaced.</p>${this.errorDetail(error)}<p>Try again, or send Feedback if this keeps happening.</p></div><div class="page-actions"><button class="btn" data-retry>Try again</button><button class="btn" data-back>Back</button><button class="btn" data-word>Feedback</button></div>`,
        (el) => {
          el.querySelector('[data-retry]')?.addEventListener('click', () => void this.newGame());
          el.querySelector('[data-back]')?.addEventListener('click', () => this.titlePage());
          el.querySelector('[data-word]')?.addEventListener('click', () => this.feedbackPage());
        },
        'title',
      );
    } finally {
      this.starting = false;
    }
  }

  private async resume(sv: Save): Promise<void> {
    if (this.entry !== 'native') return;
    if (!this.current()) return;
    try {
      if (sv.v !== 3 || sv.engine !== ENGINE_VERSION)
        throw new Error(
          'This saved season cannot be checked or uses a different version. Keep it and start a fresh season.',
        );
      const generation = this.pageGeneration;
      const pressed = this.pageEl?.querySelector<HTMLButtonElement>('[data-a="continue"]');
      if (pressed) pressed.textContent = 'Opening…';
      // Let the button answer before the season is read: a later climb takes a moment on a phone.
      await breathe();
      if (!this.current() || generation !== this.pageGeneration) return;
      const parts = typeof sv.state === 'string' ? sv : await nativeStore.loadParts(this.savedText);
      if (!this.current() || generation !== this.pageGeneration) return;
      if (!parts) throw new Error('Another tab has saved this season since. Open it again.');
      const c = restore(parts.state);
      // A finished season has no climb under way, so it keeps no start.
      const start = parts.start || sv.season.start || '';
      const season = { ...sv.season, start: sv.season.over ? null : start };
      if (c.minute !== sv.minute || c.over !== sv.over || c.seed !== sv.season.seed)
        throw new Error('This saved season does not match its own record. Keep it and start a fresh season.');
      await this.continuity.restoreOwnership({ season, climb: c }, sv.ownership);
      if (!this.current()) return;
      this.season = season;
      this.disc = sv.disclosure;
      this.begin(c, start, true);
      await this.continuity.recording();
      if (!this.current()) return;
      lab!.screen(climbScreen(c, 'climb'));
      homePlay('rope', Date.now());
      if (c.over || sv.over) this.endClimb();
    } catch (error) {
      if (!this.current()) return;
      console.error('Resume failed', error);
      // Validation boundaries explicitly request a fresh start; unknown failures keep retry guidance.
      const startFresh = error instanceof Error && /\bstart(?:\s+a)?\s+(?:fresh|new)\b/i.test(error.message);
      this.openPage(
        `<div class="page-body"><h1>The game could not resume</h1><p>${startFresh ? 'This saved season cannot continue in this version. It has not been deleted. Start a new game, or send Feedback.' : 'Your saved season has not been replaced. Return and try again, or send Feedback.'}</p>${startFresh ? '<button class="btn go" data-fresh>Begin a new season</button>' : ''}<button class="btn" data-back>Back</button><button class="btn" data-feedback>Feedback</button></div>`,
        (el) => {
          el.querySelector('[data-fresh]')?.addEventListener('click', () => void this.newGame());
          el.querySelector('[data-back]')?.addEventListener('click', () => this.titlePage());
          el.querySelector('[data-feedback]')?.addEventListener('click', () => this.feedbackPage());
        },
        'title',
      );
    }
  }

  private stoppedBy: unknown;
  /** A minute that cannot be calculated would fail again on every try. The day can still be climbed another way. */
  private stoppedPage(error: unknown): void {
    console.error('The climb stopped', error);
    this.stoppedBy = error;
    this.fileFrame = null;
    this.playing = false;
    this.skipping = false;
    this.minuteBefore = null;
    this.openPage(
      `<div class="page-body"><h1>This climb cannot go on</h1><p>The game could not work out what happens next. This is a fault in the game, not something you did. Earlier climbs are kept.</p>${this.errorDetail(error)}</div><div class="page-actions"><button class="btn" data-feedback>Feedback</button><button class="btn go" data-climb-again>Start this climb again</button></div>`,
      (el) => {
        el.querySelector('[data-climb-again]')?.addEventListener('click', () => this.climbAgain());
        el.querySelector('[data-feedback]')?.addEventListener('click', () => this.feedbackPage());
      },
      'stopped',
    );
  }

  private climbAgain(): void {
    if (this.start) this.begin(restore(this.start), this.start);
    else void this.newGame();
  }

  private begin(c: ClimbState, start: string, resumed = false): void {
    if (!this.current()) return;
    this.stopDebrief();
    this.stopPreparing();
    this.climb = c;
    this.fileFrame = null;
    this.start = start;
    this.continuity.attach({ season: this.season, climb: c });
    this.shownLines = resumed ? c.lines.length : 0;
    this.shownJournal = resumed ? c.journal.length : 0;
    this.target = 'all';
    this.sentAt = -Infinity;
    this.verb = null;
    this.panel = 'main';
    this.note = null;
    this.acc = 0;
    for (const b of this.bubbles.values()) b.el.remove();
    this.bubbles.clear();
    // A new climb starts with fresh presentation deadlines.
    this.setSpeed(resumed ? this.keptSpeed() : 'auto');
    this.slowUntil = 0;
    this.stampUntil = 0;
    this.noteUntil = 0;
    this.tellings = [];
    this.tellUntil = 0;
    this.tellEl.innerHTML = '';
    if (!resumed) this.disc.told = [];
    this.endAt = 0;
    this.stampEl.classList.remove('on');
    this.stampEl.textContent = '';
    this.slow();
    this.skipping = false;
    this.minuteBefore = null;
    this.stopWords = null;
    this.ending = false;
    this.closePage();
    this.playing = true;
    if (!resumed) this.climbIntro();
    this.renderAll();
    this.save();
  }

  // ------------------------------------------------------------ the loop

  private frame(): void {
    if (!this.current()) return;
    if (!this.root.isConnected) {
      this.destroy();
      return;
    }
    const now = performance.now();
    const elapsed = Math.max(0, now - this.last);
    const dt = Math.min(0.1, elapsed / 1000);
    const held =
      this.saving ||
      this.transitioning ||
      this.pageOpen() ||
      !!this.menuEl ||
      !!this.infoEl ||
      !!document.querySelector(':popover-open') ||
      document.hidden;
    if (held) {
      for (const key of ['slowUntil', 'stampUntil', 'noteUntil', 'tellUntil', 'endAt'] as const)
        if (this[key] > this.last) this[key] += elapsed;
      for (const bubble of this.bubbles.values()) if (bubble.until > this.last) bubble.until += elapsed;
    }
    this.last = now;
    if (!held) {
      if (this.stampUntil && now >= this.stampUntil) {
        this.stampEl.classList.remove('on');
        this.stampUntil = 0;
      }
      // A note waits under a line of the story.
      if (this.tellUntil && this.noteUntil) this.noteUntil += elapsed;
      if (this.noteUntil && now >= this.noteUntil) {
        this.noteUntil = 0;
        this.dismissNote();
      }
      if (this.tellUntil && now >= this.tellUntil) this.nextTelling();
    }
    if (this.playing && this.climb && !this.climb.over && !held) {
      if (this.skipping && (skipHeld(this.climb) || this.climb.minute - this.skipStarted >= 120))
        this.skipping = false;
      const rate = playbackRate(
        this.panel !== 'main' || this.verb !== null,
        now < this.slowUntil,
        attentionNeeded(this.climb),
        this.skipping,
        this.speed,
      );
      if (rate === 0) this.acc = 0;
      this.acc += dt * rate;
      // HF advances once per animation frame. Time slows rather than banking an
      // unbounded catch-up loop when simulation work takes longer than the chosen pace.
      if (this.acc >= 1 && !this.climb.over) {
        // A minute can take several frames (HF yields after a public call), and positions move before the first yield.
        // Keep what was seen before the whole minute until it completes; any input, cancel or new session clears it.
        this.minuteBefore ??= {
          skip: this.skipping,
          stamp: this.skipping ? '' : eventStamp(this.climb),
          facts: this.skipping ? skipFacts(this.climb, this.heardTold) : null,
          read: this.slowUntil,
        };
        let complete = false;
        try {
          if (this.entry === 'file') {
            this.fileFrame ??= forkState(this.climb);
            complete = advanceFrame(this.fileFrame);
            if (complete) {
              const candidate = this.fileFrame;
              this.fileFrame = null;
              if (!this.fitsFile(candidate)) complete = false;
              else {
                this.climb = candidate;
                this.continuity.attach({ season: this.season, climb: candidate });
              }
            }
          } else complete = advanceFrame(this.climb);
        } catch (error) {
          complete = false;
          this.stoppedPage(error);
        }
        if (complete) {
          this.acc = Math.max(0, Math.min(1, this.acc - 1));
          this.afterStep();
          const begun = this.minuteBefore;
          this.minuteBefore = null;
          if (
            (begun.facts
              ? skipStops(begun.facts, this.climb, this.heardTold)
              : eventStamp(this.climb) !== begun.stamp) ||
            (!begun.skip && this.slowUntil > begun.read) ||
            (this.skipping && this.climb.minute - this.skipStarted >= 120)
          ) {
            const why = begun.facts ? skipStopWords(begun.facts, this.climb, this.heardTold) : '';
            if (begun.facts) tellHeard(this.heardTold, begun.facts, this.climb);
            if (why) this.stopWords = { text: why, at: this.climb.minute };
            this.skipping = false;
            this.acc = 0;
            this.slow();
          }
        }
      }
    } else this.acc = 0;
    if (this.playing && this.climb?.over) this.endClimb();
    // The day's last line is read before the evening begins.
    if (!held && this.endAt && now >= this.endAt && !this.tellUntil) this.debriefPage();
    if (this.climb) {
      this.scene.selected = this.target === 'all' ? null : this.target;
      this.scene.head = Math.max(this.noteEl.offsetHeight, this.tellEl.offsetHeight);
      this.scene.foot = Math.max(this.movementEl.offsetHeight, this.skipButton.offsetHeight + 8);
      this.scene.draw(this.climb, dt);
      this.placeBubbles(now);
      if (!this.saving && now - this.uiTick > 300) {
        this.uiTick = now;
        this.renderTop();
        this.renderSheet(true);
      }
      if (
        !this.transitioning &&
        !this.releaseBoundary &&
        !this.climb.hfPhase &&
        !this.fileFrame &&
        now - this.lastSave > this.saveEvery
      ) {
        this.lastSave = now;
        this.save();
      }
    }
    this.frameId = requestAnimationFrame(() => this.frame());
  }

  private finishFileFrame(): boolean {
    if (!this.fileFrame) return true;
    const candidate = this.fileFrame;
    this.fileFrame = null;
    try {
      drainAdvance(candidate);
    } catch (error) {
      this.stoppedPage(error);
      return false;
    }
    if (!this.fitsFile(candidate)) return false;
    this.climb = candidate;
    this.continuity.attach({ season: this.season, climb: candidate });
    this.afterStep();
    return true;
  }

  private afterStep(): void {
    this.continuity.closeDeaths();
    const c = this.climb;
    for (; this.shownLines < c.lines.length; this.shownLines++) {
      const l = c.lines[this.shownLines];
      if (l) this.showLine(l);
    }
    for (; this.shownJournal < c.journal.length; this.shownJournal++) {
      const j = c.journal[this.shownJournal];
      if (!j) continue;
      if (/fell|slipped|turned for home|would not|put you off|summit\.|stood on the summit/.test(j.text))
        this.slow();
      if (j.text.includes('stood on the summit') && j.who)
        this.stamp(`Summit · ${memberOf(j.who).name} · ${clock(j.at)}`);
      if (j.scene) this.tell({ text: j.text, at: j.at, where: this.placeOf(j), scene: true });
      // Key events far off still reach you: you see it happen, but you cannot speak to them.
      else if (j.who && !canHear(c, j.who) && /fell|slipped|untied|stood on the summit/.test(j.text))
        this.tell({ text: `Far off: ${j.text}`, at: j.at, where: '' });
      else if (/untied/.test(j.text) || (j.story && !this.skipping))
        this.tell({ text: j.text, at: j.at, where: '' });
    }
    // The promised hour arriving is a moment to be present for: slow down, and leave fast speed.
    const pr = c.promise;
    if (pr && pr.status === 'open' && c.minute === c.day * 1440 + pr.hour * 60) {
      this.slow();
    }
    // A note about the place where you stand goes once you have decided there.
    if (
      this.note?.here &&
      (c.leader.pos.place === null || c.leader.fixing || (this.note.id === 'tell' && c.leader.route))
    )
      this.dismissNote();
    const objected =
      !has(this.disc, 'insist') &&
      c.lines.some((l) => ['refused', 'deferred', 'modified'].includes(l.verdict));
    // Below the first stretch that takes a rope, an older note makes room: the next step leaves that place.
    const below = !has(this.disc, 'fix') && c.leader.pos.place !== null;
    if (!this.note || this.disc.seen.includes(this.note.id) || objected || below) {
      const n = nextNote(this.disc, c);
      if (n && n.id !== this.note?.id && (!below || !this.note || objected || n.id === 'fix'))
        this.showNote(n);
    }
  }

  private slow(ms: number = SLOW_MS): void {
    this.slowUntil = Math.max(this.slowUntil, performance.now() + ms);
  }

  private stamp(text: string): void {
    this.stampEl.textContent = displayText(text);
    this.stampEl.classList.add('on');
    this.stampUntil = performance.now() + 4200;
  }

  // ------------------------------------------------------------ input

  /** Taps right after a send are dropped: the sheet rebuilds under the finger, and a second tap would land elsewhere. */
  private sentAt = -Infinity;

  private send(inp: NewInput, also?: NewInput, more: NewInput[] = []): void {
    if (!this.current() || this.saving || this.transitioning) return;
    if (this.entry === 'file' && !this.finishFileFrame()) return;
    const c = this.entry === 'file' ? forkState(this.climb) : this.climb;
    if (!c) return;
    if (performance.now() - this.sentAt < 450) return;
    // Nothing stays focused after a send, so no key press can repeat the order.
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.sentAt = performance.now();
    // Words to people replace what they last said: an old yes never hangs on after a new order.
    for (const x of [inp, also])
      if (x?.t === 'say')
        for (const id of x.to === 'all' ? c.members.map((m) => m.id) : [x.to, ...(x.with ? [x.with] : [])])
          this.hideBubble(id);
    queueInput(c, inp);
    if (also) queueInput(c, also);
    for (const input of more) queueInput(c, input);
    // The word is spoken now: step the minute it applies in, so the answer comes at once.
    step(c);
    if (this.entry === 'file') {
      if (!this.fitsFile(c)) return;
      this.climb = c;
      this.continuity.attach({ season: this.season, climb: c });
    }
    this.afterStep();
    this.saySelf(also ?? inp);
    this.skipping = false;
    this.minuteBefore = null;
    this.stopWords = null;
    this.acc = 0;
    this.slow();
    if (this.note?.lit) {
      const lit = this.note.lit;
      const matched =
        (lit === 'lead' &&
          ((inp.t === 'lead' && inp.dir === 'up') || (inp.t === 'say' && inp.act === 'climb'))) ||
        (lit === 'climb' && inp.t === 'say' && inp.act === 'climb') ||
        (lit === 'tell' && inp.t === 'tell') ||
        (lit === 'promise' && inp.t === 'promise') ||
        (lit === 'rope' && inp.t === 'say' && inp.act === 'rope') ||
        (lit === 'fix' && inp.t === 'fix') ||
        (lit === 'with' && inp.t === 'lead' && inp.dir === 'with');
      if (matched) {
        const wasOpening = this.note.id === 'lead' || this.note.id === 'ask';
        this.dismissNote();
        if (wasOpening) {
          const next = nextNote(this.disc, c);
          if (next) this.showNote(next);
        }
      }
    }
    this.verb = null;
    this.partner = null;
    this.panel = 'main';
    this.renderSheet();
    this.save();
    if (c.over) this.endClimb();
  }

  private saySelf(inp: NewInput): void {
    let words = '';
    if (inp.t === 'say') {
      const who =
        inp.to === 'all'
          ? 'Everyone'
          : inp.act === 'gather' && inp.with
            ? `${memberOf(inp.to).name} and ${memberOf(inp.with).name}`
            : memberOf(inp.to).name;
      const what: Record<string, string> = {
        climb: 'keep climbing',
        descend: 'turn back',
        rest: 'take a rest',
        eat: 'eat something',
        wait: 'wait here',
        rope: `tie a rope between yourself and ${inp.with ? memberOf(inp.with).name : ''}`,
        pack: 'give me your pack',
        ahead: 'go on ahead and call down what you see',
        'scout-route': 'cross the next leg and report what you find when we can hear you',
        drink: 'drink',
        relieve: 'step aside',
        'escort-reach': `meet ${inp.with ? memberOf(inp.with).name : 'them'}, then consider going down together`,
        escort: `go down with ${inp.with ? memberOf(inp.with).name : 'them'}`,
        gather: 'come together and wait for each other',
      };
      const tone = inp.force === 'ask' ? '?' : inp.force === 'urge' ? '.' : '. Do it now.';
      words =
        inp.force === 'ask'
          ? `${who}, will you ${what[inp.act] ?? inp.act}?`
          : `${who}, ${what[inp.act] ?? inp.act}${tone}`;
    } else if (inp.t === 'tell') words = FACTS[inp.fact].words.replace(/^./, (x) => x.toUpperCase());
    else if (inp.t === 'promise') words = `We turn back at ${inp.hour}:00, wherever we are.`;
    else if (inp.t === 'share') words = 'Here, have some of my food.';
    else if (inp.t === 'fix') words = 'Wait. I will secure a rope to the route.';
    else if (inp.t === 'scout') words = 'Wait here. I’ll go and look.';
    if (words) this.bubble('leader', words, 'mine');
    if (this.climb.unheard.includes(this.climb.inputs.length - 1))
      this.bubble('leader', `${words} … Nobody is close enough to hear you.`, 'mine');
  }

  private pickTarget(id: string): void {
    if (this.panel === 'partner') {
      if (id !== this.target && id !== 'all') {
        // Pick A, pick B, then how hard: ask, urge or insist, as for any other word.
        this.partner = id;
        this.verb = 'rope';
        this.panel = 'force';
        this.renderSheet();
      }
      return;
    }
    this.target = id;
    if (this.panel === 'people') this.panel = 'main';
    this.renderSheet();
  }

  // ------------------------------------------------------------ bubbles and notes

  private showLine(l: Line): void {
    if (!l.says) return;
    const cls =
      l.verdict === 'assented'
        ? 'yes'
        : l.verdict === 'complied'
          ? 'grudging'
          : l.verdict === 'heard'
            ? ''
            : 'no';
    // Only the actual recorded HF words are spoken. Private voice trust does not
    // establish an observed gesture or a motive for turning away.
    this.bubble(l.who, l.says, cls);
    this.slow();
  }

  /** The pace outlasts a reload. A file plays in memory and keeps nothing here. */
  private setSpeed(speed: Speed): void {
    this.speed = speed;
    if (this.entry !== 'native') return;
    try {
      localStorage.setItem(PACE_KEY, speed);
    } catch {}
  }

  private keptSpeed(): Speed {
    if (this.entry !== 'native') return this.speed;
    try {
      return SPEEDS.find((speed) => speed === localStorage.getItem(PACE_KEY)) ?? 'auto';
    } catch {
      return 'auto';
    }
  }

  private hideBubble(who: string): void {
    const b = this.bubbles.get(who);
    if (!b) return;
    b.until = 0;
    b.el.classList.remove('on');
  }

  private bubble(who: string, text: string, cls: string): void {
    let b = this.bubbles.get(who);
    if (!b) {
      b = { el: h('div', 'bubble'), until: 0, minute: 0 };
      this.bubblesEl.append(b.el);
      this.bubbles.set(who, b);
    }
    const name = who === 'leader' ? 'you' : memberOf(who).name;
    b.el.className = `bubble ${cls}`;
    b.el.innerHTML = `<span class="who">${esc(name)}</span>${esc(displayText(text))}`;
    b.el.style.color = '';
    b.until = performance.now() + BUBBLE_MS;
    b.minute = this.climb.minute;
    requestAnimationFrame(() => b?.el.classList.add('on'));
  }

  private placeBubbles(now: number): void {
    // Lay bubbles out without overlap: above the speaker if there is room, else below the ground line.
    const W = this.sceneEl.clientWidth;
    const H = this.sceneEl.clientHeight;
    const placed: { l: number; r: number; t: number; b: number }[] = [];
    // The note and a line of the story sit over the scene, so the place each one takes is reserved like a placed bubble.
    for (const el of [this.noteEl, this.tellEl])
      if (el.offsetHeight > 0)
        placed.push({
          l: el.offsetLeft,
          r: el.offsetLeft + el.offsetWidth,
          t: el.offsetTop,
          b: el.offsetTop + el.offsetHeight,
        });
    // Drawn climbers and their names are obstacles too, except the speaker's own figure, which the bubble points at.
    let fixed: { l: number; r: number; t: number; b: number }[] = [];
    const hits = (l: number, r: number, t: number, bt: number) =>
      placed.find((q) => l < q.r + 4 && r > q.l - 4 && t < q.b + 3 && bt > q.t - 3) ??
      fixed.find((q) => l < q.r + 4 && r > q.l - 4 && t < q.b + 3 && bt > q.t - 3);
    const live = [...this.bubbles].filter(([who, b]) => {
      // A bubble lasts a few seconds and at most 20 minutes of the day, so fast time never leaves words hanging.
      // Then it leaves the page, or a screen reader would still read words from hours ago.
      if (now > b.until + BUBBLE_FADE_MS || this.climb.minute - b.minute > 20) {
        b.el.remove();
        this.bubbles.delete(who);
        return false;
      }
      const on = this.scene.at.has(who) && now <= b.until;
      if (!on) b.el.classList.remove('on');
      return on;
    });
    // Other people's answers claim space first; the player's own request is the one that gives way.
    const x = (who: string) => this.scene.at.get(who)?.x ?? 0;
    live.sort(([a], [b]) => Number(a === 'leader') - Number(b === 'leader') || x(a) - x(b));
    for (const [who, b] of live) {
      const at = this.scene.at.get(who);
      if (!at) continue;
      fixed = [];
      for (const [id, box] of this.scene.blocks ?? []) {
        if (id !== who) fixed.push(box.figure);
        if (box.label) fixed.push(box.label);
      }
      const bw = b.el.offsetWidth;
      const bh = b.el.offsetHeight;
      const cx = Math.max(bw / 2 + 4, Math.min(W - bw / 2 - 4, at.x));
      const l = cx - bw / 2;
      const r = cx + bw / 2;
      let bottom = at.y - 26;
      for (let q = hits(l, r, bottom - bh, bottom); q; q = hits(l, r, bottom - bh, bottom)) bottom = q.t - 3;
      if (bottom - bh < 4) {
        let top = at.y + 34;
        for (let q = hits(l, r, top, top + bh); q; q = hits(l, r, top, top + bh)) top = q.b + 3;
        bottom = top + bh;
      }
      // A crowded mountain cannot hold every speech bubble. Any bubble without a
      // clear slot inside the scene is hidden; its recorded answer stays in the
      // sheet below the controls (requestResult, answersSheet).
      const fits = (bt: number) => bt <= H - 4 && bt - bh >= 4 && !hits(l, r, bt - bh, bt);
      if (bw > W - 8 || !fits(bottom)) {
        // Try the free gaps between the scene edges and every placed obstacle, nearest the speaker first.
        const edges = [bh + 4, H - 4, ...[...placed, ...fixed].flatMap((q) => [q.t - 3, q.b + 3 + bh])];
        const free = edges.filter(fits).sort((m, n) => Math.abs(m - (at.y - 26)) - Math.abs(n - (at.y - 26)));
        if (bw > W - 8 || free.length === 0) {
          b.el.classList.remove('on');
          continue;
        }
        bottom = free[0] as number;
      }
      b.el.classList.add('on');
      placed.push({ l, r, t: bottom - bh, b: bottom });
      b.el.style.left = `${cx}px`;
      b.el.style.top = `${bottom}px`;
    }
  }

  private showNote(n: Note): void {
    this.note = n;
    const opening = n.id === 'lead' || n.id === 'ask';
    this.noteEl.innerHTML = opening
      ? '<button class="tutorial-skip" aria-label="Skip tutorial">Skip tutorial</button>'
      : `<button aria-label="Dismiss this note">×</button><span class="note-copy">${bold(n.text)}</span>`;
    const btn = this.noteEl.querySelector('button');
    if (btn)
      btn.onclick = () => {
        if (opening && !this.disc.seen.includes('intro-skip')) this.disc.seen.push('intro-skip');
        this.dismissNote();
        this.save();
      };
    if (n.unlock) markSeen(this.disc, { ...n, id: `${n.id}:unlock` });
    if (n.unlock && !this.disc.unlocked.includes(n.unlock)) this.disc.unlocked.push(n.unlock);
    this.slow(PACE.noteSlowMs);
    this.renderSheet();
    // The first two wait for the player. The others leave after a while; the buttons they name stay.
    this.noteUntil = opening ? 0 : performance.now() + (n.lit ? 30000 : 16000);
  }

  private dismissNote(): void {
    if (this.note) markSeen(this.disc, this.note);
    this.note = null;
    this.noteUntil = 0;
    this.noteEl.innerHTML = '';
    this.renderSheet();
  }

  /** Where a line of the story happens: where that person is, or where you are. */
  private placeOf(j: ClimbState['journal'][number]): string {
    const c = this.climb;
    const m = MOUNTAINS[c.mountain];
    // The day's first lines are told at the hut, also when somebody has set off by the time you read them.
    if (j.at <= c.startMinute) return 'the hut';
    const pos = j.who ? memberState(c, j.who).pos : c.leader.pos;
    const here = m?.places.find((x) => x.id === pos.place) ?? m?.legs.find((x) => x.id === pos.leg);
    return here ? routeName(here) : '';
  }

  /** Lines wait for each other, so that no line is replaced before it could be read. */
  private tell(line: Telling): void {
    this.tellings.push(line);
    if (!this.tellUntil) this.nextTelling();
  }

  /** The next line of the story. Without one the page is clear again, and the answer is false. */
  private nextTelling(): boolean {
    const line = this.tellings.shift();
    if (!line) {
      this.tellUntil = 0;
      this.tellEl.innerHTML = '';
      return false;
    }
    if (line.scene) {
      this.disc.told ??= [];
      if (!this.disc.told.includes(line.text)) this.disc.told.push(line.text);
    }
    const when = [clock(line.at), line.where].filter(Boolean).join(' · ');
    this.tellEl.className = line.scene ? 'telling scene-line' : 'telling';
    this.tellEl.innerHTML = `${line.scene ? `<small>${esc(when)}</small>` : ''}<span class="hand">${esc(displayText(line.text))}</span>`;
    this.slow(PACE.noteSlowMs);
    this.tellUntil = performance.now() + (line.scene ? 14000 : 8000);
    return true;
  }

  // ------------------------------------------------------------ rendering

  private renderAll(): void {
    this.renderTop();
    this.renderSheet();
    this.noteEl.innerHTML = '';
  }

  private renderTop(): void {
    const c = this.climb;
    if (!c) return;
    const m = MOUNTAINS[c.mountain];
    if (!this.pageOpen()) this.root.dataset.screen = 'climb';
    const phase = this.pageOpen() ? this.pageKind : 'climb';
    // The day is over on the results page and the season's last page: the promise is told there, in the past.
    const promised = phase === 'debrief' || phase === 'season' ? null : c.promise;
    this.whereEl.innerHTML =
      phase === 'title'
        ? '<a href="https://pocketpicnic.party/?who=story">All games</a>'
        : // Each phrase stays whole when the title wraps; the visible text is unchanged.
          [
            `${m?.name ?? ''} ·`,
            `${phase === 'debrief' ? 'today’s results' : phase === 'season' ? 'the season' : clock(c.minute)}${phase === 'hut' || promised ? ' ·' : ''}`,
            ...(phase === 'hut' ? ['at the hut'] : promised ? [`turn back at ${promised.hour}:00`] : []),
          ]
            .map((part) => `<span class="where-part">${esc(part)}</span>`)
            .join(' ');
    const minute = c.minute - c.day * 1440;
    this.dayBar.style.setProperty('--dusk', `${(((m?.duskMinuteOfDay ?? 1170) - 240) / 1140) * 100}%`);
    this.dayBar.innerHTML = `<span class="day-dawn">04</span><span class="day-dusk"></span><span class="day-now" style="left:${Math.max(0, Math.min(100, ((minute - 240) / 1140) * 100))}%"></span>${c.promise ? `<span class="day-promise" aria-label="Turn at ${esc(String(c.promise.hour))}:00" style="left:${((c.promise.hour * 60 - 240) / 1140) * 100}%"></span>` : ''}`;
    this.dayBar.setAttribute(
      'aria-label',
      `Daylight, ${clock(c.minute)}${c.promise ? `, promised time to turn back, ${c.promise.hour}:00` : ''}`,
    );
    this.paceEl.textContent =
      this.infoEl || this.menuEl || this.pageOpen()
        ? 'Time has stopped'
        : this.panel !== 'main' || this.verb !== null
          ? 'Time stops while you choose'
          : this.skipping
            ? 'Skipping…'
            : performance.now() < this.slowUntil
              ? (this.stopReason() ??
                (attentionNeeded(c)
                  ? `${attentionWords(c)} Time moves slowly while you read.`
                  : (nightWarning(c) ?? 'Time moves slowly while you read.')))
              : attentionNeeded(c)
                ? attentionWords(c)
                : (nightWarning(c) ?? this.stopReason() ?? '');
    // It keeps its place while a climb is on. Only the promised hour takes it away: you turn, or you lead on.
    this.skipButton.hidden = this.pageOpen() || this.panel !== 'main' || skipHeld(c);
    this.skipButton.disabled = this.skipping;
  }

  /** The reason the last Skip stopped, until the player acts or half an hour of game time has passed. */
  private stopReason(): string | null {
    const stop = this.stopWords;
    return stop && this.climb.minute - stop.at < 30 ? stop.text : null;
  }

  private sheetKey = '';

  /** Rebuild the sheet; `ifChanged` skips it when nothing it shows has changed, so a tap is never lost mid-rebuild. */
  private renderSheet(ifChanged = false): void {
    const c = this.climb;
    if (!c) return;
    const L = c.leader;
    this.movementEl.textContent = [this.ownWords(), this.movementWords()].filter(Boolean).join(' ');
    const pairInput = c.inputs.findLast(
      (input) => input.t === 'say' && (input.act === 'rope' || input.act === 'gather'),
    );
    const key = JSON.stringify([
      this.panel,
      this.skipping,
      performance.now() < this.slowUntil,
      this.verb,
      this.target,
      this.partner,
      this.note?.lit,
      this.disc.unlocked,
      c.known,
      c.promise,
      c.fixed,
      L.pos.place,
      L.pos.leg,
      L.path.length,
      L.move !== null,
      L.move?.dir,
      L.follow,
      L.near,
      this.movementWords(),
      c.inputs.length,
      c.lines.length,
      L.fixing,
      L.scouting,
      L.rations,
      c.members.map((x) => [
        x.homeAt !== null,
        x.move?.dir,
        canHear(c, x.id),
        x.ropedTo,
        x.pack,
        x.rations > 0 || x.pos.place === MOUNTAINS[c.mountain]?.hut,
        distance(c, x.pos, L.pos) < 40,
        this.panel === 'partner' ? this.partnerWords(x.id) : null,
      ]),
      Math.floor((c.minute % 1440) / 60),
      c.members.map((x) => (x.asks ? x.id : '')),
      c.members.map(
        (x) => x.gather && [x.gather.with, distance(c, x.pos, memberState(c, x.gather.with).pos) < 40],
      ),
      c.people.map((p) => (p.activity?.affordanceId.startsWith('gather:') ? p.activity.affordanceId : null)),
      pairInput?.t === 'say' &&
        pairInput.with &&
        distance(c, memberState(c, pairInput.to).pos, memberState(c, pairInput.with).pos) < 40,
      // The words the chips and the result panel show: seen movement and position, recorded talk, and current jobs.
      c.members.map((x) => this.chipWords(x.id)),
      c.journal.length,
      c.unheard.length,
      c.members.map((x) => {
        const activity = personOf(c, x.id).activity;
        return [
          c.hfRequests[x.id]?.input ?? null,
          activity ? [activity.endsAt, activity.affordance.label] : null,
        ];
      }),
    ]);
    if (ifChanged && key === this.sheetKey) return;
    this.sheetKey = key;
    this.sheet.className = `sheet lk-sheet sheet-${this.panel}`;
    this.syncStage();
    // Drawn apart, then brought onto the page: a control that stays is never replaced under a finger.
    const sh = h('div');
    // Who you speak to.
    const chips = h('div', 'row targets');
    const mk = (id: string, label: string, far: boolean, sub = '', spoken = sub) => {
      if (this.panel === 'partner' && (id === this.target || id === 'all')) return;
      if (this.panel === 'force' && this.verb === 'rope' && (id === this.partner || id === 'all')) return;
      const b = h('button', `chip${far ? ' far' : ''}`, `${esc(label)}<small>${esc(sub)}</small>`);
      const pressed = this.panel === 'partner' ? this.partner === id : this.target === id;
      b.setAttribute('aria-pressed', String(pressed));
      b.setAttribute('aria-label', spoken ? `${label}: ${spoken}` : label);
      b.dataset.key = `to:${id}`;
      b.onclick = () => this.pickTarget(id);
      chips.append(b);
    };
    const anyNear = c.members.some((x) => x.homeAt === null && canHear(c, x.id));
    mk('all', 'everyone', !anyNear);
    for (const x of MEMBERS) {
      // Short on the chip; the full sentence is the accessible name.
      const words = this.chipWords(x.id);
      const pair = this.panel === 'partner' ? this.partnerWords(x.id) : '';
      const hearing = words.far ? `${x.they === 'she' ? 'She' : 'He'} cannot hear you. ` : '';
      mk(x.id, x.name, words.far, pair ? hearing + pair : words.short, pair ? hearing + pair : words.spoken);
    }
    const label = h('div', 'label');
    const tgt = this.target === 'all' ? 'everyone' : memberOf(this.target).name;
    label.innerHTML =
      this.panel === 'partner'
        ? `<span>Who should tie a rope to ${esc(tgt)}?</span>`
        : this.panel === 'force' && this.verb === 'rope' && this.partner
          ? `<span>How firmly will you ask ${esc(tgt)} to tie a rope to ${esc(memberOf(this.partner).name)}?</span>`
          : this.panel === 'leader-more'
            ? '<span>More moves for you</span>'
            : `<span>Speak to ${esc(tgt)}</span><span>${esc(this.tiedWords())}</span>`;
    if (this.panel === 'route') label.innerHTML = '<span>Which way up?</span>';
    if (this.panel === 'scout') label.innerHTML = '<span>Which way will you look at?</span>';
    if (this.panel === 'people')
      label.innerHTML = `<span>Who do you want to speak to?</span><span>${esc(this.tiedWords())}</span>`;
    if (this.panel === 'more') label.innerHTML = `<span>More requests to ${esc(tgt)}</span>`;
    if (this.panel === 'calls') label.innerHTML = '<span>Back to everyone</span>';
    if (this.panel === 'force')
      label.innerHTML = `<span>${esc(tgt)}: ${esc(this.requestName(this.verb ?? 'climb'))}</span>`;
    const cancel = h('button', 'sheet-back', '←');
    cancel.setAttribute('aria-label', this.panel === 'leader-more' ? 'Back' : 'Back to requests');
    cancel.onclick = () => {
      this.verb = null;
      this.partner = null;
      this.panel = 'main';
      this.renderSheet();
    };
    if (this.panel !== 'main') label.prepend(cancel);
    const targetControls = h('div', 'target-controls');
    if (this.panel === 'people' || this.panel === 'partner') targetControls.append(chips);
    // On the main sheet the first button says whom you speak to. The line above it is for what that button cannot say.
    if (this.panel === 'main') label.innerHTML = `<span>${esc(this.targetWords())}</span>`;
    sh.append(label, targetControls);
    // The warning folds out below the controls: opening it never pushes the request buttons out of reach.
    const notice = fieldNotice(c);
    const noticeEl = notice
      ? h('details', 'field-notice', `<summary>Route and weather warning</summary><p>${esc(notice)}</p>`)
      : null;
    const calls = h('div', 'pending-calls');
    // Someone asks who will go down with them: the player's answer, as words to people.
    // Requests queue: one prompt at a time, the oldest first, labelled by its asker; the next replaces it.
    // A fresh hurt calls the leader: go to them, or (in earshot) turn them back.
    const hurt = this.panel === 'main' || this.panel === 'calls' ? hurtCall(c) : null;
    if (hurt) {
      const nm = memberOf(hurt.who).name;
      const obj = memberOf(hurt.who).they === 'she' ? 'her' : 'him';
      const going = c.leader.near === hurt.who || c.leader.follow === hurt.who;
      const down = memberState(c, hurt.who).move?.dir === 'down';
      // Another line on the sheet already says who is out of earshot, unless this call stands alone.
      const saidFar = this.target === 'all' && (this.heardTarget() || down || going);
      const bar = h(
        'div',
        `ask-bar hurt${hurt.near ? '' : ' faint'}`,
        `<span><b>${esc(nm)}</b> fell on ${esc(hurt.where)} and is ${hurt.badly ? 'badly hurt' : 'hurt'}. ${memberOf(hurt.who).they === 'she' ? 'She' : 'He'} will not climb higher today.${hurt.near || saidFar ? '' : ` ${memberOf(hurt.who).they === 'she' ? 'She' : 'He'} is too far away to hear you.`}${down ? ` ${memberOf(hurt.who).they === 'she' ? 'She' : 'He'} is walking down.` : ''}${going ? ` You are on the way to ${obj}.` : ''}</span>`,
      );
      // Once the leader is on the way there is nothing more to press for it.
      // The explicit approach walks the leader alone until they are beside the person; "stay with" stops far short.
      const go = h('button', 'force', `walk to ${esc(nm)}`);
      go.onclick = () => this.send({ t: 'lead', dir: 'near', who: hurt.who });
      if (!going) bar.append(go);
      if (hurt.near && memberState(c, hurt.who).move?.dir !== 'down') {
        const back = h('button', 'force', `turn ${obj} back`);
        back.onclick = () => this.send({ t: 'say', to: hurt.who, act: 'descend', force: 'urge' });
        bar.append(back);
      }
      calls.append(bar);
    }
    // Beside someone hurt: what you can do for them, in the requests the game already has.
    const help = !hurt && (this.panel === 'main' || this.panel === 'calls') ? helpCall(c) : null;
    if (help) {
      const who = memberOf(help.who);
      const obj = who.they === 'she' ? 'her' : 'him';
      const bar = h(
        'div',
        'ask-bar hurt',
        `<span>You are beside <b>${esc(who.name)}</b>, who is ${help.badly ? 'badly hurt' : 'hurt'}.</span>`,
      );
      const down = h('button', 'force', `go down with ${obj}`);
      down.onclick = () =>
        this.send(
          { t: 'say', to: help.who, act: 'descend', force: 'urge' },
          { t: 'lead', dir: 'with', who: help.who },
        );
      bar.append(down);
      if (help.pack) {
        const pack = h('button', 'force', `take ${who.they === 'she' ? 'her' : 'his'} pack`);
        pack.onclick = () => this.send({ t: 'say', to: help.who, act: 'pack', force: 'ask' });
        bar.append(pack);
      }
      calls.append(bar);
    }
    // The promised hour: who can hear the call to turn, and who is too far.
    const due = this.panel === 'main' || this.panel === 'calls' ? promiseDue(c) : null;
    if (due) {
      const bar = h(
        'div',
        'ask-bar hurt',
        `<span>It is <b>${esc(String(due.hour))}:00</b>, the time you promised to turn back.</span><div class="call-names"><span>In earshot</span>${due.near.map((id) => `<span class="chip">${esc(memberOf(id).name)}</span>`).join('') || '<span>Nobody</span>'}</div><div class="call-names"><span>Too far to hear</span>${due.far.map((id) => `<span class="chip far">${esc(memberOf(id).name)}</span>`).join('') || '<span>Nobody</span>'}</div>`,
      );
      const all = h('button', 'force', 'we all turn');
      all.onclick = () =>
        this.send({ t: 'lead', dir: 'down' }, { t: 'say', to: 'all', act: 'descend', force: 'urge' });
      bar.append(all);
      calls.append(bar);
    }
    const queue = openAsks(c);
    const asking = queue[0];
    if (asking && !hurt && !help && !due && (this.panel === 'main' || this.panel === 'calls')) {
      const nm = memberOf(asking.id).name;
      const near = canHear(c, asking.id);
      const below = posXY(c, asking.pos).alt < posXY(c, c.leader.pos).alt;
      const obj = memberOf(asking.id).they === 'she' ? 'her' : 'him';
      // Out of earshot the call still carries, faintly: walking back to answer it is the player's choice.
      const bar = h(
        'div',
        `ask-bar${near ? '' : ' faint'}`,
        near
          ? `<span><b>${esc(nm)}</b>: “${esc(c.lines.findLast((l) => l.who === asking.id && l.reason === 'asks:company')?.says ?? askingWords(c))}”</span>`
          : `<span><b>${esc(nm)}</b> wants to go down. ${memberOf(asking.id).they === 'she' ? 'She' : 'He'} is far ${below ? 'below' : 'above'} you and cannot hear you.</span>`,
      );
      // Someone who asks the same question comes first: the two can go together.
      const helpers = [...c.members].sort((a, b) => Number(!!b.asks) - Number(!!a.asks));
      for (const o of helpers) {
        if (o.id === asking.id || o.homeAt !== null || !canHear(c, o.id)) continue;
        const b = h('button', 'force', `send ${esc(memberOf(o.id).name)}`);
        b.onclick = () =>
          this.send({
            t: 'say',
            to: o.id,
            act: c.fieldRules ? 'escort-reach' : 'escort',
            force: 'ask',
            with: asking.id,
          });
        bar.append(b);
      }
      if (near) {
        const w = h('button', 'force', 'ask to wait');
        w.onclick = () => this.send({ t: 'say', to: asking.id, act: 'wait', force: 'ask' });
        const all = h('button', 'force', 'we all turn');
        all.onclick = () =>
          this.send({ t: 'lead', dir: 'down' }, { t: 'say', to: 'all', act: 'descend', force: 'urge' });
        bar.append(w, all);
      } else if (below) {
        const back = h('button', 'force', `go back to ${obj}`);
        back.onclick = () => this.send({ t: 'lead', dir: 'down' });
        bar.append(back);
      }
      calls.append(bar);
    }

    if (this.panel === 'main' && !due) {
      const words = c.members
        .filter((m) => m.asks && m.homeAt === null)
        .flatMap((m) => {
          const helper = companyComing(c, m.id);
          return helper ? [`${memberOf(helper).name} is on the way to ${memberOf(m.id).name}.`] : [];
        });
      if (words.length) label.append(h('span', 'on-the-way', esc(words.join(' '))));
    }
    if (asking && !hurt && !help && !due && this.panel === 'main') {
      const banner = h('button', 'company-banner', `${esc(askingWords(c).slice(0, -1))} ▸`);
      banner.onclick = () => {
        this.panel = 'calls';
        this.renderSheet();
      };
      label.replaceWith(banner);
    }
    // A fall keeps the people row: pick someone and their requests sit under the call. The promised hour replaces it.
    const pickedOne = this.target !== 'all';
    // Once the one who fell is walking down, or you are walking to them, the others can be asked again.
    const answered = !!hurt && (memberState(c, hurt.who).move?.dir === 'down' || c.leader.near === hurt.who);
    if ((due || (hurt && !pickedOne && !answered)) && this.panel === 'main') {
      if (due) sh.innerHTML = '';
      calls.classList.add('call-takeover');
      sh.append(calls);
      if (!due) {
        const row = h('div', 'verbs people-verbs');
        row.append(this.speakTo());
        sh.append(row);
      }
    } else if ((hurt || help) && this.panel === 'main') {
      sh.append(calls, this.peopleVerbs(), this.requestResult());
    } else if (this.panel === 'main') {
      sh.append(this.peopleVerbs(), this.requestResult());
    } else if (this.panel === 'calls') {
      sh.append(calls);
    } else if (this.panel === 'more') {
      sh.append(this.peopleVerbs());
      if (this.target !== 'all') {
        const talk = h(
          'button',
          'btn',
          `Ask ${esc(tgt)} about ${esc(DISCOVERIES[this.target]?.displayTopic ?? DISCOVERIES[this.target]?.topic ?? 'their life')}`,
        );
        talk.disabled = !this.heardTarget();
        talk.onclick = () => this.send({ t: 'ask-life', to: this.target });
        sh.append(talk);
      }
    } else if (this.panel === 'leader-more') {
      sh.append(this.leaderRow(true));
    } else if (this.panel === 'answers') {
      sh.append(this.answersSheet());
    } else if (this.panel === 'partner') {
      sh.append(
        h(
          'p',
          'request-summary',
          `${esc(tgt)} and the person you pick tie in together. Each of them can refuse.`,
        ),
      );
    } else if (this.panel === 'force') {
      // The line above the buttons already says who is asked for what.
      sh.append(this.forceRow());
      const replies = this.requestReplies(this.verb ?? 'climb');
      if (replies) sh.append(replies);
    } else if (this.panel === 'tell') sh.append(this.tellRow());
    else if (this.panel === 'promise') sh.append(this.promiseRow());
    else if (this.panel === 'route') sh.append(this.routeRow());
    else if (this.panel === 'scout') sh.append(this.routeRow(true));
    if (noticeEl && !(due && this.panel === 'main')) sh.append(noticeEl);
    patchChildren(this.sheet, sh);
    const bar = h('div');
    bar.append(this.leaderRow());
    patchChildren(this.leaderBar, bar);
    this.renderTop();
  }

  private verbBtn(id: string, label: string, enabled: boolean, onclick: () => void): HTMLElement {
    const b = h('button', 'verb', `<span>${esc(label)}</span>`) as HTMLButtonElement;
    b.dataset.key = `verb:${id}`;
    b.disabled = !enabled;
    if (this.note?.lit === id || this.verb === id) b.classList.add('lit');
    if (
      (this.note?.id === 'lead' && id === 'lead') ||
      (this.note?.id === 'ask' && id === 'climb' && this.panel === 'main')
    ) {
      const cue = h('small', 'tutorial-cue', esc(this.note.cue ?? this.note.text));
      b.append(cue);
    }
    b.onclick = onclick;
    const wrap = h('div', 'verb-option');
    wrap.dataset.key = id;
    wrap.append(b);
    return wrap;
  }

  private heardTarget(): boolean {
    const c = this.climb;
    if (this.target === 'all') return c.members.some((x) => x.homeAt === null && canHear(c, x.id));
    const mem = memberState(c, this.target);
    return mem.homeAt === null && canHear(c, this.target);
  }

  /** On the main sheet, above the requests: what can be seen of the one you picked, or who cannot hear you. */
  private targetWords(): string {
    const c = this.climb;
    if (this.target !== 'all') return this.chipWords(this.target).spoken;
    const out = c.members.filter((x) => x.homeAt === null);
    const deaf = out.filter((x) => !canHear(c, x.id)).map((x) => x.id);
    return deaf.length && deaf.length < out.length ? `${namesOf(deaf)} cannot hear you.` : this.tiedWords();
  }

  /** Whom you speak to, and the way to speak to somebody else. */
  private speakTo(): HTMLElement {
    const name = this.target === 'all' ? 'everyone' : memberOf(this.target).name;
    const to = h('button', 'verb speak-to', `<span>to ${esc(name)} ▾</span>`);
    to.dataset.key = 'speak-to';
    to.setAttribute('aria-label', `You speak to ${name}. Pick someone else.`);
    to.onclick = () => {
      this.panel = 'people';
      this.renderSheet();
    };
    return to;
  }

  /**
   * Requests to people. The main sheet holds the two that matter at every step; the rest are behind one button. A
   * request that cannot be made now is not shown. Where one step would make it possible, a sentence says which.
   */
  private peopleVerbs(): HTMLElement {
    const c = this.climb;
    const g = h('div', 'verbs people-verbs');
    const more = this.panel === 'more';
    const ok = this.heardTarget();
    const one = this.target !== 'all' ? memberOf(this.target) : undefined;
    const mem = one ? memberState(c, one.id) : undefined;
    const subject = one ? (one.they === 'she' ? 'She' : 'He') : 'They';
    const object = one ? (one.they === 'she' ? 'her' : 'him') : 'them';
    const hut = MOUNTAINS[c.mountain]?.hut;
    const everyoneHome = c.members.every((x) => x.homeAt !== null);
    const unheard = everyoneHome
      ? c.leader.pos.place === hut
        ? 'Everyone is back at the hut.'
        : 'Everyone else is back at the hut. Go down to end the day.'
      : mem && mem.homeAt !== null
        ? `${subject} is back at the hut for today.`
        : `${subject} cannot hear you. Walk closer.`;
    const near = !!mem && distance(c, mem.pos, c.leader.pos) < 40;
    // Match the offer builder: the hut provides food without consuming carried rations.
    const foodAvailable = (x: ClimbState['members'][number]) => x.rations > 0 || x.pos.place === hut;
    const noFood = mem
      ? !foodAvailable(mem)
      : c.members.every((x) => x.homeAt !== null || !canHear(c, x.id) || !foodAvailable(x));
    const choose = (v: string) => () => {
      if (v === 'rest' || v === 'eat' || v === 'wait') {
        this.send({ t: 'say', to: this.target, act: v, force: 'ask' });
        return;
      }
      this.verb = v;
      this.panel = v === 'rope' ? 'partner' : 'force';
      this.renderSheet();
    };
    const verb = (id: string, label: string, go: () => void = choose(id)) =>
      g.append(this.verbBtn(id, label, true, go));
    const reasons: string[] = [];
    if (!ok) reasons.push(unheard);
    else if (noFood)
      reasons.push(
        `${subject} ${one ? 'has' : 'have'} no food left.${c.leader.rations > 0 ? ' You can share yours.' : ' There is more at the hut.'}`,
      );
    const walk = () => {
      if (!everyoneHome && (!mem || mem.homeAt === null) && !c.leader.near && !c.leader.follow)
        g.append(this.withBtn());
    };
    if (!more) {
      if (!everyoneHome) g.append(this.speakTo());
      if (ok) {
        // Somebody hurt today does not climb higher, whoever asks.
        // Beside somebody who needs your help, the only word to everyone is to turn back. Pick a person for the rest.
        const helping = !mem && !!helpCall(c);
        if (!helping && (!mem || !hurtToday(mem))) verb('climb', 'climb on');
        verb('descend', 'turn back');
        const open = h('button', 'verb more-actions', 'more requests ▾');
        open.dataset.key = 'more-requests';
        if (this.note?.lit === 'rope') open.classList.add('lit');
        open.setAttribute('aria-label', 'More requests to people');
        open.onclick = () => {
          this.panel = 'more';
          this.renderSheet();
        };
        if (!helping && (mem || !hurtCall(c))) g.append(open);
      } else walk();
    } else if (ok) {
      verb('rest', 'rest');
      if (!noFood) verb('eat', 'eat');
      verb('wait', 'wait');
      if (has(this.disc, 'tell') && mem && !hurtToday(mem))
        verb(c.fieldRules ? 'scout-route' : 'ahead', c.fieldRules ? 'scout crossing' : 'go ahead');
      if (has(this.disc, 'rope') && mem && !mem.ropedTo) verb('rope', 'rope up');
      if (has(this.disc, 'pack') && near && mem.pack) verb('pack', 'take pack');
      if (has(this.disc, 'share') && near && c.leader.rations > 0)
        verb('share', 'share food', () => this.send({ t: 'share', to: this.target }));
      const gives = [
        has(this.disc, 'pack') && mem?.pack ? `take ${one?.they === 'she' ? 'her' : 'his'} pack` : '',
        has(this.disc, 'share') && c.leader.rations > 0 ? 'share your food' : '',
      ].filter(Boolean);
      if (mem && !near && gives.length) {
        reasons.push(`Walk to ${object} to ${gives.join(' or ')}.`);
        walk();
      }
      if (!mem && (has(this.disc, 'rope') || has(this.disc, 'pack')))
        reasons.push('Pick one person to ask for more.');
    } else walk();
    if (reasons.length) g.prepend(h('p', 'verbs-reason', esc(reasons.join(' '))));
    return g;
  }

  /** Walk with the whole party, or to the one you picked. */
  private withBtn(): HTMLElement {
    const one = this.target !== 'all' ? memberOf(this.target) : undefined;
    return this.verbBtn('with', one ? `walk to ${one.name}` : 'stay with them', true, () =>
      this.send({ t: 'lead', dir: one ? 'near' : 'with', who: one ? one.id : 'party' }),
    );
  }

  /**
   * Your own moves. The main sheet holds up, down and one more: stop while you walk, or the one thing to do where you
   * stand. Moves that cannot be made now are not shown.
   */
  private leaderRow(extra = false): HTMLElement {
    const c = this.climb;
    const m = MOUNTAINS[c.mountain];
    const g = h('div', 'verbs movement-verbs');
    const L = c.leader;
    const atFork = !!m && !!L.pos.place && forkOf(m) === L.pos.place && !L.move;
    const ups = m && L.pos.place && !L.move && !L.fixing ? legsUp(m, L.pos.place) : [];
    const walking = L.move !== null || !!L.follow || !!L.near;
    const fix = () => this.verbBtn('fix', 'secure a rope', true, () => this.send({ t: 'fix' }));
    const scout = () =>
      this.verbBtn('scout', 'scout', true, () => {
        if (ups.length > 1) {
          this.panel = 'scout';
          this.renderSheet();
        } else this.send({ t: 'scout' });
      });
    // At a fork the way up is not chosen yet, so looking comes first. The route picker offers the rope, beside the way it is for.
    const canFix = has(this.disc, 'fix') && !!ropeHere(c) && !atFork;
    const canScout = has(this.disc, 'tell') && ups.length > 0 && !L.scouting;
    const here = walking ? null : canFix ? 'fix' : canScout && atFork ? 'scout' : null;
    const wrap = h('div', 'leader-controls');
    const rest: HTMLElement[] = [];
    // With nobody in earshot the row above already offers to walk to them.
    if (this.heardTarget()) rest.push(this.withBtn());
    if (canScout && here !== 'scout') rest.push(scout());
    if (canFix && here !== 'fix') rest.push(fix());
    if (has(this.disc, 'tell') && c.known.length > 0 && c.members.some((x) => canHear(c, x.id)))
      rest.push(
        this.verbBtn('tell', 'tell', true, () => {
          this.panel = 'tell';
          this.renderSheet();
        }),
      );
    if (has(this.disc, 'promise') && c.promise === null)
      rest.push(
        this.verbBtn('promise', 'promise', true, () => {
          this.panel = 'promise';
          this.renderSheet();
        }),
      );
    if (extra) {
      g.append(...rest);
      if (!rest.length) g.append(h('p', 'verbs-reason', 'There is nothing more to do here.'));
      wrap.append(g);
      return wrap;
    }
    const summit = L.pos.place === m?.summit;
    if (!summit)
      g.append(
        this.verbBtn('lead', 'lead on', true, () => {
          if (atFork) {
            this.panel = 'route';
            this.renderSheet();
          } else this.send({ t: 'lead', dir: 'up' });
        }),
      );
    if (L.path.length > 0 || L.pos.leg !== null)
      g.append(this.verbBtn('down', 'go down', true, () => this.send({ t: 'lead', dir: 'down' })));
    if (walking) g.append(this.verbBtn('stop', 'stop', true, () => this.send({ t: 'lead', dir: 'stop' })));
    else if (here) g.append(here === 'fix' ? fix() : scout());
    const more = h('button', 'verb more-actions', 'more moves ▾');
    more.dataset.key = 'more-moves';
    const lit = this.note?.lit;
    if (lit === 'promise' || (lit === 'tell' && here !== 'scout') || (lit === 'with' && this.heardTarget()))
      more.classList.add('lit');
    more.setAttribute('aria-label', 'More moves for you');
    more.onclick = () => {
      this.panel = 'leader-more';
      this.renderSheet();
    };
    // One move needs no list of its own.
    if (rest.length > 1) g.append(more);
    else g.append(...rest);
    wrap.append(h('div', 'label you-label', '<span>you</span>'), g);
    return wrap;
  }

  /** Who is tied to whom, by name. */
  private tiedWords(): string {
    const pairs = this.climb.members.filter((x) => x.ropedTo && x.id < x.ropedTo);
    if (!pairs.length) return '';
    return `Tied together: ${pairs.map((x) => `${memberOf(x.id).name} and ${memberOf(x.ropedTo as string).name}`).join('; ')}.`;
  }

  /** People who lost some trust in you over this request, by the engine's own record. */
  private pushedWords(input: Extract<ClimbState['inputs'][number], { t: 'say' }>, answers: Line[]): string {
    if (input.force === 'ask') return '';
    const c = this.climb;
    const from = (input.at - 1) * 60_000;
    const pushed = answers
      .map((line) => line.who)
      .filter((who) =>
        personOf(c, who)
          .will.voices.find((voice) => voice.voiceId === 'leader')
          ?.history.some((change) => change.at >= from && change.delta < 0),
      );
    if (!pushed.length) return '';
    return `You pushed ${namesOf(pushed)} too hard. ${pushed.length > 1 ? 'They trust' : memberOf(pushed[0] as string).they === 'she' ? 'She trusts' : 'He trusts'} you a little less.`;
  }

  /** For the partner picker: where this person stands against the selected target, and whether either is tied. Words only. */
  private partnerWords(id: string): string {
    const c = this.climb;
    if (this.target === 'all' || id === this.target) return '';
    const a = memberState(c, id);
    const b = memberState(c, this.target);
    if (a.homeAt !== null) return 'At the hut.';
    if (b.homeAt !== null) return `${memberOf(this.target).name} is at the hut.`;
    if (a.ropedTo) return 'Already tied to someone.';
    if (b.ropedTo) return `${memberOf(this.target).name} is already tied.`;
    return distance(c, a.pos, b.pos) < 40
      ? `Close to ${memberOf(this.target).name}.`
      : `Far from ${memberOf(this.target).name}.`;
  }

  /** The words on one person's chip: what can be seen and heard now. Also part of the sheet's refresh key. */
  private chipWords(id: string): { far: boolean; short: string; spoken: string } {
    const c = this.climb;
    const x = memberOf(id);
    const mem = memberState(c, id);
    const far = mem.homeAt === null && !canHear(c, id);
    const mood = moodWord(personOf(c, id), coldAt(c.seed, c.weather, c.minute, posXY(c, mem.pos).alt));
    const who = x.they === 'she' ? 'She' : 'He';
    const hearing =
      mem.homeAt !== null
        ? `${who} is at the hut.`
        : far
          ? `${who} cannot hear you.`
          : mood
            ? `${who} looks ${mood}.`
            : '';
    // A call to go down is the person's own recorded ask; it says nothing about who agreed to what.
    const company =
      mem.asks && mem.homeAt === null && mem.move?.dir !== 'down'
        ? `${who} wants to go down and asked who will come with ${x.they === 'she' ? 'her' : 'him'}.`
        : '';
    const said = [hearing, company].filter(Boolean).join(' ');
    return {
      far,
      short:
        mem.homeAt !== null
          ? hearing
          : `${hearing} ${company ? 'asks who will go down' : ''} ${this.seenMoving(mem, true)}`.trim(),
      spoken: mem.homeAt !== null ? hearing : `${said} ${this.seenMoving(mem)}`.trim(),
    };
  }

  /** What anyone watching the slope can see: walking or not, which way, and above or below the leader. */
  private seenMoving(mem: MemberState, short = false): string {
    const c = this.climb;
    const alt = posXY(c, mem.pos).alt - posXY(c, c.leader.pos).alt;
    const side = alt > 20 ? 'above you' : alt < -20 ? 'below you' : 'level with you';
    const dir = mem.move?.dir;
    const doing = this.activityWords(mem);
    if (short)
      return `${side}${dir === 'up' ? ', walking up' : dir === 'down' ? ', walking down' : doing ? `, ${doing.word}` : ''}`;
    const company = !!mem.asks && mem.homeAt === null;
    const still = doing ? doing.long : company ? 'Standing still' : 'Not walking';
    return `${dir === 'up' ? (company ? 'Still walking up' : 'Walking up') : dir === 'down' ? 'Walking down' : still}, ${side}.`;
  }

  /** A recorded, accepted activity that can be seen from here: only the plain action, never why. */
  private activityWords(mem: MemberState): { word: string; long: string } | null {
    const c = this.climb;
    const activity = personOf(c, mem.id).activity;
    const word = activity ? ACTIVITY_WORDS[activity.action] : undefined;
    if (!activity || !word || mem.homeAt !== null || mem.move || !canHear(c, mem.id)) return null;
    if (activity.endsAt <= c.minute) return null;
    return {
      word,
      long: `${word[0]?.toUpperCase()}${word.slice(1)} until about ${clock(activity.endsAt)}`,
    };
  }

  /** The player's own day: where you are, which way you are going, your food and what you carry for others. */
  private ownWords(): string {
    const c = this.climb;
    const L = c.leader;
    const m = MOUNTAINS[c.mountain];
    const at = L.pos.place
      ? m?.places.find((x) => x.id === L.pos.place)
      : m?.legs.find((x) => x.id === L.pos.leg);
    const behind = waitingFor(c);
    const looking = m?.legs.find((x) => x.id === L.scouting?.leg);
    const way = behind.length
      ? `waiting for ${namesOf(behind)}`
      : L.move
        ? L.move.dir === 'up'
          ? 'walking up'
          : 'walking down'
        : L.fixing
          ? `securing a rope until ${clock(L.fixing.until)}`
          : looking
            ? `looking at ${routeName(looking)} until ${clock(L.scouting?.until ?? c.minute)}`
            : haltReason(c) || L.near || L.follow
              ? '' // The line above the mountain says why you stopped, or the next words say where you are going.
              : 'standing still';
    const packs = L.carrying.map((id) => memberOf(id).name);
    return `You: ${[way, at ? `${L.pos.place ? 'at' : 'on'} ${routeName(at)}` : ''].filter(Boolean).join(' ')}, ${L.rations === 0 ? 'no food left' : `${L.rations} ${L.rations === 1 ? 'meal' : 'meals'} left`}${packs.length ? `, carrying the pack${packs.length > 1 ? 's' : ''} of ${packs.join(' and ')}` : ''}.`;
  }

  /** Approximate physical distance and travel time, never a readout of inner state. */
  private movementWords(): string {
    const c = this.climb;
    if (c.leader.follow === 'party' && !c.leader.near) {
      const deaf = c.members
        .filter((x) => x.homeAt === null && !canHear(c, x.id))
        .map((x) => memberOf(x.id).name);
      return `Stay with them moves you toward the person in the middle by height, and stops you when you are close or level. Each person chooses what to do.${deaf.length ? ` Cannot hear you: ${deaf.join(', ')}.` : ''}`;
    }
    // A move ends both with nothing gained (`leaderGo`), and the journal does not say so afterwards.
    if (c.leader.scouting) return 'If you move before then, you learn nothing about the way.';
    if (c.leader.fixing) return 'If you move before then, the rope is not secured.';
    const id = c.leader.near ?? (c.leader.follow !== 'party' ? c.leader.follow : null);
    if (!id) return '';
    const mem = memberState(c, id);
    const name = memberOf(id).name;
    if (mem.homeAt !== null) return `${name} is back at the hut.`;
    const { metres, minutes } = approachEstimate(c, id);
    if (metres < 40) return `You are close enough to help ${name}.`;
    if (!c.leader.near && !c.leader.move) {
      const heard = canHear(c, id)
        ? `You can hear ${name}, but you are too far away to help.`
        : `${name} is too far away to hear you.`;
      const tap =
        hurtCall(c)?.who === id || this.target === id
          ? `Tap walk to ${name} to get closer.`
          : `Pick ${name}, then tap walk to ${name} to get closer.`;
      return `${heard} ${tap}`;
    }
    const gap =
      metres < 70
        ? 'a few dozen metres'
        : metres < 150
          ? 'about a hundred metres'
          : metres < 300
            ? 'a few hundred metres'
            : metres < 750
              ? 'about half a kilometre'
              : 'over half a kilometre';
    const eta =
      minutes < 3
        ? 'a couple of minutes'
        : minutes < 10
          ? 'under ten minutes'
          : minutes < 20
            ? 'about fifteen minutes'
            : minutes < 40
              ? 'about half an hour'
              : 'over half an hour';
    const who = memberOf(id).they === 'she' ? 'She' : 'He';
    return `On the way to ${name}: ${gap}, ${eta}.${mem.move ? ` ${who} is walking too.` : ''}`;
  }

  private forceRow(): HTMLElement {
    const g = h('div', 'forces');
    const v = this.verb ?? 'climb';
    const f = (force: Force, label: string, sub: string, enabled = true) => {
      const b = h('button', 'force task', `${label}<small>${sub}</small>`) as HTMLButtonElement;
      b.dataset.key = `force:${force}`;
      b.disabled = !enabled || !this.heardTarget();
      if (this.note?.id === 'ask' && v === 'climb' && force === 'ask') {
        b.classList.add('lit');
        b.append(h('small', 'tutorial-cue', 'Ask now. They may say no.'));
      }
      b.onclick = () => {
        const act = v as 'climb' | 'descend' | 'rest' | 'eat' | 'wait' | 'rope' | 'pack' | 'ahead';
        // A rope needs two different people (owner playtest: Nell was once asked to rope up with Nell).
        if (act === 'rope' && (!this.partner || this.partner === this.target)) return;
        this.send({
          t: 'say',
          to: this.target,
          act,
          force,
          ...(act === 'rope' && this.partner ? { with: this.partner } : {}),
        });
      };
      return b;
    };
    if (!this.heardTarget())
      g.append(
        h(
          'p',
          'force-reason',
          this.target !== 'all' && memberState(this.climb, this.target).homeAt !== null
            ? `${memberOf(this.target).name} is back at the hut for today. Cancel this request.`
            : `${this.target === 'all' ? 'Everyone is' : `${memberOf(this.target).name} is`} too far away to hear you. Cancel this request and walk closer.`,
        ),
      );
    g.append(
      f('ask', 'ask', 'gently'),
      f('urge', 'urge', 'apply pressure'),
      f(
        'insist',
        'insist',
        has(this.disc, 'insist') ? 'can harm trust' : 'after a refusal',
        has(this.disc, 'insist'),
      ),
    );
    return g;
  }

  private requestName(act: string): string {
    return (
      (
        {
          climb: 'climb on',
          descend: 'turn back',
          rest: 'rest',
          eat: 'eat',
          wait: 'wait',
          rope: 'rope up',
          pack:
            this.target === 'all'
              ? 'give you their pack'
              : `give you ${memberOf(this.target).they === 'she' ? 'her' : 'his'} pack`,
          ahead: 'go ahead',
          'scout-route': 'scout the crossing',
          drink: 'drink',
          relieve: 'step aside',
          escort: 'go down together',
          'escort-reach': 'go and meet them',
          gather: 'close up',
        } as Record<string, string>
      )[act] ?? act
    );
  }

  /** Acknowledges the latest request, using only its own HF answers and observed movement. */
  private answersButton(count: number, input: number): HTMLButtonElement {
    const button = h('button', 'all-answers', count === 1 ? '1 answer ▸' : `All ${count} answers ▸`);
    button.onclick = () => {
      this.answersInput = input;
      this.panel = 'answers';
      this.renderSheet();
    };
    return button;
  }

  private requestResult(): HTMLElement {
    const slot = h('div', 'request-feedback');
    const c = this.climb;
    const index = c.inputs.findLastIndex(
      (input) => input.t === 'say' || input.t === 'promise' || input.t === 'ask-life',
    );
    const input = c.inputs[index];
    if (input?.t !== 'say' && input?.t !== 'promise' && input?.t !== 'ask-life') return slot;
    // An old request, or one to people who are all back, says nothing about now. The answers stay in the journal.
    if (c.minute - input.at > REQUEST_SHOWN_MIN || c.members.every((m) => m.homeAt !== null)) return slot;
    const latest = new Map<string, Line>();
    for (const line of c.lines) if (line.input === index) latest.set(line.who, line);
    const answers = [...latest.values()];
    const box = h('div', 'request-replies request-result');
    box.dataset.input = String(index);
    if (input.t === 'ask-life') {
      slot.append(this.talkResult(box, input, index, answers));
      return slot;
    }
    if (input.t === 'promise') {
      box.append(
        h('p', 'request-acknowledgement', `You promised to turn back at ${esc(String(input.hour))}:00.`),
      );
      const more = this.answersButton(answers.length, index);
      if (answers.length) box.append(more);
      else
        box.append(
          h(
            'p',
            '',
            c.unheard.includes(index) ? 'Nobody heard the promise.' : 'You are waiting for their answers.',
          ),
        );
      slot.append(box);
      return slot;
    }
    const previous = c.inputs[index - 1];
    const collectiveTurn =
      input.act === 'descend' &&
      input.to === 'all' &&
      input.force === 'urge' &&
      previous?.t === 'lead' &&
      previous.dir === 'down' &&
      previous.at === input.at;
    const label = this.requestName(input.act);
    const action = (
      {
        climb: 'climbing farther',
        descend: 'turning back',
        rest: 'resting',
        eat: 'eating',
        wait: 'waiting',
        rope: 'roping up',
        pack: 'giving you a pack',
        ahead: 'going ahead',
        escort: 'going down together',
        'escort-reach': 'going to meet them',
        'scout-route': 'scouting the crossing',
        drink: 'drinking',
        relieve: 'stepping aside',
        gather: 'closing up',
      } as Record<string, string>
    )[input.act];
    const response = (line: Line): string => {
      if (line.verdict === 'assented') return `agreed to ${label}`;
      if (line.verdict === 'complied') return `agreed under pressure to ${label}`;
      if (line.verdict === 'deferred')
        return input.act === 'wait' ? 'has not agreed to wait yet' : `wants to wait before ${action}`;
      if (line.verdict === 'refused') return `refused ${action}`;
      if (line.verdict === 'modified') return `offered another action instead of ${action}`;
      return `heard ${label}`;
    };
    if (collectiveTurn) {
      // The command requests a descent; it cannot guarantee that every person follows.
      const turned = c.leader.move?.dir === 'down';
      box.append(
        h(
          'p',
          'request-acknowledgement',
          turned
            ? 'You turned downhill and urged everyone to turn back.'
            : 'You called everyone downhill and urged them to turn back.',
        ),
      );
      const descending = c.members.filter((member) => member.move?.dir === 'down').map((member) => member.id);
      const names = [...(turned ? ['You'] : []), ...descending.map((id) => memberOf(id).name)];
      box.append(
        h(
          'p',
          '',
          names.length
            ? `${esc(names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? ''))} ${names.length === 1 && names[0] !== 'You' ? 'is' : 'are'} walking down.`
            : 'Nobody is walking down yet.',
        ),
      );
    } else {
      const accepted = answers.filter((line) => ['assented', 'complied'].includes(line.verdict));
      box.append(
        h(
          'p',
          'request-acknowledgement',
          accepted.length
            ? `${esc(namesOf(accepted.map((line) => line.who)))} agreed to ${esc(label)}.`
            : `You asked ${input.to === 'all' ? 'everyone' : esc(memberOf(input.to).name)} to ${esc(label)}.`,
        ),
      );
    }
    const no = answers.find((line) => ['refused', 'deferred', 'modified'].includes(line.verdict));
    if (no) {
      const objection = h(
        'p',
        'request-objection',
        `<b>${esc(memberOf(no.who).name)} ${esc(response(no))}.</b> “${esc(displayText(no.says))}”`,
      );
      const job = this.pendingJob(no) || this.missingWhy(no, input);
      if (job) objection.append(h('small', 'request-pending', ` ${esc(job)}`));
      if (collectiveTurn) box.append(objection);
      else box.prepend(objection);
      // The answer names the request, so the request itself need not be said again.
      if (input.act === 'rope' || (!collectiveTurn && answers.length === 1))
        box.querySelector('.request-acknowledgement')?.remove();
    } else if (!answers.length)
      box.append(
        h(
          'p',
          '',
          c.unheard.includes(index)
            ? 'Nobody heard the request.'
            : input.to === 'all'
              ? 'You are waiting for everyone to answer.'
              : `You are waiting for ${esc(memberOf(input.to).name)} to answer.`,
        ),
      );
    const pushed = this.pushedWords(input, answers);
    if (pushed) box.append(h('p', 'request-pushed', esc(pushed)));
    if (answers.length) {
      const more = this.answersButton(answers.length, index);
      box.append(more);
    }
    if (['rest', 'eat', 'wait'].includes(input.act)) {
      const tone = h('button', 'request-tone', 'Ask more firmly…');
      tone.onclick = () => {
        this.target = input.to;
        this.verb = input.act;
        this.panel = 'force';
        this.renderSheet();
      };
      box.append(tone);
    }
    if ((input.act === 'rope' || input.act === 'gather') && input.with) {
      const a = memberState(c, input.to);
      const b = memberState(c, input.with);
      const close = distance(c, a.pos, b.pos) < 40;
      if (input.act === 'gather') {
        const walking = [a, b].filter(
          (m) => personOf(c, m.id).activity?.affordanceId === `gather:${m.gather?.with}`,
        );
        const unheard = [a, b].find((m) => !canHear(c, m.id) && !answers.some((line) => line.who === m.id));
        box.append(
          h(
            'p',
            'gather-status',
            close
              ? `${esc(memberOf(a.id).name)} and ${esc(memberOf(b.id).name)} are close enough to rope up.`
              : walking.length
                ? `${esc(namesOf(walking.map((m) => m.id)))} ${walking.length === 1 ? 'is' : 'are'} meeting at ${esc(memberOf(a.id).name)}’s position until ${clock(walking[0]?.gather?.until ?? c.minute)}. They are not together yet.`
                : 'They are still apart. Their answers are recorded above.',
          ),
        );
        if (unheard) {
          const go = h('button', 'force gather-pair', `Walk to ${esc(memberOf(unheard.id).name)} to speak`);
          go.onclick = () => this.send({ t: 'lead', dir: 'near', who: unheard.id });
          box.append(go);
        }
      }
      if (!close && a.homeAt === null && b.homeAt === null && input.act === 'rope') {
        box.append(
          h(
            'p',
            'rope-help',
            'Rope up ties two people together. They must stand close together and neither can already be tied to someone. Close up asks them to walk toward each other first.',
          ),
        );
        const gather = h(
          'button',
          'force gather-pair',
          `Close up: ${esc(memberOf(a.id).name)} + ${esc(memberOf(b.id).name)}`,
        );
        gather.onclick = () =>
          this.send({
            t: 'say',
            to: a.id,
            act: 'gather',
            with: b.id,
            force: 'ask',
          });
        box.append(gather);
      }
    }
    slot.append(box);
    return slot;
  }

  /**
   * A deferral quotes the job the person is in. Say what that job is and when it ends, from the person's recorded
   * activity, and when the same words were already given for a different request.
   */
  private pendingJob(line: Line): string {
    if (line.verdict !== 'deferred') return '';
    const c = this.climb;
    const name = memberOf(line.who).name;
    const activity = personOf(c, line.who).activity;
    const parts: string[] = [];
    if (activity && activity.endsAt > c.minute)
      parts.push(
        `${name} is busy with “${displayText(activity.affordance.label)}” until about ${clock(activity.endsAt)}.`,
      );
    return parts.join(' ');
  }

  /** In plain words, what "something I need for that is missing" means for the request, from where people stand now. */
  private missingWhy(line: Line, input: Extract<ClimbState['inputs'][number], { t: 'say' }>): string {
    if (line.reason !== 'unavailable') return '';
    const c = this.climb;
    const name = memberOf(line.who).name;
    const mem = memberState(c, line.who);
    if (input.act === 'descend' && mem.pos.place === MOUNTAINS[c.mountain]?.hut)
      return `${name} is at the hut. There is no path down from here.`;
    return '';
  }

  /** The answer to a private question about the person's own life, then the talk itself once it is recorded. */
  private talkResult(
    box: HTMLElement,
    input: Extract<ClimbState['inputs'][number], { t: 'ask-life' }>,
    index: number,
    answers: Line[],
  ): HTMLElement {
    const c = this.climb;
    const name = memberOf(input.to).name;
    const clue = DISCOVERIES[input.to];
    const topic = clue?.displayTopic ?? clue?.topic ?? 'their life';
    box.append(h('p', 'request-acknowledgement', `You asked ${esc(name)} about ${esc(topic)}.`));
    const reply = answers.find((line) => line.who === input.to);
    if (!reply) {
      box.append(
        h(
          'p',
          '',
          c.unheard.includes(index)
            ? `${esc(name)} is too far away to hear you.`
            : `You are waiting for ${esc(name)} to answer.`,
        ),
      );
      return box;
    }
    const spoken = (
      {
        assented: `agreed to talk about ${topic}`,
        complied: `agreed under pressure to talk about ${topic}`,
        deferred: `wants to wait before talking about ${topic}`,
        refused: `refused to talk about ${topic}`,
        modified: `offered another action instead of talking about ${topic}`,
      } as Record<string, string>
    )[reply.verdict];
    box.append(
      h(
        'p',
        ['assented', 'complied'].includes(reply.verdict) ? 'request-acknowledgement' : 'request-objection',
        `<b>${esc(name)} ${esc(spoken ?? `heard your question about ${topic}`)}.</b> “${esc(displayText(reply.says))}”`,
      ),
    );
    const job = this.pendingJob(reply);
    if (job) box.append(h('small', 'request-pending', esc(job)));
    if (['assented', 'complied'].includes(reply.verdict)) {
      const said = `${personOf(c, input.to).name} said, “`;
      const told = c.journal.find(
        (e) => e.story && e.who === input.to && e.at >= reply.at && e.text.startsWith(said),
      );
      box.append(
        h(
          'p',
          'talk-status',
          told
            ? `${esc(name)} then said: “${esc(displayText(told.text.slice(said.length, -1)))}”`
            : c.hfRequests[input.to]?.input === index
              ? `The talk with ${esc(name)} is not finished yet. What ${memberOf(input.to).they === 'she' ? 'she' : 'he'} says is added to the journal.${this.talkEta(input.to, index)}`
              : `No words from the talk with ${esc(name)} were recorded.`,
        ),
      );
    }
    return box;
  }

  /** Tied to this request's own talk activity; never a promise that words will arrive. */
  private talkEta(to: string, index: number): string {
    const c = this.climb;
    const request = c.hfRequests[to];
    const activity = personOf(c, to).activity;
    if (
      request?.input !== index ||
      request.kind !== 'life' ||
      request.offer.id !== 'private-talk' ||
      activity?.affordanceId !== 'private-talk' ||
      activity.action !== 'talk' ||
      activity.endsAt <= c.minute
    )
      return '';
    return ` If the talk is not interrupted, it may be added to the journal at about ${clock(activity.endsAt)}.`;
  }

  /** Last recorded HF answer for each addressed person and this request. Never predicts a new verdict. */
  private requestReplies(act: string, refusalsOnly = false): HTMLElement | null {
    const latest = new Map<string, Line>();
    // A rope request addresses a pair. On the main sheet recover the last pair involving
    // the selection; in the composer match the chosen pair in either orientation.
    const priorRope = [...this.climb.inputs]
      .reverse()
      .find(
        (i) =>
          i.t === 'say' &&
          i.act === 'rope' &&
          i.with &&
          (this.target === 'all' || i.to === this.target || i.with === this.target),
      );
    const pair =
      act !== 'rope'
        ? null
        : this.panel === 'force' && this.partner
          ? [this.target, this.partner]
          : priorRope?.t === 'say' && priorRope.with
            ? [priorRope.to, priorRope.with]
            : [];
    for (const line of this.climb.lines) {
      const input = this.climb.inputs[line.input];
      if (
        input?.t === 'say' &&
        input.act === act &&
        (pair
          ? pair.includes(input.to) && !!input.with && pair.includes(input.with) && pair.includes(line.who)
          : this.target === 'all' || line.who === this.target)
      )
        latest.set(line.who, line);
    }
    const answers = [...latest.values()];
    const noes = answers.filter((l) => ['refused', 'deferred', 'modified'].includes(l.verdict));
    const first = noes[0] ?? (!refusalsOnly ? answers[0] : undefined);
    if (!first) return null;
    const box = h('div', 'request-replies');
    box.append(
      h(
        'p',
        '',
        `<b>${esc(this.requestName(act))} · ${esc(memberOf(first.who).name)}</b> (${clock(first.at)}): “${esc(displayText(first.says))}”`,
      ),
    );
    if (answers.length > 1 && (!refusalsOnly || act === 'rope')) {
      const more = h('details', '', `<summary>All ${answers.length} recorded answers</summary>`);
      for (const l of answers)
        more.append(h('p', '', `${esc(memberOf(l.who).name)}: “${esc(displayText(l.says))}”`));
      box.append(more);
    }
    return box;
  }

  private tellRow(): HTMLElement {
    const c = this.climb;
    const g = h('div', 'verbs');
    for (const f of c.known)
      g.append(this.verbBtn(`tell:${f}`, FACTS[f].short, true, () => this.send({ t: 'tell', fact: f })));
    return g;
  }

  private promiseRow(): HTMLElement {
    const c = this.climb;
    const g = h('div', 'verbs');
    const now = Math.floor((c.minute - c.day * 1440) / 60);
    for (const hour of [12, 13, 14, 15, 16])
      if (hour > now)
        g.append(
          this.verbBtn(`p${hour}`, `turn at ${hour}:00`, true, () => this.send({ t: 'promise', hour })),
        );
    return g;
  }

  /** What the map and your own eyes say of a way up: its length, the wind on it, and who is on it already. */
  private routeWords(first: Leg): string {
    const c = this.climb;
    const m = MOUNTAINS[c.mountain];
    if (!m) return '';
    const wind =
      first.exposure >= 0.7 ? ', open to the wind' : first.exposure <= 0.3 ? ', out of the wind' : '';
    const there = c.members.filter((x) => x.homeAt === null && x.pos.leg === first.id && canHear(c, x.id));
    const on = there.length
      ? ` ${namesOf(there.map((x) => x.id))} ${there.length > 1 ? 'are' : 'is'} on it.`
      : '';
    return `${walkWords(m, first.to, first.minutes)} to the summit${wind}.${c.fixed.includes(first.id) ? ' The rope is secure.' : ''}${on}`.replace(
      /^a/,
      'A',
    );
  }

  private routeRow(scout = false): HTMLElement {
    const c = this.climb;
    const m = MOUNTAINS[c.mountain];
    const g = h('div', 'verbs');
    if (!m || !c.leader.pos.place) return g;
    g.classList.add('routes');
    for (const lg of legsUp(m, c.leader.pos.place)) {
      const option = this.verbBtn(
        `route:${lg.id}`,
        `${scout ? 'Inspect' : 'Take'} ${routeName(lg)}`,
        true,
        () => this.send(scout ? { t: 'scout', via: lg.id } : { t: 'lead', dir: 'up', via: lg.id }),
      );
      option.querySelector('button')?.append(h('small', '', esc(this.routeWords(lg))));
      const way = h('div', 'way');
      way.dataset.key = `way:${lg.id}`;
      way.append(option);
      // The leader walks on as soon as a way is chosen, so this is the place to offer a rope on it.
      if (!scout && lg.fixable && !c.fixed.includes(lg.id) && !c.leader.fixing) {
        const rope = this.verbBtn(`fix:${lg.id}`, `Secure a rope on ${routeName(lg)} first`, true, () =>
          this.send({ t: 'fix', via: lg.id }),
        );
        rope.querySelector('button')?.append(h('small', '', '25 minutes'));
        way.append(rope);
      }
      g.append(way);
    }
    return g;
  }

  // ------------------------------------------------------------ pages

  private pageEl: HTMLElement | null = null;
  private pageGeneration = 0;
  private debriefWorker: Worker | null = null;

  private pageOpen(): boolean {
    return this.pageEl !== null;
  }

  private openPage(html: string, bind: (el: HTMLElement) => void = () => {}, kind = 'journal'): void {
    if (!this.current()) return;
    this.infoEl?.remove();
    this.infoEl = null;
    this.closePage();
    this.pageKind = kind;
    this.root.dataset.screen = kind;
    const el = h('div', `page page-${kind}`, `<div class="inner">${html}</div>`);
    this.root.append(el);
    this.pageEl = el;
    // What lies behind a page cannot be pressed or reached with the keyboard.
    this.sheet.inert = true;
    this.leaderBar.inert = true;
    if (this.saving) el.inert = true;
    this.syncStage();
    bind(el);
    if (this.climb) this.renderTop();
    else this.whereEl.innerHTML = '<a href="https://pocketpicnic.party/?who=story">All games</a>';
  }

  private closePage(): void {
    if (!this.current()) return;
    this.pageGeneration++;
    if (this.entry === 'file') this.fileGeneration++;
    this.pageEl?.remove();
    this.pageEl = null;
    this.sheet.inert = this.saving;
    this.leaderBar.inert = this.saving;
    this.stopReplay();
    this.root.dataset.screen = 'climb';
    this.syncStage();
    if (this.climb) this.renderTop();
    this.last = performance.now();
  }

  private openInfo(): void {
    if (!this.current()) return;
    if (this.infoEl) {
      this.infoEl.remove();
      this.infoEl = null;
      return;
    }
    const copy =
      this.pageKind === 'title' && this.pageOpen()
        ? '<h2>The season</h2><p>Ezra led them for eleven summers. This year they asked you to lead.</p><p>You will climb three mountains this season. Each person can say no.</p><p>You can play offline after the game loads. Install it from your browser’s menu.</p>'
        : this.pageKind === 'hut' && this.pageOpen()
          ? '<h2>At the hut</h2><p>A promised return time matters to you and the party.</p><p>They remember whether you keep that promise.</p><p>“We’ll see” promises nothing.</p>'
          : this.pageOpen()
            ? '<h2>The notebook</h2><p>Nothing here is counted. The notebook keeps who stood on the summit, who came home, whether you kept your word, and what each person will remember.</p>'
            : this.panel === 'calls' || (this.climb && (hurtCall(this.climb) || promiseDue(this.climb)))
              ? '<h2>Calls</h2><p>If someone falls far away, you need to walk to them.</p><p>If you send someone down with a friend, they can only tie a rope between them when they are close.</p><p>People who are far away cannot hear you.</p>'
              : '<h2>Asking</h2><p>Only people nearby can hear you. A dimmed name means the person is too far away.</p><p>Ask lets them choose freely. Urge puts more pressure on them. Insist becomes available after a refusal and can harm trust.</p><p>The bottom row controls your own actions. People may follow where you walk.</p><p>You can see where they are and what they do. You cannot see how they feel, or how far they trust you. Listen to what they say.</p>';
    const backdrop = h(
      'div',
      'info-backdrop',
      `<section class="info-popover" role="dialog" aria-label="About this part of the climb"><button class="close" aria-label="Close information">×</button>${copy}</section>`,
    );
    const close = () => {
      backdrop.remove();
      this.infoEl = null;
      this.last = performance.now();
    };
    backdrop.onclick = (e) => {
      if (e.target === backdrop || (e.target as HTMLElement).closest('.close')) close();
    };
    backdrop.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });
    this.infoEl = backdrop;
    this.root.append(backdrop);
    backdrop.querySelector<HTMLButtonElement>('button')?.focus();
  }

  private gameMenu(): void {
    if (this.entry !== 'native') {
      this.filePage();
      return;
    }
    if (!this.current()) return;
    if (this.menuEl) return;
    this.infoEl?.remove();
    this.infoEl = null;
    const menu = h(
      'div',
      'menu-backdrop',
      `<section class="game-menu" role="dialog" aria-modal="true" aria-label="Game menu"><div class="menu-header"><h2>Game menu</h2><button class="close" data-menu-close aria-label="Close menu">×</button></div><p class="caption">Time stops while the menu is open.</p><div class="menu-body"><button class="btn" data-menu-send>Feedback</button><button class="btn" data-menu-fullscreen>Full screen</button><a class="menu-link" href="https://pocketpicnic.party/?who=story">All games</a><div data-recording></div><p role="status" data-continuity-status>${esc(this.continuity.skipped.map((s) => s.reason).join(' '))}</p><button class="btn" data-menu-new>New game</button><div data-menu-confirm hidden><p>Starting a new season replaces your saved season.</p><button class="btn" data-new-yes>Start new game</button><button class="btn" data-new-no>Keep this game</button></div><a class="menu-link" data-cast-shelf href="https://human.adamwhite.work/lab/people/">People across games</a><fieldset class="menu-pacing"><legend>Pace</legend>${SPEEDS.map((speed) => `<button class="btn" data-pace="${speed}" aria-pressed="${this.speed === speed}">${speed}</button>`).join('')}</fieldset><a class="menu-link" href="/rope/file/?tutorial=1" target="_blank" rel="noreferrer">Replay tutorial in practice</a><a class="menu-link" href="/rope/file/">Open a run file</a><button class="btn" data-menu-title>Title page</button><a class="menu-link" href="https://pocketpicnic.party/about/#privacy">Lab privacy</a><section class="menu-help" data-help><h3>Help and version</h3><p>If something goes wrong, download this run and send Feedback.</p><button class="btn" data-menu-export ${this.climb ? '' : 'disabled'}>Download this run</button><p class="caption">The Rope, built on Human Framework ${FRAMEWORK_VERSION}</p>${this.startupError && labView() ? `<pre>${esc(this.startupError)}</pre>` : ''}</section></div><button class="btn go menu-resume" data-menu-close>Resume</button></section>`,
    );
    const previousFocus = document.activeElement as HTMLElement | null;
    const close = () => {
      menu.remove();
      this.menuEl = null;
      this.last = performance.now();
      previousFocus?.focus();
    };
    menu.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') close();
    });
    menu.onclick = (e) => {
      if (e.target === menu) close();
    };
    this.menuEl = menu;
    menu.querySelector('[data-recording]')?.append(telemetryToggle(lab!));
    menu.querySelector('[data-menu-new]')?.addEventListener('click', () => {
      menu.querySelector<HTMLElement>('[data-menu-confirm]')?.removeAttribute('hidden');
    });
    menu.querySelector('[data-new-no]')?.addEventListener('click', () => {
      menu.querySelector<HTMLElement>('[data-menu-confirm]')?.setAttribute('hidden', '');
    });
    menu.querySelector('[data-new-yes]')?.addEventListener('click', () => {
      close();
      void this.newGame();
    });
    this.root.append(menu);
    siteMark(menu.querySelector('.menu-body > a.menu-link'));
    menu.querySelectorAll('[data-menu-close]').forEach((button) => {
      button.addEventListener('click', close);
    });
    menu.querySelector('[data-menu-journal]')?.addEventListener('click', () => {
      close();
      this.journalPage();
    });
    menu.querySelector('[data-menu-export]')?.addEventListener('click', () => this.exportRun());
    menu.querySelector('[data-menu-send]')?.addEventListener('click', () => {
      close();
      this.feedbackPage();
    });
    menu.querySelector('[data-menu-title]')?.addEventListener('click', () => {
      close();
      this.save();
      this.titlePage();
    });
    menu.querySelector('[data-menu-fullscreen]')?.addEventListener('click', () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void this.root.requestFullscreen?.();
    });
    menu.querySelectorAll<HTMLElement>('[data-pace]').forEach((button) => {
      button.addEventListener('click', () => {
        this.setSpeed(button.dataset.pace as Speed);
        this.skipping = false;
        // Same as any other cancel of a Skip: the minute in progress is not compared with a Skip that is over.
        this.minuteBefore = null;
        this.acc = 0;
        menu.querySelectorAll<HTMLElement>('[data-pace]').forEach((item) => {
          item.setAttribute('aria-pressed', String(item === button));
        });
      });
    });
    menu.querySelector<HTMLButtonElement>('button')?.focus();
  }

  private answersSheet(): HTMLElement {
    const box = h('div', 'answers-sheet request-answer-list');
    box.append(h('h2', '', 'Recorded answers'));
    const input = this.climb.inputs[this.answersInput];
    const action =
      input?.t === 'say'
        ? this.requestName(input.act)
        : input?.t === 'promise'
          ? `turn at ${input.hour}:00`
          : input?.t === 'ask-life'
            ? `talk about ${DISCOVERIES[input.to]?.displayTopic ?? DISCOVERIES[input.to]?.topic ?? 'their life'}`
            : 'the request';
    const verdicts: Record<string, string> = {
      assented: `agreed to ${action}`,
      complied: `agreed under pressure to ${action}`,
      refused: `refused to ${action}`,
      deferred:
        input?.t === 'say' && input.act === 'wait'
          ? 'has not agreed to wait yet'
          : `wants to wait before agreeing to ${action}`,
      modified: `offered another action when asked to ${action}`,
      heard: `${input?.t === 'promise' ? 'heard your promise to' : 'heard your request to'} ${action}`,
    };
    for (const line of this.climb.lines.filter((line) => line.input === this.answersInput))
      box.append(
        h(
          'p',
          '',
          `<b>${esc(memberOf(line.who).name)} ${esc(verdicts[line.verdict] ?? line.verdict)}</b> · ${clock(line.at)}: “${esc(displayText(line.says))}”`,
        ),
      );
    return box;
  }

  private feedbackPage(): void {
    const returnKind = this.pageOpen() ? this.pageKind : 'climb';
    const back = () => {
      if (returnKind === 'title') this.titlePage();
      else if (returnKind === 'hut') this.climbIntro();
      else if (returnKind === 'season') this.seasonPage();
      else if (returnKind === 'stopped') this.stoppedPage(this.stoppedBy);
      else if (returnKind === 'debrief') this.debriefPage();
      else if (returnKind === 'journal') this.journalPage(this.journalOrigin);
      else this.closePage();
    };
    let remembered = '';
    try {
      remembered = localStorage.getItem('games-rope.feedback-name') ?? '';
    } catch {
      /* storage unavailable */
    }
    this.openPage(
      `<div class="page-body feedback-body"><button class="btn" data-feedback-back>← Back</button><h1>Feedback</h1><p>Send a note about this game.</p><div class="feedback-verdicts">${Object.values(
        FEEDBACK_LABELS,
      )
        .map(
          (label) =>
            `<button class="chip" data-feedback-label="${esc(label)}" aria-pressed="false">${esc(label)}</button>`,
        )
        .join('')}${[
        ['keep', "I'd keep playing"],
        ['mixed', 'I am not sure'],
        ['quit', "I'd stop here"],
      ]
        .map(
          ([value, label]) =>
            `<button class="chip" data-verdict="${value}" aria-pressed="false">${label}</button>`,
        )
        .join(
          '',
        )}</div><label class="feedback-note">What happened? What did you want to do? What got in the way?<textarea rows="4" data-feedback-note></textarea></label><div class="feedback-name"><label>Name (optional)<input type="text" data-feedback-name maxlength="60" value="${esc(remembered)}"></label><p class="caption">A name labels your linked play history on this device, including past and future runs. Leave it empty to use an unnamed identifier for this device.</p></div><div><p>We send your note and any verdict or name you add. When Recording is on, we also include this run. Recorded play is linked across games on this device.</p><a href="https://pocketpicnic.party/about/#privacy">Lab privacy</a></div><div data-feedback-consent></div><p data-feedback-status role="status"></p></div><div class="page-actions"><button class="btn go" data-feedback-send>Submit</button></div>`,
      (el) => {
        let verdict = '';
        let selectedLabel = '';
        let sent = false;
        const send = el.querySelector<HTMLButtonElement>('[data-feedback-send]');
        const consent = el.querySelector<HTMLElement>('[data-feedback-consent]');
        const status = el.querySelector<HTMLElement>('[data-feedback-status]');
        if (!send || !consent || !status) return;
        const choice = feedbackPersonaControl(lab!);
        if (choice) consent.append(choice);
        const update = () => {
          send.disabled = false;
        };
        update();
        el.querySelector('[data-feedback-back]')?.addEventListener('click', back);
        el.querySelectorAll<HTMLButtonElement>('[data-feedback-label]').forEach((button) => {
          button.addEventListener('click', () => {
            const note = el.querySelector<HTMLTextAreaElement>('[data-feedback-note]');
            if (!note) return;
            let text = note.value;
            if (selectedLabel && text === selectedLabel) text = '';
            else if (selectedLabel && text.startsWith(`${selectedLabel}\n\n`))
              text = text.slice(selectedLabel.length + 2);
            selectedLabel =
              selectedLabel === button.dataset.feedbackLabel ? '' : (button.dataset.feedbackLabel ?? '');
            note.value = [selectedLabel, text].filter(Boolean).join('\n\n');
            el.querySelectorAll<HTMLButtonElement>('[data-feedback-label]').forEach((item) => {
              item.setAttribute('aria-pressed', String(item.dataset.feedbackLabel === selectedLabel));
            });
          });
        });
        el.querySelectorAll<HTMLElement>('[data-verdict]').forEach((button) => {
          button.addEventListener('click', () => {
            verdict = verdict === button.dataset.verdict ? '' : (button.dataset.verdict ?? '');
            el.querySelectorAll<HTMLElement>('[data-verdict]').forEach((item) => {
              item.setAttribute('aria-pressed', String(item.dataset.verdict === verdict));
            });
          });
        });
        send.addEventListener('click', async () => {
          if (sent) {
            back();
            return;
          }
          const name =
            el.querySelector<HTMLInputElement>('[data-feedback-name]')?.value.trim().slice(0, 60) ?? '';
          const text = el.querySelector<HTMLTextAreaElement>('[data-feedback-note]')?.value.trim() ?? '';
          const note = [verdict ? `Verdict: ${verdict}` : '', text].filter(Boolean).join('\n\n');
          send.disabled = true;
          try {
            let run: unknown;
            try {
              run = this.climb ? this.recordingExport() : undefined;
            } catch {
              /* A broken export must not block feedback. */
            }
            const sharePlay = feedbackSharePlay(choice);
            await lab!.sendFeedback(note, { name, run, sharePlay });
            try {
              if (name) localStorage.setItem('games-rope.feedback-name', name);
              else localStorage.removeItem('games-rope.feedback-name');
            } catch {
              /* storage unavailable */
            }
            status.textContent = 'Sent. Your note is stored.';
            sent = true;
            send.textContent = 'Back to the game';
            send.disabled = false;
          } catch (error) {
            console.error('Feedback failed', error);
            status.textContent =
              'Your feedback could not be sent. Your note is still here. Try Submit again.';
            send.disabled = false;
          }
        });
      },
      'feedback',
    );
  }

  /** A game convention over recorded outcomes, never an estimate of a person's inner life. */

  private footer(): string {
    return '';
  }

  /** A flag stands on a summit somebody of this season reached. */
  private peaksSvg(history: SeasonState['history'] = []): string {
    const peaks = [
      { x: 60, h: 70 },
      { x: 175, h: 95 },
      { x: 290, h: 120 },
    ];
    let d = '';
    peaks.forEach((p, i) => {
      d += `<path d="M${p.x - 55} 140 L${p.x - 10} ${140 - p.h * 0.6} L${p.x} ${140 - p.h} L${p.x + 45} 140" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>`;
      if (Object.values(history[i]?.facts ?? {}).some((f) => f.summit))
        d += `<path d="M${p.x} ${140 - p.h} L${p.x} ${120 - p.h} L${p.x + 11} ${124 - p.h} L${p.x} ${128 - p.h}" fill="var(--rope)" stroke="var(--rope)" stroke-width="1.2"/>`;
      d += `<text x="${p.x}" y="158" text-anchor="middle" font-family="Caveat" font-size="17" fill="currentColor">${esc(SEASON[i]?.name ?? '')}</text>`;
    });
    return `<svg class="peaks" viewBox="0 -8 350 173" role="img" aria-label="The season's three mountains">${d}</svg>`;
  }

  /** What the lab may receive: the play log. Never a chosen file's contents, a saved state or a person's history. */
  private recordingExport() {
    return tapeOf(this.season, this.climb, FRAMEWORK_VERSION);
  }

  private runExport() {
    if (this.entry === 'file') return this.fileSession();
    return this.climbExport();
  }

  private climbExport() {
    return {
      ...exportClimb(this.start, this.climb, FRAMEWORK_VERSION, this.season.chapter, this.season.past),
      castSources: structuredClone(this.continuity.sources),
      ...(this.continuity.skipped.length ? { castSkipped: structuredClone(this.continuity.skipped) } : {}),
    };
  }

  /** Complete host-native download. SDK queues and an already active SW remain separate gates. */
  private fileSession(climb = this.climb, season = this.season, start = this.start) {
    if (!this.originalFile || !climb) throw new Error('Choose a file first.');
    return {
      format: 'rope-file-session/2',
      original: structuredClone(this.originalFile),
      native: {
        v: 3,
        state: snapshot(climb),
        engine: ENGINE_VERSION,
        ownership: this.continuity.ownership(),
        season: structuredClone({ ...season, start: null }),
        start: '',
        inputs: structuredClone(climb.inputs),
        minute: climb.minute,
        disclosure: structuredClone(this.disc),
        over: climb.over,
      } satisfies Save,
      current: {
        ...exportClimb(start, climb, FRAMEWORK_VERSION, season.chapter, season.past),
        castSources: structuredClone(this.continuity.sources),
        ...(this.continuity.skipped.length ? { castSkipped: structuredClone(this.continuity.skipped) } : {}),
      },
    };
  }

  private fitsFile(climb: ClimbState, season = this.season, start = this.start): boolean {
    if (this.entry !== 'file') return true;
    try {
      if (climb.minute > climb.startMinute + 10080 || climb.inputs.length > 10000)
        throw new Error('Replay capacity reached.');
      // Writing the whole session out takes seconds later in a season, and it grows slowly: measure it each hour.
      if (climb.minute % 60 === 0 || climb.over || season !== this.season) {
        finiteJSON(snapshot(climb));
        finiteJSON(JSON.stringify(this.fileSession(climb, season, start)), SESSION_BYTES);
      }
      return true;
    } catch {
      this.filePage();
      const status = this.pageEl?.querySelector('[data-file-status]');
      if (status)
        status.textContent =
          'This session cannot grow further within complete export limits. Download it before closing.';
      return false;
    }
  }

  private filePage(): void {
    const recording = this.recordingAllowed();
    this.openPage(
      `<div class="page-body file-controls"><h1>Choose a Rope file</h1><p>Your saved climb is not changed. This file plays in this tab only. Download it before you close the tab.</p><div data-recording></div><p data-file-recording-status>${recording ? 'Recording follows your current privacy and Recording choices.' : lab!.preservationStatus === 'standard' ? 'Recording is off for this file. You can play in memory.' : 'Recording is unavailable because the existing local Lab session could not be preserved. You can play in memory.'}</p><label data-file-label>${this.climb ? 'Choose another file' : 'Choose a file'}<input type="file" accept="application/json" data-file-input></label><p data-file-status role="status"></p>${labView() ? '<pre data-file-error></pre>' : ''}</div><div class="page-actions">${this.climb ? '<button class="btn" data-file-export>Download this file session</button><button class="btn go" data-file-resume>Resume current file</button>' : ''}</div>`,
      (el) => {
        el.querySelector('[data-recording]')?.append(telemetryToggle(lab!));
        el.querySelector('[data-file-resume]')?.addEventListener('click', () => this.closePage());
        el.querySelector('[data-file-export]')?.addEventListener('click', () => this.exportRun());
        el.querySelector<HTMLInputElement>('[data-file-input]')?.addEventListener('change', async (event) => {
          const status = el.querySelector<HTMLElement>('[data-file-status]')!;
          const generation = ++this.fileGeneration;
          const current = () => this.current() && generation === this.fileGeneration;
          try {
            if (!current()) return;
            const file = (event.target as HTMLInputElement).files?.[0];
            if (!file) {
              status.textContent = '';
              return;
            }
            if (file.size > SESSION_BYTES) throw new Error('This file is too large to preserve completely.');
            status.textContent = 'Loading…';
            const detail = el.querySelector('[data-file-error]');
            if (detail) detail.textContent = '';
            const bytes = new Uint8Array(await file.arrayBuffer());
            if (!current()) return;
            if (bytes.byteLength > SESSION_BYTES)
              throw new Error('This file is too large to preserve completely.');
            // Bind the selected bytes before decoding. Retain a UTF8 BOM as source text.
            const selectedDigest = await fileByteDigest(bytes);
            if (!current()) return;
            const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
            const prepared = await decodeFile(text, selectedDigest);
            if (!current()) return;
            // Validate everything on detached data before changing the active file or caller arguments.
            const continuity = new Continuity(lab!, null);
            await continuity.restoreOwnership(
              { season: prepared.save.season, climb: prepared.climb },
              prepared.save.ownership,
              true,
            );
            if (!current()) return;
            this.continuity.generation++;
            this.continuity = continuity;
            this.originalFile = prepared.original;
            this.season = prepared.save.season;
            this.disc = prepared.save.disclosure;
            this.begin(prepared.climb, prepared.start, true);
            this.trackRun();
            if (this.season.over) this.seasonPage();
            else if (prepared.climb.over) this.endClimb();
          } catch (error) {
            if (current()) {
              const message = error instanceof Error ? error.message : '';
              status.textContent =
                message === OTHER_EDITION_FILE
                  ? message
                  : message ===
                      'This save cannot confirm its history permissions. Keep it and start a fresh season.'
                    ? 'This file cannot confirm who may use its saved histories. Keep the file and start a fresh season.'
                    : 'This file could not be opened. Keep the file and start a fresh season.';
              const detail = el.querySelector('[data-file-error]');
              if (detail) detail.textContent = String(error);
            }
          }
        });
      },
      'title',
    );
  }

  private titlePage(): void {
    if (this.entry !== 'native') {
      this.filePage();
      return;
    }
    lab!.screen('title');
    const sv = this.load();
    const cont = sv && !sv.season.over;
    if (this.unsupportedSave) {
      this.openPage(
        `<div class="title-scene"><h1>The Rope</h1><p class="sub">Five people will climb three mountains.</p>${this.peaksSvg()}</div><div class="page-body"><p role="status" data-old-save>Your saved season was made in an earlier version of The Rope, and it can’t continue. A new season replaces it.</p></div><div class="page-actions"><button class="btn go" data-a="new">Begin a new season</button>${this.footer()}</div>`,
        (el) => el.querySelector('[data-a="new"]')?.addEventListener('click', () => this.newGame()),
        'title',
      );
      return;
    }
    this.openPage(
      `<div class="title-scene"><h1>The Rope</h1><p class="sub">Five people will climb three mountains.</p>${this.peaksSvg(cont ? sv.season.history : [])}</div><div class="page-body"><p class="title-goal">Lead them up and bring them home. They can say no.</p>${cont ? `<p class="caption continue-summary">Climb ${esc(String(sv.season.climbNo))} of ${SEASON.length} · ${esc(SEASON[sv.season.climbNo - 1]?.name ?? '')} · ${clock(sv.minute)}</p>` : ''}<div data-new-confirm hidden><p>Starting a new game replaces your saved season.</p><button class="btn" data-yes>Start new game</button><button class="btn" data-no>No</button></div></div><div class="page-actions">${cont ? '<button class="btn go" data-a="continue">Resume</button>' : ''}<button class="btn ${cont ? '' : 'go'}" data-a="new">${cont ? 'New game' : 'New game'}</button>${this.footer()}</div>`,
      (el) => {
        el.querySelector('[data-a="continue"]')?.addEventListener('click', () => {
          if (sv) this.resume(sv);
        });
        el.querySelector('[data-a="new"]')?.addEventListener('click', () => {
          if (!cont) this.newGame();
          else el.querySelector<HTMLElement>('[data-new-confirm]')?.removeAttribute('hidden');
        });
        el.querySelector('[data-yes]')?.addEventListener('click', () => this.newGame());
        el.querySelector('[data-no]')?.addEventListener('click', () => {
          el.querySelector<HTMLElement>('[data-new-confirm]')?.setAttribute('hidden', '');
        });
      },
      'title',
    );
  }

  private climbIntro(): void {
    const c = this.climb;
    lab!.screen(climbScreen(c, 'hut'));
    const m = MOUNTAINS[c.mountain];
    const lines = c.journal
      .map((j) => `<p class="${j.story ? 'hand' : ''}">${esc(displayText(j.text))}</p>`)
      .join('');
    // Someone still hurt from the last climb says so once, and the player decides.
    const sore = c.climbNo > 1 ? stillHurt(c) : [];
    const staying = new Set<string>();
    const hurtRows = sore
      .map(({ id, badly }, i) => {
        const who = memberOf(id);
        const she = who.they === 'she' ? 'She' : 'He';
        return `<div class="still-hurt" data-sore="${id}"><p><b>${esc(who.name)}</b> is still ${badly ? 'badly hurt' : 'hurt'} from the last climb.${i === 0 ? ' “It still hurts. I will come if you want me to.”' : ''}</p><p class="plan"><button class="btn" data-stay="${id}" aria-pressed="false">${she} stays at the hut</button><button class="btn" data-come="${id}" aria-pressed="true">${she} can come</button></p></div>`;
      })
      .join('');
    this.openPage(
      `<div class="page-body hut-sheet"><h1>${esc(m?.name ?? '')}</h1>
      <p class="sub">Climb ${esc(String(c.climbNo))} of ${SEASON.length} · ${clock(c.minute)}, at the hut</p>

      ${hurtRows}
      <p class="hand">When do you turn back?</p>
      ${m ? `<p>Summit: about ${clock(m.startMinuteOfDay + walkMinutes(m, m.hut))} without ropes.</p>` : ''}
      <p>They remember whether you keep your word.</p>
      <p class="plan">${[12, 13, 14]
        .map((hr) => `<button class="btn" data-hour="${hr}">We turn at ${hr}:00</button>`)
        .join('')}<button class="btn" data-a="go">We'll see</button></p>

      ${c.climbNo > 1 ? `<details><summary>So far ▸</summary>${lines}</details>` : ''}</div>`,
      (el) => {
        const plans = (): NewInput | undefined => {
          return !c.fieldRules && c.minute === c.startMinute
            ? { t: 'field-rules', bladder: true }
            : undefined;
        };
        for (const button of el.querySelectorAll<HTMLElement>('[data-stay],[data-come]'))
          button.addEventListener('click', () => {
            const id = button.dataset.stay ?? button.dataset.come ?? '';
            if (button.dataset.stay) staying.add(id);
            else staying.delete(id);
            el.querySelector(`[data-stay="${id}"]`)?.setAttribute('aria-pressed', String(staying.has(id)));
            el.querySelector(`[data-come="${id}"]`)?.setAttribute('aria-pressed', String(!staying.has(id)));
          });
        const left = (): NewInput[] => [...staying].map((to) => ({ t: 'stay', to }));
        el.querySelector<HTMLElement>('[data-a="go"]')?.addEventListener('click', async () => {
          await this.flushSave();
          if (!this.current() || this.climb !== c) return;
          this.display.start();
          const plan = plans();
          const [first, ...rest] = [...(plan ? [plan] : []), ...left()];
          if (first) this.send(first, undefined, rest);
          this.closePage();
          lab!.screen(climbScreen(c, 'climb'));
          homePlay('rope', Date.now());
          const opening = nextNote(this.disc, c);
          if (opening && !this.note) this.showNote(opening);
        });
        for (const b of el.querySelectorAll<HTMLElement>('[data-hour]'))
          b.addEventListener('click', async () => {
            await this.flushSave();
            if (!this.current() || this.climb !== c) return;
            this.display.start();
            const plan = plans();
            this.closePage();
            lab!.screen(climbScreen(c, 'climb'));
            homePlay('rope', Date.now());
            // The first choice of the day, made at the hut where everyone hears it (owner playtest 2026-10-18).
            if (!this.disc.unlocked.includes('promise')) this.disc.unlocked.push('promise');
            const promise: NewInput = { t: 'promise', hour: Number(b.dataset.hour) };
            if (plan) this.send(plan, promise, left());
            else this.send(promise, undefined, left());
            const opening = nextNote(this.disc, c);
            if (opening && !this.note) this.showNote(opening);
          });
      },
      'hut',
    );
  }

  private journalOrigin = 'climb';

  private journalPage(origin = this.pageOpen() ? this.pageKind : 'climb'): void {
    if (origin !== 'journal') this.journalOrigin = origin;
    const returnKind = this.journalOrigin;
    const c = this.climb;
    if (!c) return;
    const rows = c.journal
      .map(
        (j) =>
          `<div class="entry${j.story ? ' story' : ''}"><time>${clock(j.at)}</time><span>${esc(displayText(j.text))}</span></div>`,
      )
      .join('');
    this.openPage(
      `<div class="page-body"><button class="btn" data-a="close">← Back</button><h2>The journal</h2>${rows}</div>`,
      (el) => {
        el.querySelector<HTMLElement>('[data-a="close"]')?.addEventListener('click', () => {
          // A finished climb has no running clock to reopen its read-back for us.
          if (returnKind === 'hut') this.climbIntro();
          else if (returnKind === 'title') this.titlePage();
          else if (this.season.over) this.seasonPage();
          else if (c.over) this.debriefPage();
          else this.closePage();
        });
        el.querySelector<HTMLElement>('[data-a="send"]')?.addEventListener('click', () => this.sendRun());
      },
    );
  }

  private sendRun(): void {
    this.feedbackPage();
  }

  private exportedAt = -Infinity;

  private exportRun(): void {
    // One download per tap burst.
    if (performance.now() - this.exportedAt < 3000) return;
    this.exportedAt = performance.now();
    const data = this.runExport();
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `rope-${this.climb.mountain}-${this.climb.seed}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  private ending = false;
  private releaseBoundary: { climb: ClimbState; promise: Promise<void>; enough?: boolean } | null = null;
  private boundaryCheckpoint: {
    climb: ClimbState;
    signature: string;
    promise: Promise<void>;
    settled: boolean;
  } | null = null;

  /** One attempt per completed state. A later release changes the state and gets a new attempt. */
  private checkpointBoundary(): Promise<void> {
    const climb = this.climb;
    if (this.entry === 'file' || !climb?.over) return Promise.resolve();
    const signature = stateStamp(climb);
    const existing = this.boundaryCheckpoint;
    if (existing?.climb === climb && existing.signature === signature) return existing.promise;
    if (!this.continuity.shelf?.enabled) return Promise.resolve();
    const promise = this.continuity
      .checkpointAll()
      .then(() => {
        if (this.current() && this.climb === climb) this.save();
      })
      .catch(() => {
        if (this.current() && this.climb === climb)
          this.continuity.status =
            "Some people's histories could not be saved this time. Your season continues.";
      });
    const checkpoint = { climb, signature, promise, settled: false };
    this.boundaryCheckpoint = checkpoint;
    void promise.then(() => {
      checkpoint.settled = true;
    });
    return promise;
  }

  private endClimb(): void {
    if (this.ending) return;
    this.ending = true;
    this.playing = false;
    this.save();
    void this.checkpointBoundary();
    const c = this.climb;
    // The stamp reads the same day account as the journal's last line and the read-back.
    this.stamp(dayAccount(c).stamp);
    this.endAt = performance.now() + 2600;
  }

  /** Whether you kept the hour you promised, and where the day left you. */

  private debriefPage(): void {
    // Back from the journal may reach the read-back before the ending stamp expires.
    // Cancel that transition before the player can start another climb.
    this.endAt = 0;
    const c = this.climb;
    lab!.screen(climbScreen(c, 'debrief'));
    for (const name of climbMilestones(c)) lab!.milestone(name);
    const m = MOUNTAINS[c.mountain];
    const facts = factsOf(c);
    const you = yourDay(c);
    const said = this.season.history.filter((day) => day.climbNo < c.climbNo);
    const remembered = remembers(
      c,
      facts,
      said.flatMap((day) => day.remembered.map((x) => x.text)),
    );
    const outcomes = c.members
      .map((mem) => {
        const p = { ...factsFor(c, mem.id) };
        return `<div class="outcome"><b>${esc(memberOf(mem.id).name)}</b><span>${esc(memberOf(mem.id).name)} ${esc(displayText(outcomeWords(c, p)))}.</span></div>`;
      })
      .join('');
    // The evening recalls what the player saw on the climb. A line nobody read is no memory.
    const story = scenesOf(c, this.disc.told ?? [])
      .map((text) => `<p class="hand">${esc(displayText(text))}</p>`)
      .join('');
    this.openPage(
      `<div class="page-body"><h1>${esc(m?.name ?? '')}</h1>
      <p class="sub">What happened today</p>
      ${
        nobodyLeft(facts, you)
          ? '<p class="day-words">Nobody left the hut today. The mountain is still there.</p>'
          : `<p class="day-words" data-summit-words>${esc(displayText(summitWords(facts, you)))}</p>
      <p class="day-words" data-home-words>${esc(homeWords(facts))}</p>
      <p class="day-words" data-promise-result>${esc(displayText(m ? wordWords(you, m) : ''))}</p>`
      }
      ${this.memoryRows(remembered)}
      <h2>Each person’s day</h2>
      ${outcomes}
      <details class="departure"><summary>End a person’s mountain trip</summary><p>You can ask after everyone returns to the hut and finishes their work. Each person can refuse.</p>${MEMBERS.map(
        (member) => {
          const out = memberState(c, member.id).pos.place !== m?.hut;
          return `<button class="btn" data-depart="${member.id}" ${out ? 'disabled' : ''}>Ask ${esc(member.name)} to end this trip</button>${out ? `<p class="caption">${esc(member.name)} is still on the mountain, so ${member.they === 'she' ? 'she' : 'he'} cannot answer this today.</p>` : ''}`;
        },
      ).join('')}<p data-depart-status role="status"></p></details>
      ${story ? `<h2>What you saw</h2>${story}` : ''}
      <div data-what-if></div>
      <button class="btn" data-a="journal">The journal ▸</button></div>
      <div class="page-actions"><div class="end-secondaries"><button class="btn" data-a="send">Feedback</button><a class="menu-link" href="https://human.adamwhite.work/lab/people/">People across games</a></div><p data-checkpoint-status role="status"></p><button class="btn go" data-a="next">${c.climbNo < SEASON.length ? `On to ${esc(SEASON[c.climbNo]?.name ?? '')}` : 'Close the season'}</button></div>`,
      (el) => {
        el.querySelector<HTMLElement>('[data-a="journal"]')?.addEventListener('click', () => {
          this.journalPage();
        });
        el.querySelector<HTMLElement>('[data-a="send"]')?.addEventListener('click', () => this.sendRun());
        el.querySelector<HTMLElement>('[data-a="next"]')?.addEventListener('click', () => this.advance());
      },
      'debrief',
    );
    this.pageEl?.querySelectorAll<HTMLButtonElement>('[data-depart]').forEach((button) => {
      button.onclick = () => {
        const who = button.dataset.depart;
        if (!who || this.releaseBoundary?.climb === this.climb) return;
        const climb = this.climb;
        const status = this.pageEl?.querySelector<HTMLElement>('[data-depart-status]');
        if (status)
          status.textContent = 'Waiting for the request and its actual work to finish. Time is paused.';
        const task = (async () => {
          await this.checkpointBoundary();
          if (!this.current() || this.climb !== climb) return;
          await this.flushSave();
          if (!this.current() || this.climb !== climb) return;
          this.send({ t: 'release-person', to: who });
          const published = this.climb;
          if (this.releaseBoundary?.climb === climb) this.releaseBoundary.climb = published;
          await this.flushSave();
          if (!this.current() || this.climb !== published) return;
          const requested = this.entry === 'file' ? forkState(published) : published;
          const input = requested.inputs.length - 1;
          // A departure has a real five-minute activity. It may be refused or
          // delayed by body work; never replace either outcome with a projection.
          // They answer when they next decide something, which can be after a sleep. The page says so while it waits.
          const asked = requested.minute;
          const name = memberOf(who).name;
          while (
            this.current() &&
            this.climb === published &&
            requested.minute < asked + RELEASE_WAIT &&
            (!this.releaseBoundary?.enough || requested.hfPhase) &&
            (requested.hfRequests[who] || requested.hfQueue.length || requested.hfPhase)
          ) {
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            if (!this.current() || this.climb !== published) return;
            advanceFrame(requested);
            if (status && requested.minute >= asked + 30)
              status.textContent = `${name} has not answered yet. Your request stands. It is ${clock(requested.minute)}. You can wait here or continue this season.`;
          }
          if (!this.current() || this.climb !== published) return;
          if (this.entry === 'file') {
            if (!this.fitsFile(requested)) return;
            this.climb = requested;
            this.continuity.attach({ season: this.season, climb: requested });
          }
          // A file goes on with a copy of the climb, so what the page offers must belong to the copy.
          if (this.whatIf?.climb !== this.climb) this.runDebrief();
          this.afterStep();
          const answer = requested.lines.findLast((line) => line.input === input && line.who === who);
          if (status)
            status.textContent = requested.hfReleased[who]
              ? `${memberOf(who).name} ended this mountain trip at the hut.`
              : answer
                ? `${memberOf(who).name}: “${displayText(answer.says)}”${requested.hfRequests[who] ? ' The work is still unfinished. You can continue this season.' : ''}`
                : `${name} did not answer before ${clock(requested.minute)}. You can continue this season.`;
          this.save();
          await this.checkpointBoundary();
        })();
        const release = { climb, promise: task };
        this.releaseBoundary = release;
        void task
          .catch((error) => {
            console.error('The request at the hut stopped', error);
            if (status)
              status.textContent = 'This request could not be finished. You can continue this season.';
          })
          .finally(() => {
            if (this.releaseBoundary === release) this.releaseBoundary = null;
          });
      };
    });
    this.runDebrief();
  }

  private branch: Branch | null | undefined = undefined;

  /** What each person will remember of a day, in their own words. */
  private memoryRows(rows: Memory[], heading = true): string {
    if (!rows.length) return '';
    return `${heading ? '<h2>What they will remember</h2>' : ''}${rows
      .map(
        (x) =>
          `<div class="outcome memory" data-memory="${x.who}"><b>${esc(memberOf(x.who).name)}</b><span class="hand">“${esc(x.text)}”</span></div>`,
      )
      .join('')}`;
  }

  /** The answers belong to the climb, not to the page: reading the journal does not lose them. */
  private whatIf: {
    climb: ClimbState;
    choices: number[];
    /** The one being replayed now. */
    trying: number | null;
    answers: Map<number, Branch | 'same' | 'failed'>;
  } | null = null;

  /** End the replay under way, and its memory with it. The answers already found stay. */
  private stopReplay(): void {
    this.debriefWorker?.terminate?.();
    this.debriefWorker = null;
    if (!this.whatIf || this.whatIf.trying === null) return;
    this.whatIf.trying = null;
    this.showWhatIf();
  }

  private stopDebrief(): void {
    this.stopReplay();
    this.whatIf = null;
    this.branch = undefined;
  }

  private showWhatIf(): void {
    const el = this.pageEl?.querySelector<HTMLElement>('[data-what-if]');
    const at = this.whatIf;
    if (!el || !at || at.climb !== this.climb) return;
    if (!at.choices.length) {
      el.replaceChildren();
      return;
    }
    const rows = at.choices.map((i) => {
      const inp = at.climb.inputs[i]!;
      const words = `${inputPhrase(inp)} (${clock(inp.at)})`;
      const answer = at.answers.get(i);
      if (answer && answer !== 'failed')
        return `<p class="branch" data-what-if-answer="${i}">${esc(displayText(answer === 'same' ? `If you hadn't ${words}, the day would have ended much the same for everyone.` : answer.sentence))}</p>`;
      if (at.trying === i)
        return `<div data-what-if-trying role="status" tabindex="-1"><p>You ${esc(displayText(words))}.</p><p class="caption" data-what-if-progress></p><progress max="1" value="0" aria-label="Progress"></progress></div>`;
      return `${answer === 'failed' ? '<p class="caption">The day could not be played again. You can try once more.</p>' : ''}<button class="btn" data-what-if-try="${i}" ${at.trying === null ? '' : 'disabled'}>You ${esc(displayText(words))}</button>`;
    });
    const told = [...at.answers.values()].some((x) => x !== 'failed');
    el.innerHTML = `<h2>What if you had not said this?</h2>
      <p class="caption">Choose one. The day is played again without it.</p>
      ${rows.join('')}${told ? `<p class="caption">${esc(displayText(ALTERNATIVE_CAPTION))}</p>` : ''}`;
    for (const button of el.querySelectorAll<HTMLButtonElement>('[data-what-if-try]'))
      button.onclick = () => void this.tryWithout(Number(button.dataset.whatIfTry));
  }

  private runDebrief(): void {
    const climb = this.climb;
    if (this.whatIf?.climb !== climb) {
      this.stopDebrief();
      this.whatIf = { climb, choices: choices(climb), trying: null, answers: new Map() };
    }
    this.showWhatIf();
    clearTimeout(this.prepareTimer);
    if (!SEASON[climb.climbNo]) return;
    this.prepareTimer = setTimeout(() => {
      if (!this.current() || this.climb !== climb) return;
      if (!this.transitioning && !this.releaseBoundary) this.prepareNext();
    }, PREPARE_MS);
  }

  /** Play the finished day once without this one thing. Nothing runs until the player asks for it. */
  private async tryWithout(input: number): Promise<void> {
    if (this.whatIf?.climb !== this.climb) this.runDebrief();
    const at = this.whatIf;
    if (!at || at.trying !== null || this.transitioning || !at.choices.includes(input)) return;
    const climb = at.climb;
    at.trying = input;
    at.answers.delete(input);
    this.showWhatIf();
    this.pageEl?.querySelector<HTMLElement>('[data-what-if-trying]')?.focus();
    const page = this.pageGeneration;
    const wanted = () =>
      this.current() && this.whatIf === at && at.trying === input && page === this.pageGeneration;
    const show = (words: string, done: number) => {
      const caption = this.pageEl?.querySelector<HTMLElement>('[data-what-if-progress]');
      const bar = this.pageEl?.querySelector<HTMLProgressElement>('[data-what-if-trying] progress');
      if (caption) caption.textContent = words;
      if (bar) bar.value = done;
    };
    // One long task at a time: both together took a phone's browser past a gigabyte. The way on comes first.
    if (this.releaseBoundary) {
      show('Your request to end a trip finishes first.', 0);
      await this.releaseBoundary.promise.catch(() => {});
      if (!wanted()) return;
    }
    if (SEASON[climb.climbNo]) {
      const first = 'The days in the valley are prepared first.';
      const valley = this.prepareNext();
      show(first, valley.done);
      valley.show = (done) => show(first, done);
      await valley.result.catch(() => {});
      if (!wanted()) return;
    }
    const from = climb.startMinute;
    const reached = (minute: number) =>
      show(
        `Playing the day again: ${clock(minute)}.`,
        Math.min(1, (minute - from) / Math.max(1, climb.minute - from)),
      );
    reached(from);
    const w = new Worker(new URL('./debrief.worker.ts', import.meta.url), { type: 'module' });
    this.debriefWorker = w;
    const end = (answer: Branch | 'same' | 'failed') => {
      if (!wanted() || this.debriefWorker !== w) return;
      at.answers.set(input, answer);
      if (typeof answer !== 'string' && (!this.branch || answer.score > this.branch.score))
        this.branch = answer;
      this.stopReplay();
    };
    w.onmessage = (e: MessageEvent<ReplayMessage>) => {
      if ('branch' in e.data) end(e.data.branch ?? 'same');
      else if (wanted()) reached(e.data.minute);
    };
    w.onerror = () => end('failed');
    // The replay reads what was said and where people were. It does not need a copy of everyone's history.
    const { hfPhase: _phase, people: _people, ...played } = climb;
    w.postMessage({ start: this.start, played: JSON.stringify(played), input });
  }

  private advance(): void {
    this.stopReplay();
    if (
      !this.releaseBoundary &&
      (this.entry === 'file' ||
        (!this.continuity.shelf?.enabled && (!this.boundaryCheckpoint || this.boundaryCheckpoint.settled)))
    ) {
      void this.advanceNow();
      return;
    }
    void this.advanceAfterCheckpoint();
  }

  private async advanceAfterCheckpoint(): Promise<void> {
    const climb = this.climb;
    {
      const status = this.pageEl?.querySelector<HTMLElement>('[data-checkpoint-status]');
      if (status) status.textContent = 'Waiting to save available histories before continuing.';
      if (this.releaseBoundary?.climb === climb) {
        this.releaseBoundary.enough = true;
        await this.releaseBoundary.promise;
      }
      if (!this.current() || this.climb !== climb) return;
      let signature: string;
      do {
        signature = stateStamp(climb);
        await this.checkpointBoundary();
        if (!this.current() || this.climb !== climb) return;
      } while (stateStamp(climb) !== signature);
      if (status) status.textContent = this.continuity.status;
    }
    await this.advanceNow();
  }

  private transitioning = false;

  /** The days in the valley, lived in a worker from a copy of the finished climb while the player reads. */
  private preparing: {
    climb: ClimbState;
    stamp: string;
    done: number;
    show: (done: number) => void;
    stop: () => void;
    stopped: boolean;
    /** The season as it stands after those days; its start is the next climb, as text until the player goes on. */
    result: Promise<SeasonState | undefined>;
  } | null = null;
  private prepareTimer: ReturnType<typeof setTimeout> | undefined;

  private stopPreparing(): void {
    clearTimeout(this.prepareTimer);
    if (this.preparing) {
      this.preparing.stopped = true;
      this.preparing.stop();
    }
    this.preparing = null;
  }

  private prepareNext() {
    const climb = this.climb,
      stamp = stateStamp(climb);
    // A request at the hut after the climb changes its people: those days begin again.
    if (this.preparing?.climb === climb && this.preparing.stamp === stamp) return this.preparing;
    this.stopPreparing();
    const season = {
      ...this.season,
      past: [...(this.season.past ?? [])],
      history: [...this.season.history],
    };
    const from = climb.minute;
    const to = dayOfClimb(climb.climbNo + 1) * 1440 + (SEASON[climb.climbNo]?.startMinuteOfDay ?? 0);
    const valley: NonNullable<Game['preparing']> = {
      climb,
      stamp,
      done: 0,
      show: () => {},
      stop: () => {},
      stopped: false,
      result: Promise.resolve(undefined),
    };
    // The last climb has no days after it: only the season's record is closed.
    const live = async (): Promise<SeasonState | undefined> => {
      if (!SEASON[climb.climbNo]) {
        nextClimbFrames(season, forkState(climb), null).next();
        return season;
      }
      return new Promise<SeasonState | undefined>((resolve, reject) => {
        const w = new Worker(new URL('./valley.worker.ts', import.meta.url), { type: 'module' });
        valley.stop = () => {
          w.terminate();
          resolve(undefined);
        };
        w.onmessage = (e: MessageEvent<ValleyMessage>) => {
          if ('season' in e.data) {
            w.terminate();
            resolve(e.data.season);
            return;
          }
          valley.done = Math.min(1, Math.max(0, (e.data.minute - from) / (to - from)));
          valley.show(valley.done);
        };
        w.onerror = (e) => {
          w.terminate();
          reject(Error(e.message || 'The days in the valley could not be prepared.'));
        };
        w.postMessage({ played: packState(climb), season });
      });
    };
    valley.result = live();
    // Nobody may be waiting yet. The player who goes on gets the error, and can try again.
    valley.result.catch(() => {});
    this.preparing = valley;
    return valley;
  }

  private async advanceNow(): Promise<void> {
    if (this.transitioning || !this.current()) return;
    this.transitioning = true;
    const original = this.climb;
    const generation = this.fileGeneration,
      page = this.pageGeneration;
    let installed = false;
    const current = () =>
      this.current() &&
      this.climb === original &&
      generation === this.fileGeneration &&
      page === this.pageGeneration;
    this.stopReplay();
    const status = this.pageEl?.querySelector<HTMLElement>('[data-checkpoint-status]');
    const buttons = [...(this.pageEl?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    for (const button of buttons) button.disabled = true;
    const bar = h('progress');
    bar.max = 1;
    bar.setAttribute('aria-label', 'Progress');
    if (status) {
      status.textContent = 'Time is paused while the days in the valley are prepared.';
      status.after(bar);
    }
    const branch = this.branch ?? null;
    const valley = this.prepareNext();
    const show = (done: number) => {
      const words = `The days in the valley: day ${Math.min(DAYS_BETWEEN, 1 + Math.floor(done * DAYS_BETWEEN))} of ${DAYS_BETWEEN}.`;
      if (status && status.textContent !== words) status.textContent = words;
      bar.value = done;
    };
    try {
      if (SEASON[original.climbNo]) {
        show(valley.done);
        valley.show = show;
      }
      const season = await valley.result;
      if (!season || !current()) return;
      const next = season.start ? restore(season.start) : null;
      // The days began before the player tried anything; they do not depend on it.
      const told = [...(this.disc.told ?? [])];
      const [past, day] = [season.past?.at(-1), season.history.at(-1)];
      if (past) Object.assign(past, { branch, told });
      if (day) Object.assign(day, { branch, notes: scenesOf(original, told) });
      if (!this.fitsFile(next ?? original, season, season.start ?? this.start)) return;
      this.season = season;
      installed = true;
      this.stopDebrief();
      this.ending = false;
      if (!next) {
        this.save();
        this.seasonPage();
        return;
      }
      this.begin(next, this.season.start as string);
    } catch (error) {
      if (current() && status) {
        status.innerHTML = `The next climb could not start. Try again. If it fails again, start this climb again: the days after it will be different. ${this.errorDetail(error)}<button class="btn" data-climb-again>Start this climb again</button>`;
        status.querySelector('[data-climb-again]')?.addEventListener('click', () => this.climbAgain());
      }
    } finally {
      this.stopPreparing();
      bar.remove();
      this.transitioning = false;
      for (const button of buttons) button.disabled = false;
      if (installed && this.current() && generation === this.fileGeneration) this.save();
    }
  }

  private seasonPage(): void {
    lab!.screen('season');
    lab!.milestone('season done');
    const hist = this.season.history
      .map((x) => {
        const m = MOUNTAINS[x.mountain];
        return `<h2>${esc(m?.name ?? '')}</h2>
          ${
            nobodyLeft(x.facts, x.you)
              ? '<p>Nobody left the hut.</p>'
              : `<p>${esc(displayText(`${summitWords(x.facts, x.you)} ${homeWords(x.facts)}`))}</p>
          <p>${esc(displayText(m ? wordWords(x.you, m) : ''))}</p>`
          }
          ${this.memoryRows(x.remembered, false)}
          ${x.branch ? `<p class="branch">${esc(displayText(x.branch.sentence))}</p>` : ''}
          ${x.notes.length ? `<details><summary>What you saw</summary>${x.notes.map((n) => `<p class="hand">${esc(displayText(n))}</p>`).join('')}</details>` : ''}`;
      })
      .join('');
    const last = this.season.history.at(-1);
    const ezra = last?.mountain === 'kestrel' ? ezraWords(last.facts, last.you) : null;
    const names = (last?.unhealed ?? []).map((id) => memberOf(id).name);
    const hurt = names.length
      ? `${names.join(', ').replace(/, ([^,]*)$/, ' and $1')} went home with an injury that had not healed.`
      : '';
    this.openPage(
      `<div class="page-body"><h1>The season</h1>
      ${this.peaksSvg(this.season.history)}
      ${
        ezra
          ? `<section class="ezra" data-ezra><h2>Ezra</h2>${ezra.told.map((t) => `<p>${esc(t)}</p>`).join('')}<p class="caption">You wrote in the hut book, under his page:</p><p class="hand">${esc(ezra.book)}</p></section>`
          : ''
      }
      ${hist}
      ${hurt ? `<p data-unhealed>${esc(hurt)}</p>` : ''}
      ${this.entry === 'file' ? '<p>Progress stays in memory. Download before closing.</p>' : '<div data-season-confirm hidden><p>A new game replaces this season’s saved notebook.</p><button class="btn" data-season-yes>Start new game</button><button class="btn" data-season-no>Keep this game</button></div>'}
      </div><div class="page-actions"><div class="end-secondaries"><button class="btn" data-a="send">Feedback</button><a class="menu-link" href="https://human.adamwhite.work/lab/people/">People across games</a></div>${this.entry === 'file' ? '<button class="btn" data-file-export>Download this file session</button><button class="btn go" data-file-choose>Choose another file</button>' : '<button class="btn go" data-a="new">New game</button>'}</div>`,
      (el) => {
        el.querySelector('[data-file-export]')?.addEventListener('click', () => this.exportRun());
        el.querySelector('[data-file-choose]')?.addEventListener('click', () => this.filePage());
        el.querySelector<HTMLElement>('[data-a="new"]')?.addEventListener('click', () =>
          el.querySelector<HTMLElement>('[data-season-confirm]')?.removeAttribute('hidden'),
        );
        el.querySelector('[data-season-yes]')?.addEventListener('click', () => void this.newGame());
        el.querySelector('[data-season-no]')?.addEventListener('click', () =>
          el.querySelector<HTMLElement>('[data-season-confirm]')?.setAttribute('hidden', ''),
        );
        el.querySelector('[data-a="send"]')?.addEventListener('click', () => this.sendRun());
        el.querySelector('[data-a="export"]')?.addEventListener('click', () => this.exportRun());
      },
      'season',
    );
  }
}

import { factsOf } from '../sim/debrief.ts';

function factsFor(c: ClimbState, id: string) {
  const f = factsOf(c)[id];
  if (!f) throw new Error('no facts');
  return f;
}

// Refuse oversized or unsafe input before replay or installation. No file is shortened to fit.
const FILE_BYTES = 128 * 1024 * 1024;
const SESSION_BYTES = 512 * 1024 * 1024;
function finiteJSON(text: string, limit = FILE_BYTES): any {
  if (new TextEncoder().encode(text).byteLength > limit)
    throw new Error('This file is too large to preserve completely.');
  const value = JSON.parse(text);
  let nodes = 0;
  const visit = (v: unknown, depth: number): void => {
    if (++nodes > 8_000_000 || depth > 128) throw new Error('This file exceeds the complete-state limits.');
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('Nonfinite state is unsupported.');
    if (!v || typeof v !== 'object') return;
    for (const [key, child] of Object.entries(v)) {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) throw new Error('Unsafe file property.');
      visit(child, depth + 1);
    }
  };
  visit(value, 0);
  return value;
}
const sameFileValue = (a: unknown, b: unknown) => canonicalPersona(a) === canonicalPersona(b);
function exactFileUTF8(text: string): Uint8Array<ArrayBuffer> {
  const bytes = new TextEncoder().encode(text);
  if (new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) !== text)
    throw new Error('The original text cannot round-trip as exact UTF8.');
  return bytes;
}
function fileInterpretation(text: string): string {
  exactFileUTF8(text);
  // JSON interpretation alone may omit the BOM; retained text and its digest never do.
  return text.startsWith('\ufeff') ? text.slice(1) : text;
}
async function fileDigest(text: string): Promise<string> {
  return fileByteDigest(exactFileUTF8(text));
}
async function fileByteDigest(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
async function validateFileSources(save: Save, original?: Ownership): Promise<void> {
  const ownership = save.ownership;
  if (
    !ownership ||
    typeof ownership.runId !== 'string' ||
    typeof ownership.fileOrigin !== 'boolean' ||
    !Array.isArray(ownership.heads) ||
    !Array.isArray(ownership.sources)
  )
    throw new Error('Invalid file provenance.');
  const records = [
    ...ownership.heads,
    ...(original?.heads ?? []),
    ...(save.season.chapter?.claims ?? []),
    ...(save.season.chapter?.inputs ?? []),
  ];
  const retained = [
    ...records,
    ...ownership.sources.map((s) => s.envelope),
    ...(original?.sources ?? []).map((s) => s.envelope),
  ];
  skippedMetadata(ownership, 'skipped', retained);
  skippedMetadata(original, 'skipped', retained);
  await Promise.all(records.map((p) => validatePersona(p)));
  for (const source of ownership.sources) {
    if (
      !source ||
      typeof source.revision !== 'string' ||
      !source.envelope ||
      !source.source ||
      typeof source.runSha256 !== 'string'
    )
      throw new Error('Invalid record of a saved person.');
    const envelope = await validatePersona(source.envelope);
    if (envelope.revision !== source.revision || !sameFileValue(envelope.source, source.source))
      throw new Error('The record of a saved person has no matching provenance.');
    const receipt = (
      envelope.terminal ? envelope.transfer.terminalCheckpoint : envelope.transfer.checkpoint
    ) as { sha256?: string; atMs?: number } | undefined;
    if (receipt?.sha256 !== source.runSha256 || !Number.isSafeInteger(receipt.atMs))
      throw new Error('The saved person does not match the season they left.');
    if (!envelope.terminal) portableOf(envelope);
  }
}
/** Plain words for accepted activities that can be seen from the slope. */
const ACTIVITY_WORDS: Record<string, string> = {
  rest: 'resting',
  eat: 'eating',
  drink: 'drinking',
  wait: 'waiting',
  relieve: 'stepped aside',
};
const OTHER_EDITION_FILE =
  'This file is from a different version of Rope. Keep the file and start a fresh season.';
/** True when any start text names a different cast edition. Absent or non-string editions fall through to the old errors. */
function otherEdition(starts: unknown[]): boolean {
  return starts.some((text) => {
    if (typeof text !== 'string') return false;
    try {
      const edition = JSON.parse(text)?.castEdition;
      return typeof edition === 'string' && edition !== CAST_EDITION;
    } catch {
      return false;
    }
  });
}
/** The inputs are in order and end with the saved minute. The rebuild checks that minute against the climb's start. */
function checkReplayBudget(inputs: ClimbState['inputs'], minute: number, past: unknown): void {
  if (!Number.isSafeInteger(minute) || minute < 0 || !Array.isArray(inputs) || inputs.length > 10000)
    throw new Error('Unsupported replay boundary.');
  let previous = 0;
  for (const input of inputs) {
    if (
      !input ||
      typeof input.t !== 'string' ||
      !Number.isSafeInteger(input.at) ||
      input.at < previous ||
      input.at > minute + 1
    )
      throw new Error('Unsupported input boundary.');
    previous = input.at;
  }
  // A promise nobody hears changes nothing in the climb, so the replay alone would accept any text as its hour.
  const earlier = Array.isArray(past) ? past.flatMap((climb) => climb?.inputs ?? []) : [];
  for (const input of [...inputs, ...earlier])
    if (input?.t === 'promise' && !(Number.isFinite(input.hour) && input.hour >= 0 && input.hour <= 24))
      throw new Error('Unsupported promise hour.');
}
type Rebuild = <P, T>(frames: Generator<P, T, void>) => Promise<T>;
/** A public export, lived again from its seed. The rebuilt state must equal the exported one exactly. */
async function checkPublicReplay(
  raw: ReturnType<typeof exportClimb> & {
    castSources?: unknown;
    castSkipped?: unknown;
  },
  rebuild: Rebuild,
): Promise<{ season: SeasonState; climb: ClimbState }> {
  if (!raw || raw.game !== 'rope' || raw.v !== 3 || raw.engine !== FRAMEWORK_VERSION)
    throw new Error(OTHER_EDITION_FILE);
  if (otherEdition([raw.start, raw.state])) throw new Error(OTHER_EDITION_FILE);
  checkReplayBudget(raw.inputs, finiteJSON(raw.state).minute, raw.past);
  const { season, climb } = await rebuild(
    rebuildFrames(raw.seed, raw.chapter, raw.past ?? [], raw.start, raw.inputs, raw.state),
  );
  skippedMetadata(raw, 'castSkipped', [
    ...(raw.chapter?.claims ?? []),
    ...(raw.chapter?.inputs ?? []),
    ...(Array.isArray(raw.castSources) ? raw.castSources.map((s) => s?.envelope) : []),
  ]);
  const { castSources: _sources, castSkipped: _skipped, ...packet } = raw;
  if (!sameFileValue(packet, exportClimb(raw.start, climb, FRAMEWORK_VERSION, raw.chapter, raw.past)))
    throw new Error('The public export metadata does not match its complete replay.');
  return { season, climb };
}
async function nativeFileSave(
  raw: Save,
  rebuild: Rebuild,
): Promise<{ save: Save; climb: ClimbState; start: string }> {
  if (raw?.engine !== undefined && raw.engine !== ENGINE_VERSION) throw new Error(OTHER_EDITION_FILE);
  if (raw && [1, 2].includes(raw.v as number)) throw new Error(OTHER_EDITION_FILE);
  if (
    !raw ||
    raw.v !== 3 ||
    raw.engine !== ENGINE_VERSION ||
    typeof raw.state !== 'string' ||
    !raw.season ||
    !Array.isArray(raw.inputs) ||
    !Number.isSafeInteger(raw.minute) ||
    typeof raw.over !== 'boolean' ||
    !raw.disclosure ||
    typeof raw.disclosure !== 'object'
  )
    throw new Error('Unsupported native Rope file.');
  skippedMetadata(raw.ownership, 'skipped', [
    ...(raw.ownership?.heads ?? []),
    ...(raw.season.chapter?.claims ?? []),
    ...(raw.season.chapter?.inputs ?? []),
    ...(raw.ownership?.sources ?? []).map((s) => s.envelope),
  ]);
  const save = structuredClone(raw);
  const start = save.start || save.season.start || '';
  if (otherEdition([start, save.state])) throw new Error(OTHER_EDITION_FILE);
  checkReplayBudget(save.inputs, save.minute, save.season.past);
  finiteJSON(save.state);
  if (
    !Array.isArray(save.disclosure.unlocked) ||
    !Array.isArray(save.disclosure.seen) ||
    !save.disclosure.unlocked.every((x) =>
      ['insist', 'tell', 'promise', 'rope', 'fix', 'pack', 'share'].includes(x),
    ) ||
    !save.disclosure.seen.every((x) => typeof x === 'string')
  )
    throw new Error('Unsupported replay or disclosure boundary.');
  const past = save.season.past ?? [];
  const { season, climb } = await rebuild(
    rebuildFrames(
      save.season.seed,
      save.season.chapter,
      save.season.over ? past.slice(0, -1) : past,
      start,
      save.inputs,
      save.state,
    ),
  );
  if (climb.minute !== save.minute || climb.over !== save.over || climb.seed !== save.season.seed)
    throw new Error('Native replay does not match its saved boundary.');
  const begun = season.start ?? '';
  if (save.season.over) {
    const last = past.at(-1);
    if (!last || nextClimb(season, forkState(climb), last.branch) !== null)
      throw new Error('Invalid completed season.');
  }
  if (!sameFileValue({ ...season, start: null }, { ...save.season, start: null }))
    throw new Error('The complete season does not match its replay.');
  save.season.start = season.start;
  return { save, climb, start: begun };
}
async function decodeFile(
  text: string,
  selectedDigest?: string,
  rebuild: Rebuild = async (frames) => (await runFrames(frames)) as never,
) {
  const interpretation = fileInterpretation(text);
  if (selectedDigest !== undefined && (await fileDigest(text)) !== selectedDigest)
    throw new Error('The selected UTF8 bytes do not match the retained source.');
  const raw = finiteJSON(interpretation, SESSION_BYTES);
  let prepared: Awaited<ReturnType<typeof nativeFileSave>>;
  let original: { text: string; sha256: string; ownership?: Ownership };
  if (raw.format === 'rope-file-session/2') {
    if (
      !raw.original ||
      typeof raw.original.text !== 'string' ||
      typeof raw.original.sha256 !== 'string' ||
      finiteJSON(fileInterpretation(raw.original.text)).format
    )
      throw new Error('Invalid original file provenance.');
    const origin = await decodeFile(raw.original.text, undefined, rebuild);
    if (origin.original.sha256 !== raw.original.sha256 || !sameFileValue(origin.original, raw.original))
      throw new Error('The original file digest or ownership differs.');
    prepared = await nativeFileSave(raw.native, rebuild);
    const current = raw.current;
    if (!current || current.game !== 'rope' || current.engine !== FRAMEWORK_VERSION)
      throw new Error('Unsupported public Rope export.');
    // The native state above was rebuilt and checked. An equal public copy needs no second rebuild.
    if (
      !sameFileValue(current, {
        ...exportClimb(
          prepared.start,
          prepared.climb,
          FRAMEWORK_VERSION,
          prepared.save.season.chapter,
          prepared.save.season.past,
        ),
        castSources: prepared.save.ownership?.sources ?? [],
        ...(prepared.save.ownership?.skipped?.length ? { castSkipped: prepared.save.ownership.skipped } : {}),
      })
    )
      throw new Error('The complete current state does not match its native replay.');
    const base = origin.save;
    const played =
      prepared.climb.climbNo === origin.climb.climbNo
        ? { inputs: prepared.climb.inputs }
        : prepared.save.season.past?.[origin.climb.climbNo - 1];
    if (
      prepared.climb.seed !== origin.climb.seed ||
      !played ||
      !sameFileValue(played.inputs.slice(0, base.inputs.length), base.inputs) ||
      !sameFileValue(prepared.save.ownership?.sources, base.ownership?.sources) ||
      !sameFileValue(prepared.save.ownership?.skipped ?? [], base.ownership?.skipped ?? []) ||
      !sameFileValue(prepared.save.season.chapter, base.season.chapter) ||
      prepared.save.ownership?.heads.length ||
      prepared.save.ownership?.fileOrigin !== true
    )
      throw new Error('This file session does not continue its original provenance.');
    original = origin.original;
  } else {
    finiteJSON(interpretation);
    if (raw.format) throw new Error('Unsupported Rope file format.');
    if (raw.game === 'rope') {
      if (raw.engine !== FRAMEWORK_VERSION) throw new Error(OTHER_EDITION_FILE);
      const { climb, season } = await checkPublicReplay(raw, rebuild);
      prepared = {
        climb,
        start: season.start ?? '',
        save: {
          v: 3,
          state: raw.state,
          engine: ENGINE_VERSION,
          season,
          start: '',
          inputs: structuredClone(climb.inputs),
          minute: climb.minute,
          disclosure: newDisclosure(),
          over: climb.over,
          ownership: {
            runId: crypto.randomUUID(),
            heads: [],
            fileOrigin: true,
            sources: structuredClone(raw.castSources ?? []),
            ...(Object.hasOwn(raw, 'castSkipped') ? { skipped: skippedMetadata(raw, 'castSkipped')! } : {}),
          },
        },
      };
    } else prepared = await nativeFileSave(raw, rebuild);
    original = {
      text,
      sha256: await fileDigest(text),
      ...(raw.ownership ? { ownership: structuredClone(raw.ownership) } : {}),
    };
  }
  await validateFileSources(prepared.save, original.ownership);
  prepared.save.ownership = { ...prepared.save.ownership!, heads: [], fileOrigin: true };
  // Measure the actual complete envelope before play. The original bytes are retained once.
  const measured = JSON.stringify({
    format: 'rope-file-session/2',
    original,
    native: { ...prepared.save, start: '', season: { ...prepared.save.season, start: null } },
    current: {
      ...exportClimb(
        prepared.start,
        prepared.climb,
        FRAMEWORK_VERSION,
        prepared.save.season.chapter,
        prepared.save.season.past,
      ),
      castSources: prepared.save.ownership.sources,
      ...(prepared.save.ownership.skipped?.length ? { castSkipped: prepared.save.ownership.skipped } : {}),
    },
  });
  finiteJSON(measured, SESSION_BYTES);
  if (!raw.format && new TextEncoder().encode(measured).byteLength > FILE_BYTES)
    throw new Error('This file leaves insufficient space for a complete session export.');
  return { ...prepared, original };
}
