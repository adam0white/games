// Check the rendered skin, not just the skeleton. A plumb weight is almost
// half a metre below a hand which itself clears the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Line3, Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { person, prop, animate, dispose } from '../experiments/exile/frontier/art/index.js';
import { placeResident } from '../experiments/exile/frontier/view.js';
import { createWorld } from '../experiments/exile/frontier/simulation.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { CAST } from '../experiments/exile/frontier/story/people.js';
import { speaker } from '../experiments/exile/frontier/story/treaty.js';
import { seaPeople } from '../experiments/exile/frontier/story/straits.js';
import { wayfarer } from '../experiments/exile/frontier/wayfarers.js';
import { TRADES } from '../experiments/exile/frontier/guilds.js';

function frame(actor,state){
  animate(actor,state);
  actor.updateMatrixWorld(true);
  actor.traverse(node=>node.skeleton?.update());
}
const at=(actor,id)=>actor.getObjectByName(id).getWorldPosition(new Vector3());
function lowest(actor){
  const v=new Vector3();
  let lowest=Infinity;
  actor.traverse(m=>{
    if(!m.isMesh)return;
    const {index,drawRange}=m.geometry;
    const end=Math.min(index.count,drawRange.start+drawRange.count);
    const visited=new Set();
    for(let i=drawRange.start;i<end;i++){
      const j=index.getX(i);
      if(visited.has(j))continue;
      visited.add(j);
      lowest=Math.min(lowest,m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld).y);
    }
  });
  return lowest;
}
function folded(actor,s){
  const elbow=at(actor,'elbow'+s),wrist=at(actor,'palm'+s),knee=at(actor,'knee'+s);
  const thigh=new Line3(at(actor,'hip'+s),knee);
  const shin=new Line3(knee,at(actor,'foot'+s));
  const sample=new Vector3(),near=new Vector3();
  let closest=Infinity;
  for(let i=0;i<=12;i++){
    sample.lerpVectors(elbow,wrist,i/12);
    for(const leg of [thigh,shin]){
      leg.closestPointToPoint(sample,true,near);
      closest=Math.min(closest,sample.distanceTo(near));
    }
  }
  return closest;
}
const guests=[
  {...speaker({day:1},'dena'),handToolRole:'carter',task:'haul'},
  {...speaker({day:1},'lev'),handToolRole:'miller',task:'mill'},
];
test('Sentries, posts, craftspeople and guests can nod off and rise without striking their knees or the floor',()=>{
  const guards=['raider','archer','captain','king'].map((role,i)=>({role,seed:'e'+(i+3)}));
  for(const spec of [...guards,...guests,...seaPeople,wayfarer(1,TRADES[0])]){
    const actor=person(spec),name=spec.name??spec.role;
    try{
      frame(actor,{time:0,action:'idle',drawn:false,task:spec.task});
      let root=at(actor,'root'),time=0;
      for(const action of ['doze','idle']){
        for(let f=0;f<50;f++){
          time+=.033;
          frame(actor,{time,dt:.033,action,drawn:false,task:spec.task,freight:spec.trade?'bread':undefined});
          const now=at(actor,'root');
          assert(Math.abs(now.y-root.y)<.064,name+' moved abruptly');
          if(f===12)assert(action==='doze'?now.y>.56:now.y<.54,name+' changed posture too quickly');
          root=now;
          if(!(f%3))assert(lowest(actor)>-.076,name+' clipped the floor while settling or rising');
        }
        if(action==='doze'){
          assert(root.y<.25&&actor.getObjectByName('socket').scale.y<.05,name);
          for(const s of [-1,1]){
            assert.equal(actor.getObjectByName('job'+s).scale.x,0);
            assert(folded(actor,s)>.081,name+' crossed the knee');
          }
        }else{
          assert(root.y>.85,name+' did not rise');
          if(guests.includes(spec)||seaPeople.includes(spec)){
            assert.equal(actor.getObjectByName('job1').scale.x,1,name+' lost a tool');
            assert(at(actor,'job1').distanceTo(at(actor,'palm1'))<.002,name+' dropped a tool');
          }
        }
      }
    }finally{dispose(actor);}
  }
});

