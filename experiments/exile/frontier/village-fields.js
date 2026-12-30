// Only an unserved kitchen with no food and no paid relief can start a
// walk. A post keeps its ordinary dawn output. This work happens later.
import { comparePlans, experienceTerms, readExperience } from '../hf/residents.js';
import { BUILDINGS, WORKERS, PATHS, clamp, distance, bearing, geography } from './valley.js';
import { GOODS } from './progress.js';
import { HZ, players } from './mechanics.js';
import { mealRequests } from './relief-trade.js';
import { clearWalk, reachable, regrowAt, fieldEdge } from './fieldwork.js';
import { clockAt, workday, pulse, nextPulse, toMs, workTime } from './workdays.js';

const kind='grain',radius=110,units=GOODS[kind].amount;
const known=(worker,n)=>n?.kind===kind&&n.key>=12&&distance(worker,n)>1&&distance(worker,n)<=radius;
const free=(w,n)=>!(w.regrow[n.key]>w.tick)&&!players(w).some(p=>p.work?.key===n.key)&&
  !w.carriers.some(a=>a.trip?.forage?.node===n.key);
const claimed=(w,n)=>WORKERS.some(a=>w.residents[a.id].field?.node===n.key);

// The clinic sits between Ren and the eastern fields. Test both sides
// of the actual footprint and save the turn so the walk survives a reload.
const corners=[1,-1].map(side=>{
  const b=BUILDINGS.find(x=>x.build==='clinic'),c=Math.cos(b.angle),s=Math.sin(b.angle);
  const x=side*(b.width/2+.8),z=side*(b.depth/2+.8);
  return {x:b.x+x*c+z*s,z:b.z-x*s+z*c};
});
const around=(w,person)=>person.id==='ren'&&w.built.clinic;
const length=(worker,n,via)=>via===undefined?distance(worker,n):
  distance(worker,corners[via])+distance(corners[via],n);
function walk(w,person,n,via){
  if(via===undefined)return reachable(w,person,n);
  const turn=corners[via];
  return length(person,n,via)<=radius&&clearWalk(w,person,turn)&&reachable(w,turn,n);
}

// Both hosts use the same footpaths. Whether the patch still has grain
// is a separate observation when the resident reaches it.
export function fieldApproach(w,worker,node){
  if(walk(w,worker,node))return {node};
  if(around(w,worker)){
    const via=corners.findIndex((_,i)=>walk(w,worker,node,i));
    if(via>=0)return {node,via};
  }
}
export const fieldTurn=via=>via===undefined?undefined:{...corners[via]};

// If the only straight path must be kept for someone else, try a bend
// on the way out of town. Keep both legs inside the walking budget.
const roads=[...new Set(PATHS.flat())];
const nearby=new Map(WORKERS.map(s=>[s.id,roads.filter(q=>distance(s,q)<=24)]));
export function fieldBend(w,worker,n){
  if(!known(worker,n))return;
  let best=Math.min(radius,distance(worker,n)+12),turn;
  for(const point of nearby.get(worker.id)??[]){
    const last=distance(point,n),meters=distance(worker,point)+last;
    if(last<=1||meters>best||!clearWalk(w,worker,point)||!reachable(w,point,n))continue;
    best=meters;turn={x:point.x,z:point.z};
  }
  return turn;
}

// Never assign the same patch to two workers. Leave a second reachable
// stand, even if an earlier player harvest changed the plan on the road.
function patches(w,worker,needed){
  const local=geography(w.seed).near(worker.x,worker.z,radius)
    .filter(n=>known(worker,n)&&free(w,n)&&!claimed(w,n))
    .sort((a,b)=>distance(worker,a)-distance(worker,b)||a.key-b.key);
  const found=[];
  for(const n of local){
    const path=fieldApproach(w,worker,n);
    if(path)found.push(path);
    if(found.length===needed)break;
  }
  return found;
}
function times(worker,node,depart,via){
  const leg=nextPulse((length(worker,node,via)-1)*HZ/2);
  const at=depart+leg,finish=at+2*HZ;
  return {depart,at,finish,end:finish+leg};
}
export function openFields(w){
  if(w.day===1||w.dayTime!==0)return;
  const missing=mealRequests(w);
  if(!missing.length)return;
  const {hourTicks,shift}=workday(w);
  for(let i=0;i<WORKERS.length;i++){
    const person=WORKERS[(i+w.day-1)%WORKERS.length],r=w.residents[person.id];
    if(!missing.includes(person.site)||r.field||r.finish||r.restUntil||w.visits[person.id]||
      w.trial?.crew.includes(person.id))continue;
    const [first,spare]=patches(w,person,2);
    if(!spare)continue;
    const {node,via}=first;
    // Complete an ordinary shift or the morning round before leaving.
    const earliest=w.tick+(r.contribution?shift:hourTicks),until=w.tick+14*hourTicks;
    const span=times(person,node,0,via).end;
    const next=workTime(w,r,earliest,span,until,true).next;
    if(next===null)continue;
    const depart=nextPulse(next);
    if(depart+span>until||workTime(w,r,depart,span,until,true).next!==depart)continue;
    const state=readExperience(r.life,toMs(w.tick,w));
    const terms=experienceTerms(state,{actionId:'glean',effort:.76,focus:.4,risk:w.flood});
    const plan=comparePlans({
      now:state.at,goal:'meal',facts:[],reward:1.25,costPerHour:.064,
      outsideOption:.15+state.sleepLoss*.4,
      steps:[{id:'glean',requires:[],grants:['meal'],durationMs:toMs(span,w),
        chance:clamp(.93+terms.skill+terms.caution,.2,.98),cost:.09-terms.load+state.strain*.22}]
    });
    if(plan.selected){
      r.field={node:node.key,...times(person,node,depart,via)};
      if(via!==undefined)r.field.via=via;
    }
  }
}

