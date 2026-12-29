import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPlayer,command,tick,restore,connect} from '../experiments/exile/frontier/simulation.js';
import {carrierSpot,openRoads,moveCarriers,schedule,marker,roadGoal} from '../experiments/exile/frontier/wayfarers.js';
import {project} from '../experiments/exile/frontier/protocol.js';
import {GUILDS,TRADES} from '../experiments/exile/frontier/guilds.js';
import {GOODS,RECIPES,recipeQuote} from '../experiments/exile/frontier/progress.js';
import {distance,depth,blocked,PLACES} from '../experiments/exile/frontier/valley.js';
import {interactions} from '../experiments/exile/frontier/life.js';
import {HZ} from '../experiments/exile/frontier/mechanics.js';

test('skipping to dawn settles competing buyers in arrival order and spreads news at delivery time',()=>{
  for(const [seed,start] of [[3,0],[0,0],[4,0],[3,7]]){
    const {w}=setup(seed);
    // A useful observation is attached to the caravan, not to the next sunrise.
    w.residents.mara.grants.push('p1');
    w.tick=w.dayTime=start;
    const waited=structuredClone(w);
    while(waited.day===1)tick(waited);
    assert(command(w,'p1',{kind:'rest'}).ok);
    assert.equal(w.tick,waited.tick);
    const receipts=world=>world.carriers.map(c=>[c.trade,c.coin,c.earnings,c.receipt]);
    assert.deepEqual(receipts(w),receipts(waited),'earnings for seed '+seed);
    assert.deepEqual(w.market,waited.market);
    assert.deepEqual(w.residents,waited.residents);
    assert.deepEqual(w.inquest,waited.inquest);
  }
});

function total(w){
  return Object.fromEntries(Object.keys(GOODS).map(key=>[key,
    Object.values(w.market).reduce((n,m)=>n+m[key],0)+
    w.carriers.reduce((n,c)=>n+(key==='coin'?c.coin:c.key===key?c.count:0),0)+
    Object.values(w.players).reduce((n,p)=>n+p.bag[key],0)]));
}
function no(w,p,a){
  const before=JSON.stringify(w);
  assert.equal(command(w,p.id,a).ok,false);
  assert.equal(JSON.stringify(w),before);
}
function setup(seed=87201){
  const w=createWorld({seed,difficulty:'hearth'}),p=addPlayer(w,'p1'),c=w.carriers[0];
  return {w,p,c};
}
test('Road trade conserves all goods and crowns, including stale asks, an empty till and one-day reloads',()=>{
  const {w,p,c}=setup();
  const b=addPlayer(w,'p2');
  assert.equal(c.site,'camp');
  const at=carrierSpot(w,c);
  const {price}=schedule(w,c,p);
  const buy={kind:'road',id:c.trade,action:'buy',key:c.key,price,left:c.count,day:w.day};
  const before=total(w);
  no(w,p,buy);
  p.x=b.x=at.x;p.z=b.z=at.z;
  no(w,p,{...buy,price:0});no(w,p,{...buy,day:0});no(w,p,{...buy,key:'coin'});
  const prior=p.bag[c.key];
  assert(command(w,p.id,buy).ok);
  assert.equal(p.bag[c.key],prior+1);
  no(w,b,buy);
  assert.deepEqual(total(w),before);
  const balance=w.market[c.trip.to].coin;
  w.market[c.trip.to].coin=0;
  const initial=total(w),left=c.count;
  w.tick=w.dayTime=w.dayLength-HZ;
  moveCarriers(w);
  assert.ok(balance>0&&left>0);
  assert.equal(c.count,left);
  assert.equal(c.missed,1);
  assert.deepEqual(total(w),initial);
  const frozen=JSON.stringify(w);
  openRoads(w);moveCarriers(w);
  assert.equal(JSON.stringify(w),frozen);
  assert.equal(JSON.stringify(restore(frozen)),frozen);
});

