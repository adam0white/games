import test from 'node:test';
import assert from 'node:assert/strict';

// Browser permission and exit events are controlled independently. No browser
// extension, device or signed-in account is involved.
async function device({mobile=true,full=true,rotate=true,app=false,embedded=false}={}){
  const calls=[], messages=[], listeners={}, events=new EventTarget();
  const emit=()=>events.dispatchEvent(new Event('fullscreenchange'));
  const document=globalThis.document={fullscreenEnabled:full,documentElement:{
    async requestFullscreen(){calls.push('enter');document.fullscreenElement=this;emit();},
  }, async exitFullscreen(){calls.push('exit');document.fullscreenElement=null;emit();},
  querySelectorAll:()=>[],addEventListener:(name,fn)=>events.addEventListener(name,fn)};
  const orientation=rotate?{async lock(type){calls.push(type);},unlock(){calls.push('release');}}:null;
  const window=globalThis.window={PORTAL:embedded,screen:{orientation},matchMedia:q=>({
    matches: q.includes('pointer')?mobile:q.includes('standalone')&&app,
  }),addEventListener:(name,fn)=>{listeners[name]=fn;}};
  const api=await import('../experiments/exile/frontier/screen.js?display-'+(++counter));
  const tap=(landscape=true)=>api.toggleScreen(msg=>messages.push(msg),landscape);
  api.watchScreen();
  return {window,document,calls,messages,orientation,tap,read:api.screenButton};
}
let counter=0;
test('fullscreen and rotation stay optional and a second press releases only the requested mode',async()=>{
  const d=await device();
  assert.match(d.read(),/Lock landscape/);
  assert.doesNotMatch(d.read(),/screenTip/);
  await d.tap();
  assert.deepEqual(d.calls,['enter','landscape']);
  assert.match(d.read(),/aria-pressed="true"/);
  assert.match(d.read(),/Exit full screen/);
  await d.tap();
  assert.match(d.read(),/aria-pressed="false"/);
  assert.match(d.read(),/Exit full screen/);
  await d.tap(false);
  assert.deepEqual(d.calls,['enter','landscape','release','exit']);
  assert.equal(d.document.fullscreenElement,null);
});
test('browser exit, denied fullscreen, unsupported lock and repeated taps recover without a stale lock',async()=>{
  const d=await device();
  d.document.documentElement.requestFullscreen=()=>{throw Error('denied');};
  await d.tap();
  assert.deepEqual(d.calls,[]);
  assert.match(d.messages.pop(),/Rotate your phone/);
  assert.match(d.read(),/aria-pressed="false"/);
  assert.doesNotMatch(d.read(),/disabled/);
  const b=await device();
  const good=b.orientation.lock;
  b.orientation.lock=async()=>{throw Error('unavailable');};
  await b.tap();
  assert.match(b.messages.pop(),/Rotate your phone/);
  assert.match(b.read(),/Exit full screen/);
  assert.match(b.read(),/aria-pressed="false"/);
  b.orientation.lock=good;
  await Promise.all([b.tap(),b.tap()]);
  await b.document.exitFullscreen();
  assert.deepEqual(b.calls,['enter','landscape','exit','release']);
  assert.match(b.read(),/aria-pressed="false"/);
});
test('an exit while the lock is pending releases it when the old request settles',async()=>{
  const d=await device();
  await d.tap(false);
  const gate=Promise.withResolvers();
  d.orientation.lock=()=>gate.promise;
  const pending=d.tap();
  assert.match(d.read(),/disabled/);
  await d.document.exitFullscreen();
  gate.resolve();
  await pending;
  assert.deepEqual(d.calls,['enter','exit','release']);
  assert.doesNotMatch(d.read(),/aria-pressed="true"|disabled/);
  assert.deepEqual(d.messages,[]);
});
test('touch and installed modes degrade cleanly, portals own their screens',async()=>{
  const fallback=await device({rotate:false,full:false});
  assert.match(fallback.read(true,true),/Rotate for landscape/);
  assert.equal(fallback.read(true,false),'');
  assert.doesNotMatch((await device({rotate:false})).read(),/Lock landscape/);
  assert.doesNotMatch((await device({mobile:false})).read(),/landscape/);
  const installed=await device({full:false,app:true});
  assert.match(installed.read(),/Lock landscape/);
  await installed.tap();await installed.tap();
  assert.deepEqual(installed.calls,['landscape','release']);
  const portal=await device({embedded:true});
  assert.equal(portal.read(),'');await portal.tap();assert.deepEqual(portal.calls,[]);
});
