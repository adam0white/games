import { Quaternion, Vector3 } from '../../../kitchen/vendor/r187/three.module.js';
import { grip, reach } from './ik.js';
import { ramp } from '../valley.js';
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
  const dozing=state.action==='doze',speaking=!!state.dialogue;
  const packing=state.task==='mend'||a.job==='mend';
  const prev=a.from,changed=prev!==act||a.job!==state.task||a.dozing!==dozing||
    act==='sit'&&a.speaking!==speaking;
  a.dozing=dozing;a.speaking=speaking;
  const fixed=state.sailing||state.fixedSeat,landed=a.fixedSeat&&!fixed&&!state.stepDown;
  a.fixedSeat=!!fixed;
  a.from=act;a.job=state.task;
  // Only a seat on the ground calls for a squat. The bench and the
  // oars leave the scene with their vehicle. A driver stays on the box.
  const seat=Number(act==='sit'&&!state.driving&&!fixed);
  if(dt<0||landed||state.mounted||fixed||state.aiming||!routine.has(act)||!routine.has(prev)){
    a.seat=seat;a.fade=0;
    return;
  }
  if(changed) {
    const rises=low.has(act)||low.has(prev);
    a.transfer=a.seat!==seat;
    if(a.transfer){
      // Preserve the phase if they change their mind, begin speaking
      // or switch jobs halfway through putting their weight on the feet.
      a.seatFrom=a.seat;
      a.striding=act==='walk'||act==='run'||prev==='walk'||prev==='run';
      const urgent=state.alert||a.striding&&a.p.role==='hero';
      const duration=urgent?.44:a.striding&&!seat?.92:(seat?1.47:1.32)+.08*Math.sin(a.p.timing);
      a.fade=duration*Math.abs(seat-a.seat);
    }else if(rises)a.fade=packing?1.16:.36;
    else a.fade=act==='talk'||prev==='talk'||state.task ? .198 : .127;
    a.elapsed=0;
    a.stand=rises&&!state.driving&&!seat;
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

const brace=q=>ramp(0,.36,q)*ramp(1,.57,q);
const arm=new Quaternion(),elbow=new Quaternion(),palm=new Quaternion();
const knee=new Vector3();

// Push against the thighs on the way up. Keep the elbows outside the
// knees through the deep squat. Release the hands as the legs extend.
export function braceKnees(b,seat){
  const weight=ramp(.17,.46,seat)*ramp(1,.88,seat);
  const around=ramp(.38,.68,seat),release=ramp(.75,.94,seat);
  if(!weight)return;
  for(const s of [-1,1]){
    const hip=b['hip'+s],upper=b['arm'+s],lower=b['elbow'+s],hand=b['hand'+s];
    knee.copy(b['knee'+s].position).applyQuaternion(hip.quaternion).add(hip.position);
    arm.copy(upper.quaternion);elbow.copy(lower.quaternion);palm.copy(hand.quaternion);
    reach(b,s,knee.x+s*(.053+.052*around),Math.max(-.031,knee.y+.136-.098*around+.166*release),
      knee.z+.014+.132*around,s*.71,-.37,-1);
    upper.quaternion.slerp(arm,1-weight);
    lower.quaternion.slerp(elbow,1-weight);
    hand.rotation.z=.36*s;
    hand.quaternion.slerp(palm,1-weight);
  }
}

export function finishTransition(a) {
  if(!a.fade)return;
  const f=sat(a.elapsed/a.fade);
  const {b,saved,seatFrom,transfer}=a;
  const goal=Number(a.from==='sit');
  if(transfer)a.seat=lerp(seatFrom,goal,f);
  if(f>=1){a.fade=0;return;}
  const toward=1-f*f*(3-2*f);
  // The pelvis waits for the shoulders on descent. On rising, draw
  // the heels under the body first. The torso straightens last.
  let hips=toward;
  if(transfer){
    const from=ramp(.09,.74,seatFrom);
    if(from!==goal)hips=(ramp(.09,.74,a.seat)-goal)/(from-goal);
  }
  b.root.position.lerp(sole.fromArray(saved,0),hips);
  for(let i=0;i<body.length;i++){
    b[body[i]].quaternion.slerp(source.fromArray(saved,3+i*4),toward);
  }
  if(transfer){
    // The saved pose already includes the lean at the interruption.
    const lean=brace(a.seat)-toward*brace(seatFrom);
    b.spine.rotation.x+=.47*lean;
    b.chest.rotation.x+=.16*lean;
    b.neck.rotation.x-=.24*lean;
    b.head.rotation.x-=.18*lean;
    b.cloak.rotation.x-=.43*lean;
  }else if(a.stand)plantFeet(b);
  for(const s of [-1,1]){
    const tool=b['job'+s];
    if(!tool.scale.x)continue;
    // Pick up the sounding weight, flax or coil only once both wrists
    // can clear the ground. Neither arm carries a tool while seated.
    if(a.transfer?a.seat>.17:a.stand&&b.root.position.y<.52){tool.scale.setScalar(0);continue;}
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
