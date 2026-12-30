// One stride clock for horse, rider and reins. All lengths are metres in
// the mount's bind pose. A gait change shifts the footfalls within a cycle.
// It never multiplies the whole time elapsed since the journey began.
import { Matrix4 } from '../../../kitchen/vendor/r187/three.module.js';
import { floorAt, waterLevel } from '../valley.js';
import { sat, lerp, TAU } from './forms.js';

const ease=(a,b,x)=>{
  const t=sat((x-a)/(b-a));
  return t*t*(3-2*t);
};

export function mountCycle(actor,state,speed,step){
  const c=actor.horseStride??={phase:0};
  if(step<0||!c.live)c.speed=speed;
  else if(step>0)c.speed=lerp(c.speed,speed,1-Math.exp(-step*22));
  c.live=step>=0;
  const v=c.speed;
  const trot=ease(1.86,3.76,v),gallop=ease(4.86,7.91,v),stretch=ease(8.79,19.6,v);
  const hz=lerp(lerp(.782+.126*v,1.512+.071*v,trot),1.659+.038*v,gallop);
  const move=ease(.06,1.28,v);
  const length=.849+.076*trot+.137*gallop+.134*stretch;
  // The support interval shortens at a gallop. Capping stride length
  // while keeping the trot's duty factor would drag a planted foot.
  const duty=Math.min(.628,length*hz/Math.max(.001,v));
  const clock=state.stride??(step<0?(state.time||0)*hz:c.phase+(v>.06?step*hz:0));
  const u=clock-Math.floor(clock);
  const bounce=lerp(-.036-.026*Math.cos((u-duty*.5)*TAU*2),
    -.043+.081*Math.cos((u-.326)*TAU),gallop);
  c.phase=u;c.move=move;c.trot=trot;c.gallop=gallop;c.stretch=stretch;
  c.duty=duty;c.span=v*duty/hz;c.y=bounce*move*(state.reduced?.58:1);
  return c;
}

// The map renderer uses the same sole-contact phase without moving any bones.
export function mountPhase(front,s,c){
  const stagger=front?(s<0?0:lerp(.5,.187,c.gallop)):
    lerp((s<0?.25:.75)+.25*c.trot,s<0?.39:.552,c.gallop);
  return (c.phase+stagger)%1;
}

export function mountStep(leg,c,solve){
  const {front,s,hip,y,z,f,h,a,b}=leg;
  const phase=mountPhase(front,s,c);
  const swing=phase<=c.duty?0:(phase-c.duty)/(1-c.duty);
  const beat=Math.sin(swing*TAU);
  const roll=swing===0?0:swing*Math.exp(-swing*11.35)-(1-swing)*Math.exp(-(1-swing)*11.35);
  const travel=swing===0?c.span*(.5-phase/c.duty):
    c.span*(swing*swing*(3-2*swing)-.5)-(.167+.105*c.stretch)*beat*c.gallop-
      roll*(1.34+3.51*c.stretch)*c.gallop;
  const lift=c.move*(.124+.047*c.trot+.205*c.gallop)*Math.sin(swing*Math.PI);
  // Scapula travel and flexion of the hindquarter absorb the extra reach.
  // The wrist and hock bend in opposite directions. The sole stays level
  // through stance, then tips at breakover and flattens for the next step.
  hip.position.z=travel*(front?.273:.202);
  const dz=h-z+travel-hip.position.z,down=y-f+c.y-lift;
  const limit=a+b-.001;
  hip.position.y=Math.min(0,Math.sqrt(Math.max(0,limit*limit-dz*dz))-down);
  solve(leg,dz,down+hip.position.y,c.move*(.322+.453*c.gallop)*beat);
  return phase;
}

