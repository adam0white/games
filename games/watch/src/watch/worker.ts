import { type CastAuthority, localCastAuthority, validateCastRecord } from '../shared/cast-authority.ts';
import { castRole, chapterPeople } from '../shared/cast-chapter.ts';
import { type FileImport, importedFileRecord, recordFile } from '../shared/file-record.ts';
import { checkGameFile } from '../shared/file-sources.ts';
import { FRAMEWORK_PACKAGE_VERSION, stableStringify } from '../shared/playtest.ts';
import { requireValue } from '../shared/require-value.ts';
/**
 * Dedicated worker for The Night Watch. Real time enters only as `tick{dtMs}`; the pacer steps whole sim
 * minutes, and inputs apply between minutes and are logged by sim minute, so a seed and the log replay the run.
 * A frame goes out when something changed (a sim minute stepped, an input, the speed or pace), at most about 20
 * times a second; it carries the pace so the page can draw motion between minutes on its own clock (2026-10-05:
 * the old 20-a-second frames at night rebuilt and compared the whole frame each time). A tick is capped at 250 ms
 * of real time, so a stalled page loses a moment rather than lurching the clock forward when it wakes.
 *
 * Saves (`store.ts`, spec §6). The running page is written soon after each input, every few real seconds while
 * the clock runs (every half minute during a night), when the chronicle is opened and when the tab is hidden; a
 * season backup as each season opens; a volume's page when it closes. `load` opens a chronicle at its running page (no rewind) or takes up a closed
 * volume as a new chronicle. Loading keeps the Pacer, so the chosen speed and the chronicle's hold stay. Storage
 * failing only leaves the shelf empty.
 */
import { hostWorker } from '../shared/worker-host.ts';
import { labRecord } from './lab-record.ts';
import { type FrameUpdate, type MainToWorker, WATCH_SCENARIO_VERSION, type WorkerReply } from './protocol.ts';
import { canRestoreSeason } from './season-recovery.ts';
import { actorRuntime } from './sim/actor.ts';
import { captureWatchPerson } from './sim/cast.ts';
import { DAY } from './sim/config.ts';
import { WATCH_OLD_SAVE } from './sim/hf4.ts';
import { dayOfYear, seasonOfDay, toldYear } from './sim/life.ts';
import { canPass, clockRuns, nightEnd } from './sim/night.ts';
import { Pacer } from './sim/pace.ts';
import { type Passing, PassingStory } from './sim/passing.ts';
import { prepareWatchCast, watchTerminalReceipts } from './sim/people.ts';
import { whyOf } from './sim/rough-day.ts';
import { type PlaytestExport, replay, type Snapshot, WatchRun } from './sim/run.ts';
import { isSeason } from './sim/season.ts';
import type { WatchState } from './sim/state.ts';
import { buildFrame, type Frame, ordinal, villageNeed } from './sim/view.ts';
import { roman } from './sim/volume.ts';
import {
  hasOldChronicle,
  listPages,
  loadPage,
  PAGE_FORMAT,
  type PageCursor,
  type PageInfo,
  savePage,
} from './store.ts';

let run: WatchRun | null = null;
/**
 * A step or an input threw, so `run` may hold half a minute. It neither goes on nor is written: the last saved
 * page stays the way back. Opening a page or beginning a village clears it (`begin`).
 */
let stopped = false;
let fileMode = false;
let imported: Record<string, unknown> = {};
let fileImport: FileImport | undefined;
/** Only the latest explicit init/load may install a run after storage awaits. */
let loadOperation = 0;
let castOwnership: import('../shared/cast-runtime.ts').CastHeads = {};
let castAuthority: CastAuthority | undefined;
let castLocalOnly = false;
let castSkipped: string[] = [];
const pacer = new Pacer();
let lastKey = '';
let sinceFrame = 0;
// Transient transport progress, outside WatchRun, its log and its snapshots.
let inputAck = 0;
/** The last input sequence received. While the day passes it runs ahead of `inputAck`. */
let inputAsked = 0;
const FRAME_MS = 50;
/** The most real time one tick may carry (a stalled tab or a long GC pause). */
const MAX_TICK_MS = 250;
/**
 * WATCH-cold-timing diagnostic: real time offered by the page against real time admitted to the clock, over the
 * run and over the open timed decision. Kept here, outside the game state, and added to the playtest file only, so
 * it changes no rule, hash or replay. A decision that seems stuck shows whether ticks stopped coming (few ticks),
 * came coarse (raw far above admitted), or the clock was held.
 */
