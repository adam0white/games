// Navigation samples the same walkable surface as the authority. A route
// changes when a bell rings or a traveller takes another turn. Arrow keys and
// other controls never move a traveller automatically.
import { inside, plan } from './interior.js';
import { OFFSETS, hallAt, stationPoint } from './valley.js';
import { hallGoal } from './vaults.js';

const CELL=.5;
const wall=0xfffe,unknown=0xffff;
const maps=new WeakMap();
function grid(layout){
  const cached=maps.get(layout);
  if(cached)return cached;
  const b=layout.bounds,x0=Math.floor(b.minX),z0=Math.floor(b.minZ);
  const width=Math.ceil((b.maxX-x0)/CELL)+1,height=Math.ceil((b.maxZ-z0)/CELL)+1;
  const size=width*height;
  const px=i=>x0+i%width*CELL;
  const pz=i=>z0+Math.floor(i/width)*CELL;
  const at=(x,z)=>Math.round((x-x0)/CELL)+Math.round((z-z0)/CELL)*width;
  const cells=new Uint16Array(size);
  for(let i=0;i<size;i++)cells[i]=inside(layout,px(i),pz(i),.44)?unknown:wall;
  const fields=new Map();
  // The lips of alcoves are narrower than the sampling lattice.
  function nearest(x,z){
    const i=at(x,z);
    if(cells[i]===unknown)return i;
    let d=Infinity,best=-1;
    for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
      const j=i+a+width*b;
      if(cells[j]!==unknown)continue;
      const ds=(x-px(j))**2+(z-pz(j))**2;
      if(ds<d){best=j;d=ds;}
    }
    return best;
  }
  function toward(dest){
    if(fields.has(dest))return fields.get(dest);
    const ranges=cells.slice(),queue=new Int32Array(size);
    queue[0]=dest;ranges[dest]=0;
    let tail=1;
    for(let head=0;head<tail;head++){
      const i=queue[head],next=ranges[i]+1;
      for(const j of [i-1,i+1,i-width,i+width]){
        if(ranges[j]!==unknown)continue;
        ranges[j]=next;queue[tail++]=j;
      }
    }
    fields.set(dest,ranges);
    return ranges;
  }
  const value={width,height,size,px,pz,nearest,toward,cells};
  maps.set(layout,value);
  return value;
}
function open(layout,a,b){
  const steps=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.25);
  for(let i=1;i<steps;i++){
    if(!inside(layout,a.x+(b.x-a.x)*i/steps,a.z+(b.z-a.z)*i/steps,.358))return false;
  }
  return true;
}
// Return a sparse polyline of reachable turns. For the first turn skip
// collinear grid cells, leaving an unbiased bearing through the passage.
export function route(layout,from,to){
  if(open(layout,from,to))return [from,to];
  const {width,size,px,pz,nearest,toward}=grid(layout);
  const dest=nearest(to.x,to.z);
  let i=nearest(from.x,from.z);
  if(i===-1||dest===-1)return [];
  const d=toward(dest);
  if(d[i]>=wall)return [];
  const path=[from];
  for(let n=0;n<size&&i!==dest;n++){
    const j=[i-1,i+1,i-width,i+width].filter(v=>d[v]<d[i]);
    if(!j.length)return [];
    i=j.length===1||Math.abs(px(i)-to.x)>Math.abs(pz(i)-to.z)?j[0]:j.at(-1);
    path.push({x:px(i),z:pz(i)});
  }
  path.push(to);
  const turns=[from];
  let start=0;
  while(start<path.length-1){
    let next=start+1;
    while(next+1<path.length&&open(layout,path[start],path[next+1]))next++;
    if(next===start+1&&!open(layout,path[start],path[next]))return [];
    turns.push(path[next]);start=next;
  }
  return turns;
}
const previous=new WeakMap();
export function navigate(w,p,marker){
  const site=hallAt(p.x),offset=OFFSETS[site],goal=hallGoal(w,p,marker);
  const layout=plan(w.seed,site);
  const from={x:p.x-offset,z:p.z},to={x:goal.point.x-offset,z:goal.point.z};
  let last=previous.get(layout);
  if(!last||last.tx!==to.x||last.tz!==to.z||Math.hypot(from.x-last.x,from.z-last.z)>.45){
    const trail=route(layout,from,to);
    let length=0;
    for(let i=1;i<trail.length;i++)length+=Math.hypot(trail[i].x-trail[i-1].x,trail[i].z-trail[i-1].z);
    last={x:from.x,z:from.z,tx:to.x,tz:to.z,trail,length};previous.set(layout,last);
  }
  const trail=last.trail;
  const turn=trail.length>2&&Math.hypot(from.x-trail[1].x,from.z-trail[1].z)<1.14?trail[2]:trail[1];
  return {...goal,trail,point:turn?stationPoint(site,turn):goal.point,meters:last.length||undefined};
}
