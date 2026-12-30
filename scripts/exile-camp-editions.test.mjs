import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld, restore } from '../experiments/exile/frontier/simulation.js';
import { currentRules, priorRules } from '../experiments/exile/frontier/rules.js';
import { exported, readJourney, passages } from '../experiments/exile/frontier/record.js';
import { packHousehold, unpackHousehold } from '../experiments/exile/frontier/account-file.js';
import { openValley, learning, fresh, forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { settle, move, replay } from '../experiments/exile/hf/playback.js';

test('Camp routes and the party calendar survive the same host return independently',()=>{
  const books=[];
  for(const [options,header,name] of [
    [{lived:true},'travellers',' · 2.2 rules'],
    [learning,'learning',' · 2.3 rules'],[{...learning,dayLength:12000},'long-day',' · 2.3 rules'],
    [fresh,'24',''],[{...fresh,dayLength:12000},'24-long-day','']
  ]){
    const {w}=settle({seed:81283,...options}),a=snapshot(w);
    assert.equal(a.format,'alder-host/1+'+header);
    const b=reopen(a),v=forSeat(b,'p1');
    assert.equal(priorRules(v),name);
    assert.equal(currentRules(b),name==='');
    assert.equal(Object.hasOwn(v,'rules'),name==='');
    const version=name===''?'5.3.1':header==='travellers'?'5.1.3':'5.2.0';
    assert.equal(v.hf??'5.1.3',version);
    for(const row of [a.post,a.extra.civilians,a.extra.road,...Object.values(a.travellers)]){
      assert.equal(row.copy.engine.package,'@adam0white/human-framework@'+version);
    }
    assert.deepEqual(snapshot(b),a);
    books.push(a);
  }
  for(const a of books)for(const b of books)if(a!==b)
    assert.throws(()=>reopen({...a,format:b.format}),/original traveller/);
});

test('A new camp requires the full traveller, the selected clock and the exact edition',()=>{
  for(const options of [{rules:24},{lived:true,rules:24},{hf:'5.2.0',rules:24},
    {...learning,rules:24},{...learning,hf:'5.3.1'},{...fresh,hf:'5.3.0'}])
    assert.throws(()=>openValley(options),/Unknown valley/);
  assert.throws(()=>createWorld(fresh),/Unknown valley/);
  const session=settle({...fresh,seed:98});
  for(const rules of [0,23,25,'24',null,{},[24]]){
    assert.throws(()=>openValley({...fresh,rules}));
    assert.throws(()=>restore(JSON.stringify({...session.w,rules})));
  }
  for(const invalid of [{hf:undefined},{hf:'5.2.0'},{rules:undefined},{lived:undefined}])
    assert.throws(()=>restore(JSON.stringify({...session.w,...invalid})));
  const a=snapshot(session.w),b=snapshot(settle({...learning,seed:98}).w);
  for(const field of ['post','extra','travellers']){
    assert.throws(()=>reopen({...a,[field]:b[field]}),/unsupported-archive/);
    assert.throws(()=>reopen({...b,[field]:a[field]}),/unsupported-archive/);
  }
});

test('The journey and account file reopen both routes at the last partial second',async()=>{
  for(const options of [learning,fresh]){
    const s=settle({seed:81283,...options});
    move(s,39,{x:-.33,z:-.9});
    const file=exported(s.w,s.record);
    assert.equal(JSON.parse(file).format,'alder-journey/1');
    const copy=await unpackHousehold(await packHousehold(file));
    assert.equal(copy.file,file);
    assert.equal(copy.damaged,false);
    const b=await replay(readJourney(file),async()=>{});
    assert.deepEqual(snapshot(b.w),snapshot(s.w));
    for(const state of [s,b])move(state,21,{x:1,z:0});
    assert.deepEqual(snapshot(b.w),snapshot(s.w));
  }
});

test('Every inherited custom keeps the clock and camp where it was earned',()=>{
  const s=settle({seed:77,...fresh});
  const a=[-1,2,'road',1,s.record.look,1,'seam'];
  const b=[...a,'5.2.0'],c=[...a,'5.3.1',24];
  const read=(rows,rules=24)=>passages({...s.w,hf:rules?'5.3.1':'5.2.0',rules:rules||undefined,custom:'seam'},{
    ...s.record,moves:rows.flatMap(row=>[[1,0,0,0,0],row]),
  });
  assert.deepEqual(read([a,b,c]).parts.map(p=>[p.hf,p.rules]),
    [[undefined,undefined],['5.2.0',undefined],['5.3.1',24],['5.3.1',24]]);
  assert.deepEqual(read([a,b],0).parts.map(p=>p.rules),[undefined,undefined,undefined]);
  for(const rows of [[c,b],[b,c,a],[c,a,b],[[...b,24]],[[...a,'5.3.1']],[[...a,'5.3.1',25]],[[...c,24]],[[...a,24]],[[...a,'5.1.3',24]]])
    assert.throws(()=>read(rows));
  assert.throws(()=>read([c],0));
});
