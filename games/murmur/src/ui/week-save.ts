/**
 * Dilan's saved week, kept in two parts. The log is small and written at once, so a reload never loses a choice. The
 * copy is her present state with the newest part of the past, packed into IndexedDB at the end of each day and when the page is left. Opening a week restores the copy and plays on whatever
 * the log holds beyond it, so nothing is played again from Monday.
 */
import { exportRunCopy, type RunCopy, restoreRunCopy } from '@adam0white/human-framework';
import { assertCastMetadata } from '../sim/cast-authority.ts';
import { isEdition } from '../sim/edition.ts';
import { newGame, playOn } from '../sim/game.ts';
import type { MurmurHf4 } from '../sim/hf4-game.ts';
import type { GameState, Input } from '../sim/types.ts';
import { journalCopy, journalWatch, type MomentRecord, resumeJournal } from './journal.ts';

export const WEEK_KEY = 'murmur-week-v1';
/** Where the weeks of earlier versions were kept. Their content is never read. */
export const OLD_WEEK_KEY = 'murmur-save-v1';
const FORMAT = 'murmur-week/1';
const DB = 'murmur-week';
const STORE = 'week';

export interface WeekLog {
  format: typeof FORMAT;
  /** One name for one week on this device. Its copy is stored under it. */
  id: string;
  version: string;
  seed: number;
  inputs: Input[];
  day: number;
  minute: number;
  phase: GameState['phase'];
  /** For the title page, which opens no copy: the open card, the last card answered, and the shelf. */
  card?: string;
  answered?: { moment: string; at: number };
  shelf: number;
  /** People came from another game, so the inputs alone cannot rebuild this week. */
  guests?: true;
  /** The week came from a file, and keeps that origin. */
  file?: true;
  /** Fraction of the next simulation minute already shown. It never changes her state. */
  clockFraction: number;
}

interface WeekCopy {
  /** Everything in the state except the run, which `run` holds. */
  host: Omit<GameState, 'hf'>;
  bridge: Omit<MurmurHf4, 'run'>;
  run: RunCopy;
  journal: MomentRecord[];
}

export function weekLog(s: GameState, id: string, clockFraction: number): WeekLog {
  return {
    format: FORMAT,
    id,
    version: s.version,
    seed: s.seed,
    inputs: s.inputs,
    day: s.day,
    minute: s.minute,
    phase: s.phase,
    ...(s.card ? { card: s.card.moment } : {}),
    ...(s.answer ? { answered: { moment: s.answer.moment, at: s.answer.at } } : {}),
    shelf: s.flags.shelf ?? 0,
    ...(s.castChapter ? { guests: true as const } : {}),
    ...(s.castScope === 'file' ? { file: true as const } : {}),
    clockFraction,
  };
}

/** Null for anything this version did not write. */
export function readLog(raw: string | null): WeekLog | null {
  if (raw === null) return null;
  try {
    const log = JSON.parse(raw) as WeekLog | null;
    const whole =
      log?.format === FORMAT &&
      isEdition(log.version) &&
      typeof log.id === 'string' &&
      Array.isArray(log.inputs) &&
      [log.seed, log.day, log.minute].every(Number.isSafeInteger) &&
      ['day', 'evening', 'end'].includes(log.phase) &&
      log.clockFraction >= 0 &&
      log.clockFraction < 1;
    return whole ? log : null;
  } catch {
    return null;
  }
}

const through = async (bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Response(bytes).body!.pipeThrough(stream)).arrayBuffer());

/** The copy is taken before the first wait, so the run and her week are from the same instant. */
export function packWeek(s: GameState): Promise<Uint8Array<ArrayBuffer>> {
  const { hf, ...host } = s;
  const { run, ...bridge } = hf;
  const copy: WeekCopy = { host, bridge, run: exportRunCopy(run, { recent: true }), journal: journalCopy(s) };
  return through(new TextEncoder().encode(JSON.stringify(copy)), new CompressionStream('gzip'));
}

/** The week as its log left it, or null when the copy is refused. */
export async function unpackWeek(packed: Uint8Array<ArrayBuffer>, log: WeekLog): Promise<GameState | null> {
  try {
    const bytes = await through(packed, new DecompressionStream('gzip'));
    const copy = JSON.parse(new TextDecoder().decode(bytes)) as WeekCopy;
    const run = restoreRunCopy(copy.run);
    if (!run.ok) return null;
    const s: GameState = { ...copy.host, hf: { ...copy.bridge, run: run.value } };
    assertCastMetadata(s);
    const before = s.inputs.length;
    if (
      s.version !== log.version ||
      s.seed !== log.seed ||
      JSON.stringify(s.inputs) !== JSON.stringify(log.inputs.slice(0, before))
    )
      return null;
    resumeJournal(s, copy.journal);
    playOn(s, log.inputs.slice(before), log.minute);
    // Time running out can end a day without moving its clock.
    if (log.phase !== 'day' && s.phase === 'day') playOn(s, [], log.minute + 1);
    return s;
  } catch (error) {
    console.warn('The saved week could not be opened.', error);
    return null;
  }
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Another page is holding the saved week.'));
  });
}
async function inStore<T>(
  mode: IDBTransactionMode,
  act: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = act(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export const storeCopy = (id: string, packed: Uint8Array<ArrayBuffer>) =>
  inStore('readwrite', (store) => store.put(packed, id));

export async function keepOnlyCopy(id: string): Promise<void> {
  for (const key of await inStore('readonly', (store) => store.getAllKeys()))
    if (key !== id) await inStore('readwrite', (store) => store.delete(key));
}

/**
 * A log without its copy: the copy did not finish, or the player's account brought the log to another device. The
 * inputs still hold the whole week, so it is played again, in short steps that leave the page free.
 */
async function rebuildWeek(log: WeekLog, show: (day: number) => void): Promise<GameState | null> {
  if (log.guests) return null;
  try {
    const s = newGame(log.seed, log.version);
    if (log.file) s.castScope = 'file';
    const journal = journalWatch();
    let since = performance.now();
    for (const input of log.inputs) {
      playOn(s, [input], undefined, journal.watch);
      if (performance.now() - since < 50) continue;
      show(s.day);
      await new Promise((done) => setTimeout(done, 0));
      since = performance.now();
    }
    playOn(s, [], log.minute, journal.watch);
    if (log.phase !== 'day' && s.phase === 'day') playOn(s, [], log.minute + 1, journal.watch);
    journal.keep(s);
    return s;
  } catch (error) {
    console.warn('The saved week could not be played again.', error);
    return null;
  }
}

export async function openWeek(log: WeekLog, show: (day: number) => void): Promise<GameState | null> {
  const packed = await inStore<Uint8Array<ArrayBuffer> | undefined>('readonly', (store) =>
    store.get(log.id),
  ).catch(() => undefined);
  return packed ? unpackWeek(packed, log) : rebuildWeek(log, show);
}