function denied(w,person,node,via){
  if(!free(w,node))return 'taken';
  if(!walk(w,person,node,via))return 'blocked';
  if(!patches(w,person,1).length)return 'last';
}
export function advanceField(w,person,r){
  const f=r.field;
  if(w.tick===f.depart&&!mealRequests(w).includes(person.site)){
    delete r.field;
    return false;
  }
  if(w.tick===f.finish&&f.found===undefined){
    const reason=denied(w,person,geography(w.seed).nodes[f.node],f.via);
    if(reason){f.reason=reason;f.found=0;}
    else{
      w.regrow[f.node]=regrowAt(w,kind);
      f.found=units;
    }
  }
  if(w.tick!==f.end||f.stored!==undefined)return false;
  // The worker ate one in the field. No part of this harvest earns a
  // sale or changes the household payment for breakfast earlier today.
  f.stored=f.found?f.found-1:0;
  w.market[person.site].grain+=f.stored;
  r.harvest={day:w.day,node:f.node,stored:f.stored};
  if(f.reason)r.harvest.reason=f.reason;
  delete r.field;
  return true;
}

// The renderer samples the same departure, pickup and arrival clocks.
export function fieldSpot(w,person,f){
  const turn=corners[f.via],target=fieldEdge(turn||person,geography(w.seed).nodes[f.node]);
  const home=w.tick>=f.finish,gathering=w.tick>=f.at&&!home;
  let a=home?target:person,b=home?person:target;
  const leg=f.at-f.depart;
  let u=clamp((w.tick-(home?f.finish:f.depart))/leg,0,1);
  const meters=turn?distance(a,turn)+distance(turn,b):distance(a,b);
  if(turn){
    const at=distance(a,turn)/meters;
    if(u<at){b=turn;u/=at;}
    else {a=turn;u=(u-at)/(1-at);}
  }
  return {...person,x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,yaw:bearing(a,b),gathering,
    phase:gathering?(w.tick-f.at)/(f.finish-f.at):undefined,
    speed:gathering||w.tick<f.depart?0:meters*HZ/leg,
    freight:home&&f.found?kind:undefined};
}
export function fieldWords(w,r){
  const f=r.field,h=r.harvest;
  if(f&&w.tick<f.depart)return 'There was no breakfast. I’ll go for barley at '+clockAt(w,f.depart)+'.';
  if(f)return f.found?'I’ve two measures of barley for the kitchen.':'I’m out looking for barley.';
  if(h?.day!==w.day)return '';
  if(h.stored)return 'I ate one measure in the field and brought '+h.stored+' barley back for the kitchen.';
  return h.reason==='last'?'I left the last stand for the next traveller.':
    h.reason==='taken'?'Another pair of hands got to the barley first.':'I couldn’t reach the barley.';
}

export function validFields(w){
  const {hourTicks}=workday(w);
  const taken=new Set(w.carriers.map(c=>c.trip?.forage?.node));
  for(const worker of WORKERS){
    const r=w.residents[worker.id],f=r.field,h=r.harvest;
    if(h!==undefined){
      if(!h||!Number.isSafeInteger(h.day)||h.day<2||![w.day,w.day-1].includes(h.day)||
        !Number.isSafeInteger(h.node)||!known(worker,geography(w.seed).nodes[h.node])||
        (h.stored===0?!['taken','blocked','last'].includes(h.reason):h.stored!==units-1||h.reason!==undefined)||
        h.day===w.day&&(f||w.consumption[worker.site]?.food!==null))return false;
    }
    if(f===undefined)continue;
    const n=Number.isSafeInteger(f?.node)&&geography(w.seed).nodes[f.node];
    const dawn=w.tick-w.dayTime;
    if(!known(worker,n)||taken.has(f.node)||w.day<2||w.consumption[worker.site]?.food!==null||
      !Number.isSafeInteger(f.depart)||f.depart%pulse||f.depart<dawn+hourTicks||f.end>dawn+14*hourTicks||
      f.via!==undefined&&(!around(w,worker)||![0,1].includes(f.via)||length(worker,n,f.via)>radius)||
      Object.entries(times(worker,n,f.depart,f.via)).some(([k,v])=>f[k]!==v)||
      w.tick>=f.end||f.stored!==undefined||r.finish||r.restUntil||w.visits[worker.id]||
      w.carriers.some(c=>c.trip?.hire&&c.trip.to===worker.site||
        c.receipt?.hire&&c.receipt.day===w.day&&c.receipt.site===worker.site))return false;
    taken.add(f.node);
    if(w.tick<f.finish){
      if(f.found!==undefined||f.reason!==undefined)return false;
    }else if(f.found===0){
      if(!['taken','last','blocked'].includes(f.reason))return false;
    }else if(f.found!==units||f.reason!==undefined||w.tick<regrowAt(w,kind,f.finish)&&w.regrow[n.key]!==regrowAt(w,kind,f.finish))return false;
  }
  return true;
}
