// Exercise real structured clones and the database in a new context.
// One moving hour at 20 Hz with a new direction every tick. This is a
// stress test of the input history, independent of world simulation.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [engine='chromium',base='http://127.0.0.1:4563']=process.argv.slice(2);
const site=new URL(base);
assert(['127.0.0.1','localhost'].includes(site.hostname));
const browser=await pw[engine].launch();
const timeout=setTimeout(()=>browser.close(),45000);
try{
  const page=await browser.newPage();
  await page.goto(site.origin+'/exile/?debug=1&atlas=1&labRunSource=agent');
  const result=await page.evaluate(async()=>{
    const {fold,unfold,allMoves}=await import('./hf/sections.js');
    const {keepHousehold,getHousehold}=await import('./frontier/households.js');
    const {fnv1a}=await import('../kit/seed.js');
    const moves=Array.from({length:72000},(_,i)=>[1,Math.round(Math.cos(i/95)*1e5),Math.round(Math.sin(i/95)*1e5),
      Math.round((i/107%(Math.PI*2))*1e5),0]);
    const log={look:{},moves};
    const text=JSON.stringify(log);
    const timed=async task=>{
      const times=[];
      for(let n=0;n<4;n++){
        const start=performance.now();
        await task();
        times.push(performance.now()-start);
      }
      return +times.sort((a,b)=>a-b)[2].toFixed(2);
    };
    const whole=await timed(async()=>{
      const raw=JSON.stringify(log);
      fnv1a('a\n'+raw);
      await new Response(new Response(raw).body.pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    });
    const first=await fold('a',log);
    await keepHousehold(1,undefined,{head:{slot:1,revision:'a'},body:first});
    // Repeated saves after a new turn. All completed sections must survive.
    log.moves.push([0,{kind:'rest'},true]);
    const partial=+(await timed(async()=>{
      for(let k=0;k<100;k++)await fold('b',log);
    })/100).toFixed(3);
    const last=await fold('b',log);
    await keepHousehold(1,'a',{head:{slot:1,revision:'b'},body:last,keep:first});
    // Kill a transaction after its head and body have both been enqueued.
    const put=IDBObjectStore.prototype.put;
    let interrupted=false;
    IDBObjectStore.prototype.put=function(value,key){
      const request=put.call(this,value,key);
      if(this.name==='copies'&&key===1)this.transaction.abort();
      return request;
    };
    try{
      await keepHousehold(1,'b',{head:{slot:1,revision:'c'},body:first});
    }catch{interrupted=true;}finally{IDBObjectStore.prototype.put=put;}
    const {body,backup}=await getHousehold(1,'b');
    const b=await allMoves(await unfold('b',body));
    const a=await allMoves(await unfold('a',backup));
    // Measure the actual account envelope locally, with no network writes.
    // This deliberately leaves out the world and actor runs. It isolates
    // the cost of the commands even for a replay-only transfer.
    const {readDatabase}=await import('../kit/save-export.js');
    const {databaseGroup,encodeBody,decodeBody,MAX_BODY}=await import('../kit/account-sync.js');
    const db='exile:alder:residents';
    const envelope=await encodeBody({indexedDB:{[db]:await readDatabase(db)}});
    const recording=await encodeBody({localStorage:{journey:text}});
    const account={cap:MAX_BODY,commands:recording.length,withBackup:envelope.length,
      excluded:databaseGroup(db)===null,recovered:(await decodeBody(recording)).localStorage.journey===text};
    const end=b.moves.pop();
    return {whole,partial,account,interrupted,blocks:body.moves.past.length,tail:log.moves.length,
      older:JSON.stringify(a)===text,newer:JSON.stringify(b)===text&&end[1].kind==='rest'&&end[2]};
  });
  assert(result.older&&result.newer&&result.interrupted&&result.blocks>1);
  assert(result.account.excluded&&result.account.recovered);
  console.log(engine,JSON.stringify(result));
}finally{clearTimeout(timeout);await browser.close();}
