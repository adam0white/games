// A local accessibility check. Put the player at each *public* landmark,
// then use visible buttons for every choice, pin, vote and challenge.
// Travelling between the sites is measured by bench-exile-trials and check-room.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const site=new URL(address);
assert(['127.0.0.1','localhost'].includes(site.hostname));
assert(['chromium','webkit'].includes(engine));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  const touch=engine==='webkit';
  const page=await browser.newPage({
    viewport:touch?{width:390,height:844}:{width:1190,height:754},deviceScaleFactor:touch?3:1,hasTouch:touch,isMobile:touch,
  });
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.setDefaultTimeout(14000);
  await page.route('**/*',r=>r.request().url().startsWith(site.origin+'/')?r.continue():r.fulfill({status:204}));
  const visible=s=>page.locator(s).filter({visible:true}).first();
  const click=async loc=>{await (touch?loc.tap():loc.click());};
  const button=(id,value)=>click(visible('button[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')));
  const action=async reg=>click(page.locator('#panel .choices button').filter({hasText:reg}).first());
  const text=(where,what)=>page.locator(where).filter({hasText:what}).first().waitFor({state:'visible'});
  async function position(id){
    await page.evaluate(async id=>{
      const {w,p,view}=window.__exile;
      const {residentSpot}=await import('/exile/frontier/economy.js');
      const {ISLANDS}=await import('/exile/frontier/tidewater.js');
      const {PLACES}=await import('/exile/frontier/valley.js');
      const pos=ISLANDS[id]?.goal||PLACES[id]||residentSpot(w,id);
      p.x=pos.x;p.z=pos.z;view.reset();
    },id);
    await page.waitForTimeout(290);
  }
  async function scene(title){
    // The active topic is the heading when its name matches the scene.
    // Require the exact accessible name and a visible heading in either case.
    const dialog=page.getByRole('dialog',{name:title,exact:true});
    const heading=dialog.locator('h2#heading,button[aria-pressed=true] > #heading');
    await heading.waitFor({state:'visible'});
    assert.equal(await heading.innerText(),title);
    assert.equal(await dialog.locator('#heading').count(),1);
  }
  async function speak(title){
    await button('panel','journal');
    const row=page.locator('#panel article').filter({has:page.getByRole('heading',{name:title,exact:true})});
    await click(row.locator('[data-do="mission"]'));
    await scene(title);
  }
  await page.goto(site.origin+'/exile/?debug=1&fixture=1&renderer=three&labRunSource=agent');
  await button('new');
  if(touch){
    // Fresh mobile Auto. Hold the high-density canvas only during the
    // fitting and solo conversations. The moving world keeps its budget.
    await page.waitForFunction(()=>__exile.view.camera.view?.enabled);
    const area=await page.locator('#scene').evaluate(c=>c.width*c.height);
    assert.ok(area>650000&&area<=880000,'fitting pixel budget on a phone '+area);
  }
  // A Playwright click scrolls to a hidden button. Check the initial
  // frame before any click, then the last cloth swatch after scrolling.
  const original=page.viewportSize();
  const routeButton=visible('#startPanel [data-do=title][data-value=world]');
  async function inReach(loc,label){
    const ok=await loc.evaluate(b=>{
      const r=b.getBoundingClientRect();
      return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&
        b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    });
    const {width,height}=page.viewportSize();
    assert.ok(ok,label+' on '+width+' × '+height);
  }
  const short=[[375,667],[360,640],[320,568]];
  const body=page.locator('#openingBody');
  for(const [width,height] of [...short,[568,320]]){
    await page.setViewportSize({width,height});
    await body.evaluate(n=>{n.scrollTop=0;});
    await inReach(routeButton,'Outfit · Choose difficulty');
    await body.evaluate(n=>{n.scrollTop=n.scrollHeight;});
    await inReach(page.locator('#startPanel [data-value^="color|"]').last(),'Last cloth swatch');
    await inReach(routeButton,'Outfit · Choose difficulty after scrolling');
  }
  await body.evaluate(n=>{n.scrollTop=0;});
  await page.setViewportSize(original);
  // Change one feature, reset and undo from the real controls. The
  // outfit choices and initial bearing must not change with the preview.
  const beforeFit=await page.evaluate(()=>({look:__exile.p.look,yaw:__exile.p.yaw}));
  await button('turn','focus');
  await text('#startPanel h2','Your face');
  for(const [width,height] of [[360,756],...short]){
    await page.setViewportSize({width,height});
    await inReach(routeButton,'Face · Choose difficulty');
    if(height===756)assert.ok(await page.locator('.faceFields').evaluate(n=>n.scrollHeight<=n.clientHeight+1),
      'all nine rows fit on the 360 × 756 phone');
  }
  // A new traveller is randomized. Start from the actual Reset control
  // before stepping in opposite directions around the feature lists.
  if(await page.locator('[data-do=resetFace]').isEnabled())await button('resetFace');
  if(touch){
    const rows=page.locator('.faceFields');
    await rows.evaluate(n=>{n.scrollTop=n.scrollHeight;});
    await button('style','detailMark|5');
    assert.equal(await page.evaluate(()=>__exile.p.look.detailMark),5);
    assert.ok(await rows.evaluate(n=>n.scrollTop>0),'editing a mark keeps the last row visible');
    await rows.evaluate(n=>{n.scrollTop=0;});
  }
  await page.setViewportSize(original);
  await button('style','pattern|1');
  await button('style','browCut|1');
  await button('style','noseCut|4');
  await click(page.getByRole('button',{name:'Blue eyes',exact:true}));
  const fitted=await page.evaluate(()=>__exile.p.look);
  assert.equal(fitted.noseCut,4);
  assert.equal(fitted.pattern,1);
  assert.equal(fitted.eyeShade,4);
  assert.equal(fitted.skin,beforeFit.look.skin);
  await button('resetFace');
  assert.equal(await page.evaluate(()=>__exile.p.look.noseCut),0);
  await click(page.getByRole('button',{name:'Undo',exact:true}));
  await page.keyboard.press('Escape');
  await text('#startPanel h2','Your traveller');
  assert.deepEqual(await page.evaluate(()=>__exile.p.look),fitted);
  assert.equal(await page.evaluate(()=>__exile.p.yaw),beforeFit.yaw);
  await button('title','world');await button('difficulty','hearth');
  await page.locator('#seed').fill('7');await button('begin');
  await page.waitForFunction(()=>__exile.w.seed===7);
  assert.deepEqual(await page.evaluate(()=>__exile.p.look),fitted);
  await text('#hud button[data-do=use]','Mara');
  if(touch){
    await page.waitForFunction(()=>__exile.view.renderer.getPixelRatio()<=1.15);
    await page.setViewportSize({width:844,height:390});
  }
  await button('use');
  assert.equal(await page.evaluate(()=>__exile.mood),'concern','Mara warns of a murder accusation');
  await click(page.getByRole('button',{name:'Look closer',exact:true}));
  await page.waitForFunction(()=>__exile.view.camera.userData.speakerDistance>0);
  await page.getByRole('button',{name:'Show surroundings',exact:true}).waitFor();
  if(touch){
    const cue=page.getByRole('button',{name:'3 choices ↓'});
    await click(cue);
    const reachable=await page.locator('#panel .choices button').evaluateAll(buttons=>buttons.map(b=>{
      const r=b.getBoundingClientRect();
      return b.contains(document.elementFromPoint(r.left+r.width*.5,r.top+r.height*.5));
    }));
    assert.deepEqual(reachable,[true,true,true],'Every opening choice must be in reach after one tap.');
  }
  await click(visible('#panel .choices button'));await button('close');
  if(touch)await page.setViewportSize({width:390,height:844});
  await button('panel','journal');
  const firstPortrait=page.locator('#panel canvas[data-person].painted').first();
  await firstPortrait.waitFor();
  await button('panel','pause');
  await button('panel','family');
  await page.waitForFunction(()=>document.querySelectorAll('#panel .resident canvas.painted').length===8);
  const portraits=await page.locator('#panel .resident canvas').evaluateAll(nodes=>nodes.map(c=>{
    const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let area=0,red=0;
    for(let i=3;i<data.length;i+=4)if(data[i]){area++;red+=data[i-3];}
    return {area:area/c.width/c.height,red};
  }));
  assert.ok(portraits.every(x=>x.area>.15&&x.area<.96));
  assert.equal(new Set(portraits.map(x=>x.red)).size,8,'eight distinct portraits');
  const mara=page.getByRole('button',{name:'Portrait of Mara',exact:true});
  const width=(await mara.boundingBox()).width;
  await click(mara);
  assert.ok((await mara.boundingBox()).width>width*1.5);
  await click(mara);await button('close');
  await position('nell');await speak('The last sowing');
  await page.getByRole('button',{name:'Look closer',exact:true}).waitFor();
  await action('Set aside seed');await button('close');
  await position('oda');await speak('Thirteen Keys');
  await action(/./);
  await button('reply');await scene('Thirteen Keys');
  await button('close');
  await button('panel','journal');
  await click(page.locator('#panel article').filter({hasText:'The crowded barn'}).locator('[data-do="pin"]'));
  await text('#objective','The crowded barn');
  await button('use');
  await scene('The crowded barn');
  await action('Raise a loft');await button('close');
  await page.waitForFunction(()=>!document.querySelector('#objective')?.innerText.includes('The crowded barn'));
  const next=await page.locator('#objective').innerText();
  assert(!next.includes('Thirteen Keys'));
  await position('roads');
  await text('#hud button[data-do=use]','Maud');
  await button('use');
  const day=await page.evaluate(()=>window.__exile.w.day);
  await click(page.getByRole('button',{name:'Rest until dawn'}));
  await page.waitForFunction(before=>window.__exile.w.day===before+1,day);
  assert.deepEqual(errors,[]);
  console.log(engine,'PASS two Oda stories, follow-up, moving objective, Maud and rest at South Roads.',next.split('\n').join(' · '));
} finally {
  await browser.close();
}