test('A trapped worker raises a hand. The driver reaches back only while stopped.',()=>{
  const worker=person({role:'smith',seed:'ferrin'}),cart=prop('cart',{seed:'auger',freight:true});
  try{
    frame(worker,{action:'sit',drawn:false,time:.65});
    const before=at(worker,'palm1');
    frame(worker,{action:'sit',drawn:false,time:.68,calling:true});
    assert(at(worker,'palm1').y-before.y>.21);
    const reach=(checking,speed)=>{
      frame(cart,{time:2.5,grade:0,travel:0,checking,speed});
      return at(cart.getObjectByName('Exile · drover'),'palm1');
    };
    const hand=reach(false,0);
    assert(hand.z-reach(true,0).z>.25);
    assert(reach(true,1).distanceTo(reach(false,1))<.002);
  }finally{dispose(worker);dispose(cart);}
});

test('The driver can doze on the bench, then sits upright with the reins once moving.',()=>{
  const cart=prop('cart',{seed:'auger',freight:true});
  try{
    const driver=cart.getObjectByName('Exile · drover');
    const bench=at(driver,'root').y;
    const pose=(action,speed)=>{
      for(let i=0;i<14;i++){
        frame(cart,{time:2.5+i*.033,dt:.033,action,speed,travel:0});
        assert(Math.abs(at(driver,'root').y-bench)<.01,'seat lifted off the bench');
      }
      return {head:at(driver,'head'),seat:at(driver,'root'),eye:driver.getObjectByName('socket').scale.y,
        hand:at(driver,'palm1')};
    };
    const awake=pose('sit',1),asleep=pose('doze',0);
    assert(asleep.eye<.05&&asleep.head.z-awake.head.z>.08);
    assert(asleep.seat.distanceTo(awake.seat)<.01);
    for(const s of [-1,1])assert(folded(driver,s)>.081);
    // A position packet can arrive before the next driver action.
    const moving=pose('doze',1);
    assert(moving.eye>.4);
    assert(moving.head.distanceTo(awake.head)<.01);
    assert(moving.hand.distanceTo(awake.hand)<.01);
  }finally{dispose(cart);}
});

test('A visitor can walk around a seated speaker without moving the hips, knees or heels',()=>{
  const ground=createWorld({seed:4117,difficulty:'hearth'});
  for(const spec of [CAST[0],seaPeople[0],wayfarer(1,TRADES[0])]){
    const npc=person(spec),anchor={x:-36,z:24,yaw:Math.PI};
    const joints=['root','knee-1','knee1','foot-1','foot1'];
    let fixed,open=0;
    try{
      for(let i=0;i<=120;i++){
        const angle=i*Math.PI/30,dialogue=i>=60&&i<105;
        const viewer={x:anchor.x+2*Math.sin(angle),z:anchor.z+2*Math.cos(angle)};
        // The workstation wanders with the clock, even at rest.
        const spot={...anchor,x:anchor.x+.14*Math.sin(angle),yaw:anchor.yaw+.15*Math.sin(angle)};
        placeResident(npc,spot,viewer,{ground,time:i/30,dt:1/30,distance:2,action:'sit',dialogue,
          task:'rest',utterance:{time:i/30,start:2,line:'There are horses by the water.'}});
        if(!i){
          fixed=joints.map(name=>at(npc,name));
          assert(fixed[0].y-npc.position.y<.24,'already seated on arrival');
        }
        assert(Math.abs(npc.rotation.y)<1e-8,'the visitor turned the whole actor');
        for(const [j,name] of joints.entries()){
          assert(at(npc,name).distanceTo(fixed[j])<.001,spec.name+' slid at '+name);
        }
        if(dialogue)open=Math.max(open,npc.getObjectByName('jaw').rotation.x);
      }
      assert(open>.04,spec.name+' stayed silent');
    }finally{dispose(npc);}
  }
});

