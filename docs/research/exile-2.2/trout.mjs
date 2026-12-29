// Two branches of the same fresh solo journey. Nothing in the world is edited.
import assert from 'node:assert/strict';
import { choose, move, settle, replay } from '../../../experiments/exile/hf/playback.js';
import { exported, readJourney } from '../../../experiments/exile/frontier/record.js';
import { trailGoal } from '../../../experiments/exile/frontier/roadbook.js';
import { bearing, siteAt, distance, PLACES } from '../../../experiments/exile/frontier/valley.js';
import { goods } from '../../../experiments/exile/frontier/progress.js';
import { localPrice, rememberedRoutes, recordedBid } from '../../../experiments/exile/frontier/price-book.js';
import { lotQuote } from '../../../experiments/exile/frontier/economy.js';
import { cartTicket } from '../../../experiments/exile/frontier/cart.js';
import { clockText } from '../../../experiments/exile/frontier/mechanics.js';
import { cartButton } from '../../../experiments/exile/frontier/overland.js';
import { marketPage } from '../../../experiments/exile/frontier/stall.js';

const player = s => s.w.players.p1;
const save = s => exported(s.w, s.record);
async function reopen(s) {
  const text = save(s);
  const copy = await replay(readJourney(text), async () => {});
  assert.equal(save(copy), text);
  return copy;
}
async function act(s, action) {
  const result = await choose(s, action);
  assert(result.ok, result.message);
  return result;
}
function follow(s, id) {
  const p = player(s);
  while (siteAt(p) !== id) {
    assert(s.w.tick < 270);
    const goal = trailGoal(s.w, p, id);
    assert(goal?.point && !goal.stop);
    const yaw = bearing(p, goal.point);
    move(s, 3, { x: Math.sin(yaw), z: -Math.cos(yaw), yaw });
  }
}

const start = settle({ seed: 5, difficulty: 'hearth', lived: true });
const w = start.w, p = player(start);
await act(start, { kind: 'choice', npc: 'mara', choice: '0.mara.rope.grain' });
const notes = new Map(goods.map(k => [k, new Map([['camp', localPrice(w, p, k)]])]));
const purse = p.bag.coin;
await act(start, { kind: 'mount' });
follow(start, 'crossing');
await act(start, { kind: 'mount' });
move(start, 1, {});
const { bill, to, revenue } = rememberedRoutes(w, p, notes)[0];
assert(recordedBid(notes, bill, to, revenue, w, p));
assert.deepEqual([w.tick, clockText(w), purse, bill.key, bill.amount, to, bill.price, revenue],
  [70, '08:16', 15, 'fish', 1, 'camp', 5, 6]);
await act(start, { ...bill, to, estimate: revenue });
assert.equal(p.bag.coin, 10);
assert.match(cartButton(w, p, to), /Break even/);

const results = [];
for (const way of ['walk', 'cart']) {
  let s = await reopen(start);
  if (way === 'cart') {
    const ticket = cartTicket(s.w, player(s), to);
    assert.deepEqual([ticket.fare, ticket.ticks], [1, 40]);
    await act(s, ticket);
    move(s, 20, {});
    s = await reopen(s);
    assert.equal(player(s).bag.coin, 9);
    assert.equal(player(s).tradeSlip.fares, undefined);
    assert.match(marketPage({ w: s.w, p: player(s), panel: {} }), /Your load · On cart/);
    move(s, 20, {});
  } else follow(s, to);

  const q = player(s);
  assert.equal(siteAt(q), to);
  assert(!q.cart);
  const sale = lotQuote(s.w, q, to, 'fish', 'sell', 1);
  assert.equal(sale.price, 6);
  const result = await act(s, sale);
  const after = await reopen(s);
  const coins = player(after).bag.coin;
  assert.equal(result.margin, coins - purse);
  const receipt = marketPage({ w: after.w, p: player(after), panel: {} });
  assert.match(receipt, way === 'walk' ? /Sold · Profit 1 crown/ : /Sold · Broke even.*Cart fares 1 crown/);
  results.push({ way, time: clockText(after.w), tick: after.w.tick, coins,
    fare: q.tradeSlip.fares ?? 0, gain: result.margin, metresToStall: distance(q, PLACES.camp) });
}
assert.deepEqual(results.map(r => [r.time, r.tick, r.coins, r.fare, r.gain]),
  [['08:24', 100, 16, 0, 1], ['08:26', 110, 15, 1, 0]]);
assert(results[0].metresToStall > results[1].metresToStall);
console.log(JSON.stringify(results));
