// One real ride. Fork at Nell's counter, after the same gathering trip.
// Compare the same request after the game replays each decision from spawn.
import assert from 'node:assert/strict';
import { settle, choose, move, replay } from '../../../experiments/exile/hf/playback.js';
import { fresh, snapshot, reopen } from '../../../experiments/exile/hf/host.js';
import { interactions, nearby } from '../../../experiments/exile/frontier/life.js';
import { residentSpot, lotQuote, commission, response } from '../../../experiments/exile/frontier/economy.js';
import { openWork, reviewAction } from '../../../experiments/exile/frontier/contracts.js';
import { bearing, distance, siteAt } from '../../../experiments/exile/frontier/valley.js';
import { roadStep, trailGoal } from '../../../experiments/exile/frontier/roadbook.js';
import { gatherGoal } from '../../../experiments/exile/frontier/supply-route.js';
import { exported, readJourney } from '../../../experiments/exile/frontier/record.js';

const start = settle({ seed:37, difficulty:'road', ...fresh });
const { w } = start, p = w.players.p1;
const still = () => { if (p.until > w.tick) move(start, p.until - w.tick, {}); };
async function act(game, action) {
  const answer = await choose(game, action);
  assert.ok(answer.ok, answer.message);
  return answer;
}
function walk(next) {
  for (let i = 0; i < 300; i++) {
    const at = next();
    if (!at) return still();
    const d = distance(p, at) || 1;
    move(start, Math.max(1, Math.min(6, Math.floor(d * 3))), {
      x:(at.x-p.x)/d, z:(at.z-p.z)/d, sprint:p.stamina > 18, yaw:bearing(p, at)
    });
  }
  assert.fail('Did not reach the next marker');
}
const visit = () => walk(() => nearby(w,p,'nell') ? null :
  siteAt(p)==='mill' ? roadStep(w,p,residentSpot(w,'nell')) : trailGoal(w,p,'mill').point);
const file = game => exported(game.w, game.record);
const fork = () => ({ w:reopen(snapshot(w)), record:structuredClone(start.record) });

assert(interactions(w,p).some(c => c.kind==='mount'));
await act(start,{kind:'mount'});
still();
visit();
await act(start,{kind:'mount'});
still();
if (w.tick < 559) move(start, 559 - w.tick, {});
visit();
assert.equal(openWork(w,p,'nell').wage,17);
assert.equal(p.bag.herb,1);

// Buying at the employer's counter cannot complete today's delivery.
const read = game => reviewAction(openWork(game.w,game.w.players.p1,'nell'),game.w.day);
function work(q,action) {
  const price = action==='sign' ? q.pact.wage : action==='raise' ? q.pact.raise : null;
  return {kind:'contract', npc:'nell', action, id:q.pact.serial, ...(price ? {price} : {})};
}
{
  const buyer = fork(), q = buyer.w.players.p1;
  await act(buyer,read(buyer));
  await act(buyer,work(q,'sign'));
  const cost = lotQuote(buyer.w,q,'mill','herb','buy',1);
  assert.equal(cost.price,13);
  await act(buyer,cost);
  const refused = await choose(buyer,work(q,'deliver'));
  assert(!refused.ok && /today/.test(refused.message));
  assert.deepEqual([q.bag.coin,q.bag.herb,q.pact.held],[2,2,17]);
  console.log(buyer.w.tick, refused.message);
}

// Keep the offer unsigned and unread. Gifts are still available in Work.
let patch;
walk(() => {
  patch = gatherGoal(w,p,'herb',1,'market');
  return patch.here ? null : patch.point;
});
const pick = interactions(w,p).find(c => c.kind==='gather' && c.key===patch.node.key);
assert(pick);
await act(start,{kind:'gather',key:pick.key});
still();
visit();
assert.deepEqual([w.tick,p.bag.coin,p.bag.herb,w.market.mill.herb],[650,15,3,8]);

const expected = {
  wait:          [0, 0,0,0],
  sell:          [2,14,2,0],
  order:         [2,20,11,0],
  job:           [2,17,13,2],
  gift:          [1, 0,4,2],
  orderGift:     [3,20,15,2],
  raise:         [0, 0,0,0],
  giftThenRaise: [3,22,17,2],
  sellThenRaise: [1, 7,2,0],
  sellThenOrder: [3,27,13,0],
  orderThenSell: [3,27,13,0]
};
for (const [route, result] of Object.entries(expected)) {
  const game = fork(), valley = game.w, q = valley.players.p1;
  const accept = action => act(game,action);
  const gift = () => accept({kind:'help',npc:'nell',method:'help'});
  if (route==='sell' || route==='sellThenRaise' || route==='sellThenOrder')
    await accept(lotQuote(valley,q,'mill','herb','sell',route==='sell' ? 2 : 1));
  if (route==='gift' || route==='giftThenRaise') await gift();
  if (['order','orderGift','sellThenOrder','orderThenSell'].includes(route)) {
    await accept({kind:'order',id:commission(valley,q,'mill').id});
    if (route==='orderGift') await gift();
    if (route==='orderThenSell') await accept(lotQuote(valley,q,'mill','herb','sell',1));
  }
  if (route==='job' || route==='raise' || route.endsWith('Raise')) {
    await accept(read(game));
    assert.deepEqual([q.pact.units,q.pact.wage,q.pact.raise],[2,17,22]);
    if (route.endsWith('Raise')) {
      const stall = valley.market.mill;
      assert.deepEqual([stall.herb,q.bag.herb],[9,2]);
      assert(stall.coin>=q.pact.raise,'The mill can cover either offer.');
      assert.equal(response(valley,q,'nell').favoured,route==='giftThenRaise');
    }
    await accept(work(q,route==='job' ? 'sign' : 'raise'));
    if (q.pact?.held) await accept(work(q,'deliver'));
    else assert.equal(q.lastPact.kind,'declined');
  }
  const used = p.bag.herb-q.bag.herb, income = q.bag.coin-p.bag.coin;
  assert.equal(valley.tick,w.tick);
  assert.equal(valley.market.mill.herb-w.market.mill.herb,used);
  assert.equal(w.market.mill.coin-valley.market.mill.coin,income);
  // Write and reopen before asking. The answer must still be possible.
  const back = await replay(readJourney(file(game)),async()=>{});
  const rider = back.w.players.p1, reply = response(back.w,rider,'nell');
  assert.equal(reply.product,'grain');
  const before = rider.bag.grain, reserve = back.w.market.mill.grain;
  await act(back,{kind:'help',npc:'nell',method:'ask',...(reply.agrees ? {units:reply.units} : {})});
  const giftSize = rider.bag.grain-before;
  assert.equal(reserve-back.w.market.mill.grain,giftSize);
  const measured = [used,income,q.xp-p.xp,giftSize];
  console.log([route,...measured].join('\t'));
  assert.deepEqual(measured,result,route);
}
