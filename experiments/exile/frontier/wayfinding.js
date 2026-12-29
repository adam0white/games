import { read, writeJson } from '../../kit/save.js';
import { RESIDENTS } from './households.js';
import { SLOTS } from './archive.js';
import { researchGoal } from './learning.js';
import { saddleDistance } from './horse-path.js';
import { carrierSpot, marker as tradePin, roadGoal, wayfarer } from './wayfarers.js';
import { roadStep, trailGoal } from './roadbook.js';
import { cartRoute } from './cart.js';
import { warning } from './defence.js';
import { showSight } from './sight.js';
import { headingName as direction } from './field-list.js';
import { warningText, horseStatus } from './field-notices.js';
import { roadVoice } from './road-voices.js';
import { appeal } from './errands.js';
import { seaObjective, windDial, seaTip, seaName } from './sailing-guide.js';
import { atSea, seaAt, tideLevel, ISLANDS } from './tidewater.js';
import { restStatus } from './simulation.js';
import { wakeAt, urgentTopics } from './attendance.js';
import { gone, unavailable } from './absence.js';
import { clockAt, roadTime } from './workdays.js';
import { seaPeople } from './story/straits.js';
import { surveyGoal, surveyActions, onStairs } from './survey.js';
import { NEEDLE_BELL, NEEDLE_ROUTE } from './needle.js';
import { stairs, steering } from './road-step.js';
import { localCast } from './residents.js';
import { person } from './story/people.js';
import { navigate } from './passage.js';
import { HALLS, nearbyDoors } from './vaults.js';
import { hallAt, DOORS, innDoor } from './valley.js';
import { speaker } from './story/treaty.js';
import { entries } from './story/coat-scenes.js';
import { leadMission, missionPin, selected } from './story/lead.js';
import { contractGoal } from './contracts.js';
import { fieldGoal, millWatch } from './sounder.js';
import { key, button as btn, symbol, esc, icon } from './icons.js';
import { BARLEY_FIELD, GRAIN_CART, PLACES, SPAWN, placeNote, WORKERS, homeFor, siteAt, regionAt, bearing, distance, deltaAngle, clamp, floorAt, geography } from './valley.js';
import { TRADE_SITES, residentSpot, openSlip, resale } from './economy.js';
import { illustrate } from './goods-art.js';
import { level, milestone, spendable, hand, GOODS, parts } from './progress.js';
import { context, danger as inDanger, interactions, lambName, nearby, byRecord } from './life.js';
import { trialGoal, trialNotice, TRIALS, TRIAL_REACH } from './challenges.js';
import { trialLeg } from './trial-road.js';
import { cartCost, crossing, passenger, HZ, clockText, peaceful, hour } from './mechanics.js';
import { FOE_NAMES, clearPath } from './combat.js';

