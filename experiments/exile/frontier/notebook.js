// A personal copy of posted prices. Excluded from transfers, play records
// and HF state. No party code or character data belongs in these notes.
import { readJson, writeJson } from '../../kit/save.js';
import { fnv1a } from '../../kit/seed.js';
import { SLOTS } from './archive.js';
import { goods, GOODS } from './progress.js';
import { TRADE_SITES, LOAD_LIMIT } from './economy.js';
import { portId, quayGoods } from './coast.js';
import { fieldNotes } from './field-notes.js';
import { ISLANDS } from './tidewater.js';

const maxRows=goods.length*TRADE_SITES.length+quayGoods.length*Object.keys(ISLANDS).length;

function entry(row){
  if(!Array.isArray(row)||(row.length!==7&&row.length!==8))return;
  const [key,site,day,buy,sell,stock,bids,asks]=row;
  const pier=portId(site);
  if(pier?!quayGoods.includes(key):!goods.includes(key)||!TRADE_SITES.includes(site))return;
  const limit=GOODS[key].price*3;
  if(![day,buy,sell,stock].every(n=>Number.isSafeInteger(n)&&n>=0)||day<1||
    buy>limit||sell>limit||!!buy!==!!stock||!Array.isArray(bids)||bids.length>(pier?1:LOAD_LIMIT)||
    sell!==(bids[0]||0))return;
  let previous=0;
  for(const total of bids){
    if(!Number.isSafeInteger(total)||total<=previous||total-previous>limit)return;
    previous=total;
  }
  if(asks!==undefined){
    if(pier||!Array.isArray(asks)||asks.length!==Math.min(stock,LOAD_LIMIT)||buy!==(asks[0]||0))return;
    previous=0;
    for(const total of asks){
      if(!Number.isSafeInteger(total)||total<=previous||total-previous>limit)return;
      previous=total;
    }
  }
  return {site,day,buy,sell,stock,bids,...asks?{asks}:{}};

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

// The Worker remembers six seats. Leave each book in its own slot, including
// the original single-book key. Recency stores positions, never seat markers.
const partyKeys=Array.from({length:6},(_,i)=>'exile:alder:prices:party'+(i?':'+i:''));
const recentKey=partyKeys[0]+':recent';
function recent(){
  const value=readJson(recentKey,[0]);
  return Array.isArray(value)?[...new Set(value.slice(0,6).filter(i=>Number.isInteger(i)&&partyKeys[i]))]:[];
}
function partySlot(copy){
  const books=partyKeys.map(key=>readJson(key));
  const found=books.findIndex(b=>b?.copy===copy);
  if(found>=0)return found;
  const empty=books.indexOf(null);
  if(empty>=0)return empty;
  const order=recent();
  return order.length===partyKeys.length?order.at(-1):-1; // Never guess who to evict.
}

// Reserve the position before replacing any book. If the book won't fit,
// undo our change to the order unless another tab has since changed it.
function openParty(i,book){
  const before=recent(),after=[i,...before.filter(n=>n!==i)];
  const changed=before[0]!==i;
  if(changed&&!writeJson(recentKey,after))return false;
  if(!book||writeJson(partyKeys[i],book))return true;
  if(changed&&recent().join()===after.join())writeJson(recentKey,before);
  return false;
}

export function notebook(w,p,slot,resume,owner){
  const seenPrices=new Map();
  if(!SLOTS.includes(slot)&&slot!=='party'){
    const field=fieldNotes(w,p);
    return {seenPrices,acquisitions:field.acquisitions,observeTrade:field.observe,rememberPrices:null,pricesSaved:null};
  }
  const {seed,difficulty}=w;
  const party=slot==='party';
  let copy=identity(owner);
  const index=party&&copy!==null&&copy>=0&&copy<2**48?partySlot(copy):-1;
  if(party&&index<0)copy=null;
  const key=party?partyKeys[index]:'exile:alder:prices:'+slot,last=key&&readJson(key);
  let stored=last?.copy;
  let linked=resume&&copy!==null&&copy===stored&&last.seed===seed&&last.difficulty===difficulty&&Array.isArray(last.rows);
  const field=fieldNotes(w,p,linked?last:null);
  function observeTrade(world,actor){
    if(field.observe(world,actor))rememberPrices();
  }
  let written=new Map();
  if(linked)for(const row of last.rows.slice(0,maxRows)){
    const item=entry(row);
    if(!item||item.day>w.day||!(portId(item.site)?p.coasts:p.visited)?.includes(item.site))continue;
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
    if(party&&linked&&(live.seed!==seed||live.difficulty!==difficulty))return;
    if(party&&!linked&&partySlot(copy)!==index)return;
    // A second tab can have read another board. Each local reading replaces
    // its record object. Write only those changes over the latest copy.
    const rows=new Map(),current=new Map();
    if(linked&&Array.isArray(live?.rows))for(const row of live.rows.slice(0,maxRows)){
      if(entry(row))rows.set(row[0]+'/'+row[1],row);
    }
    for(const [item,values] of seenPrices)for(const [site,q] of values){
      const id=item+'/'+site;
      current.set(id,q);
      if(q===written.get(id)&&rows.has(id))continue;
      if(party&&written.has(id)&&rows.get(id)?.[2]>q.day)continue;
      const row=[item,site,q.day,q.buy,q.sell,q.stock,q.bids,...q.asks?[q.asks]:[]];
      if(entry(row))rows.set(id,row);
    }
    const book={seed,difficulty,copy,rows:[...rows.values()]};
    field.store(book,linked?live:null);
    if(party&&!linked?openParty(index,book):writeJson(key,book)){
      stored=copy;
      written=current;
      linked=true;
      dirty=false;
    }
  }
  function pricesSaved(owner){
    if(party)return;
    const next=identity(owner);
    if(next===copy&&!dirty)return;
    copy=next;
    rememberPrices();
  }
  if(!linked)rememberPrices();
  else if(party)openParty(index);
  return {seenPrices,rememberPrices,pricesSaved,acquisitions:field.acquisitions,observeTrade};
}
