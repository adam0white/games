// Authority owns wind-up, collision, guard angle, recovery and damage. The input
// for a stroke is a direction. A player never sends a target or a hit result.
import { exert, watch } from './attendance.js';
import { currentRules } from './rules.js';
import { host, stateChanged } from '../hf/roles.js';
import { unavailable } from './absence.js';
import { seeded } from '../../kit/seed.js';
import { plan } from './interior.js';
import { ARROW_RADIUS, ARROW_STEPS, canThrow, flyBrand, guarding, guardCost, ignite, parryAt, throwBrand } from './defence.js';
import { GRAIN_CART, hallAt, stationPoint, PLACES, distance, bearing, deltaAngle, clamp, depth, findSpace, floorAt, blocked, roll } from './valley.js';
import { hand, skill, gain, wear, give, armorOf } from './progress.js';
import { benefits } from './story/index.js';
import { HZ, playing, passenger, pass, fail, difficulty, peaceful, move, suffer, busy, event, perform, difficultyScale } from './mechanics.js';

const STATS={
  wolf:{name:'Grey wolf',health:34,damage:10,reach:2.15,pace:4.35,wind:.54,recovery:1.22},
  raider:{name:'Toll raider',health:52,damage:15,reach:2.65,pace:3.45,wind:.71,recovery:1.18},
  archer:{name:'Bowman',health:36,damage:12,reach:22,pace:3.2,wind:1.13,recovery:2.4},
  captain:{name:'Banner captain',health:112,damage:23,reach:3.1,pace:3.65,wind:.88,recovery:.98},
};
export const FOE_NAMES=Object.fromEntries(Object.entries(STATS).map(([k,v])=>[k,v.name]));
export const meleeReach=kind=>STATS[kind].reach+.15;
export const MELEE_ARC=.92;
const camps=[[-83,110,'wolf'],[-112,97,'wolf'],[-83,-118,'raider'],[115,51,'archer'],[108,55,'raider'],[73,-74,'wolf'],[114,-85,'captain'],[90,15,'raider'],[-74,-20,'wolf']];
export function spawnFoe(w,kind,x,z,raid=false,multiplier=1){
  const base=STATS[kind];
  const home=findSpace(w,x,z,.52);
  const id='e'+(++w.serial),max=Math.round(base.health*multiplier);
  const e={id,kind,home,...home,yaw:roll(w.seed,id)*6.28,speed:0,health:max,max,raid,
    cooldown:w.tick+12,hitAt:-500,until:0,since:0,motion:'',attack:null,target:'',stuck:0,block:false,swings:0,brand:false,paired:false,returning:false,torch:false};
  w.enemies.push(e);
  return e;
}
const ramPost={x:-103,z:46};
export function populate(w){
  w.enemies=[];w.shots=[];w.fires=[];
  if(!peaceful(w))for(const [x,z,kind] of camps)spawnFoe(w,kind,x,z);
  if(!peaceful(w))for(const site of ['mine','ruins']){
    const den=plan(w.seed,site).stations.find(s=>s.kind==='enemy');
    const at=stationPoint(site,den);
    spawnFoe(w,site==='mine'?'wolf':'captain',at.x,at.z,false,site==='mine'?1.45:1.12);
  }
  const lamb=currentRules(w)?[-103.5,57.75,'sheep']:[-97,53,'sheep'];
  w.herds=[[ramPost.x,currentRules(w)?ramPost.z:48,'sheep'],lamb,[-106,60,'sheep'],[-48,42,'deer'],[-54,43,'deer'],[60,-19,'sheep'],[84,36,'deer'],[129,84,'deer'],[-69,-44,'deer'],[-138,109,'deer'],[-106,-30,'deer'],[-32,-120,'deer']].map(([x,z,kind],i)=>{
    const home=findSpace(w,x,z);
    return {id:'a'+i,...home,home,kind,yaw:roll(w.seed,i)*6.28,speed:0,sheared:0};
  });
}
export function requestDuel(w,p,id){
  if(p.duel && id==='leave'){
    const other=w.players[p.duel];
    if(other)other.duel='';
    p.duel='';event(w,'duel',p,p.title+' called off the bout.');
    return pass();
  }
  const q=Object.hasOwn(w.players,id)&&w.players[id];
  if(peaceful(w))return fail('This is a peaceful valley.');
  if(!q?.online||q===p||q.health<=0||distance(p,q)>6||p.duel||q.duel||w.trial)return fail('Stand near an available companion outside a challenge.');
  if(passenger(p)||passenger(q))return fail('Wait until both travellers finish the trip.');
  if(q.invite?.to===p.id&&q.invite.until>w.tick){
    p.duel=q.id;q.duel=p.id;p.invite=q.invite=null;
    p.duelUntil=q.duelUntil=w.tick+90*HZ;
    p.protectedUntil=q.protectedUntil=w.tick+2*HZ;
    event(w,'duel',p,p.title+' and '+q.title+' agreed to spar. Begin in two seconds.');
    return pass();
  }
  if(p.invite?.until>w.tick)return fail('An invitation is already open.');
  p.invite={to:q.id,until:w.tick+20*HZ};
  event(w,'duel',q,p.title+' invites '+q.title+' to spar for up to 90 seconds. Accept nearby.');
  return pass();
}
// Test the space between two bodies, leaving the endpoints to body collision.
export function clearPath(w,a,b,r=.065){
  const steps=Math.ceil(distance(a,b)/.32);
  for(let i=1;i<steps;i++){
    const t=i/steps;
    if(blocked(w,a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,r))return false;
  }
  return true;
}
const opponents=(w,p)=>p.duel?[w.players[p.duel]].filter(e=>e?.online&&e.health>0):
  w.enemies.filter(e=>e.health>0&&!unavailable(w,e.id));
