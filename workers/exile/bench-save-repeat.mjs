// Count the actual production codec's writes on six private actor clocks.
// The small, in-memory fixture excludes SQLite, network and Worker scheduling.
import assert from 'node:assert/strict';
import { gzipSync, gunzipSync } from 'node:zlib';
import { openValley, fresh } from '../../experiments/exile/hf/host.js';
import { prime } from '../../experiments/exile/hf/kernel.js';
import { addPlayer, command, tick } from '../../experiments/exile/frontier/simulation.js';
import { PARTY_DAY } from '../../experiments/exile/frontier/mechanics.js';
import { store } from './src/store.mjs';

const earlier=process.argv.includes('--earlier');
let w=openValley({seed:87201,difficulty:'road',...(earlier?{lived:true}:{...fresh,dayLength:PARTY_DAY})});
const ids=Array.from({length:6},(_,i)=>addPlayer(w,'p'+(i+1)).id);
prime(w);
const rows=new Map(),keys=Object.fromEntries(ids.map((id,i)=>[id,'fixture-'+i]));
let writes=[];
const storage={kv:{
  get:key=>structuredClone(rows.get(key)),
  put(key,value){writes.push([key,value]);rows.set(key,structuredClone(value));},
  delete:key=>rows.delete(key),
},transactionSync:operation=>operation()};
let journal=store(storage);
const round=n=>Math.round(n*100)/100;
function save(label){
  writes=[];const t=performance.now();journal.save(w,keys,1_800_000_000_000);
  const ms=performance.now()-t,actors=writes.filter(([key])=>key.startsWith('people/'));
  const metadata=writes.filter(([key])=>!key.startsWith('people/'));
  return {label,tick:w.tick,ms:round(ms),actorRows:actors.length,actorBytes:actors.reduce((n,[,b])=>n+b.length,0),
    metadataRows:metadata.length,headerBytes:Buffer.byteLength(JSON.stringify(rows.get('valley')))};
}
const samples=[save('new')];
for(let n=0;n<400;n++)tick(w);
for(const [i,id] of ids.slice(0,5).entries()){
  assert(command(w,id,{kind:'rest'}).ok);
  samples.push(save(i?'next vote':'first vote'));
}
assert(command(w,ids[0],{kind:'rest',cancel:true}).ok);
samples.push(save('withdraw vote'));
assert(samples.slice(2).every(r=>r.actorRows===0),'Immediately repeated saves rewrote an unchanged actor block');
const expected=JSON.parse(JSON.stringify(w));
journal=store(storage);w=journal.load();
assert.deepEqual(JSON.parse(JSON.stringify(w)),expected);
samples.push(save('cold rewrite'));
samples.push(save('warm repeat'));
assert(samples.at(-2).actorRows>0&&samples.at(-1).actorRows===0);
assert.deepEqual(JSON.parse(JSON.stringify(store(storage).load())),expected);

// Compare compression alone on exactly the opaque bytes in this checkpoint.
// The real codec exports the run, compresses at level 1, then writes blocks.
const raw=rows.get('parts').map((count,slot)=>gunzipSync(Buffer.concat(Array.from({length:count},(_,i)=>rows.get('people/'+slot+'/'+i)))));
const levels={};
for(const level of [1,0,3,0,3,1]){
  const begin=performance.now(),encoded=raw.map(bytes=>gzipSync(bytes,{level})),elapsed=performance.now()-begin;
  const result=levels[level]??={bytes:encoded.reduce((n,b)=>n+b.length,0),ms:[]};
  result.ms.push(round(elapsed));
}
console.log(JSON.stringify({earlier,samples,rawBytes:raw.reduce((n,b)=>n+b.length,0),levels}));
