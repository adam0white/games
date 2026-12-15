import { LABEL } from './dilan-content.ts';
import type { ActionFact, Page } from './types.ts';

type RecordOfActions = { facts?: readonly ActionFact[] };

export function callFacts(record: RecordOfActions): ActionFact[] {
  return (record.facts ?? []).filter(({ id, day, how }) => {
    if (how === 'listen-to-mum') return true;
    if (how !== 'call-mum' || id === 'photos-16:photos') return false;
    // Week two opens with a hello. The follow-up choice records the completed conversation.
    return !(day >= 8 && day <= 12 && id === `bus-${day}:call`);
  });
}

export function coffeeCount(record: RecordOfActions, day: number): number {
  return (record.facts ?? []).filter((fact) => fact.day === day && fact.how === 'coffee').length;
}

export function coffeeWords(count: number): string {
  return count < 2 ? 'the coffee' : count === 2 ? 'the second coffee' : 'the third coffee';
}

export function completed(record: RecordOfActions, id: string): boolean {
  return record.facts?.some((fact) => fact.id === id) ?? false;
}

export function completedChoices(
  record: RecordOfActions & { chosen: Record<string, string> },
): Record<string, string> {
  if (!record.facts) return record.chosen;
  const choices: Record<string, string> = {};
  for (const { id } of record.facts) {
    const [moment, option, extra] = id.split(':');
    if (moment && option && !extra && option !== 'also') choices[moment] = option;
  }
  return choices;
}

/** The evening page is about the whole day, including actions outside HF's scheduled window. */
export function promisesForDay(
  record: RecordOfActions,
  day: number,
  kept: readonly string[],
  missed: readonly string[],
): Pick<Page, 'kept' | 'missed'> {
  if (callFacts(record).some((fact) => fact.day === day) && missed.includes(LABEL.mum))
    return {
      kept: [...new Set([...kept, LABEL.mum])],
      missed: missed.filter((label) => label !== LABEL.mum),
    };
  return { kept: [...kept], missed: [...missed] };
}
