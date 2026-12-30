import test from 'node:test';
import assert from 'node:assert/strict';
import { controls } from '../experiments/exile/frontier/input.js';
import { HZ, PARTY_DAY, intent, move, moveHero } from '../experiments/exile/frontier/mechanics.js';
import { addPlayer, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { distance, blocked, activeBuildings } from '../experiments/exile/frontier/valley.js';
import { recordedIntent } from '../experiments/exile/frontier/record.js';
import { RoomClient } from '../experiments/exile/frontier/room.js';
import { training } from '../experiments/exile/frontier/training.js';
import { fresh, learning, openValley } from '../experiments/exile/hf/host.js';

const start={seed:87201,difficulty:'road'};
const point=({x,z})=>({x,z});
function clearStep(w,a,b,input){
  const dx=b.x-a.x,dz=b.z-a.z;
  assert(dx*input.x+dz*input.z>0);
  assert.equal(b.speed,distance(a,b)*HZ);
  for(let j=1;j<=32;j++)assert(!blocked(w,a.x+dx*j/32,a.z+dz*j/32,.34));
}

// Use D through the field controller. Keep the camera at the third seat's initial yaw.
for(const [edition,rules] of [['2.2',{lived:true}],['2.3',learning],['2.4',fresh]])test(
  edition+(edition==='2.2'?' keeps its original blocked step and reversal':' clears the south tent after a stop'),t=>{
  const w=openValley({...start,...rules,...(edition==='2.2'?{}:{dayLength:PARTY_DAY})});
  const p=addPlayer(w,'p3'),canvas=Object.assign(new EventTarget(),{style:{},firstElementChild:{style:{}}});
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{getElementById:()=>canvas});
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  const control=controls({canvas,enabled:()=>true,canFire:()=>true,unlock(){},settings:{get:()=> '0'}});
  control.align(p.yaw);
  const key=(code,down)=>window.dispatchEvent(Object.assign(new Event(down?'keydown':'keyup'),{code}));
  const read=()=>control.read(w,p,1/60,false);
  const walk=()=>tick(w,{p3:read()});
  key('KeyD',true);
  for(let i=0;i<15;i++)walk();
  key('KeyD',false);
  const at=point(p);
  assert(distance(p,{x:-32.881439,z:27.838092})<1e-6);
  for(let i=0;i<10;i++)walk();
  assert.equal(distance(p,at),0);
  key('KeyD',true);
  const input=intent(read());
  const client=Object.assign(new RoomClient({id:p.id},{}),{online:true,space:w,input});
  const preview=point(client.local(1/HZ,0));
  assert.equal(distance(p,at),0);
  walk();
  assert(distance(p,preview)<1e-8);
  if(edition!=='2.2'){
    clearStep(w,at,p,input);
    if(edition==='2.3')assert(Math.abs(distance(at,p)-.202149)<1e-6);
    for(let i=0;i<39;i++){
      const from=point(p);
      walk();
      if(edition==='2.4')clearStep(w,from,p,input);
    }
    assert(distance(at,p)>4,'keep walking past the corner');
  }else{
    for(let i=0;i<39;i++)walk();
    assert.equal(distance(at,p),0);
    key('KeyD',false);key('KeyA',true);walk();
    assert(Math.abs(distance(at,p)-.215845)<1e-6);
  }
});

function walker(dayLength,rules=fresh){
  const w=createWorld({...start,full:true,...rules,dayLength});
  const p=addPlayer(w,'p6');
  p.training=training(p.story.generation);
  return {w,p};
}

// Seat 6 at the west tent after five 2.8 m loops of check-real-day.mjs.
// Its original input moved the body 0 mm in the first 1.4 s.
for(const day of [6000,12000])test('2.3 west tent clears 5 cm by the first 100 ms sample on a '+day+' tick day',()=>{
  const {w,p}=walker(day,learning);
  const at={x:-40.39020858327783,z:23.119877841277795};
  const input=intent({x:.42443671255779947,z:-.5516026715342761});
  Object.assign(p,at);
  for(let i=0;i<2;i++){
    const from=point(p);
    moveHero(w,p,input);
    clearStep(w,from,p,input);
  }
  assert(Math.abs(distance(p,at)-.055352)<1e-6);
});

const south=w=>activeBuildings(w).find(b=>b.site==='camp'&&b.kind==='tent'&&b.z>30);
for(const rules of [learning,fresh])test('Head-on presses, guarded and occupied travellers, horses and other bodies stay blocked on HF '+rules.hf,()=>{
  const {w,p}=walker(undefined,rules);
  const tent=south(w);
  const x=Math.sin(tent.angle),z=Math.cos(tent.angle);
  const side=intent({x:.99,z:.12});
  const direct=[1,.15].map(a=>recordedIntent({x:-a*x,z:-a*z}));
  for(const extra of [{},{health:0},{mounted:true},{duel:'p2'},{until:4,motion:'strike'},{until:4,motion:'roll',dodgeX:side.x,dodgeZ:side.z}]){
    const r=extra.mounted?.57:.34,d=tent.depth/2+r+.001;
    const at={x:tent.x+x*d,z:tent.z+z*d};
    assert(!blocked(w,at.x,at.z,r));
    for(const input of Object.keys(extra).length?[side]:[intent({x:-x,z:-z}),...direct,{...side,block:true},{...side,aim:true}]){
      const q={...p,...extra,...at,horse:{...p.horse}};
      moveHero(w,q,input);
      assert.equal(distance(q,at),0);
    }
    assert.equal(move(w,{...at},side.x*.2,side.z*.2,r),false);
  }
});

test('2.3 keeps a legal axis step and leaves swimmers alone',()=>{
  const {w,p}=walker(undefined,learning);
  const at={x:-32.88143850364123,z:27.838092012004772};
  Object.assign(p,at);
  moveHero(w,p,intent({x:1,z:-.1}));
  assert.equal(p.x,at.x);
  assert(p.z<at.z-.02);
  w.flood=6;
  Object.assign(p,at);
  moveHero(w,p,intent({x:.99,z:.2}));
  assert(p.swimming);
  assert.equal(distance(p,at),0);
});

test('In the 2.3 layout a slide cannot enter the chest beside the west tent',()=>{
  const {w,p}=walker(undefined,learning);
  const at={x:-39.093710297675166,z:23.748231854999357};
  assert(!blocked(w,at.x,at.z,.34));
  assert(blocked(w,-39.005,23.574,.34));
  Object.assign(p,at);
  moveHero(w,p,intent({x:-.13052619222,z:-.99144486137}));
  assert.equal(distance(p,at),0);
});
