import { mulberry32, fnv1a } from '../kit/seed.js';
import { onDay } from '../kit/daily.js';
import { answer, squad, cost, HEARTS } from './people.js';
import { pieces } from './pieces.js';
export { pieces };

// Three lanes, four rows. Row 0 is our goal line, row 3 is theirs. A player
// keeps a lane and moves along it. Two players on the same row of a lane
// mark each other. Their next move is always shown before you call yours.
export const LANES = [0,1,2], TOP = 3, PLAYS = 14, HALF = 7, SUBS = 3, WANT = 4, CLOCK = 4;
// The rules a match is played by; a match keeps the ones it began with. 1: before the shot clock and the covering defender.
// A daily takes 2 from this day on, so no day already played has changed. Never move the date.
export const RULES = 2, RULES_FROM = '2026-12-26';
export const IDS = squad.map((_, i) => i);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Opponents. Never reorder: the daily fixture picks by index. The season has its own order below. `habit` is how
// each lane's defender moves when you have the ball: lunge onto your row,
// jockey one row goal-side until you are in range, sit on the edge of the
// box, mix (either of the first two), or read (jockey, but tight on a long shooter and deep against
// pace). slip: chance a defender stands still. sharp: chance their carrier
// picks what you cannot reach. join: how many of them run with the ball.
// threats: how many things their carrier is ready to do; he takes the first
// one you leave open. chase: behind, every one of them presses.
// pace, long: the lane of a star who runs two rows, or shoots from range.
export const teams = [
  { id:'sunday',  habit:['lunge','jockey','mix'],  slip:.25, sharp:.3, join:2, threats:3, chase:0, first:0, pace:-1, long:-1 },
  { id:'bus',     habit:['sit','mix','sit'],       slip:.05, sharp:.3, join:3, threats:2, chase:1, first:0, pace:0,  long:-1 },
  { id:'hounds',  habit:['lunge','mix','mix'],     slip:.25, sharp:.8, join:3, threats:2, chase:1, first:0, pace:2,  long:-1 },
  { id:'foxes',   habit:['mix','mix','jockey'],    slip:.1,  sharp:.8, join:3, threats:3, chase:0, first:0, pace:0,  long:-1 },
  { id:'mirrors', habit:['read','lunge','sit'],    slip:.1,  sharp:.8, join:3, threats:2, chase:1, first:0, pace:2,  long:-1 },
  { id:'crown',   habit:['read','jockey','lunge'], slip:0,   sharp:.5, join:3, threats:3, chase:0, first:0, pace:0,  long:2 },
];
export const TEAM_STEPS = [['', 6]];
// The season meets them in this order, easiest first as check.mjs measures it (places in `teams`).
export const season = [0,1,2,4,3,5];
export const traitList = ['cool','mend','brave','wind','heart'];   // one per player, in squad order

export const maxEnergy = (s, id) => squad[id].max + (id === 3 && s.traits.includes('wind') ? 1 : 0);
export const wanting = (s, id) => {
  const want = squad[id].want;
  if (want === 'leisure') return s.en[id] <= 1;
  if (want === 'safety') return s.hearts[id] < 2 && !(s.rules === 1 && s.traits.includes('brave'));
  return Boolean(want) && s.since[id] >= WANT + (id === 0 && s.traits.includes('cool') ? 2 : 0);
};
// Goals let in during play: the goal they start with in the second leg is not one of them.
export const conceded = s => s.goals[1] - (s.leg === 2 ? 1 : 0);
export const points = s => 400 * (s.goals[0] > s.goals[1]) + 100 * s.goals[0] - 60 * conceded(s)
  + 10 * s.hearts.reduce((a, b) => a + b) + 20 * s.subs;

// Each seed is a different meeting: their lanes are dealt in another order
// and one of their wide players may start deeper.
export const shift = s => s.seed % 3;
const OLD_FOXES = ['mix','jockey','jockey'];
export const habitOf = (s, l) => (s.rules === 1 && teams[s.team].id === 'foxes' ? OLD_FOXES : teams[s.team].habit)[(l + shift(s)) % 3];
export const starLane = (s, kind) => teams[s.team][kind] < 0 ? -1 : (teams[s.team][kind] + 3 - shift(s)) % 3;
function kickoff(s, side) {
  s.row = [1,1,1];
  s.opp = [2,2,2];
  if (s.seed % 4 === 1) s.opp[0] = 3;
  if (s.seed % 4 === 3) s.opp[2] = 3;
  s.side = side;
  s.lane = 1;
  s.poss = 0;
}

