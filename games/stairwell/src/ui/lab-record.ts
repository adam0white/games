import type { GameState } from '../sim/hf-view.ts';

/**
 * What the lab receives about a game: the version, every input and a short summary.
 * It never holds the building, the residents or a save. The inputs can be played again to see the rest.
 */
export function labRecord(world: GameState) {
  return {
    format: 'stairwell-lab/1' as const,
    game: world.version,
    seed: world.seed,
    minute: world.minute,
    inputs: world.inputs,
    summary: {
      phase: world.phase,
      money: world.k.money,
      days: world.reports.map(({ day, done, late, missed, tips }) => ({ day, done, late, missed, tips })),
      words: Object.fromEntries(world.residents.map(({ id, word }) => [id, word])),
      ...(world.meeting
        ? { meeting: { yes: world.meeting.yes, no: world.meeting.no, raise: world.meeting.raise } }
        : {}),
      // An arrival's earlier history is not sent, so this says that the inputs alone do not give this week.
      ...(world.nativeLife?.length ? { arrivals: world.nativeLife.length } : {}),
    },
  };
}
