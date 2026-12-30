// A board at Bell Ferry. These two posts know different halves of the errand.
// One dated exchange per seat. A zero retires it for that household.
import { nearby, askResident } from '../frontier/life.js';
import { wakeAt } from '../frontier/attendance.js';
import { gone, unavailable } from '../frontier/absence.js';
import { pass, fail } from '../frontier/mechanics.js';
import { appeal } from '../frontier/errands.js';

const first=p=>p?.story.generation===1;
const spent=(w,p)=>p.helped.includes('ivo')||w.residents.ivo.grants.includes(p.id);
const numbers=['','one','two','three'];
const answer='Third plank. Catches my heel every time. Tell Mara I count from the boat.';

// A trusted copy still has to describe reachable dates and the same seat.
export function validPlanks(w,h){
  const notes=h.posts.mara.plank??{},words=h.posts.ivo.plank??{};
  return Object.entries(notes).every(([id,q])=>Object.hasOwn(w.players,id)&&(q===0||
    Number.isSafeInteger(q?.day)&&q.day>0&&q.day<=w.day&&[1,2,3].includes(q.units)&&
    (q.asked===undefined?w.day<=q.day+1:q.asked===true&&w.day>q.day&&w.day<=q.day+2)&&
    (q.made===undefined?!q.asked&&q.finished===undefined:
      [2,3].includes(q.made)&&[q.day,q.day+1].includes(q.finished)&&q.finished<=w.day)))&&
    Object.entries(words).every(([id,day])=>notes[id]?.asked&&day===notes[id].day+1);
}

// Between complete party packets movement contains no dialogue. Refresh on
// arrival or departure, including a moving visitor, only for involved seats.
export function plankRange(w,h){
  const notes=h.posts.mara.plank;
  let mask=0;
  for(const id in notes){
    const q=notes[id],p=w.players[id];
    if(!q?.made||!p?.online)continue;
    const bit=2*p.story.household;
    if(nearby(w,p,'mara'))mask|=1<<bit;
    if(q.asked&&nearby(w,p,'ivo'))mask|=2<<bit;
  }
  return mask;
}

export function rememberBarley(w,h,p,a){
  if(a.npc!=='mara'||!first(p)||w.residents.mara.need!=='grain')return;
  const gift=a.kind==='help'&&a.method==='help'&&p.helped.includes('mara');
  const q=p.lastPact;
  const paid=a.kind==='contract'&&a.action==='deliver'&&q?.kind==='kept'&&q.who==='Mara'&&q.day===w.day&&q.key==='grain';
  if(!gift&&!paid)return;
  const notes=h.posts.mara.plank??={};
  notes[p.id]??={day:w.day,units:gift?1:q.units};
}

// Called in the draft that consumes the barley. Only a committed haul
// advances the errand. A gift after the haul must wait for another shift.
export function hauled(w,r){
  if(!r.plank||![2,3].includes(r.made))return;
  for(const q of Object.values(r.plank))if(q&&!q.made){
    q.made=r.made;
    q.finished=w.day;
  }
}

function close(h,id){
  h.posts.mara.plank[id]=0;
  if(h.posts.ivo.plank)delete h.posts.ivo.plank[id];
}

export function clearPlanks(w,h){
  const notes=h.posts.mara.plank;
  if(!notes)return;
  for(const [id,q] of Object.entries(notes))if(q){
    if(!first(w.players[id])||h.posts.mara.deceased||q.asked&&w.day>q.day+2)close(h,id);
    else if(!q.asked&&w.day>q.day+1)delete notes[id];
  }
}

// The journal belongs to the traveller. It can repeat an accepted
// promise away from the post, never a future offer or an unheard answer.
export function ferryPromise(w,h,p){
  if(!p?.online||!first(p))return;
  const q=h.posts.mara.plank?.[p.id];
  if(!q?.asked||gone(w,'mara'))return;
  const day=q.day+1;
  if(w.day<day||w.day>day+1)return;
  const heard=h.posts.ivo.plank?.[p.id]===day;
  const step=heard?'report':w.day>day||gone(w,'ivo')||spent(w,p)?'miss':'give';
  return {step,day};
}

