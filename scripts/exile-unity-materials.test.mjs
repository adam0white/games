// Exercise the live materials and hooks without an editor or a GPU.
// Numeric kinds and offsets form the binary contract with LandFinish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../experiments/kitchen/vendor/r187/three.module.js';
import { classify } from '../experiments/exile/frontier/unity/classify.js';
import { createWorld, addPlayer } from '../experiments/exile/frontier/simulation.js';
import { atmosphere } from '../experiments/exile/frontier/sky.js';
import { seaMap, ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { plan } from '../experiments/exile/frontier/interior.js';
import { soil } from '../experiments/exile/frontier/art/soil.js';
import { highlands } from '../experiments/exile/frontier/art/highlands.js';
import { brush, groveMaterial } from '../experiments/exile/frontier/art/grove-material.js';
import { windMaterial } from '../experiments/exile/frontier/art/canopy.js';
import { burnished } from '../experiments/exile/frontier/art/finish.js';
import { workshop, exposure } from '../experiments/exile/frontier/art/surfaces.js';
import { waterMaterial } from '../experiments/exile/frontier/art/water-material.js';
import { seaSurface } from '../experiments/exile/frontier/art/sea-surface.js';
import { signals } from '../experiments/exile/frontier/art/soundings.js';
import { interior } from '../experiments/exile/frontier/art/interior.js';
import { ripples } from '../experiments/exile/frontier/art/leaping.js';
import { particles } from '../experiments/exile/frontier/art/particles.js';
import { dispose } from '../experiments/exile/frontier/art/rig.js';

const seed=87201;
const holder=value=>({value});
function inspect(material,kind,object={}){
  const info={kind:-1,values:new Float32Array(48),textures:[null,null,null,null]};
  classify(object,material,info);
  if(kind!==undefined)assert.equal(info.kind,kind,material.name||material.type);
  assert.ok(info.values.every(Number.isFinite));
  for(const texture of info.textures)if(texture){
    const {width,height,data}=texture.image;
    assert.ok(width>0&&height>0);
    assert.equal(data.BYTES_PER_ELEMENT,1);
    assert.ok([1,2,3,4].includes(data.length/(width*height)));
  }
  return info;
}

test('Camera, season and rain update the sky and terrain without recompiling',()=>{
  const w=createWorld({seed}),p=addPlayer(w,'p1');
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.075,510);
  camera.position.set(p.x,3,p.z);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const sky=atmosphere(scene,seed),land=soil(seed),peaks=highlands(seed);
  const dome=scene.children.find(o=>o.material?.uniforms?.cloud);
  try{
    const spring=sky.update(w,p,camera,3,'river','full',null,null,false);
    land.update(w,spring);peaks.update(w,spring);
    const first=inspect(land.material,3),blue=inspect(dome.material,10);
    assert.equal(first.values[4],0);
    assert.equal(first.textures[2],blue.textures[0]);
    assert.equal(inspect(peaks.mesh.material,4).values[0],49);
    Object.assign(w,{weather:'storm',season:'winter',dayTime:3500});
    const night=sky.update(w,p,camera,6,'river','high',null,null,false);
    land.update(w,night);peaks.update(w,night);
    const wet=inspect(land.material,3),dark=inspect(dome.material,10);
    assert.equal(wet.textures[0],first.textures[0]);
    assert.deepEqual(Array.from(wet.values.slice(4,6)),[1,1]);
    assert.ok(dark.values[1]<blue.values[1]);
    assert.equal(dark.values[0],6);
    assert.equal(inspect(peaks.mesh.material,4).values[0],29);
    sky.update(w,p,camera,9,'river','high',null,null,true);
    assert.equal(inspect(dome.material,10).values[0],0,'reduced motion disables rain rings');
    const wood=workshop();
    exposure(scene,w,.4);wood.onBeforeRender({},scene);
    assert.equal(inspect(wood,5).values[0],1);
    wood.onBeforeRender({},new T.Scene());
    assert.equal(inspect(wood,5).values[0],0);
  }finally{land.dispose();peaks.dispose();sky.dispose();}
});

