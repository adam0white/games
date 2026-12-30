// A fare reserves one seat. Only the ordinary field clock moves it. The
// ticket stores the survey at departure so that dawn, a new bridge or a
// disconnected passenger cannot rewrite a trip that is already underway.
import { stateChanged } from '../hf/roles.js';
import { itinerary } from './roadbook.js';
import { clear, roadStep } from './road-step.js';
import { currentRules } from './rules.js';
import { PLACES, clamp, deltaAngle, nearCampTent, bearing, blocked, crossedTent, depth, distance, findSpace, inFootprint, siteAt } from './valley.js';
import { CART_PACE, HZ, endHorseCall, event, fail, pass, settleCart } from './mechanics.js';
import { chargeNear } from './sounder.js';
import { equipped, skill } from './progress.js';
import { unavailable } from './absence.js';

const plans=new WeakMap();
const atRisk=(w,q)=>chargeNear(w,q)||w.shots.some(s=>s.hostile&&distance(s,q)<14)||
  w.fires.some(f=>distance(f,q)<2)||w.enemies.some(e=>e.health>0&&distance(e,q)<14&&!unavailable(w,e.id));
const mm=x=>Math.round(x*1000)/1000;
const point=q=>({x:q.x,z:q.z});
const price=(p,id,meters)=>skill(p,'guide')||p.story.opening==='cart'&&id==='camp'?0:
  Math.max(0,Math.ceil(meters/120)-Number(equipped(p,'back')?.orb?.key==='almanac'));

const stride=CART_PACE/HZ;
const northStop={x:-97.2,z:52.2};
const crosses=(w,a,b)=>crossedTent(w,a.x,a.z,b.x-a.x,b.z-a.z,.34);
const passable=(w,a,b,start=a)=>!crosses(w,a,b)&&clear(w,start,b,.34,true);
// A tick can straddle a bend. Check both the map and the chords followed
// by the wheels until the cart has joined the surveyed road.
function departureClear(land,road,join){
  const {points,lengths,ticks,meters}=road;
  let approach=0;
  for(let i=0;points[i]!==join;i++){
    if(crosses(land,points[i],points[i+1]))return false;
    approach+=lengths[i];
  }
  let from=points[0];
  const n=Math.ceil(approach*ticks/meters);
  for(let t=1;t<=n;t++){
    const to=position(road,t);
    if(!passable(land,from,to))return false;
    from=to;
  }
  return true;
}

function plan(w,c,start=c){
  const prior=plans.get(c);
  if(prior&&prior.seed===w.seed&&prior.rules===w.rules)return prior;
  const {x,z,id,flood,bridge}=c;
  // Use permanent terrain for a reproducible route, and check current
  // obstacles as the wheels reach them. The first bend may be behind an inn.
  const land={seed:w.seed,rules:w.rules,lived:w.lived,hf:w.hf,flood,built:{bridge},tick:0,regrow:{}};
  const near=currentRules(w)&&nearCampTent(x,z,.34+2*stride);
  if(near&&inFootprint(x,z,near,.34))return null;
  const route=itinerary(land,{x:start.x,z:start.z,mounted:false},id);
  if(!route||route.water?.swim)return null;
  const points=route.points,join=points[1];
  for(let i=0;!clear(land,points[i],join,.34,false);i++){
    if(i===6)return null;
    const q=roadStep(land,points[i],join);
    if(distance(points[i],q)<.01)return null;
    points.splice(i+1,0,q);
  }
  if(start!==c)points.unshift({x,z});
  const to=PLACES[id];
  let end=findSpace(land,to.x-3,to.z+3,.68);
  // Let the passenger down before the market, on the side they came from.
  if(currentRules(w)&&id==='hill'){
    const via=points.at(-2);
    if(via.x===-69&&via.z===44||via.x===-106&&via.z===50){
      if(via.x===-69)points.splice(-1,1,{x:-91.75,z:51.6});
      else points.splice(-2,2,{x:-105,z:50.65});
      end=northStop;
    }else if(via.x===-99&&via.z===62){
      points.splice(-2,2,{x:-97.17,z:62});
      end={x:-99.85,z:58.6};
    }
  }
  if(siteAt(end)!==id)return null;
  points.push(end);
  const lengths=points.slice(1).map((q,i)=>distance(points[i],q));
  const meters=lengths.reduce((n,d)=>n+d,0);
  const ticks=Math.max(2*HZ,Math.ceil(meters/CART_PACE*4)*HZ/4);
  const result={seed:w.seed,rules:w.rules,points,lengths,end,meters,ticks};
  if(near&&!departureClear(land,result,join)){
    if(start!==c)return null;
    // Retry once. Lead away from the canvas by one stride, retaining
    // three quarters of the requested turn to avoid a sharp switchback.
    const first=position(result,1),d=stride/distance(c,near);
    return plan(w,c,{x:x+(x-near.x)*d+.75*(first.x-x),z:z+(z-near.z)*d+.75*(first.z-z)});
  }
  plans.set(c,result);
  return result;
}

