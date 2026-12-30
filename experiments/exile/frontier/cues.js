// The score follows the shared music switch. Effects use the game sound switch.
import { sound } from '../../kit/audio.js';
import { mulberry32 } from '../../kit/seed.js';
import { foley } from './foley.js';
import { dialogueVoice } from './dialogue-voice.js';
import { mountCycle, mountPhase } from './art/equitation.js';
import { jaySites } from './nature-sites.js';
import { atSea, seaFlow, seaAt, seaFloor, PIER_HEIGHT } from './tidewater.js';
import { distance, bank, hallAt, depth, onBridge, roadDistance, BUILDINGS } from './valley.js';
import { millPower } from './millrace.js';
import { warning } from './defence.js';
import { CART_PACE, peaceful, players } from './mechanics.js';

const fires=BUILDINGS.filter(b=>b.kind==='campfire');
const mill=BUILDINGS.find(b=>b.kind==='mill');
// A receipt may list several of the same item at once. Allow unlike
// materials, local actions and distant actions to sound independently.
const gaps={page:.09,refuse:.19,coin:.09,equip:.09,timber:.11,grain:.11,fish:.11,
  chop:.11,'cut-grain':.11,gather:.11,build:.11,shear:.11};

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

export function footfalls(){
  const random=mulberry32(16381);
  let walked=0,stride=1,next=0,lastFoot=null;
  function clear(){walked=next=0;stride=1;lastFoot=null;}
  function take(w,p,dt,now){
    if(p.mounted||p.cart||!Number.isFinite(p.speed)||p.speed<=.3||p.motion==='roll'&&p.until>w.tick)return clear();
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
    // A faster traveller lengthens their stride. Count only movement we
    // actually saw and never replay several footfalls on a delayed frame.
    const rate=p.swimming?1.5:Math.min(3.18,1.4+.23*p.speed);
    walked+=moved*rate/Math.max(1.1,p.speed);
    if(walked<stride)return;
    walked=Math.min(.2,walked-stride);
    if(now<next)return; // Consecutive snapshots can arrive in a burst.
    next=now+235;
    stride=.89+random()*.22;
    return p.swimming?{kind:'splash',level:.079}:
      {kind:'foot-'+contactSurface(w,p),level:.064+Math.min(.042,p.speed*.0055)};
  }
  return {take,clear};
}

