import { start, save, play, sites, firstWatch, works, crew, council, dispatch, RUIN } from './sim.js';
import { memories, stories } from './stories.js';

export const EVENINGS=2, HIGH=3, MAX=4, NEUTRAL=2;
export const count=(v,max=Number.MAX_SAFE_INTEGER,fallback=0)=>
  Number.isSafeInteger(v) && v>=0 && v<=max ? v : fallback;
export const subset=(list,allowed)=>allowed.filter(x=>Array.isArray(list) && list.includes(x));
const visits=i=>stories[i].filter(([trigger])=>!trigger).length;
const bounded=n=>Math.min(MAX,Math.max(0,n));
export const shift=p=>Math.sign(p.standing-NEUTRAL);

export function villageState(value) {
  const people=sites.map(i=>{
    const p=value?.people?.[i];
    const events={};
    for (const id of Object.keys(memories)) {
      const n=count(p?.events?.[id],id==='sit'?visits(i):undefined);
      if (n) events[id]=n;
    }
    return { standing:count(p?.standing,MAX,NEUTRAL), events,
      last:typeof p?.last==='string' && Object.hasOwn(events,p.last) ? p.last : '',
      damage:subset(p?.damage,['home','shed','scorch']) };
  });
  const drill=value?.drill===true;
  const favours=subset(value?.favours,sites);
  const covers=subset(value?.covers,sites);
  return { people, favours, covers,
    debt:subset(value?.debt,sites), restored:subset(value?.restored,sites),
    workEligible:value?.workEligible!==false, evenings:count(value?.evenings,EVENINGS), works:subset(value?.works,works),
    drill, helpers:subset(value?.helpers,sites) };
}

// Divergent tabs can jointly have more commitments than one fire can use.
function commitments(v) {
  const room=EVENINGS-Number(v.drill);
  const favours=v.favours.slice(0,room);
  return {favours,covers:v.covers.slice(0,room-favours.length)};
}

export function prepared(v,seed,dry=false,legacy=false) {
  const change=shift(v.people[firstWatch(seed)]);
  const ruin=dry ? v.people.findIndex(p=>p.damage.includes('home')) : -1;
  if (!legacy) {
    const {drill,restored,debt}=v;
    const {favours,covers}=commitments(v);
    const room=EVENINGS-Number(drill)-favours.length-covers.length;
    const active=v.works.length && room>0 ? [v.works[seed%v.works.length]] : [];
    return {v:2,shift:change,works:active,drill,ruin,favours,covers,restored,debt};
  }
  if (!change && !v.drill && !v.works.length && ruin<0) return;
  return {shift:change,works:v.works,drill:v.drill,ruin};
}

// Only a new launch spends preparations. Resuming an older fire leaves
// anything bought in the meantime untouched.
export function consume(v) {
  v.evenings=0;
  v.helpers=[];
  const {favours,covers}=commitments(v);
  v.favours=v.favours.slice(favours.length);
  v.covers=v.covers.slice(covers.length);
  v.drill=false;
  v.restored=[];
  v.debt=[];
}

// Reconstruct actual dispatches, never all six hypothetical answers in the UI.
// Do this once at settlement so even v1 records need no extra move fields.
export function report(final) {
  let s=start(save(final)), refused=0;
  const facts=sites.map(()=>({})), helpers=new Set();
  const add=(i,id)=>facts[i][id]=(facts[i][id]??0)+1;
  for (const move of final.moves) {
    const next=play(s,move);
    const replies=move.length ? council(s,move[0],move[3],move[5]) : [];
    const plan=dispatch(s,move,replies);
    for (const [k,i] of crew(move).entries()) {
      const action=plan.actions[k];
      if (move[5]===i) add(i,'override');
      if (move[5]===i || replies[i].plan!==replies[i].action) refused++;
      if (action==='dry' || (action==='river' && !plan.trip)) continue;
      helpers.add(i);
      add(i,action==='home'?'barrel':action);
      if (plan.brought?.includes(i)) add(i,'spare');
    }
    for (const i of sites) {
      if (s.energy[i] && !next.energy[i]) add(i,'collapse');
      if (s.prep?.v===2 && next.heat[i]>=9 && next.heat[i]<RUIN) facts[i].scorch=1;
      if (s.heat[i]!==RUIN && next.heat[i]===RUIN) {
        delete facts[i].scorch;
        add(i,'home');
        if (i===s.goat && !next.rescued) add(i,'goat');
      }
    }
    if (s.due>=0) add(s.due,next.kept>s.kept?'kept':'broken');
    if (plan.due>=0 && next.heat[plan.due]===RUIN) add(plan.due,'broken');
    s=next;
  }
  for (const i of sites) if (s.heat[i]!==RUIN) add(i,'safe');
  return {facts,helpers:[...helpers],refused,won:s.outcome==='won',covers:s.prep?.covers??[]};
}

