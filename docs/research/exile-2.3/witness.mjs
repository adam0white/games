// Keep movement, weather, opponents, the world clock and learning enabled.
// Compare two gate choices without adding cart fares to either itinerary.
import assert from 'node:assert/strict';
import { charterRoute } from '../../../scripts/exile-charter-route.mjs';
import { forSeat } from '../../../experiments/exile/hf/host.js';
import { context } from '../../../experiments/exile/frontier/life.js';
import { conversation } from '../../../experiments/exile/frontier/story/coat-scenes.js';

async function route(gate) {
  const { w, p, money, path, reach } = charterRoute({ seed: 41, difficulty: 'iron', carts: false });
  const quotes = async (topic, speaker) => {
    const { npc, choices } = await reach(topic);
    const seat = forSeat(w, p.id), owner = seat.players[p.id];
    assert.equal(npc, speaker);
    const seen = conversation(seat, owner, npc, context(seat, owner), topic);
    assert.deepEqual(seen.choices, choices);
    return Object.fromEntries(choices.map(c => [c.key,c]));
  };
  const bag = () => [p.bag.coin, p.bag.grain, p.bag.wood];
  await path('opening','case');
  await path('crown','order');
  const atFerry = await quotes('crown','ivo');
  assert.equal(atFerry.rescue.disabled,'');
  assert.match(atFerry.rescue.detail,/Ren.+free Safiye without a bond/);
  await path('crown','rescue return');
  const atGate = await quotes('crown','sefa');
  const ticket = { tick:w.tick, stock:bag(), payment:atGate.bond.cost.coin };
  assert.equal(ticket.payment,6);
  assert.equal(atGate.petition.disabled,'');
  assert.deepEqual(atGate.petition.cost,{});
  await path('crown',gate+' ring');
  const first = await quotes('crown','oda');
  assert.ok(Object.values(first).every(c => c.disabled));
  const barn = { tick:w.tick, stock:bag() };
  await path('bread','loan');
  const bill = (await quotes('bread','mara')).paid;
  const camp = { tick:w.tick, stock:bag(), fee:bill.cost.coin, reason:bill.disabled };
  assert.equal(camp.fee,6);
  assert.equal(money.fares,0);
  if (gate==='bond') {
    assert(camp.reason);
    return { ticket, barn, camp };
  }
  assert(!camp.reason);
  await path('bread','paid');
  await path('crown','grain');
  const laws=await quotes('crown','varric');
  assert.deepEqual(Object.keys(laws).filter(k=>!laws[k].disabled).sort(),['assembly','compact','reign']);
  await path('crown','reign');
  assert.equal(p.story.endings.crown,'reign');
  assert.deepEqual(bag(),[2,1,2]);
  return { ticket, barn, camp, law:{ tick:w.tick, day:w.day, stock:bag(), kills:p.stats.kills, falls:p.stats.falls } };
}

const paid=await route('bond');
const signed=await route('petition');
assert.deepEqual(paid.ticket,signed.ticket);
for(const visit of ['barn','camp']){
  assert.equal(paid[visit].tick,signed[visit].tick);
  assert.equal(signed[visit].stock[0]-paid[visit].stock[0],paid.ticket.payment);
}
console.log(JSON.stringify({ paid, signed },null,2));
