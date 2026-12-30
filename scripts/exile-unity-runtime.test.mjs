import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import * as T from '../experiments/kitchen/vendor/r187/three.module.js';

// Control the clock independently of the game loop. Browser checks exercise
// actual Unity and WebGL. Here a fake player only pulls and acknowledges draws.
async function harness(t) {
  const canvas=Object.assign(new EventTarget(),{style:{},setAttribute(){},remove(){this.removed=true;}});
  const doc=Object.assign(new EventTarget(),{
    baseURI:'https://example.invalid/exile/',hidden:false,
    createElement:tag=>tag==='canvas'?canvas:{},head:{append:script=>script.onload()},
  });
  let now=1,quit=0;
  const player=Promise.withResolvers();
  const globals={
    fetch:async address=>new Response(readFileSync('experiments'+new URL(address).pathname)),
    document:doc,navigator:{hardwareConcurrency:8,deviceMemory:8},performance:{now:()=>now},
    window:{createUnityInstance:async()=>{player.resolve();return {Quit(){quit++;}};}},
  };
  for(const [key,value] of Object.entries(globals)){
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{if(before)Object.defineProperty(globalThis,key,before);else delete globalThis[key];});
  }
  t.mock.method(console,'warn',(_,why)=>player.reject(why));
  const {unityView,stopUnity}=await import('../experiments/exile/frontier/unity/display.js?'+t.name);
  const connect=()=>unityView({after:target=>assert.equal(target,canvas)},T,'full','auto');
  const view=connect();
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const submit=(live=true,start=true,quality='full')=>view.submit(scene,camera,quality,true,live,start);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(submit(),false,'Three draws while the player starts');
  await player.promise;
  await new Promise(resolve=>setImmediate(resolve));
  const draw=(ms,live=true)=>{
    submit(live);
    const bytes=canvas.alder.take();
    assert(bytes?.length);
    now+=ms;
    canvas.alder.displayed(new DataView(bytes.buffer).getUint32(8,true));
  };
  function visible(on){
    doc.hidden=!on;
    doc.dispatchEvent(new Event('visibilitychange'));
  }
  return {view,draw,visible,submit,canvas,connect,stopUnity,spend:ms=>{now+=ms;},quits:()=>quit};
}

test('a delayed first presentation cannot replace the measured field until the menu',async t=>{
  const {view,canvas,draw,submit,spend,stopUnity}=await harness(t);
  submit(false);
  const bytes=canvas.alder.take();
  assert.ok(bytes?.length);
  assert.equal(submit(true,false),false);
  canvas.alder.displayed(new DataView(bytes.buffer).getUint32(8,true));
  assert.equal(view.active,false);
  assert.equal(view.presented,0);
  spend(80000);
  assert.equal(submit(true,false),false);
  assert.equal(canvas.alder.take(),null);
  draw(16,false);
  assert.equal(view.active,true);
  assert.equal(submit(true,false),true);
  assert.ok(canvas.alder.take()?.length);
  stopUnity();
});

test('choosing Light during startup defers the first Unity frame until Standard returns',async t=>{
  const {view,canvas,draw,submit,stopUnity}=await harness(t);
  assert.equal(submit(false,true,'light'),false);
  assert.equal(canvas.alder.take(),null,'a late player cannot take over Light');
  draw(16,false);
  assert.equal(view.active,true);
  assert.equal(submit(false,true,'light'),true,'a running player stays in place');
  stopUnity();
});

test('a hidden tab and quiet menus do not cost Unity its place, sustained slow motion does',async t=>{
  const {view,draw,visible,submit,canvas,spend,quits,connect}=await harness(t);
  for(let i=0;i<40;i++)draw(16);
  assert.equal(view.presented,641);
  const last=view.presented;
  submit();
  assert.equal(view.presented,last,'submission does not count as a presentation');
  submit();visible(false);spend(90000);
  assert.equal(view.presented,0);
  assert.equal(canvas.alder.take(),null);
  visible(true);draw(17);
  for(let i=0;i<35;i++)draw(150,false);
  assert(view.active);
  for(let i=0;i<23;i++)draw(85);
  assert(view.active,'allow temporary poor frame times');
  draw(85);
  assert.equal(view.active,false);
  assert.match(view.reason,/Slow rendering/);
  assert.equal(submit(),false);
  assert.equal(connect(),null,'another household must not loop on a failed player');
  assert.equal(canvas.alder,null);
  canvas.dispatchEvent(new Event('webglcontextlost'));
  await new Promise(resolve=>setTimeout(resolve,10));
  assert(canvas.removed);assert.equal(quits(),1);
});

test('a stalled player lets Three draw again without another loader',async t=>{
  const {view,draw,spend,submit,connect}=await harness(t);
  draw(12);
  assert(submit());
  spend(4900);
  assert.equal(submit(),false);
  assert.match(view.reason,/No render update/);
  assert.equal(connect(),null);
});

test('pulling packets without showing a frame cannot keep Unity active indefinitely',async t=>{
  const {view,draw,submit,spend,canvas,visible}=await harness(t);
  draw(16);
  for(let i=0;i<2;i++){
    assert(submit());
    assert(canvas.alder.take());
    spend(2000);
  }
  visible(false);spend(90000);visible(true);
  for(let i=0;i<3;i++){
    assert(submit());
    assert(canvas.alder.take());
    spend(1600);
  }
  assert.equal(submit(),false);
  assert.match(view.reason,/No render update/);
});

