// Know Each Other: the rules, with no page. Runs in Node (check.mjs, bots.mjs) and in the page (main.js).
// A game is a set of N questions, and "keep going" adds sets of EXTRA more. On every question BOTH players answer BOTH
// sides on one screen: their own pick ("You") and a guess at the other's pick ("Them"), then one Submit.
//
// One phone (pass and play), two ways (g.flow):
//   'turns'  question by question: 'pass' (hand the phone over), 'answer', then the same for the other player, then
//            'reveal'. Who goes first alternates by question. g.step is 0 for the first player of the round, 1 for the second.
//   'batch'  all in one go: the first player answers every question of the set, passes the phone once, the second
//            answers every question, then the reveals. g.step is 0 while the first player answers, 1 for the second.
// After the last reveal of a set: 'more' (keep going, or see how you did), then 'done'. Either player may propose to
// stop; the game stops only when both agree, and then reveals what both have answered.
// Two phones: each phone fills its own seat with pick() and the other seat when the table opens it (net.js);
// twoStep() says what this phone's screen is. The rules below are the same for both.
export const N = 8, EXTRA = 4, MAX_SETS = 5, NOTES_KEY = 'pair:notes:v1', NOTES_VERSION = 1;
export const LIGHT = 2, WISH = 2; // per set of N: two light questions, two wishes; the rest are tastes (a set of EXTRA: one each)

// Self details. Each player ticks what is true of themself (or a partner fills them in, marked as such).
export const AGES = ['u18', '18', '25', '35', '50'];
export const GENDERS = ['f', 'm', 'x', 'n'];          // 'n' is "prefer not to say", the default
export const TAGS = ['parent', 'student', 'works', 'cooks', 'travels', 'pets', 'outdoors', 'creative'];
export const COLOURS = ['coral', 'teal', 'violet', 'gold', 'green', 'blue'];
// Light play styles, from picks alone (so both phones agree with nothing more on the wire). None is a judgement.
// Round 6 adds three that come from how the two played together (g.social: gave way in an argue, sent cheers, answered
// first), again shared by both phones (all three are read from the table's list). Added at the end; ids never change.
export const STYLES = ['free', 'mirror', 'reader', 'explorer', 'steady', 'peacemaker', 'cheerer', 'eager'];
// "None of these": one fixed option id on most questions (never free text). Until round 6 there was a second one,
// "something else" (`.other`); it is no longer offered, and an old id still reads as "None of these" (words.js).
export const EXTRAS = ['none'];
export const isExtra = id => /\.(none|other)$/.test(String(id));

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
  if (q.kind === 'f') return false; // just-for-fun filler is never a scored question
  if (q.need && !(a.includes(q.need) && b.includes(q.need))) return false;
  if (q.grown && details.some(d => d?.age === 'u18')) return false;
  return true;
}
// A question with `boost` comes up three times as often when either player ticked that tag.
export const weightOf = (q, details) => (q.boost && details.some(d => tagsOf(d).includes(q.boost)) ? 3 : 1) * (q.need ? 3 : 1);

// n questions: light fun ones, wishes, the rest tastes, by the pair's details, none of `skip`. The light ones never sit
// side by side. Each game draws afresh, so no two games feel the same.
export function draw(bank, seed, details = [null, null], n = N, skip = []) {
  const r = rng(seed), ok = bank.filter(q => eligible(q, details) && !skip.includes(q.id)), w = q => weightOf(q, details);
  const of = kind => weighted(ok.filter(q => q.kind === kind), w, r);
  const nl = Math.round(n * LIGHT / N), nw = Math.round(n * WISH / N);
  const light = of('l').slice(0, nl), wish = of('w').slice(0, nw);
  const taste = of('g').slice(0, n - light.length - wish.length);
  const rest = shuffle([...wish, ...taste], r);
  const size = light.length + rest.length;
  let spots, tries = 0;
  do { spots = shuffle([...Array(size).keys()], r).slice(0, light.length).sort((a, b) => a - b); }
  while (spots.some((s, k) => k && s - spots[k - 1] < 2) && ++tries < 200);
  const out = []; let li = 0, ri = 0;
  for (let i = 0; i < size; i++) out.push(spots.includes(i) ? light[li++] : rest[ri++]);
  return out.map(q => q.id);
}
// The draw seed for a game: the table's (or the phone's) seed mixed with both players' details, so both phones agree.
export function mixSeed(seed, details) {
  let h = seed >>> 0;
  for (const s of JSON.stringify(details.map(cleanDetails))) h = Math.imul(h ^ s.charCodeAt(0), 16777619) >>> 0;
  return h;
}

