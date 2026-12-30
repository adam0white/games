// Every span is paid for with elapsed game time. A finished job permits
// practice. HF can decline the practice without undoing the player's work.
import { inspect, step, trimRun } from './runtime.js';
import { HOUR, source } from './ensemble-cast.js';
import { exercises, read, returnTraveller } from './traveller-cast.js';

const quiet = id => id === 'sleep' || id === 'rest';

function offer(person, key, durationMs) {
  const {id,...spec}=exercises[key];
  const needs=key==='sleep'?{sleep:.9}:key==='rest'?{leisure:.05}:{competence:.55,meaning:.3};
  return {id,actionId:id,...spec,person,durationMs,participants:[],alongside:[],
    expected:{needs,followedBy:[],provenance:['work:'+key]},fulfills:[],advances:[],diminishes:[]};
}

// Inspect the embodied character, never the device or the human playing.
// The owner sees a first-person report. The host alone checks the clock.
export function self(run,person){
  const seen=read(inspect(run,{perspective:{kind:'person',observer:person},people:[person],select:['body','skills']}));
  const [body,skills]=seen.people[0].parts.map(v=>v.value);
  return {at:seen.at,skills,feeling:body.perceived};
}

export function confirm(run,h){
  const view=read(inspect(run,{perspective:{kind:'host'},people:[h.id],select:['control','body']}));
  const [actor]=view.people,control=actor?.parts[0].value;
  if(view.at!==h.at||view.worldRevision!==h.revision||actor?.id!==h.id||
    control?.activity||view.people.length!==1)throw Error('The traveller clock does not match the household.');
}

// Game rations already pay for the journey. A bite comes from food spent
// on that walk, meal or night. Water and private breaks remain automatic.
function provisions(h,send,food){
  if(h.at>=h.breakAt){
    send('body.received',{receipt:{type:'voided',actionReceipt:'stop:'+h.n}});
    h.breakAt=h.at+5*HOUR;
  }
  const water=h.at>=h.drinkAt?.5:0;
  if(water)h.drinkAt=h.at+6*HOUR;
  if(water||food>0)send('body.received',{receipt:{
    type:'consumed',actionReceipt:'provisions:'+h.n,received:{water,food:Math.min(1,food)},
  }});
}

export function reflect(s,ticks,key,food,quality,instruction){
  const {run,h}=s,person=h.id;
  const until=h.at+ticks*s.clock.unit,start=h.at+Number(h.n>0);
  const inputs=[],duration=until-start-1;
  function send(kind,data){
    const id='life:'+h.n+':'+inputs.length;
    inputs.push({id,kind,source,at:start,payload:{person,evidenceId:id,...data}});
  }
  // The break, meal and practice all belong to the same new window.
  const revision=++h.n;
  provisions(h,send,food);
  if(key&&!quiet(key))send('experience.received',{experience:{
    kind:'practice',action:key,outcome:quality,difficulty:.39,danger:key==='defence'?.66:0,
  }});
  // Replace the whole offer book. An episode cannot repeat on its own
  // if an action finishes early or a later window has no work.
  if(key||h.offered){
    inputs.push({id:'lesson:'+revision,kind:'offers.received',source,at:start,
      payload:{person,revision,offers:key?[offer(person,key,duration)]:[]}});
  }
  h.offered=!!key;
  let active,used=false,died=false;
  function resolve(q){
    const {id:requestId,requestHash,activityId,stage,offerId,boundaryAt:end}=q;
    const p={requestId,requestHash,activityId,stage,person,observations:[],worldRevision:h.revision};
    if(stage==='start'){
      if(!key||used||q.offerRevision!==revision||offerId!==key||end+duration>until){
        p.disposition='rejected';
      }else{
        used=true;
        active={activityId,actionId:key,offerId,start:end};
        p.disposition='accepted';
      }
    }else{
      if(!active||activityId!==active.activityId)throw Error('Mismatched practice receipt.');
      p.disposition=stage==='interrupt'?'interrupted':'completed';
      const actual={exposures:[],observedProgress:[]};
      if(!quiet(key))actual.practice=instruction?{quality,instruction}:{quality};
      p.outcome={...active,end,status:p.disposition,evidenceId:'work:'+requestId,
        actual,fulfills:[],advances:[]};
      active=null;
    }
    if(p.disposition!=='rejected')p.worldChange={expectedRevision:h.revision,revision:++h.revision,
      put:[],remove:[],hostState:null};
    return {id:'answer:'+q.id,source,at:end,kind:q.kind+'.resolved',payload:p};
  }
  let batch={inputs,until},credited=0;
  for(let i=0;i<24;i++){
    const result=read(step(run,batch));
    // A receipt can arrive at an intermediate boundary. Keep only actual
    // time on this person's work. A witness or transfer earns no minutes.
    for(const row of result.learning??[]){
      if(row.kind==='practice'&&row.person===person&&row.skill===key)credited+=row.practicedMsDelta;
    }
    if(result.events.some(e=>e.person===person&&e.data.kind==='body-change'&&e.data.change.kind==='died'))died=true;
    if(result.boundary.type==='until'){
      if(active||result.at!==until)throw Error('Unfinished traveller activity.');
      h.at=until;
      if(died){
        s.run=returnTraveller(run,h,s.clock);
        h.offered=false;
      }else if(h.at>=h.trimAt){trimRun(run);h.trimAt=h.at+6*HOUR;}
      return credited;
    }
    batch={until,inputs:result.boundary.requests.map(resolve)};
  }
  throw Error('Traveller clock could not settle.');
}