test('The head and shoulders acknowledge a passer-by, ignore someone behind and return to work',()=>{
  const ground=createWorld({seed:4117,difficulty:'hearth'}),spot={x:-36,z:24,yaw:Math.PI};
  for(const action of ['idle','sit','doze']){
    const npc=person(CAST[0]),control=person(CAST[0]);
    try{
      const yaw=(actor,bone)=>actor.getObjectByName(bone).rotation.y;
      const turn=bone=>yaw(npc,bone)-yaw(control,bone);
      for(let i=0;i<160;i++){
        const angle=i<30?2.4:.89;
        const update=(actor,theta)=>placeResident(actor,spot,
          {x:spot.x+3*Math.sin(theta),z:spot.z+3*Math.cos(theta)},
          {action,time:i/30,dt:1/30,ground,task:'haul',distance:3});
        update(npc,angle);
        update(control,Math.PI);
        assert(Math.abs(npc.rotation.y)<1e-8);
        assert(Math.abs(turn('head'))<.56&&Math.abs(turn('chest'))<.20);
        if(i<30||i>142||action==='doze'){
          assert(Math.abs(turn('head'))<.005&&Math.abs(turn('chest'))<.005);
        }else if(i===55){
          assert(turn('head')>.23&&turn('chest')>.05);
          if(action==='sit')assert(npc.getObjectByName('head').rotation.x<-.12);
        }
        if(action==='idle'){
          assert.equal(npc.getObjectByName('job1').scale.x,1);
          assert(at(npc,'palm1').distanceTo(at(npc,'job1'))<.002);
        }
      }
    }finally{dispose(npc);dispose(control);}
  }
});

test('Mara eases her free hand off the coil, greets a friend and resumes work',()=>{
  const ground=createWorld({seed:4117,difficulty:'hearth'});
  const spot={x:-36,z:24,yaw:Math.PI},viewer={x:-37,z:27};
  const frames=[.033,.017,.05,.041,.025,.083,.025,.017];
  for(const tie of ['neutral','friend']){
    const npc=person(CAST[0]);
    let previous,time=0,highest=0;
    try{
      for(let i=0;i<130;i++){
        const dt=frames[i%frames.length];
        time+=dt;
        placeResident(npc,spot,viewer,{action:'idle',time,dt,ground,task:'haul',distance:Math.sqrt(10),tie});
        const hand=at(npc,'palm-1');
        if(previous)assert(hand.distanceTo(previous)<dt*3.6,tie+' hand jumped on frame '+i);
        previous=hand;
        highest=Math.max(highest,hand.y-npc.position.y);
        assert(at(npc,'palm1').distanceTo(at(npc,'job1'))<.002,'dropped the coil');
      }
      assert.equal(highest>1.45,tie==='friend','reserve the raised hand for a friend');
      assert(npc.worldToLocal(previous).x>.08,'did not reach back to the coil');
    }finally{dispose(npc);}
  }
});

test('A half squat keeps both feet planted and can reverse without jumping or delaying a guard',()=>{
  const npc=person(CAST[3]);
  try{
    const dt=1/60;
    frame(npc,{time:0,action:'idle',drawn:false});
    const feet=[at(npc,'foot-1'),at(npc,'foot1')],standing=at(npc,'root');
    let last=standing;
    for(let i=1;i<=107;i++){
      frame(npc,{time:i*dt,dt,action:i<=49?'sit':'idle',drawn:false});
      const hips=at(npc,'root');
      assert(Math.abs(hips.y-last.y)<.033);
      for(const s of [-1,1])assert(at(npc,'foot'+s).distanceTo(feet[(s+1)/2])<.004);
      if(i===49){
        assert(hips.y<.44&&hips.z<-.17);
        assert(at(npc,'head').z>hips.z+.21,'weight stayed behind the feet');
      }
      last=hips;
    }
    assert(last.distanceTo(standing)<.02);
    frame(npc,{action:'sit',time:2});
    frame(npc,{action:'block',drawn:true,time:2+dt,dt});
    const blocked=at(npc,'palm1');
    frame(npc,{action:'block',drawn:true,time:2+dt});
    assert(at(npc,'palm1').distanceTo(blocked)<.001);
  }finally{dispose(npc);}
});