export const activeSite=(w,p)=>atSea(p.x)?seaName(p):HALLS[hallAt(p.x)]?.name||(onStairs(p)?'Needle Gate':'')||PLACES[siteAt(p)]?.name||regionAt(p.x,p.z,w.seed);
// Keep the chosen story when another job sends you to the same speaker.
// A successor can take up the new household's own account under the same name.
export { missionPin };
export function pinnedMission(w,p,pin){
  if(!pin?.startsWith('task-'))return null;
  return selected(p,entries(w,p,context(w,p)),pin)||null;
}
// This is a localStorage companion to the household database in IndexedDB.
// Both use the name excluded from account sync and imports by kit/move.js.
// Never replace another format or store a party member, name or room code.
function localRoutes(){
  const raw=read(RESIDENTS);
  if(raw===null)return {format:'alder-routes/1',slots:{}};
  try{
    const value=JSON.parse(raw);
    if(value?.format!=='alder-routes/1'||!value.slots||typeof value.slots!=='object'||Array.isArray(value.slots))return null;
    if(Object.entries(value.slots).every(([id,q])=>SLOTS.includes(Number(id))&&Number.isSafeInteger(q?.seed)&&
      Number.isSafeInteger(q.generation)&&typeof q.pin==='string'))return value;
  }catch{}
  return null;
}
function routeExists(w,p,pin){
  if(!pin||typeof pin!=='string')return false;
  if(pin.startsWith('task-'))return !!pinnedMission(w,p,pin);
  if(pin.startsWith('door-'))return Object.hasOwn(DOORS,pin.slice(5))&&(pin!=='door-inn'||!!w.built.house);
  if(pin.startsWith('learn-'))return !!researchGoal(w,p,pin.slice(6));
  if(pin.startsWith('carrier-'))return w.carriers.some(c=>tradePin(c.trade)===pin)&&!gone(w,pin);
  if(pin.startsWith('sow'))return w.herds.some(q=>q.id===pin&&q.kind==='boar');
  if(pin==='agreement')return !!p.pact&&!gone(w,p.pact.npc);
  if(pin==='survey')return !!surveyGoal(w,p);
  if(pin==='paddock')return !!millWatch(w)?.point;
  return Object.hasOwn(PLACES,pin.startsWith('road-')?pin.slice(5):pin);
}
function rememberPin(w,p,slot,pin){
  if(!SLOTS.includes(slot))return;
  const routes=localRoutes();
  if(!routes)return;
  if(routeExists(w,p,pin))routes.slots[slot]={seed:w.seed,generation:p.story.generation,pin};
  else if(Object.hasOwn(routes.slots,slot))delete routes.slots[slot];
  else return;
  writeJson(RESIDENTS,routes);
}
export function restorePin(w,p,slot){
  const saved=SLOTS.includes(slot)&&localRoutes()?.slots[slot];
  if(saved?.seed===w.seed&&saved.generation===p.story.generation&&routeExists(w,p,saved.pin))return saved.pin;
  const load=openSlip(p);
  return load?'road-'+load.to:null;
}
export function bearingGoal(w,p,pin,seenPrices){
  if(!routeExists(w,p,pin)&&!w.players[pin]?.online)return null;
  const goal=currentGoal(w,p,pin,null,seenPrices);
  if(!goal)return null;
  const label=pin.startsWith('door-')?HALLS[pin.slice(5)].name:goal.title;
  return {point:goal.point,label,here:goal.here};
}
// Find follows a person. The chart and pilot still use the skipper's course.
// A packet crossing is a change of map, so point at its near end first.
function seaRendezvous(w,p,q){
  if(!q?.online||q===p||p.aboard&&p.aboard===q.aboard)return seaObjective(w,p);
  const here=seaAt(p.x,p.z),companion=q.id,title=q.title;
  if(!atSea(q.x)){
    const roads=ISLANDS.roads;
    const point=p.aboard?roads.launch:(here||roads).dock;
    const text=p.aboard||here===roads?'Free ferry at South Roads':'Sail to South Roads for the ferry';
    return {companion,title,text,point,site:roads.id,place:roads.name,sea:true};
  }
  const there=seaAt(q.x,q.z);
  const text=q.aboard?(p.aboard?'Meet on the water':'Take a boat at the pier'):
    p.aboard?'Tie up at their pier':here===there?'Meet on foot':'Sail to their island';
  return {companion,title,text,point:q,site:there?.id,place:seaName(q),sea:true};
}
// Only a successful interaction finishes a visit. Walking through a place
// or selling part of a marked load must leave the route intact.
export function pinAfterStop(p,pin,kind,{departure,trackTrail}={}){
  if(kind==='enter'&&pin==='door-'+hallAt(p.x))return null;
  if(kind==='survey')return pin||'survey';
  if(!['order','deal','choice','help','travel'].includes(kind))return pin;
  const site=pin?.startsWith('road-')?pin.slice(5):pin;
  if(pin&&(!Object.hasOwn(PLACES,site)||openSlip(p)?.to===site))return pin;
  if(trackTrail)return missionPin(p,{id:'trail'});
  // Boarding clears a pin at the departure point. Keep a delivery at the far end.
  return site===(kind==='travel'?departure:siteAt(p))?null:pin;
}
// A steering point is a few metres ahead. The distance alongside Greyspine
// or Needle Gate must include every remaining flight, even through a turn.
function stairGoal(w,p,goal,up){
  const target=up?NEEDLE_BELL:PLACES.summit;
  const bends=stairs(p,target)||NEEDLE_ROUTE;
  const line=[p,...bends];
  let meters=0;
  for(let i=1;i<line.length;i++)meters+=distance(line[i-1],line[i]);
  const point=onStairs(p)?steering(w,line,p.mounted,false):roadStep(w,p,bends[0]);
  return {...goal,route:true,point,meters,place:up?'Needle Gate':'Greyspine fire',
    text:up?'Follow the stair to the bell.':'Follow the stairs down'};
}
function surveyBearing(w,p,goal){
  const up=w.marks.falls&&w.marks.summit&&!p.artifacts.includes('almanac');
  let ready=false;
  surveyActions(w,p,a=>{if(a.id===(up?'bell':goal.site))ready=true;});
  if(ready)return goal;
  if(onStairs(p))return stairGoal(w,p,goal,up);
  if(siteAt(p)!==goal.site){
    const q=trailGoal(w,p,goal.site);
    return {...goal,point:q.point,meters:q.meters,route:true,stop:q.stop,
      place:q.stop?q.place:PLACES[goal.site].name,text:q.stop?q.text:goal.text};
  }
  if(up&&!p.mounted)return stairGoal(w,p,goal,true);
  if(p.mounted)return {...goal,text:'Dismount to take a reading.',place:'Dismount',surveyStop:true};
  const down=p.artifacts.includes('almanac');
  const target=down?PLACES.summit:goal.point;
  return {...goal,point:roadStep(w,p,target),route:distance(p,target)>1.5,meters:distance(p,target),
    ...(down?{place:'Greyspine fire',text:'Warm up by the fire.'}:{})};
}
export function currentGoal(w,p,pin,marker,seenPrices){
  const goal=destination(w,p,pin,marker,seenPrices);
  if(!goal||goal.here||goal.indoor||goal.sea||goal.route)return goal;
  if(pin==='survey')return surveyBearing(w,p,goal);
  const local=siteAt(p)===goal.site;
  // A story pin stays a story. Follow the surveyed turns until the village
  // edge, then keep steering only as far as the speaker or entrance.
  if(!local&&!goal.record&&(goal.npc||goal.door||goal.stall)&&Object.hasOwn(PLACES,goal.site)){
    const road=trailGoal(w,p,goal.site);
    return {...goal,route:true,point:road.point,meters:road.meters,stop:road.stop,
      text:road.stop?road.text:goal.text,place:road.stop?road.place:goal.place||PLACES[goal.site].name+' · By road'};
  }
  if(onStairs(p)){
    if(Object.hasOwn(PLACES,pin))return {...goal,place:'Steep drop',text:'Take the road to the stairs.'};
    return stairGoal(w,p,goal,false);
  }
  if(!goal.waiting&&(goal.npc||goal.door)){
    let atDoor=false;
    if(goal.door)nearbyDoors(w,p,d=>{if(d.id===goal.door)atDoor=true;});
    if(atDoor)return {...goal,atDoor};
    if(local&&goal.npc&&(goal.record?byRecord(w,p,goal.npc):nearby(w,p,goal.npc)))return goal;
    // The chest is solid. Approach the clear ground beside it, then
    // leave the marker on the chest itself once it is within reach.
    const point=roadStep(w,p,goal.npc==='home'?SPAWN:goal.point);
    const turn=point!==goal.point;
    if(turn||local&&!Object.hasOwn(PLACES,pin))return {...goal,point,turn,route:true,meters:distance(p,goal.point)};
  }
  return goal;
}
function trialBearing(w,p,g,follow){
  const site=g.detour||g.site,target=PLACES[site],range=distance(p,target);
  const local=siteAt(p)===site,detour=site!==g.site,arrived=detour?local:range<TRIAL_REACH;
  // A town starts before a beacon or landing is in reach.
  const road=!follow||arrived?null:local?{route:true,point:roadStep(w,p,target),meters:range}:trailGoal(w,p,site);
  return {...g,site,point:road?.point||(g.id==='raid'?GRAIN_CART:target),
    meters:road?.meters,route:road?.route,stop:road?.stop,title:TRIALS[g.id].name,trial:true,
    text:road?.stop?road.text:detour?'Detour · Next '+PLACES[g.site].name:g.text};
}
export function playerGoal(app){
  const {w,p,pin,roomMark}=app,leg=trialLeg(app);
  if(p.cart){
    const {id,help,fare}=p.cart,place=PLACES[id];
    const route=cartRoute(w,p),point=route.points.find(q=>distance(p,q)>7)||place;
    const refund=Math.max(0,fare-cartCost(w,p));
    return {cart:true,site:id,point,route:true,title:'Cart · '+place.name,
      meters:route.meters,place:Math.ceil((p.until-w.tick)/HZ)+'s left',
      text:help?'Stopping for '+w.players[help].title:refund?'Up to '+refund+' crown'+(refund===1?'':'s')+' back':fare?'Fare paid':'Free passage'};
  }
  return leg?trialBearing(w,p,leg,leg.mode==='road'):currentGoal(w,p,pin,roomMark,app.seenPrices);
}
// A companion can light the next beacon before this rider reaches it.
// Stop the held input at that handoff. Only a fresh Face can take a turn.
export function roadReader(app,goal){
  if(!goal?.route||goal.here||app.p.aboard)return null;
  const {pin}=app,start=app.w.trial?.start;
  return ()=>{
    if(pin!==app.pin||start!==app.w.trial?.start)return null;
    const next=playerGoal(app);
    return !goal.trial||next?.site===goal.site?next:null;
  };
}
function destination(w,p,pin,marker,seenPrices){
  if(atSea(p.x))return seaRendezvous(w,p,w.players[pin]);
  if(hallAt(p.x))return navigate(w,p,marker);
  if(pin?.startsWith('door-')){
    const door=DOORS[pin.slice(5)];
    if(door)return {site:door.site,door:door.id,title:HALLS[door.id].subtitle,text:'Enter '+HALLS[door.id].name,point:door};
  }
  const trial=trialGoal(w,p);
  if(trial?.site)return trialBearing(w,p,trial,pin==='road-'+trial.site);
  if(pin==='paddock'){
    const g=millWatch(w);if(g?.point)return {...g,mill:true};
    pin=null;
  }
  if(pin?.startsWith('learn-')){
    const next=researchGoal(w,p,pin.slice(6),seenPrices);
    if(next)return next;
    pin=null;
  }
  if(!pin&&p.trek)pin=tradePin(p.trek.trade);
  if(pin?.startsWith('carrier-')&&!gone(w,pin))return roadGoal(w,p,pin);
  const road=pin?.startsWith('road-');
  if(road||Object.hasOwn(PLACES,pin)){
    const site=road?pin.slice(5):pin,place=PLACES[site];
    if(!place)return null;
    const here=siteAt(p)===site;
    const g=road&&!here?trailGoal(w,p,site):{site,title:place.name,text:placeNote(w,p,place),point:place,here};
    const s=openSlip(p);
    if(!s||s.to!==site){
      if(!here)return g;
      // The settlement boundary can be a full screen away from the speaker.
      // Only the contact in reach counts as an arrival on this story.
      const q=entries(w,p,context(w,p)).find(a=>a.site===site&&a.npc&&!a.done&&!a.optional);
      if(!q)return g;
      const next=storyGoal(w,p,q);
      const close=q.record?byRecord(w,p,q.npc):nearby(w,p,q.npc);
      return close?{...next,point:road||q.record?next.point:place,here:true}:next;
    }
    const n=s.amount-s.sold;
    const amount=here?resale(w,p,site,s.key,n):null;
    const load=n+' '+GOODS[s.key].name.toLowerCase();
    return {...g,here,trade:true,title:here?'Market · '+PLACES[site].name:'Carry '+load+' to '+PLACES[site].name,
      text:here?amount===null?'The stall is short of crowns. Check prices.':'Sell '+load+' for '+amount+' crowns. Open the market.':g.text};
  }
  if(pin?.startsWith('sow')){const g=fieldGoal(w,p,pin);if(g)return g;}
  if(pin==='agreement'){
    const route=!gone(w,p.pact?.npc)&&contractGoal(w,p);
    if(route)return visitGoal(w,p,route,p.pact.npc,'assistance');
    pin=null;
  }
  if(pin==='survey')return surveyGoal(w,p);
  if(pin&&w.players[pin]?.online){
    const q=w.players[pin],door=DOORS[hallAt(q.x)];
    if(atSea(q.x))return {companion:q.id,title:q.title,text:'Free ferry at Long Quay',point:PLACES.harbour,site:'harbour'};
    if(door)return {companion:q.id,title:q.title,text:'Meet inside '+HALLS[door.id].name,point:door,door:door.id,site:door.site};
    return {companion:q.id,title:q.title,text:'Meet your companion',point:q,site:siteAt(q)};
  }
  const q=leadMission(p,entries(w,p,context(w,p)),pin);
  return q?storyGoal(w,p,q):null;
}
function storyGoal(w,p,q){
  if(q.id==='coatReturn')return {...q,point:PLACES[q.site],here:siteAt(p)===q.site,trade:true,stall:true};
  // Keep the mission pin, but point to the ledger at the fixed desk.
  if(q.record)return {...q,point:WORKERS.find(n=>n.id===q.npc)};
  const point=q.npc==='home'?homeFor('home'):q.npc?residentSpot(w,q.npc):PLACES[q.site];
  return visitGoal(w,p,{...q,point},q.npc,q.topic||q.id);
}
function visitGoal(w,p,goal,npc,topic){
  if(npc&&w.postTraffic?.[npc]?.point){
    const point=WORKERS.find(q=>q.id===npc);
    // A story still leads to the post. Passing the worker on the road
    // cannot open a handover or mark the worker as the current target.
    if(point){
      const wait='Wait at '+PLACES[point.site].name;
      return {...goal,point,waiting:true,place:goal.npc?wait:null,
        text:goal.npc?contactName(w,p,npc)+' is on an errand.':'On an errand · '+wait+'.'};
    }
  }
  if(!goal.npc&&npc)goal={...goal,npc,topic};
  const wake=npc&&siteAt(p)===goal.site&&wakeAt(w,npc);
  if(!wake||urgentTopics(w,p,npc).includes(topic))return goal;
  return {...goal,text:'Asleep · Try around '+clockAt(w,wake)+'. '+goal.text};
}
// A place pin survives Continue. Keep its bearing and any crossing advice,
// but show the job at the destination instead of the general town description.
function objectiveCopy(w,p,pin,goal,roomMark){
  // The compact HUD hides the subtitle. Keep a chosen station on the first line.
  if(roomMark&&goal?.indoor)return {...goal,title:goal.text,text:goal.title};
  if(goal?.cart||!goal?.site||goal.here||goal.npc||goal.trade||goal.trial||goal.indoor||goal.sea||goal.stop||onStairs(p))return goal;
  if(pin!==goal.site&&pin!=='road-'+goal.site)return goal;
  const job=entries(w,p,context(w,p)).find(q=>q.site===goal.site&&q.npc&&!q.done&&!q.optional);
  if(!job)return goal;
  const direction=goal.route?goal.place:'Direct';
  return {...goal,title:job.title,text:goal.route?goal.text:job.text,
    place:PLACES[goal.site].name+' · '+(direction==='Follow the road'?'By road':direction)};
}
// Both journeys use the same settlement boundaries as Trade. The ford
// and survey stairs are landmarks, so keep the bearing there.
export const inTown=site=>TRADE_SITES.includes(site);
export function roadArrow(angle){
  const degrees=Math.round(angle*180/Math.PI);
  return '<svg class="roadArrow" aria-hidden="true" viewBox="0 0 24 24">'+
    '<path transform="rotate('+degrees+' 12 12)" d="M12 1.5 21 14 15 12.5 15 22 12 20.5 9 22 9 12.5 3 14Z"/></svg>';
}
// A detour around a house is for steering only. Mark the actual contact,
// door or field on arrival, even if the next step is across the street.
function displayGoal(w,goal,site,field){
  if(!goal?.route||goal.here)return goal;
  if(field&&!goal.site)return {point:BARLEY_FIELD};
  if(site!==goal.site)return goal;
  if(goal.trial)return {point:PLACES[goal.site]};
  if(goal.door)return {point:DOORS[goal.door]};
  if(!goal.npc)return goal;
  const point=goal.record||goal.waiting?WORKERS.find(q=>q.id===goal.npc):
    goal.npc==='home'?homeFor('home'):residentSpot(w,goal.npc);
  return {...goal,route:false,point};
}
function compass(node,p,yaw,goal,site){
  const slots=['N','NE','E','SE','S','SW','W','NW'];
  let label='Facing '+direction(yaw)+'.';
  const items=[];
  for(let i=0;i<32;i++){
    const angle=deltaAngle(yaw,Math.PI*i/16);
    if(Math.abs(angle)>1.46)continue;
    items.push('<span aria-hidden="true" style="left:'+((.5+angle/2.94)*100).toFixed(2)+'%">'+(i%4?'ˈ':slots[i/4])+'</span>');
  }
  if(goal&&!goal.here){
    const n=deltaAngle(yaw,bearing(p,goal.point));
    label+=' Next marker '+direction(bearing(p,goal.point))+'.';
    if(goal.route){
      if(!goal.stop&&!inTown(site))items.push(roadArrow(n));
    }else{
      const percent=clamp(.5+n/2.94,.018,.982);
      items.push('<b aria-hidden="true" style="left:'+(percent*100).toFixed(2)+'%">'+(n< -1.46?'‹':n>1.46?'›':'◆')+'</b>');
    }
  }
  node.setAttribute?.('aria-label',label);
  return '<i aria-hidden="true"></i>'+items.join('');
}
const rounded=n=>Math.max(0,Math.ceil(n));
function meter(cls,n,id,label,hit){
  const need=cls==='food'||cls==='heat';
  return '<div class="meter '+cls+(need&&n<34?' low':'')+'" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+rounded(n)+'" aria-label="'+label+'">'+
    icon(id,14)+(need?'<b>'+label+'</b>':'')+'<div><i style="width:'+clamp(n,0,100)+'%"></i></div>'+
    (hit?'<strong class="loss">−'+hit+' HP</strong>':'')+'<span>'+rounded(n)+'</span></div>';
}
export function attackCue(threat,tick,yaw,reduced){
  const degrees=deltaAngle(yaw,threat.yaw)*180/Math.PI;
  const step=reduced?45:5,angle=Math.round(degrees/step)*step;
  const side=Math.abs(degrees)<45?'Ahead':Math.abs(degrees)>=135?'Behind':degrees<0?'Left':'Right';
  const time=(Math.max(1,Math.ceil((threat.at-tick)*10/HZ))/10).toFixed(1);
  const title=esc(threat.title),guard=threat.covered,low=threat.lowStamina;
  const label=title+'. '+side+'. '+time+' s.'+(low?' Guard raised. Low stamina.':guard?' Guard raised.':'');
  return '<div class="threat'+(guard?' covered':'')+'" role="img" aria-label="'+label+'"><span><b>'+title+'</b>'+
    (low?'Low stamina':guard?'Guard':side)+' · '+time+'s</span><i style="transform:rotate('+angle+'deg)">↑</i></div>';
}
function vital(p,hit){
  const worn=hand(p);
  return '<div class="crest"><img src="./frontier/mark.svg" alt=""></div>'+
    '<div><div class="who"><b>'+esc(p.title)+'</b><span>Level '+level(p)+'</span><small>'+(p.wetness>.6?'Wet · ':'')+esc(worn.kind==='bow'?worn.name+' × '+p.bag.arrow:worn.name)+'</small></div>'+
    meter('health',p.health,'health','Health',hit)+meter('wind',p.stamina,'stamina','Stamina')+
    '<div class="needs">'+meter('food',p.hunger,'grain','Food')+meter('heat',p.warmth,'fire','Warmth')+'</div></div>';
}
export function quick(p,app){
  const practice=app.practice;
  const points=spendable(p);
  const shortcut=(page,ic,name,key,notice='')=>{
    if(practice&&!practice.includes(page))return '<span class="emptySlot" aria-hidden="true"></span>';
    return btn(practice?'ride':'panel','<span>'+name+'</span>'+notice,{
    value:practice&&page==='pause'?'parts':page,icon:ic,size:21,
    title:page==='skills'&&points?'Skills · '+points+' point'+(points===1?'':'s')+' to spend':name+(key?' · '+key:''),
    css:page==='skills'&&points?'skillHint':'',
    });
  };
  const trade=atSea(p.x)?shortcut('crew','sail','Sail'):shortcut('market','basket','Trade');
  return shortcut('map','map','Map','M')+shortcut('journal','book','Journal','N')+shortcut('pack','pack','Pack','B')+
    shortcut('skills','branch','Skills','I',points?'<b>+'+points+'</b>':'')+
    (app.room?shortcut('party','party','Party','P'):trade)+shortcut('pause','menu','Menu','Esc');
}
const contactName=(w,p,npc)=>npc==='home'?'Household chest':(person(p.story,npc)||speaker(w,npc))?.name;
const urgentAction=a=>a?.kind==='tend'||a?.kind==='aid'||a?.kind==='alight'&&a.near;
// Promote an existing action, never grant interaction at a distance. A door
// requires a second E after dismount. An appeal still needs a separate gift.
function prompts(w,p,pin,goal){
  if(crossing(p))return [];
  const choices=interactions(w,p);
  if(!choices.length||p.health<=0||p.work||p.cart)return choices;
  let first=null;
  for(const a of choices){
    if(a.kind==='talk'){
      const call=a.topic==='assistance'&&appeal(w,p,a.npc);
      const name=contactName(w,p,a.npc);
      if(call){
        a.label='Ask '+name+' about '+call.need.toLowerCase();
        a.visit=call.at;
      }
      if(goal?.waiting||a.npc!==goal?.npc)continue;
      const topic=goal.topic||goal.id;
      if(call&&topic!=='assistance'){
        first={kind:'talk',npc:a.npc,topic,point:a.point,label:'Talk to '+name};
      }else{
        a.topic=topic;
        first=a;
      }
    }else if(a.kind==='enter'&&a.id===goal?.door||
      a.kind==='workshop'&&a.id===goal?.carrier||
      (a.kind==='survey'||a.kind==='plate')&&pin==='survey'||
      a.kind==='wild'&&(a.id===pin||goal?.mill&&a.action==='hang')||
      goal?.tech&&a.point===goal.point||
      goal?.trade&&goal.here&&a.page==='market'||
      goal?.indoor&&a.point&&distance(a.point,goal.point)<.01){
      first=a;
    }
  }
  if(p.mounted&&(goal?.surveyStop||goal?.stop||goal?.atDoor&&!p.duel&&!w.trial)){
    first=choices.find(a=>a.kind==='mount');
    if(first)first.label='Dismount · '+(goal.stop?'Deep water':goal.surveyStop?'Survey':HALLS[goal.door].name);
  }
  // Between dismounting and reaching the instrument, keep the horse and
  // the nearby cache on Q. Neither should interrupt a pinned survey.
  if(!first&&pin==='survey'&&goal?.route&&!goal.down&&!p.mounted&&!w.trial&&!p.duel&&!p.swimming&&
    siteAt(p)===goal.site&&(choices[0].kind==='mount'||choices[0].kind==='cache')){
    const target=goal.site==='falls'?'flood notch':w.marks.summit?'stair':'beacon';
    first={kind:'orient',label:'Face the '+target};
  }
  // Keep the priced shortcuts on Q. Entering the plot never makes
  // sowing or hanging bells the default action.
  const field=choices.find(a=>a.page==='camp'&&a.id==='field');
  const top=first||choices[0];
  if(field&&(top.kind==='farm'||top.kind==='wild'&&top.action==='hang'))first=field;
  // Keep facing the contact until they come into reach. Q still offers
  // bystanders. Leave appeals and calls due before dawn in front.
  if(!first&&!field&&goal?.npc&&!goal.waiting&&goal.site===siteAt(p)){
    const next=choices.find(a=>a.kind!=='page'&&a.kind!=='mount');
    if(!next||next.kind==='workshop'||next.kind==='talk'&&next.npc!=='home'&&
      !next.topic&&!urgentTopics(w,p,next.npc).length){
      const who=goal.record?'the record':contactName(w,p,goal.npc);
      if(who)first={kind:'orient',npc:goal.npc,label:'Face '+(goal.turn?'the next turn':who)};
    }
  }
  if(p.warmth<34&&innDoor(p)){
    const action=choices.find(a=>a.kind===(p.mounted?'mount':'warm'));
    if(action)first=action;
  }
  if(first){
    const i=choices.indexOf(first);
    if(i!==-1)choices.splice(i,1);
    choices.unshift(first);
  }
  const rescue=choices.findIndex(urgentAction);
  if(rescue>0)choices.unshift(...choices.splice(rescue,1));
  return choices;
}
// Rank and coordinates change as a speaker moves. Compare the action the
// player saw, including its terms, so an expired prompt cannot spend a good.
const samePrompt=(a,b)=>a&&b&&a.kind===b.kind&&a.id===b.id&&a.key===b.key&&a.npc===b.npc&&
  a.since===b.since&&a.near===b.near&&a.page===b.page&&a.topic===b.topic&&a.visit===b.visit&&a.method===b.method&&a.action===b.action&&a.label===b.label;
