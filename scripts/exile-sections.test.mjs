import test from 'node:test';
import assert from 'node:assert/strict';
import { walking } from '../experiments/exile/frontier/record.js';
import { DamagedCopy, fold, unfold, allMoves } from '../experiments/exile/hf/sections.js';

function turns(n) {
  const record={look:{hair:2},moves:[]};
  for(let yaw=0;yaw<n;yaw++)walking(record,1,{x:1,yaw:yaw*.0001});
  return record;
}

test('saving, resting and reopening do not alter a run of identical movement',async()=>{
  const play=turns(4096);
  const expected=structuredClone(play);
  const first=await fold('camp',play);
  const earlier=structuredClone(first);
  const steer={x:1,yaw:4095*.0001};
  walking(play,9,steer);
  walking(expected,9,steer);
  assert.deepEqual(await allMoves(play),expected);
  play.moves.push([0,{kind:'rest'},true]);
  expected.moves.push([0,{kind:'rest'},true]);
  const last=await fold('dawn',play);
  assert.ok(last.moves.past.length>0);
  assert.equal(last.moves.past[0].data,first.moves.past[0].data,'a save reused the previous compressed block');
  assert.deepEqual(await allMoves(await unfold('dawn',structuredClone(last))),expected);
  assert.deepEqual(await allMoves(await unfold('camp',earlier)),turns(4096));
});

test('missing, damaged and transposed sections are detected before accepting a save',async()=>{
  const play=turns(6100);
  const good=await fold('head',play);
  for(const damage of [
    m=>{m.past[0].data=new Blob(['?']);},
    m=>{m.past[0].data=m.past[1].data;},
    m=>m.past.reverse(),
    m=>m.past.shift(),
    m=>{m.now+=' ';},
  ]){
    const changed=structuredClone(good);
    damage(changed.moves);
    await assert.rejects(unfold('head',changed));
  }
  await assert.rejects(unfold('different world',good));
  assert.deepEqual(await allMoves(await unfold('head',good)),turns(6100));
});

test('compressed sections recognize damaged bytes and still open earlier copies',async()=>{
  const saved=await fold('camp',turns(2050));
  const old=structuredClone(saved);
  delete old.moves.past[0].gzipSum;
  assert.deepEqual(await allMoves(await unfold('camp',old)),turns(2050));
  const bytes=new Uint8Array(saved.moves.past[0].data);
  bytes[bytes.length-8]^=1;
  await assert.rejects(unfold('camp',saved),DamagedCopy);
  old.moves.past[0].data=new ArrayBuffer(7);
  await assert.rejects(unfold('camp',old),DamagedCopy);
});

test('a failed compression leaves the running household exportable',async()=>{
  const play=turns(2800);
  const stream=globalThis.CompressionStream;
  try{
    globalThis.CompressionStream=class {constructor(){throw Error('out of space');}};
    await assert.rejects(fold('camp',play),/out of space/);
    assert.deepEqual(await allMoves(play),turns(2800));
    globalThis.CompressionStream=undefined;
    const plain=await fold('camp',play);
    assert.deepEqual(await allMoves(await unfold('camp',plain)),turns(2800));
  }finally{globalThis.CompressionStream=stream;}
});

test('a paused household can retry failed resident compression without advancing time',async()=>{
  const {openValley,recentCopies}=await import('../experiments/exile/hf/host.js');
  const {checkpoint}=await import('../experiments/exile/hf/kernel.js');
  const w=openValley({seed:87201,difficulty:'hearth'});
  let tries=0;
  const encode=recentCopies(async copy=>{
    if(!tries++)throw Error('Temporary compressor failure');
    return copy;
  });
  const stopped=checkpoint(w,encode).copy;
  assert.equal(checkpoint(w,encode).copy,stopped,'share work in flight');
  await assert.rejects(stopped,/Temporary compressor failure/);
  const saved=checkpoint(w,encode).copy;
  assert.deepEqual(await saved,checkpoint(w).copy);
  assert.equal(checkpoint(w,encode).copy,saved,'retain a valid copy');
  assert.equal(w.tick,0);
  assert.equal(tries,2);
});
