/**
 * /murmur/?with=call opens the phone call at once. Until both stories are finished on this device it is only for
 * reading: nothing is stored or recorded, so the call still opens by itself when its time comes.
 */
import {
  type Before,
  CALL_VARIANT,
  type CallVariant,
  isCallVariant,
  MIDDLING,
} from '../campaign/call/rules.ts';
import { bothFinished, loadCall } from '../campaign/call/save.ts';

/** Null at any other address. `keep` is null when the call is only for reading. */
export function callAtAddress(): { keep: Storage | null; before: Before; variant: CallVariant } | null {
  if (typeof location === 'undefined') return null;
  const params = new URLSearchParams(location.search);
  if (params.get('with') !== 'call') return null;
  const requested = params.get('call');
  const variant = isCallVariant(requested) ? requested : CALL_VARIANT;
  try {
    const before = loadCall(localStorage, variant)?.before ?? bothFinished(localStorage);
    if (before) return { keep: localStorage, before, variant };
  } catch {}
  return { keep: null, before: MIDDLING, variant };
}
