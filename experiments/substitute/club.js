import { save, play, replay, start, setPiece, swap, council, points, conceded, orders, step, covers, teams, season, pieces, traitList, LANES, TOP, IDS } from './sim.js';
import { usual } from './bots.js';
import { HEARTS } from './people.js';

// What the page does around a match, without a page: the save, the crediting of a finished match,
// what is drawn for you before a play, and small timing rules. Pure, so check.mjs runs it in Node.

// ----- the save -----
export const cupList = ['cupSeason','cupClean','cupBench','cupHearts','cupPieces','cupDaily','cupPeace','cupFour','cupLeg','cupBack'];
export const slotOf = record => record.day ? 'daily' : record.puzzle >= 0 ? 'pieces' : 'season';
// The seed moves on when a season match ends, so a season match with a lower one was already ended in another tab.
export const past = (data, record) => slotOf(record) === 'season' && record.seed < data.seed;
// A season or daily match from before the shot clock (v:1) cannot be played on. A puzzle can: it has neither new rule.
const real = r => r && typeof r === 'object' && Array.isArray(r.moves) ? r : null;
const current = r => !real(r) || r.v === 2 ? real(r) : slotOf(r) === 'pieces' ? { ...r, v:2 } : null;
export const dropped = stored => [stored?.current, ...Object.values(stored?.open ?? {})].some(r => real(r) && !current(r));
// Who can be played in the season: the first side, the one after a beaten side, and any side that was ever open.
const idAt = place => teams[season[place]].id;
// Places 6 to 11 are the second leg: the same sides in the same order. It opens when every side has been beaten once.
export const SIDES = season.length, PLACES = 2 * SIDES;
export const secondLeg = data => data.beaten.length === SIDES;
export const placeOf = s => season.indexOf(s.team) + (s.leg === 2 ? SIDES : 0);
export const canPlay = (data, place) => place >= SIDES ? secondLeg(data) && (place === SIDES || data.again.includes(idAt(place - SIDES - 1)) || data.again.includes(idAt(place - SIDES)))
  : place === 0 || data.beaten.includes(idAt(place - 1)) || [...data.beaten, ...data.opened].includes(idAt(place));
