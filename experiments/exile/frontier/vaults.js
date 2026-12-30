// A changing floor plan, a shared rescue and a record each traveller can keep.
// The party can sound the bells together. Nobody has to go through the den.
import { toolPrompt } from './tools.js';
import { learningRules } from './rules.js';
import { fnv1a, mulberry32 } from '../../kit/seed.js';
import { onDuty, rescued } from './attendance.js';
import { gone, unavailable } from './absence.js';
import { ORBS } from './orbs.js';
import { plan } from './interior.js';
import { DOORS, OFFSETS, stationPoint, hallAt, distance, findSpace, bearing } from './valley.js';
import { gain, give, hand, skill, wear, formatGoods } from './progress.js';
import { event, pass, fail, perform, endHorseCall, restReading } from './mechanics.js';

export const HALLS={
  inn:{name:'The longhouse',subtitle:'A table under your own roof'},
  mine:{name:'Cinder Deep',subtitle:'The missing shift',person:'Ferrin',token:'A copper tally',
    words:'Six men signed out. Seven lamps came up. The extra lamp was mine. They told my wife I’d gone east.',
    ending:'Seven little lines cut into a strip of copper. Ferrin’s is the one somebody tried to file away.'},
  ruins:{name:'Under Eastwatch',subtitle:'The silent watch',person:'Sedge',token:'The keeper’s seal',
    words:'I rang until the rope burnt through my palms. A rider came up and cut it. Who orders a flood bell silenced?',
    ending:'A heron with a bent leg. The same seal that sent the riders also ordered the ferryman to stay.'},
};
const MARKS={switch1:'Bell',switch2:'Wheel',switch3:'Reed'};
const names={rest:'Fire',worker:'Refuge',ore1:'Iron',ore2:'Iron',crystal:'Glass',relic:'Archive',den:'Den',
  storage:'Chest',craft:'Kitchen',exit:'Exit',...MARKS};
export const entranceRoute=site=>site==='mine'?'Route to Cinder Deep':'Route to Eastwatch tower';
export const markName=(id,site)=>site==='inn'&&id==='rest'?'Bed':
  id==='den'&&site==='mine'?'Wolf den':id==='den'&&site==='ruins'?'Guard post':names[id]||'';
