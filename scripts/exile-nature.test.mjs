// Acceptance tests for The Jay's Orchard. Check proximity and rewards through
// real commands, and the points of contact on the rendered skeleton itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Raycaster, Scene, Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { createWorld, addPlayer, command, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { interactions, context } from '../experiments/exile/frontier/life.js';
import { SPAWN, ground, blocked, roadDistance, geography, distance, bearing } from '../experiments/exile/frontier/valley.js';
import { jayReserved } from '../experiments/exile/frontier/nature-sites.js';
import { createOrchard, advanceOrchard, validOrchard, jayPrompt, tendOrchard,
  jayPose, jaySites, orchardReport } from '../experiments/exile/frontier/nature-jays.js';
import { jays } from '../experiments/exile/frontier/art/jays.js';

const [grey,dark]=jaySites();
const visitor=place=>({online:true,health:100,speed:0,...place});
const beside=q=>({x:q.x,z:q.z+1.12});
const field=(seed=42)=>({tick:0,day:1,dayTime:0,dayLength:6000,seed,season:'spring',weather:'clear',
  players:{p1:visitor(grey.watch)},orchard:createOrchard(seed),built:{},regrow:{}});
const move=(p,q)=>Object.assign(p,{x:q.x,z:q.z});

function steps(w,n){
  for(let i=0;i<n;i+=4){
    w.tick+=4;w.dayTime+=4;
    advanceOrchard(w);
  }
}
function dawn(w,weather='clear'){
  w.tick+=6000-w.dayTime;w.day++;w.dayTime=0;
  w.weather=weather;advanceOrchard(w);
}

test('Exile jays have two open approaches from roads and six protected plots',()=>{
  for(const seed of [0,7,42,0xffffffff]){
    const w=field(seed);
    const nodes=geography(seed).nodes;
    assert.ok(!nodes.some(p=>jayReserved(p.x,p.z)));
    for(const site of jaySites()){
      assert.ok(blocked(w,site.x,site.z));
      const {watch}=site;
      assert.ok(roadDistance(watch.x,watch.z)<.5);
      for(const q of site.plots){
        assert.ok(blocked(w,q.x,q.z));
        const d=distance(watch,q);
        for(let n=0;n<=d-1;n+=.19){
          const x=watch.x+(q.x-watch.x)*n/d,z=watch.z+(q.z-watch.z)*n/d;
          assert.ok(!blocked(w,x,z,.35),'approach to '+q.id+' on '+seed);
          assert.ok(ground(x,z,seed)>.47);
        }
      }
    }
  }
});

test('Exile all six cache sites clear the shoulder of an observer facing the old oak',()=>{
  for(const site of jaySites()){
    const {watch}=site,yaw=bearing(watch,site);
    const c=Math.cos(yaw),s=Math.sin(yaw);
    for(const [offset,trail] of [[.95,4.72],[.63,6.31]]){
      // Project each plot past a body 80 cm wide. The wider field of
      // view in portrait cannot help if the player hides the last hop.
      const x=offset*c-trail*s,z=offset*s+trail*c;
      for(const q of site.plots){
        const u=q.x-watch.x-x,v=q.z-watch.z-z;
        const clearance=Math.abs(x*v-z*u)/Math.hypot(u,v);
        assert.ok(clearance>.4,q.id+' at '+offset);
      }
    }
  }
});

test('Exile jays flee a runner without teleporting or leaving a phantom acorn',()=>{
  const w=field(),g=w.orchard.grey,site=grey;
  steps(w,120);
  assert.equal(g.stage,'forage');
  const q=site.plots[g.slot],spot=beside(q);
  const runner=w.players.p2=visitor(spot);
  runner.speed=7.5;
  const a=jayPose(w,site,{},w.tick+4);
  steps(w,4);
  const b=jayPose(w,site);
  assert.equal(g.stage,'alarm');
  assert.ok(validOrchard(w));
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<1e-7);
  assert.ok(b.carry&&b.wing>.85);
  assert.equal(jayPrompt(w,runner),null);
  assert.ok(!tendOrchard(w,runner,q.id).ok);
  steps(w,24);
  assert.ok(jayPose(w,site).crest>.9);
  steps(w,24);
  assert.ok(jayPose(w,site).y>ground(site.x,site.z,w.seed)+3);
  runner.online=false;
  steps(w,396);
  assert.equal(g.stage,'cache');
  assert.equal(g.beds.filter(Boolean).length,0);
  assert.equal(w.orchard.dark.stage,'roost');
});

