/**
 * Owns the worker: sends a tick every animation frame, keeps the latest frame in React state, and asks for the
 * playtest export. Replies from an earlier run (`gen`) are dropped.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { bindCastWorker, fileSession, postCastMessage } from '../../shared/cast-runtime.ts';
import { gameLabs } from '../../shared/lab.tsx';
import { fetchBuild } from '../../shared/playtest.ts';
import { requireValue } from '../../shared/require-value.ts';
import { startTickLoop } from '../../shared/tick-loop.ts';
import { trackWorkerRun } from '../../shared/worker-telemetry.ts';
import {
  type FrameUpdate,
  type MainToWorker,
  type PageInfo,
  WATCH_SCENARIO_VERSION,
  type WorkerToMain,
} from '../protocol.ts';
import { WATCH_OLD_SAVE } from '../sim/hf4.ts';
import type { Input } from '../sim/night.ts';
import { DECISION_RATE, RAMP_MS, type Speed } from '../sim/pace.ts';
import type { Passing } from '../sim/passing.ts';
import type { PlaytestExport } from '../sim/run.ts';
import type { Frame } from '../sim/view.ts';
import WatchWorker from '../worker.ts?worker';

export interface WatchActions {
  input(i: Input): void;
  loadFile(text: string): void;
  cancelFileLoad(): void;
  setSpeed(s: Speed): void;
  hold(on: boolean): void;
  /** A helper sheet uses the same reading pace as a pending night decision. */
  readingSlow?(on: boolean): void;
  exportRun(): Promise<PlaytestExport>;
  restart(seed: number, startAtDusk?: boolean): void;
  /** Ask the worker for the saved pages again (the shelf refreshes itself on start). */
  refreshShelf(): void;
  /** Open the thaw as soon as it is reached, without the winter being shown on the way. */
  skipPassing(): void;
  /** Open a chronicle's running page or take up a closed volume; resolves false if it could not be read (the current run goes on). */
  load(id: string): Promise<boolean>;
}

/** Phases where the clock runs and the speed control shows. */
export const RUNNING = new Set<Frame['phase']>(['dusk', 'night', 'spring', 'summer', 'autumn']);

export interface Watch {
  frame: Frame | null;
  /** Changes only when a replacement run is accepted, never for an ordinary frame or failed load. */
  runIdentity: number;
  /** Some dispatched input has not yet appeared in a worker frame. Not a simulation receipt. */
  inputPending: boolean;
  speed: Speed;
  error: string | null;
  seed: number;
  /** Saved pages, newest first ([] without storage). */
  shelf: PageInfo[];
  /** False once a save has failed (storage unavailable or full): the shelf will not grow. */
  saving: boolean;
  /** The chronicle being played, as the shelf names it. */
  current: string;
  /** This browser holds a village of an earlier version, which cannot be opened. */
  oldVillage?: boolean;
  /** The day, or the rest of the winter, being lived after a dawn the player has left. */
  passing?: Passing | null;
  /** One line for the player after a fault that was got past by going back. */
  returned?: string | null;
  clearReturned?: () => void;
  actions: WatchActions;
}

export function initialSeed(): number {
  try {
    const q = new URLSearchParams(window.location.search).get('seed');
    if (q && /^\d{1,9}$/.test(q)) return Number(q);
  } catch {
    // No URL access: fall through.
  }
  // F-1598: each fresh page draws its own village, so two new games do not open on the same nights. The seed is
  // in every export, so the run still replays; `?seed=` pins one.
  return Math.floor(Math.random() * 1e9);
}

/** How often the worker is asked whether it still answers, and how long its silence is borne. */
const PULSE_MS = 10_000;
const SILENT_MS = 120_000;
/** A night is passed over at the third loss in it (the worker's `lost`), so this many are got past. */
const MOST_LOSSES = 4;

