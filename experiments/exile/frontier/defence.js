// One authoritative trajectory. Both aiming and flight use the same stepping
// rule, so a bearer behind a tent must find another throwing position.
import { GRAIN_CART, floorAt, bearing, blocked, distance, deltaAngle, inFootprint, clamp } from './valley.js';
import { HZ, event, suffer } from './mechanics.js';
import { sowThreat, boarGuard, BOAR_GUARD_COST } from './boar-charge.js';
import { guardCost as trainingCost } from './training.js';
import { carriesShield, hand, skill } from './progress.js';

export const GUARD_ARC=1.21;
export const guarding=(p,angle)=>p.block&&Math.abs(deltaAngle(p.yaw,angle))<GUARD_ARC;
export const parryAt=(p,tick)=>tick-p.guardSince<=(skill(p,'parry')?6:3);
export const guardCost=(p,damage)=>damage*(skill(p,'veteran')?.44:.9)*trainingCost(p);
const gravity=9.8/(HZ*HZ);
export const catchRadius=1.22;
const landing=(s,h)=>s.y<=h+2.33&&s.dy<0&&inFootprint(s.x,s.z,GRAIN_CART,.035);
function obstacle(w,s){
  const h=floorAt(w,s.x,s.z);
  if(landing(s,h))return 'cart';
  if(s.y<h||s.y<h+2.2&&blocked(w,s.x,s.z,.03))return 'short';
  return '';
}
function advance(s){
  s.x+=s.dx;s.z+=s.dz;s.y+=s.dy;s.dy-=gravity;
}
export function brandArc(w,e){
  const d=distance(e,GRAIN_CART),angle=bearing(e,GRAIN_CART);
  const x=e.x+Math.sin(angle)*.53+Math.cos(angle)*.2;
  const z=e.z-Math.cos(angle)*.53+Math.sin(angle)*.2;
  const y=floorAt(w,e.x,e.z)+1.64,goal=floorAt(w,GRAIN_CART.x,GRAIN_CART.z)+1.2;
  const frames=Math.round(HZ*clamp(d/10,.65,1.14));
  return {owner:e.id,hostile:true,brand:true,born:w.tick,x,y,z,yaw:bearing({x,z},GRAIN_CART),
    dx:(GRAIN_CART.x-x)/frames,dz:(GRAIN_CART.z-z)/frames,
    dy:(goal-y)/frames+gravity*(frames-1)/2,until:w.tick+frames};
}
export function canThrow(w,e){
  const d=distance(e,GRAIN_CART);
  if(d<3.4||d>11.75)return false;
  const s=brandArc(w,e);
  for(let i=w.tick;i<s.until;i++){
    advance(s);
    const hit=obstacle(w,s);
    if(hit)return hit==='cart';
  }
  return false;
}
export function throwBrand(w,e){
  const shot=brandArc(w,e);
  shot.id='s'+(++w.serial);
  w.shots.push(shot);
  event(w,'loose',e,'',e.id);
}
export function ignite(w,at){
  const t=w.trial;
  if(t?.id!=='raid')return;
  t.integrity=Math.max(0,t.integrity-8);
  if(w.fires.length<5)w.fires.push({id:++w.serial,x:at.x,z:at.z,until:w.tick+9*HZ});
  event(w,'torch',at,'The cart is burning. Bring one timber.');
}
const withinShield=(w,p,s)=>distance(p,s)<=catchRadius&&s.y<=floorAt(w,p.x,p.z)+2.54;
// Assume the traveller holds still. A torch can cross their shield or
// land on the cart several ticks before it reaches the centre of the cart.
function torchContact(w,p,shot){
  const s={...shot};
  for(let at=w.tick+1;at<=s.until;at++){
    advance(s);
    if(withinShield(w,p,s))return {at,close:true};
    if(obstacle(w,s))return {at,close:false};
  }
  return {at:s.until,close:false};
}
export function flyBrand(w,s,party){
  const t=w.trial;
  if(t?.id!=='raid')return false;
  advance(s);
  // A shield is about twice as wide a target as the body. A companion can
  // cover a bystander without granting either player immunity to the next hit.
  const nearby=party.filter(p=>withinShield(w,p,s));
  const guard=nearby.find(p=>guarding(p,s.yaw+Math.PI)&&carriesShield(hand(p).kind));
  if(guard){
    if(t.members.includes(guard.id))t.points[guard.id]+=3;
    guard.stamina=Math.max(0,guard.stamina-(skill(guard,'veteran')?2:5));
    event(w,'catch',guard,guard.title+' smothered the torch.',guard.id);
    return false;
  }
  const hit=obstacle(w,s);
  const body=nearby.find(p=>distance(p,s)<.57&&s.y<=floorAt(w,p.x,p.z)+(p.mounted?2.8:1.94)&&p.protectedUntil<=w.tick);
  if(body)suffer(w,body,8,'a burning brand');
  if(hit==='cart'||body&&inFootprint(body.x,body.z,GRAIN_CART,1))ignite(w,s);
  else if(body)event(w,'torch',body,'The torch fell short.');
  else if(!hit&&s.until>w.tick)return true;
  return false;
}

