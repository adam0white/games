import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer } from '../experiments/exile/frontier/simulation.js';
import { fresh, openValley, snapshot } from '../experiments/exile/hf/host.js';
import { dawnMarkets } from '../experiments/exile/frontier/economy.js';
import { emptyPantry } from '../experiments/exile/frontier/road-kitchens.js';
import { meals } from '../experiments/exile/frontier/marsh-bell.js';
import { foodYear, watchFood } from './exile-food-flow.mjs';

test('The dawn observer records the same breakfast as the household on both editions.',()=>{
  for(const hf of [undefined,'5.2.0']){
    const w=openValley({seed:461,difficulty:'road',lived:true,hf});
    Object.assign(w.market.mine,{grain:0,bread:1,fish:0,meal:3});
    const watch=watchFood(w);
    w.dayTime=w.dayLength-1;
    watch.close(w);
    w.dayTime=0;w.day=2;
    dawnMarkets(w);
    const q=watch.dawn(w).mine;
    assert.equal(w.consumption.mine.food,hf?'meal':'bread');
    assert.deepEqual(q.food,hf?[0,0,0,1]:[0,1,0,0]);
    assert.deepEqual(q.boundary,[0,0,0,0]);
  }
});

test('Storm accounts spend the evening shelter order once on each private market copy',()=>{
  for(const options of [{lived:true,hf:'5.2.0'},fresh])for(const cover of [false,true]){
    const w=openValley({seed:34,difficulty:'hearth',...options});
    const p=addPlayer(w,'p1');
    if(cover)p.story.shelf={start:1,hung:2,frame:true,sent:3,site:'mill',generation:1};
    w.day=3;w.dayTime=w.dayLength-1;
    Object.assign(w.market.mill,{grain:12,wood:6});
    const watch=watchFood(w);
    watch.close(w);
    w.dayTime=0;w.day=4;w.weather='storm';w.built.levee=0;
    dawnMarkets(w);
    const state=JSON.stringify(snapshot(w));
    const {mill}=watch.dawn(w);
    assert.equal(mill.storm[0],cover?0:2);
    assert.equal(mill.boundary[0],0);
    if(cover)assert.equal(p.story.shelf.saved,2);
    assert.equal(JSON.stringify(snapshot(w)),state);
  }
});

function morning(levee){
  const w=openValley({seed:461,difficulty:'road'});
  w.kitchens={...emptyPantry(),short:1};
  for(const m of Object.values(w.market))for(const k of meals)m[k]=0;
  // Four barley at the mill after harvest. Breakfast and the ovens
  // take one each. The remaining two go in the cart or to the flood.
  Object.assign(w.market.mill,{grain:3,bread:7});
  Object.assign(w.market.mine,{grain:1,stone:18});
  const watch=watchFood(w);
  w.market.mine.grain--; // a purchase during the day
  w.dayTime=w.dayLength-1;
  const before=JSON.stringify(snapshot(w));
  watch.close(w);
  assert.equal(JSON.stringify(snapshot(w)),before);
  w.dayTime=0;w.day=2;w.weather='storm';w.season='spring';w.built.levee=levee;
  dawnMarkets(w);
  const done=JSON.stringify(snapshot(w)),food=watch.dawn(w);
  assert.equal(JSON.stringify(snapshot(w)),done);
  const shelves=Object.fromEntries(Object.entries(food).map(([s,q])=>[s,{food:q.close.reduce((n,x)=>n+x)}]));
  const missed=Object.keys(w.market).filter(s=>!w.consumption[s].food);
  return {day:1,market:{shelves,missed},food};
}

test('a real dawn separates food at work, in the cart, pooled and lost to flooding',()=>{
  const wet=morning(0),dry=morning(1);
  for(const row of [wet,dry]){
    const {food:{sites,goods,all,surplus}}=foodYear([row]);
    assert.equal(sites.mine.daytime,-1);
    assert.equal(sites.mine.food,0);
    assert.equal(sites.mill.gathered,4);
    assert.equal(sites.mill.food,1);
    assert.equal(sites.mill.work,1);
    assert.equal(sites.mill.pooled,2);
    assert.equal(goods.bread.pooled,2);
    assert.equal(all.boundaryAbsolute,0);
    assert(surplus.some(q=>q.site==='mine'&&q.key==='stone'&&q.minimum===18));
    assert.equal(sites.mill.loaded,row===wet?0:2);
    assert.equal(sites.mill.storm,row===wet?2:0);
  }
  assert.deepEqual(foodYear([{day:1}]),{});
  const corrupt=structuredClone(wet);
  corrupt.food.mill.storm[0]++;
  assert.throws(()=>foodYear([corrupt]),/Day 1 at mill grain/);
});
