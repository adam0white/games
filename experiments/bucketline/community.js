import { start, play, sites, firstWatch, works, crew, council, dispatch, RUIN } from './sim.js';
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
      damage:subset(p?.damage,['home','shed']) };
  });
  return { people, evenings:count(value?.evenings,EVENINGS), works:subset(value?.works,works),
    drill:value?.drill===true, helpers:subset(value?.helpers,sites) };
}

export function prepared(v,seed,dry=false) {
  const change=shift(v.people[firstWatch(seed)]);
  const ruin=dry ? v.people.findIndex(p=>p.damage.includes('home')) : -1;
  if (!change && !v.drill && !v.works.length && ruin<0) return;
  return {shift:change,works:v.works,drill:v.drill,ruin};
}

// Reconstruct actual dispatches, never all six hypothetical answers in the UI.
// Do this once at settlement so even v1 records need no extra move fields.
export function report(final) {
  let s=start(final), refused=0;
  const facts=sites.map(()=>({})), helpers=new Set();
  const add=(i,id)=>facts[i][id]=(facts[i][id]??0)+1;
  for (const move of final.moves) {
    const next=play(s,move);
    const replies=move.length ? council(s,move[0],move[3]) : [];
    const plan=dispatch(s,move,replies);
    for (const [k,i] of crew(move).entries()) {
      const action=plan.actions[k];
      if (replies[i].plan!==replies[i].action) refused++;
      if (action==='dry' || (action==='river' && !plan.trip)) continue;
      helpers.add(i);
      add(i,action==='home'?'barrel':action);
      if (plan.brought?.includes(i)) add(i,'spare');
    }
    for (const i of sites) {
      if (s.energy[i] && !next.energy[i]) add(i,'collapse');
      if (s.heat[i]!==RUIN && next.heat[i]===RUIN) {
        add(i,'home');
        if (i===s.goat && !next.rescued) add(i,'goat');
      }
    }
    if (s.due>=0) add(s.due,next.kept>s.kept?'kept':'broken');
    if (plan.due>=0 && next.heat[plan.due]===RUIN) add(plan.due,'broken');
    s=next;
  }
  for (const i of sites) if (s.heat[i]!==RUIN) add(i,'safe');
  return {facts,helpers:[...helpers],refused};
}

const priority=['broken','goat','home','kept','rescue','shed','collapse','barrel','spare','river','screen','pump','line','safe'];
function remember(p,events) {
  for (const [id,n] of Object.entries(events)) p.events[id]=(p.events[id]??0)+n;
  p.last=priority.find(id=>events[id]) || Object.keys(events)[0] || p.last;
}
export function returnHome(v,{facts,helpers}) {
  v.evenings=EVENINGS;
  v.drill=false;
  v.helpers=helpers;
  return facts.map((events,i)=>{
    const p=v.people[i], before=p.standing;
    remember(p,events);
    for (const id of ['home','shed']) if (events[id] && !p.damage.includes(id)) p.damage.push(id);
    const gain=(events.kept||0)+(events.rescue||0);
    const cost=2*((events.broken||0)+(events.home||0))+(events.goat||0)+(events.shed||0)+Number(!!events.collapse);
    p.standing=bounded(before+gain-cost);
    return p.standing-before;
  });
}

export function price(id) {
  return works.includes(id) ? EVENINGS : id==='thanks' ? 0 : 1;
}
export function allowed(v,id,i) {
  if (price(id)>v.evenings) return false;
  if (works.includes(id)) return !v.works.includes(id);
  if (id==='drill') return !v.drill;
  if (!sites.includes(i)) return false;
  const p=v.people[i];
  if (id==='thanks') return v.helpers.includes(i);
  if (id==='rebuild') return p.damage.length>0;
  return id==='sit' && (p.events.sit||0)<visits(i);
}
export function spend(v,id,i) {
  if (!allowed(v,id,i)) return false;
  v.evenings-=price(id);
  if (works.includes(id)) v.works.push(id);
  else if (id==='drill') v.drill=true;
  else {
    const p=v.people[i];
    if (id==='thanks') v.helpers=[];
    if (id==='rebuild') p.damage=[];
    p.standing=bounded(p.standing+(id==='rebuild'?2:1));
    remember(p,{[id]:1});
  }
  return true;
}
export function chapters(p,i) {
  return stories[i].filter(([trigger],k)=>trigger ? p.events[trigger] : k<(p.events.sit||0));
}
