// Only this origin's game worker can write a continuation. This database is
// excluded from the site's generic file, move and account importers.
export const RESIDENTS='exile:alder:residents';
const table='households';
const rows='copies';
export const SAVED_ELSEWHERE='Another tab saved this household. Return to the title to load its latest day.';
const stale=()=>Error(SAVED_ELSEWHERE);
export const NO_STORAGE='Storage unavailable. Export your household before leaving.';

// Before the first save after an update, all tabs must agree on the
// notebook. The first 48 bits of the existing revision UUID are random.
export function householdCopy(head){
  if(Number.isSafeInteger(head?.priceCopy))return head.priceCopy;
  if(typeof head?.revision==='string')return parseInt(head.revision.replaceAll('-','').slice(0,12),16);
}

let opening;
function open(){
  if(opening)return opening;
  const attempt=new Promise((resolve,reject)=>{
    const request=indexedDB.open(RESIDENTS,1);
    request.onupgradeneeded=()=>{
      request.result.createObjectStore(table);
      request.result.createObjectStore(rows);
    };
    request.onsuccess=()=>{
      const db=request.result;
      // A blocked request may still open after a later attempt has started.
      if(opening!==attempt){db.close();return;}
      db.onclose=db.onversionchange=()=>{db.close();if(opening===attempt)opening=null;};
      resolve(db);
    };
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(Error('Close your other Exile tab and reload.'));
  });
  opening=attempt;
  attempt.catch(()=>{if(opening===attempt)opening=null;});
  return attempt;
}

export async function households(){
  const db=await open();
  return new Promise((resolve,reject)=>{
    const txn=db.transaction(table);
    const request=txn.objectStore(table).getAll();
    txn.oncomplete=()=>resolve(request.result);
    txn.onabort=()=>reject(txn.error);
  });
}

// The version shown when the slot was selected must still be current when
// opening it, and again after a long replay or a night of simulation.
async function transact(slot,expected,next){
  const db=await open().catch(()=>{throw Error(NO_STORAGE);});
  return new Promise((resolve,reject)=>{
    const txn=db.transaction([table,rows],next?'readwrite':'readonly');
    const heads=txn.objectStore(table),copies=txn.objectStore(rows);
    // The first save of a new branch depends on two households. Read
    // both heads in this write transaction, in request order, before
    // replacing anything. Later saves belong to the new household alone.
    const source=next?.source;
    const parent=source&&heads.get(source.slot);
    const request=heads.get(slot);
    let read,backup,error;
    request.onsuccess=()=>{
      if(request.result?.revision!==expected||parent&&parent.result?.revision!==source.revision){
        error=stale();txn.abort();return;
      }
      if(next){
        heads.put(next.head,slot);
        copies.put(next.body,slot);
        if(next.keep)copies.put(next.keep,-slot);
        else if(next.clear)copies.delete(-slot);
      }else if(request.result){
        read=copies.get(slot);
        backup=copies.get(-slot);
      }
    };
    txn.oncomplete=()=>resolve({head:request.result,body:read?.result,backup:backup?.result});
    txn.onabort=()=>reject(error??txn.error);
  });
}
export const getHousehold=(slot,revision)=>transact(slot,revision);
export const keepHousehold=(slot,revision,next)=>transact(slot,revision,next);
