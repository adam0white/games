import test from 'node:test';
import assert from 'node:assert/strict';
import {controls} from '../experiments/exile/frontier/input.js';
import {createWorld,addPlayer,command,tick} from '../experiments/exile/frontier/simulation.js';
import {chooseLeg,trialLeg} from '../experiments/exile/frontier/trial-road.js';
import {chooseMarker,playerGoal,roadReader} from '../experiments/exile/frontier/wayfinding.js';
import {carrierSpot,marker} from '../experiments/exile/frontier/wayfarers.js';
import {today} from '../experiments/exile/frontier/folio.js';
import {fieldGuide} from '../experiments/exile/frontier/front.js';
import {roadTalk} from '../experiments/exile/frontier/road-talk.js';
import {distance} from '../experiments/exile/frontier/valley.js';

function keepWalking(app){
  const button=roadTalk(app).match(/<button[^>]*>(?:(?!<button).)*?Keep walking<\/button>/)?.[0];
  assert.match(button,/data-do="pin"/);
  chooseMarker(app,button.match(/data-value="([^"]+)"/)[1]);
}

test('Keep walking picks up the moving teacher again after looking at another route',()=>{
  const w=createWorld({seed:1300040327,difficulty:'hearth'}),p=addPlayer(w,'p1'),c=w.carriers[0];
  w.tick=w.dayTime=c.trip.depart+40;
  const {x,z}=carrierSpot(w,c);
  Object.assign(p,{x,z:z+3});
  assert(command(w,p.id,{kind:'road',id:c.trade,day:w.day,action:'learn'}).ok);
  const app={w,p,pin:'road-hill',panel:{trade:c.trade,topic:'learn'}};
  keepWalking(app);
  const goal=playerGoal(app);
  assert.equal(goal.carrier,c.trade);
  const read=roadReader(app,goal);
  w.tick+=10;w.dayTime+=10;
  assert.deepEqual(read().point,carrierSpot(w,c));
  assert(command(w,p.id,{kind:'road',id:c.trade,day:w.day,action:'leave'}).ok);
  assert.equal(read(),null);
});

test('Face respects the latest choice between a walk and a challenge in the same valley',()=>{
  const w=createWorld({seed:1300040327,difficulty:'hearth'}),p=addPlayer(w,'p1'),c=w.carriers[0];
  const app={w,p,panel:{trade:c.trade,topic:'learn'}};
  const {x,z}=carrierSpot(w,c);
  Object.assign(p,{x,z:z+3});
  const challenge={kind:'trial',id:'relay'};
  assert(command(w,p.id,challenge).ok);
  assert.match(roadTalk(app),/challenge clock keeps running/);
  assert(command(w,p.id,{kind:'road',id:c.trade,day:w.day,action:'learn'}).ok);
  const pin=marker(c.trade);
  assert.match(chooseMarker(app,pin).label,/Cora/);
  assert.match(playerGoal(app).title,/Trial 144s/);
  assert.match(today(app),/Cora.*Trial 144s/);
  assert.match(fieldGuide({...app,touch:true}),/Cora.*Tap Face, then hold forward/);
  const read=roadReader(app,playerGoal(app));
  assert.deepEqual(read().point,carrierSpot(w,c));
  const leg=trialLeg(app);
  assert(chooseLeg(app,['road',leg.key,leg.site,leg.site].join('|')));
  assert.equal(playerGoal(app).site,'hill');
  assert.equal(read(),null);
  keepWalking(app);
  const resumed=roadReader(app,playerGoal(app));
  w.trial.until=w.tick+1;tick(w);
  assert.doesNotMatch(playerGoal(app).title,/Trial/);
  assert(resumed(),'The challenge ended but the teacher still has the same route');
  assert(command(w,p.id,challenge).ok);
  assert.equal(resumed(),null,'A new challenge gets its own marker');
  assert.equal(playerGoal(app).site,'hill');
});

