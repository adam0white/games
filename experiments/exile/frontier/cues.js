// The score follows the shared music switch. Effects use the game sound switch.
import { sound } from '../../kit/audio.js';
import { jaySites } from './nature-sites.js';
import { atSea, seaFlow, seaAt } from './tidewater.js';
import { distance, bank, hallAt, depth, onBridge, BUILDINGS } from './valley.js';
import { millPower } from './millrace.js';
import { warning } from './defence.js';
import { peaceful } from './mechanics.js';

const fires=BUILDINGS.filter(b=>b.kind==='campfire');
const mill=BUILDINGS.find(b=>b.kind==='mill');

// The camera faces (sin yaw, -cos yaw). Project onto its right axis. Keep
// some sound in the far ear, including at right angles with headphones.
export function ear(p,source,yaw){
  const x=source.x-p.x,z=source.z-p.z,d=Math.hypot(x,z);
  return d>.7?Math.round(6*(x*Math.cos(yaw)+z*Math.sin(yaw))/d):0;
}

// The display and the ear both follow the first incoming threat. A second
// attack can take priority, but returning to a known wind-up stays quiet.
export function windups(){
  const heard=new Map();
  let tick=-1,next=0;
  function reset(){heard.clear();tick=-1;next=0;}
  function take(w,p){
    if(tick===w.tick)return null;
    if(w.tick<tick)reset();
    tick=w.tick;
    for(const [id,at] of heard)if(at<tick)heard.delete(id);
    if(tick<next)return null;
    const threat=warning(w,p);
    // Projectiles have their own release sound.
    if(!threat?.actor||heard.get(threat.actor)===threat.at)return null;
    heard.set(threat.actor,threat.at);next=tick+4;
    return threat;
  }
  return {take,reset};
}

