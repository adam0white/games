// Exercise native mouse capture first. Also force denial and a late reply.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';
const [engine='chromium',base='http://127.0.0.1:4563',renderer='three']=process.argv.slice(2);
const {origin,hostname}=new URL(base);
assert(['127.0.0.1','localhost'].includes(hostname));
assert(['chromium','webkit','firefox'].includes(engine));
assert(['three','unity'].includes(renderer));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  const page=await browser.newPage({viewport:{width:1100,height:700},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(30000);
  await page.route(/^https?:/,r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?
    r.continue():r.fulfill({status:204}));
  const key=page.keyboard;
  const hit=s=>page.locator(s+':visible').first().click();
  await page.goto(origin+'/exile/?debug=1&fixture=1&labRunSource=agent&renderer='+renderer);
  await hit('[data-do=new]');await hit('[data-do=title][data-value=world]');
  await hit('[data-do=difficulty][data-value=road]');
  await page.fill('#seed','42');
  await hit('[data-do=begin]');
  const field=async()=>{
    await page.waitForFunction(()=>window.__exile?.playing&&__exile.ready&&!__exile.panel);
    await page.locator('#scene').focus();
  };
  await field();
  if(renderer==='unity'){
    await page.waitForFunction(()=>__exile.view.engine==='unity'&&__exile.view.unity.frames>=5);
    await page.locator('#alderCanvas:visible').waitFor();
  }
  assert.equal(await page.evaluate(()=>__exile.view.engine),renderer);
  const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const free=async()=>{await frame();assert(await page.evaluate(()=>!document.pointerLockElement));};
  assert(!await page.evaluate(()=>__exile.view.atlas),'requires 3D');
  const scene=page.locator('#scene');
  assert.match(await scene.getAttribute('aria-label'),/Alt.*mouse look/i);
  await page.evaluate(()=>{
    window.mouseLog=[];
    for(const name of ['pointerlockchange','pointerlockerror'])document.addEventListener(name,()=>mouseLog.push(
      name==='pointerlockerror'?'denied':document.pointerLockElement?'in':'out'));
  });
  await key.press('Alt+KeyQ');await key.press('Control+Alt');await free();
  const drag=async()=>{
    const start=await page.evaluate(()=>__exile.control.yaw);
    await page.mouse.move(440,345);await page.mouse.down();
    await page.mouse.move(541,345,{steps:5});await page.mouse.up();
    await page.waitForFunction(a=>Math.abs(__exile.control.yaw-a)>.02,start);
  };
  await key.down('Alt');await drag();await key.up('Alt');await free();
  await page.mouse.down();await page.mouse.move(567,345);
  await key.press('Alt');await page.mouse.up();await free();
  await key.down('Alt');await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await key.up('Alt');
  await free();
  assert.deepEqual(await page.evaluate(()=>mouseLog),[]);
  // Solo play pauses on focus loss. Return to the field for the next tap.
  if(await page.evaluate(()=>__exile.panel==='pause'))await key.press('Escape');
  await field();
  if(await scene.evaluate(c=>!!c.requestPointerLock)){
    await key.press('Alt');
    await page.waitForFunction(()=>mouseLog.length>0);
    const events=await page.evaluate(()=>mouseLog);
    if(events[0]==='in'){
      const locked=()=>page.waitForFunction(()=>document.pointerLockElement===document.getElementById('scene'));
      await locked();
      const angle=await page.evaluate(()=>__exile.control.yaw);
      await page.mouse.move(552,340);await page.mouse.move(624,348,{steps:4});
      await page.waitForFunction(a=>Math.abs(__exile.control.yaw-a)>.02,angle);
      await key.press('Alt');await free();
      await key.press('y');await locked();
      await key.press('y');await free();
      await key.press('Alt');await locked();
      await key.press('b');
      await page.locator('#panel[data-page=pack]:visible').waitFor();
      await free();await key.press('Alt');await free();
      await key.press('Escape');await field();
      await key.press('Alt');await locked();await key.press('Escape');await free();
      console.log(engine,renderer,'native',await page.evaluate(()=>mouseLog));
    }else{
      assert.notEqual(engine,'chromium');
      console.log(engine,'native capture refused');
    }
  }else{
    assert.notEqual(engine,'chromium');
    console.log(engine,'native capture unavailable');
  }
  await field();
  await scene.evaluate(c=>{
    window.requests=0;
    c.requestPointerLock=()=>{requests++;return Promise.reject(new Error('unavailable'));};
  });
  await key.press('Alt');await free();
  await key.press('Alt');await free();
  assert.equal(await page.evaluate(()=>requests),2);
  await drag();await free();
  await scene.evaluate(c=>{
    let owner=null;
    Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>owner});
    const change=()=>document.dispatchEvent(new Event('pointerlockchange'));
    document.exitPointerLock=()=>{owner=null;change();};
    c.requestPointerLock=()=>{requests++;window.grant=()=>{owner=c;change();};};
  });
  await key.press('Alt');
  await key.press('b');
  await page.locator('#panel[data-page=pack]:visible').waitFor();
  await page.evaluate(()=>grant());
  await free();
  assert.equal(await page.evaluate(()=>requests),3);
  await key.press('Escape');await field();
  // A focused input without a panel must stop held movement, cancel a
  // pending capture and accept the next keys as text.
  await key.down('w');await key.down('k');await key.press('y');
  await page.evaluate(()=>{
    const input=document.createElement('input');
    input.id='lookText';document.body.append(input);input.focus();
    grant();
  });
  await key.type('bjy');await key.press('Alt');await free();
  assert.equal(await page.inputValue('#lookText'),'bjy');
  assert.equal(await page.evaluate(()=>requests),4);
  assert(await page.evaluate(()=>{
    const packet=__exile.control.read({}, {x:0,z:0,health:100},1/60,false);
    return packet.x===0&&packet.z===0&&!packet.block;
  }));
  await key.up('w');await key.up('k');
  await page.evaluate(()=>document.getElementById('lookText').remove());
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>__exile.view.engine),renderer);
  console.log(engine,'PASS shortcut, Alt-drag, focus loss, rejection, drag, retry and late grant after opening Pack');
}finally{await browser.close();}