// leg 2: the return match of the season. They start a goal up.
export function start({ team = 0, seed = 1, day = '', hearts, sore, traits = [], on = [0,1,2], puzzle = -1, leg = 1, v = RULES } = {}) {
  let rules = v;
  if (![1, 2].includes(rules)) throw Error('Bad match');
  if (day) {
    if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) throw Error('Bad date');
    seed = fnv1a('substitute/v1/' + day);
    // The opponent comes from its own hash, so it is not tied to the lane deal the seed makes.
    team = fnv1a('substitute/v1/team/' + day) % onDay(teams, TEAM_STEPS, day).length;
    hearts = sore = undefined;
    traits = [];
    on = [0,1,2];
    puzzle = -1;
    leg = 1;
    rules = day >= RULES_FROM ? 2 : 1;
  }
  if (puzzle >= 0) return { ...setPiece(puzzle), rules };
  hearts ??= [1,1,1,1,1];
  sore ??= [-1,0,-1,-1,-1];           // Nil is sore at Efe when the season opens
  if (!teams[team] || ![1, 2].includes(leg) || seed !== (seed >>> 0) || !Array.isArray(on) || on.length !== 3 || new Set(on).size !== 3
    || !on.every(i => IDS.includes(i)) || hearts.length !== 5 || !hearts.every(h => Number.isInteger(h) && h >= 0 && h <= HEARTS)
    || sore.length !== 5 || !sore.every((x, i) => x === -1 || (IDS.includes(x) && x !== i && squad[i].principles.includes('snub')))
    || !Array.isArray(traits) || !traits.every(t => traitList.includes(t))) throw Error('Bad match');
  const s = {
    rules, team, seed, day, puzzle:-1, leg, traits:traits.slice(), turn:0, limit:PLAYS, goals:[0, leg - 1], subs:SUBS,
    on:on.slice(), bench:IDS.filter(i => !on.includes(i)),
    hearts:hearts.map((h, i) => Math.min(HEARTS, h + (i === 4 && traits.includes('heart') ? 1 : 0))), sore:sore.slice(),
    en:[], since:[2,1,0,0,0], booked:[0,0,0,0,0], read:[0,0,0,0,0], heard:[0,0,0,0,0], assist:-1,
    begin:{ hearts:hearts.slice(), sore:sore.slice(), on:on.slice() }, poss:0, moves:[], events:[], outcome:'',
  };
  s.en = IDS.map(i => maxEnergy(s, i));
  kickoff(s, teams[team].first);
  s.intent = scheme(s);
  return s;
}

// One idea runs the whole pitch: two players on the same row of a lane mark
// each other. You may shoot from their two rows when you are not marked.
// A long shooter may also shoot from one row further out when his marker is
// two or more rows away.
export const canScore = (s, l) => {
  const r = s.row[l], o = s.opp[l];
  return (r >= 2 && o !== r) || (r === 1 && o === 3 && squad[s.on[l]].gift === 'long');
};
export const theyScore = (s, l) => {
  const c = s.opp[l], r = s.row[l];
  return (c <= 1 && r !== c) || (c === 2 && r === 0 && starLane(s, 'long') === l);
};

// A defender whose man can reach the goal line in one play drops there half the time, with or without the ball: from
// row 2, or from row 1 for a sprinter with the legs for it. So the next run is not always free. Its own dice: the
// other draws of the plan stay as they were.
const inReach = (s, l) => s.row[l] === TOP - 1 || (s.row[l] === TOP - 2 && squad[s.on[l]].gift === 'pace' && s.en[s.on[l]] >= cost.sprint);
export const covers = (s, l) => s.rules === 2 && s.puzzle < 0 && s.side === 0 && inReach(s, l)
  && mulberry32(fnv1a('cover/' + s.seed + '/' + s.turn + '/' + l))() < .5;

