// Only the authority imports HF. The seven civilians, fixed road party and
// current raid wave have separate runs so successive trials can retire a
// whole wave. No private checkpoint is ever part of a player projection.
import { createRun,createPerson,inspect,step,trimRun,exportRunCopy,restoreRunCopy } from './runtime.js';
import { FULL_REVISION } from '../frontier/simulation.js';
import { attend,hasEnsemble } from '../frontier/attendance.js';
import { caravanAt,closeWagon } from '../frontier/economy.js';
import { author,specification,townsfolk,watchers,source,at,due,HOUR } from './ensemble-cast.js';
import { books,resolve,location,trapped,seaman } from './ensemble-work.js';
import { toMs } from '../frontier/workdays.js';
import { notice,effort,stance,watchTicks } from './ensemble-watch.js';
import { need, relief } from './relief.js';
import { coatShift } from '../frontier/story/coat.js';
import { stateChanged } from './roles.js';
import { applyPauses,recordPauses } from './availability.js';
import { currentRules } from '../frontier/rules.js';
import { siblings,introduce,handovers,stallTalk } from './stall.js';

const format='alder-ensemble/1';
// A civilian checks the stall twice per local hour. Sentries and raiders
// need their next observation before a physical alarm can expire.
const slot=(w,key)=>key==='civilians'?HOUR/2:toMs(watchTicks,w);
const order=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
const read=result=>{
  if(!result.ok)throw Error(JSON.stringify(result.error));
  return result.value;
};
const examine=(run,actors)=>read(inspect(run,{perspective:{kind:'host'},people:[...actors.keys()],select:['body']}));
const copyOf=value=>JSON.parse(JSON.stringify(value));
const recent=run=>exportRunCopy(run,{recent:true});

function group(w,key,people,saved){
  if(!people.length){
    if(saved)throw Error('Unexpected actor group.');
    return null;
  }
  const actors=new Map(people.map(c=>[c.id,c]));
  if(people.length!==actors.size)throw Error('Repeated actor.');
  if(saved){
    const h=structuredClone(saved.h),now=at(w.tick,w);
    if(!h?.rows||h.day!==w.day||h.key!==key||!Array.isArray(h.requests)||
      !Number.isSafeInteger(h.at)||!Number.isSafeInteger(h.until)||h.at<now||h.at>h.until||h.until-now>slot(w,key)||
      Object.keys(h.rows).length!==actors.size||people.some(c=>!Object.hasOwn(h.rows,c.id)))throw Error('Actor group mismatch.');
    const run=read(restoreRunCopy(w,saved.copy)),view=examine(run,actors);
    if(view.at!==h.at||view.people.length!==actors.size)throw Error('Actor clock mismatch.');
    return {key,actors,run,h,generation:1};
  }
  const family=key==='civilians'&&currentRules(w);
  const spec=specification(w,people,key);
  if(family)siblings(spec);
  const run=read(createRun(w,spec));
  for(const c of people){
    const entry=author(w,c);
    if(family)introduce(entry);
    read(createPerson(run,entry));
  }
  // Posts, quays and sentries check their duties at slightly different
  // times. An opening look lasts 0.2 or 0.4 real seconds. No active
  // work is offered or authorized during it, even on restore.
  const first=key==='civilians'?4:key==='road'?8:0;
  const start=at(w.tick+first,w);
  let changes;
  if(first){
    const intro=read(step(run,{until:start,inputs:[]}));
    if(intro.at!==start||intro.boundary.type!=='until')throw Error('Unexpected request before doors open.');
    changes=intro.events;
  }
  const h={key,at:start,until:start,day:w.day,requests:[],revision:0,started:first>0,
    rows:Object.fromEntries(people.map(c=>[c.id,{version:0,active:null,meals:0,strain:0}]))};
  if(changes)recordPauses(h,changes);
  return {key,actors,run,h,generation:1};
}