function nearestCone(w,p,candidates,yaw,range,arc){
  let best,score=Infinity;
  for(const q of candidates){
    const d=distance(p,q),angle=Math.abs(deltaAngle(yaw,bearing(p,q)));
    if(d>range||angle>arc||!clearPath(w,p,q))continue;
    const s=d+angle*range*.7;
    if(s<score){best=q;score=s;}
  }
  return best;
}
const validYaw=(p,a)=>Number.isFinite(a)?clamp(a,-Math.PI*2,Math.PI*2):p.yaw;
export function rollAway(w,p,action){
  if(p.mounted||p.swimming||busy(w,p)||p.stamina<23)return fail('You need firm ground and 23 stamina to roll.');
  p.stamina-=23;p.block=false;
  const yaw=validYaw(p,action.yaw);
  p.yaw=yaw;p.dodgeX=Math.sin(yaw);p.dodgeZ=-Math.cos(yaw);
  perform(w,p,'roll',.5);
  p.protectedUntil=Math.max(p.protectedUntil,w.tick+7);
  event(w,'roll',p,'',p.id);return pass();
}
export const strikeCost=item=>item.kind==='bow'?13:Math.round(8+item.speed*5);
// The sight can preview the same cone. The authority always computes its own
// focus on admission and tests collision again at contact or in flight.
export function strikeAim(w,p,yaw,item=hand(p)){
  const bow=item.kind==='bow',reach=item.reach*(bow&&skill(p,'draw')?1.25:1);
  const focus=nearestCone(w,p,opponents(w,p),yaw,reach+(bow?0:1.4),bow?.19:1.48);
  return {reach,focus};
}
export function strike(w,p,action){
  if(peaceful(w))return fail('No combat in this valley.');
  if(busy(w,p)||p.swimming)return fail('Finish your action on dry ground first.');
  const item=hand(p),bow=item.kind==='bow',cost=strikeCost(item);
  if(bow&&!(p.bag.arrow>0))return fail('Fletch arrows or equip another weapon.');
  if(p.stamina<cost)return fail('Catch your breath.');
  let yaw=validYaw(p,action.yaw);
  const {reach,focus}=strikeAim(w,p,yaw,item);
  if(focus)yaw=bearing(p,focus);
  const counter=p.counterUntil>w.tick,combo=w.tick<=p.chainUntil?(p.combo%3)+1:1;
  const scale=(counter?skill(p,'parry')?2.2:1.58:1)*(combo===3?1.32:1)*(bow&&skill(p,'draw')?1.25:1);
  p.stamina-=cost;p.yaw=yaw;p.combo=combo;p.block=false;p.counterUntil=0;
  if(bow)p.bag.arrow--;
  perform(w,p,bow?'bow':'strike',item.speed);
  p.chainUntil=p.until+10;
  p.attack={at:w.tick+Math.ceil(HZ*item.speed*(bow?.68:.4)),damage:Math.round(item.damage*scale),yaw,
    reach,bow,weapon:item.kind,counter,focus:focus?.id||'',slot:p.worn.hand||'',combo};
  p.contactPhase=(p.attack.at-p.since)/(p.until-p.since);
  event(w,'swing',p,'',p.id,{combo});return pass();
}
function launch(w,from,yaw,target,damage,reach,hostile=false){
  const v=hostile?16:32;
  const y=floorAt(w,from.x,from.z)+(from.mounted?2.3:1.33);
  const t=target?Math.max(distance(from,target)/v,.045):reach/v;
  const goal=target?floorAt(w,target.x,target.z)+(target.kind==='wolf'?.6:1.03):y;
  w.shots.push({id:'s'+(++w.serial),owner:from.id,hostile,x:from.x,z:from.z,y,yaw,damage,
    dx:Math.sin(yaw)*v/HZ,dz:-Math.cos(yaw)*v/HZ,dy:((goal-y)/t+4.9*t)/HZ,until:w.tick+Math.ceil(reach/v*HZ)});
  event(w,'loose',from,'',from.id);
}
function defended(w,p,e){
  if(e?.kind)host(w)?.travellers?.practice(p,'defence',12);
  const t=w.trial;
  if(e?.raid&&t?.id==='raid'&&t.members.includes(p.id))t.points[p.id]++;
}
function woundEnemy(w,e,p,damage,stroke){
  if(e.health>0&&p&&guarding(e,bearing(e,p))){
    if(stroke?.counter||['axe','hammer'].includes(stroke?.weapon)){
      e.block=false;e.guardEnd=0;
      perform(w,e,'hit',.54);
      event(w,'parry',e,'Guard broken.',e.id);
    }else{
      damage=Math.ceil(damage*.27);
      event(w,'block',e,'Flank the captain or break the guard with an axe.',e.id);
    }
  }
  if(e.health<=0)return;
  exert(w,e,'hit',Math.min(damage,e.health)/e.max);
  e.health=Math.max(0,e.health-damage);e.hitAt=w.tick;
  if(p){e.target=p.id;defended(w,p,e);}
  event(w,'hit',e,'',e.id,{amount:Math.round(damage)});
  if(e.health>0)return;
  e.block=false;e.attack=null;e.speed=0;perform(w,e,'fall',2);
  e.returnAt=w.tick+w.dayLength;
  if(!p)return;
  p.stats.kills++;gain(p,e.kind==='captain'?19:8,'guard');
  const loot=e.kind==='wolf'?{wool:1}:e.kind==='archer'?{arrow:6,coin:5}:e.kind==='captain'?{glass:1,iron:2,coin:12}:{coin:5,iron:1};
  give(p.bag,loot);
  event(w,'victory',p,FOE_NAMES[e.kind]+' defeated.',p.id,{loot});
}
function hurt(w,p,from,damage,angle){
  if(p.protectedUntil>w.tick||p.health<=0)return;
  if(guarding(p,angle)){
    if(parryAt(p,w.tick)){
      p.counterUntil=w.tick+HZ;p.stamina=Math.min(100,p.stamina+12);
      if(from&&distance(p,from)<4){
        from.attack=null;
        perform(w,from,'hit',.65);
      }
      defended(w,p,from);event(w,'parry',p,'Riposte!',p.id);
      return 'parry';
    }
    const cost=guardCost(p,damage);
    if(p.stamina>=cost){
      p.stamina-=cost;defended(w,p,from);event(w,'block',p,'',p.id);return;
    }
    p.stamina=0;p.block=false;
  }
  const reduction=armorOf(p).protection*.58+benefits(p.story).guard;
  const taken=Math.max(2,Math.round(damage-reduction));
  wear(p,'body',2);
  suffer(w,p,taken,STATS[from?.kind]?.name||'a bout');
  if(p.health>0&&p.work){p.work=null;perform(w,p,'hit',.4);}
}
function release(w,p){
  const a=p.attack;
  if(!a||w.tick<a.at)return;
  p.attack=null;
  const targets=opponents(w,p);
  if(a.bow){
    const focus=targets.find(q=>q.id===a.focus);
    launch(w,p,a.yaw,focus,a.damage,a.reach);
  }else{
    const q=nearestCone(w,p,targets,a.yaw,a.reach,.97);
    if(q&&Math.abs(floorAt(w,p.x,p.z)-floorAt(w,q.x,q.z))<2.2){
      if(q.kind)woundEnemy(w,q,p,a.damage,a);
      else hurt(w,q,p,a.damage,bearing(q,p));
    }else return;
  }
  if(p.worn.hand===a.slot)wear(p,'hand');
}
function fly(w,s,party){
  if(s.brand)return flyBrand(w,s,party);
  const owner=s.hostile?w.enemies.find(e=>e.id===s.owner):w.players[s.owner];
  if(!s.hostile&&(!owner?.online||owner.health<=0))return false;
  const targets=s.hostile?party:opponents(w,owner);
  for(let i=0;i<ARROW_STEPS;i++){
    s.x+=s.dx/ARROW_STEPS;s.z+=s.dz/ARROW_STEPS;s.y+=s.dy/ARROW_STEPS;
    const h=floorAt(w,s.x,s.z);
    if(s.y<h||s.y<h+2.2&&blocked(w,s.x,s.z,.015))return false;
    for(const q of targets){
      const height=q.kind==='wolf'?1.1:q.mounted?3:1.96;
      if(distance(q,s)>ARROW_RADIUS||s.y>h+height)continue;
      if(q.kind)woundEnemy(w,q,owner,s.damage);
      else hurt(w,q,owner,s.damage,s.yaw+Math.PI);
      return false;
    }
  }
  s.dy-=9.8/(HZ*HZ);
  return s.until>w.tick;
}
// A direct course in the open. Near a wall, probe both sides for the clearest
// tangent, then keep the chosen side until the obstruction ends.
function approach(w,e,goal,pace,reverse=false){
  const a=bearing(e,goal)+(reverse?Math.PI:0),sign=e.side||((Number(e.id.slice(1))%2)*2-1);
  e.yaw=a;
  for(const angle of [0,.6*sign,1.2*sign,1.66*sign,-.65*sign,-1.42*sign,2.18*sign]){
    const yaw=a+angle,x=Math.sin(yaw),z=-Math.cos(yaw);
    if(blocked(w,e.x+x*.64,e.z+z*.64,.35)||depth(w,e.x+x*.55,e.z+z*.55)>.65)continue;
    if(!move(w,e,x*pace/HZ,z*pace/HZ))continue;
    exert(w,e,'stride',pace/3.5);
    e.yaw=yaw;e.speed=pace;e.side=Math.sign(angle);e.stuck=0;return;
  }
  e.speed=0;e.stuck++;
}
function nearest(list,pt,limit){
  let d=limit,best;
  for(const item of list){const dist=distance(item,pt);if(dist<d){best=item;d=dist;}}
  return best;
}
function windUp(w,e,target,wind,recovery,damage,flags={}){
  exert(w,e,'strike');
  const at=w.tick+Math.ceil(HZ*wind);
  e.brand=!!flags.brand;e.paired=!!flags.paired;e.returning=!!flags.returning;e.block=false;
  perform(w,e,e.kind==='archer'&&target!=='cart'?'bow':'strike',wind+recovery);
  e.contactPhase=(at-w.tick)/(e.until-e.since);
  e.attack={target,at,yaw:e.yaw,damage,...flags};
  event(w,'windup',e,'',e.id,{target});
}
function impact(w,e,party,spec,bow){
  const a=e.attack;
  e.attack=null;
  if(a.target==='fire'){
    if(w.trial?.id==='raid')throwBrand(w,e);
    return;
  }
  if(a.target==='cart'){
    if(w.trial?.id==='raid'&&distance(e,GRAIN_CART)<3.8)ignite(w,e);
    return;
  }
  const q=party.find(p=>p.id===a.target);
  if(!q||!clearPath(w,e,q))return;
  if(bow){
    if(distance(e,q)<spec.reach+3)launch(w,e,a.yaw,q,a.damage,spec.reach+3,true);
    return;
  }
  // The first attack cannot track a sidestep. A captain can redirect the
  // announced second stroke once, at its start. A clean parry cancels it.
  const d=distance(q,e),angle=deltaAngle(a.yaw,bearing(e,q));
  const hit=d<meleeReach(e.kind)&&Math.abs(angle)<MELEE_ARC;
  if(hit&&hurt(w,q,e,a.damage,bearing(q,e))==='parry')return;
  if(a.paired&&q.health>0&&d<spec.reach+1){
    e.yaw+=clamp(angle,-1.18,1.18);
    windUp(w,e,q.id,.59,.46,Math.ceil(a.damage*.72),{returning:true});
    e.cooldown=e.until+Math.round(HZ*(watch(w,e)?.recovery??1));
  }else if(e.kind==='captain'){
    e.guardEnd=e.cooldown-2;e.guardYaw=a.yaw;
  }
}
function ai(w,e,party){
  const spec=STATS[e.kind],bow=e.kind==='archer';
  e.speed=0;
  if(e.health<=0){
    if(!e.raid&&e.returnAt!=null&&e.returnAt<=w.tick&&!nearest(party,e.home,14)){
      Object.assign(e,e.home,{health:e.max,target:''});
      if(e.kind!=='wolf'&&unavailable(w,e.id))stateChanged(w);
    }
    return;
  }
  if(e.attack&&w.tick>=e.attack.at)impact(w,e,party,spec,bow);
  if(busy(w,e))return;
  e.brand=e.returning=e.paired=e.block=false;
  const guard=watch(w,e);
  if(guard?.pause){e.target='';return;}
  let mark=nearest(party,e,e.raid?(e.torch?3.45:bow?23:7):guard?.range??18);
  if(e.torch&&!mark&&canThrow(w,e)){
    e.yaw=bearing(e,GRAIN_CART);e.target='fire';
    if(w.tick>=e.cooldown){
      windUp(w,e,'fire',.98,.44,8,{brand:true});
      e.cooldown=e.until+Math.round(3*HZ*(guard?.recovery??1));
    }
    return;
  }
  if(!e.raid&&mark&&(distance(mark,e.home)>27||distance(mark,PLACES.camp)<18))mark=null;
  if(mark&&hallAt(e.x)&&(distance(mark,e.home)>9.6||!clearPath(w,e,mark)))mark=null;
  if(guard?.asleep||guard?.rest&&!e.raid){
    if(mark&&clearPath(w,e,mark))exert(w,e,'alarm');
    else mark=null;
    if(guard.asleep){e.target='';return;}
  }
  if(!mark&&!e.raid){
    e.target='';
    if(distance(e,e.home)>1.4)approach(w,e,e.home,2);
    return;
  }
  const goal=mark||GRAIN_CART;
  const d=distance(e,goal);
  e.yaw=bearing(e,goal);e.target=mark?.id||'cart';
  if(mark&&e.kind==='captain'&&w.tick<e.guardEnd&&d<4.9){
    // The shield covers the line of the completed stroke. Turning to follow
    // the attacker every tick would make it impossible to circle the guard.
    if(d<2.64&&Math.abs(deltaAngle(e.guardYaw,e.yaw))<.94)approach(w,e,mark,1.28,true);
    e.yaw=e.guardYaw;e.block=true;
    return;
  }
  if(d>(mark?spec.reach-.18:3.3)||mark&&!clearPath(w,e,mark)){
    approach(w,e,goal,spec.pace*(w.difficulty==='iron'?1.12:1)*(guard?.pace??1));return;
  }
  if(w.tick<e.cooldown)return;
  const scale=mark?difficultyScale(w,mark):1;
  const wind=Math.max(.4,spec.wind/scale);
  const paired=!!mark&&e.kind==='captain'&&++e.swings%2===1;
  windUp(w,e,e.target,wind,.37,Math.round(spec.damage*difficulty(w).damage*scale),{paired});
  e.cooldown=e.until+Math.round(HZ*spec.recovery/scale*(guard?.recovery??1));
}
export const odaLamb=a=>a.kind==='sheep'&&a.id==='a1';
const HERD_STEP=6;
// The flock is public. Only a traveller's position and movement can draw
// the lamb over. A rider or a runner takes precedence over a quiet visitor.
function visitLamb(w,a,party){
  let visitor,alarm=false,range=Infinity;
  for(const p of party){
    const d=distance(a,p),startled=p.mounted||p.speed>5;
    if(d>(startled?4:p.speed>.4?3.5:6)||!startled&&distance(p,a.home)>8)continue;
    if(alarm&&!startled)continue;
    if(visitor&&alarm===startled&&(d>range||d===range&&p.id>visitor.id))continue;
    if(!clearPath(w,a,p,.39))continue;
    visitor=p;alarm=startled;range=d;
  }
  if(!visitor){
    // Graze by the cottage between visits, within earshot of Oda.
    const angle=roll(w.seed,Math.floor(w.tick/(HZ*4)),a.id)*Math.PI*2;
    const grass={x:a.home.x+1.2*Math.sin(angle),z:a.home.z+1.2*Math.cos(angle)};
    a.speed=distance(a,grass)>.22?.65:0;
    if(a.speed)a.yaw=bearing(a,grass);
  }else if(alarm){
    a.yaw=bearing(visitor,a);
    a.speed=range<3.25&&distance(a,a.home)<7?3.2:0;
  }else{
    // From the front, come round the shield to the free sleeve.
    if(visitor.speed<.4&&Math.abs(deltaAngle(visitor.yaw,bearing(visitor,a)))<1){
      const side=visitor.yaw+.86;
      const sleeve={x:visitor.x+Math.sin(side),z:visitor.z-Math.cos(side)};
      const gap=distance(a,sleeve);
      if(gap>.04&&!blocked(w,sleeve.x,sleeve.z,.39)&&clearPath(w,a,sleeve,.39)){
        a.yaw=bearing(a,sleeve);a.speed=Math.min(2.3,gap*HZ/HERD_STEP);return;
      }
    }
    a.yaw=bearing(a,visitor);
    // Leave a metre between bodies so the muzzle reaches the sleeve.
    a.speed=range<1.06?0:Math.min(2.3,(range-1)*HZ/HERD_STEP);
  }
}
// An animal chooses its own time to move. Remember only the current
// choice. A reopened world can derive it from the animal and the clock.
const grazing=new WeakMap();
function graze(w,a){
  const period=4*HZ;
  let g=grazing.get(a);
  if(!g||g.seed!==w.seed||g.id!==a.id){
    const key=w.seed+'|'+a.id+'|graze|';
    g={seed:w.seed,id:a.id,key,phase:Math.floor(seeded(key+'phase')()*period)};
    grazing.set(a,g);
  }
  const slot=Math.floor((w.tick+g.phase)/period);
  if(g.slot!==slot){
    const draw=seeded(g.key+slot);
    g.slot=slot;g.walk=draw()>.57;g.yaw=draw()*Math.PI*2;
  }
  a.speed=g.walk?.65:0;
  if(a.speed)a.yaw+=clamp(deltaAngle(a.yaw,g.yaw),-.72,.72);
}
function wildlife(w,party){
  for(const a of w.herds){
    if(a.kind==='boar')continue;
    if(w.tick%HERD_STEP===0){
      const p=a.kind==='deer'&&nearest(party,a,9);
      if(p){
        a.yaw=bearing(p,a);a.speed=6.3;
      }else if(odaLamb(a)){
        visitLamb(w,a,party);
      }else if(distance(a,a.home)>8){
        a.speed=1.7;a.yaw=bearing(a,a.home);
      }else if(w.version>=10){
        graze(w,a);
      }else{
        const r=roll(a.id,w.seed,Math.floor(w.tick/(HZ*4)));
        a.speed=r>.57?.65:0;
        if(a.speed)a.yaw=r*23;
      }
    }
    if(!a.speed)continue;
    const x=Math.sin(a.yaw)*a.speed/HZ,z=-Math.cos(a.yaw)*a.speed/HZ;
    // Let the ram pause at the edge of the grass beside the mine road.
    if(a.id==='a0'&&currentRules(w)&&distance({x:a.x+x,z:a.z+z},ramPost)>Math.max(1.25,distance(a,ramPost))){
      a.speed=0;continue;
    }
    if(depth(w,a.x+x,a.z+z)>.2||!move(w,a,x,z,.39)){a.speed=0;a.yaw+=1;}
  }
}
export function combatStep(w){
  const party=playing(w);
  wildlife(w,party);
  if(peaceful(w))return;
  for(const p of party)release(w,p);
  for(const e of w.enemies)ai(w,e,party);
  if(w.shots.length)w.shots=w.shots.filter(s=>fly(w,s,party));
  if(w.fires.length)w.fires=w.fires.filter(f=>{
    for(const p of party)if(distance(p,f)<1.32){
      if(skill(p,'veteran')&&busy(w,p)&&p.motion==='roll')return false;
      if(w.tick%HZ===0)suffer(w,p,4,'a burning torch');
    }
    if(f.until>w.tick&&w.tick%HZ===0&&w.trial?.id==='raid')w.trial.integrity=Math.max(0,w.trial.integrity-.6);
    return f.until>w.tick;
  });
  if(w.built.tower&&w.tick%Math.ceil(30/w.built.tower)===0){
    const target=nearest(w.enemies.filter(e=>e.health>0&&!unavailable(w,e.id)),PLACES.camp,16+w.built.tower*2);
    if(target){
      woundEnemy(w,target,null,12);
      event(w,'volley',PLACES.camp,'','',{to:target.id});
    }
  }
}
