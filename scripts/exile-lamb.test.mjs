import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, createWorld, command, tick, restore, connect } from '../experiments/exile/frontier/simulation.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { context, interactions, lambName } from '../experiments/exile/frontier/life.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { project, motion } from '../experiments/exile/frontier/protocol.js';
import { bearing, distance, deltaAngle, blocked } from '../experiments/exile/frontier/valley.js';
import { animal, animate, dispose } from '../experiments/exile/frontier/art/index.js';

const field=()=>createWorld({seed:7,difficulty:'hearth'});
const lamb=w=>w.herds.find(a=>a.id==='a1');
function visit(w,p,npc,key,topic){
  const {x,z}=residentSpot(w,npc);
  Object.assign(p,{x,z});
  const scene=conversation(w,p,npc,context(w,p),topic);
  const choice=scene.choices.find(q=>q.key===key).id;
  const result=command(w,p.id,{kind:'choice',npc,choice});
  assert.ok(result.ok,result.message);
  return result.message;
}
function advance(w,count,inputs){
  for(let i=0;i<count;i++){
    tick(w,inputs);
    const a=lamb(w);
    assert.ok(!blocked(w,a.x,a.z,.39));
  }
}

test('a quiet visitor can bring the cottage lamb to their sleeve and walk her toward the fold',()=>{
  const w=field(),p=addPlayer(w,'p1'),a=lamb(w);
  Object.assign(p,{x:-101,z:53});
  advance(w,54);
  assert.ok(distance(a,p)>.8&&distance(a,p)<1.15,'stop within reach');
  assert.equal(a.speed,0);
  assert.ok(Math.abs(deltaAngle(a.yaw,bearing(a,p)))<.01);
  assert.ok(Math.sin(bearing(p,a)-p.yaw)>.6,'visible beside the shield');
  const x=a.x;
  advance(w,12,{p1:{x:-1}});
  assert.ok(a.x<x-.6,'follow at walking pace');
  advance(w,30);
  assert.ok(distance(a,p)<1.15);
  const saved=restore(JSON.stringify(w));
  for(const v of [w,saved]){
    Object.assign(v.players.p1.horse,{x:p.x,z:p.z});
    assert.ok(command(v,'p1',{kind:'mount'}).ok);
    advance(v,18);
    assert.ok(distance(lamb(v),v.players.p1)>2.5,'step away from a rider');
  }
  assert.deepEqual(lamb(saved),a);
});

test('the cottage wall screens a visitor from the flock',()=>{
  const w=field(),p=addPlayer(w,'p1'),alone=structuredClone(w);
  Object.assign(p,{x:-95,z:49});
  assert.ok(!blocked(w,p.x,p.z,.34)&&distance(lamb(w),p)<5);
  advance(w,60);advance(alone,60);
  assert.deepEqual(lamb(w),lamb(alone));
});

test('the blue knot stays on her head through shearing and a reduced motion greeting',()=>{
  const model=animal('sheep',{seed:'a1',blueEar:true});
  try{
    assert.equal(model.children.length,1);
    const [mesh]=model.children,{color,skinIndex}=mesh.geometry.attributes;
    const head=mesh.skeleton.getBoneByName('head');
    let blue=0;
    for(let i=0;i<color.count;i++)if(color.getZ(i)>color.getX(i)*3){
      assert.equal(mesh.skeleton.bones[skinIndex.getX(i)],head);blue++;
    }
    assert.ok(blue>0);
    animate(model,{action:'graze',time:3});
    const neck=mesh.skeleton.getBoneByName('neck'),grazing=neck.rotation.x;
    animate(model,{action:'nuzzle',sheared:true,reduced:true,time:3});
    assert.ok(grazing-neck.rotation.x>1);
    assert.equal(mesh.skeleton.getBoneByName('fleece').scale.x,0);
  }finally{dispose(model);}
});

test('a visitor arriving after the wagon leaves can still meet her near Oda',()=>{
  const w=field(),p=addPlayer(w,'p1'),a=lamb(w);
  advance(w,420);
  const {x,z}=residentSpot(w,'oda');
  Object.assign(p,{x,z});
  advance(w,72);
  assert.ok(distance(p,a)<1.15);
});

test('Oda’s names are personal. The walk, shearing and regrowth are shared',()=>{
  const w=field(),a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  for(const p of [a,b])visit(w,p,'mara','grain');
  const other=structuredClone(w);
  visit(w,a,'oda','0','personal');
  visit(w,b,'oda','1','personal');
  for(const v of [w,other]){
    Object.assign(v.players.p1,{x:-101,z:53});
    Object.assign(v.players.p2,{x:-93,z:53});
    advance(v,48);
  }
  assert.deepEqual(w.herds,other.herds);
  assert.deepEqual(motion(w,'p2'),motion(other,'p2'));
  assert.ok(lamb(w).x<-99,'equal distance favours the first seat');
  connect(w,a.id,false);
  Object.assign(b,{x:-98,z:53});
  advance(w,24);
  assert.ok(distance(lamb(w),b)<1.15,'a departing player releases her attention');
  connect(w,a.id,true);
  Object.assign(a,{x:b.x,z:b.z});
  const label=(v,p)=>interactions(v,p).find(q=>q.kind==='shear'&&q.id==='a1')?.label;
  const first=project(w,a.id),second=project(w,b.id);
  assert.match(label(first,first.players.p1),/magistrate/i);
  assert.match(label(second,second.players.p2),new RegExp(b.title));
  assert.ok(!JSON.stringify(second).toLowerCase().includes('magistrate'));
  assert.equal(second.players.p1.story.ties,undefined);
  const heir={story:{generation:2,ties:{oda:{first:0}}}};
  assert.equal(lambName(heir,lamb(w)),'');
  const shear={kind:'shear',id:'a1'},before=a.bag.wool,otherWool=b.bag.wool;
  assert.ok(command(w,a.id,shear).ok);
  assert.equal(command(w,b.id,shear).ok,false);
  assert.equal(a.bag.wool,before+2);
  assert.equal(b.bag.wool,otherWool);
  assert.equal(label(w,b),undefined);
  assert.equal(lamb(w).sheared,w.day+3);
  assert.deepEqual(restore(JSON.stringify(w)).herds,w.herds);
});