test('A carrier shifts weight before moving, then catches up without a sudden pivot',()=>{
  const ground=createWorld({seed:4117,difficulty:'hearth'});
  const npc=person(wayfarer(1,TRADES[0])),viewer={x:-36,z:28};
  try{
    const spot={x:-36,z:24,yaw:Math.PI};
    placeResident(npc,spot,viewer,{ground,dt:1/30,time:0,distance:4,action:'sit'});
    const anchor=npc.position.clone();
    let yaw=npc.rotation.y;
    for(let i=1;i<=100;i++){
      spot.speed=1.6;spot.yaw=0;spot.z=24-spot.speed*i/30;
      placeResident(npc,spot,viewer,{ground,dt:1/30,time:i/30,distance:viewer.z-spot.z,
        action:'idle',speed:spot.speed,freight:'bread'});
      if(i<18)assert(npc.position.distanceTo(anchor)<.001,'departed while seated');
      assert(Math.abs(npc.rotation.y-yaw)<.14,'turned more than eight degrees in one frame');
      yaw=npc.rotation.y;
    }
    assert(Math.abs(npc.position.z-spot.z)<.11);
    assert(Math.abs(Math.cos(yaw)+1)<.01);
  }finally{dispose(npc);}
});

test('Reassigning a seated speaker lets them stand in place before returning to their post',()=>{
  const ground=createWorld({seed:4117,difficulty:'hearth'}),npc=person(CAST[0]);
  const viewer={x:-36,z:27};
  try{
    let anchor,hips;
    for(let i=0;i<=108;i++){
      const task=i<12?'rest':'haul',dialogue=i<72;
      ground.residents.mara.task=task;
      const spot=residentSpot(ground,'mara');
      placeResident(npc,spot,viewer,{ground,time:i/30,dt:1/30,distance:3,action:i<12?'sit':'idle',
        task,dialogue,speed:0,utterance:{time:i/30,start:0,line:'I can take the cart.'}});
      anchor??=npc.position.clone();
      const now=at(npc,'root');
      if(hips)assert(hips.distanceTo(now)<.075,'jumped on reassignment');
      if(dialogue)assert(npc.position.distanceTo(anchor)<.001,'slid across the ground while speaking');
      if(i===71)assert(now.y-anchor.y>.84,'stayed seated on assignment');
      if(i===108){
        assert(Math.hypot(spot.x-anchor.x,spot.z-anchor.z)>.15,'task did not move the post');
        assert(Math.hypot(spot.x-npc.position.x,spot.z-npc.position.z)<.005);
      }
      hips=now;
    }
  }finally{dispose(npc);}
});

test('The carter and a relief trader brace on one knee to tamp stone, then rise to speak',()=>{
  const ground=createWorld({seed:40,difficulty:'hearth'}),viewer={x:-36,z:26};
  const spot={x:-36,z:24,yaw:Math.PI},dt=1/30;
  for(const spec of [CAST[0],wayfarer(40,'joiner')]){
    const npc=person(spec);
    try{
      let prev,near=Infinity,far=0;
      for(let i=0;i<240;i++){
        const working=i>=12,dialogue=i>=192,reduced=i>=129&&i<153;
        ground.market.camp.stone=i>=153&&i<192?0:1;
        placeResident(npc,{...spot,x:spot.x+.08*Math.sin(i/12)},viewer,{ground,time:i*dt,dt,distance:2,
          action:working?'mend':'idle',dialogue,reduced});
        const head=at(npc,'head'),palm=at(npc,'palm-1'),base=npc.position.y;
        if(prev)assert(head.distanceTo(prev.head)<.09,'jumped while changing stance');
        if(i>12)assert(npc.position.distanceTo(prev.here)<.001,'dragged the stone across the road');
        if(i>=50&&i<129){
          near=Math.min(near,palm.y-base);far=Math.max(far,palm.y-base);
          assert(at(npc,'palm1').distanceTo(at(npc,'knee1'))<.13);
        }
        if(i>129&&reduced)assert(Math.abs(palm.y-prev.palm.y)<.002,'repeated the stroke with reduced motion');
        if(i===191)assert(palm.y-base>.22,'worked with no stone');
        if(i===239)assert(head.y-base>1.35,'still facing the ground during the conversation');
        prev={head,palm,here:npc.position.clone()};
      }
      assert(near<.15&&far-near>.17,'hand missed the fill');
    }finally{dispose(npc);}
  }
});
