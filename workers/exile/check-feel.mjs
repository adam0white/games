// Real local game and camera. Put three stationary opponents on an open
// stretch of road so a moving AI cannot mask a change of framing.
import assert from 'node:assert/strict';
import pw from './browsers.mjs';

const [engine='chromium',address='http://127.0.0.1:4563']=process.argv.slice(2);
const {origin,hostname}=new URL(address);
assert(['localhost','127.0.0.1'].includes(hostname));
assert(['chromium','webkit'].includes(engine));
const browser=await pw[engine].launch(engine==='chromium'?{channel:'chromium',args:['--enable-gpu','--enable-webgl']}:{});
try{
  for(const phone of [false,true]){
    const errors=[];
    const viewport=phone?{width:390,height:780}:{width:1084,height:676};
    const page=await browser.newPage({viewport,isMobile:phone,hasTouch:phone,deviceScaleFactor:1,
      reducedMotion:phone?'reduce':'no-preference'});
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.fulfill({status:204}));
    const button=async(id,v)=>{
      const q=page.locator('[data-do="'+id+'"]'+(v?'[data-value="'+v+'"]':'')).filter({visible:true}).first();
      await(phone?q.tap():q.click());
    };
    await page.goto(origin+'/exile/?debug=1&fixture=1&renderer=three&labRunSource=agent');
    await button('new');await button('title','world');await button('difficulty','road');
    await page.locator('#seed').fill('42');
    await button('begin');
    await page.waitForFunction(()=>window.__exile?.playing);
    await page.evaluate(async phone=>{
      const {w,p,view,control}=window.__exile;
      const {floorAt}=await import('/exile/frontier/valley.js');
      const {spawnFoe}=await import('/exile/frontier/combat.js');
      Object.assign(p,{x:-118,z:63,yaw:0});
      w.enemies=[];
      for(const [x,z,kind] of [[-2,-1,'raider'],[phone?2.1:3.7,-1,'captain'],[.3,-3,'archer']]){
        const e=spawnFoe(w,kind,p.x+x,p.z+z);
        e.until=w.tick+4000;e.since=w.tick;e.yaw=Math.PI+Math.atan2(x,-z);
      }
      view.reset();control.align(0);
      window.frameInfo=()=>{
        const cursor=document.querySelector('#cursor'),rect=cursor.getBoundingClientRect();
        return {tick:w.tick,guard:p.block,target:control.target,actor:w.enemies[2].id,
          fov:view.camera.fov,sight:cursor.hidden?null:[rect.x+rect.width/2,rect.y+rect.height/2],
          points:w.enemies.map(e=>{
            const pt=view.project(e.x,floorAt(w,e.x,e.z)+1.03,e.z);
            return [Math.round(pt.x),Math.round(pt.y),pt.visible];
          })};
      };
    },phone);
    const tick=async n=>page.waitForFunction(t=>window.__exile.w.tick>=t,await page.evaluate(()=>window.__exile.w.tick)+n);
    const frame=()=>page.evaluate(()=>window.frameInfo());
    await tick(6);
    const idle=await frame();
    assert.ok(idle.points[1][2]&&idle.points[2][2]);
    if(!phone)assert.ok(idle.points[0][2]);
    await page.evaluate(()=>{
      const {w,p}=window.__exile;
      w.enemies.slice(0,2).forEach((e,i)=>{
        e.attack={target:p.id,at:w.tick+60,damage:i?20:8,yaw:e.yaw};
      });
    });
    await page.waitForFunction(()=>{
      const {w}=window.__exile;
      const text=document.querySelector('#instrument .threat')?.textContent;
      const time=(Math.ceil((w.enemies[1].attack.at-w.tick)/2)/10).toFixed(1);
      return text?.includes('Right · '+time+'s');
    });
    const guard=async down=>{
      if(phone)await page.locator('[data-hold=guard]').dispatchEvent(down?'pointerdown':'pointerup',
        {pointerType:'touch',pointerId:73,buttons:down?1:0});
      else if(down){await page.mouse.move(525,395);await page.mouse.down({button:'right'});}
      else await page.mouse.up({button:'right'});
    };
    await guard(true);await tick(9);
    const raised=await frame();
    assert.ok(raised.guard);
    assert.deepEqual(raised.points,idle.points,'guard must keep both flanks in frame');
    assert.equal(raised.sight,null);
    if(phone)assert.ok(await page.locator('.threat.covered').count());
    await page.evaluate(()=>{for(const e of window.__exile.w.enemies)e.attack=null;});
    if(!phone){
      await page.mouse.click(525,395);
      await tick(15);
      const attacks=await page.evaluate(()=>{
        const {p,w}=window.__exile;
        return w.events.filter(e=>e.kind==='swing'&&e.actor===p.id).length;
      });
      assert.equal(attacks,1,'one left click while holding the right button');
      assert.ok((await frame()).guard,'guard resumes until the right button is released');
    }
    await guard(false);
    await page.waitForFunction(()=>!window.__exile.p.block);
    if(phone)await page.touchscreen.tap(...idle.points[2].slice(0,2));
    else await page.keyboard.press('Tab');
    await tick(6);
    const facing=await frame();
    assert.equal(facing.target,idle.actor);
    assert.equal(facing.fov,idle.fov);
    if(phone){
      const scene=page.locator('#scene');
      for(const [type,x] of [['pointerdown',230],['pointermove',260],['pointerup',260]]){
        await scene.dispatchEvent(type,{pointerId:44,pointerType:'touch',clientX:x,clientY:380});
      }
      assert.ok(await page.evaluate(()=>window.__exile.control.yaw>.2),'a drag releases and turns');
    }else{
      await page.keyboard.press('Escape');
      await page.waitForFunction(()=>!!window.__exile.panel);
      await page.keyboard.press('Escape');
    }
    assert.equal((await frame()).target,null);
    // A witnessed windup outside the frame can be faced deliberately.
    // No automatic turn, attack or pass through the rear of the player.
    await page.evaluate(()=>{
      const {w,p,control}=window.__exile;
      control.align(Math.PI);
      w.enemies[2].attack={target:p.id,at:w.tick+300,damage:9,yaw:w.enemies[2].yaw};
      window.headings=[];
      requestAnimationFrame(function sample(){
        if(!window.headings)return;
        window.headings.push(control.yaw);
        requestAnimationFrame(sample);
      });
    });
    await tick(5);
    assert.equal((await frame()).target,null);
    assert.ok(await page.evaluate(()=>Math.abs(window.__exile.control.yaw)>3.1));
    const face=()=>phone?button('fire','lock'):page.keyboard.press('Tab');
    if(phone)await page.waitForFunction(()=>document.querySelector('[data-value=lock].offscreen'));
    await face();
    await page.waitForFunction(()=>window.__exile.control.target===window.__exile.w.enemies[2].id);
    if(phone)await page.waitForFunction(()=>document.querySelector('[data-value=lock][aria-pressed=true]'));
    const headings=await page.evaluate(()=>{
      const {w,p}=window.__exile;
      w.enemies[2].attack=null;
      const path=window.headings;window.headings=null;
      return {path,striking:!!p.attack};
    });
    assert(!headings.striking);
    for(let i=1;i<headings.path.length;i++){
      const a=headings.path[i]-headings.path[i-1];
      assert.ok(Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<=.201,'bounded bearing per frame');
    }
    await face();
    assert.equal((await frame()).target,null);
    // Reset clearance after turning past a tree. Compare the same heading
    // and camera obstruction as at the start of this fixture.
    await page.evaluate(()=>{window.__exile.control.align(0);window.__exile.view.reset();});
    await page.keyboard.press('f');
    await guard(true);await tick(10);
    const aim=await frame();
    assert.deepEqual(aim.sight,aim.points[2].slice(0,2),'the sight belongs on the opponent');
    if(phone)assert.deepEqual(aim.points,idle.points,'reduced motion holds the lens still');
    else assert.ok(aim.fov<idle.fov-10);
    if(phone)await page.locator('[data-hold=strike]').tap();
    else await page.keyboard.press('j');
    assert.equal(await page.evaluate(()=>window.__exile.p.attack?.focus),idle.actor);
    await guard(false);
    // Advance within one browser turn so refresh rate cannot move the press
    // outside the two remaining ticks. Release steering before the roll.
    const roll=await page.evaluate(async phone=>{
      const {w,p,control}=window.__exile;
      const {tick,command}=await import('/exile/frontier/simulation.js');
      const {intent}=await import('/exile/frontier/mechanics.js');
      while(w.tick<p.until)tick(w);
      if(!command(w,p.id,{kind:'strike',yaw:0}).ok)throw Error('failed to start the recovery check');
      const end=p.until;
      while(w.tick<end-2)tick(w);
      control.align(phone?0:.48);
      const point=(selector,type,id,x,y)=>document.querySelector(selector).dispatchEvent(
        new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:id,clientX:x,clientY:y}));
      const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
      if(phone){point('#touchArea','pointerdown',5,20,600);point('#touchArea','pointermove',5,81,581);}
      else{key('KeyD',true);key('KeyW',true);}
      const move=intent(control.read(w,p,.05,true));
      if(phone){
        point('[data-hold=roll]','pointerdown',6,280,740);
        point('[data-hold=roll]','pointerup',6,280,740);
        point('#touchArea','pointerup',5,81,581);
      }else{key('Space',true);key('Space',false);key('KeyD',false);key('KeyW',false);}
      while(w.tick<=end)tick(w,{[p.id]:control.read(w,p,.05,true)});
      return {end,since:p.since,motion:p.motion,move:Math.atan2(move.x,-move.z),roll:Math.atan2(p.dodgeX,-p.dodgeZ)};
    },phone);
    const bearing=phone?Math.atan2(61,19):.48+Math.PI/4;
    assert.equal(roll.motion,'roll');
    assert.equal(roll.since,roll.end);
    assert.ok(Math.abs(roll.move-bearing)<1e-6&&Math.abs(roll.roll-bearing)<1e-6);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,viewport,idle:idle.fov,guard:raised.fov,bow:aim.fov,reticle:aim.sight}));
    await page.close();
  }
}finally{await browser.close();}
