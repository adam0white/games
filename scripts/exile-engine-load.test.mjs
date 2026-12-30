import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

test('A new solo worker loads one full engine. Each earlier journey asks for its own release',async t=>{
  // Intercept module resolution, including failed requests. This checks the
  // source worker. The build and offline tests cover shipped URLs.
  const requested=[];
  let missing=true;
  const hooks=registerHooks({resolve(name,context,next){
    if(/^\.\/engine(?:-[\d.]+)?\.js$/.test(name)){
      if(!requested.includes(name))requested.push(name);
      if(name==='./engine-5.2.js'&&missing)throw Error('offline');
    }
    return next(name,context);
  }});
  const worker=globalThis.DedicatedWorkerGlobalScope;
  globalThis.DedicatedWorkerGlobalScope=class {};
  t.after(()=>{
    hooks.deregister();
    if(worker===undefined)delete globalThis.DedicatedWorkerGlobalScope;
    else globalThis.DedicatedWorkerGlobalScope=worker;
  });
  const { fresh, learning, snapshot }=await import('../experiments/exile/hf/host.js');
  const { settle }=await import('../experiments/exile/hf/playback.js');
  await import('../experiments/exile/hf/cabinet.js');
  const { barleyPractice }=await import('../experiments/exile/hf/barley.js');
  const { prepareEarlier, EarlierEngineUnavailable }=await import('../experiments/exile/hf/runtime.js');
  const stamp=options=>snapshot(settle({seed:733,...options}).w).post.copy.engine.package;
  const id='@adam0white/human-framework@';
  assert.equal(stamp(fresh),id+'5.3.1');
  const lesson=barleyPractice()().scene;
  assert.equal(lesson.hf,'5.3.1');
  assert.equal(lesson.lived,undefined);
  assert.deepEqual(requested,['./engine-5.3.1.js']);
  await assert.rejects(prepareEarlier(learning.hf),EarlierEngineUnavailable);
  assert.throws(()=>stamp(learning),/original simulation/);
  assert.equal(stamp(fresh),id+'5.3.1');
  missing=false;
  await prepareEarlier(learning.hf);
  assert.equal(stamp(learning),id+'5.2.0');
  assert.deepEqual(requested,['./engine-5.3.1.js','./engine-5.2.js']);
  await prepareEarlier();
  assert.equal(stamp({lived:true}),id+'5.1.3');
  assert.equal(stamp(learning),id+'5.2.0');
  assert.equal(stamp(fresh),id+'5.3.1');
  assert.deepEqual(requested,['./engine-5.3.1.js','./engine-5.2.js','./engine.js']);
});
