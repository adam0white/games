// Fit the stance to the walkable surface, in the actor's local axes. Ignore a
// sample across a precipice or into water. The opposite sample still provides
// a usable slope at a bridge rail. None of these offsets move the game body.
import { Vector3, Quaternion, Euler } from '../../../kitchen/vendor/r187/three.module.js';
import { clamp, floorAt, hallAt, waterLevel, ramp } from '../valley.js';
import { atSea, seaFloor, tideLevel } from '../tidewater.js';
import { sat, lerp } from './forms.js';

const up=new Vector3(0,1,0),normal=new Vector3();
const coast=(w,x,z)=>seaFloor(w.seed,x,z);
function grade(w,x,z,u,v,d,y,level,surface){
  const a=surface(w,x-u*d,z-v*d),b=surface(w,x+u*d,z+v*d);
  const validA=a>level&&Math.abs(a-y)<d*1.22+.065;
  const validB=b>level&&Math.abs(b-y)<d*1.22+.065;
  if(validA&&validB)return (b-a)/(2*d);
  if(validA)return (y-a)/d;
  return validB?(b-y)/d:0;
}

function support(actor,group,state,horse){
  const w=state.ground;
  if(!w||state.airborne||state.sailing||state.swimming||state.distance>19||!group)return;
  const {x,y,z}=group.position,yaw=group.rotation.y,shore=atSea(x);
  const water=shore?tideLevel(w):waterLevel(w),surface=shore?coast:floorAt;
  if(hallAt(x)||y<=water)return;
  const p=actor.support??={tilt:new Quaternion()};
  if(p.seed===w.seed&&p.bridge===w.built?.bridge&&p.horse===horse&&p.water===water&&p.x===x&&p.y===y&&p.z===z&&p.yaw===yaw)return p.usable?p:null;
  p.seed=w.seed;p.bridge=w.built?.bridge;p.horse=horse;p.water=water;p.x=x;p.y=y;p.z=z;p.yaw=yaw;
  const c=Math.cos(yaw),s=Math.sin(yaw),h=surface(w,x,z);
  p.usable=false;
  if(h<=water||Math.abs(h-y)>.237)return;
  const side=grade(w,x,z,c,-s,horse?.297:.191,h,water,surface);
  const front=grade(w,x,z,s,c,horse?.627:.327,h,water,surface);
  const magnitude=Math.hypot(side,front),limit=horse?.71:.986;
  if(magnitude<.015&&Math.abs(h-y)<.012)return;
  const factor=magnitude>limit?limit/magnitude:1;
  p.usable=true;p.side=side*factor;p.front=front*factor;p.delta=h-y;
  normal.set(-p.side,1,-p.front);
  p.lift=normal.length()-1;
  p.tilt.setFromUnitVectors(up,normal.normalize());
  return p;
}

const saddleOffset=new Vector3(),seat=new Vector3(0,.414,-.11);
export function quadrupedStance(actor,state){
  const plane=support(actor,actor.group,state,true);
  if(!plane)return;
  const root=actor.b.root;
  root.position.y+=plane.delta+actor.data.origin*plane.lift;
  root.quaternion.premultiply(plane.tilt);
}
export function riderStance(actor,state){
  const plane=support(actor,actor.mesh.parent,state,true);
  if(!plane)return;
  const {root,spine}=actor.b;
  // Rotate the stirrups with the horse, but let the rider balance above them.
  saddleOffset.copy(seat).applyQuaternion(plane.tilt).sub(seat);
  saddleOffset.y+=plane.delta+1.08*plane.lift;
  root.position.addScaledVector(saddleOffset,1/actor.p.height);
  root.quaternion.premultiply(plane.tilt);
  spine.rotation.x+=Math.atan(plane.front)*.71;
  spine.rotation.z-=Math.atan(plane.side)*.68;
}

const thighLength=Math.hypot(.447,.022),shinLength=Math.hypot(.406,.044);
const maxReach=thighLength+shinLength-.001;
const start=new Vector3(),axis=new Vector3(),pull=new Vector3(),joint=new Vector3();
const base=new Vector3(),footDir=new Vector3(),sole=new Vector3();
const rotation=new Euler(0,0,0,'YXZ'),reverse=new Quaternion(),inv=new Quaternion();

