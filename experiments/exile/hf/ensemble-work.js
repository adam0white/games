// A morning's assignment is an offer. Re-read local stock and obligations
// both at acceptance and at handover. Nothing reserves another player's food.
import { RECIPES } from '../frontier/progress.js';
import { blockedSupply } from '../frontier/shifts.js';
import { speaker } from '../frontier/story/treaty.js';
import { caravanAt,climate } from '../frontier/economy.js';
import { HOUR,DAY,actions,source,witness,interval,at } from './ensemble-cast.js';

const wares={splice:'rope',bake:'bread'};
export const worker=c=>c.job==='ore'||c.job==='line';
export const trapped=(w,c)=>worker(c)&&!w.halls[c.site].rescued;
export const seaman=c=>c.job==='tally'||c.job==='sound';
const settled=(w,c)=>c.job==='line'?'crossing':c.site;
export const location=(w,c)=>wares[c.job]?speaker(w,c.id).site:
  c.kind?c.raid?'camp':'road':c.job==='check'?'caravan':trapped(w,c)?c.site:settled(w,c);

function weather(w,c){
  const site=location(w,c);
  if(w.market[site]&&!c.kind&&!trapped(w,c))return climate(w,site);
  const storm=w.weather==='storm',indoor=trapped(w,c);
  const port=w.ports[site];
  return {
    thermal:indoor?-.26:(w.season==='winter'?-.63:.19)-(storm?.26:0),
    protein:port?Math.min(.93,.33+port.stock.meal/9):indoor?.19:.45,
    variety:port?Math.min(.93,.38+port.stock.bread/12):indoor?.13:.57,
    sleepQuality:indoor?.44:storm?.49:.78,workload:indoor?.09:c.raid?.92:.41,
    noise:indoor?.08:storm?.78:.25,danger:indoor||c.raid?.81:storm?.56:.23,
    autonomy:indoor?.24:.72,companionship:indoor?.05:c.raid?.79:.51,
  };
}

const moving=w=>{
  if(w.caravan.arrived)return false;
  const pos=caravanAt(w);
  return pos.speed>0||!!pos.securing;
};
// Separate private provisions never enter a tradeable bag or stall. The
// evening meal of a working household does come out of its local larder.
function meal(w,c,r,site){
  if(!r.meals)return 'packed';
  if(r.meals>=2)return;
  // The line replaces the second small ration. A finished catch feeds
  // one person here. It never enters anyone's pack or market.
  if(r.eelLine&&trapped(w,c)&&!r.unavailable)return 'eel';
  if(c.kind||c.job==='check'||trapped(w,c))return 'packed';
  const port=w.ports[site],stock=port?.stock??w.market[site];
  const meal=(port?['meal','bread']:['meal','bread','fish','grain']).find(key=>stock[key]>(port||r.shortRations?1:6));
  if(meal||!port||!r.shortRations||r.unavailable)return meal;
  // A fishing crew pays in supper. The harbour supplies a length of
  // rope for a repair or salve to dress a wound. Keep four for trade.
  const spare=site==='roads'?'rope':'salve';
  if(stock[spare]>4)return spare;
}
const ration=(w,c,item)=>item!=='packed'?.76:trapped(w,c)?.34:.66;
function possible(w,c,r,a){
  if(r.deceased)return false;
  if(c.kind&&(r.down||w.enemies.find(e=>e.id===c.id)?.health<=0))return false;
  const {action,site}=a,m=w.market[site];
  if(r.unavailable&&!['drink','eat','sleep','rest','stepout'].includes(action))return false;
  switch(action){
    case 'stepout':return r.urge;
    case 'eat':return a.day===w.day&&location(w,c)===site&&meal(w,c,r,site)===a.item;
    case 'sleep':return !(r.alertUntil>w.tick)&&!(c.job==='check'&&moving(w));
    case 'drive':return moving(w);
    case 'push':return !!(c.raid||r.alert);
    case 'watch':return !c.raid;
    case 'drink':case 'rest':return true;
  }
  if(a.day!==w.day||r.work||location(w,c)!==site)return false;
  switch(action){
    case 'check':return w.dayTime<w.dayLength*.065&&!w.caravan.consignments.length;
    case 'splice':case 'bake':return !blockedSupply(m,c.id);
    case 'tally':case 'sound':return w.ports[site].coin>0;
    case 'call':return trapped(w,c);
    case 'ore':case 'line':return !trapped(w,c)&&r.savedDay<w.day&&!blockedSupply(m,c.id);
    default:throw Error('Unknown duty.');
  }
}

// Hunger or a break can end sleep at the two-hour review. Before six,
// a tired civilian can go back to bed and still be up by 07:30.
function civilianSleep(r,time){
  if(r.active?.action==='sleep')return r.active.duration;
  const hour=time%DAY/HOUR;
  if(hour>=21||hour<3)return (r.longNight?8.5:7)*HOUR;
  return r.longNight&&hour<6?1.5*HOUR:0;
}