test('Face and forward keep pace with Cora, including from behind the chest. Releasing forward stops the walk.',t=>{
  const w=createWorld({seed:1300040327,difficulty:'hearth'}),p=addPlayer(w,'p1'),c=w.carriers[0];
  const app={w,p,pin:marker(c.trade)},surface=new EventTarget();
  surface.style={};surface.firstElementChild={style:{}};
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{getElementById:()=>surface});
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  t.mock.method(performance,'now',()=>w.tick*50);
  const control=controls({canvas:surface,enabled:()=>true,canFire:()=>true,unlock(){},
    settings:{get:key=>key==='gain'?'1':'0'},snapshot:()=>app});
  const key=(code,down=true)=>window.dispatchEvent(Object.assign(
    new Event(down?'keydown':'keyup',{cancelable:true}),{code}));
  const stride=()=>tick(w,{p1:control.read(w,p,.05,false)});
  const face=()=>{
    const goal=playerGoal(app);
    control.focus(goal.point,p,roadReader(app,goal),true);
  };
  const {depart,end}=c.trip;
  const start=carrierSpot(w,c);
  for(let i=0;i<30&&distance(p,start)>5;i++){
    const d=distance(p,start);
    tick(w,{p1:{x:(start.x-p.x)/d,z:(start.z-p.z)/d}});
  }
  assert(command(w,p.id,{kind:'road',id:c.trade,day:1,action:'learn'}).ok);
  const goal=playerGoal(app);
  assert.match(goal.place,/Leaves in/);
  assert.doesNotMatch(goal.text,/Leaves/);
  while(w.tick<depart-20)tick(w);
  face();
  const before={x:p.x,z:p.z};
  for(let i=0;i<8;i++)stride();
  assert.equal(distance(p,before),0);
  key('KeyW');
  while(w.tick<depart+100)stride();
  key('KeyW',false);
  const waiting={x:p.x,z:p.z};
  for(let i=0;i<16;i++)stride();
  assert.equal(distance(p,waiting),0);
  key('KeyW');
  while(w.tick<=end+22)stride();
  assert(p.patterns[c.trade],'Reach Bell Ferry with the teacher and earn the pattern');
  assert.equal(p.trek,null);
  assert(!control.following,'The departing teacher must not redirect the player after arrival');
  assert.equal(p.speed,0);
});

// Sample the field controller at fixed display rates. No simulation clock or
// browser key repeat should change the angle of the same half-second turn.
test('Turn speed follows Look sensitivity at 30, 60 and 144 Hz while movement stays relative to the camera',t=>{
  const surface=new EventTarget();
  surface.style={};surface.firstElementChild={style:{}};
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{getElementById:()=>surface});
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  let gain;
  const control=controls({canvas:surface,enabled:()=>true,canFire:()=>true,unlock(){},
    settings:{get:key=>key==='gain'?gain:'0'}});
  const key=(code,down=true,flags={})=>window.dispatchEvent(Object.assign(
    new Event(down?'keydown':'keyup',{cancelable:true}),{code,...flags}));
  const p={x:0,z:0,health:100},sample=hz=>control.read({},p,1/hz,false);
  const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+' != '+expected);
  for(gain of ['.65','1','1.55'])for(const hz of [30,60,144])for(const code of ['Comma','Period']){
    control.align(0);
    const angle=(code==='Comma'?-1:1)*Math.PI/2*gain;
    key(code);
    for(let n=0;n<hz/2;n++){
      const input=sample(hz);
      assert.equal(Math.hypot(input.x,input.z),0);
    }
    key(code,false);
    close(sample(hz).yaw,angle);
    key('ArrowUp');key('ShiftLeft');
    const forward=sample(hz);
    close(forward.x,Math.sin(angle));close(forward.z,-Math.cos(angle));
    assert.ok(forward.sprint);
    control.clear();
  }
  gain='1';
  control.focus({x:0,z:-1},p,()=>({route:true,point:{x:1,z:0}}));
  assert.ok(control.following);
  key('Period',true,{ctrlKey:true});close(sample(60).yaw,0);
  key('Comma');key('Period');close(sample(60).yaw,0);
  assert.ok(control.following);
  key('Comma',false);key('KeyW');
  const turned=sample(60);
  assert.equal(control.following,false);
  assert.ok(turned.x>0);
  close(turned.yaw,Math.PI/60);
  key('KeyK');assert.ok(sample(60).block);
});

