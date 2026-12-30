import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { CAST } from '../experiments/exile/frontier/story/people.js';
import { TRADE_SITES } from '../experiments/exile/frontier/economy.js';
import { emptyPantry, leaveFood, validPantry } from '../experiments/exile/frontier/road-kitchens.js';
import { marker, purchase, validRoads } from '../experiments/exile/frontier/wayfarers.js';
import { protectTime } from '../experiments/exile/frontier/workdays.js';
import { createRun, createPerson, step, inspect, restoreRunCopy, exportRunCopy } from '../experiments/exile/hf/engine.js';
import { createRun as createSessionRun } from '../experiments/exile/hf/runtime.js';
import { author, specification, source, time } from '../experiments/exile/hf/people-cast.js';
import { crew, refreshRoad } from '../experiments/exile/hf/people-roads.js';
import { before, begin } from '../experiments/exile/hf/people-session.js';
import { resolve } from '../experiments/exile/hf/people-world.js';
import { closeDue, endings } from '../experiments/exile/hf/people-care.js';
import { openValley, snapshot, reopen, fresh, learning } from '../experiments/exile/hf/host.js';
import { host, stateRevision } from '../experiments/exile/hf/roles.js';
import { studyLives } from './exile-kernel-lives.mjs';

function must(result){
  if(!result.ok)throw Error(JSON.stringify(result.error));
  return result.value;
}

test('The census reads each saved valley with the engine that owns its residents and six travellers.',()=>{
  const homes=[{lived:true},learning,fresh].map(options=>{
    const w=openValley({...options,seed:23047,difficulty:'road'});
    for(let i=1;i<=6;i++)addPlayer(w,'p'+i);
    return snapshot(w);
  });
  for(const image of [homes[2],homes[1],homes[0],homes[2]]){
    const w=reopen(image);
    const rows=studyLives(w,image);
    assert.deepEqual(['posts','workshops','civilians','road','travellers'].map(k=>rows[k].alive),[8,6,7,6,6]);
    assert(JSON.stringify(snapshot(w))===JSON.stringify(image),'A census must not change the saved state');
  }
});

test('A death in a future HF interval takes effect at its actual tick across a save.',()=>{
  const w=openValley({difficulty:'hearth'}),id='ivo';
  addPlayer(w,'p1');
  assert(protectTime(w,id,{from:100,until:180}));
  const image=snapshot(w),h=image.post.h,run=must(restoreRunCopy(image.post.copy));
  const at=time(w,6),through=time(w,125);
  const result=must(step(run,{until:through,inputs:[{
    id:'test-loss',source,at,kind:'lifecycle.received',
    payload:{type:'death',person:{kind:'actor',id},basis:{worldRevision:0,evidence:{kind:'evidence',id:'loss'}}},
  }]}));
  assert.equal(result.at,through);
  endings(h,result.events);
  assert.equal(h.endings[id],at);
  image.post.copy=exportRunCopy(run,{recent:true});
  h.at=h.until=through;
  h.heard=w.day;
  const loaded=reopen(image);
  while(loaded.tick<5)tick(loaded);
  assert.equal(host(loaded).deceased(id),false);
  assert(loaded.residents[id].holds.length);
  for(const live of [loaded,reopen(snapshot(loaded))]){
    tick(live);
    assert.equal(host(live).deceased(id),true);
    assert(!live.residents[id].holds);
    assert(!protectTime(live,id,{from:100,until:180}));
    assert.equal(host(live).deceased('tam'),false);
    const saved=snapshot(live),beforeStudy=JSON.stringify(saved);
    const stats=studyLives(live,saved);
    assert.equal(stats.posts.alive,7);
    assert.equal(stats.workshops.total,6);
    assert(!JSON.stringify(stats).includes(id));
    assert.equal(JSON.stringify(snapshot(live))===beforeStudy,true);
    assert(host(reopen(saved)).deceased(id));
  }
});

test('A prepaid order lost in transit returns only its protected fee and stops the lesson.',()=>{
  const w=openValley({difficulty:'hearth'}),p=addPlayer(w,'p1');
  const c=w.carriers[0],id=marker(c.trade),to=c.site==='mill'?'hill':'mill';
  const from=w.market[c.site],buyer=w.market[to],fee=5,spent=8,key='grain';
  from[key]=10;
  const balance=from.coin+buyer.coin+c.coin,ready=buyer.coin,purse=c.coin;
  const h=snapshot(w).post.h,row=h.posts[id],at=time(w);
  purchase(w,c,{units:2,key,fee,spent},to);
  c.trip={to,hire:{fee,price:spent}};
  p.trek={trade:c.trade};
  c.holds=[[40,125,'care']];
  row.active={id:'road',action:'road',activityId:'walk',start:at-100};
  h.endings={[id]:at};
  const prior=stateRevision(w);
  closeDue(w,h,at);
  closeDue(w,h,at+1);
  assert.equal(stateRevision(w),prior+1);
  assert.equal(c.coin,purse);
  assert.equal(buyer.coin,ready-spent);
  assert.equal(from.coin+buyer.coin+c.coin,balance);
  assert.equal(from[key],8);
  assert.deepEqual(row.lost,{key,count:2,buyer:to});
  assert(!c.count&&!c.trip&&!c.holds&&!p.trek&&!c.receipt);
  assert(validRoads(w,true));
  const reply=resolve(w,h,{id:'late',person:id,stage:'finish',activityId:'walk',boundaryAt:at+1});
  assert.equal(reply.disposition,'failed');
  assert.equal(reply.outcome.offerId,'road');
  assert(!row.unfinished);
  assert.equal(reply.outcome.actual.material,undefined);
});

