import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { posix } from 'node:path';
import test from 'node:test';
import { exileAsset, exileBundle } from './exile-bundle.mjs';
import { playerAssets } from './exile-unity-assets.mjs';
import { files } from '../experiments/exile/frontier/unity/assets.js';

test('both campaigns keep their runtime, and measurement tools stay in the checkout',()=>{
  for(const file of [
    'frontier/main.js','hf/solo.js','Alder/Alder.loader.js','Alder/Alder.wasm.unityweb',
    'frontier/bell-table.css','frontier/calls/hound.wav','frontier/calls/nicker.wav',
    'Alder/Alder.framework.js.unityweb','Alder/Alder.data.unityweb',
    'convoy.html','page.js','hf/worker.mjs','hf/exile-hf.js','Build/webgl.loader.js',
  ]) {
    assert.ok(existsSync('experiments/exile/'+file),file);
    assert.ok(exileAsset(file),file);
  }
  for(const file of ['hf/KERNEL.md','frontier/story/README.md','hf/hf-measures.json',
    'hf/build-residents.mjs','hf/check-hf.mjs','telemetry.mjs','hf/exile-hf.src.mjs'])
    assert.equal(exileAsset(file),false,file);
});

test('Alder ships intact gzip streams and the Web player for this campaign',()=>{
  assert.deepEqual(files,playerAssets(),'Run node scripts/exile-unity-assets.mjs after replacing a player.');
  const load=part=>gunzipSync(readFileSync('experiments/exile/Alder/Alder.'+part+'.unityweb'));
  const wasm=load('wasm'),game=load('data'),framework=load('framework.js');
  assert(WebAssembly.validate(wasm));
  assert.equal(game.subarray(0,15).toString(),'UnityWebData1.0');
  assert(game.includes('Alder.Live')&&game.includes('BrowserView'));
  for(const call of ['AlderAcquire','AlderTransfer','AlderDisplayed','AlderUnavailable']){
    assert(game.includes(call)&&framework.includes(call),call);
  }
});

test('the compiled display and household resolve the published assets separately',async()=>{
  for(const [kind,from] of [['view','frontier'],['solo','hf']]){
    const {code,imports,modules,dynamicImports}=await exileBundle('.',kind);
    const runtime=kind==='solo'?['engine-5.2','residents']:['residents'];
    for(const name of runtime){
      const bytes=readFileSync('experiments/exile/hf/'+name+'.js');
      const prefix=kind==='solo'?'./':'../hf/';
      const id=prefix+name+'.js?v='+createHash('sha256').update(bytes).digest('hex').slice(0,16);
      assert(imports.includes(id),'Stale HF cache key in '+kind+' for '+name);
      assert(code.includes(id));
    }
    assert(!imports.some(p=>p.split('?')[0].endsWith('/engine.js')));
    const old=createHash('sha256').update(readFileSync('experiments/exile/hf/engine.js')).digest('hex').slice(0,16);
    assert.equal(dynamicImports.includes('./engine.js?v='+old),kind==='solo');
    if(kind==='view'){
      for(const filename of ['engine.js','engine-5.2.js']){
        const digest=createHash('sha256').update(readFileSync('experiments/exile/hf/'+filename)).digest('hex').slice(0,16);
        assert.ok(code.includes('./hf/'+filename+'?v='+digest),'Title must check the exact asset in the offline cache');
      }
      assert.ok(code.includes('./hf/solo.js?v='),'A compatible worker needs its own cache key');
    }
    assert.equal(imports.some(p=>p.endsWith('/three.module.js')),kind==='view');
    assert.equal(modules.some(p=>p.endsWith('/hf/kernel.js')),kind==='solo');
    for(const id of imports){
      const path=posix.normalize(from+'/'+id.split('?')[0]);
      assert.ok(existsSync('experiments/exile/'+path),path);
      if(!path.startsWith('../'))assert.ok(exileAsset(path),path);
    }
  }
});
