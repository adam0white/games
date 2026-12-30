import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPlayer, command, connect, tick } from '../experiments/exile/frontier/simulation.js';
import { geography } from '../experiments/exile/frontier/valley.js';
import { PARTY_DAY, travelPace } from '../experiments/exile/frontier/mechanics.js';
import { inspect, restoreRunCopy } from '../experiments/exile/hf/engine.js';
import { response } from '../experiments/exile/frontier/economy.js';
import { prime } from '../experiments/exile/hf/kernel.js';
import { forSeat, fresh, openValley, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { settle, move, choose, replay } from '../experiments/exile/hf/playback.js';
import { interval, at } from '../experiments/exile/hf/ensemble-cast.js';
import { newTraveller } from '../experiments/exile/hf/traveller-cast.js';
import { act, finish, founder, stand, view } from './exile-coat-fixture.mjs';

const advance=(w,n=interval,input={})=>{for(let i=0;i<n;i++)tick(w,input);};
function start(lived=true,n=1){
  const w=openValley({seed:31,lived});
  for(let i=0;i<n;i++)addPlayer(w,'p'+(1+i));
  return w;
}

test('A lesson just before water and a rest stop leaves three distinct receipts',()=>{
  const s=settle({seed:258,difficulty:'hearth',lived:true});
  move(s,875,{});
  move(s,125,{x:0,z:.07,yaw:0});
  const original=s.w,copy=reopen(snapshot(original));
  for(const w of [original,copy]){
    advance(w,125,{p1:{x:0,z:.07,yaw:0}});
    const row=snapshot(w).travellers.p1.h;
    assert.equal(row.at,at(1125));
    assert(row.drinkAt>row.at&&row.breakAt>row.at);
    assert(w.players.p1.training.skills.trail.minutes>0);
  }
  assert.deepEqual(snapshot(copy).travellers,snapshot(original).travellers);
});

function inspectSeat(w,id='p1'){
  const saved=snapshot(w).travellers[id];
  const run=restoreRunCopy(saved.copy);
  assert.ok(run.ok);
  const {people,at,worldRevision}=inspect(run.value,{
    perspective:{kind:'host'},people:[id],select:['skills','body','control'],
  }).value;
  assert.equal(people.length,1);
  const [skills,body,control]=people[0].parts.map(part=>part.value);
  assert.equal(people[0].id,id);
  assert.equal(worldRevision,saved.h.revision);
  assert.equal(control.activity,null);
  assert.ok(body.state.alive);
  return {at,skills,body:body.state};
}

test('Each occupied seat learns from its own work, privately, with a real body',()=>{
  const w=start(true,2),{p1,p2}=w.players;
  const before=inspectSeat(w),pace=travelPace(p1,false);
  assert.equal(before.at,at(0));
  assert.ok(pace<4.75&&travelPace(p1,true)<10);
  advance(w,interval,{p1:{x:-1}});
  const after=inspectSeat(w);
  assert.equal(after.at,at(interval));
  const skill=after.skills.find(s=>s.id==='trail');
  assert.ok(skill.practicedMs>0 && skill.practicedMs<=after.at-before.at);
  assert.equal(p1.training.skills.trail.ability,Math.round(skill.competence*1000));
  assert.ok(travelPace(p1,false)>pace);
  assert.notEqual(after.body.sleepPressure,before.body.sleepPressure);
  assert.deepEqual(p2.training.skills,{});
  const view=JSON.parse(JSON.stringify(forSeat(w,'p2')));
  assert.equal(view.players.p1.training,undefined);
  assert.deepEqual(view.players.p2.training,p2.training);
  assert.ok(!JSON.stringify(view).includes('practicedMs'));
  assert.equal(view.travellers,undefined);
  const first=inspectSeat(w,'p1');
  connect(w,'p1',false);
  advance(w,interval+2,{p1:{x:1}});
  assert.deepEqual(inspectSeat(w,'p1'),first);
  connect(w,'p1',true);
  advance(w,interval);
  assert.equal(inspectSeat(w,'p1').at,first.at+at(interval)-at(0));
  assert.equal(inspectSeat(w,'p1').skills.find(q=>q.id==='trail').practicedMs,skill.practicedMs);
});

test('Closed menus, failed orders and cancelled work teach nothing. A completed harvest teaches once.',()=>{
  const w=start(),p=w.players.p1;
  const wood=geography(w.seed).nodes.find(n=>n.kind==='wood');
  p.x=wood.x;p.z=wood.z;
  const use=action=>command(w,p.id,action);
  for(let i=0;i<8;i++){
    assert.ok(!use({kind:'order',id:'none'}).ok);
    assert.ok(!use({kind:'craft',id:'none'}).ok);
    assert.ok(use({kind:'gather',key:wood.key}).ok);
    assert.ok(use({kind:'cancel'}).ok);
  }
  advance(w);
  assert.deepEqual(p.training.skills,{});
  const amount=p.bag.wood;
  assert.ok(use({kind:'gather',key:wood.key}).ok);
  assert.ok(p.until-w.tick>21);
  advance(w);
  assert.ok(p.bag.wood>amount);
  const field=p.training.skills.field;
  assert.ok(field.minutes>0&&field.ability>180);
  advance(w);
  assert.equal(p.training.skills.field.minutes,field.minutes);
});

test('A private clock at a partial window survives export by replay, with no trust in claimed competence',async()=>{
  const s=settle({lived:true,seed:118}),p=s.w.players.p1;
  const bake={kind:'craft',id:'bread'};
  assert.ok((await choose(s,bake)).ok);
  assert.ok(!(await choose(s,bake)).ok);
  move(s,27,{x:-1});
  const snap=snapshot(s.w);
  const other=reopen(snap);
  advance(other,103);
  move(s,103,{});
  assert.ok(p.training.skills.bench?.minutes>0);
  assert.deepEqual(other.players.p1.training,p.training);
  assert.deepEqual(inspectSeat(other),inspectSeat(s.w));
  const restored=await replay(s,async()=>{});
  assert.deepEqual(restored.w.players.p1.training,p.training);
  assert.deepEqual(inspectSeat(restored.w),inspectSeat(s.w));
  const forgery=structuredClone(s);
  forgery.w.players.p1.training.skills.bench.ability=899;
  await assert.rejects(replay(forgery,async()=>{},{recover:true}),/No save was replaced/);
});

test('A copy cannot mix private seats, drop a clock or override a skill. Existing households replay unchanged.',async()=>{
  const w=start(true,2);advance(w,interval,{p1:{x:-1}});
  // The revision 10 host accepts only alder-host/1. Giving it the
  // extended world under that name would lose the private runs on save.
  const current=snapshot(w);
  assert.equal(current.format,'alder-host/1+travellers');
  assert.throws(()=>reopen({...current,format:'alder-host/1'}),/original traveller records/);
  const lost=snapshot(w);
  delete lost.travellers.p1;
  assert.throws(()=>reopen(lost));
  const mixed=snapshot(w);
  mixed.travellers.p1.copy=mixed.travellers.p2.copy;
  assert.throws(()=>reopen(mixed));
  const wrong=snapshot(w);
  const claimed=JSON.parse(wrong.world);
  claimed.players.p1.training.skills.trail.ability=888;
  wrong.world=JSON.stringify(claimed);
  assert.throws(()=>reopen(wrong));
  const legacy=settle({seed:22});
  assert.equal(legacy.w.players.p1.training,undefined);
  assert.equal(travelPace(legacy.w.players.p1,false),4.75);
  const prior=snapshot(legacy.w);
  assert.equal(prior.format,'alder-host/1');
  assert.equal(prior.travellers,undefined);
  assert.throws(()=>reopen({...prior,format:current.format}),/original traveller records/);
  assert.throws(()=>reopen({...prior,travellers:current.travellers}),/Unexpected traveller records/);
  assert.deepEqual(snapshot(reopen(prior)),prior);
  move(legacy,127,{x:1});
  assert.deepEqual((await replay(legacy,async()=>{})).w,legacy.w);
});

test('Signing changes a traveller, while the shared carter remembers the household',()=>{
  // Control position and opening stock. Complete the actual charters and
  // ask for the favour only after a full save and reopen.
  const w=openValley({...fresh,seed:271828,difficulty:'road',dayLength:PARTY_DAY});
  const p=addPlayer(w,'p1'),peer=addPlayer(w,'p2');
  prime(w);
  const offers=()=>[p,peer].map(q=>response(w,q,'mara').units);
  assert.deepEqual(offers(),[0,0]);
  stand(w,p,'mara');
  act(w,p,{kind:'help',npc:'mara',method:'help'});
  assert.deepEqual(offers(),[2,0]);
  advance(w,250,{p1:{x:.1,z:0}});
  founder(w,p);
  advance(w,251);
  finish(w,p,'home','apprentice plan');
  const before=snapshot(w),xp=p.xp;
  assert.equal(response(w,p,'mara').units,2);
  assert.equal(response(w,peer,'mara').units,0);
  assert.equal(p.training.skills.trail.minutes,30);
  const notice=view(w,p,'home','home').text;
  assert.match(notice,/22 years.*day 1/);
  assert.match(notice,/standing with traders/);
  assert.match(notice,/Practice and friendships reset/);
  finish(w,p,'home','sign');
  const after=snapshot(w);
  assert.equal(w.tick,501);
  assert.equal(p.xp,xp);
  assert.deepEqual(p.training.skills,{});
  assert.deepEqual(after.post.copy,before.post.copy);
  assert.deepEqual(after.travellers.p2.copy,before.travellers.p2.copy);
  assert.notDeepEqual(after.travellers.p1.copy,before.travellers.p1.copy);
  const back=reopen(after),{p1,p2}=back.players;
  assert.equal(response(back,p1,'mara').name,'Clove');
  assert.equal(response(back,p2,'mara').name,'Mara');
  assert.equal(response(back,p2,'mara').units,0);
  stand(back,p1,'mara');
  const stock=p1.bag.wood;
  act(back,p1,{kind:'help',npc:'mara',method:'ask'});
  assert.equal(p1.bag.wood,stock+2);
});

test('A successor keeps paid talents and starts a distinct, repeatable life on the same seat',()=>{
  const w=openValley({seed:258,difficulty:'hearth',lived:true}),p=addPlayer(w,'p1');
  function profile(run){
    const {current}=inspect(run,{perspective:{kind:'host'},people:[p.id],select:['current']}).value;
    const {traits,values,body,randomIdentity}=current.people[p.id];
    return {traits,values,fitness:body.fitness,stream:randomIdentity.id};
  }
  const saved=world=>profile(restoreRunCopy(snapshot(world).travellers.p1.copy).value);
  const first=saved(w);
  advance(w,3*interval,{p1:{x:-.1}});
  founder(w,p);
  for(const id of ['wind','rider'])act(w,p,{kind:'study',id});
  finish(w,p,'home','apprentice plan sign');
  const second=saved(w);
  assert.notDeepEqual(second.traits,first.traits);
  assert.notDeepEqual(second.values,first.values);
  assert.notEqual(second.fitness,first.fitness);
  assert.notEqual(second.stream,first.stream);
  assert.deepEqual(second,profile(newTraveller(w,p)));
  // Names can repeat once the previous holder leaves the family book.
  const later=profile(newTraveller(w,{...p,story:{...p.story,generation:p.story.generation+10}}));
  assert.notDeepEqual(later.traits,second.traits);
  assert.notEqual(later.stream,second.stream);
  const back=reopen(snapshot(w));
  assert.deepEqual(saved(back),second);
  assert.deepEqual(back.players.p1.training.skills,{});
  assert.deepEqual(back.players.p1.skills,['wind','rider']);
});
