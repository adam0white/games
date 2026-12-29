// Keep shared accomplishments and the last three years of public observations.
// Never store a character name, player ID or a private choice here.
import { inventions, WORKS } from './progress.js';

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

// Close each day before the kitchens and wagon reset. The opening day
// has no household demand. A late supply trip cannot change that morning.
export function recordDay(w){
  const year=Math.ceil(w.day/16),years=w.years??=[];
  if(years.at(-1)?.year!==year){
    years.push({year,mornings:0,storms:0,turns:0,missed:{}});
    if(years.length>3)years.shift();
  }
  const row=years.at(-1);
  if(w.weather==='storm')row.storms++;
  if(w.caravan.arrived&&w.caravan.recalled)row.turns++;
  if(w.day===1)return;
  row.mornings++;
  for(const [site,q] of Object.entries(w.consumption)){
    if(q.food===null)row.missed[site]=(row.missed[site]||0)+1;
  }
}

export function validYears(w,sites){
  if(w.years===undefined)return true;
  const last=Math.ceil((w.day-1)/16);
  if(!Array.isArray(w.years)||!w.years.length||w.years.length>3)return false;
  const count=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
  return w.years.every((q,i)=>{
    const year=last-w.years.length+i+1,days=Math.min(w.day-1,year*16)-(year-1)*16;
    if(!q||year<1||q.year!==year||Object.keys(q).length!==5||
      !count(q.turns,days)||!count(q.storms,days)||!count(q.mornings,days-Number(year===1))||
      !q.missed||typeof q.missed!=='object'||Array.isArray(q.missed))return false;
    return Object.entries(q.missed).every(([site,n])=>sites.includes(site)&&n>0&&count(n,q.mornings));
  });
}
