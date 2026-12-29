import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPlayer, command, tick } from '../experiments/exile/frontier/simulation.js';
import { openValley, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { interval } from '../experiments/exile/hf/ensemble-cast.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { provision } from '../experiments/exile/frontier/provisions.js';
import { guardCost } from '../experiments/exile/frontier/defence.js';

function advance(w,n=interval,controls={}){
  for(let i=0;i<n;i++)tick(w,controls);
}
function party(n,difficulty='hearth'){
  const w=openValley({seed:32,difficulty,lived:true});
  for(let i=1;i<=n;i++)addPlayer(w,'p'+i);
  return w;
}

test('Only the working helm and oars learn on the same vessel. Coasting and anchoring earn nothing.',()=>{
  const w=party(3),{p1,p2,p3}=w.players;
  for(const p of [p1,p2,p3])Object.assign(p,ISLANDS.roads.dock);
  assert.ok(command(w,p1.id,{kind:'sail',id:'roads'}).ok);
  for(const p of [p2,p3])assert.ok(command(w,p.id,{kind:'join',id:p1.id}).ok);
  advance(w,interval,{p1:{z:-1},p2:{z:-1}});
  assert.ok(p1.training.skills.sea?.minutes>0);
  assert.ok(p2.training.skills.sea?.minutes>0);
  assert.equal(p1.training.skills.defence,undefined);
  assert.equal(p2.training.skills.defence,undefined);
  assert.deepEqual(p3.training.skills,{});
  assert.equal(p1.training.skills.saddle,undefined);
  const p=p1.training.skills.sea.minutes;
  advance(w);
  assert.equal(p1.training.skills.sea.minutes,p);
  assert.ok(command(w,p1.id,{kind:'hold'}).ok);
  advance(w,interval,{p2:{z:-1}});
  assert.equal(p1.training.skills.sea.minutes,p);
  assert.deepEqual(p3.training.skills,{});
  const restored=reopen(snapshot(w));
  assert.deepEqual(restored.players.p2.training,p2.training);
});

test('Feeding and healing use real supplies. A failed action and a meal for oneself do not train care.',()=>{
  const w=party(1),p=w.players.p1;
  p.bag.salve=2;p.bag.bread=1;p.hunger=28;
  const act=(key)=>command(w,'p1',{kind:'use',key});
  assert.equal(act('salve').ok,false);
  assert.equal(act('bread').ok,true);
  advance(w);
  assert.deepEqual(p.training.skills,{});
  p.health=2;
  const before=provision(p,'salve').gains[0].amount;
  assert.equal(act('salve').ok,true);advance(w);
  assert.equal(p.bag.salve,1);
  assert.equal(p.health,2+before);
  assert.ok(p.training.skills.care.minutes>0);
  const first=p.training.skills.care.minutes;
  Object.assign(p.horse,{x:p.x+.7,z:p.z});
  const grain=++p.bag.grain;
  assert.equal(command(w,p.id,{kind:'feed',grain}).ok,true);
  advance(w);
  assert.equal(p.bag.grain,grain-1);
  assert.ok(p.training.skills.care.minutes>first);
  assert.ok(provision(p,'salve').gains[0].amount>before);
});

test('A Road house can train guard on foot. Standing, menus and buying nothing grant no practice.',()=>{
  const w=party(1,'road'),p=w.players.p1;
  advance(w,interval,{p1:{block:true}});
  assert.deepEqual(p.training.skills,{});
  const before=guardCost(p,50);
  advance(w,interval,{p1:{block:true,x:-.4}});
  assert.ok(p.training.skills.defence?.minutes>0);
  assert.equal(p.training.skills.trail,undefined);
  assert.ok(guardCost(p,50)<before);
  const quote=lotQuote(w,p,'camp','grain','buy',1);
  assert.ok(quote);
  const action={kind:'deal',key:'grain',side:'buy',price:quote.price};
  assert.equal(command(w,p.id,{...action,price:1e6}).ok,false);
  advance(w);
  assert.equal(p.training.skills.trade,undefined);
  assert.equal(command(w,p.id,action).ok,true);
  advance(w);
  assert.ok(p.training.skills.trade?.minutes>0);
});
