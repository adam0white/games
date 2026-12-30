import { bearing, blocked, clamp, deltaAngle, distance, floorAt, GRAIN_CART } from './valley.js';
import { FOE_NAMES, clearPath, strikeAim } from './combat.js';
import { hand, itemSpec } from './progress.js';
import { HZ, passenger, peaceful } from './mechanics.js';
import { atSea } from './tidewater.js';
import { unavailable } from './absence.js';

const LOCK_RANGE=32;

// A turn and a lock obey the same cover and range rules. Passing a locked
// foe releases the lock. Never target another player, even in a bout.
export function clearFoe(w,p,e){
  return e?.health>0&&p.health>0&&!p.duel&&!p.aboard&&!peaceful(w)&&
    distance(p,e)<=LOCK_RANGE&&!unavailable(w,e.id)&&clearPath(w,p,e);
}
export function trackable(w,p,e,yaw){
  return !!e&&Math.abs(deltaAngle(yaw,bearing(p,e)))<Math.PI/2&&clearFoe(w,p,e);
}

// Only an explicit Foe press can turn beyond the frame. Use a windup the
// player could hear or a raider inside the cart perimeter. A moving foe's
// target can be stale between snapshots. Do not rely on that field.
export function turnThreat(w,p){
  const raid=w.trial?.id==='raid'&&w.trial.members.includes(p.id);
  let best=null,rank=Infinity;
  for(const e of w.enemies){
    if(e.health<=0)continue;
    let recent=e.attack?.target;
    for(let i=(w.events?.length||0)-1;!recent&&i>=0;i--){
      const a=w.events[i];
      if(a.t<w.tick-2*HZ)break;
      if(a.kind==='windup'&&a.actor===e.id&&a.t<=w.tick)recent=a.target;
    }
    const personal=recent===p.id;
    if(!personal&&!(raid&&e.raid&&(recent==='cart'||recent==='fire'||distance(e,GRAIN_CART)<=7)))continue;
    if(!clearFoe(w,p,e))continue;
    const score=(personal?0:4)+(e.attack?0:2)+distance(p,e)/LOCK_RANGE;
    if(score<rank){rank=score;best=e;}
  }
  return best;
}

// Tab favours the centre of the view, then proximity. A tap must actually
// land on the projected body or its overhead marker, including in the atlas.
export function pickTarget({w,p,view},yaw,bounds,tap){
  let best=Infinity,id=null;
  for(const e of w.enemies){
    if(!trackable(w,p,e,yaw))continue;
    const h=floorAt(w,e.x,e.z),wolf=e.kind==='wolf';
    const pt=view.project(e.x,h+(wolf?.6:1.03),e.z);
    if(!pt.visible)continue;
    if(!bounds&&!tap)return e.id; // The touch hint needs only the presence of a visible target.
    let score;
    if(tap){
      const top=view.project(e.x,h+(wolf?1.4:2.35),e.z).y;
      const feet=view.project(e.x,h,e.z).y;
      const radius=clamp((feet-top)*.23,24,60);
      const y=clamp(tap.y,top-12,feet);
      score=Math.hypot(tap.x-pt.x,tap.y-y)/radius;
      if(score>1)continue;
    }else{
      score=Math.hypot(pt.x/bounds.width-.5,(pt.y/bounds.height-.5)*.5)+distance(p,e)*.017;
    }
    if(score<best){best=score;id=e.id;}
  }
  return id;
}

// The den is a destination the traveller chose. Preview the pause key
// there even before a foe is visible. Everywhere else require the same
// visible target or announced attack as Foe. Never read a pursuit target.
export function firstFight(app,slot){
  if(app.room||app.w.difficulty!=='road'||app.saves.some(s=>s.slot!==slot))return null;
  let until=0,active=false;
  function eligible(){
    const {w,p,settings}=app;
    return !app.room&&!app.practice&&!w.trial&&!p.stats.kills&&p.story.generation===1&&
      p.health>0&&!p.recovering&&!p.mounted&&!p.swimming&&!p.aboard&&!passenger(p)&&!p.duel&&
      settings.get('hints')==='1'&&settings.get('warnings')==='1'&&hand(p).kind!=='bow';
  }
  function hint(){
    active=false;
    const {w,p,control,touch}=app;
    if(until&&w.tick>=until||!eligible())return '';
    const lock=control.target||control.turning;
    const close=w.enemies.some(e=>e.health>0&&distance(p,e)<=24);
    const id=close&&pickTarget(app,control.visibleYaw??control.yaw);
    const visible=id&&w.enemies.find(e=>e.id===id);
    // A stationary sentry can be visible long before it engages. Wait
    // for a visible approach or windup before inviting a standing guard.
    const closing=visible?.speed>0&&Math.abs(deltaAngle(visible.yaw,bearing(visible,p)))<Math.PI/2;
    const nearby=visible&&distance(p,visible)<14&&(closing||until)||close&&turnThreat(w,p);
    const pause=touch?'Menu':globalThis.document?.pointerLockElement?'Esc twice':'Esc';
    if(!nearby){
      active=!until&&app.roomMark==='den'&&control.following;
      return active?pause+' · Pause for combat tips':'';
    }
    until||=w.tick+8*HZ;
    active=true;
    const turn=lock?'':touch?'Tap Foe · ':'Tab faces foe · ';
    return turn+(touch?'Hold Guard · Strike':'Hold K to guard · J strikes')+' · '+pause+' to pause';
  }
  return {hint,get active(){return active&&eligible();}};
}

