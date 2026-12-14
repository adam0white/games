// A due order is a request, never a receipt. Preserve its priority and
// the first occurrence of equal requests across retries and reloads.
const priority=['open','school','tour','encore','story','moment','helper','unlock','purchase','auto','notice'];
export function queue(run,kind,id,data={}){
  if(!priority.includes(kind))throw Error('Unknown performance event');
  const rows=run.after??=[];
  if(!rows.some(m=>m.kind===kind && m.id===id))rows.push({kind,id,...data});
  const rank=run.company?.bowFirst?['open','encore','tour','school',...priority.slice(4)]:priority;
  // Parts outrank reset explanations, then automation tips. Stable ties
  // preserve the story order. Purchases and resets never wait for a tip.
  const importance=m=>m.kind==='story' && ['encore','tour','school','open'].includes(m.id)?1:0;
  rows.sort((a,b)=>rank.indexOf(a.kind)-rank.indexOf(b.kind)||importance(a)-importance(b));
}
export function restoreQueue(run,valid){
  const saved=run.after;
  run.after=[];
  if(Array.isArray(saved))for(const m of saved){
    if(!m || !priority.includes(m.kind))continue;
    if(priority.indexOf(m.kind)<4){
      if(m.kind==='open'?Number.isInteger(m.id)&&m.id>0&&m.id<=9:m.id===0)queue(run,m.kind,m.id);
    }else if(typeof m.id==='string' && valid(m))queue(run,m.kind,m.id,m);
  }
}
export const protectedTime=(run,drill=false)=>run.screen==='play' || run.screen==='result' || drill;
export function release(run,free,deliver){
  if(run.screen!=='house' || !free || !run.after?.length)return false;
  deliver(run.after.shift());
  return true;
}
