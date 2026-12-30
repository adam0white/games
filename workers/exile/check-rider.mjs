// Local map regression. Start through the real menu. The fixture positions
// the traveller at the bell, never partway through the descent. The same
// controls, ticks, contact prompts and damage receipts run in all three browsers.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
import {BUILD} from '../../experiments/exile/frontier/signals.js';
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:engine!=='firefox',deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const button=(id,val)=>page.locator('button[data-do="'+id+'"]'+(val?'[data-value="'+val+'"]':'')).filter({visible:true}).first();
  const tap=(...args)=>button(...args).tap();
  const key=code=>page.keyboard.press(code);
  const has=(where,text)=>page.locator(where).filter({hasText:text}).first().waitFor();
  await page.goto(origin+'/exile/?debug=1&atlas=1&fixture=1&labRunSource=agent&lang=tr');
  await has('#privacy','Oyun laboratuvarı');
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  assert.equal(await page.locator('#privacy').getAttribute('lang'),'tr');
  const icons=await page.evaluate(async()=>{
    const {illustrate}=await import('./frontier/goods-art.js');
    const text=document.createElement('p');
    text.textContent='A crown on loan · The crown pays · Crown Arch · 1 crown · 3 crowns · Accept a crown the town can recall';
    const original=text.textContent;
    illustrate(text);
    return [text.textContent===original,...[...text.querySelectorAll('.itemLabel')].map(label=>label.textContent)];
  });
  assert.deepEqual(icons,[true,'crown','crowns']);
  await tap('title','options');
  await has('#startPanel','Exile '+BUILD+' · Live map');
  await tap('title','landing');
  await tap('new');await tap('title','world');await page.fill('#seed','7');
  await page.locator('#seed').press('m');
  assert.equal(await page.locator('#panel').isVisible(),false);
  assert.equal(await page.inputValue('#seed'),'7m');
  await page.fill('#seed','7');
  await tap('begin');await has('#hud [data-do=use]','Mara');
  const errorsAtSize=[];
  let layouts=0;
  const sizes=[[320,568],[360,640],[390,844],[500,900],[568,320],[667,375],[740,360],[844,390],[932,430],[1024,768],[1280,820]];
  async function checkField(label){
    for(const [width,height] of sizes)for(const scale of ['1','1.18']){
      layouts++;
      await page.setViewportSize({width,height});
      await page.evaluate(scale=>document.documentElement.style.setProperty('--text',scale),scale);
      await page.waitForTimeout(130);
      const problems=await page.evaluate(()=>{
        const issues=[],items=[];
        for(const el of document.querySelectorAll('#hud button,#stick,#status,#location,#compass,#popup,#instrument,#survivalWarning')){
          const r=el.getBoundingClientRect();
          if(!r.width||!r.height)continue;
          const name=el.id||el.getAttribute('aria-label')||el.textContent;
          if(el.tagName==='BUTTON'){
            if(r.width<43.99||r.height<43.99)issues.push('undersized '+name);
            if(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))issues.push('lost '+name);
          }
          if(r.x<-.5||r.right>innerWidth+.5||r.y<-.5||r.bottom>innerHeight+.5)issues.push('offscreen '+name);
          if(el.id!=='compass'&&el.scrollWidth>el.clientWidth+2)issues.push('overflow '+name);
          for(const {el:other,r:b,name:n} of items){
            if(el.contains(other)||other.contains(el))continue;
            const overlapX=Math.min(b.right,r.right)-Math.max(r.left,b.left);
            const overlapY=Math.min(b.bottom,r.bottom)-Math.max(r.top,b.top);
            if(overlapX>2&&overlapY>2)issues.push('overlap '+name+' / '+n);
          }
          items.push({el,r,name});
        }
        return issues;
      });
      if(problems.length)errorsAtSize.push({label,width,height,scale,problems});
    }
    await page.setViewportSize({width:390,height:844});
    assert.deepEqual(errorsAtSize,[]);
  }
  await checkField('Mara');
  for(const label of ['Food','Warmth']){
    const meter=page.getByRole('meter',{name:label,exact:true});
    // Warmth can change between two Playwright calls. Compare one rendered frame.
    const [text,value,shown]=await meter.evaluate(el=>[
      el.innerText,el.getAttribute('aria-valuenow'),el.querySelector('span').innerText,
    ]);
    assert.match(text,new RegExp(label+'\\s*\\d+'));
    assert.equal(value,shown);
  }
  assert.match(await page.locator('#compass').getAttribute('aria-label'),/Facing .*Next marker/);
  await key('Escape');
  for(const [code,name] of Object.entries({m:'map',n:'journal',b:'pack',i:'skills',v:'craft',t:'camp'})){
    await key(code);await page.locator('#panel[data-page="'+name+'"]').waitFor();
  }
  await key('m');await key('q');
  await page.locator('[data-do=faceNearby]:focus').waitFor();
  const first=await page.evaluate(()=>document.activeElement.dataset.value);
  await key('q');assert.notEqual(await page.evaluate(()=>document.activeElement.dataset.value),first);
  await key('Enter');await has('#alert',/ m /);
  await key('e');await has('#panel','your father, the king');
  await page.locator('#panel .choices button').first().tap();await tap('close');
  await button('flow').waitFor();
  const at=await page.evaluate(()=>__exile.w.tick);
  await key('h');await has('#alert','Your horse is here · Tap Mount');
  await checkField('First route');
  assert.equal(await page.evaluate(()=>__exile.w.tick),at);
  await tap('flow');
  await page.waitForFunction(t=>__exile.w.tick>t+4,at);
  for(const id of ['switch','lock','orient','food','salve'])await button('fire',id).waitFor();
  // A new attack in a live room must cancel the old road. Insert the
  // hit on the frozen fixture so the result does not depend on the frame.
  await tap('fire','orient');
  await page.waitForFunction(()=>__exile.control.following);
  await tap('panel','pack');
  const hit=await page.evaluate(()=>{
    const {w,p}=__exile,previous=p.hitAt;p.hitAt=w.tick;return previous;
  });
  await tap('close');
  assert.equal(await page.evaluate(()=>__exile.control.following),false);
  await page.evaluate(previous=>__exile.p.hitAt=previous,hit);
  await tap('panel','pack');await tap('close');
  assert.equal(await page.evaluate(()=>__exile.control.following),false,'closing Pack armed an unchosen road');
  await tap('fire','switch');
  await page.waitForFunction(()=>__exile.p.gear.find(g=>g.id===__exile.p.worn.hand).type==='bow');
  await page.evaluate(()=>Object.assign(__exile.p,{health:35,hunger:17,warmth:7}));
  await has('#survivalWarning','Freezing');await has('#survivalWarning','Hungry');
  await has('#survivalWarning','Low health');await page.locator('#survivalEdge:visible').waitFor();
  await checkField('Cold');
  await tap('fire','food');await has('#alert','Flatbread used · Food');
  await page.waitForFunction(()=>__exile.p.until<=__exile.w.tick);
  await tap('fire','salve');await has('#alert','Medicine used · Health');
  await page.waitForFunction(()=>__exile.p.until<=__exile.w.tick);
  await page.evaluate(async()=>{
    const {NEEDLE_BELL}=await import('/exile/frontier/needle.js');
    const {p,w}=__exile;
    Object.assign(p,{x:NEEDLE_BELL.x,z:NEEDLE_BELL.z,health:100,warmth:100,wetness:0});
    w.marks.summit={by:p.id,at:w.tick};
    w.weather='storm';
  });
  await has('#hud [data-do=use]','Read the survey plate');
  await key('e');await has('#alert','Read the flood notch at King’s Ford.');
  assert(await page.evaluate(()=>!__exile.w.marks.falls&&!__exile.p.artifacts.includes('almanac')));
  await page.evaluate(()=>{__exile.w.marks.falls={by:__exile.p.id,at:__exile.w.tick};});
  await has('#hud [data-do=use]','Ring the survey bell');
  await key('e');await has('#objective','Greyspine fire');
  await page.waitForFunction(()=>__exile.p.until<=__exile.w.tick);
  const range=()=>page.locator('#objective .range').innerText().then(v=>parseInt(v,10));
  const d=await range();
  assert.ok(d>60&&d<75,'distance to the fire, not to the next corner');
  await tap('fire','orient');
  await page.keyboard.down('w');
  try{
    await page.waitForFunction(()=>__exile.p.x< -38);
    assert.ok((await range())<d-10);
    await page.waitForFunction(()=>Math.hypot(__exile.p.x+49,__exile.p.z+145)<5.6,null,{timeout:30000});
  }finally{await page.keyboard.up('w');}
  assert.ok(await page.evaluate(()=>__exile.p.health===100&&!__exile.p.swimming));
  await page.evaluate(async()=>{
    const {suffer}=await import('/exile/frontier/mechanics.js');
    const {w,p}=__exile;
    p.bag.coin=28;
    suffer(w,p,500,'the cold');
  });
  await has('#popup','the cold');await has('#popup','Cart · 1 crown');
  const call=page.getByRole('button',{name:/Return to camp in one second/});
  await call.waitFor();
  const handle=await call.elementHandle();
  const offered=await page.evaluate(()=>__exile.w.tick);
  await page.waitForFunction(at=>__exile.w.tick>=at+21,offered);
  assert(await call.evaluate((button,original)=>button===original,handle),'Updating the countdown must preserve a held button');
  await handle.dispose();
  await key('e');
  await has('.promptRow [role=status]','Cart arriving');
  assert.equal(await page.locator('.promptRow button').count(),0);
  assert.equal(await page.evaluate(()=>__exile.p.bag.coin),28);
  await has('#popup','1 crown paid');
  assert.equal(await page.evaluate(()=>__exile.p.bag.coin),27);
  await page.waitForFunction(()=>__exile.p.until<=__exile.w.tick);
  await page.waitForFunction(()=>__exile.w.tick>=__exile.p.protectedUntil);
  await key('t');await page.getByRole('button',{name:'Rest until dawn',exact:true}).tap();
  await page.waitForFunction(()=>__exile.w.day===2);
  await key('n');
  const tab=button('panel','history');
  assert.equal(await tab.getAttribute('aria-label'),'History · Letter from Mara');
  await tab.locator('svg').waitFor();
  await tab.tap();
  const letter=page.locator('#panel .letter');
  assert.equal(await letter.locator('h4').isVisible(),true);
  await has('#panel .letter p','Three sacks');
  assert.equal(await letter.locator('p').evaluate(p=>p.scrollWidth<=p.clientWidth+1),true);
  // The reading list follows the letter. Its last record must stay in
  // the keyboard loop even on a screen too short to show it initially.
  const last=page.locator('#panel :is(button:enabled,summary,a[href],select:enabled,input:enabled):visible').last();
  assert.equal(await last.getAttribute('data-do'),'readSection');
  await last.focus();await key('Tab');
  assert.ok(await button('close').evaluate(el=>document.activeElement===el));
  await key('Shift+Tab');
  assert.ok(await last.evaluate(el=>document.activeElement===el));
  await tap('personal','mara');
  await page.locator('#panel [data-value="personal"][aria-pressed=true]').waitFor();
  await page.locator('#panel .choices button').first().tap();
  await page.waitForFunction(()=>__exile.p.story.ties.mara?.state==='known');
  await tap('close');await key('n');
  assert.equal(await tab.getAttribute('aria-label'),null);
  await tab.tap();
  await page.locator('#panel[data-page="history"]').waitFor();
  assert.equal(await letter.count(),0);

  // At sea a warning used to offer a button the sailing layout removed.
  // Take the ferry together, eat at the pier and on deck in each seat.
  await tap('close');
  for(const role of ['pier','helm','passenger']){
    await page.waitForFunction(()=>__exile.p.until<=__exile.w.tick);
    const due=await page.evaluate(async role=>{
      const {w,p}=__exile;
      const {addPlayer,command}=await import('/exile/frontier/simulation.js');
      const {findSpace,PLACES,siteAt}=await import('/exile/frontier/valley.js');
      function act(who,action){
        const result=command(w,who.id,action);
        if(!result.ok)throw Error(action.kind+' · '+result.message);
      }
      if(role==='pier'){
        for(const q of [p,addPlayer(w,'p2')]){
          Object.assign(q,findSpace(w,PLACES.harbour.x,PLACES.harbour.z));
          act(q,{kind:'passage',ticks:125});
          if(q.motion!=='ferry'||q.until!==w.tick+125||siteAt(q)!=='harbour')throw Error('Wrong departure for '+q.id);
        }
      }else if(role==='helm'){
        act(p,{kind:'sail',id:'roads'});act(w.players.p2,{kind:'join',id:p.id});
      }else{
        act(p,{kind:'offerHelm',id:'p2'});act(w.players.p2,{kind:'helm',id:p.id});
      }
      p.bag.bread=1;p.hunger=14;p.warmth=77;
      return p.until;
    },role);
    if(role==='pier'){
      await has('#survivalWarning','Starving');await has('#survivalWarning','Wait until you land');
      assert.equal(await page.locator('#survivalWarning button:visible').count(),0);
      assert.equal(await button('fire','food').count(),0);
      await page.waitForFunction(end=>__exile.w.tick>=end,due);
      assert.ok(await page.evaluate(end=>{
        const {w,p}=__exile;
        return [p,w.players.p2].every(q=>q.coasts.includes('roads')&&q.motion!=='ferry'&&
          w.events.some(e=>e.kind==='travel'&&e.actor===q.id&&e.t===end));
      },due),'both passengers land on the quoted tick');
    }
    await has('#survivalWarning button','Eat flatbread');
    assert(await page.locator('#survivalWarning button use[href="#item-bread"]').count());
    const eat=button('fire','food');
    assert.equal(await eat.count(),1,role+' hunger warning names an absent button');
    await checkField('Eat · '+role);
    await eat.tap();
    await page.waitForFunction(()=>__exile.p.bag.bread===0&&__exile.p.hunger>40);
    await has('#alert','Flatbread used');
    assert.equal(await page.evaluate(()=>__exile.p.aboard),({pier:null,helm:'p1',passenger:'p2'})[role]);
  }

  // Two taps at the same spot used to cycle to the chest, then open it.
  // Start a separate household to catch the first wagon at Lambing Hill.
  const rider=await browser.newPage({viewport:{width:660,height:360},hasTouch:true,isMobile:engine!=='firefox'});
  rider.on('pageerror',e=>errors.push(e.message));
  rider.setDefaultTimeout(12000);
  await rider.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
  await rider.goto(origin+'/exile/?debug=1&atlas=1&fixture=1&labRunSource=agent');
  const action=id=>rider.locator('[data-do="'+id+'"]:visible').first();
  await action('new').tap();
  await rider.locator('[data-do=title][data-value=world]').tap();
  await rider.fill('#seed','7');
  await action('begin').tap();
  await action('use').filter({hasText:'Talk to Mara'}).waitFor();
  const next=await action('cycle').boundingBox();
  const cycle=()=>rider.touchscreen.tap(next.x+next.width/2,next.y+next.height/2);
  await cycle();
  await action('use').filter({hasText:'Open household chest'}).waitFor();
  assert.deepEqual(await action('cycle').boundingBox(),next);
  await cycle();
  await action('use').filter({hasText:'Mount horse'}).waitFor();
  await rider.setViewportSize({width:360,height:660});
  await rider.evaluate(async()=>{
    const {caravanAt}=await import('/exile/frontier/economy.js');
    const {w,p}=__exile;
    w.ensemble={drover:{ready:true}}; // Quote the checked lashings premium.
    const {x,z}=caravanAt(w);
    Object.assign(p,{x,z});
  });
  await rider.locator('#alert').filter({hasText:'Discovered · Lambing Hill'}).waitFor();
  await action('use').filter({hasText:/Wagon · Wool/}).waitFor();
  let tapWool;
  for(const width of [360,660]){
    if(width===660)await rider.setViewportSize({width,height:360});
    // A frame may replace the action row. Measure the current button only
    // after the observer has placed the notice in the new viewport.
    const offer=await rider.evaluate(async()=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const el=document.querySelector('.promptRow [data-do=use]');
      const range=document.createRange();
      range.selectNodeContents(el);
      const text=range.getBoundingClientRect(),box=el.getBoundingClientRect();
      const notice=document.querySelector('#alert').getBoundingClientRect();
      const x=box.x+box.width/2,y=box.y+box.height/2;
      return {label:el.innerText,tap:el.contains(document.elementFromPoint(x,y))&&{x,y},
        inside:text.width>0&&text.height>0&&text.top>=box.top&&text.bottom<=box.bottom&&text.left>=box.left&&text.right<=box.right,
        clear:notice.height>0&&notice.bottom<=box.top};
    });
    assert.match(offer.label,/Wagon · Wool/);
    assert(offer.tap,'the driver button must be the hit target');
    tapWool=offer.tap;
    assert.ok(offer.inside,'wool offer extends outside its button at '+width);
    if(width===360)assert.ok(offer.clear,'discovery notice covers the wool offer');
  }
  await rider.touchscreen.tap(tapWool.x,tapWool.y);
  const terms=rider.locator('#panel').filter({hasText:'Wagon driver'});
  await terms.waitFor();
  assert.match(await terms.innerText(),/checked lashings/);
  assert.equal(await rider.evaluate(()=>__exile.w.caravan.consignments.length),0);
  const team=await rider.evaluate(async()=>{
    const {caravanAt}=await import('/exile/frontier/economy.js');
    const q=caravanAt(__exile.w);
    return [0,2.75].map(d=>({x:q.x+d*Math.sin(q.angle),z:q.z+d*Math.cos(q.angle)}));
  });
  for(const [width,height] of [[660,360],[360,660]]){
    await rider.setViewportSize({width,height});
    await rider.waitForFunction(points=>{
      // Live map draws on #mapCanvas. The scene canvas still receives input.
      const canvas=document.getElementById('mapCanvas')||document.getElementById('scene');
      const panel=document.getElementById('panel').getBoundingClientRect();
      const dpr=Math.min(1.5,devicePixelRatio||1);
      return __exile.view.atlas&&canvas.width===Math.round(innerWidth*dpr)&&canvas.height===Math.round(innerHeight*dpr)&&points.every(q=>{
        const point=__exile.view.project(q.x,null,q.z);
        return point.visible&&(point.x+30<panel.left||point.y+30<panel.top);
      });
    },team);
  }
  await rider.close();
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS',layouts,'layouts, nearby Q, menu keys, two needs, two receipts, one bearing down from the bell, cart fare, first dawn letter');
}finally{await browser.close()}
