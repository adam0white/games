// A household has exactly one owner. Only the owner advances the world,
// authorizes trades or writes both sides of a resident checkpoint. The
// renderer supplies discrete controls and receives a public view of seat 1.
import { forSeat, fresh } from './host.js';
import { pendingWork } from '../frontier/mechanics.js';
import { barleyPractice, errand } from './barley.js';
import { cabinet } from './cabinet.js';
import { NO_STORAGE } from '../frontier/households.js';
import { settle, move, choose, replay, newGamePlus } from './playback.js';
import { allMoves, rowCount } from './sections.js';
import { readJourney, checkLength, exported } from '../frontier/record.js';

let session,files,unsavedSlot,lesson,queue=Promise.resolve(),failed=false,live=false;
const picture=()=>forSeat(session.w,'p1');
const progress=title=>async(tick,end,label=title)=>{
  postMessage({type:'progress',label,percent:Math.min(99,Math.floor(100*tick/Math.max(end,1)))});
  // Give pending Worker messages an event-loop turn without charging a
  // nested timer delay for every 125 simulated ticks. Commands stay queued.
  await new Promise(resolve=>{
    if(typeof MessageChannel==='undefined')return setTimeout(resolve,0);
    const {port1,port2}=new MessageChannel();
    port1.onmessage=()=>{port1.close();port2.close();resolve();};
    port2.postMessage(null);
  });
};
const readError=error=>error?.name==='QuotaExceededError'?'Storage full. Export your household before leaving.':
  error?.message||'Could not save on this device. Export your household before leaving.';

async function transfer({w,record}){
  checkLength(w,rowCount(record));
  return exported(w,await allMoves(record));
}
async function save(source){
  // An explicitly temporary game never acquires a slot, even after recovery.
  if(unsavedSlot===null)return {problem:NO_STORAGE};
  try{
    // Only a new, empty slot can start without storage. Still require it
    // to be empty when storage returns, even after another tab has played.
    files??=await cabinet(unsavedSlot,undefined,false);
    return {head:await files.save(session,source)};
  }
  catch(error){return {problem:readError(error)};}
}
async function handle({type,data}){
  if(type==='ready')return {ready:true,householdReplay:5};
  if(type==='barley'||type==='errand'){
    // Reject a misrouted lesson without closing a live household. A
    // prepared import stays provisional until its commit succeeds.
    if(live)return {error:'Practice could not open. Your household is still active.',failed:false};
    if(session)throw Error('Household import in progress.');
    lesson??={type,step:type==='barley'?barleyPractice():errand()};
    if(type!==lesson.type)throw Error('Already practising.');
    return {moment:lesson.step(data)};
  }
  if(type==='copy'&&!session&&!lesson){
    const {session:source,backup}=await cabinet(data.slot,data.revision,true);
    return {file:await transfer(source),day:source.w.day,backup};
  }
  if(type==='open'&&!lesson){
    if(session)throw Error('Already playing.');
    const {slot,revision,load,file,inherit}=data;
    if(inherit&&(load||file||slot===inherit.slot||typeof inherit.revision!=='string'))
      throw Error('Choose a different household for New Game+.');
    if(slot===null){
      if(load||inherit||file||revision!==undefined)throw Error('Choose a household.');
      unsavedSlot=null;
    }else try{files=await cabinet(slot,revision,load);}
    catch(error){
      if(load||inherit||revision!==undefined||error.message!==NO_STORAGE)throw error;
      unsavedSlot=slot;
    }
    if(load)session=files.session;
    else if(file){
      const options={recover:true};
      const journey=readJourney(file,options);
      if(!journey)throw Error('Choose a solo household file.');
      session=await replay(journey,progress('Checking household'),options);
      // The client can cancel while we replay. Only a subsequent request
      // from the still-live importer may replace a slot.
      return {prepared:true,repair:session.repair};
    }else if(inherit){
      // The title displays an offer. Reopen its exact local source before
      // writing a destination. A backup can have a different ending.
      const parent=await cabinet(inherit.slot,inherit.revision,true);
      if(parent.backup)throw Error('Open the original household to recover it first.');
      session=newGamePlus(parent.session,{...data,...fresh},inherit.custom);
    }else session=settle({...data,...fresh});
    const stored=!files?{problem:NO_STORAGE}:load&&!files.backup?{}:await save(inherit);
    if(stored.problem&&(load||inherit||revision||!['Storage full.',NO_STORAGE].some(text=>stored.problem.startsWith(text))))
      throw Error(stored.problem);
    live=true;
    return {world:picture(),backup:files?.backup,...stored};
  }
  if(!session)throw Error('Choose a household.');
  // A queued action or save must never bypass review of a prepared file.
  if(!live&&(type!=='commit'||session.repair&&data?.acceptRepair!==true))
    throw Error('Import not confirmed. No save was replaced.');
  if(type==='commit'){
    if(live)throw Error('This household is already open.');
    const stored=await save();
    if(stored.problem&&stored.problem!==NO_STORAGE)throw Error(stored.problem);
    delete session.repair;
    live=true;
    return {world:picture(),...stored};
  }
  // A reload must not repeat an arrival, interrupted journey, fitting or lesson.
  const pending=()=>pendingWork(session.w.players.p1,session.w);
  if(type==='advance'){
    const started=pending(),trial=session.w.trial;
    move(session,data.n,data.controls);
    const settled=(trial&&!session.w.trial)||(started&&started!==pending());
    return {world:picture(),...(settled?await save():{})};
  }
  if(type==='act'){
    const start=session.w.tick,started=pending();
    const night=progress('Until dawn');
    const result=await choose(session,data,(at,end)=>night(at-start,end-start));
    const write=result.ok&&(started&&started!==pending()||!['strike','roll','cancel','mount','reel'].includes(data.kind));
    return {world:picture(),result,...(write?await save():{})};
  }
  if(type==='save')return save();
  if(type==='export')return {file:await transfer(session)};
  throw Error('Unknown household request.');
}

// Async storage and cooperative rest may yield many times. Never apply a
// pending movement in between two steps of the same command.
self.onmessage=({data:message})=>{
  queue=queue.then(async()=>{
    try{
      if(failed)throw Error('Reopen the last saved day.');
      const answer=await handle(message);
      postMessage({id:message.id,...answer});
    }catch(error){
      if(message.type!=='export')failed=true;
      postMessage({id:message.id,error:readError(error),failed});
    }
  });
};
