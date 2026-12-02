// Know Each Other: the rules, with no page. Runs in Node (check.mjs, bots.mjs) and in the page (main.js).
// A game is N questions. In every round BOTH players answer BOTH sides: their own pick, and a guess at the other's pick.
// So each round has two guesses, and a game has 2N.
//
// One phone (pass and play): round r starts with player (first + r) % 2. Phases: 'pass' (hand the phone to the one
// whose turn it is), 'answer' (own pick), 'guess' (the other's pick); then the same three for the second player; then
// 'reveal'; after the last reveal, 'done'. g.step is 0 for the first player of the round and 1 for the second.
// Two phones: each phone fills only its own seat with pick() (the table, net.js, hands over the other seat once both have
// answered), and the page walks its own screens; the rules below are the same for both.
export const N = 8, NOTES_KEY = 'pair:notes:v1', NOTES_VERSION = 1;
export const LIGHT = 2, WISH = 2; // per game: two light questions, two wishes; the rest are tastes

// Self details. Each player ticks what is true of themself; nobody is asked to guess these.
export const AGES = ['u18', '18', '25', '35', '50'];
export const GENDERS = ['f', 'm', 'x', 'n'];          // 'n' is "prefer not to say", the default
export const TAGS = ['parent', 'student', 'works', 'cooks', 'travels', 'pets', 'outdoors', 'creative'];
export const COLOURS = ['coral', 'teal', 'violet', 'gold', 'green', 'blue'];

// A small seeded random (mulberry32), so a draw can be repeated in a check and on both phones.
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (list, r) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// A weighted order (Efraimidis-Spirakis): an item of weight w comes early with chance in proportion to w.
const weighted = (list, w, r) => list.map(x => ({ x, k: Math.pow(r() || 1e-9, 1 / w(x)) })).sort((a, b) => b.k - a.k).map(e => e.x);

// Details: { age, gender, tags: [..] } or null. Anything else reads as null, unknown values are dropped.
export function cleanDetails(d) {
  if (!d || typeof d !== 'object') return null;
  return { age: AGES.includes(d.age) ? d.age : '', gender: GENDERS.includes(d.gender) ? d.gender : 'n', tags: Array.isArray(d.tags) ? TAGS.filter(t => d.tags.includes(t)) : [] };
}
const tagsOf = d => (d && Array.isArray(d.tags) ? d.tags : []);

// Which questions may be asked of this pair. A question with `need` is asked only when both players ticked that tag
// (it is about something both have: "the kids asleep"). `grown` questions are not asked when either is under 18.
export function eligible(q, details) {
  const [a, b] = details.map(tagsOf);
  if (q.need && !(a.includes(q.need) && b.includes(q.need))) return false;
  if (q.grown && details.some(d => d?.age === 'u18')) return false;
  return true;
}
// A question with `boost` comes up three times as often when either player ticked that tag.
export const weightOf = (q, details) => (q.boost && details.some(d => tagsOf(d).includes(q.boost)) ? 3 : 1) * (q.need ? 3 : 1);

// N questions: LIGHT fun ones, WISH wishes, the rest tastes, by the pair's details. The fun ones never sit side by side.
export function draw(bank, seed, details = [null, null], n = N) {
  const r = rng(seed), ok = bank.filter(q => eligible(q, details)), w = q => weightOf(q, details);
  const of = kind => weighted(ok.filter(q => q.kind === kind), w, r);
  const light = of('l').slice(0, LIGHT), wish = of('w').slice(0, WISH);
  const taste = of('g').slice(0, n - light.length - wish.length);
  const rest = shuffle([...wish, ...taste], r);
  let spots;
  do { spots = shuffle([...Array(n).keys()], r).slice(0, light.length).sort((a, b) => a - b); }
  while (spots.some((s, k) => k && s - spots[k - 1] < 2));
  const out = []; let li = 0, ri = 0;
  for (let i = 0; i < n; i++) out.push(spots.includes(i) ? light[li++] : rest[ri++]);
  return out.map(q => q.id);
}
// The draw seed for a game: the table's (or the phone's) seed mixed with both players' details, so both phones agree.
export function mixSeed(seed, details) {
  let h = seed >>> 0;
  for (const s of JSON.stringify(details.map(cleanDetails))) h = Math.imul(h ^ s.charCodeAt(0), 16777619) >>> 0;
  return h;
}

