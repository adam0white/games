import { PEOPLE_ACROSS_GAMES } from '@adam0white/lab-kit';
import { orderRows, prioritizedOrders, recommendedOrder } from './order-rows.ts';
import { tutorialPrompt } from './tutorial.ts';
/**
 * The Stairwell UI: a page from the kapıcı's notebook. Plain DOM, no framework. The shared native Run owns people.
 * This file reads public projections and queues host inputs. IndexedDB stores complete checkpoints at save boundaries.
 */

import { type phoneStage, telemetryNotice } from '@adam0white/lab-kit';
import { RESIDENTS, RIDS, type Rid } from '../sim/building-cast.ts';
import { decodeBuildingWorld } from '../sim/building-decode.ts';
import { canReplyBuilding } from '../sim/hf-player-actions.ts';
import type { ReplayProgress } from '../sim/hf-replay.ts';
import type { BuildingCheckpoint } from '../sim/hf-run.ts';
import { activeContestedSituation, canResolveContestedSituation } from '../sim/hf-situations.ts';
import { canAskFund } from '../sim/hf-stories.ts';
import {
  canStartWork,
  clockOf,
  dayLabel,
  dayName,
  dayOf,
  dayStart,
  faceToFace,
  floorOf,
  GAME_VERSION,
  type GameState,
  INVENTABLE,
  legsLine,
  MONTH_VERSION,
  type NewInput,
  nameOf,
  openTasks,
  type Place,
  placeName,
  readOf,
  rOf,
  type Said,
  SECRET_PROPS,
  TOP_FLOOR,
  tellables,
  WORK_START_VERSION,
  wordHint,
} from '../sim/hf-view.ts';
import { usesRevisedRules, usesRoundTwoRules } from '../sim/hf-world.ts';
import { PRIVATE_WORK } from '../sim/month.ts';
import { PRIVATE_FACTS, PRIVATE_SECRETS, STORY_SECRETS } from '../sim/stories.ts';
import {
  downloadRawRun,
  downloadRun,
  fileMode,
  gameMenu,
  lab,
  labScreen,
  openFeedback,
  setRunDownload,
} from './lab.ts';
import type { NativeGameAccess } from './native-cast-continuity.ts';
import {
  AdmissionFailure,
  acceptedCastRecoveries,
  acknowledgeContinuity,
  arrive,
  castReceipts,
  checkpointContinuity,
  chooseContinuityRecording,
  continuityPanel,
  continuityRefusals,
  gateContinuity,
  installContinuity,
  invalidateContinuity,
  type PublicationResult,
  recoveryPending,
  restoreCastReceipts,
  validateContinuity,
} from './native-cast-continuity.ts';
import { NATIVE_FILE_MAX_BYTES } from './native-file.ts';
import type { NativeJournalSnapshot, NativeNotebook } from './native-notebook.ts';
import { bindNativeOwner, createNativeOwner, type NativeOwner, nativeOwner } from './native-owner.ts';
import type { OwnerOperation } from './native-owner-core.ts';
import { hasNativeForecast, selfReading, projectedTravel as travelMinutes } from './native-reads.ts';
import { createNativeSaveCoordinator } from './native-save-coordinator.ts';
import {
  clearNativeSaved,
  LegacyNativeSaveError,
  loadNativeSaved,
  type SaveRevision,
  SaveRevisionError,
  saveNativeJournal,
  UnreadableNativeSaveError,
} from './native-storage.ts';
import {
  currentNotice,
  dayJournalRows,
  departureLine,
  EDITION_EXPLAINED,
  GATE_NOTE,
  isWitnessLine,
  type JournalRow,
  jobsForDay,
  NOTEBOOK_EXPLAINED,
  nextOrderLabel,
  notebookClaimTitle,
  orderOutcome,
  overlayVoice,
  pauseNotice,
  pendingParcelAtDoor,
  plainText,
  REPLY_EXPLAINED,
  ROLE_EXPLAINED,
  recipientAtDoor,
  replyWording,
  resumeNote,
  SAVE_EXPLAINED,
  SKIP_ENDPOINT,
  SWAP_NOTE,
  speakerLabel,
  splitTip,
  spokenLine,
  TELL_EXPLAINED,
  tellLabel,
  totalTips,
  VOTE_EXPLAINED,
  WITNESS_NOTE,
  workCounts,
} from './plain-guidance.ts';
import { canWait, PLANNING, playback } from './playback.ts';
import { nightlyConsequences, nightRecap, sundayVoteReason } from './recap.ts';

const candidates = new Set<NativeOwner>();
let activeOwner: NativeOwner | undefined;
const reader = {
  cancel() {
    for (const candidate of candidates) candidate.dispose();
    candidates.clear();
  },
};
async function ownerCandidate(operation: OwnerOperation, onProgress?: ReplayProgress, signal?: AbortSignal) {
  const owner = createNativeOwner();
  candidates.add(owner);
  signal?.addEventListener('abort', () => {
    // The week on screen outlives the title that prepared it.
    if (owner === activeOwner) return;
    candidates.delete(owner);
    owner.dispose();
  });
  try {
    const view = await owner.update(operation, onProgress);
    if (owner.disposed) throw new DOMException('The game was discarded.', 'AbortError');
    bindNativeOwner(view.world, owner);
    return view;
  } catch (error) {
    candidates.delete(owner);
    owner.dispose();
    throw error;
  }
}
function discardCandidate(world: GameState) {
  const owner = nativeOwner(world);
  if (owner === activeOwner) return;
  candidates.delete(owner);
  owner.dispose();
}
function promoteOwner(world: GameState) {
  const owner = nativeOwner(world);
  const previous = activeOwner;
  owner.promote();
  activeOwner = owner;
  gameStopped = false;
  saveConflict = false;
  candidates.delete(owner);
  if (previous !== owner) previous?.dispose();
}
const gameAccess: NativeGameAccess = {
  open: async (...args) => (await ownerCandidate({ kind: 'open', args })).world,
  reopen: async (world, ...args) => {
    const owner = nativeOwner(world);
    if (owner === activeOwner) throw Error('An active game cannot be reopened as a candidate.');
    return (await owner.update({ kind: 'open', args })).world;
  },
  checkpoint: (world) =>
    nativeOwner(world).request<BuildingCheckpoint<GameState>>({
      kind: 'checkpoint',
    }),
  person: (world, id) => nativeOwner(world).person(id),
  notebook: (world, receipts) => nativeOwner(world).snapshot(receipts),
  discard: discardCandidate,
  admit: (world, input, edition) => nativeOwner(world).request({ kind: 'admit', input, edition }),
  chapter: (world, value) => nativeOwner(world).request({ kind: 'chapter', value }),
};
let gameBusy = false;
let runningMutation: Promise<unknown> | undefined;
let queuedGo: GameState | undefined;
let waitingToSkip: GameState | undefined;
let gameStopped = false;
let saveConflict = false;
async function mutate(world: GameState, operation: OwnerOperation, afterUpdate?: () => void) {
  if (gameBusy) return false;
  gameBusy = true;
  try {
    runningMutation = nativeOwner(world).update({
      ...operation,
      forecasts: operation.forecasts ?? (selection ? [selection.to] : []),
    });
    await runningMutation;
    if (ui.s !== world) return false;
    afterUpdate?.();
    return true;
  } finally {
    gameBusy = false;
    runningMutation = undefined;
  }
}
const completeSnapshots = new WeakMap<GameState, unknown>();
async function latestRun(world = ui.s): Promise<unknown> {
  if (!world) return undefined;
  const packet =
    fileMode === 'file'
      ? await nativeOwner(world).export(originalProvenance, castReceipts(world))
      : await nativeOwner(world).snapshot(castReceipts(world));
  completeSnapshots.set(world, packet);
  // Full recording snapshots belong to explicit export/feedback boundaries;
  // autosave writes only the incremental journal.
  try {
    lab.captureSave(packet);
  } catch (error) {
    console.error('The complete notebook could not be attached to recording.', error);
  }
  return packet;
}
async function downloadLatest(world = ui.s) {
  try {
    const packet = world ? await latestRun(world) : cachedSaved;
    if (!world && unreadableSaved) downloadRawRun(unreadableSaved.value);
    else if (packet) downloadRun(packet);
  } catch (error) {
    showDownloadFailure(error);
  }
}
let readingNotebook = false;
let readerSequence = 0;
let stage: ReturnType<typeof phoneStage> | null = null;

const SPEEDS = [
  ['Automatic', null],
  ['Slow', 3],
  ['Steady', 6],
  ['Fast', 12],
] as const;
const keptSpeed: unknown = globalThis.history?.state?.stairwellClock;
let selectedSpeed: number | null = SPEEDS.find(([, rate]) => rate === keptSpeed)?.[1] ?? null;
let waitingForFirstMove = false;
let skipPaused = false;
/** The player pressed Resume: Automatic runs until something happens or they act. */
let clockResumed = false;
let skipAtDeadline = false;
let voiceFrom = Infinity;
let dayReaction: { world: GameState; at: number; text: string } | undefined;
let infoOpen = false;
let selection: { to: Place; person: Rid | null; task: number | null } | null = null;
const journalResizes = new WeakMap<HTMLElement, ResizeObserver>();
const journalPositions = new WeakMap<
  HTMLElement,
  { position: ReturnType<typeof journalPosition>; top: number }
>();

interface Ui {
  s: GameState | null;
  sheet: 'none' | 'tell' | 'invent' | 'notebook' | 'place' | 'orders' | 'residents';
  inventAbout: Rid | null;
  sheetFor: Rid | null;
  acc: number;
  last: number;
  pendingTo: Place | null;
  pendingPerson: Rid | null;
  lastKey: string;
  sheetKey: string;
  dismissed: string;
  grudgeSaid: Set<string>;
  readUntil: number;
}

const ui: Ui = {
  s: null,
  sheet: 'none',
  inventAbout: null,
  sheetFor: null,
  acc: 0,
  last: 0,
  pendingTo: null,
  pendingPerson: null,
  lastKey: '',
  sheetKey: '',
  dismissed: '',
  grudgeSaid: new Set(),
  readUntil: 0,
};

const notice = telemetryNotice(undefined, fileMode === 'file' ? { preservation: 'preserve' } : {});
if (notice) {
  for (const property of ['background', 'border', 'color', 'font', 'padding'])
    notice.style.removeProperty(property);
}
const legacyMathRecoveries = new WeakSet<GameState>();
function mountRestoreNotice(world: GameState | null) {
  const previous = document.getElementById('legacy-math-notice');
  if (!world || !legacyMathRecoveries.has(world)) {
    previous?.remove();
    return;
  }
  if (previous) return;
  const status = document.createElement('p');
  status.id = 'legacy-math-notice';
  status.className = 'native-save-status';
  status.setAttribute('role', 'status');
  status.textContent = 'Your saved state was used to open this notebook. No progress was lost.';
  document.body.append(status);
}
function mountSaveStatus() {
  let status = document.getElementById('native-save-status');
  if (!status) {
    status = document.createElement('aside');
    status.id = 'native-save-status';
    status.className = 'native-save-status';
    status.setAttribute('role', 'status');
    const words = document.createElement('span');
    words.dataset.saveStatus = '';
    const download = document.createElement('button');
    download.textContent = 'Download this run';
    download.addEventListener('click', () => {
      void downloadLatest();
    });
    const fallback = document.createElement('button');
    fallback.dataset.lastComplete = '';
    fallback.textContent = 'Download the last complete notebook';
    fallback.addEventListener('click', () => {
      const packet = runOf() ?? cachedSaved;
      if (packet) {
        try {
          downloadRun(packet);
        } catch (error) {
          showDownloadFailure(error);
        }
      }
    });
    const reload = document.createElement('button');
    reload.dataset.reloadNotebook = '';
    reload.textContent = 'Reload latest notebook';
    reload.addEventListener('click', () => location.reload());
    status.append(words, download, fallback, reload);
    document.body.append(status);
  }
  const file = fileMode === 'file' && !!ui.s && !fileChoosing;
  status.hidden = !saveFailure && !file;
  const words = status.querySelector('[data-save-status]');
  if (words)
    words.textContent = file ? 'Progress stays in this page. Download this run before closing.' : saveFailure;
  const download = status.querySelector<HTMLButtonElement>('button');
  if (download) download.hidden = !ui.s && !cachedSaved && !unreadableSaved;
  const fallback = status.querySelector<HTMLElement>('[data-last-complete]');
  if (fallback) fallback.hidden = !saveFailure || !(runOf() ?? cachedSaved);
  const reload = status.querySelector<HTMLElement>('[data-reload-notebook]');
  if (reload) reload.hidden = !saveConflict;
}
function mountNotice() {
  if (!notice || document.getElementById('telemetry-footer')) return;
  const footer = document.createElement('footer');
  footer.id = 'telemetry-footer';
  footer.append(notice);
  document.body.append(footer);
}
async function showLoadError(error: unknown, action: string, retry?: () => Promise<unknown>) {
  if (error instanceof Error && error.name === 'AbortError') return;
  const serial = loadSerial;
  console.error(action, error);
  const detail = error instanceof Error ? error.message : '';
  const submitted = error instanceof AdmissionFailure && error.submitted;
  const accepted = error instanceof AdmissionFailure && error.accepted;
  const connection = !submitted && /unavailable|local to this game|timeout|network|fetch/i.test(detail);
  const reason = accepted
    ? 'The shared history accepted the new game, but this page could not finish saving it.'
    : submitted
      ? 'The shared history may have changed, but no confirmation reached this page. Do not start another game yet.'
      : /opening work duty|opening is already on duty|already doing something at the start/i.test(detail)
        ? 'A resident must finish their current work before this week can start. Continue in the earlier game, then return here.'
        : /source.*(dues|account|duty)|obligations|duties/i.test(detail)
          ? 'This history still has duties or payments in the earlier game. Finish them there before returning.'
          : /closed|death|terminal/i.test(detail)
            ? 'A resident’s earlier story has ended. That story cannot continue here.'
            : /unsupported|older|passport|biography|mismatch|edition|binding|does not match|older or different version/i.test(
                  detail,
                )
              ? 'This history cannot continue in this version of The Stairwell. You can keep playing your saved game or return to the earlier game through All games.'
              : /began before an update/.test(detail)
                ? detail
                : connection
                  ? `The game could not check the shared history.${retry ? ' You can try the connection again.' : ''}`
                  : 'This game could not be checked. Use Feedback for help.';
  const dialog = document.createElement('dialog');
  dialog.className = 'sw-feedback';
  dialog.setAttribute('aria-label', action);
  const heading = document.createElement('h2');
  heading.className = 'sw-dialog-header';
  heading.textContent = action;
  const body = document.createElement('div');
  body.className = 'sw-feedback-body';
  const explanation = document.createElement('p');
  explanation.textContent = `${reason} Your saved notebook has not been replaced.`;
  body.append(explanation);
  const actions = document.createElement('div');
  actions.className = 'sw-dialog-actions load-actions';
  const close = () => {
    dialog.close();
    dialog.remove();
  };
  const add = (label: string, run: () => void) => {
    const button = document.createElement('button');
    button.textContent = label;
    button.addEventListener('click', () => {
      close();
      run();
    });
    actions.append(button);
  };
  if (connection && retry)
    add('Try again', () => {
      if (serial === loadSerial) void retry();
    });
  if (submitted) {
    let recoveries: Awaited<ReturnType<typeof acceptedCastRecoveries>> = [];
    try {
      recoveries = await acceptedCastRecoveries();
    } catch (secondary) {
      console.error('Recovery records could not be read.', secondary);
      const warning = document.createElement('p');
      warning.textContent =
        'Recovery records could not be read. Keep your saved notebook. You can retry later.';
      body.append(warning);
    }
    for (const recovery of recoveries.filter(
      (recovery) => error instanceof AdmissionFailure && recovery.key === error.recoveryKey,
    )) {
      add('Open recovered game', () => {
        void continueNotebook(recovery.notebook);
      });
    }
  }
  const games = document.createElement('a');
  games.href = 'https://pocketpicnic.party/?who=story';
  games.textContent = 'All games (new tab)';
  games.target = '_blank';
  games.rel = 'noopener';
  actions.append(games);
  add('Feedback', () => {
    openFeedback(() => latestRun());
  });
  add('Back', () => {});
  dialog.append(heading, body, actions);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
const app = () => document.getElementById('app') as HTMLElement;

function requiredUiValue<T>(value: T | null | undefined, context: string): T {
  if (value === null || value === undefined) throw new Error(`Missing Stairwell UI ${context}`);
  return value;
}
const esc = (x: string) => x.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- saves ----------

let cachedSaved: NativeNotebook | null = null;
let legacySaved = false;
// A wrapper distinguishes a stored null/false/0/string from no unreadable record.
let unreadableSaved: { value: unknown } | undefined;
let savedReadFailed = false;
let saveFailure = '';
let savedWorld: GameState | undefined;
let titleRevision: SaveRevision = null;
const saveRevisions = new WeakMap<GameState, SaveRevision>();
let pendingJournalCommit: { world: GameState; token: number } | undefined;
const saves = createNativeSaveCoordinator<GameState, NativeJournalSnapshot>({
  current: () => ui.s ?? undefined,
  enabled: () => fileMode !== 'file',
  snapshot: async (world) => {
    if (pendingJournalCommit?.world === world) {
      await nativeOwner(world).commitJournal(pendingJournalCommit.token);
      pendingJournalCommit = undefined;
    } else pendingJournalCommit = undefined;
    return nativeOwner(world).journal(castReceipts(world));
  },
  save: async (packet, world) => {
    const revision = await saveNativeJournal(packet, saveRevisions.get(world));
    saveRevisions.set(world, revision);
    pendingJournalCommit = { world, token: packet.token };
    await nativeOwner(world).commitJournal(packet.token);
    pendingJournalCommit = undefined;
  },
  clear: clearNativeSaved,
});
async function save(): Promise<boolean> {
  if (!ui.s || fileMode === 'file') return false;
  try {
    const result = await saves.requestSave();
    if (result.kind === 'saved' && result.current) {
      cachedSaved = null;
      savedWorld = result.notebook.world;
      unreadableSaved = undefined;
      savedReadFailed = false;
      saveFailure = '';
      mountSaveStatus();
      return true;
    }
    return false;
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    if (cause instanceof SaveRevisionError) {
      gameStopped = true;
      saveConflict = true;
      saveFailure = cause.message;
    } else saveFailure = 'Progress could not be saved. Download this run before closing.';
    console.error('The notebook could not be saved.', error);
    mountSaveStatus();
    return false;
  }
}
function rememberSavedReadFailure(error: unknown): void {
  if (error instanceof LegacyNativeSaveError) {
    legacySaved = true;
    savedReadFailed = false;
    return;
  }
  if (error instanceof UnreadableNativeSaveError) {
    unreadableSaved = { value: error.raw };
    savedReadFailed = false;
    saveFailure = 'This saved notebook could not be opened. Download it before replacing it.';
  } else {
    savedReadFailed = true;
    saveFailure =
      'The saved notebook could not be checked. Retry later or confirm before beginning a new game.';
  }
}
function showDownloadFailure(error: unknown): void {
  console.error('The original notebook could not be downloaded unchanged.', error);
  saveFailure =
    'This notebook could not be downloaded unchanged. This page has not replaced its stored copy.';
  mountSaveStatus();
}
function downloadUnopened(value: unknown): void {
  try {
    downloadRawRun(value);
  } catch (error) {
    showDownloadFailure(error);
  }
}
function mountReaderStatus() {
  let status = document.getElementById('native-reader-status');
  if (!status) {
    status = document.createElement('aside');
    status.id = 'native-reader-status';
    status.className = 'native-save-status';
    status.setAttribute('role', 'status');
    const words = document.createElement('span');
    words.textContent = 'Checking the complete saved notebook…';
    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => {
      ++loadSerial;
      ++fileImportSerial;
      reader.cancel();
    });
    status.append(words, cancel);
    document.body.append(status);
  }
  status.hidden = !readingNotebook;
}
async function readInBackground<T>(operation: () => Promise<T>): Promise<T> {
  const sequence = ++readerSequence;
  readingNotebook = true;
  mountReaderStatus();
  try {
    return await operation();
  } finally {
    if (sequence === readerSequence) {
      readingNotebook = false;
      mountReaderStatus();
    }
  }
}
async function restoreRecoveryNotebook(value: NativeNotebook): Promise<GameState> {
  return holdLoad(async () => {
    const view = await readInBackground(() => ownerCandidate({ kind: 'notebook', input: value }));
    if (view.legacyMathRecovered) legacyMathRecoveries.add(view.world);
    return view.world;
  });
}
async function restoreNotebook(value: unknown, file = false): Promise<GameState> {
  return readInBackground(() => openNotebook(value, file));
}
async function openNotebook(
  value: unknown,
  file = false,
  onProgress?: ReplayProgress,
  signal?: AbortSignal,
): Promise<GameState> {
  const view = await ownerCandidate(
    { kind: 'notebook', input: value, ...(file ? {} : { resume: true }) },
    onProgress,
    signal,
  );
  try {
    if (view.legacyMathRecovered) legacyMathRecoveries.add(view.world);
    restoreCastReceipts(view.world, view.receipts, file);
    completeSnapshots.set(view.world, value);
    return view.world;
  } catch (error) {
    discardCandidate(view.world);
    throw error;
  }
}
/** A saved week that a worker rebuilds while the title is on screen. */
type PreparedNotebook = {
  source: NativeNotebook;
  done: number | null;
  settled: boolean;
  /** Its worker has stopped, so a later tap needs another replay. */
  readonly stopped: boolean;
  result: Promise<{ world: GameState } | { error: unknown }>;
  discard(): void;
};
let titlePreparation: PreparedNotebook | undefined;
function discardPreparation() {
  titlePreparation?.discard();
  titlePreparation = undefined;
}
function prepareNotebook(source: NativeNotebook, changed: () => void): PreparedNotebook {
  const abort = new AbortController();
  let cancelled = false;
  let opened: GameState | undefined;
  const prepared: PreparedNotebook = {
    source,
    done: 0,
    settled: false,
    get stopped() {
      return cancelled || (!!opened && nativeOwner(opened).disposed);
    },
    result: openNotebook(
      source,
      false,
      (done) => {
        prepared.done = done;
        changed();
      },
      abort.signal,
    )
      .then(
        (world) => {
          opened = world;
          return { world };
        },
        (error: unknown) => {
          cancelled = error instanceof Error && error.name === 'AbortError';
          return { error };
        },
      )
      .finally(() => {
        prepared.settled = true;
        changed();
      }),
    discard: () => {
      cancelled = true;
      abort.abort();
    },
  };
  return prepared;
}
async function continueNotebook(
  value: unknown,
  file = false,
  revision?: SaveRevision,
  prepared = () => restoreNotebook(value, file),
): Promise<void> {
  try {
    await begin(prepared, file, revision, !file);
  } catch (error) {
    await showLoadError(error, 'The saved game could not open.', () =>
      continueNotebook(value, file, revision),
    );
  }
}
function olderNotebook(): boolean {
  return legacySaved;
}
function runOf(world = ui.s) {
  if (!world) return;
  return completeSnapshots.get(world);
}

