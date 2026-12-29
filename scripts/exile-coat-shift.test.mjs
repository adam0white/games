import test from 'node:test';
import assert from 'node:assert/strict';
import { tick } from '../experiments/exile/frontier/simulation.js';
import { stateRevision } from '../experiments/exile/hf/roles.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { prime } from '../experiments/exile/hf/kernel.js';
import { snapshot, reopen, forSeat } from '../experiments/exile/hf/host.js';
import { shiftLine } from '../experiments/exile/frontier/story/coat.js';
import { onDuty } from '../experiments/exile/frontier/attendance.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { act, ask, finish, household, option, stand } from './exile-coat-fixture.mjs';

test('A logged six-seat shift follows actual stock at 10:01, including other sales and Lev baking first', () => {
  const { w: root, p } = household(6);
  act(root, p, ask(root, p, 'ivo', 'open'));
  stand(root, p, 'dena');
  stand(root, root.players.p2, 'dena');
  assert(prime(root));
  while (root.tick < 500) tick(root);
  const due = onDuty(root, 'dena').until;
  assert.equal(due, 505);
  assert.equal(onDuty(root, 'lev').until, due);
  const save = snapshot(root);
  // Excess barley would mask competition for the last two units. Measure
  // stock independently of the private family record for all five forks.
  for (const [grain, borrow, sell, reason, end] of [
    [10, false, false, 'made', [6, 3, 6, 5]],
    [10, true, false, 'wool', [8, 2, 3, 5]],
    [10, true, true, 'made', [6, 2, 6, 5]],
    [9, true, false, 'grain', [7, 2, 3, 5]],
    [9, false, false, 'grain', [7, 4, 3, 5]],
  ]) {
    const w = reopen(save), { p1, p2 } = w.players;
    Object.assign(w.market.hill, { grain, wool: 4, rope: 3, bread: 3 });
    const action = ask(w, p1, 'dena', borrow ? 'borrow' : 'leave');
    const other = forSeat(w, p1.id);
    assert.equal(action.choice, option(other, other.players.p1, 'dena', borrow ? 'borrow' : 'leave').id);
    act(w, p1, action);
    if (sell) act(w, p2, lotQuote(w, p2, 'hill', 'wool', 'sell', 1));
    finish(w, p1, 'home', 'tenant plan sign');
    assert.equal(p1.story.generation, 2);
    assert.equal(p1.story.coat.loan?.result, undefined);
    const next = reopen(snapshot(w)); // A private 22-year handover did not complete a public shift.
    while (next.tick < due - 1) tick(next);
    const revision = stateRevision(next);
    const seats = ['p1', 'p2'].map(id => {
      const link = downlink(id, forSeat), receive = receiver();
      receive(link.state(next));
      return () => receive(stateRevision(next) === revision ? link.frame(next) : link.state(next));
    });
    tick(next);
    const { grain: g, wool, rope, bread } = next.market.hill;
    assert.deepEqual([g, wool, rope, bread], end);
    const shift = onDuty(next, 'dena');
    assert.equal(shift.finished ? 'made' : shift.missed, reason);
    const loan = next.players.p1.story.coat.loan;
    assert.equal(loan?.result, borrow ? reason : undefined);
    assert.equal(loan?.until, borrow ? due : undefined);
    if (borrow) {
      assert.equal(seats[0]().players.p1.story.coat.loan.result, reason, 'Shift result waits for a periodic refresh');
      assert.equal(seats[1]().players.p1.story.coat, undefined);
      const text = shiftLine(next, loan);
      assert.match(text, { made: /Dena made 3 rope/, wool: /little wool/, grain: /little barley/ }[reason]);
      assert.doesNotMatch(text, /you|your|p2|because/i);
    }
    for (const peer of ['p2', 'p3', 'p4', 'p5', 'p6']) {
      assert.equal(forSeat(next, peer).players.p1.story.coat, undefined);
    }
    assert.deepEqual(reopen(snapshot(next)).players.p1.story.coat, next.players.p1.story.coat);
  }
});

function borrowAtNine(){
  const { w, p } = household();
  act(w, p, ask(w, p, 'ivo', 'open'));
  stand(w, p, 'dena');
  assert(prime(w));
  while (w.tick < 250) tick(w);
  for (const [item, side, amount] of [
    ['wood', 'sell', 5], ['wood', 'sell', 5], ['wool', 'buy', 4], ['wool', 'buy', 4],
  ]) act(w, p, lotQuote(w, p, 'hill', item, side, amount));
  assert.equal(w.market.hill.wool, 4);
  const offer = option(w, p, 'dena', 'borrow');
  act(w, p, ask(w, p, 'dena', 'borrow'));
  assert.equal(p.story.coat.loan.until, 505);
  return { w, p, offer };
}

test('borrowing the working stock warns about an early stop, not a repayment deadline', () => {
  const { offer } = borrowAtNine();
  assert.match(offer.detail, /3 wool/);
  assert.match(offer.detail, /stop.*before 10:01/);
});

test('the family book recognises an early stop even while Dena works on a later batch', () => {
  const { w, p } = borrowAtNine();
  while (w.tick < 254) tick(w);
  assert.match(shiftLine(w, p.story.coat.loan), /still open/);
  tick(w);
  assert.equal(onDuty(w, 'dena').missed, 'wool');
  const closed = world => {
    const loan = world.players.p1.story.coat.loan;
    assert.equal(loan.result, undefined);
    assert.match(shiftLine(world, loan), /ended early/);
  };
  closed(w);
  act(w, p, lotQuote(w, p, 'hill', 'wool', 'sell', 1));
  while (w.tick < 450) tick(w);
  const next = onDuty(w, 'dena');
  assert.equal(next.task, 'haul');
  assert.equal(next.until, 880);
  closed(reopen(snapshot(w)));
  closed(forSeat(w, p.id));
});
