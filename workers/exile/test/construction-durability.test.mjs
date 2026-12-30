import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { addPlayer } from '../../../experiments/exile/frontier/simulation.js';
import { openValley, fresh, forSeat } from '../../../experiments/exile/hf/host.js';
import { residentSpot } from '../../../experiments/exile/frontier/economy.js';
import { trialGoal } from '../../../experiments/exile/frontier/challenges.js';
import { PLACES, findSpace } from '../../../experiments/exile/frontier/valley.js';
import { receiver } from '../../../experiments/exile/frontier/stream.js';
import { store } from '../src/store.mjs';
const hook=registerHooks({ resolve(specifier,context,next){
  if(specifier==='cloudflare:workers')return {url:'data:text/javascript,export class DurableObject {}',shortCircuit:true};
  return next(specifier,context);
} });
const { Valley }=await import('../src/index.mjs').finally(()=>hook.deregister());

function pair(t,w,observe){
  let now=100_000;
  t.mock.method(Date,'now',()=>now);
  const data=new Map();
  const storage={kv:{get:k=>structuredClone(data.get(k)),put:(k,v)=>data.set(k,structuredClone(v)),delete:k=>data.delete(k)},transactionSync:fn=>fn(),setAlarm(){}};
  const ctx={storage,getWebSockets:()=>[],abort:why=>{throw Error(why);}};
  const v=new Valley(ctx,{});
  v.wake=()=>{};v.clock=now;
  v.w=w;
  const restored=()=>store(storage).load();
  function peer(id){
    const receive=receiver();let seq=0,view,reply,saved;
    const socket={readyState:1,serializeAttachment:a=>{saved=a;},deserializeAttachment:()=>saved,send:raw=>{
      const packet=JSON.parse(raw);
      if(['world','state','frame'].includes(packet.type)){
        view=receive(packet);
        observe?.(view,id,restored);
      }
      if(packet.type==='ack')reply=packet.result;
    }};
    v.open(socket,id,0,true);
    return {get view(){return view;},async send(packet){await v.webSocketMessage(socket,JSON.stringify(packet));},async act(action){
      await this.send({type:'act',seq:++seq,action});assert.ok(reply?.ok,reply?.message);
    }};
  }
  const p1=peer('p1'),p2=peer('p2');
  v.save(true);
  const pump=n=>{for(let i=0;i<n;i++){now+=50;v.pump();}};
  return {v,p1,p2,pump,restored};
}

test('public construction settles in durable storage before the next periodic checkpoint',async t=>{
  const w=openValley({seed:31,difficulty:'hearth',lived:true});
  addPlayer(w,'p1');addPlayer(w,'p2');
  const {v,p1,p2,pump,restored}=pair(t,w);
  const order=(id,material,amount)=>({kind:'build',id,rank:0,material,amount});
  await p1.act(order('house','stone',2));
  pump(v.w.players.p1.until-v.w.tick);
  assert.equal(p2.view.sites.house.done.stone,2,'the companion saw the fitted material');
  assert.equal(v.w.players.p1.bag.stone,0);
  await t.test('completed part verified from storage',()=>{
    const w=restored();
    assert.equal(w.sites?.house?.done.stone,2,'the received receipt survives restart');
    assert.equal(w.players.p1.bag.stone,0);
    assert.equal(w.players.p1.work,null);
  });
  await p2.act(order('field','grain',2));
  await p2.act({kind:'cancel'});
  await t.test('explicit cancellation verified from storage',()=>{
    assert.equal(restored().players.p2.work,null);
  });
  await p2.act(order('field','grain',2));
  await p2.send({type:'move',input:{x:1}});
  pump(1);
  await t.test('movement cancellation verified from storage',()=>{
    assert.equal(restored().players.p2.work,null);
  });
  await p2.send({type:'move',input:{}});
  await p2.act(order('field','grain',2));
  await p2.send({type:'pause'});
  await p2.send({type:'pulse'});
  assert.equal(p2.view.players.p2.work,null);
  await t.test('pause and fast return verified from storage',()=>{
    assert.equal(restored().players.p2.work,null);
  });
  assert.ok(Date.now()<120_000,'periodic save would not yet be due');
});

for(const pause of [false,true])test('the '+(pause?'interrupted':'completed')+' smith lesson is durable before its first receipt',async t=>{
  const w=openValley({seed:1,difficulty:'hearth',...fresh});
  const {x,z}=residentSpot(w,'tam');
  w.tech.push('kiln','smith');
  for(const id of ['p1','p2']){
    const p=addPlayer(w,id);
    Object.assign(p,{x:x+1,z});
    Object.assign(p.bag,{wood:9,iron:9,coal:6,grain:4});
  }
  let checkpoint;
  const message=v=>v.events.find(e=>e.kind==='forgeLesson')?.text;
  const {p1,p2,pump}=pair(t,w,(view,id,read)=>{
    if(id==='p1'&&!checkpoint&&message(view))checkpoint=forSeat(read(),'p1');
  });
  pump(1);
  assert.equal(p1.view.players.p1.smithOffer,0);
  await p1.act({kind:'craft',id:'hammer',smithAt:0});
  pump(10);
  if(pause){
    await p1.send({type:'pause'});
    pump(8); // The companion keeps the clock running.
    await p1.send({type:'pulse'});
  }else pump(26);
  assert.match(message(p1.view),pause?/ended early/:/tug/);
  assert.equal(message(p2.view),undefined);
  assert.ok(checkpoint);
  assert.equal(message(checkpoint),message(p1.view));
  assert.equal(checkpoint.players.p1.stats.craft,1);
  assert.deepEqual(checkpoint.players.p1.training,p1.view.players.p1.training);
  assert.ok(Date.now()<120_000);
});

test('the final beacon and the following payout are separate durable events',async t=>{
  const w=openValley({seed:1,difficulty:'hearth',...fresh});
  const p=addPlayer(w,'p1');
  addPlayer(w,'p2');
  let checkpoint;
  const {p1,p2,pump,restored}=pair(t,w,(view,id,read)=>{
    if(id==='p1'&&!checkpoint&&view.players.p1.lastTrial)checkpoint=read();
  });
  await p1.act({kind:'trial',id:'relay'});
  await p2.act({kind:'trial',id:'relay'});
  // Move between the real beacon controls. The last command saves a
  // lit beacon. The next simulation tick, without a command, pays out.
  for(const site of w.trial.route){
    const goal=trialGoal(w,p);
    assert.equal(goal.site,site);
    const {x,z}=PLACES[site];
    Object.assign(p,findSpace(w,x,z));
    await p1.act({kind:'aid',action:goal.action});
  }
  const before=restored();
  assert.equal(before.trial.step,before.trial.route.length);
  pump(1);
  const win=p1.view.players.p1;
  assert.equal(win.lastTrial.finish.paid,true);
  assert.ok(win.bag.coin>before.players.p1.bag.coin);
  assert.equal(checkpoint.trial,null);
  assert.deepEqual(checkpoint.players.p1.records,win.records);
  assert.equal(checkpoint.players.p1.bag.coin,win.bag.coin);
  assert.equal(checkpoint.players.p2.bag.coin,before.players.p2.bag.coin);
});