function importRun(file: File) {
  if (fileMode === 'file') {
    const serial = ++fileImportSerial;
    reader.cancel();
    if (file.size > FILE_BYTES) {
      setFileStatus(
        'The game could not read that complete file within the size limit. Your current run has not changed.',
      );
      return;
    }
    void file
      .arrayBuffer()
      .then((bytes) => {
        if (serial !== fileImportSerial) return;
        const text = new TextDecoder('utf-8', {
          fatal: true,
          ignoreBOM: true,
        }).decode(bytes);
        return importFileCandidate(text, serial);
      })
      .catch(() => {
        if (serial === fileImportSerial)
          setFileStatus('The game could not read that file. Your current run has not changed.');
      });
    return;
  }
  throw new Error('Open Play a saved file before choosing a file.');
}

// Local complete files use a separate finite bound from telemetry packets.
// This provisional bound must be checked against the complete month artifact.
const FILE_BYTES = NATIVE_FILE_MAX_BYTES;
let originalProvenance: unknown = {};
let fileImportSerial = 0;
let fileStatus = '';
let fileChoosing = false;
function setFileStatus(text: string) {
  fileStatus = text;
  for (const line of document.querySelectorAll('[data-file-status]')) line.textContent = text;
}
export async function fileSessionExport(world = ui.s) {
  if (fileMode !== 'file' || !world) throw Error('No saved-file run is open.');
  return nativeOwner(world).export(originalProvenance, castReceipts(world));
}
export function importFileText(text: string): Promise<void> {
  reader.cancel();
  return importFileCandidate(text, ++fileImportSerial);
}
async function importFileCandidate(text: string, serial: number): Promise<void> {
  return holdLoad(async () => {
    if (fileMode !== 'file') throw Error('Use Play a saved file first.');
    if (serial !== fileImportSerial) return;
    const { world, provenance, legacyMathRecovered } = await readInBackground(() =>
      ownerCandidate({ kind: 'file', input: text }),
    );
    if (serial !== fileImportSerial) {
      discardCandidate(world);
      return;
    }
    try {
      const receipts =
        provenance && typeof provenance === 'object' && !Array.isArray(provenance)
          ? (provenance as Record<string, unknown>).nativeCast
          : undefined;
      restoreCastReceipts(world, receipts, true);
      await validateContinuity(world);
      const packet = await nativeOwner(world).export(provenance, castReceipts(world));
      if (serial !== fileImportSerial) {
        discardCandidate(world);
        return;
      }
      ++loadSerial;
      saves.invalidate();
      invalidateContinuity();
      // The file gate is synchronous. Commit its metadata and worker ownership
      // in the same turn after the last selection check.
      gateContinuity(world, true);
      promoteOwner(world);
      originalProvenance = provenance;
      ui.s = world;
      completeSnapshots.set(world, packet);
      fileChoosing = false;
      ui.sheet = 'none';
      ui.sheetFor = null;
      selection = null;
      ui.pendingPerson = null;
      ui.acc = 0;
      waitingForFirstMove = false;
      skipPaused = false;
      voiceFrom = Infinity;
      ui.readUntil = 0;
      ui.dismissed = '';
      if (legacyMathRecovered) legacyMathRecoveries.add(world);
      render(true);
      setFileStatus(
        'Loaded the complete saved file. Download this run before closing the page. This file owns no shared person.',
      );
    } catch (error) {
      discardCandidate(world);
      throw error;
    }
  });
}
function fileChooser() {
  fileChoosing = true;
  mountRestoreNotice(null);
  ++fileImportSerial;
  ++loadSerial;
  reader.cancel();
  stage?.destroy();
  stage = null;
  // A rejected replacement file must leave the current memory run available.
  invalidateContinuity();
  app().innerHTML = `<div class="page title">${topbar('', true)}<main class="page-body"><h1>Play a saved file</h1><p>Your saved game stays unchanged. Progress stays in this page. Download this run before closing the page. Reload returns here.</p><label>Choose a saved file<input type="file" accept="application/json,.json,.txt"></label><p role="status" data-file-status></p>${ui.s ? '<button data-file-resume>Resume current file</button>' : ''}<p>To leave file play and open your saved local game, use the link below. That game uses this browser’s saved notebook.</p><a href="/stairwell/">Back to The Stairwell</a></main></div>`;
  mountMenu(app().querySelector('.menu-slot'), null);
  app()
    .querySelector('[data-file-resume]')
    ?.addEventListener('click', () => {
      ++fileImportSerial;
      reader.cancel();
      render(true);
    });
  app()
    .querySelector('input')
    ?.addEventListener('cancel', () => {
      ++fileImportSerial;
      reader.cancel();
    });
  app()
    .querySelector('input')
    ?.addEventListener('change', (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (file) importRun(file);
      else {
        ++fileImportSerial;
        reader.cancel();
      }
    });
}

// Tutorial state belongs to the interface, never the saved simulation.
let tutorialTask: number | null = null;
let tutorialActive = false;
function replayTutorial() {
  const s = ui.s;
  const task = s && openTasks(s).find((t) => !t.wrongDoor && !t.custody);
  tutorialTask = task?.id ?? null;
  tutorialActive = true;
  if (!s) return;
  // The tutorial stays hidden during a conversation, so Replay tutorial from the menu
  // would look like it did nothing. Close the conversation as its ✕ does.
  const who = ui.sheetFor ?? faceToFace(s)[0] ?? null;
  if (who && ui.sheet === 'none') {
    ui.dismissed = `${s.k.at}:${who}`;
    ui.sheetFor = who;
    ui.sheetKey = '';
  }
  render(false);
}

// ---------- flow ----------

async function send(inp: NewInput, beforeGo?: () => false | void) {
  const s = ui.s;
  if (!s || gameStopped || readingNotebook || pendingLoads > 0 || recoveryPending()) return;
  if (gameBusy) {
    if (inp.kind !== 'go' || queuedGo === s) return;
    queuedGo = s;
    try {
      await runningMutation;
    } catch {
      if (nativeOwner(s).disposed) return;
    } finally {
      if (queuedGo === s) queuedGo = undefined;
    }
    if (ui.s !== s || gameBusy || gameStopped || readingNotebook || pendingLoads > 0 || recoveryPending())
      return;
  }
  if (inp.kind === 'go') {
    if (s.k.walk || s.k.busyTask !== null) return;
    if (beforeGo?.() === false) return;
  }
  const lines = s.lineNo;
  const previous = s.reports.find((entry) => entry.day === dayOf(s.minute))?.consequences?.length ?? 0;
  try {
    if (!(await mutate(s, { kind: 'act', input: inp }))) return;
  } catch (error) {
    if (ui.s !== s) return;
    gameStopped = nativeOwner(s).disposed;
    console.error('The game command could not be completed.', error);
    saveFailure = 'The game could not complete that action. Download the last complete notebook or reload.';
    mountSaveStatus();
    return inp.kind === 'next'
      ? {
          ok: false as const,
          failures: [
            {
              name: 'This game',
              error: 'The closing action could not be completed.',
            },
          ],
        }
      : undefined;
  }
  legacyMathRecoveries.delete(s);
  waitingForFirstMove = false;
  skipPaused = false;
  clockResumed = false;
  const consequence = s.reports.find((entry) => entry.day === dayOf(s.minute))?.consequences?.[previous];
  dayReaction =
    consequence && inp.kind !== 'settle-situation' && inp.kind !== 'next'
      ? { world: s, at: s.minute, text: consequence.summary }
      : undefined;
  ui.acc = 0;
  voiceFrom = lines;
  if (inp.kind === 'go') ui.readUntil = 0;
  else if (s.said.some((line) => (line.n ?? -1) >= lines && line.kind !== 'journal'))
    ui.readUntil = performance.now() + 6000;
  save();
  const checkpoint = inp.kind === 'next' ? checkpointContinuity() : undefined;
  render(false);
  return checkpoint;
}

let loadSerial = 0;
let pendingLoads = 0;
const localOpeningNotices = new WeakMap<GameState, string>();
async function holdLoad<T>(run: () => Promise<T>): Promise<T> {
  pendingLoads++;
  try {
    return await run();
  } finally {
    pendingLoads--;
  }
}
async function startFresh(authored = true, month = false, workStart = false) {
  if (fileMode === 'file') throw new Error('Choose a saved file to play.');
  return holdLoad(async () => {
    const serial = ++loadSerial;
    const retry = () => startFresh(authored, month, workStart);
    reader.cancel();
    invalidateContinuity();
    let s: GameState;
    let localNotice = authored && !workStart ? 'This game starts with local residents.' : '';
    try {
      s = await arrive(
        (Date.now() % 1_000_000) + 1,
        authored || workStart,
        workStart ? WORK_START_VERSION : month ? MONTH_VERSION : GAME_VERSION,
        (reason, error) => {
          if (reason === 'unavailable') console.error('The character history check could not finish.', error);
          localNotice =
            reason === 'empty'
              ? 'There’s no earlier character history, so this game starts with local residents.'
              : 'Shared history is unavailable, so this game starts with local residents.';
        },
      );
    } catch (error) {
      if (serial === loadSerial) void showLoadError(error, 'The new game could not start.', retry);
      return;
    }
    if (serial !== loadSerial) {
      discardCandidate(s);
      return;
    }
    if (localNotice) localOpeningNotices.set(s, localNotice);
    await begin(s).catch((error) => showLoadError(error, 'The new game could not start.', retry));
  });
}

async function begin(
  candidate: GameState | (() => Promise<GameState>),
  file = false,
  revision?: SaveRevision,
  continuing = false,
) {
  return holdLoad(async () => {
    const serial = ++loadSerial;
    const s = typeof candidate === 'function' ? await candidate() : candidate;
    try {
      if (serial !== loadSerial) {
        discardCandidate(s);
        return;
      }
      await validateContinuity(s);
      if (serial !== loadSerial) {
        discardCandidate(s);
        return;
      }
      if (ui.s) await saves.flush();
      if (serial !== loadSerial) {
        discardCandidate(s);
        return;
      }
      invalidateContinuity();
      await gateContinuity(s, file);
      if (serial !== loadSerial) {
        discardCandidate(s);
        return;
      }
      saves.invalidate();
      saveRevisions.set(
        s,
        revision === undefined && ui.s
          ? (saveRevisions.get(ui.s) ?? titleRevision)
          : revision === undefined
            ? titleRevision
            : revision,
      );
      promoteOwner(s);
      discardPreparation();
      ui.s = s;
      tutorialTask = s.inputs.length === 0 ? (openTasks(s)[0]?.id ?? null) : null;
      tutorialActive = tutorialTask !== null;
      selection = null;
      ui.sheet = 'none';
      ui.sheetFor = null;
      ui.pendingPerson = null;
      ui.acc = 0;
      waitingForFirstMove = continuing && s.phase === 'day';
      clockResumed = false;
      skipPaused = false;
      voiceFrom = Infinity;
      ui.readUntil = 0;
      ui.dismissed = '';
      if (await save()) acknowledgeContinuity(s);
      render(true);
    } catch (error) {
      discardCandidate(s);
      throw error;
    }
  });
}