// skip (one phone only): the questions of the game before this one. They are left out while the bank can still fill a
// game without them; otherwise the draw is the plain one. Two phones never pass it: both phones, and a cached older page,
// must draw the same questions from the same seed.
// known (round 6): the questions these two have played together before. A fresh game leaves them out while the bank
// can fill a game without them, and then brings back one of them (two once they have played 16) in the place of a
// question of the same kind: "Again: have you learned?" (g.again). One phone reads them from this phone's own history;
// two phones use only what BOTH phones sent over the table (net.js PAST), so both draw the same.
export const AGAIN_FROM = 16;
export function newGame(bank, { seed = 1, first = 0, names = ['', ''], animals = [0, 1], details = [null, null], colours = ['coral', 'teal'], n = N, flow = 'turns', skip = [], known = [] } = {}) {
  const det = details.map(cleanDetails), mixed = mixSeed(seed, det);
  let qs = skip.length || known.length ? draw(bank, mixed, det, n, [...skip, ...known]) : [];
  if (qs.length < n && skip.length) qs = draw(bank, mixed, det, n, skip);
  if (qs.length < n) qs = draw(bank, mixed, det, n);
  const again = [], r = rng(mixed ^ 0x51ed270b), byId = new Map(bank.map(q => [q.id, q]));
  const back = shuffle(bank.filter(q => known.includes(q.id) && !skip.includes(q.id) && !qs.includes(q.id) && eligible(q, det)), r);
  for (const q of back) {
    if (again.length >= (known.length >= AGAIN_FROM ? 2 : 1)) break;
    const spots = qs.map((id, k) => k).filter(k => byId.get(qs[k])?.kind === q.kind && !again.includes(qs[k]));
    if (!spots.length) continue;
    qs[spots[Math.floor(r() * spots.length)]] = q.id; again.push(q.id);
  }
  return { qs, seed: seed >>> 0, first: first ? 1 : 0, flow: flow === 'batch' ? 'batch' : 'turns', names: names.map(x => String(x ?? '').trim().slice(0, 14)), animals: animals.slice(0, 2),
    details: det, drawDetails: det.map(d => d && { ...d, tags: d.tags.slice() }), colours: colours.slice(),
    picks: qs.map(() => [null, null]), i: 0, step: 0, phase: 'pass', rev: 0, sets: 1, from: 0, stop: [0, 0], stopped: false, again, known: known.slice() };
}
// Keep going: EXTRA more questions, drawn from what this game has not asked, with the details the game started with
// (so both phones draw the same, even if a player changed their details meanwhile).
export const canMore = (bank, g) => !g.stopped && g.sets < MAX_SETS && draw(bank, 1, g.drawDetails, EXTRA, g.qs).length === EXTRA;
export function extend(bank, g, n = EXTRA) {
  const seed = mixSeed(g.seed + 7919 * g.sets, g.drawDetails);
  let more = g.known?.length ? draw(bank, seed, g.drawDetails, n, [...g.qs, ...g.known]) : [];
  if (more.length < n) more = draw(bank, seed, g.drawDetails, n, g.qs);
  g.from = g.qs.length; g.qs.push(...more); g.picks.push(...more.map(() => [null, null])); g.sets++;
  return more.length;
}
// Who answers now on one phone. Turns: alternates by question. Batch: the first player, then the other.
export const turn = (g, i = g.i, step = g.step) => (g.flow === 'batch' ? (g.first + step) % 2 : (g.first + i + step) % 2);
export const done = g => g.phase === 'done';
// One phone, taking turns: the player who answers next is the one who answered last (every question after the first
// starts with the player who ended the one before). The hand-over card then says "keep the phone", not "hand it to".
export const keeps = g => (g.flow === 'turns' || g.keepAt === g.i) && g.phase === 'pass' && g.step === 0 && g.i > 0;
export const canBatch = g => g.flow === 'turns' && g.phase === 'pass' && g.i + 1 < g.qs.length;
export const both = (g, i = g.i) => !!(g.picks[i]?.[0] && g.picks[i]?.[1]);

