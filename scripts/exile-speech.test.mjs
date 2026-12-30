import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Raycaster, Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { animate, dispose, person } from '../experiments/exile/frontier/art/index.js';
import { costume } from '../experiments/exile/frontier/art/cloth.js';
import { faceListener } from '../experiments/exile/frontier/art/pose.js';
import { motion } from '../experiments/exile/frontier/art/rig.js';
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

test('Halfway through a blink the upper lid covers the top of a round iris',()=>{
  const actor=person(CAST[0]);
  try{
    const mesh=actor.children[0],head=actor.getObjectByName('head');
    const {skinIndex,position}=mesh.geometry.attributes;
    const iris=mesh.skeleton.bones.indexOf(actor.getObjectByName('eyes'));
    const ids=[];
    for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===iris&&position.getX(i)>0)ids.push(i);
    const sample=time=>{
      animate(actor,{action:'talk',dialogue:true,time,utterance:{line:'At the mill.',time}});
      actor.updateMatrixWorld(true);mesh.skeleton.update();
      if(time&&Math.abs(motion(actor).voice.blink-.5)>.08)return;
      const pts=ids.map(i=>head.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(i,new Vector3()))));
      const centre=(k)=>.5*(Math.max(...pts.map(v=>v[k]))+Math.min(...pts.map(v=>v[k])));
      const span=Math.max(...pts.map(v=>v.y))-Math.min(...pts.map(v=>v.y));
      const visible=dy=>{
        const from=head.localToWorld(new Vector3(centre('x'),centre('y')+dy,.43));
        const hit=new Raycaster(from,new Vector3(0,0,-1).transformDirection(head.matrixWorld)).intersectObject(mesh,false)[0];
        return skinIndex.getX(hit.face.a)===iris;
      };
      return {span,upper:visible(.003),lower:visible(-.002)};
    };
    const open=sample(0);
    assert.ok(open.upper&&open.lower);
    let half;
    for(let i=1;i<600&&!half;i++)half=sample(i/120);
    assert.ok(half);
    assert.ok(Math.abs(half.span-open.span)<.0001,'the iris changed diameter before the lids met');
    assert.ok(!half.upper&&half.lower,'only the upper half should be covered');
  }finally{dispose(actor);}
});

