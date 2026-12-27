/** Local inbox recovery. This module never contacts the network or emits any record identifiers. */
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { type LinkedEntry, type LinkedRecord, linkedRecord } from './lab-inbox-linked.ts';

export type LegacyEntry = {
  key: string;
  id: string;
  game: string;
  hour: string;
  who?: string;
  note?: string;
  bytes?: string;
};
export type LegacyEnvelope = {
  game: string;
  note?: string;
  who?: string;
  name?: string;
  build?: Record<string, string>;
  run: unknown;
};

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const gamePattern = /^[a-z][a-z0-9-]{0,47}$/;
const hex = /^[a-f0-9]{32}$/;
export function linkedEntry(entry: LinkedEntry): boolean {
  return (
    !!entry &&
    typeof entry.id === 'string' &&
    typeof entry.player === 'string' &&
    hex.test(entry.id) &&
    hex.test(entry.player) &&
    entry.key === `linked/${entry.player}/${entry.id}.json.gz` &&
    typeof entry.game === 'string' &&
    gamePattern.test(entry.game)
  );
}
export function legacyEntry(entry: LegacyEntry): boolean {
  if (
    !entry ||
    typeof entry.id !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(entry.id) ||
    typeof entry.game !== 'string' ||
    !gamePattern.test(entry.game) ||
    typeof entry.hour !== 'string' ||
    typeof entry.key !== 'string'
  )
    return false;
  const day = entry.key.slice(5, 15);
  return datePattern.test(day) && entry.key === `runs/${day}/${entry.id}.json.gz`;
}
export function matches(record: unknown, entry: LinkedEntry): record is LinkedRecord {
  return (
    linkedRecord(record) &&
    record.id === entry.id &&
    record.player === entry.player &&
    record.session === entry.session &&
    record.runId === entry.runId &&
    record.game === entry.game &&
    record.kind === entry.kind
  );
}

