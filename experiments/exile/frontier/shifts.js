// The start, handover and stall notice use the same shelf and reserve.
// A shift is a plan. No goods have changed hands until work succeeds.
import { GOODS, RECIPES } from './progress.js';
import { cast } from './story/people.js';
import { onDuty } from './attendance.js';
import { gone, unavailable } from './absence.js';
import { clockAt } from './workdays.js';

const jobs={
  dena:{name:'Dena',key:'rope',task:'haul',target:6,recipe:RECIPES.rope},
  lev:{name:'Lev',key:'bread',task:'mill',target:5,recipe:RECIPES.bread},
  ferrin:{name:'Ferrin',key:'iron',task:'smelt',target:48},
  sedge:{name:'Sedge',key:'rope',task:'build',target:48},
};
const names=list=>list.map(q=>q.name).join(' and ');
export const reserve=key=>key==='grain'?6:2;
const item=key=>GOODS[key].name.toLowerCase();
const pieces=({key,recipe})=>(recipe?.yield[key]??1)+' '+item(key);
const room=(m,q)=>m[q.key]<q.target;
export function blockedSupply(m,id){
  const q=jobs[id];
  if(!room(m,q))return 'full';
  return Object.keys(q.recipe?.cost??{}).find(key=>m[key]<q.recipe.cost[key]+reserve(key));
}

// One missing ingredient can keep a shift off the board altogether.
// Show a recipe gap only. No worker has agreed to a shift yet.
export function supplyHint(w,site,key){
  const m=w.market[site];
  if(!m||!['grain','wool'].includes(key))return '';
  let text='';
  for(const id of ['lev','dena']){
    const r=onDuty(w,id);
    if(r?.site!==site||r.finished||r.action==='sleep'||gone(w,id)||unavailable(w,id))continue;
    if(r.task)return ''; // both jobs draw from the same barley
    const q=jobs[id],cost=q.recipe.cost[key];
    if(!cost)continue;
    const wanted=cost+reserve(key);
    if(m[key]>=wanted||blockedSupply({...m,[key]:wanted},id))continue;
    if(text)return ''; // two competing uses
    text=q.name+' needs '+(wanted-m[key])+' more '+item(key)+(id==='lev'?' to bake.':' to twist rope.');
  }
  return text;
}
export function stopped(id,missed){
  const q=jobs[id];
  return missed==='full'?q.name+' stopped. The stall had enough '+item(q.key)+'.':
    q.name+' stopped. Too little '+item(missed)+' to leave '+reserve(missed)+' in reserve.';
}
function plan(w,q){
  const from=q.key==='rope'&&q.recipe?' from barley straw and wool':q.key==='bread'?' from barley':'';
  return q.name+' plans '+pieces(q)+from+' by '+clockAt(w,q.until)+'.';
}
export function shiftNote(w,id){
  const r=onDuty(w,id),q=jobs[id];
  if(!q||!r||gone(w,id))return '';
  if(r.missed)return stopped(id,r.missed);
  if(r.finished)return r.status;
  return r.task===q.task&&r.until>w.tick?plan(w,{...q,until:r.until}):'';
}
// Only the most recent direct withdrawal survives. A pot already paid
// for at dawn, a private meal or an unfinished offer leaves no such mark.
export function withdrawal(w,p,site,key){
  if(!site||!w.postTraffic)return '';
  const c=cast(p.story).find(q=>q.site===site&&w.postTraffic[q.id]?.drew);
  if(!c)return '';
  const {drew:k,paid}=w.postTraffic[c.id];
  if(key&&k!==key)return '';
  return paid?c.name+' bought 1 '+item(k)+' for '+paid+' crowns.':c.name+' took 1 '+item(k)+' from the stall.';
}
function need(list,key){
  return list.reduce((n,q)=>n+(q.recipe?.cost[key]??0),0);
}
const materials=q=>Object.keys(q.recipe?.cost??{});

