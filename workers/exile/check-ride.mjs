// Drive the trip with ordinary controls. check-tutorial.mjs tests the
// three-slot storage boundary separately. Local static server only.
// PLAYWRIGHT=$PWD/lab node workers/exile/check-ride.mjs chromium http://127.0.0.1:4563 unity keyboard
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [engine='chromium',address='http://127.0.0.1:4563',renderer='map',device='keyboard']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
assert(['unity','three','map'].includes(renderer));
assert(['touch','keyboard'].includes(device));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
const touch=device==='touch',small={width:360,height:660},wide={width:660,height:360};
try{
  const page=await browser.newPage({viewport:touch?small:{width:1360,height:768},hasTouch:touch,
    isMobile:touch&&engine!=='firefox',deviceScaleFactor:1,serviceWorkers:'block'});
  const input=touch&&engine==='chromium'?await page.context().newCDPSession(page):null;
  const errors=[];
  page.setDefaultTimeout(19000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,route=>route.request().url().startsWith(origin+'/')&&route.request().method()==='GET'?
    route.continue():route.fulfill({status:204}));
  const at=name=>page.locator('#ride[data-stage="'+name+'"]').waitFor();
  const control=value=>page.locator('button[data-do=ride][data-value="'+value+'"]:visible').first();
  const press=value=>touch?control(value).tap():control(value).click();
  const key=value=>page.keyboard.press(value);
  const use=async (command,value,next)=>{
    await (touch?press(value):key(command));
    await at(next);
  };
  const body=()=>page.locator('#ride .errandSheet').innerText();
  async function drawing(){
    if(renderer==='unity')await page.waitForFunction(()=>document.getElementById('alderCanvas')?.style.visibility==='visible',null,{timeout:45000});
    else{
      assert.equal(await page.locator('#alderCanvas:visible').count(),0);
      assert.equal((await page.locator('#scene').getAttribute('aria-label')).includes('live map'),renderer==='map');
    }
  }
  async function fit(){
    const hidden=await page.evaluate(()=>{
      const sheet=document.querySelector('#ride .errandSheet'),bad=[];
      if(sheet.scrollWidth>sheet.clientWidth+2||sheet.scrollHeight>sheet.clientHeight+2)bad.push('scroll');
      for(const b of document.querySelectorAll('#ride button')){
        if(!b.getClientRects().length)continue;
        const {x,y,width,height}=b.getBoundingClientRect();
        if(y<0||x<0||y+height>innerHeight+1||x+width>innerWidth+1||Math.min(width,height)<44||
          !b.contains(document.elementFromPoint(x+width/2,y+height/2)))bad.push(b.dataset.value);
      }
      return bad;
    });
    assert.deepEqual(hidden,[]);
  }
  async function followTo(until){
    const stage={talk:'walk',market:'ride',handoff:'homeward'}[until];
    await page.locator('#ride[data-stage="'+stage+'"] .errandCue[hidden]').waitFor({state:'attached'});
    assert.equal(await page.locator('.errandSheet').isVisible(),false);
    if(stage!=='walk'){
      await page.locator('.errandAnchor .roadArrow').waitFor();
      assert.equal(await page.locator('.errandPin:visible').count(),0,'no moving target on the road');
    }
    await at(until);
    assert.equal(await page.locator('#ride .roadArrow:visible').count(),0,'the arrow disappears in town');
  }
  async function travel(until,arm=false){
    if(!touch){
      // Start holding before R. Losing that key here leaves a prompt to
      // hold a key the player is already pressing, then loses the route.
      await page.keyboard.down('w');
      try{
        if(arm)await key('r');
        await followTo(until);
      }finally{await page.keyboard.up('w');}
    }else{
      const cue=()=>page.locator('#ride #stick').evaluate(el=>getComputedStyle(el,'::before').content!=='none');
      if(arm){
        assert(!await cue(),'Face the road before pushing forward');
        await press('orient');
      }
      assert(await cue(),'the stick should now point the way');
      const stick=await page.locator('#ride #stick').boundingBox();
      const x=Math.round(stick.x+stick.width/2),y=Math.round(stick.y+stick.height/2);
      if(input){
        const move=(type,dy)=>input.send('Input.dispatchTouchEvent',
          {type,touchPoints:dy===null?[]:[{x,y:y+dy,id:1}]});
        await move('touchStart',0);
        try{await move('touchMove',-56);await followTo(until);}
        finally{await move('touchEnd',null);}
      }else{
        // Other engines have native taps but Playwright has no touch drag.
        await page.mouse.move(x,y);await page.mouse.down();
        try{await page.mouse.move(x,y-56,{steps:5});await followTo(until);}
        finally{await page.mouse.up();}
      }
    }
    await fit();
  }
  await page.goto(origin+'/exile/?labRunSource=agent&'+(renderer==='map'?'atlas=1':'renderer='+renderer));
  await drawing();
  await press('start');await at('walk');await drawing();await fit();
  assert.equal(await page.locator('#hud:visible,#panel:visible,#opening:visible').count(),0);
  await travel('talk');
  await use('e','talk','mara');await fit();
  await use('1','accept','call');
  if(!touch){await key('e');await at('call');} // E cannot substitute for a whistle.
  await use('h','whistle','mount');
  await use('g','mount','face');
  await travel('market',true);
  await use('e','arrive','offer');await drawing();await fit();
  assert.match(await body(),/19 crowns/);
  await use('2','five','choice');
  assert.match(await body(),/1 short/);
  assert.equal(await page.locator('.stockRow .short').count(),1);
  if(touch)await page.setViewportSize(wide);
  await fit();
  if(touch)await page.waitForTimeout(350);
  await use('2','keep','result');
  assert.match(await body(),/0 rope/);
  assert.match(await body(),/1 crown\b/);
  await fit();
  assert(await control('direct').isVisible(),'a finish without a second trip must be offered');
  assert.match(await control('direct').innerText(),/Skip ride/);
  assert.match(await body(),/10:01 → 10:45/);
  await press('return');await at('homeward');
  // On the optional ride home, pick the destination just as in the
  // campaign. An accidental press at the current stop can't send us away.
  const map=page.locator('#rideBook[data-page=map]:visible');
  await map.waitFor({timeout:3000});
  assert.match(await map.innerText(),/Mara/);
  assert.equal(await control('hill').getAttribute('aria-pressed'),'true');
  await press('hill');
  assert.equal(await control('follow').count(),0);
  await press('camp');
  assert.equal(await control('camp').getAttribute('aria-pressed'),'true');
  assert.equal((await control('follow').innerText()).trim(),'Set route');
  await press('follow');
  await map.waitFor({state:'hidden'});
  await travel('handoff');
  await use('e','deliver','home');await drawing();await fit();
  assert.match(await body(),/Gave Mara\s+4 barley/);
  assert.match(await body(),/10:45/);
  assert.match(await body(),/fifth sack/);
  assert.match(await body(),/1 crown\s*left/);
  const care=page.locator('.errandFeed');
  await (touch?care.tap():care.click());
  await page.locator('#rideBook[data-page=pack]').waitFor();
  assert.match(await control('feed').innerText(),/Feed horse · 1 barley/);
  assert.doesNotMatch(await page.locator('#rideBook .packItem').innerText(),/Food.*→/,
    'feeding the horse must not promise a meal for the player');
  await press('feed');
  await page.locator('#ride .speech').filter({hasText:/sixth/}).waitFor();
  await fit();
  assert.match(await body(),/Horse\s+1 barley/);
  assert.equal(await care.count(),0);
  await press('pack');await page.locator('#rideBook[data-page=pack]').waitFor();
  assert.equal(await control('feed').count(),0);
  await key('Escape');await at('home');
  await press('chapter2');await at('offer');
  await use('2','five','choice');
  await page.waitForTimeout(350); // two separate taps on overlapping rows
  await use('1','sell','result');
  assert.match(await body(),/sack you sold back/i);
  assert.match(await body(),/3 rope/);assert.match(await body(),/Last try/);await fit();
  if(touch){await page.setViewportSize(small);await fit();}
  await key('Escape');await at('parts');await fit();
  await key('Escape');await at('result');
  await press('return');await at('homeward');
  assert.equal(await map.count(),0,'the map introduction runs once');
  assert.match(await control('direct').innerText(),/Arrive 10:45/);
  await press('direct');await at('home');
  await fit();
  assert.match(await body(),/10:45/);
  assert.match(await body(),/Dena’s shift/);
  // A purchase which leaves enough grain should not ask the player to
  // confirm a non-decision. The fourth sack costs fifteen in total.
  await press('chapter2');await at('offer');
  await use('1','four','result');
  assert.match(await body(),/breakfast.*straw for rope/i);
  assert.match(await body(),/5 crowns/);assert.match(await body(),/3 rope/);
  assert.match(await body(),/Last try/);await fit();
  await page.waitForTimeout(350);await press('direct');await at('home');
  assert.match(await body(),/10:45/);
  assert.match(await body(),/My mare/);
  assert.match(await body(),/5 crowns\s*left/);
  await fit();await press('finish');
  await page.locator('#opening[data-step=origin]').waitFor();
  assert.equal(await page.locator('#ride').count(),0);
  assert.equal(await page.locator('#hud #touchArea').count(),1);
  assert.deepEqual(errors,[]);
  console.log(engine,renderer,input?'touch drag':touch?'taps + pointer drag':device,
    'camp, whistle, mount, road, market, ride home, replay, shortcut and traveller selection passed');
}finally{await browser.close();}