export async function start() {
  setRunDownload(() => downloadLatest());
  lab.setPersonaRecording('pending-history');
  installContinuity(
    () => ui.s ?? undefined,
    async () => {
      if (!(await save()) && fileMode !== 'file') throw Error('The complete notebook has not been saved.');
    },
    async (s) => {
      await begin(s);
    },
    {
      game: gameAccess,
      build: () => lab.build().c ?? 'development',
      restoreNotebook: restoreRecoveryNotebook,
      recording: (key, allowed) => {
        lab.setPersonaRecording(key);
        lab.allowPersonaRecording(allowed);
      },
    },
  );
  lab.trackRun(() => runOf(), {
    runKey: () => ui.s?.seed ?? 'title',
    getLogs: () => ui.s?.said.slice(-40).map((line) => line.text) ?? [],
  });
  if (fileMode !== 'file' && !app().childElementCount)
    app().innerHTML =
      '<div class="page title"><main class="page-body"><h1>The Stairwell</h1><p role="status" class="startup-status">Checking for a saved notebook…</p></main></div>';
  await titlePage();
  // Font swaps can reflow the log after render, without advancing the game clock.
  document.fonts.addEventListener('loadingdone', () => {
    const el = app().querySelector<HTMLElement>('.journal');
    if (el) restoreJournalAfterReflow(el);
    const day = app().querySelector<HTMLElement>('.day');
    if (day) updateConversationTools(day);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save();
  });
  window.addEventListener('pagehide', () => reader.cancel());
  window.addEventListener(
    'pagehide',
    fileMode === 'file'
      ? () => {
          ++fileImportSerial;
          save();
        }
      : save,
  );
  window.addEventListener('resize', () => {
    if (ui.s?.phase === 'day' && !fileChoosing) render(false);
  });
  requestAnimationFrame(loop);
  if (fileMode !== 'file' && 'serviceWorker' in navigator && !import.meta.env.DEV)
    navigator.serviceWorker.register('/stairwell/sw.js', { scope: '/stairwell/' }).catch(() => {});
}

function canAdvance(world: GameState) {
  return (
    ui.s === world &&
    !fileChoosing &&
    !readingNotebook &&
    !gameBusy &&
    !gameStopped &&
    pendingLoads === 0 &&
    !recoveryPending() &&
    !document.hidden &&
    !document.querySelector('dialog[open], [role=dialog][aria-modal=true]')
  );
}

let pendingNightPage: GameState | undefined;
async function loop(t: number) {
  const loopWorld = ui.s;
  // Keep reading position current even while the clock is held. Browser scroll
  // events can remain queued until after a late font changes the line heights.
  try {
    const overlay = app().querySelector<HTMLElement>('.speech-overlay');
    if (overlay && t >= ui.readUntil) overlay.textContent = '';
    const log = app().querySelector<HTMLElement>('.journal');
    if (log) rememberJournalScroll(log);
    const s = ui.s;
    const dt = ui.last ? Math.min(0.25, (t - ui.last) / 1000) : 0;
    ui.last = t;
    if (s && s === pendingNightPage && canAdvance(s)) {
      void checkpointContinuity();
      render(true);
    }
    if (s && s.phase === 'day' && readHoldShown && t >= ui.readUntil && canAdvance(s)) render(false);
    if (s && s.phase === 'day' && canAdvance(s)) {
      const revised = usesRevisedRules(s.version);
      const timing = clockPlayback(s);
      const reading = t < ui.readUntil;
      const slowReading = reading && !revised && !!s.month;
      const rate = slowReading ? Math.min(0.6, timing.rate) : timing.rate;
      if (rate === 0 || waitingForFirstMove || skipPaused || (reading && !slowReading)) ui.acc = 0;
      else ui.acc += dt * rate;
      let n = 0;
      while (ui.acc >= 1 && n < 30 && s.phase === 'day' && canAdvance(s)) {
        ui.acc -= 1;
        const lines = s.lineNo;
        const tasks = openTasks(s)
          .map((task) => task.id)
          .join(',');
        const faces = faceToFace(s).join(',');
        if (!(await mutate(s, { kind: 'step' }))) break;
        n++;
        if (!canAdvance(s)) break;
        if (
          s.said.some((line) => (line.n ?? -1) >= lines && line.kind !== 'journal') ||
          openTasks(s)
            .map((task) => task.id)
            .join(',') !== tasks ||
          faceToFace(s).join(',') !== faces
        ) {
          const words = s.said
            .filter((line) => (line.n ?? -1) >= lines)
            .map((line) => line.text)
            .join(' ');
          voiceFrom = lines;
          clockResumed = false;
          if (words || !revised)
            ui.readUntil =
              Math.max(t, performance.now()) +
              (revised
                ? Math.min(8000, Math.max(1800, words.length * 35))
                : Math.min(12000, Math.max(4000, words.length * 45)));
          ui.acc = 0;
          break;
        }
        if (clockPlayback(s).rate !== rate) {
          ui.acc = 0;
          break;
        }
      }
      if (ui.s !== s) return;
      if (s.phase !== 'day') {
        save();
        if (canAdvance(s)) {
          void checkpointContinuity();
          render(true);
        } else pendingNightPage = s;
        return;
      }
      if (!canAdvance(s)) return;
      if (n > 0) render(false);
      if (n > 0 && s.minute % 60 === 0) save();
    }
  } catch (error) {
    if (ui.s !== loopWorld) return;
    gameStopped = true;
    saveFailure = 'The game could not advance. Download the last complete notebook or reload.';
    console.error('The game worker could not advance.', error);
    mountSaveStatus();
  } finally {
    requestAnimationFrame(loop);
  }
}

/** True while the strip says the clock is waiting for the reader; cleared by the loop when the wait ends. */
let readHoldShown = false;

function pacingContext(s: GameState) {
  const faces = faceToFace(s);
  const who = ui.sheetFor ?? faces[0];
  const talking =
    !s.k.walk && s.k.busyTask === null && !!who && faces.includes(who) && ui.dismissed !== `${s.k.at}:${who}`;
  const inspecting = infoOpen || ['notebook', 'orders', 'residents', 'tell', 'invent'].includes(ui.sheet);
  return { talking, inspecting };
}

function clockPlayback(s: GameState) {
  const { talking, inspecting } = pacingContext(s);
  return playback(s, talking, inspecting, selectedSpeed, clockResumed);
}

// ---------- pages ----------

const footer = `<div class="footer">People by the Human Framework</div>`;

function topbar(words: string, title = false) {
  return `<header class="topbar"><div class="topbar-words">${title ? '<a href="https://pocketpicnic.party/?who=story" target="_blank" rel="noopener">All games</a>' : esc(words)}</div>${title ? '' : '<button class="info" aria-label="Information" popovertarget="game-info">i</button>'}<span class="menu-slot"></span></header><div id="game-info" class="info-popover" popover="auto"><button class="x" data-info-close aria-label="Close information">×</button><div class="info-content"></div></div>`;
}
function infoContent(s: GameState | null) {
  const who = s && (ui.sheetFor ?? faceToFace(s)[0]);
  const phase = s?.phase;
  const [heading, text] = !s
    ? [
        'The job',
        'Rıza worked here as the caretaker for forty years. Deliver bread before breakfast, then deliver shopping and parcels and do small jobs. Take the bins down by 20:45. Money is in Turkish lira, shown as ₺. Five of the building’s seven flats are occupied. On Sunday they vote on your tea money, the extra pay for your work. Nothing happens while you are away.',
      ]
    : phase === 'night'
      ? [
          'The night page',
          'This page shows your earnings, the money in your tin, and what people said on the stairs while you worked.',
        ]
      : phase !== 'day'
        ? [
            'The meeting',
            s.month?.stay != null
              ? 'Each occupied flat can vote on renewing your work agreement. Four yes votes renew it.'
              : 'Each occupied flat can vote for your raise. Four yes votes increase your pay.',
          ]
        : who && ui.dismissed !== `${s.k.at}:${who}`
          ? [
              'Talking',
              `Ask for news once a day. Choose Tell… to repeat what you heard. Say whether you are certain. If you make up a story, people may find out. You can sit together once a day. From Thursday you can ask residents to support your raise on Sunday. They may break a promise. ${VOTE_EXPLAINED} ${ROLE_EXPLAINED}`,
            ]
          : [
              'Orders and the stairs',
              `Tap an order, a name or a place on the building to see the trip. Choose Go to start walking. You cannot turn back during a walk. You pick up or deliver items automatically when you arrive. A dot over a door means you have something to deliver to that flat. Climbing tires you. The trip preview tells you how tiring it will be. Time slows while orders wait. When you are waiting at a door with a parcel, it follows your chosen speed. Time pauses while you talk or read a list in the week. ${VOTE_EXPLAINED} ${ROLE_EXPLAINED} Skip is offered when no orders are open.`,
            ];
  return `<h2>${heading}</h2><p>${text}</p>`;
}
function mountMenu(target: Element | null, s: GameState | null) {
  if (!target) return;
  if (fileMode === 'file' && !document.querySelector('[data-file-status]')) {
    const status = document.createElement('span');
    // Completion marker for the chooser handler; the visible memory-only explanation lives in the menu.
    status.hidden = true;
    status.dataset.fileStatus = '';
    status.textContent = fileStatus;
    target.append(status);
  }
  target.append(
    gameMenu({
      hasRun: !!ui.s,
      chooseFile: fileMode === 'file' ? fileChooser : undefined,
      newGame: () => {
        void startFresh();
      },
      getRun: () => latestRun(ui.s),
      chooseRecording: chooseContinuityRecording,
      speeds: s?.phase === 'day' ? SPEEDS : undefined,
      speed: () => selectedSpeed,
      setSpeed: (speed) => {
        selectedSpeed = speed;
        skipPaused = false;
        ui.acc = 0;
        if (globalThis.history) history.replaceState({ ...history.state, stairwellClock: speed }, '');
      },
      beforeOpen: save,
      beforeClose:
        fileMode === 'file'
          ? () => {
              if (target.isConnected) {
                ++fileImportSerial;
                reader.cancel();
              }
            }
          : undefined,
      onClose: () => {
        if (fileMode === 'file' && !target.isConnected) return;
        if (ui.s && (fileMode === 'file' || ui.s.phase === 'day')) render(false);
      },
      replayTutorial: s?.phase === 'day' ? replayTutorial : undefined,
      readNotebook:
        s?.phase === 'day' && ui.s
          ? () => {
              ui.sheet = 'notebook';
              ui.sheetKey = '';
              render(false);
            }
          : undefined,
      title: ui.s ? titlePage : undefined,
    }),
  );
  const info = app().querySelector<HTMLElement>('#game-info');
  if (info) {
    requiredUiValue(info.querySelector('.info-content'), 'information content').innerHTML = infoContent(ui.s);
    info.addEventListener('toggle', () => {
      infoOpen = info.matches(':popover-open');
      ui.acc = 0;
      if (ui.s?.phase === 'day' && !fileChoosing) render(false);
    });
    info.querySelector('[data-info-close]')?.addEventListener('click', () => info.hidePopover());
  }
}

function titleNotebook(s: GameState | null): string {
  if (!s) {
    return `<article class="title-notebook" aria-labelledby="notebook-heading"><h2 id="notebook-heading">Monday’s note</h2><p class="hand">You’re the new caretaker. Collect the bread from the bakery and bring it to the flats before breakfast.</p><p>There are five occupied flats. Deliver the orders and take down the bins. On Sunday the residents vote on your extra pay.</p></article>`;
  }
  const day = dayOf(s.minute);
  const first = day - ((day - 1) % 7);
  const days = [];
  for (let d = first; d <= day && d % 7 !== 0; d++) {
    const report = s.reports.find((entry) => entry.day === d);
    const done = workCounts(s, d).done;
    const tips = report?.tips ?? 0;
    days.push(
      `<li><span>${dayName(d)}</span><span>${done} ${done === 1 ? 'job' : 'jobs'} on time · ₺${tips} tips</span></li>`,
    );
  }
  const phase = s.phase === 'night' ? ' · night page' : s.phase === 'day' ? '' : ' · the meeting';
  return `<article class="title-notebook" aria-labelledby="notebook-heading"><h2 id="notebook-heading">Your week so far</h2><p class="hand" id="saved-summary" data-save-summary>${dayLabel(s)} · ${clockOf(s.minute)} · ${esc(placeName(s.k.at))}${phase}</p><ul>${days.join('')}</ul><p>In your tin <span class="money">₺${s.k.money}</span></p></article>`;
}

