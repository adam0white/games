// Follow the existing rig and particle batch between the player's hand and
// the actual skinned muzzle. Exercise both sides of a close dismount.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { addPlayer, createWorld } from '../experiments/exile/frontier/simulation.js';
import { bearing, distance, floorAt } from '../experiments/exile/frontier/valley.js';
import { person, animal, animate, dispose } from '../experiments/exile/frontier/art/index.js';
import { feeding, barley } from '../experiments/exile/frontier/art/feeding.js';
import { motion } from '../experiments/exile/frontier/art/rig.js';

test('Exile barley leaves the palm, falls to the ground and reaches the grazing muzzle',()=>{
  const w=createWorld({seed:258,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const hero=person({seed:p.id,role:'hero'}),horse=animal('horse',{seed:p.id});
  const {mesh}=motion(horse),{position,skinIndex}=mesh.geometry.attributes;
  const nose=[],palm=new Vector3(),vertex=new Vector3(),lowest=new Vector3();
  for(let i=0;i<position.count;i++){
    const bone=mesh.skeleton.bones[skinIndex.getX(i)];
    if((bone.name==='head'||bone.name==='jaw')&&position.getZ(i)>1.27)nose.push(i);
  }
  const grains=[],fx={point(x,y,z,c,alpha){if(alpha>.001)grains.push(new Vector3(x,y,z));}};
  p.yaw=0;
  hero.position.set(p.x,floorAt(w,p.x,p.z),p.z);
  for(const d of [1.5,1.8,2.5,4.5])for(const direction of [-1,1]){
    const h=p.horse={x:p.x+d,z:p.z};
    h.yaw=bearing(h,p)+direction*2.5;
    horse.position.set(h.x,floorAt(w,h.x,h.z),h.z);
    const initial=structuredClone(p);
    for(let i=0;i<=65;i++){
      const meal=feeding(p,i/65,false,false),state={ground:w,time:i/20,dt:.05};
      hero.rotation.y=Math.PI-meal.yaw;
      horse.rotation.y=Math.PI-meal.horse;
      animate(hero,{...state,action:'feed',phase:meal.t,drawn:false});
      animate(horse,{...state,action:meal.action,speed:meal.pace});
      motion(hero).b.palm1.getWorldPosition(palm);
      grains.length=0;
      barley(fx,w,hero,meal);
      if(i===0||i===65)assert.equal(grains.length,0);
      if(i===14)assert.ok(grains.length&&grains.every(g=>g.distanceTo(palm)<.07));
      if(i===22)assert.ok(grains.some(g=>g.distanceTo(palm)>.19&&g.y-floorAt(w,g.x,g.z)>.6));
      if(i===32)assert.ok(grains.length&&grains.every(g=>Math.abs(g.y-floorAt(w,g.x,g.z))<.06));
      if(i<12||i>51)continue;
      horse.updateMatrixWorld(true);
      mesh.skeleton.update();
      lowest.y=Infinity;
      for(const j of nose){
        mesh.getVertexPosition(j,vertex).applyMatrix4(mesh.matrixWorld);
        assert.ok(vertex.distanceTo(palm)>.09,'palm clears the muzzle');
        if(vertex.y<lowest.y)lowest.copy(vertex);
      }
      if(i>=40){
        assert.ok(Math.abs(lowest.y-floorAt(w,lowest.x,lowest.z))<.1,'muzzle touches down');
        assert.ok(grains.some(g=>distance(g,lowest)<.09),'barley under the muzzle');
      }
    }
    assert.deepEqual(p,initial);
  }
  dispose(hero);
  dispose(horse);
});

test('Exile a paused lesson holds the grazing pose and reduced motion skips the toss',()=>{
  const p={x:2.5,z:0,yaw:0,horse:{x:0,z:0}};
  assert.equal(feeding(p,1,true,false).action,'eat');
  assert.equal(feeding(p,0,false,true).action,'eat');
  assert.deepEqual(feeding(p,0,false,true),feeding(p,1,false,true));
});