// The teller knows the answer. Nothing changes in Mara's post until the
// traveller speaks to her. Never expose an offstage post's plans or purse.
export function plank(w,h,p,id){
  const q=h.posts.mara.plank?.[p.id],day=w.day;
  if(!q||![2,3].includes(q.made)||!p.online||!first(p)||!p.story.opening||(w.trial&&!q.asked)||day<q.day||day>q.day+2||
    (id!=='mara'&&id!=='ivo')||!nearby(w,p,id)||unavailable(w,id)||wakeAt(w,id))return;
  if(day===q.day){
    if(id==='mara'&&!gone(w,'ivo'))return {day,step:'today',
      text:'I hauled '+numbers[q.made]+' lengths of timber today. You brought the barley. Guess which of us my mare likes better. Stop by before you go to Bell Ferry tomorrow.'};
    return;
  }
  const step=ferryPromise(w,h,p)?.step;
  if(id==='ivo'){
    if(step==='report')return {day,step:'heard',text:answer};
    if(step==='give'&&p.pact?.npc!=='ivo')return {day,step};
    return;
  }
  if(!q.asked){
    if(day!==q.day+1||gone(w,'ivo')||spent(w,p)||p.pact?.npc==='ivo')return;
    const grain=q.units===1?'You gave me barley yesterday.':'I paid you for '+numbers[q.units]+' sacks of barley yesterday.';
    return {day,step:'offer',text:grain+' I hauled '+numbers[q.made]+' lengths of timber '+(q.finished===day?'today.':'after that.')+
      ' My mare jumps a plank at Bell Ferry. Could you spare Ivo a board and ask him which one?'};
  }
  if(step==='report')return {day,step,text:'Which plank was it?'};
  if(step==='miss')return {day,step,text:'Any word from the ferry?'};
  return {day,step:'away',text:'One board for Ivo at Bell Ferry, before dawn. Ask him which plank she jumps.'};
}

export function sayPlank(w,h,p,a){
  // A party can cross the stall between state packets. An ordinary gift
  // in fulfilment of the promise must still get Ivo's answer.
  const gift=a.method==='help'&&a.npc==='ivo';
  if(!gift&&a.method!=='plank')return;
  const now=plank(w,h,p,a.npc);
  if(gift&&now?.step!=='give')return;
  const changed=()=>fail('That conversation has ended.');
  if(!gift&&(!now||a.day!==w.day||now.step!==a.step))return changed();
  const id=p.id;
  if(gift||a.step==='give'&&a.word==='ask'){
    // Preserve the price, appeal token, one-favour limit and existing HF encounter.
    if(a.visit!==appeal(w,p,'ivo')?.at||w.residents.ivo.need!=='wood')return changed();
    const r=askResident(w,p,{npc:'ivo',method:'help',visit:a.visit});
    if(!r.ok)return r;
    (h.posts.ivo.plank??={})[id]=w.day;
    r.speech=answer;
    if(r.giftUnits)r.giftThanks=answer;
    return r;
  }
  const say=(message,speech)=>pass(message,{receipt:true,title:'The loose plank',topic:'assistance',speech});
  if(a.step==='offer'&&a.word==='yes'){
    h.posts.mara.plank[id].asked=true;
    return say('Give Ivo 1 timber from your pack at Bell Ferry before dawn. No pay.','Come back and tell me what he says.');
  }
  let result;
  if(a.step==='offer'&&a.word==='no')result=say('You made no promise.','Fair enough. She likes the long way round.');
  if(a.step==='report'&&a.word==='tell')result=say('“Third plank. From the boat.”','From the boat? I counted from the bank. I owe that mare an apology.');
  if(a.step==='miss'&&a.word==='sorry')result=say('“I didn’t find out.”','Then we’ll go round by the ford. She likes it there.');
  if(!result)return changed();
  close(h,id);
  return result;
}
