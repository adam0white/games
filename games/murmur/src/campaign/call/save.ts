/** The call's own save, and the few facts it needs from the two stories. It never writes to either story's save. */

import { completed } from '../../sim/facts.ts';
import type { GameState } from '../../sim/types.ts';
import { load as loadHalil } from '../halil/save.ts';
import { type Before, type Call, type CallVariant, isCallVariant, replay, TAPS, type Tap } from './rules.ts';

export const CALL_SAVE = 'murmur-call-v1';
/** Written when Dilan's first week ends. It stays when the week itself is replaced. */
export const FINISHED = 'murmur-finished-v1';
const FORMAT = 'murmur-call/1';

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

type CallRecord = { variant: CallVariant; before: Before; taps: readonly Tap[] };

function decode(saved: unknown): (CallRecord & { call: Call }) | null {
  if (!saved || typeof saved !== 'object') return null;
  const { variant = 'delivery', before, taps } = saved as Record<string, unknown>;
  if (!isCallVariant(variant) || !Array.isArray(taps) || !validBefore(before)) return null;
  if (!taps.every((tap) => TAPS.includes(tap))) return null;
  try {
    return { variant, before, taps, call: replay(before, taps) };
  } catch {
    return null;
  }
}

/** The title opens the last script played. A script link opens only that script's record. */
export function loadCall(store: Store, variant?: CallVariant): (CallRecord & { call: Call }) | null {
  const saved = read(store, CALL_SAVE);
  if (saved?.format !== FORMAT) return null;
  const latest = decode(saved);
  if (latest && (variant === undefined || latest.variant === variant)) return latest;
  const other = decode(saved.other);
  return other && (variant === undefined || other.variant === variant) ? other : null;
}

/** Returns false when the browser would not store it. */
export function storeCall(store: Store, variant: CallVariant, before: Before, taps: readonly Tap[]): boolean {
  try {
    const other = loadCall(store, variant === 'delivery' ? 'collection' : 'delivery');
    store.setItem(
      CALL_SAVE,
      JSON.stringify({
        format: FORMAT,
        variant,
        before,
        taps,
        other: other && { variant: other.variant, before: other.before, taps: other.taps },
      }),
    );
    return true;
  } catch {
    return false;
  }
}