// Lev can have enough barley to finish at ten and still leave Dena
// one short at eleven. Count the reserve once, when that material is used.
function deadline(w,m,work,keys){
  const times=[...new Set(work.map(q=>q.until))].sort((a,b)=>a-b);
  for(const at of times){
    const due=work.filter(q=>q.until<=at);
    const first=keys.flatMap(k=>{
      const n=need(due,k),missing=n+reserve(k)-m[k];
      return n&&missing>0?[missing+' '+item(k)]:[];
    });
    if(!first.length)continue;
    const until=clockAt(w,at),later=times.at(-1);
    if(at===later)return {at,until};
    const k=keys[0];
    const early=keys.length===1?need(due,k)+reserve(k)-m[k]:0;
    return {at,until,later,early,part:first.join(' and ')+' by '+until};
  }
}

// Include other jobs drawing on the same stocks. Warn of a shortfall
// without claiming to know whose work will finish first.
export function shifts(w,site,key){
  const m=w.market[site];
  if(!m)return;
  const planned=[],stalled=[],receipts=[],later=[];
  for(const [id,q] of Object.entries(jobs)){
    const r=onDuty(w,id);
    if(r?.site!==site||gone(w,id))continue;
    const match=!key||q.key===key||materials(q).includes(key);
    if(r.task===q.task&&r.until>w.tick){
      if(room(m,q))planned.push({...q,id,until:r.until,match});
      else if(match)stalled.push(q.name+' may stop. The stall already has '+m[q.key]+' '+item(q.key)+'.');
    }else if(match){
      if(r.finished)receipts.push(q.name+' supplied '+pieces(q)+'.');
      else if(r.missed){
        receipts.push(stopped(id,r.missed));
        if(r.missed!=='full'){
          const need=materials(q).map(k=>(q.recipe.cost[k]+reserve(k))+' '+item(k)).join(' and ');
          later.push(q.name+' needs a stall with '+need+' to try again.');
        }
      }
    }
  }
  const shown=planned.filter(q=>q.match).sort((a,b)=>a.until-b.until);
  const text=shown.map(q=>plan(w,q));
  const receipt=receipts.join(' ');
  if(!shown.length){
    if(!stalled.length&&!receipt)return;
    return {receipt,text:[...stalled,receipt,...later],line:stalled[0]??receipt};
  }
  const inputs=[...new Set(shown.flatMap(materials))];
  const quantities=count=>inputs.map(k=>count(k)+' '+item(k)).join(' and ');
  if(inputs.length){
    text.push('Shifts use '+quantities(k=>need(planned,k))+' and leave at least '+quantities(reserve)+' at the stall.');
  }
  text.push(...stalled,...receipts,...later);
  const shortages=inputs.filter(k=>m[k]<need(planned,k)+reserve(k));
  const missing=shortages[0];
  if(missing){
    const short=k=>need(planned,k)+reserve(k)-m[k];
    const order=shortages.map(k=>short(k)+' more '+item(k)).join(' and ');
    const work=planned.filter(q=>shortages.some(k=>q.recipe?.cost[k]));
    const both=work.length>1;
    const title=names(work)+(both?' need ':' needs ')+order+(both?' for both shifts':'');
    const {at,until,part,early,later}=deadline(w,m,work,shortages);
    const enough=both&&work.some(q=>!blockedSupply(m,q.id))?'Enough for one shift. ':'';
    const keep=shortages.map(k=>reserve(k)+' '+item(k)).join(' and ');
    const reason=enough+'The stall needs at least '+keep+' in reserve. '+
      (part?'Bring the rest by '+clockAt(w,later)+'.':'A sale can help.');
    const sale=shortages.length===1?{key:missing,amount:short(missing),at,...early?{early,later}:{}}:null;
    const line=title+(part?'. '+part+', the rest by '+clockAt(w,later):' by '+until)+'.';
    return {warning:true,missing,until,when:part||'By '+until,title,text,receipt,line,reason,sale};
  }
  const first=shown.filter(q=>q.until===shown[0].until),until=clockAt(w,first[0].until);
  const title=names(first)+(first.length===1?' is':' are')+' working';
  const output=first.map(pieces).join(' and ');
  const detail=inputs.includes(key)?names(first)+' may use '+need(first,key)+' '+item(key):
    output+(inputs.length?' if supplies last':' if there’s room');
  return {until,title,text,receipt,line:'Around '+until+' · '+detail+'.'};
}