export function useWatch(): Watch {
  const worker = useRef<Worker | null>(null);
  const reading = useRef(false);
  const loadedPace = useRef(false);
  const latest = useRef<{ speed: Speed; frame: Frame | null }>({ speed: 'watch', frame: null });
  const gen = useRef(0);
  const acceptedGen = useRef(0);
  const [runIdentity, setRunIdentity] = useState(0);
  const inputSeq = useRef(0);
  const [inputProgress, setInputProgress] = useState({ sent: 0, acknowledged: 0 });
  const [seed, setSeed] = useState(initialSeed);
  const seedRef = useRef(seed);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [speed, setSpeedState] = useState<Speed>('watch');
  const [error, setError] = useState<string | null>(null);
  const [shelf, setShelf] = useState<PageInfo[]>([]);
  const [saving, setSaving] = useState(true);
  const [current, setCurrent] = useState('');
  const [oldVillage, setOldVillage] = useState(false);
  const [passing, setPassing] = useState<Passing | null>(null);
  const [returned, setReturned] = useState<string | null>(null);
  const clearReturned = useCallback(() => setReturned(null), []);
  /** Counts the workers: a new one is started when one dies or stops answering, and opens what the last one kept. */
  const [workers, setWorkers] = useState(0);
  const reopen = useRef<string | null>(null);
  /** Where the last worker was lost, and how many were lost there one after another. */
  const losses = useRef({ where: '', count: 0 });
  const chronicle = useRef('');
  /** How far the time being passed had come. */
  const passed = useRef('');
  const loads = useRef(new Map<string, { prev: number; done: (ok: boolean) => void }>());
  const exports = useRef(new Map<number, (d: PlaytestExport) => void>());
  const exportSeq = useRef(0);
  const fileLoadSeq = useRef(0);
  const pendingFileGen = useRef(0);

  const send = useCallback(
    (msg: MainToWorker) =>
      worker.current &&
      postCastMessage(worker.current, 'watch', {
        ...msg,
        castRunGeneration: 'gen' in msg ? msg.gen : gen.current,
      }),
    [],
  );

  // Earlier versions kept the past of a person carried in here. It is no longer read.
  useEffect(() => {
    try {
      localStorage.removeItem('hf-cast-source:watch');
    } catch {
      // Blocked storage holds nothing to remove.
    }
  }, []);

  useEffect(() => {
    const w = new WatchWorker();
    let lost = false;
    let silent = 0;
    const stopCast = bindCastWorker(w, 'watch', gameLabs.watch);
    worker.current = w;
    let album: Frame['album'] | undefined;
    const completeFrame = (update: FrameUpdate): Frame => {
      album = update.album ?? requireValue(album);
      return { ...update, album };
    };
    const acceptRun = (generation: number) => {
      if (acceptedGen.current === generation) return;
      album = undefined;
      acceptedGen.current = generation;
      setRunIdentity(generation);
      // Inputs from the replaced run no longer constrain this run's UI deduplication.
      setInputProgress({ sent: inputSeq.current, acknowledged: inputSeq.current });
    };
    w.addEventListener('message', (e: MessageEvent<WorkerToMain>) => {
      const msg = e.data;
      silent = 0;
      if (msg.type === 'pong') return;
      if (msg.type === 'fileLoaded') {
        if (msg.gen !== pendingFileGen.current) return;
        if (!msg.ok) setError(msg.error ?? 'The file could not be loaded.');
        else {
          gen.current = msg.gen;
          acceptRun(msg.gen);
          setError(null);
          if (msg.seed !== undefined) {
            seedRef.current = msg.seed;
            setSeed(msg.seed);
          }
        }
        return;
      }
      if (msg.type === 'loaded') {
        // A page that will not open leaves the open chronicle (or the error screen) as it was; the caller says so.
        if (!msg.ok && msg.error?.includes(WATCH_OLD_SAVE)) setError(msg.error);
        const wait = loads.current.get(msg.id);
        loads.current.delete(msg.id);
        if (msg.ok) setPassing(null);
        if (!msg.ok && wait && gen.current === msg.gen) gen.current = wait.prev;
        if (msg.ok && wait && gen.current === msg.gen) acceptRun(msg.gen);
        if (msg.ok && msg.seed !== undefined) {
          loadedPace.current = true;
          seedRef.current = msg.seed;
          setSeed(msg.seed);
          setError(null);
        }
        wait?.done(msg.ok);
        return;
      }
      if (msg.gen !== gen.current) return;
      switch (msg.type) {
        case 'shelf':
          setShelf(msg.pages);
          setSaving(msg.saving);
          setCurrent(msg.current);
          setOldVillage(msg.old === true);
          chronicle.current = msg.current;
          return;
        case 'frame': {
          acceptRun(msg.gen);
          const next = completeFrame(msg.frame);
          if (msg.inputAck !== undefined) {
            const acknowledged = msg.inputAck;
            setInputProgress((before) => ({
              ...before,
              acknowledged: Math.max(before.acknowledged, acknowledged),
            }));
          }
          if (loadedPace.current) {
            loadedPace.current = false;
            const phase = msg.frame.phase;
            w.postMessage({
              type: 'speed',
              speed: phase === 'spring' || phase === 'summer' || phase === 'autumn' ? 'seasons' : 'watch',
            } satisfies MainToWorker);
          }
          if (msg.frame.phase === 'night' && latest.current.frame?.phase === 'dusk') setReturned(null);
          latest.current = { speed: msg.speed, frame: next };
          setFrame(next);
          passed.current = '';
          if (msg.frame.phase !== 'dawn') setPassing(null);
          setSpeedState(msg.speed);
          return;
        }
        case 'passing':
          passed.current = msg.passing.when;
          setPassing({ ...msg.passing, frame: completeFrame(msg.passing.frame) });
          return;
        case 'exported': {
          const done = exports.current.get(msg.requestId);
          exports.current.delete(msg.requestId);
          done?.(msg.data);
          return;
        }
        case 'returned':
          setReturned(msg.text);
          return;
        case 'error':
          setError(msg.message);
          return;
      }
    });
    // A worker that dies or stops answering throws nothing that it could get past by itself. Another takes its place and
    // opens the running page. One that never drew a page did not load at all, and only a reload can help.
    const place = () => {
      const { frame } = latest.current;
      return frame ? `${frame.year} ${frame.phase} ${frame.winter?.night} ${passed.current}` : '';
    };
    const lostHere = () => (losses.current.where === place() ? losses.current.count : 0);
    const replace = (why: string) => {
      if (lost) return;
      lost = true;
      const { frame } = latest.current;
      losses.current = { where: place(), count: lostHere() + 1 };
      if (fileSession || !frame || losses.current.count > MOST_LOSSES)
        return setError(`The simulation failed to load: ${why}`);
      gameLabs.watch.log?.('warn', `worker replaced: ${why}`);
      for (const [id, wait] of loads.current) {
        loads.current.delete(id);
        wait.done(false);
      }
      reopen.current = frame.phase === 'goal' ? null : `${chronicle.current}:auto`;
      setWorkers(workers + 1);
    };
    w.addEventListener('error', (e) => replace(e.message || 'worker error'));
    const pulse = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      silent += PULSE_MS;
      w.postMessage({ type: 'ping' } satisfies MainToWorker);
      // One day of the winter can take long on a slow phone, so each new worker is given more time than the last.
      if (silent > SILENT_MS * 2 ** lostHere()) replace(`no answer for ${Math.round(silent / 1000)} s`);
    }, PULSE_MS);
    gen.current += 1;
    if (fileSession) w.postMessage({ type: 'fileSession' } satisfies MainToWorker);
    else if (reopen.current) {
      const id = reopen.current;
      reopen.current = null;
      setPassing(null);
      loads.current.set(id, {
        prev: gen.current,
        done: (ok) => {
          if (!ok) setError('The simulation failed to load: the running page could not be opened');
        },
      });
      const lost = { times: losses.current.count, night: latest.current.frame?.phase === 'night' };
      postCastMessage(w, 'watch', { type: 'load', id, gen: gen.current, lost } satisfies MainToWorker);
    } else
      postCastMessage(w, 'watch', {
        type: 'init',
        castPreview: true,
        seed: seedRef.current,
        gen: gen.current,
        scenarioVersion: WATCH_SCENARIO_VERSION,
      } satisfies MainToWorker);
    const stopTelemetry = trackWorkerRun(w, gameLabs.watch, () => gen.current);
    let readingFactor = 1;
    const stop = startTickLoop((dtMs) => {
      const { frame } = latest.current;
      const target =
        reading.current && frame?.phase === 'night' && !frame.moment
          ? Math.min(1, DECISION_RATE / Math.max(DECISION_RATE, frame.rate))
          : 1;
      readingFactor = target < readingFactor ? target : Math.min(target, readingFactor + dtMs / RAMP_MS);
      w.postMessage({
        type: 'tick',
        dtMs: dtMs * readingFactor,
        sentAt: Date.now(),
      } satisfies MainToWorker);
    });
    // Write the running page when the tab is hidden or closed, so a reload loses next to nothing.
    const keep = () => {
      if (!fileSession && document.visibilityState === 'hidden')
        w.postMessage({ type: 'save' } satisfies MainToWorker);
    };
    const leave = () => !fileSession && w.postMessage({ type: 'save' } satisfies MainToWorker);
    document.addEventListener('visibilitychange', keep);
    window.addEventListener('pagehide', leave);
    return () => {
      document.removeEventListener('visibilitychange', keep);
      window.removeEventListener('pagehide', leave);
      clearInterval(pulse);
      stop();
      stopTelemetry();
      stopCast();
      w.terminate();
      worker.current = null;
    };
  }, [workers]);

  const actions = useMemo<WatchActions>(
    () => ({
      input: (input) => {
        const requestId = ++inputSeq.current;
        setInputProgress((before) => ({ ...before, sent: requestId }));
        send({ type: 'input', input, requestId });
      },
      cancelFileLoad: () => {
        if (!fileSession) throw new Error('File cancellation requires a file session.');
        setError(null);
        pendingFileGen.current = ++fileLoadSeq.current;
        send({ type: 'cancelFileLoad' });
      },
      loadFile: (text) => {
        if (!fileSession) throw new Error('Open a file session first.');
        fileLoadSeq.current = Math.max(fileLoadSeq.current, gen.current) + 1;
        pendingFileGen.current = fileLoadSeq.current;
        send({ type: 'loadFile', text, gen: pendingFileGen.current });
      },
      setSpeed: (s) => {
        setSpeedState(s);
        send({ type: 'speed', speed: s });
      },
      hold: (on) => send({ type: 'hold', on }),
      readingSlow: (on) => {
        reading.current = on;
      },
      // The page stamps the deployed commit (`/release.json`, as Games 1 and 2 do); the worker cannot know it.
      exportRun: async () => {
        const [data, build] = await Promise.all([
          new Promise<PlaytestExport>((resolve) => {
            exportSeq.current += 1;
            exports.current.set(exportSeq.current, resolve);
            send({ type: 'export', requestId: exportSeq.current });
          }),
          fileSession ? Promise.resolve('') : fetchBuild(),
        ]);
        return fileSession ? data : { ...data, build };
      },
      restart: (next, startAtDusk) => {
        if (fileSession) throw new Error('A file session cannot start a native chronicle.');
        gen.current += 1;
        seedRef.current = next;
        setSeed(next);
        setFrame(null);
        setError(null);
        setPassing(null);
        setReturned(null);
        send({
          type: 'init',
          seed: next,
          gen: gen.current,
          scenarioVersion: WATCH_SCENARIO_VERSION,
          ...(startAtDusk ? { startAtDusk: true } : {}),
        });
      },
      refreshShelf: () => {
        if (fileSession) throw new Error('No native shelf in a file session.');
        send({ type: 'shelf' });
      },
      skipPassing: () => send({ type: 'skipPassing' }),
      load: (id) =>
        new Promise<boolean>((resolve) => {
          if (fileSession) throw new Error('No native shelf in a file session.');
          const prev = gen.current;
          gen.current += 1;
          setReturned(null);
          loads.current.set(id, {
            prev,
            done: resolve,
          });
          send({ type: 'load', id, gen: gen.current });
        }),
    }),
    [send],
  );

  return {
    frame,
    runIdentity,
    inputPending: inputProgress.sent > inputProgress.acknowledged,
    speed,
    error,
    seed,
    shelf,
    saving,
    current,
    oldVillage,
    passing,
    returned,
    clearReturned,
    actions,
  };
}
