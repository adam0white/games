// A cash-poor workshop knows the patches within a short walk of its stall.
// The plan is public. It gives no ownership until someone actually picks.
import { comparePlans, experienceTerms, newExperience, readExperience, rememberExperience } from '../hf/residents.js';
import { host, stateChanged } from '../hf/roles.js';
import { bookedDay, roadTick, stopped } from './road-pauses.js';
import { weatherFor } from './survey.js';
import { workTime } from './workdays.js';
import { blocked, clamp, depth, distance, geography, PLACES } from './valley.js';
import { HZ, players } from './mechanics.js';
import { GOODS } from './progress.js';
import { quote } from './economy.js';

const kinds=['grain','herb'],radius=35,outer=90,day=86400000;
// Even two units at the lowest possible asking price cost four crowns.
const workingPurse=4;
const portion=(c,key)=>Number(!c.meal&&key==='grain');
const local=(n,site,key,far=false)=>n&&n.key>=12&&n.kind===key&&kinds.includes(key)&&
  distance(n,PLACES[site])<=(far&&key==='grain'?outer:radius);
const foodTrip=(full,record,key)=>record?.forFood===undefined||full&&record.forFood===true&&key==='grain';
const ready=(w,n)=>(w.regrow[n.key]??0)<=w.tick&&!players(w).some(p=>p.work?.key===n.key);

// One regrowth clock for both players and workshops. Only players apply
// techniques, equipment and household bonuses to the yield.
export function regrowAt(w,key,tick=w.tick){
  return tick+Math.round((GOODS[key].days+(w.season==='winter'?1:0))*w.dayLength*.35);
}

export function fieldEdge(start,n){
  const d=distance(start,n);
  return {x:n.x+(start.x-n.x)/d,z:n.z+(start.z-n.z)/d};
}
export const reachable=(w,start,n)=>clearWalk(w,start,fieldEdge(start,n));
// Test a whole span at its midpoint. Close to a trunk or a corner,
// split the span before rejecting an otherwise clear path. A half-span
// adds at most its length to the required clearance in any direction.
function passable(w,x,z,dx,dz,margin){
  if(!blocked(w,x,z,.4+margin))return true;
  if(margin<=.003125||blocked(w,x,z,.4))return false;
  const u=dx/2,v=dz/2;
  return passable(w,x-u,z-v,u,v,margin/2)&&passable(w,x+u,z+v,u,v,margin/2);
}
export function clearWalk(w,start,point,maxDepth=.35){
  const steps=Math.max(1,Math.ceil(distance(start,point)/.4));
  if(!Number.isFinite(steps))return false;
  const dx=(point.x-start.x)/(2*steps),dz=(point.z-start.z)/(2*steps);
  for(let j=0;j<=steps;j++){
    const x=start.x+(point.x-start.x)*j/steps,z=start.z+(point.z-start.z)*j/steps;
    if(w.version>=10){
      // Test four 40 cm intervals together. Keep each water sample.
      if(j%4===0&&j<steps){
        const n=Math.min(4,steps-j);
        if(!passable(w,x+dx*n,z+dz*n,dx*n,dz*n,.2*n))return false;
      }
    }else if(blocked(w,x,z,.4))return false;
    if(depth(w,x,z)>maxDepth)return false;
  }
  return true;
}
// Keep a second reachable patch untouched. Other workshops' routes never
// count toward that reserve. Players may start work even during the stop.
// A single bend may pass a hedge or the corner of a workshop. Use a
// signed offset from the midpoint, then retrace the same short path.
const offsets=[2,-2,4,-4];
function corner(a,n,via){
  const d=distance(a,n);
  if(d<=1||!offsets.includes(via))return null;
  const k=via/d;
  const p={x:(a.x+n.x)/2+(a.z-n.z)*k,z:(a.z+n.z)/2+(n.x-a.x)*k};
  return distance(a,p)+distance(p,n)<=d+4?p:null;
}
function patches(w,c,start,key,bend=false,forFood=false){
  const home=PLACES[c.site];
  const nodes=geography(w.seed).near(home.x,home.z,forFood?outer:radius)
    .filter(n=>local(n,c.site,key,forFood)&&ready(w,n)&&!Object.values(w.residents).some(r=>r.field?.node===n.key)&&!w.carriers.some(a=>a.trip?.forage?.node===n.key))
    .sort((a,b)=>distance(start,a)-distance(start,b)||a.key-b.key);
  const found=[],other=[];
  for(const n of nodes){
    if(!local(n,c.site,key))continue;
    if(reachable(w,start,n))found.push(n);
    else if(bend)other.push(n);
    if(found.length===2)return found;
  }
  if(!bend)return found;
  // Keep the easy patch for the next person if there is one.
  const bent=[];
  for(const n of other){
    for(const via of offsets){
      const turn=corner(start,n,via);
      if(!turn||!clearWalk(w,start,turn)||!reachable(w,turn,n))continue;
      bent.push({...n,via});
      break;
    }
    if(bent.length+found.length===2)break;
  }
  const near=[...bent,...found];
  if(!forFood||near.length>=2)return near;
  // A longer walk may cross another field. Do not use it as an excuse
  // to pick the last stand near the village. Keep that one beside the road.
  const far=[];
  for(const n of nodes){
    if(local(n,c.site,key)||distance(start,n)>outer||!reachable(w,start,n))continue;
    far.push(n);
    if(far.length+near.length===2)break;
  }
  return [...far,...near];
}

