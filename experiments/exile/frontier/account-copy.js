// A single explicit transfer. No sign-in, general sync or persistent state.
// Never hold the account turn while replaying or waiting for a player.
import { API, turn } from '../../kit/account.js';
import { RECORD, readRecord, MAX_BODY } from '../../kit/account-sync.js';

export class CopyError extends Error {}
const stop=message=>{throw new CopyError(message);};
const changed=()=>stop('The account or copy changed. Check it again before choosing.');
const signedOut=()=>stop('Open Account in Pocket Picnic Party to sign in again.');

export function accountCopy({storage=localStorage,request=globalThis.fetch.bind(globalThis),signal}={}){
  const tag=()=>readRecord(storage.getItem(RECORD))?.account;
  const account=tag();
  if(!account)signedOut();
  function check(){
    if(signal?.aborted||tag()!==account)changed();
  }
  async function guarded(work,{localCommit=false}={}){
    check();
    return turn(storage,async step=>{
      check();
      const value=await work(()=>{step();check();});
      // A submitted local commit ends at the worker's transaction. A new
      // turn while it was saving cannot roll it back or justify a retry.
      if(!localCommit){step();check();}
      return value;
    },{signal});
  }
  async function call(method,payload,path='household'){
    const headers={'X-Account':account};
    const timeout=AbortSignal.timeout(10000);
    const init={method,headers,credentials:'same-origin',cache:'no-store',redirect:'error',
      signal:signal?AbortSignal.any([signal,timeout]):timeout};
    if(payload){headers['Content-Type']='application/json';init.body=JSON.stringify(payload);}
    let response,data;
    try{
      response=await request(API+path,init);
      data=await response.json();
    }catch{
      stop(method==='GET'?'Could not reach your account. Try again.':
        'No confirmation. Check the account before trying again.');
    }
    if(response.status===401)signedOut();
    if(response.status===409&&data?.error!=='too many groups')changed();
    if(response.status===413||data?.error==='too many groups')stop('No room for this account copy. Use Export in Households.');
    if(response.status===429)stop('Too many requests. Try again in a minute.');
    if(!response.ok||!data)stop('Account copies are unavailable. You can still use Export.');
    return data;
  }
  const valid=v=>Number.isSafeInteger(v)&&v>=0;
  async function write(method,base,body,beforeWrite){
    if(!valid(base)||method==='PUT'&&typeof body!=='string')changed();
    if(method==='PUT'&&body.length>MAX_BODY)stop('Too large for an account copy. Use Export in Households.');
    return guarded(async step=>{
      if(beforeWrite){await beforeWrite();step();}
      const result=await call(method,{base,body});
      if(!result.ok||result.version!==base+1)changed();
    });
  }
  return {
    check,
    read:()=>guarded(async()=>{
      const copy=await call('GET');
      if(!valid(copy.version)||copy.body!==null&&(!copy.version||typeof copy.body!=='string'||copy.body.length>MAX_BODY))changed();
      return copy;
    }),
    save:(version,body,beforeWrite)=>write('PUT',version,body,beforeWrite),
    remove:(version,beforeWrite)=>write('DELETE',version,undefined,beforeWrite),
    commit:(version,store)=>guarded(async step=>{
      // A long replay may span sign-out or a replacement on another device.
      // Recheck metadata only. The worker also checks the slot at write time.
      const state=await call('GET',null,'state');
      step();
      if(state.account!==account||state.householdVersion!==version)changed();
      return store();
    },{localCommit:true}),
  };
}
