// Rebuild a bounded personal history from three actual journeys. Future
// bids, promised fees and player details never become practice evidence.
import { considerWork, experienceTerms, newExperience, readExperience, rememberExperience } from '../hf/residents.js';
import { clamp } from './valley.js';
import { GOODS } from './progress.js';
import { HZ } from './mechanics.js';
import { booked } from './road-pauses.js';
import { workday, workTime, toMs } from './workdays.js';

const limit=3;
const actions=['walk','sell','deliver','grain','herb'];
const meal=1,storm=2,cold=4,bed=8;
const sky=w=>(w.weather==='storm'?storm:0)+(w.season==='winter'?cold:0);
const activity=a=>a.forage?a.forage.key:a.hire?'deliver':a.key?'sell':'walk';
export function rememberRoad(w,c,trip){
  const a=c.receipt,f=a.forage;
  const result=f?(a.units+f.ate)/GOODS[f.key].amount:a.key?a.units/(a.units+c.count):0;
  const flags=sky(w)+(c.meal||f?.ate?meal:0)+(a.lodging?bed:0);
  const row=[w.day,actions.indexOf(activity(a)),Math.round(result*6),booked(trip)-(w.tick-w.dayTime),w.dayTime,flags];
  c.roadDays=[...(c.roadDays??[]),row].slice(-limit);
}
export function validRoadMemory(w,c,full=false){
  const rows=c.roadDays;
  if(rows===undefined)return true;
  if(!Array.isArray(rows)||!rows.length||rows.length>Math.min(limit,c.trips)||!c.receipt)return false;
  const {departureStep}=workday(w);
  if(!rows.every((row,i)=>{
    if(!Array.isArray(row)||row.length!==6||!row.every(Number.isSafeInteger))return false;
    const [day,action,outcome,depart,end,flags]=row;
    const offset=Math.floor(depart/w.dayLength),start=depart-offset*w.dayLength;
    return offset<=0&&(full||!offset)&&day+offset>(rows[i-1]?.[0]??0)&&day<=w.day&&actions[action]!==undefined&&
      outcome>=0&&outcome<=6&&(action||outcome===0)&&
      start>=45*departureStep&&start<=82*departureStep&&depart%departureStep===0&&end>depart&&end%HZ===0&&
      end<w.dayLength&&(day!==w.day||end<=w.dayTime)&&flags>=0&&flags<16;
  }))return false;
  const [day,action,,depart,,flags]=rows.at(-1),r=c.receipt;
  const start=day+Math.floor(depart/w.dayLength);
  if(r.hire&&(r.hire.ordered??day)!==start||r.forage?.picked<start)return false;
  return day===r.day&&actions[action]===activity(r)&&!!(flags&bed)===!!r.lodging;
}
function conditions(flags,workload){
  return {kind:'conditions',conditions:{
    thermal:flags&cold?-.78:flags&storm?-.42:.1,protein:flags&meal?1:0,variety:flags&meal?1:0,
    sleepQuality:flags&bed?.94:flags&meal?.82:.63,workload,noise:flags&storm?.7:.1,danger:flags&storm?.6:.1,
    autonomy:1,companionship:1,
  }};
}
export function workshopLife(w,c){
  let life=newExperience(0);
  for(const [d,action,score,depart,end,flags] of c.roadDays??[]){
    const morning=(d-1)*w.dayLength,done=toMs(morning+end,w);
    life=rememberExperience(life,toMs(morning+depart,w),'road-'+d,conditions(flags&~bed,.85));
    if(action)life=rememberExperience(life,done,'done-'+d,{
      kind:'practice',action:actions[action],outcome:score/6,difficulty:.6,danger:flags&storm?.6:0
    });
    life=rememberExperience(life,done,'rest-'+d,conditions(flags,.1));
  }
  return rememberExperience(life,toMs((w.day-1)*w.dayLength,w),'morning-'+w.day,conditions(sky(w)+(c.meal?meal:0),.85));
}
export function roadEffort(life){
  const terms=experienceTerms(life,{actionId:'sell',effort:.65,focus:.38,risk:.35});
  return clamp(1-terms.skill-terms.caution-terms.load,.8,1.5);
}
export function willing(w,c,life,to,job,trip,effort,outside){
  const duration=Math.ceil(trip.end/HZ)*HZ-trip.depart;
  const window=workTime(w,c,trip.depart,duration,w.tick-w.dayTime+w.dayLength);
  const offer={
    requester:'kitchen-'+to,actionId:'deliver',place:to,effort:.72,focus:.52,risk:clamp(w.flood,0,1),
    benefit:job.fee/12,cost:Math.min(1,effort/12),outsideOption:clamp(outside/12,0,1),
    durationMs:toMs(duration,w),availableMs:window.availableMs,priority:window.priority,
  };
  return considerWork(readExperience(life,toMs(trip.depart,w)),offer).decision==='accept';
}
