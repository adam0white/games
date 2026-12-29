import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, connect, createWorld, restore } from '../experiments/exile/frontier/simulation.js';
import { openValley, snapshot, reopen, forSeat } from '../experiments/exile/hf/host.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { deliveryStock, lotQuote } from '../experiments/exile/frontier/economy.js';
import { balance } from '../experiments/exile/frontier/story/coat.js';
import { deposits } from '../experiments/exile/frontier/story/coat-post.js';
import { act, ask, finish, founder, household, option, reject, row, stand, view } from './exile-coat-fixture.mjs';

function opened(seats = 1) {
  const { w, p } = household(seats);
  act(w, p, ask(w, p, 'ivo', 'open'));
  stand(w, p, 'dena');
  w.market.hill.wool = 4;
  return { w, p };
}

test('Only testimony unlocks the pocket. Reading stays free, closed posts make no new promises.', () => {
  const old = createWorld({ seed: 258, difficulty: 'hearth' }), a = addPlayer(old, 'p1');
  founder(old, a);
  assert.equal(row(old, a), undefined);
  const w = openValley({ seed: 258, difficulty: 'hearth' }), p = addPlayer(w, 'p1');
  assert.equal(row(w, p), undefined);
  founder(w, p);
  const mark = p.story.decisions.midnight;
  delete p.story.decisions.midnight;
  assert.equal(row(w, p), undefined);
  p.story.decisions.midnight = mark;
  const start = ask(w, p, 'ivo', 'open');
  const before = JSON.stringify(w);
  assert.ok(row(w, p).optional);
  assert.match(view(w, p, 'ivo').text, /palace sent it back after he died.*paid to sew this shut/i);
  assert.equal(JSON.stringify(w), before);
  w.deceased = ['ivo', 'dena'];
  reject(w, p, start);
  assert.equal(row(w, p).npc, 'home');
  stand(w, p, 'home');
  assert.doesNotMatch(view(w, p, 'home').text, /Ivo slips|I said/);
  act(w, p, ask(w, p, 'home', 'open'));
  assert.notEqual(row(w, p).npc, 'dena');
  assert.equal(balance(p.story.coat), 0);
});

test('A stale shift, changed stock, sleeping or absent lender and a closed account cannot lend', () => {
  const { w, p } = opened();
  const q = ask(w, p, 'dena', 'borrow');
  assert.match(option(w, p, 'dena', 'borrow').detail, /4 → 2.*Return 2.*handover/);
  stand(w, p, 'home');
  reject(w, p, q);
  stand(w, p, 'dena');
  for (const field of ['deceased', 'unavailable']) {
    w[field] = ['dena'];
    reject(w, p, q);
    delete w[field];
  }
  const projection = forSeat(w, p.id);
  projection.ensemble.dena = { site: 'hill', action: 'sleep', until: 8 };
  assert.ok(!view(projection, projection.players.p1, 'dena').topics.some(c => c.id === 'coat'));
  w.market.hill.wool = 3;
  assert.ok(!view(w, p, 'dena').choices.some(c => c.key === 'borrow'));
  reject(w, p, q);
  w.market.hill.wool = 5;
  reject(w, p, q);
  w.market.hill.wool = 4;
  p.bag.wool = Number.MAX_SAFE_INTEGER;
  assert.ok(option(w, p, 'dena', 'borrow').disabled);
  reject(w, p, q);
  p.bag.wool = 1;
  const leave = ask(w, p, 'dena', 'leave');
  act(w, p, leave);
  reject(w, p, q);
  reject(w, p, leave);
  finish(w, p, 'home', 'apprentice plan sign');
  stand(w, p, 'dena');
  reject(w, p, q);
  assert.equal(p.story.coat.refused, true);
  assert.equal(w.market.hill.wool, 4);
  assert.equal(p.bag.wool, 1);
  assert.deepEqual(reopen(snapshot(w)).players.p1.story.coat, p.story.coat);
});

test('One shelf, competing claims, reconnects and six distinct full and delta projections', () => {
  const { w, p } = opened(6), b = w.players.p2;
  founder(w, b);
  act(w, b, ask(w, b, 'ivo', 'open'));
  const first = ask(w, p, 'dena', 'borrow'), second = ask(w, b, 'dena', 'borrow');
  const sockets = Object.keys(w.players).map(id => ({ id, send: downlink(id, forSeat), read: receiver() }));
  function verify(force) {
    for (const { id, send, read } of sockets) {
      const wire = JSON.stringify(send.state(w, force));
      if (id !== p.id) assert.doesNotMatch(wire, /"loan"|two warm rolls|house still owes|return 2 wool/i);
      const v = read(JSON.parse(wire));
      assert.equal(v.market.hill.wool, w.market.hill.wool);
      assert.deepEqual(v.players.p1.story, id === p.id ? p.story : { age: p.story.age, generation: 1 });
    }
  }
  verify(true);
  const old = [p.xp, p.bag.coin, p.stats.trade, w.market.hill.coin, deliveryStock(p, 'hill', 'wool')];
  reject(w, b, first);
  assert.deepEqual(act(w, p, first).reward, { wool: 2 });
  verify(false);
  verify(true);
  reject(w, b, second);
  reject(w, p, first);
  assert.equal(w.market.hill.wool, 2);
  assert.equal(p.bag.wool, 3);
  assert.deepEqual([p.xp, p.bag.coin, p.stats.trade, w.market.hill.coin, deliveryStock(p, 'hill', 'wool')], old);
  assert.equal(p.purchases, undefined);
  assert.equal(w.inquest.records.at(-1).kind, 'grant');
  connect(w, p.id, false);
  const next = reopen(snapshot(w));
  connect(next, p.id, true);
  reject(next, next.players.p1, first);
  reject(next, next.players.p2, second);
  assert.equal(balance(next.players.p1.story.coat), 2);
});

