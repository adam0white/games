import { forgive } from '../../kit/feel.js';
import { HZ, busy, peaceful } from './mechanics.js';
import { hand } from './progress.js';
import { atSea } from './tidewater.js';
import { strikeCost } from './combat.js';

const recovering=new Set(['roll','strike','bow','hit','parry']);
const onLand=p=>p.health>0&&!p.aboard&&!p.swimming&&!atSea(p.x);

// The last deliberate press can wait out three ticks of recovery. Allow one
// extra tick of wall time for the next frame. The command still goes through
// ordinary admission, once, even if the server then refuses it.
export function recoveryBuffer(){
  const timing=forgive({buffer:4/HZ,coyote:0});
  let pending=null;
  function clear(){pending=null;timing.clear();}
  function press(w,p,kind,yaw,now){
    clear();
    if(!onLand(p)||!recovering.has(p.motion)||!busy(w,p)||p.until-w.tick>3)return false;
    if(kind==='strike'?peaceful(w):p.mounted)return false;
    timing.press(now);
    pending={kind,yaw,id:p.id,until:p.until,motion:p.motion,duel:p.duel,weapon:p.worn.hand};
    return true;
  }
  function take(w,p,now){
    const a=pending;
    if(!a)return null;
    if(a.id!==p.id||a.until!==p.until||a.motion!==p.motion||a.duel!==p.duel||
      a.weapon!==p.worn.hand||!onLand(p)||w.tick>a.until+1){
      clear();return null;
    }
    if(busy(w,p))return null;
    timing.able(now);
    const ready=timing.take(now);
    clear();
    return ready?a:null;
  }
  return {press,take,clear};
}

// Give a direct press its normal feedback. Holding the button should not
// repeat refusals while exhausted, out of arrows or in the water.
export function canRepeatStrike(w,p){
  if(!onLand(p)||busy(w,p)||peaceful(w))return false;
  const item=hand(p);
  return p.stamina>=strikeCost(item)&&(item.kind!=='bow'||p.bag.arrow>0);
}
