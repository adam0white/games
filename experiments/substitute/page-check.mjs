// Runs the real page in Node on a stand-in browser (page-stub.mjs). No layout, no WebGL: how things look is not checked here.
// check.mjs runs it at the end. Alone: node experiments/substitute/page-check.mjs
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { open } from './page-stub.mjs';
import { start, play, replay, save, setPiece, swap, council, LANES } from './sim.js';
import { choose, solve, usual, gone } from './bots.js';
import { preset, bank, lists } from './club.js';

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
  assert.deepEqual([p.screen(), p.save().wins, p.save().beaten, slot(p, 'season')], ['end', 1, ['sunday'], null]);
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
  const old = { v:1, seed:9, best:{ sunday:900, 'day:2026-12-20':700 }, hearts:[2,1,2,1,2], sore:[1,-1,-1,-1,-1], lineup:[3,1,4], traits:['wind','heart'],
    cups:['cupClean','cupPeace'], solved:[0,1,2], efe:4, mends:2, wins:6, days:['2026-12-20'], last:save(won) };
  const half = save(play(start({ team:0, seed:9 }), { sub:null, calls:['hold','hold','hold'] }));
  const p = await open({ storage:club({ ...old, unlocked:4, current:half }) });
  p.click('club');
  p.click('person0'); p.click('person1');                            // a change, and back: two writes
  p.click('person0'); p.click('person1');
  const { open:places, current, ...rest } = p.save();
  const { beaten, opened, again, stars, talk, notes, tale, finale, ...same } = rest;
  assert.deepEqual(same, old);                                       // all but the count of beaten sides, which became their ids
  assert.deepEqual([beaten, opened], [['sunday','bus','hounds','foxes'], ['mirrors']]);
  assert.deepEqual([again, stars, talk, notes, tale.whole, finale], [[], [], false, null, false, null]);      // new, and empty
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
  const theirs = { v:1, seed:5, beaten:['sunday','bus','hounds'], wins:3, best:{ sunday:900 }, hearts:[2,2,2,2,2], sore:[-1,-1,-1,-1,-1], lineup:[2,1,0], cups:['cupClean'], traits:['heart'], solved:[0,1], days:['2026-12-20'] };
  p.storage.set('substitute:club', JSON.stringify(theirs));           // no storage event: a frozen tab may miss it
  p.click('play');
  const now = p.save();
  for (const k of ['seed','beaten','wins','best','hearts','lineup','cups','traits','solved','days']) assert.deepEqual(now[k], theirs[k], k);
  p.click('pause'); p.click('leave');
  for (let i = 0; i < 4; i++) p.click('next');
  assert.equal(p.$('play').disabled, true);
  p.other({ ...now, beaten:[...now.beaten, 'mirrors'] });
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
  assert.match(p.$('where').textContent, /Mirrors/);
  p.click('resume');
  assert.equal(p.screen(), 'end');
  p.click('retry');
  assert.equal(p.screen(), 'dressing');                              // a season match now starts from the dressing room
  assert.match(p.$('nextUp').textContent, /The Bus/);
  p.click('kickoff');
  assert.equal(slot(p, 'season').team, 1);
  const s = setPiece(3), q = await open({ storage:club({ unlocked:3, open:{ pieces:save(solve(s).reduce(play, s)) } }) });
  q.click('pieces'); q.click('resume'); q.click('home');
  assert.match(q.$('where').textContent, /^Puzzle 4/);
  q.click('season');
  assert.match(q.$('where').textContent, /Mirrors/);                 // a puzzle does not move the season
});
await scene('b4: Start new credits a match that is already over', async () => {
  const p = await open({ storage:club({ current:save(won) }) });
  p.click('play');
  assert.deepEqual([p.screen(), p.save().wins, p.save().beaten, slot(p, 'season')], ['end', 1, ['sunday'], null]);
  p.click('retry'); p.click('kickoff');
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
  theirs.talk = false;
  p.other(theirs);
  for (const l of LANES) { p.click('card' + l); p.click('call-' + other[l]); }
  p.clock.now += 500; p.click('go');
  assert.equal(p.screen(), 'end');
  assert.deepEqual(p.save(), theirs);
  p.click('retry');                                                  // the next match here counts again
  assert.deepEqual([p.screen(), slot(p, 'season').seed, slot(p, 'season').team], ['game', 2, 0]);
});

