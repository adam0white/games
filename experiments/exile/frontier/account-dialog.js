import { HOST } from '../../kit/account.js';
import { RECORD } from '../../kit/account-sync.js';
import { accountCopy, CopyError } from './account-copy.js';
import { packHousehold, unpackHousehold } from './account-file.js';
import { households, SAVED_ELSEWHERE } from './households.js';
import { Household, RELOAD_HOUSEHOLD } from './household-client.js';
import { SLOTS, hasEarlySlot, downloadBlob } from './archive.js';
import { priorRules } from './rules.js';

const person=w=>w.players.p1.title+' · Day '+w.day+' · Valley '+w.seed+priorRules(w);
const fail=text=>{throw new CopyError(text);};
const stale=()=>fail('This household changed in another tab. Choose it again.');
const occupied=(heads,slot)=>heads.some(h=>h.slot===slot)||hasEarlySlot(slot);

function advice(error){
  if(error instanceof CopyError||error instanceof RangeError&&error.message.startsWith('Too large for'))return error.message;
  if(error.message===SAVED_ELSEWHERE)return 'Another tab saved to this slot. Check your households again.';
  if(error.message?.includes('Reload Exile while online'))return RELOAD_HOUSEHOLD;
  if(error.message?.endsWith(' No save was replaced.'))return 'The replay differs from this household. Both copies are unchanged.';
  return 'Could not verify or save this household. Check device storage and try again.';
}

