// Know Each Other: the rules, with no page. Runs in Node (check.mjs) and in the page (main.js).
// A game is ten questions. Question i is about player `subject(g, i)`; the other one guesses. The two alternate, starting
// with g.first, so each is asked five. Phases for one question: 'pass' (hand the phone to the one asked), 'answer',
// 'handover' (hand it to the guesser), 'guess', 'reveal'; after the tenth reveal, 'done'.
export const N = 10, GIFTY = 7, NOTES_KEY = 'pair:notes:v1', NOTES_VERSION = 1, MIN_IDEAS_Q = 3;

// A small seeded random (mulberry32), so a draw can be repeated in a check.
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (list, r) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Ten questions: seven that feed the cheat sheet and three just for fun, mixed so the fun ones do not sit together and
// never all fall to one player (then each player's five hold at least three that feed the sheet).
export function draw(bank, seed) {
  const r = rng(seed);
  const gifty = shuffle(bank.filter(q => q.kind === 'g'), r).slice(0, GIFTY);
  const light = shuffle(bank.filter(q => q.kind !== 'g'), r).slice(0, N - GIFTY);
  let spots;
  do { spots = shuffle([...Array(N).keys()], r).slice(0, light.length).sort((a, b) => a - b); }
  while (light.length > 1 && (spots.every(s => s % 2 === spots[0] % 2) || spots.some((s, k) => k && s - spots[k - 1] < 2)));
  const out = []; let gi = 0, li = 0;
  for (let i = 0; i < N; i++) out.push(spots.includes(i) ? light[li++] : gifty[gi++]);
  return out.map(q => q.id);
}

export function newGame(bank, { seed = 1, first = 0, names = ['', ''] } = {}) {
  return { qs: draw(bank, seed), first: first ? 1 : 0, names: names.map(n => String(n ?? '').trim().slice(0, 14)), i: 0, phase: 'pass', answers: [], guesses: [], hits: [], streak: 0, best: 0 };
}
export const subject = (g, i = g.i) => (g.first + i) % 2;
export const guesser = (g, i = g.i) => 1 - subject(g, i);
export const done = g => g.phase === 'done';

// One step. Returns true when the step was allowed in this phase.
export function act(g, a) {
  switch (a.t) {
    case 'ready': if (g.phase === 'pass') { g.phase = 'answer'; return true; } if (g.phase === 'handover') { g.phase = 'guess'; return true; } return false;
    case 'answer': if (g.phase !== 'answer' || !a.opt) return false; g.answers[g.i] = a.opt; g.phase = 'handover'; return true;
    case 'guess': {
      if (g.phase !== 'guess' || !a.opt) return false;
      g.guesses[g.i] = a.opt;
      const hit = g.answers[g.i] === a.opt;
      g.hits[g.i] = hit; g.streak = hit ? g.streak + 1 : 0; g.best = Math.max(g.best, g.streak);
      g.phase = 'reveal'; return true;
    }
    case 'next': if (g.phase !== 'reveal') return false; g.i++; g.phase = g.i >= g.qs.length ? 'done' : 'pass'; return true;
  }
  return false;
}

export const scoreOf = g => g.hits.filter(Boolean).length;
// How many each player guessed right, as the guesser.
export function result(g) {
  const each = [0, 0], asked = [0, 0];
  g.hits.forEach((hit, i) => { const p = guesser(g, i); asked[p]++; if (hit) each[p]++; });
  const score = scoreOf(g);
  return { score, of: g.qs.length, each, asked, best: g.best, title: titleFor(score) };
}
export const titleFor = s => s >= 10 ? 'title_10' : s >= 8 ? 'title_8' : s >= 6 ? 'title_6' : s >= 4 ? 'title_4' : 'title_0';

// What the lab is told at the end: the score and streak, nothing else. Never answers, guesses, questions or names.
export const labSummary = g => { const r = result(g); return { score: r.score, of: r.of, best: r.best }; };

// The cheat sheet for player `viewer`: what the OTHER player picked for themself, as option ids that carry ideas.
export function sheetFor(g, viewer, option) {
  const about = 1 - viewer, out = [];
  g.qs.forEach((_, i) => { if (subject(g, i) !== about) return; const id = g.answers[i]; const o = id && option(id); if (o && o.ideas.en.length) out.push(id); });
  return out;
}

// Notes kept on this phone: { v: 1, sheets: [{ id, at, about, picks: [option ids] }] }. Option ids, not words, so the
// notes follow the language. Anything else (another version, no version, a broken shape) reads as no notes.
export function readNotes(raw, known = () => true) {
  if (!raw || typeof raw !== 'object' || raw.v !== NOTES_VERSION || !Array.isArray(raw.sheets)) return { v: NOTES_VERSION, sheets: [] };
  const sheets = raw.sheets.filter(s => s && typeof s.id === 'string' && Array.isArray(s.picks))
    .map(s => ({ id: s.id, at: Number(s.at) || 0, about: String(s.about ?? '').slice(0, 14), picks: s.picks.filter(p => typeof p === 'string' && known(p)) }));
  return { v: NOTES_VERSION, sheets };
}
// The notes hold NOTES_CAP sheets; keeping one more drops the oldest. The page asks before it does (full()), so a
// player can leave the notes as they are (sweep 2026-12-02: sheet 31 used to delete the oldest without a word).
export const NOTES_CAP = 30;
export const full = notes => notes.sheets.length >= NOTES_CAP;
export function keepSheet(notes, { id, at, about, picks }) {
  const sheets = notes.sheets.filter(s => s.id !== id);
  sheets.unshift({ id, at, about, picks: picks.slice() });
  return { v: NOTES_VERSION, sheets: sheets.slice(0, NOTES_CAP) };
}
// Whose sheet a kept one is about (0 or 1), for a heading when no name was given: the id ends in the viewer's seat
// (main.js keep), and the sheet is about the other player. null for an id from another shape.
export const aboutSeat = id => { const m = /-([01])$/.exec(String(id)); return m ? 1 - Number(m[1]) : null; };
export const dropSheet = (notes, id) => ({ v: NOTES_VERSION, sheets: notes.sheets.filter(s => s.id !== id) });