test('Two fingers on the scene zoom. The movement stick, a cancelled pinch and menus stay independent',t=>{
  const canvas=Object.assign(new EventTarget(),{clientWidth:360,clientHeight:660});
  const stick=new EventTarget(),disk={style:{},firstElementChild:{style:{}}};
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{getElementById:id=>id==='stick'?disk:id==='touchArea'?stick:new EventTarget()});
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  let active=true,mode='follow',atlas=false;
  const control=controls({canvas,enabled:()=>active,canFire:()=>true,snapshot:()=>({view:{atlas}}),
    settings:{get:key=>key==='camera'?mode:key==='invert'?'0':'1'}});
  const send=(surface,type,id,x=0,y=0)=>surface.dispatchEvent(Object.assign(new Event(type),
    {pointerType:'touch',pointerId:id,clientX:x,clientY:y}));
  const wheel=deltaY=>canvas.dispatchEvent(Object.assign(new Event('wheel',{cancelable:true}),{deltaY}));
  const start=control.yaw;
  send(canvas,'pointerdown',1,60,320);send(canvas,'pointerdown',2,300,320);
  send(canvas,'pointermove',2,135,320);
  assert.equal(control.zoom,2.6);
  assert.equal(control.yaw,start);
  send(window,'pointercancel',2);
  send(canvas,'pointermove',1,250,330);send(window,'pointerup',1);
  assert.equal(control.yaw,start);
  control.align(0);
  send(stick,'pointerdown',3,80,600);send(stick,'pointermove',3,80,565);
  send(canvas,'pointerdown',4,190,300);send(canvas,'pointermove',4,240,300);
  assert.ok(control.yaw>.3);
  assert.equal(control.zoom,1);
  assert.ok(control.read({},{health:100},1/60,false).z<-.6);
  control.clear();
  active=false;
  assert.ok(wheel(10000),'the browser keeps its default when a menu is open');
  active=true;
  const key=(code,flags={})=>window.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{code,...flags}));
  mode='high';
  const bearing=control.yaw;
  send(canvas,'pointerdown',5,60,320);send(canvas,'pointerdown',6,300,320);
  send(canvas,'pointermove',6,120,320);
  assert.equal(control.zoom,2);
  mode='eyes';send(canvas,'pointermove',6,119,320);
  send(canvas,'pointerdown',7,60,320);send(canvas,'pointerdown',8,300,320);
  send(canvas,'pointermove',7,220,320);
  wheel(10000);key('Minus');
  assert.equal(control.zoom,1);assert.equal(control.yaw,bearing);
  mode='high';assert.equal(control.zoom,2);
  wheel(-10000);assert.equal(control.zoom,.86);
  assert.ok(key('Digit0',{ctrlKey:true}));assert.equal(control.zoom,.86);
  key('Digit0');assert.equal(control.zoom,1);
  key('Minus');assert.equal(control.zoom,1.2);
  key('Equal');assert.equal(control.zoom,1);
  key('NumpadSubtract');assert.equal(control.zoom,1.2);
  key('NumpadAdd');assert.equal(control.zoom,1);
  wheel(10000);
  atlas=true;assert.equal(control.zoom,1);
  wheel(10000);assert.equal(control.zoom,1.95);
  const restore=control.borrow();
  wheel(-10000);restore();assert.equal(control.zoom,1.95);
  atlas=false;assert.equal(control.zoom,2);
  canvas.clientWidth=1000;assert.equal(control.zoom,1.8);
  control.align(0);assert.equal(control.zoom,1);
  atlas=true;assert.equal(control.zoom,1);atlas=false;
  mode='follow';canvas.clientWidth=1000;
  wheel(10000);assert.equal(control.zoom,1.95);
  wheel(-10000);assert.equal(control.zoom,.57);
  const tilt=(id,dy)=>{
    send(canvas,'pointerdown',id,285,266);send(canvas,'pointermove',id,285,266+dy);
    send(window,'pointerup',id);
  };
  const level=control.pitch;
  tilt(10,40);const follow=control.pitch;
  assert.ok(follow>level);
  control.focus({x:0,z:-2},{x:0,z:0},()=>({route:true,point:{x:1,z:0}}));
  mode='high';tilt(11,-190);
  assert.ok(control.following,'an invisible vertical drag must not abandon the road');
  mode='eyes';assert.equal(control.pitch,level,'High trail left first person facing the sky');
  tilt(12,-40);const eye=control.pitch;
  assert.ok(eye<level);
  atlas=true;assert.equal(control.pitch,level);
  tilt(13,95);assert.ok(control.pitch>level);
  atlas=false;assert.equal(control.pitch,eye);
  mode='follow';assert.equal(control.pitch,follow);
  control.align(0);assert.equal(control.pitch,level);
});

