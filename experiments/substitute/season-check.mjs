// Seasons played as the page plays them: club.js carries hearts, grudges and traits, and gives one talk before each match.
// check.mjs runs it. Alone: node experiments/substitute/season-check.mjs
import assert from 'node:assert/strict';
import { start, play, replay, save, swap, season, teams, council, conceded, points, LANES } from './sim.js';
import { choose, talkFor } from './bots.js';
import { names } from './people.js';
import { load, merge, bank, carry, recount, newGrudge, nextMatch, nextPlace, canPlay, talks, giveTalk, noteList, notesOf, dares, dareOf, dareMet, preset, PLACES, SIDES } from './club.js';

// ----- the rules, by hand -----
const copy = x => JSON.parse(JSON.stringify(x));
assert.deepEqual([[0,0,0,0,0], [2,1,0,0,0], [1,2,0,0,0], [0,0,1,1,0]].map(newGrudge), [null, [1,0], [0,1], [0,2]]);
const finished = (team, seed, extra) => { let s = start({ team, seed, ...extra }); while (!s.outcome) s = play(s, choose(s)); return s; };
const win = (team, extra) => { for (let seed = 1; ; seed++) { const s = finished(team, seed, extra); if (s.outcome === 'won') return s; } };
const one = win(0);
{
  // No heart comes back overnight; the third one goes. The older grudge of the same player goes, another player's stays.
  const s = { ...one, hearts:[0,3,2,1,0], sore:[-1,2,-1,-1,-1] }, held = { ...recount(save(one)), goals:[0,2,0,0,0] };
  const next = carry(load(null), s, held);
  assert.deepEqual([next.hearts, next.sore], [[0,2,2,1,0], [1,2,-1,-1,-1]]);
  assert.deepEqual(carry(load(null), { ...s, sore:[2,-1,-1,-1,-1] }, held).sore, [1,-1,-1,-1,-1]);
  assert.deepEqual(carry(load(null), s, { ...held, goals:[0,0,0,0,0] }).sore, s.sore);
}
{
  // One talk: a heart up to two, for a starter up to three, or a grudge between two starters. Then none until the next match ends.
  const club = Object.assign(load(null), { hearts:[0,2,1,2,2], sore:[1,-1,-1,-1,-1] });
  assert.deepEqual([talks(club), giveTalk(club, ['heart', 0])], [[], false]);
  club.talk = true;
  assert.deepEqual(talks(club), [['heart',0], ['heart',1], ['heart',2], ['sore',0]]);
  assert.deepEqual([giveTalk(club, ['heart', 3]), giveTalk(club, ['sore', 1])], [false, false]);
  assert.deepEqual(talks({ ...club, lineup:[0,3,4] }), [['heart',0], ['heart',2], ['heart',3], ['heart',4]], 'he is sore at someone on the bench');
  assert.deepEqual(talks({ ...club, hearts:[3,2,2,2,2], sore:[-1,-1,-1,-1,-1] }), [['heart',1], ['heart',2]]);
  // The third heart is for the one match: carry() takes it back overnight.
  const third = copy(club);
  assert.deepEqual([giveTalk(third, ['heart', 1]), third.hearts[1], carry(third, { ...one, hearts:third.hearts }).hearts[1]], [true, 3, 2]);
  const other = copy(club);
  assert.deepEqual([giveTalk(club, ['heart', 0]), club.hearts, club.sore, club.talk, giveTalk(club, ['heart', 2])], [true, [1,2,1,2,2], [1,-1,-1,-1,-1], false, false]);
  assert.deepEqual([giveTalk(other, ['sore', 0]), other.hearts, other.sore], [true, [0,2,1,2,2], [-1,-1,-1,-1,-1]]);
}
{
  // Only a season match leads to a talk, and each player has something true to say.
  const club = load(null), day = finished(0, 1, { day:'2027-01-01' });
  bank(club, day);
  assert.deepEqual([club.talk, club.notes], [false, null]);
  bank(club, one);
  assert.equal(club.talk, true);
  assert.ok(club.notes.length === 5 && club.notes.every(n => noteList.includes(n[0])));
  assert.deepEqual([club.tale.played, club.tale.won, club.tale.us, club.tale.goals.reduce((a, b) => a + b)], [1, 1, one.goals[0], one.goals[0]]);
  assert.deepEqual(load(copy(club)), club);
  // The talk of the later match wins between two tabs.
  assert.deepEqual([merge(load(null), club).talk, merge(club, load(null)).talk], [true, true]);
}
{
  // A save with every side beaten opens the second leg at once and keeps what was earned.
  const kept = { best:{ crown:640 }, cups:['cupSeason'], traits:['wind','brave'], hearts:[2,1,2,1,2], seed:12, wins:7 };
  const club = load({ v:1, unlocked:6, ...kept });
  for (const k in kept) assert.deepEqual(club[k], kept[k], k);
  assert.deepEqual([nextPlace(club), [...Array(PLACES).keys()].filter(p => canPlay(club, p)), club.finale], [6, [0,1,2,3,4,5,6], null]);
  assert.equal(canPlay(load({ v:1, unlocked:5 }), 6), false);
  // Their goal at the start is on the scoreboard, but nobody let it in.
  const from = start(nextMatch(club, 6));
  assert.deepEqual([from.goals, conceded(from), from.leg, save(from).leg], [[0,1], 0, 2, 2]);
  assert.equal(points({ ...from, goals:[3,1] }) - points({ ...from, goals:[3,2] }), 60);
  assert.deepEqual([start({ day:'2027-01-01', leg:2 }).goals, 'leg' in save(start({}))], [[0,0], false]);
  assert.throws(() => start({ leg:3 }));
  let s = from;
  while (!s.outcome) s = play(s, choose(s));
  assert.equal(s.outcome, 'won');
  bank(club, s);
  assert.deepEqual([club.again, club.beaten.length, nextPlace(club), canPlay(club, 7), canPlay(club, 8), club.best['sunday:2'] > 0, 'sunday' in club.best], [['sunday'], 6, 7, true, false, true, false]);
  // The last rematch: a trophy and an ending; the last side of the first leg: an ending and a new count.
  const last = Object.assign(copy(club), { again:season.slice(0, 5).map(i => teams[i].id), seed:0 });
  assert.ok(bank(last, win(season[5], { leg:2 })).cups.includes('cupLeg'));
  assert.deepEqual([last.finale.leg, last.tale.played], [2, 0]);
  const five = load({ v:1, beaten:season.slice(0, 5).map(i => teams[i].id), seed:0 });      // begun before matches were counted: no totals are claimed
  bank(five, win(season[5]));
  assert.deepEqual([five.finale.leg, five.finale.whole, five.tale.played, nextPlace(five)], [1, false, 0, 6]);
}