test('Exile jays keep facing the cache through both hops in each clearing',()=>{
  const w=field();
  for(const site of jaySites())for(const [slot,plot] of site.plots.entries()){
    Object.assign(w.orchard[site.id],{slot,stage:'forage'});
    for(const seconds of [4.8,5.1,5.3,5.6,5.9]){
      const bird=jayPose(w,site,{},20*seconds);
      const target=Math.atan2(plot.x-bird.x,plot.z-bird.z);
      assert.ok(Math.cos(target-bird.yaw)>.998,`${plot.id} at ${seconds}s`);
    }
  }
});

test('Exile a jay waits for a living observer, daylight and a break in the storm',()=>{
  const w=field(),p=w.players.p1;
  w.dayTime=4000;
  steps(w,352);
  assert.equal(w.orchard.grey.stage,'roost');
  dawn(w,'storm');
  steps(w,352);
  assert.equal(w.orchard.grey.stage,'roost');
  dawn(w);
  p.health=0;
  steps(w,352);
  // Dawn may have started a visit before the observer fell. No one
  // should be able to protect a cache after an interrupted descent.
  assert.ok(!['cache','forage'].includes(w.orchard.grey.stage));
  p.health=100;move(p,grey.watch);
  steps(w,380);
  assert.equal(w.orchard.grey.stage,'cache');
});

test('Exile the feather precedes the prompt. Two observers share the action and wood through sleep and restore',()=>{
  let w=createWorld({seed:7,difficulty:'hearth'});
  const a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  move(a,grey.watch);
  const q=grey.plots[w.orchard.grey.slot],action={kind:'orchard',id:q.id};
  const initial=a.bag.herb+b.bag.herb;
  for(let i=0;i<230;i++)tick(w);
  assert.ok(!interactions(w,a).some(o=>o.kind==='orchard'));
  assert.equal(w.orchard.grey.stage,'forage');
  move(a,beside(q));move(b,beside(q));
  assert.equal(jayPrompt(w,a),null);
  assert.ok(!command(w,a.id,action).ok);
  const mid=restore(JSON.stringify(w));
  for(let i=0;i<60;i++){tick(w);tick(mid);}
  assert.deepEqual(mid.orchard,w.orchard);
  assert.equal(w.orchard.grey.stage,'cache');
  assert.ok(interactions(w,a).some(o=>o.kind==='orchard'&&o.id===q.id));
  for(const bad of [{mounted:true},{swimming:true},{aboard:'p1'},{health:0},{online:false},
    {block:true},{until:w.tick+42},{work:{key:1}},{x:1024}]){
    const before=JSON.stringify(w.orchard);
    assert.ok(!tendOrchard(w,{...a,...bad},q.id).ok);
    assert.equal(JSON.stringify(w.orchard),before);
  }
  assert.ok(!command(w,a.id,{...action,id:'dark2'}).ok);
  assert.ok(command(w,a.id,{...action,reward:'coin',amount:999}).ok);
  assert.ok(!command(w,b.id,action).ok);
  assert.equal(a.bag.herb+b.bag.herb,initial+1);
  assert.equal(a.bag.coin,b.bag.coin);
  assert.deepEqual(context(w,a).orchard,{guarded:1,saplings:0,trees:0});
  function sleep(){
    for(const p of Object.values(w.players))move(p,SPAWN);
    for(let i=0;i<30;i++)tick(w);
    const day=w.day;
    assert.ok(command(w,'p1',{kind:'rest'}).ok);
    assert.ok(command(w,'p2',{kind:'rest'}).ok);
    assert.equal(w.day,day+1);
    w=restore(JSON.stringify(w));
  }
  while(w.day<5)sleep();
  assert.deepEqual(orchardReport(w),{guarded:0,saplings:0,trees:1});
  const wood=w.players.p2.bag.wood;
  for(const p of Object.values(w.players))move(p,beside(q));
  assert.equal(jayPrompt(w,w.players.p2)?.kind,'gather');
  assert.ok(command(w,'p2',action).ok);
  assert.ok(!command(w,'p1',action).ok);
  assert.equal(w.players.p2.bag.wood,wood+2);
  sleep();
  move(w.players.p1,beside(q));
  assert.ok(!command(w,'p1',action).ok);
  sleep();
  move(w.players.p1,beside(q));
  assert.ok(command(w,'p1',action).ok);
});

