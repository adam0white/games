// A mount command changes the shared seat immediately. Only these two
// displayed rigs need the intervening steps, even on another player's screen.
import { Vector3, Quaternion } from '../../../kitchen/vendor/r187/three.module.js';
import { follow } from '../../../kit/feel.js';
import { clamp, deltaAngle, floorAt, ramp, waterLevel } from '../valley.js';
import { animate, motion } from './rig.js';
import { reach } from './ik.js';
import { stirrup } from './footing.js';
import { holdReins } from './equitation.js';

const target=new Vector3(),start=new Vector3(),turn=new Quaternion();
const targetArm=new Quaternion(),targetElbow=new Quaternion();
const flankGap=.79;
const jointNames=['root','spine','chest','neck','head','braid','cloak','tailL','tailR','weapon','shield','sheath','quiver'];
for(const s of [-1,1])for(const key of ['hip','knee','foot','arm','elbow','hand','pouch'])jointNames.push(key+s);

// Save one endpoint. On an interrupted climb use the very same path in
// reverse, with the same stirrup, until both boots are down or both are up.
function takeWeight(actor,s){
  const saved=s.saved??=new Float32Array(jointNames.length*7);
  s.from=s.phase;
  let k=0;
  for(const name of jointNames){
    const joint=actor.b[name];
    joint.position.toArray(saved,k);joint.quaternion.toArray(saved,k+3);k+=7;
  }
}
function blend(b,saved,old){
  let k=0;
  for(const name of jointNames){
    const joint=b[name];
    joint.position.lerp(start.fromArray(saved,k),old);
    joint.quaternion.slerp(turn.fromArray(saved,k+3),old);k+=7;
  }
}
function changeSeat(actor,mount,s,state,free){
  const {reduced}=state;
  const {b,p}=actor,{phase:t,side,lift,saved}=s;
  const old=s.from?lift:1-lift;
  // A strike, guard or task can begin before the transfer finishes.
  // Leave the hands and their equipment on the action's own keyframes.
  if(free)blend(b,saved,old);
  else b.root.position.lerp(start.fromArray(saved),old);
  // Load the near stirrup before shifting across. Rise high enough to
  // clear the cantle, then bend the knee and settle into the seat.
  const press=ramp(.16,.53,t)*ramp(.95,.65,t);
  const beside=flankGap*(1-ramp(.33,.78,t));
  const across=side*(s.offset-beside);
  b.root.position.x+=across/p.height;
  b.root.position.y+=(.115*press-.045*ramp(.08,.21,t)*ramp(.37,.21,t))/p.height;
  if(!free)return;
  b.spine.rotation.z-=side*press*(reduced?.12:.29);
  b.spine.rotation.x+=press*(reduced?.09:.22);
  b.chest.rotation.y+=side*.24*press;
  b.head.rotation.x+=.16*press;
  const hands=ramp(.01,.26,t)*ramp(.96,.59,t);
  for(const sign of [-1,1]){
    const arm=b['arm'+sign],elbow=b['elbow'+sign],hand=b['hand'+sign];
    const upper=targetArm.copy(arm.quaternion),lower=targetElbow.copy(elbow.quaternion);
    turn.copy(hand.quaternion);
    reach(b,sign,side*beside*.74+sign*.123,1.552/p.height-b.root.position.y,
      .212+.106*lift,sign*.7,-.8,-.39);
    arm.quaternion.slerp(upper,1-hands);elbow.quaternion.slerp(lower,1-hands);
    hand.quaternion.slerp(turn,1-hands);
  }
  const rise=ramp(.23,.54,t),over=ramp(.55,.83,t);
  const arc=ramp(.41,.65,t)*ramp(.94,.74,t);
  // The saddle tilts with the slope. Step forward before crossing the
  // supporting leg and keep the toe on the iron until the foot comes free.
  const step=ramp(0,.32,t),toe=Math.sin(Math.PI*step);
  const iron=s.iron??=new Vector3();
  if(!s.released){
    mount.b.root.localToWorld(iron.set(-side*.398,.88-mount.data.origin,.02));
    actor.mesh.parent.worldToLocal(iron);
  }
  stirrup(actor,state,-side,iron.x*step-side*.142*(1-step),.082+step*(iron.y-.082)+.085*toe,
    iron.z*step-.046*(1-step)+.226*toe,ramp(0,.12,t)*ramp(1,.78,t));
  // Sweep the trailing boot behind the bedroll and over the saddle.
  const spread=.65-.12*rise-1.004*over+.076*ramp(.86,.98,t);
  stirrup(actor,state,side,side*(s.offset-spread),.082+.798*rise+.88*arc,
    -.021-.762*arc,ramp(.02,.11,t)*ramp(1,.91,t));
}

// A moving target gets the same interval as local prediction, including
// a slow 10 Hz draw. Keep corrections at rest and turns on their old caps.
export function travelTime(dt,speed,still=1/15){
  return Math.min(dt,speed>.2 ? .105 : still);
}

