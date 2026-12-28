import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { emptyPantry, validPantry } from '../experiments/exile/frontier/road-kitchens.js';
import { stateRevision } from '../experiments/exile/hf/roles.js';
import { ensemble } from '../experiments/exile/hf/ensemble.js';
import { at, author, due, specification, townsfolk, watchers } from '../experiments/exile/hf/ensemble-cast.js';
import { createRun, createPerson, inspect, step, exportRunCopy } from '../experiments/exile/hf/engine.js';
import { onDuty, watch } from '../experiments/exile/frontier/attendance.js';
import { combatStep, spawnFoe } from '../experiments/exile/frontier/combat.js';
import { perform } from '../experiments/exile/frontier/mechanics.js';
import { stepTrials } from '../experiments/exile/frontier/challenges.js';
import { danger, interactions } from '../experiments/exile/frontier/life.js';
import { unavailable, gone } from '../experiments/exile/frontier/absence.js';
import { seaVisit } from '../experiments/exile/frontier/story/straits.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { atStation } from '../experiments/exile/frontier/navigation.js';
import { caravanAt, freightQuote, residentSpot } from '../experiments/exile/frontier/economy.js';
import { deliveryReport, wagonReport } from '../experiments/exile/frontier/market-traffic.js';
import { openValley, snapshot, reopen, forSeat } from '../experiments/exile/hf/host.js';

const read=result=>{
  assert(result.ok,JSON.stringify(result.error));
  return result.value;
};

// Author synthetic people with specific needs at tick zero. Use the ordinary
// opening clocks. No previous player or engine archive is read or modified.
function opening(needs,stock=1,bad=false,raid){
  const w=createWorld({seed:461,full:true,difficulty:'road'});
  w.kitchens={...emptyPantry(),stock,gifts:stock};
  if(raid){
    addPlayer(w,'p1');
    w.trial={id:'raid',members:['p1'],integrity:100,start:0,next:0,wave:1,until:2000};
    spawnFoe(w,'raider',-49,22,true);
    spawnFoe(w,'raider',-20,22,true);
  }
  const shell=ensemble(structuredClone(w)).checkpoint(()=>0);
  const actors=[['civilians',townsfolk(w)],['road',watchers(w)]];
  if(raid)actors.push(['raid',watchers(w,true)]);
  for(const [key,people] of actors){
    const h=shell[key].h,run=read(createRun(specification(w,people,key)));
    for(const c of people){
      const person=author(w,c);
      Object.assign(person.state.body,c.raid?raid:needs[c.id]);
      read(createPerson(run,person));
    }
    if(h.at>at(0))assert.equal(read(step(run,{until:h.at,inputs:[]})).at,h.at);
    shell[key]={h,copy:exportRunCopy(run,{recent:true})};
  }
  const ready=structuredClone(shell);
  if(bad)shell.civilians.h.rows.dena.version=-2;
  return begin(w,shell,ready);
}
function begin(w,shell,ready){
  const group=ensemble(w,shell);
  function until(n){
    while(w.tick<n){
      w.tick++;w.dayTime++;
      group.commit(w,w.tick);
    }
  }
  const body=id=>{
    let result;
    group.checkpoint(run=>{
      const q=inspect(run,{perspective:{kind:'host'},people:[id],select:['body']});
      if(q.ok)result=q.value.people[0].parts[0].value.state;
    });
    return result;
  };
  return {w,group,until,body,ready};
}
const low={health:.39,satiety:.04,hydration:.71};
const pause=()=>({health:.77,satiety:.71,hydration:.69,downed:{since:at(0),reason:'fixture',until:at(62)}});
const place=(p,{x,z})=>Object.assign(p,{x,z});

test('the ordinary defeat keeps the full fall animation across a guard observation',()=>{
  const {w,until,group,body}=opening({});
  const e=w.enemies.find(q=>q.id===watchers(w)[0].id);
  const start=due(group.checkpoint(()=>0).road.h.at);
  until(start-1);
  e.health=0;
  perform(w,e,'fall',2);
  const end=e.until;
  until(start+2);
  assert(body(e.id).downed);
  assert(!gone(w,e.id));
  assert.equal(e.motion,'fall');
  assert.equal(e.until,end);
});

