import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { addPlayer } from '../../../experiments/exile/frontier/simulation.js';
import { openValley } from '../../../experiments/exile/hf/host.js';
import { receiver } from '../../../experiments/exile/frontier/stream.js';
import { store } from '../src/store.mjs';
const hook=registerHooks({ resolve(specifier,context,next){
  if(specifier==='cloudflare:workers')return {url:'data:text/javascript,export class DurableObject {}',shortCircuit:true};
  return next(specifier,context);
} });
const { Valley }=await import('../src/index.mjs').finally(()=>hook.deregister());

test('public construction settles in durable storage before the next periodic checkpoint',async t=>{
  let now=100_000;
  t.mock.method(Date,'now',()=>now);
  const data=new Map();
  const storage={kv:{get:k=>structuredClone(data.get(k)),put:(k,v)=>data.set(k,structuredClone(v)),delete:k=>data.delete(k)},transactionSync:fn=>fn(),setAlarm(){}};
  const ctx={storage,getWebSockets:()=>[],abort:why=>{throw Error(why);}};
  const v=new Valley(ctx,{});
  v.wake=()=>{};v.clock=now;
  v.w=openValley({seed:31,difficulty:'hearth',lived:true});
  addPlayer(v.w,'p1');addPlayer(v.w,'p2');
  function peer(id){
    const receive=receiver();let seq=0,view,reply,saved;
    const socket={readyState:1,serializeAttachment:a=>{saved=a;},deserializeAttachment:()=>saved,send:raw=>{
      const packet=JSON.parse(raw);
      if(['world','state','frame'].includes(packet.type))view=receive(packet);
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
  const restored=()=>store(storage).load();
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
  assert.ok(now<120_000,'periodic save would not yet be due');
});
