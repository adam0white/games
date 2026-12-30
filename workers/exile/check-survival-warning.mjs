// Real browser controls on a private loopback fixture. The solo fixture
// advances the shipped simulation. The party fixture uses the same world,
// downlink and action validator, with synthetic admission and transport.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import pw from './browsers.mjs';
import {addPlayer,createWorld,tick,command} from '../../experiments/exile/frontier/simulation.js';
import {downlink} from '../../experiments/exile/frontier/stream.js';
import {wireVersion} from '../../experiments/exile/frontier/protocol.js';

const engine=process.argv[2]||'chromium';
const root=resolve(import.meta.dirname,'../../experiments');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/notes/button.js')return res.writeHead(200,{'content-type':'text/javascript'}).end('');
  const file=resolve(root,'.'+path+(path.endsWith('/')?'index.html':''));
  try{
    assert(file.startsWith(root+'/'));
    const data=await readFile(file);
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'}).end(data);
  }catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='http://127.0.0.1:'+server.address().port;
const picture=process.argv.includes('--picture');
const browser=await pw[engine].launch(picture&&engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
const shots=process.env.SHOTS,errors=[];
if(shots)await mkdir(shots,{recursive:true});
const url=origin+'/exile/?debug=1&fixture=1&atlas=1&touch=1&labRunSource=agent';
const button=(page,kind,value)=>page.locator('button[data-do="'+kind+'"]'+(value?'[data-value="'+value+'"]':'')+':visible').first();
const tap=(page,kind,value)=>button(page,kind,value).tap();
const warning=page=>page.locator('#survivalWarning:visible');
const state=page=>page.evaluate(()=>({tick:__exile.w.tick,panel:__exile.panel,hunger:__exile.p.hunger,hp:__exile.p.health,bag:__exile.p.bag}));
const shot=(page,tag)=>shots&&page.screenshot({path:shots+'/'+engine+'-'+tag+'.png',animations:'allow'});
async function visit(reducedMotion='no-preference',width=360,height=660){
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion,serviceWorkers:'block'});
  page.setDefaultTimeout(14000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    if(!r.request().url().startsWith(origin+'/'))return r.abort();
    if(r.request().method()!=='GET')return r.abort();
    return r.continue();
  });
  return page;
}
async function begin(page,party=false){
  await page.goto(picture&&party?url.replace('atlas=1','renderer=three'):url);
  await page.waitForFunction(()=>document.querySelector('#loading').hidden);
  if(party){await tap(page,'title','party');await tap(page,'host');}
  else await tap(page,'new');
  await tap(page,'title','world');
  await tap(page,'difficulty','road');
  await page.fill('#seed','7');
  await tap(page,'begin');
  await page.waitForFunction(()=>__exile?.playing&&__exile.ready);
}
const rects=page=>page.evaluate(()=>{
  const r=id=>document.querySelector(id)?.getBoundingClientRect();
  const overlaps=(a,b)=>!!(a?.width&&b?.width&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top);
  const box=r('#survivalWarning'),edge=document.querySelector('#survivalEdge');
  return {box:box.toJSON(),animation:getComputedStyle(edge).animationName,edge:getComputedStyle(edge).pointerEvents,
    inFrame:box.x>=0&&box.y>=0&&box.right<=innerWidth&&box.bottom<=innerHeight,
    conflicts:['#quick','#status','#objective','#stick','#touchButtons','#actions .promptRow'].filter(sel=>overlaps(box,r(sel)))};
});
let timer;
try{
  const page=await visit();
  await begin(page);
  // An actual need crossing while travelling shows the same danger and one
  // serving. Merely opening a menu never spends a serving or advances solo time.
  await page.evaluate(()=>{Object.assign(__exile.p,{hunger:0,health:18,warmth:50});Object.assign(__exile.p.bag,{coin:800,bread:2});});
  await warning(page).waitFor();
  assert.match(await warning(page).innerText(),/Starving.*Critical health/s);
  assert.match(await warning(page).innerText(),/Losing health/);
  assert.equal(await warning(page).locator('button').innerText(),'Eat flatbread');
  // On return the slower field display may still have the old hint until
  // the next reading. Both warnings must never occupy the touch area.
  assert.equal(await page.evaluate(()=>{
    const popup=document.getElementById('popup'),held=Array.from(popup.childNodes);
    popup.textContent='Hungry · Tap Eat';
    try{return popup.getClientRects().length;}
    finally{popup.replaceChildren(...held);}
  }),0);
  let layout=await rects(page);
  assert(layout.inFrame);assert.deepEqual(layout.conflicts,[]);assert.equal(layout.edge,'none');
  assert.equal(layout.animation,'survivalRim');
  await page.waitForFunction(()=>Number(document.querySelector('#status .health').getAttribute('aria-valuenow'))<40);
  await shot(page,'portrait-field');
  await page.setViewportSize({width:660,height:360});
  layout=await rects(page);assert(layout.inFrame);assert.deepEqual(layout.conflicts,[]);
  await shot(page,'landscape-field');
  await page.evaluate(()=>{document.documentElement.style.setProperty('--text','1.18');__exile.p.warmth=3;});
  for(const [width,height] of [[320,568],[568,320]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(100);
    layout=await rects(page);await shot(page,'small-'+width+'x'+height);
    assert(layout.inFrame);assert.deepEqual(layout.conflicts,[],JSON.stringify(layout));
  }
  await page.evaluate(()=>{document.documentElement.style.setProperty('--text','1');__exile.p.warmth=50;});
  await page.setViewportSize({width:360,height:660});
  await tap(page,'use');
  assert.equal((await state(page)).panel,'talk');
  await warning(page).waitFor();
  assert.match(await warning(page).innerText(),/Health loss on resume/);
  assert.equal(await warning(page).evaluate(e=>e.closest('#panel')?.dataset.page),'talk');
  const paused=await state(page);
  await page.waitForTimeout(1150);
  assert.deepEqual(await state(page),paused);
  const speech=await page.locator('#panel .speech').innerText();
  await shot(page,'portrait-talk');
  await warning(page).locator('button').tap();
  await page.waitForFunction(()=>__exile.p.bag.bread===1);
  assert.equal((await state(page)).panel,'talk');
  assert.equal(await page.locator('#panel .speech').innerText(),speech);
  assert((await state(page)).hunger>=39.8&&(await state(page)).hunger<=40,'one flatbread less the ordinary half-second exposure');
  assert.equal((await state(page)).tick,paused.tick+10,'only the accepted serving takes time');
  const fed=await state(page);
  await page.waitForTimeout(800);
  assert.deepEqual(await state(page),fed,'reading pauses again after the serving');
  await tap(page,'close');
  await page.waitForFunction(()=>__exile.p.until<=__exile.w.tick);
  await page.evaluate(()=>{Object.assign(__exile.p,{health:19,hunger:70,warmth:70});Object.assign(__exile.p.bag,{salve:1});});
  await tap(page,'panel','market');
  await warning(page).waitFor();
  assert.equal(await warning(page).locator('button').innerText(),'Use medicine');
  await shot(page,'portrait-market');
  // The market markup is replaced after a serving. A player can press
  // Tab before the following frame. Inspect that first DOM commit.
  await page.evaluate(()=>{
    const panel=document.querySelector('#panel');
    const watch=new MutationObserver(()=>{
      if(panel.querySelector('#survivalWarning'))return;
      window.focusAfterServing=panel.contains(document.activeElement);
      watch.disconnect();
    });
    watch.observe(panel,{childList:true,subtree:true});
  });
  await warning(page).locator('button').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>__exile.p.bag.salve===0);
  assert.equal((await state(page)).panel,'market');
  assert((await state(page)).hp>=63);
  await page.locator('#survivalWarning').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>window.focusAfterServing),true,'focus stays in the market on the frame that removes the warning');
  assert(await page.evaluate(()=>document.activeElement.closest('#panel')!==null));
  await tap(page,'close');
  const person=await page.evaluate(async()=>{
    const {w,p}=__exile,{carrierSpot}=await import('./frontier/wayfarers.js');
    const c=w.carriers.find(q=>q.trip);
    w.tick=w.dayTime=c.trip.depart+80;
    const q=carrierSpot(w,c);
    Object.assign(p,{x:q.x-2*Math.sin(q.yaw),z:q.z+2*Math.cos(q.yaw),hunger:50,health:100,warmth:90,hitAt:w.tick-400,until:w.tick});
    w.enemies=[];
    return c.trade;
  });
  await page.waitForFunction(id=>__exile.choices.some(c=>c.kind==='workshop'&&c.id===id),person);
  const label=await page.evaluate(id=>__exile.choices.find(c=>c.kind==='workshop'&&c.id===id).label,person);
  for(let i=0;i<10&&(await button(page,'use').innerText()).trim()!==label;i++)await tap(page,'cycle');
  assert.equal((await button(page,'use').innerText()).trim(),label);
  await tap(page,'use');
  const walking=button(page,'walkAlong');
  await walking.waitFor();
  const at=await state(page);
  await page.evaluate(()=>{__exile.p.hunger=30;});
  await warning(page).waitFor();
  assert.match(await warning(page).innerText(),/Hungry/);
  const opted=await walking.evaluate(b=>{
    b.click();
    return b.getAttribute('aria-pressed')==='true'&&document.querySelector('#panel #survivalWarning:not([hidden])')!==null;
  });
  assert(opted,'the ordinary Walk along control works with a visible low-food cue');
  assert.equal((await state(page)).panel,'talk');
  assert.equal((await state(page)).bag.grain,at.bag.grain);
  assert.equal(await warning(page).evaluate(e=>e.closest('#panel')?.dataset.page),'talk');
  await shot(page,'portrait-walking');
  await page.close();

  // A cold traveller has exactly one batch in their pack. Inspecting
  // the recipe from a stall must leave the balance, goods and clock alone.
  const cold=await visit('reduce',320,568);
  await begin(cold);
  await cold.evaluate(()=>{
    Object.assign(__exile.p,{hunger:39,health:99,warmth:15});
    Object.assign(__exile.p.bag,{grain:1,herb:1,fish:1,meal:0,coin:27});
  });
  await cold.locator('#quick [data-value=market]').tap();
  await cold.locator('#panel[data-page=market] .stall').waitFor();
  const pot=warning(cold).locator('[data-do=recipeLink]');
  await pot.waitFor();
  const supper=await state(cold);
  assert.match(await cold.locator('.myPurse').innerText(),/27\s+crowns/);
  await shot(cold,'market-cold');
  await pot.tap();
  const dish=cold.locator('.recipeGrid [data-project=meal]');
  await dish.waitFor();
  assert.match(await warning(cold).innerText(),/Warmth \+50 per bowl/);
  assert.equal(await dish.locator('.materialCost tbody tr').count(),3);
  assert.equal(await pot.count(),0);
  await shot(cold,'market-recipe');
  await tap(cold,'backPanel');
  await pot.waitFor();
  assert.deepEqual(await state(cold),supper);
  await tap(cold,'close');
  await pot.tap();
  await dish.waitFor();
  assert.equal((await state(cold)).bag.coin,27);
  await dish.locator('[data-do=act]').tap();
  await cold.waitForFunction(()=>__exile.p.bag.meal===2);
  const cooked=(await state(cold)).bag;
  assert.deepEqual([cooked.grain,cooked.herb,cooked.fish,cooked.coin],[0,0,0,27]);
  await cold.close();

  // The warning affects both pane heights. Check the final viewport
  // after changing supply views and picking the last food stack twice.
  const supplies=await visit('reduce',568,320);
  await begin(supplies);
  await supplies.evaluate(()=>{
    document.documentElement.style.setProperty('--text','1.18');
    Object.assign(__exile.p,{hunger:21,warmth:32,health:42,purchases:{grain:{units:4,crowns:59}}});
    Object.assign(__exile.p.bag,{grain:12,meal:12});
  });
  await warning(supplies).waitFor();
  await supplies.locator('#quick [data-value=pack]').tap();
  const stock=supplies.locator('#panel .supplies');
  await stock.waitFor();
  const packed=await state(supplies);
  async function visibleStack(key){
    await supplies.locator('#panel #survivalWarning:visible').waitFor();
    const item=stock.locator('[aria-pressed=true]');
    assert.equal(await item.getAttribute('data-value'),key);
    const clipped=await supplies.locator('.supplies [aria-pressed=true],.packItem .line :is(button,select)').evaluateAll(nodes=>nodes.filter(n=>{
      const r=n.getBoundingClientRect(),view=n.closest('[data-pane]').getBoundingClientRect();
      return r.top<view.top-1||r.bottom>view.bottom+1||r.height<44||r.width<44;
    }).map(n=>n.innerText));
    assert.deepEqual(clipped,[],key);
  }
  await stock.locator('[data-value=grain]').tap();
  await supplies.locator('#portion-grain').selectOption('3');
  await supplies.locator('#panel [data-value="packView|paid"]').tap();
  await visibleStack('grain');
  await shot(supplies,'landscape-supplies');
  await supplies.locator('#packFilter').selectOption('food');
  await visibleStack('meal');
  await stock.locator('[data-value=meal]').tap();
  await visibleStack('meal');
  assert.deepEqual(await state(supplies),packed);
  await supplies.close();

  // A party receives genuine projected states and acknowledgements.
  // Stage a low-food player while their live trade draft is open.
  const party=await visit('reduce',660,360);
  const w=createWorld({seed:9,difficulty:'road'}),p=addPlayer(w,'p1');
  addPlayer(w,'p2');w.enemies=[];
  const stream=downlink(p.id),sent=[];
  let socket;
  const send=msg=>socket?.send(JSON.stringify(msg));
  await party.route(origin+'/exile-api/new',r=>r.fulfill({json:{id:p.id,code:'2222222222',selector:'local-survival-warning',revision:wireVersion}}));
  await party.routeWebSocket('**/exile-api/play',ws=>{
    socket=ws;
    const world=stream.state(w,true);
    send({...world,type:'world',id:p.id,seq:0,revision:wireVersion});
    ws.onMessage(data=>{
      const msg=JSON.parse(data);
      if(msg.type==='pulse')send({type:'pong'});
      if(msg.type==='act'){
        sent.push(msg.action);
        const result=command(w,p.id,msg.action);
        send({type:'ack',seq:msg.seq,result});send(stream.state(w));
      }
    });
    timer=setInterval(()=>{tick(w,{});tick(w,{});send(stream.state(w));},100);
    ws.onClose(()=>{clearInterval(timer);socket=null;});
  });
  await begin(party,true);
  await party.locator('#panel[data-page=party]:visible').waitFor();
  await tap(party,'panel','market');
  await tap(party,'panel','offers');
  const draft=party.locator('#giveCount');
  await draft.waitFor();
  await draft.fill('4');
  await draft.focus();
  const prior=await state(party);
  Object.assign(p,{hunger:0,health:19,warmth:90});Object.assign(p.bag,{coin:800,bread:2});
  await warning(party).waitFor();
  assert.match(await warning(party).innerText(),/Losing health/);
  assert.equal(await warning(party).evaluate(e=>e.closest('#panel')?.dataset.page),'offers');
  assert.equal(await draft.inputValue(),'4');
  const edge=party.locator('#survivalEdge');
  assert.equal(await edge.evaluate(e=>getComputedStyle(e).animationName),'none');
  await shot(party,'landscape-party');
  await party.waitForFunction(t=>__exile.w.tick>=t+20,prior.tick);
  const before=await state(party);assert(before.hp<19);
  await warning(party).locator('button').tap();
  await party.waitForFunction(()=>__exile.p.bag.bread===1);
  assert.equal((await state(party)).panel,'offers');
  assert.equal(await draft.inputValue(),'4');
  assert.equal(sent.length,1);assert.equal(sent[0].key,'bread');assert.equal(sent[0].amount,1);
  // Native goods selection remains an independent modal. The warning stays
  // visible within it but a tap cannot alter the draft or make a purchase.
  p.hunger=0;p.health=10;p.until=w.tick;
  await party.locator('#giveItem').tap();
  await party.locator('.goodsDialog[open] #survivalWarning').waitFor();
  assert.equal(await party.locator('.goodsDialog[open] #survivalWarning button').isVisible(),false);
  await shot(party,'landscape-picker');
  await party.locator('.goodsDialog [aria-label=Cancel]').tap();
  assert.equal(await draft.inputValue(),'4');
  assert.equal(sent.length,1);
  if(picture){
    // A live host may need food while the phone's controls cover the HUD.
    // Enter healthy, then lose food while inspecting a particular setting.
    p.health=97;p.hunger=79;p.warmth=95;
    await party.waitForFunction(()=>__exile.p.health>90);
    await tap(party,'close');
    await tap(party,'panel','pause');
    await tap(party,'panel','options');
    await tap(party,'previewPicture');
    const preview=party.locator('dialog.pictureTry[open]');
    const menu=preview.locator('select');
    await menu.selectOption('quality');
    assert.equal(await preview.locator('#survivalWarning:visible').count(),0);
    const moment=(await state(party)).tick;
    p.hunger=0;p.health=18;p.until=w.tick;
    await party.waitForFunction(t=>__exile.w.tick>=t+24&&__exile.p.hunger===0,moment);
    const danger=preview.locator('#survivalWarning:visible');
    assert.equal(await danger.count(),1,'warning in active picture preview');
    assert.match(await danger.innerText(),/Losing health/);
    assert.equal(await danger.locator('button').isVisible(),false);
    for(const [width,height] of [[320,568],[568,320]]){
      await party.setViewportSize({width,height});
      await party.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      assert.equal(await menu.inputValue(),'quality');
      assert((await rects(party)).inFrame);
      const current=await preview.evaluate(el=>({
        time:el.querySelector('time').textContent,minutes:document.querySelector('#panel [data-clock]').textContent,
        hp:+el.querySelector('[data-vital=health]').textContent,health:Math.ceil(__exile.p.health),
        food:el.querySelector('[data-vital=hunger]').textContent,
        exit:el.querySelector('header button').getBoundingClientRect().bottom<=innerHeight,
        fits:el.scrollWidth<=el.clientWidth+1
      }));
      assert.equal(current.time,current.minutes);
      assert.equal(current.hp,current.health);
      assert.equal(current.food,'0');
      assert(current.fits&&current.exit);
      await shot(party,'preview-'+width);
    }
    await preview.locator('header button').tap();
    await party.locator('#panel #survivalWarning button:visible').tap();
    await party.waitForFunction(()=>!__exile.p.bag.bread);
    assert.equal((await state(party)).panel,'options');
    assert.equal(sent.length,2);
    assert.equal(sent[1].key,'bread');
    assert.equal(sent[1].amount,1);
  }
  await party.close();
  assert.deepEqual(errors,[]);
  console.log('PASS '+engine+' · danger, field controls, paused and walking talk, care without closing market, live party draft, reduced motion, native picker'+(picture?', live picture preview':''));
}finally{
  clearInterval(timer);
  await browser.close();
  await new Promise(done=>server.close(done));
}