// ----- their side: a plan made from what stands on the pitch now, then shown -----
export function scheme(s) {
  const T = teams[s.team];
  const rnd = mulberry32(fnv1a(s.seed + '/' + s.team + '/' + s.turn + '/' + s.goals.join('-') + '/' + (s.puzzle < 0 ? 'm' : 'p')));
  const moves = [0,0,0];
  let act = null, to = -1;
  if (s.side === 0) {
    for (const l of LANES) {
      const o = s.opp[l], m = s.row[l], r = rnd(), gift = squad[s.on[l]].gift;
      let habit = habitOf(s, l);
      if (habit === 'mix') habit = r < .5 ? 'lunge' : 'jockey';
      if (l === s.lane && (habit !== 'sit' || s.goals[1] < s.goals[0])) habit = 'lunge';   // someone always goes to the ball
      if (T.chase && s.goals[1] < s.goals[0]) habit = 'lunge';                             // behind, a chasing side presses everyone
      if (habit === 'read') habit = gift === 'long' ? 'lunge' : gift === 'pace' && m <= 1 ? 'sit' : 'jockey';
      let target = habit === 'lunge' ? m : habit === 'sit' ? Math.max(2, m) : m < 2 ? m + 1 : m;
      if (covers(s, l)) target = TOP;
      moves[l] = rnd() < T.slip ? 0 : Math.sign(target - o);
    }
    return { moves, act, to };
  }
  const L = s.lane, c = s.opp[L];
  const fast = starLane(s, 'pace'), stride = l => fast === l ? 2 : 1;
  // Runners: the nearest `join` of them push on with the ball, the rest hold a line.
  const runners = LANES.filter(l => l !== L).sort((a, b) => s.opp[a] - s.opp[b] || a - b).slice(0, T.join - 1);
  for (const l of LANES) if (l !== L) moves[l] = runners.includes(l) ? -Math.min(stride(l), s.opp[l]) : Math.sign(2 - s.opp[l]);
  if (theyScore(s, L)) return { moves, act:'shoot', to };
  // What can the coach reach? A sharp side goes where the answer is no:
  // past a marker with no legs left, or two rows clear of him.
  const reach = (l, row) => Math.abs(s.row[l] - row) <= (s.en[s.on[l]] > 0 ? 1 : 0);
  const options = [];
  if (c > 0) {
    const end = Math.max(0, c - stride(L));
    options.push({ act:'dribble', to:-1, safe:!reach(L, end), gain:TOP - end, now:s.row[L] !== end, step:end - c });
  }
  for (const l of LANES) if (l !== L) {
    const end = clamp(s.opp[l] + moves[l], 0, TOP);
    options.push({ act:'pass', to:l, safe:!reach(l, end), gain:TOP - end + (s.row[l] > end ? 2 : 0), now:s.row[l] !== end });
  }
  if (!options.length) options.push({ act:'hold', to:-1, safe:!reach(L, c), gain:0, now:s.row[L] !== c });
  const sharp = rnd() < T.sharp;
  const rank = o => (sharp && o.safe ? 100 : 0) + (o.now ? 20 : 0) + o.gain * 4 + rnd() * (sharp ? 2 : 14);
  const opts = options.map(o => [rank(o), o]).sort((a, b) => b[0] - a[0]).slice(0, T.threats)
    .map(([, o]) => ({ act:o.act, to:o.to, step:o.step || 0 }));
  return { moves, act:null, to:-1, opts };
}
// Which of his ready moves does their carrier take, given where you end up?
// The first that you left open; if none is open he tries the first anyway.
export function theirPick(s, rows) {
  const { opts, moves } = s.intent, L = s.lane, c = s.opp[L];
  if (!opts) return s.intent;
  const open = o => {
    if (o.act === 'pass') return rows[o.to] !== clamp(s.opp[o.to] + moves[o.to], 0, TOP);
    const end = c + o.step;
    return rows[L] !== end && !(o.step === -1 && s.row[L] < c && rows[L] > end);
  };
  // Nothing open: he keeps it if he is free himself, else he forces the first.
  return opts.find(open) || (rows[L] !== c ? { act:'hold', to:-1, step:0 } : opts[0]);
}

