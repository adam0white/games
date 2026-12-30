import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../experiments/kitchen/vendor/r187/three.module.js';
import { animal, animate, dispose } from '../experiments/exile/frontier/art/index.js';
import { createBridge, FORMAT } from '../experiments/exile/frontier/unity/bridge.js';
import { preferUnity, autoQuality } from '../experiments/exile/frontier/unity/display.js';

test('start light on an unknown phone and respect connection and quality choices',()=>{
  const desktop={choice:'auto',wasm:true,cpus:8,quality:'full'};
  assert.equal(preferUnity(desktop),true);
  assert.equal(autoQuality(false,8), 'full');
  assert.equal(autoQuality(true,8,8), 'full');
  assert.equal(autoQuality(true,8), 'light');
  assert.equal(autoQuality(true,4,8), 'light');
  for(const change of [{choice:'three'},{quality:'light'},{cpus:4},{memory:2},
    {connection:{saveData:true}},{connection:{effectiveType:'3g'}},{portal:true},{wasm:false}])
    assert.equal(preferUnity({...desktop,...change}),false);
  assert.equal(preferUnity({...desktop,choice:'unity',quality:'light'}),true);
  assert.equal(preferUnity({...desktop,choice:'unity',wasm:false}),false);
});

// Fixed protocol fixtures, independent of the receiver. A mesh with no
// lights uses a 45-word camera header and a 61-word material definition.
function stage(object){
  const view=createBridge(T),camera=new T.PerspectiveCamera(62,1.8,.05,500),scene=new T.Scene();
  scene.add(object);
  const frame=()=>{
    const packet=view.frame(scene,camera,{shadowMap:{enabled:true}},'high');
    const words=new Uint32Array(packet.slice().buffer);
    assert.equal(words[0],0x414c4403);
    assert.equal(words[0],FORMAT);
    assert.equal(words[3],2);
    return words.slice(45);
  };
  return {frame,view};
}

test('Unity can reuse a visible object after hiding it but cannot reuse released geometry',()=>{
  const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
  const {frame,view}=stage(mesh);
  const first=frame();
  assert.equal(view.info.meshes,1);
  assert.equal(first[61],5);
  const id=first[62];
  assert.deepEqual([...frame()],[7,id]);
  mesh.visible=false;
  assert.equal(frame().length,0);
  mesh.visible=true;
  assert.deepEqual([...frame()],[7,id]);
  mesh.position.set(3,5,-9);
  const pose=frame();
  assert.equal(pose[0],5);
  assert.deepEqual([...new Float32Array(pose.buffer,7*4,3)],[3,5,9]);
  mesh.visible=false;
  for(let i=0;i<120;i++)frame();
  const removed=frame();
  assert.equal(removed[0],6);
  mesh.visible=true;
  const next=frame();
  assert.equal(view.info.meshes,1);
  assert.notEqual(next[62],id);
});

test('a distant horse changes detail, keeps moving and reappears using the same mesh',()=>{
  const horse=animal('horse',{seed:'p2'}),{frame,view}=stage(horse);
  const g=horse.children.find(o=>o.isSkinnedMesh).geometry;
  horse.position.z=-6;
  frame();
  const near=[g.drawRange.start,g.drawRange.count];
  horse.position.z=-56;
  const far=frame();
  assert.equal(far[0],5);
  assert.deepEqual([...far.slice(4,6)],[0,g.userData.silhouette]);
  assert(far[5]>0&&far[5]<near[1]);
  assert.equal(view.info.meshes,0);
  animate(horse,{speed:6.5,mounted:true,time:.05,dt:.05});
  const gait=frame();
  assert.deepEqual(gait.slice(0,17),far.slice(0,17));
  assert.notDeepEqual(gait.slice(17),far.slice(17));
  horse.visible=false;
  assert.equal(frame().length,0);
  horse.visible=true;
  assert.deepEqual([...frame()],[7,far[1]]);
  horse.position.z=-6;
  assert.deepEqual([...frame().slice(4,6)],near);
  assert.equal(view.info.meshes,0);
  dispose(horse);
});