// A player's two answers for round i: { self, guess } (option ids), and how they were given (meta: ms, changes, which
// row first). Used by both modes. False when not allowed (already answered, or an option of another question).
export function pick(g, seat, i, self, guess, valid = () => true, meta = {}) {
  if (!g.qs[i] || g.picks[i][seat] || !self || !guess || !valid(g.qs[i], self) || !valid(g.qs[i], guess)) return false;
  g.picks[i][seat] = { self, guess, ms: Math.max(0, Math.round(Number(meta.ms) || 0)), ch: Math.max(0, Number(meta.ch) | 0), them: !!meta.them };
  return true;
}
// Whether each player guessed the other right in round i: [seat 0 right, seat 1 right].
export const hits = (g, i) => { const p = g.picks[i]; return p[0] && p[1] ? [p[0].guess === p[1].self, p[1].guess === p[0].self] : [false, false]; };
// Rounds in a row with both right, ending at round i (in question order).
export function streakAt(g, i) { let n = 0; for (let k = i; k >= 0 && both(g, k) && hits(g, k).every(Boolean); k--) n++; return n; }
export const bestStreak = g => g.qs.reduce((b, _, i) => Math.max(b, streakAt(g, i)), 0);

// What the play screens may show on one phone: a dot per question, coloured only once that question was revealed. In
// 'batch' the second player answers while the first player's answers sit in g.picks: nothing of them may show.
export const dotsFor = g => g.qs.map((_, i) => (i < g.rev ? (n => (n === 2 ? 'hit' : n ? 'half' : 'miss'))(hits(g, i).filter(Boolean).length) : i === g.i && g.phase !== 'reveal' ? 'now' : ''));
// The ask screen starts empty for whoever holds the phone: never a pick of the other player.
export const askView = g => ({ i: g.i, who: turn(g), self: null, guess: null });
// Both rows use this display order. Keep the original index for colours and leave the bank untouched.
export function answerOrder(q, random) {
  if (q.ordered) return q.opts.map((o, k) => ({ o, k }));
  return q.opts.map((o, k) => ({ o, k, r: isExtra(o.id) ? 2 + k : random() })).sort((x, y) => x.r - y.r);
}

// One step on one phone. Returns true when the step was allowed in this phase.
export function act(g, a, bank = null) {
  switch (a.t) {
    case 'batch':
      if (!canBatch(g)) return false;
      // The player named on this card goes first. If the other already answered this question,
      // their batch starts one later. The first unrevealed question stays at g.rev.
      if (keeps(g)) g.keepAt = g.i;
      g.first = turn(g); g.from = g.i + g.step; g.step = 0; g.flow = 'batch';
      return true;
    case 'ready': if (g.phase !== 'pass') return false; g.phase = 'answer'; return true;
    case 'submit': {
      if (g.phase !== 'answer' || !a.self || !a.guess) return false;
      if (!pick(g, turn(g), g.i, a.self, a.guess, undefined, a.meta)) return false;
      if (g.flow === 'turns') { if (g.step === 0) { g.step = 1; g.phase = 'pass'; } else g.phase = 'reveal'; return true; }
      if (g.i + 1 < g.qs.length) { g.i++; return true; }
      if (g.step === 0) { g.step = 1; g.i = g.from; g.phase = 'pass'; } else { g.i = g.rev; g.phase = 'reveal'; }
      return true;
    }
    case 'next': {
      if (g.phase !== 'reveal') return false;
      g.rev = g.i + 1; g.i++; g.step = 0;
      if (g.i < g.qs.length) g.phase = g.flow === 'batch' ? (both(g) ? 'reveal' : 'pass') : 'pass';
      else g.phase = g.stopped || (bank && !canMore(bank, g)) ? 'done' : 'more';
      return true;
    }
    case 'more': if (g.phase !== 'more' || !bank || !canMore(bank, g)) return false; extend(bank, g); g.i = g.from; g.step = 0; g.stop = [0, 0]; g.phase = 'pass'; return true;
    case 'finish': if (g.phase !== 'more') return false; g.phase = 'done'; return true;
    case 'stop': if (g.stopped || done(g) || ![0, 1].includes(a.seat)) return false; g.stop[a.seat] = 1; if (g.stop[0] && g.stop[1]) applyStop(g); return true;
    case 'unstop': if (![0, 1].includes(a.seat)) return false; g.stop[a.seat] = 0; return true;
  }
  return false;
}
// Both agreed to stop: keep the questions both have answered (the first k), reveal any not yet revealed, then the end.
export function applyStop(g, k = null) {
  if (g.stopped) return;
  if (k === null) { k = 0; while (k < g.qs.length && both(g, k)) k++; }
  g.qs = g.qs.slice(0, k); g.picks = g.picks.slice(0, k); g.stopped = true; g.step = 0;
  if (g.rev < k) { g.i = g.rev; g.phase = 'reveal'; } else { g.i = k; g.phase = 'done'; }
}