// The shot clock, the season's order and the save of the old rules.
const dots = p => p.$('clockDots').children.map(n => n.className.includes('full') ? '●' : '○').join('');
// Four plays from the kick-off that keep the ball without a goal, so the whistle goes.
const keeping = (function find(s, line) {
  if (line.length === 4) return line;
  const said = council(s);
  for (const a of Object.keys(said[0])) for (const b of Object.keys(said[1])) for (const c of Object.keys(said[2])) {
    const next = play(s, { sub:null, calls:[a, b, c] }), whistle = next.events.some(e => e[0] === 'late');
    const done = (line.length === 3 ? whistle : next.side === 0 && next.poss === line.length + 1) && find(next, [...line, [a, b, c]]);
    if (done) return done;
  }
  return null;
})(start({ team:0, seed:1 }), []);
await scene('clock: dots, warning, whistle, in both languages', async () => {
  for (const [query, us, warn, gone, told] of [['', 'Us', 'Shoot or lose it', /^.*Time is up: the ball goes to them\./, /Time ran out/], ['?lang=tr', 'Biz', 'Vur ya da kaybet', /Süre dolar: top onlara geçer\./, /Süre doldu/]]) {
    const p = await open({ query, storage:club({ wins:1 }) }), order = calls => { for (const l of LANES) { p.click('card' + l); p.click('call-' + calls[l]); } };
    assert.equal(p.$('clock').hidden, true);
    p.click('play');
    assert.deepEqual([p.$('clock').hidden, p.$('clockWho').textContent, dots(p), p.$('clockLast').textContent], [false, us, '○○○○', '']);
    for (let n = 1; n <= 3; n++) {
      order(keeping[n - 1]);
      p.clock.now += 500; p.click('go'); await p.frames(40);
      assert.equal(dots(p), '●'.repeat(n) + '○'.repeat(4 - n));
    }
    assert.equal(p.$('clockLast').textContent, warn);
    assert.ok(p.$('clock').className.includes('last') && p.$('scene').textContent.includes(warn));
    order(keeping[3]);
    assert.match(p.$('effect').textContent, gone);
    assert.equal(p.$('effect').className, 'bad');
    p.clock.now += 500; p.click('go'); await p.frames(3);
    assert.match(p.$('toast').textContent, told);
    await p.frames(40);
    assert.deepEqual([stateOf(p, 'season').side, dots(p), p.$('clock').className], [1, '○○○○', 'them']);
    p.click('pause'); assert.equal(p.$('clock').hidden, true);
    p.click('return'); assert.equal(p.$('clock').hidden, false);
    p.click('pause'); p.click('leave'); assert.equal(p.$('clock').hidden, true);
    p.click('pieces'); p.click('play'); assert.equal(p.$('clock').hidden, true, 'a puzzle has no clock');
  }
});
await scene('clock: the first match explains it when it is half full', async () => {
  const p = await open({ still:true }), seen = [];
  p.click('play');
  for (let i = 0; i < 13; i++) { seen.push([stateOf(p, 'season').poss, p.$('tip').hidden ? '' : p.$('tip').textContent]); p.clock.now += 500; p.click('go'); }
  const at = seen.findIndex(([, words]) => /^Dots at the top/.test(words)), words = seen.map(x => x[1]).filter(Boolean);
  assert.ok(at >= 0 && seen[at][0] >= 2);
  assert.equal(new Set(words).size, words.length, 'a tip came twice');
});
await scene('clock: someone who played before it is told once', async () => {
  const p = await open({ still:true, storage:club({ wins:2 }) }), tips = [];
  const run = q => { for (const calls of keeping) { for (const l of LANES) { q.click('card' + l); q.click('call-' + calls[l]); } q.clock.now += 500; q.click('go'); if (!q.$('tip').hidden) tips.push(q.$('tip').textContent); } };
  p.click('play'); run(p);
  assert.equal(tips.length, 1);
  assert.match(tips[0], /^Dots at the top/);
  const q = await open({ still:true, storage:p.storage });
  q.click('play'); q.click('play');                                  // Start new, then sure
  assert.equal(stateOf(q, 'season').turn, 0);
  run(q);
  assert.equal(tips.length, 1);
});
await scene('a half-played match of the old rules goes, with a notice, once', async () => {
  const half = { ...save(play(start({ team:1, seed:9 }), { sub:null, calls:['hold','hold','hold'] })), v:1 };
  const p = await open({ storage:club({ seed:9, unlocked:1, wins:1, best:{ sunday:900 }, traits:['brave'], cups:['cupClean'], hearts:[2,1,2,1,2], open:{ season:half } }) });
  assert.match(p.$('problem').textContent, /half-played match was removed/);
  assert.deepEqual([p.$('resume').hidden, p.$('play').textContent, p.$('play').disabled, p.$('where').textContent], [true, 'Play', false, '2 / 6 · The Bus']);
  const { beaten, wins, best, traits, cups, hearts, seed } = p.save();
  assert.deepEqual({ beaten, wins, best, traits, cups, hearts, seed }, { beaten:['sunday'], wins:1, best:{ sunday:900 }, traits:['brave'], cups:['cupClean'], hearts:[2,1,2,1,2], seed:9 });
  const q = await open({ storage:p.storage });
  assert.doesNotMatch(q.$('problem').textContent, /removed/);
  q.click('play');
  assert.deepEqual([slot(q, 'season').v, slot(q, 'season').team], [2, 1]);
});
await scene('the season goes on in its own order', async () => {
  let s; for (let seed = 1; ; seed++) { s = start({ team:4, seed }); while (!s.outcome) s = play(s, choose(s)); if (s.outcome === 'won') break; }
  const p = await open({ storage:club({ seed:s.seed, beaten:['sunday','bus'], opened:['mirrors'], open:{ season:save(s) } }) });
  p.click('resume');
  assert.deepEqual([p.save().beaten, p.$('forward').disabled], [['sunday','bus','mirrors'], false]);
  p.click('forward');
  assert.match(p.$('nextUp').textContent, /^Next: Foxes\./);
  p.click('kickoff');
  assert.equal(slot(p, 'season').team, 3);                            // after the Mirrors the Foxes, not the Crown
  p.click('pause'); p.click('leave');
  assert.equal(p.$('where').textContent, '5 / 6 · Foxes');
  p.click('next');
  assert.deepEqual([p.$('where').textContent, p.$('play').disabled], ['6 / 6 · The Crown', true]);
});