test('a hidden guard pause becomes visible on return to the road',()=>{
  const id=watchers(createWorld({seed:461,full:true,difficulty:'road'}))[0].id;
  const {w,until}=opening({});
  const e=w.enemies.find(q=>q.id===id);
  e.health=0;
  until(10);
  assert(!unavailable(w,id));
  assert.equal(stateRevision(w),0);
  e.returnAt=w.tick;
  combatStep(w);
  assert(unavailable(w,id));
  assert.equal(stateRevision(w),1);
  // The next sentry observation sees the guard back on watch.
  until(135);
  assert(!unavailable(w,id));
  assert.equal(stateRevision(w),2);
});

test('Speech and attacks pause together through tick 61, even after a reload, then resume on standing',()=>{
  const first=watchers(createWorld({seed:461,full:true,difficulty:'road'}))[0].id;
  const {w,group,body,until}=opening({maud:pause(),dena:pause(),[first]:pause()},0);
  const p=addPlayer(w,'p1');
  const e=w.enemies.find(q=>q.id===first);
  const greeting={id:'roads',choice:seaVisit(w,p,'roads').choices[0].id};
  p.coasts.push('roads');
  until(30);
  for(const id of [first,'maud','dena']){
    assert(!body(id).downed,'the private clock has already crossed the end of the pause');
    assert(!gone(w,id)&&unavailable(w,id));
    assert.equal(onDuty(w,id).status,'Resting');
    assert.doesNotMatch(JSON.stringify(onDuty(w,id)),/fixture|downed|health|reason|until/);
  }
  place(p,residentSpot(w,'dena'));
  assert.match(interactions(w,p).find(a=>a.npc==='dena').label,/resting/);
  place(p,ISLANDS.roads.goal);
  const before=structuredClone(p);
  assert(!atStation(w,p,greeting).ok);
  assert.deepEqual(p,before);
  place(p,{x:e.x+.2,z:e.z+1.2});
  assert(!danger(w,p));
  const saved=begin(structuredClone(w),group.checkpoint());
  for(const [world,next] of [[w,until],[saved.w,saved.until]]){
    const guard=world.enemies.find(q=>q.id===first),traveller=world.players.p1;
    for(let t=31;t<=61;t++){
      next(t);combatStep(world);
      assert(!guard.attack&&!guard.target&&!guard.speed);
    }
    assert.equal(traveller.health,100);
    assert(unavailable(world,'maud'));
    next(62);
    assert(!unavailable(world,first));
    assert(danger(world,traveller));
    combatStep(world);
    assert.equal(guard.attack.target,'p1');
    place(traveller,ISLANDS.roads.goal);
    assert(atStation(world,traveller,greeting).ok);
  }
  assert.deepEqual(saved.w,w);
});

test('one serving reaches only one civilian, then survives the same tick and a reopened host',()=>{
  const {w,group,until,body}=opening({dena:low,lev:low,ferrin:low});
  const stock=JSON.stringify(w.market);
  const ferry={day:1,saved:1,ferry:true,raid:false};
  w.relief={...ferry};
  until(4);
  assert.equal(w.kitchens.stock,1);
  until(5);
  const receipt=w.kitchens.last;
  assert.equal(w.kitchens.stock,0);assert.equal(w.kitchens.served,1);
  assert(validPantry(w,Object.keys(w.market)));
  assert.equal(receipt.site,'hill');
  assert(['dena','lev'].includes(receipt.id));
  assert(body(receipt.id).satiety>.7);
  const other=receipt.id==='lev'?'dena':'lev';
  assert(body(other).satiety<.1);
  assert(body('ferrin').satiety<.1);
  assert.equal(JSON.stringify(w.market),stock);
  const prior=group.checkpoint();
  assert.equal(prior.civilians.h.rows[receipt.id].meals,1);
  group.commit(w,w.tick);
  assert(JSON.stringify(group.checkpoint())===JSON.stringify(prior));
  const after=begin(structuredClone(w),prior);
  after.until(32);until(32);
  assert.deepEqual(after.w.kitchens,w.kitchens);
  assert.deepEqual(after.w.relief,ferry);
  assert.equal(w.kitchens.served,1);
  assert(JSON.stringify(after.group.checkpoint())===JSON.stringify(group.checkpoint()));
  assert.doesNotMatch(JSON.stringify(group.activity(w)),/satiety|health|hydration|downed|meals|requestHash/);
});

