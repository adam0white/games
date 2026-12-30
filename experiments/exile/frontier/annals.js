// Keep shared accomplishments and the last three years of public observations.
// Never store a character name, player ID or a private choice here.
import { inventions, WORKS } from './progress.js';
import { learningRules } from './rules.js';
import { capacity } from './road-kitchens.js';

export function recordChange(w,id,rank=0){
  (w.annals??=[]).push([w.day,id,rank]);
}

export function validAnnals(w){
  if(w.annals===undefined)return true;
  const TECH=inventions(w);
  if(!Array.isArray(w.annals)||w.annals.length>Object.keys(TECH).length+3*Object.keys(WORKS).length)return false;
  const seen=new Map();
  let last=0;
  for(const change of w.annals){
    if(!Array.isArray(change)||change.length!==3)return false;
    const [day,id,rank]=change;
    if(!Number.isSafeInteger(day)||day<1||day<last||day>w.day||typeof id!=='string')return false;
    last=day;
    if(rank===0){
      if(!Object.hasOwn(TECH,id)||!w.tech.includes(id)||seen.has(id))return false;
    }else if(!Object.hasOwn(WORKS,id)||!Number.isSafeInteger(rank)||rank<1||rank>w.built[id]||
      (seen.has(id)&&rank!==seen.get(id)+1))return false;
    seen.set(id,rank);
  }
  return true;
}

export function milestones(w){
  return (w.annals||[]).map(([day,id,rank])=>{
    const {name,text}=(rank?WORKS:inventions(w))[id];
    const title=rank?rank>1?name+' reached rank '+rank:name+' built':name+' learned';
    return {day,title,text,id,rank};
  }).reverse();
}

// Cumulative public counters at the start and close of a year. Keep the
// opening balance when a fourth year pushes the oldest one out of view.
function counters(q){
  return q?[q.fromGranary,q.fromStalls,q.gifts,q.served]:[0,0,0,0];
}
const balance=([bins,stalls,gifts,served])=>bins+stalls+gifts-served;
export function kitchenYear(row){
  if(!row.pantry)return;
  const [open,close]=row.pantry;
  const [bins,stalls,gifts,served]=close.map((v,i)=>v-open[i]);
  if(bins||stalls||gifts||served)return {start:balance(open),bins,stalls,gifts,served,left:balance(close)};
}

// Close each day before the kitchens and wagon reset. The opening day
// has no household demand. A late supply trip cannot change that morning.
export function recordDay(w){
  const year=Math.ceil(w.day/16),years=w.years??=[];
  if(years.at(-1)?.year!==year){
    years.push({year,mornings:0,storms:0,turns:0,missed:{}});
    if(years.length>3)years.shift();
  }
  const row=years.at(-1);
  if(learningRules(w)&&w.kitchens){
    const opening=row.pantry?.[0]??years.at(-2)?.pantry?.[1].slice()??counters();
    row.pantry=[opening,counters(w.kitchens)];
  }
  if(w.weather==='storm')row.storms++;
  if(w.caravan.arrived&&w.caravan.recalled)row.turns++;
  if(w.day===1)return;
  row.mornings++;
  for(const [site,q] of Object.entries(w.consumption)){
    if(q.food===null)row.missed[site]=(row.missed[site]||0)+1;
  }
}

function validKitchenYear(w,row,i,days){
  const previous=w.years[i-1]?.pantry?.[1];
  if(row.pantry===undefined)return !previous;
  if(!learningRules(w)||!w.kitchens||!Array.isArray(row.pantry)||row.pantry.length!==2)return false;
  const last=counters(w.kitchens);
  for(const point of row.pantry){
    if(!Array.isArray(point)||point.length!==4||
      !point.every((v,j)=>Number.isSafeInteger(v)&&v>=0&&v<=last[j])||
      balance(point)<0||balance(point)>capacity)return false;
  }
  const [a,b]=row.pantry;
  if((i||row.year===1)&&a.some((v,j)=>v!==(previous?.[j]??0)))return false;
  const mornings=days-Number(row.year===1);
  return a.every((v,j)=>v<=b[j])&&b[0]-a[0]<=6*mornings&&b[1]-a[1]<=18*mornings;
}

export function validYears(w,sites){
  if(w.years===undefined)return true;
  const last=Math.ceil((w.day-1)/16);
  if(!Array.isArray(w.years)||!w.years.length||w.years.length>3)return false;
  const count=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
  return w.years.every((q,i)=>{
    const year=last-w.years.length+i+1,days=Math.min(w.day-1,year*16)-(year-1)*16;
    if(!q||year<1||q.year!==year||Object.keys(q).length!==(q.pantry?6:5)||!validKitchenYear(w,q,i,days)||
      !count(q.turns,days)||!count(q.storms,days)||!count(q.mornings,days-Number(year===1))||
      !q.missed||typeof q.missed!=='object'||Array.isArray(q.missed))return false;
    return Object.entries(q.missed).every(([site,n])=>sites.includes(site)&&n>0&&count(n,q.mornings));
  });
}