export function newGame(bank, { seed = 1, first = 0, names = ['', ''], details = [null, null], colours = ['coral', 'teal'], n = N } = {}) {
  const det = details.map(cleanDetails);
  const qs = draw(bank, mixSeed(seed, det), det, n);
  return { qs, first: first ? 1 : 0, names: names.map(x => String(x ?? '').trim().slice(0, 14)), details: det, colours: colours.slice(),
    picks: qs.map(() => [null, null]), i: 0, step: 0, phase: 'pass', draft: null, streak: 0, best: 0 };
}
// Who answers now on one phone, and who is the other.
export const turn = (g, i = g.i, step = g.step) => (g.first + i + step) % 2;
export const done = g => g.phase === 'done';
export const both = (g, i = g.i) => !!(g.picks[i]?.[0] && g.picks[i]?.[1]);

// A player's two answers for round i: { self, guess } (option ids). Used by both modes. False when not allowed.
export function pick(g, seat, i, self, guess, valid = () => true) {
  if (!g.qs[i] || g.picks[i][seat] || !self || !guess || !valid(g.qs[i], self) || !valid(g.qs[i], guess)) return false;
  g.picks[i][seat] = { self, guess };
  if (both(g, i)) {
    const h = hits(g, i), all = h[0] && h[1];
    if (i === g.scored) return true;
    g.scored = i; g.streak = all ? g.streak + 1 : 0; g.best = Math.max(g.best, g.streak);
  }
  return true;
}
// Whether each player guessed the other right in round i: [seat 0 right, seat 1 right].
export const hits = (g, i) => { const p = g.picks[i]; return p[0] && p[1] ? [p[0].guess === p[1].self, p[1].guess === p[0].self] : [false, false]; };

// One step on one phone. Returns true when the step was allowed in this phase.
export function act(g, a) {
  switch (a.t) {
    case 'ready': if (g.phase !== 'pass') return false; g.phase = 'answer'; return true;
    case 'answer': if (g.phase !== 'answer' || !a.opt) return false; g.draft = a.opt; g.phase = 'guess'; return true;
    case 'guess': {
      if (g.phase !== 'guess' || !a.opt) return false;
      pick(g, turn(g), g.i, g.draft, a.opt); g.draft = null;
      if (g.step === 0) { g.step = 1; g.phase = 'pass'; } else g.phase = 'reveal';
      return true;
    }
    case 'back': if (g.phase !== 'guess') return false; g.draft = null; g.phase = 'answer'; return true; // change my own pick
    case 'next': if (g.phase !== 'reveal') return false; g.i++; g.step = 0; g.phase = g.i >= g.qs.length ? 'done' : 'pass'; return true;
  }
  return false;
}

export const scoreOf = g => g.picks.reduce((s, _, i) => s + hits(g, i).filter(Boolean).length, 0);
export const titleFor = (s, of) => { const f = s / of; return f >= 0.95 ? 'title_10' : f >= 0.75 ? 'title_8' : f >= 0.55 ? 'title_6' : f >= 0.35 ? 'title_4' : 'title_0'; };