test('a resting drover returns both consignments once, even to an offline seller across two reopens',()=>{
  const extra=opening({drover:pause()}).group.checkpoint();
  const start=openValley({seed:461,difficulty:'road'});
  const w=reopen({...snapshot(start),extra});
  const c=w.caravan,key=c.key,to=c.route.at(-1),from=c.route[0];
  const seller={};
  let reserved=0;
  for(const id of ['p1','p2']){
    const p=addPlayer(w,id);
    place(p,caravanAt(w));p.bag[key]=1;
    const quote=freightQuote(w,p);
    reserved+=quote.price;seller[id]=p.bag.coin;
    assert(command(w,id,{kind:'freight',...quote}).ok);
    assert.equal(p.bag[key],0);
  }
  w.players.p2.online=false;
  while(w.tick<4)tick(w);
  const coins=w.market[to].coin,stock=w.market[from][key];
  assert.equal(c.consignments.length,2);
  const billed=reopen(snapshot(w));
  tick(billed);
  function check(world){
    assert.equal(world.market[to].coin,coins+reserved);
    assert.equal(world.market[from][key],stock+c.count);
    assert.equal(world.caravan.consignments.length,0);
    assert(world.caravan.arrived&&world.caravan.resting);
    assert(!gone(world,'drover'));
    assert.match(wagonReport(world,world.players.p1).title,/cancelled/);
    for(const p of Object.values(world.players)){
      assert.equal(p.bag[key],1);
      assert.equal(p.bag.coin,seller[p.id]);
      assert.equal(p.stats.trade,0);
      assert.deepEqual(p.wagonReceipt,{day:1,key,paid:0,resting:true});
      const v=forSeat(world,p.id);
      assert.match(deliveryReport(v,v.players[p.id]).text,/back in your pack/);
      assert(!freightQuote(world,p));
    }
  }
  check(billed);
  const again=reopen(snapshot(billed));
  tick(again);
  check(again);
  while(again.tick<62)tick(again);
  assert(!unavailable(again,'drover'));
  assert(!freightQuote(again,again.players.p1),'standing cannot restart an already refunded booking');
  const invalid=snapshot(again),changed=JSON.parse(invalid.world);
  changed.players.p1.wagonReceipt.closed=true;
  assert.throws(()=>reopen({...invalid,world:JSON.stringify(changed)}));
});

test('a rejected host offer cannot consume the drafted serving',()=>{
  const {w,until,ready}=opening({dena:low},1,true);
  const before=structuredClone(w);
  assert.throws(()=>until(5),/invalid offer revision/);
  assert.equal(stateRevision(w),0);
  assert.deepEqual(w.kitchens,before.kitchens);
  const retry=begin(before,ready);
  retry.until(5);
  assert.equal(before.kitchens.served,1);
});

test('water reaches a downed dock worker when the pantry is empty. A sealed refuge remains isolated.',()=>{
  const down={...low,health:.28,hydration:.04,downed:{since:at(0),reason:'health'}};
  const {w,until,group,body}=opening({maud:down,ferrin:down},0);
  until(5);
  assert(body('maud').hydration>.58);
  assert(body('maud').satiety<.1);
  assert(body('ferrin').hydration<.1);
  assert.equal(group.checkpoint().civilians.h.rows.maud.meals,0);
  assert.deepEqual(w.kitchens,{...emptyPantry(),short:1});
});

