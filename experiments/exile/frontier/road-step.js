// The route and the marker have different jobs. A long look ahead smooths
// steering on the open road. Near a wall or a ford the chord between two
// perfectly good sections of road can still cut through a crate or deep water.
import { blocked, depth, distance, PLACES } from './valley.js';
import { NEEDLE_BELL, NEEDLE_ROUTE, needleFloor, needleNext } from './needle.js';

// riverX can be 17.3 m from the centre. The banks extend another 10.5 m.
export const nearRiver=(a,b)=>a.x*b.x<=0||Math.min(Math.abs(a.x),Math.abs(b.x))<=28;

export function stairs(p,target){
  if(!Number.isFinite(needleFloor(p.x,p.z,NaN)))return null;
  const up=target===NEEDLE_BELL;
  const i=NEEDLE_ROUTE.indexOf(needleNext(p,!up));
  return up?NEEDLE_ROUTE.slice(i):[...NEEDLE_ROUTE.slice(0,i+1).reverse(),PLACES.summit];
}

function ahead(points,length){
  for(let j=1;j<points.length;j++){
    const a=points[j-1],b=points[j],d=distance(a,b);
    if(length<d||j===points.length-1){
      const t=length/d;
      const q=t>=1?b:{x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};
      // Stay within 1.9 m of each surveyed bend. Cutting farther across
      // the fork west of King's Ford can select the wrong road on refresh.
      const p=points[0],dx=q.x-p.x,dz=q.z-p.z,limit=1.9*distance(p,q);
      for(let i=1;i<j;i++){
        const v=points[i];
        if(Math.abs((v.x-p.x)*dz-(v.z-p.z)*dx)>limit)return null;
      }
      return q;
    }
    length-=d;
  }
  return points.at(-1);
}

export function clear(w,a,b,r,swim){
  const n=Math.ceil(distance(a,b)/.24);
  if(!n)return true;
  const checkWater=!swim&&nearRiver(a,b);
  const dx=(b.x-a.x)/n,dz=(b.z-a.z)/n;
  for(let j=0;j<n;j+=8){
    const count=Math.min(n-j,8),mid=j+count/2;
    // A midpoint with half the span added to the radius covers this whole
    // group. Near corners test individual intervals. Sample every water depth.
    if(!checkWater&&!blocked(w,a.x+dx*mid,a.z+dz*mid,r+.12*count))continue;
    for(let i=j+1;i<=j+count;i++){
      const x=a.x+dx*i,z=a.z+dz*i;
      if(blocked(w,x,z,r+.12)||checkWater&&depth(w,x,z)>.84)return false;
    }
  }
  return true;
}

// Work back from the destination until a turn is visible. Keeping the metre
// grid anchored at the contact prevents a moving traveller from alternating
// between two ways around a house. Limit the search to a local detour.
function around(w,p,target,r,swim){
  const start={x:target.x,z:target.z,i:0,j:0,cost:0,score:0};
  const open=[start],seen=new Set([0]);
  for(let n=0;n<400&&open.length;n++){
    let at=0;
    for(let i=1;i<open.length;i++)if(open[i].score<open[at].score)at=i;
    const q=open.splice(at,1)[0];
    if(q!==start){
      // A close turn can pass behind the rider before the next reading.
      // Extend the bearing only while the full extension is clear.
      const d=distance(p,q),lead=r>.5?1.25:.65;
      const step=d>0&&d<lead?{x:p.x+(q.x-p.x)*lead/d,z:p.z+(q.z-p.z)*lead/d}:q;
      if(d>0&&clear(w,p,step,r,swim))return {x:step.x,z:step.z};
    }
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      const i=q.i+dx,j=q.j+dz,key=1024*i+j;
      if(seen.has(key))continue;
      const next={x:target.x+i,z:target.z+j,i,j};
      if(!clear(w,q,next,r,swim))continue;
      seen.add(key);
      next.cost=q.cost+(dx&&dz?Math.SQRT2:1);
      next.score=next.cost+1.2*distance(next,p);
      open.push(next);
    }
  }
  return {x:p.x,z:p.z};
}

export function steering(w,points,mounted,swim){
  const p=points[0],radius=mounted?.57:.34;
  let target;
  for(let d=mounted?15:10;d>=1;d--){
    const q=ahead(points,d);
    if(!q)continue;
    target??=q;
    if(distance(p,q)<(mounted?3.1:1.5)&&q!==points.at(-1))break;
    if(clear(w,p,q,radius,swim))return q;
  }
  // From behind the keep the ordinary look ahead can land inside the wall.
  // Anchor the detour to the actual road where it is within local reach.
  const join=distance(p,points[1]);
  return around(w,p,join>4&&join<=35?points[1]:target||points[1],radius,swim);
}

// A local contact, or the next landing when the player is still on the stair.
export function roadStep(w,p,target){
  const line=stairs(p,target);
  if(line)return steering(w,[p,...line],p.mounted,false);
  const radius=p.mounted?.57:.34;
  if(distance(p,target)>25||clear(w,p,target,radius,false))return target;
  return around(w,p,target,radius,false);
}