test('A traveller dies mid-rest. HF accepts the closing receipt before and after a reload.',()=>{
  const w=createWorld({full:true,difficulty:'hearth',seed:461}),c=crew(w)[0],id=c.id;
  const run=must(createRun(specification(w.seed,[c],true)));
  const person=author(w.seed,c,false,true);
  Object.assign(person.state.body,{health:.0003,satiety:0,hydration:0});
  must(createPerson(run,person));
  const row={version:0,unavailable:true},h={live:true,crew:[id],posts:{[id]:row},revision:0};
  const at=time(w),offers=refreshRoad(w,h,id,at);
  assert.deepEqual(offers.offers.map(o=>o.actionId),['rest']);
  const until=at+offers.offers[0].durationMs;
  const next=(actor,request,state)=>must(step(actor,{until,inputs:[{
    id:'receipt:'+request.id,source,at:request.boundaryAt,kind:'action.resolved',payload:resolve(w,state,request),
  }]}));
  const first=must(step(run,{until,inputs:[{id:'rest',source,at,kind:'offers.received',payload:offers}]}));
  const [start]=first.boundary.requests;
  assert.equal(start.stage,'start');
  const end=next(run,start,h);
  const [finish]=end.boundary.requests;
  assert.equal(finish.stage,'finish');
  endings(h,end.events);
  assert(h.endings[id]<finish.boundaryAt);
  closeDue(w,h,finish.boundaryAt);
  assert(row.deceased&&!row.active);
  assert.equal(row.unfinished.id,start.offerId);
  const saved=JSON.parse(JSON.stringify({copy:exportRunCopy(run,{recent:true}),h,finish}));
  const result=next(run,finish,h);
  assert.equal(result.boundary.type,'until');
  assert(!row.unfinished);
  const reopened=must(restoreRunCopy(saved.copy));
  assert.deepEqual(next(reopened,saved.finish,saved.h),result);
  assert(!saved.h.posts[id].unfinished);
});

function critical(){
  const w=createWorld({full:true,difficulty:'hearth'}),traders=crew(w);
  const s=begin(w,{workshops:true,live:true});
  const id=traders[0].id;
  const run=must(createSessionRun(w,specification(w.seed,traders,true)));
  for(const c of [...CAST,...traders]){
    const a=author(w.seed,c,false,true);
    if(c.id===id)Object.assign(a.state.body,{satiety:.04,hydration:.08,health:.37});
    must(createPerson(run,a));
  }
  s.run=run;
  const p=addPlayer(w,'p1'),before=p.bag.grain;
  w.kitchens=emptyPantry();
  assert(leaveFood(w,p,'camp',{site:'camp',key:'grain',day:w.day,received:0}).ok);
  assert.equal(p.bag.grain,before-1);
  assert(validPantry(w,TRADE_SITES));
  return {s,w,id,read(){
    const [person]=must(inspect(run,{perspective:{kind:'host'},people:[id],select:['body']})).people;
    return person.parts[0].value.state;
  }};
}

test('A critical traveller receives a real pantry serving once. A rejected HF step leaves it intact.',()=>{
  const {s,w,id,read}=critical();
  const start=read();
  assert(start.satiety<.1&&start.hydration<.1);
  s.h.inbox={fault:{person:'no-such-resident',evidenceId:'fault',experience:{kind:'purpose',actions:[]}}};
  assert.throws(()=>before(s));
  assert.deepEqual(w.kitchens,{...emptyPantry(),stock:1,gifts:1});
  assert.deepEqual(read(),start);
  delete s.h.inbox;
  before(s);
  assert.equal(w.kitchens.stock,0);
  assert.equal(w.kitchens.served,1);
  assert.equal(id,marker(w.carriers[0].trade));
  assert.deepEqual(w.kitchens.last,{id,site:w.carriers[0].site,day:1});
  assert(validPantry(w,TRADE_SITES));
  assert(read().satiety>.6&&read().hydration>.5);
  before(s);
  assert.equal(w.kitchens.served,1);
});
