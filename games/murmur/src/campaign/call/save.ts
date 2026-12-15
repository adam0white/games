/** The call's own save, and the few facts it needs from the two stories. It never writes to either story's save. */

import type { GameState } from '../../sim/types.ts';
import { load as loadHalil } from '../halil/save.ts';
import { type Before, type Call, replay, TAPS, type Tap } from './rules.ts';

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

export function finishedWeek(s: GameState): Pick<Before, 'owned' | 'blamed' | 'calls'> {
  const { ownedMistake, eceBlamed, calls } = s.flags;
  return { owned: ownedMistake === true, blamed: eceBlamed === true, calls: calls ?? 0 };
}
export function keepFinished(store: Store, s: GameState): void {
  try {
    store.setItem(FINISHED, JSON.stringify(finishedWeek(s)));
  } catch {}
}

/** Both stories have been finished on this device. Null until then. */
export function bothFinished(store: Store & Pick<Storage, 'removeItem'>): Before | null {
  const dilan = read(store, FINISHED);
  if (!dilan || typeof dilan.calls !== 'number') return null;
  const halil = loadHalil(store);
  if (halil.kind !== 'ok' || halil.story.step.kind !== 'last') return null;
  const { eid } = halil.story;
  return {
    owned: dilan.owned === true,
    blamed: dilan.blamed === true,
    calls: dilan.calls,
    plain: eid.plain === 'own',
    call: eid.call === 'own',
    door: eid.door === 'own',
  };
}

export function loadCall(store: Store): { before: Before; taps: Tap[]; call: Call } | null {
  const saved = read(store, CALL_SAVE);
  if (saved?.format !== FORMAT || !Array.isArray(saved.taps)) return null;
  const taps = saved.taps as Tap[];
  if (!taps.every((tap) => TAPS.includes(tap))) return null;
  try {
    const before = saved.before as Before;
    return { before, taps, call: replay(before, taps) };
  } catch {
    return null;
  }
}

/** Returns false when the browser would not store it. */
export function storeCall(store: Store, before: Before, taps: readonly Tap[]): boolean {
  try {
    store.setItem(CALL_SAVE, JSON.stringify({ format: FORMAT, before, taps }));
    return true;
  } catch {
    return false;
  }
}
