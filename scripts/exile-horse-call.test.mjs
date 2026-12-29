import assert from 'node:assert/strict';
import test from 'node:test';
import { settle, move, choose, replay } from '../experiments/exile/hf/playback.js';
import { exported, readJourney } from '../experiments/exile/frontier/record.js';
import { addPlayer, command, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { HZ, event } from '../experiments/exile/frontier/mechanics.js';
import { saddleDistance } from '../experiments/exile/frontier/horse-path.js';
import { blocked, depth, distance, DOORS } from '../experiments/exile/frontier/valley.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';

const options={seed:258,difficulty:'hearth'};
const call={kind:'whistle',yaw:0};
const load=s=>readJourney(exported(s.w,s.record));
const open=s=>replay(load(s),async()=>{});
const byChest=()=>{
  const s=settle(options);
  // A single walk from spawn. The direct line just clips a chest corner.
  move(s,28,{x:.77301,z:-.63439});
  return s;
};
function verifyStep(w,from,p){
  const to=p.horse,step=distance(from,to);
  const limit=depth(w,from.x,from.z)>.6?3.2:p.skills.includes('rider')?13.5:10.5;
  assert(step<=limit/HZ+1e-8);
  if(p.horseDue){
    assert(step>0,'the horse must move or end the call');
    assert.equal(to.speed,step*HZ);
  }
  // Independently sample the whole step, including the gaps between the
  // old grid points. Checking just the destination missed corner cuts.
  for(let j=1;j<=24;j++){
    const x=from.x+(to.x-from.x)*j/24,z=from.z+(to.z-from.z)*j/24;
    assert(!blocked(w,x,z,.54),'blocked at '+x+', '+z);
  }
}

test('The camp chest no longer stalls a whistle. Replay keeps the turn and a refused second call',async()=>{
  const s=byChest(),p=s.w.players.p1;
  const first=await choose(s,call);
  assert(first.ok);
  assert.doesNotMatch(first.message,/coming|on the way/);
  assert(!p.horse.speed);
  assert(!(await choose(s,call)).ok);
  for(let i=0;i<35&&p.horseDue;i++){
    const from={...p.horse};
    move(s,1,{});
    verifyStep(s.w,from,p);
    if(i===7){
      const r=await open(s);
      assert.deepEqual(r.w.players.p1.horse,p.horse);
      assert.equal(r.w.players.p1.horseDue,p.horseDue);
      assert(p.horseDue>s.w.tick);
    }
  }
  assert.equal(p.horseDue,0);
  assert.equal(p.horse.speed,0);
  assert(!('horseDetour' in p));
  assert(distance(p,p.horse)<=saddleDistance);
  assert(!p.mounted);
  assert((await choose(s,{kind:'mount'})).ok);
  assert((await open(s)).w.players.p1.mounted);
});

test('A journey saved mid-call on the old grid still replays. The next whistle uses the new path',async()=>{
  const old=byChest(),q=old.w.players.p1;
  // These are the state and decision recorded by the previous build.
  q.horseDue=295;q.horsePath=[];
  event(old.w,'whistle',q,'',q.id);
  old.record.moves.push([0,call,true]);
  const s=await open(old),p=s.w.players.p1;
  move(s,24,{});
  assert.equal(p.horse.speed,0);
  assert(distance(p.horse,{x:-39.24267557617338,z:24.177466562315107})<1e-7);
  const resumed=await open(s),r=resumed.w.players.p1;
  move(resumed,245,{});
  assert.equal(r.horseDue,0);
  assert.deepEqual(r.horse,p.horse);
  assert((await choose(resumed,call)).ok);
  move(resumed,30,{});
  assert(distance(r.horse,r)<=saddleDistance);
  assert.equal(r.horseDue,0);
  assert.deepEqual((await open(resumed)).w.players.p1.horse,r.horse);
  const changed=load(resumed);
  delete changed.record.moves.findLast(row=>row[1]?.kind==='whistle')[1].horseDetour;
  await assert.rejects(replay(changed,async()=>{}),/replay differs/);
});

test('The party host chooses each turn. A companion sees the horse move but receives no path',()=>{
  const w=createWorld(options),p=addPlayer(w,'p1'),friend=addPlayer(w,'p2');
  const send=downlink(friend.id),read=receiver();
  const packet=value=>read(JSON.parse(JSON.stringify(value))).players.p1;
  Object.assign(p,{x:-41,z:15});
  const start={...p.horse};
  assert(command(w,p.id,{...call,horseDetour:false,x:15,z:35}).ok);
  assert.deepEqual(p.horse,start);
  const peer=packet(send.state(w));
  assert(!('horseDetour' in peer||'horsePath' in peer));
  const wake=restore(JSON.stringify(w));
  for(let i=0;i<80&&p.horseDue;i++){
    const from={...p.horse};
    tick(w);tick(wake);
    verifyStep(w,from,p);
    assert.deepEqual(p.horse,wake.players.p1.horse);
    assert.deepEqual(packet(send.frame(w)).horse,p.horse);
  }
  assert(distance(p,p.horse)<=saddleDistance);
  assert.equal(packet(send.state(w)).horseDue,0);
});

test('A trained horse clears the mill yard. A horse crossing open water keeps its swimming pace',()=>{
  for(const [x,z,hx,hz] of [[48.4544,-26.3801,60.5456,-29.6199],[12,0,-13,0]]){
    const w=createWorld(options),p=addPlayer(w,'p1');
    p.skills.push('rider');
    Object.assign(p,{x,z,horse:{x:hx,z:hz}});
    assert(command(w,p.id,call).ok);
    let swam=false;
    for(let i=0;i<180&&p.horseDue;i++){
      const from={...p.horse};
      tick(w);
      verifyStep(w,from,p);
      if(depth(w,from.x,from.z)>.6)swam=true;
    }
    if(z===0)assert(swam);
    assert.equal(p.horseDue,0);
    assert(distance(p,p.horse)<=saddleDistance);
  }
});

test('A blocked horse stops and can be called again. Entering a hall cancels an active call',()=>{
  const w=createWorld(options),p=addPlayer(w,'p1');
  Object.assign(p,{x:-46,z:27,horse:{x:-45,z:16}});
  assert(command(w,p.id,call).ok);
  w.built.house=1;
  tick(w);
  assert.equal(p.horseDue,0);
  assert.match(w.events.findLast(e=>e.kind==='mount').text,/stopped/);
  w.built.house=0;
  assert(command(w,p.id,call).ok);
  tick(w);
  assert(p.horse.speed>0);
  p.x=DOORS.mine.x;p.z=DOORS.mine.z;
  assert(command(w,p.id,{kind:'enter',id:'mine'}).ok);
  assert.equal(p.horseDue,0);
  assert(!('horseDetour' in p));
  assert.equal(p.horse.speed,0);
  assert.deepEqual(p.horsePath,[]);
  assert(restore(JSON.stringify(w)));
});
