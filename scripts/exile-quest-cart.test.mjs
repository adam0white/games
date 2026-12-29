import {ride} from './exile-timetable.mjs';
import {cartTicket} from '../experiments/exile/frontier/cart.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {addPlayer,command,createWorld} from '../experiments/exile/frontier/simulation.js';
import {context,travelCost} from '../experiments/exile/frontier/life.js';
import {conversation} from '../experiments/exile/frontier/story/treaty.js';
import {PLACES,siteAt} from '../experiments/exile/frontier/valley.js';
import {pinnedMission} from '../experiments/exile/frontier/wayfinding.js';
import {cartButton} from '../experiments/exile/frontier/overland.js';
import {panelStateKey} from '../experiments/exile/frontier/live-panel.js';

function setup(){
  const w=createWorld({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1'),peer=addPlayer(w,'p2');
  const choices=conversation(w,p,'mara',context(w,p),'opening').choices;
  assert(command(w,p.id,{kind:'choice',npc:'mara',choice:choices.find(q=>q.key==='grain').id}).ok);
  return {w,p,peer};
}
test('a cart refuses a changed fare before charging either party, including a free quote',()=>{
  const {w,p}=setup();
  p.visited.push('mill');
  const fare=travelCost(w,p,'mill').coin;
  assert.equal(fare,3);
  const ticket=cartTicket(w,p,'mill');
  for(const quoted of [0,fare+1,String(fare)]){
    const before=JSON.stringify(w);
    const reply=command(w,p.id,{...ticket,fare:quoted});
    assert.equal(reply.ok,false);
    assert.match(reply.message,/fare/i);
    assert.equal(JSON.stringify(w),before);
  }
  p.skills.push('wind','rider','guide');
  const before=JSON.stringify(w);
  assert(!command(w,p.id,ticket).ok);
  assert.equal(JSON.stringify(w),before);
  assert.equal(cartTicket(w,p,'mill').fare,0);
  ride(w,p,'mill');
  assert.equal(siteAt(p),'mill');
  assert(!command(w,p.id,{kind:'travel',id:'camp'}).ok,'a live return requires a ticket');
  ride(w,p,'camp');
});

test('the map and journal show the same fare, explicit discounts and local reasons',()=>{
  const {w,p}=setup(),id='mill',task={pin:'task-1-bread',npc:'nell'};
  assert.equal(pinnedMission(w,p,task.pin).site,id);
  assert.equal(cartButton(w,p,id,task),'','no new travel rights from a mission');
  p.visited.push(id);
  assert.equal(cartButton(w,p,'camp',task),'','no cart at your current stop');
  const both=()=>[cartButton(w,p,id),cartButton(w,p,id,task)];
  for(const card of both())assert.match(card,/Pay 3 crowns/);
  p.bag.coin=0;
  for(const card of both()){
    assert.match(card,/Need 3 crowns/);
    assert.match(card,/ disabled/);
  }
  p.skills.push('wind','rider','guide');
  for(const card of both()){
    assert.match(card,/Free/);
    assert.doesNotMatch(card,/ disabled/);
  }
  w.trial={id:'relay'};
  assert.deepEqual(both(),['','']);
  delete w.trial;
  for(const [field,value,reason] of [['swimming',true,'Get ashore'],['until',20,'Busy'],['duel','p2','Unsafe here'],['hitAt',0,'Recovering']]){
    const before=p[field],keys=['journal','map'].map(k=>panelStateKey(w,p,k));
    p[field]=value;
    for(const card of both()){
      assert(card.includes(reason));
      assert.match(card,/ disabled/);
    }
    for(const [i,page] of ['journal','map'].entries())assert.notEqual(panelStateKey(w,p,page),keys[i],page);
    p[field]=before;
  }
});

test('the host still checks each traveller’s visits, the landing and repeat orders',()=>{
  const {w,p,peer}=setup(),id='mill';
  p.visited.push(id);
  const q=cartTicket(w,p,id);
  const before=cartButton(w,p,id);
  w.enemies.push({...PLACES[id],id:'guard',health:30});
  assert.equal(cartButton(w,p,id),before,'a remote hazard is not visible in the journal');
  for(const member of [peer,p]){
    const snapshot=JSON.stringify(w);
    assert(!command(w,member.id,q).ok);
    assert.equal(JSON.stringify(w),snapshot);
  }
  w.enemies.pop();
  const cash=w.market.camp.coin,coins=p.bag.coin;
  ride(w,p,id);
  assert.equal(siteAt(p),id);
  assert.equal(p.bag.coin,coins-q.fare);
  assert.equal(w.market.camp.coin,cash+q.fare);
  assert(!command(w,p.id,q).ok);
  assert.equal(p.bag.coin,coins-q.fare);
  assert.equal(w.market.camp.coin,cash+q.fare);
  assert.equal(w.events.filter(e=>e.kind==='travel').length,1);
});
