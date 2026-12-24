// One open route per approach, plus ways that avoid exposed water.
// These are suggestions. A player can always draw a different line.
import { near, joined, route, reach, blocked, reasons, legal, price, ask, play, turn, replay, lostAlready, crowns, dist, NEED } from './sim.js';

const cache = new WeakMap();
export function approaches(s, to) {
  if (!cache.has(s)) cache.set(s, new Map());
  const byDoor = cache.get(s);
  if (byDoor.has(to)) return byDoor.get(to);
  const routes = new Map(), j = joined(s);
  const add = l => { if (l && legal(s, l)) routes.set(l.join(), l); };
  add(route(s, to));
  const wet = c => s.L.rain >= s.turn && s.t[c] === 2 &&
    !near[c].some(n => s.hs.some(h => h.c === n && h.seat));
  const dry = s.t.map((_, c) => +wet(c));
  if (dry.includes(1)) add(route(s, to, { avoid: dry }));
  for (const gate of near[to]) {
    if (j[gate] >= 0) continue;
    // Route to the gate itself. A waiting home can end a line but cannot be crossed.
    const via = opt => { const l = route(s, gate, opt); if (l) add([...l, to]); };
    via();
    if (dry.includes(1)) via({ avoid: dry });
    for (const c of s.table) if (j[c] >= 0) {
      const from = new Uint8Array(j.length);
      from[c] = 1;
      via({ from });
    }
  }
  const sorted = [...routes.values()].sort((a, b) => price(s, a) - price(s, b));
  // Offer changed answers and dry crossings first. Keep a choice of direction
  // even when the answer is the same. Tomorrow's table will be different.
  const distinct = new Map(), gates = new Map();
  for (const l of sorted) {
    const a = ask(s, l), key = [a.verdict, a.why, a.replies, l.some(wet)].join('|');
    if (!distinct.has(key)) distinct.set(key, l);
    const g = l.at(-2) ?? to;
    if (!gates.has(g)) gates.set(g, l);
  }
  const result = [...new Set([...distinct.values(), ...gates.values()])];
  byDoor.set(to, result);
  return result;
}

// What a way to a door is worth this turn: it wins the supper (2), brings a yes (1), or neither (0).
// `yesOnly` is for the tick, which speaks of a yes: a win by a gift does not count for it.
export function worth(s, line, yesOnly = false) {
  const a = ask(s, line), yes = a.verdict === 'assented';
  if (yesOnly && !yes) return 0;
  return crowns(s) >= s.L.goal - 1 && a.replies.some(reply => play(s, { line, reply }).out === 'won') ? 2 : +yes; // one turn seats one crown at most
}
// The way a tapped name opens on: the cheapest, unless it does not win and another does, or it gets a no and another a yes.
const opens = new WeakMap();
export function opening(s, to, yesOnly = false) {
  if (!opens.has(s)) opens.set(s, new Map());
  const by = opens.get(s), id = to + '|' + yesOnly;
  if (by.has(id)) return by.get(id);
  let best = route(s, to);
  if (best && legal(s, best)) {
    let most = worth(s, best, yesOnly);
    for (const l of [...approaches(s, to)].sort((a, b) => price(s, a) - price(s, b))) { if (most === 2) break; const n = worth(s, l, yesOnly); if (n > most) { most = n; best = l; } }
  }
  by.set(id, best);
  return best;
}

// Ways to a door that costs more than the planks in hand, each with the part that can be laid today. The cheapest way comes first.
// A part that would end at somebody else's door is left out: it asks that person, and is no step on the way.
const starts = new WeakMap();
export function partWays(s, to) {
  if (!starts.has(s)) starts.set(s, new Map());
  const by = starts.get(s); if (by.has(to)) return by.get(to);
  const rich = { ...s, planks: 99 }, out = new Map(), first = route(s, to);
  for (const way of [...first ? [first] : [], ...approaches(rich, to)]) {
    let part = way; while (part.length && !legal(s, part)) part = part.slice(0, -1);
    if (part.length && part.length < way.length && !ask(s, part).w && !out.has(part.join())) out.set(part.join(), { part, way });
  }
  const list = [...out.values()]; by.set(to, list); return list;
}

// The projection includes rain, broken promises, the plank limit and the end of play.
const seen = new WeakMap(); // a drag renders often, and each reply asks Human Framework again
export function forecast(s, line, reply) {
  if (!seen.has(s)) seen.set(s, new Map());
  const by = seen.get(s), id = line + '|' + reply;
  if (!by.has(id)) by.set(id, dusk(s, line, reply));
  return by.get(id);
}
function dusk(s, line, reply) {
  const next = play(s, { line, reply }), ev = next.last.ev;
  const quiet = ev.includes('crown rose') ? 'rises' : ev.some(e => e.startsWith('rain')) ? 'wash' : ev.includes('kept') ? 'willKeep' : '';
  const effect = next.out === 'won' ? 'winsNow' : ev.includes('broke') ? 'willBreak' : next.out ? 'lastTurn' : !doomed(s) && doomed(next) ? 'tooLate' : quiet;
  return { next, effect, quiet }; // quiet: what a puzzle says in place of "no win is left"
}