test('Face keeps the touch stick speed when it steers and stops when the rider arrives',t=>{
  const canvas=new EventTarget(),stick=new EventTarget(),disk={style:{},firstElementChild:{style:{}}};
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{getElementById:id=>id==='stick'?disk:id==='touchArea'?stick:new EventTarget()});
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  const control=controls({canvas,enabled:()=>true,canFire:()=>true,settings:{get:()=>0}});
  const send=(type,x=0,y=0)=>stick.dispatchEvent(Object.assign(new Event(type),
    {pointerType:'touch',pointerId:1,clientX:80+x,clientY:600+y}));
  const p={x:0,z:0,health:100},point={x:1,z:0};
  for(const [dx,dy] of [[11,-50],[-11,-50],[0,-50],[5,-37],[0,-30]]){
    control.clear();
    send('pointerdown');
    send('pointermove',dx,dy);
    const free=control.read({},p,1/60,false);
    control.focus(point,p,()=>({point,route:true}));
    const guided=control.read({},p,1/60,false);
    assert(control.following);
    assert.equal(guided.sprint,free.sprint);
    assert(Math.abs(guided.x-Math.hypot(free.x,free.z))<1e-12);
    assert(Math.abs(guided.z)<1e-12);
  }
  control.focus(point,p,()=>({point,route:true,here:true}));
  const stopped=control.read({},p,1/60,false);
  assert.equal(Math.hypot(stopped.x,stopped.z),0);
  assert.equal(stopped.sprint,false);
  control.focus(point,p,()=>({point,route:true}));
  send('pointermove',12,-50);
  assert(control.read({},p,1/60,false).sprint);
  assert.equal(control.following,false);
});

test('Face turns the view in place while forward and guard use the new bearing immediately',t=>{
  const surface=Object.assign(new EventTarget(),{style:{},firstElementChild:{style:{}}});
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{getElementById:()=>surface});
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  const p={x:0,z:0,health:100};
  let motion='full';
  const control=controls({canvas:surface,enabled:()=>true,canFire:()=>true,unlock(){},
    settings:{get:key=>key==='motion'?motion:key==='gain'?'1':'0'}});
  const key=(code,down=true)=>window.dispatchEvent(Object.assign(new Event(down?'keydown':'keyup'),{code}));
  const face=angle=>{
    const point={x:Math.sin(angle),z:-Math.cos(angle)};
    control.focus(point,p,()=>({point,route:true}),true);
  };
  const draw=control.frameYaw;
  const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);
  for(const hz of [30,60,144])for(const side of [-1,1]){
    const target=side*(Math.PI-.01),dt=1/hz;
    control.align(0);
    let seen=draw(dt);
    face(target);close(control.yaw,target);
    key('KeyW');
    const stride=control.read({},p,dt,false);
    close(stride.x,Math.sin(target));close(stride.z,-Math.cos(target));
    key('KeyW',false);key('KeyK');
    const shield=control.read({},p,dt,false);
    assert(shield.block&&!control.following);
    close(shield.yaw,target);
    key('KeyK',false);
    for(let i=0;i<hz;i++){
      const frame=i===2?.25:dt;
      const next=draw(frame),step=turn(seen,next);
      assert(side*step>=-1e-9&&Math.abs(step)<=Math.min(.2,6*frame)+1e-9);
      seen=next;
    }
    close(seen,target);
  }
  // The next reading can reverse a road even after the camera has settled.
  control.align(0);draw(1/60);
  control.focus({x:0,z:-1},p,()=>({point:{x:0,z:1},route:true}));
  draw(1/60);key('KeyW');
  const detour=control.read({},p,.25,false);
  close(detour.x,0);close(detour.z,1);
  assert(Math.abs(draw(.25))<=.2);
  key('KeyW',false);
  // Replacing a destination and taking over both start from the frame on screen.
  control.align(0);draw(1/60);
  face(3);
  const first=draw(1/60);
  assert(first>0&&first<=.1);
  face(-2);
  const next=draw(1/60);
  assert(next<first&&first-next<=.1);
  key('Period');
  const manual=control.read({},p,1/60,false);
  assert(!control.following);
  close(manual.yaw,next+Math.PI/60);
  close(draw(1/60),manual.yaw);
  key('Period',false);
  motion='reduced';face(-2);
  close(draw(1/60),-2);
});

