// Stage the last hit in an isolated world. Use the real controls, clock,
// inventory and renderer. A level-up on the same tick must not hide the drop.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const [engine='chromium',url='http://127.0.0.1:4563',view='map',device='touch']=process.argv.slice(2);
const {hostname,origin}=new URL(url);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
assert(['map','three','unity'].includes(view));
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium'}:{});
const touch=device==='touch',shots=process.env.SHOTS;
try{
  const page=await browser.newPage({viewport:touch?{width:360,height:680}:{width:1280,height:720},
    hasTouch:touch,isMobile:touch&&engine!=='firefox',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,140));});
  page.setDefaultTimeout(11000);
  const shot=name=>shots&&page.screenshot({path:shots+'/'+engine+'-'+view+'-'+device+'-'+name+'.png'});
  const press=b=>touch?b.tap():b.click();
  const button=id=>page.locator('button[data-do="'+id+'"]:visible').first();
  await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin&&r.request().method()==='GET'?r.continue():r.abort());
  await page.goto(origin+'/exile/?fixture=1&debug=1&labRunSource=agent&'+(view==='map'?'atlas=1':'renderer='+view)+(touch?'&touch=1':''));
  await press(button('new'));
  await press(page.locator('[data-do=title][data-value=world]'));
  await page.fill('#seed','87201');await press(button('begin'));
  await page.locator('#hud:visible').waitFor({timeout:45000});
  const alert=page.locator('#alert');
  const start=await page.evaluate(()=>{
    const {p,w,control,view}=__exile;
    const wolf=w.enemies.find(e=>e.kind==='wolf');
    w.enemies=[wolf];
    const home={x:p.x,z:p.z-38};
    Object.assign(wolf,home,{home,health:1,yaw:Math.PI,cooldown:w.tick+9999});
    p.xp=24;p.yaw=0;control.align(0);view.reset();
    return {wool:p.bag.wool||0,kills:p.stats.kills};
  });
  await page.waitForTimeout(300);
  await page.keyboard.press('Tab');
  assert.equal(await alert.textContent(),'No targets nearby.');
  await page.evaluate(()=>{
    const {p,w}=__exile;
    const home={x:p.x+.75,z:p.z-1.4};
    Object.assign(w.enemies[0],home,{home});
  });
  await page.waitForFunction(()=>document.querySelector('.marker.foe'));
  await page.keyboard.press('Tab');
  assert(await page.evaluate(()=>__exile.control.target));
  await shot('aim');
  await page.keyboard.press('j');
  await page.waitForFunction(()=>!__exile.w.enemies[0].health);
  await page.waitForTimeout(1150);
  await shot('fall');
  assert.match(await alert.textContent(),/Grey wolf defeated.*1 wool.*[Pp]ack/);
  assert.equal(await alert.locator('use[href="#item-wool"]').count(),1);
  if(touch)assert(await alert.evaluate(el=>{
    const a=el.getBoundingClientRect();
    return a.top>document.getElementById('objective').getBoundingClientRect().bottom&&a.bottom<innerHeight*.55;
  }),'award should clear the route, shortcuts and fallen foe');
  assert(!await page.evaluate(()=>__exile.control.target));
  assert.equal(await page.locator('.marker.foe').count(),0);
  await alert.filter({hasText:'Level 2'}).waitFor({timeout:7200});
  await page.waitForFunction(()=>__exile.w.tick-__exile.w.enemies[0].hitAt>=116);
  await shot('rest');
  const read=()=>page.evaluate(()=>{
    const {p,w,view}=__exile;
    const wolf=w.enemies[0];
    let visible=!!view.actors?.get(wolf.id)?.visible;
    if(view.atlas){
      // Count the grey fur after the light and vignette passes.
      const canvas=document.getElementById('mapCanvas')||document.getElementById('scene'),c=canvas.getContext('2d');
      const pt=view.project(wolf.x,null,wolf.z),d=canvas.width/canvas.clientWidth;
      const {data}=c.getImageData(pt.x*d-54,pt.y*d-45,108,70);
      let fur=0;
      for(let i=0;i<data.length;i+=4)if(Math.abs(data[i]-118)<6&&Math.abs(data[i+1]-131)<6&&Math.abs(data[i+2]-138)<6)fur++;
      visible=fur>5;
    }
    return {kills:p.stats.kills,wool:p.bag.wool,ticks:w.tick-wolf.hitAt,visible,
      mode:view.atlas?'map':view.engine==='unity'?'unity':'three'};
  });
  const end=await read();
  assert.equal(end.wool,start.wool+1);
  assert.equal(end.kills,start.kills+1);
  assert.equal(end.visible,true);
  assert.equal(end.mode,view);
  await page.keyboard.press('Tab');
  assert.equal(await alert.textContent(),'No targets nearby.');
  // Negative control. A confirmed loss must no longer draw an actor or
  // leave a patch of those same colours in the same place.
  await page.evaluate(()=>{const {w}=__exile;w.deceased=[w.enemies[0].id];});
  await page.waitForTimeout(300);
  assert.equal((await read()).visible,false);
  assert.deepEqual(errors,[]);
  console.log(engine,device,JSON.stringify({start,end}));
}finally{await browser.close();}
