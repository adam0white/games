// The local game, tests and Durable Object all run this same authority. No DOM,
// wall clock, sockets or private login data in the save. All inputs are intents.
import { CURRENT_HF, currentRules, learningRules } from './rules.js';
import { raiseBell, ringBell } from './marsh-bell.js';
import { TRAVELLERS, CLOTH, STYLES, FRAMES, SCARVES, travellerName } from './traveller.js';
import { reservedName } from './story/people.js';
import { featuresOf, featureKeys, shapes } from './faces.js';
import { newRace, millDusk, millOrder } from './millrace.js';
import { openRoads, travellingWorkshops, moveCarriers, joinRoad } from './wayfarers.js';
import { alight, cartConnection, cartStep } from './cart.js';
import { fit } from './orbs.js';
import { openFields } from './village-fields.js';
import { arrivalTick, clockAt } from './workdays.js';
import { urgent } from './attendance.js';
import { unavailable } from './absence.js';
import { stepVisits } from './errands.js';
import { createOrchard, advanceOrchard, tendOrchard } from './nature-jays.js';
import { atSea } from './tidewater.js';
import { newPorts, restock } from './coast.js';
import { navigate, cross, crossingConnection, crossingStep, keepDry, fleet, releaseSeat, castOff, meetingAt } from './navigation.js';
import { weatherFor, survey } from './survey.js';
import { expirePacts, negotiate } from './contracts.js';
import { parseWorld } from './checkpoint.js';
import { speaker, treatyDawn } from './story/treaty.js';
import { host } from '../hf/roles.js';
import { newSounders, overnightWatch, soundersAtRest, sounderStep, trailWork } from './sounder.js';
import { leaveFood, giveShare } from './road-kitchens.js';
import { recordDay } from './annals.js';
import { noteWagon } from './story/inquest.js';
import { createStory } from './story/index.js';
import { newHalls, nearStation, enter, leave, workStation } from './vaults.js';
import { hallAt, geography, inFootprint, PLACES, SPAWN, blocked, clamp, distance, findSpace, siteAt } from './valley.js';
import { DIFFICULTIES, DAY_LENGTH, PARTY_DAY, HZ, busy, crossing, event, fail, intent, maintain, moveHero, mount, whistle, pass, passenger, perform, players, playing, rise, restRecovery, settleSteps } from './mechanics.js';
import { populate, combatStep, requestDuel, rollAway, strike } from './combat.js';
import { aidTrial, propose, stepTrials, trialFlood } from './challenges.js';
import { WORKS, GOODS, equip, gain, makeGear, study, knows, give } from './progress.js';
import { loadMargin, loadSummary, reconcileSlip, listGear, freight, acceptTrade, advanceCaravan, cancelOffer, dawnMarkets, stepPosts, deal, fulfil, newCaravan, newMarkets, newResidents, offerTrade } from './economy.js';
import { handleCoat } from './story/coat-work.js';
import { askResident, nearby, build, danger, recoverySeconds, farm, feedHorse, findCache, gather, journey, make, reel, repair, research, salvage, shear, storyChoice, tend, use, warm, warmMeal, warmSeat, workStep } from './life.js';

