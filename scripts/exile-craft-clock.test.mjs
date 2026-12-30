import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, connect, tick } from '../experiments/exile/frontier/simulation.js';
import { openValley, fresh, snapshot, reopen, forSeat } from '../experiments/exile/hf/host.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { householdDemand } from '../experiments/exile/frontier/market-needs.js';
import { marketPage } from '../experiments/exile/frontier/stall.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { happenings } from '../experiments/exile/frontier/valley-news.js';

const meal={kind:'craft',id:'meal'};
function kitchen(rules){
  const w=openValley({seed:258,difficulty:'hearth',...rules});
  const p=addPlayer(w,'p1');
  Object.assign(p.bag,{grain:2,herb:2,fish:2,meal:0});
  return w;
}
function run(w,n){
  for(let i=0;i<n;i++)tick(w);
}

test('The last gain in the practice book adds up to the minutes on the page after a restart',()=>{
  const w=kitchen(fresh);
  w.players.p1.bag.grain=10;
  run(w,2);
  for(let n=0;n<5;n++){
    assert.ok(command(w,'p1',{kind:'craft',id:'bread'}).ok);
    run(w,36);
  }
  const previous=forSeat(w,'p1').players.p1.training.skills.bench.minutes;
  assert.equal(previous,30);
  run(w,250-w.tick);
  for(const world of [w,reopen(snapshot(w))]){
    const view=forSeat(world,'p1').players.p1;
    assert.equal(view.training.skills.bench.minutes,43);
    assert.equal(previous+view.lastPractice.bench,43);
  }
});

test('The cook spends 36 active ticks for one batch. Neighbours keep their own time.',()=>{
  const w=kitchen(fresh),cook=w.players.p1,visitor=addPlayer(w,'p2');
  const {coin}=cook.bag;
  assert.ok(command(w,'p1',meal).ok);
  assert.equal(w.tick,0);
  assert.equal(cook.until,36);
  assert.equal(cook.bag.meal,2);
  assert.equal(cook.bag.fish,1);
  assert.equal(cook.bag.coin,coin);
  assert.equal(command(w,'p1',meal).ok,false);
  assert.equal(command(w,'p1',{kind:'cancel'}).ok,false);
  visitor.hunger=40;
  assert.ok(command(w,'p2',{kind:'use',key:'bread'}).ok);
  assert.ok(visitor.until<cook.until);
  run(w,17);
  const resumed=reopen(snapshot(w));
  for(const world of [w,resumed]){
    run(world,18);
    assert.equal(command(world,'p1',meal).ok,false);
    run(world,1);
    assert.ok(command(world,'p1',meal).ok);
    run(world,89);
    const p=world.players.p1;
    assert.equal(p.stats.craft,2);
    assert.equal(p.bag.meal,4);
    assert.equal(p.training.skills.bench.minutes,17);
    assert.equal(forSeat(world,'p2').players.p1.training,undefined);
    assert.equal(command(world,'p1',meal).ok,false);
    assert.equal(p.until,72,'a failed batch must not consume a further interval');
  }
  assert.deepEqual(resumed.players.p1,w.players.p1);
});

test('Disconnecting mid-batch cannot refund ingredients or train the absent cook',()=>{
  const w=kitchen(fresh);
  addPlayer(w,'p2');
  assert.ok(command(w,'p1',meal).ok);
  run(w,8);
  connect(w,'p1',false);
  run(w,150);
  const returned=reopen(snapshot(w));
  connect(returned,'p1',true);
  const p=returned.players.p1;
  assert.equal(p.bag.meal,2);
  assert.equal(p.bag.herb,1);
  assert.deepEqual(p.training.skills,{});
  run(returned,117);
  assert.equal(p.training.skills.bench.minutes,9);
  assert.equal(p.stats.craft,1);
});

test('Two same-tick recipes remain legal for earlier households',()=>{
  const w=kitchen({lived:true});
  assert.ok(command(w,'p1',meal).ok);
  assert.ok(command(w,'p1',meal).ok);
  assert.equal(w.players.p1.bag.meal,4);
  assert.equal(w.players.p1.until,0);
});

test('After a busy night at Long Quay, a surplus of stew spares the flatbread. One breakfast, one payment.',()=>{
  const w=kitchen(fresh),p=w.players.p1;
  Object.assign(p,{x:PLACES.harbour.x,z:PLACES.harbour.z});
  const before={...w.market.harbour,grain:0,bread:9,meal:15,fish:12,coin:132};
  function serve(stock){
    w.market.harbour={...stock};
    householdDemand(w,'harbour',['fish','wood','rope']);
    return {stock:{...w.market.harbour},receipt:w.consumption.harbour};
  }
  const current=serve(before);
  assert.equal(current.receipt.food,'meal');
  assert.equal(current.stock.meal,14);
  assert.equal(current.stock.bread,9);
  assert.match(marketPage({w,p,panel:{}}),/Breakfast · Fish stew/);
  assert.ok(happenings(w,p).some(r=>r.title==='Long Quay served fish stew'));
  const plentiful=serve({...before,grain:1});
  assert.equal(plentiful.receipt.food,'grain');
  const tie=serve({...before,meal:9});
  assert.equal(tie.receipt.food,'bread');
  delete w.hf;
  const earlier=serve(before);
  assert.deepEqual(earlier.receipt,{...current.receipt,food:'bread'});
  assert.deepEqual(earlier.stock,{...current.stock,meal:15,bread:8});
});

test('A cook learns Craft during five batches even with earlier stall trades waiting to settle',()=>{
  const w=openValley({seed:258,difficulty:'hearth',...fresh});
  const p=addPlayer(w,'p1');
  function trade(key,side,n=1){
    const q=lotQuote(w,p,'camp',key,side,n);
    assert.ok(q);
    assert.ok(command(w,p.id,q).ok);
  }
  for(let n=0;n<5;n++){
    if(n){
      trade('meal','sell',2);
      for(const key of ['grain','fish','herb'])trade(key,'buy');
    }
    assert.ok(command(w,p.id,meal).ok);
    run(w,36);
  }
  assert.equal(w.tick,180);
  assert.equal(p.stats.craft,5);
  assert.equal(p.bag.meal,2);
  const back=reopen(snapshot(w));
  run(back,70);
  const {bench,trade:stall}=back.players.p1.training.skills;
  // 180 ticks cooking and 70 available for trade, settled exactly once.
  assert.equal(bench.minutes,43);
  assert.equal(stall.minutes,17);
  run(back,250);
  assert.equal(back.players.p1.training.skills.bench.minutes,43);
  assert.equal(back.players.p1.training.skills.trade.minutes,58);
});