test('a live map can release a dormant Unity player after the 3D view is gone',async t=>{
  const {view,draw,canvas,stopUnity,connect,quits}=await harness(t);
  draw(16);
  view.dispose();
  assert.equal(view.active,false);
  assert.equal(canvas.alder.take(),null);
  stopUnity();
  stopUnity();
  assert.equal(connect(),null);
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(quits(),1);
  assert(canvas.removed);
});

test('judge visible animation frames and start a new sample after a hidden tab',async()=>{
  const {displayPace}=await import('../experiments/exile/frontier/unity/display.js');
  const pace=displayPace();
  // Long pauses separated by responsive frames do not force a downgrade.
  for(let i=0;i<12;i++)for(const dt of [.3,.016,.016])assert.equal(pace(dt),undefined);
  assert.equal(pace(.016),undefined);
  assert.equal(pace(.016),'ready');
  for(let i=0;i<7;i++)assert.equal(pace(.15),undefined);
  pace(0);
  for(let i=0;i<7;i++)assert.equal(pace(.15),undefined);
  assert.equal(pace(.15),'slow');
  for(let i=0;i<7;i++)assert.equal(pace(.15),undefined);
  assert.equal(pace(.15),'slow');
});

test('paced animation follows real time across screen refresh rates',async()=>{
  const {frameTimer}=await import('../experiments/exile/frontier/unity/display.js');
  for(const hz of [59.94,60,75,90,120,144])for(const rate of [15,24,30]){
    const timer=frameTimer(),frames=[];
    let prev=0,elapsed=0;
    for(let i=0;i<10*hz;i++){
      const now=Math.round(i*10000/hz)/10;
      const dt=timer.next(now,(now-prev)/1000,1000/rate);
      prev=now;
      if(dt==null)continue;
      frames.push(now);elapsed+=dt;
    }
    assert.ok(Math.abs(frames.length-10*rate)<=1,`${hz} Hz at ${rate} fps got ${frames.length} frames`);
    assert.ok(Math.abs(elapsed*1000-frames.at(-1))<.001);
    if(hz===60&&rate===30)assert.ok(frames.every((f,i)=>Math.abs(f-i*1000/30)<.1));
  }
});

test('opening a menu, returning to live play and waking skip old deadlines',async()=>{
  const {frameTimer}=await import('../experiments/exile/frontier/unity/display.js');
  const timer=frameTimer();
  assert.equal(timer.next(40,.01,800),.01);
  assert.equal(timer.next(56,.016,800),null);
  assert.equal(timer.next(72,.016,1000/30),.016);
  assert.equal(timer.next(88,.016,1000/30),null);
  assert.equal(timer.next(5225,.25,1000/30),.105);
  assert.equal(timer.next(5242,.017,1000/30),null);
  assert.equal(timer.next(5258,.016,0),.016);
  assert.equal(timer.next(5266,.008,0),.008);
  assert.equal(timer.next(5274,.008,800),.008);
  timer.reset();
  assert.equal(timer.next(5282,0,800),0);
});

test('Uneven live draws repay a late frame without a jump or debt after a pause',async()=>{
  const {frameTimer}=await import('../experiments/exile/frontier/unity/display.js');
  for(const pair of [[170,30],[120,80],[180,20]]){
    const timer=frameTimer();
    let now=0,shown=0;
    timer.next(0,0,0);
    for(let i=1;i<=40;i++){
      for(const ms of pair){
        now+=ms;
        const dt=timer.next(now,ms/1000,0);
        assert(dt>=0&&dt<=.105);
        shown+=dt;
        assert(shown<=now/1000+1e-10);
      }
      assert(Math.abs(shown-now/1000)<1e-10,'late on pair '+i);
    }
  }
  const timer=frameTimer();
  timer.next(0,0,0);
  assert.equal(timer.next(170,.17,0),.105);
  timer.reset();
  assert.equal(timer.next(200,.03,0),.03);
  assert.equal(timer.next(370,.17,0),.105);
  assert.equal(timer.next(400,.03,1000/30),.03);
  assert.equal(timer.next(430,.03,0),.03);
  assert.equal(timer.next(600,.17,0),.105);
  assert.equal(timer.next(5000,.25,0),.105);
  assert.equal(timer.next(5030,.03,0),.03);
});

test('An eight fps renderer can alternate slow and fast frames. A ten fps pair keeps up.',async()=>{
  const {displayPace,frameBudget}=await import('../experiments/exile/frontier/unity/display.js');
  for(const [long,short,slow] of [[170,30,false],[200,50,true],[30,170,false],[50,200,true]]){
    const pace=displayPace(),budget=frameBudget();
    const view={engine:'unity',unity:{presented:1}};
    let paceAt=0,presentAt=0;
    budget.sample(view,1);
    for(let i=1;i<=22;i++){
      const gap=i%2?long:short;
      if(pace(gap/1000)==='slow')paceAt=i;
      view.unity.presented+=gap;
      if(budget.sample(view,view.unity.presented)==='slow')presentAt=i;
    }
    assert.equal(paceAt,slow?12:0);
    assert.equal(!!presentAt,slow);
    pace(0);budget.reset();
    for(let i=0;i<11;i++){
      const gap=i%2?200:50;
      assert.notEqual(pace(gap/1000),'slow');
      view.unity.presented+=gap;
      assert.notEqual(budget.sample(view,view.unity.presented),'slow');
    }
  }
});
