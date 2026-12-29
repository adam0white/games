import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Raycaster, Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { addPlayer, appearance, createWorld, restore } from '../experiments/exile/frontier/simulation.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { travellerModel } from '../experiments/exile/frontier/faces.js';
import { person, animate, dispose } from '../experiments/exile/frontier/art/index.js';
import { costume } from '../experiments/exile/frontier/art/cloth.js';
import { localCast } from '../experiments/exile/frontier/residents.js';

const settings={name:2,sex:'female',face:3,pattern:7,skin:4,hair:3,style:'braid',
  eyeShade:4,browCut:3,eyeCut:2,noseCut:4,lipCut:2,jawCut:4,detailMark:4};
const meshOf=actor=>actor.children[0].geometry.attributes;

test('a fitted face survives assignment to a different seat, a save and another player’s projection',()=>{
  const w=createWorld({seed:407,difficulty:'hearth'});
  const first=addPlayer(w,'p1');
  const chosen=appearance(settings);
  const p=addPlayer(w,'p2',chosen);
  const restored=restore(JSON.stringify(w));
  const guest=project(restored,first.id).players[p.id];
  const preview=travellerModel({...p,id:'p1',look:chosen});
  const options=travellerModel(guest);
  assert.equal(guest.look.detailMark,4);
  assert.equal(guest.look.pattern,7);
  assert.equal(guest.look.eyeShade,4);
  const fit=person(preview),inWorld=person(options);
  try{
    assert.deepEqual(meshOf(inWorld).position.array,meshOf(fit).position.array);
    assert.deepEqual(meshOf(inWorld).color.array,meshOf(fit).color.array);
    assert.notEqual(costume(preview).timing,costume(options).timing);
    assert.equal(costume(options).likeness.mark,'brow');
    assert.equal(costume(options).likeness.cleft,true);
    const successor=travellerModel({...guest,story:{...guest.story,generation:2}});
    assert.notEqual(costume(successor).eyes,costume(options).eyes);
    assert.equal(costume(successor).iris,costume(options).iris);
  }finally{dispose(fit);dispose(inWorld);}
  for(const [key,bad] of [['pattern',12],['noseCut',-1],['eyeShade','4'],['jawCut',2.5],['eyeCut',{}]]){
    const corrupt=structuredClone(w);
    corrupt.players.p2.look[key]=bad;
    assert.throws(()=>restore(JSON.stringify(corrupt)),/could not be loaded/,key);
    assert.equal(appearance({[key]:bad})[key],0);
  }
});

test('each fitting alters the rig or its colour without relying on the displayed label',()=>{
  const subject={id:'p1',story:{age:27,generation:1}};
  const fitted=change=>person(travellerModel({...subject,look:appearance(change)}));
  const base=fitted({});
  try{
    for(const key of ['pattern','eyeCut','browCut','noseCut','lipCut','jawCut','detailMark','eyeShade']){
      const other=fitted({[key]:key==='detailMark'?5:1});
      try{
        const attr=key==='eyeShade'?'color':'position';
        assert.notDeepEqual(meshOf(other)[attr].array,meshOf(base)[attr].array,key);
      }finally{dispose(other);}
    }
  }finally{dispose(base);}
});

test('a reduced-motion fitting and a cached portrait keep open eyes and a still head at blink time',()=>{
  const options=travellerModel({id:'p1',look:appearance(settings),story:{age:24,generation:1}});
  const actor=person(options),time=9.76-costume(options).timing;
  try{
    const frame=at=>{
      animate(actor,{action:'idle',time:at,reduced:true,drawn:false});
      actor.updateMatrixWorld(true);
      assert.equal(actor.getObjectByName('socket').scale.y,1);
      return actor.getObjectByName('head').matrixWorld.toArray();
    };
    assert.deepEqual(frame(time),frame(time+.8));
    animate(actor,{action:'sleep',time:time+2,reduced:true});
    assert.ok(actor.getObjectByName('socket').scale.y<.04);
  }finally{dispose(actor);}
});

test('a blink covers both pupils even where the lid cuts and skull shapes differ most',()=>{
  for(let i=0;i<12;i++){
    const options=travellerModel({look:appearance({...settings,face:i%6,pattern:i,
      sex:i%2?'female':'male',eyeCut:1+(i%4),browCut:4-i%4}),id:'p2',story:{age:i%3===0?68:26,generation:1}});
    const actor=person(options),p=costume(options);
    try{
      const head=actor.getObjectByName('head'),mesh=actor.children[0];
      for(const closed of [false,true]){
        animate(actor,{action:'idle',time:((closed?9.76:10.72)-p.timing)%4.79});
        actor.updateMatrixWorld(true);mesh.skeleton.update();
        for(const side of [-1,1]){
          const point=new Vector3(.034*p.eyes*side,.107,.42).applyMatrix4(head.matrixWorld);
          const ray=new Raycaster(point,new Vector3(0,0,-1).transformDirection(head.matrixWorld));
          const hit=ray.intersectObject(mesh,false)[0];
          const joint=mesh.skeleton.bones[meshOf(actor).skinIndex.getX(hit.face.a)];
          assert.equal(joint.name,closed?'head':'eyes','pattern '+i+' side '+side);
        }
      }
    }finally{dispose(actor);}
  }
});

test('Varric can hand over his crown without changing his face or body',()=>{
  const look=crown=>costume(localCast({seed:41,generation:1,endings:{crown},decisions:{}}).find(c=>c.id==='varric'));
  const king=look(null);
  assert.equal(king.hat,'crown');
  for(const end of ['assembly','reign']){
    const brother=look(end);
    assert.equal(brother.role,'brother');
    assert.equal(brother.hat,'none');
    for(const key of ['style','hair','skin','beard','iris','height','build','phaseOffset','eyes','jaw','nose','cheek','brow'])
      assert.equal(brother[key],king[key],key);
  }
  assert.equal(look('compact').hat,'crown');
});
