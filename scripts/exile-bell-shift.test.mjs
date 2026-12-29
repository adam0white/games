import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld,addPlayer } from '../experiments/exile/frontier/simulation.js';
import { quote, TRADE_SITES } from '../experiments/exile/frontier/economy.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { marketPage } from '../experiments/exile/frontier/stall.js';
import { advance,bestWithThree,cheapest,localBoard,options,ready,sacks,startShift,stock } from '../experiments/exile/frontier/bell-shift.js';

function market(seed=2){
  const w=createWorld({seed,difficulty:'road'}),p=addPlayer(w,'p1');
  return {w,p,panel:{page:'market'},seenPrices:new Map()};
}
function play(b,order){
  const [a,both,c,d]=order;
  const one=advance(startShift(b),a,both);
  const two=advance(one,a==='mate'?'you':'mate',c);
  return advance(two,'late',d);
}
test('An opening-day purchase can put the next breakfast out of reach',()=>{
  const app=market(),before=JSON.stringify(app.w),b=localBoard(app);
  assert.deepEqual(cheapest(startShift(b)),{key:'grain',left:15,price:3});
  const first=advance(startShift(b),'mate','buy');
  assert.deepEqual(cheapest(first),{key:'grain',left:14,price:4});
  assert.equal(advance(first,'you','buy'),first);
  const hungry=play(b,['mate','buy','bread','haul']);
  const fed=play(b,['mate','bread','wash','haul']);
  assert.deepEqual([sacks(hungry),hungry.late],[7,null]);
  assert.deepEqual([sacks(fed),fed.late.price],[6,3]);
  assert.equal(advance(fed,'late','buy'),fed);
  assert.equal(JSON.stringify(app.w),before);
  assert.equal(bestWithThree(startShift(b)),6);
});
test('No party, practice, unresolved panel, remote stall or household reference',()=>{
  const app=market(),b=localBoard(app);
  assert.match(marketPage(app),/data-do="bellShift"/);
  for(const extra of [{room:{}},{practice:true}]){
    assert.equal(localBoard({...app,...extra}),undefined);
    assert.doesNotMatch(marketPage({...app,...extra}),/data-do="bellShift"/);
  }
  assert.deepEqual(Object.keys(b).sort(),['day','place','shelf']);
  assert.equal(localBoard({...app,panel:{page:'map'}}),undefined);
  assert.equal(localBoard({...app,panel:{page:'market',settling:true}}),undefined);
  app.w.market.camp.grain=0;
  assert.equal(b.shelf[0].stock,15);
  app.p.x=2000;
  assert.equal(localBoard(app),undefined);
});
test('Ample food, a single portion, a bare stall and unaffordable food all allow different endings',()=>{
  const app=market(7),m=app.w.market.camp;
  const sample=(foods,best)=>{
    if(foods)Object.assign(m,{grain:0,bread:0,fish:0,meal:0},foods);
    const b=localBoard(app);
    assert.equal(bestWithThree(startShift(b)),best);
    const win=play(b,['mate','bread','wash','wash']);
    const miss=play(b,['you','bread','wash','wash']);
    assert.deepEqual([sacks(win),sacks(miss)],[4,2]);
    assert(win.late&&miss.late);
    const first=advance(startShift(b),'mate','bread');
    assert.equal(advance(first,'you','bread'),first);
    assert.equal(advance(first,'late','haul'),first);
  };
  sample(null,7);sample({grain:1},5);sample({},4);sample({meal:1},4);
  const single=localBoard(app);
  assert(cheapest(startShift(single)).price>6);
  assert.equal(options(startShift(single))[0].enabled,false);
});
test('Each supported stall reprices every unit. Every legal path conserves time, food and money',()=>{
  const app=market();
  let tested=0;
  for(const site of TRADE_SITES)for(const season of ['winter','spring']){
    Object.assign(app.p,{x:PLACES[site].x,z:PLACES[site].z});
    app.w.season=season;
    if(season==='spring')app.p.skills=['bargain'];
    const board=localBoard(app),before=JSON.stringify(app.w),boardBefore=JSON.stringify(board);
    for(const row of board.shelf){
      const market=app.w.market[site],start=market[row.key];
      for(const price of row.prices){
        assert.equal(quote(app.w,app.p,site,row.key).buy,price);
        market[row.key]--;
      }
      market[row.key]=start;
    }
    const first=startShift(board);
    function walk(state){
      for(const who of ready(state)?['late']:['you','mate'].filter(k=>!state[k])){
        for(const option of options(state)){
          const next=advance(state,who,option.id);
          if(!option.enabled){assert.equal(next,state);continue;}
          assert(next.coins>=0&&next.turns>=0);
          if(!next.done){walk(next);continue;}
          tested++;
          const ate=[next.you,next.mate,next.late].filter(Boolean);
          const costs=ate.filter(f=>f.source==='buy').reduce((n,q)=>n+q.price,0);
          assert.equal(next.coins+costs,6);
          assert.equal(next.turns,0);
          assert.equal(sacks(next),option.total);
          assert.equal(stock(first)-stock(next),ate.filter(f=>f.price).length);
          assert.equal(ate.filter(f=>f.source==='bread').length,Number(!next.packed));
          assert.equal(ate.reduce((n,q)=>n+(q.source==='haul'?0:q.source==='wash'?2:1),0)+next.carried,5);
          assert.deepEqual(options(next),[]);
        }
      }
    }
    walk(first);
    assert.equal(JSON.stringify(board),boardBefore);
    assert.equal(JSON.stringify(app.w),before);
  }
  assert(tested>100);
  console.log('Checked',tested,'terminal paths over',TRADE_SITES.length,'markets and two seasons.');
});
