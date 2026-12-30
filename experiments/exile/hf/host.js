// The owner is a solo worker or the room's Durable Object. Only this module
// links the two actor clocks. Neither run is enumerable on the public world.
import { createWorld, restore, FULL_REVISION } from '../frontier/simulation.js';
import { project } from '../frontier/protocol.js';
import { passenger, PARTY_DAY } from '../frontier/mechanics.js';
import { attach, activity, checkpoint } from './kernel.js';
import { host } from './roles.js';
import { travellers } from './travellers.js';
import { ensemble } from './ensemble.js';
import { exportRunCopy } from './runtime.js';
import { LEARNING_HF } from '../frontier/checkpoint.js';

const casts = new WeakMap();
export const FORMAT='alder-host/1';
// A 2.1 host cannot continue an in-flight passenger or keep a traveller’s
// HF clock. An earlier valley at rest keeps its original header.
const withSeats='alder-host/1+travellers';
const inTransit='alder-host/1+transit';
export const learningFormat='alder-host/1+learning';
export const fresh=Object.freeze({lived:true,hf:LEARNING_HF});
const extended='alder-host/1+long-day';
const header=w=>w.dayLength===PARTY_DAY?extended:w.hf===LEARNING_HF?learningFormat:w.lived?withSeats:Object.values(w.players).some(passenger)?inTransit:FORMAT;

function start(w,saved){
  if(w.version!==FULL_REVISION)throw Error('Start a new valley to play with live residents.');
  const extra=ensemble(w,saved?.extra);
  if(!w.lived&&saved?.travellers!==undefined)throw Error('Unexpected traveller records.');
  const seats=w.lived?travellers(w,saved?saved.travellers:{}):undefined;
  attach(w,saved?.post,{onCommit:extra.commit,travellers:seats});
  casts.set(w,extra);
  return w;
}

export function openValley(options){
  const w=createWorld({...options,full:true});
  if(options?.hf!==undefined){
    if(options.hf!==LEARNING_HF)throw Error('Unknown resident clock.');
    w.hf=options.hf;
  }
  return start(w);
}

export function forSeat(w,id){
  const extra=casts.get(w);
  if(!extra||!Object.hasOwn(w.players,id))throw Error('No such traveller.');
  const view=project(w,id);
  const pending=host(w).travellers?.pending(id);
  if(pending)view.players[id]={...view.players[id],...pending};
  return {...view,...activity(w,id),ensemble:extra.activity(w)};
}

// A copy always pairs all clocks with a single world tick. The host may
// store each opaque run in its own record. Reuse only within one run and
// one generation. Host facts and pending requests are always copied anew.
export function snapshot(w,store){
  const extra=casts.get(w);
  if(!extra)throw Error('This household has no resident clock.');
  const data={format:header(w),world:JSON.stringify(w),post:checkpoint(w,store),extra:extra.checkpoint(store)};
  if(w.lived)data.travellers=host(w).travellers.checkpoint(store);
  return data;
}

export function recentCopies(encode){
  const memo=new WeakMap();
  return (run,generation)=>{
    const old=memo.get(run);
    if(old&&old.generation===generation)return old.value;
    const value=encode(exportRunCopy(run,{recent:true}));
    const entry={generation,value};
    memo.set(run,entry);
    // Solo compression is asynchronous. Keep sharing successful snapshots
    // but let Save retry a failed one even if the clock is still paused.
    if(value instanceof Promise)value.catch(()=>{
      if(memo.get(run)===entry)memo.delete(run);
    });
    return value;
  };
}

// Trusted, same-owner storage only. A traveller cannot supply an opaque
// recent history through a room packet, household file or account import.
export function reopen(saved,load){
  if(![FORMAT,withSeats,inTransit,learningFormat,extended].includes(saved?.format)||!saved.post||!saved.extra)throw Error('Incomplete resident records.');
  const w=restore(saved.world);
  if(saved.format!==header(w))throw Error('This household needs its original traveller records.');
  if(!load)return start(w,saved);
  // SQLite bodies can be much larger than their compressed blocks. The
  // host restores each group in turn, so open that group's body only as
  // HF consumes it. Do not replace references on a retryable header.
  const group=row=>row&&{...row,get copy(){return load(row.copy);}};
  const {post,extra}=saved;
  const seats=saved.travellers&&Object.fromEntries(Object.entries(saved.travellers).map(([id,row])=>[id,group(row)]));
  return start(w,{post:group(post),travellers:seats,extra:{...extra,civilians:group(extra.civilians),
    road:group(extra.road),raid:group(extra.raid)}});
}
