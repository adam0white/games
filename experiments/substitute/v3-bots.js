import { FAR, NEAR, slots, gift, TOP, orders, council, obeys, swap, advance, scheme, canScore, theyScore, inRange, row, dist, facing, line } from './v3.js';
// Coaches for the checks. None of them is a model of a person.

// How good a position is for us just before our orders. A goal is 1000.
// aware: the coach knows the five reasons (Kaan rests after a run, Efe near goal does not pass, Ela stays near a mate, no hearts no running).
export function worth(s, aware = true) {
  let v = 1000 * (s.goals[0] - s.goals[1]);
  if (s.side === 0) {
    const p = s.pos[s.k];
    v += 60 + 14 * row(p);
    const able = k => !aware || !(s.on[k] === 3 && s.ran[3]);
    const passes = x => !aware || (able(s.k) && !(s.on[s.k] === 0 && inRange(s, s.k)) && !(s.on[s.k] === 4 && dist(p, s.pos[x]) > NEAR) && s.sore[s.on[s.k]] !== s.on[x]);
    if (canScore(s)) v += able(s.k) ? 420 : 90;
    if (!able(s.k)) v -= 30;
    for (const k of slots(s)) if (k !== s.k) {
      const q = s.pos[k], l = line(p, q), clear = l && (gift(s, s.k) === 'vision' || !l.some(x => s.opp.includes(x)));
      v += 5 * row(q) + (clear ? 8 : 0) + (clear && passes(k) && canScore(s, k) ? 60 : 0);
    }
  } else {
    const c = s.opp[s.k];
    v -= 60 + 14 * (TOP - row(c));
    const can = k => s.en[s.on[k]] > 0 && (!aware || (s.hearts[s.on[k]] > 0 && !(s.on[k] === 3 && s.ran[3])));
    const tackle = slots(s).some(k => can(k) && dist(s.pos[k], c) === 1 && facing(s.pos[k], c, false));
    if (tackle) v += 70;
    if (theyScore(s)) v -= tackle ? 60 : 700;
    for (const k of slots(s)) v -= 6 * Math.max(0, row(s.pos[k]) - row(c)) ;
  }
  for (const id of s.on) v += 6 * Math.min(3, s.en[id]) - (s.en[id] ? 0 : 20);
  v += 16 * s.hearts.reduce((a, b) => a + b) + 12 * s.subs;
  for (const id of s.on) if (s.sore[id] >= 0 && s.on.includes(s.sore[id])) v -= 12;
  return v;
}
// Changes worth a look: off goes who has fewer than two stamina or a reason to refuse, on comes who has two.
export function* subs(s) {
  yield null;
  if (!s.subs) return;
  for (const k of slots(s)) {
    const id = s.on[k];
    if (s.en[id] > 1 && !(id === 2 && s.hearts[2] < FAR) && !s.on.includes(s.sore[id]) && s.hearts[id]) continue;
    for (const b of s.bench.keys()) if (s.en[s.bench[b]] >= 2) yield [k, b];
  }
}
// Every set of three orders once by what the three would really do: [calls, position after].
export function* every(s, said) {
  const lists = said.map(x => Object.keys(x)), n = lists.length, calls = [];
  function* go(k) {
    if (k === n) { yield [calls.slice(), advance(s, calls, said)]; return; }
    for (const o of lists[k]) if (isNaN(o) || !calls.slice(0, k).includes(o)) { calls[k] = o; yield* go(k + 1); }
    calls.length = k;
  }
  yield* go(0);
}
const DEEP = 40;
// The nearest stand-in for a new player: sees only the true result of this play, takes the best for goals, ball, ground and an open shot,
// and never uses the bench. dull: no orders do at least .15 better than standing still three times, so there was nothing worth calling.
const facts = s => 10 * (s.goals[0] - s.goals[1]) + (s.side ? -2 : 2) + row(s.side ? s.opp[s.k] : s.pos[s.k]) / 4 + (s.side ? (theyScore(s) ? -1.5 : 0) : canScore(s) ? 1.5 : 0);
// Equal plays: the first in the order hold, pass, shoot, squares, so it moves nobody without a reason. pick chooses among them instead when given.
export function look(s, pick = null) {
  const said = council(s), L = slots(s), lists = L.map(k => orders(s, k)), still = facts(advance(s, L.map(() => 'hold'), said));
  let best = still, same = [L.map(() => 'hold')];
  const go = calls => {
    if (calls.length < L.length) { for (const o of lists[calls.length]) go([...calls, o]); return; }
    const v = facts(advance(s, calls, said));
    if (v > best + 1e-9) { best = v; same = [calls]; } else if (pick && v > best - 1e-9) same.push(calls);
  };
  go([]);
  return { calls:same[pick ? pick(same.length) : 0], dull:best - still < .15 };
}
// ban: orders a coach never gives, to see what each kind of order is worth in a match.
const bans = {
  nosideways:(s, k, o) => !isNaN(o) && row(+o) === row(s.pos[k]) && +o !== (s.side ? s.opp[s.k] : -1),
  notackle:(s, k, o) => s.side === 1 && +o === s.opp[s.k],
  nopass:(s, k, o) => o.startsWith('pass'),
  solo:(s, k, o) => o.startsWith('pass') || (s.side === 0 && k !== s.k && o !== 'hold'),
};
// One play ahead; then the best 40 (half of them with a change, when there is one to make) are looked at one play further, with their real next arrows.
export function rank(s, ask = council, deep = 0, ban = null, bench = true) {
  const out = [], aware = ask === council;
  for (const sub of bench ? subs(s) : [null]) {
    const t = swap(s, sub), said = ask(t);
    for (const [calls, n] of every(t, said)) if (!ban || !calls.some((o, k) => ban(t, k, o))) out.push({ sub, calls, n, v:worth(n, aware) - (sub ? 1 : 0) });
  }
  out.sort((a, b) => b.v - a.v);
  if (!deep) return out;
  const plain = out.filter(o => !o.sub), top = plain.length < out.length ? [...plain.slice(0, deep / 2), ...out.filter(o => o.sub).slice(0, deep / 2)] : plain.slice(0, deep);
  for (const o of top) {
    if (o.n.outcome) { o.v += 1e4; continue; }
    const n = { ...o.n, intent:scheme(o.n) }, said = ask(n);
    let best = -1e9;
    for (const [calls, m] of every(n, said)) if (!ban || !calls.some((o, k) => ban(n, k, o))) best = Math.max(best, worth(m, aware));
    o.v = best + 1e4 - (o.sub ? 1 : 0);
  }
  return top.sort((a, b) => b.v - a.v);
}
// The orders the page would draw: shoot in range, else pass to the furthest man on a clear line, else dribble up; the others go up;
// without the ball the nearest goes at the ball. Each one is changed to what the player says he does.
export function usual(s) {
  return slots(s).map(k => {
    const list = orders(s, k), up = String(s.pos[k] + 4);
    if (s.side === 0 && s.k === k) {
      if (canScore(s)) return 'shoot';
      const x = slots(s).filter(x => x !== k && line(s.pos[k], s.pos[x]) && !line(s.pos[k], s.pos[x]).some(q => s.opp.includes(q))).sort((a, b) => s.pos[b] - s.pos[a])[0];
      return x !== undefined && row(s.pos[x]) >= row(s.pos[k]) ? 'pass' + x : list.includes(up) ? up : 'hold';
    }
    if (s.side === 0) return list.includes(up) ? up : 'hold';
    const c = s.opp[s.k], near = slots(s).slice().sort((a, b) => dist(s.pos[a], c) - dist(s.pos[b], c))[0];
    if (k !== near) return 'hold';
    return list.filter(o => !isNaN(o)).sort((a, b) => dist(+a, c) - dist(+b, c))[0] ?? 'hold';
  });
}
export function preset(s) {
  const said = council(s);
  return usual(s).map((o, k) => said[k][o].action === o ? o : said[k][said[k][o].action] ? said[k][o].action : 'hold');
}
// The lone walker: one player acts, nobody passes, the others stand still. Three plays ahead with their real arrows.
export function walk(s) {
  const go = (t, k, n) => {
    const said = council(t); let best = -1e9, call = null;
    for (const o of Object.keys(said[k])) if (!o.startsWith('pass') && !said[k][o].cause) {
      const calls = slots(t).map(j => j === k ? o : 'hold'), m = advance(t, calls, said), end = m.outcome || n === 1 || m.goals.join() !== t.goals.join();
      const v = end ? 100 * facts(m) + n : go({ ...m, intent:scheme(m) }, m.side ? k : m.k, n - 1).best;
      if (v > best) { best = v; call = calls; }
    }
    return { best, call };
  };
  return (s.side ? slots(s) : [s.k]).map(k => go(s, k, 3)).sort((a, b) => b.best - a.best)[0].call;
}
export function choose(s, bot = 'careful') {
  if (bot === 'walk') return { sub:null, calls:walk(s) };
  if (bot === 'nobench') return rank(s, council, DEEP, null, false)[0];
  if (bot === 'hold') return { sub:null, calls:slots(s).map(() => 'hold') };
  if (bot === 'careless') return { sub:null, calls:slots(s).map(k => orders(s, k)[1] ?? 'hold') };
  if (bot === 'usual') return { sub:null, calls:usual(s) };
  if (bot === 'preset') return { sub:null, calls:preset(s) };
  if (bot === 'new') return { sub:null, calls:look(s).calls };
  if (bot === 'one') return rank(s)[0];
  if (bot === 'obeys1') return rank(s, obeys)[0];
  if (bot === 'obeys') return rank(s, obeys, DEEP)[0];
  return rank(s, council, DEEP, bans[bot])[0];
}