test('Lock interrupts Face at the visible bearing. A missed tap leaves the route alone.',t=>{
  const canvas=Object.assign(new EventTarget(),{style:{},firstElementChild:{style:{}},
    getBoundingClientRect:()=>({width:320,height:568})});
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{getElementById:()=>canvas});
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  const w=createWorld({seed:42,difficulty:'road'}),p=addPlayer(w,'p1');
  Object.assign(p,{x:-124,z:63,yaw:0});
  const visible={id:'near',kind:'wolf',x:p.x,z:p.z-2,health:50};
  const behind={id:'rear',kind:'wolf',x:p.x,z:p.z+2,health:50,attack:{target:p.id,at:5}};
  const view={project:(x,y,z)=>({x:160,y:284,visible:z<p.z})};
  const control=controls({canvas,enabled:()=>true,canFire:()=>true,unlock(){},
    snapshot:()=>({w,p,view}),settings:{get:k=>k==='motion'?'full':'0'}});
  const dt=1/60;
  const face=()=>{
    control.align(0);control.frameYaw(dt);
    control.focus(behind,p,()=>({point:behind,route:true}),true);
    const shown=control.frameYaw(dt);
    assert(Math.abs(shown)<=.1&&Math.abs(control.yaw)>3);
    return shown;
  };
  w.enemies=[behind];
  let before=face();
  control.lock({x:160,y:284});
  assert(control.following&&!control.turning);
  control.lock();
  assert(control.turning&&!control.following);
  control.read(w,p,dt,false);
  assert(Math.abs(control.frameYaw(dt)-before)<=.100001,'must not jump to the marker behind us');
  assert(!control.target&&control.turning);
  control.lock();
  assert(!control.turning&&!control.target);
  w.enemies.push(visible);
  for(const tap of [undefined,{x:160,y:284}]){
    before=face();
    control.lock(tap);
    assert.equal(control.target,visible.id);
    assert.equal(control.frameYaw(dt),before);
    assert(!control.following);
  }
});

test('A slow display can hand a held stride to the map without carrying an attack or mouse lock',t=>{
  const canvas=new EventTarget(),stick=new EventTarget(),disk={style:{},firstElementChild:{style:{}}};
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{getElementById:id=>id==='stick'?disk:id==='touchArea'?stick:new EventTarget(),
    pointerLockElement:canvas,exitPointerLock(){this.pointerLockElement=null;}});
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  const w=createWorld({seed:258,difficulty:'road'}),p=addPlayer(w,'p1');
  const control=controls({canvas,enabled:()=>true,canFire:()=>true,unlock(){},fire(){},snapshot:()=>({w,p}),settings:{get:()=>0}});
  const key=(code,down=true)=>window.dispatchEvent(Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code}));
  const move=()=>control.read(w,p,.05,false);
  key('KeyD');key('KeyJ');key('KeyK');
  const before=move();
  assert(before.attack&&before.block&&before.x>.6);
  control.releaseActions();
  const after=move();
  assert(!after.attack&&!after.block&&!document.pointerLockElement);
  assert.equal(after.x,before.x);assert.equal(after.z,before.z);
  key('KeyD',false);
  assert.equal(Math.hypot(move().x,move().z),0);
  const point={x:p.x,z:p.z-6};
  control.focus(point,p,()=>({point,route:true}),true);
  const touch=(type,y)=>stick.dispatchEvent(Object.assign(new Event(type),{pointerId:2,clientX:60,clientY:y}));
  touch('pointerdown',240);touch('pointermove',180);
  assert.equal(move().z,-1);
  control.releaseActions();
  assert(control.followingRoad);
  assert.equal(move().z,-1);
  touch('pointerup',180);
  assert.equal(move().z,0);
  key('ArrowUp');control.clear();
  assert.equal(move().z,0);assert(!control.followingRoad);
});
