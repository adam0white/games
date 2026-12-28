import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { lotQuote, residentSpot, response, stepPosts } from '../experiments/exile/frontier/economy.js';
import { protectTime, hourTicks, pulse, shift } from '../experiments/exile/frontier/workdays.js';
import { blocked, depth, distance, geography } from '../experiments/exile/frontier/valley.js';
import { trialQuote } from '../experiments/exile/frontier/challenges.js';
import { regrowAt } from '../experiments/exile/frontier/fieldwork.js';
import { openFields } from '../experiments/exile/frontier/village-fields.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { clinicRace } from './bench-exile-years.mjs';

function fresh(day=1){
  const w=createWorld({seed:87201,difficulty:'hearth'});
  addPlayer(w,'p1');
  while(w.day<day)assert(command(w,'p1',{kind:'rest'}).ok);
  return w;
}
function reload(w){
  const raw=JSON.stringify(w),copy=restore(raw);
  assert.equal(JSON.stringify(copy),raw);
  return copy;
}
function refuse(w,mutation){
  const copy=structuredClone(w);
  mutation(copy);
  assert.throws(()=>restore(JSON.stringify(copy)));
}
function until(w,at){
  assert(at>=w.tick);
  while(w.tick<at)tick(w);
}
function atDawn(w){
  const sleeping=reload(w);
  assert(command(sleeping,'p1',{kind:'rest'}).ok);
  until(w,w.day*w.dayLength);
  for(const key of ['market','consumption','residents','carriers','regrow'])assert.deepEqual(w[key],sleeping[key],key);
  return reload(w);
}
function ask(w){
  return command(w,'p1',{kind:'help',npc:'mara',method:'ask'});
}

test('Adjacent personal commitments delay a handover. The other seat sees when to ask, never why.',()=>{
  const w=fresh(),p=w.players.p1,link=downlink(p.id),read=receiver();
  addPlayer(w,'p2');
  read(link.state(w));
  assert(protectTime(w,'mara',{from:150,until:225,priority:'care'}));
  assert(protectTime(w,'mara',{from:0,until:150}));
  const raw=JSON.stringify(w);
  for(const reservation of [{from:0,until:150},{from:140,until:190},{from:500,until:500},
    {from:1000,until:50000},{from:500,until:800,priority:'unknown'}]){
    assert.equal(protectTime(w,'mara',reservation),false);
  }
  assert.equal(protectTime(w,'p2',{from:0,until:10}),false);
  assert.equal(command(w,p.id,{kind:'protectTime',id:'mara',from:0,until:20}).ok,false);
  assert.equal(JSON.stringify(w),raw);
  const peer=read(link.state(w)),r=peer.residents.mara;
  assert.equal(r.holds,undefined);
  assert.equal(r.callAgain,225);
  assert.equal(response(peer,peer.players.p1,'mara').retryAt,225);
  assert.deepEqual(trialQuote(peer,peer.players.p1,'ferry'),trialQuote(w,p,'ferry'));
  const life=structuredClone(w.residents.mara.life);
  for(let i=0;i<3;i++){
    const result=ask(w);
    assert(result.ok);assert.match(result.message,/08:54/);
  }
  assert.deepEqual(w.residents.mara.life,life);
  assert.deepEqual(w.residents.mara.pressed,[]);
  const stock=w.market.camp.wood;
  until(w,225);
  assert.equal(response(w,p,'mara').retryAt,0);
  assert.equal(w.market.camp.wood,stock);
  assert.equal(read(link.state(w)).residents.mara.callAgain,undefined);
  reload(w);
  for(const bad of [
    r=>r.holds.push([175,300,'care']),r=>r.holds[0][0]=-1,r=>r.holds[0][2]='task',
    r=>r.restUntil=false,r=>r.restUntil=null,r=>r.restUntil=226,r=>r.finish=0,
    r=>r.callAgain=900,r=>r.cannotFerry=true
  ])refuse(w,b=>bad(b.residents.mara));
});

