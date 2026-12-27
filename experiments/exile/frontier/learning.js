// A plan reads the latest party state. Only an explicit study or research
// command spends anything. Other travellers can finish a step in the meantime.
import { available, funds, GOODS, SKILLS, TECH } from './progress.js';
import { geography, distance, PLACES, nearestSite } from './valley.js';

const talents=Object.fromEntries(SKILLS.map(s=>[s.id,s]));
export function pathTo(w,p,kind,id){
  const personal=kind==='skills',index=personal?talents:TECH;
  if(!Object.hasOwn(index,id))return null;
  const learned=personal?p.skills:w.tech;
  const steps=[],total={},seen=new Set();
  let key=id;
  while(key){
    if(!Object.hasOwn(index,key)||seen.has(key))return null;
    seen.add(key);
    const item=index[key];
    if(!learned.includes(key)){
      steps.unshift(key);
      if(!personal)for(const [k,n] of Object.entries(item.cost))total[k]=(total[k]||0)+n;
    }
    key=item.parent;
  }
  const next=steps[0];
  const needed=personal?{}:Object.fromEntries(Object.entries(total)
    .map(([k,n])=>[k,n-(p.bag[k]||0)]).filter(([,n])=>n>0));
  const ready=!!next&&(personal?available(p)>0:funds(p.bag,index[next].cost));
  return {steps,total,needed,ready,next,index};
}

// Show the closest renewable source for the next step. When no source is
// available, prefer a stall that has stock. A bearing never reserves goods.
export function researchGoal(w,p,id){
  const plan=pathTo(w,p,'tech',id);
  if(!plan?.next)return null;
  const title=TECH[plan.next].name,tech=id;
  if(plan.ready)return {title,text:'Materials ready · Learn now',point:p,tech,here:true};
  const missing=Object.entries(TECH[plan.next].cost).filter(([k,n])=>n>(p.bag[k]||0));
  let best=null,d=Infinity;
  function offer(k,point,label,site){
    const delta=distance(point,p);
    if(delta>=d)return;
    d=delta;
    const n=TECH[plan.next].cost[k]-(p.bag[k]||0);
    best={title,tech,point,site,text:label+' · '+n+' '+GOODS[k].name.toLowerCase()+' left'};
  }
  for(const [key] of missing){
    if(GOODS[key].verb){
      for(const n of geography(w.seed).nodes)if(n.kind===key&&!(w.regrow[n.key]>w.tick)){
        offer(key,n,GOODS[key].verb);
      }
    }else if(key==='wool'){
      for(const a of w.herds)if(a.kind==='sheep'&&a.sheared<=w.day)offer(key,a,'Shear sheep');
    }
  }
  if(best){
    const {site}=nearestSite(best.point);
    return {...best,site:site.id,place:'Near '+site.name};
  }
  for(const [key] of missing){
    for(const [site,market] of Object.entries(w.market)){
      if(market[key]>0)offer(key,PLACES[site],'Check the stall',site);
    }
  }
  return best||{title,tech,point:p,here:true,text:'No local stock · Check materials'};
}