async function titlePage() {
  if (fileMode === 'file') {
    fileChooser();
    return;
  }
  let serial = ++loadSerial;
  reader.cancel();
  discardPreparation();
  pendingLoads++;
  let loaded: NativeNotebook | null;
  let loadedRevision = titleRevision;
  let verifyCheckpoint: (() => Promise<NativeNotebook | null>) | undefined;
  try {
    if (ui.s) {
      if (!(await save())) {
        mountSaveStatus();
        return;
      }
      await saves.flush();
    }
    loaded = await loadNativeSaved(
      (revision) => {
        loadedRevision = revision;
      },
      (verify) => {
        verifyCheckpoint = verify;
      },
    );
    unreadableSaved = undefined;
    legacySaved = false;
    savedReadFailed = false;
  } catch (error) {
    // A revision observed during this read cannot authorize an earlier notebook.
    loaded = null;
    rememberSavedReadFailure(error);
    if (ui.s) {
      mountSaveStatus();
      return;
    }
  } finally {
    pendingLoads--;
  }
  if (serial !== loadSerial) return;
  let savedState: GameState | null = null;
  let titleFailure = false;
  try {
    if (loaded) savedState = decodeBuildingWorld(loaded.engine.world);
  } catch (error) {
    console.error('The complete saved notebook could not be opened.', error);
    titleFailure = true;
    if (ui.s) {
      await showLoadError(error, 'The saved notebook could not be opened.');
      return;
    }
  }
  if (serial !== loadSerial) return;
  titleRevision = loadedRevision;
  cachedSaved = loaded;
  labScreen('title');
  stage?.destroy();
  stage = null;
  saves.invalidate();
  ui.s = null;
  mountRestoreNotice(null);
  invalidateContinuity();
  infoOpen = false;
  let saved = loaded;
  const displayedRevision = titleRevision;
  const unopened = unreadableSaved ?? (titleFailure && saved ? { value: saved } : undefined);
  const needsReplacement = !!saved || !!unopened || savedReadFailed || olderNotebook();
  app().innerHTML = `<div class="page title">${topbar('', true)}<main class="page-body"><div class="title-premise"><h1>The Stairwell</h1>${unopened ? '<p role="status">This saved notebook could not be opened. It has been kept. Download it, then start fresh.</p><button data-download-unopened>Download unopened notebook</button>' : ''}${olderNotebook() ? '<p role="status">This old notebook cannot open in this version. The old save has been kept. Start fresh.</p>' : ''}</div>${titleNotebook(savedState)}<button data-a="other">Other ways to begin ▸</button></main><div class="action-bar">
    ${savedState ? '<button class="primary" data-a="continue" aria-describedby="saved-summary">Check and continue</button>' : ''}
    <button class="${needsReplacement ? '' : 'primary'}" data-a="new">${needsReplacement ? 'New game' : 'Begin on Monday'}</button><div class="new-confirm" hidden>${savedReadFailed ? 'The saved notebook could not be checked. Beginning may replace an existing notebook.' : 'The old notebook will be replaced.'}<div class="row"><button data-a="yes-new">Yes, begin</button><button data-a="no-new">No</button></div></div>${footer}</div></div>`;
  mountNotice();
  mountMenu(app().querySelector('.menu-slot'), null);
  mountSaveStatus();
  app()
    .querySelector('[data-download-unopened]')
    ?.addEventListener('click', () => {
      if (unopened) downloadUnopened(unopened.value);
    });
  const continueButton = app().querySelector<HTMLButtonElement>('[data-a=continue]');
  const openingLabel = savedState ? `Opening ${dayName(dayOf(savedState.minute))}…` : '';
  let opening = false;
  const showOpening = () => {
    if (!continueButton) return;
    continueButton.disabled = opening;
    continueButton.setAttribute('aria-busy', String(opening));
    const done = titlePreparation?.done;
    continueButton.textContent = !opening
      ? 'Check and continue'
      : !titlePreparation || titlePreparation.settled || done === 1
        ? `${openingLabel} last checks`
        : typeof done === 'number'
          ? `${openingLabel} ${Math.floor(done * 100)}%`
          : `${openingLabel} checking every step`;
  };
  /** The replay of the save now shown. It starts before the player taps, and a
   * tap joins it. A replaced save or a cancelled replay starts again. */
  const prepare = (): PreparedNotebook | undefined => {
    if (!saved || !savedState) return;
    if (titlePreparation?.source !== saved || titlePreparation.stopped) discardPreparation();
    titlePreparation ??= prepareNotebook(saved, showOpening);
    return titlePreparation;
  };
  let verification: Promise<void> | undefined;
  const verify = () => {
    if (!verifyCheckpoint) return;
    verification ??= verifyCheckpoint()
      .then((replacement) => {
        if (!replacement) return;
        // Storage already holds the repair, so another check would not return it.
        saved = replacement;
        if (serial !== loadSerial) return;
        const state = decodeBuildingWorld(replacement.engine.world);
        cachedSaved = replacement;
        prepare();
        app().querySelector('.title-notebook')?.insertAdjacentHTML('afterend', titleNotebook(state));
        app().querySelector('.title-notebook')?.remove();
      })
      .catch((error) => {
        if (serial !== loadSerial) {
          // Another action owns the page. Check again if the player returns here.
          verification = undefined;
          return;
        }
        saved = null;
        discardPreparation();
        if (error instanceof SaveRevisionError) {
          saveConflict = true;
          saveFailure = error.message;
        } else rememberSavedReadFailure(error);
        if (continueButton) continueButton.hidden = true;
        mountSaveStatus();
      });
    return verification;
  };
  // Paint the title first. Then rebuild the week and check its journal at once,
  // so both are usually finished, or well under way, when the player taps.
  if (savedState)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (serial !== loadSerial) return;
        prepare();
        verify();
      }),
    );
  continueButton?.addEventListener('click', async () => {
    if (!saved || !savedState || opening) return;
    if (serial !== loadSerial) {
      // Another start still owns the page. Once it has failed, this title does.
      if (pendingLoads > 0) return;
      serial = loadSerial;
    }
    opening = true;
    prepare();
    showOpening();
    try {
      await verify();
      // A failed check leaves no save to open. A repaired one has replaced the replay.
      const prepared = serial === loadSerial ? prepare() : undefined;
      if (!saved || !prepared) return;
      await continueNotebook(saved, false, displayedRevision, async () => {
        const result = await prepared.result;
        // An opened or failed world is used once. A later tap prepares another.
        if (titlePreparation === prepared) titlePreparation = undefined;
        if ('error' in result) throw result.error;
        return result.world;
      });
    } finally {
      opening = false;
      showOpening();
    }
  });
  const fresh = () => startFresh();
  app()
    .querySelector('[data-a=new]')
    ?.addEventListener('click', () => {
      if (needsReplacement)
        requiredUiValue(app().querySelector<HTMLElement>('.new-confirm'), 'new-game confirmation').hidden =
          false;
      else fresh();
    });
  app().querySelector('[data-a=yes-new]')?.addEventListener('click', fresh);
  app()
    .querySelector('[data-a=no-new]')
    ?.addEventListener('click', () => {
      requiredUiValue(app().querySelector<HTMLElement>('.new-confirm'), 'new-game confirmation').hidden =
        true;
    });
  app()
    .querySelector('[data-a=other]')
    ?.addEventListener('click', () => {
      const dialog = document.createElement('dialog');
      dialog.className = 'other-ways';
      dialog.setAttribute('aria-label', 'Other ways to begin');
      dialog.innerHTML = `<div class="who"><b>Other ways to begin</b></div><div class="sheet-body">
        <button data-shared-week>Begin with earlier character history</button>
        <button data-month>Play four weeks with earlier character history</button>
        <button data-work-start>Play four weeks with a fresh cast</button>
        <p>${EDITION_EXPLAINED} With a fresh cast, you can download this run and keep it on this device.</p>
        <a href="/stairwell/file/">Play a saved file</a>
        <p>Earlier histories can include Hacer and Sevim.</p>
        <button data-people>${PEOPLE_ACROSS_GAMES}</button>
        ${infoContent(null)}
        <p>${SAVE_EXPLAINED}</p>
        <ul>${RIDS.map((id) => `<li><b>${esc(RESIDENTS[id].name)}</b> · ${esc(RESIDENTS[id].blurb)}</li>`).join('')}</ul>
      </div><button data-a="close">Back to game</button>`;
      document.body.append(dialog);
      dialog.showModal();
      for (const [selector, authored, month, work] of [
        ['[data-shared-week]', false, false, false],
        ['[data-month]', false, true, false],
        ['[data-work-start]', true, true, true],
      ] as const) {
        dialog.querySelector(selector)?.addEventListener('click', () => {
          if (needsReplacement && !window.confirm('Replace the saved notebook?')) return;
          dialog.close();
          void startFresh(authored, month, work);
        });
      }
      void continuityPanel().then((panel) => {
        if (dialog.isConnected) dialog.querySelector('.sheet-body')?.append(panel);
      });
      dialog.querySelector('[data-people]')?.addEventListener('click', peoplePage);
      dialog.querySelector('[data-a=close]')?.addEventListener('click', () => dialog.close());
      dialog.addEventListener('close', () => dialog.remove());
    });
}

function peoplePage() {
  const dialog = document.createElement('dialog');
  dialog.className = 'other-ways';
  dialog.setAttribute('aria-label', PEOPLE_ACROSS_GAMES);
  dialog.innerHTML = `<div class="sheet-body"><b>${PEOPLE_ACROSS_GAMES}</b><p>Earlier histories can include Hacer and Sevim. The shelf shows the histories available on this device.</p><a href="https://human.adamwhite.work/lab/people/" target="_blank" rel="noopener">Open the character shelf (new tab)</a></div><button data-a="back">Back to game</button>`;
  dialog.querySelector('[data-a=back]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function render(full: boolean) {
  mountSaveStatus();
  labScreen('play');
  const s = ui.s;
  if (s && fileMode === 'file') fileChoosing = false;
  if (!s) return;
  mountRestoreNotice(s);
  pendingNightPage = undefined;
  if (s.phase !== 'day') {
    stage?.destroy();
    stage = null;
  }
  if (s.phase === 'night') return nightPage(s);
  if (s.phase === 'sunday' || s.phase === 'end') return sundayPage(s);
  dayView(s, full);
}

// ---------- the day ----------

function dayView(s: GameState, full: boolean) {
  refreshSelection(s);
  const oldLog = app().querySelector<HTMLElement>('.journal');
  const position =
    oldLog && oldLog.clientHeight === 0
      ? (journalPositions.get(oldLog)?.position ?? journalPosition(oldLog))
      : !oldLog && s.inputs.length === 0 && s.minute === 7 * 60
        ? // Open the new notebook at the start of Rıza’s instruction. Longer
          // resumed notebooks still follow the newest entry by default.
          { atEnd: false, n: undefined, offset: 0 }
        : journalPosition(oldLog);
  let root = app().querySelector<HTMLElement>('.day');
  if (!root || full) {
    app().innerHTML = `<div class="day game tab-here">${topbar('')}<div class="state-strip"><div class="job-progress"><span class="job-count"></span><div class="order-pips" aria-hidden="true"></div></div><span class="next-due"></span><span class="running-tips"></span><span class="clock-rate"></span><div class="time-actions"></div><button data-situation hidden></button><p class="day-reaction" role="status" hidden></p></div><div class="day-content"><div class="conversation-tools"><button data-map-toggle aria-controls="building-view" aria-expanded="false">Show map</button><button data-scroll-choices="sheet" hidden></button><button data-scroll-choices="actions" hidden></button></div><section class="scene" id="building-view" aria-label="Building view"><div class="scene-drawing"></div><div class="speech-overlay" aria-live="polite"></div></section><div class="play-panel"><nav class="sheet-tabs" aria-label="Views"><button data-tab="none">Here</button><button data-tab="orders">Orders</button><button data-tab="residents">Residents</button><button data-tab="notebook" aria-label="Read the residents’ notebook">Notebook</button></nav><section class="sheet" aria-label="Neighbour or orders"></section><section class="journal" aria-label="Journal"></section></div></div><div class="action-bar"></div></div>`;
    root = requiredUiValue(app().querySelector<HTMLElement>('.day'), 'day root');
    stage?.destroy();
    stage = null;
    mountMenu(root.querySelector('.menu-slot'), s);
    root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.sheet = b.dataset.tab as Ui['sheet'];
        if (ui.sheet === 'none') selection = null;
        ui.sheetKey = '';
        render(false);
      });
    });
    bindSceneChoices(root.querySelector('.scene'), () => ui.s);
    root.querySelector('[data-situation]')?.addEventListener('click', () => void openSituation(s));
    bindConversationTools(root);
    ui.sheetKey = '';
  }
  const d = dayOf(s.minute);
  const faces = faceToFace(s);
  requiredUiValue(root.querySelector('.topbar-words'), 'day topbar words').textContent =
    `${dayLabel(s)} ${clockOf(s.minute)} · ${s.k.walk ? `→ ${placeName(s.k.walk.to)}` : placeName(s.k.at)}`;
  requiredUiValue(root.querySelector('.info-content'), 'day information content').innerHTML = infoContent(s);
  const ctx = pacingContext(s);
  const who = ui.sheetFor ?? faces[0];
  const holding =
    !waitingForFirstMove &&
    !skipPaused &&
    !ctx.inspecting &&
    !ctx.talking &&
    performance.now() < ui.readUntil;
  readHoldShown = holding;
  const slowed = waitingForFirstMove
    ? 'Clock paused. Make a move or press Go.'
    : skipPaused
      ? skipAtDeadline
        ? 'Deadline ahead. Clock paused.'
        : 'Clock paused.'
      : (pauseNotice({
          ...ctx,
          holding,
          month: !usesRevisedRules(s.version) && !!s.month,
          who,
          reading: infoOpen
            ? 'information'
            : (['notebook', 'orders', 'residents', 'tell', 'invent'] as const).find(
                (name) => name === ui.sheet,
              ),
        }) ??
        (clockPlayback(s).reason === PLANNING
          ? PLANNING
          : `${SPEEDS.find(([, rate]) => rate === selectedSpeed)?.[0]} · ${clockPlayback(s).rate} min/s`));
  requiredUiValue(root.querySelector('.clock-rate'), 'day clock rate').textContent = slowed;
  const tasks = openTasks(s);
  const openOrFinished = jobsForDay(s, d).filter((task) => task.from <= s.minute);
  requiredUiValue(root.querySelector('.job-count'), 'day job count').textContent =
    jobCountLabel(openOrFinished);
  requiredUiValue(root.querySelector('.order-pips'), 'day order pips').innerHTML = openOrFinished
    .map(orderPip)
    .join('');
  requiredUiValue(root.querySelector('.next-due'), 'day next deadline').textContent = nextOrderLabel(
    s,
    tasks,
  );
  requiredUiValue(root.querySelector('.running-tips'), 'running tips').textContent = `Tips ₺${totalTips(s)}`;
  for (const b of root.querySelectorAll<HTMLElement>('[data-tab]')) {
    const active =
      b.dataset.tab === ui.sheet ||
      (b.dataset.tab === 'none' && !['orders', 'residents', 'notebook'].includes(ui.sheet));
    b.setAttribute('aria-pressed', String(active));
    b.textContent =
      b.dataset.tab === 'orders'
        ? `Orders ${tasks.length}`
        : b.dataset.tab === 'notebook'
          ? 'Notebook'
          : b.dataset.tab === 'residents'
            ? 'Residents'
            : who
              ? RESIDENTS[who].name
              : 'Here';
  }
  root.classList.toggle('tab-here', !['orders', 'residents', 'notebook'].includes(ui.sheet));
  root.classList.toggle('decision', ['tell', 'invent'].includes(ui.sheet));
  root.classList.toggle('travelling', !!s.k.walk || s.k.busyTask !== null);
  const drawing = requiredUiValue(root.querySelector('.scene-drawing'), 'day scene drawing');
  const active = document.activeElement;
  const focusedPlace = drawing.contains(active) ? active?.getAttribute('data-go') : undefined;
  drawing.innerHTML = sceneSvg(s);
  const hits = drawing.querySelectorAll<SVGElement>('[data-go]');
  sceneChoices(s, hits);
  if (focusedPlace)
    [...hits]
      .find((hit) => hit.dataset.go === focusedPlace && hit.getAttribute('tabindex') === '0')
      ?.focus({ preventScroll: true });
  const voice = overlayVoice(s, voiceFrom);
  requiredUiValue(root.querySelector<HTMLElement>('.speech-overlay'), 'day speech overlay').textContent =
    voice && performance.now() < ui.readUntil
      ? `${speakerLabel(voice.who)}: ${plainText(replyWording(voice.who, currentNotice(voice.text, s.minute)))}`
      : '';
  const panel = requiredUiValue(root.querySelector<HTMLElement>('.sheet'), 'day sheet');
  const action = requiredUiValue(root.querySelector<HTMLElement>('.action-bar'), 'day action bar');
  const previousVerbs = action.querySelector('.verbs');
  if (previousVerbs && panel.classList.contains('conversation')) panel.append(previousVerbs);
  const expectedSubmenu = `${ui.sheetFor ?? faces[0] ?? null}:${ui.sheet}:${ui.inventAbout}`;
  if (['tell', 'invent'].includes(ui.sheet) && panel.dataset.submenu === expectedSubmenu) {
    while (action.firstChild) panel.append(action.firstChild);
  }

  // Keep the journal node stable while lists and conversation content change.
  const view = `${ui.sheet}:${ui.sheetFor ?? faces[0] ?? ''}:${ui.inventAbout ?? ''}`;
  const changedView = panel.dataset.view !== view;
  const scroll = changedView ? 0 : panel.scrollTop;
  panel.dataset.view = view;
  const detailsOpen = !!panel.querySelector('details[open]');
  ui.sheetKey = '';
  sheet(s, panel);
  panel.scrollTop = scroll;
  if (detailsOpen) panel.querySelector('details')?.setAttribute('open', '');
  const verbs = panel.querySelector<HTMLElement>('.verbs');
  const submenu = ui.sheet === 'tell' || ui.sheet === 'invent';
  if (submenu && who && !faces.includes(who)) {
    const status = panel.querySelector('.availability');
    if (status) status.textContent = departureLine(s, who);
    for (const b of panel.querySelectorAll<HTMLButtonElement>(
      'button:not([data-a=close]):not([data-a=back])',
    ))
      b.disabled = true;
  }
  const conversation = panel.classList.contains('conversation');
  const wasConversation = root.classList.contains('has-conversation');
  const enteringConversation = conversation && !wasConversation;
  root.classList.toggle('has-conversation', conversation);
  const mapMode = conversation || submenu;
  if (!mapMode || !root.classList.contains('conversation-map')) root.classList.remove('map-expanded');
  root.classList.toggle('conversation-map', mapMode);
  if (selection && !submenu && ui.sheet !== 'notebook') {
    tripActions(s, action);
  } else if (verbs) {
    action.replaceChildren(verbs);
  } else if (submenu) {
    const commit = panel.lastElementChild;
    action.replaceChildren();
    if (commit) action.append(commit);
  } else if (ui.sheet === 'notebook') action.innerHTML = '';
  else tripActions(s, action);
  renderClockActions(s, root);
  const situation = activeContestedSituation(s);
  const situationButton = requiredUiValue(
    root.querySelector<HTMLButtonElement>('[data-situation]'),
    'requests',
  );
  situationButton.hidden = !situation;
  if (situation) situationButton.textContent = `Two requests · by ${clockOf(situation.closesAt)}`;
  const reaction = requiredUiValue(root.querySelector<HTMLElement>('.day-reaction'), 'day reaction');
  reaction.hidden = dayReaction?.world !== s || dayReaction.at !== s.minute;
  if (!reaction.hidden && dayReaction && reaction.textContent !== dayReaction.text)
    reaction.textContent = dayReaction.text;
  journal(
    s,
    requiredUiValue(root.querySelector<HTMLElement>('.journal'), 'day journal'),
    enteringConversation ? { atEnd: true, n: undefined, offset: 0 } : position,
  );
  renderTutorial(s, root);
  if (changedView || conversation !== wasConversation) {
    const content = requiredUiValue(root.querySelector<HTMLElement>('.day-content'), 'day content');
    if (!mapMode) content.scrollTop = ui.sheet !== 'none' ? content.scrollHeight : 0;
    else if (!root.classList.contains('map-expanded')) content.scrollTop = 0;
  }
  updateConversationTools(root);
}

function conversationScrollers(root: HTMLElement) {
  return [
    {
      area: root.querySelector<HTMLElement>('.sheet'),
      cue: root.querySelector<HTMLButtonElement>('[data-scroll-choices="sheet"]'),
      label: 'Conversation',
    },
    {
      area: root.querySelector<HTMLElement>('.action-bar'),
      cue: root.querySelector<HTMLButtonElement>('[data-scroll-choices="actions"]'),
      label: 'Choices',
    },
  ];
}

function canScrollDown(area: HTMLElement): boolean {
  return area.scrollHeight - area.clientHeight - area.scrollTop > 1;
}

function conversationBelowMap(root: HTMLElement): boolean {
  if (!root.classList.contains('map-expanded')) return false;
  const panel = root.querySelector('.play-panel');
  const content = root.querySelector('.day-content');
  return (
    !!panel && !!content && panel.getBoundingClientRect().bottom > content.getBoundingClientRect().bottom + 1
  );
}

