/** Screen copy projections only. No strategy, capability inference or hidden-state reasons. */
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { PlayAction } from '../src/adapter.ts';

export function checkout(directory: string | undefined, slug: string): string {
  if (directory) return resolve(directory);
  const local = fileURLToPath(new URL(`../../../../games/${slug}/`, import.meta.url));
  return existsSync(local) ? local : join(homedir(), 'code', slug);
}

export function sourceUrl(directory: string, file: string): string {
  return pathToFileURL(join(directory, file)).href;
}

/** Older game checkouts predate these pure UI readers. Missing evidence stays unmeasured. */
export async function optionalUiCopy<T>(directory: string, name: string): Promise<T | undefined> {
  const file = join('src/ui', `${name}.ts`);
  if (!existsSync(join(directory, file))) return undefined;
  // An existing module that fails to load is an error, not evidence of absent screen copy.
  return (await import(sourceUrl(directory, file))) as T;
}

/** The inn sheet's disabled controls remain visible; these are its displayed reasons. */
export function innControls(
  ringing: boolean,
  warnedAt: number | null,
  clock: (minute: number) => string,
  bridgeHigh: boolean,
): PlayAction[] {
  const out: PlayAction[] = [
    {
      id: 'ring',
      label: 'Ring Nerys',
      kind: 'read',
      promise: 0.3,
      ...(ringing ? { disabled: { reason: 'she’s gone to look' } } : {}),
    },
  ];
  // The low-river warning remains an edge action. Once warned, its disabled control is still evidence.
  if (warnedAt !== null || bridgeHigh)
    out.push({
      id: 'warn',
      label: 'Warn Mill Lane',
      kind: 'warn',
      promise: 0.8,
      tags: ['confront'],
      ...(warnedAt !== null ? { disabled: { reason: `warned at ${clock(warnedAt)}` } } : {}),
    });
  return out;
}

const RANK: Record<string, number> = { yes: 4, 'if pushed': 3, later: 2, 'rather not': 1, no: 0 };

/** Mirrors Murmur's card hint priority in src/ui/app.ts; an unwilling answer is never a disabled option. */
export function voiceHint(
  day: number,
  card: {
    id: string;
    hint?: string;
    options: { lean: string; pushed: string }[];
  },
): string {
  const sore = card.options.some((o) => (RANK[o.pushed] ?? 0) < (RANK[o.lean] ?? 0));
  return sore
    ? 'She’s had enough of being pushed. A hold now lands worse than a word.'
    : (card.hint ?? (day === 1 && card.id === 'alarm-1' ? 'Tap one to say it.' : ''));
}

/** These host logs keep entries when the head rolls off. A new object is a new
 * line, even if it has exactly the same timestamp, speaker and text as its neighbor. */
export class SeenEntries {
  private seen = new WeakSet<object>();

  take<T extends object>(rows: readonly T[]): T[] {
    return rows.filter((row) => {
      if (this.seen.has(row)) return false;
      this.seen.add(row);
      return true;
    });
  }
}