export const nextPlace = data => {
  const done = secondLeg(data) ? data.again : data.beaten, i = season.findIndex((_, n) => !done.includes(idAt(n)));
  return (i < 0 ? SIDES - 1 : i) + (secondLeg(data) ? SIDES : 0);
};
// Two lists of puzzles by what they ask for, each in its own order: places in `pieces`, which is also how a save names them.
// `win` (take the ball off them) opens after the first season match, won or lost.
export const aimOf = n => pieces[n][11] ?? 'score';
export const lists = { score:[...pieces.keys()].filter(n => aimOf(n) === 'score'), win:[...pieces.keys()].filter(n => aimOf(n) === 'win') };
export const solvedIn = (data, aim) => lists[aim].filter(n => data.solved.includes(n)).length;
export const winOpen = data => data.seed > 1 || data.wins > 0 || solvedIn(data, 'win') > 0;
export const canSolve = (data, n) => {
  const all = lists[aimOf(n)], at = all.indexOf(n);
  return (aimOf(n) === 'score' || winOpen(data)) && (at === 0 || data.solved.includes(all[at - 1]) || data.solved.includes(n));
};
export const firstLeft = (data, aim) => lists[aim].find(n => !data.solved.includes(n)) ?? lists[aim][0];
// Where the Puzzles button leads: the first unsolved one, the older list first.
export const nextPiece = data => firstLeft(data, solvedIn(data, 'score') === lists.score.length && winOpen(data) && solvedIn(data, 'win') < lists.win.length ? 'win' : 'score');
const list = (v, ok, fallback) => Array.isArray(v) && ok(v) ? v : fallback;
const count = v => Number.isInteger(v) && v > 0 ? v : 0;
const five = v => Array.isArray(v) && v.length === 5;
// This season so far, for its ending. whole: false when it began before this was counted, so no totals are claimed.
const newTale = (whole = true) => ({ whole, played:0, won:0, us:0, them:0, goals:[0,0,0,0,0], mends:[0,0,0,0,0] });
const goodTale = t => Boolean(t) && typeof t === 'object' && [t.goals, t.mends].every(v => five(v) && v.every(Number.isInteger)) && [t.played, t.won, t.us, t.them].every(Number.isInteger);
export function load(stored) {
  const data = { v:1, beaten:[], opened:[], seed:1, best:{}, hearts:[1,1,1,1,1], sore:[-1,0,-1,-1,-1], lineup:[0,1,2], traits:[], cups:[],
    solved:[], efe:0, mends:0, wins:0, days:[], again:[], stars:[], talk:false, notes:null, tale:null, finale:null, open:{}, last:null, ...(stored?.v === 1 ? structuredClone(stored) : {}) };
  const known = v => v.every(id => teams.some(T => T.id === id));
  data.beaten = list(data.beaten, known, []);
  data.opened = list(data.opened, known, []);
  data.again = list(data.again, known, []);
  data.stars = list(data.stars, known, []);
  // Before the season had its own order, `unlocked` counted beaten sides in the order of `teams`; the next one was open.
  // A tab still running the old page may write it again, so it is folded in whenever it is there.
  if (count(data.unlocked)) {
    data.beaten = union(data.beaten, teams.slice(0, data.unlocked).map(T => T.id));
    data.opened = union(data.opened, teams.slice(data.unlocked, data.unlocked + 1).map(T => T.id));
  }
  delete data.unlocked;
  if ((data.seed >>> 0) !== data.seed) data.seed = 1;
  if (!data.best || typeof data.best !== 'object') data.best = {};
  data.hearts = list(data.hearts, v => v.length === 5 && v.every(h => [0,1,2,3].includes(h)), [1,1,1,1,1]);
  data.sore = list(data.sore, v => v.length === 5 && v.every((x, i) => x === -1 || (i < 2 && x !== i && x >= 0 && x < 5)), [-1,-1,-1,-1,-1]);
  data.lineup = list(data.lineup, v => v.length === 3 && new Set(v).size === 3 && v.every(i => i >= 0 && i < 5), [0,1,2]);
  data.traits = list(data.traits, v => v.every(x => traitList.includes(x)), []);
  data.cups = list(data.cups, v => v.every(x => cupList.includes(x)), []);
  data.solved = list(data.solved, v => v.every(Number.isInteger), []);
  data.days = list(data.days, v => v.every(x => typeof x === 'string'), []);
  for (const k of ['efe','mends','wins']) data[k] = count(data[k]);
  data.talk = data.talk === true;
  if (!five(data.notes) || !data.notes.every(n => Array.isArray(n) && noteList.includes(n[0]))) data.notes = null;
  if (!goodTale(data.tale)) data.tale = newTale(data.seed === 1);
  if (!goodTale(data.finale) || ![1, 2].includes(data.finale.leg)) data.finale = null;
  // A match in progress: one place for each mode. Before 2026-12-22 there was one place for all, `current`.
  data.open = Object.fromEntries(['season','pieces','daily'].map(m => [m, current(data.open?.[m])]));
  if (current(data.current)) data.open[slotOf(data.current)] = current(data.current);
  delete data.current;
  if (data.open.season && past(data, data.open.season)) data.open.season = null;
  return data;
}
// Another tab may have written since this one read. Nothing earned is ever lost: the higher count, the union of
// lists. What changes from match to match comes from whoever has finished more season matches, the store on a tie.
// `stuck`: this tab's last write failed, so on a tie its own copy is the newer one.
const most = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => [k, Math.max(a[k] || 0, b[k] || 0)]));
const union = (a, b) => [...new Set([...a, ...b])];
export function merge(mine, stored, stuck = false) {
  if (!stored) return mine;
  const season = stored.seed > mine.seed || (stored.seed === mine.seed && !stuck) ? stored : mine, now = stuck ? mine : stored;
  const out = { ...mine, ...stored, best:most(mine.best, stored.best), open:{ ...now.open }, last:now.last };
  for (const k of ['seed','hearts','sore','lineup','talk','notes','tale','finale']) out[k] = season[k];
  for (const k of ['efe','mends','wins']) out[k] = Math.max(mine[k], stored[k]);
  for (const k of ['beaten','opened','again','stars','traits','cups','solved','days']) out[k] = union(stored[k], mine[k]);
  return out;
}