test('Instanced vegetation follows hands, feet, wind and the camera',()=>{
  const vars={
    clock:holder(.5),gust:holder(1),walker:holder(new T.Vector3(-21,-18,1)),
    pluck:holder(new T.Vector4(1,2,3,4)),sightline:holder(new T.Vector3(3,2,1)),
    rime:holder(.5),shed:holder(.25),brushPen:holder(brush())
  };
  const tree=groveMaterial(vars,true),grass=groveMaterial(vars,false);
  const crown=windMaterial(vars.clock,vars.gust,vars.sightline),flower=windMaterial(vars.clock,vars.gust);
  try{
    assert.equal(inspect(tree,6).values[2],.25);
    assert.deepEqual(Array.from(inspect(grass,7).values.slice(4,7)),[-21,-18,1]);
    assert.equal(inspect(crown,8).values[14],1);
    vars.clock.value=19;vars.pluck.value.z=-2;vars.sightline.value.z=7;
    assert.equal(inspect(flower,9).values[0],19);
    assert.equal(inspect(grass,7).values[10],-2);
    assert.equal(inspect(tree,6).values[14],7);
    assert.equal(inspect(crown,8).values[14],7);
  }finally{
    for(const m of [tree,grass,crown,flower])m.dispose();
    vars.brushPen.value.dispose();
  }
});

test('Bridge piers, swimmers and boats keep the original chart coordinates',t=>{
  const splash=ripples(holder(.5)),shore=brush(),wave=brush(),water=waterMaterial(shore,wave),u=water.uniforms;
  try{
    u.piers.value.set(7,2,9,1.5);
    u.craft.value[0].set(-14,-7,0,-1);
    u.craft.value[3].set(22,31,2,3);
    u.traces.value=4;
    const first=inspect(water,11);
    assert.equal(first.values[19],4);
    assert.deepEqual(Array.from(first.values.slice(24,32)),[7,2,9,1.5,-14,-7,0,-1]);
    assert.equal(first.values[41],31);
    u.traces.value=0;
    assert.equal(inspect(water,11).values[19],0);
    assert.equal(inspect(splash,16).values[0],.5);
  }finally{splash.dispose();water.dispose();shore.dispose();wave.dispose();}
  const w=createWorld({seed}),scene=new T.Scene(),map=seaMap(seed);
  const camera=new T.PerspectiveCamera(),p={...ISLANDS.roads.launch};
  camera.position.set(p.x,7,p.z);
  const sea=seaSurface(scene,map,seed);
  try{
    const ship=new T.Group();ship.position.set(4082,1,-9);
    ship.userData={sloop:true,speed:6};
    sea.update(w,p,camera,1,'high',{actors:new Map([['ship',ship]])});
    const scope=inspect(scene.children.find(o=>o.material?.uniforms?.depthMap).material,12);
    assert.equal(scope.values[19],1);
    assert.deepEqual(Array.from(scope.values.slice(28,30)),[-14,-9]);
    assert.equal(scope.values[31],6);
    assert.equal(scope.textures[0].image.width,512);
  }finally{sea.dispose();}
  const root=new T.Group(),show=signals(root,map),found=new Set();
  t.after(()=>dispose(root));
  show(1,{signals:['light'],lit:{power:.5}});
  root.traverseVisible(o=>{if(o.material)found.add(inspect(o.material,undefined,o).kind);});
  assert.ok(found.has(17)&&found.has(18));
});

test('Indoor cutaway, lamp glow and unlit marks keep separate materials',t=>{
  const room=interior(plan(seed,'inn')),found=new Set();
  t.after(()=>dispose(room));
  room.traverse(o=>{if(o.material)found.add(inspect(o.material,undefined,o).kind);});
  assert.ok(found.has(13)&&found.has(15));
  const walls=room.getObjectByName('Walls and furnishings'),lights=room.getObjectByName('Lights');
  assert.equal(inspect(walls.material,13).values[3],0);
  assert.equal(inspect(lights.material,13).values[3],1);
  inspect(burnished,0);
  const paint=new T.MeshLambertMaterial({vertexColors:true});
  const ink=new T.MeshBasicMaterial({vertexColors:true,alphaTest:.5,fog:false});
  t.after(()=>{paint.dispose();ink.dispose();});
  inspect(paint,1);
  assert.deepEqual(Array.from(inspect(ink,2).values.slice(0,4)),[0,0,.5,1]);
});

test('Soft particles follow the drawing buffer and lens on resize',()=>{
  const scene=new T.Scene(),cloud=particles(scene,()=>.5);
  const camera=new T.PerspectiveCamera(60,1,.1,50);
  let height=360;
  const stub={getDrawingBufferSize:v=>v.set(640,height)};
  const points=scene.children.find(o=>o.isPoints);
  try{
    points.onBeforeRender(stub,scene,camera);
    const first=inspect(points.material,14).values[0];
    height*=2;
    points.onBeforeRender(stub,scene,camera);
    assert.equal(inspect(points.material,14).values[0],2*first);
  }finally{cloud.dispose();}
});
