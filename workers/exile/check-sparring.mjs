// Real controls in a disposable profile on a local static site.
// node workers/exile/check-sparring.mjs chromium http://127.0.0.1:4563 map touch
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import pw from './browsers.mjs';
import {buffer} from 'node:stream/consumers';

const [engine='chromium',address='http://127.0.0.1:4563',renderer='map',device='keyboard']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
assert(['unity','three','map'].includes(renderer));
assert(['touch','keyboard'].includes(device));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
const touch=device==='touch',portrait={width:360,height:660},landscape={width:660,height:360};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
try{
  const page=await browser.newPage({viewport:touch?portrait:{width:1360,height:768},hasTouch:touch,
    isMobile:touch&&engine!=='firefox',deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:true});
  const context=page.context(),errors=[];
  const input=touch&&engine==='chromium'?await context.newCDPSession(page):null;
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>errors.push(e.message));
  await context.route(/^https?:/,r=>{
    const url=new URL(r.request().url());
    return url.origin===origin&&r.request().method()==='GET'&&!url.pathname.startsWith('/exile-api/')?
      r.continue():r.fulfill({status:204});
  });
  await context.routeWebSocket('**/*',ws=>ws.close());
  const button=(id,value)=>page.locator('button[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')+':visible').first();
  const use=el=>touch?el.tap():el.press('Enter');
  const go=(id,value)=>use(button(id,value));
  const ride=value=>go('ride',value);
  const host=page.locator('#ride.sparring'),hint=host.getByRole('status');
  const guard=button('ride','block'),strike=button('ride','strike');
  const cue=touch?'Hold Guard':'Hold K to guard',release=touch?'Release Guard':'Release K';
  const threat=host.locator('.sparThreat .threat');
  const stage=name=>page.locator('#ride.sparring[data-stage="'+name+'"]').waitFor();
  const health=async()=>Number(await host.locator('.sparMeter span').innerText());
  const hit=()=>touch?ride('strike'):page.keyboard.press('j');
  async function fit(count=3){
    assert.equal(await host.locator('button:visible').count(),count);
    assert.equal(await button('ride','exit').innerText(),'Back');
    const bad=await host.evaluate(el=>{
      const problems=[];
      for(const b of el.querySelectorAll('button,.sparMeter,.sparHint,.threat')){
        if(!b.getClientRects().length)continue;
        const {x,y,width,height}=b.getBoundingClientRect();
        const top=document.elementFromPoint(x+width/2,y+height/2),overflow=b.scrollWidth-b.clientWidth;
        if(x<0||y<0||x+width>innerWidth+1||y+height>innerHeight+1||overflow>1||
          (b.matches('button')&&(Math.min(width,height)<44||!b.contains(top))))
          problems.push({label:b.innerText,x,y,width,height,overflow,top:top?.nodeName});
      }
      return problems;
    });
    assert.deepEqual(bad,[],'clipped or obstructed controls');
  }
  async function hold(action){
    const {x,y,width,height}=await guard.boundingBox();
    const point={x:Math.round(x+width/2),y:Math.round(y+height/2)};
    if(!touch)await page.keyboard.down('k');
    else if(input)await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    else{await page.mouse.move(point.x,point.y);await page.mouse.down();}
    try{await action();}
    finally{
      if(!touch)await page.keyboard.up('k');
      else if(input)await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      else await page.mouse.up();
    }
  }
  async function drawing(){
    if(renderer==='unity'){
      await page.waitForFunction(()=>document.getElementById('alderCanvas')?.style.visibility==='visible',null,{timeout:45000});
    }else{
      assert.equal(await page.locator('#alderCanvas:visible').count(),0);
      assert.equal((await page.locator('#scene').getAttribute('aria-label')).includes('live map'),renderer==='map');
    }
  }
  async function enter(){
    await ride('guard');await stage('guard');
    await drawing();
    assert.equal(await page.locator('#opening:visible,#panel:visible,#hud:visible').count(),0);
    assert.equal(await hint.innerText(),cue);
    assert.match(await threat.innerText(),/Two swings/);
    assert.equal(await health(),100);
    assert.equal((await guard.innerText()).replace(/\s/g,''),touch?'Guard':'KGuard');
    assert.equal((await strike.innerText()).replace(/\s/g,''),touch?'Strike':'JStrike');
    assert(await guard.isEnabled()&&await strike.isDisabled());
    await fit();
  }
  async function leave(selector){
    if(touch)await ride('exit');else await page.keyboard.press('Escape');
    await host.waitFor({state:'detached'});
    // The exit and guide back arrows overlap. Allow a deliberate second tap.
    if(touch)await page.waitForTimeout(350);
    const lesson=page.locator(selector+' button[data-do=ride][data-value=guard]:visible');
    await lesson.waitFor();
    if(!touch)assert(await lesson.evaluate(b=>document.activeElement===b),'lost keyboard focus on exit');
  }
  // Compare the persisted household separately from the active worker's
  // export. A lesson can corrupt either copy while leaving the other intact.
  async function saved(count){
    const {origins}=await context.storageState({indexedDB:true});
    const storage=origins.find(o=>o.origin===origin);
    const db=storage.indexedDB.find(d=>d.name==='exile:alder:residents');
    assert.equal(db.stores.find(s=>s.name==='households').records.length,count);
    const local=storage.localStorage.filter(x=>x.name.startsWith('exile:')).sort((a,b)=>a.name.localeCompare(b.name));
    return hash(JSON.stringify([db,local]));
  }
  async function journey(){
    const files=page.locator('#panel[data-page=pause] section.gameFile:visible');
    if(!await files.isVisible())await use(page.locator('#panel button.fileLink'));
    await files.waitFor();
    const [file]=await Promise.all([page.waitForEvent('download'),go('export')]);
    const raw=await buffer(await file.createReadStream());
    const journey=JSON.parse(raw);
    assert.equal(journey.format,'alder-journey/1');
    assert.equal(JSON.parse(journey.body).seed,321);
    return hash(raw);
  }
  await page.clock.install();
  await page.goto(origin+'/exile/?labRunSource=agent&'+(renderer==='map'?'atlas=1':'renderer='+renderer));
  await button('title','help').waitFor();
  await drawing();
  const empty=await saved(0);
  await go('title','help');await enter();
  // Freeze on the guided prompt. Step the browser clock between real input
  // events so a busy runner cannot accidentally miss a 200 ms parry window.
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+5000)));
  const advance=ms=>page.clock.runFor(ms);
  async function until(name){
    for(let i=0;i<60;i++){
      if(await host.getAttribute('data-stage')===name)return;
      await advance(50);
    }
    assert.fail('Expected '+name+', saw '+await host.innerText());
  }
  // A short press advances the wind-up. Letting go must clear the shield
  // and wait for a fresh hold even if the player takes time to read.
  await hold(async()=>{
    await advance(140);
    assert.match(await threat.getAttribute('aria-label'),/Guard raised/);
    assert.equal(await guard.getAttribute('aria-pressed'),'true');
  });
  await advance(500);
  assert.equal(await hint.innerText(),cue,'a short press cannot teach the required hold');
  assert.equal(await guard.getAttribute('aria-pressed'),'false');
  assert.doesNotMatch(await threat.getAttribute('aria-label'),/Guard raised/);
  await hold(async()=>{
    await until('counter');
    assert.equal(await guard.getAttribute('aria-pressed'),'false','guard remained pressed after the parry');
  });
  await advance(1300);
  assert.match(await hint.innerText(),/Parried.*Strike/);
  assert(await guard.isDisabled()&&await strike.isEnabled());
  await fit();
  await hit();await until('landed');
  assert.match(await hint.innerText(),/Counter landed.*[1-9]\d* damage/);
  assert.equal(await button('ride','live').innerText(),'Full speed');
  await fit();
  await ride('live');await until('hit');
  assert.match(await hint.innerText(),touch?/Hold Guard/:/Hold K/);
  const hurt=await health();
  assert(hurt>0&&hurt<100);
  assert.equal(await button('ride','live').innerText(),'Retry');
  await fit();
  if(touch)await page.setViewportSize(landscape);
  await ride('live');assert.equal(await health(),100);
  // Retry appears under the thumb. Releasing Guard must leave the result up.
  await hold(()=>until('block'));
  assert.match(await hint.innerText(),/Guard later/,'release also triggered Retry');
  await fit();
  await ride('live');await until('guard');
  assert.equal(await hint.innerText(),cue);
  await hold(()=>until('counter'));await until('late');
  assert.match(await hint.innerText(),/Parried.*one second/);
  await ride('live');await until('guard');await fit();
  await hold(()=>until('counter'));await hit();await until('landed');
  assert.equal(await health(),100);
  assert.match(await hint.innerText(),/Counter landed.*[1-9]\d* damage/);
  await ride('again');
  await hold(async()=>{
    await until('guard');await advance(500);
    assert.equal(await hint.innerText(),release,'already holding when the cue appeared');
  });
  await advance(100);
  assert.equal(await hint.innerText(),cue);
  assert.equal(await host.locator('.sparMeter b').innerText(),'Slow practice');
  await page.clock.resume();
  await leave('#opening[data-step=help]');
  assert.equal(await saved(0),empty,'title practice created progression');
  if(touch)await page.setViewportSize(portrait);
  await go('title','landing');await go('new','1');await go('title','world');
  const setup='#opening[data-step=world]',invite=button('ride','guard');
  if(touch)await page.setViewportSize({width:320,height:568});
  for(const level of ['hearth','winter','iron','road']){
    await go('difficulty',level);
    assert.equal(await invite.isVisible(),level==='road'||level==='iron',level);
  }
  if(touch)for(const b of [button('begin'),invite]){
    const {y,height}=await b.boundingBox();
    assert(y>=0&&height>=44&&y+height<=568,'both choices visible without scrolling');
  }
  await page.locator('#seed').fill('321');
  const initial=await saved(0);
  await ride('guard');await stage('face');await fit(2);await drawing();
  assert.match(await hint.innerText(),touch?/Tap Foe/:/Press Tab/);
  if(touch)await ride('face');else await page.keyboard.press('Tab');
  await stage('guard');await fit();
  assert.equal(await hint.innerText(),cue);
  assert.match(await threat.innerText(),/Strike/);
  await hold(async()=>{
    await stage('blocked');await fit();
    assert.equal(await hint.innerText(),'Blocked. '+release+'.');
    assert.equal(await guard.getAttribute('aria-pressed'),'true');
    assert(await strike.isDisabled());
    assert.equal(await health(),100);
  });
  await stage('reply');
  assert.match(await hint.innerText(),touch?/Tap Strike/:/Press J/);
  assert.equal(await guard.getAttribute('aria-pressed'),'false');
  assert(await strike.isEnabled());
  await hit();await stage('landed');await fit();
  assert.match(await hint.innerText(),/Strike landed.*[1-9]\d* damage/);
  if(!touch){
    // Activate the focused controls without holding a physical key.
    await ride('again');await stage('face');
    await page.keyboard.press('Enter');await stage('guard');
    await page.keyboard.press('Enter');await stage('reply');
    assert.match(await hint.innerText(),/Blocked/);
    await page.keyboard.press('Enter');await stage('landed');
  }
  await ride('parry');await stage('guard');
  assert.match(await threat.innerText(),/Two swings/);
  await leave(setup);
  await ride('guard');await stage('face');await leave(setup);
  assert.equal(await page.locator('#seed').inputValue(),'321');
  assert.equal(await saved(0),initial,'practice at difficulty selection wrote a save');
  if(touch)await page.setViewportSize(portrait);
  await go('begin');
  await page.locator('#hud button[data-do=use]').filter({hasText:'Mara'}).waitFor();
  if(touch)for(const action of ['guard','strike'])assert(await page.locator('[data-hold='+action+']').isVisible());
  await go('panel','pause');
  const before=await journey(),stored=await saved(1);
  if(await button('files','back').isVisible())await go('files','back');
  await go('panel','help');await enter();
  await hold(()=>stage('counter'));await hit();await stage('landed');
  await ride('live');await stage('hit');assert(await health()<100);
  await leave('#panel[data-page=help]');
  await go('panel','pause');
  assert.equal(await journey(),before,'sparring changed the live household');
  assert.equal(await saved(1),stored,'sparring changed saved progress');
  assert.deepEqual(errors,[]);
  console.log(engine,renderer,input?'touch':touch?'taps + pointer hold':device,
    'first block and strike, skip, guided hold and counter, hit, block, late strike, live counter, retry, title and household return passed');
}finally{await browser.close();}
