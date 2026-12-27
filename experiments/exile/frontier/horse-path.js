// A whistle gives a destination, never a new position. Walk straight while
// clear. At an obstruction search a small lattice for a route past it. Stop
// after a bounded amount of work and recheck every step against new buildings.
import { distance, depth, blocked, bearing, floorAt, clamp } from './valley.js';

const radius=.54;
export const saddleDistance=4.5;
const point=(a,b,u)=>({x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u});
function clear(w,a,b){
  const n=Math.ceil(distance(a,b)/.41);
  for(let j=1;j<=n;j++){
    const x=a.x+(b.x-a.x)*(j/n),z=a.z+(b.z-a.z)*(j/n);
    if(blocked(w,x,z,radius))return false;
  }
  return true;
}
function detour(w,horse,p){
  const root={x:horse.x,z:horse.z,i:0,j:0,cost:0,f:0};
  const open=[root],seen=new Set();
  const span=.99;
  const dest=point(horse,p,Math.min(1,14/distance(horse,p)));
  let best=root,left=146;
  while(open.length&&left--){
    let i=0;
    for(let n=1;n<open.length;n++)if(open[n].f<open[i].f)i=n;
    const here=open.splice(i,1)[0];
    const d=distance(here,dest);
    if(d<distance(best,dest))best=here;
    if(d<1.4||here!==root&&clear(w,here,dest)){best=here;break;}
    for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
      if(!x&&!z)continue;
      const a=here.i+x,b=here.j+z,key=a*1000+b;
      if(seen.has(key))continue;
      const next={x:horse.x+a*span,z:horse.z+b*span,i:a,j:b,parent:here};
      if(!clear(w,here,next))continue;
      seen.add(key);
      next.cost=here.cost+(x&&z?Math.SQRT2:1)*span;
      next.f=next.cost+distance(next,dest)*1.29;
      open.push(next);
    }
  }
  const via=[];
  for(let q=best;q.parent;q=q.parent)via.push({x:q.x,z:q.z});
  return via.reverse().slice(0,20);
}
export function approachHorse(w,p,hz,trained){
  const h=p.horse,d=distance(h,p);
  if(d<=2.58)return 'arrived';
  if(w.tick>=p.horseDue)return d<=saddleDistance?'arrived':'wait';
  const speed=(trained?13.5:10.5)*clamp((d-1.5)/4,.28,1);
  const near=point(h,p,Math.min(1,1.1/d));
  let path=p.horsePath;
  if(path?.length&&distance(h,path[0])<.12)path.shift();
  if(!path?.length&&!clear(w,h,near)){
    path=p.horsePath=detour(w,h,p);
    if(!path.length)return d<=saddleDistance?'arrived':'wait';
  }
  const aim=path?.[0]||p;
  const dip=depth(w,h.x,h.z);
  const pace=dip>.6?3.2:speed;
  let next=point(h,aim,Math.min(1,pace/hz/Math.max(.01,distance(h,aim))));
  const climb=floorAt(w,next.x,next.z)-floorAt(w,h.x,h.z);
  if(climb>.22)next=point(h,next,clamp(.22/climb,.41,1));
  if(!clear(w,h,next)){
    p.horsePath=[];h.speed=0;return 'coming';
  }
  h.speed=distance(h,next)*hz;h.yaw=bearing(h,next);
  h.x=next.x;h.z=next.z;
  return 'coming';
}
