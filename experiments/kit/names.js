// A basic filter for rude names a page shows to someone else (owner, 2026-11-23, for the shared boards). The same list
// and rule as the boards' (workers/lab-ai/src/board.mjs, rudeName); scripts/names.test.mjs keeps the two in step.
// It is a short English list and it will miss things; it is not a moderation system.
//
// The name is read in NFKC, with the usual digit-for-letter swaps undone, and cut into words at anything that is not a
// letter and where the case changes (NaziFan is Nazi, Fan; ImANazi is Im, A, Nazi). A run of single letters is one word (f u c k, N.a.z.i).
// Each listed word has one of three kinds (2026-11-30, lab-b7o; the old rule matched every word anywhere, so Nazim,
// Nazif, Nazik, Scunthorpe and Penistone were refused):
//   ANY    anywhere in the name with every separator removed (the old rule), for words found inside no names;
//   START  at the start of a word;
//   WORD   as a whole word, with or without a final s.
// A word on ALLOW is a real name a START or ANY word would otherwise catch, and is skipped.
//
//   import { rudeName } from '../kit/names.js';
//   rudeName('Sam')   false
//
// Used by dare.js (a name in a dare link) and by Haul's public board (workers/crumbwar/src/arena-ladder.mjs).
const ANY = ['fuck', 'bitch', 'whore', 'nigg', 'asshole', 'hitler'];
const START = ['shit', 'cunt', 'slut', 'pussy', 'bastard', 'retard', 'faggot'];
const WORD = ['nazi', 'neonazi', 'penis', 'vagina', 'porn', 'porno', 'pornstar', 'fag'];
const ALLOW = ['shital', 'shitara', 'slutsky', 'niggli'];
export const RUDE = [...ANY, ...START, ...WORD];
// Left out on purpose because they sit inside ordinary names and words: sex (Essex), dick (Dickens), cock (Hancock), rape (grape).
const SWAPS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' };
const nameWords = s => { const out = []; let run = ''; for (const w of s.toLowerCase().replace(/\p{M}/gu, '').split(/[^\p{L}]+/u)) { if (w.length === 1) run += w; else if (w) { if (run) out.push(run); run = ''; out.push(w); } } if (run) out.push(run); return out.filter(w => !ALLOW.includes(w)); };
export const rudeName = n => { const s = String(n ?? '').normalize('NFKC').replace(/[0134578]/g, d => SWAPS[d]), plain = nameWords(s), all = [...plain, ...nameWords(s.replace(/(\p{Ll})(?=\p{Lu})|(\p{Lu})(?=\p{Lu}\p{Ll})/gu, '$1$2 '))], flat = plain.join(''); return ANY.some(w => flat.includes(w)) || all.some(t => START.some(w => t.startsWith(w)) || WORD.some(w => t === w || t === `${w}s`)); };
