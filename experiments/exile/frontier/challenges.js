// Every trial takes place in the current world. Its results survive it.
// Progress and awards are per contributor. All online companions must opt in.
import { distance, PLACES, roll, clamp } from './valley.js';
import { HZ, players, peaceful, pass, fail, event } from './mechanics.js';
import { gain, give, skill } from './progress.js';
import { workTime } from './workdays.js';
import { encounter, response } from './economy.js';
import { gone, unavailable } from './absence.js';
import { muster } from './attendance.js';
import { spawnFoe } from './combat.js';
import { learningRules } from './rules.js';

const CAMP_LOSS=3;
export const TRIAL_REACH=5.5;
export const CIRCUIT=['hill','mine','summit','falls','fort','mill','camp'];
export const TRIALS={
  ferry:{name:'Salvage at Bell Ferry',duration:54,mark:22,colour:'Blue',summary:'The river is rising. Move the landing’s seed grain to camp. Carry two sacks, or three with Horse whisperer or the bridge. Mara and Ivo can help. Only the best load each day goes to market.'},
  relay:{name:'The signal fires',duration:90,mark:55,colour:'Gold',summary:'Mount before the horn. Light seven beacons in order, from Lambing Hill back to Greywood Camp. A companion can ride ahead.'},
  raid:{name:'Hold the road',duration:155,colour:'Red',summary:'Defeat all three waves before time runs out. Protect the cart. Face a torch and block with a shield to catch it. Build a watchtower first or save timber for repairs.'},
};
export const secondsLeft=(w,t)=>Math.max(0,Math.ceil((t-w.tick)/HZ));
// Event labels belong to saved journeys. Rename them only on screen.
export const trialAction=g=>g.label==='Unload 1 sacks'?'Unload 1 sack':g.label==='Take grain'?'Take barley':g.label;
// The flag is awarded to the tick. Don't round a miss down to a win.
export const trialTime=n=>Number(n.toFixed(2))+' s';
const prize={coin:14,glass:1};
const prizeXP=25;
export const prizeLabel=prizeXP+' XP, '+prize.coin+' crowns and one river glass';
export function trialResult(last){
  if(!last?.finish)return null;
  const {id,won,contributed,elapsed,finish:f}=last;
  const {mark,colour}=TRIALS[id];
  let result;
  if(!won){
    result=id==='relay'?f.count+' of '+f.target+' fires lit':id==='ferry'?
      f.count+' of '+f.target+' sacks saved':f.condition?'Wave '+f.count+' · Cart '+f.condition+'%':'Cart burned in wave '+f.count;
    if(id!=='raid'||f.condition>0)result='Time up · '+result;
  }else if(!contributed)result='Party win · No share this run';
  else{
    const margin=mark?trialTime(elapsed-mark)+' over the flag time':'Cart took damage';
    result=trialTime(elapsed)+' · '+(f.flag?colour+' flag'+(f.flag==='new'?' earned':' again'):margin);
  }
  const effects=[];
  if(f.paid)effects.push('Earned '+prizeLabel);
  if(f.previous&&won&&contributed&&elapsed<f.previous)
    effects.push('Beat your best by '+trialTime(f.previous-elapsed));
  if(f.grain)effects.push('Camp '+(f.grain>0?'+':'−')+Math.abs(f.grain)+' barley');
  return {result,effects:effects.join(' · '),day:f.day};
}
export function trialNotice(last){
  const summary=trialResult(last);
  const text=summary?summary.result:last.reason.replace(/ pennant earned\.$/,' flag earned.');
  return TRIALS[last.id].name+' · '+text;
}
export function validFinish(w,last){
  const f=last?.finish;
  if(f===undefined)return true;
  if(!f||!learningRules(w)||!Object.hasOwn(TRIALS,last.id))return false;
  const count=n=>Number.isInteger(n)&&n>=0;
  const time=n=>Number.isFinite(n)&&n>0&&n<=trialDuration(w,last.id);
  return count(f.day)&&f.day>0&&f.day<=w.day&&count(last.at)&&last.at<=w.tick&&time(last.elapsed)&&
    (f.previous===null||time(f.previous))&&typeof f.paid==='boolean'&&['','new','again'].includes(f.flag)&&
    (!(f.paid||f.flag)||last.won&&last.contributed)&&count(f.count)&&count(f.target)&&f.count<=f.target&&
    (last.id==='ferry'?f.target>=7&&f.target<=22&&(f.target-7)%3===0:f.target===(last.id==='raid'?3:CIRCUIT.length))&&
    count(f.condition)&&f.condition<=100&&Number.isInteger(f.grain)&&f.grain>=-CAMP_LOSS&&f.grain<=22;
}
const willing=(w,p,id,duration)=> {
  if(gone(w,id)||unavailable(w,id))return false;
  const r=response(w,p,id);
  return r.favoured&&(r.agrees||r.met)&&!r.retryAt&&!w.visits[id]&&!w.residents[id].cannotFerry&&
    workTime(w,w.residents[id],w.tick,duration,w.tick+duration,true).next===w.tick;
};
export const trialDuration=(w,id)=>Math.ceil(TRIALS[id].duration*
  (w.difficulty==='hearth'?1.6:w.difficulty==='iron'?.74:w.difficulty==='winter'?.88:1));