test('Exile first rain advances germination once. Six planted oaks fit one bounded shared record',()=>{
  const w=field(),p=w.players.p1;
  for(const s of [grey,dark]){
    const ids=new Set();
    w.weather=s===grey?'rain':'clear';
    for(let i=0;i<3;i++){
      move(p,s.watch);
      steps(w,304);
      const g=w.orchard[s.id],q=s.plots[g.slot];
      move(p,beside(q));
      assert.equal(jayPrompt(w,p)?.kind,'guard');
      assert.equal(tendOrchard(w,p,q.id).reward,'herb');
      assert.ok(validOrchard(w));ids.add(q.id);
    }
    assert.equal(ids.size,3);
  }
  const snapshot=JSON.stringify(w.orchard);
  steps(w,424);
  assert.equal(JSON.stringify(w.orchard),snapshot);
  assert.deepEqual(orchardReport(w),{guarded:6,saplings:0,trees:0});
  dawn(w);
  assert.deepEqual(orchardReport(w),{guarded:3,saplings:3,trees:0});
  dawn(w,'rain');
  assert.deepEqual(orchardReport(w),{guarded:0,saplings:6,trees:0});
  dawn(w);
  assert.deepEqual(orchardReport(w),{guarded:0,saplings:3,trees:3});
  dawn(w);
  assert.deepEqual(orchardReport(w),{guarded:0,saplings:0,trees:6});
  assert.ok(validOrchard(w));
  assert.ok(JSON.stringify(w.orchard).length<=512);
});

test('Exile malformed orchards fail before restore',()=>{
  const w=createWorld({seed:1});
  addPlayer(w,'p1');
  const original=JSON.stringify(w);
  assert.ok(validOrchard(restore(original)));
  for(const mutation of [
    o=>delete o.grey,o=>o.grey.slot=3,o=>o.dark.stage='growing',o=>o.grey.since=1,
    o=>o.dark.beds.push(null),o=>o.dark.beds[0]={day:2,wet:true,last:0},
    o=>o.dark.beds[0]={day:1,wet:false,last:1},o=>o.dark.abort=1,
    o=>o.dark.beds[o.dark.slot]={day:1,wet:true,last:0},o=>o.more={}
  ]){
    const bad=JSON.parse(original);
    mutation(bad.orchard);
    assert.equal(validOrchard(bad),false);
    assert.throws(()=>restore(JSON.stringify(bad)));
  }
});

const at=node=>node.getWorldPosition(new Vector3());
function wingSpan(group){
  const mesh=group.children[0];
  mesh.skeleton.update();
  let left=0,right=0;
  const p=new Vector3();
  for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    mesh.getVertexPosition(i,p);
    left=Math.min(left,p.x);right=Math.max(right,p.x);
  }
  return right-left;
}
function inspect(tree){
  let triangles=0;
  tree.traverse(node=>{
    assert.ok(node.matrixWorld.elements.every(Number.isFinite));
    if(!node.geometry)return;
    const {attributes,index}=node.geometry,n=attributes.position.count;
    assert.ok(index.array.every(i=>i<n));
    for(const attr of Object.values(attributes)){
      assert.equal(attr.count,n);
      assert.ok(attr.array.every(Number.isFinite));
      if(attr.isFloat16BufferAttribute)assert.ok(attr.array.every(x=>(x&0x7c00)!==0x7c00));
    }
    triangles+=index.count/3;
  });
  return triangles;
}

