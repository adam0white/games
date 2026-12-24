// "Finish my move" (2026-12-24, lab-e07w): a link that carries one exact position, taken from a goal the player scored,
// so a friend can try the same turn. Pure; runs in Node and the page.
//   ?finish=1.<w>x<h>.<who kicked off>.<every line from kick-off, one direction digit each>.<how many of them are the finish>
// The finish travels in the link, so the page can show it afterwards, with no server and nothing to look up.
import { create, legal, apply, solve, fromMoves, clone } from './sim.js';
import { SIZES } from './extras.js';

export const PARAM = 'finish', VERSION = 1, MIN_LINES = 3;
const MAX_MOVES = 400; // more lines than any of the four pitches holds (the check counts them)
const PITCHES = new Set(Object.values(SIZES).map(([w, h]) => `${w}x${h}`));

const digits = s => { let out = ''; for (const [from, to] of s.log) for (let d = 0; d < 8; d++) if (s.g.next[from * 8 + d] === to) { out += d; break; } return out; };
// The last turn of a finished sheet, when Blue scored with it and it is worth sending: three lines or more, and no goal
// in one or two lines from the same point. null otherwise. `shortest`: 3, 4 or 5 for the shortest way (5: five or more).
export function goalTurn(s) {
  if (s.winner !== 0 || s.how !== 'goal') return null;
  let n = 0;
  while (n < s.log.length && s.log[s.log.length - 1 - n][2] === 0) n++;
  if (n < MIN_LINES) return null;
  const moves = digits(s), start = fromMoves(s.w, s.h, s.first, moves.slice(0, -n), s.rules);
  if (start.turn !== 0 || start.winner >= 0) return null;
  const shortest = solve(start, 4)?.length ?? 5;
  return shortest < MIN_LINES ? null : { w: s.w, h: s.h, first: s.first, moves, n, shortest };
}
// The better of two goals to send: the harder one, then the one with more lines, then the later one.
export const betterGoal = (a, b) => (!a ? b : !b ? a : b.shortest !== a.shortest ? (b.shortest > a.shortest ? b : a) : b.n >= a.n ? b : a);

export const encode = g => [VERSION, `${g.w}x${g.h}`, g.first, g.moves, g.n].join('.');
// Reads a link's text, which anybody can write: every line is played by the rules, and anything else gives null.
// { w, h, first, setup, finish: [directions] }: Blue is to move after `setup`, and `finish` is one whole scoring turn.
export function decode(text) {
  const m = /^1\.(\d{1,2}x\d{1,2})\.([01])\.([0-7]+)\.([1-9]\d{0,2})$/.exec(String(text ?? ''));
  if (!m || !PITCHES.has(m[1]) || m[3].length > MAX_MOVES) return null;
  const [w, h] = m[1].split('x').map(Number), first = +m[2], n = +m[4], from = m[3].length - n;
  if (from < 0) return null;
  const s = create(w, h, first);
  for (let i = 0; i < m[3].length; i++) {
    const d = +m[3][i];
    if (i >= from && s.turn !== 0) return null;
    if (!legal(s).includes(d)) return null; // also when the sheet is already over
    apply(s, d);
  }
  if (s.winner !== 0 || s.how !== 'goal') return null;
  return { w, h, first, setup: m[3].slice(0, from), finish: [...m[3].slice(from)].map(Number) };
}
export const position = f => fromMoves(f.w, f.h, f.first, f.setup);
// Where the pointing finger may rest on the position: never the first line of the finish, and never a line that ends the
// sheet. One that goes again first, then any other; -1 when there is none, and then there is no finger.
export function pointAt(f) {
  const s = position(f), safe = legal(s).filter(d => d !== f.finish[0]).map(d => { const to = clone(s); apply(to, d); return { d, to }; }).filter(x => x.to.winner < 0);
  return (safe.find(x => x.to.turn === 0) ?? safe[0])?.d ?? -1;
}
// The same position with another finish: what a friend passes on.
export const passOn = (f, finish) => ({ w: f.w, h: f.h, first: f.first, moves: f.setup + finish.join(''), n: finish.length });
export function finishUrl(g, where = globalThis.location) { const u = new URL(where.href); u.search = ''; u.hash = ''; u.searchParams.set(PARAM, encode(g)); return u.href; }