const clock = {
  ticks: 0,
  rawMs: 0,
  admittedMs: 0,
  cappedTicks: 0,
  maxRawMs: 0,
  heldTicks: 0,
  moment: null as null | { id: number; ticks: number; rawMs: number; admittedMs: number },
};
/**
 * Write the running page at most this often after an input, and this often while the clock runs. During a night
 * both wait `NIGHT_SAVE_MS`: writing the page stops the clock for a moment (the snapshot is taken between minutes),
 * the Keeper's lantern moves are inputs, and hiding or closing the tab still writes it at once.
 */
const INPUT_SAVE_MS = 1500;
const RUNNING_SAVE_MS = 8000;
const NIGHT_SAVE_MS = 30000;
/** This chronicle's id on the shelf, the last season and page phase saved, and what the running page holds. */
let chronicleId = '';
let pageCursor: PageCursor = { stamp: null };
let savedSeason = '';
let savedPhase = '';
let savedMinute = -1;
let savedInputs = -1;
let sinceSave = 0;
/** When the running page was last saved, and when the last season day was over. One such day can take seconds. */
let savedAt = 0;
let seasonDayEnded = 0;
let saving = true;

const PAGE_PHASES = new Set(['dawn', 'thaw', 'fair', 'closed', 'fallen']);

