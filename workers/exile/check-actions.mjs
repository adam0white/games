// A loopback fixture can position the traveller. Every selection and
// activation goes through the game's normal touch or keyboard handlers.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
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
async function stationary(touch){
  const {page,errors}=await startGame(touch,1024,768);
  const use=page.locator('.promptRow [data-do=use]');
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
        await page.locator('#popup').filter({hasText:'Hungry'}).waitFor();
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
        for(const other of document.querySelectorAll('#stick,#touchButtons,#objective,#popup')){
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
  await stationary(true);
  await stationary(false);
  console.log(engine+' · fixed arrows, repeated taps and clicks, disappearing actions, Nearby and explicit sowing passed');
}finally{await browser.close();}
