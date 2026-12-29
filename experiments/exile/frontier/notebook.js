// A personal copy of posted prices. Excluded from transfers, play records
// and HF state. No party code or character data belongs in these notes.
import { readJson, writeJson } from '../../kit/save.js';
import { fnv1a } from '../../kit/seed.js';
import { SLOTS } from './archive.js';
import { goods, GOODS } from './progress.js';
import { TRADE_SITES, LOAD_LIMIT } from './economy.js';

const maxRows=goods.length*TRADE_SITES.length;

function entry(row){
  if(!Array.isArray(row)||row.length!==7)return;
  const [key,site,day,buy,sell,stock,bids]=row;
  if(!goods.includes(key)||!TRADE_SITES.includes(site))return;
  const limit=GOODS[key].price*3;
  if(![day,buy,sell,stock].every(n=>Number.isSafeInteger(n)&&n>=0)||day<1||
    buy>limit||sell>limit||!!buy!==!!stock||!Array.isArray(bids)||bids.length>LOAD_LIMIT||
    sell!==(bids[0]||0))return;
  let previous=0;
  for(const total of bids){
    if(!Number.isSafeInteger(total)||total<=previous||total-previous>limit)return;
    previous=total;
  }
  return {site,day,buy,sell,stock,bids};
}

// Each browser has a different routing selector for its seat. Keep only
// six bytes of a domain-separated digest locally, never the selector.
export async function partyCopy(selector){
  if(!selector)return;
  try{
    const bytes=new TextEncoder().encode('exile/price-notes/'+selector);
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    return new Uint8Array(digest,0,6).reduce((n,b)=>n*256+b,0);
  }catch{} // Keep the book in memory while this room is open.
}

// Early-edition slots can move between devices. A negative fingerprint of
// the local revision keeps their markers separate from full households.
const identity=owner=>typeof owner==='string'?-1-fnv1a(owner):Number.isSafeInteger(owner)?owner:null;

export function notebook(w,p,slot,resume,owner){
  const seenPrices=new Map();
  if(!SLOTS.includes(slot)&&slot!=='party')return {seenPrices};
  const {seed,difficulty}=w;
  const key='exile:alder:prices:'+slot,last=readJson(key);
  let copy=identity(owner),stored=last?.copy;
  let linked=resume&&copy!==null&&copy===stored&&last.seed===seed&&last.difficulty===difficulty&&Array.isArray(last.rows);
  let written=new Map();
  if(linked)for(const row of last.rows.slice(0,maxRows)){
    const item=entry(row);
    if(!item||item.day>w.day||!p.visited.includes(item.site))continue;
    if(!seenPrices.has(row[0]))seenPrices.set(row[0],new Map());
    seenPrices.get(row[0]).set(item.site,item);
    written.set(row[0]+'/'+item.site,item);
  }
  // Do not clear a slot for an unsaved game. Retry a failed write against
  // the same stored copy, never against a different household's notebook.
  let dirty=false;
  function rememberPrices(){
    dirty=true;
    if(copy===null)return;
    const live=readJson(key);
    if(live?.copy!==stored)return;
    // A second tab can have read another board. Each local reading replaces
    // its record object. Write only those changes over the latest copy.
    const rows=new Map(),current=new Map();
    if(linked&&Array.isArray(live?.rows))for(const row of live.rows.slice(0,maxRows)){
      if(entry(row))rows.set(row[0]+'/'+row[1],row);
    }
    for(const [item,values] of seenPrices)for(const [site,q] of values){
      const id=item+'/'+site;
      current.set(id,q);
      if(q!==written.get(id)||!rows.has(id))rows.set(id,[item,site,q.day,q.buy,q.sell,q.stock,q.bids]);
    }
    if(writeJson(key,{seed,difficulty,copy,rows:[...rows.values()]})){
      stored=copy;
      written=current;
      linked=true;
      dirty=false;
    }
  }
  function pricesSaved(owner){
    const next=identity(owner);
    if(next===copy&&!dirty)return;
    copy=next;
    rememberPrices();
  }
  if(!linked)rememberPrices();
  return {seenPrices,rememberPrices,pricesSaved};
}