function choices(w,c,r,time){
  const site=location(w,c),hour=time%DAY/HOUR;
  const list=[];
  function add(key,hours,needs,extra={},item=null){
    const {id,...act}=actions[key],durationMs=Math.round(hours*HOUR);
    const recipe={id:[key,site,item].filter(Boolean).join('-'),action:key,duration:durationMs,site,item,day:w.day};
    if(!possible(w,c,r,recipe))return;
    list.push({recipe,offer:{
      id:recipe.id,actionId:id,...act,durationMs,person:c.id,place:site,participants:[],alongside:[],
      expected:{needs,...extra,followedBy:[],provenance:['duty:'+site]},fulfills:[],advances:[],diminishes:[],
    }});
  }
  if(r.down)return list;
  const fighting=c.kind&&!r.unavailable&&(r.alert||c.raid),driving=c.job==='check'&&moving(w);
  if(!fighting&&!driving){
    const driver=c.job==='check',pos=driver&&caravanAt(w);
    if(pos.stranded||pos.halt?.now){
      // Leave time for supper. At the ford the return trip starts at 01:00.
      // An accepted sleep keeps its duration until completion or a rescue.
      const left=at(w.tick-w.dayTime+(pos.recall??pos.halt.until))-time;
      if(r.active?.action==='sleep')add('sleep',r.active.duration/HOUR,{sleep:.8});
      else if((hour>=(pos.stranded?17.5:19.5)||hour<3||r.meals>=2&&left<=8.5*HOUR)&&left>=HOUR/2)
        add('sleep',Math.min(8.5,left/HOUR),{sleep:.8});
    }else if(!driver&&!c.kind){
      const duration=civilianSleep(r,time);
      if(duration)add('sleep',duration/HOUR,{sleep:.8});
    }else if(hour>=21||hour<3||r.active?.action==='sleep')add('sleep',driver||r.longNight?8.5:7,{sleep:.8});
    if(r.urge)add('stepout',.25,{},{voidsBladder:true});
    const food=meal(w,c,r,site);
    const labour=food==='eel'||food==='rope'||food==='salve';
    if(food&&(!r.meals||hour>=16||driver&&hour<8))add('eat',labour?1.5:.5,{food:ration(w,c,food)},{},food);
  }
  if(!fighting)add('drink',.25,{water:.61});
  if(!fighting||r.strain>=.5)add('rest',fighting?.25:driving?.5:1.5,{rest:fighting?.16:.34,leisure:.12});
  if(c.kind){
    if(fighting)add('push',.5,{safety:.42,competence:.19,meaning:.3});
    else if(hour>=6&&hour<22)add('watch',2,{safety:.27,competence:.16,meaning:.26});
  }else if(driving)add('drive',1,{meaning:.41,safety:.28,competence:.23});
  else if(c.job==='check'){
    if(w.dayTime<w.dayLength*.065-interval||r.active?.action==='check')add('check',.5,{safety:.46,meaning:.45,competence:.24});
  }else if(hour>=8&&hour<19&&!r.work){
    const key=trapped(w,c)?'call':c.job;
    add(key,key==='call'?.5:seaman(c)?1.5:2,{competence:.29,meaning:.43,...(key==='call'?{safety:.42}:{})});
  }
  return list;
}

export function books(w,c,r,time){
  const person=c.id,inputs=[];
  function send(kind,id,data){
    const evidenceId=[id,person,time].join(':');
    inputs.push({id:evidenceId,source,at:time,kind,payload:{person,evidenceId,...data}});
  }
  const experience=e=>send('experience.received',e.kind,{experience:e});
  const rescued=worker(c)&&!trapped(w,c)&&!r.savedDay;
  if(!r.heard)experience({kind:'purpose',purpose:c.role,actions:[
    c.job,...(worker(c)?['call']:c.job==='check'?['drive']:c.job==='watch'?['push']:[]),
  ],conflicts:[],importance:.54});
  const here=location(w,c);
  if(r.heard!==w.day||r.site!==here||rescued){
    experience({kind:'conditions',conditions:weather(w,c)});
    r.heard=w.day;r.site=here;
  }
  if(rescued){
    const method=w.halls[c.site].method;
    r.savedDay=r.helped??w.day;
    delete r.eelLine;
    if(method==='bread')send('body.received','bread',{receipt:{type:'consumed',actionReceipt:'rescue:'+person,received:{food:.72}}});
    if(method==='salve'&&r.bruise)send('body.received','salve',{receipt:{type:'treated',injuryId:'refuge',quality:.92,actionReceipt:'rescue:'+person}});
    const helped=method==='bread'?'A traveller shared bread before we left.':
      method==='salve'?'A traveller brought medicine and helped me out.':'A traveller showed me the way out.';
    send('observation.received','rescue',{percepts:[
      witness('rescue:'+person,time,'rescue','saw',.85,helped),
    ]});
  }
  if(r.credit){
    const summary=r.credit==='returned'?'The wagon turned back. The reserved crown went back.':
      c.job==='check'?'The buyer paid one extra crown for my lashings.':'The quay paid one extra crown for my berth.';
    send('observation.received','payment',{percepts:[
      witness('payment:'+person+':'+time,time,'payment','outcome',r.credit==='returned'?-.38:.57,summary),
    ]});
    r.credit=null;
  }
  const current=r.active;
  const called=r.called;
  if(called){
    send('observation.received','bell',{percepts:[
      witness('bell:'+person+':'+time,time,'bell','heard',.13,'The vote closes at dawn. Someone needs an answer.'),
    ]});
    delete r.called;
  }
  if(current&&current.start+current.duration>time){
    const personal=['sleep','stepout','eat','drink'].includes(current.action)||
      current.action==='rest'&&current.duration>HOUR/4;
    const interrupt=(c.kind&&r.down?'fell':c.kind&&r.alert&&personal?'alarm':
      (current.action==='call'||current.item==='eel')&&rescued?'rescued':current.action==='sleep'&&current.activityId===called?'vote':
      current.action==='sleep'&&c.job==='check'&&moving(w)?'departure':null);
    if(interrupt)inputs.push({id:'break:'+person+':'+time,source,at:time,kind:'activity.interrupted',
      payload:{person,activityId:current.activityId,reason:interrupt}});
  }
  const list=choices(w,c,r,time);
  const signature=w.day+'|'+list.map(({recipe:a})=>a.id+':'+a.duration).join('|');
  if(signature!==r.signature){
    r.signature=signature;r.recipes=list.map(q=>q.recipe);
    const revision=++r.version;
    inputs.push({id:'offer:'+person+':'+revision,source,at:time,kind:'offers.received',
      payload:{person,revision,offers:list.map(q=>q.offer)}});
  }
  return inputs;
}

