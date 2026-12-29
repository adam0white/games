import assert from 'node:assert/strict';
import test from 'node:test';
import { barleyPractice, errand } from '../experiments/exile/hf/barley.js';
import { ridePanel } from '../experiments/exile/frontier/ride-copy.js';
import { nearby } from '../experiments/exile/frontier/life.js';
import { siteAt } from '../experiments/exile/frontier/valley.js';
import { clockAt } from '../experiments/exile/frontier/workdays.js';

function check(m,stage,hour,coins,carried,stock){
  const {scene}=m,p=scene.players.p1;
  assert.deepEqual([m.stage,clockAt(scene,scene.tick),m.coins,m.carried,m.stock],[stage,hour,coins,carried,stock]);
  assert.deepEqual([p.bag.coin,p.bag.grain,scene.market.hill.grain,p.bag.salve],[coins,carried,stock,1]);
}

// Independent stock and production expectations from hf/ENSEMBLE.md.
for(const [buy,action,coins,carried,stock,rope] of [
  ['four','keep',5,4,6,3],
  ['five','keep',1,5,7,0],
  ['five','sell',3,4,6,3],
])test('Lambing Hill · '+buy+' / '+action,()=>{
  const play=errand(),five=buy==='five';
  const reject=a=>assert.throws(()=>play(a),/available trade/);
  reject('arrive');reject('deliver');
  check(play(),'walk','08:00',20,0,15);
  reject();reject('five');reject('deliver');
  const offer=play('arrive');
  check(offer,'offer','08:47',20,0,15);
  assert(nearby(offer.scene,offer.scene.players.p1,'oda'));
  assert.deepEqual([offer.price4,offer.price5],[15,19]);
  reject('arrive');reject('sell');reject('deliver');
  const choice=play(buy);
  check(choice,'choice','09:00',five?1:5,five?5:4,five?9:10);
  assert.equal(choice.scene.tick,251);
  assert.equal(choice.scene.postTraffic.oda.drew,'grain');
  assert.equal(choice.withdrawal,'Oda took 1 barley from the stall.');
  assert.deepEqual([choice.short,choice.sellPrice],[Number(five),2]);
  reject(buy);reject('deliver');
  if(!five)reject('sell');
  const result=play(action);
  check(result,'result','10:01',coins,carried,stock);
  const {hill}=result.scene.market,{lev,dena}=result.scene.ensemble;
  assert.deepEqual([result.rope,result.bread],[rope,2]);
  assert.deepEqual([hill.rope,hill.bread,hill.wool],[4+rope,5,rope?11:12]);
  assert(lev.finished);
  assert(rope?dena.finished:dena.missed==='grain');
  assert.match(result.receipt,rope?/Dena supplied 3 rope/:/Dena stopped/);
  assert.match(result.receipt,/Lev supplied 2 flatbread/);
  reject(action);reject();
  const camp=result.scene.market.camp.grain;
  const home=play('deliver'),p=home.scene.players.p1;
  check(home,'home','10:45',coins,carried-4,stock);
  const arrival=clockAt(home.scene,home.scene.tick);
  const preview=ridePanel({stage:'result',m:result});
  assert(preview.html.includes(clockAt(result.scene,result.scene.tick)+' → '+arrival));
  assert(ridePanel({stage:'lost',m:result}).html.includes('Arrive '+arrival));
  assert(ridePanel({stage:'home',m:home}).html.includes('Tutorial complete · '+arrival));
  assert.equal(siteAt(p),'camp');
  assert(nearby(home.scene,p,'mara'));
  assert.equal(home.delivered,4);
  assert.equal(home.sold,action==='sell'?1:0,'where the fifth sack went');
  assert.equal(home.carried+home.delivered,result.carried);
  assert.equal(home.scene.market.camp.grain,camp);
  reject('deliver');reject('arrive');reject(action);reject();
  assert.equal(p.bag.grain,carried-4);
  if(!home.carried)reject('feed');
  else{
    const fed=play('feed'),at=fed.scene.players.p1;
    assert(ridePanel({stage:'home',m:fed}).html.includes('Tutorial complete · '+clockAt(fed.scene,fed.scene.tick)));
    assert.equal(fed.carried,0);
    assert.equal(fed.fed,1);
    assert.equal(fed.fed+fed.delivered,result.carried);
    assert.equal(at.bag.grain,0);assert.equal(at.bag.coin,coins);
    assert.equal(at.motion,'feed');
    assert.equal(fed.scene.market.camp.grain,camp);
    assert(Math.hypot(at.x-at.horse.x,at.z-at.horse.z)<2.6,'the camp horse answered the call');
    reject('feed');reject('deliver');
  }
});

