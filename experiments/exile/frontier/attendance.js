import { beforeVote } from './story/treaty.js';
import { invitation } from './story/invitations.js';

// Full actors only live in their authority. A renderer reads a small set of
// witnessed actions. The action maps on a client cannot grant a paid benefit.
const hosts=new WeakMap();
export function attend(w,service){
  if(service)hosts.set(w,service);
  else hosts.delete(w);
}
export const hasEnsemble=w=>hosts.has(w);
export function onDuty(w,id){
  const host=hosts.get(w);
  return host?host.view(w,id):w.ensemble?.[id];
}
export const coastClerk=id=>id==='roads'?'maud':id==='arch'?'soren':null;
export function driverPremium(w,base,authority=false){
  if(authority&&!hosts.has(w))return 0;
  const c=w.caravan;
  return !c.arrived&&!c.consignments.length&&onDuty(w,'drover')?.ready&&
    w.market[c.route.at(-1)].coin>base?1:0;
}
export function berthPremium(w,id,prior=0,authority=false){
  if(authority&&!hosts.has(w))return 0;
  const clerk=coastClerk(id);
  return clerk&&w.ports[id].coin>prior&&onDuty(w,clerk)?.ready?1:0;
}
export function payBerth(w,id,prior){
  return berthPremium(w,id,prior,true)&&hosts.get(w)?.claim(w,coastClerk(id))?1:0;
}
export function bookDriver(w){
  hosts.get(w)?.claim(w,'drover');
}
export function settleDriver(w){
  hosts.get(w)?.arrive(w,!w.caravan.recalled);
}
export function rescued(w,site){
  hosts.get(w)?.rescue(w,site==='mine'?'ferrin':'sedge');
}
export function exert(w,e,kind,amount=1){
  if(e.kind!=='wolf')hosts.get(w)?.effort(w,e,kind,amount);
}
export function watch(w,e){
  if(e.kind!=='wolf')return hosts.get(w)?.watch(w,e);
}
export function muster(w){
  hosts.get(w)?.muster(w);
}

// The final night of a public vote, a signed delivery or an accepted
// invitation may end before a sleeper wakes. Only that exact business
// warrants a call. The usual proximity, turn and cost checks still apply.
export function urgentTopics(w,p,id){
  const topics=[],q=p.pact,m=p.story.invitations?.[id];
  if(q?.held&&q.npc===id&&q.due===w.day+1)topics.push('assistance');
  if(beforeVote(w,p,id))topics.push('treaty');
  if(m?.day===w.day&&m.choice===undefined&&p.story.opening&&invitation(p.story,id,w.day))topics.push('invitation');
  return topics;
}
export function urgent(w,p,id,action){
  const topics=urgentTopics(w,p,id);
  if(!action)return topics.length>0;
  if(action.npc!==id)return false;
  if(action.kind==='contract')return topics.includes('assistance')&&action.action==='deliver'&&action.id===p.pact.serial;
  if(action.kind!=='choice'||typeof action.choice!=='string')return false;
  const s=p.story;
  return topics.includes('treaty')&&beforeVote(w,p,id,action.choice)||
    topics.includes('invitation')&&invitation(s,id,w.day).choices.some(o=>action.choice===[s.turn,id,'visit',o.key].join('.'));
}

export function wakeAt(w,id){
  const role=w.postTraffic?.[id]??onDuty(w,id);
  return role?.action==='sleep'?role.retryAt??role.until??w.tick+1:0;
}
export function ring(w,id){
  hosts.get(w)?.ring(w,id);
}