// ----- the dressing room and the second leg -----
const cards = p => p.$('talkers').children;
await scene('dressing room: one talk, given when you kick off', async () => {
  const storage = club({ hearts:[1,1,1,1,1], open:{ season:save(won) } });
  const p = await open({ storage });
  p.click('resume'); p.click('forward');
  assert.deepEqual([p.screen(), p.doc.activeElement.id, p.$('title').textContent, p.$('eyebrow').textContent, cards(p).length], ['dressing', 'title', 'Dressing room', '2 / 6', 5]);
  const was = p.save(), low = was.hearts.findIndex(h => h < 2), sore = was.sore.findIndex(x => x >= 0);
  assert.ok(low >= 0 && sore >= 0 && was.talk);
  for (const card of cards(p)) assert.match(card.textContent, /“[^{}]+”/);
  p.click('listen' + low);
  assert.deepEqual([p.$('listen' + low).getAttribute('aria-pressed'), p.doc.activeElement.id], ['true', 'listen' + low]);
  p.click('settle' + sore);                                          // a change of mind: still one talk
  assert.deepEqual([p.$('listen' + low).getAttribute('aria-pressed'), p.$('settle' + sore).getAttribute('aria-pressed')], ['false', 'true']);
  assert.deepEqual([p.save().hearts, p.save().sore], [was.hearts, was.sore], 'nothing is given before the kick-off');
  p.click('dressingBack');                                           // the talk waits, over a reload too
  assert.deepEqual([p.screen(), p.save().talk], ['menu', true]);
  const q = await open({ storage });
  q.click('play');
  assert.equal(q.screen(), 'dressing');
  q.click('listen' + low); q.click('kickoff');
  const now = q.save();
  assert.deepEqual([q.screen(), now.talk, now.hearts, now.sore], ['game', false, was.hearts.with(low, was.hearts[low] + 1), was.sore]);
  assert.deepEqual([slot(q, 'season').hearts, slot(q, 'season').sore, slot(q, 'season').team], [now.hearts, now.sore, 1]);
  q.click('pause'); q.click('leave'); q.click('play');               // no second talk for the same match
  assert.equal(q.screen(), 'game');
});
await scene('dressing room: leaving without a talk costs only the talk; another tab may have used it', async () => {
  const one = club({ open:{ season:save(won) } }), p = await open({ storage:one });
  p.click('resume'); p.click('forward');
  const was = p.save();
  p.click('kickoff');
  assert.deepEqual([p.screen(), p.save().hearts, p.save().sore, p.save().talk], ['game', was.hearts, was.sore, false]);
  const q = await open({ storage:club({ open:{ season:save(won) } }) });
  q.click('resume'); q.click('forward');
  q.other({ ...q.save(), talk:false });
  assert.equal(q.screen(), 'menu');
});
await scene('dressing room: not after a puzzle or a daily', async () => {
  const s = setPiece(0), p = await open({ storage:club({ open:{ pieces:save(solve(s).reduce(play, s)) } }) });
  p.click('pieces'); p.click('resume'); p.click('forward');
  assert.deepEqual([p.screen(), slot(p, 'pieces').puzzle, p.save().talk], ['game', 1, false]);
  let d = start({ day:'2027-01-02' }); while (!d.outcome) d = play(d, choose(d));
  const q = await open({ storage:club({ open:{ daily:save(d) } }) });
  q.click('daily'); q.click('resume'); q.click('retry');
  assert.deepEqual([q.screen(), q.save().talk], ['game', false]);
});
const sides = ['sunday','bus','hounds','mirrors','foxes','crown'];
const beat = (team, leg) => { for (let seed = 1; ; seed++) { let s = start({ team, seed, leg }); while (!s.outcome) s = play(s, choose(s)); if (s.outcome === 'won') return s; } };
await scene('the ending, then the rematches a goal down, in both languages', async () => {
  const crown = beat(5, 1);
  for (const [query, title, again] of [['', 'You beat them all', /^Rematch 1 \/ 6/], ['?lang=tr', 'Hepsini yendin', /^Rövanş 1 \/ 6/]]) {
    const p = await open({ query, storage:club({ seed:crown.seed, beaten:sides.slice(0, 5), open:{ season:save(crown) } }) });
    p.click('resume');
    assert.ok(p.save().cups.includes('cupSeason') && !p.$('forward').disabled);
    p.click('forward');
    assert.deepEqual([p.screen(), p.$('title').textContent, p.$('farewell').children.length, p.$('team').children.length], ['ending', title, 5, 5]);
    p.click('endingOn');
    assert.deepEqual([p.screen(), p.save().finale], ['dressing', null]);
    assert.match(p.$('eyebrow').textContent, again);
    p.click('kickoff');
    assert.deepEqual([slot(p, 'season').leg, slot(p, 'season').team, stateOf(p, 'season').goals], [2, 0, [0,1]]);
    assert.match(p.$('title').textContent, / 0 – 1 /);
    assert.match(p.$('tip').textContent, /☆ .*Nil/);
  }
});
await scene('a save with every side beaten opens the rematches, and the last one ends the season', async () => {
  const p = await open({ storage:club({ seed:9, unlocked:6, wins:6, best:{ crown:640 } }) });
  assert.deepEqual([p.screen(), p.$('where').textContent, p.$('play').disabled], ['menu', 'Rematch 1 / 6 · Sunday Legs', false]);
  p.click('next');
  assert.deepEqual([p.$('where').textContent, p.$('play').disabled], ['Rematch 2 / 6 · The Bus', true]);
  p.click('prev'); p.click('prev');
  assert.match(p.$('where').textContent, /^6 \/ 6 · The Crown/);
  assert.match(p.$('problem').textContent, /640/);
  const crown = beat(5, 2), q = await open({ storage:club({ seed:crown.seed, unlocked:6, again:sides.slice(0, 5), open:{ season:save(crown) } }) });
  q.click('resume');
  assert.ok(q.save().cups.includes('cupLeg') && q.save().best['crown:2'] > 0);
  q.click('forward');
  assert.deepEqual([q.screen(), q.$('title').textContent], ['ending', 'You beat them all twice']);
  q.click('endingOn');
  assert.equal(q.screen(), 'menu');
});

