// Turn past Mara, take the sealed case, then look for Safiye at Toll Fort.
// Keep the contact and distance on the objective even when a pin won't fit.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const pw=createRequire(process.env.PLAYWRIGHT?resolve(process.env.PLAYWRIGHT,'package.json'):import.meta.url)('playwright');
const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  const page=await browser.newPage({viewport:{width:375,height:667},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')||/^(blob|data):/.test(r.request().url())?r.continue():r.abort());
  await page.goto(origin+'/exile/?debug=1&labRunSource=agent&renderer=three');
  const press=text=>page.getByText(text,{exact:true}).filter({visible:true}).first().tap();
  await press('Begin your exile');
  await press('Choose a valley');
  await page.fill('#seed','87201');
  await press('Enter Greywood');
  const talk=page.locator('#hud [data-do=use]').filter({hasText:'Mara'});
  await talk.waitFor();
  async function check(npc,width,height,scale=1){
    await page.setViewportSize({width,height});
    await page.evaluate(scale=>document.documentElement.style.setProperty('--text',scale),scale);
    await page.waitForTimeout(360);
    const report=await page.evaluate(async npc=>{
      const {bearing,floorAt}=await import('/exile/frontier/valley.js');
      const {residentSpot}=await import('/exile/frontier/economy.js');
      const {control,p,w,view}=__exile;
      const road=npc!=='mara',heading=bearing(p,residentSpot(w,npc)),blocked=[],visible=[];
      const box=id=>document.getElementById(id).getBoundingClientRect();
      function read(facing=false){
        const areas=['objective','location','status','quick','instrument','actions','touchButtons','stick'].map(box);
        if(!road)areas.push(box('compass'));
        for(const label of document.querySelectorAll('#pinOverlay .person'))areas.push(label.getBoundingClientRect());
        const pin=document.querySelector(road?'#compass .roadArrow':'#pinOverlay .quest');
        if(road&&(document.querySelectorAll('#compass .roadArrow').length!==1||document.querySelector('#pinOverlay .waypoint,#compass b')))
          throw Error('The open road needs one arrow and no projected target.');
        if(facing&&!road){
          // A marker that only fits when turning away leaves the contact
          // unmarked on arrival. Check the projection while facing Mara.
          const q=residentSpot(w,npc),head=view.project(q.x,floorAt(w,q.x,q.z)+1.83,q.z);
          const r=pin?.getBoundingClientRect();
          if(!r||r.width<10||r.height<10||Math.abs((r.left+r.right)/2-head.x)>2||r.bottom>head.y)
            throw Error('Face Mara to see her marker above her head.');
        }
        if(!pin)return;
        const {left,right,top,bottom}=pin.getBoundingClientRect();
        if(left<0||right>innerWidth||top<0||bottom>innerHeight||
          areas.some(q=>q.width&&q.height&&left<q.right&&right>q.left&&top<q.bottom&&bottom>q.top))
          blocked.push([left,right,top,bottom].map(Math.round));
        else visible.push(Math.round(left));
      }
      read();
      for(const offset of [.75,.62,.52,.34,.23,.14,0,-.12,-.2,-.24,-.32,-.47,-.62,-.7,-.75,...(road?[2.5,-2.5]:[])]){
        control.align(heading+offset);
        await new Promise(resolve=>setTimeout(resolve,145));
        read(offset===0);
      }
      const span=document.querySelector('#objective .range');
      return {blocked,visible,goal:document.querySelector('#objective').innerText,rangeLines:span?.getClientRects().length};
    },npc);
    console.log(engine,npc,width,height,scale,report);
    assert.match(report.goal,npc==='mara'?/Greywood Camp.*\d+ m/:/Toll Fort.*\d+ m/);
    assert.match(report.goal,npc==='mara'?/Mara/:/Safiye/,'the contact remains visible when the instruction is folded');
    if(npc!=='mara'){
      assert.equal(report.goal.match(/toll fort/gi)?.length,1,'name the destination once');
      assert.equal(new Set(report.visible).size,1,'the arrow stays put while turning');
    }
    assert.equal(report.rangeLines,1,'keep the number and metre together');
    assert.deepEqual(report.blocked,[],'no partial or covered waypoint');
    assert(report.visible.length,'the waypoint can be seen in the open valley');
  }
  await check('mara',320,568,1.18);
  await check('mara',568,320,1.18);
  await check('mara',667,375);
  await check('mara',375,667);
  await talk.tap();
  await press('Keep the sealed case');
  await press('Leave');
  await page.locator('#objective').filter({hasText:'Toll Fort'}).waitFor();
  const roadSign=page.locator('#compass .roadArrow,#compass b,#pinOverlay .waypoint');
  assert.equal(await roadSign.count(),0,'no road marker in Greywood');
  await page.locator('#hud [data-value=orient]').tap();
  await page.keyboard.down('w');
  try{
    await page.locator('#location').filter({hasText:'Bell Ferry'}).waitFor();
    assert.equal(await roadSign.count(),0,'no road marker while passing through Bell Ferry');
    await page.waitForFunction(()=>__exile.p.z< -18);
  }finally{await page.keyboard.up('w');}
  for(const size of [[375,667],[667,375],[320,568],[320,568,1.18],[568,320,1.18],[1280,756]])await check('sefa',...size);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