// Keep the last trip as evidence. Rebuild the traveller's own HF estimate
// from its receipt, without changing a resident's memory or the world clock.
function outlook(w,c,key,duration,life){
  if(c.roadDays&&life){
    const state=readExperience(life,life.at+duration);
    const terms=experienceTerms(state,{actionId:key,effort:.85,focus:.5,risk:.6});
    return clamp(.78+terms.skill*5+terms.caution+terms.load,.35,.95);
  }
  const r=c.receipt,f=r?.forage,storm=w.weather==='storm';
  const before=f?(w.day-r.day)*day:0;
  let state=newExperience(0);
  if(f)state=rememberExperience(state,0,'last-trip',{
    kind:'practice',action:f.key,outcome:(r.units+f.ate)/GOODS[f.key].amount,difficulty:.6,danger:0
  });
  state=rememberExperience(state,before,'forecast',{kind:'conditions',conditions:{
    thermal:w.season==='winter'?-.78:storm?-.42:.1,protein:c.meal?1:0,variety:c.meal?1:0,
    sleepQuality:1,workload:.85,noise:storm?.7:.1,danger:clamp(w.flood,0,1),autonomy:1,companionship:1
  }});
  const terms=experienceTerms(readExperience(state,before+duration),{actionId:key,effort:.85,focus:.5,risk:.6});
  return clamp(.78+terms.skill*5+terms.caution+terms.load,.35,.95);
}

export function fieldTimes(times){
  const leg=Math.ceil((times.end-times.depart)/(2*HZ))*HZ;
  const at=times.depart+leg,finish=at+2*HZ;
  return {at,finish,end:finish+leg};
}

