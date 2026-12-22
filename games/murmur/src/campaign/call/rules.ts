/** The phone call between Dilan and Halil: four moments, two words. What each of them is ready to do was settled
 * by how the player left them at the end of their own stories; nothing on the call changes it. */

/** What the call reads from the two finished stories. Copied into the call's own save, so it stays as it was. */
export interface Before {
  /** Dilan said at work that a mistake was hers. */
  owned: boolean;
  /** Ece took the blame for it, and it was never put right. */
  blamed: boolean;
  /** Dilan spoke up for Ece at lunch. Older completions have no record of it. */
  spokeUp?: boolean;
  /** How often Dilan called Mum. */
  calls: number;
  /** On Eid Halil was able to sit down without you. Older call saves have no table record. */
  table?: boolean;
  /** On Eid he spoke plainly, told his daughter the truth, and opened the door by himself. */
  plain: boolean;
  call: boolean;
  door: boolean;
}

/** For reading the call without having finished both stories. */
export const MIDDLING: Before = {
  owned: true,
  blamed: false,
  calls: 3,
  spokeUp: true,
  table: true,
  plain: true,
  call: false,
  door: true,
};
export const CALL_IDS = ['ring', 'plain', 'true', 'stay'] as const;
export type CallId = (typeof CALL_IDS)[number];
export const CALL_VARIANTS = ['delivery', 'collection', 'combined'] as const;
export type CallVariant = (typeof CALL_VARIANTS)[number];
export const CALL_VARIANT: CallVariant = 'combined';

export const isCallVariant = (value: unknown): value is CallVariant =>
  CALL_VARIANTS.some((variant) => variant === value);
/** In whose head each moment is heard. */
export const HEAD: Record<CallId, 'Dilan' | 'Halil' | 'both'> = {
  ring: 'Dilan',
  plain: 'Halil',
  true: 'Halil',
  stay: 'both',
};

export const WORDS = 2;
/** Dilan's week has five evenings on which she can call. */
export const OFTEN = 3;

export function ready(before: Before, id: CallId): boolean {
  switch (id) {
    case 'ring':
      return before.owned || before.spokeUp === true || before.calls >= OFTEN;
    case 'plain':
      return before.plain;
    case 'true':
      return before.call;
    case 'stay':
      return before.door || before.calls >= OFTEN;
  }
}

/** Everything the other way round. Ece is never left with the blame for a mistake Dilan has owned. */
export const opposite = (b: Before): Before => ({
  owned: !b.owned,
  blamed: b.owned && !b.blamed,
  calls: b.calls >= OFTEN ? 0 : OFTEN,
  spokeUp: !b.spokeUp,
  table: !b.table,
  plain: !b.plain,
  call: !b.call,
  door: !b.door,
});

export const TAPS = ['go', 'say', 'quiet'] as const;
export type Tap = (typeof TAPS)[number];
export type Outcome = 'said' | 'alone' | 'undone';
export type Step = { kind: 'open' } | { kind: 'card' | 'after'; id: CallId } | { kind: 'last' };

export function callScreen(variant: CallVariant, step: Step): string {
  // The Lab already registers generic call pages. Keep the two older script labels distinct.
  if (variant === 'combined')
    return `call: ${step.kind === 'card' || step.kind === 'after' ? `${step.kind} ${step.id}` : step.kind}`;
  const page = step.kind === 'card' ? step.id : step.kind === 'after' ? `after ${step.id}` : step.kind;
  return `call (${variant}): ${page}`;
}

export interface Call {
  before: Before;
  step: Step;
  words: number;
  did: Partial<Record<CallId, Outcome>>;
}

export const begin = (before: Before): Call => ({ before, step: { kind: 'open' }, words: WORDS, did: {} });

export function accepts(call: Call): Tap[] {
  if (call.step.kind === 'last') return [];
  if (call.step.kind !== 'card') return ['go'];
  return call.words > 0 ? ['say', 'quiet'] : ['quiet'];
}

export function apply(call: Call, tap: Tap): Call {
  if (!accepts(call).includes(tap)) throw Error(`The call does not take ${tap} here.`);
  const { step } = call;
  if (step.kind === 'card') {
    const outcome = tap === 'say' ? 'said' : ready(call.before, step.id) ? 'alone' : 'undone';
    return {
      ...call,
      step: { kind: 'after', id: step.id },
      words: call.words - (tap === 'say' ? 1 : 0),
      did: { ...call.did, [step.id]: outcome },
    };
  }
  const next = CALL_IDS[step.kind === 'after' ? CALL_IDS.indexOf(step.id) + 1 : 0];
  return { ...call, step: next ? { kind: 'card', id: next } : { kind: 'last' } };
}

export const replay = (before: Before, taps: readonly Tap[]): Call => taps.reduce(apply, begin(before));

/** It was done, whoever began it. */
export const did = (call: Call, id: CallId): boolean => call.did[id] === 'said' || call.did[id] === 'alone';
/** You spoke although it was about to happen. */
export const over = (call: Call, id: CallId): boolean => call.did[id] === 'said' && ready(call.before, id);
