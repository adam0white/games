// CPU checks for geometry and scene state. Rendering and lighting still need
// WebGL. No screenshot library, DOM or saved game is needed for these tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Matrix4, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { person, animal, setGear, prop, sizes, animate, dispose } from '../experiments/exile/frontier/art/index.js';
import { effects } from '../experiments/exile/frontier/art/effects.js';
import { motion } from '../experiments/exile/frontier/art/rig.js';
import { seasons } from '../experiments/exile/frontier/art/seasons.js';
import { canopy } from '../experiments/exile/frontier/art/canopy.js';
import { fauna } from '../experiments/exile/frontier/art/fauna.js';
import { billStrike } from '../experiments/exile/frontier/art/river.js';
import { habitats } from '../experiments/exile/frontier/art/habitats.js';
import { Form } from '../experiments/exile/frontier/art/forms.js';
import { brass, costume } from '../experiments/exile/frontier/art/cloth.js';
import { brooch } from '../experiments/exile/frontier/art/pins.js';
import { cast } from '../experiments/exile/frontier/story/people.js';
import { BOAR_HIT_RADIUS, boarNext, boarRun, boarSites } from '../experiments/exile/frontier/boar-sites.js';
import { ARK_Z, keyPlots, keySpot } from '../experiments/exile/frontier/key-sites.js';
import { interior } from '../experiments/exile/frontier/art/interior.js';
import { needle } from '../experiments/exile/frontier/art/needle.js';
import { waters, sloop } from '../experiments/exile/frontier/art/waters.js';
import { TIDE_X, TIDE_LIMIT, ISLANDS, SLOOP_SEATS, canFloat, canSail, coastPoint, seaAt,
  seaBlocked, seaFloor, seaFlow, seaMap, seaWalkable, tideLevel } from '../experiments/exile/frontier/tidewater.js';
import { seaRoute } from '../experiments/exile/frontier/sea-chart.js';
import { fleet, navigate, withinLine } from '../experiments/exile/frontier/navigation.js';
import { seaPeople } from '../experiments/exile/frontier/story/straits.js';
import { NEEDLE_ROUTE, NEEDLE_BELL, needleBlocked, needleSection, needleFloor, needleNext, needleOccludes, NEEDLE_SPIRES, needleView } from '../experiments/exile/frontier/needle.js';
import { height, inside, plan } from '../experiments/exile/frontier/interior.js';
import { OFFSETS, stationPoint, geography, floorAt, PLACES, BUILDINGS, GRAIN_CART, bearing, deltaAngle, ground, blocked, bank, riverX, riverWidth, distance } from '../experiments/exile/frontier/valley.js';
import { brandArc, throwBrand, canThrow, flyBrand } from '../experiments/exile/frontier/defence.js';
import { addPlayer, createWorld } from '../experiments/exile/frontier/simulation.js';
import { event } from '../experiments/exile/frontier/mechanics.js';
import { millPower } from '../experiments/exile/frontier/millrace.js';
import { workStation } from '../experiments/exile/frontier/vaults.js';
import { wayfarer } from '../experiments/exile/frontier/wayfarers.js';
import { TRADES } from '../experiments/exile/frontier/guilds.js';
import { goods } from '../experiments/exile/frontier/progress.js';
import { groundTiles } from '../experiments/exile/frontier/art/contours.js';
import { terrainMap } from '../experiments/exile/frontier/art/terrain-map.js';
import { PATHS, roadDistance, waterLevel } from '../experiments/exile/frontier/valley.js';
import { atmosphere } from '../experiments/exile/frontier/sky.js';
import { landscape } from '../experiments/exile/frontier/land.js';
import { wilderness } from '../experiments/exile/frontier/wild.js';
import { gather, workStep } from '../experiments/exile/frontier/life.js';

function finiteGeometry(root) {
  let triangles=0;
  root.traverse(node=>{
    if(!node.geometry)return;
    const {attributes,index}=node.geometry;
    for(const [key,a] of Object.entries(attributes)){
      assert.ok(a.array.every(Number.isFinite),node.name+' · '+key);
      if(a.isFloat16BufferAttribute)assert.ok(a.array.every(v=>(v&0x7c00)!==0x7c00),node.name+' · '+key+' half');
      assert.equal(a.count,attributes.position.count);
    }
    if(index){
      const n=attributes.position.count;
      assert.equal(index.count%3,0);
      assert.ok(index.array.every(i=>i<n),node.name+' index');
      triangles+=index.count/3;
    }
    if(node.isSkinnedMesh){
      const {skinIndex,skinWeight}=attributes;
      assert.ok(skinIndex.array.every(i=>i<node.skeleton.bones.length));
      let err=0;
      for(let i=0;i<skinWeight.count;i++){
        const sum=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i);
        err=Math.max(err,Math.abs(sum-1));
      }
      assert.ok(err<1e-6,'joint weights must sum to one');
    }
  });
  return triangles;
}

function update(root,state) {
  animate(root,state);
  root.updateMatrixWorld(true);
  root.traverse(node=>{
    assert.ok(node.matrixWorld.elements.every(Number.isFinite),node.name+' transform');
    if(node.isSkinnedMesh)node.skeleton.update();
  });
}

function vertexBounds(root) {
  const box=new Box3(),v=new Vector3();
  root.traverse(node=>{
    if(!node.isMesh)return;
    for(let i=0;i<node.geometry.attributes.position.count;i++){
      box.expandByPoint(node.getVertexPosition(i,v).applyMatrix4(node.matrixWorld));
    }
  });
  return box;
}
const at=(root,key)=>root.getObjectByName(key).getWorldPosition(new Vector3());

test('Exile each keeper and successor can be recognised by a different enamel pin',()=>{
  const marks=new Set(),names=new Set();
  for(let generation=1;generation<=8;generation++){
    const castAtHome=cast({seed:'Greywood',generation,endings:{},decisions:{}});
    for(const npc of castAtHome){
      const p=costume(npc),g=new Form();
      assert.ok(p.pin,npc.name);
      brooch(g,p,brass);
      assert.ok(g.xyz.every(Number.isFinite)&&g.color.every(Number.isFinite),npc.name);
      // Compare wire contours alone, excluding placement, build and dye.
      const mark=JSON.stringify(p.pin.lines);
      assert.ok(!marks.has(mark),'duplicate pin for '+npc.name);
      marks.add(mark);names.add(npc.name);
    }
  }
  assert.equal(names.size,64);
  assert.equal(costume({role:'hero',name:'Mara'}).pin,undefined);
});

test('Exile trade packs switch the visible stock in place, keep a strap grip and empty after sale',()=>{
  const camera=new PerspectiveCamera(58,1,.07,180);
  for(const trade of TRADES){
    const spec=wayfarer(7,trade),actor=person(spec),mesh=actor.children[0],g=mesh.geometry;
    const build=costume(spec).build;
    assert.equal(actor.children.length,1);
    assert.ok(finiteGeometry(actor)>0);
    const empty=g.index.array.slice(0,g.drawRange.count),variants=new Set();
    for(const [i,freight] of goods.entries()){
      update(actor,{time:1+i,action:'walk',speed:1.76,stride:i*.13,freight});
      assert.equal(mesh.geometry,g);
      assert.ok(g.drawRange.count>empty.length&&g.drawRange.count<8000*3);
      let top=0;
      for(let k=0;k<g.drawRange.count;k++)top=Math.max(top,g.index.getX(k));
      variants.add(top);
      const grip=[-1,1].map(s=>{
        const point=new Vector3(s*.129*build,s<0?.071:.105,.175);
        return actor.getObjectByName('chest').localToWorld(point).distanceTo(at(actor,'palm'+s));
      });
      assert.ok(Math.min(...grip)<.002,spec.name+' should be holding the strap');
      const version=g.index.version,n=g.drawRange.count;
      update(actor,{time:2+i,action:'talk',freight});
      assert.equal(g.index.version,version,'no geometry upload while carrying the same stock');
      camera.position.z=43;camera.updateMatrixWorld();
      mesh.onBeforeRender(null,null,camera);
      assert.ok(g.drawRange.count<n);
      camera.position.z=3;camera.updateMatrixWorld();
      mesh.onBeforeRender(null,null,camera);
      assert.equal(g.drawRange.count,n,'a closer camera must not expose the other parcels');
    }
    assert.equal(variants.size,goods.length);
    update(actor,{time:42,action:'idle',freight:null});
    assert.deepEqual(g.index.array.slice(0,g.drawRange.count),empty);
    dispose(actor);
  }
});

test('Exile trouser legs stay covered by the riding coat when the knee rises',()=>{
  const actor=person({role:'carter',seed:'person7'}),mesh=actor.children[0];
  for(const action of ['walk','run','sit'])for(const stride of [0,.37,.87]){
    update(actor,{time:1+stride,action,stride});
    for(const s of [-1,1]){
      const hip=actor.getObjectByName('hip'+s);
      const centre=hip.localToWorld(new Vector3(0,-.197,0));
      const start=hip.localToWorld(new Vector3(0,-.197,.25));
      const cast=new Raycaster(start,centre.clone().sub(start).normalize(),0,.25*mesh.scale.x);
      // The trouser surface is 10–11 cm from the thigh axis. The coat
      // must be the nearer surface from outside, even mid-stride.
      const hit=cast.intersectObject(mesh,false)[0];
      assert.ok(hit&&hit.point.distanceTo(centre)>.128*mesh.scale.x,action+' '+stride);
    }
  }
  dispose(actor);
});

test('Exile face profiles change the portrait while preserving grip, silhouette budget and eyelid closure',()=>{
  const actor=person({seed:'kir',sex:'male',skin:4,hair:0,style:'shaved',beard:true,weapon:'sword'});
  const original=actor.children[0].geometry;
  const widths=[],heights=[];
  let hand;
  for(const face of [0,1,2,3,4,5,0]){
    setGear(actor,{face});
    update(actor,{action:'strike',phase:.4,contactPhase:.4,time:1.5});
    const mesh=actor.children[0],geo=mesh.geometry;
    assert.equal(actor.children.length,1);
    assert.equal(geo.index.count,original.index.count);
    const {position,skinIndex}=geo.attributes;
    if(face===0)assert.deepEqual(position.array,original.attributes.position.array);
    hand??=at(actor,'weapon');
    assert.ok(at(actor,'weapon').distanceTo(hand)<1e-6);
    const head=mesh.skeleton.bones.indexOf(actor.getObjectByName('head'));
    const box=new Box3(),v=new Vector3();
    for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===head)box.expandByPoint(v.fromBufferAttribute(position,i));
    widths[face]=box.max.x-box.min.x;
    heights[face]=box.max.y-box.min.y;
    update(actor,{action:'sleep',time:2.5});
    // A closed eye used to show a strip of white above a detached lash.
    // Measure exposed eye height in the head's local frame, after skinning.
    const eye=actor.getObjectByName('eyes'),socket=actor.getObjectByName('socket');
    const ids=[eye,socket].map(b=>mesh.skeleton.bones.indexOf(b));
    box.makeEmpty();
    for(let i=0;i<position.count;i++)if(ids.includes(skinIndex.getX(i))){
      const point=mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
      box.expandByPoint(mesh.skeleton.bones[head].worldToLocal(point));
    }
    assert.ok(box.max.y>box.min.y&&box.max.y-box.min.y<.0007);
  }
  assert.ok(heights[4]>heights[5]+.037,'long and round must read at portrait distance');
  assert.ok(widths[2]>widths[4]+.015);
  assert.equal(new Set(heights.map((y,i)=>Math.round(y/widths[i]*1000))).size,6);
  dispose(actor);
});

test('Exile the decoded Blender surfaces close across the midline and keep outward normals',async()=>{
  const {unpack}=await import('../experiments/exile/frontier/art/sculpture.js');
  const file=await import('../experiments/exile/frontier/art/facial-surface.js');
  const signed=[];
  for(const [count,encoded,z0] of [[file.count,file.encoded,0],
    [file.streetCount,file.streetEncoded,0],[file.mountCount,file.mountEncoded,1]]){
    const {rows,index,n}=unpack(count,encoded,z0);
    const positions=[];
    for(const {x,y,z} of rows){
      assert.ok(x>=0);
      positions.push(new Vector3(x,y,z));
      if(x)positions.push(new Vector3(-x,y,z));
    }
    assert.equal(positions.length,n);
    // Verify the actual packed model. A sound source still breaks if
    // quantisation welds different surface points or loses a seam vertex.
    const edges=new Map(),ab=new Vector3(),ac=new Vector3();
    let volume=0;
    for(let i=0;i<index.length;i+=3){
      const a=index[i],b=index[i+1],c=index[i+2];
      const normal=ab.subVectors(positions[b],positions[a]).cross(ac.subVectors(positions[c],positions[a]));
      assert.ok(normal.lengthSq()>0,'collapsed face');
      volume+=positions[a].dot(normal)/6;
      for(const [u,v] of [[a,b],[b,c],[c,a]]){
        const id=n*Math.min(u,v)+Math.max(u,v);
        // One directed use of each side and one opposite return.
        const bit=u>v?1:2,used=edges.get(id)??0;
        assert.equal(used&bit,0,'duplicate edge');
        edges.set(id,used|bit);
      }
    }
    assert.ok([...edges.values()].every(v=>v===3),'boundary edge');
    assert.equal(n-edges.size+index.length/3,2);
    assert.ok(volume>0);
    signed.push(volume);
  }
  assert.ok(Math.abs(signed[0]/signed[1]-1)<.027,'inconsistent head size between detail levels');
  assert.ok(signed[2]>signed[0]*3,'horse muzzle and skull occupy a larger volume than the rider');
});