test('A question holds the listener’s gaze briefly and a quick answer releases the tilt smoothly',()=>{
  for(const id of ['mara','oda']){
    const actor=person(CAST.find(c=>c.id===id));
    const pose=(line,time,start=0,reduced=false)=>{
      say(actor,line,time,{reduced,utterance:{line,time,start}});
      const {b}=motion(actor);
      return {tilt:b.head.rotation.z,brows:b.brow1.position.y+b['brow-1'].position.y,
        jaw:b.jaw.rotation.x,glance:b.eyes.position.length()};
    };
    try{
      const t=.72;
      const plain=pose('Here.',t),ask=pose('Here?',t);
      assert.ok(ask.jaw<.005&&plain.jaw<.005,'both words have finished');
      assert.ok(ask.brows>plain.brows+.004);
      assert.ok(Math.abs(ask.tilt-plain.tilt)>.05);
      assert.ok(ask.glance<plain.glance*.5);
      const reply=pose('Yes.',t+1/30,t);
      assert.ok(Math.abs(reply.tilt-ask.tilt)<.01,'head snapped back on a quick reply');
      assert.deepEqual(pose('Here?',2),pose('Here.',2));
      assert.deepEqual(pose('Here?',t,0,true),pose('Here.',t,0,true));
    }finally{dispose(actor);}
  }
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

test('Moon, See and Five show distinct contacts during ordinary frame sampling',async()=>{
  const {delivery}=await import('../experiments/exile/frontier/art/articulation.js');
  const speaker={p:{seed:'mara'}};
  function read(line){
    const shapes=[];
    for(let i=0;i<=60;i++){
      const v=delivery(speaker,{time:i/30,line});
      const {open,seal,bite,lip}=v;
      if(v.active)shapes.push(seal>.8?'M':bite>.8?'V':open>.3?lip<-.55?'E':lip>.55?'O':'A':'-');
      else assert.equal(open+seal+bite+Math.abs(lip),0);
    }
    return shapes.join('');
  }
  assert.match(read('Moon'),/M{3,}.*O{4,}/);
  assert.match(read('See'),/E{4,}/);
  assert.match(read('Five'),/V{2,}.*A{4,}.*V{2,}/);
  assert.equal(delivery(speaker,{line:'Five',time:.2,reduced:true}).active,false);
});

test('The carter gestures during a line, keeps the coil in hand and settles to listen',()=>{
  const actor=person(CAST[0]);
  const line='You owe me. Who calls from across the water? You know the bridge. Be there at dusk.';
  const joint=id=>actor.getObjectByName(id);
  const at=id=>joint(id).getWorldPosition(new Vector3());
  const palm=joint('palm-1');
  const read=(text,t,elapsed=t,reduced=false)=>{
    animate(actor,{action:'talk',dialogue:true,task:'haul',distance:2.25,time:11+t,dt:1/30,reduced,
      utterance:{line:text,time:t,start:t-elapsed}});
    assert.equal(joint('job1').scale.x,1);
    assert.ok(at('palm1').distanceTo(at('job1'))<.001,'the coil moved out of the grip');
    return joint('chest').worldToLocal(at('palm-1'));
  };
  try{
    const poses=[];
    for(let i=0;i<16*30;i++){
      const hand=read(line,i/30);
      poses.push({hand,wrist:palm.quaternion.clone()});
    }
    const rest=poses.at(-1);
    assert.ok(poses.slice(0,8*30).some(p=>rest.hand.distanceTo(p.hand)>.18),'no visible reach');
    for(const p of poses.slice(10*30)){
      assert.ok(rest.hand.distanceTo(p.hand)<.061,'the hand kept sweeping after the line');
      assert.ok(rest.wrist.angleTo(p.wrist)<.01,'the wrist turned while listening');
    }
    // A new reply can arrive before the hand has returned to the strap.
    const peak=poses.findIndex(p=>rest.hand.distanceTo(p.hand)>.18)/30;
    const out=read(line,peak),turn=palm.quaternion.clone();
    const reply=read('What?',peak+1/30,0);
    assert.ok(reply.distanceTo(out)<.054,'the new line snapped the hand back');
    assert.ok(turn.angleTo(palm.quaternion)<.18,'the wrist jumped on a new line');
    assert.ok(read('What?',peak+3,3).distanceTo(rest.hand)<.061);
    assert.ok(read(line,peak,peak,true).distanceTo(read(line,12,12,true))<1e-6);
    // The buckle is raised above the chest. Test the actual skinned
    // fingertips against the front of the garment in the listening pose.
    const mesh=actor.children[0],skin=mesh.geometry.attributes.skinIndex;
    actor.updateMatrixWorld(true);mesh.skeleton.update();
    const owner=i=>mesh.skeleton.bones[skin.getX(i)].name;
    const direction=new Vector3(0,0,-1).transformDirection(joint('chest').matrixWorld);
    let gap=Infinity;
    for(let i=0;i<skin.count;i++){
      if(!owner(i).endsWith('Tip-1'))continue;
      const tip=mesh.localToWorld(mesh.getVertexPosition(i,new Vector3()));
      const ray=new Raycaster(tip.addScaledVector(direction,-.08),direction,0,.22);
      const coat=ray.intersectObject(mesh,false).find(h=>/^(chest|spine|neck)$/.test(owner(h.face.a)));
      if(coat)gap=Math.min(gap,coat.distance-.08);
    }
    assert.ok(gap>=0&&gap<.016,'fingertips through the strap or floating above it');
  }finally{dispose(actor);}
});

test('The last e stays silent in horse and change. Horses and changes take two beats.',async()=>{
  const {delivery}=await import('../experiments/exile/frontier/art/articulation.js');
  for(const p of CAST){
    const speaker={p};
    const beats=line=>{
      let n=0,held=false;
      for(let i=0;i<120;i++){
        const {open,force}=delivery(speaker,{line,time:i/60});
        if(open>.4*force&&!held)n++;
        held=open>.4*force;
      }
      return n;
    };
    for(const line of ['Horse.','Change.','Bridge.','Twelve.','Since.','Purse.'])
      assert.equal(beats(line),1,p.name+' · '+line);
    for(const line of ['Horses.','Changes.','Little.','I am.','See each.'])
      assert.equal(beats(line),2,p.name+' · '+line);
  }
});

test('Mara holds the shared lip contact across two words but lets go for a pause',async()=>{
  const {delivery}=await import('../experiments/exile/frontier/art/articulation.js');
  const speaker={p:CAST.find(p=>p.id==='mara')};
  const closures=line=>{
    let frames='';
    for(let i=0;i<120;i++)frames+=delivery(speaker,{line,time:i/60}).seal>.8?'M':'-';
    return frames.match(/M+/g);
  };
  assert.equal(closures('From Mara.').length,1);
  assert.equal(closures('From… Mara.').length,2);
});
