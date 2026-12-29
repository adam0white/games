// Local, synthetic households only. Save through the cabinet, then let
// the normal solo worker own every decision, retry and subsequent save.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));

async function seed(mode){
  const {cabinet}=await import('/exile/hf/cabinet.js');
  const {settle,move}=await import('/exile/hf/playback.js');
  const options={difficulty:'hearth',seed:87201};
  let session;
  if(mode==='records'){
    // Two actual HF lifecycle transitions. Both desks are a cart ride apart.
    const {openValley,snapshot,reopen}=await import('/exile/hf/host.js');
    const {journey}=await import('/exile/frontier/record.js');
    const {addPlayer}=await import('/exile/frontier/simulation.js');
    const {step,restoreRunCopy,exportRunCopy}=await import('/exile/hf/engine.js');
    const {source,time}=await import('/exile/hf/people-cast.js');
    const {endings}=await import('/exile/hf/people-care.js');
    const read=r=>{if(!r.ok)throw Error(JSON.stringify(r.error));return r.value;};
    const w=openValley(options),p=addPlayer(w,'p1');
    p.visited.push('mill');
    const image=snapshot(w),h=image.post.h,run=read(restoreRunCopy(image.post.copy));
    const at=time(w,6),through=time(w,125);
    const result=read(step(run,{until:through,inputs:['mara','nell'].map(id=>({
      id:'road-test-'+id,source,at,kind:'lifecycle.received',
      payload:{type:'death',person:{kind:'actor',id},basis:{worldRevision:0,evidence:{kind:'evidence',id:'road-record-'+id}}},
    }))}));
    if(result.at!==through)throw Error('Unexpected HF boundary');
    endings(h,result.events);image.post.copy=exportRunCopy(run,{recent:true});
    h.at=h.until=through;h.heard=w.day;
    session={w:reopen(image),record:journey(p.look)};
    move(session,6,{});
  }else{
    const {relief}=await import('/exile/hf/relief.js');
    const {capacity,leaveFood,received}=await import('/exile/frontier/road-kitchens.js');
    session=settle(options);
    const {w}=session,p=w.players.p1;
    Object.assign(p.bag,{grain:4,meal:3,bread:2,fish:2});
    if(mode==='before')w.built.granary=1;
    else{
      // Exercise a four-digit tally and a fresh shortage without simulating years.
      const serve=()=>relief(w,'mara','camp',{alive:true,health:.38,satiety:.05,hydration:.9});
      const give=()=>{
        p.bag.grain++;
        const result=leaveFood(w,p,'camp',{key:'grain',day:w.day,site:'camp',received:received(w)});
        if(!result.ok)throw Error(result.message);
      };
      serve();
      for(let i=0;i<1024;i++){give();if(!serve()?.food)throw Error('Missing kitchen serving');}
      serve();
      if(mode==='last')for(let i=1;i<capacity;i++)give();
    }
  }
  const files=await cabinet(1,undefined,false);
  await files.save(session);
}

