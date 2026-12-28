import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { CAST } from '../experiments/exile/frontier/story/people.js';
import { WORKERS, PATHS, distance, blocked, depth, geography } from '../experiments/exile/frontier/valley.js';
import { reachable, clearWalk, regrowAt } from '../experiments/exile/frontier/fieldwork.js';
import { HOUR, time } from '../experiments/exile/hf/people-cast.js';
import { locate } from '../experiments/exile/hf/people-posts.js';
import { morning, refresh, resolve } from '../experiments/exile/hf/people-world.js';
import { attach, checkpoint, prime } from '../experiments/exile/hf/kernel.js';

function valley(person='varric'){
  const w=createWorld({seed:1,difficulty:'hearth',full:true});
  addPlayer(w,'p1');
  const c=CAST.find(a=>a.id===person);
  const stall=w.market[c.site];
  Object.assign(stall,{grain:0,bread:0,fish:0,meal:0});
  return {w,c,stall};
}

// Here the host receives a specific request, so a blocked pickup can be
// tested independently of when a person chooses to go. The final test
// waits for the actual decision and plays it on the ordinary tick clock.
function request(person){
  const {w,c,stall}=valley(person);
  const h={live:true,revision:0,posts:Object.fromEntries(CAST.map(a=>[a.id,{version:0}]))};
  morning(w,h);
  const r=h.posts[c.id],home=WORKERS.find(s=>s.id===c.id);
  function start(action){
    refresh(w,h,c,time(w));
    const choice=r.recipes.find(x=>x.action===action);
    assert.ok(choice,'missing '+action+' for '+person);
    const a={stage:'start',person,offerRevision:r.version,offerId:choice.id,activityId:action,boundaryAt:time(w)};
    assert.equal(resolve(w,h,a).disposition,'accepted');
    return r.active.duration/HOUR;
  }
  function finish(){
    const a=r.active;
    const end=w.tick+Math.ceil(a.duration/(HOUR/250));
    const points=[];
    while(w.tick<end){
      w.tick++;w.dayTime++;
      locate({w,h});
      const p=w.postTraffic[person].point;
      assert.ok(!blocked(w,p.x,p.z,.4)&&depth(w,p.x,p.z)<=.35);
      if(points.length)assert.ok(distance(points.at(-1),p)<.1);
      points.push(p);
    }
    const result=resolve(w,h,{stage:'finish',person,activityId:a.activityId,boundaryAt:time(w)});
    locate({w,h});
    return {result,points};
  }
  return {w,stall,r,home,start,finish};
}

test('the mill walk goes round a building and pays for the longer path. Two direct fields keep the ordinary route',()=>{
  const mill=request('nell');
  assert.equal(mill.start('glean'),2);
  const {home,r,w}=mill,patch=geography(w.seed).nodes[r.field.keys[0]];
  const [a,b,c]=r.trip.line;
  assert.ok(!reachable(w,home,patch));
  assert.ok(PATHS.flat().some(p=>distance(p,b)<1e-6));
  assert.ok(clearWalk(w,a,b)&&clearWalk(w,b,c));
  const direct=distance(home,patch),detour=distance(a,b)+distance(b,c)+1;
  assert.equal(.5+.5*Math.ceil(direct/13),1.5);
  assert.equal(.5+.5*Math.ceil(detour/13),2);
  assert.ok(detour<=110&&detour-direct<=12);
  const mine=request('tam');
  assert.equal(mine.start('glean'),3);
  assert.deepEqual(mine.r.field.keys,[187,1344,645]);
  assert.equal(mine.r.trip.line.length,2);
});

test('Varric leaves the straight patch untouched. Two barley arrive only after he walks home',()=>{
  const {w,r,home,start,finish,stall}=request('varric');
  assert.equal(start('glean'),1.5);
  const [key]=r.field.keys;
  assert.equal(key,1346);
  const map=geography(w.seed);
  const direct=map.near(home.x,home.z,110).filter(n=>n.kind==='grain'&&n.key>=12&&distance(home,n)<=110&&reachable(w,home,n));
  assert.deepEqual(direct.map(n=>n.key),[530]);
  assert.deepEqual(r.field.turn,{x:86,z:-109});
  const outward=finish();
  assert.equal(outward.result.disposition,'completed');
  assert.equal(outward.result.outcome.actual.consumed.food,.76);
  assert.equal(w.regrow[key],regrowAt(w,'grain'));
  assert.equal(w.regrow[530],undefined);
  assert.equal(stall.grain,0);
  assert.deepEqual(r.cargo,{key:'grain',count:2});
  assert.equal(start('bring'),1.5);
  const back=finish();
  assert.equal(back.result.disposition,'completed');
  assert.equal(stall.grain,2);
  assert.equal(r.cargo,undefined);
  assert.match(w.postTraffic.varric.report,/brought 2 barley/);
  for(let i=0;i<back.points.length-1;i++)assert.ok(distance(back.points[i],outward.points.at(-2-i))<1e-6);
});

test('a player, another workshop or loss of the last spare can spoil the walk without creating food',()=>{
  for(const failure of ['player','workshop','spare']){
    const {w,r,start,finish,stall}=request('varric');
    start('glean');
    const [key,...rest]=r.field.keys;
    if(failure==='player')w.players.p1.work={key};
    if(failure==='workshop')w.carriers[0].trip={forage:{node:key}};
    if(failure==='spare')for(const n of rest)w.regrow[n]=w.dayLength;
    const result=finish().result;
    assert.equal(result.disposition,'failed');
    assert.equal(result.outcome.actual.consumed,undefined);
    assert.equal(r.missed,failure==='spare'?'last':'taken');
    assert.equal(r.cargo,undefined);
    assert.equal(w.regrow[key],undefined);
    assert.equal(start('bring'),1.5);
    finish();
    assert.equal(stall.grain,0);
    assert.equal(w.tick,750);
  }
});

test('the live Keep actor can choose the bend. Mid-trip reload preserves the decision and the receipt',()=>{
  const {w}=valley();
  w.market.keep.iron=0;w.market.mine.iron=5;
  attach(w);prime(w);
  let copy;
  for(let i=0;i<3600&&!w.market.keep.grain;i++){
    tick(w);
    const state=w.postTraffic.varric;
    if(copy){
      tick(copy);
      assert.deepEqual(copy.postTraffic.varric,state);
      assert.deepEqual(copy.market.keep,w.market.keep);
    }
    if(!copy&&state.action==='glean'&&distance(state.point,{x:86,z:-109})<.2){
      copy=restore(JSON.stringify(w));
      attach(copy,checkpoint(w));
    }
  }
  assert.ok(copy);
  assert.equal(w.market.keep.grain,2);
  assert.ok(w.regrow[1346]>w.tick&&!w.regrow[530]);
  assert.match(w.postTraffic.varric.report,/brought 2 barley/);
  assert.ok(JSON.stringify(checkpoint(copy))===JSON.stringify(checkpoint(w)),'the private clocks diverged');
});
