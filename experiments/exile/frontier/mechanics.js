// All gameplay times are ticks. Only clients read performance.now().
import { host, stateChanged } from '../hf/roles.js';
import { currentRules, learningRules } from './rules.js';
import { passSow } from './boar-charge.js';
import { stride, riverSafety, rainRate } from './training.js';
import { approachHorse, saddleDistance } from './horse-path.js';
import { atSea, seaAt } from './tidewater.js';
import { grade, toward } from '../../kit/curve.js';
import { hallAt, OFFSETS, clamp, floorAt, depth, blocked, crossedTent, slideAlong, slideAtTent, distance, deltaAngle, SPAWN, PLACES, findSpace } from './valley.js';
import { gain, armorOf, skill } from './progress.js';
import { benefits } from './story/index.js';
export const HZ=20;
export const CART_PACE=24; // metres per second on the surveyed road
export const DAY_LENGTH=HZ*300;
export const PARTY_DAY=DAY_LENGTH*2;
export const DIFFICULTIES={
  hearth:{name:'Hearth',peace:true,needs:.28,damage:0,days:'No combat. Rest by a fire to warm up and eat.'},
  winter:{name:'Long winter',peace:true,needs:1.42,damage:1,days:'No combat. Winter opens the year. Food, shelter and floods matter.'},
  road:{name:'The road',peace:false,needs:.75,damage:1,days:'Wildlife, outlaws and changing seasons. Towns remain safe.'},
  iron:{name:'Iron oath',peace:false,needs:1.25,damage:1.38,days:'Fast attacks, lean supplies, more expensive decisions.'},
};
export const difficulty=w=>DIFFICULTIES[w.difficulty];
export const peaceful=w=>difficulty(w).peace;
export const players=w=>Object.values(w.players).filter(p=>p.online);
export const crossing=p=>p.motion==='ferry'||p.motion==='tow';
// Peers see the motion and due tick, never another player's ticket.
export const passenger=p=>p.motion==='cart'||crossing(p);
// A fall ends a trip and starts a recovery on the same tick. Hosts need
// to commit the first fare even while a second pickup is pending.
// Only the host can see a lesson. A tool stays paid when the lesson
// ends early, but a return must preserve who actually worked together.
export const pendingWork=(p,w)=>p.health<=0?'pickup':passenger(p)?p.motion:p.work?.build?'building':
  w?.hf&&host(w)?.travellers?.inLesson(p.id)?'lesson':'';
// Passengers cannot fight, attract a pursuit or catch a bystander’s arrow.
export const playing=w=>players(w).filter(p=>p.health>0&&!passenger(p));
export const hour=w=>(8+24*w.dayTime/w.dayLength)%24;
// Convert ticks directly. Rounding a fractional hour a second time can
// leave the HUD a minute behind the notice board at an exact departure.
export function clockAt(w,tick){
  const minutes=(480+Math.floor(1440*(tick%w.dayLength)/w.dayLength))%1440;
  return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}
export const clockText=w=>clockAt(w,w.dayTime);
export const light=w=>clamp(.5+.68*Math.sin((hour(w)-6)*Math.PI/12),.03,1);
export const RUN_LIGHT=.37;
export const nightRun=w=>w.season!=='winter'&&w.weather!=='storm'&&w.weather!=='snow'&&light(w)<RUN_LIGHT;
export const busy=(w,p)=>p.until>w.tick;
// The same night settlement supplies the preview and the authority's wake-up.
export const restFood=(w,house=w.built.house)=>w.difficulty==='hearth'?0:house?10:18;
export function restRecovery(w,p){
  const cost=restFood(w),food=currentRules(w)?Math.max(0,p.hunger-p.foodDue):p.hunger;
  return {hunger:cost?Math.max(1,food-cost):food,
    health:Math.min(100,p.health+26+w.built.house*12+w.built.clinic*8)};
}
// A night offers at most eight hours for sleep. In the party preview,
// round the upper bound to half hours so a vote stays readable.
export const sleepTicks=(ticks,length=DAY_LENGTH)=>Math.min(ticks,length/3);
export function restReading(w,p){
  const after=restRecovery(w,p);
  const reading={food:[Math.ceil(p.hunger),Math.ceil(after.hunger)],
    health:[Math.ceil(p.health),Math.ceil(after.health)]};
  if(w.lived===1){
    const ticks=sleepTicks(w.dayLength-w.dayTime,w.dayLength),halfHour=w.dayLength/48;
    reading.sleep=ticks<halfHour?0:30*Math.ceil(ticks/halfHour);
  }
  return reading;
}