test('Exile horse eyes sit on the cheeks and both close during a blink',()=>{
  const horse=animal('horse',{seed:'Rouan'}),mesh=horse.children[0],geo=mesh.geometry;
  const head=horse.getObjectByName('head'),camera=new PerspectiveCamera(43,1,.01,150);
  const eyes=[-1,1].map(s=>horse.getObjectByName('eye'+s));
  const see=distance=>{
    camera.position.z=distance;camera.updateMatrixWorld(true);
    mesh.onBeforeRender(null,null,camera);
  };
  update(horse,{time:.64,reduced:true});
  see(2.5);
  const near={...geo.drawRange};
  assert.ok(near.start>0&&finiteGeometry(horse));
  for(const s of [-1,1]){
    const ray=new Raycaster(new Vector3(.43*s,.0176,.1512).applyMatrix4(head.matrixWorld),
      new Vector3(-s,0,0).transformDirection(head.matrixWorld));
    const hits=ray.intersectObject(mesh,false);
    assert.ok(hits.length>=2);
    const bone=hit=>mesh.skeleton.bones[geo.attributes.skinIndex.getX(hit.face.a)].name;
    assert.equal(bone(hits[0]),'eye'+s);
    const cheek=hits.find(h=>bone(h)==='head');
    assert.ok(cheek&&cheek.distance-hits[0].distance<.023,'eye floats away from cheek');
  }
  let low=1,open=0;
  for(let frame=0;frame<161;frame++){
    animate(horse,{time:frame/24});
    low=Math.min(low,eyes[0].scale.y);
    open=Math.max(open,eyes[0].scale.y);
    assert.equal(eyes[0].scale.y,eyes[1].scale.y);
  }
  assert.ok(low<.25&&open>.995);
  see(85);
  assert.equal(geo.drawRange.start,0);
  assert.ok(geo.drawRange.count<near.count*.71);
  see(2.5);
  assert.deepEqual(geo.drawRange,near);
  dispose(horse);
});

test('Exile a portrait ray hits the iris, closed lid and distant face in the correct order',()=>{
  // Use intersections against the deformed mesh. A shrinking eye alone
  // would still expose the bright centre through a gap between the lids.
  const camera=new PerspectiveCamera(38,1,.01,100);
  for(let face=0;face<6;face++){
    const options={face,seed:'p'+(face+1),beard:false,style:'shaved',sex:face%2?'female':'male'};
    const actor=person(options),p=costume(options),mesh=actor.children[0],head=actor.getObjectByName('head');
    const geometry=mesh.geometry;
    function view(distance){
      camera.position.z=distance;camera.updateMatrixWorld(true);
      mesh.onBeforeRender(null,null,camera);
    }
    function hit(x,y){
      const ray=new Raycaster(new Vector3(x,y,.427).applyMatrix4(head.matrixWorld),
        new Vector3(0,0,-1).transformDirection(head.matrixWorld));
      const point=ray.intersectObject(mesh,false)[0];
      assert.ok(point,'a hole in face '+face);
      return {joint:mesh.skeleton.bones[geometry.attributes.skinIndex.getX(point.face.a)].name,
        z:head.worldToLocal(point.point).z};
    }
    const iris=.034*p.eyes;
    update(actor,{action:'idle',time:.67});
    view(1.5);
    const near={...geometry.drawRange};
    assert.ok(near.start>0&&near.count<33000);
    const tip=hit(0,.069).z;
    for(const s of [-1,1])assert.equal(hit(iris*s,.107).joint,'eyes');
    update(actor,{action:'idle',time:(9.76-p.phaseOffset)%4.79});
    for(const s of [-1,1])assert.equal(hit(iris*s,.107).joint,'head');
    view(95);
    assert.equal(geometry.drawRange.start,0);
    assert.ok(geometry.drawRange.count<near.count*.6);
    assert.ok(Math.abs(tip-hit(0,.069).z)<.01,'silhouette changed at the nose');
    for(const s of [-1,1])assert.equal(hit(iris*s,.107).joint,'head');
    view(1.5);
    assert.deepEqual(geometry.drawRange,near);
    dispose(actor);
  }
});

test('Exile both irises stay visible when a narrow face looks sideways',()=>{
  // Ivo and Oda had matching narrow orbital profiles. One iris disappeared
  // under the nearer edge of the sclera at the limit of a sideways glance.
  const first=cast({seed:'Greywood',generation:1,endings:{},decisions:{}});
  for(const id of ['ivo','oda']){
    const spec=first.find(c=>c.id===id),p=costume(spec),actor=person(spec);
    const mesh=actor.children[0],head=actor.getObjectByName('head');
    const {skinIndex}=mesh.geometry.attributes;
    const iris=mesh.skeleton.bones.indexOf(actor.getObjectByName('eyes'));
    update(actor,{action:'idle',time:(9.76-p.phaseOffset)%4.79+.781});
    const ray=new Raycaster();
    for(const s of [-1,1]){
      ray.ray.origin.set(.034*p.eyes*s,.107,.427).applyMatrix4(head.matrixWorld);
      ray.ray.direction.set(0,0,-1).transformDirection(head.matrixWorld);
      const hit=ray.intersectObject(mesh,false)[0];
      assert.equal(skinIndex.getX(hit.face.a),iris,id+' iris '+s);
    }
    dispose(actor);
  }
});

test('Exile guild carriers keep the lip colour off the chin and upper lip shadow off the nose',()=>{
  const actor=person({...wayfarer(87201,'joiner'),face:0,skin:1,beard:false});
  const head=actor.getObjectByName('head'),mesh=actor.children[0];
  update(actor,{action:'idle',time:0,reduced:true});
  const direction=new Vector3(0,0,-1).transformDirection(head.matrixWorld);
  // Interpolate the colour that reaches the fragment. Vertices alone
  // missed one broad red patch underneath the mouth of the coarse head.
  const colour=mesh.geometry.attributes.color;
  function green(y){
    const start=head.localToWorld(new Vector3(.004,y,.36));
    const hit=new Raycaster(start,direction).intersectObject(mesh,false)[0];
    const {a,b,c}=hit.face,t=hit.barycoord;
    return colour.getY(a)*t.x+colour.getY(b)*t.y+colour.getY(c)*t.z;
  }
  const skin=green(.074);
  assert.ok(green(.036)<.25*skin,'readable mouth seam');
  assert.ok(green(.024)>.7*skin,'chin');
  assert.ok(green(.046)>.7*skin,'below the nose');
  dispose(actor);
});

test('Exile a close friend can bring bad news without smiling, even with motion reduced',()=>{
  const actor=person({role:'carter',seed:'mara'});
  const mouth=actor.getObjectByName('smile'),brow=actor.getObjectByName('brow1');
  const pose=(mood,time,reduced)=>{
    update(actor,{action:'talk',dialogue:true,task:'haul',distance:2,dt:1/15,time,reduced,mood,tie:'friend'});
    return [mouth.position.y,brow.position.y,brow.rotation.z];
  };
  for(const reduced of [false,true]){
    for(const time of [.2,1.2,2.4]){
      const warm=pose('welcome',time,reduced),worried=pose('concern',time,reduced);
      assert.ok(warm[0]-worried[0]>.005,'the mouth follows the subject before the friendship');
      assert.ok(worried[2]<warm[2]-.09,'raise the inside of each brow');
    }
  }
  assert.deepEqual(pose('concern',3,true),pose('concern',15,true));
  dispose(actor);
});

test('Exile the carter gestures without opening a gap at the sleeve and can hold a quiet pose',()=>{
  const actor=person({role:'carter',seed:'mara'}),mesh=actor.children[0];
  const chest=actor.getObjectByName('chest'),jaw=actor.getObjectByName('jaw');
  const state={action:'talk',dialogue:true,task:'haul',distance:2.25,dt:1/15};
  let open=0,shut=1,first,travel=0;
  for(let i=0;i<=75;i++){
    update(actor,{...state,time:i/15});
    const palm=chest.worldToLocal(at(actor,'palm-1'));
    first??=palm;
    open=Math.max(open,jaw.rotation.x);shut=Math.min(shut,jaw.rotation.x);
    travel=Math.max(travel,palm.distanceTo(first));
    if(i%15)continue;
    // Inside the shoulder line the background must stay covered, even as
    // the actor raises their elbow to lift the coil.
    const direction=new Vector3(0,0,-1).transformDirection(chest.matrixWorld);
    for(const s of [-1,1])for(const dx of [.158,.179,.2,.221]){
      const origin=chest.localToWorld(new Vector3(s*dx,.181,.34));
      const ray=new Raycaster(origin,direction,0,.39);
      assert.ok(ray.intersectObject(mesh,false).length,dx+' at '+i);
    }
  }
  assert.ok(open-shut>.046&&travel>.18);
  update(actor,{...state,time:5.079,reduced:true});
  const anchor=at(actor,'palm-1'),angle=jaw.rotation.x;
  update(actor,{...state,time:8.79,reduced:true});
  assert.ok(anchor.distanceTo(at(actor,'palm-1'))<1e-5);
  assert.equal(jaw.rotation.x,angle);
  assert.equal(actor.getObjectByName('socket').scale.y,1);
  dispose(actor);
});

test('Exile outfits stay on one skeleton and retire old equipment on a change',()=>{
  const actor=person({seed:'Cora',sex:'female',style:'braid',weapon:'sword'});
  const old=actor.children[0];
  assert.equal(actor.children.length,1);
  assert.ok(finiteGeometry(actor)>0);
  update(actor,{action:'idle',drawn:false});
  assert.ok(at(actor,'weapon').distanceTo(at(actor,'sheath'))<.001);
  update(actor,{action:'walk',drawn:true,time:.42});
  assert.ok(at(actor,'weapon').distanceTo(at(actor,'sheath'))>.28);
  let disposed=0;
  old.geometry.addEventListener('dispose',()=>disposed++);
  setGear(actor,{weapon:'sword'});
  assert.equal(disposed,0);
  setGear(actor,{weapon:'longbow',armor:'mail',hat:'hood',cape:true});
  assert.equal(disposed,1);
  assert.equal(actor.children.length,1);
  assert.notEqual(actor.children[0],old);
  assert.ok(finiteGeometry(actor)>0);
  update(actor,{action:'bow',phase:.68,contactPhase:.68});
  assert.ok(at(actor,'nock').distanceTo(at(actor,'weapon'))>.48);
  assert.ok(at(actor,'nock').distanceTo(at(actor,'hand-1'))<.15);
  dispose(actor);
});

test('Exile strike reaches the centre line on the authority contact tick across wind-ups',()=>{
  const actor=person({weapon:'sword'});
  for(const [weapon,min] of [['sword',1.77],['spear',2.51],['dagger',1.22]]){
    setGear(actor,{weapon});
    for(const hit of [.4,.63]){
      update(actor,{action:'strike',phase:hit,contactPhase:hit});
      // Check the actual skinned tip, including bind matrices and gear offsets.
      const mesh=actor.children[0],tip=new Vector3(),v=new Vector3();
      for(let i=0;i<mesh.geometry.attributes.position.count;i++) {
        mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
        if(v.z>tip.z)tip.copy(v);
      }
      assert.ok(tip.z>min&&Math.abs(tip.x)<.34&&tip.y>.84&&tip.y<1.63,weapon+' '+tip.toArray());
    }
  }
  dispose(actor);
});

test('Exile fingers close around the hilt, follow the return cut and reopen for speech',()=>{
  const hero=person({weapon:'sword',shield:true});
  const palm=hero.getObjectByName('palm-1');
  const hand=()=>palm.localToWorld(new Vector3(0,0,1)).sub(at(hero,'palm-1'));
  const shaft=()=>hero.getObjectByName('weapon').localToWorld(new Vector3(0,0,1)).sub(at(hero,'weapon'));
  for(const combo of [1,2,3]){
    const prev=palm.quaternion.clone();
    for(let i=0;i<=100;i++){
      update(hero,{action:'strike',phase:i/100,combo,drawn:true});
      assert.ok(at(hero,'palm-1').distanceTo(at(hero,'weapon'))<.0001);
      assert.ok(at(hero,'palm1').distanceTo(at(hero,'shield'))<.0001);
      assert.ok(hand().dot(shaft())>.65,'the hilt entered the back of the hand');
      if(i)assert.ok(palm.quaternion.angleTo(prev)<.4,'the grip flipped while crossing the centre line');
      prev.copy(palm.quaternion);
    }
  }
  const closed=at(hero,'indexTip-1').distanceTo(at(hero,'palm-1'));
  update(hero,{action:'talk',time:1.68,drawn:false});
  assert.ok(at(hero,'indexTip-1').distanceTo(at(hero,'palm-1'))>closed+.014);
  setGear(hero,{weapon:'staff',shield:false});
  update(hero,{action:'idle',drawn:true});
  const heel=hero.getObjectByName('weapon').localToWorld(new Vector3(0,-.911,0));
  assert.ok(Math.abs(heel.y)<.018,'the staff should rest on the ground');
  dispose(hero);
});

test('Exile work, rest, riding and civilian poses keep finite joints and share the saddle motion',()=>{
  const hero=person({weapon:'hammer',armor:'plate',shield:true});
  const horse=animal('horse');
  for(const action of ['sit','swim','carry','roll','work','fish','kneel','climb','talk','parry','sleep','fall']){
    for(const phase of [0,.44,1])update(hero,{action,phase,time:phase});
  }
  let saddle;
  for(const speed of [0,1.67,3.1,4.81,8]){
    const state={action:'ride',speed,time:4.61,mounted:true};
    update(hero,state);update(horse,state);
    const separation=at(hero,'root').y-at(horse,'root').y;
    saddle??=separation;
    assert.ok(Math.abs(separation-saddle)<.005);
  }
  dispose(hero);dispose(horse);
  for(const [role,task] of Object.entries({carter:'haul',ferryman:'fish',miller:'mill',smith:'smelt',
    scribe:'fletch',king:'trade',shepherd:'shear',healer:'gather'})){
    const actor=person({role});
    update(actor,{action:'idle',time:.79,distance:8,task});
    assert.equal(actor.children.length,1);
    assert.ok(finiteGeometry(actor)>0);
    const bounds=vertexBounds(actor);
    assert.ok(bounds.min.y>-.13&&bounds.max.y>1.47,role+' '+bounds.min.y);
    update(actor,{action:'talk',time:2.74,distance:2,tie:'friend',task});
    dispose(actor);
  }
  for(const kind of ['fish','heron','bird','sheep','wolf','dog','deer']){
    const actor=animal(kind);
    assert.ok(finiteGeometry(actor)>0);
    for(const action of ['idle','graze','run','fly','sit','strike','sleep']){
      update(actor,{action,time:.52,phase:.61});
    }
    dispose(actor);
  }
});

