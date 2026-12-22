import assert from 'node:assert/strict';
import test from 'node:test';
import { openSave } from './storage.js';
import { restore, checkpoint, record } from './progress.js';
import { start, play, save } from './sim.js';

const key='bucketline:brigade';
const read=raw=>restore({v:1,...raw},{},{});
const store=raw=>JSON.stringify({v:1,...raw});

// A stale page writes its whole opening snapshot, including any revision
// it inherited. Cover both the storage event and a read before the next write.
function reconcile(newer,stale,notify=true) {
  let disk=store({revision:7,...newer}), onStorage;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>k===key?disk:null,
    setItem(k,value) { assert.equal(k,key); disk=value; },
  }});
  globalThis.addEventListener=(type,fn)=>{ if(type==='storage') onStorage=fn; };
  const {update}=openSave({},{},false,assert.fail);
  const oldValue=disk;
  disk=store(stale);
  if (notify) onStorage({key,oldValue,newValue:disk});
  else update(()=>{});
  return JSON.parse(disk);
}

test('a stale Dusk setting cannot replace an active daily with an unrelated village',()=>{
  const daily=save(play(start({day:'2027-01-01'}),[]));
  const village=save(play(start(),[]));
  assert.deepEqual(reconcile({current:daily},{current:village,look:'dusk'}).current,daily);
});

const fire=start({fireId:'buckets'}), first=play(fire,[]), second=play(first,[]);
let end=second;
while (!end.outcome) end=play(end,[]);

test('round one may advance a matching checkpoint even without a storage event',()=>{
  const d=reconcile({campaignCurrent:save(first)},{campaignCurrent:save(second)},false);
  assert.deepEqual(d.campaignCurrent,save(second));
  const settled=reconcile(d,{campaignCurrent:null,campaignLast:save(end)});
  assert.deepEqual(settled.campaignLast,save(end));
  assert.equal(settled.campaignCurrent,null);
  assert.equal(reconcile(settled,{campaignCurrent:save(second)}).campaignCurrent,null);
});

test('ignore divergent orders, different missions, preparations and shorter snapshots',()=>{
  const campaignCurrent=save(first);
  const other=play(fire,[0,0,1]);
  const prep={works:['well'],shift:0,ruin:-1,drill:false};
  for (const old of [save(fire),save(play(other,[])),{...save(second),fireId:'pasture'},{...save(second),prep}]) {
    assert.deepEqual(reconcile({campaignCurrent},{campaignCurrent:old}).campaignCurrent,campaignCurrent);
  }
});

test('malformed seeds cannot crash restore or erase valid progress',()=>{
  for (const seed of [{toString:'bad'},'2',-1,1.5,2**32,null]) {
    const d=read({seed,campaignCurrent:save(first)});
    assert.equal(d.seed,1);
    assert.deepEqual(d.campaignCurrent,save(first));
  }
  for (const seed of [0,0xffffffff]) assert.equal(read({seed}).seed,seed);
});

const extra={future:{nested:42}};
test('retain unknown town and person fields while validating known fields',()=>{
  const town={...extra,people:[{...extra,standing:50,events:{...extra,safe:-1}}]};
  const d=read({town});
  assert.deepEqual(d.town.future,extra.future);
  assert.deepEqual(d.town.people[0].future,extra.future);
  assert.deepEqual(d.town.people[0].events,extra);
  assert.equal(d.town.people[0].standing,2);
  assert.deepEqual(read(JSON.parse(JSON.stringify(d))),d);
});

test('retain unknown ledger and chapter fields',()=>{
  const chapter={next:1,kept:false,broken:false,goat:false,...extra};
  const d=read({ledger:{...extra,chapter}});
  assert.deepEqual(d.ledger.future,extra.future);
  assert.deepEqual(d.ledger.chapter,chapter);
});

test('carry checkpoint and preparation extras to the settled replay',()=>{
  const prep={works:['well'],shift:0,ruin:-1,drill:false};
  const opening=start({fireId:'buckets',prep});
  const annotated=s=>({...save(s),...extra,prep:{...s.prep,...extra}});
  const d=read({campaignCurrent:annotated(opening)});
  assert.deepEqual(d.campaignCurrent,annotated(opening));
  let s=play(opening,[]);
  checkpoint(d,s);
  assert.deepEqual(d.campaignCurrent,annotated(s));
  while (!s.outcome) s=play(s,[]);
  record(d,s,[]);
  assert.deepEqual(read(d).campaignLast,annotated(s));
});

test('a copied last replay cannot settle an active retry',()=>{
  const retry={current:save(play(start(),[]))};
  let done=play(start(),[]);
  while (!done.outcome) done=play(done,[]);
  const last=save(done);
  assert.deepEqual(reconcile({...retry,last},{last}).current,retry.current);
});

test('migration keeps the longer matching campaign prefix in either slot',()=>{
  const campaignCurrent=save(first);
  const migrated=read({campaignCurrent,current:save(second)});
  assert.equal(migrated.current,null);
  assert.deepEqual(migrated.campaignCurrent,save(second));
  const later=read({current:save(first),campaignCurrent:save(second)});
  assert.deepEqual(later.campaignCurrent,save(second));
});

test('preparation key order does not split a matching campaign',()=>{
  const a={shift:0,drill:false,works:['well'],ruin:-1};
  const b={works:['well'],ruin:-1,drill:false,shift:0};
  const d=reconcile({campaignCurrent:{...save(first),prep:a}},{campaignCurrent:{...save(second),prep:b}});
  assert.deepEqual(d.campaignCurrent.moves,second.moves);
});

test('a malformed fire id cannot move a daily into the campaign slot',()=>{
  const current=save(start({day:'2027-01-01'}));
  const d=read({current:{...current,fireId:'buckets'}});
  assert.ok(!d.campaignCurrent);
  assert.deepEqual(d.current,current);
});
