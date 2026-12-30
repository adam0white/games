import { HZ, busy, moveHero } from './mechanics.js';
import { recordedIntent } from './record.js';
import { blocked, deltaAngle, depth } from './valley.js';
import { BUILD } from './signals.js';
import { LEARNING_HF } from './rules.js';

export const RELOAD_HOUSEHOLD='Reload Exile while online to open this household.';
// An unversioned 2.2 worker can still be cached alongside later HF files.
// Development loads the source modules directly.
const soloURL=typeof __EXILE_ENGINE_URLS__==='undefined'?'./hf/solo.js':'./hf/solo.js?v='+BUILD;

// The worker sends only the verified clock and the kinds of repairs.
// Never put the rejected text from a file in the review.
export function approveImport(slot,saved,repair){
  if(!repair&&!saved)return true;
  const heading=repair?'Recover household?':'Replace household?';
  const target=saved?'Replace '+saved.name+' (Day '+saved.day+') in household '+slot+'?':'Import to household '+slot+'?';
  const changes=repair?'Replayed every action through Day '+repair.day+' · '+repair.time+' · Tick '+repair.tick+
    '. Rebuild the '+new Intl.ListFormat('en').format(repair.items)+'.':'';
  const dialog=document.createElement('dialog');
  if(!dialog.showModal)return confirm([changes,target].filter(Boolean).join('\n'));
  dialog.className='importReview';
  dialog.setAttribute('aria-label',heading);
  dialog.innerHTML='<form method="dialog"><h2></h2><p></p><p></p><div class="line">'+
    '<button value="cancel" autofocus>Cancel import</button><button value="accept" class="mainBtn"></button></div></form>';
  dialog.querySelector('h2').textContent=heading;
  const [summary,destination]=dialog.querySelectorAll('p');
  summary.textContent=changes;summary.hidden=!changes;
  destination.textContent=target;
  dialog.querySelector('.mainBtn').textContent=saved?'Replace save':'Recover and import';
  document.body.append(dialog);
  return new Promise(resolve=>{
    dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='accept');};
    dialog.showModal();
  });
}

// The site worker updates the title and the solo worker independently.
// A 2.2 player can visit this title and leave before pressing Continue.
// Refresh the worker and its imports without opening or saving a slot.
export async function warmHouseholds(heads){
  let worker;
  try{
    if(!navigator.onLine||!navigator.serviceWorker?.controller||localStorage.getItem('kit:offline')==='0')return;
    const [current,learning,earlier]=typeof __EXILE_ENGINE_URLS__==='undefined'?
      ['./hf/engine-5.3.1.js','./hf/engine-5.2.js','./hf/engine.js']:__EXILE_ENGINE_URLS__;
    // Resume reads only the current chapter. Defer ancestors until the
    // player imports a full journey with that version in its history.
    const needed=[];
    if(heads.some(h=>h.hf===LEARNING_HF))needed.push(learning);
    if(heads.some(h=>!h.hf))needed.push(earlier);
    // A failed historical request must not prevent the other slots from
    // working offline on the next visit.
    await Promise.allSettled(needed.map(async url=>{
      if(!await caches.match(url))await fetch(url);
    }));
    if(await caches.match(current)&&await caches.match(soloURL))return;
    worker=new Household({});
    await worker.start();
  }catch{
    // A normal open can retry and show the connection advice.
  }finally{worker?.close();}
}

