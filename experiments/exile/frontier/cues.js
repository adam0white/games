// The score follows the shared music switch. Effects use the game sound switch.
import { sound } from '../../kit/audio.js';
import { foley } from './foley.js';
import { mountCycle, mountPhase } from './art/equitation.js';
import { jaySites } from './nature-sites.js';
import { atSea, seaFlow, seaAt, seaFloor, PIER_HEIGHT } from './tidewater.js';
import { distance, bank, hallAt, depth, onBridge, roadDistance, BUILDINGS } from './valley.js';
import { millPower } from './millrace.js';
import { warning } from './defence.js';
import { CART_PACE, peaceful, players } from './mechanics.js';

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

// Read the same walkable ground as the renderer, including a flooded deck.
export function contactSurface(w,point){
  if(atSea(point.x))return seaFloor(w.seed,point.x,point.z)===PIER_HEIGHT?'wood':'road';
  const hall=hallAt(point.x);
  if(depth(w,point.x,point.z)>.09)return 'water';
  if(onBridge(w,point.x,point.z)||hall==='inn')return 'wood';
  if(hall||roadDistance(point.x,point.z)<2.45)return 'road';
  return 'turf';
}

// Four bits in fore-left, fore-right, hind-left, hind-right order.
export function hoofCount(feet){return (feet&1)+((feet>>1)&1)+((feet>>2)&1)+((feet>>3)&1);}