test('Exile settlements, field stages and opening choices construct complete geometry',()=>{
  function model(kind,opts={}) {
    const obj=prop(kind,{seed:'camp',site:'camp',...opts});
    update(obj,{time:3.57});
    const n=finiteGeometry(obj);
    assert.ok(n>0,kind);
    dispose(obj);
    return n;
  }
  for(const kind of Object.keys(sizes)){
    const ordinary=model(kind);
    if(['tower','field','forge','clinic','granary','house','levee'].includes(kind)){
      assert.ok(model(kind,{rank:3})>ordinary,kind+' rank');
    }
  }
  assert.ok(model('field',{stage:'bare'})<model('field',{stage:'ripe'}));
  assert.notEqual(model('bridge',{broken:true}),model('bridge'));
  const endings=['cart','grain','case'].map(opening=>model('cart',{opening}));
  assert.equal(new Set(endings).size,3);
  const keep=prop('keep'),camera=new PerspectiveCamera(57,1,.1,450);
  const mesh=keep.getObjectByName('keep · body');
  camera.position.z=120;camera.updateMatrixWorld();
  mesh.onBeforeRender(null,null,camera);
  const far=mesh.geometry.drawRange.count;
  camera.position.z=4;camera.updateMatrixWorld();
  mesh.onBeforeRender(null,null,camera);
  assert.ok(far>0&&far<mesh.geometry.drawRange.count);
  dispose(keep);
});

// Independent grid flood fill. The rooms forming a connected graph does not
// imply that a player can walk through them after rock and pillar placement.
function reachable(p) {
  const h=.556,q=[[0,0]],visited=new Set(['0,0']);
  for(let i=0;i<q.length;i++){
    const [x,z]=q[i];
    for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const a=x+u,b=z+v,key=a+','+b;
      if(visited.has(key)||!inside(p,a*h,b*h,.415))continue;
      if(!inside(p,(x+a)*h/2,(z+b)*h/2))continue;
      assert.ok(Math.abs(height(p,a*h,b*h)-height(p,x*h,z*h))<.26);
      visited.add(key);q.push([a,b]);
    }
  }
  for(const target of [p.exit,...p.stations]){
    assert.ok(q.some(([x,z])=>Math.hypot(x*h-target.x,z*h-target.z)<.53),p.site+' '+(target.id??'exit'));
  }
}

test('Exile interiors are deterministic, walkable after dressing and invalid inputs fail closed',()=>{
  for(const site of ['inn','mine','ruins']){
    const original=plan(0,site);
    for(const seed of [1,0x20a91e,0xffffffff])reachable(plan(seed,site));
    for(let i=1;i<18;i++){
      const p=plan(i,site);
      for(const q of [p.spawn,p.exit,...p.stations])assert.ok(inside(p,q.x,q.z,.61));
      for(const q of p.solids)assert.ok(!inside(p,q.x,q.z));
      assert.ok(!inside(p,NaN,0)&&!inside(p,0,Infinity)&&!inside(p,0,0,-1));
    }
    assert.deepEqual(original,plan(0,site));
  }
  assert.throws(()=>plan(-1,'inn'));
  assert.throws(()=>plan(123,'unknown'));
});

test('Exile interior activation and cutaways survive scene offsets and release owned buffers',()=>{
  const camera=new PerspectiveCamera(),scene=new Scene();
  for(const site of ['inn','mine','ruins']){
    const p=plan(81,site),shell=interior(p);
    scene.add(shell);
    shell.position.x=OFFSETS[site];
    const focus=p.stations.find(s=>s.id==='ore1')||p.spawn;
    camera.position.set(OFFSETS[site]+focus.x,14,focus.z+2);
    shell.userData.update({...focus,time:.437,camera});
    assert.ok(finiteGeometry(shell)>0);
    shell.updateMatrixWorld(true);
    const ground=shell.children.filter(n=>n.name==='Floor');
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,5);
    for(const q of [p.spawn,p.exit,...p.stations]){
      const y=height(p,q.x,q.z);
      ray.ray.origin.set(OFFSETS[site]+q.x,y+2,q.z);
      const hit=ray.intersectObjects(ground)[0];
      assert.ok(hit&&Math.abs(hit.point.y-y)<.09,site+' floor under '+(q.id??'threshold'));
    }
    assert.equal(shell.getObjectByName('Vault').visible,false);
    if(site!=='inn'){
      const ore=shell.getObjectByName('ore1');
      assert.equal(ore.visible,true);
      shell.userData.update({...focus,time:.688,camera,active:{ore1:true}});
      assert.equal(ore.visible,false);
      shell.userData.update({...focus,time:.734,camera,active:{}});
      assert.equal(ore.visible,true);
    }
    let outstanding=0;
    shell.traverse(obj=>{
      if(!obj.geometry)return;
      outstanding++;
      obj.geometry.addEventListener('dispose',()=>outstanding--);
    });
    dispose(shell);
    assert.equal(outstanding,0);
    assert.equal(scene.children.length,0);
  }
});

test('Exile events emit once, indoor combat ignores weather and no visitor mutates the simulation',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera();
  const w=createWorld({seed:19}),p=addPlayer(w,'p1');
  const fx=effects(scene,w.seed),animals=fauna(scene,w.seed);
  const before=structuredClone(w);
  animals.update(w,p,camera,4,.05,'full');
  animals.update(w,p,camera,4,.05,'light',{paused:true,reduced:true});
  assert.deepEqual(w,before);
  animals.dispose();
  const air=scene.children.find(child=>child.isPoints).geometry;
  const marks=scene.children.find(child=>child.isMesh).geometry;
  const frame=(opts={})=>fx.update(w,p,camera,4,.016,'full',opts);
  w.weather='storm';frame();
  assert.ok(marks.drawRange.count>500);
  Object.assign(p,stationPoint('mine',plan(w.seed,'mine').spawn));
  frame();
  assert.equal(marks.drawRange.count,0);
  const quiet=air.drawRange.count;
  event(w,'parry',p,'',p.id);frame();
  const burst=air.drawRange.count;
  assert.ok(burst>quiet);
  frame({paused:true});
  assert.equal(air.drawRange.count,burst);
  frame({reduced:true});
  assert.ok(air.drawRange.count<=quiet);
  w.shots.push({...p,y:1.2,dx:0,dy:0,dz:.97,hostile:true});
  frame();
  assert.ok(marks.drawRange.count>0);
  for(const g of [marks,air]){
    assert.ok(g.drawRange.count<=g.attributes.position.count);
    assert.ok(g.attributes.position.array.every(Number.isFinite));
  }
  fx.dispose();
  assert.equal(scene.children.length,0);
});

test('A hunting heron strikes at water level and feeds only in stocked pools',()=>{
  for(const [seed,flood] of [[7,.14],[42,.86]]){
    const w=createWorld({seed}),scene=new Scene(),visitors=fauna(scene,seed);
    const p=addPlayer(w,'p1');
    w.flood=flood;w.weather='clear';w.dayTime=700;
    p.z=11.73;p.x=riverX(p.z,seed)-riverWidth(p.z,seed)-6;
    const frame=(time,opts={})=>visitors.update(w,p,null,time,.05,'light',opts);
    const catchFish=()=>scene.children.find(m=>m.visible&&m.name==='Exile · fish'&&m.scale.x<.5);
    const before=structuredClone(w);
    frame(2.28);
    assert.ok(!catchFish());
    frame(2.493);
    const bird=scene.children.find(o=>o.name==='Exile · heron');
    const beak=z=>bird.getObjectByName('head').localToWorld(new Vector3(0,-.007,z));
    const tip=beak(.406),cue=billStrike(scene);
    assert.ok(tip.y<waterLevel(w)&&tip.y>bird.position.y);
    assert.ok(distance(cue,tip)<.005);
    frame(3.107);
    const caught=catchFish();
    assert.ok(caught?.visible&&caught.position.y>waterLevel(w)+.25);
    assert.ok(caught.position.distanceTo(beak(.327))<.01);
    const held=caught.position.clone();
    frame(3.107,{paused:true});
    assert.ok(caught.position.distanceTo(held)<1e-6);
    frame(3.107,{reduced:true});
    assert.ok(!catchFish()&&cue.time<0);
    frame(3.93);
    assert.ok(!catchFish());
    assert.deepEqual(w,before);
    for(const n of geography(seed).nodes)if(n.kind==='fish')w.regrow[n.key]=w.tick+200;
    frame(13.72+2.493);frame(13.72+3.107);
    assert.ok(!catchFish()&&cue.time<0);
    visitors.dispose();
    assert.equal(scene.children.length,0);
  }
});

test('Exile pauses keep feet fixed, and acceleration late in a session preserves stride phase',()=>{
  for(const [actor,joint,action,max] of [
    [person(),'foot-1','run',.185],[animal('horse'),'f1p','run',.174],[person(),'root','ride',.042]
  ]){
    let previous;
    for(let i=0;i<50;i++){
      const frame={action,time:300.2+i*.016,dt:.016,speed:4+i*.036};
      update(actor,frame);
      const first=at(actor,joint);
      if(previous)assert.ok(previous.distanceTo(first)<max,joint+' jumped between frames');
      update(actor,frame);
      assert.ok(first.distanceTo(at(actor,joint))<1e-6,joint+' moved while paused');
      previous=first;
    }
    dispose(actor);
  }
});

test('Exile walk, trot and gallop plant the visible hooves while reins track both hands',()=>{
  const horse=animal('horse',{seed:'p1'}),rider=person({sex:'female',seed:'Lark'});
  const mesh=horse.children[0],{position,skinIndex}=mesh.geometry.attributes;
  const sample=new Vector3();
  const feet=['f-1p','f1p','b-1p','b1p'].map(name=>{
    const bone=mesh.skeleton.bones.indexOf(horse.getObjectByName(name));
    const sole=[];
    for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===bone&&position.getY(i)<.007)sole.push(i);
    assert.ok(sole.length>=8);
    return {sole};
  });
  for(const speed of [1.6,4.7,10,19.875]){
    for(const f of feet){f.contact=0;f.swing=0;f.last=null;}
    let flight=0;
    for(let k=0;k<158;k++){
      const time=k/128,frame={time,speed,mounted:true};
      animate(rider,{...frame,action:'ride'});
      animate(horse,{...frame,rider});
      horse.updateMatrixWorld(true);mesh.skeleton.update();
      for(const side of [-1,1]){
        const grasp=at(rider,'palm'+side);
        assert.ok(at(horse,'rein'+side).distanceTo(grasp)<.001);
      }
      let planted=0;
      for(const foot of feet){
        let low=Infinity,high=-Infinity,z=0;
        for(const i of foot.sole){
          mesh.getVertexPosition(i,sample);
          low=Math.min(sample.y,low);high=Math.max(sample.y,high);z+=sample.z;
        }
        assert.ok(low>=-.0001);
        if(low>.087)foot.swing++;
        if(high<.00401){
          const travel=speed*time+z/foot.sole.length;
          if(foot.last!=null)assert.ok(Math.abs(travel-foot.last)<.002,'a planted shoe slid');
          foot.last=travel;foot.contact++;planted++;
        }else foot.last=null;
      }
      if(!planted)flight++;
    }
    for(const f of feet)assert.ok(f.contact>7&&f.swing>20);
    if(speed===1.6)assert.equal(flight,0);
    if(speed>9)assert.ok(flight>21);
  }
  update(horse,{time:1,reduced:true});
  const ears=at(horse,'ear1'),tip=at(horse,'switch');
  update(horse,{time:7.81,reduced:true});
  assert.ok(at(horse,'ear1').distanceTo(ears)<1e-6&&at(horse,'switch').distanceTo(tip)<1e-6);
  dispose(horse);dispose(rider);
});

