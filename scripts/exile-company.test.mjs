import { test } from 'node:test';
import { crossingTrip, ride } from './exile-timetable.mjs';
import assert from 'node:assert/strict';
import { addPlayer, createWorld, command, tick, sheltered } from '../experiments/exile/frontier/simulation.js';
import { distance, blocked, PLACES, findSpace, siteAt } from '../experiments/exile/frontier/valley.js';
import { itinerary } from '../experiments/exile/frontier/roadbook.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { context, interactions } from '../experiments/exile/frontier/life.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { project, motion, applyMotion } from '../experiments/exile/frontier/protocol.js';
import { entries, conversation } from '../experiments/exile/frontier/story/treaty.js';
import { currentGoal, missionPin, pinnedMission, pinAfterStop } from '../experiments/exile/frontier/wayfinding.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';

function act(w,p,kind,opts={}){
  const r=command(w,p.id,{kind,...opts});
  assert(r.ok,r.message);
  return r;
}
test('all six travellers can speak to Mara or ride from their own starting positions',()=>{
  for(const seed of [4,51,69,87201]){
    const w=createWorld({seed}),team=Array.from({length:6},(_,i)=>addPlayer(w,'p'+(i+1)));
    for(const p of team){
      const choices=interactions(w,p);
      assert.equal(choices[0].npc,'mara',p.id);
      assert.ok(choices.some(q=>q.kind==='mount'));
      assert(!blocked(w,p.x,p.z,.47));
      for(const q of team){
        if(q!==p)assert(distance(p,q)>.95);
        assert(distance(p,q.horse)>1.4);
      }
    }
  }
});
test('the map and compass name the right ferry and remember the bridge',()=>{
  const w=createWorld({seed:11}),p=addPlayer(w,'p1');
  const note=id=>currentGoal(w,p,id).text;
  assert.match(note('harbour'),/Free ferry to South Roads/);
  assert.match(note('crossing'),/King’s Ford/);
  assert.doesNotMatch(note('crossing'),/take the ferry/i);
  w.built.bridge=1;
  assert.match(note('crossing'),/bridge is open/);
  Object.assign(p,{x:PLACES.crossing.x,z:PLACES.crossing.z});
  assert.equal(note('road-crossing'),note('crossing'));
});
test('a finished stop yields to the next lead, including after switching to a direct bearing',()=>{
  const w=createWorld({seed:1560927052,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const move=npc=>{const {x,z}=residentSpot(w,npc);Object.assign(p,{x,z});};
  const select=(npc,key,topic)=>{
    const d=conversation(w,p,npc,context(w,p),topic);
    act(w,p,'choice',{npc,choice:d.choices.find(q=>q.key===key).id});
  };
  select('mara','grain');
  assert.equal(currentGoal(w,p,'fort').point,PLACES.fort);
  move('sefa');
  for(const pin of ['fort','road-fort']){
    assert.equal(currentGoal(w,p,pin).here,true,'no compass or zero metres on arrival');
    p.tradeSlip={key:'grain',to:'fort',amount:2,sold:1};
    assert.equal(currentGoal(w,p,pin).trade,true);
    assert.equal(pinAfterStop(p,pin,'deal'),pin,'still carrying one unit');
    delete p.tradeSlip;
    for(const action of ['order','deal'])assert.equal(pinAfterStop(p,pin,action),null);
  }
  select('sefa','key','crown');
  for(const pin of ['fort','road-fort']){
    const next=currentGoal(w,p,pinAfterStop(p,pin,'choice'));
    assert.equal(next.title,'Two keys');
    assert.equal(next.npc,'tam');
    assert.equal(next.site,'mine');
  }
  for(const pin of ['hill','road-camp','p2','task-0-bread'])assert.equal(pinAfterStop(p,pin,'choice'),pin);
  assert.equal(pinAfterStop(p,'fort','mount'),'fort');
});
test('a cart finishes the departure stop without losing an onward route or marked goods',()=>{
  const w=createWorld({seed:1909849131,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const d=conversation(w,p,'mara',context(w,p));
  act(w,p,'choice',{npc:'mara',choice:d.choices.find(q=>q.key==='cart').id});
  // Discover the bridge before asking for a ride back.
  for(const step of itinerary(w,p,'crossing').points.slice(1)){
    for(let i=0;siteAt(p)!=='crossing'&&distance(p,step)>.5;i++){
      assert.ok(i<400,'could not reach the bridge');
      tick(w,{[p.id]:{x:step.x-p.x,z:step.z-p.z,sprint:true}});
    }
  }
  assert.ok(p.visited.includes('crossing'));
  const departure=siteAt(p),coin=p.bag.coin;
  assert.equal(departure,'crossing');
  ride(w,p,'camp');
  assert.equal(siteAt(p),'camp');
  assert.equal(p.bag.coin,coin);
  const after=pin=>pinAfterStop(p,pin,'travel',{departure});
  for(const pin of ['crossing','road-crossing']){
    assert.equal(after(pin),null);
    assert.equal(currentGoal(w,p,after(pin)).npc,'nell');
  }
  for(const pin of ['camp','road-camp','hill','road-fort','p2','task-1-bread','agreement'])assert.equal(after(pin),pin);
  p.tradeSlip={key:'grain',to:departure,amount:2,sold:1};
  for(const pin of ['crossing','road-crossing'])assert.equal(after(pin),pin);
});
test('starting the household trail replaces a place marker but respects an active load',()=>{
  const w=createWorld({seed:1909849131,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const choose=(npc,topic,key)=>{
    const d=conversation(w,p,npc,context(w,p),topic);
    return act(w,p,'choice',{npc,choice:d.choices.find(q=>q.key===key).id});
  };
  choose('mara','opening','cart');
  Object.assign(p,{x:PLACES.camp.x,z:PLACES.camp.z});
  assert.equal(choose('home','trail','track').topic,'trail');
  const track=pin=>pinAfterStop(p,pin,'choice',{trackTrail:true});
  for(const pin of [null,'crossing','road-crossing']){
    const next=pinnedMission(w,p,track(pin));
    assert.equal(next?.id,'trail');
    assert.equal(next.site,'woods');
  }
  for(const pin of ['p2','task-1-bread','agreement'])assert.equal(track(pin),pin);
  p.tradeSlip={key:'grain',to:'crossing',amount:2,sold:1};
  for(const pin of ['crossing','road-crossing'])assert.equal(track(pin),pin);
});
test('the same speaker can hold two jobs. Seat, speaker and campaign are distinct markers',()=>{
  const w=createWorld({seed:7,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const move=npc=>{const {x,z}=residentSpot(w,npc);Object.assign(p,{x,z});};
  const select=(npc,key,topic)=>{
    move(npc);
    const d=conversation(w,p,npc,context(w,p),topic);
    return act(w,p,'choice',{npc,choice:d.choices.find(q=>q.key===key).id});
  };
  select('mara','grain');select('nell','seed','bread');move('oda');
  const journal=entries(w,p,context(w,p));
  const [loft,keys]=journal.filter(q=>q.npc==='oda').map(q=>missionPin(p,q));
  assert.notEqual(loft,keys);
  assert.equal(currentGoal(w,p,loft).title,'The crowded barn');
  assert.equal(currentGoal(w,p,keys).title,'Thirteen Keys');
  assert.equal(currentGoal(w,p,'hill').point,PLACES.hill);
  const task=pinnedMission(w,p,keys);
  assert.equal(conversation(w,p,task.npc,context(w,p),task.id).title,'Thirteen Keys');
  assert.equal(select('oda','loft','bread').topic,'bread');
  assert.notEqual(currentGoal(w,p,loft).npc,'oda');
  assert.equal(currentGoal(w,p,keys).npc,'oda');
});
test('live sailing orders respond to a transfer in place and after a fresh snapshot',()=>{
  const w=createWorld({seed:7,difficulty:'hearth'}),a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  for(const p of [a,b]){
    Object.assign(p,findSpace(w,PLACES.harbour.x,PLACES.harbour.z));
    crossingTrip(w,p,{kind:'passage'});
  }
  act(w,a,'sail',{id:'roads'});
  const key=(v,page='crew')=>panelStateKey(v,v.players.p2,page);
  const waiting=key(w,'quay');
  act(w,b,'join',{id:a.id});assert.notEqual(key(w,'quay'),waiting);
  const client=structuredClone(project(w,b.id)),before=key(client);
  tick(w);applyMotion(client,motion(w,b.id));
  assert.equal(key(client),before,'ordinary drift must not rebuild a menu');
  act(w,a,'offerHelm',{id:b.id});applyMotion(client,motion(w,b.id));
  const asked=key(client);
  assert.notEqual(asked,before);
  assert.equal(asked,key(project(w,b.id)));
  act(w,b,'helm',{id:a.id});assert.notEqual(key(project(w,b.id)),asked);
});
test('every island has a place to rest. Two companions can agree across islands',()=>{
  for(const i of Object.values(ISLANDS)){
    const w=createWorld({seed:7,difficulty:'hearth'}),a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
    Object.assign(a,i.dock);
    assert(!sheltered(w,a));
    Object.assign(a,i.goal);Object.assign(b,ISLANDS.roads.goal);
    assert(sheltered(w,a));act(w,a,'rest');assert.equal(w.day,1);
    act(w,b,'rest');assert.equal(w.day,2);
  }
});