// Everything the end shows: the score, each player's right guesses, where the two picked the same for themselves,
// what each one picked that the other did not see coming ("secretly likes"), and a pair profile from the traits of
// their own picks. `option(id)` gives { trait, q } for an option id.
export function result(g, option = () => null) {
  const each = [0, 0], same = [], secret = [[], []], traits = [{}, {}];
  g.picks.forEach((p, i) => {
    if (!p[0] || !p[1]) return;
    const h = hits(g, i);
    if (h[0]) each[0]++; if (h[1]) each[1]++;
    if (p[0].self === p[1].self) same.push(p[0].self);
    for (const s of [0, 1]) {
      if (!h[1 - s]) secret[s].push(p[s].self); // the other guessed s wrong
      const t = option(p[s].self)?.trait; if (t) traits[s][t] = (traits[s][t] ?? 0) + 1;
    }
  });
  const top = counts => Object.entries(counts).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? '';
  const pairCounts = {}; for (const c of traits) for (const [k, v] of Object.entries(c)) pairCounts[k] = (pairCounts[k] ?? 0) + v;
  const score = each[0] + each[1], of = 2 * g.picks.filter(p => p[0] && p[1]).length || 2 * g.qs.length;
  return { score, of, each, asked: g.qs.length, best: g.best, title: titleFor(score, of), same, secret, trait: [top(traits[0]), top(traits[1])], pairTrait: top(pairCounts) };
}

// What the lab is told at the end: the score and streak, nothing else. Never answers, guesses, questions, names,
// colours or details.
export const labSummary = g => { const r = result(g); return { score: r.score, of: r.of, best: r.best }; };

// The cheat sheet for player `viewer`: about the OTHER player. First what they picked that the viewer did not guess
// (the surprises), then the rest of their own picks that carry ideas, then one line for each detail they ticked
// (ids 'd.<tag>', from words.js DETAIL). Option ids, so kept notes follow the language.
export function sheetFor(g, viewer, option) {
  const about = 1 - viewer, missed = [], rest = [];
  g.picks.forEach((p, i) => {
    const mine = p[about]; if (!mine) return;
    const o = option(mine.self); if (!o || !o.ideas?.en?.length) return;
    (p[viewer] && p[viewer].guess !== mine.self ? missed : rest).push(mine.self);
  });
  const out = [...new Set([...missed, ...rest])];
  for (const t of tagsOf(g.details[about])) if (option('d.' + t)) out.push('d.' + t);
  return out;
}

// Colours: each player picks one. When both picked the same, seat 0 keeps it and seat 1 takes the next free one, so
// both phones (and one phone) agree without asking.
export function colours(c0, c1) {
  const a = COLOURS.includes(c0) ? c0 : COLOURS[0];
  let b = COLOURS.includes(c1) ? c1 : COLOURS[1];
  if (b === a) b = COLOURS[(COLOURS.indexOf(a) + 1) % COLOURS.length];
  return [a, b];
}

// ---------------------------------------------------------------- notes (format unchanged since 2026-11-30)
// Notes kept on this phone: { v: 1, sheets: [{ id, at, about, picks: [option ids] }] }. Option ids, not words, so the
// notes follow the language. Anything else (another version, no version, a broken shape) reads as no notes.
export function readNotes(raw, known = () => true) {
  if (!raw || typeof raw !== 'object' || raw.v !== NOTES_VERSION || !Array.isArray(raw.sheets)) return { v: NOTES_VERSION, sheets: [] };
  const sheets = raw.sheets.filter(s => s && typeof s.id === 'string' && Array.isArray(s.picks))
    .map(s => ({ id: s.id, at: Number(s.at) || 0, about: String(s.about ?? '').slice(0, 14), picks: s.picks.filter(p => typeof p === 'string' && known(p)) }));
  return { v: NOTES_VERSION, sheets };
}
// The notes hold NOTES_CAP sheets; keeping one more drops the oldest. The page asks before it does (full()).
export const NOTES_CAP = 30;
export const full = notes => notes.sheets.length >= NOTES_CAP;
export function keepSheet(notes, { id, at, about, picks }) {
  const sheets = notes.sheets.filter(s => s.id !== id);
  sheets.unshift({ id, at, about, picks: picks.slice() });
  return { v: NOTES_VERSION, sheets: sheets.slice(0, NOTES_CAP) };
}
// Whose sheet a kept one is about (0 or 1), for a heading when no name was given: the id ends in the viewer's seat.
export const aboutSeat = id => { const m = /-([01])$/.exec(String(id)); return m ? 1 - Number(m[1]) : null; };
export const dropSheet = (notes, id) => ({ v: NOTES_VERSION, sheets: notes.sheets.filter(s => s.id !== id) });
