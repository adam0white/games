// A caller can see a neighbour, market stock and a history of dealings.
// Neither the planner nor the approach code sees the neighbour's inventory.
// Never interrupt the player's controls or conversation. An unanswered visit
// ends with the resident walking home. Refusal carries no debt.
import { host } from '../hf/roles.js';
import { fieldSpot } from './village-fields.js';
import { currentRules } from './rules.js';
import { workTime } from './workdays.js';
import { comparePlans, readExperience, experienceTerms } from '../hf/residents.js';
import { HZ, event, players, hour, busy } from './mechanics.js';
import { GOODS } from './progress.js';
import { WORKERS, distance, bearing, siteAt, blocked, depth, clamp, roll } from './valley.js';

const hourMs=3600000;
const here=new Map(WORKERS.map(q=>[q.id,q]));
const lines={
  mara:'The horses have eaten. The men at the second cart have not.',
  ivo:'I pulled a rotten board out of the landing this morning. The next one came with it.',
  nell:'The mill gives us flour and too many coughs. The last bundle went to the night shift.',
  tam:'I promised my apprentice a hot dinner if he stayed for the second pour.',
  sefa:'A letter came from the watch. All it said was ‘same bread as last week, please’.',
  varric:'The hinges on the lower gate have split again. My seal will not hold it shut.',
  oda:'A shearer came in with a nick across her thumb. She says she can carry on.',
  ren:'There’s a draught across the end bed. I’ve put my own coat over the child.',
};

function workstation(w,id){
  const start=here.get(id);
  if(!start)return null;
  const field=w.residents[id].field;
  if(field&&w.tick<field.end)return fieldSpot(w,start,field);
  const cycle=w.dayTime/w.dayLength*2*Math.PI+roll(w.seed,id)*4;
  if(id==='oda'&&currentRules(w))return {...start,x:start.x+.1*Math.sin(cycle),z:start.z+.074*Math.cos(2*cycle),yaw:-2.1};
  const m=w.residents[id].task==='rest'?.1:id==='mara'?.28:1.2;
  return {...start,x:start.x+Math.sin(cycle)*m,z:start.z+Math.cos(cycle*2)*m*.74};
}
export function visitSpot(w,id){
  const home=workstation(w,id),v=w.visits?.[id];
  if(!v)return home;
  const arrived=w.tick>=v.at,returning=w.tick>=v.leave;
  const a=returning?v:v.start,b=returning?home:v;
  const progress=returning?(w.tick-v.leave)/v.duration:(w.tick-v.at+v.duration)/v.duration;
  const t=clamp(progress,0,1);
  return {...home,x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,
    speed:(arrived&&!returning)||t>=1?0:distance(a,b)*HZ/v.duration,
    yaw:bearing(a,b),calling:arrived&&!returning};
}
export function resolveVisit(w,id){
  const v=w.visits[id];
  if(v)v.leave=Math.min(v.leave,Math.max(v.at,w.tick));
}
export function appeal(w,p,id){
  const v=w.visits?.[id];
  if(!v||p.id!==v.to||w.tick<v.at||w.tick>=v.leave||distance(p,v)>5.2)return null;
  const stock=w.market[here.get(id).site][v.need];
  return {line:lines[id],key:v.need,need:GOODS[v.need].name,stock,at:v.at,seconds:Math.ceil((v.leave-w.tick)/HZ)};
}