export function cues(settings){
  // A sound keeps its own direction until its tail ends. Never move an
  // existing panner to play a second note. The kit owns pause and mute.
  const lanes=new Map(),recent=new Map();
  const random=mulberry32(94109);
  let side=0;
  function outlet(){
    const ctx=audio.ctx;
    const pan=side&&ctx.createStereoPanner&&settings.get('stereo')==='1'?side:0;
    if(!lanes.has(pan)){
      const lane=pan?ctx.createStereoPanner():ctx.createGain();
      if(pan)lane.pan.value=pan/8;
      lane.connect(ctx.destination);lanes.set(pan,lane);
    }
    return lanes.get(pan);
  }
  const audio=sound({on:()=>settings.get('sound')==='1',dest:outlet,setup:ctx=>effects.loadCalls(ctx),music:{preset:'river',volume:.26,seed:4881}});
  let held=false,restored=false;
  const enabled=()=>!held&&!globalThis.document?.hidden&&settings.get('sound')==='1';
  const effects=foley({context:()=>audio.ctx,destination:outlet,enabled});
  const speech=dialogueVoice({context:()=>audio.ctx,enabled:()=>enabled()&&settings.get('voices')==='1'});
  let next=0,nextHull=0;
  const mapContacts=mapHooves(),steps=footfalls();
  const heard=new Map(),incoming=windups();
  const flow={};
  function silence(){
    // Suspending the context alone would resume an old bell or wind gust.
    // Disconnect all effects, including the centre. The score has its own path.
    speech.hold();effects.stop();
    for(const lane of lanes.values())lane.disconnect();
    lanes.clear();recent.clear();mapContacts.clear();
    steps.clear();next=nextHull=side=0;restored=true;
  }
  function reset(){
    silence();speech.stop();heard.clear();incoming.reset();
  }
  function hoof(w,p,point,yaw,contacts,feet=0,owner=p.id){
    if(!enabled()||restored)return;
    const d=distance(p,point);
    if(d>=24)return;
    if(!(contacts>0))return;
    const surface=contactSurface(w,point),near=1-d/24;
    // Keep the rider's own contact, but mix a travelling party behind it.
    // Nearby peers keep their directional cue; the added distance falloff
    // prevents several moving horses occupying the whole action mix.
    const g=.117*near*(owner===p.id?1:.6*near);
    const front=!!(feet&3)||!feet;
    const hit=(isFront,level,delay=0)=>effects.play('hoof-'+surface+(isFront?'-front':'-hind'),g*level,delay);
    side=ear(p,point,yaw);
    hit(front,contacts>1?.89:1);
    // Diagonal pairs strike almost together. The forefoot bears more load;
    // the hind foot follows and scuffs. A delayed frame cannot replay a stride.
    if(contacts>1)hit(!!(feet&3)&&!(feet&12),.60,.009+random()*.015);
    side=0;
  }
  function cue(kind,g=1,p,source,yaw){
    if(!enabled()||!(g>0)||restored&&source?.seq)return;
    if(kind==='take')kind=source?.item==='wood'?'timber':source?.item==='grain'?'grain':source?.item==='fish'?'fish':'coin';
    if(kind==='gather'&&source?.item==='wood')kind='chop';
    if(kind==='gather'&&source?.item==='grain')kind='cut-grain';
    const other=source?.actor&&source.actor!==p.id;
    if(Object.hasOwn(gaps,kind)&&audio.ctx?.state==='running'){
      const key=other?kind+'-away':kind,now=audio.ctx.currentTime;
      if(now<(recent.get(key)??0))return;
      recent.set(key,now+gaps[kind]);
    }
    side=other?ear(p,source,yaw):0;
    const color=.966+random()*.068,length=.9+random()*.2;
    const tap=(f,t,a,slide=0,voice='sine')=>audio.tone(f*color,t*length,g*a,voice,slide*color);
    const noise=(t,a,f)=>audio.noise(t*length,g*a,f*(.87+random()*.26));
    const play=(name,level)=>effects.play(name,g*level);
    switch(kind){
      case 'hit':play('hit',.18);break;
      case 'swing':play('swing',.19);break;
      case 'loose':noise(.09,.09,2700);tap(455,.19,.034,-250,'triangle');break;
      case 'roll':play('roll',.14);break;
      case 'catch':noise(.47,.076,2890);tap(152,.24,.039,-50,'triangle');break;
      case 'torch':noise(.40,.079,1640);break;
      case 'parry':case 'block':tap(1320,.40,.026,-95);tap(2166,.44,.017,-70);noise(.12,.065,2120);break;
      case 'cast':case 'splash':play('splash',kind==='cast'?.16:.19);break;
      case 'nibble':play('nibble',.25);break;
      case 'chop':play('chop',.17);break;
      case 'cut-grain':play('cut-grain',.19);break;
      case 'gather':case 'build':noise(.19,.11,810);tap(160,.16,.032,-63,'triangle');break;
      case 'shear':play('cut-grain',.14);break;
      case 'idea':case 'discover':case 'victory':tap(443,.54,.031);tap(666,.69,.019);break;
      case 'hound':play('hound',.14);break;
      case 'mount':play('nicker',.15);break;
      case 'eat':if(p?.motion==='feed'&&source?.actor===p.id)play('nicker',.14);break;
      case 'whistle':tap(1430,.33,.016,510);tap(1570,.29,.007,450);break;
      case 'horn':tap(185,1.16,.037,11,'triangle');tap(277,.85,.017,14);break;
      case 'bell':case 'dawn':tap(389,1.31,.034);tap(779,1.17,.012);break;
      case 'timber':play('timber',.17);break;
      case 'grain':play('grain',.19);break;
      case 'fish':play('fish',.18);break;
      case 'coin':play('coin',.115);break;
      case 'equip':play('equip',.105);break;
      case 'page':play('page',.088);break;
      case 'refuse':tap(159,.17,.025,-65,'triangle');break;
    }
    side=0;
  }
  function stepWorld(w,p,dt,now,yaw,map=false){
    if(!enabled())return;
    if(restored){
      restored=false;next=now+220;nextHull=now+520;
      for(const site of jaySites())heard.set(site.id,w.orchard?.[site.id]?.since);
      return;
    }
    const sea=atSea(p.x),ship=w.ships[p.aboard],inside=hallAt(p.x);
    if(map){
      const ids=new Set();
      for(const q of players(w)){
        const riding=q.motion==='cart',speed=riding?CART_PACE:q.mounted?q.speed:q.horseDue?q.horse.speed:0,point=riding||q.mounted?q:q.horse;
        if(!point||distance(p,point)>=24)continue;
        ids.add(q.id);
        const feet=mapContacts.take(q.id,point,speed,dt,now);
        if(feet)hoof(w,p,point,yaw,hoofCount(feet),feet,q.id);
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
        nextHull=now+Math.max(780,2050-p.speed*86)*(.84+random()*.32);
        effects.play('splash',.044+Math.min(.055,p.speed*.004));
        if(Math.abs(ship.turn)>.25||ship.sail>.65)effects.play('creak',.058);
      }
      steps.clear();
    }else{
      const foot=steps.take(w,p,dt,now);
      if(foot)effects.play(foot.kind,foot.level);
    }
    if(!sea&&!inside)for(const site of jaySites()){
      const flight=w.orchard[site.id];
      const range=distance(p,site);
      if(heard.get(site.id)===flight.since||range>18)continue;
      heard.set(site.id,flight.since);
      if(w.tick-flight.since>13)continue;
      side=ear(p,site,yaw);
      const g=1-range/34;
      if(flight.stage==='alarm'){
        audio.noise(.28,.056*g,3100+random()*370);
        audio.tone(1580+random()*180,.23,.013*g,'triangle',-694);
      }
      if(flight.stage==='forage')audio.noise(.30,.029*g,1490+random()*310);
      side=0;
    }
    if(now<next)return;
    const span=1.32+random()*.42;
    next=now+span*1000;
    if(inside)return;
    const rain=w.weather==='rain'||w.weather==='storm';
    const river=!sea&&bank(p.x,p.z,w.seed)<5;
    if(sea){
      seaFlow(w,p.x,p.z,flow);
      const wind=Math.hypot(flow.windX,flow.windZ),island=seaAt(p.x,p.z);
      const close=!!ship||island&&distance(p,island.dock)<12;
      effects.wash(span,(close?.015:.007)+wind*.0009,wind*17+303);
      if(close)effects.wash(span,.006+random()*.008,1580);
    }
    if(!sea){
      for(const fire of fires){
        const heat=1-distance(p,fire)/12;
        if(heat<=0)continue;
        side=ear(p,fire,yaw);
        effects.wash(span,.016*heat,348);
        if(random()<.55)audio.noise(.042+random()*.058,.026*heat,1560+random()*1350);
        side=0;break;
      }
      const near=1-distance(p,mill)/18;
      if(near>0){
        const power=millPower(w);
        if(power?.flow>0){
          side=ear(p,mill,yaw);
          const g=near*Math.sqrt(power.flow);
          effects.wash(span,.029*g,1380);
          if(random()<.68)effects.play('creak',.094*g);
          side=0;
        }
      }
    }
    if(river||rain)effects.wash(span,rain?.017:.011,rain?3700:990);
    if(w.weather==='storm')effects.wash(span,.032,165);
  }
  return {cue,stepWorld,hoof,reset,speech,
    // A fresh gesture can arrive while a menu still pauses the field.
    unlock(){if(!held)restored=false;return audio.unlock();},
    hold(){held=true;silence();audio.hold();},
    release(){held=false;audio.release();}};
}
