import type { GameState } from '../sim/hf-view.ts';

/**
 * What the player has gained, as one string. The running clock saves as soon as this changes. Without that, work
 * finished at the end of a trip stays unsaved until the next hour, and a save started while the page closes does not
 * finish in time.
 *
 * Only things a player would miss belong here: each save copies the whole week, so it must not happen every minute.
 */
export function savePoint(s: GameState): string {
  return JSON.stringify([
    s.k.at,
    s.k.busyTask,
    s.k.money,
    s.tasks.map((t) => [t.id, t.carried, t.done, t.wrongDoor, t.custody]),
    s.situations?.map((request) => request.result ?? null),
    s.residents.map((r) => r.word),
    Object.keys(s.secrets).length,
    s.stamps.length,
  ]);
}
