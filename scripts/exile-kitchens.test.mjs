import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPlayer,command,restore} from '../experiments/exile/frontier/simulation.js';
import {project} from '../experiments/exile/frontier/protocol.js';
import {marketPage} from '../experiments/exile/frontier/stall.js';
import {outlook,happenings} from '../experiments/exile/frontier/valley-news.js';
import {panelStateKey} from '../experiments/exile/frontier/live-panel.js';
import {emptyPantry,stockKitchens} from '../experiments/exile/frontier/road-kitchens.js';
import {need,relief} from '../experiments/exile/hf/relief.js';
import {openValley} from '../experiments/exile/hf/host.js';

const hungry={alive:true,health:.39,satiety:.05,hydration:.8};
const serve=(w,id='mara',body=hungry)=>relief(w,id,'camp',body);
function setup(){
  const w=openValley({seed:461,difficulty:'hearth'});
  const a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  const page=p=>marketPage({w:project(w,p.id),p,panel:{}});
  const gift=p=>[...page(p).matchAll(/data-do="act" data-value="([^"]+)"/g)]
    .map(([,s])=>JSON.parse(s.replaceAll('&quot;','"'))).find(a=>a.kind==='provision'&&a.key==='grain');
  return {w,a,b,page,gift};
}

test('A kitchen answers a real request once. The next visitor must see the change before giving food.',()=>{
  const {w,a,b,page,gift}=setup();
  a.bag.grain=b.bag.grain=3;
  const before=panelStateKey(w,a,'market');
  assert.doesNotMatch(page(a),/Road kitchens/);
  assert.equal(command(w,a.id,{kind:'provision',received:0,day:1,site:'camp',key:'grain'}).ok,false);
  assert.equal(serve(w),undefined);
  assert.notEqual(panelStateKey(w,a,'market'),before);
  assert.match(page(a),/Out of food/);
  assert(outlook(w,a).some(n=>n.title.includes('kitchens')));
  const one=gift(a),two=gift(b),coin=a.bag.coin;
  assert.deepEqual(one,two);
  assert.equal(command(w,a.id,{...one,site:'mine'}).ok,false);
  assert.equal(command(w,a.id,{...one,key:'coin'}).ok,false);
  assert.equal(command(w,a.id,one).ok,true);
  assert.equal(a.bag.grain,2);
  assert.equal(a.bag.coin,coin);
  assert.equal(command(w,b.id,two).ok,false);
  assert.deepEqual(serve(w),{food:.76});
  assert.equal(serve(w,'carrier-joiner'),undefined);
  assert.equal(w.kitchens.served,1);
  // The stock is zero again. Accepting this old button would spend a second gift.
  assert.equal(command(w,b.id,two).ok,false);
  assert.equal(b.bag.grain,3);
  assert.equal(command(w,b.id,gift(b)).ok,true);
  assert.equal(b.bag.grain,2);
  assert.match(page(a),/1 in reserve · 1 served/);
  assert(happenings(project(w,b.id),b).some(n=>n.title==='Mara got a meal'));
  const copy=restore(JSON.stringify(w));
  assert.deepEqual(copy.kitchens,w.kitchens);
  for(const change of [{stock:-1},{gifts:1},{privateId:'p1'},{short:2},{last:{id:'p1',day:1,site:'camp'}},
    {last:{...w.kitchens.last,bag:{}}},{fromGranary:1,gifts:1},{served:2,stock:0,last:null}]){
    assert.throws(()=>restore(JSON.stringify({...w,kitchens:{...w.kitchens,...change}})));
  }
});

test('Spare stock pays for meals after local demand. A full kitchen cannot drain a stall or the granary.',()=>{
  const {w}=setup();
  for(const m of Object.values(w.market))Object.assign(m,{grain:4,bread:0,meal:0,fish:1});
  Object.assign(w.market.mill,{grain:6,bread:5});
  w.market.hill.fish=5;
  w.built.granary=1;w.stores.grain=15;
  serve(w);
  w.day=2;
  const total=()=>Object.values(w.market).reduce((s,m)=>s+m.grain+m.fish+m.meal+m.bread,0);
  const start=total();
  stockKitchens(w);
  assert.equal(start-total(),3);
  assert.equal(w.kitchens.stock,4);
  assert.equal(w.kitchens.fromStalls,3);
  assert.equal(w.kitchens.fromGranary,1);
  assert.equal(w.stores.grain,15);
  assert.equal(w.market.camp.grain,4);
  assert.equal(w.market.hill.fish,4);
  w.market.camp.grain=30;
  w.day=4;w.stores.grain=10;
  stockKitchens(w);
  assert.equal(w.market.camp.grain,30);
  Object.assign(w.kitchens,{stock:18,gifts:14,short:3});
  stockKitchens(w);
  assert.equal(w.market.camp.grain,30);
  assert.equal(w.kitchens.stock,18);
});

test('A missed shift cannot spend someone else’s meal. A downed person can receive food and water.',()=>{
  const w={day:8,kitchens:{...emptyPantry(),stock:1,gifts:1}};
  for(const patch of [{alive:false},{health:.8},{health:.65},{trapped:true},{satiety:.5}]){
    assert.equal(serve(w,'ferrin',{...hungry,...patch}),undefined);
  }
  assert.equal(w.kitchens.stock,1);
  assert.equal(need({...hungry,health:.65}),1);
  assert.deepEqual(serve(w,'ivo',{...hungry,satiety:.5,hydration:.11}),{water:.6});
  assert.equal(w.kitchens.stock,1);
  assert.deepEqual(serve(w,'mara',{...hungry,downed:{reason:'health'},satiety:.3,hydration:.11}),
    {food:.76,water:.6});
  assert.equal(w.kitchens.stock,0);
  assert.deepEqual(w.kitchens.last,{id:'mara',site:'camp',day:8});
});