export function cues(settings){
  // A sound keeps its own direction until its tail ends. Never move an
  // existing panner to play a second note. The kit owns pause and mute.
  const lanes=new Map();
  let side=0;
  function outlet(){
    const ctx=audio.ctx;
    if(!side||!ctx?.createStereoPanner||settings.get('stereo')!=='1')return;
    if(!lanes.has(side)){
      const lane=ctx.createStereoPanner();
      lane.pan.value=side/8;
      lane.connect(ctx.destination);lanes.set(side,lane);
    }
    return lanes.get(side);
  }
  const audio=sound({on:()=>settings.get('sound')==='1',dest:outlet,music:{preset:'river',volume:.26,seed:4881}});
  let walked=0,step=0,next=0,nextHull=0;
  const heard=new Map(),incoming=windups();
  const flow={};
  function reset(){
    walked=step=next=nextHull=side=0;heard.clear();incoming.reset();
  }
  function hoof(w,p,point,yaw,contacts){
    const d=distance(p,point);
    if(d>=24)return;
    const g=(1-d/24)*(contacts>1?1.16:.84);
    const wet=depth(w,point.x,point.z)>.09;
    const wood=!wet&&onBridge(w,point.x,point.z);
    side=ear(p,point,yaw);
    audio.noise(wet?.22:.09,g*(wet?.086:.055),wet?2140:wood?1120:611);
    if(!wet)audio.tone(wood?197:contacts>1?108:126,wood?.18:.124,g*.052,'triangle',-42);
    side=0;
  }
  function cue(kind,g=1,p,source,yaw){
    side=source&&source.actor&&source.actor!==p.id?ear(p,source,yaw):0;
    const tap=(f,t,a,slide=0,voice='sine')=>audio.tone(f,t,g*a,voice,slide);
    const noise=(t,a,f)=>audio.noise(t,g*a,f);
    switch(kind){
      case 'hit':noise(.15,.17,490);tap(128,.21,.079,-85);break;
      case 'swing':noise(.23,.14,1420);break;
      case 'loose':noise(.09,.13,2800);tap(455,.24,.045,-250,'triangle');break;
      case 'roll':noise(.38,.095,635);break;
      case 'catch':noise(.59,.11,3370);tap(152,.28,.056,-50,'triangle');break;
      case 'torch':noise(.42,.096,1680);break;
      case 'parry':case 'block':tap(1320,.52,.033,-95);tap(2166,.58,.025,-70);noise(.12,.09,2210);break;
      case 'cast':case 'splash':noise(.33,.13,1840);tap(300,.14,.036,144);break;
      case 'nibble':tap(712,.27,.041,91);break;
      case 'build':case 'gather':case 'shear':noise(.22,.18,870);tap(160,.18,.055,-63,'triangle');break;
      case 'idea':case 'discover':case 'victory':tap(443,.64,.04);tap(666,.82,.026);break;
      case 'whistle':tap(1430,.38,.022,510);tap(1570,.31,.01,450);break;
      case 'horn':tap(185,1.3,.044,11,'triangle');tap(277,.9,.021,14);break;
      case 'bell':case 'dawn':tap(389,1.65,.042);tap(779,1.55,.015);break;
      case 'take':case 'coin':case 'equip':tap(1055,.12,.032,230);tap(1571,.24,.018,-20);break;
      case 'page':noise(.097,.055,1260);tap(292,.11,.02,-96);break;
      case 'refuse':tap(159,.23,.036,-65,'triangle');break;
    }
    side=0;
  }
  function stepWorld(w,p,dt,now,yaw){
    const sea=atSea(p.x),ship=w.ships[p.aboard],inside=hallAt(p.x);
    if(!ship&&!peaceful(w)&&settings.get('warnings')==='1'&&settings.get('sound')==='1'){
      const threat=incoming.take(w,p);
      if(threat){
        side=Math.round(6*Math.sin(threat.yaw-yaw));
        audio.noise(.19,.076,threat.kind==='archer'?760:threat.kind==='wolf'?455:2020);
        side=0;
      }
    }
    if(ship){
      // Heel and speed determine the intervals between slaps against the bow.
      if(now>nextHull&&p.speed>.45){
        nextHull=now+Math.max(720,1920-p.speed*87+Math.sin(w.tick*.075)*220);
        audio.noise(.59,.031+p.speed*.002,720+p.speed*49);
        if(Math.abs(ship.turn)>.25||ship.sail>.65)audio.tone(118+p.speed*3,.37,.01,'triangle',-38);
      }
      walked=0;
    }else if(p.mounted){
      // The four feet report their own contacts from the horse rig.
      walked=0;
    }else if(p.speed>.3){
      walked+=dt*p.speed;
      if(walked>=(p.swimming?1.28:1)){
        walked=0;step=1-step;
        if(p.swimming)cue('splash',.36);
        else audio.noise(.10,.054,step?670:545);
      }
    }
    if(!sea&&!inside)for(const site of jaySites()){
      const flight=w.orchard[site.id];
      if(heard.get(site.id)===flight.since||distance(p,site)>18)continue;
      heard.set(site.id,flight.since);
      if(w.tick-flight.since>13)continue;
      side=ear(p,site,yaw);
      if(flight.stage==='alarm'){
        audio.noise(.34,.067,3350);
        audio.tone(1680,.26,.016,'triangle',-711);
      }
      if(flight.stage==='forage')audio.noise(.32,.037,1640);
      side=0;
    }
    if(now<next)return;
    next=now+1150;
    if(inside)return;
    const rain=w.weather==='rain'||w.weather==='storm';
    const river=!sea&&bank(p.x,p.z,w.seed)<5;
    if(sea){
      seaFlow(w,p.x,p.z,flow);
      const wind=Math.hypot(flow.windX,flow.windZ),island=seaAt(p.x,p.z);
      const close=!!ship||island&&distance(p,island.dock)<12;
      audio.noise(2.24,(close?.034:.014)+wind*.002,wind*17+303);
      if(close)audio.noise(1.8,.015+Math.abs(Math.sin(w.tick*.043))*.019,1580);
    }
    if(!sea){
      for(const fire of fires){
        const heat=1-distance(p,fire)/12;
        if(heat<=0)continue;
        side=ear(p,fire,yaw);
        audio.noise(2.05,.034*heat,348);
        if(w.tick%5<2)audio.noise(.077,.056*heat,2360);
        side=0;break;
      }
      const near=1-distance(p,mill)/18;
      if(near>0){
        const power=millPower(w);
        if(power?.flow>0){
          side=ear(p,mill,yaw);
          const g=near*Math.sqrt(power.flow);
          audio.noise(2.05,.067*g,1380);
          audio.tone(127,.29,.024*g,'triangle',-54);
          side=0;
        }
      }
    }
    if(river||rain)audio.noise(2.45,rain?.037:.025,rain?3700:990);
    if(w.weather==='storm')audio.noise(2.3,.07,165);
  }
  return {cue,stepWorld,hoof,reset,unlock:()=>audio.unlock(),hold:()=>audio.hold(),release:()=>audio.release()};
}