test('The fifth bundle still sells salve and offers a sale even without a shortage',()=>{
  const play=barleyPractice(),offer=play();
  assert.equal(offer.stats,'08:38 · 15 barley left · 37 crowns');
  assert.equal(offer.scene.players.p1.bag.salve,0);
  assert.equal(offer.scene.players.p1.bag.grain,3);
  const choice=play('four');
  assert.match(choice.actions.sell,/Sell 1 back/);
  assert(play('sell').complete);
});

// Load a fresh solo entry per worker. Only the message transport is local.
// Resolve by id so tests can enqueue later actions before the first reply.
async function worker(t,name){
  const pending=new Map();
  let id=0;
  globalThis.self={};
  globalThis.postMessage=reply=>{
    pending.get(reply.id)(structuredClone(reply));
    pending.delete(reply.id);
  };
  t.after(()=>{delete globalThis.self;delete globalThis.postMessage;});
  await import('../experiments/exile/hf/solo.js?attempt='+name);
  return (type,data)=>new Promise(resolve=>{
    pending.set(++id,resolve);
    self.onmessage({data:{id,type,data}});
  });
}

test('Misrouted practice requests leave a live journey intact and movement queued',async t=>{
  const ask=await worker(t,'live');
  // Node has no IndexedDB. The normal empty-slot fallback still opens a full household.
  const opened=await ask('open',{slot:1,seed:631,difficulty:'hearth'});
  assert.equal(opened.world.tick,0);
  const move={n:4,controls:{x:1,z:0,yaw:0}};
  await ask('advance',move);
  const before=await ask('export');
  assert(before.file);
  const [errand,barley,after,next]=await Promise.all([
    ask('errand'),ask('barley'),ask('export'),ask('advance',move)
  ]);
  for(const reply of [errand,barley]){
    assert(reply.error&&!reply.failed);
    assert.deepEqual(Object.keys(reply).sort(),['error','failed','id']);
  }
  assert.equal(after.file,before.file);
  assert.equal(next.world.seed,631);
  assert.equal(next.world.tick,8);

  // A pending import is not live yet. Keep its normal failure and block the commit.
  const restoring=await worker(t,'prepared');
  assert((await restoring('open',{slot:2,file:before.file})).prepared);
  assert((await restoring('errand')).failed);
  assert((await restoring('commit')).failed);
});

test('A prepared repair cannot save or act before the owner accepts it',async t=>{
  const source=await worker(t,'repair-source');
  await source('open',{slot:1,seed:17,difficulty:'hearth'});
  const original=(await source('export')).file;
  const file=JSON.stringify({...JSON.parse(original),sum:'damaged'});
  for(const type of ['commit','save','act','advance']){
    const ask=await worker(t,'repair-'+type);
    const offer=await ask('open',{slot:2,file});
    assert.ok(offer.prepared&&!offer.world&&!offer.head);
    assert.deepEqual(offer.repair.items,['file checksum']);
    const rejected=await ask(type,{kind:'mount',n:1});
    assert.match(rejected.error,/not confirmed/);
    assert.ok((await ask('commit',{acceptRepair:true})).failed);
  }
  const ask=await worker(t,'repair-accepted');
  assert.ok((await ask('open',{slot:2,file})).prepared);
  const result=await ask('commit',{acceptRepair:true});
  assert.equal(result.world.seed,17);
  assert.equal((await ask('export')).file,original);
});

test('A queued duplicate purchase stops the worker before a sale or delivery can run',async t=>{
  const ask=await worker(t,'duplicate');
  const actions=[undefined,'arrive','five','five','sell','deliver'];
  const replies=await Promise.all(actions.map(action=>ask('errand',action)));
  assert.deepEqual(replies.slice(0,3).map(r=>r.moment.stage),['walk','offer','choice']);
  check(replies[2].moment,'choice','09:00',1,5,9);
  assert.match(replies[3].error,/available trade/);
  for(const reply of replies.slice(3))assert(reply.failed&&reply.error&&!reply.moment);
});

test('An errand worker rejects household and other drill requests before storage',async t=>{
  let reads=0;
  Object.defineProperty(globalThis,'indexedDB',{configurable:true,get(){reads++;throw Error('Unexpected storage access');}});
  t.after(()=>{delete globalThis.indexedDB;});
  for(const type of ['open','copy','save','commit','export','barley']){
    const ask=await worker(t,type);
    assert((await ask('ready')).ready);
    const {moment}=await ask('errand');
    check(moment,'walk','08:00',20,0,15);
    moment.scene.players.p1.bag.coin=0;
    if(type==='open'){
      check((await ask('errand','arrive')).moment,'offer','08:47',20,0,15);
      await ask('errand','five');
      await ask('errand','sell');
      check((await ask('errand','deliver')).moment,'home','10:45',3,0,6);
    }
    assert.match((await ask(type,{slot:1,file:'import'})).error,/Choose a household|Already practising/);
    assert.equal(reads,0);
  }
});
