/** Retained HF4 rules and the current campaigns. */
export const REMAINDER_EDITION = '0.10.0';
export const CORRECTED_EDITION = '0.10.3';
export const CORRECTED_THREE_WEEK_EDITION = '0.10.4';
export const CORRECTED_OUTCOMES_EDITION = '0.10.5';
export const PLAYTEST_EDITION = '0.10.6';
export const PLAYTEST_THREE_WEEK_EDITION = '0.10.7';
export const PLAYTEST_OUTCOMES_EDITION = '0.10.8';
export const NATIVE_PACKAGE = '@adam0white/human-framework@4.17.0';

/** Refuse an older native package before any host replay or activation. */
export function requireCurrentNativePackage(archive: unknown): void {
  const engine = archive && typeof archive === 'object' && 'engine' in archive ? archive.engine : undefined;
  if (!engine || typeof engine !== 'object' || !('package' in engine) || engine.package !== NATIVE_PACKAGE)
    throw Error(START_FRESH);
}

export const START_FRESH =
  'This notebook was written under older rules. Download it if you want to keep it, then start a new week.';
export const hasPlaytestCorrections = (v: string | undefined) =>
  v === PLAYTEST_EDITION || v === PLAYTEST_THREE_WEEK_EDITION || v === PLAYTEST_OUTCOMES_EDITION;
export const hasStoryCorrections = (v: string | undefined) =>
  v === CORRECTED_EDITION ||
  v === CORRECTED_THREE_WEEK_EDITION ||
  v === CORRECTED_OUTCOMES_EDITION ||
  hasPlaytestCorrections(v);
export const isHf4Edition = (v: string | undefined) =>
  v === REMAINDER_EDITION || v === '0.10.1' || v === '0.10.2' || hasStoryCorrections(v);
export const isThreeWeekEdition = (v: string) =>
  v === '0.10.1' || v === CORRECTED_THREE_WEEK_EDITION || v === PLAYTEST_THREE_WEEK_EDITION;
export const isOutcomesEdition = (v: string) =>
  v === '0.10.2' || v === CORRECTED_OUTCOMES_EDITION || v === PLAYTEST_OUTCOMES_EDITION;
export function requireCurrentEdition(v: string | undefined): void {
  if (!isHf4Edition(v)) throw Error(START_FRESH);
}
export const sourceRules = (v: string) => {
  requireCurrentEdition(v);
  return REMAINDER_EDITION;
};
export const isCanonicalEdition = (v: string | undefined) =>
  v === REMAINDER_EDITION || v === CORRECTED_EDITION || v === PLAYTEST_EDITION;
export const usesWeekTwoPromises = (v: string | undefined) =>
  isCanonicalEdition(v) || hasPlaytestCorrections(v);
