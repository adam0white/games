// A sounder sleeps above the fields and comes down to a wallow. Both clients
// and authority can reconstruct the path from the seed and the sow's id.
// Plan against *all* mature trees, unquarried rocks and finished buildings.
// A path must still be open when an oak grows back during a retreat.
import { BUILDINGS, WEST_FIELD, barleyField, blocked, clamp, distance, ground, roadDistance, roll, waterLevel } from './valley.js';

const built=Object.fromEntries(BUILDINGS.filter(b=>b.build).map(b=>[b.build,1]));
const cache=new Map();
export { BOAR_HIT_RADIUS } from './boar-charge.js';
const point=(x,z)=>Object.freeze({x,z});
const layouts=[
  ['sow0','camp',point(-29.56,35.44),point(-37.8,39.7),point(-52.7,48.1)],
  ['sow1','mill',point(70.62,-33.42),point(78.5,-36.8),point(90.9,-45.4)]
];
const west=[
  ['sow0','camp',point(WEST_FIELD.x-1.56,WEST_FIELD.z+.44),point(-44.5,41.5),layouts[0][4]],
  layouts[1]
];

// Bind a trampled strip to the visited plot in its local axes. Adjacent
// barley fields at the mill must not all develop the same gap.
export function rootingSpot(plot){
  const field=(plot===WEST_FIELD?west:layouts).find(row=>row[1]===plot.site)?.[2];
  if(!field||distance(field,plot)>3.1)return null;
  const dx=field.x-plot.x,dz=field.z-plot.z,c=Math.cos(plot.angle),s=Math.sin(plot.angle);
  return {x:dx*c-dz*s,z:dx*s+dz*c};
}

function clear(w,a,b,r=.76){
  const steps=Math.ceil(distance(a,b)/.55);
  let y=ground(a.x,a.z,w.seed);
  for(let i=1;i<=steps;i++){
    const u=i/steps,x=a.x+(b.x-a.x)*u,z=a.z+(b.z-a.z)*u;
    const next=ground(x,z,w.seed);
    if(next<1||Math.abs(next-y)>.32||blocked(w,x,z,r))return false;
    y=next;
  }
  return true;
}

// Prefer soft, level ground with enough room for the litter. The same soil
// samples also keep a pool from sitting halfway up a steep slope.
function siteScore(w,q,r){
  if(roadDistance(q.x,q.z)<r+.49||blocked(w,q.x,q.z,r))return Infinity;
  const y=ground(q.x,q.z,w.seed);
  let grade=0;
  for(const s of [-1,1]){
    grade=Math.max(grade,Math.abs(ground(q.x+s*r,q.z,w.seed)-y),Math.abs(ground(q.x,q.z+s*r,w.seed)-y));
  }
  return y-grade<1.03?Infinity:grade;
}

function leg(w,a,hint,span,side,bed){
  // Try the preferred clearing first. A handful of deterministic alternatives
  // cover obstructions. The larger ring and dogleg are only used in thick wood.
  const phase=roll(w.seed,hint.x,hint.z)*Math.PI*2;
  let best=Infinity,path;
  for(let i=0;i<120;i++){
    if(i>=14&&path)return path;
    const r=span*Math.sqrt(i/120),angle=phase+2.39996323*i;
    const b=point(hint.x+r*Math.cos(angle),hint.z+r*Math.sin(angle));
    if((b.x-a.x)*side<(bed?5.8:3.6)||distance(a,b)<(bed?8:5.8))continue;
    const grade=siteScore(w,b,i<60?1.94:1.59);
    const score=grade+(bed?.044:.019)*r;
    if(score>=best)continue;
    if(clear(w,a,b)){
      best=score;path=[b];
      if(score<(bed?.21:.09))return path;
    }else if(!path&&i>=12){
      const k=(i%2?1:-1)*(2.5+(i%5)*.85)/distance(a,b);
      const elbow=point((a.x+b.x)*.5+(b.z-a.z)*k,(a.z+b.z)*.5-(b.x-a.x)*k);
      if(clear(w,a,elbow)&&clear(w,elbow,b)){best=score+.23;path=[elbow,b];}
    }
  }
  return path;
}

export function boarSites(seed,world){
  const moved=barleyField(world)===WEST_FIELD,key=moved?-1-seed:seed;
  if(cache.has(key))return cache.get(key);
  const w={seed,built,regrow:{}};
  const sites=[];
  for(const [id,site,field,pool,bed] of moved?west:layouts){
    const side=Math.sign(pool.x-field.x);
    const first=leg(w,field,pool,8.5,side,false);
    if(!first)continue;
    const wallow=first.at(-1),last=leg(w,wallow,bed,12,side,true);
    if(!last)continue;
    const home=last.at(-1),route=Object.freeze([...last.reverse(),...first.reverse(),field]);
    sites.push(Object.freeze({id,site,home,wallow,field,route}));
  }
  if(cache.size>=6)cache.delete(cache.keys().next().value);
  cache.set(key,Object.freeze(sites));
  return sites;
}

// Locate the nearest leg. Never skip a bend or cut through a tree. A charging
// sow retraces the attack line to its origin before rejoining this path.
export function boarNext(seed,q,dest='home',site=boarSites(seed).find(s=>s.id===q.id)){
  if(!site)return q.home??q;
  const path=site.route,target=site[dest]??site.home,goal=path.indexOf(target);
  let best=Infinity,edge=0;
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],x=q.x-a.x,z=q.z-a.z,dx=b.x-a.x,dz=b.z-a.z;
    const t=clamp((x*dx+z*dz)/(dx*dx+dz*dz),0,1);
    const d=(x-t*dx)**2+(z-t*dz)**2;
    if(d<best){best=d;edge=i;}
  }
  const sign=goal>=edge?1:-1,index=sign===1?edge:edge-1;
  return index!==goal&&distance(q,path[index])<.27?path[index+sign]:path[index];
}

// Reserve the full body, not only the centre line. The forecast charge and
// the physical run stop on the same side of rock, tree, building or deep water.
export function boarRun(w,q,yaw,max=7.2){
  if(!Number.isFinite(yaw)||!Number.isFinite(max)||max<=0)return 0;
  const solid={seed:w.seed,built,regrow:{}},dx=Math.sin(yaw),dz=-Math.cos(yaw);
  const limit=Math.max(.76,waterLevel(w)+.04),steps=Math.ceil(Math.min(max,14)/.21);
  const step=Math.min(max,14)/steps;
  let y=ground(q.x,q.z,w.seed);
  for(let i=1;i<=steps;i++){
    const x=q.x+i*step*dx,z=q.z+i*step*dz,next=ground(x,z,w.seed);
    if(next<limit||Math.abs(next-y)>.18||blocked(solid,x,z,.54))return (i-1)*step;
    y=next;
  }
  return Math.min(max,14);
}
