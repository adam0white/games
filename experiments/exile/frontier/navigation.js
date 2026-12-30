// The room owns every vessel. At the wheel, x is rudder and -z is desired
// canvas. Looking around never changes the heading. A passenger can row, but
// the skipper retains control until a handover, a rescue or a disconnect.
import { atSea, ISLANDS, seaAt, seaFlow, seaWalkable, seaFloor, seaBlocked, canSail, canFloat, TIDE_X, TIDE_LIMIT } from './tidewater.js';
import { coastClerk, wakeAt } from './attendance.js';
import { host, stateChanged } from '../hf/roles.js';
import { oarCost } from './training.js';
import { unavailable } from './absence.js';
import { portId, settlePort, validDocket, validPorts } from './coast.js';
import { seaChoose, seaGoal, seaRecord, validStraits } from './story/straits.js';
import { PLACES, clamp, bearing, deltaAngle, distance, findSpace, siteAt } from './valley.js';
import { give, gain, debit, knows, skill } from './progress.js';
import { DAY_LENGTH, HZ, crossing, event, pass, fail, intent, endHorseCall } from './mechanics.js';

const piers=Object.values(ISLANDS);
export const CROSSING_TICKS=DAY_LENGTH/48;
export const crossingTicks=w=>w.dayLength/48; // 30 game minutes
const historic=(w,a,archived)=>archived&&w.lived!==1&&a.ticks===undefined;
// A storm gust with rigging and several rowers can exceed the hull's
// checkpoint limit. Use the same speed range on the water and on restore.
const maxForward=19,maxReverse=3.5;
export const dockAt=p=>piers.find(i=>distance(p,i.dock)<=5.4);
export const withinLine=p=>piers.find(i=>distance(p,i.launch)<=10.5);
export const meetingAt=p=>!p.aboard&&piers.find(i=>distance(p,i.goal)<=4);
export function courseFor(w,p){
  const id=p.course||p.cargo?.to||seaGoal(w,p).site;
  return ISLANDS[id]||ISLANDS.roads;
}
export function aboard(w,id){
  // The helm is seat zero. Numbered berths remain in party slot order.
  return Object.values(w.players).filter(p=>p.aboard===id).sort((a,b)=>
    a.id===id?-1:b.id===id?1:Number(a.id[1])-Number(b.id[1]));
}
export function joinable(w,p){
  return Object.values(w.ships).filter(ship=>ship.id!==p.aboard&&w.players[ship.id]?.online&&!crossing(w.players[ship.id])&&
    Math.abs(ship.speed)<1.1&&distance(p,ship)<(p.aboard?8:13)&&
    (p.aboard||dockAt(p)&&dockAt(p).id===withinLine(ship)?.id));
}
export function seaActions(w,p,add){
  if(p.aboard){
    const i=withinLine(p);
    if(i)add({kind:'land',id:i.id,label:'Tie up · '+i.name},p,8);
    add({kind:'crew',label:p.aboard===p.id?'Sailing orders':'On deck'},p,3);
    return;
  }
  const i=dockAt(p),station=meetingAt(p);
  if(i)add({kind:'quay',id:i.id,label:'Boats and freight · '+i.name},i.dock,6);
  if(station){
    const name=station.id==='roads'?'Maud':station.id==='arch'?'Soren':'';
    const book=seaRecord(w,station.id);
    const clerk=coastClerk(station.id),sleeping=name&&wakeAt(w,clerk);
    const label=book?'Read '+book:unavailable(w,clerk)?name+' · resting':
      sleeping?name+' · sleeping':name?'Speak to '+name:'Read the account';
    add({kind:'sound',id:station.id,label},station.goal,7);
  }
}
function settle(p,point){
  endHorseCall(p,true);
  Object.assign(p,point,{aboard:null,swimming:false,sailing:false,block:false,climb:false,speed:0,
    attack:null,work:null,ready:null,invite:null,sleepUntil:0});
}
function foot(w,p,i){
  settle(p,i.landings[Number(p.id[1])-1]);
  if(!p.coasts.includes(i.id)){
    p.coasts.push(i.id);p.stats.landings++;gain(p,12,'seamanship');
    event(w,'discover',p,i.name,p.id);
  }
  if(p.course===i.id)p.course=null;
}
function stop(ship){
  ship.speed=ship.turn=ship.sail=0;ship.still=true;
}
function onDeck(p,ship){
  Object.assign(p,{aboard:ship.id,x:ship.x,z:ship.z,yaw:ship.yaw,speed:Math.abs(ship.speed),
    block:false,swimming:false,sailing:true,climb:false,sleepUntil:0});
}
function handover(w,ship,q){
  const team=aboard(w,ship.id);
  delete w.ships[ship.id];
  ship.id=q.id;ship.offer=null;
  w.ships[q.id]=ship;
  for(const member of team)onDeck(member,ship);
}
export function releaseSeat(w,p){
  const ship=w.ships[p.aboard];
  p.aboard=null;p.sailing=false;
  if(!ship)return;
  if(ship.offer===p.id)ship.offer=null;
  if(ship.id!==p.id)return;
  const team=aboard(w,ship.id);
  if(!team.length){delete w.ships[ship.id];return;}
  stop(ship);
  handover(w,ship,team.find(q=>q.online&&q.health>0)||team[0]);
}
// A departing peer keeps a stationary boat at the same position. The others
// can finish the crossing. Reconnects never force a ride or transfer cargo.
export function castOff(w,p){
  if(!p.aboard)return;
  const tender={...w.ships[p.aboard],id:p.id};
  releaseSeat(w,p);stop(tender);tender.offer=null;
  w.ships[p.id]=tender;onDeck(p,tender);
}
function launch(w,p,i){
  const ship=w.ships[p.id]={id:p.id,from:i.id,...i.launch,offer:null,lastBump:-HZ*4};
  stop(ship);onDeck(p,ship);
  const next=p.course||p.cargo?.to||seaGoal(w,p).site;
  p.course=next===i.id?piers[(piers.indexOf(i)+1)%piers.length].id:next;
  event(w,'travel',p,'',p.id);
  return pass('Hold forward for sail. Steer left or right. Pull back to brake.');
}
// A packet runs between separate maps. Keep the traveller on the departure
// side until the shared clock reaches the landing, including across saves.
function embark(w,p,a){
  if(a.ticks!==crossingTicks(w))return fail('Check the crossing time and board again.');
  if(p.duel)return fail('Finish the bout first.');
  const tow=a.kind==='tow';
  // The other passengers keep their boat. A tender under tow has no free seats.
  if(tow)castOff(w,p);
  endHorseCall(p);
  p.motion=tow?'tow':'ferry';p.since=w.tick;p.until=w.tick+crossingTicks(w);
  p.speed=0;p.block=p.climb=false;p.sailing=tow;p.sleepUntil=0;
  p.invite=p.ready=p.work=p.attack=null;
  return pass();
}
export function crossingConnection(w,p,online){
  if(!crossing(p))return;
  if(!online){p.passagePaused=w.tick;return;}
  const gap=w.tick-p.passagePaused;
  p.since+=gap;p.until+=gap;
  delete p.passagePaused;
}
export function crossingStep(w,p){
  if(!crossing(p))return false;
  if(!p.online||w.tick<p.until)return true;
  const tow=p.motion==='tow';
  p.motion='';
  if(tow){
    const i=ISLANDS[w.ships[p.id].from];
    releaseSeat(w,p);foot(w,p,i);
    event(w,'travel',p,'Back at '+i.name+'.',p.id);
  }else if(atSea(p.x))home(w,p);
  else roads(w,p);
  stateChanged(w);
  return true;
}
export function cross(w,p,unsafe,a,archived=false){
  if(siteAt(p)!=='harbour'||p.mounted||p.swimming||w.trial||unsafe)
    return fail('Meet the ferry at Long Quay on foot, clear of danger.');
  return historic(w,a,archived)?roads(w,p):embark(w,p,a);
}
function roads(w,p){
  foot(w,p,ISLANDS.roads);
  event(w,'travel',p,'South Roads · follow the path to '+(seaRecord(w,'roads')||'Maud')+'.',p.id);
  return pass('Return on the free ferry at this pier.');
}
function home(w,p){
  const quay=PLACES.harbour;
  const to=findSpace(w,quay.x,quay.z,.43);
  settle(p,{...to,yaw:bearing(to,quay)});p.course=null;
  event(w,'travel',p,'Back at Long Quay.',p.id);return pass('Long Quay');
}
export function atStation(w,p,a){
  const station=meetingAt(p);
  if(!station||station.id!==a.id)return fail('Reach the station on foot first.');
  if(unavailable(w,coastClerk(station.id)))return fail('The speaker is resting. Try again later.');
  if(wakeAt(w,coastClerk(station.id)))return fail('The speaker is asleep. Check when they expect to wake.');
  const q=seaChoose(w,p,station.id,a.choice);
  if(!q.ok||q.topic==='coat')return q;
  debit(p.bag,q.cost);give(p.bag,q.reward);
  if(q.xp)gain(p,q.xp,'seamanship');
  if(q.signal&&!w.signals.includes(q.signal))w.signals.push(q.signal);
  if(q.ending)p.banner={title:q.title,detail:seaGoal(w,p).text,at:p.xp};
  // New valleys keep the automatic suggestion separate from a route
  // chosen by the player. Either pilot can hear all five accounts.
  p.course=p.cargo?.to||(w.lived?null:seaGoal(w,p).site);
  event(w,q.signal?'bell':seaRecord(w,station.id)?'idea':'talk',p,'',p.id);
  return pass(q.message,{title:q.title,ending:q.ending||''});
}
export function navigate(w,p,a,archived=false){
  if(!atSea(p.x))return fail('Sail from Long Quay first.');
  if(a.kind==='course'){
    if(!portId(a.id))return fail('Choose an island on the chart.');
    p.course=a.id;return pass('Course · '+ISLANDS[a.id].name);
  }
  const ship=w.ships[p.aboard];
  if(a.kind==='join'){
    const together=joinable(w,p).find(b=>b.id===a.id);
    if(!together||ship&&aboard(w,ship.id).length!==1)return fail('Board from the pier or bring a single boat alongside.');
    releaseSeat(w,p);onDeck(p,together);
    return pass('Aboard with '+w.players[a.id].title+'. Hold forward to help row.');
  }
  if(ship){
    const skipper=ship.id===p.id;
    if(a.kind==='land'||a.kind==='tow'){
      const i=a.kind==='tow'?ISLANDS[ship.from]:withinLine(ship);
      if(!i||i.id!==a.id)return fail('Come alongside the pier first.');
      if(a.kind==='tow'&&!historic(w,a,archived))return embark(w,p,a);
      releaseSeat(w,p);foot(w,p,i);
      event(w,'travel',p,'',p.id);
      return pass(i.name+' · '+i.description);
    }
    if(a.kind==='hold'&&skipper){
      stop(ship);
      for(const q of aboard(w,ship.id))onDeck(q,ship);
      return pass('Anchored. Hold forward to make way.');
    }
    if(a.kind==='offerHelm'&&skipper){
      if(a.id===p.id){ship.offer=null;return pass('Offer withdrawn.');}
      const q=w.players[a.id];
      if(!q?.online||q.aboard!==p.id||q.health<=0)return fail('Choose a companion on deck.');
      ship.offer=q.id;event(w,'request',p,p.title+' offers the helm to '+q.title+'.');
      return pass('Waiting for '+q.title+' to take the helm.');
    }
    if(a.kind==='helm'&&ship.offer===p.id&&a.id===ship.id){
      handover(w,ship,p);return pass('You have the helm.');
    }
    return fail('Tie up at a pier first.');
  }
  if(a.kind==='straits')return atStation(w,p,a);
  const i=dockAt(p);
  if(!i||a.id!==i.id)return fail('Meet the boat at its pier.');
  if(a.kind==='quaytrade')return settlePort(w,p,i.id,a);
  if(a.kind==='packet'&&i.id==='roads')return historic(w,a,archived)?home(w,p):embark(w,p,a);
  if(a.kind==='sail')return launch(w,p,i);
  return fail('Choose a boat or a cargo.');
}