// ----- what a match held, counted by playing it once more -----
export function recount(record) {
  const none = () => [0,0,0,0,0];
  const n = { goals:none(), called:none(), made:none(), legs:none(), no:none(), off:none(), lost:none(), rest:none(), plays:none(), mended:none(), mends:0 };
  let walk = start(record);
  for (const move of record.moves) {
    const from = swap(walk, move.sub), said = council(from), out = move.sub ? walk.on[move.sub[0]] : -1;
    if (out >= 0 && walk.en[out] >= 2) n.off[out]++;
    walk = play(walk, move);
    for (const l of LANES) {
      const reply = said[l][move.calls[l]];
      n.plays[from.on[l]]++;
      if (reply.action !== move.calls[l]) n[reply.reason === 'norm:spent' ? 'legs' : 'no'][from.on[l]]++;
    }
    const goal = walk.events.some(e => e[0] === 'goal' && e[2] === 0);
    if (goal) n.goals[from.on[from.lane]]++;
    for (const [kind, l] of walk.events) {
      if (kind === 'won') n[l === from.lane ? 'called' : 'made'][from.on[l]]++;
      if (kind === 'doubt') n.lost[from.on[l]]++;
      if (kind === 'heard') n.rest[from.on[l]]++;
      if (kind === 'mend') { n.mends++; n.mended[from.on[l]]++; }
    }
  }
  return n;
}

// ----- from one season match to the next -----
// The one rule for what is carried. bank() uses it for the page and season-check.mjs for the measured seasons.
// Hearts: a night's sleep takes the third one, and gives none back. A match you scored in leaves a grudge: Nil at Efe if he
// scored most, else Efe at whoever did (the first in squad order when level). It replaces that player's older one.
export function newGrudge(goals) {
  const top = Math.max(...goals);
  if (!top) return null;
  const at = goals.indexOf(top);
  return at === 0 ? [1, 0] : [0, at];
}
export function carry(club, s, held = recount(save(s))) {
  const won = s.outcome === 'won', id = teams[s.team].id, traits = club.traits.slice(), sore = s.sore.slice(), grudge = newGrudge(held.goals);
  const learn = trait => { if (!traits.includes(trait)) traits.push(trait); };
  const next = { seed:(club.seed + 1) >>> 0, hearts:s.hearts.map(h => Math.min(2, h)), efe:club.efe + held.goals[0], mends:club.mends + held.mends, wins:club.wins + won,
    beaten:won && s.leg === 1 ? union(club.beaten, [id]) : club.beaten, again:won && s.leg === 2 ? union(club.again, [id]) : club.again };
  if (grudge) sore[grudge[0]] = grudge[1];
  if (won) {
    if (next.beaten.includes('hounds')) learn('heart');
    if (conceded(s) === 0) learn('brave');
    if (next.wins >= 3) learn('wind');
  }
  if (next.efe >= 5) learn('cool');
  if (next.mends >= 3) learn('mend');
  return { ...next, sore, traits };
}
// What the next season match starts from: the arguments of start().
export const nextMatch = (club, place) => ({ team:season[place % SIDES], leg:place < SIDES ? 1 : 2, seed:club.seed, hearts:club.hearts, sore:club.sore, traits:club.traits, on:club.lineup });

// ----- the dressing room: one talk between two season matches -----
// ['heart', id]: listen to a player, one heart, up to two; a starter up to three, which lasts for the one match (carry()).
// ['sore', id]: end that player's grudge, when both start: with one of the two on the bench it does nothing.
// Overnight nobody keeps three hearts, so there are always at least three talks to choose from.
export const talks = club => !club.talk ? [] : [...IDS.filter(id => club.hearts[id] < (club.lineup.includes(id) ? HEARTS : 2)).map(id => ['heart', id]),
  ...IDS.filter(id => club.lineup.includes(id) && club.lineup.includes(club.sore[id])).map(id => ['sore', id])];
export function giveTalk(club, pick) {
  if (!pick || !talks(club).some(([kind, id]) => kind === pick[0] && id === pick[1])) return false;
  if (pick[0] === 'heart') { club.hearts = club.hearts.slice(); club.hearts[pick[1]]++; }
  else { club.sore = club.sore.slice(); club.sore[pick[1]] = -1; }
  club.talk = false;
  return true;
}
// One true thing each player has to say about the match: [what, how often, about whom].
export const noteList = ['noteSore','noteLegs','noteCalled','noteNo','noteOff','noteGoal','noteMade','noteLost','noteRest','noteBench','notePlayed'];
export const notesOf = (n, grudge) => IDS.map(id => grudge?.[0] === id ? ['noteSore', 0, grudge[1]]
  : n.legs[id] && n.legs[id] >= n.no[id] && n.legs[id] > n.called[id] ? ['noteLegs', n.legs[id]]
  : n.called[id] && n.called[id] >= n.no[id] ? ['noteCalled', n.called[id]]
  : n.goals[id] && !n.called[id] ? ['noteGoal', n.goals[id]] : n.no[id] ? ['noteNo', n.no[id]] : n.off[id] ? ['noteOff', n.off[id]] : n.made[id] ? ['noteMade', n.made[id]]
  : n.lost[id] ? ['noteLost', n.lost[id]] : n.rest[id] ? ['noteRest', n.rest[id]] : n.plays[id] ? ['notePlayed', n.plays[id]] : ['noteBench', 0]);

