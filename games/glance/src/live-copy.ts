/**
 * The game's own copies of the live run, so that Resume and the practice night do not live every earlier night
 * again. A replay of a late save took more than a minute.
 *
 * A copy is never trusted alone. It counts only when the saved inputs begin with the copy's inputs, and the run it
 * leads to must equal the saved state. When a copy is missing, stale or refused, the caller replays the whole run.
 * Only the worker that owns the live run writes copies, and files never use them. A copy goes to IndexedDB and
 * nowhere else: not to the page, so not into a save, a download, feedback or a lab upload.
 */

import { exportRunCopy, type RunCopy, restoreRunCopy } from '@adam0white/human-framework';
import { canonicalPersona } from '@adam0white/lab-client';
import { carryOn, type Export, GAME_VERSION, type GameState, type Input } from './sim/dam.ts';
import { reviveWatch, type WatchArchive, watch } from './sim/hf4.ts';
import { exportCurrent } from './sim/run.ts';

export type LiveCopy = {
  run: Export;
  at: number;
  authors: ReturnType<typeof watch>['authors'];
  copy: RunCopy;
};

export function copyRun(s: GameState): LiveCopy {
  const c = watch(s.people[0]!);
  return {
    run: structuredClone(exportCurrent(s)),
    at: c.at,
    authors: structuredClone(c.authors),
    // Only what the run needs to go on: the whole past would be many times larger late in the watch.
    copy: exportRunCopy(c.run, { recent: true }),
  };
}

const begins = (inputs: readonly Input[], start: readonly Input[]) =>
  JSON.stringify(inputs.slice(0, start.length)) === JSON.stringify(start);

/** The live run a copy was taken from, or null when the copy cannot be used. */
export function openCopy(c: LiveCopy): GameState | null {
  if (c.run.game !== GAME_VERSION) return null;
  const restored = restoreRunCopy(c.copy);
  if (!restored.ok) return null;
  const { hf, ...host } = structuredClone(c.run.state) as GameState & { hf: WatchArchive };
  return { ...host, people: reviveWatch(restored.value, c.at, c.authors, hf).people };
}

/** Goes on from a copy to the saved moment. Null when the copy belongs to another run or leads elsewhere. */
export function resumeFrom(c: LiveCopy, saved: Export): GameState | null {
  try {
    if (
      c.run.game !== saved.game ||
      c.run.seed !== saved.seed ||
      c.run.state.minute > saved.state.minute ||
      c.run.state.applied > saved.state.applied ||
      !begins(saved.inputs, c.run.inputs) ||
      canonicalPersona([c.run.state.rules ?? null, c.run.state.chapter ?? null]) !==
        canonicalPersona([saved.state.rules ?? null, saved.state.chapter ?? null])
    )
      return null;
    const s = openCopy(c);
    if (!s) return null;
    carryOn(s, saved.inputs.slice(c.run.inputs.length), saved.state.minute, saved.state.applied);
    return canonicalPersona(exportCurrent(s).state) === canonicalPersona(saved.state) ? s : null;
  } catch {
    return null;
  }
}

/** Reads a copy only when it is needed: late in the watch each one is several million characters. */
export type CopySource = () => Promise<LiveCopy | undefined>;

type Slot = 'latest' | 'opening';
const STORE = 'copies';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('glance-copy-1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Copy database is blocked.'));
  });
}

/** A browser that cannot keep a copy still plays. Its next Resume replays the run. */
export async function keepCopy(slot: Slot, copy: LiveCopy): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await open();
    db.transaction(STORE, 'readwrite').objectStore(STORE).put(copy, slot);
    db.close();
  } catch {
    /* Nothing is lost: the save itself holds the run. */
  }
}

export async function readCopy(slot: Slot): Promise<LiveCopy | undefined> {
  if (typeof indexedDB === 'undefined') return undefined;
  try {
    const db = await open();
    try {
      return await new Promise((resolve) => {
        const request = db.transaction(STORE).objectStore(STORE).get(slot);
        request.onsuccess = () => resolve(request.result as LiveCopy | undefined);
        request.onerror = () => resolve(undefined);
      });
    } finally {
      db.close();
    }
  } catch {
    return undefined;
  }
}