test('A real sale and unpaid transfer are allowed. Only the original shelf takes the payment, even if Dena died.', () => {
  const { w, p } = opened();
  const loan = ask(w, p, 'dena', 'borrow');
  act(w, p, loan);
  act(w, p, lotQuote(w, p, 'hill', 'wool', 'sell', 2));
  assert.equal(balance(p.story.coat), 2);
  assert.equal(p.bag.wool, 1);
  assert.ok(deposits(w, p)[0].disabled);
  const coin = p.bag.coin;
  finish(w, p, 'home', 'tenant plan');
  assert.match(view(w, p, 'home', 'home').text, /still owes 2 wool at Lambing Hill.*Nothing leaves/);
  finish(w, p, 'home', 'sign');
  assert.deepEqual(deposits(w, p), []);
  assert.equal(p.bag.coin, coin);
  assert.equal(p.bag.wool, 1);
  stand(w, p, 'dena');
  reject(w, p, loan);
  act(w, p, lotQuote(w, p, 'hill', 'wool', 'buy', 1));
  const bill = deposits(w, p)[0];
  assert.match(bill.detail, /3 → 5.*Debt paid/);
  const book = structuredClone(p.purchases);
  stand(w, p, 'home');
  reject(w, p, bill.action);
  stand(w, p, 'dena');
  p.tradeSlip = { key: 'wool', amount: 1, sold: 0, to: 'hill' };
  reject(w, p, bill.action);
  delete p.tradeSlip;
  p.pact = { key: 'wool', units: 1, held: true, site: 'camp' };
  reject(w, p, bill.action);
  p.pact = null;
  w.market.hill.wool++;
  reject(w, p, bill.action);
  w.market.hill.wool--;
  w.deceased = ['dena'];
  act(w, p, bill.action);
  delete w.deceased;
  reject(w, p, bill.action);
  assert.equal(balance(p.story.coat), 0);
  assert.equal(p.bag.wool, 0);
  assert.equal(w.market.hill.wool, 5);
  assert.deepEqual(p.purchases, book);
  assert.deepEqual(reopen(snapshot(w)).players.p1.story.coat, p.story.coat);
});

test('Two real repayments clear one claim. Partial payment survives transfer and cannot be reused.', () => {
  const { w, p } = opened();
  w.custom = 'bundle'; // The solo start chooser owns the verified custom.
  act(w, p, ask(w, p, 'dena', 'borrow'));
  const [full, half] = deposits(w, p);
  assert.match(half.detail, /Still owe 1/);
  act(w, p, half.action);
  assert.equal(w.market.hill.wool, 3);
  assert.equal(balance(p.story.coat), 1);
  reject(w, p, half.action);
  reject(w, p, full.action);
  finish(w, p, 'home', 'apprentice plan');
  assert.match(view(w, p, 'home', 'home').text, /still owes 1 wool/);
  finish(w, p, 'home', 'sign');
  stand(w, p, 'dena');
  assert.equal(deposits(w, p).length, 1);
  reject(w, p, half.action);
  const last = deposits(w, p)[0];
  act(w, p, last.action);
  reject(w, p, last.action);
  assert.deepEqual(deposits(w, p), []);
  assert.equal(w.market.hill.wool, 4);
  assert.equal(p.bag.wool, 1);
  assert.deepEqual(p.story.coat.loan.paid.map(q => q.generation), [1, 2]);
  assert.equal(p.purchases, undefined);
});

test('Impossible loans, public claims and invented witnesses fail restoration. A failed deposit never spends half.', () => {
  const { w, p } = opened();
  act(w, p, ask(w, p, 'dena', 'borrow'));
  const bill = deposits(w, p)[0];
  const old = w.inquest.serial;
  w.inquest.serial = Number.MAX_SAFE_INTEGER - 1;
  reject(w, p, bill.action);
  w.inquest.serial = old;
  const bad = change => {
    const world = structuredClone(w), r = world.players.p1.story.coat;
    change(r, r.loan, world);
    assert.throws(() => restore(JSON.stringify(world)));
  };
  for (const edit of [{ before: 3 }, { site: 'mill' }, { day: 0 }, { secret: 1 }, { result: 'made' },
    { until: 5, result: 'made' }, { until: w.dayLength + 1 }, { paid: [{ count: 1, generation: 1, day: 1 }] },
    { paid: [{ count: 2, generation: 1, day: 1 }, { count: 2, generation: 1, day: 1 }] }]) {
    bad((r, a) => Object.assign(a, edit));
  }
  bad(r => { r.refused = true; });
  bad((r, a, world) => { delete world.inquest; });
  assert.deepEqual(restore(JSON.stringify(w)), w);
});