export function grazes(actor,state,t,speed){
  if(state.mounted||actor.draft||state.reduced||speed>.02||!state.ground||
      (t+actor.offset*3.735)%24.71<19.28)return false;
  const {group}=actor,{x,y,z}=group.position,a=group.rotation.y;
  const land=state.ground;
  const h=floorAt(land,x+1.299*Math.sin(a),z+1.299*Math.cos(a));
  return Math.abs(h-y)<.081&&h>waterLevel(land)+.134;
}

export function mountExpression(actor,state,c,t,feed,fall){
  const {b}=actor;
  const still=state.reduced||fall>.54;
  const u=TAU*c.phase,run=c.gallop,v=c.move,idle=1-v;
  const pulse=lerp(.042*Math.sin(u*2),.115*Math.sin(u-.71),run)*v;
  const rest=still?0:idle;
  const now=still?0:t;
  const swivel=rest*.221*Math.sin(now*.771)*ease(.214,.838,Math.cos(now*.934));
  b.neck.rotation.set(.024*Math.sin(now*2)*rest+.227*v*run+pulse,swivel,.012*rest*Math.sin(now*1.734));
  b.head.rotation.set(.026*Math.sin(now*1.691)*rest-.123*run-.466*pulse,
    .133*rest*Math.sin(now*.537)+swivel*.69,.036*rest*Math.sin(now*1.281));
  b.jaw.rotation.x=.009+.008*Math.sin(now*5.113)+feed*(.039+.031*Math.sin(now*8.56));
  if(feed){
    b.neck.rotation.x=lerp(b.neck.rotation.x,1.624+.014*Math.sin(now*2.494),feed);
    b.neck.rotation.y*=1-.63*feed;
    b.head.rotation.x=lerp(b.head.rotation.x,-.617+.036*Math.sin(now*4.71),feed);
  }
  const flick=still?0:ease(.727,.993,Math.sin(now*1.393))*idle;
  const flow=(still?0:1)*v;
  b.tail.rotation.set(-.119+v*.271+.296*run+.073*flow*Math.sin(u-.44),
    .201*rest*Math.sin(now*2.73),.216*flick*Math.sin(now*9.31)+.048*flow*Math.sin(u));
  b.tip.rotation.set(.139+.249*run+.133*flow*Math.sin(u-1.25),
    .26*rest*Math.sin(now*2.73-.74),.77*flick*Math.sin(now*8.71-.95)+.199*flow*Math.sin(u-.66));
  b.switch.rotation.set(-.054+.133*flow*Math.sin(u-1.985),.164*rest*Math.sin(now*2.73-1.67),
    .453*flick*Math.sin(now*8.71-2.04)+.131*flow*Math.sin(u-1.69));
  const blink=still?0:ease(.989,1,Math.cos(now*1.756+.76*Math.sin(now*.714)));
  for(let s=-1;s<=1;s+=2){
    b['eye'+s].scale.y=1-.941*blink;
    const listen=rest*ease(.55,.959,Math.sin(now*2.237+s*.978));
    b['ear'+s].rotation.set(.062-run*.474-listen*.589,s*(listen*1.14+swivel),-s*(.082+.356*listen));
  }
}

const inverse=new Matrix4();
// Reins in the horse's skin terminate at the grasp joints on the rider's
// skin. During a two-handed action they drop to the saddle horn instead.
export function holdReins(actor,state,rider){
  const {b,data}=actor;
  if(!b.rein1)return;
  const held=state.mounted&&rider?(state.reins??Number(!!rider.onReins)):0;
  const preview=state.mounted&&!rider;
  if(held){
    b.front.updateWorldMatrix(true,false);
    inverse.copy(b.front.matrixWorld).invert();
  }
  for(let s=-1;s<=1;s+=2){
    const at=b['rein'+s].position;
    if(held)rider.b['palm'+s].getWorldPosition(at).applyMatrix4(inverse);
    if(held<1){
      at.x=lerp(s*.092,at.x,held);
      at.y=lerp((preview?1.747:1.512)-data.front[1],at.y,held);
      at.z=lerp((preview?.328:.169)-data.front[2],at.z,held);
    }
  }
}
