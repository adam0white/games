// A field impression is local to this person. Start with the household's
// existing purchase totals and only learn from later, settled differences.
// Never infer payment from a change to the bag (gifts, loans, escrow).
import { DAY_LENGTH, HZ } from './mechanics.js';
import { goods } from './progress.js';
import { validPurchase } from './purchases.js';

export const tickMs=86_400_000/DAY_LENGTH;
const span=28*86_400_000,limit=12;
const generation=p=>p.story?.generation??1;
function totals(p){
  const paid={};
  for(const [key,{units,crowns}] of Object.entries(p.purchases||{}))paid[key]={units,crowns};
  return paid;
}

export function fieldNotes(w,p,last){
  const acquisitions=new Map();
  const tickMs=86_400_000/(w.dayLength??DAY_LENGTH);
  let person=generation(p),now=w.tick*tickMs,paid=totals(p),seq=w.seq;
  let start=Number.isInteger(p.work?.key)?{t:p.since}:null;
  function add(key,row,into=acquisitions){
    const {receipt,at,kind,units,cash,workMs}=row;
    if(!goods.includes(key)||!Number.isSafeInteger(at)||at<0||(into===acquisitions&&at>now)||now-at>span||
      typeof receipt!=='string'||!/^([wb])[0-9]{1,16}$/.test(receipt)||
      !Number.isSafeInteger(units)||units<1||units>100)return false;
    if(kind==='work'){
      if(!receipt.startsWith('w')||cash!==0||!Number.isSafeInteger(workMs)||workMs<1||workMs>86_400_000)return false;
    }else if(kind!=='buy'||!receipt.startsWith('b')||workMs!==0||!validPurchase({units,crowns:cash}))return false;
    const rows=into.get(key)?.slice()??[];
    if(rows.some(r=>r.receipt===receipt))return false;
    rows.push({receipt,at,kind,units,cash,workMs});
    rows.sort((a,b)=>b.at-a.at||Number(b.receipt.slice(1))-Number(a.receipt.slice(1)));
    into.set(key,rows.slice(0,limit));
    return true;
  }
  function read(book,who=person,into=acquisitions){
    if(book?.generation!==who||!Array.isArray(book.costs))return;
    for(const row of book.costs.slice(0,limit*goods.length)){
      if(!Array.isArray(row)||row.length!==6)continue;
      const [key,receipt,at,units,cash,workMs]=row;
      add(key,{receipt,at,units,cash,workMs,kind:cash===0?'work':'buy'},into);
    }
  }
  read(last);
  function store(book,live){
    // Another tab can be a few snapshots ahead, or playing the heir.
    // Keep its later receipts on disk without showing them to this seat.
    const who=Number.isSafeInteger(live?.generation)?Math.max(person,live.generation):person;
    const merged=who===person?new Map(acquisitions):new Map();
    read(live,who,merged);
    const rows=[];
    for(const [key,list] of merged)for(const r of list)if(now-r.at<=span)
      rows.push([key,r.receipt,r.at,r.units,r.cash,r.workMs]);
    if(rows.length){book.costs=rows;book.generation=who;}
  }
  function observe(world,actor){
    now=world.tick*tickMs;
    if(person!==generation(actor)){
      person=generation(actor);acquisitions.clear();
      paid=totals(actor);seq=world.seq;start=null;
      return true;
    }
    let changed=false;
    for(const [key,rows] of acquisitions){
      if(now-rows.at(-1).at<=span)continue;
      const recent=rows.filter(r=>now-r.at<=span);
      if(recent.length)acquisitions.set(key,recent);
      else acquisitions.delete(key);
      changed=true;
    }
    for(const [key,bill] of Object.entries(actor.purchases||{})){
      const old=paid[key],units=bill.units-(old?.units??0),cash=bill.crowns-(old?.crowns??0);
      if(!units&&!cash)continue;
      paid[key]={...bill};
      if(add(key,{receipt:'b'+bill.units,kind:'buy',units,cash,at:now,workMs:0}))changed=true;
    }
    for(const e of world.events){
      if(e.seq<=seq||e.actor!==actor.id)continue;
      if(e.kind==='gather'||e.kind==='cast')start=e;
      if(e.kind==='miss'||e.kind==='fall')start=null;
      const shear=e.kind==='shear';
      if(!shear&&!(e.kind==='take'&&Number.isInteger(e.key)&&start&&(!start.item||start.item===e.item)))continue;
      const ticks=shear?HZ:e.t-start.t;
      start=null;
      if(ticks>0&&ticks<=10*HZ&&add(shear?'wool':e.item,{receipt:'w'+e.seq,kind:'work',
        at:e.t*tickMs,units:shear?2:e.amount,cash:0,workMs:ticks*tickMs}))changed=true;
    }
    seq=world.seq;
    return changed;
  }
  return {acquisitions,observe,store};
}
