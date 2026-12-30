// A plan reads the latest party state. Only an explicit study or research
// command spends anything. Other travellers can finish a step in the meantime.
import { canStudy, funds, formatGoods, GOODS, talentIndex, inventions } from './progress.js';
import { geography, distance, PLACES, siteAt, nearestSite } from './valley.js';
import { canSpare, staples } from './economy.js';
import { priceBook } from './price-book.js';
import { batches } from './make-here.js';
import { fieldClue, gatherGoal, materials } from './supply-route.js';

export function researchLock(w,p,id){
  if(w.lived!==1||id!=='ledger')return '';
  if(!w.built.granary)return 'Build the granary at Greywood Camp first.';
  if(siteAt(p)!=='camp')return 'Return to Greywood’s granary.';
  const {cost}=inventions(w)[id];
  return funds(p.bag,cost)&&Object.entries(cost).some(([k,n])=>!canSpare(p,k,n))?
    'Keep supplies for your load or agreement.':'';
}

export function pathTo(w,p,kind,id){
  const personal=kind==='skills',index=personal?talentIndex(p):inventions(w);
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
  const lock=next&&!personal?researchLock(w,p,next):'';
  const ready=!!next&&!lock&&(personal?canStudy(p,next):funds(p.bag,index[next].cost));
  return {steps,total,needed,ready,next,index,lock};
}

// Show the closest renewable source for the next step. When no source is
// available, a new traveller uses the same dated information as Trade.
// A bearing never reserves goods.
export function researchGoal(w,p,id,seenPrices,guide=false){
  const plan=pathTo(w,p,'tech',id);
  if(!plan?.next)return null;
  const {name:title,cost}=plan.index[plan.next],tech=id;
  if(plan.lock&&funds(p.bag,cost))return {title,text:plan.lock,point:PLACES.camp,site:'camp',tech,here:siteAt(p)==='camp'};
  if(plan.ready)return {title,text:'Materials ready · Learn now',point:p,tech,here:true};
  const missing=Object.entries(cost).filter(([k,n])=>n>(p.bag[k]||0));
  const raw=missing.filter(([k])=>materials.includes(k));
  if(raw.length&&!guide){
    const [key,n]=raw[0];
    return {title:'Need '+formatGoods({[key]:n-p.bag[key]}),text:fieldClue(key,w),point:p,tech,here:true};
  }
  if(raw.length&&w.lived===1){
    const sources=raw.map(([key,n])=>gatherGoal(w,p,key,n-p.bag[key],'tech',title));
    const source=sources.sort((a,b)=>Number(!!b.node)-Number(!!a.node)||(a.meters??Infinity)-(b.meters??Infinity))[0];
    return {...source,tech};
  }
  let best=null,d=Infinity;
  function offer(k,point,label,site){
    const delta=distance(point,p);
    if(delta>=d)return;
    d=delta;
    const n=cost[k]-(p.bag[k]||0);
    const amount=n+' '+GOODS[k].name.toLowerCase();
    best={title,tech,point,site,text:label+' · '+(w.lived===1?'Need '+amount:amount+' left')};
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
  if(w.lived===1){
    const [batch]=batches(w,p,cost);
    if(batch)return {title,tech,here:true,point:p,text:'Make '+formatGoods(batch.yield)+' in Inventions'};
    const usual=[];
    for(const [key] of missing){
      for(const q of priceBook(w,p,key,seenPrices)){
        const {site}=q;
        if(q.here&&q.stock)return {title,tech,here:true,trade:true,point:p,site,
          text:'Local stall · Need '+(cost[key]-p.bag[key])+' '+GOODS[key].name.toLowerCase()};
        if(q.stock)offer(key,PLACES[site],(q.trade?'Report Day ':'Noted Day ')+q.day,site);
        else if(q.unknown&&staples(site).includes(key))usual.push([key,site]);
      }
    }
    // A stall's usual goods are public, but availability is an open question.
    if(!best)for(const [key,site] of usual)offer(key,PLACES[site],'Check the stall',site);
    return best||{title,tech,point:p,here:true,text:'Check Trade for new stock'};
  }
  for(const [key] of missing){
    for(const [site,market] of Object.entries(w.market)){
      if(market[key]>0)offer(key,PLACES[site],'Check the stall',site);
    }
  }
  return best||{title,tech,point:p,here:true,text:'No local stock · Check materials'};
}
