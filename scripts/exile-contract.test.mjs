import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossingTrip } from './exile-timetable.mjs';
import { addPlayer, createWorld, command, connect, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { residentSpot, residentTime, response, quote } from '../experiments/exile/frontier/economy.js';
import { readExperience } from '../experiments/exile/hf/residents.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { context } from '../experiments/exile/frontier/life.js';
import { outlook } from '../experiments/exile/frontier/valley-news.js';
import { contractGoal } from '../experiments/exile/frontier/contracts.js';
import { PLACES, findSpace } from '../experiments/exile/frontier/valley.js';
import { atSea } from '../experiments/exile/frontier/tidewater.js';

function valley(){
  const w=createWorld({difficulty:'hearth',seed:87201});
  const p=addPlayer(w,'p1',{face:5});
  approach(w,p);
  return {w,p,till:w.market.camp};
}
function approach(w,p){
  const s=residentSpot(w,'mara');
  p.x=s.x;p.z=s.z;
}
function act(w,p,action,extra={}){
  const q=p.pact;
  return command(w,p.id,{kind:'contract',npc:'mara',id:q?.serial||0,day:w.day,action,
    price:(action==='raise'?q?.raise:q?.wage)||0,...extra});
}
function ok(r){assert.ok(r.ok,r.message);}
const copy=w=>restore(JSON.stringify(w));
const who=(w,p)=>w.residents.mara.life.encounters.find(r=>r.other===p.id);
test('a signature reserves market funds. Only completed work pays, even on a second session',()=>{
  const {p,w,till}=valley();
  const balance=till.coin+p.bag.coin,barley=till.grain+p.bag.grain,xp=p.xp;
  assert.ok(!act(w,p,'sign').ok);
  ok(act(w,p,'read'));
  assert.equal(till.coin+p.bag.coin,balance);
  assert.equal(p.pact.held,0);
  assert.equal(copy(w).players.p1.look.face,5);
  assert.equal(context(w,p).activeContract,true);
  assert.equal(act(w,p,'sign',{price:10000}).ok,false);
  assert.equal(act(w,p,'deliver').ok,false);
  const {serial,wage}=p.pact;
  ok(act(w,p,'sign'));
  assert.equal(p.xp,xp);
  assert.equal(till.coin+p.bag.coin+wage,balance);
  assert.equal(act(w,p,'sign').ok,false);
  assert.match(contractGoal(w,p).text,/Deliver 2/);
  p.x+=20;
  assert.equal(act(w,p,'deliver').ok,false);
  const r=copy(w),a=r.players.p1;
  approach(r,a);
  assert.equal(act(r,a,'deliver',{id:serial+1}).ok,false);
  ok(act(r,a,'deliver'));
  assert.ok(!act(r,a,'deliver',{id:serial}).ok);
  assert.equal(r.market.camp.grain+a.bag.grain,barley);
  assert.equal(r.market.camp.coin+a.bag.coin,balance);
  assert.ok(a.xp>xp);
  assert.equal(a.stats.orders,1);
  assert.equal(a.pact,null);
  assert.equal(a.lastPact.kind,'kept');
  assert.ok(who(r,a).goodwill>0);
  assert.ok(!act(r,a,'read').ok);
});
test('counteroffers replace the original price, inherit no signatures, and can close without a reward',()=>{
  for(const shortage of [true,false]){
    const {p,w,till}=valley(),cash=till.coin;
    if(shortage)till.grain=1;
    ok(act(w,p,'read'));
    const {raise}=p.pact;
    ok(act(w,p,'raise'));
    assert.equal(p.xp,0);
    if(shortage){
      assert.equal(till.coin,cash-raise);
      assert.equal(p.pact.held,raise);
      const view=project(w,p.id);
      const note=outlook(view,view.players[p.id]).find(n=>n.target?.id==='agreement');
      assert(note.text.endsWith('for '+raise+' crowns.'));
      assert.equal(copy(w).players.p1.pact.log.messages.at(-1).act.offer,'more');
      p.bag.grain=2;
      assert.equal(act(w,p,'deliver').ok,false);
      assert.equal(p.pact.held,raise);
    }else{
      assert.equal(till.coin,cash);
      assert.equal(p.pact,null);
      assert.equal(p.lastPact.kind,'declined');
      assert.ok(!act(w,p,'sign').ok);
    }
  }
});
test('two workers can read the last offer. One purse is paid at most once and the other household sees no terms',()=>{
  const {w,p,till}=valley(),q=addPlayer(w,'p2');
  approach(w,q);
  ok(act(w,p,'read'));ok(act(w,q,'read'));
  till.coin=p.pact.wage;
  ok(act(w,q,'sign'));
  assert.ok(!act(w,p,'sign').ok);
  assert.equal(till.coin,0);
  const view=project(w,p.id);
  assert.equal(view.players.p2.pact,undefined);
  assert.equal(view.players.p2.lastPact,undefined);
  assert.equal(view.players.p1.pact.held,0);
  ok(act(w,q,'release'));
  assert.equal(till.coin,p.pact.wage);
  assert.ok(who(w,q).goodwill<0);
  ok(act(w,p,'sign'));
  assert.equal(till.coin,0);
  assert.equal(copy(w).players.p1.pact.held,q.lastPact.amount);
});
test('the journal can give notice from South Roads, but delivery still requires a visit',()=>{
  const {w,p,till}=valley(),cash=till.coin;
  ok(act(w,p,'read'));ok(act(w,p,'sign'));
  const {serial,held}=p.pact;
  Object.assign(p,findSpace(w,PLACES.harbour.x,PLACES.harbour.z));
  crossingTrip(w,p,{kind:'passage'});
  assert.ok(atSea(p.x));
  const notice={kind:'contract',action:'release',npc:'mara',id:serial};
  assert.equal(act(w,p,'deliver').ok,false);
  assert.equal(command(w,p.id,{...notice,id:serial+1}).ok,false);
  assert.equal(till.coin,cash-held);
  ok(command(w,p.id,notice));
  assert.equal(command(w,p.id,notice).ok,false);
  assert.equal(till.coin,cash);
  const r=copy(w);
  assert.equal(r.players.p1.pact,null);
  assert.equal(r.players.p1.lastPact.kind,'withdrawn');
  assert.equal(r.players.p1.stats.orders,0);
  assert.equal(r.market.camp.coin,cash);
});
test('deadline at dawn returns a missing player’s escrow once. Notice costs less goodwill than failing to show',()=>{
  const {w,p}=valley(),q=addPlayer(w,'p2');
  ok(act(w,p,'read'));ok(act(w,p,'sign'));
  const amount=p.pact.held,before=w.market.camp.coin;
  const timely=copy(w);
  ok(act(timely,timely.players.p1,'release'));
  connect(w,p.id,false);
  const rest=()=>ok(command(w,q.id,{kind:'rest'}));
  rest();assert.equal(p.pact.held,amount);
  rest();assert.equal(p.pact,null);
  assert.equal(p.lastPact.kind,'late');
  assert.equal(w.market.camp.coin,before+amount+24);
  assert.ok(who(w,p).goodwill<who(timely,p).goodwill);
  assert.equal(project(w,q.id).residents.mara.life.encounters.length,0);
  rest();assert.equal(w.market.camp.coin,before+amount+36);
  assert.equal(copy(w).players.p1.stats.orders,0);
});
test('inconsistent terms, missing attention and re-used consent fail to load',()=>{
  const {w,p}=valley();
  ok(act(w,p,'read'));ok(act(w,p,'sign'));
  for(const damage of [q=>q.held++,q=>q.units=3,q=>q.log.messages.splice(1,1),q=>q.log.messages.push(q.log.messages.at(-1)),q=>q.log.participants[1]='p2']){
    const other=copy(w);damage(other.players.p1.pact);
    assert.throws(()=>copy(other));
  }
});

test('a resident weighs pressure at the time of an offer, whether the experience was read earlier or now',()=>{
  const w=createWorld({difficulty:'hearth',seed:3}),p=addPlayer(w,'p1');
  w.market.camp.grain=3;
  for(let i=0;i<2;i++)ok(command(w,p.id,{kind:'help',npc:'mara',method:'ask'}));
  const raise=world=>{
    const traveller=world.players.p1;
    ok(act(world,traveller,'read'));
    assert.equal(traveller.pact.raise,26);
    ok(act(world,traveller,'raise'));
    return traveller;
  };
  assert.ok(who(w,p).pressure>.4);
  assert.equal(raise(copy(w)).lastPact.kind,'declined');
  for(let i=0;i<4400;i++)tick(w);
  const materialized=copy(w),other=materialized.players.p1;
  const resident=materialized.residents.mara;
  resident.life=readExperience(resident.life,residentTime(materialized));
  assert.ok(who(w,p).pressure>.4);
  assert.ok(who(materialized,other).pressure<.4);
  assert.equal(response(w,p,'mara').margin,response(materialized,other,'mara').margin);
  const original=structuredClone(w.residents.mara.life);
  const a=raise(w),b=raise(materialized);
  assert.equal(a.pact?.held,26);
  assert.deepEqual(a.pact,b.pact);
  assert.equal(w.market.camp.coin,materialized.market.camp.coin);
  assert.deepEqual(w.residents.mara.life,original);
});

test('a full shelf or purse leaves the delivery, escrow, counters and tally untouched for a retry',()=>{
  const {w,p}=valley();
  ok(act(w,p,'read'));ok(act(w,p,'sign'));
  for(const full of ['stall','purse']){
    const a=copy(w),q=a.players.p1;
    const stock=full==='stall'?a.market.camp:q.bag,key=full==='stall'?'grain':'coin';
    const old=stock[key];
    stock[key]=Number.MAX_SAFE_INTEGER;
    const before=structuredClone(a);
    assert.equal(act(a,q,'deliver').ok,false);
    assert.deepEqual(a,before);
    stock[key]=old;
    ok(act(a,q,'deliver'));
    assert.equal(q.stats.orders,1);
    assert.equal(q.lastPact.kind,'kept');
  }
});

test('the stall cannot buy its own goods back under a delivery agreement today',()=>{
  const {w,p}=valley();
  p.bag.grain=0;
  ok(act(w,p,'read'));ok(act(w,p,'sign'));
  function purchase(world,site){
    const who=world.players.p1,{x,z}=residentSpot(world,site==='camp'?'mara':'nell');
    Object.assign(who,{x,z});
    for(let i=0;i<2;i++){
      const price=quote(world,who,site,'grain').buy;
      ok(command(world,who.id,{kind:'deal',side:'buy',key:'grain',price}));
    }
  }
  purchase(w,'camp');
  assert.equal(p.bag.grain,p.pact.units);
  const same=copy(w),first=same.players.p1,prior=structuredClone(same);
  const denied=act(same,first,'deliver');
  assert.equal(denied.ok,false);
  assert.match(denied.message,/bought at this stall today/);
  assert.deepEqual(same,prior);
  assert.match(contractGoal(same,first).text,/0\/2/);
  ok(command(same,first.id,{kind:'rest'}));
  approach(same,first);
  ok(act(same,first,'deliver'));
  assert.equal(first.bag.grain,0);
  const away=copy(w),second=away.players.p1;
  purchase(away,'mill');
  approach(away,second);
  assert.match(contractGoal(away,second).text,/2\/2/);
  ok(act(away,second,'deliver'));
  assert.equal(second.bag.grain,2);
});
