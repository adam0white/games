/**
 * /murmur/?with=call opens the phone call at once. Until both stories are finished on this device it is only for
 * reading: nothing is stored or recorded, so the call still opens by itself when its time comes.
 */
import { type Before, MIDDLING } from '../campaign/call/rules.ts';
import { bothFinished } from '../campaign/call/save.ts';

/** Null at any other address. `keep` is null when the call is only for reading. */
export function callAtAddress(): { keep: Storage | null; before: Before } | null {
  if (typeof location === 'undefined' || new URLSearchParams(location.search).get('with') !== 'call')
    return null;
  try {
    const before = bothFinished(localStorage);
    if (before) return { keep: localStorage, before };
  } catch {}
  return { keep: null, before: MIDDLING };
}