// Stock is applied only after the entire batch succeeds. Offer-only batches
// and combatants cannot touch stock and need no market draft.
function candidate(w,s){
  const h=structuredClone(s.h);
  if(s.key!=='civilians'||!h.requests.some(q=>q.stage==='finish')){
    return {h,world:w,commit(){s.h=h;}};
  }
  const clone=table=>Object.fromEntries(Object.entries(table).map(([k,v])=>[k,{...v}]));
  const world={...w,market:clone(w.market),ports:clone(w.ports)};
  for(const p of Object.values(world.ports))p.stock={...p.stock};
  return {h,world,commit(){
    for(const [site,m] of Object.entries(world.market))Object.assign(w.market[site],m);
    for(const [site,p] of Object.entries(world.ports))Object.assign(w.ports[site].stock,p.stock);
    s.h=h;
  }};
}
const visiblePause=(w,c)=>!c.kind||w.enemies.some(e=>e.id===c.id&&e.health>0);
function observe(run,actors,h,w,inputs){
  let supplies,changed=false;
  for(const {id,parts} of examine(run,actors).people){
    const r=h.rows[id],{state,readout}=parts[0].value;
    // Read only at a committed actor boundary. An HF step can look up
    // to half an hour ahead of the traveller's clock.
    if(state.alive===false){
      // A terminal actor can still owe the host a closing receipt for
      // an interrupted task. Retain its id privately until that arrives.
      if(!r.deceased)changed=true;
      r.deceased=true;r.ready=false;r.asleep=false;delete r.unavailable;
      continue;
    }
    if(!!state.downed!==!!r.unavailable&&visiblePause(w,actors.get(id)))changed=true;
    if(state.downed)r.unavailable=true;
    else delete r.unavailable;
    r.urge=state.bladder.fill>=.36;
    r.asleep=state.asleep;
    if(id!=='drover'&&r.active?.action!=='sleep')r.longNight=state.sleepDebtHours>4;
    if(h.key==='civilians'&&id!=='drover'&&r.active?.action!=='eat')r.shortRations=state.health<.62;
    r.strain=Math.min(1,readout.fatigue*.65+state.exertion*.46+readout.pain*.49);
    // One draft per group, shared by all claimants. An uninterrupted
    // meal already on the way gets to finish first.
    if(h.key==='civilians'&&need(state)===2&&(!state.asleep||state.downed)&&
      r.active?.action!=='eat'&&r.active?.action!=='drink'&&!trapped(w,actors.get(id))){
      supplies??={...w,kitchens:w.kitchens&&{...w.kitchens}};
      const received=relief(supplies,id,location(w,actors.get(id)),state,h.at);
      if(received){
        if(received.food)r.meals++;
        const at=h.started?h.at+1:h.at,evidenceId='relief:'+id+':'+at;
        inputs.push({id:evidenceId,source,at,kind:'body.received',payload:{person:id,evidenceId,
          receipt:{type:'consumed',actionReceipt:evidenceId,received}}});
      }
    }
    if(id==='sedge'||id==='ferrin'){
      r.bruise=state.injuries.some(i=>i.id==='refuge');
      // A short wait costs no extra labour. After losing strength,
      // keep a line in the drain until help arrives.
      if(!r.savedDay&&!r.helped&&state.health<.62&&r.active?.action!=='eat')r.eelLine=true;
    }
  }
  return {pantry:supplies?.kitchens,changed};
}

