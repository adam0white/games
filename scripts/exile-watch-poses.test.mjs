// Check the rendered skin, not just the skeleton. A plumb weight is almost
// half a metre below a hand which itself clears the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Line3, Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { person, prop, animate, dispose } from '../experiments/exile/frontier/art/index.js';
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
        for(let f=0;f<13;f++){
          time+=.033;
          frame(actor,{time,dt:.033,action,drawn:false,task:spec.task,freight:spec.trade?'bread':undefined});
          const now=at(actor,'root');
          assert(Math.abs(now.y-root.y)<.172,name+' moved abruptly');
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