export function event(w,kind,point,text='',actor='',extra={}){
  const item={seq:++w.seq,t:w.tick,kind,x:point.x,z:point.z,text,actor,...extra};
  w.events.push(item);
  if(w.events.length>28)w.events.shift();
  return item;
}
export const pass=(message='',fields={})=>({ok:true,message,...fields});
export const fail=message=>({ok:false,message});
export function perform(w,p,name,seconds){
  p.motion=name;p.since=w.tick;p.until=w.tick+Math.ceil(seconds*HZ);
}
export function move(w,body,dx,dz,r=.34,walk=false){
  if(!dx&&!dz)return false;
  const x=body.x,z=body.z;
  const hit=crossedTent(w,x,z,dx,dz,r);
  if(hit&&walk)slideAlong(w,body,dx,dz,r,hit);
  else if(!hit&&!blocked(w,x+dx,z+dz,r)){body.x+=dx;body.z+=dz;}
  else if(dx&&!blocked(w,x+dx,z,r)&&!crossedTent(w,x,z,dx,0,r))body.x+=dx;
  else if(dz&&!blocked(w,x,z+dz,r)&&!crossedTent(w,x,z,0,dz,r))body.z+=dz;
  return x!==body.x||z!==body.z;
}
// Normalize intent once on admission. A client supplies no position, time delta,
// hit result or currency. The same normalized intent drives prediction and authority.
export function intent(input={}){
  const finite=x=>Number.isFinite(x)?clamp(x,-1,1):0;
  const x=finite(input?.x),z=finite(input?.z),n=Math.max(1,Math.hypot(x,z));
  return {x:x/n,z:z/n,yaw:Number.isFinite(input?.yaw)?clamp(input.yaw,-Math.PI*2,Math.PI*2):0,
    sprint:input?.sprint===true,block:input?.block===true,aim:input?.aim===true};
}
export const travelPace=(p,riding)=>(riding?(skill(p,'rider')?12.5:10):4.75)*stride(p,riding);
const TAU=2*Math.PI, TURN_EPSILON=1e-12;
// A recorded direction can lose the sign of zero in JSON. At a reversal
// atan2 then switches between ±π. Choose one side, including roundoff,
// so a guard still faces the same attack after the journey is replayed.
function heroTurn(from,to){
  const d=(to-from)%TAU;
  if(Math.abs(Math.abs(d)-Math.PI)<=TURN_EPSILON)return Math.PI;
  return Math.abs(d)>Math.PI?d-Math.sign(d)*TAU:d;
}
export function moveHero(w,p,input){
  const m=input||intent({yaw:p.yaw});
  const inAction=busy(w,p);
  const rolling=inAction&&p.motion==='roll';
  const fighting=inAction&&['strike','bow','hit','parry'].includes(p.motion);
  const dir=Math.hypot(m.x,m.z);
  if(p.motion==='warm'&&(dir||m.block||m.aim))p.motion='';
  if(p.recovering&&(dir>.001||m.block||m.aim))delete p.recovering;
  const water=depth(w,p.x,p.z);
  const swimming=water>.84;
  p.swimming=swimming;p.sailing=swimming&&!!w.built.boat;
  if(swimming&&!p.sailing)p.wetness=1;
  if(swimming&&p.mounted){p.mounted=false;p.horse=findSpace(w,p.x,p.z);}
  if(m.block&&!inAction&&!swimming&&!p.mounted&&p.stamina>3){
    if(!p.block)p.guardSince=w.tick;
    p.block=true;
  } else p.block=false;
  if(inAction&&!fighting&&!rolling){p.speed=0;return;}
  const wantingRun=m.sprint&&!p.block&&!swimming&&!m.aim&&dir>0&&p.stamina>4;
  const rider=p.mounted;
  const crossingSkill=water>0&&riverSafety(p);
  const wading=crossingSkill&&!swimming&&!rider&&skill(p,'veteran');
  const stroke=crossingSkill&&swimming&&skill(p,'draw');
  const base=travelPace(p,rider)*(wading?1.1:1);
  const speed=rolling?9.6:(swimming?(p.sailing?7.4*(stroke?1.05:1):2.65*(stroke?1.1:1)):
    base*(p.block?.46:m.aim?.54:wantingRun?1.59:1)*(fighting?.26:1)*(p.hunger<15||p.warmth<12?.75:1));
  const dx=(rolling?p.dodgeX:m.x)*speed/HZ,dz=(rolling?p.dodgeZ:m.z)*speed/HZ;
  const x=p.x,z=p.z;
  let climb=0;
  if(dx||dz){
    const up=floorAt(w,x+dx,z+dz)-floorAt(w,x,z);
    const slope=up/Math.max(.001,Math.hypot(dx,dz));
    climb=slope>.7&&!swimming&&up<.8&&!rider?1:0;
    const factor=climb&&p.stamina<2&&!skill(p,'guide')?.16:clamp(1-.4*Math.max(0,slope),.42,1);
    const free=p.health>0&&!inAction&&!rider&&!swimming&&!p.duel&&!p.attack&&!m.block&&!m.aim;
    const r=rider?.57:.34,stepped=move(w,p,dx*factor,dz*factor,r,free);
    if(learningRules(w)){
      if(!stepped&&free&&!currentRules(w))slideAtTent(w,p,dx*factor,dz*factor,r);
      passSow(w,p,x,z,rider);
    }
  }
  p.speed=Math.hypot(p.x-x,p.z-z)*HZ;
  p.climb=!!climb;
  if(!inAction){
    const target=(m.aim||m.block||!dir)?m.yaw:Math.atan2(m.x,-m.z);
    const fresh=learningRules(w);
    if(dir||m.aim||m.block)p.yaw+=(fresh?heroTurn(p.yaw,target):deltaAngle(p.yaw,target))*.48;
    if(!Number.isFinite(p.yaw))p.yaw=0;
    if(Math.abs(p.yaw)>TAU-(fresh?TURN_EPSILON:0))p.yaw=fresh?heroTurn(0,p.yaw):deltaAngle(0,p.yaw);
  }
  if(rider){p.horse.x=p.x;p.horse.z=p.z;}
  const wind=skill(p,'wind')?.65:1;
  // The Watch teaches crossings as well as defence. The cost stays
  // positive even with all three guard ranks and the Wind talent.
  const crossing=swimming&&!p.sailing?6*wind*(w.lived?1-.1*benefits(p.story).guard:1):0;
  const effort=(wantingRun?(rider?3:8)*wind:0)+crossing+(climb&&!skill(p,'guide')?4:0);
  if(!inAction)p.stamina=clamp(p.stamina+(effort?-effort:p.block?2:14)/HZ,0,100);
}
export function whistle(w,p){
  if(p.mounted||p.swimming||p.block||hallAt(p.x)||atSea(p.x))return fail('Call your horse from open ground.');
  if(p.horseDue)return fail('You already called your horse.');
  const d=distance(p,p.horse);
  if(d<=saddleDistance)return fail('Your horse is beside you. Mount when ready.');
  p.horseDue=w.tick+Math.ceil(HZ*(10+d*.36));p.horsePath=[];p.horseDetour=true;
  event(w,'whistle',p,'',p.id);
  return pass('You called your horse.');
}
export function endHorseCall(p,interrupted=false){
  p.horseDue=0;
  // An interrupted legacy call kept its last speed and waypoints.
  if(interrupted&&!p.horseDetour)return;
  p.horsePath=[];p.horse.speed=0;delete p.horseDetour;
}
export function mount(w,p){
  if(hallAt(p.x))return fail('Your horse waits outside.');
  if(busy(w,p)||p.block||p.swimming)return fail('Find dry ground and finish your action first.');
  if(p.mounted){
    p.mounted=false;
    p.horse=findSpace(w,p.x+Math.cos(p.yaw)*1.5,p.z+Math.sin(p.yaw)*1.5,.65);
    event(w,'dismount',p,'',p.id);
    return pass('Dismounted.');
  }
  if(distance(p,p.horse)>saddleDistance)return fail(p.horseDue?'Your horse is too far away to mount.':'Press H to call your horse.');
  if(blocked(w,p.x,p.z,.58))return fail('Step clear to mount.');
  endHorseCall(p);p.mounted=true;p.horse={x:p.x,z:p.z};
  event(w,'mount',p,'',p.id);return pass('In the saddle.');
}
export function suffer(w,p,amount,cause){
  if(p.health<=0||w.tick<p.protectedUntil||amount<=0)return;
  if(p.duel){
    const opponent=w.players[p.duel];
    if(p.health<=amount){
      if(opponent) {
        opponent.duel='';opponent.stats.duels++;
        opponent.health=Math.max(opponent.health,50);
        if(!opponent.duelled.includes(p.id)){opponent.duelled.push(p.id);gain(opponent,9,'duel');}
      }
      p.health=50;p.duel='';p.protectedUntil=w.tick+HZ*5;
      event(w,'victory',p,(opponent?.title||'Your opponent')+' won the bout.');
      return;
    }
  }
  if(p.recovering)delete p.recovering;
  if(p.motion==='warm')p.motion='';
  p.health=Math.max(w.difficulty==='hearth'?1:0,p.health-amount);
  p.hitAt=w.tick;
  if(currentRules(w))p.fireTicks=0;
  event(w,'hit',p,'',p.id,{amount:Math.round(amount)});
  if(p.health>0)return;
  settleSteps(w,p);
  if(p.cart)settleCart(w,p);
  p.stats.falls++;
  p.downUntil=w.tick+HZ*9;p.mounted=false;p.block=false;p.work=null;p.attack=null;p.speed=0;
  perform(w,p,'fall',9);
  event(w,'fall',p,p.title+' fell to '+cause+'. Give aid or return to camp.',p.id);
}
export function openSlip(p){
  const s=p.tradeSlip;
  return s&&!s.finished&&!s.split?s:null;
}
// The driver holds the fare until arrival. At an early stop, pay the
// fraction already travelled, rounded up to the next whole crown.
export function cartCost(w,p,at=w.tick){
  const c=p.cart;
  return Math.ceil(c.fare*((c.paused??at)-p.since)/(p.until-p.since));
}
export function settleCart(w,p,at=w.tick){
  const paid=cartCost(w,p,at),refund=p.cart.fare-paid;
  p.bag.coin+=refund;w.market.camp.coin+=paid;
  // Charge the marked load once per leg, including detours. Only the
  // amount the driver kept counts. A rescue is a separate expense.
  const slip=openSlip(p);
  if(slip&&paid)slip.fares=(slip.fares||0)+paid;
  delete p.cart;
  stateChanged(w);
  return refund;
}
export const cartFare=(w,p)=>Math.min(p.bag.coin,Math.floor(p.bag.coin*(w.difficulty==='iron'?.18:.06)));
export function rise(w,p,rescuer=null){
  if(p.health>0)return;
  if(!rescuer){
    Object.assign(p,findSpace(w,SPAWN.x,SPAWN.z));
    const lost=cartFare(w,p);
    p.bag.coin-=lost;w.market.camp.coin+=lost;
    p.hunger=Math.max(44,p.hunger);p.warmth=Math.max(55,p.warmth);
    // A carter who brought you home will not keep charging an absent player.
    // Shelter suspends food loss and cold only. It confers no protection in combat.
    p.recovering=true;
    // Revision 10 household files include the complete recovery event.
    event(w,'recover',p,'Back at camp · '+lost+' crowns. Resting until you move or act.',p.id);
  }else{
    rescuer.stats.rescue++;gain(rescuer,7,'care');
    event(w,'recover',p,rescuer.title+' helped '+p.title+' back up.');
  }
  p.health=rescuer?70:63;p.stamina=80;p.downUntil=0;p.until=w.tick;p.protectedUntil=w.tick+HZ*5;
}
// Count the work at each movement tick. Keep the visible meter and an
// open food quote steady until the usual one-second settlement.
const burn=(needs,speed)=>needs*(.135+Math.min(speed,8)*.011);
export function validSteps(w,p){
  if(!currentRules(w))return p.foodDue===undefined&&p.fireTicks===undefined;
  const ticks=p.online&&p.health>0?w.tick%HZ:0;
  const rest=p.fireTicks,food=p.foodDue;
  if(!Number.isSafeInteger(rest)||rest<0||rest>ticks||
      rest>Math.max(0,w.tick-p.hitAt-5*HZ))return false;
  if(!Number.isFinite(food)||food<0||!ticks&&food!==0)return false;
  // Rest and travel cannot occupy the same tick. A sheltered, recovering
  // traveller may owe nothing. A skill can only lower the bound.
  const rate=difficulty(w).needs*DAY_LENGTH/w.dayLength/HZ;
  return food<=burn(rate,0)*rest+burn(rate,8)*(ticks-rest)+1e-12;
}
// Terminal transitions settle any travel once. A partial second at the
// fire never passes to the next traveller, connection or morning.
export function settleSteps(w,p){
  if(!currentRules(w))return;
  p.hunger=Math.max(0,p.hunger-p.foodDue);
  p.foodDue=p.fireTicks=0;
}
export function maintain(w,p){
  if(p.health<=0){if(p.downUntil<=w.tick)rise(w,p);return;}
  if(p.horseDue){
    const progress=approachHorse(w,p,HZ,skill(p,'rider'));
    if(progress!=='coming'){
      endHorseCall(p);
      event(w,'mount',p,progress==='arrived'?'Your horse is here.':'Your horse stopped. Call again from open ground.',p.id);
    }
  }
  const count=currentRules(w),settle=w.tick%HZ===0;
  if(!count&&!settle)return;
  const sheltered=p.recovering&&!p.speed&&!p.mounted&&!p.aboard&&distance(p,SPAWN)<2;
  // Exposure and food use follow local time. A current, a fight, a
  // warm fire and a horse coming to the whistle run at physical speed.
  const rate=DAY_LENGTH/w.dayLength;
  const needs=sheltered?0:difficulty(w).needs*(skill(p,'hearth')?.7:1)*rate;
  if(count){
    p.foodDue+=burn(needs,p.speed)/HZ;
    if(!settle&&p.speed)return;
  }
  const site=hallAt(p.x);
  const island=atSea(p.x)&&!p.aboard&&seaAt(p.x,p.z);
  const byFire=island?distance(p,island.goal)<5:site?site==='inn'||(Math.abs(p.x-OFFSETS[site])<5.9&&Math.abs(p.z)<4):['camp','woods','hollow','summit'].some(id=>distance(p,PLACES[id])<=5.6);
  const resting=byFire&&!p.speed&&w.tick-p.hitAt>HZ*5;
  if(count&&resting&&(w.difficulty==='hearth'||p.warmth>0&&p.hunger>p.foodDue))p.fireTicks++;
  if(!settle)return;
  const y=floorAt(w,p.x,p.z),cold=site?(site==='inn'?0:.51):(w.season==='winter'?1.2:.1)+(w.weather==='storm'?.76:0)+(light(w)<.14?.48:0)+Math.max(0,y-12)*.025;
  const warm=armorOf(p).warmth;
  // Wet clothes retain the cost of a crossing after leaving the river.
  // A cloak sheds rain. Fire and shelter dry faster than open air.
  const rain=site||sheltered?0:(w.weather==='rain'?.035:w.weather==='storm'?.062:0)*rainRate(p)*rate;
  // A seated guest gets heat and drying only. Meals, healing and the
  // vote to advance the clock have their own rules.
  const heating=byFire||p.motion==='warm';
  const dry=((heating||sheltered)?.17:site?.065:w.season==='summer'?.04:.022)*(riverSafety(p)&&skill(p,'parry')?1.25:1);
  const wet=p.wetness;
  p.wetness=p.swimming&&!p.sailing?1:clamp(wet+(rain&&!heating?rain*(p.worn.back?.32:1):-dry*(heating?1:rate)),0,1);
  if(wet<.65&&p.wetness>=.65)event(w,'rain',p,'Wet clothes draw heat. Find shelter or sit near a fire.',p.id);
  const rest=count?p.fireTicks/HZ:Number(resting);
  const fire=heating&&w.lived?4+benefits(p.story).rest:4;
  p.warmth=clamp(p.warmth+(heating?fire:((.72+warm*.027)*(1-.46*p.wetness)-cold-(p.swimming&&!p.sailing?3:0))*needs),0,100);
  const due=count?p.foodDue:burn(needs,p.speed);
  p.hunger=clamp(p.hunger-due+(w.difficulty==='hearth'?2*rest:0),0,100);
  if(count)p.foodDue=p.fireTicks=0;
  if(w.difficulty!=='hearth'&&(!p.warmth||!p.hunger)){
    suffer(w,p,((!p.hunger?1:0)+(!p.warmth?1.6:0))*rate,p.hunger?'the cold':'hunger');
  } else if(rest&&p.health<100){
    p.health=Math.min(100,p.health+2*rest+benefits(p.story).rest*rest);
    // Ten gains of 0.7 can turn 60 into 67.00000000000003. That extra
    // fraction raises the displayed Health and removes a point from salve.
    const whole=Math.round(p.health);
    if(count&&Math.abs(p.health-whole)<1e-12)p.health=whole;
  }
  if(p.swimming&&!p.sailing&&p.stamina<=1&&w.difficulty!=='hearth')suffer(w,p,3,'the current');
  if(p.duel){
    const rival=w.players[p.duel];
    if(!rival?.online||distance(p,rival)>34||w.tick>=p.duelUntil){
      p.duel='';if(rival)rival.duel='';
      event(w,'duel',p,'The bout ended without a winner.');
    }
  }
}
export const difficultyScale=(w,p)=>toward(1,1.5,grade(p.stats.kills,16))*(w.difficulty==='iron'?1.18:1);
