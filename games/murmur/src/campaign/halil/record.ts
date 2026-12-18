/** The month's screen labels and compact Lab record. The rules and inputs reconstruct the full story. */
import { dayName, PARTS_OF_MONTH } from './cards.ts';
import { RULES } from './save.ts';
import { type Input, partOf, type Step, type Story } from './view.ts';

export function monthScreen(step: Step): string {
  const card =
    step.kind === 'card' || step.kind === 'after' ? step.card : step.kind === 'own' ? step.cards[0] : null;
  const detail = card
    ? ` ${card.id.split('-').slice(2).join(' ')}`
    : 'thread' in step
      ? ` ${step.thread}`
      : '';
  return `halil: ${dayName(partOf(step))}: ${step.kind}${detail}`;
}

export const monthRun = (story: Story, inputs: readonly Input[]) => ({
  game: 'murmur',
  version: `halil-${RULES}`,
  seed: 0,
  inputs: [...inputs],
  summary: {
    day: PARTS_OF_MONTH[partOf(story.step) - 1]?.ramadan ?? 0,
    phase: story.step.kind,
    outcomes: Object.fromEntries(Object.entries(story.did).map(([id, { outcome }]) => [id, outcome])),
    eid: { ...story.eid },
    eidWordUsed: story.eidWordUsed,
  },
});
