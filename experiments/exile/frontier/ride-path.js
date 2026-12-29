// The practice clock waits for a choice. Move only the projected traveller
// and horse while the worker keeps the morning intact for the stall.
import { approachHorse, saddleDistance } from './horse-path.js';
import { HZ, intent, mount, moveHero, whistle, endHorseCall } from './mechanics.js';
import { nearby } from './life.js';
import { residentSpot } from './economy.js';
import { roadStep, trailGoal } from './roadbook.js';
import { bearing, blocked, distance, siteAt } from './valley.js';

const start={x:-48,z:35};
const post={x:-40.5,z:26.5};

export function practicePath(w,from='walk'){
  const p=w.players.p1;
  const mara=residentSpot(w,'mara'),oda=residentSpot(w,'oda');
  let stage=from,call=0,elapsed=0,stall=0,waypoint=null,motionTick=0;
  if(from==='homeward'){
    // Rejoin the horse outside Oda’s stall on the far end of the same road.
    p.horse={x:p.x,z:p.z};
    if(!mount(w,p).ok)throw Error('No room to mount.');
    p.yaw=bearing(p,mara);
  }else{
    Object.assign(p,from==='call'?post:start,{horse:{x:-50,z:30}});
    p.yaw=bearing(p,from==='call'?p.horse:mara);
  }
  function stop(next){
    p.speed=0;stall=0;elapsed=0;waypoint=null;stage=next;
  }
  function goal(){
    const site=stage==='ride'?'hill':'camp';
    const person=stage==='ride'?oda:mara;
    const next=siteAt(p)===site?{point:roadStep(w,p,person),route:true}:trailGoal(w,p,site);
    waypoint=next?.point;
    return next;
  }
  function act(action){
    if(stage==='talk'&&action==='talk')stop('mara');
    else if(stage==='mara'&&action==='accept'){
      p.yaw=bearing(p,p.horse);stop('call');
    }else if(stage==='call'&&action==='whistle'){
      if(distance(p,p.horse)<=saddleDistance)stop('mount');
      else if(whistle(w,p).ok){call=p.horseDue-w.tick;stop('coming');}
      else return false;
    }else if(stage==='mount'&&action==='mount'){
      if(!mount(w,p).ok)return false;
      stop('face');
    }else if(stage==='face'&&action==='orient')stop('ride');
    else return false;
    return true;
  }
  function step(packet,dt){
    if(!['walk','ride','homeward','coming'].includes(stage))return;
    const input=intent({x:packet.x,z:packet.z,yaw:packet.yaw,sprint:packet.sprint});
    elapsed+=Math.min(dt,.25);
    while(elapsed>=1/HZ){
      elapsed-=1/HZ;motionTick++;
      if(stage==='coming'){
        const response=approachHorse(w,p,HZ,false);
        if(response==='coming'&&--call>0)continue;
        endHorseCall(p);
        stop(response==='arrived'?'mount':'blocked');
        break;
      }
      moveHero(w,p,input);
      if(Math.abs(input.x)+Math.abs(input.z)>.1)stall=p.speed<.1?stall+1:0;
      // Catch the first valid interaction, even at a sprint or 5 ticks per
      // frame. Holding forward while reading cannot run through a speaker.
      if(stage==='walk'&&nearby(w,p,'mara')&&!blocked(w,p.x,p.z,.58)){
        stop('talk');break;
      }
      if(stage==='ride'&&nearby(w,p,'oda')){
        stop('market');break;
      }
      if(stage==='homeward'&&nearby(w,p,'mara')){
        stop('handoff');break;
      }
      if(p.swimming||distance(p,mara)>112||stage==='walk'&&distance(p,mara)>35){
        stop('lost');break;
      }
    }
  }
  return {
    w,p,step,act,goal,
    get motionTick(){return motionTick;},
    get stage(){return stage;},
    get stuck(){return stall>=HZ;},
    get waypoint(){return waypoint;},
    get target(){return ['call','coming','mount'].includes(stage)?p.horse:
      ['face','ride','market'].includes(stage)?oda:mara;}
  };
}