// The account holds one manual copy. Review, replay and an explicit choice
// precede each write. Closing a review drops its file and worker together.
export async function manageCopy(){
  if(location.hostname!==HOST)return;
  const controller=new AbortController();
  let account;
  try{account=accountCopy({signal:controller.signal});}
  catch{return 'Open Account in Pocket Picnic Party to sign in again.';}
  const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
  const dialog=node('dialog',''),form=node('form',''),heading=node('h2',''),detail=node('p','');
  dialog.className='importReview';dialog.setAttribute('aria-label','Account copy');
  heading.tabIndex=-1;
  detail.setAttribute('role','status');
  form.onsubmit=e=>e.preventDefault();
  dialog.append(form);
  let stopped=false,writing=false,answer,worker;
  const stop=()=>{
    if(writing)return;
    stopped=true;
    controller.abort();
    answer?.();
    worker?.close();
  };
  const change=e=>{
    if(e.key!==RECORD&&e.key!==null)return;
    try{account.check();}catch{stop();}
  };
  const check=()=>{if(stopped)throw Error();account.check();};
  function button(text,click){
    const b=node('button',text);b.type='button';b.onclick=click;return b;
  }
  function draw(title,text){
    heading.textContent=title;detail.textContent=text;
    form.replaceChildren(heading,detail);
    dialog.scrollTop=0;
  }
  function wait(text,write=false){
    check();writing=write;
    draw('Account copy',text);
    if(!writing){
      const back=button('Cancel',stop);form.append(back);back.focus({preventScroll:true});
    }
  }
  function ask(title,text,options,back='Cancel'){
    check();writing=false;
    draw(title,text);
    return new Promise(resolve=>{
      answer=resolve;
      for(const [label,action,note] of options){
        const b=button(label,()=>resolve(action));
        if(note){
          const span=node('span',label);
          span.append(node('br',''),node('small',note));b.replaceChildren(span);
        }
        if(action===true)b.className='mainBtn';
        form.append(b);
      }
      const cancel=button(back,stop);
      form.append(cancel);
      (dialog.scrollHeight>dialog.clientHeight?heading:cancel).focus({preventScroll:true});
    });
  }
  const start=()=>{
    // A long replay can send hundreds of updates. Keep the status and
    // Cancel button in place until the player sees the actual write.
    const bar=node('progress',''),number=node('span',''),row=node('div','');
    bar.max=100;bar.setAttribute('aria-label','Checking household');
    number.setAttribute('aria-hidden','true');
    row.className='copyProgress';row.append(bar,number);
    return new Household({
      progress:(label,percent)=>{
        if(stopped||!Number.isFinite(percent))return;
        if(label&&label!==bar.getAttribute('aria-label')){
          detail.textContent=label+'…';
          bar.setAttribute('aria-label',label);
        }
        if(!row.isConnected)detail.after(row);
        if(number.textContent!==percent+'%'){
          bar.value=percent;number.textContent=percent+'%';
        }
      },saved:()=>{},failed:()=>{}
    });
  };
  async function review(){
    wait('Checking account…');
    const remote=await account.read(),heads=await households().catch(()=>null);
    const empty=heads&&SLOTS.find(slot=>!occupied(heads,slot));
    let copy;
    if(remote.body)try{copy=await unpackHousehold(remote.body);}catch{}
    const summary=!remote.body?'No household in this account.':
      (copy&&!copy.damaged?person(copy.w)+'.':copy?'This copy needs a repair check.':'This version cannot read the account copy.')+
      ' Saved '+new Date(remote.updatedAt).toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'})+'.';
    const options=[];
    if(copy&&empty)options.push(['Review import to household '+empty,'import']);
    // Free slots do not guarantee enough space or a working local engine.
    if(copy)options.push(['Export account file','file']);
    for(const h of heads??[])if(h.full&&SLOTS.includes(h.slot))
      options.push(['Copy '+h.slot+' to account…',h,h.name+' · Day '+h.day+' · Valley '+h.seed+priorRules(h)]);
    if(remote.body)options.push(['Remove account copy…','remove']);
    const action=await ask('Account copy',summary+
      (!heads?' Device storage unavailable.':copy&&!empty?' No empty households. Export the account file. To replace a local save, choose Import household.':'')+
      (heads&&!options.length?' Start a new solo household to copy it here.':''),options,'Close');
    if(!action)return;
    check();
    if(action==='file'){
      downloadBlob(new Blob([copy.file],{type:'application/json'}),'exile-account.json');
      return;
    }
    if(action==='remove'){
      if(!await ask('Remove copy?',summary+' This also deletes any previous copy. Local saves stay here.',[['Remove from account','remove']]))return;
      wait('Checking account…');
      await account.remove(remote.version,()=>wait('Removing copy…',true));
      return 'Account copy removed. Local saves stayed here.';
    }
    wait('Checking the household…');
    worker=start();
    if(action==='import'){
      const result=await worker.open({slot:empty,file:copy.file},async repair=>{
        const changes=repair?'Replayed through Day '+repair.day+'. Rebuild the '+new Intl.ListFormat('en').format(repair.items)+'.':summary;
        return !!await ask('Import to slot '+empty+'?',changes+' This saves a separate copy on this device.',
          [[repair?'Recover and import':'Import household',true]]);
      },send=>{
        wait('Checking account…');
        return account.commit(remote.version,()=>{
          if(hasEarlySlot(empty))stale();
          wait('Saving on this device…',true);
          return send();
        });
      });
      if(result.problem||!result.head)fail('Could not save on this device. Your account still has the copy.');
      return 'Imported to household '+empty+'. Changes here stay on this device.';
    }
    const {slot,revision}=action;
    const {file,backup}=await worker.ask('copy',{slot,revision});
    if(backup)fail('Recover the backup in Exile before making an account copy.');
    const body=await packHousehold(file);
    check();
    // Prove this exact file replays before replacing an account copy.
    // Never send a commit to this read-only worker.
    const verified=await worker.ask('open',{slot,revision,file});
    if(!verified.prepared||verified.repair)fail('This household needs recovery first. Use Export to keep a file.');
    const consent=await ask('Copy household '+slot+'?',action.name+' · Day '+action.day+' · Valley '+action.seed+priorRules(action)+
      '. Your account will store the character, valley, movement and choices.'+
      (remote.body?' This replaces the account copy. '+summary:' Later changes stay on this device.'),
      [[remote.body?'Replace account copy':'Save to account',true]]);
    if(!consent)return;
    wait('Checking the household…');
    await account.save(remote.version,body,async()=>{
      // Another tab could have changed this slot while we waited for the account turn.
      if(!(await households()).some(h=>h.slot===slot&&h.revision===revision))stale();
      wait('Saving to account…',true);
    });
    return 'Copied household '+slot+' to your account. Later changes stay here.';
  }
  dialog.oncancel=e=>{e.preventDefault();stop();};
  document.body.append(dialog);dialog.showModal();
  window.addEventListener('storage',change);
  try{
    while(!stopped){
      try{return await review();}
      catch(error){
        worker?.close();worker=null;
        if(stopped)return;
        writing=false;
        try{account.check();}catch{return 'The account changed. Open Account copy again.';}
        if(!await ask('Account copy',advice(error),[['Check again',true]],'Close'))return;
      }finally{worker?.close();worker=null;}
    }
  }finally{
    window.removeEventListener('storage',change);
    dialog.close();dialog.remove();
  }
}
