/** The call's own save, and the few facts it needs from the two stories. It never writes to either story's save. */

import { completed } from '../../sim/facts.ts';
import type { GameState } from '../../sim/types.ts';
import { load as loadHalil } from '../halil/save.ts';
import { type Before, CALL_VARIANTS, type Call, type CallVariant, replay, TAPS, type Tap } from './rules.ts';

export const CALL_SAVE = {
  delivery: 'murmur-call-delivery-v2',
  collection: 'murmur-call-collection-v2',
  combined: 'murmur-call-combined-v2',
} as const;
/** Written when Dilan's first week ends. It stays when the week itself is replaced. */
export const FINISHED = 'murmur-finished-v1';
const FORMAT = 'murmur-call/2';
const LEGACY_SAVE = 'murmur-call-v1';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const read = (store: Store, key: string): Record<string, unknown> | null => {
  try {
    const value: unknown = JSON.parse(store.getItem(key) ?? 'null');
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

export function finishedWeek(s: GameState): Pick<Before, 'owned' | 'blamed' | 'calls' | 'spokeUp'> {
  const { ownedMistake, eceBlamed, calls } = s.flags;
  return {
    owned: ownedMistake === true,
    blamed: eceBlamed === true,
    calls: calls ?? 0,
    spokeUp: completed(s, 'lunch-1:defend'),
  };
}
export function keepFinished(store: Store, s: GameState): void {
  try {
    store.setItem(FINISHED, JSON.stringify(finishedWeek(s)));
  } catch {}
}

/** Both stories have been finished on this device. Null until then. */
export function bothFinished(store: Store & Pick<Storage, 'removeItem'>): Before | null {
  const dilan = read(store, FINISHED);
  if (!dilan || !callCount(dilan.calls)) return null;
  const halil = loadHalil(store);
  if (halil.kind !== 'ok' || halil.story.step.kind !== 'last') return null;
  const { eid } = halil.story;
  return {
    owned: dilan.owned === true,
    blamed: dilan.blamed === true,
    calls: dilan.calls,
    spokeUp: dilan.spokeUp === true,
    table: eid.table === 'own',
    plain: eid.plain === 'own',
    call: eid.call === 'own',
    door: eid.door === 'own',
  };
}

const callCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function validBefore(value: unknown): value is Before {
  if (!value || typeof value !== 'object') return false;
  const before = value as Partial<Before>;
  return (
    callCount(before.calls) &&
    (before.table === undefined || typeof before.table === 'boolean') &&
    (before.spokeUp === undefined || typeof before.spokeUp === 'boolean') &&
    [before.owned, before.blamed, before.plain, before.call, before.door].every(
      (flag) => typeof flag === 'boolean',
    )
  );
}

type CallRecord = { variant: CallVariant; before: Before; taps: readonly Tap[]; savedAt: number; call: Call };

function readCall(store: Store, variant: CallVariant): CallRecord | null {
  const saved = read(store, CALL_SAVE[variant]);
  if (saved?.format !== FORMAT || saved.variant !== variant) return null;
  const { before, taps, savedAt } = saved;
  if (!validBefore(before) || !Array.isArray(taps)) return null;
  if (typeof savedAt !== 'number' || !Number.isSafeInteger(savedAt) || savedAt < 0) return null;
  if (!taps.every((tap) => TAPS.includes(tap))) return null;
  try {
    return { variant, before, taps, savedAt, call: replay(before, taps) };
  } catch {
    return null;
  }
}

/** The title opens the last script played. A script link opens only that script's record. */
export function loadCall(store: Store, variant?: CallVariant): CallRecord | null {
  if (variant) return readCall(store, variant);
  let latest: CallRecord | null = null;
  for (const script of CALL_VARIANTS) {
    const saved = readCall(store, script);
    if (saved && (!latest || saved.savedAt > latest.savedAt)) latest = saved;
  }
  return latest;
}

/** An old call save only makes the call available from the title. Its facts and taps are obsolete. */
export function hasPlayedCall(store: Store | null): boolean {
  return store !== null && (loadCall(store) !== null || read(store, LEGACY_SAVE)?.format === 'murmur-call/1');
}

/** Returns false when the browser would not store it. */
export function storeCall(store: Store, variant: CallVariant, before: Before, taps: readonly Tap[]): boolean {
  try {
    store.setItem(
      CALL_SAVE[variant],
      JSON.stringify({ format: FORMAT, variant, before, taps, savedAt: Date.now() }),
    );
    return true;
  } catch {
    return false;
  }
}
