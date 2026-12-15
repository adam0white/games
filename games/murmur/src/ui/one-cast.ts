import { assertCastMetadata } from '../sim/cast-authority.ts';
import type { GameState, GameStateSnapshot } from '../sim/types.ts';
import { automaticCastCheckpoint, validateCanonicalRun } from './cast-chapter.ts';
import { shelf } from './continuity.ts';
export async function initOneCast() {
  await shelf.ready;
}
export function recordingState(s: GameState | null) {
  if (!s) return undefined;
  assertCastMetadata(s);
  return {
    owner: s,
    heads: Object.values(s.castHeads ?? {}).map((head) => ({
      head,
      scope: s.castHeadScopes?.[head.castId] ?? s.castScope ?? ('local' as const),
    })),
    invalidHistory: Boolean(s.fileHistory),
  };
}

export async function validateRun(json: GameStateSnapshot): Promise<GameState> {
  return validateCanonicalRun(json);
}
export const checkpoint = (s: GameState | null, save: () => void) => automaticCastCheckpoint(s, save);