// HF's independent clock may stop at a request in between valley ticks.
// Delay its authorization until the first valley tick at or after that request.
function advance(w,s,through){
  if(!s)return;
  const {actors,run}=s;
  for(let loop=0;loop<256;loop++){
    const old=s.h;
    if(old.pauses)applyPauses(old,through,(id,paused)=>{
      const r=old.rows[id];
      if(!r.deceased&&!!r.unavailable!==paused&&visiblePause(w,actors.get(id)))stateChanged(w);
      if(paused&&!r.deceased)r.unavailable=true;
      else delete r.unavailable;
      if(paused&&actors.get(id).kind)disarm(w,id);
    });
    if(old.at>through||old.at===through&&!old.requests.length){
      if(old.day!==w.day){
        old.day=w.day;
        for(const r of Object.values(old.rows)){r.work=null;delete r.missed;r.meals=0;r.ready=false;r.paid=false;r.reserved=false;}
        s.generation++;
        trimRun(run);
      }
      return;
    }
    const {h,world,commit}=candidate(w,s);
    const inputs=h.requests.map(q=>({id:'receipt:'+q.id,source,at:h.at,kind:q.kind+'.resolved',payload:resolve(world,actors,h,q)}));
    if(inputs.length&&s.key==='civilians'&&currentRules(w))handovers(w,old,inputs,run);
    let update;
    if(!inputs.length){
      update=observe(run,actors,h,world,inputs);
      h.until=h.at+slot(w,s.key);
    }
    if(h.at<h.until){
      const time=h.started?h.at+1:h.at;
      for(const c of actors.values()){
        const r=h.rows[c.id];
        if(r.deceased)continue;
        if(c.kind)inputs.push(...notice(world,c,r,time));
        inputs.push(...books(world,c,r,time));
      }
      h.started=true;
    }
    s.generation++;
    const result=read(step(run,{until:h.until,inputs}));
    recordPauses(h,result.events);
    h.at=result.at;
    h.requests=result.boundary.type==='until'?[]:[...result.boundary.requests].sort(order);
    if(!h.requests.length&&h.at!==h.until)throw Error('Incomplete actor time step.');
    commit();
    // Publish only a committed shift to households with a dated loan.
    // A handover may have happened since the work started.
    const a=old.rows.dena?.active;
    if(a?.action==='splice'&&!h.rows.dena.active&&a.day===w.day&&
        location(w,actors.get('dena'))===a.site&&!h.rows.dena.deceased&&!h.rows.dena.unavailable){
      const end=inputs.find(q=>q.payload?.outcome?.activityId===a.activityId)?.payload;
      if(end?.stage==='finish'&&coatShift(w,a.site,a.day,due(a.start+a.duration,w),
        end.disposition==='completed'?'made':h.rows.dena.missed))stateChanged(w);
    }
    if(update?.changed)stateChanged(w);
    if(update?.pantry)w.kitchens=update.pantry;
    // Keep wave identities for replay. A real loss cancels the wind-up
    // without a combat reward or the usual next-day return.
    if(s.key!=='civilians')for(const e of w.enemies){
      const r=h.rows[e.id];
      if(r?.unavailable&&e.health>0||r?.deceased)disarm(w,e.id);
      if(r?.deceased){e.health=0;delete e.returnAt;}
    }
  }
  throw Error('Excessive actor requests on one tick.');
}

function disarm(w,id){
  const e=w.enemies.find(q=>q.id===id);
  if(!e)return;
  Object.assign(e,{attack:null,speed:0,target:'',block:false,brand:false});
  // A fall from combat is already in progress. Keep its animation clock.
  if(e.health>0)e.until=0;
}

const label={
  splice:['haul','Twisting rope'],bake:['mill','Baking flatbread'],
  tally:['register','Checking the quay roll'],sound:['sound','Marking the berth'],
  check:['lash','Checking the lashings'],drive:['drive','Driving the wagon'],
  call:['signal','Calling for help'],ore:['smelt','Sorting iron'],line:['build','Rigging the ferry line'],
};
const done={splice:'Made 3 rope',bake:'Baked 2 flatbreads',ore:'Sent 1 iron to Cinder Mine',line:'Sent 1 rope to Bell Ferry'};
function visible(w,c,r){
  const a=r.active?.action,site=location(w,c);
  if(r.deceased)return {site,deceased:true};
  if(r.unavailable&&visiblePause(w,c))
    return {site,action:'sit',status:'Resting',unavailable:true};
  if(c.kind){
    const e=w.enemies.find(q=>q.id===c.id);
    if(!e?.health)return;
    const x=stance(w,r,c.raid);
    const down=x.asleep||x.pause||x.rest&&!c.raid;
    return {action:x.asleep?'sleep':down&&!x.rising?'sit':'idle',task:x.rising?'rise':'',site,status:x.asleep?'Asleep':x.rising?'Rousing':down?'Catching breath':x.spent?'Winded':'On guard'};
  }
  // A rescue can be confirmed while a call is in progress. The public
  // change is immediate, even if HF has yet to close that activity.
  if(a==='eat'&&r.active.item==='eel'&&trapped(w,c)){
    return {action:'sit',task:'fish',site,status:'Checking the eel line',until:due(r.active.start+r.active.duration,w)};
  }
  const cart=c.job==='check'&&caravanAt(w);
  const obsolete=a==='call'&&!trapped(w,c)||a==='drive'&&!cart.speed;
  // Only a scheduled sleep has an end that a visitor can rely on.
  // A momentary doze leaves the person seated and available to call.
  const asleep=a==='sleep'&&(!cart||r.asleep&&!cart.speed&&!cart.securing);
  const supper=a==='eat'&&seaman(c)&&r.active.item;
  const work=obsolete?null:supper==='rope'?['register','Mending a net · 1 rope for supper']:
    supper==='salve'?['sound','Treating a fisher · 1 medicine for supper']:label[a];
  const rest=a==='rest'||!work&&r.asleep||trapped(w,c);
  const ready=!!r.ready&&(seaman(c)?w.ports[site].coin>0:!w.caravan.consignments.length&&!w.caravan.arrived);
  const status=cart&&asleep?'Asleep':work?.[1]??(ready?seaman(c)?'Berth ready':'Lashings checked':
    r.reserved?'Extra crown reserved':r.paid?'Extra crown paid':
    done[r.work]??(asleep?'Asleep':rest?'Resting':'Off duty'));
  const action=asleep?'sleep':cart||rest?'sit':'idle';
  return {action,task:work?.[0]??'',site,status,
    ...(supper==='rope'||supper==='salve'?{supper:true}:{}),
    ...(work||asleep?{until:due(r.active.start+r.active.duration,w)}:{}),...(ready?{ready:true}:{}),
    ...(done[r.work]||r.paid?{finished:true}:{}),
    ...(!work&&['grain','wool','full'].includes(r.missed)?{missed:r.missed}:{})};
}