test('Exile river wakes follow available fish and the actual time of day',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera();
  const w=createWorld({seed:1,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const pools=geography(w.seed).nodes.filter(q=>q.kind==='fish');
  const fx=effects(scene,w.seed);
  p.x=pools[0].x;p.z=pools[0].z;
  camera.position.set(p.x,1.6,p.z);
  const marks=scene.children.find(g=>g.isMesh).geometry;
  const draw=()=>{fx.update(w,p,camera,w.tick/20,.05,'full');return marks.drawRange.count;};
  w.dayTime=w.dayLength*14/24;w.weather='clear';w.season='spring';
  let peak=0;
  for(let i=0;i<11;i++){w.tick+=20;peak=Math.max(peak,draw());}
  assert.ok(peak>0);
  for(const q of pools)w.regrow[q.key]=w.tick+100;
  assert.equal(draw(),0);
  w.regrow={};w.dayTime=w.dayLength*4/24;
  assert.equal(draw(),0);
  fx.dispose();
});

test('Exile draught rig follows the grade, turns by axle travel and leaves the camp cart alone',()=>{
  const parked=prop('cart',{site:'camp',freight:true});
  assert.ok(!parked.getObjectByName('Exile · horse'));
  dispose(parked);
  const cart=prop('cart',{seed:'auger',freight:true}),grade=.19;
  cart.position.set(-9,3,20);
  cart.rotation.y=1.31;
  update(cart,{time:0,grade,speed:0,travel:0});
  const before=cart.getObjectByName('cart · driving reins').geometry.attributes.position.array.slice();
  const wheels=cart.getObjectByName('cart · front wheels');
  const horse=cart.getObjectByName('Exile · horse');
  assert.ok(cart.getObjectByName('Exile · drover'));
  assert.ok(finiteGeometry(cart)>0);
  const r=wheels.position.y;
  update(cart,{time:.36,grade,speed:2,travel:Math.PI*r});
  const after=cart.getObjectByName('cart · driving reins').geometry.attributes.position.array;
  assert.notDeepEqual(before,after);
  assert.ok(Math.abs(wheels.rotation.x-Math.PI)<1e-6);
  const foot=horse.getWorldPosition(new Vector3());
  assert.ok(foot.distanceTo(cart.userData.hoofprint.position)<1e-5);
  assert.ok(Math.abs(foot.y-cart.position.y-2.85*Math.sin(grade))<1e-5);
  dispose(cart);
});

test('The wagon driver speaks while the wheels and the solo world stay still',()=>{
  const cart=prop('cart',{seed:'auger',freight:true});
  try{
    const driver=motion(cart).driver;
    assert.equal(driver,cart.getObjectByName('Exile · drover'));
    const jaw=driver.getObjectByName('jaw'),wheels=cart.getObjectByName('cart · front wheels');
    const road={time:18,dt:1/24,travel:27.5,grade:.04,speed:1.76};
    update(cart,road);
    const start=wheels.rotation.x,angles=[];
    for(let i=0;i<72;i++){
      const time=i/24;
      update(cart,{...road,dialogue:true,voiceTime:time,
        utterance:{time,start:0,line:'I can take 1 wool to Lambing Hill. You’ll get 12 crowns on delivery.'}});
      if(motion(driver).voice?.active)angles.push(jaw.rotation.x);
      assert.equal(wheels.rotation.x,start);
    }
    assert.ok(angles.length>20,'a single blink does not make a line of dialogue');
    assert.ok(Math.max(...angles)-Math.min(...angles)>.042,'jaw opens and closes');
    update(cart,{...road,travel:28,time:18.3});
    assert.ok(!motion(driver).voice?.active);
    assert.notEqual(wheels.rotation.x,start);
  }finally{dispose(cart);}
});

test('Exile rising from the ground keeps a stowed blade above the floor',()=>{
  const actor=person({weapon:'longsword',armor:'leather'});
  let time=0;
  update(actor,{action:'sit',time,drawn:false});
  let prior=at(actor,'root');
  for(let i=0;i<50;i++){
    time+=.033;
    update(actor,{action:'idle',time,dt:.033,drawn:false});
    const joint=at(actor,'root');
    assert.ok(Math.abs(joint.y-prior.y)<.064);
    assert.ok(vertexBounds(actor).min.y>-.076);
    prior=joint;
  }
  assert.ok(prior.y>.86);
  dispose(actor);
});

test('Exile mining chips originate on the vein at the work contact, below the valley waterline',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera();
  const w=createWorld({seed:41,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const map=plan(w.seed,'mine'),vein=map.stations.find(q=>q.id==='ore2');
  Object.assign(p,stationPoint('mine',vein));
  const fx=effects(scene,w.seed);
  const air=scene.children.find(child=>child.isPoints).geometry;
  const draw=()=>fx.update(w,p,camera,w.tick/20,.05,'full');
  draw();
  const n=air.drawRange.count;
  const outcome=workStation(w,p,'ore2');
  assert.ok(outcome.ok,outcome.message);
  draw();
  assert.equal(air.drawRange.count,n);
  for(let i=1;i<40&&air.drawRange.count===n;i++){w.tick++;draw();}
  assert.ok(air.drawRange.count>n);
  const x=OFFSETS.mine+vein.atX,z=vein.atZ,y=height(map,vein.atX,vein.atZ);
  const at=air.attributes.position;
  assert.ok(at.getY(n)<0);
  assert.ok(Math.hypot(at.getX(n)-x,at.getZ(n)-z)<.37);
  assert.ok(at.getY(n)>y+.36&&at.getY(n)<y+1.48);
  fx.dispose();
});

test('Exile adult and young boar root with the muzzle and lift their tusks on contact',()=>{
  const boar=animal('boar',{seed:'bracken'}),young=animal('boar',{seed:'bracken',juvenile:true});
  assert.ok(finiteGeometry(boar)>finiteGeometry(young));
  update(boar,{time:.48,action:'graze'});
  const muzzle=boar.getObjectByName('head');
  const snout=()=>new Vector3(0,-.254,.473).applyMatrix4(muzzle.matrixWorld);
  assert.ok(snout().y<.21);
  update(boar,{time:.48,action:'strike',phase:.61,contactPhase:.61});
  assert.ok(snout().y>.58&&snout().z>1.17);
  update(young,{time:.48,action:'run',speed:3});
  assert.ok(vertexBounds(young).max.y<.73);
  update(boar,{action:'fall',phase:1});
  assert.ok(vertexBounds(boar).max.y<.68);
  dispose(boar);dispose(young);
});

test('Exile cloth moves on the existing banner without deforming its staff or drifting at pause',()=>{
  const flag=prop('banner',{seed:'King’s Ford'});
  const position=flag.children[0].geometry.attributes.position;
  update(flag,{time:1,weather:'storm'});
  const before=position.array.slice();
  update(flag,{time:1.6,weather:'storm'});
  const after=position.array.slice();
  assert.equal(flag.children.length,1);
  assert.deepEqual(before.slice(0,3),after.slice(0,3));
  assert.notDeepEqual(before,after);
  update(flag,{time:1.6,weather:'storm'});
  assert.deepEqual(after,position.array);
  dispose(flag);
});

test('Exile Needle Gate guides ascent and return, with no shortcuts through the rails',()=>{
  for(const returning of [false,true]){
    let p=returning?NEEDLE_BELL:{x:-49,z:-145};
    const goal=returning?NEEDLE_ROUTE[0]:NEEDLE_BELL;
    for(let i=0;i<350;i++){
      const q=needleNext(p,returning),d=Math.hypot(q.x-p.x,q.z-p.z);
      if(d<.226)break;
      p={x:p.x+.223*(q.x-p.x)/d,z:p.z+.223*(q.z-p.z)/d};
      assert.ok(!needleBlocked(p.x,p.z,.57));
    }
    assert.ok(Math.hypot(p.x-goal.x,p.z-goal.z)<.226);
  }
  for(let i=0;i<NEEDLE_ROUTE.length-1;i++)for(let j=0;j<=20;j++){
    const t=j/20;
    for(const side of [-1,1]){
      const rail=needleSection(i,t,side);
      assert.ok(needleBlocked(rail.x,rail.z,.34));
      const q=needleSection(i,t,side*.54);
      assert.ok(Math.abs(q.y-needleFloor(q.x,q.z,0))<1e-5);
      assert.ok(!needleBlocked(q.x,q.z,.57));
    }
    if(i===0)continue;
    for(const side of [-1,0,1]){
      const a=needleSection(i-1,1,side),b=needleSection(i,0,side);
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<1e-6);
    }
  }
});

test('Exile tile uploads retain every visible slope and the original walk mesh under a shifted lens',()=>{
  const n=80,geo=new PlaneGeometry(n,n,n,n).rotateX(-Math.PI/2);
  const p=geo.attributes.position,point=new Vector3();
  for(let i=0;i<p.count;i++)p.setY(i,6*Math.sin(p.getX(i)*.18)+4*Math.cos(p.getZ(i)*.26));
  const prior=geo.index.array.slice(),slots=groundTiles(geo,n),gpu=geo.index.array.slice();
  const camera=new PerspectiveCamera(65,2.7,.1,78);
  const fog=.092;
  let smallest=prior.length;
  function check(eye){
    slots(eye,fog);
    // The renderer receives only reported update ranges. This independent
    // copy catches stale indices, including when the final slot moves.
    for(const r of geo.index.updateRanges){
      gpu.set(geo.index.array.subarray(r.start,r.start+r.count),r.start);
    }
    geo.index.clearUpdateRanges();
    const count=geo.drawRange.count;
    smallest=Math.min(count,smallest);
    const shown=new Uint8Array(p.count);
    for(let k=0;k<count;k+=6){
      const start=gpu[k],cell=start-Math.floor(start/(n+1));
      assert.equal(shown[start],0);
      for(let a=0;a<6;a++)assert.equal(gpu[k+a],prior[6*cell+a]);
      shown[start]=1;
    }
    if(!eye)return assert.equal(count,prior.length);
    for(let i=0;i<p.count;i++){
      if(i%(n+1)===n||i>=n*(n+1))continue;
      point.fromBufferAttribute(p,i).applyMatrix4(eye.matrixWorldInverse);
      if(-point.z*fog>2.6)continue;
      point.applyMatrix4(eye.projectionMatrix);
      if(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))<1){
        assert.equal(shown[i],1,'omitted a triangle on the screen');
      }
    }
  }
  for(let i=0;i<14;i++){
    camera.position.set(-19+i*3,4,13);
    camera.rotation.set(-.26,(i-4)*.417,0,'YXZ');
    if(i===6)camera.setViewOffset(2700,1000,500,0,2700,1000);
    camera.updateMatrixWorld();
    check(camera);
  }
  assert.ok(smallest<prior.length*.48);
  check(null);
  geo.dispose();
});

