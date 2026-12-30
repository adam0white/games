// Shared by authority, prediction and the threat display.
import { blocked, deltaAngle, distance, siteAt } from './valley.js';

export const BOAR_HIT_RADIUS=.85,BOAR_GUARD_COST=15;
export const boarExposed=(w,p)=>p.health>0&&!p.duel&&!p.swimming&&p.protectedUntil<=w.tick&&!siteAt(p);
export const boarGuard=(p,yaw)=>p.block&&Math.abs(deltaAngle(p.yaw,yaw+Math.PI))<1.14;
export const acrossPath=(q,p)=>Math.abs((p.x-q.x)*Math.cos(q.yaw)+(p.z-q.z)*Math.sin(q.yaw));
// The sow commits to a line when she warns. The player can leave it,
// or a companion can step into the same line before she charges.
export function inChargePath(w,q,p){
  const a=q.attack;
  return distance(p,q)<4.35&&acrossPath(q,p)<BOAR_HIT_RADIUS&&
    (p.x-q.x)*Math.sin(a.yaw)-(p.z-q.z)*Math.cos(a.yaw)>=-.1&&boarExposed(w,p);
}

export function sowThreat(w,q,p){
  return q.kind==='boar'&&q.motion==='warn'&&q.attack?.at>w.tick&&inChargePath(w,q,p)&&
    distance(p,q)<=q.attack.reach+BOAR_HIT_RADIUS;
}

// Keep lateral input at the edge of a warning sow. Don't pull an
// overlapping traveller to the rim, block a retreat or slide into a wall.
// Prediction and the host use the same step. Earlier recordings retain
// their original terrain-only movement.
export function passSow(w,p,x,z,rider){
  const limit=BOAR_HIT_RADIUS+(rider?.23:0);
  for(const q of w.herds||[]){
    if(q.kind!=='boar'||q.motion!=='warn'&&q.motion!=='charge')continue;
    const a=x-q.x,b=z-q.z,start=a*a+b*b;
    if(start<1e-10||start>=limit*limit&&distance(p,q)>=limit)continue;
    const toward=((p.x-x)*a+(p.z-z)*b)/start;
    if(toward>=0)continue;
    const px=p.x-toward*a,pz=p.z-toward*b;
    if(blocked(w,px,pz,rider?.57:.34)){p.x=x;p.z=z;}
    else{p.x=px;p.z=pz;}
  }
}
