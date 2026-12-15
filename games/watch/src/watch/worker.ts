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
import { type MainToWorker, WATCH_SCENARIO_VERSION, type WorkerReply } from './protocol.ts';
import { canRestoreSeason } from './season-recovery.ts';
import { actorRuntime } from './sim/actor.ts';
import { captureWatchPerson } from './sim/cast.ts';
import { DAY } from './sim/config.ts';
import { WATCH_OLD_SAVE } from './sim/hf4.ts';
import { dayOfYear, seasonOfDay } from './sim/life.ts';
import { canPass, clockRuns, nightEnd } from './sim/night.ts';
import { Pacer } from './sim/pace.ts';
import { PassingStory } from './sim/passing.ts';
import { prepareWatchCast, watchTerminalReceipts } from './sim/people.ts';
import { whyOf } from './sim/rough-day.ts';
import { PageOpening, type PlaytestExport, replay, type Snapshot, WatchRun } from './sim/run.ts';
import { isSeason } from './sim/season.ts';
import type { WatchState } from './sim/state.ts';
import { buildFrame, type Frame, ordinal, pageFrame } from './sim/view.ts';
import { roman } from './sim/volume.ts';
import { listPages, loadPage, loadSaved, type PageInfo, savePage } from './store.ts';
import { digest, ViewCache } from './view-cache.ts';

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
let castSources: Record<string, unknown> = {};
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
let savedSeason = '';
let savedPhase = '';
let savedMinute = -1;
let savedInputs = -1;
let sinceSave = 0;
let saving = true;

/**
 * Beside each saved page, a copy of what it shows (`view-cache.ts`), to read while the page is rebuilt. The people
 * themselves cannot be kept this way: the framework gives a live run back only by living it again. A deployed
 * worker's address carries a hash of its code, so a view is never read by another build.
 */
const views = new ViewCache('night-watch-views', [
  FRAMEWORK_PACKAGE_VERSION,
  typeof location === 'undefined' ? 'dev' : location.pathname,
]);

/** What the page shows, as JSON. The scenario goes with it, though the saved text already names it. */
function viewOf(s: WatchState): string {
  return JSON.stringify({ scenario: WATCH_SCENARIO_VERSION, frame: pageFrame(s) });
}

/** Keeps the view of a page whose text was just saved. A failure changes nothing for the save or the player. */
async function keepView(id: string, text: string, view: string | null, closed = false): Promise<void> {
  if (view !== null) await views.write(id, await digest(text), view);
  if (closed) await views.keepOnly((await listPages()).map((p) => p.id));
}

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

function save(kind: PageInfo['kind']): void {
  if (fileMode || stopped || !run || !saving || run.state.phase === 'goal') return;
  const s = run.state;
  const id =
    kind === 'auto'
      ? `${chronicleId}:auto`
      : kind === 'volume'
        ? `${chronicleId}:vol:${s.volume.n}`
        : `${chronicleId}:${s.year}:${seasonOfDay(dayOfYear(s))}`;
  const info: PageInfo = {
    id,
    chronicle: chronicleId,
    kind,
    seed: run.seed,
    year: s.year,
    when: whenWords(s),
    savedAt: Date.now(),
    scenario: WATCH_SCENARIO_VERSION,
    ...(kind === 'volume'
      ? { volume: { numeral: roman(s.volume.n), title: s.volume.title, end: s.volume.end ?? null } }
      : {}),
  };
  if (kind === 'auto') {
    savedMinute = s.minute;
    savedInputs = run.log.length;
    sinceSave = 0;
  }
  const text = run.snapshotText({
    castOwnership,
    castLocalOnly,
    castSkipped,
    castAuthority,
    castSources,
  });
  let view: string | null = null;
  try {
    // A season backup is opened only to recover, so it keeps none.
    if (kind !== 'season') view = viewOf(s);
  } catch {
    // The page is saved either way.
  }
  const gen = host.gen;
  // This goes to the lab, which takes a limited number of bytes a day. The page itself is megabytes and never goes.
  const marker = {
    scenario: WATCH_SCENARIO_VERSION,
    seed: run.seed,
    phase: s.phase,
    minute: s.minute,
    inputs: run.log.length,
  };
  void savePage(info, text).then((ok) => {
    if (!ok) {
      saving = false;
      postShelf();
      return;
    }
    host.post({ type: 'saved', value: marker }, gen);
    void keepView(id, text, view, kind !== 'auto');
  });
}