// ----- "win it back" and "this one is gone" -----
const give = (p, move) => {
  if (move.sub) { p.click('bench' + move.sub[1]); p.click('card' + move.sub[0]); }
  for (const l of LANES) { p.click('card' + l); p.click('call-' + move.calls[l]); }
  p.clock.now += 500; p.click('go');
};
const shows = (p, ...ids) => ids.map(id => !p.$(id).shut);
// For a puzzle: a first play after which it can still be solved, and one after which it cannot.
const firsts = n => {
  const s = setPiece(n), said = council(s), out = {};
  for (const a of Object.keys(said[0])) for (const b of Object.keys(said[1])) for (const c of Object.keys(said[2])) {
    const move = { sub:null, calls:[a, b, c] }, next = play(s, move);
    if (!next.outcome) out[gone(next) ? 'dead' : 'alive'] ??= move;
  }
  return out;
};
await scene('gone: said at once in both lists and both languages, and only then', async () => {
  for (const [query, words] of [['', /^This one is gone\. Your first play decided it\.$/], ['?lang=tr', /^Bu bulmaca artık çözülmez\./]]) for (const aim of ['score','win']) {
    const n = lists[aim].find(n => firsts(n).alive && firsts(n).dead), { alive, dead } = firsts(n);
    for (const still of [true, false]) {
      const p = await open({ query, still, storage:club({ seed:3, solved:lists[aim].filter(m => m < n) }) });
      p.click('pieces'); if (aim === 'win') p.click('listWin');
      p.click('play');
      assert.deepEqual([slot(p, 'pieces').puzzle, ...shows(p, 'gone','cards','go')], [n, false, true, true]);
      give(p, alive); await p.frames(60);
      assert.deepEqual([stateOf(p, 'pieces').turn, ...shows(p, 'gone','cards','go')], [1, false, true, true], 'not while there is a way');
      p.click('pause'); p.click('leave'); p.click('play'); p.click('play');
      give(p, dead); await p.frames(60);
      assert.deepEqual(shows(p, 'gone','tryAgain','playOn','cards','calls','benchrow','effect','go','tip'), [true, true, true, false, false, false, false, false, false]);
      assert.match(p.$('goneText').textContent, words);
      assert.equal(p.doc.activeElement.id, 'goneText');
      p.clock.now += 500; p.$('go').click();
      assert.equal(slot(p, 'pieces').moves.length, 1, 'no order goes through meanwhile');
      p.click('pause'); p.click('return');
      p.click('pause'); p.click('leave'); p.click('resume');
      assert.deepEqual(shows(p, 'gone','go'), [true, false], 'it is said again after a break');
      p.click('playOn');
      assert.deepEqual([...shows(p, 'gone','go','cards'), p.doc.activeElement.id], [false, true, true, 'go']);
      p.click('card0');
      assert.equal(p.$('gone').hidden, true);
      p.click('pause'); p.click('leave'); p.click('resume'); p.click('tryAgain');
      assert.deepEqual([p.screen(), slot(p, 'pieces').puzzle, slot(p, 'pieces').moves, ...shows(p, 'gone','go')], ['game', n, [], false, true]);
    }
  }
});
await scene('gone: never in a match', async () => {
  const p = await open({ still:true });
  p.click('play');
  for (let i = 0; i < 6; i++) { p.clock.now += 500; p.click('go'); assert.equal(p.$('gone').hidden, true); }
});
const lostFirst = (() => { let s = start({ team:0, seed:1 }); while (!s.outcome) s = play(s, choose(s, 'careless')); return s; })();
await scene('win it back: opens after the first season match and is offered on its end card', async () => {
  for (const [query, word, first] of [['', 'Practise winning it back', 'Win it back 1 / 12'], ['?lang=tr', 'Top kapma alıştırması', 'Topu kap 1 / 12']]) {
    const p = await open({ query, still:true });
    p.click('pieces');
    assert.equal(p.$('lists').hidden, true, 'a new player sees one list');
    p.click('season');
    const q = await open({ query, still:true, storage:club({ open:{ season:save(lostFirst) } }) });
    q.click('resume');
    assert.deepEqual([q.screen(), q.$('practise').disabled, q.$('practise').className.includes('gone'), q.$('practise').textContent], ['end', false, false, word]);
    q.click('practise');
    assert.deepEqual([q.screen(), slot(q, 'pieces').puzzle, q.save().talk, q.$('tip').hidden], ['game', 12, true, false]);
    q.click('pause'); q.click('leave');
    assert.deepEqual([q.$('lists').hidden, q.$('where').textContent, q.$('listWin').getAttribute('aria-pressed')], [false, first, 'true']);
    q.click('next');
    assert.equal(q.$('play').disabled, true);
    q.click('listScore');
    assert.deepEqual([q.$('where').textContent.endsWith(' 1 / 12'), q.$('listScore').getAttribute('aria-pressed'), q.doc.activeElement.id], [true, 'true', 'listScore']);
    q.click('season'); q.click('play');
    assert.equal(q.screen(), 'dressing', 'the talk waited');
    q.click('kickoff');
    assert.equal(q.$('tip').hidden, false, 'the first-match tips go on');
  }
});
await scene('win it back: the offer never drops a half-played puzzle, and goes away', async () => {
  const half = save(play(setPiece(2), firsts(2).alive ?? firsts(2).dead));
  const p = await open({ storage:club({ open:{ season:save(lostFirst), pieces:half } }) });
  p.click('resume'); p.click('practise');
  assert.deepEqual([p.screen(), slot(p, 'pieces'), p.$('resume').hidden], ['menu', half, false]);
  assert.match(p.$('resume').textContent, /Puzzle 3$/);
  const q = await open({ storage:club({ solved:[12], open:{ season:save(won) } }) });
  q.click('resume'); assert.equal(q.$('practise').disabled, true, 'won, and it is known');
  const t = await open({ storage:club({ solved:[12] }) });
  t.click('play'); assert.equal(t.$('tip').hidden, false, 'practice does not end the first-match tips');
  const r = await open({ storage:club({ solved:lists.win, open:{ season:save(lostFirst) } }) });
  r.click('resume'); assert.equal(r.$('practise').disabled, true, 'nothing is left');
});
await scene('win it back: goal in the title, next one, own trophy', async () => {
  for (const [query, title, now, done, kept, cup] of [['', 'Take the ball in 2 plays', 'Take the ball now', 'Ball won!', 'They kept it', /Win it back/], ['?lang=tr', '2 turda topu kap', 'Topu şimdi kap', 'Topu kaptın!', 'Top onlarda kaldı', /Topu kap/]]) {
    const p = await open({ query, still:true, storage:club({ seed:3, solved:lists.win.slice(0, 7) }) });
    p.click('pieces'); p.click('listWin'); p.click('play');
    assert.equal(p.$('title').textContent, title);
    const [a, b] = solve(setPiece(19));                              // the eighth takes both plays
    give(p, a);
    assert.equal(p.$('title').textContent, now);
    give(p, b);
    assert.deepEqual([p.screen(), p.$('outcome').textContent, p.save().solved.includes(19), p.$('forward').disabled], ['end', done, true, false]);
    p.click('forward');
    assert.equal(slot(p, 'pieces').puzzle, 20);
    const q = await open({ query, still:true, storage:club({ seed:3, solved:lists.win.slice(0, -1) }) });
    q.click('pieces'); q.click('listWin'); q.click('play');
    for (const move of solve(setPiece(23))) give(q, move);
    assert.deepEqual([q.save().cups.includes('cupBack'), q.save().cups.includes('cupPieces'), q.$('forward').disabled], [true, false, true]);
    assert.match(q.$('award').textContent, cup);
    const r = await open({ query, still:true, storage:club({ seed:3 }) });
    r.click('pieces'); r.click('listWin'); r.click('play');
    give(r, { calls:['hold','hold','hold'] });
    if (r.screen() === 'game') { if (!r.$('gone').hidden) r.click('playOn'); r.$('go').click(); r.clock.now += 500; r.click('go'); }
    assert.deepEqual([r.screen(), [kept, query ? 'Gol yedin' : 'They scored'].includes(r.$('outcome').textContent), r.save().solved], ['end', true, []]);
  }
});
await scene('win it back: an old save with all twelve keeps its trophy and starts on the new list', async () => {
  const p = await open({ storage:new Map([['substitute:club', JSON.stringify({ v:1, seed:9, wins:3, unlocked:3, solved:lists.score, cups:['cupPieces'] })]]) });
  p.click('pieces');
  assert.deepEqual([p.$('where').textContent, p.$('listScore').textContent, p.$('listWin').textContent], ['Win it back 1 / 12', 'Score 12/12', 'Win it back 0/12']);
  assert.deepEqual([p.save()?.cups ?? ['cupPieces'], p.$('play').disabled], [['cupPieces'], false]);
});

assert.deepEqual(failed, []);
console.log('page: ' + ran + ' scenes passed');