function morning(){
  const w=fresh(),from=w.dayLength;
  w.market.camp.wood=0;w.market.camp.grain=28;
  assert(protectTime(w,'mara',{from,until:from+hourTicks}));
  assert(command(w,'p1',{kind:'rest'}).ok);
  assert.deepEqual([w.residents.mara.task,w.residents.mara.restUntil,w.residents.mara.contribution],['rest',from+hourTicks,0]);
  return w;
}
test('A later duty takes three hours. A new hold or a lost input changes the result even after reload.',()=>{
  const w=morning(),r=w.residents.mara;
  const start=r.restUntil;
  assert(protectTime(w,'mara',{from:start,until:start+hourTicks,priority:'care'}));
  until(w,start);
  assert.equal(r.restUntil,start+hourTicks);
  until(w,r.restUntil);
  assert.equal(r.finish,w.tick+shift);
  assert.equal(r.contribution,0);
  assert.equal(protectTime(w,'mara',{from:w.tick+1,until:r.finish}),false);
  assert.match(response(w,w.players.p1,'mara').word,/13:00/);
  refuse(w,b=>b.residents.mara.finish++);
  refuse(w,b=>b.residents.mara.contribution=2);
  until(w,r.finish-1);
  w.market.camp.grain=1;
  const sold=reload(w),p=sold.players.p1;
  const order=lotQuote(sold,p,'camp','grain','buy',1);
  assert(order&&command(sold,p.id,order).ok);
  const before=w.market.camp.wood;
  tick(sold);tick(w);
  for(const [world,n] of [[w,2],[sold,0]]){
    const a=world.residents.mara;
    assert.deepEqual(a.deferred,{day:2,units:n});
    assert.deepEqual([a.finish,a.contribution,world.market.camp.wood,world.market.camp.grain],[undefined,n,before+n,0]);
    const copy=reload(world),raw=JSON.stringify(copy);
    stepPosts(copy);
    assert.equal(JSON.stringify(copy),raw);
    atDawn(world);
  }
  const rest=morning();
  assert.equal(atDawn(rest).residents.mara.deferred.units,2);
});

test('A needed donation can restart one missed shift. It cannot skip the shift or duplicate tomorrow’s grant.',()=>{
  const w=fresh(2),p=w.players.p1,r=w.residents.mara,m=w.market.camp;
  Object.assign(r,{task:'seek',contribution:0,pickup:null});
  m.grain=0;m.wood=0;
  const give={kind:'help',npc:'mara',method:'help'};
  const before=p.bag.grain;
  assert(command(w,p.id,give).ok);
  assert(!command(w,p.id,give).ok);
  assert.deepEqual([p.bag.grain,m.grain,m.wood,r.restUntil],[before-1,1,0,w.tick+pulse]);
  until(w,r.restUntil);
  assert.equal(r.finish,w.tick+shift);
  until(w,r.finish);
  assert.deepEqual([m.grain,m.wood,r.contribution],[0,2,2]);
  reload(w);
});

test('A travelling workshop cannot be booked over an announced journey. Its practice stays private and bounded.',()=>{
  const w=fresh(6),c=w.carriers.find(a=>a.trade==='sailor');
  const name='carrier-sailor',next=w.day*w.dayLength;
  assert.equal(c.roadDays.length,3);
  assert.equal(protectTime(w,name,{from:c.trip.depart,until:c.trip.end}),false);
  assert(protectTime(w,name,{from:next,until:next+w.dayLength}));
  const link=downlink('p1'),publicTrip=link.state(w).world.carriers.find(a=>a.trade==='sailor');
  assert.equal(publicTrip.holds,undefined);assert.equal(publicTrip.roadDays,undefined);
  for(const change of [
    a=>a.roadDays.push(a.roadDays[0]),a=>a.roadDays[0][1]=7,a=>a.roadDays[0][2]=-1,
    a=>a.roadDays[1][0]=a.roadDays[0][0],a=>a.roadDays[2][3]=0,
    a=>a.roadDays[2][4]=7000,a=>a.roadDays[2][5]=20,a=>a.roadDays[2][0]--,
    a=>a.holds[0][0]=a.trip.depart
  ])refuse(w,b=>change(b.carriers.find(a=>a.trade==='sailor')));
  const nextDay=atDawn(w),stayed=nextDay.carriers.find(a=>a.trade==='sailor');
  assert.equal(stayed.trip,null);
  assert.equal(stayed.receipt.day,6);
  const prior=structuredClone(stayed.roadDays);
  assert(command(nextDay,'p1',{kind:'rest'}).ok);
  assert.deepEqual(stayed.roadDays,prior);
  assert(stayed.trip);
  reload(nextDay);
});

