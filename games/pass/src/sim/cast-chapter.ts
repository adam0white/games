/** The people a kitchen may start with, and the file format that carries them from another game. */

import {
  canonicalPersona,
  castForGame,
  type LifePreparation,
  type lifeAdmission,
  type PersonaEnvelope,
  validatePersona,
} from '@adam0white/lab-client';
import { required } from '../required.ts';
import type { Person } from './person-types.d.ts';

export const CAST = castForGame('pass');
export const keyOf = (castId: string) => {
  const c = CAST.find((c) => c.castId === castId);
  if (!c) throw new Error('Person is outside this kitchen cast.');
  return required(c.castId.split('.')[2]);
};
const same = (a: unknown, b: unknown) => canonicalPersona(a) === canonicalPersona(b);

import type { PortableAdmission } from '@adam0white/human-framework';
export const AUTHORITY = 'pass-authority/1' as const;
export const AUTHORITY_REFUSAL =
  'This file cannot continue in this version of The Pass. Keep it and start a fresh game.';
export function requireChapterAuthority(chapter?: KitchenChapter) {
  if (
    chapter?.version !== 'pass-cast/2' ||
    chapter.authority !== AUTHORITY ||
    !Array.isArray(chapter.skipped)
  )
    throw new Error(AUTHORITY_REFUSAL);
  if (chapter.skipped.length > CAST.length || new Set(chapter.skipped).size !== chapter.skipped.length)
    throw new Error(AUTHORITY_REFUSAL);
  for (const id of chapter.skipped) {
    keyOf(id);
    if (chapter.inputs.some((input) => input.parent.castId === id)) throw new Error(AUTHORITY_REFUSAL);
  }
}
export interface KitchenChapter {
  authority?: typeof AUTHORITY;
  /** Refused shelf identities use local substitutes and cannot publish source projections. */
  skipped?: string[];
  portable?: Record<string, PortableAdmission>;
  version: 'pass-cast/2';
  plainNarration?: boolean;
  seed: number;
  claims?: PersonaEnvelope[];
  inputs: LifePreparation[];
  actors: Record<string, Person>;
  facts: Record<string, ReturnType<typeof lifeAdmission>>;
}
export async function digest(value: unknown) {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalPersona(value))),
    ),
  ]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
export async function validateKitchenChapter(chapter: KitchenChapter) {
  const { claims, skipped: _refused, authority: _rules, ...content } = chapter;
  requireChapterAuthority(chapter);
  if (claims) {
    if (claims.length !== chapter.inputs.length) throw new Error('Incomplete initial claim group.');
    for (const value of claims) {
      const claim = await validatePersona(value);
      const parent = chapter.inputs.find((i) => i.parent.castId === claim.castId)?.parent;
      if (
        !parent ||
        claim.parentRevision !== parent.revision ||
        claim.branchId !== parent.branchId ||
        claim.source.game !== 'pass'
      )
        throw new Error('Initial claim does not belong to this pinned source.');
    }
  }
  const { prepareHF4KitchenChapter } = await import('./hf4-cast.ts');
  const {
    authority: _authority,
    skipped: _skipped,
    ...expected
  } = await prepareHF4KitchenChapter(chapter.inputs, chapter.seed);
  if (!same(expected, content))
    throw new Error('Pinned retained kitchen chapter does not match its sources.');
}
