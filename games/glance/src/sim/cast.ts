/** Canonical content revision 1. Complete profiles come from the published shared cast artifact.
 * Supports the five people of this valley, not qualifications or travel admission.
 */

import { canonicalCast, castForGame } from '@adam0white/lab-client';
import type { GameState } from './dam.ts';
import type { Person, PersonSpec } from './hf4.ts';

/** The week's run opens on Monday afternoon, so the first night starts after a real day. */
export const VISIT_FROM = 15 * 60;

export type CastId = 'dai' | 'callum' | 'nerys' | 'bilal' | 'wren';
export const CAST = {
  dai: {
    castId: 'hf.cast.dai.glance',
    name: 'Dai',
    age: 63,
    role: 'He has worked here as a dam keeper for thirty-one years. He is separated, and his adult daughter lives nearby.',
  },
  callum: {
    castId: 'hf.cast.callum.glance',
    name: 'Callum',
    age: 24,
    role: 'He is an agency keeper in his second week. His partner and baby are at home.',
  },
  nerys: {
    castId: 'hf.cast.nerys.glance',
    name: 'Nerys',
    age: 47,
    role: 'She and her long-term partner run the Bridge Inn. She reports what she sees from the river steps.',
  },
  bilal: {
    castId: 'hf.cast.bilal.rope',
    name: 'Bilal',
    age: 41,
    role: 'He is a visiting maintenance technician from the Coast. He has arranged family leave and travel for five days of portable-lamp repairs. He is married and has a stepchild. He has no authority over the gate or dam engineering.',
  },
  wren: {
    castId: 'hf.cast.wren.rope',
    name: 'Wren',
    age: 29,
    role: 'She is a visiting field ecologist from the Coast. She has permission to survey downstream for five days. Her older sibling remains at home. She has no engineering authority in the control room.',
  },
} as const;
export function canonicalSpec(id: CastId): Pick<PersonSpec, 'traits' | 'values'> {
  const canonical = canonicalCast(CAST[id].castId);
  if (!castForGame('glance').some((c) => c.castId === canonical.castId))
    throw new Error('This identity has not been assigned to this game.');
  return { traits: structuredClone(canonical.traits), values: structuredClone(canonical.values) };
}
/** Availability is operational, not permission to inspect somebody's private material. */
export function lifeReady(s: GameState, id: CastId): boolean {
  const firstRole = id === 'dai' ? 1320 : id === 'callum' ? 4200 : 2760;
  return !s.life[id] || !!s.life[id]?.availableForExtraWork || s.minute >= firstRole + 30;
}
export const ALLOCATION = Object.entries(CAST).map(([id, c]) => ({
  ...canonicalCast(c.castId),
  id: id as CastId,
}));