export function cartOffer(w,p,id){
  const from=siteAt(p);
  if(p.cart||w.trial||typeof id!=='string'||!Object.hasOwn(PLACES,id)||!p.visited.includes(from)||id===from||!p.visited.includes(id))return null;
  // Motion packets round to millimetres. Both readers quote the same lane.
  const c={id,x:mm(p.x),z:mm(p.z),flood:w.flood,bridge:w.built.bridge};
  if(siteAt(c)!==from)return {wait:'Move closer'};
  const road=plan(w,c);
  if(!road)return {wait:itinerary(w,p,id)?.water?.swim?'Flooded road':'Move to the road'};
  c.fare=price(p,id,road.meters);
  return {c,ticket:{kind:'travel',id,from,fare:c.fare,ticks:road.ticks}};
}
export const cartTicket=(w,p,id)=>cartOffer(w,p,id)?.ticket??null;
export function board(w,p,a){
  const {c,ticket}=cartOffer(w,p,a.id)||{};
  if(!ticket)return fail('No cart here. Check the road between visited places.');
  if(!Object.keys(ticket).every(key=>ticket[key]===a[key]))return fail('The road or fare changed. Check the cart again.');
  if(p.bag.coin<c.fare)return fail('Not enough crowns for the fare.');
  const road=plan(w,c);
  if(blocked(w,road.end.x,road.end.z,.34))return fail('The landing is blocked.');
  if(atRisk(w,p)||atRisk(w,road.end))return fail('The road is unsafe just now.');
  p.bag.coin-=c.fare;
  endHorseCall(p);
  p.cart=c;p.motion='cart';p.since=w.tick;p.until=w.tick+road.ticks;
  p.block=p.climb=p.sailing=false;p.speed=0;p.invite=p.ready=null;p.sleepUntil=0;
  p.yaw=currentRules(w)?cartHeading(road,0):bearing(p,position(road,4));
  return pass();
}