// Two phones: what both players asked for over the table (net.js readLog votes and stopK), applied to this phone's game.
// Stop: once both agreed, and the questions both locked are open. Keep going: when both asked for more sets than the game
// has and every question so far is answered. See how we did: either one, once all is answered and revealed.
export const agreedSets = votes => Math.min(votes[0].more || 1, votes[1].more || 1);
export function applyVotes(bank, g, { votes, stopK }) {
  const all = () => g.picks.every((_, i) => both(g, i));
  if (stopK !== null && stopK !== undefined && !g.stopped && g.picks.slice(0, stopK).every((_, i) => both(g, i))) applyStop(g, stopK);
  if (g.stopped || done(g)) return;
  while (agreedSets(votes) > g.sets && all() && canMore(bank, g)) extend(bank, g);
  if (Math.max(votes[0].finish, votes[1].finish) >= g.sets && all() && g.rev >= g.qs.length) g.phase = 'done';
}
// Two phones: this phone's screen, from the game alone. `ahead`: the player chose to answer on while waiting.
export function twoStep(g, seat, ahead = false) {
  if (done(g)) return { phase: 'done', i: g.qs.length };
  const len = g.qs.length;
  if (g.rev < len && both(g, g.rev)) return { phase: 'reveal', i: g.rev };
  if (g.stopped && g.rev >= len) return { phase: 'done', i: len };
  let mine = 0; while (mine < len && g.picks[mine][seat]) mine++;
  if (!g.stopped && mine < len && (mine <= g.rev || ahead)) return { phase: 'answer', i: mine };
  if (g.rev >= len) return { phase: 'more', i: len };
  return { phase: 'wait', i: g.rev };
}
// How many questions a seat has answered (the partner's progress on two phones counts their locks instead).
export const answered = (g, seat) => g.picks.filter(p => p[seat]).length;

export const scoreOf = g => g.picks.reduce((s, _, i) => s + hits(g, i).filter(Boolean).length, 0);
export const titleFor = (s, of) => { const f = s / of; return f >= 0.95 ? 'title_10' : f >= 0.75 ? 'title_8' : f >= 0.55 ? 'title_6' : f >= 0.35 ? 'title_4' : 'title_0'; };

// A light play style for seat s, from the picks alone: how often the guess equals the guesser's own pick ("mirror"),
// right guesses, and "none"/"something else" picks. Kind words only (words.js st_*), never a score of a person.
export function cues(g, s) {
  let n = 0, mirror = 0, right = 0, extra = 0, them = 0, ms = 0, ch = 0;
  g.picks.forEach((p, i) => {
    if (!p[s]) return;
    n++; if (p[s].guess === p[s].self) mirror++; if (isExtra(p[s].self)) extra++; if (p[s].them) them++; ms += p[s].ms || 0; ch += p[s].ch || 0;
    if (both(g, i) && hits(g, i)[s]) right++;
  });
  const f = x => (n ? x / n : 0);
  let style = !n ? 'steady' : f(extra) >= 0.25 ? 'free' : f(mirror) >= 0.5 ? 'mirror' : f(right) >= 0.6 ? 'reader' : f(mirror) <= 0.15 ? 'explorer' : 'steady';
  // Where the picks alone say nothing much, how the two played together may: kind words only, the same on both phones.
  const so = g.social?.[s];
  if (style === 'steady' && so && n) style = so.gave > 0 ? 'peacemaker' : so.cheers >= 3 ? 'cheerer' : so.early >= 0.75 && n >= 6 ? 'eager' : 'steady';
  return { n, style, mirror: +f(mirror).toFixed(2), right: +f(right).toFixed(2), extra: +f(extra).toFixed(2), them: +f(them).toFixed(2), ms: n ? Math.round(ms / n) : 0, ch };
}