function updateConversationTools(root: HTMLElement): void {
  if (!root.classList.contains('conversation-map')) return;
  const toggle = requiredUiValue(root.querySelector<HTMLButtonElement>('[data-map-toggle]'), 'map toggle');
  const expanded = root.classList.contains('map-expanded');
  toggle.textContent = expanded ? 'Hide map' : 'Show map';
  toggle.setAttribute('aria-expanded', String(expanded));
  for (const { area, cue, label } of conversationScrollers(root)) {
    if (!area || !cue) continue;
    if (label === 'Conversation' && conversationBelowMap(root)) {
      cue.hidden = false;
      cue.textContent = 'Conversation ↓';
      cue.setAttribute('aria-label', 'Show conversation');
      continue;
    }
    const down = canScrollDown(area);
    const up = area.scrollTop > 1;
    cue.hidden = !(down || up);
    cue.textContent = `${label} ${down && up ? '↕' : down ? '↓' : '↑'}`;
    cue.setAttribute('aria-label', `Scroll ${label.toLowerCase()} ${down ? 'down' : 'up'}`);
  }
}

function bindConversationTools(root: HTMLElement): void {
  root.querySelector('[data-map-toggle]')?.addEventListener('click', () => {
    root.classList.toggle('map-expanded');
    const content = root.querySelector<HTMLElement>('.day-content');
    if (content) content.scrollTop = 0;
    updateConversationTools(root);
  });
  const update = () => updateConversationTools(root);
  root.querySelector('.day-content')?.addEventListener('scroll', update);
  for (const { area, cue, label } of conversationScrollers(root)) {
    if (!area || !cue) continue;
    area.addEventListener('scroll', update);
    cue.addEventListener('click', () => {
      if (label === 'Conversation' && conversationBelowMap(root)) {
        root.classList.remove('map-expanded');
        update();
      } else area.scrollBy(0, (canScrollDown(area) ? 1 : -1) * area.clientHeight);
    });
  }
  root.addEventListener('toggle', update, true);
}

async function openSituation(s: GameState): Promise<void> {
  // A clock tick may be in flight. Wait for it, so that it does not disable the choices for good.
  await runningMutation?.catch(() => undefined);
  if (document.querySelector('dialog[open]')) return;
  const active = activeContestedSituation(s);
  if (ui.s !== s || !active) return;
  const report = s.reports.find((entry) => entry.day === dayOf(s.minute));
  const before = report?.consequences?.length ?? 0;
  const available = canResolveContestedSituation(s) && !gameStopped;
  const dialog = document.createElement('dialog');
  dialog.className = 'other-ways situation';
  dialog.setAttribute('aria-labelledby', 'situation-title');
  dialog.innerHTML = `<h2 id="situation-title">${esc(active.title)}</h2><p class="hand">${esc(active.prompt)}</p><p class="soft">Decide by ${clockOf(active.closesAt)}.${available ? '' : ' Finish your current action before choosing.'}</p><div class="actions">${active.choices.map((choice, i) => `<button data-settle="${i}" ${available ? '' : 'disabled'}>${esc(choice.label)}<small>${esc(choice.cost)}</small></button>`).join('')}</div><form method="dialog"><button>Back</button></form>`;
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  for (const option of dialog.querySelectorAll<HTMLButtonElement>('[data-settle]')) {
    option.addEventListener('click', async () => {
      for (const button of dialog.querySelectorAll<HTMLButtonElement>('button')) button.disabled = true;
      await send({
        kind: 'settle-situation',
        situation: active.id,
        choice: option.dataset.settle === '0' ? 0 : 1,
      });
      const outcome = s.reports.find((entry) => entry.day === dayOf(s.minute))?.consequences?.[before];
      if (dialog.open && outcome) {
        dialog.innerHTML = `<h2 id="situation-title">${esc(active.title)}</h2><p class="hand" role="status">${esc(outcome.summary)}</p><form method="dialog"><button autofocus>Back</button></form>`;
        dialog.querySelector('button')?.focus();
      } else if (dialog.open) dialog.close();
    });
  }
  document.body.append(dialog);
  dialog.showModal();
}

function renderTutorial(s: GameState, root: HTMLElement) {
  let task = s.tasks.find((t) => t.id === tutorialTask);
  if (tutorialActive && !task) {
    task = openTasks(s).find((t) => !t.wrongDoor && !t.custody);
    tutorialTask = task?.id ?? null;
  }
  const revised = usesRevisedRules(s.version);
  if (tutorialActive && !selection && !s.k.walk && (revised || task?.carried) && task?.done === undefined) {
    const first = recommendedOrder(s);
    if (first && (revised || first.carried)) {
      tutorialTask = first.id;
      task = first;
    }
  }
  if (!tutorialActive || (root.classList.contains('has-conversation') && task?.done === undefined)) {
    root.querySelector('.tutorial-prompt')?.remove();
    root.querySelector('.tutorial-target')?.classList.remove('tutorial-target');
    return;
  }
  const prompt = task
    ? tutorialPrompt({
        task,
        minute: s.minute,
        ordersOpen: ui.sheet === 'orders',
        selected: selection?.task === task.id || (!selection && !!task.carried),
        walking: !!s.k.walk || s.k.busyTask !== null,
      })
    : { target: 'orders' as const };
  let target =
    prompt.target === 'orders'
      ? root.querySelector('[data-tab=orders]')
      : prompt.target === 'order'
        ? root.querySelector(`[data-t="${task?.id}"]`)
        : prompt.target === 'go'
          ? root.querySelector('[data-a=go], [data-start-work]')
          : prompt.target === 'travel'
            ? root.querySelector('.travel-status')
            : root.querySelector('.order-pips');
  const fallback = !target;
  target ??= root.querySelector('[data-tab=orders]');
  if (!target) return;
  const overdue = !!task && task.done === undefined && s.minute > task.by;
  const key = `${prompt.target}:${prompt.outcome ?? ''}:${task?.carried ? 'carried' : ''}:${fallback}:${overdue}`;
  const existing = root.querySelector<HTMLElement>('.tutorial-prompt');
  if (
    existing?.dataset.key === key &&
    target.classList.contains('tutorial-target') &&
    existing.previousElementSibling === target
  )
    return;
  existing?.remove();
  root.querySelector('.tutorial-target')?.classList.remove('tutorial-target');
  target.classList.add('tutorial-target');
  const note = document.createElement('div');
  note.className = 'tutorial-prompt';
  note.dataset.key = key;
  note.classList.toggle('tutorial-late', overdue || prompt.outcome === 'late' || prompt.outcome === 'closed');
  note.setAttribute('role', 'status');
  const message = document.createElement('span');
  message.textContent = overdue
    ? '⚠ Late. Finish the delivery; late deliveries can earn smaller tips.'
    : fallback || !task
      ? 'Choose an available order, or skip the tutorial.'
      : prompt.target === 'orders'
        ? 'Deliver on time; earn support at Sunday’s vote. Tap Orders.'
        : prompt.target === 'order'
          ? task.carried
            ? 'Picked up. Tap this order to deliver it.'
            : 'Tap this order.'
          : prompt.target === 'go'
            ? 'Go: this starts the real trip.'
            : prompt.target === 'travel'
              ? 'The clock moves as you travel.'
              : prompt.outcome === 'closed'
                ? 'The order closed. Check the journal for what happened.'
                : prompt.outcome === 'late'
                  ? 'Delivered late. Late deliveries can earn smaller tips.'
                  : 'Delivered on time. Late deliveries can earn smaller tips.';
  const skip = document.createElement('button');
  skip.textContent = prompt.target === 'outcome' ? 'Done' : 'Skip tutorial';
  skip.addEventListener('click', () => {
    tutorialActive = false;
    render(false);
  });
  note.append(message, skip);
  target.insertAdjacentElement('afterend', note);
}

function sceneChoices(s: GameState, hits: Iterable<SVGElement>) {
  for (const hit of hits) {
    hit.setAttribute('tabindex', s.k.walk || s.k.busyTask !== null ? '-1' : '0');
    hit.setAttribute('role', 'button');
    hit.setAttribute('aria-label', placeName(hit.getAttribute('data-go') as Place));
    hit.setAttribute('aria-pressed', String(selection?.to === hit.getAttribute('data-go')));
  }
}
function bindSceneChoices(scene: Element | null, getWorld: () => GameState | null) {
  if (!scene) return;
  scene.addEventListener('click', (e) => {
    const hit = (e.target as Element).closest('[data-go]');
    const s = getWorld();
    if (hit && s) choose(s, hit.getAttribute('data-go') as Place);
  });
  scene.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).key === ' ') {
      const hit = (e.target as Element).closest('[data-go]');
      const s = getWorld();
      if (hit && s) {
        e.preventDefault();
        choose(s, hit.getAttribute('data-go') as Place);
      }
    }
  });
}
function choose(s: GameState, to: Place, person: Rid | null = null, task: number | null = null) {
  if (s.k.walk || s.k.busyTask !== null || s.k.busyUntil > s.minute) return;
  if (task !== null) {
    if (tutorialActive) tutorialTask = task;
    const current = openTasks(s).find((entry) => entry.id === task);
    if (!current || current.done !== undefined || current.wrongDoor || current.custody) return;
    to = current.carried || !current.pickup ? current.place : current.pickup;
  }
  if (to === s.k.at && task === null) {
    selection = null;
    goTo(s, to, person);
    return;
  }
  selection = { to, person, task };
  render(false);
}
function refreshSelection(s: GameState) {
  if (selection?.task !== null && selection?.task !== undefined) {
    const current = openTasks(s).find(
      (entry) => entry.id === selection?.task && !entry.wrongDoor && !entry.custody,
    );
    selection = current
      ? { ...selection, to: current.carried || !current.pickup ? current.place : current.pickup }
      : null;
  }
}
function tripActions(s: GameState, el: HTMLElement) {
  if (s.k.walk) {
    el.innerHTML = `<div class="travel-status">${s.k.walk.from === s.k.walk.to ? 'Staying here (sitting, resting or replying) · until' : `On the way to ${esc(placeName(s.k.walk.to))} · there`} about ${clockOf(s.k.walk.at1)}</div>`;
    return;
  }
  if (s.k.busyTask !== null) {
    const t = s.tasks.find((t) => t.id === s.k.busyTask);
    el.innerHTML = `<div class="travel-status">Working: ${esc(t?.label ?? '')} · done about ${clockOf(s.k.busyUntil)}</div>`;
    return;
  }
  refreshSelection(s);
  const revised = usesRevisedRules(s.version);
  const tasks = prioritizedOrders(s).filter((t) => !t.wrongDoor && !t.custody);
  const waiting = revised ? tasks.find((t) => pendingParcelAtDoor(s, t, s.k.at)) : undefined;
  const task = selection
    ? selection.task !== null
      ? tasks.find((t) => t.id === selection?.task)
      : tasks.find((t) => t.place === selection?.to && (t.carried || !t.pickup))
    : recommendedOrder(s, tasks);
  const to = selection?.to ?? (task ? (task.carried || !task.pickup ? task.place : task.pickup) : null);
  if (task && canStartWork(s, task)) {
    el.innerHTML = `<div class="trip-line"><b>${esc(task.label)}</b><span>${task.work} minutes of work here</span></div><button class="primary" data-start-work>Start work</button>`;
    el.querySelector('[data-start-work]')?.addEventListener('click', () => {
      send({ kind: 'start-work', task: task.id });
      selection = null;
      render(false);
    });
    return;
  }
  if (!revised && to && task && pendingParcelAtDoor(s, task, to)) {
    el.innerHTML = `<div class="trip-line"><b>${esc(RESIDENTS[task.for].name)} · ${esc(task.label)}</b><span>You are waiting here with the parcel. ${esc(recipientAtDoor(s, task.for))}</span></div><button data-rest-trip>Take a ten-minute break</button>`;
    el.querySelector('[data-rest-trip]')?.addEventListener('click', () => send({ kind: 'rest' }));
    return;
  }
  if (task && task === waiting) {
    const name = RESIDENTS[task.for].name;
    const until = rOf(s, task.for).where === 'asleep' ? `${name} wakes up` : `${name} is back`;
    const nextJob = tasks.find((t) => !pendingParcelAtDoor(s, t, s.k.at));
    el.innerHTML = `<div class="trip-line"><b>${esc(name)} · ${esc(task.label)}</b><span>${esc(recipientAtDoor(s, task.for))} Waiting here can make other jobs late.</span></div><button class="primary" data-wait-parcel ${waitingForFirstMove || waitingToSkip === s ? 'disabled' : ''}>Skip to when ${esc(until)}</button><div class="row">${nextJob ? '<button data-next-job>Choose the next job</button>' : ''}<button data-rest-trip>Take a ten-minute break</button></div>`;
    el.querySelector<HTMLButtonElement>('[data-wait-parcel]')?.addEventListener('click', (event) => {
      (event.currentTarget as HTMLButtonElement).disabled = true;
      void skip(task.id);
    });
    if (nextJob)
      el.querySelector('[data-next-job]')?.addEventListener('click', () =>
        choose(s, nextJob.place, null, nextJob.id),
      );
    el.querySelector('[data-rest-trip]')?.addEventListener('click', () => send({ kind: 'rest' }));
    return;
  }
  if (to) {
    const first = travelMinutes(s, s.k.at, to);
    const second = task && !task.carried && task.pickup ? travelMinutes(s, to, task.place) : 0;
    const arrive = s.minute + first + second;
    const finish = arrive + (task?.work ?? 0);
    const forecast = legsLine(s, to);
    if (!hasNativeForecast(s, to) && !gameBusy) {
      void (async () => {
        try {
          await mutate(s, { kind: 'project', forecasts: [to] });
        } catch (error) {
          console.error('The route forecast could not be read.', error);
          return;
        }
        if (ui.s === s && !queuedGo && hasNativeForecast(s, to)) render(false);
      })();
    }
    const person = selection?.person;
    const title = task
      ? `${task.kind === 'bins' ? 'Bins' : RESIDENTS[task.for].name} · ${task.label}`
      : person
        ? `${RESIDENTS[person].name} · flat ${RESIDENTS[person].flat}`
        : placeName(to);
    const trip = `${to}:${task?.id ?? ''}`;
    const previousGo = el.querySelector<HTMLButtonElement>('[data-a=go]');
    const sameTrip = previousGo?.dataset.trip === trip;
    const forecastScroll = sameTrip ? el.querySelector('.trip-line')?.scrollTop : undefined;
    const focusedGo = sameTrip && previousGo === document.activeElement;
    el.innerHTML = `<div class="trip-line"><b>${esc(title)}</b><span>${esc(placeName(to))} · ${first} min walk${second ? `, then ${esc(placeName(requiredUiValue(task, 'second trip task').place))} · ${second} min walk` : ''} · there about ${clockOf(s.minute + first)}${second ? ` · delivery about ${clockOf(arrive)}` : ''}${task?.work ? ` · done about ${clockOf(finish)} (includes ${task.work} min of work)` : ''}${task ? ` · due ${clockOf(task.by)}` : ''}${task && finish > task.by ? `<strong class="late"> · about ${finish - task.by} min late</strong>` : ''}${!task && to.startsWith('door:') && rOf(s, to.slice(5) as Rid).where === 'work' ? ` · ${RESIDENTS[to.slice(5) as Rid].name} is out` : ''}</span>${forecast ? `<span class="soft">${esc(forecast)}</span>` : ''}</div><button class="primary" data-a="go" data-trip="${esc(trip)}">Go to ${esc(placeName(to))}</button>${selection && !task ? '<button data-a="clear-trip">Back</button>' : ''}`;
    const preview = el.querySelector('.trip-line');
    if (preview && forecastScroll !== undefined) preview.scrollTop = forecastScroll;
    el.insertAdjacentHTML('beforeend', '<button data-rest-trip>Take a ten-minute break</button>');
    el.querySelector('[data-rest-trip]')?.addEventListener('click', () => send({ kind: 'rest' }));
    const go = el.querySelector<HTMLButtonElement>('[data-a=go]');
    if (focusedGo) go?.focus({ preventScroll: true });
    go?.addEventListener('click', (event) => {
      (event.currentTarget as HTMLButtonElement).disabled = true;
      const p = selection?.person ?? null;
      goTo(s, to, p, () => {
        if (tutorialActive && task) tutorialTask = task.id;
        selection = null;
      });
    });
    el.querySelector('[data-a=clear-trip]')?.addEventListener('click', () => {
      selection = null;
      render(false);
    });
  } else {
    const waitingOn = openTasks(s).find((t) => t.wrongDoor !== undefined);
    el.innerHTML = waitingOn?.wrongDoor
      ? `<div class="trip-line">Waiting for ${esc(nameOf(waitingOn.wrongDoor))} to pass on the parcel.</div>`
      : '';
  }
}

