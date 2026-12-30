// A new player can buy a missing herb at camp and ride to Oda. Exercise
// both the hill commission and paid work without changing game state in JS.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='chromium',address='http://127.0.0.1:4563',renderer='map',device='keyboard',path='talk']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
assert(['unity','three','map'].includes(renderer));
assert(['touch','keyboard'].includes(device));
const touch=device==='touch',seed=3170027960;
assert(['talk','stall'].includes(path));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  const page=await browser.newPage({viewport:touch?{width:360,height:660}:{width:1440,height:808},
    isMobile:touch&&engine!=='firefox',hasTouch:touch,deviceScaleFactor:1,serviceWorkers:'block'});
  const input=touch&&engine==='chromium'?await page.context().newCDPSession(page):null;
  const errors=[];
  page.setDefaultTimeout(45000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
    r.continue():r.fulfill({status:204}));
  const button=(id,value)=>page.locator('button[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')+':visible').first();
  const press=b=>touch?b.tap():b.click();
  const action=(key,id,value)=>touch?press(button(id,value)):page.keyboard.press(key);
  const reading=()=>page.evaluate(()=>{
    const {w,p,control,choices}=window.__exile;
    return {seed:w.seed,tick:w.tick,x:p.x,z:p.z,mounted:p.mounted,swimming:p.swimming,
      following:control.following,label:choices[0]?.label};
  });
  async function forward(until){
    if(!touch){
      await page.keyboard.down('w');
      try{await until();}finally{await page.keyboard.up('w');}
      return;
    }
    const box=await page.locator('#stick').boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2;
    if(input){
      const dispatch=(type,delta)=>input.send('Input.dispatchTouchEvent',
        {type,touchPoints:delta===null?[]:[{x,y:y+delta,id:1}]});
      await dispatch('touchStart',0);
      try{await dispatch('touchMove',-70);await until();}finally{await dispatch('touchEnd',null);}
    }else{
      await page.mouse.move(x,y);await page.mouse.down();
      try{await page.mouse.move(x,y-70,{steps:5});await until();}finally{await page.mouse.up();}
    }
  }
  await page.goto(origin+'/exile/?labRunSource=agent&debug=1&'+(renderer==='map'?'atlas=1':'renderer='+renderer));
  await page.waitForFunction(()=>document.getElementById('loading')?.hidden);
  if(renderer==='unity')await page.waitForFunction(()=>document.getElementById('alderCanvas')?.style.visibility==='visible');
  else assert.equal((await page.locator('#scene').getAttribute('aria-label')).includes('live map'),renderer==='map');
  await press(button('new'));await press(button('title','world'));
  await page.fill('#seed',String(seed));await press(button('begin'));
  await button('use').filter({hasText:'Mara'}).waitFor();
  const panel=page.locator('#panel');
  const named=text=>panel.locator('button').filter({hasText:text}).first();
  const shot=async tag=>{
    console.log(tag,await panel.innerText().then(s=>s.slice(-360).replace(/\n/g,' | ')));
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+engine+'-'+path+'-'+tag+'.png'});
  };
  const state=()=>page.evaluate(()=>{
    const {bag,pact,orders,stats}=__exile.p;
    return {bag,pact,orders,craft:stats.craft};
  });
  await press(page.locator('#quick [data-value=market]'));
  await press(panel.locator('.stall [data-value=herb]'));
  await press(named(/^Buy 1$/));
  await page.waitForFunction(()=>__exile.p.bag.herb===2);
  await press(button('close'));
  await page.waitForFunction(()=>!__exile.panel&&__exile.w.tick>=__exile.p.until);
  await action('g','fire','mount');
  await page.waitForFunction(()=>__exile.p.mounted);
  await press(page.locator('#quick [data-value=map]'));
  await page.locator('#destination').selectOption('hill');
  await press(button('pin','road-hill'));
  await page.waitForFunction(()=>__exile.control.following);
  await forward(()=>page.waitForFunction(()=>{
    const {p,control}=__exile;
    return p.swimming||!p.mounted||!control.following;
  }));
  const arrival=await reading();
  console.log(arrival,await page.evaluate(()=>__exile.choices.map(c=>c.label)));
  assert.ok(arrival.mounted&&!arrival.swimming);
  assert.match(await page.locator('#location').innerText(),/Lambing Hill/);
  const make=panel.locator('button[data-do=makeHere]');
  if(path==='talk'){
    await press(page.locator('#quick [data-value=map]'));
    await press(panel.locator('.nearbyOpen'));
    await press(button('faceNearby','person-oda'));
    await forward(()=>page.waitForFunction(()=>__exile.choices.some(c=>c.npc==='oda')));
    await page.waitForFunction(()=>__exile.p.speed===0);
    for(let i=0;i<8&&!/Talk to Oda/.test(await button('use').innerText());i++)await action('q','cycle');
    assert.match(await button('use').innerText(),/Talk to Oda/);
    await action('e','use');
    await press(button('topic','assistance'));
    await shot('gift');
    await press(named(/^Review job/));
    await named(/^Accept job/).waitFor();
    await shot('read');
    await press(named(/^Accept job/));
    await page.waitForFunction(()=>__exile.p.pact?.held);
  }else await press(page.locator('#quick [data-value=market]'));
  const deliver=named(path==='talk'?/^Hand over goods$/:/^(Have 1\/2|Deliver)$/);
  await make.waitFor();
  assert.equal(await make.count(),1);
  assert.equal(await deliver.isEnabled(),false);
  assert.deepEqual(await make.locator('use').evaluateAll(els=>els.map(el=>el.getAttribute('href'))),['#item-salve','#item-herb']);
  assert.match(await make.innerText(),/Make 1 medicine · Have 1\s+Uses 2 yarrow · Have 2/i);
  await make.scrollIntoViewIfNeeded();
  await shot('ready');
  const before=await state();
  const rect=await make.boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
  const tap=()=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
  await tap();
  await page.waitForFunction(()=>__exile.p.bag.salve===2);
  await tap();
  const until=await page.evaluate(()=>__exile.p.until);
  await page.locator('#panel').waitFor({state:'hidden'});
  await page.locator('.working').filter({hasText:'Working'}).waitFor();
  await deliver.waitFor();
  assert(await page.evaluate(n=>__exile.w.tick>=n,until));
  const after=await state();
  assert.deepEqual(after,{...before,craft:before.craft+1,bag:{...before.bag,herb:0,salve:2}});
  assert.equal(await make.count(),0);
  if(path==='stall')await panel.locator('.stall').waitFor(); // A second tap cannot enter the stall report.
  assert(await deliver.isEnabled());
  await shot('after');
  // A traveller can learn Trade from buying the herb on the way here.
  // The funded offer just before handover is the amount the stall owes.
  const due=path==='talk'?before.pact.held:Number((await panel.locator('.request strong').innerText()).match(/Earn\s+(\d+)/)?.[1]);
  if(path==='stall')assert.ok(due>=46&&due<=53,'two medicine at the base rate with the traveller discount');
  await press(deliver);
  await page.waitForFunction(()=>__exile.p.bag.salve===0);
  const paid=await state();
  assert.equal(paid.bag.coin,before.bag.coin+due);
  assert.equal(paid.pact,null);
  if(path==='stall'){
    await panel.locator('.orderDone').waitFor();
    assert.equal(await panel.locator('.request').count(),0);
    await page.locator('#alert').filter({hasText:'Order fulfilled · +'+due+' crowns'}).waitFor();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const overlap=await page.evaluate(()=>{
      const r=document.querySelector('#alert').getBoundingClientRect();
      const blocked=Array.from(document.querySelectorAll('#panel .folioNav button')).filter(btn=>{
        const b=btn.getBoundingClientRect();
        return r.top<b.bottom&&r.bottom>b.top&&r.left<b.right&&r.right>b.left;
      });
      return blocked.map(btn=>btn.textContent);
    });
    await shot('paid');assert.deepEqual(overlap,[],'receipt covered a menu button');
  }
  assert.deepEqual(errors,[]);
  console.log(engine,renderer,device,path,'separate make and deliver, exact count and payment passed');
} catch(e){
  const page=browser.contexts()[0]?.pages()[0];
  if(page)console.error((await page.locator('body').innerText()).slice(-620));
  throw e;
} finally{await browser.close();}