// The rear wheel trails the passenger and the horse leads the axle.
// Face along that span as it turns. Keep the survey, fare and time fixed.
function cartHeading(road,at){
  return bearing(position(road,Math.max(0,at-2)),position(road,at+3));
}
function position(road,elapsed){
  if(elapsed>=road.ticks)return {...road.end,yaw:bearing(road.points.at(-2),road.end)};
  let d=road.meters*elapsed/road.ticks;
  for(const [i,n] of road.lengths.entries()){
    if(d<=n){
      const a=road.points[i],b=road.points[i+1];
      return {x:a.x+(b.x-a.x)*d/n,z:a.z+(b.z-a.z)*d/n,yaw:bearing(a,b)};
    }
    d-=n;
  }
  return {...road.end,yaw:0};
}
// Let the passenger step off on the road. Keep the horse alongside that
// line, within reach, with room for the animal's head and hindquarters.
function besideRoad(w,p,heading){
  if(currentRules(w)){
    const people=Object.values(w.players).filter(q=>q!==p&&q.online&&!q.cart);
    const ready=q=>clear(w,p,q,.34,false)&&!people.some(t=>distance(t,q)<1.8||distance(t.horse,q)<2)&&
      [-1,0,1.2].every(d=>{
        const x=q.x+d*Math.sin(q.yaw),z=q.z-d*Math.cos(q.yaw);
        return !blocked(w,x,z,.65)&&depth(w,x,z)<.45;
      });
    if(p.x===northStop.x&&p.z===northStop.z){
      const q={x:-100.3,z:53.875,yaw:-4*Math.PI/9};
      if(ready(q))return q;
    }
    for(const offset of [-.5,.5,-.34,.34,-.66,.66,0]){
      const a=heading+Math.PI*offset;
      const q={x:p.x+2.65*Math.sin(a),z:p.z-2.65*Math.cos(a),yaw:heading};
      if(ready(q))return q;
    }
  }
  return findSpace(w,p.x-1,p.z+1,.65);
}
function finish(w,p,reason='',at=w.tick){
  const heading=p.yaw,to=PLACES[p.cart.id],refund=settleCart(w,p,at);
  p.motion='';p.until=w.tick;
  if(!reason)p.yaw=bearing(p,to);
  if(p.mounted&&blocked(w,p.x,p.z,.57))p.mounted=false;
  // Cancelling at the door cannot fetch a faraway horse for free.
  if(at>p.since||p.mounted||blocked(w,p.horse.x,p.horse.z,.65))p.horse=p.mounted?point(p):besideRoad(w,p,heading);
  const danger=atRisk(w,p);
  if(danger)p.protectedUntil=Math.max(p.protectedUntil,w.tick+5*HZ);
  const note=(reason||'Arrived · '+to.name)+(refund?' · '+refund+' back':'')+(danger?' · Danger! 5s cover':'');
  event(w,'travel',p,note,p.id);
}
const reach=p=>skill(p,'healer')?6:3;
const safe=(w,q)=>depth(w,q.x,q.z)<=.45&&!blocked(w,q.x,q.z,.34)&&!atRisk(w,q);
// Allow time to answer a fall at a gallop. A request is for a stop, never
// for a rescue. Recheck both the patient and the road at the actual stop.
function beside(w,p,q){
  return q?.online&&q.health<=0&&distance(p,q)<=reach(p)&&safe(w,p);
}
function ahead(w,p,q){
  if(!q?.online||q.health>0)return false;
  const end=Math.min(p.until,q.downUntil,w.tick+4*HZ),road=plan(w,p.cart);
  for(let t=w.tick;t<end;t++){
    const spot=position(road,t-p.since);
    if(distance(spot,q)<=reach(p)&&safe(w,spot))return true;
  }
  return false;
}
export function cartActions(w,p){
  const {id,help}=p.cart,since=p.since;
  const options=safe(w,p)?[{kind:'alight',id,since,label:'Get off here'}]:[];
  if(!help){
    const q=Object.values(w.players).find(q=>ahead(w,p,q));
    if(q)options.unshift({kind:'alight',id,since,near:q.id,label:'Stop for '+q.title});
  }
  return options;
}
export function alight(w,p,a){
  const c=p.cart;
  if(!c||a.since!==p.since||a.id!==c.id)return fail('That ride has ended.');
  if(a.near!==undefined){
    const q=Object.hasOwn(w.players,a.near)&&w.players[a.near];
    if(c.help||!ahead(w,p,q))return fail('No stop in reach.');
    if(!beside(w,p,q)){
      c.help=q.id;stateChanged(w);
      return pass('Stopping for '+q.title+' if still needed.');
    }
  }
  if(!safe(w,p))return fail('Wait for a safe place to stop.');
  finish(w,p,'Stepped down');
  return pass();
}
function closed(w,p,at){
  if(blocked(w,p.x,p.z,.34))Object.assign(p,findSpace(w,p.x,p.z));
  finish(w,p,'Road closed',at);
}
export function cartStep(w,p){
  const road=plan(w,p.cart),q=position(road,w.tick-p.since);
  // If a flood has closed the ford, stop on the dry bank. A cart already
  // in the water finishes crossing. Never drop a passenger in the river.
  const rising=w.flood>p.cart.flood&&depth(w,p.x,p.z)<=.45&&depth(w,q.x,q.z)>.45;
  // The first survey starts at the ticket's millimetre coordinates. Reuse
  // that grid for the .24 m samples. Test the actual chord against canvas.
  const start=currentRules(w)&&w.tick===p.since+1?p.cart:p;
  if(rising||!passable(w,p,q,start))return closed(w,p,w.tick-1);
  if(currentRules(w)){
    const heading=cartHeading(road,w.tick-p.since),turn=6.2/HZ;
    q.yaw=deltaAngle(0,p.yaw+clamp(deltaAngle(p.yaw,heading),-turn,turn));
  }
  Object.assign(p,q);
  p.horse=point(p);
  if(w.tick>=p.until)return finish(w,p);
  if(p.cart.help){
    const ally=w.players[p.cart.help];
    if(beside(w,p,ally))finish(w,p,'Stopped for '+ally.title);
    else if(!ahead(w,p,ally)){
      delete p.cart.help;
      event(w,'miss',p,'No stop needed · Carrying on',p.id);
      stateChanged(w);
    }
  }
}
export function cartConnection(w,p,online){
  const c=p.cart;
  if(!online){c.paused=w.tick;return;}
  p.since+=w.tick-c.paused;p.until+=w.tick-c.paused;
  delete c.paused;
  if(blocked(w,p.x,p.z,.34))closed(w,p,w.tick);
}
export function validCart(w,p){
  const c=p.cart;
  if(c===undefined)return p.motion!=='cart';
  if(c?.help!==undefined&&(typeof c.help!=='string'||c.help===p.id||!Object.hasOwn(w.players,c.help)))return false;
  if(!c||Object.keys(c).some(k=>!['id','x','z','flood','bridge','fare','paused','help'].includes(k))||
     p.motion!=='cart'||p.speed!==0||p.health<=0||p.work||p.attack||p.swimming||p.duel||p.aboard||p.horseDue||
     p.sleepUntil||p.ready||p.block||typeof p.mounted!=='boolean'||
     typeof c.id!=='string'||!p.visited.includes(c.id)||!Number.isFinite(c.x)||!Number.isFinite(c.z)||
     mm(c.x)!==c.x||mm(c.z)!==c.z||!p.visited.includes(siteAt(c))||siteAt(c)===c.id||
     !Number.isFinite(c.flood)||c.flood<0||c.flood>1||!Number.isInteger(c.bridge)||c.bridge<0||c.bridge>w.built.bridge||
     !Number.isSafeInteger(p.since)||p.since<0||(p.online?c.paused!==undefined:!Number.isSafeInteger(c.paused)))return false;
  const t=c.paused??w.tick,road=plan(w,c);
  if(!road||t>w.tick||p.since>t||t>=p.until||p.until!==p.since+road.ticks||c.fare!==price(p,c.id,road.meters))return false;
  return distance(p,position(road,t-p.since))<.001&&(t===p.since||distance(p,p.horse)<.001);
}
// The map must keep the driver's booked turn at a fork. A new itinerary
// from the moving seat could switch to a different ford or a new bridge.
export function cartRoute(w,p){
  const road=plan(w,p.cart),meters=road.meters*(p.until-w.tick)/road.ticks;
  let passed=road.meters-meters,i=0;
  while(i<road.lengths.length-1&&passed>=road.lengths[i])passed-=road.lengths[i++];
  return {points:[point(p),...road.points.slice(i+1)],meters};
}