// ----- your side -----
// `rest` is on offer only to a player at no hearts, and it uses up one of the three changes.
export const canRest = (s, l) => s.hearts[s.on[l]] === 0 && s.subs > 0;
export const orders = (s, l) => canRest(s, l) ? [...plain(s, l), 'rest'] : plain(s, l);
function plain(s, l) {
  const id = s.on[l], r = s.row[l], pace = squad[id].gift === 'pace';
  if (s.side === 0 && s.lane === l) {
    return [...LANES.filter(x => x !== l).map(x => 'pass' + x), ...(r >= 2 || (r === 1 && squad[id].gift === 'long') ? ['shoot'] : []),
      ...(r < TOP ? ['dribble'] : []), ...(pace && r <= 1 ? ['sprint'] : []), 'hold'];
  }
  if (s.side === 0) return [...(r < TOP ? ['run'] : []), ...(pace && r <= 1 ? ['sprint'] : []), ...(r > 0 ? ['drop'] : []), 'hold'];
  return [...(r < TOP ? ['run'] : []), ...(r > 0 ? ['drop'] : []), ...(pace && r >= 2 ? ['sprint'] : []), 'hold',
    ...(s.lane === l && r - s.opp[l] === 1 && !s.booked[id] ? ['foul'] : [])];
}
export const step = (s, order) => order === 'run' || order === 'dribble' ? 1 : order === 'drop' ? -1
  : order === 'sprint' ? (s.side === 0 ? 2 : -2) : 0;
export function context(s, l) {
  const id = s.on[l], options = plain(s, l), wants = wanting(s, id);
  const wary = wants && squad[id].want === 'safety';
  return { id, hearts:s.hearts[id], en:s.en[id], wanting:wants, sore:s.on.indexOf(s.sore[id]), options,
    far:wary ? options.filter(o => step(s, o) > 0 && s.row[l] + step(s, o) >= (s.traits.includes('brave') ? TOP : 2)) : [] };
}
// What each of the three would really do with each order. Asked before the whistle.
export function council(s) {
  return LANES.map(l => {
    const ctx = context(s, l), said = Object.fromEntries(ctx.options.map(o => [o, answer(ctx, o)]));
    // The Breather is put to the player as an order of its own. It is not among the things they may do instead of
    // another order: nobody spends one of your changes unasked.
    // Under the old rules it was their answer to being told to hold.
    if (canRest(s, l) && s.rules === 1) said.rest = said.hold.action === 'hold' ? { ...said.hold, action:'rest' } : said.hold;
    else if (canRest(s, l)) said.rest = answer({ ...ctx, options:[...ctx.options, 'rest'] }, 'rest');
    return said;
  });
}
export const obeys = s => LANES.map(l => Object.fromEntries(plain(s, l).map(o => [o, { action:o, verdict:'assented', reason:'' }])));

export function swap(s, sub) {
  if (!sub) return s;
  const [l, b] = sub;
  if (!s.subs || !LANES.includes(l) || !s.bench[b] && s.bench[b] !== 0) throw Error('Bad substitution');
  const out = s.on[l], on = s.on.slice(), bench = s.bench.slice(), hearts = s.hearts.slice();
  on[l] = bench[b];
  bench[b] = out;
  if (s.en[out] >= 2) hearts[out] = Math.max(0, hearts[out] - 1);   // taken off fresh: "Why me?"
  return { ...s, on, bench, hearts, subs:s.subs - 1 };
}

