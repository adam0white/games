/** What was seen to break or delay a promise. The framework keeps all review and norm facts. */
import type { Person } from './hf4-person.ts';
import type { GameState } from './kitchen.ts';

export interface NarrationEvidence {
  v: 1;
  causes: {
    who: string;
    commitment: string;
    label: string;
    day: number;
    at: number;
    startedAt: number;
    action: string;
    cause: 'ordered' | 'interrupted';
  }[];
}
/** Called on the actual active interval before HF advances or ends it, never on a queued request. */
export function observeNarration(s: GameState, p: Person, status?: 'completed' | 'interrupted') {
  if (!s.narration) return;
  const a = p.activity;
  if (!a || a.startedAt >= s.minute) return;
  const ordered =
    a.suggestion?.voiceId === 'chef' &&
    ['assented', 'complied'].includes(a.suggestion.verdict) &&
    ['grill', 'cold', 'dish', 'oven', 'room'].includes(a.affordanceId);
  for (const c of p.agenda.commitments) {
    if (c.status !== 'pending' || c.exempt) continue;
    const inWindow = a.startedAt >= c.from && a.startedAt < c.until;
    const interrupted =
      status === 'interrupted' && inWindow && c.actions.includes(a.action) && s.minute <= c.until;
    const violated =
      status === 'completed' &&
      c.kind === 'abstain' &&
      c.violatedBy?.includes(a.action) &&
      s.minute >= c.from &&
      s.minute <= c.until;
    const displaced =
      c.kind !== 'abstain' &&
      !c.actions.includes(a.action) &&
      a.startedAt < c.until &&
      s.minute >= c.until &&
      s.minute - 1 < c.until &&
      a.endsAt >= c.until &&
      a.startedAt >= c.from;
    const cause = interrupted ? 'interrupted' : ordered && (violated || displaced) ? 'ordered' : undefined;
    if (!cause) continue;
    if (s.narration.causes.some((x) => x.who === p.id && x.commitment === c.id && x.cause === cause))
      continue;
    s.narration.causes.push({
      who: p.id,
      commitment: c.id,
      label: c.label ?? c.actions[0] ?? c.kind,
      day: Math.floor(c.until / 1440),
      at: s.minute,
      startedAt: a.startedAt,
      action: a.action,
      cause,
    });
  }
}