// ----- the second leg: one named challenge a match, for a star (season-check.mjs measures how often each is met) -----
export const dares = ['dareNil','dareFour','dareThree','dareUmut','dareSub','dareHearts'];
export const dareOf = place => place < SIDES ? '' : dares[place - SIDES];
// The same in two or three words, for the line above the score while you play.
export const dareShort = { dareNil:'starNil', dareFour:'starFour', dareThree:'starThree', dareUmut:'starUmut', dareSub:'starSub', dareHearts:'starHearts' };
export const dareMet = { dareNil:(s, held) => held.goals[1] > 0, dareFour:s => s.goals[0] >= 4, dareThree:(s, held) => held.goals.filter(Boolean).length >= 3,
  dareUmut:(s, held) => held.goals[2] > 0, dareSub:s => s.subs > 0, dareHearts:s => s.on.every(id => s.hearts[id] === HEARTS) };

// ----- a finished match goes into the club, once -----
export function bank(data, s, rule = carry) {
  const got = { cups:[], traits:[], star:false }, record = save(s), won = s.outcome === 'won', score = points(s);
  const earn = cup => { if (!data.cups.includes(cup)) { data.cups.push(cup); got.cups.push(cup); } };
  if (past(data, record)) return got;      // ended in another tab, perhaps with other orders
  data.open[slotOf(record)] = null;
  if (JSON.stringify(data.last) === JSON.stringify(record)) return got;      // the same match, already credited in another tab
  data.last = record;
  const held = recount(record);
  if (held.mends) earn('cupPeace');
  if (s.puzzle >= 0) {
    if (won && !data.solved.includes(s.puzzle)) data.solved.push(s.puzzle);
    if (solvedIn(data, 'score') === lists.score.length) earn('cupPieces');      // the first twelve, as before there was a second list
    if (solvedIn(data, 'win') === lists.win.length) earn('cupBack');
    return got;
  }
  const key = s.day ? 'day:' + s.day : teams[s.team].id + (s.leg === 2 ? ':2' : '');
  if (won && score > (data.best[key] || 0)) data.best[key] = score;
  if (won && conceded(s) === 0) earn('cupClean');
  if (won && s.subs === 3) earn('cupBench');
  if (won && s.on.every(id => s.hearts[id] === HEARTS)) earn('cupHearts');
  if (s.goals[0] >= 4) earn('cupFour');
  if (s.day) {
    if (won && !data.days.includes(s.day)) data.days.push(s.day);
    if (data.days.length >= 3) earn('cupDaily');
    return got;
  }
  const was = { beaten:data.beaten.length, again:data.again.length }, next = rule(data, s, held), T = data.tale;
  got.traits = next.traits.filter(trait => !data.traits.includes(trait));
  Object.assign(data, next, { talk:true, notes:notesOf(held, newGrudge(held.goals)),
    tale:{ whole:T.whole, played:T.played + 1, won:T.won + won, us:T.us + s.goals[0], them:T.them + conceded(s), goals:T.goals.map((g, i) => g + held.goals[i]), mends:T.mends.map((m, i) => m + held.mended[i]) } });
  if (won && s.leg === 2 && !data.stars.includes(teams[s.team].id) && dareMet[dareOf(placeOf(s))](s, held)) { data.stars.push(teams[s.team].id); got.star = true; }
  if (data.beaten.length === SIDES) earn('cupSeason');
  if (data.again.length === SIDES) earn('cupLeg');
  // The last side of a leg is beaten: the season has an ending, and the next leg is counted anew.
  const leg = data.beaten.length === SIDES && was.beaten < SIDES ? 1 : data.again.length === SIDES && was.again < SIDES ? 2 : 0;
  if (leg) { data.finale = { ...data.tale, leg }; data.tale = newTale(); }
  return got;
}