/** Whether the running page is behind the run. */
function behind(): boolean {
  return run !== null && (run.state.minute !== savedMinute || run.log.length !== savedInputs);
}

/** Saves the pages that are due: a season backup, a closed volume, and the running page (see the file comment). */
function maybeSave(): void {
  if (fileMode || !run) return;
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

/** Posts the frame if something in it can have changed, or whatever happens when `force` is set. */
function flush(force: boolean): void {
  if (!run) return;
  const s = run.state;
  const rate = pacer.held || !clockRuns(s) ? 0 : pacer.paced(run);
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
  deaths();
  host.post({ type: 'frame', frame, speed: pacer.speed, inputAck });
}

function begin(r: WatchRun, id: string): void {
  dropAhead();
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
 * Long work, in slices, so that the worker goes on answering taps, ticks and saves: the rebuilding of a saved page
 * (begun from the title page before anyone asks for it) and the day after a dawn (begun while the dawn is read).
 */
/** The longest slice before the worker looks at its messages. A single hour or day may take longer. */
const SLICE_MS = 40;
/** The dawn is left alone this long after it opens or is answered, so a run of taps does not restart the day. */
const DAWN_QUIET_MS = 600;

interface Opening {
  id: string;
  /** When the page was written: an older preparation is not the page any more. */
  savedAt: number;
  snap: Snapshot;
  /** The digest of the saved text, and what the page showed when it was saved, if that is still known. */
  save: string | null;
  view: string | null;
  /** The view was not what the rebuilt page shows. */
  corrected: boolean;
  work: PageOpening;
  run: WatchRun | null;
  error: string | null;
  told: number;
  /** Set once someone asked to open it. */
  done: ((run: WatchRun | null, error: string | null) => void) | null;
}
let opening: Opening | null = null;
/** A page was asked for and is being opened: the run on the table waits, so a night does not go on unseen. */
let loading = false;
/** The page last refused, as `id@savedAt`: the title does not prepare it again. */
let refusedPage = '';
/** Only the latest preparation asked for may begin once its page has been read. */
let preparation = 0;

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

function dropAhead(): void {
  clearTimeout(aheadTimer);
  aheadTimer = undefined;
  ahead = null;
  leaving = false;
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

function showPassing(): void {
  if (ahead && leaving) host.post({ type: 'passing', passing: ahead.story.view(ahead.branch.state) });
}

/** The asked-for day is over (or failed): the branch becomes the run. */
function finishLeaving(): void {
  const a = ahead;
  if (!a || !leaving || !(a.over || a.error)) return;
  dropAhead();
  inputAck = inputAsked;
  if (a.error) {
    stopped = true;
    host.post({ type: 'error', message: account(a.error, a.branch.state) });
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
  setTimeout(() => {
    pumping = false;
    const until = performance.now() + SLICE_MS;
    if (opening && !opening.run && opening.error === null) workOpening(opening, until);
    else if (ahead && !ahead.over && !ahead.error) workAhead(ahead, until);
    if ((opening && !opening.run && opening.error === null) || (ahead && !ahead.over && !ahead.error)) pump();
  }, 0);
}

function workAhead(a: Ahead, until: number): void {
  try {
    do {
      a.over = a.branch.pass();
      if (!a.over) a.story.tell(a.branch.state, a.branch.happened);
    } while (!a.over && performance.now() < until);
  } catch (error) {
    a.error = error;
  }
  if (!leaving) return;
  if (a.over || a.error) finishLeaving();
  else showPassing();
}

function workOpening(o: Opening, until: number): void {
  try {
    o.run = o.work.work(() => performance.now() >= until);
    // A page that parses but has the wrong shape fails here, before it replaces the running game
    // (security review H2, S4), not on the next tick.
    if (o.run) {
      const view = viewOf(o.run.state);
      o.corrected = o.view !== null && o.view !== view;
      if (o.view !== view) void views.write(o.id, o.save, view);
    }
  } catch (error) {
    o.run = null;
    o.error = error instanceof Error ? error.message : String(error);
  }
  const percent = Math.floor(o.work.progress * 100);
  if (percent !== o.told) {
    o.told = percent;
    host.post({ type: 'opening', id: o.id, progress: o.run ? 1 : Math.min(0.99, o.work.progress) });
  }
  settleOpening(o);
}

/** Hands a finished opening to whoever asked for it. A preparation is used once, whether it worked or not. */
function settleOpening(o: Opening): void {
  if (!o.done || (!o.run && o.error === null)) return;
  if (opening === o) opening = null;
  o.done(o.run, o.error);
}

/** Reads and checks a saved page, ready to be rebuilt. Null if it is gone or unreadable; throws with a reason to tell. */
async function readOpening(id: string): Promise<Opening | null> {
  const page = (await listPages()).find((p) => p.id === id);
  const saved = await loadSaved(id);
  if (!saved) return null;
  const { snap, text } = saved;
  if (!id.endsWith(':auto') && !id.includes(':vol:') && (!page || !canRestoreSeason(page, snap))) return null;
  // A page written before characters carried authority is an older save: refuse it plainly.
  if (!snap.fileOrigin && snap.castAuthority === undefined) throw new Error(WATCH_OLD_SAVE);
  await validateCastRecord(
    'watch',
    snap as unknown as Record<string, unknown>,
    snap.fileOrigin ? { provenanceOnly: true } : {},
  );
  const work = new PageOpening(snap);
  const save = await digest(text);
  return {
    id,
    savedAt: page?.savedAt ?? 0,
    snap,
    save,
    view: await views.read(id, save),
    corrected: false,
    work,
    run: null,
    error: null,
    told: -1,
    done: null,
  };
}

/** The kept view as a frame, if it is of this page's rules and moment. */
function readView(view: string, snap: Snapshot): Frame | null {
  const { scenario, frame } = JSON.parse(view) as { scenario: number; frame: Frame };
  return scenario === snap.scenario && frame.minute === snap.state.minute ? frame : null;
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
    castSources = {};
    castOwnership = {};
    castLocalOnly = true;
    castSkipped = [];
    return;
  }
  if (
    fileMode &&
    ['init', 'load', 'prepare', 'shelf', 'castOwnership', 'castPreflight', 'castCheckpoint'].includes(
      msg.type,
    )
  )
    throw new Error('Native chronicles and continuity are unavailable in a file session.');
  if (msg.type === 'castOwnership') {
    castOwnership = structuredClone(msg.heads);
    castAuthority = structuredClone(msg.authority);
    castSources = structuredClone(msg.sources ?? {});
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
      castSources = {};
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
        void captureWatchPerson(state, msg.castId, obligations)
          .then((transfer) =>
            host.post(
              {
                type: 'castReady',
                requestId: msg.requestId,
                transfer: {
                  ...transfer,
                  engine: actorRuntime(state).snapshot().archive.engine.package.split('@').at(-1),
                },
                sourceSnapshot: transfer.sourceSnapshot,
              },
              gen,
            ),
          )
          .catch((e) => host.post({ type: 'castReady', requestId: msg.requestId, error: String(e) }, gen));
      }
    } catch (e) {
      host.post({ type: 'castReady', requestId: msg.requestId, error: String(e) });
    }
    return;
  }
  switch (msg.type) {
    case 'init':
      loadOperation++;
      preparation++;
      opening = null;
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
      castSources = {};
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
      pacer.tick(run, dt);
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
        showPassing();
        finishLeaving();
        return;
      }
      const applied = run?.input(msg.input) ?? false;
      if (run && applied) pacer.follow(run);
      inputAck = inputAsked;
      // The title's preparation is for someone who means to go on, not for someone who began anew.
      if (applied && opening && !opening.done) opening = null;
      // Report the accepted state before preparing the chronicle's potentially large archive.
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
                    castSources,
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
    case 'prepare': {
      const id = msg.id;
      if (opening?.id === id || loading) return;
      const mine = ++preparation;
      void readOpening(id)
        .then((o) => {
          if (!o || mine !== preparation || run?.state.phase !== 'goal') return;
          if (refusedPage === `${o.id}@${o.savedAt}`) return;
          opening = o;
          pump();
        })
        .catch(() => {
          // Nothing is shown for a preparation nobody asked for. Opening the page reads it again and says why.
        });
      return;
    }
    case 'load': {
      const operation = ++loadOperation;
      preparation++;
      loading = true;
      const gen = msg.gen;
      const id = msg.id;
      // Keep where this chronicle stands before opening another.
      if (run && behind()) save('auto');
      const refuse = (error?: string) => {
        if (operation !== loadOperation) return;
        loading = false;
        host.post({ type: 'loaded', ok: false, id, ...(error ? { error } : {}) }, gen);
        // The run on the table goes on, and whatever was tapped meanwhile was not taken.
        inputAck = inputAsked;
        if (run) flush(true);
      };
      const install = (next: WatchRun, { snap, corrected }: Opening) => {
        if (operation !== loadOperation) return;
        loading = false;
        host.gen = gen;
        // A closed volume taken up again is a new chronicle; a running page continues its own.
        const fork = id.includes(':vol:');
        begin(next, fork ? newChronicleId() : (id.split(':')[0] ?? id));
        // Somebody is reading: the clock waits for `hold` off. It is set here because what the page sends during a load
        // does not arrive.
        if (shown && clockRuns(next.state)) pacer.held = true;
        castAuthority = snap.fileOrigin ? localCastAuthority() : structuredClone(snap.castAuthority);
        castSources = snap.fileOrigin ? {} : structuredClone(snap.castSources ?? {});
        castOwnership = snap.fileOrigin ? {} : structuredClone(snap.castOwnership ?? {});
        castLocalOnly = snap.fileOrigin ? true : (snap.castLocalOnly ?? false);
        castSkipped = snap.fileOrigin ? [] : structuredClone(snap.castSkipped ?? []);
        if (fork) save('auto');
        host.post({
          type: 'loaded',
          ok: true,
          id,
          seed: next.seed,
          ...(corrected && shown ? { corrected: true as const } : {}),
        });
        host.post({
          type: 'castReady',
          requestId: 0,
          ...(snap.fileOrigin ? { fileOrigin: true as const } : {}),
          ownership: castOwnership,
          authority: castAuthority,
          sources: castSources,
          localOnly: castLocalOnly,
          skipped: castSkipped,
        });
        flush(true);
        postShelf();
        planAhead();
      };
      let shown = false;
      const held = opening?.id === id ? opening : null;
      opening = null;
      void (async () => {
        // The title page's preparation, if the page is still the one it read.
        const still = held && (await listPages()).find((p) => p.id === id)?.savedAt === held.savedAt;
        const o = still ? held : await readOpening(id);
        if (operation !== loadOperation) return;
        if (!o) return refuse();
        opening = o;
        o.done = (next, error) => {
          if (next) return install(next, o);
          refusedPage = `${o.id}@${o.savedAt}`;
          refuse(error ?? undefined);
        };
        settleOpening(o);
        if (!opening) return;
        // What the page showed, to read meanwhile. The worker takes no input until the page itself is open.
        const reading = o.view === null ? null : readView(o.view, o.snap);
        if (reading) {
          shown = true;
          host.post({ type: 'reading', id, frame: reading }, gen);
        }
        pump();
      })().catch((error) => refuse(error instanceof Error ? error.message : String(error)));
      return;
    }
  }
});

host.failed = (type, error) => {
  if (!type || !['tick', 'input', 'speed', 'hold'].includes(type)) return undefined;
  stopped = true;
  return account(error, run?.state);
};

function postShelf(): void {
  if (fileMode) return;
  const gen = host.gen;
  void listPages().then(async (pages) => {
    const checked = await Promise.all(
      pages.map(async (page) => {
        const { castRecovery: _discard, ...info } = page;
        return page.kind === 'season' && canRestoreSeason(page, await loadPage(page.id))
          ? { ...info, castRecovery: true as const }
          : info;
      }),
    );
    host.post({ type: 'shelf', pages: checked, saving, current: chronicleId }, gen);
  });
}
