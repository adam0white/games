// Paper Pitch, "Finish my move": the link's text, and which goals are offered (experiments/small/pitch/finish.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, apply, legal, solve, rungTurn, mulberry32, fromMoves } from '../experiments/small/pitch/sim.js';
import { SIZES } from '../experiments/small/pitch/extras.js';
import { goalTurn, betterGoal, encode, decode, position, passOn, finishUrl } from '../experiments/small/pitch/finish.js';

function game(seed, [w, h] = [8, 10], blue = 6, red = 3) {
  const rng = mulberry32(seed), s = create(w, h, seed & 1);
  while (s.winner < 0) for (const d of rungTurn(s, s.turn ? red : blue, rng)) apply(s, d);
  return s;
}
const goals = [];
for (const size of Object.values(SIZES)) for (let seed = 1; seed <= 60; seed++) { const s = game(seed, size), g = goalTurn(s); if (g) goals.push({ s, g }); }

test('a goal goes into a link and comes back as the same position and the same finish', () => {
  assert.ok(goals.length >= 20, `${goals.length} goals to send in 240 sheets`);
  for (const { s, g } of goals) {
    const f = decode(encode(g)); assert.ok(f, encode(g));
    const p = position(f);
    assert.equal(p.turn, 0); assert.equal(p.winner, -1); assert.ok(f.finish.length >= 3);
    assert.equal(solve(p, 2), null, 'not a goal in one or two lines');
    for (const d of f.finish) apply(p, d);
    assert.deepEqual([p.winner, p.how, p.log], [0, 'goal', s.log]);
  }
});

test('only a whole scoring turn of the player is offered', () => {
  let other = 0;
  for (let seed = 1; seed <= 80; seed++) { const s = game(seed, [8, 10], 3, 6); if (s.winner !== 0 || s.how !== 'goal') { other++; assert.equal(goalTurn(s), null); } }
  assert.ok(other > 10);
  const short = fromMoves(8, 10, 0, '0'); assert.equal(goalTurn(short), null, 'a sheet in play');
});

test('a link that breaks a rule is no link', () => {
  const { g } = goals[0], ok = encode(g), parts = ok.split('.');
  const with_ = (i, v) => parts.map((p, k) => (k === i ? v : p)).join('.');
  assert.ok(decode(ok));
  for (const bad of ['', null, undefined, 'x', with_(0, '2'), with_(1, '9x9'), with_(1, '80x80'), with_(2, '2'), with_(3, ''), with_(3, g.moves + '8'),
    with_(3, g.moves + '0'), with_(3, g.moves.slice(0, -1)), with_(3, '04' + g.moves), with_(3, '0'.repeat(5000)), with_(4, '0'), with_(4, String(g.moves.length + 1)), with_(4, String(g.n + 1)), with_(4, ''), ok + '.1', ok + '\n'])
    assert.equal(decode(bad), null, String(bad).slice(0, 60));
  // Any one changed digit is refused or still a legal goal; it never throws and never gives a broken sheet.
  for (let i = 0; i < g.moves.length; i++) for (let d = 0; d < 8; d++) {
    const f = decode(with_(3, g.moves.slice(0, i) + d + g.moves.slice(i + 1)));
    if (f) { const p = position(f); for (const x of f.finish) { assert.ok(legal(p).includes(x)); apply(p, x); } assert.equal(p.winner, 0); }
  }
});

test('the harder goal is the one to send; a friend passes on the same position', () => {
  const a = { shortest: 3, n: 9 }, b = { shortest: 4, n: 4 }, c = { shortest: 4, n: 6 };
  assert.equal(betterGoal(null, a), a); assert.equal(betterGoal(a, null), a);
  assert.equal(betterGoal(a, b), b); assert.equal(betterGoal(b, a), b); assert.equal(betterGoal(b, c), c);
  const f = decode(encode(goals[0].g)), mine = solve(position(f), 7) ?? f.finish, next = decode(encode(passOn(f, mine)));
  assert.equal(next.setup, f.setup); assert.deepEqual(next.finish, mine);
  const url = new URL(finishUrl(goals[0].g, { href: 'https://example.test/small/pitch/?lang=tr&room=ABCD#x' }));
  assert.deepEqual([...url.searchParams.keys()], ['finish']); assert.equal(url.hash, ''); assert.deepEqual(decode(url.searchParams.get('finish')), f);
});
