/**
 * Bump when rules change, so a chronicle or an export is never read under rules it was not made with. One scenario is
 * kept: an older chronicle is refused with `WATCH_OLD_SAVE`.
 */
export const WATCH_SCENARIO_VERSION = 30;
