// Two independent first trips after Mara's errand. Stop at the turn that
// stranded each player, then use only forward. No fixtures or teleports.
// PLAYWRIGHT=$PWD/lab node workers/exile/check-crossing.mjs chromium http://127.0.0.1:4563 unity touch
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const [engine='chromium',address='http://127.0.0.1:4563',renderer='map',device='keyboard',world]=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
assert(['unity','three','map'].includes(renderer));
assert(['touch','keyboard'].includes(device));
const touch=device==='touch',seed=Number(world||(touch?3170027960:3104153668));
const npc=touch?'nell':'sefa',name=touch?'Nell':'Safiye';
const pw=createRequire(resolve(process.env.PLAYWRIGHT||resolve(import.meta.dirname,'../../lab'),'package.json'))('playwright');
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1440,height:808},
    isMobile:touch&&engine!=='firefox',hasTouch:touch,deviceScaleFactor:1,serviceWorkers:'block'});
  const input=touch&&engine==='chromium'?await page.context().newCDPSession(page):null;
  const errors=[];
  page.setDefaultTimeout(45000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
    r.continue():r.fulfill({status:204}));
  const button=(id,value)=>page.locator('button[data-do="'+id+'"]'+(value?'[data-value="'+value+'"]':'')+':visible').first();
  const press=b=>touch?b.tap():b.click();
  const action=(key,id,value)=>touch?press(button(id,value)):page.keyboard.press(key);
  const reading=()=>page.evaluate(()=>{
    const {w,p,control,choices}=window.__exile;
    return {seed:w.seed,tick:w.tick,x:p.x,z:p.z,mounted:p.mounted,swimming:p.swimming,
      following:control.following,label:choices[0]?.label};
  });
  async function forward(until){
    if(!touch){
      await page.keyboard.down('w');
      try{await until();}finally{await page.keyboard.up('w');}
      return;
    }
    const box=await page.locator('#stick').boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2;
    if(input){
      const dispatch=(type,delta)=>input.send('Input.dispatchTouchEvent',
        {type,touchPoints:delta===null?[]:[{x,y:y+delta,id:1}]});
      await dispatch('touchStart',0);
      try{await dispatch('touchMove',-70);await until();}finally{await dispatch('touchEnd',null);}
    }else{
      await page.mouse.move(x,y);await page.mouse.down();
      try{await page.mouse.move(x,y-70,{steps:5});await until();}finally{await page.mouse.up();}
    }
  }
  await page.goto(origin+'/exile/?labRunSource=agent&debug=1&'+(renderer==='map'?'atlas=1':'renderer='+renderer));
  await page.waitForFunction(()=>document.getElementById('loading')?.hidden);
  if(renderer==='unity')await page.waitForFunction(()=>document.getElementById('alderCanvas')?.style.visibility==='visible');
  else assert.equal((await page.locator('#scene').getAttribute('aria-label')).includes('live map'),renderer==='map');
  await press(button('new'));await press(button('title','world'));
  await page.fill('#seed',String(seed));await press(button('begin'));
  await button('use').filter({hasText:'Mara'}).waitFor();
  await action('e','use');
  await press(page.locator('#panel .choices button:visible').filter({hasText:touch?/seven sacks/i:/sealed case/i}));
  await page.waitForFunction(()=>!!__exile.p.story.opening);
  await press(button('close'));
  await page.waitForFunction(()=>!__exile.panel&&__exile.w.tick>=__exile.p.until);
  await action('g','fire','mount');
  await page.waitForFunction(()=>__exile.p.mounted);
  await action('r','fire','orient');
  const start=await reading();
  assert.equal(start.seed,seed);assert.ok(start.following);
  await forward(()=>page.waitForFunction(max=>{
    const d=Number(document.getElementById('objective').innerText.match(/(\d+)\s*m\b/)?.[1]);
    return (d>0&&d<=max)||__exile.p.swimming;
  },touch?263:82));
  await page.waitForFunction(()=>__exile.p.speed===0||__exile.p.swimming);
  const pause=await reading();
  assert.ok(pause.mounted&&!pause.swimming,JSON.stringify(pause));
  await page.waitForFunction(tick=>__exile.w.tick>=tick+10,pause.tick);
  const still=await reading();
  assert.equal(still.x,pause.x);assert.equal(still.z,pause.z);
  // Checking a skill en route to Reed Marsh left a rider steering straight
  // past the stall. Keep a chosen route through reading, never a held input.
  assert.ok(still.following);
  await press(button('panel','skills'));
  await page.locator('#panel[data-page=skills]').waitFor();
  await press(page.locator('#panel .folioNav [data-value=pack]:visible'));
  await page.locator('#panel[data-page=pack]').waitFor();
  await press(button('close'));
  await page.waitForFunction(t=>!__exile.panel&&__exile.w.tick>=t+7,still.tick);
  const back=await reading();
  assert.equal(back.x,pause.x);assert.equal(back.z,pause.z);
  assert.ok(back.following,'checking Skills and Pack forgot the chosen road');
  const guiding=()=>page.locator('#hud #stick').evaluate(el=>getComputedStyle(el,'::before').content!=='none');
  if(touch)assert(await guiding(),'the same forward cue from practice should resume');
  await forward(()=>page.waitForFunction(npc=>{
    const {p,choices,control}=__exile;
    return p.swimming||!p.mounted||(!control.following&&choices.some(c=>c.npc===npc));
  },npc,{timeout:75000}));
  const arrival=await reading();
  assert.ok(arrival.mounted&&!arrival.swimming,JSON.stringify({pause,arrival}));
  assert.match(arrival.label,new RegExp('Talk to '+name));
  if(touch)assert(!await guiding(),'stop inviting forward input at the destination');
  await action('e','use');
  await page.locator('#panel:visible').filter({hasText:name}).waitFor();
  assert.deepEqual(errors,[]);
  console.log(engine,renderer,device,seed,'paused',pause.tick,'reached',name,arrival.tick,'on horseback');
}finally{await browser.close();}
