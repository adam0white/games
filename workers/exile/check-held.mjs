// Call changes to Mount as a horse approaches. Moving a held finger after
// that redraw must not lower the shield or activate a button on release.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium'}:{});
try{
  const page=await browser.newPage({viewport:{width:390,height:780},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
  await page.routeWebSocket('**/*',ws=>ws.close());
  await page.clock.install();
  await page.goto(origin+'/exile/?debug=1&fixture=1&atlas=1&labRunSource=agent');
  const tap=(id,value)=>page.locator('button[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')+':visible').first().tap();
  await tap('new');await tap('title','world');await tap('difficulty','road');
  await page.locator('#seed').fill('42');await tap('begin');
  await page.waitForFunction(()=>window.__exile?.playing);
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+2000)));
  const advance=ms=>page.clock.runFor(ms);
  await page.evaluate(async()=>{
    const {w,p,view,control}=window.__exile;
    const {spawnFoe}=await import('/exile/frontier/combat.js');
    Object.assign(p,{x:-89,z:63,yaw:0,horse:{x:-89,z:71.4}});
    w.enemies=[];
    spawnFoe(w,'captain',p.x,p.z-1.9).cooldown=w.tick;
    view.reset();control.align(0);
  });
  const centre=async selector=>{
    const box=await page.locator('#touchButtons '+selector).boundingBox();
    assert(box,'missing '+selector);
    return {x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)};
  };
  await advance(145);
  const call=await centre('[data-value=whistle]');
  await page.touchscreen.tap(call.x,call.y);
  const guard=await centre('[data-hold=guard]');
  // Chromium sends real touch events. On WebKit use a mouse for the hold
  // because Playwright's touchscreen can only tap.
  const input=engine==='chromium'?await page.context().newCDPSession(page):null;
  const touch=(type,point)=>input.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
  const move=pt=>input?touch('touchMove',pt):page.mouse.move(pt.x,pt.y);
  if(input)await touch('touchStart',guard);
  else{await move(guard);await page.mouse.down();}
  try{
    await advance(65);
    assert(await page.evaluate(()=>__exile.p.block&&!!__exile.w.enemies[0].attack));
    // Establish capture before the horse arrives. Move one pixel again
    // after the button changes, still well inside the shield.
    await move({...guard,x:guard.x+1});
    await advance(460);
    const mount=await centre('[data-value=mount]');
    await move({...guard,x:guard.x+2});
    await advance(400);
    const result=await page.evaluate(()=>{
      const {w,p}=__exile;
      return {health:p.health,held:p.block,blocked:w.events.some(e=>e.actor===p.id&&e.kind==='block')};
    });
    assert.deepEqual(result,{health:100,held:true,blocked:true},'lost guard while the finger was down');
    // A stray Mount click could be rejected while the shield is still up.
    // Check that the gesture sends no command even in that case.
    await page.evaluate(()=>{
      window.taps=[];
      document.addEventListener('click',e=>{
        const b=e.target.closest('button[data-do]');
        if(b)window.taps.push(b.dataset.value);
      },true);
    });
    await move(mount);
  }finally{
    if(input)await touch('touchEnd');else await page.mouse.up();
  }
  await advance(120);
  assert.deepEqual(await page.evaluate(()=>window.taps),[]);
  assert(await page.evaluate(()=>!__exile.p.block&&!__exile.p.mounted&&!__exile.p.attack),'release must only lower the shield');
  const mount=await centre('[data-value=mount]');
  await page.touchscreen.tap(mount.x,mount.y);
  await advance(100);
  assert.deepEqual(await page.evaluate(()=>window.taps),['mount']);
  assert(await page.evaluate(()=>__exile.p.mounted),'the next deliberate tap must mount');
  assert.deepEqual(errors,[]);
  console.log(engine,input?'touch':'mouse hold and touch taps','blocked the captain, released over Mount, then mounted on tap');
}finally{await browser.close();}