// Compare a paid delivery or an existing trade offer with picking and
// selling locally. No distant bids enter the fieldwork estimate. Costs
// express the difference from the best possible payout in crowns.
export function fieldTrip(w,c,start,proposal,timetable,stallLimit,life,all=false,{bend=false,forFood=false}={}){
  const m=w.market[c.site],offers=[];
  const ms=ticks=>Math.round(ticks*day/w.dayLength);
  for(const key of kinds){
    const eat=portion(c,key),units=GOODS[key].amount-eat;
    if(m[key]+units>stallLimit)continue;
    let bid=0;
    for(let j=0;j<units;j++)bid+=quote(w,null,c.site,key,j).sell;
    if(m.coin<bid)continue;
    const barley=forFood&&key==='grain'&&!c.meal;
    const [n,spare]=patches(w,c,start,key,bend||barley,barley);
    if(!spare)continue;
    const turn=n.via&&corner(start,n,n.via),a=turn||start;
    const first=distance(start,a),point=fieldEdge(a,n),d=first+distance(a,point),meters=2*d;
    const times=timetable(w,c,meters,true),{at,finish,end}=fieldTimes(times);
    if(c.holds&&workTime(w,c,times.depart,end-times.depart,(w.day)*w.dayLength).next!==times.depart)continue;
    const trip={to:c.site,meters,points:[{...start,at:0},{...point,at:d},{...start,at:meters}],
      depart:times.depart,end,forage:{node:n.key,key,at,finish}};
    if(barley)trip.forage.forFood=true;
    if(turn){
      trip.points.splice(1,0,{...turn,at:first});
      trip.points.splice(3,0,{...turn,at:meters-first});
      trip.forage.via=n.via;
    }
    // Value breakfast separately. Eating it can never earn a crown.
    offers.push({key,trip,value:bid+2*eat,chance:all?undefined:outlook(w,c,key,ms(end-trip.depart),life)});
  }
  if(all)return offers;
  if(!offers.length)return null;
  const job=proposal?.best,wage=job?.fee??job?.gain??0;
  const reward=Math.max(wage,...offers.map(q=>q.value)),steps=[];
  if(job){
    const {depart,end}=timetable(w,c,proposal.line.meters),chance=job.fee?1:.8;
    // Hired carriers receive their money on loading. A private seller waits.
    steps.push({id:'road',requires:[],grants:['income'],durationMs:job.fee?1:ms(end-depart),
      chance,cost:chance*(reward-wage)});
  }
  for(const {key,trip,value,chance} of offers){
    steps.push({id:key,requires:[],grants:[key],durationMs:ms(trip.forage.finish-trip.depart),chance,cost:.25},
      {id:'sell-'+key,requires:[key],grants:['income'],durationMs:ms(trip.end-trip.forage.finish),
        chance:.9,cost:.9*(reward-value)});
  }
  const route=comparePlans({now:0,goal:'income',facts:[],steps,reward,costPerHour:.12,outsideOption:job?0:1,maxSteps:2});
  return offers.find(q=>q.key===route.selected?.steps[0].id)?.trip??null;
}

export function pickField(w,c){
  const t=c.trip,f=t.forage;
  if(!f||w.tick<f.finish||f.found!==undefined)return;
  const n=geography(w.seed).nodes[f.node],start=t.points[0];
  stateChanged(w);
  f.ate=0;f.found=0;
  if(!ready(w,n)){f.reason='taken';return;}
  const turn=f.via&&t.points[1];
  if(turn&&!clearWalk(w,start,turn)||!reachable(w,turn||start,n)){f.reason='blocked';return;}
  const distant=f.forFood&&!local(n,c.site,f.key);
  if(!patches(w,c,start,f.key,!!turn||!!f.forFood,distant).length){f.reason='last';return;}
  if(host(w)?.gathering?.(c.trade)===false){f.reason='missed';return;}
  w.regrow[n.key]=regrowAt(w,n.kind);
  f.found=GOODS[n.kind].amount;f.ate=portion(c,n.kind);
  c.from=c.site;c.key=n.kind;c.count=f.found-f.ate;
  c.gathered={day:w.day,node:n.key,...(f.forFood?{forFood:true}:{})};
}

export function fieldSchedule(w,t){
  const f=t?.forage;
  if(!f)return null;
  const {x,z}=t.points[t.points.length>>1];
  const state=stopped(t,w.tick)?'paused':w.tick<t.depart?'waiting':w.tick<f.at?'out':w.tick<f.finish?'gathering':f.found?'return':'missed';
  return {node:f.node,key:f.key,point:{x,z},state,at:f.at,finish:f.finish,reason:f.reason};
}

