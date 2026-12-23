// Runs the real page in Node on a stand-in browser (page-stub.mjs). No layout, no WebGL: how things look is not checked here.
// check.mjs runs it at the end. Alone: node experiments/substitute/page-check.mjs
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { open } from './page-stub.mjs';
import { start, play, replay, save, setPiece, swap, council, LANES } from './sim.js';
import { choose, solve, usual } from './bots.js';
import { preset, bank } from './club.js';

const failed = [];
let ran = 0;
async function scene(name, run) {
  ran++;
  try { await run(); } catch (error) { failed.push(name + ': ' + error.message.split('\n').slice(0, 6).join(' ')); }
}
const slot = (p, mode) => { const d = p.save(); return d.open ? d.open[mode] : d.current; };      // `current`: the page before 2026-12-22
const stateOf = (p, mode) => replay(slot(p, mode));
// Plays the careful coach's orders through real clicks; `stop` plays from the end.
async function coach(p, mode, stop = 0) {
  for (;;) {
    const s = stateOf(p, mode);
    if (s.moves.length >= s.limit - stop) return s;
    choice(p, s);
    p.click('go');
    p.clock.now += 500;
    for (let i = 0; i < 200 && p.screen() === 'game' && p.$('go').getAttribute('aria-disabled') === 'true'; i++) await p.frames();
    if (p.screen() !== 'game') return null;
  }
}
function choice(p, s) {
  const move = choose(s);
  if (move.sub) { p.click('bench' + move.sub[1]); p.click('card' + move.sub[0]); }
  for (const l of LANES) { p.click('card' + l); p.click('call-' + move.calls[l]); }
}
// A season match that is one play from being won.
const nearly = (() => { let s = start({ team:0, seed:1 }); while (s.turn < 13) s = play(s, choose(s)); return s; })();
const won = play(nearly, choose(nearly));
assert.equal(won.outcome, 'won');
const club = extra => new Map([['substitute:club', JSON.stringify({ v:1, seed:1, ...extra })]]);

await scene('?auto=1 wins', async () => { const p = await open({ query:'?auto=1' }); assert.equal(p.doc.body.dataset.auto, 'won'); assert.equal(p.save(), null); });
await scene('?auto=1 wins in Turkish', async () => { const p = await open({ query:'?auto=1&lang=tr' }); assert.equal(p.doc.body.dataset.auto, 'won'); });