// The polar reaches maximum drive on a broad reach. Close-hauled sailing
// retains only oar speed. Current is added after resolving through-water speed.
export function windAt(w,ship){
  const flow=seaFlow(w,ship.x,ship.z),wind=Math.hypot(flow.windX,flow.windZ);
  const yaw=Math.atan2(flow.windX,-flow.windZ);
  const alignment=Math.cos(yaw-ship.yaw);
  const drive=Math.sqrt(clamp((alignment+.82)/1.22,0,1))*(1-.23*Math.max(0,alignment-.4));
  return {...flow,wind,yaw,drive};
}
function steer(w,ship,team,inputs,working){
  const helm=team[0],m=intent(inputs[helm.id]);
  if(!helm.online||helm.health<=0||crossing(helm)||m.block){
    if(!ship.still)stop(ship);
    return;
  }
  if(ship.still&&Math.abs(m.z)+Math.abs(m.x)<.05)return;
  ship.still=false;
  const flow=windAt(w,ship),forward=Math.max(0,-m.z),reverse=Math.max(0,m.z);
  let rowing=0;
  for(const q of team){
    const oars=q!==helm&&q.online&&q.health>0&&intent(inputs[q.id]).z<-.32&&q.stamina>2;
    const press=q===helm&&m.sprint&&forward>.2&&q.stamina>2;
    if(oars||q===helm&&(forward>.1||reverse>.1||Math.abs(m.x)>.1))working?.push(q);
    if(oars)rowing+=.93;
    if(press)rowing+=1.2;
    q.stamina=clamp(q.stamina+(oars||press?-(skill(q,'boatman')?2:4)*oarCost(q):6)/HZ,0,100);
  }
  ship.turn+=(m.x-ship.turn)*.31;
  ship.sail+=(forward-ship.sail)*(forward>ship.sail?.145:.225);
  const helmSpeed=1.28+Math.min(.42,Math.abs(ship.speed)*.071)+(skill(helm,'tiller')?.32:0);
  const yaw=deltaAngle(0,ship.yaw+ship.turn*helmSpeed/HZ);
  const tack=knows(w,'rigging')?1.15:1;
  const pull=3.7+tack*flow.drive*(3.9+flow.wind*.57)+(skill(helm,'mariner')?1.6:0);
  const wanted=Math.min(maxForward,forward*(pull+Math.min(3.1,rowing)))-reverse*maxReverse;
  const accel=(reverse&&ship.speed>0?11:wanted<ship.speed?5:3.9)/HZ;
  ship.speed+=clamp(wanted-ship.speed,-accel,accel);
  if(!forward&&!reverse&&Math.abs(ship.speed)<.025&&Math.abs(ship.turn)<.02){
    stop(ship);return;
  }
  const drift=Math.min(1,Math.abs(ship.speed)/1.8);
  const x=ship.x+(Math.sin(yaw)*ship.speed+flow.currentX*drift)/HZ;
  const z=ship.z+(-Math.cos(yaw)*ship.speed+flow.currentZ*drift)/HZ;
  if(canSail(w,x,z,1.53,yaw)){
    ship.x=x;ship.z=z;ship.yaw=yaw;
    return;
  }
  // A turn can sweep the stern into a pier even when the keel is clear.
  // Allow a stationary pivot or a retreat along the old heading.
  if(canSail(w,ship.x,ship.z,1.53,yaw))ship.yaw=yaw;
  else if(canSail(w,x,z,1.53,ship.yaw)){ship.x=x;ship.z=z;return;}
  ship.speed=0;
  if(w.tick-ship.lastBump>HZ*3){
    ship.lastBump=w.tick;
    const pier=withinLine(ship);
    event(w,'bell',ship,pier?'Line ready · '+pier.name:'Shallows. Back away or call a tow in Sailing orders.',helm.id);
  }
}
export function fleet(w,inputs){
  for(const ship of Object.values(w.ships)){
    const team=aboard(w,ship.id);
    if(team.length>1)for(const q of team)if(!q.online)castOff(w,q);
  }
  for(const ship of Object.values(w.ships)){
    let team=aboard(w,ship.id);
    if(!team[0].health){
      const q=team.find(q=>q.online&&q.health>0);
      if(q){handover(w,ship,q);team=aboard(w,ship.id);}
    }
    const crew=host(w)?.travellers,working=crew?[]:undefined;
    const {x,z}=ship;
    steer(w,ship,team,inputs,working);
    if(crew&&Math.hypot(x-ship.x,z-ship.z)>.005)for(const q of working)crew.sailed(q);
    for(const q of team)onDeck(q,ship);
  }
}
export function keepDry(w,p){
  if(p.aboard||seaWalkable(w,p.x,p.z,.34))return;
  // Rising tide over a low beach. Step uphill, preserving a route to the pier.
  const i=seaAt(p.x,p.z),yaw=i?bearing(p,i):0;
  for(let n=0;n<24;n++){
    const angle=yaw+n*2.4,d=.45+.13*n;
    const x=p.x+Math.sin(angle)*d,z=p.z-Math.cos(angle)*d;
    if(seaWalkable(w,x,z)){p.x=x;p.z=z;return;}
  }
  foot(w,p,i||ISLANDS.roads);
}
function validCrossing(w,p){
  if(!crossing(p))return p.passagePaused===undefined;
  const t=p.online?w.tick:p.passagePaused;
  if((p.online?p.passagePaused!==undefined:!Number.isSafeInteger(t))||t>w.tick||
     !Number.isSafeInteger(p.since)||p.since<0||p.since>t||p.until!==p.since+crossingTicks(w)||t>=p.until||
     p.health<=0||p.speed!==0||p.block||p.mounted||p.swimming||p.duel||p.work||p.attack||p.horseDue||
     p.cart||p.ready||p.sleepUntil)return false;
  if(p.motion==='tow'){
    const s=w.ships[p.id];
    return p.aboard===p.id&&!!s&&s.still&&s.speed===0&&s.sail===0&&s.turn===0&&s.offer===null&&aboard(w,p.id).length===1;
  }
  return p.aboard===null&&!p.sailing&&(atSea(p.x)?dockAt(p)?.id==='roads':siteAt(p)==='harbour');
}
export function validFleet(w){
  if(!validPorts(w)||!w.ships||Array.isArray(w.ships)||typeof w.ships!=='object'||!Array.isArray(w.signals)||
    !w.signals.every(portId)||new Set(w.signals).size!==w.signals.length)return false;
  for(const [id,s] of Object.entries(w.ships)){
    if(!s||!Object.hasOwn(w.players,id)||id!==s.id||w.players[id].aboard!==id||!portId(s.from)||
      ![s.x,s.z,s.yaw,s.turn,s.speed,s.sail].every(Number.isFinite)||Math.abs(s.x-TIDE_X)>TIDE_LIMIT||Math.abs(s.z)>TIDE_LIMIT||
      Math.abs(s.yaw)>Math.PI||Math.abs(s.turn)>1||s.speed< -maxReverse||s.speed>maxForward||s.sail<0||s.sail>1||
      typeof s.still!=='boolean'||!Number.isSafeInteger(s.lastBump)||s.lastBump>w.tick||
      s.offer!==null&&(typeof s.offer!=='string'||s.offer===id||w.players[s.offer]?.aboard!==id))return false;
    // A falling tide may strand a legitimate boat. It must float at high tide.
    if(!canFloat(w.seed,s.x,s.z,1.53,s.yaw))return false;
  }
  const installers=new Set();
  for(const p of Object.values(w.players)){
    if(!validCrossing(w,p)||!validStraits(w,p)||!validDocket(w,p)||p.course!==null&&!portId(p.course)||
      !Array.isArray(p.coasts)||!p.coasts.every(portId)||p.stats.landings!==p.coasts.length||
      new Set(p.coasts).size!==p.coasts.length)return false;
    for(const id of p.straits?.raised||[]){
      if(installers.has(id))return false;
      installers.add(id);
    }
    if(!atSea(p.x)){
      if(p.aboard!==null)return false;
      continue;
    }
    if(p.swimming||p.mounted||p.duel||p.horseDue)return false;
    if(p.aboard===null){
      if(seaBlocked(w.seed,p.x,p.z,.34)||seaFloor(w.seed,p.x,p.z)<-.43)return false;
    }else{
      if(typeof p.aboard!=='string'||!Object.hasOwn(w.ships,p.aboard))return false;
      const s=w.ships[p.aboard];
      if(!p.sailing||p.x!==s.x||p.z!==s.z||p.yaw!==s.yaw)return false;
    }
  }
  return installers.size===w.signals.length;
}