export const lostWorker=(w,site)=>gone(w,site==='mine'?'ferrin':site==='ruins'?'sedge':null);
export function newHalls(){
  return Object.fromEntries(['mine','ruins'].map(id=>[id,{lit:[],rescued:false,returns:{}}]));
}
export function peal(seed,site){
  const ids=site==='mine'?['switch1','switch2']:['switch1','switch2','switch3'];
  const next=mulberry32(fnv1a(site+'-chimes-'+seed));
  for(let i=ids.length-1;i>0;i--){
    const j=Math.floor(next()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];
  }
  return ids;
}
export const nearStation=(seed,p,id)=>{
  const site=hallAt(p.x);
  if(!site)return false;
  const layout=plan(seed,site);
  const at=id==='exit'?layout.exit:layout.stations.find(q=>q.id===id);
  return !!at&&distance(p,stationPoint(site,at))<=(id==='exit'?2:2.34);
};
export function enter(w,p,site){
  const door=Object.hasOwn(DOORS,site)&&DOORS[site];
  if(!door||distance(p,door)>3.7||site==='inn'&&!w.built.house)return fail('Stand at an open door.');
  if(p.mounted||p.swimming)return fail('Approach the door on foot.');
  if(p.duel||w.trial)return fail('Finish the challenge before going inside.');
  const start=plan(w.seed,site).spawn;
  endHorseCall(p,true);
  Object.assign(p,stationPoint(site,start),{yaw:start.yaw,speed:0,block:false,ready:null,invite:null,sleepUntil:0});
  event(w,'travel',p,HALLS[site].name,p.id);
  return pass();
}
export function leave(w,p){
  const site=hallAt(p.x);
  if(!site||!nearStation(w.seed,p,'exit'))return fail('Follow the chart back to the door.');
  const d=DOORS[site];
  Object.assign(p,findSpace(w,d.x,d.z),{yaw:d.yaw-Math.PI,speed:0,block:false,sleepUntil:0});
  event(w,'travel',p,'Back in the valley.',p.id);
  return pass();
}
export function activeStations(w,p,site){
  const h=w.halls[site];
  if(!h)return {};
  const active={worker:h.rescued,relic:p.artifacts.includes(site)};
  if(!h.rescued&&lostWorker(w,site))active.empty=active.worker=true;
  const duty=!active.worker&&onDuty(w,site==='mine'?'ferrin':'sedge');
  if(duty)active.workerPose=duty.task==='signal'||duty.task==='fish'?duty.task:duty.action;
  for(const id of h.lit)active[id]=true;
  for(const [id,day] of Object.entries(h.returns))if(day>w.day)active[id]=true;
  return active;
}
export function hallGoal(w,p,marker){
  const site=hallAt(p.x);
  const {stations,exit}=plan(w.seed,site),hall=HALLS[site];
  const find=id=>stations.find(q=>q.id===id);
  const step=(at,text)=>({point:stationPoint(site,at||exit),title:hall.subtitle,text,indoor:true});
  if(marker==='exit')return step(exit,'Back to the valley');
  if(find(marker))return step(find(marker),marker==='worker'&&lostWorker(w,site)?'Empty refuge':markName(marker,site));
  if(site==='inn')return step(find('rest'),'A bed, a hearth and your family chest');
  const h=w.halls[site];
  if(!h.rescued&&!lostWorker(w,site))return step(find('worker'),'Find '+hall.person+' in the refuge');
  const next=peal(w.seed,site)[h.lit.length];
  if(next)return step(find(next),'Sound '+MARKS[next]+' · '+(h.lit.length+1)+' of '+peal(w.seed,site).length);
  if(!p.artifacts.includes(site))return step(find('relic'),'Read the record in the far chamber');
  return step(exit,'Return to the valley');
}
export function nearbyDoors(w,p,add){
  for(const [id,d] of Object.entries(DOORS))if((id!=='inn'||w.built.house)&&distance(p,d)<=3.7)
    add({kind:'enter',id,label:'Enter '+HALLS[id].name},d,2);
}
export function hallActions(w,p,add){
  const site=hallAt(p.x),layout=plan(w.seed,site),active=activeStations(w,p,site);
  if(nearStation(w.seed,p,'exit'))add({kind:'leave',label:'Go outside'},stationPoint(site,layout.exit),2);
  for(const q of layout.stations){
    if(q.kind==='enemy'||active[q.id]||!nearStation(w.seed,p,q.id))continue;
    const at=stationPoint(site,q);
    const station=(label,method)=>add({kind:'station',id:q.id,label,...(method?{method}:{})},at,1);
    switch(q.kind){
      case 'rest':
        if(site==='inn')add({kind:'rest',label:'Sleep to dawn · Food '+restReading(w,p).food.join('→')},at,2);
        else station('Warm up by the brazier');
        break;
      case 'craft':add({kind:'page',page:'craft',label:'Cook or craft'},at,2);break;
      case 'storage':add({kind:'talk',npc:'home',label:'Open household chest'},at,2);break;
      case 'ore':{
        const option=toolPrompt(w,p,'iron');
        if(option)add(option,at,1);else station('Work the iron seam');
        break;
      }
      case 'crystal':station('Cut river glass');break;
      case 'switch':station('Sound the '+MARKS[q.id].toLowerCase());break;
      case 'relic':station('Read the record');break;
      case 'worker':
        if(p.bag.bread)station('Give '+HALLS[site].person+' 1 flatbread','bread');
        if(p.bag.salve)station('Treat '+HALLS[site].person+' · 1 medicine','salve');
        station('Guide '+HALLS[site].person+' out · 32 stamina','guide');
        break;
    }
  }
}
// The host repeats the distance, occupancy and availability checks. Inventory
// and the shared room state change in one turn, including a simultaneous claim.
export function workStation(w,p,id,method){
  const site=hallAt(p.x),h=w.halls[site],hall=HALLS[site];
  if(!h||!nearStation(w.seed,p,id))return fail('Move closer first.');
  const q=plan(w.seed,site).stations.find(s=>s.id===id);
  const active=activeStations(w,p,site);
  if(id==='worker'&&active.empty)return fail(hall.person+' died in the refuge. The archive is still here.');
  if(!q||active[id])return fail('Someone has already seen to that.');
  let message='',sound='idea',motion='kneel',duration=.87;
  switch(q.kind){
    case 'rest': {
      if(p.warmth>=100&&p.stamina>=100)return fail('Already warm and rested.');
      p.warmth=100;p.stamina=100;message='Your hands are warm again.';motion='sit';duration=1.8;
      break;
    }
    case 'switch':{
      const expected=peal(w.seed,site);
      if(expected[h.lit.length]!==id){
        h.lit=[];message='The chord dies. Start again with '+MARKS[expected[0]]+'.';
        sound='refuse';
      }else{
        h.lit.push(id);
        const next=expected[h.lit.length];
        message=next?MARKS[id]+' answered. Next comes '+MARKS[next]+'.':'The archive opens at the end of the hall.';
        sound='bell';
      }
      motion='gather';
      break;
    }
    case 'worker':{
      if(!['bread','salve','guide'].includes(method))return fail('Choose how to help.');
      if(method!=='guide'){
        if(!p.bag[method])return fail('Check your pack.');
        p.bag[method]--;
      }else{
        if(p.stamina<32)return fail('Catch your breath. Leading someone out takes 32 stamina.');
        p.stamina-=32;duration=2.35;
      }
      h.rescued=true;h.method=method;
      rescued(w,site);
      p.stats.rescue++;gain(p,method==='guide'?12:18,'care');
      const quiet=unavailable(w,site==='mine'?'ferrin':'sedge');
      message=quiet?'You helped '+hall.person+' out of the refuge.':hall.person+' · “'+hall.words+'”';
      sound=quiet?'idea':'talk';
      break;
    }
    case 'relic':{
      if(h.lit.length!==peal(w.seed,site).length)return fail('Find the marked bells. Check the map for their order.');
      p.artifacts.push(site);gain(p,26,'relic');give(p.bag,{glass:2,coin:8});
      message=hall.token+' · '+ORBS[site].name+' · +2 river glass · +8 crowns. Check your pack.';sound='bell';
      break;
    }
    case 'ore':case 'crystal':{
      if(p.stamina<12)return fail('Mining takes 12 stamina.');
      const tool=hand(p),pick=tool.kind==='pick';
      if(learningRules(w)&&q.kind==='ore'&&!pick)return fail('Equip a pick to mine iron.');
      const forged=pick&&!tool.rough;
      const spoil=q.kind==='ore'?{iron:2+Number(skill(p,'mason'))+(forged?2:0),coal:1}:{glass:forged?2:1};
      give(p.bag,spoil);gain(p,8,'mine');p.stats.harvest++;p.stamina-=12;
      h.returns[id]=w.day+(q.kind==='ore'?2:4);
      if(pick&&(forged||q.kind==='ore'))wear(p,'hand',2);
      motion='work';duration=forged?.74:1.66;message='+'+formatGoods(spoil);sound='take';
      break;
    }
    default:return fail('Nothing to do here.');
  }
  p.yaw=bearing(p,{x:q.atX+OFFSETS[site],z:q.atZ});p.block=false;
  perform(w,p,motion,duration);event(w,sound,p,'',p.id,{station:id});
  return pass(message);
}