test('Exile jay takes the actual nut from its perch and places it in the middle of every ring',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(57,1.6,.08,140);
  const w=field(7),stage=jays(scene,w.seed);
  const frame=(p,seconds,opts={})=>{
    w.tick=Math.round(20*seconds);
    camera.position.set(p.x,ground(p.x,p.z,w.seed)+1.7,p.z+2);
    stage.update(w,p,camera,seconds,.016,'full',{paused:true,...opts});
    scene.updateMatrixWorld(true);
  };
  const release=new Set();
  try{
    for(const s of jaySites())for(let i=0;i<3;i++){
      const g=w.orchard[s.id];
      g.stage='forage';g.slot=i;g.since=0;
      frame(s.watch,2.05);
      const jay=scene.getObjectByName('Eurasian jay');
      const cargo=jay.getObjectByName('cargo');
      const nut=scene.getObjectByName('Acorn');
      const perch=at(nut);
      const folded=wingSpan(jay);
      const tree=scene.getObjectByName(s.name);
      const origin=at(jay);origin.y+=.072;
      const ray=new Raycaster(origin,new Vector3(0,-1,0),0,.19);
      const twig=ray.intersectObject(tree.getObjectByName('Forked oak'))[0];
      assert.ok(twig&&Math.abs(twig.distance-.072)<.012);
      ray.ray.origin.copy(perch);
      const wood=ray.intersectObject(tree.getObjectByName('Forked oak'))[0];
      assert.ok(wood&&wood.distance>.012&&wood.distance<.022,'the acorn must rest on bark');
      assert.ok(nut.visible);
      frame(s.watch,2.1);
      assert.equal(cargo.scale.x,1);
      assert.ok(!nut.visible&&perch.distanceTo(at(cargo))<.004,'missing the branch');
      let open=0;
      for(const t of [3.35,3.5,3.7,4.1]){
        frame(s.watch,t);
        open=Math.max(open,wingSpan(jay));
      }
      assert.ok(open>.61&&open>folded*2.15,'wings should open to carry the bird');
      frame(s.watch,8.8);
      assert.equal(cargo.scale.x,0);
      assert.ok(nut.visible&&at(cargo).distanceTo(at(nut))<.004,'losing the seed above the moss');
      assert.ok(distance(at(cargo),s.plots[i])<.007);
      assert.ok(!scene.getObjectByName('Barred feather').visible);
      frame(s.watch,11.55);
      const feather=scene.getObjectByName('Barred feather');
      assert.ok(feather.visible);
      assert.ok(distance(at(feather),s.plots[i])<.18);
      g.stage='cache';
      frame(s.watch,11.6,{reduced:true});
      const paused=at(cargo);
      frame(s.watch,11.6,{reduced:true});
      assert.deepEqual(at(cargo),paused);
      assert.ok(inspect(tree)+inspect(scene.getObjectByName('The Jay’s Orchard'))<22000);
    }
    const found=new Set();
    scene.traverse(node=>{
      if(node.isSkinnedMesh)found.add(node.skeleton);
      if(node.geometry){
        release.add(node.geometry);
        node.geometry.addEventListener('dispose',()=>assert.ok(release.delete(node.geometry)));
      }
    });
    assert.equal(found.size,1,'share the bird across both clearings');
    w.orchard.grey.beds=Array.from({length:3},()=>({day:1,wet:true,last:0}));
    w.orchard.grey.stage='roost';
    for(const season of ['winter','autumn','spring','summer']){
      w.season=season;
      for(const day of [1,2,3,4,9]){
        w.day=day;
        frame(grey.watch,60);
        assert.ok(inspect(scene.getObjectByName(grey.name))<22000);
      }
    }
    frame({x:4096,z:0},61);
    assert.ok(scene.children.every(n=>!n.visible));
  }finally{
    stage.dispose();
    assert.equal(scene.children.length,0);
    assert.equal(release.size,0);
  }
});