{
  // What a player says about a match is what happened: counted here from the score, the orders and what was done, not from the sim's events.
  const met = new Set();
  const truth = record => {
    const f = Array.from({ length:5 }, () => ({ asked:0, own:0, sent:0, no:0, legs:0, off:0, lost:0, rest:0, on:0 }));
    let s = start(record), feeder = -1;      // who passed on your order in the play before
    for (const move of record.moves) {
      if (move.sub && s.en[s.on[move.sub[0]]] >= 2) f[s.on[move.sub[0]]].off++;
      const from = swap(s, move.sub), next = play(s, move), ours = from.side === 0, scored = next.goals[0] > s.goals[0], passer = feeder;
      feeder = -1;
      for (const l of LANES) {
        const id = from.on[l], me = f[id], heeded = next.acts[l] === move.calls[l];
        me.on++;
        if (!heeded) me[council(from)[l][move.calls[l]].reason === 'norm:spent' ? 'legs' : 'no']++;
        if (scored && l === from.lane) me[heeded ? 'asked' : 'own']++;
        if (scored && l !== from.lane && id === passer && heeded) me.sent++;
        if (ours && l === from.lane && next.side === 1 && !scored && heeded) me.lost++;
        if (next.acts[l] === 'rest') me.rest++;
        if (ours && l === from.lane && heeded && next.acts[l].startsWith('pass')) feeder = id;
      }
      s = next;
    }
    return f;
  };
  const says = { noteLegs:f => f.legs, noteCalled:f => f.asked, noteNo:f => f.no, noteOff:f => f.off, noteGoal:f => !f.asked && f.own, noteMade:f => f.sent, noteRest:f => f.rest, notePlayed:f => f.on, noteBench:f => f.on ? -1 : 0 };
  for (const bot of ['obeys','careful']) for (let k = 0; k < 10; k++) {
    const club = load(null);
    club.seed = 1009 * k + 7;
    for (const p of [0,1,2,3,4,5,6,7,8,9,10,11]) {
      giveTalk(club, talkFor(club));
      let s = start(nextMatch(club, p));
      while (!s.outcome) s = play(s, choose(s, bot));
      bank(club, s);
      const f = truth(save(s));
      for (const [id, [what, n, whom]] of club.notes.entries()) {
        met.add(what);
        if (what === 'noteSore') {
          const goals = f.map(x => x.asked + x.own);
          assert.ok(club.sore[id] === whom && goals[whom] === Math.max(...goals) && goals[whom] > 0, 'sore at someone who did not score most');
        } else if (what === 'noteLost') assert.ok(f[id].lost >= n, 'noteLost');
        else assert.equal(says[what](f[id]), n, what);
      }
    }
  }
  // Two that those matches do not meet.
  const held = { ...recount(save(start({}))), goals:[1,0,0,0,0], no:[1,0,0,0,0], rest:[0,1,0,0,0], plays:[1,1,1,0,0] };
  assert.deepEqual(notesOf(held, null).map(n => n[0]), ['noteGoal','noteRest','notePlayed','noteBench','noteBench']);
  console.log('notes met and true: ' + [...met].sort().join(', '));
  assert.ok(met.size >= 9, 'few notes were met');
}

