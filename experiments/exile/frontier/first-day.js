import { unavailable } from './absence.js';
import { wakeAt } from './attendance.js';
import { danger } from './life.js';
import { busy } from './mechanics.js';
import { siteAt } from './valley.js';

// Reserve reading time for two cards in a new solo household. No clock rates
// change. A rest, active job, sleeping contact or threatened player must never
// have to wait for this timer. A held key or stick resumes on the same frame.
export function firstDay(w,p,multiplayer){
  if(multiplayer||w.day!==1||w.difficulty==='iron'||p.story.opening)return null;
  let offered=false,arrival=false,expires=0,next=0;
  function resume(){expires=0;}
  function pause(w,p,packet,now){
    if(!p.story.opening||w.day!==1)return false;
    const file=p.story.opening==='case',id=file?'sefa':'nell';
    if(p.story.decisions[file?'file':'measure']){resume();return false;}
    const moving=packet.x||packet.z||packet.aim||packet.block||packet.attack;
    const safe=!(moving||p.speed>.05||p.work||p.horseDue||p.swimming||p.aboard||w.trial||p.tradeSlip||
      p.trek||p.recovering||p.health<=0||p.hunger<34||p.warmth<34||busy(w,p));
    if(!safe||now>=expires)resume();
    if(expires){
      if(danger(w,p)){resume();return false;}
      return true;
    }
    if(!safe||arrival||now<next)return false;
    next=now+250;
    const here=siteAt(p);
    if(here==='camp'&&!offered)offered=true;
    else if(here===(file?'fort':'mill')&&!w.postTraffic?.[id]?.point&&!unavailable(w,id)&&!wakeAt(w,id))arrival=true;
    else return false;
    if(danger(w,p))return false;
    expires=now+24000;
    return true;
  }
  return {pause,resume};
}
