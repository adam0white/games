// One authoritative trajectory. Both aiming and flight use the same stepping
// rule, so a bearer behind a tent must find another throwing position.
import { GRAIN_CART, floorAt, bearing, blocked, distance, deltaAngle, inFootprint, clamp } from './valley.js';
import { HZ, event, suffer } from './mechanics.js';
import { carriesShield, hand, skill } from './progress.js';

export const GUARD_ARC=1.21;
export const guarding=(p,angle)=>p.block&&Math.abs(deltaAngle(p.yaw,angle))<GUARD_ARC;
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
export function flyBrand(w,s,party){
  const t=w.trial;
  if(t?.id!=='raid')return false;
  advance(s);
  // A shield is about twice as wide a target as the body. A companion can
  // cover a bystander without granting either player immunity to the next hit.
  const nearby=party.filter(p=>distance(p,s)<=catchRadius&&s.y<=floorAt(w,p.x,p.z)+2.54);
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
export function warning(w,p){
  if(p.health<=0)return null;
  let best=null;
  function note(from,at,title,facing=true){
    if(at<w.tick||best&&at>=best.at)return;
    const yaw=bearing(p,from);
    best={title,at,yaw,facing,covered:facing&&guarding(p,yaw)};
  }
  for(const s of w.shots)if(s.brand&&distance(s,p)<16){
    const toward={x:s.x-2*s.dx,z:s.z-2*s.dz};
    note(toward,s.until,carriesShield(hand(p).kind)?'Catch the torch':'Switch to a shield',carriesShield(hand(p).kind));
  }
  for(const s of w.shots)if(s.hostile&&!s.brand){
    const dx=p.x-s.x,dz=p.z-s.z,n=s.dx*s.dx+s.dz*s.dz;
    if(!n)continue;
    const ahead=(dx*s.dx+dz*s.dz)/n;
    const at=w.tick+Math.ceil(ahead);
    if(ahead>0&&at<=s.until&&Math.hypot(dx-s.dx*ahead,dz-s.dz*ahead)<.75)note(s,at,'Arrow');
  }
  for(const e of w.enemies){
    const a=e.attack;
    if(!a||e.health<=0||distance(e,p)>26)continue;
    if(e.brand)note(e,a.at,'Torch at the cart',false);
    else if(a.target===p.id)note(e,a.at,e.returning?'Backswing':e.paired?'Two swings':e.kind==='archer'?'Drawing bow':'Strike');
  }
  return best;
}
