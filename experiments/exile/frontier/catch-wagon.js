// Local steering only. Both solo and party pass these ordinary movement
// inputs to the host. Only a fresh quote at the wagon can start a deal.
import { gone, unavailable } from './absence.js';
import { caravanAt, freightQuote } from './economy.js';
import { danger } from './life.js';
import { busy, travelPace } from './mechanics.js';
import { roadStep } from './road-step.js';
import { atSea } from './tidewater.js';
import { blocked, depth, distance, hallAt } from './valley.js';

export const movable=(w,p)=>p.health>0&&!p.aboard&&!p.swimming&&!p.duel&&!w.trial&&
  !p.work&&!p.recovering&&!p.attack&&!p.block&&p.motion!=='warm'&&!busy(w,p)&&!atSea(p.x)&&!hallAt(p.x);
const manual=m=>m.x||m.z||m.aim||m.attack||m.block;
const available=(w,p)=>!w.caravan.arrived&&!gone(w,'drover')&&!unavailable(w,'drover')&&
  !w.caravan.consignments.some(o=>o.id===p.id);

// The driver sits above the front axle. Approach the nearer side rather
// than the centre of the cart. Fall back to the road at a wall or ford.
function alongside(w,p,q,pacing=false){
  const x=Math.cos(q.angle),z=-Math.sin(q.angle);
  // People running alongside the driver need separate places even when
  // they approached from the same side. Seat ids are stable across a turn.
  const seat=pacing&&Object.values(w.players).some(r=>r!==p&&r.online)?Number(p.id[1]):0;
  const sign=seat?seat%2?1:-1:(p.x-q.x)*x+(p.z-q.z)*z<0?-1:1;
  const ahead=seat?Math.floor((seat-1)/2)*1.34:0;
  for(let radius=p.mounted?2.7:2.3;radius>.62;radius-=.48){
    const side={x:q.x+x*radius*sign-z*ahead,z:q.z+z*radius*sign+x*ahead};
    if(!blocked(w,side.x,side.z,p.mounted?.72:.5)&&depth(w,side.x,side.z)<=.8)
      return roadStep(w,p,side);
  }
  return roadStep(w,p,q);
}

// A turn can bring two places past the same corner. Limit the closing
// speed over the next quarter second, relative to the moving wagon.
// Only adjust the local steering packet. Companions remain free to leave.
function makeRoom(w,p,q,m,pace){
  if(distance(p,q)>=4.5)return;
  const x=Math.sin(q.angle)*q.speed/pace,z=Math.cos(q.angle)*q.speed/pace;
  for(const r of Object.values(w.players)){
    if(!r.online||r.id===p.id)continue;
    const d=distance(p,r);
    if(d<.001||d>1.6)continue;
    const nx=(p.x-r.x)/d,nz=(p.z-r.z)/d;
    const correction=(1.06-d)/(.25*pace)+(x-m.x)*nx+(z-m.z)*nz;
    if(correction>0){
      m.x+=correction*nx;m.z+=correction*nz;
    }
  }
  const length=Math.max(1,Math.hypot(m.x,m.z));
  m.x/=length;m.z/=length;
}

// In a live party the wagon keeps moving while the player reads the
// driver's offer. Walk at its pace, easing to a stop when it pulls up.
export function paceWagon(w,p,packet){
  if(manual(packet)||!movable(w,p)||danger(w,p)||!freightQuote(w,p))return false;
  const q=caravanAt(w);
  if(!q.speed)return true;
  const point=alongside(w,p,q,true),d=distance(p,point);
  if(d>.05){
    const pace=travelPace(p,p.mounted),scale=1/Math.max(d,pace*.65);
    packet.x=(point.x-p.x)*scale;packet.z=(point.z-p.z)*scale;
    packet.sprint=false;
    makeRoom(w,p,q,packet,pace);
  }
  return true;
}

export function wagonChase(app){
  let run=null;
  function ready(){
    const {w,p,control}=app;
    return !app.panel&&!app.practice&&!app.aim&&!control.following&&!control.target&&
      (!app.room||app.room.online)&&movable(w,p)&&available(w,p);
  }
  function choice(){
    const {w,p}=app;
    if(run)return movable(w,p)?{kind:'stopWagon',id:run.day,label:'Stop chase'}:null;
    if(!ready())return;
    const q=caravanAt(w),d=distance(p,q);
    if(!q.speed||q.returning||d<=5||d>20||danger(w,p))return;
    return {kind:'catchWagon',id:w.day,label:'Catch wagon',point:q};
  }
  function start(action,now=performance.now()){
    const next=choice();
    if(next?.kind!=='catchWagon'||action.kind!==next.kind||action.id!==next.id)return;
    run={id:app.p.id,day:next.id,until:now+9000};
  }
  function cancel(message='Stopped chasing the wagon.'){
    if(!run)return false;
    run=null;
    if(message)app.notify(message);
    return true;
  }
  function step(packet,now){
    if(!run)return false;
    const {w,p}=app;
    if(manual(packet)){cancel();return false;}
    if(danger(w,p)){cancel('Danger · Chase stopped.');return false;}
    const q=caravanAt(w),d=distance(p,q);
    if(now>=run.until||w.day!==run.day||q.returning||d>24){cancel('Wagon out of reach.');return false;}
    if(!ready()||p.id!==run.id){
      cancel(available(w,p)?'Stopped chasing the wagon.':'Driver unavailable · Chase stopped.');
      return false;
    }
    if(d<=3.4&&freightQuote(w,p)){run=null;return true;}
    const point=alongside(w,p,q),length=distance(p,point);
    if(length<.05){cancel('Path blocked · Chase stopped.');return false;}
    packet.x=(point.x-p.x)/length;packet.z=(point.z-p.z)/length;
    packet.sprint=!p.mounted;
    return false;
  }
  return {choice,start,cancel,step,get active(){return !!run;}};
}