await scene('2: a match won while the page was hidden is credited on Resume', async () => {
  const storage = club({ current:save(nearly) });
  let p = await open({ storage });
  p.click('resume');
  choice(p, nearly);
  p.clock.now += 500;
  p.click('go');
  await p.frames(3);
  p.win.dispatch('pagehide');
  p.click('leave');
  assert.equal(p.save().wins, 0);
  p.click('resume');
  assert.deepEqual([p.screen(), p.save().wins, p.save().unlocked, slot(p, 'season')], ['end', 1, 1, null]);
  assert.ok(p.save().best.sunday > 0 && p.$('award').textContent);
  p.click('home');
  assert.equal(p.$('resume').hidden, true);
  assert.equal(p.$('play').textContent, 'Play');
  // A record left behind by the old page is repaired the same way.
  p = await open({ storage:club({ current:save(won) }) });
  p.click('resume');
  assert.equal(p.save().wins, 1);
});
await scene('4: each mode keeps its own match', async () => {
  const p = await open({ storage:club({ current:save(nearly) }) });
  assert.equal(p.$('resume').hidden, false);
  assert.deepEqual([p.$('play').textContent, p.$('resume').textContent], ['Start new', 'Resume · Sunday Legs']);
  p.click('daily');
  assert.deepEqual([p.$('resume').hidden, p.$('play').textContent], [true, 'Play']);
  p.click('play');
  assert.equal(slot(p, 'daily').day, '2027-01-02');
  p.click('pause'); p.click('leave'); p.click('season');
  assert.equal(slot(p, 'season').moves.length, 13);
  p.click('play');                                                   // asks first
  assert.equal(slot(p, 'season').moves.length, 13);
  assert.equal(p.screen(), 'menu');
  p.click('play');
  assert.equal(slot(p, 'season').moves.length, 0);
});
await scene('3: the Breather says what the player will really do', async () => {
  let s = start({ team:0, seed:1 }), yes = 0, no = 0;
  for (; !s.outcome && !(yes && no); ) {
    const said = council(s);
    for (const l of LANES) if (said[l].rest && !(said[l].rest.action === 'rest' ? yes : no)) {
      const p = await open({ storage:club({ current:save(s) }) });
      p.click('resume'); p.click('card' + l);
      const words = p.$('call-rest').textContent;
      if (said[l].rest.action === 'rest') { yes++; assert.match(words, /♥\+1/); }
      else { no++; assert.doesNotMatch(words, /♥\+1/); assert.match(words, /→ (Shoot|Dribble|Hold|Pass)/); }
    }
    s = play(s, { sub:null, calls:preset(s, said, s.turn === 0) });
  }
  if (!yes) {
    s = play(start({ team:0, seed:4 }), { sub:null, calls:['run','pass0','hold'] });
    const p = await open({ storage:club({ current:save(s) }) });
    p.click('resume'); p.click('card1');
    assert.match(p.$('call-rest').textContent, /♥\+1/);
  }
  assert.ok(no, 'no refused Breather was met');
});
await scene('5: one sub, two players at no hearts: one Breather', async () => {
  let s = start({ team:0, seed:1 });
  for (;;) {
    const at = LANES.filter(l => council(s)[l].rest);
    if (s.subs === 1 && at.length > 1) break;
    s = play(s, { sub:null, calls:usual(s).map((o, l) => l === 1 && at.includes(1) && s.subs > 1 ? 'rest' : o) });
  }
  const p = await open({ storage:club({ current:save(s) }) }), [a, b] = LANES.filter(l => council(s)[l].rest);
  p.click('resume');
  p.click('card' + a); p.click('call-rest');
  assert.equal(p.$('call-rest').getAttribute('aria-pressed'), 'true');
  p.click('card' + b);
  assert.equal(p.$('call-rest').disabled, true);
  p.click('card' + a); p.click('call-hold'); p.click('card' + b);
  assert.equal(p.$('call-rest').disabled, false);
});
await scene('a save of the old page keeps every field', async () => {
  const old = { v:1, unlocked:4, seed:9, best:{ sunday:900, 'day:2026-12-20':700 }, hearts:[2,1,2,1,2], sore:[1,-1,-1,-1,-1], lineup:[3,1,4], traits:['wind','heart'],
    cups:['cupClean','cupPeace'], solved:[0,1,2], efe:4, mends:2, wins:6, days:['2026-12-20'], last:save(won) };
  const half = save(play(start({ team:0, seed:9 }), { sub:null, calls:['hold','hold','hold'] }));
  const p = await open({ storage:club({ ...old, current:half }) });
  p.click('club');
  p.click('person0'); p.click('person1');                            // a change, and back: two writes
  p.click('person0'); p.click('person1');
  const { open:places, current, ...rest } = p.save();
  assert.deepEqual(rest, old);
  assert.equal(current, undefined);
  assert.deepEqual(places, { season:half, pieces:null, daily:null });
});
await scene('13: a double tap plays once, a held Enter does not repeat', async () => {
  const p = await open({ still:true });
  p.click('play'); p.clock.now += 500;
  p.click('go'); p.click('go');
  assert.equal(slot(p, 'season').moves.length, 1);
  p.clock.now += 500;
  p.click('go');
  assert.equal(slot(p, 'season').moves.length, 2);
  assert.equal(p.$('go').dispatch('keydown', { key:'Enter', repeat:true }).defaultPrevented, true);
  assert.equal(p.$('go').dispatch('keydown', { key:'Enter', repeat:false }).defaultPrevented, false);
});
await scene('14: with nothing moving, the last play stays in words', async () => {
  const p = await open({ still:true });
  p.click('play'); p.clock.now += 500;
  assert.equal(p.$('last').hidden, true);
  p.click('go');
  assert.equal(p.$('last').hidden, false);
  assert.match(p.$('last').textContent, /^Last play: Nil found Umut/);
});
await scene('15: another tab’s progress is kept', async () => {
  const p = await open({ still:true });
  const theirs = { v:1, seed:5, unlocked:3, wins:3, best:{ sunday:900 }, hearts:[2,2,2,2,2], sore:[-1,-1,-1,-1,-1], lineup:[2,1,0], cups:['cupClean'], traits:['heart'], solved:[0,1], days:['2026-12-20'] };
  p.storage.set('substitute:club', JSON.stringify(theirs));           // no storage event: a frozen tab may miss it
  p.click('play');
  const now = p.save();
  for (const k of ['seed','unlocked','wins','best','hearts','lineup','cups','traits','solved','days']) assert.deepEqual(now[k], theirs[k], k);
  p.click('pause'); p.click('leave');
  p.other({ ...now, unlocked:4 });
  for (let i = 0; i < 4; i++) p.click('next');
  assert.equal(p.$('play').disabled, false);
});
await scene('17: the focus stays on what was pressed', async () => {
  const p = await open();
  p.click('play');
  assert.equal(p.doc.activeElement.id, 'title');
  p.click('card0'); assert.equal(p.doc.activeElement.id, 'card0');
  p.click('call-hold'); assert.equal(p.doc.activeElement.id, 'call-hold');
  p.click('bench1'); assert.equal(p.doc.activeElement.id, 'bench1');
  p.click('card2'); p.click('undo'); assert.equal(p.doc.activeElement.id, 'card2');
  p.clock.now += 500;
  p.click('go'); assert.equal(p.doc.activeElement.id, 'go');
  await p.frames(60); assert.equal(p.doc.activeElement.id, 'go');
  p.click('pause'); assert.equal(p.doc.activeElement.id, 'optionsTitle');
  p.click('return'); assert.equal(p.doc.activeElement.id, 'pause');
  p.click('pause'); p.click('leave'); p.click('club');
  p.click('person1'); assert.equal(p.doc.activeElement.id, 'person1');
  p.click('kit-sun'); assert.equal(p.doc.activeElement.id, 'kit-sun');
});
await scene('18: a card and the pitch in words', async () => {
  const p = await open();
  p.click('play');
  assert.match(p.$('card1').getAttribute('aria-label'), /^Nil, Middle lane, row 2, legs 3, trust 1 of 3, has the ball, sore at Efe\. “Not to Efe/);
  assert.match(p.$('scene').textContent, /Left: their player is on row \d, moves to row \d\./);
  for (const row of p.$('prefs').children) assert.equal(row.getAttribute('role'), 'group');
});
await scene('19, 20 and 23: what the pitch shows, and when it is drawn', async () => {
  const p = await open({ storage:club({ unlocked:1, current:save(nearly) }) });
  await p.frames(2);
  let n = p.draws.length;
  await p.frames(30);
  assert.equal(p.draws.length, n, 'an idle menu is not redrawn');
  p.click('season'); p.click('prev'); p.click('resume');
  await p.frames(2);
  choice(p, nearly); p.clock.now += 500; p.click('go');
  n = p.draws.length;
  while (p.screen() === 'game') await p.frames();
  assert.ok(p.draws.length > n + 15, 'a play is drawn as it moves');
  await p.frames(2);
  const from = swap(nearly, choose(nearly).sub), end = p.draws.at(-1);
  const { flight } = await import('./club.js'), { spot } = await import('./pitch.js');
  assert.deepEqual(end.mine, LANES.map(l => spot(l, flight(from, won).rows[l], 0)), 'the end card keeps the end of the play');
  n = p.draws.length;
  await p.frames(30);
  assert.equal(p.draws.length, n, 'an idle end card is not redrawn');
  p.win.dispatch('resize'); await p.frames(2);
  assert.ok(p.draws.length > n);
  p.click('home'); p.click('next'); await p.frames(2);
  const teams = new Set(p.draws.slice(-1).map(d => d.team)), first = p.draws[0].team;
  assert.equal(p.$('where').textContent.includes(' / 6'), true);
  p.click('prev'); await p.frames(2);
  assert.ok(!teams.has(p.draws.at(-1).team) || first !== p.draws.at(-1).team, 'the menu shows the side on offer');
});
await scene('21: a resumed match is a run with a result', async () => {
  const storage = club({ current:save(nearly) });
  storage.set('hf-lab-send-localhost', '1');
  const p = await open({ storage, still:true });
  p.click('resume'); p.clock.now += 500;
  await coach(p, 'season');
  const read = () => p.sent.map(o => gunzipSync(Buffer.from(o.body)).toString()).join('\n');
  for (let i = 0; i < 300 && !read().includes('"outcome"'); i++) await new Promise(r => setTimeout(r, 10));
  const text = read();
  assert.match(text, /"resumed":true/);
  assert.match(text, /"outcome":"won"/);
});
await scene('22: a new day redraws the menu before the match', async () => {
  const p = await open({ day:'2027-01-02T23:59:00Z' });
  p.click('daily');
  p.clock.date += 120000;
  p.click('play');
  assert.equal(p.screen(), 'menu');
  assert.match(p.$('where').textContent, /^2027-01-03/);
  p.clock.date += 86400000;
  p.doc.dispatch('visibilitychange');
  assert.match(p.$('where').textContent, /^2027-01-04/);
  p.click('play');
  assert.equal(slot(p, 'daily').day, '2027-01-04');
});
await scene('36 and 47: the first match teaches marking, then arrows, then defending', async () => {
  const p = await open({ still:true }), seen = [];
  p.click('play');
  for (let i = 0; i < 9; i++) {
    const s = stateOf(p, 'season');
    seen.push([s.side, p.$('tip').hidden ? '' : p.$('tip').textContent]);
    choice(p, s); p.clock.now += 500; p.click('go');
  }
  assert.match(seen[0][1], /marked/);
  const defend = seen.findIndex(([side]) => side === 1);
  assert.ok(defend > 0);
  assert.match(seen[defend][1], /numbered arrow/);
  assert.match(seen.find(([side, words], i) => i && side === 0 && words)[1], /^Red arrows/);
  assert.equal(seen.filter(([, words]) => words).length, 3);
  p.click('pause'); p.click('leave'); p.click('how');
  assert.deepEqual([p.screen(), p.doc.activeElement.id], ['options', 'rulesTitle']);
});
await scene('49: taking off a fresh player shows its cost', async () => {
  const p = await open();
  p.click('play'); p.click('bench0');
  assert.match(p.$('card0').textContent, /costs ♥/);
  p.click('card0');
  assert.match(p.$('effect').textContent, /Efe ♥−1: taken off fresh/);
});
await scene('50: only the taught order is refused at the start', async () => {
  const p = await open();
  p.click('play');
  assert.deepEqual(LANES.map(l => p.$('card' + l).className.includes('no')), [false, true, false]);
  p.click('daily');
  const q = await open();
  q.click('daily'); q.click('play');
  assert.deepEqual(LANES.map(l => q.$('card' + l).className.includes('no')), [false, false, false]);
});
await scene('56: a goal is told when the ball is in', async () => {
  const s = setPiece(0), [a, b] = solve(s), mid = play(s, a);
  const p = await open({ storage:club({ current:save(mid) }) });
  p.click('pieces'); p.click('resume');
  if (b.sub) { p.click('bench' + b.sub[1]); p.click('card' + b.sub[0]); }
  for (const l of LANES) { p.click('card' + l); p.click('call-' + b.calls[l]); }
  p.clock.now += 500; p.click('go');
  await p.frames(10);
  assert.equal(p.$('toast').hidden, true);
  await p.frames(16);
  assert.deepEqual([p.$('toast').hidden, p.screen()], [false, 'game']);
  assert.match(p.$('toast').textContent, /GOAL/);
  await p.frames(30);
  assert.equal(p.screen(), 'end');
  assert.deepEqual(p.save().solved, [0]);
});
await scene('a full disk says so and the match goes on', async () => {
  const p = await open({ still:true });
  p.storage.full = true;
  p.click('play');
  assert.equal(p.$('warning').hidden, false);
  p.clock.now += 500; p.click('go'); p.clock.now += 500; p.click('go');
  assert.match(p.$('eyebrow').textContent, /Play 3/);
});
// The problems of the second review.
await scene('b1: Undo of a change on the bench brings the orders back', async () => {
  const p = await open({ storage:club({ wins:1 }) }), orders = () => LANES.map(l => p.$('card' + l).querySelector('em').textContent);
  p.click('play');
  p.click('card2'); p.click('call-run');                             // one order picked by hand
  const was = [orders(), p.$('effect').textContent];
  for (const l of LANES) {
    p.click('bench0'); p.click('card' + l);
    assert.notDeepEqual([orders(), p.$('effect').textContent], was);
    p.click('undo');
    assert.deepEqual([orders(), p.$('effect').textContent], was);
  }
  assert.ok(!p.$('card1').className.includes('no'));
});
await scene('b2: Last play goes away once plays move again', async () => {
  const p = await open({ still:true });
  p.click('play'); p.clock.now += 500; p.click('go');
  assert.equal(p.$('last').hidden, false);
  p.click('pause');
  [...p.$('prefs').walk()].find(n => n.tag === 'button' && n.textContent === 'Full').click();
  p.click('return'); p.clock.now += 500; p.click('go');
  await p.frames(60);
  assert.equal(slot(p, 'season').moves.length, 2);
  assert.equal(p.$('last').hidden, true);
});
// A match won against the second side, not credited.
const busWon = (() => { for (let seed = 1; ; seed++) { let s = start({ team:1, seed }); while (!s.outcome) s = play(s, choose(s)); if (s.outcome === 'won') return s; } })();
await scene('b3: Play again after a finished match was resumed is the same opponent', async () => {
  const p = await open({ storage:club({ unlocked:3, seed:busWon.seed, open:{ season:save(busWon) } }) });
  assert.match(p.$('where').textContent, /Foxes/);
  p.click('resume');
  assert.equal(p.screen(), 'end');
  p.click('retry');
  assert.equal(slot(p, 'season').team, 1);
  const s = setPiece(3), q = await open({ storage:club({ unlocked:3, open:{ pieces:save(solve(s).reduce(play, s)) } }) });
  q.click('pieces'); q.click('resume'); q.click('home');
  assert.match(q.$('where').textContent, /^Puzzle 4/);
  q.click('season');
  assert.match(q.$('where').textContent, /Foxes/);                   // a puzzle does not move the season
});
await scene('b4: Start new credits a match that is already over', async () => {
  const p = await open({ storage:club({ current:save(won) }) });
  p.click('play');
  assert.deepEqual([p.screen(), p.save().wins, p.save().unlocked, slot(p, 'season')], ['end', 1, 1, null]);
  p.click('retry');
  assert.deepEqual([p.screen(), slot(p, 'season').moves.length, p.save().wins], ['game', 0, 1]);
});
await scene('b5: one season match open in two tabs counts once', async () => {
  const mine = choose(nearly);
  let other;
  for (const l of LANES) for (const o of Object.keys(council(nearly)[l])) {
    const calls = mine.calls.with(l, o);
    if (!mine.sub && o !== mine.calls[l] && play(nearly, { sub:null, calls }).outcome === 'won') other ??= calls;
  }
  assert.ok(other, 'no second winning play');
  const p = await open({ storage:club({ current:save(nearly) }), still:true });
  p.click('resume');
  const theirs = p.save();
  bank(theirs, won);                                                 // tab A ends it, and is already in the next match
  theirs.open.season = save(start({ team:1, seed:2 }));
  p.other(theirs);
  for (const l of LANES) { p.click('card' + l); p.click('call-' + other[l]); }
  p.clock.now += 500; p.click('go');
  assert.equal(p.screen(), 'end');
  assert.deepEqual(p.save(), theirs);
  p.click('retry');                                                  // the next match here counts again
  assert.equal(slot(p, 'season').seed, 2);
});

assert.deepEqual(failed, []);
console.log('page: ' + ran + ' scenes passed');