function foot(){
  return {target:new Vector3(),tilt:new Quaternion()};
}

function step(b,leg,side,plane,scale,climb,phase,move,run,duty,span){
  const {target,tilt}=leg,hip=b['hip'+side],knee=b['knee'+side],ankle=b['foot'+side];
  const swing=sat((phase-duty)/(1-duty));
  const lift=move*Math.sin(swing*Math.PI);
  const toe=swing?.69*move*Math.sin(swing*Math.PI*2):Math.max(0,phase/duty-.77)*move;
  if(climb){
    const t=swing?1-swing*swing*(3-2*swing):phase/duty;
    target.set(side*.139,0,(.5-t)*clamp(span,.36,.542)+.059);
  }else{
    target.copy(ankle.position).applyQuaternion(knee.quaternion).add(knee.position)
      .applyQuaternion(hip.quaternion).add(hip.position)
      .applyQuaternion(b.root.quaternion).add(b.root.position);
  }
  tilt.setFromEuler(rotation.set(toe,-side*.037,0)).premultiply(plane.tilt);
  // A level ankle puts the toe through an uphill surface. Compute the lowest
  // point of the actual sole, including the roll at the end of stance.
  sole.set(-plane.side,1,-plane.front).applyQuaternion(inv.copy(tilt).invert());
  const heel=Math.min(-.084*sole.z,.212*sole.z,.064*sole.z-.078*Math.abs(sole.x));
  target.y=plane.delta/scale+plane.side*target.x+plane.front*target.z+.08*sole.y-heel+
    lift*(climb?.294:.143+.142*run);
  start.copy(hip.position).applyQuaternion(b.root.quaternion).add(b.root.position);
  const dx=start.x-target.x,dz=start.z-target.z;
  const reach=Math.sqrt(Math.max(.04,maxReach*maxReach-dx*dx-dz*dz));
  return (start.y-reach-target.y)*(1-lift);
}

function solve(b,s,leg,squat=0){
  const hip=b['hip'+s],knee=b['knee'+s],ankle=b['foot'+s];
  axis.copy(leg.target).sub(b.root.position).applyQuaternion(reverse).sub(hip.position);
  const reach=clamp(axis.length(),.086,maxReach);
  axis.normalize();
  pull.set(s*(.106+.22*squat),squat,1);
  pull.addScaledVector(axis,-pull.dot(axis)).normalize();
  const along=.5*(reach+(thighLength**2-shinLength**2)/reach);
  joint.copy(axis).multiplyScalar(along).addScaledVector(pull,Math.sqrt(Math.max(0,thighLength**2-along**2)));
  footDir.copy(axis).multiplyScalar(reach).sub(joint);
  hip.quaternion.setFromUnitVectors(base.copy(knee.position).normalize(),joint.normalize());
  inv.copy(hip.quaternion).invert();
  footDir.applyQuaternion(inv).normalize();
  knee.quaternion.setFromUnitVectors(base.copy(ankle.position).normalize(),footDir);
  ankle.quaternion.copy(knee.quaternion).invert().multiply(inv).multiply(reverse).multiply(leg.tilt);
}

const deckFoot=foot();
export function deckStance(b){
  reverse.copy(b.root.quaternion).invert();
  for(const s of [-1,1]){
    deckFoot.target.set(s*.203,.08,s===1?-.126:.071);
    deckFoot.tilt.setFromEuler(rotation.set(0,-s*.116,0));
    solve(b,s,deckFoot);
  }
}

