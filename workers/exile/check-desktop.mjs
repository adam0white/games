// Local desktop check. Use a clean Playwright context for each run so
// an old preference or household cannot set the opening camera or campaign.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
assert(['chromium','firefox','webkit'].includes(engine));
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname),'use a local test site');
const browser=await pw[engine].launch({
  headless:!process.env.HEADED,
  ...(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{}),
});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader Error'))errors.push(m.text());});
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.fulfill({status:204}));
  const click=selector=>page.locator(selector).filter({visible:true}).first().click();
  const button=(id,value)=>click('[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':''));
  const notice=(selector,text)=>page.waitForFunction(([selector,text])=>document.querySelector(selector)?.innerText.includes(text),[selector,text]);
  await page.goto(origin+'/exile/?debug=1&labRunSource=agent&renderer=three');
  await page.waitForFunction(()=>window.__exile||document.querySelector('#loadText')?.textContent.includes('WebGL 2'));
  assert(await page.evaluate(()=>!!window.__exile),'Exile needs a WebGL 2 renderer');
  const graphics=await page.evaluate(()=>{
    const gl=__exile.view.renderer.getContext(), info=gl.getExtension('WEBGL_debug_renderer_info');
    return {version:gl.getParameter(gl.VERSION),renderer:gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)};
  });
  await button('new');
  await page.waitForFunction(()=>window.__exile.view.camera.view?.enabled);
  const before=await page.evaluate(()=>{
    const {p,view}=window.__exile;
    return {bearing:p.yaw,angle:view.actors.get(p.id).rotation.y,zoom:view.camera.zoom};
  });
  assert.ok(before.zoom<1,'new travellers start with the whole outfit in view');
  await notice('#fitting [data-do=turn][data-value=focus]','Face');
  const spin=await page.locator('#spin').boundingBox();
  assert(spin&&spin.width>100);
  await page.mouse.move(spin.x+spin.width/3,spin.y+spin.height/2);
  await page.mouse.down();
  await page.mouse.move(spin.x+spin.width*.61,spin.y+spin.height/2,{steps:5});
  await page.mouse.up();
  await page.waitForFunction(angle=>{
    const {p,view}=window.__exile;
    return Math.cos(view.actors.get(p.id).rotation.y-angle)<.4;
  },before.angle);
  await button('turn','focus');
  await page.waitForFunction(z=>Math.abs(window.__exile.view.camera.zoom-z)>.1,before.zoom);
  assert.equal(await page.evaluate(()=>__exile.p.yaw),before.bearing);
  await button('title','world');
  await button('difficulty','hearth');
  await page.locator('#seed').fill('87201');
  await button('begin');
  await notice('#hud [data-do=use]','Mara');
  const views=[];
  async function view(label){
    if(label){
      await page.keyboard.press('c');
      await notice('#alert',label);
    }
    // Wait until the actual rig, frustum and visibility agree. A preference
    // written to storage is insufficient if the camera never moves.
    const value=await page.waitForFunction(mode=>{
      const {p,view,playing}=window.__exile;
      const body=playing&&view.actors.get(p.id);
      if(!body||!view.renderer.info.render.triangles)return false;
      const {x,y,z}=view.camera.position;
      const away=Math.hypot(x-body.position.x,z-body.position.z),above=y-body.position.y;
      if(mode==='First person'?(body.visible||away>.08):
          mode==='High trail'?(!body.visible||above<6):
          (!body.visible||away<2||away>7||above>5))return false;
      return {mode:mode||'Default',visible:body.visible,away:+away.toFixed(3),above:+above.toFixed(3)};
    },label);
    views.push(await value.jsonValue());
  }
  await view('');
  assert.equal(await page.evaluate(()=>__exile.view.camera.view?.enabled),false,'preview offset cleared');
  assert.equal(await page.evaluate(()=>__exile.p.yaw),before.bearing,'turning the preview leaves the player facing camp');
  for(const label of ['High trail','First person','Third person'])await view(label);
  await page.keyboard.press('e');
  await page.locator('#panel[data-page=talk]').waitFor();
  // The heading, line and choices arrive together. A different line is a failure.
  const line=await page.locator('#panel').evaluate(box=>box.querySelector('.speech')?.innerText);
  assert.match(line??'',/king’s seal/);
  const claims=await page.locator('#panel .choices button').allInnerTexts();
  assert.match(claims[0],/seven sacks/i);
  assert.match(claims[1],/Mara’s cart/i);
  assert.match(claims[2],/sealed case/i);
  await page.waitForFunction(()=>__exile.view.camera.view?.enabled);
  assert.ok(await page.evaluate(()=>Math.abs(__exile.view.camera.fov-42)<.1),
    'the first conversation uses the medium lens');
  await page.keyboard.press('Control+2');
  await page.locator('#panel .choices button:first-child').evaluate(b=>{
    const digit=(target,extra={})=>target.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'2',code:'Digit2',...extra}));
    digit(b,{isComposing:true});digit(b,{repeat:true});
    const field=document.createElement('input');
    b.after(field);digit(field);field.remove();
  });
  assert.equal(await page.locator('#panel .choices button').count(),3,'typing, modified or held keys cannot commit a claim');
  await page.keyboard.press('1');
  await notice('#panel','Keep talking');
  await click('#panel [data-do=close]');
  await notice('#objective','The last sowing');
  await page.keyboard.press('Escape');
  await button('panel','skills');
  await button('panel','tech');
  await button('setting','learning|list');
  await notice('#panel','Charcoal kiln');
  await button('setting','learning|tree');
  await button('inspect','steel');
  await notice('#panel .studyTotal','Whole path');
  await notice('#studyCard .mainBtn','Learn Charcoal kiln');
  await click('#studyCard .mainBtn');
  await notice('#studyCard .mainBtn','Learn Bloomery');
  await button('inspect','weaving');
  await click('#studyCard .mainBtn');
  await notice('#studyCard','Known throughout the valley');
  await button('panel','skills');
  await button('inspect','mariner');
  await notice('#studyCard .mainBtn','Learn Oarsman');
  await click('#studyCard .mainBtn');
  await notice('#studyCard .mainBtn','Learn Steady hand');
  await click('#panel [data-do=close]');
  const from=await page.evaluate(()=>({x:__exile.p.x,z:__exile.p.z}));
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(({x,z})=>Math.hypot(__exile.p.x-x,__exile.p.z-z)>1.3,from);
  } finally {
    await page.keyboard.up('w');
  }
  await page.keyboard.press('Escape');
  await click('#panel [data-do=exit]');
  await page.locator('#startPanel [data-do=continue]').first().waitFor({state:'visible'});
  await page.reload();
  await button('continue');
  await notice('#objective','The last sowing');
  await view('');
  const moved=await page.evaluate(({x,z})=>Math.hypot(__exile.p.x-x,__exile.p.z-z),from);
  assert(moved>1.3,'reloaded character remains at the new position');
  const studied=await page.evaluate(()=>[__exile.w.tech,__exile.p.skills,__exile.p.bag.stone]);
  assert.deepEqual(studied,[['kiln','weaving'],['boatman'],0]);
  // Face away, sight the objective and pause to read it. Walking forward
  // must follow the marker even when the rider still faces the old way.
  for(const mounted of [true,false]){
    if(mounted){
      await page.keyboard.press('h');
      await page.waitForFunction(()=>{
        const {x,z,horse,horseDue}=__exile.p;
        return !horseDue&&Math.hypot(x-horse.x,z-horse.z)<=4.5;
      });
    }
    await page.keyboard.press('g');
    await page.waitForFunction(value=>__exile.p.mounted===value,mounted);
    const opposed=()=>Math.cos(__exile.control.yaw-__exile.p.yaw)<-.8;
    await page.keyboard.down('s');
    try {await page.waitForFunction(opposed);} finally {await page.keyboard.up('s');}
    await page.keyboard.press('r');
    await page.waitForTimeout(1250);
    const heading=await page.evaluate(()=>__exile.control.yaw);
    assert.ok(await page.evaluate(opposed),'traveller still faces away from the objective');
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(()=>Math.cos(__exile.control.yaw-__exile.p.yaw)>.99);
    } finally {
      await page.keyboard.up('w');
    }
    const error=await page.evaluate(yaw=>Math.acos(Math.cos(__exile.control.yaw-yaw))*180/Math.PI,heading);
    assert.ok(error<1,(mounted?'Riding':'Walking')+' forward changed the selected bearing by '+error+' degrees');
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:browser.version(),graphics,views,moved,studied,restored:true}));
} finally {
  await browser.close();
}