function actionArrow(back,preview){
  const side=back?'Previous':'Next',shortcut=back?'Shift+Q':'Q';
  const text='<span class="cycleText"><span>'+side+key(shortcut)+'</span>'+
    (preview?'<span class="preview">'+esc(preview.label)+'</span>':'')+'</span>';
  return btn(back?'previous':'cycle',icon('next',18)+text,{
    title:side+' action'+(preview?' · '+preview.label:''),css:'cycle'
  });
}
function panelActions(app){
  const {choices,p,w}=app;
  if(p.health<=0){
    const action=choices[0];
    if(!action)return '<div class="working" role="status">Cart arriving</div>';
    // Keep this control and its accessible name stable across dawn.
    const day=1+Math.floor(p.downUntil/w.dayLength);
    return btn('use',key('E')+'<span>'+esc(action.label)+'<br>1s · Auto in <span data-pickup></span>s</span>',{
      css:'prompt',title:'Return to camp in one second. Automatic pickup on day '+day+' at '+clockAt(w,p.downUntil)+'.'
    });
  }
  if(crossing(p)){
    const f=clamp((w.tick-p.since)/(p.until-p.since),0,1);
    const mode=p.motion==='tow'?'Tow':'Ferry';
    const x=22+116*f;
    // Both the wake and the boat advance only on the shared clock.
    return '<div class="working passageLane">'+mode+' · '+Math.ceil((p.until-w.tick)/HZ)+'s left'+
      '<svg aria-hidden="true" viewBox="0 0 160 20">'+
      '<path fill="var(--brass)" d="M0 17l5-5 5 5zM4 6h1.5v9H4zM4 5h6L8 7l2 2H4zM150 17l5-5 5 5zM154 6h1.5v9H154zM154 5h6l-2 2 2 2h-6z"/>'+
      '<path stroke="var(--sea)" stroke-width="1.5" stroke-dasharray="2 4" d="M11 16h138"/>'+
      '<path stroke="var(--gold)" stroke-width="1.5" d="M11 16H'+x+'"/>'+
      '<g transform="translate('+x+' 0)"><path fill="var(--ivory)" d="M0 1v11h-8Q-3 7 0 1"/>'+
      '<path fill="var(--gold)" d="M2 4q2 4 6 8H2zM-9 13.5Q0 15 10 13l-4 5H-6z"/></g></svg></div>';
  }
  let label='';
  if(p.work&&geography(w.seed).nodes[p.work.key]?.kind!=='fish'){
    const f=Math.min(1,(w.tick-p.since)/(p.until-p.since));
    const task=p.work.build?parts[p.work.build][p.work.material]:'Gathering';
    label='<div class="working"><span style="width:'+(100*f)+'%"></span>'+task+'</div>';
  }else{
    const a=choices[app.cycleIndex]||choices[0];
    if(a){
      label=btn('use',key('E')+'<span>'+esc(a.label)+'</span>',{css:'prompt'+(a.ready?' nibble':'')});
      const count=choices.length;
      if(count>1){
        // Both arrows select. Only E or the centre button commits. Keep
        // the survey's dismount instruction clear of a competing Mount.
        const show=!(app.pin==='survey'&&a.kind==='orient');
        const before=show&&count>2&&choices[(app.cycleIndex+count-1)%count];
        const after=show&&choices[(app.cycleIndex+1)%count];
        label=actionArrow(true,before)+label+actionArrow(false,after);
      }
    }else if(p.counterUntil>w.tick)label='<div class="working">Strike now</div>';
  }
  return label;
}
function guideHTML(app,goal,horseMeters){
  const {w,p}=app;
  // Hidden keyboard tips can replace a touch prompt on every metre of a horse call.
  if(app.touch||app.settings.get('hints')!=='1')return '';
  if(p.health<=0||p.recovering||passenger(p))return '';
  if(atSea(p.x))return '<div class="tips">'+seaTip(p)+'</div>';
  if(hallAt(p.x))return '<div class="tips">'+key('M')+' Floor plan <i>·</i> '+key('E')+' Interact <i>·</i> '+key('Q')+' Other actions</div>';
  const close=p.mounted||distance(p,p.horse)<=saddleDistance;
  if(p.horseDue)return '<div class="tips">'+horseStatus(p,horseMeters)+'</div>';
  if(goal?.route&&!goal.stop){
    if(app.pin==='survey'&&app.choices[app.cycleIndex]?.kind==='orient')
      return '<div class="tips">Hold '+key('W')+' to walk</div>';
    const face=app.reading&&!app.room&&app.control.following?'':key('R')+' Face marker <i>·</i> ';
    return '<div class="tips">'+face+'Hold '+key('W')+' to follow <i>·</i> '+
      key(close?'G':'H')+' '+(p.mounted?'Dismount':close?'Mount':'Whistle')+'</div>';
  }
  if(w.tick>130*HZ&&p.story.opening)return '';
  return '<div class="tips">'+key('WASD')+' Move <i>·</i> '+key(',')+key('.')+' Turn or drag <i>·</i> '+key(close?'G':'H')+' '+(p.mounted?'Dismount':close?'Mount':'Whistle')+' <i>·</i> '+key('C')+' View</div>';
}
const touchBtn=(name,ic,title)=>'<button data-hold="'+name+'" aria-label="'+esc(title)+'">'+icon(ic,21)+'<span>'+esc(title)+'</span></button>';
const tap=(value,ic,label,title=label,id='fire')=>btn(id,'<span>'+esc(label)+'</span>',{icon:ic,title,value,size:20});
function touchButtons(w,p){
  if(p.health<=0||passenger(p))return '<div class="smallKeys">'+tap(undefined,'camera','View','View','camera')+'</div>';
  const care=tap('food','grain','Eat','Eat food')+tap('salve','health','Heal','Use medicine');
  if(atSea(p.x))return '<div class="smallKeys">'+tap(undefined,'camera','View','View','camera')+
    care+'</div><div class="combatKeys">'+
    (p.aboard?symbol('panel','sail','Sailing orders','crew')+(p.id===p.aboard?symbol('act','anchor','Anchor',JSON.stringify({kind:'hold'})):''):
    symbol('panel','map','Open chart','map'))+'</div>';
  const bow=hand(p).kind==='bow';
  const close=p.mounted||distance(p,p.horse)<=saddleDistance;
  return '<div class="smallKeys">'+tap('orient','compass','Face','Face your marker')+
    care+'</div>'+
    '<div class="smallKeys">'+tap(undefined,'camera','View','View','camera')+
    tap(close?'mount':'whistle','horse',p.mounted?'Off':close?'Mount':p.horseDue?'Called':'Call',
      p.mounted?'Dismount':close?'Mount horse':p.horseDue?'Check horse distance':'Whistle for horse')+
    (peaceful(w)?'':tap('switch',bow?'sword':'bow',bow?'Sword':'Bow','Switch sword and bow')+
      tap('lock','target','Foe','Face a foe'))+'</div><div class="combatKeys">'+
    (peaceful(w)?tap('craft','craft','Craft','Craft','panel'):touchBtn('guard',bow?'eye':'shield',bow?'Aim':'Guard'))+
    touchBtn('roll','roll','Roll')+
    (peaceful(w)?tap('camp','home','Town','Settlement','panel'):touchBtn('strike','sword','Strike'))+'</div>';
}
// The compass and objective already give the bearing and distance. Drop the
// duplicate world label while it would sit behind the HUD. Read geometry
// when a panel changes size, never during a turn of the camera.
function waypointSpace(dom){
  if(typeof ResizeObserver==='undefined')return {place:(x,y)=>y,overGoal:()=>false};
  const mapSpace={};
  let occupied=[],width=0,height=0,rem=15,goalBox;
  const fixed=[dom.objective,dom.status,dom.quick,dom.compass,dom.location,dom.actions,dom.touchButtons,dom.stick,dom.instrument];
  const alert=document.getElementById('alert');
  const observer=new ResizeObserver(()=>{
    ({width,height}=dom.pinOverlay.getBoundingClientRect());
    rem=parseFloat(getComputedStyle(document.documentElement).fontSize);
    const boxes=fixed.map(node=>node.getBoundingClientRect());
    occupied=boxes.filter(q=>q.width&&q.height);
    goalBox=boxes[0];
    // A wrapped interaction can stand taller than the default space
    // below a discovery notice. Reuse the measured top of the action.
    const action=boxes[fixed.indexOf(dom.actions)];
    // Reuse these measurements for the close map. No layout reads while turning.
    mapSpace.top=height>width&&goalBox.height&&goalBox.right>width/2?goalBox.bottom+6:0;
    mapSpace.bottom=action.top-6;
    alert?.style.setProperty('--above-actions',(action.height?Math.ceil(height-action.top)+8:0)+'px');
  });
  for(const node of [dom.pinOverlay,...fixed])observer.observe(node);
  // A distant bearing can sit below the compass on a short landscape
  // screen. Keep names close to the speaker's head.
  const offsets={waypoint:[0,1,2.25],quest:[0,1],diamond:[0],person:[0],horse:[0,1]};
  function overGoal(x,y){
    return goalBox?.height>0&&x-5*rem<goalBox.right&&x+5*rem>goalBox.left&&y-2.4*rem<goalBox.bottom&&y>goalBox.top;
  }
  return {overGoal,place,mapSpace};
  function place(x,y,text,css,taken,limit=height){
    // The marker is centred horizontally and drawn just above its anchor.
    const radius=css==='diamond'?6:(.8+text.length*.29)*rem,depth=css==='diamond'?12:1.65*rem;
    if(x<radius||x+radius>width||y<depth||y>height)return;
    const left=x-radius,right=x+radius;
    for(const offset of offsets[css]){
      const bottom=y+offset*rem,top=bottom-depth;
      if(bottom>height||bottom>limit)return;
      const overlaps=q=>right>q.left&&left<q.right&&top<q.bottom&&bottom>q.top;
      if(occupied.some(overlaps)||taken.some(overlaps))continue;
      taken.push({left,right,top,bottom});
      return bottom;
    }
  }
}

