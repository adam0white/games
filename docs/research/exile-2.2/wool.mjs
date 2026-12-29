// Synthetic solo households. Run from the games root. Setup supplies the founder
// and places speakers within reach. Both cart trips use ordinary paid tickets.
import assert from 'node:assert/strict';
import { act, ask, finish, founder, option, row, stand, view } from '../../../scripts/exile-coat-fixture.mjs';
import { newGamePlus, settle } from '../../../experiments/exile/hf/playback.js';
import { forSeat, reopen, snapshot } from '../../../experiments/exile/hf/host.js';
import { tick } from '../../../experiments/exile/frontier/simulation.js';
import { cartTicket } from '../../../experiments/exile/frontier/cart.js';
import { clockText } from '../../../experiments/exile/frontier/mechanics.js';
import { lotQuote } from '../../../experiments/exile/frontier/economy.js';
import { onDuty } from '../../../experiments/exile/frontier/attendance.js';
import { deposits } from '../../../experiments/exile/frontier/story/coat-post.js';
import { balance, customs } from '../../../experiments/exile/frontier/story/coat.js';

const options = { seed: 258, difficulty: 'hearth', lived: true };
const owing = p => balance(p.story.coat);
function at(w, t, time) {
  while (w.tick < t) tick(w);
  assert.deepEqual([w.tick, clockText(w)], [t, time]);
}
function talk(w, npc, key) {
  const p = w.players.p1;
  return act(w, p, ask(w, p, npc, key)).message;
}

const { w: start, record } = settle(options), first = start.players.p1;
founder(start, first);
talk(start, 'ivo', 'open');
stand(start, first, 'dena');
at(start, 250, '09:00');
for (const [key, side, n] of [['wood', 'sell', 5], ['wool', 'buy', 4]]) {
  for (let i = 0; i < 2; i++) act(start, first, lotQuote(start, first, 'hill', key, side, n));
}
assert.deepEqual([start.market.hill.wool, onDuty(start, 'dena').until], [4, 505]);
talk(start, 'dena', 'borrow');
assert.deepEqual([first.title, start.market.hill.wool, owing(first)], ['Rowan', 2, 2]);
const saved = snapshot(start);

function crossing(late, repay) {
  const w = reopen(saved), p = w.players.p1, m = w.market.hill;
  at(w, late ? 255 : 254, late ? '09:01' : '09:00');
  act(w, p, lotQuote(w, p, 'hill', 'wool', 'sell', 1));
  at(w, 255, '09:01');
  assert.deepEqual([m.wool, m.rope, p.bag.wool, p.bag.coin, owing(p)], [3, 4, 10, 37, 2]);
  const duty = onDuty(w, 'dena');
  assert.equal(late ? duty.missed : duty.until, late ? 'wool' : 505);
  act(w, p, cartTicket(w, p, 'camp'));
  at(w, 325, '09:18');
  const bag = { ...p.bag }, age = p.story.age;
  for (const key of ['apprentice', 'plan', 'sign']) {
    act(w, p, { kind: 'choice', npc: 'home', choice: option(w, p, 'home', key, 'home').id });
  }
  assert.deepEqual([w.tick, p.title, p.bag, owing(p)], [325, 'Aster', bag, 2]);
  assert.equal(p.story.lineage[0].age - age, 22);
  at(w, 385, '09:32');
  act(w, p, cartTicket(w, p, 'hill'));
  at(w, 450, '09:48');
  assert.deepEqual([p.bag.coin, m.wool, onDuty(w, 'dena').until], [35, 3, late ? 880 : 505]);
  const seen = forSeat(w, p.id), self = seen.players.p1;
  assert.match(row(seen, self, 'coatReturn').text, late ? /shift ended early/ : /shift is still open/);
  const [offer] = deposits(seen, self);
  assert.equal(offer.label, 'Return 2 wool');
  act(w, p, repay ? offer.action : lotQuote(w, p, 'hill', 'wool', 'sell', 2));
  assert.deepEqual([p.bag.wool, m.wool, p.bag.coin, owing(p)], [8, 5, repay ? 35 : 45, repay ? 0 : 2]);
  assert.equal(Boolean(row(w, p, 'coatReturn')), !repay);
  at(w, 505, '10:01');
  assert.deepEqual([m.rope, m.wool], late ? [4, 5] : [7, 4]);
  assert.equal(p.story.coat.loan.result === 'made', !late);
  if (late) {
    const wait = reopen(snapshot(w));
    at(wait, 879, '11:30');
    assert.equal(wait.market.hill.rope, 4);
    at(wait, 880, '11:31');
    assert.equal(wait.market.hill.rope, 7);
    assert.notEqual(wait.players.p1.story.coat.loan.result, 'made');
  }
  console.log(late ? '09:01' : '09:00', repay ? 'return' : 'sell', p.bag.coin, 'crowns', owing(p), 'owed', m.rope, 'rope at 10:01');
  return w;
}

// Stage the later visits at each speaker. Nothing else changes the shelf.
function keys(w) {
  const p = w.players.p1;
  assert.match(talk(w, 'home', 'ask'), /When I gave you the keys, I still owed 2 wool/);
  talk(w, 'ivo', 'watch');
  finish(w, p, 'crown', 'family vote assembly');
  finish(w, p, 'river', 'high crew clerk ferries');
  finish(w, p, 'bread', 'pool benches late commons');
  finish(w, p, 'home', 'tenant plan sign');
  talk(w, 'nell', 'follow');
  talk(w, 'nell', 'seek');
  stand(w, p, 'dena');
  assert.deepEqual([p.title, p.story.generation, w.market.hill.wool], ['Reed', 3, 4]);
  return snapshot(w);
}

function ending(before, choice, debt) {
  const w = reopen(before), p = w.players.p1, m = w.market.hill;
  const { grain, wool } = p.bag, make = choice === 'bundle';
  talk(w, 'dena', choice);
  assert.deepEqual([grain - p.bag.grain, wool - p.bag.wool, m.wool, m.rope, owing(p)],
    make ? [2, debt ? 1 : 0, debt ? 4 : 3, 10, debt] : [0, 0, 4, 7, debt]);
  assert.deepEqual(customs(w, p), make ? ['bundle', 'tell'] : ['tell']);
  // Test the in-memory custom only. This staged household cannot be imported.
  const beforeBranch = snapshot(w);
  if (!make) assert.throws(() => newGamePlus({ w, record }, options, 'bundle'), /not earned/);
  const { w: next } = newGamePlus({ w, record }, options, choice), q = next.players.p1;
  assert.deepEqual([next.tick, q.story.generation, q.bag.coin, owing(q), q.story.coat], [0, 1, 15, 0, undefined]);
  assert.equal(next.custom, choice);
  founder(next, q);
  stand(next, q, 'ivo');
  assert.equal(view(next, q, 'ivo').text.includes('You know how a passenger holds the sleeve.'), !make);
  talk(next, 'ivo', 'open');
  talk(next, 'dena', 'borrow');
  const offers = deposits(next, q).map(c => c.cost.wool);
  assert.deepEqual(offers, make ? [2, 1] : [2]);
  if (make) {
    act(next, q, deposits(next, q).find(d => d.cost.wool === 1).action);
    assert.equal(owing(q), 1);
  }
  assert.equal(snapshot(w).world, beforeBranch.world);
  console.log(choice, owing(p), 'owed', m.rope, 'rope', 'new loan accepts', offers);
}

crossing(true, true);
ending(keys(crossing(false, true)), 'bundle', 0);
const owingTwo = keys(crossing(false, false));
ending(owingTwo, 'bundle', 2);
ending(owingTwo, 'tell', 2);