// The map has no horse rig. Advance its contact clock only for observed
// movement, so a stale speed or a resumed/teleported traveller is silent.
// Its phase and stagger are shared with the animated rig.
export function mapHooves(){
  const tracks=new Map();
  const clear=()=>tracks.clear();
  function take(id,point,speed,dt,now){
    if(!(speed>.35)||!Number.isFinite(speed)||!(dt>0&&dt<=.25)){
      tracks.delete(id);return 0;
    }
    let track=tracks.get(id);
    if(!track||now-track.at>250){
      tracks.set(id,{point:{x:point.x,z:point.z},at:now,moved:now,actor:{},phases:null});return 0;
    }
    track.at=now;
    const elapsed=distance(track.point,point)/speed;
    track.point.x=point.x;track.point.z=point.z;
    if(elapsed<.0001){
      if(now-track.moved>250)tracks.delete(id);
      return 0;
    }
    if(elapsed>.25){tracks.delete(id);return 0;}
    track.moved=now;
    const cycle=mountCycle(track.actor,{},speed,Math.min(elapsed,.1));
    const phases=[mountPhase(true,-1,cycle),mountPhase(true,1,cycle),
      mountPhase(false,-1,cycle),mountPhase(false,1,cycle)];
    let feet=0;
    if(track.phases)for(let i=0;i<4;i++)if(track.phases[i]-phases[i]>.5)feet|=1<<i;
    track.phases=phases;
    return feet;
  }
  function retain(ids){for(const id of tracks.keys())if(!ids.has(id))tracks.delete(id);}
  return {take,clear,retain};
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
  const audio=sound({on:()=>settings.get('sound')==='1',dest:outlet,setup:ctx=>effects.loadCalls(ctx),music:{preset:'river',volume:.26,seed:4881}});
  let held=false;
  const effects=foley({context:()=>audio.ctx,destination:outlet,enabled:()=>!held&&settings.get('sound')==='1'});
  let walked=0,lastFoot=null,next=0,nextHull=0;
  const mapContacts=mapHooves();
  const heard=new Map(),incoming=windups();
  const flow={};
  function reset(){
    walked=next=nextHull=side=0;lastFoot=null;heard.clear();incoming.reset();mapContacts.clear();effects.stop();
  }
  function hoof(w,p,point,yaw,contacts,feet=0){
    const d=distance(p,point);
    if(d>=24)return;
    if(!(contacts>0))return;
    const surface=contactSurface(w,point),g=(1-d/24)*.26;
    const front=!!(feet&3)||!feet;
    const hit=(isFront,level,delay=0)=>effects.play('hoof-'+surface+(isFront?'-front':'-hind'),g*level,delay);
    side=ear(p,point,yaw);
    hit(front,contacts>1?.89:1);
    // Diagonal pairs strike almost together. The forefoot bears more load;
    // the hind foot follows and scuffs. A delayed frame cannot replay a stride.
    if(contacts>1)hit(!!(feet&3)&&!(feet&12),.74,.012);
    side=0;
  }
  function cue(kind,g=1,p,source,yaw){
    side=source&&source.actor&&source.actor!==p.id?ear(p,source,yaw):0;
    const tap=(f,t,a,slide=0,voice='sine')=>audio.tone(f,t,g*a,voice,slide);
    const noise=(t,a,f)=>audio.noise(t,g*a,f);
    const play=(name,level)=>effects.play(name,g*level);
    switch(kind){
      case 'hit':noise(.15,.17,490);tap(128,.21,.079,-85);break;
      case 'swing':noise(.23,.14,1420);break;
      case 'loose':noise(.09,.13,2800);tap(455,.24,.045,-250,'triangle');break;
      case 'roll':noise(.38,.095,635);break;
      case 'catch':noise(.59,.11,3370);tap(152,.28,.056,-50,'triangle');break;
      case 'torch':noise(.42,.096,1680);break;
      case 'parry':case 'block':tap(1320,.52,.033,-95);tap(2166,.58,.025,-70);noise(.12,.09,2210);break;
      case 'cast':case 'splash':noise(.33,.13,1840);tap(300,.14,.036,144);break;
      case 'nibble':play('nibble',.34);break;
      case 'gather':
        if(source?.item==='wood'){play('chop',.24);break;}
        if(source?.item==='grain'){play('cut-grain',.36);break;}
        // Generic work still uses the existing cue.
      case 'build':case 'shear':noise(.22,.18,870);tap(160,.18,.055,-63,'triangle');break;
      case 'idea':case 'discover':case 'victory':tap(443,.64,.04);tap(666,.82,.026);break;
      case 'hound':play('hound',.22);break;
      case 'mount':play('nicker',.24);break;
      case 'eat':if(p?.motion==='feed'&&source?.actor===p.id)play('nicker',.23);break;
      case 'whistle':tap(1430,.38,.022,510);tap(1570,.31,.01,450);break;
      case 'horn':tap(185,1.3,.044,11,'triangle');tap(277,.9,.021,14);break;
      case 'bell':case 'dawn':tap(389,1.65,.042);tap(779,1.55,.015);break;
      case 'take':
        if(source?.item==='wood'){play('timber',.29);break;}
        if(source?.item==='grain'){play('grain',.34);break;}
        if(source?.item==='fish'){play('fish',.27);break;}
      case 'coin':case 'equip':tap(1055,.12,.032,230);tap(1571,.24,.018,-20);break;
      case 'page':noise(.097,.055,1260);tap(292,.11,.02,-96);break;
      case 'refuse':tap(159,.23,.036,-65,'triangle');break;
    }
    side=0;
  }
  function stepOnFoot(w,p,dt,now){
    const last=lastFoot;
    lastFoot={x:p.x,z:p.z,at:now,moved:last?.moved??now,swimming:p.swimming};
    if(!last||last.swimming!==p.swimming||now-last.at>250||!(dt>0&&dt<=.25)){
      walked=0;return;
    }
    const moved=distance(last,p);
    if(moved>p.speed*.25){walked=0;return;}
    if(moved<.001){
      if(now-lastFoot.moved>250)walked=0;
      return;
    }
    lastFoot.moved=now;
    walked+=moved;
    if(walked<(p.swimming?1.28:1))return;
    walked=0;
    if(p.swimming)cue('splash',.36);
    else effects.play('foot-'+contactSurface(w,p),.28);
  }
  function stepWorld(w,p,dt,now,yaw,map=false){
    const sea=atSea(p.x),ship=w.ships[p.aboard],inside=hallAt(p.x);
    if(map){
      const ids=new Set();
      for(const q of players(w)){
        const riding=q.motion==='cart',speed=riding?CART_PACE:q.mounted?q.speed:q.horseDue?q.horse.speed:0,point=riding||q.mounted?q:q.horse;
        if(!point||distance(p,point)>=24)continue;
        ids.add(q.id);
        const feet=mapContacts.take(q.id,point,speed,dt,now);
        if(feet)hoof(w,p,point,yaw,hoofCount(feet),feet);
      }
      mapContacts.retain(ids);
    }else mapContacts.clear();
    if(!ship&&!p.cart&&!peaceful(w)&&settings.get('warnings')==='1'&&settings.get('sound')==='1'){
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
      walked=0;lastFoot=null;
    }else if(!p.mounted&&Number.isFinite(p.speed)&&p.speed>.3&&!(p.motion==='roll'&&p.until>w.tick))stepOnFoot(w,p,dt,now);
    else{walked=0;lastFoot=null;}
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
  return {cue,stepWorld,hoof,reset,unlock:()=>audio.unlock(),
    hold(){held=true;effects.stop();mapContacts.clear();walked=0;lastFoot=null;audio.hold();},
    release(){held=false;audio.release();}};
}
