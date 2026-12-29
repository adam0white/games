import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, connect, command, tick } from '../experiments/exile/frontier/simulation.js';
import { project, motion, applyMotion } from '../experiments/exile/frontier/protocol.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { event } from '../experiments/exile/frontier/mechanics.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';

const message=x=>JSON.parse(JSON.stringify(x));
test('An unchanged projection transmits an empty delta. Later changes leave previous packets intact.',()=>{
  const w=createWorld({seed:4}),p=addPlayer(w,'p1');
  const stream=downlink(p.id),read=receiver();
  const initial=stream.state(w),snapshot=message(initial);
  const compare=packet=>assert.deepEqual(read(message(packet)),message(project(w,p.id)));
  compare(initial);
  const idle=stream.state(w);
  assert.deepEqual(idle.update,{});
  assert(!idle.world);
  compare(idle);
  const packets=[];
  for(let i=1;i<=36;i++){
    p.practice.skill=i%3===0?undefined:i;
    if(i===6||i===25)p.visited.push(i===6?'mill':'camp');
    event(w,'gather',p,'A changing row '+i,p.id);
    const packet=stream.state(w);
    compare(packet);
    packets.push({packet,value:JSON.stringify(packet)});
  }
  assert.deepEqual(message(initial),snapshot);
  for(const {packet,value} of packets)assert.equal(JSON.stringify(packet),value);
});
test('Compare the client with an independent full projection and uncompressed motion after every packet',()=>{
  const w=createWorld({seed:83,difficulty:'hearth'});
  const p=addPlayer(w,'p1'),stream=downlink(p.id),apply=receiver();
  const q=addPlayer(w,'p2');
  let expected,original=0,transmitted=0;
  function send(full){
    const before=full?{type:'state',world:project(w,p.id)}:motion(w,p.id);
    const prior=JSON.stringify(before);
    if(full)expected=JSON.parse(prior).world;
    else applyMotion(expected,JSON.parse(prior));
    const encoded=JSON.stringify(full?stream.state(w):stream.frame(w));
    assert.ok(!encoded.includes('other-person-secret'));
    original+=prior.length;transmitted+=encoded.length;
    const parsed=apply(JSON.parse(encoded));
    assert.deepEqual(parsed,expected);
  }
  q.story.history.push('other-person-secret');
  send(true);
  for(let t=1;t<=240;t++){
    if(t%7===0)event(w,'dawn',p,'Time '+t);
    if(t===40)connect(w,'p2',false);
    if(t===60)connect(w,'p2',true);
    if(t===120){p.practice.test=3;event(w,'idea',p,'',p.id);}
    if(t===140){delete p.practice.test;event(w,'idea',p,'',p.id);}
    if(t===160){
      for(const x of [p,q])Object.assign(x,ISLANDS.roads.dock);
      assert.ok(command(w,'p1',{kind:'sail',id:'roads'}).ok);
      assert.ok(command(w,'p2',{kind:'join',id:'p1'}).ok);
    }
    if(t===220)connect(w,'p1',false);
    if(t===230)connect(w,'p1',true);
    tick(w,{p1:{x:Math.sin(t*.1),z:-1},p2:{z:-1}});
    if(t%2===0)send(t%10===0);
  }
  assert.ok(transmitted<original*.5,transmitted+' of '+original);
});

test('Every movement frame respects the public fields of a companion',()=>{
  const w=createWorld(),me=addPlayer(w,'p1'),other=addPlayer(w,'p2');
  other.stamina=19.375;other.counterUntil=599;
  const view=message(project(w,me.id)),allowed=Object.keys(view.players.p2);
  const packet=message(motion(w,me.id));
  assert.ok(!packet.rows.find(row=>row[0]==='p2').includes(19.375));
  assert.ok(!packet.rows.find(row=>row[0]==='p2').includes(599));
  applyMotion(view,packet);
  assert.deepEqual(Object.keys(view.players.p2),allowed);
  assert.ok(!('counterUntil' in view.players.p2));
  assert.ok(!('stamina' in view.players.p2));
  assert.equal(view.players.p1.stamina,me.stamina);
});

