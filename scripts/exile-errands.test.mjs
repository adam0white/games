import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command, tick, restore, connect } from '../experiments/exile/frontier/simulation.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { context, interactions } from '../experiments/exile/frontier/life.js';
import { dialogue } from '../experiments/exile/frontier/story/index.js';
import { residentSpot, encounter } from '../experiments/exile/frontier/economy.js';
import { distance, blocked } from '../experiments/exile/frontier/valley.js';
import { appeal, planVisit } from '../experiments/exile/frontier/errands.js';

function valley({grain=0,pack=4}={}){
  const w=createWorld({difficulty:'hearth',seed:87201}),p=addPlayer(w,'p1');
  const choice=dialogue(p.story,'mara',context(w,p)).choices.find(q=>q.key==='grain');
  const first=command(w,p.id,{kind:'choice',npc:'mara',choice:choice.id});
  assert.ok(first.ok,first.message);
  // Same visible traveller in each arm. Hold the market constant unless this
  // trial manipulates it. Only the player can see their own inventory.
  p.bag.grain=pack;w.market.camp.grain=grain;
  return {w,p};
}
function advance(w,n){for(let i=0;i<n;i++)tick(w);}
const reply=(w,p,visit,method)=>command(w,p.id,{kind:'help',npc:'mara',visit,method});
test('A shortage draws the carter across the clearing even when the traveller cannot afford to help',()=>{
  const a=valley({pack:0}),b=valley({pack:15}),c=valley({grain:12});
  const {w,p}=a;
  const start=residentSpot(w,'mara'),place={...p};
  for(const arm of [a,b,c])advance(arm.w,3*HZ);
  assert.ok(w.visits.mara);
  assert.deepEqual(w.visits,b.w.visits);
  assert.deepEqual(c.w.visits,{});
  assert.equal(appeal(w,p,'mara'),null);
  const at=w.visits.mara.at;
  let walked=0,actor=start;
  while(w.tick<at){
    tick(w);
    const next=residentSpot(w,'mara');
    assert.equal(blocked(w,next.x,next.z,.34),false);
    walked+=distance(next,actor);actor=next;
  }
  assert.ok(walked>1&&distance(actor,p)<distance(p,start));
  assert.equal(distance(place,p),0);
  const offer=appeal(w,p,'mara');
  assert.equal(offer.key,'grain');
  assert.ok(interactions(w,p).some(q=>q.topic==='assistance'&&q.npc==='mara'));
  const life=structuredClone(w.residents.mara.life);
  assert.equal(reply(w,p,at,'help').ok,false);
  assert.ok(appeal(w,p,'mara'));
  assert.ok(reply(w,p,at,'pass').ok);
  assert.deepEqual(w.residents.mara.life,life);
  advance(w,30*HZ);
  assert.equal(w.visits.mara,undefined);
  assert.equal(reply(w,p,at,'pass').ok,false);
  assert.deepEqual(w.residents.mara.life,life);
});
test('A single delivery restores visible stock. A second peer cannot use the first person’s reply',()=>{
  const {w,p}=valley();
  advance(w,3*HZ);
  const at=w.visits.mara.at;
  advance(w,at-w.tick);
  const other=addPlayer(w,'p2');
  const copy=restore(JSON.stringify(w));
  const food=other.bag.grain;
  assert.equal(reply(w,other,at,'help').ok,false);
  assert.equal(other.bag.grain,food);
  for(const state of [w,copy]){
    const me=state.players.p1;
    assert.ok(reply(state,me,at,'help').ok);
    assert.equal(state.market.camp.grain,1);
    assert.equal(me.bag.grain,3);
    assert.equal(reply(state,me,at,'help').ok,false);
    advance(state,4*HZ);
    assert.equal(state.visits.mara,undefined);
  }
  assert.deepEqual(w,copy);
});
test('Known pressure can keep a resident at work. Leaving and sleeping clear unanswered visits',()=>{
  const {w,p}=valley();
  assert.equal(planVisit(w,'mara',p),'ask');
  for(let i=0;i<4;i++)encounter(w,p,'mara',-.18,.67);
  assert.notEqual(planVisit(w,'mara',p),'ask');
  advance(w,7*HZ);
  assert.deepEqual(w.visits,{});
  const other=valley();advance(other.w,3*HZ);
  assert.ok(other.w.visits.mara);
  const bad=structuredClone(other.w);
  bad.visits.mara.to='p3';
  assert.throws(()=>restore(JSON.stringify(bad)));
  const after=restore(JSON.stringify(other.w));
  connect(after,'p1',false);advance(after,6*HZ);
  assert.deepEqual(after.visits,{});
  const answer=command(other.w,'p1',{kind:'rest'});
  assert.ok(answer.ok,answer.message);
  assert.deepEqual(other.w.visits,{});
  assert.deepEqual(other.p.solicited,[]);
  restore(JSON.stringify(other.w));
});