const thigh=new Quaternion(),shin=new Quaternion(),boot=new Quaternion();
// Keep both boots planted while bearing weight. Once the hips touch
// down, reach one foot out first, rolling back onto the heels.
export function restFeet(a,side,state){
  const {b,p}=a,seat=state?a.seat:0;
  const plane=seat&&seatPlane(a,state);
  const stride=seat&&a.striding?ramp(.24,0,seat):0;
  reverse.copy(b.root.quaternion).invert();
  for(const s of [-1,1]){
    const extend=seat?ramp(s===side?.65:.70,1,seat):0;
    const {target,tilt}=deckFoot;
    const turn=lerp(s===side?.091:.223,.25,extend);
    const roll=1.09*extend;
    tilt.setFromEuler(rotation.set(-roll,s*turn,0));
    target.set(s*lerp(p.figure.stance*.5,.308,extend),.08*Math.cos(roll)+.084*Math.sin(roll),
      lerp(-.019+s*side*.078,.42,extend));
    if(plane){
      tilt.premultiply(plane.tilt);
      target.y+=plane.delta/p.height+plane.front*target.z+plane.side*target.x;
    }
    // Ease out of the last step and into the first, including a
    // departure from a roadside stop in the middle of a stride.
    if(stride){
      thigh.copy(b['hip'+s].quaternion);
      shin.copy(b['knee'+s].quaternion);
      boot.copy(b['foot'+s].quaternion);
    }
    solve(b,s,deckFoot,ramp(0,.62,seat));
    if(stride){
      b['hip'+s].quaternion.slerp(thigh,stride);
      b['knee'+s].quaternion.slerp(shin,stride);
      b['foot'+s].quaternion.slerp(boot,stride);
    }
  }
}

export function seatPlane(a,state){
  return support(a,a.mesh.parent,state,false);
}

const planted=new Set(['idle','walk','run','carry','block','talk','feed','climb','fish','work','strike','bow','parry']);
// A shorter step on steep grades prevents the downhill leg from pulling
// the whole pelvis down at the instant of double support.
export function stepRate(actor,state,act){
  if(!state.ground||state.mounted||!['walk','run','climb'].includes(act))return 1;
  const plane=support(actor,actor.mesh.parent,state,false);
  return plane?1+Math.abs(plane.front)*.778:1;
}

export function stance(actor,state,act,u,move,run,duty,span,dt){
  if(!planted.has(act)||actor.fade&&actor.stand)return;
  const plane=support(actor,actor.mesh.parent,state,false);
  if(!plane){actor.lower=0;return;}
  const {b,p}=actor,climb=act==='climb';
  const feet=actor.feet??=[foot(),foot()];
  const left=step(b,feet[0],-1,plane,p.height,climb,u,move,run,duty,span);
  const right=step(b,feet[1],1,plane,p.height,climb,(u+.5)%1,move,run,duty,span);
  const lower=clamp(Math.max(left,right),Math.abs(plane.front)*.138*move,.22);
  // Bend immediately at a rise. Straighten more slowly as the back foot
  // leaves the ground. Both feet keep their animation's fore/aft targets.
  actor.lower=dt<0?lower:Math.max(lower,(actor.lower??0)-dt*1.37);
  b.root.position.y-=actor.lower;
  reverse.copy(b.root.quaternion).invert();
  solve(b,-1,feet[0]);solve(b,1,feet[1]);
  if(act==='walk'||act==='run'||climb){
    const lean=plane.front*(climb?.306:.134)*move;
    b.spine.rotation.x+=lean;b.neck.rotation.x-=lean*.72;
  }
}

// A moving stirrup and the free boot use the same thigh and shin lengths
// as a planted stance. Ease into the exact walking and riding poses at the ends.
export function stirrup(actor,state,s,x,y,z,weight){
  if(!weight)return;
  const {b,p}=actor;
  thigh.copy(b['hip'+s].quaternion);shin.copy(b['knee'+s].quaternion);boot.copy(b['foot'+s].quaternion);
  reverse.copy(b.root.quaternion).invert();
  deckFoot.target.set(x,y,z).multiplyScalar(1/p.height);
  deckFoot.tilt.identity();
  const plane=y<.5&&seatPlane(actor,state);
  if(plane){
    const planted=ramp(.5,.1,y);
    deckFoot.target.y+=planted*(plane.delta+plane.side*x+plane.front*z)/p.height;
    deckFoot.tilt.slerp(plane.tilt,planted);
  }
  solve(b,s,deckFoot,1);
  b['hip'+s].quaternion.slerp(thigh,1-weight);
  b['knee'+s].quaternion.slerp(shin,1-weight);
  b['foot'+s].quaternion.slerp(boot,1-weight);
}
