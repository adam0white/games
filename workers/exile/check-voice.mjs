// Use the local, unbundled client so the test can read the production actor rig.
// A failed transfer must leave the choice, receipt and replay usable.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
import { lines } from '../../experiments/exile/frontier/voices/lines.js';

const [engine='chromium',address='http://127.0.0.1:4563',renderer='three']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
assert(['three','unity'].includes(renderer));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  const page=await browser.newPage({viewport:{width:375,height:667},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});
  const requests=[],errors=[];
  let miss=false;
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(16500);
  await page.route(/^https?:/,route=>{
    const req=route.request();
    if(!req.url().startsWith(origin+'/')||req.method()!=='GET')return route.fulfill({status:204});
    const mp=req.url().match(/\/voices\/([a-z]+)\.mp3$/);
    if(mp){
      requests.push(mp[1]);
      if(miss)return route.abort();
    }
    return route.continue();
  });
  // Observe real browser decodes and source lifetimes, without making any
  // assumptions about the system output device or its volume.
  await page.addInitScript(durations=>{
    const p=AudioBufferSourceNode.prototype,start=p.start,stop=p.stop;
    const takes=window.played=[];
    p.start=function(...args){
      const sec=this.buffer?.duration||0;
      const match=durations.filter(([,d])=>Math.abs(d-sec)<.19).sort((a,b)=>Math.abs(a[1]-sec)-Math.abs(b[1]-sec))[0];
      if(match)takes.push({id:match[0],src:this,at:args[0]||0,stopped:false});
      return start.apply(this,args);
    };
    p.stop=function(...args){
      const item=takes.find(q=>q.src===this);
      if(item)item.stopped=true;
      return stop.apply(this,args);
    };
  },lines.map(t=>[t.id,t.duration]));
  const press=text=>page.getByText(text,{exact:true}).filter({visible:true}).first().tap();
  const tap=s=>page.locator(s).filter({visible:true}).first().tap();
  const say=()=>page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).first().tap();
  const replay=()=>tap('#panel [data-do=replayLine]');
  const starts=()=>page.evaluate(()=>played.map(({id,stopped})=>[id,stopped]));
  await page.goto(origin+'/exile/?debug=1&labRunSource=agent&renderer='+renderer);
  if(renderer==='unity')await page.waitForFunction(()=>document.getElementById('alderCanvas')?.style.visibility==='visible',null,{timeout:45000});
  await press('Begin your exile');await press('Choose difficulty');
  await page.fill('#seed','87201');await press('Enter Greywood');
  await page.locator('#hud [data-do=use]').filter({hasText:'Mara'}).first().waitFor();
  assert.deepEqual(requests,[],'no dialogue download for title or navigation');
  await page.evaluate(async()=>{
    const {motion}=await import('/exile/frontier/art/rig.js');
    window.speech=()=>motion(__exile.view.actors.get('mara'))?.voice;
  });
  await say();
  const checkText=async id=>{
    const actual=await page.locator('#panel .speech').textContent();
    assert.equal(actual,lines.find(q=>q.id===id).text);
    const replay=page.locator('#panel [data-do=replayLine]');
    assert.ok(await replay.evaluate(b=>{
      const r=b.getBoundingClientRect();
      return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&r.width>=36&&r.height>=36;
    }),'reachable replay button');
  };
  await checkText('wreck');
  try{
    await page.waitForFunction(()=>played.find(t=>t.id==='wreck')&&speech()?.track?.id==='wreck'&&speech().active);
  }catch(e){console.log(requests,await starts(),await page.evaluate(()=>[speech()?.track?.id,speech()?.line,speech()?.active]));throw e;}
  const sync=await page.evaluate(async()=>{
    const {delivery}=await import('/exile/frontier/art/articulation.js');
    const {src,at}=played.find(t=>t.id==='wreck');
    const {track,line}=speech(),actor={p:{seed:'mara'}};
    const samples=[];
    let previous=-1;
    const begin=performance.now();
    while(performance.now()-begin<2750){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const v=speech(),ctx=src.context,t=ctx.getOutputTimestamp?.()?.contextTime;
      if(!v?.active||v.open===previous)continue;
      previous=v.open;
      const heard=(t>0?Math.min(ctx.currentTime,Math.max(ctx.currentTime-.12,t)):ctx.currentTime)-at;
      let diff=1;
      // Compare the posed jaw with the independently observed audio position.
      // Allow for the current presentation frame and driver output latency.
      for(let i=-13;i<=3;i++){
        const q=delivery(actor,{utterance:{line,track,start:0,time:heard+i*.01}});
        diff=Math.min(diff,Math.abs(q.bite-v.bite)+Math.abs(q.seal-v.seal)+Math.abs(q.open-v.open));
      }
      samples.push(diff);
    }
    return [samples.length,samples.filter(d=>d<.07).length];
  });
  assert.ok(sync[0]>=5&&sync[1]/sync[0]>.76,'audio / changing poses '+sync.join(', '));
  await tap('#panel [data-do=lookAt]');
  await page.waitForTimeout(300);
  assert.equal((await starts()).filter(q=>q[0]==='wreck').length,1,'camera changes must not restart a take');
  await replay();
  await page.waitForFunction(()=>played.filter(t=>t.id==='wreck').length===2);
  assert.deepEqual(requests,['wreck'],'replay uses decoded data');
  assert.deepEqual((await starts()).filter(q=>q[0]==='wreck').map(q=>q[1]),[true,false]);
  miss=true;
  await page.locator('#panel .choices button').filter({hasText:'Save Mara'}).tap();
  await page.locator('#panel .speech').filter({hasText:'You saved my cart'}).waitFor();
  await checkText('cart');
  await page.waitForFunction(()=>!speech()?.track&&speech()?.active);
  assert.deepEqual(requests,['wreck','cart']);
  assert.deepEqual((await starts()).filter(q=>q[0]==='wreck').map(q=>q[1]),[true,true]);
  const receipt=()=>page.evaluate(()=>[__exile.p.story.opening,__exile.p.story.turn,__exile.p.bag]);
  const initial=await receipt();
  assert.deepEqual(initial.slice(0,2),['cart',1]);
  miss=false;
  await replay();
  await page.waitForFunction(()=>speech()?.track?.id==='cart'&&speech()?.active&&played.find(t=>t.id==='cart'));
  assert.deepEqual(requests,['wreck','cart','cart']);
  assert.deepEqual(await receipt(),initial,'hearing the reply again must not repeat the action');
  await tap('#panel [data-do=close]');
  await page.waitForFunction(()=>played.find(t=>t.id==='cart').stopped);
  assert.deepEqual(errors,[]);
  console.log(engine,renderer,'first words, audio clock, changing poses',sync,'camera, replay, offline reply, retry, receipt and leave passed');
}finally{await browser.close();}