test('a dying actor does not disappear ahead of the committed clock or keep their job or post',()=>{
  const dying={health:.00001,satiety:0,hydration:0,downed:{since:at(0),reason:'health'}};
  const first=watchers(createWorld({seed:461,full:true,difficulty:'road'}))[0].id;
  const {w,group,body,until}=opening({maud:dying,[first]:dying});
  assert.equal(body('maud').alive,false);
  assert.equal(body(first).alive,false);
  assert.equal(onDuty(w,'maud').deceased,undefined);
  assert.equal(onDuty(w,first).deceased,undefined);
  until(5);
  assert.deepEqual(onDuty(w,'maud'),{site:'roads',deceased:true});
  assert.equal(onDuty(w,first).deceased,undefined);
  const e=w.enemies.find(q=>q.id===first);
  Object.assign(e,{attack:{at:9},speed:3,target:'p1',returnAt:11});
  until(8);
  assert(e.health>0);
  until(9);
  assert.deepEqual(onDuty(w,first),{site:'road',deceased:true});
  assert(watch(w,e).pause);
  assert.deepEqual([e.health,e.attack,e.speed,e.target,e.returnAt],[0,null,0,'',undefined]);
  assert.equal(w.kitchens.stock,1);
  const other=begin(structuredClone(w),group.checkpoint());
  other.until(141);
  assert.deepEqual(onDuty(other.w,first),{site:'road',deceased:true});
  assert.deepEqual(onDuty(other.w,'maud'),{site:'roads',deceased:true});
  const later=other.w.enemies.find(q=>q.id===first);
  combatStep(other.w);
  assert.equal(later.health,0,'the usual respawn deadline cannot bring a dead guard back');

  // Exercise the shared player sleep/reset separately from this
  // synthetic actor opening. A normal fallen guard still comes back.
  const overnight=createWorld({seed:w.seed,difficulty:w.difficulty});
  const p=addPlayer(overnight,'p1');
  const guard=overnight.enemies.find(q=>q.id===first),ordinary=overnight.enemies.find(q=>q.id!==first&&q.kind!=='wolf');
  Object.assign(guard,later);
  Object.assign(ordinary,{health:0,returnAt:overnight.dayLength});
  assert(command(overnight,p.id,{kind:'rest'}).ok);
  combatStep(overnight);
  assert.equal(overnight.day,2);
  assert.equal(guard.health,0);
  assert.equal(ordinary.health,ordinary.max);
});

test('losing a whole raid wave gives no kills or loot and leaves the next wave playable',()=>{
  const dying={health:.00001,satiety:0,hydration:0,downed:{since:at(0),reason:'health'}};
  const {w,until}=opening({},1,false,dying);
  const p=w.players.p1,original=structuredClone(p);
  const wave=w.enemies.filter(e=>e.raid);
  assert.equal(wave.length,2);
  assert(wave.every(e=>e.health>0));
  for(const e of wave)e.attack={at:350};
  until(252);
  assert(wave.every(e=>onDuty(w,e.id)?.deceased&&!e.health&&!e.attack));
  stepTrials(w);
  const next=w.trial.next;
  assert(next>w.tick);
  until(next);
  stepTrials(w);
  assert.equal(w.trial.wave,2);
  assert.equal(w.enemies.filter(e=>e.raid&&e.health>0).length,3);
  assert.deepEqual(p,original);
});

test('a final pending activity closes exactly once after a death, including a reload',()=>{
  const dying={health:.003,satiety:0,hydration:0,downed:{since:at(0),reason:'health'}};
  const {w,group,until,body}=opening({ferrin:dying},0);
  until(5);
  assert.equal(group.checkpoint(()=>0).civilians.h.rows.ferrin.active.action,'rest');
  assert.equal(body('ferrin').alive,false);
  assert.equal(onDuty(w,'ferrin').deceased,undefined,'the actor step looked ahead');
  until(130);
  assert.deepEqual(onDuty(w,'ferrin'),{site:'mine',deceased:true});
  const after=begin(structuredClone(w),group.checkpoint());
  until(390);
  after.until(390);
  assert.equal(after.group.checkpoint(()=>0).civilians.h.rows.ferrin.active,null);
  assert(JSON.stringify(after.group.checkpoint())===JSON.stringify(group.checkpoint()));
  assert.deepEqual(after.w.kitchens,{...emptyPantry()});
});
