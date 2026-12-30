// Keep the craft result clear of navigation even when a household worker
// settles a pending advance a few frames after the field animation ends.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='chromium',base='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(base);
assert(['localhost','127.0.0.1'].includes(hostname));
const browser=await pw[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:568,height:320},hasTouch:true,isMobile:engine!=='firefox',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.route(/^https?:/,r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():r.fulfill({status:204}));
  const panel=page.locator('#panel:visible');
  const tap=async selector=>page.locator(selector+':visible').first().tap();
  await page.goto(origin+'/exile/?atlas=1&debug=1&labRunSource=agent');
  await tap('[data-do=new]');
  await page.fill('#travellerName','Rowan');
  await tap('[data-do=title][data-value=world]');
  await page.fill('#seed','2');
  await tap('[data-do=begin]');
  await page.evaluate(()=>document.documentElement.style.setProperty('--text','1.18'));
  await tap('#quick [data-value=pack]');
  await tap('#panel .subTabs [data-value=craft]');
  await page.waitForTimeout(350);
  await panel.locator('.toolRow[data-value=bread]').tap();
  await page.waitForTimeout(360);
  await page.evaluate(async()=>{
    const {Household}=await import('/exile/frontier/household-client.js');
    const schedule=Household.prototype.afterUpdate;
    Household.prototype.afterUpdate=function(draw){
      Household.prototype.afterUpdate=schedule;
      schedule.call(this,()=>setTimeout(()=>{window.receiptDelayed=true;draw();},280));
    };
  });
  await panel.locator('[data-project=bread]').getByRole('button',{name:'Make',exact:true}).first().tap();
  await page.waitForFunction(()=>window.receiptDelayed&&__exile.p.stats.craft===1);
  await panel.waitFor();
  const alert=page.locator('#alert:visible');
  assert.match(await alert.innerText(),/Made 2.*flatbread/);
  for(const [width,height] of [[568,320],[320,568]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    const info=await alert.evaluate(a=>{
      const {top,left,right,bottom}=a.getBoundingClientRect();
      const nav=document.querySelector('#panel .folioNav').getBoundingClientRect();
      const overlap=Array.from(document.querySelectorAll('#panel button')).filter(b=>{
        const r=b.getBoundingClientRect();
        return r.width>0&&r.height>0&&r.right>left+1&&r.left<right-1&&r.bottom>top+1&&r.top<bottom-1&&b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      }).map(b=>b.innerText||b.title);
      return {top,bottom,nav:nav.top,overlap};
    });
    console.log(engine,width,info);
    assert(info.top>=0&&info.bottom<=info.nav+1,'The finished recipe must leave the bottom tabs visible');
    assert.deepEqual(info.overlap,[],'The next controls must remain readable');
  }
  await tap('#panel .folioNav [data-value=skills]');
  await page.locator('#panel[data-page=skills]').waitFor();
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