test('Guard timing stays private on full and sparse frames. Older readers skip the final value',()=>{
  const w=createWorld({seed:42}),p=addPlayer(w,'p1'),friend=addPlayer(w,'p2');
  const stream=downlink(p.id),apply=receiver();
  friend.guardSince=43210;
  const initial=message(stream.state(w));
  const head=apply(initial);
  assert.equal(head.players.p1.guardSince,0);
  assert.ok(!('guardSince' in head.players.p2));
  // Version 10's original reader stops at brand. A trailing value must
  // not shift a field, even on a sparse frame carrying only changed bits.
  const oldKeys='x z yaw speed health stamina block swimming sailing climb aboard mounted horse motion since until attack counterUntil hitAt sheared contactPhase wetness paired returning brand'.split(' ');
  const guardBit=1<<oldKeys.length;
  for(const at of [7,19]){
    w.tick=at;p.block=true;p.guardSince=at;p.stamina=35-at;
    const frame=message(stream.frame(w));
    const row=frame.rows.find(([id])=>id===p.id);
    assert.ok(row[1]&guardBit);
    assert.equal(row.at(-1),at);
    assert.ok(!frame.rows.flat().includes(friend.guardSince));
    if(at===19)assert.deepEqual(row,[p.id,guardBit|1<<5,16,19]);
    const seat=apply(frame).players.p1;
    assert.equal(seat.guardSince,at);
    let i=2;
    oldKeys.forEach((key,index)=>{
      if(row[1]&(1<<index))assert.deepEqual(row[i++],seat[key]);
    });
    assert.equal(i,row.length-1);
    // An older sender leaves the last known start intact.
    const old=message(head);
    old.players.p1.guardSince=3;
    applyMotion(old,{...frame,rows:[[p.id,row[1]^guardBit,...row.slice(2,-1)]]});
    assert.equal(old.players.p1.guardSince,3);
    assert.equal(old.players.p1.stamina,p.stamina);
  }
  const refresh=apply(message(stream.state(w)));
  assert.equal(refresh.players.p1.guardSince,19);
  assert.ok(!('guardSince' in refresh.players.p2));
});

test('Dropped reference state requires a fresh snapshot. Motion never damages the saved reference',()=>{
  const w=createWorld(),p=addPlayer(w,'p1'),stream=downlink(p.id),apply=receiver();
  const head=apply(message(stream.state(w,true)));
  head.players.p1.bag.coin=0;
  tick(w);
  assert.deepEqual(apply(message(stream.state(w))),message(project(w,p.id)));
  tick(w);stream.state(w);
  tick(w);
  assert.equal(apply(message(stream.state(w))),null);
  assert.equal(apply(message(stream.frame(w))),null);
  const fresh=message(stream.state(w,true));
  assert.deepEqual(apply(fresh),message(project(w,p.id)));
  assert.equal(apply(message(stream.frame(w))).tick,w.tick);
});

test('Shared horns and victories carry no other traveller’s story title, private signal or inventory',()=>{
  const w=createWorld({seed:11}),me=addPlayer(w,'p1'),other=addPlayer(w,'p2');
  const stream=downlink(me.id),apply=receiver();
  apply(message(stream.state(w)));
  for(const cue of ['horn','cargo','smoke','bell','rain','cheer','futureCue']){
    event(w,cue,other,'Unshared account of the crown',other.id);
  }
  event(w,'horn',me,'My own decision',me.id);
  event(w,'horn',other,'Wave two');
  event(w,'victory',other,'Captain defeated',other.id,{loot:{secretPrize:12}});
  const update=message(stream.state(w));
  assert.doesNotMatch(JSON.stringify(update),/Unshared account|secretPrize/);
  const read=apply(update);
  assert.deepEqual(read,message(project(w,me.id)));
  assert(read.events.some(e=>e.text==='Wave two'));
  assert(read.events.some(e=>e.text==='My own decision'));
  assert(read.events.some(e=>e.text==='Captain defeated'));
  const peer=project(w,other.id);
  assert.equal(peer.events.at(-1).loot.secretPrize,12);
  assert(peer.events.some(e=>e.kind==='horn'&&e.text==='Unshared account of the crown'));
});
