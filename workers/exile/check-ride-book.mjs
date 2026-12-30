// Ordinary player input and rendered text only. Run against a local static site.
// node workers/exile/check-ride-book.mjs chromium http://127.0.0.1:4563 map touch
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='chromium',address='http://127.0.0.1:4563',renderer='map',device='keyboard']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
assert(['unity','three','map'].includes(renderer));
assert(['touch','keyboard'].includes(device));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
const touch=device==='touch',portrait={width:360,height:660},landscape={width:660,height:360};
try{
  const page=await browser.newPage({viewport:touch?portrait:{width:1360,height:768},hasTouch:touch,
    isMobile:touch&&engine!=='firefox',deviceScaleFactor:1,serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.route(/^https?:/,r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?
    r.continue():r.fulfill({status:204}));
  const book=page.locator('#ride #rideBook');
  const at=stage=>page.locator('#ride[data-stage="'+stage+'"]').waitFor();
  const key=k=>page.keyboard.press(k);
  const hit=el=>touch?el.tap():el.click();
  const button=(host,id,value)=>host.locator('[data-do="'+id+'"][data-value="'+value+'"]:visible').first();
  const press=v=>hit(button(page.locator('#ride'),'ride',v));
  const shown=name=>page.locator('#ride #rideBook[data-page="'+name+'"]').waitFor();
  const text=async()=>(await book.innerText()).replace(/\s+/g,' ');
  const order=['parts','journal','map','pack','market','skills'];
  const toolbar=['map','journal','pack','skills','market','parts'];
  const shortcuts={journal:'n',map:'m',pack:'b',skills:'i'};
  async function unlocked(stage,last){
    await at(stage);
    const expected=order.slice(0,order.indexOf(last)+1);
    const values=await page.locator('#ride #quick [data-do=ride]:visible').evaluateAll(
      els=>els.map(el=>el.dataset.value));
    assert.deepEqual(values,toolbar.filter(v=>expected.includes(v)),stage);
    for(const [name,k] of Object.entries(shortcuts))if(!expected.includes(name)){
      await key(k);
      assert.equal(await book.isVisible(),false,stage+' opened '+name);
    }
    assert.equal(await page.locator('#ride').getAttribute('data-stage'),stage);
    assert.equal(await page.locator('#hud:visible,#panel:visible').count(),0);
  }
  async function panel(name){
    await hit(button(book,'panel',name));
    await shown(name);
  }
  async function close(stage,escape=false){
    if(escape)await key('Escape');
    else await hit(book.locator('[data-do=close]').first());
    await book.waitFor({state:'hidden'});
    await at(stage);
    assert.equal(await page.locator('#panel:visible,#hud:visible').count(),0);
  }
  // The counts include kitchen withdrawals and the two shifts in hf/ENSEMBLE.md.
  async function stocks(camp,hill){
    await hit(button(book,'mapLayer','trade'));
    for(const [site,name,count] of [['camp','Greywood Camp',camp],['hill','Lambing Hill',hill]]){
      const place=button(book,'ride',site);
      await place.click({trial:true});
      const label=await place.innerText();
      assert.ok(label.includes(name),label);
      if(count===null)assert(label.includes('?'),'unvisited stall should be unknown');
      else assert.match(label,new RegExp('\\b'+count+'\\b'));
    }
    await hit(button(book,'mapLayer','places'));
  }
  async function travel(until){
    if(!touch){
      await page.keyboard.down('w');
      try{await at(until);}finally{await page.keyboard.up('w');}
      return;
    }
    const stick=await page.locator('#ride #stick').boundingBox();
    const x=Math.round(stick.x+stick.width/2),y=Math.round(stick.y+stick.height/2);
    if(engine==='chromium'){
      const c=await page.context().newCDPSession(page);
      const move=(type,touchPoints)=>c.send('Input.dispatchTouchEvent',{type,touchPoints});
      await move('touchStart',[{x,y}]);
      try{await move('touchMove',[{x,y:y-56}]);await at(until);}
      finally{await move('touchEnd',[]);await c.detach();}
    }else{
      await page.mouse.move(x,y);await page.mouse.down();
      try{await page.mouse.move(x,y-56,{steps:5});await at(until);}
      finally{await page.mouse.up();}
    }
  }
  await page.goto(origin+'/exile/?lesson=ride&labRunSource=agent&'+(renderer==='map'?'atlas=1':'renderer='+renderer));
  await at('walk');
  if(renderer==='unity')await page.waitForFunction(()=>document.getElementById('alderCanvas')?.style.visibility==='visible',null,{timeout:45000});
  else assert.equal((await page.locator('#scene').getAttribute('aria-label')).includes('live map'),renderer==='map');
  await unlocked('walk','parts');
  if(!touch){
    for(const key of ['.',',']){
      // A keyboard turn puts Mara off course. Face brings her back.
      await page.keyboard.down(key);
      try{await button(page.locator('#ride'),'ride','orient').waitFor({timeout:3500});}
      finally{await page.keyboard.up(key);}
      await page.keyboard.press('r');
      await button(page.locator('#ride'),'ride','orient').waitFor({state:'hidden'});
    }
  }
  await press('parts');await at('parts');
  if(!touch){
    const first=book.locator('button:visible').first(),last=book.locator('button:visible').last();
    await first.focus();await key('Shift+Tab');
    assert.ok(await last.evaluate(b=>b===document.activeElement),'Shift+Tab escaped the open book');
    // The old pale outline disappeared inside the gold Resume button.
    const ring=await last.evaluate(b=>{
      const s=getComputedStyle(b),rgb=s.outlineColor.match(/\d+/g)?.map(Number)||[];
      return b.matches(':focus-visible')&&parseFloat(s.outlineWidth)>=2&&
        parseFloat(s.outlineOffset)<0&&rgb.length>=3&&Math.max(...rgb.slice(0,3))<100;
    });
    assert.ok(ring,'gold actions need a visible dark focus ring');
    await key('Tab');
    assert.ok(await first.evaluate(b=>b===document.activeElement),'Tab escaped the open book');
  }
  await press('resume');await at('walk');
  await travel('talk');
  await press('talk');await unlocked('mara','journal');
  await press('accept');await unlocked('call','map');
  await press('journal');await shown('journal');
  assert.match(await text(),/Lambing Hill/);
  assert.equal(await book.locator('.folioNav [data-value=pack],.folioNav [data-value=skills],.folioNav [data-value=market]').count(),0);
  for(const code of ['h','b','i'])await key(code);
  assert.equal(await book.getAttribute('data-page'),'journal');
  await close('call',true);
  await press('whistle');await unlocked('mount','map');await press('mount');await unlocked('face','pack');
  if(!touch){
    for(const [k,name] of [['n','journal'],['b','pack'],['m','map']]){
      await key(k);await shown(name);await close('face',true);
    }
  }
  await press('map');await shown('map');
  await key('r');await key('w');await close('face',true);
  await press('journal');await shown('journal');
  await hit(button(book.locator('.scroll'),'panel','map'));await shown('map');await stocks(16,null);
  await panel('pack');
  assert.equal(await book.locator('[data-value=market],[data-value=prices],[data-do=compare]').count(),0);
  await panel('map');
  // The same map hit targets must work in the cropped two-village view.
  const box=await book.locator('canvas').boundingBox();
  // Camps sit at (-34,23) and (-100,55), 66 m apart east-west.
  for(const [id,sign] of [['camp',1],['hill',-1]]){
    const x=box.x+(.5+sign*33/168)*box.width,y=box.y+(.5-sign*16/168)*box.height;
    if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
    assert.equal(await button(book,'ride',id).getAttribute('aria-pressed'),'true');
  }
  await hit(button(book,'ride','follow'));
  await book.waitFor({state:'hidden'});await at('ride');
  await travel('market'); // No second R or Face.
  await unlocked('market','market');
  await press('market');await shown('market');
  await press('arrive');await at('offer');
  await press('market');await shown('market');
  assert.match(await text(),/barley/i);
  await key('1');await key('2');await close('offer',true);
  await press('market');await shown('market');
  await press('five');await at('choice');
  assert.equal(await book.isVisible(),false);
  if(touch)await page.setViewportSize(landscape);
  await press('pack');await shown('pack');
  await book.getByText(/4 for Mara/i).click({trial:true});
  assert.match(await book.locator('.packItem h3').innerText(),/barley\s*×\s*5/i);
  await key('1');await key('2');await panel('market');await panel('map');
  await stocks(16,9);await close('choice');
  // Test both outcomes. The two paid shifts can use more stock after a sale.
  await press(touch?'keep':'sell');await unlocked('result','skills');
  const badge=page.locator('#ride #quick [data-value=skills] b');
  assert.equal(await badge.innerText(),'+2');
  const pocket=page.locator('#ride .errandPocket');
  assert.match(await pocket.innerText(),touch?/5 barley/:/4 barley/);
  await press('outlook');await shown('outlook');
  assert.match(await text(),touch?/Dena stopped/i:/Dena supplied 3 rope/i);
  assert.match(await text(),/Workers leave 6 for the kitchen\. Buyers can take the last sack\./);
  await close('result',true);
  await hit(pocket);await shown('pack');
  await hit(button(book,'compare','grain'));await shown('prices');
  assert.match(await text(),/Greywood Camp/);
  assert.match(await text(),/08:00/,'retain the camp price from the start');
  assert.match(await text(),/Loss.*3 crowns/);
  await hit(button(book,'compare','salve'));
  assert.match(await text(),/Medicine/i);
  assert.match(await text(),/Profit.*4 crowns/);
  await hit(button(book,'compare','grain'));
  await panel('map');await stocks(16,touch?7:6);
  await panel('journal');await panel('outlook');
  const receipt=touch?/Dena stopped/i:/Dena supplied 3 rope/i;
  await book.getByText(receipt).click({trial:true});
  await close('result');
  if(touch)await page.setViewportSize(portrait);
  if(touch)await press('skills');else await key('i');
  await shown('skills');
  await hit(button(book,'study','wind'));
  await hit(button(book,'inspect','rider'));
  await hit(button(book,'study','rider'));
  assert.match(await text(),/0 practice points/);
  assert.match(await text(),/Ride 25% faster/);
  assert.match(await text(),/walk or ride for 90 in-game minutes/);
  await close('result',true);
  assert.equal(await badge.count(),0);
  await press('return');await at('homeward');
  assert.equal(await book.isVisible(),false,'no map lesson after choosing Set route on the outward trip');
  await press('orient');
  await travel('handoff');await press('deliver');await at('home');
  await press('journal');await shown('journal');await panel('outlook');await close('home');
  await press('finish');await page.locator('#opening[data-step=origin]').waitFor();
  assert.deepEqual(errors,[]);
  console.log(engine,renderer,device,'PASS progressive menu, journal, map, road, trade, pack, skills and news');
}finally{await browser.close();}