// A bearing, impact time and response come from the same intent as damage.
// When the player is safely outside a sweep, keeping that distance is enough.
export const ARROW_STEPS=3,ARROW_RADIUS=.58;
// First possible contact with a stationary body. Rounding to the instant
// an arrow reaches the centre can put the warning a tick behind the hit.
function arrowArrival(s,p){
  const dx=p.x-s.x,dz=p.z-s.z,n=s.dx*s.dx+s.dz*s.dz;
  if(!n)return null;
  const ahead=(dx*s.dx+dz*s.dz)/n;
  if(ahead<=0)return null;
  const chord=ARROW_RADIUS**2-(dx-s.dx*ahead)**2-(dz-s.dz*ahead)**2;
  if(chord<0)return null;
  const half=Math.sqrt(chord/n);
  const first=Math.max(1,Math.ceil((ahead-half)*ARROW_STEPS));
  return first/ARROW_STEPS<=ahead+half?Math.ceil(first/ARROW_STEPS):null;
}
export function warning(w,p,{predictTorch=true}={}){
  if(p.health<=0)return null;
  let best=null,impact=0;
  function note(yaw,at,title,facing=true,windup,damage=windup?.attack?.damage||0){
    // If both arrive together, show and sound the heavier strike once.
    if(at<w.tick||best&&(at>best.at||at===best.at&&damage<=impact))return;
    impact=damage;
    // Check the current reserve. A drawn bow gives the release tick, not
    // contact. Wait for the arrow in flight. A shield catches a torch even
    // when the catch exhausts its bearer.
    const sow=windup?.kind==='boar';
    const raised=sow?boarGuard(p,windup.attack.yaw):facing&&guarding(p,yaw);
    const lowStamina=raised&&(sow?p.stamina<BOAR_GUARD_COST:
      damage>0&&windup?.kind!=='archer'&&!parryAt(p,at)&&p.stamina<guardCost(p,damage));
    best={title,at,yaw,facing,covered:raised&&!lowStamina,lowStamina,actor:windup?.id,kind:windup?.kind};
  }
  for(const s of w.shots)if(s.brand&&distance(s,p)<16){
    // The published benchmark uses the original centre deadline.
    const {at,close}=predictTorch?torchContact(w,p,s):{at:s.until,close:true};
    if(!close){note(bearing(p,GRAIN_CART),at,'Torch at the cart',false);continue;}
    const shield=carriesShield(hand(p).kind);
    note(s.yaw+Math.PI,at,shield?'Catch the torch':'Switch to a shield',shield);
  }
  for(const s of w.shots)if(s.hostile&&!s.brand){
    const ticks=arrowArrival(s,p);
    if(ticks&&w.tick+ticks<=s.until)note(s.yaw+Math.PI,w.tick+ticks,'Arrow',true,null,s.damage);
  }
  for(const e of w.enemies){
    const a=e.attack;
    if(!a||e.health<=0||distance(e,p)>26)continue;
    if(e.brand)note(bearing(p,e),a.at,'Torch at the cart',false,e);
    else if(a.target===p.id)note(bearing(p,e),a.at,e.returning?'Backswing':e.paired?'Two swings':e.kind==='archer'?'Drawing bow':'Strike',true,e);
  }
  // Count down to launch like a drawn bow. Recheck the exposed lane
  // every tick instead of timing a notice from the first report.
  if(!w.trial)for(const q of w.herds||[]){
    if(!sowThreat(w,q,p))continue;
    const held=boarGuard(p,q.attack.yaw)&&p.stamina>=BOAR_GUARD_COST;
    note(bearing(p,q),q.attack.at,held?'Boar charge':'Boar · Step aside',true,q);
  }
  return best;
}
