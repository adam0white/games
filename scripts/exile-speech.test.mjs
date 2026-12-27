import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Raycaster, Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { animate, dispose, person } from '../experiments/exile/frontier/art/index.js';
import { costume } from '../experiments/exile/frontier/art/cloth.js';
import { faceListener } from '../experiments/exile/frontier/art/pose.js';
import { CAST } from '../experiments/exile/frontier/story/people.js';

function say(actor,line,time,options={}){
  // The conversation, the current reply and the world have distinct clocks.
  animate(actor,{action:'talk',dialogue:true,mood:'attentive',time:135+time,
    utterance:{line,time:11+time,start:11},...options});
}

test('Exile a reply rounds, spreads and closes the lips, pauses at punctuation and then listens',()=>{
  const actor=person(CAST[0]);
  try{
    const jaw=actor.getObjectByName('jaw'),mouth=actor.getObjectByName('smile');
    const sample=line=>{
      let width=1,narrow=1,open=0,last=0,pause=0;
      for(let i=0;i<=60;i++){
        const t=i/30;
        say(actor,line,t);
        width=Math.max(width,mouth.scale.x);
        narrow=Math.min(narrow,mouth.scale.x);
        open=Math.max(open,jaw.rotation.x);
        if(jaw.rotation.x>.039){
          if(last)pause=Math.max(pause,t-last);
          last=t;
        }
      }
      assert.ok(jaw.rotation.x<.01&&actor.getObjectByName('teeth').scale.y===0);
      return {open,width,narrow,pause};
    };
    const moon=sample('Moon'),see=sample('See');
    assert.ok(moon.narrow<.9&&see.width>1.03&&moon.open>.065);
    assert.ok(sample('Mm.').open<.01);
    assert.ok(sample('Wait. Go.').pause>sample('Wait go.').pause+.2);
    assert.ok(sample('').open<.01);
  }finally{dispose(actor);}
});

test('Exile the listener can change shoulders without hiding either pupil or accumulating a turn',()=>{
  for(const spec of CAST.filter(c=>c.id==='ivo'||c.id==='oda')){
    const actor=person(spec),p=costume(spec);
    try{
      actor.position.set(7,3,-16);
      actor.rotation.y=2.31;
      const mesh=actor.children[0],head=actor.getObjectByName('head'),eyes=actor.getObjectByName('eyes');
      const iris=mesh.skeleton.bones.indexOf(eyes);
      for(const side of [-1,1]){
        say(actor,'Here.',0,{reduced:true});
        const target=head.localToWorld(new Vector3(side*.87,.107+.31*side,1.41));
        const before=head.rotation.y;
        faceListener(actor,target);
        const turn=head.rotation.y-before;
        assert.ok(turn*side>.11&&Math.abs(turn)<.36);
        assert.ok(eyes.position.x*side>.0006&&eyes.position.y*side>0);
        const gaze=eyes.position.clone();
        faceListener(actor,target);
        assert.ok(eyes.position.distanceTo(gaze)<1e-10);
        assert.ok(Math.abs(head.rotation.y-before-turn)<1e-10);
        actor.updateMatrixWorld(true);mesh.skeleton.update();
        const direction=new Vector3(0,0,-1).transformDirection(head.matrixWorld);
        for(const s of [-1,1]){
          const from=head.localToWorld(new Vector3(.034*p.eyes*s,.107,.43));
          const hit=new Raycaster(from,direction).intersectObject(mesh,false)[0];
          assert.equal(mesh.geometry.attributes.skinIndex.getX(hit.face.a),iris,spec.name+' eye '+s);
        }
      }
    }finally{dispose(actor);}
  }
});

test('Exile delivery varies by person, survives frame skips and stays still with reduced motion',()=>{
  const line='Look up. Meet me by the bridge.';
  function read(spec,step,reduced=false){
    const actor=person(spec),poses=[];
    try{
      const joint=id=>actor.getObjectByName(id);
      const jaw=joint('jaw'),eyes=joint('eyes'),socket=joint('socket'),brow=joint('brow1'),mouth=joint('smile');
      for(let frame=0;frame<=60*17;frame+=step){
        say(actor,line,frame/60,{dt:step/60,reduced});
        if(frame%4===0)poses.push([jaw.rotation.x,eyes.position.x,eyes.position.y,socket.scale.y,
          brow.position.y,brow.rotation.z,mouth.position.y,mouth.scale.x,mouth.rotation.z]);
      }
      return poses;
    }finally{dispose(actor);}
  }
  const a=read(CAST[0],4),b=read(CAST[3],4);
  assert.deepEqual(read(CAST[0],1),a);
  assert.notDeepEqual(a.map(q=>q[0]),b.map(q=>q[0]));
  const blinks=[];
  for(let i=1;i<a.length;i++)if(a[i][3]<.19&&a[i-1][3]>=.19)blinks.push(i);
  const intervals=blinks.slice(1).map((at,i)=>at-blinks[i]);
  assert.ok(Math.max(...intervals)-Math.min(...intervals)>3,'blink spacing varies by more than 200 ms');
  assert.notDeepEqual(a.map(q=>q[3]),b.map(q=>q[3]));
  const still=read(CAST[0],4,true);
  for(const pose of still)assert.deepEqual(pose,still[0]);
});

test('Exile a walking speaker keeps the same stride and returns to the ordinary face after a reply',()=>{
  const subject=person(CAST[4]),other=person(CAST[4]);
  try{
    let open=0;
    for(const time of [0,.28,.61,1.06]){
      const state={action:'walk',speed:1.48,time};
      animate(other,state);
      animate(subject,{...state,dialogue:true,line:'Keep moving.'});
      faceListener(subject,new Vector3(.61,1.64,1.4));
      open=Math.max(open,subject.getObjectByName('jaw').rotation.x);
      for(const id of ['foot-1','foot1','palm1','palm-1']){
        const position=actor=>actor.getObjectByName(id).getWorldPosition(new Vector3());
        assert.ok(position(subject).distanceTo(position(other))<1e-8,id);
      }
    }
    assert.ok(open>.04,'the speaker answers without breaking stride');
    for(const actor of [subject,other])animate(actor,{action:'idle',time:2});
    for(const id of ['jaw','smile','eyes','socket','head']){
      const transform=actor=>{
        const joint=actor.getObjectByName(id);
        joint.updateMatrix();
        return joint.matrix.elements;
      };
      assert.deepEqual(transform(subject),transform(other),id);
    }
  }finally{dispose(subject);dispose(other);}
});
