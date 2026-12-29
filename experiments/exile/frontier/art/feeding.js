// The horse eats a pace ahead of its forefeet. A close horse turns a
// little to one side so its lowered muzzle clears the traveller's boots.
import { Vector3 } from '../../../kitchen/vendor/r187/three.module.js';
import { bearing, deltaAngle, distance, floorAt, ramp } from '../valley.js';
import { lerp, sat } from './forms.js';
import { reach } from './ik.js';
import { FLAKE, ink } from './particles.js';
import { motion } from './rig.js';
import { jointPoint } from './traces.js';

export function feeding(p,phase,lesson,reduced,facing=p.horse.yaw??Math.PI-2.16) {
  const h=p.horse,d=distance(h,p);
  const direct=bearing(h,p),turn=deltaAngle(direct,facing);
  const angle=direct+Math.sign(turn||1)*1.12*(1-ramp(.95,2.22,d));
  const x=h.x+1.04*Math.sin(angle),z=h.z-1.04*Math.cos(angle);
  const t=reduced?.72:phase;
  const face=lesson||reduced?1:ramp(0,.2,t)*(1-ramp(.77,1,t));
  const pivot=deltaAngle(facing,angle);
  const pace=lesson||reduced?0:Math.min(1.54,Math.abs(pivot))*ramp(0,.06,t)*(1-ramp(.2,.28,t));
  const action=t>.387&&(lesson||t<.811)?'eat':'feed';
  return {x,z,t,lesson,action,pace,since:p.since,facing,yaw:p.yaw+face*deltaAngle(p.yaw,bearing(p,{x,z})),
    horse:facing+(lesson||reduced?1:ramp(0,.26,t))*pivot};
}

// Take a handful from the belt, cast it underhand and watch the horse.
export function offer(b,t) {
  const take=ramp(0,.14,t),cast=ramp(.14,.27,t),rest=ramp(.305,.52,t);
  const lean=ramp(0,.26,t)*(1-ramp(.41,.77,t));
  b.spine.rotation.x+=.092+.192*lean;
  b.chest.rotation.y-=.173*lean;
  b.head.rotation.x+=.28+.23*cast-.17*lean;
  reach(b,1,.282-.124*take+.17*rest,
    -.085+.207*take+.109*cast-.314*rest,.106+.125*take+.341*cast-.421*rest,
    .79,-.81,-.327);
  b.hand1.rotation.y=-.38*(take-rest);
}

const straw=ink(0xe3a544),pale=ink(0xffe19b),palm=new Vector3();
export function barley(fx,w,obj,meal) {
  const {t,x,z}=meal;
  if(t<.105)return;
  if(t<.48)jointPoint(palm,motion(obj).b.palm1,-.011,-.031,.018);
  const fade=ramp(.105,.17,t)*(meal.lesson?1:1-ramp(.78,1,t));
  for(let k=0;k<22;k++){
    const eating=k%3?1-ramp(.56+k*.009,.76+k*.009,t):1;
    if(!eating)continue;
    const u=sat((t-.231-.0031*k)/.182);
    const r=.213*Math.sqrt(k/22),a=k*2.4;
    const tx=x+r*Math.cos(a),tz=z+r*Math.sin(a),ty=floorAt(w,tx,tz)+.045-.12*r;
    // Sample the same ballistic arc during live play and a paused lesson.
    const y=lerp(palm.y,ty,u)+1.71*u*(1-u);
    fx.point(lerp(palm.x,tx,u),y,lerp(palm.z,tz,u),k%3?straw:pale,
      fade*eating,.043+.008*(k%3),FLAKE);
  }
}
