import { save, play, replay, start, swap, points, orders, step, teams, season, pieces, traitList, LANES, TOP } from './sim.js';
import { usual } from './bots.js';
import { HEARTS } from './people.js';

// What the page does around a match, without a page: the save, the crediting of a finished match,
// what is drawn for you before a play, and small timing rules. Pure, so check.mjs runs it in Node.

// ----- the save -----
export const cupList = ['cupSeason','cupClean','cupBench','cupHearts','cupPieces','cupDaily','cupPeace','cupFour'];
export const slotOf = record => record.day ? 'daily' : record.puzzle >= 0 ? 'pieces' : 'season';
// The seed moves on when a season match ends, so a season match with a lower one was already ended in another tab.
export const past = (data, record) => slotOf(record) === 'season' && record.seed < data.seed;
// A season or daily match from before the shot clock (v:1) cannot be played on. A puzzle can: it has neither new rule.
const real = r => r && typeof r === 'object' && Array.isArray(r.moves) ? r : null;
const current = r => !real(r) || r.v === 2 ? real(r) : slotOf(r) === 'pieces' ? { ...r, v:2 } : null;
export const dropped = stored => [stored?.current, ...Object.values(stored?.open ?? {})].some(r => real(r) && !current(r));
// Who can be played in the season: the first side, the one after a beaten side, and any side that was ever open.
const idAt = place => teams[season[place]].id;
export const canPlay = (data, place) => place === 0 || data.beaten.includes(idAt(place - 1)) || [...data.beaten, ...data.opened].includes(idAt(place));
export const nextPlace = data => { const i = season.findIndex((_, n) => !data.beaten.includes(idAt(n))); return i < 0 ? season.length - 1 : i; };
const list = (v, ok, fallback) => Array.isArray(v) && ok(v) ? v : fallback;
const count = v => Number.isInteger(v) && v > 0 ? v : 0;
export function load(stored) {
  const data = { v:1, beaten:[], opened:[], seed:1, best:{}, hearts:[1,1,1,1,1], sore:[-1,0,-1,-1,-1], lineup:[0,1,2], traits:[], cups:[],
    solved:[], efe:0, mends:0, wins:0, days:[], open:{}, last:null, ...(stored?.v === 1 ? structuredClone(stored) : {}) };
  const known = v => v.every(id => teams.some(T => T.id === id));
  data.beaten = list(data.beaten, known, []);
  data.opened = list(data.opened, known, []);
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
  for (const k of ['seed','hearts','sore','lineup']) out[k] = season[k];
  for (const k of ['efe','mends','wins']) out[k] = Math.max(mine[k], stored[k]);
  for (const k of ['beaten','opened','traits','cups','solved','days']) out[k] = union(stored[k], mine[k]);
  return out;
}

// ----- a finished match goes into the club, once -----
export function bank(data, s) {
  const got = { cups:[], traits:[] }, record = save(s), won = s.outcome === 'won', score = points(s);
  const earn = cup => { if (!data.cups.includes(cup)) { data.cups.push(cup); got.cups.push(cup); } };
  const learn = trait => { if (!data.traits.includes(trait)) { data.traits.push(trait); got.traits.push(trait); } };
  if (past(data, record)) return got;      // ended in another tab, perhaps with other orders
  data.open[slotOf(record)] = null;
  if (JSON.stringify(data.last) === JSON.stringify(record)) return got;      // the same match, already credited in another tab
  data.last = record;
  // Count what the whole match held by replaying it once.
  let walk = start(record), mends = 0, efe = 0;
  for (const move of s.moves) {
    const lane = walk.lane, mine = walk.side === 0, shooter = swap(walk, move.sub).on[lane];
    walk = play(walk, move);
    mends += walk.events.filter(e => e[0] === 'mend').length;
    if (mine && shooter === 0 && walk.events.some(e => e[0] === 'goal' && e[2] === 0)) efe++;
  }
  if (mends) earn('cupPeace');
  if (s.puzzle >= 0) {
    if (won && !data.solved.includes(s.puzzle)) data.solved.push(s.puzzle);
    if (pieces.every((_, n) => data.solved.includes(n))) earn('cupPieces');
    return got;
  }
  const key = s.day ? 'day:' + s.day : teams[s.team].id;
  if (won && score > (data.best[key] || 0)) data.best[key] = score;
  if (won && s.goals[1] === 0) earn('cupClean');
  if (won && s.subs === 3) earn('cupBench');
  if (won && s.on.every(id => s.hearts[id] === HEARTS)) earn('cupHearts');
  if (s.goals[0] >= 4) earn('cupFour');
  if (s.day) {
    if (won && !data.days.includes(s.day)) data.days.push(s.day);
    if (data.days.length >= 3) earn('cupDaily');
    return got;
  }
  data.seed = (data.seed + 1) >>> 0;
  data.efe += efe;
  data.mends += mends;
  data.hearts = s.hearts.map(h => Math.min(2, Math.max(1, h)));   // a night's sleep: neither lost nor devoted
  data.sore = s.sore.slice();
  if (won) {
    data.wins++;
    data.beaten = union(data.beaten, [teams[s.team].id]);
    if (data.beaten.length === teams.length) earn('cupSeason');
    if (data.beaten.includes('hounds')) learn('heart');
    if (s.goals[1] === 0) learn('brave');
    if (data.wins >= 3) learn('wind');
  }
  if (data.efe >= 5) learn('cool');
  if (data.mends >= 3) learn('mend');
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
// The first match teaches one thing at a time: marking, their arrows, how to defend, and the clock once it is half full.
export function tipFor(s, seen) {
  if (s.side === 1 && s.intent.opts && !seen.includes('tipDefend')) return 'tipDefend';
  if (s.poss >= 2 && !seen.includes('tipClock')) return 'tipClock';
  return ['tip','tipArrows'].find(k => !seen.includes(k)) ?? '';
}