test('wind updates positions only, a colour or index change refreshes the whole mesh',()=>{
  const geo=new T.PlaneGeometry(1,1);
  geo.attributes.position.setUsage(T.DynamicDrawUsage);
  geo.index.setUsage(T.DynamicDrawUsage);
  geo.setDrawRange(0,3);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial());
  const {frame}=stage(mesh),initial=frame();
  assert.equal(initial[64]&16,16);
  assert.equal(initial[61+17],3,'only the indexed prefix is resident');
  const id=initial[62];
  geo.attributes.position.setXYZ(1,4,5,6);
  geo.attributes.position.needsUpdate=true;
  const gust=frame();
  assert.deepEqual([...gust.slice(0,3)],[8,id,3]);
  assert.deepEqual([...new Float32Array(gust.buffer,10*4,3)],[4,5,-6]);
  assert.deepEqual([...gust.slice(16)],[7,id]);
  geo.setDrawRange(0,6);
  const wider=frame();
  assert.equal(wider[0],5);
  assert.equal(wider[17],4);
  geo.attributes.uv.setXY(0,.4,.6);
  geo.attributes.uv.needsUpdate=true;
  assert.equal(frame()[3]&1,1);
  geo.index.needsUpdate=true;
  assert.equal(frame()[3]&1,1);
});

test('a moving or recoloured instance is never mistaken for a stationary one',()=>{
  const batch=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),2);
  const {frame}=stage(batch);
  frame();
  assert.equal(frame()[0],7);
  batch.setMatrixAt(1,new T.Matrix4().makeTranslation(1,2,3));
  assert.equal(frame()[0],5);
  assert.equal(frame()[0],7);
  batch.setColorAt(1,new T.Color(0x558844));
  assert.equal(frame()[0],5);
  assert.equal(frame()[0],7);
});

test('rain and footprint triangles skip spare capacity and preserve their active draw range',()=>{
  const geo=new T.BufferGeometry(),capacity=1536;
  const p=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  const c=new T.BufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',p);geo.setAttribute('color',c);
  const {frame}=stage(new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true})));
  geo.setDrawRange(0,6);
  const first=frame().slice(61);
  assert.equal(first[0],5);
  assert.equal(first[5],6);
  assert.deepEqual([...first.slice(17,19)],[384,384]);
  assert.deepEqual([...first.slice(24+384*18,24+384*18+6)],[0,2,1,3,5,4]);
  p.setXYZ(389,1,2,3);p.needsUpdate=true;
  c.setXYZW(389,.25,.5,.75,1);c.needsUpdate=true;
  geo.setDrawRange(0,390);
  const larger=frame();
  assert.equal(larger[3]&1,1);
  assert.deepEqual([...larger.slice(17,19)],[768,768]);
  const values=new Float32Array(larger.buffer);
  assert.deepEqual([...values.slice(24+389*3,24+390*3)],[1,2,-3]);
  const rgba=24+768*3+389*15+3;
  assert.deepEqual([...values.slice(rgba,rgba+4)],[.25,.5,.75,1]);
  geo.setDrawRange(0,384);
  const smaller=frame();
  assert.equal(smaller[3]&1,0);
  assert.equal(smaller[5],384);
  p.needsUpdate=true;
  const moved=frame();
  assert.equal(moved[0],8);
  assert.equal(moved[2],768);
  geo.setDrawRange(0,capacity);
  assert.equal(frame()[17],capacity);
  geo.setDrawRange(0,6);
  assert.equal(frame()[17],384);
  geo.setDrawRange(6,6);
  const offset=frame();
  assert.deepEqual([...offset.slice(4,6)],[6,6]);
  assert.equal(offset[17],capacity);
});