// One play. `calls` are your three orders, `replies` what each player answers.
// Order of events: hard tackle, shots (from where everyone stands), moves,
// the pass, then any carrier caught on a marker's row.
export function advance(s0, calls, replies) {
  const s = { ...s0, row:s0.row.slice(), opp:s0.opp.slice(), goals:s0.goals.slice(), en:s0.en.slice(),
    hearts:s0.hearts.slice(), since:s0.since.slice(), sore:s0.sore.slice(), booked:s0.booked.slice(), read:s0.read.slice(), heard:s0.heard.slice() };
  const acts = LANES.map(l => replies[l][calls[l]].action), ev = [];
  s.assist = -1;
  const moves = s0.intent.moves.slice();
  let act = s0.intent.act, to = s0.intent.to, held = false, scored = -1;
  const lost = [0,0,0];
  const L = s0.lane, mine = s0.side === 0;
  if (!mine && acts[L] === 'foul') {
    // A foul stops the play dead: no shot, no pass, and he is pushed back a row. They keep the ball.
    s.booked[s.on[L]] = 1; act = null; held = true;
    s.opp[L] = Math.min(TOP, s.opp[L] + 1);
    ev.push(['foul', L]);
  }
  if (mine && acts[L] === 'shoot') {
    if (canScore(s, L)) scored = 0;
    else { s.side = 1; held = true; lost[L] = 1; ev.push(['block', L, 0]); }
  } else if (!mine && act === 'shoot') {
    if (theyScore(s, L)) scored = 1;
    else { s.side = 0; held = true; ev.push(['block', L, 1]); }
  }
  if (scored < 0) {
    for (const l of LANES) s.row[l] = clamp(s.row[l] + step(s0, acts[l]), 0, TOP);
    if (!mine && !held && act !== 'shoot') {
      const pick = theirPick(s0, s.row);
      act = pick.act; to = pick.to;
      if (act === 'dribble') moves[L] = pick.step;
    }
    if (!held || mine) for (const l of LANES) s.opp[l] = clamp(s.opp[l] + moves[l], 0, TOP);
    if (!held && mine && acts[L].startsWith('pass')) {
      const x = Number(acts[L][4]);
      if (s.opp[x] === s.row[x] && squad[s.on[L]].gift !== 'vision') { s.side = 1; lost[L] = 1; ev.push(['cut', L, x, 0]); }
      else {
        ev.push(['pass', L, x, 0]);
        if (acts[L] === calls[L]) s.assist = s.on[L];
        if (s.sore[s.on[x]] === s.on[L]) { s.sore[s.on[x]] = -1; ev.push(['mend', x, L]); }
      }
      s.lane = x;
    } else if (!held && !mine && act === 'pass') {
      if (s.row[to] === s.opp[to]) { s.side = 0; ev.push(['cut', L, to, 1]); }
      else ev.push(['pass', L, to, 1]);
      s.lane = to;
    } else if (!held && (s.row[L] === s.opp[L]
      // A dribbler who swaps rows with the man coming at him has run into him. A two-row burst goes past.
      || (mine ? acts[L] === 'dribble' && s0.opp[L] > s0.row[L] && s.opp[L] < s.row[L]
        : act === 'dribble' && moves[L] === -1 && s0.row[L] < s0.opp[L] && s.row[L] > s.opp[L]))) {
      if (mine && !(acts[L] === 'hold' && squad[s.on[L]].gift === 'shield')) { s.side = 1; lost[L] = 1; ev.push(['tackle', L, 0]); }
      else if (!mine) { s.side = 0; ev.push(['tackle', L, 1]); }
      else ev.push(['shield', L]);
    }
  }
  // Legs, wants and grudges.
  for (const l of LANES) {
    const id = s.on[l], a = acts[l];
    if (scored < 0) s.en[id] = Math.max(0, s.en[id] - cost[a]);
    s.since[id] = (id === 0 && a === 'shoot') || (id === 1 && (a === 'dribble')) ? 0 : s.since[id] + 1;
    const call = calls[l], reply = replies[l][call];
    if (call.startsWith('pass') && a !== call && !a.startsWith('pass')) {
      const x = s.on[Number(call[4])];
      if (squad[x].principles.includes('snub') && s.sore[x] !== id) { s.sore[x] = id; ev.push(['snub', Number(call[4]), l]); }
    }
    // Trust: a call that gives a player what they were after, once a match.
    const want = squad[id].want;
    if (!s.read[id] && wanting(s0, id) && a === call && call === ({ esteem:'shoot', autonomy:'dribble', leisure:'hold' })[want]) {
      s.read[id] = 1;
      s.hearts[id] = Math.min(HEARTS, s.hearts[id] + 1);
      ev.push(['read', l]);
    }
    if (lost[l] && a === call) { s.hearts[id] = Math.max(0, s.hearts[id] - 1); ev.push(['doubt', l]); }
    // A call the player had already turned down: they do not feel heard.
    if (a !== call && s.hearts[id] > 0) { s.hearts[id]--; ev.push(['unheard', l]); }
    // A player who has stopped running for you is given a breather: heard at last. It costs a change.
    if (a === 'rest' && s.subs > 0) { s.subs--; s.heard[id]++; s.hearts[id] = 1; ev.push(['heard', l]); }
    // A goal from your call wins over the scorer, and whoever you had pass it to them.
    if (scored === 0 && a === call && (l === L || id === s0.assist)) { s.hearts[id] = Math.min(HEARTS, s.hearts[id] + 1); ev.push(['won', l]); }
  }
  for (const id of s.bench) {
    s.en[id] = Math.min(maxEnergy(s, id), s.en[id] + 1);
    s.since[id] = 0;
    s.sore[id] = -1;
  }
  if (scored >= 0) {
    s.goals[scored]++;
    if (scored === 0 && s.traits.includes('mend')) s.sore = s.sore.map(() => -1);   // a goal ends every grudge
    ev.push(['goal', L, scored]);
    kickoff(s, 1 - scored);
  }
  s.turn++;
  // The shot clock: the side that ends CLOCK plays in a row with the ball and no goal gives it up where it is.
  // Half-time kicks off anew anyway, so no whistle then. Nobody moves and no heart is lost.
  if (s.rules === 2 && s.puzzle < 0 && scored < 0) {
    s.poss = s.side === s0.side ? s0.poss + 1 : 0;
    if (s.poss === CLOCK && s.turn !== HALF) {
      ev.push(['late', s.lane, s.side]);
      s.side = 1 - s.side;
      s.poss = 0;
    }
  }
  if (s.puzzle < 0 && s.turn === HALF) {           // half-time: legs back, and the other side kicks off
    for (const id of s.on) s.en[id] = Math.min(maxEnergy(s, id), s.en[id] + 1);
    kickoff(s, 1 - teams[s.team].first);
    ev.push(['half']);
  }
  s.events = ev;
  s.acts = acts;
  s.their = { act, to, moves };
  if (s.puzzle >= 0) {
    const done = s.aim === 'win' ? !s.goals[1] && s.side === 0 : s.goals[0] > 0;      // their goal gives us the kick-off: that is not winning the ball
    s.outcome = done ? 'won' : s.goals[1] || s.turn === s.limit ? 'lost' : '';
  }
  else if (s.turn === s.limit) s.outcome = s.goals[0] > s.goals[1] ? 'won' : s.goals[0] < s.goals[1] ? 'lost' : 'drew';
  return s;
}