export function ensemble(w,saved){
  if(w.version!==FULL_REVISION||hasEnsemble(w))throw Error('Expected an unopened full valley.');
  if(saved?(saved.format!==format||saved.seed!==w.seed||saved.tick!==w.tick||saved.difficulty!==w.difficulty):w.tick!==0){
    throw Error('The ensemble does not belong to this valley.');
  }
  const fixed=watchers(w),wave=watchers(w,true);
  if(saved&&(!saved.civilians||!!saved.road!==!!fixed.length||!!saved.raid!==!!wave.length))throw Error('Missing actor group.');
  const civilians=group(w,'civilians',townsfolk(w),saved?.civilians);
  const road=group(w,'road',fixed,saved?.road);
  let raid=group(w,'raid',wave,saved?.raid);
  const band=e=>e.raid?raid:road;
  function view(world,id){
    for(const s of [civilians,road,raid])if(s?.actors.has(id))return visible(world,s.actors.get(id),s.h.rows[id]);
  }
  attend(w,{
    view,
    claim(world,id){
      const r=civilians.h.rows[id];
      if(!r?.ready||r.unavailable||civilians.h.day!==world.day)return false;
      r.ready=false;
      if(id==='drover')r.reserved=true;
      else{r.paid=true;r.credit='paid';}
      return true;
    },
    arrive(world,paid){
      const r=civilians.h.rows.drover;
      if(!r.reserved)return;
      r.reserved=false;r.paid=paid;r.credit=paid?'paid':'returned';
    },
    rescue(world,id){civilians.h.rows[id].helped=world.day;},
    ring(world,id){
      const r=civilians.h.rows[id];
      if(r?.active?.action==='sleep')r.called=r.active.activityId;
    },
    effort(world,e,kind,n){
      const r=band(e)?.h.rows[e.id];
      if(r&&!r.deceased&&!r.unavailable)effort(world,r,kind,n);
    },
    watch(world,e){
      const r=band(e)?.h.rows[e.id];
      if(r?.deceased||r?.unavailable)return {pause:true};
      if(r)return stance(world,r,e.raid);
    },
    muster(world){raid=group(world,'raid',watchers(world,true));},
  });
  return {
    commit(world,tick){
      if(world!==w||tick!==w.tick)throw Error('Actor clock mismatch.');
      const through=at(tick,w);
      advance(w,civilians,through);advance(w,road,through);advance(w,raid,through);
      const driver=civilians.h.rows.drover;
      if(driver.deceased||driver.unavailable)closeWagon(w,!!driver.unavailable);
    },
    checkpoint(copyRun=recent){
      const copy=s=>s&&{h:copyOf(s.h),copy:copyRun(s.run,s.generation)};
      return {format,seed:w.seed,difficulty:w.difficulty,tick:w.tick,
        civilians:copy(civilians),road:copy(road),raid:copy(raid)};
    },
    activity(world,viewerId){
      if(world!==w)throw Error('Wrong actor host.');
      const out={};
      for(const s of [civilians,road,raid])if(s)for(const c of s.actors.values()){
        const row=visible(world,c,s.h.rows[c.id]);
        if(row)out[c.id]=row;
      }
      if(currentRules(w))stallTalk(w,civilians,w.players[viewerId],out);
      return out;
    },
  };
}