function advance(obj,at,yaw,dt,pace,rate,reset,travel=null){
  if(reset){obj.position.copy(at);obj.rotation.y=yaw;return 0;}
  if(!dt)return 0;
  const gap=obj.position.distanceTo(at);
  // A moving flank must be reached, even during a continuous turn. Braking
  // to a stop just behind it can keep a rider waiting indefinitely.
  const meet=travel!=null;
  const braking=meet&&!travel?Math.sqrt(19*gap):Infinity;
  const step=Math.min(meet?gap:follow(0,gap,dt,17),pace*dt,braking*dt);
  const angle=deltaAngle(obj.rotation.y,yaw);
  const limit=(travel?rate:Math.min(rate,Math.sqrt(28*Math.abs(angle))))*Math.min(dt,1/15);
  const twist=clamp(angle,-limit,limit);
  if(gap)obj.position.lerp(at,step/gap);
  obj.rotation.y+=twist;
  return Math.hypot(step,.37*twist)/dt;
}

// Do not charge across the valley at sprint speed for a correction to a
// stationary peer. Still allow a trained rider's full pace at 10 Hz.
export function rideTo(hero,p,y,yaw,dt,reset){
  const s=hero.userData.saddle;
  const seated=p.mounted&&s?.phase===1&&!reset;
  // Finish the last stride for one more frame if the horse stopped at
  // the same target. A new position at rest is a correction instead.
  const finish=seated&&s.lastStride>0&&p.speed<=.2&&p.x===s.toX&&p.z===s.toZ&&y===s.toY;
  const step=travelTime(dt,finish?s.lastStride:p.mounted?p.speed:0);
  const joining=p.mounted&&s?.phase===0;
  const leaving=!p.mounted&&s?.phase>0&&p.health>0&&!p.swimming;
  // Carry a running start into the climb. Once the near stirrup takes
  // the weight, the pair can accelerate together.
  const run=p.mounted?clamp(p.speed,7.5,9.4):7.5;
  const rise=p.mounted?ramp(.045,.48,s?.phase??1):s?.lift??1;
  // Speed is the last tick's speed. A short stride on a slope at the
  // end of a long frame can hide three strides at a full gallop.
  const stride=finish||seated&&p.speed>.2&&step>1/15?Math.max(p.speed,s.lastStride||0):p.speed;
  if(s){
    s.lastStride=seated&&step&&p.speed>.2?p.speed:0;
    s.toX=p.x;s.toY=y;s.toZ=p.z;
  }
  let pace=Math.min(run+(22.5-run)*rise,Math.max(7.5,stride+3.25));
  // Step down before breaking into a run. Otherwise a dismounted horse
  // can follow the traveller for seven metres, then slide backwards.
  if(leaving)pace+=(2.65-pace)*ramp(.24,.57,s.phase);
  const speed=advance(hero,target.set(p.x,y,p.z),yaw,step,pace,joining?3.08:4,reset);
  hero.userData.new=false;
  return speed;
}

function flank(hero,pt,a=hero.rotation.y){
  const side=(pt.x-hero.position.x)*Math.cos(a)-(pt.z-hero.position.z)*Math.sin(a);
  return side>.01?1:-1;
}
function groundAt(w,x,z){
  return Math.max(floorAt(w,x,z),waterLevel(w)-.97);
}

function meetRider(hero,horse,p,state,step,fresh){
  const {ground:w,travel=0}=state;
  const s=hero.userData.saddle,here=hero.position,yaw=hero.rotation.y;
  // When the rider is already turning to move, meet the new heading
  // instead of following the rider's back all the way around.
  const moving=p.speed>.2;
  const angle=moving?yaw+deltaAngle(yaw,Math.PI-p.yaw)*ramp(.77,.18,s.waiting):yaw;
  if(!s.waiting||moving&&!s.moving)s.side=flank(hero,horse.position,angle);
  s.moving=moving;s.waiting+=step;
  const diff=Math.abs(deltaAngle(horse.rotation.y,angle));
  const offset=s.side*(flankGap+.56*ramp(0,1.7,diff));
  const x=here.x+offset*Math.cos(angle),z=here.z-offset*Math.sin(angle);
  const pace=5*ramp(-.06,.17,s.waiting)+travel;
  const rate=3.6*ramp(-.11,.21,s.waiting);
  const stride=travelTime(state.dt??0,travel);
  const speed=advance(horse,target.set(x,groundAt(w,x,z),z),angle,stride,pace,rate,fresh,travel);
  if(horse.position.distanceTo(target)<.001&&Math.abs(deltaAngle(horse.rotation.y,yaw))<.001)s.waiting=0;
  return speed;
}