export function publish(file: string, text: string) {
  const tmp = `${file}.partial`;
  try {
    writeFileSync(tmp, text, { mode: 0o600 });
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
}

// Use half the network window at most for refreshing indexes. Even when the newest
// day is slow, one older receipt still gets its own attempt before payload downloads.
export function receiptWindow(start: number, deadline: number) {
  const budget = deadline - start;
  return {
    legacy: start + Math.floor(budget * 0.15),
    manifest: start + Math.floor(budget * 0.3),
    days: start + Math.floor(budget / 2),
  };
}
export function refreshDays(
  dir: string,
  days: string[],
  until: number,
  fetchDay: (day: string, deadline: number) => void,
  now: () => number = Date.now,
) {
  const cursor = join(dir, 'receipt-cursor');
  const prior = existsSync(cursor) ? readFileSync(cursor, 'utf8') : '';
  const [latest, ...older] = days;
  const start = datePattern.test(prior)
    ? Math.max(
        0,
        older.findIndex((day) => day < prior),
      )
    : 0;
  let failures = 0,
    attempted = 0;
  const attempt = (day: string, limit: number) => {
    attempted++;
    try {
      fetchDay(day, limit);
    } catch {
      failures++;
    }
  };
  const t = now();
  if (latest && t < until) attempt(latest, older.length ? t + Math.ceil((until - t) / 2) : until);
  for (let i = 0; i < older.length && now() < until; i++) {
    const day = older[(start + i) % older.length];
    if (!day) break;
    attempt(day, until);
    // Advance past a failed day too. A persistent network failure must not starve the next.
    publish(cursor, day);
  }
  return { failures, deferred: days.length - attempted };
}

function envelope(text: string, entry: LegacyEntry): LegacyEnvelope {
  const value = JSON.parse(text) as LegacyEnvelope & { v?: unknown };
  if (
    !value ||
    typeof value !== 'object' ||
    (value.v !== undefined && value.v !== 1) ||
    value.game !== entry.game ||
    !value.run ||
    typeof value.run !== 'object' ||
    [value.note, value.who, value.name].some((v) => v !== undefined && typeof v !== 'string') ||
    (value.build !== undefined &&
      (!value.build ||
        typeof value.build !== 'object' ||
        Array.isArray(value.build) ||
        Object.values(value.build).some((v) => typeof v !== 'string')))
  )
    throw new Error('Invalid legacy envelope.');
  return value;
}

export class WindowClosed extends Error {}
export function failed(file: string, error: unknown) {
  // A queued record the network window never reached has not failed.
  if (error instanceof WindowClosed) return;
  try {
    writeFileSync(`${file}.failed`, '', { mode: 0o600 });
  } catch {
    /* Storage can also refuse a status marker. */
  }
}
export function recovered(file: string) {
  if (existsSync(`${file}.failed`)) rmSync(`${file}.failed`, { force: true });
}
function legacyFiles(dir: string, id: string) {
  return {
    file: join(dir, 'runs', `${id}.json`),
    replay: join(dir, 'replay', `${id}.json`),
    gz: join(dir, 'gz', `${id}.json.gz`),
  };
}
export function receiveLegacy(
  dir: string,
  entry: LegacyEntry,
  fetchFile: (key: string, file: string) => void,
) {
  if (!legacyEntry(entry)) throw new Error('Invalid legacy receipt.');
  const { file, replay, gz } = legacyFiles(dir, entry.id);
  const decode = () =>
    envelope(gunzipSync(readFileSync(gz), { maxOutputLength: 4 * 1024 * 1024 }).toString('utf8'), entry);
  try {
    let value: LegacyEnvelope;
    let fresh = false;
    try {
      value = envelope(readFileSync(file, 'utf8'), entry);
    } catch {
      try {
        value = decode();
      } catch {
        fetchFile(entry.key, gz);
        value = decode();
      }
      publish(file, JSON.stringify(value));
      fresh = true;
    }
    const expected = JSON.stringify(value.run);
    if (!existsSync(replay) || readFileSync(replay, 'utf8') !== expected) publish(replay, expected);
    recovered(file);
    return { value, fresh };
  } catch (error) {
    failed(file, error);
    throw error;
  }
}

type Counts = { day: string; pending: number; cached: number; failed: number };
/** Aggregate local receipts only. No downloads, disk writes, names, ids or body excerpts. */
export function previewInbox(dir: string, game?: string, since = '') {
  const byDay = new Map<string, Counts>();
  const seen = new Set<string>();
  let invalidReceipts = 0;
  const entries = <T>(path: string, key: string): T[] => {
    try {
      const list = JSON.parse(readFileSync(path, 'utf8'))?.[key];
      if (Array.isArray(list)) return list;
    } catch {
      /* Emit only counts. */
    }
    invalidReceipts++;
    return [];
  };
  const count = (day: string, entry: LegacyEntry | LinkedEntry, file: string, valid: () => boolean) => {
    if (day < since || (game && entry.game !== game) || seen.has(entry.key)) return;
    seen.add(entry.key);
    const row = byDay.get(day) ?? { day, pending: 0, cached: 0, failed: 0 };
    byDay.set(day, row);
    if (existsSync(`${file}.failed`)) {
      row.failed++;
      return;
    }
    if (!existsSync(file)) {
      row.pending++;
      return;
    }
    try {
      if (valid()) row.cached++;
      else row.pending++;
    } catch {
      row.failed++;
    }
  };
  const files = existsSync(dir) ? readdirSync(dir) : [];
  for (const file of files.sort().reverse()) {
    const day = /^linked-index-(\d{4}-\d{2}-\d{2})\.json$/.exec(file)?.[1];
    if (!day || day < since) continue;
    for (const e of entries<LinkedEntry>(join(dir, file), 'records')) {
      if (!linkedEntry(e)) {
        invalidReceipts++;
        continue;
      }
      const path = join(dir, 'linked', `${e.player}-${e.id}.json`);
      count(day, e, path, () => {
        if (!matches(JSON.parse(readFileSync(path, 'utf8')), e)) throw new Error('Cache mismatch.');
        return true;
      });
    }
  }
  if (files.includes('index.json')) {
    for (const e of entries<LegacyEntry>(join(dir, 'index.json'), 'runs')) {
      if (!legacyEntry(e)) {
        invalidReceipts++;
        continue;
      }
      const { file, replay } = legacyFiles(dir, e.id);
      count(e.key.slice(5, 15), e, file, () => {
        const env = envelope(readFileSync(file, 'utf8'), e);
        if (!existsSync(replay)) return false;
        if (readFileSync(replay, 'utf8') !== JSON.stringify(env.run)) throw new Error('Replay mismatch.');
        return true;
      });
    }
  }
  return { days: [...byDay.values()].sort((a, b) => b.day.localeCompare(a.day)), invalidReceipts };
}