const priority=['broken','goat','home','override','kept','rescue','shed','scorch','collapse','barrel','spare','river','screen','pump','line','safe'];
function remember(p,events) {
  for (const [id,n] of Object.entries(events)) p.events[id]=(p.events[id]??0)+n;
  p.last=priority.find(id=>events[id]) || Object.keys(events)[0] || p.last;
}
export function returnHome(v,{facts,helpers,won,covers=[]},legacy=false) {
  v.evenings=EVENINGS;
  if (legacy) v.drill=false;
  v.workEligible=won===true;
  v.helpers=[...helpers];
  return facts.map((events,i)=>{
    const p=v.people[i], before=p.standing;
    remember(p,events);
    for (const id of ['home','shed','scorch']) if (events[id] && !p.damage.includes(id)) p.damage.push(id);
    const gain=(events.kept||0)+(events.rescue||0);
    if (!legacy && (events.broken || events.override)) {
      if (!v.debt.includes(i)) v.debt.push(i);
      if (!v.helpers.includes(i)) v.helpers.push(i);
    }
    const homeCost=covers.includes(i)?4:2;
    const cost=2*(events.broken||0)+homeCost*(events.home||0)
      +(events.goat||0)+(events.shed||0)+Number(!!events.collapse);
    p.standing=bounded(before+gain-cost);
    return p.standing-before;
  });
}

export function price(id) {
  return works.includes(id) ? EVENINGS : id==='thanks' ? 0 : 1;
}
export function allowed(v,id,i,legacy=false) {
  if (price(id)>v.evenings) return false;
  if (works.includes(id)) return (legacy || v.workEligible) && !v.works.includes(id);
  if (id==='drill') return !v.drill && v.favours.length+v.covers.length<EVENINGS;
  if (!sites.includes(i)) return false;
  const p=v.people[i];
  if (id==='thanks') return v.helpers.includes(i);
  if (!legacy && v.favours.length+v.covers.length+Number(v.drill)>=EVENINGS) return false;
  if (id==='rebuild') return p.damage.length>0 && (legacy || !v.covers.includes(i));
  return id==='sit' && (legacy ? (p.events.sit||0)<visits(i) : !v.favours.includes(i));
}
export function spend(v,id,i,legacy=false) {
  if (!allowed(v,id,i,legacy)) return false;
  v.evenings-=price(id);
  if (works.includes(id)) v.works.push(id);
  else if (id==='drill') v.drill=true;
  else {
    const p=v.people[i];
    if (id==='thanks') {
      v.helpers=[];
      if (!legacy && v.debt.includes(i)) {
        v.debt=v.debt.filter(j=>j!==i);
        v.restored.push(i);
      }
    }
    if (id==='rebuild') {
      p.damage=[];
      if (!legacy) v.covers.push(i);
    }
    if (id==='sit' && !legacy) v.favours.push(i);
    if (legacy || id!=='thanks') p.standing=bounded(p.standing+(id==='rebuild'?2:1));
    remember(p,{[id]:1});
    if (id==='sit') p.events.sit=Math.min(visits(i),p.events.sit);
  }
  return true;
}
export function chapters(p,i) {
  return stories[i].filter(([trigger],k)=>trigger ? p.events[trigger] : k<(p.events.sit||0));
}
