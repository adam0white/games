/** Retained HF4 rules and the current campaigns. */
export const REMAINDER_EDITION = '0.10.0';
export const CORRECTED_EDITION = '0.10.3';
export const CORRECTED_THREE_WEEK_EDITION = '0.10.4';
export const CORRECTED_OUTCOMES_EDITION = '0.10.5';
export const PLAYTEST_EDITION = '0.10.6';
export const PLAYTEST_THREE_WEEK_EDITION = '0.10.7';
export const PLAYTEST_OUTCOMES_EDITION = '0.10.8';
export const WILLINGNESS_EDITION = '0.11.0';
export const WILLINGNESS_THREE_WEEK_EDITION = '0.11.1';
export const WILLINGNESS_OUTCOMES_EDITION = '0.11.2';
export const NATIVE_PACKAGE = '@adam0white/human-framework@4.17.0';

interface Edition {
  weeks: 2 | 3;
  outcomes: boolean;
  corrections: 'none' | 'story' | 'playtest';
  willingness: boolean;
}

const EDITIONS: Readonly<Record<string, Edition>> = {
  [REMAINDER_EDITION]: { weeks: 2, outcomes: false, corrections: 'none', willingness: false },
  '0.10.1': { weeks: 3, outcomes: false, corrections: 'none', willingness: false },
  '0.10.2': { weeks: 3, outcomes: true, corrections: 'none', willingness: false },
  [CORRECTED_EDITION]: { weeks: 2, outcomes: false, corrections: 'story', willingness: false },
  [CORRECTED_THREE_WEEK_EDITION]: { weeks: 3, outcomes: false, corrections: 'story', willingness: false },
  [CORRECTED_OUTCOMES_EDITION]: { weeks: 3, outcomes: true, corrections: 'story', willingness: false },
  [PLAYTEST_EDITION]: { weeks: 2, outcomes: false, corrections: 'playtest', willingness: false },
  [PLAYTEST_THREE_WEEK_EDITION]: { weeks: 3, outcomes: false, corrections: 'playtest', willingness: false },
  [PLAYTEST_OUTCOMES_EDITION]: { weeks: 3, outcomes: true, corrections: 'playtest', willingness: false },
  [WILLINGNESS_EDITION]: { weeks: 2, outcomes: false, corrections: 'playtest', willingness: true },
  [WILLINGNESS_THREE_WEEK_EDITION]: { weeks: 3, outcomes: false, corrections: 'playtest', willingness: true },
  [WILLINGNESS_OUTCOMES_EDITION]: { weeks: 3, outcomes: true, corrections: 'playtest', willingness: true },
};

const editionOf = (v: string | undefined): Edition | undefined =>
  v !== undefined && Object.hasOwn(EDITIONS, v) ? EDITIONS[v] : undefined;

/** Refuse an older native package before any host replay or activation. */
export function requireCurrentNativePackage(archive: unknown): void {
  const engine = archive && typeof archive === 'object' && 'engine' in archive ? archive.engine : undefined;
  if (!engine || typeof engine !== 'object' || !('package' in engine) || engine.package !== NATIVE_PACKAGE)
    throw Error(START_FRESH);
}

export const START_FRESH =
  'This notebook was written under older rules. Download it if you want to keep it, then start a new week.';
export const hasPlaytestCorrections = (v: string | undefined) => editionOf(v)?.corrections === 'playtest';
export const hasStoryCorrections = (v: string | undefined) =>
  (editionOf(v)?.corrections ?? 'none') !== 'none';
export const isHf4Edition = (v: string | undefined) => editionOf(v) !== undefined;
export const isThreeWeekEdition = (v: string) => editionOf(v)?.weeks === 3 && !editionOf(v)?.outcomes;
export const isOutcomesEdition = (v: string) => editionOf(v)?.outcomes === true;
export const hasWillingness = (v: string | undefined) => editionOf(v)?.willingness === true;
export function requireCurrentEdition(v: string | undefined): void {
  if (!isHf4Edition(v)) throw Error(START_FRESH);
}
export const sourceRules = (v: string) => {
  requireCurrentEdition(v);
  return REMAINDER_EDITION;
};
export const isCanonicalEdition = (v: string | undefined) => editionOf(v)?.weeks === 2;
export const usesWeekTwoPromises = (v: string | undefined) =>
  isCanonicalEdition(v) || hasPlaytestCorrections(v);

export type TrustBand = 'wary' | 'listening' | 'close';
export const trustBand = (trust: number): TrustBand =>
  trust < 0.47 ? 'wary' : trust < 0.53 ? 'listening' : 'close';

const RETAINED_STRENGTHS = {
  tap: { wary: 0.6, listening: 0.6, close: 0.6 },
  laterTap: {},
  hold: 0.85,
  holdBelow: 0.45,
  holdsPerDay: Infinity,
  pull: 0.7,
  tiredPull: 0.2,
  weekTwoPull: 0.1,
  pullMultiplier: 1,
  whisperBonus: 0,
};

const WILLINGNESS_STRENGTHS = {
  ...RETAINED_STRENGTHS,
  tap: { wary: 0.8, listening: 0.9, close: 1 },
  laterTap: { 2: 0.7, 3: 0.6 },
  holdBelow: 0,
  holdsPerDay: 2,
  pullMultiplier: 0.75,
  whisperBonus: 0.1,
};

/**
 * A tap's strength on this card. In the first week it follows her trust. By the second week trust is high enough that
 * the first-week strengths left almost no refusals (97% and 100% heard), so later weeks use one lower strength.
 */
export function tapStrength(v: string, week: number, trust: number): number {
  const { tap, laterTap }: { tap: Record<TrustBand, number>; laterTap: Readonly<Record<number, number>> } =
    rulesFor(v);
  return laterTap[week] ?? tap[trustBand(trust)];
}

export const rulesFor = (v: string) => (hasWillingness(v) ? WILLINGNESS_STRENGTHS : RETAINED_STRENGTHS);
