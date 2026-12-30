// A loopback fixture can position the traveller. Every selection and
// activation goes through the game's normal touch or keyboard handlers.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='webkit',address='http://127.0.0.1:4692']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch();
async function startGame(touch,width,height){
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,
    isMobile:touch&&engine!=='firefox',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(8000);
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
  await page.goto(origin+'/exile/?debug=1&fixture=1&atlas=1&labRunSource=agent'+(touch?'&touch=1':''));
  const control=id=>page.locator('[data-do="'+id+'"]:visible').first();
  const press=b=>touch?b.tap():b.click();
  await press(control('new'));
  await press(page.locator('[data-do=title][data-value=world]'));
  await page.fill('#seed','7');
  await press(control('begin'));
  await control('use').filter({hasText:'Talk to Mara'}).waitFor();
  return {page,errors,control};
}
// Native Chromium touch input. Dispatching JS pointer events alone cannot
// reproduce a browser dropping the click while a second finger is down.
async function twoThumbs(){
  const {page,errors,control}=await startGame(true,320,568);
  const cd=await page.context().newCDPSession(page);
  const send=(type,...touchPoints)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints});
  const point=async(button,id=1)=>{
    const {x,y,width,height}=await button.boundingBox();
    return {id,x:x+width/2,y:y+height/2};
  };
  const stick=await point(page.locator('#stick'),0),view=await point(control('camera'));
  const action=id=>page.locator('#touchButtons [data-value="'+id+'"]');
  const use=control('use'),camera=()=>page.locator('#scene').getAttribute('aria-label');
  const tap=async(button,pad=stick)=>{
    const b=await point(button);
    await send('touchStart',pad,b);await send('touchEnd',b);
  };
  await page.evaluate(()=>{
    window.tapped=[];
    document.addEventListener('click',e=>tapped.push(e.target.closest('button')?.dataset.do),true);
  });
  const taps=()=>page.evaluate(()=>tapped.splice(0));
  // Single tap, left thumb first and right thumb first all advance one step.
  await page.touchscreen.tap(view.x,view.y);
  assert.match(await camera(),/Survey/);
  await send('touchStart',stick);
  await tap(control('camera'));
  assert.match(await camera(),/Close/,'View did not advance once with the stick held');
  await tap(control('cycle'));assert.match(await use.innerText(),/Open household chest/);
  await tap(control('previous'));assert.match(await use.innerText(),/Talk to Mara/);
  assert.equal(await page.evaluate(()=>__exile.panel),null);
  await send('touchEnd');
  await send('touchStart',view);await send('touchStart',view,stick);
  // The horse going out of range rebuilds the bar while View is down.
  await page.evaluate(()=>{const {p}=__exile;p.horse.x=p.x-22;});
  await action('whistle').waitFor();
  await send('touchEnd',view);
  assert.match(await camera(),/Travel/);
  await tap(action('whistle'));
  assert.equal(await page.evaluate(()=>__exile.w.events.filter(e=>e.kind==='whistle').length),1);
  assert.deepEqual(await taps(),['camera','camera','cycle','previous','camera','fire']);
  // An invisible desktop hint used to replace Talk with every metre
  // the horse covered, dropping a valid press on the same speaker.
  const mara=await point(use);
  await send('touchStart',stick,mara);
  await page.waitForFunction(x=>__exile.p.horse.x>x+1.2,await page.evaluate(()=>__exile.p.horse.x));
  await send('touchEnd',mara);await send('touchEnd');
  assert.equal(await page.evaluate(()=>__exile.panel),'talk');
  assert.deepEqual(await taps(),['use']);
  await page.keyboard.press('Escape');
  await send('touchStart',stick);
  // The same place now says Mount. Releasing an earlier press must not mount.
  const call=await point(action('whistle'));
  await send('touchStart',stick,call);
  await page.evaluate(()=>{const {p}=__exile;Object.assign(p.horse,{x:p.x-2,z:p.z});});
  await action('mount').waitFor();
  await send('touchEnd',call);
  assert.ok(!await page.evaluate(()=>__exile.p.mounted));
  const forward={...stick,y:stick.y-26};
  await send('touchMove',forward);
  await page.evaluate(()=>__exile.control.align(2));
  await tap(action('orient'),forward);
  assert.ok(Math.abs(await page.evaluate(()=>__exile.control.yaw)-2)>.3);
  assert.deepEqual(await taps(),['fire']);
  await send('touchEnd');
  // Crossing from an arrow to Use, returning after a drag and cancelling
  // the gesture must all leave the action and camera alone.
  const arrow=await point(control('cycle')),centre=await point(use);
  await send('touchStart',stick);await send('touchStart',stick,arrow);
  await send('touchMove',stick,centre);await send('touchEnd',centre);
  await send('touchStart',stick,view);await send('touchMove',stick,arrow);
  await send('touchMove',stick,view);await send('touchEnd',view);
  await send('touchStart',stick,view);await send('touchCancel');
  await send('touchStart',view);await send('touchCancel');
  assert.deepEqual(await taps(),[]);
  assert.match(await camera(),/Travel/);
  assert.equal(await page.evaluate(()=>__exile.panel),null);
  // Keep talking to the same moving workshop keeper. A different speaker
  // appearing at the same coordinates cannot inherit the press.
  await page.evaluate(async()=>{
    const {w,p}=__exile;
    const {carrierSpot}=await import('/exile/frontier/wayfarers.js');
    const trader=w.carriers.find(c=>c.trade==='joiner');
    w.tick=trader.trip.depart+20;
    window.traderAt=()=>carrierSpot(w,trader);
    const {x,z}=traderAt();Object.assign(p,{x,z});
  });
  await page.waitForFunction(()=>__exile.choices.some(a=>a.kind==='workshop'&&a.id==='joiner'));
  await send('touchStart',stick);
  for(let i=0;i<6&&!/Talk to Tamsin/.test(await use.innerText());i++)await tap(control('cycle'));
  assert.match(await use.innerText(),/Talk to Tamsin/);
  const talk=await point(use),before=await page.evaluate(()=>traderAt().meters);
  await send('touchStart',stick,talk);
  await page.waitForFunction(a=>traderAt().meters>a+.2,before);
  await send('touchEnd',talk);await send('touchEnd');
  await page.locator('#panel[data-page=talk]').waitFor();
  assert.match(await page.locator('#panel').innerText(),/TAMSIN · JOINER[\s\S]*Walking to Bell Ferry/);
  assert.equal((await taps()).filter(t=>t==='use').length,1);
  await page.keyboard.press('Escape');
  await use.filter({hasText:'Talk to Tamsin'}).waitFor();
  await send('touchStart',stick);await send('touchStart',stick,await point(use));
  await page.evaluate(async()=>{
    const {PLACES}=await import('/exile/frontier/valley.js');
    const {x,z}=PLACES.fort;Object.assign(__exile.p,{x,z});
  });
  await use.filter({hasText:'Talk to Safiye'}).waitFor();
  await send('touchEnd');
  assert.deepEqual(await taps(),[]);
  assert.equal(await page.evaluate(()=>__exile.panel),null);
  assert.deepEqual(errors,[]);
  await page.close();
}
// Looking up a delivery recipe must leave the offer and pack untouched.
async function deliveryRecipe(){
  const {page,errors,control}=await startGame(true,360,660);
  await page.evaluate(async()=>{
    const {residentSpot}=await import('/exile/frontier/economy.js');
    const {x,z}=residentSpot(__exile.w,'oda');
    Object.assign(__exile.p,{x,z});
  });
  await control('use').filter({hasText:'Talk to Oda'}).tap();
  await page.locator('#panel [data-do=topic][data-value=assistance]').tap();
  const state=()=>page.evaluate(()=>{const {bag,pact,orders}=__exile.p;return {bag,pact,orders};});
  const before=await state(),link=control('recipeLink');
  assert.deepEqual(await link.locator('use').evaluateAll(a=>a.map(u=>u.getAttribute('href'))),['#item-herb','#item-salve']);
  await link.tap();
  const card=page.locator('#panel[data-page=craft] .recipeGrid>[data-project]').first();
  assert.equal(await card.getAttribute('data-project'),'salve');
  assert.match(await card.locator('.materialCost tbody th').innerText(),/Yarrow/);
  assert.deepEqual(await card.locator('.materialCost .short td').allInnerTexts(),['1','2']);
  assert(await card.locator('[data-do=act]').isDisabled());
  await card.locator('[data-do=jobReturn]').tap();
  await page.locator('#panel[data-page=talk] [data-value=assistance][aria-pressed=true]').waitFor();
  assert(await link.isVisible());
  assert.deepEqual(await state(),before);
  // Other hands can deliver medicine between the visible offer and the tap.
  // The stale review must leave today's opportunity open.
  const review=page.getByRole('button',{name:/Review job/});
  const old=await review.getAttribute('data-value');
  await page.evaluate(()=>{
    const m=__exile.w.market.hill;
    m.salve=m.salve<4?4:3;
  });
  await review.tap();
  await page.locator('#alert').filter({hasText:'The offer changed'}).waitFor();
  assert.deepEqual(await state(),before);
  assert.notEqual(await review.getAttribute('data-value'),old);
  await page.waitForTimeout(380); // A deliberate new tap after the stale tap guard.
  await review.tap();
  await page.waitForFunction(()=>__exile.p.pact?.npc==='oda');
  assert.equal((await state()).pact.held,0);
  await page.getByRole('button',{name:'Pass',exact:true}).tap();
  // Giving one yarrow earns an offer, never an automatic transfer.
  // On the gold button both the terms and the value need the dark ink.
  await page.locator('#panel [data-do=close]').first().tap();
  await page.evaluate(async()=>{
    const {residentSpot}=await import('/exile/frontier/economy.js');
    const {x,z}=residentSpot(__exile.w,'nell');
    Object.assign(__exile.p,{x,z});
  });
  await page.setViewportSize({width:320,height:568});
  await page.evaluate(()=>document.documentElement.style.setProperty('--text','1.18'));
  await control('use').filter({hasText:'Talk to Nell'}).tap();
  const work=page.locator('#panel [data-do=topic][data-value=assistance]');
  await work.tap();
  const gifts=page.locator('#panel .giftActions');
  await gifts.getByRole('button',{name:/Give 1 yarrow/}).tap();
  const receipt=page.locator('#panel .giftOffer');
  await receipt.waitFor();
  assert.match(await receipt.innerText(),/Gift offer.*2 barley.*You have 3.*Stall asks 6.*crowns/is);
  assert.equal((await state()).bag.herb,before.bag.herb-1);
  assert.equal((await state()).bag.grain,before.bag.grain);
  const showGift=page.getByRole('button',{name:'Review gift',exact:true});
  const {x,y,width,height}=await showGift.boundingBox();
  await showGift.tap();
  await gifts.waitFor();
  assert.equal((await state()).bag.grain,before.bag.grain);
  // Take replaces Review under the same finger. A second tap there
  // must do nothing. Choosing a different spot on Take still works.
  await page.touchscreen.tap(Math.round(x+width/2),Math.round(y+height/2));
  const take=gifts.locator('button.mainBtn');
  assert(await take.and(page.getByRole('button',{name:'Take 2 barley Gift · no debt Stall asks 6 crowns',exact:true})).isVisible());
  assert(await take.evaluate(b=>Array.from(b.querySelectorAll('small')).every(
    line=>getComputedStyle(line).color===getComputedStyle(b).color)));
  assert.equal((await state()).bag.grain,before.bag.grain);
  await take.tap({position:{x:18,y:22}});
  await page.waitForFunction(count=>__exile.p.bag.grain===count,before.bag.grain+2);
  assert.deepEqual(errors,[]);
  await page.close();
}
async function stationary(touch){
  const {page,errors}=await startGame(touch,1024,768);
  const use=page.locator('.promptRow [data-do=use]');
  if(!touch){
    // On short screens a camera notice used to obscure the traveller.
    await page.setViewportSize({width:568,height:320});
    await page.evaluate(()=>document.documentElement.style.setProperty('--text','1.18'));
    await page.keyboard.press('c');
    await page.locator('#alert').filter({hasText:'Survey'}).waitFor();
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const gaps=await page.evaluate(()=>{
      const alert=document.querySelector('#alert').getBoundingClientRect();
      const row=document.querySelector('.promptRow').getBoundingClientRect();
      return [alert.top-__exile.view.playerBox().bottom,row.top-alert.bottom];
    });
    assert.ok(gaps.every(px=>px>=0),'Notice should sit between traveller and actions, gaps '+gaps);
    await page.keyboard.press('c');await page.keyboard.press('c');
  }
  const start=await page.evaluate(()=>{
    const {p}=__exile;
    window.misses=[];
    document.addEventListener('pointerdown',e=>{
      if(e.isTrusted&&e.target.closest('#scene,#touchArea,[data-do=use]'))misses.push(e.target.outerHTML.slice(0,80));
    },true);
    return {x:p.x,z:p.z,bag:p.bag};
  });
  const arrows=()=>page.locator('.promptRow .cycle').evaluateAll(buttons=>buttons.map(b=>{
    const rect=e=>{const {x,y,width,height}=e.getBoundingClientRect();return {x,y,width,height};};
    return {button:rect(b),glyph:rect(b.querySelector('svg'))};
  }));
  const hit=({x,y,width,height})=>touch?page.touchscreen.tap(x+width/2,y+height/2):page.mouse.click(x+width/2,y+height/2);
  const layouts=touch?[[360,660],[568,320],[740,360],[844,390]]:[[899,580],[1280,800]];
  for(const [width,height] of layouts){
    const at=engine+' '+width+' × '+height;
    await page.setViewportSize({width,height});
    await page.evaluate(({x,z})=>{
      const {p}=__exile;
      Object.assign(p,{x,z,hunger:90,warmth:90,health:100,downUntil:0,until:0});
      document.documentElement.style.setProperty('--text','1');
    },start);
    await use.filter({hasText:'Talk to Mara'}).waitFor();
    const original=await arrows();
    assert.equal(original.length,2,at);
    const labels=await page.evaluate(()=>__exile.choices.map(a=>a.label));
    assert.ok(labels.length>2);
    // No re-measuring targets between presses. Exercise both the glyph
    // and the whole button as labels, text size and guidance change.
    for(const i of [1,0]){
      if(!i){
        await page.evaluate(()=>{
          document.documentElement.style.setProperty('--text','1.18');
          Object.assign(__exile.p,{hunger:17,warmth:5});
        });
        await page.locator('#survivalWarning').filter({hasText:'Hungry'}).waitFor();
      }
      const zoom=await page.evaluate(()=>__exile.control.zoom);
      if(touch){
        // Playwright has no multi-finger gesture API. Only the pinch is
        // synthetic. Keep every arrow tap on the native input path.
        await page.evaluate(out=>{
          const scene=document.querySelector('#scene');
          const finger=(event,id,x)=>scene.dispatchEvent(new PointerEvent(event,{
            bubbles:true,pointerType:'touch',pointerId:id,clientX:x,clientY:innerHeight/2
          }));
          finger('pointerdown',70,100);finger('pointerdown',71,220);
          finger('pointermove',71,out?130:350);
          finger('pointerup',70,100);finger('pointerup',71,out?130:350);
        },i);
      }else{
        await page.mouse.move(width*.53,height*.46);
        await page.mouse.wheel(0,i?2400:-2400);
      }
      await page.waitForFunction(z=>__exile.control.zoom!==z,zoom);
      const target=i?original[i].button:original[i].glyph;
      for(let n=1;n<=labels.length;n++){
        await hit(target);
        const text=(await use.innerText()).replace(/\s+/g,' ').replace(/^E /,'');
        assert.equal(text,labels[(labels.length+(i?n:-n))%labels.length],at);
        assert.deepEqual(await arrows(),original,at);
      }
    }
    await page.evaluate(async()=>{
      const {PLACES}=await import('/exile/frontier/valley.js');
      const {x,z}=PLACES.fort;Object.assign(__exile.p,{x,z});
    });
    await use.filter({hasText:'Talk to Safiye'}).waitFor();
    assert.deepEqual(await arrows(),original,at+' two choices');
    await hit(original[1].button);
    await use.filter({hasText:'Trade at Toll Fort'}).waitFor();
    if(!touch)await page.mouse.down();
    await page.evaluate(()=>__exile.p.until=__exile.w.tick+500);
    await use.waitFor({state:'detached'});
    if(!touch)await page.mouse.up();
    for(let n=0;n<5;n++){
      if(width===568&&n)await page.waitForTimeout(185);
      await hit(original[1].button);
    }
    if(width===568){
      // After a pause, a genuinely empty row gives the scene back.
      await page.waitForFunction(({x,y,width,height})=>
        document.elementFromPoint(x+width/2,y+height/2)?.id==='scene',original[1].button);
    }
    // At 568 × 320, the old Next centre (336,286) used to return a
    // fallen player to camp. The single action must keep its own column.
    await page.evaluate(()=>Object.assign(__exile.p,{until:0,health:0,downUntil:__exile.w.tick+900}));
    await use.filter({hasText:'Return to camp'}).waitFor();
    assert.deepEqual(await arrows(),[]);
    for(const {button} of original)for(let n=0;n<3;n++)await hit(button);
    const result=await page.evaluate(()=>({misses,health:__exile.p.health,panel:__exile.panel,bag:__exile.p.bag}));
    assert.deepEqual(result,{misses:[],health:0,panel:null,bag:start.bag},at);
  }
  assert.deepEqual(errors,[]);
  await page.close();
}
try{
  const {page,errors,control}=await startGame(true,740,360);
  const key=k=>page.keyboard.press(k);
  const selected=text=>control('use').filter({hasText:text}).waitFor();
  const previous=control('previous'),next=control('cycle');
  const preview=()=>page.locator('.cycle .preview:visible').allTextContents();
  const focused=()=>page.evaluate(()=>document.activeElement.dataset.do);
  const resize=async(width,height,scale='1')=>{
    await page.setViewportSize({width,height});
    await page.evaluate(s=>document.documentElement.style.setProperty('--text',s),scale);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  };
  async function place(site){
    await page.evaluate(async site=>{
      const {PLACES,BARLEY_FIELD}=await import('/exile/frontier/valley.js');
      const {w,p}=__exile;
      if(site==='field')w.built.field=1;
      const {x,z}=site==='field'?BARLEY_FIELD:PLACES[site];
      Object.assign(p,{x,z});
    },site);
  }
  const bag=()=>page.evaluate(()=>__exile.p.bag);
  const bounds=()=>Promise.all([previous.boundingBox(),next.boundingBox()]);
  const start=await bounds();
  assert.deepEqual(await preview(),[]);
  assert.match(await previous.getAttribute('aria-label'),/Previous action.*Trade at Greywood Camp/);
  assert.match(await next.getAttribute('aria-label'),/Next action.*Open household chest/);
  const tap=b=>page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  await tap(start[0]);await selected('Trade at Greywood Camp');
  assert.deepEqual(await bounds(),start);
  await tap(start[1]);await selected('Talk to Mara');
  await next.focus();await key('Enter');await selected('Open household chest');
  assert.equal(await focused(),'cycle');
  await key('Enter');await selected('Mount horse');
  await key('Shift+q');await selected('Open household chest');
  await key('Shift+q');await selected('Talk to Mara');
  await key('m');await page.locator('#panel[data-page=map]').waitFor();
  const nearby=page.locator('#panel [data-do=faceNearby]');
  assert(await nearby.count()>1);
  await key('Shift+q');
  assert(await nearby.last().evaluate(el=>document.activeElement===el));
  await key('q');
  assert(await nearby.first().evaluate(el=>document.activeElement===el));
  const picker=page.locator('.nearbyDialog');
  assert(await picker.isVisible());
  await key('ArrowRight');
  assert(await nearby.nth(1).evaluate(el=>document.activeElement===el));
  await key('Home');
  const rows=await nearby.evaluateAll(list=>list.map(b=>b.getBoundingClientRect().top));
  const below=rows.findIndex(top=>top>rows[0]);
  if(below>=0){
    await key('ArrowDown');
    assert(await nearby.nth(below).evaluate(el=>document.activeElement===el));
  }
  await key('Escape');
  assert(!await picker.isVisible());
  assert(await page.locator('.nearbyOpen').evaluate(el=>document.activeElement===el));
  await key('Escape');

  await resize(1024,768);
  await place('hollow');await selected('Inspect the cache');
  assert.equal(await page.locator('.cycle').count(),0);
  await key('Shift+q');await selected('Inspect the cache');
  await place('fort');await selected('Talk to Safiye');
  assert.deepEqual(await preview(),['Trade at Toll Fort']);
  await previous.focus();await key('Enter');await selected('Trade at Toll Fort');
  assert.equal(await focused(),'previous');
  await key('q');await selected('Talk to Safiye');

  await place('field');await selected('Inspect barley field');
  assert.deepEqual(await preview(),['Trade at Greywood Camp','Sow 1 barley']);
  const before=await bag();
  for(const [width,height] of [[320,568],[568,320],[740,360],[844,390],[1024,768]]){
    await resize(width,height,'1.18');
    const pos=await bounds();
    await tap(pos[1]);await selected('Sow 1 barley');
    assert.deepEqual(await bounds(),pos);
    const issues=await page.evaluate(()=>{
      const errors=[];
      for(const b of document.querySelectorAll('.promptRow button')){
        const r=b.getBoundingClientRect();
        if(r.width<44||r.height<44||b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1||
          !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))errors.push(b.outerHTML);
        for(const other of document.querySelectorAll('#stick,#touchButtons,#objective,#popup,#survivalWarning')){
          const q=other.getBoundingClientRect();
          if(q.width&&q.height&&q.left<r.right&&q.right>r.left&&q.top<r.bottom&&q.bottom>r.top)errors.push(other.id);
        }
      }
      return errors;
    });
    assert.deepEqual(issues,[],width+' × '+height);
    await tap(pos[0]);await selected('Inspect barley field');
  }
  assert.deepEqual(await bag(),before);
  await key('q');await selected('Sow 1 barley');
  await key('e');
  await page.waitForFunction(grain=>__exile.p.bag.grain===grain-1,before.grain);
  assert.deepEqual(errors,[]);
  await page.close();
  if(engine==='chromium')await twoThumbs();
  await deliveryRecipe();
  await stationary(true);
  await stationary(false);
  console.log(engine+' · fixed arrows, repeated taps and clicks, disappearing actions, Nearby and explicit sowing passed');
}finally{await browser.close();}