export const REVISION=9;
export const FULL_REVISION=10;
export const MAX_PARTY=6;
export { SEASONS } from './survey.js';
export { TRAVELLERS, CLOTH, STYLES };
const index=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<max?n:0;
export function appearance(raw,slot=0){
  const look=raw&&typeof raw==='object'?raw:{};
  // The first valley receipts predate the optional fitting controls.
  // If any are selected, normalize the complete set before sharing it.
  const face=featureKeys.some(k=>Object.hasOwn(look,k))?featuresOf(look):{};
  const alias=travellerName(look.alias);
  return {...face,...(alias?{alias}:{}),
    ...(Object.hasOwn(look,'frame')?{frame:index(look.frame,FRAMES.length)}:{}),
    ...(SCARVES.includes(look.scarfDye)?{scarfDye:look.scarfDye}:{}),
    name:index(look.name??slot,TRAVELLERS.length),sex:look.sex==='female'?'female':'male',
    face:index(look.face,shapes.length),skin:index(look.skin??2,6),hair:index(look.hair??1,7),style:STYLES.includes(look.style)?look.style:'crop',
    color:CLOTH.includes(look.color)?look.color:CLOTH[slot%CLOTH.length],beard:look.beard===true};
}
function climate(w){
  Object.assign(w,weatherFor(w,w.day));
  w.flood=w.naturalFlood/(1+w.built.levee*.62);
}
export function createWorld({seed=1,difficulty='road',full=false,lived=false,hf,rules,dayLength=DAY_LENGTH}={}){
  if(!Object.hasOwn(DIFFICULTIES,difficulty)||typeof difficulty!=='string')throw new Error('Unknown difficulty.');
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new Error('Choose a 32-bit valley seed.');
  const learning=learningRules({lived:full&&lived?1:0,hf,rules});
  if((rules!==undefined||hf===CURRENT_HF)&&!learning)throw new Error('Unknown valley rules.');
  if(dayLength!==DAY_LENGTH&&!(dayLength===PARTY_DAY&&learning))
    throw new Error('Unknown valley calendar.');
  const w={version:full?FULL_REVISION:REVISION,seed,difficulty,tick:0,day:1,dayTime:0,dayLength,
    players:{},race:newRace(),visits:{},consumption:{},carriers:travellingWorkshops(),orchard:createOrchard(seed),ships:{},ports:newPorts(),signals:[],serial:0,seq:0,events:[],regrow:{},market:newMarkets(seed),tech:[],
    built:Object.fromEntries(Object.keys(WORKS).map(k=>[k,0])),crop:null,stores:{grain:0},
    marks:{falls:null,summit:null},bellAt:-1,offers:[],trial:null,halls:newHalls()};
  if(lived&&full)w.lived=1;
  if(rules!==undefined)w.rules=rules;
  climate(w);
  w.residents=newResidents(w);w.caravan=newCaravan(w);noteWagon(w);populate(w);
  if(learning)w.hf=hf;
  newSounders(w);
  // Full hosts attach before the first decision. Do not charge a stall
  // for an opening trade that no traveller has accepted.
  if(!full)openRoads(w);
  return w;
}
const newStats=()=>({trade:0,passiveTrade:0,orders:0,kills:0,falls:0,harvest:0,fish:0,craft:0,explore:1,build:0,duels:0,research:0,rescue:0,wins:0,charters:0,landings:0,shipments:0});
// Separate standing places beside the fire. The fifth and sixth travellers
// used to spawn on the far side of the tent, outside Mara’s opening prompt.
// Traveller x,z, horse x,z and a bearing towards Mara.
const campPlaces=[
  [SPAWN.x,SPAWN.z,-42.8,25.1,SPAWN.yaw],
  [-37.6,28.05,-39.9,30.2,0.47],
  [-36.1,27.45,-37.75,31.2,0.12],
  [-33.35,26.2,-30.1,28.5,-0.76],
  [-39.8,25.3,-43.73,27.2,1.26],
  [-38.15,24.7,-41.35,27.4,1.33]
];
// Openings in 2.4. The last value turns the waiting horse.
const openCamp=[
  [SPAWN.x,SPAWN.z,-42.94,28.71,SPAWN.yaw,0.98],
  [-37.6,28.05,-39.23,29.52,0.47,0.06],
  [-36.1,27.45,-34.51,27.86,0.12,1.57],
  [-33.35,26.2,-29.96,27.94,-0.76,-0.2],
  [-40.4,25.89,-42.85,25.05,1.26,1.02],
  [-38.15,24.26,-36.68,22.32,1.33,-0.08]
];
export function addPlayer(w,id,raw={}){
  if(typeof id!=='string'||!/^p[1-6]$/.test(id)||Object.hasOwn(w.players,id))throw new Error('Unavailable party slot.');
  const slot=Number(id.slice(1))-1,look=appearance(raw,slot);
  // Keep a traveller distinct from all six households' future heirs.
  // A seat suffix cannot be typed or reassigned by another seat.
  const base=look.alias||TRAVELLERS[look.name],key=base.toLowerCase();
  const taken=reservedName(key)||Object.values(w.players).some(p=>p.title.toLowerCase()===key);
  const title=taken?base+' '+(slot+1):base;
  const [x,z,hx,hz,yaw,facing]=(currentRules(w)?openCamp:campPlaces)[slot];
  const origin=findSpace(w,x,z),horse=findSpace(w,hx,hz,.67);
  if(facing!=null)horse.yaw=facing;
  const bag=Object.fromEntries(Object.keys(GOODS).map(key=>[key,0]));
  give(bag,{coin:15,wood:4,stone:2,grain:3,fish:1,herb:1,salve:1,bread:2,wool:1,arrow:12});
  if(w.difficulty==='iron'||w.difficulty==='winter')Object.assign(bag,{coin:8,wood:2,grain:1,bread:1});
  const p=w.players[id]={
    id,title,look,...origin,yaw,speed:0,online:true,health:100,stamina:100,hunger:90,warmth:96,wetness:0,
    hitAt:-400,downUntil:0,protectedUntil:0,block:false,guardSince:0,swimming:false,sailing:false,climb:false,
    mounted:false,horse,horseDue:0,
    work:null,attack:null,motion:'',since:0,until:0,counterUntil:0,combo:0,chainUntil:0,
    ready:null,sleepUntil:0,duel:'',duelUntil:0,invite:null,
    story:createStory({seed:w.seed,difficulty:w.difficulty,household:slot}),stats:newStats(),
    xp:0,practice:{},skills:[],gear:[],worn:{},bag,banner:null,records:{},lastTrial:null,
    solicited:[],trek:null,patterns:{},aboard:null,course:null,coasts:[],manifests:[],cargo:null,delivered:false,straits:null,
    pact:null,lastPact:null,milling:null,visited:['camp'],finds:[],artifacts:[],fittings:{},tradeToday:[],bought:{},orders:[],duelled:[],helped:[],collected:0
  };
  if(currentRules(w))p.foodDue=p.fireTicks=0;
  p.story.name=p.title;
  p.worn.hand=makeGear(w,p,'sword','camp').id;
  p.worn.body=makeGear(w,p,'coat','camp').id;
  makeGear(w,p,'bow','camp');
  host(w)?.travellers?.join(p);
  event(w,'arrive',p,p.title+' arrived in Greywood.',p.id);
  return p;
}
export function connect(w,id,online){
  if(!Object.hasOwn(w.players,id))return false;
  const p=w.players[id];
  if(p.online===online)return true;
  p.online=online;p.speed=0;p.block=false;p.invite=p.ready=null;p.sleepUntil=0;
  if(p.cart)cartConnection(w,p,online);
  if(crossing(p))crossingConnection(w,p,online);
  if(!online){
    settleSteps(w,p);
    if(p.motion==='warm')p.motion='';
    if(p.aboard&&!crossing(p))castOff(w,p);
    if(p.duel&&w.players[p.duel])w.players[p.duel].duel='';
    if(w.lived===1&&p.work)p.until=w.tick;
    p.duel='';p.work=p.attack=null;
  }else if(!crossing(p)){
    // A passenger resumes at the saved departure point, including at sea.
    if(atSea(p.x))keepDry(w,p);
    else if(!p.cart&&blocked(w,p.x,p.z,.34))Object.assign(p,findSpace(w,p.x,p.z));
  }
  event(w,online?'arrive':'depart',p,p.title+(online?' returned.':' left the party.'),p.id);
  return true;
}
// The vote can raise a building on a spot a player or horse occupied
// overnight. Move only occupants of new foundations to the nearest safe patch.
function resettle(w){
  const plots=geography(w.seed).keys[w.treaty.outcome];
  const clear=(q,r)=>{
    const b=plots.find(b=>inFootprint(q.x,q.z,b,r));
    if(!b)return;
    const point=findSpace(w,q.x,q.z,r);
    const to=distance(q,point)<12?point:findSpace(w,PLACES[b.site].x,PLACES[b.site].z,r);
    Object.assign(q,to);if('speed' in q)q.speed=0;
  };
  for(const q of Object.values(w.players)){
    if(passenger(q))continue;
    clear(q,q.mounted?.71:.4);clear(q.horse,.71);
  }
  for(const q of [...w.herds,...w.enemies]){clear(q,.52);clear(q.home,.52);}
}
function dawn(w){
  if(w.version===FULL_REVISION)recordDay(w);
  millDusk(w);
  w.day++;w.dayTime=0;
  climate(w);w.visits={};advanceOrchard(w);
  if(w.crop&&w.weather==='storm'&&!w.built.levee&&!knows(w,'garden'))w.crop.ready++;
  if(w.crop&&w.weather==='rain')w.crop.tended=true;
  expirePacts(w);
  dawnMarkets(w);restock(w);
  const built=w.treaty?.outcome;
  const answer=treatyDawn(w);
  if(!built&&w.treaty?.outcome)resettle(w);
  ringBell(w);
  openRoads(w);if(!host(w))openFields(w);
  for(const p of Object.values(w.players)){
    p.solicited=[];p.manifests=[];p.delivered=false;
    p.tradeToday=[];p.bought={};p.orders=[];p.duelled=[];p.helped=[];p.sleepUntil=0;
  }
  for(const [key,t] of Object.entries(w.regrow))if(t<=w.tick)delete w.regrow[key];
  event(w,'dawn',PLACES.camp,'Day '+w.day+' · '+w.season+' · '+w.weather);
  if(answer)event(w,answer.kind,PLACES[answer.site],answer.text);
}
function wagonStep(w){
  if(w.tick%HZ!==0||!advanceCaravan(w))return;
  const c=w.caravan;
  event(w,'cargo',PLACES[c.recalled?c.route[0]:c.route.at(-1)],c.recalled?'The ford closed. The cargo came back.':'The wagon reached '+PLACES[c.route.at(-1)].name+'. Orders paid.');
}
// A stall pays the first carrier to reach it. Preserve the same once-a-second
// order as active play, including the wagon before a simultaneous workshop.
// Sleep covers no walking distance and does not teach a pattern.
function overnightTrade(w,party){
  const actors=host(w);
  const start=w.tick-w.dayTime,end=start+w.dayLength;
  const arrivals=new Set();
  for(const c of w.carriers)if(c.trip){
    arrivals.add(arrivalTick(c.trip));
    if(c.trip.forage?.finish>w.tick)arrivals.add(c.trip.forage.finish);
  }
  const watch=overnightWatch(w);
  // A full workshop may accept a job after the party has gone to bed.
  // Recheck live due times. A lesson never credits slept distance.
  function through(until){
    for(let t=w.tick+1;t<=until&&t<end;t++){
      actors?.before?.(true);
      w.tick=t;w.dayTime=t-start;
      if(t%HZ===0){
        wagonStep(w);
        if(arrivals.delete(t)||actors?.workshops&&w.carriers.some(c=>c.trip&&
          (c.trip.closed||arrivalTick(c.trip)===t||c.trip.forage?.finish===t||
            c.trip.depart===t&&w.lived===1&&w.tech.includes('ledger'))))moveCarriers(w,true);
      }
      if(!actors)stepPosts(w);
      if(actors?.visits&&Object.keys(w.visits).length)stepVisits(w);
      watch();
      actors?.after?.(true);
    }
  }
  function finish(){
    through(end-1);
    soundersAtRest(w);
    actors?.before?.(true);
    w.tick=end;w.dayTime=w.dayLength;
    const result=wake(w,party);
    actors?.after?.(true);
    return result;
  }
  return {end,through,finish};
}
export function sheltered(w,p){
  if(atSea(p.x))return !!meetingAt(p);
  if(hallAt(p.x)==='inn')return !!nearStation(w.seed,p,'rest');
  return ['camp','hill','mine','mill','keep','harbour','marsh','woods','hollow'].includes(siteAt(p));
}
// Only online travellers count. The earliest vote expires first. A disconnect
// never fast-forwards time, even if everyone still present had voted.
export function restStatus(w,p){
  const party=players(w),votes=party.filter(q=>q.sleepUntil>w.tick);
  if(!votes.length)return null;
  // Natural dawn clears all votes, even when their 30 seconds are not up.
  const first=Math.min(w.tick+w.dayLength-w.dayTime,...votes.map(q=>q.sleepUntil));
  return {ids:votes.map(q=>q.id),total:party.length,mine:p.sleepUntil>w.tick,seconds:Math.ceil((first-w.tick)/HZ)};
}
function sleep(w,p,pending){
  const valid=q=>sheltered(w,q)&&!q.mounted&&q.health>0&&!danger(w,q)&&!busy(w,q);
  if(w.trial)return fail('Finish the challenge before resting.');
  if(p.mounted)return fail('Dismount to rest.');
  if(!sheltered(w,p))return fail('Find shelter to rest.');
  const seconds=recoverySeconds(w,p);
  if(seconds)return fail('Just hurt · Return to play for '+seconds+'s before resting.');
  if(!valid(p))return fail('Get clear of danger to rest.');
  p.ready=null;p.sleepUntil=w.tick+30*HZ;
  const party=players(w);
  if(!party.every(q=>valid(q)&&q.sleepUntil>w.tick)){
    event(w,'request',p,p.title+' wants to sleep until dawn. Rest at a shelter to agree.');
    return pass('Rest requested · '+restStatus(w,p).seconds+'s to agree at shelter.');
  }
  for(const q of party)settleSteps(w,q);
  const night=overnightTrade(w,party);
  if(pending){pending.night=night;return null;}
  return night.finish();
}
export { restFood } from './mechanics.js';
function wake(w,party){
  w.shots=[];w.fires=[];
  for(const e of w.enemies){e.attack=null;Object.assign(e,e.home);e.speed=0;e.until=0;}
  for(const q of party){
    if(q.motion==='warm')q.motion='';
    q.stamina=100;q.warmth=100;q.wetness=0;q.ready=null;q.invite=null;
    Object.assign(q,restRecovery(w,q));
  }
  dawn(w);
  return pass('Morning in the valley.');
}
export function granaryShare(w,p){
  return w.built.granary&&siteAt(p)==='camp'&&p.collected!==w.day?
    Math.min(w.stores.grain,2+w.built.granary):0;
}
function claim(w,p,a){
  const n=granaryShare(w,p);
  if(!n)return fail('No barley available here today.');
  if(a.amount!==undefined&&a.amount!==n||a.day!==undefined&&a.day!==w.day)
    return fail('The granary share changed. Check the store again.');
  w.stores.grain-=n;p.bag.grain+=n;p.collected=w.day;
  return pass('+'+n+' barley from the granary.');
}
function transaction(w,p,kind,error,text){
  if(error)return fail(error);
  event(w,kind,p,'',p.id);return pass(text);
}
// A restored world is only the public part of a full save. Refuse to
// advance it with the earlier economy while its private actors are absent.
function actorsFor(w){
  const actors=host(w);
  if(w.version===FULL_REVISION&&!actors)throw Error('Restore the resident clocks before playing.');
  return actors;
}
function dispatch(w,p,a,pending,archived=false){
  const actors=actorsFor(w);
  if(!a||typeof a!=='object'||typeof a.kind!=='string')return fail('Choose an action.');
  if(a.kind==='rest'&&Object.hasOwn(a,'cancel')){
    if(a.cancel!==true||!(p.sleepUntil>w.tick))return fail('You have no rest request to withdraw.');
    p.sleepUntil=0;
    return pass('Rest request withdrawn.');
  }
  if(p.health<=0){
    if(a.kind!=='rise')return fail('Wait for help or return to camp.');
    // Only an accepted return in an earlier solo log can skip the wait.
    if(archived&&w.lived!==1&&a.since===undefined){
      if(p.aboard)releaseSeat(w,p);
      rise(w,p);return pass();
    }
    if(a.since!==p.since)return fail('That fall has ended.');
    if(p.downUntil<=w.tick+HZ)return fail('The cart is already coming.');
    // Keep the original fall and location. A companion can still help
    // until maintain collects the fare at the new deadline.
    p.until=p.downUntil=w.tick+HZ;
    return pass();
  }
  if(p.cart)return a.kind==='alight'?alight(w,p,a):fail('Get off the cart first.');
  if(a.kind==='reel')return reel(w,p);
  if(a.kind==='cancel'){
    if(!p.work)return fail('There is no work to stop.');
    p.work=null;p.until=w.tick;return pass('Stopped.');
  }
  if(a.kind==='duel'&&a.id==='leave')return requestDuel(w,p,a.id);
  if(busy(w,p))return fail('Finish your action first.');
  if(a.warmMeal===true){
    const quote=warmMeal(w,p);
    if(!quote||!Object.entries(quote.action).every(([k,v])=>a[k]===v))
      return fail('Check your warmth and spare supplies again.');
  }
  if(a.kind==='passage')return cross(w,p,danger(w,p),a,archived);
  if(a.kind==='contract'&&a.action==='release')return negotiate(w,p,a,false);
  if(a.kind==='dropSlip'){
    if(!p.tradeSlip)return fail('No load is marked.');
    delete p.tradeSlip;
    return pass('Trade note cleared. Your pack is unchanged.');
  }
  if(a.kind==='coat')return handleCoat(w,p,a);
  if(a.kind==='repair')return repair(w,p,a.id,siteAt(p),a);
  // 2.2 recorded refusals at sea. Only the new Workshops action can
  // end a walk from the islands. The original replay still sees a refusal.
  const parting=a.kind==='road'&&a.action==='leave'&&a.fromSea===true;
  if(atSea(p.x)&&!parting&&!['study','equip','use','craft','salvage','tend','withdraw','rest'].includes(a.kind))return navigate(w,p,a,archived);
  const site=siteAt(p);
  switch(a.kind){
    case 'enter':return enter(w,p,a.id);
    case 'leave':return leave(w,p);
    case 'survey':return survey(w,p,a.id,w.version===FULL_REVISION&&!a.measure);
    case 'station':return workStation(w,p,a.id,a.method);
    case 'strike':return strike(w,p,a);
    case 'roll':return rollAway(w,p,a);
    case 'mount':return mount(w,p);
    case 'whistle':return whistle(w,p);
    case 'duel':return requestDuel(w,p,a.id);
    case 'tend':return tend(w,p,a.id);
    case 'trial':{
      const result=propose(w,p,a.id);
      if(result.ok)p.sleepUntil=0;
      return result;
    }
    case 'aid':return aidTrial(w,p,a.action);
    case 'choice':case 'help':case 'contract':{
      // An open conversation can outlast the post's shift. Check the
      // deadline before the turn changes, and interrupt only on success.
      if(typeof a.npc==='string'&&unavailable(w,a.npc))return fail('They’re resting. Try again later.');
      const post=typeof a.npc==='string'&&w.postTraffic?.[a.npc];
      const asleep=post?.action==='sleep'&&nearby(w,p,a.npc);
      if(asleep&&!urgent(w,p,a.npc,a))
        return fail(post.retryAt?'They’re asleep. Try again around '+clockAt(w,post.retryAt)+'.':'They’re asleep.');
      if(a.kind==='help'&&actors?.sayPlank){
        const answer=actors.sayPlank(p,a);
        if(answer)return answer;
      }
      const result=a.kind==='choice'?storyChoice(w,p,a):a.kind==='help'?askResident(w,p,a):
        negotiate(w,p,a,typeof a.npc==='string'&&nearby(w,p,a.npc),archived);
      if(result.ok)actors?.rememberBarley?.(p,a);
      if(asleep&&result.ok)actors?.wake?.(a.npc);
      return result;
    }
    case 'gather':return gather(w,p,a.key);
    case 'feed':return feedHorse(w,p,a.grain);
    case 'use':return use(w,p,a.key,a);
    case 'warm':return warm(w,p,a.id);
    case 'shear':return shear(w,p,a.id);
    case 'cache':return findCache(w,p,a.id);
    case 'travel':return journey(w,p,a.id,a.fare,a,archived);
    case 'rest':return sleep(w,p,pending);
    case 'claim':return claim(w,p,a);
    case 'giveShare':return giveShare(w,p,a,granaryShare(w,p));
    case 'provision':return actors?leaveFood(w,p,site,a):fail('This valley has no road kitchens.');
    case 'build':return build(w,p,a.id,a.rank,a);
    case 'marshBell':return raiseBell(w,p,a);
    case 'farm':return farm(w,p,a.id);
    case 'wild':return trailWork(w,p,a);
    case 'orchard':{
      const r=tendOrchard(w,p,a.id);
      if(!r.ok)return r;
      perform(w,p,'gather',1.05);
      p.bag[r.reward]+=r.amount;gain(p,r.reward==='wood'?3:12,'forage');
      event(w,'gather',p,'',p.id);
      return pass(r.message);
    }
    case 'research':return research(w,p,a.id);
    case 'mill':return millOrder(w,p,a);
    case 'craft':return make(w,p,a.id,a.smithAt);
    case 'salvage':return salvage(w,p,a.id);
    case 'study':return transaction(w,p,'idea',study(p,a.id),'Talent learned.');
    case 'equip':return transaction(w,p,'equip',equip(p,a.id,a.method==='ready'&&learningRules(w)),'');
    case 'freight':return transaction(w,p,'cargo',freight(w,p,a),a.method==='rig'?'The wagon is moving.':'Loaded. Payment on arrival. If the ford closes, you get your goods back.');
    case 'order':case 'deal':{
      const pending=p.tradeSlip&&!p.tradeSlip.finished,before=p.bag.coin;
      const result=a.kind==='order'?
        transaction(w,p,'coin',fulfil(w,p,site,a.id,a.load),'Order fulfilled.'):
        transaction(w,p,'coin',deal(w,p,site,a),'');
      if(result.ok&&a.kind==='order')result.message='Order fulfilled · +'+(p.bag.coin-before)+' crowns';
      if(result.ok&&pending&&p.tradeSlip?.finished){
        const {earned}=p.tradeSlip;
        result.margin=loadMargin(p.tradeSlip);
        result.message='Sold for '+earned+(earned===1?' crown':' crowns')+' · '+loadSummary(w,p.tradeSlip)+'.';
      }
      return result;
    }
    case 'road':{
      if(a.action!=='leave'&&actors?.sleeping?.(a.id))return fail('Wait until the traveller wakes.');
      const r=joinRoad(w,p,a);
      if(r.ok)event(w,a.action==='buy'?'coin':'lesson',p,'',p.id);
      return r;
    }
    case 'fit':return transaction(w,p,'build',fit(w,p,a.id,a.key),'Orb set. Its benefit follows the piece.');
    case 'list':return transaction(w,p,'coin',listGear(w,p,site,a),'The stall holds your piece.');
    case 'post':return transaction(w,p,'coin',offerTrade(w,p,site,a),'Exchange posted.');
    case 'withdraw':return transaction(w,p,'coin',cancelOffer(w,p,a.id),'Offer returned.');
    case 'accept':return transaction(w,p,'coin',acceptTrade(w,p,site,a.id),'Trade complete.');
    default:return fail('Unknown action.');
  }
}
// Only the solo replay loop can select an older meaning for an action.
// No request field controls that choice. The complete world must match.
export function replayCommand(w,a){return applyCommand(w,'p1',a,true);}
export function command(w,id,a){return applyCommand(w,id,a,false);}
function applyCommand(w,id,a,archived){
  const p=Object.hasOwn(w.players,id)&&w.players[id];
  if(!p?.online)return fail('Rejoin the valley.');
  // Reject malformed scalars before any property lookup or side effect.
  if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).length>12||
    Object.values(a).some(x=>typeof x==='string'?x.length>256:typeof x==='number'?!Number.isFinite(x):typeof x!=='boolean'))return fail('Invalid action.');
  // Check the cast before consulting attendance, visits or contract records.
  // The household chest and treaty guests can speak but never issue jobs.
  if(a.kind==='choice'||a.kind==='help'||a.kind==='contract'){
    const npc=a.npc;
    if(typeof npc!=='string'||(!Object.hasOwn(w.residents,npc)&&
      !(a.kind==='choice'&&(npc==='home'||speaker(w,npc)))))return fail('Choose a speaker.');
  }
  return completed(w,p,a,dispatch(w,p,a,undefined,archived));
}
function completed(w,p,a,result){
  if(result.ok&&p.motion==='warm'&&a.kind!=='warm'&&a.kind!=='rest')p.motion='';
  if(result.ok&&p.recovering&&a.kind!=='rise')delete p.recovering;
  if(result.ok&&p.tradeSlip&&reconcileSlip(p))result.loadSplit=true;
  if(result.ok)host(w)?.travellers?.done(p,a,result);
  return result;
}
// A host holding the room lock may give its event loop a turn between
// batches. Only a completed rest can be checkpointed or broadcast.
export async function restInSteps(w,id,yieldHost,batchTicks=125){
  if(!Number.isSafeInteger(batchTicks)||batchTicks<=0||typeof yieldHost!=='function')throw Error('Invalid rest batch.');
  const p=Object.hasOwn(w.players,id)&&w.players[id];
  if(!p?.online)return fail('Rejoin the valley.');
  const a={kind:'rest'},pending={};
  const vote=dispatch(w,p,a,pending);
  if(vote)return completed(w,p,a,vote);
  const {night}=pending;
  while(w.tick+batchTicks<night.end){
    night.through(w.tick+batchTicks);
    await yieldHost(w.tick,night.end);
  }
  return completed(w,p,a,night.finish());
}
export function tick(w,inputs={}){
  const actors=actorsFor(w);
  actors?.before?.(false);
  w.tick++;w.dayTime++;
  if(w.dayTime>=w.dayLength)dawn(w);
  const base=w.naturalFlood/(1+w.built.levee*.62);
  w.flood=Math.max(base,trialFlood(w)/(1+w.built.levee*.35));
  wagonStep(w);
  fleet(w,inputs);
  for(const p of players(w)){
    // The ticket buys passage only. Discover new stops under your own power.
    if(passenger(p)){
      if(p.cart)cartStep(w,p);
      else crossingStep(w,p);
      if(!passenger(p))actors?.travellers?.landed(p);
    }else if(p.health>0&&!p.aboard){
      if(atSea(p.x))keepDry(w,p);
      const move=inputs[p.id]?intent(inputs[p.id]):null;
      if(p.work?.build&&(move?.x||move?.z||move?.block||move?.aim)){
        p.work=null;p.until=w.tick;
        event(w,'miss',p,'Work stopped. You kept your supplies.',p.id);
      }
      workStep(w,p);
      moveHero(w,p,move);
      const site=siteAt(p);
      if(site&&!p.visited.includes(site)){
        p.visited.push(site);p.stats.explore++;gain(p,8,'travel');
        event(w,'discover',p,PLACES[site].name,p.id);
      }
    }
    if(p.motion==='warm'&&!warmSeat(w,p))p.motion='';
    maintain(w,p);
    if(p.tradeSlip)reconcileSlip(p);
    if(p.aboard&&!atSea(p.x))releaseSeat(w,p);
  }
  moveCarriers(w);if(!actors)stepPosts(w);stepVisits(w);
  if(w.dayTime&&w.tick%4===0)advanceOrchard(w);
  sounderStep(w,playing(w));combatStep(w);stepTrials(w);
  actors?.after?.(false);
}
export const restore=payload=>parseWorld(payload,REVISION,appearance,FULL_REVISION);