// ----- the orders already chosen when a play begins -----
// The regular coach's play, but each order is one the player says yes to. `teach`: the very first play keeps the
// carrier's refused pass, so a new player meets a "no" and its reason.
export function preset(s, said, teach = false) {
  return usual(s).map((order, l) => {
    const yes = o => said[l][o]?.action === o;
    if (yes(order) || (teach && s.side === 0 && s.lane === l)) return order;
    const instead = said[l][order].action;
    return yes(instead) ? instead : orders(s, l).filter(o => o !== 'rest').find(yes) ?? order;
  });
}
// A Breather uses a sub, so no more of them can be chosen than there are subs. False: this player's cannot be chosen now.
export const restFree = (s, calls, l) => calls.filter((c, i) => i !== l && c === 'rest').length < s.subs;
// After a change on the bench: keep the orders that still stand, draw the rest again.
export function keepCalls(s, calls, drawn, fresh = -1) {
  const out = LANES.map(l => l !== fresh && orders(s, l).includes(calls[l]) ? calls[l] : drawn[l]);
  for (const l of LANES) if (out[l] === 'rest' && out.slice(0, l + 1).filter(c => c === 'rest').length > s.subs) out[l] = drawn[l];
  return out;
}

// ----- hearts: what a play really changes, one number a player -----
// before: the match before any change on the bench. now: after it. next: after the play.
export function heartChanges(before, now, next) {
  const out = [];
  for (const id of before.on) if (!now.on.includes(id) && now.hearts[id] < before.hearts[id]) out.push({ id, n:now.hearts[id] - before.hearts[id], why:'fresh' });
  for (const l of LANES) {
    const id = now.on[l], n = next.hearts[id] - now.hearts[id];
    if (n) out.push({ id, n, why:n > 0 ? 'gain' : next.events.some(e => e[0] === 'unheard' && e[1] === l) ? 'unheard' : 'doubt' });
  }
  return out;
}

// ----- the picture of one play: from where everyone stood to where they end, before any kick-off -----
export function flight(from, next) {
  const goal = next.events.find(e => e[0] === 'goal'), reset = goal || next.events.some(e => e[0] === 'half');
  return { from, to:next, goal:goal ? goal[2] : -1,
    rows:reset ? from.row : LANES.map(l => Math.min(TOP, Math.max(0, from.row[l] + step(from, next.acts[l])))),
    opps:reset ? from.opp : next.opp };
}
// The last play of a stored match, for the end card.
export function lastFlight(record) {
  const s = replay({ ...record, moves:record.moves.slice(0, -1) }), move = record.moves.at(-1);
  return flight(swap(s, move.sub), play(s, move));
}

// ----- small rules -----
export const GO_WAIT = 400;
// Without the animation the next play is on screen at once, so a second tap of a double tap must not play it.
export const mayGo = (now, since, auto = false) => auto || now - since >= GO_WAIT;
export const oldDay = (mode, day, today) => mode === 'daily' && day !== today;
// The lane, away from the ball, where a defender drops behind his man: he can be passed to where he stands. -1: none.
export const dropLane = s => s.puzzle < 0 && s.side === 0 ? LANES.findIndex(l => l !== s.lane && covers(s, l) && s.intent.moves[l] > 0 && s.opp[l] + 1 > s.row[l]) : -1;
// "Win it back" has one usual way and three boards where it fails. Each has its own tip until a puzzle of that sort is solved.
export function backTip(s) {
  const run = s.intent.opts?.find(o => o.act === 'dribble');
  return s.intent.act === 'shoot' ? 'tipBackShot' : run?.step === -2 ? 'tipBackFar' : run && s.row[s.lane] === s.opp[s.lane] ? 'tipBackLevel' : 'tipBack';
}
export const backTipFor = (data, s) => {
  const kind = s.turn ? 'tipBack' : backTip(s);
  return (kind === 'tipBack' ? solvedIn(data, 'win') < 3 : !lists.win.some(n => data.solved.includes(n) && backTip(setPiece(n)) === kind)) ? kind : '';
};
// The first match teaches one thing at a time: marking, their arrows, how to defend, and the clock once it is half full.
export function tipFor(s, seen) {
  if (s.side === 1 && s.intent.opts && !seen.includes('tipDefend')) return 'tipDefend';
  if (s.poss >= 2 && !seen.includes('tipClock')) return 'tipClock';
  return ['tip','tipArrows'].find(k => !seen.includes(k)) ?? '';
}
