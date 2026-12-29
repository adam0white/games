import test from 'node:test';
import assert from 'node:assert/strict';
import {controls} from '../experiments/exile/frontier/input.js';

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
  let active=true,mode='follow';
  const control=controls({canvas,enabled:()=>active,canFire:()=>true,snapshot:()=>({view:{}}),
    settings:{get:key=>key==='camera'?mode:'1'}});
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
  for(mode of ['high','eyes']){wheel(10000);assert.equal(control.zoom,1);}
  mode='follow';canvas.clientWidth=1000;
  wheel(10000);assert.equal(control.zoom,1.95);
  wheel(-10000);assert.equal(control.zoom,.57);
});
