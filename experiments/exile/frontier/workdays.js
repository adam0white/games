// Coordinates and saves use valley ticks. HF reads exact milliseconds.
// Personal plans are private. The public gets the next time to try.
import { host } from '../hf/roles.js';
import { workWindow } from '../hf/residents.js';
import { seeded } from '../../kit/seed.js';
import { clockAt, DAY_LENGTH, HZ } from './mechanics.js';
import { clamp, roll } from './valley.js';
export { clockAt } from './mechanics.js';

// Opening times and commitments use local hours. Travel and observation
// pulses still use real seconds. The same process can host both clocks.
function calendar(dayLength){
  const hourTicks=dayLength/24;
  return Object.freeze({dayLength,hourTicks,handover:Math.ceil(hourTicks/4),shift:3*hourTicks,
    tickMs:86400000/dayLength,departureStep:HZ*dayLength/DAY_LENGTH});
}
const ordinary=calendar(DAY_LENGTH),extended=calendar(2*DAY_LENGTH);
export const workday=w=>w?.dayLength===extended.dayLength?extended:ordinary;
export const {hourTicks,handover,shift}=ordinary;
export const toMs=(ticks,w)=>ticks*workday(w).tickMs;
export const pulse=HZ/2;
export const nextPulse=tick=>Math.ceil(tick/pulse)*pulse;
export function departureTick(w,c){
  // Keep each workshop's opening routine and its variation in local time.
  // The original 45–82 seconds are 90–164 seconds on a ten-minute day.
  // Drawing by day avoids the abrupt change when a date gains a digit.
  const varied=w.version>=10&&w.day>2;
  let seconds=45+Math.floor(38*roll(w.seed,c.trade,'dawn',varied?2:w.day));
  if(varied){
    const draw=seeded(w.seed+'|'+c.trade+'|dawn|'+w.day);
    seconds=clamp(seconds+Math.round(4*(draw()-draw())),45,82);
  }
  return (w.day-1)*w.dayLength+workday(w).departureStep*seconds;
}
// Full workshops decide after dawn. A posted departure is a deadline,
// never a promise that this particular person will choose to walk.
export function openDeparture(w,c){
  if(c.trip||c.receipt?.day===w.day||!w.postTraffic&&!host(w)?.workshops)return 0;
  const at=departureTick(w,c);
  return w.tick<at?at:0;
}
// A lesson ends at the door. The stall may need to wait for the handover.
export const doorstep=trip=>Math.ceil(trip.end/HZ)*HZ;
export const arrivalTick=trip=>trip.stoppedAt===undefined?trip.late??doorstep(trip):Infinity;
export const arrivalTime=(w,t)=>t.stoppedAt===undefined?roadTime(w,arrivalTick(t)):undefined;
export function roadTime(w,tick){
  const day=1+Math.floor(tick/w.dayLength);
  return (day>w.day?'Day '+day+' · ':'')+clockAt(w,tick);
}
const priorities=['care','commitment','rest'];
const maxHolds=6;
const free=(a,b,c,d)=>b<=c||d<=a;
const interval=(w,from,until,priority)=>Number.isSafeInteger(from)&&Number.isSafeInteger(until)&&
  from>=0&&until>from&&until<=w.tick+2*w.dayLength&&priorities.includes(priority);
function fits(w,p,id,from,until){
  const v=w.visits[id];
  if(p.finish&&!free(from,until,p.finish-workday(w).shift,p.finish))return false;
  if(v&&!free(from,until,v.at-v.duration,v.leave+v.duration))return false;
  if(w.trial?.crew?.includes(id)&&!free(from,until,w.trial.start,w.trial.until))return false;
  if(p.trip&&!free(from,until,p.trip.resume??p.trip.depart,p.trip.late??doorstep(p.trip)))return false;
  if(p.field&&!free(from,until,p.field.depart,p.field.end))return false;
  return true;
}
export function validCalendar(w,p,id){
  const holds=p.holds;
  return holds===undefined||Array.isArray(holds)&&holds.length>0&&holds.length<=maxHolds&&holds.every((q,i)=>
    Array.isArray(q)&&q.length===3&&interval(w,...q)&&(!i||holds[i-1][1]<=q[0])&&fits(w,p,id,q[0],q[1]));
}
export function clearPast(w,p){
  if(!p.holds)return;
  p.holds=p.holds.filter(([,until])=>until>w.tick);
  if(!p.holds.length)delete p.holds;
}

// No player command books another person's time. Book at most two days
// ahead. Refusal leaves even the order and contents of earlier plans alone.
export function protectTime(w,id,{from,until,priority='commitment'}={}){
  if(typeof id!=='string'||from<w.tick||!interval(w,from,until,priority))return false;
  const p=Object.hasOwn(w.residents,id)?w.residents[id]:w.carriers.find(c=>'carrier-'+c.trade===id);
  if(!p||!fits(w,p,id,from,until)||host(w)?.busy?.(id,from,until))return false;
  const holds=(p.holds??[]).filter(([,end])=>end>w.tick);
  if(holds.length>=maxHolds||holds.some(([a,b])=>!free(from,until,a,b)))return false;
  holds.push([from,until,priority]);
  p.holds=holds.sort((a,b)=>a[0]-b[0]);
  return true;
}

// Residents close their posts at 22:00. A carrier keeps its announced
// hours on the road, including journeys that finish in the dark.
export function workTime(w,p,from,duration,until,home=false){
  const {hourTicks,shift,tickMs}=workday(w);
  const commitments=(p.holds??[]).map(([a,b,priority])=>({from:a*tickMs,until:b*tickMs,priority}));
  const dawn=w.tick-w.dayTime;
  if(home){
    commitments.push({from:(dawn+14*hourTicks)*tickMs,until:(dawn+22*hourTicks)*tickMs,priority:'rest'});
    if(p.finish)commitments.push({from:(p.finish-shift)*tickMs,until:p.finish*tickMs,priority:'commitment'});
    if(p.field)commitments.push({from:p.field.depart*tickMs,until:p.field.end*tickMs,priority:'commitment'});
  }
  const window=workWindow({now:from*tickMs,until:until*tickMs,durationMs:duration*tickMs,protectedTime:commitments});
  return {...window,next:window.nextAt===null?null:Math.ceil(window.nextAt/tickMs)};
}

export function visitAfter(w,r){
  if(r.callAgain!==undefined&&r.callAgain>w.tick)return r.callAgain;
  const {hourTicks,handover}=workday(w);
  const dawn=w.tick-w.dayTime,until=dawn+w.dayLength;
  if(r.task==='rest')return r.restUntil>w.tick?r.restUntil:until;
  if(!r.field&&!r.holds&&!r.finish&&(w.dayTime+handover<=14*hourTicks||
    w.dayTime>=22*hourTicks&&w.tick+handover<=until))return 0;
  const next=workTime(w,r,w.tick,handover,until,true).next;
  return next===w.tick?0:next??until;
}
