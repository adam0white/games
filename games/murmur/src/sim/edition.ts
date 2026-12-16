/** The one current edition of Dilan's week. Its three routes differ only in what follows the second week. */
export const GAME_VERSION = '0.13.0';
/** Goes on into a third week. */
export const NEXT_VERSION = '0.13.1';
/** Goes on into the outcomes week. */
export const OUTCOMES_VERSION = '0.13.2';
/** Rules stamped on a person who travels between games. Other games match this string; it is not an edition. */
export const CAST_RULES = '0.10.0';
export const NATIVE_PACKAGE = '@adam0white/human-framework@4.17.0';

export const START_FRESH = 'This week was made in an earlier version and can’t continue.';

export const isEdition = (v: string | undefined) =>
  v === GAME_VERSION || v === NEXT_VERSION || v === OUTCOMES_VERSION;
export const isThreeWeekEdition = (v: string) => v === NEXT_VERSION;
export const isOutcomesEdition = (v: string) => v === OUTCOMES_VERSION;
export const hasThirdWeek = (v: string) => isThreeWeekEdition(v) || isOutcomesEdition(v);

/** Refuse an older native package before any host replay or activation. */
export function requireCurrentNativePackage(archive: unknown): void {
  const engine = archive && typeof archive === 'object' && 'engine' in archive ? archive.engine : undefined;
  if (!engine || typeof engine !== 'object' || !('package' in engine) || engine.package !== NATIVE_PACKAGE)
    throw Error(START_FRESH);
}
export function requireCurrentEdition(v: string | undefined): void {
  if (!isEdition(v)) throw Error(START_FRESH);
}

export type TrustBand = 'wary' | 'listening' | 'close';
export const trustBand = (trust: number): TrustBand =>
  trust < 0.47 ? 'wary' : trust < 0.53 ? 'listening' : 'close';

export const STRENGTHS = {
  hold: 0.85,
  holdsPerDay: 2,
  pull: 0.7,
  tiredPull: 0.2,
  weekTwoPull: 0.1,
  pullMultiplier: 0.75,
  whisperBonus: 0.1,
};
const TAP: Record<TrustBand, number> = { wary: 0.8, listening: 0.9, close: 1 };
const LATER_TAP: Readonly<Record<number, number>> = { 2: 0.7, 3: 0.6 };

/**
 * A tap's strength on this card. In the first week it follows her trust. By the second week trust is high enough that
 * the first-week strengths left almost no refusals (97% and 100% heard), so later weeks use one lower strength.
 */
export const tapStrength = (week: number, trust: number): number => LATER_TAP[week] ?? TAP[trustBand(trust)];
