import { LANES, TOP, orders, council, obeys, swap, advance, wanting, canScore, theyScore, scheme } from './sim.js';
import { squad } from './people.js';

// Coaches. `careless` calls the first legal order for everyone.
// `obeys` and `careful` weigh the same next positions with the same sums;
// `obeys` pictures every player doing as told, `careful` asks them first.
// `keep` is `careful` until he leads. Then he makes no change and does not score: he keeps the ball
// and stays clear of their shot.
export function worth(s) {
  let v = 1000 * (s.goals[0] - s.goals[1]);
  const L = s.lane;
  if (s.side === 0) {
    const r = s.row[L], id = s.on[L];
    v += 40 + 22 * r;
    if (canScore(s, L)) v += 520;
    else if (s.opp[L] === r) v -= squad[id].gift === 'shield' ? 15 : 70;
    for (const l of LANES) if (l !== L && s.opp[l] !== s.row[l]) v += 6 + 5 * s.row[l] + (s.opp[l] < s.row[l] ? 12 : 0);
  } else {
    const c = s.opp[L], id = s.on[L];
    v -= 40 + 22 * (TOP - c);
    if (theyScore(s, L)) {
      const stop = s.row[L] - c === 1 && !s.booked[id] && s.en[id] > 0 && !squad[id].principles.includes('foul');
      v -= stop ? 170 : 520;
    } else if (s.row[L] === c) v += 45;
    for (const l of LANES) if (s.opp[l] < s.row[l]) v -= 16 * (s.row[l] - s.opp[l]) + (s.en[s.on[l]] ? 0 : 30);
  }
  for (const id of s.on) v += 9 * s.en[id] + (s.en[id] ? 0 : -25) + (wanting(s, id) ? -8 : 0);
  for (const id of s.bench) v += 3 * s.en[id];
  v += 16 * s.hearts.reduce((a, b) => a + b) - 25 * s.booked.reduce((a, b) => a + b) + 12 * s.subs;
  for (const id of s.on) if (s.sore[id] >= 0 && s.on.includes(s.sore[id])) v -= 12;
  return v;
}

// A coach thinks of a change when someone on the pitch is low, wants
// something, is sore at a team-mate or is booked, and the bench has legs.
export function* subs(s) {
  yield null;
  if (!s.subs) return;
  for (const l of LANES) {
    const id = s.on[l];
    if (s.en[id] > 1 && !wanting(s, id) && !s.booked[id] && !s.on.includes(s.sore[id])) continue;
    for (const b of s.bench.keys()) if (s.en[s.bench[b]] >= 2) yield [l, b];
  }
}

export function choose(s, bot = 'careful') {
  if (bot === 'careless') return { sub:null, calls:LANES.map(l => orders(s, l)[0]) };
  let best = -Infinity, pick = null;
  if (bot === 'keep' && s.goals[0] <= s.goals[1]) bot = 'careful';
  const value = bot === 'keep' ? next => worth({ ...next, goals:[0,0] }) + 10000 * (next.side === 0) - 15000 * (next.side === 1 && theyScore(next, next.lane))
    - 20000 * (next.goals[0] - s.goals[0]) - 40000 * (next.goals[1] - s.goals[1]) : worth;
  for (const sub of bot === 'keep' ? [null] : subs(s)) {
    const t = swap(s, sub);
    const said = bot === 'obeys' ? obeys(t) : council(t);
    // The coach who assumes obedience does not think about trust, so a breather is not in his book.
    const [A, B, C] = LANES.map(l => Object.keys(said[l]));
    for (const a of A) for (const b of B) for (const c of C) {
      const calls = [a, b, c];
      const v = value(advance(t, calls, said)) - (sub ? 1 : 0);
      if (v > best) { best = v; pick = { sub, calls }; }
    }
  }
  return pick;
}

// The talk between two season matches, for the measured seasons: a starter at no hearts, else a grudge between two starters, else the lowest starter.
export function talkFor(club) {
  const low = club.lineup.slice().sort((a, b) => club.hearts[a] - club.hearts[b])[0], sore = club.sore.findIndex((x, id) => club.lineup.includes(id) && club.lineup.includes(x));
  return club.hearts[low] === 0 ? ['heart', low] : sore >= 0 ? ['sore', sore] : club.hearts[low] < 3 ? ['heart', low] : null;
}

// The regular coach's play, pre-drawn each time: the carrier shoots in range,
// else passes to whoever is furthest up; the others run; nobody defends.
export function usual(s) {
  return LANES.map(l => {
    const list = orders(s, l);
    if (s.side === 0 && s.lane === l) {
      if (list.includes('shoot')) return 'shoot';
      return 'pass' + LANES.filter(x => x !== l).sort((a, b) => s.row[b] - s.row[a] || a - b)[0];
    }
    return s.side === 0 && list.includes('run') ? 'run' : 'hold';
  });
}

// Set pieces: every way to spend the plays that are left. `lines` returns how many first plays
// can still end well, out of how many there are, how many of those end it at once, and one that does.
// `change`: false leaves the bench out.
const every = function* (s, change = true) {
  const changes = [null];
  if (s.subs && change) for (const l of LANES) for (const b of s.bench.keys()) changes.push([l, b]);
  for (const sub of changes) {
    const t = swap(s, sub), said = council(t);
    const [A, B, C] = LANES.map(l => orders(t, l));
    for (const a of A) for (const b of B) for (const c of C) yield [{ sub, calls:[a, b, c] }, advance(t, [a, b, c], said)];
  }
};
const works = (s, change) => {
  if (s.outcome) return s.outcome === 'won';
  s.intent = scheme(s);
  for (const [, next] of every(s, change)) if (works(next, change)) return true;
  return false;
};
export function lines(s, change = true) {
  let wins = 0, total = 0, once = 0, first = null;
  for (const [move, next] of every(s, change)) {
    total++;
    if (works(next, change)) { wins++; once += next.outcome === 'won'; first ??= move; }
  }
  return { wins, total, once, first };
}
// A puzzle that no order can save any more. It stops at the first way out it finds.
export const gone = s => s.puzzle >= 0 && !s.outcome && !works({ ...s }, true);
// Would the coach who assumes yes have been right, had everyone done as told?
export function ifObeyed(s) {
  while (!s.outcome) {
    const move = choose(s, 'obeys'), t = swap(s, move.sub);
    s = advance(t, move.calls, obeys(t));
    if (!s.outcome) s.intent = scheme(s);
  }
  return s.outcome === 'won';
}
// One winning line for a set piece, as moves.
export function solve(s) {
  const out = [];
  while (!s.outcome) {
    let found = null;
    for (const [move, next] of every(s)) if (works(next)) { found = move; break; }
    if (!found) return null;
    out.push(found);
    const t = swap(s, found.sub);
    s = advance(t, found.calls, council(t));
    if (!s.outcome) s.intent = scheme(s);
  }
  return out;
}