async function skip(parcel?: number) {
  const world = ui.s;
  if (!world || waitingForFirstMove || waitingToSkip === world) return;
  waitingToSkip = world;
  try {
    try {
      await runningMutation;
    } catch {
      if (nativeOwner(world).disposed) return;
    }
    if (!canAdvance(world)) return;
    const context = pacingContext(world);
    if (!canWait(world, context.talking, context.inspecting)) return;
    if (context.inspecting) {
      app().querySelector<HTMLElement>('#game-info:popover-open')?.hidePopover();
      ui.sheet = 'none';
      ui.sheetKey = '';
    }
    const lines = world.lineNo;
    const before = world.minute;
    const revised = usesRevisedRules(world.version);
    // Apply the pause before releasing the mutation to a queued Go.
    const applied = await mutate(world, { kind: 'wait', parcel }, () => {
      ui.acc = 0;
      voiceFrom = lines;
      ui.readUntil = performance.now() + (revised ? 6000 : 8000);
      skipPaused = revised;
      clockResumed = false;
      skipAtDeadline = revised && parcel === undefined && world.minute === before;
    });
    if (!applied || ui.s !== world) return;
    save();
    if (world.phase !== 'day') void checkpointContinuity();
  } catch (error) {
    if (ui.s !== world) return;
    gameStopped = true;
    showDownloadFailure(error);
  } finally {
    if (waitingToSkip === world) waitingToSkip = undefined;
    if (ui.s === world) render(false);
  }
}

function renderClockActions(s: GameState, root: HTMLElement) {
  const controls = requiredUiValue(root.querySelector<HTMLElement>('.time-actions'), 'time controls');
  const { talking, inspecting } = pacingContext(s);
  const revised = usesRevisedRules(s.version);
  const enabled = canWait(s, talking, inspecting) && !gameStopped;
  if (!controls.firstChild) {
    controls.innerHTML = `<button data-a="wait" aria-label="Skip to the next ${revised ? 'decision' : 'event'}" title="${revised ? SKIP_ENDPOINT : 'Stops at the next journal line, changed order, arrival or departure.'}">Skip</button><button data-a="resume-clock" hidden>Resume clock</button>`;
    controls.querySelector('[data-a=wait]')?.addEventListener('click', () => void skip());
    controls.querySelector('[data-a=resume-clock]')?.addEventListener('click', () => {
      waitingForFirstMove = false;
      skipPaused = false;
      clockResumed = true;
      ui.readUntil = 0;
      render(false);
    });
  }
  const wait = requiredUiValue(controls.querySelector<HTMLButtonElement>('[data-a=wait]'), 'Skip');
  wait.disabled = !enabled || waitingForFirstMove || waitingToSkip === s || (skipPaused && skipAtDeadline);
  wait.hidden = !revised && !enabled;
  const resume = requiredUiValue(
    controls.querySelector<HTMLButtonElement>('[data-a=resume-clock]'),
    'Resume clock',
  );
  resume.hidden = !waitingForFirstMove && !skipPaused && clockPlayback(s).reason !== PLANNING;
  resume.textContent = waitingForFirstMove ? 'Go' : 'Resume clock';
}

function goTo(s: GameState, to: Place, person: Rid | null = null, commit?: () => void) {
  if (ui.s !== s || s.k.walk || s.k.busyTask !== null) return;
  void send({ kind: 'go', to }, () => {
    if (s.phase !== 'day') return false;
    commit?.();
    ui.pendingPerson = person;
    ui.sheetFor = null;
    ui.sheet = 'none';
    ui.sheetKey = '';
    ui.dismissed = '';
  });
}

// The building, drawn: floors from the top, flats on each landing, the stair zigzag on the left.
const W = 360;
const FLOOR_H = 44;
const TOP_Y = 16;
const floorY = (f: number) => TOP_Y + (TOP_FLOOR + 1 - f) * FLOOR_H;

