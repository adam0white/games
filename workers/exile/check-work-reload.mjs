// Terminate the real owner at the first public result of a completed or
// interrupted fitting. Reopen IndexedDB before any field autosave or exit.
// The fresh owner must agree with the receipt and never repeat a charge.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const [engine='chromium',base='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(base);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  await page.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
    r.continue():r.fulfill({status:204}));
  await page.goto(origin+'/exile/?atlas=1&labRunSource=agent');
  const rows=await page.evaluate(async()=>{
    function owner(){
      const worker=new Worker('./hf/solo.js',{type:'module'});
      let seq=0;
      const ask=(type,data)=>new Promise((resolve,reject)=>{
        const id=++seq;
        const timeout=setTimeout(()=>reject(Error('Timed out at '+type)),15000);
        worker.onmessage=({data:response})=>{
          if(response.id!==id)return;
          clearTimeout(timeout);
          if(response.error||response.problem)reject(Error(response.error||response.problem));
          else resolve(response);
        };
        worker.onerror=event=>reject(Error(event.message||'Worker failed'));
        worker.postMessage({id,type,data});
      });
      return {ask,stop:()=>worker.terminate()};
    }
    function state({world:w}){
      const p=w.players.p1;
      return {tick:w.tick,stone:p.bag.stone,done:w.sites?.house?.done?.stone||0,working:!!p.work};
    }
    const results=[];
    for(const [index,finish] of ['cancel','move','fit'].entries()){
      const slot=index+1;
      let job=owner();
      try{
        await job.ask('open',{slot,seed:1,difficulty:'hearth',look:{}});
        const start=await job.ask('act',{kind:'build',id:'house',rank:0,material:'stone',amount:2});
        if(!start.result.ok)throw Error('Cannot start '+start.result.message);
        const ticks=start.world.players.p1.until-start.world.tick;
        const visible=finish==='cancel'?await job.ask('act',{kind:'cancel'}):
          await job.ask('advance',{n:finish==='fit'?ticks:1,controls:finish==='move'?{x:1}:{}});
        job.stop();
        job=owner();
        const restored=await job.ask('open',{slot,revision:(visible.head||start.head).revision,load:true});
        const later=await job.ask('advance',{n:ticks+1,controls:{}});
        results.push({finish,before:state(start),after:state(visible),restored:state(restored),later:state(later)});
      }finally{job.stop();}
    }
    return results;
  });
  for(const {finish,before,after,restored,later} of rows){
    console.log(engine,finish,'visible',JSON.stringify(after),'reopened',JSON.stringify(restored));
    assert(before.working);
    assert(!after.working);
    assert.equal(after.done,finish==='fit'?2:0);
    assert.equal(after.stone,before.stone-after.done);
    assert.equal(later.stone,after.stone,'the owner spent supplies after '+finish);
  }
  assert.deepEqual(rows.map(r=>r.restored),rows.map(r=>r.after));
  console.log(engine,'PASS stored fittings and cancellation');
}finally{await browser.close();}