test('If the healer and a player head for the same barley, the first harvest can change tomorrow’s breakfast.',()=>{
  const {person,results}=clinicRace();
  assert.equal(person,'ren');
  assert.deepEqual(results.map(r=>[r.playerGained,r.ate,r.receipt.stored,r.breakfast,r.stock,r.sameDawn]),[
    [0,1,2,'grain',1,true],[3,0,0,null,0,true]
  ]);
});

test('Ren walks to a shared stand and eats one. Only his return adds barley. A reload pays no crowns.',()=>{
  const w=fresh(22),r=w.residents.ren,f=r.field,m=w.market.marsh;
  const n=geography(w.seed).nodes[f.node];
  assert.equal(f.node,546);
  assert.equal(protectTime(w,'ren',{from:f.depart,until:f.end}),false);
  assert.equal(w.consumption.marsh.food,null);
  for(const change of [
    a=>a.node=7,a=>a.depart++,a=>a.finish-=pulse,a=>a.end++,a=>a.stored=2,a=>a.found=3
  ])refuse(w,b=>change(b.residents.ren.field));
  until(w,f.depart);
  while(w.tick<f.finish){
    const spot=residentSpot(w,'ren');
    assert(!blocked(w,spot.x,spot.z,.4)&&depth(w,spot.x,spot.z)<=.35);
    if(w.tick>=f.at)assert(spot.gathering&&spot.speed===0&&distance(spot,n)<=1.000001);
    else assert(spot.speed>0);
    tick(w);
  }
  assert.equal(w.regrow[f.node],regrowAt(w,'grain'));
  assert.equal(residentSpot(w,'ren').freight,'grain');
  assert.equal(f.found,3);assert.equal(m.grain,0);
  refuse(w,b=>b.regrow[f.node]--);
  refuse(w,b=>b.residents.ren.field.found--);
  const copy=reload(w);
  until(copy,f.end-1);
  const coin=copy.market.marsh.coin;
  tick(copy);
  const trip=copy.residents.ren;
  assert.equal(trip.field,undefined);
  assert.deepEqual(trip.harvest,{day:22,node:f.node,stored:2});
  assert.deepEqual([copy.market.marsh.coin,copy.market.marsh.grain],[coin,2]);
  assert.match(response(copy,copy.players.p1,'ren').word,/brought 2 barley/);
  stepPosts(copy);
  assert.equal(copy.market.marsh.grain,2);
  refuse(copy,b=>b.residents.ren.harvest.stored++);
  assert.equal(atDawn(copy).consumption.marsh.food,'grain');
});

test('A stocked kitchen cancels before departure. The last stand or an active harvest prevents pickup.',()=>{
  const w=fresh(22),f=w.residents.ren.field;
  const n=geography(w.seed).nodes[f.node];
  const stocked=reload(w);
  stocked.market.marsh.grain++;
  until(stocked,f.depart);
  assert.equal(stocked.residents.ren.field,undefined);
  assert.equal(stocked.regrow[f.node],undefined);
  for(const rule of ['last','taken']){
    const a=reload(w);
    until(a,f.finish-1);
    if(rule==='last'){
      for(const node of geography(a.seed).nodes)if(node.kind==='grain'&&node.key!==f.node)a.regrow[node.key]=a.tick+1000;
    }else{
      const p=a.players.p1;
      p.x=n.x;p.z=n.z;
      assert(command(a,p.id,{kind:'gather',key:f.node}).ok);
    }
    tick(a);
    assert.equal(a.residents.ren.field.reason,rule);
    assert.equal(a.regrow[f.node],undefined);
    until(a,f.end);
    assert.deepEqual(a.residents.ren.harvest,{day:22,node:f.node,stored:0,reason:rule});
    assert.equal(a.market.marsh.grain,0);
    reload(a);
  }
  for(const node of geography(w.seed).nodes)if(node.kind==='grain')w.regrow[node.key]=w.tick+300;
  delete w.residents.ren.field;
  openFields(w);
  assert.equal(w.residents.ren.field,undefined);
});
