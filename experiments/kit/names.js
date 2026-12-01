// A basic filter for rude names a page shows to someone else (owner, 2026-11-23, for the shared boards). The same list
// and rule as the boards' (workers/lab-ai/src/board.mjs, rudeName); scripts/names.test.mjs keeps the two in step.
// The name is compared without spaces, dots, dashes and underscores, in lower case, with the usual digit-for-letter
// swaps undone. It is a short English list and it will miss things; it is not a moderation system.
//
//   import { rudeName } from '../kit/names.js';
//   rudeName('Sam')   false
//
// Used by dare.js (a name in a dare link) and by Haul's public board (workers/crumbwar/src/arena-ladder.mjs).
export const RUDE = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fagg', 'whore', 'slut', 'pussy', 'penis', 'vagina', 'asshole', 'bastard', 'nazi', 'hitler', 'porn', 'retard'];
// Left out on purpose because they sit inside ordinary names and words: sex (Essex), dick (Dickens), cock (Hancock), rape (grape).
const SWAPS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' };
export const rudeName = n => { const flat = String(n ?? '').normalize('NFKC').toLowerCase().replace(/[ _.-]/g, '').replace(/[0134578]/g, d => SWAPS[d]); return RUDE.some(w => flat.includes(w)); };