// move: { sub:[lane, benchSlot] | null, calls:[order, order, order] }
export function play(s, move) {
  if (s.outcome || !move || !Array.isArray(move.calls) || move.calls.length !== 3) throw Error('Invalid play');
  const t = swap(s, move.sub || null);
  if (!LANES.every(l => orders(t, l).includes(move.calls[l]))) throw Error('Invalid play');
  const next = advance(t, move.calls, council(t));
  next.moves = [...s.moves, { sub:move.sub ? move.sub.slice() : null, calls:move.calls.slice() }];
  next.intent = next.outcome ? { moves:[0,0,0], act:null, to:-1 } : scheme(next);
  return next;
}

export function save(s) {
  return { v:s.rules, team:s.team, seed:s.seed, day:s.day, puzzle:s.puzzle, ...(s.leg === 2 ? { leg:2 } : {}), traits:s.traits, ...s.begin, moves:s.moves };
}
// `v` is the rules it was played by, so an old record still replays to the same end.
export function replay(record) {
  if (![1, 2].includes(record?.v) || !Array.isArray(record.moves) || record.moves.length > PLAYS) throw Error('Bad record');
  return record.moves.reduce(play, start(record));
}

// ----- set pieces: a fixed moment; before the plays run out, score, or with the aim 'win' take the ball off them -----
// [team, seed, plays, ball lane, our rows, their rows, on, legs, hearts, plays since each got their way, sore, aim ('score' when left out)]
export function setPiece(n, def = pieces[n]) {
  if (!def) throw Error('Bad set piece');
  const [team, seed, limit, lane, row, opp, on, en, hearts, since, sore, aim = 'score'] = def;
  const s = {
    rules:RULES, team, seed, day:'', puzzle:n, aim, leg:1, traits:[], turn:0, limit, goals:[0,0], subs:1, side:aim === 'win' ? 1 : 0, lane,
    row:row.slice(), opp:opp.slice(), on:on.slice(), bench:IDS.filter(i => !on.includes(i)),
    hearts:hearts.slice(), sore:sore.slice(), en:en.slice(), since:since.slice(), booked:[0,0,0,0,0], read:[0,0,0,0,0], heard:[0,0,0,0,0], assist:-1,
    begin:{ hearts:hearts.slice(), sore:sore.slice(), on:on.slice() }, poss:0, moves:[], events:[], outcome:'',
  };
  s.intent = scheme(s);
  return s;
}
