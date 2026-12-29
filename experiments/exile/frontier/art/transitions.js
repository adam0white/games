import { Quaternion, Vector3 } from '../../../kitchen/vendor/r187/three.module.js';
import { grip } from './ik.js';
import { lerp, sat, TAU } from './forms.js';

const body=['root','spine','chest','neck','head','braid','cloak','tailL','tailR'];
for(const s of [-1,1])for(const key of ['hip','knee','foot','arm','elbow','hand'])body.push(key+s);
const routine=new Set(['idle','talk','walk','run','kneel','sit','gather','carry','fish','feed']);
const low=new Set(['kneel','sit','gather']);
const source=new Quaternion(),sole=new Vector3();

// Keep the last rendered pose, including a partly completed transition.
// Combat has its own keyframes locked to simulation ticks. A blend must never
// delay a strike, a guard, a dodge or an involuntary fall.
export function beginTransition(a,act,state,dt) {
  const dozing=state.action==='doze';
  const prev=a.from,changed=prev!==act||a.job!==state.task||a.dozing!==dozing;
  a.dozing=dozing;
  const landed=a.boating&&!state.sailing;
  a.boating=!!state.sailing;
  a.from=act;a.job=state.task;
  // At the shallows the seat and oars leave the scene together. Never
  // keep a seated pose hovering on the bank after the hull is gone.
  if(dt<0||landed||state.mounted||state.sailing||state.aiming||!routine.has(act)){
    a.fade=0;
    return;
  }
  if(changed) {
    if(!routine.has(prev)){a.fade=0;return;}
    const rises=low.has(act)||low.has(prev);
    a.fade=rises ? .36 : act==='talk'||prev==='talk'||state.task ? .198 : .127;
    a.elapsed=0;
    // A seated driver’s boots hang below the bench throughout a nod.
    a.stand=rises&&!state.driving;
    const saved=a.saved??=new Float32Array(body.length*4+3);
    a.b.root.position.toArray(saved,0);
    for(let i=0;i<body.length;i++)a.b[body[i]].quaternion.toArray(saved,3+i*4);
  }
  if(a.fade)a.elapsed+=dt;
}

function plantFeet(b) {
  let minY=0;
  for(const s of [-1,1])for(const z of [-.081,.191]){
    sole.set(0,-.081,z);
    for(let part=b['foot'+s];part;part=part.parent){
      sole.applyQuaternion(part.quaternion).add(part.position);
      if(part===b.root)break;
    }
    minY=Math.min(minY,sole.y);
  }
  b.root.position.y-=minY;
}

export function finishTransition(a) {
  if(!a.fade)return;
  const f=sat(a.elapsed/a.fade);
  if(f>=1){a.fade=0;return;}
  const toward=1-f*f*(3-2*f);
  const {b,saved}=a;
  b.root.position.lerp(sole.fromArray(saved,0),toward);
  for(let i=0;i<body.length;i++){
    b[body[i]].quaternion.slerp(source.fromArray(saved,3+i*4),toward);
  }
  if(a.stand)plantFeet(b);
  for(const s of [-1,1]){
    const tool=b['job'+s];
    if(!tool.scale.x)continue;
    // Pick up the sounding weight, flax or coil only once both wrists
    // can clear the ground. Neither arm carries a tool while seated.
    if(a.stand&&b.root.position.y<.52){tool.scale.setScalar(0);continue;}
    const {x,y,z}=tool.rotation;
    grip(b,tool,s);
    tool.rotation.set(x,y,z);
  }
}

// The lower edge responds after the shoulders turn. Use the animation clock
// and accumulated stride for flutter so changing speed doesn't skip a beat.
export function drape(a,t,dt,move,swing,ride,sit,hung,speed) {
  const {b}=a;
  const yaw=a.mesh.parent?.rotation.y??0;
  if(dt<0||a.yaw==null) {
    a.turn=0;a.drag=0;a.yaw=yaw;a.pace=speed;
  }else if(dt>0){
    const d=yaw-a.yaw;
    const twist=Math.atan2(Math.sin(d),Math.cos(d));
    const pull=Math.max(-.136,Math.min(.246,(speed-a.pace)*.016/dt));
    a.drag=lerp(a.drag,pull,1-Math.exp(-11.44*dt));
    a.turn=lerp(a.turn,Math.max(-.344,Math.min(.344,twist*.064/dt)),1-Math.exp(-9.11*dt));
    a.yaw=yaw;a.pace=speed;
  }
  const still=sit||ride||hung;
  const spread=sit?.364:ride?.312:hung?.098+.093*move:.095+.34*move+.121*sat((speed-2.2)/2.5);
  const drag=still?0:a.drag;
  const bend=still?.26*a.turn:a.turn;
  const beat=t*3.176+TAU*a.gait;
  b.cloak.rotation.set(spread+.031*Math.sin(t*2.38)+.38*drag,.045*swing-bend*.377,-.029*swing+bend*.091);
  const hem=sit?.921:ride?1.095:.083+.245*move+.126*sat((speed-2.2)/2.5)+drag;
  b.tailL.rotation.set(hem+.112*Math.sin(beat),.057-bend,-.073+.055*swing+.317*bend);
  b.tailR.rotation.set(hem+.135*Math.sin(beat+1.3),-.057-bend,.073+.055*swing+.317*bend);
  b.braid.rotation.z-=.516*bend;
}