// The fewest turns a win can still take. One person sits a turn, and the last crown wants a stranger for each other crown.
// Steps are never shorter than the distance on the map, so no line can beat this count.
export function fewestTurns(s) {
  const own = p => s.hs.filter(h => h.p === p && h.seat).length;
  const guestsLeft = [0, 1, 2].map(p => s.hs.filter(h => h.p === p && !h.left).length < NEED ? 99 : Math.max(0, NEED - own(p)));
  let least = 99;
  for (let set = 1; set < 8; set++) {
    const who = [0, 1, 2].filter(p => set >> p & 1); if (who.length !== s.L.goal) continue;
    const open = who.filter(p => !s.halls[p].seat), base = who.reduce((n, p) => n + guestsLeft[p], 0) + open.length;
    const extra = open.map(p => { // if this one sits last. His own idea answers it too, and takes a turn as well
      if (s.halls[p].used.includes('proud')) return 0;
      const close = s.hs.filter(h => h.seat && h.p !== p && dist(h.c, s.halls[p].c) <= s.L.court).length;
      return Math.max(0, Math.min(1, s.L.goal - 1 - close - who.reduce((n, q) => n + (q === p ? 0 : guestsLeft[q]), 0)));
    });
    least = Math.min(least, base + (open.length ? Math.min(...extra) : 0));
  }
  return least;
}
// Can the last turn still win? False only when every line that could do it was tried, or none can reach.
function lastChance(s) {
  const F = reach(s), j = joined(s), missing = s.L.goal - crowns(s), away = h => { const way = route(s, h.c); return !way || price(s, way) > s.planks; };
  const owed = s.hs.filter(h => h.due).map(h => s.hs[h.friend]);
  if (missing > 1 || missing === 1 && owed.some(f => !f.seat)) return false; // one line seats one person
  if (missing < 1) return !(s.halls.filter(h => h.seat && j[h.c] < 0 && away(h)).length > crowns(s) - s.L.goal || owed.some(f => (!f.seat || j[f.c] < 0) && away(f)));
  const shut = blocked(s), laid = new Set(s.table); let tried = 0;
  return s.halls.some((h, p) => {
    if (h.seat || s.hs.filter(g => g.p === p && g.seat).length < NEED || F(h.c) > s.planks) return false;
    if (!h.used.includes('proud') && s.hs.filter(g => g.seat && g.p !== p && dist(g.c, h.c) <= s.L.court).length < crowns(s)) return false;
    const path = [h.c], go = left => { // every line that ends at his door, drawn backwards
      if (++tried > 60000) return true; // too many to try: say nothing
      const c = path.at(-1);
      if (near[c].some(n => j[n] >= 0)) { const line = path.slice().reverse(); if (!reasons(s, { kind: 'hall', i: p, p }, line).length && legal(s, line) && play(s, { line, reply: '' }).out === 'won') return true; }
      for (const n of near[c]) if (!shut[n] && j[n] < 0 && !path.includes(n)) {
        const rest = left - (laid.has(n) ? 0 : s.t[n]); if (rest < 0 || F(n) - 1 > rest) continue;
        path.push(n); const won = go(rest); path.pop(); if (won) return true;
      }
      return false;
    };
    return go(s.planks - s.t[h.c]);
  });
}
const lost = new WeakMap();
export function doomed(s) { // no win is left. It is said only when it is certain
  if (!lost.has(s)) lost.set(s, s.out ? s.out === 'lost' : lostAlready(s) || fewestTurns(s) > s.L.turns - s.turn + 1 || s.turn === s.L.turns && !lastChance(s));
  return lost.get(s);
}
// None of these replies keeps a win. Certain for the replies, and it says nothing about another name or another way.
export const noneKeeps = (s, line, replies) => replies.every(reply => { const n = forecast(s, line, reply).next; return n.out ? n.out === 'lost' : doomed(n); });
// Is a win known from here: by the search, or on the last turn by a way the page can show? No is not a proof.
export const winKnown = (s, bots) => !!findWin(s, bots) || s.turn === s.L.turns && [...s.hs, ...s.halls].some(h => { const way = !h.seat && !h.left && opening(s, h.c); return way && legal(s, way) && worth(s, way) === 2; });
// Who loses the way to the well between two positions: guests (`cut`) and crowns who stay in their chair (`crowns`). And which crowns get up.
export function cutOff(from, next) {
  const a = joined(from), b = joined(next);
  return { cut: next.hs.map((h, i) => i).filter(i => next.hs[i].seat && b[next.hs[i].c] < 0 && !(from.hs[i].seat && a[from.hs[i].c] < 0)),
    crowns: [0, 1, 2].filter(p => next.halls[p].seat && b[next.halls[p].c] < 0 && !(from.halls[p].seat && a[from.halls[p].c] < 0)),
    rose: [0, 1, 2].filter(p => !next.halls[p].seat && (from.halls[p].seat || next.last.ev.includes('sit') && next.last.who?.kind === 'hall' && next.last.who.i === p)) };
}
// Is there a win from here? A yes is a line of play that was played to its end. A no only means that none was found.
export function findWin(s0, { lines, est }, width = 14) {
  let beam = [s0];
  while (beam.length) {
    const found = new Map();
    for (const s of beam) for (const line of lines(s)) { const a = ask(s, line); for (const reply of a.replies) {
      const n = turn(s, { line, reply }, undefined, a); if (n.out === 'won') return n; if (doomed(n)) continue;
      found.set([n.planks, n.table.slice().sort((x, y) => x - y), n.hs.map(h => [h.c, h.seat, h.due])].join('|'), [est(n), n]);
    } }
    beam = [...found.values()].sort((x, y) => x[0] - y[0]).slice(0, width).map(x => x[1]);
  }
  return null;
}
export const before = (s, k) => replay({ v: 1, setup: s.setup, moves: s.moves.slice(0, -k) });
