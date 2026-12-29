// Six rendered clients, local only. Use fresh profiles, one real Room Worker
// and the ordinary party controls. No actor clock or inventory is patched.
// Capture timings within each client. Six tabs sharing a GPU are a stress
// case and cannot predict the frame rate on six independent computers.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const {chromium}=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const {origin,hostname}=new URL(process.argv[2]||'http://127.0.0.1:4564');
assert(['localhost','127.0.0.1'].includes(hostname));
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu','--enable-webgl','--ignore-gpu-blocklist']});
const errors=[],seats=[];
const click=(page,id,v)=>page.locator('button[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':'')).filter({visible:true}).first().click();
const modal=(page,name)=>page.locator('#panel[data-page="'+name+'"]:visible').waitFor();
const ready=page=>page.waitForFunction(()=>window.__exile?.ready&&__exile.playing&&__exile.p.online&&__exile.w.version===10);
const all=action=>Promise.all(seats.map(action));
async function add(choice,code){
  const page=await browser.newPage({viewport:{width:864,height:540},deviceScaleFactor:1});
  page.setDefaultTimeout(40000);
  page.on('pageerror',e=>errors.push(e.name));
  page.on('response',r=>{if(r.url().startsWith(origin+'/exile-api/')&&!r.ok())errors.push(r.status());});
  await page.route('**/*',r=>{
    const url=r.request().url();
    return url.startsWith(origin+'/')||url.startsWith('blob:')?r.continue():r.fulfill({status:204});
  });
  const seen={night:0};
  page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    if(typeof payload==='string'&&payload.includes('"type":"night"'))seen.night++;
  }));
  const query=choice==='map'?'atlas=1':'renderer='+choice;
  const url=origin+'/exile/?debug=1&labRunSource=agent&'+query;
  await page.goto(url+(code?'#party='+code:''));
  if(code){
    await click(page,'title','join');await click(page,'begin');
  }else{
    await click(page,'title','party');await click(page,'host');await click(page,'title','world');
    await page.locator('#seed').fill('87201');
    await click(page,'begin');await modal(page,'party');
  }
  await ready(page);
  const seat={page,choice,seen,url,id:await page.evaluate(()=>__exile.p.id)};
  seats.push(seat);
  return page;
}
async function status({page}){
  return page.evaluate(()=>{
    const {w,p,view}=__exile;
    const party=Object.values(w.players);
    return {id:p.id,day:w.day,tick:w.tick,seed:w.seed,engine:view.atlas?'map':view.engine,
      count:party.filter(q=>q.online).length,opening:p.story.opening,crowns:p.bag.coin,
      lived:w.lived===1&&p.training?.generation===p.story.generation,
      private:party.every(q=>q.id===p.id||(!q.bag&&!q.story.ties&&!q.story.history&&!q.training)),
      posts:Object.keys(w.postTraffic??{}).length};
  });
}
const quorum=({page})=>page.waitForFunction(()=>__exile.ready&&Object.values(__exile.w.players).filter(q=>q.online).length===6);
const snapshot=async()=>{
  const rows=await all(status);
  assert.equal(new Set(rows.map(r=>r.id)).size,6);
  for(const r of rows){
    assert.equal(r.count,6,'online seats');
    assert.equal(r.lived,true,'personal practice clock');
    assert.equal(r.private,true,'private packs, practice and journals');
    assert.equal(r.posts,8,'village posts');
    assert.equal(r.seed,87201);
  }
  return rows;
};
const lost=(page,id)=>page.evaluate(id=>{
  const ext=document.getElementById(id).getContext('webgl2').getExtension('WEBGL_lose_context');
  if(!ext)throw Error('No test context loss extension');
  ext.loseContext();
},id);
try{
  const host=await add('unity');
  const invite=(await host.locator('.partyCode strong').innerText()).replace('–','');
  assert(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/.test(invite));
  await click(host,'close');
  await click(host,'use');await modal(host,'talk');
  await host.locator('.choices button').first().click();await host.locator('[data-do=reply]').waitFor();
  await click(host,'close');
  for(const choice of ['three','map','unity','three','map'])await add(choice,invite);
  await all(quorum);
  await all(({page,choice})=>page.waitForFunction(want=>(__exile.view.atlas?'map':__exile.view.engine)===want,choice));
  const before=await snapshot();
  assert.equal(before[0].opening,'grain');
  assert(before.slice(1).every(p=>!p.opening));
  console.log('Seats ready',before.map(q=>q.engine).join(' '));
  const frames=await all(({page})=>page.evaluate(async()=>{
    const first=__exile.w.tick,intervals=[];
    let prior=performance.now(),begin=prior;
    while(prior-begin<4000){
      await new Promise(requestAnimationFrame);
      const now=performance.now();
      intervals.push(now-prior);prior=now;
    }
    intervals.sort((a,b)=>a-b);
    return {ticks:__exile.w.tick-first,median:Math.round(intervals[intervals.length>>1]),
      p95:Math.round(intervals[Math.floor(intervals.length*.95)])};
  }));
  console.log('Four seconds, ticks and rAF intervals in ms',JSON.stringify(frames));
  assert(frames.every(r=>r.ticks>0));
  await lost(host,'alderCanvas');
  await host.waitForFunction(()=>__exile.view.engine==='three');
  await lost(seats[1].page,'scene');
  // The 3D context loss pauses the seat during recovery. Drawing the map
  // requests a fresh server snapshot. The other five must see both changes.
  await Promise.all(seats.map(({page},i)=>page.waitForFunction(
    affected=>affected?!__exile.ready:Object.values(__exile.w.players).filter(q=>q.online).length===5,i===1)));
  await seats[1].page.waitForFunction(()=>__exile.view.atlas);
  await all(quorum);
  const recovered=await snapshot();
  assert.deepEqual(recovered.map(s=>[s.id,s.crowns,s.opening]),before.map(s=>[s.id,s.crowns,s.opening]));
  const start=Date.now();
  await all(async({page})=>{
    await page.keyboard.press('t');
    await modal(page,'camp');
    await page.getByRole('button',{name:/^(Rest until dawn|Agree to rest)$/}).click();
  });
  await all(({page})=>page.waitForFunction(()=>__exile.w.day===2));
  assert(seats.every(s=>s.seen.night>0));
  const dawn=await snapshot();
  console.log('All six voted and reached dawn in',Date.now()-start,'ms, progress updates',seats.map(s=>s.seen.night));
  assert(dawn.every(r=>r.day===2));
  await all(({page})=>page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  }));
  await all(({page})=>page.waitForFunction(()=>!__exile.ready));
  await host.waitForTimeout(2600);
  const lastTick=Math.max(...dawn.map(r=>r.tick));
  await all(({page})=>page.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  }));
  await all(quorum);
  const awake=await snapshot();
  const elapsed=Math.max(...awake.map(r=>r.tick))-lastTick;
  assert(elapsed>=0&&elapsed<48,'empty world should not run for the whole 2.6 seconds');
  const guest=seats[5];
  await guest.page.goto(guest.url);await click(guest.page,'title','party');await click(guest.page,'resume');
  await ready(guest.page);
  await all(quorum);
  const returning=await snapshot();
  assert.deepEqual(returning.map(r=>[r.id,r.crowns,r.opening]),dawn.map(r=>[r.id,r.crowns,r.opening]));
  assert.deepEqual(errors,[]);
  console.log('PASS six seats, private progress, two graphics failures, shared night, idle and return');
}finally{await browser.close();}
