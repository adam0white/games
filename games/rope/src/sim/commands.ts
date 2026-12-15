/** Host-authored evidence and requests. Every faculty change goes through public step. */

import type { ClimbState } from './climb.ts';
import { enqueue, MINUTE, nextId, type Percept, type Person, perceptFor } from './hf4.ts';
export function receive(s: ClimbState, p: Person, percepts: Percept[]) {
  const n = nextId(s);
  enqueue(s, 'observation.received', {
    person: p.id,
    evidenceId: `rope-evidence:${s.minute}:${p.id}:${n}`,
    percepts: percepts.map((v, i) => perceptFor(v, `rope-percept:${s.minute}:${p.id}:${n}:${i}`, s)),
  });
}
export function setGoal(
  s: ClimbState,
  p: Person,
  data: {
    id?: string;
    label: string;
    serves: ('safety' | 'security' | 'tradition' | 'benevolence' | 'achievement' | 'competence')[];
    advancedBy: { action: string; amount: number }[];
    importance: number;
    temporal?: { halfLifeMinutes: number };
    deadline?: number;
  },
) {
  enqueue(s, 'agenda.requested', {
    person: p.id,
    request: {
      type: 'goal',
      goal: {
        id: data.id ?? `goal:${p.id}:${s.minute}:${nextId(s)}`,
        label: data.label,
        serves: data.serves,
        advancedBy: data.advancedBy,
        importance: data.importance,
        baseImportance: data.importance,
        progress: 0,
        completionHalfLifeMs: (data.temporal?.halfLifeMinutes ?? 240) * MINUTE,
        ...(data.deadline === undefined ? {} : { deadline: data.deadline * MINUTE }),
      },
    },
  });
}
export function endGoal(s: ClimbState, p: Person, id: string) {
  enqueue(s, 'agenda.requested', { person: p.id, request: { type: 'abandon-goal', goalId: id } });
}
export function commit(
  s: ClimbState,
  p: Person,
  data: {
    kind: 'promise' | 'duty';
    toId?: string;
    actions: string[];
    from: number;
    until: number;
    importance: number;
    label: string;
  },
) {
  enqueue(s, 'agenda.requested', {
    person: p.id,
    request: {
      type: 'commit',
      commitment: {
        ...data,
        id: `commitment:${p.id}:${s.minute}:${nextId(s)}`,
        from: Math.round(data.from * MINUTE),
        until: Math.round(data.until * MINUTE),
      },
    },
  });
}
export function interruptActivity(s: ClimbState, p: Person, reason: string) {
  if (!p.activity) return;
  const activityId = p.activity.id;
  if (
    s.hfQueue.some(
      (i) =>
        i.kind === 'activity.interrupted' && i.payload.person === p.id && i.payload.activityId === activityId,
    )
  )
    return;
  enqueue(s, 'activity.interrupted', { person: p.id, activityId, reason });
}