test('Exile the land material follows the road survey, a felled tree, roof construction and regrowth',()=>{
  const w=createWorld({seed:7,difficulty:'hearth'}),chart=terrainMap(w.seed);
  const {data,width}=chart.texture.image;
  const read=(q,channel)=>{
    const col=v=>Math.floor((v/chart.span+.5)*width);
    return data[4*(col(q.x)+width*col(q.z))+channel];
  };
  for(const road of PATHS)for(let i=1;i<road.length;i++){
    const a=road[i-1],b=road[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    for(const d of [-3.1,-.765,0,.765,3.1]){
      const x=a.x+dx*.5+d*dz/len,z=a.z+dz*.5-d*dx/len;
      assert.ok(Math.abs(chart.lane(x,z)-roadDistance(x,z))<.46);
    }
  }
  const tree=geography(w.seed).nodes.find(q=>q.kind==='wood'&&q.x===-31&&q.z===14);
  const house=BUILDINGS.find(b=>b.build==='house');
  chart.update(w);
  const alive=read(tree,2),track=read(tree,0),version=chart.texture.version;
  assert.ok(alive>220);
  assert.equal(read(house,3),0);
  w.seq++;
  chart.update(w);
  assert.equal(chart.texture.version,version,'a conversation did not change the land');
  w.regrow[tree.key]=w.tick+43;
  w.built.house=1;w.seq++;
  chart.update(w);
  assert.equal(read(tree,2),0);
  assert.ok(read(tree,1)>100,'ground contact must remain under the stump');
  assert.ok(read(house,3)>220);
  w.tick+=43;chart.update(w);
  assert.equal(read(tree,2),alive);
  assert.equal(read(tree,0),track);
  chart.texture.dispose();
});

test('Exile oars turn in the moving rowlocks, dip under load and recover clear of the river',()=>{
  const actor=person({role:'hero',seed:'ferry'});
  const hull=prop('boat',{seed:'ferry',row:true,cargo:false});
  assert.ok(finiteGeometry(hull)>0);
  hull.position.y=.08;actor.position.y=.4;
  const lowest=[1,1],highest=[-1,-1],fixed=[];
  for(const reduced of [false,true])for(let i=0;i<41;i++){
    const time=i*.05,heel=reduced?0:Math.sin(time*2)*.038;
    hull.rotation.z=heel;
    hull.updateMatrixWorld(true);
    update(actor,{action:'sit',speed:7.4,sailing:true,time,reduced,drawn:false});
    for(const s of [-1,1]){
      const k=(s+1)/2,shaft=actor.getObjectByName('job'+s);
      const lock=hull.localToWorld(new Vector3(s*1.019,.566,.278));
      const socket=shaft.localToWorld(new Vector3(0,0,.864));
      const tip=shaft.localToWorld(new Vector3(0,0,2.423));
      assert.ok(at(actor,'palm'+s).distanceTo(at(actor,'job'+s))<.002);
      assert.ok(socket.distanceTo(lock)<.003,'shaft clears the rowlock');
      if(reduced){
        fixed[k]??=tip;
        assert.ok(tip.distanceTo(fixed[k])<.0001);
      }else{
        lowest[k]=Math.min(lowest[k],tip.y);
        highest[k]=Math.max(highest[k],tip.y);
      }
    }
  }
  assert.ok(lowest.every(v=>v<-.05)&&highest.every(v=>v>.21));
  dispose(actor);dispose(hull);
});

test('Exile the Alder follows the surveyed banks, repairs, flood and interpolated boat position',()=>{
  const w=createWorld({seed:7,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const scene=new Scene(),camera=new PerspectiveCamera(57,1.8,.07,510);
  const sky=atmosphere(scene,7),land=landscape(scene,7),woods=wilderness(scene,7);
  const skiff=prop('boat',{row:true,cargo:false});
  const actors=new Map([['boat'+p.id,skiff]]);
  const water=scene.getObjectByName('Alder'),river=water.material.uniforms;
  const render=(time,quality='light',reduced=false,look='river')=>{
    const lit=sky.update(w,p,camera,time,look,quality,null,false,reduced);
    land.update(w,time,lit,actors);
    woods.update(w,p,camera,time,quality,look,reduced);
  };
  camera.position.set(-8,3,6);camera.lookAt(3,0,-1);camera.updateMatrixWorld();
  p.x=0;p.z=7;p.swimming=p.sailing=true;p.speed=6;
  skiff.position.set(-.2,.08,6.91);skiff.rotation.y=.144;
  render(1);
  assert.ok(water.visible&&water.geometry.drawRange.count>0);
  const rings=scene.getObjectByName('Alder · fish');
  assert.ok(rings.visible&&rings.count>0);
  assert.equal(rings.material.uniforms.clock.value,1);
  const {position,channel,travel}=water.geometry.attributes;
  let samples=0;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i);
    if(i>0)assert.ok(travel.getX(i)>=travel.getX(i-1));
    assert.ok(Math.abs(bank(x,z,w.seed)-Math.abs(channel.getX(i))+channel.getY(i))<.0001);
    if(Math.abs(bank(x,z,w.seed))<.01)samples++;
  }
  assert.ok(samples>=740,'both banks must have a water vertex at metre spacing');
  assert.ok(river.piers.value.x>3&&river.traces.value>0);
  assert.equal(river.craft.value[0].x,skiff.position.x);
  assert.equal(river.craft.value[0].z,skiff.rotation.y);
  const original=river.shore.value.image.data.slice(),v=river.shore.value.version;
  w.built.bridge=1;w.flood=.96;w.weather='storm';
  render(2,'full',true,'north');
  assert.equal(river.shore.value.version,v);
  assert.equal(river.piers.value.x,0);
  assert.equal(river.age.value,0);
  assert.equal(river.motion.value,0);
  assert.equal(rings.material.uniforms.clock.value,0);
  assert.equal(water.position.y,.96*.95);
  w.season='winter';w.weather='snow';
  render(3,'light',false,'ember');
  assert.notDeepEqual(river.shore.value.image.data,original);
  assert.equal(river.age.value,3);
  assert.ok(finiteGeometry(scene)>0);
  for(const n of geography(w.seed).nodes)if(n.kind==='fish')w.regrow[n.key]=w.tick+24;
  w.seq++;render(4);
  assert.equal(rings.count,0);
  w.tick+=24;render(5);
  assert.ok(rings.count>0);
  woods.dispose();land.dispose();sky.dispose();dispose(skiff);
  assert.equal(scene.children.length,0);
});

test('Exile timber falls from its stump only after the harvest, then the tree regrows on the shared tick',()=>{
  const w=createWorld({seed:7,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const scene=new Scene(),camera=new PerspectiveCamera(57,1.8,.07,510);
  const woods=wilderness(scene,w.seed);
  const nodes=geography(w.seed).nodes;
  const show=(time,reduced=false)=>woods.update(w,p,camera,time,'light','river',reduced);
  for(const [reduced,n] of [[false,nodes[2]],[true,nodes[3]]]){
    assert.equal(n.kind,'wood');
    const label='Timber · '+n.key;
    p.x=n.x;p.z=n.z+1.72;
    camera.position.set(n.x,n.y+2.86,n.z+6.1);
    camera.lookAt(n.x,n.y+1.6,n.z);camera.updateMatrixWorld();
    show(0,reduced);
    gather(w,p,n.key);
    assert.equal(p.work.key,n.key);
    show(.1,reduced);
    assert.equal(scene.getObjectByName(label),undefined);
    w.tick=p.until;
    workStep(w,p);
    assert.ok(w.regrow[n.key]>w.tick);
    show(1,reduced);
    const trunk=scene.getObjectByName(label),stump=scene.getObjectByName('Alder · stump');
    assert.ok(stump.visible);
    if(reduced)assert.equal(trunk,undefined);
    else{
      assert.ok(trunk?.visible);
      const pose=new Matrix4();
      const root=new Vector3(n.x,n.y+.321*n.scale,n.z);
      const crown=t=>{
        show(t);
        trunk.getMatrixAt(0,pose);
        assert.ok(root.distanceTo(new Vector3(0,.321,0).applyMatrix4(pose))<.0001);
        return new Vector3(0,6,0).applyMatrix4(pose);
      };
      const upright=crown(1),fallen=crown(2.25);
      assert.ok(fallen.y<upright.y-2);
      assert.ok(fallen.z<upright.z-.41,'the tree fell towards its cutter');
      show(3.1);
      assert.equal(scene.getObjectByName(label),undefined);
    }
    w.tick=w.regrow[n.key];show(4,reduced);
    assert.ok(!stump.visible);
  }
  woods.dispose();
  assert.equal(scene.children.length,0);
});

test('Exile spring blossoms leave the leaves visible above Mara’s tent',()=>{
  const scene=new Scene(),trees=canopy(scene,{value:0},{value:0});
  trees.begin('spring');
  trees.add({key:3,variant:1,x:0,y:0,z:0,scale:1,angle:0});
  trees.end();
  const {index,attributes:{position},drawRange}=scene.getObjectByName('Seasonal crowns').geometry;
  assert.ok(drawRange.count>0,'keep the blossoms');
  // A single blossom spans up to 26 cm. The old overlay joined
  // vertices over a metre apart and covered the entire branch.
  const point=i=>new Vector3().fromBufferAttribute(position,index.getX(i));
  for(let i=0;i<drawRange.count;i+=3){
    const a=point(i),b=point(i+1),c=point(i+2);
    assert.ok(Math.max(a.distanceTo(b),b.distanceTo(c),c.distanceTo(a))<.30);
  }
  trees.dispose();
});

test('Exile seasonal canopies follow felling and regrowth, and keep the verge dry and the air quiet at pause',()=>{
  const w=createWorld({seed:41,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const scene=new Scene(),camera=new PerspectiveCamera();
  camera.position.set(p.x-2,6,p.z+3);
  const weather=seasons(scene,w.seed);
  const update=(time,opts={},level='full')=>weather.update(w,p,camera,time,.016,level,opts);
  const colors=new Set();
  for(const season of ['spring','summer','autumn','winter']){
    w.season=season;
    update(1);
    assert.equal(scene.children.length,3);
    const floor=scene.getObjectByName('River verge');
    assert.ok(floor.count>0&&floor.count<=112);
    assert.ok(floor.instanceMatrix.array.every(Number.isFinite));
    for(let i=0;i<floor.count;i++)assert.ok(floor.instanceMatrix.array[i*16+13]>w.flood*.95);
    colors.add(floor.geometry.attributes.color.array.join(','));
    const leaves=scene.getObjectByName('Wings and leaves');
    assert.equal(leaves.visible,season!=='winter');
    if(season==='winter')continue;
    const attribute=leaves.geometry.attributes.position;
    const still=attribute.array.slice();
    update(2,{paused:true});
    assert.deepEqual(attribute.array,still);
    update(2);
    assert.notDeepEqual(attribute.array,still);
    update(3,{reduced:true},'light');
    assert.equal(leaves.visible,false);
    assert.ok(scene.getObjectByName('River verge').count<=34);
    assert.ok(finiteGeometry(scene)>0);
  }
  assert.equal(colors.size,4);
  const crown=scene.getObjectByName('Seasonal crowns');
  const prior=crown.geometry.drawRange.count;
  assert.ok(prior>0);
  for(const n of geography(w.seed).nodes)if(n.kind==='wood')w.regrow[n.key]=w.tick+40;
  w.seq++;
  update(4);
  assert.equal(crown.visible,false);
  w.tick+=40;
  update(6);
  assert.equal(crown.geometry.drawRange.count,prior);
  weather.dispose();
  assert.equal(scene.children.length,0);
});

test('Exile Needle Gate supports the player on every flight and rings at the shared tick',()=>{
  const w=createWorld({seed:397,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const scene=new Scene(),camera=new PerspectiveCamera(),gate=needle(scene,w.seed);
  const render=(opts={})=>gate.update(w,p,camera,w.tick/20,.05,'full',opts);
  p.x=-42;p.z=-31;
  render();
  assert.ok(scene.getObjectByName('Needle skyline').visible);
  assert.ok(!scene.getObjectByName('Needle stair'));
  p.x=NEEDLE_ROUTE[0].x;p.z=NEEDLE_ROUTE[0].z;
  render();
  scene.updateMatrixWorld(true);
  assert.ok(finiteGeometry(scene)>0);
  assert.ok(!scene.getObjectByName('Needle skyline').visible);
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,1.22);
  const layers=['Needle stair','Greyspine'].map(key=>scene.getObjectByName(key));
  for(let i=0;i<NEEDLE_ROUTE.length-1;i++)for(const s of [-.71,0,.71]){
    const q=needleSection(i,.17+(s+.71)*.431,s);
    assert.ok(!needleOccludes(q.x,q.y+1.29,q.z));
    ray.ray.origin.set(q.x,q.y+1,q.z);
    const [contact]=ray.intersectObjects(layers,false);
    assert.ok(contact,'Missing tread on flight '+i);
    assert.ok(Math.abs(contact.point.y-q.y)<.12,'Vertical gap on flight '+i);
  }
  // The independently animated bell and its landing must share a frame.
  const stand=scene.getObjectByName('Survey platform');
  const rim=scene.getObjectByName('Survey bell').getWorldPosition(new Vector3());
  assert.ok(Math.hypot(rim.x-NEEDLE_BELL.x,rim.z-NEEDLE_BELL.z)<1);
  ray.ray.origin.set(rim.x,NEEDLE_BELL.y+1,rim.z);
  const [landing]=ray.intersectObject(stand);
  assert.ok(landing&&Math.abs(landing.point.y-NEEDLE_BELL.y)<.06);
  for(const spire of NEEDLE_SPIRES){
    assert.ok(needleOccludes(spire.x,spire.y,spire.z));
    assert.ok(needleBlocked(spire.x,spire.z,.34));
  }
  const cup=scene.getObjectByName('Weathered bronze');
  const kid=scene.getObjectByName('Ibex kid 1');
  assert.ok(kid.visible);
  const initial=kid.position.clone();
  w.bellAt=w.tick;w.tick+=7;
  render();
  const angle=cup.rotation.x;
  assert.ok(angle>.31);
  w.tick+=170;
  render({paused:true});
  assert.equal(cup.rotation.x,angle);
  render();
  assert.ok(Math.abs(cup.rotation.x)<.051);
  assert.ok(kid.position.distanceTo(initial)>1);
  gate.dispose();
  assert.equal(scene.children.length,0);
});

test('Exile boots plant uphill and across a steep flight while rider and saddle stay aligned',()=>{
  const w=createWorld({seed:1109,difficulty:'hearth'}),actor=person({seed:'Lark'}),horse=animal('horse');
  const q=needleSection(1,.5),next=needleSection(1,.6);
  const yaw=Math.atan2(next.x-q.x,next.z-q.z);
  for(const obj of [actor,horse])obj.position.set(q.x,q.y,q.z);
  function clearance(){
    // Inspect both skinned boot soles, including toes and heels, not the
    // controller's targets. An upright pose on this slope clips by over 10 cm.
    const mesh=actor.children[0],point=new Vector3();
    const {position,skinIndex}=mesh.geometry.attributes;
    const ids=[-1,1].map(s=>mesh.skeleton.bones.indexOf(actor.getObjectByName('foot'+s)));
    let count=0,err=0;
    for(let i=0;i<position.count;i++){
      if(position.getY(i)>.002||!ids.includes(skinIndex.getX(i)))continue;
      mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
      err=Math.max(err,Math.abs(point.y-floorAt(w,point.x,point.z)));
      count++;
    }
    assert.ok(count>=20);
    return err;
  }
  actor.rotation.y=yaw;
  update(actor,{time:.38,action:'idle'});
  assert.ok(clearance()>.10);
  for(const angle of [yaw,yaw+Math.PI/2,yaw+Math.PI]){
    actor.rotation.y=horse.rotation.y=angle;
    update(actor,{time:.38,action:'idle',ground:w});
    assert.ok(clearance()<.014);
    const riding={time:1.17,speed:4.3,action:'ride',mounted:true,ground:w};
    update(actor,riding);update(horse,riding);
    const seat=new Vector3(0,.414,-.11).applyMatrix4(horse.getObjectByName('root').matrixWorld);
    assert.ok(Math.abs(at(actor,'root').distanceTo(seat)-.064)<.0001);
  }
  update(actor,{action:'fall',phase:1,ground:w,time:.83});
  const fallen=at(actor,'root');
  update(actor,{action:'fall',phase:1,time:.83});
  assert.ok(fallen.distanceTo(at(actor,'root'))<.0001);
  dispose(actor);dispose(horse);
});

test('Exile handmade bindings travel with an item and the household adds its own tallies',()=>{
  const pattern={seed:'Rill',weapon:'sabre',armor:'plate',cape:true,shield:true,
    handMark:'51-10',bodyMark:'51-11',cloakMark:'51-12',handGrade:3,generation:1};
  const hero=person(pattern);
  const original=hero.children[0].geometry;
  const colors=original.attributes.color.array.slice(),base=original.index.count;
  setGear(hero,{...pattern});
  assert.equal(hero.children[0].geometry,original);
  setGear(hero,{bodyMark:'57-8',handMark:'58-9',cloakMark:'73-3'});
  const other=hero.children[0].geometry.attributes.color.array;
  assert.ok(other.length!==colors.length||other.some((v,i)=>v!==colors[i]));
  setGear(hero,pattern);
  assert.deepEqual(hero.children[0].geometry.attributes.color.array,colors);
  setGear(hero,{generation:4});
  assert.ok(hero.children[0].geometry.index.count>base);
  assert.equal(hero.children.length,1);
  assert.ok(finiteGeometry(hero)>0);
  const tip=()=>{
    update(hero,{action:'strike',time:1.7,phase:.5,contactPhase:.5});
    return at(hero,'weapon');
  };
  const plain=tip();
  setGear(hero,{handGrade:4});
  assert.ok(plain.distanceTo(tip())<1e-6);
  dispose(hero);
});

test('Exile the sight at Greyspine looks through its two apertures to the bronze cup',()=>{
  const w=createWorld({seed:41,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const scene=new Scene(),camera=new PerspectiveCamera(),pass=needle(scene,w.seed);
  const b=BUILDINGS.find(q=>q.kind==='beacon'),beacon=prop(b.kind,{site:b.site,seed:b.id});
  const y=ground(b.x,b.z,w.seed),v=needleView(b,y);
  beacon.position.set(b.x,y,b.z);beacon.rotation.y=b.angle;scene.add(beacon);
  p.x=v.x;p.z=v.z;
  assert.ok(Math.hypot(v.x-PLACES.summit.x,v.z-PLACES.summit.z)<4);
  assert.ok(!blocked(w,v.x,v.z,.34));
  camera.position.set(v.x,v.y,v.z);
  camera.rotation.set(-v.pitch,-v.yaw,0,'YXZ');
  camera.updateMatrixWorld();
  pass.update(w,p,camera,2,.016,'full');
  scene.updateMatrixWorld(true);
  const ray=new Raycaster(camera.position,camera.getWorldDirection(new Vector3()));
  const names=['Greyspine','Needle stair','Survey platform','Weathered bronze'];
  const layers=names.map(name=>scene.getObjectByName(name));
  const [first]=ray.intersectObjects([beacon,...layers],true);
  assert.equal(first?.object.name,'Weathered bronze');
  pass.dispose();dispose(beacon);
  assert.equal(scene.children.length,0);
});

test('Exile the sight camera hides both rider and mount breath in the cold',()=>{
  const w=createWorld({seed:397,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const camera=new PerspectiveCamera(),v=needleView();
  const hero=person({seed:p.id}),horse=animal('horse',{seed:p.id});
  Object.assign(p,{x:v.x,z:v.z,motion:'sight',since:w.tick,until:w.tick+120});
  Object.assign(w,{weather:'clear',season:'winter'});
  camera.position.set(v.x,v.y,v.z);
  for(const obj of [hero,horse])obj.position.set(v.x,v.y-1.66,v.z);
  const actors=new Map([[p.id,hero],['horse'+p.id,horse]]);
  function count(opts){
    const scene=new Scene(),fx=effects(scene,w.seed);
    const air=scene.getObjectByName('Exile · air').geometry;
    let n=0;
    for(let i=0;i<40;i++){
      fx.update(w,p,camera,i*.1,.1,'full',opts);
      n+=air.drawRange.count;
    }
    fx.dispose();
    return n;
  }
  const base=count({});
  hero.visible=horse.visible=false;
  assert.equal(count({actors}),base);
  hero.visible=true;
  const onFoot=count({actors});
  assert.ok(onFoot>base);
  horse.visible=true;
  assert.ok(count({actors})>onFoot);
  dispose(hero);dispose(horse);
});

test('Exile fresh tracks alternate, fade and never travel indoors with a character',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera();
  const w=createWorld({seed:41,difficulty:'hearth'}),p=addPlayer(w,'p1');
  Object.assign(w,{weather:'clear',season:'winter',herds:[],enemies:[],shots:[]});
  Object.assign(p,{x:-39,z:26,yaw:0,speed:4.8});
  const fx=effects(scene,w.seed);
  const marks=scene.getObjectByName('Exile · marks').geometry;
  const render=()=>fx.update(w,p,camera,w.tick/20,.05,'full');
  render();
  const quiet=marks.drawRange.count;
  for(let j=0;j<8;j++){p.z-=.24;w.tick++;render();}
  assert.ok(marks.drawRange.count>=quiet+36);
  const pos=marks.attributes.position;
  let left=false,right=false;
  for(let i=quiet;i<marks.drawRange.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    assert.ok(Math.abs(y-floorAt(w,x,z))<.065);
    if(x<p.x-.081)left=true;
    if(x>p.x+.081)right=true;
  }
  assert.ok(left&&right);
  p.speed=0;
  for(let j=0;j<12;j++){w.tick+=50;render();}
  assert.equal(marks.drawRange.count,quiet);
  p.z-=1;w.tick++;p.speed=4.8;render();
  assert.ok(marks.drawRange.count>quiet);
  p.x=OFFSETS.inn;p.z=0;w.tick++;render();
  assert.equal(marks.drawRange.count,0);
  fx.dispose();
  assert.equal(scene.children.length,0);
});

test('Exile nursery trails work both ways with mature trees, finished buildings and storm water',()=>{
  for(const seed of [1,41,397]){
    const w=createWorld({seed,difficulty:'hearth'});
    w.flood=.96;
    for(const key of Object.keys(w.built))w.built[key]=1;
    const sites=boarSites(seed);
    assert.equal(sites.length,2);
    for(const site of sites){
      const q={id:site.id,...site.home};
      for(const dest of ['wallow','field','home']){
        const goal=site[dest];
        for(let i=0;i<350&&distance(q,goal)>.01;i++){
          const to=boarNext(seed,q,dest),step=Math.min(1,.167/distance(q,to));
          q.x+=(to.x-q.x)*step;q.z+=(to.z-q.z)*step;
          assert.ok(!blocked(w,q.x,q.z,.38));
          assert.ok(ground(q.x,q.z,seed)>.96*.95);
        }
        assert.ok(distance(q,goal)<=.01,site.id+' to '+dest);
      }
    }
    // A tent blocks this line. Neither the cue nor the charge may pass it.
    const q={x:-34,z:36},reach=boarRun(w,q,0);
    assert.ok(reach>1.2&&reach<4);
    assert.ok(!blocked(w,q.x,q.z-reach,.38));
    assert.ok(blocked(w,q.x,q.z-reach-.54,.38));
  }
});

test('Exile the sow wakes, warns along the authority line and shelters two young without extra world actors',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera();
  const w=createWorld({seed:41,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const [site]=boarSites(w.seed),home={...site.home};
  const q={id:site.id,kind:'boar',home,...home,yaw:0,speed:0,motion:'sleep',since:0,until:0,attack:null};
  Object.assign(w,{herds:[q],enemies:[],season:'summer',weather:'clear'});
  Object.assign(p,home);
  const fx=effects(scene,w.seed),hab=habitats(scene,w.seed);
  function render(opts={}){
    const snapshot=structuredClone(w.herds);
    for(const system of [hab,fx])system.update(w,p,camera,w.tick/20,.05,'full',opts);
    scene.updateMatrixWorld(true);
    assert.deepEqual(w.herds,snapshot);
  }
  render();
  const sow=scene.getObjectByName(q.id);
  assert.ok(scene.getObjectByName(q.id+' · piglet 1').visible&&scene.getObjectByName(q.id+' · piglet 2').visible);
  assert.ok(finiteGeometry(sow.parent)>0);
  const eyes=sow.getObjectByName('eyes'),chest=sow.getObjectByName('front');
  assert.ok(eyes.scale.y<.1);
  const prior=chest.scale.x;
  w.tick=7;render();
  assert.notEqual(chest.scale.x,prior);
  Object.assign(q,{motion:'warn',attack:{...home,at:35,yaw:0,reach:5.49},since:7,until:35});
  for(let k=0;k<15;k++){w.tick++;render();}
  assert.ok(eyes.scale.y>.95);
  for(const i of [1,2]){
    const piglet=scene.getObjectByName(q.id+' · piglet '+i).position;
    assert.ok(piglet.z>=home.z||Math.abs(piglet.x-home.x)>BOAR_HIT_RADIUS);
  }
  const before=chest.matrixWorld.clone();
  render({paused:true,reduced:true});
  assert.ok(chest.matrixWorld.equals(before));
  const marks=scene.getObjectByName('Exile · marks').geometry;
  const pos=marks.attributes.position;
  let left=0,right=0,far=0;
  for(let i=0;i<marks.drawRange.count;i++){
    left=Math.min(left,pos.getX(i)-home.x);right=Math.max(right,pos.getX(i)-home.x);
    far=Math.max(far,home.z-pos.getZ(i));
  }
  assert.ok(Math.abs(left+BOAR_HIT_RADIUS)<1e-4&&Math.abs(right-BOAR_HIT_RADIUS)<1e-4);
  assert.ok(Math.abs(far-q.attack.reach-BOAR_HIT_RADIUS)<.022);
  Object.assign(q,site.wallow,{motion:'wallow',attack:null,until:0});
  Object.assign(p,site.wallow);w.tick+=120;render();
  assert.ok(marks.drawRange.count>0);
  p.x=OFFSETS.inn;w.tick++;render();
  assert.equal(sow.parent.visible,false);
  assert.equal(marks.drawRange.count,0);
  hab.dispose();fx.dispose();
  assert.equal(scene.children.length,0);
});

test('Exile the clatter line swings over the furrow, and mending restores the original crop',()=>{
  const opts={site:'camp',seed:BUILDINGS.find(q=>q.build==='field').id,stage:'ripe'};
  const whole=prop('field',opts),rooted=prop('field',{...opts,rooted:true}),line=prop('field',{...opts,warded:true});
  const positions=field=>field.children[0].geometry.attributes.position;
  function heads(f,x){
    const p=positions(f);
    let n=0;
    for(let i=0;i<p.count;i++)if(p.getY(i)>.63&&Math.abs(p.getX(i)-x)<.6&&Math.abs(p.getZ(i)-.683)<.52)n++;
    return n;
  }
  assert.ok(heads(whole,-1.56)>30);
  assert.ok(heads(rooted,-1.56)<heads(whole,-1.56)*.1);
  assert.equal(heads(rooted,1.56),heads(whole,1.56));
  update(line,{time:3.2});
  const p=positions(line),still=p.array.slice();
  update(line,{time:3.72});
  assert.notDeepEqual(p.array,still);
  for(let i=0;i<p.count;i++)if(p.getX(i)!==still[i*3]){
    assert.ok(p.getX(i)<-2.52&&p.getY(i)>.968);
  }
  const repaired=prop('field',{...opts,rooted:false,warded:false});
  assert.deepEqual(positions(whole).array,positions(repaired).array);
  for(const obj of [whole,rooted,line,repaired])dispose(obj);
});

test('Exile the spring runs the wheel, feed belt, gate and fields only when the race is open',()=>{
  const w=createWorld({seed:397,difficulty:'hearth'});
  const construct=kind=>{
    const b=BUILDINGS.find(b=>b.kind===kind&&b.site==='mill');
    return prop(kind,{site:b.site,seed:b.id,rank:3,terrainSeed:w.seed,power:millPower(w)});
  };
  for(const kind of ['mill','field','levee']){
    const raw=construct(kind);
    assert.equal(raw.children.length,kind==='mill'?2:1);
    dispose(raw);
  }
  w.tech.push('waterwheel');w.built.levee=2;
  const mill=construct('mill'),gate=construct('levee'),field=construct('field');
  const camp=prop('field',{site:'camp',power:millPower(w)});
  assert.equal(camp.getObjectByName('field · rills'),undefined);
  const shaft=mill.getObjectByName('mill · waterwheel'),runner=mill.getObjectByName('mill · runner');
  const sails=mill.getObjectByName('mill · sails');
  const head=mill.getObjectByName('mill · millrace').geometry.attributes.position;
  const channel=field.getObjectByName('field · rills'),leaf=gate.getObjectByName('levee · sluice');
  const handle=gate.getObjectByName('levee · windlass');
  const shift=(mode,time,reduced=false)=>{
    w.race.mode=mode;w.race.revision++;
    const power=millPower(w);
    for(const structure of [mill,gate,field])update(structure,{power,time,reduced});
  };
  shift('share',0);
  const state=()=>[shaft.rotation.x,runner.rotation.y,sails.rotation.z,leaf.position.y,
    handle.rotation.z,head.version];
  const initial=state();
  assert.ok(channel.visible);
  const shared=channel.geometry.drawRange.count;
  shift('share',.1);
  const working=state();
  assert.ok(working[0]>initial[0]&&working[1]<initial[1]&&working[2]>initial[2]);
  assert.ok(working[5]>initial[5]);
  shift('share',.1);
  assert.deepEqual(state(),working);
  shift('field',.2);
  assert.equal(state()[0],working[0]);
  assert.ok(channel.geometry.drawRange.count>shared);
  const height=leaf.position.y,angle=handle.rotation.z;
  shift('hold',.3);
  assert.equal(state()[0],working[0]);
  assert.ok(sails.rotation.z>working[2]);
  assert.equal(channel.visible,false);
  assert.ok(leaf.position.y<height&&handle.rotation.z!==angle);
  shift('mill',.4,true);
  const still=state();
  shift('mill',2.6,true);
  assert.deepEqual(state(),still);
  assert.equal(channel.visible,false);
  shift('mill',2.62);
  assert.ok(state()[0]>still[0]&&state()[0]-still[0]<.05);
  for(let i=0;i<25;i++){
    shift('mill',2.73+i*.157);
    const b=vertexBounds(shaft);
    assert.ok(b.min.x>=-4&&b.max.x<0&&b.max.z<3&&b.min.z>-3&&b.min.y>.1);
  }
  for(const assembly of [mill,camp,field,gate]){
    assert.ok(finiteGeometry(assembly)>0);
    dispose(assembly);
  }
});

test('Exile mill furrows follow the hillside across a plot more than half a metre out of level',()=>{
  const b=BUILDINGS.find(b=>b.kind==='field'&&b.x===69);
  const seed=397,c=Math.cos(b.angle),s=Math.sin(b.angle),centre=ground(b.x,b.z,seed);
  const limits=[];
  for(const terrainSeed of [undefined,seed]){
    const grain=prop('field',{site:b.site,seed:b.id,terrainSeed});
    const v=grain.getObjectByName('field · body').geometry.attributes.position;
    let error=0;
    for(const x of [-2.9785,2.9785])for(const z of [-2.365,2.365]){
      let soil=-Infinity;
      for(let i=0;i<v.count;i++)if(Math.abs(v.getX(i)-x)<.001&&Math.abs(v.getZ(i)-z)<.001)soil=Math.max(soil,v.getY(i));
      assert.ok(Number.isFinite(soil));
      const terrain=ground(b.x+x*c+z*s,b.z+z*c-x*s,seed);
      error=Math.max(error,Math.abs(soil+centre-terrain));
    }
    limits.push(error);
    dispose(grain);
  }
  assert.ok(limits[0]>.3&&limits[1]<.05);
});

test('Exile Thirteen Keys places its speakers on dry roads and the houseboat over the navigable channel',()=>{
  for(const seed of [1,41,397,9917]){
    const w=createWorld({seed,difficulty:'hearth'});
    const plots=keyPlots(riverX(ARK_Z,seed)+riverWidth(ARK_Z,seed));
    for(const site of ['camp','hill','mill','harbour'])for(const id of ['dena','lev']){
      const q=keySpot(site,id);
      if(site==='mill'&&id==='dena'){assert.equal(q,null);continue;}
      assert.ok(!blocked(w,q.x,q.z,1.02));
      assert.ok(ground(q.x,q.z,seed)>1);
    }
    const [boat]=plots.quay,c=Math.cos(boat.angle),s=Math.sin(boat.angle);
    for(const dx of [-boat.width/2,0,boat.width/2])for(const dz of [-boat.depth/2,0,boat.depth/2]){
      assert.ok(bank(boat.x+dx*c+dz*s,boat.z+dz*c-dx*s,seed)<-.03);
    }
    assert.deepEqual(plots.both.map(b=>b.families),[7,6]);
  }
  for(const kind of ['farmstead','ark']){
    const hall=prop(kind,{families:13}),small=prop(kind,{families:kind==='ark'?6:7,split:true});
    const body=small.getObjectByName(kind+' · body');
    const before=body.geometry.attributes.position.array.slice();
    update(small,{time:3.73});
    assert.notDeepEqual(body.geometry.attributes.position.array,before);
    assert.ok(vertexBounds(hall).max.y>vertexBounds(small).max.y);
    if(kind==='ark'){
      const fixed=at(small,'ark · piles'),water=at(small,'ark · body');
      small.position.y=.78;update(small,{time:3.73});
      assert.ok(at(small,'ark · piles').distanceTo(fixed)<1e-6);
      assert.ok(Math.abs(at(small,'ark · body').y-water.y-.78)<1e-6);
    }
    dispose(hall);dispose(small);
  }
});

test('Exile the boatwright taps a copper rivet and lowers the mallet to talk',()=>{
  const obj=person({role:'Boatwright',seed:183});
  const mallet=obj.getObjectByName('job-1'),rib=obj.getObjectByName('job1');
  const gap=()=>new Vector3(0,-.085,.294).applyMatrix4(mallet.matrixWorld)
    .distanceTo(new Vector3(-.22,.061,0).applyMatrix4(rib.matrixWorld));
  let min=1,max=0;
  for(let i=0;i<48;i++){
    update(obj,{action:'idle',task:'build',time:i/30,distance:7});
    min=Math.min(min,gap());max=Math.max(max,gap());
  }
  assert.ok(min<.026&&max>.291);
  update(obj,{action:'talk',task:'build',time:1.92,distance:1.8});
  assert.ok(gap()>.2);
  dispose(obj);
});

test('Exile soaked dye and snow alter one skin without drift, extra draws or repeated uploads',()=>{
  const w=createWorld({seed:41,difficulty:'hearth'});
  const a=person({seed:'Yew',cape:true,armor:'leather',cloakMark:'loom',handMark:'anvil'});
  a.position.set(PLACES.camp.x,PLACES.camp.elevation,PLACES.camp.z);
  const mesh=a.children[0],{color,sheen,position}=mesh.geometry.attributes;
  const dry=color.array.slice(),base=sheen.array.slice();
  const total=data=>data.reduce((sum,c)=>sum+c,0);
  const render=wetness=>update(a,{wetness,time:1.88,action:'idle',ground:w});
  render(.91);
  assert.ok(total(color.array)<total(dry)*.88);
  assert.ok(total(sheen.array)>total(base));
  const revision=color.version;
  for(let i=0;i<12;i++)render(.91);
  assert.equal(color.version,revision);
  render(0);
  assert.deepEqual(color.array,dry);assert.deepEqual(sheen.array,base);
  w.weather='snow';render(0);
  let shoulders=0;
  for(let i=0;i<position.count;i++)if(position.getY(i)>1.31&&color.array[i*3+2]>dry[i*3+2]+.066)shoulders++;
  assert.ok(shoulders>10);
  a.position.set(OFFSETS.inn,0,0);
  render(0);
  assert.deepEqual(color.array,dry);assert.deepEqual(sheen.array,base);
  assert.equal(a.children.length,1);assert.equal(a.children[0],mesh);
  dispose(a);
});

test('Exile compact art buffers preserve the Three.js normals, painted highlights and texture repeats',()=>{
  const g=new Form();
  g.place(-51.61,43.19,-127.41,.962,()=>{
    g.oval(0x74ba36,.182,.047,.02,.967,.523,.683,17,7);
    g.beam([1.37,.52,.11],[-.88,-.03,.44],[1.42,.824,-.293],.05,.067,7,.44);
  });
  const mesh=g.geometry(1.3),reference=g.geometry(1.3,false);
  const size=geometry=>Object.values(geometry.attributes).reduce((sum,a)=>sum+a.array.byteLength,geometry.index.array.byteLength);
  assert.ok(size(mesh)<size(reference)*.71);
  assert.deepEqual(mesh.index.array,reference.index.array);
  assert.deepEqual(mesh.attributes.position.array,reference.attributes.position.array);
  for(const key of ['normal','uv','color']){
    const a=mesh.attributes[key],b=reference.attributes[key];
    const limit=key==='normal'?.004:key==='color'?.0011:.0041;
    for(const accessor of ['getX','getY','getZ'].slice(0,a.itemSize)){
      const repeat=key==='uv'?Math.round(a[accessor](0)-b[accessor](0)):0;
      let error=0;
      for(let i=0;i<a.count;i++)error=Math.max(error,Math.abs(a[accessor](i)-b[accessor](i)-repeat));
      assert.ok(error<limit,key+' component error '+error);
    }
  }
  mesh.dispose();reference.dispose();
});

test('Exile Tidewater keeps six landings and the footpath open through a full tide',()=>{
  const markers=Object.values(ISLANDS);
  assert.equal(markers.length,5);
  assert.equal(SLOOP_SEATS.length,6);
  const seed=487,ref=structuredClone(seaMap(seed).trees);
  assert.notDeepEqual(seaMap(seed+1).trees,ref);
  for(const seed of [0,41,4765,0xffffffff,'Tern']){
    const w={seed,tick:0,weather:'storm',dayLength:6000};
    assert.ok(seaBlocked(seed,TIDE_X+TIDE_LIMIT,0));
    assert.ok(!canSail(w,TIDE_X+84,0,NaN));
    const current={};
    assert.equal(seaFlow(w,TIDE_X,0,current),current);
    assert.ok(Object.values(current).every(Number.isFinite));
    for(const i of markers){
      assert.equal(i.landings.length,SLOOP_SEATS.length);
      for(const p of [...i.landings,i.keeper,i.goal]){
        assert.equal(seaAt(p.x,p.z),i);
        assert.ok(seaWalkable(w,p.x,p.z,.48),i.name);
      }
      for(let k=1;k<i.trail.length;k++){
        const a=i.trail[k-1],b=i.trail[k],length=distance(a,b),count=Math.ceil(length/.27);
        let height=seaFloor(seed,a.x,a.z);
        for(let j=1;j<=count;j++){
          const x=a.x+(b.x-a.x)*j/count,z=a.z+(b.z-a.z)*j/count;
          assert.ok(seaWalkable(w,x,z,.55),i.name+' trail '+k);
          const y=seaFloor(seed,x,z);
          assert.ok(Math.abs(y-height)<=.49*length/count,'slope along '+i.name+' trail '+k);
          height=y;
        }
      }
      for(w.tick=0;w.tick<3200;w.tick+=189){
        for(const p of i.landings)assert.ok(seaWalkable(w,p.x,p.z));
        const {x,z,yaw}=i.launch;
        assert.ok(canSail(w,x,z,1.53,yaw));
        assert.ok(canSail(w,x+8*Math.sin(yaw),z-8*Math.cos(yaw),1.53,yaw));
        assert.ok(!canSail(w,i.dock.x,i.dock.z));
      }
      const p=coastPoint(i,0,i.rz+12.18);
      assert.ok(canSail(w,p.x,p.z),'a point keel has room');
      assert.ok(!canSail(w,p.x,p.z,1.53,p.yaw),'the stern would strike the pier');
    }
    assert.ok(!canSail(w,ISLANDS.arch.launch.x,ISLANDS.arch.launch.z,1.53,NaN));
    const stack=coastPoint(ISLANDS.arch,12.6,74);
    assert.ok(!canSail(w,stack.x,stack.z),'the visible rock is solid');
  }
  assert.deepEqual(seaMap(seed).trees,ref,'a chart rebuild must retain the same trees');
});

test('Exile Tidewater terrain, dock planks and the gap below Crown Arch agree with the chart',()=>{
  const w=Object.freeze({seed:41,tick:2305,weather:'clear',dayLength:6000});
  const scene=new Scene(),camera=new PerspectiveCamera(),stage=waters(scene,w.seed);
  const sea=scene.getObjectByName('Tidewater · sea'),u=sea.material.uniforms;
  const shore=scene.getObjectByName('Westlight · shore'),marks=scene.getObjectByName('Port marks');
  const signals=Object.keys(ISLANDS),beam=scene.getObjectByName('Westlight · sweep');
  const watch=[sea.material,u.depthMap.value,u.ripple.value,shore.material,shore.material.map,marks];
  let releases=0;
  for(const object of watch)object.addEventListener('dispose',()=>releases++);
  try{
    for(const i of Object.values(ISLANDS)){
      camera.position.set(i.goal.x,i.h+3,i.goal.z);
      stage.update(w,i.goal,camera,1,.02,'full',{signals:[]});
      scene.updateMatrixWorld(true);
      const town=scene.getObjectByName(i.name+' · harbour'),land=scene.getObjectByName(i.name+' · shore');
      const station=scene.getObjectByName('Signal · '+i.id);
      assert.ok(!station.getObjectByName('Signal lamp').visible);
      assert.equal(station.getObjectByName('Sounder').visible,i.id==='arch');
      for(const v of [...i.landings,...i.trail.slice(1)]){
        const h=seaFloor(w.seed,v.x,v.z),deck=i.landings.includes(v);
        const ray=new Raycaster(new Vector3(v.x,h+1,v.z),new Vector3(0,-1,0),0,3);
        const hit=ray.intersectObject(deck?town:land)[0];
        assert.ok(hit&&Math.abs(hit.point.y-h)<(deck?.002:.05),i.name+' walk height');
      }
      stage.update(w,i.goal,camera,2,.02,'full',{signals});
      assert.ok(station.getObjectByName('Signal lamp').visible);
      assert.ok(station.getObjectByName('Sounder').visible);
      assert.ok(beam.visible);
    }
    // The active lantern used to float over the actor after its post was cut.
    const {goal,h}=ISLANDS.green,target=new Vector3(goal.x,h,goal.z);
    const post=scene.getObjectByName('Signal · green');
    const lamp=post.getObjectByName('Signal lamp');
    for(const [side,visible] of [[1,false],[-1,true],[1,false]]){
      camera.position.copy(lamp.getWorldPosition(new Vector3())).sub(target).multiplyScalar(4*side).add(target);
      camera.position.y=h+12;
      stage.update(w,goal,camera,2,.02,'full',{signals,cutaway:target});
      assert.equal(lamp.visible,visible);
      assert.ok(post.getObjectByName('Sounder').visible);
      assert.ok(beam.visible);
    }
    stage.update(w,goal,camera,2,.02,'full',{signals});
    assert.ok(lamp.visible);
    const reef=scene.getObjectByName('Crown Arch and outer skerries');
    for(let k=-3;k<=3;k++){
      const p=coastPoint(ISLANDS.arch,k,74);
      assert.ok(canSail(w,p.x,p.z,1.53,p.yaw));
      const ray=new Raycaster(new Vector3(p.x,.23,p.z),new Vector3(0,1,0));
      assert.ok(ray.intersectObject(reef)[0].distance>12,'the mast must clear the arch at high tide');
    }
    const p=coastPoint(ISLANDS.roads,0,64),ship=sloop();
    ship.position.set(p.x,0,p.z);
    update(ship,{ground:w,time:.59,yaw:p.yaw,speed:4.36});
    camera.position.set(p.x,3.1,p.z);
    const actors=new Map([['sloop',ship]]);
    stage.update(w,p,camera,.59,.016,'full',{actors});
    assert.equal(u.ships.value,1);
    assert.ok(!beam.visible);
    assert.ok(marks.count>0&&marks.count<=ISLANDS.roads.landings.length);
    assert.ok(scene.getObjectByName('Harbour porpoise')?.visible);
    assert.ok(finiteGeometry(scene)>0);
    const heavy=sea.geometry.index.count;
    stage.update({...w,weather:'storm'},p,camera,3,.016,'light',{actors});
    assert.ok(!scene.getObjectByName('Harbour porpoise').visible);
    assert.ok(sea.geometry.index.count<heavy);
    assert.ok(scene.getObjectByName('Exile · marks').geometry.drawRange.count>0);
    stage.update({...w,weather:'snow'},p,camera,4,.016,'light',{reduced:true});
    assert.ok(scene.getObjectByName('Exile · air').geometry.drawRange.count>0);
    assert.equal(u.amplitude.value,0);
    assert.equal(u.ships.value,0);
    assert.equal(sea.position.y,tideLevel(w));
    const colour=shore.geometry.attributes.color,base=colour.array.slice();
    camera.position.set(ISLANDS.light.x,17,ISLANDS.light.z);
    stage.update({...w,season:'winter'},ISLANDS.light.goal,camera,6,.016,'full');
    assert.notDeepEqual(colour.array,base,'winter exposes snowy ledges');
    const revision=colour.version;
    stage.update({...w,season:'winter'},ISLANDS.light.goal,camera,7,.016,'full');
    assert.equal(colour.version,revision,'the same weather should reuse the buffer');
    stage.update({...w,season:'summer'},ISLANDS.light.goal,camera,8,.016,'full');
    assert.deepEqual(colour.array,base,'returning to summer must restore the original pigments');
    dispose(ship);
  }finally{
    stage.dispose();
    assert.equal(releases,watch.length);
    assert.equal(scene.children.length,0);
  }
});

test('Exile Tidewater routes a loaded hull around the Orchard shelf at ebb and flood',()=>{
  const islands=Object.values(ISLANDS);
  for(const seed of [1,7,42,0xffffffff]){
    const w={seed,tick:0,dayLength:6000};
    let low=1,high=-1,ebb,rise;
    for(w.tick=0;w.tick<3200;w.tick++){
      const y=tideLevel(w);
      if(y<low){low=y;ebb=w.tick;}
      if(y>high){high=y;rise=w.tick;}
    }
    assert.ok(low<-.2299&&high>.2299);
    for(const tick of [ebb,rise,1531]){
      w.tick=tick;
      for(const from of islands)for(const to of islands){
        if(from===to)continue;
        const route=seaRoute(w,{...from.launch},to.id);
        const name=seed+' · '+tick+' · '+from.id+' to '+to.id;
        assert.ok(route.length>=2,name+' requires a route');
        assert.ok(distance(route[0],from.launch)<.001&&distance(route.at(-1),to.launch)<.001,name);
        for(let j=1;j<route.length;j++){
          const a=route[j-1],b=route[j],yaw=Math.atan2(b.x-a.x,a.z-b.z);
          const n=Math.ceil(distance(a,b)/.756);
          for(let k=0;k<=n;k++){
            const x=a.x+(b.x-a.x)*k/n,z=a.z+(b.z-a.z)*k/n;
            assert.ok(canSail(w,x,z,1.53,yaw),name);
            assert.ok(canFloat(seed,x,z,1.53,yaw),name+' must also restore at high water');
          }
        }
      }
    }
  }
});

test('Exile fresh pilot readings keep a moving hull on course through Crown Arch and around the shelf',()=>{
  for(const [from,to] of [['arch','green'],['green','arch']]){
    const w=createWorld({seed:42,difficulty:'hearth'}),p=addPlayer(w,'p1');
    w.tick=w.dayTime=1531;
    Object.assign(p,ISLANDS[from].dock,{course:to});
    assert.ok(navigate(w,p,{kind:'sail',id:from}).ok);
    const ship=w.ships[p.id],bump=ship.lastBump;
    let course;
    for(let k=0;k<1600&&withinLine(p)?.id!==to;k++){
      if(k%9===0){
        // Replot every 450 ms like a player reading the compass. The
        // original defect was invisible on a chart opened only once.
        const next=seaRoute(w,p,to).find(q=>distance(q,p)>4);
        assert.ok(next,from+' lost the channel at '+k);
        course=bearing(p,next);
      }
      const d=deltaAngle(p.yaw,course);
      w.tick++;w.dayTime++;
      fleet(w,{p1:{x:Math.min(1,Math.max(-1,d*3)),z:Math.abs(d)<.47?-1:0,sprint:true}});
      assert.equal(ship.lastBump,bump);
      assert.ok(canSail(w,p.x,p.z,1.53,p.yaw));
    }
    assert.equal(withinLine(p)?.id,to);
  }
});

test('Exile Tidewater helmsman grips the turning tiller and every pair of feet has deck below',()=>{
  const w={seed:37,tick:1592,weather:'storm'},ship=sloop(),hero=person({weapon:'none'});
  const deck=ship.getObjectByName('Hull'),sail=ship.getObjectByName('Mainsail');
  const tiller=ship.getObjectByName('Tiller');
  try{
    finiteGeometry(ship);
    for(let j=0;j<=5;j++){
      const turn=-1+.4*j,action={ground:w,time:.736*j,turn,yaw:.585*j,speed:3.65,reefed:j===1,deployed:j!==3};
      update(ship,action);
      assert.equal(sail.visible,j!==3);
      assert.equal(ship.getObjectByName('Jib').visible,j!==1&&j!==3);
      assert.equal(ship.getObjectByName('Furled sail').visible,j===3);
      hero.position.set(...SLOOP_SEATS[0]);ship.localToWorld(hero.position);hero.quaternion.copy(ship.quaternion);
      update(hero,{...action,action:'helm',sailing:true,heel:ship.rotation.z});
      const grip=tiller.localToWorld(new Vector3(-.028,.524,1.548));
      assert.ok(grip.distanceTo(at(hero,'palm-1'))<.001,'the tiller slipped from the right palm');
      const down=new Vector3(0,-1,0).applyQuaternion(ship.quaternion);
      for(const [x,y,z] of SLOOP_SEATS)for(const side of [-1,1]){
        const origin=ship.localToWorld(new Vector3(x+side*.128,y+.326,z+.043));
        const hit=new Raycaster(origin,down,0,.627).intersectObject(deck)[0];
        assert.ok(hit&&Math.abs(hit.distance-.326)<.004,'standing crew need firm footing');
      }
    }
    const turn={ground:w,time:7,yaw:-1.47,dt:.016};
    update(ship,turn);
    const boom=ship.getObjectByName('Boom'),angle=boom.rotation.y;
    update(ship,turn);
    assert.equal(boom.rotation.y,angle,'the same frame must not advance sail trim');
  }finally{dispose(ship);dispose(hero);}
});

test('Exile Tidewater keeper and pilot keep the customs roll and signal line in hand',()=>{
  for(const speaker of seaPeople){
    const npc=person(speaker);
    try{
      for(const action of ['idle','talk']){
        update(npc,{time:2.871,action,drawn:false});
        for(const side of [-1,1]){
          const prop=npc.getObjectByName('job'+side);
          assert.equal(prop.scale.x,1,speaker.name);
          assert.ok(at(npc,'palm'+side).distanceTo(at(npc,'job'+side))<.001);
        }
      }
      update(npc,{time:3.5,action:'walk',speed:1.1});
      assert.equal(npc.getObjectByName('job1').scale.x,0);
    }finally{dispose(npc);}
  }
});

test('Exile the captain flows through impact into a low backswing and returns to guard',()=>{
  const captain=person({role:'captain',seed:'return sword'});
  const tip=()=>captain.getObjectByName('weapon').localToWorld(new Vector3(0,.191,1.124));
  const cut=(phase,returning=false)=>{
    update(captain,{action:'strike',time:1.25,phase,contactPhase:returning?12/21:18/25,
      drawn:true,returning,paired:!returning});
    assert.ok(at(captain,'weapon').distanceTo(at(captain,'palm-1'))<.001);
    return tip();
  };
  try{
    const high=cut(.341),first=cut(18/25);
    assert.ok(high.x<-.86&&high.y>1.84);
    assert.ok(first.z>1.7);
    assert.ok(first.distanceTo(cut(0,true))<.002,'the new intent must start at the preceding contact frame');
    const low=cut(.27,true);
    assert.ok(low.x>.8&&high.y-low.y>1);
    assert.ok(cut(12/21,true).z>1.68);
    const follow=cut(.803,true);
    assert.ok(follow.x<-.8&&follow.y>1.76);
    update(captain,{action:'idle',block:true,drawn:true});
    assert.ok(at(captain,'shield').distanceTo(at(captain,'palm1'))<.001);
    const boss=captain.getObjectByName('shield').localToWorld(new Vector3(.261,.199,-.016));
    assert.ok(boss.z>.56&&Math.abs(boss.x)<.24,'the shield needs to cover the chest');
  }finally{dispose(captain);}
});

test('Exile the second edge, reverse sweep and guard angle are distinct even underground on low quality',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),w=createWorld({seed:42}),p=addPlayer(w,'p1');
  const room=plan(w.seed,'ruins');
  const e=w.enemies.find(e=>e.kind==='captain'&&e.x>2000);
  assert.ok(e);
  Object.assign(p,stationPoint('ruins',room.stations.find(q=>q.kind==='enemy')));
  Object.assign(e,{since:8,until:33,health:40,yaw:0,attack:{target:p.id,at:24,yaw:0}});
  w.enemies=[e];w.tick=16;w.weather='storm';
  const fx=effects(scene,w.seed),g=scene.getObjectByName('Exile · marks').geometry;
  function count(){
    fx.update(w,p,camera,1,.016,'light',{reduced:true});
    const pos=g.attributes.position;
    for(let i=0;i<g.drawRange.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i);
      assert.ok(Math.abs(y-floorAt(w,x,z))<.10,'indicator left the floor');
    }
    return g.drawRange.count;
  }
  try{
    const single=count();
    e.paired=true;
    const pair=count();
    e.paired=false;e.returning=true;
    const back=count();
    e.returning=false;e.attack=null;e.block=true;
    const raised=count();
    e.block=false;
    assert.ok(pair>back&&back>single&&single>raised&&raised>0);
    assert.equal(count(),0);
  }finally{fx.dispose();}
});

test('Exile the firebrand changes hands once, follows its live trajectory and goes out at the shield',()=>{
  const w=createWorld({seed:7}),p=addPlayer(w,'p1');
  const scene=new Scene(),camera=new PerspectiveCamera();
  const raider=person({role:'raider',seed:'ember'}),hero=person({shield:true,weapon:'sword'});
  const fx=effects(scene,w.seed);
  const actors=new Map([['e88',raider],[p.id,hero]]);
  const e={kind:'raider',id:'e88',health:51,motion:'strike',since:0,until:29,speed:0,brand:true,contactPhase:20/29};
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    e.x=GRAIN_CART.x+8*Math.sin(a);e.z=GRAIN_CART.z+8*Math.cos(a);
    if(!blocked(w,e.x,e.z,.35)&&canThrow(w,e))break;
  }
  assert.ok(canThrow(w,e));
  e.yaw=bearing(e,GRAIN_CART);e.attack={target:'fire',at:20,yaw:e.yaw};
  w.tick=8;w.enemies=[e];w.herds=[];w.weather='clear';
  w.trial={id:'raid',members:[p.id],points:{[p.id]:0},integrity:100};
  const matrix=new Matrix4();
  const location=mesh=>{
    mesh.getMatrixAt(0,matrix);
    return new Vector3().setFromMatrixPosition(matrix);
  };
  const frame=()=>{
    raider.position.set(e.x,floorAt(w,e.x,e.z),e.z);
    raider.rotation.y=Math.PI-e.yaw;
    update(raider,{action:'strike',phase:w.tick/29,drawn:true,contactPhase:e.contactPhase,brand:true});
    hero.position.set(p.x,floorAt(w,p.x,p.z),p.z);
    hero.rotation.y=Math.PI-p.yaw;
    update(hero,{action:p.block?'block':'idle',drawn:p.block});
    const before=structuredClone(w.shots);
    fx.update(w,p,camera,w.tick/20,0,'light',{actors,paused:true});
    assert.deepEqual(w.shots,before);
    scene.updateMatrixWorld(true);
  };
  try{
    frame();
    const rack=scene.getObjectByName('Exile · firebrands');
    assert.equal(rack.count,1);
    assert.ok(location(rack).distanceTo(at(raider,'palm-1'))<.002);
    assert.ok(location(rack).distanceTo(at(raider,'weapon'))>.4,'stow the axe');
    const handoff=brandArc(w,e);
    w.tick=20;e.attack=null;
    throwBrand(w,e);
    frame();
    const shot=w.shots[0];
    assert.equal(rack.count,1);
    assert.ok(location(rack).distanceTo(new Vector3(handoff.x,handoff.y,handoff.z))<.001);
    assert.ok(location(rack).distanceTo(at(raider,'palm-1'))<.016,'club jumped at release');
    assert.equal(raider.getObjectByName('brand').scale.x,0);
    w.tick++;
    assert.ok(flyBrand(w,shot,[]));
    frame();
    assert.ok(location(rack).distanceTo(new Vector3(shot.x,shot.y,shot.z))<.001);
    assert.ok(scene.getObjectByName('Exile · marks').geometry.drawRange.count>=18);
    Object.assign(p,{x:shot.x+shot.dx,z:shot.z+shot.dz,block:true,yaw:shot.yaw+Math.PI});
    w.tick++;
    assert.equal(flyBrand(w,shot,[p]),false);
    w.shots.length=0;
    assert.equal(w.events.at(-1).kind,'catch');
    frame();
    assert.ok(!rack.visible&&rack.count===0);
    const air=scene.getObjectByName('Exile · air').geometry,pos=air.attributes.position;
    const boss=hero.getObjectByName('shield').localToWorld(new Vector3(.261,.199,-.016));
    const n=air.drawRange.count;
    let atShield=false;
    for(let i=0;i<n;i++)if(new Vector3().fromBufferAttribute(pos,i).distanceTo(boss)<.003)atShield=true;
    assert.ok(atShield);
    frame();
    assert.equal(air.drawRange.count,n,'paused catch must not duplicate sparks');
    assert.ok(finiteGeometry(scene)>0);
  }finally{
    fx.dispose();dispose(hero);dispose(raider);
    assert.equal(scene.children.length,0);
  }
});

test('Exile glass stays in its socket through a draw, a swing, snow and gear exchange',()=>{
  const hero=person({seed:'heron',armor:'mail',shield:true,cape:true,cloakMark:'sky',bodyMark:'ruins',handMark:'fire'});
  function fittings(){
    assert.equal(hero.children.length,1);
    const mesh=hero.children[0],v=new Vector3();
    const {sheen,skinIndex,color}=mesh.geometry.attributes,boxes={};
    for(let i=0;i<sheen.count;i++)if(sheen.getX(i)>.98){
      const key=mesh.skeleton.bones[skinIndex.getX(i)].name;
      const box=boxes[key]??=new Box3();
      box.expandByPoint(mesh.getVertexPosition(i,v));
      if(key==='weapon')assert.ok(color.getX(i)>color.getZ(i));
      if(key==='cloak')assert.ok(color.getZ(i)>color.getX(i));
    }
    for(const box of Object.values(boxes)){
      const span=box.getSize(v);
      assert.ok(Math.min(...span.toArray())>.047&&Math.max(...span.toArray())<.089,'small seated sphere');
    }
    return boxes;
  }
  try{
    update(hero,{action:'idle',drawn:false});
    assert.deepEqual(fittings(),{});
    for(const weapon of ['sword','longsword','dagger','axe','hammer','pick','spear','bow']){
      setGear(hero,{weapon,handOrb:true,coatOrb:true,capeOrb:true});
      update(hero,{action:'idle',drawn:false,time:.27});
      const fitted=fittings();
      assert.deepEqual(Object.keys(fitted).sort(),['chest','cloak','weapon']);
      assert.ok(fitted.chest.min.z>.08&&fitted.cloak.max.z<-.14);
      update(hero,{action:weapon==='bow'?'bow':'strike',phase:.4,time:.54,drawn:true,wetness:1});
      const carried=fittings().weapon.getCenter(new Vector3());
      assert.ok(carried.distanceTo(at(hero,'weapon'))<.28);
      update(hero,{action:'idle',time:.79,ground:{weather:'snow',tick:41,flood:0},airborne:true});
      assert.equal(Object.keys(fittings()).length,3);
    }
    setGear(hero,{handOrb:false,coatOrb:false,capeOrb:false});
    update(hero,{action:'idle',drawn:false,time:1});
    assert.deepEqual(fittings(),{});
  }finally{dispose(hero);}
});