export function canForage(w,c){
  return w.day>1&&!c.count&&c.coin<workingPurse;
}
const nodeAt=(w,key)=>Number.isSafeInteger(key)&&geography(w.seed).nodes[key];
function validPick(w,c,f,site,today,full){
  return !!f&&foodTrip(full,f,f.key)&&(!f.forFood||!f.found||f.ate===1)&&
    local(nodeAt(w,f.node),site,f.key,f.forFood)&&
    (f.found===0?f.ate===0&&(['taken','blocked','last'].includes(f.reason)||full&&f.reason==='missed'):
      f.reason===undefined&&f.found===GOODS[f.key].amount&&
      (today?f.ate===portion(c,f.key):f.ate===0||f.ate===1&&f.key==='grain'));
}
export function validFieldLot(w,c,full=false){
  const r=c.receipt,g=c.gathered;
  if(g!==undefined){
    if(!g||!Number.isSafeInteger(g.day)||g.day<2||g.day>w.day||!c.count||c.cost||
      !foodTrip(full,g,c.key)||!local(nodeAt(w,g.node),c.from,c.key,g.forFood)||c.count>GOODS[c.key].amount||c.trip?.hire)return false;
    if(!c.trip?.forage&&(!c.missed||!r||r.day<g.day||r.day===g.day&&g.node!==r.forage?.node))return false;
  }else if(c.count&&!c.cost)return false;
  if(r?.forage===undefined)return true;
  const f=r.forage,left=f?.found-f?.ate-r.units;
  if(r.hire||!validPick(w,c,f,r.site,r.day===w.day,full)||r.day<2||!c.trips||r.site!==c.site||
    r.key!==(f.found?f.key:null)||left<0||r.earned<r.units||r.earned>r.units*GOODS[f.key].price*3)return false;
  const picked=f.picked??r.day;
  if(f.picked!==undefined&&(!full||!f.found||!Number.isSafeInteger(picked)||picked<2||picked>=r.day))return false;
  if(g?.day===picked&&(g.node!==f.node||g.forFood!==f.forFood||c.count>left||c.from!==r.site))return false;
  return r.day!==w.day||!c.trip&&(!c.count||g?.day===picked);
}

export function validFieldRoute(w,c,times,claimed,full=false){
  const t=c.trip,f=t.forage,n=nodeAt(w,f?.node);
  const {at,finish,end}=fieldTimes(times);
  // Keep the actual asking price at booking. Another sale or delivery
  // can change the cheapest meal while this workshop is on the path.
  const ask=f?.mealAsk;
  const eligible=ask===undefined?c.coin<workingPurse||f?.forFood:full&&c.coin>=workingPurse&&!c.meal&&ask&&
    ['grain','fish','bread','meal'].includes(ask.key)&&Number.isSafeInteger(ask.price)&&
    ask.price>c.coin&&ask.price<=GOODS[ask.key].price*3;
  if(!f||!foodTrip(full,f,f.key)||f.forFood&&c.meal||!local(n,c.site,f.key,f.forFood)||bookedDay(t,w)<2||!eligible||c.missed||c.receipt?.day===w.day||
    t.hire||t.to!==c.site||f.at!==at||f.finish!==finish||t.end!==end||claimed.has(n.key))return false;
  const first=t.points[0],turn=f.via!==undefined&&corner(first,n,f.via);
  if(f.forFood&&distance(first,n)>outer)return false;
  if(f.via!==undefined&&(!full||!local(n,c.site,f.key)||!turn||t.points.length!==5||distance(turn,t.points[1])>1e-8||
    distance(turn,t.points[3])>1e-8))return false;
  if(t.points.length!==(turn?5:3)||distance(first,t.points.at(-1))>1e-8||
    distance(t.points[turn?2:1],fieldEdge(turn||first,n))>1e-8)return false;
  claimed.add(n.key);
  const now=roadTick(t,w.tick);
  if(now<finish||now===finish&&stopped(t,w.tick)&&f.found===undefined)
    return f.found===undefined&&f.ate===undefined&&f.reason===undefined&&f.pickedAt===undefined&&!c.count;
  const picked=f.pickedAt??finish,day=1+Math.floor(picked/w.dayLength);
  if(f.pickedAt!==undefined&&(!f.found||!t.delay||!Number.isSafeInteger(picked)||picked%HZ||
    picked>=finish||picked<finish-t.delay||picked>w.tick))return false;
  const regrow=regrowAt(day===w.day?w:{dayLength:w.dayLength,season:weatherFor(w,day).season},n.kind,picked);
  const expired=regrow<=w.tick&&(f.pickedAt!==undefined||t.stoppedAt!==undefined);
  if(!validPick(w,c,f,c.site,true,full)||c.count!==f.found-f.ate)return false;
  return !f.found||c.from===c.site&&c.key===f.key&&c.gathered?.day===day&&
    c.gathered.node===n.key&&c.gathered.forFood===f.forFood&&(w.regrow[n.key]===regrow||expired);
}
