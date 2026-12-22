import type { Ctx, Opt } from './types.ts';

export const GAME_VERSION = '0.16.0';
export const CONTINUING_VERSION = '0.15.0';
/** These logs replay into 0.15.0, the edition with the same first two weeks. */
export const TWO_WEEK_VERSION = '0.14.0';
/** Rules stamped on a person who travels between games. Other games match this string; it is not an edition. */
export const CAST_RULES = '0.10.0';
export const NATIVE_PACKAGE = '@adam0white/human-framework@4.17.0';

export const START_FRESH = 'This week was made in an earlier version and can’t continue.';

export const isEdition = (v: string | undefined): v is keyof typeof editions =>
  typeof v === 'string' && Object.hasOwn(editions, v);

export const is016Text = (c: { version?: string }) => c.version === '0.16.0';

export const wording = (original: Opt['done'], current: Opt['done']) => (c: Ctx) => {
  const words = is016Text(c) ? current : original;
  return typeof words === 'function' ? words(c) : words;
};

/** Refuse an older native package before any host replay or activation. */
export function requireCurrentNativePackage(archive: unknown): void {
  const engine = archive && typeof archive === 'object' && 'engine' in archive ? archive.engine : undefined;
  if (!engine || typeof engine !== 'object' || !('package' in engine) || engine.package !== NATIVE_PACKAGE)
    throw Error(START_FRESH);
}
export function requireCurrentEdition(v: string | undefined): asserts v is keyof typeof editions {
  if (!isEdition(v)) throw Error(START_FRESH);
}

export type TrustBand = 'wary' | 'listening' | 'close';
export const trustBand = (trust: number): TrustBand =>
  trust < 0.47 ? 'wary' : trust < 0.53 ? 'listening' : 'close';

const original = {
  hold: 0.85,
  holdsPerDay: 2,
  pull: 0.7,
  tiredPull: 0.2,
  weekTwoPull: 0.1,
  pullMultiplier: 0.75,
  whisperBonus: 0.1,
  insistAfter: 0,
};
const editions = {
  [CONTINUING_VERSION]: original,
  [GAME_VERSION]: { ...original, insistAfter: 6 },
};
export const STRENGTHS = editions[GAME_VERSION];
export function strengthsFor(version: string) {
  requireCurrentEdition(version);
  return editions[version];
}

const TAP: Record<TrustBand, number> = { wary: 0.8, listening: 0.9, close: 1 };
const LATER_TAP: Readonly<Record<number, number>> = { 2: 0.7, 3: 0.6 };

/**
 * A tap's strength on this card. In the first week it follows her trust. By the second week trust is high enough that
 * the first-week strengths left almost no refusals (97% and 100% heard), so each later week uses one lower strength, and holding is worth something there.
 */
export const tapStrength = (week: number, trust: number): number => LATER_TAP[week] ?? TAP[trustBand(trust)];
