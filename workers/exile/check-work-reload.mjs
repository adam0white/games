// Terminate the real owner at the first public result of a completed or
// interrupted job. Reopen IndexedDB before any field autosave or exit.
// The fresh owner must agree with the receipt and never repeat a charge.
import pw from './browsers.mjs';
import assert from 'node:assert/strict';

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
    async function reopen({slot,finish,start,visible,read,steps=1}){
      const next=owner();
      try{
        const restored=await next.ask('open',{slot,revision:(visible.head||start.head).revision,load:true});
        if(restored.backup)throw Error('Unexpected backup after '+finish);
        const later=await next.ask('advance',{n:steps,controls:{}});
        results.push({finish,before:read(start),after:read(visible),restored:read(restored),later:read(later)});
      }finally{next.stop();}
    }
    for(const [index,finish] of ['cancel','move','fit'].entries()){
      const slot=index+1;
      const job=owner();
      try{
        await job.ask('open',{slot,seed:1,difficulty:'hearth',look:{}});
        const start=await job.ask('act',{kind:'build',id:'house',rank:0,material:'stone',amount:2});
        if(!start.result.ok)throw Error('Cannot start '+start.result.message);
        const ticks=start.world.players.p1.until-start.world.tick;
        const visible=finish==='cancel'?await job.ask('act',{kind:'cancel'}):
          await job.ask('advance',{n:finish==='fit'?ticks:1,controls:finish==='move'?{x:1}:{}});
        job.stop();
        await reopen({slot,finish,start,visible,read:state,steps:ticks+1});
      }finally{job.stop();}
    }

    // Stage the mine and six lit beacons in the disposable slots above.
    // The Worker owns the last command and the tick that settles it.
    const {cabinet}=await import('./hf/cabinet.js');
    const {fresh}=await import('./hf/host.js');
    const {choose,move,settle}=await import('./hf/playback.js');
    const {residentSpot}=await import('./frontier/economy.js');
    const {PLACES,findSpace}=await import('./frontier/valley.js');
    const {households}=await import('./frontier/households.js');
    const heads=await households();
    function receipt({world:w}){
      const p=w.players.p1;
      return {tick:w.tick,craft:p.stats.craft,coin:p.bag.coin,glass:p.bag.glass,
        skill:p.training.skills.bench,lesson:w.events.find(e=>e.kind==='forgeLesson')?.text,
        record:p.records.relay,paid:p.lastTrial?.finish?.paid};
    }
    for(const [index,finish] of ['guided','interrupted','relay'].entries()){
      const slot=index+1,relay=finish==='relay';
      const files=await cabinet(slot,heads.find(h=>h.slot===slot).revision,false);
      const s=settle({seed:1,difficulty:'hearth',...fresh}),{w}=s,p=w.players.p1;
      if(relay){
        const begin=await choose(s,{kind:'trial',id:'relay'});
        if(!begin.ok)throw Error(begin.message);
        for(const site of w.trial.route){
          const {x,z}=PLACES[site];
          Object.assign(p,findSpace(w,x,z));
          if(w.trial.step===w.trial.route.length-1)break;
          const lit=await choose(s,{kind:'aid',action:'beacon'});
          if(!lit.ok)throw Error(lit.message);
        }
      }else{
        const {x,z}=residentSpot(w,'tam');
        Object.assign(p,{x:x+1,z});
        Object.assign(p.bag,{wood:9,iron:9,coal:6});
        w.tech.push('kiln','smith');
        // Tam leaves for a meal at tick 250, the last tick of the late lesson.
        move(s,finish==='guided'?1:214,{});
      }
      const head=await files.save(s);
      const job=owner();
      try{
        const opening=await job.ask('open',{slot,revision:head.revision,load:true});
        const start=await job.ask('act',relay?{kind:'aid',action:'beacon'}:
          {kind:'craft',id:'hammer',smithAt:opening.world.players.p1.smithOffer});
        if(!start.result.ok)throw Error(start.result.message);
        if(!relay)await job.ask('advance',{n:start.world.players.p1.until-start.world.tick-1,controls:{}});
        const visible=await job.ask('advance',{n:1,controls:{}});
        job.stop();
        await reopen({slot,finish,start,visible,read:receipt});
      }finally{job.stop();}
    }
    return results;
  });
  for(const {finish,before,after,restored,later} of rows){
    console.log(engine,finish,'visible',JSON.stringify(after),'reopened',JSON.stringify(restored));
    assert.deepEqual(restored,after,finish+' changed after restart');
    if(finish==='relay'){
      assert(after.paid&&after.record.pennant&&after.record.wins===1);
      assert(after.coin>before.coin&&after.glass>before.glass);
      assert.equal(later.coin,after.coin);
      assert.equal(later.glass,after.glass);
      assert.deepEqual(later.record,after.record);
      continue;
    }
    if(finish==='guided'||finish==='interrupted'){
      assert.ok(after.lesson);
      assert.equal(after.skill.ability,finish==='guided'?186:183);
      assert.equal(after.craft,1);
      assert.equal(later.craft,1);
      assert.deepEqual(later.skill,after.skill);
      continue;
    }
    assert(before.working);
    assert(!after.working);
    assert.equal(after.done,finish==='fit'?2:0);
    assert.equal(after.stone,before.stone-after.done);
    assert.equal(later.stone,after.stone,'the owner spent supplies after '+finish);
  }
  console.log(engine,'PASS fittings, lessons and relay rewards');
}finally{await browser.close();}