// Keep at most one movement batch in flight. A slow frame cannot queue
// minutes of walking, and changing tab or opening the journal stops time.
export class Household {
  constructor(handlers){
    this.receive=handlers;
    this.requests=new Map();
    this.worker=new Worker(soloURL,{type:'module',name:'Alder household'});
    this.seq=0;
    this.elapsed=0;
    this.closed=false;
    this.worker.onerror=()=>this.fail(this.live?'Reopen your last saved day.':'Could not start the household. Reload Exile while online and try again.');
    this.worker.onmessageerror=()=>this.fail('Reopen your last saved day.');
    this.worker.onmessage=({data})=>{
      if(this.closed)return;
      if(data.type==='progress'){
        this.receive.progress(data.label,data.percent);
        return;
      }
      const request=this.requests.get(data.id);
      if(!request)return;
      this.requests.delete(data.id);
      if(data.error){
        request.reject(Error(data.error));
        if(data.failed)this.fail(data.error);
        else request.onSettled?.();
        return;
      }
      if(data.head||data.problem)this.receive.saved(data.head,data.problem);
      if(data.world&&this.live)this.receive.update(data.world);
      request.resolve(data);
      request.onSettled?.();
    };
  }
  // A stalled module download must never queue a write to a selected slot.
  // Only the initial handshake has a deadline. Replay and writes can take longer.
  async start(){
    const timer=setTimeout(()=>this.fail('Opening the household took too long. Try again.'),20000);
    try{
      const message=await this.request('ready');
      // Until the worker confirms it can replay all three editions, do
      // not give it a slot number, a parent's revision or an import.
      if(!message.ready||message.householdReplay!==5){
        this.close();
        throw Error(RELOAD_HOUSEHOLD);
      }
      this.ready=true;
      this.receive.ready?.();
    }finally{clearTimeout(timer);}
  }
  ask(type,data){
    if(this.ready)return this.request(type,data);
    this.starting??=this.start();
    return this.starting.then(()=>this.request(type,data));
  }
  request(type,data){
    if(this.closed)return Promise.reject(Error('Reopen your household.'));
    return new Promise((resolve,reject)=>{
      const id=++this.seq;
      this.requests.set(id,{type,resolve,reject});
      this.worker.postMessage({id,type,data});
    });
  }
  async open(options,committing,commit=send=>send()){
    let result=await this.ask('open',options);
    if(result.prepared){
      const accepted=await committing(result.repair);
      if(accepted===false||result.repair&&accepted!==true){
        this.close();
        throw Error('Import cancelled. No save was replaced.');
      }
      result=await commit(()=>this.ask('commit',result.repair?{acceptRepair:true}:undefined));
    }
    this.live=true;
    return result;
  }
  async act(action){
    this.clearMotion();
    try{return (await this.ask('act',action)).result;}
    catch{return {ok:false,message:'Reopen your household.'};}
    finally{this.receive.progress('');}
  }
  step(input,dt){
    if(this.closed)return;
    this.input=dt>0?recordedIntent(input):null;
    this.elapsed=Math.min(this.elapsed+dt,.25);
    if(this.moving||this.elapsed<1/HZ)return;
    const n=Math.min(5,Math.floor(this.elapsed*HZ));
    this.elapsed-=n/HZ;
    this.moving={n,controls:this.input};
    this.ask('advance',{n,controls:input}).catch(()=>{}).finally(()=>{this.moving=null;});
  }
  // Commands run in order. The newest panel supersedes earlier ones, and
  // a file write alone cannot change the world it will show.
  afterUpdate(draw){
    let last;
    for(const r of this.requests.values())if(r.type==='advance'||r.type==='act')last=r;
    if(last)last.onSettled=draw;
    else draw();
  }
  clearMotion(){
    // The Worker still owns any command already sent.
    this.input=null;
    if(this.moving)this.moving.hidden=true;
  }
  // Render only. Cover the batch already sent, then at most one partial
  // step of current input. Always start from the last accepted position.
  local(w,p){
    const input=this.input,sent=this.moving,prior=sent?.controls;
    if(!this.live||this.closed||!input||sent?.hidden||!p.health||busy(w,p)||
      p.work||p.attack||p.swimming||p.sailing||p.aboard||
      input.block||input.aim||prior?.block||prior?.aim)return p;
    if(!(input.x||input.z||prior?.x||prior?.z))return p;
    const q={...p,horse:{...p.horse}};
    if(prior)for(let i=0;i<sent.n;i++)moveHero(w,q,prior);
    const fraction=Math.min(1,this.elapsed*HZ);
    if(fraction>0&&(input.x||input.z)){
      const {x,z,yaw}=q;
      moveHero(w,q,input);
      q.x=x+(q.x-x)*fraction;
      q.z=z+(q.z-z)*fraction;
      q.yaw=yaw+deltaAngle(yaw,q.yaw)*fraction;
    }
    if(q.swimming||q.mounted!==p.mounted||depth(w,q.x,q.z)>.84||
      blocked(w,q.x,q.z,p.mounted?.57:.34))return p;
    return {...p,x:q.x,z:q.z,yaw:q.yaw,speed:q.speed};
  }
  save(){
    // A request posted after the last save may change the world. A following
    // Save & quit must wait for a write that includes it.
    if(this.saving?.id===this.seq)return this.saving.result;
    const result=this.ask('save').then(data=>!data.problem,()=>false);
    this.saving={id:this.seq,result};
    result.finally(()=>{if(this.saving?.result===result)this.saving=null;});
    return result;
  }
  async export(){
    const {file}=await this.ask('export');
    return new Blob([file],{type:'application/json'});
  }
  fail(reason){
    if(this.closed)return;
    this.close(reason);
    if(this.live)this.receive.failed(reason);
  }
  close(reason='Household closed.'){
    this.closed=true;
    this.clearMotion();
    this.worker.terminate();
    for(const request of this.requests.values())request.reject(Error(reason));
    this.requests.clear();
  }
}
