import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, createWorld, command, tick, sheltered } from '../experiments/exile/frontier/simulation.js';
import { distance, blocked, PLACES, findSpace } from '../experiments/exile/frontier/valley.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { context, interactions } from '../experiments/exile/frontier/life.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { project, motion, applyMotion } from '../experiments/exile/frontier/protocol.js';
import { entries, conversation } from '../experiments/exile/frontier/story/treaty.js';
import { currentGoal, missionPin, pinnedMission } from '../experiments/exile/frontier/wayfinding.js';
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
    act(w,p,'passage');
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