test('A walk starts from the initial camp on foot. Only staying close and arriving together teaches a pattern',()=>{
  const {w,p,c}=setup();
  const other=addPlayer(w,'p2');
  const walk={kind:'road',id:c.trade,day:1,action:'learn'};
  const pattern=GUILDS[c.trade].pattern;
  const craft={kind:'craft',id:pattern};
  assert.match(recipeQuote(w,p,pattern).lock,/Walk/);
  no(w,p,craft);
  no(w,p,walk);
  const advance=(goal,also=false)=>{
    const follow=q=>{
      const r=distance(q,goal);
      return r<.9?{}:{x:(goal.x-q.x)/r,z:(goal.z-q.z)/r,sprint:r>5};
    };
    tick(w,{p1:follow(p),p2:also?follow(other):{}});
  };
  for(let n=0;n<4*HZ&&distance(p,carrierSpot(w,c))>2;n++)advance(carrierSpot(w,c),true);
  assert(interactions(w,p).some(a=>a.kind==='workshop'&&a.id===c.trade));
  for(const member of [p,other])assert(command(w,member.id,walk).ok);
  // Compact screens display only the title, instruction and distance.
  const departure=roadGoal(w,p,marker(c.trade));
  assert.ok(departure.title.includes('0 / '+p.trek.needed+' m'));
  assert.equal(departure.place,'Leaves in '+Math.ceil((c.trip.depart-w.tick)/HZ)+' s');
  assert(!project(w,other.id).players[p.id].trek);
  assert(!project(w,other.id).players[p.id].patterns);
  no(w,p,walk);
  const finish=c.trip.end,arrival=c.trip.to;
  const mid=Math.floor((c.trip.depart+finish)/2);
  for(;w.tick<=finish+HZ;){
    const goal=roadGoal(w,p,marker(c.trade));
    advance(goal.point);
    if(w.tick===mid){
      assert(p.trek?.walked>0);
      const live=roadGoal(w,p,marker(c.trade));
      assert.ok(live.title.includes(Math.floor(p.trek.walked)+' / '+p.trek.needed+' m'));
      assert.equal(live.place,'Stay within 12 m');
      assert.equal(roadGoal(w,other,marker(c.trade)).place,'Catch up');
      assert.deepEqual(restore(JSON.stringify(w)),w);
    }
  }
  assert.equal(p.trek,null);
  assert.equal(other.trek,null);
  assert.equal(c.site,arrival);
  assert.equal(other.patterns[c.trade],undefined);
  assert.equal(roadGoal(w,p,marker(c.trade)).place,'To '+schedule(w,c,p).who.name);
  const lesson=p.patterns[c.trade];
  assert(lesson?.meters>=18);
  assert.equal(lesson.site,c.site);
  no(w,p,walk);
  assert.equal(recipeQuote(w,p,pattern).lock,'');
  no(w,other,craft);
  p.bag.iron=1;
  assert(command(w,p.id,craft).ok);
  const piece=p.gear.at(-1);
  assert.equal(piece.type,pattern);
  assert.equal(piece.teacher,lesson.name);
  assert.equal(piece.maker,p.title);
  assert.equal(restore(JSON.stringify(w)).players.p1.gear.at(-1).teacher,lesson.name);
  piece.teacher=other.title;
  assert.throws(()=>restore(JSON.stringify(w)));
});

test('Signing, leaving, sleeping or losing a connection cannot complete a walk',()=>{
  const {w,p,c}=setup(),at=carrierSpot(w,c);
  p.x=at.x;p.z=at.z;
  const a={kind:'road',day:1,id:c.trade,action:'learn'},leave={...a,action:'leave'};
  assert(command(w,p.id,a).ok);
  no(w,p,{...leave,id:'tailor'});
  assert(command(w,p.id,leave).ok);
  no(w,p,leave);
  assert(command(w,p.id,a).ok);
  connect(w,p.id,false);
  const next=addPlayer(w,'p2');
  assert(command(w,next.id,{kind:'rest'}).ok);
  assert.equal(w.day,2);
  assert.equal(p.trek,null);
  assert.deepEqual(p.patterns,{});
  assert(JSON.stringify(restore(JSON.stringify(w)))===JSON.stringify(w));
});

test('road distances tolerate cross-engine rounding but timetable edits fail',()=>{
  const {w}=setup(3);
  const t=w.carriers.find(c=>c.trip).trip;
  const b=t.points.find(p=>p.at>2);
  b.at+=1e-12;
  t.meters-=1e-12;
  assert.deepEqual(restore(JSON.stringify(w)).carriers,w.carriers);
  for(const bad of [
    q=>{q.end+=HZ;},q=>{q.depart++;},q=>{q.points[1].at+=.00001;},
    q=>{q.meters+=.001;},q=>{q.points[0].at=null;},q=>{q.meters=String(q.meters);}
  ]){
    const copy=structuredClone(w);
    bad(copy.carriers.find(c=>c.trip).trip);
    assert.throws(()=>restore(JSON.stringify(copy)));
  }
});
test('Cargo and course are finite at every turn. A forged route, price or pattern is refused on load',()=>{
  for(const seed of [0,1,42,0xffffffff]){
    const {w}=setup(seed);
    assert.equal(new Set(w.carriers.map(c=>c.trade)).size,TRADES.length);
    for(const c of w.carriers){
      assert(RECIPES[GUILDS[c.trade].pattern].master===c.trade);
      if(!c.trip)continue;
      assert(distance(carrierSpot(w,c,c.trip.end),PLACES[c.trip.to])<=3);
      for(let t=c.trip.depart;t<=c.trip.end;t+=4){
        const {x,z}=carrierSpot(w,c,t);
        assert(depth(w,x,z)<=.84,c.trade+' entered deep water');
        assert(!blocked(w,x,z,.32),c.trade+' ran through an obstacle at '+x+', '+z);
      }
    }
    for(const mutate of [
      c=>{c.trip.points[0].x=2048;},c=>{c.trip.meters=3;},c=>{c.trip.end=c.trip.depart;},
      c=>{c.coin=-1;},c=>{c.count=10;},c=>{c.key='coin';},c=>{c.cost=-1;}
    ]){
      const copy=structuredClone(w);
      mutate(copy.carriers.find(c=>c.trip));
      assert.throws(()=>restore(JSON.stringify(copy)));
    }
    w.players.p1.patterns.smith={name:'Nobody',day:0,meters:0,site:'camp'};
    assert.throws(()=>restore(JSON.stringify(w)));
  }
});