function wob(x1: number, y1: number, x2: number, y2: number, k: number): string {
  const j = (n: number) => ((Math.sin(n * 12.9898 + k * 78.233) * 43758.5453) % 1) * 1.6;
  const mx = (x1 + x2) / 2 + j(1);
  const my = (y1 + y2) / 2 + j(2);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function doorX(id: Rid): number {
  const same = RIDS.filter((r) => RESIDENTS[r].floor === RESIDENTS[id].floor);
  const i = same.indexOf(id);
  return same.length === 1 ? 196 : i === 0 ? 132 : 222;
}

function kapiciPos(s: GameState): { x: number; y: number } {
  const pos = (pl: Place) => {
    if (pl === 'bakery') return { x: 330, y: floorY(0) + 8 };
    if (pl === 'shop') return { x: 330, y: floorY(0) - 16 };
    if (pl === 'room') return { x: 70, y: floorY(-1) + 4 };
    if (pl === 'step') return { x: 100, y: floorY(0) + 4 };
    if (pl === 'roof') return { x: 200, y: floorY(TOP_FLOOR + 1) };
    if (pl.startsWith('door:')) return { x: doorX(pl.slice(5) as Rid) - 22, y: floorY(floorOf(pl)) };
    return { x: 74, y: floorY(floorOf(pl)) };
  };
  const w = s.k.walk;
  if (!w) return pos(s.k.at);
  const a = pos(w.from);
  const b = pos(w.to);
  const f = Math.min(1, Math.max(0, (s.minute - w.at0) / Math.max(1, w.at1 - w.at0)));
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

function figure(x: number, y: number, cls: string, lean = 0): string {
  return `<g class="${cls}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${lean})">
    <circle cx="0" cy="-27" r="4.5"/><path d="M0 -22 L0 -9 M0 -18 L-5 -12 M0 -18 L5 -12 M0 -9 L-4 0 M0 -9 L4 0"/></g>`;
}

const guestsOf = (s: GameState, host: Rid): Rid[] =>
  RIDS.filter((id) => rOf(s, id).where === `visit:${host}`);

function sceneSvg(s: GameState): string {
  const parts: string[] = [];
  const H = 288;
  // Roof line and floors.
  parts.push(`<path class="ink" d="${wob(30, TOP_Y + 4, 300, TOP_Y + 4, 1)}"/>`);
  parts.push(`<rect class="hit" data-go="roof" x="98" y="0" width="62" height="44"/>`);
  parts.push(`<text class="lbl soft" x="130" y="${TOP_Y - 2}" text-anchor="middle">roof</text>`);
  for (let f = TOP_FLOOR; f >= 0; f--) {
    const y = floorY(f);
    parts.push(`<path class="ink" d="${wob(30, y, 300, y, f + 3)}"/>`);
    parts.push(`<path class="soft-ink" d="${wob(48, y, 96, y - FLOOR_H + 4, f + 9)}"/>`);
    parts.push(
      `<rect class="hit" data-go="landing:${f}" x="30" y="${y - FLOOR_H + 6}" width="64" height="${FLOOR_H}"/>`,
    );
    parts.push(`<text class="lbl soft" x="34" y="${y - 4}">${f === 0 ? 'G' : f}</text>`);
  }
  // Targets occupy disjoint columns or rows. The bottom row starts after the ground-floor targets.
  // Ground: your room below, the step and the street.
  const g = floorY(0);
  parts.push(`<path class="ink" d="${wob(30, g + 28, 300, g + 28, 21)}"/>`);
  parts.push(`<rect class="hit" data-go="room" x="30" y="${g + 6}" width="90" height="46"/>`);
  parts.push(`<text class="lbl" x="44" y="${g + 26}">your room</text>`);
  parts.push(`<rect class="hit" data-go="step" x="122" y="${g + 6}" width="70" height="46"/>`);
  parts.push(`<text class="lbl" x="128" y="${g + 26}">the step</text>`);
  parts.push(
    `<path class="ink" d="${wob(300, TOP_Y + 4, 300, g + 28, 30)}"/><path class="ink" d="${wob(30, TOP_Y + 4, 30, g + 28, 31)}"/>`,
  );
  parts.push(`<rect class="hit" data-go="shop" x="304" y="${g - 50}" width="56" height="46"/>`);
  parts.push(`<text class="lbl" x="306" y="${g - 18}">shop</text>`);
  parts.push(`<rect class="hit" data-go="bakery" x="304" y="${g + 6}" width="56" height="46"/>`);
  parts.push(`<text class="lbl" x="306" y="${g + 26}">bakery</text>`);
  // Doors and residents.
  const carriedFor = new Set(
    openTasks(s)
      .filter((t) => t.carried)
      .map((t) => t.place),
  );
  const wantedAt = new Set(
    openTasks(s)
      .filter((t) => !t.carried && !t.pickup)
      .map((t) => t.place),
  );
  for (const id of RIDS) {
    const r = rOf(s, id);
    const info = RESIDENTS[id];
    const x = doorX(id);
    const hitWidth = x === 132 ? 86 : 296 - (x - 34);
    const y = floorY(info.floor);
    const pl = `door:${id}` as Place;
    const want = carriedFor.has(pl) || wantedAt.has(pl);
    parts.push(`<g class="door${selection?.to === pl ? ' selected' : ''}${want ? ' want' : ''}" data-go="${pl}" tabindex="0" role="button" aria-label="${info.name}, flat ${info.flat}">
      <rect class="hit" x="${x - 34}" y="${y - FLOOR_H + 6}" width="${hitWidth}" height="${FLOOR_H}"/>
      <path class="ink" d="${wob(x, y, x, y - 30, info.flat)} ${wob(x, y - 30, x + 16, y - 30, info.flat + 1)} ${wob(x + 16, y - 30, x + 16, y, info.flat + 2)}"/>
      <text class="lbl hand" x="${x + 20}" y="${y - 18}">${info.flat} ${info.name}</text>
      ${
        r.where === 'asleep'
          ? `<text class="lbl soft" x="${x + 20}" y="${y - 4}">asleep</text>`
          : r.where === 'home'
            ? `<text class="lbl soft${guestsOf(s, id).length ? ' visit' : ''}" x="${x + 20}" y="${y - 4}">${
                guestsOf(s, id).length
                  ? `in, with ${guestsOf(s, id)
                      .map((g) => RESIDENTS[g].name)
                      .join(', ')}`
                  : 'in'
              }</text>`
            : ''
      }
      ${want ? `<circle class="dot" cx="${x + 8}" cy="${y - 36}" r="3"/>` : ''}
    </g>`);
  }
  // Residents out and about: on the step, on the roof, visiting (drawn at the host's door), on the stairs.
  const stepPeople = RIDS.filter((id) => rOf(s, id).where === 'step');
  stepPeople.forEach((id, i) => {
    const x = 128 + i * 26;
    parts.push(figure(x, g + 26, 'res'));
    parts.push(
      `<text class="lbl hand" x="${x}" y="${g - 4 - (i % 3) * 12}" text-anchor="middle">${RESIDENTS[id].name}</text>`,
    );
  });
  const roofPeople = RIDS.filter((id) => rOf(s, id).where === 'roof');
  roofPeople.forEach((id, i) => {
    parts.push(figure(170 + i * 20, TOP_Y + 4, 'res'));
    parts.push(`<text class="lbl hand" x="${190 + i * 40}" y="${TOP_Y - 4}">${RESIDENTS[id].name}</text>`);
  });
  // The kapıcı.
  const kp = kapiciPos(s);
  parts.push(figure(kp.x, kp.y, 'me', s.k.walk ? 6 : 0));
  if (s.k.busyTask !== null)
    parts.push(`<text class="lbl hand me-t" x="${kp.x + 8}" y="${kp.y - 30}">working…</text>`);
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="group" aria-label="The building">${parts.join('')}</svg>`;
}

function saidLine(x: Said): string {
  return saidRow({ said: x, key: String(x.n ?? '') });
}

function saidRow({ said: x, key }: JournalRow): string {
  const id = `data-n="${key}"`;
  if (x.kind === 'margin')
    return `<div ${id} class="margin hand">${esc(plainText(x.text))} <span class="soft">— R.</span></div>`;
  if (x.kind === 'voice') {
    const { text, tip } = splitTip(plainText(replyWording(x.who, x.text)));
    return `<div ${id}><span class="soft small">${esc(speakerLabel(x.who))}:</span> <span class="hand">${esc(text)}</span>${tip === undefined ? '' : ` <span class="soft small">(a ₺${tip} tip for you)</span>`}</div>`;
  }
  if (x.kind === 'heard') return `<div ${id} class="heard">… ${esc(plainText(x.text))}</div>`;
  return `<div ${id} class="${x.kind === 'event' ? 'event' : ''}">${esc(plainText(x.text))}${x.kind === 'event' && isWitnessLine(x.text) ? ` <span class="soft small">${WITNESS_NOTE}</span>` : ''}</div>`;
}

function journalPosition(el: HTMLElement | null) {
  const atEnd = !el || el.scrollHeight - el.clientHeight - el.scrollTop <= 2;
  const bounds = el?.getBoundingClientRect();
  const row =
    !atEnd && bounds
      ? [...el.children].find((row) => {
          const rect = row.getBoundingClientRect();
          return rect.bottom > bounds.top && rect.top < bounds.bottom;
        })
      : undefined;
  return {
    atEnd,
    n: row?.getAttribute('data-n'),
    offset: row && bounds ? row.getBoundingClientRect().top - bounds.top : 0,
  };
}

function restoreJournalAfterReflow(el: HTMLElement) {
  const saved = journalPositions.get(el);
  if (!saved || el.clientHeight === 0) return;
  // Honour a reader's scroll even when its scroll event is still queued.
  const position = el.scrollTop === saved.top ? saved.position : journalPosition(el);
  restoreJournalPosition(el, position);
}

function rememberJournalScroll(el: HTMLElement) {
  if (el.clientHeight === 0) return;
  const saved = journalPositions.get(el);
  if (saved && el.scrollTop !== saved.top)
    journalPositions.set(el, {
      position: journalPosition(el),
      top: el.scrollTop,
    });
}

function journal(s: GameState, el: HTMLElement, position: ReturnType<typeof journalPosition>) {
  if (!journalResizes.has(el)) {
    el.addEventListener('scroll', () => rememberJournalScroll(el));
    const observer = new ResizeObserver(() => {
      if (!el.isConnected) observer.disconnect();
      else restoreJournalAfterReflow(el);
    });
    journalResizes.set(el, observer);
  }
  const lines = dayJournalRows(s);
  const openingNotice = dayOf(s.minute) === 1 ? localOpeningNotices.get(s) : undefined;
  const refusals = continuityRefusals(s);
  const diagnostic =
    new URLSearchParams(globalThis.location?.search ?? '').get('lab') === '1'
      ? continuityRefusals(s, true)
      : [];
  const key =
    JSON.stringify([openingNotice, refusals, diagnostic]) +
    lines.map((x) => `${x.key}:${x.said.at}:${x.said.text}`).join('|');
  if (el.dataset.k !== key) {
    el.dataset.k = key;
    el.innerHTML =
      (openingNotice ? `<p role="status">${esc(openingNotice)}</p>` : '') +
      refusals.map((reason) => `<p role="status" class="character-refusal">${esc(reason)}</p>`).join('') +
      (diagnostic.length
        ? `<details><summary>Debug</summary>${diagnostic.map((reason) => `<p>${esc(reason)}</p>`).join('')}</details>`
        : '') +
      lines.map(saidRow).join('');
    const observer = journalResizes.get(el);
    observer?.disconnect();
    for (const row of el.children) observer?.observe(row);
  }
  restoreJournalPosition(el, position);
}

function restoreJournalPosition(el: HTMLElement, position: ReturnType<typeof journalPosition>) {
  if (el.clientHeight === 0) return;
  if (position.atEnd) el.scrollTop = el.scrollHeight;
  else {
    const row = [...el.children].find((row) => row.getAttribute('data-n') === position.n);
    if (row)
      el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top - position.offset;
    else el.scrollTop = 0; // The entry was removed: resume at the oldest surviving entry.
  }
  journalPositions.set(el, {
    position: journalPosition(el),
    top: el.scrollTop,
  });
}

// ---------- the sheet: whoever is in front of you ----------

function sheet(s: GameState, el: HTMLElement) {
  const faces = faceToFace(s);
  const at = s.k.at;
  let key = '';
  if (ui.sheet === 'orders' || ui.sheet === 'residents') key = `${ui.sheet}:${s.minute}`;
  else if (ui.sheet === 'notebook') key = `nb:${Object.keys(s.secrets).length}:${s.minute}`;
  else if (s.k.walk) key = `walk:${s.k.walk.to}`;
  else if (s.k.busyTask !== null) key = 'busy';
  else
    key = `at:${at}:${faces.join(',')}:${ui.sheet}:${ui.sheetFor}:${ui.inventAbout}:${ui.dismissed}:${s.minute}:${lastVoice(s)}`;
  // Retained directories depend on live task state and selection, including within one minute.
  if (key === ui.sheetKey && ui.sheet !== 'orders' && ui.sheet !== 'residents') return;
  ui.sheetKey = key;
  const directory = ui.sheet === 'orders' || ui.sheet === 'residents';
  el.classList.toggle('directory', directory);
  if (ui.sheet !== 'none' || s.k.walk || s.k.busyTask !== null) el.classList.remove('conversation');
  if (directory) {
    const kind = ui.sheet;
    const orders = kind === 'orders';
    if (el.dataset.directory !== kind) {
      el.innerHTML = `<div class="who"><b>${orders ? 'All orders' : 'Residents'}</b><button class="x" data-a="close" aria-label="Close">✕</button></div><p class="soft small">${resumeNote('reading', false)}</p><div class="directory-items${orders ? '' : ' resident-list'}"></div>`;
      el.dataset.directory = kind;
      el.querySelector('[data-a=close]')?.addEventListener('click', () => {
        ui.sheet = 'none';
        ui.sheetKey = '';
        render(false);
        app()
          .querySelector<HTMLElement>(`.navigation [data-a=${orders ? 'orders' : 'residents'}]`)
          ?.focus();
      });
    }
    const items = el.querySelector('.directory-items') as HTMLElement;
    if (orders && canSwap(s) && !el.querySelector('[data-a=swap]')) {
      const b = document.createElement('button');
      b.className = 'prank';
      b.dataset.a = 'swap';
      b.setAttribute('aria-label', 'Swap Hacer’s and Sevim’s newspapers');
      b.innerHTML = `Swap Hacer’s and Sevim’s newspapers<span class="h">${SWAP_NOTE}</span>`;
      b.addEventListener('click', () => send({ kind: 'prank', what: 'swap' }));
      el.insertBefore(b, items);
    }
    if (orders) {
      orderRows(s, items, selection, choose, () => ui.s);
    } else {
      for (const id of RIDS) {
        const info = RESIDENTS[id];
        const where = rOf(s, id).where;
        const to: Place =
          where === 'step' || where === 'roof' || where === 'shop'
            ? where
            : where.startsWith('visit:')
              ? `door:${where.slice(6) as Rid}`
              : `door:${id}`;
        const status =
          where === 'home'
            ? 'in'
            : where === 'asleep'
              ? 'asleep'
              : where === 'work'
                ? 'out'
                : `at ${placeName(to)}`;
        let button = items.querySelector<HTMLButtonElement>(`[data-resident=${id}]`);
        if (!button) {
          button = document.createElement('button');
          button.dataset.resident = id;
          button.addEventListener('click', () => {
            const row = items.querySelector<HTMLButtonElement>(`[data-resident=${id}]`);
            const current = ui.s;
            if (row && current) choose(current, row.dataset.go as Place, id);
          });
          items.append(button);
        }
        button.dataset.go = to;
        button.setAttribute('aria-pressed', String(selection?.person === id));
        const html = `${esc(info.name)} <span class="soft">· flat ${info.flat} · ${esc(status)} · ${travelMinutes(s, s.k.at, to)} min</span>`;
        if (button.innerHTML !== html) button.innerHTML = html;
      }
    }
    return;
  }
  delete el.dataset.directory;
  if (ui.sheet === 'notebook') {
    el.innerHTML = notebookHtml(s);
    el.querySelector('[data-a="close"]')?.addEventListener('click', () => {
      ui.sheet = 'none';
      ui.sheetKey = '';
      render(false);
      app().querySelector<HTMLElement>('.game-menu')?.focus();
    });
    return;
  }
  if (s.k.walk || s.k.busyTask !== null) {
    ui.sheetFor = null;
    el.innerHTML = '';
    return;
  }
  if (ui.pendingPerson) {
    if (faces.includes(ui.pendingPerson) || faces.length) ui.sheetFor = ui.pendingPerson;
    ui.pendingPerson = null;
  }
  // A departure disables the chosen person's controls; only Close reveals routes.
  const who = ui.sheetFor ?? faces[0] ?? null;
  if (who) ui.sheetFor = who;
  const submenu = `${who}:${ui.sheet}:${ui.inventAbout}`;
  if (who && (ui.sheet === 'tell' || ui.sheet === 'invent') && el.dataset.submenu === submenu) {
    const present = faces.includes(who);
    const status = el.querySelector('.availability');
    if (status) status.textContent = present ? '' : departureLine(s, who);
    for (const button of el.querySelectorAll<HTMLButtonElement>(
      'button:not([data-a=close]):not([data-a=back])',
    ))
      button.disabled = !present;
    return;
  }
  const conversation = !!who && ui.sheet === 'none' && ui.dismissed !== `${at}:${who}`;
  if (!conversation) el.classList.remove('conversation');
  if (!who) {
    el.innerHTML = placeHtml(s);
    wirePlace(s, el);
    return;
  }
  if (ui.dismissed === `${at}:${who}`) {
    el.innerHTML = `<button data-a="reopen">Talk to ${esc(RESIDENTS[who].name)}</button>${placeHtml(s)}`;
    el.querySelector('[data-a="reopen"]')?.addEventListener('click', () => {
      ui.dismissed = '';
      ui.sheetKey = '';
      render(false);
    });
    wirePlace(s, el);
    return;
  }
  const html = doorHtml(s, who, faces);
  if (conversation && el.classList.contains('conversation') && el.dataset.who === who) {
    // Preserve the actual action buttons through asynchronous speech and departures.
    const fresh = document.createElement('div');
    fresh.innerHTML = html;
    const context = el.querySelector('.door-context') as HTMLElement;
    const next = fresh.querySelector('.door-context') as HTMLElement;
    if (context.querySelector('details')?.open) next.querySelector('details')?.setAttribute('open', '');
    if (context.innerHTML !== next.innerHTML) {
      context.innerHTML = next.innerHTML;
      wireDoor(s, context, who);
    }
    for (const button of el.querySelectorAll<HTMLButtonElement>('.verbs button')) {
      const nextButton = fresh.querySelector<HTMLButtonElement>(`[data-a=${button.dataset.a}]`);
      if (!nextButton) continue;
      button.disabled = nextButton.disabled;
      if (button.innerHTML !== nextButton.innerHTML) button.innerHTML = nextButton.innerHTML;
    }
  } else {
    el.classList.toggle('conversation', conversation);
    el.dataset.who = who;
    el.dataset.submenu = submenu;
    el.innerHTML = html;
    wireDoor(s, el, who);
  }
}

function lastVoice(s: GameState): string {
  const x = s.said.at(-1);
  return x ? `${x.at}${x.text.length}` : '';
}

function canSwap(s: GameState) {
  const open = openTasks(s);
  return (
    s.swappedDay !== dayOf(s.minute) &&
    ['hacer', 'sevim'].every((id) => open.some((t) => t.carried && t.kind === 'bread' && t.for === id))
  );
}

function wirePlace(s: GameState, el: HTMLElement) {
  el.querySelector('[data-a=swap]')?.addEventListener('click', () => send({ kind: 'prank', what: 'swap' }));
  el.querySelector('[data-a=gate]')?.addEventListener('click', () => send({ kind: 'prank', what: 'gate' }));
  el.querySelector('[data-a=knock]')?.addEventListener('click', () => {
    if (s.k.at.startsWith('door:')) send({ kind: 'knock', who: s.k.at.slice(5) as Rid });
  });
  for (const button of el.querySelectorAll<HTMLElement>('[data-go]'))
    button.addEventListener('click', () => choose(s, button.dataset.go as Place));
}

function placeHtml(s: GameState): string {
  const at = s.k.at;
  const bits: string[] = [];
  if (canSwap(s))
    bits.push(
      `<button class="prank" data-a="swap" aria-label="Swap Hacer’s and Sevim’s newspapers">Swap Hacer’s and Sevim’s newspapers<span class="h">${SWAP_NOTE}</span></button>`,
    );

  if (at.startsWith('door:')) {
    const id = at.slice(5) as Rid;
    const r = rOf(s, id);
    if (r.where === 'asleep')
      bits.push(
        `<div class="hand soft">It is quiet behind the door.</div><button data-a="knock">Ring the bell anyway</button>`,
      );
    else if (r.where !== 'home') bits.push(`<div class="hand soft">${esc(RESIDENTS[id].name)} is out.</div>`);
  }
  if ((at === 'step' || at === 'room') && s.gateUntil < s.minute)
    bits.push(
      `<button class="prank" data-a="gate" aria-label="Leave the courtyard gate open">Leave the courtyard gate open<span class="h">${GATE_NOTE}</span></button>`,
    );
  return bits.join('');
}

function doorHtml(s: GameState, who: Rid, faces: Rid[]): string {
  const info = RESIDENTS[who];
  const r = rOf(s, who);
  const lastLine = [...s.said]
    .reverse()
    .find((x) => x.who === who && dayOf(x.at) === dayOf(s.minute) && s.minute - x.at < 30);
  const tabs =
    faces.length > 1
      ? `<div class="faces">${faces.map((f) => `<button class="${f === who ? 'on' : ''}" data-face="${f}" aria-pressed="${f === who}">${RESIDENTS[f].name}</button>`).join('')}</div>`
      : '';
  const head = `${tabs}<div class="who"><b>${esc(info.call)}</b><span class="soft small">flat ${info.flat}</span><button class="x" data-a="close" aria-label="Close conversation">✕</button></div>
    <div class="availability soft" aria-live="polite"></div>${lastLine ? `<div class="hand said">${esc(spokenLine(lastLine.who, currentNotice(lastLine.text, s.minute)))}</div>` : `<div class="soft small">${esc(info.blurb)}</div>`}`;
  const grudge = r.grudges.find((g) => !ui.grudgeSaid.has(`${who}:${g.at}`));
  if (ui.sheet === 'tell') {
    const items = tellables(s, who);
    return `${head}<div class="soft small">Tell ${esc(info.name)}…</div><p class="soft small">${TELL_EXPLAINED}</p><div class="tells">${items
      .map(
        (
          t,
          i,
        ) => `<div class="tell"><span>${esc(t.words)} <span class="hand soft">${{ sure: 'fairly sure', heard: 'uncertain', doubt: 'doubtful' }[t.sure]}</span></span>
        <span class="row"><button data-tell="${i}" data-sure="0" aria-label="${esc(tellLabel(t, false))}">as I heard it</button><button data-tell="${i}" data-sure="1" aria-label="${esc(tellLabel(t, true))}">for certain</button></span></div>`,
      )
      .join('')}${items.length === 0 ? '<div class="soft">You have no news to pass on yet.</div>' : ''}</div>
      <div class="row"><button data-a="invent">Make something up…</button><button data-a="back">Back</button></div>`;
  }
  if (ui.sheet === 'invent') {
    if (!ui.inventAbout)
      return `${head}<div class="soft small">About whom?</div><div class="chips">${RIDS.filter(
        (x) => x !== who,
      )
        .map((x) => `<button data-about="${x}">${RESIDENTS[x].name}</button>`)
        .join('')}</div><button data-a="back">Back</button>`;
    const about = ui.inventAbout;
    const sweet = RESIDENTS[about].single
      ? RIDS.filter((x) => x !== about && RESIDENTS[x].single)
          .map(
            (x) => `<button data-trait="sweet:${x}">has romantic feelings for ${RESIDENTS[x].name}</button>`,
          )
          .join('')
      : '';
    return `${head}<div class="soft small">${esc(RESIDENTS[about].name)}…</div><div class="chips">${INVENTABLE.map(
      (t) => `<button data-trait="${t}">${INVENT_WORDS[t]}</button>`,
    ).join('')}${sweet}</div><button data-a="back">Back</button>`;
  }
  const carriedOther = openTasks(s).filter((t) => t.carried && t.kind === 'parcel' && t.for !== who);
  const present = faces.includes(who);
  const departure = departureLine(s, who);
  const fund = who === 'burak' && canAskFund(s);
  const asked = !fund && r.newsDay === dayOf(s.minute);
  const sat = r.sitDay === dayOf(s.minute);
  const speech = lastLine ? spokenLine(lastLine.who, currentNotice(lastLine.text, s.minute)) : '';
  const longSpeech = speech.length > 240;
  const spoken = longSpeech
    ? `<details><summary>Read ${esc(info.name)}’s full answer</summary><div class="hand said">${esc(speech)}</div></details>`
    : `<div class="hand said">${esc(speech)}</div>`;
  const title = `<div class="who"><b>${esc(info.call)}</b><button class="x" data-a="close" aria-label="Close conversation">✕</button></div>`;
  return `${title}<div class="door-context">${tabs}<div class="soft small">flat ${info.flat}</div>
    ${present ? (lastLine ? spoken : `<div class="soft small">${esc(info.blurb)}</div>`) : `<div class="hand departure">${esc(departure)}</div>`}
    ${grudge ? `<div class="hand rope">“I hear you’ve been saying things about me.”</div>` : ''}
    ${present && s.month ? carriedOther.map((t) => `<button data-entrust="${t.id}">Ask ${esc(info.name)} to keep ${esc(nameOf(t.for))}’s parcel sealed</button>`).join('') : ''}
    ${present ? carriedOther.map((t) => `<button class="prank" data-mis="${t.id}">Leave ${esc(RESIDENTS[t.for].name)}’s ${esc(t.label.replace(/^a /, ''))} here</button>`).join('') : ''}</div>
    <div class="verbs lk-commit">
      <button data-a="news" ${asked || !present ? 'disabled' : ''}>${fund ? 'Ask about the fund' : 'Anything new?'}${asked ? '<span class="h">You asked today. Ask again tomorrow.</span>' : ''}</button>
      <button data-rest>Rest 10 minutes</button>
      <button data-a="tell" ${!present ? 'disabled' : ''}>Tell…</button>
      ${canReplyBuilding(s, who) ? `<button data-reply="thank">Thank you for telling me</button><button data-reply="listen">I am listening</button><p class="soft small">${REPLY_EXPLAINED}</p>` : ''}
      <button data-a="sit" ${sat || !present ? 'disabled' : ''}>Sit together${sat ? '<span class="h">You sat together today. Return tomorrow.</span>' : ''}</button>
      ${who === 'derya' ? `<button data-a="sit-boundaries" ${sat || !present ? 'disabled' : ''}>Ask about work boundaries and training${sat ? '<span class="h">You sat together today. Return tomorrow.</span>' : ''}</button>` : ''}
${s.month && dayOf(s.minute) >= 15 && s.secrets[PRIVATE_FACTS[who]] !== undefined && !s.month.helped[who] ? `<button data-help-story ${!present || s.k.at !== `door:${who}` ? 'disabled' : ''}>Offer to ${esc(PRIVATE_WORK[who].label)}<span class="h">A private confidence and their agreement are needed. It takes time before seven.</span></button>` : ''}
      ${
        s.month
          ? `<details><summary>Ask about Sunday seating</summary>${RIDS.filter((id) => id !== who)
              .map(
                (id) =>
                  `<button data-seat="${id}" ${!present ? 'disabled' : ''}>Would you sit beside ${esc(nameOf(id))}?</button>`,
              )
              .join('')}<p>Both residents must agree. Their votes stay their own.</p></details>`
          : ''
      }
${s.month && who === 'tarik' && s.stories?.fund.agreed && s.month.duesBalance > 0 ? `<button data-repayment ${!present ? 'disabled' : ''}>Offer to arrange the private repayment<span class="h">Tarık needs the agreed money. Both residents must be free at home.</span></button>` : ''}
      <button data-a="word" ${r.word || !present ? 'disabled' : ''}>${s.month && dayOf(s.minute) >= 22 ? 'Will you support renewing my agreement on Sunday?' : 'Will you support my raise on Sunday?'}<span class="h">${r.word ? (r.word === 'yes' ? 'promised' : 'said no') : wordHint(s, who)}</span></button>
    </div>`;
}

const INVENT_WORDS: Record<string, string> = {
  stingy: 'is unwilling to spend money',
  nosy: 'is nosy',
  lazy: 'is lazy',
  unreliable: 'is unreliable',
  kind: 'is kind',
  generous: 'is generous',
  hardworking: 'works hard',
};

function wireDoor(s: GameState, el: HTMLElement, who: Rid) {
  const on = (sel: string, f: (b: HTMLElement) => void) => {
    for (const b of el.querySelectorAll<HTMLElement>(sel)) b.addEventListener('click', () => f(b));
  };
  const reset = () => {
    ui.sheetKey = '';
    render(false);
  };
  const r = rOf(s, who);
  for (const g of r.grudges) ui.grudgeSaid.add(`${who}:${g.at}`);
  on('[data-face]', (b) => {
    selection = null;
    ui.sheetFor = b.dataset.face as Rid;
    ui.sheet = 'none';
    reset();
  });
  on('[data-a="close"]', () => {
    ui.dismissed = `${s.k.at}:${who}`;
    ui.sheetFor = who;
    ui.sheet = 'none';
    reset();
  });
  on('[data-a="news"]', () => send({ kind: 'news', who }));
  on('[data-rest]', () => send({ kind: 'rest' }));
  on('[data-a="word"]', () => send({ kind: 'word', who }));
  on('[data-a="sit"]', () => send({ kind: 'sit', who }));
  on('[data-reply]', (b) => send({ kind: 'reply', who, reply: b.dataset.reply as 'thank' | 'listen' }));
  on('[data-a="sit-boundaries"]', () => send({ kind: 'sit', who, topic: 'boundaries' }));
  on('[data-a="tell"]', () => {
    ui.sheet = 'tell';
    ui.sheetFor = who;
    reset();
  });
  on('[data-a="invent"]', () => {
    ui.sheet = 'invent';
    ui.inventAbout = null;
    reset();
  });
  on('[data-a="back"]', () => {
    ui.sheet = ui.sheet === 'invent' && ui.inventAbout ? 'invent' : ui.sheet === 'invent' ? 'tell' : 'none';
    ui.inventAbout = null;
    reset();
  });
  on('[data-about]', (b) => {
    ui.inventAbout = b.dataset.about as Rid;
    reset();
  });
  on('[data-trait]', (b) => {
    const about = ui.inventAbout;
    if (!about) return;
    ui.sheet = 'none';
    ui.inventAbout = null;
    send({ kind: 'invent', who, about, trait: b.dataset.trait as string });
  });
  const displayedTellables = tellables(s, who);
  on('[data-tell]', (b) => {
    const t = displayedTellables[Number(b.dataset.tell)];
    if (!t) return;
    ui.sheet = 'none';
    send({
      kind: 'tell',
      who,
      prop: t.prop,
      value: t.value,
      sure: b.dataset.sure === '1',
    });
  });
  on('[data-entrust]', (b) => send({ kind: 'entrust', who, task: Number(b.dataset.entrust) }));
  on('[data-help-story]', () => send({ kind: 'help-story', who }));
  on('[data-repayment]', () => send({ kind: 'repayment' }));
  on('[data-seat]', (b) => send({ kind: 'seat', who, beside: b.dataset.seat as Rid }));
  on('[data-mis]', (b) => send({ kind: 'misdeliver', who, task: Number(b.dataset.mis) }));
}

// ---------- the notebook ----------

function secretProps(s: GameState) {
  return s.stories ? [...SECRET_PROPS, ...STORY_SECRETS, ...PRIVATE_SECRETS] : SECRET_PROPS;
}

function notebookHtml(s: GameState): string {
  const props = secretProps(s);
  const found = props.filter((x) => s.secrets[x.prop] !== undefined);
  const flats = RIDS.map((id) => {
    const rd = readOf(s, id);
    return `<div class="flatline"><b>flat ${RESIDENTS[id].flat}</b> <span class="hand soft">${esc(rd.warmth)} ${esc(rd.word)}</span></div>`;
  }).join('');
  return `<div class="who"><b>The notebook</b><button class="x" data-a="close" aria-label="Close notebook">✕</button></div>
    <p class="soft small">${resumeNote('reading', false)}</p>
    <div class="nb">
    <p class="soft small">${NOTEBOOK_EXPLAINED}</p>
    <h3>How you feel</h3>${selfReading(s)
      .map((line) => `<div>${esc(plainText(line))}</div>`)
      .join('')}
    <h3>The flats</h3>${flats}
    <h3>What you have learned <span class="soft small">${found.length} of ${props.length}</span></h3>
    ${props.map((x) => (s.secrets[x.prop] !== undefined ? `<div>· ${esc(notebookClaimTitle(x.prop, x.title))}</div>` : `<div class="soft">· …</div>`)).join('')}
    <h3>Stamps: things you have done</h3><div>${s.stamps.length ? s.stamps.map((x) => esc(STAMPS[x.id] ?? x.id)).join(' · ') : '<span class="soft">none yet</span>'}</div>
    </div>`;
}

const STAMPS: Record<string, string> = {
  safe_parcel: 'A sealed parcel reached its owner',
  kept_dates: 'Tarık completed the agreed building payments',
  private_hacer: 'Held the walls of Hacer’s paper room',
  private_sevim: 'Helped with Sevim’s unnamed lesson example',
  private_burak: 'Helped Burak finish his moving ferry',
  private_derya: 'Helped Derya arrange her private letters',
  private_tarik: 'Helped Tarık listen to his chosen bird recording',
  two_cups: 'Hacer and Sevim rewrote the notice over tea',
  warm_stairs: 'The engineer fitted the pump after the fund agreement',
  harbour_memory: 'Recognized the old ferry landing in three flats',
  caught: 'Caught telling different stories',
  treat: 'Received a snack for gossip',
  wrong_door: 'The wrong door',
  gate: 'The gate left open',
  swap: 'Swapped newspapers',
  confided: 'Derya trusted you',
  envelope: 'Tarık’s envelope',
  paper_ferry: 'Held the fold in Burak’s paper harbour',
  raise: 'Tea money increased',
  cat: 'Pamuk',
  word_back: 'They heard what you said',
};

// ---------- night and Sunday ----------

function nightPage(s: GameState) {
  const d = dayOf(s.minute);
  const stored = s.reports.find((report) => report.day === d);
  const rep = usesRevisedRules(s.version) ? { ...stored, ...workCounts(s, d) } : { ...stored, open: 0 };
  const recap = nightRecap(s);
  const jobs = jobsForDay(s, d);
  const work = `You completed ${rep.done ?? 0} ${rep.done === 1 ? 'job' : 'jobs'} on time.${rep.late ? ` You completed ${rep.late} ${rep.late === 1 ? 'job' : 'jobs'} late.` : ''}${rep.missed ? ` You did not complete ${rep.missed} ${rep.missed === 1 ? 'job' : 'jobs'}.` : ''}${rep.open ? ` ${rep.open} ${rep.open === 1 ? 'job is' : 'jobs are'} still open.` : ''}`;
  app().innerHTML = `<div class="page night">${topbar(`${dayLabel(s)}, night`)}<div class="state-strip"><div class="job-progress"><span class="job-count">${jobCountLabel(jobs)}</span><div class="order-pips" aria-hidden="true">${jobs.map(orderPip).join('')}</div></div><span class="running-tips">Tips ₺${totalTips(s)}</span></div><main class="page-body">
    <h2 class="night-lead">${esc(recap.lead ?? work)}</h2>
    <dl class="night-recap">
      <div><dt>Pleased</dt><dd>${esc(recap.pleased.join(', ') || 'No one said so today.')}</dd></div>
      <div><dt>Sore</dt><dd>${esc(recap.sore.join(', ') || 'No complaints recorded.')}</dd></div>
      <div><dt>Owed tomorrow</dt><dd><ul>${recap.owed.map((item) => `<li>${esc(item)}</li>`).join('')}</ul></dd></div>
    </dl>
    ${recap.other.map((summary) => `<p class="hand">${esc(summary)}</p>`).join('')}
    ${
      usesRoundTwoRules(s.version)
        ? ''
        : nightlyConsequences(s)
            .map(({ who, text }) => saidLine({ who, text, at: s.minute, kind: 'voice' }))
            .join('')
    }
    ${recap.lead ? `<p class="soft">${esc(work)}</p>` : ''}
    <p>You received <span class="money">₺${rep.tips ?? 0}</span> in tips. In your tin <span class="money">₺${s.k.money}</span>.</p>
    ${rep.treats?.length ? `<p>You received ${rep.treats.map(esc).join(', ')}.</p>` : ''}
    </main><div class="action-bar"><button class="primary" data-a="next">${d % 7 === 6 ? 'Sunday: the meeting' : `Turn the page: ${dayName(d + 1)}`}</button>
    </div>
  </div>`;
  mountMenu(app().querySelector('.menu-slot'), s);
  app()
    .querySelector('[data-a="next"]')
    ?.addEventListener('click', () => send({ kind: 'next' }));
  app().querySelector('[data-a="title"]')?.addEventListener('click', titlePage);
}

function jobCountLabel(tasks: Parameters<typeof orderOutcome>[0][]): string {
  const completed = tasks.filter((task) => {
    const outcome = orderOutcome(task);
    return outcome === 'done' || outcome === 'late';
  }).length;
  return `Jobs today ${completed}/${tasks.length}`;
}

function orderPip(task: Parameters<typeof orderOutcome>[0]): string {
  const outcome = orderOutcome(task);
  const marks = { done: '■', late: '◩', missed: '×', open: '□' };
  const label = { done: 'on time', late: 'completed late', missed: 'missed', open: 'open' };
  return `<span class="pip ${outcome}" title="${esc(task.label)} · ${label[outcome]}">${marks[outcome]}</span>`;
}

function weekTallyHtml(s: GameState): string {
  const day = dayOf(s.minute);
  const reports = usesRevisedRules(s.version)
    ? s.reports
        .filter((report) => report.day >= day - 6 && report.day < day)
        .map((report) => workCounts(s, report.day))
    : s.reports;
  const onTime = reports.reduce((n, report) => n + report.done, 0);
  const late = reports.reduce((n, report) => n + report.late, 0);
  const hands = s.meeting?.yes ?? 0;
  const total = 2 * onTime + late + 5 * hands;
  return `<section data-week-tally id="week-tally" hidden aria-label="Rıza’s week tally">
    <h3>Rıza’s week tally: ${total}</h3>
    <p>On-time jobs ${onTime} × 2 + late jobs ${late} × 1 + hands raised ${hands} × 5 = ${total}.</p>
    <p class="hand soft">This total counts your work in the game. It does not measure anyone’s worth. “I added it up for the notebook.” — Rıza</p>
  </section>`;
}

const closingPending = new WeakSet<GameState>();
const closingFailures = new WeakMap<GameState, string>();
async function closeNotebook(s: GameState): Promise<void> {
  if (closingPending.has(s)) return;
  closingPending.add(s);
  closingFailures.delete(s);
  // Record the existing closing input once. A retry only repeats publication.
  let result: PublicationResult | undefined;
  try {
    const publication = s.phase === 'sunday' ? send({ kind: 'next' }) : checkpointContinuity();
    render(false);
    result = await publication;
  } finally {
    closingPending.delete(s);
  }
  if (ui.s !== s) return;
  if (result && !result.ok) {
    closingFailures.set(s, result.failures.map((failure) => `${failure.name}: ${failure.error}`).join(' '));
    render(false);
  } else if (result?.cancelled) render(false);
  else titlePage();
}

function sundayPage(s: GameState) {
  labScreen('ending');
  const m = s.meeting;
  const lines = s.said.filter((x) => dayOf(x.at) === dayOf(s.minute));
  const total = totalTips(s);
  const secrets = Object.keys(s.secrets).length;
  const caught = s.residents.reduce((a, r) => a + r.caught.length + r.grudges.length, 0);
  const votes = `${m?.yes ?? 0} ${m?.yes === 1 ? 'vote' : 'votes'}`;
  const renewal = s.month?.stay;
  const result =
    renewal != null
      ? `The residents ${renewal ? 'renewed my agreement' : 'ended my agreement'}, with ${votes} to renew.`
      : `My tea money ${m?.raise ? 'went up' : 'stayed the same'}, with ${votes} for a raise.`;
  const share = `In my ${s.month ? 'month' : 'first week'} in The Stairwell, I saved ₺${s.k.money} and found ${secrets} of ${secretProps(s).length} secrets. I was caught telling stories ${caught} ${caught === 1 ? 'time' : 'times'}. ${result}${s.ring.answer === 'yes' ? ' I helped with a paper ferry.' : ''}${s.catHome ? ' A cat lives on the step.' : ''}`;
  app().innerHTML = `<div class="page sunday">${topbar(`${dayLabel(s)} · the meeting`)}<main class="page-body">
    ${lines.map(saidLine).join('')}
    <div class="votes">${RIDS.map((id) => {
      const r = rOf(s, id);
      const kept = r.word === 'yes' && r.vote === 'yes';
      const broke = r.word === 'yes' && r.vote === 'no';
      const reason = sundayVoteReason(s, id);
      return `<div class="flatline"><b>${RESIDENTS[id].name}</b> <span class="hand ${r.vote === 'yes' ? 'moss' : 'soft'}">${r.vote === 'yes' ? (s.month?.stay !== null && s.month ? 'voted to renew your agreement' : 'voted for your raise') : r.vote === 'away' ? 'did not come' : s.month?.stay !== null && s.month ? 'voted against renewing your agreement' : 'voted against your raise'}</span>${kept ? ' <span class="soft small">as promised</span>' : broke ? ' <span class="rope small">despite a promise</span>' : ''}${reason ? `<p class="small">${esc(reason)}</p>` : ''}</div>`;
    }).join('')}</div>
    <p>You received <span class="money">₺${total}</span> in tips ${s.month ? 'so far this month' : 'over six days'}.${m?.raise ? ' Your tea money will increase.' : ''} You have <span class="money">₺${s.k.money}</span> in your tin.</p>
    <p>${s.ring.answer === 'yes' ? 'Burak showed his moving paper ferry. ' : s.ring.answer === 'not yet' ? 'Burak kept his paper project private. ' : 'Burak has his own unfinished work. '}${s.catHome ? 'Pamuk sleeps on the step.' : ''}</p>
    <p class="story-outcomes">${s.stories?.feud.reconciled ? 'Hacer and Sevim rewrote the notice over tea. ' : ''}${s.stories?.fund.repaired ? 'The new pump is running. The repair is recorded in the fund book.' : ''}</p>
    <div class="margin hand">${s.month ? (s.month.stay === null ? 'There is another working week ahead. The building remembers this one.' : s.month.stay ? 'Your agreement is renewed. The building still needs its daily work.' : 'The agreement ends here. Your work and the people you met remain in this notebook.') : m?.raise ? 'You did well in your first week. They will want more next week.' : 'Your first week is over. Next week they will know you better.'} <span class="soft">— R.</span></div>
    <button data-a="see-tally" aria-controls="week-tally" aria-expanded="false">See the tally</button>${weekTallyHtml(s)}
    <div class="share"><div class="soft small">To share:</div><div class="hand">${esc(share)}</div><button data-a="copy">Copy</button></div>
    <p class="soft small" data-save-status>${fileMode === 'file' ? 'Progress stays in this page. Download this run before closing.' : saveFailure ? esc(saveFailure) : savedWorld ? `Saved through ${dayLabel(savedWorld)} ${clockOf(savedWorld.minute)}.` : cachedSaved ? `Saved through ${dayLabel(cachedSaved.engine.world)} ${clockOf(cachedSaved.minute)}.` : 'The complete notebook has not been saved yet.'}</p>
    ${closingFailures.has(s) ? `<section data-publication-failure><p role="status">Character progress could not be saved to ${PEOPLE_ACROSS_GAMES}. Your local notebook is saved. ${esc(closingFailures.get(s) ?? '')} Download this run to keep a copy. Use the recovery controls below if the local recovery archive is full, then retry Close the notebook.</p><button data-people>Check ${PEOPLE_ACROSS_GAMES}</button></section>` : ''}
    </main><div class="action-bar"><div class="row"><button data-a="feedback">Feedback</button><button data-a="download">Download this run</button></div>${s.month && s.month.stay === null ? '<button class="primary" data-a="next">Begin the next week</button>' : `<button class="primary" data-a="title" ${closingPending.has(s) ? 'disabled' : ''}>Close the notebook</button>`}</div>
  </div>`;
  mountMenu(app().querySelector('.menu-slot'), s);
  app().querySelector('[data-people]')?.addEventListener('click', peoplePage);
  if (closingFailures.has(s))
    void continuityPanel().then((panel) => {
      if (ui.s === s) app().querySelector('[data-publication-failure]')?.append(panel);
    });
  app()
    .querySelector('[data-a="see-tally"]')
    ?.addEventListener('click', (event) => {
      const tally = app().querySelector<HTMLElement>('[data-week-tally]');
      if (!tally) return;
      tally.hidden = !tally.hidden;
      (event.currentTarget as HTMLElement).setAttribute('aria-expanded', String(!tally.hidden));
    });
  app()
    .querySelector('[data-a="copy"]')
    ?.addEventListener('click', () => navigator.clipboard?.writeText(share).catch(() => {}));
  app()
    .querySelector('[data-a="feedback"]')
    ?.addEventListener('click', () => openFeedback(() => latestRun(s), undefined, chooseContinuityRecording));
  app()
    .querySelector('[data-a="download"]')
    ?.addEventListener('click', () => {
      void downloadLatest(s);
    });
  app()
    .querySelector('[data-a="title"]')
    ?.addEventListener('click', () => {
      void closeNotebook(s);
    });
  app()
    .querySelector('[data-a="next"]')
    ?.addEventListener('click', () => send({ kind: 'next' }));
}

export const _debug = {
  doorHtml,
  tripActions,
  bindSceneChoices,
  sceneChoices,
  sheet,
  setSheet: (value: Ui['sheet']) => {
    ui.sheet = value;
    ui.sheetKey = '';
  },
  notebookHtml,
  choose,
  get selection() {
    return selection;
  },
  clearSelection() {
    selection = null;
  },
  begin,
  titlePage,
  continueNotebook,
  showLoadError,
  get s() {
    return ui.s;
  },
  send,
  skip,
  frame: loop,
  queueMinutes: (minutes: number) => {
    ui.acc = minutes;
  },
  render: () => render(false),
  advance: async (n: number) => {
    if (!ui.s) return;
    for (let i = 0; i < n && ui.s.phase === 'day'; i++) await mutate(ui.s, { kind: 'step' });
    render(false);
  },
  step: async (n: number) => {
    const s = ui.s;
    if (!s) return;
    for (let i = 0; i < n && s.phase === 'day'; i++) await mutate(s, { kind: 'step' });
    render(true);
  },
};