const browser=await pw[engine].launch();
async function check(mode){
  const page=await browser.newPage({viewport:{width:320,height:568},deviceScaleFactor:1,hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const shot=name=>process.env.EXILE_FRAMES&&page.screenshot({path:join(process.env.EXILE_FRAMES,engine+'-'+mode+'-'+name+'.png')});
  const tap=(id,value)=>page.locator('button[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')).filter({visible:true}).first().tap();
  const resume=async()=>{
    await page.reload();await tap('continue');
    await page.waitForFunction(()=>__exile.playing&&__exile.ready);
  };
  const read=()=>page.evaluate(()=>({pantry:__exile.w.kitchens,bag:__exile.p.bag,history:__exile.p.story.history}));
  const stock=n=>page.waitForFunction(value=>__exile.w.kitchens.stock===value,n);
  try{
    await page.goto(origin+'/exile/?debug=1&atlas=1&labRunSource=agent');
    await page.waitForFunction(()=>window.__exile?.ready);
    await page.evaluate(seed,mode);
    await resume();
    const panel=page.locator('#panel');
    if(mode==='records'){
      const reply=async(who,label,result)=>{
        await page.locator('#hud [data-do=use]').filter({hasText:'Read the record'}).tap();
        await panel.locator('.choices button').first().waitFor();
        assert((await panel.innerText()).includes(who+' died'));
        assert.equal(await panel.locator('[data-do=lookAt],.speech').count(),0);
        await panel.locator('.choices button').filter({hasText:label}).tap();
        // The unsigned choice can already say “Leave 3 for the camp stall”.
        const leave=panel.getByRole('button',{name:'Leave',exact:true});
        await leave.waitFor();
        assert.match(await panel.innerText(),result);
        await shot(who);await leave.tap();
      };
      await reply('Mara','Split the seven',/Four sacks/);
      await tap('panel','map');
      await page.locator('#destination').selectOption('mill');
      const cart=panel.locator('.mapWays .cartAction');
      const quote=JSON.parse(await cart.getAttribute('data-value'));
      assert.equal(quote.id,'mill');
      assert.ok(quote.ticks>0);
      const coins=(await read()).bag.coin;
      await cart.evaluate(b=>b.scrollIntoView({block:'center'}));
      await cart.tap();
      await page.waitForFunction(ticks=>{
        const {w,p}=__exile;
        return !w.lived&&p.cart?.id==='mill'&&p.since<w.tick&&w.tick<p.until&&p.until-p.since===ticks;
      },quote.ticks);
      await page.locator('#alert').filter({hasText:'Arrived · Barley Mill'}).waitFor({timeout:40000});
      assert.equal((await read()).bag.coin,coins-quote.fare);
      await reply('Nell','Order barley by cart',/“Order barley by cart” in the grain roll/);
      await resume();
      assert.equal((await read()).history.length,2);
      return;
    }
    const fold=panel.locator('[data-fold=kitchens]'),summary=fold.locator('summary');
    const open=async()=>{await tap('panel','market');await summary.tap();};
    if(mode==='before')await open();
    else{
      await tap('panel','journal');
      await panel.locator('.subTabs [data-value=outlook]').tap();
      const link=panel.locator('[data-do=kitchens]');
      const card=link.locator('xpath=ancestor::article');
      assert.match(await card.innerText(),mode==='last'?/turned someone away today.*17 portions/s:/Road kitchens empty/);
      const before=await read();
      await link.scrollIntoViewIfNeeded();
      await shot('news');
      await link.tap();
      assert.equal(await summary.evaluate(n=>n.parentNode.open&&n===document.activeElement),true);
      assert.deepEqual(await read(),before);
      await page.waitForTimeout(360);
    }
    const gifts=fold.locator('button');
    const fit=await gifts.evaluateAll(buttons=>buttons.map(button=>{
      const b=button.getBoundingClientRect(),at=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
      return button.contains(at)&&b.height>=44&&button.scrollWidth<=button.clientWidth&&button.innerText.includes('in pack');
    }));
    assert.deepEqual(fit,[true,true,true,true]);
    await shot('open');
    if(mode==='before'){
      assert.match(await summary.innerText(),/0 in reserve · 0 served/);
      return;
    }
    const last=mode==='last',before=await read(),n=before.pantry.stock+1;
    assert.match(await summary.innerText(),last?/17 in reserve · 1024 served/:/Out of food · 1024 served/);
    const give=gifts.filter({hasText:last?'Fish stew':'Barley'});
    const token=await give.getAttribute('data-value');
    const box=await give.boundingBox(),point=[box.x+box.width/2,box.y+box.height/2];
    const sent=performance.now();
    await page.touchscreen.tap(...point);await stock(n);
    console.log(engine,mode,'gift saved in',Math.round(performance.now()-sent),'ms');
    // The new offer or another stall action can already be under the finger.
    await page.touchscreen.tap(...point);await page.waitForTimeout(360);
    const first=await read(),key=last?'meal':'grain';
    assert.deepEqual(first.bag,{...before.bag,[key]:before.bag[key]-1});
    assert.equal(first.pantry.stock,n);assert.equal(first.pantry.gifts,before.pantry.gifts+1);
    await shot('given');
    if(last){
      assert.equal(await gifts.count(),0);
      assert.match(await fold.innerText(),/Full for now/);
    }else{
      // Replay a stale quote after the tap guard. It must reach the worker,
      // return a refusal and replace the button without spending another gift.
      await give.evaluate((node,value)=>node.dataset.value=value,token);
      await give.tap();
      await page.locator('#alert').filter({hasText:'kitchen has changed'}).waitFor();
      assert.deepEqual(await read(),first);
      assert.notEqual(await give.getAttribute('data-value'),token);
      await page.waitForTimeout(360);await give.tap();await stock(2);
      await page.waitForTimeout(360);
      await summary.focus();await page.keyboard.press('Tab');
      await page.keyboard.down('Enter');await stock(3);await page.waitForTimeout(360);
      assert.equal(await give.evaluate(b=>b===document.activeElement),true);
      await page.keyboard.down('Enter');await page.keyboard.up('Enter');
      await page.waitForTimeout(140);assert.equal((await read()).pantry.stock,3);
      await page.keyboard.press('Enter');await stock(4);
      assert.equal((await read()).bag.grain,0);
      assert.equal(await summary.evaluate(n=>n===document.activeElement),true);
    }
    const saved=await read();
    await resume();
    assert.deepEqual(await read(),saved);
    if(last){await open();assert.equal(await gifts.count(),0);assert.match(await fold.innerText(),/Full for now/);}
  }finally{
    await page.close();assert.deepEqual(errors,[]);
  }
}
try{
  for(const mode of ['before','drought','last','records']){
    const start=performance.now();
    await check(mode);
    console.log(engine,mode,'PASS',Math.round(performance.now()-start),'ms');
  }
}finally{await browser.close();}