export function dashboard(app){
  const names=['hud','location','compass','instrument','status','quick','objective','actions','pinOverlay','hurt','touchButtons','stick','cursor'];
  const dom=Object.fromEntries(names.map(id=>[id,document.getElementById(id)]));
  dom.compass.removeAttribute?.('aria-hidden');
  dom.compass.setAttribute?.('role','img');
  // Keep the live region mounted. Countdown ticks and changing prompts
  // must not make a screen reader repeat a cold warning every frame.
  dom.popup=document.getElementById('popup');
  dom.actionBody=dom.actions.querySelector?.('.actionBody')||dom.actions;
  // Leave both arrow positions inert during repeated taps if every
  // action disappears, then give the empty space back to the scene.
  let holdArrows=0;
  dom.actions.addEventListener?.('pointerdown',e=>{
    if(e.target.closest('.cycle')||e.target.matches('.promptRow'))holdArrows=performance.now()+650;
  });
  dom.popup.hidden=false;
  const prior={},markers=waypointSpace(dom);
  let shown=null;
  const put=(id,s)=>{
    if(prior[id]===s)return;
    const focused=id==='actionBody'&&dom[id].contains?.(document.activeElement)&&document.activeElement.dataset.do;
    prior[id]=s;dom[id].innerHTML=s;
    if(id==='objective'||id==='actionBody'||id==='popup')illustrate(dom[id]);
    if(id==='actionBody'){
      const current=app.choices[app.cycleIndex];
      // Restore the same control, never transfer an arrow's focus to Use
      // or carry Enter across a change in the terms of an action.
      if(focused&&(focused!=='use'||samePrompt(shown,current)))
        dom[id].querySelector('[data-do="'+focused+'"]')?.focus({preventScroll:true});
      shown=current;
    }
  };
  // Keep focus and in-flight taps when the clock or distance updates.
  // A different destination panel still gets its own button.
  const objective=(label,page)=>{
    const html=btn('panel',label,{value:page});
    const target=dom.objective.firstElementChild;
    if(target?.dataset?.value!==page)return put('objective',html);
    if(prior.objective===html)return;
    prior.objective=html;target.innerHTML=label;illustrate(target);
  };
  let next=0,goal=null,following=false,lastKey='',lastSeq=-1,lastLosses='',lastBanner=0,lastTrial=-1;
  let lastRoute=null,chosen=null,pinPending=false,dogLeft=0;
  let lastHorseMeters=0;
  let dangerTick=-1,danger=null,hitUntil=0,loss=0,clearGoalUntil=0;
  const floats=[];
  // Let a rider hear a moving workshop keeper before passing the
  // six-metre conversation radius. The greeting never changes E or Q.
  const heard=new Set();
  let greeting=null,nextCall=0,heardDay=0;
  function passing(w,p,view,quiet){
    if(heardDay!==w.day){heardDay=w.day;heard.clear();greeting=null;}
    if(quiet||app.panel||p.work||p.trek||w.trial||p.aboard||p.swimming||passenger(p)||
       hallAt(p.x)||atSea(p.x)||!p.story.opening){
      greeting=null;
      return '';
    }
    if(greeting&&(w.tick>=greeting.until||inDanger(w,p)||gone(w,tradePin(greeting.id))||
      unavailable(w,tradePin(greeting.id))))greeting=null;
    if(!greeting&&w.tick>=nextCall&&(p.cart||p.speed>.1)){
      nextCall=w.tick+HZ/4;
      const q=roadVoice(w,p);
      if(!q||heard.has(q.id))return '';
      const at=carrierSpot(w,w.carriers.find(c=>c.trade===q.id));
      if(!view.project(at.x,floorAt(w,at.x,at.z)+1.3,at.z).visible)return '';
      heard.add(q.id);
      greeting={...q,until:w.tick+5*HZ};
      nextCall=w.tick+50*HZ;
    }
    return greeting?'<span class="passing"><b>'+esc(greeting.name)+'</b> · '+esc(greeting.text)+'</span>':'';
  }
  function refresh(){
    const {w,p}=app;
    if(app.pin?.startsWith('task-')&&!pinnedMission(w,p,app.pin))app.pin=null;
    if(app.pin?.startsWith('carrier-')&&gone(w,app.pin))app.pin=null;
    if(app.pin==='agreement'&&(!p.pact||gone(w,p.pact.npc)))app.pin=null;
    if(app.pin==='survey'&&!surveyGoal(w,p))app.pin=null;
    const route=[app.pinSlot,p.story.generation,app.pin].join('/');
    if(route!==lastRoute){
      lastRoute=route;chosen=null;pinPending=true;
    }
    // A stale tab can still navigate. Retry the pin only after saving recovers.
    if(pinPending&&!app.solo?.problem){
      rememberPin(w,p,app.pinSlot,app.pin);
      pinPending=false;
    }
    // A local field route borrows the objective until the player turns,
    // reaches the rows or follows a different marker. Leave the pin intact.
    if(!app.control.following||app.control.followingRoad)app.fieldRoute=null;
    // While maps change, there is no usable bearing to a land objective.
    goal=crossing(p)?null:app.fieldRoute?.()||playerGoal(app);
    const previous=app.choices?.[0];
    app.choices=prompts(w,p,app.pin,goal);
    // Keep people, work, rescues and tracked destinations on E. A passing
    // wagon comes before ordinary town-wide management, or first on Q.
    const freight=app.choices.find(a=>a.page==='freight');
    const wagon=p.health>0&&!passenger(p)&&app.chase?.choice();
    if(freight&&(app.practice||wagon))app.choices.splice(app.choices.indexOf(freight),1);
    if(wagon){
      const top=app.choices[0];
      const town=top?.kind==='page'&&!top.id&&(top.page==='camp'||top.page==='market'&&!goal?.trade);
      const riding=top?.kind==='mount'&&p.mounted&&!innDoor(p)&&!goal?.stop&&!goal?.surveyStop&&!goal?.atDoor;
      const stop=wagon.kind==='stopWagon'&&!urgentAction(top);
      app.choices.splice(!top||town||riding||stop?0:1,0,wagon);
    }
    // Preserve a deliberate Q selection as the same wagon passes into
    // or out of speaking range. selected() still checks the visible verb.
    if((chosen?.kind==='catchWagon'||chosen?.page==='freight')&&chosen.id===w.day)
      chosen=wagon||freight;
    // A visitor exists in this view only. Never promote it over a camp
    // action or let a hidden, distant or alarmed dog answer the player.
    const dog=app.view?.dog?.point;
    if(dog&&!p.cart&&app.choices.length&&!app.practice&&!app.panel&&!p.work&&!p.mounted&&!p.swimming&&
      p.health>0&&p.speed<=3&&!w.trial&&!app.aim&&distance(p,dog)<4.6&&siteAt(p)==='camp'&&!inDanger(w,p)&&
      app.view.project(dog.x,dog.y+.68,dog.z).visible&&clearPath(w,p,dog)){
      const gate=p.story.generation===1&&!!p.story.ties?.oda;
      app.choices.push({kind:'greetDog',gate,label:gate?'Say “gate” to the dog':'Greet the dog'});
    }
    // Q follows the action, not its old index. An arriving casualty still
    // gets the first prompt. Q can always step past an existing one.
    if(urgentAction(app.choices[0])&&!urgentAction(previous))chosen=null;
    const i=chosen?app.choices.findIndex(a=>samePrompt(a,chosen)):-1;
    if(i<0){
      if(chosen?.kind==='greetDog')dogLeft=performance.now()+350;
      chosen=null;
    }
    app.cycleIndex=Math.max(0,i);
  }
  function selected(){
    const seen=app.choices[app.cycleIndex];
    refresh();
    const action=app.choices[app.cycleIndex];
    if(samePrompt(seen,action))return dogLeft>performance.now()&&!urgentAction(action)?null:action;
    draw(performance.now(),true);
    return null;
  }
  function cycle(step=1){
    const count=app.choices.length;
    if(count<2)return;
    dogLeft=0;
    if(app.choices.at(-1)?.kind==='greetDog')app.view.dog?.linger();
    const i=(app.cycleIndex+step+count)%count;
    chosen=i?app.choices[i]:null;
    draw(performance.now(),true);
  }
  function draw(now,force=false){
    const {w,p,view,control}=app;
    if(!w||!p||!view)return;
    // A loss can arrive without an event. Refresh the action and bearing
    // in the same frame that removes the person from the scene.
    let losses=w.deceased?.join('|')||'';
    if(w.ensemble)for(const id in w.ensemble)if(w.ensemble[id]?.deceased)losses+='|'+id;
    // The horse can travel more than a metre between normal updates.
    // Keep the action hint in step with the marker above its head.
    const horseMeters=p.horseDue?Math.ceil(distance(p,p.horse)):0;
    // Show Talk on the frame road guidance stops. A tap on the prior
    // Face prompt still cannot open a conversation.
    if(force||now>=next||lastSeq!==w.seq||lastLosses!==losses||following!==!!control.following||horseMeters!==lastHorseMeters){
      lastHorseMeters=horseMeters;
      following=!!control.following;
      next=now+125;lastSeq=w.seq;lastLosses=losses;
      refresh();
      const night=hour(w)<5||hour(w)>19;
      const time=clockText(w);
      const at=activeSite(w,p);
      const rest=app.room&&restStatus(w,p);
      put('location',rest?btn('panel','<span>Rest '+rest.ids.length+'/'+rest.total+' · '+rest.seconds+'s</span>',{value:'party'}):
        app.clockHeld?btn('flow','<span>Paused · '+time+' '+icon('go',14)+'</span><b>'+esc(at)+'</b>',
          {title:'Resume time · '+at+' · Day '+w.day+' · '+time}):
        '<span>'+icon(w.weather==='storm'||w.weather==='rain'?'cloud':night?'moon':'sun',17)+' Day '+w.day+' · '+time+'</span><b>'+esc(at)+'</b>');
      if(p.aboard)put('instrument',crossing(p)?'':windDial(w,p));
      dangerTick=-1;
      put('status',vital(p,now<hitUntil?loss:0));
      put('quick',quick(p,app));
      const d=goal?Math.round(goal.meters??distance(goal.point,p)):0;
      const copy=objectiveCopy(w,p,app.pin,goal,app.roomMark);
      const arrived=goal?.here&&goal.site&&!goal.npc;
      const title=arrived?(goal.trade?'Open market':'Open journal'):goal?.trial?goal.title+' · '+goal.time+'s':copy?.title;
      const contact=goal?.record?PLACES[goal.site].name:goal?.npc&&contactName(w,p,goal.npc);
      const name=contact&&!title.includes(contact)?'<span class="compactName">'+esc(contact)+' · </span>':'';
      const point=goal?.record?'Record':copy?.place||(goal?.site?PLACES[goal.site].name:'');
      const help=app.clockHeld&&goal?.route&&app.settings.get('hints')==='1';
      const guiding=!!control.following&&!goal?.stop&&!app.panel;
      dom.hud.dataset.forward=String(guiding);
      const armed=guiding&&!app.room;
      const instruction=app.touch?(armed?'Push the stick up':'Tap Face · Push forward'):
        (armed?'Hold W to follow':'Press R · Hold W to follow');
      const tip=help?'<em class="roadHint">'+instruction+'</em>':'';
      if(crossing(p)){
        const port=p.motion==='tow'?ISLANDS[w.ships[p.id].from]:atSea(p.x)?PLACES.harbour:ISLANDS.roads;
        objective('<i>'+icon('sail',18)+'</i><span><b>'+esc(port.name)+'</b><em>Arrive '+esc(roadTime(w,p.until))+'</em></span>','map');
      }else if(!goal)put('objective','');
      else objective('<i>'+icon(goal.trial?'flag':'star',18)+'</i><span><b'+(goal.companion?' data-plain':'')+'>'+esc(title)+'</b>'+
        '<small>'+esc(copy.text)+'</small>'+(goal.here?'':'<em>'+name+esc(point)+(point?' · ':'')+
          '<span class="range">'+d+(goal.trek?' m away':' m')+'</span></em>')+tip+'</span>',
        app.fieldRoute?'camp':goal.trade&&goal.here?'market':goal.companion?'party':goal.mill?'mill':goal.tech?'tech':goal.trial?'trials':goal.carrier?'workshops':goal.indoor||goal.sea||goal.route&&!goal.npc?'map':'journal');
      const notice=warningText(app);
      const blocked=app.blockedRoute&&!goal?.here?'<span>Blocked · Map → Set route</span>':'';
      const line=passing(w,p,view,notice||blocked||app.clockHeld||goal?.here||urgentAction(app.choices[0]));
      put('popup',notice?esc(notice):blocked||line);
      dom.actions.classList?.toggle('holdArrows',now<holdArrows);
      put('actionBody','<div class="promptRow">'+panelActions(app)+'</div>'+(notice||app.clockHeld||blocked||line?'':guideHTML(app,goal,horseMeters)));
      if(p.health<=0){
        const countdown=dom.actionBody.querySelector?.('[data-pickup]');
        const seconds=String(Math.ceil((p.downUntil-w.tick)/HZ));
        if(countdown&&countdown.textContent!==seconds)countdown.textContent=seconds;
      }
      put('touchButtons',touchButtons(w,p));
      // Keep a receipt readable before showing a level or trial.
      const earned=app.awardUntil>now||document.getElementById('alert')?.matches?.('.lesson:not([hidden])');
      if(!earned&&!app.panel&&p.banner&&p.banner.at>lastBanner){
        lastBanner=p.banner.at;
        const text=milestone(p);
        if(text)app.notify(text,4200);
      }
      if(!earned&&p.lastTrial&&lastTrial!==p.lastTrial.at&&w.tick-p.lastTrial.at<4*HZ){
        lastTrial=p.lastTrial.at;app.notify(trialNotice(p.lastTrial),4500);
      }
    }
    // A parry window can be only three ticks long. Keep its cue independent
    // of the slower refresh used for the journal and navigation.
    if(!p.aboard){
      if(dangerTick!==w.tick){
        dangerTick=w.tick;
        danger=!passenger(p)&&app.settings.get('warnings')==='1'&&!peaceful(w)?warning(w,p):null;
      }
      put('instrument',danger?attackCue(danger,w.tick,control.yaw,app.settings.get('motion')==='reduced'):'');
    }
    showSight(dom.cursor,app);
    const site=goal?.route?siteAt(p):'';
    const mark=displayGoal(w,goal,site,app.fieldRoute);
    const k=[control.yaw.toFixed(2),mark&&!mark.here?bearing(p,mark.point).toFixed(2):'',mark?.route,mark?.stop,site].join('/');
    if(k!==lastKey){put('compass',compass(dom.compass,p,control.yaw,mark,site));lastKey=k;}
    const reduced=app.settings.get('motion')==='reduced';
    dom.hurt.style.opacity=reduced?'0':String(clamp((p.hitAt+10-w.tick)/12,0,.75));
    const out=[],bystanders=[],taken=[];
    const pawn=view.playerBox?.();
    if(pawn)taken.push(pawn);
    function tag(q,height,text,css,dy=0,contact=false){
      const floor=floorAt(w,q.x,q.z);
      const ground=atSea(q.x)?Math.max(floor,tideLevel(w)):floor;
      const pt=view.project(q.x,ground+height,q.z);
      if(!pt.visible)return;
      let y=pt.y-dy;
      if(contact&&!view.atlas){
        // The objective already names the contact. Keep just the diamond
        // above their head if the name would cover their face or the HUD.
        const crown=view.project(q.x,ground+1.88,q.z);
        y=markers.place(pt.x,y,text,css,taken,crown.y);
        if(y===undefined&&crown.visible){
          const x=Math.round(crown.x),bottom=Math.round(crown.y);
          if(markers.place(x,bottom,'','diamond',taken)!==undefined)
            out.push('<svg class="marker quest" width="12" height="12" style="left:'+x+'px;top:'+bottom+'px"><path d="M6 1 11 6 6 11 1 6Z"/></svg>');
          return;
        }
      }else if(css==='waypoint'||css==='quest'||css==='person'||css==='horse')y=markers.place(pt.x,y,text,css,taken);
      if((css.startsWith('foe')||css==='damage')&&markers.overGoal(pt.x,y))clearGoalUntil=now+680;
      if(y===undefined)return;
      out.push('<span class="marker '+css+'" style="left:'+Math.round(pt.x)+'px;top:'+Math.round(y)+'px">'+text+'</span>');
    }
    function nameTag(q,height,text,active,call){
      const css=active||call?'quest':'person';
      if(css==='quest')text='◆ '+text;
      if(active)tag(q,height,text,css,0,true);
      else bystanders.push({q,height,text,css});
    }
    if(atSea(p.x))for(const c of seaPeople){
      if(gone(w,c.id))continue;
      const q=ISLANDS[c.site].keeper;
      if(distance(p,q)<17)nameTag(q,2.14,esc(c.name));
    }
    const people=hallAt(p.x)||atSea(p.x)?[]:localCast(p.story,w);
    const desk=goal?.record&&WORKERS.find(q=>q.id===goal.npc);
    if(desk&&distance(p,desk)<=42)tag(desk,1.36,'◆ Record','quest');
    for(const c of people){
      if(gone(w,c.id))continue;
      const q=residentSpot(w,c.id),d=distance(p,q),goalNPC=goal?.npc===c.id&&!goal.waiting;
      if(d>(goalNPC?42:12))continue;
      const call=appeal(w,p,c.id);
      nameTag(q,2.22,esc(c.name)+(call?' · '+esc(call.need):''),goalNPC,call);
    }
    if(!hallAt(p.x)&&!atSea(p.x))for(const c of w.carriers){
      if(gone(w,tradePin(c.trade)))continue;
      const q=carrierSpot(w,c),active=goal?.carrier===c.trade;
      if(distance(p,q)<(active?42:c.trade===greeting?.id?16:10))nameTag(q,2.28,esc(wayfarer(w.seed,c.trade).name),active);
    }
    const ally=goal?.companion&&goal.point.id===goal.companion?goal.companion:null;
    if(mark&&!mark.route&&!mark.here&&(!ally||distance(p,mark.point)>38)&&(!mark.carrier||distance(p,mark.point)>=42)&&
      (!mark.npc||mark.npc==='home'||mark.waiting||distance(p,mark.point)>42)){
      const d=distance(p,mark.point);
      tag(mark.point,mark.npc==='home'?1.36:2.3,'◆ '+(d>7?Math.round(d)+' m':''),'waypoint');
    }
    // Place the destination first so a bystander's name cannot cover it.
    for(const {q,height,text,css} of bystanders)tag(q,height,text,css);
    for(const q of Object.values(w.players)){
      if(q.id===p.id||!q.online||p.aboard&&q.aboard===p.aboard||distance(p,q)>38)continue;
      tag(q,q.mounted?3.36:2.24,(q.id===ally?'◆ ':'')+(q.health>0?'':'Help · ')+esc(q.title),'ally');
    }
    if(!p.mounted&&p.horseDue)tag(p.horse,2.6,'Horse · '+horseMeters+' m','horse');
    else if(!app.touch&&!p.cart&&!p.mounted&&distance(p,p.horse)<=saddleDistance&&w.tick<HZ*27)tag(p.horse,2.5,'Horse · G','horse');
    for(const e of w.enemies){
      if(e.health<=0||distance(p,e)>24||gone(w,e.id))continue;
      const height=view.atlas?(e.kind==='wolf'?2.32:2.92):null;
      if(unavailable(w,e.id)){
        tag(e,height??1.65,esc(FOE_NAMES[e.kind])+' · Resting','person');
        continue;
      }
      const label=e.block?'Guard up':e.torch?'Torch bearer':FOE_NAMES[e.kind];
      tag(e,height??(e.kind==='wolf'?1.4:2.35),esc(label)+'<i><b style="width:'+(100*e.health/e.max)+'%"></b></i>',e.id===control.target?'foe selected':'foe');
    }
    for(const q of w.herds)if(q.kind==='boar'&&distance(p,q)<14){
      if(q.motion==='warn')tag(q,1.65,'Step aside · '+Math.max(0,(q.until-w.tick)/HZ).toFixed(1)+' s','foe');
      else if(q.motion==='charge')tag(q,1.65,'Charging','foe');
    }else if(q.kind==='sheep'&&distance(p,q)<8){
      const name=lambName(p,q);
      if(name&&clearPath(w,p,q))tag(q,1.28,esc(name),'person');
    }
    const action=app.choices[app.cycleIndex];
    if(action?.kind==='enter')tag(action.point,1.45,'◆','quest');
    if(action?.kind==='gather'&&action.point)tag(action.point,action.point.kind==='wood'?1.75:1.26,'✧','patch');
    for(let i=floats.length-1;i>=0;i--){
      const f=floats[i],t=now-f.at;
      if(t>960){floats.splice(i,1);continue;}
      tag(f.e,f.height,'−'+f.e.amount,'damage',38+(reduced?0:t*.035));
    }
    // Leave the layout in place so that a hidden card cannot immediately
    // reappear and flicker, and never take a focused link away.
    dom.objective.classList?.toggle('yieldGoal',now<clearGoalUntil);
    put('pinOverlay',out.join(''));
  }
  // A player's own number can land directly over an untouched attacker
  // in third person. Keep it on the health meter, even with motion reduced.
  function hit(e){
    if(!Number.isFinite(e.amount)||e.amount<=0)return;
    const at=performance.now();
    if(e.actor===app.p.id){
      loss=e.amount;hitUntil=at+1200;
      next=0;
    }else if(floats.length<14){
      const wolf=app.w.enemies.some(q=>q.id===e.actor&&q.kind==='wolf');
      floats.push({e,at,height:app.view.atlas?(wolf?2.32:2.92):(wolf?1.4:2.35)});
    }
  }
  return {draw,refresh,selected,cycle,hit,mapSpace:markers.mapSpace,
    reset(){clearGoalUntil=hitUntil=loss=0;heardDay=nextCall=holdArrows=0;greeting=null;lastSeq=-1;lastBanner=app.p?.banner?.at||0;lastTrial=app.p?.lastTrial?.at??-1;lastKey='';lastRoute=chosen=goal=null;floats.length=0;}};
}
