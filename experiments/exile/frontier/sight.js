import { bearing, clamp, deltaAngle, distance, floorAt } from './valley.js';
import { FOE_NAMES, clearPath, strikeAim } from './combat.js';
import { hand } from './progress.js';
import { peaceful } from './mechanics.js';
import { atSea } from './tidewater.js';
import { unavailable } from './absence.js';

const LOCK_RANGE=32;

// Lock only turns the camera toward a foe. Never lock on to other players,
// even in a bout. Passing a foe or stepping behind cover releases the lock.
export function trackable(w,p,e,yaw){
  return e?.health>0&&p.health>0&&!p.duel&&!p.aboard&&!peaceful(w)&&
    distance(p,e)<=LOCK_RANGE&&Math.abs(deltaAngle(yaw,bearing(p,e)))<Math.PI/2&&!unavailable(w,e.id)&&clearPath(w,p,e);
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