// Only explain a foe the player can see. Don't reveal a hidden spawn.
export function lockReason({w,p,view},yaw,turn='Drag'){
  if(p.health<=0)return 'Get back on your feet first.';
  if(p.aboard)return 'Leave the boat to fight.';
  if(p.duel)return 'Face your challenger.';
  if(peaceful(w))return 'No combat in this valley.';
  let nearest=null,range=Infinity,near=false;
  for(const e of w.enemies){
    const d=distance(p,e);
    if(!(e.health>0)||d>LOCK_RANGE||d>=range||unavailable(w,e.id))continue;
    near=true;
    const at=view.project(e.x,floorAt(w,e.x,e.z)+(e.kind==='wolf'?.6:1.03),e.z);
    if(at.visible){nearest=e;range=d;}
  }
  if(near&&w.trial?.id==='raid'&&w.trial.members.includes(p.id)&&!w.enemies.some(e=>clearFoe(w,p,e)))
    return 'No clear view. Step to the side of the cart.';
  if(!nearest)return near?'No foe in sight. '+turn+' to turn.':'No targets nearby.';
  const name=FOE_NAMES[nearest.kind]||'Foe';
  if(Math.abs(deltaAngle(yaw,bearing(p,nearest)))>=Math.PI/2)return name+' · Turn to face it. '+turn+'.';
  return name+' · Blocked. Move around cover.';
}

// An over-the-shoulder camera looks past the archer. Its screen centre is
// rarely where the archer is pointing. Preview the current aim, never a hit.
export function showSight(cursor,{aim,w,p,view,control}){
  const item=aim&&hand(p);
  if(!item||item.kind!=='bow'||p.health<=0||p.aboard||p.swimming||atSea(p.x)||peaceful(w)){
    if(!cursor.hidden)cursor.hidden=true;
    return;
  }
  const yaw=control.yaw;
  const {focus}=strikeAim(w,p,yaw,item);
  const pt=focus?view.project(focus.x,floorAt(w,focus.x,focus.z)+(focus.kind==='wolf'?.6:1.03),focus.z):
    view.project(p.x+Math.sin(yaw)*10,floorAt(w,p.x,p.z)+(p.mounted?2.3:1.33),p.z-Math.cos(yaw)*10);
  if(cursor.hidden===pt.visible)cursor.hidden=!pt.visible;
  if(pt.visible){
    cursor.style.left=Math.round(pt.x)+'px';
    cursor.style.top=Math.round(pt.y)+'px';
    cursor.style.borderStyle=focus?'solid':'dashed';
  }
}

// A weapon can fit through a gap too narrow to walk through. Test only
// the step needed to reach the foe, not the whole path to their feet.
export function reachHint({w,p,control,settings,touch}){
  if(p.motion!=='strike'||w.tick>p.until+2*HZ||p.speed>.05||p.block||p.duel||p.swimming||
    settings.get('hints')!=='1')return '';
  const item=hand(p);
  if(item.kind==='bow')return '';
  const {focus:e,reach}=strikeAim(w,p,p.yaw,item);
  if(!e||e.hitAt>=p.since||!trackable(w,p,e,control.yaw))return '';
  const d=distance(p,e);
  if(d<=reach)return '';
  const t=(d-reach)/d;
  if(!blocked(w,p.x+t*(e.x-p.x),p.z+t*(e.z-p.z),p.mounted?.57:.34))return '';
  const bow=p.bag.arrow>0&&p.gear.some(g=>g.wear>0&&itemSpec(g).kind==='bow');
  return 'Out of reach · Circle around'+(bow?touch?' or tap Bow':' or press F for a bow':'');
}
