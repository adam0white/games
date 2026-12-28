import { gzipSync, gunzipSync } from 'node:zlib';
import { snapshot, reopen, recentCopies } from '../../../experiments/exile/hf/host.js';

// One transaction includes the seat assignments, clock, inventories and
// every live HF run. Bodies are opaque. Split them well below the SQLite
// per-row limit; neither a raid nor a run becoming larger can cross it.
const maxBlock=512*1024;
const key=(slot,index)=>'people/'+slot+'/'+index;
const encoder=new TextEncoder();
const decoder=new TextDecoder('utf-8',{fatal:true});
const pack=({body,...head})=>({head,bytes:gzipSync(encoder.encode(body),{level:1})});

export function store(storage,block=maxBlock){
  if(!Number.isSafeInteger(block)||block<1||block>maxBlock)throw RangeError('Invalid storage block.');
  const {kv}=storage;
  const encode=recentCopies(pack);
  let prior=[],lengths=kv.get('parts')??[];
  function load(){
    const header=kv.get('valley');
    if(!header)return null;
    return reopen(header,({slot,size,head})=>{
      const n=lengths[slot];
      if(!Number.isSafeInteger(n)||n<=0||n>96||Math.ceil(size/block)!==n)throw Error('Missing actor record.');
      const bytes=new Uint8Array(size);
      for(let i=0;i<n;i++){
        const part=kv.get(key(slot,i));
        if(part?.length!==Math.min(size-i*block,block))throw Error('Incomplete actor record.');
        bytes.set(part,i*block);
      }
      return {...head,body:decoder.decode(gunzipSync(bytes))};
    });
  }
  function save(w,keys,until){
    const runs=[];
    const header=snapshot(w,(run,generation)=>{
      const entry=encode(run,generation);
      const slot=runs.push(entry)-1;
      return {slot,size:entry.bytes.length,head:entry.head};
    });
    const parts=runs.map(r=>Math.ceil(r.bytes.length/block));
    if(parts.some(n=>n>96))throw Error('Actor record too large.');
    storage.transactionSync(()=>{
      for(let slot=0;slot<Math.max(parts.length,lengths.length);slot++){
        const count=parts[slot]??0;
        if(runs[slot]&&runs[slot]!==prior[slot]){
          const {bytes}=runs[slot];
          for(let i=0;i<count;i++)kv.put(key(slot,i),new Uint8Array(bytes.subarray(i*block,(i+1)*block)));
        }
        for(let i=count;i<(lengths[slot]??0);i++)kv.delete(key(slot,i));
      }
      kv.put('parts',parts);
      kv.put('valley',header);
      kv.put('keys',keys);
      kv.put('until',until);
    });
    prior=runs;
    lengths=parts;
  }
  return {load,save};
}
