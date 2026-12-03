// For `node check.mjs --mutate=all`: which lines hold each known-bad name (so only those are run), and the names
// that are bots.mjs options with no line in check.mjs (held by a band in `node bots.mjs`, see NOTES).
export const MUTANT_LINES = {};
export const NOT_HERE = [];