const offers = [];       // how many talks were on offer in each dressing room of the measured seasons
const N = 60, places = [...Array(PLACES).keys()], name = p => teams[season[p % SIDES]].id + (p < SIDES ? '' : ':2');
// tries: how often a match that is not won is played again before the season moves on. The page asks for a win; a coach who
// keeps losing is let through after `tries`, so every place is measured.
function seasons(bot, { rule = carry, talk = true, pick = talkFor, tries = 1, n = N, lineup, each } = {}) {
  const won = places.map(() => 0), played = places.map(() => 0);
  for (let k = 0; k < n; k++) {
    const club = load(null);
    if (lineup) club.lineup = lineup;
    club.seed = 1009 * k + 7;      // not a round step: the kick-off depends on the seed modulo 3 and 4
    for (const p of places) {
      for (let i = 0; i < tries; i++) {
        if (talk && club.talk) offers.push(talks(club).length);
        if (talk) giveTalk(club, pick(club));
        let s = start(nextMatch(club, p));
        while (!s.outcome) s = play(s, choose(s, bot));
        played[p]++;
        won[p] += s.outcome === 'won';
        each?.(s, p);
        bank(club, s, rule);
        if (s.outcome === 'won') break;
      }
      const list = p < SIDES ? club.beaten : club.again, id = teams[season[p % SIDES]].id;
      if (!list.includes(id)) list.push(id);
    }
  }
  return won.map((w, p) => 100 * w / played[p]);
}
// What must hold in every match. floor: a coach who assumes yes but uses the talk is never shut out for good.
const faults = (careful, obeys, floor = 0) => places.flatMap(p => [
  careful[p] < 70 && name(p) + ': asks first wins only ' + careful[p].toFixed(0),
  careful[p] - obeys[p] < 20 && name(p) + ': assuming yes costs only ' + (careful[p] - obeys[p]).toFixed(0),
  p && obeys[p] < floor && name(p) + ': assumes yes wins only ' + obeys[p].toFixed(0)].filter(Boolean));