function newChronicleId(): string {
  return `c${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

function seasonMark(s: WatchState): string {
  if (s.phase === 'goal') return '';
  return `${s.year}:${seasonOfDay(dayOfYear(s))}`;
}

function whenWords(s: WatchState): string {
  const season = seasonOfDay(dayOfYear(s));
  if (s.phase === 'dusk') return `winter, dusk before the ${ordinal(s.winterNight)} night`;
  if (s.phase === 'night') return `winter, the ${ordinal(s.winterNight)} night`;
  if (s.phase === 'dawn') return `winter, after the ${ordinal(s.winterNight)} night`;
  if (s.phase === 'fair') return 'autumn, the fair';
  if (s.phase === 'thaw') return 'the thaw';
  if (s.phase === 'closed') return 'a volume closed';
  if (s.phase === 'fallen') return 'the end';
  return season;
}

/** The run whose page is kept: the one on the table, or the winter being lived once the player has gone on into it. */
function kept(): WatchRun | null {
  return leaving && ahead ? ahead.branch : run;
}

/** How often each stretch has been gone back to the start of (`recover`). */
const returns = new Map<string, number>();
const MOST_RETURNS = 2;
/** The last running page written, and the last one written at a dusk: the ways back from a fault (`recover`). */
let lastPage: string | null = null;
let duskPage: { night: number; text: string } | null = null;

function save(kind: PageInfo['kind']): void {
  const from = kept();
  if (stopped || !from?.whole || from.state.phase === 'goal') return;
  const s = from.state;
  const text = from.snapshotText({ castOwnership, castLocalOnly, castSkipped, castAuthority });
  // The people of the page just written need not hold their past either, so memory stops growing with the winter.
  actorRuntime(s).forgetPast();
  if (kind === 'auto') {
    savedMinute = s.minute;
    savedInputs = from.log.length;
    sinceSave = 0;
    savedAt = Date.now();
    lastPage = text;
    if (s.phase === 'dusk') duskPage = { night: s.nightStart, text };
  }
  if (fileMode || !saving) return;
  const name = {
    auto: 'auto',
    night: 'night',
    volume: `vol:${s.volume.n}`,
    season: `${s.year}:${seasonOfDay(dayOfYear(s))}`,
  };
  const info = (kind: PageInfo['kind']): PageInfo => ({
    id: `${chronicleId}:${name[kind]}`,
    chronicle: chronicleId,
    kind,
    seed: from.seed,
    year: ['thaw', 'closed', 'fallen'].includes(s.phase)
      ? s.year
      : toldYear(s.year, seasonOfDay(dayOfYear(s))),
    when: from.passes ? 'winter, on the way to the thaw' : whenWords(s),
    grain: s.grain,
    need: villageNeed(s),
    savedAt: Date.now(),
    format: PAGE_FORMAT,
    scenario: WATCH_SCENARIO_VERSION,
    engine: FRAMEWORK_PACKAGE_VERSION,
    ...(kind === 'volume'
      ? { volume: { numeral: roman(s.volume.n), title: s.volume.title, end: s.volume.end ?? null } }
      : {}),
  });
  const gen = host.gen;
  // This goes to the lab, which takes a limited number of bytes a day. The page itself is megabytes and never goes.
  const marker = {
    scenario: WATCH_SCENARIO_VERSION,
    seed: from.seed,
    phase: s.phase,
    minute: s.minute,
    inputs: from.log.length,
  };
  const infos = kind === 'auto' && s.phase === 'dusk' ? [info('auto'), info('night')] : [info(kind)];
  const cursor = pageCursor;
  void savePage(infos, text, cursor).then((ok) => {
    if (gen !== host.gen || cursor !== pageCursor) return;
    if (!ok) {
      if (cursor.conflict && saving)
        host.post({
          type: 'returned',
          text: 'Another tab saved this village. Export your run before opening the newer page.',
        });
      saving = false;
      postShelf();
      return;
    }
    host.post({ type: 'saved', value: marker }, gen);
  });
}

/** Whether the running page is behind the run. */
function behind(): boolean {
  const now = kept();
  return now !== null && (now.state.minute !== savedMinute || now.log.length !== savedInputs);
}

/** Saves the pages that are due: a season backup, a closed volume, and the running page (see the file comment). */
function maybeSave(): void {
  if (fileMode || !run || leaving) return;
  const s = run.state;
  const mark = seasonMark(s);
  const phase = PAGE_PHASES.has(s.phase) ? `${s.phase}:${s.minute}` : '';
  if (mark && mark !== savedSeason) {
    savedSeason = mark;
    save('season');
    save('auto');
  } else if (phase && phase !== savedPhase) {
    if (s.phase === 'closed' || s.phase === 'fallen') save('volume');
    save('auto');
  } else if (behind()) {
    const inputWaiting = run.log.length !== savedInputs;
    const wait = s.phase === 'night' ? NIGHT_SAVE_MS : inputWaiting ? INPUT_SAVE_MS : RUNNING_SAVE_MS;
    if (sinceSave >= wait) save('auto');
  }
  savedPhase = phase;
}

function deaths(): void {
  if (fileMode || !run) return;
  for (const terminal of watchTerminalReceipts(run.state, castOwnership))
    host.post({ type: 'castReady', requestId: 0, terminal });
}

/** A fault in full, for the lab record: the page shows the player its own words. Enough to play to the same place. */
function account(error: unknown, s: WatchState | undefined): string {
  if (!s) return whyOf(error);
  const gone = Object.values(s.cast).filter((v) => v.status === 'dead' || v.status === 'left');
  return [
    whyOf(error),
    `scenario ${WATCH_SCENARIO_VERSION}, seed ${s.seed}, year ${s.year}, ${s.phase}, minute ${s.minute}`,
    `inputs ${run?.log.length ?? 0}, grain ${s.grain}, gone: ${gone.map((v) => `${v.id} ${v.status}`).join(', ') || 'nobody'}`,
  ].join(' | ');
}

/** Days of this run the lab has been told could not be lived as days are. */
let roughTold = 0;
function tellRough(): void {
  const rough = run?.state.roughDays ?? [];
  if (!run || rough.length <= roughTold) return;
  const days = rough.slice(roughTold);
  roughTold = rough.length;
  const causes = [...new Set(days.map((d) => d.why))].slice(0, 3).join(' ; ');
  const which = days
    .map((d) => `${d.day} ${d.how}`)
    .join(', ')
    .slice(0, 600);
  host.post({ type: 'recovered', message: account(`days got past: ${which} | ${causes}`, run.state) });
}

// villageAlbum returns the same object until its inputs change. Omit it before structured cloning.
let lastAlbum: Frame['album'] | undefined;
function frameUpdate(frame: Frame): FrameUpdate {
  if (frame.album !== lastAlbum) {
    lastAlbum = frame.album;
    return frame;
  }
  const { album: _unchanged, ...update } = frame;
  return update;
}

function postPassing(passing: Passing) {
  host.post({ type: 'passing', passing: { ...passing, frame: frameUpdate(passing.frame) } });
}

/** Posts the frame if something in it can have changed, or whatever happens when `force` is set. */
function flush(force: boolean): void {
  // While time passes that nobody plays, the page shows that instead (`showPassing`).
  if (!run || leaving) return;
  const s = run.state;
  const rate = clockRuns(s) ? pacer.paced(run) : 0;
  // Only what can change the frame: the minute, an input, the phase, the speed and the pace.
  // Reading takes several seconds within one sim minute. Refresh the countdown each real second too.
  const decisionSeconds =
    s.moment && rate > 0
      ? Math.ceil((Math.min(s.moment.until, nightEnd(s)) - s.minute - pacer.progress) / rate - 1e-9)
      : null;
  const key = `${s.minute}|${run.log.length}|${s.phase}|${pacer.speed}|${rate.toFixed(3)}|${pacer.slowed(run)}|${decisionSeconds}`;
  if (!force && key === lastKey) return;
  lastKey = key;
  sinceFrame = 0;
  tellRough();
  const frame = buildFrame(s, pacer.progress, pacer.slowed(run), isSeason(s) ? rate * DAY : rate);
  // Leave the remaining decision seconds visible at the rate they'll resume at.
  if (pacer.held) frame.rate = 0;
  deaths();
  host.post({ type: 'frame', frame: frameUpdate(frame), speed: pacer.speed, inputAck });
}

function begin(
  r: WatchRun,
  id: string,
  cursor: PageCursor = id === chronicleId ? pageCursor : { stamp: null },
): void {
  pageCursor = cursor;
  dropAhead();
  if (id !== chronicleId) {
    lastPage = null;
    duskPage = null;
    returns.clear();
  }
  run = r;
  roughTold = r.state.roughDays?.length ?? 0;
  stopped = false;
  Object.assign(clock, {
    ticks: 0,
    rawMs: 0,
    admittedMs: 0,
    cappedTicks: 0,
    maxRawMs: 0,
    heldTicks: 0,
    moment: null,
  });
  pacer.adopt(r);
  chronicleId = id;
  savedSeason = seasonMark(r.state);
  savedPhase = PAGE_PHASES.has(r.state.phase) ? `${r.state.phase}:${r.state.minute}` : '';
  savedMinute = r.state.minute;
  savedInputs = r.log.length;
  sinceSave = 0;
  lastKey = '';
  saving = true;
}

/**
 * The day after a dawn is begun while the dawn is read, in slices, so that the worker goes on answering taps, ticks and
 * saves. This is the longest slice before it looks at its messages. A single hour or day may take longer.
 */
const SLICE_MS = 40;
/** The dawn is left alone this long after it opens or is answered, so a run of taps does not restart the day. */
const DAWN_QUIET_MS = 600;
/** The weeks to the thaw are shown a few days at a time, each for at least this long, however fast they were lived. */
const STAGE_MS = 900;
/** Once the player has gone on, the winter is kept this often, so that leaving the page loses little of it. */
const WINTER_SAVE_MS = 5000;

/** The night is being begun, so a fault now belongs to the night though the page still says dusk. */
let beginning = false;
/** A page was asked for and is being opened: the run on the table waits, so a night does not go on unseen. */
let loading = false;

/** The day after the open dawn, lived on a branch of the run. `run` stays the dawn page until it is over. */
interface Ahead {
  from: WatchRun;
  inputs: number;
  branch: WatchRun;
  story: PassingStory;
  over: boolean;
  error: unknown;
}
let ahead: Ahead | null = null;
let aheadTimer: ReturnType<typeof setTimeout> | undefined;
/** The player has asked to go on, so the day is shown as it is lived and taken up when it is over. */
let leaving = false;
/** The stages of the winter already shown, and when the last one was. */
let stagesShown = 0;
let stageAt = 0;
let skipping = false;
let winterSavedAt = 0;

function dropAhead(): void {
  clearTimeout(aheadTimer);
  aheadTimer = undefined;
  ahead = null;
  leaving = false;
  stagesShown = 0;
  stageAt = 0;
  skipping = false;
}

/** Begins the day after this dawn, unless it is already begun for the same page. */
function startAhead(): void {
  if (!run || stopped || !canPass(run.state)) return;
  if (ahead?.from === run && ahead.inputs === run.log.length) return;
  const branch = run.branch();
  ahead = {
    from: run,
    inputs: run.log.length,
    branch,
    story: new PassingStory(branch.state),
    over: false,
    error: null,
  };
  branch.beginPassing();
  pump();
}

/** Plans the day after the open dawn once the page has been left alone for a moment. */
function planAhead(): void {
  if (leaving) return;
  if (ahead && (ahead.from !== run || ahead.inputs !== run?.log.length)) dropAhead();
  if (ahead || !run || !canPass(run.state)) return;
  clearTimeout(aheadTimer);
  aheadTimer = setTimeout(() => {
    try {
      startAhead();
    } catch {
      // The day is begun again, and the failure told, when the player asks to go on.
      ahead = null;
    }
  }, DAWN_QUIET_MS);
}

/** Shows how far the stretch has been lived. False while the player has still to be shown some of it. */
function showPassing(): boolean {
  if (!ahead || !leaving) return true;
  const { story, branch, over } = ahead;
  if (story.kind === 'day') {
    postPassing(story.view(branch.state));
    return true;
  }
  const stage = story.stages[stagesShown];
  // A farewell, or the menu, is being read: the winter waits for it.
  if (pacer.held && !skipping) return false;
  if (!skipping && stage && performance.now() - stageAt >= STAGE_MS) {
    stagesShown += 1;
    stageAt = performance.now();
    postPassing(stage);
  } else if (stagesShown === 0 && !stage) {
    stageAt = 0;
    postPassing(story.view(branch.state));
  }
  if (skipping) return true;
  return over && stagesShown >= story.stages.length && performance.now() - stageAt >= STAGE_MS;
}

/** The asked-for day is over (or failed): the branch becomes the run. */
function finishLeaving(): void {
  const a = ahead;
  if (!a || !leaving || !(a.over || a.error)) return;
  if (!a.error && !showPassing()) {
    pump();
    return;
  }
  dropAhead();
  inputAck = inputAsked;
  if (a.error) {
    recover(a.error, a.branch.state, 'time');
    return;
  }
  run = a.branch;
  pacer.follow(run);
  flush(true);
  maybeSave();
  // A lived day is worth keeping at once.
  if (behind()) save('auto');
}

let pumping = false;
function pump(): void {
  if (pumping) return;
  pumping = true;
  const waiting = ahead?.over ?? false;
  setTimeout(
    () => {
      pumping = false;
      if (!ahead) return;
      if (ahead.over) finishLeaving();
      else if (!ahead.error) workAhead(ahead, performance.now() + SLICE_MS);
      if (ahead && !ahead.over && !ahead.error) pump();
    },
    waiting ? 100 : 0,
  );
}

function workAhead(a: Ahead, until: number): void {
  try {
    do {
      a.over = a.branch.pass();
      a.story.tell(a.branch.state, a.branch.happened, a.over);
      if (
        leaving &&
        a.story.kind === 'winter' &&
        performance.now() - winterSavedAt > WINTER_SAVE_MS &&
        !a.over
      ) {
        if (a.branch.whole) {
          save('auto');
          winterSavedAt = performance.now();
        }
      }
    } while (!a.over && performance.now() < until);
  } catch (error) {
    a.error = error;
  }
  if (!leaving) return;
  if (a.over || a.error) finishLeaving();
  else showPassing();
}

/** Reads and checks a saved page. Null if it is gone or damaged; throws with a reason to tell. */
async function openPage(id: string): Promise<{ snap: Snapshot; next: WatchRun; cursor: PageCursor } | null> {
  const page = (await listPages()).find((p) => p.id === id);
  if (page?.old) throw new Error(WATCH_OLD_SAVE);
  const cursor: PageCursor = { stamp: null };
  const snap = await loadPage(id, cursor);
  if (!snap) return null;
  if (page?.kind === 'season' && !canRestoreSeason(page, snap)) return null;
  // A page kept before its people were chosen owns none of them.
  if (!snap.castAuthority)
    Object.assign(snap, {
      castAuthority: localCastAuthority(),
      castOwnership: {},
      castLocalOnly: true,
      castSkipped: [],
    });
  await validateCastRecord(
    'watch',
    snap as unknown as Record<string, unknown>,
    snap.fileOrigin ? { provenanceOnly: true } : {},
  );
  const next = WatchRun.resume(snap);
  // A page of the wrong shape fails here, before it replaces the running game, not on the next tick.
  buildFrame(next.state, 0, false);
  return { snap, next, cursor };
}

const NIGHT_AGAIN =
  'Something went wrong during the night, so you are back at dusk. Your choices are as you left them.';
const NIGHT_PASSED =
  'This night went wrong each time it was begun, so it was passed over. Nothing was lost in it.';
const PAGE_AGAIN = 'Something went wrong, so the village is back where it stood a moment ago.';

/**
 * The way on after a fault in a part the player was in: back to dusk if it was a night, or else to the last page kept.
 * A night that fails every time is passed over. The player gets one plain line and the lab the error in full. The game
 * stops only when there is no page to go back to, or when time that passes by itself fails from the same page each time.
 * `chosen` is set for an input that failed outside the night: the player can choose something else.
 */
function recover(error: unknown, failed: WatchState | undefined, at: 'night' | 'chosen' | 'time'): void {
  const message = account(error, failed);
  stopped = true;
  inputAck = inputAsked;
  const night = at === 'night';
  const back = night ? (duskPage?.night === failed?.nightStart ? duskPage?.text : undefined) : lastPage;
  const mark = `${chronicleId}:${night ? `night:${failed?.nightStart}` : `${failed?.phase}:${failed?.minute}`}`;
  const times = (returns.get(mark) ?? 0) + 1;
  returns.set(mark, times);
  try {
    if (!back || (at === 'time' && times > MOST_RETURNS)) throw error;
    const next = WatchRun.resume(JSON.parse(back) as Snapshot);
    const passed = night && times > MOST_RETURNS;
    if (passed && !next.input({ k: 'unkept-night' })) throw error;
    begin(next, chronicleId);
    host.post({ type: 'recovered', message });
    host.post({ type: 'returned', text: passed ? NIGHT_PASSED : night ? NIGHT_AGAIN : PAGE_AGAIN });
    flush(true);
    save('auto');
    goOnPassing();
  } catch {
    stopped = true;
    host.post({ type: 'error', message });
  }
}

/** A page kept on the way to the thaw goes on from there. Nothing is asked of the player again. */
function goOnPassing(): void {
  if (!run?.passes) {
    planAhead();
    return;
  }
  ahead = {
    from: run,
    inputs: run.log.length,
    branch: run,
    story: new PassingStory(run.state, run.passingFrom),
    over: false,
    error: null,
  };
  leaving = true;
  winterSavedAt = performance.now();
  showPassing();
  pump();
}

const host = hostWorker<MainToWorker, WorkerReply>((msg, host) => {
  if (msg.type === 'cancelFileLoad') {
    if (!fileMode) throw new Error('File cancellation requires a file session.');
    loadOperation++;
    return;
  }
  if (msg.type === 'fileSession') {
    if (run) throw new Error('Session mode must be selected before a game.');
    fileMode = true;
    // A native context chosen before the session must not outlive it: files are local and nonowning.
    castAuthority = localCastAuthority();
    castOwnership = {};
    castLocalOnly = true;
    castSkipped = [];
    return;
  }
  if (
    fileMode &&
    ['init', 'load', 'shelf', 'castOwnership', 'castPreflight', 'castCheckpoint'].includes(msg.type)
  )
    throw new Error('Native chronicles and continuity are unavailable in a file session.');
  if (msg.type === 'castOwnership') {
    castOwnership = structuredClone(msg.heads);
    castAuthority = structuredClone(msg.authority);
    castLocalOnly = msg.localOnly ?? false;
    castSkipped = structuredClone(msg.skipped ?? []);
    deaths();
    if (run && run.state.phase !== 'goal') save('auto');
    return;
  }
  if (msg.type === 'loadFile') {
    if (!fileMode) throw new Error('Open a file session first.');
    const operation = ++loadOperation;
    void (async () => {
      // A file from an earlier version may carry a whole saved page. Only the seed, the log and the summary are read.
      const { snapshot: _page, ...raw } = (await checkGameFile(msg.text)) as unknown as PlaytestExport & {
        snapshot?: unknown;
        fileOrigin?: true;
      };
      if (
        raw.game !== 'the-night-watch' ||
        !Number.isSafeInteger(raw.seed) ||
        !Number.isSafeInteger(raw.endMinute) ||
        !Array.isArray(raw.inputs) ||
        !raw.end
      )
        throw new Error('A complete current Watch native file is required.');
      if (raw.framework !== FRAMEWORK_PACKAGE_VERSION) throw new Error(WATCH_OLD_SAVE);
      const next = WatchRun.rebuilt(
        { seed: raw.seed, log: raw.inputs, ...(raw.fileOrigin ? { fileOrigin: true } : {}) },
        replay(raw),
      );
      if (stableStringify(next.export().end) !== stableStringify(raw.end))
        throw new Error('The Watch native file does not replay to its own summary. Keep the original file.');
      buildFrame(next.state, 0, false);
      const source = await importedFileRecord(raw as unknown as Record<string, unknown>, msg.text);
      if (operation !== loadOperation) return;
      fileImport = source;
      imported = structuredClone(raw) as unknown as Record<string, unknown>;
      castAuthority = localCastAuthority();
      castOwnership = {};
      castLocalOnly = true;
      castSkipped = [];
      host.gen = msg.gen;
      begin(next, '');
      host.post({ type: 'fileLoaded', ok: true, seed: next.seed });
      // Re-enter only the frame branch, after the accepted generation is installed.
      flush(true);
    })().catch((error) => {
      if (operation === loadOperation)
        host.post({ type: 'fileLoaded', ok: false, error: String(error) }, msg.gen);
    });
    return;
  }
  if (msg.type === 'castPreflight' || msg.type === 'castCheckpoint') {
    try {
      if (msg.type === 'castPreflight') {
        prepareWatchCast(msg.seed, msg.chapter);
        host.post({
          type: 'castReady',
          requestId: msg.requestId,
          initials: Object.fromEntries(
            chapterPeople(msg.chapter).map((p) => [p.input.parent.castId, requireValue(p.initial)]),
          ),
        });
        return;
      }
      if (msg.type === 'castCheckpoint' && run?.state.phase === 'goal')
        throw new Error('Begin and play this chapter before saving a person.');
      const role = msg.type === 'castCheckpoint' ? castRole('watch', msg.castId) : undefined;
      const person =
        role === 'kian' && run?.state.refugeDeparture
          ? run.state.refugeDeparture.person
          : role
            ? run?.state.community.people.find((p) => p.id === role)
            : undefined;
      if (msg.type === 'castCheckpoint' && !person) throw new Error('This person has not arrived.');
      if (person && !person.body.alive && role) {
        host.post({
          type: 'castReady',
          requestId: msg.requestId,
          terminal: {
            castId: msg.type === 'castCheckpoint' ? msg.castId : '',
            at: requireValue(run).state.minute,
          },
        });
        return;
      }
      if (person) {
        const gen = host.gen;
        const state = requireValue(run).state;
        const obligations = [
          ...(state.phase === 'night' || state.phase === 'dusk' ? ['the current watch'] : []),
          ...(role === 'kian' && !state.refugeDeparture ? ['preparations for a visit with Ada'] : []),
        ];
        const transfer = captureWatchPerson(state, msg.castId, obligations);
        host.post({ type: 'castReady', requestId: msg.requestId, transfer }, gen);
      }
    } catch (e) {
      host.post({ type: 'castReady', requestId: msg.requestId, error: String(e) });
    }
    return;
  }
  switch (msg.type) {
    case 'init':
      loadOperation++;
      loading = false;
      dropAhead();
      lastKey = '';
      if (msg.scenarioVersion !== WATCH_SCENARIO_VERSION) {
        host.gen = msg.gen;
        run = null;
        host.post({
          type: 'error',
          message: WATCH_OLD_SAVE,
        });
        return;
      }
      if (run && behind()) save('auto');
      castAuthority = undefined;
      castOwnership = {};
      castLocalOnly = false;
      castSkipped = [];
      host.gen = msg.gen;
      begin(new WatchRun(msg.seed, undefined, msg.castChapter), newChronicleId());
      if (msg.startAtDusk) run?.input({ k: 'start' });
      flush(true);
      postShelf();
      return;
    case 'tick': {
      if (!run || stopped || loading) return;
      if (isSeason(run.state) && msg.sentAt !== undefined && msg.sentAt < seasonDayEnded) return;
      const dt = Math.min(MAX_TICK_MS, Math.max(0, msg.dtMs));
      const raw = Math.max(0, msg.dtMs);
      clock.ticks += 1;
      clock.rawMs += raw;
      clock.admittedMs += dt;
      if (raw > MAX_TICK_MS) clock.cappedTicks += 1;
      clock.maxRawMs = Math.max(clock.maxRawMs, raw);
      if (pacer.held) clock.heldTicks += 1;
      const open = run.state.moment;
      if (!open) clock.moment = null;
      else {
        if (clock.moment?.id !== open.id) clock.moment = { id: open.id, ticks: 0, rawMs: 0, admittedMs: 0 };
        clock.moment.ticks += 1;
        clock.moment.rawMs += raw;
        clock.moment.admittedMs += dt;
      }
      sinceFrame += dt;
      sinceSave += dt;
      const stepped = pacer.tick(run, dt);
      if (stepped && isSeason(run.state)) {
        seasonDayEnded = Date.now();
        sinceSave = Math.max(sinceSave, seasonDayEnded - savedAt);
      }
      if (sinceFrame >= FRAME_MS) flush(false);
      maybeSave();
      if (run.state.phase === 'dawn' && !ahead && aheadTimer === undefined) planAhead();
      return;
    }
    case 'input': {
      if (msg.requestId !== undefined) inputAsked = msg.requestId;
      if (stopped || leaving || loading) return;
      if (run && msg.input.k === 'toDusk' && canPass(run.state)) {
        clearTimeout(aheadTimer);
        startAhead();
        leaving = true;
        winterSavedAt = performance.now();
        showPassing();
        finishLeaving();
        return;
      }
      // The choices made at dusk are kept before the night they are for.
      if (msg.input.k === 'begin' && run?.state.phase === 'dusk') save('auto');
      beginning = msg.input.k === 'begin';
      // Acknowledge a tap that raced Pause without applying or logging it.
      const blocked = pacer.held && run?.state.phase === 'night' && msg.input.k !== 'winter';
      const applied = !blocked && (run?.input(msg.input) ?? false);
      beginning = false;
      if (run && applied) pacer.follow(run);
      inputAck = inputAsked;
      // Report the accepted state before the page is packed.
      flush(true);
      if (applied) maybeSave();
      planAhead();
      return;
    }
    case 'speed':
      pacer.speed = msg.speed;
      flush(true);
      return;
    case 'hold':
      pacer.held = msg.on;
      // Opening the chronicle writes the running page, so the shelf shows where the Keeper stands.
      if (msg.on && behind()) save('auto');
      flush(true);
      return;
    case 'save':
      if (behind()) save('auto');
      return;
    case 'telemetry':
      if (run)
        host.post({
          type: 'telemetry',
          requestId: msg.requestId,
          run: recordFile(run, labRecord(run.export()), fileImport),
          logs: run.state.chronicle,
        });
      return;
    case 'export':
      if (run)
        host.post({
          type: 'exported',
          requestId: msg.requestId,
          data: {
            ...recordFile(
              run,
              fileMode
                ? {
                    ...imported,
                    ...run.export(),
                    build: typeof imported.build === 'string' ? imported.build : 'dev',
                    // The file session's own local, nonowning scope replaces whatever the incoming file carried.
                    castAuthority,
                    castOwnership,
                    castLocalOnly,
                    castSkipped,
                  }
                : run.export(),
              fileImport,
            ),
            clock: structuredClone(clock),
          },
        });
      return;
    case 'shelf':
      postShelf();
      return;
    case 'skipPassing':
      skipping = true;
      finishLeaving();
      return;
    case 'ping':
      host.post({ type: 'pong' });
      return;
    case 'load': {
      const operation = ++loadOperation;
      loading = true;
      const { gen, id } = msg;
      // Keep where this chronicle stands before opening another.
      if (run && behind()) save('auto');
      const refuse = (error?: string) => {
        if (operation !== loadOperation) return;
        loading = false;
        host.post({ type: 'loaded', ok: false, id, ...(error ? { error } : {}) }, gen);
        // The run on the table goes on, and whatever was tapped meanwhile was not taken.
        inputAck = inputAsked;
        // The page may have ignored an album update while waiting for this load.
        lastAlbum = undefined;
        if (run) flush(true);
      };
      void (async () => {
        const opened = await openPage(id);
        // The dusk before a night in play is the way back if that night fails.
        const night = opened?.next.state.phase === 'night' ? opened.next.state.nightStart : null;
        const kept = night === null ? null : await openPage(`${id.split(':')[0]}:night`).catch(() => null);
        if (operation !== loadOperation) return;
        if (!opened) return refuse();
        const dusk = kept?.next.state.nightStart === night ? kept : null;
        // A night that the last worker did not live through is begun again from its dusk.
        const { snap, next } = (msg.lost?.night && dusk) || opened;
        const again = !!msg.lost?.night && next.state.phase === 'dusk';
        const passed = again && (msg.lost?.times ?? 0) > MOST_RETURNS && next.input({ k: 'unkept-night' });
        loading = false;
        host.gen = gen;
        // A closed volume taken up again is a new chronicle; a running page continues its own.
        const fork = id.includes(':vol:');
        begin(
          next,
          fork ? newChronicleId() : (id.split(':')[0] ?? id),
          fork ? { stamp: null } : opened.cursor,
        );
        castAuthority = snap.fileOrigin ? localCastAuthority() : structuredClone(snap.castAuthority);
        castOwnership = snap.fileOrigin ? {} : structuredClone(snap.castOwnership ?? {});
        castLocalOnly = snap.fileOrigin ? true : (snap.castLocalOnly ?? false);
        castSkipped = snap.fileOrigin ? [] : structuredClone(snap.castSkipped ?? []);
        // Taken up again, or opened from a backup: this is the running page now, and the way back from a fault.
        save('auto');
        if (dusk && night !== null) duskPage = { night, text: JSON.stringify(dusk.snap) };
        host.post({ type: 'loaded', ok: true, id, seed: next.seed });
        if (msg.lost)
          host.post({ type: 'returned', text: passed ? NIGHT_PASSED : again ? NIGHT_AGAIN : PAGE_AGAIN });
        host.post({
          type: 'castReady',
          requestId: 0,
          ...(snap.fileOrigin ? { fileOrigin: true as const } : {}),
          ownership: castOwnership,
          authority: castAuthority,
          localOnly: castLocalOnly,
          skipped: castSkipped,
        });
        flush(true);
        postShelf();
        goOnPassing();
      })().catch((error) => refuse(error instanceof Error ? error.message : String(error)));
      return;
    }
  }
});

/** A fault while the village is being played is gone back from. Any other is told as it is. */
host.failed = (type, error) => {
  if (!type || !['tick', 'input', 'speed', 'hold'].includes(type)) return undefined;
  const s = run?.state;
  const night = s?.phase === 'night' || (s?.phase === 'dusk' && beginning);
  beginning = false;
  recover(error, s, night ? 'night' : type === 'input' ? 'chosen' : 'time');
  return false;
};

function postShelf(): void {
  if (fileMode) return;
  const gen = host.gen;
  void listPages().then(async (pages) => {
    const checked = await Promise.all(
      pages
        .filter((page) => page.kind !== 'night' && !page.old)
        .map(async (page) => {
          const { castRecovery: _discard, ...info } = page;
          return page.kind === 'season' && canRestoreSeason(page, await loadPage(page.id))
            ? { ...info, castRecovery: true as const }
            : info;
        }),
    );
    host.post(
      {
        type: 'shelf',
        pages: checked,
        saving,
        current: chronicleId,
        ...((await hasOldChronicle()) ? { old: true as const } : {}),
      },
      gen,
    );
  });
}
