// Each ordered socket has a private reference snapshot. Deltas are computed
// only AFTER projection, so another traveller's private changes cannot appear
// even as paths. Movement never edits the reference. A new socket starts whole.
import { project, motion, applyMotion } from './protocol.js';
import { nearby } from './life.js';
import { currentRules } from './rules.js';

const plain=v=>v!==null&&typeof v==='object';
const copy=value=>JSON.parse(JSON.stringify(value));
// Undefined means unchanged. A scalar or [replacement] writes a value. An
// empty array deletes a key. Other arrays contain [trimLeft,append] for the
// rolling event ledger. An object describes edits to an object or fixed array.
function diff(a,b,ledger=false){
  if(a===b)return;
  if(!plain(b))return b;
  if(!plain(a)||Array.isArray(a)!==Array.isArray(b))return [b];
  if(Array.isArray(b)){
    if(ledger&&a.length&&b.length){
      const n=a.findIndex(e=>e.seq===b[0].seq);
      if(n>=0&&b.length>=a.length-n&&b[a.length-n-1].seq===a.at(-1).seq){
        const suffix=b.slice(a.length-n);
        return n||suffix.length?[n,suffix]:undefined;
      }
    }
    if(a.length!==b.length)return [b];
    let edits;
    for(let i=0;i<b.length;i++){
      // On the wire array holes are null. Object keys disappear instead.
      const change=diff(a[i],b[i]??null);
      if(change!==undefined)(edits??={})[i]=change;
    }
    return edits;
  }
  let edits;
  for(const k of Object.keys(b)){
    if(a[k]===b[k])continue;
    const change=diff(a[k],b[k],k==='events');
    if(change!==undefined)(edits??={})[k]=change;
  }
  for(const k of Object.keys(a)){
    if(!Object.hasOwn(b,k)||b[k]===undefined)(edits??={})[k]=[];
  }
  return edits;
}
const invalidField=Symbol('invalid delta field');
function patch(base,change){
  if(!plain(change))return change;
  if(Array.isArray(change))return change.length===1?change[0]:Array.isArray(base)?base.slice(change[0]).concat(change[1]):invalidField;
  if(!plain(base))return invalidField;
  // Keep the reference intact until every changed field has been resolved.
  const array=Array.isArray(base);
  base=array?base.slice():{...base};
  for(const [k,v] of Object.entries(change)){
    const own=Object.hasOwn(base,k);
    if((!own&&k in base)||(array&&(!own||k==='length')))return invalidField;
    if(Array.isArray(v)&&!v.length){
      if(own)delete base[k];
    }else{
      const value=patch(own?base[k]:undefined,v);
      if(value===invalidField)return invalidField;
      Object.defineProperty(base,k,{value,enumerable:true,writable:true,configurable:true});
    }
  }
  return base;
}
function reducedRow(row,prior){
  const [id,mask]=row;
  if(!prior||prior[1]!==mask)return row;
  const out=[id,0];
  for(let b=1,i=2;b<=mask;b*=2){
    if(!(mask&b))continue;
    const value=row[i],old=prior[i++];
    if(value===old||plain(value)&&JSON.stringify(value)===JSON.stringify(old))continue;
    out[1]|=b;out.push(value);
  }
  return out[1]?out:null;
}
const letterIn=msg=>msg.dispatches?Object.values(msg.dispatches)[0]:undefined;
// A local story can become available between 2.5 s updates. On entry
// or exit, refresh just this viewer from the usual private projection.
function listeners(w,id){
  if(!currentRules(w)||w.day<2)return 0;
  const p=w.players[id];
  if(!p?.online||p.health<=0||p.sleepUntil>w.tick)return 0;
  return (nearby(w,p,'dena')?1:0)|(nearby(w,p,'lev')?2:0);
}
export function downlink(id,portrait=project){
  let base=null,index=0,letter,range=0;
  const recent=new Map();
  function state(w,force=false){
    const next=portrait(w,id);
    letter=letterIn(next);
    range=listeners(w,id);
    recent.clear();
    if(force||!base){
      base=copy(next);
      return {type:'state',stamp:++index,world:base};
    }
    // Detach just the changed data from the live simulation. Earlier packets
    // can still be in flight. Never write to any of their unchanged branches.
    const update=copy(diff(base,next)??{});
    const patched=patch(base,update);
    if(patched===invalidField){
      base=copy(next);
      return {type:'state',stamp:++index,world:base};
    }
    base=patched;
    return {type:'state',base:index,stamp:++index,update};
  }
  function frame(w){
    if(range!==listeners(w,id))return state(w);
    const msg=motion(w,id),fresh=[];
    // A rider can cross the entire stall between full party snapshots.
    // Send only the changed local board on entry or exit.
    if(msg.dispatches!==undefined){
      const next=letterIn(msg);
      if(next===letter)delete msg.dispatches;
      else letter=next;
    }
    for(const row of msg.rows){
      const small=reducedRow(row,recent.get(row[0]));
      if(small){
        fresh.push(small);
        recent.set(row[0],row.map(value=>plain(value)?copy(value):value));
      }
    }
    msg.rows=fresh;msg.stamp=index;
    return msg;
  }
  return {state,frame};
}
export function receiver(){
  let base=null,index=0,world=null;
  return packet=>{
    if(packet.type==='frame'){
      if(!world||packet.stamp!==index)return null;
      applyMotion(world,packet);return world;
    }
    if(packet.type!=='state'&&packet.type!=='world')return null;
    if(packet.world){
      base=copy(packet.world);world=packet.world;
    }else{
      if(!packet.update||!base||packet.base!==index||packet.stamp!==index+1)return null;
      const patched=patch(base,packet.update);
      if(patched===invalidField)return null;
      base=patched;world=copy(base);
    }
    index=packet.stamp;
    return world;
  };
}