// Everything the end shows: the score, each player's right guesses, where the two picked the same for themselves,
// what each one picked that the other did not see coming ("secretly likes"), a pair profile from the traits of their
// own picks, each one's play style, and the question they were most in sync on. `option(id)` gives { trait } for an id.
export function result(g, option = () => null) {
  const each = [0, 0], same = [], secret = [[], []], traits = [{}, {}];
  let rounds = 0, sync = null;
  g.picks.forEach((p, i) => {
    if (!p[0] || !p[1]) return;
    rounds++;
    const h = hits(g, i);
    if (h[0]) each[0]++; if (h[1]) each[1]++;
    if (p[0].self === p[1].self && !isExtra(p[0].self)) { same.push(p[0].self); if (h[0] && h[1] && sync === null) sync = g.qs[i]; }
    for (const s of [0, 1]) {
      if (!h[1 - s] && !isExtra(p[s].self)) secret[s].push(p[s].self); // the other guessed s wrong
      const t = option(p[s].self)?.trait; if (t) traits[s][t] = (traits[s][t] ?? 0) + 1;
    }
  });
  const top = counts => Object.entries(counts).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? '';
  const pairCounts = {}; for (const c of traits) for (const [k, v] of Object.entries(c)) pairCounts[k] = (pairCounts[k] ?? 0) + v;
  const score = each[0] + each[1], of = 2 * rounds || 2 * g.qs.length;
  return { score, of, each, asked: rounds, best: bestStreak(g), title: titleFor(score, of), same, secret, trait: [top(traits[0]), top(traits[1])], pairTrait: top(pairCounts),
    style: [cues(g, 0).style, cues(g, 1).style], sync };
}

// ---------------------------------------------------------------- the lab
// What the game lab is told. Only ids from fixed lists (questions, options, styles), numbers and true/false:
// never a name, a colour, a code, a seed or a pair id, and nothing anyone typed. On two phones only this phone's seat.
// Nothing from the About you form either: age, gender and what fits a player stay out of every record (owner, 2026-12-24).
export const labStart = (g, { mode }) => ({ mode, flow: g.flow, n: g.qs.length });
// again: this question was asked of these two before (g.again); was: whether this player's guess was right that time
// (true, false, or null when this phone does not know).
export function labRound(g, i, s, mode, was = null) {
  const p = g.picks[i]?.[s]; if (!p) return null;
  const h = both(g, i) ? hits(g, i)[s] : null;
  return { q: g.qs[i], k: i, p: s, s: p.self, g: p.guess, hit: h, mirror: p.guess === p.self, ms: p.ms, ch: p.ch, them: p.them, mode, flow: g.flow, again: !!g.again?.includes(g.qs[i]), was };
}
export function labEnd(g, seats = [0, 1]) {
  const r = result(g);
  return { score: r.score, of: r.of, best: r.best, rounds: r.asked, sets: g.sets, stopped: g.stopped,
    again: g.again?.filter(id => g.qs.includes(id)).length ?? 0,
    cues: seats.map(s => { const c = cues(g, s); return { p: s, style: c.style, mirror: c.mirror, right: c.right, extra: c.extra, them: c.them, ms: c.ms, ch: c.ch }; }) };
}
// Small clues for the cheat sheet about player `about`, from how they answered (round 6). Returns { optionId: clue }:
//   'again'  they picked the same thing as the last time this question came up (past: { questionId: optionId })
//   'sure'   picked at once and never changed, on a game where they often took longer (one phone only: on two phones
//            this phone never learns how long the other took)
// Clue ids only; the page turns them into a soft line ("Small clue: ..."), never a number.
export function cluesFor(g, about, past = {}) {
  const out = {}, mine = g.picks.map(p => p[about]).filter(Boolean), times = mine.map(p => p.ms).filter(x => x > 0).sort((a, b) => a - b);
  const mid = times.length >= 4 ? times[times.length >> 1] : 0;
  g.picks.forEach((p, i) => {
    const m = p[about]; if (!m || isExtra(m.self)) return;
    if (past[g.qs[i]] && past[g.qs[i]] === m.self) out[m.self] = 'again';
    else if (mid && m.ms > 0 && m.ms <= 0.6 * mid && !m.ch) out[m.self] = 'sure';
  });
  return out;
}
export const CLUES = ['again', 'sure'];
// What the lab hears of a just-for-fun pick (ids, the seat, the time it took, whether it was a change of mind) and of
// the small cues the end used for seat s (the play style and the clue ids; no words, no times).
export const funLab = (q, o, p, ms, changed = false) => ({ q, o, p, ms: Math.max(0, Math.round(ms) || 0), ch: !!changed });
export const cuesLab = (g, s, past = {}) => ({ p: s, style: cues(g, s).style, clues: [...new Set(Object.values(cluesFor(g, s, past)))].sort() });
// The old summary (score, total, best streak), kept for its readers.
export const labSummary = g => { const r = result(g); return { score: r.score, of: r.of, best: r.best }; };