function complete(w,c,r,a,actual){
  const {action,site}=a,m=w.market[site];
  switch(action){
    case 'drink':actual.consumed={water:.61};return;
    case 'stepout':actual.voidedBladder=true;r.urge=false;return;
    case 'eat':
      if(a.item!=='packed'&&a.item!=='eel')(w.ports[site]?.stock??m)[a.item]--;
      r.meals++;actual.consumed={food:ration(w,c,a.item)};return;
    case 'sleep':return;
    case 'rest':actual.psychological={leisure:.12};return;
  }
  actual.practice={quality:.83};
  actual.psychological={competence:.25,meaning:.27};
  switch(action){
    case 'push':case 'watch':case 'drive':return;
    case 'call':break;
    case 'check':case 'tally':case 'sound':r.ready=true;break;
    case 'ore':m.iron++;break;
    case 'line':m.rope++;break;
    case 'bake':case 'splice':{
      const {cost,yield:goods}=RECIPES[wares[action]];
      for(const [key,n] of Object.entries(cost))m[key]-=n;
      for(const [key,n] of Object.entries(goods))m[key]+=n;
      break;
    }
    default:throw Error('Unknown duty.');
  }
  r.work=action;
  delete r.missed;
}

export function resolve(w,actors,h,q){
  const {id:requestId,requestHash,activityId,person,stage,boundaryAt:at}=q;
  const base={requestId,requestHash,worldRevision:h.revision};
  if(q.kind==='communication')return {...base,speaker:q.speaker,emittedItemIds:[],received:[]};
  const c=actors.get(person),r=h.rows[person];
  const p={...base,activityId,person,stage,observations:[]};
  if(stage==='start'){
    if(r.active)throw Error('Another activity is still running.');
    const a=q.offerRevision===r.version&&r.recipes.find(a=>a.id===q.offerId);
    // HF can answer after the offer window closes. Keep an accepted sleep
    // intact, but reject a stale start and let HF choose from fresh offers.
    if(!a||!possible(w,c,r,a)||a.action==='sleep'&&!c.kind&&c.job!=='check'&&
      a.duration!==civilianSleep(r,at))return {...p,disposition:'rejected'};
    r.active={...a,activityId,start:at};
    p.disposition='accepted';
  }else{
    const a=r.active;
    if(a?.activityId!==activityId)throw Error('No matching activity.');
    const actual={exposures:[],observedProgress:[]};
    p.disposition=stage==='interrupt'?'interrupted':possible(w,c,r,a)?'completed':'failed';
    if(p.disposition==='completed')complete(w,c,r,a,actual);
    else if(a.day===w.day&&location(w,c)===a.site&&
      ['splice','bake','ore','line'].includes(a.action)){
      const reason=blockedSupply(w.market[a.site],c.id);
      if(reason)r.missed=reason;
    }
    p.outcome={activityId,actionId:a.action,offerId:a.id,start:a.start,end:at,status:p.disposition,
      evidenceId:'end:'+requestId,actual,fulfills:[],advances:[]};
    if(a.action==='sleep')r.asleep=false;
    r.active=null;
  }
  p.worldChange={expectedRevision:h.revision,revision:++h.revision,put:[],remove:[],hostState:{tick:w.tick,requestId}};
  return p;
}