export function trialQuote(w,p,id){
  if(!Object.hasOwn(TRIALS,id))return null;
  const seconds=trialDuration(w,id);
  const help=id==='ferry'?['mara','ivo'].filter(n=>willing(w,p,n,seconds*HZ)):[];
  const risk=id==='relay'?'':w.relief?.day===w.day&&w.relief[id]?
    'Camp loss already counted today.':
    'The first '+(id==='ferry'?'failed rescue':'defeat')+' each day costs the camp stall up to '+CAMP_LOSS+' barley.';
  return {...TRIALS[id],seconds,help,risk,need:7+3*(players(w).length-1)};
}
export const trialStart=p=>distance(p,PLACES.camp)<=18;
export function trialBlock(w,p){
  if(w.trial)return 'One challenge at a time.';
  if(!trialStart(p))return 'Gather within 18 m of the centre of Greywood Camp.';
  if(players(w).some(q=>q.duel||q.health<=0))return 'Finish the bout and tend to your companions.';
  return '';
}
export function propose(w,p,id){
  if(!Object.hasOwn(TRIALS,id)||peaceful(w)&&id==='raid')return fail('That challenge is unavailable.');
  const block=trialBlock(w,p);
  if(block)return fail(block);
  const team=players(w);
  p.ready={id,until:w.tick+HZ*45};
  if(team.some(q=>q.ready?.id!==id||q.ready.until<=w.tick||!trialStart(q))){
    event(w,'request',p,p.title+' is ready for '+TRIALS[id].name+'. Join at Greywood within 45 seconds.');
    return pass('Waiting at camp for everyone to opt in.');
  }
  const quote=trialQuote(w,p,id);
  const crew=[...new Set(team.flatMap(q=>trialQuote(w,q,id).help))];
  const t=w.trial={
    id,start:w.tick,until:w.tick+quote.seconds*HZ,crew,integrity:100,wave:0,next:w.tick+3*HZ,
    route:[...CIRCUIT],step:0,scarred:false,
    need:quote.need,saved:0,carrying:{},carts:[],members:team.map(q=>q.id),points:{},
  };
  for(const q of team){t.points[q.id]=0;t.carrying[q.id]=0;q.ready=null;}
  if(id==='ferry')for(const [i,who] of crew.entries())t.carts.push({who,at:w.tick+(20+i*7)*HZ});
  event(w,'horn',p,TRIALS[id].name+' has begun.');
  return pass(TRIALS[id].summary);
}
export function trialGoal(w,p){
  const t=w.trial;
  if(!t||!t.members.includes(p.id))return null;
  const time=secondsLeft(w,t.until);
  if(t.id==='ferry'){
    const carry=t.carrying[p.id];
    const carts=t.carts.filter(c=>!gone(w,c.who)&&!unavailable(w,c.who)).length;
    const waiting=t.need-t.saved-Object.values(t.carrying).reduce((a,b)=>a+b,0);
    const toCamp=carry>0||waiting<=0;
    return {id:t.id,time,site:toCamp?'camp':'crossing',text:t.saved+' / '+t.need+' dry · '+(carry?carry+' aboard':carts?carts+' on the road':'Carry the seed'),
      label:carry?'Unload '+carry+' sacks':waiting>0?'Take grain':'Meet the carts',action:carry?'unload':waiting>0?'load':null};
  }
  if(t.id==='relay'){
    if(t.step>=t.route.length)return null;
    return {id:t.id,time,site:t.route[t.step],text:t.step+' / '+t.route.length+' signal fires',label:'Light the beacon',action:'beacon'};
  }
  return {id:t.id,time,site:'camp',text:'Wave '+t.wave+' / 3 · Cart '+Math.ceil(t.integrity)+'%',
    label:'Repair cart · 1 timber',action:t.integrity<100?'patch':null};
}
export function aidTrial(w,p,action){
  const t=w.trial,g=trialGoal(w,p);
  if(!g||!g.action||g.action!==action||distance(p,PLACES[g.site])>TRIAL_REACH)return fail('Move to the marked place.');
  if(action==='patch'){
    if(!p.bag.wood)return fail('Find one timber.');
    p.bag.wood--;t.integrity=Math.min(100,t.integrity+18);
    w.fires=w.fires.filter(f=>distance(p,f)>6);
  }else if(action==='unload'){
    t.saved+=t.carrying[p.id];t.carrying[p.id]=0;
  }else if(action==='load'){
    const room=t.need-t.saved-Object.values(t.carrying).reduce((a,b)=>a+b,0);
    t.carrying[p.id]=Math.min(room,2+Number(!!w.built.bridge||skill(p,'rider')));
  }else if(action==='beacon')t.step++;
  else return fail('No task here.');
  if(action!=='load')t.points[p.id]++;
  event(w,action==='beacon'?'smoke':'cargo',p,g.label,p.id);
  return pass(g.label);
}
function settle(w,won,reason){
  const t=w.trial;
  const elapsed=(w.tick-t.start)/HZ;
  const before=w.market.camp.grain;
  const {name,mark,colour}=TRIALS[t.id];
  const pennant=won&&(mark?elapsed<=mark:!t.scarred&&t.integrity===100);
  for(const id of t.members){
    const p=w.players[id];
    if(!p)continue;
    const contributed=t.points[id]>0;
    const earned=pennant&&contributed&&!p.records[t.id]?.pennant;
    const record=p.records[t.id];
    const first=won&&contributed&&(!record||record.day<w.day);
    if(won&&contributed){
      p.records[t.id]={best:Math.min(record?.best??Infinity,elapsed),day:w.day,wins:(record?.wins||0)+1,pennant:pennant||!!record?.pennant};
      p.stats.wins++;
      if(t.id==='ferry')p.stats.rescue++;
      if(first){gain(p,prizeXP,t.id);give(p.bag,prize);}
      if(first&&t.id==='ferry')for(const whom of t.crew)if(!gone(w,whom)&&!unavailable(w,whom))encounter(w,p,whom,.7);
      if(t.id==='relay')p.stamina=100;
    }
    const result=won?(contributed?elapsed.toFixed(1)+' s · '+(earned?colour+' pennant earned.':reason):'Your party finished. Join in next time to earn a share.'):reason;
    p.lastTrial={id:t.id,at:w.tick,won,elapsed,reason:result,contributed};
    if(learningRules(w))p.lastTrial.finish={
      day:w.day,paid:first,previous:record?.best??null,
      flag:earned?'new':pennant&&contributed?'again':'',
      count:t.id==='relay'?t.step:t.id==='ferry'?t.saved:t.wave,
      target:t.id==='relay'?t.route.length:t.id==='ferry'?t.need:3,
      condition:Math.ceil(t.integrity),grain:0,
    };
  }
  if(t.id==='raid'){
    w.enemies=w.enemies.filter(e=>!e.raid);w.fires=[];
    w.shots=w.shots.filter(s=>!s.hostile||w.enemies.some(e=>e.id===s.owner));
  }
  if(t.id!=='relay'){
    // A retry can rescue the rest of a shipment. It cannot deliver the same
    // sacks twice or burn through a settlement's whole stock by repeating.
    if(w.relief?.day!==w.day)w.relief={day:w.day,saved:0,ferry:false,raid:false};
    if(t.id==='ferry'&&t.saved>w.relief.saved){
      w.market.camp.grain+=t.saved-w.relief.saved;w.relief.saved=t.saved;
    }
    if(!won&&!w.relief[t.id]){
      w.market.camp.grain=Math.max(0,w.market.camp.grain-CAMP_LOSS);w.relief[t.id]=true;
    }
  }
  if(learningRules(w))for(const id of t.members){
    const f=w.players[id]?.lastTrial?.finish;
    if(f)f.grain=w.market.camp.grain-before;
  }
  w.trial=null;
  if(t.id==='raid')muster(w);
  event(w,won?'victory':'bell',PLACES.camp,name+' · '+reason);
}
function nextWave(w){
  const t=w.trial;
  t.wave++;
  const list=[['raider','raider'],['raider','archer','raider'],['captain','archer','raider']][t.wave-1].slice();
  for(let i=1;i<t.members.length;i++)list.push(i%2?'raider':'archer');
  if(w.difficulty==='iron')list.push(t.wave===3?'captain':'wolf');
  for(const [i,kind] of list.entries()){
    const a=(i+t.wave*.6)*2.39+roll(w.seed,t.start,t.wave,i)*.48;
    const d=20+roll(w.seed,w.serial,i)*5;
    const e=spawnFoe(w,kind,PLACES.camp.x+d*Math.sin(a),PLACES.camp.z+d*Math.cos(a),true,1+.1*(t.wave-1));
    // Always include a bearer. The first wave teaches interception before
    // the player has to watch a bow and a captain at the same time.
    e.torch=kind==='raider'&&i===list.indexOf('raider');
  }
  t.next=0;
  muster(w);
  event(w,'horn',PLACES.camp,'Wave '+t.wave+' · '+list.length+' on the road.');
}
export function stepTrials(w){
  const t=w.trial;
  if(!t)return;
  if(t.id==='ferry'){
    for(const id of t.members){
      const p=w.players[id];
      if(!p?.online||p.health<=0)t.carrying[id]=0;
    }
    // Keep the original bookings for recovery. If the first driver is
    // lost, the second driver's slot must not move seven seconds earlier.
    for(const c of t.carts)if(c.at===w.tick&&!gone(w,c.who)&&!unavailable(w,c.who)){
      const left=t.need-t.saved-Object.values(t.carrying).reduce((sum,n)=>sum+n,0);
      const n=Math.min(2,Math.max(0,left));
      t.saved+=n;
      if(n)event(w,'cargo',PLACES.camp,n===2?'The crew saved two more sacks.':'The crew saved the last sack.');
    }
    t.carts=t.carts.filter(c=>c.at>w.tick);
    if(t.saved>=t.need)return settle(w,true,'Grain for the winter.');
  }
  if(t.id==='relay'&&t.step===t.route.length)return settle(w,true,'All seven fires answer.');
  if(t.id==='raid'){
    if(!t.integrity)return settle(w,false,'The cart burned.');
    if(t.next&&w.tick>=t.next)nextWave(w);
    if(t.integrity<100)t.scarred=true;
    if(!t.next&&!w.enemies.some(e=>e.raid&&e.health>0)&&!w.shots.some(s=>s.brand)){
      if(t.wave===3)return settle(w,true,'The road is clear.');
      t.next=w.tick+6*HZ;
      event(w,'bell',PLACES.camp,'Six seconds to regroup.');
    }
  }
  if(w.tick>=t.until)return settle(w,false,'Time ran out. You can try again at camp.');
}
export function trialFlood(w){
  const t=w.trial;
  return t?.id==='ferry'?clamp((w.tick-t.start)/(t.until-t.start),0,1):0;
}