// Compare a short conversation, a trip to another market if one can spare
// stock, and leaving work until tomorrow. The chance is an authored estimate
// of a favourable answer. The other party remains free to decide.
export function planVisit(w,id,p){
  const r=w.residents[id],place=here.get(id).site;
  const held=w.market[place][r.need];
  const at=Math.floor((w.day-1+w.dayTime/w.dayLength)*24*hourMs);
  const state=readExperience(r.life,at);
  const bond=state.encounters.find(x=>x.other===p.id);
  if((bond?.pressure||0)>.38||state.strain>.78)return null;
  const terms=experienceTerms(state,{actionId:'seek',target:p.id,effort:.18,focus:.21,risk:w.flood});
  const welcome=clamp(.62+terms.rapport+terms.caution+(bond?.goodwill||0)*.21,.06,.97);
  const supply=Object.values(w.market).some(m=>m[r.need]>5);
  const plan=comparePlans({
    now:0,facts:supply?['store']:[],goal:'provisions',
    reward:1.07-held*.138,costPerHour:.15,
    outsideOption:.105+state.sleepLoss*.25,
    steps:[
      {id:'ask',requires:[],grants:['provisions'],durationMs:hourMs/6,chance:welcome,cost:.045+state.strain*.1},
      {id:'collect',requires:['store'],grants:['provisions'],durationMs:hourMs*2,
        chance:w.built.bridge?.98:.69,cost:.12+w.flood*.1},
    ],
  });
  return plan.selected?.steps[0]?.id||'wait';
}
function approachable(w,p,person){
  return p.online&&p.health>0&&!p.mounted&&!p.swimming&&!p.block&&!busy(w,p)&&p.speed<5.1&&
    !p.duel&&!p.pact&&p.story.opening&&!p.helped.includes(person.id)&&!p.solicited.includes(person.id)&&
    !w.residents[person.id].grants.includes(p.id)&&w.tick-p.hitAt>5*HZ&&
    distance(p,person)<15&&siteAt(p)===person.site;
}
function walk(w,home,p){
  const d=distance(p,home),f=clamp(1-2.18/Math.max(d,.1),0,1);
  const x=home.x+(p.x-home.x)*f,z=home.z+(p.z-home.z)*f;
  const n=Math.ceil(f*d/.31);
  for(let i=0;i<=n;i++){
    const u=i/Math.max(1,n),a=home.x+(x-home.x)*u,b=home.z+(z-home.z)*u;
    if(blocked(w,a,b,.34)||depth(w,a,b)>.5)return null;
  }
  return {x,z,duration:Math.max(1,Math.ceil(d*f/1.94*HZ))};
}
// A resident can propose a visit without reading any player's backpack.
// Recheck the approach, route and calendar when accepting a real offer.
export function visitOffer(w,id,to,accept){
  const person=here.get(id),r=w.residents[id],home=workstation(w,id);
  if(w.trial||w.visits[id]||!person||hour(w)<8||hour(w)>=18||w.market[person.site][r.need]>=4)return null;
  const candidates=players(w).filter(p=>(!to||p.id===to)&&approachable(w,p,person)).sort((a,b)=>
    distance(a,home)-distance(b,home)||roll(w.seed,w.day,id,a.id)-roll(w.seed,w.day,id,b.id));
  for(const p of candidates){
    if(accept&&!accept(p))continue;
    const path=walk(w,home,p);
    if(!path)continue;
    const at=w.tick+path.duration;
    const span=2*path.duration+HZ*24;
    if(workTime(w,r,w.tick,span,w.day*w.dayLength,true).next!==w.tick)continue;
    return {...path,start:{x:home.x,z:home.z},to:p.id,need:r.need,at,leave:at+HZ*24};
  }
  return null;
}

export function startVisit(w,id,offer){
  const p=w.players[offer.to];
  w.visits[id]=offer;
  p.solicited.push(id);
  event(w,'talk',p,'',p.id);
}

export function stepVisits(w){
  for(const [id,v] of Object.entries(w.visits)){
    if(w.tick>=v.leave+v.duration){delete w.visits[id];continue;}
    if(w.tick>=v.leave)continue;
    const p=w.players[v.to],site=here.get(id).site;
    if(w.trial||!p.online||p.health<=0||p.duel||p.pact||distance(p,v)>6||w.market[site][v.need]>=4){
      resolveVisit(w,id);continue;
    }
  }
  if(host(w)?.visits||w.trial||w.tick%(HZ*3)||hour(w)<8||hour(w)>=18)return;
  for(const person of WORKERS){
    const {site,id}=person,r=w.residents[id];
    if(w.postTraffic?.[id]?.point||w.visits[id]||r.finish||r.restUntil||r.field?.end>w.tick||r.task==='rest'||w.market[site][r.need]>=4)continue;
    const v=visitOffer(w,id,null,p=>planVisit(w,id,p)==='ask');
    if(v)startVisit(w,id,v);
  }
}
export function validVisits(w){
  const record=o=>o&&typeof o==='object'&&!Array.isArray(o);
  if(!record(w.visits))return false;
  for(const p of Object.values(w.players)){
    if(!Array.isArray(p.solicited)||!p.solicited.every(k=>here.has(k))||new Set(p.solicited).size!==p.solicited.length)return false;
  }
  for(const [id,v] of Object.entries(w.visits)){
    const start=here.get(id);
    if(!start||!record(v)||!record(v.start)||typeof v.to!=='string'||!Object.hasOwn(w.players,v.to)||
       !w.players[v.to].solicited.includes(id)||v.need!==w.residents[id].need||
       ![v.x,v.z,v.start.x,v.start.z].every(Number.isFinite)||distance(v.start,start)>1.6||distance(v,start)>15||
       ![v.at,v.duration,v.leave].every(Number.isSafeInteger)||v.duration<1||v.duration>10*HZ||
       v.at-v.duration>w.tick||v.at-v.duration<w.tick-w.dayTime||v.leave<v.at||v.leave>v.at+HZ*24||w.tick>=v.leave+v.duration)return false;
  }
  return true;
}
