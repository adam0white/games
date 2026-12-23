import { slots, gift, council, obeys, advance, scheme, canScore, kind, row, orders, reply } from './v3.js';
import { every } from './v3-bots.js';
// Full search of a puzzle. The last play can only be a shot, so the last level needs no search: it asks the one with the ball.
export const ideas = {
  sideways:(s, n) => slots(s).some(k => n.pos[k] !== s.pos[k] && row(n.pos[k]) === row(s.pos[k]) && !n.events.some(e => e.t === 'tackle' && e.k === k)),
  tackle:(s, n) => n.events.some(e => e.t === 'tackle'),
  arrow:(s, n) => n.events.some(e => e.t === 'stop'),             // stand on their ball arrow
  body:(s, n) => n.events.some(e => e.t === 'held'),              // stand in the way of a runner
  back:(s, n) => n.events.some(e => e.t === 'pass' && row(n.pos[e.x]) < row(s.pos[e.k])),
  through:(s, n) => n.events.some(e => e.t === 'pass' && s.on[e.k] === 1 && e.through),
  shield:(s, n) => n.events.some(e => e.t === 'shield'),
  sprint:(s, n) => slots(s).some(k => kind(s, k, n.acts[k]) === 'sprint'),
  no:(s, n, calls) => calls.some((c, k) => c !== n.acts[k]),       // give an order you know is refused
};
const key = s => [s.pos, s.opp, s.side, s.k, s.on.map(i => Math.min(3, s.en[i]) + '' + s.hearts[i] + s.sore[i] + s.ran[i])].join('|');
export function solver(ask = council, ban = null) {
  const memo = new Map();
  const shot = s => s.side === 0 && canScore(s) && (ask === obeys ? true : orders(s, s.k).some(o => reply(s, s.k, o).action === 'shoot' && (ban !== 'no' || o === 'shoot')));
  // Can we still score in n plays? A position whose arrows are not drawn yet gets them here.
  const win = (s, n) => {
    if (n < 1 || s.outcome) return s.outcome === 'won';
    if (shot(s)) return true;
    if (n === 1) return false;
    const k = key(s) + '#' + n;
    let r = memo.get(k);
    if (r === undefined) {
      r = false;
      // Two plays left: any set of orders after which we can shoot. No need to list the positions once each.
      if (n === 2) { const t = { ...s, limit:99, intent:s.intentOf === s.turn ? s.intent : scheme(s) }; for (const [calls, m] of every(t, ask(t))) if (m.side === 0 && !m.goals[1] && canScore(m) && !(ban && ideas[ban](t, m, calls)) && shot(m)) { r = true; break; } memo.set(k, r); return r; }
      for (const [, m] of kids(s)) if (win(m, n - 1)) { r = true; break; } memo.set(k, r); }
    return r;
  };
  function* kids(s) {
    const t = { ...s, limit:99, intent:s.intentOf === s.turn ? s.intent : scheme(s), intentOf:s.turn };
    const seen = new Set();
    for (const [calls, n] of every(t, ask(t))) {
      if (n.goals[1] || (ban && ideas[ban](t, n, calls))) continue;
      const k = key(n);
      if (seen.has(k)) continue;
      seen.add(k); yield [calls, n];
    }
  }
  return { win, kids, shot };
}
// All first plays, one for each different position they lead to.
export function firsts(s, n, ask = council) { const S = solver(ask), out = []; for (const [calls, m] of S.kids(s)) out.push({ calls, m, ok:S.win(m, n - 1) }); return out; }
export function least(s, max, ask = council, ban = null) { const S = solver(ask, ban); for (let n = 1; n <= max; n++) if (S.win(s, n)) return n; return 0; }
export function solution(s, n) {
  const S = solver(), out = [];
  while (n > 0) {
    if (S.shot(s)) { const said = council(s), o = orders(s, s.k).find(o => said[s.k][o].action === 'shoot'); out.push(s.on.map((_, k) => k === s.k ? (said[s.k].shoot?.action === 'shoot' ? 'shoot' : o) : 'hold')); return out; }
    // The plainest line to show a player: nobody refuses, then the fewest orders. (kids keeps one set of orders a position, so ask again.)
    const said = council(s), cost = ([c]) => 10 * c.filter((o, k) => said[k][o].action !== o).length + c.filter(o => o !== 'hold').length;
    const c = [...every({ ...s, limit:99 }, said)].filter(([, m]) => !m.goals[1] && S.win(m, n - 1)).sort((a, b) => cost(a) - cost(b))[0];
    if (!c) return null;
    out.push(c[0]); s = { ...c[1], outcome:'', intent:scheme(c[1]) }; n--;
  }
  return out;
}
