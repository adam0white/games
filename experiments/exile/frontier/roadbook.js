// A route follows surveyed bends. A bearing always points at the chosen place.
// Navigation never moves a person, discovers a site or consumes a fare.
import { PATHS, PLACES, distance, depth, siteAt, clamp } from './valley.js';

const nodes=[...new Set(PATHS.flat())],index=new Map(nodes.map((q,i)=>[q,i]));
const links=nodes.map(()=>[]);
const roads=[];
for(const path of PATHS)for(let i=1;i<path.length;i++){
  const from=path[i-1],to=path[i],length=distance(from,to);
  const edge={from,to,a:index.get(from),b:index.get(to),length,
    x:to.x-from.x,z:to.z-from.z};
  links[edge.a].push({id:edge.b,edge});links[edge.b].push({id:edge.a,edge});
  roads.push(edge);
}
const fields=new Map();
function river(w,from,to){
  if(Math.min(Math.abs(from.x),Math.abs(to.x))>17&&to.x*from.x>0)return null;
  const points=Math.ceil(distance(from,to)/.4);
  let peak=0;
  for(let j=0;j<=points;j++){
    const u=j/points;
    peak=Math.max(peak,depth(w,from.x+(to.x-from.x)*u,from.z+(to.z-from.z)*u));
  }
  const name=from.z< -80?'King’s Ford':from.z>52?'South ford':'Bell Ferry';
  if(peak>.84)return {name,swim:true};
  if(peak>.09)return {name,swim:false};
  return null;
}
function field(w,site){
  const key=[w.seed,!!w.built.bridge,w.flood,site].join('/');
  const saved=fields.get(key);
  if(saved)return saved;
  // Prefer staying in the saddle whenever a crossing is shallow enough.
  // In a flood, still expose a route and identify the deep section.
  const costs=new Map(),dest=index.get(PLACES[site]);
  for(const e of roads){
    const water=river(w,e.from,e.to);
    costs.set(e,{water,cost:e.length+(water?.swim?1500:water?2:0)});
  }
  const values=nodes.map(()=>Infinity),next=nodes.map(()=>null);
  const open=new Set([dest]);values[dest]=0;
  while(open.size){
    let done;
    for(const i of open)if(done===undefined||values[i]<values[done])done=i;
    open.delete(done);
    for(const {id,edge} of links[done]){
      const score=values[done]+costs.get(edge).cost;
      if(score>=values[id])continue;
      values[id]=score;next[id]={id:done,edge};open.add(id);
    }
  }
  const result={values,next,costs};
  if(fields.size>=24)fields.delete(fields.keys().next().value);
  fields.set(key,result);
  return result;
}
function closest(p,e){
  const u=clamp(((p.x-e.from.x)*e.x+(p.z-e.from.z)*e.z)/(e.length*e.length),0,1);
  const hit={x:e.from.x+u*e.x,z:e.from.z+u*e.z};
  return {hit,u,e,gap:distance(hit,p)};
}
function lookAhead(points,length){
  for(let j=1;j<points.length;j++){
    const a=points[j-1],b=points[j],d=distance(a,b);
    if(length<=d){
      const t=length/d;
      return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};
    }
    length-=d;
  }
  return points.at(-1);
}
export function itinerary(w,p,site){
  if(!Object.hasOwn(PLACES,site)||siteAt(p)===site)return null;
  const {values,next,costs}=field(w,site);
  const points=[{x:p.x,z:p.z}],via=[];
  let water=null,meters=0;
  const add=(q,e)=>{
    const d=distance(q,points.at(-1));
    if(d<.02)return;
    // Only complete road edges can reuse the cached crossing. Check the
    // approach and the part of the first edge we actually travel.
    const ford=e?costs.get(e).water:river(w,points.at(-1),q);
    if(!water||ford?.swim)water=ford||water;
    if(q.id&&q.id!==siteAt(p))via.push(q.name);
    meters+=d;points.push(q);
  };
  // Look a little past junctions. Ties between incoming and outgoing edges
  // favour forward progress and do not depend on the direction of the camera.
  const arrivals=roads.map(e=>closest(p,e));
  const near=Math.min(...arrivals.map(a=>a.gap));
  let best;
  for(const {hit,u,e,gap} of arrivals){
    if(gap>near+2.5)continue;
    const cost=costs.get(e).cost;
    for(const [id,tail] of [[e.a,u],[e.b,1-u]]){
      const score=gap*1.05+values[id]+tail*cost;
      if(!best||score<best.score)best={score,id,hit,gap};
    }
  }
  add(best.hit);
  let i=best.id;
  add(nodes[i]);
  for(let n=next[i];n;n=next[i]){
    i=n.id;add(nodes[i],n.edge);
  }
  const step=lookAhead(points,p.mounted?15:10);
  const direction=best.gap>8?'Join the road':via.length&&via[0]!==PLACES[site].name?'Via '+via[0]:'Follow the road';
  const note=water?water.name+' · '+(water.swim?'deep water, dismount':'shallow crossing'):direction;
  return {points,meters,step,via,water,note,direction};
}
export function trailGoal(w,p,id){
  const place=PLACES[id];
  if(!place)return null;
  const route=itinerary(w,p,id);
  return route?{site:id,point:route.step,meters:route.meters,title:place.name,
    text:route.note,place:route.water?route.direction:'By road',route:true}:
    {site:id,point:place,title:place.name,text:'You have reached '+place.name+'.'};
}
