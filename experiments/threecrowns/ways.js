// One open route per approach, plus ways that avoid exposed water.
// These are suggestions. A player can always draw a different line.
import { near, joined, route, legal, price, ask, play, lostAlready } from './sim.js';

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
  const effect = next.out === 'won' ? 'winsNow' : ev.includes('broke') ? 'willBreak'
    : next.out ? 'lastTurn' : !lostAlready(s) && lostAlready(next) ? 'tooLate'
    : ev.some(e => e.startsWith('rain')) ? 'wash' : ev.includes('kept') ? 'willKeep' : '';
  return { next, effect };
}