// ---------------------------------------------------------------- the cheat sheet
// The cheat sheet for player `viewer`: about the OTHER player. First what they picked that the viewer did not guess
// (the surprises), then the rest of their own picks that carry ideas, then one line for each detail they ticked
// ('d.<tag>') or, when they gave none, that the viewer filled in for them ('f.<tag>'), then one line from their play style
// ('c.<style>'): a small phone shows only the first of these lines, so what somebody ticked comes first. Option ids, so
// kept notes follow the language.
// Gender picks the gift (owner, 2026-12-24): for a woman or a man each detail line is the one written for that gender
// ('d.f.<tag>'), and with nothing ticked there is one general line ('d.f'). "Another" and "prefer not to say" keep the
// plain lines. All of it is worked out here, on the phone that shows the sheet.
export function detailIds(d, kind, option) {
  const by = d && (d.gender === 'f' || d.gender === 'm') ? `${kind}.${d.gender}` : '';
  const ids = tagsOf(d).map(t => (by && option(`${by}.${t}`) ? `${by}.${t}` : `${kind}.${t}`));
  return (ids.length || !by ? ids : [by]).filter(id => option(id));
}
export function sheetFor(g, viewer, option, filled = null, clues = {}) {
  const about = 1 - viewer, missed = [], rest = [];
  g.picks.forEach((p, i) => {
    const mine = p[about]; if (!mine) return;
    const o = option(mine.self); if (!o || !o.ideas?.en?.length) return;
    (p[viewer] && p[viewer].guess !== mine.self ? missed : rest).push(mine.self);
  });
  // A pick with a small clue (they chose it again, or at once) comes first within its group.
  const first = list => [...list.filter(id => clues[id]), ...list.filter(id => !clues[id])];
  const out = [...new Set([...first(missed), ...first(rest)])];
  out.push(...detailIds(g.details[about], 'd', option));
  if (!g.details[about]) out.push(...detailIds(filled, 'f', option));
  if (answered(g, about) && option('c.' + cues(g, about).style)) out.push('c.' + cues(g, about).style);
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
// Two different animals for players with no name (indexes into words.js ANIMALS), drawn per page load.
export function animalPair(count, r = Math.random) { const a = Math.floor(r() * count); let b = Math.floor(r() * (count - 1)); if (b >= a) b++; return [a, b]; }

// ---------------------------------------------------------------- notes (format unchanged since 2026-11-30)
// Notes kept on this phone: { v: 1, sheets: [{ id, at, about, picks: [option ids] }] }. Option ids, not words, so the
// notes follow the language. Anything else (another version, no version, a broken shape) reads as no notes.
export function readNotes(raw, known = () => true) {
  if (!raw || typeof raw !== 'object' || raw.v !== NOTES_VERSION || !Array.isArray(raw.sheets)) return { v: NOTES_VERSION, sheets: [] };
  const sheets = raw.sheets.filter(s => s && typeof s.id === 'string' && Array.isArray(s.picks))
    .map(s => ({ id: s.id, at: Number(s.at) || 0, about: String(s.about ?? '').slice(0, 14), picks: s.picks.filter(p => typeof p === 'string' && known(p)) }));
  return { v: NOTES_VERSION, sheets };
}
// At the cap, only a sheet the player selected may be removed. A stale selection asks the page to offer the list again.
export const NOTES_CAP = 30;
export const full = notes => notes.sheets.length >= NOTES_CAP;
export function keepSheet(notes, { id, at, about, picks }, replaceId) {
  const sheets = notes.sheets.filter(s => s.id !== id);
  if (sheets.length >= NOTES_CAP) {
    const target = sheets.findIndex(s => s.id === replaceId);
    if (target < 0) return null;
    sheets.splice(target, 1);
  }
  return { v: NOTES_VERSION, sheets: [{ id, at, about, picks: picks.slice() }, ...sheets] };
}
// Whose sheet a kept one is about (0 or 1), for a heading when no name was given: the id ends in the viewer's seat.
export const aboutSeat = id => { const m = /-([01])$/.exec(String(id)); return m ? 1 - Number(m[1]) : null; };
export const dropSheet = (notes, id) => ({ v: NOTES_VERSION, sheets: notes.sheets.filter(s => s.id !== id) });

// ---------------------------------------------------------------- the hidden cheat sheet (two phones)
// The phone that made the code may keep the cheat sheet to itself: its sealed profile carries `hide`. A phone shows a
// sheet unless the partner's profile hides it, except when this phone hides too (then each keeps its own).
export const guideShown = (mineHide, theirsHide) => !theirsHide || !!mineHide;

// ---------------------------------------------------------------- argue it out (offered after the first set)
// A short "argument" that looks like a button-mashing contest: each player can push (Pull, But..., I'm right!) or give
// way (Let go, Tell me more, You might be right). The bar on screen follows the pushes, so the loudest one seems to win.
// The reveal turns it round: only a player who gave way can win, both win when both gave way, and when nobody gave way
// nobody wins. Each phone plays blind for ARGUE_MS; a tally is { push: count, give: ms after the start, 0 = never }.
export const ARGUES = ['tug', 'last', 'right']; // ids never change; a new variant is added at the end
export const ARGUE_MS = 8000, PUSH_CAP = 400;
export const argueOf = n => ARGUES[((n % ARGUES.length) + ARGUES.length) % ARGUES.length];
export function cleanTally(x) {
  if (!x || typeof x !== 'object') return null;
  const push = Math.max(0, Math.min(PUSH_CAP, Math.floor(Number(x.push) || 0))), give = Math.max(0, Math.min(ARGUE_MS, Math.floor(Number(x.give) || 0)));
  return { push, give };
}
// loud: the seat the bar showed winning (more pushes), or null on a tie. win[s]: what the reveal says.
export function argueResult(tallies) {
  const [a, b] = tallies.map(cleanTally);
  if (!a || !b) return null;
  const loud = a.push === b.push ? null : a.push > b.push ? 0 : 1;
  const gave = [a.give > 0, b.give > 0];
  const win = gave.slice();
  const kind = gave[0] && gave[1] ? 'both' : gave[0] || gave[1] ? 'one' : 'none';
  // the one who gave way first, when both did (a warm extra line, not a second winner)
  const first = kind === 'both' ? (a.give === b.give ? null : a.give < b.give ? 0 : 1) : null;
  return { loud, win, kind, first };
}
// The lab: the variant id, and per seat the push count, when they gave way (ms) and whether they won. Nothing else.
export function argueLab(v, tallies, seats = [0, 1]) {
  const r = argueResult(tallies);
  return { v, kind: r?.kind ?? null, seats: seats.map(s => ({ p: s, push: cleanTally(tallies[s])?.push ?? null, give: cleanTally(tallies[s])?.give ?? null, win: r ? r.win[s] : null, loud: r ? r.loud === s : null })) };
}