const row = v => v.map(x => String(Math.round(x)).padStart(4)).join('');
const met = places.map(() => 0), wins = places.map(() => 0);
const each = (s, p) => {
  assert.deepEqual(replay(JSON.parse(JSON.stringify(save(s)))), s);
  if (p < SIDES || s.outcome !== 'won') return;
  wins[p]++;
  met[p] += dareMet[dareOf(p)](s, recount(save(s)));
};
const r = {
  once:seasons('obeys', { n:2 * N }), careful:seasons('careful', { each }), mute:seasons('obeys', { talk:false }),
  // The other way to spend the talk: the first starter who can still gain one, whatever the grudges.
  heart:seasons('obeys', { n:N / 2, pick:club => talks(club).find(([kind, id]) => kind === 'heart' && club.lineup.includes(id)) }),
  again:seasons('obeys', { tries:8 }), carefulAgain:seasons('careful', { tries:8 }), carefulMute:seasons('careful', { talk:false }),
};
// The rule before the dressing room: everyone back to one or two hearts, no new grudge, no talk. It must fail the same test.
const before = (club, s, held) => ({ ...carry(club, s, held), hearts:s.hearts.map(h => Math.min(2, Math.max(1, h))), sore:s.sore.slice() });
const old = { careful:seasons('careful', { rule:before, talk:false, n:20 }), obeys:seasons('obeys', { rule:before, talk:false, n:20 }) };
console.log('\nseasons, wins in 100 matches, carried as the page does: ' + places.map(name).join(' ')
  + '\n  each match once:   asks first + talk    ' + row(r.careful) + '\n                     asks first, no talk  ' + row(r.carefulMute)
  + '\n                     assumes yes + talk   ' + row(r.once) + '\n                     assumes yes, no talk ' + row(r.mute)
    + '\n                     assumes yes, always listens ' + row(r.heart)
  + '\n  again until won:   asks first + talk    ' + row(r.carefulAgain) + '\n                     assumes yes + talk   ' + row(r.again)
  + '\n  the old carry:     asks first           ' + row(old.careful) + '\n                     assumes yes          ' + row(old.obeys));
assert.ok(offers.length > 1000 && offers.every(n => n >= 3), 'a dressing room without a choice');
const full = process.env.CHECK_ALL === '1' || process.env.SUBSTITUTE_LIVE === '1';
// Other line-ups. The 20-point gap is asserted for the usual three only: without Umut or Nil it is much smaller (NOTES.md, weak points).
for (const lineup of full ? [[0,4,3], [3,4,2], [3,1,2], [4,3,2], [0,3,4], [1,3,4]] : [[0,4,3]]) {
  const n = full ? 20 : 10, asks = seasons('careful', { lineup, n }), assumes = seasons('obeys', { lineup, n });
  console.log('  line-up ' + lineup.map(id => names[id]).join(', ') + ' (' + n + ' seasons): asks first ' + row(asks) + '   assumes yes ' + row(assumes));
  assert.ok(asks.every(x => x >= 70), 'asks first loses with line-up ' + lineup);
}
assert.deepEqual(faults(r.careful, r.once, 40), []);
assert.deepEqual(faults(r.carefulAgain, r.again), []);
assert.ok(places.every(p => !p || r.once[p] - r.mute[p] >= 20), 'the talk is worth little');
assert.ok(faults(old.careful, old.obeys).length >= 6, 'the old carry should fail');

const share = places.map(p => 100 * met[p] / wins[p]).slice(SIDES);
console.log('stars, share of the asks-first wins that meet the challenge without trying for it: ' + dares.map((d, i) => name(i + SIDES) + ' ' + d + ' ' + share[i].toFixed(0) + '%').join(', '));
assert.ok(share.every(x => x >= 5 && x <= 80), 'a challenge is out of reach or comes by itself');

// A squad without a season behind it, a goal down: not a state the page can reach, but the plainest measure of the goal.
const fresh = bot => season.map(team => { let w = 0; for (let seed = 1; seed <= N; seed++) { let s = start({ team, seed, leg:2 }); while (!s.outcome) s = play(s, choose(s, bot)); w += s.outcome === 'won'; } return 100 * w / N; });
console.log('second leg with a fresh squad: asks first ' + row(fresh('careful')) + ', assumes yes ' + row(fresh('obeys')));

// Every mix of no hearts and grudges starts, plays and replays.
let mixes = 0;
for (let bits = 0; bits < 32; bits++) for (const efe of [-1,1,2,3,4]) for (const nil of [-1,0,2,3,4]) {
  let s = start({ team:mixes % 6, seed:mixes + 1, leg:1 + mixes % 2, hearts:[0,1,2,3,4].map(i => bits >> i & 1 ? 2 : 0), sore:[efe,nil,-1,-1,-1] });
  assert.equal(conceded(s), 0);
  for (let i = 0; i < 2; i++) s = play(s, { sub:null, calls:preset(s, council(s)) });
  assert.deepEqual(replay(JSON.parse(JSON.stringify(save(s)))), s);
  mixes++;
}
assert.equal(mixes, 800);
console.log('hearts and grudges at the start: ' + mixes + ' mixes play and replay.');
