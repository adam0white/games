import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, tick, command, restore } from '../experiments/exile/frontier/simulation.js';
import { attach, checkpoint, prime } from '../experiments/exile/hf/kernel.js';
import { openValley, forSeat, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { ensemble } from '../experiments/exile/hf/ensemble.js';
import { books, resolve } from '../experiments/exile/hf/ensemble-work.js';
import { DAY, HOUR, townsfolk } from '../experiments/exile/hf/ensemble-cast.js';
import { inspect } from '../experiments/exile/hf/engine.js';
import { onDuty, watch } from '../experiments/exile/frontier/attendance.js';
import { caravanAt, freightQuote, lotQuote, response } from '../experiments/exile/frontier/economy.js';
import { localErrand } from '../experiments/exile/frontier/market-traffic.js';
import { portLedger } from '../experiments/exile/frontier/coast.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { PLACES, stationPoint } from '../experiments/exile/frontier/valley.js';
import { plan } from '../experiments/exile/frontier/interior.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { byWorker, interactions, nearby } from '../experiments/exile/frontier/life.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';

test('after an early waking Lev can return to bed without starting a second full night',()=>{
  const w=createWorld({seed:1,difficulty:'road',full:true});
  const actors=new Map(townsfolk(w).map(c=>[c.id,c]));
  const row={version:0,meals:1,active:null},h={revision:0,rows:{lev:row}};
  const offer=time=>{
    books(w,actors.get('lev'),row,DAY+time);
    return row.recipes.find(a=>a.action==='sleep');
  };
  const receipt=(stage,a,time,frame=h)=>resolve(w,actors,frame,{person:'lev',id:stage,stage,activityId:'back',
    offerRevision:row.version,offerId:a.id,boundaryAt:DAY+time});
  assert.equal(offer(3*HOUR),undefined);
  row.longNight=true;
  const night=offer(3*HOUR-1);
  assert.equal(night.duration,8.5*HOUR);
  assert.equal(receipt('start',night,3*HOUR).disposition,'rejected');
  const short=offer(3*HOUR);
  assert.equal(short.duration,90*60000);
  assert.equal(receipt('start',short,6*HOUR,structuredClone(h)).disposition,'rejected');
  assert.equal(row.active,null);
  const begin=6*HOUR-1,end=begin+short.duration;
  assert.equal(receipt('start',short,begin).disposition,'accepted');
  assert.equal(offer(7*HOUR).duration,short.duration);
  assert.equal(receipt('finish',short,end).disposition,'completed');
  assert.equal(offer(end),undefined);
  assert.equal(row.meals,1);
  assert.ok(row.recipes.some(a=>a.action==='rest'));
});

const publicRoles=['dena','lev','maud','soren','ferrin','sedge','drover'];
function start(w,saved){
  const extra=ensemble(w,saved?.extra);
  attach(w,saved?.people,{onCommit:extra.commit});
  return {w,extra};
}
function fresh(difficulty='hearth',seats=2){
  const w=createWorld({full:true,seed:1,difficulty});
  for(let i=1;i<=seats;i++)addPlayer(w,'p'+i);
  return start(w);
}
function pause({w,extra}){
  return JSON.stringify({world:JSON.stringify(w),people:checkpoint(w),extra:extra.checkpoint()});
}
function resume(raw){
  const saved=JSON.parse(raw);
  return start(restore(saved.world),saved);
}
function until(w,target){
  assert(target>=w.tick);
  while(w.tick<target)tick(w);
}
const visible=({w,extra},id='p1')=>({...project(w,id),ensemble:extra.activity(w)});
const place=(p,{x,z})=>Object.assign(p,{x,z});
function yes(w,p,a){
  const result=command(w,p.id,a);
  assert.equal(result.ok,true,a.kind+' · '+result.message);
  return result;
}
function no(w,p,a){
  const before=JSON.stringify(w);
  const result=command(w,p.id,a);
  assert.equal(result.ok,false,a.kind);
  assert.equal(JSON.stringify(w),before,'rejection changed the world');
  return result;
}
function bodyOf(extra,id){
  let answer;
  extra.checkpoint((run,generation)=>{
    const q=inspect(run,{perspective:{kind:'host'},people:[id],select:['body']});
    if(q.ok&&q.value.people.length)answer=q.value.people[0].parts[0].value.state;
    return generation;
  });
  assert.ok(answer,'Missing HF body for '+id);
  return answer;
}
function html(t){
  const original=globalThis.document;
  const host={dataset:{},querySelectorAll:()=>[],querySelector:key=>key==='.scroll'?{scrollTop:0}:null};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  return (w,id,panel)=>{
    renderPanel({w,p:w.players[id],panel,room:{code:''}},true);
    return host.innerHTML;
  };
}

test('Ivo can talk while collecting actual timber in another village. His stall stays at Bell Ferry.',t=>{
  const render=html(t);
  const w=openValley({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1');
  w.market.crossing.wood=0;
  w.market.camp.wood=7;
  place(p,{x:-34,z:23});
  prime(w);
  function lastWords(world,action){
    const v=forSeat(world,p.id),me=v.players[p.id],row=v.postTraffic.ivo;
    assert.equal(row.action,action);
    assert.equal(row.point.site,'camp');
    assert(byWorker(v,me,'ivo'));assert(!nearby(v,me,'ivo'));
    const talk=interactions(v,me).filter(q=>q.npc==='ivo');
    assert.equal(talk.length,1);
    assert.equal(talk[0].kind,'talk');
    const words=render(v,p.id,{page:'talk',npc:'ivo',topic:'assistance'});
    assert.doesNotMatch(words,/Hand over goods|Read offer|data-do="act"/);
    assert.match(words,/Meet at Bell Ferry/);
    no(world,me,{kind:'help',npc:'ivo',method:'help'});
    return words;
  }
  until(w,235);
  assert.match(lastWords(w,'seek'),/The landing needs timber\. I’m on my way to see what the other stall can spare\./);
  const before=w.market.camp.wood;
  const bought=reopen(snapshot(w)),buyer=bought.players[p.id];
  const quote=lotQuote(bought,buyer,'camp','wood','buy',1);
  assert.equal(quote.price,6);
  yes(bought,buyer,quote);
  until(w,251);
  until(bought,251);
  assert.equal(w.market.camp.wood,before-1);
  assert.equal(bought.market.camp.wood,before-1);
  assert.equal(buyer.bag.wood,p.bag.wood+1);
  assert.equal(w.market.crossing.wood,0);
  assert.match(lastWords(w,'bring'),/I’ve got the timber/);
  assert.match(lastWords(bought,'bring'),/Nothing to carry back/);
  until(w,505);
  until(bought,505);
  assert.equal(w.market.crossing.wood,1);
  assert.equal(bought.market.crossing.wood,0);
  const delivered=forSeat(w,p.id),missed=forSeat(bought,p.id);
  assert(!delivered.postTraffic.ivo.point);
  assert.equal(delivered.postTraffic.ivo.supplied,'camp');
  assert.equal(missed.postTraffic.ivo.supplied,undefined);
  assert.match(localErrand(delivered,p,'crossing').text,/Ivo brought 1 timber from Greywood Camp/);
  assert.match(response(delivered,p,'ivo').word,/I brought 1 timber back from Greywood Camp/);
  assert.match(localErrand(missed,buyer,'crossing').text,/spare goods had gone/);
  assert.match(response(missed,buyer,'ivo').word,/spare goods had gone/);
});

test('Each additional human has a body. Only observable fields reach the scene.',()=>{
  const {w,extra}=fresh('road',1);
  const names=[...publicRoles,...w.enemies.filter(e=>e.kind!=='wolf').map(e=>e.id)];
  assert.equal(names.length,13);
  const rows=extra.activity(w);
  assert.deepEqual(Object.keys(rows).sort(),names.sort());
  for(const id of names){
    assert(Number.isFinite(bodyOf(extra,id).hydration),id);
    assert(Object.keys(rows[id]).every(k=>['status','action','site','task','ready','finished','until','missed'].includes(k)));
  }
  rows.soren.ready=true;
  assert.equal(onDuty(w,'soren').ready,undefined);
  assert.equal(w.ensemble,undefined);
  assert(!JSON.stringify(w).includes('sleepPressure'));
  assert.throws(()=>ensemble(w));
  assert.throws(()=>ensemble(createWorld()));
  const current=extra.checkpoint();
  delete current.civilians.h.rows.ferrin;
  assert.throws(()=>ensemble(structuredClone(w),current));
  assert.ok(extra.checkpoint().civilians.h.rows.ferrin);
  const tags=()=>extra.checkpoint((run,g)=>g);
  const initial=tags();
  tick(w);
  assert.equal(tags().civilians.copy,initial.civilians.copy);
  until(w,6);
  const later=tags();
  assert(later.civilians.copy>initial.civilians.copy);
  assert.equal(later.road.copy,initial.road.copy);
  extra.commit(w,w.tick);
  assert.deepEqual(tags(),later);
  const raw=pause({w,extra}),saved=JSON.parse(raw);
  const b=resume(raw);
  assert.deepEqual(b.extra.activity(b.w),extra.activity(w));
  for(const change of [
    x=>x.seed++,x=>x.tick++,x=>x.road=null,x=>x.road.h.at++,x=>x.civilians.h.rows.ghost={},
  ]){
    const trial=structuredClone(saved.extra);
    change(trial);
    assert.throws(()=>ensemble(restore(saved.world),trial));
  }
  assert.throws(()=>ensemble(restore(saved.world)));
});

test('Two people can offer the same barley. Only one can use the last surplus, and a player can buy it first.',()=>{
  const s=fresh(),{w,extra}=s;
  Object.assign(w.market.hill,{bread:0,grain:8,wool:10,rope:0});
  until(w,12);
  const {dena,lev}=extra.activity(w);
  assert.equal(dena.status,'Twisting rope');
  assert.equal(lev.status,'Baking flatbread');
  assert.equal(dena.until,lev.until);
  until(w,dena.until-1);
  const tally=w=>['grain','wool','bread','rope'].map(k=>w.market.hill[k]);
  assert.deepEqual(tally(w),[8,10,0,0]);
  const saved=pause(s),other=resume(saved),bought=resume(saved);
  tick(w);tick(other.w);
  assert.deepEqual(tally(w),tally(other.w));
  assert.deepEqual(extra.activity(w),other.extra.activity(other.w));
  const finished=extra.activity(w).dena.finished;
  assert.notEqual(finished,extra.activity(w).lev.finished);
  assert.deepEqual(tally(w),finished?[6,9,0,3]:[6,10,2,0]);
  const p=bought.w.players.p1;
  place(p,PLACES.hill);
  const offer=lotQuote(bought.w,p,'hill','grain','buy',1);
  assert(offer);yes(bought.w,p,offer);
  tick(bought.w);
  assert.deepEqual(tally(bought.w),[7,10,0,0]);
  for(const id of ['dena','lev'])assert(!onDuty(bought.w,id).finished);
});

test('One checked wagon and two prepared berths. Fees survive reload and stale quotes cannot spend twice.',t=>{
  const s=fresh(),{w,extra}=s,render=html(t);
  const {p1:a,p2:b}=w.players;
  until(w,10);
  assert.equal(onDuty(w,'drover').task,'lash');
  const check=onDuty(w,'drover').until;
  place(a,caravanAt(w));a.bag[w.caravan.key]++;
  const base=freightQuote(w,a);
  until(w,check);
  for(const p of [a,b]){place(p,caravanAt(w));p.bag[w.caravan.key]++;}
  const next=freightQuote(w,a);
  assert.equal(next.price,base.price+1);
  no(w,a,{kind:'freight',...base});
  const destination=w.market[w.caravan.route.at(-1)],before=destination.coin;
  yes(w,a,{kind:'freight',...next});
  assert.equal(destination.coin,before-next.price);
  assert.equal(onDuty(w,'drover').status,'Extra crown reserved');
  no(w,b,{kind:'freight',...next});
  assert.equal(freightQuote(w,b).price,base.price);
  const peer=visible(s,'p2');
  assert.deepEqual(peer.caravan.consignments,[]);
  assert.equal(freightQuote(peer,peer.players.p2).price,base.price);
  const from=Object.keys(ISLANDS).find(id=>portLedger(w,a,id).run.to==='roads');
  for(const p of [a,b]){
    place(p,ISLANDS[from].dock);p.coasts.push(from);p.stats.landings++;
    yes(w,p,{kind:'quaytrade',id:from,method:'load',day:1,to:'roads'});
    place(p,ISLANDS.roads.dock);p.coasts.push('roads');p.stats.landings++;
  }
  const due=onDuty(w,'maud').until;
  until(w,due-1);
  assert.equal(portLedger(w,a,'roads').berth,0);
  const old=panelStateKey(w,a,'quay');
  tick(w);
  assert.notEqual(panelStateKey(w,a,'quay'),old);
  assert.equal(onDuty(w,'soren').ready,true);
  const price=portLedger(w,a,'roads').payout;
  const bill={kind:'quaytrade',id:'roads',method:'deliver',from,day:1,price};
  assert.equal(price,a.cargo.fee+1);
  assert.match(render(visible(s),'p1',{page:'quay'}),/1 for the prepared berth/);
  const saved=pause(s);
  const once=resume(saved),p=once.w.players.p1,q=once.w.players.p2;
  const coins=once.w.ports.roads.coin,bag=p.bag.coin;
  yes(once.w,p,bill);
  assert.equal(p.bag.coin,bag+price);
  assert.equal(once.w.ports.roads.coin,coins-1);
  assert.equal(onDuty(once.w,'maud').status,'Extra crown paid');
  assert.doesNotMatch(render(visible(once,'p2'),'p2',{page:'quay'}),/prepared berth/);
  no(once.w,p,bill);no(once.w,q,bill);
  yes(once.w,q,{...bill,price:price-1});
  assert.equal(once.w.ports.roads.coin,coins-1);
  assert.equal(once.extra.checkpoint().civilians.h.rows.maud.credit,'paid');
  const c=extra.checkpoint((run,g)=>g).civilians.copy;
  w.ports.roads.coin=0;
  no(w,a,bill);
  assert.equal(portLedger(w,a,'roads').payout,price-1);
  w.ports.roads.coin=1;
  a.skills.push('caravan');
  assert.equal(portLedger(w,a,'roads').berth,0);
  yes(w,a,bill);
  assert.equal(w.ports.roads.coin,0);
  assert.equal(extra.checkpoint((run,g)=>g).civilians.copy,c);
});

test('A rescue ends the visible call at once. Sharing bread and dressing the wound give different receipts.',()=>{
  const s=fresh(),{w,extra}=s;
  until(w,10);
  for(const [site,id,p,method] of [['mine','ferrin',w.players.p1,'salve'],['ruins','sedge',w.players.p2,'bread']]){
    const q=plan(w.seed,site).stations.find(q=>q.kind==='worker');
    place(p,stationPoint(site,q));p.bag[method]=1;
    assert.equal(onDuty(w,id).task,'signal');
    const act={kind:'station',id:q.id,method};
    yes(w,p,act);
    assert.equal(p.bag[method],0);
    assert.equal(w.halls[site].rescued,true);
    assert.notEqual(onDuty(w,id).task,'signal');
    no(w,p,act);
  }
  until(w,175);
  const copy=resume(pause(s));
  for(const host of [extra,copy.extra]){
    const ferrin=bodyOf(host,'ferrin'),sedge=bodyOf(host,'sedge');
    assert(ferrin.injuries.find(i=>i.id==='refuge').tendedAt>0);
    assert.equal(sedge.injuries.find(i=>i.id==='refuge').tendedAt,undefined);
    assert(sedge.satiety>ferrin.satiety);
  }
});

test('A posted guard pauses under sustained exertion, resumes more slowly, and keeps a committed attack.',()=>{
  const s=fresh('road',1),{w,extra}=s,p=w.players.p1,e=w.enemies.find(e=>e.kind==='raider');
  place(p,e.home);
  // Keep the test target in reach. The guard still has to wind up, check
  // contact, complete the stroke and recover as in a normal encounter.
  p.protectedUntil=10000;
  const intervals=[];
  let pauseStart,turned,held;
  for(let i=0;i<810;i++){
    const promised=e.attack?.at;
    tick(w);
    if(promised>w.tick)assert.equal(e.attack?.at,promised);
    if(e.attack&&e.since===w.tick)intervals.push(e.cooldown-e.until);
    if(watch(w,e)?.pause&&!e.attack&&w.tick>=e.until){
      pauseStart??=w.tick;
      if(!e.target&&w.tick>e.cooldown){
        held=true;
        assert.equal(onDuty(w,e.id).action,'sit');
      }
    }
    if(pauseStart&&e.attack&&e.since>pauseStart){turned=w.tick;break;}
  }
  assert(held&&turned>pauseStart);
  assert(intervals.at(-1)>intervals[0]);
  assert(watch(w,e).pace<1);
  assert(bodyOf(extra,e.id).exertion>.3);
  const wolf=w.enemies.find(q=>q.kind==='wolf');
  assert.equal(watch(w,wolf),undefined);
  const b=resume(pause(s));
  assert.deepEqual(b.extra.activity(b.w),extra.activity(w));
  for(let i=0;i<110;i++){tick(w);tick(b.w);}
  assert.deepEqual(b.w.enemies,w.enemies);
  assert.deepEqual(b.extra.activity(b.w),extra.activity(w));
});

test('A six-seat Iron raid retains fallen bodies until regroup, replaces each wave, and retires all at the end.',()=>{
  let s=fresh('iron',6);
  for(const p of Object.values(s.w.players)){
    p.protectedUntil=9999;
    yes(s.w,p,{kind:'trial',id:'raid'});
  }
  const retired=new Set();
  for(const [n,count] of [7,8,9].entries()){
    const {w,extra}=s;
    until(w,w.trial.next+1);
    const wave=w.enemies.filter(e=>e.raid&&e.health>0);
    const live=wave.filter(e=>e.kind!=='wolf').map(e=>e.id);
    assert.equal(live.length,count);
    const read=()=>extra.checkpoint((run,g)=>g).raid.h.rows;
    assert.deepEqual(Object.keys(read()),live);
    for(const id of retired)assert(!Object.hasOwn(read(),id));
    for(const id of live){
      assert.equal(onDuty(w,id).site,'camp');retired.add(id);
    }
    // End each wave at a controlled boundary, including a restore during
    // the first pause. The challenge itself decides when to muster again.
    for(const e of wave)e.health=0;
    tick(w);
    if(n===0){
      s=resume(pause(s));
      assert.deepEqual(Object.keys(s.extra.checkpoint().raid.h.rows),live);
      for(const id of live)assert(!s.extra.activity(s.w)[id]);
    }
  }
  assert.equal(s.w.trial,null);
  assert.equal(s.extra.checkpoint().raid,null);
  assert.equal(retired.size,24);
  assert.equal(Object.keys(s.extra.activity(s.w)).length,13);
});