function shiftWeight(actor,s,p,seated,step){
  if(!seated&&s.phase&&(p.swimming||!p.health||s.drop)){
    // The water or a fall separates the two at once. Start the descent
    // from the visible height, even if a stirrup was already empty.
    if(!s.drop){
      takeWeight(actor,s);
      s.drop={time:0,phase:s.phase,lift:s.lift};
    }
    s.drop.time+=step;
    const left=ramp(.46,0,s.drop.time);
    s.phase=s.drop.phase*left;s.lift=s.drop.lift*left;
  }else{
    s.drop=null;
    if(!s.waiting&&s.phase!==+seated&&step){
      if(!s.phase||s.phase===1)takeWeight(actor,s);
      const duration=seated?(p.speed>1?.94:1.32):(p.speed>1?.8:1.19);
      s.phase=clamp(s.phase+(seated?step:-step)/duration,0,1);
    }
    s.lift=ramp(.22,.66,s.phase);
  }
  s.offset=flankGap*(1-ramp(.49,.87,s.phase));
  // On a running dismount let go as the trailing foot lands. Finish
  // that step before answering a new call from the other side.
  s.released=!!s.phase&&(s.released||(!seated&&s.phase<.36&&p.speed>1));
}

export function saddlePair(hero,horse,p,state){
  const {ground:w,time,dt,reduced,meal,reset,travel=0}=state;
  const rider=motion(hero),mount=horse&&motion(horse);
  const step=Math.min(dt??0,1/15),fresh=reset||horse?.userData.new;
  const s=hero.userData.saddle??={};
  const here=hero.position,yaw=hero.rotation.y;
  const seated=!!p.mounted&&(reset||!s.released);
  if(reset||s.phase==null){
    s.phase=s.lift=+seated;s.side=-1;s.waiting=0;s.drop=null;s.released=false;
    s.pace=seated?p.speed:p.horseDue?p.horse.speed||0:0;
  }
  let speed=0;
  if(mount){
    // Keep the same stride clock from the whistle to the gallop and back.
    rider.horseStride=mount.horseStride??={phase:0};
    horse.userData.new=false;
    if(meal)horse.userData.facing=meal.horse;
    else if(p.horseDue||seated)horse.userData.facing=undefined;
  }
  if(seated&&!s.phase&&mount){
    speed=meetRider(hero,horse,p,state,step,fresh);
  }else s.waiting=0;
  if(!seated&&s.phase===1){
    s.side=flank(hero,p.horse);
    if(horse)horse.userData.facing=Math.PI-yaw;
  }
  shiftWeight(state.previous??rider,s,p,seated,step);
  const changing=s.phase>0&&s.phase<1;
  const together=s.phase&&!s.drop&&!s.released;
  if(mount&&together){
    const offset=s.side*s.offset;
    const x=here.x+offset*Math.cos(yaw),z=here.z-offset*Math.sin(yaw);
    const y=offset?here.y+(groundAt(w,x,z)-here.y)*s.offset/flankGap:here.y;
    const shift=Math.hypot(horse.position.x-x,horse.position.z-z);
    if(step)speed=Math.max(travel,(fresh?0:shift/step));
    horse.position.set(x,y,z);horse.rotation.y=yaw;
  }else if(mount&&!seated){
    const h=p.horse;
    const yaw=Math.PI-(horse.userData.facing??h.yaw??Math.PI-2.16);
    const pace=p.horseDue?Math.max(4,(h.speed||0)+.85):3.2;
    const stride=travelTime(dt??0,p.horseDue?h.speed:0);
    speed=advance(horse,target.set(h.x,groundAt(w,h.x,h.z),h.z),yaw,stride,pace,3.6,fresh);
    if(p.horseDue)speed=h.speed||speed;
    else if(meal)speed=meal.pace;
  }
  const riding=!s.drop&&(changing?!s.from:!!s.phase);
  const normal=state.action==='ride'||state.action==='idle'||state.action==='walk'||state.action==='run';
  // A held direction is legal on the very first frame after mounting.
  // Run to meet the horse, then take up its stride as the rider rises.
  if(state.action==='ride'&&!riding)state.action=travel>4?'run':travel>.2?'walk':'idle';
  else if(riding&&normal)state.action='ride';
  state.mounted=riding;
  s.pace=follow(s.pace,s.phase===1?p.speed||travel:speed,step,11);
  if(riding)state.speed=s.pace;
  else if(seated)state.speed=travel>.05?travel:0;
  animate(hero,state);
  if(s.drop)blend(rider.b,s.saved,s.phase/s.drop.phase);
  if(!mount)return;
  horse.userData.rider=together?p.id:null;
  // Solve the tilted saddle first, then the boots and hands, then the
  // rein ends in those hands. All three must use this frame's pose.
  const tack={ground:w,time,dt,action:meal?.action,speed:meal?speed:s.pace,
    mounted:!!together,rider:together?hero:null,advanceStride:!riding,reins:changing?0:undefined,reduced};
  animate(horse,tack);
  if(changing&&!s.drop){
    const free=normal&&!state.drawn;
    changeSeat(rider,mount,s,state,free);
    if(free&&s.phase>.54){
      tack.reins=ramp(.54,.93,s.phase);
      holdReins(mount,tack,rider);
    }
  }
}
