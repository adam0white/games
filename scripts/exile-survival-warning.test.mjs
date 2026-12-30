import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPlayer,command} from '../experiments/exile/frontier/simulation.js';
import {survivalState,survivalMessage} from '../experiments/exile/frontier/survival-warning.js';

const player=()=>{const w=createWorld({seed:9,difficulty:'road'});return {w,p:addPlayer(w,'p1')};};
const read=(w,p,prior)=>survivalMessage(w,p,survivalState(p,prior));

test('The three needs have independent thresholds and five-point hysteresis',()=>{
  const {w,p}=player();
  assert.equal(read(w,p),null);
  Object.assign(p,{health:39,hunger:33,warmth:33});
  const low=survivalState(p);
  assert.deepEqual(low,{health:1,hunger:1,warmth:1});
  Object.assign(p,{health:42,hunger:36,warmth:36});
  assert.deepEqual(survivalState(p,low),low);
  Object.assign(p,{health:45,hunger:39,warmth:39});
  assert.equal(read(w,p,low),null);
  Object.assign(p,{health:19,hunger:14,warmth:11});
  const high=survivalState(p,low);
  assert.deepEqual(high,{health:2,hunger:2,warmth:2});
  Object.assign(p,{health:22,hunger:16,warmth:14});
  assert.deepEqual(survivalState(p,high),high);
});

test('Health loss names the actual needs; food takes precedence over medicine when starving',()=>{
  const {w,p}=player();
  Object.assign(p,{health:18,hunger:0,warmth:32});
  Object.assign(p.bag,{coin:900,grain:3,bread:2,meal:0,salve:2});
  const q=read(w,p);
  assert.match(q.title,/Starving.*Cold.*Critical health/);
  assert.equal(q.danger,'Losing health');
  assert.equal(q.action.key,'bread');
  assert.equal(p.bag.bread,2);
  assert(command(w,p.id,q.action).ok);
  assert.equal(p.bag.bread,1);
  assert.equal(p.bag.salve,2);
  assert.equal(p.hunger,40);
  p.until=w.tick;
  assert.equal(read(w,p).action.key,'salve');
  w.difficulty='hearth';p.hunger=0;
  assert.equal(read(w,p).danger,null);
  w.difficulty='road';p.protectedUntil=w.tick+1;
  assert.equal(read(w,p).danger,null);
});

test('A cold traveller can read a stew recipe without a purchase, a pledge or a meal',()=>{
  const {w,p}=player();
  Object.assign(p,{health:99,hunger:39,warmth:15});
  Object.assign(p.bag,{coin:27,bread:1,meal:0,fish:1,grain:1,herb:1});
  const before=JSON.stringify(w);
  assert.equal(read(w,p).recipe,'meal');
  assert.equal(read(w,p).action,undefined);
  assert.match(read(w,p).advice,/Cook 2 fish stews/);
  assert.equal(JSON.stringify(w),before);
  for(const key of ['grain','fish','herb']){
    p.pact={key,held:17,units:1,site:'fort'};
    assert.equal(read(w,p).recipe,undefined);
    p.pact=null;
    p.bag[key]--;
    assert.equal(read(w,p).recipe,undefined);
    p.bag[key]++;
  }
  p.bag.meal=1;
  assert.equal(read(w,p).recipe,undefined);
  assert.equal(read(w,p).action.key,'meal');
});

test('Cold alone only offers food that adds warmth and protects reserved goods',()=>{
  const {w,p}=player();
  Object.assign(p,{health:80,hunger:100,warmth:0});
  Object.assign(p.bag,{grain:12,bread:2,meal:0,fish:0});
  assert.equal(read(w,p).action,undefined);
  assert.match(read(w,p).advice,/fire/i);
  p.bag.meal=1;
  assert.equal(read(w,p).action.key,'meal');
  p.pact={held:true,key:'meal',site:'mill',units:1,serial:1};
  assert.equal(read(w,p).action,undefined);
  p.hunger=0;p.bag.grain=0;p.bag.bread=0;
  assert.equal(read(w,p).action,undefined);
  assert.match(read(w,p).advice,/Reserved food/);
});

test('At the quay a hungry traveller with only a raw trout needs another food source',()=>{
  const {w,p}=player();
  Object.assign(p.bag,{coin:0,grain:0,bread:0,meal:0,fish:1,herb:0});
  p.hunger=9;
  const check=expected=>{
    const q=read(w,p);
    assert.equal(q.recipe,undefined);
    assert.equal(q.action,undefined);
    assert.equal(q.advice,expected);
  };
  check('Find barley. Stew also needs yarrow');
  p.bag.herb=1;
  check('Find barley to eat or cook with trout');
  p.tradeSlip={key:'herb',amount:1,sold:0,to:'hill'};
  check('Find barley. Stew also needs yarrow');
  p.tradeSlip.key='fish';
  check('Find barley or flatbread');
  p.bag.grain=1;
  assert.equal(read(w,p).action.key,'grain');
});

test('Locked, fallen, sheltered and drowning travellers use their actual available actions',()=>{
  const {w,p}=player();
  p.hunger=5;p.cart={id:'road'};assert.match(read(w,p).advice,/Get off/);
  p.cart=null;p.motion='ferry';assert.match(read(w,p).advice,/land/);
  p.motion='';p.until=w.tick+20;assert.match(read(w,p).advice,/Finish action/);
  p.until=w.tick;p.swimming=true;p.stamina=0;
  assert.match(read(w,p).title,/Exhausted in water/);
  assert.match(read(w,p).advice,/Get ashore/);
  assert.equal(read(w,p).action,undefined);
  p.recovering=true;assert.equal(read(w,p),null);
  p.recovering=false;p.health=0;assert.equal(read(w,p),null);
});
