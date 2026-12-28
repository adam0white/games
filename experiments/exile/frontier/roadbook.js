// A route follows surveyed bends. A bearing always points at the chosen place.
// Navigation never moves a person, discovers a site or consumes a fare.
import { PATHS, PLACES, distance, depth, siteAt, clamp } from './valley.js';
import { nearRiver, stairs, steering } from './road-step.js';
export { roadStep } from './road-step.js';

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
const fields=new Map(),swimPenalty=1500;
function river(w,from,to){
  if(!nearRiver(from,to))return null;
  const points=Math.max(1,Math.ceil(distance(from,to)/.24));
  let peak=0,at=from.z;
  for(let j=0;j<=points;j++){
    const u=j/points;
    const z=from.z+(to.z-from.z)*u,h=depth(w,from.x+(to.x-from.x)*u,z);
    if(h>peak){peak=h;at=z;}
  }
  const name=Math.abs(at+111)<=8?'King’s Ford':Math.abs(at-70)<=8?'South ford':Math.abs(at)<=8?'Bell Ferry':'River Alder';
  if(peak>.84)return {name,swim:true};
  if(peak>.09)return {name,swim:false};
  return null;
}
// A midpoint in the river splits a crossing into two survey edges. A rider
// dismounts once. Split that penalty between the two halves on the player
// map without changing the itineraries used for simulated deliveries.
function playerCosts(w,costs){
  const result=new Map(costs);
  for(const [i,pair] of links.entries()){
    if(pair.length!==2)continue;
    const [a,b]=pair.map(q=>q.edge);
    const left=costs.get(a).water,right=costs.get(b).water;
    if(!left?.swim||!right?.swim||left.name!==right.name)continue;
    if(depth(w,nodes[i].x,nodes[i].z)<=.84)continue;
    for(const edge of [a,b]){
      const {water,cost}=result.get(edge);
      result.set(edge,{water,cost:cost-swimPenalty/2});
    }
  }
  return result;
}
function field(w,site,traveller){
  // The survey depends on the river, not the destination. Reuse the depth
  // samples across the whole market board and every resident on this road.
  const key=[w.seed,!!w.built.bridge,w.flood].join('/');
  let survey=fields.get(key);
  if(!survey){
    const costs=new Map();
    for(const e of roads){
      const water=river(w,e.from,e.to);
      costs.set(e,{water,cost:e.length+(water?.swim?swimPenalty:water?2:0)});
    }
    if(fields.size>=3)fields.delete(fields.keys().next().value);
    survey={costs,sites:new Map(),player:{costs:playerCosts(w,costs),sites:new Map()}};
    fields.set(key,survey);
  }
  const {costs,sites}=traveller?survey.player:survey,dest=index.get(PLACES[site]);
  if(sites.has(site))return sites.get(site);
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
  sites.set(site,result);
  return result;
}
function closest(p,e){
  const u=clamp(((p.x-e.from.x)*e.x+(p.z-e.from.z)*e.z)/(e.length*e.length),0,1);
  const hit={x:e.from.x+u*e.x,z:e.from.z+u*e.z};
  return {hit,u,e,gap:distance(hit,p)};
}
export function itinerary(w,p,site){
  if(!Object.hasOwn(PLACES,site))return null;
  const here=siteAt(p);
  if(here===site)return null;
  const {values,next,costs}=field(w,site,Object.hasOwn(p,'mounted'));
  const points=[{x:p.x,z:p.z}],via=[];
  let water=null,meters=0;
  const add=(q,e)=>{
    const d=distance(q,points.at(-1));
    if(d<.02)return;
    // Only complete road edges can reuse the cached crossing. Check the
    // approach and the part of the first edge we actually travel.
    const ford=e?costs.get(e).water:river(w,points.at(-1),q);
    if(!water||!water.swim&&ford?.swim)water=ford||water;
    if(q.id&&q.id!==here)via.push(q.name);
    meters+=d;points.push(q);
  };
  // Only the foot of the stair connects to the valley road. Projecting the
  // bell onto the nearest trail aims straight out through the stone parapet.
  const descent=stairs(p,PLACES[site]);
  if(descent)for(const q of descent)add(q);
  const start=points.at(-1);
  // Look a little past junctions. Ties between incoming and outgoing edges
  // favour forward progress and do not depend on the direction of the camera.
  const arrivals=roads.map(e=>closest(start,e));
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
  const mounted=p.mounted;
  // Name only the actual crossing. The road passes Bell Ferry on its way
  // north to King's Ford but does not cross the broken bridge there.
  const town=via[0]&&via[0]!==PLACES[site].name&&(!water||via[0]!==PLACES.crossing.name&&via[0]!==water.name);
  const direction=descent?'Follow the stairs down':best.gap>8?'Join the road':town?'Via '+via[0]:'Follow the road';
  const note=water?water.name+' · '+(water.swim?'deep water, dismount':'shallow crossing'):direction;
  // Traders and maps read only the surveyed route. Only a traveller using
  // the bearing needs collision checks against the current world.
  let step;
  return {points,meters,get step(){return step??=steering(w,points,mounted,water?.swim);},via,water,note,direction};
}
// Check the bearing the player can actually take. A trained rider at full
// gallop travels just under six metres in 0.3 s between marker readings.
function swimAhead(w,p,q){
  const d=distance(p,q);
  if(!d)return false;
  for(let j=1;j<=25;j++){
    const t=j*.25/d;
    if(depth(w,p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t)>.84)return true;
  }
  return false;
}
export function trailGoal(w,p,id){
  const place=PLACES[id];
  if(!place)return null;
  const route=itinerary(w,p,id);
  if(!route)return {site:id,point:place,title:place.name,text:'You have reached '+place.name+'.'};
  const goal={site:id,point:route.step,meters:route.meters,title:place.name,
    text:route.note,place:route.water?route.direction:'By road',route:true};
  if(route.water?.swim){
    if(!p.mounted)goal.text=route.water.name+' · '+(w.built.boat?'Boat crossing':'Swim ahead');
    else if(swimAhead(w,p,goal.point)){
      goal.stop=true;goal.text='Deep water · Dismount';goal.place=route.water.name;
    }
  }
  return goal;
}
